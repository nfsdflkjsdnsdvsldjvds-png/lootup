"""The game itself: players, balances, items, results, withdrawals, and who may do what.

The rules, prices and chances are in core.js, the same lines the page runs (tools/core.py takes them from scripts/game.js). This file keeps the data and lets the admins in.
Every action of a player is one call of core.js on a copy of the player's data: it either happens as a whole or not at all.

PAYMENTS ARE NOT CONNECTED YET. A top-up adds BRPT, the unit of the game, and charges nobody, an approved withdrawal sends nothing. There is no code here for real payments.

Data: one encrypted file in the admins' Telegram group, lootup-game.bin, saved a few seconds after every change. The server itself has no disk.
That is enough for testing. Before real players come, a database has to take the place of Store.
"""
import asyncio, gzip, hashlib, json, logging, os, re, secrets, time
from collections import OrderedDict, defaultdict, deque
from datetime import datetime, timezone
from urllib.parse import parse_qsl

from aiohttp import ClientSession, ClientTimeout
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from py_mini_racer import MiniRacer

from constants import BOT, SETTINGS, SHARED, TEXTS, Broken
from posts import GAME

log = logging.getLogger('game')
HERE = os.path.dirname(os.path.abspath(__file__))
SAVE = BOT['saveAfterSeconds']['game']                    # seconds between a change and its saving
PER_MINUTE = BOT['players']['actionsPerMinute']             # actions of one player
RATE = SETTINGS['links']['coinPrice']      # the price of TON
PLAYS = {'state', 'open', 'upgrade', 'sell', 'buy', 'top', 'out', 'make', 'unmake', 'client'}
PRICED = {'open', 'upgrade', 'sell', 'buy', 'top', 'out', 'make'}      # these need the prices the player has seen
CASE = re.compile(r'c_\w{1,20}_\d[0-9a-z]{6,24}_[A-Za-z0-9_-]{0,120}', re.ASCII)
RANK = {'': 0, 'support': 1, 'admin': 2, 'owner': 3}


class No(Exception):
    """The action did not happen, with the reason for the page"""


class Wait(Exception):
    """Not possible right now, the page asks again"""


class Store:
    """The file in the group. Without the group the data live only until the next restart"""
    def __init__(self, support, secret):
        self.support, self.key = support, AESGCM(hashlib.sha256(b'lootup-store:' + secret.encode()).digest())
        self.name = 'lootup-game.bin'

    def pack(self, d):
        n = os.urandom(12)
        return n + self.key.encrypt(n, gzip.compress(json.dumps(d, ensure_ascii=False, separators=(',', ':')).encode(), 6), b'')

    def unpack(self, raw):
        return json.loads(gzip.decompress(self.key.decrypt(raw[:12], raw[12:], b'')))

    async def load(self):
        """The data, None when there are none yet"""
        raw = await self.support.read_file('d', TEXT[self.support.lang]['file'].format(d=stamp()))
        return self.unpack(raw) if raw else None

    async def save(self, d):
        await self.support.write_file('d', self.name, self.pack(d), TEXT[self.support.lang]['file'].format(d=stamp()))


stamp = lambda: datetime.now(timezone.utc).strftime('%d.%m %H:%M:%S')
stars = lambda n: f'{int(n):,}'.replace(',', ' ')


TEXT = TEXTS['admins']
COMMANDS = {'admin': 1, 'player': 1, 'stats': 2, 'give': 2, 'block': 2, 'unblock': 2, 'admins': 3, 'addadmin': 3, 'removeadmin': 3, 'money': 3, 'split': 3, 'forget': 3, 'gifts': 2}


class Game:
    def __init__(self, market, secret, approved, seeds=(), store=None):
        self.market, self.approved, self.seeds, self.store, self.support = market, approved, [s.lower() for s in seeds], store, None
        text = open(os.path.join(HERE, 'core.js'), encoding='utf8').read()
        self.js = MiniRacer()
        try:                                              # core.js checks the data and refuses to start with a mistake in them
            self.js.eval('globalThis.DATA = {' + ', '.join(f'{n}: {t}' for n, t in SHARED.items()) + '}; 1')
            self.js.eval(text)
        except Exception as e:
            x = re.search(r'assets/data/[^\n]+', str(e))
            self.js.close()                               # otherwise the program hangs instead of stopping
            raise Broken(x[0] if x else str(e)[:500]) from None
        # the program and the data files together: the page counts the same, and a page with other files can't play
        self.build = hashlib.sha256((hashlib.sha256(text.encode()).hexdigest()[:10] + ''.join(SHARED.values())).encode()).hexdigest()[:10]
        self.names, self.secret = {}, secret
        self.players, self.team, self.bank, self.shares = {}, {}, {}, {}      # player: {s: data, n: name, u: username, l: language, t: last seen, b: blocked}
        self.usd, self.promo, self.owner, self.told = 0, None, 0, asyncio.Event()
        self.take(json.loads(self.js.eval('JSON.stringify({ usd: MARKET.usd, date: MARKET.date, stars: {}, none: [] })')))      # until the market answers: the prices built into the page
        self.loaded, self.trouble, self.dirty, self.saver, self.loading = False, '', False, None, asyncio.Lock()
        self.looked, self.asking, self.saving = -1e9, None, asyncio.Lock()
        self.locks, self.done, self.count = defaultdict(asyncio.Lock), OrderedDict(), defaultdict(deque)

    # ------------------------------------------------------------ data
    def touch(self):
        self.dirty = True
        if not self.saver or self.saver.done():
            self.saver = asyncio.create_task(self.later())

    async def later(self):
        for pause in (SAVE, 10, 20, 40, 60, 120):
            await asyncio.sleep(pause)
            if await self.save():
                return

    async def save(self):
        async with self.saving:                           # one at a time, so an older copy never lands on top of a newer one
            if not self.dirty or not self.loaded or not self.support or not self.support.group:
                return True
            self.dirty = False
            try:
                await self.store.save({'v': 1, 'players': self.players, 'team': self.team, 'bank': self.bank, 'shares': self.shares, 'owner': self.owner, 'at': self.at})
                return True
            except Exception as e:                        # a failed save is tried again
                self.dirty = True
                self.touch()
                log.warning('The game was not saved: %s', type(e).__name__)
                return False

    async def ready(self):
        """Reads the data once after a start. If they can't be read, nobody plays, so that nothing gets overwritten"""
        if self.loaded:
            return
        async with self.loading:
            if self.loaded:
                return
            if self.support.token:
                try:
                    await asyncio.wait_for(self.support.started.wait(), 25)
                except asyncio.TimeoutError:
                    raise Wait
                if not self.support.on:
                    raise Wait
            try:
                d = await self.store.load() if self.support.group else None
            except InvalidTag:
                self.trouble = 'the saved data were made with another SETUP_KEY'
                raise Wait
            except Exception as e:
                self.trouble = 'the saved data can’t be read right now'
                log.warning('The game was not loaded: %s', type(e).__name__)
                raise Wait
            if d:
                self.players, self.team, self.bank, self.shares = {**d['players'], **self.players}, d.get('team') or {}, d.get('bank') or {}, d.get('shares') or {}
                self.owner = self.owner or d.get('owner') or 0
                if d.get('at'):
                    self.take(d['at'])
            self.loaded, self.trouble = True, ''

    async def close(self):
        for job in (self.saver, self.asking):
            if job:
                job.cancel()
        try:
            await asyncio.wait_for(self.save(), 8)
        except Exception:
            pass
        self.js.close()

    # ------------------------------------------------------------ prices
    def take(self, at):
        self.at = at
        self.js.call('prices', json.dumps(at))
        self.version = hashlib.sha256(json.dumps(at, sort_keys=True).encode()).hexdigest()[:12]

    def idof(self, name):
        if name not in self.names:
            self.names[name] = self.js.call('idOf', name)
        return self.names[name]

    async def outside(self):
        """The price of TON and the promo codes from config.js"""
        try:
            async with ClientSession(timeout=ClientTimeout(total=10)) as w:
                try:
                    async with w.get(RATE) as a:
                        usd = float((await a.json(content_type=None))['rate']['usd'])
                    if .05 < usd < 100:
                        self.usd = round(usd, 4)
                except Exception as e:
                    log.warning('The price of TON: %s', type(e).__name__)
                try:
                    async with w.get(GAME + 'config.js?' + str(int(time.time()))) as a:
                        x = re.search(r'^\s*promoCodes\s*:\s*\[(.*?)\]', re.sub(r'(?m)^\s*//.*$', '', await a.text()), re.S | re.M) if a.status == 200 else None
                    if x:
                        self.codes([c for _, c in re.findall(r'''(['"])(.*?)\1''', x[1])])
                except Exception as e:
                    log.warning('config.js: %s', type(e).__name__)
        except Exception:
            pass

    def codes(self, codes):
        self.promo = [c for c in dict.fromkeys(str(c).strip().upper() for c in codes) if re.fullmatch(r'[A-Z0-9А-ЯЁІЇЄҐ_-]{2,20}', c)]
        self.js.call('promo', json.dumps(self.promo))

    async def prices(self):
        """New prices, at most every five minutes and only when the market has looked at every collection"""
        now = time.monotonic()
        if now - self.looked < 300:
            return
        self.looked = now
        if not self.asking or self.asking.done():
            self.asking = asyncio.create_task(self.look())
        if self.promo is None:                             # the first player after a start waits a moment for the promo codes and the price of TON
            try:
                await asyncio.wait_for(self.told.wait(), 6)
            except asyncio.TimeoutError:
                pass

    async def look(self):
        await self.outside()
        self.told.set()
        for _ in range(40):                               # a full round over the market takes a few minutes
            try:
                d = await self.market.prices()
            except Exception:
                d = {}
            if d.get('ready') and (not self.market.job or self.market.job.done()):
                break
            await asyncio.sleep(15)
        else:
            return
        fresh = {i: int(v) for n, v in d['stars'].items() if v > 0 and (i := self.idof(n))}
        none = sorted(i for n in d['none'] if (i := self.idof(n)))
        if len(fresh) < 60:                               # not a complete answer
            return
        none = [] if len(none) > 40 else none
        at = {'usd': self.usd or self.at['usd'], 'date': d['date'], 'stars': {k: v for k, v in sorted({**self.at['stars'], **fresh}.items()) if k not in none}, 'none': none}
        if at != self.at:
            self.take(at)
            self.touch()

    # ------------------------------------------------------------ players
    def run(self, uid, act, args, day=''):
        """One action on the player's data. Nothing else runs meanwhile, so two actions never mix"""
        p = self.players[uid]
        d = json.loads(self.js.call('play', json.dumps(p['s']) if p['s'] else '', act, json.dumps(args), secrets.token_hex(1024), uid, day))
        if 'error' in d:
            if d['error'] == 'broken':
                log.error('%s: %s', act, d.get('why'))
                raise No('server problem')
            raise No(d['error'])
        p['s'] = json.loads(d.pop('state'))
        if act not in ('state', '!about') or not p.get('saved'):
            p['saved'] = 1
            self.touch()
        self.effects(uid, d['fx'])
        return d

    def effects(self, uid, fx):
        """What an action gives to other players, and the test money"""
        who, b = self.players[uid], self.bank
        for x in fx:
            to = x.get('to')
            if x['do'] == 'top':
                b[x['by']] = round(b.get(x['by'], 0) + x['amt'], 2)
                b['base'], b['tops'] = b.get('base', 0) + x['base'], b.get('tops', 0) + 1
            elif to in self.players and to != uid:
                if x['do'] == 'ref':
                    self.run(to, '!ref', {'n': x['n'], 'dep': x['dep'], 'id': uid, 'who': who['n'][:24]})
                elif x['do'] == 'author':
                    self.run(to, '!author', {'n': x['n'], 'code': x['code'], 'opens': x['opens'], 'who': x['who']})

    def meet(self, user, start=''):
        """The player who opened the game. A friend's link counts only the first time"""
        uid = str(user['id'])
        p = self.players.get(uid)
        if not p:
            by = start[2:] if re.fullmatch(r'r_\d{1,20}', start or '') else ''
            p = self.players[uid] = {'s': None, 'c': int(time.time())}
            if by in self.players and by != uid:
                p['s'] = {'by': by}
        p['n'] = ' '.join(f"{user.get('first_name') or ''} {user.get('last_name') or ''}".split())[:64] or uid
        p['u'], p['l'], p['t'] = str(user.get('username') or ''), 'ru' if re.match(r'ru|uk|be|kk', str(user.get('language_code') or ''), re.I) else 'en', int(time.time())
        return uid, p

    def fast(self, uid):
        now, q = time.monotonic(), self.count[uid]
        while q and now - q[0] > 60:
            q.popleft()
        q.append(now)
        if len(self.count) > 5000:
            for k in [k for k, v in self.count.items() if not v or now - v[-1] > 60]:
                del self.count[k]
        return len(q) > PER_MINUTE

    def answer(self, d, body):
        """What the page gets: never the secret seed of the next game"""
        out = {**d, 'now': int(time.time() * 1000), 'day': datetime.now(timezone.utc).date().isoformat(), 'v': self.version, 'mode': 'test'}
        if body.get('v') != self.version:
            out['prices'] = self.at
        if body.get('do') == 'state' and self.promo is not None:
            out['promo'] = self.promo
        return out

    async def play(self, user, body):
        """One action from the page"""
        act, rid = body.get('do'), str(body.get('rid') or '')[:40]
        if act not in PLAYS or not rid:
            raise No('bad')
        await self.ready()
        await self.prices()
        start = dict(parse_qsl(str(body.get('init') or ''))).get('start_param', '')
        uid, p = self.meet(user, start)
        self.claim(user)
        if p.get('b'):
            raise No('blocked')
        if self.fast(uid):
            raise No('too many')
        if body.get('b') != self.build:
            raise No('build')
        async with self.locks[uid]:
            if (uid, rid) in self.done:                   # the answer got lost on the way, the action isn't done twice
                return self.done[uid, rid]
            if rid == p.get('r'):
                return self.answer({'error': 'done already', **{k: v for k, v in self.run(uid, 'state', {}).items() if k in ('view', 'hist')}}, body)
            now = datetime.now(timezone.utc)
            day = str(body.get('day') or '')              # the models on offer change at midnight, the page may still show the ones from before
            if abs((now.date() - (datetime.fromisoformat(day).date() if re.fullmatch(r'20\d\d-\d\d-\d\d', day) else now.date())).days) > 1:
                day = ''
            if act in PRICED and body.get('v') != self.version:
                return self.answer({'error': 'prices'}, body)
            try:
                out = self.answer(await self.act(uid, p, act, body, day, user), body)
            except No as e:
                if str(e) in ('gone', 'stars', 'sent', 'waiting', 'later', 'changed', 'used code'):      # the page shows something old: it gets fresh data with the refusal
                    d = self.run(uid, 'state', {})
                    return self.answer({'error': str(e), 'view': d['view'], 'hist': d['hist']}, body)
                raise
            if act != 'state':
                p['r'] = rid
                self.done[uid, rid] = out
                while len(self.done) > 500:
                    self.done.popitem(last=False)
            return out

    async def act(self, uid, p, act, body, day, user):
        g = lambda *keys: {k: body[k] for k in keys if body.get(k) is not None}
        if act == 'open' and body.get('code'):
            code = body['code']
            if not isinstance(code, str) or not CASE.fullmatch(code) or not secrets.compare_digest(self.approved(code).encode(), str(body.get('sign') or '').encode()):
                raise No('gone')
            return self.run(uid, 'open', g('code', 'n'), day)
        if act == 'open':
            return self.run(uid, 'open', g('id', 'n'), day)
        if act == 'upgrade':
            return self.run(uid, 'upgrade', g('uids', 'stars', 'ch', 'mul', 'lock', 'target', 'chance'), day)
        if act == 'top':
            args = g('by', 'amt', 'code')
            if body.get('by') == 'nft':
                args['nft'] = await self.nft(str(body.get('slug') or ''))
            return self.run(uid, 'top', args, day)
        if act == 'out':
            return await self.withdraw(uid, p, body, user)
        return self.run(uid, act, g(*{'sell': ('uids', 'all'), 'buy': ('id',), 'make': ('name', 'box', 'ids'), 'unmake': ('id',), 'client': ('text',)}.get(act, ())), day)

    async def nft(self, slug):
        """The market prices of an NFT, asked by the server itself"""
        x = re.fullmatch(r'([a-z]{2,40})-(\d{1,7})', slug)
        if not x:
            raise No('gift not found')
        d = await self.market.price(slug)                 # raises Problem: not found, burned, busy
        floors = {k: int(d.get(k) or 0) for k in ('modelFloor', 'backdropFloor', 'floor')}
        return {'id': x[1], 'num': int(x[2]), 'slug': slug, 'model': d['model'], 'backdrop': d['backdrop'], 'exact': True, 'fail': '', **floors}

    # ------------------------------------------------------------ withdrawals
    async def withdraw(self, uid, p, body, user):
        """The NFTs leave the items at once, and the request with its number and amount goes to the topic for withdrawals"""
        if not self.support.on or not self.support.group:
            raise No('no group')
        x = next(f for f in self.run(uid, 'out', {'uids': body.get('uids')})['fx'] if f['do'] == 'out')
        n = self.bank['requests'] = self.bank.get('requests', 0) + 1
        self.run(uid, '!numbered', {'id': x['id'], 'n': n})
        await self.save()                                 # before anybody sees the number, so it is never given twice
        try:
            chat = await self.support.withdrawal(user, n, lambda lang: self.describe(n, x, lang), lambda t: [[{'text': t['take'], 'callback_data': f'wy:{uid}:{x["id"]}'}, {'text': t['back'], 'callback_data': f'wn:{uid}:{x["id"]}'}]], {'q': len(x['list']), 'v': stars(x['v'])})
        except Exception as e:
            log.warning('A withdrawal did not reach the admins: %s', type(e).__name__)
            self.run(uid, '!settle', {'id': x['id'], 'ok': False, 'undo': True})
            raise No('too many' if str(e) == 'many' else 'no group')
        now = self.run(uid, 'state', {})
        return {'res': {'n': n, 'chat': chat}, 'view': now['view'], 'hist': now['hist']}

    def describe(self, n, x, lang):
        rows = '\n'.join(f"{i + 1}. {g['name']}, {g['model']}, {g['back']}" + (f": {stars(g['v'])} ★" if len(x['list']) > 1 else '') for i, g in enumerate(x['list']))
        return TEXT[lang]['w'].format(n=n, v=stars(x['v'])) + '\n\n' + rows

    async def settle(self, uid, number, ok):
        """An admin has decided. Returns the number of the request, 0: somebody was faster"""
        await self.ready()
        if uid not in self.players:
            return 0
        try:
            d = self.run(uid, '!settle', {'id': number, 'ok': ok})['res']
        except No:
            return 0
        if ok:
            self.bank['outs'], self.bank['out'] = self.bank.get('outs', 0) + 1, self.bank.get('out', 0) + d['v']
        return next((o.get('n') for o in self.players[uid]['s']['outs'] if o['id'] == number), 0) or number

    async def mark(self, uid, code, **what):
        """A player's case was sent to the admins or approved"""
        try:
            await self.ready()
            if str(uid) in self.players:
                self.run(str(uid), '!mark', {'code': code, **what})
        except (No, Wait) as e:
            log.warning('A case was not marked: %s', type(e).__name__)

    # ------------------------------------------------------------ rights
    def claim(self, user):
        """The first admins are known by username. Once one of them comes, the number of the account counts, so a username taken over later gives nothing"""
        uid, name = str(user['id']), str(user.get('username') or '').lower()
        if uid in self.team or not name:
            return
        x = self.team.get('@' + name) or ({'l': 'admin'} if name in self.seeds and not self.team.get('-' + name) and not any(v.get('seed') == name for v in self.team.values()) else None)
        if x:
            self.team.pop('@' + name, None)
            self.team[uid] = {'l': x['l'], 'n': '@' + str(user['username']), 'seed': name}
            self.touch()

    async def level(self, user):
        """owner, admin, support or nothing"""
        try:
            await self.ready()
        except Wait:                                      # the data aren't there yet: only the first admins, by username
            pass
        try:
            me = (await self.market.people())[1]
            if me and me != self.owner:
                self.owner = me
                self.touch()
        except Exception as e:                            # the connected account doesn't answer right now: the owner is known from before
            if not self.owner:
                log.warning('The owner is not known yet: %s', type(e).__name__)
        if user.get('id') == self.owner != 0:
            return 'owner'
        if not self.loaded:
            return 'admin' if str(user.get('username') or '').lower() in self.seeds else ''
        self.claim(user)
        return self.team.get(str(user.get('id')), {}).get('l', '')

    def find(self, who):
        """A player by @username or number"""
        who = who.strip().lstrip('@').lower()
        if who in self.players:
            return who
        return next((k for k, p in self.players.items() if who and p.get('u', '').lower() == who), '')

    def tag(self, uid):
        p = self.players.get(uid, {})
        return '@' + p['u'] if p.get('u') else p.get('n') or self.team.get(uid, {}).get('n') or uid

    async def command(self, user, text, lang, here=''):
        """A command of an admin, in the bot or in the group. here: the player of the topic it was written in. None: not a command for admins"""
        x = re.match(r'/([a-z]+)(?:@\w+)?(?:\s+(.*))?$', text.strip(), re.S | re.I)
        cmd, rest = (x[1].lower(), (x[2] or '').split()) if x else ('', [])
        if cmd not in COMMANDS:
            return None
        mine, t = await self.level(user), TEXT[lang]
        if not mine:
            return None
        if RANK[mine] < COMMANDS[cmd]:
            return t['low'].format(l=t[{2: 'admin', 3: 'owner'}[COMMANDS[cmd]]])
        try:
            await self.ready()
        except Wait:
            return self.trouble or '…'
        return await getattr(self, 'do_' + cmd)(user, rest, t, here, mine, cmd)

    async def do_admin(self, user, rest, t, here, mine, cmd):
        return t['you'].format(l=t[mine]) + '\n\n' + '\n'.join(t['cmds'][str(i)] for i in range(1, RANK[mine] + 1)) + '\n\n' + t['test']

    async def do_admins(self, user, rest, t, here, mine, cmd):
        rows = [f"{self.tag(k) if k in self.players else v.get('n', k)}: {t[v['l']]}" for k, v in self.team.items() if k[0] not in '@-']
        rows += [t['first'].format(n=k, l=t[v['l']]) for k, v in self.team.items() if k[0] == '@']
        rows += [t['first'].format(n='@' + s, l=t['admin']) for s in self.seeds if not self.team.get('-' + s) and not any(v.get('seed') == s for v in self.team.values())]
        return t['list'] + '\n' + '\n'.join([f"{'@' + user['username'] if user.get('username') else user.get('first_name', '')}: {t['owner']}"] + rows) + '\n\n' + t['cmds']['3']

    async def do_addadmin(self, user, rest, t, here, mine, cmd):
        role = 'support' if any(x.lower() in ('support', 'поддержка') for x in rest[1:]) else 'admin'
        if not rest or not re.fullmatch(r'@?\w{4,32}', rest[0]):
            return t['which'].format(c='/' + cmd)
        name = rest[0].lstrip('@')
        uid = self.find(name) or next((k for k, v in self.team.items() if k[0] not in '@-' and v.get('n', '').lower() == '@' + name.lower()), '')
        self.team.pop('-' + name.lower(), None)
        self.touch()
        if not uid:
            self.team['@' + name.lower()] = {'l': role}
            return t['later'].format(n='@' + name, l=t[role], b=self.support.name)
        self.team[uid] = {'l': role, 'n': self.tag(uid), 'seed': name.lower()}
        await self.support.greet(uid, TEXT[self.players.get(uid, {}).get('l', 'en')]['hi'], role)
        return t['added'].format(n=self.tag(uid), l=t[role])

    async def do_removeadmin(self, user, rest, t, here, mine, cmd):
        if not rest:
            return t['which'].format(c='/' + cmd)
        name = rest[0].lstrip('@').lower()
        if name == str(user.get('username') or '').lower():
            return t['keep']
        hit = [k for k, v in self.team.items() if k == name or k == '@' + name or v.get('seed') == name or v.get('n', '').lower() == '@' + name or k == self.find(name)]
        if not hit and name not in self.seeds:
            return t['nobody']
        for k in hit:
            self.team.pop(k)
            if k[0] not in '@-':
                await self.support.greet(k, '', '')
        if name in self.seeds:
            self.team['-' + name] = {'l': ''}
        self.shares.pop('@' + name, None)
        self.touch()
        return t['gone'].format(n='@' + name)

    async def do_player(self, user, rest, t, here, mine, cmd):
        uid = self.find(rest[0]) if rest else here
        if not rest and not here:
            return t['which'].format(c='/' + cmd)
        if uid not in self.players:
            return t['nobody']
        p, a = self.players[uid], self.run(uid, '!about', {})['res']
        out = t['player'].format(n=p['n'] + (f" @{p['u']}" if p['u'] else ''), id=uid, t=datetime.fromtimestamp(p['t'], timezone.utc).strftime('%d.%m.%Y %H:%M UTC'), **{k: stars(a[k]) for k in ('level', 'dep', 'balance', 'items', 'worth', 'cases', 'ups', 'wins', 'out', 'wait')})
        return (t['isblocked'] + '\n' if p.get('b') else '') + out + ('\n\n' + t['best'] + '\n' + '\n'.join(a['best']) if a['best'] else '')

    async def do_give(self, user, rest, t, here, mine, cmd):
        num = next((x for x in rest if re.fullmatch(r'[+−-]?\d{1,7}', x)), None) if len(rest) > 1 or here else None
        who = next((x for x in rest if x != num), '') if rest else ''
        uid = self.find(who) if who else here
        if not num:
            return t['num']
        if uid not in self.players:
            return t['nobody']
        n = int(num.replace('−', '-'))
        self.run(uid, '!give', {'n': n})
        self.bank['given'] = self.bank.get('given', 0) + n
        log.info('Test Stars from an admin: %s', n)
        return t['gave'].format(n=self.tag(uid), q=('+' if n > 0 else '') + stars(n), b=stars(self.players[uid]['s']['balance']))

    async def do_block(self, user, rest, t, here, mine, cmd):
        uid = self.find(rest[0]) if rest else here
        if not rest and not here:
            return t['which'].format(c='/' + cmd)
        if uid not in self.players:
            return t['nobody']
        if cmd == 'block' and (uid in self.team or uid == str(user['id']) or await self.level({'id': int(uid)}) == 'owner'):
            return t['noself']
        self.players[uid]['b'] = 1 if cmd == 'block' else 0
        self.touch()
        return t['blocked' if cmd == 'block' else 'unblocked'].format(n=self.tag(uid))
    do_unblock = do_block

    async def do_forget(self, user, rest, t, here, mine, cmd):
        uid = self.find(rest[0]) if rest else here
        if not rest and not here:
            return t['which'].format(c='/' + cmd)
        if uid not in self.players:
            return t['nobody']
        name = self.tag(uid)
        if [x.lower() for x in rest[1:]] != ['yes']:
            return t['sure'].format(n=name, i=uid)
        del self.players[uid]
        for k in [k for k in self.done if k[0] == uid]:
            del self.done[k]
        self.support.forget(uid)
        self.touch()
        return t['forgot'].format(n=name)

    def sums(self):
        a = [self.run(k, '!about', {})['res'] for k, p in list(self.players.items()) if p['s']]
        return {k: sum(x[k] for x in a) for k in ('balance', 'worth', 'waiting', 'cases', 'ups', 'wins', 'wait', 'out')}

    async def do_gifts(self, user, rest, t, here, mine, cmd):
        got = {}
        rows = [[g['id'], g.get('k') or 1] for p in self.players.values() if p['s'] for g in p['s'].get('gifts') or []]
        for name, v in json.loads(self.js.eval(f'JSON.stringify({json.dumps(rows)}.map(([id, k]) => [GIFTS[id].en, worth(id, k)]))')):
            q = got.setdefault(name, [0, 0])
            q[0], q[1] = q[0] + 1, q[1] + v
        s, list_ = self.sums(), sorted(got.items(), key=lambda x: -x[1][1])
        wait = [o for p in self.players.values() if p['s'] for o in p['s'].get('outs') or [] if o['st'] == 'wait']
        out = t['gifts'].format(q=len(rows), v=stars(s['worth'])) + '\n' + '\n'.join(f'{n} × {q}: {stars(v)} ★' for n, (q, v) in list_[:60]) + ('\n' + t['more'].format(n=len(list_) - 60) if len(list_) > 60 else '') if rows else t['nogifts']
        return out + ('\n\n' + t['waits'].format(q=sum(len(o['items']) for o in wait), v=stars(s['waiting'])) if wait else '')

    async def do_stats(self, user, rest, t, here, mine, cmd):
        s = self.sums()
        return t['stats'].format(all=len(self.players), day=len([1 for p in self.players.values() if time.time() - p.get('t', 0) < 86400]), tops=self.bank.get('tops', 0), **{k: stars(s[k]) for k in ('cases', 'ups', 'wins', 'out', 'wait')})

    async def do_money(self, user, rest, t, here, mine, cmd):
        s, b = self.sums(), self.bank
        held = s['balance'] + s['worth'] + s['waiting']
        left = b.get('base', 0) - held - b.get('out', 0)
        out = t['money'].format(s=stars(b.get('stars', 0)), ton=b.get('ton', 0), nft=b.get('nft', 0), base=stars(b.get('base', 0)), held=stars(held), out=stars(b.get('out', 0)), rest=stars(left))
        return out + '\n\n' + (t['shares'] + '\n' + '\n'.join(f'{k} {v}%: {stars(max(0, left) * v / 100)}' for k, v in self.shares.items()) if self.shares else t['nosplit'])

    async def do_split(self, user, rest, t, here, mine, cmd):
        pairs = re.findall(r'(@\w{4,32})\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*%?', ' '.join(rest))
        shares = {k.lower(): float(v.replace(',', '.')) for k, v in pairs}
        if len(pairs) < 1 or len(shares) != len(pairs) or abs(sum(shares.values()) - 100) > .001:
            return t['badsplit']
        self.shares = {k: int(v) if v == int(v) else v for k, v in shares.items()}
        self.touch()
        return await self.do_money(user, [], t, here, mine, cmd)

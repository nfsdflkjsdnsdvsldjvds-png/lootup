"""The game itself: players, balances, items, results, withdrawals, and who may do what.

The rules, prices and chances are in core.js, the same lines the page runs (tools/core.py takes them from scripts/game.js). This file keeps the data and lets the admins in.
Every action of a player is one call of core.js on a copy of the player's data: it either happens as a whole or not at all.

PAYMENTS are in Telegram Stars (TON and NFTs: deposits.py), 1 Telegram Star = 1 Star in the game, the unit of the game. invoice() makes the link the page opens, checkout() lets Telegram take the Stars, paid() credits them.
Only Telegram's own message about the payment gives Stars, never the page. A payment, the balance and the ledger are written together, and Telegram's number of the payment counts only once.
After an approved withdrawal an admin sends the NFT by hand.

Data: the database, see db.py. Every action is written there as one transaction before the player gets the answer. The players are also kept in memory. When a write fails, or another
server has taken over, nobody knows for sure what is in the database: the memory is thrown away, and the next request reads everything again.
The backup is one encrypted file in the admins' Telegram group, lootup-game.bin, saved a few seconds after every change. It is read only when the database has no players:
that is the first start with a new database.
"""
import asyncio, gzip, hashlib, json, logging, os, re, secrets, time
from collections import OrderedDict, defaultdict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib.parse import parse_qsl

from aiohttp import ClientSession, ClientTimeout
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from py_mini_racer import MiniRacer

from constants import BOT, SETTINGS, SHARED, TEXTS, Broken
from db import ERRORS, Db, Taken
from deposits import Deposits
from looks import Looks
from posts import GAME

log = logging.getLogger('game')
HERE = os.path.dirname(os.path.abspath(__file__))
SAVE = BOT['saveAfterSeconds']['game']                    # seconds between a change and its saving
PRICES = BOT['saveAfterSeconds']['prices']                # the same for new prices while nobody plays
PER_MINUTE = BOT['players']['actionsPerMinute']             # actions of one player
RATE = SETTINGS['links']['coinPrice']      # the price of TON
PLAYS = {'state', 'invoice', 'check', 'open', 'upgrade', 'sell', 'buy', 'out', 'unout', 'make', 'unmake', 'client', 'quote', 'gift', 'arrived', 'rate', 'gram', 'rocket', 'land', 'flight', 'cow', 'step', 'take'}
PRICED = {'rocket', 'cow', 'open', 'upgrade', 'sell', 'buy', 'out', 'make'}      # these need the prices the player has seen
CASE = re.compile(r'c_\w{1,20}_\d[0-9a-z]{6,24}_[A-Za-z0-9_-]{0,120}', re.ASCII)
READS = ('state', '!about', '!quote')      # these change nothing
PAYLOAD = re.compile(r'lu1:([0-9a-f]{24}):(.{0,20})')      # what an invoice carries: the number of the payment and the promo code
INVOICE = 3600                             # seconds an invoice can be paid
RANK = {'': 0, 'support': 1, 'admin': 2, 'owner': 3}


class No(Exception):
    """The action did not happen, with the reason for the page"""


class Wait(Exception):
    """Not possible right now, the page asks again"""


class Store:
    """The backup: the file in the group. Without the group there is only the database"""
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
COMMANDS = {'admin': 1, 'player': 1, 'stats': 2, 'give': 2, 'luck': 2, 'block': 2, 'unblock': 2, 'admins': 3, 'addadmin': 3, 'removeadmin': 3, 'money': 3, 'split': 3, 'forget': 3, 'refund': 3, 'gifts': 2, 'deposits': 2}


class Game:
    def __init__(self, market, secret, approved, seeds=(), store=None, db=None):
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
        self.put_at = time.monotonic()                    # when the database was written last
        self.flying = {}                                  # players whose page waits for the end of a flight
        self.locks, self.done, self.count = defaultdict(asyncio.Lock), OrderedDict(), defaultdict(deque)
        self.batch, self.owed, self.wrote = None, set(), {}      # the players an action changes; those still to be written; when each was last written
        self.turn, self.paying, self.jobs = asyncio.Lock(), asyncio.Lock(), set()      # one action at a time, one payment at a time
        self.thread = ThreadPoolExecutor(1, 'database')
        self.deposits = Deposits(self, market)
        self.looks = Looks(self)
        try:
            self.db = db or Db()
        except Exception as e:                            # the message of Postgres may hold a part of the address
            self.js.close()
            raise Broken(f'The database can’t be opened: {e if isinstance(e, (OSError, RuntimeError)) else type(e).__name__}') from None

    # ------------------------------------------------------------ data
    def meta(self):
        return {'team': self.team, 'bank': self.bank, 'shares': self.shares, 'owner': self.owner, 'at': self.at}

    async def use(self, what, *args):
        """A call of db.py, in its own thread, so that the others don't wait for the network"""
        try:
            return await asyncio.get_running_loop().run_in_executor(self.thread, what, *args)
        except ERRORS as e:
            log.error('The database: %s', type(e).__name__)
            raise Wait from None

    async def put(self, players, why=None, pays=()):
        """Writes. Wait: it did not work, or nobody knows"""
        try:
            await self.use(self.db.write, *self.db.job(players, self.meta(), why, pays))
            self.put_at = time.monotonic()
        except BaseException as e:
            self.drop()
            if not isinstance(e, Exception):
                raise
            if not isinstance(e, Wait):
                log.error('%s', 'Another server has taken over' if isinstance(e, Taken) else f'The database: {type(e).__name__} {e}')
            raise (No('server problem') if isinstance(e, ValueError) else Wait) from None

    def drop(self):
        """What is in memory may be wrong. ready() reads it again"""
        self.loaded, self.players, self.wrote = False, {}, {}
        self.owed.clear()

    async def note(self, *pays):
        async with self.turn:
            if not self.loaded:
                raise Wait
            await self.put({}, None, pays)

    async def flush(self, *uids):
        """Writes what is not an action of a player: rights, prices, blocked and deleted players"""
        self.owed.update(uids)
        async with self.turn:
            if not self.loaded:
                raise Wait
            await self.put({k: self.players.get(k) for k in self.owed})
            self.owed.clear()
        self.backup()

    async def quiet(self):
        """flush() when the main thing is already written: a problem here must not undo or repeat it"""
        try:
            await self.flush()
        except (No, Wait):
            pass

    def touch(self):
        """The same a moment later, for things that come again if they get lost"""
        job = asyncio.create_task(self.quiet())
        self.jobs.add(job)
        job.add_done_callback(self.jobs.discard)
        self.backup()

    def backup(self):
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
                await self.store.save({'v': 1, 'players': self.players, 'payments': await self.use(self.db.payments), **self.meta()})
                return True
            except Exception as e:                        # a failed save is tried again
                self.backup()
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
                here = await self.use(self.db.claim)
                d = {**await self.use(self.db.meta), 'players': await self.use(self.db.players)} if here else await self.store.load() if self.support.group else None
            except InvalidTag:
                self.trouble = 'the saved data were made with another SETUP_KEY'
                raise Wait
            except Exception as e:
                self.trouble = 'the saved data can’t be read right now'
                log.warning('The game was not loaded: %s', type(e).__name__)
                raise Wait
            if d:
                self.players, self.team, self.bank, self.shares = d['players'], d.get('team') or {}, d.get('bank') or {}, d.get('shares') or {}
                self.owner = self.owner or d.get('owner') or 0
                if d.get('at'):
                    self.take(d['at'])
            try:                                          # the backup goes into the empty database as a whole
                await self.use(self.db.write, *self.db.job({} if here else self.players, self.meta(), {k: ('import', '') for k in self.players}, () if here or not d else d.get('payments') or ()))
            except Exception as e:
                self.trouble = 'the database can’t be written right now'
                log.error('The database: %s', type(e).__name__)
                raise Wait
            self.loaded, self.trouble, self.put_at = True, '', time.monotonic()
            if self.looks.at:                             # read again after a problem: the prices in memory are newer than the written ones
                self.fresh_looks()

    async def close(self):
        await self.deposits.close()
        await self.looks.close()
        for job in (self.saver, self.asking):
            if job:
                job.cancel()
        try:
            await asyncio.wait_for(self.flush(), 8)
        except Exception:
            pass
        try:
            await asyncio.wait_for(self.save(), 8)
        except Exception:
            pass
        await self.use(self.db.close)
        self.thread.shutdown(wait=False)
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
        """The price of TON and the promo codes, at most every five minutes. The prices of NFTs come from the hourly look, see looks.py"""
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
        if self.usd:
            self.renew({**self.at, 'usd': self.usd})

    def renew(self, at):
        at['ks'] = self.looks.ks or self.at.get('ks', {})
        at['who'] = {**self.at.get('who', {}), **{i: dict(w) for i, w in self.looks.who.items()}}
        if self.looks.looked:
            at['looked'] = dict(self.looks.looked)         # so that the look goes on after a restart
        if at != self.at:
            self.take(at)
            # The database sleeps while nobody writes, and Neon counts the hours it is awake. New prices count at once, and they are written with the next action
            # of a player anyway. Without players only every saveAfterSeconds.prices, and before the server stops
            if time.monotonic() - self.put_at >= PRICES:
                self.touch()

    def fresh_looks(self):
        """The hourly look at the market has ended"""
        none = self.looks.unsold if len(self.looks.unsold) <= 40 else self.at['none']      # more than that is a fault, not the market
        stars = {**self.at['stars'], **self.looks.floors}
        self.renew({**self.at, 'date': datetime.now(timezone.utc).date().isoformat(), 'stars': {k: v for k, v in sorted(stars.items()) if k not in none}, 'none': none})

    def wanted(self):
        return json.loads(self.js.call('wanted'))

    # ------------------------------------------------------------ players
    async def run(self, uid, act, args, day='', rid='', pay=None, now=None):
        """One action and all it gives to others, as one transaction, with the payment it belongs to. Nothing else runs meanwhile, so two actions never mix"""
        async with self.turn:
            if not self.loaded or uid not in self.players:
                raise Wait
            self.batch = {}
            try:
                d = self.step(uid, act, args, day, rid, now)
            except Exception as e:
                if self.batch:                            # it stopped in the middle
                    self.drop()
                if isinstance(e, No):
                    raise
                log.error('%s: %s', act, type(e).__name__)
                raise No('server problem') from None
            finally:
                why, self.batch = self.batch, None
            if why:
                if pay:
                    pay, why[uid] = {'brpt': d['res']['n'], **pay}, (act, pay['id'])
                await self.put({k: self.players[k] for k in why}, why, [pay] if pay else ())
                for k in why:
                    self.wrote[k] = time.time()
                self.backup()
            return d

    def step(self, uid, act, args, day, rid, now=None):
        p = self.players[uid]
        d = json.loads(self.js.call('play', json.dumps(p['s']) if p['s'] else '', act, json.dumps(args), secrets.token_hex(1024), uid, day, int((now or time.time()) * 1000)))
        if 'error' in d:
            if d['error'] == 'broken':
                log.error('%s: %s', act, d.get('why'))
                raise No('server problem')
            raise No(d['error'])
        if act not in READS or d.get('moved') or not p.get('saved') or act == 'state' and time.time() - self.wrote.get(uid, 0) > 600:      # looking around is noted every ten minutes
            self.batch.setdefault(uid, (act, rid))
            p['saved'] = 1
        if rid:
            p['r'] = rid                                  # together with the action, so that it isn't done twice even after a crash
        p['s'] = json.loads(d.pop('state'))
        self.effects(uid, d['fx'])
        return d

    def effects(self, uid, fx):
        """What an action gives to other players"""
        who = self.players[uid]
        for x in fx:
            to = x.get('to')
            if to in self.players and to != uid:
                if x['do'] == 'ref':
                    self.step(to, '!ref', {'n': x['n'], 'dep': x['dep'], 'id': uid, 'who': who['n'][:24]}, '', '')
                elif x['do'] == 'author':
                    self.step(to, '!author', {'n': x['n'], 'free': x.get('free', 0), 'code': x['code'], 'opens': x['opens'], 'who': x['who']}, '', '')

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
        out = {**d, 'now': int(time.time() * 1000), 'day': datetime.now(timezone.utc).date().isoformat(), 'v': self.version}
        if body.get('v') != self.version:
            out['prices'] = self.at
        if body.get('do') == 'state' and self.promo is not None:
            out['promo'] = self.promo
        return out

    async def play(self, user, body):
        """One action from the page"""
        arrived = time.time()                             # for the rocket the moment counts when the request got here, whatever it has to wait for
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
        if act != 'flight' and self.fast(uid):
            raise No('too many')
        if body.get('b') != self.build:
            raise No('build')
        if act == 'flight':
            await self.flight(uid)
        async with self.locks[uid]:
            await self.ready()                            # the action before this one may have lost the database
            uid, p = self.meet(user, start)
            if (uid, rid) in self.done:                   # the answer got lost on the way, the action isn't done twice
                return self.done[uid, rid]
            if rid == p.get('r'):
                return self.answer({'error': 'done already', **{k: v for k, v in (await self.run(uid, 'state', {})).items() if k in ('view', 'hist')}}, body)
            now = datetime.now(timezone.utc)
            day = str(body.get('day') or '')              # the models on offer change at midnight, the page may still show the ones from before
            if abs((now.date() - (datetime.fromisoformat(day).date() if re.fullmatch(r'20\d\d-\d\d-\d\d', day) else now.date())).days) > 1:
                day = ''
            if act in PRICED and body.get('v') != self.version:
                return self.answer({'error': 'prices'}, body)
            try:
                out = self.answer(await self.act(uid, p, act, body, day, user, arrived), body)
            except No as e:
                if str(e) in ('gone', 'flying', 'sending', 'stars', 'sent', 'waiting', 'later', 'changed', 'used code'):      # the page shows something old: it gets fresh data with the refusal
                    d = await self.run(uid, 'state', {})
                    return self.answer({'error': str(e), 'view': d['view'], 'hist': d['hist']}, body)
                raise
            if act not in ('state', 'check', 'quote', 'arrived', 'rate', 'flight'):
                self.done[uid, rid] = out
                while len(self.done) > 500:
                    self.done.popitem(last=False)
            return out

    async def flight(self, uid):
        """Waits until the player's rocket is gone or the money is taken, so that the page hears of it at once. Outside of all locks, because the player lands meanwhile"""
        self.flying[uid] = self.flying.get(uid, 0) + 1
        try:
            until = time.time() + 45
            while self.flying[uid] <= 3 and time.time() < until:
                f = (self.players.get(uid, {}).get('s') or {}).get('rk')
                if not f or time.time() * 1000 >= f['end']:
                    return
                await asyncio.sleep(max(.01, min(.15, f['end'] / 1000 - time.time())))
        finally:
            self.flying[uid] -= 1
            if not self.flying[uid]:
                del self.flying[uid]

    async def act(self, uid, p, act, body, day, user, arrived=None):
        if act == 'flight':
            return await self.run(uid, 'state', {})
        rid = '' if act == 'state' else str(body['rid'])[:40]
        g = lambda *keys: {k: body[k] for k in keys if body.get(k) is not None}
        if act == 'open' and body.get('code'):
            code = body['code']
            if not isinstance(code, str) or not CASE.fullmatch(code) or not secrets.compare_digest(self.approved(code).encode(), str(body.get('sign') or '').encode()):
                raise No('gone')
            return await self.run(uid, 'open', g('code', 'n'), day, rid)
        if act == 'open':
            return await self.run(uid, 'open', g('id', 'n'), day, rid)
        if act == 'upgrade':
            return await self.run(uid, 'upgrade', g('uids', 'stars', 'ch', 'mul', 'lock', 'target', 'chance'), day, rid)
        if act == 'rocket':
            return await self.run(uid, 'rocket', g('bet', 'auto', 'uids'), day, rid)
        if act == 'cow':
            return await self.run(uid, 'cow', g('bet', 'q', 'uids'), day, rid)
        if act in ('step', 'take'):
            return await self.run(uid, act, g('n'), '', rid)
        if act == 'land':
            return await self.run(uid, 'land', {}, '', rid, now=arrived)
        if act == 'invoice':
            return await self.invoice(uid, p, body)
        if act in ('quote', 'gift', 'arrived', 'rate', 'gram'):      # an NFT gift or Gram for a top-up
            return await self.deposits.page(uid, act, body, user)
        if act == 'check':                                # has Telegram confirmed the payment?
            pay = await self.use(self.db.payment, str(body.get('id') or ''))
            if not pay or pay['player_id'] != uid:
                raise No('gone')
            if pay['status'] == 'new':
                return {'res': {'st': 'new'}}
            now = await self.run(uid, 'state', {})
            return {'res': {'st': pay['status'], 'n': pay['brpt']}, 'view': now['view'], 'hist': now['hist']}
        if act == 'out':
            return await self.withdraw(uid, p, body, user, rid)
        if act == 'unout':
            d, n = await self.run(uid, 'unout', g('id'), '', rid), next((o.get('n') for o in p['s']['outs'] if o['id'] == body['id']), 0) or body['id']
            try:
                await self.support.unwithdrawn(user, n)
            except Exception as e:                        # the NFTs are back already, the old buttons do nothing any more
                log.warning('The admins did not hear of a cancelled withdrawal: %s', type(e).__name__)
            return d
        return await self.run(uid, act, g(*{'sell': ('uids', 'all'), 'buy': ('id',), 'make': ('name', 'box', 'ids'), 'unmake': ('id',), 'client': ('text',)}.get(act, ())), day, rid)

    # ------------------------------------------------------------ payments in Telegram Stars
    async def invoice(self, uid, p, body):
        """A link that opens Telegram's own payment window. Nothing is credited here"""
        if not self.support.on:
            raise No('no pay')
        stars_, code = body.get('amt'), str(body.get('code') or '')
        gets = (await self.run(uid, '!quote', {'n': stars_, 'code': code}))['res']['n']
        id_, t, now = secrets.token_hex(12), TEXT[p['l']], int(time.time())
        try:
            url = await self.support.api('createInvoiceLink', title=t['inv_t'].format(n=stars(gets)), description=t['inv_d'].format(n=stars(gets)), payload=f'lu1:{id_}:{code}',
                                         provider_token='', currency='XTR', prices=[{'label': t['inv_t'].format(n=stars(gets)), 'amount': stars_}])
        except Exception as e:
            log.warning('No invoice for %s Stars: %s %s', stars_, type(e).__name__, e)
            raise No('no pay') from None
        await self.note({'id': id_, 'player_id': uid, 'stars': stars_, 'code': code, 'status': 'new', 'created_at': now})
        await self.use(self.db.tidy, now - 86400)
        return {'res': {'id': id_, 'url': url, 'n': gets}}

    async def checkout(self, q):
        """Telegram asks whether it may take the Stars now, and waits ten seconds. Returns what is wrong, '' when all is right"""
        uid, t = str(q['from']['id']), TEXT['ru' if re.match(r'ru|uk|be|kk', str(q['from'].get('language_code') or ''), re.I) else 'en']
        try:
            await asyncio.wait_for(self.ready(), 7)
            x = PAYLOAD.fullmatch(str(q.get('invoice_payload') or ''))
            pay = await asyncio.wait_for(self.use(self.db.payment, x[1]), 2) if x else None
        except (Wait, asyncio.TimeoutError):
            return t['inv_busy']
        p = self.players.get(uid)
        if p and p.get('b'):
            return t['inv_no']
        if not pay or not p or pay['status'] != 'new' or pay['player_id'] != uid or q.get('currency') != 'XTR' or q.get('total_amount') != pay['stars'] or x[2] != pay['code'] \
                or time.time() - pay['created_at'] > INVOICE or pay['code'] and pay['code'] in (p['s'] or {}).get('promos', []):
            return t['inv_old']
        return ''

    async def paid(self, user, stars_, payload, charge):
        """Telegram has taken the Stars. Credits them once, however often it is called. An exception means: not credited, try again"""
        x, uid = PAYLOAD.fullmatch(payload or ''), str(user['id'])
        if not x or not charge:
            log.error('A payment that is not a top-up: %s Stars', stars_)
            return
        async with self.paying:                           # Telegram may send the same message twice at once
            await self.credit(user, uid, stars_, x, charge)
        await self.save()

    async def credit(self, user, uid, stars_, x, charge):
        await self.ready()
        if await self.use(self.db.charged, charge):
            return
        if uid not in self.players:
            self.meet(user)
        old, now = await self.use(self.db.payment, x[1]), int(time.time())
        id_ = x[1] if not old or old['status'] == 'new' and old['player_id'] == uid else secrets.token_hex(12)      # one link paid twice is two payments
        await self.run(uid, '!paid', {'n': stars_, 'code': x[2]}, pay={'id': id_, 'player_id': uid, 'stars': stars_, 'code': x[2], 'status': 'paid', 'charge_id': charge, 'created_at': old['created_at'] if old else now, 'paid_at': now})
        log.info('A payment of %s Stars is credited', stars_)

    async def refunded(self, charge):
        """Telegram has given the Stars back. Returns the Stars taken from the player, None when there was nothing to do"""
        async with self.paying:
            await self.ready()
            pay = await self.use(self.db.charged, charge)
            if not pay or pay['status'] == 'refunded':
                return None
            pay, took = {**pay, 'status': 'refunded', 'refunded_at': int(time.time())}, 0
            if pay['player_id'] in self.players:
                took = (await self.run(pay['player_id'], '!refund', {'stars': pay['stars'], 'n': pay['brpt']}, pay=pay))['res']['n']
            else:                                         # the player's data were deleted
                await self.note(pay)
                self.backup()
        await self.save()
        return took

    # ------------------------------------------------------------ withdrawals
    async def withdraw(self, uid, p, body, user, rid):
        """The NFTs leave the items at once, and the request with its number and amount goes to the topic for withdrawals"""
        if not self.support.on or not self.support.group:
            raise No('no group')
        last = p.get('r', '')
        x = next(f for f in (await self.run(uid, 'out', {'uids': body.get('uids')}, '', rid))['fx'] if f['do'] == 'out')
        n = self.bank['requests'] = self.bank.get('requests', 0) + 1
        await self.run(uid, '!numbered', {'id': x['id'], 'n': n})
        await self.save()                                 # before anybody sees the number, so it is never given twice
        try:
            chat = await self.support.withdrawal(user, n, lambda lang: self.describe(n, x, lang), lambda t: [[{'text': t['take'], 'callback_data': f'wy:{uid}:{x["id"]}'}, {'text': t['back'], 'callback_data': f'wn:{uid}:{x["id"]}'}]], {'q': len(x['list']), 'v': stars(x['v'])})
        except Exception as e:
            log.warning('A withdrawal did not reach the admins: %s', type(e).__name__)
            await self.run(uid, '!settle', {'id': x['id'], 'ok': False, 'undo': True}, '', last)      # the request did not happen, it may come again
            raise No('too many' if str(e) == 'many' else 'no group')
        now = await self.run(uid, 'state', {})
        return {'res': {'n': n, 'chat': chat}, 'view': now['view'], 'hist': now['hist']}

    def describe(self, n, x, lang):
        rows = '\n'.join(f"{i + 1}. {g['name']}, {g['model']}, {g['back']}" + (f": {stars(g['v'])} ★" if len(x['list']) > 1 else '') for i, g in enumerate(x['list']))
        return TEXT[lang]['w'].format(n=n, v=stars(x['v'])) + '\n\n' + rows

    def numbered(self, uid, number):
        return next((o.get('n') for o in self.players[uid]['s']['outs'] if o['id'] == number), 0) or number

    async def hold(self, uid, number):
        """An admin starts sending, the player can't cancel any more. Returns (the number of the request, whether it had been started before), 0: it is over"""
        await self.ready()
        if uid not in self.players:
            return 0, False
        try:
            await self.run(uid, '!hold', {'id': number})
        except No as e:
            return (self.numbered(uid, number), True) if str(e) == 'sending' else (0, False)
        return self.numbered(uid, number), False

    async def settle(self, uid, number, ok, held=False):
        """An admin has decided. Returns the number of the request, 0: somebody was faster"""
        await self.ready()
        if uid not in self.players:
            return 0
        try:
            d = (await self.run(uid, '!settle', {'id': number, 'ok': ok, 'held': held}))['res']
        except No:
            return 0
        if ok:
            self.bank['outs'], self.bank['out'] = self.bank.get('outs', 0) + 1, self.bank.get('out', 0) + d['v']
            await self.quiet()
        return self.numbered(uid, number)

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
        if not uid:
            self.team['@' + name.lower()] = {'l': role}
            await self.flush()
            return t['later'].format(n='@' + name, l=t[role], b=self.support.name)
        self.team[uid] = {'l': role, 'n': self.tag(uid), 'seed': name.lower()}
        await self.flush()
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
        await self.flush()
        return t['gone'].format(n='@' + name)

    async def do_player(self, user, rest, t, here, mine, cmd):
        uid = self.find(rest[0]) if rest else here
        if not rest and not here:
            return t['which'].format(c='/' + cmd)
        if uid not in self.players:
            return t['nobody']
        p, a = self.players[uid], (await self.run(uid, '!about', {}))['res']
        out = t['player'].format(n=p['n'] + (f" @{p['u']}" if p['u'] else ''), id=uid, t=datetime.fromtimestamp(p['t'], timezone.utc).strftime('%d.%m.%Y %H:%M UTC'), **{k: stars(a[k]) for k in ('level', 'dep', 'balance', 'free', 'marked', 'items', 'worth', 'cases', 'rides', 'walks', 'ups', 'wins', 'out', 'wait')})
        return (t['isblocked'] + '\n' if p.get('b') else '') + (t['islucky'].format(p=a['luck']) + '\n' if a['luck'] else '') + out + ('\n\n' + t['best'] + '\n' + '\n'.join(a['best']) if a['best'] else '')

    async def do_give(self, user, rest, t, here, mine, cmd):
        num = next((x for x in rest if re.fullmatch(r'[+−-]?\d{1,7}', x)), None) if len(rest) > 1 or here else None
        who = next((x for x in rest if x != num), '') if rest else ''
        uid = self.find(who) if who else here
        if not num:
            return t['num']
        if uid not in self.players:
            return t['nobody']
        n = int(num.replace('−', '-'))
        await self.run(uid, '!give', {'n': n})
        self.bank['given'] = self.bank.get('given', 0) + n
        await self.quiet()
        log.info('Test Stars from an admin: %s', n)
        return t['gave'].format(n=self.tag(uid), q=('+' if n > 0 else '') + stars(n), b=stars(self.players[uid]['s']['balance']))

    async def do_luck(self, user, rest, t, here, mine, cmd):
        """Demo mode of a player: /luck @name 20 raises the chances by 20%, 0 ends it. Counts only for free Stars from /give, and the player sees a badge at the top of the game.
        Without a name it is for the admin who writes: /luck switches 20% on and off, /luck on, /luck off and /luck 50 work too. In a player's topic it is for that player"""
        rest = [{'on': '20', 'off': '0'}.get(x.lower(), x) for x in rest]
        me = str(user.get('id'))
        if not here and not rest and me in self.players:
            rest = ['0' if (self.players[me]['s'] or {}).get('luck') else '20']
        num = next((x for x in rest if re.fullmatch(r'\+?\d{1,3}%?', x)), None)
        who = next((x for x in rest if x != num), '') if rest else ''
        uid = self.find(who) if who else here or me
        if not rest and not here:                         # the admin has not opened the game yet
            return t['nobody']
        if not num or int(num.strip('+%')) > 200:
            return t['lucknum']
        if uid not in self.players:
            return t['nobody']
        n = int(num.strip('+%'))
        await self.run(uid, '!luck', {'n': n})
        await self.flush(uid)
        log.info('Demo mode of a player: %s%%', n)
        return t['lucky' if n else 'luckoff'].format(n=self.tag(uid), p=n, f=stars(self.players[uid]['s']['free']))

    async def do_block(self, user, rest, t, here, mine, cmd):
        uid = self.find(rest[0]) if rest else here
        if not rest and not here:
            return t['which'].format(c='/' + cmd)
        if uid not in self.players:
            return t['nobody']
        if cmd == 'block' and (uid in self.team or uid == str(user['id']) or await self.level({'id': int(uid)}) == 'owner'):
            return t['noself']
        self.players[uid]['b'] = 1 if cmd == 'block' else 0
        await self.flush(uid)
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
        await self.flush(uid)
        return t['forgot'].format(n=name)

    async def do_refund(self, user, rest, t, here, mine, cmd):
        """/refund @name lists the payments of a player, /refund number yes gives the Stars back"""
        if not rest and not here:
            return t['which'].format(c='/' + cmd)
        pay = await self.use(self.db.payment, rest[0].lower()) if rest else None
        if not pay:
            uid = self.find(rest[0]) if rest else here
            if uid not in self.players:
                return t['nobody']
            day = lambda n: datetime.fromtimestamp(n, timezone.utc).strftime('%d.%m.%Y %H:%M')
            pays = await self.use(self.db.pay, "player_id = ? AND status <> 'new' ORDER BY paid_at DESC LIMIT 10", uid)
            rows = [f"{day(x['paid_at'])}: {stars(x['stars'])} ★" + (f" ({t['refdone']})" if x['status'] == 'refunded' else f"\n/refund {x['id']}") for x in pays]
            return '\n'.join([self.tag(uid)] + (rows or [t['refnone']]))
        if pay['status'] != 'paid':
            return t['refdone'] if pay['status'] == 'refunded' else t['refnone']
        n = self.tag(pay['player_id'])
        if [x.lower() for x in rest[1:]] != ['yes']:
            return t['refsure'].format(s=stars(pay['stars']), n=n, b=stars(pay['brpt']), i=pay['id'])
        try:
            await self.support.api('refundStarPayment', user_id=int(pay['player_id']), telegram_payment_charge_id=pay['charge_id'])
        except Exception as e:
            if 'ALREADY_REFUNDED' not in str(e):
                return t['reffail'].format(e=e)
        took = await self.refunded(pay['charge_id'])      # None: Telegram's own message about it was faster
        return t['refok'].format(s=stars(pay['stars']), n=n, b=stars(took) if took is not None else '…')

    async def sums(self):
        a = [(await self.run(k, '!about', {}))['res'] for k, p in list(self.players.items()) if p['s']]
        return {k: sum(x[k] for x in a) for k in ('balance', 'worth', 'waiting', 'cases', 'rides', 'walks', 'ups', 'wins', 'wait', 'out')}

    async def do_deposits(self, user, rest, t, here, mine, cmd):
        return await self.deposits.command(rest, 'ru' if t is TEXT['ru'] else 'en')

    async def do_gifts(self, user, rest, t, here, mine, cmd):
        got = {}
        rows = [[g['id'], g.get('k') or 1] for p in self.players.values() if p['s'] for g in p['s'].get('gifts') or []]
        for name, v in json.loads(self.js.eval(f'JSON.stringify({json.dumps(rows)}.map(([id, k]) => [GIFTS[id].en, worth(id, k)]))')):
            q = got.setdefault(name, [0, 0])
            q[0], q[1] = q[0] + 1, q[1] + v
        s, list_ = await self.sums(), sorted(got.items(), key=lambda x: -x[1][1])
        wait = [o for p in self.players.values() if p['s'] for o in p['s'].get('outs') or [] if o['st'] == 'wait']
        out = t['gifts'].format(q=len(rows), v=stars(s['worth'])) + '\n' + '\n'.join(f'{n} × {q}: {stars(v)} ★' for n, (q, v) in list_[:60]) + ('\n' + t['more'].format(n=len(list_) - 60) if len(list_) > 60 else '') if rows else t['nogifts']
        return out + ('\n\n' + t['waits'].format(q=sum(len(o['items']) for o in wait), v=stars(s['waiting'])) if wait else '')

    async def do_stats(self, user, rest, t, here, mine, cmd):
        s = await self.sums()
        return t['stats'].format(all=len(self.players), day=len([1 for p in self.players.values() if time.time() - p.get('t', 0) < 86400]), tops=(await self.use(self.db.received))[0], **{k: stars(s[k]) for k in ('cases', 'rides', 'walks', 'ups', 'wins', 'out', 'wait')})

    async def do_money(self, user, rest, t, here, mine, cmd):
        s, b = await self.sums(), self.bank
        held = s['balance'] + s['worth'] + s['waiting']
        q, got, back = await self.use(self.db.received)
        came = await self.use(self.db.deposited)
        left = got - back + sum(x[2] for x in came.values()) - held - b.get('out', 0)
        out = t['money'].format(q=q, s=stars(got), r=stars(back), held=stars(held), out=stars(b.get('out', 0)), rest=stars(left))
        if came:
            out += '\n' + t['came'].format(t=round(came.get('ton', (0, 0, 0))[1] / 1e9, 3), tb=stars(came.get('ton', (0, 0, 0))[2]), q=came.get('nft', (0, 0, 0))[0], nb=stars(came.get('nft', (0, 0, 0))[2]))
        return out + '\n\n' + (t['shares'] + '\n' + '\n'.join(f'{k} {v}%: {stars(max(0, left) * v / 100)}' for k, v in self.shares.items()) if self.shares else t['nosplit'])

    async def do_split(self, user, rest, t, here, mine, cmd):
        pairs = re.findall(r'(@\w{4,32})\s+(\d{1,3}(?:[.,]\d{1,2})?)\s*%?', ' '.join(rest))
        shares = {k.lower(): float(v.replace(',', '.')) for k, v in pairs}
        if len(pairs) < 1 or len(shares) != len(pairs) or abs(sum(shares.values()) - 100) > .001:
            return t['badsplit']
        self.shares = {k: int(v) if v == int(v) else v for k, v in shares.items()}
        await self.flush()
        return await self.do_money(user, [], t, here, mine, cmd)

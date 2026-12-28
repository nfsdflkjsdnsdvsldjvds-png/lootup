"""Deposits in TON and in NFTs, and /price: what an NFT is worth on the markets.

Both kinds are off until they are switched on in assets/data/bot.json, "deposits".

Nothing a player says counts as proof, no link, no screenshot. What counts:
  TON  the blockchain. The player sends TON to our wallet with a comment that belongs to one deposit. toncenter.com shows the finished transaction,
       and the amount that really arrived is credited.
  NFT  Telegram itself. The gift goes to the account connected on /setup, and that account is asked. All of this must be true, see proof():
       the gift belongs to that account now; it is in its list of gifts; Telegram's own message about it says that it was handed over, after the deposit
       was started, and the chat it stands in is the chat with this very player.
       A gift sent to any other admin can't be checked, because this server doesn't see that account.
Every proof (the hash of a transaction, the number of Telegram's message) is written with the deposit and counts once: the database refuses it a second time.

Price of an NFT, asked at that moment, times nft.share: the last finished sale of the same model (of the backdrop when it is Black) on Getgems, or without a key
the lowest price in TON on Telegram Market without the commission, or less when it was bought for less lately. See worth() and offered() in looks.py.
Telegram only says what the NFT is and whether it has arrived. With few or old sales, for an expensive NFT and for a price that looks staged an admin has to agree first: /deposits.
"""
import asyncio, base64, binascii, html, json, logging, os, re, secrets, time
from collections import OrderedDict
from datetime import datetime, timezone
from decimal import Decimal

from aiohttp import ClientSession, ClientTimeout
from telethon import errors
from telethon.tl import functions as f, types as t

from constants import BOT, SETTINGS, TEXTS, Broken

log = logging.getLogger('deposits')
CFG, TEXT = BOT['deposits'], TEXTS['deposits']
TON, NFT = CFG['ton'], CFG['nft']
NANO = 10 ** 9
STAR_USD, STAR_RATE = SETTINGS['prices']['starUsd'], SETTINGS['topUp']['brptPerStar']
SLUG = r'[A-Za-z0-9]{2,40}-\d{1,9}'
GRAM = SETTINGS['topUp']['gram']
FRAGMENT = 'https://fragment.com/stars/buy'
PACK = re.compile(r'name="stars" value="(\d+)"(?:(?!name="stars").)*?icon-ton">([\d,]+)(?:<span class="mini-frac">(\.\d+))?', re.S)
LINK = re.compile(r'(?:https?://)?(?:t\.me|telegram\.me)/nft/(' + SLUG + r')/?(?:\?\S*)?', re.I)
WEEK = 7 * 86400
PEEK = 3
key_of = lambda name: re.sub(r'[^a-z0-9]', '', (name or '').lower())
num = lambda n: f'{int(n):,}'.replace(',', ' ')
ton = lambda nano: f'{Decimal(nano) / NANO:.9f}'.rstrip('0').rstrip('.')


OPEN = bool(TON['wallet']) or NFT['on']


class Closed(Exception):
    """Not possible right now, with the name of the text for the player"""


def raw_address(text):
    """A TON address in the form the blockchain's data use, '' when it is wrong. The checksum finds typing mistakes"""
    if re.fullmatch(r'0:[0-9a-fA-F]{64}', text or ''):
        return text.upper()
    try:
        b = base64.urlsafe_b64decode((text or '').replace('+', '-').replace('/', '_'))
    except (ValueError, binascii.Error):
        return ''
    if len(b) != 36 or b[0] not in (0x11, 0x51) or b[1] != 0 or binascii.crc_hqx(b[:34], 0) != int.from_bytes(b[34:], 'big'):      # 0x91, 0xD1: the test network
        return ''
    return '0:' + b[2:34].hex().upper()


WALLET = raw_address(TON['wallet'])
if TON['wallet'] and not WALLET:
    raise Broken('assets/data/bot.json: deposits.ton.wallet is not a TON address')


RATES = (
    ('tonapi.io', 'https://tonapi.io/v2/rates', {'tokens': 'ton', 'currencies': 'usd'}, lambda d: d['rates']['TON']['prices']['USD']),
    ('coinbase.com', 'https://api.coinbase.com/v2/prices/TON-USD/spot', {}, lambda d: d['data']['amount']),
    ('kraken.com', 'https://api.kraken.com/0/public/Ticker', {'pair': 'TONUSD'}, lambda d: d['result']['TONUSD']['c'][0]),
    ('coingecko.com', 'https://api.coingecko.com/api/v3/simple/price', {'ids': 'the-open-network', 'vs_currencies': 'usd'}, lambda d: d['the-open-network']['usd']),
)


class Deposits:
    def __init__(self, game, market):
        self.game, self.market = game, market
        self.open, self.stale = [], True                  # deposits that nothing has come for yet, as the database had them; True: read them again
        self.web, self.wake, self.job, self.jobs = None, asyncio.Event(), None, set()
        self.quotes = OrderedDict()                       # (player, slug): (time, quote)
        self.usd, self.priced, self.pause, self.sources = 0.0, -1e9, -1e9, ''
        self.peeked = -1e9
        self.fragment, self.fragged = 0.0, -1e9           # Stars for 1 Gram on Fragment, and when it was asked last
        self.failed = ''                                  # why the last evaluation failed, for /bot
        self.scanned, self.lost = 0, OrderedDict()        # when the wallet was read last; transactions without a known comment
        self.name = ''                                    # the account that gets the NFTs

    @property
    def support(self):
        return self.game.support

    def lang(self, uid):
        return TEXT[self.game.players.get(str(uid), {}).get('l') or 'en']

    def start(self):
        if (WALLET or NFT['on']) and not self.job:
            self.job = asyncio.create_task(self.watch())

    async def close(self):
        for job in [self.job, *self.jobs]:
            if job:
                job.cancel()
        if self.web:
            await self.web.close()

    def later(self, work):
        """Looking at markets takes seconds, and the bot answers others meanwhile"""
        job = asyncio.create_task(work)
        self.jobs.add(job)
        job.add_done_callback(self.jobs.discard)

    async def get(self, url, headers=None, body=None, **params):
        """JSON from another server. With a body it is a POST"""
        if self.web is None:
            self.web = ClientSession(timeout=ClientTimeout(total=12))
        async with self.web.request('GET' if body is None else 'POST', url, params=params, headers=headers or {}, json=body) as a:
            if a.status != 200:
                raise ValueError(f'{url.split("/")[2]} says {a.status}')
            return await a.json(content_type=None)

    # ------------------------------------------------------------ prices
    async def coin(self):
        """Dollars for 1 TON, two minutes old at most. Any source may refuse a server that shares its address with others, so all are asked at once.
        Two have to agree roughly (or one and the last price we know), so that one wrong number never sets a price. The lowest one counts"""
        now = time.monotonic()
        if now - self.priced <= 120:
            return self.usd
        if now < self.pause:
            return self.known()
        async def ask(name, url, params, read):
            try:
                usd = float(read(await asyncio.wait_for(self.get(url, **params), 6)))
                return name, usd if .01 < usd < 1000 else 0, '' if .01 < usd < 1000 else 'wrong number'
            except Exception as e:
                return name, 0, str(e)[:60] if isinstance(e, ValueError) else type(e).__name__
        got = await asyncio.gather(*(ask(*s) for s in RATES))
        found = sorted(usd for _, usd, _ in got if usd)
        if len(found) == 1:
            found = sorted([*found, self.usd or self.game.usd or self.game.at['usd']])
        middle = found[(len(found) - 1) // 2] if found else 0
        found = [usd for usd in found if .75 < usd / middle < 1.33]
        self.sources = ', '.join(f"{name}: {why or 'ok'}" for name, _, why in got)
        if len(found) < 2:
            log.error('No price of TON. %s', self.sources)
            self.pause = now + 30
            return self.known()
        if any(why for *_, why in got):
            log.warning('The price of TON: %s', self.sources)
        self.usd, self.priced = found[0], time.monotonic()
        return self.usd

    def known(self):
        """While no source answers, the last price is good for a quarter of an hour"""
        if self.usd and time.monotonic() - self.priced < 900:
            return self.usd
        raise Closed('rate')

    async def page_of(self, url):
        if self.web is None:
            self.web = ClientSession(timeout=ClientTimeout(total=12))
        async with self.web.get(url, headers={'User-Agent': 'Mozilla/5.0'}) as a:
            if a.status != 200:
                raise ValueError(f'{url.split("/")[2]} says {a.status}')
            return await a.text()

    async def stars(self):
        """Telegram Stars for 1 Gram (the coin of the TON network, called Toncoin until June 2026), as Fragment sells them.
        Without an answer from Fragment, or with one far from the market, its price of a Star in dollars counts"""
        usual, now = await self.coin() / GRAM['starUsd'], time.monotonic()
        if now - self.fragged > 300:
            self.fragged = now
            try:
                self.fragment = stars_of(await asyncio.wait_for(self.page_of(FRAGMENT), 6))
            except Exception as e:
                self.fragment = 0.0
                log.warning('Fragment: %s', str(e)[:60] or type(e).__name__)
        return round(self.fragment if .8 < self.fragment / usual < 1.25 else usual, 2)

    async def rate(self):
        """Stars for 1 Gram"""
        return await self.stars() * STAR_RATE

    async def about(self, slug):
        """What Telegram says about the NFT: {gift, model, backdrop}"""
        try:
            return await self.market.about(slug)
        except Exception as e:                            # a lost connection opens again with the next request
            if getattr(e, 'code', '') not in ('Telegram busy', 'Telegram did not answer'):
                raise
            await asyncio.sleep(1)
            return await self.market.about(slug)

    def fail(self, who, why):
        log.warning('%s: %s', who, why)
        self.failed = f"{datetime.now(timezone.utc).isoformat(timespec='seconds')} {who}: {why}"

    async def quote(self, slug):
        """{gift, model, backdrop, market, sales: {model, backdrop, collection, last}, by, low, brpt, review}, prices in Stars. Never remembered here: a deposit needs today's price"""
        rate = await self.coin() / STAR_USD               # Stars for 1 TON
        try:
            p = await self.about(slug)
        except Exception as e:                            # Problem from server.py, or Telegram's own error
            code = getattr(e, 'code', '')
            if code in ('gift not found', 'burned'):
                raise Closed('nogift') from None
            self.fail('Telegram', code if isinstance(code, str) and code else type(e).__name__)
            raise Closed('market') from None
        try:
            x = await self.game.looks.value(p['gift'], p['model'], p['backdrop'])
        except Exception as e:
            self.fail('The market', getattr(e, 'code', '') if isinstance(getattr(e, 'code', ''), str) and getattr(e, 'code', '') else str(e)[:80] if isinstance(e, ValueError) else type(e).__name__)
            raise Closed('market') from None
        low = int(x['price'] * rate) if x else 0
        brpt = int(low * NFT['share'] * STAR_RATE)
        if brpt < 1:
            raise Closed('noprice')
        return {'gift': p['gift'], 'model': p['model'], 'backdrop': p['backdrop'], 'market': x['market'], 'sales': {k: int(v * rate) for k, v in x['sales'].items()}, 'by': x['by'], 'low': low, 'brpt': brpt,
                'review': x['review'] or ('big' if low > NFT['reviewOver'] else '')}

    # ------------------------------------------------------------ what players write
    async def heard(self, m, lang, busy):
        """True: this message was for us"""
        text, uid, x = (m.get('text') or '').strip(), m['from']['id'], TEXT[lang]
        cmd = re.match(r'/(deposit|price)(?:@\w+)?(?:\s+(.*))?$', text, re.S | re.I)
        link = LINK.fullmatch(cmd[2].strip() if cmd and cmd[2] else text)
        if not cmd and not link:
            return False
        if busy(uid):
            await self.support.say(uid, x['slow'])
            return True
        if link:
            self.later(self.show(m['from'], link[1], x))
        elif cmd[1].lower() == 'price':
            await self.support.say(uid, x['price'])
        elif not cmd[2]:
            await self.menu(uid, x)
        else:
            self.later(self.guard(uid, x, self.ask_ton(m['from'], cmd[2].strip().replace(',', '.'), x)))
        return True

    async def menu(self, uid, x):
        if not WALLET:
            return await self.support.say(uid, x['onlynft' if NFT['on'] else 'noton'])
        rows = [[{'text': f'{n} Gram', 'callback_data': f'dt:{n}'} for n in TON['buttons']]]
        await self.support.say(uid, x['ton'].format(a=TON['min'], b=TON['max']) + ('\n\n' + x['alsonft'] if NFT['on'] else ''), rows)

    async def tap(self, q):
        """The buttons below our messages. True: it was one of them"""
        what, user, m = q.get('data') or '', q['from'], q.get('message') or {}
        a, b, c = (re.fullmatch(p, what) for p in (r'dt:(\d{1,6})', r'dn:(' + SLUG + ')', r'dc:([a-z0-9]{10})'))
        if not (a or b or c) or (m.get('chat') or {}).get('type') != 'private':
            return False
        await self.support.attempt('answerCallbackQuery', callback_query_id=q['id'])
        x = TEXT['ru' if re.match('ru|uk|be|kk', user.get('language_code') or '') else 'en']
        if self.support.busy(user['id']):
            return True
        if a:
            work = self.ask_ton(user, a[1], x)
        elif b:
            work = self.ask_nft(user, b[1], x)
        else:
            work = self.again(user, c[1], x)
        self.later(self.guard(user['id'], x, work))
        return True

    async def guard(self, uid, x, work):
        try:
            await work
        except Closed as e:
            await self.support.attempt('sendMessage', chat_id=uid, text=x[str(e)])
        except Exception as e:
            log.error('A deposit: %s', type(e).__name__)
            await self.support.attempt('sendMessage', chat_id=uid, text=x['trouble'])

    async def show(self, user, slug, x):
        async def work():
            await self.support.attempt('sendChatAction', chat_id=user['id'], action='typing')
            d = await self.quote(slug)
            rows = '\n'.join(f"{x['by_' + k]}: {num(v)} ★" for k, v in d['sales'].items())
            out = x['worth' if d['market'] == 'Getgems' else 'worthtg'].format(g=d['gift'], m=d['model'] or '?', b=d['backdrop'] or '?', rows=rows, by=x['by_' + d['by']].lower(), low=num(d['low']), cut=round(100 - NFT['share'] * 100), n=num(d['brpt']))
            if NFT['on']:
                self.keep(user['id'], d)
            out += '\n\n' + (x['nonft'] if not NFT['on'] else x['review'] if d['review'] else x['offer'])
            await self.support.say(user['id'], out, [[{'text': x['send'], 'callback_data': f'dn:{d["gift"]}'}]] if NFT['on'] else None)
        await self.guard(user['id'], x, work())

    # ------------------------------------------------------------ a deposit begins
    async def player(self, user):
        await self.game.ready()
        async with self.game.turn:
            uid, p = self.game.meet(user)
        if p.get('b'):
            raise Closed('blocked')
        now = int(time.time())
        if len([d for d in await self.game.use(self.game.db.deposits, "player_id = ? AND status = 'new' AND created_at > ?", uid, now - 3600)]) >= 5:
            raise Closed('many')
        if not p['s']:                                    # somebody who has never opened the game gets an account, so that there is something to credit
            await self.game.run(uid, 'state', {})
        return uid, now

    async def begin_ton(self, user, amount, code=''):
        """From now on a transfer with this comment is expected. From the Mini App: a changed amount keeps the comment, so an earlier transfer is still recognised"""
        if not WALLET:
            raise Closed('noton')
        if not re.fullmatch(r'\d{1,7}(\.\d{1,9})?', amount, re.ASCII):
            raise Closed('howton')
        want = Decimal(amount)
        nano = int(want * NANO)
        if not TON['min'] <= want <= TON['max']:
            raise Closed('howton')
        rate = await self.rate()
        async with self.game.paying:
            await self.game.ready()
            now = int(time.time())
            d = next(iter(await self.game.use(self.game.db.deposits, "player_id = ? AND kind = 'ton' AND status = 'new' AND details <> '' AND created_at > ? ORDER BY created_at DESC LIMIT 1", str(user['id']), now - 3600)), None) if code is not None else None
            if not d:
                uid, now = await self.player(user)
                d = {'id': new_id(), 'player_id': uid, 'kind': 'ton', 'asset': ''}
            d = {**d, 'amount': nano, 'brpt': credit_of(nano, rate), 'rate': rate, 'status': 'new', 'created_at': now, 'details': '' if code is None else json.dumps({'code': code})}
            await self.game.note(d)
        self.stale = True
        self.wake.set()
        return d, f"https://app.tonkeeper.com/transfer/{TON['wallet']}?amount={nano}&text={d['id']}"

    async def ask_ton(self, user, amount, x):
        d, url = await self.begin_ton(user, amount, None)
        uid, nano = d['player_id'], d['amount']
        await self.support.say(int(uid), x['payton'].format(a=ton(nano), w=html.escape(TON['wallet']), c=d['id'], n=num(d['brpt']), m=TON['minutes']),
                               [[{'text': x['open'], 'url': url}], [{'text': x['check'], 'callback_data': 'dc:' + d['id']}]], parse_mode='HTML')

    async def receiver(self):
        """The @name that gets the NFTs. It has to be the connected account: what goes to any other can't be checked"""
        if not self.name:
            me = next(iter(await self.market.call(f.users.GetUsersRequest(id=[t.InputUserSelf()]))), None)
            self.name = (me and (me.username or next((u.username for u in me.usernames or [] if u.active), ''))) or ''
            if me:
                self.market.me = me.id
        if self.name.lower() != NFT['account'].lower():
            log.error('NFT deposits are closed: the account connected on /setup is not @%s', NFT['account'])
            raise Closed('nonft')
        return self.name

    async def status(self):
        """For /bot"""
        try:
            nft = 'ready' if NFT['on'] and await self.receiver() else 'off'
        except Closed:
            nft = f"closed: connect @{NFT['account']} on /setup"
        except Exception:
            nft = 'the connected account doesn’t answer'
        try:
            await self.coin()
        except Closed:
            pass
        return {'TON price': self.sources, 'last failed evaluation': self.failed or 'none', 'TON deposits': 'ready' if WALLET else 'off', 'NFT deposits': nft}

    async def page(self, uid, act, body, user):
        """The tab "NFT gift" of the top-up in the Mini App: the price, the start of a deposit, and whether the gift has arrived"""
        from game import No
        if act not in ('arrived', 'rate') and self.support.busy(user['id']):
            raise No('too many')
        try:
            if act == 'arrived':
                d = await self.look(str(body.get('id') or ''), uid)
                now = await self.game.run(uid, 'state', {})
                return {'res': {'st': d['status'], 'n': d['brpt']}, 'view': now['view'], 'hist': now['hist']}
            if act == 'rate':
                if not WALLET:
                    raise No('noton')
                return {'res': {'stars': await self.stars(), 'lo': TON['min'], 'hi': TON['max']}}
            if act == 'gram':
                code = str(body.get('code') or '')
                if code and code not in (self.game.promo or []):
                    raise No('no code')
                if code and code in (self.game.players[uid]['s'] or {}).get('promos', []):
                    raise No('used code')
                d, url = await self.begin_ton(user, str(body.get('amt') or ''), code)
                return {'res': {'id': d['id'], 'to': TON['wallet'], 'amt': ton(d['amount']), 'nano': str(d['amount']), 'url': url, 'n': d['brpt'] + (d['brpt'] * SETTINGS['topUp']['promoBonus'] // 100 if code else 0), 'minutes': TON['minutes'], 'st': 'new'}}
            slug = str(body.get('gift') or '')
            if not re.fullmatch(SLUG, slug):
                raise No('nogift')
            if act == 'quote':
                q = await self.quote(slug)
                self.keep(user['id'], q)
                return {'res': {**q, 'cut': round(100 - NFT['share'] * 100)}}
            d, q, to = await self.begin_nft(user, slug)
            return {'res': {'id': d['id'], 'gift': q['gift'], 'to': to, 'n': d['brpt'], 'minutes': NFT['minutes'], 'st': 'new'}}
        except Closed as e:
            raise No(str(e)) from None
        except No:
            raise
        except Exception as e:
            log.error('A gift from the page: %s', type(e).__name__)
            raise No('trouble') from None

    def keep(self, who, q):
        self.quotes[who, key_of(q['gift'])] = (time.monotonic(), q)
        while len(self.quotes) > 500:
            self.quotes.popitem(last=False)

    async def ask_nft(self, user, slug, x):
        d, q, to = await self.begin_nft(user, slug)
        await self.support.say(user['id'], x['paynft'].format(g=q['gift'], to=to, n=num(q['brpt']), m=NFT['minutes']) + ('\n\n' + x['review'] if q['review'] else ''),
                               [[{'text': q['gift'], 'url': f"https://t.me/nft/{q['gift']}"}], [{'text': x['check'], 'callback_data': 'dc:' + d['id']}]])

    async def begin_nft(self, user, slug):
        """From now on this gift from this player is expected"""
        if not NFT['on']:
            raise Closed('nonft')
        uid, now = await self.player(user)
        at, q = self.quotes.get((user['id'], key_of(slug)), (-1e9, None))
        if time.monotonic() - at > 300:
            q = await self.quote(slug)
        to, gift = await self.receiver(), await self.now(slug)
        owner = getattr(gift.owner_id, 'user_id', 0)
        if owner and owner != user['id']:
            raise Closed('notyours')
        if gift.owner_address or gift.gift_address and not owner:
            raise Closed('onchain')
        for old in await self.game.use(self.game.db.deposits, "player_id = ? AND kind = 'nft' AND asset = ? AND status = 'new'", uid, gift.slug.lower()):
            await self.game.note({**old, 'status': 'old'})      # the new price replaces the one from before
        d = {'id': new_id(), 'player_id': uid, 'kind': 'nft', 'asset': gift.slug.lower(), 'amount': 0, 'brpt': q['brpt'], 'rate': 0, 'status': 'new', 'created_at': now, 'details': json.dumps(q, ensure_ascii=False)}
        await self.game.note(d)
        self.stale = True
        self.wake.set()
        return d, {**q, 'gift': gift.slug}, to

    async def look(self, id_, uid):
        """The deposit, after looking whether something has come for it"""
        d = next(iter(await self.game.use(self.game.db.deposits, 'id = ? AND player_id = ?', id_, uid)), None)
        if not d:
            raise Closed('trouble')
        if d['status'] == 'new':
            if d['kind'] == 'nft':
                await self.look_nft([d])
            elif time.monotonic() - self.peeked >= PEEK:  # pages ask every few seconds, one look at the wallet answers them all
                self.peeked = time.monotonic()
                await self.look_ton()
            d = (await self.game.use(self.game.db.deposits, 'id = ?', id_))[0]
        return d

    async def again(self, user, id_, x):
        d = await self.look(id_, str(user['id']))
        if d['status'] != 'paid':                         # a credited one has got its own message
            raise Closed({'new': 'notyet', 'review': 'waits'}.get(d['status'], 'over'))

    # ------------------------------------------------------------ did it arrive?
    async def watch(self):
        """Often while somebody is paying, rarely otherwise. After a start it finds what came while the server slept"""
        while True:
            try:
                await self.support.started.wait()
                await self.game.ready()
                pause = await self.round()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log.warning('Looking for deposits: %s', type(e).__name__)
                pause = 60
            self.wake.clear()
            try:
                await asyncio.wait_for(self.wake.wait(), pause)
                await asyncio.sleep(10)
            except asyncio.TimeoutError:
                pass

    async def round(self):
        """One look, returns the seconds until the next one. The database is only read after a change, so that it can sleep: Neon counts the hours it is awake"""
        now = time.time()
        if self.stale:
            self.stale = False
            try:
                self.open = await self.game.use(self.game.db.deposits, "status = 'new' AND created_at > ?", int(now) - WEEK)
            except BaseException:
                self.stale = True
                raise
        self.open = [d for d in self.open if d['created_at'] > now - WEEK]
        if WALLET and any(d['kind'] == 'ton' for d in self.open):
            await self.look_ton()
        if NFT['on'] and (gifts := [d for d in self.open if d['kind'] == 'nft']):
            await self.look_nft(gifts)
        return 20 if any(now - d['created_at'] < 3600 for d in self.open) else 600

    async def look_ton(self):
        """Reads the incoming transactions of our wallet"""
        began = int(time.time())
        since = self.scanned - 900 if self.scanned else began - WEEK
        head = {'X-API-Key': k} if (k := os.environ.get('TONCENTER_KEY', '').strip()) else {}
        n = 0
        while True:
            part = (await self.get('https://toncenter.com/api/v3/transactions', head, account=WALLET, start_utime=str(since), limit='100', offset=str(n), sort='asc'))['transactions']
            for tx in part:
                got = incoming(tx)
                if got:
                    await self.came(*got)
            n += len(part)
            if len(part) < 100:
                break
            await asyncio.sleep(1.1)                      # one request a second without a key
        self.scanned = began

    async def came(self, hash_, nano, comment, sender, at):
        game, proof = self.game, 'ton:' + hash_
        async with game.paying:
            await game.ready()
            if await game.use(game.db.proven, proof):
                return
            d = next(iter(await game.use(game.db.deposits, "id = ? AND kind = 'ton'", comment.strip().lower())), None) if re.fullmatch(r'\s*[a-zA-Z0-9]{10}\s*', comment) else None
            if not d:
                self.lost[hash_] = (at, nano, sender, comment[:40])
                while len(self.lost) > 20:
                    self.lost.popitem(last=False)
                return
            rate = d['rate']
            if d['status'] != 'new' or at > d['created_at'] + TON['minutes'] * 60 + 120:      # too late, or the comment was used again: the lower of both rates
                rate = min(rate, await self.rate())
            brpt = credit_of(nano, rate)
            row = {**d, 'id': d['id'] if d['status'] == 'new' else new_id(), 'amount': nano, 'brpt': brpt, 'proof': proof, 'sender': sender, 'paid_at': int(time.time()), 'status': 'paid'}
            if brpt < 1:
                return
            await self.credit(row)
        await self.tell(row)

    async def now(self, slug):
        """The gift as Telegram has it at this moment, not from memory"""
        self.market.gifts.pop(slug.lower(), None)
        try:
            return await self.market.unique(slug)
        except Exception:
            raise Closed('nogift') from None

    async def look_nft(self, open_):
        """The latest gifts of the connected account against the open deposits"""
        want = {}
        for d in open_:
            want.setdefault(d['asset'], []).append(d)
        offset, first = '', min(d['created_at'] for d in open_)
        for _ in range(10):
            r = await self.market.call(f.payments.GetSavedStarGiftsRequest(peer=t.InputPeerSelf(), offset=offset, limit=100, exclude_unlimited=True))
            for g in r.gifts:
                slug = isinstance(g.gift, t.StarGiftUnique) and g.gift.slug.lower()
                if slug in want:
                    for d in want[slug]:
                        await self.check_nft(d, g)
            offset = r.next_offset
            if not offset or r.gifts and all(g.date.timestamp() < first for g in r.gifts if g.date):
                break

    async def proof(self, d, saved):
        """(number of Telegram's message, when) if this gift was handed over by this player for this deposit, otherwise why not"""
        if not saved.msg_id or saved.refunded or not saved.date or saved.date.timestamp() < d['created_at'] - 5:
            return 'before'
        gift = await self.now(d['asset'])
        if not self.market.me:
            await self.market.people()
        if getattr(gift.owner_id, 'user_id', 0) != self.market.me or gift.burned:
            return 'not ours'
        r = await self.market.call(f.messages.GetMessagesRequest(id=[t.InputMessageID(saved.msg_id)]))
        m = next((m for m in r.messages if isinstance(m, t.MessageService) and m.id == saved.msg_id), None)
        a = m and m.action
        if not isinstance(a, t.MessageActionStarGiftUnique) or m.out or not a.transferred or a.refunded or getattr(a.gift, 'slug', '').lower() != d['asset'] or m.date.timestamp() < d['created_at'] - 5:
            return 'no message'
        if not isinstance(m.peer_id, t.PeerUser) or str(m.peer_id.user_id) != d['player_id']:
            return 'somebody else'
        return m.id, int(m.date.timestamp())

    async def check_nft(self, d, saved):
        got = await self.proof(d, saved)
        if isinstance(got, str):
            if got != 'before':
                log.warning('An NFT for deposit %s is not proven: %s', d['id'], got)
            return
        id_, at = got
        game, proof, q = self.game, f'nft:{self.market.me}:{id_}', json.loads(d['details'])
        late = at > d['created_at'] + NFT['minutes'] * 60 + 120
        if late:                                          # the price was for half an hour: now the lower of both counts
            try:
                new = await self.quote(d['asset'])
                q = {**(new if new['brpt'] < q['brpt'] else q), 'review': new['review'] or q['review']}
            except Closed:
                q = {**q, 'review': 'late'}
        async with game.paying:
            await game.ready()
            d = (await game.use(game.db.deposits, 'id = ?', d['id']))[0]
            if d['status'] != 'new' or await game.use(game.db.proven, proof):
                return
            row = {**d, 'brpt': q['brpt'], 'details': json.dumps(q, ensure_ascii=False), 'proof': proof, 'sender': d['player_id'], 'paid_at': int(time.time()), 'status': 'review' if q['review'] else 'paid'}
            if row['status'] == 'paid':
                await self.credit(row)
            else:
                self.stale = True
                await game.note(row)
        await self.tell(row)

    async def credit(self, row):
        """The balance, the ledger and the deposit with its proof: one transaction. Only inside game.paying"""
        self.stale = True
        if row['player_id'] not in self.game.players:     # the account was deleted meanwhile
            row['status'] = 'review'
            return await self.game.note(row)
        gift = {'id': self.game.idof(row['asset'].rsplit('-', 1)[0]), 'num': int(row['asset'].rsplit('-', 1)[1])} if row['kind'] == 'nft' else {}
        code = json.loads(row.get('details') or '{}').get('code', '') if row['kind'] == 'ton' else ''
        row['brpt'] = (await self.game.run(row['player_id'], '!deposit', {'n': row['brpt'], 'by': row['kind'], 'code': code, **gift}, pay={k: v for k, v in row.items() if k != 'brpt'}))['res']['n']
        log.info('Deposit %s is credited: %s, %s Stars', row['id'], row['kind'], row['brpt'])

    async def tell(self, row):
        x, what = self.lang(row['player_id']), row['asset'] if row['kind'] == 'nft' else ton(row['amount']) + ' Gram'
        await self.support.attempt('sendMessage', chat_id=int(row['player_id']), text=x['done' if row['status'] == 'paid' else 'waits'].format(w=what, n=num(row['brpt'])))
        to, a = self.support.group or self.game.owner, TEXT[self.support.lang]
        if to:
            await self.support.attempt('sendMessage', chat_id=to, text=a['news'].format(s=a['s_' + row['status']], p=self.game.tag(row['player_id']), w=what, n=num(row['brpt'])) + (f"\n/deposits {row['id']} yes" if row['status'] == 'review' else ''))
        await self.game.save()

    # ------------------------------------------------------------ for the admins
    async def command(self, rest, lang):
        """/deposits: the latest. /deposits number yes [Stars]: credits one that waits. /deposits number no: closes it, the NFT goes back by hand"""
        x, game = TEXT[lang], self.game
        if rest:
            async with game.paying:
                d = next(iter(await game.use(game.db.deposits, 'id = ?', rest[0].lower())), None)
                if not d or d['status'] != 'review' or len(rest) < 2 or rest[1].lower() not in ('yes', 'no') or len(rest) > 2 and not re.fullmatch(r'[1-9]\d{0,8}', rest[2]):
                    return x['how']
                if rest[1].lower() == 'no':
                    await game.note({**d, 'status': 'refused'})
                    return x['refused'].format(i=d['id'])
                if d['player_id'] not in game.players:
                    return x['noplayer']
                row = {**d, 'brpt': int(rest[2]) if len(rest) > 2 else d['brpt'], 'status': 'paid'}
                await self.credit(row)
            await self.tell(row)
            return x['s_paid']
        rows = await game.use(game.db.deposits, "status <> 'new' AND status <> 'old' ORDER BY paid_at DESC LIMIT 12")
        when = lambda n: time.strftime('%d.%m %H:%M', time.gmtime(n))
        out = [f"{when(d['paid_at'])} {game.tag(d['player_id'])}: {d['asset'] or ton(d['amount']) + ' TON'}, {num(d['brpt'])} Stars, {x['s_' + d['status']]}" + (f"\n/deposits {d['id']} yes" if d['status'] == 'review' else '') for d in rows]
        out += [x['lost'].format(d=when(at), a=ton(nano), s=who[:12] + '…', c=comment or '-') for at, nano, who, comment in self.lost.values()]
        return '\n'.join(out) or x['none']


def new_id():
    """Also the comment of a TON transfer: ten letters and digits, none of them easy to mix up"""
    return ''.join(secrets.choice('abcdefghjkmnpqrstuvwxyz23456789') for _ in range(10))


def credit_of(nano, rate):
    return int(Decimal(nano) / NANO * Decimal(str(rate)))


def stars_of(page):
    """Stars for 1 Gram from Fragment's page: the biggest package up to 100 000 Stars has the most exact price"""
    packs = [(int(n), float(whole.replace(',', '') + part)) for n, whole, part in PACK.findall(page) if int(n) <= 100000]
    n, gram = max(packs, default=(0, 0))
    if not gram:
        raise ValueError('no prices on the page')
    return n / gram


def incoming(tx):
    """(hash, nanoTON, comment, sender, time) of a finished transfer to our wallet, None for everything else"""
    m = tx.get('in_msg') or {}
    if tx.get('emulated') or tx.get('finality', 'finalized') != 'finalized' or not m.get('source') or m.get('bounced') or tx.get('out_msgs'):      # with an answer the TON went back
        return None
    if str(m.get('destination', '')).upper() != WALLET or str(tx.get('account', '')).upper() != WALLET:
        return None
    text = (m.get('message_content') or {}).get('decoded') or {}
    return tx['hash'], int(m.get('value') or 0), str(text.get('comment') or '') if text.get('@type') == 'text_comment' else '', m['source'], int(tx['now'])

"""LootUp server. The prices come from Getgems, or from Telegram Market while there is no key for Getgems (looks.py).
Telegram, through the connected account, says what an NFT is and whether it has arrived.

  /?gift=DurovsGlasses-716  model, backdrop and symbol of one NFT
  /prices                   the price of every collection in the game, in Stars
  /setup                    one-time sign-in with a QR code, open only while no account is connected
  /case                     players' own cases: an admin approves one, everybody can check the approval
  /bot                      support inside the bot, see support.py
  /play                     the game: results, balances, items, withdrawals, see game.py. Payments are in Telegram Stars

With the connected account it only looks at gifts and prices. It never buys, sells, sends or writes anything from it: messages come from the bot.
Settings (environment variables): TG_API_ID, TG_API_HASH, SETUP_KEY, TG_SESSION, BOT_TOKEN. Never put their values into this file or on GitHub.
"""
import asyncio, base64, hashlib, hmac, html, json, logging, os, re, secrets, sys, time
from collections import OrderedDict, defaultdict, deque
from datetime import datetime, timezone
from urllib.parse import parse_qsl

import segno
from aiohttp import ClientSession, ClientTimeout, web
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from telethon import TelegramClient, errors
from telethon.sessions import StringSession
from telethon.tl import functions as f, types as t

from constants import BOT as BOT_DATA, GIFTS, load
from game import Game, No, Store, Wait
from support import Later, Refused, Support

log = logging.getLogger('market')
API_ID = int(re.sub(r'\D', '', os.environ.get('TG_API_ID', '')) or 0)
API_HASH = os.environ.get('TG_API_HASH', '').strip()
SETUP_KEY = os.environ.get('SETUP_KEY', '').strip()
SESSION = os.environ.get('TG_SESSION', '').strip()

IDLE = BOT_DATA['market']['idleSeconds']               # seconds without work before the connection to Telegram is closed
PER_MINUTE = BOT_DATA['market']['requestsPerMinute']         # requests from one address
# The first admins: Telegram usernames without @, small letters. The account connected on /setup is the owner and adds or removes others in the bot, see game.py
ADMINS = tuple(a.lstrip('@').lower() for a in BOT_DATA['admins'])
BOT = BOT_DATA['name']      # the bot the game opens from
# Telegram signs who opened the game. This is its public key: core.telegram.org/bots/webapps, "Validating data for Third-Party Use"
TELEGRAM_KEY = Ed25519PublicKey.from_public_bytes(bytes.fromhex('e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d'))
# Every collection in the game
NAMES = tuple(x[0] for x in GIFTS['collections'])

# Their numbers at Telegram, so nothing has to be looked up after a restart
IDS = {k: int(v) for k, v in load('gift-ids').items()}


class Problem(Exception):
    def __init__(self, code, status):
        super().__init__(code)
        self.code, self.status = code, status


def key_of(name):
    return re.sub(r'[^a-z0-9]', '', (name or '').lower())


plain = lambda name: (name or '').strip().replace('’', "'").lower()


def approval(code):
    """The mark that turns a player's case into an approved one. Only this server can make it, and it fits only this exact case"""
    return base64.urlsafe_b64encode(hmac.new(SETUP_KEY.encode(), b'case:' + code.encode(), hashlib.sha256).digest())[:16].decode()


def who_is(init, bot_id, key=TELEGRAM_KEY, token=''):
    """The Telegram user who opened the game, or None when Telegram's signature does not fit. Two ways to check, either is enough:
    with the bot's token (core.telegram.org/bots/webapps, "Validating data received via the Mini App") and with Telegram's public key"""
    d = dict(parse_qsl(init, keep_blank_values=True))
    hash_ = d.pop('hash', '')
    if token:
        mine = hmac.new(hmac.new(b'WebAppData', token.encode(), hashlib.sha256).digest(), '\n'.join(f'{k}={d[k]}' for k in sorted(d)).encode(), hashlib.sha256).hexdigest()
        if hmac.compare_digest(mine.encode(), hash_.encode()):
            return fresh_user(d)
    sign = d.pop('signature', '')
    text = f'{bot_id}:WebAppData\n' + '\n'.join(f'{k}={d[k]}' for k in sorted(d))
    try:
        key.verify(base64.urlsafe_b64decode(sign + '=' * (-len(sign) % 4)), text.encode())
    except (InvalidSignature, ValueError):
        return None
    return fresh_user(d)


def fresh_user(d):
    try:
        user = json.loads(d['user'])
        return user if isinstance(user, dict) and isinstance(user.get('id'), int) and time.time() - int(d['auth_date']) < 86400 else None
    except (ValueError, KeyError):
        return None


class Cache(OrderedDict):
    def __init__(self, size):
        super().__init__()
        self.size = size

    def fresh(self, k, age):
        x = self.get(k)
        return x[1] if x and time.monotonic() - x[0] < age else None

    def keep(self, k, v):
        self[k] = (time.monotonic(), v)
        self.move_to_end(k)
        while len(self) > self.size:
            self.popitem(last=False)
        return v


class Market:
    def __init__(self, session='', make=None):
        self.make = make or (lambda s: TelegramClient(StringSession(s), API_ID, API_HASH, flood_sleep_threshold=3, request_retries=1, raise_last_call_error=True, device_model='LootUp market', app_version='1'))
        self.session, self.client, self.lock, self.used = session, None, asyncio.Lock(), 0.0
        self.gifts, self.sales = Cache(5000), Cache(2000)
        self.ids, self.parts = dict(IDS), {}      # collection: its number at Telegram; number: {'m': {model: its number}, 'b': {}, 's': {}}
        self.models = {}                          # (collection number, kind, name): the model of its cheapest offer. Kind and name '': the whole collection
        self.rest = 2.0                           # seconds between two questions of the hourly look
        self.star = 0.0                           # dollars for a withdrawn Star, as Telegram says
        self.share, self.ratio = 0, 0.0           # what a seller gets of 1000 nanoTON; Stars for 1 TON, learned from offers that show both prices
        self.pause = 0.0          # Telegram asked to wait until this moment
        self.me = self.bot = 0    # numbers of the connected account and of the bot

    @property
    def ready(self):
        return bool(self.session)

    async def call(self, request):
        """One request at a time. The connection opens when needed and closes when idle."""
        async with self.lock:
            if not self.session:
                raise Problem('not connected', 503)
            if time.monotonic() < self.pause:
                raise Problem('busy', 503)
            try:
                if self.client is None:
                    self.client = self.make(self.session)
                if not self.client.is_connected():
                    await asyncio.wait_for(self.client.connect(), 20)
                return await asyncio.wait_for(self.client(request), 20)
            except errors.FloodWaitError as e:
                self.pause = time.monotonic() + e.seconds
                log.warning('Telegram asked to wait %s s', e.seconds)
                raise Problem('busy', 503)
            except (errors.ServerError, errors.RpcCallFailError, errors.RpcMcgetFailError, errors.TimedOutError) as e:
                raise Problem('Telegram busy', 503) from e          # "internal issues": comes and goes, and hits some collections only
            except (errors.UnauthorizedError, errors.AuthKeyDuplicatedError) as e:
                log.error('The Telegram account is signed out (%s). Clear TG_SESSION and open /setup again', type(e).__name__)
                self.session = ''
                await self.close()
                raise Problem('not connected', 503)
            except (asyncio.TimeoutError, ConnectionError, OSError):
                await self.close()
                raise Problem('Telegram did not answer', 502)
            finally:
                self.used = time.monotonic()

    async def close(self):
        client, self.client = self.client, None
        if client:
            try:
                await client.disconnect()
            except Exception:
                pass

    async def tidy(self):
        while True:
            await asyncio.sleep(5)
            if self.client and time.monotonic() - self.used > IDLE:
                async with self.lock:
                    await self.close()

    async def people(self):
        """The numbers of the bot and of the connected account, asked once"""
        if not self.bot:                                  # the bot's token tells it too, see support.py
            r = await self.call(f.contacts.ResolveUsernameRequest(username=BOT))
            self.bot = next((u.id for u in r.users if u.bot), 0)
        if not self.me:
            self.me = next((u.id for u in await self.call(f.users.GetUsersRequest(id=[t.InputUserSelf()]))), 0)
        return self.bot, self.me

    async def page(self, slug):
        """The public page of an NFT, for the times when Telegram's own lookup fails: {model, backdrop, symbol}"""
        try:
            async with ClientSession(timeout=ClientTimeout(total=10)) as web_:
                async with web_.get('https://t.me/nft/' + slug, headers={'User-Agent': 'Mozilla/5.0 (LootUp market)', 'Accept-Language': 'en'}, allow_redirects=False) as a:
                    text = await a.text() if a.status == 200 else ''
        except Exception:
            raise Problem('Telegram did not answer', 502)
        return read_page(text)

    async def unique(self, slug):
        """One NFT by the name in its link. Telegram may care about capital letters, so a few spellings are tried."""
        k = slug.lower()
        got = self.gifts.fresh(k, 86400)
        if got:
            return got
        name, num = slug.rsplit('-', 1)
        full = [re.sub(r'[^A-Za-z0-9]', '', n) + '-' + num for n in NAMES if key_of(n) == key_of(name)]
        for s in dict.fromkeys(([slug] if slug != k else []) + full + [k]):
            try:
                g = (await self.call(f.payments.GetUniqueStarGiftRequest(slug=s))).gift
            except errors.BadRequestError as e:
                if 'SLUG' not in str(e):
                    raise
                continue
            if isinstance(g, t.StarGiftUnique):
                self.ids[key_of(name)] = g.gift_id
                return self.gifts.keep(k, g)
        raise Problem('gift not found', 404)

    async def about(self, slug):
        """What an NFT is: {gift, model, backdrop, symbol}. No prices, those come from Getgems"""
        try:
            g = await self.unique(slug)
        except (errors.RPCError, Problem) as e:           # Telegram's lookup fails for some NFTs, their public page still works
            if isinstance(e, Problem) and e.code != 'Telegram busy':
                raise
            p = await self.page(slug)
            if not p.get('model'):
                raise Problem('gift not found', 404)
            return {'gift': slug, 'model': '', 'backdrop': '', 'symbol': '', **p}
        if g.burned:
            raise Problem('burned', 410)
        part = {type(a): a.name for a in g.attributes}
        return {'gift': g.slug, 'model': part.get(t.StarGiftAttributeModel, ''), 'backdrop': part.get(t.StarGiftAttributeBackdrop, ''), 'symbol': part.get(t.StarGiftAttributePattern, '')}

    # ------------------------------------------------------------ Telegram Market
    async def kept(self):
        """The part of a TON price that is left after Telegram's commission. Telegram itself says how much, and how many dollars a withdrawn Star brings: core.telegram.org/api/config"""
        if not self.share:
            r = await self.call(f.help.GetAppConfigRequest(hash=0))
            has = {x.key: x.value.value for x in r.config.value if isinstance(x.value, t.JsonNumber)}
            n = has.get('ton_stargift_resale_commission_permille', 0)
            self.share, self.star = n if 500 <= n <= 1000 else 900, has.get('stars_usd_withdraw_rate_x1000', 0) / 100000
        return self.share / 1000

    def ton(self, gift):
        """The price of an offer in TON, as the buyer sees it"""
        stars = ton = 0
        for a in gift.resell_amount or []:
            if isinstance(a, t.StarsTonAmount):
                ton = a.amount / 1e9
            elif isinstance(a, t.StarsAmount):
                stars = a.amount
        if stars and ton:
            self.ratio = stars / ton
        return ton or (stars / self.ratio if self.ratio else 0)

    async def offers(self, gift_id, kind='', name=''):
        """The cheapest NFTs on sale at this moment, all of a collection or only of one model, backdrop or symbol: [(TON, slug)]"""
        make = {'m': t.StarGiftAttributeIdModel, 'b': t.StarGiftAttributeIdBackdrop, 's': t.StarGiftAttributeIdPattern}
        number = (await self.names(gift_id))[kind].get(plain(name)) if kind else None
        if kind and number is None:
            return []
        # A small question: with fifty offers and all the names at once Telegram failed for half of the collections
        offset, seen = '', set()
        for limit in (10, 30, 30):                        # the cheapest ones may come without a price we can read, then the next ones count
            r = await self.call(f.payments.GetResaleStarGiftsRequest(gift_id=gift_id, offset=offset, limit=limit, sort_by_price=True, attributes=[make[kind](number)] if kind else None))
            out = []
            for g in r.gifts:
                if isinstance(g, t.StarGiftUnique):
                    self.gifts.keep(g.slug.lower(), g)
                    if (p := self.ton(g)) > 0:
                        if p < min((x[0] for x in out), default=1e18):
                            self.models[gift_id, kind, plain(name)] = self.model(g)
                        out.append((p, g.slug.lower()))
                seen.add(type(g).__name__ + ':' + '+'.join(type(a).__name__ for a in getattr(g, 'resell_amount', None) or ['none']))
            offset = r.next_offset
            if out or not offset:
                break
        if not out and (seen or r.count):                 # there are offers, so this is not "nobody sells it"
            raise Problem(f'no price: {r.count} offers, {", ".join(sorted(seen)) or "empty"}'[:120], 502)
        return sorted(out)

    @staticmethod
    def model(gift):
        return next((a.name for a in gift.attributes or [] if isinstance(a, t.StarGiftAttributeModel)), '')

    async def lows(self, gift_id, kind, names):
        """The lowest offers of many models, backdrops or symbols of a collection: {name: TON}. Telegram takes them all in one question and
        gives the cheapest offers of any of them. The next question is only about those that were not among them, until all are found or nobody sells the rest"""
        word, make = {'m': (t.StarGiftAttributeModel, t.StarGiftAttributeIdModel), 'b': (t.StarGiftAttributeBackdrop, t.StarGiftAttributeIdBackdrop), 's': (t.StarGiftAttributePattern, t.StarGiftAttributeIdPattern)}[kind]
        all_, out = (await self.names(gift_id))[kind], {}
        left = {plain(n): all_[plain(n)] for n in names if plain(n) in all_}
        offset, empty = '', 0
        while left:
            r = await self.call(f.payments.GetResaleStarGiftsRequest(gift_id=gift_id, offset=offset, limit=30, sort_by_price=True, attributes=[make(i) for i in left.values()]))
            new = {}
            for g in r.gifts:
                name = next((plain(a.name) for a in getattr(g, 'attributes', None) or [] if isinstance(a, word)), '')
                if name in left and (p := self.ton(g)) > 0:
                    if p < new.get(name, 1e18):
                        new[name], self.models[gift_id, kind, name] = p, self.model(g)
            if new:
                out.update(new)
                left = {n: i for n, i in left.items() if n not in new}
                offset, empty = '', 0
            else:                                         # the cheapest ones may come without a price we can read, then the next ones count
                offset, empty = r.next_offset, empty + 1
                if not offset or empty > 5:
                    break
            if left:
                await asyncio.sleep(self.rest)
        return out

    async def names(self, gift_id):
        """The models, backdrops and symbols of a collection by name"""
        if gift_id not in self.parts:
            r = await self.call(f.payments.GetResaleStarGiftsRequest(gift_id=gift_id, offset='', limit=1, sort_by_price=True, attributes_hash=0))
            out = {'m': {}, 'b': {}, 's': {}}
            for a in r.attributes or []:
                if isinstance(a, t.StarGiftAttributeModel):
                    out['m'][plain(a.name)] = a.document.id
                elif isinstance(a, t.StarGiftAttributeBackdrop):
                    out['b'][plain(a.name)] = a.backdrop_id
                elif isinstance(a, t.StarGiftAttributePattern):
                    out['s'][plain(a.name)] = a.document.id
            if not out['m']:
                return out
            self.parts[gift_id] = out
        return self.parts[gift_id]

    async def number(self, name):
        """The number of a collection at Telegram, 0 when nobody knows"""
        k = key_of(name)
        for num in (1, 2, 3, 7, 25, 100, 500):            # any NFT of the collection tells it
            if k in self.ids:
                break
            try:
                await self.unique(f'{name}-{num}')
            except Problem as e:
                if e.code not in ('gift not found', 'Telegram busy'):
                    raise
        return self.ids.get(k, 0)

    async def sold(self, slug):
        """The last sale of one NFT: (time, dollars), without the commission. None: never sold, or Telegram doesn't say"""
        k = slug.lower()
        if (got := self.sales.fresh(k, 600)) is not None:
            return got or None
        g = await self.unique(slug)
        x = await self.call(f.payments.GetUniqueStarGiftValueInfoRequest(slug=g.slug))
        # The price comes in the currency of the connected account. The value of the gift is there in this currency and in dollars, that gives the rate
        rate = 1 if x.currency == 'USD' else g.value_usd_amount / g.value_amount if g.value_usd_amount and g.value_amount and g.value_currency == x.currency else 0
        ok = x.last_sale_date and x.last_sale_price and rate
        return self.sales.keep(k, (x.last_sale_date.timestamp(), x.last_sale_price * rate / 100 * (1 if x.last_sale_on_fragment else await self.kept())) if ok else ()) or None


def read_page(text):
    out = {}
    for row in re.findall(r'<tr[\s>].*?</tr>', text, re.S | re.I):
        k, v = re.search(r'<th[^>]*>(.*?)</th>', row, re.S | re.I), re.search(r'<td[^>]*>(.*?)</td>', row, re.S | re.I)
        if k and v:
            clean = lambda x: ' '.join(html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'<mark.*?</mark>', '', x, flags=re.S | re.I))).split())
            name = clean(k[1]).lower()
            if name in ('model', 'backdrop', 'symbol'):
                out[name] = re.sub(r'\s*\d+([.,]\d+)?\s*%$', '', clean(v[1]))[:60]
    return out


# ---------------------------------------------------------------- one-time sign-in with a QR code
PAGE = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>LootUp market server</title>
<style>body{margin:0 auto;max-width:460px;padding:32px 20px 60px;background:#000;color:#f5f6f8;font:16px/1.5 system-ui,sans-serif}h1{font-size:24px;margin:0 0 12px}p,li{color:#b9bdc6}b{color:#fff}
input,textarea{box-sizing:border-box;width:100%;padding:14px;border-radius:12px;border:1px solid #2c2e34;background:#17181b;color:#fff;font:inherit}textarea{height:150px;font:12px/1.4 monospace;word-break:break-all}
button{margin-top:12px;width:100%;padding:14px;border:0;border-radius:12px;background:#f1f3f6;color:#08080a;font:600 16px system-ui;cursor:pointer}#qr{background:#fff;border-radius:16px;padding:14px;width:260px;margin:16px auto}#qr svg{display:block;width:100%;height:auto}#err{color:#ff6b74}</style>
<h1>LootUp market server</h1><div id="x">BODY</div><p id="err" role="alert"></p><script>SCRIPT</script></html>'''
SCRIPT = r'''
const x=document.querySelector('#x'),err=document.querySelector('#err');let token='',step='';
const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'The server did not answer');return d};
const show=d=>{if(d.step==='scan'){if(step!=='scan')x.innerHTML='<p>On your phone open <b>Telegram → Settings → Devices → Link Desktop Device</b> and point the camera at this code.</p><div id="qr"></div><p>Use a separate Telegram account for this, not your main one.</p>';const q=document.querySelector('#qr');if(q.dataset.v!==d.v){q.innerHTML=d.qr;q.dataset.v=d.v}}
else if(d.step==='password'&&step!=='password'){x.innerHTML='<p>This account has a two-step password. Enter it to finish. It goes only to Telegram and isn’t saved.</p><form id="p"><input type="password" autocomplete="off" aria-label="Password"><button>Continue</button></form>';document.querySelector('#p').onsubmit=async e=>{e.preventDefault();err.textContent='';try{await post('/setup/password',{token,password:e.target[0].value})}catch(q){err.textContent=q.message}}}
else if(d.step==='done'&&step!=='done'){x.innerHTML='<p><b>Connected.</b> One last step, so it stays connected after a restart:</p><ol><li>Tap Copy.</li><li>In Render open this service, then <b>Environment → Add variable</b>.</li><li>Name: <b>TG_SESSION</b>. Value: paste. Then <b>Save</b>.</li></ol><textarea readonly aria-label="Session"></textarea><button id="c">Copy</button><p>This text gives access to the Telegram account. Paste it only into Render. Don’t send it to anyone and don’t put it on GitHub.</p>';const a=document.querySelector('textarea');a.value=d.session;document.querySelector('#c').onclick=async e=>{a.select();try{await navigator.clipboard.writeText(a.value)}catch(q){document.execCommand('copy')}e.target.textContent='Copied'}}
else if(d.step==='failed'){x.innerHTML='<p>Telegram did not accept the sign-in. Reload the page and try again.</p>';err.textContent=d.error||''}step=d.step};
const watch=async()=>{try{show(await post('/setup/state',{token}));}catch(e){err.textContent=e.message;return}if(step!=='done'&&step!=='failed')setTimeout(watch,1500)};
const k=document.querySelector('#k');if(k)k.onsubmit=async e=>{e.preventDefault();err.textContent='';try{token=(await post('/setup/start',{key:e.target[0].value})).token;watch()}catch(q){err.textContent=q.message}};
'''
FORM = '<p>Enter the <b>SETUP_KEY</b> from your Render page (Environment → SETUP_KEY).</p><form id="k"><input type="password" autocomplete="off" aria-label="Setup key"><button>Continue</button></form>'


class Login:
    """Signs in once. The page that knows the key gets the code to scan and then the session text."""
    def __init__(self, market):
        self.market, self.token, self.step, self.qr, self.v, self.session, self.error = market, secrets.token_urlsafe(24), 'scan', '', '', '', ''
        self.client = market.make('')
        self.task = asyncio.create_task(self.run())

    async def run(self):
        try:
            await self.client.connect()
            code, until = await self.client.qr_login(), time.monotonic() + 600
            while True:
                self.v, self.qr = secrets.token_hex(4), segno.make(code.url, error='m').svg_inline(border=1, omitsize=True)
                try:
                    await code.wait(25)
                    break
                except asyncio.TimeoutError:
                    if time.monotonic() > until:
                        raise RuntimeError('The code was not scanned in 10 minutes')
                    await code.recreate()
            await self.finish()
        except errors.SessionPasswordNeededError:
            self.step = 'password'
        except Exception as e:
            await self.fail(e)

    async def password(self, word):
        try:
            await self.client.sign_in(password=word)
        except errors.PasswordHashInvalidError:
            raise Problem('Wrong password, try again', 400)
        await self.finish()

    async def finish(self):
        self.session = self.client.session.save()
        await self.client.disconnect()          # the market opens its own connection with the same sign-in
        self.market.session, self.step = self.session, 'done'
        log.info('A Telegram account is connected')

    async def fail(self, e):
        log.error('Sign-in failed: %s', type(e).__name__)
        self.step, self.error = 'failed', str(e)[:140]
        await self.client.disconnect()

    async def drop(self):
        self.task.cancel()
        try:
            await self.client.disconnect()
        except Exception:
            pass


# ---------------------------------------------------------------- web part
def build(market=None, support=None, game=None):
    market = market or Market(SESSION if len(SESSION) > 100 else '')
    hook = hmac.new(SETUP_KEY.encode(), b'webhook', hashlib.sha256).hexdigest() if len(SETUP_KEY) >= 12 else ''      # Telegram repeats it with every message, so nobody else can send one
    game = game or (support.game if support else Game(market, SETUP_KEY, approval, ADMINS))
    support = support or Support(market, approval, hook, BOT, game)
    game.store = game.store or Store(support, SETUP_KEY)
    seen, tries, state = defaultdict(deque), deque(), {'login': None}
    open_ = {'Access-Control-Allow-Origin': '*'}
    say = lambda d, status=200, age=0: web.json_response(d, status=status, headers={**open_, 'Cache-Control': f'public, max-age={age}' if age else 'no-store'})

    def slow_down(req):
        who = (req.headers.get('X-Forwarded-For') or req.remote or '').split(',')[0].strip()
        now, q = time.monotonic(), seen[who]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= PER_MINUTE:
            raise Problem('too many requests', 429)
        q.append(now)
        if len(seen) > 5000:
            for k in [k for k, v in seen.items() if not v or now - v[-1] > 60]:
                del seen[k]

    async def guard(work, age):
        try:
            return say(await work(), age=age)
        except Problem as e:
            return say({'error': e.code}, e.status)
        except errors.RPCError as e:            # Telegram's own error code, so a problem can be found from outside
            log.error('Telegram: %s', e)
            return say({'error': 'Telegram said no', 'why': f'{type(e).__name__} {e.message}'[:90]}, 422)
        except Exception as e:
            log.exception('Unexpected problem')
            return say({'error': 'server problem', 'why': type(e).__name__}, 422)

    async def root(req):
        gift = req.query.get('gift')
        if gift is None:
            return web.Response(text='LootUp market server: ' + ('connected to Telegram' if market.ready else 'waiting for sign-in, open /setup'), headers=open_)

        async def work():
            if not re.fullmatch(r'[A-Za-z0-9]{2,40}-\d{1,9}', gift):
                raise Problem('send ?gift=name-number', 400)
            slow_down(req)
            return await market.about(gift)
        return await guard(work, 60)

    async def prices(req):
        async def work():
            slow_down(req)
            more = {'ks': game.at.get('ks', {}), 'usd': game.at['usd'], 'looked': game.looks.looked} if 'looks' in req.query else {}      # for checking every price from outside
            return {**more, 'market': game.looks.source or 'data files', 'date': game.at['date'], 'ready': bool(game.looks.at), 'stars': game.at['stars'], 'none': game.at['none'], 'who': game.at.get('who', {})}
        return await guard(work, 0)

    def the_code(x):
        if len(SETUP_KEY) < 12:
            raise Problem('not set up', 422)
        if not isinstance(x, str) or not re.fullmatch(r'c_\w{1,20}_\d[0-9a-z]{6,24}_[A-Za-z0-9_-]{0,120}', x, re.ASCII):
            raise Problem('not a case', 400)
        return x

    async def case(req):
        async def work():
            slow_down(req)
            return {'ok': hmac.compare_digest(approval(the_code(req.query.get('c'))).encode(), req.query.get('s', '').encode())}
        return await guard(work, 0)

    async def approve(req):
        async def work():
            slow_down(req)
            try:
                d = json.loads(await req.text())
                code, init = the_code(d['c']), str(d['init'])
            except (ValueError, KeyError, TypeError):
                raise Problem('not a case', 400)
            if support.token:                             # after a pause the bot needs a moment to start
                try:
                    await asyncio.wait_for(support.started.wait(), 20)
                except asyncio.TimeoutError:
                    raise Problem('busy', 503)
            bot = market.bot or (await market.people())[0]
            user = who_is(init, bot, token=support.token)
            if not user:
                raise Problem('open it in Telegram', 401)
            if d.get('ask'):                              # a player sends a case to support
                if not support.on:
                    raise Problem('no bot', 422)
                try:
                    number, chat = await support.ask(user, code)
                    await game.mark(user['id'], code, sent=True, n=number)
                    return {'sent': True, 'number': number, 'chat': chat}
                except Refused as e:
                    log.warning('A case did not reach the admins: %s', e)
                    raise Problem('too many' if str(e) == 'many' else 'no group', 422)
                except Later:
                    raise Problem('busy', 503)
            if not await support.is_admin(user, 'admin'):
                raise Problem('not an admin', 403)
            log.info('A case was approved')
            author = code.split('_')[1]
            await game.mark(author, code, ok=approval(code))
            told = support.on and author.isdigit() and await support.in_game(int(author), code, user)
            return {'sign': approval(code), 'told': told}
        return await guard(work, 0)

    async def play(req):
        async def work():
            if len(SETUP_KEY) < 12:
                raise Problem('not set up', 422)
            try:
                d = json.loads(await req.text())
                init = str(d['init'])
            except (ValueError, KeyError, TypeError):
                raise Problem('bad', 400)
            if support.token:                             # after a pause the bot needs a moment to start
                try:
                    await asyncio.wait_for(support.started.wait(), 25)
                except asyncio.TimeoutError:
                    raise Problem('busy', 503)
            user = who_is(init, market.bot or (await market.people())[0], token=support.token)
            if not user:
                log.info('A page came without a valid Telegram signature')
                raise Problem('open it in Telegram', 401)
            try:
                return await game.play(user, d)
            except No as e:
                return {'error': str(e)}
            except Wait:
                raise Problem('busy', 503)
        a = await guard(work, 0)
        a.enable_compression()
        return a

    async def bot(req):
        if not hook or not hmac.compare_digest(req.headers.get('X-Telegram-Bot-Api-Secret-Token', '').encode(), hook.encode()):
            raise web.HTTPForbidden()
        try:
            done = await support.update(json.loads(await req.text()))
        except (ValueError, AttributeError):
            done = True
        return web.Response(status=200 if done else 503)      # after 503 Telegram sends the message again a little later

    async def bot_status(req):
        async def work():
            slow_down(req)
            return await support.status()
        return await guard(work, 0)

    async def health(req):
        return web.Response(text='ok')

    async def setup(req):
        ok = API_ID and API_HASH and len(SETUP_KEY) >= 12
        body = '<p><b>Connected.</b> The server can check NFT gifts now. Nothing else to do here.</p><p>To connect another account, delete TG_SESSION in Render → Environment.</p>' if market.ready else FORM if ok else '<p>First fill in <b>TG_API_ID</b>, <b>TG_API_HASH</b> and <b>SETUP_KEY</b> (at least 12 characters) in Render → Environment.</p>'
        return web.Response(text=PAGE.replace('BODY', body).replace('SCRIPT', SCRIPT), content_type='text/html', headers={'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY'})

    async def start(req):
        now = time.monotonic()
        while tries and now - tries[0] > 600:
            tries.popleft()
        d = await req.json()
        if market.ready:
            return web.json_response({'error': 'Already connected'}, status=409)
        if len(tries) >= 8:
            return web.json_response({'error': 'Too many tries. Wait 10 minutes'}, status=429)
        if len(SETUP_KEY) < 12 or not hmac.compare_digest(str(d.get('key', '')).strip().encode(), SETUP_KEY.encode()):
            tries.append(now)
            return web.json_response({'error': 'Wrong key'}, status=403)
        if state['login']:
            await state['login'].drop()
        state['login'] = Login(market)
        return web.json_response({'token': state['login'].token})

    async def mine(req):
        d, l = await req.json(), state['login']
        if not l or not hmac.compare_digest(str(d.get('token', '')).encode(), l.token.encode()):
            raise web.HTTPForbidden(text='{"error":"Reload the page and start again"}', content_type='application/json')
        return d, l

    async def status(req):
        _, l = await mine(req)
        d = {'step': l.step, 'qr': l.qr, 'v': l.v} if l.step == 'scan' else {'step': l.step, 'session': l.session} if l.step == 'done' else {'step': l.step, 'error': l.error}
        return web.json_response(d, headers={'Cache-Control': 'no-store'})

    async def password(req):
        d, l = await mine(req)
        if l.step != 'password':
            return web.json_response({'error': 'Not needed now'}, status=409)
        try:
            await l.password(str(d.get('password', '')))
        except Problem as e:
            return web.json_response({'error': e.code}, status=e.status)
        except errors.FloodWaitError as e:
            return web.json_response({'error': f'Too many tries. Wait {e.seconds} s'}, status=429)
        return web.json_response({'ok': True})

    async def life(app):
        jobs = [asyncio.create_task(market.tidy()), asyncio.create_task(support.start())]
        yield
        for job in jobs:
            job.cancel()
        await game.close()
        await support.close()
        if state['login']:
            await state['login'].drop()
        await market.close()

    app = web.Application(client_max_size=262144)
    app.cleanup_ctx.append(life)
    app.add_routes([web.get('/', root), web.get('/prices', prices), web.get('/health', health), web.get('/case', case), web.post('/case', approve), web.get('/bot', bot_status), web.post('/bot', bot), web.post('/play', play), web.get('/setup', setup), web.post('/setup/start', start), web.post('/setup/state', status), web.post('/setup/password', password)])
    app['market'], app['game'] = market, game
    return app


if __name__ == '__main__':
    if sys.argv[1:2] == ['--env']:                        # python server.py --env ../.env.local: the address of the database on this computer. On Render it is an environment variable
        with open(sys.argv[2], encoding='utf8') as file:
            for x in re.finditer(r'''(?m)^(DATABASE_URL)=(["']?)(.+?)\2\s*$''', file.read()):
                os.environ.setdefault(x[1], x[3])
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(name)s: %(message)s')
    logging.getLogger('telethon').setLevel(logging.WARNING)

    async def app():
        return build()
    web.run_app(app(), host='0.0.0.0', port=int(os.environ.get('PORT', 8080)), access_log=None, shutdown_timeout=5)

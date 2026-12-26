"""LootUp market server. It reads Telegram Market, the gift market inside the Telegram app, and nothing else.

  /?gift=DurovsGlasses-716  model, backdrop and today's lowest prices of one NFT, in Stars
  /prices                   lowest price of every gift collection, in Stars
  /setup                    one-time sign-in with a QR code, open only while no account is connected
  /case                     players' own cases: an admin approves one, everybody can check the approval
  /bot                      support inside the bot, see support.py
  /play                     the game: results, balances, items, withdrawals, see game.py. Payments are test ones

With the connected account it only looks at gifts and prices. It never buys, sells, sends or writes anything from it: messages come from the bot.
Settings (environment variables): TG_API_ID, TG_API_HASH, SETUP_KEY, TG_SESSION, BOT_TOKEN. Never put their values into this file or on GitHub.
"""
import asyncio, base64, hashlib, hmac, html, json, logging, os, re, secrets, time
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

from game import Game, No, Store, Wait
from support import Later, Refused, Support

log = logging.getLogger('market')
API_ID = int(re.sub(r'\D', '', os.environ.get('TG_API_ID', '')) or 0)
API_HASH = os.environ.get('TG_API_HASH', '').strip()
SETUP_KEY = os.environ.get('SETUP_KEY', '').strip()
SESSION = os.environ.get('TG_SESSION', '').strip()

PRICE_TIME = 300        # seconds a price is remembered
LIST_TIME = 3600        # the same for the list of all collections
MIN_OFFERS = 3          # with fewer offers of a model one seller could set any price, so the collection's lowest price counts
IDLE = 15               # seconds without work before the connection to Telegram is closed
PER_MINUTE = 40         # requests from one address
BLACKS = ('Black', 'Onyx Black')
# The first admins: Telegram usernames without @, small letters. The account connected on /setup is the owner and adds or removes others in the bot, see game.py
ADMINS = ('frozenboa', 'a0312x')
BOT = 'LootUpGame'      # the bot the game opens from
# Telegram signs who opened the game. This is its public key: core.telegram.org/bots/webapps, "Validating data for Third-Party Use"
TELEGRAM_KEY = Ed25519PublicKey.from_public_bytes(bytes.fromhex('e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d'))
# Every collection in the game
NAMES = (
    "Plush Pepe|Intelligence Cup|Algorithm Cup|Heart Locket|Resistance Dog|Durov's Cap|Precious Peach|Scared Cat|Durov's Glasses|"
    "Heroic Helmet|Westside Sign|Loot Bag|Astral Shard|Hoarse Horse|Nail Bracelet|Mighty Arm|Ion Gem|Mini Oscar|Artisan Brick|Low Rider|"
    "Perfume Bottle|Gem Signet|Magic Potion|Voodoo Doll|Kissed Frog|Sharp Tongue|Swiss Watch|Vintage Cigar|Eternal Rose|Bonded Ring|"
    "Diamond Ring|Neko Helmet|Signet Ring|Genie Lamp|Toy Bear|Electric Skull|Sky Stilettos|Khabib's Papakha|Bling Binky|Rare Bird|"
    "Cupid Charm|Trapped Heart|UFC Strike|Ionic Dryer|Love Potion|Snoop Cigar|Crystal Ball|Valentine Box|Record Player|Sleigh Bell|"
    "Skull Flower|Flying Broom|Lucky Locket|Mad Pumpkin|Love Candle|Berry Box|Hanging Star|Joyful Bundle|Top Hat|Bunny Muffin|"
    "Jelly Bunny|Myth Mask|Sakura Flower|Evil Eye|Fine Pen|Jingle Bells|Jolly Chimp|Snow Globe|Lush Bouquet|Snow Mittens|Eternal Candle|"
    "Input Key|Light Sword|Moon Pendant|Santa Hat|Spy Agaric|Bow Tie|Faith Amulet|Liberty Figure|Snoop Dogg|Spring Basket|Surge Board|"
    "Clover Pin|Cookie Heart|Desk Calendar|Ginger Cookie|Mousse Cake|Pretty Posy|Restless Jar|Swag Bag|Timeless Book|Winter Wreath|"
    "Witch Hat|B-Day Candle|Big Year|Candy Cane|Chill Flame|Fresh Socks|Happy Brownie|Hex Pot|Holiday Drink|Homemade Cake|"
    "Hypno Lollipop|Ice Cream|Instant Ramen|Jack-in-the-Box|Jester Hat|Lol Pop|Mirage Lamp|Money Pot|Mood Pack|Party Sparkler|Pet Snake|"
    "Pool Float|Spiced Wine|Star Notepad|Stellar Rocket|Tama Gadget|Victory Medal|Xmas Stocking|Easter Egg|Lunar Snake|Snake Box|"
    "Vice Cream|Whip Cupcake"
).split("|")

# Their numbers at Telegram, so nothing has to be looked up after a restart
IDS = {k: int(v) for k, v in (x.split('=') for x in (
    'valentinebox=5868595669182186720 iongem=5843762284240831056 hoarsehorse=5956308547863052791 ufcstrike=5882260270843168924 khabibspapakha=5839094187366024301 '
    'plushpepe=5936013938331222567 intelligencecup=6046499901846586791 algorithmcup=6050827940390765935 heartlocket=5868455043362980631 resistancedog=5832279504491381684 '
    'durovscap=5915521180483191380 preciouspeach=5933671725160989227 scaredcat=5837059369300132790 durovsglasses=5834651202612102354 heroichelmet=5895328365971244193 '
    'westsidesign=6014697240977737490 lootbag=5868659926187901653 astralshard=5933629604416717361 nailbracelet=5870720080265871962 mightyarm=5895518353849582541 '
    'minioscar=5879737836550226478 artisanbrick=6005797617768858105 lowrider=6014675319464657779 perfumebottle=5913517067138499193 gemsignet=5859442703032386168 '
    'magicpotion=5846226946928673709 voodoodoll=5836780359634649414 kissedfrog=5845776576658015084 sharptongue=5841689550203650524 swisswatch=5936043693864651359 '
    'vintagecigar=5857140566201991735 eternalrose=5882125812596999035 bondedring=5870661333703197240 diamondring=5868503709637411929 nekohelmet=5933793770951673155 '
    'signetring=5936085638515261992 genielamp=5933531623327795414 toybear=5868220813026526561 electricskull=5846192273657692751 skystilettos=5870947077877400011 '
    'blingbinky=5902339509239940491 rarebird=5999116401002939514 cupidcharm=5868561433997870501 trappedheart=5841391256135008713 ionicdryer=5933937398953018107 '
    'lovepotion=5868348541058942091 snoopcigar=6012435906336654262 crystalball=5841336413697606412 recordplayer=5856973938650776169 sleighbell=5981026247860290310 '
    'skullflower=5839038009193792264 flyingbroom=5837063436634161765 luckylocket=5872744075014177223 madpumpkin=5841632504448025405 lovecandle=5915550639663874519 '
    'berrybox=5882252952218894938 hangingstar=5915733223018594841 joyfulbundle=5870862540036113469 tophat=5897593557492957738 bunnymuffin=5935936766358847989 '
    'jellybunny=5915502858152706668 mythmask=5775966332847654507 sakuraflower=5167939598143193218 evileye=5825480571261813595 finepen=5882129648002794519 '
    'jinglebells=6001473264306619020 jollychimp=6005880141270483700 snowglobe=5981132629905245483 lushbouquet=5871002671934079382 snowmittens=5980789805615678057 '
    'eternalcandle=5821205665758053411 inputkey=5870972044522291836 lightsword=5897581235231785485 moonpendant=5998981470310368313 santahat=5983471780763796287 '
    'spyagaric=5821261908354794038 bowtie=5895544372761461960 faithamulet=6003456431095808759 libertyfigure=5999298447486747746 snoopdogg=6014591077976114307 '
    'springbasket=5773725897517433693 surgeboard=5832497899283415733 cloverpin=5960747083030856414 cookieheart=6001538689543439169 deskcalendar=5782988952268964995 '
    'gingercookie=5983484377902875708 moussecake=5935877878062253519 prettyposy=5933737850477478635 restlessjar=5870784783948186838 swagbag=6012607142387778152 '
    'timelessbook=5886387158889005864 winterwreath=5983259145522906006 witchhat=5821384757304362229 bdaycandle=5782984811920491178 bigyear=6028283532500009446 '
    'candycane=6003373314888696650 chillflame=5999277561060787166 freshsocks=5895603153683874485 happybrownie=6006064678835323371 hexpot=5825801628657124140 '
    'holidaydrink=6003735372041814769 homemadecake=5783075783622787539 hypnolollipop=5825895989088617224 icecream=5900177027566142759 instantramen=6005564615793050414 '
    'jackinthebox=6005659564635063386 jesterhat=5933590374185435592 lolpop=5170594532177215681 miragelamp=5913351908466098791 moneypot=5963238670868677492 '
    'moodpack=5886756255493523118 partysparkler=6003643167683903930 petsnake=6023917088358269866 poolfloat=5832644211639321671 spicedwine=5913442287462908725 '
    'starnotepad=5936017773737018241 stellarrocket=6042113507581755979 tamagadget=6023752243218481939 victorymedal=5830340739074097859 xmasstocking=6003767644426076664 '
    'easteregg=5773668482394620318 lunarsnake=6028426950047957932 snakebox=6023679164349940429 vicecream=5898012527257715797 whipcupcake=5933543975653737112 '
).split())}


class Problem(Exception):
    def __init__(self, code, status):
        super().__init__(code)
        self.code, self.status = code, status


def key_of(name):
    return re.sub(r'[^a-z0-9]', '', (name or '').lower())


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
        self.gifts, self.offers = Cache(5000), Cache(2000)
        self.ids = dict(IDS)      # collection: its number at Telegram
        self.floors, self.job = {}, None   # collection: (time, lowest price), and the task that refreshes them
        self.parts, self.trouble = {}, {}  # collection number: its models and backdrops by name; collection: why it has no price
        self.rate = 0.0           # Stars for 1 TON, learned from offers that show both prices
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

    def stars(self, gift):
        """What a buyer pays for this offer, in Stars."""
        s = ton = 0
        for a in gift.resell_amount or []:
            if isinstance(a, t.StarsTonAmount):
                ton = a.amount / 1e9
            elif isinstance(a, t.StarsAmount):
                s = a.amount + (1 if a.nanos > 0 else 0)
        if s and ton:
            self.rate = s / ton
        return s or int(ton * self.rate)

    async def cheapest(self, gift_id, attribute=None):
        """The cheapest NFTs on sale now, all of a collection or only of one model or backdrop: [(price, slug)]"""
        k = (gift_id, attribute.to_json() if attribute else '')
        got = self.offers.fresh(k, PRICE_TIME)
        if got is not None:
            return got
        # A small question: with fifty offers and all the names at once Telegram failed for half of the collections
        r = await self.call(f.payments.GetResaleStarGiftsRequest(gift_id=gift_id, offset='', limit=10, sort_by_price=True, attributes=[attribute] if attribute else None))
        return self.offers.keep(k, sorted((p, g.slug.lower()) for g in r.gifts if isinstance(g, t.StarGiftUnique) and (p := self.stars(g)) > 0))

    async def names(self, gift_id):
        """The models and backdrops of a collection by name"""
        if gift_id not in self.parts:
            r = await self.call(f.payments.GetResaleStarGiftsRequest(gift_id=gift_id, offset='', limit=1, sort_by_price=True, attributes_hash=0))
            self.parts[gift_id] = ({a.name: a.document.id for a in r.attributes or [] if isinstance(a, t.StarGiftAttributeModel)}, {a.name: a.backdrop_id for a in r.attributes or [] if isinstance(a, t.StarGiftAttributeBackdrop)})
        return self.parts[gift_id]

    async def page(self, slug):
        """The public page of an NFT, for the times when Telegram's own lookup fails: {model, backdrop, symbol}"""
        try:
            async with ClientSession(timeout=ClientTimeout(total=10)) as web_:
                async with web_.get('https://t.me/nft/' + slug, headers={'User-Agent': 'Mozilla/5.0 (LootUp market)', 'Accept-Language': 'en'}, allow_redirects=False) as a:
                    text = await a.text() if a.status == 200 else ''
        except Exception:
            raise Problem('Telegram did not answer', 502)
        return read_page(text)

    async def number(self, name, tries=(1, 2, 3, 7, 25, 100, 500)):
        """The number of a collection at Telegram"""
        k = key_of(name)
        if k not in self.ids:
            await self.learn()
        full = next((re.sub(r'[^A-Za-z0-9]', '', n) for n in NAMES if key_of(n) == k), name)
        for num in tries:                                 # any NFT of the collection tells it
            if k in self.ids:
                break
            try:
                await self.unique(f'{full}-{num}')
            except Problem as e:
                if e.code not in ('gift not found', 'Telegram busy'):
                    raise
                self.trouble[k] = e.code
            except errors.RPCError as e:
                self.trouble[k] = str(e)[:80]
        return self.ids.get(k)

    async def learn(self):
        """Telegram's overview knows the numbers of many collections"""
        if time.monotonic() - getattr(self, 'learned', -1e9) < 900:
            return
        self.learned = time.monotonic()
        try:
            for g in (await self.call(f.payments.GetStarGiftsRequest(hash=0))).gifts:
                if isinstance(g, t.StarGift) and g.title:
                    self.ids.setdefault(key_of(g.title), g.id)
        except (Problem, errors.RPCError) as e:
            log.warning('Overview: %s', e)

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
                self.ids[key_of(g.title)] = g.gift_id
                return self.gifts.keep(k, g)
        raise Problem('gift not found', 404)

    async def price(self, slug):
        out = {'market': 'telegram', 'gift': slug, 'model': '', 'backdrop': '', 'symbol': '', 'modelFloor': 0, 'backdropFloor': 0, 'floor': 0}
        model_id = back_id = None
        start = time.monotonic()                          # a player is waiting: after a few seconds the answer goes out with what is known
        gift_id = None
        try:
            g = await self.unique(slug)
        except (errors.RPCError, Problem) as e:           # Telegram's lookup fails for some NFTs, their public page still works
            if isinstance(e, Problem) and e.code != 'Telegram busy':
                raise
            p = await self.page(slug)
            if not p.get('model'):
                raise Problem('gift not found', 404)
            own = slug.lower()
            out.update(p)
            try:
                gift_id = await self.number(slug.rsplit('-', 1)[0], (2,))
                if gift_id:
                    await self.names(gift_id)
            except Problem as e:
                if e.code != 'Telegram busy':
                    raise
            models, backs = self.parts.get(gift_id, ({}, {}))
            model_id, back_id = models.get(p['model']), backs.get(p.get('backdrop'))
        else:
            if g.burned:
                raise Problem('burned', 410)
            part = {type(a): a for a in g.attributes}
            model, back, sign = part.get(t.StarGiftAttributeModel), part.get(t.StarGiftAttributeBackdrop), part.get(t.StarGiftAttributePattern)
            gift_id, own = g.gift_id, g.slug.lower()
            out.update(gift=g.slug, model=model.name if model else '', backdrop=back.name if back else '', symbol=sign.name if sign else '')
            model_id, back_id = model and model.document.id, back and back.backdrop_id
        # The player's own offer never sets the price
        others = lambda offers: [p for p, s in offers if s != own]
        least = lambda offers: offers[0] if len(offers) >= MIN_OFFERS else 0
        async def low(attribute=None):
            while time.monotonic() - start < 9:
                try:
                    return least(others(await self.cheapest(gift_id, attribute)))
                except Problem as e:
                    if e.code != 'Telegram busy':
                        raise
                    await asyncio.sleep(1)
            out['partial'] = True                         # the market did not answer, the game says so
            return 0
        if model_id:
            out['modelFloor'] = await low(t.StarGiftAttributeIdModel(model_id))
        else:
            out['partial'] = True
        if back_id is not None and out['backdrop'] in BLACKS:
            out['backdropFloor'] = await low(t.StarGiftAttributeIdBackdrop(back_id))
        out['floor'] = (await low() if gift_id else 0) or self.floors.get(key_of(slug.rsplit('-', 1)[0]), (0, 0))[1]
        out['at'] = datetime.now(timezone.utc).isoformat(timespec='seconds')
        return out

    async def refresh(self):
        """Looks at the cheapest NFTs on sale in every collection, one after another. The ones that fail are tried again, round after round, and keep their last price meanwhile."""
        fresh = lambda k: k in self.floors and time.monotonic() - self.floors[k][0] < LIST_TIME
        for turn in range(8):
            left = [n for n in NAMES if not fresh(key_of(n))]
            if not left:
                break
            for n in left:
                k = key_of(n)
                try:
                    gift_id = await self.number(n)
                    if gift_id:
                        offers = await self.cheapest(gift_id)
                        self.floors[k] = (time.monotonic(), offers[0][0] if offers else 0)      # 0: nobody sells this collection now
                        self.trouble.pop(k, None)
                except Problem as e:
                    if e.code == 'not connected':
                        return
                    self.trouble[k] = e.code
                    if e.code == 'busy':                  # Telegram asked to slow down
                        await asyncio.sleep(max(2, min(120, self.pause - time.monotonic() + 1)))
                except Exception as e:
                    self.trouble[k] = str(e)[:80] or type(e).__name__
                await asyncio.sleep(.25)
            self.rounds = getattr(self, 'rounds', 0) + 1
            await asyncio.sleep(20)

    async def prices(self):
        """Answers at once with what is known. "ready" turns true when every collection has been looked at"""
        if not self.ready:
            raise Problem('not connected', 503)
        now = time.monotonic()
        fresh = lambda k: k in self.floors and now - self.floors[k][0] < LIST_TIME
        if (self.job is None or self.job.done()) and not all(fresh(key_of(n)) for n in NAMES) and now - getattr(self, 'last', -1e9) > 600:
            self.last, self.job = now, asyncio.create_task(self.refresh())
        return {'market': 'telegram', 'date': datetime.now(timezone.utc).date().isoformat(), 'ready': getattr(self, 'rounds', 0) > 0, 
                'stars': {n: self.floors[key_of(n)][1] for n in NAMES if self.floors.get(key_of(n), (0, 0))[1]}, 'none': [n for n in NAMES if key_of(n) in self.floors and not self.floors[key_of(n)][1]],
                'missing': {n: self.trouble.get(key_of(n), '') for n in NAMES if key_of(n) not in self.floors}}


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
            return web.Response(text='LootUp market server: ' + ('connected to Telegram Market' if market.ready else 'waiting for sign-in, open /setup'), headers=open_)

        async def work():
            if not re.fullmatch(r'[A-Za-z0-9]{2,40}-\d{1,9}', gift):
                raise Problem('send ?gift=name-number', 400)
            slow_down(req)
            return await market.price(gift)
        return await guard(work, 60)

    async def prices(req):
        async def work():
            slow_down(req)
            return await market.prices()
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
        body = '<p><b>Connected.</b> The game reads prices from Telegram Market. Nothing else to do here.</p><p>To connect another account, delete TG_SESSION in Render → Environment.</p>' if market.ready else FORM if ok else '<p>First fill in <b>TG_API_ID</b>, <b>TG_API_HASH</b> and <b>SETUP_KEY</b> (at least 12 characters) in Render → Environment.</p>'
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
        if market.job:
            market.job.cancel()
        if state['login']:
            await state['login'].drop()
        await market.close()

    app = web.Application(client_max_size=262144)
    app.cleanup_ctx.append(life)
    app.add_routes([web.get('/', root), web.get('/prices', prices), web.get('/health', health), web.get('/case', case), web.post('/case', approve), web.get('/bot', bot_status), web.post('/bot', bot), web.post('/play', play), web.get('/setup', setup), web.post('/setup/start', start), web.post('/setup/state', status), web.post('/setup/password', password)])
    app['market'], app['game'] = market, game
    return app


if __name__ == '__main__':
    logging.basicConfig(level=logging.INFO, format='%(levelname)s %(name)s: %(message)s')
    logging.getLogger('telethon').setLevel(logging.WARNING)

    async def app():
        return build()
    web.run_app(app(), host='0.0.0.0', port=int(os.environ.get('PORT', 8080)), access_log=None, shutdown_timeout=5)

"""What models, backdrops and symbols are worth, looked at every hour.

Getgems: its official API (https://api.getgems.io/public-api/docs), needs a key in GETGEMS_KEY. One question per collection gives the lowest price of every
model, backdrop and symbol. With it the prices of the collections themselves come from Getgems too.
Portals: used while there is no key or Getgems doesn't answer. It has no official description. Its list has right prices for models and symbols, but the ones for
backdrops are the same in every collection, so backdrops are read from real offers, only those that the cases of backdrops need.

The game gets multiples: the lowest price of a model divided by the lowest price of its collection on the same market. Cases, their chances and upgrades follow them.
"""
import asyncio, json, logging, os, re, time
from datetime import datetime, timezone

log = logging.getLogger('looks')
EVERY, AGAIN = 3600, 600                                   # seconds between two rounds, and after a failed one
GETGEMS, PORTALS = 'https://api.getgems.io/public-api/v1/', 'https://portal-market.com/api/'
KINDS = {'model': 'm', 'backdrop': 'b', 'symbol': 's'}
key_of = lambda s: re.sub(r'[^a-z]', '', str(s).lower())
plain = lambda s: re.sub(r'\s*\(?\d+([.,]\d+)?\s*%\)?\s*$', '', str(s)).strip().replace('’', "'").lower()


def number(x, unit=1):
    try:
        x = float(x or 0) / unit
        return x if 0 < x < 1e9 else 0
    except (TypeError, ValueError):
        return 0


class Looks:
    def __init__(self, game):
        self.game, self.job, self.pace = game, None, 1.0
        self.at, self.source, self.ks, self.floors, self.tons, self.trouble = 0, '', {}, {}, {}, ''
        self.addresses, self.missing = {}, []

    @property
    def key(self):
        return os.environ.get('GETGEMS_KEY', '').strip()

    def start(self):
        if not self.job:
            self.job = asyncio.create_task(self.watch())

    async def close(self):
        if self.job:
            self.job.cancel()

    async def watch(self):
        while True:
            ok = False
            try:
                ok = await self.round()
            except Exception as e:
                self.trouble = f'{type(e).__name__} {e}'[:120] if isinstance(e, ValueError) else type(e).__name__
                log.warning('The hourly look at the market: %s', self.trouble)
            await asyncio.sleep(EVERY if ok else AGAIN)

    async def round(self):
        """One look at the whole market. Old numbers stay until new ones are complete"""
        want, found, source = self.game.wanted(), {}, ''
        self.trouble = ''
        if self.key:
            try:
                found, source = await self.getgems(want), 'Getgems'
            except Exception as e:
                self.trouble = f'Getgems: {e}'[:120] if isinstance(e, ValueError) else f'Getgems: {type(e).__name__}'
                log.warning(self.trouble)
        if not found:
            found, source = await self.portals(want), 'Portals'
        if len(found) < len(want) * .6:                    # not a complete answer
            raise ValueError(f'{source}: only {len(found)} of {len(want)} collections')
        usd = await self.game.deposits.coin() if source == 'Getgems' else 0
        self.take(want, found, source, usd)
        self.game.fresh_looks()
        return source == 'Getgems' or not self.key

    def take(self, want, found, source, usd):
        """found: {collection: {'floor': TON, 'm': {name: TON}, 'b': {}, 's': {}}}"""
        ks = {}
        for id_, kinds in want.items():
            f = found.get(id_)
            for kind, names in kinds.items():
                for name in names:
                    ton = f and f['floor'] and f[kind].get(plain(name))
                    if ton:
                        ks.setdefault(id_, {}).setdefault(kind, {})[name] = round(max(1, ton / f['floor']), 3)
                    elif (old := self.ks.get(id_, {}).get(kind, {}).get(name)) and source == self.source:      # nobody sells it at the moment
                        ks.setdefault(id_, {}).setdefault(kind, {})[name] = old
        self.floors = {}
        if source == 'Getgems':
            from deposits import STAR_USD
            for id_, f in found.items():
                stars, tg = round(f['floor'] * usd / STAR_USD), self.game.telegram.get(id_) or 0
                if stars > 0 and (not tg or .4 < stars / tg < 2.5):      # one strange offer doesn't move a whole collection
                    self.floors[id_] = stars
        self.ks, self.tons, self.source, self.at = ks, found, source, time.time()

    # ------------------------------------------------------------ Getgems
    async def ask(self, path, **params):
        d = await self.game.deposits.get(GETGEMS + path, {'Authorization': self.key, 'accept': 'application/json'}, **params)
        await asyncio.sleep(self.pace)                     # it allows 400 questions in 5 minutes
        if not d.get('success'):
            raise ValueError('refused')
        return d['response']

    async def getgems(self, want):
        if not self.addresses:
            all_, after = {}, None
            for _ in range(20):
                r = await self.ask('gifts/collections', limit='100', **({'after': after} if after else {}))
                for c in r.get('items') or []:
                    if c.get('type', 'TgGift') == 'TgGift' and c.get('isVerified') is not False:      # a copy with the same name isn't one
                        all_.setdefault(key_of(c.get('name')), c['address'])
                after = r.get('cursor')
                if not after or not r.get('items'):
                    break
            for id_ in want:                               # collections there have names like "Toy Bears"
                names = [id_, id_ + 's', id_ + 'es'] + ([id_[:-1] + 'ies'] if id_.endswith('y') else [])
                if address := next((all_[n] for n in names if n in all_), None):
                    self.addresses[id_] = address
            self.missing = sorted(set(want) - set(self.addresses))
        out, lost = {}, 0
        for id_, address in self.addresses.items():
            try:
                r = await self.ask('collection/attributes/' + address)
                lost = 0
            except Exception as e:
                lost += 1
                if lost > 2:
                    raise
                log.warning('Getgems, %s: %s', id_, type(e).__name__)
                await asyncio.sleep(self.pace * 5)
                continue
            f = {'m': {}, 'b': {}, 's': {}}
            for a in r.get('attributes') or []:
                kind = KINDS.get(str(a.get('traitType')).lower())
                for v in (a.get('values') or []) if kind else ():
                    ton = number(v.get('minPriceNano'), 1e9) or number(v.get('minPrice'))
                    if ton:
                        f[kind][plain(v.get('value'))] = ton
            if f['m']:                                     # every NFT has a model, so the cheapest model is the cheapest NFT
                out[id_] = {**f, 'floor': min(f['m'].values())}
        return out

    # ------------------------------------------------------------ Portals
    async def portals(self, want):
        get = self.game.deposits.get
        names = {key_of(c['name']): c for c in (await get(PORTALS + 'collections', limit='300'))['collections']}
        ids, out = [i for i in want if i in names], {}
        for n in range(0, len(ids), 10):
            await asyncio.sleep(self.pace)
            short = {names[i].get('short_name') or i: i for i in ids[n:n + 10]}
            d = (await get(PORTALS + 'collections/filters', short_names=','.join(short)))['collections']
            for s, id_ in short.items():
                f = {'b': {}}
                for word, kind in (('models', 'm'), ('symbols', 's')):
                    f[kind] = {plain(x['name']): ton for x in (d.get(s) or {}).get(word) or [] if (ton := number(x.get('floor_price')))}
                if f['m']:
                    out[id_] = {**f, 'floor': min(f['m'].values())}
        for id_ in self.game.colourful():
            if id_ not in out:
                continue
            for name in want[id_]['b']:
                await asyncio.sleep(self.pace)
                try:
                    d = await get(PORTALS + 'nfts/search', offset='0', limit='5', sort_by='price asc', status='listed', collection_id=names[id_]['id'], filter_by_backdrops=name)
                except Exception as e:                     # the old price stays
                    log.warning('Portals, %s, %s: %s', id_, name, type(e).__name__)
                    await asyncio.sleep(self.pace * 5)
                    continue
                real = [number(r.get('price')) for r in d.get('results') or [] if key_of(r.get('name')) == id_ and any(a['type'] == 'backdrop' and a['value'] == name for a in r.get('attributes') or [])]
                if any(real):
                    out[id_]['b'][plain(name)] = min(x for x in real if x)
        return out

    # ------------------------------------------------------------ for others
    def price(self, id_, model, backdrop=''):
        """Getgems for the evaluation of one NFT, in TON: {'price', 'floor'}. None: nothing fresh"""
        f = self.tons.get(id_)
        if self.source != 'Getgems' or not f or time.time() - self.at > 2 * EVERY:
            return None
        return {'price': f['b'].get(plain(backdrop), 0) if backdrop else f['m'].get(plain(model), 0), 'floor': f['floor']}

    def status(self):
        if not self.at:
            text = 'first look is running' + (f', {self.trouble}' if self.trouble else '')
        else:
            text = f"{self.source}, {datetime.fromtimestamp(self.at, timezone.utc).isoformat(timespec='minutes')}, {sum(len(n) for k in self.ks.values() for n in k.values())} looks" + (f', {self.trouble}' if self.trouble else '')
        out = {'hourly prices': text}
        if not self.key:
            out['Getgems'] = 'no key: add GETGEMS_KEY'
        elif self.missing:
            out['Getgems'] = 'not found there: ' + ', '.join(self.missing[:20])
        return out

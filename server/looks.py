"""Prices of NFTs. Getgems is the only market that counts: its official API (https://api.getgems.io/public-api/docs), with a key in GETGEMS_KEY.

Every hour: one question per collection gives the lowest offer of every model, backdrop and symbol. The prices of the collections, the cases, their chances
and the upgrades follow it. The game gets multiples: the lowest price of a model divided by the lowest price of its collection.
For every NFT somebody wants to hand over: the latest finished sales of its collection, asked at that moment, see worth().
Without a key, or while Getgems doesn't answer, the last known prices of the cases stay and no NFT is evaluated.
"""
import asyncio, logging, os, re, time
from collections import defaultdict, deque
from datetime import datetime, timezone
from urllib.parse import unquote

from constants import BOT, GIFTS, SETTINGS, load

log = logging.getLogger('looks')
EVERY, AGAIN = 3600, 600                                   # seconds between two rounds, and after a failed one
GETGEMS = 'https://api.getgems.io/public-api/v1/'
QUOTA, WINDOW = 380, 300                                   # it allows 400 questions in 5 minutes
PAGES, KEEP = 6, 600                                       # pages of 100 sales looked through for one NFT, and sales remembered per collection
STAR_USD, NFT = SETTINGS['prices']['starUsd'], BOT['deposits']['nft']
START = load('prices')['stars']                            # the prices in the data files, before the first look
BLACKS = {x[0].lower() for x in GIFTS['black']}
KINDS = {'model': 'm', 'backdrop': 'b', 'symbol': 's'}
key_of = lambda s: re.sub(r'[^a-z]', '', str(s).lower())
slug_of = lambda s: re.sub(r'[^a-z0-9]', '', str(s or '').lower())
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
        self.at, self.ks, self.floors, self.tons, self.unsold, self.trouble = 0, {}, {}, {}, [], ''
        self.addresses, self.missing, self.odd = {}, [], {}
        self.asked, self.sold, self.locks = deque(), {}, defaultdict(asyncio.Lock)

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
        self.trouble = ''
        want = self.game.wanted()
        found, unsold = await self.offers(want)
        if len(found) + len(unsold) < len(want) * .6:      # not a complete answer
            raise ValueError(f'only {len(found)} of {len(want)} collections')
        self.take(want, found, unsold, await self.game.deposits.coin())
        self.game.fresh_looks()
        return True

    def take(self, want, found, unsold, usd):
        """found: {collection: {'floor': TON, 'm': {name: TON}, 'b': {}, 's': {}}}, unsold: collections nobody sells now"""
        ks = {}
        for id_, kinds in want.items():
            f = found.get(id_)
            for kind, names in kinds.items():
                for name in names:
                    ton = f and f[kind].get(plain(name))
                    if ton:
                        ks.setdefault(id_, {}).setdefault(kind, {})[name] = round(max(1, ton / f['floor']), 3)
                    elif old := self.ks.get(id_, {}).get(kind, {}).get(name):      # nobody sells it at the moment
                        ks.setdefault(id_, {}).setdefault(kind, {})[name] = old
        floors = {}
        for id_, f in found.items():
            stars, last = round(f['floor'] * usd / STAR_USD), self.game.at['stars'].get(id_) or START.get(id_) or 0
            if stars < 1:
                continue
            if last and not .4 < stars / last < 2.5 and not .8 < stars / self.odd.get(id_, 1e9) < 1.25:
                self.odd[id_] = stars                      # one strange offer doesn't move a whole collection: the next look has to find the same
                continue
            self.odd.pop(id_, None)
            floors[id_] = stars
        self.ks, self.tons, self.floors, self.unsold, self.at = ks, found, floors, sorted({*unsold, *self.missing}), time.time()

    # ------------------------------------------------------------ Getgems
    async def ask(self, path, body=None, quick=False, **params):
        """quick: a player is waiting. The hourly look goes slowly and leaves room for those questions"""
        if not self.key:
            raise ValueError('no key')
        now = time.monotonic()
        while self.asked and now - self.asked[0] > WINDOW:
            self.asked.popleft()
        if len(self.asked) >= QUOTA:
            raise ValueError('too many questions')
        self.asked.append(now)
        if 'after' in params:                              # a cursor comes ready for the address (5.7%2C68...), and get() would encode it a second time
            params['after'] = unquote(params['after'])
        d = await self.game.deposits.get(GETGEMS + path, {'Authorization': self.key, 'accept': 'application/json'}, body, **params)
        if not quick:
            await asyncio.sleep(self.pace)
        if not d.get('success'):
            raise ValueError('refused')
        return d['response']

    async def find(self, quick=False):
        """The addresses of the collections"""
        want = self.game.wanted()
        if not self.addresses:
            all_, after = {}, None
            for _ in range(20):
                r = await self.ask('gifts/collections', quick=quick, limit='100', **({'after': after} if after else {}))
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

    async def offers(self, want):
        """The lowest offers of every collection, and the collections without any"""
        await self.find()
        out, unsold, lost = {}, [], 0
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
            elif r.get('attributes'):
                unsold.append(id_)
        return out, unsold

    # ------------------------------------------------------------ one NFT
    async def sales(self, id_, enough):
        """The latest finished sales of a collection for TON, the newest first: [{at, ton, gift, model, backdrop}]. Page after page until enough(sales)"""
        await self.find(quick=True)
        address = self.addresses.get(id_)
        if not address:
            return []
        async with self.locks[id_]:
            known, after = self.sold.get(id_) or ({}, None)
            for n in range(PAGES):
                if n and (not after or enough(self.sorted(known))):
                    break
                r = await self.ask('collection/history/' + address, quick=True, types='sold', limit='100', **({'after': after} if n else {}))
                items = [x for x in r.get('items') or [] if (x.get('typeData') or {}).get('type', 'sold') == 'sold']
                new = [x for x in items if x['hash'] + x['address'] not in known]
                if not n and (len(new) == len(items) or not known):      # nothing in common with what we know: there may be a gap, so from the beginning
                    known, after = {}, r.get('cursor')
                elif n:
                    after = r.get('cursor')
                known.update(await self.named(new))
                if not items:
                    break
            rows = sorted(known.items(), key=lambda x: -x[1]['at'])
            if len(rows) > KEEP:
                rows, after = rows[:KEEP], None
            self.sold[id_] = dict(rows), after
            return self.sorted(known)

    @staticmethod
    def sorted(known):
        return sorted((x for x in known.values() if x['ton']), key=lambda x: -x['at'])

    async def named(self, items):
        """Sales don't say which model was sold, so the NFTs are asked for theirs, fifty at once"""
        looks, all_ = {}, list({x['address'] for x in items})
        for r in await asyncio.gather(*(self.ask('nfts/list', {'addressList': all_[n:n + 50]}, quick=True) for n in range(0, len(all_), 50))):
            for x in r.get('items') or []:
                looks[x['address']] = {str(a.get('traitType')).lower(): plain(a.get('value')) for a in x.get('attributes') or []}
        out = {}
        for x in items:
            d, at = x['typeData'], float(x.get('timestamp') or 0)
            fair = d.get('currency') in (None, 'TON') and not d.get('rejectFromGlobalTop')      # Getgems itself doesn't count some sales
            has = looks.get(x['address'], {})
            out[x['hash'] + x['address']] = {'at': at / 1000 if at > 1e11 else at, 'ton': (number(d.get('priceNano'), 1e9) or number(d.get('price'))) if fair else 0, 'gift': slug_of(x.get('name')), 'model': has.get('model', ''), 'backdrop': has.get('backdrop', '')}
        return out

    async def worth(self, slug, model, backdrop):
        """What the last sale says about one NFT, in TON: {price, by, sales: {model, backdrop, collection}, review}. None: no such sale is known.
        The last sale of the same model counts. A Black or Onyx Black backdrop is worth more than the model, so there the last sale with that backdrop counts,
        and such sales say nothing about NFTs on other backdrops. Without a sale of the model the lower one of backdrop and collection counts.
        review: a sale can be staged, two friends are enough. When the price looks like that, an admin has to agree"""
        id_, own, model, backdrop = key_of(slug.rsplit('-', 1)[0]), slug_of(slug), plain(model), plain(backdrop)
        black = backdrop in BLACKS
        def split(rows):
            rows = [x for x in rows if x['gift'] != own]   # earlier sales of this very NFT don't count
            alike = [x for x in rows if (x['backdrop'] == backdrop if black else x['backdrop'] not in BLACKS)]
            return {'model': [x for x in alike if model and x['model'] == model], 'backdrop': [x for x in rows if backdrop and x['backdrop'] == backdrop], 'collection': rows if black else alike}
        main = 'backdrop' if black else 'model'
        kinds = split(await self.sales(id_, lambda rows: len(split(rows)[main]) >= max(3, NFT['minSales'])))
        last = {k: v[0]['ton'] for k, v in kinds.items() if v}
        by = main if main in last else min((k for k in ('model', 'backdrop', 'collection') if k in last), key=last.get, default='')
        if not by:
            return None
        rows, price = kinds[by], last[by]
        f = self.tons.get(id_) if time.time() - self.at < 3 * EVERY else None
        offer = f and f['b' if black else 'm'].get(backdrop if black else model)
        before = sorted(x['ton'] for x in rows[1:6])
        if by != main or len(rows) < NFT['minSales']:
            review = 'few'
        elif time.time() - rows[0]['at'] > NFT['saleDays'] * 86400:
            review = 'old'
        elif not f or price > 3 * f['floor'] or offer and price > 1.1 * offer or price > 1.5 * before[len(before) // 2]:
            review = 'rare'
        else:
            review = ''
        return {'price': price, 'by': by, 'sales': last, 'review': review}

    def status(self):
        if not self.at:
            text = 'first look is running' + (f', {self.trouble}' if self.trouble else '')
        else:
            text = f"Getgems, {datetime.fromtimestamp(self.at, timezone.utc).isoformat(timespec='minutes')}, {sum(len(n) for k in self.ks.values() for n in k.values())} looks" + (f', {self.trouble}' if self.trouble else '')
        out = {'hourly prices': text}
        if not self.key:
            out['Getgems'] = 'no key: add GETGEMS_KEY. Until then prices stand still and NFTs are not evaluated'
        elif self.missing:
            out['Getgems'] = 'not found there: ' + ', '.join(self.missing[:20])
        return out

"""Prices of NFTs. Getgems counts: its official API (https://api.getgems.io/public-api/docs), with a key in GETGEMS_KEY.
While there is no key, or Getgems doesn't answer, Telegram Market counts: its prices in TON. For the cases
the full price, because that is what it takes to buy the NFT, for deposits without the commission, see offered().

Every hour: one question per collection gives the lowest offer of every model, backdrop and symbol. The prices of the collections, the cases, their chances
and the upgrades follow it. The game gets multiples: the lowest price of a model divided by the lowest price of its collection.
For every NFT somebody wants to hand over: the latest finished sales of its collection, asked at that moment, see worth().
"""
import asyncio, json, logging, math, os, random, re, time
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
        self.at, self.ks, self.floors, self.tons, self.unsold, self.trouble, self.source, self.unread = 0, {}, {}, {}, [], '', '', {}
        self.addresses, self.missing, self.odd = {}, [], {}
        self.sure = {}                                     # collection: looks whose high price a second offer has confirmed
        self.who = {}                                      # {collection: {'': model, '*Black': model, '#Paw': model}}: the model of the cheapest offer, that is the NFT the price is for
        self.looked = {}                                   # collection: when its looks were read from Telegram Market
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
            ok, began = False, time.monotonic()
            try:
                ok = await self.round()
            except Exception as e:
                self.trouble = f'{type(e).__name__} {e}'[:120] if isinstance(e, ValueError) else type(e).__name__
                log.warning('The hourly look at the market: %s', self.trouble)
            await asyncio.sleep(max(60, EVERY - time.monotonic() + began) if ok else AGAIN)

    async def round(self):
        """One look at the whole market. Old numbers stay until new ones are complete"""
        self.trouble = ''
        want = self.game.wanted()
        if self.key:
            try:
                self.use('Getgems', want, *await self.offers(want), await self.game.deposits.coin())
                return True
            except Exception as e:
                self.trouble = f'Getgems: {e}'[:120] if isinstance(e, ValueError) else f'Getgems: {type(e).__name__}'
                log.warning(self.trouble)
        await self.telegram(want)
        return not self.key

    def use(self, source, want, found, unsold, usd):
        if len(found) + len(unsold) < len(want) * .6:      # not a complete answer
            raise ValueError(f'{source}: only {len(found)} of {len(want)} collections')
        if source == 'Getgems':                            # there the names of the models come with their prices. It doesn't say which model a backdrop is on
            for id_, f in found.items():
                low = min(f['m'], key=f['m'].get)
                if name := next((m for m in GIFTS['models'].get(id_, []) if plain(m) == low), ''):
                    self.known(id_, '', name)
        self.source = source
        self.take(want, found, unsold, usd)
        self.game.fresh_looks()

    def known(self, id_, look, model):
        if model:
            self.who.setdefault(id_, dict(self.game.at.get('who', {}).get(id_, {})))[look] = model

    # ------------------------------------------------------------ Telegram Market
    async def patient(self, ask):
        """A question of the hourly look. When Telegram asks to wait, it waits and goes on more slowly"""
        market = self.game.market
        for turn in range(6):
            try:
                return await ask()
            except Exception as e:
                code = getattr(e, 'code', '')
                if code == 'not connected':
                    raise ValueError('Telegram Market: not connected') from None
                if turn == 5 or code not in ('busy', 'Telegram busy', 'Telegram did not answer'):
                    raise
                if code == 'busy':
                    wait = max(0, market.pause - time.monotonic())
                    self.trouble = f'Telegram asked to wait {round(wait)} s at {datetime.now(timezone.utc):%H:%M}'
                    market.rest = min(12, market.rest * 1.5)
                    await asyncio.sleep((wait + 3) * self.pace)
                else:
                    await asyncio.sleep(3 * self.pace)

    async def telegram(self, want):
        """First the collections, that takes a few minutes. Then the models, backdrops and symbols of the cases, all of one collection and kind in one question.
        What is found counts bit by bit"""
        market, found, unsold, numbers, self.unread = self.game.market, {}, [], {}, {}
        self.looked = {**self.game.at.get('looked', {}), **self.looked}      # a restart doesn't begin from nothing
        self.sure = self.sure or {i: set(k['ok']) for i, k in self.game.at.get('ks', {}).items() if k.get('ok')}
        names, usd = {key_of(x[0]): x[0] for x in GIFTS['collections']}, await self.game.deposits.coin()
        await self.patient(market.kept)
        for id_ in want:
            try:
                numbers[id_] = await self.patient(lambda: market.number(slug_of(names[id_])))
                got = await self.patient(lambda: market.offers(numbers[id_])) if numbers[id_] else None
                if got:
                    found[id_] = {'floor': got[0][0], 'm': {}, 'b': {}, 's': {}}
                    self.known(id_, '', market.models.get((numbers[id_], '', '')))
                elif got is not None:
                    unsold.append(id_)
            except ValueError:
                raise
            except Exception as e:
                self.unread[id_] = getattr(e, 'code', '') or type(e).__name__
                log.warning('Telegram Market, %s: %s', id_, self.unread[id_])
            await asyncio.sleep(market.rest / 3 * self.pace)
        self.missing = []
        self.use('Telegram Market', want, found, unsold, usd)
        ids = sorted((i for i in found if time.time() - self.looked.get(i, 0) > EVERY - 600), key=lambda i: self.looked.get(i, 0) + random.random())      # the server may fall asleep before the end, so the ones that wait longest come first
        for n, id_ in enumerate(ids, 1):
            try:
                for kind, list_ in want[id_].items():
                    if list_:
                        found[id_][kind] = await self.patient(lambda: market.lows(numbers[id_], kind, list_))
                        found[id_].setdefault('read', []).append(kind)
                        for name in list_ if kind != 'm' else ():
                            self.known(id_, ('*' if kind == 'b' else '#') + name, market.models.get((numbers[id_], kind, plain(name))))
                        await asyncio.sleep(market.rest * self.pace)
                self.looked[id_] = int(time.time())
            except ValueError:
                raise
            except Exception as e:
                self.unread[id_] = getattr(e, 'code', '') or type(e).__name__
                log.warning('Telegram Market, looks of %s: %s', id_, self.unread[id_])
            if n % 10 == 0 or n == len(ids):
                self.use('Telegram Market', want, found, unsold, usd)
        sure = {}
        for id_, looks in json.loads(self.game.js.call('doubts', json.dumps(self.ks))).items():
            for m in looks:
                kind, name = ('b', m[1:]) if m[0] == '*' else ('s', m[1:]) if m[0] == '#' else ('m', m)
                try:
                    got = await self.patient(lambda: market.offers(numbers[id_], kind, name))
                    if len(got) > 1 and got[1][0] <= 1.5 * got[0][0]:
                        sure.setdefault(id_, set()).add(m)
                except ValueError:
                    raise
                except Exception as e:
                    log.warning('Telegram Market, %s of %s: %s', m, id_, getattr(e, 'code', '') or type(e).__name__)
                await asyncio.sleep(market.rest * self.pace)
        self.sure = sure
        self.use('Telegram Market', want, found, unsold, usd)

    async def offered(self, slug, model, backdrop):
        """What Telegram Market says about one NFT, in TON without the commission: {price, by, sales, review}, asked at this moment.
        The lowest offer of the same model counts (of the backdrop when it is Black or Onyx Black). With fewer than minSales + 1 other offers one seller could set
        any price, so the lowest price of the collection counts and an admin has to agree.
        Then the history: when this NFT or one of the same kind was bought for less in the last days, that price counts. A sale never raises the price, because it can be staged"""
        market, own, usd = self.game.market, slug.lower(), await self.game.deposits.coin()
        gift_id = await market.number(slug.rsplit('-', 1)[0])
        if not gift_id:
            return None
        kept = await market.kept()
        others = lambda rows: [(p * kept, s) for p, s in rows if s != own]      # the player's own offer never sets the price
        kind, name = ('b', backdrop) if backdrop.lower() in BLACKS else ('m', model)
        alike, all_ = others(await market.offers(gift_id, kind, name)), others(await market.offers(gift_id))
        prices = {'collection': all_[0][0]} if all_ else {}
        enough = len(alike) > NFT['minSales']
        if enough:
            prices = {'backdrop' if kind == 'b' else 'model': alike[0][0], **prices}
        if not prices:
            return None
        by = next(iter(prices))
        price, last = prices[by], None
        for s in [slug] + [s for _, s in alike[:4]]:
            try:
                got = await market.sold(s)
            except Exception as e:                         # the history helps, but there is a price without it
                log.warning('The history of %s: %s', s, getattr(e, 'code', '') or type(e).__name__)
                continue
            if got and time.time() - got[0] < NFT['saleDays'] * 86400 and (not last or got[0] > last[0]):
                last = got
        if last:
            prices['last'] = last[1] / usd
            if prices['last'] < price:
                by, price = 'last', prices['last']
        return {'price': price, 'by': by, 'sales': prices, 'review': 'few' if not enough else 'rare' if not all_ or price > 3 * all_[0][0] else ''}

    def take(self, want, found, unsold, usd):
        """found: {collection: {'floor': TON, 'm': {name: TON}, 'b': {}, 's': {}}}, unsold: collections nobody sells now"""
        ks = {}
        for id_, kinds in want.items():
            f = found.get(id_)
            for kind, names in kinds.items():
                for name in names:
                    ton = f and f[kind].get(plain(name))
                    if ton:
                        ks.setdefault(id_, {}).setdefault(kind, {})[name] = round(max(1, ton / f['floor']), 6)
                    elif old := (self.ks or self.game.at.get('ks', {})).get(id_, {}).get(kind, {}).get(name):      # nobody sells it at the moment, or it has not been asked for yet in this round
                        ks.setdefault(id_, {}).setdefault(kind, {})[name] = old
                        look = {'b': '*', 's': '#'}.get(kind, '') + name
                        if kind in (f or {}).get('read', ()) or look in (self.ks or self.game.at.get('ks', {})).get(id_, {}).get('gone', ()):
                            ks[id_].setdefault('gone', []).append(look)      # the price stays, but it is no prize of the upgrade until somebody sells it again
        for id_, names in self.sure.items():
            if names and id_ in ks:
                ks[id_]['ok'] = sorted(names)
        floors = {}
        for id_, f in found.items():
            stars, last = math.ceil(f['floor'] * usd / STAR_USD - 1e-6), self.game.at['stars'].get(id_) or START.get(id_) or 0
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
                out[id_] = {**f, 'floor': min(f['m'].values()), 'read': list(f)}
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

    async def value(self, slug, model, backdrop):
        """One NFT on the market that counts now: worth() or offered(), and the name of the market"""
        if self.key:
            try:
                x = await self.worth(slug, model, backdrop)
                return x and {**x, 'market': 'Getgems'}
            except Exception as e:
                log.warning('Getgems: %s', e if isinstance(e, ValueError) else type(e).__name__)
        x = await self.offered(slug, model, backdrop)
        return x and {**x, 'market': 'Telegram Market'}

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
        f = self.tons.get(id_) if self.source == 'Getgems' and time.time() - self.at < 3 * EVERY else None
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
            text = f"{self.source}, {datetime.fromtimestamp(self.at, timezone.utc).isoformat(timespec='minutes')}, {sum(len(n) for k in self.ks.values() for w, n in k.items() if w not in ('ok', 'gone'))} looks" + (f', {self.trouble}' if self.trouble else '')
        out = {'hourly prices': text}
        if self.source == 'Telegram Market':
            if star := self.game.market.star:
                out['withdrawn Star'] = f'{star} dollars, the game counts {STAR_USD}' + ('' if abs(star / STAR_USD - 1) < .01 else ': CHANGE prices.starUsd in settings.json')
            out['looks read'] = f"{len(self.looked)} collections of {sum(1 for w in self.game.wanted().values() if any(w.values()))}, a question every {self.game.market.rest:.1f} s"
        if self.unread:
            out['no price'] = '; '.join(f'{k}: {v}' for k, v in list(self.unread.items())[:8])
        if self.unsold:
            out['not on sale'] = ', '.join(self.unsold[:20])
        if not self.key:
            out['Getgems'] = 'no key: add GETGEMS_KEY. Until then Telegram Market counts'
        elif self.missing:
            out['Getgems'] = 'not found there: ' + ', '.join(self.missing[:20])
        return out

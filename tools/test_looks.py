"""Checks server/looks.py and the chances of all cases, with the real rules. Getgems is played by this file.

    pip install -r server/requirements.txt && python tools/test_looks.py
"""
import asyncio, json, math, os, random, sys, tempfile, time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
os.environ.pop('GETGEMS_KEY', None)
import constants            # noqa: E402
constants.SHARED['settings'] = constants.SHARED['settings'].replace('"on": false', '"on": true', 1)      # the cases are switched off in the game, here they are checked all the same
import looks as L
from db import Db
from game import Game

SEE = '''JSON.stringify({ cases: CASES.map(c => ({ id: c.id, off: !!c.off, price: c.price, one: !!c.mono, cheap: !!c.cheap, noModel: (c.prizes || []).filter(x => x.id && !(x.lk && x.lk[0] && x.lk[1] >= 0)).length, pr: (c.prizes || []).map(x => [x.nm || (x.lk ? x.lk[0] : x.id || 'Stars'), x.v, x.p]) })),
  aims: AIMS.map(a => [a.id, a.m || '', a.v, a.k || 1, aimLook(a)]), backs: BACKDROPS.map(b => b[0]) })'''


async def main():
    game = Game(None, 'x' * 16, lambda c: '', db=Db(':memory:'))
    game.touch = lambda: None
    look, see = game.looks, lambda: json.loads(game.js.eval(SEE))
    look.pace = 0
    base = game.at

    def check(name, hidden=0):
        d, off, back = see(), [], []
        for c in d['cases']:
            assert not c['noModel'], (name, 'every NFT in a case has a model', c)
            if c['off'] or not c['price']:
                off += [c['id']] if c['off'] else []
                continue
            pr = c['pr']
            assert abs(sum(p for *_, p in pr) - 100) < .01 and all(p > 0 and v > 0 for _, v, p in pr), (name, c)
            back.append(sum(v * p for _, v, p in pr) / 100 / c['price'])
            assert back[-1] <= .8601, (name, 'pays too much', c)
            wins = sum(p for _, v, p in pr if v > c['price'])
            assert 35.9 <= wins <= 40.1, (name, 'chance to win the price back', wins, c)
            if c['cheap']:
                ups = [x for x in pr if x[1] > c['price']]
                assert all(a[2] <= b[2] for a, b in zip(ups, ups[1:])), (name, 'a dearer prize drops more often', c)
                if name in ('data files', 'back to the data files'):
                    assert abs(back[-1] - .83) < .003 and 39.9 < wins < 40.1, (name, back[-1], wins, c)
            if c['one']:                                   # a dearer prize never drops more often than a cheaper one on the same side of the price (the sum of the rounded chances has to be 100)
                for side in (lambda v: v > c['price'], lambda v: v <= c['price']):
                    row = [x for x in pr if side(x[1])]
                    assert all(a[1] == b[1] or a[2] <= b[2] + .5 for a, b in zip(row, row[1:])), (name, c)
        for id_, m, v, k, lk in d['aims']:
            assert lk[0] and 0 <= lk[1] < len(d['backs']) and k >= 1, (name, id_, m, lk)
            assert m[:1] != '*' or d['backs'][lk[1]] == m[1:]
            assert m[:1] != '#' or lk[2] == m[1:]
        print(f"{name}: {len(d['cases'])} cases, {len(off)} hidden {off[:6]}, they return {min(back):.3f} to {max(back):.3f}, {len(d['aims'])} upgrade prizes")
        assert len(off) <= hidden, off
        return {c['id']: c for c in d['cases']}
    first = check('data files', 16)

    want = game.wanted()
    assert len(want) == 125 and 'Black' in want['toybear']['b'] and not any(w['s'] or set(w['b']) - {'Black', 'Onyx Black'} for w in want.values()), 'only what players see is a prize'
    names = {L.key_of(x[0]): x[0] for x in json.load(open(os.path.join(ROOT, 'assets/data/gifts.json')))['collections']}
    asked, down, floor, history, looks_of = [], [], {'x': 30}, {}, {}
    async def get(url, headers=None, body=None, **p):
        asked.append(url)
        if 'tonapi' in url:
            return {'rates': {'TON': {'prices': {'USD': .73}}}}
        if 'coinbase' in url:
            return {'data': {'amount': '.73'}}
        if 'getgems' not in url:
            raise ValueError('not here')
        assert headers['Authorization'] == 'secret'
        if down:
            raise ValueError('api.getgems.io says 429')
        if url.endswith('gifts/collections'):
            all_ = [{'address': 'EQ' + i, 'name': n + 's', 'type': 'TgGift', 'isVerified': True} for i, n in names.items()]
            n = int(p.get('after') or 0)
            fake = [{'address': 'EQfake', 'name': 'Toy Bear', 'type': 'TgGift', 'isVerified': False}] if not n else []
            return {'success': True, 'response': {'items': fake + all_[n:n + 100], 'cursor': '100' if not n else None}}
        if url.endswith('nfts/list'):
            assert 0 < len(body['addressList']) <= 50
            return {'success': True, 'response': {'items': [{'address': a, 'attributes': [{'traitType': 'Model', 'value': looks_of[a][0]}, {'traitType': 'Backdrop', 'value': looks_of[a][1]}]} for a in body['addressList'] if a in looks_of]}}
        if '/history/' in url:
            assert p['types'] == 'sold'
            rows, n = sorted(history.get(url.rsplit('/EQ', 1)[1], []), key=lambda x: -x['timestamp']), int(p.get('after', '5.7,0').split(',')[1])
            return {'success': True, 'response': {'items': rows[n:n + 100], 'cursor': f'5.7%2C{n + 100}' if len(rows) > n + 100 else None}}
        id_, x = url.rsplit('/EQ', 1)[1], floor['x']
        if id_ == 'lolpop':                                # nobody sells any
            return {'success': True, 'response': {'attributes': [{'traitType': 'Model', 'values': [{'value': 'Gold', 'minPriceNano': None}]}]}}
        row = lambda word, kind: {'traitType': word, 'values': [{'value': n, 'count': 5, 'minPriceNano': str(int(x * 1e9 * (1 + i)))} for i, n in enumerate(want[id_][kind])] + [{'value': 'Nobody sells it', 'count': 1, 'minPriceNano': None}]}
        m = row('Model', 'm')
        m['values'].append({'value': 'Cheapest', 'minPrice': str(x)})
        return {'success': True, 'response': {'attributes': [m, row('Backdrop', 'b'), row('Symbol', 's')]}}
    game.deposits.get = get

    # without a key Telegram Market is asked (tools/test_telegram.py). When it doesn't answer either, nothing changes
    class Off:
        pause = 0
        async def number(self, name):
            e = Exception()
            e.code = 'not connected'
            raise e
        async def kept(self):
            await self.number('')
    game.market = Off()
    try:
        await look.round()
        raise SystemExit('a look without a key')
    except ValueError as e:
        assert 'not connected' in str(e) and not [u for u in asked if 'getgems' in u] and game.at == base and 'no key' in look.status()['Getgems']

    os.environ['GETGEMS_KEY'] = 'secret'
    stars = round(30 * .73 / .013)
    game.take({**base, 'stars': {**{i: stars for i in want}, 'witchhat': stars * 5}})
    assert await look.round() and not look.missing, look.missing
    assert look.addresses['toybear'] == 'EQtoybear', 'a copy that is not verified never counts'
    second_model = want['toybear']['m'][1]
    assert game.at['stars']['toybear'] == stars and game.at['ks']['toybear']['m'][second_model] == 2.0
    assert game.at['none'] == ['lolpop'] and 'lolpop' not in game.at['stars'], 'what nobody sells is no prize'
    assert game.at['stars']['witchhat'] == stars * 5, 'a sudden jump is not believed at once'
    assert await look.round() and game.at['stars']['witchhat'] == stars, 'but when the next look finds the same'
    check('Getgems', 125)
    assert 'secret' not in json.dumps(look.status()) + json.dumps(game.at)
    assert not [u for u in asked if 'portal' in u or 'giftasset' in u]

    # one NFT: the last sale of its model
    now, count = time.time(), [0]
    def sold(num, ton, model, backdrop='Blue', hours=1, **more):
        count[0] += 1
        a = f'EQn{num}'
        looks_of[a] = (model, backdrop)
        history.setdefault('toybear', []).append({'address': a, 'name': f'Toy Bear #{num}', 'timestamp': int((now - hours * 3600) * 1000), 'hash': f'h{count[0]}', 'typeData': {'type': 'sold', 'priceNano': str(int(ton * 1e9)), 'currency': 'TON', **more}})
    model, offer = second_model, 60                        # the lowest offer of this model is 60 TON
    ask = lambda slug='ToyBear-7', m=model, b='Blue': look.worth(slug, m, b)
    assert await ask() is None, 'no sale, no price'
    sold(900, 20, 'Other', hours=2)
    r = await ask()
    assert (r['price'], r['by'], r['review']) == (20, 'collection', 'few') or (r['price'], r['review']) == (20, 'few'), r
    for i in range(250):
        sold(1000 + i, 25, 'Other', 'Green', hours=3 + i / 100)
    sold(1, 50, model, hours=30); sold(2, 52, model, hours=40); sold(3, 54, model, hours=50)
    look.sold.clear()
    r = await ask()
    assert (r['price'], r['by'], r['review']) == (50, 'model', '') and r['sales'] == {'model': 50, 'backdrop': 20, 'collection': 20}, ('found on the third page', r)
    sold(4, 48, model, hours=.5)
    n = len(asked)
    assert (await ask())['price'] == 48 and len(asked) - n == 2, 'a fresh sale counts at once, and only new ones are asked for'
    sold(5, 300, model, 'Black', hours=.4); sold(7, 900, model, hours=.3); sold(8, 900, model, hours=.3, currency='USDT'); sold(9, 900, model, hours=.3, rejectFromGlobalTop=True)
    assert (await ask())['price'] == 48, 'Black, the NFT itself, other coins and sales Getgems does not count'
    r = await ask(b='Black')
    assert (r['price'], r['by'], r['review']) == (300, 'backdrop', 'few'), r
    sold(10, 70, model, hours=.2)
    assert (await ask())['review'] == 'rare', 'above the lowest offer: maybe staged'
    history['toybear'] = [x for x in history['toybear'] if x['name'] in ('Toy Bear #1', 'Toy Bear #2')]
    for x in history['toybear']:
        x['timestamp'] -= 20 * 86400000
    look.sold.clear()
    assert (await ask())['review'] == 'old'
    look.asked.extend([time.monotonic()] * L.QUOTA)
    try:
        await ask()
        raise SystemExit('more questions than Getgems allows')
    except ValueError:
        look.asked.clear()

    # Getgems stops answering: everything stays as it was
    down.append(1)
    before = game.at
    try:
        await look.round()
        raise SystemExit('a look without an answer')
    except ValueError:
        assert game.at == before

    # whatever the market does, no case pays too much
    random.seed(5)
    for name, f in (('all looks x100', lambda: 100), ('all looks cost the same', lambda: 1), ('random 1', lambda: math.exp(random.random() * 3)), ('random 2', lambda: math.exp(random.random() * 2))):
        game.take({**base, 'ks': {i: {k: {n: f() for n in v} for k, v in w.items()} for i, w in want.items()}})
        check(name, 160)
    game.take({**base, 'ks': {}})
    assert check('back to the data files', 16) == first

    # a gift with a symbol comes back from the database as it was, also from a database that is older than symbols
    path = os.path.join(tempfile.mkdtemp(), 'old.db')
    import db as module
    now, module.TABLES = module.TABLES, module.TABLES.replace("  symbol     TEXT NOT NULL DEFAULT '',\n", '')
    assert now != module.TABLES
    module.Db.has_symbol, keep = (lambda self: True), module.Db.has_symbol
    module.Db(path).close()
    module.TABLES, module.Db.has_symbol = now, keep
    data = Db(path)
    gifts = [{'uid': 2, 'id': 'toybear', 'lk': ['Gold', 3, 'Paw'], 'k': 2.5}, {'uid': 1, 'id': 'toybear', 'lk': ['Gold', 3]}]
    data.write(*Db.job({'7': {'n': 'Ann', 's': {'balance': 5, 'uid': 3, 'gifts': gifts, 'outs': []}}}, {}))
    data.close()
    back = Db(path).players()['7']['s']['gifts']
    assert sorted(back, key=lambda g: -g['uid']) == gifts, back
    print('All checks of the looks passed')

asyncio.run(main())

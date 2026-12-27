"""Checks server/looks.py and the chances of all cases, with the real rules. Getgems and Portals are played by this file.

    pip install -r server/requirements.txt && python tools/test_looks.py
"""
import asyncio, json, math, os, random, re, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
os.environ.pop('GETGEMS_KEY', None)
import looks as L
from db import Db
from game import Game

SEE = '''JSON.stringify({ cases: CASES.map(c => ({ id: c.id, off: !!c.off, price: c.price, one: !!c.mono, pr: (c.prizes || []).map(x => [x.nm || (x.lk ? x.lk[0] : x.id || 'BRPT'), x.v, x.p]) })),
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
            if c['off'] or not c['price']:
                off += [c['id']] if c['off'] else []
                continue
            pr = c['pr']
            assert abs(sum(p for *_, p in pr) - 100) < .01 and all(p > 0 and v > 0 for _, v, p in pr), (name, c)
            back.append(sum(v * p for _, v, p in pr) / 100 / c['price'])
            assert back[-1] <= .9251, (name, 'pays too much', c)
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
    first = check('data files', 6)

    want = game.wanted()
    assert len(want) == 125 and 'Black' in want['toybear']['b'] and want['toybear']['s'] and 'toybear' in game.colourful() and 'instantramen' not in game.colourful()

    # Portals, without a key
    asked = []
    names = {id_: n for id_, n in ((L.key_of(x[0]), x[0]) for x in json.load(open(os.path.join(ROOT, 'assets/data/gifts.json')))['collections'])}
    factor = {'x': 2.0}
    async def get(url, headers=None, **p):
        asked.append((url, headers))
        if 'getgems' in url:
            assert headers['Authorization'] == 'secret'
            if down:
                raise ValueError('api.getgems.io says 429')
            if url.endswith('gifts/collections'):
                all_ = [{'address': 'EQ' + i, 'name': n + 's', 'type': 'TgGift', 'isVerified': True} for i, n in names.items()]
                n = int(p.get('after') or 0)
                fake = [{'address': 'EQfake', 'name': 'Toy Bear', 'type': 'TgGift', 'isVerified': False}] if not n else []
                return {'success': True, 'response': {'items': fake + all_[n:n + 100], 'cursor': '100' if not n else None}}
            id_ = url.rsplit('/EQ', 1)[1]
            row = lambda word, kind: {'traitType': word, 'values': [{'value': n, 'count': 5, 'minPriceNano': str(int(30e9 * factor['x'] * (1 + i)))} for i, n in enumerate(want[id_][kind])] + [{'value': 'Nobody sells it', 'count': 1, 'minPriceNano': None}]}
            base_ = {'value': 'Cheapest', 'minPrice': '30'}
            m = row('Model', 'm')
            m['values'].append(base_)
            return {'success': True, 'response': {'attributes': [m, row('Backdrop', 'b'), row('Symbol', 's')]}}
        if 'tonapi' in url:
            return {'rates': {'TON': {'prices': {'USD': .73}}}}
        if 'coinbase' in url:
            return {'data': {'amount': '.73'}}
        if url.endswith('api/collections'):
            return {'collections': [{'name': n, 'short_name': i, 'id': i} for i, n in names.items()]}
        if url.endswith('filters'):
            row = lambda i, kind: [{'name': n, 'floor_price': str(20 * factor['x'])} for n in want[i][kind]]
            return {'collections': {i: {'models': row(i, 'm') + [{'name': 'Cheapest', 'floor_price': '20'}, {'name': 'Nobody sells it'}], 'symbols': row(i, 's'), 'backdrops': [{'name': 'Black', 'floor_price': '0.01'}]} for i in p['short_names'].split(',')}}
        if url.endswith('nfts/search'):
            i, b = p['collection_id'], p['filter_by_backdrops']
            has = lambda x: [{'type': 'backdrop', 'value': x}]
            return {'results': [{'name': 'Other', 'price': '1', 'attributes': has(b)}, {'name': names[i], 'price': '2', 'attributes': has('Wrong')}, {'name': names[i], 'price': '100', 'attributes': has(b)}]}
        raise ValueError('not here')
    down, game.deposits.get = [], get
    assert await look.round() and look.source == 'Portals'
    k = game.at['ks']['toybear']
    assert set(k['m'].values()) == {2.0} and k['b']['Black'] == 5.0, 'the list of backdrops at Portals is never believed'
    assert 'b' not in game.at['ks']['instantramen'], 'only cases of backdrops ask for them'
    assert not look.floors and look.price('toybear', 'Gold') is None
    second = check('Portals', 125)
    assert second['b_toybear']['price'] != first['b_toybear']['price'], 'cases follow the market'

    # Getgems, with a key
    os.environ['GETGEMS_KEY'] = 'secret'
    game.telegram = {'toybear': 1700, 'lolpop': 100}
    factor['x'] = 1.0
    assert await look.round() and look.source == 'Getgems' and not look.missing, look.missing
    assert look.addresses['toybear'] == 'EQtoybear', 'a copy that is not verified never counts'
    stars = round(30 * .73 / .013)
    assert look.floors['toybear'] == stars == game.at['stars']['toybear'] and 'lolpop' not in look.floors, 'a price far from Telegram Market is not believed'
    second_model = want['toybear']['m'][1]
    assert look.price('toybear', second_model) == {'price': 60.0, 'floor': 30.0} and game.at['ks']['toybear']['m'][second_model] == 2.0
    check('Getgems', 125)
    assert 'secret' not in json.dumps(look.status()) + json.dumps(game.at)

    # Getgems stops answering: Portals steps in, and it is tried again soon
    down.append(1)
    assert not await look.round() and look.source == 'Portals' and 'Getgems' in look.status()['hourly prices']

    # whatever the market does, no case pays too much
    random.seed(5)
    for name, f in (('all looks x100', lambda: 100), ('all looks cost the same', lambda: 1), ('random 1', lambda: math.exp(random.random() * 3)), ('random 2', lambda: math.exp(random.random() * 2))):
        game.take({**base, 'ks': {i: {k: {n: f() for n in v} for k, v in w.items()} for i, w in want.items()}})
        check(name, 160)
    game.take({**base, 'ks': {}})
    assert check('back to the data files', 6) == first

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

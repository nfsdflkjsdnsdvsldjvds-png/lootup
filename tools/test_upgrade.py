"""The upgrade finds the NFT whose chance is closest to the one the player set, and plays the real chance of it. python tools/test_upgrade.py"""
import asyncio
import json
import os
import sys
from types import SimpleNamespace

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
from db import Db              # noqa: E402
from game import Game, No      # noqa: E402


async def main():
    game = Game(SimpleNamespace(), 'x' * 16, lambda c: '', db=Db(':memory:'))
    game.support, game.store = SimpleNamespace(on=True, group=0, token='', lang='en'), SimpleNamespace(save=None)

    async def nothing():
        return None
    game.prices, game.claim, game.promo = nothing, lambda u: None, []
    await game.ready()

    async def act(do, **args):
        return await game.play({'id': 1, 'first_name': 'Ann'}, {'init': 'x', 'do': do, 'b': game.build, 'v': game.version, 'day': '2026-12-28', 'rid': os.urandom(8).hex(), **args})
    await act('state')
    await game.run('1', '!paid', {'n': 1000000})

    # for every stake and chance: no other prize comes closer, and the chance is the one of the prize
    rows = json.loads(game.js.eval('''(() => { S = NEW(); S.balance = 1e6; const out = []; for (const stars of [150, 300, 500, 800, 1500, 4000, 20000, 90000]) for (const ch of [5, 10, 30, 50, 75, 80]) {
        const u = calc({ uids: [], stars, ch, mul: 0, lock: null }), all = AIMS.filter(a => a.v > stars).map(a => ({ key: a.key, c: cents(chanceOf(stars * SELL_RATE, a.v)) })).filter(a => a.c >= MIN_CHANCE);
        out.push({ stars, ch, chance: u.chance, target: u.target, own: (all.find(a => a.key === u.target) || {}).c, best: Math.min(...all.map(a => Math.abs(a.c - ch))), v: aimOf(u.target).v }); } return JSON.stringify(out); })()'''))
    for r in rows:
        assert r['chance'] == r['own'] and abs(abs(r['chance'] - r['ch']) - r['best']) < 1e-6 and r['chance'] <= 80 and r['v'] > r['stars'], r
    print('wanted 75%:', {r['stars']: r['chance'] for r in rows if r['ch'] == 75}, 'wanted 30%:', {r['stars']: r['chance'] for r in rows if r['ch'] == 30})
    # the house keeps its part at every chance: 5% to 13%, and Stars in the stake count with SELL_RATE as always
    rate = game.js.eval('SELL_RATE'); back = [r['chance'] / 100 * r['v'] / (r['stars'] * rate) for r in rows]
    assert .86 < min(back) and max(back) < .952, (min(back), max(back))

    # the server takes the real chance and nothing else
    r = next(r for r in rows if r['stars'] == 800 and r['ch'] == 75)
    args = {'uids': [], 'stars': 800, 'ch': 75, 'mul': 0, 'target': r['target']}
    if r['chance'] != 75:
        d = await act('upgrade', chance=75, **args)
        assert d['error'] == 'changed' and d['view']['balance'] == 1000000, (d.get('error'), d['view']['balance'], r)
    d = await act('upgrade', chance=r['chance'], **args)
    assert d['view']['balance'] == 999200 and (d.get('log') or d['hist'])[0]['ch'] == r['chance'], d
    print('All checks of the upgrade passed')


asyncio.run(asyncio.wait_for(main(), 60))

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
        const u = calc({ uids: [], stars, ch, mul: 0, lock: null }), all = AIMS.filter(a => a.v > stars).map(a => ({ key: a.key, c: cents(chanceOf(stars, a.v)) })).filter(a => a.c >= MIN_CHANCE);
        out.push({ stars, ch, chance: u.chance, target: u.target, own: (all.find(a => a.key === u.target) || {}).c, best: Math.min(...all.map(a => Math.abs(a.c - ch))), v: aimOf(u.target).v }); } return JSON.stringify(out); })()'''))
    for r in rows:
        assert r['chance'] == r['own'] and abs(abs(r['chance'] - r['ch']) - r['best']) < 1e-6 and r['chance'] <= 80 and r['v'] > r['stars'], r
    print('wanted 75%:', {r['stars']: r['chance'] for r in rows if r['ch'] == 75}, 'wanted 30%:', {r['stars']: r['chance'] for r in rows if r['ch'] == 30})
    # the house keeps 5% at every chance, whether the stake is Stars or NFTs
    back = [r['chance'] / 100 * r['v'] / r['stars'] for r in rows if r['chance'] < 80]
    assert .948 < min(back) and max(back) < .952, (min(back), max(back))
    # 50% pays x1.9 for real, for every stake that has a prize twice as dear, and there are enough prizes to come close to it
    many = json.loads(game.js.eval('''(() => { S = NEW(); S.balance = 1e6; const out = []; for (let stars = 240; stars < 60000; stars = Math.ceil(stars * 1.013)) { const u = calc({ uids: [], stars, ch: 50, mul: 0, lock: null }); out.push([u.chance, aimOf(u.target).v / stars]); }
        const g = newGift('toybear', ['Wizard', 0], 1), e = { uids: [g.uid], stars: 0, ch: 50, mul: 0, lock: null }, u = calc(e); out.push([u.chance, aimOf(u.target).v / u.stake]); return JSON.stringify(out); })()'''))
    times = [x for _, x in many]
    print(f'50%: {len(many)} stakes pay x{min(times):.2f} to x{max(times):.2f}, on average x{sum(times) / len(times):.3f}')
    assert abs(sum(times) / len(times) - 1.9) < .02 and min(times) > 1.78 and max(times) < 2.02 and sum(1.87 <= x <= 1.93 for x in times) / len(times) > .8, sorted(times)[:3] + sorted(times)[-3:]
    # once the market has been read, a model nobody sells is no prize
    left = json.loads(game.js.eval('''(() => { const was = [KS, AIMS.length]; KS = { toybear: { m: { Wizard: 1.2 } } }; setAims(); const n = AIMS.filter(a => a.m).length; const [id, m] = RARE.find(x => traitOf(x[1]) === 'm'); KS = { [id]: { m: { [m]: 1.2 } } }; setAims(); const on = AIMS.filter(a => a.m).length; KS[id].gone = [m]; setAims(); const off = AIMS.filter(a => a.m).length; KS = was[0]; setAims(); return JSON.stringify([was[1], n, AIMS.length, on, off]); })()'''))
    assert left[0] == left[2] > 500 and left[1] <= 1 and left[3:] == [1, 0], left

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

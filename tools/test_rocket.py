"""Checks the rocket with the real rules and a database in memory:

    python tools/test_rocket.py

Nothing is sent anywhere."""
import asyncio, json, os, sys, time
from types import SimpleNamespace

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
from db import Db            # noqa: E402
from game import Game, No    # noqa: E402


async def main():
    game = Game(SimpleNamespace(), 'x' * 16, lambda code: '', db=Db(':memory:'))
    game.support, game.store = SimpleNamespace(on=True, group=0, token='', lang='en'), SimpleNamespace(save=None)
    async def nothing(): return None
    game.prices, game.claim = nothing, lambda user: None
    await game.ready()
    js = lambda code: json.loads(game.js.eval('JSON.stringify(' + code + ')'))
    of = lambda i: game.players[str(i)]['s']
    async def refused(work, why):
        try:
            await work
        except No as e:
            assert str(e) == why, (str(e), why)
            return
        raise AssertionError('not refused: ' + why)

    # the height is a quadratic function of the time
    assert [round(js(f'heightAt({s * 1000})'), 4) for s in (0, 4, 8, 12, 16)] == [1, 2, 5, 10, 17] and abs(js('timeOf(10)') - 12000) < 1e-6
    # whatever a player waits for, 95% comes back on average, and every flight is decided by the number alone
    got = js('''(() => { const N = 400000, goals = [1.01, 1.1, 1.5, 2, 5, 10, 100], sum = goals.map(() => 0); let one = 0;
        for (let i = 0; i < N; i++) { const g = goneAt((i + .5) / N); if (g === 1) one++; goals.forEach((y, k) => { if (g >= y) sum[k] += y; }); } return { back: sum.map(x => x / N), one: one / N }; })()''')
    assert all(abs(x - .95) < .003 for x in got['back']) and .055 < got['one'] < .064, got
    print('the rocket gives back', [round(x, 4) for x in got['back']], 'gone at once', round(got['one'], 4))
    # the end: before, at and after the last height, with and without a goal
    f = lambda y, out, gone=2.5, auto=0: js(f'flightNow({{ at: 0, bet: 100, gone: {gone}, auto: {auto} }}, timeOf({y}) + .5, {str(out).lower()})')
    assert f(2, False) is None and f(2, True) == {'won': True, 'y': 2} and f(2.5, True) == {'won': True, 'y': 2.5} and f(2.52, True) == {'won': False, 'y': 0}
    assert f(9, True, auto=2) == {'won': True, 'y': 2} and f(9, True, auto=3) == {'won': False, 'y': 0} and f(1.9, True, auto=2) == {'won': True, 'y': 1.9}
    assert f(500, False, gone=5000) == {'won': True, 'y': 100}, 'at the largest multiplier the money is taken by itself'

    async def act(i, do, **more):
        rid = f'{time.time_ns()}'
        return await game.play({'id': i, 'first_name': f'P{i}'}, {'do': do, 'rid': rid, 'b': game.build, 'v': game.version, 'init': '', **more})
    async def rig(i, gone, back):
        """The rocket of this player is gone at this height, and it has started that many seconds ago"""
        s = of(i)['rk']
        s['gone'], s['at'] = gone, s['at'] - int(back * 1000)
        s['end'] = js('flightEnd(' + json.dumps(s) + ')')

    await act(1, 'state')
    await game.run('1', '!paid', {'n': 1000})
    before = (await act(1, 'state'))['view']['fair']['hash']
    for bad in ({'bet': 5}, {'bet': 1001}, {'bet': 10.5}, {'bet': '100'}, {'bet': 100, 'auto': 1}, {'bet': 100, 'auto': 1.505}, {'bet': 100, 'auto': 101}):
        await refused(act(1, 'rocket', **bad), 'bad')
    d = await act(1, 'rocket', bet=100)
    text = json.dumps(d)
    assert d['view']['balance'] == 900 and set(d['view']['rk']) == {'bet', 'auto', 'at', 'prizes'} and 'gone' not in text and 'end' not in d['view']['rk'], 'the page must not know the end'
    assert of(1)['rk']['f']['h'] == before and of(1)['rk']['f']['s'] not in text, 'the hash was shown before the flight, the seed comes after it'
    assert (await act(1, 'rocket', bet=100))['error'] == 'flying' and of(1)['balance'] == 900
    await rig(1, 5, 0)
    await refused(act(1, 'land'), 'early')

    # taking the money after 4 seconds: twice the stake, and the seed is open now
    await rig(1, 5, 4.01)
    d = await act(1, 'land')
    h = d['hist'][0]
    assert h['k'] == 'rk' and h['won'] and 2 <= h['y'] <= 2.1 and h['gone'] == 5 and d['view']['rk'] is None and d['view']['balance'] == 900 + int(100 * h['y'] + 1e-6) and h['n'] == int(100 * h['y'] + 1e-6) - 100, h
    assert h['f']['h'] == before and js(f"goneAt({h['f']['x']})") >= 1 and (await act(1, 'land'))['error'] == 'gone'
    # too late
    have = of(1)['balance']
    await act(1, 'rocket', bet=100); await rig(1, 1.5, 4)
    d = await act(1, 'land')
    assert not d['hist'][0]['won'] and d['view']['balance'] == have - 100 and d['hist'][0]['n'] == -100
    # by itself, also when nobody looks: the next action finds it, and it counts once
    have = of(1)['balance']
    await act(1, 'rocket', bet=100, auto=2); await rig(1, 3, 30)
    d = await act(1, 'state')
    assert d['hist'][0]['won'] and d['hist'][0]['y'] == 2 and d['view']['balance'] == have + 100 == (await act(1, 'state'))['view']['balance']
    # the page waits for the end without standing in the way
    have = of(1)['balance']
    await act(1, 'rocket', bet=100); await rig(1, 1.2, 1.5)
    t = time.time()
    d = await act(1, 'flight')
    assert .1 < time.time() - t < 1.5 and not d['hist'][0]['won'] and d['view']['balance'] == have - 100
    await act(1, 'rocket', bet=100); await rig(1, 50, 2)
    wait = asyncio.create_task(act(1, 'flight'))
    await asyncio.sleep(.2)
    assert (await act(1, 'land'))['hist'][0]['won']
    assert (await asyncio.wait_for(wait, 1))['hist'][0]['won'] and not game.flying

    # free Stars stay free, paid ones are spent first
    await act(2, 'state')
    await game.run('2', '!give', {'n': 100}); await game.run('2', '!paid', {'n': 100})
    await act(2, 'rocket', bet=150); assert (of(2)['balance'], of(2)['free'], of(2)['rk']['free']) == (50, 50, 50)
    await rig(2, 90, 4.001); await act(2, 'land')
    won = of(2)['hist'][0]['n'] + 150
    assert of(2)['balance'] == 50 + won and of(2)['free'] == 50 + -(-won * 50 // 150), of(2)
    await act(2, 'state')
    assert of(2)['stats']['rides'] == 1

    # the winnings are an NFT and Stars on top, exactly what the page was shown
    await act(3, 'state'); await game.run('3', '!paid', {'n': 100000})
    have = of(3)['balance']
    d = await act(3, 'rocket', bet=1000)
    shown = d['view']['rk']['prizes']
    assert len(shown) == 20 and all(p['v'] <= int(1000 * js(f'digits(heightAt({i * 2000}))') + 1e-6) for i, p in enumerate(shown)) and [p['v'] for p in shown] == sorted(p['v'] for p in shown), shown
    assert shown == json.loads(json.dumps(of(3)['rk']['prizes'])) and 'gone' not in json.dumps(d)
    await rig(3, 90, 7.3)                                  # x4.33, the fourth NFT is on the screen
    game.js.eval("GIFTS['toybear'].market *= 3; refresh(); 1")      # prices move in the middle, that changes nothing
    d = await act(3, 'land'); h, g = d['hist'][0], d['view']['gifts'][0]
    all_ = int(1000 * h['y'] + 1e-6)
    assert h['id'] == g['id'] == shown[3]['id'] and g['lk'] == shown[3]['lk'] and h['v'] == shown[3]['v'] and d['view']['balance'] == have - 1000 + all_ - h['v'] and 'f' not in g, (h, shown[3])
    # not enough for any NFT: Stars only. By itself at a goal: the NFT of that moment
    await act(3, 'rocket', bet=10); await rig(3, 90, 4.1); d = await act(3, 'land')
    assert 'id' not in d['hist'][0] and d['hist'][0]['n'] == int(10 * d['hist'][0]['y'] + 1e-6) - 10
    d = await act(3, 'rocket', bet=1000, auto=2); last = d['view']['rk']['prizes'][-1]; assert len(d['view']['rk']['prizes']) == 3
    await rig(3, 50, 20); d = await act(3, 'state')
    assert d['hist'][0]['id'] == last['id'] and d['hist'][0]['y'] == 2 and d['hist'][0]['n'] == 2000 - last['v'] - 1000
    # free Stars in the stake lock the NFT
    await act(4, 'state'); await game.run('4', '!give', {'n': 500}); await game.run('4', '!paid', {'n': 500})
    await act(4, 'rocket', bet=600); await rig(4, 90, 6.1); d = await act(4, 'land')
    assert d['view']['gifts'][0]['f'] == 1
    await refused(game.run('4', 'out', {'uids': [d['view']['gifts'][0]['uid']]}), 'free')

    # the cow: a geometric progression, and 95% comes back wherever a player stops
    got = js('''(() => { const N = 400000, out = []; for (const q of COW.ratios) { const top = lastStep(q), n = Array(top + 1).fill(0);
        for (let i = 0; i < N; i++) { const far = safeSteps(q, (i + .5) / N); for (let k = 1; k <= far; k++) n[k]++; }
        out.push({ q, top, raw: n.map((x, k) => x / N * q ** k).slice(1), paid: n.map((x, k) => x / N * term(q, k)).slice(1), y: n.map((_, k) => term(q, k)) }); } return out; })()''')
    for w in got:
        assert all(abs(x - .95) < .004 for x in w['raw']) and all(.94 < x <= .954 for x in w['paid']), w
        print('the cow, q =', w['q'], 'steps up to', w['top'], w['y'][:6], '… gives back', round(min(w['paid']), 4), 'to', round(max(w['paid']), 4))
    async def far(i, n): of(i)['cow']['far'] = n
    async def start(i, bet, q, n):
        # the first step is a part of the start, so the test plays until it comes off
        while True:
            d = await act(i, 'cow', bet=bet, q=q)
            if d['view']['cow']:
                of(i)['cow']['far'] = n
                return d
    await act(5, 'state'); await game.run('5', '!paid', {'n': 1000000})
    for bad in ({'bet': 5, 'q': 1.5}, {'bet': 100, 'q': 1.4}, {'bet': 100}, {'bet': 100, 'q': '2'}):
        await refused(act(5, 'cow', **bad), 'bad')
    assert (await act(5, 'step', n=0))['error'] == 'gone' == (await act(5, 'take', n=0))['error']
    d = await start(5, 500, 1.5, 4)
    assert set(d['view']['cow']) == {'bet', 'q', 'n', 'at', 'prizes'} and d['view']['cow']['n'] == 1 and 'far' not in json.dumps(d['view']['cow']) and (await act(5, 'cow', bet=100, q=2))['error'] == 'flying'
    assert not [h for h in d['hist'] if h['k'] == 'cow' and h['r'] == d['view']['cow']['at']], 'nothing about this walk before its end'
    have, shown = d['view']['balance'], d['view']['cow']['prizes']
    assert (await act(5, 'step', n=1))['view']['cow']['n'] == 2 and (await act(5, 'step', n=1))['error'] == 'gone' and of(5)['cow']['n'] == 2, 'one step once'
    await act(5, 'step', n=2)
    d = await act(5, 'take', n=3); h = d['hist'][0]
    assert h['won'] and h['y'] == 3.37 and h['s'] == 3 and h['far'] == 4 and h['id'] == shown[3]['id'] and d['view']['gifts'][0]['lk'] == shown[3]['lk'] and d['view']['balance'] == have + 1685 - h['v'] and d['view']['cow'] is None, h
    d = await start(5, 100, 2, 2); have = d['view']['balance']; await act(5, 'step', n=1); d = await act(5, 'step', n=2)
    assert not d['hist'][0]['won'] and d['hist'][0]['s'] == 2 and d['view']['balance'] == have and d['hist'][0]['n'] == -100
    d = await start(5, 100, 2, 6)
    for n in range(1, 6):
        d = await act(5, 'step', n=n)
    assert d['hist'][0]['won'] and d['hist'][0]['y'] == 64 and d['view']['cow'] is None, 'after the last step the money is taken by itself'
    await start(5, 100, 1.25, 9); await act(5, 'step', n=1); kept = dict(of(5)['cow']); game.drop(); await game.ready(); assert of(5)['cow'] == kept, 'the walk is in the database'; await act(5, 'take', n=2)
    await act(6, 'state'); await game.run('6', '!give', {'n': 100000}); await start(6, 600, 1.5, 9); d = await act(6, 'take', n=1)
    assert d['view']['gifts'][0]['f'] == 1 and d['view']['free'] == d['view']['balance'], 'free Stars stay free'

    # NFTs as the stake
    def give(i, *gs):
        # items of the player as the shop would give them; the state is saved with the next action
        s = of(i); out = []
        for gid, f in gs:
            g = {'uid': s['uid'], 'id': gid, 'lk': js(f"onSale('{gid}')"), **({'f': 1} if f else {})}; s['uid'] += 1; s['gifts'].insert(0, g); out.append(g)
        return out
    def worth(*gs): return js('[' + ','.join(f'worthOf({json.dumps(g)})' for g in gs) + '].reduce((a, b) => a + b, 0)')
    def uids(*gs): return [g['uid'] for g in gs]
    await act(7, 'state'); await act(8, 'state'); await game.run('7', '!paid', {'n': 5000})
    a, b, c = give(7, ('toybear', 0), ('ufcstrike', 0), ('crystalball', 0)); v = worth(a, b); assert v > 1000
    assert (await act(7, 'rocket', bet=v + 1, uids=uids(a, b)))['error'] == 'changed' and len(of(7)['gifts']) == 3, 'an old price stakes nothing'
    for bad in ({'uids': [a['uid'], a['uid']]}, {'uids': 'x'}, {'uids': [1.5]}, {'uids': {'a': 1}}):
        await refused(act(7, 'rocket', bet=v, **bad), 'bad')
    assert (await act(7, 'rocket', bet=v, uids=[999999]))['error'] == 'gone' and (await act(8, 'rocket', bet=worth(c), uids=uids(c)))['error'] == 'gone', 'only own NFTs'
    d = await act(7, 'rocket', bet=v, uids=uids(a, b)); have = d['view']['balance']
    assert have == 5000 and [g['uid'] for g in d['view']['gifts']] == uids(c) and d['view']['rk']['gift'] == {'q': 2, 'id': a['id'], 'lk': a['lk']} and 'gone' not in json.dumps(d['view']['rk'])
    assert (await act(7, 'cow', bet=v, q=2, uids=uids(a, b)))['error'] == 'gone' and (await act(7, 'sell', uids=uids(a)))['error'] == 'gone', 'a staked NFT is not there any more'
    await rig(7, 90, 4.1); d = await act(7, 'land'); h = d['hist'][0]; all_ = int(v * h['y'] + 1e-6)
    assert h['won'] and h['b'] == v and h['nq'] == 2 and h['from'] == a['id'] and h['n'] == all_ - h['v'] and d['view']['balance'] == have + h['n'] and d['view']['gifts'][0]['id'] == h['id'] and 'f' not in d['view']['gifts'][0], h
    # lost: the NFT is gone, the balance stays
    have = d['view']['balance']; v = worth(c); await act(7, 'rocket', bet=v, uids=uids(c)); await rig(7, 1.2, 9); d = await act(7, 'state'); h = d['hist'][0]
    assert not h['won'] and h['n'] == 0 and h['b'] == v and d['view']['balance'] == have and c['uid'] not in [g['uid'] for g in d['view']['gifts']], h
    # the cow
    while True:
        a, = give(7, ('ufcstrike', 0)); v = worth(a); have = of(7)['balance']; d = await act(7, 'cow', bet=v, q=1.5, uids=uids(a))
        if d['view']['cow']:
            break
        assert d['view']['balance'] == have and d['hist'][0]['n'] == 0 and a['uid'] not in [g['uid'] for g in d['view']['gifts']]
    d = await act(7, 'take', n=1); h = d['hist'][0]
    assert h['nq'] == 1 and h['q'] == 1.5 and h['flk'] == a['lk'] and d['view']['balance'] == have + int(v * 1.5 + 1e-6) - h.get('v', 0) and h['b'] == v
    # an NFT that can't be withdrawn: neither can the prize nor the Stars on top
    a, = give(8, ('ufcstrike', 1)); v = worth(a); await act(8, 'rocket', bet=v, uids=uids(a)); await rig(8, 90, 4.1); d = await act(8, 'land')
    assert d['view']['gifts'][0]['f'] == 1 and d['view']['free'] == d['view']['balance'] == d['hist'][0]['n']
    # one game never pays more than maxWin, and too dear NFTs are refused
    top = js('ROCKET.maxWin'); assert top == 100000 and js('MAX_GIFTS') == 50000
    assert js('goalOf({ auto: 0, bet: 1000 })') == 100 and js('goalOf({ auto: 0, bet: 25000 })') == 4 and js('lastStep(1.5, 1000)') == js('lastStep(1.5)') and js('lastStep(2, 50000)') == 1 and js('lastStep(2, 20000)') == 2
    a, = give(8, ('plushpepe', 0)); v = worth(a); assert v > 50000
    await refused(act(8, 'rocket', bet=v, uids=uids(a)), 'bad'); assert a['uid'] in [g['uid'] for g in of(8)['gifts']]

    # a restart in the middle of a flight
    await act(1, 'rocket', bet=100); kept = dict(of(1)['rk'])
    game.drop(); await game.ready()
    assert of(1)['rk'] == kept, 'the flight is in the database'
    # the ledger agrees with the balance
    await rig(1, 1, 5); await act(1, 'state')
    for i in range(1, 9):
        assert game.db.ask('SELECT SUM(amount) FROM ledger WHERE player_id = ?', str(i)).fetchone()[0] == of(i)['balance']
    # the cases are switched off
    assert (await act(1, 'open', id='x_pocket', n=1))['error'] == 'gone'
    print('All rocket checks passed')
    sys.stdout.flush()
    os._exit(0)


try:
    asyncio.run(asyncio.wait_for(main(), 60))
except BaseException:
    import traceback
    traceback.print_exc()
    sys.stderr.flush()
    os._exit(1)

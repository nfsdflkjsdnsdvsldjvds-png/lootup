"""Free Stars from /give must never become an NFT that can be withdrawn:

    python tools/test_free.py

Plays on an empty database in memory with the real rules. Nothing is sent anywhere."""
import asyncio, json, os, random, sqlite3, sys, tempfile
from types import SimpleNamespace

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
import constants            # noqa: E402
constants.SHARED['settings'] = constants.SHARED['settings'].replace('"on": false', '"on": true', 1)      # the cases are switched off in the game, here they are checked all the same
from db import Db            # noqa: E402
from game import Game, No    # noqa: E402



def ask(game, state, code):
    """What the page would count with this player"""
    return json.loads(game.js.eval('(() => { S = Object.assign(NEW(), ' + json.dumps(state) + '); return JSON.stringify(' + code + '); })()'))


async def main():
    game = Game(SimpleNamespace(), 'x' * 16, lambda code: '', db=Db(':memory:'))
    game.support, game.store = SimpleNamespace(on=True, group=0, token='', lang='en'), SimpleNamespace(save=None)
    await game.ready()
    for i in range(1, 9):
        game.meet({'id': i, 'first_name': f'P{i}'})
        await game.run(str(i), 'state', {})
    of = lambda i: game.players[str(i)]['s']
    do = lambda i, act, **a: game.run(str(i), act, a)

    async def refused(i, uids, why='free'):
        try:
            await do(i, 'out', uids=uids)
        except No as e:
            assert str(e) == why, e
            return
        raise AssertionError(f'withdrawn: {uids}')

    # bought with free Stars: locked. Sold: free Stars again, so buying once more doesn't help
    await do(1, '!give', n=1000000)
    a = (await do(1, 'buy', id='toybear'))['res']['uid']
    await refused(1, [a])
    await do(1, 'sell', uids=[a])
    assert of(1)['free'] == of(1)['balance'], 'selling has washed free Stars'
    a = (await do(1, 'buy', id='toybear'))['res']['uid']
    await refused(1, [a])

    # bought with paid Stars: can be withdrawn, also when free Stars lies next to it, but not together with a locked NFT
    await do(2, '!give', n=1000000)
    await do(2, '!paid', n=100000)
    a, free = (await do(2, 'buy', id='toybear'))['res']['uid'], of(2)['free']
    assert free == 1000000, 'the paid part must be spent first'
    while of(2)['balance'] - of(2)['free'] > 0:
        b = (await do(2, 'buy', id='toybear'))['res']['uid']
    await refused(2, [b])
    await refused(2, [a, b])
    await do(2, 'out', uids=[a])
    assert of(2)['free'] < 1000000

    # taking it back: the free part goes first and never more than there is
    await do(3, '!paid', n=1000)
    await do(3, '!give', n=500)
    await do(3, '!give', n=-450)
    assert (of(3)['balance'], of(3)['free']) == (1050, 50)
    await do(3, '!give', n=-9999)
    assert (of(3)['balance'], of(3)['free']) == (0, 0)

    # an upgrade that wins: free in the stake, as Stars or as an NFT, locks the prize
    async def win(i, uids, stars):
        for _ in range(200):
            e = ask(game, of(i), f'(e => {{ const u = calc(e); return {{ stars: e.stars, target: u.target, chance: u.chance }}; }})({{ uids: {json.dumps(uids)}, stars: {stars}, ch: 75, mul: 0, lock: null }})')
            got = (await do(i, 'upgrade', uids=uids, stars=e['stars'], ch=75, mul=0, lock=None, target=e['target'], chance=e['chance']))['res']
            if got['won']:
                return next(g for g in of(i)['gifts'] if g['uid'] == got['uid'])
            if uids:                                      # lost: the same kind of stake once more
                uids = [(await do(i, 'buy', id='toybear'))['res']['uid']]
        raise AssertionError('200 upgrades lost')
    await do(7, '!give', n=50000000)
    assert (await win(7, [], 3000)).get('f') and (await win(7, [(await do(7, 'buy', id='toybear'))['res']['uid']], 0)).get('f')
    await do(8, '!paid', n=50000000)
    assert not (await win(8, [], 3000)).get('f') and not (await win(8, [(await do(8, 'buy', id='toybear'))['res']['uid']], 0)).get('f')
    # a locked NFT with paid Stars on top stays locked
    await do(7, '!give', n=-50000000)
    await do(7, '!paid', n=50000000)
    old = next(g['uid'] for g in of(7)['gifts'] if g.get('f'))
    e = ask(game, of(7), f'(e => {{ const u = calc(e); return {{ stars: e.stars, target: u.target, chance: u.chance }}; }})({{ uids: [{old}], stars: 100, ch: 75, mul: 0, lock: null }})')
    got = (await do(7, 'upgrade', uids=[old], stars=e['stars'], ch=75, mul=0, lock=None, target=e['target'], chance=e['chance']))['res']
    assert not got['won'] or next(g for g in of(7)['gifts'] if g['uid'] == got['uid']).get('f')

    # the author's share of a case opened with free Stars are free too, so a second account doesn't help
    ids = ask(game, of(8), "(l => { for (let i = 0; i + MINE[0] <= l.length; i++) { const x = l.slice(i, i + MINE[0]); if (mineOdds(x)) return x; } })(IDS.filter(x => !GIFTS[x].none))")
    await do(8, 'make', name='Trick', box='royal', ids=ids)
    code = ask(game, of(8), 'codeOf(S.mine[0])')
    await do(1, '!give', n=100000000)
    was = of(8)['balance'], of(8)['free']
    await do(1, 'open', code=code, n=5)
    got = of(8)['balance'] - was[0]
    assert got > 0 and of(8)['free'] - was[1] == got, ('the author got paid Stars for free Stars', got)
    await do(3, '!paid', n=100000000)
    was = of(8)['balance'], of(8)['free']
    await do(3, 'open', code=code, n=5)
    assert of(8)['balance'] > was[0] and of(8)['free'] == was[1]

    # random play: only free Stars, so nothing may ever be withdrawable. And only paid: nothing may ever be locked
    rnd = random.Random(7)
    cases = ask(game, {}, 'CASES.filter(c => c.price && !c.off && c.price < 5000).map(c => c.id)')
    assert cases
    for who, act in ((4, '!give'), (5, '!paid')):
        await do(who, act, n=300000)
        for _ in range(150):
            s, k = of(who), rnd.random()
            try:
                if k < .6:
                    await do(who, 'open', id=rnd.choice(cases), n=rnd.randint(1, 10))
                elif k < .8:
                    await do(who, 'buy', id='toybear')
                elif s['gifts']:
                    await do(who, 'sell', uids=[g['uid'] for g in rnd.sample(s['gifts'], min(3, len(s['gifts'])))])
            except No as e:
                assert str(e) in ('stars', 'gone', 'later', 'top up first'), e
            s = of(who)
            assert s['free'] == (s['balance'] if who == 4 else 0), (who, s['free'], s['balance'])
            assert all(bool(g.get('f')) == (who == 4) for g in s['gifts'])
    # both kinds together: the free part never gets smaller by selling and never exceeds the balance (the rules check this too)
    await do(6, '!give', n=100000)
    await do(6, '!paid', n=100000)
    for _ in range(100):
        s = of(6)
        try:
            await do(6, 'open', id=rnd.choice(cases), n=rnd.randint(1, 10))
        except No as e:
            assert str(e) in ('stars', 'gone', 'later', 'top up first'), e
        if len(of(6)['gifts']) > 5:
            marked, was = [g['uid'] for g in of(6)['gifts'] if g.get('f')], of(6)['free']
            if marked:
                n = (await do(6, 'sell', uids=marked))['res']['n']
                assert of(6)['free'] == was + n
        assert 0 <= of(6)['free'] <= of(6)['balance']

    await game.flush()
    # the mark is in the database, so it is still there after a restart
    rows = game.db.ask("SELECT state FROM gifts WHERE player_id = '1'").fetchall()
    assert of(1)['gifts'] and all(g.get('f') for g in of(1)['gifts']) and rows, rows
    again = Game(SimpleNamespace(), 'x' * 16, lambda code: '', db=game.db)
    again.support, again.store = game.support, game.store
    await again.ready()
    assert again.players['1']['s']['gifts'] == of(1)['gifts'] and again.players['1']['s']['free'] == of(1)['free'], 'the mark got lost in a restart'

    # a database that is older than the mark gets the column, and its gifts stay as they were
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, 'old.db')
        Db(path).close()
        old = sqlite3.connect(path)
        old.execute('ALTER TABLE gifts DROP COLUMN free')
        old.execute("INSERT INTO players (id, name, created_at, seen_at, rest) VALUES ('1', 'P', 1, 1, '{}')")
        old.execute("INSERT INTO gifts (player_id, uid, gift_id, model, backdrop, state, created_at, changed_at) VALUES ('1', 1, 'toybear', 'Wizard', 0, 'owned', 1, 1)")
        old.commit()
        old.close()
        new = Db(path)
        assert new.has('free') and new.players()['1']['s']['gifts'] == [{'uid': 1, 'id': 'toybear', 'lk': ['Wizard', 0]}]
        new.close()

    # /luck is gone: nobody can raise chances, and an account that still had it on when it went plays at the usual ones
    for i in (21, 22):
        game.meet({'id': i, 'first_name': f'P{i}', 'username': f'p{i}'})
        await do(i, '!give', n=10 ** 6)

    async def level(user):
        return 'admin'
    game.level, was = level, game.level
    assert await game.command({'id': 99, 'username': 'boss'}, '/luck @p21 50', 'ru') == await game.command({'id': 99, 'username': 'boss'}, '/nosuchcommand', 'ru')
    game.level = was
    assert 'luck' not in of(21)
    try:
        await do(21, '!luck', n=50)
        raise AssertionError('the chances can still be raised')
    except No as e:
        assert str(e) == 'bad', e
    of(21)['luck'] = 50
    up = "(() => { const e = upEntry(0); e.uids = []; e.stars = 5000; e.ch = 50; const u = calc(e); return { t: u.target, c: u.chance }; })()"
    assert ask(game, of(21), up) == ask(game, of(22), up)
    await do(21, 'rocket', bet=100, auto=1.5)
    f = of(21)['rk']
    assert 'l' not in f and f['gone'] == ask(game, {}, f"goneAt({f['f']['x']!r})"), f
    assert 'luck' not in of(21), 'the old mode stays in the data'
    of(21)['rk'] = None
    for _ in range(12):
        await do(21, 'cow', bet=100, q=1.5)
        c = of(21)['cow']
        if c:
            assert 'l' not in c and c['far'] == ask(game, {}, f"safeSteps(1.5, {c['f']['x']!r}, 100)"), c
            await do(21, 'take', n=1)

    info = (await do(1, '!about'))['res']
    assert info['free'] == of(1)['free'] and info['marked'] == len(of(1)['gifts'])
    await game.close()
    print('All checks of free Stars passed')


if __name__ == '__main__':
    asyncio.run(asyncio.wait_for(main(), 50))

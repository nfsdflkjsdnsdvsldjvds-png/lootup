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

    # /luck: the chances of one player are higher, only for free Stars, and the page shows the chance the server plays with
    for i in (21, 22, 23):
        game.meet({'id': i, 'first_name': f'P{i}', 'username': f'p{i}'})
    boss, say = {'id': 99, 'username': 'boss'}, lambda text: game.command(boss, text, 'ru')

    async def level(user):
        return 'admin' if user['id'] == 99 else ''
    game.level, was = level, game.level
    assert await game.command({'id': 21, 'username': 'p21'}, '/luck @p21 50', 'ru') is None, 'a player can not do it'
    for i in (21, 22):
        await do(i, '!give', n=10 ** 9)
    await do(23, '!paid', n=10 ** 9)
    for bad in ('/luck @p21', '/luck @p21 201', '/luck @p21 -5', '/luck @p21 1.5'):
        assert 'от 0 до 200' in await say(bad), bad
    assert '20%' in await say('/luck @p21 20') and of(21)['luck'] == 20 and 'выше на 20%' in await say('/player @p21')
    await say('/luck @p23 20')
    up = "(() => { const e = upEntry(0); e.uids = []; e.stars = 5000; e.ch = 50; const u = calc(e); return { t: u.target, c: u.chance, s: e.stars }; })()"
    lucky, usual, paid = (ask(game, of(i), up) for i in (21, 22, 23))
    assert lucky['t'] == usual['t'] == paid['t'] and usual['c'] == paid['c'] and abs(lucky['c'] - usual['c'] * 1.2) < .011, (lucky, usual, paid)
    N, wins, high = 700, {}, {}
    for i, u in ((21, lucky), (22, usual)):
        wins[i] = high[i] = 0
        for _ in range(N):
            r = (await do(i, 'upgrade', uids=[], stars=u['s'], ch=50, mul=0, lock=None, target=u['t'], chance=u['c']))['res']
            assert r['won'] == (r['roll'] < u['c'])
            wins[i] += r['won']
    assert abs(wins[21] / N * 100 - lucky['c']) < 7 and abs(wins[22] / N * 100 - usual['c']) < 7, wins
    assert all(g['f'] for g in of(21)['gifts']) and of(21)['free'] == of(21)['balance'], 'everything won stays free'
    await refused(21, [of(21)['gifts'][0]['uid']])
    try:                                                # a page that does not know about the mode yet shows another chance: nothing is played
        await do(21, 'upgrade', uids=[], stars=usual['s'], ch=50, mul=0, lock=None, target=usual['t'], chance=usual['c'])
        raise AssertionError('played with a chance the player has not seen')
    except No as e:
        assert str(e) == 'changed', e
    for i, k in ((21, 1.2), (22, 1), (23, 1)):
        for _ in range(12):
            await do(i, 'cow', bet=100, q=1.5)
            if of(i)['cow']:
                c = of(i)['cow']
                assert c.get('l', 0) == (20 if k > 1 else 0) and c['far'] == ask(game, {}, f"safeSteps(1.5, {c['f']['x']!r}, 100, {k})"), c
                await do(i, 'take', n=1)
            await do(i, 'rocket', bet=100, auto=1.5)
            f = of(i)['rk']
            assert f.get('l', 0) == (20 if k > 1 else 0) and f['gone'] == ask(game, {}, f"goneAt({f['f']['x']!r}, {k})"), f
            game.players[str(i)]['s']['rk'] = None
    third = Game(SimpleNamespace(), 'x' * 16, lambda code: '', db=game.db)
    third.support, third.store = game.support, game.store
    await third.ready()
    assert third.players['21']['s']['luck'] == 20, 'the mode got lost in a restart'
    assert 'обычные' in await say('/luck @p21 0') and ask(game, of(21), up)['c'] == usual['c']
    # without a name: for the admin who writes, on and off
    luck = lambda i: of(i).get('luck', 0)
    assert '99' not in game.players and await say('/luck') == await say('/luck on') == await say('/luck @nobody1 20'), 'the admin has not opened the game'
    game.meet({'id': 99, 'first_name': 'Boss', 'username': 'boss'})
    others = {i: luck(i) for i in (21, 22, 23)}
    for text, want in (('/luck', 20), ('/luck', 0), ('/luck on', 20), ('/luck on', 20), ('/luck OFF', 0), ('/luck 50', 50), ('/luck', 0), ('/luck @boss 20', 20), ('/luck off', 0)):
        said = await say(text)
        assert luck(99) == want and ('включён' if want else 'обычные') in said, (text, luck(99), said)
    assert 'от 0 до 200' in await say('/luck 201') and luck(99) == 0
    assert {i: luck(i) for i in others} == others, 'someone else got it too'
    await game.command(boss, '/luck on', 'ru', here='22')      # in a player's topic it is for that player
    assert luck(22) == 20 and luck(99) == 0
    assert 'от 0 до 200' in await game.command(boss, '/luck', 'ru', here='22') and luck(22) == 20
    await game.command(boss, '/luck off', 'ru', here='22')
    assert luck(22) == 0
    game.level = was

    info = (await do(1, '!about'))['res']
    assert info['free'] == of(1)['free'] and info['marked'] == len(of(1)['gifts'])
    await game.close()
    print('All checks of free Stars passed')


if __name__ == '__main__':
    asyncio.run(asyncio.wait_for(main(), 50))

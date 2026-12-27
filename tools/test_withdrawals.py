"""Checks that a player can take a withdrawal back, with the real rules and a real database (in memory). Telegram is played by this file.

    pip install -r server/requirements.txt && python tools/test_withdrawals.py
"""
import asyncio, os, sys
from types import SimpleNamespace as N

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
from db import Db
from game import Game

ANN, BOB = {'id': 111, 'first_name': 'Ann', 'username': 'ann', 'language_code': 'en'}, {'id': 222, 'first_name': 'Bob', 'language_code': 'en'}
heard = []


class Support:
    on, group, lang, token = True, 0, 'en', ''

    async def withdrawal(self, user, number, text, buttons, told):
        heard.append(('new', user['id'], number))
        return True

    async def unwithdrawn(self, user, number):
        heard.append(('back', user['id'], number))
        if number == 2:
            raise RuntimeError('Telegram is down')


async def main():
    game = Game(N(), 'x' * 16, lambda c: '', db=Db(':memory:'))
    game.support, game.store = Support(), N(save=None)

    async def nothing(*_):
        return True
    game.save = game.prices = nothing
    await game.ready()
    game.support.group = 1
    n = 0

    async def play(user, act, **more):
        nonlocal n
        n += 1
        return await game.play(user, {'do': act, 'rid': f'r{n}', 'b': game.build, 'v': game.version, 'init': '', **more})
    me = lambda: game.players['111']['s']
    rows = lambda: sorted(game.db.ask("SELECT uid, state FROM gifts WHERE player_id = '111'").fetchall())
    await play(ANN, 'state'), await play(BOB, 'state')
    await game.run('111', '!give', {'n': 1000000})
    for _ in range(2):
        assert 'error' not in await play(ANN, 'buy', id='plushpepe'), 'needs an NFT for the check'
    uids, balance = sorted(g['uid'] for g in me()['gifts']), me()['balance']
    assert len(uids) == 2

    # asked and taken back: the same NFTs are there again, nothing else changes
    await play(ANN, 'out', uids=uids)
    id_ = me()['outs'][0]['id']
    assert not me()['gifts'] and {s for _, s in rows()} == {'waiting'}
    d = await play(BOB, 'unout', id=id_)
    assert d.get('error') == 'gone' and not me()['gifts'], 'somebody else can’t take it back'
    d = await play(ANN, 'unout', id=id_)
    assert 'error' not in d and sorted(g['uid'] for g in d['view']['gifts']) == uids and me()['balance'] == balance
    assert {s for _, s in rows()} == {'owned'} and heard == [('new', 111, 1), ('back', 111, 1)], heard
    assert {h['st'] for h in me()['hist'] if h['k'] == 'out'} == {'no'}

    # twice gives nothing twice, and the admin's old buttons do nothing any more
    assert (await play(ANN, 'unout', id=id_))['error'] == 'gone' and len(me()['gifts']) == 2
    assert await game.settle('111', id_, True) == 0 and await game.settle('111', id_, False) == 0 and len(me()['gifts']) == 2

    # the NFT can be sold again. The admins' chat being down doesn't stop anything
    await play(ANN, 'out', uids=[uids[0]])
    assert 'error' not in await play(ANN, 'unout', id=me()['outs'][0]['id']) and heard[-1] == ('back', 111, 2)
    assert 'error' not in await play(ANN, 'sell', uids=[uids[0]]) and me()['balance'] > balance and [g['uid'] for g in me()['gifts']] == [uids[1]]

    # the admin was faster: it stays decided
    await play(ANN, 'out', uids=[uids[1]])
    id_ = me()['outs'][0]['id']
    assert await game.settle('111', id_, True)
    assert (await play(ANN, 'unout', id=id_))['error'] == 'gone' and not me()['gifts']

    # both at the same moment: exactly one of them counts
    await game.run('111', '!give', {'n': 5000000})
    assert 'error' not in await play(ANN, 'buy', id='plushpepe')
    await play(ANN, 'out', uids=[me()['gifts'][0]['uid']])
    id_ = me()['outs'][0]['id']
    player, admin = await asyncio.gather(play(ANN, 'unout', id=id_), game.settle('111', id_, True))
    assert ('error' in player) == bool(admin) and len(me()['gifts']) == (0 if admin else 1)
    for bad in (None, 'x', -1, 1.5, [], 999):
        try:
            d = await play(ANN, 'unout', id=bad)
            assert d.get('error') in ('gone', 'bad'), (bad, d)
        except Exception as e:
            assert str(e) in ('gone', 'bad'), (bad, repr(e))
    await game.close()
    print('All withdrawal checks passed')

asyncio.run(asyncio.wait_for(main(), 50))

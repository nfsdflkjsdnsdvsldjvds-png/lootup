"""Checks withdrawals: a player takes one back, an admin sends it in two steps, with the real rules and a real database (in memory). Telegram is played by this file.

    pip install -r server/requirements.txt && python tools/test_withdrawals.py
"""
import asyncio, os, sys
from types import SimpleNamespace as N

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
import constants            # noqa: E402
constants.SHARED['settings'] = constants.SHARED['settings'].replace('"on": false', '"on": true', 1)      # the cases are switched off in the game, here they are checked all the same
from db import Db
from game import Game
import support as bot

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
    await game.run('111', '!paid', {'n': 1000000})      # paid: what free Stars buys can't be withdrawn (test_free.py)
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
    await game.run('111', '!paid', {'n': 5000000})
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
    # the bot's real buttons. Whoever cancels after the start of sending gets nothing
    real, calls, broken = bot.Support(N(), lambda c: '', 's', 'LootUpGame', game, token='x', address='https://x'), [], set()
    real.state, real.id, real.group, real.outs, real.lang = 'on', 1, -100, 5, 'en'
    real.started.set()

    async def api(method, **d):
        if method in broken:
            raise bot.Refused('no')
        calls.append((method, d))
        return {'message_id': 9}
    real.api = api

    async def level(user):
        return 'admin' if user['id'] in (7, 8) else ''
    game.level = level

    def last(method):
        return next(d for m, d in reversed(calls) if m == method)

    async def tap(button, text, admin=7, name='boss'):
        await real.tap({'id': '1', 'from': {'id': admin, 'username': name, 'language_code': 'en'}, 'data': button, 'message': {'message_id': 9, 'from': {'id': 1}, 'message_thread_id': 5, 'chat': {'id': -100}, 'text': text}})

    async def ask():
        await game.run('111', '!paid', {'n': 5000000})
        assert 'error' not in await play(ANN, 'buy', id='plushpepe')
        uid = me()['gifts'][0]['uid']
        assert 'error' not in await play(ANN, 'out', uids=[uid])
        d = last('sendMessage') if last('sendMessage')['chat_id'] == -100 else next(d for m, d in reversed(calls) if m == 'sendMessage' and d['chat_id'] == -100)
        return uid, me()['outs'][0]['id'], d['text'], [b['callback_data'] for b in d['reply_markup']['inline_keyboard'][0]]
    buttons = lambda: [b['callback_data'][:2] for row in last('editMessageText')['reply_markup']['inline_keyboard'] for b in row]
    owns = lambda uid: uid in [g['uid'] for g in me()['gifts']]

    uid, id_, text, (start, back) = await ask()
    assert '@ann' not in text and 'Ann' not in text and '#u111 ' in text, 'before the start nobody sees whom to send to'
    real.count.clear()
    await tap(start, text, admin=9, name='stranger')
    assert not me()['outs'][0].get('on'), 'only admins'
    await tap(start, text)
    text2 = last('editMessageText')['text']
    assert '@ann' in text2 and '@boss' in text2 and buttons() == ['ws', 'wf'] and 'approved' in last('sendMessage')['text'], text2
    d = await play(ANN, 'unout', id=id_)
    assert d['error'] == 'sending' and d['view']['outs'][0]['on'] and not owns(uid), 'the cheat: cancel after the NFT was sent'
    players = game.db.players()
    assert next(o for o in players['111']['s']['outs'] if o['id'] == id_)['on'], 'the lock is in the database'
    await tap(back, text)
    assert not owns(uid) and me()['outs'][0]['st'] == 'wait', 'the button of the first step does nothing after the start'
    await tap(start, text, admin=8, name='second')
    assert last('answerCallbackQuery')['text'] == bot.ADMIN['en']['wtaken'] and buttons() == ['ws', 'wf'], 'a second admin is warned'
    await tap(f'ws:111:{id_}', text2)
    assert me()['outs'][0]['st'] == 'ok' and not owns(uid) and buttons() == [] and 'has been sent' in last('sendMessage')['text']
    await tap(f'wf:111:{id_}', text2)
    assert not owns(uid) and last('answerCallbackQuery')['text'] == bot.ADMIN['en']['wold'], 'what is sent stays sent'
    assert (await play(ANN, 'unout', id=id_))['error'] == 'gone'

    uid, id_, text, (start, back) = await ask()                  # it could not be sent
    real.count.clear()
    await tap(f'ws:111:{id_}', text), await tap(f'wf:111:{id_}', text)
    assert me()['outs'][0]['st'] == 'wait' and not owns(uid), 'the second step needs the first'
    broken.add('editMessageText')                                # the message did not change: pressing again helps
    await tap(start, text)
    broken.clear()
    await tap(start, text)
    assert buttons() == ['ws', 'wf']
    await tap(f'wf:111:{id_}', last('editMessageText')['text'])
    assert owns(uid) and 'back in your items' in last('sendMessage')['text']

    uid, id_, text, (start, back) = await ask()                  # given back at once
    real.count.clear()
    await tap(back, text)
    assert owns(uid) and buttons() == []

    uid, id_, text, (start, back) = await ask()                  # cancelled and started at the same moment: exactly one counts
    real.count.clear()
    d, _ = await asyncio.gather(play(ANN, 'unout', id=id_), tap(start, text))
    o = me()['outs'][0]
    assert (o['st'] == 'no' and owns(uid) and 'error' not in d) or (o['st'] == 'wait' and o['on'] and not owns(uid) and d['error'] == 'sending'), (o, d)
    for lang in ('en', 'ru'):
        assert all(k in bot.ADMIN[lang] for k in ('wstart', 'wtaken', 'wyes', 'wfail', 'wno', 'wold', 'psent', 'pfail', 'pyes', 'pno')) and all(k in bot.TEXT[lang] for k in ('take', 'back', 'sent', 'unsent'))
    await game.close()
    print('All withdrawal checks passed')

asyncio.run(asyncio.wait_for(main(), 50))

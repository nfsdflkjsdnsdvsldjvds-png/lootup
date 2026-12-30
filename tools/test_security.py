"""What a stranger can and can't do: python tools/test_security.py

Starts the real server on this computer, with a made-up bot token and an empty database in memory. Nothing is sent anywhere."""
import asyncio, hashlib, hmac, json, os, sys, time
from types import SimpleNamespace as N
from urllib.parse import urlencode

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
KEY, TOKEN = 'k' * 20, '123456789:' + 'A' * 35
os.environ.pop('DATABASE_URL', None)
os.environ.update(SETUP_KEY=KEY, TG_API_ID='1', TG_API_HASH='x')
import server as S                        # noqa: E402
import support as bot                     # noqa: E402
import db as DB                           # noqa: E402
from aiohttp.test_utils import TestClient, TestServer     # noqa: E402
from game import Game, No                 # noqa: E402


def signed(user, token=TOKEN, age=0, **more):
    """What Telegram gives the page"""
    d = {'user': json.dumps(user), 'auth_date': str(int(time.time() - age)), 'query_id': 'q', **more}
    key = hmac.new(b'WebAppData', token.encode(), hashlib.sha256).digest()
    d['hash'] = hmac.new(key, '\n'.join(f'{k}={d[k]}' for k in sorted(d)).encode(), hashlib.sha256).hexdigest()
    return urlencode(d)


async def main():
    market = S.Market('')
    market.bot, market.me = 5, 6
    game = Game(market, KEY, lambda c: '', S.ADMINS, db=DB.Db(':memory:'))
    hook = hmac.new(KEY.encode(), b'webhook', hashlib.sha256).hexdigest()
    help_ = bot.Support(market, S.approval, hook, S.BOT, game, token=TOKEN, address='https://x')
    sent = []

    async def api(method, **d):
        sent.append((method, d))
        return 'https://t.me/invoice' if method == 'createInvoiceLink' else {}

    async def begin():
        help_.started.set()

    async def nothing(*a, **k):
        return None
    help_.api, help_.start, help_.state, help_.id = api, begin, 'on', 5
    game.store, game.save, game.prices, game.promo = N(save=nothing), nothing, nothing, []
    help_.started.set()
    await game.ready()
    async with TestClient(TestServer(S.build(market, help_, game))) as c:
        me = {'id': 7, 'first_name': 'Ann'}
        n = 0

        async def play(do, init=None, ip='1.1.1.1', **more):
            nonlocal n
            n += 1
            a = await c.post('/play', data=json.dumps({'init': init or signed(me), 'do': do, 'rid': f'r{n}', 'b': game.build, 'v': game.version, **more}), headers={'CF-Connecting-IP': ip})
            return a.status, await a.json()

        # who plays: only somebody with Telegram's signature
        assert (await play('state'))[0] == 200
        good = signed(me)
        for bad, why in ((signed(me, token='987654321:' + 'B' * 35), 'another bot'), (good.replace('Ann', 'Bob'), 'changed after signing'), (signed(me, age=90000), 'older than a day'), ('user=%7B%22id%22%3A7%7D&hash=0', 'no signature'), ('', 'empty')):
            assert (await play('state', bad or 'x', ip='2.2.2.2'))[0] == 401, why
        for body in ('', '[]', '{', '{"init":1}', 'null'):
            assert (await c.post('/play', data=body)).status in (400, 401), body
        for act in ('!give', '!paid', '!deposit', '!settle', 'give', '__proto__', 'constructor'):
            assert (await play(act, n=1000))[1].get('error') == 'bad', act
        assert game.players['7']['s']['balance'] == 0

        # payments: only what Telegram confirms, once, the right player and the right number of Stars
        for amt in (0, -5, 1.5, '500', 10 ** 9, None):
            assert 'error' in (await play('invoice', amt=amt))[1], amt
        pay = (await play('invoice', amt=500))[1]['res']
        asked = next(d for m, d in sent if m == 'createInvoiceLink')
        assert asked['currency'] == 'XTR' and asked['prices'][0]['amount'] == 500
        await play('check', id=pay['id'])
        assert game.players['7']['s']['balance'] == 0, 'the page can not say that it has paid'
        ask = lambda **k: game.checkout({'from': me, 'currency': 'XTR', 'total_amount': 500, 'invoice_payload': asked['payload'], **k})
        assert await ask() == ''
        game.meet({'id': 8, 'first_name': 'Eve'})
        for k in ({'total_amount': 1}, {'currency': 'USD'}, {'from': {'id': 8}}, {'invoice_payload': 'lu1:' + '0' * 24 + ':'}, {'invoice_payload': 'x'}):
            assert await ask(**k), k
        note = {'update_id': 1, 'message': {'message_id': 1, 'from': me, 'chat': {'id': 7, 'type': 'private'}, 'successful_payment': {'currency': 'XTR', 'total_amount': 500, 'invoice_payload': asked['payload'], 'telegram_payment_charge_id': 'c1'}}}
        for secret in (None, '', 'x', KEY):
            assert (await c.post('/bot', json=note, headers={'X-Telegram-Bot-Api-Secret-Token': secret} if secret is not None else {})).status == 403
        assert game.players['7']['s']['balance'] == 0, 'a message that is not from Telegram'
        for i in (1, 2):                                  # Telegram may send it twice
            assert (await c.post('/bot', json={**note, 'update_id': i}, headers={'X-Telegram-Bot-Api-Secret-Token': hook})).status == 200
        assert game.players['7']['s']['balance'] == 500, game.players['7']['s']['balance']

        # prices: the page can't choose them
        assert 'error' in (await play('buy', id='plushpepe', price=1))[1] and game.players['7']['s']['balance'] == 500
        assert 'error' in (await play('upgrade', uids=[], stars=100, ch=50, mul=0, lock=None, target='plushpepe', chance=80))[1]
        assert 'error' in (await play('sell', uids=[999]))[1] and 'error' in (await play('rocket', bet=10 ** 6))[1] and 'error' in (await play('rocket', bet=-100))[1]
        assert 'error' in (await play('cow', bet=100, q=1.01))[1] and game.players['7']['s']['balance'] == 500
        for d in (await play('state'))[1], (await play('rocket', bet=100))[1]:
            text = json.dumps(d['view'])
            assert '"gone"' not in text and '"far"' not in text and game.players['7']['s']['fair']['seed'] not in json.dumps(d), 'the page knows the result before the end'

        # admins: commands of a player are nothing
        for x in ('/give @ann 1000', '/server', '/money', '/addadmin @ann', '/refund 1 yes'):
            assert await game.command({'id': 7, 'username': 'ann'}, x, 'en') is None, x
        assert 'server' in bot.TEXTS['commands']['ru'] and set(bot.TEXTS['commands']['ru']) >= set(bot.COMMANDS)

        # pages for strangers
        assert await (await c.get('/')).text() == 'ok'
        d = await (await c.get('/bot', headers={'CF-Connecting-IP': '3.3.3.1'})).json()
        assert d['support'] == 'on' and not set(d) & set(S.INSIDE), d
        a = await c.get('/setup')
        assert a.status == 200 and a.headers['X-Frame-Options'] == 'DENY' and a.headers['X-Content-Type-Options'] == 'nosniff'
        assert (await c.post('/setup/start', json={'key': 'wrong'})).status == 403
        for body in ('', '[]', '{'):
            assert (await c.post('/setup/start', data=body)).status == 400
        for _ in range(8):
            last = await c.post('/setup/start', json={'key': 'wrong'})
        assert last.status == 429, 'the key can be guessed'
        assert (await c.post('/setup/state', json={'token': ''})).status == 403
        market.session = 'x' * 200
        assert market.ready and (await c.get('/setup')).status == 404 and (await c.post('/setup/start', json={'key': KEY})).status == 404
        market.session = ''

        # limits: an address that is made up does not help
        got = [(await c.get('/prices', headers={'CF-Connecting-IP': '4.4.4.4', 'X-Forwarded-For': f'10.0.0.{i}'})).status for i in range(S.PER_MINUTE + 5)]
        assert got.count(200) == S.PER_MINUTE and got[-1] == 429, got
        assert (await c.get('/prices', headers={'CF-Connecting-IP': '4.4.4.5'})).status == 200, 'others are not touched'
        got = [(await play('state', 'user=x&hash=0', ip='5.5.5.5'))[0] for _ in range(S.PER_MINUTE + 5)]
        assert got[-1] == 429 and (await play('state', ip='5.5.5.5'))[0] == 200, 'a player behind the same address goes on'
        assert (await c.post('/play', data='x' * 300000)).status in (400, 413)
        got = [(await play('state', signed({'id': 9, 'first_name': 'F'}), ip='6.6.6.6'))[1].get('error') for _ in range(160)]
        assert got[-1] == 'too many' and got[0] is None, 'one player has a limit too'

    # the database: always encrypted
    seen = []
    real, DB.psycopg.connect = DB.psycopg.connect, lambda url, **k: seen.append((DB.psycopg.conninfo.conninfo_to_dict(url).get('sslmode'), k.get('sslmode')))
    for url in ('postgresql://u:p@h/d', 'postgresql://u:p@h/d?sslmode=disable', 'postgresql://u:p@h/d?sslmode=prefer', 'postgresql://u:p@h/d?sslmode=require', 'postgresql://u:p@h/d?sslmode=verify-full'):
        DB.Db.connect(N(url=url, db=None))
    DB.psycopg.connect = real
    assert [b or a for a, b in seen] == ['require'] * 4 + ['verify-full'], seen
    print('All checks of the protection passed')


asyncio.run(asyncio.wait_for(main(), 60))

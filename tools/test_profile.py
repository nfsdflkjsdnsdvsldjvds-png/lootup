"""The bot's profile: its picture is set once, its own old texts are replaced, texts of the owner stay. python tools/test_profile.py"""
import asyncio
import os
import sys
from types import SimpleNamespace as N

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
import support as bot                     # noqa: E402
from aiohttp import web                   # noqa: E402
from db import Db                         # noqa: E402


async def main():
    db, sent = Db(':memory:'), []
    db.kind = 'postgres'

    async def use(what, *args):
        return what(*args)

    async def ready():
        pass
    game = N(db=db, use=use, ready=ready)
    new = lambda: bot.Support(N(), lambda c: '', 's', 'MathUpGame', game, token='x', address='https://x')

    # a real form over a real connection: the file is where the field "photo" says
    async def photo(req):
        form = await req.post()
        sent.append((form['photo'], form['file'].filename, form['file'].content_type, form['file'].file.read()))
        return web.json_response({'ok': answer[0], 'result': True, 'description': 'Bad Request: PHOTO_INVALID'})
    answer, app = [True], web.Application()
    app.add_routes([web.post('/setMyProfilePhoto', photo)])
    run = web.AppRunner(app)
    await run.setup()
    site = web.TCPSite(run, '127.0.0.1', 0)
    await site.start()
    port, client = run.addresses[0][1], bot.ClientSession()
    s = new()
    s.web = N(post=lambda url, **k: client.post(f'http://127.0.0.1:{port}/' + url.rsplit('/', 1)[1], **k))
    await s.wear()
    raw = open(os.path.join(ROOT, 'assets', 'avatar.jpg'), 'rb').read()
    assert s.face == 'set' and len(sent) == 1 and sent[0][1:] == ('avatar.jpg', 'image/jpeg', raw) and bot.json.loads(sent[0][0]) == {'type': 'static', 'photo': 'attach://file'}, sent[0][:3]
    again = new()
    again.web = s.web
    await again.wear()
    assert again.face == 'set' and len(sent) == 1, 'the next start leaves the picture alone'
    # refused: nothing is remembered, the bot works on
    db.put_meta({'avatar': 'old'})
    answer[0], real = False, asyncio.sleep
    bot.asyncio.sleep = lambda t: real(0)
    await again.wear()
    bot.asyncio.sleep = real
    assert again.face.startswith('not set: Bad Request') and db.meta()['avatar'] == 'old'
    await client.close()
    await run.cleanup()

    # the texts
    for now, want in (('Use the BRPT you earn in our main game: upgrade your NFT items, open cases and build your own. Every prize and its chance is shown in advance.\n\nBRPT is not money and has no established money value outside LootUp. 18+', True),
                      ('Use the BRPT you earn in our main game: play Parabola and Progression and upgrade your NFT items. 18+', True),
                      ('Use the BRPT you earn in our main game: fly the rocket, walk the cow and upgrade your NFT items. The rules and chances are shown in advance.\n\nBRPT is not money and has no established money value outside LootUp. 18+', True),
                      ('Тратьте BRPT из нашей основной игры: запускайте ракетку, водите коровку и улучшайте свои NFT-предметы. Правила и шансы видны заранее.\n\nBRPT это не деньги, вне LootUp у них нет установленной денежной стоимости. 18+', True),
                      ('Use the Stars you earn in our main game: fly the rocket, walk the cow and upgrade your NFT items. The rules and chances are shown in advance.\n\nStars on the game balance are not money and not Telegram Stars, and they have no established money value outside LootUp. 18+', True),
                      ('Тратьте Stars из нашей основной игры: запускайте ракетку, водите коровку и улучшайте свои NFT-предметы. Правила и шансы видны заранее.\n\nStars на балансе игры это не деньги и не Telegram Stars, вне LootUp у них нет установленной денежной стоимости. 18+', True),
                      ('', True), ('The owner wrote this. 18+', False), (bot.TEXT['en']['about'], False)):
        s, calls = new(), []

        async def api(method, **d):
            calls.append((method, d))
            return {'description': now, 'short_description': 'My own'} if method.startswith('getMy') else True
        s.api = api
        await s.dress()
        assert (('setMyDescription', {'description': bot.TEXT['en']['about']}) in calls) == want and not [c for c in calls if c[0] == 'setMyShortDescription'], now
    for now, want in (('LootUp 🎁', 'MathUP 🎁'), ('MathUP', None), ('Something else', None)):
        s, calls = new(), []

        async def api(method, **d):
            calls.append((method, d))
            return {'name': now, 'description': 'My own', 'short_description': 'My own'} if method.startswith('getMy') else True
        s.api = api
        await s.dress()
        assert [d['name'] for m, d in calls if m == 'setMyName'] == ([want] if want else []), now
    # the bot's username: the new one and the one before work, any other bot does not
    for now, ok in (('MathUpGame', True), ('mathupgame', True), ('LootUpGame', True), ('SomebodyElse', False)):
        s = new()
        s.token = '123456789:' + 'A' * 35

        async def api(method, **d):
            return {'id': 5, 'username': now} if method == 'getMe' else {'url': 'https://another.example/bot'}
        s.api = api
        await s.begin()
        assert ('another program' in s.state, s.name == now) == (ok, ok), (now, s.state, s.name)
    print('All checks of the profile passed')


asyncio.run(asyncio.wait_for(main(), 60))

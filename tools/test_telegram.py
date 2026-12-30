"""Checks the prices from Telegram Market: server/server.py (Market) and server/looks.py. Telegram is played by this file.

    pip install -r server/requirements.txt && python tools/test_telegram.py
"""
import asyncio, os, sys, time
from datetime import datetime, timezone
from types import SimpleNamespace as N

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
for k in ('DATABASE_URL', 'GETGEMS_KEY'):
    os.environ.pop(k, None)
import constants            # noqa: E402
constants.SHARED['settings'] = constants.SHARED['settings'].replace('"on": false', '"on": true', 1)      # the cases are switched off in the game, here they are checked all the same
import server as S
from telethon.tl import types as t
from db import Db
from game import Game

BEAR = S.IDS['toybear']


async def main():
    market = S.Market('session')
    game = Game(market, 'x' * 16, lambda c: '', db=Db(':memory:'))
    game.touch = lambda: None
    look, want = game.looks, game.wanted()
    look.pace = market.rest = 0
    async def coin():
        return .65                                         # 1 TON = 50 Stars
    game.deposits.coin = coin
    models, backs = [t.StarGiftAttributeModel(name=n, document=N(id=i), rarity=None) for i, n in enumerate(('Frog', 'Cat’s Eye', 'Other'), 1)], [t.StarGiftAttributeBackdrop(name=n, backdrop_id=i, center_color=0, edge_color=0, pattern_color=0, text_color=0, rarity=None) for i, n in enumerate(('Blue', 'Black'), 1)]
    group, offers, sales, asked, state = [], {}, {}, [], {'permille': 900, 'busy': None}
    amounts = lambda ton: [t.StarsAmount(int(ton * 80), 0), t.StarsTonAmount(int(ton * 1e9))]
    def gift(num, ton=0):
        return t.StarGiftUnique(id=num, gift_id=BEAR, title='Toy Bear', slug=f'ToyBear-{num}', num=num, attributes=[models[0], backs[0]], availability_issued=1, availability_total=1, resell_amount=amounts(ton) if ton else None, value_amount=4000, value_currency='UAH', value_usd_amount=100)
    async def call(r):
        name = type(r).__name__
        asked.append(name)
        if state['busy'] and len(asked) > state['busy']:
            raise S.Problem('busy', 503)
        if name == 'GetAppConfigRequest':
            return N(config=N(value=[N(key='ton_stargift_resale_commission_permille', value=t.JsonNumber(state['permille'])), N(key='stars_usd_withdraw_rate_x1000', value=t.JsonNumber(1300))]))
        if name == 'GetUniqueStarGiftRequest':
            return N(gift=gift(int(r.slug.rsplit('-', 1)[1])))
        if name == 'GetUniqueStarGiftValueInfoRequest':
            days, cents, currency = sales.get(int(r.slug.rsplit('-', 1)[1]), (0, 0, 'USD'))
            return N(currency=currency, last_sale_price=cents, last_sale_date=datetime.fromtimestamp(time.time() - days * 86400, timezone.utc) if cents else None, last_sale_on_fragment=False)
        if r.attributes_hash == 0:
            return N(gifts=[], attributes=models + backs)
        if r.attributes and len(r.attributes) > 1:         # many at once: the cheapest offers of any of them
            group.append(len(r.attributes))
            rows = sorted((ton, m) for a in r.attributes for num, ton in offers.get(('Model', a.document_id), []) for m in [a.document_id])
            return N(gifts=[t.StarGiftUnique(id=1, gift_id=BEAR, title='Toy Bear', slug=f'ToyBear-{n}', num=1, attributes=[models[m - 1]], availability_issued=1, availability_total=1, resell_amount=amounts(ton)) for n, (ton, m) in enumerate(rows[int(r.offset or 0):][:r.limit])], count=len(rows), next_offset=str(int(r.offset or 0) + r.limit) if len(rows) > int(r.offset or 0) + r.limit else None)
        k = (type(r.attributes[0]).__name__[19:], getattr(r.attributes[0], 'document_id', getattr(r.attributes[0], 'backdrop_id', 0))) if r.attributes else ''
        rows, n = offers.get(k, offers['']), int(r.offset or 0)
        return N(gifts=[gift(num, ton) for num, ton in rows[n:n + r.limit]], count=len(rows), next_offset=str(n + r.limit) if len(rows) > n + r.limit else None)
    market.call = call

    # one NFT
    offers.update({'': [(50, 40), (51, 41), (52, 42)], ('Model', 1): [(7, 60), (8, 100), (9, 110), (10, 120)], ('Model', 2): [(20, 500)], ('Backdrop', 2): [(30, 100), (31, 110), (32, 115)]})
    ask = lambda model='Frog', back='Blue': look.value('ToyBear-7', model, back)
    x = await ask()
    assert (x['market'], x['price'], x['by'], x['review']) == ('Telegram Market', 90.0, 'model', ''), ('100 TON without 10%, the own offer is left out', x)
    x = await ask(back='Black')
    assert (x['price'], x['by']) == (90.0, 'backdrop'), x
    x = await ask("Cat's Eye")
    assert (x['price'], x['by'], x['review']) == (36.0, 'collection', 'few'), ('one offer alone sets no price', x)
    market.sales.clear(); sales[8] = (2, 5200, 'USD')      # 52 dollars = 80 TON, 72 without the commission
    x = await ask()
    assert x['by'] == 'last' and abs(x['price'] - 72) < 1e-6, ('one like it was bought for less two days ago', x)
    market.sales.clear(); sales[8] = (2, 5200 * 40, 'UAH')
    assert abs((await ask())['price'] - 72) < 1e-6, 'the same in another currency'
    market.sales.clear(); sales[7] = (1, 99999900, 'USD')
    x = await ask()
    assert x['price'] == 90.0 and x['sales']['last'] > 90, ('a staged purchase never raises the price', x)
    market.sales.clear(); sales.clear(); sales[8] = (40, 100, 'USD')
    assert (await ask())['price'] == 90.0, 'an old purchase does not count'
    offers[''] = [(50, 10)]
    assert (await ask())['review'] == 'rare'
    market.share, state['permille'] = 0, 950
    assert abs((await ask())['price'] - 95) < 1e-6, 'Telegram says how much the commission is'
    market.share, state['permille'] = 0, 900

    # the model of the cheapest offer is remembered: the price of a prize is the price of that very NFT
    assert market.models[BEAR, '', ''] == 'Frog' and market.models[BEAR, 'b', 'black'] == 'Frog', market.models

    # the cheapest offers come without a price
    offers[''] = [(100 + i, 0) for i in range(12)] + [(60, 40)]
    assert await market.offers(BEAR) == [(40.0, 'toybear-60')]
    offers[''] = [(100, 0)]
    try:
        await market.offers(BEAR)
        raise SystemExit('offers without a price are not "nobody sells it"')
    except S.Problem as e:
        assert 'no price: 1 offers' in e.code

    # many models in one question: the cheap one fills the first answer, the next question is about the others
    offers.clear(); offers.update({'': [(50, 40)], ('Model', 1): [(i, 50) for i in range(40)], ('Model', 2): [(20, 500)], ('Model', 3): []})
    asked.clear()
    assert await market.lows(BEAR, 'm', ['Frog', "Cat's Eye", 'Other', 'Unknown']) == {'frog': 50.0, "cat's eye": 500.0} and len(asked) == 3 and group == [3, 2], (asked, group)

    # the cheapest offers of the group come without a price
    offers[('Model', 2)] = [(i, 0) for i in range(35)] + [(20, 500)]
    assert await market.lows(BEAR, 'm', ['Frog', "Cat's Eye", 'Other']) == {'frog': 50.0, "cat's eye": 500.0}

    # the hourly look
    offers.clear(); offers[''] = [(50, 40)]
    market.ids = {i: BEAR for i in want}
    game.take({**game.at, 'stars': {i: 1700 for i in want}})
    asked.clear()
    assert await look.round() and look.source == 'Telegram Market' and look.at
    assert set(game.at['stars'].values()) == {2000} and game.at['none'] == [], '40 TON = 2 000 Stars: the full price, that is what the NFT costs'
    d = S.json.loads(game.js.eval("JSON.stringify([GIFTS.toybear.v, GIFTS.toybear.full, worth('toybear', 2.5)])"))
    assert d[0] == 2000 and d[2] == 5000 and d[1] == 2222, ('a prize is worth exactly the TON it costs, the shop takes 11% more', d)
    assert game.at['who']['toybear'][''] == 'Frog'
    look.known('toybear', '*Black', 'Other')
    game.fresh_looks()
    d = S.json.loads(game.js.eval("JSON.stringify([CASES.flatMap(c => c.prizes).filter(x => x.id === 'toybear' && x.any).map(x => x.lk[0]), CASES.find(c => c.id === 'm_toybear').prizes.find(x => x.dark && BACKDROPS[x.lk[1]][0] === 'Black').lk[0]])"))
    assert set(d[0]) <= {'Frog'} and d[1] == 'Other', d
    # what is shown is what drops: the player gets exactly this model
    d = S.json.loads(game.js.eval('''JSON.stringify((() => { S = NEW(); const c = CASES.find(c => c.cheap && !c.off), x = c.prizes.find(x => x.id), g = newGift(x.id, x.lk, x.k); return [g.lk[0], x.lk[0], priceOf(g), x.v]; })())'''))
    assert d[0] == d[1] and d[2] == d[3], d
    assert market.star == .013 and 'CHANGE' not in look.status()['withdrawn Star']
    assert 'Telegram Market' in look.status()['hourly prices']
    # Telegram asks to wait in the middle: the look goes on afterwards, and a look nobody sells keeps its last price
    m = want['toybear']['m'][1]
    look.ks, look.looked, game.at = {}, {}, {**game.at, 'looked': {}, 'ks': {'toybear': {'m': {m: 7.5}}}}
    answer, once = market.call, []
    async def tired(r):
        if len(asked) == 200 and not once:
            once.append(1)
            raise S.Problem('busy', 503)
        return await answer(r)
    asked.clear(); market.call, market.rest = tired, 2.0
    market.lows = lambda gift_id, kind, names, real=market.lows: real(gift_id, kind, names)
    look.pace, market.rest = 0, 0.0001
    assert await look.round() and once and 'asked to wait' in look.trouble and look.ks['toybear']['m'][m] == 7.5 and m in look.ks['toybear']['gone']
    assert len(look.looked) == len(want) and not look.unread and market.rest > .0001, (len(look.looked), look.unread)
    market.call = answer
    # after a restart only the collections that nobody has read lately are asked for
    look.looked = {}
    late = list(want)[:3]
    game.at = {**game.at, 'looked': {i: int(time.time()) - (4000 if i in late else 60) for i in want}}
    done, real_lows = set(), market.lows
    async def noted(gift_id, kind, names): done.add(tuple(names)); return {}
    market.lows = noted
    await look.round()
    assert done == {tuple(names) for i in late for names in want[i].values() if names} and game.at['looked'][late[0]] > time.time() - 60, done
    market.lows = real_lows

    # a price far above the data files: one offer is not enough, two that are close are
    js = lambda: game.js.eval(f"times('toybear', {S.json.dumps(m)}, 2)")
    async def lows(gift_id, kind, names): return {S.plain(n): 3600.0 for n in names if n == m}
    async def two(gift_id, kind='', name=''): return [(36.0, 'a-1')] if not kind else [(3600.0, 'a-1'), (3600.0 * two.next, 'a-2')]
    real_offers, market.offers, market.lows = market.offers, two, lows
    for two.next, want_k in ((9, 2), (1.2, 100)):
        look.looked = {}; game.at = {**game.at, 'looked': {}}
        await look.round()
        assert js() == want_k, (two.next, js())
    async def cheap(gift_id, kind, names): return {S.plain(n): 36.0 for n in names if n == m}
    market.lows = cheap
    look.looked = {}; game.at = {**game.at, 'looked': {}}
    await look.round()
    assert js() == 1, 'a low price counts as it is'
    market.offers = real_offers

    # nobody sells: no prize
    offers[''] = []
    real = market.offers
    async def some(gift_id, kind='', name=''):
        some.n += 1
        return [] if some.n == 1 else [(36.0, 'a-1')]
    some.n, market.offers = 0, some
    await look.round()
    assert game.at['none'] == [next(iter(want))]
    market.offers = real
    # the server keeps itself awake: it asks its own address again and again, also after an answer that failed
    asked = []

    async def health(req):
        asked.append(req.path)
        return S.web.Response(status=500 if len(asked) == 1 else 200)
    app = S.web.Application()
    app.add_routes([S.web.get('/health', health)])
    run = S.web.AppRunner(app)
    await run.setup()
    site = S.web.TCPSite(run, '127.0.0.1', 0)
    await site.start()
    here = f'http://127.0.0.1:{site._server.sockets[0].getsockname()[1]}'
    job = asyncio.create_task(S.stay_awake(here, .001))
    for _ in range(100):
        await asyncio.sleep(.05)
        if len(asked) >= 3:
            break
    job.cancel()
    assert len(asked) >= 3 and set(asked) == {'/health'}, asked
    await run.cleanup()
    await asyncio.wait_for(S.stay_awake('', 10), 1)       # on a computer there is no address
    await asyncio.wait_for(S.stay_awake(here, 0), 1)      # switched off
    assert 0 < S.BOT_DATA['awakeMinutes'] < 15, 'Render puts the server to sleep after 15 minutes'
    await game.close()
    print('All checks of Telegram Market passed')

asyncio.run(asyncio.wait_for(main(), 80))

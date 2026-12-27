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
    look.pace = 0
    async def coin():
        return .65                                         # 1 TON = 50 Stars
    game.deposits.coin = coin
    models, backs = [t.StarGiftAttributeModel(name=n, document=N(id=i), rarity=None) for i, n in enumerate(('Frog', 'Cat’s Eye', 'Other'), 1)], [t.StarGiftAttributeBackdrop(name=n, backdrop_id=i, center_color=0, edge_color=0, pattern_color=0, text_color=0, rarity=None) for i, n in enumerate(('Blue', 'Black'), 1)]
    offers, sales, asked, state = {}, {}, [], {'permille': 900, 'busy': None}
    amounts = lambda ton: [t.StarsAmount(int(ton * 80), 0), t.StarsTonAmount(int(ton * 1e9))]
    def gift(num, ton=0):
        return t.StarGiftUnique(id=num, gift_id=BEAR, title='Toy Bear', slug=f'ToyBear-{num}', num=num, attributes=[models[0], backs[0]], availability_issued=1, availability_total=1, resell_amount=amounts(ton) if ton else None, value_amount=4000, value_currency='UAH', value_usd_amount=100)
    async def call(r):
        name = type(r).__name__
        asked.append(name)
        if state['busy'] and len(asked) > state['busy']:
            raise S.Problem('busy', 503)
        if name == 'GetAppConfigRequest':
            return N(config=N(value=[N(key='ton_stargift_resale_commission_permille', value=t.JsonNumber(state['permille']))]))
        if name == 'GetUniqueStarGiftRequest':
            return N(gift=gift(int(r.slug.rsplit('-', 1)[1])))
        if name == 'GetUniqueStarGiftValueInfoRequest':
            days, cents, currency = sales.get(int(r.slug.rsplit('-', 1)[1]), (0, 0, 'USD'))
            return N(currency=currency, last_sale_price=cents, last_sale_date=datetime.fromtimestamp(time.time() - days * 86400, timezone.utc) if cents else None, last_sale_on_fragment=False)
        if r.attributes_hash == 0:
            return N(gifts=[], attributes=models + backs)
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

    # the cheapest offers come without a price
    offers[''] = [(100 + i, 0) for i in range(12)] + [(60, 40)]
    assert await market.offers(BEAR) == [(36.0, 'toybear-60')]
    offers[''] = [(100, 0)]
    try:
        await market.offers(BEAR)
        raise SystemExit('offers without a price are not "nobody sells it"')
    except S.Problem as e:
        assert 'no price: 1 offers' in e.code

    # the hourly look
    offers.clear(); offers[''] = [(50, 40)]
    market.ids = {i: BEAR for i in want}
    game.take({**game.at, 'stars': {i: 1700 for i in want}})
    asked.clear()
    assert await look.round() and look.source == 'Telegram Market' and look.at
    assert set(game.at['stars'].values()) == {1800} and game.at['none'] == [], '40 TON without 10% = 36 TON = 1 800 Stars'
    assert 'Telegram Market' in look.status()['hourly prices']
    # Telegram asks to wait in the middle: what is there counts, old looks stay
    m = want['toybear']['m'][1]
    look.ks, game.at = {}, {**game.at, 'ks': {'toybear': {'m': {m: 7.5}}}}
    asked.clear(); state['busy'] = 200
    assert await look.round() and 'busy' in look.trouble and look.ks['toybear']['m'][m] == 7.5 and len(asked) == 201
    state['busy'] = None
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
    await game.close()
    print('All checks of Telegram Market passed')

asyncio.run(asyncio.wait_for(main(), 80))

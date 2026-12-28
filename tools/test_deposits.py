"""Checks server/deposits.py with the real rules and a real database (in memory). Telegram, the blockchain and the markets are played by this file.

    pip install -r server/requirements.txt && python tools/test_deposits.py
"""
import asyncio, os, sys, time
from datetime import datetime, timezone
from types import SimpleNamespace as N

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'server'))
os.environ.pop('DATABASE_URL', None)
os.environ['GETGEMS_KEY'] = 'secret'
import constants            # noqa: E402
constants.SHARED['settings'] = constants.SHARED['settings'].replace('"on": false', '"on": true', 1)      # the cases are switched off in the game, here they are checked all the same
import deposits as D
from telethon.tl import types as t
from db import Db
from game import Game


class Problem(Exception):
    def __init__(self, code, status):
        self.code, self.status = code, status


RAW = '0:' + '83DFD552E63729B472FCBCC8C45EBCC6691702558B68EC7527E1BA403A0F31A8'
assert D.raw_address('EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N') == RAW
assert D.raw_address('EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2M') == ''      # one wrong letter
D.WALLET, D.TON['wallet'], D.NFT['on'] = RAW, RAW, True
D.NFT['account'] = 'LootUp_NFT'
ME, ANN, BOB = 500, 111, 222
D.PEEK = 0
sent = []


class Support:
    def __init__(self):
        self.token, self.on, self.group, self.lang, self.started = '', True, 0, 'en', asyncio.Event()
        self.started.set()

    async def say(self, chat, text, buttons=None, **more):
        sent.append((chat, text, buttons))

    async def attempt(self, method, **d):
        if method == 'sendMessage':
            sent.append((d['chat_id'], d['text'], None))

    busy = staticmethod(lambda uid: 0)


class Market:
    def __init__(self):
        self.me, self.gifts, self.owner, self.saved, self.messages = ME, {}, ANN, [], []

    def gift(self, slug):
        return t.StarGiftUnique(id=1, gift_id=2, title='Plush Pepe', slug=slug, num=7, attributes=[], availability_issued=1, availability_total=1, owner_id=t.PeerUser(self.owner))

    async def unique(self, slug):
        return self.gift('PlushPepe-7')

    async def about(self, slug):
        return {'gift': 'PlushPepe-7', 'model': 'Frog', 'backdrop': 'Blue', 'symbol': ''}

    async def people(self):
        return 1, ME

    async def call(self, r):
        name = type(r).__name__
        if name == 'GetUsersRequest':
            return [N(id=ME, username='lootup_nft', usernames=None)]
        if name == 'GetSavedStarGiftsRequest':
            return N(gifts=self.saved, next_offset=None)
        return N(messages=[m for m in self.messages if m.id in [x.id for x in r.id]])

    def hand_over(self, who, id_, at=None, transferred=True):
        """Telegram's side of a gift that arrives"""
        self.owner, when = ME, datetime.fromtimestamp(at or time.time(), timezone.utc)
        g = self.gift('PlushPepe-7')
        self.saved = [t.SavedStarGift(date=when, gift=g, msg_id=id_)]
        self.messages = [t.MessageService(id=id_, peer_id=t.PeerUser(who), date=when, action=t.MessageActionStarGiftUnique(gift=g, transferred=transferred))]


chain = []
def pays(hash_, amount, comment, at=None, **more):
    chain.append({'account': RAW, 'hash': hash_, 'now': int(at or time.time()), 'emulated': False, 'finality': 'finalized', 'out_msgs': [], 'in_msg': {'source': '0:AB', 'destination': RAW, 'value': str(int(amount * 1e9)), 'bounced': False, 'message_content': {'decoded': {'@type': 'text_comment', 'comment': comment}}}, **more})


async def main():
    market, support = Market(), Support()
    game = Game(market, 'x' * 16, lambda c: '', db=Db(':memory:'))
    game.support, game.store, d = support, N(save=None), game.deposits
    async def nothing():
        return True
    game.save = nothing
    down, wild, last = [], '', {'ton': 200.0}
    looks = game.looks
    looks.source = 'Getgems'
    looks.addresses, looks.at, looks.tons = {'plushpepe': 'EQpp'}, time.time(), {'plushpepe': {'floor': 180, 'm': {'frog': 210}, 'b': {}, 's': {}}}
    async def get(url, headers=None, body=None, **p):
        if any(s in url for s in down):
            raise ValueError('says 429')
        if 'coinbase' in url:
            return {'data': {'amount': wild or '.65'}}
        if 'kraken' in url:
            return {'result': {'TONUSD': {'c': ['.65', '1']}}}
        if 'tonapi' in url:
            return {'rates': {'TON': {'prices': {'USD': .65}}}}
        if 'coingecko' in url:
            return {'the-open-network': {'usd': .65}}
        if 'toncenter' in url:
            return {'transactions': [x for x in chain if x['now'] >= int(p['start_utime'])]}
        if url.endswith('nfts/list'):
            return {'success': True, 'response': {'items': [{'address': a, 'attributes': [{'traitType': 'Model', 'value': 'Frog'}, {'traitType': 'Backdrop', 'value': 'Blue'}]} for a in body['addressList']]}}
        assert url.endswith('collection/history/EQpp'), url
        looks.sold.clear()                                 # every question starts anew here
        return {'success': True, 'response': {'cursor': None, 'items': [{'address': f'EQ{i}', 'name': f'Plush Pepe #{i}', 'timestamp': int(time.time() - i * 60) * 1000, 'hash': f"h{i}-{last['ton']}", 'typeData': {'type': 'sold', 'priceNano': str(int(last['ton'] * 1e9)), 'currency': 'TON'}} for i in (1, 2, 3)]}}
    d.get = get
    pack = {'gram': '2,000.00'}
    async def page_of(url):
        whole, _, part = pack['gram'].partition('.')
        return f'<input name="stars" value="50"><div class="icon-ton">1<span class="mini-frac">.01</span></div><input name="stars" value="100000"><div class="x icon-ton">{whole}<span class="mini-frac">.{part}</span></div>' if part else ''
    d.page_of = page_of
    ann, bob = {'id': ANN, 'first_name': 'Ann', 'language_code': 'en'}, {'id': BOB, 'first_name': 'Bob', 'language_code': 'en'}
    x, balance = D.TEXT['en'], lambda who: (game.players[str(who)]['s'] or {}).get('balance', 0)
    async def new(kind):
        return (await game.use(game.db.deposits, 'kind = ? ORDER BY created_at DESC, id', kind))

    # the price of TON and evaluations while sources are down
    def forget():
        d.usd, d.priced, d.pause = 0.0, -1e9, -1e9
    down[:] = ['tonapi']
    assert await d.coin() == .65 and 'tonapi.io: says 429' in d.sources
    forget(); wild = '9'
    assert await d.coin() == .65, 'one wrong number changes nothing'
    forget(); down[:] = ['tonapi', 'kraken', 'coingecko']
    try:
        await d.coin()
        raise SystemExit('a lone wrong number was believed')
    except D.Closed as e:
        assert str(e) == 'rate'
    forget(); wild = ''; down.append('coinbase')
    try:
        await d.quote('PlushPepe-7')
        raise SystemExit('a price without the rate of TON')
    except D.Closed as e:
        assert str(e) == 'rate'
    d.usd, d.priced, d.pause = .65, time.monotonic() - 600, -1e9
    assert await d.coin() == .65, 'the last price helps for a while'
    forget(); down.clear()
    real, tries = market.about, []
    async def shaky(slug):
        tries.append(slug)
        if len(tries) == 1:
            raise Problem('Telegram did not answer', 502)
        return await real(slug)
    market.about = shaky
    assert (await d.quote('PlushPepe-7'))['brpt'] == 9000 and len(tries) == 2
    async def off(slug):
        raise Problem('not connected', 503)
    market.about = off
    try:
        await d.quote('PlushPepe-7')
        raise SystemExit('a price without Telegram')
    except D.Closed as e:
        assert str(e) == 'market'
    s = await d.status()
    assert s['last failed evaluation'].endswith('not connected') and 'tonapi.io: ok' in s['TON price'], s
    market.about = real
    down.append('getgems')
    try:
        await d.quote('PlushPepe-7')
        raise SystemExit('a price without Getgems')
    except D.Closed as e:
        assert str(e) == 'market' and 'The market' in d.failed
    down.clear()

    # Gram: 1 Gram = 50 Stars on Fragment, whatever is far from the market or missing there doesn't count
    d.fragged = -1e9
    assert await d.stars() == 50
    for wrong in ('80.00', ''):
        pack['gram'], d.fragged = wrong, -1e9
        assert await d.stars() == 43.33, 'the usual price of a Star'
    pack['gram'], d.fragged = '2,000.00', -1e9
    await d.ask_ton(ann, '10', x)
    a = (await new('ton'))[0]
    assert a['brpt'] == 500 and a['id'] in sent[-1][1]
    pays('wrong', 10, 'hello'); pays('back', 10, a['id'], out_msgs=[{}]); pays('other', 10, a['id'], account='0:FF'); pays('soon', 10, a['id'], emulated=True)
    await d.look_ton()
    assert balance(ANN) == 0 and 'wrong' in d.lost, 'only a finished transfer with the comment counts'
    pays('h1', 7.5, a['id'].upper())
    await d.look_ton(); await asyncio.gather(d.look_ton(), d.look_ton())
    assert balance(ANN) == 375, 'what really arrived, once'
    pays('h2', 2, a['id'])
    await d.look_ton()
    assert balance(ANN) == 475, 'the same comment again is a second deposit'
    for bad in ('0', '-5', 'nan', '1e99', '5000', 'abc', '1_0'):
        try:
            await d.ask_ton(ann, bad, x)
            raise SystemExit('accepted: ' + bad)
        except D.Closed as e:
            assert str(e) == 'howton'

    # the price: the last sale on Getgems, 200 TON = 10 000 Stars, minus 10%
    q = await d.quote('plushpepe-7')
    assert q['sales'] == {'model': 10000, 'backdrop': 10000, 'collection': 10000} and q['by'] == 'model' and q['brpt'] == 9000 and not q['review'], q
    last['ton'] = 240
    assert (await d.quote('plushpepe-7'))['review'] == 'rare', 'above the lowest offer'
    last['ton'] = 200
    await d.show(ann, 'PlushPepe-7', x)
    assert 'Model: 10 000' in sent[-1][1] and '9 000 Stars' in sent[-1][1], sent[-1]
    for lang in ('en', 'ru'):
        assert all(k in D.TEXT[lang] for k in ('by_model', 'by_backdrop', 'by_collection'))
    d.quotes.clear()

    # without a key: Telegram Market in TON without the commission
    key = os.environ.pop('GETGEMS_KEY')
    async def number(name): return 5
    async def offers(gift_id, kind='', name=''): return [(150.0, 'plushpepe-7'), (200.0, 'plushpepe-8'), (210.0, 'plushpepe-9'), (220.0, 'plushpepe-10')]
    async def kept(): return .9
    async def sold(slug): return None
    market.number, market.offers, market.sold, market.kept = number, offers, sold, kept
    q = await d.quote('PlushPepe-7')
    assert (q['market'], q['by'], q['low'], q['brpt'], q['review']) == ('Telegram Market', 'model', 9000, 8100, ''), q
    await d.show(ann, 'PlushPepe-7', x)
    assert 'without the commission' in sent[-1][1] and '8 100 Stars' in sent[-1][1]
    assert all(k in D.TEXT[lang] for lang in ('en', 'ru') for k in ('worthtg', 'by_last'))
    os.environ['GETGEMS_KEY'] = key
    del market.number, market.offers, market.sold, market.kept
    d.quotes.clear()

    # an NFT
    try:
        await d.ask_nft(bob, 'PlushPepe-7', x)
        raise SystemExit('somebody else’s NFT was accepted')
    except D.Closed as e:
        assert str(e) == 'notyours'
    await d.ask_nft(ann, 'PlushPepe-7', x)
    D.NFT['account'], d.name = 'SomebodyElse', ''
    assert (await d.status())['NFT deposits'].startswith('closed')
    try:
        await d.ask_nft(ann, 'PlushPepe-7', x)
        raise SystemExit('an account that is not connected was named')
    except D.Closed as e:
        assert str(e) == 'nonft'
    D.NFT['account'] = 'LootUp_NFT'
    assert (await d.status())['NFT deposits'] == 'ready'
    async def look():
        await d.look_nft([n for n in await new('nft') if n['status'] == 'new'])
        return balance(ANN) - 475
    market.hand_over(ANN, 9, time.time() - 9999)
    assert await look() == 0, 'an old gift doesn’t count'
    market.hand_over(BOB, 9)
    assert await look() == 0, 'a gift from somebody else doesn’t count'
    market.hand_over(ANN, 9, transferred=False)
    assert await look() == 0, 'it has to be a transfer'
    market.hand_over(ANN, 9)
    market.owner = ANN
    assert await look() == 0, 'it has to be ours now'
    market.owner = ME
    assert await look() == 9000 and balance(BOB if str(BOB) in game.players else ANN) >= 0
    for _ in range(2):
        market.owner = ANN
        await d.ask_nft(ann, 'PlushPepe-7', x)
        market.owner = ME
        assert await look() == 9000, 'Telegram’s message counts once'

    # the same from the Mini App
    from game import No
    page = lambda act, who=ann, **b: d.page(str(who['id']), act, b, who)
    market.owner = ANN
    assert (await page('quote', gift='PlushPepe-7'))['res']['brpt'] == 9000
    r = (await page('gift', gift='PlushPepe-7'))['res']
    assert r['to'] == 'lootup_nft' and r['n'] == 9000 and (await page('arrived', id=r['id']))['res']['st'] == 'new'
    for who, act, b, why in ((bob, 'gift', {'gift': 'PlushPepe-7'}, 'notyours'), (bob, 'arrived', {'id': r['id']}, 'trouble'), (ann, 'quote', {'gift': 'x y'}, 'nogift')):
        try:
            await page(act, who, **b)
            raise SystemExit('accepted: ' + why)
        except No as e:
            assert str(e) == why, e
    market.hand_over(ANN, 8)
    for _ in range(2):
        r2 = await page('arrived', id=r['id'])
        assert r2['res'] == {'st': 'paid', 'n': 9000} and r2['view']['balance'] == balance(ANN) == 475 + 18000

    # an expensive one waits for an admin, and is credited once
    last['ton'], looks.tons['plushpepe'] = 600, {'floor': 590, 'm': {'frog': 610}, 'b': {}, 's': {}}      # 30 000 Stars
    market.owner = ANN
    d.quotes.clear()
    await d.ask_nft(ann, 'PlushPepe-7', x)
    market.hand_over(ANN, 10)
    assert await look() == 18000
    w = next(n for n in await new('nft') if n['status'] == 'review')
    assert w['id'] in await d.command([], 'en')
    await d.command([w['id'], 'yes', '100'], 'en'); await d.command([w['id'], 'yes', '100'], 'en')
    assert balance(ANN) == 475 + 18100

    # ledger and balance agree, the backup has the deposits, the page's history shows them
    rows = game.db.ask('SELECT SUM(amount) FROM ledger WHERE player_id = ?', str(ANN)).fetchone()
    assert rows[0] == balance(ANN) and len([p for p in game.db.payments() if 'kind' in p]) == 5
    h = game.players[str(ANN)]['s']['hist']
    assert [e['by'] for e in h] == ['nft', 'nft', 'nft', 'ton', 'ton'] and h[0]['id'] == 'plushpepe' and h[0]['num'] == 7
    assert game.db.deposited()['ton'] == (2, 9500000000, 475)

    # the tab "Gram": the rate, the promo code once, a changed amount keeps the comment
    game.codes(['LOOT5'])
    r = (await page('rate'))['res']
    assert r == {'stars': 50, 'lo': D.TON['min'], 'hi': D.TON['max']}, r
    for bad, why in (({'amt': '0.5'}, 'howton'), ({'amt': '1e3'}, 'howton'), ({}, 'howton'), ({'amt': '5', 'code': 'NO'}, 'no code')):
        try:
            await page('gram', **bad)
            raise SystemExit(f'accepted: {bad}')
        except No as e:
            assert str(e) == why, (bad, str(e))
    one = (await page('gram', amt='5', code='LOOT5'))['res']
    two = (await page('gram', amt='10', code='LOOT5'))['res']
    assert one['id'] == two['id'] and one['n'] == 262 and two['n'] == 525 and f"text={two['id']}" in two['url'] and two['amt'] == '10' and two['nano'] == '10000000000', two
    assert (await page('arrived', id=two['id']))['res']['st'] == 'new'
    was, dep = balance(ANN), game.players[str(ANN)]['s']['dep']
    pays('g1', 10, two['id'])
    got = await page('arrived', id=two['id'])
    assert got['res'] == {'st': 'paid', 'n': 525} and balance(ANN) == was + 525 and game.players[str(ANN)]['s']['dep'] == dep + 500, got
    assert game.players[str(ANN)]['s']['hist'][0]['p'] == 5 and '525' in sent[-1][1] + sent[-2][1]
    pays('g2', 10, two['id'])
    await d.look_ton(); await d.look_ton()
    assert balance(ANN) == was + 1025, 'the code counts once'
    try:
        await page('gram', amt='5', code='LOOT5')
        raise SystemExit('a used code')
    except No as e:
        assert str(e) == 'used code'
    assert game.db.ask('SELECT SUM(amount) FROM ledger WHERE player_id = ?', str(ANN)).fetchone()[0] == balance(ANN)
    assert game.db.ask("SELECT SUM(brpt) FROM deposits WHERE proof IN ('ton:g1', 'ton:g2')").fetchone()[0] == 1025

    # the database is left alone: only a change makes the look read it again
    reads, real_use = [], game.use
    async def counted(what, *a):
        reads.append(getattr(what, '__name__', ''))
        return await real_use(what, *a)
    game.use = counted
    chain.clear()
    await d.round(); reads.clear()
    for _ in range(5):
        await d.round()
    assert not reads, ('nothing has changed', reads)
    await d.ask_ton(bob, '10', x)
    b = next(n for n in await new('ton') if n['player_id'] == str(BOB))
    reads.clear()
    assert await d.round() == 20 and reads == ['deposits'], ('a new deposit is seen', reads)
    pays('h9', 10, b['id'])
    await d.round()
    assert balance(BOB) > 0, 'and credited'
    chain.clear()
    await d.round(); reads.clear()
    assert await d.round() == 600 and not reads, 'then it is quiet again'
    # new prices count at once, and are written rarely
    wrote = []
    game.touch = lambda: wrote.append(1)
    stars = dict(game.at['stars'])
    game.put_at = time.monotonic()
    game.renew({**game.at, 'stars': {**stars, 'toybear': 4321}})
    assert game.at['stars']['toybear'] == 4321 and not wrote
    game.put_at -= 21601
    game.renew({**game.at, 'stars': {**stars, 'toybear': 4322}})
    assert wrote == [1]
    game.use = real_use
    game.renew({**game.at, 'stars': stars})
    await d.close(); await game.close()
    print('All deposit checks passed')

asyncio.run(asyncio.wait_for(main(), 50))

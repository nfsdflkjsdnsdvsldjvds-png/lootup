"""Checks every price in the cases against the market the server has read. It only looks, it changes nothing.

    pip install -r server/requirements.txt
    python tools/check_prices.py            what the server has now
    python tools/check_prices.py --wait     wakes the server and keeps it awake until it has read the whole market, up to 100 minutes

The cases are counted with the real rules (server/core.js) and the data files of this checkout, so a change of assets/data/cases.json can be tried before it is published.
The last line is OK or LOOK HERE.
"""
import json, os, sys, time, traceback
from urllib.request import Request, urlopen

from py_mini_racer import MiniRacer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SERVER = 'https://lootup-market.onrender.com'
LIST = 'https://raw.githubusercontent.com/Atlannn/telegram-gifts-floor-price/main/docs/api/v1/latest.json'      # lowest prices on Fragment, a second opinion
HOUR = 3600


def get(url, tries=4):
    for n in range(tries):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'LootUp check'}), timeout=75) as a:      # a sleeping server needs a minute
                return json.load(a)
        except (OSError, ValueError):
            if n == tries - 1:
                raise
            time.sleep(10)


def rules(d):
    js = MiniRacer()
    files = {}
    for k in ('settings', 'gifts', 'prices', 'cases'):
        with open(os.path.join(ROOT, 'assets', 'data', k + '.json'), encoding='utf8') as f:
            files[k] = json.load(f)
    js.eval('globalThis.DATA=' + json.dumps(files))
    with open(os.path.join(ROOT, 'server', 'core.js'), encoding='utf8') as f:
        js.eval(f.read())
    js.eval('takePrices(' + json.dumps({k: d[k] for k in ('usd', 'date', 'stars', 'none', 'ks')}) + ')')
    return js, files


def main():
    began, bad = time.time(), []
    d = get(SERVER + '/prices?looks')
    js, files = rules(d)
    need = [i for i, k in json.loads(js.eval('wanted()')).items() if any(k.values())]
    read = lambda: sum(began - d['looked'].get(i, 0) < 1.2 * HOUR or d['looked'].get(i, 0) > began for i in need)
    if '--wait' in sys.argv:
        while read() < len(need) and time.time() - began < 100 * 60:
            print(time.strftime('%H:%M', time.gmtime()), 'UTC,', read(), 'of', len(need), 'collections read', flush=True)
            time.sleep(120)
            d = get(SERVER + '/prices?looks')
        time.sleep(180)                                    # the check of very high prices comes last
        d = get(SERVER + '/prices?looks')
        js, files = rules(d)
    status = get(SERVER + '/bot')
    print('server:', {k: status.get(k) for k in ('hourly prices', 'looks read', 'withdrawn Star', 'no price', 'last failed evaluation', 'NFT deposits', 'TON deposits', 'game')})
    print(f"market: {d['market']}, {len(d['stars'])} collections, looks read lately: {read()} of {len(need)}")
    if read() < len(need) * .9:
        bad.append('the look at the market is not complete')
    if status.get('no price'):
        bad.append('some collections have no readable price')
    if 'CHANGE' in str(status.get('withdrawn Star')):
        bad.append('Telegram has changed the rate of a withdrawn Star: prices.starUsd')
    if d['none']:
        print('nobody sells:', ', '.join(d['none']))

    try:
        floors, star = get(LIST)['floors'], files['settings']['prices']['starUsd']
        far = {i: round(s * star / d['usd'] / g, 2) for i, s in d['stars'].items() if (g := (floors.get(i) or {}).get('floor_gram')) and not .6 < s * star / d['usd'] / g < 1.4}
        print('far from Fragment (ours / theirs):', far or 'none')
        fresh = sorted(set(floors) - set(json.loads(js.eval('JSON.stringify(Object.keys(GIFTS))'))))
        print('collections on Fragment that the game does not have:', ', '.join(fresh) or 'none')
        if len(far) > 10:
            bad.append('many collections are far from Fragment')
    except (OSError, ValueError, KeyError) as e:
        print('Fragment list:', type(e).__name__)

    looks = json.loads(js.eval('''JSON.stringify((() => { const o = [], add = (w, id, m, k) => { if (m) o.push([w, id, m, k, seen(id, m), times(id, m, k)]); };
      for (const c of CASES) { for (const [m, k] of c.mono || []) add(c.id, c.face, m, k); if (c.top) add(c.id, c.face, ...c.top); }
      for (const id in THEMES) for (const x of THEMES[id].list) if (x[0]) add(id, ...x); for (const x of RARE) add('upgrade', ...x); return o; })())'''))
    unsold, high = [x for x in looks if not x[4]], [x for x in looks if x[4] and x[5] != max(1, x[4])]
    print(f'\nprizes with a look: {len(looks)}, without any offer: {len(unsold)}, with one very high offer that does not count: {len(high)}')
    for w, id_, m, k, now, _ in unsold:
        print(f'  no offer: {w}, {id_} {m}, counts {k} x the collection')
    for w, id_, m, k, now, _ in high:
        print(f'  too high: {w}, {id_} {m}, market {now:.1f} x, counts {k} x')

    cases = json.loads(js.eval('JSON.stringify(CASES.filter(c => c.price || c.off).map(c => ({ id: c.id, name: c.en, off: !!c.off, price: c.price, pr: c.prizes.map(x => [x.id, x.lk ? x.lk[0] : "", x.nm || "", x.v, x.p]) })))'))
    shown = [c for c in cases if not c['off']]
    for c in cases:
        c['win'], c['back'] = sum(x[4] for x in c['pr'] if x[3] > c['price']), sum(x[3] * x[4] for x in c['pr']) / max(1, c['price'])
    low, top = files['settings']['cases']['winShare'] * .9 - .1, files['settings']['cases']['maxReturn'] * 100 + .1
    wrong = [c['id'] for c in shown if not low <= c['win'] <= files['settings']['cases']['winShare'] + .1 or c['back'] > top]
    print(f"\ncases: {len(cases)}, hidden {len(cases) - len(shown)}, chance to win the price back {min(c['win'] for c in shown):.1f} to {max(c['win'] for c in shown):.1f}%, return {min(c['back'] for c in shown):.1f} to {max(c['back'] for c in shown):.1f}%")
    on = files['settings']['cases']['on']
    if not on:
        print('the cases are switched off (cases.on in settings.json), so nothing about them has to be changed')
    if wrong and on:
        bad.append('chances or return out of the limits: ' + ', '.join(wrong))
    for c in cases:
        if c['off'] and on:
            print(f"  hidden: {c['id']} ({c['name']}), price {c['price']}, win {c['win']:.1f}%, return {c['back']:.1f}%, prizes " + ', '.join(f"{(x[2] or x[1] or x[0] or 'Stars')} {x[3]}" for x in c['pr']))
    if on and len(cases) - len(shown) > 45:
        bad.append('many cases are hidden')
    print('\nLOOK HERE: ' + '; '.join(bad) if bad else '\nOK')


try:
    main()
    code = 0
except Exception:
    traceback.print_exc(file=sys.stdout)
    print('\nLOOK HERE: the check itself failed')
    code = 1
sys.stdout.flush()
os._exit(code)                                             # the engine of the rules keeps a thread that would never end

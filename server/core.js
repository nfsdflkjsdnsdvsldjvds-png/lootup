/* Made by tools/core.py from scripts/game.js and tools/rules.js, don't edit. The prices, prizes and chances of MathUP, the same lines the page runs */
'use strict';
const window = { LOOTUP_CONFIG: {}, LOOTUP_DATA: globalThis.DATA }, crypto = {};   // DATA: the files from assets/data/, game.py puts them in
class TextEncoder { encode(s) { return Uint8Array.from(unescape(encodeURIComponent(String(s))), c => c.charCodeAt(0)); } }
class TextDecoder { decode(b) { return decodeURIComponent(escape(String.fromCharCode(...b))); } }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const btoa = s => { let o = ''; for (let i = 0; i < s.length; i += 3) { const n = s.charCodeAt(i) << 16 | (s.charCodeAt(i + 1) || 0) << 8 | (s.charCodeAt(i + 2) || 0); o += B64[n >> 18] + B64[n >> 12 & 63] + (i + 1 < s.length ? B64[n >> 6 & 63] : '=') + (i + 2 < s.length ? B64[n & 63] : '='); } return o; };
const atob = s => { let o = '', n = 0, k = 0; for (const c of s.replace(/=+$/, '')) { const v = B64.indexOf(c); if (v < 0) throw new Error('base64'); n = n << 6 | v; k += 6; if (k >= 8) { k -= 8; o += String.fromCharCode(n >> k & 255); } } return o; };
let S;
const meId = () => S.me;
const D = window.LOOTUP_DATA;
// A typing mistake in those files must not turn into wrong prices or chances: then neither the page nor the server starts
(function check() {
    const { settings: s, gifts: g, prices: p, cases: c } = D, bad = (where, what) => { throw new Error(`assets/data/${where}: ${what}`); };
    const at = (o, path) => path.split('.').reduce((x, k) => x == null ? x : x[k], o);
    const num = (o, file, path, lo, hi, whole) => { const v = at(o, path); if (typeof v !== 'number' || !(v >= lo && v <= hi) || whole && !Number.isInteger(v)) bad(file, `${path} must be a${whole ? ' whole' : ''} number from ${lo} to ${hi}, now it is ${JSON.stringify(v)}`); return v; };
    const S = (...a) => num(s, 'settings.json', ...a), list = (o, file, path, ok, what) => { const v = at(o, path); if (!Array.isArray(v) || !v.length || !v.every(ok)) bad(file, `${path} must be a list of ${what}`); return v; };
    const plus = x => typeof x === 'number' && x > 0 && isFinite(x);
    S('prices.starUsd', .0001, 10); S('prices.markup', 0, 1); S('prices.sellRate', .1, 1); S('topUp.brptPerStar', .01, 1000); S('topUp.promoBonus', 0, 50, true); S('topUp.gram.starUsd', .0001, 10); S('topUp.gram.stars', .01, 1e5);
    { const l = at(s, 'topUp.limits.stars'); if (!Array.isArray(l) || !(Number.isInteger(l[0]) && Number.isInteger(l[1]) && l[0] > 0 && l[1] > l[0])) bad('settings.json', 'topUp.limits.stars must be [smallest, largest]'); }
    if (typeof at(s, 'cases.on') !== 'boolean') bad('settings.json', 'cases.on must be true or false');
    S('cow.return', .5, .99); S('cow.maxX', 2, 1e4); list(s, 'settings.json', 'cow.ratios', x => plus(x) && x >= 1.05 && x <= 10, 'three ratios from 1.05 to 10'); if (s.cow.ratios.length !== 3) bad('settings.json', 'cow.ratios needs three values');
    S('rocket.return', .5, .99); S('rocket.curve', 1, 1000); S('rocket.maxX', 2, 1e4); S('rocket.maxWin', 100, 1e7); S('rocket.holdSeconds', .5, 60); list(s, 'settings.json', 'rocket.quickBets', x => Number.isInteger(x) && x > 0, 'three whole numbers'); list(s, 'settings.json', 'rocket.autos', x => plus(x) && x >= 1.01 && x <= s.rocket.maxX, 'three multipliers');
    { const b = at(s, 'rocket.bets'); if (!Array.isArray(b) || !(Number.isInteger(b[0]) && Number.isInteger(b[1]) && b[0] > 0 && b[1] >= b[0])) bad('settings.json', 'rocket.bets must be [smallest, largest]'); if (s.rocket.quickBets.length !== 3 || s.rocket.autos.length !== 3) bad('settings.json', 'rocket.quickBets and rocket.autos need three values each'); }
    S('cases.topPrize', 1.5, 100); S('cases.topChance', .01, 20); S('cases.winShare', 5, 90); S('cases.maxReturn', .1, .99); S('cases.averageReturn', .1, s.cases.maxReturn); S('cases.cheapReturn', .1, s.cases.maxReturn); S('cases.nftOnlyFrom', 0, 1e9); S('cases.pricedAt.coinUsd', .001, 1e5); S('cases.pricedAt.starUsd', .0001, 10);
    for (const k of ['winSteps', 'winWeights', 'lossSteps', 'brptSteps', 'cheapBrpt']) list(s, 'settings.json', 'cases.' + k, plus, 'numbers above 0');
    S('freeCase.needBrpt', 0, 1e9); S('freeCase.everyDays', .01, 365); S('freeCase.nftChance', .1, 100); list(s, 'settings.json', 'freeCase.brpt', x => Array.isArray(x) && plus(x[0]) && plus(x[1]), '[Stars, chance]');
    if (Math.abs(s.freeCase.brpt.reduce((n, x) => n + x[1], s.freeCase.nftChance) - 100) > 1e-6) bad('settings.json', 'the chances of freeCase must add up to 100');
    S('upgrade.rate', .1, .99); S('upgrade.fade', 0, .9); S('upgrade.maxChance', 1, 95); S('upgrade.minChance', .001, 1); S('upgrade.maxNfts', 1, 50, true); list(s, 'settings.json', 'upgrade.quickButtons', plus, 'six numbers above 0'); list(s, 'settings.json', 'upgrade.multipliers', plus, 'two numbers above 0');
    if (s.upgrade.quickButtons.length !== 6 || s.upgrade.multipliers.length !== 2) bad('settings.json', 'upgrade.quickButtons needs six numbers and upgrade.multipliers two');
    list(s, 'settings.json', 'levels', (x, i, all) => Array.isArray(x) && plus(x[0]) && x[1] >= 0 && (!i || x[0] > all[i - 1][0] && x[1] > all[i - 1][1]), '[level, Stars], from low to high'); if (s.levels[0][1] !== 0) bad('settings.json', 'the first level must start at 0');
    if (!s.levels.some(x => x[0] === S('ownCases.fromLevel', 1, 1e6))) bad('settings.json', 'ownCases.fromLevel must be one of the levels');
    list(s, 'settings.json', 'ownCases.nfts', plus, 'two numbers'); if (s.ownCases.nfts.length !== 2 || s.ownCases.nfts[0] > s.ownCases.nfts[1]) bad('settings.json', 'ownCases.nfts must be [fewest, most]');
    S('ownCases.perPlayer', 1, 100, true); S('rewards.friend', 0, .5); S('rewards.author', 0, .1); S('withdrawals.maxNfts', 1, 50, true); S('withdrawals.maxWaiting', 1, 50, true); S('history', 10, 500, true); S('times.upgrade.normal', 500, 60000); S('times.upgrade.fast', 500, 60000); S('times.case', 1500, 60000); S('casesShown', 1, 200, true); S('demo.balance', 0, 1e9, true);
    num(p, 'prices.json', 'coinUsd', .001, 1e5); if (!p.stars || !Object.values(p.stars).every(plus)) bad('prices.json', 'stars must be prices above 0');
    list(g, 'gifts.json', 'collections', x => Array.isArray(x) && typeof x[0] === 'string' && plus(x[2]), '[name, how many exist, price, older price]'); for (const k of ['backdrops', 'black']) list(g, 'gifts.json', k, x => Array.isArray(x) && x.length === 3 && x.every(y => typeof y === 'string'), '[name, color, color]');
    const ids = new Set(g.collections.map(x => x[0].toLowerCase().replace(/[^a-z]/g, ''))), known = (id, where) => { if (!ids.has(id)) bad(where, `there is no gift "${id}" in gifts.json`); };
    for (const id of ids) if (!Array.isArray(g.models && g.models[id]) || !g.models[id].length) bad('gifts.json', `models of "${id}" are missing`);
    for (const id of ids) if (typeof (p.models || {})[id] !== 'string' || !p.models[id]) bad('prices.json', `models: "${id}" needs the name of a model`);
    g.rareModels.forEach(x => { known(x[0], 'gifts.json, rareModels'); if (!plus(x[2])) bad('gifts.json', 'rareModels: the third value is a price multiple'); }); Object.keys(p.stars).forEach(id => known(id, 'prices.json'));
    s.demo.gifts.forEach(x => known(x.id, 'settings.json, demo'));
    const all = [c.free, ...c.cases, ...c.single, ...c.cheap], seen = new Set();
    for (const x of all) { const id = x.id || x.face; if (seen.has(id)) bad('cases.json', `"${id}" is there twice`); seen.add(id); if (!c.colors[x.box] || !c.glow[x.box]) bad('cases.json', `"${id}": there is no trunk "${x.box}"`); if (!x.en || !x.ru) bad('cases.json', `"${id}" needs a name in en and ru`); if (x.face) known(x.face, `cases.json, "${id}"`); (x.cheap || []).forEach(i => known(i, `cases.json, "${id}"`)); (x.mono || []).forEach(m => { if (!plus(m[1]) || m[0] && m[0][0] === '*' && ![...g.black, ...g.backdrops].some(b => '*' + b[0] === m[0])) bad('cases.json', `"${id}": check ${JSON.stringify(m)}`); }); if (x !== c.free && !plus(x.price)) bad('cases.json', `"${id}" needs a price`); }
    for (const id in c.themes) { if (!seen.has(id)) bad('cases.json', `the theme "${id}" has no case`); c.themes[id].list.forEach(x => { if (x[0]) known(x[0], `cases.json, theme "${id}"`); if (!plus(x[2])) bad('cases.json', `theme "${id}": the third value is a price multiple`); }); }
})();
const NFTS = D.gifts.collections;
// Snapshot of 24 Dec 2026, replaced by the live file below when it loads
const MARKET = { date: D.prices.date, usd: D.prices.coinUsd };
// Lowest prices in Stars, seen on the date below. Fresher ones come from the market server while the game is open
const MARKET_SEEN = { date: D.prices.seen, stars: D.prices.stars };
const LIVE_URL = D.settings.links.coinPrice;
const STAR_USD = D.settings.prices.starUsd;   // what the bot itself gets for one Star. Players pay about 0.015, so prices counted at that rate would eat the whole margin
const MARKUP = D.settings.prices.markup;        // the shop sells NFTs this much above the market. (1 + MARKUP) * SELL_RATE is 1, so everywhere else an NFT counts exactly what it costs on the market
const SELL_RATE = D.settings.prices.sellRate;      // everywhere else an NFT is shown at the price it sells for: 90% of the shop price
let DAYKEY = '', SKEW = 0;   // the server's day and how far this device's clock is from the server's
const today = () => DAYKEY || new Date().toISOString().slice(0, 10);
// What an NFT is worth in cases, items and upgrades: the Stars that, withdrawn from the bot at STAR_USD, buy the TON it costs on the market. Rounded up, so they are enough
const saleOf = market => Math.max(1, Math.ceil(market * (1 + MARKUP) * SELL_RATE - 1e-3));
const GIFTS = {};
for (const [nm, sup, gram, old] of NFTS) GIFTS[nm.toLowerCase().replace(/[^a-z]/g, '')] = { en: nm, ru: nm, sup, gram, old, v: 0 };
// Prices of the open list turned into market prices. A collection the market has not answered for yet moves by the same share as the others
function useMarket(live, none) {
    const inGram = v => v * STAR_USD / MARKET.usd, moves = [];
    for (const id in GIFTS) { const g = GIFTS[id]; g.list = g.list || g.gram; if (live[id] > 0) moves.push(inGram(live[id]) / g.list); }
    const mid = moves.length > 19 ? moves.sort((a, b) => a - b)[moves.length >> 1] : 1;
    for (const id in GIFTS) { const g = GIFTS[id]; g.gram = live[id] > 0 ? inGram(live[id]) : g.list * mid; g.none = (none || []).includes(id); }   // a price in Stars stays exactly that many Stars
}
useMarket(MARKET_SEEN.stars);
// Every prize names its exact model: the one of the cheapest offer, because its price is the price of that very offer. The server knows it (WHO),
// before that the cheapest model of the last look counts. look: '' the collection, '*Black' a backdrop, '#Paw' a symbol
let WHO = {};
const whose = (id, look = '') => (WHO[id] || {})[look] || (look ? '' : D.prices.models[id] || LOOKS[id][0]);
const withModel = c => { for (const x of c.prizes || []) if (x.id && !x.lk) { x.lk = [whose(x.id), hashOf(x.id + c.id) % ORDINARY]; x.any = true; } };   // any: the price of the collection, no look of its own
let ORDER = [];
function reprice() {
    price();
    CASES.forEach(withModel);
}
function price() {
    for (const id in GIFTS) { const g = GIFTS[id]; g.market = g.gram * MARKET.usd / STAR_USD; g.full = Math.max(1, Math.round(g.market * (1 + MARKUP))); g.v = saleOf(g.market); }
    ORDER = Object.keys(GIFTS).filter(id => !GIFTS[id].none).sort((x, y) => GIFTS[x].v - GIFTS[y].v || (GIFTS[x].en < GIFTS[y].en ? -1 : 1));
    // A case always costs a quarter of its best prize, so its price follows the market together with the prizes
    const k = MARKET.usd / D.settings.cases.pricedAt.coinUsd * D.settings.cases.pricedAt.starUsd / STAR_USD * SELL_RATE, taken = [];
    for (const c of CASES) if (c.price && !c.mono && !c.cheap && !THEMES[c.id]) {
        c.base = c.base || c.price;
        const want = c.base * k * TOP_X, V = id => GIFTS[id].v;
        if (c.top) c.best = { id: c.face, v: worth(c.face, times(c.face, ...c.top)), p: 0, k: times(c.face, ...c.top), lk: [c.top[0], hashOf(c.id) % ORDINARY] };
        else {
            const free = ORDER.filter(id => !NO_ART.includes(id) && !taken.includes(V(id)) && Math.abs(V(id) / want - 1) < .15), id = near(free.length ? free : ORDER, want);
            taken.push(V(id)); c.best = { id, v: V(id), p: 0 };
        }
        c.price = quarter(c.best.v);
    }
    for (const c of CASES) {
        // An NFT that nobody sells on Getgems now is never a prize, and a case with it on the front waits until it is on sale again
        if (c.mono) { monoPrizes(c); if (GIFTS[c.face].none) c.off = true; continue; }
        if (c.cheap) { cheapPrizes(c); continue; }
        if (THEMES[c.id]) { themePrizes(c); continue; }
        if (c.price) { c.prizes = ladder(c); if (GIFTS[c.face].none) c.off = true; continue; }
        c.face = ORDER[0];
        c.prizes = [{ id: c.face, v: GIFTS[c.face].v, p: DAILY_NFT }].concat(DAILY_STARS.map(([v, p]) => ({ id: null, v, p })));
    }
}
// The price of a gift in a certain model or on a certain backdrop
// How many times dearer than the collection's cheapest NFT a model, a "*backdrop" or a "#symbol" is. The server looks at the market every hour (KS).
// Until it has, and for looks nobody sells now, the number from the data files (k) counts.
// More than three times k counts only when a second offer confirms it (KS[id].ok): one seller can ask any price
let KS = {};
const traitOf = m => m[0] === '*' ? 'b' : m[0] === '#' ? 's' : 'm', bare = m => traitOf(m) === 'm' ? m : m.slice(1);
const seen = (id, m) => m && ((KS[id] || {})[traitOf(m)] || {})[bare(m)] || 0;
const times = (id, m, k) => { const now = seen(id, m); return now > 0 && (now <= k * 3 || (KS[id].ok || []).includes(m)) ? Math.max(1, now) : k; };
const worth = (id, k = 1) => saleOf(GIFTS[id].market * k);
const hashOf = s => [...s].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
const near = (list, v) => list.reduce((a, id) => !a || Math.abs(Math.log(GIFTS[id].v / v)) < Math.abs(Math.log(GIFTS[a].v / v)) ? id : a, null);
// Rounded down, so the best prize is never less than four prices
const quarter = v => { const x = v / TOP_X, step = x < 2000 ? 10 : x < 10000 ? 50 : 100; return Math.max(step, Math.floor(x / step) * step); };
function monoPrizes(c) {
    const now = c.mono.map(([m, k]) => [m, m ? times(c.face, m, k) : k]), all = LOOKS[c.face], used = new Set();
    const plainModel = (now.filter(m => m[0] && traitOf(m[0]) === 'm').sort((a, b) => a[1] - b[1])[0] || [])[0];
    c.trait = now.some(m => m[0] && m[0][0] === '#') ? 's' : now.some(m => m[0] && m[0][0] === '*') && !plainModel ? 'b' : 'm';
    c.price = quarter(worth(c.face, Math.max(...now.map(m => m[0] ? m[1] : 0))));
    c.prizes = now.map(([m, k]) => {
        if (!m) return { id: null, v: Math.round(c.price * k), p: 0 };
        if (c.trait !== 'm') {
            let at = hashOf(m + c.id) % all.length; while (used.has(at) && used.size < all.length) at = (at + 1) % all.length;   // every prize of the case is another model
            used.add(at); const kind = traitOf(m), model = whose(c.face, m) || all[at], b = kind === 'b' ? BACKDROPS.findIndex(x => x[0] === bare(m)) : hashOf(c.id + m) % ORDINARY;
            return { id: c.face, v: worth(c.face, k), p: 0, k, lk: kind === 's' ? [model, b, bare(m)] : [model, b], nm: bare(m), dark: b >= ORDINARY };
        }
        const dark = m[0] === '*' ? BACKDROPS.findIndex(b => b[0] === m.slice(1)) : -1;
        return { id: c.face, v: worth(c.face, k), p: 0, k, lk: dark < 0 ? [m, hashOf(m + c.id) % ORDINARY] : [whose(c.face, m) || plainModel, dark], dark: dark >= 0 };
    }).sort((a, b) => b.v - a.v);
    setOdds(c);
    c.flk = c.prizes[0].lk;
}
function cheapPrizes(c) {
    const sold = c.cheap.filter(id => !GIFTS[id].none), dear = Math.max(...(sold.length ? sold : c.cheap).map(id => GIFTS[id].v));
    c.base = c.base || c.price;
    c.price = Math.min(c.base, Math.max(5, Math.floor(dear / TOP_X / 5) * 5));
    c.prizes = (sold.length ? sold : c.cheap).map(id => ({ id, v: GIFTS[id].v, p: 0 })).concat(CHEAP_STARS.map(k => ({ id: null, v: Math.max(1, Math.round(c.price * k)), p: 0 }))).sort((a, b) => b.v - a.v);
    c.face = (c.prizes.find(x => x.id && !NO_ART.includes(x.id)) || c.prizes[0]).id;
    setOdds(c);
    if (c.prizes[0].v < c.price * TOP_X || !sold.length) c.off = true;
}
// Upgrades also offer rare models at their real prices, so there is a fitting prize for every stake and no holes between two NFTs
const RARE = D.gifts.rareModels;
let AIMS = [];   // every upgrade prize by price: { key, id, v } and, for a rare model, its name and price multiple
// Players see the model and the collection, and a backdrop only when it is Black or Onyx Black. So a prize that is dear because of another backdrop or a symbol isn't offered
const shownLook = m => traitOf(m) === 'm' || BACKDROPS.findIndex(b => b[0] === bare(m)) >= ORDINARY;
const setAims = () => { AIMS = ORDER.map(id => ({ key: id, id, v: GIFTS[id].v })).concat(RARE.map(([id, m, k], i) => ({ key: '~' + i, id, m, k: times(id, m, k), v: worth(id, times(id, m, k)) })).filter(a => !GIFTS[a.id].none && shownLook(a.m))).sort((a, b) => a.v - b.v); };
const aimOf = key => AIMS.find(a => a.key === key);
// The exact model and backdrop a win pays out
const aimLook = a => {
    if (!a.m) return offer(a.id);
    const b = hash(a.key + today() + S.stats.ups) % ORDINARY, kind = traitOf(a.m); if (kind === 'm') return [a.m, b];
    const model = LOOKS[a.id][hash(a.key + 'm' + today() + S.stats.ups) % LOOKS[a.id].length];
    return kind === 's' ? [model, b, bare(a.m)] : [model, BACKDROPS.findIndex(x => x[0] === bare(a.m))];
};
function themePrizes(c) {
    const all = THEMES[c.id].list, sold = all.filter(x => !x[0] || !GIFTS[x[0]].none), few = sold.filter(x => x[0]).length < 4, list = few ? all : sold, K = x => times(x[0], x[1], x[2]), V = x => worth(x[0], K(x));
    c.price = quarter(Math.max(...list.filter(x => x[0]).map(V)));
    c.prizes = list.map(x => !x[0] ? { id: null, v: Math.round(c.price * x[2]), p: 0 } : x[1] ? { id: x[0], v: V(x), p: 0, k: K(x), lk: [x[1], hashOf(x[1] + c.id) % ORDINARY] } : { id: x[0], v: V(x), p: 0 }).sort((a, b) => b.v - a.v);
    setOdds(c);
    if (few || GIFTS[c.face].none) c.off = true;
}
// NFT pictures: a public set of drawings, a second server as backup, then a plain tile with the name
const ART = 'https://api.changes.tg/';
const REPO = ['https://cdn.jsdelivr.net/gh/', 'https://raw.githubusercontent.com/'].map((h, i) => h + 'ssamy2/TG_Photos' + (i ? '/' : '@') + 'af66c9bed144e581241bc95635b42eb86f108fd2/');
// Your own picture files, used before everything else: put plushpepe.webp, toybear.webp and so on in a folder and write 'nft/' here
const PICTURES = '';

/* How a paid case is built
   - The best prize costs four times the case. The price is worked out from that prize, not the other way round.
   - Everything above the price together has a 40% chance (36% at least, where the prizes don't fit otherwise), everything below it 60%. The dearer the prize, the rarer it is.
   - Cheap cases (CHEAP) give back 83%, and there most of the winning side beyond the smallest win goes to NFTs, see cheapWin.
   - On average a case gives back 80% of its price, counted in what the prizes sell for. That leaves the bot about 15% even if every NFT is withdrawn.
   - The chances are fixed. They don't change after wins or losses, and the same ones decide the result.
   - In cases under 1 000 a low step without a fitting NFT is plain Stars. */
const TOP_X = D.settings.cases.topPrize;             // best prize = price x 4
// No backup picture exists for these, so cases skip them
const NO_ART = D.gifts.noPicture;
const TOP_ODDS = D.settings.cases.topChance;      // its chance before rounding, in percent
const PAYBACK = D.settings.cases.winShare;        // percent of openings where the prize sells for more than the case costs
const SHOW_ODDS = true;    // the drop chance under every prize
const RETURN = D.settings.cases.averageReturn;       // what a case returns on average, counted in selling prices. Lower it for a bigger profit
const MAX_RETURN = D.settings.cases.maxReturn;  // a case that would return more than this is hidden: an NFT costs the bot what it counts here, and friends and promo codes take up to 10% more
const WIN_AT = D.settings.cases.winSteps;
const WIN_ODDS = D.settings.cases.winWeights;
const LOSS_AT = D.settings.cases.lossSteps;
const STARS_AT = D.settings.cases.brptSteps;   // the only steps that may pay plain Stars
const NFT_ONLY = D.settings.cases.nftOnlyFrom;
// Splits total between the weights in tenths of a percent, so the sum is exact
function share(weights, total) {
    const sum = weights.reduce((a, b) => a + b, 0), out = weights.map(w => Math.max(1, Math.round(w / sum * total * 10)));
    out[out.indexOf(Math.max(...out))] += Math.round(total * 10) - out.reduce((a, b) => a + b, 0);
    return out.map(x => x / 10);
}
// Finds the chances of a case: first how steeply the winning side falls, then how steeply the losing side does, until the case returns what RETURN says
// The winning side normally has PAYBACK percent. Where its prizes are so dear that the case would pay out too much, or only the smallest prizes were left
// for the rest, it gets a slightly smaller share, never less than 90% of PAYBACK. A case that would still pay out more than MAX_RETURN is hidden
function setOdds(c) {
    let least = Infinity, kept = null;
    for (const part of [1, .95, .9]) {
        tryOdds(c, Math.round(PAYBACK * part));
        const small = c.prizes.filter(x => !x.id).reduce((n, x) => n + x.p, 0), back = c.prizes.reduce((n, x) => n + x.v * x.p, 0) / c.price / 100;
        const miss = (c.off ? 100 : 0) + Math.max(0, Math.abs(back - returnOf(c)) - .02) * 10 + (c.trait === 'b' || c.trait === 's' ? Math.max(0, small - 35) / 100 : 0);
        if (miss < least) { least = miss; kept = [c.off, c.prizes.map(x => x.p)]; }
        if (!miss) return;
    }
    c.off = kept[0]; c.prizes.forEach((x, i) => { x.p = kept[1][i]; });
}
// The winning side of a cheap case: as much as possible goes to the NFTs. Stars worth more than the smallest win drop just as often as the prize above them,
// so a dearer prize still never drops more often than a cheaper one, and all the rest is the smallest win. up: from cheap to dear, room: what this side may return
function cheapWin(c, up, pay, room) {
    const nfts = up.filter(x => x.id), low = nfts.length ? nfts[0].v : 1, weight = [];
    for (let i = up.length - 1; i > 0; i--) weight[i] = Math.max(weight[i + 1] || 0, up[i].id ? Math.pow(low / up[i].v, 3) : 0, .05);
    const at = t => { const p = up.map((_, i) => i ? Math.max(1, Math.floor(weight[i] * t * 10)) / 10 : 0); p[0] = Math.round((pay - p.reduce((a, b) => a + b, 0)) * 10) / 10; return p; };
    const fits = p => p[0] >= p[1] && up.reduce((n, x, i) => n + x.v / c.price * p[i], 0) <= room;
    let t = 0; while (t < pay && fits(at(t + .02))) t += .02;
    return at(t);
}
function tryOdds(c, pay) {
    const up = c.prizes.filter(x => x.v > c.price).sort((a, b) => a.v - b.v), down = c.prizes.filter(x => x.v <= c.price).sort((a, b) => b.v - a.v);
    const sumOf = (list, p) => list.reduce((n, x, i) => n + x.v / c.price * p[i], 0), lossAt = q => share(down.map((_, i) => Math.pow(q, i)), 100 - pay);
    const winAt = s => share(up.map((_, i) => i === up.length - 1 ? TOP_ODDS * Math.pow(.6, s - 1) : Math.pow(WIN_ODDS[i] || .3, s)), pay), goal = returnOf(c) * 100;
    const hi = sumOf(down, lossAt(1.02)), lo = sumOf(down, lossAt(2.4));
    let s = 1, win = winAt(1);
    if (c.cheap && up.length > 1) win = cheapWin(c, up, pay, goal - lo);
    else for (let i = 0; i < 80; i++) { const need = goal - sumOf(up, win); if (need < lo) s += .05; else if (need > hi) s -= .02; else break; if (s < .2) break; win = winAt(s); }
    let a = 1, b = 6, need = goal - sumOf(up, win);
    for (let i = 0; i < 40; i++) { const q = (a + b) / 2; sumOf(down, down.map((_, k) => Math.pow(q, k)).map((w, _, all) => w / all.reduce((x, y) => x + y, 0) * (100 - pay))) > need ? a = q : b = q; }
    const loss = lossAt(a);
    up.forEach((x, i) => { x.p = win[i]; }); down.forEach((x, i) => { x.p = loss[i]; });
    // Tenths of a percent are coarse, so the last crumbs move between two losing prizes. A dearer prize never gets more often than a cheaper one
    const back = () => c.prizes.reduce((n, x) => n + x.v * x.p, 0) / c.price;
    for (let step = 0; step < 60; step++) {
        const off = back() - goal; let pick = null, least = Math.abs(off) - .002;
        for (let i = 0; i < down.length; i++) for (let k = 0; k < down.length; k++) if (i !== k) {   // .1% goes from i to k
            const p = down.map((x, n) => Math.round(x.p * 10) + (n === k) - (n === i)), rest = Math.abs(off + (down[k].v - down[i].v) / c.price * .1);
            if (rest < least && p.every((x, n) => x >= 1 && (!n || x >= p[n - 1]))) { least = rest; pick = p; }
        }
        if (!pick) break;
        down.forEach((x, n) => { x.p = pick[n] / 10; });
    }
    c.off = !up.length || !down.length || !(back() <= MAX_RETURN * 100);   // without a prize on both sides of the price the chances don't add up to 100
    // if the market ever moves so far that a case would pay out too much, it is hidden until prices settle
}
// Every prize is the NFT whose price is closest to its step. With coins on, a low step that no NFT fits pays plain Stars
function steps(c, coins) {
    const V = id => GIFTS[id].v, end = c.best.v, marks = LOSS_AT.slice().reverse().concat(WIN_AT).map(m => c.price * m);
    const f = c.best.id === c.face && !c.best.k ? 0 : V(c.face), at = f ? marks.reduce((a, x) => (x > c.price) === (f > c.price) && Math.abs(x - f) < Math.abs(a - f) ? x : a, Infinity) : 0;
    let seed = 7; for (const ch of c.face) seed = (seed * 33 + ch.charCodeAt(0)) >>> 0;
    const out = [c.best]; let last = 0;
    for (const x of marks) {
        let id = f && x === at ? c.face : null;
        if (!id) {
            const ok = ORDER.filter(k => !NO_ART.includes(k) && k !== c.face && k !== c.best.id && V(k) > last * 1.02 && V(k) < end * .97 && (x > c.price ? V(k) > c.price * 1.03 : V(k) < c.price * .97) && (!f || (x < at ? V(k) < f * .98 : V(k) > f * 1.02)) && Math.abs(V(k) - x) <= (coins && x < c.price ? c.price * .06 : x * .12));
            if (!ok.length) { if (coins && STARS_AT.some(m => Math.abs(c.price * m - x) < .01)) out.push({ id: null, v: Math.round(x), p: 0 }); continue; }
            const best = Math.min(...ok.map(k => Math.abs(V(k) - x))), close = ok.filter(k => Math.abs(V(k) - x) <= best + c.price * .01);
            id = close[(seed = (seed * 1103515245 + 12345) >>> 0) % close.length];
        }
        last = V(id); out.push({ id, v: last, p: 0 });
    }
    return out.sort((a, b) => b.v - a.v);
}
function ladder(c) {
    const fits = coins => { c.prizes = steps(c, coins); setOdds(c); return c.prizes.filter(x => x.v <= c.price).length > 1 && c.prizes.reduce((n, x) => n + x.v * x.p, 0) / c.price <= RETURN * 100 + .5; };
    if (c.price < NFT_ONLY || !fits(false)) fits(true);
    return c.prizes;
}
const GLOW = D.cases.glow;
// NFT on the front, rough price (the exact one is a quarter of the best prize), trunk, colour turn in degrees, names, and for dear cases a rare model as the best prize with its price in multiples of the collection's lowest
// The free case: chance of the cheapest NFT, then Stars and their chances. All together 100.
// It opens once every FREE_TIME, and only for players who topped up FREE_DEP Stars in total or any NFT
const FREE_DEP = D.settings.freeCase.needBrpt, FREE_TIME = D.settings.freeCase.everyDays * 864e5;
const DAILY_NFT = D.settings.freeCase.nftChance;
const DAILY_STARS = D.settings.freeCase.brpt;
// Themed cases: every NFT inside shows what the case is named after, whatever collection it comes from.
// [gift, model, price as a multiple of the collection's lowest]. No model means any model, null as the gift means Stars (a share of the case price).
// Every picture was checked by eye. Prices of models: github.com/ssamy2/TG_Photos, 17 Dec 2026
const THEMES = D.cases.themes;
// Cases with one collection: the same gift in different models, plus Black and Onyx Black backdrops. Black is the best prize.
// [model, price as a multiple of the collection's lowest price]. A star means a common model on that backdrop, null means Stars (a share of the case price).
// Prices of models and backdrops: github.com/ssamy2/TG_Photos, 17 Dec 2026
// Cheap cases: a fixed price, a few NFTs as rare prizes, and Stars for the rest, because no NFT on the market costs this little
const CHEAP_STARS = D.settings.cases.cheapBrpt;
const CHEAP_RETURN = D.settings.cases.cheapReturn;   // what a cheap case returns on average, instead of RETURN
const returnOf = c => c.cheap ? CHEAP_RETURN : RETURN;
const CHEAP = D.cases.cheap;
const MONO = D.cases.single;
const CASES = [D.cases.free].concat(D.cases.cases.map(c => ({ id: c.face, ...c })), MONO, CHEAP);
const LOOKS = D.gifts.models;
// Ordinary backdrops: [name, centre colour, edge colour]
const BACKDROPS = D.gifts.backdrops;
const ORDINARY = BACKDROPS.length;
BACKDROPS.push(...D.gifts.black);
// Promo codes for top-ups: code and bonus in percent. Each works once per player
// Market server (server/server.py, set its address as giftApi in config.js). Its prices come from Getgems or Telegram Market:
//   /?gift=PlushPepe-1 -> model, backdrop and symbol     /prices -> the lowest price of every collection
// Without it an NFT counts at the lowest price of its collection
const CFG = window.LOOTUP_CONFIG || {}, link = x => typeof x === 'string' && /^https:\/\/\S+$/.test(x.trim()) ? x.trim() : '';   // config.js next to this page
const GIFT_API = link(CFG.giftApi).split('?')[0].replace(/\/+$/, '');
const PROMO_BONUS = D.settings.topUp.promoBonus;   // percent, the same for every code
// Bloggers' codes are listed in config.js: promoCodes: ['LOOT5', 'ANNA']
const PROMO = Object.fromEntries((Array.isArray(CFG.promoCodes) ? CFG.promoCodes : ['LOOT5']).map(c => String(c).trim().toUpperCase()).filter(c => /^[A-Z0-9А-ЯЁІЇЄҐ_-]{2,20}$/.test(c)).map(c => [c, PROMO_BONUS]));
const STAR_RATE = D.settings.topUp.brptPerStar;   // Stars for 1 Telegram Star
const LIMITS = D.settings.topUp.limits;   // smallest and largest top-up, in Stars
// The bot keeps 5% on the smallest chances and a little more as the chance grows, up to 13% at 80%. The wheel always shows the real chance
const UPGRADE_RATE = D.settings.upgrade.rate, UPGRADE_FADE = D.settings.upgrade.fade;
const chanceOf = (power, v) => { const q = power / v; return Math.min(MAX_CHANCE, 100 * UPGRADE_RATE * q / (1 + UPGRADE_FADE * q)); };
const powerFor = (ch, v) => v * ch / (100 * UPGRADE_RATE - UPGRADE_FADE * ch);   // the same rule backwards: the stake a chance needs
const MAX_CHANCE = D.settings.upgrade.maxChance;
// Demo mode, /luck of an admin: S.luck is by how many percent the chances of this account are higher. Only a stake that is all free Stars counts, and what it wins can't be withdrawn.
// The page always shows the raised chance, because that is the one the server plays with, and the badge at the top says that the mode is on
const LUCK_TOP = 95, luckOf = free => free && S.luck ? 1 + S.luck / 100 : 1;
const allFree = (stars, gs) => gs.every(g => g.f) && (!stars || S.balance - S.free <= 0);      // paid Stars are spent first
const MIN_CHANCE = D.settings.upgrade.minChance;
const CASES_ON = D.settings.cases.on;             // the cases are switched off: nobody sees or opens one. true brings them back, but the bot no longer checks players' own cases
/* The rocket. The stake goes up with it, and the player has to take the money before it is gone.
   - Its height is a quadratic function of the time: y = 1 + x² / 16, x in seconds. y is the multiplier: 2 after 4 seconds, 10 after 12.
   - Where it is gone is decided before the start by the same kind of number as everywhere else: 0.95 / (1 - number), down to two digits. So it gets to y or higher in 95% / y of all flights,
     and on average 95% of the stakes come back, whatever multiplier a player waits for.
   - The server counts the time. What counts is the moment when it gets the request. */
const ROCKET = D.settings.rocket;
const heightAt = ms => 1 + Math.pow(Math.max(0, ms) / 1000, 2) / ROCKET.curve;
const timeOf = y => Math.sqrt(Math.max(0, y - 1) * ROCKET.curve) * 1000;
const goneAt = (x, k = 1) => { const y = Math.floor(ROCKET.return * k / (1 - x) * 100) / 100; return y < 1.01 ? 1 : Math.min(y, 1e6); };
const digits = y => Math.floor(y * 100 + 1e-6) / 100;
// A stake is Stars or NFTs. NFTs count with their price and may be worth more than the largest stake in Stars, so the winnings have a limit too: a dear stake reaches it at a lower multiplier
const MAX_GIFTS = ROCKET.maxWin / 2, capOf = bet => Math.floor(ROCKET.maxWin / bet * 100 + 1e-6) / 100;
const goalOf = f => Math.min(f.auto || ROCKET.maxX, ROCKET.maxX, capOf(f.bet));   // here the money is taken by itself
// How a flight has ended by now, null while it goes on. out: the player takes the money at this moment
function flightNow(f, now, out) {
    const y = digits(heightAt(now - f.at)), goal = goalOf(f);
    if (goal <= f.gone && y >= goal) return { won: true, y: goal };
    if (y > f.gone) return { won: false, y: 0 };
    return out ? { won: true, y } : null;
}
const flightEnd = f => f.at + (goalOf(f) <= f.gone ? timeOf(goalOf(f)) : timeOf(f.gone + .01)) + 5;
const paysOut = (bet, y) => Math.floor(bet * y + 1e-6);
// What a stake has grown to is paid as an NFT and the rest in Stars. Every holdSeconds the dearest NFT it is enough for comes up and stays until the next one, meanwhile the Stars on top grow.
// All of them are chosen at the start, so the page shows exactly what the server pays, whatever prices do in between. null: not enough for any NFT yet
const HOLD = ROCKET.holdSeconds * 1000;
const bestFor = has => { let a = null; for (const x of AIMS) if (x.v <= has) a = x; else break; return a && { id: a.id, lk: aimLook(a), k: a.k || 1, v: a.v }; };
const prizesOf = (bet, auto) => Array.from({ length: Math.floor((timeOf(goalOf({ bet, auto })) + 1) / HOLD) + 1 }, (_, i) => bestFor(paysOut(bet, digits(heightAt(i * HOLD)))));
const prizeAt = (f, y) => (f.prizes || [])[Math.floor((timeOf(y) + 1) / HOLD)] || null;
/* The cow. It goes step by step, and the multiplier is a geometric progression: q after the first step, q² after the second, qⁿ after n steps. The player chooses q.
   - After every step the player takes the money or goes on. The same number as everywhere decides before the first step how far the cow gets: as long as qⁿ is not more than 0.95 / (1 - number).
     So n steps come off in 95% / qⁿ of all walks, every step after the first one with the chance 1 / q, and on average 95% of the stakes come back, whenever a player stops.
   - The winnings are an NFT and Stars on top, like with the rocket. Stakes are the same too. */
const COW = D.settings.cow;
const term = (q, n) => digits(Math.pow(q, n));
const lastStep = (q, bet = ROCKET.bets[0]) => { let n = 0; while (Math.pow(q, n + 1) <= Math.min(COW.maxX, ROCKET.maxWin / bet)) n++; return n; };      // here the money is taken by itself
const safeSteps = (q, x, bet, k = 1) => { const far = COW.return * k / (1 - x), top = lastStep(q, bet); let n = 0; while (n < top && Math.pow(q, n + 1) <= far) n++; return n; };
const stepPrizes = (bet, q) => Array.from({ length: lastStep(q, bet) + 1 }, (_, n) => n ? bestFor(paysOut(bet, term(q, n))) : null);
// 'black' keeps the app black for everyone, 'telegram' follows the user's Telegram theme
const LOOK = 'black';
const DAY = 864e5;
// A level grows with top-ups, like the rating in Telegram: [level, how many Stars a player has to top up in total to reach it]
const LEVELS = D.settings.levels;
const CASE_LEVEL = D.settings.ownCases.fromLevel;       // from this level a player can make their own cases
const CASE_DEP = LEVELS.find(([n]) => n === CASE_LEVEL)[1];
const MAX_STAKE = D.settings.upgrade.maxNfts;       // NFTs in one upgrade
const FRIEND_RATE = D.settings.rewards.friend;   // a friend's top-up brings this much to the player who invited them
const AUTHOR_RATE = D.settings.rewards.author;   // an opening of a player's own case brings this much to its author
const MINE = D.settings.ownCases.nfts, MINE_MAX = D.settings.ownCases.perPlayer;   // NFTs in a player's case, and cases per player
// Your channel with top drops, e.g. https://t.me/your_channel. The posts themselves are sent by your bot. Empty means the demo only shows a note
const CHANNEL_LINK = link(CFG.channelLink);
// Your server for stories: takes the picture (POST, JPEG) and answers {"url":"https://..."}. Telegram opens its story editor only with a public address.
// Empty means the player saves or shares the picture
const STORY_API = link(CFG.storyApi);
// Link used by the Share button, e.g. https://t.me/your_bot/app. Empty means this page's address.
const SHARE_LINK = link(CFG.miniAppLink).split('?')[0].replace(/\/$/, '');
// Your support chat, e.g. https://t.me/your_support. Empty means the demo only shows a note.
const SUPPORT_LINK = CFG.supportLink === undefined ? 'https://t.me/flipupsupport' : link(CFG.supportLink);
// Shown at the end of the documents once filled in, e.g. '@your_bot' and the company or person who runs the app
const HELP_LINK = D.settings.links.help;   // free help for players
const BOT_NAME = String(CFG.botName || '');
const OWNER = String(CFG.owner || '');
const SUPPORT = SUPPORT_LINK && '@' + SUPPORT_LINK.split('?')[0].split('/').pop();
const QUICK = D.settings.upgrade.quickButtons;   // standard quick buttons: three percentages, three multipliers
const sha256 = (() => {
    const K = [], H = [], frac = x => (x - Math.floor(x)) * 4294967296 | 0, rot = (x, k) => x >>> k | x << 32 - k;
    for (let n = 2; K.length < 64; n++) { let prime = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { prime = false; break; } if (prime) { if (H.length < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); } }
    return text => {
        const b = new TextEncoder().encode(text), m = new Int32Array(((b.length + 8 >> 6) + 1) * 16), h = H.slice(), w = new Int32Array(64);
        b.forEach((x, i) => { m[i >> 2] |= x << 24 - i % 4 * 8; }); m[b.length >> 2] |= 128 << 24 - b.length % 4 * 8; m[m.length - 1] = b.length * 8;
        for (let o = 0; o < m.length; o += 16) {
            let [a, c, d, e, f, g, k, l] = h;
            for (let i = 0; i < 64; i++) {
                w[i] = i < 16 ? m[o + i] : (rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ w[i - 2] >>> 10) + w[i - 7] + (rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ w[i - 15] >>> 3) + w[i - 16] | 0;
                const t1 = l + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + (f & g ^ ~f & k) + K[i] + w[i] | 0, t2 = (rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + (a & c ^ a & d ^ c & d) | 0;
                l = k; k = g; g = f; f = e + t1 | 0; e = d; d = c; c = a; a = t1 + t2 | 0;
            }
            [a, c, d, e, f, g, k, l].forEach((x, i) => { h[i] = h[i] + x | 0; });
        }
        return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
    };
})();
const randHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => x.toString(16).padStart(2, '0')).join('');
function freshSeed(client = randHex(8), n = 1) { const seed = randHex(32); return { seed, hash: sha256(seed), client, n }; }
// A number from 0 to 1 made of the seed, the player's own text and the game number
const fairNum = p => parseInt(sha256(`${p.s}:${p.c}:${p.n}`).slice(0, 13), 16) / 4503599627370496;
function draw(k = 1) {
    const f = S.fair, all = Array.from({ length: k }, (_, i) => { const p = { s: f.seed, h: f.hash, c: f.client, n: k > 1 ? `${f.n}.${i + 1}` : f.n }; p.x = fairNum(p); return p; });
    S.fair = freshSeed(f.client, f.n + 1); return all;
}

const TINT = D.cases.colors;
// Names typed by players: letters, digits and a few signs only, so no links and no markup
const clean = x => String(x || '').replace(/[^\p{L}\p{N} !?-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'MathUP';
/* Cases made by players. The player picks the NFTs, the price and the chances follow from them:
   the same 40/60 split and the same return as everywhere else, and out of all fitting prices the one where the best prize is closest to four prices */
const PLAYER = new Map();
function mineOdds(ids) {
    const list = [...new Set(ids)].map(id => ({ id, v: GIFTS[id].v, p: 0 })).sort((a, b) => b.v - a.v), top = list[0].v;
    const sum = (a, p) => a.reduce((n, x, i) => n + x.v * p[i], 0) / 100, round = x => { const st = x < 2000 ? 10 : x < 10000 ? 50 : 100; return Math.max(st, Math.ceil(x / st) * st); };
    let out = null;
    for (let w = 1; w < list.length; w++) {
        const up = list.slice(0, w).reverse(), down = list.slice(w);
        for (const a of [1, 2, 3, 5]) for (const b of [.4, 1, 2, 3]) {
            const pu = share(up.map(x => Math.pow(up[0].v / x.v, a)), PAYBACK), pd = share(down.map(x => Math.pow(down[0].v / x.v, b)), 100 - PAYBACK), price = round((sum(up, pu) + sum(down, pd)) / RETURN);
            if (price <= down[0].v || price >= up[0].v) continue;
            const far = Math.abs(Math.log(top / price / TOP_X)); if (!out || far < out.far - .02) out = { far, price, up, down, pu, pd };
        }
    }
    if (!out) return null;
    out.up.forEach((x, i) => { x.p = out.pu[i]; }); out.down.forEach((x, i) => { x.p = out.pd[i]; });
    return { price: out.price, prizes: [...out.up.map(x => ({ ...x })).reverse(), ...out.down.map(x => ({ ...x }))] };
}
/* A player's case is published only after an admin approves it. The author sends its link to support, an admin opens it and taps Approve,
   the server checks who that is and adds a mark to the link (o.ok). Every phone asks the server about the mark once (o.sure), so it can't be made up */
let guest = null, checking = '', checkFail = '';   // guest: a case opened by a link that isn't approved or checked yet, so it isn't saved
const isLive = c => !c.player || !!(c.o.ok && c.o.sure);
function loadMine() {
    PLAYER.clear();
    for (const [list, mine] of [[S.mine, true], [S.shared, false], [guest ? [guest] : [], false]]) for (const o of list) {
        let odds = mineOdds(o.ids);
        if (!odds) {   // prices moved and 40/60 no longer fits: one common rule, dearer is rarer, and the price still covers the prizes
            const list = o.ids.map(id => ({ id, v: GIFTS[id].v })).sort((a, b) => b.v - a.v), p = share(list.map(x => list[0].v / x.v), 100);
            odds = { price: Math.ceil(list.reduce((n, x, i) => n + x.v * p[i], 0) / 100 / RETURN / 10) * 10, prizes: list.map((x, i) => ({ ...x, p: p[i] })) };
        }
        PLAYER.set(o.id, { id: o.id, player: true, mine, o, face: odds.prizes[0].id, box: TINT[o.box] ? o.box : 'royal', hue: 0, ru: o.name, en: o.name, price: odds.price, prizes: odds.prizes });
        withModel(PLAYER.get(o.id));
    }
}
const refresh = () => { reprice(); setAims(); loadMine(); };
// Prices the server sends: { usd, date, stars, none }. The server takes the same ones, so both count the same chances
function takePrices(p) {
    for (const c of CASES) c.off = false;
    KS = p.ks || {}; WHO = p.who || {};
    MARKET.usd = p.usd; MARKET.date = p.date; MARKET.none = p.none; MARKET.live = Object.assign({}, MARKET_SEEN.stars, p.stars);
    useMarket(MARKET.live, MARKET.none); refresh();
}
const IDS = Object.keys(GIFTS), BOXES = Object.keys(TINT);
const codeOf = o => `c_${o.by || meId()}_${BOXES.indexOf(o.box)}${o.ids.map(id => IDS.indexOf(id).toString(36).padStart(2, '0')).join('')}_${btoa(String.fromCharCode(...new TextEncoder().encode(o.name))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
const caseLink = o => linkFor(o.ok ? `k_${o.ok}_${codeOf(o).slice(2)}` : codeOf(o));
function readCase(p) {
    try {
        const [, by, body, ...rest] = p.split('_'), ids = body.slice(1).match(/../g).map(x => IDS[parseInt(x, 36)]), raw = rest.join('_').replace(/-/g, '+').replace(/_/g, '/');
        if (ids.length < MINE[0] || ids.length > MINE[1] || ids.some(id => !id) || new Set(ids).size !== ids.length || !/^\w{1,20}$/.test(by) || !BOXES[+body[0]]) return null;
        return { id: 'sh' + hash(p).toString(36), name: clean(new TextDecoder().decode(Uint8Array.from(atob(raw), c => c.charCodeAt(0)))), ids, box: BOXES[+body[0]], by };
    } catch (e) { return null; }
}
function drawFrom(c, r = rnd() * 100) {
    for (const x of c.prizes) { r -= x.p; if (r < 0) return x; }
    return c.prizes[c.prizes.length - 1];
}
function upEntry(uid, want) {
    let uids = [].concat(uid || []).map(Number).filter(giftBy).slice(0, MAX_STAKE);
    if (!uids.length) {
        const best = S.gifts.filter(g => !want || priceOf(g) < aimOf(want).v).sort((a, b) => priceOf(b) - priceOf(a))[0];
        if (best) uids = [best.uid];
    }
    return { s: 'upgrade', uids, stars: 0, ch: 50, mul: 0, lock: want || null };
}
function calc(e) {
    e.uids = e.uids.filter(giftBy);
    const gs = e.uids.map(giftBy), g = gs[0], gv = gs.reduce((n, x) => n + priceOf(x), 0);
    if (e.lock && !(aimOf(e.lock) && aimOf(e.lock).v > gv)) e.lock = null;   // the stake outgrew the chosen prize
    const lv = e.lock ? aimOf(e.lock).v : 0;
    const maxStars = lv && !e.mul ? clamp(Math.min(Math.ceil((powerFor(MAX_CHANCE, lv) - gv) / SELL_RATE), lv - gv - 1), 0, S.balance) : S.balance;
    e.stars = clamp(e.stars, 0, maxStars);
    const stake = gv + e.stars, power = gv + e.stars * SELL_RATE, u = { g, gs, gv, stake, power, maxStars, chance: 0, target: e.lock, top: 0, low: 0 };
    if (!stake) return u;
    const odds = a => chanceOf(power, a.v);
    // A prize is always one NFT dearer than the stake. u.target is its key in AIMS
    const list = AIMS.filter(a => a.v > stake && odds(a) >= MIN_CHANCE);
    if (list.length) { u.top = cents(odds(list[0])); u.low = cents(odds(list[list.length - 1])); }
    if (e.mul) { const goal = Math.log(e.mul * stake), a = list.reduce((x, y) => !x || Math.abs(Math.log(y.v) - goal) < Math.abs(Math.log(x.v) - goal) ? y : x, null); u.target = a && a.key; e.lock = null; }
    else if (!lv) {
        // There is hardly ever an NFT with exactly the chance the player set, so the prize is the one that comes closest, and the chance shown and played is the real one of that NFT
        const off = a => Math.abs(cents(odds(a)) - e.ch), a = list.reduce((x, y) => !x || off(y) <= off(x) ? y : x, null); u.target = a && a.key;
    }
    if (u.target) { const k = luckOf(allFree(e.stars, gs)), c = odds(aimOf(u.target)); u.chance = cents(k > 1 ? Math.max(c, Math.min(LUCK_TOP, c * k)) : c); }
    return u;
}
const log = (k, x) => { S.hist.unshift(Object.assign({ k, t: Date.now() }, x)); S.hist.length = Math.min(S.hist.length, 100); };
const hash = x => { let h = 2166136261; for (const ch of x) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; return Math.imul(h, 2246822507) >>> 0; };
const look = (id, salt) => { const m = LOOKS[id]; return [m[hash(id + salt) % m.length], hash(salt + id + 'b') % ORDINARY]; };
const offer = id => [whose(id), look(id, today() + '#' + S.stats.ups)[1]];   // the model the price is for, see whose()
const best = (id, v = GIFTS[id].v) => { if (!GIFTS[S.stats.best] || v > (S.stats.bestV || GIFTS[S.stats.best].v)) { S.stats.best = id; S.stats.bestV = v; } };
const caseBy = id => CASES.find(c => c.id === id) || PLAYER.get(id);
const giftBy = uid => S.gifts.find(g => g.uid === uid);
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const rnd = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
const priceOf = g => worth(g.id, g.k);
const newGift = (id, lk, k) => { const g = { uid: S.uid++, id, lk: lk || look(id, String(rnd())) }; if (k && k !== 1) g.k = k; S.gifts.unshift(g); return g; };
const left = () => Math.max(0, S.dailyAt + FREE_TIME - Date.now() - SKEW);
const freeOk = () => S.dep >= FREE_DEP || S.sent.length > 0;   // S.sent: the NFTs this player topped up with
const step = () => LEVELS.filter(([, v]) => S.dep >= v).length - 1, level = () => LEVELS[step()][0];
const onSale = id => [whose(id), look(id, MARKET.date + '#shop' + S.uid)[1]];
const jackpots = c => { const many = c.cheap ? c.prizes.filter(x => x.id && x.v >= c.price * TOP_X) : []; return many.length ? many : [c.prizes.reduce((a, x) => x.v > a.v ? x : a)]; };
const worthOf = priceOf;   // the shown price and the selling price are the same
const cents = x => Math.floor(x * 100 + 1e-7) / 100;
/* The rules of the game for the server. Everything above comes from the page itself (see tools/core.py), so the prices, prizes and chances
   a player sees are the ones that decide the result. game.py holds the data of the players and calls play() for every action. */
class Stop extends Error {}
const need = (ok, code) => { if (!ok) throw new Stop(code); };
const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const HIST = D.settings.history, OUT_MAX = D.settings.withdrawals.maxNfts, OUT_WAIT = D.settings.withdrawals.maxWaiting;       // operations kept per player, NFTs in one withdrawal, withdrawals waiting at a time
const NEW = () => ({ balance: 0, free: 0, gifts: [], uid: 1, dailyAt: 0, hist: [], promos: [], sent: [], fair: null, dep: 0, friends: [], mine: [], shared: [], drops: [], outs: [], made: 0, by: '', me: '', rk: null, cow: null, luck: 0, stats: { cases: 0, ups: 0, wins: 0, rides: 0, walks: 0, best: null } });
let fx = [];                                       // what an action does outside of this player's data
const items = uids => {
  need(Array.isArray(uids) && uids.length && uids.length <= 5000 && uids.every(Number.isInteger) && new Set(uids).size === uids.length, 'bad');
  const list = uids.map(giftBy); need(list.every(Boolean), 'gone'); return list;
};
// S.free is the part of the balance that admins gave with /give. Paid Stars are spent first. What free Stars buys or wins has the mark f: it can be played and sold, but not withdrawn,
// and sold it are free Stars again. spend() takes n from the balance and says how much of it was free
const spend = n => { const free = Math.max(0, n - (S.balance - S.free)); S.balance -= n; S.free -= free; return free; };
const earn = (n, free) => { S.balance += n; S.free += free; };
// The flight of the rocket, S.rk, ends by itself: play() looks before every action whether it has. NOW: the time of the request in milliseconds, given by game.py
let NOW = 0;
const land = out => {
  const f = S.rk, r = f && flightNow(f, NOW, out); if (!r) return null;
  const all = r.won ? paysOut(f.bet, r.y) : 0, p = r.won && prizeAt(f, r.y), n = p ? all - p.v : all; S.rk = null;
  earn(n, f.free ? Math.min(n, Math.ceil(n * f.free / f.bet)) : 0); if (p) { const g = newGift(p.id, p.lk, p.k); if (f.free) g.f = 1; best(p.id, p.v); }
  S.stats.rides = (S.stats.rides || 0) + 1;
  log('rk', { won: r.won, y: r.y, gone: f.gone, b: f.bet, n: n - paid(f), r: f.at, f: f.f, ...lucked(f), ...staked(f), ...(p ? { id: p.id, lk: p.lk, v: p.v } : {}) }); return r;
};
// The stake of the rocket and the cow: Stars, or up to MAX_STAKE NFTs that count with the price they are sold for. gift: how many there were and the first of them, for the page
const stakeOf = (bet, uids) => {
  if (!uids || Array.isArray(uids) && !uids.length) { need(int(bet, ...ROCKET.bets), 'bad'); need(S.balance >= bet, 'stars'); return { bet, free: spend(bet) }; }
  const gs = items(uids), v = gs.reduce((n, g) => n + worthOf(g), 0); need(gs.length <= MAX_STAKE, 'bad'); need(v === bet, 'changed'); need(v >= ROCKET.bets[0] && v <= MAX_GIFTS, 'bad');
  S.gifts = S.gifts.filter(g => !uids.includes(g.uid)); return { bet, free: gs.reduce((n, g) => n + (g.f ? worthOf(g) : 0), 0), gift: { q: gs.length, id: gs[0].id, lk: gs[0].lk } };
};
// n in the history is what happened to the balance, so NFTs in the stake are not in it
const staked = f => f.gift ? { nq: f.gift.q, from: f.gift.id, flk: f.gift.lk } : {}, paid = f => f.gift ? 0 : f.bet;
// The demo mode of an account counts only for a stake that is all free Stars. The history keeps it, so the check of a game comes out right
const lucky = st => S.luck && st.free === st.bet ? { l: S.luck } : {}, lucked = f => f.l ? { l: f.l } : {};
// The end of the cow's walk
const walked = won => {
  const c = S.cow, y = won ? term(c.q, c.n) : 0, all = won ? paysOut(c.bet, y) : 0, p = won && c.prizes[c.n], n = p ? all - p.v : all; S.cow = null;
  earn(n, c.free ? Math.min(n, Math.ceil(n * c.free / c.bet)) : 0); if (p) { const g = newGift(p.id, p.lk, p.k); if (c.free) g.f = 1; best(p.id, p.v); }
  S.stats.walks = (S.stats.walks || 0) + 1;
  log('cow', { won, y, s: c.n, far: c.far, q: c.q, b: c.bet, n: n - paid(c), r: c.at, f: c.f, ...lucked(c), ...staked(c), ...(p ? { id: p.id, lk: p.lk, v: p.v } : {}) });
};
const goOn = () => { const c = S.cow; if (c.n + 1 > c.far) return walked(false); c.n++; if (c.n >= lastStep(c.q, c.bet)) walked(true); };
const ACT = {
  state() {},
  // The stake and the first step
  cow({ bet, q, uids }) {
    need(!S.cow, 'flying'); need(COW.ratios.includes(q), 'bad');
    const st = stakeOf(bet, uids), proof = draw()[0]; const l = lucky(st); S.cow = { ...st, ...l, q, n: 0, prizes: stepPrizes(bet, q), at: NOW, far: safeSteps(q, proof.x, bet, 1 + (l.l || 0) / 100), f: proof }; goOn(); return { at: NOW };
  },
  // n: the steps the page has seen. A request that comes twice doesn't make two steps
  step({ n }) { need(S.cow && S.cow.n === n, 'gone'); goOn(); },
  take({ n }) { need(S.cow && S.cow.n === n && n > 0, 'gone'); walked(true); },
  // auto: the multiplier at which the money is taken by itself, 0 is off
  rocket({ bet, auto = 0, uids }) {
    need(!S.rk, 'flying'); need(auto === 0 || typeof auto === 'number' && auto >= 1.01 && auto <= ROCKET.maxX && digits(auto) === auto, 'bad');
    const st = stakeOf(bet, uids), proof = draw()[0]; const l = lucky(st); S.rk = { ...st, ...l, auto, prizes: prizesOf(bet, auto), at: NOW, gone: goneAt(proof.x, 1 + (l.l || 0) / 100), f: proof }; S.rk.end = flightEnd(S.rk); return { at: NOW };
  },
  // The player takes the money
  land() { need(S.rk, 'gone'); need(NOW - S.rk.at >= timeOf(1.01), 'early'); land(true); },
  // n cases at once. A player's case comes as the code of its link, game.py has already checked that it is approved
  open({ id, code, n = 1 }) {
    need(CASES_ON, 'gone');
    let c;
    if (code) { const o = readCase(code); need(o, 'gone'); need(o.ids.every(x => !GIFTS[x].none), 'gone'); guest = o; loadMine(); c = PLAYER.get(o.id); } else c = CASES.find(x => x.id === id);
    need(c && !c.off, 'gone'); need(int(n, 1, 10) && (c.price || n === 1), 'bad');
    const cost = c.price * n;
    if (c.price) need(S.balance >= cost, 'stars'); else { need(freeOk(), 'top up first'); need(!left(), 'later'); }
    let used = 0;
    const proofs = draw(n), wons = proofs.map(p => drawFrom(c, p.x * 100)), top = jackpots(c);
    // The paid Stars are enough for the first paidFor cases, the next one is paid in part with free Stars, and the others completely
    const paid = S.balance - S.free, paidFor = c.price ? Math.floor(Math.min(paid, cost) / c.price) : n, part = c.price ? c.price - paid % c.price : 0; let back = 0;
    const gots = wons.map((x, i) => {
      const free = i < paidFor ? 0 : i > paidFor ? c.price : part; used += free;
      const g = x.id ? newGift(x.id, x.lk, x.k) : null; if (g) best(x.id, x.v);
      if (g && free) g.f = 1; if (!g && free) back += Math.ceil(x.v * free / c.price);
      if (c.price && !c.player && top.includes(x) && g) { S.drops.unshift({ id: x.id, lk: g.lk, v: x.v, c: c.id, p: x.p, t: Date.now() }); S.drops.length = Math.min(S.drops.length, 20); }
      log('case', { c: c.id, id: x.id, lk: g && g.lk, v: x.v, n: (x.id ? 0 : x.v) - c.price, f: proofs[i] });
      return g ? g.uid : null;
    });
    spend(cost); earn(wons.reduce((s, x) => s + (x.id ? 0 : x.v), 0), back);
    if (!c.price) S.dailyAt = Date.now();
    S.stats.cases += n;
    if (c.player && c.o.by !== S.me) { const cut = Math.max(1, Math.floor(c.price * AUTHOR_RATE)) * n; fx.push({ do: 'author', to: c.o.by, code, n: cut, free: Math.ceil(cut * used / cost), opens: n, who: c.o.name }); }
    return { w: wons.map(x => c.prizes.indexOf(x)), g: gots, price: c.price };
  },
  // The same setting as on the page gives the same prize and the same chance. If the player has seen anything else, nothing happens
  upgrade({ uids, stars, ch, mul, lock, target, chance }) {
    need(Array.isArray(uids) && uids.length <= MAX_STAKE, 'bad'); if (uids.length) items(uids);
    need(int(stars, 0, 1e9) && stars <= S.balance, 'stars'); need([ch, mul].every(x => typeof x === 'number' && isFinite(x) && x >= 0), 'bad');
    const e = { uids: uids.slice(), stars, ch, mul, lock: typeof lock === 'string' ? lock : null }, u = calc(e);
    need(u.stake && u.target && e.stars === stars && u.target === target && Math.abs(u.chance - chance) < 1e-6 && u.chance >= MIN_CHANCE && u.chance <= (S.luck ? LUCK_TOP : MAX_CHANCE), 'changed');
    const proof = draw()[0], roll = proof.x * 100, won = roll < u.chance, aim = aimOf(u.target), deal = aimLook(aim);
    const marked = u.gs.some(g => g.f); S.gifts = S.gifts.filter(g => !uids.includes(g.uid)); const free = spend(stars);
    const got = won ? newGift(aim.id, deal, aim.k) : null; if (got && (marked || free)) got.f = 1;
    S.stats.ups++; if (got) { S.stats.wins++; best(aim.id, aim.v); }
    log('up', { won, from: u.g ? u.g.id : null, q: u.gs.length, id: won ? aim.id : u.g ? u.g.id : null, to: aim.id, lk: won ? got.lk : u.g ? u.g.lk : null, n: -stars, ch: u.chance, f: proof });
    return { won, roll, uid: got ? got.uid : null };
  },
  sell({ uids, all }) {
    const list = items(uids), sum = list.reduce((s, g) => s + worthOf(g), 0);
    if (all) log('all', { q: list.length, n: sum }); else for (const g of list) log('sell', { id: g.id, lk: g.lk, n: worthOf(g) });
    S.gifts = S.gifts.filter(g => !uids.includes(g.uid)); earn(sum, list.reduce((s, g) => s + (g.f ? worthOf(g) : 0), 0)); return { n: sum };
  },
  buy({ id }) {
    need(typeof id === 'string' && Object.hasOwn(GIFTS, id), 'gone'); const d = GIFTS[id]; need(!d.none, 'gone'); need(S.balance >= d.full, 'stars');
    const lk = onSale(id), free = spend(d.full), g = newGift(id, lk); if (free) g.f = 1; log('buy', { id, lk, n: -d.full }); return { uid: g.uid };
  },
  // The NFTs leave the items at once and wait for an admin
  out({ uids }) {
    const list = items(uids); need(list.length <= OUT_MAX, 'bad'); need(!list.some(g => g.f), 'free'); need(S.outs.filter(o => o.st === 'wait').length < OUT_WAIT, 'waiting');
    const id = ++S.made, o = { id, st: 'wait', t: Date.now(), v: list.reduce((s, g) => s + worthOf(g), 0), items: list };
    S.outs.unshift(o); S.outs = S.outs.filter((x, i) => i < 20 || x.st === 'wait'); S.gifts = S.gifts.filter(g => !uids.includes(g.uid));
    for (const g of list) log('out', { id: g.id, lk: g.lk, n: 0, o: id, st: 'wait' });
    fx.push({ do: 'out', id, v: o.v, list: list.map(g => ({ name: GIFTS[g.id].en, model: g.lk[0], back: BACKDROPS[g.lk[1]][0] + (g.lk[2] ? ', ' + g.lk[2] : ''), v: worthOf(g) })) });
    return { id };
  },
  // The player takes a request back until an admin starts sending. Whoever comes first counts
  unout({ id }) { need(int(id, 1, 1e9), 'bad'); need(!S.outs.some(o => o.id === id && o.st === 'wait' && o.on), 'sending'); return SELF.settle({ id, ok: false }); },
  make({ name: nm, box, ids }) {
    need(CASES_ON, 'gone');
    need(level() >= CASE_LEVEL, 'level'); need(S.mine.length < MINE_MAX, 'full'); need(Object.hasOwn(TINT, box), 'bad');
    need(Array.isArray(ids) && ids.length >= MINE[0] && ids.length <= MINE[1] && new Set(ids).size === ids.length && ids.every(id => typeof id === 'string' && Object.hasOwn(GIFTS, id) && !GIFTS[id].none) && mineOdds(ids), 'bad');
    const o = { id: 'my' + S.uid++, name: clean(nm), box, ids, by: S.me, opens: 0, got: 0, t: Date.now() }; S.mine.unshift(o); return { id: o.id };
  },
  unmake({ id }) { S.mine = S.mine.filter(o => o.id !== id); },
  client({ text }) { need(typeof text === 'string' && /^[\w-]{1,32}$/.test(text), 'bad'); S.fair.client = text; }
};
// What only the server itself does
const SELF = {
  // What a top-up with this many Stars gives. Changes nothing
  quote({ n, code }) {
    need(int(n, ...LIMITS.stars), 'bad');
    if (code) { need(Object.hasOwn(PROMO, code), 'no code'); need(!S.promos.includes(code), 'used code'); }
    const base = Math.floor(n * STAR_RATE + 1e-6); need(base > 0, 'bad'); return { n: base + (code ? Math.floor(base * PROMO_BONUS / 100) : 0) };
  },
  // Telegram has confirmed a payment of n Stars. The code was checked with the invoice, here it only must not count twice
  paid({ n: stars, code }) {
    need(int(stars, 1, 1e9), 'bad'); const base = Math.floor(stars * STAR_RATE + 1e-6), p = code && !S.promos.includes(code) ? PROMO_BONUS : 0, n = base + Math.floor(base * p / 100);
    if (p) S.promos.push(code);
    S.dep += base; S.balance += n; log('top', { by: 'stars', n, p });
    if (S.by) fx.push({ do: 'ref', to: S.by, n: Math.floor(base * FRIEND_RATE), dep: base });
    return { n };
  },
  // TON (Gram) or an NFT has arrived, deposits.py has the proof. n is already the worth in Stars, the promo code comes on top and counts once
  deposit({ n: base, by, id, num, code }) {
    need(int(base, 1, 1e9) && (by === 'ton' || by === 'nft'), 'bad'); const p = by === 'ton' && code && !S.promos.includes(code) ? PROMO_BONUS : 0, n = base + Math.floor(base * p / 100);
    if (p) S.promos.push(code);
    S.dep += base; S.balance += n;
    log('top', by === 'nft' ? { by, n, p, id: Object.hasOwn(GIFTS, id) ? id : null, num } : { by, n, p });
    if (S.by) fx.push({ do: 'ref', to: S.by, n: Math.floor(base * FRIEND_RATE), dep: base });
    return { n };
  },
  // Telegram has given the Stars back. What is already spent can't be taken
  refund({ stars, n }) {
    const took = Math.min(S.balance, n); spend(took); S.dep = Math.max(0, S.dep - Math.floor(stars * STAR_RATE + 1e-6)); log('back', { n: -took }); return { n: took };
  },
  // An admin starts sending: from now on the player can't cancel
  hold({ id }) { const o = S.outs.find(x => x.id === id && x.st === 'wait'); need(o, 'gone'); need(!o.on, 'sending'); o.on = true; },
  // The end of a request. held: it ends after the start of sending, otherwise before it. Buttons of the other step do nothing
  settle({ id, ok, undo, held }) {
    const o = S.outs.find(x => x.id === id && x.st === 'wait'); need(o && !!o.on === !!held, 'gone'); o.st = ok ? 'ok' : 'no';
    if (undo) { S.outs = S.outs.filter(x => x !== o); S.hist = S.hist.filter(h => !(h.k === 'out' && h.o === id)); } else for (const h of S.hist) if (h.k === 'out' && h.o === id) h.st = o.st;
    if (!ok) S.gifts.unshift(...o.items);
    return { v: o.v, q: o.items.length };
  },
  numbered({ id, n }) { const o = S.outs.find(x => x.id === id); if (o) o.n = n; for (const h of S.hist) if (h.k === 'out' && h.o === id) h.n0 = n; },
  // Free Stars from an admin. Less than nothing takes it back, the free part first
  give({ n }) { S.balance = Math.max(0, S.balance + n); S.free = Math.min(S.balance, Math.max(0, S.free + n)); log('gift', { n }); },
  // Demo mode: the chances of this account are n percent higher, 0 is off. Only for stakes in free Stars
  luck({ n }) { need(int(n, 0, 200), 'bad'); S.luck = n; },
  author({ n, free, code, opens, who }) { earn(n, free || 0); log('author', { n, who }); const o = S.mine.find(x => codeOf(x) === code); if (o) { o.opens = (o.opens || 0) + opens; o.got = (o.got || 0) + n; } },
  ref({ n, dep, id, who }) {
    let f = S.friends.find(x => x.id === id); if (f) S.friends.splice(S.friends.indexOf(f), 1); else f = { id, dep: 0, got: 0 };
    Object.assign(f, { n: who, dep: f.dep + dep, got: f.got + n, t: Date.now() }); S.friends.unshift(f); S.friends.length = Math.min(S.friends.length, 200);
    if (n) { S.balance += n; log('ref', { n, who }); }
  },
  mark({ code, sent, n, ok }) { const o = S.mine.find(x => codeOf(x) === code); if (!o) return { no: true }; if (sent) { o.sent = Date.now(); o.n = n || 0; } if (ok) { o.ok = ok; o.sure = true; } },
  // For the admins
  about() {
    return { luck: S.luck, balance: S.balance, free: S.free, marked: S.gifts.filter(g => g.f).length, dep: S.dep, level: level(), worth: S.gifts.reduce((s, g) => s + worthOf(g), 0), items: S.gifts.length, best: S.gifts.slice().sort((a, b) => worthOf(b) - worthOf(a)).slice(0, 5).map(g => `${GIFTS[g.id].en}, ${g.lk[0]}: ${worthOf(g)}`),
      cases: S.stats.cases, rides: S.stats.rides || 0, walks: S.stats.walks || 0, ups: S.stats.ups, wins: S.stats.wins, wait: S.outs.filter(o => o.st === 'wait').length, waiting: S.outs.filter(o => o.st === 'wait').reduce((s, o) => s + o.v, 0), out: S.outs.filter(o => o.st === 'ok').length, sent: S.sent.length };
  }
};
let pool = '', KEYS = {};
crypto.getRandomValues = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); if (pool.length < b.length * 2) throw new Error('no randomness left'); for (let i = 0; i < b.length; i++) b[i] = parseInt(pool.substr(i * 2, 2), 16); pool = pool.slice(b.length * 2); return a; };
// One action. Everything happens on a copy: after an error the player's data stay as they were
globalThis.play = (state, act, args, random, me, day, now) => {
  pool = random; fx = []; guest = null; DAYKEY = day || ''; NOW = now || Date.now();
  try {
    S = Object.assign(NEW(), state ? JSON.parse(state) : {}); S.me = me; if (!S.fair) S.fair = freshSeed();
    const first = S.hist[0], a = JSON.parse(args), list = act[0] === '!' ? SELF : ACT, name = act.replace('!', '');
    if (!Object.hasOwn(list, name)) throw new Stop('bad');
    const moved = name !== 'land' && !!land(false);
    const res = list[name](a) || {}, i = first ? S.hist.indexOf(first) : S.hist.length, fresh = S.hist.slice(0, i < 0 ? S.hist.length : i);
    S.hist.length = Math.min(S.hist.length, HIST);
    if (!int(S.balance, 0, 1e12) || !int(S.free, 0, S.balance)) throw new Error('balance');
    const { hist, shared, fair, outs, rk, cow, ...open } = S;      // where the rocket will be gone and how far the cow gets never leaves the server before the end
    return JSON.stringify({ state: JSON.stringify(S), res, fx, log: fresh, moved, hist: ['state', 'land', 'cow', 'step', 'take'].includes(name) ? hist : undefined, view: { ...open, outs, rk: rk && { bet: rk.bet, auto: rk.auto, at: rk.at, prizes: rk.prizes, gift: rk.gift }, cow: cow && { bet: cow.bet, q: cow.q, n: cow.n, at: cow.at, l: cow.l, prizes: cow.prizes, gift: cow.gift }, fair: { hash: fair.hash, client: fair.client, n: fair.n } } });
  } catch (e) { return JSON.stringify(e instanceof Stop ? { error: e.message } : { error: 'broken', why: String(e && e.stack || e).slice(0, 300) }); } finally { pool = ''; }
};
globalThis.prices = json => { S = NEW(); guest = null; takePrices(JSON.parse(json)); return true; };
// The models, backdrops and symbols whose prices the game needs: { collection: { m: [], b: [], s: [] } }, see looks.py
globalThis.wanted = () => {
  const out = {}, add = (id, m) => { const o = out[id] = out[id] || { m: [], b: [], s: [] }; if (m && !o[traitOf(m)].includes(bare(m))) o[traitOf(m)].push(bare(m)); };
  for (const id in GIFTS) add(id);
  if (CASES_ON) for (const c of CASES) { for (const x of c.mono || []) add(c.face, x[0]); if (c.top) add(c.face, c.top[0]); }
  if (CASES_ON) for (const id in THEMES) for (const x of THEMES[id].list) if (x[0]) add(x[0], x[1]);
  for (const x of RARE) add(x[0], x[1]);
  return JSON.stringify(out);
};
// The looks whose market price is more than three times the number in the data files: { collection: [look] }. looks.py asks for a second offer
globalThis.doubts = ks => {
  const now = JSON.parse(ks), out = {}, add = (id, m, k) => { if (m && (((now[id] || {})[traitOf(m)] || {})[bare(m)] || 0) > k * 3 && !(out[id] = out[id] || []).includes(m)) out[id].push(m); };
  if (CASES_ON) for (const c of CASES) { for (const x of c.mono || []) add(c.face, ...x); if (c.top) add(c.face, ...c.top); }
  if (CASES_ON) for (const id in THEMES) for (const x of THEMES[id].list) if (x[0]) add(...x);
  for (const x of RARE) add(...x);
  return JSON.stringify(out);
};
globalThis.promo = json => { for (const k in PROMO) delete PROMO[k]; for (const k of JSON.parse(json)) PROMO[k] = PROMO_BONUS; return true; };
globalThis.idOf = name => { const id = String(name).toLowerCase().replace(/[^a-z]/g, ''); return Object.hasOwn(GIFTS, id) ? id : ''; };
S = NEW(); refresh();

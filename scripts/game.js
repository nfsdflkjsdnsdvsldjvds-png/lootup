// The whole game: rules, screens, animations and sounds. start.js runs it when the data files are there.
// The bot plays by the same rules: after a change of them run  python tools/core.py
window.LOOTUP_RUN = () => {
    'use strict';

    /* =====================================================================
       1. Mock data. Swap this block for your API.
       ===================================================================== */
    // Every Telegram gift collection sold on Fragment: [name, issued, floor now, floor on 4 Nov 2026], floors in GRAM (formerly TON).
    // Floors: "Telegram gifts floor prices, Baltic Assets, https://balticassets.eu", CC BY 4.0. Issued counts: salestracker.tg.
    // The constants of the game come from the JSON files in assets/data. The page gets them at the start (scripts/data.js and scripts/start.js), the bot's server reads the same files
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
    // Once the server has looked at the market, a model nobody sells right now is no prize: it could not be bought for the winner
    const onOffer = a => !Object.keys(KS).length || seen(a.id, a.m) > 0 && !(KS[a.id].gone || []).includes(a.m);
    const setAims = () => { AIMS = ORDER.map(id => ({ key: id, id, v: GIFTS[id].v })).concat(RARE.map(([id, m, k], i) => ({ key: '~' + i, id, m, k: times(id, m, k), v: worth(id, times(id, m, k)) })).filter(a => !GIFTS[a.id].none && shownLook(a.m) && onOffer(a))).sort((a, b) => a.v - b.v); };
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
    const FAQ = D.documents.faq;
    // Draft documents for MathUP. Change the date with every new version, and have a lawyer check them before launch
    const DOCS_DATE = D.documents.date;
    const DOCS = D.documents.docs;
    // Models that trade near the floor price, so the offer is honest: a rare model or a black backdrop costs several times more.
    // Names and rarity: api.changes.tg and github.com/ssamy2/TG_Photos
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
    // The bot keeps 5% at every chance, like in the rocket and the cow, whether the stake is NFTs or Stars: the prize is worth 95 / chance stakes, x1.9 at 50%. The wheel always shows the real chance.
    // fade would keep more as the chance grows, 0 is off
    const UPGRADE_RATE = D.settings.upgrade.rate, UPGRADE_FADE = D.settings.upgrade.fade;
    const chanceOf = (power, v) => { const q = power / v; return Math.min(MAX_CHANCE, 100 * UPGRADE_RATE * q / (1 + UPGRADE_FADE * q)); };
    const powerFor = (ch, v) => v * ch / (100 * UPGRADE_RATE - UPGRADE_FADE * ch);   // the same rule backwards: the stake a chance needs
    const MAX_CHANCE = D.settings.upgrade.maxChance;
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
    const START = () => ({ balance: D.settings.demo.balance, gifts: D.settings.demo.gifts.map((g, i) => ({ uid: i + 1, ...g })), uid: D.settings.demo.gifts.length + 1, dailyAt: 0, lang: null, next: 'rnd', fail: false, fast: false, sine: false, q: QUICK.slice(), hide: { name: false, bal: false, btn: false, lab: false, num: false }, hist: [], promos: [], adult: false, sound: true, vib: true, calm: false, sent: [], fair: null, dep: 0, friends: [], code: null, mine: [], shared: [], drops: [], me: '', by: '', openName: false, rk: null, cow: null, stats: { cases: 0, ups: 0, wins: 0, rides: 0, walks: 0, best: null } });

    /* =====================================================================
       2. Copy
       ===================================================================== */
    const COPY = D.texts;

    /* =====================================================================
       3. Telegram bridge with browser fallbacks
       ===================================================================== */
    const tg = window.Telegram && window.Telegram.WebApp;
    const inTG = !!(tg && tg.platform && tg.platform !== 'unknown');
    const ver = v => inTG && tg.isVersionAtLeast(v), duo = () => ver('7.10') && !!tg.SecondaryButton;
    const $ = s => document.querySelector(s);
    const root = document.documentElement;
    root.classList.toggle('tg', inTG);

    const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
    const mix = (c1, c2, t) => { const a = hex(c1), b = hex(c2); return '#' + a.map((x, i) => Math.round(x + (b[i] - x) * t).toString(16).padStart(2, '0')).join(''); };
    const isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');

    let stack = null;       // the open pages, the last one is on the screen
    const Main = {
        cfg: null,
        hold: 0,   // presses are ignored until this moment
        // cfg: { text, on, off, busy, shine } or null to hide
        // side: { text, on } adds a second button to the left of the main one
        set(cfg) {
            if (cfg && LOOK === 'black') cfg.chrome = true;   // one main button style in the whole app
            this.cfg = cfg;
            const two = !!(cfg && cfg.side), own = !inTG || root.classList.contains('pc') || (two && !duo());   // before Bot API 7.10 Telegram has one button only, so the page draws the pair itself
            $('#mb-wrap').classList.toggle('duo', two); $('#mb2').hidden = !two; if (two) $('#mb2').textContent = cfg.side.text;
            if (inTG && duo()) { const b2 = tg.SecondaryButton; if (two && !own) b2.setParams({ text: cfg.side.text, position: 'left', color: '#2a2d34', text_color: '#ffffff', is_visible: true, is_active: true, has_shine_effect: false }); else if (b2.isVisible) b2.hide(); }
            if (inTG) $('#mb-wrap').hidden = !(own && cfg);
            $('#app').classList.toggle('has-main', !!cfg);
            if (inTG) {
                const b = tg.MainButton;
                if (b.isProgressVisible) b.hideProgress();
                if (!cfg || own) { b.hide(); if (!cfg) return; }
                if (!own) {
                    const th = tg.themeParams || {};
                    const btn = cfg.chrome ? '#eef0f4' : isHex(th.button_color) ? th.button_color : '#2481e0';
                    const bg = LOOK === 'black' ? '#000000' : isHex(th.secondary_bg_color) ? th.secondary_bg_color : (tg.colorScheme === 'dark' ? '#10171f' : '#eef0f4');
                    const p = { text: cfg.text, is_visible: true, is_active: !cfg.off, color: cfg.off ? mix(btn, bg, .55) : btn, text_color: cfg.chrome ? '#08080a' : isHex(th.button_text_color) ? th.button_text_color : '#ffffff' };
                    if (ver('7.10')) p.has_shine_effect = !!cfg.shine;
                    b.setParams(p);
                    if (cfg.busy) b.showProgress(false);
                    return;
                }
            }
            const w = $('#mb-wrap'), el = $('#mb');
            w.hidden = !cfg;
            if (stack) placeMain();
            if (!cfg) return;
            el.disabled = !!(cfg.off || cfg.busy);
            el.className = (cfg.shine && !cfg.off && !cfg.busy ? 'shine ' : '') + (cfg.chrome ? 'chrome' : '');
            if (cfg.busy) { el.innerHTML = '<span class="spin"></span>'; el.setAttribute('aria-label', cfg.text); }
            else { el.textContent = cfg.text; cfg.text === BLANK ? el.setAttribute('aria-label', cfg.label) : el.removeAttribute('aria-label'); }
        },
        press() { Sound.wake(); const c = Main.cfg; if (performance.now() < Main.hold) return; if (c && !c.off && !c.busy && c.on) { Haptic.tap('medium'); c.on(); } },
        pressSide() { Sound.wake(); const c = Main.cfg; if (performance.now() < Main.hold) return; if (c && c.side) { Haptic.tap('medium'); c.side.on(); } }
    };

    const nativeBack = ver('6.1');
    const Back = {
        on: false,
        set(on) { this.on = on; if (nativeBack) on ? tg.BackButton.show() : tg.BackButton.hide(); }
    };

    const buzz = p => { if (!inTG && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { } };
    const Haptic = {
        tap(s = 'light') { ver('6.1') ? tg.HapticFeedback.impactOccurred(s) : buzz(8); },
        tick() { ver('6.1') ? tg.HapticFeedback.selectionChanged() : buzz(4); },
        note(t) { ver('6.1') ? tg.HapticFeedback.notificationOccurred(t) : buzz(t === 'success' ? [20, 60, 30] : [50]); }
    };

    function applyTheme() {
        const dark = inTG ? tg.colorScheme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
        root.dataset.look = LOOK === 'black' ? 'black' : dark ? 'dark' : 'light';
        chrome();
        if (Main.cfg) Main.set(Main.cfg);
    }
    // Colours of Telegram's own header and bottom bar
    function chrome() {
        if (!ver('6.1')) return;
        const base = LOOK === 'black' && ver('6.9') ? '#000000' : 'secondary_bg_color';
        tg.setHeaderColor(base);
        tg.setBackgroundColor(base);
        if (ver('7.10')) tg.setBottomBarColor(base);
    }

    /* =====================================================================
       4. State and helpers
       ===================================================================== */
    // Inside Telegram the game runs on the server: results, balance, items and withdrawals (server/game.py). Payments are in Telegram Stars.
    // In a browser it stays a demo on this device, with the Demo menu for showing it
    const LIVE = !!(inTG && tg.initData && GIFT_API), BUILD = 'd7169c701f';
    const KEY = LIVE ? 'lootup-player-1' : 'bantik-demo-2';
    /* Provably fair: the hash of the next seed is shown before a game, the seed itself after it */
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
    let S = LIVE ? Object.assign(START(), { balance: 0, gifts: [], uid: 1, outs: [] }) : START();
    try {
        const saved = JSON.parse(localStorage.getItem(KEY)); if (saved && Array.isArray(saved.gifts)) { const fresh = START(); S = Object.assign(S, saved); S.gifts = S.gifts.filter(g => g && GIFTS[g.id]); S.hist = (Array.isArray(S.hist) ? S.hist : []).filter(h => h && h.k !== 'duel'); S.shared = (Array.isArray(S.shared) ? S.shared : []).filter(o => o && o.ok && o.sure); delete S.streak; S.gifts.forEach(g => { if (!Number.isInteger(g.uid)) g.uid = 1e6 + Math.floor(Math.random() * 1e9); if (g.k !== undefined && !(g.k > 0 && g.k < 1e3)) delete g.k; }); if (!(Number.isFinite(S.balance) && S.balance >= 0)) S.balance = 0; S.balance = Math.min(Math.floor(S.balance), 1e9); if (!Number.isInteger(S.uid)) S.uid = 1; S.uid = Math.max(S.uid, 1 + S.gifts.reduce((n, g) => Math.max(n, g.uid), 0)); S.stats = Object.assign(fresh.stats, S.stats); if (!['rnd', 'win', 'lose', 'top'].includes(S.next)) S.next = 'rnd'; if (!(S.dep >= 0) || saved.dep === undefined) S.dep = S.hist.reduce((n, h) => n + (h && h.k === 'top' && h.n > 0 ? Math.floor(h.n / (1 + (h.p || 0) / 100)) : 0), 0); for (const k of ['friends', 'mine', 'shared', 'drops']) if (!Array.isArray(S[k])) S[k] = []; for (const k of ['mine', 'shared']) S[k] = S[k].filter(o => o && Array.isArray(o.ids) && o.ids.every(id => GIFTS[id]) && o.ids.length >= MINE[0]).map(o => Object.assign(o, { name: clean(o.name) })); S.drops = S.drops.filter(x => x && GIFTS[x.id]); if (!Array.isArray(S.q) || S.q.length !== 6) S.q = QUICK.slice(); S.hide = Object.assign(START().hide, S.hide); if (!Array.isArray(S.hist)) S.hist = []; if (!Array.isArray(S.promos)) S.promos = []; if (!Array.isArray(S.sent)) S.sent = []; }
        if (!S.fair || !S.fair.seed) S.fair = freshSeed();
    } catch (e) { }
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
    if (!COPY[S.lang]) {
        const code = (inTG && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.language_code) || navigator.language || 'en';
        S.lang = /^(ru|uk|be|kk)/i.test(code) ? 'ru' : 'en';
    }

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
    refresh();
    stack = [{ s: 'boot' }];
    let sheet = null;       // { main, back }
    let busy = false;       // true while a request or a spin is running
    let skipSpin = null;    // set while an animation can be skipped
    let shownBalance = S.balance;
    const cur = () => stack[stack.length - 1];

    const t = (k, o) => { let s = COPY[S.lang][k] ?? COPY.en[k] ?? k; if (o) for (const n in o) s = s.split('{' + n + '}').join(o[n]); return s; };
    const nf = n => new Intl.NumberFormat(S.lang).format(n);
    const big = n => n < 1e4 ? nf(n) : n < 1e6 ? nf(Math.floor(n / 100) / 10) + 'K' : nf(Math.floor(n / 1e4) / 100) + 'M';
    const tag = n => n < 1e4 ? val(n) : `<span class="v">${STAR} ${new Intl.NumberFormat(S.lang, { maximumFractionDigits: 2 }).format(n / 1000)}K</span>`;
    const pct = (n, d = 1) => new Intl.NumberFormat(S.lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n) + '%';
    const odd = n => new Intl.NumberFormat(S.lang, { maximumFractionDigits: 2 }).format(n) + '%';
    const meId = () => { if (!S.me) { const u = inTG && tg.initDataUnsafe && tg.initDataUnsafe.user; S.me = u && u.id ? String(u.id) : 'g' + randHex(4); save(); } return S.me; };
    const baseLink = () => SHARE_LINK || location.href.split(/[?#]/)[0];
    const linkFor = p => baseLink() + '?startapp=' + p;
    const refLink = () => linkFor('r_' + meId());
    // A player's case fits into the link itself: author, trunk colour, NFTs by their number in the price list, name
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
    async function shareText(text, url) {
        if (inTG && tg.openTelegramLink) return tg.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text));
        if (navigator.share) { try { await navigator.share({ title: 'MathUP', text, url }); return; } catch (err) { if (err && err.name === 'AbortError') return; } }
        copy(text + ' ' + url); toast(t('copied'));
    }
    const STAR = '<svg class="st" aria-hidden="true"><use href="#i-star"/></svg>';   // the sign of Stars
    const val = n => `<span class="v">${STAR} ${nf(n)}</span>`;
    const name = o => o[S.lang];
    // Streamer mode: own sums turn into dots, numbers in the upgrader into bars
    const DOTS = '••••', BLANK = '\u2800';
    const own = html => S.hide.bal ? `<span class="v">${DOTS}</span>` : html;
    const meter = (p, cls = '') => `<span class="meter ${cls}"><i style="width:${clamp(p, 3, 100)}%"></i></span>`;
    const sum = v => { if (!S.hide.num) return val(v); const lo = Math.log(GIFTS[ORDER[0]].v * .6), hi = Math.log(GIFTS[ORDER[ORDER.length - 1]].v); return meter((Math.log(Math.max(v, 1)) - lo) / (hi - lo) * 100); };
    // History, newest first
    const log = (k, x) => { S.hist.unshift(Object.assign({ k, t: Date.now() }, x)); S.hist.length = Math.min(S.hist.length, 100); };
    const ico = (id, vb = '0 0 24 24') => `<svg viewBox="${vb}" aria-hidden="true"><use href="#${id}"/></svg>`;
    const logo = () => `<svg viewBox="0 0 48 48" aria-hidden="true"><use href="#i-logo"/></svg>`;
    const hue = id => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
    const dead = new Set();                 // picture addresses that already failed
    const snake = x => x.toLowerCase().replace(/ /g, '_');
    // lk is a look, [model, backdrop number]; without it the picture is the plain gift of the collection
    const pics = (id, lk) => {
        const nm = GIFTS[id].en, dir = snake(nm.replace(/[^A-Za-z ]/g, '')), out = PICTURES ? [PICTURES + id + '.webp'] : [];
        if (lk) out.unshift(ART + 'model/' + encodeURIComponent(nm) + '/' + encodeURIComponent(lk[0]) + '.png?size=512', ...REPO.map(u => u + 'models/' + dir + '/' + encodeURIComponent(snake(lk[0])) + '.webp'));
        return out.concat(REPO.map(u => u + 'webp/by_name/' + dir + '.webp'), ART + 'original/' + encodeURIComponent(nm) + '.png?size=512').filter(u => !dead.has(u));
    };
    const hash = x => { let h = 2166136261; for (const ch of x) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; return Math.imul(h, 2246822507) >>> 0; };
    const look = (id, salt) => { const m = LOOKS[id]; return [m[hash(id + salt) % m.length], hash(salt + id + 'b') % ORDINARY]; };
    // Today's offer for an upgrade: new every day and after every try, and exactly what a win pays out
    const offer = id => [whose(id), look(id, today() + '#' + S.stats.ups)[1]];   // the model the price is for, see whose()
    // Cases show a backdrop only when it is Black or Onyx Black. For all others the prize has just its model and collection
    // What players see of an NFT: the model and the collection. The backdrop only when it is Black or Onyx Black, all others stand on neutral grey with question marks
    const anyBack = lk => !lk || lk[1] < ORDINARY;
    const glowOf = lk => anyBack(lk) ? '' : ` style="--pg:${BACKDROPS[lk[1]][1]}"`;
    const lookHtml = lk => `<small class="lk">${t('model')}: <b>${esc(lk[0])}</b></small>${anyBack(lk) ? '' : `<small class="lk">${t('backdrop')}: <b><i style="background:${BACKDROPS[lk[1]][1]}"></i>${BACKDROPS[lk[1]][0]}</b></small>`}`;
    const tile = (id, extra = '', cls = '', lk = null, lazy = false) => {
        const src = pics(id, lk)[0], bd = !anyBack(lk) && BACKDROPS[lk[1]];
        return `<span class="g ${cls} ${bd ? '' : 'any'} ${src ? '' : 'no'}" style="--h:${hue(id)}${bd ? `;background:radial-gradient(circle at 50% 42%,${bd[1]},${bd[2]} 85%)` : ''}"><i>${GIFTS[id].en}</i>${src ? `<img src="${src}" data-id="${id}" ${lk ? `data-lk="${esc(lk[0])}"` : ''} alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" ${lazy ? 'loading="lazy"' : ''}>` : ''}${extra}</span>`;
    };
    document.addEventListener('load', ev => { const el = ev.target; if (el.tagName === 'IMG' && el.dataset.id) el.classList.add('ok'); }, true);
    document.addEventListener('error', ev => {
        const el = ev.target; if (el.tagName !== 'IMG' || !el.dataset.id) return;
        const was = el.getAttribute('src');
        dead.add(was);
        const next = pics(el.dataset.id, el.dataset.lk ? [el.dataset.lk, 0] : null)[0];
        if (!next) { if (!el.classList.contains('stk')) el.parentNode.classList.add('no'); el.remove(); return; }
        el.src = next;
    }, true);
    const best = (id, v = GIFTS[id].v) => { if (!GIFTS[S.stats.best] || v > (S.stats.bestV || GIFTS[S.stats.best].v)) { S.stats.best = id; S.stats.bestV = v; } };
    const preload = (id, lk) => { const u = pics(id, lk)[0]; if (u) { const im = new Image(); im.referrerPolicy = 'no-referrer'; im.src = u; } };
    const usd = n => { const x = n * MARKET.usd; return new Intl.NumberFormat(S.lang, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: x < 100 ? 2 : 0, minimumFractionDigits: x < 100 ? 2 : 0 }).format(x); };
    const day = d => new Intl.DateTimeFormat(S.lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z')).replace(/\s?[гр]\.$/, '');
    const hue0 = c => { const [h, sat, l] = TINT[c.box]; return `--hue:${c.hue}deg;--gl:${GLOW[c.box]};--tint:hsl(${(h + c.hue) % 360} ${sat}% ${l}%)`; };
    const trunk = (c, open, cls = '') => {
        const k = open ? '1' : '0', [x, y, w, m] = TRUNKS['s' + k], src = c.face && pics(c.face, c.flk)[0];
        return `<span class="tr ${cls}" style="${hue0(c)}"><img src="${TRUNKS[c.box + k]}" width="600" height="${TRUNKS['h' + k]}" alt="" draggable="false">${src ? `<img class="stk" loading="lazy" decoding="async" src="${src}" data-id="${c.face}" ${c.flk ? `data-lk="${esc(c.flk[0])}"` : ''} style="left:${x}%;top:${y}%;width:${w}%;--m:matrix(${m})" alt="" draggable="false" referrerpolicy="no-referrer">` : ''}</span>`;
    };
    const caseBy = id => CASES.find(c => c.id === id) || PLAYER.get(id);
    const giftBy = uid => S.gifts.find(g => g.uid === uid);
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    for (const k in Haptic) { const f = Haptic[k]; Haptic[k] = x => { if (S.vib) f(x); }; }
    // Soft synthetic sounds, so there are no files to load. Low, rounded tones in one key (C), with a light room echo
    // Recordings: Kenney (kenney.nl), qubodup, StarNinjas and other OpenGameArt authors, all CC0. Cut and softened for this game
    const SND = {
        chip0: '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BwAGAAcACQAJAAoACgAJAAcABAADAAIAAQD//////v/8//z//f/9//3/+//5//n/+f/8////AAAEAAkADQARABUAGAAbABwAGwAbABwAHgAgACEAIgAkACYAKAAoACYAJQAkACIAIAAeABsAFwAVABQAEwASABAADgAMAAkACAAFAAMAAQAAAAAAAAD+//3//P/7//r/+P/3//f/+P/4//n/+f/5//j/+f/5//r/+//9//7//v/+//3//f/9//3//f/9//z//P/7//z//P/8//3//v/+/////////wAAAAAAAAAAAAD///////8AAAAAAAABAAEAAgACAAEAAQABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAEAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==',
        chip1: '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sv9gAIQA5/9p/7X/MwDu/03/W//X/9//nf+M/9P/TAAGAEj/h/9FABcAg/9O/6r/FwDf/1D/ff8dACQAt/+Y/8f/yf+x/6H/q/++/6D/gP+///3/5//D/67/ov+7/8z/u/+1/9H/9f/X/6T/vv/z/wQA9v/C/7n/9P/r/8f/xP/R/+L/rv9o/3z/qf+1/7j/jf96/4v/gP+E/4v/rv/N/4f/a//D/9L/wf/b/63/oP/R/7f/mv+u/8f//v8PAM//1v8BAOX/y//W//P/FQApACgAPABZAFYADQDT//r/IQAiABYACwA5AIIAXwAfAC8AbABoAAIA0/8wAGgAOQAfADwAYQBNABMADwApACkAEAD4//z/IgAUAOX/5P8IACYAHwAAAAkAVgBxADQADgBAAG4ARAAgAEQAaABSAC0AIgBPAGYANQAiAE4AZwBYACMACwA3AEQAFwALABUAEQAAAOP/3//k/9f/y//U/9//7//7/wEAGAAZAPb/9P8JAPT/7f8IAPz/1f/Q/+r/9P/T/7z/4f8TABgA9P/Z//X/DADX/5b/of/g/wIA5P+7/8n/7P/e/77/t/+9/7v/oP+O/7D/yv+0/5v/o//B/8j/q/+q/9f/8v/g/7H/tP/z/woA2f+s/77/7f/y/8v/zf/t//v/9f/u//j/DAAMAPj//P/+/+H/1//w//r/9P/z/+//+P8BAPH/7f8FABkACgD3/woAKgAZAO7/6f8BAAEA6P/u/xYAHwD5/+P/+/8aAAgA4f/d/wIAFgABAO//CQAkABkABwABAAsAHQAYAAEACgAnACsAHwAXACQALwAXAAAAAAAJAAwAAwD0//P/AQASABMAAQD8//////////H/7f/+////9f/9/wsAGwAXAPz/9/8BAAkABQD7/wMAHQAcAAcAAgANABcACgADABIAHgAaAAoAAwAXACYAFwAIAAcAFAAfABAAAAAIABgAHwAWAAcADQAcABcABgD7/wUAFAAMAAMABgANABMADQAGAA4AFgAOAAAA/v8TABkACQAIABIAFgARAAMAAAALAAwABAD8//n/AAD///L/7P/y///////w/+v/8//3/+7/4P/i//D/8P/l/+j/9//6/+7/7P/3//7/+v/1//r/BQAHAAEAAQAIAAkA///2//j/+f/3//j//P8AAP7/+P/6/wAA+//w/+7/+P/+//v/9f/2//n/9//2//n//f/+//z//P8AAAAA/f/5//r//f/9//v//P///wEA/v/6//r//v/+//v/+P/6/////v/6//n///8DAAEAAAACAAUACQAIAAcACAAJAAgABgAGAAgACQAIAAgACwANAAsACgALAA0ADAAJAAYABgAIAAYAAgACAAYACAAHAAYABwAIAAgABwAHAAgACQAKAAkACAAKAAoACQAIAAYABwAIAAcABQAFAAcABwAFAAQABwAHAAUABAAEAAUABQACAAIABQAGAAUAAwAEAAUABAACAAMABQAHAAUAAwAEAAUABAACAAIAAwAEAAIAAgACAAIAAQAAAAAAAQABAAEAAQACAAIAAgACAAIAAgACAAIAAQABAAEAAQABAAEAAQAAAAEAAQABAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==',
        chip2: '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+f/8//z/+f/2//f//f/+////BAAAAPf/AAAJAAEA//8AAPz/AQAMAAkABwAGAAEA+v/5/wAACQAQABAACAD+//z/+//6//n/AAAIAAoABgAGAA4ADwAFAP3//f8DAAgABwAGAAUACAAMAAwACQAFAAAA/v8EAAQABAADAAAA//8CAAQAAQACAAQABwAGAAIA//8BAAAA/P/8//7/AAABAAIAAAAAAAEAAAD+/wAAAgABAAIAAgAAAP//AAD//wAAAQAAAAAA///8//3//v//////AAADAAMAAQABAAIA///9////AAAAAAAAAQAAAAEAAQABAAAAAAAAAAAAAAAAAAAAAAAAAAIAAgACAAIAAAD//wAAAAAAAAEAAAABAAEAAAABAAIAAQABAAEAAQACAAIAAgACAAEAAQAAAAEAAAAAAAAAAQACAAEAAQABAAEAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==',
        peg0: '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MQAyACoAJAAeAB0AHAAcABwAGQAOAAMAAQAEAAgADwAaACYALQApACcAJwAjACMAJAAfAB4AIgAkACEAIwAlACAAGwAbAB8AIQAlACkAKgApACoAKQAkACEAHwAaABQAFAATAA4ADgAQABAAEQAUABgAGQAYABkAGQAcAB8AHAAYABMADgAKAAcABQAGAAkADAAQABIAEQARABYAFwAYABkAGAAZABkAGAAWABMADwAKAAIA/P/5//j/+f/6//v/+v/5//z///8EAAYABAAFAAQAAgAEAAUACAAOABQAGgAcABwAGgAYABQAEAAMAA0AEAASABMAEwARAA0ACgAIAAMAAAAAAAAA/P/5//n/9//y/+//8P/z//f/9//3//n/+////wMABQAHAAcABgAHAAYABQAGAAgABwAHAAQAAgAAAAAA//////3/+v/3//X/9P/1//j/+P/3//f/9v/1//T/9f/4//r//P///wIAAwADAAQABQAGAAYABwAIAAcABwAJAAoACwAJAAcABgAEAAIAAgABAAAAAAD///7//v/9//3//P/8//z/+//7//z//f/+////AAD///7//f/8//3//v/9//z//P/8//z//f/9//3//f/8//z//f/9//3//f/9//7//v///wAAAAD///////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP///////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        peg1: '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MQAzADQAOQA3ADEALAAcAAcA/v/2/+3/7f/0//z//v///wAA+//0//L/9P/y/+3/7v/1//f/+v8HABEAEgAaACMAJgAoACcAIwAeABoAGgAaABIADwASAA8ADAAKAAsACwAJAAsADAAKAAYAAQAAAAAA//////3//f/8//n/+P/5//v/+v/4//3/AQACAAEAAQAAAP7/+v/3//X/8//u/+//7v/v//P/9//5//r//v8CAAIAAwAEAAQAAwABAAEAAQD///3//f////3/+v/5//r/+v/5//j/+P/5//j/+f/7//7/AAAAAAAAAAAAAAAAAgAEAAYABQADAAEAAAAAAAAA///+/wAAAwACAAEAAAAAAP////////z/+f/4//n/+v/6//z/+//7//7/AQACAAIAAgADAAQABQAFAAYACAAIAAYABgAGAAYABQACAAAAAAAAAAAAAAAAAP///v/9//v/+f/4//b/9v/1//T/8//z//P/8v/z//P/9P/2//f/9//5//v//P/9//7/AAACAAMABAAFAAYABgAGAAYABQAFAAUABQAFAAQAAwACAAEAAQAAAP/////////////+//7///////////////7//f/9//z//P/6//n/+P/4//j/+P/5//r/+//8//z//f/9//3//f/9//3//f/+//////8AAP/////+//7//v/+//7//v//////AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        peg2: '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IwAoACgAJAAdABYAFAAbACIAIQAeAB8AJQAoACgAJQAjACAAHwAbABkAGgAZABsAHwAkACsALQArACcAIgAgAB4AGgAXABYAGwAhACcAJwAkACIAHAAWABMAEwASABMAFgAZAB0AHgAdABoAFQAOAAkABwAIAAsADQAOABIAFgAZABUAEAALAAkACAAGAAUABgAIAAgACgALAAwACQAHAAYAAgAAAAAAAAAAAAMABgAIAAcABgAIAAkABwACAP//+//4//n/+//9/wAAAAACAAUABwAEAAEAAQADAAMAAQABAAMAAwACAAIAAgADAAMAAgACAAIAAQACAAIAAwAFAAYABgAEAAIAAAAAAAEAAAABAAEAAgACAAMABAAGAAUAAwACAAIAAQABAAEAAQACAAIAAQAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAQAAAAAA/v/8//z//P/8//z//P/9////AAAAAP///v/9//3//P/7//v/+//8//7//////////v/+//7//f/8//v/+//7//v//P/+//7//v/8//z//f/9//z/+v/6//r//P/8//3//v////////////7//v/9//3//f/9//3//f/9//3//f/9//7//v/+//7//v/+//7//v/+//7//v/+///////+//7//////////v/+//7///////7//////////v/+//7//v/+//7/////////////////////////////////////////////////////////////////////////AAAAAAAAAAAAAP////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        open: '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qqqqqqqqqqqq//tIxMqDz4yGiAewyogAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
        stop: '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MwAOAA0AJwAuACYAOgBVADgABAD2////AADq/+f/BAAEANn/0P///yEAGADx/+r/AgAIAOb/2P/9/wsA8//r//3/CQAMAP3/6f/1/w4AEAAAAAgADQDj/8H/3P/3/93/yP/f//X/5//P/87/xv+4/8//6f/E/6T/zv/7/+b/0f/o/+v/yf/E/9T/wP+x/73/wf+z/67/tP+3/7T/tP/M/9D/sv+j/7z/1v/T/83/3//1/+7/3//q/wAA+v/h/9v/4P/Z/+L//P/9/+n/+v8UAPz/4//4/w8A/f/k/+3/9P/X/7r/yP/q//P/3v/G/8r/3//q/9j/wf/D/9j/2P/E/8P/0v/U/8n/vv+8/77/wP+4/7b/yv/b/87/uv+7/8D/w/++/7X/qv+q/73/1P/e/9X/zf/P/8//z//j/wEAAwD4//v/+//y/+r/8f8GABQACAD2/+r/9P8PABYACgAGAP7/9P/3//v/9f/u/93/yf/Q/+L/9/8GAAYAAgAFAAUA/v8OACQAGwAHAAsAHgAmACcAJQAsADYAMQAcAA8AHQAuACYAFAATAB8AHwAdACEAHQATABAAEwAbACcAMgAwACQAHwA2AEkAQgBHAFgAQgAjACIAIAAVABYALgA8ADYANABNAFYASQBGAEEAMQAlACsAOgA4AC0ANgA8ACYAFQAQAA4AEQAKAAUAEwAaABMADwAOAAoAAwD4//f/9v/y////CwAJAAYACwAJAPr/+f8KABQADwAiADYAKgAiACYALwAuAB4AGQAgABUADgAVAAsA/v8DAAsAEwAaABoAGgAVABYAKQAoAAsABQAUABgACgD+/wYAGAAeABUACgAJABQAFgAMAAQADgArACoAEQAQAB4AGQAUABIABgAHAAwACwAOAA4ACQAHAAAA+v/8//r/9v/0//z/CwAMAPv/8v8AABAACgD//wkAGgAWAA8AFgAVAAwACAAIAAQAAAAJAAsAAgANAB8ADwD6/wQAEQAJAPn//f8MAA8AAgD+/wMAAQD8//r/+f/9/wYACAAJABAAFgAWABUAEAAJAAoACwAJAA8AGwAcAA4ABwANAAwABAADAPz/8P/q//L/9//0//T//f8AAP3//f8BAAMAAgABAAAA/////wAA+f/4/wUACwAGAAIAAAD8//v/9v/z//f/9P/x//f/AAADAP7/+////wEAAAAAAP//+P/1//L/8P/x//H/8f/y//P/9f/0/+//8P/6//3/9v/3//r/9v/z//b/9P/x//H/8f/y//T/+/8CAA0AFwARAAkACwAMAAgACgAKAAsAEAASAA8ADAARAB0AIwAeACAAIAAbABYADwADAPr/+P8EAA4ACgAOABMAEQAWAB4AGgAWAB8AKwAtACUAJQAsACcAKAAqAB4AGwAiACMAIgAiACIAJQAjABoADwALABYAIAAcABYAFQAUABIAEQAYAB8AIQAnAC4ALQAuADAAJgAjACgAJgAdABcAHgAoACIAGQAZABEADAAPAA0ADAARAA8ACQACAP7/AwAKAAYAAAABAAcACQAFAAQACAAJAAMA9//0//r//f/5//L/7//y//L/7P/q//H/+f/9/wAABgAKAAoADAAIAP7//P8BAP3/+f///wUACQAJAP//9v/4//v/9v/w//P/+//9//r//f8EAAUAAAD9//v/+//7//f/9//5//f/7//l/+H/5P/i/93/5f/v/+7/6//p/+b/6P/x//b/9P/y//b/9v/0//X/9v/z/+3/5f/i/+j/8P/2//X/8f/w/+7/6//s//P/9f/x/+3/6//t/+3/6//p/+b/5v/q/+j/5//u//T/8v/v//D/8P/r/+z/7//w/+//7v/w//D/7//t/+3/7f/r/+j/4//g/+T/5P/d/9j/2f/e/+T/4//j/+j/6v/n/+f/7P/v/+z/5//q/+3/5//m/+v/8f/0//T/8f/w/+//8f/y/+//7v/v/+//7v/u//H/8v/2//z/+//0/+//8v/0//L/8f/z//f/9//0//b/+f/7//3//v8AAP7/+//9//3/9f/x//T/9P/0//H/7P/p/+z/8f/y//H/8//2//X/8P/w//T/9f/2//r//P/3//P/9f/7/////P/8/wAAAAD9//7//f/9/wEABAAEAAAAAAAFAAYAAQAAAAUABgAEAAUABwAIAAkADAAKAAQAAQD+//j/8//0//f/9f/x//T/9//0//L/8P/z//f/9f/z//b/9f/z//T/9v/4//f/+f/7//n/+P/7//z/+f/4//f/9//3//j//f8AAAAA//////3/+//7//r/+v/4//j/+v/4//j/+f/3//T/9P/4//7////8//v/+v/3//X/9f/2//f/+P/3//b/+P/8//7//f///wAA/f/7//n/+f/8/////v/6//z///////z/+//+/////f/6//j/9f/z//T/8v/y//X/+P/3//j//f////3//P/8/////v/9//v//P/9//////8AAAIAAgAAAP//+//4//n/+v/6//v/+//7//r/+P/6//z/+//8//7//v/8//3///8AAAAAAAABAAAA///+//z//P/8//z//f/9//3//v//////AAAAAP///v/+//7//P/7//z//f/+//7//v8AAAMAAgAAAAAA///9//v/+v/8//z//f////7//f8AAAAAAQACAAIAAAAAAAEAAwAEAAIAAAAAAAAAAAAAAP7///8BAAIAAQABAAAAAAAAAP///v///wAAAgABAAAAAAAAAAAAAAAAAP///f/8//3//v/+//7//f/8//3//v/+//7//v/+//z//P/9////AAD///7//P/8//3//f/+//7//v/+//z/+//7//r/+f/4//j/9//4//n/+v/5//r//P/6//r//f/+//7//P/7//z//P/7//v/+//7//v//f/+//7//v8AAAAAAAD9//3///8AAAAA//8AAAAAAQABAAIAAwADAAMAAgABAAIAAQAAAP//AAABAAIAAgADAAYABgAFAAYABwAGAAUABgAGAAUABQAFAAUABQAGAAYABgAFAAUABgAGAAUABgAIAAgABwAHAAcACAAHAAYABQAFAAUABAAEAAQAAwADAAQAAwACAAIAAwADAAMAAwACAAIAAwADAAMAAwAEAAQABAAFAAUABQADAAMAAwADAAMABQAGAAYABgAGAAYABgAGAAUABAADAAMAAwACAAEAAQABAAEAAgABAAEAAgACAAIAAQAAAAAAAAABAAIAAgADAAUABQAEAAQAAwACAAIAAgADAAMABAAEAAQABAAGAAYABgAGAAYABgAGAAYABwAIAAgABwAGAAYABgAGAAYABQAFAAQABAAEAAQABAAEAAQAAwADAAMAAwACAAIAAgACAAIAAgACAAIAAQABAAIAAgACAAIAAgABAAIAAQABAAEAAQAAAAAA/////////////wAA//////////8AAAAAAQABAAEAAQAAAAEAAQACAAEAAQAAAAAAAAAAAAAAAAAAAAAA//////7//v/+//7//////wAAAAAAAP////8AAAAA/////wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAQABAAIAAgACAAIAAgABAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAQABAAAAAAAAAAAAAAAAAAAAAQABAAEAAAABAAEAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAQABAAEAAQABAAEAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA////////////////AAAAAAAAAAAAAAAAAAAAAAAA//////////////////////////////////8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
        win: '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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tIxIwDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tIxIwDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tIxIwDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV',
        top: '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YCxmwVLlQsCWPAgCQscb6MyUey/HAxFSA8Ljq+BQeMUoVCxFza/pmW3235tVhYweLDyi9tfAsMHCXkOUXHq5RGoD7vE9dtscTibSZcKIiApEQT68wAyHMKQ1DdKURxrIOey2nlEzxHkGXDyOsdaxAoLLHJTBLKjB8njR8uJBMfayVJScUNA9LHB2HEiSsqy4ljN7O6quCxzE//tIxCoAFtIJZbj1gBmOvO63jHACDSVSIpJNhu380H9lF/b7w8DoTNElb3v////z5WOsPZ44DgbATATGHHkIA/LnNJ6xomICnln/////+bks/sp7315zx1sNCnY9lsp9tThv//////9f/////+ioclNeJZoGD/ALXbKokkSAUL5OphQw5KcnPXqiyR2hxx231c51NNNNXN3/U2jmnOrHHVbOOO6nZx1jTV9dP///NZP/801qmzdR0RSI8LRWCI2O5v//////////c5TZx46yjpEoKxaSHV6PKgUJKotkmEVZRxkNvZ+18GDaqTibO5N6TWzmkjMf/b5SjdLG//tIxBAADClFYeMEVMGNJut81hXYZmtm4Wbmmi/F5qJ39agIgn1mU1fo7v9s7GEs5VVuvTo7vqzu8cwgp7YnX/c9FL4kZDREBMfGnqIsGirpEaVhv+VAHWnJldmiAUZ/iCC0qaYTrD0FcYQfBv3FMFjHthJyATiUbIdbMI3W9WgmLHLRJLrQmb6pORm33Y6mMODg0FKORELVbf/r9EdNX6/93UjIevVzD2bv//9X/W2B2rcND9Z+73FKG1FrmjbRacvdEG8FL5okal5I+sknSY6TDZNa+q+YYlJYZsZlLDVsmkPSrTttp2yud9qbH6dc7b7FatPz/yk/Uz37//tIxCEADG3haaaM85GEvCu00Yn6fXXb691nMYWNZER0SdSv//+nT9ERNv//2s1P3CVA6z/EwCl9TiSIBKU+dClesmBezIYxY7mYJfYMWN5ZUyDRkQC0d0DxQWUPqP3BtMtKXw0wiwQgroGHFvQbRsvLofrMTYlbkIyMibzP/depfRDWOEKVq01////O/f////7PnXf1DHoAlpmGVksaMl3/3A5GiQbPGIIziIAgBkNhAkJ+wt+zIscTDHMMM3ud9mtjQ1Y+bd+b1TMiKKq3/9eab0+jKOEWKVi/7f/8yVMJv1+j//9VRTEUDDHRxJ0alFT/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My4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqpMQU1FMy4xMDCqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq//tIxIwDwAABpAAAACAAADSAAAAEqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq',
        soft: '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',
        lose: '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VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//tIxIwDwAABpAAAACAAADSAAAAEVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV'
    };
    const Sound = {
        ac: null, out: null, buf: {}, turn: 0,
        wake() { if (!S.sound) return; try { if (!this.ac) this.setup(new (window.AudioContext || window.webkitAudioContext)()); if (this.ac.state !== 'running') this.ac.resume().catch(() => { }); } catch (e) { } },
        rest() { if (this.ac && this.ac.state === 'running') this.ac.suspend().catch(() => { }); },
        setup(c) {
            this.ac = c; this.out = c.createGain(); this.out.gain.value = .9;
            const glue = c.createDynamicsCompressor(); glue.threshold.value = -14; glue.ratio.value = 3;
            this.out.connect(glue); glue.connect(c.destination);
            for (const k in SND) {
                const b = atob(SND[k]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
                try { const p = c.decodeAudioData(a.buffer, x => { this.buf[k] = x; }, () => { }); if (p && p.catch) p.catch(() => { }); } catch (e) { }
            }
        },
        // rate changes the pitch a little, so the same recording never repeats exactly
        play(k, vol = 1, rate = 1) {
            const c = this.ac, b = this.buf[k]; if (!S.sound || !b || !c || c.state !== 'running' || document.hidden) return;
            const n = c.createBufferSource(), g = c.createGain(); n.buffer = b; n.playbackRate.value = rate; g.gain.value = vol; n.connect(g).connect(this.out); n.start();
        },
        some(k, vol, wide) { this.turn = (this.turn + 1 + (Math.random() < .5 ? 1 : 0)) % 3; this.play(k + this.turn, vol * (.85 + Math.random() * .3), 1 + (Math.random() - .5) * wide); },
        tick() { this.some('chip', .42, .14); },   // the reel: casino chips
        tap() { this.some('peg', .3, .1); },       // the wheel: a flapper on the pegs
        open() { this.play('open', .9); }, stop() { this.play('stop', .5); }, soft() { this.play('soft', .7); }, lose() { this.play('lose', .8); }, upLose() { this.play('lose', .85); }, win() { this.play('win', .75); }, upWin() { this.play('win', .8, 1.06); }, top() { this.play('top', .9); }
    };
    const beat = () => { Haptic.tick(); Sound.tick(); };
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let calm = false;
    const setCalm = () => { calm = !!S.calm; root.classList.toggle('calm', calm); };
    setCalm();
    const rnd = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
    const priceOf = g => worth(g.id, g.k);
    const newGift = (id, lk, k) => { const g = { uid: S.uid++, id, lk: lk || look(id, String(rnd())) }; if (k && k !== 1) g.k = k; S.gifts.unshift(g); return g; };

    // The server: every action goes there and comes back with the result and the player's new data. The page only shows it
    let priceV = '', alive = 0;
    const RULES = sha256(BUILD + D.raw).slice(0, 10);   // the program and the data files together: page and server must have the same ones
    class Refusal extends Error { }
    const ownKeys = ['balance', 'free', 'gifts', 'uid', 'dailyAt', 'promos', 'sent', 'fair', 'dep', 'friends', 'mine', 'drops', 'outs', 'stats', 'me', 'by', 'rk', 'cow'];
    async function server(act, args = {}, long = 45000) {
        const body = Object.assign(args, { init: tg.initData, do: act, rid: randHex(8), v: priceV, b: RULES, day: today() }), end = Date.now() + long;
        let d; for (; ;) { d = await ask(GIFT_API + '/play', Math.min(60000, long), body); if (!d.again || Date.now() > end) break; await wait(2000); }   // the same rid: the server never does one action twice
        if (d.now) SKEW = d.now - Date.now();
        if (d.day) DAYKEY = d.day;
        if (d.view) {
            for (const k of ownKeys) if (d.view[k] !== undefined) S[k] = d.view[k];
            S.hist = d.hist || (d.log || []).concat(S.hist).slice(0, 60); alive = Date.now(); if (!d.prices) loadMine(); save();
        }
        if (d.prices) { priceV = d.v; takePrices(d.prices); }
        if (Array.isArray(d.promo)) { for (const k in PROMO) delete PROMO[k]; for (const k of d.promo) PROMO[k] = PROMO_BONUS; }
        if (d.error) throw new Refusal(d.error);
        return d.res || {};
    }
    // Why nothing happened, in words
    const whyNot = e => { const k = { prices: 'svPrices', changed: 'svPrices', build: 'svBuild', blocked: 'svBlocked', 'too many': 'okMany', gone: 'svGone', sending: 'outLocked', free: 'freeLock', waiting: 'svWaiting', 'used code': 'promoUsed', 'no code': 'promoNo', 'open it in Telegram': 'svOld', 'no pay': 'payOff', 'no group': 'svNoGroup', 'done already': 'svDone' }[e instanceof Refusal ? e.message : '']; return t(k || 'failT'); };
    // After a refusal the page is drawn again with fresh data
    function refused(e) {
        Haptic.note('error'); if (e instanceof Refusal && ['build', 'blocked', 'open it in Telegram'].includes(e.message)) { deadWhy = e.message; dropSheet(); stack = [{ s: 'dead' }]; render(); return; }
        if (cur().s === 'upgrade') { cur().result ? 0 : syncUpgrade(); renderBar(); } else redraw();
        syncBalance(); syncMain(); toast(whyNot(e));
    }
    let deadWhy = '';
    // Coming back to the game after a while: withdrawals and gifts from friends may have changed meanwhile
    const sync = async () => { if (!LIVE || busy || !S.me || Date.now() - alive < 5000) return; try { await server('state', {}, 10000); if (!busy && !sheet && ['profile', 'items', 'history', 'friends', 'mine', 'home'].includes(cur().s)) redraw(); if (!busy) syncBalance(); } catch (e) { } };

    // Stand-in for a server call: waits, then fails once if the demo switch is on
    async function request(ms = 650) {
        await wait(calm ? 200 : ms);
        if (S.fail) { S.fail = false; save(); throw new Error('offline'); }
    }

    // From the tap to the prize, in milliseconds
    const SPEED = D.settings.times.upgrade;   // upgrades, by the switch on the wheel
    const CASE_TIME = D.settings.times.case;                        // cases always take the same time, and Skip ends them at once
    const LID = 1080, LINES = 220;                 // the lid opens and the reel comes into view, and only then the pointer lines are drawn
    const total = () => SPEED[S.fast ? 'fast' : 'normal'];
    let skipped = false, spinFrom = 0;
    function startSpin() { skipped = false; spinFrom = performance.now(); }
    const spent = () => performance.now() - spinFrom;
    // The main button turns into Skip. The first moments are ignored, so a double tap doesn't skip by accident
    const trySkip = () => {
        if (spent() < 400 || skipped) return;
        if (skipSpin) return skipSpin();
        skipped = true; Main.set({ text: t('skip'), busy: true, chrome: Main.cfg && Main.cfg.chrome });   // still waiting for the server: the prize shows as soon as it answers
    };
    const skipButton = shiny => Main.set({ text: t('skip'), on: trySkip, chrome: shiny });
    function onSkip(end) { skipSpin = () => { skipSpin = null; skipped = true; end(); }; }
    // A pause that Skip cuts short
    function pause(ms) {
        if (skipped || calm) return Promise.resolve();
        return new Promise(done => { const id = setTimeout(() => { skipSpin = null; done(); }, ms); onSkip(() => { clearTimeout(id); done(); }); });
    }
    const easeOut = p => 1 - Math.pow(1 - p, 4);
    // Normal speed: starts slowly, picks up over the first part (UP), then slows down to the end
    const UP = .38, FADE = 2.4, SLOW = .07, RAMP = UP * (1 + SLOW) / 2, TOP = 1 / (RAMP + (1 - UP) / (FADE + 1));
    const easeRide = p => p < UP ? TOP * (SLOW * p + (1 - SLOW) * p * p / (2 * UP)) : TOP * (RAMP + (1 - UP) / (FADE + 1) * (1 - Math.pow((1 - p) / (1 - UP), FADE + 1)));
    const spinEase = () => S.fast ? easeOut : easeRide;
    // Runs step(0..1). Skip jumps straight to the end
    function animate(ms, step, ease = easeOut) {
        if (skipped) { step(1); return Promise.resolve(); }
        if (calm) ms = 400;
        return new Promise(done => {
            const start = performance.now(); let over = false;
            const finish = () => { if (over) return; over = true; step(1); done(); };
            onSkip(finish);
            const frame = now => {
                if (over) return;
                const p = clamp((now - start) / ms, 0, 1);
                if (p < 1) { step(ease(p)); requestAnimationFrame(frame); } else { skipSpin = null; finish(); }
            };
            requestAnimationFrame(frame);
        });
    }
    function setBusy(on) {
        busy = on;
        if (!on && skipped) { skipped = false; Main.hold = performance.now() + 500; }   // a second tap on Skip must not spend anything
        $('#app').classList.toggle('busy', on);
        if (ver('6.2')) on ? tg.enableClosingConfirmation() : tg.disableClosingConfirmation();
        syncBack();
    }
    function syncBack() { Back.set(!busy && (sheet ? !sheet.lock : stack.length > 1)); if (!nativeBack) renderBar(); }

    let toastT;
    function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200); }

    let balT;
    function syncBalance(to = S.balance) {
        cancelAnimationFrame(balT);
        const from = shownBalance, t0 = performance.now();
        const run = now => {
            const p = clamp((now - t0) / 450, 0, 1);
            shownBalance = Math.round(from + (to - from) * p);
            const el = $('#bal'); if (el) el.textContent = S.hide.bal ? DOTS : nf(shownBalance);
            if (p < 1) balT = requestAnimationFrame(run);
        };
        run(t0);
    }
    const left = () => Math.max(0, S.dailyAt + FREE_TIME - Date.now() - SKEW);
    const freeOk = () => S.dep >= FREE_DEP || S.sent.length > 0;   // S.sent: the NFTs this player topped up with
    const clock = ms => { const s = Math.ceil(ms / 1000), d = Math.floor(s / 86400), p = n => String(n).padStart(2, '0'); return `${d ? t('dayS', { n: d }) + ' ' : ''}${p(Math.floor(s / 3600) % 24)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };

    if (LIVE) for (const l of ['en', 'ru']) Object.assign(COPY[l], D.texts.inTelegram[l]);

    /* =====================================================================
       5. Navigation
       ===================================================================== */
    // The four menu tabs are roots, everything else opens on top of them
    const TABS = ['home', 'cow', 'upgrade', 'profile', 'topup'];
    let lastUp = null;
    function openTab(name) {
        if (name === cur().s && stack.length === 1) { $('#screen').scrollTo({ top: 0, behavior: 'smooth' }); return; }
        if (name === 'upgrade') {
            if (cur().s === 'upgrade') return;
            const keep = lastUp && (lastUp.uids.length ? lastUp.uids.some(giftBy) : lastUp.stars || !S.gifts.length);
            return go(keep ? lastUp : upEntry(null));
        }
        go({ s: name });
    }
    function renderTabs() {
        const on = stack.length === 1 && TABS.includes(cur().s);
        $('#tabs').hidden = !on;
        $('#app').classList.toggle('tabbed', on);
        if (on) $('#tabs').innerHTML = [CASES_ON ? ['home', 'i-case', 'cases'] : ['home', 'i-rocket', 'rocket'], ['cow', 'i-cow', 'cow'], ['upgrade', 'i-up', 'upgrade'], ['profile', 'i-me', 'profile'], ['topup', 'i-add', 'topupTab']].map(([v, i, l]) => `<button class="${cur().s === v ? 'on' : ''}" ${cur().s === v ? 'aria-current="page"' : ''} data-a="tab" data-v="${v}">${ico(i)}${t(l)}</button>`).join('');
    }
    function go(entry, reset) {
        const top = cur(); top.scroll = $('#screen').scrollTop;
        if (top.s === 'upgrade') lastUp = top.result ? upEntry(top.result.uid) : top;
        stack = TABS.includes(entry.s) ? [entry] : reset ? [{ s: 'home' }, entry] : stack.concat(entry);
        dropSheet(); usePrices(); render(true);
    }
    function back() {
        if (busy) return;
        if (sheet) return closeSheet();
        if (stack.length > 1) { stack.pop(); usePrices(); render(true); }
    }
    let depth = 1;                  // how many pages lay on each other the last time
    function render(anim) {
        const e = cur(), scr = $('#screen'), app = $('#app'), from = scr.dataset.v, turn = anim && !calm && from !== e.s, old = turn && leaveSpace();
        $('#bar').hidden = e.s === 'boot' || e.s === 'dead' || e.s === 'minor'; $('#demo-line').hidden = $('#bar').hidden || LIVE;   // the line is only for the demo in a browser
        $('#demo-line').textContent = t('demoLine'); scr.dataset.v = e.s;
        root.lang = S.lang;
        const html = VIEWS[e.s](e), own = e.s === 'boot' || html.includes('class="space"');
        scr.innerHTML = own ? html : spaceHtml() + html; scr.classList.toggle('sky', !['boot', 'home', 'cow', 'upgrade'].includes(e.s));
        scr.classList.remove('in');
        const fly = turn && scr.querySelector('.space');           // between two pages in space the camera turns, other pages just slide in
        if (anim && !fly) { void scr.offsetWidth; scr.classList.add('in'); }
        scr.scrollTop = e.scroll || 0;
        renderBar(); renderTabs(); syncBack(); chrome();
        if (READY[e.s]) READY[e.s](e);
        fillGoals();
        Main.set(sheet ? sheet.main : MAIN[e.s](e)); placeMain();
        if (fly) { const [a, b] = [from, e.s].map(s => VIEWPOINT[s]); turnSpace(old, ...(a && b ? [Math.sign(b[0] - a[0]), b[1] - a[1]] : [0, stack.length < depth ? -.6 : .6])); }   // a page on top lies below, the way back leads up
        depth = stack.length;
        if (!S.adult && !sheet && !['boot', 'dead', 'minor', 'doc', 'support'].includes(e.s)) ageSheet();
    }
    function ageSheet() {
        openSheet(`<div class="gate">${logo()}<h2>${t('ageT')}</h2><p>${t('ageB')}</p>
    <p class="gate-l">${t('ageL')} <button data-a="doc" data-v="agree">${t('agreeT')}</button>, <button data-a="doc" data-v="privacy">${t('privacyT')}</button></p>
    <button class="pill q" data-a="minor">${t('ageNo')}</button></div>`, { text: t('ageYes'), on: () => { S.adult = true; save(); sheet.lock = false; closeSheet(); } }, true);
    }
    const syncMain = () => Main.set(sheet ? sheet.main : MAIN[cur().s](cur()));

    function renderBar() {
        const showBack = !nativeBack && stack.length > 1;
        $('#bar').innerHTML = `
    ${showBack ? `<button class="back" data-a="back" aria-label="${t('back')}" ${busy ? 'disabled' : ''}>${ico('i-back')}</button>` : ''}
    <div class="brand">${logo()}${showBack ? '' : '<span>MathUP</span>'}</div>
    ${LIVE ? '' : `<button class="demo ${S.next !== 'rnd' || S.fail ? 'on' : ''}" data-a="demo"><span>${t('demo')}</span></button>`}
    <div class="bal"><button class="bal-n" data-a="topup" aria-label="${t('balance')}: ${S.hide.bal ? DOTS : nf(S.balance)}. ${t('topup')}">${STAR}<span id="bal">${S.hide.bal ? DOTS : nf(shownBalance)}</span></button><button class="bal-p" data-a="tab" data-v="profile" aria-label="${t('profile')}">${ava()}</button></div>`;
    }

    function openSheet(html, main, lock) {
        const was = !!sheet;
        sheet = { main, lock };
        $('#sheet').classList.toggle('lock', !!lock);
        const el = $('#sheet');
        el.innerHTML = `<button class="cls" data-a="closeSheet" aria-label="${t('close')}">${ico('i-x')}</button>` + html;
        if (!was) el.scrollTop = 0;
        $('#app').classList.add('sheet-on');
        Main.set(main); syncBack();
        if (!was) el.focus({ preventScroll: true });
    }
    function dropSheet() { sheet = null; $('#app').classList.remove('sheet-on'); }
    function closeSheet() {
        if (!sheet || busy || sheet.lock) return;
        dropSheet(); syncMain(); syncBack();
    }

    /* =====================================================================
       6. Screens
       ===================================================================== */
    let homeF = 'all', homeQ = '', homeAll = {};
    const SHOW = D.settings.casesShown;   // cases of a group on the page before "Show all"
    // The player's photo from Telegram, or the first letter of the name when there is none. Hidden together with the name
    const ava = () => { const u = !S.hide.name && inTG && tg.initDataUnsafe && tg.initDataUnsafe.user || {}; return `<span class="ava">${S.hide.name ? ico('i-me') : esc(Array.from(playerName())[0].toUpperCase())}${/^https:/.test(u.photo_url || '') ? `<img src="${esc(u.photo_url)}" alt="" onerror="this.remove()">` : ''}</span>`; };
    const playerName = () => { const u = !S.hide.name && inTG && tg.initDataUnsafe && tg.initDataUnsafe.user || {}; return [u.first_name, u.last_name].filter(Boolean).join(' ') || t(S.hide.name ? 'player' : 'guest'); };
    const linkBox = url => `<div class="lnk"><span>${esc(url.replace(/^https?:\/\//, ''))}</span><button data-a="copyRef">${t('copy')}</button></div>`;
    // Bars that show how much is left to top up. They fill up before the player's eyes after a top-up
    const GOAL = { free: () => freeOk() ? 100 : S.dep / FREE_DEP * 100, mine: () => Math.min(100, S.dep / CASE_DEP * 100) };
    const seenGoal = {};
    const goalBar = k => `<span class="bar goal ${k}"><i data-goal="${k}" style="width:${seenGoal[k] === undefined ? seenGoal[k] = GOAL[k]() : seenGoal[k]}%"></i></span>`;
    function fillGoals() { document.querySelectorAll('[data-goal]').forEach(el => { const k = el.dataset.goal, w = GOAL[k](); if (seenGoal[k] === w) return; void el.offsetWidth; seenGoal[k] = w; el.style.width = w + '%'; }); }
    const freeSum = () => t('ofStars', { a: own(val(Math.min(S.dep, FREE_DEP))), b: val(FREE_DEP) });
    const freeBox = () => `<div class="lv"><div><b>${t(freeOk() ? 'freeHas' : 'freeNeed', { n: nf(FREE_DEP) })}</b>${goalBar('free')}<small>${freeOk() ? t('freeHasB') : `${freeSum()}. ${t('mineLeft', { v: own(val(FREE_DEP - S.dep)) })}`}</small></div></div>`;
    const step = () => LEVELS.filter(([, v]) => S.dep >= v).length - 1, level = () => LEVELS[step()][0];
    const badge = (n = level()) => `<span class="lvl"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 2.500l5.2 3.3 6.1-.3 2.4 5.6 5 3.5-1.3 6 1.3 6-5 3.5-2.4 5.6-6.1-.3L20 38.500l-5.2-3.1-6.100.3-2.4-5.6-5-3.5 1.3-6-1.3-6 5-3.5 2.4-5.6 6.100.3z" fill="currentColor"/></svg><b>${n}</b></span>`;
    function levelBar() {
        const at = LEVELS[step()][1], up = LEVELS[step() + 1], [n, next] = up || [], from = at;
        return `<span class="bar"><i style="width:${next ? Math.max(3, (S.dep - from) / (next - from) * 100) : 100}%"></i></span><small>${next ? t('lvNext', { n, v: own(val(next - S.dep)) }) : t('lvMax')}</small>`;
    }
    const kindOf = c => c.cheap ? 'cheap' : c.mono ? 'one' : 'mix';
    const caseBox = c => `
      <button class="box" data-a="case" data-v="${c.id}" style="${hue0(c)}">
        ${trunk(c)}${c.mono && c.prizes[0].dark ? '<em class="tag">Black</em>' : ''}<b>${name(c)}</b>${c.mono && c.trait === 'm' ? `<small class="by">${t('by_m')}</small>` : ''}
        <span class="ln">${tag(c.price)}<span>${t('upto', { n: big(topOf(c)) })}</span></span>
      </button>`;
    function caseList() {
        const q = homeQ.trim().toLowerCase(), fits = c => !q || (c.ru + ' ' + c.en + ' ' + (c.mono ? c.mono.map(m => m[0] || '').join(' ') + ' ' : '') + c.prizes.filter(x => x.id).map(x => GIFTS[x.id].en + ' ' + x.lk[0]).join(' ')).toLowerCase().includes(q);
        const list = CASES.filter(c => c.price && !c.off && fits(c) && (homeF === 'all' || homeF === kindOf(c) || (homeF === 'a' && c.price < 1000) || (homeF === 'b' && c.price >= 1000 && c.price < 5000) || (homeF === 'c' && c.price >= 5000))).sort((a, b) => a.price - b.price);
        if (!list.length) return `<p class="none">${t('findNo')}</p>`;
        return [['cheap', 'cheapT', 'cheapB'], ['one', 'monoT', 'monoB'], ['mix', 'mixT', '']].map(([k, h, b]) => {
            const all = list.filter(c => kindOf(c) === k); if (!all.length) return '';
            const cut = homeF === 'all' && !q && !homeAll[k] && all.length > SHOW + 2;
            return `<h2 class="grp">${t(h)} <i>${all.length}</i></h2>${b ? `<p class="grp-p">${t(b)}</p>` : ''}<div class="boxes">${(cut ? all.slice(0, SHOW) : all).map(caseBox).join('')}</div>${cut ? `<button class="pill q more" data-a="moreCases" data-v="${k}">${t('showAll', { n: all.length })}</button>` : ''}`;
        }).join('');
    }
    const demoBtn = (a, text) => `<button class="demo-b" data-a="${a}">${t('demo')}: ${text}</button>`;
    const VIEWS = {
        boot: () => `<div aria-busy="true" style="padding-top:calc(var(--safe-t) + 12px)">
    <div class="sk" style="height:44px"></div>
    <div class="sk" style="width:286px;height:286px;margin:26px auto 0;border-radius:50%"></div>
    <div class="slots">${'<div class="sk" style="height:140px"></div>'.repeat(2)}</div>
    <div class="chips" style="margin-top:16px">${'<div class="sk" style="height:50px"></div>'.repeat(6)}</div></div>`,

        dead: () => { const k = { build: 'dBuild', blocked: 'dBlock', 'open it in Telegram': 'dOld', outside: 'dOut' }[deadWhy]; return `<div class="full">${logo()}<h1>${t(k ? k + 'T' : 'bootT')}</h1><p>${t(k ? k + 'B' : 'bootB')}</p></div>`; },

        minor: () => `<div class="full">${logo()}<h1>${t('minT')}</h1><p>${t('minB')}</p></div>`,

        cow: () => cowView(),

        home: () => {
            if (!CASES_ON) return rocketView();
            const daily = CASES[0], wait24 = left();
            return `
    <div class="pg"><h1>${t('cases')}</h1></div>
    <div class="lead">
    <button class="hero" data-a="case" data-v="daily" style="${hue0(daily)}">
      ${trunk(daily)}<div><b>${name(daily)}</b>${!freeOk() ? `<small>${t('freeHero', { n: nf(FREE_DEP) })}</small>${goalBar('free')}<small>${freeSum()}</small>` : `<small>${t(wait24 ? 'heroWait' : 'freeWeek')}</small>
      <span class="cta ${wait24 ? 'off' : ''}">${wait24 ? `<span class="v" data-cd>${clock(wait24)}</span>` : t('heroOpen')}</span>`}</div>
    </button>
    <div class="doors"><button data-a="page" data-v="mine">${ico('i-make')}<span><b>${t('mineOne')}</b>${level() < CASE_LEVEL ? `${goalBar('mine')}<small>${t('mineLeft', { v: own(val(CASE_DEP - S.dep)) })}</small>` : `<small>${t('mineShort', { p: AUTHOR_RATE * 100 })}</small>`}</span></button></div>
    </div>
    <div class="fbar"><label class="find">${ico('i-find')}<input id="find" type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" maxlength="30" placeholder="${t('findC')}" aria-label="${t('findC')}" value="${esc(homeQ)}"></label>
    <div class="chipsx">${[['all', t('all')], ['cheap', t('cheapT')], ['one', t('oneT')], ['mix', t('mixS')], ['a', t('to', { n: '1K' })], ['b', '1K–5K'], ['c', '5K+']].map(([v, l]) => `<button class="${homeF === v ? 'on' : ''}" aria-pressed="${homeF === v}" data-a="filter" data-v="${v}">${l}</button>`).join('')}</div></div>
    <div id="caseList">${caseList()}</div>`;
        },

        case: e => {
            const c = caseBy(e.id);
            return `
    <div class="reel"><button class="stage" data-a="stage" style="${hue0(c)}" aria-label="${esc(name(c))}">
      <span class="halo"></span><span class="strip"></span><span class="pin"></span><span class="reels"></span>
      <span class="shut">${trunk(c, false, 'lid0')}${trunk(c, true, 'lid1')}<span class="beam"></span></span>
    </button></div>
    <div class="skb" id="skb"><div><button class="pill q" data-a="skip">${t('skip')}</button></div></div>
    <div id="err"></div>
    ${c.price && isLive(c) ? `<div class="cnt" role="group" aria-label="${t('howMany')}"><span>${t('howMany')}</span><div class="seg">${Array.from({ length: 10 }, (_, i) => i + 1).map(n => `<button class="${n === (e.n || 1) ? 'on' : ''}" aria-pressed="${n === (e.n || 1)}" data-a="count" data-v="${n}">${n}</button>`).join('')}</div></div>` : ''}
    <div class="case-h"><h1>${esc(name(c))}</h1><p>${c.price ? t(c.mono ? 'monoRule' : 'caseRule', { n: c.prizes.length, m: val(topOf(c)), g: GIFTS[c.face].en, w: c.mono ? t('in_' + c.trait) : '' }) + (c.cheap ? ' ' + t('topRule', { n: jackpots(c).length }) : '') + (THEMES[c.id] ? ' ' + t('themeRule', { x: THEMES[c.id][S.lang] }) : '') : c['d' + S.lang]}</p>
      ${!c.price && left() ? `<p>${t('nextIn', { t: `<b class="v" data-cd>${clock(left())}</b>` })}</p>` : ''}${c.player && isLive(c) ? `<p>${t(c.mine ? 'mineRule' : 'theirRule', { p: AUTHOR_RATE * 100 })}</p>` : ''}</div>
    ${c.player ? okBox(c) : ''}
    ${c.price ? '' : freeBox()}
    ${c.mine ? `<div class="${isLive(c) ? 'two' : ''}" style="margin-top:14px">${isLive(c) ? `<button class="pill q" data-a="mineShare" data-v="${c.id}">${t('share')}</button>` : ''}<button class="pill q" data-a="mineDel" data-v="${c.id}" ${isLive(c) ? '' : 'style="width:100%"'}>${t('mineDel')}</button></div>
    ${!isLive(c) ? '' : `<div class="facts"><div><small>${t('mineOpens')}</small><b>${nf(c.o.opens || 0)}</b></div><div><small>${t('frGot')}</small><b>${own(val(c.o.got || 0))}</b></div></div>${LIVE ? '' : demoBtn('mineDemo', t('mineDemo'))}`}` : ''}
    <section class="sec"><h2>${t('inside')}</h2>${c.prizes.some(x => x.id && anyBack(x.lk)) ? `<p class="anyb">${t('anyBack')}</p>` : ''}<div class="odds">${c.prizes.slice().sort((a, b) => b.v - a.v).map(cell(jackpots(c).length)).join('')}</div></section>`;
        },

        upgrade: () => `
    <div id="up" class="${upLook()}">
      ${spaceHtml()}${wavesHtml()}
      ${speedHtml()}${sineHtml()}${unitHtml()}
      <button class="wheel ${wheelLook()}" data-a="wheel" aria-label="${t('myChance')}">
        <svg viewBox="${wheelBox()}" aria-hidden="true" id="wheelS">${wheelSvg()}</svg>
        <span class="mid"><span class="dsp" id="ch"></span><small id="chs"></small></span>
      </button>
      <div class="side"><div id="err"></div>
      <div class="slots" id="slots"></div><div id="upS"></div>
      <div class="picks"><div class="chips" id="chips"></div><button class="gear" data-a="gear" aria-label="${t('quickT')}">${ico('i-gear')}</button></div>
      <div class="add">
        <div class="ln"><label for="stars">${t('addStars')}</label><label class="sv" id="starsV">${STAR}<input id="starsN" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="9" aria-label="${t('typeStars')}"></label></div>
        <input type="range" id="stars" min="0" step="1">
        <p id="note"></p>
      </div>
      <p class="daily">${t('fresh1', { d: day(new Date().toISOString().slice(0, 10)) })}</p></div>
    </div>`,

        profile: () => {
            const u = !S.hide.name && inTG && tg.initDataUnsafe && tg.initDataUnsafe.user || {}, nm = playerName();
            const all = allSum(), st = S.stats;
            const row = (a, v, icon, label, extra = '') => `<button class="pm-i" data-a="${a}" data-v="${v}"><i>${ico(icon)}</i><b>${label}</b>${extra ? `<span>${extra}</span>` : ''}${ico('i-chev')}</button>`;
            return `
    <div class="me">${ava()}
      <div><h1>${esc(nm)}</h1>${u.username ? `<p>@${esc(u.username)}</p>` : ''}</div></div>
    <button class="lv" data-a="page" data-v="level">${badge()}<div><b>${t('levelN', { n: level() })}</b>${levelBar()}</div>${ico('i-chev')}</button>
    <div class="pm">
      ${row('page', 'items', 'i-gift', t('items'), S.gifts.length ? nf(S.gifts.length) : '')}
      ${row('page', 'history', 'i-clock', t('history'))}
      ${row('page', 'withdraw', 'i-wallet', t('withdraw'))}
      ${row('page', 'shop', 'i-shop', t('shop'))}
    </div>
    <div class="pm">
      ${row('page', 'friends', 'i-two', t('friends'), S.friends.length ? nf(S.friends.length) : `+${FRIEND_RATE * 100}%`)}
      ${row('page', 'earn', 'i-earn', t('earn'))}
      ${!CASES_ON ? '' : row('page', 'mine', 'i-case', t('mine'), level() < CASE_LEVEL ? t('levelN', { n: CASE_LEVEL }) : S.mine.length ? nf(S.mine.length) : '')}
      ${!CASES_ON ? '' : row('page', 'drops', 'i-cup', t('drops'))}
    </div>
    <div class="pm">
      ${row('langs', '', 'i-globe', t('lang'), S.lang === 'ru' ? 'Русский' : 'English')}
      ${row('page', 'settings', 'i-gear', t('settings'))}
      ${row('page', 'support', 'i-chat', t('support'))}
    </div>
    <div class="facts">
      <div class="wide"><small>${t('worthAll')}</small><b>${own(val(all))}</b>${S.hide.bal ? '' : ` <small style="display:inline">${usd(all * STAR_USD / MARKET.usd)}</small>`}</div>
      <div><small>${t(CASES_ON ? 'stCases' : 'stRides')}</small><b>${nf(CASES_ON ? st.cases : (st.rides || 0) + (st.walks || 0))}</b></div><div><small>${t('stUps')}</small><b>${t('ofN', { a: nf(st.wins), b: nf(st.ups) })}</b></div>
      <div class="wide"><small>${t('stBest')}</small><b>${st.best && GIFTS[st.best] ? GIFTS[st.best].en : t('notYet')}</b></div></div>
    <nav class="foot">${[['agree', 'agree'], ['privacy', 'privacy'], ['docs', 'docs'], ['fair', 'fair']].map(([d, k]) => `<button data-a="doc" data-v="${d}">${t(k)}</button>`).join('')}<button data-a="page" data-v="support">${t('support')}</button></nav>
    <p class="age"><b>18+</b>${t('ageF')}</p>
    <p class="daily">${t('helpB')} <a href="${HELP_LINK}" data-link style="color:inherit">Gambling Therapy</a></p>`;
        },

        items: () => {
            const sum = allSum();
            return `
    <div class="pg"><h1>${t('items')}</h1>${S.gifts.length ? `<p>${t('itemsN', { n: nf(S.gifts.length), v: own(val(sum)) })}</p>` : ''}</div>
    ${S.gifts.length ? `<div class="two" style="margin-top:14px"><button class="pill q" data-a="page" data-v="withdraw">${ico('i-out')}${t('outGo')}</button><button class="pill q" data-a="sellAll">${t('sellAll')}</button></div>
    ${outTime()}
    <div class="inv" style="margin-top:14px">${S.gifts.map(g => `<button class="opt" data-a="gift" data-v="${g.uid}">${tile(g.id, '', '', g.lk, true)}<b>${name(GIFTS[g.id])}</b><small class="lk">${esc(g.lk[0])}</small><small>${val(worthOf(g))}</small></button>`).join('')}</div>` : noItems()}
    ${waitHtml()}`;
        },

        history: () => `
    <div class="pg"><h1>${t('history')}</h1></div>
    ${S.hist.length ? `<div class="hs">${S.hist.map(histRow).join('')}</div>` : `<div class="empty" style="margin-top:14px">${logo()}<div><b>${t('histT')}</b><p>${t('histB')}</p></div></div>`}`,

        withdraw: e => {
            e.sel = (e.sel || []).filter(giftBy);
            return `
    <div class="pg"><h1>${t('withdraw')}</h1><p>${t('outB')}</p></div>${S.gifts.length ? outTime() : ''}
    ${S.gifts.length ? `<div class="inv" style="margin-top:14px">${S.gifts.map(g => { const on = e.sel.includes(g.uid); return `<button class="opt tick ${on ? 'on' : ''}" aria-pressed="${on}" data-a="mark" data-v="${g.uid}">${tile(g.id, '', '', g.lk, true)}<b>${name(GIFTS[g.id])}</b><small class="lk">${esc(g.lk[0])}</small><small>${g.f ? t('freeTag') : val(worthOf(g))}</small></button>`; }).join('')}</div>` : noItems()}${waitHtml()}`;
        },

        shop: () => `
    <div class="pg"><h1>${t('shop')}</h1><p>${t('shopB')}</p></div>
    <input class="find" id="shopFind" type="search" placeholder="${t('find')}" aria-label="${t('find')}" autocomplete="off">
    <div class="inv" id="goods">${shopHtml('')}</div>`,

        level: () => `
    <div class="pg"><h1>${t('level')}</h1><p>${t('lvB')}</p></div>
    <div class="lv big">${badge()}<div><b>${t('levelN', { n: level() })}</b>${levelBar()}</div></div>
    <div class="pm">${LEVELS.map(([n, v]) => `<div class="pm-i lvr ${S.dep >= v ? '' : 'dim'}">${badge(n)}<b>${v ? val(v) : t('lvStart')}</b>${n === CASE_LEVEL ? `<span>${t('lvCase')}${CASES_ON ? '' : `<small class="soon">coming soon</small>`}</span>` : ''}</div>`).join('')}</div>
    ${CASES_ON ? '' : `<p class="kept">${t('lvSoon', { n: CASE_LEVEL })}</p>`}`,

        // The partner program: what everybody gets for the link, and an invitation for streamers with the way to their rules
        earn: () => `
    <div class="pg"><h1>${t('earn')}</h1><p>${t('eaB')}</p></div>
    <section class="strm"><h2>${ico('i-two')}${t('eaLinkT')}</h2><p>${t('eaLinkB', { p: FRIEND_RATE * 100 })}</p>${linkBox(refLink())}<ol class="steps">${[1, 2, 3].map(n => `<li>${t('eaS' + n, { p: FRIEND_RATE * 100, g: nf(1000), n: nf(1000 * FRIEND_RATE) })}</li>`).join('')}</ol></section>
    <section class="strm"><h2>${ico('i-earn')}${t('eaStT')}</h2><p>${t('eaStB')}</p><ul class="steps">${[1, 2, 3].map(n => `<li>${t('eaO' + n, { p: PROMO_BONUS })}</li>`).join('')}</ul><p>${t('eaTerms')}</p>
      <button class="pill q" style="width:100%;margin-top:14px" data-a="doc" data-v="stream">${t('stream')}</button></section>
    <p class="kept">${t('eaNote')}</p>`,

        friends: () => {
            const got = S.friends.reduce((n, f) => n + f.got, 0);
            return `
    <div class="pg"><h1>${t('friends')}</h1><p>${t('frB', { p: FRIEND_RATE * 100 })}</p></div>
    ${linkBox(refLink())}
    <div class="facts"><div><small>${t('frN')}</small><b>${nf(S.friends.length)}</b></div><div><small>${t('frGot')}</small><b>${own(val(got))}</b></div></div>
    ${S.friends.length ? `<div class="hs">${S.friends.map(f => `<div class="hs-i"><span class="ava sm">${ico('i-me')}</span><div><b>${esc(f.n)}</b><small>${t('frDep', { v: nf(f.dep) })}</small></div><span class="hs-n">${own(`<b class="v">+${nf(f.got)} ${STAR}</b>`)}</span></div>`).join('')}</div>` : ''}
    ${LIVE ? '' : demoBtn('friendDemo', t('frDemo', { n: nf(1000) }))}`;
        },


        mine: () => {
            const open = level() >= CASE_LEVEL, card = c => `<button class="box" data-a="case" data-v="${c.id}" style="${hue0(c)}">${trunk(c)}<b>${esc(name(c))}</b><span class="ln">${tag(c.price)}<span>${isLive(c) ? t('upto', { n: big(topOf(c)) }) : t(c.o.sent ? 'okWaitS' : 'okNoS')}</span></span></button>`;
            const own1 = [...PLAYER.values()].filter(c => c.mine), others = [...PLAYER.values()].filter(c => !c.mine && isLive(c));
            return `
    <div class="pg"><h1>${t('mine')}</h1><p>${t('mineB', { p: AUTHOR_RATE * 100 })}</p></div>
    ${open ? '' : `<div class="lv big">${badge()}<div><b>${t('mineLock', { n: CASE_LEVEL })}</b>${goalBar('mine')}<small>${t('ofStars', { a: own(val(S.dep)), b: val(CASE_DEP) })}. ${t('mineLeft', { v: own(val(CASE_DEP - S.dep)) })}</small></div></div>`}
    ${own1.length ? `<div class="boxes" style="margin-top:16px">${own1.map(card).join('')}</div>` : open ? `<div class="empty" style="margin-top:16px">${logo()}<div><b>${t('mineNo')}</b><p>${t('mineNoB')}</p></div></div>` : ''}
    ${others.length ? `<h2 class="grp">${t('mineOther')}</h2><div class="boxes">${others.map(card).join('')}</div>` : ''}`;
        },

        make: e => `
    <div class="pg"><h1>${t('makeT')}</h1><p>${t('makeB', { a: MINE[0], b: MINE[1] })}</p></div>
    <div class="mk"><div id="mkBox"></div><div id="mkInfo" role="status"></div></div>
    <input class="find" id="mkName" type="text" maxlength="20" autocomplete="off" enterkeyhint="done" placeholder="${t('mkName')}" aria-label="${t('mkName')}" value="${esc(e.name)}">
    <div class="sws" role="group" aria-label="${t('mkColor')}">${BOXES.map(b => `<button class="${b === e.box ? 'on' : ''}" aria-pressed="${b === e.box}" data-a="mkBox" data-v="${b}" aria-label="${t('mkColor')} ${BOXES.indexOf(b) + 1}" style="--c:hsl(${TINT[b][0]} ${TINT[b][1]}% ${TINT[b][2]}%)"></button>`).join('')}</div>
    <input class="find" id="mkFind" type="search" placeholder="${t('find')}" aria-label="${t('find')}" autocomplete="off">
    <div class="inv" id="mkGoods">${mkGoods('')}</div>`,


        drops: () => `
    <div class="pg"><h1>${t('drops')}</h1><p>${t('drB')}</p></div>
    <section class="strm"><button class="sw" role="switch" aria-checked="${S.openName}" data-a="openName"><span>${t('drName')}<small>${t('drNameB')}</small></span><i></i></button></section>
    ${S.drops.length ? `<div class="posts">${S.drops.map((x, i) => { const c = caseBy(x.c); return `<article class="post">${tile(x.id, '', '', x.lk, true)}<div><b>${GIFTS[x.id].en}</b><small>${esc(x.lk[0])}</small>${val(x.v)}<p>${t('drPost', { c: c ? name(c) : t('cases'), p: odd(x.p) })}<br>${S.openName ? esc(playerName()) : t('drHidden')}${x.f ? `, ${t('drForced')}` : ''}</p><button data-a="dropStory" data-v="${i}">${t('toStory')}</button></div></article>`; }).join('')}</div>` : `<div class="empty" style="margin-top:16px">${logo()}<div><b>${t('drNo')}</b><p>${t('drNoB')}</p></div></div>`}`,

        settings: () => `
    <div class="pg"><h1>${t('settings')}</h1></div>
    <section class="strm">${['sound', 'vib', 'calm'].map(k => `<button class="sw" role="switch" aria-checked="${S[k]}" data-a="toggle" data-v="${k}"><span>${t('o_' + k)}${k === 'calm' ? `<small>${t('ob_calm')}</small>` : ''}</span><i></i></button>`).join('')}</section>
    <section class="strm"><h2>${ico('i-eye')}${t('strT')}</h2><p>${t('strB')}</p>
      ${['name', 'bal', 'btn', 'lab', 'num'].map(k => `<button class="sw" role="switch" aria-checked="${S.hide[k]}" data-a="hide" data-v="${k}"><span>${t('h_' + k)}<small>${t('hb_' + k)}</small></span><i></i></button>`).join('')}</section>`,

        support: () => `
    <div class="pg"><h1>${t('support')}</h1><p>${t('supB')}${SUPPORT ? ` <b style="color:var(--text)">${SUPPORT}</b>` : ''}</p></div>
    <div class="faq">${FAQ[S.lang].map(([q, a]) => `<details><summary>${q}${ico('i-chev')}</summary><p>${a}</p></details>`).join('')}</div>`,

        doc: e => {
            if (e.d === 'docs') return `
    <div class="pg"><h1>${t('docs')}</h1></div>
    <div class="pm">${['agree', 'privacy', 'stream', 'tasks', 'fair'].map(d => `<button class="pm-i" data-a="doc" data-v="${d}"><i>${ico('i-page')}</i><b>${t(d)}</b>${ico('i-chev')}</button>`).join('')}</div>`;
            const list = DOCS[S.lang][e.d], head = `<div class="pg dc"><h1>${t(e.d + 'T')}</h1><p>${t('docDate', { d: new Intl.DateTimeFormat(S.lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(DOCS_DATE + 'T12:00')) })}</p><p class="draft">${t('draft')}</p>${e.d === 'tasks' ? `<p class="draft">${t('tasksNo')}</p>` : ''}</div>`;
            if (e.d === 'fair') return head + `<div class="legal">${list.map(([h, p]) => `<h2>${h}</h2><p>${p}</p>`).join('')}</div>
    <section class="strm"><h2>${t('fNext', { n: nf(S.fair.n) })}</h2><div class="proof"><div class="mono"><small>${t('pHash')}</small><b>${S.fair.hash}</b></div></div>
      <div class="promo" style="background:var(--bg)"><input id="client" class="plainc" type="text" autocomplete="off" spellcheck="false" enterkeyhint="done" maxlength="32" value="${esc(S.fair.client)}" aria-label="${t('pClient')}"><button data-a="client">${t('saveB')}</button></div><p class="kept">${t('fClient')}</p></section>
    <button class="pill q" style="width:100%;margin-top:14px" data-a="page" data-v="history">${t('fHist')}</button>`;
            const who = [BOT_NAME && `${t('docBot')}: ${esc(BOT_NAME)}`, OWNER && `${t('docOwner')}: ${esc(OWNER)}`].filter(Boolean).join('<br>');
            return head + `<div class="faq doc">${list.map(([h, a], i) => `<details><summary>${i + 1}. ${h}${ico('i-chev')}</summary>${a.map((x, k) => x === null ? '' : `<p ${/^(Внимание|Attention)!/.test(x) ? 'class="warn"' : ''}>${i + 1}.${k + 1}. ${x}</p>`).join('')}</details>`).join('')}</div>
    ${who ? `<p class="daily">${who}</p>` : ''}<button class="pill q" style="width:100%;margin-top:14px" data-a="page" data-v="support">${t('supBtn')}</button>`;
        },

        topup: () => `<h1 style="font-size:26px;margin-top:4px">${t('topup')}</h1><p style="margin-top:6px;color:var(--hint)">${topIntro()}</p>${topHtml()}`
    };

    const rank = (x, i, tops = 1) => !x.id ? '' : i < tops ? 'r1' : i < tops + 4 ? 'r2' : '';   // tops: how many top drops the case has, they get the gold frame
    // Every NFT in a case: its model, its collection, and the backdrop when it is Black or Onyx Black
    const special = x => anyBack(x.lk) ? '' : BACKDROPS[x.lk[1]][0];
    const cell = tops => (x, i) => `<div>${ptile(x, '', rank(x, i, tops))}<b>${x.id ? esc(x.lk[0]) : t('onlyS')}</b>${x.id ? `<small>${GIFTS[x.id].en}</small>${special(x) ? `<small class="dark">${special(x)}</small>` : ''}` : ''}<small>${val(x.v)}${SHOW_ODDS ? `<span>${odd(x.p)}</span>` : ''}</small></div>`;
    const esc = x => x.replace(/[&<>"]/g, ch => '&#' + ch.charCodeAt(0) + ';');
    const match = (id, q) => !q || GIFTS[id].en.toLowerCase().replace(/’/g, "'").includes(q.trim().toLowerCase().replace(/’/g, "'"));
    // A withdrawal usually takes about a day, so it stays "in progress" for that long
    const pending24 = h => LIVE ? h.st === 'wait' : !h.st && Date.now() - h.t < DAY;
    // What waits for an admin, one card for every request. The player can take it back until the admin decides
    function waitHtml() {
        const list = LIVE ? S.outs.filter(o => o.st === 'wait').map(o => ({ id: o.id, n: o.n, on: o.on, items: o.items })) : S.hist.filter(h => h.k === 'out' && pending24(h)).map(h => ({ id: h.t, items: [h] }));
        return list.length ? `<section class="sec"><h2>${t('outNow')}</h2>${list.map(o => `<div class="outc"><div class="outh"><b>${o.n ? t('num', { n: o.n }) : ''}</b>${o.on ? `<span>${t('outOn')}</span>` : `<button data-a="unout" data-v="${o.id}">${t('outBack')}</button>`}</div><div class="inv way">${o.items.filter(g => GIFTS[g.id]).map(g => `<div class="opt">${tile(g.id, '', '', g.lk, true)}<b>${GIFTS[g.id].en}</b><small>${t('outWait')}</small></div>`).join('')}</div></div>`).join('')}</section>` : '';
    }
    async function unout(id) {
        if (busy) return;
        setBusy(true);
        try { if (LIVE) await server('unout', { id: +id }); else await request(); } catch (err) { setBusy(false); if (LIVE) return refused(err); Haptic.note('error'); return toast(t('failT')); }
        if (!LIVE) { const h = S.hist.find(x => x.k === 'out' && x.t === +id && pending24(x)); if (h) { h.st = 'no'; newGift(h.id, h.lk); save(); } }
        setBusy(false); redraw(); syncBalance(); syncMain(); Haptic.note('success'); toast(t('outTaken'));
    }
    const outTime = () => `<p class="outt">${ico('i-clock')}${t('outTime')}</p>`;
    // What an NFT in the player's items is worth: exactly what selling it pays
    const worthOf = priceOf;   // the shown price and the selling price are the same
    const allSum = () => S.gifts.reduce((n, g) => n + worthOf(g), 0);
    const noItems = () => `<div class="empty" style="margin-top:14px">${logo()}<div><b>${t('emptyT')}</b><p>${t('emptyB')}</p></div></div><button class="pill" style="width:100%;margin-top:12px" data-a="page" data-v="shop">${t('toShop')}</button>`;
    function proofSheet(h) {
        const i = S.hist.indexOf(h), p = h.f, c = h.k === 'case' && caseBy(h.c), title = c ? esc(name(c)) : t(h.k === 'case' ? 'cases' : h.k === 'rk' ? 'rocket' : h.k === 'cow' ? 'cow' : h.won ? 'winT' : 'loseT');
        if (!p) return openSheet(`<h2>${title}</h2><p>${t(p === 0 ? 'forced' : 'oldGame')}</p>`, null);
        const ok = sha256(p.s) === p.h && fairNum(p) === p.x, row = (k, v, mono) => `<div class="${mono ? 'mono' : ''}"><small>${k}</small><b>${v}</b></div>`;
        openSheet(`<h2>${title}</h2><p class="okp ${ok ? '' : 'no'}">${t(ok ? 'proofOk' : 'proofNo')}</p>
    <div class="proof">${row(t('pNum'), (p.x * 100).toFixed(4))}${h.k === 'cow' ? row(t('cwFar'), t('cwSteps', { n: h.far })) + row(t('rkRule'), `${plain(h.q)}ⁿ ≤ ${COW.return}${h.l ? ' × ' + plain(1 + h.l / 100) : ''} / (1 − ${p.x.toFixed(6)})`) : h.k === 'rk' ? row(t('rkGone'), times2(h.gone)) + row(t('rkRule'), `${ROCKET.return}${h.l ? ' × ' + plain(1 + h.l / 100) : ''} / (1 − ${p.x.toFixed(6)})`) : h.ch ? row(t('pChance'), pcx(h.ch)) : row(t('pPrize'), GIFTS[h.id] ? GIFTS[h.id].en : val(h.v))}${row(t('pHash'), p.h, 1)}${row(t('pSeed'), p.s, 1)}${row(t('pClient'), esc(p.c), 1)}${row(t('pGame'), p.n)}</div>
    <p class="kept">${t('pHow')}</p>`, { text: t('pCopy'), on: () => DO.copyProof(i) });
    }
    function histRow(h, i) {
        const nft = id => id && GIFTS[id] ? GIFTS[id].en : '', c = h.k === 'case' && caseBy(h.c), id = GIFTS[h.id] ? h.id : null;
        const [title, sub] = h.k === 'case' ? [c ? esc(name(c)) : t('cases'), id ? (h.lk ? `${nft(id)}, ${esc(h.lk[0])}` : nft(id)) : `${t('onlyS')}: ${S.hide.bal ? DOTS : nf(h.v)}`]
            : h.k === 'cow' ? [t('cow'), (h.won ? t('rkTook', { y: times2(h.y) }) : t('cwOn', { n: h.s + 1 })) + (id ? `: ${nft(id)}, ${esc(h.lk[0])}` : '')]
            : h.k === 'rk' ? [t('rocket'), h.won ? t('rkTook', { y: times2(h.y) }) + (id ? `: ${nft(id)}, ${esc(h.lk[0])}` : '') : t('rkLost', { y: times2(h.gone) })]
            : h.k === 'up' ? [t(h.won ? 'winT' : 'loseT'), h.won ? nft(h.to) : h.q > 1 ? t('lostQ', { n: h.q }) : h.from ? t('lostN', { n: nft(h.from) }) : t('onlyS')]
                : h.k === 'sell' ? [t('hSell'), nft(id)] : h.k === 'all' ? [t('hSell'), t('hAll', { n: nf(h.q) })]
                    : h.k === 'top' ? [t('hTop'), (h.by === 'nft' ? `${nft(id)} #${h.num}` : h.by === 'ton' ? 'Gram' : 'Telegram Stars') + (h.p ? `, +${h.p}%` : '')] : h.k === 'back' ? [t('hBack'), 'Telegram Stars'] : h.k === 'buy' ? [t('hBuy'), nft(id)] : h.k === 'ref' ? [t('friends'), esc(h.who || '')] : h.k === 'code' ? [t('blogger'), esc(h.who || '')] : h.k === 'author' ? [t('mineOne'), esc(h.who || '')]
                        : h.k === 'gift' ? [t('hGift'), t('support')] : [t('hOut') + (h.n0 ? ` ${t('num', { n: h.n0 })}` : ''), nft(id) + (pending24(h) ? `, ${t('outWait')}` : h.st ? `, ${t(h.st === 'ok' ? 'outYes' : 'outNo')}` : '')];
        const at = new Intl.DateTimeFormat(S.lang, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(h.t);
        const put = (h.k === 'rk' || h.k === 'cow') && h.nq ? `<br>${t('rkOwn', { n: h.nq > 1 ? t('nNft', { n: h.nq }) : `${nft(h.from)}, ${esc(h.flk[0])}` })}` : '';
        const game2 = h.k === 'rk' || h.k === 'cow', won = h.n + (game2 && h.v || 0) - (game2 && h.nq ? h.b : 0);      // the NFT is a part of the winnings, and NFTs in the stake are a part of the loss
        const game = h.k === 'case' || h.k === 'up' || h.k === 'rk' || h.k === 'cow', tag = game ? `button data-a="proof" data-v="${i}"` : 'div';
        return `<${tag} class="hs-i ${['up', 'rk', 'cow'].includes(h.k) && !h.won ? 'dim' : ''}">${id ? tile(id, '', '', h.lk, true) : `<span class="g coin">${STAR}</span>`}<div><b>${title}</b><small>${sub}${put}</small></div>
    <span class="hs-n">${won ? own(`<b class="v">${won > 0 ? '+' : '−'}${nf(Math.abs(won))} ${STAR}</b>`) : ''}<small>${at}</small></span></${game ? 'button' : 'div'}>`;
    }
    // The model on sale changes after every purchase, so the buyer sees exactly what they get
    const onSale = id => [whose(id), look(id, MARKET.date + '#shop' + S.uid)[1]];
    const shopHtml = q => { const ids = ORDER.filter(id => match(id, q)); return ids.length ? ids.map(id => `<button class="opt" data-a="buy" data-v="${id}">${tile(id, '', '', onSale(id), true)}<b>${GIFTS[id].en}</b><small class="lk">${esc(onSale(id)[0])}</small><small>${val(GIFTS[id].full)}</small></button>`).join('') : `<p class="none" style="grid-column:1/-1">${t('noFind')}</p>`; };
    // The server sells. The button is locked meanwhile, so one tap is one sale
    async function sellNow(uids, all) {
        if (busy || !uids.length) return;
        setBusy(true); if (Main.cfg) Main.set({ ...Main.cfg, busy: true, side: null });
        let d; try { d = await server('sell', { uids, all: !!all }); } catch (e) { setBusy(false); dropSheet(); return refused(e); }
        setBusy(false); batch = []; const at = cur(); dropSheet();
        if (at.s === 'case') { syncMain(); syncBack(); } else render();
        syncBalance(); Haptic.note('success'); toast(t('sold', { n: nf(d.n) }));
    }
    function buySheet(id) {
        const d = GIFTS[id], lk = onSale(id), cost = d.full, short = cost - S.balance;
        openSheet(`<div class="prize"${glowOf(lk)}>${tile(id, '', '', lk)}<h2>${d.en}</h2>${lookHtml(lk)}<p>${t('shopP')}: ${val(cost)}</p><p>${t('backP', { n: val(d.v) })}</p></div>`,
            short > 0 ? { text: S.hide.bal ? t('topup') : t('need', { n: nf(short) }), on: () => topupSheet(short) } : {
                text: t('buyFor', { n: nf(cost) }), on: async () => {
                    setBusy(true); Main.set({ text: t('buyFor', { n: nf(cost) }), busy: true });
                    try { if (LIVE) await server('buy', { id }); else await request(); } catch (err) { setBusy(false); if (LIVE) { dropSheet(); return refused(err); } Haptic.note('error'); buySheet(id); toast(t('failT')); return; }
                    if (!LIVE) { S.balance -= cost; newGift(id, lk); log('buy', { id, lk, n: -cost }); save(); } setBusy(false);
                    const y = $('#screen').scrollTop, q = $('#shopFind').value; dropSheet(); render(); $('#shopFind').value = q; $('#goods').innerHTML = shopHtml(q); $('#screen').scrollTop = y;
                    syncBalance(); Haptic.note('success'); toast(t('bought', { n: d.en }));
                }
            });
    }
    function withdrawSheet(ids = cur().sel) {
        const n = ids.length; if (!n) return;
        openSheet(`<h2>${t('outT', { n })}</h2><p>${t('outNote')}</p><p class="warn" style="margin:14px 0 0">${t('outWarn')}</p>${outTime()}`, {
            text: t('outGo'), on: async () => {
                setBusy(true); Main.set({ text: t('outGo'), busy: true });
                let told = null; if (LIVE) await askWrite();
                try { if (LIVE) told = await server('out', { uids: ids }, 60000); else await request(); } catch (err) { setBusy(false); if (LIVE) { dropSheet(); if (cur().sel) cur().sel = []; return refused(err); } Haptic.note('error'); withdrawSheet(ids); toast(t('failT')); return; }
                if (!LIVE) {
                    for (const uid of ids) { const g = giftBy(uid); log('out', { id: g.id, lk: g.lk, n: 0 }); }
                    S.gifts = S.gifts.filter(g => !ids.includes(g.uid)); save();
                } setBusy(false);
                if (cur().sel) cur().sel = [];
                dropSheet(); render(); Haptic.note('success'); toast(t(told && !told.chat ? 'outStart' : 'outDone', { n, r: told && told.n }));
            }
        });
    }
    // So that the bot can write to the player about a withdrawal or a case
    async function askWrite() {
        const user = tg.initDataUnsafe && tg.initDataUnsafe.user || {};
        if (!user.allows_write_to_pm && ver('6.9') && tg.requestWriteAccess) await Promise.race([new Promise(ok => { try { tg.requestWriteAccess(ok); } catch (e) { ok(false); } }), wait(60000)]);
    }
    // start: what the bot asks first, 'partner' is for streamers
    function openSupport(start) {
        if (!SUPPORT_LINK) return toast(t('supDemo'));
        const to = start === 'partner' ? SUPPORT_LINK.replace(/([?&]start=)support\b/, '$1partner') : SUPPORT_LINK;
        if (!(inTG && tg.openTelegramLink && /^https:\/\/t\.me\//.test(to))) return window.open(to, '_blank', 'noopener');
        // The game always closes, also where Telegram would only fold it. Soon after the link: a hidden page may be put to sleep before a longer timer fires
        if (ver('6.2')) tg.disableClosingConfirmation();
        tg.openTelegramLink(to);
        setTimeout(() => tg.close(), 100);
    }
    const READY = { make: () => syncMake(), topup: () => syncAmount(), upgrade: e => e.result ? nextTry() : syncUpgrade(), home: () => { if (!CASES_ON) rocketReady(); }, cow: () => cowReady() };

    const MAIN = {
        boot: () => null,
        dead: () => deadWhy === 'outside' ? { text: t('dOutGo'), on: () => location.assign(SHARE_LINK) } : deadWhy === 'blocked' ? { text: t('supBtn'), on: openSupport } : deadWhy === 'open it in Telegram' ? { text: t('close'), on: () => tg.close() } : { text: t('retry'), on: deadWhy === 'build' ? () => location.replace(location.pathname + '?r=' + Date.now() + location.hash) : boot },
        home: () => CASES_ON ? null : rocketMain(),
        cow: () => cowMain(),
        profile: () => null,
        topup: () => topMain(),
        case: e => {
            const c = caseBy(e.id);
            if (!c.price && !freeOk()) return { text: t('mineTop', { n: nf(FREE_DEP - S.dep) }), on: () => topupSheet(FREE_DEP - S.dep) };
            if (!c.price) return left() ? { text: t('used'), off: true } : { text: e.failed ? t('retry') : t('openFree'), on: openCase, shine: true };
            if (!isLive(c)) return okMain(c);
            const k = e.n || 1, cost = c.price * k;
            if (S.balance < cost) return { text: S.hide.bal ? t('topup') : t('need', { n: nf(cost - S.balance) }), on: () => topupSheet(cost - S.balance) };
            return { text: e.failed ? t('retry') : k > 1 ? t('openN', { k, n: nf(cost) }) : t('openFor', { n: nf(cost) }), on: openCase, shine: true };
        },
        upgrade: e => {
            const up = k => S.hide.btn ? BLANK : t(k);
            if (e.result) return e.result.won || S.gifts.length || S.balance ? { text: up(e.result.won ? 'upAgain' : 'again'), label: t('upgrade'), on: nextTry, chrome: true } : { text: t('topup'), on: () => openTab('topup'), chrome: true };
            const u = calc(e);
            if (!u.stake && !S.gifts.length && !S.balance) return { text: t('topup'), on: () => openTab('topup'), chrome: true };
            if (!u.stake) return { text: t('pickFirst'), off: true, chrome: true };
            if (!u.target) return { text: up('upgrade'), label: t('upgrade'), off: true, chrome: true };
            if (u.chance < MIN_CHANCE && e.lock) return { text: t('low'), off: true };
            return { text: e.failed ? t('retry') : up('upgrade'), label: t('upgrade'), on: spinUpgrade, shine: true, chrome: true };
        },
        level: () => null,
        earn: () => ({ text: t('eaGo'), on: () => openSupport('partner') }),
        friends: () => ({ text: t('frInvite'), on: () => shareText(t('frShare'), refLink()) }),
        mine: () => level() >= CASE_LEVEL ? (S.mine.length < MINE_MAX ? { text: t('mineMake'), on: () => go({ s: 'make', ids: [], name: '', box: 'royal', odds: null }), shine: true } : { text: t('mineFull', { n: MINE_MAX }), off: true })
            : { text: t('mineTop', { n: nf(CASE_DEP - S.dep) }), on: () => topupSheet(CASE_DEP - S.dep) },
        make: e => ({ text: e.odds ? t('mkSave') : t('mkMin', { a: MINE[0], n: e.ids.length }), off: !e.odds, on: saveMine }),
        drops: () => ({ text: t('drOpen'), on: () => { if (!CHANNEL_LINK) return toast(t('drSoon')); if (inTG && tg.openTelegramLink) tg.openTelegramLink(CHANNEL_LINK); else window.open(CHANNEL_LINK, '_blank', 'noopener'); } }),
        minor: () => null, items: () => null, history: () => null, shop: () => null, settings: () => null, doc: () => null,
        withdraw: e => { const n = e.sel.length; return { text: n ? t('outBtn', { n }) : t('outPick'), off: !n, on: () => withdrawSheet() }; },
        support: () => ({ text: t('supBtn'), on: openSupport })
    };
    const topOf = c => c.prizes.reduce((n, x) => Math.max(n, x.v), 0);
    const ptile = (x, extra = '', cls = '', lk = null) => x.id ? tile(x.id, extra, cls, lk || x.lk || null) : `<span class="g coin ${cls}">${STAR}${extra}</span>`;
    const showErr = msg => { const el = $('#err'); if (el) el.innerHTML = msg ? `<div class="err" role="alert">${ico('i-err')}<span>${msg}</span></div>` : ''; };

    // Only the dearest prize is a top drop: it gets its own reel ending
    // Cheap cases can have several top drops: every NFT worth at least 4 times the case price. Other cases have one, the dearest prize
    const jackpots = c => { const many = c.cheap ? c.prizes.filter(x => x.id && x.v >= c.price * TOP_X) : []; return many.length ? many : [c.prizes.reduce((a, x) => x.v > a.v ? x : a)]; };
    function drawFrom(c, r = rnd() * 100) {
        for (const x of c.prizes) { r -= x.p; if (r < 0) return x; }
        return c.prizes[c.prizes.length - 1];
    }
    setInterval(() => {
        const els = document.querySelectorAll('[data-cd]');
        if (!els.length) return;
        if (!left()) { if (!busy && !sheet) redraw(); return; }
        els.forEach(el => { el.textContent = clock(left()); });
    }, 1000);

    /* =====================================================================
       7. Opening a case
       ===================================================================== */
    async function openCase() {
        const e = cur(), c = caseBy(e.id), stage = $('.stage'), many = c.price ? e.n || 1 : 1, cost = c.price * many;
        if (busy || (c.price ? S.balance < cost : left() || !freeOk()) || !isLive(c)) return;
        startSpin(); setBusy(true); e.failed = false; showErr('');
        $('#screen').scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
        if (stage.classList.contains('open')) { stage.classList.remove('open', 'run', 'jack', 'lines'); await wait(calm ? 0 : 350); }
        Main.set({ text: name(c), busy: true });
        $('#skb button').disabled = false; $('#skb').classList.add('on');
        stage.classList.add('wait');
        let told = null;
        try { if (LIVE) told = await server('open', c.player ? { code: codeOf(c.o), sign: c.o.ok, n: many } : { id: c.id, n: many }); else await request(300); } catch (err) {
            stage.classList.remove('wait'); $('#skb').classList.remove('on'); setBusy(false); if (LIVE && err instanceof Refusal && err.message !== 'x') return refused(err);
            e.failed = true; Haptic.note('error'); showErr(t('errCase')); syncMain(); return;
        }
        stage.classList.remove('wait');

        // Result is settled and saved first, the animation only shows it
        let wons, gots;
        if (told) {
            wons = told.w.map(k => c.prizes[k]); gots = told.g.map(uid => uid ? giftBy(uid) : null);
            wons.forEach((x, k) => { if (gots[k]) preload(x.id, gots[k].lk); });
            syncBalance(S.balance - wons.reduce((n, x) => n + (x.id ? 0 : x.v), 0));
        } else {
            const side = c.prizes.filter(x => c.price ? (S.next === 'win') === (x.v > c.price) : (S.next === 'win') === !!x.id);
            const proofs = S.next === 'rnd' ? draw(many) : [], star = Math.floor(rnd() * many);
            wons = Array.from({ length: many }, (_, i) => proofs.length ? drawFrom(c, proofs[i].x * 100) : S.next === 'top' ? (i === star ? jackpots(c)[Math.floor(rnd() * jackpots(c).length)] : drawFrom(c)) : side[Math.floor(rnd() * side.length)]);
            const coins = wons.reduce((n, x) => n + (x.id ? 0 : x.v), 0); gots = wons.map((x, i) => {
                const g = x.id ? newGift(x.id, x.lk, x.k) : null; if (g) { best(x.id, x.v); preload(x.id, g.lk); }
                if (c.price && !c.player && jackpots(c).includes(x) && g) { S.drops.unshift({ id: x.id, lk: g.lk, v: x.v, c: c.id, p: x.p, t: Date.now(), f: S.next !== 'rnd' }); S.drops.length = Math.min(S.drops.length, 20); }
                log('case', { c: c.id, id: x.id, lk: g && g.lk, v: x.v, n: (x.id ? 0 : x.v) - c.price, f: proofs[i] || 0 });
                return g;
            });
            S.balance += coins - cost;
            if (!c.price) S.dailyAt = Date.now();
            S.stats.cases += many;
            save(); syncBalance(S.balance - coins);
        }

        const won = wons[0], got = gots[0], id = won.id;
        stage.classList.toggle('many', many > 1);
        if (many > 1) {
            await spinMany(stage, c, wons, gots);
            $('#skb').classList.remove('on'); setBusy(false); syncBalance();
            return batchSheet(c, wons, gots);
        }
        const top = jackpots(c).includes(won), low = c.prizes.slice().sort((a, b) => a.v - b.v);
        const order = c.prizes.slice().sort((a, b) => b.v - a.v), N = 58, HIT = 52, PITCH = 122, strip = stage.querySelector('.strip');
        strip.className = 'strip';
        strip.innerHTML = Array.from({ length: N }, (_, i) => { const x = i === HIT ? won : top && i === HIT + 1 ? low[0] : drawFrom(c); return ptile(x, val(x.v), rank(x, order.indexOf(x), jackpots(c).length) + (i === HIT ? ' hit' : i === HIT + 1 ? ' next' : ''), i === HIT && got ? got.lk : null); }).join('');
        const mid = stage.clientWidth / 2, begin = mid - PITCH * Math.max(2.5, Math.ceil(mid / PITCH) + .5), end = mid - (HIT * PITCH + 56 + (top ? 0 : (rnd() - .5) * 84));
        strip.style.transform = `translateX(${begin}px)`;
        Haptic.tap('heavy'); Sound.open();
        stage.classList.add('open');
        await pause(LID); stage.classList.add('lines');
        await pause(LINES);
        let last = -1, lastT = 0, from = begin;
        const roll = to => {
            const at0 = from; return p => {
                const x = from = at0 + (to - at0) * p, at = Math.floor((mid - x) / PITCH), now = performance.now();
                strip.style.transform = `translateX(${x}px)`;
                if (at !== last) { last = at; if (now - lastT > 45) { lastT = now; beat(); } }
            };
        };
        const tail = top ? 1300 : 500, left0 = Math.max(900, CASE_TIME - spent() - tail);
        if (top && !calm) {
            // A top prize: the reel rolls past it, stops at the start of the next one as if that was the result, then snaps back hard
            const hold = 560, snap = 190;
            await animate(Math.max(500, left0 - hold - snap), roll(mid - ((HIT + 1) * PITCH + 18)), easeRide);
            stage.classList.add('tease');
            await pause(hold);
            stage.classList.remove('tease'); stage.classList.add('jack');
            await animate(snap, roll(end), p => p * p * (3.4 - 2.4 * p));
            Haptic.tap('heavy'); Sound.top();
        } else await animate(left0, roll(end), easeRide);
        strip.classList.add('done');
        // A prize that costs less than the case is shown calmly, without a win signal
        if (c.price ? won.v > c.price : id) { Haptic.note('success'); if (!top || calm) Sound.win(); } else { Haptic.tap('light'); Sound.soft(); }
        await pause(tail);
        $('#skb').classList.remove('on');
        setBusy(false);
        if (!c.price) { const y = $('#screen').scrollTop; render(); $('#screen').scrollTop = y; }
        syncBalance();
        prizeSheet(c, won, got);
    }

    /* =====================================================================
       8. Gift, top-up and demo sheets
       ===================================================================== */
    // Several cases at once: up to five upright reels in a row, two rows for more. They stop one after another
    async function spinMany(stage, c, wons, gots) {
        const k = wons.length, order = c.prizes.slice().sort((a, b) => b.v - a.v), R = k > 5 ? 2 : 1, cols = Math.ceil(k / R), W = stage.clientWidth, H = stage.clientHeight / R, GAP = 8, HIT = 26;
        const size = Math.floor(Math.min(R > 1 ? 106 : 124, (W - 40 - GAP * (cols - 1)) / cols)), step = size + GAP, box = stage.querySelector('.reels');
        const cell1 = (x, i, w, g) => ptile(x, val(x.v), rank(x, order.indexOf(x), jackpots(c).length) + (i === HIT ? ' hit' : i === HIT + 1 ? ' next' : ''), i === HIT && g ? g.lk : null);
        const col = i => { const top = jackpots(c).includes(wons[i]); return `<span class="col"><span class="vs">${Array.from({ length: HIT + 4 }, (_, n) => cell1(n === HIT ? wons[i] : top && n === HIT + 1 ? order[order.length - 1] : drawFrom(c), n, wons[i], gots[i])).join('')}</span></span>`; };
        box.className = 'reels'; box.style.setProperty('--s', size + 'px');
        box.innerHTML = Array.from({ length: R }, (_, row) => `<span class="rw"><span class="hp"></span>${Array.from({ length: Math.min(cols, k - row * cols) }, (_, i) => col(row * cols + i)).join('')}</span>`).join('');
        const y = n => H / 2 - n * step - size / 2, reels = [...box.querySelectorAll('.col')].map((el, i) => ({ el, vs: el.firstChild, top: jackpots(c).includes(wons[i]) && !calm, from: y(1.4), to: y(HIT) + (jackpots(c).includes(wons[i]) ? 0 : (rnd() - .5) * size * .5), over: H / 2 - (HIT + 1) * step - size * .14, at: '', cell: -1 }));
        for (const o of reels) o.vs.style.transform = `translateY(${o.from}px)`;
        Haptic.tap('heavy'); Sound.open();
        stage.classList.add('open');
        await pause(LID); stage.classList.add('lines');
        await pause(LINES);
        const anyTop = reels.some(o => o.top), tail = anyTop ? 1300 : 700, ms = Math.max(1200, CASE_TIME - spent() - tail);
        reels.forEach((o, i) => { o.end = ms * (.68 + .32 * i / (k - 1)); o.snap = Math.min(190, o.end * .07); o.hold = Math.min(460, o.end * .16); o.fly = o.top ? o.end - o.snap - o.hold : o.end; });
        let lastT = 0;
        await animate(ms, p => {
            const now = p * ms, clockT = performance.now();
            reels.forEach((o, i) => {
                if (o.at === 'stop') return;
                const goal = o.top ? o.over : o.to, q = o.top ? (now - o.fly - o.hold) / o.snap : 0;
                const at = now >= o.end || p === 1 ? 'stop' : now < o.fly ? 'fly' : q < 0 ? 'tease' : 'jack';
                const v = at === 'stop' ? o.to : at === 'fly' ? o.from + (goal - o.from) * easeRide(now / o.fly) : at === 'tease' ? goal : goal + (o.to - goal) * (q * q * (3.4 - 2.4 * q));
                o.vs.style.transform = `translateY(${v}px)`;
                const cell = Math.floor((H / 2 - v) / step);
                if (cell !== o.cell) { o.cell = cell; if (i === k - 1 && clockT - lastT > 45) { lastT = clockT; beat(); } }
                if (at === o.at) return;
                o.at = at; o.el.classList.toggle('tease', at === 'tease');
                if (at === 'jack' || at === 'stop' && o.top) { o.el.classList.add('jack'); o.el.parentNode.classList.add('lit'); }
                if (at === 'stop') { o.el.classList.add('stop'); if (p < 1) { Haptic.tap(o.top ? 'heavy' : 'light'); if (o.top) Sound.top(); else Sound.stop(); } }
            });
        }, x => x);
        if (wons.reduce((n, x) => n + x.v, 0) > c.price * k) { Haptic.note('success'); if (!anyTop) Sound.win(); } else { Haptic.tap('light'); Sound.soft(); }
        await pause(tail);
    }
    let batch = [];
    function batchSheet(c, wons, gots) {
        const k = wons.length, cost = c.price * k; batch = gots.filter(Boolean).map(g => g.uid);
        const cash = batch.reduce((n, uid) => n + worthOf(giftBy(uid)), 0);
        openSheet(`<h2>${t('batchT', { n: k })}</h2><p>${t('demoTag')} ${t('batchB', { n: val(wons.reduce((n, x) => n + x.v, 0)) })}</p>
    <div class="grid3">${wons.map((x, i) => `<div class="opt">${ptile(x, '', '', gots[i] && gots[i].lk)}<b>${x.id ? esc((gots[i] ? gots[i].lk : x.lk)[0]) : t('onlyS')}</b>${x.id ? `<small class="lk">${GIFTS[x.id].en}</small>` : ''}<small>${val(x.v)}</small></div>`).join('')}</div>
    ${S.balance >= cost ? `<button class="pill q" style="width:100%;margin-top:18px" data-a="again">${t('againN', { k, n: nf(cost) })}</button>` : ''}${batch.length ? `<p class="kept">${t('keptN')}</p>` : ''}`,
            { text: t('keep'), on: closeSheet, side: batch.length ? { text: t('sellTg', { n: nf(cash) }), on: () => DO.sellBatch() } : null });
    }
    function prizeSheet(c, x, got) {
        if (got) story = { id: x.id, lk: got.lk, v: x.v, line: t('stCase', { c: name(c) }) };
        const again = c.price && S.balance >= c.price ? `<button class="pill q" data-a="again">${t('againFor', { n: nf(c.price) })}</button>` : '', keep = { text: t('keep'), on: closeSheet };
        if (!got) return openSheet(`<div class="prize" style="--pg:#c99a2e">${ptile(x)}<h2>${val(x.v)}</h2><p>${t('toBal')}</p></div>`, again ? { text: t('againFor', { n: nf(c.price) }), on: DO.again } : keep);
        openSheet(`<div class="prize"${glowOf(got.lk)}>${ptile(x, '', '', got.lk)}<h2>${GIFTS[x.id].en}</h2>${lookHtml(got.lk)}<p>${t('worth', { n: val(x.v) })}</p></div>
    <div class="two"><button class="pill q" data-a="up1" data-v="${got.uid}">${t('upgrade')}</button>${again}</div>
    <p class="kept">${t('demoTag')} ${t('kept')}</p>${x.v > c.price ? `<button class="share" data-a="story">${t('toStory')}</button>` : ''}`, { ...keep, side: { text: t('sellTg', { n: nf(worthOf(got)) }), on: () => DO.sell(got.uid) } });
    }
    // Stars that come from other people: friends and openings of a player's own case
    function credit(k, n, who) { S.balance += n; log(k, { n, who }); save(); syncBalance(); Haptic.note('success'); }
    function giftSheet(uid) {
        const g = giftBy(uid); if (!g) return;
        const d = GIFTS[g.id];
        openSheet(`<div class="prize"${glowOf(g.lk)}>${tile(g.id, '', '', g.lk)}<h2>${name(d)}</h2>${lookHtml(g.lk)}<p>${t('valued', { n: val(worthOf(g)) })}</p></div>
    <div class="two"><button class="pill q" data-a="outOne" data-v="${uid}">${ico('i-out')}${t('outGo')}</button><button class="pill q" data-a="sell" data-v="${uid}">${t('sell', { n: val(worthOf(g)) })}</button></div>
    ${g.f ? `<p class="kept">${t('freeLock')}</p>` : outTime()}<div class="shr"><button class="share" data-a="giftStory" data-v="${uid}">${t('toStory')}</button><button class="share" data-a="share" data-v="${uid}">${t('share')}</button></div>`,
            { text: t('upThis'), on: () => go(upEntry(uid), true), shine: true });
    }
    // Top-up with Telegram Stars: the user types the amount
    const pay = { amt: '500', code: '' };
    const ask = async (url, ms, body) => { const c = new AbortController(), id = setTimeout(() => c.abort(), ms); try { const a = await fetch(url, body ? { signal: c.signal, method: 'POST', body: JSON.stringify(body) } : { signal: c.signal }), d = await a.json(); return a.ok ? d : { error: d && d.error || 'x', again: a.status >= 429 && !(d && d.error === 'not connected') }; } catch (e) { return { error: 'x', again: true }; } finally { clearTimeout(id); } };
    // A free server sleeps when nobody plays and needs up to a minute to wake up, so the game keeps asking for a while
    async function askMarket(path, alive = () => true, body) {
        for (const end = Date.now() + 90000; ;) {
            const d = await ask(GIFT_API + path, 75000, body);
            if (!d.again || Date.now() > (d.error === 'x' ? end : end - 60000) || !alive()) return d;
            await wait(3000);
        }
    }
    const paid = () => { const n = +pay.amt, [lo, hi] = LIMITS.stars; return Number.isInteger(n) && n >= lo && n <= hi ? n : 0; };
    const base = () => Math.floor(paid() * STAR_RATE + 1e-6);
    const extra = () => Math.floor(base() * (PROMO[pay.code] || 0) / 100);
    const gain = () => base() + extra();
    const topMain = () => topTab === 'nft' ? giftMain() : topTab === 'gram' ? gramMain() : paid() ? { text: t('payBtn', { g: nf(gain()), n: nf(paid()) + ' ★' }), on: paySheet } : { text: t('enterAmt'), off: true };
    // The top-up has three tabs: Stars, Gram, and an NFT gift that the player hands over in the chat with our account
    let topTab = 'stars';
    const topIntro = () => t(topTab === 'nft' ? 'ngB' : topTab === 'gram' && LIVE ? 'grB' : 'topB');
    const topHtml = () => `<div class="seg toptabs" role="group" aria-label="${t('topup')}">${[['stars', 'Stars'], ['gram', 'Gram'], ['nft', t('ngTab')]].map(([v, l]) => `<button class="${v === topTab ? 'on' : ''}" aria-pressed="${v === topTab}" data-a="topTab" data-v="${v}">${l}</button>`).join('')}</div>` + (topTab === 'nft' ? giftHtml() : topTab === 'gram' ? gramHtml() : starsHtml());
    const drawTop = () => { if (sheet) drawTopup(); else redraw(); };
    const GIFT_LINK = link(CFG.giftLink), GIFT_NAME = '@' + GIFT_LINK.split('?')[0].split('/').pop();
    const gf = { link: '', q: null, dep: null, wait: false, note: '' };      // the link, its price, the deposit the server waits for
    const giftSlug = () => { const x = /(?:^|\/\/|\s)(?:t\.me|telegram\.me)\/nft\/([A-Za-z0-9]{2,40}-\d{1,9})(?![\w-])/i.exec(gf.link); return x ? x[1] : ''; };
    const giftWhy = e => { const k = e instanceof Refusal && { nogift: 'ngNo', noprice: 'ngNoPrice', market: 'ngMarket', rate: 'ngRate', notyours: 'ngOther', onchain: 'ngChain', nonft: 'ngOff', many: 'ngMany', trouble: 'failT' }[e.message]; return k ? t(k) : whyNot(e); };
    const chatLink = a => `<button class="share chatl" data-a="giftChat">${ico('i-send')}${t('ngTalk', { a: esc(a) })}</button>`;
    // Pasting the link. Where the page may read the clipboard without asking, the button is there only while the clipboard holds a link.
    // Everywhere else (Telegram on phones among them) it is always there, and the clipboard is read when the player taps it
    let clipShow = true;
    const isUrl = s => /^(https?:\/\/\S+|(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*)$/i.test(s) && s.length <= 200;
    async function clipLook() {
        let show = true;
        try { if ((await navigator.permissions.query({ name: 'clipboard-read' })).state === 'granted') show = isUrl((await navigator.clipboard.readText()).trim()); } catch (e) { show = true; }
        clipShow = show; const el = $('#giftPaste'); if (el) el.hidden = !show;
    }
    // The browser's way and Telegram's way at once: the first text wins. Telegram gives it only to games opened from the attachment menu and may not answer at all
    const clipText = () => new Promise(done => {
        let left = 2; const got = s => { if (typeof s === 'string' && s.trim()) done(s.trim()); else if (!--left) done(''); };
        try { navigator.clipboard.readText().then(got, () => got('')); } catch (e) { got(''); }
        if (inTG && ver('6.4') && tg.readTextFromClipboard) { setTimeout(got, 1500, ''); try { tg.readTextFromClipboard(s => { if (s) done(s.trim()); }); } catch (e) { } } else got('');
    });
    async function giftPaste() {
        if (busy || gf.wait) return;
        const s = await clipText(), el = $('#gift'); if (!el || gf.wait) return;
        if (!s) { el.focus(); return toast(t('ngPasteNo')); }
        if (!isUrl(s)) { Haptic.note('error'); return toast(t('ngPasteBad')); }
        gf.link = s; gf.note = ''; return giftPrice();
    }
    function giftHtml() {
        const row = (a, b) => `<div><small>${a}</small><b>${b}</b></div>`, q = gf.q, d = gf.dep;
        if (d) return `<div class="proof">${row(t('ngGift'), esc(d.gift))}${row(t('ngTo'), esc('@' + d.to))}${row(t('payGet'), val(d.n))}</div>
  <p class="kept left">${t(d.st === 'review' ? 'ngReview' : 'ngWait', { g: esc(d.gift), a: esc('@' + d.to), m: d.minutes })}</p>
  <p class="promo-n" role="status">${gf.note}</p>
  ${chatLink('@' + d.to)}
  <button class="pill q wide" data-a="giftNew">${t('ngNew')}</button>`;
        return `<div class="promo ${gf.note ? 'bad' : ''}"><input id="gift" class="plain" type="url" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" enterkeyhint="done" maxlength="200" placeholder="t.me/nft/PlushPepe-1" aria-label="${t('ngLink')}" value="${esc(gf.link)}" ${gf.wait ? 'disabled' : ''}><button data-a="giftPrice" ${gf.wait ? 'disabled' : ''}>${t(gf.wait ? 'ngLooking' : 'ngCheck')}</button></div>
  <p class="promo-n" id="giftN" role="status">${gf.note}</p>
  <button class="pill q wide" id="giftPaste" data-a="giftPaste" ${clipShow ? '' : 'hidden'} ${gf.wait ? 'disabled' : ''}>${ico('i-paste')}${t('ngPaste')}</button>
  ${chatLink(GIFT_NAME)}
  ${q ? `<div class="proof">${row(t('ngGift'), esc(q.gift))}${q.model ? row(t('ngModel'), esc(q.model)) : ''}${Object.entries(q.sales).map(([n, v]) => row(t((q.market === 'Getgems' ? 'ngBy_' : 'ngTg_') + n), `<span class="v">${nf(v)} ${STAR}</span>`)).join('')}${row(t('payGet'), '≈ ' + val(q.brpt))}</div>
  <p class="kept left">${t(q.market === 'Getgems' ? 'ngCut' : 'ngCutTg', { p: q.cut })}${q.review ? ' ' + t('ngCheckBy') : ''}</p>` : ''}
  <p class="kept left">${t(q ? 'ngFinal' : 'ngHow', { a: esc(GIFT_NAME) })}</p>`;
    }
    const giftMain = () => gf.wait ? { text: t('ngLooking'), off: true } : gf.dep ? gf.dep.st === 'review' ? { text: t('supBtn'), on: openSupport } : { text: t('ngSent'), on: giftSent } : gf.q ? { text: t('ngHand'), on: giftHand } : { text: t('ngChat'), on: () => openGiftChat() };
    function openGiftChat(gift = '') {
        const url = gf.dep ? 'https://t.me/' + gf.dep.to : GIFT_LINK; if (!url) return toast(t('ngOff'));
        const to = url + (gift ? '?text=' + encodeURIComponent(t('ngText', { g: 't.me/nft/' + gift })) : '');
        if (inTG && tg.openTelegramLink) tg.openTelegramLink(to); else window.open(to, '_blank', 'noopener');
    }
    async function giftDo(work) {
        if (busy || gf.wait) return;
        if (document.activeElement) document.activeElement.blur();
        gf.wait = true; gf.note = ''; giftDraw();
        try { await work(); } catch (e) {
            gf.wait = false; if (e instanceof Refusal && ['build', 'blocked', 'open it in Telegram'].includes(e.message)) return refused(e);
            gf.note = giftWhy(e); Haptic.note('error');
        }
        gf.wait = false; giftDraw();
    }
    // The answer may come when the player has already gone to another page
    const giftDraw = () => { if (topTab === 'nft' && (sheet ? $('#sheet .toptabs') : cur().s === 'topup')) { drawTop(); syncMain(); } };
    function giftPrice() {
        const gift = giftSlug(); gf.q = null;
        if (!gift) { gf.note = t('ngBad'); Haptic.note('error'); return giftDraw(); }
        if (!LIVE) { gf.note = t('ngDemo'); return giftDraw(); }
        return giftDo(async () => { gf.q = await server('quote', { gift }); Haptic.note('success'); });
    }
    // First the server notes who is going to send which gift, then the chat opens: that is how the gift is recognised when it arrives
    const giftHand = () => giftDo(async () => { gf.dep = await server('gift', { gift: gf.q.gift }); openGiftChat(gf.dep.gift); });
    const giftSent = () => giftDo(async () => {
        const lvl = level(), d = await server('arrived', { id: gf.dep.id });
        if (d.st === 'paid') { Object.assign(gf, { link: '', q: null, dep: null, wait: false }); topped(d.n, lvl); }
        else if (d.st === 'new') gf.note = t('ngNotYet'); else if (d.st === 'review') gf.dep.st = 'review'; else { gf.dep = gf.q = null; gf.note = t('ngOver'); }
    });
    const starsHtml = () => `<label class="amt"><span>${t('amount')}</span><input id="amt" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="8" placeholder="0" value="${esc(pay.amt)}"><b>${STAR}</b></label>
  <p class="getl"><span id="getN"></span>${STAR_RATE === 1 ? '' : `<span>1 ${STAR} = ${val(STAR_RATE)}</span>`}</p>
  ${promoHtml()}`;
    const promoHtml = () => `${pay.code ? `<div class="promo on"><span>${t('promoOn', { c: pay.code, p: PROMO[pay.code] })}</span><button data-a="promoOff" aria-label="${t('close')}">${ico('i-x')}</button></div>`
            : `<div class="promo"><input id="promo" type="text" autocapitalize="characters" autocomplete="off" spellcheck="false" enterkeyhint="done" maxlength="20" placeholder="${t('promo')}" aria-label="${t('promo')}"><button data-a="promo">${t('apply')}</button></div>`}
  <p class="promo-n" id="promoN" role="status"></p>`;
    // Gram, the coin of the TON network (Toncoin until June 2026). The player sends it from a wallet with a comment, and the server recognises the comment.
    // The rate comes from the server, which reads the prices of Stars on Fragment. The demo in a browser has the one from settings.json
    const GRAM = D.settings.topUp.gram, GRAMSIGN = '<svg class="st gramsign" aria-hidden="true"><use href="#i-gram"/></svg>';
    const gm = { hand: false, amt: '10', rate: LIVE ? 0 : GRAM.stars, lo: 1, hi: 1000, at: 0, asking: false, dep: null, went: false, wait: false, note: '' };
    const gramStops = () => { const a = []; for (let n = Math.ceil(gm.lo); n < gm.hi; n += n < 20 ? 1 : n < 100 ? 5 : n < 500 ? 25 : 50) a.push(n); return [...a, gm.hi]; };
    const grams = () => { const n = +gm.amt; return n >= gm.lo && n <= gm.hi ? n : 0; };
    const gramBase = () => Math.floor(grams() * gm.rate * STAR_RATE + 1e-6);
    const gramExtra = () => Math.floor(gramBase() * (PROMO[pay.code] || 0) / 100);
    const gramHere = () => topTab === 'gram' && (sheet ? $('#sheet .toptabs') : cur().s === 'topup');
    const gramDraw = () => { if (gramHere()) { drawTop(); syncAmount(); } };
    function gramHtml() {
        const d = gm.dep, row = (a, b, c) => `<div><small>${a}</small><b>${b}</b>${c ? `<button class="cp" data-a="gramCopy" data-v="${c}">${t('copy')}</button>` : ''}</div>`;
        if (d && gm.hand) return `<div class="proof gramto">${row(t('grSend'), `${nf(+d.amt)} Gram`, 'amt')}${row(t('grTo'), `<span class="addr">${esc(d.to)}</span>`, 'to')}${row(t('grNote'), esc(d.id), 'id')}${row(t('payGet'), val(d.n))}</div>
  <p class="kept left"><b>${t('grMust')}</b> ${t('grWait', { m: d.minutes })}</p>
  <p class="promo-n" role="status">${gm.note}</p>
  ${gm.went ? `<button class="pill q wide" data-a="gramWallet">${t('grOpen')}</button>` : `<button class="pill q wide" data-a="gramSent">${t('grSent')}</button>`}
  <button class="pill q wide" data-a="gramNew">${t('grNew')}</button>`;
        return `<div class="gcard">
    <label class="gpay"><span>${t('grPay')}</span><input id="gram" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="7" placeholder="0" value="${esc(gm.amt)}"><b>${GRAMSIGN}Gram</b></label>
    <input type="range" id="gramS" min="0" max="${gramStops().length - 1}" step="1" aria-label="${t('grSlide')}">
    <div class="gquick" role="group" aria-label="${t('grSlide')}">${[5, 10, 25, 50, 100].filter(n => n >= gm.lo && n <= gm.hi).map(n => `<button data-a="gramSet" data-v="${n}">${n}</button>`).join('')}</div>
    <div class="gget"><span>${t('youGet')}</span><b id="getN" aria-live="polite"></b></div>
  </div>
  ${promoHtml()}
  <p class="promo-n" id="gramN" role="status" ${gm.note ? '' : 'hidden'}>${gm.note}</p>
  <div id="gramW">${walletHtml()}</div>
  <p class="gramr" id="gramR"></p>`;
    }
    function syncGram() {
        const s = $('#gramS');
        if (s) {
            const a = gramStops(), i = a.reduce((b, n, k) => Math.abs(n - gm.amt) < Math.abs(a[b] - gm.amt) ? k : b, 0);
            s.max = a.length - 1; s.value = i; s.style.setProperty('--f', i / (a.length - 1) * 100 + '%'); s.setAttribute('aria-valuetext', nf(a[i]) + ' Gram');
            $('#getN').innerHTML = !grams() ? `<i>${t('limits', { a: nf(gm.lo), b: nf(gm.hi) + ' Gram' })}</i>` : gm.rate ? `${gramExtra() ? `<small>+${nf(gramExtra())}</small> ` : ''}${val(gramBase() + gramExtra())}` : `<i>${t('grAsk')}</i>`;
            for (const b of $('.gquick').children) { const on = +b.dataset.v === +gm.amt; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.disabled = gm.wait; }
            $('#gramR').innerHTML = gm.rate ? t('grRate', { n: nf(gm.rate) + ' ' + STAR }) : '';
            $('#gramN').hidden = !gm.note; $('#gramN').textContent = gm.note;
            $('#gram').disabled = s.disabled = gm.wait; $('#gramW').innerHTML = walletHtml();
            gramRate(); if (LIVE) wallet().catch(() => { });
        }
        if (sheet) sheet.main = topMain();
        syncMain();
    }
    // The rate is asked again every minute while the tab is used
    async function gramRate() {
        if (!LIVE || gm.asking || Date.now() - gm.at < 60000) return;
        gm.asking = true;
        try { const d = await server('rate'); Object.assign(gm, { rate: d.stars, lo: d.lo, hi: d.hi, note: '' }); } catch (e) { gm.rate = 0; gm.note = gramWhy(e); }
        gm.at = Date.now(); gm.asking = false;
        if (gramHere() && !gm.dep) syncGram();
    }
    const gramWhy = e => { const k = e instanceof Refusal && { rate: 'grNoRate', noton: 'grOff', many: 'ngMany', trouble: 'failT' }[e.message]; return k ? t(k) : whyNot(e); };
    const gramMain = () => gm.wait ? { text: t(gm.step || 'ngLooking'), off: true } : gm.dep && gm.hand ? gm.went ? { text: t('grSent'), on: gramSent } : { text: t('grOpen'), on: gramWallet }
        : gm.note && !gm.rate ? { text: t('grAgain'), on: () => { gm.at = 0; gm.note = ''; syncGram(); } }
        : grams() && gm.rate ? { text: t('payBtn', { g: nf(gramBase() + gramExtra()), n: nf(grams()) + ' Gram' }), on: LIVE ? gramPay : gramDemo } : { text: t(grams() ? 'grAsk' : 'enterAmt'), off: true };
    async function gramDo(work) {
        if (busy || gm.wait) return;
        if (document.activeElement) document.activeElement.blur();
        gm.wait = true; gm.note = ''; syncGram();
        try { await work(); } catch (e) {
            gm.wait = false; gm.step = ''; if (e instanceof Refusal && ['build', 'blocked', 'open it in Telegram'].includes(e.message)) return refused(e);
            if (e.message === 'used code' || e.message === 'no code') pay.code = '';
            gm.note = gramWhy(e); Haptic.note('error');
        }
        gm.wait = false; gm.step = ''; gramDraw();
    }
    const gramOrder = async () => { gm.dep = await server('gram', { amt: String(grams()), code: pay.code }); gm.went = false; };
    // TON Connect: Telegram's own wallet or any other one. It is connected once, then the amount, the address and the comment are already in the wallet, the player only confirms.
    // The library is big, so it loads with the tab. Nothing it says credits anything: that needs the transfer itself, which the server finds on the blockchain
    let tc = null, tcWait = null;
    const wallet = () => tcWait || (tcWait = (async () => {
        if (!window.TON_CONNECT_UI) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/tonconnect-ui-6.2.2.min.js'; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('no TON Connect')); }; document.head.append(s); });
        tc = new TON_CONNECT_UI.TonConnectUI({ manifestUrl: new URL('tonconnect-manifest.json', location.href.split(/[?#]/)[0]).href, language: S.lang, analytics: { mode: 'off' }, uiPreferences: { theme: 'DARK' }, actionsConfiguration: { twaReturnUrl: baseLink() + '?startapp', notifications: [] } });
        tc.onStatusChange(() => { if ($('#gramW')) $('#gramW').innerHTML = walletHtml(); });
        await Promise.race([tc.connectionRestored, wait(5000)]);
        return tc;
    })().catch(e => { tcWait = null; throw e; }));
    function walletHtml() {
        if (!LIVE) return '';
        const a = tc && tc.connected && tc.account ? TON_CONNECT_UI.toUserFriendlyAddress(tc.account.address) : '', who = a && tc.wallet && tc.wallet.name || '';
        const box = (top, low, btn) => `<div class="gramw"><i>${ico('i-wallet')}</i><span>${top}<small>${low}</small></span>${btn}</div>`;
        return a ? box(esc(who || t('grWallet')), esc(a.slice(0, 4) + '…' + a.slice(-4)), `<button data-a="gramOff" ${gm.wait ? 'disabled' : ''}>${t('grOffW')}</button>`)
            : box(t('grAny'), t('grNext'), `<button data-a="gramHand" ${gm.wait || !grams() || !gm.rate ? 'disabled' : ''}>${t('grHand')}</button>`);
    }
    // A comment as wallets expect it: one cell with 32 zero bits and the text, written as a "bag of cells"
    const tonComment = text => { const n = 4 + text.length; return btoa(String.fromCharCode(0xb5, 0xee, 0x9c, 0x72, 1, 1, 1, 1, 0, n + 2, 0, 0, n * 2, 0, 0, 0, 0) + text); };
    const gramStep = k => { gm.step = k; syncGram(); };
    const gramPay = () => gramDo(async () => {
        const ui = await wallet().catch(() => null);
        await gramOrder();
        if (!ui) { gm.hand = true; gm.note = t('grNoTc'); return; }      // the library did not load: the transfer by hand still works
        gm.hand = false; ui.uiOptions = { language: S.lang };
        const d = gm.dep, ask = () => ui.sendTransaction({ validUntil: Math.floor(Date.now() / 1000) + 600, network: '-239', messages: [{ address: d.to, amount: d.nano, payload: tonComment(d.id) }] }, { enableEmbeddedRequest: true });
        gramStep(ui.connected ? 'grConfirm' : 'grConnect');
        try {
            let r = await ask();
            if (!r.hasResponse && !r.connectResult.dispatched) { gramStep('grConfirm'); r = await ask(); }      // the wallet is connected now, but it has not seen the payment yet
        } catch (e) {
            console.warn('TON Connect:', e && e.name); const no = /UserRejects/.test(e && e.name), shut = !ui.connected;
            gm.dep = null; gm.note = t(no || shut ? 'grStop' : 'grFail'); return;
        }
        gramStep('grComing'); const lvl = level();
        for (const end = Date.now() + 180000; Date.now() < end; await wait(4000)) {
            let a; try { a = await server('arrived', { id: d.id }, 10000); } catch (e) { continue; }
            if (a.st === 'paid') { gm.dep = null; gm.wait = false; gm.step = ''; pay.code = ''; return gramHere() ? topped(a.n, lvl) : (syncBalance(), toast(t('added', { n: nf(a.n) }))); }
            if (a.st !== 'new') break;
        }
        gm.dep = null; gm.note = t('grLate');
    });
    const gramHand = () => gramDo(async () => { await gramOrder(); gm.hand = true; });
    async function gramDemo() {
        const n = gramBase() + gramExtra(); if (busy || !n) return;
        if (document.activeElement) document.activeElement.blur();
        setBusy(true); Main.set({ text: topMain().text, busy: true }); const lvl = level(); await wait(600);
        S.dep += gramBase(); S.balance += n; log('top', { by: 'ton', n, p: PROMO[pay.code] || 0 });
        if (pay.code) { S.promos.push(pay.code); pay.code = ''; }
        save(); topped(n, lvl);
    }
    function gramWallet() {
        if (!gm.dep) return;
        gm.went = true; if (inTG && tg.openLink) tg.openLink(gm.dep.url); else window.open(gm.dep.url, '_blank', 'noopener'); gramDraw();
    }
    const gramSent = () => gramDo(async () => {
        const lvl = level(), d = await server('arrived', { id: gm.dep.id });
        if (d.st === 'paid') { Object.assign(gm, { dep: null, wait: false }); pay.code = ''; topped(d.n, lvl); }
        else if (d.st === 'new') gm.note = t('grNotYet'); else { gm.dep = null; gm.note = t('ngOver'); }
    });
    function syncAmount() {
        if (topTab === 'gram') return syncGram();
        if (topTab === 'nft') { clipLook(); if (sheet) sheet.main = topMain(); return syncMain(); }
        const [lo, hi] = LIMITS.stars;
        $('#getN').innerHTML = paid() ? `${t('youGet')} ${val(gain())}${extra() ? ` <small>(+${nf(extra())})</small>` : ''}` : t('limits', { a: nf(lo), b: nf(hi) + ' ★' });
        if (sheet) sheet.main = topMain();
        syncMain();
    }
    function topupSheet(need = 0) {
        if (busy) return;
        if (need) topTab = 'stars';
        if (need) pay.amt = String(clamp(Math.ceil(need / STAR_RATE), ...LIMITS.stars));
        drawTopup();
    }
    function drawTopup() { openSheet(`<h2>${t('topup')}</h2><p>${topIntro()}</p>${topHtml()}`, topMain()); syncAmount(); }
    // The player sees the price here, then again in Telegram's own payment window. In a browser the game is a demo and nobody is charged
    function paySheet() {
        if (busy || !gain()) return;
        if (document.activeElement) document.activeElement.blur();
        const row = (a, b) => `<div><small>${a}</small><b>${b}</b></div>`;
        openSheet(`<h2>${t('payT')}</h2><p>${t('payB')}</p>
    <div class="proof">${row(t('payGet'), val(base()))}${extra() ? row(`${pay.code}, +${PROMO[pay.code]}%`, `<span class="v">+${nf(extra())} ${STAR}</span>`) : ''}${row(t('payWith'), 'Telegram Stars')}${row(t('paySum'), `<span class="v">${nf(paid())} ${STAR}</span>`)}</div>
    <p class="kept">${t('payNote')}</p>`, { text: t('payGo', { g: nf(gain()), n: nf(paid()) + ' ★' }), on: addStars });
    }
    async function addStars() {
        const plus = gain(); if (busy || !plus) return;
        if (document.activeElement) document.activeElement.blur();
        setBusy(true); Main.set({ text: sheet && Main.cfg ? Main.cfg.text : topMain().text, busy: true });
        const lvl = level(); for (const k in GOAL) seenGoal[k] = GOAL[k]();
        if (LIVE) return payStars(lvl);
        await wait(600);
        S.dep += base(); S.balance += plus; log('top', { by: 'stars', n: plus, p: PROMO[pay.code] || 0 });
        if (pay.code) { S.promos.push(pay.code); pay.code = ''; }
        save(); topped(plus, lvl);
    }
    // The server makes the invoice, Telegram takes the Stars and tells the server, and the server credits them. What Telegram tells this page
    // only decides whether it asks the server: Stars appear when the server says that the payment is confirmed
    async function payStars(lvl) {
        let bill; try { bill = await server('invoice', { amt: paid(), code: pay.code }); } catch (e) { setBusy(false); if (e.message === 'used code' || e.message === 'no code') pay.code = ''; dropSheet(); return refused(e); }
        const stop = why => { setBusy(false); paySheet(); Haptic.note('error'); toast(t(why)); };
        let st; try { st = await new Promise(done => tg.openInvoice(bill.url, done)); } catch (e) { return stop('payOld'); }
        if (st !== 'paid' && st !== 'pending') return stop(st === 'cancelled' ? 'payStop' : 'payFail');
        Main.set({ text: t('payWait'), busy: true });
        for (const end = Date.now() + 60000; Date.now() < end; await wait(2500)) {
            let d; try { d = await server('check', { id: bill.id }, 10000); } catch (e) { continue; }
            if (d.st === 'paid') { pay.code = ''; return topped(d.n, lvl); }
        }
        pay.code = ''; setBusy(false); dropSheet(); syncBack(); redraw(); syncMain(); toast(t('payLate'));      // the server credits it as soon as Telegram's message comes
    }
    function topped(plus, lvl) {
        setBusy(false);
        dropSheet(); syncBack(); syncBalance();
        if (cur().s === 'upgrade') syncUpgrade(); else if (['topup', 'mine', 'profile', 'level', 'home', 'case'].includes(cur().s)) redraw();
        syncMain(); Haptic.note('success'); toast(t('added', { n: nf(plus) }) + (level() > lvl ? '. ' + t('lvUp', { n: level() }) : ''));
    }
    const langSeg = () => `<div class="seg">${[['en', 'English'], ['ru', 'Русский']].map(([v, l]) => `<button class="${v === S.lang ? 'on' : ''}" aria-pressed="${v === S.lang}" data-a="lang" data-v="${v}">${l}</button>`).join('')}</div>`;
    function demoSheet() {
        if (LIVE) return;
        const seg = (a, opts, on) => `<div class="seg">${opts.map(([v, l]) => `<button class="${v === on ? 'on' : ''}" aria-pressed="${v === on}" data-a="${a}" data-v="${v}">${l}</button>`).join('')}</div>`;
        openSheet(`<h2>${t('demoT')}</h2><p>${t('demoB')}</p>
    <div class="set"><b>${t('lang')}</b>${langSeg()}</div>
    <div class="set"><b>${t('next')}</b>${seg('next', [['rnd', t('rnd')], ['win', t('win')], ['lose', t('lose')], ['top', t('topDrop')]], S.next).replace('class="seg', 'class="four seg')}</div>
    <div class="set"><button class="sw" role="switch" aria-checked="${S.fail}" data-a="fail"><span>${t('failNext')}</span><i></i></button></div>
    <button class="pill q" style="width:100%;margin-top:16px" data-a="week">${t('dmWeek')}</button>
    <button class="pill q" style="width:100%;margin-top:10px" data-a="reset">${t('reset')}</button>`, null);
    }

    /* =====================================================================
       9. Upgrade
       ===================================================================== */
    const targetsFor = v => AIMS.filter(a => a.v > v);
    const MIDDLE = 50;                 // the ball starts at the zero of both axes
    // The upgrade has two looks: the circle with the point X (the usual one) and the sine (S.sine). They are only pictures of the same roll and the same chance. Space is behind both
    const wheelLook = () => S.sine ? 'graph' : 'circ', upLook = () => S.sine ? 'waves' : 'cosmos';
    let spot = { x: 0, y: 0 }, trail = [], ballAt = MIDDLE; // where the point X in the circle (its coordinates, 1 is the radius) and the ball on the sine (0 is the left end, 100 the right end) stand. Both show the same roll

    // The circle with the point X: a circle in a coordinate system. The roll is the angle, counted from 0 to 2π against the clock like in geometry, so a chance of 30% is the sector from 0 to 0.6π,
    // from the origin to the edge. The point X flies about inside the circle, bounces off its edge and stops at the angle of the roll. How far from the origin it stops means nothing
    const CX = 175, CY = 176, CR = 118, at2 = (a, r) => [CX + Math.cos(a) * CR * r, CY - Math.sin(a) * CR * r];
    const xy = (a, r) => at2(a, r).map(n => n.toFixed(2)).join(' ');
    // The angles in twelfths of π
    const RADIANS = [[0, '0, 2π'], [2, 'π/6'], [3, 'π/4'], [4, 'π/3'], [6, 'π/2'], [8, '2π/3'], [9, '3π/4'], [10, '5π/6'], [12, 'π'], [14, '7π/6'], [15, '5π/4'], [16, '4π/3'], [18, '3π/2'], [20, '5π/3'], [21, '7π/4'], [22, '11π/6']];
    // The space behind the upgrade: two layers of stars that drift past each other, a nebula, a planet and now and then a shooting star. The stars are drawn once, always the same ones
    const starSky = (n, size, big, seed) => {
        let k = seed; const r = () => (k = (k * 16807) % 2147483647) / 2147483647, tint = ['#fff', '#fff', '#cfe4ff', '#ffe3c4', '#e3d1ff'];
        return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'>${Array.from({ length: n }, () => `<circle cx='${(r() * size).toFixed(1)}' cy='${(r() * size).toFixed(1)}' r='${(.35 + r() * r() * big).toFixed(2)}' fill='${tint[Math.floor(r() * 5)]}' opacity='${(.35 + r() * .65).toFixed(2)}'/>`).join('')}</svg>`).replace(/'/g, '%27')}")`;
    };
    const SKY = [starSky(70, 360, .9, 11), starSky(24, 480, 1.7, 47)];
    // The stars go by the clock, so they don't jump back when a page is drawn again
    const late = (from = 0) => `animation-delay:${(from - performance.now() / 1000).toFixed(2)}s`;
    // A planet as a picture: a ball lit from the top left, 200 wide in a field of 400, with what its page asks for. c: colours from light to dark
    const planetPic = ({ c, bands, spot, land, craters, cracks, ring, tilt = -18, glow = c[1], seed = 5, kind }) => {
        let k = seed * 7919; const r = () => (k = (k * 16807) % 2147483647) / 2147483647, n1 = x => x.toFixed(1);
        const halo = `<radialGradient id='h'><stop offset='.6' stop-color='${glow}' stop-opacity='.55'/><stop offset='1' stop-color='${glow}' stop-opacity='0'/></radialGradient>`;
        let body;
        if (kind === 'sun') body = `<defs><radialGradient id='h'><stop offset='.35' stop-color='${glow}' stop-opacity='.8'/><stop offset='.6' stop-color='${glow}' stop-opacity='.22'/><stop offset='1' stop-color='${glow}' stop-opacity='0'/></radialGradient><radialGradient id='b'><stop offset='0' stop-color='${c[0]}'/><stop offset='.7' stop-color='${c[1]}'/><stop offset='1' stop-color='${c[2]}'/></radialGradient></defs><circle r='200' fill='url(#h)'/>${Array.from({ length: 18 }, (_, i) => `<path d='M0 -${n1(108 + r() * 8)}v-${n1(18 + r() * 42)}' transform='rotate(${i * 20 + r() * 9})' stroke='${c[0]}' stroke-width='3' stroke-linecap='round' opacity='${n1(.3 + r() * .4)}'/>`).join('')}<circle r='100' fill='url(#b)'/>${Array.from({ length: 7 }, () => `<ellipse cx='${n1(r() * 120 - 60)}' cy='${n1(r() * 120 - 60)}' rx='${n1(6 + r() * 14)}' ry='${n1(4 + r() * 7)}' fill='${c[2]}' opacity='.35'/>`).join('')}`;
        else if (kind === 'eclipse') body = `<defs><radialGradient id='h'><stop offset='.46' stop-color='${c[0]}'/><stop offset='.56' stop-color='${glow}' stop-opacity='.5'/><stop offset='1' stop-color='${glow}' stop-opacity='0'/></radialGradient></defs><circle r='200' fill='url(#h)'/><circle r='98' fill='#04050d'/><circle r='99' fill='none' stroke='${c[0]}' stroke-width='2.500'/><circle cx='70' cy='-70' r='9' fill='#fff'/><circle cx='70' cy='-70' r='22' fill='#fff' opacity='.3'/>`;
        else {
            const half = up => ring ? `<g transform='rotate(${tilt})' fill='none'>${[[186, 7, .5], [172, 13, .85], [153, 9, .6], [138, 5, .35]].map(([x, w, o]) => `<path d='M${-x} 0A${x} ${n1(x * .24)} 0 0 ${up ? 1 : 0} ${x} 0' stroke='${ring}' stroke-width='${w}' opacity='${o}'/>`).join('')}</g>` : '';
            let y = -100, skin = '';
            if (bands) while (y < 100) { const h = 8 + r() * 22; skin += `<path d='M-110 ${n1(y)}Q0 ${n1(y + 22)} 110 ${n1(y)}v${n1(h)}Q0 ${n1(y + h + 22)} -110 ${n1(y + h)}z' fill='${bands[Math.floor(r() * bands.length)]}' opacity='${n1(.25 + r() * .45)}'/>`; y += h + r() * 8; }
            if (spot) skin += `<ellipse cx='30' cy='34' rx='25' ry='14' fill='${spot}'/><ellipse cx='30' cy='34' rx='15' ry='7' fill='#fff' opacity='.25'/>`;
            if (land) skin += `<g fill='${land}'><path d='M-70 -62Q-40 -88 -12 -70Q6 -56 -14 -38Q-22 -14 -44 -20Q-52 0 -36 14Q-22 40 -40 66Q-58 50 -58 20Q-88 -10 -70 -62z'/><path d='M22 -48Q52 -70 84 -44Q100 -10 78 6Q70 40 48 50Q30 34 36 10Q12 -4 22 -48z'/><path d='M4 74Q30 62 52 76Q40 96 14 92z'/></g><g fill='none' stroke='#fff' stroke-width='7' stroke-linecap='round' opacity='.6'><path d='M-88 -30Q-50 -44 -20 -28'/><path d='M-10 -4Q30 -20 70 -6'/><path d='M-60 44Q-20 32 20 46'/><path d='M30 28Q50 22 74 30'/></g>`;
            if (craters) skin += Array.from({ length: craters }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * 88, q = 4 + r() * r() * 20, x = Math.cos(a) * d, z = Math.sin(a) * d; return `<circle cx='${n1(x)}' cy='${n1(z)}' r='${n1(q)}' fill='#000' opacity='.24'/><circle cx='${n1(x + q * .16)}' cy='${n1(z + q * .16)}' r='${n1(q * .84)}' fill='${c[0]}' opacity='.2'/>`; }).join('');
            if (cracks) skin += `<g fill='none' stroke='${cracks}' stroke-linecap='round' stroke-linejoin='round'>${Array.from({ length: 11 }, () => { let x = r() * 180 - 90, z = r() * 180 - 90, d = `M${n1(x)} ${n1(z)}`; for (let i = 0; i < 4; i++) d += `L${n1(x += r() * 54 - 27)} ${n1(z += r() * 54 - 27)}`; return `<path d='${d}' stroke-width='7' opacity='.3'/><path d='${d}' stroke-width='2.400'/>`; }).join('')}</g>`;
            body = `<defs>${halo}<radialGradient id='b' cx='.32' cy='.28' r='.85'>${c.map((x, i) => `<stop offset='${[0, .4, .72, 1][i]}' stop-color='${x}'/>`).join('')}</radialGradient><radialGradient id='s' cx='.3' cy='.26' r='.86'><stop offset='.35' stop-opacity='0'/><stop offset='1' stop-opacity='.82'/></radialGradient><clipPath id='q'><circle r='100'/></clipPath></defs><circle r='165' fill='url(#h)'/>${half(true)}<circle r='100' fill='url(#b)'/><g clip-path='url(#q)'><g transform='rotate(${tilt})'>${skin}</g></g><circle r='100' fill='url(#s)'/>${half(false)}`;
        }
        return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-200 -200 400 400'>${body}</svg>`).replace(/'/g, '%27')}")`;
    };
    const MOON = { c: ['#f1f3fa', '#a3abc0', '#4e566e', '#171b2b'], craters: 22 };
    // Every page has its own place in space. neb: three clouds, [x %, y %, colour, strength]. sky: planets, [x %, y %, width in pixels on a phone, how clearly it shows, the planet, y % on a large screen when it is another one]
    const SPACES = {
        home: { neb: [[20, 20, '60, 110, 235', .4], [88, 36, '255, 63, 127', .2], [50, 96, '40, 170, 230', .26]], sky: [[100, 47, 150, .85, { c: ['#b6ecff', '#3b8fe0', '#143f94', '#061230'], land: '#4fae6c', glow: '#5cb8ff' }], [7, 57, 26, .8, MOON]] },
        cow: { neb: [[18, 26, '70, 190, 110', .3], [90, 30, '120, 70, 220', .3], [50, 94, '200, 220, 80', .14]], sky: [[99, 16, 92, .85, { c: ['#d8ffc0', '#6cc46a', '#2a6b46', '#0a2018'], bands: ['#a8e58a', '#3d8f56', '#e6f7b0'], ring: '#d9e8a4', tilt: -24, seed: 11 }], [5, 47, 12, .75, MOON, 76], [15, 49, 18, .75, { ...MOON, seed: 8 }, 79], [28, 52.5, 27, .75, { ...MOON, seed: 13 }, 84]] },
        upgrade: { neb: [[22, 24, '108, 60, 220', .42], [86, 38, '255, 63, 127', .24], [55, 92, '30, 110, 230', .28]], sky: [[99, 47, 92, .8, { c: ['#dccbff', '#8b62e6', '#40238f', '#120832'], bands: ['#b79bff', '#5d3bc0', '#f0d6ff'], ring: '#e2c9ff', tilt: -22, seed: 3 }], [3, 50, 24, .8, { c: ['#ffc9dd', '#f0578f', '#8a1f55', '#2a0719'], craters: 9, seed: 21 }]] },
        waves: { neb: [[50, 38, '40, 190, 140', .26], [0, 30, '210, 60, 110', .26], [100, 46, '120, 60, 220', .3]], sky: [[100, 53, 116, .8, { c: ['#c9fff0', '#35b8a4', '#11595f', '#04191f'], bands: ['#7ff0d4', '#1d7f86', '#d2fff2', '#2a9ab0'], tilt: 14, seed: 17 }], [4, 13, 22, .8, { c: ['#ffd9a8', '#e98a4a', '#7c3416', '#250d05'], bands: ['#ffc07a', '#b8582a'], seed: 9 }]] },
        profile: { neb: [[80, 12, '60, 120, 255', .36], [10, 48, '130, 70, 230', .34], [70, 96, '255, 63, 127', .2]], sky: [[90, 14, 84, .9, { c: ['#f4fdff', '#a5dcf6', '#4a86c4', '#12264a'], bands: ['#ffffff', '#7fbfe8', '#d6f3ff'], ring: '#d4f1ff', tilt: 20, seed: 6 }], [2, 66, 58, .6, { c: ['#ffd3e2', '#e06a9a', '#7a2450', '#240a18'], craters: 14, seed: 4 }]] },
        topup: { neb: [[18, 14, '255, 176, 46', .24], [92, 42, '130, 70, 230', .36], [40, 96, '30, 110, 230', .28]], sky: [[96, 74, 150, .85, { c: ['#fff3c4', '#f3b63c', '#935214', '#2c1304'], bands: ['#ffe08a', '#d68a24', '#fff0b8', '#b96a1a'], ring: '#ffd874', tilt: -16, seed: 14 }], [9, 80, 34, .8, { c: ['#ffd9b0', '#c9814a', '#6a3516', '#200d04'], craters: 12, seed: 2 }]] },
        items: { neb: [[84, 16, '255, 90, 170', .3], [12, 44, '90, 80, 240', .3], [60, 96, '255, 140, 80', .16]], sky: [[95, 64, 128, .75, { c: ['#ffe0f2', '#f067b0', '#8a2a86', '#270a33'], bands: ['#ffb3dc', '#c044a4', '#ffd9c2'], tilt: -30, seed: 23 }], [5, 88, 40, .6, { c: ['#d9ddff', '#7c86f0', '#343a9a', '#0d0f33'], ring: '#c4c9ff', bands: ['#a6aeff', '#5059cc'] }]] },
        history: { neb: [[80, 14, '150, 165, 210', .22], [8, 52, '70, 90, 170', .3], [60, 98, '110, 80, 190', .22]], sky: [[88, 62, 176, .7, { ...MOON, craters: 34, seed: 31 }], [6, 88, 20, .7, { c: ['#cfe4ff', '#6f9be0', '#2b4a8a', '#0a142c'] }]] },
        withdraw: { neb: [[86, 18, '255, 100, 60', .26], [10, 46, '190, 50, 90', .24], [60, 96, '90, 70, 200', .24]], sky: [[97, 62, 136, .75, { c: ['#ffc9a0', '#d9633a', '#7a2716', '#240a06'], craters: 18, bands: ['#f0884f', '#a83f24'], seed: 12 }], [70, 53, 14, .8, { ...MOON, seed: 40 }], [6, 82, 22, .7, { ...MOON, seed: 44 }]] },
        shop: { neb: [[84, 22, '255, 150, 70', .24], [8, 40, '230, 60, 130', .22], [50, 98, '80, 70, 220', .28]], sky: [[106, 9, 130, .5, { c: ['#fff0dc', '#e0a878', '#8f5636', '#2a140c'], bands: ['#fbe3c4', '#c07a4c', '#f3c79a', '#9a5a38', '#fff4e0'], spot: '#cf4f30', tilt: -12, seed: 19 }], [5, 78, 24, .7, { c: ['#fff6b8', '#e8c84a', '#8a6a14', '#2a1e04'], cracks: '#ff9a3c' }]] },
        level: { neb: [[84, 10, '255, 190, 70', .32], [8, 50, '255, 90, 90', .2], [60, 98, '120, 70, 220', .26]], sky: [[102, 5, 78, .6, { kind: 'sun', c: ['#fffbe0', '#ffd257', '#ff8a2a'], glow: '#ffb02e' }], [6, 80, 26, .75, { c: ['#ffd2b0', '#c26a3c', '#5c2512', '#1a0804'], craters: 8, seed: 16 }]] },
        friends: { neb: [[78, 16, '80, 200, 220', .26], [94, 30, '255, 100, 160', .24], [20, 90, '90, 80, 230', .3]], sky: [[70, 62, 70, .8, { c: ['#d2fbff', '#4fc4dc', '#1c6484', '#061e2c'], bands: ['#98eef8', '#2a93b0'], seed: 25 }], [93, 71, 96, .8, { c: ['#ffdbe8', '#f0709e', '#8c2c5c', '#2a0a1c'], bands: ['#ffb0cc', '#c44878'], seed: 26, tilt: 24 }], [5, 80, 18, .7, MOON]] },
        earn: { neb: [[86, 14, '255, 170, 60', .26], [8, 46, '240, 60, 140', .24], [60, 98, '70, 90, 240', .26]], sky: [[99, 12, 96, .6, { c: ['#fff0c9', '#ff9d5c', '#a2314f', '#2a0817'], bands: ['#ffd08a', '#e0506a', '#ffe9c0'], ring: '#ffd6a0', tilt: 26, seed: 61 }], [4, 90, 34, .7, { c: ['#e9d6ff', '#a06ff0', '#46248f', '#130733'], craters: 12, seed: 62 }]] },
        settings: { neb: [[84, 14, '140, 110, 255', .3], [8, 54, '50, 110, 220', .26], [60, 98, '170, 60, 180', .2]], sky: [[96, 8, 84, .8, { kind: 'eclipse', c: ['#efe8ff'], glow: '#8f74ff' }], [6, 86, 30, .6, { ...MOON, seed: 50 }]] },
        support: { neb: [[84, 16, '40, 200, 190', .28], [8, 50, '60, 100, 240', .3], [60, 98, '120, 70, 220', .22]], sky: [[91, 77, 104, .75, { c: ['#e2fff8', '#58d6c0', '#1c7480', '#07222c'], bands: ['#aef5e6', '#2f9fa2'], ring: '#aef0ea', tilt: -34, seed: 28 }], [7, 88, 26, .7, { c: ['#d6e2ff', '#7a96e6', '#33478e', '#0d1430'], craters: 10 }]] },
        doc: { neb: [[88, 8, '50, 90, 240', .3], [6, 56, '90, 60, 190', .24], [60, 98, '30, 120, 200', .2]], sky: [[97, 8, 104, .5, { c: ['#cfdcff', '#4a6fe8', '#1c2f94', '#070d30'], bands: ['#8ba6ff', '#2c48c0', '#b8caff'], tilt: 28, seed: 33 }]] },
        make: { neb: [[86, 16, '255, 90, 40', .28], [8, 50, '160, 40, 90', .26], [60, 98, '90, 60, 200', .22]], sky: [[98, 64, 116, .7, { c: ['#7a4a44', '#3c1f24', '#1c0d14', '#0a0408'], cracks: '#ff7a2e', glow: '#ff5a1e', seed: 36 }], [6, 82, 22, .7, { ...MOON, seed: 60 }]] }
    };
    Object.assign(SPACES, { mine: SPACES.make, drops: SPACES.items, case: SPACES.items, dead: SPACES.settings, minor: SPACES.settings });
    const skyOf = () => { const s = cur().s; return s === 'upgrade' && S.sine ? 'waves' : SPACES[s] ? s : 'doc'; };
    const drawn = {};                                              // the pictures of a page are drawn when it is opened for the first time
    const spaceHtml = (name = skyOf()) => {
        const { neb, sky } = SPACES[name], at = (Object.keys(SPACES).indexOf(name) * 137) % 360, pics = drawn[name] || (drawn[name] = sky.map(p => planetPic(p[4])));
        const clouds = neb.map(([x, y, rgb, a]) => `radial-gradient(ellipse 60% 34% at ${x}% ${y}%, rgba(${rgb}, ${a}), transparent 71%)`).join(', ');
        return `<div class="space" aria-hidden="true"><i class="neb" style="background:${clouds}"></i><i class="far" style='background-image:${SKY[0]};background-position:${at}px ${at * 2}px;${late()}'></i><i class="near" style='background-image:${SKY[1]};background-position:${at * 2}px ${at}px;${late()}'></i>${sky.map(([x, y, w, o, , y2 = y], i) => `<i class="planet" data-w="${w}" style='left:${x}%;--y:${y}%;--y2:${y2}%;--w:${w * 2}px;opacity:${o};background-image:${pics[i]}'></i>`).join('')}<i class="meteor" style="${late(3)}"></i></div>`;
    };
    // Over the space behind the sine: long waves that drift past each other
    const waveTile = (wide, high, lines) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${wide}' height='${high}'>${lines.map(([a, c, w, o, shift]) => `<path d='${Array.from({ length: 61 }, (_, i) => `${i ? 'L' : 'M'}${(wide * i / 60).toFixed(1)} ${(high / 2 - Math.sin(i / 30 * Math.PI + shift) * a).toFixed(1)}`).join('')}' fill='none' stroke='${c}' stroke-width='${w}' opacity='${o}'/>`).join('')}</svg>`).replace(/'/g, '%27')}")`;
    const WAVES = [waveTile(520, 300, [[96, '#4cd07d', 1.5, .5, 0], [82, '#35b8a0', 1.2, .38, .35], [68, '#2f86d8', 1, .3, .7]]), waveTile(760, 300, [[118, '#ff5a64', 1.4, .4, 2], [102, '#c43f8e', 1.1, .32, 2.3], [86, '#7a4be0', 1, .28, 2.6]])];
    const wavesHtml = () => `<div class="sea" aria-hidden="true"><i class="w1" style='background-image:${WAVES[0]};${late()}'></i><i class="w2" style='background-image:${WAVES[1]};${late()}'></i></div>`;
    // The turn of the camera between two pages: the old sky flies out on one side, the new one flies in from the other. What is near moves further than what is far, and the stars leave streaks.
    // Where every page lies in space: to the right, down
    const VIEWPOINT = { home: [0, 0], cow: [1, .35], upgrade: [2, 0], profile: [3, .35], topup: [4, 0] };
    const DEPTH = { neb: .3, far: .4, near: .85, planet: 1.25, sea: .7 };
    const STREAKS = (() => {
        let k = 29; const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
        return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='600' height='420'>${Array.from({ length: 34 }, () => { const w = 50 + r() * 150; return `<rect x='${(r() * (600 - w)).toFixed(0)}' y='${(r() * 418).toFixed(0)}' width='${w.toFixed(0)}' height='${(.7 + r() * 1.1).toFixed(1)}' rx='1' fill='${r() < .7 ? '#dfe9ff' : '#d9b8ff'}' opacity='${(.25 + r() * .6).toFixed(2)}'/>`; }).join('')}</svg>`).replace(/'/g, '%27')}")`;
    })();
    // A copy of the sky as it is now
    function leaveSpace() {
        const sky = $('#screen .space:not(.gone)'); if (!sky) return null;
        const copy = sky.cloneNode(true), sea = $('#up > .sea');
        if (sea && getComputedStyle(sea).display !== 'none') copy.append(sea.cloneNode(true));
        copy.querySelectorAll('.far, .near, .w1, .w2').forEach(el => { el.style.animationDelay = `${(-performance.now() / 1000).toFixed(2)}s`; });
        copy.querySelectorAll('.meteor, .dash').forEach(el => el.remove());
        copy.classList.add('gone');
        return copy;
    }
    function turnSpace(old, dx, dy, what) {
        const sky = $('#screen .space'); if (!sky || !sky.animate || calm) return;
        document.querySelectorAll('.space.gone, .space .dash').forEach(el => el.remove());
        // Measured on the sky itself: on a computer the page is zoomed, and vw would be too long there. A large screen gets a longer way and a little more time
        const W = sky.offsetWidth, H = sky.offsetHeight, wide = W >= 740, far = 40 + W * .06;
        const time = { duration: wide ? 950 : 800, easing: 'cubic-bezier(.55, 0, .12, 1)', fill: 'both' }, deep = (c, el) => c === 'planet' ? .8 + el.dataset.w / 200 : DEPTH[c];     // a large planet is near, a small one far
        const away = (c, el, k) => `${(dx * deep(c, el) * k * W).toFixed(1)}px ${(dy * deep(c, el) * k * H).toFixed(1)}px`;
        const layers = (box, c) => c === 'sea' ? [box === sky ? $('#up.waves > .sea') : box.querySelector('.sea')] : [...box.querySelectorAll('.' + c)];
        const runs = [], big = c => c === 'neb' ? 1.5 : 1;             // the nebula is larger while it moves, so that its edge never shows
        for (const c of Object.keys(DEPTH)) {
            for (const el of layers(sky, c)) if (el) { const o = getComputedStyle(el).opacity; runs.push(el.animate([{ translate: away(c, el, 1), scale: big(c), opacity: 0 }, { opacity: o, offset: .7 }, { translate: '0 0', scale: 1, opacity: o }], time)); }
            if (old) for (const el of layers(old, c)) if (el) runs.push(el.animate([{ translate: '0 0', scale: 1 }, { translate: away(c, el, -1), scale: big(c) }], time));
        }
        if (old) { sky.after(old); runs.push(old.animate([{ opacity: 1 }, { opacity: 1, offset: .25 }, { opacity: 0, offset: .8 }, { opacity: 0 }], time)); }
        const dash = document.createElement('i'), a = Math.atan2(dy * H, dx * W), way = Math.max(300, W * .35), long = Math.hypot(W, H);
        dash.className = 'dash'; dash.style.cssText = `width:${long + way * 2}px;height:${long}px;margin:${-long / 2}px 0 0 ${-long / 2 - way}px`; dash.style.backgroundImage = STREAKS; sky.append(dash);
        runs.push(dash.animate([{ transform: `rotate(${a}rad) translateX(${way}px)`, opacity: 0 }, { opacity: .85, offset: .35 }, { opacity: 0, offset: .75 }, { transform: `rotate(${a}rad) translateX(${-way}px)`, opacity: 0 }], time));
        // The page itself comes along with the camera. Side by side with the buttons, the wheel is nearer and moves further. The main button stands in the column of the buttons then and goes with it
        const parts = what || [...sky.parentNode.children].filter(el => !el.matches('.space, .sea')), button = !what && $('#mb-wrap.at');
        const come = el => far * (wide && el.matches('.wheel, .spd') ? 1.6 : 1);
        (button ? [...parts, button] : parts).forEach((el, i) => el.animate([{ translate: `${(dx * come(el)).toFixed(1)}px ${(dy * come(el)).toFixed(1)}px`, opacity: 0 }, { translate: '0 0' }], { duration: wide ? 620 : 460, delay: 40 + Math.min(i, 7) * 24, easing: 'cubic-bezier(.16, .8, .24, 1)', fill: 'backwards' }));
        const end = () => { dash.remove(); if (old) old.remove(); runs.forEach(r => r.cancel()); };
        runs[runs.length - 1].onfinish = end;
    }
    // The window opens to the whole screen: the camera flies forward, what was near rushes past. Back to the small window: it flies back
    const RAYS = (() => {
        let k = 53; const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
        return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='-500 -500 1000 1000'>${Array.from({ length: 110 }, () => { const a = r() * 2 * Math.PI, from = 90 + r() * 330, to = from + from * (.12 + r() * .3), p = q => `${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`; return `<path d='M${p(from)}L${p(to)}' stroke='${r() < .7 ? '#dfe9ff' : '#d9b8ff'}' stroke-width='${(.5 + from / 420).toFixed(2)}' stroke-linecap='round' opacity='${(.3 + r() * .6).toFixed(2)}'/>`; }).join('')}</svg>`).replace(/'/g, '%27')}")`;
    })();
    let diveAt = -9999;
    function diveSpace(into) {
        const scr = $('#screen'), sky = $('#screen .space:not(.gone)'); if (calm || !scr.animate || performance.now() - diveAt < 1000) return;
        diveAt = performance.now();
        const time = { duration: 1000, easing: 'cubic-bezier(.4, 0, .15, 1)', fill: 'both' };
        if (sky) {
            const old = leaveSpace(), sea = $('#up.waves > .sea'), runs = [], ZOOM = { neb: 1.4, far: 1.7, near: 2.6, planet: 4.5, sea: 2 };
            document.querySelectorAll('.space.gone, .space .dash').forEach(el => el.remove());
            // Forward, the old sky grows out of the picture over the new one. Back, the new one shrinks into its place. Nothing gets smaller than the screen, so no edge shows
            for (const [c, z] of Object.entries(ZOOM)) {
                for (const el of c === 'sea' ? [sea] : sky.querySelectorAll('.' + c)) if (el) { const o = getComputedStyle(el).opacity; runs.push(el.animate([{ scale: into ? c === 'planet' ? .2 : 1 : z, opacity: 0 }, { opacity: o, offset: .75 }, { scale: 1, opacity: o }], time)); }
                if (into) for (const was of old.querySelectorAll('.' + c)) runs.push(was.animate([{ scale: 1 }, { scale: z }], time));
            }
            sky.after(old); runs.push(old.animate([{ opacity: 1 }, { opacity: 1, offset: .2 }, { opacity: 0, offset: .75 }, { opacity: 0 }], time));
            const dash = document.createElement('i'), way = into ? [.35, 1.5] : [1.5, .35];
            dash.className = 'dash'; dash.style.cssText = 'width:142vmax;height:142vmax;margin:-71vmax 0 0 -71vmax'; dash.style.backgroundImage = RAYS; dash.style.backgroundSize = '100% 100%'; sky.append(dash);
            runs.push(dash.animate([{ scale: way[0], opacity: 0 }, { opacity: .95, offset: .3 }, { opacity: 0, offset: .8 }, { scale: way[1], opacity: 0 }], time));
            runs[runs.length - 1].onfinish = () => { dash.remove(); old.remove(); runs.forEach(r => r.cancel()); };
        }
        if (busy) return;                                          // a running game is never hidden
        const parts = [...(sky ? sky.parentNode : scr).children].filter(el => !el.matches('.space, .sea')), button = $('#mb-wrap.at');
        (button ? [...parts, button] : parts).forEach((el, i) => el.animate([{ scale: into ? .8 : 1.18, opacity: 0 }, { scale: 1 }], { duration: 640, delay: 60 + Math.min(i, 7) * 24, easing: 'cubic-bezier(.16, .8, .24, 1)', fill: 'backwards' }));
    }
    const unitGrid = Array.from({ length: 13 }, (_, i) => { const d = (i - 6) * CR / 5; return `M${(CX + d).toFixed(1)} ${CY - CR * 1.2}v${CR * 2.4}M${CX - CR * 1.2} ${(CY + d).toFixed(1)}h${CR * 2.4}`; }).join('');
    const unitSvg = () => `
          <defs>
            <radialGradient id="gDisc"><stop offset="0" stop-color="#3a2a7a" stop-opacity=".75"/><stop offset=".55" stop-color="#17143c" stop-opacity=".7"/><stop offset="1" stop-color="#070817" stop-opacity=".85"/></radialGradient>
            <radialGradient id="gZone" gradientUnits="userSpaceOnUse" cx="${CX}" cy="${CY}" r="${CR}"><stop offset="0" class="z0"/><stop offset="1" class="z1"/></radialGradient>
            <linearGradient id="gTail" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#7a5cff" stop-opacity="0"/><stop offset=".6" stop-color="#4cc3ff" stop-opacity=".6"/><stop offset="1" stop-color="#e8fbff"/></linearGradient>
          </defs>
          <circle class="disc" cx="${CX}" cy="${CY}" r="${CR}"/>
          <path class="grid" d="${unitGrid}"/>
          <path class="sector" id="zone"/>
          <g class="orbit slow"><circle cx="${CX}" cy="${CY}" r="${CR * .72}"/><circle class="moon" cx="${CX + CR * .72}" cy="${CY}" r="2.6"/></g>
          <g class="orbit"><circle cx="${CX}" cy="${CY}" r="${CR * .4}"/><circle class="moon" cx="${CX - CR * .4}" cy="${CY}" r="1.9"/></g>
          <path class="axis" d="M${CX - 158} ${CY}H${CX + 162}M${CX + 156} ${CY - 4}l6 4-6 4M${CX} ${CY + 158}V${CY - 162}M${CX - 4} ${CY - 156}l4-6 4 6"/>
          <circle class="rim" cx="${CX}" cy="${CY}" r="${CR}"/>
          <path class="marks" d="${RADIANS.map(([k]) => `M${xy(k * Math.PI / 12, .965)}L${xy(k * Math.PI / 12, 1.035)}`).join('')}"/>
          ${S.hide.lab ? '' : `${RADIANS.map(([k, label]) => { const [x, y] = at2(k * Math.PI / 12, 1.17), side = k % 12 === 0, up = k % 12 === 6; return `<text x="${(x + (up ? 19 : side && k ? 2 : side ? 6 : 0)).toFixed(1)}" y="${(y + (side ? -5 : 4)).toFixed(1)}">${label}</text>`; }).join('')}<text class="ax" x="${CX + 158}" y="${CY + 16}">x</text><text class="ax" x="${CX - 12}" y="${CY - 153}">y</text>`}
          <circle class="nova" id="nova" r="15"/><path class="tail" id="tail"/><circle class="halo" id="halo" r="18"/><circle class="ball" id="ball" r="11"/><path class="cross" id="cross"/>`;
    const putSpot = () => {
        const x = CX + spot.x * CR, y = CY - spot.y * CR;
        for (const id of ['#ball', '#halo', '#nova']) { $(id).setAttribute('cx', x); $(id).setAttribute('cy', y); }
        $('#cross').setAttribute('d', `M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`);
        $('#tail').setAttribute('d', trail.length > 1 ? 'M' + trail.map(p => `${(CX + p.x * CR).toFixed(1)} ${(CY - p.y * CR).toFixed(1)}`).join('L') : '');
        if (trail.length > 1) { const g = $('#gTail'), o = trail[0]; for (const [k, v] of [['x1', CX + o.x * CR], ['y1', CY - o.y * CR], ['x2', x + .01], ['y2', y]]) g.setAttribute(k, v); }
    };
    function drawUnit(ch) {
        const part = ch ? Math.max(ch, .4) : 0, a = part / 100 * 2 * Math.PI;
        $('#zone').setAttribute('d', !part ? '' : part >= 99.99 ? `M${CX - CR} ${CY}a${CR} ${CR} 0 1 0 ${CR * 2} 0a${CR} ${CR} 0 1 0 ${-CR * 2} 0` : `M${CX} ${CY}L${xy(0, 1)}A${CR} ${CR} 0 ${a > Math.PI ? 1 : 0} 0 ${xy(a, 1)}Z`);
        putSpot();
    }
    // The way of the point: straight lines, and at the edge it bounces off like a billiard ball. It is made backwards from the place where the point has to stop, so it always ends there.
    // at: the point after a part of the way, tail: the last piece of it, hits: how many bounces there have been
    const WALL = .905;                 // the edge for the middle of the point
    function flight(stop, bounces) {
        const way = [stop], hit = (p, a) => { const dx = Math.cos(a), dy = Math.sin(a), b = p.x * dx + p.y * dy, l = -b + Math.sqrt(Math.max(0, b * b + WALL * WALL - p.x * p.x - p.y * p.y)); return { x: p.x + dx * l, y: p.y + dy * l }; };
        const slant = (a, w) => { const d = a + Math.PI - Math.atan2(w.y, w.x) - Math.PI; return Math.atan2(Math.sin(d), Math.cos(d)); };      // the angle to the straight way inwards, with its side
        let a, w, s, n = 0; do { a = rnd() * 2 * Math.PI; w = hit(stop, a); s = slant(a, w); } while ((Math.abs(s) < .35 || Math.abs(s) > .95 || Math.hypot(w.x - stop.x, w.y - stop.y) < .5) && ++n < 200);
        for (let i = 0; i < bounces; i++) {
            way.push(w); s = Math.sign(s || 1) * clamp(Math.abs(s) + (rnd() - .5) * .16, .3, 1);      // a little spin, so that no two flights look the same
            a = Math.atan2(w.y, w.x) + Math.PI - s; w = hit(w, a); s = slant(a, w);
        }
        way.push(spot); way.reverse();
        const sum = [0]; for (let i = 1; i < way.length; i++) sum.push(sum[i - 1] + Math.hypot(way[i].x - way[i - 1].x, way[i].y - way[i - 1].y));
        const all = sum[sum.length - 1], leg = l => { let i = 1; while (i < way.length - 1 && sum[i] < l) i++; return i; };
        const on = l => { const i = leg(l), f = clamp((l - sum[i - 1]) / (sum[i] - sum[i - 1] || 1), 0, 1), p = way[i - 1], q = way[i]; return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f }; };
        return { at: p => p >= 1 ? stop : on(p * all), hits: p => leg(p * all) - 1, tail: (p, len) => { const l = p * all, from = Math.max(0, l - len); return [on(from), ...way.slice(leg(from), leg(l)), on(l)]; } };
    }
    const glide = p => 1 - Math.pow(1 - p, 2.7);   // fast at first, then slower and slower

    // The other look of the upgrade: a sine in a coordinate system. The x axis goes from -50 to 50. A roll of 0 is in the middle and a roll of 100 at either end, so the green part lies around the zero and is exactly as wide as the chance: 30% is -15 to 15.
    // It is only a picture: the roll and the chance are the same as in the circle
    const GX = x => 18 + x * 3.14, GY = x => 211 - Math.sin(x / 100 * 4 * Math.PI) * 60;
    // The small squares behind it: 24 across and 10 down, with the axes and the numbers on their lines
    const CELL = 314 / 24, gridPath = Array.from({ length: 25 }, (_, i) => `M${(18 + i * CELL).toFixed(2)} ${(211 - 5 * CELL).toFixed(2)}v${(10 * CELL).toFixed(2)}`).join('') + Array.from({ length: 11 }, (_, i) => `M18 ${(211 + (i - 5) * CELL).toFixed(2)}h314`).join('');
    const wheelBox = () => S.sine ? '0 0 350 315' : '0 0 350 350';
    const sineHtml = () => `<button class="spd look ${S.sine ? 'on' : ''}" id="look" data-a="sine" aria-pressed="${S.sine}" aria-label="${t('sine')}">${ico('i-sine')}<span>${t('sine')}</span></button>`;
    const unitHtml = () => `<button class="spd look low ${S.sine ? '' : 'on'}" id="look2" data-a="unit" aria-pressed="${!S.sine}" aria-label="${t('circle')}">${ico('i-unit')}<span>${t('circle')}</span></button>`;
    const sinePath = (a, b) => { const n = Math.max(1, Math.ceil(b - a)); return Array.from({ length: n + 1 }, (_, i) => { const x = a + (b - a) * i / n; return `${i ? 'L' : 'M'}${GX(x).toFixed(1)} ${GY(x).toFixed(1)}`; }).join(''); };
    const wheelSvg = () => S.sine ? `
          <path class="grid" d="${gridPath}"/>
          <path class="axis" d="M175 288V132M171 137l4-6 4 6M171 151h8M171 271h8M10 211H342M337 207l6 4-6 4"/>
          <path class="win-l" id="winL"/><path class="lose-l" id="loseL"/><path class="edge" id="edge"/>
          ${S.hide.lab ? '' : `${[0, 25, 50, 75, 100].map(x => `<text x="${GX(x)}" y="303">${x < 50 ? '−' : ''}${Math.abs(x - 50)}</text>`).join('')}<text x="164" y="155">1</text><text x="188" y="275">−1</text>`}
          <path class="tail" id="tail"/><path class="drop" id="drop"/><circle class="halo" id="halo" r="17"/><circle class="ball" id="ball" r="10"/>` : unitSvg();
    // The point with its glow, a line down to the x axis, and behind it a tail over the way it has just come: from is where it was a moment ago
    const putBall = (from = ballAt) => {
        const x = GX(ballAt), y = GY(ballAt), tail = clamp(from, 0, 100);
        for (const id of ['#ball', '#halo']) { $(id).setAttribute('cx', x); $(id).setAttribute('cy', y); }
        $('#drop').setAttribute('d', `M${x} ${y}V284M${x - 6} 292l6-8 6 8z`);
        $('#tail').setAttribute('d', Math.abs(tail - ballAt) > .3 ? sinePath(Math.min(tail, ballAt), Math.max(tail, ballAt)) : '');
    };
    function drawSine(ch) {
        const a = MIDDLE - ch / 2, b = MIDDLE + ch / 2;
        $('#winL').setAttribute('d', ch ? sinePath(a, b) : '');
        $('#loseL').setAttribute('d', ch < 100 ? sinePath(0, a) + sinePath(b, 100) : '');
        $('#edge').setAttribute('d', ch ? `M${GX(a)} 134V288M${GX(b)} 134V288` : ''); putBall();
    }

    // The slider is cubic: small chances get as much room as big ones
    const cents = x => Math.floor(x * 100 + 1e-7) / 100;
    const pcx = n => new Intl.NumberFormat(S.lang, { maximumFractionDigits: 2 }).format(n) + '%';

    // uids: the NFTs in the stake. ch: the chance the user set. lock: an NFT the user picked, then the chance follows from the stake.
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
        const maxStars = lv && !e.mul ? clamp(Math.min(Math.ceil(powerFor(MAX_CHANCE, lv) - gv), lv - gv - 1), 0, S.balance) : S.balance;
        e.stars = clamp(e.stars, 0, maxStars);
        const stake = gv + e.stars, power = stake, u = { g, gs, gv, stake, power, maxStars, chance: 0, target: e.lock, top: 0, low: 0 };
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
        if (u.target) { u.chance = cents(odds(aimOf(u.target))); }
        return u;
    }
    // Every look has its button
    function setLook(sine) {
        if (busy || S.sine === sine || cur().s !== 'upgrade') return;
        const e = cur(), old = calm ? null : leaveSpace(); S.sine = sine; save();
        $('#look').outerHTML = sineHtml(); $('#look2').outerHTML = unitHtml();
        $('#up').classList.remove('waves', 'cosmos'); $('#up').classList.add(upLook()); $('#up > .space').outerHTML = spaceHtml();
        $('.wheel').classList.remove('graph', 'circ'); $('.wheel').classList.add(wheelLook());
        $('#wheelS').setAttribute('viewBox', wheelBox()); $('#wheelS').innerHTML = wheelSvg();
        drawWheel(e.result ? e.result.ch : calc(e).chance); Haptic.tick();
        turnSpace(old, 0, sine ? -.9 : .9, [$('.wheel')]);
    }
    const speedHtml = () => `<button class="spd ${S.fast ? 'on' : ''}" id="spd" data-a="speed" aria-label="${t('speed')}: ${t(S.fast ? 'fast' : 'normal')}">${ico('i-bolt')}<span>${t(S.fast ? 'fast' : 'normal')}</span></button>`;
    // The gear opens a menu where the player sets all six quick buttons
    const plain = n => new Intl.NumberFormat(S.lang, { maximumFractionDigits: 2, useGrouping: false }).format(n);
    const TIMES = D.settings.upgrade.multipliers;
    const fit = el => { if (/^q\d$/.test(el.id)) el.style.width = Math.max(1, el.value.length) + .4 + 'ch'; };
    const field = (id, v, cls = '') => `<input id="${id}" class="qi ${cls}" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" maxlength="6" value="${plain(v)}"`;
    function gearSheet() {
        openSheet(`<h2>${t('quickT')}</h2><p>${t('gearB')}</p>
    <div class="qs">${S.q.map((n, i) => `<label class="qf">${i > 2 ? '<span>x</span>' : ''}${field('q' + i, n)} aria-label="${t('quickT')} ${i + 1}">${i < 3 ? '<span>%</span>' : ''}</label>`).join('')}</div>
    <p class="qn" id="qNote" role="status">${t('quickB')}</p>
    <button class="pill q" style="width:100%;margin-top:14px" data-a="stdQuick">${t('stdQuick')}</button>`, { text: t('saveB'), on: saveQuick, chrome: true });
        document.querySelectorAll('.qi').forEach(fit);
    }
    function saveQuick() {
        const num = el => { const x = parseFloat(el.value.replace(',', '.')); return isFinite(x) ? cents(x) : NaN; };
        const quick = S.q.map((_, i) => $('#q' + i)), bad = quick.filter((el, i) => { const n = num(el), [lo, hi] = i > 2 ? TIMES : [MIN_CHANCE, MAX_CHANCE]; return !(n >= lo && n <= hi); });
        quick.forEach(el => el.closest('label').classList.toggle('bad', bad.includes(el)));
        $('#qNote').classList.toggle('bad', !!bad.length);
        if (bad.length) { Haptic.note('error'); bad[0].focus(); return; }
        if (document.activeElement) document.activeElement.blur();
        S.q = quick.map(num); save();
        Haptic.note('success'); closeSheet(); syncUpgrade(); toast(t('savedB'));
    }
    // Several NFTs in one slot: up to four small pictures
    const pile = gs => `<span class="pile">${gs.slice(0, gs.length > 4 ? 3 : 4).map(g => tile(g.id, '', '', g.lk)).join('')}${gs.length > 4 ? `<em>+${gs.length - 3}</em>` : ''}</span>`;
    function syncUpgrade() {
        const e = cur(), u = calc(e), d = u.target && aimOf(u.target), dl = d && aimLook(d), big = pcx(u.chance);
        drawWheel(u.chance);
        if (S.hide.num) $('#ch').innerHTML = meter(u.chance, 'wide'); else $('#ch').textContent = big;
        $('#ch').classList.toggle('long', big.length > 5);
        $('#chs').textContent = t('chance');
        // Pictures are only redrawn when the NFTs change, so the sliders stay smooth
        const slots = $('#slots'), key = [e.uids.join('.'), u.target, dl, e.stars > 0, S.lang].join();
        if (slots.dataset.key !== key) {
            slots.dataset.key = key;
            slots.innerHTML = `
    <button class="slot" data-a="pick">${u.gs.length > 1 ? pile(u.gs) : u.g ? tile(u.g.id, '', '', u.g.lk) : `<span class="nog">${e.stars ? STAR : ico('i-plus')}</span>`}
      <div><small>${t('give')}</small><b>${u.gs.length > 1 ? t('nNft', { n: u.gs.length }) : u.g ? name(GIFTS[u.g.id]) : e.stars ? t('onlyStars') : t('pick')}</b>${u.gs.length > 1 ? `<small class="lk two-l">${u.gs.map(g => GIFTS[g.id].en).join(', ')}</small>` : u.g ? lookHtml(u.g.lk) : ''}<span id="stakeV"></span></div></button>
    <button class="slot" data-a="target">${d ? tile(d.id, '', '', dl) : `<span class="nog">${ico('i-plus')}</span>`}
      <div><small>${t('get')}</small><b>${d ? name(GIFTS[d.id]) : t('pick')}</b>${d ? lookHtml(dl) : ''}<span id="prizeV"></span></div></button>`;
        }
        $('#stakeV').innerHTML = u.stake ? `<small class="lk">${t(e.stars && u.g || u.gs.length > 1 ? 'total' : 'price')}: <b>${sum(u.stake)}</b></small>` : '';
        $('#prizeV').innerHTML = !d ? '' : `<small class="lk">${t('price')}: <b>${sum(d.v)}</b></small>`;
        const NEAR = 5;      // a button works when some NFT comes this close to its chance, in points of a percent
        const chip = (a, v, label, on, ok) => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-a="${a}" data-v="${v}" ${ok ? '' : 'disabled'}>${label}</button>`;
        $('#chips').innerHTML = S.q.slice(0, 3).map(p => chip('mult', p, S.hide.num ? meter(p) : pcx(p), !e.lock && !e.mul && e.ch === p && !!u.target, u.stake && u.top && p <= u.top + NEAR && p >= u.low - NEAR)).join('')
            + S.q.slice(3).map((m, i) => chip('times', m, S.hide.num ? `<span class="stars">${STAR.repeat(i + 1)}</span>` : 'x' + plain(m), e.mul === m, u.stake && u.top && m * u.stake < AIMS[AIMS.length - 1].v * 1.4)).join('');
        const r = $('#stars');
        r.max = u.maxStars || 1; r.value = e.stars; r.disabled = !u.maxStars;
        r.style.setProperty('--f', (u.maxStars ? e.stars / u.maxStars * 100 : 0) + '%');
        const n = $('#starsN'), typing = document.activeElement === n, want = typing ? +n.value : 0;
        n.disabled = !u.maxStars; $('#starsV').classList.toggle('off', !u.maxStars);
        if (!typing) n.value = S.hide.num ? DOTS : nf(e.stars);
        fitStars();
        $('#note').textContent = want > u.maxStars ? t(u.maxStars < S.balance ? 'starsCap' : S.hide.bal ? 'starsAll' : 'starsBal', { n: nf(u.maxStars) }) : u.stake && !u.target ? t('topGift') : u.stake && u.chance < MIN_CHANCE ? t('lowB') : !u.maxStars ? (S.balance ? t('capped') : t('noStars')) : '';
    }
    const fitStars = () => { const n = $('#starsN'); if (n) n.style.width = Math.max(1, n.value.length) + .3 + 'ch'; };
    const drawWheel = ch => S.sine ? drawSine(ch) : drawUnit(ch);

    async function spinUpgrade() {
        const e = cur(), u = calc(e), wheel = $('.wheel');
        if (busy || !u.stake || !u.target || (e.lock && u.chance < MIN_CHANCE)) return;
        if (document.activeElement) document.activeElement.blur();
        startSpin(); setBusy(true); e.failed = false; showErr('');
        $('#screen').scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
        $('#up').classList.add('locked');
        skipButton(true);
        const stars = e.stars, aim = aimOf(u.target), to = aim.id, deal = aimLook(aim); let told = null;
        try { if (LIVE) told = await server('upgrade', { uids: e.uids, stars, ch: e.ch, mul: e.mul, lock: e.lock, target: u.target, chance: u.chance }); else await request(S.fast ? 200 : 250); } catch (err) {
            $('#up').classList.remove('locked'); setBusy(false); if (LIVE && err instanceof Refusal && err.message !== 'x') return refused(err);
            e.failed = true;
            Haptic.note('error'); showErr(t('errUp')); syncMain(); return;
        }
        // The roll is the place of the point: from 0 to 100, and a win is below the chance
        const proof = told ? null : S.next === 'rnd' ? draw()[0] : 0;
        let roll = told ? told.roll : proof ? proof.x * 100 : 0;
        if (!told && (S.next === 'win' || S.next === 'top')) roll = u.chance * (.1 + rnd() * .8);
        if (!told && S.next === 'lose') roll = u.chance + (100 - u.chance) * (.1 + rnd() * .8);
        const won = told ? told.won : roll < u.chance; let got = null;
        if (told) { got = won ? giftBy(told.uid) : null; if (got) preload(to, got.lk); } else {
            S.gifts = S.gifts.filter(g => !e.uids.includes(g.uid));
            S.balance -= stars;
            got = won ? newGift(to, deal, aim.k) : null;
            S.stats.ups++;
            if (got) { S.stats.wins++; best(to, aim.v); preload(to, got.lk); }
            log('up', { won, from: u.g ? u.g.id : null, q: u.gs.length, id: won ? to : u.g ? u.g.id : null, to, lk: won ? got.lk : u.g ? u.g.lk : null, n: -stars, ch: u.chance, f: proof });
        }
        save(); syncBalance();

        const shown = Math.min(100, won ? roll : Math.max(roll, u.chance + .6, 1)), side = rnd() < .5 ? 1 : -1;
        // In the circle a roll close to a border of the sector stops a little beside the line, so that everyone sees on which side it is
        const gap = Math.min(2.4, (won ? u.chance : 100 - u.chance) / 2), turn = won ? clamp(roll, gap, u.chance - gap) : clamp(roll, u.chance + gap, 100 - gap), angle = turn / 100 * 2 * Math.PI;
        const nearLine = Math.min(turn, Math.abs(turn - u.chance), 100 - turn) < 6, out = nearLine ? .76 + rnd() * .12 : .4 + rnd() * .46, fly = flight({ x: Math.cos(angle) * out, y: Math.sin(angle) * out }, S.fast ? 5 : 13);
        let hits = 0;
        // The ball on the sine runs from edge to edge and back, and stops at the same roll, left or right of the zero
        const from = ballAt, stop = MIDDLE + side * shown / 2, to100 = 200 * (S.fast ? 2 : 4) + (rnd() < .5 ? 1 : -1) * stop, fold = x => { const m = (x % 200 + 200) % 200; return m > 100 ? 200 - m : m; };
        // At most six or seven ticks a second, evenly spaced, then slower together with the point
        let last = from, lastT = 0;
        await animate(Math.max(700, total() - spent()), p => {
            if (S.sine) {
                const x = from + (to100 - from) * p, now = performance.now(); ballAt = fold(x);
                const back = Math.min(14, 14 * 4 * (1 - p)), up = (x % 200 + 200) % 200 < 100; putBall(up ? ballAt - back : ballAt + back);
                if (x - last >= 12 && now - lastT >= 150) { last = x; lastT = now; Haptic.tick(); Sound.tap(); }
                return;
            }
            spot = fly.at(p); trail = fly.tail(p, .75 * Math.pow(1 - p, .62)); putSpot();
            const n = fly.hits(p), now = performance.now();
            if (n > hits) { hits = n; if (now - lastT >= 90) { lastT = now; Haptic.tick(); Sound.tap(); } }
        }, S.sine ? spinEase() : glide);
        ballAt = stop; spot = fly.at(1); trail = []; if (!S.sine) putSpot();
        Haptic.note(won ? 'success' : 'error'); Sound[won ? 'upWin' : 'upLose']();
        setBusy(false);
        $('#up').classList.remove('locked');
        // The answer appears inside the wheel; the next setup waits for the button or any control
        wheel.classList.add(won ? 'win' : 'lost');
        $('#ch').className = 'dsp say'; $('#ch').textContent = t(won ? 'winT' : 'loseT'); $('#ch').setAttribute('role', 'status'); $('#chs').textContent = t('demoRes');
        $('#slots').className = 'slots ' + (won ? 'won' : 'lost');
        if (won) $('#slots .slot + .slot small').textContent = t('gotIt');
        e.result = { uid: got ? got.uid : null, ch: u.chance, won };
        if (won) { story = { id: to, lk: got.lk, v: aim.v, line: t('stUp', { p: pcx(u.chance) }) }; $('#upS').innerHTML = `<button class="share" data-a="story">${t('toStory')}</button>`; }
        syncBalance(); syncMain();
    }
    function nextTry() {
        const e = cur(), res = e.result; if (!res) return;
        spot = { x: 0, y: 0 }; trail = []; ballAt = MIDDLE; $('#upS').innerHTML = '';
        Object.assign(e, upEntry(res.uid), { failed: false, ch: e.lock || e.mul ? res.ch : e.ch, result: null });      // the chance the player wanted stays, not the real one of the last prize
        $('.wheel').classList.remove('win', 'lost'); $('#slots').className = 'slots'; $('#ch').className = 'dsp'; $('#ch').removeAttribute('role');
        syncUpgrade(); syncMain();
    }

    let picked = [];
    const inGame = () => cur().s === 'cow' || cur().s === 'home';      // the sheet serves the upgrade, the rocket and the cow
    const pickMain = () => {
        const v = picked.reduce((n, id) => n + priceOf(giftBy(id)), 0);
        if (inGame() && v > MAX_GIFTS) return { text: t('rkGiftMax', { n: nf(MAX_GIFTS) }), off: true };
        return { text: !picked.length ? t('pickNone') : S.hide.num ? t('pickQ', { n: picked.length }) : t('pickDone', { n: picked.length, v: nf(v) }), off: !picked.length, on: () => setStake(picked) };
    };
    function setStake(uids) {
        if (inGame()) {
            const cow = cur().s === 'cow'; fly.uids = uids.slice(); if (cow) moo.res = null; else fly.res = null;
            showErr(''); dropSheet(); $('#rkBox').classList.remove('win', 'lost'); cow ? syncCow() : syncRocket(); syncMain(); syncBack(); return;
        }
        const e = cur(), keep = e.ch;
        Object.assign(e, uids.length ? upEntry(uids) : { uids: [], stars: Math.min(250, S.balance), lock: null, mul: 0 }, { ch: keep, failed: false });
        showErr(''); dropSheet(); syncUpgrade(); syncMain(); syncBack();
    }
    function pickSheet() {
        const game = inGame(), list = S.gifts.slice().sort((a, b) => priceOf(b) - priceOf(a));
        picked = (game ? fly : cur()).uids.filter(giftBy);
        openSheet(`<h2>${t(game ? 'rkPickT' : 'pickT')}</h2><p>${t(list.length ? game ? 'rkMany' : 'pickMany' : game ? 'rkNone' : 'pickEmpty', { n: MAX_STAKE })}</p>
    <div class="grid3">${list.map(g => { const on = picked.includes(g.uid); return `<button class="opt tick ${on ? 'on' : ''}" aria-pressed="${on}" data-a="pickOne" data-v="${g.uid}">${tile(g.id, '', '', g.lk, true)}<b>${name(GIFTS[g.id])}</b><small class="lk">${esc(g.lk[0])}</small><small>${sum(priceOf(g))}</small></button>`; }).join('')}</div>
    ${S.balance ? `<button class="pill q" style="width:100%;margin-top:18px" data-a="pickStars">${t('onlyStars')}</button>` : ''}`,
            list.length ? pickMain() : { text: t('toShop'), on: () => go({ s: 'shop' }) });
    }
    function targetSheet() {
        openSheet(`<h2>${t('targetT')}</h2><input class="find" id="pickFind" type="search" placeholder="${t('find')}" aria-label="${t('find')}" autocomplete="off"><div class="grid3" id="targets">${targetsHtml('')}</div>`, null);
        const on = $('#targets .on'), box = $('#sheet'); if (on) box.scrollTop = on.offsetTop - box.clientHeight / 2 + on.offsetHeight / 2;
    }
    function targetsHtml(q) {
        const e = cur(), u = calc(e), all = targetsFor(u.stake), list = all.filter(a => match(a.id, q) || a.m && a.m.toLowerCase().includes(q.trim().toLowerCase()));
        return list.length ? list.map(a => { const lk = aimLook(a); return `<button class="opt ${a.key === u.target ? 'on' : ''}" data-a="setTarget" data-v="${a.key}">${tile(a.id, '', '', lk, true)}<b>${name(GIFTS[a.id])}</b><small class="lk">${esc(lk[0])}${anyBack(lk) ? '' : `, ${BACKDROPS[lk[1]][0]}`}</small><small>${sum(a.v)}${u.stake && !S.hide.num ? `<span>${pcx(cents(chanceOf(u.power, a.v)))}</span>` : ''}</small></button>`; }).join('') : `<p class="none" style="grid-column:1/-1">${all.length ? t('noFind') : t('topGift')}</p>`;
    }

    /* =====================================================================
       The rocket. It flies along the parabola y = 1 + x² / 16: x is the time in seconds, y the multiplier
       ===================================================================== */
    // bet, auto: what the player has set. on: it flies. id: S.rk.at of this flight. t0: its start on this device's clock. res: how the last one ended, from the history
    // uids: the NFTs in the stake, then the Stars in bet are not used
    const fly = { uids: [], bet: Math.max(ROCKET.bets[0], ROCKET.quickBets[1]), auto: 0, on: false, id: 0, t0: 0, res: null, landing: false, said: 0, beat: 0 };
    const times2 = y => 'x' + y.toFixed(2);
    const maxBet = () => Math.min(ROCKET.bets[1], S.balance);
    const stakeNow = () => { fly.uids = fly.uids.filter(giftBy); const gs = fly.uids.map(giftBy); return { uids: fly.uids, gs, bet: gs.length ? gs.reduce((n, g) => n + worthOf(g), 0) : fly.bet }; };
    const stakeOk = s => s.gs.length ? s.bet >= ROCKET.bets[0] && s.bet <= MAX_GIFTS : s.bet >= ROCKET.bets[0] && s.bet <= maxBet();
    const giftOf = gs => gs.length ? { q: gs.length, id: gs[0].id, lk: gs[0].lk } : undefined;
    const cashOf = r => r.n + (r.nq ? 0 : r.b);      // the Stars a game has paid
    // In the browser demo the page takes the stake itself, and it writes the same lines as tools/rules.js
    const payDemo = s => { const gift = giftOf(s.gs); if (gift) S.gifts = S.gifts.filter(g => !s.uids.includes(g.uid)); else S.balance -= s.bet; return gift ? { gift } : {}; };
    const stakedIn = f => f.gift ? { nq: f.gift.q, from: f.gift.id, flk: f.gift.lk } : {}, paidIn = f => f.gift ? 0 : f.bet;
    // The button that starts: with too little Stars it offers the NFTs or a deposit
    const startMain = (again, first, on) => {
        const s = stakeNow(); if (!s.gs.length && S.balance < ROCKET.bets[0]) return S.gifts.length ? { text: t('rkGift'), on: () => pickSheet() } : { text: t('topup'), on: () => openTab('topup') };
        return { text: s.gs.length ? t('rkGoN', { n: nf(s.bet) }) : t(again ? 'rkAgain' : first, { n: nf(s.bet) }), off: !stakeOk(s), on, shine: true };
    };
    const RX = 40, RY = 284, RW = 292, RH = 172;      // the origin and the size of the graph
    const nice = x => { const p = Math.pow(10, Math.floor(Math.log10(x))), n = x / p; return (n < 1.5 ? 1 : n < 3.5 ? 2 : n < 7.5 ? 5 : 10) * p; };
    // What stands next to the graph, the same for the rocket and the cow: the last results, two cards, six buttons and the stake
    const stakeSide = () => `<div class="side"><div id="err"></div>
      <div class="last" id="rkLast" aria-label="${t('rkLast')}"></div>
      <div class="slots two-s"><button class="slot mine-s" data-a="rkPick"><div><small>${t('rkBet')}</small><b id="rkB"></b><span id="rkBal"></span></div><span id="rkOwn"></span></button><div class="slot"><div><small id="rkGt"></small><b id="rkG"></b><span id="rkGn"></span></div></div></div>
      <div class="picks"><div class="chips" id="rkChips"></div></div>
      <div class="add">
        <div class="ln"><label for="rkBet">${t('rkBet')}</label><label class="sv" id="rkBetV">${STAR}<input id="rkBetN" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off" maxlength="6" aria-label="${t('rkBet')}"></label></div>
        <input type="range" id="rkBet" step="1" aria-label="${t('rkBet')}">
        <p id="rkNote"></p>
      </div>
      </div>`;
    const rocketView = () => `
    <div id="up" class="cosmos fly">
      ${spaceHtml()}
      <div class="wheel graph rock" id="rkBox">
        <svg viewBox="0 0 350 315" aria-hidden="true">
          <defs>
            <linearGradient id="gFly" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="f0"/><stop offset="1" class="f1"/></linearGradient>
          </defs>
          <g id="rkT"></g>
          <path class="axis" d="M${RX} ${RY + 6}V${RY - RH - 26}M${RX - 4} ${RY - RH - 20}l4-6 4 6M${RX - 6} ${RY}H${RX + RW + 8}M${RX + RW + 2} ${RY - 4}l6 4-6 4"/>
          <path class="under" id="rkA"/><path class="way" id="rkC"/>
          ${S.hide.lab ? '' : `<text class="ax" x="${RX + RW + 4}" y="${RY + 17}">x</text><text class="ax" x="${RX - 12}" y="${RY - RH - 20}">y</text><text class="law" x="${RX + 12}" y="${RY - RH + 12}">y = 1 + x²/${ROCKET.curve}</text>`}
          <circle class="nova" id="rkN2" r="13"/>
          <circle class="dot" id="rkR" r="6"/>
        </svg>
        <span class="gain" id="rkP" hidden></span>
        <span class="mid"><span class="dsp" id="rkX" aria-live="off"></span><small id="rkS"></small></span>
      </div>
      ${stakeSide()}
    </div>`;
    // sec: seconds since the start. The curve is one quadratic Bézier line, and that is exactly a parabola
    function drawRocket(sec) {
        const box = $('#rkC'); if (!box) return;
        const h = sec * sec / ROCKET.curve, X = Math.max(4.8, sec * 1.16), Y = Math.max(1.25, h * 1.22), px = x => RX + x / X * RW, py = y => RY - y / Y * RH, x = px(sec), y = py(h);
        const d = `M${RX} ${RY}Q${px(sec / 2).toFixed(2)} ${RY} ${x.toFixed(2)} ${y.toFixed(2)}`;
        box.setAttribute('d', d); $('#rkA').setAttribute('d', `${d}V${RY}Z`);
        for (const id of ['#rkR', '#rkN2']) { $(id).setAttribute('cx', x.toFixed(2)); $(id).setAttribute('cy', y.toFixed(2)); }
        const sx = nice(X / 4), sy = nice(Y / 3.5), up = [], over = [];
        for (let v = sx; v < X * .97; v += sx) over.push(v); for (let v = sy; v < Y * 1.02; v += sy) up.push(v);
        const label = v => +v.toFixed(2);
        $('#rkT').innerHTML = `<path class="grid" d="${over.map(v => `M${px(v).toFixed(1)} ${RY}V${RY - RH - 8}`).join('')}${up.map(v => `M${RX} ${py(v).toFixed(1)}H${RX + RW}`).join('')}"/>` + (S.hide.lab ? '' : over.map(v => `<text x="${px(v).toFixed(1)}" y="${RY + 17}">${label(v)}</text>`).join('') + up.map(v => `<text class="r" x="${RX - 7}" y="${(py(v) + 4).toFixed(1)}">${label(1 + v)}</text>`).join('') + `<text class="r" x="${RX - 7}" y="${RY + 4}">1</text>`);
    }
    // The NFT the player gets now, and the Stars on top. The picture changes only together with the NFT
    function drawGain(p, more) {
        const el = $('#rkP'); if (!el) return; el.hidden = !p; if (!p) { el.dataset.key = ''; return; }
        const key = p.id + p.lk[0] + p.v;
        if (el.dataset.key !== key) { el.dataset.key = key; el.innerHTML = `${tile(p.id, '', '', p.lk)}<span class="more" id="rkM"></span>`; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
        $('#rkM').innerHTML = `+${nf(more)} ${STAR}`;
    }
    const nftLine = (p, more) => `<small class="lk">${GIFTS[p.id].en}, <b>+${nf(more)} ${STAR}</b></small>`;
    function setBet(n, typed, field) {
        const cow = cur().s === 'cow'; if (fly.on || busy || cow && S.cow) return;
        fly.uids = []; fly.bet = clamp(Math.round(n) || 0, 0, ROCKET.bets[1]); if (cow) moo.res = null; else fly.res = null; $('#rkBox').classList.remove('win', 'lost'); if (!typed) Haptic.tick(); cow ? syncCow(field) : syncRocket(field); syncMain();
    }
    const chipOf = (a, v, label, on, ok = true) => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-a="${a}" data-v="${v}" ${ok ? '' : 'disabled'}>${label}</button>`;
    const lastOf = y => `<i class="${y < 2 ? 'lo' : y < 10 ? 'mi' : 'hi'}">${times2(y)}</i>`;
    // gift: the NFTs in the stake, how many and the first one
    function syncStake(typing, bet, more, gift) {
        const top = Math.max(ROCKET.bets[0], maxBet());
        $('#rkB').innerHTML = gift ? gift.q > 1 ? t('nNft', { n: gift.q }) : esc(gift.lk[0]) : val(bet); $('#rkBal').innerHTML = `<small class="lk">${gift ? `${t('price')}: <b>${nf(bet)} ${STAR}</b>` : `${t('balance')}: <b>${own(nf(S.balance))}</b>`}</small>`;
        const mark = gift ? gift.id + gift.lk[0] + gift.q : '+', at = $('#rkOwn'); if (at.dataset.key !== mark) { at.dataset.key = mark; at.innerHTML = gift ? tile(gift.id, '', '', gift.lk) + (gift.q > 1 ? `<em>+${gift.q - 1}</em>` : '') : `<i>+ NFT</i>`; }
        $('#rkChips').innerHTML = ROCKET.quickBets.map(n => chipOf('rkBet', n, nf(n), !gift && fly.bet === n, n <= maxBet())).join('') + more;
        const el = $('#rkBet'), n = $('#rkBetN'), can = maxBet() >= ROCKET.bets[0];
        el.min = ROCKET.bets[0]; el.max = top; el.value = fly.bet; el.disabled = !can; el.style.setProperty('--f', (top > ROCKET.bets[0] ? clamp((fly.bet - ROCKET.bets[0]) / (top - ROCKET.bets[0]) * 100, 0, 100) : 0) + '%');
        n.disabled = !can; $('#rkBetV').classList.toggle('off', !can || !!gift); if (!typing) { n.value = fly.bet; n.style.width = String(fly.bet).length + .3 + 'ch'; }
        $('#rkNote').textContent = gift ? t('rkGiftN') : can ? t('rkLimits', { a: nf(ROCKET.bets[0]), b: nf(ROCKET.bets[1]) }) : t('rkPoor', { a: nf(ROCKET.bets[0]) });
    }
    function syncRocket(typing) {
        if (!$('#rkBox')) return;
        const top = Math.max(ROCKET.bets[0], maxBet()), f = S.rk, r = fly.res, now = stakeNow();
        if (!fly.on && !typing) fly.bet = clamp(fly.bet, ROCKET.bets[0], top);
        const goal = goalOf({ auto: fly.auto, bet: now.gs.length ? now.bet : Math.max(1, fly.bet) });
        syncStake(typing, f ? f.bet : r ? r.b : now.gs.length ? now.bet : fly.bet, ROCKET.autos.map(y => chipOf('rkAuto', y, `<small>${t('rkAuto')}</small>x${plain(y)}`, fly.auto === y)).join(''), f ? f.gift : r ? r.nq && { q: r.nq, id: r.from, lk: r.flk } : giftOf(now.gs));
        $('#rkLast').innerHTML = S.hist.filter(h => h.k === 'rk').slice(0, 12).map(h => lastOf(h.gone)).join('');
        if (fly.on) return;
        // Between two flights: how the last one ended, or what this stake can bring
        $('#rkGt').textContent = r ? t(r.won ? 'rkGot' : 'rkGoneT') : t('rkAuto');
        const got = r && r.won && r.id ? { id: r.id, lk: r.lk, v: r.v } : null; drawGain(got, got && cashOf(r));
        $('#rkG').innerHTML = got ? esc(got.lk[0]) : r ? r.won ? val(cashOf(r)) : times2(r.gone) : fly.auto ? 'x' + plain(fly.auto) : t('rkSelf');
        $('#rkGn').innerHTML = got ? nftLine(got, cashOf(r)) : `<small class="lk">${r ? r.won ? t('rkFar', { y: times2(r.gone) }) : t('rkLoss', { n: nf(r.b) }) : `${t('rkBrings')}: <b>${fly.auto ? nf(paysOut(now.gs.length ? now.bet : fly.bet, goal)) : t('to', { n: 'x' + plain(goal) })}</b>`}</small>`;
        $('#rkX').textContent = r ? times2(r.won ? r.y : r.gone) : 'x1.00'; $('#rkS').textContent = r ? t(r.won ? 'rkWin' : 'rkOver') : t('rkIdle');
        drawRocket(r ? timeOf(r.won ? r.y : r.gone) / 1000 : 0);
    }
    function rocketMain() {
        if (fly.on || busy) return Main.cfg;
        return startMain(fly.res, 'rkGo', launch);
    }
    // The page opens, also in the middle of a flight
    function rocketReady() { syncRocket(); if (S.rk && !fly.on) rise(); }
    async function launch() {
        if (busy || S.rk) return;
        if (document.activeElement) document.activeElement.blur();
        const st = stakeNow(), { bet, uids } = st, auto = fly.auto; if (!stakeOk(st)) return;
        fly.res = null; showErr(''); setBusy(true); $('#rkBox').classList.remove('win', 'lost'); $('#up').classList.add('locked');
        $('#screen').scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); syncRocket(); Main.set({ text: Main.cfg.text, busy: true });
        try { if (LIVE) await server('rocket', { bet, auto, uids }); else await request(200); } catch (e) { $('#up').classList.remove('locked'); setBusy(false); if (LIVE && !(e instanceof Refusal && e.message === 'flying')) { syncRocket(); return refused(e); } if (!LIVE) { Haptic.note('error'); showErr(t('rkErr')); syncMain(); return; } }
        if (!LIVE) {
            const proof = draw()[0], gone = S.next === 'rnd' ? goneAt(proof.x) : S.next === 'lose' ? 1 + Math.floor(rnd() * 40) / 100 : S.next === 'top' ? 60 : 6 + Math.floor(rnd() * 400) / 100;
            S.rk = { ...payDemo(st), bet, auto, prizes: prizesOf(bet, auto), at: Date.now(), gone, f: S.next === 'rnd' ? proof : 0 }; save();
        }
        if (!S.rk) { $('#up').classList.remove('locked'); setBusy(false); syncRocket(); syncMain(); return; }
        syncBalance(); rise();
    }
    function rise() {
        const f = S.rk; Object.assign(fly, { on: true, id: f.at, res: null, landing: false, said: 0, beat: 2, t0: performance.now() - Math.max(0, Date.now() + (LIVE ? SKEW : 0) - f.at) });
        setBusy(true); $('#up').classList.add('locked'); $('#rkBox').classList.remove('win', 'lost'); $('#rkBox').classList.add('go');
        syncRocket(); $('#rkS').textContent = t('rkFlies'); $('#rkGt').textContent = t('rkNow'); Haptic.tap('medium'); Sound.soft();
        if (LIVE) watchFlight(f.at); requestAnimationFrame(frame);
    }
    // The server answers when the flight is over. The answer may get lost, so it is asked again
    async function watchFlight(id) {
        while (fly.on && fly.id === id) { try { await server('flight', {}, 60000); } catch (e) { await wait(900); } settle(); }
    }
    function frame() {
        if (!fly.on) return;
        const f = S.rk, ms = performance.now() - fly.t0; if (!f) return settle();
        if (!LIVE) { const r = flightNow(f, f.at + ms, false); if (r) return demoEnd(r); }
        const y = Math.min(digits(heightAt(ms)), goalOf(f)), sec = Math.min(ms, timeOf(goalOf(f))) / 1000, all = paysOut(f.bet, y), p = prizeAt(f, y), more = p ? all - p.v : all;
        if ($('#rkX')) {
            drawRocket(sec); $('#rkX').textContent = times2(y); drawGain(p, more); $('#rkG').innerHTML = p ? esc(p.lk[0]) : val(all); $('#rkGn').innerHTML = p ? nftLine(p, more) : `<small class="lk">${f.auto ? `${t('rkAuto')}: <b>x${plain(f.auto)}</b>` : t('rkSelf')}</small>`;
        }
        if (y >= fly.beat) { fly.beat = Math.floor(y) + 1; Haptic.tick(); Sound.tap(); }
        if (!fly.landing && performance.now() - fly.said > (inTG ? 220 : 90)) { fly.said = performance.now(); Main.set({ text: t(p ? 'rkTakeN' : 'rkTake', { n: nf(more) }), off: y < 1.01, on: takeIt }); }
        requestAnimationFrame(frame);
    }
    async function takeIt() {
        if (!fly.on || fly.landing) return; const id = fly.id;
        if (!LIVE) { const r = flightNow(S.rk, S.rk.at + performance.now() - fly.t0, true); return demoEnd(r); }
        fly.landing = true; Main.set({ text: Main.cfg.text, busy: true });
        try { await server('land', {}, 20000); } catch (e) { if (fly.id === id && e instanceof Refusal && e.message === 'early') fly.landing = false; }      // gone already or no answer: watchFlight() brings the end
        settle(); if (fly.on && fly.id === id) fly.landing = false;
    }
    function demoEnd(r) {
        const f = S.rk, all = r.won ? paysOut(f.bet, r.y) : 0, p = r.won && prizeAt(f, r.y), n = p ? all - p.v : all; S.rk = null; S.balance += n; if (p) { newGift(p.id, p.lk, p.k); best(p.id, p.v); } S.stats.rides = (S.stats.rides || 0) + 1;
        log('rk', { won: r.won, y: r.y, gone: f.gone, b: f.bet, n: n - paidIn(f), r: f.at, f: f.f, ...stakedIn(f), ...(p ? { id: p.id, lk: p.lk, v: p.v } : {}) }); save(); settle();
    }
    // The end of the flight as the history has it
    function settle() {
        const h = fly.on && S.hist.find(x => x.k === 'rk' && x.r === fly.id); if (!h) return;
        fly.on = false; fly.res = h; setBusy(false); syncBalance();
        Haptic.note(h.won ? 'success' : 'error'); Sound[h.won ? 'upWin' : 'upLose']();
        if ($('#rkBox')) { $('#up').classList.remove('locked'); $('#rkBox').classList.remove('go'); $('#rkBox').classList.add(h.won ? 'win' : 'lost'); syncRocket(); }
        syncMain();
    }

    /* =====================================================================
       The cow. It walks along a geometric progression: n is the number of the step, qⁿ the multiplier
       ===================================================================== */
    // q: the ratio the player has set. id: S.cow.at of this walk. at: where the cow stands on the picture, 2.5 is between the second and the third step. res: how the last walk ended
    const moo = { q: COW.ratios[1], id: 0, at: 0, res: null };
    const cowView = () => `
    <div id="up" class="cosmos fly">
      ${spaceHtml()}
      <div class="wheel graph rock cow" id="rkBox">
        <div class="nline" aria-hidden="true"><i class="ray"></i><div class="track" id="cwLine"></div>
          <svg class="moo" id="cwC" viewBox="-20 -20 40 40"><circle class="glow" r="15"/><path d="M-7-7L7 7M7-7L-7 7"/></svg></div>
        ${S.hide.lab ? '' : '<span class="law" id="cwL"></span>'}
        <span class="mid"><span class="dsp" id="rkX"></span><small id="rkS"></small></span>
      </div>
      ${stakeSide()}
    </div>`;
    // The number line, as in the method of intervals: every step is a hollow point with what it pays inside, X flies along the arcs between them. + is behind it, − is the arc that fell apart
    const GAP = 47, REST = 10.5;      // from one point to the next in % of the picture, and how high X stands over the line on a point
    // An arc in its own coordinates: 470 wide, 205 high. HOLE is where it breaks when the player loses, as a part of the way from one point to the next
    const HOLE = .6, WIDE = .12, onArc = p => [470 * p, 205 - 200 * Math.sqrt(Math.max(0, 1 - (2 * p - 1) ** 2))];
    const arcPath = (a, b) => Array.from({ length: 33 }, (_, i) => onArc(a + (b - a) * i / 32).map(v => v.toFixed(1)).join(' ')).reduce((d, v, i) => d + (i ? 'L' : 'M') + v, '');
    const BITS = 9;      // the pieces the hole falls apart into
    const arcHtml = left => `<span class="arc" style="left:${left}%"><svg viewBox="0 0 470 205"><path d="${arcPath(0, 1)}"/></svg><b></b></span>`;
    const brokenArc = () => `<path d="${arcPath(0, HOLE - WIDE)}"/><path d="${arcPath(HOLE + WIDE, 1)}"/>` + Array.from({ length: BITS }, (_, i) => { const w = 2 * WIDE / BITS, a = HOLE - WIDE + i * w; return `<g class="bit"><path d="${arcPath(a + w * .1, a + w * .9)}"/></g>`; }).join('');
    function drawLine() {
        const c = S.cow, r = moo.res; if (c) moo.line = { bet: c.bet, q: c.q, prizes: c.prizes }; else if (!r && !busy || !moo.line) { const b = Math.max(1, stakeNow().bet); moo.line = { bet: b, q: moo.q, prizes: stepPrizes(b, moo.q) }; }
        const l = moo.line, all = !!(c || r || busy), key = [l.bet, l.q, all, l.prizes.map(p => p && p.id + p.lk[0] + p.v)].join(), el = $('#cwLine'); if (el.dataset.key === key) return;
        el.dataset.key = key;
        el.innerHTML = '<span class="pt zero" style="left:0"></span>' + l.prizes.slice(1, all ? undefined : 4).map((p, i) => { const n = i + 1, has = paysOut(l.bet, term(l.q, n)); return `${arcHtml(i * GAP)}<span class="pt" style="left:${n * GAP}%">${p ? tile(p.id, '', '', p.lk) : `<em>${nf(has)}</em>`}<small><b>${times2(term(l.q, n))}</b>${p ? `+${nf(has - p.v)} ${STAR}` : 'Stars'}</small></span>`; }).join('');
    }
    // at: the place of X, 2.5 is the top of the arc between the second and the third point. fall: 0 to 1 when the arc has broken and X goes down through the hole
    function drawCow(at, fall = 0) {
        const el = $('#cwC'); if (!el) return; drawLine();
        const x = 13 + 14 * Math.min(at, 1), done = Math.floor(at + 1e-6), part = at - done < 1e-6 ? 0 : at - done, hole = $('#rkBox').classList.contains('lost') ? done : -1;
        $('#cwLine').style.transform = `translateX(${(x - at * GAP).toFixed(2)}%)`; $('.ray').style.setProperty('--x', x.toFixed(2) + '%');
        document.querySelectorAll('#cwLine .pt').forEach((p, n) => { p.classList.toggle('on', n <= done); p.classList.toggle('now', n === done && !part); });
        document.querySelectorAll('#cwLine .arc').forEach((a, i) => {
            const bad = i === hole, m = bad ? '−' : i < done ? '+' : i === done && hole < 0 ? '?' : '', svg = a.firstChild; a.className = 'arc' + (bad ? ' bad' : m === '+' ? ' on' : ''); if (a.lastChild.textContent !== m) a.lastChild.textContent = m;
            if (bad !== !!svg.dataset.broken) { svg.dataset.broken = bad ? 1 : ''; svg.innerHTML = bad ? brokenArc() : `<path d="${arcPath(0, 1)}"/>`; }
            // The pieces nearest to X go first. They fall, turn and fade
            if (bad) svg.querySelectorAll('.bit').forEach((b, k) => { const off = k - (BITS - 1) / 2, f = clamp(fall * 1.35 - Math.abs(off) * .07, 0, 1), [bx, by] = onArc(HOLE + off * 2 * WIDE / BITS); b.setAttribute('transform', `translate(${(off * 9 * f).toFixed(1)} ${(f * f * 330).toFixed(1)}) rotate(${(off * 70 * f + 40 * f).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)})`); b.style.opacity = clamp((1 - f) * 2, 0, 1); });
        });
        if ($('#cwL')) $('#cwL').textContent = `bₙ = qⁿ, q = ${plain(moo.line.q)}`;
        const low = done ? REST : 0, next = REST, over = part ? Math.max((205 - onArc(part)[1]) / 470 * GAP * 10 / 9, part < .5 ? low : next) : low;      // in % of the height
        el.style.left = x + '%'; el.style.bottom = `calc(var(--ln) + ${(over - fall * fall * 52).toFixed(2)}%)`;
        el.style.transform = `translate(-50%, 50%) rotate(${(fall * 200).toFixed(1)}deg) scale(${(1 - fall * .4).toFixed(2)})`; el.style.opacity = clamp((1 - fall) * 2.5, 0, 1);
    }
    const poseCow = () => moo.res && !moo.res.won ? drawCow(moo.res.s + HOLE, 1) : drawCow(moo.at);
    const glideTo = (ms, step) => new Promise(done => { if (calm) { step(1); return done(); } const start = performance.now(), run = now => { const p = clamp((now - start) / ms, 0, 1); step(p); p < 1 ? requestAnimationFrame(run) : done(); }; requestAnimationFrame(run); });
    function syncCow(typing) {
        if (!$('#cwC')) return;
        const c = S.cow, r = c ? null : moo.res; if (!c && !r) moo.at = 0; if (!c && !typing) fly.bet = clamp(fly.bet, ROCKET.bets[0], Math.max(ROCKET.bets[0], maxBet()));
        const q = c ? c.q : r ? r.q : moo.q, n = c ? c.n : 0, y = c ? term(q, n) : r && r.won ? r.y : 1, all = c ? paysOut(c.bet, y) : 0;
        const odd = (i, k = 1) => Math.min(1, COW.return * k / Math.pow(q, i));      // the chance that i steps come off
        const now = stakeNow(); syncStake(typing, c ? c.bet : r ? r.b : now.bet, COW.ratios.map((x, i) => chipOf('cwQ', x, `<small>${t(['cwEasy', 'cwMid', 'cwHard'][i])}</small>q = ${plain(x)}`, q === x)).join(''), c ? c.gift : r ? r.nq && { q: r.nq, id: r.from, lk: r.flk } : giftOf(now.gs));
        $('#up').classList.toggle('locked', !!c);
        $('#rkLast').innerHTML = S.hist.filter(h => h.k === 'cow').slice(0, 12).map(h => h.won ? `<i class="${h.y < 10 ? 'mi' : 'hi'}">${times2(h.y)}</i>` : '<i class="lo">x0</i>').join('');
        const got = c ? c.prizes[n] : r && r.won && r.id ? { id: r.id, lk: r.lk, v: r.v } : null, more = got ? c ? all - got.v : cashOf(r) : 0;
        $('#rkGt').textContent = c ? t('rkNow') : r ? t(r.won ? 'rkGot' : 'cwFell') : t('cwStep1');
        $('#rkG').innerHTML = got ? esc(got.lk[0]) : c ? val(all) : r ? r.won ? val(cashOf(r)) : t('cwOn', { n: r.s + 1 }) : times2(term(q, 1));
        $('#rkGn').innerHTML = got ? nftLine(got, more) : `<small class="lk">${c ? t('cwDone', { n }) : r ? r.won ? t('cwDone', { n: r.s }) : t('rkLoss', { n: nf(r.b) }) : t('cwChance', { p: pcx(Math.round(odd(1) * 1000) / 10) })}</small>`;
        $('#rkX').textContent = r && !r.won ? 'x0' : times2(y); $('#rkS').textContent = r ? t(r.won ? 'rkWin' : 'cwLost') : c ? t('cwNext', { p: pcx(Math.round(odd(n + 1, 1 + (c.l || 0) / 100) / odd(n, 1 + (c.l || 0) / 100) * 1000) / 10) }) : t('cwIdle');
        if (!busy) poseCow();
    }
    function cowMain() {
        const c = S.cow; if (busy) return Main.cfg;
        if (c) { const p = c.prizes[c.n], all = paysOut(c.bet, term(c.q, c.n)); return { text: t('cwGo', { y: times2(term(c.q, c.n + 1)) }), on: () => cowDo('step'), shine: true, side: { text: t(p ? 'cwTakeN' : 'rkTake', { n: nf(p ? all - p.v : all) }), on: () => cowDo('take') } }; }
        return startMain(moo.res, 'cwStart', () => cowDo('cow'));
    }
    function cowReady() {
        if (S.cow) { moo.id = S.cow.at; moo.at = S.cow.n; moo.res = null; } else if (!moo.res) moo.at = 0;
        if (moo.res) $('#rkBox').classList.add(moo.res.won ? 'win' : 'lost'); syncCow();
    }
    // One tap: the start with the first step, a step, or taking the money. The server has decided before anything moves
    async function cowDo(what) {
        const c = S.cow; if (busy || (what === 'cow') === !!c) return;
        if (document.activeElement) document.activeElement.blur();
        const st = stakeNow(), { bet, uids } = st, q = moo.q; if (what === 'cow' && !stakeOk(st)) return;
        showErr(''); setBusy(true); Main.set({ text: Main.cfg.text, busy: true }); if (what === 'cow') { moo.res = null; moo.at = 0; $('#rkBox').classList.remove('win', 'lost'); $('#screen').scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' }); syncCow(); drawCow(0); }
        const from = c ? c.n : 0, seen = S.hist.find(h => h.k === 'cow');
        try { if (LIVE) await server(what, what === 'cow' ? { bet, q, uids } : { n: c.n }); else { await request(120); demoCow(what, st, q); } }
        catch (e) {
            // The answer got lost or the page shows something old: the server says how things are, and the picture follows
            if (LIVE && !(e instanceof Refusal)) { try { await server('state', {}, 20000); } catch (e2) { } }
            const last = S.hist.find(h => h.k === 'cow'); if (!(S.cow && (!c || S.cow.n !== c.n)) && !(last && last !== seen && (!seen || last.r !== seen.r))) { setBusy(false); if (LIVE && e instanceof Refusal && e.message !== 'gone') { cowReady(); return refused(e); } Haptic.note('error'); showErr(t('cwErr')); cowReady(); return syncMain(); }
        }
        const now = S.cow, h = now ? null : S.hist.find(x => x.k === 'cow'), to = now ? now.n : h.s, lost = h && !h.won;
        if (now) moo.id = now.at;
        for (let n = from; n < to; n++) {
            Haptic.tap('light'); Sound.soft();
            await glideTo(750, p => { const e = p < .5 ? 2 * p * p : 1 - 2 * (1 - p) ** 2; moo.at = n + e; drawCow(n + e); });
            Sound.tap(); $('#rkX') && ($('#rkX').textContent = times2(term(now ? now.q : h.q, n + 1)));
        }
        // The same start as a good step, so nothing tells in advance how it ends
        if (lost) { Haptic.tap('light'); Sound.soft(); const stop = Math.sqrt((1 - HOLE) / 2); await glideTo(750 * (1 - stop), p => { const u = p * (1 - stop), e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2; drawCow(to + e); }); }
        if (h) {
            moo.res = h; if ($('#rkBox')) $('#rkBox').classList.add(h.won ? 'win' : 'lost');
            Haptic.note(h.won ? 'success' : 'error'); Sound[h.won ? 'upWin' : 'upLose']();
            if (lost) { syncCow(); await glideTo(900, p => drawCow(to + HOLE, p)); }
        }
        setBusy(false); syncBalance(); syncCow(); syncMain();
    }
    function demoCow(what, st, q) {
        const bet = st.bet;
        const over = won => {
            const c = S.cow, y = won ? term(c.q, c.n) : 0, all = won ? paysOut(c.bet, y) : 0, p = won && c.prizes[c.n], n = p ? all - p.v : all; S.cow = null; S.balance += n; if (p) { newGift(p.id, p.lk, p.k); best(p.id, p.v); }
            S.stats.walks = (S.stats.walks || 0) + 1; log('cow', { won, y, s: c.n, far: c.far, q: c.q, b: c.bet, n: n - paidIn(c), r: c.at, f: c.f, ...stakedIn(c), ...(p ? { id: p.id, lk: p.lk, v: p.v } : {}) });
        };
        if (what === 'cow') { const proof = draw()[0], top = lastStep(q, bet); S.cow = { ...payDemo(st), bet, q, n: 0, prizes: stepPrizes(bet, q), at: Date.now(), far: S.next === 'rnd' ? safeSteps(q, proof.x, bet) : S.next === 'lose' ? Math.floor(rnd() * 2) : top, f: S.next === 'rnd' ? proof : 0 }; }
        const c = S.cow; if (what === 'take') over(true); else if (c.n + 1 > c.far) over(false); else { c.n++; if (c.n >= lastStep(c.q, c.bet)) over(true); }
        save();
    }

    /* =====================================================================
       Players' cases
       ===================================================================== */
    const mkGoods = q => { const e = cur(), ids = ORDER.filter(id => match(id, q)); return ids.length ? ids.map(id => { const on = (e.ids || []).includes(id); return `<button class="opt tick ${on ? 'on' : ''}" aria-pressed="${on}" data-a="mkPick" data-v="${id}">${tile(id, '', '', [whose(id), 0], true)}<b>${GIFTS[id].en}</b><small class="lk">${esc(whose(id))}</small><small>${val(GIFTS[id].v)}</small></button>`; }).join('') : `<p class="none" style="grid-column:1/-1">${t('noFind')}</p>`; };
    function syncMake() {
        const e = cur(); e.odds = e.ids.length >= MINE[0] ? mineOdds(e.ids) : null;
        const top = e.ids.slice().sort((a, b) => GIFTS[b].v - GIFTS[a].v)[0];
        $('#mkBox').innerHTML = trunk({ box: e.box, hue: 0, face: top });
        $('#mkInfo').innerHTML = e.odds ? `<small>${t('mkPrice')}</small><b>${val(e.odds.price)}</b><small>${t('mkTop', { v: val(e.odds.prizes[0].v), p: odd(e.odds.prizes[0].p) })}</small><small>${t('nNft', { n: e.ids.length })}</small>` : `<p>${e.ids.length < MINE[0] ? t('mkMin', { a: MINE[0], n: e.ids.length }) : t('mkBad')}</p>`;
        syncMain();
    }
    // What the page of a player's case says about its approval, and its main button
    const okState = c => c.o.done ? 'Done' : checking === c.id ? 'Ask' : checkFail === c.id ? 'Err' : c.o.ok && !c.o.sure ? 'Ask' : c.mine ? c.o.sent ? 'Wait' : 'New' : 'No';
    const okBox = c => isLive(c) && !c.o.done ? '' : `<div class="lv okb">${ico(c.o.done ? 'i-ok' : 'i-clock')}<div><b>${t('ok' + okState(c))}</b><small>${okState(c) === 'Wait' && c.o.n ? t('okWaitN', { n: c.o.n }) : t(c.o.told ? 'okToldB' : 'ok' + okState(c) + 'B')}</small></div></div>`;
    function okMain(c) {
        const k = okState(c);
        return k === 'Ask' ? { text: t('okAsk'), off: true } : k === 'Err' ? { text: t('retry'), on: () => checkCase(c.o) } : k === 'Done' ? { text: t('okBack'), on: () => shareText(t('okTell', { c: name(c) }), caseLink(c.o)) }
            : k === 'No' ? { text: t('okDo'), on: () => approve(c.o) } : { text: t(k === 'Wait' ? 'okAgain' : 'okSend'), on: () => sendCase(c) };
    }
    const redrawCase = id => { loadMine(); if (cur().s === 'case' && cur().id === id && !busy && !sheet) redraw(); else if (cur().s === 'mine' && !sheet) redraw(); };
    // The case goes to the admins through the bot and gets a number, the answer comes to the player's chat with the bot. Without the server the player sends the message to support
    async function sendCase(c) {
        const code = codeOf(c.o); if (busy) return;
        if (GIFT_API && inTG && tg.initData) {
            setBusy(true); Main.set({ text: t('okSend'), busy: true });
            await askWrite();
            const end = Date.now() + 90000, d = await askMarket('/case', () => Date.now() < end, { init: tg.initData, c: code, ask: true }); setBusy(false);
            if (d.sent) {
                c.o.sent = Date.now(); c.o.n = +d.number || 0; save(); redrawCase(c.id); syncMain(); Haptic.note('success'); toast(t(d.chat ? 'okSentN' : 'okStart', { n: c.o.n }));
                if (!d.chat && SUPPORT_LINK) openSupport(); return;
            }
            syncMain(); if (d.error === 'too many') { Haptic.note('error'); return toast(t('okMany')); }
        }
        if (!SUPPORT_LINK) return toast(t('supDemo'));
        const text = t('okMail', { c: name(c) }) + '\n' + linkFor(code), url = SUPPORT_LINK.includes('?') ? SUPPORT_LINK : SUPPORT_LINK + '?text=' + encodeURIComponent(text);
        copy(text); c.o.sent = Date.now(); save(); redrawCase(c.id); toast(t('okCopied'));
        if (inTG && tg.openTelegramLink && /^https:\/\/t\.me\//.test(url)) tg.openTelegramLink(url); else window.open(url, '_blank', 'noopener');
    }
    async function approve(o) {
        if (!inTG || !tg.initData) return toast(t('okInTg'));
        if (!GIFT_API || busy) return toast(t('okOff'));
        setBusy(true); Main.set({ text: t('okDo'), busy: true });
        const end = Date.now() + 90000, d = await askMarket('/case', () => Date.now() < end, { init: tg.initData, c: codeOf(o) }); setBusy(false);
        if (typeof d.sign === 'string' && /^[\w-]{16}$/.test(d.sign)) { o.ok = d.sign; o.done = true; o.told = d.told === true; Haptic.note('success'); } else { Haptic.note('error'); toast(t(d.error === 'not an admin' ? 'okNotYou' : d.error === 'open it in Telegram' ? 'okInTg' : 'okOff')); }
        redrawCase(o.id); syncMain();
    }
    // Asks the server whether the mark in the link is real
    async function checkCase(o) {
        if (!o.ok || o.sure || checking === o.id) return;
        checking = o.id; checkFail = ''; redrawCase(o.id);
        const d = GIFT_API ? await askMarket('/case?c=' + codeOf(o) + '&s=' + o.ok) : {}; checking = '';
        if (d.ok === true) {
            o.sure = true; if (S.mine.includes(o)) { Haptic.note('success'); toast(t('okLive')); }
            else { if (guest === o) guest = null; if (!S.shared.some(x => x.id === o.id)) { S.shared.unshift(o); S.shared.length = Math.min(S.shared.length, 20); } }
        } else if (d.ok === false) o.ok = ''; else checkFail = o.id;
        save(); redrawCase(o.id); syncMain();
    }
    async function saveMine() {
        const e = cur(); if (!e.odds || busy) return;
        if (LIVE) {
            setBusy(true); Main.set({ text: t('mkSave'), busy: true });
            let d; try { d = await server('make', { name: e.name, box: e.box, ids: e.ids }); } catch (err) { setBusy(false); return refused(err); }
            setBusy(false); Haptic.note('success'); stack = [{ s: 'home' }, { s: 'mine' }, { s: 'case', id: d.id }]; dropSheet(); render(true); toast(t('mkSaved')); return;
        }
        const o = { id: 'my' + S.uid++, name: clean(e.name), box: e.box, ids: e.ids.slice(), opens: 0, got: 0, t: Date.now() };
        S.mine.unshift(o); save(); loadMine(); Haptic.note('success');
        stack = [{ s: 'home' }, { s: 'mine' }, { s: 'case', id: o.id }]; dropSheet(); render(true); toast(t('mkSaved'));
    }

    /* =====================================================================
       A win as a picture for stories, 1080 x 1920
       ===================================================================== */
    let story = null, storyBlob = null;
    const loadPic = src => new Promise((ok, no) => { const im = new Image(), id = setTimeout(no, 6000); im.crossOrigin = 'anonymous'; im.onload = () => { clearTimeout(id); ok(im); }; im.onerror = () => { clearTimeout(id); no(); }; im.src = src; });
    const svgPic = (id, color) => { const s = document.getElementById(id); return loadPic('data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="${s.getAttribute('viewBox')}" color="${color}">${s.innerHTML}</svg>`)); };
    async function drawStory(o) {
        const cv = document.createElement('canvas'), x = cv.getContext('2d'), W = cv.width = 1080, H = cv.height = 1920, bd = anyBack(o.lk) ? ['', '#8b909a', '#50545d'] : BACKDROPS[o.lk[1]];
        const sans = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', disp = 'Dela, ' + sans;
        try { await document.fonts.load('400 80px Dela', 'MathUP Лутап 0123'); } catch (e) { }
        const text = (s, y, size, font, color, max = 940, weight = 400) => { x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; do { x.font = `${weight} ${size}px ${font}`; size -= 2; } while (x.measureText(s).width > max && size > 20); x.fillText(s, W / 2, y); return x.measureText(s).width; };
        const glow = (y, rad, color) => { const g = x.createRadialGradient(W / 2, y, 0, W / 2, y, rad); g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); };
        x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalAlpha = .62; glow(760, 980, bd[1]); x.globalAlpha = 1; glow(1900, 620, 'rgba(255,63,127,.34)');
        const lw = text('MathUP', 262, 84, disp, '#fff');
        try { const im = await svgPic('i-logo', '#ff3f7f'); x.drawImage(im, W / 2 - lw / 2 - 132, 206, 108, 108); } catch (e) { }
        const T = 720, X = (W - T) / 2, Y = 400;
        x.save(); x.beginPath(); if (x.roundRect) x.roundRect(X, Y, T, T, 92); else x.rect(X, Y, T, T); x.clip();
        const g = x.createRadialGradient(W / 2, Y + T * .42, 0, W / 2, Y + T * .42, T * .78); g.addColorStop(0, bd[1]); g.addColorStop(1, bd[2]); x.fillStyle = g; x.fillRect(X, Y, T, T);
        let ok = false;
        for (const src of [...new Set([...pics(o.id, o.lk), ...pics(o.id)])]) { try { const im = await loadPic(src), k = T * .78; x.drawImage(im, X + (T - k) / 2, Y + (T - k) / 2, k, k); x.getImageData(W / 2, Y + 200, 1, 1); ok = true; break; } catch (e) { } }
        if (!ok) text(GIFTS[o.id].en, Y + T / 2, 78, disp, '#fff', T - 80);
        x.restore();
        text(GIFTS[o.id].en, 1220, 84, disp, '#fff'); text(`${t('model')}: ${o.lk[0]}`, 1304, 42, sans, 'rgba(255,255,255,.66)');
        x.font = `700 74px ${sans}`; const price = nf(o.v), pw = x.measureText(price).width;
        try { const im = await svgPic('i-star', '#ffb300'); x.drawImage(im, W / 2 - (pw + 86) / 2, 1362, 70, 70); } catch (e) { }
        x.textAlign = 'left'; x.fillStyle = '#fff'; x.fillText(price, W / 2 - (pw + 86) / 2 + 86, 1400);
        text(o.line, 1482, 42, sans, 'rgba(255,255,255,.82)');
        // A shared picture leaves the app, so it says by itself that this is a demo
        x.font = `700 34px ${sans}`; const tag = t('demoCard'), dw = x.measureText(tag).width + 64; x.fillStyle = '#ffcf5c'; x.beginPath(); if (x.roundRect) x.roundRect((W - dw) / 2, 1690, dw, 66, 33); else x.rect((W - dw) / 2, 1690, dw, 66); x.fill(); text(tag, 1724, 34, sans, '#1a1300', 960, 700);
        const link = refLink().replace(/^https?:\/\//, ''); x.font = `600 40px ${sans}`; const w = Math.min(960, Math.max(420, x.measureText(link).width + 96));
        x.fillStyle = '#ff3f7f'; x.beginPath(); if (x.roundRect) x.roundRect((W - w) / 2, 1562, w, 96, 48); else x.rect((W - w) / 2, 1562, w, 96); x.fill();
        text(link, 1611, 40, sans, '#fff', w - 72, 600);
        return new Promise(done => cv.toBlob(done, 'image/jpeg', .92));
    }
    async function storySheet(o) {
        if (!o) return; story = o; storyBlob = null;
        openSheet(`<h2>${t('stT')}</h2><div class="stp" id="stp" aria-busy="true"></div>
    <div class="two" style="margin-top:14px"><button class="pill q" data-a="storySave">${t('stSave')}</button><button class="pill q" data-a="copyRef">${t('stLink')}</button></div>${STORY_API ? '' : `<p class="kept">${t('stNote')}</p>`}`, { text: t('stWait'), off: true });
        let blob = null; try { blob = await drawStory(o); } catch (e) { }
        const box = $('#stp'); if (!sheet || !box || story !== o) return;
        box.removeAttribute('aria-busy');
        if (!blob) { box.innerHTML = `<p>${t('stErr')}</p>`; return; }
        storyBlob = blob; box.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="${t('stT')}">`;
        sheet.main = { text: t('stSend'), on: sendStory }; syncMain();
    }
    async function sendStory() {
        const blob = storyBlob; if (!blob) return;
        if (STORY_API && inTG && ver('7.8') && tg.shareToStory) {
            try { const { url } = await (await fetch(STORY_API, { method: 'POST', body: blob })).json(); if (/^https:/.test(url)) { tg.shareToStory(url, { text: 'MathUP ' + refLink(), widget_link: { url: refLink(), name: 'MathUP' } }); return; } } catch (e) { }
        }
        const file = new File([blob], 'mathup.jpg', { type: 'image/jpeg' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text: refLink() }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
        saveStory();
    }
    function saveStory() {
        if (!storyBlob) return;
        if (inTG) { toast(t('stHold')); return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(storyBlob); a.download = 'mathup.jpg'; document.body.append(a); a.click(); a.remove(); toast(t('stSaved'));
    }

    /* =====================================================================
       10. Actions
       ===================================================================== */
    // Draws the page again and keeps the place
    const redraw = () => { const y = $('#screen').scrollTop; render(); $('#screen').scrollTop = y; };
    const DO = {
        back, closeSheet,
        home: () => go({ s: 'home' }),
        tab: openTab,
        profile: () => go({ s: 'profile' }),
        minor: () => { dropSheet(); stack = [{ s: 'minor' }]; render(true); },
        up1: uid => go(upEntry(+uid), true),
        proof: i => proofSheet(S.hist[+i]),
        copyProof: i => { const p = S.hist[+i].f; copy(`seed: ${p.s}\nhash: ${p.h}\nclient: ${p.c}\ngame: ${p.n}\nnumber: ${(p.x * 100).toFixed(4)}`); toast(t('copied2')); },
        toggle: k => { S[k] = !S[k]; save(); if (k === 'calm') setCalm(); $(`.sw[data-v="${k}"]`).setAttribute('aria-checked', S[k]); if (k === 'sound') { Sound.wake(); setTimeout(() => Sound.win(), 60); } else Haptic.tap('medium'); },
        client: async () => { const el = $('#client'), v = el.value.trim(); if (!v || busy) { el.focus(); return; } if (LIVE) { try { await server('client', { text: v }); } catch (e) { return refused(e); } } S.fair.client = v; save(); el.blur(); Haptic.note('success'); toast(t('savedB')); },
        page: v => { go(v === 'withdraw' ? { s: v, sel: [] } : { s: v }); sync(); },
        doc: d => go({ s: 'doc', d }),
        buy: buySheet,
        mark: uid => { if (giftBy(+uid).f) return toast(t('freeLock')); const e = cur(), id = +uid, on = !e.sel.includes(id), b = $(`.tick[data-v="${id}"]`); e.sel = on ? e.sel.concat(id) : e.sel.filter(x => x !== id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); syncMain(); },
        hide: k => { S.hide[k] = !S.hide[k]; save(); $(`.sw[data-v="${k}"]`).setAttribute('aria-checked', S.hide[k]); renderBar(); },
        langs: () => openSheet(`<h2>${t('lang')}</h2><div class="lg">${[['ru', 'Русский'], ['en', 'English']].map(([v, l]) => `<button class="${v === S.lang ? 'on' : ''}" aria-pressed="${v === S.lang}" data-a="setLang" data-v="${v}">${l}</button>`).join('')}</div>`, null),
        setLang: l => { S.lang = l; save(); dropSheet(); const y = $('#screen').scrollTop; render(); $('#screen').scrollTop = y; },
        filter: v => { homeF = v; homeAll = {}; document.querySelectorAll('.chipsx button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' }); }); $('#caseList').innerHTML = caseList(); art(); },
        moreCases: v => { homeAll[v] = true; $('#caseList').innerHTML = caseList(); art(); },
        case: id => { if (['home', 'mine'].includes(cur().s) && caseBy(id)) go({ s: 'case', id }); },
        copyRef: () => { copy(refLink()); Haptic.note('success'); toast(t('copied')); },
        friendDemo: () => {
            const n = 1000, got = Math.floor(n * FRIEND_RATE), f = { n: t('frName', { n: S.friends.length + 1 }), dep: n, got, t: Date.now() };
            S.friends.unshift(f); S.friends.length = Math.min(S.friends.length, 50); credit('ref', got, f.n); redraw(); toast(t('added', { n: nf(got) }));
        },
        mkPick: id => {
            const e = cur(), on = !e.ids.includes(id); if (on && e.ids.length >= MINE[1]) { Haptic.note('error'); toast(t('pickMax', { n: MINE[1] })); return; }
            e.ids = on ? e.ids.concat(id) : e.ids.filter(x => x !== id); const b = $(`#mkGoods [data-v="${id}"]`); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); syncMake();
        },
        mkBox: v => { cur().box = v; document.querySelectorAll('.sws button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); syncMake(); },
        mineShare: id => { const c = caseBy(id); if (c) shareText(t('mineTell', { c: name(c) }), caseLink(c.o)); },
        mineDel: id => { const c = caseBy(id); if (!c) return; openSheet(`<h2>${t('mineDelT', { c: esc(name(c)) })}</h2><p>${t('mineDelB')}</p><button class="pill q" style="width:100%;margin-top:16px" data-a="closeSheet">${t('mineKeep')}</button>`, { text: t('mineDel'), on: async () => { if (LIVE) { if (busy) return; setBusy(true); try { await server('unmake', { id }); } catch (e) { setBusy(false); dropSheet(); return refused(e); } setBusy(false); } S.mine = S.mine.filter(o => o.id !== id); save(); loadMine(); dropSheet(); stack = [{ s: 'home' }, { s: 'mine' }]; render(true); } }); },
        mineDemo: () => { const c = caseBy(cur().id), got = Math.max(1, Math.floor(c.price * AUTHOR_RATE)); c.o.opens = (c.o.opens || 0) + 1; c.o.got = (c.o.got || 0) + got; credit('author', got, name(c)); redraw(); toast(t('added', { n: nf(got) })); },
        openName: () => { S.openName = !S.openName; save(); redraw(); Haptic.tap('medium'); },
        dropStory: i => { const x = S.drops[+i], c = x && caseBy(x.c); if (x) storySheet({ id: x.id, lk: x.lk, v: x.v, line: t('stCase', { c: c ? name(c) : t('cases') }) }); },
        giftStory: uid => { const g = giftBy(+uid); if (g) storySheet({ id: g.id, lk: g.lk, v: priceOf(g), line: t('stItem') }); },
        story: () => storySheet(story), storySave: () => saveStory(),
        week: () => { S.dailyAt = 0; save(); dropSheet(); go({ s: 'case', id: 'daily' }, true); },
        stage: () => { if (cur().s === 'case' && isLive(caseBy(cur().id))) Main.press(); },
        wheel: () => nextTry(), skip: () => { },
        gear: () => { nextTry(); gearSheet(); },
        stdQuick: () => { QUICK.forEach((n, i) => { const el = $('#q' + i); el.value = plain(n); fit(el); el.closest('label').classList.remove('bad'); }); },
        gift: uid => giftSheet(+uid),
        upgrade: () => go(upEntry(null)),
        topup: () => openTab('topup'),
        promo: () => {
            const el = $('#promo'), code = el.value.trim().toUpperCase(), no = !code ? '' : !Object.hasOwn(PROMO, code) ? t('promoNo') : S.promos.includes(code) ? t('promoUsed') : null;
            if (no !== null) { $('#promoN').textContent = no; el.parentNode.classList.toggle('bad', !!no); if (no) Haptic.note('error'); el.focus(); return; }
            pay.code = code; Haptic.note('success'); if (sheet) drawTopup(); else render();
        },
        topTab: v => { if (v === topTab || busy) return; topTab = v; drawTop(); syncAmount(); },
        giftPrice: () => giftPrice(), giftPaste: () => giftPaste(), giftChat: () => openGiftChat(gf.dep ? gf.dep.gift : ''), giftNew: () => { Object.assign(gf, { link: '', q: null, dep: null, note: '' }); giftDraw(); },
        unout, gramWallet, gramSent, gramHand,
        gramSet: n => { if (busy || gm.wait) return; if (document.activeElement) document.activeElement.blur(); gm.amt = String(n); $('#gram').value = gm.amt; Haptic.tick(); syncGram(); },
        gramOff: async () => { if (!tc || gm.wait) return; try { await tc.disconnect(); } catch (e) { } if ($('#gramW')) $('#gramW').innerHTML = walletHtml(); },
        gramNew: () => { if (busy || gm.wait) return; gm.dep = null; gm.hand = false; gm.note = ''; gramDraw(); },
        gramCopy: k => { if (!gm.dep) return; copy(String(gm.dep[k])); Haptic.note('success'); toast(t('grCopied')); },
        promoOff: () => { pay.code = ''; if (sheet) drawTopup(); else render(); },
        demo: demoSheet,
        sellAll: () => {
            const n = S.gifts.length, total = allSum(); if (!n) return;
            openSheet(`<h2>${t('sellAllT', { n: nf(n) })}</h2><p>${t('sellAllB', { n: val(total), p: Math.round(SELL_RATE * 100) })}</p>
      <button class="pill q" style="width:100%;margin-top:16px" data-a="closeSheet">${t('keepAll')}</button>`, {
                text: t('sellAllBtn', { n: nf(total) }), on: () => {
                    if (LIVE) return sellNow(S.gifts.map(g => g.uid), true);
                    S.gifts = []; S.balance += total; log('all', { q: n, n: total }); save();
                    dropSheet(); render(); syncBalance(); Haptic.note('success'); toast(t('sold', { n: nf(total) }));
                }
            });
        },
        count: v => { const e = cur(); e.n = +v; document.querySelectorAll('.cnt button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); syncMain(); },
        sellBatch: () => {
            if (LIVE) return sellNow(batch.slice());
            const list = batch.map(giftBy).filter(Boolean); let sum = 0;
            for (const g of list) { const got = worthOf(g); sum += got; log('sell', { id: g.id, lk: g.lk, n: got }); }
            S.gifts = S.gifts.filter(g => !batch.includes(g.uid)); batch = []; S.balance += sum; save();
            closeSheet(); syncBalance(); syncMain(); Haptic.note('success'); toast(t('sold', { n: nf(sum) }));
        },
        again: () => { closeSheet(); openCase(); },
        outOne: uid => giftBy(+uid).f ? toast(t('freeLock')) : withdrawSheet([+uid]),
        sell: uid => {
            const g = giftBy(+uid); if (!g) return;
            if (LIVE) return sellNow([+uid]);
            const got = worthOf(g);
            S.gifts = S.gifts.filter(x => x !== g); S.balance += got; log('sell', { id: g.id, lk: g.lk, n: got }); save();
            dropSheet(); render(); syncBalance(); Haptic.note('success'); toast(t('sold', { n: nf(got) }));
        },
        pick: () => { nextTry(); pickSheet(); },
        target: () => { nextTry(); targetSheet(); },
        pickOne: uid => {
            const id = +uid, on = !picked.includes(id);
            if (on && picked.length >= MAX_STAKE) { Haptic.note('error'); toast(t('pickMax', { n: MAX_STAKE })); return; }
            picked = on ? picked.concat(id) : picked.filter(x => x !== id);
            const b = $(`#sheet .tick[data-v="${id}"]`); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
            sheet.main = pickMain(); syncMain();
        },
        pickStars: () => setStake([]),
        setTarget: id => { cur().lock = id; cur().mul = 0; dropSheet(); syncUpgrade(); syncMain(); syncBack(); },
        times: m => { nextTry(); const e = cur(); e.mul = +m; e.lock = null; syncUpgrade(); syncMain(); },
        cwQ: q => { if (busy || S.cow) return; moo.q = +q; moo.res = null; moo.at = 0; $('#rkBox').classList.remove('win', 'lost'); Haptic.tick(); syncCow(); syncMain(); },
        rkPick: () => { if (busy || fly.on || cur().s === 'cow' && S.cow) return; Haptic.tap('light'); pickSheet(); },
        rkBet: n => { setBet(+n); }, rkAuto: y => { fly.auto = fly.auto === +y ? 0 : +y; Haptic.tick(); syncRocket(); },
        speed: () => { S.fast = !S.fast; save(); $('#spd').outerHTML = speedHtml(); Haptic.tick(); },
        sine: () => setLook(true), unit: () => setLook(false),
        mult: m => { nextTry(); const e = cur(); e.ch = +m; e.lock = null; e.mul = 0; syncUpgrade(); syncMain(); },
        lang: l => { S.lang = l; save(); const y = $('#screen').scrollTop; render(); $('#screen').scrollTop = y; if (sheet) demoSheet(); },
        next: v => { S.next = v; save(); renderBar(); demoSheet(); },
        fail: () => { S.fail = !S.fail; save(); renderBar(); demoSheet(); },
        reset: () => { const { lang, next, fail, fast, sine, q, hide, calm: less, sound, vib } = S; S = Object.assign(START(), { lang, next, fail, fast, sine, q, hide, calm: less, sound, vib }); S.fair = freshSeed(); fly.res = null; fly.uids = []; moo.res = null; shownBalance = S.balance; spot = { x: 0, y: 0 }; ballAt = MIDDLE; save(); refresh(); boot(true); },
        share: async uid => {
            const g = giftBy(+uid); if (!g) return;
            return shareText(t('shareText', { a: GIFTS[g.id].en, b: g.lk[0] }), refLink());
        }
    };
    function copy(text) {
        const old = () => { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove(); };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).catch(old); else old();
    }

    document.addEventListener('click', ev => {
        const a = ev.target.closest('[data-link]');
        if (a && inTG && tg.openLink) { ev.preventDefault(); tg.openLink(a.href); return; }
        const b = ev.target.closest('[data-a]');
        if (!b || b.disabled) return;
        if (busy) { if (/^(stage|wheel|skip)$/.test(b.dataset.a)) { trySkip(); if (b.dataset.a === 'skip') b.disabled = skipped; } return; }
        if (performance.now() < Main.hold) return;   // the second half of a double tap on Skip
        if (b.dataset.a !== 'stage' && b.dataset.a !== 'wheel') Haptic.tap();
        DO[b.dataset.a](b.dataset.v);
    });
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(ev, () => Sound.wake(), { passive: true, capture: true });   // iPhones only accept the end of a tap
    document.addEventListener('visibilitychange', () => { if (document.hidden) Sound.rest(); else { if (Sound.ac) Sound.wake(); sync(); } });
    window.addEventListener('focus', () => { if ($('#giftPaste')) clipLook(); });
    document.addEventListener('input', ev => {
        if (ev.target.id === 'find') { homeQ = ev.target.value; $('#caseList').innerHTML = caseList(); art(); return; }
        if (ev.target.id === 'rkBet') { setBet(+ev.target.value, true); return; }
        if (ev.target.id === 'rkBetN') { const el = ev.target, clean = el.value.replace(/\D/g, ''); setBet(+clean || 0, true, true); if (clean !== el.value) el.value = clean; el.style.width = Math.max(1, el.value.length) + .3 + 'ch'; return; }
        if (ev.target.id === 'amt') {
            if (busy) return;
            const el = ev.target, clean = el.value.replace(/\D/g, '');
            if (clean !== el.value) el.value = clean;
            pay.amt = clean; syncAmount(); return;
        }
        if (ev.target.id === 'gram' || ev.target.id === 'gramS') {
            if (busy || gm.wait) return;
            const el = ev.target;
            if (el.id === 'gramS') { const was = gm.amt; gm.amt = String(gramStops()[+el.value]); $('#gram').value = gm.amt; if (was !== gm.amt) Haptic.tick(); }
            else { const clean = el.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/^(\d*(?:\.\d{0,2})?).*$/, '$1'); if (clean !== el.value) el.value = clean; gm.amt = clean; }
            return syncGram();
        }
        if (ev.target.classList.contains('qi')) { const el = ev.target, clean = el.value.replace(/[^\d.,]/g, '').replace(/^(\d*[.,]?\d{0,2}).*$/, '$1'); if (clean !== el.value) el.value = clean; fit(el); el.closest('label').classList.remove('bad'); return; }
        if (ev.target.id === 'client') { const c = ev.target.value.replace(/[^\w-]/g, ''); if (c !== ev.target.value) ev.target.value = c; return; }
        if (ev.target.id === 'gift') { gf.link = ev.target.value; gf.note = ''; $('#giftN').textContent = ''; ev.target.parentNode.classList.remove('bad'); if (gf.q) { gf.q = null; giftDraw(); const el = $('#gift'); el.focus(); el.setSelectionRange(gf.link.length, gf.link.length); } return; }
        if (ev.target.id === 'promo') { $('#promoN').textContent = ''; ev.target.parentNode.classList.remove('bad'); return; }
        if (ev.target.id === 'mkName') { cur().name = ev.target.value; return; }
        if (ev.target.id === 'mkFind') { $('#mkGoods').innerHTML = mkGoods(ev.target.value); return; }
        if (ev.target.id === 'shopFind') { $('#goods').innerHTML = shopHtml(ev.target.value); return; }
        if (ev.target.id === 'pickFind') { $('#targets').innerHTML = targetsHtml(ev.target.value); return; }
        if (busy || cur().s !== 'upgrade') return;
        const typed = ev.target.value; nextTry();
        const e = cur(), id = ev.target.id, before = Math.floor(calc(e).chance);
        if (id === 'stars') { if (document.activeElement && document.activeElement.id === 'starsN') document.activeElement.blur(); e.stars = +typed; }
        else if (id === 'starsN') { const clean = typed.replace(/\D/g, '').replace(/^0+(?=\d)/, ''); if (clean !== typed) ev.target.value = clean; e.stars = +clean; }
        else return;
        if (Math.floor(calc(e).chance) !== before) Haptic.tick();
        syncUpgrade(); syncMain();
    });
    document.addEventListener('focusin', ev => {
        if (ev.target.classList.contains('qi')) ev.target.select();
        if (ev.target.id === 'starsN') { if (busy) { ev.target.blur(); return; } nextTry(); ev.target.value = cur().stars || ''; fitStars(); ev.target.select(); }
    });
    document.addEventListener('focusout', ev => { if (ev.target.id === 'starsN') setTimeout(() => { if (!busy && cur().s === 'upgrade' && $('#starsN')) { syncUpgrade(); syncMain(); } }); });
    document.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'promo') DO.promo(); if (ev.key === 'Enter' && ev.target.id === 'gift') giftPrice(); if (ev.key === 'Enter' && /^mk/.test(ev.target.id)) ev.target.blur(); if (ev.key === 'Enter' && ev.target.id === 'client') DO.client(); if (ev.key === 'Enter' && /^(q\d|amt|gram|starsN)$/.test(ev.target.id)) ev.target.blur(); if (ev.key === 'Escape') back(); });
    $('#mb').addEventListener('click', Main.press);
    $('#mb2').addEventListener('click', () => Main.pressSide());

    /* =====================================================================
       11. Icons
       ===================================================================== */
    function art() {
        const sym = (id, body, vb = '0 0 100 100') => `<symbol id="${id}" viewBox="${vb}">${body}</symbol>`;
        const li = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
        $('#defs').innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  ${sym('i-wallet', `<path d="M17 8V5H6.500a2.500 2.500 0 0 0 0 5M4 7.500V17a2.500 2.500 0 0 0 2.500 2.500H20V8H6.500M16 13.800h.1" ${li}/>`, '0 0 24 24')}
  ${sym('i-unit', `<circle cx="12" cy="12" r="8.5" ${li}/><path d="M9.500 9.500l5 5M14.500 9.500l-5 5" ${li}/>`, '0 0 24 24')}
  ${sym('i-sine', `<path d="M3 12C5.500 3.500 9 3.500 12 12s6.500 8.500 9 0" ${li}/>`, '0 0 24 24')}
  ${sym('i-gram', '<circle cx="12" cy="12" r="10.500" fill="#0098ea"/><path d="M7 8h10l-5 9.500zM12 8v9.500" fill="none" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"/>', '0 0 24 24')}
  ${sym('i-star', '<path d="M12 2.800l2.8 5.9 6.400.9-4.6 4.5 1.1 6.4-5.7-3.1-5.7 3.1 1.1-6.4-4.6-4.5 6.4-.9z" fill="#ffb300" stroke="#ffb300" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 5.500l-1.9 4.3-4.600.6 4.2 1.600z" fill="#ffe08a"/>', '0 0 24 24')}
  ${sym('i-plus', `<path d="M12 5v14M5 12h14" ${li}/>`, '0 0 24 24')}
  ${sym('i-x', `<path d="M6 6l12 12M18 6L6 18" ${li}/>`, '0 0 24 24')}
  ${sym('i-back', `<path d="M15 5l-7 7 7 7" ${li}/>`, '0 0 24 24')}
  ${sym('i-case', `<path d="M4 10l1.5-4h13L20 10M4 10h16v9H4zM10 10v3.500h4V10" ${li}/>`, '0 0 24 24')}
  ${sym('i-cow', `<path d="M7.500 9.500L4 8.200c.3 1.800 1.300 3 3.200 3.200M16.500 9.500L20 8.200c-.3 1.800-1.300 3-3.200 3.200M8 8c-1.600-.6-2-2-1.700-3.300M16 8c1.600-.6 2-2 1.700-3.300M7.500 9.500C8 7.800 9.700 7 12 7s4 .8 4.500 2.500l-.6 4.700c1 .7 1.400 1.600 1.200 2.700-.4 2-2.500 3.100-5.100 3.100s-4.700-1.100-5.100-3.100c-.2-1.100.2-2 1.200-2.700zM10 11.500h.01M14 11.500h.01M10.300 17h.01M13.700 17h.01" ${li}/>`, '0 0 24 24')}
  ${sym('i-rocket', `<path d="M13.500 4.200c3-1.500 5.300-1.400 6.300-1.200.2 1 .3 3.300-1.200 6.300-1.200 2.300-3.600 4.700-6.600 6.700l-4-4c2-3 3.200-6.600 5.500-7.800zM8 12l-3.500.6 2.300-4.100 3-.3M12 16l-.6 3.500 4.100-2.300.3-3M6.500 15.500c-1.700.6-2.300 2.700-2.500 4.500 1.800-.2 3.900-.8 4.500-2.500M15.200 8.800h.01" ${li}/>`, '0 0 24 24')}
  ${sym('i-up', `<path d="M20.5 12a8.5 8.5 0 1 1-5-7.700M12 16V8.500M8.8 11.500L12 8.300l3.2 3.2" ${li}/>`, '0 0 24 24')}
  ${sym('i-me', `<circle cx="12" cy="8" r="4" ${li}/><path d="M4.5 20c.8-3.8 3.8-5.5 7.5-5.500s6.7 1.7 7.5 5.5" ${li}/>`, '0 0 24 24')}
  ${sym('i-add', `<path d="M20 11.500V7.500a2 2 0 0 0-2-2H5.500a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2H12M3.5 10H20M18 14.500v6M15 17.500h6" ${li}/>`, '0 0 24 24')}
  ${sym('i-bolt', `<path d="M13 3L5.5 13.500H11L10 21l8-11h-5.500z" ${li} style="fill:var(--fill,none)"/>`, '0 0 24 24')}
  ${sym('i-gear', `<path d="M10.39 5.29L10.55 2.81L13.45 2.81L13.61 5.29L15.61 6.12L17.47 4.48L19.52 6.53L17.88 8.39L18.71 10.39L21.19 10.55L21.19 13.45L18.71 13.61L17.88 15.61L19.52 17.47L17.47 19.52L15.61 17.88L13.61 18.71L13.45 21.19L10.55 21.19L10.39 18.71L8.39 17.88L6.53 19.52L4.48 17.47L6.12 15.61L5.29 13.61L2.81 13.45L2.81 10.55L5.29 10.39L6.12 8.39L4.48 6.53L6.53 4.48L8.39 6.12z" ${li} stroke-linejoin="round"/><circle cx="12" cy="12" r="2.9" ${li}/>`, '0 0 24 24')}
  ${sym('i-chev', `<path d="M9 5l7 7-7 7" ${li}/>`, '0 0 24 24')}
  ${sym('i-gift', `<path d="M4 8.500h16v4H4zM5.5 12.500V20h13v-7.500M12 8.500V20M12 8.500C9 8.5 7 7.5 7 5.800S9.5 3.5 12 8.500c2.5-5 5-4.4 5-2.700s-2 2.7-5 2.700z" ${li}/>`, '0 0 24 24')}
  ${sym('i-clock', `<circle cx="12" cy="12" r="8.5" ${li}/><path d="M12 7v5l3 2" ${li}/>`, '0 0 24 24')}
  ${sym('i-wallet', `<path d="M18.5 9V6.500a2 2 0 0 0-2-2H5.500a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15M20.5 9.500H15a2.7 2.7 0 0 0 0 5.400h5.500z" ${li}/>`, '0 0 24 24')}
  ${sym('i-shop', `<path d="M5.5 8.500h13l1 11.500h-15zM8.5 11V7a3.5 3.5 0 0 1 7 0v4" ${li}/>`, '0 0 24 24')}
  ${sym('i-globe', `<circle cx="12" cy="12" r="8.5" ${li}/><path d="M3.5 12h17M12 3.500c5 5 5 12 0 17c-5-5-5-12 0-17z" ${li}/>`, '0 0 24 24')}
  ${sym('i-chat', `<path d="M4 6.500a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6.500L7 20v-3.500H6a2 2 0 0 1-2-2zM8.5 10.500h.01M12 10.500h.01M15.5 10.500h.01" ${li}/>`, '0 0 24 24')}
  ${sym('i-page', `<path d="M6 3.500h8l4 4V20.500H6zM14 3.500v4h4M9 12h6M9 16h6" ${li}/>`, '0 0 24 24')}
  ${sym('i-eye', `<path d="M4 4l16 16M10 6.300A9 9 0 0 1 12 6c5 0 8 4 9 6a14 14 0 0 1-2.6 3.500M6.5 7.800A13.5 13.5 0 0 0 3 12c1 2 4 6 9 6a9 9 0 0 0 4-1M9.9 10a3 3 0 0 0 4.1 4.2" ${li}/>`, '0 0 24 24')}
  ${sym('i-shield', `<path d="M12 3.500l7 2.500v5.500c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6zM8.8 12l2.3 2.3 4.2-4.6" ${li}/>`, '0 0 24 24')}
  ${sym('i-paste', `<path d="M9 5H6.500A1.500 1.500 0 0 0 5 6.500v12A1.500 1.500 0 0 0 6.500 20h11a1.500 1.500 0 0 0 1.500-1.500v-12A1.500 1.500 0 0 0 17.500 5H15M9 3.500h6v3H9zM9 11.500h6M9 15.500h4" ${li}/>`, '0 0 24 24')}
  ${sym('i-send', `<path d="M20.500 4L3.500 10.500l6 2.500 2.500 6.500zM9.500 13L20.500 4" ${li}/>`, '0 0 24 24')}
  ${sym('i-out', `<path d="M12 15V4M7.5 8L12 3.5 16.5 8M5 13v5.500a1.5 1.5 0 0 0 1.5 1.500h11a1.5 1.5 0 0 0 1.5-1.500V13" ${li}/>`, '0 0 24 24')}
  ${sym('i-err', `<circle cx="12" cy="12" r="9" ${li}/><path d="M12 7.500v5.500M12 16.500v.01" ${li}/>`, '0 0 24 24')}
  ${sym('i-ok', `<path d="M5.5 12.500l4.3 4.3 8.7-9.3" ${li}/>`, '0 0 24 24')}
  ${sym('i-earn', `<path d="M4 9.800v4.400h3.200l8.300 4.300V5.500L7.200 9.800zM7.200 14.200l1.300 5h2.600l-1.200-3.600M18.500 9.200a4 4 0 0 1 0 5.600" ${li}/>`, '0 0 24 24')}
  ${sym('i-two', `<circle cx="9" cy="8.5" r="3.5" ${li}/><path d="M2.5 19.500c.5-3.7 3-5.7 6.5-5.700s6 2 6.5 5.700M15.5 5.300a3.5 3.5 0 0 1 0 6.400M18 14.300c2 .8 3.2 2.6 3.5 5.2" ${li}/>`, '0 0 24 24')}
  ${sym('i-find', `<path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.300L20 20" ${li}/>`, '0 0 24 24')}
  ${sym('i-tag', `<path d="M4 12.300V5.500A1.5 1.5 0 0 1 5.5 4h6.800l7.5 7.500a1.5 1.5 0 0 1 0 2.100l-6.2 6.200a1.5 1.5 0 0 1-2.1 0zM8.3 8.300h.01" ${li}/>`, '0 0 24 24')}
  ${sym('i-cup', `<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0zM7.5 5.500H4c0 3 1.2 4.7 3.7 5M16.5 5.500H20c0 3-1.2 4.7-3.7 5M12 13.500V17M8.5 20h7M9.5 17h5" ${li}/>`, '0 0 24 24')}
  ${sym('i-make', `<path d="M4 9.500h16V19H4zM4 9.500L6 5h12l2 4.500M12 12v4.500M9.7 14.250h4.6" ${li}/>`, '0 0 24 24')}
  ${sym('i-logo', `<linearGradient id="lg-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#34226e"/><stop offset="1" stop-color="#0c0e2b"/></linearGradient><linearGradient id="lg-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#b9cdf5"/></linearGradient><g stroke-linejoin="round"><path d="M8 26h32v12.500a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5zM8 16.500h32a3.500 3.500 0 0 1 3.500 3.500v3a3.500 3.500 0 0 1-3.500 3.500H8a3.500 3.500 0 0 1-3.500-3.500v-3a3.500 3.500 0 0 1 3.500-3.500z" fill="none" stroke="currentColor" stroke-width="6.500" opacity=".16"/><path d="M8 26h32v12.500a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5zM8 16.500h32a3.500 3.500 0 0 1 3.500 3.500v3a3.500 3.500 0 0 1-3.500 3.500H8a3.500 3.500 0 0 1-3.500-3.500v-3a3.500 3.500 0 0 1 3.500-3.500z" fill="none" stroke="currentColor" stroke-width="4.500" opacity=".35"/><path d="M8 26h32v12.500a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5z" fill="url(#lg-a)" stroke="currentColor" stroke-width="2.200"/><path d="M8 16.500h32a3.500 3.500 0 0 1 3.500 3.500v3a3.500 3.500 0 0 1-3.500 3.500H8a3.500 3.500 0 0 1-3.500-3.500v-3a3.500 3.500 0 0 1 3.500-3.500z" fill="url(#lg-a)" stroke="currentColor" stroke-width="2.200"/><path d="M8 26h32v12.500a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5zM8 16.500h32a3.500 3.500 0 0 1 3.500 3.500v3a3.500 3.500 0 0 1-3.500 3.500H8a3.500 3.500 0 0 1-3.500-3.500v-3a3.500 3.500 0 0 1 3.500-3.500z" fill="none" stroke="#fff" stroke-width=".7" opacity=".55"/><path d="M24 4L35 16.500H28V43.500h-8V16.500h-7z" fill="#0b0d28" stroke="#0b0d28" stroke-width="6"/><path d="M24 4L35 16.500H28V43.500h-8V16.500h-7z" fill="none" stroke="#4cc3ff" stroke-width="3.600" opacity=".55"/><path d="M24 4L35 16.500H28V43.500h-8V16.500h-7z" fill="url(#lg-b)" stroke="#fff" stroke-width="1.300"/></g>`, '0 0 48 48')}

  </svg>`;
    }

    /* =====================================================================
       12. Start
       ===================================================================== */
    let pending = null;
    // Today's TON rate and, until the market server answers, floors from an open list. The built-in snapshot stays in use if neither can be reached
    async function livePrices() {
        if (GIFT_API) { const m = keptPrices(); if (m) pending = { market: m }; marketPrices(); }
        const d = await ask(LIVE_URL, 6000);
        if (d && d.floors && d.rate && d.rate.usd > 0 && /^\d{4}-\d\d-\d\d$/.test(d.date) && d.date >= MARKET.date) pending = Object.assign(pending || {}, { list: d });
    }
    // The lowest price of every collection on Getgems. New prices are taken at the next page change, not in the middle of an opening
    const keptPrices = () => { try { const m = JSON.parse(localStorage.getItem('lootup-market2')); return m && m.stars && m.at ? m : null; } catch (e) { return null; } };
    async function marketPrices() {
        const idOf = nm => nm.toLowerCase().replace(/[^a-z]/g, '');
        for (let n = 0; n < 12; n++) {   // the server needs a minute or two to look at every collection
            const d = await askMarket('/prices'), stars = {};
            if (!d.stars) return;
            for (const [nm, v] of Object.entries(d.stars)) if (GIFTS[idOf(nm)] && +v > 0) stars[idOf(nm)] = Math.round(+v);
            const none = (d.ready && Array.isArray(d.none) ? d.none : []).map(x => idOf(String(x))).filter(id => GIFTS[id]);
            if (Object.keys(stars).length) {
                const old = keptPrices() || { stars: {}, at: {} }, now = Date.now(), m = { date: d.date, stars: {}, at: {}, none: none.length > 40 ? [] : none, who: d.who || {} };   // more than 40 missing means the answer is not complete
                for (const id in old.stars) if (now - old.at[id] < 3 * DAY && !m.none.includes(id)) { m.stars[id] = old.stars[id]; m.at[id] = old.at[id]; }
                for (const id in stars) { m.stars[id] = stars[id]; m.at[id] = now; }
                pending = Object.assign(pending || {}, { market: m });
                try { localStorage.setItem('lootup-market2', JSON.stringify(m)); } catch (e) { }
            }
            if (d.ready) return;
            await wait(15000);
        }
    }
    function usePrices() {
        if (!pending) return;
        const { list, market: m } = pending;
        if (list) MARKET.usd = list.rate.usd;                       // the TON rate
        if (list) for (const id in GIFTS) { const f = list.floors[id], n = f && (f.floor_fixed_gram || f.floor_gram); if (n > 0) GIFTS[id].list = n; }
        if (m) { WHO = m.who || {}; MARKET.live = Object.assign({}, MARKET_SEEN.stars, m.stars); MARKET.none = m.none; if (/^\d{4}-\d\d-\d\d$/.test(m.date)) MARKET.date = m.date; }
        useMarket(MARKET.live || MARKET_SEEN.stars, MARKET.none);
        pending = null; refresh();
    }

    // r_ is a friend's link, c_ a player's case nobody has approved yet, k_ an approved one
    function openLink() {
        const p = String(inTG && tg.initDataUnsafe && tg.initDataUnsafe.start_param || new URLSearchParams(location.search).get('startapp') || '').slice(0, 512);
        if (/^r_\w{1,20}$/.test(p)) { if (LIVE) return null; if (!S.by && p.slice(2) !== meId()) { S.by = p.slice(2); save(); } return null; }
        if (!CASES_ON || !/^c_|^k_[\w-]{16}_/.test(p)) return null;
        const ok = p[0] === 'k' ? p.slice(2, 18) : '', code = ok ? 'c_' + p.slice(19) : p, o = readCase(code); if (!o) return null;
        let to = S.mine.find(x => codeOf(x) === code) || S.shared.find(x => x.id === o.id);
        if (!to) to = guest = o;
        if (ok && !to.sure) to.ok = ok;
        loadMine(); checkCase(to);
        return [{ s: 'home' }, { s: 'case', id: to.id }];
    }
    // After a resize or a turn of the screen the open reel keeps its prize under the line
    function fitStage() {
        const strip = $('.stage.open .strip.done'), st = $('.stage'); if (busy || !strip || !st) return;
        const hit = strip.querySelector('.hit'); if (hit) strip.style.transform = `translateX(${st.clientWidth / 2 - hit.offsetLeft - hit.offsetWidth / 2}px)`;
    }
    // The size of everything on a computer follows the window: twice as large on a screen twice as large
    function fitScreen() {
        const w = innerWidth, h = innerHeight, pc = w >= 1000 && h >= 560, k = pc ? clamp(Math.min(w / 1400, h / 800), .82, 3) : 1, was = root.classList.contains('pc');
        root.style.setProperty('--k', k.toFixed(3)); root.classList.toggle('pc', pc);
        if (was !== pc && Main.cfg) Main.set(Main.cfg);
    }
    // On a computer the main button stands under the things it belongs to, not across the whole window
    let placeOn = null; const placeEye = window.ResizeObserver ? new ResizeObserver(() => placeMain()) : null;
    function placeMain() {
        const box = $('#mb-wrap'), v = cur().s, el = root.classList.contains('pc') && !sheet && (v === 'cow' || !box.classList.contains('duo')) && $(v === 'upgrade' || v === 'cow' || v === 'home' && !CASES_ON ? '#up > .side' : v === 'topup' ? '#screen > :last-child' : '#none');
        if (placeEye && placeOn !== el) { placeEye.disconnect(); placeOn = el; if (el) placeEye.observe(el); }
        box.classList.toggle('at', !!el); if (!el) { box.style.cssText = ''; return; }
        let x = 0, y = 0; for (let n = el; n && n.id !== 'frame'; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
        const low = $('#app').offsetHeight - $('#tabs').offsetHeight - 66;
        box.style.cssText = `left:${x}px;width:${el.offsetWidth}px;top:${Math.min(low, y + el.offsetHeight + (v === 'topup' ? 18 : -62) - $('#screen').scrollTop)}px`;
    }
    fitScreen();
    // One jump to a much larger or smaller window is a switch to the full screen or back. Dragging the edge goes in small steps, the keyboard changes only the height, a turned tablet swaps the sides
    let sizeWas = [innerWidth, innerHeight], fullWas = !!(inTG && tg.isFullscreen), sizeT = 0;
    // The width and the height may come one after the other, so the new size counts only a moment later
    const sizeNow = () => {
        sizeT = 0; const [w, h] = sizeWas, W = innerWidth, H = innerHeight, more = W * H / (w * h); sizeWas = [W, H];
        if (Math.abs(W / w - 1) > .15 && (more > 1.3 || more < .77)) diveSpace(more > 1);
    };
    addEventListener('resize', () => { fitScreen(); fitStage(); placeMain(); if (!sizeT) sizeT = setTimeout(sizeNow, 40); });
    const fullTurn = on => { if (on !== fullWas) { fullWas = on; diveSpace(on); } };
    document.addEventListener('fullscreenchange', () => fullTurn(!!document.fullscreenElement));
    if (inTG && tg.onEvent) tg.onEvent('fullscreenChanged', () => fullTurn(!!tg.isFullscreen));
    async function boot(restarted) {
        for (const g of S.gifts) if (!Array.isArray(g.lk) || !BACKDROPS[g.lk[1]]) g.lk = look(g.id, String(g.uid));
        // Outside of Telegram there is only the way to the bot. On the computer of a developer the demo works
        if (!LIVE && !CFG.browserDemo && SHARE_LINK && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) { deadWhy = 'outside'; dropSheet(); busy = false; stack = [{ s: 'dead' }]; render(); return; }
        dropSheet(); busy = false; stack = [{ s: 'boot' }]; render();
        if (LIVE) {
            // A free server sleeps when nobody plays and needs up to a minute to wake up
            const slow = setTimeout(() => { const el = $('#screen > div'); if (cur().s === 'boot' && el) el.insertAdjacentHTML('beforeend', `<p class="wake" role="status">${t('svWake')}</p>`); }, 5000);
            try { await server('state', {}, 100000); deadWhy = ''; } catch (e) { clearTimeout(slow); deadWhy = e.message; stack = [{ s: 'dead' }]; render(); Haptic.note('error'); return; }
            clearTimeout(slow); shownBalance = S.balance;
        } else {
            const live = livePrices();
            try { await request(); } catch (e) { stack = [{ s: 'dead' }]; render(); Haptic.note('error'); return; }
            await Promise.race([live, wait(1500)]);
            usePrices();
        }
        S.mine.forEach(o => checkCase(o));
        lastUp = null; stack = restarted === true ? [upEntry(null)] : openLink() || [S.rk ? { s: 'home' } : S.cow ? { s: 'cow' } : upEntry(null)]; render(true); syncMain();
        if (restarted === true) toast(t('resetDone'));
    }

    art();
    if (inTG) {
        tg.expand();
        if (ver('7.7')) tg.disableVerticalSwipes();
        tg.MainButton.onClick(Main.press);
        if (duo()) tg.SecondaryButton.onClick(Main.pressSide);
        if (nativeBack) tg.BackButton.onClick(back);
        tg.onEvent('themeChanged', applyTheme);
        // Telegram 8.0+ says when the Mini App is minimised: sounds stop and come back with the next tap
        if (ver('8.0')) tg.onEvent('deactivated', () => Sound.rest());
        tg.onEvent('viewportChanged', e => { if (e && e.isStateStable) fitStage(); });
    } else {
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    }
    applyTheme();
    boot();
    if (tg && tg.ready) tg.ready();
};

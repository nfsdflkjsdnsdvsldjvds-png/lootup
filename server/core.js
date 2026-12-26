/* Made by core.py from the page, don't edit. The prices, prizes and chances of LootUp, the same lines the page runs */
'use strict';
const window = { LOOTUP_CONFIG: {} }, crypto = {};
class TextEncoder { encode(s) { return Uint8Array.from(unescape(encodeURIComponent(String(s))), c => c.charCodeAt(0)); } }
class TextDecoder { decode(b) { return decodeURIComponent(escape(String.fromCharCode(...b))); } }
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const btoa = s => { let o = ''; for (let i = 0; i < s.length; i += 3) { const n = s.charCodeAt(i) << 16 | (s.charCodeAt(i + 1) || 0) << 8 | (s.charCodeAt(i + 2) || 0); o += B64[n >> 18] + B64[n >> 12 & 63] + (i + 1 < s.length ? B64[n >> 6 & 63] : '=') + (i + 2 < s.length ? B64[n & 63] : '='); } return o; };
const atob = s => { let o = '', n = 0, k = 0; for (const c of s.replace(/=+$/, '')) { const v = B64.indexOf(c); if (v < 0) throw new Error('base64'); n = n << 6 | v; k += 6; if (k >= 8) { k -= 8; o += String.fromCharCode(n >> k & 255); } } return o; };
let S;
const meId = () => S.me;
const NFTS = [
  ["Plush Pepe", 2825, 9999, 7500], ["Intelligence Cup", 153, 3499, 3099], ["Algorithm Cup", 170, 3000, 3450], ["Heart Locket", 1951, 1778, 1444],
  ["Resistance Dog", 14305, 720, 638], ["Durov's Cap", 4710, 640, 463], ["Precious Peach", 3010, 400, 295], ["Scared Cat", 19289, 380, 299],
  ["Durov's Glasses", 4005, 300, 150], ["Heroic Helmet", 3441, 260, 195], ["Westside Sign", 11523, 221, 128], ["Loot Bag", 14435, 200, 150],
  ["Astral Shard", 5715, 198, 147], ["Hoarse Horse", 5665, 190, 0], ["Nail Bracelet", 4696, 190, 149], ["Mighty Arm", 3834, 189, 137],
  ["Ion Gem", 4537, 149, 85], ["Mini Oscar", 4897, 122, 115], ["Artisan Brick", 6297, 120, 83], ["Low Rider", 23557, 120, 70],
  ["Perfume Bottle", 4445, 110, 95], ["Gem Signet", 6274, 105, 72], ["Magic Potion", 4871, 100, 75], ["Voodoo Doll", 26845, 98, 44],
  ["Kissed Frog", 14095, 95, 67], ["Sharp Tongue", 8154, 88, 59], ["Swiss Watch", 26149, 85, 75], ["Vintage Cigar", 26923, 70, 50],
  ["Eternal Rose", 32264, 68, 33], ["Bonded Ring", 7848, 67, 49], ["Diamond Ring", 32316, 64, 37], ["Neko Helmet", 15602, 60, 42],
  ["Signet Ring", 17015, 60, 37], ["Genie Lamp", 6615, 58, 40], ["Toy Bear", 56296, 50, 37], ["Electric Skull", 9238, 49, 35],
  ["Sky Stilettos", 52695, 48, 20], ["Khabib's Papakha", 28677, 45, 29], ["Bling Binky", 9436, 44, 29], ["Rare Bird", 13129, 44, 34],
  ["Cupid Charm", 30489, 36, 27], ["Trapped Heart", 25175, 35, 18], ["UFC Strike", 58950, 30, 19], ["Ionic Dryer", 21063, 28, 18],
  ["Love Potion", 29215, 27, 16], ["Snoop Cigar", 117721, 27, 19], ["Crystal Ball", 26867, 25, 15], ["Valentine Box", 35803, 24, 14],
  ["Record Player", 35652, 22, 13], ["Sleigh Bell", 23244, 22, 12], ["Skull Flower", 22126, 21, 13], ["Flying Broom", 24878, 20, 15],
  ["Lucky Locket", 39558, 20, 17], ["Mad Pumpkin", 19866, 20, 21], ["Love Candle", 24815, 19, 13], ["Berry Box", 53847, 18, 10],
  ["Hanging Star", 47808, 18, 11], ["Joyful Bundle", 86115, 18, 11], ["Top Hat", 34421, 18, 12], ["Bunny Muffin", 54983, 17, 10],
  ["Jelly Bunny", 109414, 17, 10], ["Myth Mask", 159864, 17, 0], ["Sakura Flower", 88365, 17, 12], ["Evil Eye", 75005, 16, 10],
  ["Fine Pen", 40341, 15, 9], ["Jingle Bells", 69991, 15, 12], ["Jolly Chimp", 118441, 15, 8], ["Snow Globe", 56189, 14, 8],
  ["Lush Bouquet", 113614, 13, 7], ["Snow Mittens", 40903, 13, 10], ["Eternal Candle", 45194, 12, 7], ["Input Key", 136419, 12, 8],
  ["Light Sword", 125493, 12, 7], ["Moon Pendant", 102854, 12, 7], ["Santa Hat", 72449, 12, 7], ["Spy Agaric", 86962, 12, 7],
  ["Bow Tie", 56815, 11, 7], ["Faith Amulet", 143308, 11, 7], ["Liberty Figure", 272924, 11, 6], ["Snoop Dogg", 582908, 11, 6],
  ["Spring Basket", 187413, 11, 6], ["Surge Board", 33418, 11, 7], ["Clover Pin", 236210, 10, 6], ["Cookie Heart", 203163, 10, 6],
  ["Desk Calendar", 264293, 10, 7], ["Ginger Cookie", 153450, 10, 6], ["Mousse Cake", 182840, 10, 6], ["Pretty Posy", 135936, 10, 6],
  ["Restless Jar", 104111, 10, 7], ["Swag Bag", 232525, 10, 6], ["Timeless Book", 89815, 10, 5], ["Winter Wreath", 78850, 10, 6],
  ["Witch Hat", 82994, 10, 9], ["B-Day Candle", 272383, 9, 6], ["Big Year", 79064, 9, 5], ["Candy Cane", 234184, 9, 5],
  ["Chill Flame", 451320, 9, 5], ["Fresh Socks", 167562, 9, 5], ["Happy Brownie", 228776, 9, 5], ["Hex Pot", 57334, 9, 7],
  ["Holiday Drink", 91617, 9, 6], ["Homemade Cake", 180925, 9, 6], ["Hypno Lollipop", 85150, 9, 6], ["Ice Cream", 329626, 9, 5],
  ["Instant Ramen", 393300, 9, 5], ["Jack-in-the-Box", 96275, 9, 6], ["Jester Hat", 145827, 9, 5], ["Lol Pop", 435634, 9, 5],
  ["Mirage Lamp", 129375, 9, 6], ["Money Pot", 75320, 9, 6], ["Mood Pack", 185581, 9, 6], ["Party Sparkler", 191982, 9, 6],
  ["Pet Snake", 196055, 9, 5], ["Pool Float", 230195, 9, 5], ["Spiced Wine", 110144, 9, 6], ["Star Notepad", 74696, 9, 6],
  ["Stellar Rocket", 138843, 9, 6], ["Tama Gadget", 109594, 9, 5], ["Victory Medal", 108183, 9, 6], ["Xmas Stocking", 235429, 9, 5],
  ["Easter Egg", 164311, 8, 5], ["Lunar Snake", 204270, 8, 5], ["Snake Box", 192790, 8, 5], ["Vice Cream", 446697, 8, 5],
  ["Whip Cupcake", 286790, 8, 5]
];
// Snapshot of 24 Dec 2026, replaced by the live file below when it loads
const MARKET = { date: '2026-12-24', usd: 0.7379 };
// Lowest prices on Telegram Market in Stars, seen on the date below. Fresher ones come from the market server while the game is open
const MARKET_SEEN = {"date": "2026-12-26", "stars": {"plushpepe": 442077, "intelligencecup": 73679, "algorithmcup": 109144, "heartlocket": 86927, "resistancedog": 33647, "durovscap": 28489, "preciouspeach": 17336, "scaredcat": 17189, "durovsglasses": 12034, "heroichelmet": 11691, "westsidesign": 10315, "lootbag": 10069, "astralshard": 8691, "hoarsehorse": 8349, "nailbracelet": 8693, "mightyarm": 8792, "iongem": 5526, "minioscar": 4956, "artisanbrick": 5413, "lowrider": 5870, "perfumebottle": 5403, "gemsignet": 4582, "magicpotion": 4479, "voodoodoll": 4421, "kissedfrog": 4175, "sharptongue": 3677, "swisswatch": 4323, "vintagecigar": 3374, "eternalrose": 2284, "bondedring": 3207, "diamondring": 2898, "nekohelmet": 2898, "signetring": 2660, "genielamp": 2849, "toybear": 2357, "electricskull": 2309, "skystilettos": 2161, "khabibspapakha": 2161, "blingbinky": 2014, "rarebird": 2161, "cupidcharm": 1844, "trappedheart": 1375, "ufcstrike": 1473, "ionicdryer": 1228, "lovepotion": 1322, "snoopcigar": 1270, "crystalball": 1125, "valentinebox": 1178, "recordplayer": 1056, "sleighbell": 1227, "skullflower": 1031, "flyingbroom": 965, "luckylocket": 949, "madpumpkin": 933, "lovecandle": 932, "berrybox": 811, "hangingstar": 763, "joyfulbundle": 782, "tophat": 879, "bunnymuffin": 810, "jellybunny": 776, "mythmask": 746, "sakuraflower": 820, "evileye": 701, "finepen": 704, "jinglebells": 771, "jollychimp": 673, "snowglobe": 706, "lushbouquet": 545, "snowmittens": 682, "eternalcandle": 566, "inputkey": 538, "lightsword": 589, "moonpendant": 586, "santahat": 683, "spyagaric": 539, "bowtie": 491, "faithamulet": 513, "libertyfigure": 491, "snoopdogg": 530, "springbasket": 485, "surgeboard": 540, "cloverpin": 463, "cookieheart": 486, "deskcalendar": 455, "gingercookie": 540, "moussecake": 467, "prettyposy": 457, "restlessjar": 456, "swagbag": 477, "timelessbook": 437, "winterwreath": 491, "witchhat": 483, "bdaycandle": 406, "bigyear": 385, "candycane": 423, "chillflame": 382, "freshsocks": 344, "happybrownie": 412, "hexpot": 437, "holidaydrink": 491, "homemadecake": 439, "hypnolollipop": 402, "icecream": 383, "instantramen": 387, "jackinthebox": 416, "jesterhat": 409, "lolpop": 388, "miragelamp": 393, "moneypot": 437, "moodpack": 393, "partysparkler": 465, "petsnake": 415, "poolfloat": 380, "spicedwine": 417, "starnotepad": 439, "stellarrocket": 427, "tamagadget": 388, "victorymedal": 417, "xmasstocking": 402, "easteregg": 391, "lunarsnake": 382, "snakebox": 388, "vicecream": 387, "whipcupcake": 379}};
const LIVE_URL = 'https://raw.githubusercontent.com/Atlannn/telegram-gifts-floor-price/main/docs/api/v1/latest.json';
const STAR_USD = 0.013;   // what the bot itself gets for one Star. Players pay about 0.015, so prices counted at that rate would eat the whole margin
const MARKUP = 0.07;        // the shop sells NFTs this much above the market
const SELL_RATE = 0.9;      // everywhere else an NFT is shown at the price it sells for: 90% of the shop price
let DAYKEY = '', SKEW = 0;   // the server's day and how far this device's clock is from the server's
const today = () => DAYKEY || new Date().toISOString().slice(0, 10);
const saleOf = full => Math.max(1, Math.floor(full * SELL_RATE + 1e-9));
const GIFTS = {};
for (const [nm, sup, gram, old] of NFTS) GIFTS[nm.toLowerCase().replace(/[^a-z]/g, '')] = { en: nm, ru: nm, sup, gram, old, v: 0 };
// Prices of the open list turned into Telegram Market prices. A collection the market has not answered for yet moves by the same share as the others
function useMarket(live, none) {
  const inGram = v => v * STAR_USD / MARKET.usd, moves = [];
  for (const id in GIFTS) { const g = GIFTS[id]; g.list = g.list || g.gram; if (live[id] > 0) moves.push(inGram(live[id]) / g.list); }
  const mid = moves.length > 19 ? moves.sort((a, b) => a - b)[moves.length >> 1] : 1;
  for (const id in GIFTS) { const g = GIFTS[id]; g.gram = live[id] > 0 ? inGram(live[id]) : g.list * mid; g.none = (none || []).includes(id); }   // a price in Stars stays exactly that many Stars
}
useMarket(MARKET_SEEN.stars);
let ORDER = [];
function reprice() {
  for (const id in GIFTS) { const g = GIFTS[id]; g.full = Math.max(1, Math.round(g.gram * MARKET.usd / STAR_USD * (1 + MARKUP))); g.v = saleOf(g.full); }
  ORDER = Object.keys(GIFTS).filter(id => !GIFTS[id].none).sort((x, y) => GIFTS[x].v - GIFTS[y].v || (GIFTS[x].en < GIFTS[y].en ? -1 : 1));
  // A case always costs a quarter of its best prize, so its price follows the market together with the prizes
  const k = MARKET.usd / 0.7379 * 0.015 / STAR_USD * SELL_RATE, taken = [];
  for (const c of CASES) if (c.price && !c.mono && !c.cheap && !THEMES[c.id]) {
    c.base = c.base || c.price;
    const want = c.base * k * TOP_X, V = id => GIFTS[id].v;
    if (c.top) c.best = { id: c.face, v: worth(c.face, c.top[1]), p: 0, k: c.top[1], lk: [c.top[0], hashOf(c.id) % ORDINARY] };
    else {
      const free = ORDER.filter(id => !NO_ART.includes(id) && !taken.includes(V(id)) && Math.abs(V(id) / want - 1) < .15), id = near(free.length ? free : ORDER, want);
      taken.push(V(id)); c.best = { id, v: V(id), p: 0 };
    }
    c.price = quarter(c.best.v);
  }
  for (const c of CASES) {
    // An NFT that nobody sells on Telegram Market now is never a prize, and a case with it on the front waits until it is on sale again
    if (c.mono) { monoPrizes(c); if (GIFTS[c.face].none) c.off = true; continue; }
    if (c.cheap) { cheapPrizes(c); continue; }
    if (THEMES[c.id]) { themePrizes(c); continue; }
    if (c.price) { c.prizes = ladder(c); if (GIFTS[c.face].none) c.off = true; continue; }
    c.face = ORDER[0];
    c.prizes = [{ id: c.face, v: GIFTS[c.face].v, p: DAILY_NFT }].concat(DAILY_STARS.map(([v, p]) => ({ id: null, v, p })));
  }
}
// The price of a gift in a certain model or on a certain backdrop
const worth = (id, k = 1) => saleOf(Math.round(GIFTS[id].full * k));
const hashOf = s => [...s].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7);
const near = (list, v) => list.reduce((a, id) => !a || Math.abs(Math.log(GIFTS[id].v / v)) < Math.abs(Math.log(GIFTS[a].v / v)) ? id : a, null);
// Rounded down, so the best prize is never less than four prices
const quarter = v => { const x = v / TOP_X, step = x < 2000 ? 10 : x < 10000 ? 50 : 100; return Math.max(step, Math.floor(x / step) * step); };
function monoPrizes(c) {
  const plainModel = c.mono.filter(m => m[0] && m[0][0] !== '*').sort((a, b) => a[1] - b[1])[0][0];
  c.price = quarter(worth(c.face, Math.max(...c.mono.map(m => m[0] ? m[1] : 0))));
  c.prizes = c.mono.map(([m, k]) => {
    if (!m) return { id: null, v: Math.round(c.price * k), p: 0 };
    const dark = m[0] === '*' ? BACKDROPS.findIndex(b => b[0] === m.slice(1)) : -1;
    return { id: c.face, v: worth(c.face, k), p: 0, k, lk: dark < 0 ? [m, hashOf(m + c.id) % ORDINARY] : [plainModel, dark], dark: dark >= 0 };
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
const RARE = [["signetring", "Sakura Gold", 1.245], ["eternalrose", "Golden Shine", 1.166], ["electricskull", "Gentleman", 1.866], ["vintagecigar", "The Shocker", 1.639], ["gemsignet", "Black Lotus", 1.239], ["voodoodoll", "Toxicity", 1.377], ["toybear", "Dark Knight", 2.82], ["swisswatch", "Royal Purple", 1.867], ["artisanbrick", "Firestarter", 1.408], ["nekohelmet", "Princess", 2.967], ["diamondring", "Black Thorn", 3.264], ["kissedfrog", "Icefrog", 2.445], ["perfumebottle", "Golden Elixir", 2.267], ["mightyarm", "Dragonborn", 1.472], ["iongem", "Jamaica", 1.942], ["astralshard", "Nectarite", 1.607], ["minioscar", "Emerald", 2.703], ["bondedring", "Asteroid", 5.073], ["heroichelmet", "Frozen Aegis", 1.364], ["lootbag", "Sakura", 2.108], ["magicpotion", "Error Elixir", 4.484], ["heroichelmet", "Cyberpunk", 1.818], ["westsidesign", "Gold Ruby", 2.28], ["lootbag", "Pink Pulsar", 2.703], ["minioscar", "Blue Lagoon", 4.73], ["durovsglasses", "Splinter Cell", 2.063], ["durovsglasses", "TON Vision", 2.27], ["preciouspeach", "Gleam Bite", 1.905], ["nailbracelet", "Pepe Band", 4.299], ["mightyarm", "Silver Knight", 4.601], ["nailbracelet", "Rose Gold", 4.884], ["preciouspeach", "Rich Green", 2.439], ["lowrider", "First Class", 8.413], ["nailbracelet", "Cat Person", 5.732], ["astralshard", "Eve’s Apple", 5.833], ["preciouspeach", "Angelic", 3.049], ["scaredcat", "Garfield", 3.333], ["lootbag", "Miranda", 7.027], ["preciouspeach", "Ruby Slice", 3.659], ["scaredcat", "Nebula", 4.362], ["scaredcat", "Azuki Siam", 4.95], ["scaredcat", "Salem", 5.329], ["heartlocket", "Luna", 1.194], ["heartlocket", "Comic Book", 1.25], ["heartlocket", "Reactor", 1.312], ["heartlocket", "Acorn Hunter", 1.406], ["heartlocket", "Pepperoni", 1.812], ["heartlocket", "Valentine", 1.875], ["heartlocket", "Gem Shards", 2.145], ["heartlocket", "Royal Heart", 2.45], ["heartlocket", "Heartwood", 2.688], ["heartlocket", "Shaman", 3.333], ["heartlocket", "Angelic Pink", 4.861]];
let AIMS = [];   // every upgrade prize by price: { key, id, v } and, for a rare model, its name and price multiple
const setAims = () => { AIMS = ORDER.map(id => ({ key: id, id, v: GIFTS[id].v })).concat(RARE.map(([id, m, k], i) => ({ key: '~' + i, id, m, k, v: worth(id, k) })).filter(a => !GIFTS[a.id].none)).sort((a, b) => a.v - b.v); };
const aimOf = key => AIMS.find(a => a.key === key);
// The exact model and backdrop a win pays out
const aimLook = a => a.m ? [a.m, hash(a.key + today() + S.stats.ups) % ORDINARY] : offer(a.id);
function themePrizes(c) {
  const all = THEMES[c.id].list, sold = all.filter(x => !x[0] || !GIFTS[x[0]].none), few = sold.filter(x => x[0]).length < 4, list = few ? all : sold, V = x => worth(x[0], x[2]);
  c.price = quarter(Math.max(...list.filter(x => x[0]).map(V)));
  c.prizes = list.map(x => !x[0] ? { id: null, v: Math.round(c.price * x[2]), p: 0 } : x[1] ? { id: x[0], v: V(x), p: 0, k: x[2], lk: [x[1], hashOf(x[1] + c.id) % ORDINARY] } : { id: x[0], v: V(x), p: 0 }).sort((a, b) => b.v - a.v);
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
   - Everything above the price together has a 36% chance, everything below it 64%. The dearer the prize, the rarer it is.
   - On average a case gives back 82% of its price, counted in what the prizes sell for. That leaves the bot about 15% even if every NFT is withdrawn.
   - The chances are fixed. They don't change after wins or losses, and the same ones decide the result.
   - In cases under 1 000 a low step without a fitting NFT is plain Stars. */
const TOP_X = 4;             // best prize = price x 4
// No backup picture exists for these, so cases skip them
const NO_ART = ['resistancedog', 'hoarsehorse', 'luckylocket', 'mythmask', 'finepen', 'miragelamp'];
const TOP_ODDS = 0.2;      // its chance before rounding, in percent
const PAYBACK = 36;        // percent of openings where the prize sells for more than the case costs
const SHOW_ODDS = true;    // the drop chance under every prize
const RETURN = 0.80;       // what a case returns on average, counted in selling prices. Lower it for a bigger profit
const MAX_RETURN = 0.925;  // a case that would return more than this is hidden: an NFT costs the bot about 4% more than its selling price
const WIN_AT = [1.1, 1.2, 1.3, 1.4, 1.5, 1.65, 1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.6];
const WIN_ODDS = [12, 9, 7, 5, 3.6, 2.6, 1.9, 1.4, 1, 0.7, 0.5, 0.4, 0.3];
const LOSS_AT = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2];
const STARS_AT = [0.6, 0.4, 0.2];   // the only steps that may pay plain Stars
const NFT_ONLY = 1000;
// Splits total between the weights in tenths of a percent, so the sum is exact
function share(weights, total) {
  const sum = weights.reduce((a, b) => a + b, 0), out = weights.map(w => Math.max(1, Math.round(w / sum * total * 10)));
  out[out.indexOf(Math.max(...out))] += Math.round(total * 10) - out.reduce((a, b) => a + b, 0);
  return out.map(x => x / 10);
}
// Finds the chances of a case: first how steeply the winning side falls, then how steeply the losing side does, until the case returns what RETURN says
function setOdds(c) {
  const up = c.prizes.filter(x => x.v > c.price).sort((a, b) => a.v - b.v), down = c.prizes.filter(x => x.v <= c.price).sort((a, b) => b.v - a.v);
  const sumOf = (list, p) => list.reduce((n, x, i) => n + x.v / c.price * p[i], 0), lossAt = q => share(down.map((_, i) => Math.pow(q, i)), 100 - PAYBACK);
  const winAt = s => share(up.map((_, i) => i === up.length - 1 ? TOP_ODDS * Math.pow(.6, s - 1) : Math.pow(WIN_ODDS[i] || .3, s)), PAYBACK), goal = RETURN * 100;
  const hi = sumOf(down, lossAt(1.02)), lo = sumOf(down, lossAt(2.4));
  let s = 1, win = winAt(1);
  for (let i = 0; i < 80; i++) { const need = goal - sumOf(up, win); if (need < lo) s += .05; else if (need > hi) s -= .02; else break; if (s < .2) break; win = winAt(s); }
  let a = 1, b = 6, need = goal - sumOf(up, win);
  for (let i = 0; i < 40; i++) { const q = (a + b) / 2; sumOf(down, down.map((_, k) => Math.pow(q, k)).map((w, _, all) => w / all.reduce((x, y) => x + y, 0) * (100 - PAYBACK))) > need ? a = q : b = q; }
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
  c.off = back() > MAX_RETURN * 100;   // if the market ever moves so far that a case would pay out too much, it is hidden until prices settle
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
const GLOW = { pearl: '#ff8fb8', red: '#ff9a7a', black: '#b9ff6a', teal: '#7be9ff', plum: '#ffd27a', noir: '#ffd98a', royal: '#9db8ff' };
// NFT on the front, rough price (the exact one is a quarter of the best prize), trunk, colour turn in degrees, names, and for dear cases a rare model as the best prize with its price in multiples of the collection's lowest
// The free case: chance of the cheapest NFT, then Stars and their chances. All together 100.
// It opens once every FREE_TIME, and only for players who topped up FREE_DEP Stars in total or any NFT
const FREE_DEP = 300, FREE_TIME = 7 * 864e5;
const DAILY_NFT = 3;
const DAILY_STARS = [[50, 2], [40, 3], [30, 5], [25, 6], [20, 8], [15, 11], [10, 15], [5, 18], [3, 14], [1, 15]];
// Themed cases: every NFT inside shows what the case is named after, whatever collection it comes from.
// [gift, model, price as a multiple of the collection's lowest]. No model means any model, null as the gift means Stars (a share of the case price).
// Every picture was checked by eye. Prices of models: github.com/ssamy2/TG_Photos, 17 Dec 2026
const THEMES = {
  intelligencecup: { ru: "из самых дорогих коллекций", en: "from the dearest collections", list: [["intelligencecup", null, 1], ["algorithmcup", null, 1], ["heartlocket", null, 1], ["scaredcat", "Garfield", 3.333], ["nailbracelet", "Cat Person", 5.732], ["scaredcat", "Bubblegum", 2.7], ["preciouspeach", "Cold Iron", 2.262], ["heroichelmet", "Gladiator", 3.182], ["resistancedog", null, 1], ["durovscap", null, 1], ["nailbracelet", "Moon Cat", 2.804], ["preciouspeach", null, 1], ["durovsglasses", null, 1], ["heroichelmet", null, 1], ["hoarsehorse", null, 1]] },
  petsnake: { ru: "змеи", en: "snakes", list: [["petsnake", "Dracula", 2.361], ["petsnake", "Rainy Day", 2.005], ["petsnake", "Dobby", 1.874], ["lunarsnake", "Arctic Viper", 1.803], ["snakebox", "Ice Cube", 1.686], ["petsnake", "Hooded", 1.311], ["petsnake", "Lollipop", 1.173], ["happybrownie", "Rattlesnake", 1.057], ["snakebox", "Pixel Cobra", 1.049], ["lunarsnake", "Blue Boa", 1], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  moneypot: { ru: "горшки и котлы", en: "pots and cauldrons", list: [["moneypot", "Conspiracy", 3.477], ["moneypot", "Pax Romana", 2.968], ["moneypot", "Mouse Hunt", 2.452], ["moneypot", "Sauron", 2.065], ["hexpot", "Bubble Bath", 1.95], ["moneypot", "Kitsune", 1.745], ["hexpot", "Fire Storm", 1.538], ["hexpot", "Mad Eye", 1.415], ["moneypot", "Bank Heist", 1.303], ["candycane", "Hex Pot", 1.225], ["hexpot", "Banana Split", 1.096], ["moneypot", "Mailbox", 1.014], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  surgeboard: { ru: "доски, надувные круги и море", en: "boards, pool floats and the sea", list: [["poolfloat", "Pool Pepe", 4.282], ["surgeboard", "Titanic", 2.317], ["surgeboard", "Carpe Diem", 2.124], ["jellybunny", "Jellyfish", 1.229], ["tophat", "Submarine", 1.024], ["surgeboard", "Akoya Pearl", 1.417], ["snowglobe", "Fish Tank", 1.062], ["jesterhat", "Aquarium", 1.349], ["surgeboard", "Tiger Mask", 1.021], ["whipcupcake", "Starfish", 1.118], ["vicecream", "Mermaid", 1.004], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  spyagaric: { ru: "грибы", en: "mushrooms", list: [["spyagaric", "Amour Touch", 3.085], ["spyagaric", "Acid Trip", 2.682], ["spyagaric", "Pepe Mania", 2.184], ["spyagaric", "Nitrous", 1.947], ["jinglebells", "Mushrooms", 1.307], ["spyagaric", "Emerald Trip", 1.493], ["spyagaric", "Safari Glam", 1.359], ["spyagaric", "Polka Dot", 1.274], ["spyagaric", "Tiger’s Eye", 1.169], ["prettyposy", "Moon Shrooms", 1.289], ["spyagaric", "Camo", 1], ["homemadecake", "Mario Cake", 1.073], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  evileye: { ru: "глаза", en: "eyes", list: [["evileye", "Ice Sight", 2.129], ["chillflame", "Eye of Sauron", 2.581], ["evileye", "HAL 9000", 1.319], ["moneypot", "Sauron", 2.065], ["evileye", "Blink", 1.05], ["hexpot", "Mad Eye", 1.415], ["jesterhat", "Evil Eye", 1.296], ["hypnolollipop", "Monster Eye", 1.179], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  tophat: { ru: "зайцы и шляпы", en: "bunnies and hats", list: [["tophat", "Hypnosis", 2.711], ["tophat", "Brainiac", 2.41], ["jellybunny", "Firefruit", 2.275], ["bunnymuffin", "Telegram", 2.012], ["jellybunny", "Gelatin Girl", 1.793], ["springbasket", "Cash Bunny", 2.447], ["jellybunny", "Reindeer", 1.449], ["bunnymuffin", "Party Clown", 1.291], ["joyfulbundle", "Mia Bunny", 1.157], ["tophat", "Maestro", 1.027], ["springbasket", "Midas Bunny", 1.489], ["cookieheart", "Kawaii Bunny", 1.431], ["springbasket", "Choco Bunny", 1.047], ["petsnake", "Pink Bunny", 1.154], ["poolfloat", "Air Bunny", 1.03], ["vicecream", "Vintage Bunny", 1.041], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  flyingbroom: { ru: "мётлы", en: "brooms", list: [["flyingbroom", "Hufflepuff", 2.71], ["flyingbroom", "Sub-Zero", 1.762], ["flyingbroom", "Fire Flight", 1.485], ["flyingbroom", "Butterflight", 1.355], ["flyingbroom", "Red Rotation", 1.192], ["flyingbroom", "Warm Oak", 1.133], ["flyingbroom", "Vineyard", 1.027], [null, null, 0.6], [null, null, 0.4], [null, null, 0.2]] },
  recordplayer: { ru: "музыка и пластинки", en: "music and records", list: [["recordplayer", "Winter", 3.003], ["recordplayer", "High-End", 2.452], ["recordplayer", "Yin-Yang", 2.097], ["recordplayer", "High Voltage", 1.924], ["recordplayer", "Happy Clown", 1.651], ["snoopcigar", "Record Label", 1.186], ["recordplayer", "Red Mirage", 1.376], ["snoopcigar", "Vinyl Vibes", 1.002], ["recordplayer", "Golden Record", 1.151], ["recordplayer", "Mangosteen", 1.048], ["recordplayer", "Blueberry Hill", 1], ["bigyear", "Emo Music", 2.048], ["cloverpin", "Vinyl Record", 1.242], ["moussecake", "Sweet Music", 1.101], ["hypnolollipop", "Classic Vinyl", 1.017], ["vicecream", "Disco Funk", 1.004]] },
  lovepotion: { ru: "любовь и сердца", en: "love and hearts", list: [["electricskull", "Twisted Heart", 1.399], ["signetring", "Hearts", 1.051], ["ufcstrike", "UFC Love", 1.777], ["cupidcharm", "Burning Love", 1.297], ["lushbouquet", "Love Potion", 3.156], ["trappedheart", "Sweetheart", 1.091], ["crystalball", "Broken Heart", 1.365], ["tamagadget", "Heartbeat", 3.472], ["lovepotion", "Fairy Pollen", 1.043], ["bunnymuffin", "With Love", 1.53], ["berrybox", "Valentine", 1.372], ["joyfulbundle", "Lovesick", 1.203], ["starnotepad", "Love Affair", 2.281], ["timelessbook", "Love Story", 1.876], ["gingercookie", "Sweetheart", 1.591], ["homemadecake", "Valentine", 1.573], ["snowmittens", "Two Hearts", 1], ["snakebox", "Love Nest", 1.406], ["lolpop", "Romance", 1.094], ["snakebox", "Heart Box", 1.021]] },
  rarebird: { ru: "птицы", en: "birds", list: [["rarebird", "Fiscal Hawk", 4.578], ["minioscar", "Pigeon", 1.297], ["rarebird", "Gargoyle", 3.294], ["bondedring", "Duckling", 1.839], ["rarebird", "Royal Pavo", 2.41], ["rarebird", "Manticore", 2.12], ["lovepotion", "Durov Duck", 3.082], ["rarebird", "Dark Prince", 1.722], ["snowglobe", "Cherry Duck", 4.927], ["rarebird", "Fire Rooster", 1.47], ["rarebird", "Golden Falcon", 1.389], ["rarebird", "Copper Quack", 1.241], ["easteregg", "Chicken", 1.821], ["springbasket", "Trash Pigeon", 1.041], ["jinglebells", "White Owl", 2.901], ["bowtie", "The Raven", 1.089]] },
  electricskull: { ru: "черепа и кости", en: "skulls and bones", list: [["electricskull", "Half Alive", 1.959], ["electricskull", "Frost Wraith", 1.728], ["skullflower", "Black Cat", 3.581], ["electricskull", "Wild Desire", 1.379], ["electricskull", "Bubblegum", 1.175], ["blingbinky", "Tribal Skull", 1.169], ["electricskull", "Brass Fossil", 1], ["skullflower", "Jack Sparrow", 1.956], ["skullflower", "Chromium", 1.845], ["skullflower", "Leopard", 1.8], ["hangingstar", "Skeleton", 1.799], ["skullflower", "Hypercolor", 1.422], ["skullflower", "Dark Carnival", 1.356], ["crystalball", "Skullberry", 1.015], ["skullflower", "Blue Bull", 1.059], ["skullflower", "Early Green", 1], ["winterwreath", "Crossbones", 1.556], ["eternalcandle", "Sugar Skull", 1.192]] },
  diamondring: { ru: "кольца", en: "rings", list: [["signetring", "Ring of Power", 8.621], ["gemsignet", "Bubble Queen", 4.504], ["signetring", "Crypto Boom", 7.088], ["gemsignet", "Dragon Soul", 2.815], ["diamondring", "Black Hole", 3.655], ["bondedring", "Froge Ring", 3.1], ["bondedring", "Hourglass", 3.018], ["diamondring", "Diamond", 2.797], ["gemsignet", "El Dorado", 1.576], ["gemsignet", "Blood Opal", 1.509], ["diamondring", "Velvet Rose", 2.238], ["diamondring", "Cobalt Rose", 1.865], ["bondedring", "Neo Matrix", 1.631], ["signetring", "Black Noir", 1.652], ["diamondring", "Cold Desire", 1.34], ["signetring", "Blued Steel", 1.226], ["signetring", "Mood Ring", 1.034]] },
  vintagecigar: { ru: "сигары", en: "cigars", list: [["vintagecigar", "Oil Baron", 5.574], ["vintagecigar", "Short Fuse", 2.966], ["vintagecigar", "Psychonaut", 2.867], ["vintagecigar", "Silver Bullet", 2.264], ["vintagecigar", "Ice Cold", 2.014], ["vintagecigar", "Super Swirls", 1.768], ["vintagecigar", "The Shocker", 1.639], ["vintagecigar", "Golden Hour", 1.481], ["vintagecigar", "Vaporwave", 1.304], ["vintagecigar", "Red Devil", 1.17], ["vintagecigar", "Mirror Finish", 1.035], ["snoopcigar", "Doggystyle", 1.67], ["snoopcigar", "Dolla Rolla", 1.391], ["snoopcigar", "Smoke Dogg", 1.054]] },
  swisswatch: { ru: "время и деньги", en: "time and money", list: [["jinglebells", "Cash Bags", 20.718], ["swisswatch", "Galactic Year", 3.295], ["swisswatch", "Gold Band", 3.051], ["swisswatch", "El Dorado", 2.623], ["bondedring", "Hourglass", 3.018], ["stellarrocket", "Bitcoin", 18.59], ["swisswatch", "Chromatic", 1.829], ["swisswatch", "Sean Connery", 1.651], ["swisswatch", "Secret Agent", 1.464], ["swisswatch", "Xenowatch", 1.342], ["swisswatch", "Salvador", 1.157], ["swisswatch", "Gameboy", 1.074], ["swisswatch", "DeLorean", 1], ["surgeboard", "Bitcoin", 5.907], ["partysparkler", "Bitcoin", 5.54], ["jinglebells", "Cash Machine", 2.836]] },
  kissedfrog: { ru: "лягушки", en: "frogs", list: [["kissedfrog", "Prince Ribbit", 2.262], ["kissedfrog", "Tree Frog", 1.947], ["cupidcharm", "Pepe Love", 3.979], ["kissedfrog", "Pond Fairy", 1.406], ["icecream", "Cryo Pepe", 13.535], ["kissedfrog", "Ectobloom", 1.125], ["kissedfrog", "Peach", 1.015], ["moodpack", "Pepe Unleashed", 9.804], ["bunnymuffin", "Froggy", 4.788], ["snowglobe", "Pepe Frost", 5.235], ["tamagadget", "Pepe Feels", 7.639], ["winterwreath", "Festive Pepe", 6.11], ["toybear", "Toady Bear", 1.183], ["restlessjar", "Pepe Pod", 5.12], ["poolfloat", "Pool Pepe", 4.282], ["joyfulbundle", "Pepe Bag", 2.034], ["gingercookie", "Pepe Pryanik", 2.601], ["jinglebells", "Ribbit", 1.409], ["partysparkler", "Le Pepe", 1.717], ["cookieheart", "Kawaii Frog", 1.185]] },
  minioscar: { ru: "награды", en: "awards", list: [["minioscar", "Action Film", 2.432], ["minioscar", "Cobalt", 2.162], ["minioscar", "Electric", 1.959], ["minioscar", "Finest Fish", 1.689], ["minioscar", "Golden Sky", 1.524], ["minioscar", "Chieftain", 1.324], ["victorymedal", "King Troll", 15.956], ["minioscar", "Obsidian", 1.126], ["minioscar", "Banana", 1], ["victorymedal", "Noble Prize", 12.76], ["victorymedal", "First Finisher", 9.766], ["khabibspapakha", "Champion Belt", 1.533], ["victorymedal", "Gem Holder", 5.729], ["victorymedal", "Good Boy", 4.973], ["victorymedal", "Master Of Luck", 3.776], ["victorymedal", "Gold", 2.419]] },
  astralshard: { ru: "звёзды и космос", en: "stars and space", list: [["astralshard", "Dark Soul", 2.205], ["astralshard", "Elven Might", 1.726], ["astralshard", "Black Diamond", 1.488], ["astralshard", "Jurassic", 1.369], ["astralshard", "Crystal Punk", 1.19], ["astralshard", "Red Ruby", 1.093], ["trappedheart", "Stardust", 5.472], ["magicpotion", "Star Power", 1.793], ["magicpotion", "Starsurge", 1.463], ["hangingstar", "Minion", 7.194], ["voodoodoll", "Starry Night", 1.2], ["gingercookie", "Universe", 9.762], ["sharptongue", "Galaxy", 1.078], ["nekohelmet", "Starry Sky", 1.175], ["signetring", "Little Star", 1.015], ["hangingstar", "Snowman", 2.878], ["hangingstar", "Comrade", 2.374], ["tophat", "Green Stars", 1.747]] },
  durovsglasses: { ru: "очки и розовые вещи", en: "glasses and pink things", list: [["durovsglasses", "Splinter Cell", 2.063], ["lootbag", "Pink Pulsar", 2.703], ["preciouspeach", "Pink Cupid", 1.22], ["preciouspeach", "Glossy Pink", 1.069], ["durovsglasses", "Cat Core", 1.156], ["iongem", "Shocking Pink", 1.553], ["diamondring", "Pink Diamond", 3.264], ["sharptongue", "Pink Mamba", 2.158], ["magicpotion", "Mad Magenta", 1.674], ["diamondring", "Velvet Rose", 2.238], ["sakuraflower", "Sakura", 6.605], ["gemsignet", "Pink Quartz", 1], ["swisswatch", "Pink Cycle", 1.004], ["signetring", "Sakura Gold", 1.245], ["cupidcharm", "Pink Glass", 1.297], ["skullflower", "Neon Pink", 1.621]] },
  durovscap: { ru: "шляпы, шапки и шлемы", en: "hats, caps and helmets", list: [["durovscap", null, 1], ["heroichelmet", "Watermelon", 2.182], ["khabibspapakha", "Legendary Item", 11.674], ["heroichelmet", "King Midas", 1.782], ["heroichelmet", "Mercurial", 1.546], ["tophat", "Pixel Perfect", 20.482], ["heroichelmet", "Phoenix", 1.252], ["heroichelmet", "Hard Hat", 1.1], ["heroichelmet", "Unicorn", 1.014], ["khabibspapakha", "29-0 Record", 4.537], ["nekohelmet", "White Rabbit", 3.229], ["khabibspapakha", "Black Diamond", 3.837], ["nekohelmet", "Kawaii", 2.531], ["nekohelmet", "Formula One", 2.269], ["tophat", "Solar System", 6.358], ["santahat", "Yule Hat", 9.294], ["nekohelmet", "Sky Diver", 1.52], ["santahat", "Sweet Cane", 6.506], ["tophat", "Snowstorm", 3.548], ["jesterhat", "Inverse", 5.405], ["jesterhat", "Hellscape", 3.961]] },
  heroichelmet: { ru: "герои и шлемы", en: "heroes and helmets", list: [["heroichelmet", "Gladiator", 3.182], ["heroichelmet", "Watermelon", 2.182], ["heroichelmet", "Hard Rock", 2.018], ["mightyarm", "Jade Titan", 2.454], ["heroichelmet", "Atlantis", 1.591], ["heroichelmet", "Praetorian", 1.432], ["heroichelmet", "Neon Legion", 1.337], ["heroichelmet", "Aegean Sea", 1.159], ["heroichelmet", "Blue Parrot", 1.114], ["heroichelmet", "Unicorn", 1.014], ["mightyarm", "Bone Warrior", 1.227], ["minioscar", "Dark Knight", 1.815], ["mightyarm", "Hercules", 1.042], ["minioscar", "Viking", 1.365], ["toybear", "Dark Knight", 2.82], ["rarebird", "Dark Knight", 1.296]] },
  scaredcat: { ru: "коты", en: "cats", list: [["scaredcat", "Garfield", 3.333], ["nailbracelet", "Cat Person", 5.732], ["scaredcat", "Bubblegum", 2.7], ["scaredcat", "Yolkster", 2.331], ["scaredcat", "Esmeralda", 1.998], ["scaredcat", "Purrrple", 1.674], ["scaredcat", "Blitzo", 1.5], ["nailbracelet", "Moon Cat", 2.804], ["scaredcat", "Niko", 1.29], ["scaredcat", "Creeper", 1.17], ["scaredcat", "Voodoo", 1.063], ["scaredcat", "Instacat", 1], ["durovsglasses", "Cat Core", 1.156], ["genielamp", "Liquid Cat", 3.568], ["bondedring", "Cat Bed", 2.159], ["minioscar", "Catwoman", 1], ["nekohelmet", "Maneki Neko", 1.633], ["electricskull", "Dead Kitty", 1.382]] }
};
// Cases with one collection: the same gift in different models, plus Black and Onyx Black backdrops. Black is the best prize.
// [model, price as a multiple of the collection's lowest price]. A star means a common model on that backdrop, null means Stars (a share of the case price).
// Prices of models and backdrops: github.com/ssamy2/TG_Photos, 17 Dec 2026
// Cheap cases: a fixed price, a few NFTs as rare prizes, and Stars for the rest, because no NFT on the market costs this little
const CHEAP_STARS = [3, 2, 1.5, 1.2, 0.8, 0.6, 0.45, 0.3, 0.2, 0.1];
const CHEAP = [
  { id: 'x_pocket', box: 'black', hue: 0, price: 50, ru: 'Карманная мелочь', en: 'Pocket Change', cheap: ["easteregg", "snakebox", "lunarsnake", "icecream", "jesterhat"] },
  { id: 'x_snow', box: 'pearl', hue: 45, price: 65, ru: 'Всего понемножку', en: 'Bits and Bobs', cheap: ["finepen", "restlessjar", "cloverpin", "freshsocks", "moodpack", "starnotepad", "miragelamp"] },
  { id: 'x_sweet', box: 'red', hue: 335, price: 75, ru: 'Сладкоежка', en: 'Sweet Tooth', cheap: ["lolpop", "homemadecake", "whipcupcake", "cookieheart", "moussecake"] },
  { id: 'x_tree', box: 'red', hue: 32, price: 90, ru: 'Кот наплакал', en: 'Kitty Fund', cheap: ["joyfulbundle", "mythmask", "moonpendant", "faithamulet", "deskcalendar", "happybrownie", "hypnolollipop"] },
  { id: 'x_party', box: 'red', hue: 285, price: 110, ru: 'Гулять так гулять', en: 'Party Mode', cheap: ["partysparkler", "bdaycandle", "jackinthebox", "spicedwine", "sakuraflower"] },
  { id: 'x_horse', box: 'black', hue: 0, price: 150, ru: 'Тёмная лошадка', en: 'Dark Horse', cheap: ["stellarrocket", "petsnake", "tamagadget", "spyagaric", "evileye"] },
  { id: 'x_tale', box: 'plum', hue: 0, price: 190, ru: 'Сказка на ночь', en: 'Bedtime Story', cheap: ["luckylocket", "witchhat", "hexpot", "timelessbook", "snakebox", "flyingbroom"] },
  { id: 'x_trip', box: 'teal', hue: 350, price: 220, ru: 'Отпускные', en: 'Holiday Pay', cheap: ["surgeboard", "poolfloat", "springbasket", "jollychimp", "bunnymuffin"] },
  { id: 'x_stash', box: 'noir', hue: 0, price: 300, ru: 'Заначка', en: 'Rainy Day Fund', cheap: ["moneypot", "victorymedal", "swagbag", "lushbouquet", "tophat", "lovecandle", "crystalball"] }
];
const MONO = [
  { id: 'm_instantramen', face: 'instantramen', box: 'black', hue: 0, price: 1, ru: 'Лапша по-чёрному', en: 'Black Broth',
    mono: [["*Black", 5.493], ["Bitcoins", 2.251], ["*Onyx Black", 1.592], ["Golden Vault", 1.252], ["First Date", 1.118], ["Homemade", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_easteregg', face: 'easteregg', box: 'pearl', hue: 60, price: 1, ru: 'Яйца курицу учат', en: 'Good Egg',
    mono: [["*Black", 6.441], ["Cryptid", 6.162], ["Creeper", 2.937], ["Dogel Mogel", 2.225], ["*Onyx Black", 1.889], ["Chicken", 1.821], ["Red Whelp", 1.538], ["Early Bird", 1.261], ["Khokhloma", 1.008], [null, 0.4], [null, 0.2]] },
  { id: 'm_jellybunny', face: 'jellybunny', box: 'pearl', hue: 280, price: 1, ru: 'За двумя зайцами', en: 'Bunny Money',
    mono: [["*Black", 5.274], ["Guava Gel", 3.793], ["Frosted", 2.62], ["*Onyx Black", 2.483], ["Snowman", 1.914], ["Burnt Cream", 1.586], ["Sticky Red", 1.411], ["Diver", 1.25], ["Sir Wobbleton", 1.124], ["Mushroom", 1]] },
  { id: 'm_jinglebells', face: 'jinglebells', box: 'red', hue: 0, price: 1, ru: 'Слышал звон', en: 'Saved by the Bell',
    mono: [["*Black", 6.566], ["Lucky Bell", 5.525], ["Yule Bells", 4.834], ["Duality", 4.144], ["Jam Jar", 3.315], ["White Owl", 2.901], ["Krampus", 2.762], ["*Onyx Black", 2.415], ["Peonies", 2.279], ["Bumblebell", 2.002], ["Classic Cane", 1.796], ["Fire and Ice", 1.574], ["Orchestra", 1.285], ["Blue Chrome", 1]] },
  { id: 'm_tophat', face: 'tophat', box: 'plum', hue: 0, price: 1, ru: 'По Сеньке шапка', en: 'Hats Off',
    mono: [["*Black", 9.006], ["Solar System", 6.358], ["Alien Invasion", 5.301], ["Mr. Whiskers", 4.682], ["Polygon", 3.976], ["Snowstorm", 3.548], ["*Onyx Black", 2.656], ["Brainiac", 2.41], ["Abracadabra", 2.048], ["Sceleritas Fel", 1.771], ["Blackjack", 1.504], ["Performer", 1.226], ["Burned Brass", 1]] },
  { id: 'm_toybear', face: 'toybear', box: 'red', hue: 28, price: 1, ru: 'Шкура неубитого медведя', en: 'Bear Market',
    mono: [["*Black", 6.289], ["Golden Cub", 4.816], ["Angel", 3.827], ["Matrix", 2.993], ["Dark Knight", 2.82], ["*Onyx Black", 2.126], ["The Devil", 1.738], ["Panda", 1.495], ["Tuxedo", 1.246], ["Alter Ego", 1]] },
  { id: 'm_kissedfrog', face: 'kissedfrog', box: 'teal', hue: 310, price: 1, ru: 'Из грязи в князи', en: 'Frog Prince',
    mono: [["*Black", 6.54], ["Brewtoad", 4.279], ["Lucifrog", 4.034], ["*Onyx Black", 3.667], ["Sweet Dream", 3.178], ["Rocky Hopper", 2.873], ["Puddles", 2.689], ["Prince Ribbit", 2.262], ["Melty Butter", 1.895], ["Tesla Frog", 1.577], ["Silver", 1.318], ["Frogwave", 1]] },
  { id: 'm_swisswatch', face: 'swisswatch', box: 'royal', hue: 0, price: 1, ru: 'Час пик', en: 'Rush Hour',
    mono: [["*Black", 10.166], ["Rockefeller", 7.969], ["Day Trader", 5.943], ["Sputnik", 3.515], ["*Onyx Black", 3.173], ["Iced Out", 2.441], ["Full Tint", 2.075], ["Platinum", 1.77], ["Xenowatch", 1.342], ["DeLorean", 1]] },
  { id: 'm_plushpepe', face: 'plushpepe', box: 'red', hue: 118, price: 1, ru: 'Пепельница', en: 'Pepe Talk',
    mono: [["*Black", 8.402], ["*Onyx Black", 5], ["Spectrum", 4.365], ["Leonardo", 3.571], ["Louis Vuittoad", 3.175], ["Santa Pepe", 2.857], ["Frozen", 2.521], ["Polka Dots", 2.241], ["Raphael", 1.979], ["Eggplant", 1.665], ["Red Pepple", 1.471], ["Marble", 1.245], ["Amalgam", 1]] },
  { id: 'm_heartlocket', face: 'heartlocket', box: 'red', hue: 330, price: 1, ru: 'Сердце на замке', en: 'Heart to Get',
    mono: [["*Black", 28.125], ["Mirror", 9.375], ["Neptune", 6.127], ["Angelic Pink", 4.861], ["Shaman", 3.333], ["*Onyx Black", 2.688], ["Gem Shards", 2.145], ["Koi Pond", 1]] },
  { id: 'm_preciouspeach', face: 'preciouspeach', box: 'red', hue: 20, price: 1, ru: 'Сочный куш', en: 'Peachy Keen',
    mono: [["*Black", 6.677], ["Cutout", 4.482], ["Airy Bright", 3.506], ["*Onyx Black", 3.049], ["Saint Nickel", 2.744], ["Cold Iron", 2.262], ["Bronze", 2.067], ["Blizzard", 1.793], ["Berry Pit", 1.524], ["Smooth Touch", 1.244], ["Cozy Warmth", 1]] },
  { id: 'm_scaredcat', face: 'scaredcat', box: 'black', hue: 0, price: 1, ru: 'Не всё коту масленица', en: 'Nine Lives',
    mono: [["*Black", 28.503], ["Obelisk", 11.701], ["Salem", 5.329], ["Nebula", 4.362], ["*Onyx Black", 3.75], ["Garfield", 3.333], ["Esmeralda", 1.998], ["Instacat", 1]] },
  { id: 'm_heroichelmet', face: 'heroichelmet', box: 'noir', hue: 0, price: 1, ru: 'Со щитом', en: 'Use Your Head',
    mono: [["*Onyx Black", 3.648], ["Gladiator", 3.182], ["Pickelhaube", 3.031], ["Watermelon", 2.182], ["Cyberpunk", 1.818], ["Atlantis", 1.591], ["Giraffe", 1.477], ["Son of Ares", 1.273], ["Hard Hat", 1.1], ["Aphrodite", 1], [null, 0.8], [null, 0.6], [null, 0.4], [null, 0.2]] },
  { id: 'm_westsidesign', face: 'westsidesign', box: 'red', hue: 14, price: 1, ru: 'Запад есть Запад', en: 'Go West',
    mono: [["*Black", 5.483], ["Big Fan", 2.394], ["*Onyx Black", 2.18], ["Gospel Vibe", 2.029], ["Most Wanted", 1.596], ["Signature", 1.453], ["Gin and Juice", 1.279], ["Sapphire", 1.14], ["Bible Of Love", 1]] },
  { id: 'm_lootbag', face: 'lootbag', box: 'plum', hue: 0, price: 1, ru: 'Держи карман шире', en: 'In the Bag',
    mono: [["Money Bag", 6.216], ["Rose Tyrien", 5.405], ["Black Purrse", 5.135], ["*Black", 3.973], ["Boulevard", 3.71], ["Pepe Bag", 3.179], ["Silver Gator", 2.708], ["Nightmare", 2.517], ["Ombre", 2.162], ["*Onyx Black", 1.946], ["Travel Bag", 1.676], ["Faubourg", 1.486], ["Tangerine", 1.265], ["Circus", 1]] },
  { id: 'm_astralshard', face: 'astralshard', box: 'royal', hue: 0, price: 1, ru: 'Осколки счастья', en: 'Shard to Beat',
    mono: [["*Black", 9.911], ["Eve’s Apple", 5.833], ["*Onyx Black", 3.161], ["Dark Soul", 2.205], ["Elven Might", 1.726], ["Nectarite", 1.607], ["Amethyst", 1.31], ["Fractured", 1]] },
  { id: 'm_nailbracelet', face: 'nailbracelet', box: 'noir', hue: 0, price: 1, ru: 'Ковать железо', en: 'Hard as Nails',
    mono: [["*Black", 11.178], ["Blue Velvet", 8.598], ["Cat Person", 5.732], ["Rose Gold", 4.884], ["Pepe Band", 4.299], ["Carrot Bunny", 4.013], ["*Onyx Black", 3.525], ["Black Panther", 2.922], ["Diamond", 2.58], ["Hachikō", 2.105], ["Hypno Kaa", 1.834], ["Crypto Gem", 1.376], ["Candle Wax", 1]] },
  { id: 'm_mightyarm', face: 'mightyarm', box: 'red', hue: 14, price: 1, ru: 'Сила есть', en: 'Up in Arms',
    mono: [["*Black", 8.558], ["Genie", 6.135], ["Overlord", 3.988], ["*Onyx Black", 3.681], ["Jade Titan", 2.454], ["Gold Dragon", 2.055], ["Heisenberg", 1.84], ["Fatality", 1.534], ["Pizza Pump", 1.258], ["Ex Machina", 1]] },
  { id: 'm_iongem', face: 'iongem', box: 'royal', hue: 0, price: 1, ru: 'Не всё то золото', en: 'Hidden Gem',
    mono: [["*Black", 14.078], ["Energon", 6.796], ["Anime Battle", 4.883], ["*Onyx Black", 3.883], ["Fireworks", 3.301], ["Girl Power", 2.913], ["Paper Plane", 2.094], ["Live Wire", 1.553], ["Blue Zircon", 1]] },
  { id: 'm_minioscar', face: 'minioscar', box: 'noir', hue: 0, price: 1, ru: 'Без дублей', en: 'And the Winner Is',
    mono: [["*Black", 8.108], ["Solid Bronze", 6.622], ["Blue Lagoon", 4.73], ["Dracula", 3.974], ["Fading Flare", 3.577], ["Producer", 3.243], ["*Onyx Black", 2.972], ["Action Film", 2.432], ["Cobalt", 2.162], ["Mars Attacks", 1.914], ["Finest Fish", 1.689], ["Christmas", 1.457], ["Pink Guard", 1.254], ["Banana", 1]] },
  { id: 'm_artisanbrick', face: 'artisanbrick', box: 'red', hue: 10, price: 1, ru: 'Кирпичик к кирпичику', en: 'Brick by Brick',
    mono: [["*Black", 9.793], ["USBrick", 7.141], ["Brick 3310", 6.019], ["Fight Club", 3.978], ["Cherry Ruby", 3.33], ["Ice Mammoth", 2.948], ["*Onyx Black", 2.645], ["Pearl", 2.22], ["Big Cubus", 1.938], ["Emerald", 1.622], ["Harlequin", 1.306], ["Concrete", 1]] },
  { id: 'm_lowrider', face: 'lowrider', box: 'red', hue: 285, price: 1, ru: 'Тише едешь', en: 'Low and Slow',
    mono: [["First Class", 8.413], ["*Black", 5.281], ["Silent Hill", 2.337], ["Road Ape", 1.963], ["*Onyx Black", 1.916], ["Hippie", 1.757], ["Gigahorse", 1.477], ["Mothership", 1.225], ["Brown Sugar", 1]] },
  { id: 'm_perfumebottle', face: 'perfumebottle', box: 'pearl', hue: 330, price: 1, ru: 'Тонкий нюх', en: 'Common Scents',
    mono: [["*Black", 8.478], ["Blizzard", 5.299], ["*Onyx Black", 2.505], ["Golden Elixir", 2.267], ["Dark Essence", 1.927], ["Noir", 1.696], ["Grape Juice", 1.446], ["№5 L’eau", 1.228], ["Azure Plum", 1]] },
  { id: 'm_gemsignet', face: 'gemsignet', box: 'plum', hue: 0, price: 1, ru: 'Печать судьбы', en: 'Sealed Deal',
    mono: [["*Black", 11.598], ["Feral Rage", 9.042], ["Night King", 8.577], ["Pixel Emerald", 6.756], ["Eternal Life", 5.509], ["Arabica", 5.067], ["Bubble Queen", 4.504], ["Love Seal", 3.941], ["*Onyx Black", 3.069], ["Sunstone", 1.969], ["Blood Opal", 1.509], ["Helios", 1]] },
  { id: 'm_magicpotion', face: 'magicpotion', box: 'red', hue: 270, price: 1, ru: 'Без побочек', en: 'Potion in Motion',
    mono: [["*Black", 11.358], ["Error Elixir", 4.484], ["*Onyx Black", 3.537], ["Turning Blue", 1.89], ["Emerald Elixir", 1.463], ["Angry Amethyst", 1]] },
  { id: 'm_voodoodoll', face: 'voodoodoll', box: 'plum', hue: 0, price: 1, ru: 'Сглазили', en: 'Voodoo You Love',
    mono: [["*Black", 8.154], ["Scribble Stab", 3.782], ["Royal Gold", 3.026], ["*Onyx Black", 2.744], ["Disco Doll", 2.521], ["Pink Needle", 2.3], ["Far Galaxy", 1.891], ["Layer One", 1.649], ["Emo Curse", 1.513], ["Magma Ooze", 1.21], ["Bumblebee", 1]] },
  { id: 'm_sharptongue', face: 'sharptongue', box: 'red', hue: 318, price: 1, ru: 'Язык без костей', en: 'Slip of the Tongue',
    mono: [["*Black", 8.993], ["*Onyx Black", 4.173], ["Zombie Bite", 3.022], ["Spicy Mint", 2.878], ["Succubus", 2.338], ["Glamour", 2.158], ["Rainbow", 1.871], ["Sweety", 1.726], ["High Voltage", 1.302], ["Daring Kiss", 1]] },
  { id: 'm_vintagecigar', face: 'vintagecigar', box: 'red', hue: 14, price: 1, ru: 'Дым столбом', en: 'Holy Smoke',
    mono: [["*Black", 8.122], ["Oil Baron", 5.574], ["*Onyx Black", 3.404], ["Psychonaut", 2.867], ["Saturn V", 2.342], ["The Gentleman", 2.23], ["El Classico", 1.839], ["The Shocker", 1.639], ["Subtle Purple", 1.433], ["Pink Panther", 1.21], ["Green Gas", 1]] },
  { id: 'm_eternalrose', face: 'eternalrose', box: 'red', hue: 335, price: 1, ru: 'Роза ветров', en: 'Rose to the Top',
    mono: [["*Black", 6.243], ["Moonstone", 2.975], ["*Onyx Black", 2.632], ["Smooch", 1.857], ["Inferno", 1.666], ["Fallout", 1.428], ["Quantum", 1.214], ["Halftone", 1]] },
  { id: 'm_bondedring', face: 'bondedring', box: 'noir', hue: 0, price: 1, ru: 'Два конца, два кольца', en: 'Strong Bond',
    mono: [["*Black", 9.788], ["Asteroid", 5.073], ["Ring of Roots", 4.568], ["*Onyx Black", 3.874], ["Hourglass", 3.018], ["Goldsmith", 2.757], ["Cat Bed", 2.159], ["Stratosphere", 1.876], ["Moon Dust", 1.599], ["Fireball", 1.295], ["Duo Vision", 1]] },
  { id: 'm_diamondring', face: 'diamondring', box: 'pearl', hue: 200, price: 1, ru: 'Сто карат', en: 'Carat Top',
    mono: [["Nightshade", 5.306], ["Sapphire", 3.73], ["*Onyx Black", 3.357], ["Inferno", 2.742], ["Velvet Rose", 2.238], ["Cobalt Rose", 1.865], ["Clam Shell", 1.554], ["Glamour", 1.427], ["Emerald", 1.28], ["Arabian Night", 1.152], ["Honeydew", 1]] },
  { id: 'm_nekohelmet', face: 'nekohelmet', box: 'pearl', hue: 300, price: 1, ru: 'Коту под хвост', en: 'Purrfect Fit',
    mono: [["*Black", 6.178], ["*Onyx Black", 3.399], ["Princess", 2.967], ["Kawaii", 2.531], ["Astronaut", 2.129], ["Glitch", 1.868], ["Love Ghost", 1.67], ["Blackout", 1.483], ["Disco Ball", 1.222], ["Hothead", 1]] },
  { id: 'm_signetring', face: 'signetring', box: 'royal', hue: 0, price: 1, ru: 'С печатью', en: 'Signed and Sealed',
    mono: [["*Black", 6.893], ["*Onyx Black", 3.793], ["Jade Lord", 1.897], ["Black Noir", 1.652], ["Silverscreen", 1.32], ["Black Opal", 1]] },
  { id: 'm_genielamp', face: 'genielamp', box: 'teal', hue: 60, price: 1, ru: 'Три желания', en: 'Three Wishes',
    mono: [["Thunder", 9.099], ["Monstrous", 4.55], ["Cat Spirit", 3.64], ["Star Dust", 3.094], ["*Onyx Black", 2.968], ["Piggy Bank", 2.498], ["Goldfish", 1.82], ["Arabian Night", 1.456], ["Chrome", 1]] },
  { id: 'm_electricskull', face: 'electricskull', box: 'teal', hue: 0, price: 1, ru: 'Без башни', en: 'Head Rush',
    mono: [["*Black", 10.662], ["Starman", 9.601], ["Terminator", 4.495], ["Ink Skull", 3.456], ["*Onyx Black", 3.295], ["Party Soul", 2.765], ["Hellfire", 2.304], ["Half Alive", 1.959], ["Starborn", 1.659], ["Dead Apple", 1.325], ["Brass Fossil", 1]] },
  { id: 'm_skystilettos', face: 'skystilettos', box: 'pearl', hue: 330, price: 1, ru: 'Высокий полёт', en: 'Head Over Heels',
    mono: [["*Black", 7.223], ["Fortuna", 3.466], ["*Onyx Black", 2.757], ["Fluffy Cloud", 1.878], ["White Rose", 1.546], ["Frozen", 1.271], ["Diaethria", 1]] },
  { id: 'm_khabibspapakha', face: 'khabibspapakha', box: 'black', hue: 0, price: 1, ru: 'Горная порода', en: 'Mountain High',
    mono: [["*Black", 6.721], ["Ring King", 5.814], ["29-0 Record", 4.537], ["Modesty", 4.186], ["Tradition", 3.488], ["*Onyx Black", 3.093], ["Headgear", 2.326], ["Pile Of Hats", 1.977], ["Monument", 1.826], ["Steel Chin", 1.581], ["Precious", 1.302], ["Autumn", 1]] },
  { id: 'm_blingbinky', face: 'blingbinky', box: 'pearl', hue: 0, price: 1, ru: 'С младых ногтей', en: 'Born Rich',
    mono: [["*Black", 7.783], ["Star Fighter", 4.847], ["*Onyx Black", 4.151], ["Leopard", 2.201], ["Poison Apple", 1.797], ["Christmas", 1.616], ["Brass Knuckles", 1.393], ["Gem Seeker", 1.216], ["Bullet", 1]] },
  { id: 'm_rarebird', face: 'rarebird', box: 'teal', hue: 310, price: 1, ru: 'Птица высокого полёта', en: 'Early Bird',
    mono: [["*Black", 7.295], ["Fiscal Hawk", 4.578], ["*Onyx Black", 3.494], ["Gargoyle", 3.294], ["Royal Pavo", 2.41], ["Manticore", 2.12], ["Apex Drone", 1.928], ["Dark Prince", 1.722], ["Golden Falcon", 1.389], ["Jade Jay", 1]] },
  { id: 'm_cupidcharm', face: 'cupidcharm', box: 'red', hue: 330, price: 1, ru: 'Прямо в сердце', en: 'Struck by Cupid',
    mono: [["*Black", 5.143], ["Pepe Love", 3.979], ["*Onyx Black", 2.452], ["Gothic Core", 2.115], ["Titanic", 1.503], ["Ruby Red", 1.444], ["Glamour", 1.179], ["Obsidian", 1.075], ["Bubbles", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_trappedheart', face: 'trappedheart', box: 'red', hue: 345, price: 1, ru: 'Сердцу не прикажешь', en: 'Caught Feelings',
    mono: [["Stardust", 5.472], ["PXL PNK", 4.261], ["*Onyx Black", 2.568], ["Jinx", 2.186], ["Valentine", 1.861], ["Glitch", 1.675], ["Bloodvine", 1.488], ["Iron Pulse", 1.313], ["Silver", 1.154], ["Bejeweled", 1]] },
  { id: 'm_ufcstrike', face: 'ufcstrike', box: 'black', hue: 0, price: 1, ru: 'Нокаут', en: 'Knockout',
    mono: [["*Black", 7.272], ["Gold Topuria", 3.279], ["Gold Chimaev", 2.787], ["*Onyx Black", 2.505], ["Ult Fighting", 2.265], ["Gold Adesanya", 1.952], ["Ultimate Ult", 1.672], ["C. Oliveira", 1.324], ["A. Pantoja", 1]] },
  { id: 'm_ionicdryer', face: 'ionicdryer', box: 'teal', hue: 0, price: 1, ru: 'Ветер в голове', en: 'Blown Away',
    mono: [["*Black", 5.637], ["Plumbus", 2.292], ["*Onyx Black", 1.997], ["Simpsonic", 1.669], ["Scorchwing", 1.562], ["Catwalk", 1.333], ["Wet Styling", 1.166], ["Ace Machine", 1]] },
  { id: 'm_lovepotion', face: 'lovepotion', box: 'red', hue: 318, price: 1, ru: 'Приворот', en: 'Love Buzz',
    mono: [["*Black", 6.244], ["Durov Duck", 3.082], ["Espresso", 2.788], ["No Signal", 2.449], ["Cherry Wine", 2.041], ["*Onyx Black", 1.836], ["White Ink", 1.714], ["Juliet", 1.505], ["Starry Night", 1.256], ["Copper Sulfate", 1]] },
  { id: 'm_crystalball', face: 'crystalball', box: 'plum', hue: 0, price: 1, ru: 'Как в воду глядел', en: 'Crystal Clear',
    mono: [["*Black", 7.505], ["Incubus", 2.672], ["Druid Circle", 2.048], ["*Onyx Black", 1.829], ["Femme Fatale", 1.727], ["Broken Heart", 1.365], ["Crash Test", 1]] },
  { id: 'm_valentinebox', face: 'valentinebox', box: 'red', hue: 325, price: 1, ru: 'Валентинка', en: 'Be Mine',
    mono: [["*Black", 6.453], ["Toncoin", 3.442], ["Hitman", 2.868], ["Resistance", 2.343], ["*Onyx Black", 2.055], ["Vampire", 1.911], ["Snow Queen", 1.791], ["Kitten", 1.457], ["Lavender", 1.242], ["Fuse Box", 1]] },
  { id: 'm_recordplayer', face: 'recordplayer', box: 'noir', hue: 0, price: 1, ru: 'Сменить пластинку', en: 'For the Record',
    mono: [["*Black", 7.207], ["Sunset Beach", 5.005], ["Iceberg", 4.004], ["*Onyx Black", 3.003], ["High-End", 2.452], ["Hellfire", 2.202], ["Pink Chrome", 1.942], ["Misfits", 1.663], ["Golden Blues", 1.301], ["Blueberry Hill", 1]] },
  { id: 'm_sleighbell', face: 'sleighbell', box: 'red', hue: 0, price: 1, ru: 'Готовь сани летом', en: 'Sleigh It',
    mono: [["*Black", 7.379], ["Holy Grenade", 6.594], ["Stuart", 4.548], ["Disco Blast", 3.425], ["Stellar Map", 2.953], ["Soap Bubble", 2.605], ["*Onyx Black", 2.142], ["Dracula", 1.713], ["Confetti", 1.358], ["Argentum", 1]] },
  { id: 'm_skullflower', face: 'skullflower', box: 'red', hue: 110, price: 1, ru: 'Это ещё цветочки', en: 'Dead Pretty',
    mono: [["*Black", 8.105], ["Ghost Rider", 7.395], ["Frozen Violet", 6.149], ["Vector", 4.192], ["Black Cat", 3.581], ["*Onyx Black", 2.235], ["Sand Goldbud", 1.952], ["Leopard", 1.8], ["Tim Burton", 1.529], ["Joyful Duck", 1.23], ["Early Green", 1]] },
  { id: 'm_flyingbroom', face: 'flyingbroom', box: 'plum', hue: 0, price: 1, ru: 'Подмётано', en: 'Broom for Improvement',
    mono: [["*Black", 6.721], ["*Onyx Black", 2.92], ["Hufflepuff", 2.71], ["Sub-Zero", 1.762], ["Nimbus", 1.572], ["Magic Mop", 1.301], ["Dusk Duster", 1]] },
  { id: 'm_madpumpkin', face: 'madpumpkin', box: 'red', hue: 28, price: 1, ru: 'Тыква в полночь', en: 'Pumpkin Spice',
    mono: [["*Black", 7.49], ["Dark Dipsy", 6.025], ["Creepy Po", 4.881], ["*Onyx Black", 3.796], ["The Joker", 2.278], ["Cheshire Cat", 2.104], ["Frostbite", 1.772], ["Squashbuckler", 1.589], ["Johnny Bravo", 1.417], ["Disco Ball", 1.188], ["Cucurbita", 1]] },
  { id: 'm_lovecandle', face: 'lovecandle', box: 'red', hue: 340, price: 1, ru: 'Горю желанием', en: 'Old Flame',
    mono: [["Blood Burner", 5.577], ["*Black", 5.131], ["Pure Lavender", 3.904], ["North Pole", 2.486], ["Vivid Foam", 2.175], ["*Onyx Black", 1.952], ["Cyberpunk", 1.673], ["Gothic Tears", 1.534], ["Vibrant Trio", 1.339], ["Afterglow", 1.154], ["Mykonos", 1]] },
  { id: 'm_berrybox', face: 'berrybox', box: 'red', hue: 350, price: 1, ru: 'Ягодка опять', en: 'Berry Nice',
    mono: [["*Black", 6.447], ["Luxury", 6.173], ["Sweet Star", 3.429], ["Noir", 2.606], ["Fresh", 2.401], ["Nature Box", 1.989], ["*Onyx Black", 1.708], ["Manga", 1.509], ["Eiffel 95", 1.235], ["Foraged", 1]] },
  { id: 'm_hangingstar', face: 'hangingstar', box: 'royal', hue: 0, price: 1, ru: 'Звезда на ниточке', en: 'Star Struck',
    mono: [["*Black", 10.353], ["Minion", 7.194], ["Patrick", 4.964], ["Super Star", 4.029], ["Pajamas", 3.597], ["Snowman", 2.878], ["*Onyx Black", 2.518], ["Comrade", 2.374], ["Azure Lagoon", 2.014], ["Advice Dog", 1.583], ["Flame Boy", 1.339], ["Fusion", 1]] },
  { id: 'm_joyfulbundle', face: 'joyfulbundle', box: 'teal', hue: 0, price: 1, ru: 'Полные штаны радости', en: 'Bundle of Joy',
    mono: [["*Black", 3.857], ["Neko Love", 3.014], ["Bull Run", 2.166], ["Love Letter", 1.964], ["*Onyx Black", 1.699], ["Silver", 1.543], ["Teddy Bears", 1.355], ["Mia Bunny", 1.157], ["Axolotl Sven", 1.051], [null, 0.8], [null, 0.6], [null, 0.4], [null, 0.2]] },
  { id: 'm_bunnymuffin', face: 'bunnymuffin', box: 'pearl', hue: 40, price: 1, ru: 'С пылу с жару', en: 'Muffin to Lose',
    mono: [["*Black", 5.442], ["Froggy", 4.788], ["Airy Souffle", 4.164], ["Snowman", 3.742], ["Diamond", 3.213], ["Droplet", 2.776], ["Little Sister", 2.336], ["Gothic", 2.221], ["Iceberry", 1.915], ["*Onyx Black", 1.797], ["Meow Meow", 1.672], ["Orchid", 1.522], ["Frosted", 1.312], ["Silent Film", 1.167], ["Sour Drop", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_sakuraflower', face: 'sakuraflower', box: 'pearl', hue: 0, price: 1, ru: 'Цвет сезона', en: 'Petal to the Metal',
    mono: [["*Black", 20.216], ["Sakura", 6.605], ["Dark Loader", 5.285], ["Luminosia", 4.65], ["Sunflower", 3.966], ["Dog Flower", 2.88], ["*Onyx Black", 2.83], ["Silveria", 1.915], ["Allamanda", 1]] },
  { id: 'm_evileye', face: 'evileye', box: 'teal', hue: 30, price: 1, ru: 'Глаз-алмаз', en: 'Eye Candy',
    mono: [["*Black", 9.943], ["*Onyx Black", 2.699], ["Ice Sight", 2.129], ["Morphing", 1.989], ["Tesla Coil", 1.285], ["Do Not Disturb", 1.136], ["Baltic Amber", 1]] },
  { id: 'm_jollychimp', face: 'jollychimp', box: 'red', hue: 25, price: 1, ru: 'Мартышкин труд', en: 'Monkey Business',
    mono: [["*Black", 7.95], ["Golden Monkey", 6.187], ["Tired Primate", 3.731], ["Chimpool", 3.5], ["Bank Robber", 2.784], ["*Onyx Black", 1.908], ["Olympia", 1.87], ["Gravity Bangs", 1.667], ["Chimp Imp", 1.431], ["Alarm Ape", 1.217], ["Bellboy", 1]] },
  { id: 'm_snowglobe', face: 'snowglobe', box: 'teal', hue: 0, price: 1, ru: 'Буря в стакане', en: 'Shake It Up',
    mono: [["*Black", 6.467], ["Pepe Frost", 5.235], ["Piggy Bank", 2.987], ["*Onyx Black", 2.386], ["House of Cards", 2.071], ["Winter", 1.811], ["Party Cat", 1.417], ["Midas Manor", 1.189], ["Inversion", 1]] },
  { id: 'm_lushbouquet', face: 'lushbouquet', box: 'red', hue: 325, price: 1, ru: 'Букет чувств', en: 'Flower Power',
    mono: [["*Black", 4.889], ["Wildfire", 3.888], ["Chamomile", 3.411], ["Butterflies", 2.619], ["Silvershade", 2.251], ["*Onyx Black", 2.074], ["Cable Mess", 1.899], ["Happy Toys", 1.752], ["Artichoke", 1.47], ["Dandelions", 1.356], ["Lobsters", 1.159], ["Crocodile", 1.092], ["Cabbage", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_snowmittens', face: 'snowmittens', box: 'teal', hue: 10, price: 1, ru: 'Ежовые рукавицы', en: 'Hand in Glove',
    mono: [["*Black", 6.773], ["*Onyx Black", 3.034], ["Kitten-Mittens", 2.707], ["Fortune", 2.453], ["Frost Fingers", 2.092], ["Telegram", 1.923], ["Blizzard", 1.587], ["Dinosaurs", 1.281], ["Gold Thread", 1]] },
  { id: 'm_eternalcandle', face: 'eternalcandle', box: 'noir', hue: 0, price: 1, ru: 'Игра стоит свеч', en: 'Worth the Candle',
    mono: [["*Black", 6.504], ["Silver Spark", 5.304], ["*Onyx Black", 2.867], ["Baphomet", 2.609], ["Satin Bow", 2.174], ["Proposal", 1.765], ["Pinstripe", 1.401], ["Cherry Burn", 1.192], ["Blue Steel", 1]] },
  { id: 'm_inputkey', face: 'inputkey', box: 'black', hue: 0, price: 1, ru: 'Нажми на кнопку', en: 'Key to Success',
    mono: [["*Black", 8.875], ["Submit Button", 4.438], ["*Onyx Black", 3.686], ["Love Button", 3.116], ["X-Ray", 2.833], ["Black Hole", 2.311], ["Ban Hammer", 2.081], ["Snoop Dogg", 1.822], ["Joker", 1.662], ["Blockchain", 1.275], ["Countdown", 1]] },
  { id: 'm_lightsword', face: 'lightsword', box: 'royal', hue: 0, price: 1, ru: 'Обоюдоострый', en: 'Cutting Edge',
    mono: [["Jedi Luke", 4.455], ["Steve", 4], ["Master Yoda", 3.645], ["Doom Slayer", 3.182], ["*Onyx Black", 2.517], ["Love Samurai", 1.515], ["Police Droid", 1.273], ["Crystal Queen", 1.211], ["Sensei", 1.073], ["Gaslight", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_santahat', face: 'santahat', box: 'red', hue: 0, price: 1, ru: 'В хорошем списке', en: 'Nice List',
    mono: [["*Black", 7.435], ["Sweet Cane", 6.506], ["Let It Go", 3.594], ["Fireball", 3.23], ["Creamy", 2.973], ["*Onyx Black", 2.509], ["Lollipop", 1.626], ["Bubbly", 1.321], ["Aurora Borealis", 1]] },
  { id: 'm_spyagaric', face: 'spyagaric', box: 'red', hue: 350, price: 1, ru: 'Грибной дождь', en: 'Shroom Service',
    mono: [["*Black", 7.959], ["Nosferatu", 6.468], ["Radiance", 4.975], ["Amour Touch", 3.085], ["Acid Trip", 2.682], ["*Onyx Black", 2.584], ["Pepe Mania", 2.184], ["Ghost Jelly", 1.89], ["Zebra Cap", 1.629], ["RoboCap", 1.443], ["D’oh! Shroom", 1.194], ["Camo", 1]] },
  { id: 'm_bowtie', face: 'bowtie', box: 'plum', hue: 0, price: 1, ru: 'При параде', en: 'Fit to Be Tied',
    mono: [["*Black", 13.889], ["Batwing", 8.227], ["Firefly", 5.784], ["Dracarys", 5.395], ["Velvet Gold", 4.816], ["*Onyx Black", 4.137], ["Dark Lord", 3.111], ["Baby Yoda", 2.563], ["Spider Sense", 1.989], ["Union Jack", 1.528], ["Mistletoe", 1]] },
  { id: 'm_faithamulet', face: 'faithamulet', box: 'noir', hue: 0, price: 1, ru: 'Вера, надежда', en: 'Leap of Faith',
    mono: [["*Black", 6.435], ["Ocean Glass", 2.636], ["*Onyx Black", 1.994], ["Golden Lace", 1.792], ["Ruby Drop", 1.488], ["Lightwoven", 1.263], ["Luminous", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_libertyfigure', face: 'libertyfigure', box: 'teal', hue: 320, price: 1, ru: 'Воля вольная', en: 'Taking Liberties',
    mono: [["*Black", 7.108], ["iFather", 3.703], ["Marilyn", 2.769], ["*Onyx Black", 2.127], ["Rose Quartz", 1.604], ["Aquamarine", 1.296], ["Earhart", 1]] },
  { id: 'm_snoopdogg', face: 'snoopdogg', box: 'black', hue: 0, price: 1, ru: 'Собаку съел', en: 'Top Dog',
    mono: [["*Black", 6.022], ["Goldizzle", 3.054], ["King Snoop", 2.146], ["*Onyx Black", 1.954], ["Sapphire", 1.354], ["Black Gold", 1.203], ["Club Dawg", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_springbasket', face: 'springbasket', box: 'red', hue: 110, price: 1, ru: 'Все яйца в корзине', en: 'Basket Case',
    mono: [["*Black", 5.735], ["Fire Fox", 3.402], ["Bastet", 2.66], ["*Onyx Black", 2.222], ["Pudel Lux", 1.947], ["Magician", 1.733], ["Midas Bunny", 1.489], ["Chihuahua", 1.383], ["Dom Pingouin", 1.195], ["Daisy Skunk", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_surgeboard', face: 'surgeboard', box: 'teal', hue: 0, price: 1, ru: 'На волне', en: 'Making Waves',
    mono: [["*Black", 7.191], ["Bitcoin", 5.907], ["Duke", 4.44], ["*Onyx Black", 2.218], ["Golden Siren", 2.046], ["Divinity", 1.64], ["Onyx Gold", 1.349], ["Celestial", 1]] },
  { id: 'm_cloverpin', face: 'cloverpin', box: 'red', hue: 115, price: 1, ru: 'На удачу', en: 'Luck of the Draw',
    mono: [["*Black", 7.726], ["Kelly Green", 4.859], ["Sakura", 2.8], ["*Onyx Black", 2.079], ["Verdant Plaid", 1.6], ["Ruby Clover", 1.314], ["Berry Waffle", 1]] },
  { id: 'm_cookieheart', face: 'cookieheart', box: 'red', hue: 20, price: 1, ru: 'Сладкая парочка', en: 'Smart Cookie',
    mono: [["*Black", 5.694], ["Nyam Cat", 4.152], ["Lucky Charm", 3.009], ["Superstar", 2.358], ["Bloodlust", 2.076], ["*Onyx Black", 1.637], ["Red Rose", 1.542], ["Toasted", 1.305], ["Red Apple", 1.151], ["Fairy Tale", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_deskcalendar', face: 'deskcalendar', box: 'royal', hue: 0, price: 1, ru: 'День в день', en: 'Save the Date',
    mono: [["*Black", 6.938], ["TON Core", 6.203], ["Loki’s Day", 5.502], ["Óðinsdagr", 4.976], ["Frjádagr", 3.529], ["Pepe Plans", 3.16], ["Count Dracula", 2.727], ["First Date", 2.392], ["Þórsdagr", 2.033], ["Royal Flush", 1.819], ["Mánadagr", 1.663], ["*Onyx Black", 1.658], ["July", 1.316], ["Blue Sky", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_gingercookie', face: 'gingercookie', box: 'red', hue: 22, price: 1, ru: 'Пряник без кнута', en: 'Tough Cookie',
    mono: [["*Black", 6.446], ["Frostbite", 5.257], ["Telegram", 3.666], ["Rose Gold", 3.129], ["Eve", 2.879], ["*Onyx Black", 2.501], ["Snowman", 2.309], ["Sugar Star", 1.94], ["Santa Claus", 1.726], ["Cooking...", 1.478], ["Berry Button", 1.25], ["Mint Fringe", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_moussecake', face: 'moussecake', box: 'pearl', hue: 0, price: 1, ru: 'Вишенка на торте', en: 'Piece of Cake',
    mono: [["*Black", 6.634], ["Still Alive", 5.308], ["Hollow Night", 2.943], ["Crypto Chips", 2.801], ["Monster Cake", 2.186], ["Romance", 1.881], ["*Onyx Black", 1.809], ["Velvet Crown", 1.486], ["Gemstones", 1.242], ["Ice Cream", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_prettyposy', face: 'prettyposy', box: 'pearl', hue: 290, price: 1, ru: 'Цветы жизни', en: 'Full Bloom',
    mono: [["*Black", 6.362], ["Aubergines", 3.924], ["Teddy Luxe", 3.165], ["Lotus Pay", 2.803], ["Payday", 2.635], ["Semki", 2.226], ["Fresh Cash", 1.844], ["*Onyx Black", 1.578], ["Croissant", 1.481], ["Sea Shanty", 1.233], ["Art Therapy", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_restlessjar', face: 'restlessjar', box: 'teal', hue: 45, price: 1, ru: 'Банка с сюрпризом', en: 'Jar of Nerves',
    mono: [["*Black", 6.207], ["Kittens", 5.767], ["Utya Duck", 5.015], ["Gift Holder", 3.813], ["Piggy Bank", 2.615], ["*Onyx Black", 2.505], ["Frundles", 2.157], ["Cold Mint", 1.852], ["Happy Pills", 1.493], ["Silver Moths", 1.275], ["Aquarium", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_swagbag', face: 'swagbag', box: 'red', hue: 265, price: 1, ru: 'Не с пустыми руками', en: 'Bagged It',
    mono: [["*Black", 5.692], ["Missionary", 4.306], ["Happy Herbs", 3.66], ["*Onyx Black", 2.906], ["Cashback", 2.691], ["Gin & Jewels", 2.26], ["Bulk Order", 1.83], ["Darkness", 1.533], ["Leopard", 1.362], ["Golden Nugs", 1.178], ["Muffins", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_timelessbook', face: 'timelessbook', box: 'noir', hue: 0, price: 1, ru: 'За семью печатями', en: 'By the Book',
    mono: [["*Black", 8.377], ["Rebel Dog", 7.28], ["Token Vault", 6.617], ["Tom’s Diary", 5.109], ["Evidence", 3.831], ["*Onyx Black", 2.866], ["Love Story", 1.876], ["Monster Book", 1.723], ["Ice Nine", 1.388], ["Dragon Age", 1.19], ["Academic", 1]] },
  { id: 'm_winterwreath', face: 'winterwreath', box: 'red', hue: 118, price: 1, ru: 'На лаврах', en: 'Wreath of Fresh Air',
    mono: [["*Black", 7.778], ["Festive Pepe", 6.11], ["Telegram", 4.411], ["Snowman", 2.722], ["*Onyx Black", 2.343], ["Neon Sign", 1.833], ["Happy Santa", 1.589], ["Butterfly", 1.416], ["Seashell", 1.198], ["Barbie Core", 1]] },
  { id: 'm_witchhat', face: 'witchhat', box: 'plum', hue: 0, price: 1, ru: 'Дело тёмное', en: 'Which Witch',
    mono: [["*Black", 7.273], ["Phantom", 4.967], ["Arctic", 2.98], ["*Onyx Black", 2.591], ["Cherub", 2.208], ["Dark Side", 1.921], ["Black Magic", 1.753], ["Freyja", 1.544], ["Hat Shot", 1.369], ["Little Wizard", 1.189], ["Ethereal", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_bdaycandle', face: 'bdaycandle', box: 'red', hue: 320, price: 1, ru: 'Загадай и задуй', en: 'Make a Wish',
    mono: [["*Black", 4.987], ["On Fire", 4.188], ["Happy Meows", 3.796], ["Winter Fun", 2.5], ["Purr Magic", 2.356], ["Bubbly", 2.08], ["*Onyx Black", 1.702], ["Stay Cool", 1.334], ["Small Gifts", 1.196], ["Princess", 1.101], ["Bright Side", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_bigyear', face: 'bigyear', box: 'noir', hue: 0, price: 1, ru: 'С новым счастьем', en: 'Year We Go',
    mono: [["*Black", 6.879], ["Cyberpunk", 3.255], ["*Onyx Black", 2.489], ["Pavel Durov", 1.969], ["Cheshire Cat", 1.546], ["Gold Mine", 1.266], ["Picasso", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_candycane', face: 'candycane', box: 'red', hue: 0, price: 1, ru: 'Сладкий крюк', en: 'Raising Cane',
    mono: [["*Black", 6.247], ["Designer", 2.706], ["*Onyx Black", 1.796], ["Grinch", 1.647], ["Goldium", 1.347], ["Cherry Charm", 1.138], ["Blue Bliss", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_chillflame', face: 'chillflame', box: 'teal', hue: 0, price: 1, ru: 'Лёд и пламя', en: 'Cool Burn',
    mono: [["*Black", 5.864], ["Eye of Sauron", 2.581], ["*Onyx Black", 1.826], ["Pixel Art", 1.263], ["Skyrim", 1.119], ["Carousel", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_freshsocks', face: 'freshsocks', box: 'teal', hue: 25, price: 1, ru: 'Левой пяткой', en: 'Sock It to Me',
    mono: [["*Black", 5.477], ["Mad Scientist", 3.441], ["Spike", 2.524], ["*Onyx Black", 1.932], ["Billie Jean", 1.738], ["Adventure", 1.418], ["Dark Power", 1.286], ["Foundation", 1.137], ["Barry Allen", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_happybrownie', face: 'happybrownie', box: 'red', hue: 16, price: 1, ru: 'Сладкая жизнь', en: 'Brownie Points',
    mono: [["*Black", 5.824], ["Cat Scat", 2.985], ["Kawaii", 1.987], ["*Onyx Black", 1.877], ["Holy Shit", 1.588], ["Golgothan", 1.323], ["Raphael", 1.167], ["Cactus", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_hexpot', face: 'hexpot', box: 'red', hue: 100, price: 1, ru: 'Каша из топора', en: 'Pot Stirrer',
    mono: [["*Black", 6.699], ["Pikabrew", 3.514], ["Amortentia", 2.894], ["*Onyx Black", 2.6], ["Holiday Spirit", 1.998], ["Beholder", 1.827], ["Fire Storm", 1.538], ["Gummy Worm", 1.255], ["Blue Inferno", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_holidaydrink', face: 'holidaydrink', box: 'red', hue: 345, price: 1, ru: 'По усам текло', en: 'Good Spirits',
    mono: [["*Black", 6.264], ["Gold Dust", 5.517], ["Honolulu", 3.663], ["Fish Basket", 2.251], ["*Onyx Black", 1.816], ["Mr. Freeze", 1.379], ["Ogre Latte", 1.149], ["Apple Mousse", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_homemadecake', face: 'homemadecake', box: 'pearl', hue: 20, price: 1, ru: 'Как у бабушки', en: 'Take the Cake',
    mono: [["*Black", 5.098], ["Cherry Kiss", 4.83], ["Interstellar", 3.923], ["Fire Blast", 3.141], ["Volcano", 2.552], ["Naughty", 2.257], ["Telegram", 2.173], ["Candy Cane", 1.842], ["*Onyx Black", 1.636], ["Valentine", 1.573], ["Sugar Bows", 1.357], ["Frosty Mocha", 1.178], ["Paradise", 1.086], ["Cream Dream", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_hypnolollipop', face: 'hypnolollipop', box: 'red', hue: 290, price: 1, ru: 'Глаза в кучку', en: 'Sweet Trance',
    mono: [["*Black", 6.159], ["Shirtless", 2.781], ["*Onyx Black", 2.456], ["Telegram", 2.252], ["Amphibian", 1.801], ["Ginger Man", 1.695], ["Cinematic", 1.42], ["Moon Candy", 1.208], ["Dark Side", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_icecream', face: 'icecream', box: 'pearl', hue: 310, price: 1, ru: 'Тает во рту', en: 'The Inside Scoop',
    mono: [["*Black", 5.755], ["Golden Drake", 5.24], ["Resistance", 4.145], ["*Onyx Black", 1.825], ["Divine Justice", 1.551], ["Cupid Aim", 1.268], ["Bubbles", 1.128], ["Berry Split", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_jackinthebox', face: 'jackinthebox', box: 'plum', hue: 0, price: 1, ru: 'Чёртик из табакерки', en: 'Pop Goes the Prize',
    mono: [["*Black", 5.699], ["Sponge Box", 4.357], ["Cat House", 3.712], ["Shy Pepe", 2.941], ["Money Safe", 2.484], ["Haunted House", 2.284], ["*Onyx Black", 1.907], ["Pennywise", 1.698], ["Toasted", 1.52], ["Maneki Neko", 1.369], ["Splash", 1.176], ["Super Block", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_jesterhat', face: 'jesterhat', box: 'red', hue: 265, price: 1, ru: 'Шут с ним', en: 'Jest for Fun',
    mono: [["*Black", 7.23], ["Pepe Hop", 6.081], ["Ghost", 4.73], ["Wanna Play?", 3.514], ["Neon White", 2.703], ["*Onyx Black", 2.428], ["Arlequin", 2.297], ["Neon Night", 2.027], ["Sketchy", 1.638], ["Marshmallow", 1.336], ["Forest Stream", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_lolpop', face: 'lolpop', box: 'red', hue: 330, price: 1, ru: 'Сделать конфетку', en: 'Sucker Punch',
    mono: [["*Black", 6.127], ["Mortal Sin", 2.394], ["*Onyx Black", 1.799], ["Blood Ember", 1.637], ["Andromeda", 1.338], ["Glowstick", 1.185], ["Choco Pop", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_moneypot', face: 'moneypot', box: 'red', hue: 110, price: 1, ru: 'Куры не клюют', en: 'Crock of Gold',
    mono: [["*Black", 6.258], ["Conspiracy", 3.477], ["Pax Romana", 2.968], ["Mouse Hunt", 2.452], ["*Onyx Black", 2.065], ["Kitsune", 1.745], ["Ammunition", 1.671], ["Leprechaun", 1.381], ["Aquarium", 1.194], ["Broadside", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_moodpack', face: 'moodpack', box: 'teal', hue: 0, price: 1, ru: 'Семь пятниц', en: 'Mood Swings',
    mono: [["*Black", 5.993], ["Net Worth", 4.996], ["Battle Royale", 2.875], ["Rare Drop", 2.472], ["*Onyx Black", 2.092], ["Bank Vault", 1.805], ["Infernal Goat", 1.697], ["Void Beast", 1.373], ["Goth Gir", 1.175], ["Aquarium", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_partysparkler', face: 'partysparkler', box: 'noir', hue: 0, price: 1, ru: 'С огоньком', en: 'Bright Spark',
    mono: [["*Black", 6.688], ["Bitcoin", 5.54], ["Premium", 2.702], ["*Onyx Black", 2.268], ["La Bomba", 1.899], ["Mad Chemist", 1.804], ["Privacy", 1.522], ["Crystal", 1.268], ["Azurite", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_petsnake', face: 'petsnake', box: 'red', hue: 95, price: 1, ru: 'Змей-искуситель', en: 'Hiss Story',
    mono: [["*Black", 5.987], ["Domination", 4.552], ["Dragon", 3.332], ["Spooky", 2.967], ["Dracula", 2.361], ["*Onyx Black", 2], ["Banana", 1.74], ["Pure Gold", 1.574], ["Pink Leo", 1.337], ["Durov’s Cap", 1.165], ["Wiggly", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_poolfloat', face: 'poolfloat', box: 'teal', hue: 350, price: 1, ru: 'На плаву', en: 'Float On',
    mono: [["*Black", 6.082], ["Pool Pepe", 4.282], ["*Onyx Black", 1.794], ["Nessie", 1.451], ["Disco", 1.179], ["Khokhloma", 1.014], [null, 0.4], [null, 0.2]] },
  { id: 'm_spicedwine', face: 'spicedwine', box: 'red', hue: 340, price: 1, ru: 'Истина в вине', en: 'Mulled Over',
    mono: [["*Black", 5.422], ["Magenta Mist", 3.372], ["Taurus-tini", 2.41], ["*Onyx Black", 2.107], ["Purplexed", 1.795], ["Blue Burn", 1.639], ["Vin Virgo", 1.53], ["Cancer Collins", 1.298], ["Hazmat", 1.145], ["Birthday Parfait", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_starnotepad', face: 'starnotepad', box: 'royal', hue: 0, price: 1, ru: 'На заметку', en: 'Noted',
    mono: [["*Black", 7.217], ["North Pole", 6.337], ["Pepe Diary", 5.952], ["Alien Script", 4.436], ["Trade Ledger", 3.601], ["Death Note", 3.169], ["*Onyx Black", 2.497], ["Snow White", 2.228], ["Snow Globe", 1.905], ["Inferno", 1.608], ["Color Switch", 1.305], ["Daybook", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_stellarrocket', face: 'stellarrocket', box: 'royal', hue: 0, price: 1, ru: 'Поехали!', en: 'Rocket Science',
    mono: [["*Black", 7.05], ["To The Moon", 4.173], ["Space Veggie", 3.515], ["Soap Bubbles", 2.136], ["*Onyx Black", 1.994], ["Mega Death", 1.692], ["Planet Express", 1.386], ["Banana", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_tamagadget', face: 'tamagadget', box: 'teal', hue: 320, price: 1, ru: 'Не забудь покормить', en: 'Pixel Pet',
    mono: [["*Black", 6.149], ["Nyan Cat", 5], ["Furby", 4.16], ["Heartbeat", 3.472], ["Portal", 3.183], ["Nokia 3310", 2.729], ["*Onyx Black", 2.417], ["Puck Man", 2.219], ["R2D2", 1.736], ["Alien Attack", 1.667], ["Mecha Fight", 1.389], ["Bondi Blue", 1.181], ["Amber", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_victorymedal', face: 'victorymedal', box: 'noir', hue: 0, price: 1, ru: 'Грудь в медалях', en: 'Worth a Medal',
    mono: [["*Black", 7.539], ["Gem Holder", 5.729], ["Good Boy", 4.973], ["Master Of Luck", 3.776], ["Crown of Grace", 2.549], ["*Onyx Black", 2.38], ["Grandmaster", 1.69], ["Dealmaker", 1.284], ["Candy King", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_xmasstocking', face: 'xmasstocking', box: 'red', hue: 0, price: 1, ru: 'Набить чулок', en: 'Stocking Up',
    mono: [["*Black", 5.404], ["Morgenstern", 4.085], ["*Onyx Black", 1.69], ["Emo Love", 1.517], ["Gold Mine", 1.268], ["Abandoned", 1.128], ["Circus", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_lunarsnake', face: 'lunarsnake', box: 'teal', hue: 10, price: 1, ru: 'Новый виток', en: 'Full Circle',
    mono: [["*Black", 5.393], ["Synthwave", 4.225], ["Dragon Ball", 3.244], ["Arctic Viper", 1.803], ["*Onyx Black", 1.686], ["Soul Eater", 1.408], ["Ender Snake", 1.268], ["Diamondback", 1.127], ["Blue Boa", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_snakebox', face: 'snakebox', box: 'red', hue: 100, price: 1, ru: 'Ящик Пандоры', en: 'Snake It Easy',
    mono: [["*Black", 5.423], ["Love Naga", 3.944], ["Claw Crane", 2.676], ["Jackbox", 2.068], ["Aquarium", 1.831], ["*Onyx Black", 1.618], ["Gummy Worms", 1.518], ["Snake Wok", 1.239], ["Berry Box", 1.125], ["Copper", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_vicecream', face: 'vicecream', box: 'pearl', hue: 300, price: 1, ru: 'Маленькие слабости', en: 'Vice Versa',
    mono: [["*Black", 5.577], ["*Onyx Black", 1.662], ["Love Glazed", 1.263], ["Tralashark", 1.069], ["Chilly Bones", 1], [null, 0.4], [null, 0.2]] },
  { id: 'm_whipcupcake', face: 'whipcupcake', box: 'pearl', hue: 20, price: 1, ru: 'Сливки общества', en: 'Whip It Up',
    mono: [["*Black", 5.602], ["Maneki Neko", 2.57], ["*Onyx Black", 1.627], ["Cream Scream", 1.476], ["Jolly Roger", 1.283], ["Fast Charge", 1.133], ["Cloud Nine", 1], [null, 0.4], [null, 0.2]] }
];
const CASES = [
  { id: 'daily', face: 'easteregg', box: 'pearl', hue: 0, price: 0, en: 'Bare Minimum', ru: 'Чем богаты', den: 'Free once a week: Stars or an NFT.', dru: 'Бесплатно раз в неделю: звёзды или NFT.' }
].concat([
  ['petsnake', 300, 'red', 105, 'Змею пригрел', 'Snake Eyes'],
  ['instantramen', 350, 'red', 0, 'Лапша на уши', 'Send Noodles'],
  ['moneypot', 400, 'black', 0, 'Горшочек, вари!', 'Pot Luck'],
  ['surgeboard', 450, 'teal', 0, 'Сухим из воды', 'High and Dry'],
  ['spyagaric', 500, 'red', 340, 'Грибное место', 'Fungi to Be With'],
  ['lightsword', 550, 'royal', 0, 'Гром среди ясного неба', 'Out of the Blue'],
  ['evileye', 600, 'teal', 40, 'Видели глаза', 'Eye Told You So'],
  ['tophat', 650, 'black', 0, 'Кролик из шляпы', 'Hat Trick'],
  ['flyingbroom', 700, 'red', 265, 'Новая метла', 'Clean Sweep'],
  ['lovecandle', 750, 'plum', 0, 'Свет клином сошёлся', 'Shot in the Dark'],
  ['recordplayer', 800, 'pearl', 0, 'Заезженная пластинка', 'Broken Record'],
  ['crystalball', 850, 'teal', 85, 'Вилами по воде', 'Crystal Unclear'],
  ['lovepotion', 900, 'red', 318, 'Любовь зла', 'Love at First Sip'],
  ['ufcstrike', 1000, 'black', 0, 'Ниже пояса', 'Low Blow'],
  ['rarebird', 1100, 'teal', 320, 'Синица в руках', 'Bird in the Hand'],
  ['skystilettos', 1200, 'pearl', 300, 'Под каблуком', 'Well-Heeled'],
  ['electricskull', 1300, 'red', 210, 'Зуб даю', 'Skull Issue'],
  ['genielamp', 1500, 'teal', 62, 'Губу раскатал', 'Wishful Thinking'],
  ['diamondring', 1600, 'pearl', 190, 'Окольцованный', 'Put a Ring on It'],
  ['vintagecigar', 1800, 'red', 14, 'Дым коромыслом', 'Close, No Cigar'],
  ['swisswatch', 2000, 'noir', 0, 'Время деньги', 'About Time', ['Full Tint', 2.075]],
  ['voodoodoll', 2200, 'plum', 0, 'Как на иголках', 'Pins and Needles'],
  ['kissedfrog', 2500, 'red', 118, 'Жаба душит', 'Toadally Rich', ['Prince Ribbit', 2.262]],
  ['perfumebottle', 3500, 'royal', 0, 'Деньги не пахнут', 'Smells Like Money'],
  ['minioscar', 4000, 'noir', 0, 'Оскар за терпение', 'Oscar Material'],
  ['nailbracelet', 6000, 'plum', 0, 'Гвоздь программы', 'Nailed It', ['Diamond', 2.58]],
  ['astralshard', 7000, 'royal', 0, 'Звёзд с неба', 'Reach for the Stars', ['Dark Soul', 2.205]],
  ['durovsglasses', 7500, 'red', 325, 'Розовые очки', 'Rose-Tinted Luck', ['Splinter Cell', 2.063]],
  ['durovscap', 8420, 'noir', 0, 'Дело в шляпе', 'No Cap'],
  ['heroichelmet', 8000, 'royal', 0, 'Ахиллесова пята', 'Achilles’ Heel', ['Gladiator', 3.182]],
  ['preciouspeach', 11000, 'plum', 0, 'Не жизнь, а персик', 'Life’s a Peach', ['Cold Iron', 2.262]],
  ['scaredcat', 12000, 'black', 0, 'Кот в мешке', 'Cat in the Bag', ['Bubblegum', 2.7]],
  ['intelligencecup', 45000, 'royal', 0, 'Ума палата', 'Smart Money']
].map(([face, price, box, hue, ru, en, top]) => ({ id: face, face, price, box, hue, ru, en, top })), MONO, CHEAP);
const LOOKS = {
  plushpepe: "Hue Jester|Gummy Frog|Aqua Plush|Amalgam|Kung Fu Pepe|Two Face|Pink Latex|Puppy Pug|Steel Frog",
  intelligencecup: "Silver",
  algorithmcup: "Gold",
  heartlocket: "Royal Flush|Azure Gem|Toy Joy|Sakura|Trapped Heart|Glam Furry|Vampire|Hell Rise|Soulkeeper|Satoru|Waffle Maker|Synthwave",
  resistancedog: "Dracula|Geisha|Ultras|To The Moon|Sheikh|Supernova|Crypto Spirit|Netrunner",
  durovscap: "Nightshade|Negative|Macintosh|Classic|Bluebird|Bordeaux|Pinkie Cap|Pink Pop|Seabreeze|Sea Sunset|Bog Moss|Sepium",
  preciouspeach: "Neptune|Ripe Pink|Juicy Tones|Golden Shine|Soap Bubble|Sunset|Elegance|Morning Haze|Honey Gold|Iron Blush|Bright Amber|Bismuth",
  scaredcat: "Vapurr|Puss In Boots|Voodoo|Cat Nukem|Virus|Weedcat|Nyan Cat|Instacat|Torracat|Creeper|Purrlion|Pepe Paws",
  durovsglasses: "Cat Core",
  heroichelmet: "Desert Camo|Ancient Gold|Aegean Sea|Athena|Milk Legend|Hippotigris|Old Leather|Chieftain|Centurion|Hard Hat|Bengal Tiger|Phoenix",
  westsidesign: "Swag Droid|Undead|Green Slime|Woofee|The Hard Way|Ruby|Shadow Flex|Real Dog|Bible Of Love|Cheeky Puppy",
  lootbag: "Racing Stripes|Cargo Citron|Vertigo|Bleu Officier|Riviera|Cortado|Cherry Red|Tressage|Biscuit|Sunrise Bands|Soft Suede|Menthol",
  astralshard: "Sunstone|Bouquet|Citrine|Spinel|Emerald|Garnet|Ocean Jasper|Tourmaline|Sapphire|Moonlit|Tanzanite|Ruby Fuchsite",
  hoarsehorse: "My Pony|Charger|Detective|Expressionism|Incitatus|Totem|Metal Hoof|Carousel",
  nailbracelet: "Red Fang|Skyline|Shadow|Ultramarine|Pure Amber|X-Ray|Needle|Neon Tube|Explosive|Rusty Nail|Pencil|Rainbow Pills",
  mightyarm: "Poor Yorick|Snake Charmer|Iron Hook|Cat Power|Squeaker|Robocop|Popeye|Frankenstein|Knockout|Crab Crusher|T800|Salted Flex",
  iongem: "Color Drain|Himalaya|Blood Gem|Limestone|Honey Gold|Solarium|Nightstone|Tiberium|Time Stone|Sugilite|Sapphire|Princess Cut",
  minioscar: "Static|Catwoman|Amanita|Banana|Giraffe|Obsidian",
  artisanbrick: "Chocolate|Firestarter",
  lowrider: "Blaze|Let Me Ride|Chevy 1964|Speedboat|Deville 1968|Brown Sugar|Bass Drop|Malibu|Disco Rider|Lovemobile|Silver Angel|Neon Phantom",
  perfumebottle: "Millet Fields|Pure Essence|Juicy Bliss|Grape Splash|Azure Plum|Cotton Candy|Orchard Glow|Candy Luxe|Twilight Bliss|Serene Mist|Blush Petal|Glow Verde",
  gemsignet: "Helios|Green Beryl|Fleur De Mer|Amethyst|Ogre’s Kiss|Dark Violet|Elven Shade|Malibu Pink|Nuclear Core|Pink Quartz|Moonstone|Old Bronze",
  magicpotion: "Green Goo|The Blues|Pink Poultice|Warm Embrace|Saltwater|Agent Orange|Dark Side|Angry Amethyst|Liquid Death|Cold Night|Dimensional|Blue Lagoon",
  voodoodoll: "Vengeance|Pure Hatred|Malachite|Textile|Tan Gent|Painful Love|Electrician|Horror Movie|Rebel Spirit|Dark Side|Red Checker|Pain Train",
  kissedfrog: "Sky Leaper|Brownie|Toadberry|Peach|Frogwave|Lily Pond|Tide Pod|Cranberry|Sea Breeze|Banana Pox|Frogtart|Melon",
  sharptongue: "Tangy Coil|Morticia|Pepelicious|Cold Bite|Mystique|Sour Bite|Femme Fatale|Hypnotic|Vegan Snake|Hot Summer|Daring Kiss|Glossy Hot",
  swisswatch: "Gameboy|Pip-Boy|Helicopter|Bruce Wayne|Dr. Strange|Asteroid|Delorean|Memory Flash|The Grid|Cherry Time|Future Watch|Pink Cycle",
  vintagecigar: "Premium Blend|Red Devil|Blue Hue|Aquaviolet|Pink Tint|Mirror Finish|Pink Ghost|Purple Patron|Rose Wrapper|Blue Ghoul|Saturation|Rudolph",
  eternalrose: "Midnight Glow|Solar Flare|Sunset Jewel|Celestial Bud|Purple Bloom|Prism|Cobalt Magic|Mystic Frost|Lilac Relic|Jade Bloom|Twilight Mist|Gilded Petal",
  bondedring: "Line Art|Spectrum|Leopard|Eclipse|Rainbow Halo|Solid Magma|Zebra|Tiger Amulet|Duo Vision|Rainbow|Soap Bubbles|Kraken’s Grip",
  diamondring: "Hot Pink|Water Lily|Mint Candy|Quick Silver|Red Wedding|Bondi Blue|Rose Quartz|Arabian Night|Emerald|Aurora|Champagne|Topaz",
  nekohelmet: "Silver Surfer|Copper Alloy|Lime Juice|Caffeine|Shockwave|Solar Glare|Tokyo Sunset|Jade Breeze|Lagoon|Red Shift|Hothead|Nebula",
  signetring: "Platinum|Rose Gold|White Gold|Gold|Golden Pearl|Green Rose|Blue Gold|Blued Steel|Black Opal|Little Star|Onyx Demon|Yin-Yang",
  genielamp: "Gold Tarnish|Persian Dawn|Sahara|Chrome|Sunshine|Eternal Smoke|Enigma|Mystic Aura|Blueprint|Red Sketch|Lime Art|Bronze Dust",
  toybear: "Malibu|Carrot|Pink Cactus|Coral Reef|Cherry|Red Velvet|Pineapple|Blue Dandy|Peanut|Noir Et Rose|Viola Pansy|Purple Heart",
  electricskull: "Tangerine|Rose Quartz|Neon Green|Indigo Husk|Bone White|Solar Stone|Metal Shade|Deadman|Ruby Eyes|Herbal Glow|Zombie|Brass Fossil",
  skystilettos: "Eooxy|Queen Bee|Leopard|Machaon|Ladybug|Diaethria|Phantom Blush|Rendezvous|Poison Ivy|Graphium|Shining Star|Heliconius",
  khabibspapakha: "Long Curls|Silver Wings|Wise Elder|Stealth|Feared Beard|Chokha|Buffalo|Breakfast|Winged K|Winter|Magic Carpet|Thunder",
  blingbinky: "Bloodsucker|Bullet|Regent|Illuminati|Irish Kiss|Gem Seeker|Ice Pop|Shellfish|Marmalade|Abyss Binky|Red Bull|Rancho",
  rarebird: "Paradise|Crystal Swan|Noble Puffin|Pelican|Amber Toucan|Jade Jay|Azure Spark|Red Vulture|Copper Quack|Pigeon|The Emperor|Chickadee",
  cupidcharm: "Gemstones|Golden Grasp|Pink Zebra|Blood Gem|Bubbles|White Claws|Glamour|Soft Touch|Obsidian|Lorien|Ruby Whisper|Lindon",
  trappedheart: "Grey Ember|Purple Haze|Sandy Red|Meadow|Orange Blaze|Pink Twilight|Blue Whisper|Abyss Heart|Colorful Beats|Bejeweled|Patchwork|Undead Beat",
  ufcstrike: "I. Adesanya|J. Jones|I. Topuria|Classic Blue|Ufc 25 Blue|Classic Red|K. Chimaev|Ufc 30 Red|M. Dvalishvili|A. Volkanovski|S. O’malley|A. Pereira",
  ionicdryer: "Rad-Dry 9000|Tiger Wave|Music Player|Polka Dot|Air Purrifier|Savannah|Turbo Heat|Hot Bot|Zephyrus|Dry Wood|Barbiecore|Sound Wave",
  lovepotion: "Old Rum|Gold Rush|Formic Acid|Sea Salt|Starry Night|Sunset Serum|Sugar Ponies|Sour Cider|Fairy Pollen|Ocean Glow|Aerogel|Royal Spritz",
  snoopcigar: "The King|Puff Puff Pass|Bandana|Ruby Doobie|Old School|Dolla Rolla|Snoop Ring|Rasta|Jade Fade|Mirage|Herbalist|Lion King",
  crystalball: "Fuschia|Death Wish|Ghosted|Seeing Red|Martian|Prophet|Silver|Lady Death|Peridot|Deathquik|Red Skull|Fatal Error",
  valentinebox: "Red Velvet|Outline|Pop Art|White Gold|Gold Dust|Silver Blue|Choco Mint|Blue Suede|Prestige|Lavender|Green Apple|Christmas",
  recordplayer: "Inktober|Inverted|Jazz Bar|Barbie Rock|Sakura|Pink Noir|Velvet Draft|Gentle Soul|Chartreuse|Yellow Line|Maroon|Serenity",
  sleighbell: "Fairycore|Green Light|Truffle|Argentum|Bronze|Purple Gold|Raspberry|Sparkles|Copper Rose|Deep Echo|Candy Cloud|Satin Brass",
  skullflower: "Dewdrop|Royal Azure|Blue Iris|Azalea|White Rose|Carnation|Sunburst|Early Green|Wreath|Pink Caprice|Mystic|Peony",
  flyingbroom: "Bronze Dash|Tokyo Torch|Stealth Sweep|Dusk Duster|Rosy Rocket|Hextech|Pink Plume|Colorless|Warm Oak|Dark Pine|Yellowtail|Green Machine",
  luckylocket: "Mundial|Skeleton|Love Potion|Creepy Clown|Snapshot|Catacula|Twin Faces|Sea Shell",
  madpumpkin: "Golden Boy|Hollow Gold|Cucurbita|Joke-O’-Lantern|Green Grins|Unripe|Plutonium|Ha-Harvest|Copperfield|Flat Joke|Evil Grin|Watermelon",
  lovecandle: "Mulberry|Zen Garden|Ocean Breeze|Gray Smoke|Porcelain|Mykonos|Arabian Night|Celadon|Tropical Rain|Passion|Serenity|Coral Reef",
  berrybox: "Eiffel 95|Magenta|Purple Ribbon|Baubles|White Cocoa|Refraction|Ribbons|Paparazzi|Chillberry|Rgberry|Foraged|Iridescent",
  hangingstar: "Limonello|Glacier|Eggshell|Bubble Gum|Tropicana|Spotty|Fusion|Greench|Polka Dot|Red Dwarf|Sea Glass|Samurai",
  joyfulbundle: "Honey Bear|Prize Cake|Strawberry|Patchwork|Plush Panda|Charming|Safari|Watermelon|Ladypug|Biscuit|Rose Pink|Lovesick",
  tophat: "Black Raven|Maestro|Golden Ratio|Spectrum|Dreamwave|Purple Rain|Low Rider|Bull Baron|Huntsman|Blake|Chronos|Performer",
  bunnymuffin: "Latte|Cappuccino|Classic|Girlfriend|Opera Ghost|Dark Cherry|Bubble Gum|Matcha|Lava Cake|Cotton Candy|Red Alert|Macaron",
  jellybunny: "Chili Pepper|Red Hot|Ballistics Gel|Electric|Spooky|Smelly|Mushroom|First Bite|Zombie|Stiches|Commando|Tortoise",
  mythmask: "Wooden Smile|Horny|Marble David|Red Oni|Golden Moth|Tragic Face|Red Devil|Soft Bloom",
  sakuraflower: "Azure|Nectarium|Solivine|Lanceolata|Hawaii|Seraphina|Orchidra|Aubrieta|Ghostia|Sylvaris|Floravelle|Aster",
  evileye: "8 Ball|Grayscale|Blink|Do Not Disturb|Bloodshot|Succubus|Pale Palette|Dragonborn|Cybernetic|Green Lantern|Pink Eye|Radioactive",
  finepen: "Elastic|Silver Feather|Tender Rose|My Little Pen|Signature Scribe|Vibe Coder|Airbrush|Sultan’s Peacock",
  jinglebells: "Lithograph|Monochrome|Gamer Color|Cyber Glow|Pink Season|Pink Twilight|Glacier|Placeholder|Rose Gold|Crimson Steel|Soft Blush|White Gold",
  jollychimp: "Farm Girl|Bellboy|Tourist|Artist|Early Adopter|Coco Lime|Jungle Pop|Snow Yeti|Baby Kong|Patchwork|Clash Elixir|Howler",
  snowglobe: "Inversion|Caramel|Diamond|Amethyst|Garnet Dawn|Lost Color|Emerald|Green Villa|Midas Manor|Mango Lodge|Sea Whisper|Pyramid",
  lushbouquet: "Donuts|Harvest|Purple Lilac|Maple Leaves|Yarn Balls|Oak Crown|Crocodile|Cotton|Carrots|Sunflowers|Cabbage|Mandrake",
  snowmittens: "White Pear|Seafoam|Alpine Fern|Champagne|Lipstick|Sequoia|Heather|Anemone|The Riddler|Cherry|Sencha|Iceland",
  eternalcandle: "Two-Tone|Indiglow|Rainbow|Wolfsbane|Purple Wave|First Dawn|Spiced Apple|Half Moon|Frosted Glass|Cranberry|Jasmine|Blue Steel",
  inputkey: "Parking Lot|Swimming Pool|Coffee|V For Vegan|Ctrl+pi|Hashtag|Woodland|Raido Rune|Utya|Euro|Countdown|Hot Grill",
  lightsword: "Sensei|Lava Forge|Police Droid|Refraction|Polygon|Hoth Aurora|Crystal Queen|Windu|Duelist|Jedi Princess|Hyperdrive|Toy Blade",
  moonpendant: "Silver Moon|Titanium|Golden Moon|Stellar Grace|Desert Night|Liquid Gold|Copper Alloy|Emerald|Sunset Rose|Ruby Core|Amethyst|Circle Glare",
  santahat: "Golden Tide|Lagoon|Berry Frosty|Holiday Spirit|Cherry Ice|Candy Coral|Warm Winter|Warm Light|Minted Rose|Peachy|Sunrise|Warm Sky",
  spyagaric: "Pixie Cap|Pinecap|Nighteye|Cloudy|Acidic|Lemon Haze|Mysctic|Sunburst|Pink Neon|Truffle Trip|Night Light|Monoshroom",
  bowtie: "Classic|Bordeaux|Cupid’s Bow|Red Rose|Eggplants|Cherries|Football|Irish Knot|Canada|Ladybug|Strawberry|Bumblebee",
  faithamulet: "Rose Gold|Rose Pearl|Lunar Veil|Constellation|Mystic Tide|Crystal Leaf|Bronze Tower|Luminous|Silver Charm|Morning Dew|Silver Gold|Royal Green",
  libertyfigure: "Aquamarine|Golden Torch|Carrara|West Egg|Pitcher|Plushie|Girl Scout|Cowboy|Gold Rush|Washington|Rebellion|Lincoln",
  snoopdogg: "Groove Pup|Super Bowl|Fish Hat|Club Dawg|Iconic Dude|Huggy Bear|Chill Homie|Double G|Peach Mode|Funky Homie|Long Beach|Shower Cap",
  springbasket: "Trash Bandit|Choco Bunny|Trash Pigeon|Baby Dragon|Capybara|Balloon Dog|Red Panda|Monkey Boss|Bear Market|Marmot|Triceratops|Dalmatian Pup",
  surgeboard: "Graffiti|Aloha|Blåhaj|Wild Cat|Hoverboard|Tiki Spirit|Canine Cool|Tiger Mask|Sugar Breeze|Celestial|Isotope|Drakkar",
  cloverpin: "Buy Low|Celtic Knot|Top Student|Nebula|Red Tartan|Sell High|Matrix|Lava Lamp|Stained Glass|Vinyl Record|Needlework|Kaleidoscope",
  cookieheart: "Silver|Neon Candy|Hearth|Winterfell|Ice Rink|Rubycake|Vanilla|Midsummer|Black Heart|Pink Yogurt|Red Blues|Mint Cream",
  deskcalendar: "Sunshine|Fire Path|Gold Pink|Black Suede|Blossoms|Orange Mood|Tropical|Lavendays|Lovely|Plum Peach|Harvest|Lilac Black",
  gingercookie: "Pistachio|Marzipan|Truffle|Candy Bar|Mr. Biscuit|Cheesecake|Rubber Duck|Ice Latte|Rose Water|Strawberry|Hulking|Ginger Grape",
  moussecake: "Meringue|Glacier|Gummy Bears|Chocolate|Froggy Pond|Bubble Jar|Film Noir|Sweet Music|Honey Cake|Italian Pie|Razzle Dazzle|Sugar Bricks",
  prettyposy: "Hollywood|Provence|Harvest|Art Therapy|Rock Band|Snake Den|Frankfurter|Salami Set|Edelweiss|Cinema|Waffle Cone|Temaki",
  restlessjar: "Chocolate|Cotton Candy|Marshmallow|Pineapple|Blueberry|Hot Tea|Tornado|Autumn Candle|Solar System|Choco Cookies|Gummy Bears|Honey Bees",
  swagbag: "Lemon Pepper|Dogg Treats|Gin And Juice|Choco Doggs|Smokefest|Spicy Onion|Choco Kush|Hop Corn|Purple Smoke|Crook To Cook|Bark & Tag|Fish Hat",
  timelessbook: "Paleontology|Cookbook|Academic|Geometry|Animal Friends|Clay Tablets|Divine Comedy|Pirate Tales|Animator|Anatomy|Unipedia|Ulysses",
  winterwreath: "Coloring Book|Comics|Old Movie|Negative|Everbright|Confetti|Blueberry|Pine Bloom|Glimmer|Tinsel|Night Bell|Starry Night",
  witchhat: "Ectoplasm|Old Ochre|Narnia|Maleficar|Hallowed|Color Spray|Junk Mage|Morrigan|Sanctuary|Baba Yaga|Sand Cloak|Mad Wizard",
  bdaycandle: "Lolipop|Citrus Candy|Multicolor|Warm Wick|Pastel Spark|Moon Wish|Cheers|Be Awesome!|Wait A Minute|Sparkler|Cherrific|Confetti",
  bigyear: "Pokeball|Bitcoin|Matrix|Freddy|Walking Dead|Retrowave|2048|Picasso|Nuclein|Fallout|Columbus|Bikini Bottom",
  candycane: "Phantom|Pink Mango|Peppy Pink|Violet Berry|Iceblink|Lime Twist|Final Offer|Bronzy|Blue Bliss|New Layer|Joker|Golden Jelly",
  chillflame: "Bowl Of Hygeia|Eternal Flame|Royal Goblet|Paper Lantern|Bull Run|Iron Rose|Oracle|Druid Flame|Ionic Column|Tribal Totem|Dungeon|Bear Market",
  freshsocks: "Passion|Garfield|Loyalty|Leopard|Courage|Intellect|Ambition|Drumsticks|Heavy Rain|Sporty|Stitches|Alcatraz",
  happybrownie: "Alien|Snowman|Unicorn|Amethyst|Slime|Love Pootion|Bubble Tea|Cactus|Cherry Cake|Brownwood|Ice Cream|Strawberry",
  hexpot: "Witchy|Rusty|Orchid Volt|Fairy|Potpourri|Blue Inferno|Sangria|Full Moon|Scarlet Sun|Indigo Storm|Vermilion|Jade Grog",
  holidaydrink: "Apple Mousse|Mango Blast|Banana Split|Rose Velvet|Black Russian|Choco Mint|Bubblegum|Citrus|Marigold|Moonberry|Lavender Tea|Hibiscus Tea",
  homemadecake: "Cream Dream|Sugarstorm|Sunset|Ocean Wave|Choco Dream|Tender Peach|Lil Princess|Vanilla Sky|Red Layer|Cinnamon|Nutty Joy|Chocolate",
  hypnolollipop: "Secret Citrus|Mint Coating|Purple Petal|Vanilla Mint|Red Wheel|Candy Carrot|Green Mist|Flytrap|Summer Bliss|Glowing Pink|Beach Treat|Sugar Buzz",
  icecream: "Banana|Kiwi Sorbet|Strawberry|Watermelon|Citrus|Cyclone|Berry Split|Bite-Size|Choco Almond|Crude Oil|Trio Scoop|Vice Dream",
  instantramen: "First Date|Shrimp|Broccoli|Chicken|Black Pasta|Mushroom|Ratatouille|Bacon|Khinkali|Spicy Beef|Topokki|Sunny Loops",
  jackinthebox: "Thumbs Up|Dentures|Knockdown|Cockcrow|Super Block|Wonderland|Oktoberfest|Music Box|Doughnut|Lunch Break|Tombstone|Bouquet",
  jesterhat: "Party Drink|Triboulet|Sugar Dust|Chuckle Crown|Motley Fool|Plum Swirl|Trick Tones|Trickster|Fancy|Hot Midday|Court Jester|Rigoletto",
  lolpop: "Holidaze|Orangery|Melon Spin|Pina Colada|Citrone|Blender|Mint Lemon|Pumpkin Latte|Cherry Cola|Cotton Candy|Refresh|Sugar Free",
  miragelamp: "Oasis|Mystic Purple|Frosted Glass|Moonlit Flower|Desert Jewel|Zahira|White Gilded|Fiery Leaf",
  moneypot: "Tennis Set|Elf Cup|Witch Brew|Porridge|Metal Soul|College Party|Uzbek Pilaf|Snake Charmer|Fungi Soup|Shogun|Donut Crime|Dim Sum",
  moodpack: "Street Art|Star Pupil|Bloom Pack|Cat Pack|Space Cat|Goth Gir|Croc Sack|Burger Bag|Love Letters|Angel Wings|Grand Slam|Fast Courier",
  partysparkler: "Cyan Sizzle|Amethyst|Purple Rain|Bubblegum|Neon Pink|Indigo Dance|Little Fairy|Seafoam|Red Burst|Green Light|Hot Core|Azurite",
  petsnake: "Mojito|Sour Bites|Lollipop|Cold-Blooded|Lava Viper|Rainforest|Santa’s Helper|Venomous|Tempest|Albino|Wiggly|Rainbow",
  poolfloat: "Private Jet|Sebastian|Alpaca|Balloon Dog|Dark Swan|Unicorn|Palm Beach|Lizard|Air Bunny|Giraffe|Quacky|Golden Cobra",
  spicedwine: "Going Grape|Tequila Sunrise|Mellow Merlot|Dusky Draft|Brass Monkey|Dehydrated|Cool Water|Buckwheat|Greenwein|Whiskey Wine|Blackout|Green Gradient",
  starnotepad: "Walnut|Matte Black|Daily Blues|Vice City|Hot Pink|Crimson|Oak Tree|Daybook|Lemonade|Timber|Cheerleader|Mustard",
  stellarrocket: "Green Jelly|Neon Fuel|Ruby Sparkle|Popsicle|Hornet|Lollipop|Unicorn|Vintage Toy|Fireworks|Astro Peach|Lava Lamp|Rocket Plush",
  tamagadget: "Amber|Purple|Cherry Milk|Lime Shock|Tangerine|Melon Pop|Argentum|Vivid Sky|Bronze|Grayscale|Gold Rush|Twilight",
  victorymedal: "Golden Puck|Glory Goal|Dealmaker|Finish Line|Dunk Master|Crystal Trophy|Genius|Racing Champ|Candy King|Pathfinder|Bronze|Sharpshooter",
  xmasstocking: "Kindergarten|Pink Faerie|Wonderland|Photo Negative|Toxic Grape|Tangerine|Lime Treats|Frozen Moss|Orange Dusk|Nightmirror|Poison Ivy|Outline",
  easteregg: "Flower Bed|Porcelain|Gzhel|Khokhloma|Matryoshka|Flowers|Crown Prince|Purple Bird|Bronze|Frosted|Ball Of Steel|3d Render",
  lunarsnake: "Black Mamba|Blue Boa|Purple Mamba|Yellow Cobra|Albino|Blizzard|Green Flakes|Fallen Star|Lancehead|Copperhead|Dark Rattle|Blood Adder",
  snakebox: "Raspberry|Buttercup|Fuchsia|Emerald|Meadow|Seashore|Red Dash|Cotton Candy|Purple|Black Box|Sunshine|Red Ribbon",
  vicecream: "Classic|Circus|Birthday|Disco Funk|Bamboo Ice|Berry Shake|Dreamland|Cherry On Top|Pine Cone|Pumpkin Spice|Unicone|Cold Paws",
  whipcupcake: "Rising Dead|Cherry Top|Cloud Nine|Triple Treat|Six Senses|High Five|Blueberry Hill|Fantastic Four|Zero Sugar|Heaven Seven|Two Sweet!|March Eight"
};
// Ordinary backdrops: [name, centre colour, edge colour]
const BACKDROPS = [['Electric Purple', '#ca70c6', '#9662d4'], ['Lavender', '#b789e4', '#8a5abc'], ['Cyberpunk', '#858ff3', '#865fd3'], ['Electric Indigo', '#a980f3', '#5b62d8'], ['Neon Blue', '#7596f9', '#6862e4'], ['Navy Blue', '#6c9edd', '#5c6ec9'], ['Sapphire', '#58a3c8', '#5379c2'], ['Sky Blue', '#58b4c8', '#538bc2'], ['Azure Blue', '#5db1cb', '#448bab'], ['Pacific Cyan', '#5abea6', '#3d95ba'], ['Aquamarine', '#60b195', '#46abb4'], ['Pacific Green', '#6fc793', '#3b9c84'], ['Emerald', '#78c585', '#42a171'], ['Mint Green', '#7ecb82', '#459e5a'], ['Malachite', '#95b457', '#3d9755'], ['Shamrock Green', '#8ab163', '#559345'], ['Lemongrass', '#aeb85a', '#559345'], ['Light Olive', '#c2af64', '#887e45'], ['Satin Gold', '#bf9b47', '#8d7739'], ['Pure Gold', '#ccab41', '#987b32'], ['Amber', '#dab345', '#b1802a'], ['Caramel', '#d09932', '#b77431'], ['Orange', '#d19a3a', '#c06f47'], ['Carrot Juice', '#db9867', '#c76f4f'], ['Coral Red', '#da896b', '#c4654f'], ['Persimmon', '#e7a75a', '#c5675f'], ['Strawberry', '#dd8e6f', '#b75a60'], ['Raspberry', '#e07b85', '#b65980'], ['Mystic Pearl', '#d08b6d', '#b05770'], ['Fandango', '#e28ab6', '#a4588b'], ['Dark Lilac', '#b17da5', '#8c577a'], ['English Violet', '#b186bb', '#875a91'], ['Moonstone', '#7eb1b4', '#588390'], ['Pine Green', '#6ba97c', '#3e7970'], ['Hunter Green', '#8fae78', '#4b825b'], ['Pistachio', '#97b07c', '#5c814c'], ['Khaki Green', '#adb070', '#6b7d54'], ['Desert Sand', '#b39f82', '#7e735b'], ['Cappuccino', '#b1907e', '#7c6356'], ['Rosewood', '#b77a77', '#814c52'], ['Ivory White', '#bab6b1', '#a19d97'], ['Platinum', '#b2aea7', '#88847e'], ['Roman Silver', '#a3a8b5', '#7c808a'], ['Steel Grey', '#97a2ac', '#63727c'], ['Silver Blue', '#80a4b8', '#607c91'], ['Burgundy', '#a35e66', '#6d414a'], ['Indigo Dye', '#537991', '#416479'], ['Battleship Grey', '#8c8c85', '#6c6c66'], ['Purple', '#ae6cae', '#844784'], ['Grape', '#9d74c1', '#794da0'], ['Cobalt Blue', '#6088cf', '#5162b8'], ['French Blue', '#5c9bc4', '#37739a'], ['Turquoise', '#5ec0b8', '#3d928e'], ['Jade Green', '#55c49c', '#3b9977'], ['Copper', '#d08656', '#9d6531'], ['Chestnut', '#be6f54', '#994838'], ['Chocolate', '#a46e58', '#74443b'], ['Marine Blue', '#4e689c', '#3b4b7a'], ['Tactical Pine', '#44826b', '#2f6369'], ['Gunship Green', '#558a65', '#3d6657'], ['Dark Green', '#516341', '#2b452f'], ['Seal Brown', '#664d45', '#47362e'], ['Rifle Green', '#64695c', '#4b5241'], ['Ranger Green', '#5f7849', '#3c4f3b'], ['Camo Green', '#75944d', '#547341'], ['Feldgrau', '#899288', '#5e6b63'], ['Gunmetal', '#4c5d63', '#2f3b42'], ['Deep Cyan', '#31b5aa', '#189599'], ['Mexican Pink', '#e36692', '#c9497c'], ['Tomato', '#e6793e', '#d44e3f'], ['Fire Engine', '#f05f4f', '#c43949'], ['Celtic Blue', '#45b8ed', '#3886d9'], ['Old Gold', '#b58d38', '#946925'], ['Burnt Sienna', '#d66f3c', '#b54b2d'], ['Carmine', '#e0574a', '#a8383b'], ['Mustard', '#d4980d', '#c47712'], ['French Violet', '#c260e6', '#914ed9']];
const ORDINARY = BACKDROPS.length;
BACKDROPS.push(['Black', '#363738', '#0e0f0f'], ['Onyx Black', '#4d5254', '#313638']);
// Promo codes for top-ups: code and bonus in percent. Each works once per player
// Top-up with an NFT. The player pastes a t.me/nft link and gets Stars at the lowest market price of that model.
// The backdrop counts only when it is Black or Onyx Black: then 10% less than the lowest price of that backdrop in the collection
const BLACKS = ['Black', 'Onyx Black'];
const BLACK_CUT = 0.1;
// Market server (server/server.py, set its address as giftApi in config.js). It reads Telegram Market inside the Telegram app:
//   /?gift=PlushPepe-1 -> model, backdrop and today's lowest prices in Stars     /prices -> the lowest price of every collection
// Without it an NFT counts at the lowest price of its collection
const CFG = window.LOOTUP_CONFIG || {}, link = x => typeof x === 'string' && /^https:\/\/\S+$/.test(x.trim()) ? x.trim() : '';   // config.js next to this page
const GIFT_API = link(CFG.giftApi).split('?')[0].replace(/\/+$/, '');
const PROMO_BONUS = 5;   // percent, the same for every code
// Bloggers' codes are listed in config.js: promoCodes: ['LOOT5', 'ANNA']
const PROMO = Object.fromEntries((Array.isArray(CFG.promoCodes) ? CFG.promoCodes : ['LOOT5']).map(c => String(c).trim().toUpperCase()).filter(c => /^[A-Z0-9А-ЯЁІЇЄҐ_-]{2,20}$/.test(c)).map(c => [c, PROMO_BONUS]));
const STAR_RATE = 1;   // BRPT for 1 Telegram Star. The TON rate follows the market, see tonRate
const LIMITS = { stars: [1, 100000], ton: [0.1, 2000] };   // smallest and largest top-up
// The bot keeps 5% on the smallest chances and a little more as the chance grows, up to 13% at 80%. The wheel always shows the real chance
const UPGRADE_RATE = 0.95, UPGRADE_FADE = 0.1;
const chanceOf = (power, v) => { const q = power / v; return Math.min(MAX_CHANCE, 100 * UPGRADE_RATE * q / (1 + UPGRADE_FADE * q)); };
const powerFor = (ch, v) => v * ch / (100 * UPGRADE_RATE - UPGRADE_FADE * ch);   // the same rule backwards: the stake a chance needs
const MAX_CHANCE = 80;
const MIN_CHANCE = 0.01;
// 'black' keeps the app black for everyone, 'telegram' follows the user's Telegram theme
const LOOK = 'black';
const DAY = 864e5;
// A level grows with top-ups, like the rating in Telegram: [level, how many Stars a player has to top up in total to reach it]
const LEVELS = [[1, 0], [3, 2000], [5, 10000], [10, 50000], [30, 200000], [50, 500000], [80, 1000000]];
const CASE_LEVEL = 3;       // from this level a player can make their own cases
const CASE_DEP = LEVELS.find(([n]) => n === CASE_LEVEL)[1];
const MAX_STAKE = 10;       // NFTs in one upgrade
const FRIEND_RATE = 0.05;   // a friend's top-up brings this much to the player who invited them
const AUTHOR_RATE = 0.01;   // an opening of a player's own case brings this much to its author
const MINE = [3, 12], MINE_MAX = 10;   // NFTs in a player's case, and cases per player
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
const HELP_LINK = 'https://gamblingtherapy.org/';   // free help for players
const BOT_NAME = String(CFG.botName || '');
const OWNER = String(CFG.owner || '');
const SUPPORT = SUPPORT_LINK && '@' + SUPPORT_LINK.split('?')[0].split('/').pop();
const QUICK = [30, 50, 75, 2, 4, 10];   // standard quick buttons: three percentages, three multipliers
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

const TINT = { pearl: [338, 60, 62], red: [354, 78, 52], black: [215, 9, 52], teal: [190, 66, 46], plum: [285, 48, 46], noir: [42, 74, 50], royal: [226, 82, 58] };
// Names typed by players: letters, digits and a few signs only, so no links and no markup
const clean = x => String(x || '').replace(/[^\p{L}\p{N} !?-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'LootUp';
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
  }
}
const refresh = () => { reprice(); setAims(); loadMine(); };
// Prices the server sends: { usd, date, stars, none }. The server takes the same ones, so both count the same chances
function takePrices(p) {
  for (const c of CASES) c.off = false;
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
function priceGift(g) {
  const black = BLACKS.includes(g.backdrop) && g.backdropFloor > 0, floor = black ? g.backdropFloor : g.exact ? g.modelFloor || g.floor || market(g.id) : g.fail ? 0 : market(g.id);
  return { black, floor, stars: Math.floor(floor * (black ? 1 - BLACK_CUT : 1)) };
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
    // The percentage stays exactly as the player set it, and the prize is the best NFT it can pay for
    u.target = null;
    if (list.length) {
      u.chance = clamp(e.ch, u.low, u.top);
      for (const a of list) if (odds(a) >= u.chance - .005) u.target = a.key;
      return u;
    }
  }
  if (u.target) u.chance = cents(odds(aimOf(u.target)));
  return u;
}
const log = (k, x) => { S.hist.unshift(Object.assign({ k, t: Date.now() }, x)); S.hist.length = Math.min(S.hist.length, 100); };
const hash = x => { let h = 2166136261; for (const ch of x) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; h ^= h >>> 15; return Math.imul(h, 2246822507) >>> 0; };
const look = (id, salt) => { const m = LOOKS[id].split('|'); return [m[hash(id + salt) % m.length], hash(salt + id + 'b') % ORDINARY]; };
const offer = id => look(id, today() + '#' + S.stats.ups);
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
const onSale = id => look(id, MARKET.date + '#shop' + S.uid);
const jackpots = c => { const many = c.cheap ? c.prizes.filter(x => x.id && x.v >= c.price * TOP_X) : []; return many.length ? many : [c.prizes.reduce((a, x) => x.v > a.v ? x : a)]; };
const worthOf = priceOf;   // the shown price and the selling price are the same
const market = id => Math.floor(GIFTS[id].gram * MARKET.usd / STAR_USD + 1e-6);   // without our 7%
const inStars = ton => Math.floor(ton * MARKET.usd / STAR_USD);
const tonRate = () => MARKET.usd / STAR_USD;   // Stars for 1 TON, follows the daily price
const cents = x => Math.floor(x * 100 + 1e-7) / 100;
/* The rules of the game for the server. Everything above comes from the page itself (see core.py), so the prices, prizes and chances
   a player sees are the ones that decide the result. game.py holds the data of the players and calls play() for every action. */
class Stop extends Error {}
const need = (ok, code) => { if (!ok) throw new Stop(code); };
const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const HIST = 60, OUT_MAX = 10, OUT_WAIT = 3;       // operations kept per player, NFTs in one withdrawal, withdrawals waiting at a time
const NEW = () => ({ balance: 0, gifts: [], uid: 1, dailyAt: 0, hist: [], promos: [], sent: [], fair: null, dep: 0, friends: [], mine: [], shared: [], drops: [], outs: [], made: 0, by: '', me: '', stats: { cases: 0, ups: 0, wins: 0, best: null } });
let fx = [];                                       // what an action does outside of this player's data
const items = uids => {
  need(Array.isArray(uids) && uids.length && uids.length <= 5000 && uids.every(Number.isInteger) && new Set(uids).size === uids.length, 'bad');
  const list = uids.map(giftBy); need(list.every(Boolean), 'gone'); return list;
};
const ACT = {
  state() {},
  // n cases at once. A player's case comes as the code of its link, game.py has already checked that it is approved
  open({ id, code, n = 1 }) {
    let c;
    if (code) { const o = readCase(code); need(o, 'gone'); need(o.ids.every(x => !GIFTS[x].none), 'gone'); guest = o; loadMine(); c = PLAYER.get(o.id); } else c = CASES.find(x => x.id === id);
    need(c && !c.off, 'gone'); need(int(n, 1, 10) && (c.price || n === 1), 'bad');
    const cost = c.price * n;
    if (c.price) need(S.balance >= cost, 'stars'); else { need(freeOk(), 'top up first'); need(!left(), 'later'); }
    const proofs = draw(n), wons = proofs.map(p => drawFrom(c, p.x * 100)), top = jackpots(c);
    const gots = wons.map((x, i) => {
      const g = x.id ? newGift(x.id, x.lk, x.k) : null; if (g) best(x.id, x.v);
      if (c.price && !c.player && top.includes(x) && g) { S.drops.unshift({ id: x.id, lk: g.lk, v: x.v, c: c.id, p: x.p, t: Date.now() }); S.drops.length = Math.min(S.drops.length, 20); }
      log('case', { c: c.id, id: x.id, lk: g && g.lk, v: x.v, n: (x.id ? 0 : x.v) - c.price, f: proofs[i] });
      return g ? g.uid : null;
    });
    S.balance += wons.reduce((s, x) => s + (x.id ? 0 : x.v), 0) - cost;
    if (!c.price) S.dailyAt = Date.now();
    S.stats.cases += n;
    if (c.player && c.o.by !== S.me) fx.push({ do: 'author', to: c.o.by, code, n: Math.max(1, Math.floor(c.price * AUTHOR_RATE)) * n, opens: n, who: c.o.name });
    return { w: wons.map(x => c.prizes.indexOf(x)), g: gots, price: c.price };
  },
  // The same setting as on the page gives the same prize and the same chance. If the player has seen anything else, nothing happens
  upgrade({ uids, stars, ch, mul, lock, target, chance }) {
    need(Array.isArray(uids) && uids.length <= MAX_STAKE, 'bad'); if (uids.length) items(uids);
    need(int(stars, 0, 1e9) && stars <= S.balance, 'stars'); need([ch, mul].every(x => typeof x === 'number' && isFinite(x) && x >= 0), 'bad');
    const e = { uids: uids.slice(), stars, ch, mul, lock: typeof lock === 'string' ? lock : null }, u = calc(e);
    need(u.stake && u.target && e.stars === stars && u.target === target && Math.abs(u.chance - chance) < 1e-6 && u.chance >= MIN_CHANCE && u.chance <= MAX_CHANCE, 'changed');
    const proof = draw()[0], roll = proof.x * 100, won = roll < u.chance, aim = aimOf(u.target), deal = aimLook(aim);
    S.gifts = S.gifts.filter(g => !uids.includes(g.uid)); S.balance -= stars;
    const got = won ? newGift(aim.id, deal, aim.k) : null;
    S.stats.ups++; if (got) { S.stats.wins++; best(aim.id, aim.v); }
    log('up', { won, from: u.g ? u.g.id : null, q: u.gs.length, id: won ? aim.id : u.g ? u.g.id : null, to: aim.id, lk: won ? got.lk : u.g ? u.g.lk : null, n: -stars, ch: u.chance, f: proof });
    return { won, roll, uid: got ? got.uid : null };
  },
  sell({ uids, all }) {
    const list = items(uids), sum = list.reduce((s, g) => s + worthOf(g), 0);
    if (all) log('all', { q: list.length, n: sum }); else for (const g of list) log('sell', { id: g.id, lk: g.lk, n: worthOf(g) });
    S.gifts = S.gifts.filter(g => !uids.includes(g.uid)); S.balance += sum; return { n: sum };
  },
  buy({ id }) {
    need(typeof id === 'string' && Object.hasOwn(GIFTS, id), 'gone'); const d = GIFTS[id]; need(!d.none, 'gone'); need(S.balance >= d.full, 'stars');
    const lk = onSale(id); S.balance -= d.full; const g = newGift(id, lk); log('buy', { id, lk, n: -d.full }); return { uid: g.uid };
  },
  // Test top-ups. game.py puts the NFT in after it has asked the market, the page can't do that
  top({ by, amt, code, nft }) {
    let base = 0;
    if (by === 'nft') { need(nft && !S.sent.includes(nft.slug), 'sent'); base = priceGift(nft).stars; }
    else { need(LIMITS[by] && typeof amt === 'number' && amt >= LIMITS[by][0] && amt <= LIMITS[by][1], 'bad'); base = Math.floor(amt * (by === 'ton' ? tonRate() : STAR_RATE) + 1e-6); }
    need(base > 0, 'bad');
    if (code) { need(Object.hasOwn(PROMO, code), 'no code'); need(!S.promos.includes(code), 'used code'); S.promos.push(code); }
    const n = base + Math.floor(base * (PROMO[code] || 0) / 100);
    S.dep += base; S.balance += n; log('top', { by, n, p: PROMO[code] || 0, id: nft && nft.id, num: nft && nft.num });
    if (nft) S.sent.push(nft.slug);
    fx.push({ do: 'top', by, amt: by === 'nft' ? 1 : amt, base, plus: n - base });
    if (S.by) fx.push({ do: 'ref', to: S.by, n: Math.floor(base * FRIEND_RATE), dep: base });
    return { n };
  },
  // The NFTs leave the items at once and wait for an admin
  out({ uids }) {
    const list = items(uids); need(list.length <= OUT_MAX, 'bad'); need(S.outs.filter(o => o.st === 'wait').length < OUT_WAIT, 'waiting');
    const id = ++S.made, o = { id, st: 'wait', t: Date.now(), v: list.reduce((s, g) => s + worthOf(g), 0), items: list };
    S.outs.unshift(o); S.outs = S.outs.filter((x, i) => i < 20 || x.st === 'wait'); S.gifts = S.gifts.filter(g => !uids.includes(g.uid));
    for (const g of list) log('out', { id: g.id, lk: g.lk, n: 0, o: id, st: 'wait' });
    fx.push({ do: 'out', id, v: o.v, list: list.map(g => ({ name: GIFTS[g.id].en, model: g.lk[0], back: BACKDROPS[g.lk[1]][0], v: worthOf(g) })) });
    return { id };
  },
  make({ name: nm, box, ids }) {
    need(level() >= CASE_LEVEL, 'level'); need(S.mine.length < MINE_MAX, 'full'); need(Object.hasOwn(TINT, box), 'bad');
    need(Array.isArray(ids) && ids.length >= MINE[0] && ids.length <= MINE[1] && new Set(ids).size === ids.length && ids.every(id => typeof id === 'string' && Object.hasOwn(GIFTS, id) && !GIFTS[id].none) && mineOdds(ids), 'bad');
    const o = { id: 'my' + S.uid++, name: clean(nm), box, ids, by: S.me, opens: 0, got: 0, t: Date.now() }; S.mine.unshift(o); return { id: o.id };
  },
  unmake({ id }) { S.mine = S.mine.filter(o => o.id !== id); },
  client({ text }) { need(typeof text === 'string' && /^[\w-]{1,32}$/.test(text), 'bad'); S.fair.client = text; }
};
// What only the server itself does
const SELF = {
  settle({ id, ok, undo }) {
    const o = S.outs.find(x => x.id === id && x.st === 'wait'); need(o, 'gone'); o.st = ok ? 'ok' : 'no';
    if (undo) { S.outs = S.outs.filter(x => x !== o); S.hist = S.hist.filter(h => !(h.k === 'out' && h.o === id)); } else for (const h of S.hist) if (h.k === 'out' && h.o === id) h.st = o.st;
    if (!ok) S.gifts.unshift(...o.items);
    return { v: o.v, q: o.items.length };
  },
  numbered({ id, n }) { const o = S.outs.find(x => x.id === id); if (o) o.n = n; for (const h of S.hist) if (h.k === 'out' && h.o === id) h.n0 = n; },
  give({ n }) { S.balance = Math.max(0, S.balance + n); log('gift', { n }); },
  author({ n, code, opens, who }) { S.balance += n; log('author', { n, who }); const o = S.mine.find(x => codeOf(x) === code); if (o) { o.opens = (o.opens || 0) + opens; o.got = (o.got || 0) + n; } },
  ref({ n, dep, id, who }) {
    let f = S.friends.find(x => x.id === id); if (f) S.friends.splice(S.friends.indexOf(f), 1); else f = { id, dep: 0, got: 0 };
    Object.assign(f, { n: who, dep: f.dep + dep, got: f.got + n, t: Date.now() }); S.friends.unshift(f); S.friends.length = Math.min(S.friends.length, 200);
    if (n) { S.balance += n; log('ref', { n, who }); }
  },
  mark({ code, sent, n, ok }) { const o = S.mine.find(x => codeOf(x) === code); if (!o) return { no: true }; if (sent) { o.sent = Date.now(); o.n = n || 0; } if (ok) { o.ok = ok; o.sure = true; } },
  // For the admins
  about() {
    return { balance: S.balance, dep: S.dep, level: level(), worth: S.gifts.reduce((s, g) => s + worthOf(g), 0), items: S.gifts.length, best: S.gifts.slice().sort((a, b) => worthOf(b) - worthOf(a)).slice(0, 5).map(g => `${GIFTS[g.id].en}, ${g.lk[0]}: ${worthOf(g)}`),
      cases: S.stats.cases, ups: S.stats.ups, wins: S.stats.wins, wait: S.outs.filter(o => o.st === 'wait').length, waiting: S.outs.filter(o => o.st === 'wait').reduce((s, o) => s + o.v, 0), out: S.outs.filter(o => o.st === 'ok').length, sent: S.sent.length };
  }
};
let pool = '', KEYS = {};
crypto.getRandomValues = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); if (pool.length < b.length * 2) throw new Error('no randomness left'); for (let i = 0; i < b.length; i++) b[i] = parseInt(pool.substr(i * 2, 2), 16); pool = pool.slice(b.length * 2); return a; };
// One action. Everything happens on a copy: after an error the player's data stay as they were
globalThis.play = (state, act, args, random, me, day) => {
  pool = random; fx = []; guest = null; DAYKEY = day || '';
  try {
    S = Object.assign(NEW(), state ? JSON.parse(state) : {}); S.me = me; if (!S.fair) S.fair = freshSeed();
    const first = S.hist[0], a = JSON.parse(args), list = act[0] === '!' ? SELF : ACT, name = act.replace('!', '');
    if (!Object.hasOwn(list, name)) throw new Stop('bad');
    const res = list[name](a) || {}, i = first ? S.hist.indexOf(first) : S.hist.length, fresh = S.hist.slice(0, i < 0 ? S.hist.length : i);
    S.hist.length = Math.min(S.hist.length, HIST);
    if (!int(S.balance, 0, 1e12)) throw new Error('balance');
    const { hist, shared, fair, outs, ...open } = S;
    return JSON.stringify({ state: JSON.stringify(S), res, fx, log: fresh, hist: name === 'state' ? hist : undefined, view: { ...open, outs, fair: { hash: fair.hash, client: fair.client, n: fair.n } } });
  } catch (e) { return JSON.stringify(e instanceof Stop ? { error: e.message } : { error: 'broken', why: String(e && e.stack || e).slice(0, 300) }); } finally { pool = ''; }
};
globalThis.prices = json => { S = NEW(); guest = null; takePrices(JSON.parse(json)); return true; };
globalThis.promo = json => { for (const k in PROMO) delete PROMO[k]; for (const k of JSON.parse(json)) PROMO[k] = PROMO_BONUS; return true; };
globalThis.idOf = name => { const id = String(name).toLowerCase().replace(/[^a-z]/g, ''); return Object.hasOwn(GIFTS, id) ? id : ''; };
S = NEW(); refresh();

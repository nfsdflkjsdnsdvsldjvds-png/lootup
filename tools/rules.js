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

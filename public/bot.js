// BoneSpin bots for scorecard modes.
//
// Hard: for the current card, values every possible final hand (best open
// box, measured against what that box usually earns), then works back over
// the rolls left to find which dice to keep. Normal: the same, with noise.
// Easy: chases its most common number.
//
// Number dice are tracked as sorted hands (252 for five dice). Rainbow's dice
// also have colors, so there each die is tracked on its own (7,776 hands).
import {
  options, totals, counts, columnsOf, rollsAvailable, isFiveAlike, cellId, turnOf,
  callable, mustCall, currentPlayer,
} from "./engine.js";

// ---------- Hands as sorted multisets ----------

const tables = new Map(); // by "dice:faces"

function multisets(n, faces, min = 1) {
  if (n === 0) return [[]];
  const out = [];
  for (let v = min; v <= faces; v++) for (const rest of multisets(n - 1, faces, v)) out.push([v, ...rest]);
  return out;
}

const key = (arr) => arr.join("");

function fact(n) { let f = 1; for (let i = 2; i <= n; i++) f *= i; return f; }

// Probability of rolling exactly this multiset with fair dice.
function probOf(ms, faces) {
  const c = counts(ms, faces);
  let ways = fact(ms.length);
  for (const n of c) ways /= fact(n);
  return ways / faces ** ms.length;
}

function tableFor(n, faces) {
  const id = n + ":" + faces;
  if (tables.has(id)) return tables.get(id);
  const hands = multisets(n, faces);
  const handIndex = new Map(hands.map((h, i) => [key(h), i]));
  const handProb = hands.map((h) => probOf(h, faces));
  const keeps = [];
  for (let k = 0; k <= n; k++) keeps.push(...multisets(k, faces));
  const outcomes = [];
  for (let k = 0; k <= n; k++) outcomes[k] = multisets(k, faces).map((o) => ({ o, p: probOf(o, faces) }));
  // For each keep: [hand index, probability] after rolling the rest.
  const trans = keeps.map((kp) =>
    outcomes[n - kp.length].map(({ o, p }) => [handIndex.get(key([...kp, ...o].sort((a, b) => a - b))), p]));
  const keepIndex = new Map(keeps.map((k, i) => [key(k), i]));
  // For each hand: every keep you can make from it.
  const subKeeps = hands.map((h) => {
    const c = counts(h, faces);
    const found = [];
    const walk = (v, acc) => {
      if (v > faces) { found.push(keepIndex.get(key(acc))); return; }
      for (let m = 0; m <= c[v]; m++) walk(v + 1, m ? acc.concat(new Array(m).fill(v)) : acc);
    };
    walk(1, []);
    return found;
  });
  const t = { hands, handIndex, handProb, keeps, trans, subKeeps };
  tables.set(id, t);
  return t;
}

// Expected value over `rolls` rolls when a hand is worth stop[h] (keep the best dice each time).
function lookAhead(t, stop, rolls) {
  let V = stop;
  for (let r = 1; r < rolls; r++) {
    const prev = V;
    const e = t.trans.map((tr) => { let s = 0; for (const [h, pr] of tr) s += pr * prev[h]; return s; });
    V = t.hands.map((_, h) => { let m = stop[h]; for (const k of t.subKeeps[h]) if (e[k] > m) m = e[k]; return m; });
  }
  return t.hands.reduce((a, _, h) => a + t.handProb[h] * V[h], 0);
}

// ---------- Hands as each die on its own (Rainbow) ----------

const orderedTables = new Map();

function orderedTableFor(n) {
  if (orderedTables.has(n)) return orderedTables.get(n);
  const size = 6 ** n;
  const pow = Array.from({ length: n }, (_, i) => 6 ** i);
  const dice = [];
  for (let s = 0; s < size; s++) dice.push(pow.map((p) => 1 + (Math.floor(s / p) % 6)));
  const t = { n, size, pow, dice, index: (d) => d.reduce((a, v, i) => a + (v - 1) * pow[i], 0) };
  orderedTables.set(n, t);
  return t;
}

// A[mask][s]: the average of V over every way of rerolling the dice in mask.
function rerollAverages(t, V) {
  const A = [V];
  for (let m = 1; m < 1 << t.n; m++) {
    const d = 31 - Math.clz32(m & -m);            // lowest die in the mask
    const prev = A[m & (m - 1)], p = t.pow[d];
    const out = new Float64Array(t.size);
    for (let s = 0; s < t.size; s++) {
      const base = s - (Math.floor(s / p) % 6) * p;
      let a = 0;
      for (let v = 0; v < 6; v++) a += prev[base + v * p];
      out[s] = a / 6;
    }
    A.push(out);
  }
  return A;
}

// V[r][s]: a hand's value with r rolls left, keeping the best dice each time.
function orderedLevels(t, stop, rolls) {
  const V = [stop];
  for (let r = 1; r <= rolls; r++) {
    const A = rerollAverages(t, V[r - 1]);
    const out = new Float64Array(t.size);
    for (let s = 0; s < t.size; s++) {
      let m = stop[s];
      for (let k = 1; k < A.length; k++) if (A[k][s] > m) m = A[k][s];
      out[s] = m;
    }
    V.push(out);
  }
  return V;
}

// ---------- Hooligan's called numbers ----------

// Chance that exactly k of n dice show a given face.
function binom(n, k) { return (fact(n) / (fact(k) * fact(n - k))) * (1 / 6) ** k * (5 / 6) ** (n - k); }

// Expected score of a called number with k dice set aside and r rolls left.
// Five set aside with a roll to spare score at once, and all five roll again.
const hooliganMemo = new Map();
function hooliganValue(face, k, r, n = 5) {
  if (k === n && r > 0) return face * n + rollAll(face, r, n);
  if (r === 0) return face * k;
  const id = face + ":" + k + ":" + r + ":" + n;
  if (hooliganMemo.has(id)) return hooliganMemo.get(id);
  const free = n - k;
  let v = 0;
  for (let m = 0; m <= free; m++) v += binom(free, m) * hooliganValue(face, k + m, r - 1, n);
  hooliganMemo.set(id, v);
  return v;
}
// All n dice rolled with r rolls left.
function rollAll(face, r, n) {
  let v = 0;
  for (let m = 0; m <= n; m++) v += binom(n, m) * hooliganValue(face, m, r - 1, n);
  return v;
}

// ---------- What a box usually earns ----------

// A box's hand-tuned `expect`, or what a whole turn spent chasing it would
// score on average (times the mode's usual multiplier).
// Cached per settings object (one per game) and box, then by a settings key
// so a new game in the same mode reuses the work.
const expectsBySettings = new WeakMap();
const expects = new Map();
export function expectOf(mode, settings, box) {
  if (box.expect != null) return box.expect;
  let mine = expectsBySettings.get(settings);
  if (!mine) expectsBySettings.set(settings, (mine = new Map()));
  if (mine.has(box)) return mine.get(box);
  const id = mode.id + "|" + mode.dice + "|" + JSON.stringify(settings) + "|" + box.id;
  if (expects.has(id)) { mine.set(box, expects.get(id)); return expects.get(id); }
  const ctx = (colors) => ({ settings, wild: false, served: false, rollNumber: 2, colors, filled: () => null });
  let e;
  if (mode.call === "any" && box.face) {
    e = 0;                                         // Hooligan: weigh each count on the first roll
    for (let k = 0; k <= mode.dice; k++) e += binom(mode.dice, k) * hooliganValue(box.face, k, mode.rolls - 1, mode.dice);
  } else if (mode.ordered) {
    const t = orderedTableFor(mode.dice);
    const stop = new Float64Array(t.size);
    for (let s = 0; s < t.size; s++) {
      const d = t.dice[s];
      stop[s] = box.score(d, ctx(d.map((v, i) => mode.faceColor(v, i))));
    }
    const V = orderedLevels(t, stop, mode.rolls - 1);
    e = V[mode.rolls - 1].reduce((a, v) => a + v, 0) / t.size;
  } else {
    const t = tableFor(mode.dice, mode.faces);
    const score = (h) => (mode.bestFive && h.length > 5
      ? (box.best === "low" ? Math.min : Math.max)(...h.map((_, skip) => box.score(h.filter((__, i) => i !== skip), ctx())))
      : box.score(h, ctx()));
    e = lookAhead(t, t.hands.map(score), mode.rolls);
  }
  e *= mode.expectScale || 1;
  expects.set(id, e);
  mine.set(box, e);
  return e;
}

// ---------- Valuing a final hand ----------

// turn: like engine.turnOf, plus saved(score, box) -> rolls saved if the turn ends now.
// Card totals only change when the game does; plans ask thousands of times.
let totalsMemo = { g: null, seq: -1, turn: -1, value: null };
function columnTotals(g, mode) {
  if (totalsMemo.g !== g || totalsMemo.seq !== g.seq || totalsMemo.turn !== g.turn) {
    totalsMemo = { g, seq: g.seq, turn: g.turn, value: totals(currentPlayer(g), mode, g.cells).columns };
  }
  return totalsMemo.value;
}

function cellValues(g, mode, dice, turn) {
  const p = currentPlayer(g);
  const cols = columnsOf(mode);
  const ncols = cols.length;
  const colTotals = columnTotals(g, mode);
  const ub = mode.upperBonus, cb = mode.colorBonus;
  const thr = ub ? ub.threshold ?? ub.steps[0][0] : 0;
  const bonusV = ub ? ub.bonus ?? ub.steps[0][1] : 0;
  return options(g.cells, p.card, dice, mode, g.settings, turn).filter((o) => o.allowed).map((o) => {
    const box = o.cell.box;
    const ci = o.cell.col;
    const mult = cols[ci].mult || 1;
    // Middle boxes (Yamb's Max and Min) count only through botExtra.
    const base = box.section === "middle" ? 0 : o.score - expectOf(mode, g.settings, box);
    let v = mult * (base + o.extra);
    if (box.botExtra) v += box.botExtra(o.score, (id) => p.card[cellId(id, ci, ncols)]);
    if (ub && box.section === "upper") {
      const upperNow = colTotals[ci].upper;
      if (upperNow < thr) {
        const pace = (((box.face ?? 3.5) * thr) / 21) * (mode.expectScale || 1);
        v += mult * (o.score - pace) * 0.5;                          // ahead of or behind the bonus pace
        if (upperNow + o.score >= thr) v += mult * bonusV * 0.9;    // this box earns the bonus
      }
    }
    if (cb && box.section === "color") {
      const colorNow = colTotals[ci].color;
      if (colorNow < cb.threshold) {
        v += (o.score - cb.threshold / 5) * 0.5;
        if (colorNow + o.score >= cb.threshold) v += cb.bonus * 0.9;
      }
    }
    if (mode.bank) v += (mode.bankValue || 3) * turn.saved(o.score, box);
    if (box.instantWin && turn.served && isFiveAlike(dice) && o.score > 0) v += 10000;
    return { id: o.id, score: o.score, value: v };
  });
}

// Rolls saved if the turn ends with `r` rolls still available.
function savedRolls(g, mode, r) {
  const avail = rollsAvailable(g, mode);
  const normalLeft = Math.max(0, g.rollsLeft - (avail - r));   // this turn's own rolls are used first
  const bankedLeft = r - normalLeft;
  return (score, box) => (mode.bank === "always" || (mode.bank === "combo" && box.banks && score > 0) ? r : bankedLeft);
}

function gauss(rand) {
  return Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
}

// The turn as it would look with r rolls still available.
function turnAt(g, mode, r, called) {
  const total = g.rollsUsed + rollsAvailable(g, mode);
  return { ...turnOf(g), served: total - r === 1, rollNumber: total - r, called, saved: savedRolls(g, mode, r) };
}

// Best cell for the current dice, plus how close the runner-up is.
export function chooseBox(g, mode, rand = Math.random, noise = 0) {
  const vals = cellValues(g, mode, g.dice, turnAt(g, mode, rollsAvailable(g, mode), g.called))
    .map((b) => ({ ...b, v: b.value + (noise ? gauss(rand) * noise : 0) }))
    .sort((a, b) => b.v - a.v);
  return { box: vals[0].id, gap: vals.length > 1 ? vals[0].v - vals[1].v : 99 };
}

// ---------- Plans: hand values for each number of rolls left ----------

const cache = new Map();
function remember(id, value) {
  if (cache.size > 40) cache.clear();
  cache.set(id, value);
  return value;
}

function planId(g, mode, called) {
  const p = currentPlayer(g);
  // The mode and settings too: the server plays many rooms, and two modes can share a card's boxes.
  return [mode.id, mode.dice, JSON.stringify(g.settings), g.turn, JSON.stringify(p.card), p.extra.join(","), p.banked, g.rollsLeft,
    g.rollsUsed + rollsAvailable(g, mode), called, g.power && g.power.face].join("|");
}

// Sorted-hand plan: stops[r][h] and E[r][keep] for this card.
function plan(g, mode, called = g.called) {
  const id = "m|" + planId(g, mode, called);
  if (cache.has(id)) return cache.get(id);
  const avail = rollsAvailable(g, mode);
  const t = tableFor(mode.dice, mode.faces);
  const stops = [], E = [null];
  const sameEachRoll = !mode.rollDependent && !mode.bank && !mode.call;
  for (let r = 0; r <= avail; r++) {
    if (sameEachRoll && r > 0) { stops.push(stops[0]); continue; }
    const turn = turnAt(g, mode, r, called);
    stops.push(t.hands.map((h) => {
      let m = -Infinity;
      for (const b of cellValues(g, mode, h, turn)) if (b.value > m) m = b.value;
      return m;
    }));
  }
  let V = stops[0];
  for (let r = 1; r <= avail; r++) {
    const prev = V;
    const e = t.trans.map((tr) => { let s = 0; for (const [h, pr] of tr) s += pr * prev[h]; return s; });
    E.push(e);
    V = t.hands.map((_, h) => { let m = stops[r][h]; for (const k of t.subKeeps[h]) if (e[k] > m) m = e[k]; return m; });
  }
  return remember(id, { t, stops, E });
}

// Value of the current dice with every roll still available, under a plan.
function handValue(g, mode, pl) {
  const avail = rollsAvailable(g, mode);
  const h = pl.t.handIndex.get(key(g.dice.slice().sort((a, b) => a - b)));
  let v = pl.stops[avail][h];
  if (avail > 0) for (const k of pl.t.subKeeps[h]) if (pl.E[avail][k] > v) v = pl.E[avail][k];
  return v;
}

// Each-die plan (Rainbow): stop[s] and V[r][s].
function orderedPlan(g, mode) {
  const id = "o|" + planId(g, mode, g.called);
  if (cache.has(id)) return cache.get(id);
  const avail = rollsAvailable(g, mode);
  const t = orderedTableFor(mode.dice);
  const turn = turnAt(g, mode, 0, g.called);
  const stop = new Float64Array(t.size);
  for (let s = 0; s < t.size; s++) {
    let m = -Infinity;
    for (const b of cellValues(g, mode, t.dice[s], turn)) if (b.value > m) m = b.value;
    stop[s] = m;
  }
  return remember(id, { t, stop, V: orderedLevels(t, stop, Math.max(0, avail - 1)) });
}

// ---------- The bot's next step ----------

// Returns one of:
//   { type: "roll", keep: [bool per die, then the power die if any] }
//   { type: "call", cell }
//   { type: "fill", box, gap }
export function botStep(g, mode, skill = "hard", rand = Math.random) {
  const noise = skill === "normal" ? 4 : 0;
  if (g.secondFill) return { type: "fill", ...chooseBox(g, mode, rand, noise) };
  if (g.rollsUsed === 0) return { type: "roll", keep: withPower(g, new Array(mode.dice).fill(false)) };
  const calls = callable(g, mode);
  if (calls.length) {
    const c = skill === "easy" ? easyCall(g, mode, calls) : bestCall(g, mode, calls, rand, noise);
    if (c) return { type: "call", cell: c };
  }
  const avail = rollsAvailable(g, mode);
  // Hooligan, called number: the set-aside dice stay; roll the rest while you can.
  if (mode.call === "any" && g.called && g.cells.find((c) => c.id === g.called).box.face) {
    return avail > 0 ? { type: "roll", keep: g.held.slice() } : { type: "fill", box: g.called, gap: 99 };
  }
  if (skill === "easy") return easyStep(g, mode, rand);
  if (avail > 0) {
    const keep = mode.ordered ? orderedKeep(g, mode, rand, noise) : sortedKeep(g, mode, rand, noise);
    if (keep) return { type: "roll", keep: withPower(g, keep) };
  }
  return { type: "fill", ...chooseBox(g, mode, rand, noise) };
}

// Which dice to keep (sorted hands), or null to stop and score.
function sortedKeep(g, mode, rand, noise) {
  const avail = rollsAvailable(g, mode);
  const { t, stops, E } = plan(g, mode);
  const h = t.handIndex.get(key(g.dice.slice().sort((a, b) => a - b)));
  const e = E[avail];
  let best = { v: stops[avail][h] + (noise ? gauss(rand) * noise : 0), keep: null };
  for (const k of t.subKeeps[h]) {
    const v = e[k] + (noise ? gauss(rand) * noise : 0);
    if (v > best.v) best = { v, keep: t.keeps[k] };
  }
  // Keeping every die means rolling nothing, which is the same as stopping.
  if (!best.keep || best.keep.length >= mode.dice) return null;
  return keepMask(g.dice, best.keep, g.held, mode.faces);
}

// Which dice to keep when each die counts on its own (Rainbow), or null.
function orderedKeep(g, mode, rand, noise) {
  const avail = rollsAvailable(g, mode);
  const { t, stop, V } = orderedPlan(g, mode);
  const prev = V[avail - 1];
  const s0 = t.index(g.dice);
  let best = { v: stop[s0] + (noise ? gauss(rand) * noise : 0), mask: 0 };
  for (let m = 1; m < 1 << t.n; m++) {
    const free = [];
    for (let d = 0; d < t.n; d++) if (m & (1 << d)) free.push(d);
    let base = s0;
    for (const d of free) base -= (g.dice[d] - 1) * t.pow[d];
    const combos = 6 ** free.length;
    let a = 0;
    for (let c = 0; c < combos; c++) {
      let s = base, x = c;
      for (const d of free) { s += (x % 6) * t.pow[d]; x = Math.floor(x / 6); }
      a += prev[s];
    }
    const v = a / combos + (noise ? gauss(rand) * noise : 0);
    if (v > best.v) best = { v, mask: m };
  }
  if (!best.mask) return null;
  return g.dice.map((_, d) => !(best.mask & (1 << d)));
}

// Add the power die's keep: hold the good faces (x3, Double, Power), reroll the rest.
function withPower(g, keep) {
  if (!g.power) return keep;
  const f = g.power.face;
  return keep.concat([g.power.locked || f === 3 || f === 4 || f === 6]);
}

// Hard and Normal: call the box worth the most from these dice.
function bestCall(g, mode, calls, rand, noise) {
  const avail = rollsAvailable(g, mode);
  const jitter = () => (noise ? gauss(rand) * noise : 0);
  const value = (id) => {
    const cell = g.cells.find((c) => c.id === id);
    if (mode.call === "any" && cell.box.face) {
      const k = g.dice.filter((v) => v === cell.box.face).length;
      return hooliganValue(cell.box.face, k, avail, mode.dice) - expectOf(mode, g.settings, cell.box);
    }
    return handValue(g, mode, plan(g, mode, id));
  };
  // Yamb: weigh in full only the four calls these dice look best for.
  let shortlist = calls;
  if (mode.call !== "any" && calls.length > 4) {
    const now = options(g.cells, currentPlayer(g).card, g.dice, mode, g.settings, { ...turnOf(g), called: null });
    const quick = (id) => { const o = now.find((x) => x.id === id); return o.score - expectOf(mode, g.settings, o.cell.box); };
    shortlist = calls.slice().sort((a, b) => quick(b) - quick(a)).slice(0, 4);
  }
  let best = { v: -Infinity, id: null };
  for (const id of shortlist) {
    const v = value(id) + jitter();
    if (v > best.v) best = { v, id };
  }
  if (mode.call === "any" || mustCall(g, mode)) return best.id;
  // Yamb: call only when it beats playing on in the other columns.
  const free = handValue(g, mode, plan(g, mode, null)) + jitter();
  return best.v > free ? best.id : null;
}

// Easy: Hooligan calls its most common number; Yamb calls only when it must.
function easyCall(g, mode, calls) {
  if (mode.call !== "any" && !mustCall(g, mode)) return null;
  const opts = options(g.cells, currentPlayer(g).card, g.dice, mode, g.settings, { ...turnOf(g), called: null })
    .filter((o) => calls.includes(o.id));
  if (mode.call === "any") {
    const c = counts(g.dice, mode.faces);
    const numbers = opts.filter((o) => o.cell.box.face)
      .sort((a, b) => c[b.cell.box.face] - c[a.cell.box.face] || b.cell.box.face - a.cell.box.face);
    if (numbers.length) return numbers[0].id;
  }
  opts.sort((a, b) => b.score - a.score);
  return (opts[0] || { id: calls[0] }).id;
}

function easyStep(g, mode, rand) {
  const c = counts(g.dice, mode.faces);
  let face = 1;
  for (let v = 1; v <= mode.faces; v++) if (c[v] >= c[face]) face = v;
  if (rollsAvailable(g, mode) > 0 && c[face] < mode.dice) {
    return { type: "roll", keep: withPower(g, g.dice.map((d, i) => d === face || g.locked[i])) };
  }
  // Highest raw score; if everything scores zero, give up the box worth least.
  const opts = options(g.cells, currentPlayer(g).card, g.dice, mode, g.settings, turnOf(g)).filter((o) => o.allowed);
  const exp = (o) => expectOf(mode, g.settings, o.cell.box);
  opts.sort((a, b) => b.score - a.score || exp(a) - exp(b) || rand() - 0.5);
  return { type: "fill", box: opts[0].id, gap: 99 };
}

// Which dice to keep so their values match `keep` (a multiset), preferring
// dice already held so the bot taps as few dice as it can.
function keepMask(dice, keep, held, faces) {
  const want = counts(keep, faces);
  const mask = new Array(dice.length).fill(false);
  const order = dice.map((_, i) => i).sort((a, b) => Number(held[b]) - Number(held[a]));
  for (const i of order) if (want[dice[i]] > 0) { want[dice[i]]--; mask[i] = true; }
  return mask;
}

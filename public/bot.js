// BoneSpin bots for scorecard modes with number dice.
//
// Hard: for the current card, values every possible final hand (best open
// box, measured against what that box usually earns), then works back over
// the rolls left to find which dice to keep. Normal: the same, with noise.
// Easy: chases its most common number.
import { options, totals, counts, columnsOf, rollsAvailable, isFiveAlike } from "./engine.js";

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

// What a box usually earns: its hand-tuned `expect`, or what a whole turn
// spent chasing it would score on average.
const expects = new Map();
function expectOf(mode, settings, box) {
  if (box.expect != null) return box.expect;
  const id = mode.id + "|" + JSON.stringify(settings) + "|" + box.id;
  if (!expects.has(id)) {
    const t = tableFor(mode.dice, mode.faces);
    const stop = t.hands.map((h) => box.score(h, { settings, wild: false, served: false }));
    expects.set(id, lookAhead(t, stop, mode.rolls));
  }
  return expects.get(id);
}

// ---------- Valuing a final hand ----------

// turn: { served, saved(score, box) -> rolls saved if the turn ends now }
function cellValues(g, mode, dice, turn) {
  const p = g.players[g.turn];
  const cols = columnsOf(mode);
  const colTotals = totals(p, mode, g.cells).columns;
  const ub = mode.upperBonus;
  const thr = ub ? ub.threshold ?? ub.steps[0][0] : 0;
  const bonusV = ub ? ub.bonus ?? ub.steps[0][1] : 0;
  return options(g.cells, p.card, dice, mode, g.settings, { served: turn.served }).filter((o) => o.allowed).map((o) => {
    const box = o.cell.box;
    const mult = cols[o.cell.col].mult || 1;
    let v = mult * (o.score - expectOf(mode, g.settings, box) + o.extra);
    if (ub && box.section === "upper") {
      const upperNow = colTotals[o.cell.col].upper;
      if (upperNow < thr) {
        v += mult * (o.score - (box.face * thr) / 21) * 0.5;          // ahead of or behind the bonus pace
        if (upperNow + o.score >= thr) v += mult * bonusV * 0.9;     // this box earns the bonus
      }
    }
    if (mode.bank) v += (mode.bankValue || 3) * turn.saved(o.score, box);
    if (box.instantWin && turn.served && isFiveAlike(dice) && o.score > 0) v += 10000;
    return { id: o.id, score: o.score, value: v };
  });
}

// Rolls saved if the turn ends with `r` rolls still available.
function savedRolls(g, mode, r) {
  const p = g.players[g.turn];
  const avail = rollsAvailable(g, mode);
  const normalLeft = Math.max(0, g.rollsLeft - (avail - r));   // this turn's own rolls are used first
  const bankedLeft = r - normalLeft;
  return (score, box) => (mode.bank === "always" || (mode.bank === "combo" && box.banks && score > 0) ? r : bankedLeft);
}

function gauss(rand) {
  return Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
}

// Best cell for the current dice, plus how close the runner-up is.
export function chooseBox(g, mode, rand = Math.random, noise = 0) {
  const r = rollsAvailable(g, mode);
  const vals = cellValues(g, mode, g.dice, { served: g.rollsUsed === 1, saved: savedRolls(g, mode, r) })
    .map((b) => ({ ...b, v: b.value + (noise ? gauss(rand) * noise : 0) }))
    .sort((a, b) => b.v - a.v);
  return { box: vals[0].id, gap: vals.length > 1 ? vals[0].v - vals[1].v : 99 };
}

// Values of every hand for each number of rolls still available, for this card.
let cache = { id: null };

function plan(g, mode) {
  const p = g.players[g.turn];
  const avail = rollsAvailable(g, mode);
  const total = g.rollsUsed + avail;
  const id = [g.turn, JSON.stringify(p.card), p.extra.join(","), p.banked, g.rollsLeft, total].join("|");
  if (cache.id === id) return cache;
  const t = tableFor(mode.dice, mode.faces);
  const stops = [], E = [null];
  for (let r = 0; r <= avail; r++) {
    const turn = { served: total - r === 1, saved: savedRolls(g, mode, r) };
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
  cache = { id, t, stops, E };
  return cache;
}

// ---------- The bot's next step ----------

// Returns { type: "roll", keep: [bool per die] } or { type: "fill", box, gap }.
export function botStep(g, mode, skill = "hard", rand = Math.random) {
  if (g.rollsUsed === 0) return { type: "roll", keep: new Array(mode.dice).fill(false) };
  if (skill === "easy") return easyStep(g, mode, rand);
  const noise = skill === "normal" ? 4 : 0;
  const avail = rollsAvailable(g, mode);
  if (avail > 0) {
    const { t, stops, E } = plan(g, mode);
    const h = t.handIndex.get(key(g.dice.slice().sort((a, b) => a - b)));
    const e = E[avail];
    let best = { v: stops[avail][h] + (noise ? gauss(rand) * noise : 0), keep: null };
    for (const k of t.subKeeps[h]) {
      const v = e[k] + (noise ? gauss(rand) * noise : 0);
      if (v > best.v) best = { v, keep: t.keeps[k] };
    }
    // Keeping every die means rolling nothing, which is the same as stopping.
    if (best.keep && best.keep.length < mode.dice) return { type: "roll", keep: keepMask(g.dice, best.keep, g.held, mode.faces) };
  }
  return { type: "fill", ...chooseBox(g, mode, rand, noise) };
}

function easyStep(g, mode, rand) {
  const c = counts(g.dice, mode.faces);
  let face = 1;
  for (let v = 1; v <= mode.faces; v++) if (c[v] >= c[face]) face = v;
  if (rollsAvailable(g, mode) > 0 && c[face] < mode.dice) {
    return { type: "roll", keep: g.dice.map((d) => d === face) };
  }
  // Highest raw score; if everything scores zero, give up the box worth least.
  const p = g.players[g.turn];
  const opts = options(g.cells, p.card, g.dice, mode, g.settings, { served: g.rollsUsed === 1 }).filter((o) => o.allowed);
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

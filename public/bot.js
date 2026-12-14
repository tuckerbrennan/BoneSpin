// BoneSpin bots for card modes with number dice.
//
// Hard: for the current card, values every possible final hand (best box,
// measured against what that box usually earns), then works back over the
// remaining rolls to find which dice to keep (about 250 hands for five dice).
// Normal: the same, with some noise. Easy: chases its most common number.
import { options, extraBonusFor, totals, counts } from "./engine.js";

// What each Classic box earns on average in good play. Scoring a box is
// measured against this, so the bot doesn't spend a good box on a poor roll.
const EXPECT = {
  ones: 2.1, twos: 5.3, threes: 8.6, fours: 12.2, fives: 15.7, sixes: 19.2,
  trio: 21.7, quad: 13.1, pairtrio: 22.6, short: 29.5, long: 32.7, bonespin: 16.9, anything: 22.0,
};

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

// Probability of rolling exactly this multiset with k fair dice.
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
  const keeps = [];
  for (let k = 0; k <= n; k++) keeps.push(...multisets(k, faces));
  const outcomes = [];
  for (let k = 0; k <= n; k++) outcomes[k] = multisets(k, faces).map((o) => ({ o, p: probOf(o, faces) }));
  // For each keep: list of [hand index, probability] after rolling the rest.
  const trans = keeps.map((kp) =>
    outcomes[n - kp.length].map(({ o, p }) => [handIndex.get(key([...kp, ...o].sort((a, b) => a - b))), p]));
  const keepIndex = new Map(keeps.map((k, i) => [key(k), i]));
  // For each hand: indexes of every keep you can make from it.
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
  const t = { hands, handIndex, keeps, trans, subKeeps };
  tables.set(id, t);
  return t;
}

// ---------- Valuing a final hand ----------

function boxValues(card, dice, mode, settings, player) {
  const ub = mode.upperBonus;
  const upperNow = totals(player, mode).upper;
  const extra = extraBonusFor(card, dice, mode, settings);
  return options(card, dice, mode, settings).filter((o) => o.allowed).map((o) => {
    const box = mode.boxes.find((b) => b.id === o.id);
    let v = o.score - (EXPECT[o.id] ?? 0) + extra;
    if (ub && box.section === "upper" && upperNow < ub.threshold) {
      v += (o.score - 3 * box.face) * 0.5;                       // ahead of or behind the bonus pace
      if (upperNow + o.score >= ub.threshold) v += ub.bonus * 0.9; // this box earns the bonus
    }
    return { id: o.id, score: o.score, value: v };
  });
}

// Best box for these dice, plus how close the runner-up is.
export function chooseBox(g, mode, rand = Math.random, noise = 0) {
  const p = g.players[g.turn];
  const vals = boxValues(p.card, g.dice, mode, g.settings, p)
    .map((b) => ({ ...b, v: b.value + (noise ? gauss(rand) * noise : 0) }))
    .sort((a, b) => b.v - a.v);
  return { box: vals[0].id, gap: vals.length > 1 ? vals[0].v - vals[1].v : 99 };
}

function gauss(rand) {
  return Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
}

// Values of every hand for 0..rollsLeft rolls to go, for this card.
let cache = { id: null };

function plan(g, mode) {
  const p = g.players[g.turn];
  const id = g.turn + "|" + JSON.stringify(p.card) + "|" + p.extra;
  if (cache.id === id) return cache;
  const t = tableFor(mode.dice, mode.faces);
  const stop = t.hands.map((h) => Math.max(...boxValues(p.card, h, mode, g.settings, p).map((b) => b.value)));
  const V = [stop];   // V[r][hand]: value with r rolls still to come
  const E = [null];   // E[r][keep]: expected value of keeping, then rolling with r rolls to come
  for (let r = 1; r < mode.rolls; r++) {
    const prev = V[r - 1];
    const e = t.trans.map((tr) => { let s = 0; for (const [h, pr] of tr) s += pr * prev[h]; return s; });
    E.push(e);
    V.push(t.hands.map((_, h) => Math.max(stop[h], ...t.subKeeps[h].map((k) => e[k]))));
  }
  cache = { id, t, stop, E };
  return cache;
}

// ---------- The bot's next step ----------

// Returns { type: "roll", keep: [bool per die] } or { type: "fill", box, gap }.
export function botStep(g, mode, skill = "hard", rand = Math.random) {
  if (g.rollsLeft === mode.rolls) return { type: "roll", keep: new Array(mode.dice).fill(false) };
  if (skill === "easy") return easyStep(g, mode, rand);
  const noise = skill === "normal" ? 4 : 0;
  if (g.rollsLeft > 0) {
    const { t, stop, E } = plan(g, mode);
    const sorted = g.dice.slice().sort((a, b) => a - b);
    const h = t.handIndex.get(key(sorted));
    const e = E[g.rollsLeft];
    let best = { v: stop[h] + (noise ? gauss(rand) * noise : 0), keep: null };
    for (const k of t.subKeeps[h]) {
      const v = e[k] + (noise ? gauss(rand) * noise : 0);
      if (v > best.v) best = { v, keep: t.keeps[k] };
    }
    // Keeping every die means rolling nothing, which is the same as stopping.
    if (best.keep && best.keep.length < mode.dice) return { type: "roll", keep: keepMask(g.dice, best.keep, g.held) };
  }
  return { type: "fill", ...chooseBox(g, mode, rand, noise) };
}

function easyStep(g, mode, rand) {
  const c = counts(g.dice, mode.faces);
  let face = 1;
  for (let v = 1; v <= mode.faces; v++) if (c[v] >= c[face]) face = v;
  if (g.rollsLeft > 0 && c[face] < mode.dice) {
    return { type: "roll", keep: g.dice.map((d) => d === face) };
  }
  // Highest raw score; if everything scores zero, give up the box worth least.
  const p = g.players[g.turn];
  const opts = options(p.card, g.dice, mode, g.settings).filter((o) => o.allowed);
  opts.sort((a, b) => b.score - a.score || (EXPECT[a.id] ?? 0) - (EXPECT[b.id] ?? 0) || rand() - 0.5);
  return { type: "fill", box: opts[0].id, gap: 99 };
}

// Which dice to keep so their values match `keep` (a multiset), preferring
// dice already held so the bot taps as few dice as it can.
function keepMask(dice, keep, held) {
  const want = counts(keep);
  const mask = new Array(dice.length).fill(false);
  const order = dice.map((_, i) => i).sort((a, b) => Number(held[b]) - Number(held[a]));
  for (const i of order) if (want[dice[i]] > 0) { want[dice[i]]--; mask[i] = true; }
  return mask;
}

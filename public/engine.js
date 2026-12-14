// BoneSpin rules engine. Plain JavaScript, no DOM, shared by the browser and
// (later) the game server. A mode is a data object (see modes/classic.js);
// this file knows how to roll, keep, score and end a game for any card mode.

// ---------- Dice helpers ----------

// counts[v] = how many dice show v (index 0 unused).
export function counts(dice, faces = 6) {
  const c = new Array(faces + 1).fill(0);
  for (const d of dice) c[d]++;
  return c;
}

export const sum = (dice) => dice.reduce((a, b) => a + b, 0);

export function maxOfAKind(dice) {
  return Math.max(...counts(dice));
}

// Longest run of consecutive numbers among the dice.
export function longestRun(dice, faces = 6) {
  const c = counts(dice, faces);
  let best = 0, run = 0;
  for (let v = 1; v <= faces; v++) {
    run = c[v] ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

export function isFiveAlike(dice) {
  return dice.length > 0 && dice.every((d) => d === dice[0]);
}

// A trio plus a pair of a different number.
export function isPairPlusTrio(dice) {
  const c = counts(dice).filter((n) => n > 0).sort();
  return c.length === 2 && c[0] === 2 && c[1] === 3;
}

// ---------- Random numbers ----------

// Small seeded generator (mulberry32) for tests and replays.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fair random for real games: crypto when available.
export function fairRandom() {
  const c = globalThis.crypto;
  if (c && c.getRandomValues) {
    const buf = new Uint32Array(1);
    return () => { c.getRandomValues(buf); return buf[0] / 4294967296; };
  }
  return Math.random;
}

export const rollDie = (rand, faces = 6) => 1 + Math.floor(rand() * faces);

// ---------- Game state ----------

// players: [{ id, name, bot?: { skill } }]
// settings: values for mode.settings ids; missing ones take the defaults.
export function createGame({ mode, players, settings = {}, rand = fairRandom() }) {
  if (!players.length) throw new Error("A game needs at least one player");
  const s = {};
  for (const opt of mode.settings || []) s[opt.id] = settings[opt.id] ?? opt.default;
  return {
    modeId: mode.id,
    settings: s,
    players: players.map((p) => ({
      id: p.id, name: p.name, bot: p.bot || null,
      card: Object.fromEntries(mode.boxes.map((b) => [b.id, null])),
      extra: 0,           // extra five-alike bonuses earned
    })),
    turn: 0,              // index of the player whose turn it is
    round: 1,
    dice: new Array(mode.dice).fill(0),   // 0 = not rolled yet this turn
    held: new Array(mode.dice).fill(false),
    rollsLeft: mode.rolls,
    status: "playing",    // "playing" or "over"
    seq: 0,               // bumps on every change, so stale bot moves can be dropped
    log: [],              // finished turns: { player, dice, box, score, extra }
    rand,
  };
}

export const currentPlayer = (g) => g.players[g.turn];
export const hasRolled = (g, mode) => g.rollsLeft < mode.rolls;

export function roll(g, mode) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (g.rollsLeft <= 0) return { ok: false, error: "No rolls left. Choose a box." };
  const first = !hasRolled(g, mode);
  for (let i = 0; i < mode.dice; i++) {
    if (first || !g.held[i]) g.dice[i] = rollDie(g.rand, mode.faces);
  }
  if (first) g.held.fill(false);
  g.rollsLeft--;
  g.seq++;
  return { ok: true };
}

export function setHeld(g, mode, i, value) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (!hasRolled(g, mode)) return { ok: false, error: "Roll first." };
  if (g.rollsLeft <= 0) return { ok: false, error: "No rolls left. Choose a box." };
  if (i < 0 || i >= mode.dice) return { ok: false, error: "No such die." };
  g.held[i] = value === undefined ? !g.held[i] : !!value;
  g.seq++;
  return { ok: true };
}

// ---------- Scoring ----------

// The wild five-alike situation for the current dice and card, or null.
function fiveAlikeState(dice, card, mode) {
  const fa = mode.fiveAlike;
  if (!fa || !isFiveAlike(dice)) return null;
  if (card[fa.box] === null) return null;   // first five-alike goes in its own box as usual
  return { face: dice[0], boxHeld: card[fa.box] };
}

// Every open box for this card and these dice: { id, score, allowed }.
// "allowed" is false when the wild five-alike rule forbids the box this turn.
export function options(card, dice, mode, settings) {
  const fa = fiveAlikeState(dice, card, mode);
  const wild = !!(fa && mode.fiveAlike.wild);
  let allowedIds = null;
  if (wild && settings.wildRule !== "free") {
    const numberBox = mode.boxes.find((b) => b.face === fa.face);
    const openLower = mode.boxes.filter((b) => b.section === "lower" && card[b.id] === null);
    if (numberBox && card[numberBox.id] === null) allowedIds = new Set([numberBox.id]);
    else if (openLower.length) allowedIds = new Set(openLower.map((b) => b.id));
    else allowedIds = new Set(mode.boxes.filter((b) => card[b.id] === null).map((b) => b.id));
  }
  const out = [];
  for (const b of mode.boxes) {
    if (card[b.id] !== null) continue;
    // Wild five-alike: lower boxes score in full (fixed-score boxes count as made).
    // In the forced rule, a number box that isn't the dice's own scores zero
    // when it is the only place left.
    let score = b.score(dice, { wild: wild && b.section === "lower" });
    if (wild && settings.wildRule !== "free" && b.section === "upper" && b.face !== fa.face) score = 0;
    out.push({ id: b.id, score, allowed: allowedIds ? allowedIds.has(b.id) : true });
  }
  return out;
}

// Extra bonus earned if the current dice are scored now (any box).
export function extraBonusFor(card, dice, mode, settings) {
  const fa = mode.fiveAlike;
  if (!fa || !fa.extra || settings.extraBonus === "off") return 0;
  const st = fiveAlikeState(dice, card, mode);
  return st && st.boxHeld === fa.score ? fa.extra : 0;
}

export function totals(player, mode) {
  let upper = 0, lower = 0;
  for (const b of mode.boxes) {
    const v = player.card[b.id] ?? 0;
    if (b.section === "upper") upper += v; else lower += v;
  }
  const ub = mode.upperBonus;
  const bonus = ub && upper >= ub.threshold ? ub.bonus : 0;
  return { upper, bonus, lower, extra: player.extra, total: upper + bonus + lower + player.extra };
}

// Score the current dice in box `boxId` and pass the turn.
export function fill(g, mode, boxId) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (!hasRolled(g, mode)) return { ok: false, error: "Roll first." };
  const p = currentPlayer(g);
  const opt = options(p.card, g.dice, mode, g.settings).find((o) => o.id === boxId);
  if (!opt) return { ok: false, error: "That box is already filled." };
  if (!opt.allowed) return { ok: false, error: "A wild five-alike has to go in its number box first." };
  const extra = extraBonusFor(p.card, g.dice, mode, g.settings);
  p.card[boxId] = opt.score;
  p.extra += extra;
  g.log.push({ player: g.turn, dice: g.dice.slice(), box: boxId, score: opt.score, extra });
  nextTurn(g, mode);
  return { ok: true, score: opt.score, extra };
}

function nextTurn(g, mode) {
  g.dice.fill(0);
  g.held.fill(false);
  g.rollsLeft = mode.rolls;
  g.seq++;
  const done = g.players.every((p) => mode.boxes.every((b) => p.card[b.id] !== null));
  if (done) { g.status = "over"; return; }
  g.turn = (g.turn + 1) % g.players.length;
  if (g.turn === 0) g.round++;
}

// Final standings, best first. Ties share a place.
export function standings(g, mode) {
  const rows = g.players.map((p, i) => ({ index: i, name: p.name, ...totals(p, mode) }));
  rows.sort((a, b) => b.total - a.total);
  rows.forEach((r, i) => { r.place = i > 0 && r.total === rows[i - 1].total ? rows[i - 1].place : i + 1; });
  return rows;
}

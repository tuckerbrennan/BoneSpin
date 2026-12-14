// BoneSpin rules engine. Plain JavaScript, no DOM, shared by the browser and
// (later) the game server. A mode is a data object (see modes/); this file
// knows how to roll, keep, score and end a game for any scorecard mode.
//
// A card is a grid of cells: every box of the mode in every column. Most
// modes have one column; Triple Play has three (x1, x2, x3), Balut four.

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

// A trio plus a pair of a different number (five dice).
export function isPairPlusTrio(dice) {
  const c = counts(dice).filter((n) => n > 0).sort();
  return c.length === 2 && c[0] === 2 && c[1] === 3;
}

// Exactly these numbers, once each (order doesn't matter).
export function isExactly(dice, values) {
  if (dice.length !== values.length) return false;
  const a = dice.slice().sort((x, y) => x - y), b = values.slice().sort((x, y) => x - y);
  return a.every((v, i) => v === b[i]);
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

// ---------- Cards ----------

export function resolveSettings(mode, settings = {}) {
  const s = {};
  for (const opt of mode.settings || []) s[opt.id] = settings[opt.id] ?? opt.default;
  return s;
}

export const columnsOf = (mode) => mode.columns || [{ mult: 1 }];

// Boxes in play with these settings (a setting can add a box, like Double Generala).
export const boxesOf = (mode, settings) => mode.boxes.filter((b) => !b.enabled || b.enabled(settings));

export function cellId(boxId, col, ncols) {
  return ncols > 1 ? boxId + "@" + col : boxId;
}

// Every cell of a card: { id, box, col }.
export function cellsOf(mode, settings) {
  const cols = columnsOf(mode);
  const boxes = boxesOf(mode, settings);
  const out = [];
  cols.forEach((_, c) => boxes.forEach((b) => out.push({ id: cellId(b.id, c, cols.length), box: b, col: c })));
  return out;
}

// ---------- Game state ----------

// players: [{ id, name, bot?: { skill } }]
// settings: values for mode.settings ids; missing ones take the defaults.
export function createGame({ mode, players, settings = {}, rand = fairRandom() }) {
  if (!players.length) throw new Error("A game needs at least one player");
  const s = resolveSettings(mode, settings);
  const cells = cellsOf(mode, s);
  const ncols = columnsOf(mode).length;
  return {
    modeId: mode.id,
    settings: s,
    cells,
    players: players.map((p) => ({
      id: p.id, name: p.name, bot: p.bot || null,
      card: Object.fromEntries(cells.map((c) => [c.id, null])),
      extra: new Array(ncols).fill(0),   // extra five-alike bonuses, per column
      banked: 0,                         // saved rolls (Big Six, Golden Fifty)
    })),
    turn: 0,              // index of the player whose turn it is
    round: 1,
    dice: new Array(mode.dice).fill(0),   // 0 = not rolled yet this turn
    held: new Array(mode.dice).fill(false),
    rollsLeft: mode.rolls,                // this turn's own rolls; saved rolls are on the player
    rollsUsed: 0,
    status: "playing",    // "playing" or "over"
    winner: null,         // index of an instant winner (served Generala)
    seq: 0,               // bumps on every change, so stale bot moves can be dropped
    log: [],              // finished turns: { player, dice, cell, score, extra }
    rand,
  };
}

export const currentPlayer = (g) => g.players[g.turn];
export const hasRolled = (g) => g.rollsUsed > 0;

// Rolls the current player can still make this turn, saved ones included.
export function rollsAvailable(g, mode) {
  return g.rollsLeft + (mode.bank ? currentPlayer(g).banked : 0);
}

export function roll(g, mode) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (rollsAvailable(g, mode) <= 0) return { ok: false, error: "No rolls left. Choose a box." };
  const first = !hasRolled(g);
  for (let i = 0; i < mode.dice; i++) {
    if (first || !g.held[i]) g.dice[i] = rollDie(g.rand, mode.faces);
  }
  if (first) g.held.fill(false);
  if (g.rollsLeft > 0) g.rollsLeft--; else currentPlayer(g).banked--;
  g.rollsUsed++;
  g.seq++;
  return { ok: true };
}

export function setHeld(g, mode, i, value) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (!hasRolled(g)) return { ok: false, error: "Roll first." };
  if (rollsAvailable(g, mode) <= 0) return { ok: false, error: "No rolls left. Choose a box." };
  if (i < 0 || i >= mode.dice) return { ok: false, error: "No such die." };
  g.held[i] = value === undefined ? !g.held[i] : !!value;
  g.seq++;
  return { ok: true };
}

// ---------- Scoring ----------

// Every open cell for this card and these dice:
// { id, cell, score, extra, allowed, why }.
// "allowed" is false when a rule forbids the cell this turn; "why" says which.
// turn: { served } (dice made on the turn's first roll).
export function options(cells, card, dice, mode, settings, turn = {}) {
  const ncols = columnsOf(mode).length;
  const fa = mode.fiveAlike;
  const fiveAlike = isFiveAlike(dice);
  // Wild five-alike: once every five-alike box on the card is filled.
  const wild = !!(fa && fa.wild && fiveAlike && cells.every((c) => c.box.id !== fa.box || card[c.id] !== null));
  const forced = wild && settings.wildRule !== "free";
  let wildIds = null;
  if (forced) {
    const face = dice[0];
    const open = cells.filter((c) => card[c.id] === null);
    const numberCells = open.filter((c) => c.box.face === face && c.box.section === "upper");
    const lowerCells = open.filter((c) => c.box.section === "lower");
    wildIds = new Set((numberCells.length ? numberCells : lowerCells.length ? lowerCells : open).map((c) => c.id));
  }
  // Columns filled in a fixed order: only the first open cell may be used.
  const nextInOrder = new Map();
  columnsOf(mode).forEach((col, ci) => {
    if (col.order !== "down") return;
    const first = cells.find((c) => c.col === ci && card[c.id] === null);
    if (first) nextInOrder.set(ci, first.id);
  });

  const out = [];
  for (const c of cells) {
    if (card[c.id] !== null) continue;
    const b = c.box;
    // ctx.filled(boxId): what this card holds in another box of the same column.
    const ctx = { wild: wild && b.section === "lower", served: !!turn.served, settings, filled: (id) => card[cellId(id, c.col, ncols)] };
    let score = b.score(dice, ctx);
    if (forced && b.section === "upper" && b.face !== dice[0]) score = 0;
    let allowed = true, why = "";
    if (wildIds && !wildIds.has(c.id)) { allowed = false; why = "wild"; }
    if (nextInOrder.has(c.col) && nextInOrder.get(c.col) !== c.id) { allowed = false; why = "order"; }
    let extra = 0;
    if (fa && fa.extra && fiveAlike && settings.extraBonus !== "off" && card[cellId(fa.box, c.col, ncols)] === fa.score) extra = fa.extra;
    out.push({ id: c.id, cell: c, score, extra, allowed, why });
  }
  return out;
}

export function optionsFor(g, mode) {
  return options(g.cells, currentPlayer(g).card, g.dice, mode, g.settings, { served: g.rollsUsed === 1 });
}

function upperBonus(mode, upper) {
  const ub = mode.upperBonus;
  if (!ub) return 0;
  if (ub.steps) {
    let b = 0;
    for (const [at, bonus] of ub.steps) if (upper >= at) b = bonus;
    return b;
  }
  return upper >= ub.threshold ? ub.bonus : 0;
}

// Totals per column and overall (columns weighted by their multiplier).
export function totals(player, mode, cells) {
  const cols = columnsOf(mode);
  const per = cols.map((col, ci) => {
    let upper = 0, lower = 0;
    for (const c of cells) {
      if (c.col !== ci) continue;
      const v = player.card[c.id] ?? 0;
      if (c.box.section === "upper") upper += v; else lower += v;
    }
    const bonus = upperBonus(mode, upper);
    const extra = player.extra[ci] || 0;
    return { upper, bonus, lower, extra, total: upper + bonus + lower + extra, mult: col.mult || 1 };
  });
  const add = (k) => per.reduce((a, p) => a + p[k], 0);
  return {
    columns: per,
    upper: add("upper"), bonus: add("bonus"), lower: add("lower"), extra: add("extra"),
    total: per.reduce((a, p) => a + p.total * p.mult, 0),
  };
}

// Match points (Balut), or null when the mode is won on score.
export function pointsOf(player, mode, cells, settings) {
  return mode.points ? mode.points(player, cells, settings, totals(player, mode, cells).total) : null;
}

// Score the current dice in cell `id` and pass the turn.
export function fill(g, mode, id) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (!hasRolled(g)) return { ok: false, error: "Roll first." };
  const p = currentPlayer(g);
  const opt = optionsFor(g, mode).find((o) => o.id === id);
  if (!opt) return { ok: false, error: "That box is already filled." };
  if (!opt.allowed) {
    const why = { wild: "A wild five-alike has to go in its number box first.", order: "Boxes are filled in order in this mode." };
    return { ok: false, error: why[opt.why] || "You can't use that box now." };
  }
  const served = g.rollsUsed === 1;
  p.card[id] = opt.score;
  p.extra[opt.cell.col] += opt.extra;
  // Saved rolls: unused rolls carry over (always, or only after a big combo).
  if (mode.bank === "always" || (mode.bank === "combo" && opt.cell.box.banks && opt.score > 0)) p.banked += g.rollsLeft;
  g.log.push({ player: g.turn, dice: g.dice.slice(), cell: id, score: opt.score, extra: opt.extra, served });
  // Served five-alike in an instant-win box (Generala) ends the game.
  const instant = opt.cell.box.instantWin && served && isFiveAlike(g.dice) && opt.score > 0;
  if (instant) {
    g.winner = g.turn;
    g.status = "over";
    g.seq++;
    return { ok: true, score: opt.score, extra: opt.extra, instantWin: true };
  }
  nextTurn(g, mode);
  return { ok: true, score: opt.score, extra: opt.extra };
}

function nextTurn(g, mode) {
  g.dice.fill(0);
  g.held.fill(false);
  g.rollsLeft = mode.rolls;
  g.rollsUsed = 0;
  g.seq++;
  const done = g.players.every((p) => g.cells.every((c) => p.card[c.id] !== null));
  if (done) { g.status = "over"; return; }
  g.turn = (g.turn + 1) % g.players.length;
  if (g.turn === 0) g.round++;
}

// Final standings, best first. Ties share a place. An instant winner comes
// first; modes with match points rank by points, then score.
export function standings(g, mode) {
  const rows = g.players.map((p, i) => ({
    index: i, name: p.name, ...totals(p, mode, g.cells),
    points: pointsOf(p, mode, g.cells, g.settings), instant: g.winner === i,
  }));
  const key = (r) => [r.instant ? 1 : 0, r.points ?? 0, r.total];
  const cmp = (a, b) => { const ka = key(a), kb = key(b); for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return kb[i] - ka[i]; return 0; };
  rows.sort(cmp);
  rows.forEach((r, i) => { r.place = i > 0 && cmp(r, rows[i - 1]) === 0 ? rows[i - 1].place : i + 1; });
  return rows;
}

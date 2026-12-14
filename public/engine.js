// BoneSpin rules engine. Plain JavaScript, no DOM, shared by the browser and
// (later) the game server. A mode is a data object (see modes/); this file
// knows how to roll, keep, call, score and end a game for any scorecard mode.
//
// A card is a grid of cells: every box of the mode in every column. Most
// modes have one column; Triple Play has three, Balut and Yamb four or more.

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

// ---------- Modes and cards ----------

export function resolveSettings(mode, settings = {}) {
  const s = {};
  for (const opt of mode.settings || []) s[opt.id] = settings[opt.id] ?? opt.default;
  return s;
}

// A mode whose settings change its shape (Yamb's dice and columns) gives a
// variant(settings) function; everything else plays as written.
export function resolveMode(mode, settings = {}) {
  return mode.variant ? mode.variant(resolveSettings(mode, settings)) : mode;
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

// ---------- The power die (Power Up) ----------

// Faces 1-6 of the power die.
export const POWER = { 1: "×1", 2: "×2", 3: "×3", 4: "Double", 5: "Freeze", 6: "Power" };
export const POWER_HELP = {
  1: "Scores as written.", 2: "Doubles the box you score.", 3: "Triples the box you score.",
  4: "Score these dice in two boxes, each doubled.", 5: "Your turn ends now; scores as written.",
  6: "Triples the box you score, and gives you a fourth roll.",
};
export const powerMult = (face) => ({ 1: 1, 2: 2, 3: 3, 4: 2, 5: 1, 6: 3 })[face] || 1;

// ---------- Game state ----------

// players: [{ id, name, bot?: { skill } }]
// settings: values for mode.settings ids; missing ones take the defaults.
// mode must already be resolved (resolveMode) for these settings.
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
    locked: new Array(mode.dice).fill(false),   // set aside for a call (Hooligan)
    rollsLeft: mode.rolls,                // this turn's own rolls; saved rolls are on the player
    rollsUsed: 0,
    called: null,         // the cell called this turn (Yamb's Called column, Hooligan)
    tally: 0,             // points already made on a Hooligan call (five matches, then roll again)
    tallied: false,       // the dice showing were already added to the tally
    power: mode.powerDie ? { face: 0, held: false, locked: false, granted: false } : null,
    secondFill: false,    // Power Up's Double: a second box for the same dice
    status: "playing",    // "playing" or "over"
    winner: null,         // index of an instant winner (served Generala)
    seq: 0,               // bumps on every change, so stale bot moves can be dropped
    log: [],              // finished fills: { player, dice, cell, score, extra }
    rand,
  };
}

export const currentPlayer = (g) => g.players[g.turn];
export const hasRolled = (g) => g.rollsUsed > 0;

// Rolls the current player can still make this turn, saved ones included.
export function rollsAvailable(g, mode) {
  if (g.secondFill) return 0;
  return g.rollsLeft + (mode.bank ? currentPlayer(g).banked : 0);
}

// What scoring needs to know about this turn.
export function turnOf(g) {
  return {
    served: g.rollsUsed === 1, rollNumber: g.rollsUsed, called: g.called,
    tally: g.tally, tallied: g.tallied, mult: g.power ? powerMult(g.power.face) : 1,
  };
}

// ---------- Calls ----------

const callColumns = (mode) => columnsOf(mode).map((c, i) => (c.order === "called" ? i : -1)).filter((i) => i >= 0);

// True when this turn has to be called before the player can keep dice,
// roll again or score.
//  - Hooligan: after any roll, until a box is called (or the rolls run out).
//  - Yamb: once every column but Called is full.
export function mustCall(g, mode) {
  if (g.called || !hasRolled(g) || g.status !== "playing") return false;
  if (mode.call === "any") return rollsAvailable(g, mode) > 0;
  const cc = callColumns(mode);
  if (!cc.length) return false;
  const card = currentPlayer(g).card;
  return g.cells.every((c) => cc.includes(c.col) || card[c.id] !== null);
}

// Cells the current player may call right now.
export function callable(g, mode) {
  if (g.called || !hasRolled(g) || g.secondFill || g.status !== "playing") return [];
  const card = currentPlayer(g).card;
  if (mode.call === "any") {
    if (rollsAvailable(g, mode) <= 0) return [];
    return g.cells.filter((c) => card[c.id] === null).map((c) => c.id);
  }
  const cc = callColumns(mode);
  if (!cc.length || g.rollsUsed !== 1) return [];
  return g.cells.filter((c) => cc.includes(c.col) && card[c.id] === null).map((c) => c.id);
}

export function call(g, mode, id) {
  if (!callable(g, mode).includes(id)) return { ok: false, error: "You can't call that box now." };
  g.called = id;
  if (mode.call === "any") lockMatches(g, mode);
  g.seq++;
  return { ok: true };
}

// Hooligan: dice matching the called number are set aside. Five matches with
// rolls to spare score at once, and all five are rolled again.
function lockMatches(g, mode) {
  const face = g.cells.find((c) => c.id === g.called).box.face;
  if (!face || g.tallied) return;
  g.dice.forEach((v, i) => { if (v === face) { g.locked[i] = true; g.held[i] = true; } });
  if (g.locked.every(Boolean) && rollsAvailable(g, mode) > 0) {
    g.tally += face * mode.dice;
    g.tallied = true;
    g.locked.fill(false);
    g.held.fill(false);
  }
}

// ---------- Rolling and keeping ----------

export function roll(g, mode) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (g.secondFill) return { ok: false, error: "Pick your second box." };
  if (rollsAvailable(g, mode) <= 0) return { ok: false, error: "No rolls left. Choose a box." };
  const hooliganOpen = mode.call === "any" && !g.called && hasRolled(g);
  if (mustCall(g, mode) && !hooliganOpen) return { ok: false, error: "Call a row first." };
  const first = !hasRolled(g);
  const all = first || hooliganOpen || g.tallied;
  const rolled = g.dice.map((_, i) => all || !g.held[i]);
  rolled.forEach((r, i) => { if (r) g.dice[i] = rollDie(g.rand, mode.faces); });
  if (all) { g.held.fill(false); g.locked.fill(false); }
  g.tallied = false;
  const p = g.power;
  const powerRolled = !!p && (first || !p.held);
  if (powerRolled) p.face = rollDie(g.rand, 6);
  if (g.rollsLeft > 0) g.rollsLeft--; else currentPlayer(g).banked--;
  g.rollsUsed++;
  if (p) {
    if (p.face === 5) { g.rollsLeft = 0; p.held = true; p.locked = true; }                       // Freeze
    if (p.face === 6 && !p.granted) { p.granted = true; g.rollsLeft++; p.held = true; p.locked = true; } // Power
  }
  if (g.called && mode.call === "any") lockMatches(g, mode);
  g.seq++;
  return { ok: true, rolled: p ? rolled.concat([powerRolled]) : rolled };
}

// Die i (the power die is index mode.dice). value undefined toggles.
export function setHeld(g, mode, i, value) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (!hasRolled(g)) return { ok: false, error: "Roll first." };
  const isPower = !!g.power && i === mode.dice;
  if (!isPower && (i < 0 || i >= mode.dice)) return { ok: false, error: "No such die." };
  const now = isPower ? g.power.held : g.held[i];
  const want = value === undefined ? !now : !!value;
  if (want === now) return { ok: true };
  if (rollsAvailable(g, mode) <= 0) return { ok: false, error: "No rolls left. Choose a box." };
  if (mustCall(g, mode)) return { ok: false, error: mode.call === "any" ? "Call a box first, or roll all five again." : "Call a row first." };
  if (isPower) {
    if (g.power.locked) return { ok: false, error: "The power die stays put this turn." };
    g.power.held = want;
  } else {
    if (g.locked[i]) return { ok: false, error: "Dice matching your call stay set aside." };
    g.held[i] = want;
  }
  g.seq++;
  return { ok: true };
}

// ---------- Scoring ----------

function boxScore(b, dice, ctx, mode) {
  if (mode.bestFive && dice.length > 5) {
    // "Best" is the highest score, or the lowest for a box like Yamb's Min.
    const pick = b.best === "low" ? Math.min : Math.max;
    let best = b.best === "low" ? Infinity : -Infinity;
    for (let skip = 0; skip < dice.length; skip++) best = pick(best, b.score(dice.filter((_, i) => i !== skip), ctx));
    return best;
  }
  return b.score(dice, ctx);
}

// Every open cell for this card and these dice:
// { id, cell, score, extra, allowed, why }.
// "allowed" is false when a rule forbids the cell this turn; "why" says which.
// turn: see turnOf().
export function options(cells, card, dice, mode, settings, turn = {}) {
  const cols = columnsOf(mode);
  const ncols = cols.length;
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
  // Columns filled in a fixed order: only the next open cell may be used.
  const nextInOrder = new Map();
  cols.forEach((col, ci) => {
    if (col.order !== "down" && col.order !== "up") return;
    const inCol = cells.filter((c) => c.col === ci && card[c.id] === null);
    const next = col.order === "down" ? inCol[0] : inCol[inCol.length - 1];
    if (next) nextInOrder.set(ci, next.id);
  });
  const colors = mode.faceColor ? dice.map((v, i) => mode.faceColor(v, i)) : null;
  const mult = turn.mult || 1;

  const out = [];
  for (const c of cells) {
    if (card[c.id] !== null) continue;
    const b = c.box;
    const order = cols[c.col].order;
    // ctx.filled(boxId): what this card holds in another box of the same column.
    const mine = turn.called === c.id;
    const ctx = {
      wild: wild && b.section === "lower", served: !!turn.served, rollNumber: turn.rollNumber || 0, settings, colors,
      tally: mine ? turn.tally || 0 : 0, tallied: mine && !!turn.tallied,
      filled: (id) => card[cellId(id, c.col, ncols)],
    };
    let score = boxScore(b, dice, ctx, mode);
    if (forced && b.section === "upper" && b.face !== dice[0]) score = 0;
    score *= mult;
    let allowed = true, why = "";
    if (wildIds && !wildIds.has(c.id)) { allowed = false; why = "wild"; }
    if (nextInOrder.has(c.col) && nextInOrder.get(c.col) !== c.id) { allowed = false; why = "order"; }
    if (order === "hand" && turn.rollNumber !== 1) { allowed = false; why = "hand"; }
    if (order === "called" && !mine) { allowed = false; why = "call"; }
    if (turn.called && !mine) { allowed = false; why = "called"; }
    if (b.after && card[cellId(b.after, c.col, ncols)] === null) { allowed = false; why = "after"; }
    let extra = 0;
    if (fa && fa.extra && fiveAlike && settings.extraBonus !== "off" && card[cellId(fa.box, c.col, ncols)] === fa.score) extra = fa.extra;
    out.push({ id: c.id, cell: c, score, extra, allowed, why });
  }
  // No legal box (Yamb: only Hand and Called boxes left, past the first roll
  // and not called): write zero in an open Hand box, or else in any open box.
  if (out.length && !out.some((o) => o.allowed)) {
    const hand = out.filter((o) => cols[o.cell.col].order === "hand");
    for (const o of hand.length ? hand : out) { o.allowed = true; o.why = "late"; o.score = 0; o.extra = 0; }
  }
  return out;
}

export function optionsFor(g, mode) {
  return options(g.cells, currentPlayer(g).card, g.dice, mode, g.settings, turnOf(g));
}

function bonusFor(rule, value) {
  if (!rule) return 0;
  if (rule.steps) {
    let b = 0;
    for (const [at, bonus] of rule.steps) if (value >= at) b = bonus;
    return b;
  }
  return value >= rule.threshold ? rule.bonus : 0;
}

// The first bonus step: the number shown as the target on the card.
export const bonusTarget = (rule) => (rule ? rule.threshold ?? rule.steps[0][0] : 0);

// Totals per column and overall (columns weighted by their multiplier).
// Sections: "upper" (numbers, with mode.upperBonus), "color" (with
// mode.colorBonus), "middle" (counted only through mode.middle), the rest lower.
export function totals(player, mode, cells) {
  const cols = columnsOf(mode);
  const ncols = cols.length;
  const per = cols.map((col, ci) => {
    let upper = 0, color = 0, lower = 0;
    for (const c of cells) {
      if (c.col !== ci) continue;
      const v = player.card[c.id] ?? 0;
      if (c.box.section === "upper") upper += v;
      else if (c.box.section === "color") color += v;
      else if (c.box.section !== "middle") lower += v;
    }
    const bonus = bonusFor(mode.upperBonus, upper);
    const colorBonus = bonusFor(mode.colorBonus, color);
    const middle = mode.middle ? mode.middle((id) => player.card[cellId(id, ci, ncols)]) : 0;
    const extra = player.extra[ci] || 0;
    return { upper, bonus, color, colorBonus, middle, lower, extra, total: upper + bonus + color + colorBonus + middle + lower + extra, mult: col.mult || 1 };
  });
  const add = (k) => per.reduce((a, p) => a + p[k], 0);
  return {
    columns: per,
    upper: add("upper"), bonus: add("bonus"), color: add("color"), colorBonus: add("colorBonus"),
    middle: add("middle"), lower: add("lower"), extra: add("extra"),
    total: per.reduce((a, p) => a + p.total * p.mult, 0),
  };
}

// Match points (Balut), or null when the mode is won on score.
export function pointsOf(player, mode, cells, settings) {
  return mode.points ? mode.points(player, cells, settings, totals(player, mode, cells).total) : null;
}

// Score the current dice in cell `id`; pass the turn unless a Double needs a second box.
export function fill(g, mode, id) {
  if (g.status !== "playing") return { ok: false, error: "The game is over." };
  if (!hasRolled(g)) return { ok: false, error: "Roll first." };
  if (mustCall(g, mode)) return { ok: false, error: mode.call === "any" ? "Call a box first, or roll all five again." : "Call a row first." };
  const p = currentPlayer(g);
  const opt = optionsFor(g, mode).find((o) => o.id === id);
  if (!opt) return { ok: false, error: "That box is already filled." };
  if (!opt.allowed) {
    const why = {
      wild: "A wild five-alike has to go in its number box first.", order: "That column is filled in order.",
      hand: "That column only takes dice from your first roll.", call: "Call that box after your first roll to use it.",
      called: "This turn goes in the box you called.", after: "Fill the boxes above it first.",
    };
    return { ok: false, error: why[opt.why] || "You can't use that box now." };
  }
  const served = g.rollsUsed === 1;
  p.card[id] = opt.score;
  p.extra[opt.cell.col] += opt.extra;
  // Saved rolls: unused rolls carry over (always, or only after a big combo).
  if (mode.bank === "always" || (mode.bank === "combo" && opt.cell.box.banks && opt.score > 0)) p.banked += g.rollsLeft;
  g.log.push({ player: g.turn, dice: g.dice.slice(), cell: id, score: opt.score, extra: opt.extra, served });
  // Served five-alike in an instant-win box (Generala) ends the game.
  if (opt.cell.box.instantWin && served && isFiveAlike(g.dice) && opt.score > 0) {
    g.winner = g.turn;
    g.status = "over";
    g.seq++;
    return { ok: true, score: opt.score, extra: opt.extra, instantWin: true };
  }
  // Power Up's Double: the same dice go in a second box, if one is open.
  if (g.power && g.power.face === 4 && !g.secondFill) {
    g.secondFill = true;
    if (optionsFor(g, mode).some((o) => o.allowed)) {
      g.rollsLeft = 0;
      g.seq++;
      return { ok: true, score: opt.score, extra: opt.extra, second: true };
    }
  }
  nextTurn(g, mode);
  return { ok: true, score: opt.score, extra: opt.extra };
}

function nextTurn(g, mode) {
  g.dice.fill(0);
  g.held.fill(false);
  g.locked.fill(false);
  g.rollsLeft = mode.rolls;
  g.rollsUsed = 0;
  g.called = null;
  g.tally = 0;
  g.tallied = false;
  g.secondFill = false;
  if (g.power) g.power = { face: 0, held: false, locked: false, granted: false };
  g.seq++;
  const done = g.players.every((p) => g.cells.every((c) => p.card[c.id] !== null));
  if (done) { g.status = "over"; return; }
  // Skip anyone whose card is already full (a Double can finish a card early).
  for (let k = 0; k < g.players.length; k++) {
    g.turn = (g.turn + 1) % g.players.length;
    if (g.turn === 0) g.round++;
    if (g.cells.some((c) => currentPlayer(g).card[c.id] === null)) return;
  }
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

// ---------- Saving and restoring ----------

// A game as plain data (no random generator, no box functions), for the
// server to send, and for saving so a game survives a refresh or a restart.
export function exportGame(g) {
  return {
    modeId: g.modeId, settings: g.settings,
    players: g.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot, card: p.card, extra: p.extra, banked: p.banked })),
    turn: g.turn, round: g.round, dice: g.dice, held: g.held, locked: g.locked,
    rollsLeft: g.rollsLeft, rollsUsed: g.rollsUsed, called: g.called, tally: g.tally, tallied: g.tallied,
    power: g.power, secondFill: g.secondFill, status: g.status, winner: g.winner, seq: g.seq,
  };
}

// The game back from exportGame(). mode must be resolved for its settings.
// Throws if the data doesn't fit the mode (an old save from another version).
export function importGame(data, mode, rand = fairRandom()) {
  const cells = cellsOf(mode, data.settings);
  const g = structuredClone(data);
  if (g.modeId !== mode.id || g.dice.length !== mode.dice || !g.players.length) throw new Error("Saved game doesn't match its mode");
  for (const p of g.players) {
    if (cells.some((c) => !(c.id in p.card)) || Object.keys(p.card).length !== cells.length) throw new Error("Saved card doesn't match its mode");
  }
  return { ...g, cells, log: [], rand };
}

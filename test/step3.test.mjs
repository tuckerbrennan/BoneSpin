// Rules tests for the step 3 modes: Rainbow, Yamb, Hooligan and Power Up,
// and the engine features they need (colored dice, calls, set-aside dice,
// the power die, middle scores, best-five scoring).
import test from "node:test";
import assert from "node:assert/strict";
import {
  createGame, options, cellsOf, resolveSettings, resolveMode, totals, roll, setHeld, fill, call,
  callable, mustCall, optionsFor, rollsAvailable,
} from "../public/engine.js";
import { rainbow, rainbowColor, RAINBOW_COLORS } from "../public/modes/rainbow.js";
import { yamb } from "../public/modes/yamb.js";
import { hooligan } from "../public/modes/hooligan.js";
import { powerUp } from "../public/modes/powerup.js";

// Score of these dice in a box (first column) on an empty card.
function scorer(base, settings = {}, turn = {}) {
  const mode = resolveMode(base, settings);
  const s = resolveSettings(base, settings);
  const cells = cellsOf(mode, s);
  const card = Object.fromEntries(cells.map((c) => [c.id, null]));
  return (dice, box) => {
    const o = options(cells, card, dice, mode, s, turn).find((x) => x.cell.box.id === box && x.cell.col === 0);
    assert.ok(o, `no box ${box}`);
    return o.score;
  };
}

// Dice (and the power die) come out in exactly this order.
function rigged(values) {
  let i = 0;
  return () => (values[i++ % values.length] - 1) / 6 + 0.01;
}

const solo = (mode, rand, settings = {}) => createGame({ mode, settings, players: [{ id: "a", name: "A" }], rand });
const allowedIds = (g, mode) => optionsFor(g, mode).filter((o) => o.allowed).map((o) => o.id);

// ---------- Rainbow ----------

test("Rainbow: across the five dice, every number comes in every color", () => {
  for (let v = 1; v <= 6; v++) {
    const colors = new Set([0, 1, 2, 3, 4].map((i) => rainbowColor(v, i)));
    assert.equal(colors.size, 5);
  }
  assert.deepEqual(RAINBOW_COLORS, ["red", "blue", "green", "yellow", "purple"]);
});

test("Rainbow: color boxes and combos", () => {
  const s = scorer(rainbow);
  // 1-1-1-1-1: one die of each color
  assert.equal(s([1, 1, 1, 1, 1], "rainbow"), 35);
  assert.equal(s([1, 1, 1, 1, 1], "five"), 50);
  assert.equal(s([1, 1, 1, 1, 1], "reds"), 1);
  assert.equal(s([1, 1, 1, 1, 1], "flush"), 0);
  // 1-5-4-3-2: all red, and a long ladder
  assert.equal(s([1, 5, 4, 3, 2], "flush"), 45);
  assert.equal(s([1, 5, 4, 3, 2], "reds"), 15);
  assert.equal(s([1, 5, 4, 3, 2], "blues"), 0);
  assert.equal(s([1, 5, 4, 3, 2], "fourcolor"), 15);
  assert.equal(s([1, 5, 4, 3, 2], "long"), 40);
  assert.equal(s([1, 5, 4, 3, 2], "rainbow"), 0);
  // three red, two blue
  assert.equal(s([1, 5, 4, 4, 3], "painted"), 25);
  assert.equal(s([1, 5, 4, 4, 3], "fourcolor"), 0);
  assert.equal(s([1, 5, 4, 4, 3], "blues"), 7);
  assert.equal(s([2, 2, 2, 6, 6], "pairtrio"), 25);
  assert.equal(s([2, 2, 2, 6, 6], "trio"), 18);
  assert.equal(s([2, 2, 2, 2, 6], "quad"), 14);
  assert.equal(s([1, 2, 3, 4, 6], "anything"), 16);
});

test("Rainbow: number bonus and color bonus", () => {
  const cells = cellsOf(rainbow, {});
  const card = Object.fromEntries(cells.map((c) => [c.id, null]));
  Object.assign(card, { ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18, reds: 15, blues: 15, greens: 15, yellows: 15, purples: 15 });
  const t = totals({ card, extra: [0] }, rainbow, cells);
  assert.equal(t.bonus, 35);
  assert.equal(t.color, 75);
  assert.equal(t.colorBonus, 25);
  assert.equal(t.total, 63 + 35 + 75 + 25);
  card.purples = 14;
  assert.equal(totals({ card, extra: [0] }, rainbow, cells).colorBonus, 0);
});

// ---------- Yamb ----------

test("Yamb: settings shape the card", () => {
  const plain = resolveMode(yamb, {});
  assert.equal(plain.dice, 5);
  assert.deepEqual(plain.columns.map((c) => c.label), ["↓", "↑", "Free", "Call"]);
  assert.equal(cellsOf(plain, resolveSettings(yamb, {})).length, 52);
  const s = { dice: "6", hand: "on", twoPairs: "on" };
  const big = resolveMode(yamb, s);
  assert.equal(big.dice, 6);
  assert.deepEqual(big.columns.map((c) => c.label), ["↓", "↑", "Free", "Hand", "Call"]);
  assert.equal(cellsOf(big, resolveSettings(yamb, s)).length, 70);
});

test("Yamb: rows", () => {
  const s = scorer(yamb);
  assert.equal(s([4, 4, 4, 1, 2], "trio"), 22);
  assert.equal(s([4, 4, 4, 4, 2], "trio"), 22);
  assert.equal(s([2, 2, 5, 5, 5], "fullhouse"), 49);
  assert.equal(s([6, 6, 6, 6, 1], "poker"), 64);
  assert.equal(s([3, 3, 3, 3, 3], "yamb"), 65);
  assert.equal(s([6, 6, 5, 5, 4], "max"), 26);
  assert.equal(s([1, 1, 2, 2, 3], "min"), 9);
  assert.equal(scorer(yamb, {}, { rollNumber: 1 })([5, 4, 3, 2, 1], "straight"), 66);
  assert.equal(scorer(yamb, {}, { rollNumber: 2 })([5, 4, 3, 2, 1], "straight"), 56);
  assert.equal(scorer(yamb, {}, { rollNumber: 3 })([2, 3, 4, 5, 6], "straight"), 46);
  assert.equal(scorer(yamb, { twoPairs: "on" })([6, 6, 5, 5, 1], "twopairs"), 32);
  // Six dice: the best five count.
  const six = scorer(yamb, { dice: "6" }, { rollNumber: 1 });
  assert.equal(six([6, 6, 6, 6, 6, 1], "yamb"), 80);
  assert.equal(six([1, 2, 3, 4, 5, 5], "straight"), 66);
  assert.equal(six([6, 6, 5, 5, 4, 1], "max"), 26);
  assert.equal(six([6, 6, 5, 5, 4, 1], "min"), 21);
});

test("Yamb: middle score and number bonus", () => {
  const mode = resolveMode(yamb, {});
  const cells = cellsOf(mode, {});
  const card = Object.fromEntries(cells.map((c) => [c.id, null]));
  Object.assign(card, { "ones@2": 3, "max@2": 28, "min@2": 8, "twos@2": 6, "threes@2": 9, "fours@2": 12, "fives@2": 15, "sixes@2": 18 });
  const col = totals({ card, extra: [0, 0, 0, 0] }, mode, cells).columns[2];
  assert.equal(col.middle, (28 - 8) * 3);
  assert.equal(col.upper, 63);
  assert.equal(col.bonus, 30);
  assert.equal(col.total, 63 + 30 + 60);      // Max and Min aren't added themselves
  card["min@2"] = null;
  assert.equal(totals({ card, extra: [0, 0, 0, 0] }, mode, cells).columns[2].middle, 0);
});

test("Yamb: down, up and free columns", () => {
  const mode = resolveMode(yamb, {});
  const g = solo(mode, rigged([2, 3, 4, 5, 6]));
  roll(g, mode);
  const ok = allowedIds(g, mode);
  assert.ok(ok.includes("ones@0") && !ok.includes("twos@0"));          // down: top first
  assert.ok(ok.includes("yamb@1") && !ok.includes("poker@1"));         // up: bottom first
  assert.ok(ok.includes("straight@2") && ok.includes("ones@2"));       // free: anything
  assert.ok(!ok.some((id) => id.endsWith("@3")));                      // called: only after a call
  assert.equal(fill(g, mode, "twos@0").error, "That column is filled in order.");
  assert.ok(fill(g, mode, "straight@2").ok);
  assert.equal(g.players[0].card["straight@2"], 66);
});

test("Yamb: calling a row", () => {
  const mode = resolveMode(yamb, {});
  const g = solo(mode, rigged([6, 6, 6, 2, 1]));
  roll(g, mode);
  assert.equal(callable(g, mode).length, 13);
  assert.ok(callable(g, mode).every((id) => id.endsWith("@3")));
  assert.ok(call(g, mode, "trio@3").ok);
  assert.deepEqual(allowedIds(g, mode), ["trio@3"]);
  assert.equal(fill(g, mode, "ones@0").error, "This turn goes in the box you called.");
  roll(g, mode);
  assert.equal(callable(g, mode).length, 0);                           // only right after the first roll
  assert.ok(fill(g, mode, "trio@3").ok);
  // Calling is only possible straight after the first roll.
  roll(g, mode); roll(g, mode);
  assert.deepEqual(callable(g, mode), []);
});

test("Yamb: once the other columns are full, every turn is called", () => {
  const mode = resolveMode(yamb, {});
  const g = solo(mode, rigged([1, 2, 3, 4, 5]));
  for (const c of g.cells) if (c.col !== 3) g.players[0].card[c.id] = 0;
  roll(g, mode);
  assert.ok(mustCall(g, mode));
  assert.equal(roll(g, mode).error, "Call a row first.");
  assert.equal(setHeld(g, mode, 0, true).error, "Call a row first.");
  assert.equal(fill(g, mode, "ones@3").error, "Call a row first.");
  assert.ok(call(g, mode, "straight@3").ok);
  assert.ok(!mustCall(g, mode));
  assert.ok(fill(g, mode, "straight@3").ok);
  assert.equal(g.players[0].card["straight@3"], 66);
});

test("Yamb: the Hand column only takes first-roll dice", () => {
  const settings = { hand: "on" };
  const mode = resolveMode(yamb, settings);
  const g = solo(mode, rigged([3]), settings);
  roll(g, mode);
  assert.ok(allowedIds(g, mode).includes("yamb@3"));
  roll(g, mode);
  assert.ok(!allowedIds(g, mode).includes("yamb@3"));
  assert.equal(fill(g, mode, "yamb@3").error, "That column only takes dice from your first roll.");
  // With only Hand and Called boxes left and no call, write zero in a Hand box.
  const h = solo(mode, rigged([3]), settings);
  for (const c of h.cells) if (c.col < 3) h.players[0].card[c.id] = 0;
  roll(h, mode); roll(h, mode);
  const ok = optionsFor(h, mode).filter((o) => o.allowed);
  assert.ok(ok.length > 0 && ok.every((o) => o.cell.col === 3 && o.score === 0));
});

// ---------- Hooligan ----------

test("Hooligan: you must call before keeping, scoring or rolling just some dice", () => {
  const g = solo(hooligan, rigged([3, 3, 1, 2, 5, 6, 6, 6, 6, 6]));
  roll(g, hooligan);
  assert.ok(mustCall(g, hooligan));
  assert.equal(callable(g, hooligan).length, 7);
  assert.equal(setHeld(g, hooligan, 0, true).error, "Call a box first, or roll all five again.");
  assert.equal(fill(g, hooligan, "threes").error, "Call a box first, or roll all five again.");
  const res = roll(g, hooligan);                     // roll all five again
  assert.ok(res.ok);
  assert.deepEqual(res.rolled, [true, true, true, true, true]);
  assert.deepEqual(g.dice, [6, 6, 6, 6, 6]);
  assert.equal(rollsAvailable(g, hooligan), 1);
});

test("Hooligan: called number dice are set aside", () => {
  const g = solo(hooligan, rigged([3, 3, 1, 2, 5, /* roll 2 */ 3, 4, 4, /* roll 3 */ 3, 1]));
  roll(g, hooligan);
  assert.ok(call(g, hooligan, "threes").ok);
  assert.deepEqual(g.locked, [true, true, false, false, false]);
  assert.equal(setHeld(g, hooligan, 0, false).error, "Dice matching your call stay set aside.");
  roll(g, hooligan);
  assert.deepEqual(g.dice.slice(0, 2), [3, 3]);
  assert.deepEqual(g.locked, [true, true, true, false, false]);
  roll(g, hooligan);
  assert.deepEqual(g.locked, [true, true, true, true, false]);
  assert.deepEqual(allowedIds(g, hooligan), ["threes"]);
  assert.ok(fill(g, hooligan, "threes").ok);
  assert.equal(g.players[0].card.threes, 12);
});

test("Hooligan: five matches with a roll to spare score, then all five roll again", () => {
  const g = solo(hooligan, rigged([4, 4, 4, 4, 4, /* again */ 4, 4, 1, 2, 3, /* last */ 1, 1, 4]));
  roll(g, hooligan);
  call(g, hooligan, "fours");
  assert.equal(g.tally, 20);
  assert.ok(g.tallied);
  assert.equal(optionsFor(g, hooligan).find((o) => o.id === "fours").score, 20);   // not counted twice
  const res = roll(g, hooligan);
  assert.deepEqual(res.rolled, [true, true, true, true, true]);
  assert.equal(optionsFor(g, hooligan).find((o) => o.id === "fours").score, 28);
  roll(g, hooligan);
  assert.ok(fill(g, hooligan, "fours").ok);
  assert.equal(g.players[0].card.fours, 32);
});

test("Hooligan: calling Hooligan keeps dice freely; no call means any box at the end", () => {
  const g = solo(hooligan, rigged([1, 2, 3, 4, 6, 5]));
  roll(g, hooligan);
  call(g, hooligan, "hooligan");
  assert.ok(setHeld(g, hooligan, 0, true).ok);
  [1, 2, 3].forEach((i) => setHeld(g, hooligan, i, true));
  roll(g, hooligan);
  assert.deepEqual(g.dice, [1, 2, 3, 4, 5]);
  assert.ok(fill(g, hooligan, "hooligan").ok);
  assert.equal(g.players[0].card.hooligan, 20);

  const h = solo(hooligan, rigged([6, 6, 2, 3, 1]));
  roll(h, hooligan); roll(h, hooligan); roll(h, hooligan);
  assert.ok(!mustCall(h, hooligan));
  assert.ok(fill(h, hooligan, "sixes").ok);
  assert.equal(h.players[0].card.sixes, 12);
});

// ---------- Power Up ----------

test("Power Up: the power die multiplies the box", () => {
  const g = solo(powerUp, rigged([2, 2, 2, 5, 6, /* power */ 3]));
  roll(g, powerUp);
  assert.equal(g.power.face, 3);
  assert.equal(optionsFor(g, powerUp).find((o) => o.id === "trio1").score, 17 * 3);
  assert.equal(optionsFor(g, powerUp).find((o) => o.id === "anynum").score, 18);
  assert.ok(setHeld(g, powerUp, 5, true).ok);           // the power die is index 5
  assert.ok(g.power.held);
});

test("Power Up: Freeze ends the turn; Power adds a roll", () => {
  const f = solo(powerUp, rigged([1, 2, 3, 4, 6, /* power */ 5]));
  roll(f, powerUp);
  assert.equal(rollsAvailable(f, powerUp), 0);
  assert.equal(roll(f, powerUp).ok, false);
  assert.equal(optionsFor(f, powerUp).find((o) => o.id === "short1").score, 30);

  const p = solo(powerUp, rigged([1, 2, 3, 4, 6, /* power */ 6]));
  roll(p, powerUp);
  assert.equal(rollsAvailable(p, powerUp), 3);           // 2 left + 1 for Power
  assert.ok(p.power.locked && p.power.held);
  assert.equal(setHeld(p, powerUp, 5, false).error, "The power die stays put this turn.");
  assert.equal(optionsFor(p, powerUp).find((o) => o.id === "short1").score, 90);
  roll(p, powerUp); roll(p, powerUp); roll(p, powerUp);
  assert.equal(p.rollsUsed, 4);
  assert.equal(p.power.face, 6);
});

test("Power Up: Double scores the dice in two boxes", () => {
  const g = solo(powerUp, rigged([5, 5, 5, 5, 5, /* power */ 4]));
  roll(g, powerUp);
  const first = fill(g, powerUp, "bs1");
  assert.ok(first.second);
  assert.equal(g.players[0].card.bs1, 100);
  assert.ok(g.secondFill);
  assert.equal(roll(g, powerUp).ok, false);
  assert.ok(allowedIds(g, powerUp).includes("bs2"));     // BoneSpin 2 opens once 1 is filled
  assert.ok(fill(g, powerUp, "quad1").ok);
  assert.equal(g.players[0].card.quad1, 50);
  assert.ok(!g.secondFill);
  assert.equal(g.rollsUsed, 0);
});

test("Power Up: BoneSpin boxes in order, and the stepped number bonus", () => {
  const g = solo(powerUp, rigged([3, 3, 3, 3, 3, /* power */ 1]));
  roll(g, powerUp);
  assert.equal(fill(g, powerUp, "bs2").error, "Fill the boxes above it first.");
  const cells = cellsOf(powerUp, {});
  const card = Object.fromEntries(cells.map((c) => [c.id, null]));
  const t = (upper) => { card.sixes = upper; return totals({ card, extra: [0] }, powerUp, cells).bonus; };
  assert.equal(t(149), 0);
  assert.equal(t(150), 50);
  assert.equal(t(200), 100);
  assert.equal(t(300), 200);
});

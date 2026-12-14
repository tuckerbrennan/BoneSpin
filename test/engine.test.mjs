// Rules tests for the engine and Classic mode: node --test test/
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, options as rawOptions, cellsOf, totals, roll, setHeld, fill, standings, seededRandom } from "../public/engine.js";
import { classic } from "../public/modes/classic.js";

const S = { wildRule: "forced", extraBonus: "on" };
const CELLS = cellsOf(classic, S);
const options = (card, dice, mode, settings) => rawOptions(CELLS, card, dice, mode, settings);
const extraBonusFor = (card, dice, mode, settings) => Math.max(0, ...options(card, dice, mode, settings).map((o) => o.extra));
const emptyCard = () => Object.fromEntries(classic.boxes.map((b) => [b.id, null]));
const scoreOf = (dice, box, card = emptyCard(), settings = S) =>
  options(card, dice, classic, settings).find((o) => o.id === box).score;

test("number boxes add up their number", () => {
  assert.equal(scoreOf([1, 1, 3, 1, 6], "ones"), 3);
  assert.equal(scoreOf([2, 2, 2, 5, 6], "twos"), 6);
  assert.equal(scoreOf([3, 4, 4, 4, 6], "fours"), 12);
  assert.equal(scoreOf([6, 6, 6, 6, 6], "sixes"), 30);
  assert.equal(scoreOf([1, 2, 3, 4, 5], "sixes"), 0);
});

test("trio and quad score all five dice", () => {
  assert.equal(scoreOf([3, 3, 3, 5, 6], "trio"), 20);
  assert.equal(scoreOf([3, 3, 4, 5, 6], "trio"), 0);
  assert.equal(scoreOf([2, 2, 2, 2, 6], "quad"), 14);
  assert.equal(scoreOf([2, 2, 2, 2, 2], "quad"), 10);
  assert.equal(scoreOf([2, 2, 2, 6, 6], "quad"), 0);
});

test("pair + trio needs a trio and a pair of another number", () => {
  assert.equal(scoreOf([4, 4, 4, 1, 1], "pairtrio"), 25);
  assert.equal(scoreOf([4, 4, 1, 1, 2], "pairtrio"), 0);
  assert.equal(scoreOf([5, 5, 5, 5, 5], "pairtrio"), 0); // first five-alike isn't wild
});

test("ladders", () => {
  assert.equal(scoreOf([1, 2, 3, 4, 6], "short"), 30);
  assert.equal(scoreOf([3, 4, 5, 6, 6], "short"), 30);
  assert.equal(scoreOf([1, 2, 3, 5, 6], "short"), 0);
  assert.equal(scoreOf([2, 3, 4, 5, 6], "long"), 40);
  assert.equal(scoreOf([1, 2, 3, 4, 5], "long"), 40);
  assert.equal(scoreOf([1, 2, 3, 4, 6], "long"), 0);
});

test("BoneSpin and Anything", () => {
  assert.equal(scoreOf([4, 4, 4, 4, 4], "bonespin"), 50);
  assert.equal(scoreOf([4, 4, 4, 4, 3], "bonespin"), 0);
  assert.equal(scoreOf([1, 2, 3, 4, 6], "anything"), 16);
});

test("number bonus at 63", () => {
  const p = { card: { ...emptyCard(), ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18 }, extra: [0] };
  const t = totals(p, classic, CELLS);
  assert.deepEqual([t.upper, t.bonus, t.lower, t.extra, t.total], [63, 35, 0, 0, 98]);
  p.card.ones = 2;
  assert.equal(totals(p, classic, CELLS).bonus, 0);
});

test("wild five-alike, forced: number box first", () => {
  const card = { ...emptyCard(), bonespin: 50 };
  const opts = options(card, [3, 3, 3, 3, 3], classic, S);
  assert.deepEqual(opts.filter((o) => o.allowed).map((o) => o.id), ["threes"]);
  assert.equal(opts.find((o) => o.id === "threes").score, 15);
  assert.equal(extraBonusFor(card, [3, 3, 3, 3, 3], classic, S), 100);
});

test("wild five-alike, forced: then any lower box, scoring in full", () => {
  const card = { ...emptyCard(), bonespin: 50, threes: 9 };
  const opts = options(card, [3, 3, 3, 3, 3], classic, S);
  const allowed = opts.filter((o) => o.allowed).map((o) => o.id);
  assert.deepEqual(allowed, ["trio", "quad", "pairtrio", "short", "long", "anything"]);
  const by = Object.fromEntries(opts.map((o) => [o.id, o.score]));
  assert.equal(by.pairtrio, 25);
  assert.equal(by.short, 30);
  assert.equal(by.long, 40);
  assert.equal(by.trio, 15);
});

test("wild five-alike, forced: zero in a number box when the lower boxes are full", () => {
  const card = { ...emptyCard(), bonespin: 50, threes: 9, trio: 10, quad: 10, pairtrio: 25, short: 30, long: 40, anything: 20 };
  const opts = options(card, [3, 3, 3, 3, 3], classic, S);
  assert.ok(opts.every((o) => o.allowed));
  assert.ok(opts.every((o) => o.score === 0));
});

test("no extra bonus when BoneSpin holds 0, or when the setting is off", () => {
  assert.equal(extraBonusFor({ ...emptyCard(), bonespin: 0 }, [6, 6, 6, 6, 6], classic, S), 0);
  assert.equal(extraBonusFor({ ...emptyCard(), bonespin: 50 }, [6, 6, 6, 6, 6], classic, { ...S, extraBonus: "off" }), 0);
  // Wild rule still applies with BoneSpin at 0.
  const opts = options({ ...emptyCard(), bonespin: 0 }, [6, 6, 6, 6, 6], classic, S);
  assert.deepEqual(opts.filter((o) => o.allowed).map((o) => o.id), ["sixes"]);
});

test("wild five-alike, free choice: anywhere, lower boxes in full", () => {
  const card = { ...emptyCard(), bonespin: 50 };
  const opts = options(card, [2, 2, 2, 2, 2], classic, { ...S, wildRule: "free" });
  assert.ok(opts.every((o) => o.allowed));
  const by = Object.fromEntries(opts.map((o) => [o.id, o.score]));
  assert.equal(by.long, 40);
  assert.equal(by.twos, 10);
  assert.equal(by.sixes, 0);
});

test("turn flow: roll, keep, fill, next player", () => {
  const g = createGame({ mode: classic, players: [{ id: "a", name: "A" }, { id: "b", name: "B" }], rand: seededRandom(7) });
  assert.equal(fill(g, classic, "ones").ok, false);           // must roll first
  assert.equal(setHeld(g, classic, 0).ok, false);             // can't keep before rolling
  assert.ok(roll(g, classic).ok);
  const first = g.dice[0];
  assert.ok(setHeld(g, classic, 0, true).ok);
  roll(g, classic); roll(g, classic);
  assert.equal(g.dice[0], first);                             // kept die stays
  assert.equal(roll(g, classic).ok, false);                   // only three rolls
  assert.equal(setHeld(g, classic, 1).ok, false);             // no keeping after the last roll
  assert.ok(fill(g, classic, "anything").ok);
  assert.equal(g.turn, 1);
  assert.equal(g.rollsLeft, 3);
  assert.ok(g.held.every((h) => !h));
  roll(g, classic);
  assert.equal(fill(g, classic, "nope").ok, false);
  assert.ok(fill(g, classic, "anything").ok);
  assert.equal(g.round, 2);
  roll(g, classic);
  assert.equal(fill(g, classic, "anything").ok, false);       // already filled
});

test("standings share places on a tie", () => {
  const g = createGame({ mode: classic, players: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }] });
  g.players[0].card.anything = 20; g.players[1].card.anything = 25; g.players[2].card.anything = 20;
  const s = standings(g, classic);
  assert.deepEqual(s.map((r) => [r.name, r.place]), [["B", 1], ["A", 2], ["C", 2]]);
});

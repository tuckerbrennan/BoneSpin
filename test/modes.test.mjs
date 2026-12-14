// Score tests for every box of the step 2 modes, and the engine features
// they need (columns, fill order, saved rolls, served combos, points).
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, options, cellsOf, resolveSettings, totals, pointsOf, roll, fill, standings, rollsAvailable, seededRandom } from "../public/engine.js";
import { triple } from "../public/modes/triple.js";
import { yacht } from "../public/modes/yacht.js";
import { nordic, nordicOrder } from "../public/modes/nordic.js";
import { bigSix } from "../public/modes/bigsix.js";
import { generala, goldenFifty } from "../public/modes/generala.js";
import { colors } from "../public/modes/colors.js";
import { balut } from "../public/modes/balut.js";
import { cheerio, crag } from "../public/modes/small.js";

// Score of these dice in a box (first column), on an empty card.
function scorer(mode, settings = {}, turn = {}) {
  const s = resolveSettings(mode, settings);
  const cells = cellsOf(mode, s);
  const card = Object.fromEntries(cells.map((c) => [c.id, null]));
  return (dice, box) => {
    const o = options(cells, card, dice, mode, s, turn).find((x) => x.cell.box.id === box && x.cell.col === 0);
    assert.ok(o, `no box ${box}`);
    return o.score;
  };
}

// Force the dice for a test: a game whose rolls come out as given.
function rigged(values) {
  let i = 0;
  return () => (values[i++ % values.length] - 1) / 6 + 0.01;
}

test("Yacht boxes", () => {
  const s = scorer(yacht);
  assert.equal(s([5, 5, 2, 5, 1], "fives"), 15);
  assert.equal(s([3, 3, 3, 6, 6], "fullhouse"), 21);
  assert.equal(s([3, 3, 3, 3, 3], "fullhouse"), 0);
  assert.equal(s([4, 4, 4, 4, 2], "four"), 16);
  assert.equal(s([4, 4, 4, 4, 4], "four"), 16);
  assert.equal(s([4, 4, 4, 2, 2], "four"), 0);
  assert.equal(s([5, 3, 1, 2, 4], "little"), 30);
  assert.equal(s([2, 3, 4, 5, 6], "little"), 0);
  assert.equal(s([2, 3, 4, 5, 6], "big"), 30);
  assert.equal(s([1, 1, 2, 3, 6], "choice"), 13);
  assert.equal(s([6, 6, 6, 6, 6], "yacht"), 50);
  assert.equal(yacht.upperBonus, undefined);
});

test("Nordic boxes count only the matching dice", () => {
  const s = scorer(nordic);
  assert.equal(s([6, 6, 5, 5, 1], "pair"), 12);
  assert.equal(s([6, 6, 5, 5, 1], "twopairs"), 22);
  assert.equal(s([6, 6, 6, 6, 1], "twopairs"), 0);
  assert.equal(s([2, 2, 2, 5, 6], "three"), 6);
  assert.equal(s([2, 2, 2, 2, 6], "four"), 8);
  assert.equal(s([1, 2, 3, 4, 5], "small"), 15);
  assert.equal(s([1, 2, 3, 4, 6], "small"), 0);
  assert.equal(s([2, 3, 4, 5, 6], "large"), 20);
  assert.equal(s([2, 2, 5, 5, 5], "fullhouse"), 19);
  assert.equal(s([1, 2, 3, 4, 6], "chance"), 16);
  assert.equal(s([1, 1, 1, 1, 1], "fivealike"), 50);
  assert.deepEqual(nordic.upperBonus, { threshold: 63, bonus: 50 });
});

test("Nordic in Order: only the next box down may be filled", () => {
  const g = createGame({ mode: nordicOrder, players: [{ id: "a", name: "A" }], rand: seededRandom(3) });
  roll(g, nordicOrder);
  assert.equal(fill(g, nordicOrder, "twos").ok, false);
  assert.ok(fill(g, nordicOrder, "ones").ok);
  roll(g, nordicOrder);
  assert.equal(fill(g, nordicOrder, "chance").ok, false);
  assert.ok(fill(g, nordicOrder, "twos").ok);
  const p = { card: { ones: 2, twos: 4, threes: 6, fours: 8, fives: 10, sixes: 12 }, extra: [0] };
  const cells = cellsOf(nordicOrder, {});
  for (const c of cells) if (!(c.id in p.card)) p.card[c.id] = null;
  assert.equal(totals(p, nordicOrder, cells).bonus, 50);
});

test("Big Six boxes", () => {
  const s = scorer(bigSix);
  assert.equal(s([6, 6, 5, 5, 4, 4], "threepairs"), 30);
  assert.equal(s([6, 6, 5, 5, 4, 3], "threepairs"), 0);
  assert.equal(s([6, 6, 5, 5, 4, 4], "twopairs"), 22);
  assert.equal(s([3, 3, 3, 3, 3, 1], "five"), 15);
  assert.equal(s([3, 3, 3, 3, 3, 1], "four"), 12);
  assert.equal(s([1, 2, 3, 4, 5, 5], "small"), 15);
  assert.equal(s([2, 3, 4, 5, 6, 6], "large"), 20);
  assert.equal(s([1, 2, 3, 4, 5, 6], "full"), 30);
  assert.equal(scorer(bigSix, { fullStraight: "21" })([1, 2, 3, 4, 5, 6], "full"), 21);
  assert.equal(s([6, 6, 6, 2, 2, 1], "fullhouse"), 22);
  assert.equal(s([6, 6, 6, 2, 2, 2], "fullhouse"), 22);   // best trio + pair
  assert.equal(s([6, 6, 6, 2, 2, 2], "castle"), 24);
  assert.equal(s([5, 5, 5, 5, 1, 1], "tower"), 22);
  assert.equal(s([5, 5, 5, 5, 1, 2], "tower"), 0);
  assert.equal(s([1, 1, 2, 3, 4, 6], "chance"), 17);
  assert.equal(s([4, 4, 4, 4, 4, 4], "bigsix"), 100);
  assert.deepEqual(bigSix.upperBonus, { threshold: 84, bonus: 100 });
});

test("Big Six saves unused rolls for later turns", () => {
  const g = createGame({ mode: bigSix, players: [{ id: "a", name: "A" }], rand: seededRandom(9) });
  roll(g, bigSix);
  assert.ok(fill(g, bigSix, "chance").ok);
  assert.equal(g.players[0].banked, 2);
  assert.equal(rollsAvailable(g, bigSix), 5);
  for (let i = 0; i < 5; i++) assert.ok(roll(g, bigSix).ok);
  assert.equal(roll(g, bigSix).ok, false);
  assert.equal(g.players[0].banked, 0);
  assert.ok(fill(g, bigSix, "ones").ok);
});

test("Generala: served bonus and settings", () => {
  const plain = scorer(generala), served = scorer(generala, {}, { served: true });
  assert.equal(plain([1, 2, 3, 4, 5], "straight"), 20);
  assert.equal(served([1, 2, 3, 4, 5], "straight"), 25);
  assert.equal(plain([3, 4, 5, 6, 1], "straight"), 0);
  assert.equal(scorer(generala, { wrap: "on" })([3, 4, 5, 6, 1], "straight"), 20);
  assert.equal(served([2, 2, 3, 3, 3], "fullhouse"), 35);
  assert.equal(scorer(generala, { served: "10" }, { served: true })([2, 2, 3, 3, 3], "fullhouse"), 40);
  assert.equal(plain([6, 6, 6, 6, 1], "poker"), 40);
  assert.equal(served([6, 6, 6, 6, 1], "poker"), 45);
  assert.equal(plain([6, 6, 6, 6, 6], "generala"), 50);
  assert.equal(scorer(generala, { generala: "60" })([6, 6, 6, 6, 6], "generala"), 60);
  assert.equal(cellsOf(generala, resolveSettings(generala, {})).length, 10);
  assert.equal(cellsOf(generala, resolveSettings(generala, { double: "on" })).length, 11);
});

test("Generala: a served five-alike wins on the spot; crossed out, it doesn't", () => {
  const players = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
  const g = createGame({ mode: generala, players, rand: rigged([4]) });
  roll(g, generala);
  const res = fill(g, generala, "generala");
  assert.ok(res.instantWin);
  assert.equal(g.status, "over");
  assert.equal(standings(g, generala)[0].name, "A");

  const h = createGame({ mode: generala, players, rand: rigged([4]) });
  h.players[0].card.generala = 0;
  roll(h, generala);
  assert.ok(!fill(h, generala, "fours").instantWin);
  assert.equal(h.status, "playing");
});

test("Generala: Double Generala needs a scored Generala", () => {
  const g = createGame({ mode: generala, settings: { double: "on" }, players: [{ id: "a", name: "A" }], rand: rigged([2]) });
  roll(g, generala);
  const opts = () => options(g.cells, g.players[0].card, g.dice, generala, g.settings);
  assert.equal(opts().find((o) => o.id === "double").score, 0);     // Generala still open
  g.players[0].card.generala = 0;
  assert.equal(opts().find((o) => o.id === "double").score, 0);     // crossed out
  g.players[0].card.generala = 50;
  assert.ok(fill(g, generala, "double").ok);
  assert.equal(g.players[0].card.double, 100);
});

test("Golden Fifty boxes and spare rolls", () => {
  const s = scorer(goldenFifty);
  assert.equal(s([1, 2, 3, 4, 5], "low"), 15);
  assert.equal(s([2, 3, 4, 5, 6], "high"), 25);
  assert.equal(s([2, 2, 4, 4, 4], "fullhouse"), 30);
  assert.equal(s([5, 5, 5, 5, 5], "fifty"), 50);
  const g = createGame({ mode: goldenFifty, players: [{ id: "a", name: "A" }], rand: rigged([3]) });
  roll(g, goldenFifty);
  fill(g, goldenFifty, "threes");                   // not a combo: nothing saved
  assert.equal(g.players[0].banked, 0);
  roll(g, goldenFifty);
  fill(g, goldenFifty, "fifty");                    // combo on the first roll: 2 saved
  assert.equal(g.players[0].banked, 2);
  roll(g, goldenFifty);
  fill(g, goldenFifty, "low");                      // a zero doesn't save rolls
  assert.equal(g.players[0].banked, 2);
});

test("Colors boxes and stepped bonus", () => {
  const s = scorer(colors);
  assert.equal(s([2, 2, 5, 5, 3], "twopairs"), 17);
  assert.equal(s([2, 2, 3, 3, 1], "twopairs"), 0);
  assert.equal(s([4, 4, 4, 1, 2], "three"), 15);
  assert.equal(s([2, 3, 4, 5, 6], "straight"), 30);
  assert.equal(s([1, 6, 6, 1, 1], "flush"), 35);
  assert.equal(s([2, 5, 5, 2, 3], "flush"), 0);
  assert.equal(s([2, 2, 3, 3, 3], "fullhouse"), 28);
  assert.equal(s([1, 1, 1, 6, 6], "fhcolor"), 35);
  assert.equal(s([1, 1, 1, 5, 5], "fhcolor"), 0);
  assert.equal(s([6, 6, 6, 6, 1], "four"), 50);
  assert.equal(s([1, 2, 3, 4, 4], "anything"), 14);
  assert.equal(s([5, 5, 5, 5, 5], "five"), 75);
  const cells = cellsOf(colors, {});
  const p = (ones) => ({ card: Object.fromEntries(cells.map((c) => [c.id, { ones, twos: 6, threes: 9, fours: 16, fives: 20, sixes: 24 }[c.id] ?? null])), extra: [0] });
  assert.equal(totals(p(0), colors, cells).bonus, 55);   // 75
  assert.equal(totals(p(0), colors, cells).upper, 75);
  assert.equal(totals(p(3), colors, cells).bonus, 75);   // 78
  const q = p(0); q.card.sixes = 18;                     // 69
  assert.equal(totals(q, colors, cells).bonus, 35);
  q.card.sixes = 12;                                     // 63
  assert.equal(totals(q, colors, cells).bonus, 35);
  q.card.sixes = 6;                                      // 57
  assert.equal(totals(q, colors, cells).bonus, 0);
  q.card.sixes = 30; q.card.ones = 0;                    // 81
  assert.equal(totals(q, colors, cells).bonus, 75);
  q.card.sixes = 20;                                     // 71
  assert.equal(totals(q, colors, cells).bonus, 55);
});

test("Triple Play: three columns, multiplied", () => {
  const s = resolveSettings(triple, {});
  const cells = cellsOf(triple, s);
  assert.equal(cells.length, 39);
  const g = createGame({ mode: triple, players: [{ id: "a", name: "A" }], rand: rigged([6]) });
  roll(g, triple);
  assert.ok(fill(g, triple, "bonespin@2").ok);
  const t = totals(g.players[0], triple, g.cells);
  assert.equal(t.total, 150);
  roll(g, triple);
  // Column 3's BoneSpin holds 50, so +100 there; other BoneSpin boxes are open, so no wild rule yet.
  const opts = options(g.cells, g.players[0].card, g.dice, triple, g.settings);
  assert.ok(opts.every((o) => o.allowed));
  assert.equal(opts.find((o) => o.id === "sixes@2").extra, 100);
  assert.equal(opts.find((o) => o.id === "sixes@0").extra, 0);
  fill(g, triple, "anything@2");
  assert.equal(totals(g.players[0], triple, g.cells).total, 3 * (50 + 30 + 100));
});

test("Balut boxes and match points", () => {
  const s = scorer(balut);
  assert.equal(s([1, 2, 3, 4, 5], "straight"), 15);
  assert.equal(s([2, 3, 4, 5, 6], "straight"), 20);
  assert.equal(scorer(balut, { scoring: "plain" })([2, 3, 4, 5, 6], "straight"), 50);
  assert.equal(s([3, 3, 6, 6, 6], "fullhouse"), 24);
  assert.equal(s([1, 1, 2, 2, 2], "choice"), 8);
  assert.equal(s([5, 5, 5, 5, 5], "balut"), 45);
  assert.equal(scorer(balut, { scoring: "plain" })([5, 5, 5, 5, 5], "balut"), 30);

  const settings = resolveSettings(balut, {});
  const cells = cellsOf(balut, settings);
  assert.equal(cells.length, 28);
  const card = {};
  const put = (box, vals) => vals.forEach((v, i) => { card[box + "@" + i] = v; });
  put("fours", [16, 12, 12, 12]);      // 52: +2
  put("fives", [20, 15, 15, 10]);      // 60
  put("sixes", [24, 18, 18, 18]);      // 78: +2
  put("straight", [15, 20, 15, 20]);   // all made: +4
  put("fullhouse", [20, 0, 25, 22]);   // one zero
  put("choice", [25, 25, 25, 25]);     // 100: +2
  put("balut", [45, 0, 0, 0]);         // one balut: +2
  const p = { card, extra: [0, 0, 0, 0] };
  const total = totals(p, balut, cells).total;
  assert.equal(total, 52 + 60 + 78 + 70 + 67 + 100 + 45);   // 472: +2
  assert.equal(pointsOf(p, balut, cells, settings), 2 + 2 + 4 + 2 + 2 + 2);
  card["choice@0"] = 0;                                     // 447: +1, and Choice under 100
  assert.equal(pointsOf(p, balut, cells, settings), 2 + 2 + 4 + 2 + 1);
  assert.equal(pointsOf(p, balut, cells, resolveSettings(balut, { scoring: "plain" })), null);
});

test("Balut: points decide the winner, score breaks ties", () => {
  const players = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
  const g = createGame({ mode: balut, players });
  for (const p of g.players) for (const c of g.cells) p.card[c.id] = 0;
  g.players[0].card["choice@0"] = 30;          // more score, fewer points
  g.players[1].card["balut@0"] = 26;           // a Balut: +2 points
  const s = standings(g, balut);
  assert.equal(s[0].name, "B");
});

test("Cheerio: wild ones and honest five-alikes", () => {
  const s = scorer(cheerio);
  assert.equal(s([5, 5, 1, 3, 1], "fives"), 20);
  assert.equal(s([1, 1, 3, 2, 2], "fives"), 0);
  assert.equal(s([6, 6, 6, 6, 6], "sixes"), 60);
  assert.equal(s([6, 6, 6, 6, 1], "sixes"), 30);
  assert.equal(s([1, 1, 1, 1, 1], "ones"), 10);
  assert.equal(s([1, 1, 2, 3, 4], "ones"), 2);
  assert.equal(s([1, 2, 3, 4, 5], "cheerio"), 50);
  assert.equal(s([2, 3, 4, 5, 6], "cheerio"), 50);
  assert.equal(s([1, 3, 4, 5, 6], "cheerio"), 25);
  assert.equal(s([1, 1, 2, 4, 5], "cheerio"), 25);
  assert.equal(s([1, 2, 2, 4, 5], "cheerio"), 0);
  assert.equal(s([1, 2, 3, 4, 6], "cheerio"), 25);  // the 1 stands in for the 5
  assert.equal(s([1, 2, 3, 4, 4], "cheerio"), 0);
});

test("Crag boxes", () => {
  const s = scorer(crag);
  assert.equal(s([6, 6, 1], "crag"), 50);
  assert.equal(s([5, 3, 5], "crag"), 50);
  assert.equal(s([6, 4, 3], "crag"), 0);
  assert.equal(s([6, 4, 3], "thirteen"), 26);
  assert.equal(s([6, 6, 1], "thirteen"), 26);
  assert.equal(s([2, 2, 2], "three"), 25);
  assert.equal(s([3, 1, 2], "low"), 20);
  assert.equal(s([6, 5, 4], "high"), 20);
  assert.equal(s([5, 1, 3], "odd"), 20);
  assert.equal(s([2, 6, 4], "even"), 20);
  assert.equal(s([2, 6, 4], "odd"), 0);
  assert.equal(s([4, 4, 2], "fours"), 8);
  assert.equal(crag.rolls, 2);
});

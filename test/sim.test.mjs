// Full bot-only games: every game must end with every box filled and totals
// that add up. Also checks Hard bots outscore Easy ones. node --test test/
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, roll, setHeld, fill, call, totals, standings, seededRandom, resolveMode } from "../public/engine.js";
import { classic } from "../public/modes/classic.js";
import { PLAYABLE } from "../public/modes/index.js";
import { botStep } from "../public/bot.js";

function playGame(skills, seed, settings = {}, base = classic) {
  const rand = seededRandom(seed);
  const mode = resolveMode(base, settings);
  const g = createGame({
    mode, settings, rand,
    players: skills.map((s, i) => ({ id: "p" + i, name: "P" + i, bot: { skill: s } })),
  });
  let steps = 0;
  while (g.status === "playing") {
    assert.ok(++steps < 10000, "game should end");
    const p = g.players[g.turn];
    const step = botStep(g, mode, p.bot.skill, rand);
    if (step.type === "roll") {
      if (g.rollsUsed > 0) step.keep.forEach((k, i) => { const r = setHeld(g, mode, i, k); assert.ok(r.ok, r.error); });
      const r = roll(g, mode);
      assert.ok(r.ok, r.error);
    } else if (step.type === "call") {
      const r = call(g, mode, step.cell);
      assert.ok(r.ok, r.error);
    } else {
      const res = fill(g, mode, step.box);
      assert.ok(res.ok, res.error);
    }
  }
  g.mode = mode;
  return g;
}

test("300 bot games end with valid cards and totals", () => {
  const skills = ["easy", "normal", "hard"];
  for (let i = 0; i < 300; i++) {
    const n = 1 + (i % 6);
    const players = Array.from({ length: n }, (_, j) => skills[(i + j) % 3]);
    const settings = { wildRule: i % 2 ? "free" : "forced", extraBonus: i % 5 ? "on" : "off" };
    const g = playGame(players, 1000 + i, settings);
    assert.equal(g.log.length, 13 * n);
    assert.equal(g.round, 13);
    for (const p of g.players) {
      assert.ok(classic.boxes.every((b) => Number.isInteger(p.card[b.id]) && p.card[b.id] >= 0));
      const t = totals(p, classic, g.cells);
      assert.equal(t.total, t.upper + t.bonus + t.lower + t.extra);
      assert.ok(t.total <= 1575, "below the best possible score");
      assert.equal(t.extra % 100, 0);
      if (settings.extraBonus === "off") assert.equal(t.extra, 0);
    }
    assert.equal(standings(g, classic)[0].place, 1);
  }
});

test("Hard bots average well above Easy bots", () => {
  const avg = (skill) => {
    let s = 0;
    for (let i = 0; i < 60; i++) { const g = playGame([skill], 5000 + i); s += totals(g.players[0], classic, g.cells).total; }
    return s / 60;
  };
  const hard = avg("hard"), easy = avg("easy");
  console.log(`  average solo score: hard ${hard.toFixed(1)}, easy ${easy.toFixed(1)}`);
  assert.ok(hard > 200, `hard averages ${hard}`);
  assert.ok(hard > easy + 25, `hard ${hard} vs easy ${easy}`);
});

// Every other mode: bot games end with a full card, and Hard beats Easy.
for (const mode of PLAYABLE.filter((m) => m.id !== "classic")) {
  test(`${mode.id}: bot games end with full cards; Hard beats Easy`, () => {
    const skills = ["easy", "normal", "hard"];
    const heavy = mode.dice > 5 || mode.ordered || (mode.columns && mode.columns.length > 2);   // slower bots
    const huge = mode.boxes.length * (mode.columns ? mode.columns.length : 1) >= 50;            // Yamb: 52 turns
    const games = huge ? 2 : heavy ? 4 : 10;
    for (let i = 0; i < games; i++) {
      const n = 1 + (i % 3);
      const settings = Object.fromEntries((mode.settings || []).map((s) => [s.id, s.options[i % s.options.length][0]]));
      const g = playGame(Array.from({ length: n }, (_, j) => skills[(i + j) % 3]), 7000 + i, settings, mode);
      for (const p of g.players) {
        if (g.winner === null) assert.ok(g.cells.every((c) => Number.isInteger(p.card[c.id]) && p.card[c.id] >= 0), "full card");
        const t = totals(p, g.mode, g.cells);
        assert.equal(t.total, t.columns.reduce((a, c) => a + c.total * c.mult, 0));
      }
      assert.equal(standings(g, g.mode)[0].place, 1);
    }
    const avg = (skill) => {
      let s = 0;
      const runs = huge ? 3 : heavy ? 5 : 12;
      for (let i = 0; i < runs; i++) { const g = playGame([skill], 9000 + i, {}, mode); s += totals(g.players[0], g.mode, g.cells).total; }
      return s / runs;
    };
    const hard = avg("hard"), easy = avg("easy");
    console.log(`  ${mode.id}: average solo score hard ${hard.toFixed(1)}, easy ${easy.toFixed(1)}`);
    assert.ok(hard > easy, `hard ${hard} vs easy ${easy}`);
  });
}

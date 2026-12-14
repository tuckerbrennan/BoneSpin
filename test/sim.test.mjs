// Full bot-only games: every game must end with every box filled and totals
// that add up. Also checks Hard bots outscore Easy ones. node --test test/
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, roll, setHeld, fill, totals, standings, seededRandom } from "../public/engine.js";
import { classic } from "../public/modes/classic.js";
import { botStep } from "../public/bot.js";

function playGame(skills, seed, settings = {}) {
  const rand = seededRandom(seed);
  const g = createGame({
    mode: classic, settings, rand,
    players: skills.map((s, i) => ({ id: "p" + i, name: "P" + i, bot: { skill: s } })),
  });
  let steps = 0;
  while (g.status === "playing") {
    assert.ok(++steps < 10000, "game should end");
    const p = g.players[g.turn];
    const step = botStep(g, classic, p.bot.skill, rand);
    if (step.type === "roll") {
      if (g.rollsLeft < classic.rolls) step.keep.forEach((k, i) => assert.ok(setHeld(g, classic, i, k).ok));
      assert.ok(roll(g, classic).ok);
    } else {
      const res = fill(g, classic, step.box);
      assert.ok(res.ok, res.error);
    }
  }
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
      const t = totals(p, classic);
      assert.equal(t.total, t.upper + t.bonus + t.lower + t.extra);
      assert.ok(t.total <= 1575, "below the best possible score");
      assert.equal(p.extra % 100, 0);
      if (settings.extraBonus === "off") assert.equal(p.extra, 0);
    }
    assert.equal(standings(g, classic)[0].place, 1);
  }
});

test("Hard bots average well above Easy bots", () => {
  const avg = (skill) => {
    let s = 0;
    for (let i = 0; i < 60; i++) s += totals(playGame([skill], 5000 + i).players[0], classic).total;
    return s / 60;
  };
  const hard = avg("hard"), easy = avg("easy");
  console.log(`  average solo score: hard ${hard.toFixed(1)}, easy ${easy.toFixed(1)}`);
  assert.ok(hard > 200, `hard averages ${hard}`);
  assert.ok(hard > easy + 25, `hard ${hard} vs easy ${easy}`);
});

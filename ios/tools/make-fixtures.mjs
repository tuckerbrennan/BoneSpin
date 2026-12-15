// Writes ios/BoneSpinKit/Tests/BoneSpinKitTests/Fixtures/*.json: games played
// with the JavaScript engine, for the Swift tests to replay and compare.
//   node ios/tools/make-fixtures.mjs
// Run it again after changing engine.js, bot.js or a mode, then run the Swift
// tests (cd ios/BoneSpinKit && swift test) and fix the Swift port until they pass.
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  createGame, roll, setHeld, call, fill, callable, optionsFor, resolveMode, exportGame, seededRandom, standings, hasRolled,
  rollsAvailable, mustCall, options as optionsOf, turnOf, currentPlayer,
} from "../../public/engine.js";
import { botStep } from "../../public/bot.js";
import { MODES } from "../../public/modes/index.js";

const OUT = fileURLToPath(new URL("../BoneSpinKit/Tests/BoneSpinKitTests/Fixtures/", import.meta.url));
mkdirSync(OUT, { recursive: true });

// Every playable mode with its default settings, plus each non-default setting value on its own.
function variants(mode) {
  const out = [{}];
  for (const s of mode.settings || []) for (const [v] of s.options) if (v !== s.default) out.push({ [s.id]: v });
  if (mode.id === "yamb") out.push({ dice: "6", hand: "on", twoPairs: "on", bonusSteps: "steps" });
  return out;
}

// One game with random (but legal-ish) moves; illegal tries are recorded too.
function trace(base, settings, seed, nPlayers, botEvery) {
  const mode = resolveMode(base, settings);
  const players = Array.from({ length: nPlayers }, (_, i) => ({ id: "p" + i, name: "P" + i }));
  const g = createGame({ mode, players, settings, rand: seededRandom(seed) });
  const pick = seededRandom(seed * 7919 + 1);
  const choose = (arr) => arr[Math.floor(pick() * arr.length)];
  const steps = [];
  const bots = [];
  let n = 0;
  while (g.status === "playing" && n < 5000) {
    n++;
    let action;
    const avail = rollsAvailable(g, mode);
    const calls = callable(g, mode);
    const opts = hasRolled(g) && !mustCall(g, mode) ? optionsFor(g, mode).filter((o) => o.allowed) : [];
    const r = pick();
    if (!hasRolled(g)) action = { type: "roll" };
    else if (calls.length && r < 0.3) action = { type: "call", cell: choose(calls) };
    else if (avail > 0 && r < 0.55) action = { type: "hold", i: Math.floor(pick() * (mode.dice + (g.power ? 1 : 0))) };
    else if (avail > 0 && r < 0.75) action = { type: "roll" };
    else if (opts.length) action = { type: "fill", box: choose(opts).id };
    else if (r < 0.9) action = { type: "fill", box: choose(g.cells).id };   // usually refused
    else action = { type: "roll" };
    let res;
    if (action.type === "roll") res = roll(g, mode);
    else if (action.type === "hold") res = setHeld(g, mode, action.i);
    else if (action.type === "call") res = call(g, mode, action.cell);
    else res = fill(g, mode, action.box);
    const step = { action, ok: !!res.ok, dice: g.dice.slice() };
    // The whole state after every fill (and at the end); the dice after every move.
    if ((action.type === "fill" && res.ok) || g.status !== "playing") step.state = structuredClone(exportGame(g));
    if (!res.ok) step.error = res.error;
    if (res.rolled) step.rolled = res.rolled;
    if (action.type === "fill" && res.ok) { step.score = res.score; step.extra = res.extra; if (res.instantWin) step.instantWin = true; if (res.second) step.second = true; }
    // What the player could score now: every open cell, allowed or not.
    if (g.status === "playing" && hasRolled(g) && pick() < 0.35) step.options = optionsOf(g.cells, currentPlayer(g).card, g.dice, mode, g.settings, turnOf(g)).map((o) => [o.id, o.score, o.extra, o.allowed ? 1 : 0]);
    steps.push(step);
    if (botEvery && g.status === "playing" && steps.length % botEvery === 0) {
      const b = botStep(g, mode, "hard", seededRandom(1));
      bots.push({ step: steps.length - 1, bot: b.type === "fill" ? { type: "fill", box: b.box } : b });
    }
  }
  const st = standings(g, mode).map((r) => ({ index: r.index, place: r.place, total: r.total, points: r.points, bonus: r.bonus, extra: r.extra }));
  return { modeId: base.id, settings, seed, players: nPlayers, steps, bots, standings: st };
}

let total = 0;
for (const entry of MODES.filter((m) => m.mode)) {
  const base = entry.mode;
  const traces = [];
  variants(base).forEach((settings, vi) => {
    const games = resolveMode(base, settings).boxes.length * (resolveMode(base, settings).columns || [1]).length > 30 ? 1 : 2;
    for (let k = 0; k < games; k++) {
      const seed = 1000 + vi * 37 + k * 101 + base.id.length;
      // Long modes: one player; short ones: two or three.
      const cells = resolveMode(base, settings).boxes.length * ((resolveMode(base, settings).columns || [1]).length);
      const nPlayers = cells > 30 ? 1 : 2 + k;
      traces.push(trace(base, settings, seed, nPlayers, cells > 30 ? 25 : 7));
    }
  });
  const file = OUT + base.id + ".json";
  const json = JSON.stringify({ modeId: base.id, traces });
  writeFileSync(file, json);
  total += json.length;
  console.log(base.id, traces.length, "games", (json.length / 1024).toFixed(0) + " KB", traces.reduce((a, t) => a + t.bots.length, 0), "bot checks");
}
console.log("total", (total / 1024 / 1024).toFixed(1) + " MB");

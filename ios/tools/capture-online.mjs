// Captures every message a running BoneSpin server sends during a short online
// game (create, add a bot, join, start, play to the end, again), into
// ios/BoneSpinKit/Tests/BoneSpinKitTests/Fixtures/online-messages.json. The
// Swift tests decode them all, so a change to the server's messages shows up there.
//   cd server && npm start          # in one terminal (no sign-in)
//   node ios/tools/capture-online.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { importGame, resolveMode } from "../../public/engine.js";
import { botStep } from "../../public/bot.js";
import { modeById } from "../../public/modes/index.js";

const require = createRequire(new URL("../../server/package.json", import.meta.url));
const WebSocket = require("ws");
const URL_ = process.env.BONESPIN_HUB || "ws://localhost:8788/ws";
const OUT = fileURLToPath(new URL("../BoneSpinKit/Tests/BoneSpinKitTests/Fixtures/online-messages.json", import.meta.url));

function player(name) {
  const ws = new WebSocket(URL_);
  const p = { name, ws, log: [], state: {}, req: 0, waiters: [] };
  ws.on("message", (d) => {
    const m = JSON.parse(d);
    p.log.push(m);
    if (m.t === "welcome") p.state.id = m.id;
    if (m.t === "room") p.state.room = m.room;
    if (m.t === "game") p.state.game = m.game;
    p.waiters = p.waiters.filter((w) => !w(m));
  });
  p.send = (m) => ws.send(JSON.stringify(m));
  p.until = (fn) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(name + " timed out")), 10000); p.waiters.push((m) => { if (fn(m)) { clearTimeout(t); res(m); return true; } return false; }); });
  p.open = new Promise((r) => ws.on("open", r));
  return p;
}

const ann = player("Ann"), ben = player("Ben");
await ann.open; ann.send({ t: "hello", name: "Ann" }); await ann.until((m) => m.t === "welcome");
ann.send({ t: "create", name: "Ann", mode: "crag", settings: {}, turnSeconds: 0 });
await ann.until((m) => m.t === "room");
ann.send({ t: "addBot", skill: "easy" }); await ann.until((m) => m.t === "room" && m.room.players.length === 2);
ann.send({ t: "remove", id: ann.state.room.players[1].id }); await ann.until((m) => m.t === "room" && m.room.players.length === 1);
await ben.open; ben.send({ t: "hello", name: "Ben" }); await ben.until((m) => m.t === "welcome");
ben.send({ t: "join", code: ann.state.room.code, name: "Ben" }); await ann.until((m) => m.t === "room" && m.room.players.length === 2);
ben.send({ t: "join", code: "ZZZZZ", name: "Ben" }); await ben.until((m) => m.t === "error");
ben.send({ t: "join", code: ann.state.room.code, name: "Ben" }); await ben.until((m) => m.t === "room");
ann.send({ t: "start" }); await ann.until((m) => m.t === "game");
for (let n = 0; n < 400; n++) {
  const g0 = ann.state.game;
  if (g0.status !== "playing") break;
  const p = g0.players[g0.turn].id === ann.state.id ? ann : ben;
  const mode = resolveMode(modeById(g0.modeId), g0.settings);
  const g = importGame(g0, mode, Math.random);
  const s = botStep(g, mode, "hard");
  let action;
  if (s.type === "roll") { const i = g.rollsUsed ? s.keep.findIndex((k, j) => j < mode.dice && k !== g.held[j]) : -1; action = i >= 0 ? { type: "hold", i, value: s.keep[i] } : { type: "roll" }; }
  else if (s.type === "call") action = { type: "call", cell: s.cell };
  else action = { type: "fill", box: s.box };
  const req = ++p.req;
  const done = p.until((m) => m.t === "result" && m.req === req);
  p.send({ t: "act", action, req });
  const r = await done;
  if (!r.ok) throw new Error("refused: " + r.error);
  while (ann.state.game.seq <= g0.seq) await new Promise((res) => setTimeout(res, 5));
}
ben.send({ t: "act", action: { type: "roll" }, req: 99 }); await ben.until((m) => m.t === "result" && m.req === 99);
ann.send({ t: "again" }); await ben.until((m) => m.t === "room" && m.room.status === "lobby");
ann.send({ t: "ping", req: 7 }); await ann.until((m) => m.t === "result" && m.req === 7);
writeFileSync(OUT, JSON.stringify({ ann: ann.log, ben: ben.log }));
console.log("ann", ann.log.length, "ben", ben.log.length, "messages");
process.exit(0);

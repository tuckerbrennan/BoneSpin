// Online rooms: joining, turns, bots, players who leave, the turn clock and sign-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Hub, cleanSettings, pickMode, snapshot } from "../server/hub.js";
import { cellsOf, totals, optionsFor, resolveMode } from "../public/engine.js";

function client(hub, name, extra = {}) {
  const inbox = [];
  const c = hub.connect({ send: (m) => inbox.push(m) });
  const me = {
    inbox, c, name,
    send: (m) => hub.message(c, m),
    last: (t) => inbox.filter((m) => m.t === t).at(-1),
  };
  me.send({ t: "hello", name, ...extra });
  return me;
}
const tick = () => new Promise((r) => setTimeout(r, 0));
const until = async (fn, ms = 20000) => {
  const end = Date.now() + ms;
  while (!fn()) { if (Date.now() > end) throw new Error("timed out"); await new Promise((r) => setTimeout(r, 5)); }
};

// Rebuild the game the way the browser does, from the snapshot alone.
function rebuild(snap) {
  const mode = resolveMode(pickMode(snap.modeId), snap.settings);
  return { mode, g: { ...snap, cells: cellsOf(mode, snap.settings) } };
}

// Plays a human's turn: roll once, then take the best allowed box.
function playTurn(p) {
  const msg = p.last("game");
  const { mode, g } = rebuild(msg.game);
  if (g.rollsUsed === 0) return p.send({ t: "act", req: 1, action: { type: "roll" } });
  const opts = optionsFor(g, mode).filter((o) => o.allowed).sort((a, b) => b.score - a.score);
  p.send({ t: "act", req: 2, action: { type: "fill", box: opts[0].id } });
}

test("settings and modes are checked", () => {
  assert.equal(pickMode("grab-steal"), null);
  assert.equal(pickMode("nope"), null);
  const yamb = pickMode("yamb");
  const clean = cleanSettings(yamb, { dice: "6", hand: "maybe", junk: 1 });
  assert.equal(clean.dice, "6");
  assert.equal(clean.hand, "off");
  assert.ok(!("junk" in clean));
});

test("two people and a bot play a whole game", async () => {
  const hub = new Hub({ pace: "fast" });
  const a = client(hub, "Ann"), b = client(hub, "Ben");
  a.send({ t: "create", name: "Ann", mode: "crag", turnSeconds: 0 });
  const code = a.last("room").room.code;
  assert.match(code, /^[A-Z0-9]{5}$/);
  b.send({ t: "join", code: code.toLowerCase(), name: "Ben" });
  b.send({ t: "start" });
  assert.equal(b.last("error").error, "Only the host can do that");
  a.send({ t: "addBot", skill: "hard" });
  assert.equal(a.last("room").room.players.length, 3);
  a.send({ t: "start" });
  assert.equal(b.last("room").room.status, "playing");
  // Ben can't move on Ann's turn.
  b.send({ t: "act", req: 9, action: { type: "roll" } });
  assert.equal(b.last("result").ok, false);
  await until(() => {
    const m = a.last("game");
    if (m.game.status === "over") return true;
    const turnId = m.game.players[m.game.turn].id;
    for (const p of [a, b]) if (p.last("welcome").id === turnId) playTurn(p);
    return false;
  });
  const { mode, g } = rebuild(b.last("game").game);
  assert.equal(b.last("room").room.status, "over");
  for (const p of g.players) assert.ok(Object.values(p.card).every((v) => v !== null));
  assert.ok(totals(g.players[2], mode, g.cells).total > 0);
  // Back to the lobby with the same table.
  a.send({ t: "again" });
  assert.equal(a.last("room").room.status, "lobby");
  assert.equal(a.last("room").room.players.length, 3);
});

test("bad moves are refused", () => {
  const hub = new Hub({ pace: "fast" });
  const a = client(hub, "Ann"), b = client(hub, "Ben");
  a.send({ t: "create", name: "Ann", mode: "classic", turnSeconds: 0 });
  b.send({ t: "join", code: a.last("room").room.code, name: "Ben" });
  a.send({ t: "start" });
  const act = (action) => { a.send({ t: "act", req: 5, action }); return a.last("result"); };
  assert.equal(act({ type: "fill", box: "anything" }).ok, false);           // not rolled
  assert.equal(act({ type: "hold", i: 0 }).ok, false);                    // not rolled
  assert.equal(act({ type: "roll" }).ok, true);
  assert.equal(act({ type: "hold", i: 99 }).ok, false);
  assert.equal(act({ type: "hold", i: "0" }).ok, false);
  assert.equal(act({ type: "hold", i: 0, value: true }).ok, true);
  assert.equal(a.last("game").game.held[0], true);
  assert.equal(act({ type: "fill", box: "__proto__" }).ok, false);
  assert.equal(act({ type: "boom" }).ok, false);
  assert.equal(act({ type: "fill", box: "anything" }).ok, true);
  assert.equal(a.last("game").game.turn, 1);
  assert.equal(b.last("game").ev.type, "fill");
});

test("a player who leaves has their turns played for them", async () => {
  const hub = new Hub({ pace: "fast" });
  const a = client(hub, "Ann"), b = client(hub, "Ben");
  a.send({ t: "create", name: "Ann", mode: "cheerio", turnSeconds: 0 });
  b.send({ t: "join", code: a.last("room").room.code, name: "Ben" });
  a.send({ t: "start" });
  b.send({ t: "leave" });
  assert.equal(a.last("room").room.players[1].left, true);
  await until(() => {
    const m = a.last("game");
    if (m.game.status === "over") return true;
    if (m.game.turn === 0) playTurn(a);
    return false;
  });
  const g = a.last("game").game;
  assert.ok(Object.values(g.players[1].card).every((v) => v !== null));
});

test("the turn clock plays your turn when time runs out", async () => {
  const hub = new Hub({ pace: "fast", second: 2 });
  const a = client(hub, "Ann"), b = client(hub, "Ben");
  a.send({ t: "create", name: "Ann", mode: "hooligan", turnSeconds: 30 });
  b.send({ t: "join", code: a.last("room").room.code, name: "Ben" });
  a.send({ t: "start" });
  assert.ok(a.last("game").turnEndsAt > 0);
  // Nobody moves: every turn times out and the game still ends.
  await until(() => a.last("game").game.status === "over");
  assert.ok(a.inbox.some((m) => m.t === "game" && m.ev.type === "timeout"));
});

test("a dropped connection keeps its seat", () => {
  const hub = new Hub({ pace: "fast" });
  const a = client(hub, "Ann");
  a.send({ t: "create", name: "Ann", mode: "classic" });
  const { id, token } = a.last("welcome");
  hub.disconnect(a.c);
  const again = client(hub, "Ann", { token });
  assert.equal(again.last("welcome").id, id);
  assert.equal(again.last("room").room.code, a.last("room").room.code);
});

test("online play needs a sign-in when the server checks accounts", async () => {
  const auth = async (t) => { if (t !== "good") throw new Error("bad"); return { sub: "u1", email: "x@example.com" }; };
  const hub = new Hub({ auth, pace: "fast" });
  const none = client(hub, "Nobody");
  assert.equal(none.last("authError").error, "Sign in to play online");
  const bad = client(hub, "Bad", { idToken: "nope" });
  await tick(); await tick();
  assert.ok(bad.last("authError"));
  const good = client(hub, "Good", { idToken: "good" });
  good.send({ t: "create", name: "Good", mode: "classic" }); // held until the sign-in check ends
  await tick(); await tick();
  assert.equal(good.last("welcome").signedIn, true);
  assert.ok(good.last("room"));
  // The room never shows an email.
  assert.ok(!JSON.stringify(good.inbox).includes("example.com"));
});

test("snapshots carry no functions or random state", () => {
  const hub = new Hub({ pace: "fast" });
  const a = client(hub, "Ann"), b = client(hub, "Ben");
  a.send({ t: "create", name: "Ann", mode: "power-up" });
  b.send({ t: "join", code: a.last("room").room.code, name: "Ben" });
  a.send({ t: "start" });
  const room = [...hub.rooms.values()][0];
  const snap = snapshot(room.game);
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  assert.ok(!("rand" in snap) && !("cells" in snap));
  for (const r of hub.rooms.values()) hub.stopTimers(r);
});

test("rooms and games survive a server restart", async () => {
  const saves = [];
  const auth = async (t) => ({ sub: "sub-" + t, email: t + "@example.com" });
  const hub = new Hub({ auth, pace: "fast", store: { save: (d) => saves.push(JSON.parse(JSON.stringify(d))) } });
  const a = client(hub, "Ann", { idToken: "ann" }), b = client(hub, "Ben", { idToken: "ben" });
  await tick(); await tick();
  a.send({ t: "create", name: "Ann", mode: "yamb", settings: { dice: "6" }, turnSeconds: 0 });
  const code = a.last("room").room.code;
  b.send({ t: "join", code, name: "Ben" });
  a.send({ t: "start" });
  a.send({ t: "act", req: 1, action: { type: "roll" } });
  a.send({ t: "act", req: 2, action: { type: "hold", i: 2, value: true } });
  const before = a.last("game").game;
  const data = JSON.parse(JSON.stringify(hub.toJSON()));
  assert.ok(!JSON.stringify(data).includes("example.com"), "no emails saved");
  for (const r of hub.rooms.values()) hub.stopTimers(r);

  const hub2 = new Hub({ auth, pace: "fast", saved: data });
  // Ann comes back with her saved token; Ben on a new device with only his sign-in.
  const a2 = client(hub2, "Ann", { idToken: "ann", token: a.last("welcome").token });
  const b2 = client(hub2, "Ben", { idToken: "ben" });
  await tick(); await tick(); await tick();
  assert.equal(a2.last("welcome").id, a.last("welcome").id);
  assert.equal(b2.last("welcome").id, b.last("welcome").id);
  assert.equal(b2.last("room").room.code, code);
  const after = a2.last("game").game;
  assert.deepEqual(after.dice, before.dice);
  assert.deepEqual(after.held, before.held);
  assert.equal(after.rollsUsed, 1);
  a2.send({ t: "act", req: 3, action: { type: "roll" } });
  assert.equal(a2.last("result").ok, true);
  // A stranger's sign-in doesn't get Ann's seat even with her token.
  const eve = client(hub2, "Eve", { idToken: "eve", token: a.last("welcome").token });
  await tick(); await tick();
  assert.notEqual(eve.last("welcome").id, a.last("welcome").id);
  for (const r of hub2.rooms.values()) hub2.stopTimers(r);
  if (hub.saveTimer) clearTimeout(hub.saveTimer);
  if (hub2.saveTimer) clearTimeout(hub2.saveTimer);
});

test("idle rooms are cleared", () => {
  const hub = new Hub({ pace: "fast" });
  const a = client(hub, "Ann");
  a.send({ t: "create", name: "Ann", mode: "classic" });
  hub.disconnect(a.c);
  hub.sweep(6 * 3600e3, Date.now() + 1000);
  assert.equal(hub.rooms.size, 1);
  hub.sweep(6 * 3600e3, Date.now() + 7 * 3600e3);
  assert.equal(hub.rooms.size, 0);
});

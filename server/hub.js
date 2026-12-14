// Online rooms for BoneSpin. Transport-agnostic: server.js wires it to
// WebSockets. The game state is public (dice games hide nothing), so every
// member gets the whole game after each change and the browser rebuilds the
// card with the same engine.
//
// Client -> server: hello, create, join, addBot, remove, start, act, again, leave, ping
// Server -> client: welcome, authError, room, game, result, error
import { randomBytes, randomInt } from "node:crypto";
import { createGame, roll, setHeld, fill, call, resolveMode, hasRolled, mustCall, callable, exportGame, importGame } from "../public/engine.js";
import { botStep, chooseBox } from "../public/bot.js";
import { MODES } from "../public/modes/index.js";

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const BOT_NAMES = ["Ada", "Bix", "Cleo", "Dot", "Ezra", "Fig", "Gus", "Hana", "Ivo", "Juno"];
export const MAX_PLAYERS = 6;
export const TURN_SECONDS = [0, 30, 60, 90, 120];
const SKILLS = ["easy", "normal", "hard"];
const rand = () => randomInt(0, 2 ** 32) / 2 ** 32;
const cleanName = (s) => String(s || "").replace(/[\u0000-\u001f<>‪-‮⁦-⁩]/g, "").trim().slice(0, 16) || "Player";

// Only playable modes, and only setting values the mode offers.
export function pickMode(id) {
  const m = MODES.find((x) => x.id === id && x.mode);
  return m ? m.mode : null;
}
export function cleanSettings(mode, settings = {}) {
  const out = {};
  for (const opt of mode.settings || []) {
    const want = settings && settings[opt.id];
    const hit = opt.options.find(([v]) => String(v) === String(want));
    out[opt.id] = hit ? hit[0] : opt.default;
  }
  return out;
}

// What a browser needs to rebuild the game (cells come from the mode).
export const snapshot = exportGame;

export class Hub {
  // auth: optional async (idToken) -> { sub, email }, throws on a bad token.
  //   When set, online play needs a signed-in account.
  // pace: "human" (bots take their time) or "fast" (tests).
  // second: milliseconds in a turn-clock second (tests shorten it).
  // store: optional { save(data) } so rooms survive a server restart; pass
  //   what it saved last time as `saved`.
  constructor({ auth = null, pace = "human", second = 1000, store = null, saved = null } = {}) {
    this.auth = auth;
    this.store = store;
    this.pace = pace;
    this.second = second;
    this.sessions = new Map(); // token -> session
    this.byId = new Map();     // id -> session
    this.rooms = new Map();    // code -> room
    if (saved) this.restore(saved);
  }

  // ----- surviving a restart -----
  // Sessions keep only the account id, never the email.
  toJSON() {
    const sessions = [...this.sessions.values()].map((s) => ({ id: s.id, token: s.token, name: s.name, room: s.room, sub: s.account?.sub || null, seen: s.seen || Date.now() }));
    const rooms = [...this.rooms.values()].map((r) => ({
      code: r.code, host: r.host, status: r.status, modeId: r.modeId, settings: r.settings, turnSeconds: r.turnSeconds,
      players: r.players, watchers: [...r.watchers], game: r.game ? { ...exportGame(r.game), left: r.game.players.map((p) => !!p.left) } : null,
    }));
    return { v: 1, at: Date.now(), sessions, rooms };
  }

  restore(data) {
    if (!data || data.v !== 1) return;
    for (const x of data.sessions || []) {
      const s = { id: x.id, token: x.token, name: x.name, room: x.room, conns: new Set(), account: x.sub ? { sub: x.sub } : null, seen: x.seen };
      this.sessions.set(s.token, s);
      this.byId.set(s.id, s);
    }
    for (const x of data.rooms || []) {
      try {
        const room = {
          code: x.code, host: x.host, status: x.status, modeId: x.modeId, settings: x.settings, turnSeconds: x.turnSeconds,
          players: x.players, watchers: new Set(x.watchers), game: null, mode: null,
          turnEndsAt: 0, turnKey: "", timer: null, botTimer: null, botPlan: null,
        };
        if (x.game) {
          room.mode = resolveMode(pickMode(x.modeId), x.settings);
          room.game = importGame(x.game, room.mode, rand);
          room.game.players.forEach((p, i) => { if (x.game.left?.[i]) p.left = true; });
        }
        this.rooms.set(room.code, room);
      } catch (e) { console.error("Couldn't restore room", x.code, e.message); }
    }
    // Sessions pointing at a room that didn't come back start fresh.
    for (const s of this.sessions.values()) if (s.room && !this.rooms.has(s.room)) s.room = null;
    // Games carry on: bots move and the turn clock starts again.
    for (const room of this.rooms.values()) if (room.status === "playing") queueMicrotask(() => this.changed(room, { type: "sync" }));
  }

  // Saves soon after a change, at most once a second.
  dirty() {
    if (!this.store || this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      try { this.store.save(this.toJSON()); } catch (e) { console.error("Couldn't save rooms:", e.message); }
    }, 1000);
  }

  // Forget rooms nobody has been connected to for `idleMs`, and old sessions.
  sweep(idleMs = 6 * 3600e3, now = Date.now()) {
    for (const s of this.sessions.values()) if (s.conns.size) s.seen = now;
    for (const room of [...this.rooms.values()]) {
      const recent = this.members(room).some((id) => { const s = this.byId.get(id); return s && s.room === room.code && now - (s.seen || 0) < idleMs; });
      if (!recent) { this.stopTimers(room); this.rooms.delete(room.code); }
    }
    for (const s of [...this.sessions.values()]) {
      if (s.conns.size || now - (s.seen || 0) < 14 * 86400e3) continue;
      this.sessions.delete(s.token); this.byId.delete(s.id);
    }
    for (const s of this.sessions.values()) if (s.room && !this.rooms.has(s.room)) s.room = null;
    this.dirty();
  }

  // ----- connections -----
  connect(conn) { return { conn, session: null }; }

  disconnect(client) {
    const s = client.session;
    if (!s) return;
    s.conns.delete(client.conn);
    s.seen = Date.now();
    if (s.conns.size === 0 && s.room) this.sendRoom(this.rooms.get(s.room));
  }

  message(client, msg) {
    try {
      if (!msg || typeof msg.t !== "string") return;
      // While a sign-in is being checked, hold this connection's other messages.
      if (client.waiting) { if (client.waiting.length < 20) client.waiting.push(msg); return; }
      if (msg.t === "hello") return this.hello(client, msg);
      const s = client.session;
      if (!s) return this.err(client.conn, "Say hello first");
      const fn = {
        create: this.create, join: this.join, addBot: this.addBot, remove: this.remove,
        start: this.start, act: this.act, again: this.again, leave: this.leave,
        ping: (_, m, conn) => conn.send({ t: "result", req: m.req, ok: true }),
      }[msg.t];
      if (!fn) return this.err(client.conn, "Unknown message");
      fn.call(this, s, msg, client.conn);
    } catch (e) {
      console.error(e);
      this.err(client.conn, "Server error");
    }
  }

  err(conn, error) { conn.send({ t: "error", error }); }

  hello(client, msg) {
    if (!this.auth) return this.helloAs(client, msg, null);
    if (!msg.idToken) return client.conn.send({ t: "authError", error: "Sign in to play online" });
    client.waiting = [];
    this.auth(String(msg.idToken)).then(
      (account) => { this.helloAs(client, msg, account); return true; },
      () => { client.conn.send({ t: "authError", error: "Your sign-in expired. Please sign in again." }); return false; },
    ).then((ok) => {
      const held = client.waiting || [];
      client.waiting = null;
      if (ok) held.forEach((m) => this.message(client, m));
    });
  }

  helloAs(client, msg, account) {
    let s = msg.token && this.sessions.get(String(msg.token));
    // A session belongs to one account: a different account gets a new session.
    if (s && account && s.account && s.account.sub !== account.sub) s = null;
    // Same account on another device (or after a reset): back to its seat.
    if (!s && account) s = [...this.sessions.values()].find((x) => x.account?.sub === account.sub && x.room) || null;
    if (!s) {
      s = { id: randomBytes(6).toString("hex"), token: randomBytes(18).toString("base64url"), name: cleanName(msg.name), room: null, conns: new Set(), account };
      this.sessions.set(s.token, s);
      this.byId.set(s.id, s);
    }
    if (account) s.account = account;
    s.seen = Date.now();
    client.session = s;
    s.conns.add(client.conn);
    client.conn.send({ t: "welcome", id: s.id, token: s.token, signedIn: !!s.account });
    const room = s.room && this.rooms.get(s.room);
    if (room) { this.sendRoom(room); this.sendGame(room, { type: "sync" }, [s.id]); } else s.room = null;
  }

  // ----- rooms -----
  newCode() {
    for (;;) {
      let c = "";
      for (let i = 0; i < 5; i++) c += CODE_CHARS[randomInt(0, CODE_CHARS.length)];
      if (!this.rooms.has(c)) return c;
    }
  }

  create(s, msg, conn) {
    const mode = pickMode(String(msg.mode || "classic"));
    if (!mode) return this.err(conn, "That mode isn't playable yet");
    this.leave(s);
    s.name = cleanName(msg.name);
    const turnSeconds = TURN_SECONDS.includes(+msg.turnSeconds) ? +msg.turnSeconds : 60;
    const room = {
      code: this.newCode(), host: s.id, status: "lobby",
      modeId: mode.id, settings: cleanSettings(mode, msg.settings), turnSeconds,
      players: [{ id: s.id, name: s.name }], watchers: new Set(),
      game: null, mode: null, turnEndsAt: 0, turnKey: "", timer: null, botTimer: null, botPlan: null,
    };
    this.rooms.set(room.code, room);
    s.room = room.code;
    this.sendRoom(room);
  }

  join(s, msg, conn) {
    const code = String(msg.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    const room = this.rooms.get(code);
    if (!room) return this.err(conn, "No room with that code");
    if (s.room !== code) this.leave(s);
    s.name = cleanName(msg.name);
    s.room = code;
    const seat = room.players.find((p) => p.id === s.id);
    if (seat) { if (room.status === "lobby") seat.name = s.name; seat.left = false; }
    else if (room.status === "lobby" && room.players.length < MAX_PLAYERS) room.players.push({ id: s.id, name: s.name });
    else room.watchers.add(s.id); // full or already playing: watch
    if (seat && room.game) {
      const gp = room.game.players.find((p) => p.id === s.id);
      if (gp) gp.left = false;
    }
    this.sendRoom(room);
    if (room.game) this.sendGame(room, { type: "sync" }, [s.id]);
  }

  addBot(s, msg, conn) {
    const room = this.hostRoom(s, conn, "lobby");
    if (!room) return;
    if (room.players.length >= MAX_PLAYERS) return this.err(conn, "The table is full");
    const used = new Set(room.players.map((p) => p.name));
    const name = BOT_NAMES.find((n) => !used.has(n)) || "Bot";
    const skill = SKILLS.includes(msg.skill) ? msg.skill : "normal";
    room.players.push({ id: "bot-" + randomBytes(3).toString("hex"), name, bot: { skill } });
    this.sendRoom(room);
  }

  remove(s, msg, conn) {
    const room = this.hostRoom(s, conn, "lobby");
    if (!room || msg.id === s.id) return;
    room.players = room.players.filter((p) => p.id !== msg.id);
    const other = this.byId.get(msg.id);
    if (other && other.room === room.code) {
      other.room = null;
      other.conns.forEach((c) => c.send({ t: "error", error: "The host removed you from the room", removed: true }));
    }
    this.sendRoom(room);
  }

  start(s, msg, conn) {
    const room = this.hostRoom(s, conn, "lobby");
    if (!room) return;
    if (room.players.length < 2) return this.err(conn, "Add a player or a bot first");
    const base = pickMode(room.modeId);
    room.mode = resolveMode(base, room.settings);
    room.game = createGame({
      mode: room.mode, settings: room.settings, rand,
      players: room.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot || null })),
    });
    room.status = "playing";
    room.turnKey = "";
    this.sendRoom(room);
    this.changed(room, { type: "start" });
  }

  // Back to the lobby with the same people (after a game ends).
  again(s, msg, conn) {
    const room = this.hostRoom(s, conn, "over");
    if (!room) return;
    room.players = room.players.filter((p) => p.bot || this.byId.get(p.id)?.room === room.code);
    for (const id of room.watchers) {
      if (room.players.length >= MAX_PLAYERS) break;
      const w = this.byId.get(id);
      if (w && w.room === room.code) { room.players.push({ id, name: w.name }); room.watchers.delete(id); }
    }
    if (msg.mode) {
      const mode = pickMode(String(msg.mode));
      if (mode) { room.modeId = mode.id; room.settings = cleanSettings(mode, msg.settings); }
    }
    if (TURN_SECONDS.includes(+msg.turnSeconds)) room.turnSeconds = +msg.turnSeconds;
    this.stopTimers(room);
    room.status = "lobby";
    room.game = null;
    room.mode = null;
    this.sendRoom(room);
  }

  leave(s) {
    const room = s.room && this.rooms.get(s.room);
    s.room = null;
    if (!room) return;
    room.watchers.delete(s.id);
    if (room.status === "lobby") room.players = room.players.filter((p) => p.id !== s.id);
    else {
      const p = room.players.find((x) => x.id === s.id);
      if (p) p.left = true;
      const gp = room.game && room.game.players.find((x) => x.id === s.id);
      if (gp) gp.left = true; // their turns are played for them
    }
    const humans = room.players.filter((p) => !p.bot && this.byId.get(p.id)?.room === room.code);
    if (humans.length === 0 && room.watchers.size === 0) {
      this.stopTimers(room);
      this.rooms.delete(room.code);
      this.dirty();
      return;
    }
    if (room.host === s.id) room.host = (humans[0] || {}).id || room.host;
    this.sendRoom(room);
    if (room.status === "playing") this.changed(room, { type: "left", player: room.game.players.findIndex((p) => p.id === s.id) });
  }

  hostRoom(s, conn, status) {
    const room = s.room && this.rooms.get(s.room);
    if (!room) { this.err(conn, "You're not in a room"); return null; }
    if (room.host !== s.id) { this.err(conn, "Only the host can do that"); return null; }
    if (room.status !== status) { this.err(conn, "Not right now"); return null; }
    return room;
  }

  // ----- moves -----
  act(s, msg, conn) {
    const room = s.room && this.rooms.get(s.room);
    const reply = (ok, error) => conn.send({ t: "result", req: msg.req, ok, error });
    if (!room || room.status !== "playing") return reply(false, "No game in progress");
    const g = room.game;
    if (g.players[g.turn].id !== s.id) return reply(false, "It's not your turn");
    const res = this.apply(room, msg.action || {});
    reply(res.ok, res.error);
  }

  // Validates and plays one action for the player whose turn it is.
  apply(room, a) {
    const g = room.game, mode = room.mode;
    const player = g.turn;
    let res, ev;
    if (a.type === "roll") {
      res = roll(g, mode);
      ev = { type: "roll", player, rolled: res.rolled };
    } else if (a.type === "hold") {
      const i = a.i;
      if (!Number.isInteger(i) || i < 0 || i > mode.dice) return { ok: false, error: "No such die" };
      res = setHeld(g, mode, i, typeof a.value === "boolean" ? a.value : undefined);
      ev = { type: "hold", player };
    } else if (a.type === "call") {
      const cell = String(a.cell || "");
      res = call(g, mode, cell);
      ev = { type: "call", player, cell };
    } else if (a.type === "fill") {
      const box = String(a.box || "");
      if (!g.cells.some((c) => c.id === box)) return { ok: false, error: "No such box" };
      res = fill(g, mode, box);
      ev = { type: "fill", player, box, score: res.score, extra: res.extra, instantWin: res.instantWin, second: res.second };
    } else return { ok: false, error: "Bad move" };
    if (res.ok) this.changed(room, ev);
    return res;
  }

  // ----- turn clock, bots and players who left -----
  stopTimers(room) {
    clearTimeout(room.timer); clearTimeout(room.botTimer);
    room.timer = room.botTimer = null;
  }

  wait(lo, hi) { return this.pace === "fast" ? 5 : lo + Math.random() * (hi - lo); }

  changed(room, ev) {
    const g = room.game;
    if (g.status === "over") {
      room.status = "over";
      this.stopTimers(room);
      this.sendRoom(room);
      this.sendGame(room, ev);
      return;
    }
    // A new turn restarts the clock.
    const key = `${g.round}:${g.turn}:${g.secondFill}`;
    const p = g.players[g.turn];
    if (key !== room.turnKey) {
      room.turnKey = key;
      room.botPlan = null;
      clearTimeout(room.timer);
      room.turnEndsAt = 0;
      if (!p.bot && !p.left && room.turnSeconds) {
        room.turnEndsAt = Date.now() + room.turnSeconds * this.second;
        room.timer = setTimeout(() => this.autoTurn(room, key), room.turnSeconds * this.second + 50);
      }
    }
    this.sendGame(room, ev);
    clearTimeout(room.botTimer);
    if (p.bot) this.botNext(room);
    else if (p.left) room.botTimer = setTimeout(() => this.autoTurn(room, key), this.wait(800, 1500));
  }

  // Time ran out (or the player left): play the rest of the turn for them.
  autoTurn(room, key) {
    if (this.rooms.get(room.code) !== room || room.status !== "playing" || room.turnKey !== key) return;
    const g = room.game, mode = room.mode;
    const who = g.turn, startRound = g.round;
    for (let n = 0; n < 40 && g.status === "playing" && g.turn === who && g.round === startRound; n++) {
      if (!hasRolled(g)) { roll(g, mode); continue; }
      if (mustCall(g, mode)) {
        const step = botStep(g, mode, "easy", rand);
        const cell = step.type === "call" ? step.cell : callable(g, mode)[0];
        if (cell && call(g, mode, cell).ok) continue;
      }
      // Out of time: score what's showing.
      const r = fill(g, mode, chooseBox(g, mode, rand, 0).box);
      if (!r.ok) roll(g, mode);
    }
    this.changed(room, { type: "timeout", player: who });
  }

  // One bot action at a time, at a human pace: look, tap the dice to keep one by one, roll.
  botNext(room) {
    const g = room.game, mode = room.mode;
    const p = g.players[g.turn];
    const seq = g.seq;
    const later = (ms, fn) => {
      room.botTimer = setTimeout(() => {
        if (this.rooms.get(room.code) !== room || room.status !== "playing" || g.seq !== seq) return;
        fn();
      }, ms);
    };
    const planKey = `${room.turnKey}:${g.rollsUsed}:${g.called}`;
    if (!room.botPlan || room.botPlan.key !== planKey) room.botPlan = { key: planKey, step: botStep(g, mode, p.bot.skill, rand), tapped: false };
    const step = room.botPlan.step;
    if (step.type === "roll") {
      const first = g.rollsUsed === 0;
      const i = first ? -1 : step.keep.findIndex((k, j) => (j < mode.dice ? g.held[j] : g.power && g.power.held) !== k && !(j < mode.dice ? g.locked[j] : g.power && g.power.locked));
      if (i >= 0) {
        const look = room.botPlan.tapped ? this.wait(280, 650) : this.wait(1000, 3000);
        return later(look, () => {
          room.botPlan.tapped = true;
          const r = setHeld(g, mode, i, step.keep[i]);
          if (!r.ok) step.keep[i] = !step.keep[i]; // can't change that die: leave it
          if (r.ok) this.changed(room, { type: "hold", player: g.turn });
          else this.botNext(room);
        });
      }
      const ms = first ? this.wait(600, 1200) : room.botPlan.tapped ? this.wait(200, 450) : this.wait(1000, 3000);
      return later(ms, () => this.apply(room, { type: "roll" }));
    }
    if (step.type === "call") return later(this.wait(800, 1800), () => this.apply(room, { type: "call", cell: step.cell }));
    const ms = this.wait(700, 1500) + (step.gap < 4 ? this.wait(800, 2000) : 0);
    later(ms, () => this.apply(room, { type: "fill", box: step.box }));
  }

  // ----- sending -----
  members(room) {
    return room.players.filter((p) => !p.bot).map((p) => p.id).concat([...room.watchers]);
  }

  each(room, ids, fn) {
    for (const id of ids) {
      const s = this.byId.get(id);
      if (!s || s.room !== room.code) continue;
      for (const c of s.conns) fn(c, s);
    }
  }

  sendRoom(room) {
    if (!room) return;
    this.dirty();
    const msg = {
      t: "room",
      room: {
        code: room.code, host: room.host, status: room.status, modeId: room.modeId, settings: room.settings,
        turnSeconds: room.turnSeconds, max: MAX_PLAYERS,
        players: room.players.map((p) => ({
          id: p.id, name: p.name, bot: p.bot || null, left: !!p.left,
          connected: !!p.bot || (this.byId.get(p.id)?.conns.size || 0) > 0,
        })),
        watchers: room.watchers.size,
      },
    };
    this.each(room, this.members(room), (c) => c.send(msg));
  }

  sendGame(room, ev, ids = this.members(room)) {
    if (!room.game) return;
    this.dirty();
    const msg = { t: "game", code: room.code, game: snapshot(room.game), ev, turnEndsAt: room.turnEndsAt, now: Date.now() };
    this.each(room, ids, (c) => c.send(msg));
  }
}

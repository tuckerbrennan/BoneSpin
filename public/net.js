// Online play: a WebSocket to the BoneSpin server that reconnects by itself,
// and OnlineGame, which looks like LocalGame to the page.
import { importGame, resolveMode } from "./engine.js";
import { modeById } from "./modes/index.js";

const SESSION = "bs.session";   // the server's session token: keeps your seat across refreshes and reboots
export const savedSession = () => { try { return localStorage.getItem(SESSION); } catch { return null; } };
const saveSession = (t) => { try { t ? localStorage.setItem(SESSION, t) : localStorage.removeItem(SESSION); } catch { /* private mode */ } };

// JSON over a WebSocket. Server messages: welcome, authError, room, game, result, error.
export class NetClient {
  // greet: async () => hello message, sent first on every (re)connect.
  constructor(url, greet) {
    this.url = url;
    this.greet = greet;
    this.handlers = {};
    this.pending = new Map();
    this.req = 0;
    this.queue = [];
    this.closed = false;
    this.retry = 0;
    this.open();
    // Coming back to the page (app switch, phone unlocked): reconnect right away.
    this.onVisible = () => { if (document.visibilityState === "visible") this.nudge(); };
    document.addEventListener("visibilitychange", this.onVisible);
    addEventListener("online", this.onVisible);
    addEventListener("pageshow", this.onVisible);
  }
  open() {
    clearTimeout(this.retryTimer);
    const ws = this.ws = new WebSocket(this.url);
    ws.onopen = async () => {
      this.retry = 0;
      const g = await this.greet();
      if (ws !== this.ws || ws.readyState !== 1) return;
      ws.send(JSON.stringify(g));   // hello must reach the server before anything queued
      this.ready = true;
      this.fire("open");
      const q = this.queue; this.queue = [];
      q.forEach((m) => ws.send(m));
    };
    ws.onmessage = (e) => {
      let msg; try { msg = JSON.parse(e.data); } catch { return; }
      if (msg.t === "result" && this.pending.has(msg.req)) { this.pending.get(msg.req)(msg); this.pending.delete(msg.req); return; }
      this.fire(msg.t, msg);
    };
    ws.onclose = () => {
      if (ws !== this.ws) return;
      this.ready = false;
      this.fire("close");
      if (this.closed) return;
      this.retryTimer = setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.retry++));
    };
  }
  // Reconnect now if the connection is down (or silently dead after a sleep).
  nudge() {
    if (this.closed) return;
    const ws = this.ws;
    if (!ws || ws.readyState === 2 || ws.readyState === 3) { this.retry = 0; this.open(); return; }
    if (ws.readyState === 1) {
      // A socket that slept through a phone lock can look open but be dead: ask, and
      // reconnect if nothing comes back.
      const req = this.request({ t: "ping" }, 4000);
      req.then((r) => { if (r.error === "No answer from the server" && ws === this.ws) { ws.onclose = null; ws.close(); this.ready = false; this.retry = 0; this.open(); } });
    }
  }
  on(type, cb) { (this.handlers[type] ||= []).push(cb); }
  fire(type, msg) { (this.handlers[type] || []).forEach((cb) => cb(msg)); }
  send(msg) {
    const s = JSON.stringify(msg);
    if (this.ws.readyState === 1 && this.ready) this.ws.send(s); else this.queue.push(s);
  }
  request(msg, ms = 8000) {
    const req = ++this.req;
    return new Promise((resolve) => {
      this.pending.set(req, resolve);
      this.send({ ...msg, req });
      setTimeout(() => { if (this.pending.has(req)) { this.pending.delete(req); resolve({ ok: false, error: "No answer from the server" }); } }, ms);
    });
  }
  close() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    document.removeEventListener("visibilitychange", this.onVisible);
    removeEventListener("online", this.onVisible);
    removeEventListener("pageshow", this.onVisible);
    this.ws.close();
  }
}

// The connection plus who you are and which room you're in.
export class Online {
  // getHello: async () => ({ name, idToken }) for the greeting.
  constructor(url, getHello) {
    this.id = null;
    this.room = null;
    this.handlers = {};
    this.client = new NetClient(url, async () => ({ t: "hello", token: savedSession(), ...(await getHello()) }));
    this.client.on("welcome", (m) => { this.id = m.id; saveSession(m.token); this.fire("welcome", m); });
    this.client.on("room", (m) => { this.room = m.room; this.fire("room", m.room); });
    for (const t of ["game", "error", "authError", "open", "close"]) this.client.on(t, (m) => this.fire(t, m));
  }
  on(type, cb) { (this.handlers[type] ||= []).push(cb); }
  fire(type, msg) { (this.handlers[type] || []).forEach((cb) => cb(msg)); }
  send(msg) { this.client.send(msg); }
  request(msg) { return this.client.request(msg); }
  isHost() { return !!this.room && this.room.host === this.id; }
  leave() { this.send({ t: "leave" }); this.room = null; }
  close() { this.client.close(); }
}

// Same shape as LocalGame: g, mode, me, subscribe(cb(g, ev)), roll/toggle/call/fill.
export class OnlineGame {
  constructor(online) {
    this.online = online;
    this.subs = [];
    this.g = null;
    this.mode = null;
    this.me = -1;          // -1 while watching
    this.turnEndsAt = 0;   // in this device's clock
  }
  // A "game" message from the server.
  update(msg) {
    const snap = msg.game;
    if (!this.mode || this.mode.id !== snap.modeId || JSON.stringify(this.settings) !== JSON.stringify(snap.settings)) {
      this.mode = resolveMode(modeById(snap.modeId), snap.settings);
      this.settings = snap.settings;
    }
    this.g = importGame(snap, this.mode, Math.random);
    this.me = snap.players.findIndex((p) => p.id === this.online.id);
    this.turnEndsAt = msg.turnEndsAt ? Date.now() + (msg.turnEndsAt - msg.now) : 0;
    for (const cb of this.subs) cb(this.g, msg.ev || { type: "sync" });
  }
  subscribe(cb) { this.subs.push(cb); }
  isMyTurn() { return !!this.g && this.g.status === "playing" && this.g.turn === this.me; }
  act(action) {
    if (!this.isMyTurn()) return Promise.resolve({ ok: false });
    return this.online.request({ t: "act", action });
  }
  roll() { return this.act({ type: "roll" }); }
  toggle(i) { return this.act({ type: "hold", i }); }
  call(cell) { return this.act({ type: "call", cell }); }
  fill(box) { return this.act({ type: "fill", box }); }
  destroy() { this.subs = []; }
}

// Runs a BoneSpin game in the browser: you plus 0 to 5 bots.
// subscribe(cb) gets (game, event) after every change.
import { createGame, roll, setHeld, fill, call, fairRandom, resolveMode, exportGame, importGame } from "./engine.js";
import { botStep } from "./bot.js";

const BOT_NAMES = ["Ada", "Bix", "Cleo", "Dot", "Ezra", "Fig", "Gus", "Hana", "Ivo", "Juno"];

const SAVE = "bs.localGame";

// The game in progress on this device, saved after every move so it survives
// a refresh, an app switch or a reboot: { opts, game } or null.
export function savedLocalGame() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE) || "null");
    return s && s.game && s.game.status === "playing" ? s : null;
  } catch { return null; }
}
export function clearLocalGame() { try { localStorage.removeItem(SAVE); } catch { /* private mode */ } }

export class LocalGame {
  // saved: the `game` from savedLocalGame() to carry on with.
  constructor({ mode, name = "You", opponents = 1, skill = "normal", fast = false, settings = {} }, saved = null) {
    this.mode = resolveMode(mode, settings);   // settings can change the dice or columns (Yamb)
    this.fast = fast;
    this.me = 0;
    this.opts = { modeId: mode.id, name, opponents, skill, fast, settings };
    if (saved) this.g = importGame(saved, this.mode, fairRandom());
    else {
      const names = BOT_NAMES.slice().sort(() => Math.random() - 0.5);
      const players = [{ id: "you", name }].concat(Array.from({ length: opponents }, (_, i) =>
        ({ id: "bot" + i, name: names[i], bot: { skill } })));
      this.g = createGame({ mode: this.mode, players, settings, rand: fairRandom() });
    }
    this.subs = [];
    this.alive = true;
    this.botRunning = false;
    queueMicrotask(() => this.afterChange({ type: saved ? "sync" : "start" }));
  }

  subscribe(cb) { this.subs.push(cb); }
  emit(event) {
    if (this.alive) this.save();
    for (const cb of this.subs) cb(this.g, event);
  }
  save() {
    try {
      if (this.g.status === "playing") localStorage.setItem(SAVE, JSON.stringify({ opts: this.opts, game: exportGame(this.g), at: Date.now() }));
      else localStorage.removeItem(SAVE);
    } catch { /* private mode or full: the game just won't be saved */ }
  }
  isMyTurn() { return this.g.status === "playing" && !this.g.players[this.g.turn].bot; }

  // ----- Your actions -----
  roll() {
    if (!this.isMyTurn()) return { ok: false };
    const res = roll(this.g, this.mode);
    if (res.ok) this.emit({ type: "roll", rolled: res.rolled });
    return res;
  }
  toggle(i) {
    if (!this.isMyTurn()) return { ok: false };
    const res = setHeld(this.g, this.mode, i);
    if (res.ok) this.emit({ type: "hold" });
    return res;
  }
  call(cell) {
    if (!this.isMyTurn()) return { ok: false };
    const res = call(this.g, this.mode, cell);
    if (res.ok) this.emit({ type: "call", player: this.g.turn, cell });
    return res;
  }
  fill(box) {
    if (!this.isMyTurn()) return { ok: false };
    const player = this.g.turn;
    const res = fill(this.g, this.mode, box);
    if (res.ok) this.afterChange({ type: "fill", player, box, score: res.score, extra: res.extra, instantWin: res.instantWin, second: res.second });
    return res;
  }

  afterChange(event) {
    this.emit(event);
    if (this.g.status === "playing" && this.g.players[this.g.turn].bot && !this.botRunning) this.runBots();
  }

  // ----- Bots, at a human pace -----
  wait(lo, hi) {
    const ms = this.fast ? 120 : lo + Math.random() * (hi - lo);
    return new Promise((r) => setTimeout(r, ms));
  }

  async runBots() {
    this.botRunning = true;
    const g = this.g, mode = this.mode;
    try {
      while (this.alive && g.status === "playing" && g.players[g.turn].bot) {
        const p = g.players[g.turn];
        const step = botStep(g, mode, p.bot.skill);
        if (step.type === "roll") {
          const first = g.rollsUsed === 0;
          await this.wait(first ? 600 : 1000, first ? 1200 : 3000);   // looking at the dice
          if (!first) {
            for (let i = 0; i < step.keep.length; i++) {
              if (!this.alive) return;
              const now = i < mode.dice ? g.held[i] : g.power.held;
              if (now === step.keep[i]) continue;
              setHeld(g, mode, i, step.keep[i]);
              this.emit({ type: "hold" });
              await this.wait(280, 650);                             // one tap at a time
            }
            await this.wait(200, 450);
          }
          if (!this.alive) return;
          const res = roll(g, mode);
          this.emit({ type: "roll", rolled: res.rolled || [] });
        } else if (step.type === "call") {
          await this.wait(800, 1800);
          if (!this.alive) return;
          call(g, mode, step.cell);
          this.emit({ type: "call", player: g.turn, cell: step.cell });
          await this.wait(400, 800);
        } else {
          // Longer when the choice is close.
          await this.wait(700, 1500);
          if (step.gap < 4) await this.wait(800, 2000);
          if (!this.alive) return;
          const player = g.turn;
          const res = fill(g, mode, step.box);
          this.emit({ type: "fill", player, box: step.box, score: res.score, extra: res.extra, instantWin: res.instantWin, second: res.second });
          await this.wait(500, 900);                                  // let you see what they scored
        }
      }
    } finally {
      this.botRunning = false;
    }
  }

  destroy() { this.alive = false; this.subs = []; }
}

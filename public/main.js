// BoneSpin page: start menu, dice tray, scorecard, panels.
import {
  optionsFor, totals, standings, hasRolled, isFiveAlike, rollsAvailable, columnsOf, cellId, boxesOf, pointsOf,
  bonusTarget, callable, mustCall, POWER, POWER_HELP,
} from "./engine.js";
import { MODES, modeById } from "./modes/index.js";
import { LocalGame, savedLocalGame, clearLocalGame } from "./local.js";
import { CONFIG } from "./config.js";
import { Online, OnlineGame, savedSession } from "./net.js";
import * as auth from "./auth.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "dataset") Object.assign(n.dataset, v);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) n.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) n.append(kid);
  return n;
};

// Panel contents; null and false entries are skipped.
const setPanel = (...kids) => $("panel").replaceChildren(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));

// Choices are remembered on this device.
const store = {
  get: (k, d) => { try { const v = localStorage.getItem("bs." + k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("bs." + k, v); } catch { /* private mode */ } },
};

const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

let game = null;      // LocalGame or OnlineGame
let online = null;    // Online: the connection, once online play is used
let mode = null;      // mode data
let fresh = null;     // { player, box } just filled, highlighted on the card
let toastTimer = 0;

// ---------- Start menu ----------

function startMenu() {
  const modeId = store.get("mode", "classic");
  const m = modeById(modeId);
  const pick = (id, label, opts, value, hint) => el("div", { class: "field" },
    el("label", { for: id }, label),
    el("select", { id }, opts.map(([v, t, disabled]) => el("option", { value: v, selected: String(v) === String(value), disabled }, t))),
    hint ? el("div", { class: "hint" }, hint) : null);

  const settingsBox = el("div", { id: "mode-settings" });
  const blurb = el("p", { class: "blurb" }, m.blurb);
  const fillSettings = (mm) => {
    settingsBox.replaceChildren(...(mm.settings || []).map((s) =>
      pick("set-" + s.id, s.label, s.options, store.get("set." + mm.id + "." + s.id, s.default), s.help)));
  };
  fillSettings(m);

  const panel = $("panel");
  panel.replaceChildren(
    el("h2", { id: "panel-title" }, "BoneSpin", el("img", { src: "assets/moon.svg", alt: "", width: 26, height: 26 })),
    el("div", { class: "field" },
      el("label", { for: "name" }, "Your name"),
      el("input", { id: "name", maxlength: 16, value: store.get("name", "You"), autocomplete: "nickname" })),
    pick("mode", "Game mode", MODES.map((x) => [x.id, x.mode ? x.name : x.name + " (coming soon)", !x.mode]), m.id),
    blurb,
    el("div", { class: "grid2" },
      pick("opponents", "Opponents", [0, 1, 2, 3, 4, 5].map((n) => [n, n === 0 ? "None (solo)" : n + (n === 1 ? " bot" : " bots")]), store.get("opponents", "1")),
      pick("skill", "Bot skill", [["easy", "Easy"], ["normal", "Normal"], ["hard", "Hard"]], store.get("skill", "normal"))),
    pick("speed", "Bot speed", [["human", "Like a person"], ["fast", "Fast"]], store.get("speed", "human")),
    settingsBox,
    el("div", { class: "stack" },
      el("button", { class: "btn primary", type: "button", id: "start" }, "Start game"),
      game && game.g && game.g.status === "playing" ? el("button", { class: "btn ghost", type: "button", onclick: closePanel }, "Back to the game") : null),
    onlineSection(),
  );
  $("mode").addEventListener("change", (e) => { const mm = modeById(e.target.value); blurb.textContent = mm.blurb; fillSettings(mm); });
  $("start").addEventListener("click", () => {
    const { mm, settings, name } = menuChoices();
    const opts = { mode: mm, name, opponents: Number($("opponents").value), skill: $("skill").value, fast: $("speed").value === "fast", settings };
    store.set("opponents", opts.opponents); store.set("skill", opts.skill); store.set("speed", $("speed").value);
    leaveOnline();
    newGame(opts);
  });
  openPanel();
}

// Mode, settings and name from the start menu (remembered for next time).
function menuChoices() {
  const mm = modeById($("mode").value);
  const settings = {};
  for (const s of mm.settings || []) {
    settings[s.id] = $("set-" + s.id).value;
    store.set("set." + mm.id + "." + s.id, settings[s.id]);
  }
  const name = $("name").value.trim().slice(0, 16) || "You";
  store.set("name", name); store.set("mode", mm.id);
  return { mm, settings, name };
}

// ---------- Online: sign-in and rooms ----------

const signedIn = () => !auth.authEnabled() || !!auth.currentUser();
const turnLabel = (t) => (t ? `${t} seconds a turn` : "No turn timer");

function onlineSection() {
  if (!CONFIG.wsUrl) return null;
  const box = el("div", { class: "online" }, el("h3", {}, "Play online"));
  if (!signedIn()) {
    box.append(
      el("p", { class: "hint" }, "Play friends on their own phones or computers. You need a BapStack Games account (the same one as TileDrop)."),
      el("div", { class: "stack" },
        el("button", { class: "btn", type: "button", onclick: () => auth.signIn({ after: { room: pendingRoom() } }) }, "Sign in"),
        el("button", { class: "btn ghost", type: "button", onclick: () => auth.signIn({ signUp: true, after: { room: pendingRoom() } }) }, "Create an account")));
    return box;
  }
  const timer = store.get("turnSeconds", "60");
  box.append(
    el("div", { class: "field" },
      el("label", { for: "turn-seconds" }, "Turn timer"),
      el("select", { id: "turn-seconds" }, [0, 30, 60, 90, 120].map((t) => el("option", { value: t, selected: String(t) === timer }, turnLabel(t)))),
      el("div", { class: "hint" }, "When time runs out, the dice showing are scored for you.")),
    el("div", { class: "stack" },
      el("button", { class: "btn", type: "button", onclick: createRoom }, "Create an online room")),
    el("form", { class: "join-row", onsubmit: (e) => { e.preventDefault(); joinRoom($("join-code").value); } },
      el("input", { id: "join-code", placeholder: "Room code", maxlength: 5, autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-label": "Room code" }),
      el("button", { class: "btn", type: "submit" }, "Join")),
    auth.authEnabled() ? el("p", { class: "hint signed" }, `Signed in as ${auth.currentUser().email}. `,
      el("button", { class: "linkish", type: "button", onclick: () => { leaveOnline(); auth.signOut(); } }, "Sign out")) : null,
  );
  return box;
}

const pendingRoom = () => new URL(location.href).searchParams.get("room") || undefined;

// Connects once; later calls reuse the connection.
function connect() {
  if (online) return online;
  online = new Online(CONFIG.wsUrl, async () => ({ name: store.get("name", "Player"), idToken: auth.authEnabled() ? await auth.idToken() : undefined }));
  online.on("room", onRoom);
  online.on("game", onGameMsg);
  online.on("error", (m) => {
    toast(m.error);
    if (m.removed) { dropOnlineGame(); setRoomInUrl(null); startMenu(); }
    else if (online && !online.room && !game && $("overlay").hidden) { setRoomInUrl(null); startMenu(); }
  });
  online.on("authError", (m) => {
    leaveOnline();
    auth.forgetTokens();
    toast(m.error);
    startMenu();
  });
  online.on("close", () => setConn(false));
  online.on("open", () => setConn(true));
  return online;
}

function setConn(up) {
  document.body.classList.toggle("offline", !!online && !up);
  if (!up && online && online.room) $("conn").hidden = false;
  if (up) $("conn").hidden = true;
}

function leaveOnline() {
  if (!online) return;
  if (online.room) online.leave();
  setRoomInUrl(null);
  dropOnlineGame();
  const o = online;
  online = null;
  setTimeout(() => o.close(), 300);   // let the leave go out first
}

function dropOnlineGame() {
  if (game && game instanceof OnlineGame) { game.destroy(); game = null; }
}

function createRoom() {
  if (!signedIn()) return startMenu();
  const { mm, settings, name } = menuChoices();
  const turnSeconds = Number($("turn-seconds").value);
  store.set("turnSeconds", turnSeconds);
  if (game instanceof LocalGame) { game.destroy(); game = null; }
  clearLocalGame();
  connect().send({ t: "create", name, mode: mm.id, settings, turnSeconds });
}

function joinRoom(code) {
  code = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== 5) return toast("Room codes are 5 letters and numbers.");
  if (!signedIn()) return auth.signIn({ after: { room: code } });
  if (game instanceof LocalGame) { game.destroy(); game = null; }
  clearLocalGame();
  const name = $("name") ? $("name").value.trim().slice(0, 16) || store.get("name", "Player") : store.get("name", "Player");
  connect().send({ t: "join", code, name });
}

// Opened an invite link: say who you are (and sign in) before joining.
function joinPanel(code) {
  const go = (e) => {
    e && e.preventDefault();
    const name = $("name").value.trim().slice(0, 16);
    if (!name) return $("name").focus();
    store.set("name", name);
    if (!signedIn()) return auth.signIn({ after: { room: code } });
    joinRoom(code);
  };
  setPanel(
    el("h2", { id: "panel-title" }, "Join room ", el("span", { class: "code" }, code)),
    el("p", {}, "You've been invited to a BoneSpin game."),
    el("form", { onsubmit: go },
      el("div", { class: "field" },
        el("label", { for: "name" }, "Your name"),
        el("input", { id: "name", maxlength: 16, value: store.get("name", ""), autocomplete: "nickname", required: true })),
      !signedIn() ? el("p", { class: "hint" }, "Online games need a BapStack Games account (the same one as TileDrop). It only takes a minute.") : null,
      el("div", { class: "stack" },
        el("button", { class: "btn primary", type: "submit" }, signedIn() ? "Join the game" : "Sign in and join"),
        !signedIn() ? el("button", { class: "btn", type: "button", onclick: () => { const n = $("name").value.trim(); if (n) store.set("name", n.slice(0, 16)); auth.signIn({ signUp: true, after: { room: code } }); } }, "Create an account and join") : null,
        el("button", { class: "btn ghost", type: "button", onclick: () => { setRoomInUrl(null); startMenu(); } }, "Not now"))),
  );
  openPanel();
}

function setRoomInUrl(code) {
  const url = new URL(location.href);
  if (code) url.searchParams.set("room", code); else url.searchParams.delete("room");
  history.replaceState(null, "", url);
}

const inviteLink = (code) => { const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set("room", code); return u.toString(); };

function onRoom(room) {
  setRoomInUrl(room.code);
  if (room.status === "lobby") {
    dropOnlineGame();
    mode = null;
    lobbyPanel(room);
  } else if (!(game instanceof OnlineGame)) {
    if (game) game.destroy();
    game = new OnlineGame(online);
    game.subscribe(onChange);
    fresh = null; viewing = null;
  }
  if (room.status === "over" && game && game.g && !$("overlay").hidden && $("panel").dataset.kind === "over") gameOverPanel(game.g);
}

function onGameMsg(msg) {
  if (!(game instanceof OnlineGame)) {
    if (game) game.destroy();
    game = new OnlineGame(online);
    game.subscribe(onChange);
  }
  const first = !game.g;
  game.update(msg);
  if (first) {
    mode = game.mode;
    if (game.g.status === "over") gameOverPanel(game.g); else closePanel();
  }
}

function lobbyPanel(room) {
  const host = online.isHost();
  const m = modeById(room.modeId);
  const link = inviteLink(room.code);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "BoneSpin", text: `Join my BoneSpin game (${m.name}). Room ${room.code}`, url: link });
      else { await navigator.clipboard.writeText(link); toast("Invite link copied."); }
    } catch { /* cancelled */ }
  };
  const settingNames = (m.settings || []).map((s) => { const o = s.options.find(([v]) => String(v) === String(room.settings[s.id])); return o ? `${s.label}: ${o[1]}` : null; }).filter(Boolean);
  const skill = store.get("botSkill", "normal");
  $("panel").dataset.kind = "lobby";
  setPanel(
    el("h2", { id: "panel-title" }, "Room ", el("span", { class: "code" }, room.code)),
    el("p", {}, `${m.name}. ${turnLabel(room.turnSeconds)}.`, settingNames.length ? " " + settingNames.join(". ") + "." : ""),
    el("div", { class: "invite" },
      el("input", { readonly: true, value: link, "aria-label": "Invite link", onclick: (e) => e.target.select() }),
      el("button", { class: "btn", type: "button", onclick: share }, navigator.share ? "Share" : "Copy")),
    el("ul", { class: "seats" }, room.players.map((p) => el("li", {},
      el("span", { class: "who" }, p.name, p.id === online.id ? " (you)" : "", p.id === room.host ? " · host" : "",
        p.bot ? ` · bot, ${p.bot.skill}` : !p.connected ? " · away" : ""),
      host && p.id !== online.id ? el("button", { class: "linkish", type: "button", onclick: () => online.send({ t: "remove", id: p.id }) }, "Remove") : null))),
    room.watchers ? el("p", { class: "hint" }, `${room.watchers} watching`) : null,
    host ? el("div", { class: "join-row" },
      el("select", { id: "bot-skill", "aria-label": "Bot skill" }, [["easy", "Easy bot"], ["normal", "Normal bot"], ["hard", "Hard bot"]].map(([v, t]) => el("option", { value: v, selected: v === skill }, t))),
      el("button", { class: "btn", type: "button", disabled: room.players.length >= room.max, onclick: () => { store.set("botSkill", $("bot-skill").value); online.send({ t: "addBot", skill: $("bot-skill").value }); } }, "Add bot")) : null,
    el("div", { class: "stack" },
      host ? el("button", { class: "btn primary", type: "button", disabled: room.players.length < 2, onclick: () => online.send({ t: "start" }) },
        room.players.length < 2 ? "Waiting for players…" : `Start game (${room.players.length} players)`)
        : el("p", { class: "hint" }, "Waiting for the host to start the game…"),
      el("button", { class: "btn ghost", type: "button", onclick: () => { leaveOnline(); startMenu(); } }, "Leave room")),
  );
  openPanel(false);
}

let lastOptions = null;

function newGame(opts) {
  if (game) game.destroy();
  lastOptions = opts;
  fresh = null;
  viewing = null;
  game = new LocalGame(opts);
  mode = game.mode;              // with settings applied (Yamb's dice and columns)
  game.subscribe(onChange);
  closePanel();
  render(game.g, { type: "start" });
}

// ---------- Panels ----------

function openPanel(focus = true) {
  const wasOpen = !$("overlay").hidden;
  $("overlay").hidden = false;
  const panel = $("panel");
  if (!focus && wasOpen) return;   // a lobby update: keep the scroll and focus
  panel.scrollTop = 0;
  const f = panel.querySelector("input, select");
  if (f && focus) f.focus(); else { panel.tabIndex = -1; panel.focus({ preventScroll: true }); }
}
function closePanel() { $("overlay").hidden = true; $("panel").dataset.kind = ""; }

function helpPanel() {
  const m = mode || modeById(store.get("mode", "classic"));
  setPanel(
    el("h2", { id: "panel-title" }, "How to play: " + m.name),
    el("ol", { class: "rules" }, m.rules.map((r) => el("li", {}, r))),
    el("div", { class: "stack" }, el("button", { class: "btn primary", type: "button", onclick: () => (game ? closePanel() : startMenu()) }, game ? "Back to the game" : "Back")),
  );
  openPanel();
}

function menuPanel() {
  const room = game instanceof OnlineGame && online && online.room;
  setPanel(
    el("h2", { id: "panel-title" }, room ? `Menu · Room ${room.code}` : "Menu"),
    el("div", { class: "stack" },
      el("button", { class: "btn primary", type: "button", onclick: closePanel }, "Back to the game"),
      el("button", { class: "btn", type: "button", onclick: helpPanel }, "How to play"),
      room ? el("button", { class: "btn", type: "button", onclick: async () => {
        const link = inviteLink(room.code);
        try { if (navigator.share) await navigator.share({ title: "BoneSpin", url: link }); else { await navigator.clipboard.writeText(link); toast("Link copied. New people join as watchers."); } } catch { /* cancelled */ }
      } }, "Invite someone to watch") : null,
      room ? el("button", { class: "btn", type: "button", onclick: () => { leaveOnline(); startMenu(); } }, "Leave the game")
        : el("button", { class: "btn", type: "button", onclick: startMenu }, "New game")),
    room ? el("p", { class: "hint" }, "If you leave, your turns are played for you.") : null,
  );
  openPanel();
}

function gameOverPanel(g) {
  const rows = standings(g, mode);
  const me = rows.find((r) => r.index === meIdx());
  const solo = g.players.length === 1;
  const hasPoints = rows[0].points !== null;
  const title = !me ? `${rows[0].name} wins` : solo ? `You scored ${me.total}` : me.place === 1 ? (rows.filter((r) => r.place === 1).length > 1 ? "A tie for first!" : "You win!") : `${rows[0].name} wins`;
  const best = Number(store.get("best." + mode.id, "0"));
  if (me && me.total > best) store.set("best." + mode.id, me.total);
  const isOnline = game instanceof OnlineGame;
  const host = isOnline && online && online.isHost();
  $("panel").dataset.kind = "over";
  setPanel(
    el("h2", { id: "panel-title" }, title),
    el("p", {}, !me ? `${mode.name}, ${g.players.length} players.` : me.total > best && best > 0 ? `A new personal best in ${mode.name} (was ${best}).` : best ? `Your best in ${mode.name}: ${Math.max(best, me.total)}.` : `${mode.name}, ${g.players.length} player${solo ? "" : "s"}.`),
    el("table", {},
      el("thead", {}, el("tr", {}, el("th", {}, "#"), el("th", {}, "Player"), el("th", { class: "num" }, "Bonus"), el("th", { class: "num" }, "Total"),
        hasPoints ? el("th", { class: "num" }, "Points") : null)),
      el("tbody", {}, rows.map((r) => el("tr", { class: r.place === 1 ? "win" : "" },
        el("td", {}, String(r.place)), el("td", {}, r.name + (r.index === meIdx() && !solo ? " (you)" : "") + (r.instant ? " (served five-alike)" : "")),
        el("td", { class: "num" }, String(r.bonus + r.extra)), el("td", { class: "num" }, String(r.total)),
        hasPoints ? el("td", { class: "num" }, String(r.points)) : null)))),
    isOnline ? el("div", { class: "stack" },
      host ? el("button", { class: "btn primary", type: "button", onclick: () => online.send({ t: "again" }) }, "Play again (same room)")
        : el("p", { class: "hint" }, "The host can start another game in this room."),
      el("button", { class: "btn", type: "button", onclick: () => { leaveOnline(); startMenu(); } }, "Leave room"),
      el("button", { class: "btn ghost", type: "button", onclick: closePanel }, "Look at the card"))
    : el("div", { class: "stack" },
      el("button", { class: "btn primary", type: "button", onclick: () => newGame(lastOptions || { ...game.opts, mode: modeById(game.opts.modeId) }) }, "Play again"),
      el("button", { class: "btn", type: "button", onclick: startMenu }, "Change settings"),
      el("button", { class: "btn ghost", type: "button", onclick: closePanel }, "Look at the card")),
  );
  openPanel();
}

// ---------- Rendering ----------

const ncolsOf = () => columnsOf(mode).length;
// Your seat: 0 in a game on this device; online, wherever the server put you (-1 = watching).
const meIdx = () => (game ? game.me : 0);
const nameOf = (g, i) => (i === meIdx() ? "You" : g.players[i].name);
const cellName = (id) => {
  const c = game.g.cells.find((x) => x.id === id);
  const col = columnsOf(mode)[c.col];
  return c.box.name + (ncolsOf() > 1 ? ` (${col.name || "column " + (col.label || c.col + 1)})` : "");
};
let viewing = null;   // whose card a many-column mode shows; null = follow the turn

function onChange(g, ev) {
  if (game && game.mode) mode = game.mode;   // online: the server may have changed it
  if (ev.type === "fill") {
    fresh = { player: ev.player, box: ev.box };
    const mineNow = ev.player === meIdx();
    const tail = ev.second ? (mineNow ? " Double! Pick a second box." : " Double: one more box.") : "";
    toast(`${nameOf(g, ev.player)}: ${ev.score} in ${cellName(ev.box)}${ev.extra ? ` +${ev.extra} extra BoneSpin!` : ""}${ev.instantWin ? " Served on the first roll: instant win!" : ""}${tail}`);
    if (g.turn === meIdx() && !ev.second) viewing = null;
  }
  if (ev.type === "call") toast(`${ev.player === meIdx() ? "You call" : g.players[ev.player].name + " calls"} ${cellName(ev.cell)}.`);
  if (ev.type === "timeout") toast(ev.player === meIdx() ? "Time ran out: your dice were scored for you." : `${g.players[ev.player].name} ran out of time.`);
  if (ev.type === "left" && ev.player >= 0) toast(`${g.players[ev.player].name} left. Their turns are played for them.`);
  render(g, ev);
  if (ev.type === "fill" && g.status === "over") setTimeout(() => gameOverPanel(g), ev.instantWin ? 1600 : 900);
  if (ev.type === "timeout" && g.status === "over") setTimeout(() => gameOverPanel(g), 900);
}

function render(g, ev = {}) {
  $("mode-chip").textContent = mode.name;
  $("round").textContent = g.status === "over" ? "Game over" : mode.powerDie ? `Turn ${g.round}` : `Turn ${g.round} of ${g.cells.length}`;
  renderStatus(g);
  renderDice(g, ev);
  renderCard(g);
}

function savedNote(p) {
  return mode.bank && p.banked ? ` ${p.banked} saved roll${p.banked === 1 ? "" : "s"}.` : "";
}

function renderStatus(g) {
  const s = $("status");
  const p = g.players[g.turn];
  const mine = g.status === "playing" && g.turn === meIdx();
  s.classList.toggle("mine", mine);
  if (g.status === "over") {
    const top = standings(g, mode)[0];
    const how = top.instant ? " with a served five-alike" : top.points !== null ? ` with ${top.points} points` : ` with ${top.total}`;
    s.replaceChildren("Game over. ", el("strong", {}, g.players.length === 1 ? (top.points !== null ? `You scored ${top.total} (${top.points} points).` : `You scored ${top.total}.`) : `${top.index === meIdx() ? "You win" : top.name + " wins"}${how}.`));
    return;
  }
  const avail = rollsAvailable(g, mode);
  if (!mine) {
    s.replaceChildren(el("strong", {}, p.name), g.secondFill ? " is picking a second box…" : hasRolled(g) ? ` is rolling (${avail} left)…` : " is up next…", clockNote());
    return;
  }
  renderStatusInner(g, s, p, avail);
  s.append(clockNote());
}

// Seconds left on an online turn clock.
function clockNote() {
  const end = game && game.turnEndsAt;
  if (!end || game.g.status !== "playing") return "";
  const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return el("span", { class: "clock" + (left <= 10 ? " low" : "") }, ` ${left}s`);
}

function renderStatusInner(g, s, p, avail) {
  if (!hasRolled(g)) { s.replaceChildren(el("strong", {}, "Your turn."), " Roll the dice." + savedNote(p) + orderNote(g)); return; }
  if (g.secondFill) { s.replaceChildren(el("strong", {}, "Double!"), " Pick a second box for the same dice (×2)."); return; }
  const power = powerNote(g);
  if (mustCall(g, mode)) {
    s.replaceChildren(el("strong", {}, mode.call === "any" ? "Call a box" : "Call a row"),
      mode.call === "any" ? " (tap Call), or roll all five again." : ": every turn is called now. Tap Call on a row." );
    return;
  }
  const calledNote = g.called ? ` Called: ${cellName(g.called)}.` : callable(g, mode).length ? " You can call a row in the Call column now." : "";
  const wildNote = wildMessage(g);
  if (avail > 0) s.replaceChildren(el("strong", {}, wildNote || (g.locked.some(Boolean) ? "Matches are set aside." : "Tap dice to keep them,")),
    (wildNote ? " Or roll again." : g.locked.some(Boolean) ? " Roll again, or score now." : " roll again, or pick a box.") + calledNote + orderNote(g) + power);
  else s.replaceChildren(el("strong", {}, wildNote || "Pick a box to score."), calledNote + orderNote(g) + power);
}

function powerNote(g) {
  if (!g.power || !g.power.face) return "";
  return ` Power die: ${POWER[g.power.face]}. ${POWER_HELP[g.power.face]}`;
}

function orderNote(g) {
  const cols = columnsOf(mode);
  if (cols.length !== 1 || !cols[0].order) return "";
  const p = g.players[g.turn];
  const next = g.cells.find((c) => p.card[c.id] === null);
  return next ? ` This turn goes in ${next.box.name}.` : "";
}

function wildMessage(g) {
  const fa = mode.fiveAlike;
  if (!fa || !fa.wild || !isFiveAlike(g.dice)) return "";
  const p = g.players[g.turn];
  if (g.cells.some((c) => c.box.id === fa.box && p.card[c.id] === null)) return "";
  const opts = optionsFor(g, mode);
  const allowed = opts.filter((o) => o.allowed);
  const extra = Math.max(0, ...opts.map((o) => o.extra));
  const where = g.settings.wildRule === "free" ? "It can go in any box"
    : allowed.length === 1 ? `It goes in ${cellName(allowed[0].id)}`
    : allowed.every((o) => o.cell.box.section === "upper") ? "It goes in a number box"
    : "It's wild in the boxes from Trio down";
  return `Five alike${extra ? `: +${extra} extra BoneSpin!` : "!"} ${where}.`;
}

function renderDice(g, ev) {
  const mine = g.status === "playing" && g.turn === meIdx();
  const rolled = hasRolled(g);
  const avail = rollsAvailable(g, mode);
  const blocked = mustCall(g, mode);
  const count = mode.dice + (g.power ? 1 : 0);
  const tray = $("dice");
  if (tray.children.length !== count) {
    tray.replaceChildren(...Array.from({ length: count }, (_, i) => el("button", { class: "die", type: "button", onclick: () => game.toggle(i) })));
  }
  tray.dataset.count = count;
  [...tray.children].forEach((b, i) => {
    const shake = () => {
      if (ev.type === "roll" && ev.rolled && ev.rolled[i] && !reduceMotion.matches) { b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake"); }
    };
    if (i === mode.dice) {                         // the power die
      const f = g.power.face;
      b.className = "die power" + (f ? "" : " blank") + (g.power.held && f ? " held" : "") + (g.power.locked ? " locked" : "");
      b.replaceChildren(f ? el("span", { class: "power-face" }, POWER[f]) : "");
      b.disabled = !mine || !rolled || avail === 0 || blocked || g.power.locked;
      b.title = f ? POWER_HELP[f] : "The power die";
      b.setAttribute("aria-label", f ? `Power die: ${POWER[f]}${g.power.held ? ", kept" : ""}` : "Power die: not rolled");
      b.setAttribute("aria-pressed", g.power.held && f ? "true" : "false");
      shake();
      return;
    }
    const v = g.dice[i];
    const color = v && mode.faceColor ? mode.faceColor(v, i) : "";
    b.className = "die" + (v ? "" : " blank") + (g.held[i] && v ? " held" : "") + (g.locked[i] ? " locked" : "")
      + (color ? (mode.colorStyle === "face" ? " f-" : " c-") + color : "");
    b.replaceChildren(...(v ? PIPS[v].map((n) => el("span", { class: "pip p" + n })) : []));
    b.disabled = !mine || !rolled || avail === 0 || blocked || g.locked[i];
    b.setAttribute("aria-label", v ? `Die ${i + 1}: ${v}${color ? " " + color : ""}${g.locked[i] ? ", set aside" : g.held[i] ? ", kept" : ""}` : `Die ${i + 1}: not rolled`);
    b.setAttribute("aria-pressed", g.held[i] && v ? "true" : "false");
    shake();
  });
  const btn = $("roll");
  const yambBlocked = blocked && mode.call !== "any";
  btn.disabled = !mine || avail === 0 || yambBlocked;
  const usingSaved = mode.bank && g.rollsLeft === 0 && avail > 0;
  const label = g.status === "over" ? "Game over" : !rolled ? "Roll" : g.secondFill ? "Pick a box" : yambBlocked ? "Call a row first"
    : avail === 0 ? "No rolls left" : blocked ? "Roll all again" : g.tallied ? "Roll all five" : usingSaved ? "Use a saved roll" : "Roll again";
  btn.replaceChildren(label, g.status === "playing" && rolled && avail && !yambBlocked ? el("span", { class: "left" }, `(${avail})`) : "");
}

// One-column modes show every player side by side. Modes with several
// columns (Triple Play, Balut, Yamb) show one player's card, with tabs to switch.
function renderCard(g) {
  const n = g.players.length;
  const cols = columnsOf(mode);
  const multi = cols.length > 1;
  const cur = g.status === "playing" ? g.turn : -1;
  const me = meIdx();
  const mine = cur === me && me >= 0;
  const picking = mine && hasRolled(g);
  const calls = picking ? new Set(callable(g, mode)) : new Set();
  const blocked = picking && mustCall(g, mode);
  const opts = picking ? optionsFor(g, mode) : [];
  const allowed = opts.filter((o) => o.allowed);
  const bestScore = allowed.length ? Math.max(...allowed.map((o) => o.score)) : -1;
  const tot = g.players.map((p) => totals(p, mode, g.cells));
  const view = multi ? (viewing ?? (cur >= 0 ? cur : Math.max(0, me))) : null;

  // The table's data columns: { player, col, label, active }.
  const dcols = multi
    ? cols.map((c, ci) => ({ player: view, col: ci, label: c.label || String(ci + 1), title: c.name, active: view === cur }))
    : g.players.map((p, i) => ({ player: i, col: 0, label: i === me ? (n > 1 ? "You" : p.name) : p.name, title: p.bot ? p.name + " (bot, " + p.bot.skill + ")" : p.name, active: i === cur }));

  const head = el("tr", {}, el("th", { scope: "col" }, el("span", { class: "sr" }, "Box")),
    dcols.map((d) => el("th", { scope: "col", class: d.active ? "active" : "", title: d.title }, d.label)));

  const boxRow = (b) => el("tr", {},
    el("th", { scope: "row", title: b.help }, b.name),
    dcols.map((d) => {
      const id = cellId(b.id, d.col, cols.length);
      const v = g.players[d.player].card[id];
      const td = el("td", { class: (d.active ? "active-col" : "") + (fresh && fresh.player === d.player && fresh.box === id ? " fresh" : "") + (d.active && g.called === id ? " called" : "") });
      if (v !== null) td.textContent = String(v);
      else if (d.player === me && calls.has(id) && (blocked || cols[d.col].order === "called")) {
        td.append(el("button", { class: "pick call", type: "button", "aria-label": `Call ${cellName(id)}`, onclick: () => game.call(id) }, "Call"));
      } else if (d.player === me && picking && !blocked) {
        const o = opts.find((x) => x.id === id);
        td.append(el("button", {
          class: "pick" + (o.score === 0 ? " zero" : "") + (o.allowed && o.score === bestScore && o.score > 0 ? " best" : ""),
          type: "button", disabled: !o.allowed,
          "aria-label": `Score ${o.score} in ${cellName(id)}`,
          onclick: () => game.fill(id),
        }, String(o.score)));
      }
      return td;
    }));

  const colTot = (d) => tot[d.player].columns[d.col];
  const sumRow = (label, cls, fn, title) => el("tr", { class: cls },
    el("th", { scope: "row", title }, label), dcols.map((d) => el("td", { class: d.active ? "active-col" : "" }, fn(colTot(d), d))));

  const ub = mode.upperBonus, cb = mode.colorBonus;
  const boxes = boxesOf(mode, g.settings);
  const of = (sec) => boxes.filter((b) => (sec === "lower" ? !["upper", "color", "middle"].includes(b.section) : b.section === sec));
  const upperBoxes = of("upper"), colorBoxes = of("color"), middleBoxes = of("middle"), lowerBoxes = of("lower");
  const done = (list, d) => list.every((b) => g.players[d.player].card[cellId(b.id, d.col, cols.length)] !== null);
  const fa = mode.fiveAlike;
  const rows = [
    ...upperBoxes.map(boxRow),
    ub || lowerBoxes.length ? sumRow("Numbers", "sum", (t) => ub ? `${t.upper}/${bonusTarget(ub)}` : String(t.upper)) : null,
    ub ? sumRow("Bonus", "sum", (t, d) => t.bonus ? `+${t.bonus}` : done(upperBoxes, d) ? "0" : "") : null,
    ...colorBoxes.map(boxRow),
    colorBoxes.length ? sumRow("Colors", "sum", (t) => cb ? `${t.color}/${bonusTarget(cb)}` : String(t.color)) : null,
    cb ? sumRow("Color bonus", "sum", (t, d) => t.colorBonus ? `+${t.colorBonus}` : done(colorBoxes, d) ? "0" : "") : null,
    ...middleBoxes.map(boxRow),
    middleBoxes.length ? sumRow("Middle", "sum", (t, d) => (done(middleBoxes, d) && g.players[d.player].card[cellId("ones", d.col, cols.length)] !== null ? String(t.middle) : ""), "(Max − Min) × Ones") : null,
    ...lowerBoxes.map(boxRow),
    fa && fa.extra && g.settings.extraBonus !== "off" ? sumRow("Extra BoneSpin", "sum", (t) => t.extra ? `+${t.extra}` : "") : null,
    sumRow(multi ? "Column total" : "Total", "total", (t) => String(t.total)),
  ];
  if (multi) {
    if (cols.some((c) => c.mult !== 1)) rows.push(sumRow("Counts", "sum", (t) => `×${t.mult} = ${t.total * t.mult}`));
    rows.push(el("tr", { class: "total" }, el("th", { scope: "row" }, "Score"),
      el("td", { colspan: cols.length }, String(tot[view].total))));
    const pts = pointsOf(g.players[view], mode, g.cells, g.settings);
    if (pts !== null) rows.push(el("tr", { class: "sum" }, el("th", { scope: "row", title: "Match points, counted at the end. See How to play." }, "Points"),
      el("td", { colspan: cols.length }, String(pts))));
  }

  $("card").replaceChildren(
    el("colgroup", {}, el("col", { class: "boxcol" }), dcols.map(() => el("col"))),
    el("thead", {}, head),
    el("tbody", {}, rows.filter(Boolean)),
  );

  // Player tabs above a many-column card.
  const tabs = $("card-tabs");
  tabs.hidden = !multi || n === 1;
  if (!tabs.hidden) {
    tabs.replaceChildren(...g.players.map((p, i) => el("button", {
      type: "button", class: "tab" + (i === view ? " on" : "") + (i === cur ? " turn" : ""),
      "aria-pressed": i === view ? "true" : "false",
      onclick: () => { viewing = i === cur ? null : i; renderCard(g); },
    }, i === me ? "You" : p.name, el("span", { class: "tab-score" }, String(tot[i].total)))));
  }
}

function toast(text) {
  const t = $("toast");
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

// ---------- Wiring ----------

$("roll").addEventListener("click", () => game && game.roll());
$("menu-btn").addEventListener("click", () => (game && game.g ? menuPanel() : online && online.room ? lobbyPanel(online.room) : startMenu()));
$("help-btn").addEventListener("click", helpPanel);
$("overlay").addEventListener("click", (e) => { if (e.target === $("overlay") && game && game.g) closePanel(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("overlay").hidden && game && game.g) { closePanel(); return; }
  if (!$("overlay").hidden || !game || !game.g || e.target.closest("input, select")) return;
  if (e.key === " " || e.key === "r") { e.preventDefault(); game.roll(); }
  else if (/^[1-7]$/.test(e.key)) game.toggle(Number(e.key) - 1);
});
// The online turn clock ticks down once a second.
setInterval(() => { if (game && game.g && game.turnEndsAt && game.g.status === "playing") renderStatus(game.g); }, 1000);

// On load: finish a sign-in, then carry on with whatever was going on, so a
// refresh, an app switch or a reboot drops you back into your game.
async function boot() {
  const back = await auth.finishSignIn();
  if (back && back.error) toast(back.error);
  const room = (back && back.after && back.after.room) || pendingRoom();
  if (room && CONFIG.wsUrl) {
    if (!signedIn() || store.get("name", "") === "") return joinPanel(room);
    joinRoom(room);
    return;
  }
  const local = savedLocalGame();
  if (local) {
    try {
      const m = modeById(local.opts.modeId);
      if (m.id !== local.opts.modeId) throw new Error("mode gone");
      resumeGame(local);
      return;
    } catch { clearLocalGame(); }
  }
  // An online seat from before (the server remembers it by this device's session or your account).
  if (CONFIG.wsUrl && signedIn() && (savedSession() || auth.currentUser())) {
    startMenu();
    connect();
    return;
  }
  startMenu();
}

function resumeGame(saved) {
  if (game) game.destroy();
  const opts = { ...saved.opts, mode: modeById(saved.opts.modeId) };
  lastOptions = opts;
  fresh = null; viewing = null;
  game = new LocalGame(opts, saved.game);
  mode = game.mode;
  game.subscribe(onChange);
  closePanel();
  render(game.g, { type: "sync" });
}

boot();

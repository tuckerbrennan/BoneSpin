// BoneSpin page: start menu, dice tray, scorecard, panels.
import { options, totals, standings, hasRolled, extraBonusFor, isFiveAlike } from "./engine.js";
import { MODES, modeById } from "./modes/index.js";
import { LocalGame } from "./local.js";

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

// Choices are remembered on this device.
const store = {
  get: (k, d) => { try { const v = localStorage.getItem("bs." + k); return v === null ? d : v; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem("bs." + k, v); } catch { /* private mode */ } },
};

const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

let game = null;      // LocalGame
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
      game && game.g.status === "playing" ? el("button", { class: "btn ghost", type: "button", onclick: closePanel }, "Back to the game") : null),
  );
  $("mode").addEventListener("change", (e) => { const mm = modeById(e.target.value); blurb.textContent = mm.blurb; fillSettings(mm); });
  $("start").addEventListener("click", () => {
    const mm = modeById($("mode").value);
    const settings = {};
    for (const s of mm.settings || []) {
      settings[s.id] = $("set-" + s.id).value;
      store.set("set." + mm.id + "." + s.id, settings[s.id]);
    }
    const name = $("name").value.trim().slice(0, 16) || "You";
    const opts = { mode: mm, name, opponents: Number($("opponents").value), skill: $("skill").value, fast: $("speed").value === "fast", settings };
    store.set("name", name); store.set("mode", mm.id); store.set("opponents", opts.opponents);
    store.set("skill", opts.skill); store.set("speed", $("speed").value);
    newGame(opts);
  });
  openPanel();
}

let lastOptions = null;

function newGame(opts) {
  if (game) game.destroy();
  lastOptions = opts;
  mode = opts.mode;
  fresh = null;
  game = new LocalGame(opts);
  game.subscribe(onChange);
  closePanel();
  render(game.g, { type: "start" });
}

// ---------- Panels ----------

function openPanel() {
  $("overlay").hidden = false;
  const panel = $("panel");
  panel.scrollTop = 0;
  const f = panel.querySelector("input, select");
  if (f) f.focus(); else { panel.tabIndex = -1; panel.focus({ preventScroll: true }); }
}
function closePanel() { $("overlay").hidden = true; }

function helpPanel() {
  const m = mode || modeById(store.get("mode", "classic"));
  $("panel").replaceChildren(
    el("h2", { id: "panel-title" }, "How to play: " + m.name),
    el("ol", { class: "rules" }, m.rules.map((r) => el("li", {}, r))),
    el("div", { class: "stack" }, el("button", { class: "btn primary", type: "button", onclick: () => (game ? closePanel() : startMenu()) }, game ? "Back to the game" : "Back")),
  );
  openPanel();
}

function menuPanel() {
  $("panel").replaceChildren(
    el("h2", { id: "panel-title" }, "Menu"),
    el("div", { class: "stack" },
      el("button", { class: "btn primary", type: "button", onclick: closePanel }, "Back to the game"),
      el("button", { class: "btn", type: "button", onclick: helpPanel }, "How to play"),
      el("button", { class: "btn", type: "button", onclick: startMenu }, "New game")),
  );
  openPanel();
}

function gameOverPanel(g) {
  const rows = standings(g, mode);
  const me = rows.find((r) => r.index === 0);
  const solo = g.players.length === 1;
  const title = solo ? `You scored ${me.total}` : me.place === 1 ? (rows.filter((r) => r.place === 1).length > 1 ? "A tie for first!" : "You win!") : `${rows[0].name} wins`;
  const best = Number(store.get("best." + mode.id, "0"));
  if (me.total > best) store.set("best." + mode.id, me.total);
  $("panel").replaceChildren(
    el("h2", { id: "panel-title" }, title),
    el("p", {}, me.total > best && best > 0 ? `A new personal best in ${mode.name} (was ${best}).` : best ? `Your best in ${mode.name}: ${Math.max(best, me.total)}.` : `${mode.name}, ${g.players.length} player${solo ? "" : "s"}.`),
    el("table", {},
      el("thead", {}, el("tr", {}, el("th", {}, "#"), el("th", {}, "Player"), el("th", { class: "num" }, "Bonus"), el("th", { class: "num" }, "Total"))),
      el("tbody", {}, rows.map((r) => el("tr", { class: r.place === 1 ? "win" : "" },
        el("td", {}, String(r.place)), el("td", {}, r.name),
        el("td", { class: "num" }, String(r.bonus + r.extra)), el("td", { class: "num" }, String(r.total)))))),
    el("div", { class: "stack" },
      el("button", { class: "btn primary", type: "button", onclick: () => newGame(lastOptions) }, "Play again"),
      el("button", { class: "btn", type: "button", onclick: startMenu }, "Change settings"),
      el("button", { class: "btn ghost", type: "button", onclick: closePanel }, "Look at the card")),
  );
  openPanel();
}

// ---------- Rendering ----------

function onChange(g, ev) {
  if (ev.type === "fill") {
    fresh = { player: ev.player, box: ev.box };
    const who = g.players[ev.player];
    const boxName = mode.boxes.find((b) => b.id === ev.box).name;
    toast(`${who.bot ? who.name : "You"}: ${ev.score} in ${boxName}${ev.extra ? ` +${ev.extra} extra BoneSpin!` : ""}`);
  }
  render(g, ev);
  if (ev.type === "fill" && g.status === "over") setTimeout(() => gameOverPanel(g), 900);
}

function render(g, ev = {}) {
  $("mode-chip").textContent = mode.name;
  $("round").textContent = g.status === "over" ? "Game over" : `Turn ${g.round} of ${mode.boxes.length}`;
  renderStatus(g);
  renderDice(g, ev);
  renderCard(g);
}

function renderStatus(g) {
  const s = $("status");
  const p = g.players[g.turn];
  const mine = g.status === "playing" && !p.bot;
  s.classList.toggle("mine", mine);
  if (g.status === "over") {
    const top = standings(g, mode)[0];
    s.replaceChildren("Game over. ", el("strong", {}, g.players.length === 1 ? `You scored ${top.total}.` : `${top.name} wins with ${top.total}.`));
    return;
  }
  if (!mine) {
    s.replaceChildren(el("strong", {}, p.name), hasRolled(g, mode) ? ` is rolling (${g.rollsLeft} left)…` : " is up next…");
    return;
  }
  if (!hasRolled(g, mode)) { s.replaceChildren(el("strong", {}, "Your turn."), " Roll the dice."); return; }
  const wildNote = wildMessage(g);
  if (g.rollsLeft > 0) s.replaceChildren(el("strong", {}, wildNote || "Tap dice to keep them,"), wildNote ? " Or roll again." : " roll again, or pick a box.");
  else s.replaceChildren(el("strong", {}, wildNote || "Pick a box to score."));
}

function wildMessage(g) {
  const p = g.players[g.turn];
  const fa = mode.fiveAlike;
  if (!fa || !isFiveAlike(g.dice) || p.card[fa.box] === null) return "";
  const extra = extraBonusFor(p.card, g.dice, mode, g.settings);
  const allowed = options(p.card, g.dice, mode, g.settings).filter((o) => o.allowed);
  const where = g.settings.wildRule === "free" ? "It can go in any box"
    : allowed.length === 1 ? `It goes in ${mode.boxes.find((b) => b.id === allowed[0].id).name}`
    : "It's wild in the boxes from Trio down";
  return `Five alike${extra ? `: +${extra} extra BoneSpin!` : "!"} ${where}.`;
}

function renderDice(g, ev) {
  const mine = g.status === "playing" && !g.players[g.turn].bot;
  const rolled = hasRolled(g, mode);
  const tray = $("dice");
  if (tray.children.length !== mode.dice) {
    tray.replaceChildren(...Array.from({ length: mode.dice }, (_, i) => el("button", { class: "die", type: "button", onclick: () => game.toggle(i) })));
  }
  [...tray.children].forEach((b, i) => {
    const v = g.dice[i];
    b.className = "die" + (v ? "" : " blank") + (g.held[i] && v ? " held" : "");
    b.replaceChildren(...(v ? PIPS[v].map((n) => el("span", { class: "pip p" + n })) : []));
    b.disabled = !mine || !rolled || g.rollsLeft === 0;
    b.setAttribute("aria-label", v ? `Die ${i + 1}: ${v}${g.held[i] ? ", kept" : ""}` : `Die ${i + 1}: not rolled`);
    b.setAttribute("aria-pressed", g.held[i] && v ? "true" : "false");
    if (ev.type === "roll" && ev.rolled[i] && !reduceMotion.matches) {
      b.classList.remove("shake"); void b.offsetWidth; b.classList.add("shake");
    }
  });
  const btn = $("roll");
  btn.disabled = !mine || g.rollsLeft === 0;
  btn.replaceChildren(g.status === "over" ? "Game over" : !rolled ? "Roll" : g.rollsLeft ? "Roll again" : "No rolls left",
    g.status === "playing" && rolled && g.rollsLeft ? el("span", { class: "left" }, `(${g.rollsLeft})`) : "");
}

function renderCard(g) {
  const n = g.players.length;
  const cur = g.status === "playing" ? g.turn : -1;
  const me = g.players[0];
  const picking = cur === 0 && hasRolled(g, mode);
  const opts = picking ? options(me.card, g.dice, mode, g.settings) : [];
  const allowed = opts.filter((o) => o.allowed);
  const bestScore = allowed.length ? Math.max(...allowed.map((o) => o.score)) : -1;
  const tot = g.players.map((p) => totals(p, mode));

  const head = el("tr", {}, el("th", { scope: "col" }, el("span", { class: "sr" }, "Box")),
    g.players.map((p, i) => el("th", { scope: "col", class: i === cur ? "active" : "", title: p.bot ? p.name + " (bot, " + p.bot.skill + ")" : p.name }, i === 0 ? (n > 1 ? "You" : p.name) : p.name)));

  const boxRow = (b) => el("tr", {},
    el("th", { scope: "row", title: b.help }, b.name),
    g.players.map((p, i) => {
      const v = p.card[b.id];
      const td = el("td", { class: (i === cur ? "active-col" : "") + (fresh && fresh.player === i && fresh.box === b.id ? " fresh" : "") });
      if (v !== null) td.textContent = String(v);
      else if (i === 0 && picking) {
        const o = opts.find((x) => x.id === b.id);
        td.append(el("button", {
          class: "pick" + (o.score === 0 ? " zero" : "") + (o.allowed && o.score === bestScore && o.score > 0 ? " best" : ""),
          type: "button", disabled: !o.allowed,
          "aria-label": `Score ${o.score} in ${b.name}`,
          onclick: () => game.fill(b.id),
        }, String(o.score)));
      }
      return td;
    }));

  const sumRow = (label, cls, fn) => el("tr", { class: cls },
    el("th", { scope: "row" }, label), tot.map((t, i) => el("td", { class: i === cur ? "active-col" : "" }, fn(t, i))));

  const ub = mode.upperBonus;
  const upperBoxes = mode.boxes.filter((b) => b.section === "upper");
  const lowerBoxes = mode.boxes.filter((b) => b.section !== "upper");
  const rows = [
    ...upperBoxes.map(boxRow),
    sumRow("Numbers", "sum", (t) => ub ? `${t.upper}/${ub.threshold}` : String(t.upper)),
    ub ? sumRow(`Bonus`, "sum", (t, i) => t.bonus ? `+${t.bonus}` : upperBoxes.every((b) => g.players[i].card[b.id] !== null) ? "0" : "") : null,
    ...lowerBoxes.map(boxRow),
    mode.fiveAlike && mode.fiveAlike.extra && g.settings.extraBonus !== "off" ? sumRow("Extra BoneSpin", "sum", (t) => t.extra ? `+${t.extra}` : "") : null,
    sumRow("Total", "total", (t) => String(t.total)),
  ];

  $("card").replaceChildren(
    el("colgroup", {}, el("col", { class: "boxcol" }), g.players.map(() => el("col"))),
    el("thead", {}, head),
    el("tbody", {}, rows.filter(Boolean)),
  );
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
$("menu-btn").addEventListener("click", () => (game ? menuPanel() : startMenu()));
$("help-btn").addEventListener("click", helpPanel);
$("overlay").addEventListener("click", (e) => { if (e.target === $("overlay") && game) closePanel(); });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("overlay").hidden && game) { closePanel(); return; }
  if (!$("overlay").hidden || !game || e.target.closest("input, select")) return;
  if (e.key === " " || e.key === "r") { e.preventDefault(); game.roll(); }
  else if (/^[1-6]$/.test(e.key)) game.toggle(Number(e.key) - 1);
});

startMenu();

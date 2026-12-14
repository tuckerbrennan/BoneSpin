// BoneSpin game server: serves public/ (for local testing) and online rooms at /ws.
//   cd server && npm install && npm start   ->  http://localhost:8788/
// In production it runs next to TileDrop's server on the same Lightsail
// instance; Caddy sends https://tiledrop.bapstack.com/bonespin/* here.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { Hub } from "./hub.js";
import { makeAuth } from "./auth.js";

const PORT = +process.env.PORT || 8788;
const HOST = process.env.HOST || undefined; // HOST=127.0.0.1 in production (Caddy sits in front)
// Comma-separated page origins allowed to open a game connection. Unset = any (local testing).
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/health") { res.writeHead(200, { "content-type": "text/plain" }); return res.end("ok"); }
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(ROOT, path));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch {
    res.writeHead(404); res.end("Not found");
  }
});

// Rooms and games are saved here so a restart or deploy doesn't end them.
const STATE_FILE = process.env.STATE_FILE || "";
let saved = null;
if (STATE_FILE) {
  try { saved = JSON.parse(readFileSync(STATE_FILE, "utf8")); } catch (e) { if (e.code !== "ENOENT") console.error("Couldn't read saved rooms:", e.message); }
}
const store = STATE_FILE ? { save: (data) => { writeFileSync(STATE_FILE + ".tmp", JSON.stringify(data)); renameSync(STATE_FILE + ".tmp", STATE_FILE); } } : null;

const auth = makeAuth();
const hub = new Hub({ auth, store, saved });
if (saved) console.log(`Restored ${hub.rooms.size} room(s)`);
setInterval(() => hub.sweep(), 10 * 60e3).unref();
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { if (store) try { store.save(hub.toJSON()); } catch { /* best effort */ } process.exit(0); });
console.log(auth ? "Online play needs a BapStack Games account" : "Sign-in off: online play is open to guests (set COGNITO_USER_POOL_ID and COGNITO_CLIENT_ID)");
const wss = new WebSocketServer({
  server, path: "/ws", maxPayload: 16 * 1024,
  verifyClient: ({ origin }) => ALLOWED_ORIGINS.length === 0 || ALLOWED_ORIGINS.includes(origin),
});
wss.on("connection", (ws) => {
  const client = hub.connect({ send: (m) => ws.readyState === 1 && ws.send(JSON.stringify(m)) });
  ws.on("message", (data) => { let m; try { m = JSON.parse(data); } catch { return; } hub.message(client, m); });
  ws.on("close", () => hub.disconnect(client));
});

server.listen(PORT, HOST, () => console.log(`BoneSpin server on http://${HOST || "localhost"}:${PORT}/`));

// BapStack Games accounts (shared with TileDrop): sign in through Cognito's hosted pages (authorization code + PKCE).
// Tokens are kept in this browser's localStorage; the game server checks the ID token.
import { CONFIG } from "./config.js";
const cfg = CONFIG.auth;
const KEY = "bs.auth";
const PENDING = "bs.authPending";

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const randomString = () => b64url(crypto.getRandomValues(new Uint8Array(32)));
// Always the page itself (index.html is served at "/"), as registered with Cognito.
const redirectUri = () => location.origin + location.pathname.replace(/index\.html$/, "");

function readTokens() { try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; } }
function writeTokens(t) { try { t ? localStorage.setItem(KEY, JSON.stringify(t)) : localStorage.removeItem(KEY); } catch { /* private mode */ } }

function claims(jwt) {
  try {
    const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(decodeURIComponent(escape(atob(part))));
  } catch { return null; }
}

async function tokenCall(params) {
  const r = await fetch(`https://${cfg.domain}/oauth2/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: cfg.clientId, ...params }),
  });
  if (!r.ok) throw new Error("token " + r.status);
  return r.json();
}

function save(j, refresh) {
  const c = claims(j.id_token);
  const t = { id: j.id_token, refresh: j.refresh_token || refresh, exp: (c?.exp || 0) * 1000, email: c?.email || "" };
  writeTokens(t);
  return t;
}

export const authEnabled = () => !!cfg;

// The signed-in player, or null.
export function currentUser() {
  const t = cfg && readTokens();
  return t && t.refresh ? { email: t.email } : null;
}

// Send the player to the sign-in page. `after` is remembered and returned by finishSignIn().
export async function signIn({ signUp = false, after = {} } = {}) {
  if (!cfg) return;
  const verifier = randomString();
  const state = randomString();
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, after }));
  const q = new URLSearchParams({
    response_type: "code", client_id: cfg.clientId, redirect_uri: redirectUri(),
    scope: "openid email profile", state, code_challenge: challenge, code_challenge_method: "S256",
  });
  location.assign(`https://${cfg.domain}/${signUp ? "signup" : "oauth2/authorize"}?${q}`);
}

// Call once on page load. Returns { signedIn, after, error } when coming back from sign-in, else null.
export async function finishSignIn() {
  if (!cfg) return null;
  const url = new URL(location.href);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const err = url.searchParams.get("error");
  if (!code && !err) return null;
  let pending = null;
  try { pending = JSON.parse(sessionStorage.getItem(PENDING) || "null"); } catch { /* ignore */ }
  sessionStorage.removeItem(PENDING);
  // Clean the address bar, and put back the room the player was joining.
  ["code", "state", "error", "error_description"].forEach((k) => url.searchParams.delete(k));
  const after = pending?.after || {};
  if (after.room) url.searchParams.set("room", after.room);
  history.replaceState(null, "", url);
  if (err) return { signedIn: false, after, error: "Sign-in was cancelled." };
  if (!pending || !state || pending.state !== state) return { signedIn: false, after, error: "Sign-in didn't finish. Please try again." };
  try {
    save(await tokenCall({ grant_type: "authorization_code", code, redirect_uri: redirectUri(), code_verifier: pending.verifier }));
    return { signedIn: true, after };
  } catch {
    return { signedIn: false, after, error: "Sign-in didn't finish. Please try again." };
  }
}

// Returns a fresh ID token for the game server, refreshing it if needed. null if signed out.
export async function idToken() {
  const t = cfg && readTokens();
  if (!t) return null;
  if (t.exp - Date.now() > 120000) return t.id;
  try {
    return save(await tokenCall({ grant_type: "refresh_token", refresh_token: t.refresh }), t.refresh).id;
  } catch {
    writeTokens(null);
    return null;
  }
}

export async function signOut() {
  const t = readTokens();
  writeTokens(null);
  if (!cfg) return;
  if (t?.refresh) {
    try {
      await fetch(`https://${cfg.domain}/oauth2/revoke`, {
        method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: t.refresh, client_id: cfg.clientId }),
      });
    } catch { /* the token still expires on its own */ }
  }
  location.assign(`https://${cfg.domain}/logout?${new URLSearchParams({ client_id: cfg.clientId, logout_uri: redirectUri() })}`);
}

export function forgetTokens() { writeTokens(null); }

// Where online play lives. On localhost the local server (server/, port 8788)
// is used; other local ports (python http.server on 8790) play offline only.
const local = ["localhost", "127.0.0.1"].includes(location.hostname);
export const CONFIG = {
  // null turns online play off (solo and bot games still work).
  // Dev and Prod have separate game servers (and, later, separate history and ratings).
  wsUrl: local ? (location.port === "8788" ? `ws://${location.host}/ws` : null)
    : location.hostname.startsWith("dev.") ? "wss://tiledrop.bapstack.com/bonespin-dev/ws" : "wss://tiledrop.bapstack.com/bonespin/ws",
  // The shared BapStack Games account pool (Cognito tiledrop-players, us-east-2). Not secret.
  // Only http://localhost:8788/ is registered locally; other local ports play as guests.
  auth: local && location.port !== "8788" ? null : { domain: "tiledrop-bapstack.auth.us-east-2.amazoncognito.com", clientId: "323b0msbllsogg9o3h0717nvvl" },
};

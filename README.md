# BoneSpin

BoneSpin is BapStack's five-dice roll-and-score game, with 20 game modes chosen from one dropdown. Classic is the default.

Status: steps 1 to 3 are built: the rules engine, bots (Easy, Normal, Hard) and the table, for solo play or against up to 5 bots, in 16 modes: Classic, Triple Play, Yacht, Nordic, Nordic in Order, Big Six, Generala, Golden Fifty, Colors, Rainbow, Balut, Yamb, Cheerio, Hooligan, Crag and Power Up. The 4 shared-board and word modes show as "coming soon".

Online play (step 6, first part): sign in with a BapStack Games account (the same one as TileDrop), create a room, share its code or link, add bots and play any live mode together, with an optional turn timer. Games survive a refresh, switching apps, a reboot of your device and a restart of the server: your seat is kept by this device's session and by your account, and solo games are saved on the device after every move. Game history, Elo ratings, leaderboards and Quick Play matching come next.

Live: https://bonespin.bapstack.com (Prod) and https://dev.bonespin.bapstack.com (Dev). The design, with every mode's rules and the build order, is in [docs/design.md](docs/design.md).

## Run it

The site is the `public/` folder, plain HTML, CSS and JavaScript with no build step. Serve it with any static server, for example:

```bash
npm start
```

That serves http://localhost:8790 for solo and bot games. Opening `index.html` straight from disk won't work, because browsers don't load JavaScript modules from `file://`.

To try online play locally, run the game server instead, which also serves the site:

```bash
cd server && npm install && npm start
```

Then open http://localhost:8788 in two browsers. Without `COGNITO_USER_POOL_ID` and `COGNITO_CLIENT_ID` the server lets anyone play; the page still asks you to sign in, and only `http://localhost:8788/` is registered as a local sign-in address. Set `STATE_FILE=rooms.json` to keep rooms across server restarts.

## Test it

```bash
npm test
```

Runs the online room tests (joining, turns, bots, the turn clock, players who leave, sign-in, saving across a server restart), the rules checks for every Classic box, the wild five-alike rule and the turn flow, then 300 full bot-only games with 1 to 6 players that must all end with every box filled and totals that add up. It also checks that Hard bots average well above Easy ones (Hard averages about 249 in solo play). Needs Node 20 or later.

## Deploy

Hosting is AWS Amplify app `bonespin` (`d24tk6ozogzyvq`, us-east-2), with branches `prod` (bonespin.bapstack.com) and `dev` (dev.bonespin.bapstack.com). It takes manual uploads, so pushing to GitHub doesn't deploy. After committing:

```bash
deploy/deploy.sh
```

That uploads `public/` to both branches, the rule until BoneSpin has regular live players. `deploy/deploy.sh dev` or `deploy/deploy.sh prod` does one. It needs the AWS CLI signed in to the BapStack account.

### Game server

Online rooms run on the TileDrop Lightsail instance (`tiledrop-ws`, us-east-2) as two services, `bonespin@prod` (port 8788) and `bonespin@dev` (port 8789). Caddy sends `https://tiledrop.bapstack.com/bonespin/` and `/bonespin-dev/` to them; that route is in the Caddyfile in tuckerbrennan/bapstackgames and must be deployed first. Then:

```bash
deploy/deploy-server.sh            # both, the current rule; or dev / prod, and a git ref
```

Rooms in progress are saved in `/var/lib/bonespin/<env>/rooms.json` and carry on after a deploy.

Sign-in needs BoneSpin's addresses on the shared app client's callback and sign-out lists, once: `deploy/cognito-urls.sh` reads the client, adds them and writes it back (keeping a copy in `/tmp`).

## Layout

| File | What it does |
| --- | --- |
| `public/engine.js` | Rules engine: dice, rolls, keeping, scoring, the wild five-alike rule, turns, totals, standings. No DOM, so the game server shares it. `exportGame` and `importGame` turn a game into plain data and back. |
| `public/modes/*.js` | Each mode as data: boxes, columns, bonuses, saved rolls, settings and the How to play text. `common.js` has the shared number boxes and dice helpers. |
| `public/modes/index.js` | The 20 modes in dropdown order; modes without data show as "coming soon". |
| `public/bot.js` | Bots. Hard looks ahead over the rolls left to pick which dice to keep; Normal adds noise; Easy chases its most common number. |
| `public/local.js` | Runs a game in the browser, with bots at a human pace (or fast), saved on the device after every move. |
| `public/net.js` | Online: a WebSocket that reconnects on its own (and at once when you come back to the page), and `OnlineGame`, which looks like `LocalGame` to the page. |
| `public/auth.js`, `config.js` | Sign-in through the shared BapStack Games pages (code + PKCE), and where the game servers are. |
| `server/hub.js` | Online rooms: create, join by code, bots at a human pace, the turn clock, players who leave, saving rooms. Uses the same engine and bots as the page. |
| `server/server.js` | WebSocket server for `hub.js`; checks sign-ins; serves `public/` locally. |
| `public/main.js`, `index.html`, `style.css` | Start menu, dice tray, scorecard and panels. |
| `ios/` | The iPhone and iPad app (SwiftUI) and `BoneSpinKit`, a Swift port of the rules and bots. See [ios/README.md](ios/README.md). |
| `test/` | Rules tests (`engine`, `modes`, `step3`), online rooms (`online`) and bot games for every mode (`sim`, a few minutes). |

Keys: Space or R rolls, 1 to 5 keep or release a die.

## Rules for this repo

- Never use the Yahtzee, Yatzy, Kismet or any other Hasbro or Winning Moves name, logo or rule text in the game. Use our own mode names and our own wording.
- Plain HTML, CSS and JavaScript with no build step, like the other BapStack games.

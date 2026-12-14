# BoneSpin

BapStack's five-dice roll-and-score game for BapStack Games. See README.md for layout, running and tests.

## Read first

- Design: `docs/design.md` (every mode's rules, accounts, environments, build order). Copies: Google Doc "BoneSpin: game modes design" in the "BapStack Games" Drive folder, and a Claude doc linked at the top of design.md. Keep them in step when decisions change.
- Sister repo `tuckerbrennan/bapstackgames` (TileDrop): BoneSpin follows its look (dark purple theme, purple moon), bot pacing, accounts and hosting.

## Rules

- Plain HTML/CSS/JS, no build step. `public/` is the site; use relative paths so it works at any address.
- Never show Yahtzee, Yatzy, Kismet or any Hasbro or Winning Moves name, logo or rule text in the game. The "Also known as" names in design.md are for reference only.
- Run `npm test` before committing.
- Ask Tucker before pushing to `main` or deploying.
- Environments: Dev (https://dev.bonespin.bapstack.com) and Prod (https://bonespin.bapstack.com) only. Until BoneSpin has regular live players, every deploy goes to both at once.
- Hosting: Amplify app `bonespin` (`d24tk6ozogzyvq`, us-east-2), manual uploads, branches `dev` and `prod`. Deploy with `deploy/deploy.sh [dev|prod|both]` after committing. The domain association `bonespin.bapstack.com` created its own Route 53 records in the bapstack.com zone.
- bapstack.com has a wildcard `*.bapstack.com` pointing at the ACS website (Amplify app `acs-website-git`); BoneSpin's explicit records take precedence. Don't change the wildcard or that app.
- A new mode is a data file in `public/modes/` plus its entry in `modes/index.js`, with score tests for each box and a bot-game run.
- Online play: `server/` (rooms in `hub.js`) runs on the TileDrop Lightsail instance as `bonespin@prod` and `bonespin@dev`, behind Caddy at `tiledrop.bapstack.com/bonespin/` and `/bonespin-dev/` (Caddyfile lives in tuckerbrennan/bapstackgames). Deploy with `deploy/deploy-server.sh`. The page picks its server in `public/config.js`.
- Accounts are the shared BapStack Games pool (TileDrop's Cognito `tiledrop-players` / client `tiledrop-web`). Never show or save a player's email in rooms, saved state or logs; the server keeps only the account id.
- Games must survive a refresh, an app switch, a device reboot and a server restart: keep `exportGame`/`importGame`, the device save in `local.js` and the server's `STATE_FILE` working when the game state changes.

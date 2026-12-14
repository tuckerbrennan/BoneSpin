# BoneSpin

BoneSpin is BapStack's five-dice roll-and-score game, with 20 game modes chosen from one dropdown. Classic is the default.

Status: steps 1 to 3 are built: the rules engine, bots (Easy, Normal, Hard) and the table, for solo play or against up to 5 bots, in 16 modes: Classic, Triple Play, Yacht, Nordic, Nordic in Order, Big Six, Generala, Golden Fifty, Colors, Rainbow, Balut, Yamb, Cheerio, Hooligan, Crag and Power Up. The 4 shared-board and word modes show as "coming soon".

Live: https://bonespin.bapstack.com (Prod) and https://dev.bonespin.bapstack.com (Dev). The design, with every mode's rules and the build order, is in [docs/design.md](docs/design.md).

## Run it

The site is the `public/` folder, plain HTML, CSS and JavaScript with no build step. Serve it with any static server, for example:

```bash
npm start
```

That serves http://localhost:8790. Opening `index.html` straight from disk won't work, because browsers don't load JavaScript modules from `file://`.

## Test it

```bash
npm test
```

Runs the rules checks for every Classic box, the wild five-alike rule and the turn flow, then 300 full bot-only games with 1 to 6 players that must all end with every box filled and totals that add up. It also checks that Hard bots average well above Easy ones (Hard averages about 249 in solo play). Needs Node 20 or later.

## Deploy

Hosting is AWS Amplify app `bonespin` (`d24tk6ozogzyvq`, us-east-2), with branches `prod` (bonespin.bapstack.com) and `dev` (dev.bonespin.bapstack.com). It takes manual uploads, so pushing to GitHub doesn't deploy. After committing:

```bash
deploy/deploy.sh
```

That uploads `public/` to both branches, the rule until BoneSpin has regular live players. `deploy/deploy.sh dev` or `deploy/deploy.sh prod` does one. It needs the AWS CLI signed in to the BapStack account.

## Layout

| File | What it does |
| --- | --- |
| `public/engine.js` | Rules engine: dice, rolls, keeping, scoring, the wild five-alike rule, turns, totals, standings. No DOM, so a future game server can share it. |
| `public/modes/*.js` | Each mode as data: boxes, columns, bonuses, saved rolls, settings and the How to play text. `common.js` has the shared number boxes and dice helpers. |
| `public/modes/index.js` | The 20 modes in dropdown order; modes without data show as "coming soon". |
| `public/bot.js` | Bots. Hard looks ahead over the rolls left to pick which dice to keep; Normal adds noise; Easy chases its most common number. |
| `public/local.js` | Runs a game in the browser, with bots at a human pace (or fast). |
| `public/main.js`, `index.html`, `style.css` | Start menu, dice tray, scorecard and panels. |
| `test/` | Rules tests (`engine`, `modes`, `step3`) and bot games for every mode (`sim`, a few minutes). |

Keys: Space or R rolls, 1 to 5 keep or release a die.

## Rules for this repo

- Never use the Yahtzee, Yatzy, Kismet or any other Hasbro or Winning Moves name, logo or rule text in the game. Use our own mode names and our own wording.
- Plain HTML, CSS and JavaScript with no build step, like the other BapStack games.

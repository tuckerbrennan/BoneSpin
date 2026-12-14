# BoneSpin: game modes design

Updated December 14, 2026 · Owner: Tucker · Steps 1 to 3 live (16 modes playable)

Live copies: [Claude doc](https://claude.ai/artifact/9P9Avus4Au2LFjkNb6HetT) · [Google Doc](https://docs.google.com/document/d/1Z8Xb1nVxmIfatISYaGZV3zC0Vf1TchpSRbV_FUVGB-U/edit)

## Summary

BoneSpin is our five-dice roll-and-score game for BapStack Games, at bonespin.bapstack.com, with 20 game modes in one dropdown and Classic as the default. Every mode is a roll-and-reroll game scored on a card (or, for two family modes, on a shared board). Dice games that aren't scorecard games, such as Farkle or Liar's Dice, are left out.

- **Name.** BoneSpin (Tucker, December 14, 2026). The five-of-a-kind box in Classic is also called BoneSpin.
- **Trademarks.** The site never shows "Yahtzee", "Yatzy", "Kismet" or any Hasbro or Winning Moves product name, logo or rule text. Each mode gets our own name and our own rule wording. Folk games with no owner (Yacht, Generala, Balut, Yamb, Cheerio, Hooligan, Crag) keep their traditional names. The "Also known as" column below is for our reference only and never appears in the game.
- **Kniffel** is the same game as Classic, so it isn't a separate mode.
- **Status.** Steps 1 to 3 of the build order are done: the engine, bots and table, and 16 playable modes (all but Grab and Steal, Little Spin, Word Spin and Shared Roll), with tests. All 16 are live at bonespin.bapstack.com and dev.bonespin.bapstack.com. The other 4 modes show as "coming soon" in the dropdown. BoneSpin's code lives in its own repo, tuckerbrennan/bonespin, where this design is saved as docs/design.md. A copy is in Google Drive (BapStack Games folder).

## Game modes

The dropdown lists the modes in this order. Names in the first column are working names Tucker can change.

| # | Mode (dropdown name) | Also known as (reference only) | Dice | Rolls a turn | Boxes per player | What makes it different |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Classic (default) | Yahtzee, Kniffel | 5 | 3 | 13 | The standard American game: number boxes with a 35 bonus, fixed-score ladders, extra five-alike bonus and wild five-alike rule |
| 2 | Triple Play | Triple Yahtzee | 5 | 3 | 39 (13 x 3 columns) | Three columns worth x1, x2 and x3; pick box and column each turn |
| 3 | Yacht | Yacht (1938) | 5 | 3 | 12 | The public-domain original: no bonuses, full house scores its dice, fixed straights |
| 4 | Nordic | Yatzy | 5 | 3 | 15 | Pair and two-pair boxes, kind boxes count only the matching dice, 50 bonus |
| 5 | Nordic in Order | Forced or Sequential Yatzy | 5 | 3 | 15 | Same boxes as Nordic, but filled strictly top to bottom; bonus at 42 |
| 6 | Big Six | Maxi Yatzy | 6 | 3 | 20 | Six dice, three-pair, castle and tower boxes, unused rolls are saved for later turns |
| 7 | Generala | Generala | 5 | 3 | 10 (11 with Double) | First-roll (served) bonus; a served five-alike wins the game on the spot |
| 8 | Golden Fifty | Goldene Fünfzig | 5 | 3 | 10 | German cousin of Generala; making a big combo early banks spare rolls |
| 9 | Colors | Kismet, Tali "Colors" | 5 (colored pips) | 3 | 15 | Opposite faces share a color; flush and same-color boxes; three-step bonus |
| 10 | Rainbow | Painted Yahtzee | 5 (colored dice) | 3 | 21 (our version) | Each die has a color as well as a number; color boxes, flush, rainbow |
| 11 | Balut | Balut | 5 | 3 | 28 (7 boxes x 4) | Seven boxes, each filled four times; final result in match points |
| 12 | Yamb | Yamb, Jamb | 5 or 6 | 3 | 52 (13 rows x 4 columns) | Down, up, free and called columns; straight worth more the earlier you make it |
| 13 | Cheerio | Cheerio | 5 | 3 | 7 | Ones are wild; an honest five-alike scores double |
| 14 | Hooligan | Hooligan | 5 | 3 | 7 | Call your box after the first roll and only matching dice are kept |
| 15 | Crag | Crag | 3 | 2 | 13 | Three dice; thirteen-total and odd/even straight boxes |
| 16 | Power Up | Power Yahtzee | 5 + 1 power die | 3 (4 with Power) | 21 rows | A sixth die multiplies the turn, doubles it into two boxes, or freezes the turn |
| 17 | Grab and Steal | Yahtzee Free for All | 5 | 3 | Shared cards | Race for three shared combo cards, steal from others with a better roll |
| 18 | Little Spin (kids) | Yahtzee Jr. | 5 picture dice | 3 | 3 to 5 tokens | Pictures instead of numbers, a wild picture, shared board, no math |
| 19 | Word Spin | Word Yahtzee | 7 letter dice | 3 | 12 | Letter dice and a one-minute timer; make words |
| 20 | Shared Roll | Challenge Yahtzee | 5 shared + 5 each | 3 steps | 13 | Everyone builds from the same common rolls at the same time |

Settings that work across modes (where they make sense): same dice for everyone (duplicate), turn timer, wild five-alike rule forced or free choice, extra five-alike bonus on or off, number of bots and bot skill.

**Left out on purpose.** These carry the name but aren't roll-and-score games: Yahtzee Texas Hold 'em (poker hands with shared dice), Showdown Yahtzee (board movement), Casino Yahtzee (shared claim board), Jackpot Yahtzee (slot symbols), Last Chance / Deluxe Poker (betting on cards), Yahtzee Turbo (card shedding), Battle Yahtzee and Yahtzee Hands Down (card game). Yahtzee Extreme is also left out because no source gives its rules.

## Rules for each mode

These are our own wordings of each game. Box names are working names. Unless a mode says otherwise: a turn is up to the listed number of rolls, you may keep any dice between rolls and change your mind, you may stop early, and you must fill exactly one open box at the end of the turn, writing zero if the dice don't fit. The game ends when every box is filled, and the highest total wins.

### 1. Classic (default)

13 turns, 5 dice, 3 rolls.

| Box | Needs | Scores |
| --- | --- | --- |
| Ones to Sixes | Any dice | Sum of the dice showing that number |
| Number bonus | Ones to Sixes total 63 or more | 35 |
| Trio | 3 or more the same | Sum of all five |
| Quad | 4 or more the same | Sum of all five |
| Pair + trio | A trio and a pair of another number | 25 |
| Short ladder | 4 in a row | 30 |
| Long ladder | 5 in a row | 40 |
| BoneSpin | All five the same | 50 |
| Anything | Any dice | Sum of all five |

- **Extra BoneSpin.** Each later five-alike earns +100 if the BoneSpin box holds 50 (nothing if it holds 0).
- **Wild five-alike** (after the BoneSpin box is filled): it must go in its number box if that is open; otherwise in any open box from Trio down, where Pair + trio and both ladders score in full; otherwise zero in an open number box. A setting allows free choice instead.

### 2. Triple Play

Classic boxes in three columns, 39 turns. Each turn you pick the box and the column.

- Each column is scored like a Classic card, including its own number bonus (35 at 63) and extra BoneSpin bonuses (+100 each once that column's BoneSpin box holds 50).
- Final score = column 1 + 2 x column 2 + 3 x column 3. Best possible without extra bonuses is 2,250.
- The wild five-alike rule applies once all three BoneSpin boxes are filled (our choice; sources don't say).

### 3. Yacht

12 turns, 5 dice, 3 rolls. No bonuses of any kind and no wild rule. Best possible score 297.

| Box | Needs | Scores |
| --- | --- | --- |
| Ones to Sixes | Any dice | Sum of that number |
| Full house | A trio and a pair | Sum of all five |
| Four of a kind | 4 or more the same | Sum of those four only |
| Little straight | 1-2-3-4-5 | 30 |
| Big straight | 2-3-4-5-6 | 30 |
| Choice | Any dice | Sum of all five |
| Yacht | All five the same | 50 |

### 4. Nordic

15 turns, 5 dice, 3 rolls. Number bonus is 50 at 63. Kind boxes count only the matching dice. Best possible score 374.

| Box | Needs | Scores |
| --- | --- | --- |
| Ones to Sixes | Any dice | Sum of that number |
| One pair | 2 the same | Sum of the highest pair |
| Two pairs | Two different pairs | Sum of those four |
| Three alike | 3 the same | Sum of those three |
| Four alike | 4 the same | Sum of those four |
| Small straight | 1-2-3-4-5 exactly | 15 |
| Large straight | 2-3-4-5-6 exactly | 20 |
| Full house | A trio and a pair of another number | Sum of all five |
| Chance | Any dice | Sum of all five |
| Five alike | All five the same | 50 |

### 5. Nordic in Order

Nordic's boxes, but you must fill them strictly top to bottom: Ones on turn 1, Twos on turn 2, through Five alike on turn 15. A roll that doesn't fit scores zero. The number bonus drops to 50 at 42 (two of each number).

### 6. Big Six

20 turns, 6 dice, 3 rolls. Number bonus is 100 at 84 (four of each number).

- Boxes: Ones to Sixes, One pair, Two pairs, Three pairs (sum of all six), Three alike, Four alike, Five alike (sum of the matching dice), Small straight 1-5 (15), Large straight 2-6 (20), Full straight 1-6 (30), Full house trio + pair (sum of those five), Castle two trios (sum of all six), Tower four + pair (sum of all six), Chance (sum of all six), Big Six all six the same (100).
- **Saved rolls.** Rolls you don't use are banked and can be spent on any later turn, so a turn can run past three rolls.
- Some tables score Full straight 21; that is a setting.

### 7. Generala

10 turns (11 with Double Generala), 5 dice, 3 rolls. No number bonus and no chance box.

| Box | Needs | Scores | Served (made on the first roll) |
| --- | --- | --- | --- |
| Ones to Sixes | Any dice | Sum of that number | Same |
| Straight | 1-2-3-4-5 or 2-3-4-5-6 | 20 | 25 |
| Full house | A trio and a pair | 30 | 35 |
| Poker | 4 the same | 40 | 45 |
| Generala | All five the same | 50 | Wins the game on the spot |
| Double Generala (setting) | A second five-alike | 100 | 100 |

- You may cross out any open box instead of scoring. A crossed-out Generala also loses the instant win.
- Settings: served bonus +5 or +10, Generala 50 or 60, straights that wrap from 6 to 1.

### 8. Golden Fifty

10 turns, 5 dice, 3 rolls. Boxes: Ones to Sixes (sum of that number), Low straight 1-5 (15), High straight 2-6 (25), Full house (30), Five alike (50).

- **Spare rolls.** Make a straight, full house or five-alike before your third roll and the rolls you didn't use are banked as spare rolls for later turns.
- Sources describe this game only briefly, so the spare-roll details (how many can be banked, whether they expire) are ours to set. Proposed: no cap, kept to the end of the game.

### 9. Colors

15 turns, 5 dice, 3 rolls. Each face has a colored pip: 1 and 6 are black, 2 and 5 are red, 3 and 4 are green (opposite faces match).

| Box | Needs | Scores |
| --- | --- | --- |
| Ones to Sixes | Any dice | Sum of that number |
| Number bonus | 63 to 70 / 71 to 77 / 78 or more | 35 / 55 / 75 |
| Two pairs same color | Two pairs, all four dice one color | Sum of all five |
| Three alike | 3 or more the same | Sum of all five |
| Straight | 5 in a row | 30 |
| Flush | All five one color | 35 |
| Full house | A trio and a pair | Sum of all five + 15 |
| Full house same color | Full house, all one color | Sum of all five + 20 |
| Four alike | 4 or more the same | Sum of all five + 25 |
| Anything | Any dice | Sum of all five |
| Five alike | All five the same | Sum of all five + 50 |

### 10. Rainbow

21 turns, 5 dice, 3 rolls. This is our own completed version, because sources describe the colored-dice game only in part.

- Each face shows a number and one of five colors (red, blue, green, yellow, purple). Each die paints its faces in a different order, so every number can come up in every color.
- Number boxes Ones to Sixes and color boxes Reds, Blues, Greens, Yellows, Purples (sum of the dice of that color). Color bonus 25 if the five color boxes total 75 or more; number bonus 35 at 63.
- Other boxes: Trio and Quad (sum of all five), Pair + trio (25), Long ladder only (40, no short ladder), Five alike (50), Anything (sum), Four of a color (sum of all five), Painted house, a trio of one color and a pair of another (25), Flush, all one color (45), Rainbow, five different colors (35).
- That is 21 boxes and 21 turns. Tucker may want to trim it.

### 11. Balut

28 turns, 5 dice, 3 rolls. Seven boxes, each filled four times.

| Box (x4) | Scores |
| --- | --- |
| Fours, Fives, Sixes | Sum of that number |
| Straight | 1-2-3-4-5 scores 15, 2-3-4-5-6 scores 20 |
| Full house | Sum of all five |
| Choice | Sum of all five |
| Balut (five alike) | 20 + sum of all five |

At the end, scores turn into match points, and points decide the winner (score breaks ties).

| Earned for | Points |
| --- | --- |
| Fours total 52+ / Fives 65+ / Sixes 78+ | 2 each |
| All four straights made (no zeros) | 4 |
| All four full houses made (no zeros) | 3 |
| Choice total 100+ | 2 |
| Each Balut | 2 |
| Total score under 300 / 300-349 / 350-399 | -2 / -1 / 0 |
| Total 400-449, then +1 per 50 up to 650+ | 1 to 6 |

Other tables score a straight 50 and a Balut 30 with no points; that is a setting.

### 12. Yamb

5 dice (setting: 6, best five count), 3 rolls. 13 rows in 4 columns, 52 turns.

- **Rows:** Ones to Sixes (sum of that number) with a 30 bonus at 60; Max and Min (sum of all five); middle score = (Max - Min) x Ones; Trio (sum of the three + 10); Straight (66 on the first roll, 56 on the second, 46 on the third); Full house (sum + 30); Poker, four alike (sum of the four + 40); Yamb, five alike (sum of the five + 50).
- **Columns:** Down (fill top to bottom only), Up (bottom to top only), Free (any row), Called (after your first roll you call one row; the turn must go there, zero if you miss). Once the first three columns are full, every turn is a called turn.
- **Settings:** a Hand column (score only from the first roll), a Two pairs row (10 + sum of the pairs), bonus steps (30 at 60, 40 at 70, 50 at 80).

### 13. Cheerio

7 turns, 5 dice, 3 rolls. Boxes: Ones to Sixes and Cheerio.

- **Ones are wild** in the number boxes: each 1 counts as the box's number, as long as at least one die really shows that number. Example: 5-5-1-3-1 in Fives scores 20.
- **Honest five-alike** (no wild ones) scores double: five 6s score 60. Five 1s always score 10.
- **Cheerio** box: a run of five. An honest 1-5 or 2-6 scores 50; a run that needs a wild 1 to fill a gap scores 25.

### 14. Hooligan

7 turns, 5 dice, 3 rolls. Boxes: Ones to Sixes and Hooligan.

- After your first roll you must call a box. If you won't, you roll all five again.
- Dice that match your called number are set aside and can't be rerolled; you reroll the rest. Each roll, new matches are set aside too.
- After the third roll the number box scores its number times the dice set aside. If all five match before your last roll, they score, and you roll all five again to keep adding.
- Hooligan is a straight (1-5 or 2-6) and scores 20.

### 15. Crag

13 turns, 3 dice, 2 rolls (one reroll).

| Box | Needs | Scores |
| --- | --- | --- |
| Crag | A pair and a total of 13 (6-6-1, 5-5-3, 4-4-5) | 50 |
| Thirteen | Total of 13 | 26 |
| Three alike | All three the same | 25 |
| Low straight | 1-2-3 | 20 |
| High straight | 4-5-6 | 20 |
| Odd straight | 1-3-5 | 20 |
| Even straight | 2-4-6 | 20 |
| Ones to Sixes | Any dice | Sum of that number |

### 16. Power Up

5 dice plus a power die, 3 rolls, 21 rows. The power die rolls with the others and can be kept like any die.

- **Power die faces:** 1, 2 and 3 multiply the box you score; Double makes you score the roll in two boxes, each x2; Freeze ends your turn at once and counts as x1; Power counts as x3 and, if you keep it, gives you a fourth roll.
- **Rows:** Ones to Sixes and a second Choice-of-number row; Two pairs; Trio x2; Quad x2; Pair + trio (25); Short ladder x2 (30); Long ladder x2 (40); Anything; BoneSpin x3, filled in order for 50, 100 and 150.
- **Number bonus:** 50 at 150, 100 at 200, 200 at 300 (after multipliers).
- This is a Winning Moves product; mechanics are fine to use, but we write our own wording and art. Tucker may want to skip it.

### 17. Grab and Steal

2 to 6 players, 5 dice each, 3 rolls, no scorecard. A shared deck of combo cards (number cards, Trio, Quad, Pair + trio, both ladders, Anything, Five alike), three face up in the middle, and a chip pool.

- After any roll you may take one middle card your dice match, or steal a card sitting on another player's home spot by beating it: more of that number, the same combo with a higher total, or a five-alike of a higher number.
- A taken card sits on your home spot, where others can steal it, until the start of your next turn, when it is banked and safe. A middle card also pays the chips under it.
- If you don't take a middle card (you stole, busted or rolled a five-alike), one chip goes under each middle card.
- The game ends when the deck can't refill the middle or the chips run out. Score = card values + chips. Card values are ours to set, since sources don't give them (proposed: number cards their face value, combos 5 to 8, five-alike 10).

### 18. Little Spin (kids)

2 to 4 players, 5 picture dice, 3 rolls, one shared board. Each die shows six of our own BapStack pictures; one picture (our purple moon) is wild.

- The board has a row per picture and columns 1 to 5, plus a zero column.
- Each turn you pick a picture you haven't used yet and place a token in its row, in the column for how many dice show it (wilds count). If that space is taken, use the nearest open space to the left.
- Turns per player: 5 with 2 players, 4 with 3, 3 with 4. Score = sum of your tokens' columns. Ties go to whoever rolled more wilds.

### 19. Word Spin

7 letter dice with our own letter values (one blank face), 3 rolls, a one-minute timer per turn, 12 boxes.

- Upper boxes: a 2, 3, 4, 5 and 6 letter word (sum of letter values); bonus 35 if they total 45 or more.
- Lower boxes: One word, Two words, Three words (in the same turn), All consonants, All vowels (Y counts as a vowel), Seven-letter word, Anything.
- Needs a word list we can license freely (not a Scrabble dictionary). Big job; a later phase.

### 20. Shared Roll

Everyone plays at once, 13 rounds, Classic boxes. Five shared dice are rolled for the whole table.

- Each player copies any shared dice into their own five slots. The shared dice are rolled again, and players fill more slots. After the third roll every slot must be filled.
- Then every player fills one Classic box. Sources describe this game only briefly, so this is our reading.

## Rules engine

One engine plays every scorecard mode from a data file per mode, so adding a mode is mostly writing its data. Plain JavaScript modules, shared by the browser and a future server, like TileDrop's engine.

Each mode file describes:

- **Dice:** how many, which faces (numbers, colors, pictures, letters), extra dice such as the power die.
- **Turn:** rolls per turn, saved or spare rolls, call-first rules (Hooligan, Yamb's Called column), set-aside rules, first-roll bonuses.
- **Card:** columns (count, multiplier, fill order: free, down, up, called, first-roll only) and boxes (id, name, help line, score function, how many times it can be filled).
- **Bonuses:** number-box thresholds (single or stepped), extra five-alike bonus, wild five-alike rule, end-of-game points (Balut).
- **End and winner:** all boxes full, instant win (served Generala), winner by score or by match points.

Grab and Steal, Little Spin and Shared Roll don't fit a personal card, so each gets its own small state module on the same dice and turn code. Word Spin also needs a word list.

Every mode gets tests: score checks for each box, and a few hundred full bot-only games that must end with valid totals.

## Table, settings and bots

- **Start menu:** your name, Game mode dropdown (Classic first and preselected), a one-line description of the chosen mode, Opponents (0 to 5 bots, 0 = solo practice), Bot skill (Easy, Normal, Hard), Bot speed (Like a person or Fast), then mode settings that apply (wild rule, extra bonus, served bonus, dice count and so on). Choices are remembered on the device, as TileDrop does.
- **Table:** a dice tray with Roll (showing rolls left) and tap-to-keep dice that lift and glow; a scorecard with one column per player (one per column and player in Triple Play and Yamb). After you roll, your open boxes show what they would score; tap one to fill it. A How to play panel shows the chosen mode's rules in our wording.
- **Look:** ivory dice with dark pips on the site's dark purple theme; colored pips for Colors and Rainbow, pictures for Little Spin. A short shake when rolling, turned off for reduced motion. Works at 390 px and 1280 px wide.
- **Bots:** Hard bots choose which dice to keep by working out the expected value of each choice over the remaining rolls (about 250 dice states, fast enough in the browser for 5 or 6 dice); Normal adds some noise; Easy chases the most common number. Modes with calls, spare rolls or shared boards get their own simple rules of thumb.
- **Human-like pacing,** from TileDrop: a bot looks at the dice for 1 to 3 seconds, taps the dice it keeps one at a time, rolls, and takes longer to pick a box when the choice is close. Fast mode is for testing.
- **Online:** rooms and accounts reuse TileDrop's sign-in and Lightsail server (Tucker made this the immediate priority, December 14, 2026). Private rooms by code or link, 2 to 6 seats, bots in any seat, turn timer (off, 30, 60, 90 or 120 seconds; when it runs out the dice showing are scored for you), and a player who leaves has their turns played for them. Chat comes later.
- **Games survive interruptions** (Tucker, December 14, 2026): a refresh, switching apps, a reboot of the device, or a server restart drops you back into the same game. Solo games are saved on the device after every move; online seats are kept by the device's session and by your account, and the server saves rooms to disk.
- **Large screens** (Tucker, December 14, 2026): on tablets such as an iPad and on desktops the scorecard fills all the height above the dice tray (the whole right column side by side), with rows and text growing to fit.

## Accounts, scores and ratings

BoneSpin uses the same player accounts as TileDrop, keeps every finished game, and rates players with Elo so leaderboards and matchmaking can go by skill. Solo play and bot games need no account.

### Sign-in

- One account works in both games: the existing Cognito user pool tiledrop-players (us-east-2\_2UIeWljMB) and its public app client tiledrop-web. It is separate from any BapStack login.
- BoneSpin's address has to be added to the app client's callback and sign-out URLs before sign-in works there. Changing the app client replaces its whole config, so the change starts from the current settings.
- The sign-in pages and emails say TileDrop today. Since both games share them, they will say BapStack Games instead (Tucker decided, December 14, 2026). That changes the live TileDrop sign-in too, so it ships with BoneSpin's sign-in step.
- The game server checks the sign-in token the same way TileDrop's does. Players choose a display name; email stays private.

### Game history (historic scoreboard)

- Every finished signed-in game is saved: date, mode and its settings, each player (people and bots), final score, box-by-box card, place, and rating change.
- A History page lists your games newest first, filterable by mode, with your best score, average score and games played per mode. Opening a game shows every player's full scorecard.
- Solo games are saved too, so personal bests count, but they don't change ratings.

### Elo ratings

- Everyone starts at 1200. Only finished online games against other signed-in people change ratings; bot games and solo games don't.
- A game with several players counts as a head-to-head result against each other player: beating them is a win, a tied score is a draw. The rating change from each pairing is scaled by 1 / (players - 1), so a 6-player game moves a rating about as much as a 2-player one.
- K-factor 32 for your first 20 rated games (shown as provisional), then 16.
- A player who leaves or times out of a game takes a loss against everyone still playing.
- One rating per mode family (Tucker decided, December 14, 2026), because skill doesn't carry across very different games. Families: Classic and Triple Play; Nordic, Nordic in Order and Big Six; Yacht, Generala, Golden Fifty and Crag; Colors and Rainbow; Balut; Yamb; Cheerio and Hooligan; Power Up; Grab and Steal; Shared Roll. Little Spin and Word Spin are unrated. Your profile also shows an overall figure, the average across the families you've played.

### Leaderboards

- Ratings board per mode family: top players by rating, at least 10 rated games to appear, with your own place shown even when you're not near the top.
- High scores board per mode: best single-game scores, all time and this week.
- Later, matching TileDrop's plan: filters by country and by division (rating bands).

### Skill-based matching

- Quick Play: pick a mode and player count, and you join a queue. The server matches players within 100 rating points, widening by 50 every 10 seconds up to 400.
- After 60 seconds with no match, it offers to start with bots in the empty seats (bot games are unrated).
- Private rooms by code or link still work for playing with friends, at any skill gap, and they are rated if everyone is signed in (setting).

### Where the data lives

- Short term: alongside TileDrop's game server on the Lightsail instance, which already runs sign-in and rooms.
- Planned: the same AWS backend TileDrop is moving to (API Gateway WebSocket, Lambda, DynamoDB, Cognito in us-east-2), with tables for games, ratings and leaderboards shared by both games and keyed by game.

## Environments

BoneSpin has two environments, Development and Production, and no Test environment (Tucker, December 14, 2026).

- **Development (Dev):** where Tucker tries changes on phone and desktop. It has its own address (dev.bonespin.bapstack.com) and its own game history, ratings and leaderboards, so test games never touch real players' numbers.
- **Production (Prod):** the public game at bonespin.bapstack.com. Deploy rule (Tucker, December 14, 2026): until BoneSpin has regular live players, every deploy goes to both Dev and Prod at once. After that, changes go to Dev first and move to Prod only when Tucker asks, after he has checked them on Dev.
- Both use the shared BapStack Games sign-in (one account pool), with each environment's address added to the sign-in callback list.
- Hosting follows the games site: AWS Amplify in us-east-2 with one Dev branch and one Prod branch, and the game server split the same way once online play is built.

## Build order and open questions

Proposed build order once Tucker says go, each step playable on Dev before the next:

1. Engine, Classic, bots and the table (the default mode end to end).
2. The close cousins that only need data: Triple Play, Yacht, Nordic, Nordic in Order, Big Six, Generala, Golden Fifty, Colors, Balut, Cheerio, Crag.
3. Modes with special turns: Yamb, Hooligan, Power Up, Rainbow.
4. Shared-board modes: Grab and Steal, Little Spin, Shared Roll.
5. Word Spin (needs a word list and letter dice).
6. Sign-in, game history and online rooms, reusing TileDrop's accounts and server; then Elo ratings, leaderboards and Quick Play matching. In progress (December 14, 2026): sign-in and online rooms are built; game history, ratings, leaderboards and Quick Play are next.

Decided (Tucker, December 14, 2026): the design is approved as written, and BoneSpin lives at bonespin.bapstack.com.

- [x] The working names stay (Classic, Triple Play, Nordic, Big Six, Power Up, Grab and Steal, Little Spin, Word Spin, Shared Roll, and the box names Trio, Quad, Pair + trio, ladders, Anything).
- [x] Power Up, Grab and Steal, Little Spin, Word Spin and Shared Roll stay, with our own wording and art.
- [x] Rainbow keeps our 21-box version.
- [x] Triple Play: a five-alike is wild only once all three BoneSpin boxes are filled.
- [ ] Step 3 readings to confirm (our choices where sources are thin): in Hooligan, rolling all five again instead of calling uses one of your three rolls. In Power Up, a Power face is kept automatically and gives the fourth roll, and Freeze and Power stay put that turn. In Yamb, (Max − Min) × Ones counts as 0 if Min is higher than Max; a turn with no legal box left (only Hand and Called boxes, no call made) writes zero in a Hand box; with six dice, Min takes your lowest five.
- [x] BoneSpin lives at its own address, bonespin.bapstack.com (Prod), with Dev at dev.bonespin.bapstack.com. Code stays in the BoneSpin repo.

## Sources

- [Yahtzee (Wikipedia)](https://en.wikipedia.org/wiki/Yahtzee): wild five-alike and extra bonus rules
- [Games related to Yahtzee (Wikipedia)](https://en.wikipedia.org/wiki/Games_related_to_Yahtzee): Triple, Challenge, Word, Jackpot, Casino, Showdown, Texas Hold 'em, Turbo, Power, Free for All, Jr., Extreme
- [Triple Yahtzee (Yahtzee Manifesto)](https://www.yahtzeemanifesto.com/triple-yahtzee.php)
- [Yacht (Wikipedia)](<https://en.wikipedia.org/wiki/Yacht_(dice_game)>)
- [Yatzy (Wikipedia)](https://en.wikipedia.org/wiki/Yatzy): Yatzy, Maxi Yatzy, Forced Yatzy
- [Yatzy variants (rarepike)](https://rarepike.com/yatzy/variants/)
- [Generala (Wikipedia)](https://en.wikipedia.org/wiki/Generala): Generala and Goldene Fünfzig
- [Kismet (Wikipedia)](<https://en.wikipedia.org/wiki/Kismet_(dice_game)>) and [Tali glossary (GNOME)](https://help.gnome.org/users/tali/stable/glossary.html.en)
- [Painted Yahtzee rules](https://www.yahtzee-rules.com/painted-yahtzee-rules.html)
- [Balut rulebook (RulesPal)](https://rulespal.com/balut/rulebook) and [Balut (Wikipedia)](<https://en.wikipedia.org/wiki/Balut_(game)>)
- [Yamb (dice.now)](https://dice.now/yamb) and [Yamb (EverybodyWiki)](<https://en.everybodywiki.com/Yamb_(game)>)
- [Cheerio (RinkWorks)](http://www.rinkworks.com/pips/rules/cheerio.shtml)
- [Hooligan (dice-play)](http://www.dice-play.com/Games/Hooligan.htm)
- [Crag (Wikipedia)](<https://en.wikipedia.org/wiki/Crag_(dice_game)>)
- [Power Yahtzee rules (Winning Moves)](https://winning-moves.com/images/PowerYahtzeeRules.pdf)
- [Free for All rules (UltraBoardGames)](https://ultraboardgames.com/yahtzee/yahtzee-free-for-all-game-rules.php)
- [Yahtzee Jr. rulebook (RulesPal)](https://rulespal.com/yahtzee-jr/rulebook)
- [Rules overview (yahtzee.now)](https://yahtzee.now/rules)

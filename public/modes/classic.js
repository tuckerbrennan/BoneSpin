// Classic: the default mode. 13 turns, 5 dice, 3 rolls.
// Rules are our own wording (docs/design.md, mode 1).
import { sum, maxOfAKind, longestRun, isFiveAlike, isPairPlusTrio } from "../engine.js";
import { numberBoxes } from "./common.js";

// What each box earns on average in good play (bots measure a score against this).
const EXPECT = { ones: 2.1, twos: 5.3, threes: 8.6, fours: 12.2, fives: 15.7, sixes: 19.2 };

export const classicBoxes = () => [
  ...numberBoxes().map((b) => ({ ...b, expect: EXPECT[b.id] })),
  { id: "trio", name: "Trio", section: "lower", expect: 21.7, help: "3 or more the same. Scores all five dice.",
    score: (d) => (maxOfAKind(d) >= 3 ? sum(d) : 0) },
  { id: "quad", name: "Quad", section: "lower", expect: 13.1, help: "4 or more the same. Scores all five dice.",
    score: (d) => (maxOfAKind(d) >= 4 ? sum(d) : 0) },
  { id: "pairtrio", name: "Pair + trio", section: "lower", expect: 22.6, help: "A trio and a pair of another number. Scores 25.",
    score: (d, ctx) => (ctx.wild || isPairPlusTrio(d) ? 25 : 0) },
  { id: "short", name: "Short ladder", section: "lower", expect: 29.5, help: "4 numbers in a row. Scores 30.",
    score: (d, ctx) => (ctx.wild || longestRun(d) >= 4 ? 30 : 0) },
  { id: "long", name: "Long ladder", section: "lower", expect: 32.7, help: "5 numbers in a row. Scores 40.",
    score: (d, ctx) => (ctx.wild || longestRun(d) >= 5 ? 40 : 0) },
  { id: "bonespin", name: "BoneSpin", section: "lower", expect: 16.9, help: "All five the same. Scores 50.",
    score: (d) => (isFiveAlike(d) ? 50 : 0) },
  { id: "anything", name: "Anything", section: "lower", expect: 22.0, help: "Any dice. Scores all five.",
    score: (d) => sum(d) },
];

export const fiveAlikeSettings = [
  { id: "wildRule", label: "Wild five-alike", default: "forced",
    options: [["forced", "Number box first"], ["free", "Free choice"]],
    help: "After the BoneSpin box is filled, where another five-alike may go." },
  { id: "extraBonus", label: "Extra BoneSpin bonus", default: "on",
    options: [["on", "On (+100)"], ["off", "Off"]],
    help: "Each later five-alike earns +100 while the BoneSpin box holds 50." },
];

export const classic = {
  id: "classic",
  name: "Classic",
  blurb: "Five dice, three rolls, thirteen boxes. Fill every box for the highest total.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: classicBoxes(),
  upperBonus: { threshold: 63, bonus: 35 },
  fiveAlike: { box: "bonespin", score: 50, extra: 100, wild: true },
  settings: fiveAlikeSettings,
  rules: [
    "You have 13 turns. On each turn roll the five dice up to three times. Between rolls, tap dice to keep them; you can change your mind before the next roll, and you can stop early.",
    "End every turn by filling one open box with the dice you have. If they don't fit the box you pick, it scores zero. Every box is filled once, and the highest total wins.",
    "Ones to Sixes add up the dice showing that number. If those six boxes total 63 or more (three of each is exactly 63), you earn a 35 bonus.",
    "Trio and Quad need 3 or 4 of the same number and score all five dice. Pair + trio scores 25, Short ladder (4 in a row) 30, Long ladder (5 in a row) 40, BoneSpin (all five the same) 50. Anything takes any dice and scores their total.",
    "Extra BoneSpin: once your BoneSpin box holds 50, every later five-alike earns +100 on top of the box you score it in. If your BoneSpin box holds 0, there's no extra bonus.",
    "Wild five-alike: when your BoneSpin box is already filled, another five-alike must go in its number box if that is open. If not, put it in any open box from Trio down, where Pair + trio and both ladders count as made. If those are all full too, write zero in an open number box. The Free choice setting lets you put it anywhere.",
  ],
};

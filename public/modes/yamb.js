// Yamb: 13 rows in Down, Up, Free and Called columns (docs/design.md, mode 12).
import { sum, isPairPlusTrio, isExactly } from "../engine.js";
import { numberBoxes, topKind, kinds } from "./common.js";

const straightScore = (ctx) => (ctx.rollNumber <= 1 ? 66 : ctx.rollNumber === 2 ? 56 : 46);

// How much the middle score, (Max - Min) x Ones, is likely to be worth per point.
const onesWeight = (get) => (get("ones") ?? 2.5);
const spread = (get) => Math.max(0, (get("max") ?? 24) - (get("min") ?? 10));

const yambBoxes = () => [
  ...numberBoxes().map((b) => (b.face === 1
    ? { ...b, help: "Add up the ones. They also multiply the middle score.", botExtra: (score, get) => (score - 2.5) * spread(get) }
    : b)),
  { id: "max", name: "Max", section: "middle", help: "Any dice: all five. Aim high.", expect: 0,
    score: (d) => sum(d), botExtra: (score, get) => (score - 23) * onesWeight(get) },
  { id: "min", name: "Min", section: "middle", help: "Any dice: all five. Aim low.", expect: 0, best: "low",
    score: (d) => sum(d), botExtra: (score, get) => (11 - score) * onesWeight(get) },
  { id: "twopairs", name: "Two pairs", section: "lower", help: "Two different pairs. Scores those four dice + 10.",
    enabled: (s) => s.twoPairs === "on",
    score: (d) => { const k = kinds(d, 2); return k.length >= 2 ? (k[0] + k[1]) * 2 + 10 : 0; } },
  { id: "trio", name: "Trio", section: "lower", help: "3 the same. Scores those three dice + 10.",
    score: (d) => { const v = topKind(d, 3); return v ? v * 3 + 10 : 0; } },
  { id: "straight", name: "Straight", section: "lower", help: "1-5 or 2-6. Scores 66 on the first roll, 56 on the second, 46 on the third.",
    score: (d, ctx) => (isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6]) ? straightScore(ctx) : 0) },
  { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair of another number. Scores all five + 30.",
    score: (d) => (isPairPlusTrio(d) ? sum(d) + 30 : 0) },
  { id: "poker", name: "Poker", section: "lower", help: "4 the same. Scores those four dice + 40.",
    score: (d) => { const v = topKind(d, 4); return v ? v * 4 + 40 : 0; } },
  { id: "yamb", name: "Yamb", section: "lower", help: "All five the same. Scores all five + 50.",
    score: (d) => (d.every((x) => x === d[0]) ? sum(d) + 50 : 0) },
];

const COLUMNS = [
  { mult: 1, order: "down", label: "↓", name: "Down" },
  { mult: 1, order: "up", label: "↑", name: "Up" },
  { mult: 1, label: "Free", name: "Free" },
];
const CALLED = { mult: 1, order: "called", label: "Call", name: "Called" };
const HAND = { mult: 1, order: "hand", label: "Hand", name: "Hand" };

export const yamb = {
  id: "yamb",
  name: "Yamb",
  blurb: "Thirteen rows in four columns: down, up, free and called. A straight is worth more the sooner you make it.",
  dice: 5,
  faces: 6,
  rolls: 3,
  rollDependent: true,       // the straight's score depends on which roll made it
  boxes: yambBoxes(),
  columns: [...COLUMNS, CALLED],
  upperBonus: { threshold: 60, bonus: 30 },
  middle: (get) => {
    const max = get("max"), min = get("min"), ones = get("ones");
    return max === null || min === null || ones === null ? 0 : Math.max(0, max - min) * ones;
  },
  settings: [
    { id: "dice", label: "Dice", default: "5", options: [["5", "5 dice"], ["6", "6 dice (best five count)"]] },
    { id: "hand", label: "Hand column", default: "off", options: [["off", "Off"], ["on", "On (first roll only)"]],
      help: "A fifth column that only takes dice from your first roll." },
    { id: "twoPairs", label: "Two pairs row", default: "off", options: [["off", "Off"], ["on", "On"]] },
    { id: "bonusSteps", label: "Number bonus", default: "single", options: [["single", "30 at 60"], ["steps", "30 at 60, 40 at 70, 50 at 80"]] },
  ],
  // Settings that change the card or the dice give a new shape of the mode.
  variant(s) {
    const six = s.dice === "6";
    return {
      ...this,
      dice: six ? 6 : 5,
      bestFive: six,
      columns: [...COLUMNS, ...(s.hand === "on" ? [HAND] : []), CALLED],
      upperBonus: s.bonusSteps === "steps" ? { steps: [[60, 30], [70, 40], [80, 50]] } : { threshold: 60, bonus: 30 },
      variant: undefined,
    };
  },
  rules: [
    "Your card has 13 rows in four columns, and you fill one box a turn, so the game is 52 turns. Roll up to three times a turn, keeping any dice you like between rolls.",
    "The ↓ column fills from the top down and the ↑ column from the bottom up. Free takes any row. Called: right after your first roll you may call one of its rows; the turn then has to go there, zero if you miss. Once ↓, ↑ and Free are full, every turn is called.",
    "Ones to Sixes add up that number, with a 30 bonus at 60 in each column. Max and Min both score all five dice; they aren't added themselves, but the column earns (Max − Min) × Ones.",
    "Trio scores the three dice + 10. Straight (1-5 or 2-6) scores 66 on your first roll, 56 on your second, 46 on your third. Full house scores all five + 30, Poker (four alike) the four + 40, Yamb (five alike) all five + 50.",
    "Settings: six dice (your best five count), a Hand column that only takes first-roll dice, a Two pairs row (the pairs + 10), and a stepped number bonus (30 at 60, 40 at 70, 50 at 80).",
  ],
};

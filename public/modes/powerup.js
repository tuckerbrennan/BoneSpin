// Power Up: five dice plus a power die that multiplies, doubles or freezes
// the turn (docs/design.md, mode 16). Mechanics only; our own wording.
import { counts, sum, maxOfAKind, longestRun, isFiveAlike, isPairPlusTrio } from "../engine.js";
import { numberBoxes, kinds } from "./common.js";

const trio = (d) => (maxOfAKind(d) >= 3 ? sum(d) : 0);
const quad = (d) => (maxOfAKind(d) >= 4 ? sum(d) : 0);
const short = (d) => (longestRun(d) >= 4 ? 30 : 0);
const long = (d) => (longestRun(d) >= 5 ? 40 : 0);

export const powerUp = {
  id: "power-up",
  name: "Power Up",
  blurb: "A sixth power die multiplies your score, doubles it into two boxes, freezes the turn or adds a roll.",
  dice: 5,
  faces: 6,
  rolls: 3,
  powerDie: true,
  expectScale: 2,            // bots: a box is usually scored at about x2
  boxes: [
    ...numberBoxes(),
    { id: "anynum", name: "Any number", section: "upper", help: "The dice of one number (your best). Scores their total.",
      score: (d) => { const c = counts(d); return Math.max(...[1, 2, 3, 4, 5, 6].map((v) => v * c[v])); } },
    { id: "twopairs", name: "Two pairs", section: "lower", help: "Two different pairs. Scores those four dice.",
      score: (d) => { const k = kinds(d, 2); return k.length >= 2 ? (k[0] + k[1]) * 2 : 0; } },
    { id: "trio1", name: "Trio 1", section: "lower", help: "3 or more the same. Scores all five dice.", score: trio },
    { id: "trio2", name: "Trio 2", section: "lower", help: "3 or more the same. Scores all five dice.", score: trio },
    { id: "quad1", name: "Quad 1", section: "lower", help: "4 or more the same. Scores all five dice.", score: quad },
    { id: "quad2", name: "Quad 2", section: "lower", help: "4 or more the same. Scores all five dice.", score: quad },
    { id: "pairtrio", name: "Pair + trio", section: "lower", help: "A trio and a pair of another number. Scores 25.",
      score: (d) => (isPairPlusTrio(d) ? 25 : 0) },
    { id: "short1", name: "Short ladder 1", section: "lower", help: "4 in a row. Scores 30.", score: short },
    { id: "short2", name: "Short ladder 2", section: "lower", help: "4 in a row. Scores 30.", score: short },
    { id: "long1", name: "Long ladder 1", section: "lower", help: "5 in a row. Scores 40.", score: long },
    { id: "long2", name: "Long ladder 2", section: "lower", help: "5 in a row. Scores 40.", score: long },
    { id: "anything", name: "Anything", section: "lower", help: "Any dice. Scores all five.", score: (d) => sum(d) },
    { id: "bs1", name: "BoneSpin 1", section: "lower", help: "All five the same. Scores 50.",
      score: (d) => (isFiveAlike(d) ? 50 : 0) },
    { id: "bs2", name: "BoneSpin 2", section: "lower", after: "bs1", help: "All five the same, after BoneSpin 1. Scores 100.",
      score: (d) => (isFiveAlike(d) ? 100 : 0) },
    { id: "bs3", name: "BoneSpin 3", section: "lower", after: "bs2", help: "All five the same, after BoneSpin 2. Scores 150.",
      score: (d) => (isFiveAlike(d) ? 150 : 0) },
  ],
  upperBonus: { steps: [[150, 50], [200, 100], [300, 200]] },
  rules: [
    "Five number dice and one power die, which rolls with the others and can be kept like any die. Roll up to three times a turn, then fill one open box. The card has 21 boxes.",
    "Power die: ×1, ×2 and ×3 multiply the box you score. Double: score the same dice in two boxes, each ×2. Freeze: your turn ends at once (×1). Power: ×3, and it gives you a fourth roll (the power die stays kept).",
    "Ones to Sixes add up that number; Any number scores the dice of whichever number you like best. Their bonus, counted after the power die: 50 at 150, 100 at 200, 200 at 300.",
    "Two pairs scores the four paired dice. There are two each of Trio, Quad (all five dice), Short ladder (30) and Long ladder (40). Pair + trio scores 25 and Anything all five dice.",
    "BoneSpin 1, 2 and 3 (all five the same) score 50, 100 and 150, filled in that order.",
  ],
};

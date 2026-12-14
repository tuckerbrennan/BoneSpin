// Nordic (15 boxes, kind boxes count only the matching dice) and
// Nordic in Order (same boxes, filled strictly top to bottom).
import { sum, isFiveAlike, isPairPlusTrio, isExactly } from "../engine.js";
import { numberBoxes, topKind, kinds } from "./common.js";

const nordicBoxes = () => [
  ...numberBoxes(),
  { id: "pair", name: "One pair", section: "lower", help: "2 the same. Scores the highest pair.",
    score: (d) => topKind(d, 2) * 2 },
  { id: "twopairs", name: "Two pairs", section: "lower", help: "Two pairs of different numbers. Scores those four dice.",
    score: (d) => { const k = kinds(d, 2); return k.length >= 2 ? (k[0] + k[1]) * 2 : 0; } },
  { id: "three", name: "Three alike", section: "lower", help: "3 the same. Scores those three dice.",
    score: (d) => topKind(d, 3) * 3 },
  { id: "four", name: "Four alike", section: "lower", help: "4 the same. Scores those four dice.",
    score: (d) => topKind(d, 4) * 4 },
  { id: "small", name: "Small straight", section: "lower", help: "1-2-3-4-5. Scores 15.",
    score: (d) => (isExactly(d, [1, 2, 3, 4, 5]) ? 15 : 0) },
  { id: "large", name: "Large straight", section: "lower", help: "2-3-4-5-6. Scores 20.",
    score: (d) => (isExactly(d, [2, 3, 4, 5, 6]) ? 20 : 0) },
  { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair of another number. Scores all five dice.",
    score: (d) => (isPairPlusTrio(d) ? sum(d) : 0) },
  { id: "chance", name: "Chance", section: "lower", help: "Any dice. Scores all five.", score: (d) => sum(d) },
  { id: "fivealike", name: "Five alike", section: "lower", help: "All five the same. Scores 50.",
    score: (d) => (isFiveAlike(d) ? 50 : 0) },
];

const kindRules = [
  "One pair scores the highest pair; Two pairs needs two different pairs and scores those four dice. Three alike and Four alike score only the matching dice. Small straight is exactly 1-2-3-4-5 (15), Large straight exactly 2-3-4-5-6 (20). Full house (a trio and a pair of another number) and Chance score all five dice. Five alike scores 50.",
];

export const nordic = {
  id: "nordic",
  name: "Nordic",
  blurb: "Fifteen boxes with pairs and two pairs. Kind boxes count only the matching dice.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: nordicBoxes(),
  upperBonus: { threshold: 63, bonus: 50 },
  rules: [
    "You have 15 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Ones to Sixes add up the dice showing that number. If they total 63 or more, you earn a 50 bonus.",
    ...kindRules,
    "The best possible score is 374.",
  ],
};

export const nordicOrder = {
  id: "nordic-order",
  name: "Nordic in Order",
  blurb: "Nordic's boxes, filled strictly top to bottom: Ones on turn 1, Twos on turn 2, and so on.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: nordicBoxes(),
  columns: [{ mult: 1, order: "down" }],
  upperBonus: { threshold: 42, bonus: 50 },
  rules: [
    "Nordic's 15 boxes, but there's no choosing: you fill them strictly from the top. Turn 1 goes in Ones, turn 2 in Twos, through Five alike on turn 15. Dice that don't fit score zero.",
    "If Ones to Sixes total 42 or more (two of each is exactly 42), you earn a 50 bonus.",
    ...kindRules,
  ],
};

// Yacht: the 1938 original. 12 turns, no bonuses, no wild rule.
import { sum, isFiveAlike, isPairPlusTrio, isExactly } from "../engine.js";
import { numberBoxes, topKind } from "./common.js";

export const yacht = {
  id: "yacht",
  name: "Yacht",
  blurb: "The 1938 original: twelve boxes, no bonuses. A full house scores its dice.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: [
    ...numberBoxes(),
    { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair of another number. Scores all five dice.",
      score: (d) => (isPairPlusTrio(d) ? sum(d) : 0) },
    { id: "four", name: "Four of a kind", section: "lower", help: "4 or more the same. Scores those four dice.",
      score: (d) => topKind(d, 4) * 4 },
    { id: "little", name: "Little straight", section: "lower", help: "1-2-3-4-5. Scores 30.",
      score: (d) => (isExactly(d, [1, 2, 3, 4, 5]) ? 30 : 0) },
    { id: "big", name: "Big straight", section: "lower", help: "2-3-4-5-6. Scores 30.",
      score: (d) => (isExactly(d, [2, 3, 4, 5, 6]) ? 30 : 0) },
    { id: "choice", name: "Choice", section: "lower", help: "Any dice. Scores all five.", score: (d) => sum(d) },
    { id: "yacht", name: "Yacht", section: "lower", help: "All five the same. Scores 50.", score: (d) => (isFiveAlike(d) ? 50 : 0) },
  ],
  rules: [
    "You have 12 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Ones to Sixes add up the dice showing that number. There's no bonus for them.",
    "Full house (a trio and a pair of another number) scores all five dice. Four of a kind scores just those four dice. Little straight (1-2-3-4-5) and Big straight (2-3-4-5-6) score 30 each. Choice scores any dice. Yacht (all five the same) scores 50.",
    "No bonuses and no wild dice. The best possible score is 297.",
  ],
};

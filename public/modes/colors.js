// Colors: opposite faces share a color (1 and 6 black, 2 and 5 red, 3 and 4 green).
import { counts, sum, maxOfAKind, longestRun, isFiveAlike, isPairPlusTrio } from "../engine.js";
import { numberBoxes } from "./common.js";

export const COLOR_OF = { 1: "black", 6: "black", 2: "red", 5: "red", 3: "green", 4: "green" };
const PAIRS = [[1, 6], [2, 5], [3, 4]];   // faces of one color

const oneColor = (d) => d.every((x) => COLOR_OF[x] === COLOR_OF[d[0]]);

function twoPairsSameColor(d) {
  const c = counts(d);
  return PAIRS.some(([a, b]) => c[a] >= 2 && c[b] >= 2);
}

function fullHouseSameColor(d) {
  const c = counts(d);
  return PAIRS.some(([a, b]) => (c[a] === 3 && c[b] === 2) || (c[a] === 2 && c[b] === 3));
}

export const colors = {
  id: "colors",
  name: "Colors",
  blurb: "Opposite faces share a color. Flushes, same-color combos and a three-step bonus.",
  dice: 5,
  faces: 6,
  rolls: 3,
  faceColor: (v) => COLOR_OF[v],
  boxes: [
    ...numberBoxes(),
    { id: "twopairs", name: "2 pairs, 1 color", section: "lower", help: "Two pairs, all four dice one color. Scores all five dice.",
      score: (d) => (twoPairsSameColor(d) ? sum(d) : 0) },
    { id: "three", name: "Three alike", section: "lower", help: "3 or more the same. Scores all five dice.",
      score: (d) => (maxOfAKind(d) >= 3 ? sum(d) : 0) },
    { id: "straight", name: "Straight", section: "lower", help: "5 in a row. Scores 30.",
      score: (d) => (longestRun(d) >= 5 ? 30 : 0) },
    { id: "flush", name: "Flush", section: "lower", help: "All five one color. Scores 35.",
      score: (d) => (oneColor(d) ? 35 : 0) },
    { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair. Scores all five dice + 15.",
      score: (d) => (isPairPlusTrio(d) ? sum(d) + 15 : 0) },
    { id: "fhcolor", name: "Full house, 1 color", section: "lower", help: "A full house all in one color. Scores all five dice + 20.",
      score: (d) => (fullHouseSameColor(d) ? sum(d) + 20 : 0) },
    { id: "four", name: "Four alike", section: "lower", help: "4 or more the same. Scores all five dice + 25.",
      score: (d) => (maxOfAKind(d) >= 4 ? sum(d) + 25 : 0) },
    { id: "anything", name: "Anything", section: "lower", help: "Any dice. Scores all five.", score: (d) => sum(d) },
    { id: "five", name: "Five alike", section: "lower", help: "All five the same. Scores all five dice + 50.",
      score: (d) => (isFiveAlike(d) ? sum(d) + 50 : 0) },
  ],
  upperBonus: { steps: [[63, 35], [71, 55], [78, 75]] },
  rules: [
    "Each die's pips are colored, and opposite faces match: 1 and 6 are black, 2 and 5 are red, 3 and 4 are green.",
    "You have 15 turns. Roll up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Ones to Sixes add up the dice showing that number. Their bonus has three steps: 35 at 63 to 70, 55 at 71 to 77, 75 at 78 or more.",
    "2 pairs, 1 color needs two pairs with all four dice one color (like 2-2-5-5), and scores all five dice. Three alike and Anything score all five dice. Straight (5 in a row) scores 30, Flush (all five one color) 35.",
    "Full house scores all five dice + 15, or + 20 if it's all one color (like 1-1-1-6-6). Four alike scores all five + 25, Five alike all five + 50.",
  ],
};

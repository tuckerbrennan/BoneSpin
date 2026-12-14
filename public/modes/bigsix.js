// Big Six: six dice, 20 boxes, and unused rolls are saved for later turns.
import { sum, counts } from "../engine.js";
import { numberBoxes, topKind, kinds, hasRun } from "./common.js";

// Best trio + pair of different numbers, as the five dice' total.
function fullHouse(d) {
  const c = counts(d);
  let best = 0;
  for (let t = 1; t <= 6; t++) {
    if (c[t] < 3) continue;
    for (let p = 1; p <= 6; p++) if (p !== t && c[p] >= 2) best = Math.max(best, 3 * t + 2 * p);
  }
  return best;
}

export const bigSix = {
  id: "big-six",
  name: "Big Six",
  blurb: "Six dice and twenty boxes. Rolls you don't use are saved for later turns.",
  dice: 6,
  faces: 6,
  rolls: 3,
  bank: "always",
  bankValue: 4,
  boxes: [
    ...numberBoxes(),
    { id: "pair", name: "One pair", section: "lower", help: "2 the same. Scores the highest pair.",
      score: (d) => topKind(d, 2) * 2 },
    { id: "twopairs", name: "Two pairs", section: "lower", help: "Two pairs of different numbers. Scores the best four dice.",
      score: (d) => { const k = kinds(d, 2); return k.length >= 2 ? (k[0] + k[1]) * 2 : 0; } },
    { id: "threepairs", name: "Three pairs", section: "lower", help: "Three pairs of different numbers. Scores all six dice.",
      score: (d) => (kinds(d, 2).length === 3 ? sum(d) : 0) },
    { id: "three", name: "Three alike", section: "lower", help: "3 the same. Scores those three dice.",
      score: (d) => topKind(d, 3) * 3 },
    { id: "four", name: "Four alike", section: "lower", help: "4 the same. Scores those four dice.",
      score: (d) => topKind(d, 4) * 4 },
    { id: "five", name: "Five alike", section: "lower", help: "5 the same. Scores those five dice.",
      score: (d) => topKind(d, 5) * 5 },
    { id: "small", name: "Small straight", section: "lower", help: "1-2-3-4-5 among your dice. Scores 15.",
      score: (d) => (hasRun(d, 1, 5) ? 15 : 0) },
    { id: "large", name: "Large straight", section: "lower", help: "2-3-4-5-6 among your dice. Scores 20.",
      score: (d) => (hasRun(d, 2, 6) ? 20 : 0) },
    { id: "full", name: "Full straight", section: "lower", help: "1-2-3-4-5-6. Scores 30 (or 21, a setting).",
      score: (d, ctx) => (hasRun(d, 1, 6) ? (ctx.settings.fullStraight === "21" ? 21 : 30) : 0) },
    { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair of another number. Scores those five dice.",
      score: (d) => fullHouse(d) },
    { id: "castle", name: "Castle", section: "lower", help: "Two trios. Scores all six dice.",
      score: (d) => (kinds(d, 3).length === 2 ? sum(d) : 0) },
    { id: "tower", name: "Tower", section: "lower", help: "Four the same and a pair of another number. Scores all six dice.",
      score: (d) => { const c = counts(d); return c.some((n, v) => v && n === 4) && c.some((n, v) => v && n === 2) ? sum(d) : 0; } },
    { id: "chance", name: "Chance", section: "lower", help: "Any dice. Scores all six.", score: (d) => sum(d) },
    { id: "bigsix", name: "Big Six", section: "lower", help: "All six the same. Scores 100.",
      score: (d) => (d.every((x) => x === d[0]) ? 100 : 0) },
  ],
  upperBonus: { threshold: 84, bonus: 100 },
  settings: [
    { id: "fullStraight", label: "Full straight", default: "30", options: [["30", "Scores 30"], ["21", "Scores 21"]] },
  ],
  rules: [
    "You roll six dice and have 20 turns. Up to three rolls a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Saved rolls: if you stop before using all three rolls, the rolls you didn't use are saved. You can spend them on any later turn, so a turn can run past three rolls.",
    "Ones to Sixes add up the dice showing that number. If they total 84 or more (four of each), you earn a 100 bonus.",
    "One pair, Three alike, Four alike and Five alike score only the matching dice. Two pairs scores the best two different pairs. Three pairs, Castle (two trios), Tower (four the same and a pair) and Chance score all six dice. Full house scores the trio and pair.",
    "Small straight 1-5 scores 15, Large straight 2-6 scores 20, Full straight 1-6 scores 30. Big Six (all six the same) scores 100.",
  ],
};

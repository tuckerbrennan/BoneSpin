// Balut: seven boxes, each filled four times; the result is in match points.
import { sum, isFiveAlike, isPairPlusTrio, isExactly } from "../engine.js";
import { numberBox } from "./common.js";

const plain = (ctx) => ctx.settings.scoring === "plain";

// Match points at the end of the game (only with points scoring).
function points(player, cells, settings, total) {
  if (settings.scoring === "plain") return null;
  const of = (box) => cells.filter((c) => c.box.id === box).map((c) => player.card[c.id]);
  const total4 = (box) => of(box).reduce((a, v) => a + (v ?? 0), 0);
  const allMade = (box) => of(box).every((v) => v > 0);
  let p = 0;
  if (total4("fours") >= 52) p += 2;
  if (total4("fives") >= 65) p += 2;
  if (total4("sixes") >= 78) p += 2;
  if (allMade("straight")) p += 4;
  if (allMade("fullhouse")) p += 3;
  if (total4("choice") >= 100) p += 2;
  p += 2 * of("balut").filter((v) => v > 0).length;
  if (total < 300) p -= 2;
  else if (total < 350) p -= 1;
  else if (total >= 400) p += Math.min(6, 1 + Math.floor((total - 400) / 50));
  return p;
}

export const balut = {
  id: "balut",
  name: "Balut",
  blurb: "Seven boxes, each filled four times. Match points decide the winner.",
  dice: 5,
  faces: 6,
  rolls: 3,
  columns: [{ mult: 1, label: "1" }, { mult: 1, label: "2" }, { mult: 1, label: "3" }, { mult: 1, label: "4" }],
  boxes: [
    numberBox(4),
    numberBox(5),
    numberBox(6),
    { id: "straight", name: "Straight", section: "lower", help: "1-2-3-4-5 scores 15, 2-3-4-5-6 scores 20.",
      score: (d, ctx) => (isExactly(d, [1, 2, 3, 4, 5]) ? (plain(ctx) ? 50 : 15) : isExactly(d, [2, 3, 4, 5, 6]) ? (plain(ctx) ? 50 : 20) : 0) },
    { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair of another number. Scores all five dice.",
      score: (d) => (isPairPlusTrio(d) ? sum(d) : 0) },
    { id: "choice", name: "Choice", section: "lower", help: "Any dice. Scores all five.", score: (d) => sum(d) },
    { id: "balut", name: "Balut", section: "lower", help: "All five the same. Scores 20 + all five dice.",
      score: (d, ctx) => (isFiveAlike(d) ? (plain(ctx) ? 30 : 20 + sum(d)) : 0) },
  ],
  points,
  settings: [
    { id: "scoring", label: "Scoring", default: "points",
      options: [["points", "Match points (traditional)"], ["plain", "Plain score"]],
      help: "Plain score: straights 50, Balut 30, highest total wins." },
  ],
  rules: [
    "Your card has seven boxes, and you fill each one four times, so the game is 28 turns. Roll up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Fours, Fives and Sixes add up the dice showing that number. Straight: 1-2-3-4-5 scores 15, 2-3-4-5-6 scores 20. Full house and Choice score all five dice. Balut (all five the same) scores 20 plus the dice.",
    "At the end your card earns match points, and the most points wins (score breaks ties): 2 each for Fours totaling 52+, Fives 65+, Sixes 78+; 4 if all four straights are made; 3 if all four full houses are made; 2 for Choice totaling 100+; 2 for every Balut.",
    "Your total score adds points too: under 300 is -2, 300 to 349 is -1, 350 to 399 is 0, 400 to 449 is +1, and one more for every 50 above that, up to +6 at 650.",
    "The Plain score setting drops match points: straights score 50, a Balut 30, and the highest total wins.",
  ],
};

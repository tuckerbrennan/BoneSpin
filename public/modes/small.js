// Two small games: Cheerio (ones are wild) and Crag (three dice).
import { counts, sum, isExactly } from "../engine.js";
import { numberBox, numberBoxes } from "./common.js";

// ----- Cheerio -----

// In a number box, each 1 counts as the box's number if at least one die
// really shows it. An honest five-alike (no wild ones) scores double.
function cheerioNumber(face) {
  return numberBox(face, {
    help: face === 1 ? "Add up the ones. Five ones score 10." : `Add up the ${["", "", "twos", "threes", "fours", "fives", "sixes"][face]}; ones count too if one real ${face} shows.`,
    score: (d) => {
      const c = counts(d);
      if (c[face] === 5) return face * 10;            // honest five-alike: double
      if (face === 1) return c[1];
      return c[face] ? face * (c[face] + c[1]) : 0;
    },
  });
}

function cheerioRun(d) {
  if (isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6])) return 50;
  const ones = d.filter((x) => x === 1).length;
  const rest = d.filter((x) => x !== 1);
  if (!ones || new Set(rest).size !== rest.length) return 0;
  // Wild ones fill the gaps in a 1-5 or 2-6 run.
  for (const [lo, hi] of [[1, 5], [2, 6]]) {
    if (rest.every((x) => x >= lo && x <= hi)) return 25;
  }
  return 0;
}

export const cheerio = {
  id: "cheerio",
  name: "Cheerio",
  blurb: "Seven quick turns. Ones are wild, and an honest five-alike scores double.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: [
    ...[1, 2, 3, 4, 5, 6].map(cheerioNumber),
    { id: "cheerio", name: "Cheerio", section: "lower", help: "A run of five. Honest 1-5 or 2-6 scores 50; with a wild 1, 25.",
      score: cheerioRun },
  ],
  rules: [
    "A quick game of 7 turns. Roll up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Ones are wild in the number boxes: each 1 counts as the box's number, as long as at least one die really shows that number. So 5-5-1-3-1 in Fives scores 20.",
    "An honest five-alike, with no wild ones, scores double: five 6s score 60. Five 1s score 10.",
    "Cheerio is a run of five. An honest 1-2-3-4-5 or 2-3-4-5-6 scores 50; a run that needs a wild 1 to fill a gap scores 25.",
  ],
};

// ----- Crag -----

export const crag = {
  id: "crag",
  name: "Crag",
  blurb: "Three dice and one reroll. Thirteen boxes, from straights to the Crag.",
  dice: 3,
  faces: 6,
  rolls: 2,
  boxes: [
    ...numberBoxes(),
    { id: "crag", name: "Crag", section: "lower", help: "A pair and a total of 13 (6-6-1, 5-5-3, 4-4-5). Scores 50.",
      score: (d) => (sum(d) === 13 && counts(d).some((n) => n === 2) ? 50 : 0) },
    { id: "thirteen", name: "Thirteen", section: "lower", help: "A total of 13. Scores 26.",
      score: (d) => (sum(d) === 13 ? 26 : 0) },
    { id: "three", name: "Three alike", section: "lower", help: "All three the same. Scores 25.",
      score: (d) => (d.every((x) => x === d[0]) ? 25 : 0) },
    { id: "low", name: "Low straight", section: "lower", help: "1-2-3. Scores 20.", score: (d) => (isExactly(d, [1, 2, 3]) ? 20 : 0) },
    { id: "high", name: "High straight", section: "lower", help: "4-5-6. Scores 20.", score: (d) => (isExactly(d, [4, 5, 6]) ? 20 : 0) },
    { id: "odd", name: "Odd straight", section: "lower", help: "1-3-5. Scores 20.", score: (d) => (isExactly(d, [1, 3, 5]) ? 20 : 0) },
    { id: "even", name: "Even straight", section: "lower", help: "2-4-6. Scores 20.", score: (d) => (isExactly(d, [2, 4, 6]) ? 20 : 0) },
  ],
  rules: [
    "Crag uses three dice. You have 13 turns, and each turn you roll, then may reroll any of the dice once. Then fill one open box; a box the dice don't fit scores zero.",
    "Crag is a pair with a total of 13 (6-6-1, 5-5-3 or 4-4-5) and scores 50. Thirteen is any total of 13 and scores 26. Three alike scores 25.",
    "Four straights score 20 each: Low (1-2-3), High (4-5-6), Odd (1-3-5) and Even (2-4-6).",
    "Ones to Sixes add up the dice showing that number.",
  ],
};

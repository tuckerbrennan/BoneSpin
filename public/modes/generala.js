// Generala (served bonus, instant win) and Golden Fifty (spare rolls).
import { counts, isFiveAlike, isPairPlusTrio, isExactly } from "../engine.js";
import { numberBoxes, topKind } from "./common.js";

function isStraight(d, wrap) {
  if (isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6])) return true;
  // Wrapping from 6 to 1 (like 3-4-5-6-1): any five different numbers.
  return wrap && counts(d).filter((n) => n === 1).length === 5;
}

const served = (ctx) => Number(ctx.settings.served || 5);

export const generala = {
  id: "generala",
  name: "Generala",
  blurb: "Ten boxes, a bonus for combos made on the first roll, and a served five-alike wins on the spot.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: [
    ...numberBoxes(),
    { id: "straight", name: "Straight", section: "lower", help: "1-2-3-4-5 or 2-3-4-5-6. Scores 20, more if served.",
      score: (d, ctx) => (isStraight(d, ctx.settings.wrap === "on") ? 20 + (ctx.served ? served(ctx) : 0) : 0) },
    { id: "fullhouse", name: "Full house", section: "lower", help: "A trio and a pair of another number. Scores 30, more if served.",
      score: (d, ctx) => (isPairPlusTrio(d) ? 30 + (ctx.served ? served(ctx) : 0) : 0) },
    { id: "poker", name: "Poker", section: "lower", help: "4 the same. Scores 40, more if served.",
      score: (d, ctx) => (topKind(d, 4) ? 40 + (ctx.served ? served(ctx) : 0) : 0) },
    { id: "generala", name: "Generala", section: "lower", instantWin: true, help: "All five the same. Scores 50; made on the first roll, it wins the game.",
      score: (d, ctx) => (isFiveAlike(d) ? Number(ctx.settings.generala || 50) : 0) },
    { id: "double", name: "Double Generala", section: "lower", help: "A second five-alike, once Generala has scored. Scores 100.",
      enabled: (s) => s.double === "on",
      score: (d, ctx) => (isFiveAlike(d) && ctx.filled && ctx.filled("generala") > 0 ? 100 : 0) },
  ],
  settings: [
    { id: "served", label: "Served bonus", default: "5", options: [["5", "+5"], ["10", "+10"]],
      help: "Extra points for a straight, full house or poker made on the first roll." },
    { id: "generala", label: "Generala scores", default: "50", options: [["50", "50"], ["60", "60"]] },
    { id: "double", label: "Double Generala", default: "off", options: [["off", "Off (10 boxes)"], ["on", "On (11 boxes)"]] },
    { id: "wrap", label: "Straights wrap 6 to 1", default: "off", options: [["off", "No"], ["on", "Yes (like 3-4-5-6-1)"]] },
  ],
  rules: [
    "You have 10 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. You can always write zero in any open box instead.",
    "Ones to Sixes add up the dice showing that number. There's no bonus and no chance box.",
    "Straight (1-2-3-4-5 or 2-3-4-5-6) scores 20, Full house (a trio and a pair) 30, Poker (four the same) 40, Generala (all five the same) 50.",
    "Served: a straight, full house or poker made on the turn's first roll scores 5 more. A Generala made on the first roll wins the game on the spot, as long as your Generala box is still open.",
    "Settings: a bigger served bonus, Generala worth 60, an eleventh box for a Double Generala (100, once Generala has scored), and straights that wrap from 6 to 1.",
  ],
};

export const goldenFifty = {
  id: "golden-fifty",
  name: "Golden Fifty",
  blurb: "Generala's German cousin: make a big combo early and the rolls you didn't need are saved.",
  dice: 5,
  faces: 6,
  rolls: 3,
  bank: "combo",
  bankValue: 3,
  boxes: [
    ...numberBoxes(),
    { id: "low", name: "Low straight", section: "lower", banks: true, help: "1-2-3-4-5. Scores 15.",
      score: (d) => (isExactly(d, [1, 2, 3, 4, 5]) ? 15 : 0) },
    { id: "high", name: "High straight", section: "lower", banks: true, help: "2-3-4-5-6. Scores 25.",
      score: (d) => (isExactly(d, [2, 3, 4, 5, 6]) ? 25 : 0) },
    { id: "fullhouse", name: "Full house", section: "lower", banks: true, help: "A trio and a pair of another number. Scores 30.",
      score: (d) => (isPairPlusTrio(d) ? 30 : 0) },
    { id: "fifty", name: "Five alike", section: "lower", banks: true, help: "All five the same. Scores 50.",
      score: (d) => (isFiveAlike(d) ? 50 : 0) },
  ],
  rules: [
    "You have 10 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Ones to Sixes add up the dice showing that number. Low straight (1-2-3-4-5) scores 15, High straight (2-3-4-5-6) 25, Full house 30, Five alike 50.",
    "Spare rolls: score a straight, full house or five alike before using all three rolls, and the rolls you didn't use are saved. Spend them on any later turn; there's no limit, and they last to the end of the game.",
  ],
};

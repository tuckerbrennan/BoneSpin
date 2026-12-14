// Rainbow: every face has a number and a color. Our own 21-box version
// (docs/design.md, mode 10).
import { sum, maxOfAKind, longestRun, isFiveAlike, isPairPlusTrio } from "../engine.js";
import { numberBoxes } from "./common.js";

export const RAINBOW_COLORS = ["red", "blue", "green", "yellow", "purple"];

// Die i paints face v. Each die starts its colors at a different place, so
// across the five dice every number comes up in every color.
export const rainbowColor = (v, i) => RAINBOW_COLORS[(v - 1 + i) % 5];

const colorCounts = (ctx) => {
  const c = {};
  for (const k of ctx.colors) c[k] = (c[k] || 0) + 1;
  return Object.values(c).sort((a, b) => b - a);
};

const colorBox = (color) => ({
  id: color + "s", name: color[0].toUpperCase() + color.slice(1) + "s", section: "color", color,
  help: `Add up the ${color} dice.`,
  score: (d, ctx) => d.reduce((a, v, i) => a + (ctx.colors[i] === color ? v : 0), 0),
});

// What each box earns when a whole turn chases it (bot baselines; computed
// once with bot.js expectOf and written here to save the bots ~0.8 s).
const EXPECT = {
  ones: 2.1, twos: 4.2, threes: 6.3, fours: 8.4, fives: 10.5, sixes: 12.6,
  reds: 8.5, blues: 8.5, greens: 8.5, yellows: 8.5, purples: 8.5,
  trio: 15.2, quad: 5.6, pairtrio: 9.1, long: 10.4, five: 2.3,
  fourcolor: 6.6, painted: 12.2, flush: 3, rainbow: 13.1, anything: 23.3,
};

export const rainbow = {
  id: "rainbow",
  name: "Rainbow",
  blurb: "Every die has a color as well as a number. Color boxes, flushes and a rainbow of five colors.",
  dice: 5,
  faces: 6,
  rolls: 3,
  colorStyle: "face",        // the whole die is colored, not just the pips
  ordered: true,             // which die shows a number matters (its color), so bots track each die
  faceColor: rainbowColor,
  boxes: [
    ...numberBoxes(),
    ...RAINBOW_COLORS.map(colorBox),
    { id: "trio", name: "Trio", section: "lower", help: "3 or more the same number. Scores all five dice.",
      score: (d) => (maxOfAKind(d) >= 3 ? sum(d) : 0) },
    { id: "quad", name: "Quad", section: "lower", help: "4 or more the same number. Scores all five dice.",
      score: (d) => (maxOfAKind(d) >= 4 ? sum(d) : 0) },
    { id: "pairtrio", name: "Pair + trio", section: "lower", help: "A trio and a pair of another number. Scores 25.",
      score: (d) => (isPairPlusTrio(d) ? 25 : 0) },
    { id: "long", name: "Long ladder", section: "lower", help: "5 numbers in a row. Scores 40.",
      score: (d) => (longestRun(d) >= 5 ? 40 : 0) },
    { id: "five", name: "Five alike", section: "lower", help: "All five the same number. Scores 50.",
      score: (d) => (isFiveAlike(d) ? 50 : 0) },
    { id: "fourcolor", name: "Four of a color", section: "lower", help: "4 or more dice one color. Scores all five dice.",
      score: (d, ctx) => (colorCounts(ctx)[0] >= 4 ? sum(d) : 0) },
    { id: "painted", name: "Painted house", section: "lower", help: "Three dice of one color and two of another. Scores 25.",
      score: (d, ctx) => { const c = colorCounts(ctx); return c[0] === 3 && c[1] === 2 ? 25 : 0; } },
    { id: "flush", name: "Flush", section: "lower", help: "All five dice one color. Scores 45.",
      score: (d, ctx) => (colorCounts(ctx)[0] === 5 ? 45 : 0) },
    { id: "rainbow", name: "Rainbow", section: "lower", help: "Five different colors. Scores 35.",
      score: (d, ctx) => (colorCounts(ctx).length === 5 ? 35 : 0) },
    { id: "anything", name: "Anything", section: "lower", help: "Any dice. Scores all five.", score: (d) => sum(d) },
  ],
  upperBonus: { threshold: 63, bonus: 35 },
  colorBonus: { threshold: 75, bonus: 25 },
  rules: [
    "Every face shows a number and one of five colors: red, blue, green, yellow or purple. Each die paints its faces in a different order, so any number can come up in any color.",
    "You have 21 turns. Roll the five dice up to three times a turn, keeping any dice you like between rolls, then fill one open box. A box the dice don't fit scores zero.",
    "Ones to Sixes add up the dice showing that number, with a 35 bonus at 63. Reds, Blues, Greens, Yellows and Purples add up the dice of that color, with a 25 bonus when those five boxes reach 75.",
    "Trio and Quad (3 or 4 of a number) score all five dice. Pair + trio scores 25, Long ladder (5 in a row) 40, Five alike 50. Anything scores any dice.",
    "Four of a color scores all five dice. Painted house (three dice of one color, two of another) scores 25, Flush (all one color) 45, Rainbow (five different colors) 35.",
  ],
};

for (const b of rainbow.boxes) b.expect = EXPECT[b.id];

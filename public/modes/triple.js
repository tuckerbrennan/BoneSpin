// Triple Play: Classic boxes in three columns worth x1, x2 and x3. 39 turns.
import { classicBoxes, fiveAlikeSettings } from "./classic.js";

export const triple = {
  id: "triple",
  name: "Triple Play",
  blurb: "Classic boxes in three columns worth x1, x2 and x3. Pick the box and the column every turn.",
  dice: 5,
  faces: 6,
  rolls: 3,
  boxes: classicBoxes(),
  columns: [{ mult: 1, label: "×1" }, { mult: 2, label: "×2" }, { mult: 3, label: "×3" }],
  upperBonus: { threshold: 63, bonus: 35 },
  fiveAlike: { box: "bonespin", score: 50, extra: 100, wild: true },
  settings: fiveAlikeSettings,
  rules: [
    "Classic, three times over: your card has three columns of the 13 Classic boxes, so the game is 39 turns. Each turn you pick both the box and the column.",
    "Each column is scored like a Classic card, with its own 35 bonus when its Ones to Sixes reach 63. Your final score is column 1, plus twice column 2, plus three times column 3.",
    "Extra BoneSpin: a five-alike earns +100 in a column whose BoneSpin box already holds 50 (and that +100 is multiplied with the column).",
    "Wild five-alike: once all three BoneSpin boxes are filled, another five-alike must go in an open number box for its number. If there isn't one, any open box from Trio down, where Pair + trio and both ladders count as made. Otherwise, zero in an open number box. Free choice lets you put it anywhere.",
  ],
};

// Hooligan: call your box after the first roll; matching dice are set aside.
import { counts, isExactly } from "../engine.js";
import { numberBox } from "./common.js";

// Called number box: what an earlier five-match already scored, plus the
// matching dice showing now (unless they were just scored).
const hooliganNumber = (face) => numberBox(face, {
  help: `Call it, and every ${face} you roll is set aside. Scores ${face} for each.`,
  score: (d, ctx) => (ctx.tally || 0) + (ctx.tallied ? 0 : counts(d)[face] * face),
});

export const hooligan = {
  id: "hooligan",
  name: "Hooligan",
  blurb: "Seven turns. Call your box after the first roll; matching dice are set aside as you go.",
  dice: 5,
  faces: 6,
  rolls: 3,
  call: "any",
  boxes: [
    ...[1, 2, 3, 4, 5, 6].map(hooliganNumber),
    { id: "hooligan", name: "Hooligan", section: "lower", help: "A straight, 1-5 or 2-6. Scores 20.",
      score: (d) => (isExactly(d, [1, 2, 3, 4, 5]) || isExactly(d, [2, 3, 4, 5, 6]) ? 20 : 0) },
  ],
  rules: [
    "A quick game of 7 turns, with three rolls a turn. Your boxes are Ones to Sixes and Hooligan.",
    "After a roll you must call the box you're going for before you can keep any dice. If you don't like any, roll all five again instead (that uses a roll).",
    "Call a number, and every die showing it is set aside and can't be rolled again; you roll the rest. Each roll, new matches are set aside too. The box scores the number for each die set aside.",
    "Set all five aside with a roll still to go, and they score at once. Then all five are rolled again, and new matches keep adding to the same box.",
    "Call Hooligan, and you keep dice as you like, going for a straight (1-2-3-4-5 or 2-3-4-5-6). It scores 20.",
    "If you never call, after your last roll you fill any open box with what you have.",
  ],
};

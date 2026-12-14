// Building blocks shared by the mode files.
import { counts, sum } from "../engine.js";

const NAMES = ["", "Ones", "Twos", "Threes", "Fours", "Fives", "Sixes"];

// A number box: adds up the dice showing `face`.
export function numberBox(face, extra = {}) {
  return {
    id: NAMES[face].toLowerCase(), name: NAMES[face], section: "upper", face,
    help: `Add up the ${NAMES[face].toLowerCase()}.`,
    score: (dice) => counts(dice)[face] * face,
    ...extra,
  };
}

export const numberBoxes = (extra) => [1, 2, 3, 4, 5, 6].map((f) => numberBox(f, extra));

// The highest number with at least n of a kind, or 0.
export function topKind(dice, n) {
  const c = counts(dice);
  for (let v = 6; v >= 1; v--) if (c[v] >= n) return v;
  return 0;
}

// Numbers with at least n of a kind, highest first.
export function kinds(dice, n) {
  const c = counts(dice);
  const out = [];
  for (let v = 6; v >= 1; v--) if (c[v] >= n) out.push(v);
  return out;
}

// All dice show different numbers that run 1-5, 2-6 (or 1-6 for six dice).
export function hasRun(dice, from, to) {
  const c = counts(dice);
  for (let v = from; v <= to; v++) if (!c[v]) return false;
  return true;
}

export { counts, sum };

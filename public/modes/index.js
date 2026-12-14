// Every BoneSpin mode, in dropdown order (docs/design.md). Only modes with a
// `mode` object are playable; the rest show as "coming soon".
import { classic } from "./classic.js";

export const MODES = [
  { id: "classic", name: "Classic", mode: classic },
  { id: "triple", name: "Triple Play" },
  { id: "yacht", name: "Yacht" },
  { id: "nordic", name: "Nordic" },
  { id: "nordic-order", name: "Nordic in Order" },
  { id: "big-six", name: "Big Six" },
  { id: "generala", name: "Generala" },
  { id: "golden-fifty", name: "Golden Fifty" },
  { id: "colors", name: "Colors" },
  { id: "rainbow", name: "Rainbow" },
  { id: "balut", name: "Balut" },
  { id: "yamb", name: "Yamb" },
  { id: "cheerio", name: "Cheerio" },
  { id: "hooligan", name: "Hooligan" },
  { id: "crag", name: "Crag" },
  { id: "power-up", name: "Power Up" },
  { id: "grab-steal", name: "Grab and Steal" },
  { id: "little-spin", name: "Little Spin (kids)" },
  { id: "word-spin", name: "Word Spin" },
  { id: "shared-roll", name: "Shared Roll" },
];

export function modeById(id) {
  const m = MODES.find((x) => x.id === id && x.mode);
  return m ? m.mode : classic;
}

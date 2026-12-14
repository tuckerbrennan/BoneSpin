// Every BoneSpin mode, in dropdown order (docs/design.md). Only modes with a
// `mode` object are playable; the rest show as "coming soon".
import { classic } from "./classic.js";
import { triple } from "./triple.js";
import { yacht } from "./yacht.js";
import { nordic, nordicOrder } from "./nordic.js";
import { bigSix } from "./bigsix.js";
import { generala, goldenFifty } from "./generala.js";
import { colors } from "./colors.js";
import { balut } from "./balut.js";
import { cheerio, crag } from "./small.js";
import { rainbow } from "./rainbow.js";
import { yamb } from "./yamb.js";
import { hooligan } from "./hooligan.js";
import { powerUp } from "./powerup.js";

export const MODES = [
  { id: "classic", name: "Classic", mode: classic },
  { id: "triple", name: "Triple Play", mode: triple },
  { id: "yacht", name: "Yacht", mode: yacht },
  { id: "nordic", name: "Nordic", mode: nordic },
  { id: "nordic-order", name: "Nordic in Order", mode: nordicOrder },
  { id: "big-six", name: "Big Six", mode: bigSix },
  { id: "generala", name: "Generala", mode: generala },
  { id: "golden-fifty", name: "Golden Fifty", mode: goldenFifty },
  { id: "colors", name: "Colors", mode: colors },
  { id: "rainbow", name: "Rainbow", mode: rainbow },
  { id: "balut", name: "Balut", mode: balut },
  { id: "yamb", name: "Yamb", mode: yamb },
  { id: "cheerio", name: "Cheerio", mode: cheerio },
  { id: "hooligan", name: "Hooligan", mode: hooligan },
  { id: "crag", name: "Crag", mode: crag },
  { id: "power-up", name: "Power Up", mode: powerUp },
  { id: "grab-steal", name: "Grab and Steal" },
  { id: "little-spin", name: "Little Spin (kids)" },
  { id: "word-spin", name: "Word Spin" },
  { id: "shared-roll", name: "Shared Roll" },
];

export const PLAYABLE = MODES.filter((m) => m.mode).map((m) => m.mode);

export function modeById(id) {
  const m = MODES.find((x) => x.id === id && x.mode);
  return m ? m.mode : classic;
}

import { course } from "../../kit.js";
import { ECONOMY_AND_RADIO } from "./economy-and-radio.js";
import { HELP_AT_HAND } from "./help-at-hand.js";
import { INTEL_AND_YOUR_PAGE } from "./intel-and-your-page.js";
import { RIVALS_AND_RANKS } from "./rivals-and-ranks.js";
import { WHAT_OPENS_WHEN } from "./what-opens-when.js";

/** Course 9: the wider world. Rivals and ranks, Intel, the news and the CB, what opens when, and where to find answers. 9.4 is held. */
export const WORLD = course({
  id: "world",
  title: "The wider world",
  blurb: "Everyone else out there: how to size them up, race them, hear the news, and find any answer fast.",
  lessons: [RIVALS_AND_RANKS, INTEL_AND_YOUR_PAGE, ECONOMY_AND_RADIO, WHAT_OPENS_WHEN, HELP_AT_HAND],
});

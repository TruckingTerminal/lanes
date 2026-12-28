import { course } from "../../kit.js";
import { CHANNEL_19 } from "./channel-19.js";
import { DEFENCE } from "./defence.js";
import { FENCE_AND_CHOP_SHOP } from "./fence-and-chop-shop.js";
import { HEAT } from "./heat.js";
import { THE_CREW_BOARD } from "./the-crew-board.js";
import { THE_NIGHT } from "./the-night.js";
import { WHAT_IT_IS } from "./what-it-is.js";
import { WHEN_YOURE_HIT } from "./when-youre-hit.js";

/** Course 10, the Back Lot: a future season, taught ahead of it. Say and check steps only. Lessons in the order taken. */
export const BACKLOT = course({
  id: "backlot",
  title: "The Back Lot",
  blurb: "A future season you can study ahead of time: hired crews, the fence, heat and the law, and how to keep your trucks off the menu.",
  future: true,
  lessons: [WHAT_IT_IS, THE_CREW_BOARD, THE_NIGHT, FENCE_AND_CHOP_SHOP, HEAT, WHEN_YOURE_HIT, DEFENCE, CHANNEL_19],
});

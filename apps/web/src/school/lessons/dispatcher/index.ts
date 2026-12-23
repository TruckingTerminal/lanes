import { course } from "../../kit.js";
import { BEAT_IT } from "./beat-it.js";
import { BOOK_BETWEEN_ROUNDS } from "./book-between-rounds.js";
import { EMPTY_MILES_AND_REACH } from "./empty-miles-and-reach.js";
import { FLOOR_AND_BID } from "./floor-and-bid.js";
import { HOME_RULES } from "./home-rules.js";
import { MORE_RULES } from "./more-rules.js";
import { READING_YOUR_DISPATCHER } from "./reading-your-dispatcher.js";
import { SWITCH_IT_ON } from "./switch-it-on.js";
import { WHEN_A_TRUCK_SITS } from "./when-a-truck-sits.js";

/** The third course: your dispatcher, a hired hand with standing orders. Set it up well, read it, then beat it by hand. */
export const DISPATCHER = course({
  id: "dispatcher",
  title: "Your dispatcher",
  blurb: "A hired hand with standing orders: set its rules well, read what it did, then out-bid it by hand.",
  lessons: [SWITCH_IT_ON, FLOOR_AND_BID, EMPTY_MILES_AND_REACH, BOOK_BETWEEN_ROUNDS, HOME_RULES, MORE_RULES, READING_YOUR_DISPATCHER, WHEN_A_TRUCK_SITS, BEAT_IT],
});

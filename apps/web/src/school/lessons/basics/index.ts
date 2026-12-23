import { course } from "../../kit.js";
import { FIRST_BID } from "./first-bid.js";
import { WHAT_A_LOAD_IS } from "./what-a-load-is.js";

/** The first course: your first load, for someone who has never thought about trucking. Lessons in the order taken. */
export const BASICS = course({
  id: "basics",
  title: "Your first load",
  blurb: "What a load is, who pays whom, and how a truck finds its work.",
  lessons: [WHAT_A_LOAD_IS, FIRST_BID],
});

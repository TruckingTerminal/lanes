import { course } from "../../kit.js";
import { CRASHES } from "./crashes.js";
import { HOW_YOU_RUN } from "./how-you-run.js";
import { RECORD_AND_INSPECTIONS } from "./record-and-inspections.js";
import { REPUTATION_AND_SHUTDOWNS } from "./reputation-and-shutdowns.js";
import { REVIEWS_AND_RATINGS } from "./reviews-and-ratings.js";

/** Course 8: safety and the law, taught as what keeps a company alive and its insurance cheap. Lessons in the order taken. */
export const SAFETY = course({
  id: "safety",
  title: "Safety and the law",
  blurb: "Your record, the scales, the auditor and your name: how a careful company stays on the road and pays less to do it.",
  lessons: [RECORD_AND_INSPECTIONS, REVIEWS_AND_RATINGS, CRASHES, HOW_YOU_RUN, REPUTATION_AND_SHUTDOWNS],
});

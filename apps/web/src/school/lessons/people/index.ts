import { course } from "../../kit.js";
import { AUTO_STAFF } from "./auto-staff.js";
import { DISPATCHERS_AND_MANAGERS } from "./dispatchers-and-managers.js";
import { FATIGUE_AND_HOME } from "./fatigue-and-home.js";
import { FIRST_HIRE } from "./first-hire.js";
import { PAY_AND_MORALE } from "./pay-and-morale.js";

/** Course 5: the people who drive, dispatch and run the office, and how to keep them. Lessons in the order taken. */
export const PEOPLE = course({
  id: "people",
  title: "People",
  blurb: "You can buy trucks, but people you have to keep. This course covers hiring, pay, rest and the office.",
  lessons: [FIRST_HIRE, PAY_AND_MORALE, FATIGUE_AND_HOME, DISPATCHERS_AND_MANAGERS, AUTO_STAFF],
});

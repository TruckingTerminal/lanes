import { course } from "../../kit.js";
import { BOOK_NOW } from "./book-now.js";
import { FIRST_BID } from "./first-bid.js";
import { HOME } from "./home.js";
import { LOAD_CARD } from "./load-card.js";
import { ON_THE_ROAD } from "./on-the-road.js";
import { PAYDAY } from "./payday.js";
import { THE_RELOAD } from "./the-reload.js";
import { THE_SCREEN } from "./the-screen.js";
import { WHAT_A_LOAD_IS } from "./what-a-load-is.js";

/** The first course: your first load, for someone who has never thought about trucking. Lessons in the order taken. */
export const BASICS = course({
  id: "basics",
  title: "Your first load",
  blurb: "What a load is, how to read one, and how to book it, follow it, get paid and find the next one.",
  lessons: [WHAT_A_LOAD_IS, THE_SCREEN, HOME, LOAD_CARD, FIRST_BID, BOOK_NOW, ON_THE_ROAD, PAYDAY, THE_RELOAD],
});

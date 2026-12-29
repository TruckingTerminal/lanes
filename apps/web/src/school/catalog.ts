import type { Course, Lesson } from "./kit.js";
import { BACKLOT } from "./lessons/backlot/index.js";
import { BASICS } from "./lessons/basics/index.js";
import { DISPATCHER } from "./lessons/dispatcher/index.js";
import { GROWING } from "./lessons/growing/index.js";
import { MARKET } from "./lessons/market/index.js";
import { MONEY } from "./lessons/money/index.js";
import { PEOPLE } from "./lessons/people/index.js";
import { ROAD } from "./lessons/road/index.js";
import { SAFETY } from "./lessons/safety/index.js";
import { TOKEN } from "./lessons/token/index.js";
import { WORLD } from "./lessons/world/index.js";

/**
 * The school's courses, in the order the school lists them. A new course is a folder under lessons/ with an index.ts that
 * exports `course({...})`, added here once; a new lesson is a file in its course's folder, added to that index.
 */
export const COURSES: readonly Course[] = [BASICS, TOKEN, MARKET, DISPATCHER, ROAD, PEOPLE, MONEY, GROWING, SAFETY, WORLD, BACKLOT];

/** Every lesson, by id. */
export const lessonById = (id: string, courses: readonly Course[] = COURSES): Lesson | null => {
  for (const c of courses) for (const l of c.lessons) if (l.id === id) return l;
  return null;
};

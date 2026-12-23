import type { Course, Lesson } from "./kit.js";
import { BACKLOT } from "./lessons/backlot/index.js";
import { BASICS } from "./lessons/basics/index.js";

/**
 * The school's courses, in the order the school lists them. A new course is a folder under lessons/ with an index.ts that
 * exports `course({...})`, added here once; a new lesson is a file in its course's folder, added to that index.
 */
export const COURSES: readonly Course[] = [BASICS, BACKLOT];

/** Every lesson, by id. */
export const lessonById = (id: string, courses: readonly Course[] = COURSES): Lesson | null => {
  for (const c of courses) for (const l of c.lessons) if (l.id === id) return l;
  return null;
};

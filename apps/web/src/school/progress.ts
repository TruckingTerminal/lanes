import type { World } from "@lanes/engine";
import { keepNote } from "../books.js";

/**
 * The school's progress in one world: each lesson started, the step it was left at, and whether it was finished. Kept two
 * ways, so a reload never loses it:
 * - as a page note with the world (books.ts keepNote), the way the week's three are, so a browser's own copy of the world
 *   carries it and a page that starts from the copy shows it;
 * - in this browser (localStorage `lanes.school.v1`, by the world's seed), for a page that replays the world from its first
 *   day, which has no copy's notes to start from.
 * Read takes the two together: a lesson done in either is done; the step is the one written last. This file imports only
 * the note keeper, so a lesson's words never change the notes build (replay-build.mjs notesBuild).
 */

/** One lesson's mark: the step it stands at, whether it was finished, when it was last written (real ms). */
export interface LessonMark {
  step: number;
  done: boolean;
  at: number;
}
/** Every lesson's mark in one world, by lesson id. */
export type SchoolBook = Map<string, LessonMark>;

const BOOK = new WeakMap<World, SchoolBook>();
keepNote("school", BOOK);

export const SCHOOL_KEY = "lanes.school.v1";

type Stored = Record<string, Record<string, LessonMark>>;
const storage = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};
function readStored(): Stored {
  try {
    const raw = storage()?.getItem(SCHOOL_KEY);
    const o = raw ? (JSON.parse(raw) as unknown) : null;
    return o && typeof o === "object" ? (o as Stored) : {};
  } catch {
    return {};
  }
}
const isMark = (m: unknown): m is LessonMark => !!m && typeof m === "object" && typeof (m as LessonMark).step === "number" && typeof (m as LessonMark).done === "boolean" && typeof (m as LessonMark).at === "number";
/** The world's key in this browser's record. */
const keyOf = (w: World): string => String(w.seed);

/** One lesson's mark in a world, the note and this browser's record taken together; null for a lesson not started. */
export function markOf(w: World | null, id: string): LessonMark | null {
  if (!w) return null;
  const a = BOOK.get(w)?.get(id) ?? null;
  const b0 = readStored()[keyOf(w)]?.[id];
  const b = isMark(b0) ? b0 : null;
  if (!a) return b;
  if (!b) return a;
  const later = b.at > a.at ? b : a;
  return { step: later.step, done: a.done || b.done, at: later.at };
}

/** Writes a lesson's mark both ways. A lesson once done stays done (taking it again keeps its tick). */
export function writeMark(w: World | null, id: string, step: number, done: boolean, at = Date.now()): void {
  if (!w) return;
  const had = markOf(w, id);
  const m: LessonMark = { step, done: done || !!had?.done, at };
  let book = BOOK.get(w);
  if (!book) BOOK.set(w, (book = new Map()));
  book.set(id, m);
  const s = storage();
  if (!s) return;
  try {
    const all = readStored();
    all[keyOf(w)] = { ...(all[keyOf(w)] ?? {}), [id]: m };
    s.setItem(SCHOOL_KEY, JSON.stringify(all));
  } catch {
    // A full or shut storage keeps the note alone.
  }
}

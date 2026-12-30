import type { Company, World } from "@lanes/engine";
import { shortDate } from "../format.js";

/**
 * Where this page's own notes of a world begin. The records, the trophies, the week's race and the other counts the page
 * keeps (cuts.ts, the notes) are read from the world hour by hour. A page that starts from the server's cut has only the
 * hours after that cut, so what those notes say holds from there on, and a company may be older. A world played from its
 * first hour, and every world of the other build, has no such day, and everything here is null or false.
 */

const DAY = 1440;
const FROM = new WeakMap<World, number>();

/** A world the page has just made, with the game minute its notes begin at; null for the world's own first minute. */
export const notesBegin = (w: World, t: number | null): void => void (t === null ? FROM.delete(w) : FROM.set(w, t));
export const notesFrom = (w: World): number | null => (globalThis.__LANES_SERVER__ === false ? null : (FROM.get(w) ?? null));

/** The game day the notes begin on, when a count from the start of day `since` is missing what came before that; else null. */
export function countedFrom(w: World, since: number): number | null {
  const t = notesFrom(w);
  return t !== null && since * DAY < t ? Math.floor(t / DAY) : null;
}
/** The same for a company's whole history: the day the notes begin on, when the company is older than they are. */
export const olderThanNotes = (w: World, c: Company): number | null => countedFrom(w, c.createdDay);
/** The same for a company's count over the days from `since` on: a company begun meanwhile is counted whole. */
export const partlyCounted = (w: World, c: Company, since: number): number | null => countedFrom(w, Math.max(since, c.createdDay));
/**
 * The same for every company's week in hand. A week the notes begin with is missing its first hour, and counts as partly seen;
 * one in which no company is older than the notes is whole, wherever it began.
 */
export function weekCountedFrom(w: World, week = Math.floor(w.t / DAY / 7)): number | null {
  const t = notesFrom(w);
  return t !== null && week * 7 * DAY <= t && w.companies.some((c) => c.createdDay * DAY < t) ? Math.floor(t / DAY) : null;
}
/** A game day as those lines give it: "Jan 10". */
export const sinceDate = (day: number): string => shortDate(day);

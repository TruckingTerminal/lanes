import type { Company, World } from "@lanes/engine";
import { closedMonths, EARNED, openMonth, restoreNotes, SPENT } from "../books.js";
import { flowsBetween, pace } from "../nexttruck.js";
import { countedFrom } from "./notes.js";

/**
 * Money's figures over a week or four on a page whose notes begin with the server's cut (notes.ts). The month books come with
 * the cut and are whole; the marks at each day's start, which the week's bar and the pace read (nexttruck.ts), do not. Between
 * a month's start and its first mark the page would draw a straight line, and call a part of the month's money the week's. So
 * the marks are given their first one here, and what lies before it is left out and said to be.
 */

const DAY = 1440;

/** A world just made from the server's cut: each company's mark at that day's start, as a page that was there has it. */
export function moneyBegins(w: World): void {
  const day = w.t / DAY;
  const week = day - (day % 7);
  const by = new Map<number, { day: number; inFd: number; outFd: number }[]>();
  for (const c of w.companies) {
    const open = c.human ? openMonth(w, c) : null;
    if (!open) continue;
    let inFd = 0;
    let outFd = 0;
    // As nexttruck.ts adds them, in its order, so the mark is the same to the last bit.
    for (const { flows } of [...closedMonths(w, c).reverse(), open]) {
      inFd += EARNED.reduce((x, k) => x + (flows[k] ?? 0), 0);
      outFd += SPENT.reduce((x, k) => x - (flows[k] ?? 0), 0) - (flows.principal ?? 0);
    }
    const mark = { day, inFd, outFd };
    // The week in hand counts from here, on the bar and for the week's goals. A company's first week is whole in the books.
    by.set(c.id, week < day && c.createdDay < week ? [{ ...mark, day: week }, mark] : [mark]);
  }
  restoreNotes(w, [["nexttruck", { day, by }]]);
}

/** The day this page's count of a company's money from `since` on begins, when that is later; null when nothing is missing. */
const moneyFrom = (w: World, c: Company, since: number): number | null => (c.createdDay >= since ? null : countedFrom(w, since));

/** The same for the week in hand (nexttruck.ts weekSoFar). */
export function weekMoneyFrom(w: World, c: Company): number | null {
  const day = Math.floor(w.t / DAY);
  return moneyFrom(w, c, day - (day % 7));
}

/** nexttruck.ts pace; where a part of its four weeks is missing here, over the days since `since`, and null under a week of them. */
export function paceHere(w: World, c: Company): { pace: ReturnType<typeof pace>; since: number | null } {
  const now = w.t / DAY;
  const since = moneyFrom(w, c, now - 28);
  if (since === null) return { pace: pace(w, c), since };
  const f = now - since >= 7 ? flowsBetween(w, c, since, now) : null;
  return { pace: f && { perWeekFd: ((f.inFd - f.outFd) / (now - since)) * 7, weeks: Math.round((now - since) / 7) }, since };
}

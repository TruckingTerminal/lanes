import type { Company, World } from "@lanes/engine";
import { closedMonths, EARNED, openMonth, owedBy, owedTo, restoreNotes, SPENT } from "../books.js";
import { flowsBetween, pace } from "../nexttruck.js";
import { owedEnds } from "../pro/readers.js";
import { recorderOf } from "../pro/recorder.js";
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

/**
 * How much more the company is owed each week, net of what it owes, over the same weeks as paceHere's: an invoice pays about
 * a month after its load, so the pace, which counts cash, reads a company whose first invoices are still out as one that
 * loses money. `owes`: it owed something at either end. Read from the record's day ends (pro/recorder.ts), in a straight
 * line inside a day, as the pace reads its marks; null without the days at the weeks' start on record.
 */
export function owedHere(w: World, c: Company): { perWeekFd: number; owes: boolean } | null {
  const own = recorderOf(w)?.own.get(c.id);
  if (!own) return null;
  const now = w.t / DAY;
  const from = Math.max(now - 28, c.createdDay, moneyFrom(w, c, now - 28) ?? 0);
  const ends = owedEnds(own);
  const day = Math.floor(from);
  // At the start of its first day a company is owed nothing yet.
  const [a, b] = [day <= c.createdDay ? { net: 0, owes: 0 } : ends.get(day - 1), ends.get(day)];
  if (!a || !b || now - from < 7) return null;
  const by = owedBy(w, c);
  const was = a.net + (from - day) * (b.net - a.net);
  return { perWeekFd: ((owedTo(w, c) - by - was) / (now - from)) * 7, owes: by >= 0.5 || a.owes + b.owes >= 0.5 };
}

/** How much of a pace under zero the rise in what the company is owed covers, to the cent: all of it, at least half of it ("most"), or null for less or none. */
export function owedPart(downFd: number, upFd: number): "all" | "most" | null {
  const [down, up] = [Math.round(downFd * 100), Math.round(upFd * 100)];
  return up <= 0 ? null : up >= down ? "all" : up * 2 >= down ? "most" : null;
}

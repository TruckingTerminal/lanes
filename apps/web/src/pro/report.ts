/**
 * "My regular report" (ui/pro/ReportPro.tsx): a letter of Julia's every few game days about the days just gone. Nothing of a
 * letter is ever stored: which letters there are is arithmetic on the company's first day and the clock, and what one says is
 * worked out when it is opened, from the page recorder's record (recorder.ts) and the books, so a reload or a second copy of
 * the world says the same. What the newest one adds, its bills to come and its next steps, is read from the company as it
 * stands now (moneyAhead; ui/pro/reportmoves.ts). The browser keeps one thing, the last letter the player opened.
 */
import { dayOf, type Company, type World } from "@lanes/engine";
import { sitCostOf } from "../ledger.js";
import { flowsBetween } from "../nexttruck.js";
import { worldMark } from "../onboard.js";
import { owedPart } from "../server/money.js";
import { countedFrom } from "../server/notes.js";
import type { Ahead, AheadKind } from "./ahead.js";
import { cashLine, deliveredIn, haulFigures, owedEnds, roundsLost, type DeliveredLoad, type RoundsLost } from "./readers.js";
import { recorderOf } from "./recorder.js";

/**
 * A letter comes `every` game days at `hour` o'clock and can be opened for `keep` days of record. `flows`: how many day
 * starts the books' exact day marks go back (nexttruck.ts MARKS keeps 40, today's among them). `ahead`: the days the newest
 * letter's bills cover. `sat`, `to`: the most trucks that sat, and carriers that won loads, a letter names.
 */
export const REPORT = { every: 4, hour: 6, keep: 90, flows: 40, ahead: 7, page: 10, sat: 5, to: 3, moves: 3 } as const;

/** The number of the newest letter now (the first is 1), or 0 before the first has come. */
export function newestLetter(w: World, c: Company): number {
  const { gameMinutesPerDay } = w.cfg.time;
  return Math.max(0, Math.floor((w.t - c.createdDay * gameMinutesPerDay - REPORT.hour * 60) / (REPORT.every * gameMinutesPerDay)));
}
/** The day a letter is dated: it covers the REPORT.every days before it. */
export const letterDay = (c: Company, n: number): number => c.createdDay + REPORT.every * n;

/** The days on record that a letter covers, and those that aren't. */
function daysOf(ends: ReadonlySet<number>, from: number, to: number): { have: number; missing: number[] } {
  const missing: number[] = [];
  for (let d = from; d < to; d++) if (!ends.has(d)) missing.push(d);
  return { have: to - from - missing.length, missing };
}

/** The letters that can be opened now, newest first: those whose days all lie in the last REPORT.keep and of which the record has at least one. */
export function lettersNow(w: World, c: Company): number[] {
  const own = recorderOf(w)?.own.get(c.id);
  if (!own) return [];
  const today = dayOf(w.t, w.cfg);
  const ends = new Set(cashLine(own).days.map((d) => d.day));
  const out: number[] = [];
  for (let n = newestLetter(w, c); n >= 1; n--) {
    const to = letterDay(c, n);
    if (to - REPORT.every < today - REPORT.keep) break;
    if (daysOf(ends, to - REPORT.every, to).have > 0) out.push(n);
  }
  return out;
}

/** What came in and went out, as the books count it, and what else moved the cash (null where the cash at the start isn't on record). */
export interface LetterFlows {
  inFd: number;
  outFd: number;
  elseFd: number | null;
}
/** How much more the company was owed at the end, net of what it owed (`owes`: it owed something at either end), and what that says of a fall in cash. */
export interface LetterOwed {
  upFd: number;
  owes: boolean;
}
/**
 * More went out than came in, by `fd`, and money still owed to the company covers it in part (server/money.ts owedPart, as
 * Money's goal card reads it). Only where the two are counted: a fall in cash alone can be a truck bought or FD put in the
 * Reserve, and no invoice brings those back.
 */
export interface LetterDown {
  fd: number;
  part: "all" | "most";
}
export type CostPart = "driver" | "fuel" | "tolls" | "upkeep" | "lessor" | "settlement";
export interface LetterLoads {
  n: number;
  /** What they paid, detention with it, and what they cost to haul: their difference is their profit, as Staff's section counts it. */
  paidFd: number;
  costFd: number;
  /** The biggest part of that cost, where it is clearly the biggest. */
  big: { part: CostPart; fd: number } | null;
  best: DeliveredLoad | null;
  /** Null with one load. */
  worst: DeliveredLoad | null;
}
export interface SatTruck {
  truck: number;
  days: number;
  /** Those days' idle fuel at today's price; null for a truck with no driver, or one that isn't in the fleet or can't idle now. */
  fuelFd: number | null;
}
export interface Letter {
  n: number;
  day: number;
  /** Its days: from `from` to the day before `to`. */
  from: number;
  to: number;
  /** The company's first days: it has no cash from before them. */
  first: boolean;
  missing: number[];
  cashStart: number | null;
  cashEnd: number | null;
  /** Null where the day marks don't reach back to its first day, or an end of it isn't on record. `far`: it is too old for them. */
  flows: LetterFlows | null;
  far: boolean;
  /** Its own days are all on record, and only the night before them isn't. */
  nightBefore: boolean;
  owed: LetterOwed | null;
  down: LetterDown | null;
  loads: LetterLoads;
  /** The trucks that stood without a load for a full day or more, the longest first. */
  sat: SatTruck[];
  lost: RoundsLost;
  /** Nothing in it is a loss or stood still: the one letter that may carry a light line. */
  good: boolean;
}

const PARTS: readonly CostPart[] = ["driver", "fuel", "tolls", "upkeep", "lessor", "settlement"];
/** The biggest part is named when it is this many times the next one or more. */
const CLEARLY = 1.25;

/** A day's fuel of this truck idling with its driver, at today's price (ledger.ts sitCostOf, the idle card's figure): null for one that has no driver, or stands parked, listed or in the shop. */
function idleFuelFd(w: World, c: Company, id: number): number | null {
  const t = w.trucks[id - 1];
  if (!t || t.companyId !== c.id || ["retired", "parked", "listed"].includes(t.status)) return null;
  return sitCostOf(w, { ...t, status: "idle", idleSinceT: w.t })?.fuelFd ?? null;
}

/** One letter; null for a company with no record of its own. */
export function letterOf(w: World, c: Company, n: number): Letter | null {
  const own = recorderOf(w)?.own.get(c.id);
  if (!own) return null;
  const today = dayOf(w.t, w.cfg);
  const to = letterDay(c, n);
  const from = to - REPORT.every;
  const first = n === 1;
  const cash = new Map(cashLine(own).days.map((d) => [d.day, d.cash]));
  const { missing } = daysOf(new Set(cash.keys()), from, to);
  const cashStart = first ? null : (cash.get(from - 1) ?? null);
  const cashEnd = cash.get(to - 1) ?? null;

  const far = from < today - (REPORT.flows - 1);
  const marked = !far && cashEnd !== null && (first || cashStart !== null) && countedFrom(w, from) === null;
  const f = marked ? flowsBetween(w, c, from, to) : null;
  const [inFd, outFd] = [Math.round(f?.inFd ?? 0), Math.round(f?.outFd ?? 0)];
  const flows = f ? { inFd, outFd, elseFd: cashStart === null ? null : cashEnd! - cashStart - inFd + outFd } : null;

  const ends = owedEnds(own);
  const [a, b] = [first ? { net: 0, owes: 0 } : ends.get(from - 1), ends.get(to - 1)];
  const owed = a && b ? { upFd: b.net - a.net, owes: a.owes + b.owes >= 0.5 } : null;
  const downFd = flows ? outFd - inFd : 0;
  const part = owed && downFd >= 0.5 ? owedPart(downFd, owed.upFd) : null;

  const all = haulFigures(own, to, REPORT.every, "fleet").get(0);
  const mi = (all?.loadedMi ?? 0) + (all?.emptyMi ?? 0);
  const costFd = all?.perMile ? all.perMile.all * mi : 0;
  const parts = PARTS.map((p) => ({ part: p, fd: (all?.perMile?.[p] ?? 0) * mi })).sort((x, y) => y.fd - x.fd);
  const done = deliveredIn(own, from, to);
  const loads: LetterLoads = {
    n: done.length,
    paidFd: (all?.profit ?? 0) + costFd,
    costFd,
    big: done.length && parts[0]!.fd >= 0.5 && parts[0]!.fd >= CLEARLY * parts[1]!.fd ? parts[0]! : null,
    best: done[0] ?? null,
    worst: done.length > 1 ? done.at(-1)! : null,
  };

  const sat: SatTruck[] = [...haulFigures(own, to, REPORT.every, "truck")]
    .filter(([, x]) => x.idleDays >= 1)
    .sort((x, y) => y[1].idleDays - x[1].idleDays || x[0] - y[0])
    .map(([truck, x]) => {
      const day = idleFuelFd(w, c, truck);
      return { truck, days: x.idleDays, fuelFd: day === null ? null : Math.round(day * x.idleDays) };
    });
  const lost = roundsLost(own, c.id, from, to);
  const good = missing.length === 0 && loads.worst !== null && loads.worst.profit >= 0.5 && sat.length === 0 && lost.loads === 0 && cashStart !== null && cashEnd! >= cashStart && (!flows || inFd >= outFd);
  return { n, day: to, from, to, first, missing, cashStart, cashEnd, flows, far, nightBefore: !first && cashStart === null && missing.length === 0, owed, down: part ? { fd: downFd, part } : null, loads, sat, lost, good };
}

// --- What is due (the newest letter) ---------------------------------------------------------------------------------------

/** One kind of item on one night: how many, and their sum in whole FD. */
export interface DueRow {
  kind: AheadKind;
  day: number;
  n: number;
  fd: number;
}
/**
 * What is on the books for the next REPORT.ahead nights, tonight's the first, from the walk Finance's own section draws
 * (ahead.ts moneyAhead): each kind on each of its days, by the day shown and within one in the walk's order, the sum of them
 * all, and the first night the cash would be under zero. `short`: the walk stops before those nights are over, so an empty
 * list doesn't say there is nothing.
 */
export function dueNext(w: World, a: Ahead): { rows: DueRow[]; fd: number; under: number | null; short: boolean } {
  const until = dayOf(w.t, w.cfg) + REPORT.ahead;
  const rows: DueRow[] = [];
  const sums = new Map<string, number>();
  for (const i of a.items) {
    if (i.night >= until) continue;
    const k = `${i.day}-${i.night}-${i.kind}`;
    const at = sums.get(k);
    if (at === undefined) sums.set(k, rows.push({ kind: i.kind, day: i.day, n: 1, fd: i.fd }) - 1);
    else Object.assign(rows[at]!, { n: rows[at]!.n + 1, fd: rows[at]!.fd + i.fd });
  }
  for (const r of rows) r.fd = Math.round(r.fd);
  rows.sort((x, y) => x.day - y.day);
  const nights = a.nights.filter((x) => x.night < until);
  return { rows, fd: rows.reduce((s, r) => s + r.fd, 0), under: nights.find((x) => x.fd < -0.5)?.night ?? null, short: nights.length < REPORT.ahead };
}

// --- The one thing kept ----------------------------------------------------------------------------------------------------

const KEY = "lanes.proreport.v1";
/** The newest letter opened on this page, by company, for a browser that keeps nothing. */
const opened = new Map<string, number>();
const stored = (): Record<string, unknown> => {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const scopeOf = (w: World, c: Company): string => worldMark(w, c, "pro.report");
function lastRead(w: World, c: Company): number {
  const k = scopeOf(w, c);
  const s = stored()[k];
  return Math.max(opened.get(k) ?? 0, typeof s === "number" && Number.isFinite(s) ? s : 0);
}
/** Whether the newest letter is one the player hasn't opened. The day and the hour say which it is: no record is read. */
export const letterWaits = (w: World, c: Company): boolean => newestLetter(w, c) > lastRead(w, c);
/** Notes that the player has the company's letter `n` open. */
export function letterRead(w: World, c: Company, n: number): void {
  if (n <= lastRead(w, c)) return;
  const k = scopeOf(w, c);
  opened.set(k, n);
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...stored(), [k]: n }));
  } catch {
    /* storage blocked: this page remembers */
  }
}

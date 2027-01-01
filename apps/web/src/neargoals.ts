import { dayOf, operatingTrucks, standingCard, standingMarkets, standingOn, type Company, type World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";
import { boardRows, vetWall } from "./board.js";
import { newCarrier, passedOnLoads } from "./brokerrules.js";
import { GOALS } from "./copy-goals.js";
import { STANDING } from "./copy-standing.js";
import { fdFull, hoursLabel, pct, shortDate } from "./format.js";
import { flowsBetween, pace, weekSoFar } from "./nexttruck.js";
import { loadsBetween } from "./payday.js";
import { bookedBetween } from "./people.js";
import { pickRival, rivalGapLine, spotOf } from "./ranks.js";
import { companyLog, onDelivered } from "./records.js";
import { wallReachMi } from "./sitsui.js";
import { truckNumber } from "./trucknos.js";

/**
 * This week's three: three goals a game week (days 7k to 7k + 6, Monday to Sunday; the weekly review closes each), picked
 * from what the world already counts at the week's first hour (books.ts afterHour) and kept as a page note, so a reload, a
 * replay and another device show the same three. One about money, one about work, one about standing or a race; a slot
 * with nothing that fits is left out. Nothing is paid for a goal.
 *
 * The hour hook does a few comparisons a company, and reads the counts only in an hour the company delivered, at each
 * day's first hour and at the week's turn, where the money goals and the tier are judged (they can fall back before it).
 */

export type GoalKind = "ahead" | "kept" | "bestDay" | "loads" | "streak" | "towns" | "tier" | "rival" | "yours";
export const STREAK_MARKS = [3, 5, 10, 25, 50] as const;
const HISTORY = 52;

/** One goal of a week: its slot (0 money, 1 work, 2 standing or a race), what it needs, and where it started. */
export interface Pick {
  slot: 0 | 1 | 2;
  kind: GoalKind;
  target: number;
  base: number;
  rivalId?: number;
  hub?: number;
  /** The game minute it was done, once. */
  doneT?: number;
}

/** A company's weeks: the week in hand and its three, the week's best day in pay, the last late load, and the weeks closed. */
export interface CoWeeks {
  week: number | null;
  picks: Pick[];
  best: number;
  /** Its delivered count at the last look, and whether a load was noted delivered this hour (records.ts onDelivered). */
  seen: number;
  hot: boolean;
  late: { to: number; day: number } | null;
  /** The week last closed and its three as they ended, for its count on the turn's first day and its goals done at the turn. */
  closed: { week: number; picks: Pick[] } | null;
  /** Each week closed: the goals done of how many, and its best day in pay. */
  history: { week: number; done: number; of: number; best: number }[];
}

const WEEKS = new WeakMap<World, Map<number, CoWeeks>>();
keepNote("neargoals", WEEKS);

const MIN_DAY = (w: World): number => w.cfg.time.gameMinutesPerDay;
const weekOf = (day: number): number => Math.floor(day / 7);
/** A company's weeks as the store holds them, or null before its first load delivered. */
export const coOf = (w: World, companyId: number): CoWeeks | null => WEEKS.get(w)?.get(companyId) ?? null;

function noteOf(w: World, c: Company): CoWeeks {
  let m = WEEKS.get(w);
  if (!m) WEEKS.set(w, (m = new Map()));
  let co = m.get(c.id);
  if (!co) m.set(c.id, (co = { week: null, picks: [], best: 0, seen: c.delivered, hot: false, late: null, closed: null, history: [] }));
  return co;
}

// A load the records count delivered: the hour has work to read, and a late one names its town.
onDelivered((w, c, rec, _truck, onTime) => {
  const co = noteOf(w, c);
  co.hot = true;
  if (!onTime) co.late = { to: rec.to, day: rec.day };
});

/** The kept figure of a week (in less out), as Money's week bar counts it. */
const keptOf = (w: World, c: Company, week: number): number | null => {
  const f = flowsBetween(w, c, week * 7, week * 7 + 7);
  return f ? f.inFd - f.outFd : null;
};

const dispatcherOn = (c: Company): boolean => c.orders.some((o) => o.kind === "bid");

/** The next streak mark above a run, or null past the last. */
export const nextStreakMark = (n: number): number | null => STREAK_MARKS.find((m) => m > n) ?? null;

/**
 * kept's target: three quarters of the smaller of the pace and last week's kept (the pace alone after a week that kept
 * nothing), rounded up to 50. A one-truck company's week swings with when its invoices land: over 48 weeks (six seeds) the
 * larger of the two times 1.1 was kept in a week in four, the pace itself in a little under half, this one in two of three.
 */
export const keptTarget = (paceFd: number, lastKeptFd: number | null): number => Math.ceil((0.75 * (lastKeptFd !== null && lastKeptFd > 0 ? Math.min(paceFd, lastKeptFd) : paceFd)) / 50) * 50;

/**
 * loads' target: last week's loads and one more, but no more than the company's usual week (the last four weeks' loads, or
 * as many whole weeks as it has, on average, rounded), and never under 2. Last week's and one more alone was delivered in
 * about three weeks in ten by a one-truck company: after a good week it asked for a better one.
 */
export function loadsTarget(w: World, c: Company, from: number): number {
  const last = loadsBetween(w, c.id, from - 7, from).length;
  const weeks = Math.max(1, Math.min(4, Math.floor((from - c.createdDay) / 7)));
  const usual = Math.round(loadsBetween(w, c.id, from - 7 * weeks, from).length / weeks);
  return Math.max(2, Math.min(last + 1, usual));
}

/** The three for a company's week, from the world as the week began. */
export function pickWeek(w: World, c: Company, week: number): Pick[] {
  const from = week * 7;
  const lastLoads = loadsBetween(w, c.id, from - 7, from).length;
  const L = companyLog(w, c);
  const picks: Pick[] = [];
  // Money.
  const p = pace(w, c);
  if (!p || p.perWeekFd <= 0) picks.push({ slot: 0, kind: "ahead", target: 0, base: 0 });
  else {
    // Last week's best day in pay (the store's own, from records.ts today): the best day ever was beaten in two weeks in ten.
    const lastBest = coOf(w, c.id)?.history.find((h) => h.week === week - 1)?.best ?? 0;
    const best = L && L.n >= 5 && lastBest > 0.5 ? lastBest : null;
    if (best !== null && week % 2 === 1) picks.push({ slot: 0, kind: "bestDay", target: best, base: best });
    else picks.push({ slot: 0, kind: "kept", target: keptTarget(p.perWeekFd, keptOf(w, c, week - 1)), base: Math.round(p.perWeekFd) });
  }
  // Work, rotated by the week among those that fit.
  const streak = L?.streak ?? 0;
  const mark = nextStreakMark(streak);
  const towns = L?.towns.size ?? 0;
  const work: Pick[] = [{ slot: 1, kind: "loads", target: loadsTarget(w, c, from), base: 0 }];
  if (mark !== null && mark - streak <= lastLoads + 1) work.push({ slot: 1, kind: "streak", target: mark, base: streak });
  if (lastLoads >= 3) work.push({ slot: 1, kind: "towns", target: towns + (lastLoads >= 5 ? 2 : 1), base: towns });
  picks.push(work[week % work.length]!);
  // Standing or a race: the first that fits.
  const third = tierPick(w, c) ?? rivalPick(w, c) ?? yoursPick(w, c, from);
  if (third) picks.push(third);
  return picks;
}

/**
 * The tier: of the markets the company has standing with and its home, highest tier first, the first whose next tier's
 * loads are in and whose on-time share meets its floor, so Sunday's review decides it. A market a load or more short was
 * reached by the next review in about one week in eight: the dispatcher sends a lone truck where the freight is.
 */
function tierPick(w: World, c: Company): Pick | null {
  if (!standingOn(w)) return null;
  const hubs = standingMarkets(w, c);
  if (!hubs.includes(c.homeHub)) hubs.push(c.homeHub);
  const cards = hubs.map((h) => standingCard(w, c, h)).filter((x): x is NonNullable<typeof x> => x !== null);
  cards.sort((a, b) => b.tier - a.tier);
  for (const card of cards) {
    if (!card.next) continue;
    if (card.next.loads - card.score <= 1e-9 && (card.next.onTime <= 0 || (card.onTimeShare ?? 0) >= card.next.onTime)) return { slot: 2, kind: "tier", target: card.next.tier, base: card.tier, hub: card.hub };
  }
  return null;
}

function rivalPick(w: World, c: Company): Pick | null {
  const r = pickRival(w, c, "miles");
  if (!r || !r.ahead || rivalGapLine(w, c, "miles", r.spot) === null) return null;
  return { slot: 2, kind: "rival", target: r.spot.rank, base: spotOf(w, c, "miles")?.rank ?? 0, rivalId: r.spot.row.c.id };
}

function yoursPick(w: World, c: Company, from: number): Pick | null {
  if (!dispatcherOn(c)) return null;
  const last = bookedBetween(w, c, from - 7, from).you.loads;
  return { slot: 2, kind: "yours", target: Math.min(3, Math.max(1, last + 1)), base: last };
}

/** Whether a goal is reached now. `final` is the week's turn: the money goals and the tier are judged only there. */
function reached(w: World, c: Company, co: CoWeeks, x: Pick, week: number, final: boolean): boolean {
  const from = week * 7;
  switch (x.kind) {
    case "ahead":
    case "kept": {
      if (!final) return false;
      const k = keptOf(w, c, week);
      return k !== null && (x.kind === "ahead" ? k > 0.5 : k >= x.target - 0.5);
    }
    case "tier":
      return final && x.hub !== undefined && (standingCard(w, c, x.hub)?.tier ?? 1) >= x.target;
    case "bestDay":
      return co.best > x.target + 0.5;
    case "loads":
      return loadsBetween(w, c.id, from, from + 7).length >= x.target;
    case "streak":
      return (companyLog(w, c)?.streak ?? 0) >= x.target;
    case "towns":
      return (companyLog(w, c)?.towns.size ?? 0) >= x.target;
    case "yours":
      return bookedBetween(w, c, from, from + 7).you.loads >= x.target;
    case "rival": {
      const me = spotOf(w, c, "miles");
      const them = x.rivalId !== undefined ? w.companies[x.rivalId - 1] : undefined;
      const r = them ? spotOf(w, them, "miles") : null;
      return !!me && !!r && me.rank < r.rank;
    }
  }
}

/** The week's highest day in pay so far (records.ts today), for bestDay. */
function noteBest(w: World, c: Company, co: CoWeeks, week: number): void {
  const t = companyLog(w, c)?.today;
  if (t && weekOf(t.day) === week) co.best = Math.max(co.best, t.payFd);
}

function check(w: World, c: Company, co: CoWeeks, final: boolean): void {
  if (co.week === null) return;
  noteBest(w, c, co, co.week);
  for (const x of co.picks) if (x.doneT === undefined && reached(w, c, co, x, co.week, final)) x.doneT = w.t;
}

/** One hour for one company: the week's turn, a pick, or a look at the counts when something changed. */
export function goalsHour(w: World, c: Company): void {
  const m = WEEKS.get(w);
  let co = m?.get(c.id) ?? null;
  if (!co) {
    if (c.delivered < 1) return;
    co = noteOf(w, c);
  }
  const minDay = MIN_DAY(w);
  const day = Math.floor(w.t / minDay);
  const week = weekOf(day);
  const dayStart = w.t - day * minDay < 60;
  const delivered = co.hot || co.seen !== c.delivered;
  co.hot = false;
  co.seen = c.delivered;
  if (co.week !== null && co.week !== week) {
    // The week's turn: its last look, the money goals and the tier judged after Sunday's review, and its count kept.
    check(w, c, co, true);
    co.history.push({ week: co.week, done: co.picks.filter((x) => x.doneT !== undefined).length, of: co.picks.length, best: co.best });
    if (co.history.length > HISTORY) co.history.splice(0, co.history.length - HISTORY);
    co.closed = { week: co.week, picks: co.picks };
    co.week = null;
    co.picks = [];
    co.best = 0;
  }
  if (co.week === null) {
    // At the week's first hour; a company's first week at its first load delivered while three days or more remain.
    const left = (week * 7 + 7) * minDay - w.t;
    if (c.delivered < 1 || !((dayStart && day % 7 === 0) || left >= 3 * minDay)) return;
    co.week = week;
    co.picks = pickWeek(w, c, week);
    co.best = 0;
    check(w, c, co, false);
    return;
  }
  if (delivered || dayStart) check(w, c, co, false);
}

afterHour((w) => {
  for (const c of w.companies) if (c.human && c.role === "carrier") goalsHour(w, c);
});

// --- What the card shows ------------------------------------------------------------------------------------------

const market = (w: World, hub: number): string => w.net.hubs[hub]?.name ?? "";
const nameOf = (w: World, id: number | undefined): string => (id !== undefined ? (w.companies[id - 1]?.name ?? "") : "");
const signed = (x: number): string => `${x >= 0.5 ? "+" : ""}${fdFull(x)}`;

/** Where a goal stands now, read from its source. */
export interface Progress {
  /** How far along, 0 to 1. */
  share: number;
  /** The figure on the row's right. */
  figure: string;
  /** In and out, for the money goals' two-part bar. */
  flow?: { inFd: number; outFd: number };
  /** A line under the row (a late that reset the run, the perk a tier brings). */
  note?: string;
}

export function progressOf(w: World, c: Company, x: Pick, week: number): Progress {
  const from = week * 7;
  const co = coOf(w, c.id);
  const L = companyLog(w, c);
  const of = (n: number, need: number): number => (need <= 0 ? 1 : Math.max(0, Math.min(1, n / need)));
  switch (x.kind) {
    case "ahead": {
      const f = weekSoFar(w, c) ?? { inFd: 0, outFd: 0 };
      const k = f.inFd - f.outFd;
      return { share: f.inFd + f.outFd > 0.5 ? f.inFd / (f.inFd + f.outFd) : 0, figure: GOALS.aheadNow(signed(k)), flow: f };
    }
    case "kept": {
      const f = weekSoFar(w, c) ?? { inFd: 0, outFd: 0 };
      const k = f.inFd - f.outFd;
      return { share: of(k, x.target), figure: GOALS.keptNow(fdFull(k)) };
    }
    case "bestDay": {
      const best = co?.week === week ? co.best : 0;
      return { share: of(best, x.target), figure: GOALS.bestDayNow(fdFull(best)) };
    }
    case "loads": {
      const n = loadsBetween(w, c.id, from, from + 7).length;
      return { share: of(n, x.target), figure: GOALS.loadsNow(n, x.target) };
    }
    case "streak": {
      const n = L?.streak ?? 0;
      const late = co?.late && weekOf(co.late.day) === week && n === 0 ? GOALS.streakLate(w.net.places[co.late.to]?.name ?? "") : undefined;
      return { share: of(n, x.target), figure: GOALS.streakNow(n), note: late };
    }
    case "towns": {
      const n = Math.max(0, (L?.towns.size ?? 0) - x.base);
      return { share: of(n, x.target - x.base), figure: GOALS.townsNow(Math.min(n, x.target - x.base), x.target - x.base) };
    }
    case "tier": {
      const card = x.hub !== undefined ? standingCard(w, c, x.hub) : null;
      if (!card) return { share: 0, figure: "" };
      const need = card.next && card.next.tier <= x.target ? card.next : null;
      const loads = need ? Math.max(0, Math.ceil(need.loads - card.score - 1e-9)) : 0;
      const floor = need && need.onTime > 0 ? need : null;
      const perk = card.nextPerk && card.nextPerk.tier === x.target ? GOALS.tierPerk(x.target, STANDING.perk[card.nextPerk.perk]) : undefined;
      const share = need ? of(Math.max(0, card.score), need.loads) : 1;
      return { share, figure: GOALS.tierNow(loads, floor && card.onTimeShare !== null ? pct(card.onTimeShare) : null, floor ? pct(floor.onTime) : null), note: perk };
    }
    case "rival": {
      const them = x.rivalId !== undefined ? w.companies[x.rivalId - 1] : undefined;
      const r = them ? spotOf(w, them, "miles") : null;
      const me = spotOf(w, c, "miles");
      if (!r || !me) return { share: 0, figure: "" };
      // Once passed it stays done: the row says so, where the table may since have turned again.
      const line = x.doneT !== undefined ? GOALS.rivalPassed(them!.name) : (rivalGapLine(w, c, "miles", r) ?? "");
      const share = r.fig > 0 ? Math.max(0, Math.min(1, me.fig / r.fig)) : 0;
      return { share: me.rank < r.rank || x.doneT !== undefined ? 1 : share, figure: line };
    }
    case "yours": {
      const n = bookedBetween(w, c, from, from + 7).you.loads;
      return { share: of(n, x.target), figure: GOALS.yoursNow(n, x.target) };
    }
  }
}

/** The goal in words. */
export function goalLabel(w: World, x: Pick): string {
  switch (x.kind) {
    case "ahead":
      return GOALS.ahead;
    case "kept":
      return GOALS.kept(fdFull(x.target));
    case "bestDay":
      return GOALS.bestDay(fdFull(x.target));
    case "loads":
      return GOALS.loads(x.target);
    case "streak":
      return GOALS.streak(x.target);
    case "towns":
      return GOALS.towns(x.target - x.base);
    case "tier":
      return GOALS.tier(x.target, market(w, x.hub ?? 0));
    case "rival":
      return GOALS.rival(nameOf(w, x.rivalId));
    case "yours":
      return GOALS.yours(x.target);
  }
}

/** The goal done, in the moment's words. */
export function goalDoneWhat(w: World, x: Pick): string {
  const d = GOALS.doneWhat;
  switch (x.kind) {
    case "ahead":
      return d.ahead;
    case "kept":
      return d.kept(fdFull(x.target));
    case "bestDay":
      return d.bestDay(fdFull(x.target));
    case "loads":
      return d.loads(x.target);
    case "streak":
      return d.streak(x.target);
    case "towns":
      return d.towns(x.target - x.base);
    case "tier":
      return d.tier(x.target, market(w, x.hub ?? 0));
    case "rival":
      return d.rival(nameOf(w, x.rivalId));
    case "yours":
      return d.yours(x.target);
  }
}

/** The game minute of the review that closes a week (the close of its Sunday). */
export const reviewT = (w: World, week: number): number => (week * 7 + 7) * MIN_DAY(w);
/** "2 d 6 h" to the review. */
export const reviewIn = (w: World, week: number): string => hoursLabel(Math.max(0, reviewT(w, week) - w.t) / 60);

export interface GoalRow {
  pick: Pick;
  label: string;
  counts: string;
  progress: Progress;
  done: boolean;
}

export interface WeekView {
  week: number;
  rows: GoalRow[];
  done: number;
  /** "Last week: 2 of 3." on the new week's first day. */
  last: { done: number; of: number } | null;
}

/** The card's week, or null before the company's first three. */
export function weekView(w: World, c: Company): WeekView | null {
  const co = coOf(w, c.id);
  if (!co || co.week === null || !co.picks.length) return null;
  const week = co.week;
  const day = dayOf(w.t, w.cfg);
  const prev = co.history.at(-1);
  const rows = co.picks.map((x) => ({ pick: x, label: goalLabel(w, x), counts: GOALS.counts[x.kind], progress: progressOf(w, c, x, week), done: x.doneT !== undefined }));
  return { week, rows, done: rows.filter((r) => r.done).length, last: prev && prev.week === week - 1 && day === week * 7 ? { done: prev.done, of: prev.of } : null };
}

/** Weeks with all three done, from the store's history (Company's records). */
export const weeksAllThree = (w: World, c: Company): number => (coOf(w, c.id)?.history ?? []).filter((h) => h.of === 3 && h.done >= 3).length;

// --- The next door: brokers that vet -------------------------------------------------------------------------------

export interface NextDoor {
  line: string;
  /** Loads on the first truck's board that vetting holds back now, and that truck's number; null once strict passes. */
  held: { n: number; truck: number } | null;
}

/** Whether strict vetting's days and loads are in (fraud.ts vettingBlock's own counts; claims and safety are other walls). */
export function strictPassed(w: World, c: Company): boolean {
  const k = w.cfg.fraud.vetting.strict;
  const age = dayOf(w.t, w.cfg) - c.authority.since;
  return age >= k.orAuthorityDays || (age >= k.minAuthorityDays && c.delivered >= k.minDelivered);
}

const doorMemo = new Map<string, number>();
let doorHour = -1;
/** Loads on a truck's board (within its reach, as the idle wall reads it) that a vetting wall holds back; once an hour. */
export function vetHeld(w: World, c: Company): { n: number; truck: number } | null {
  const t = (w.trucksByCompany.get(c.id) ?? []).filter((x) => x.status !== "retired").sort((a, b) => truckNumber(w, a) - truckNumber(w, b))[0];
  if (!t || operatingTrucks(w, c.id) < 1) return null;
  const hour = Math.floor(w.t / 60);
  if (hour !== doorHour) {
    doorMemo.clear();
    doorHour = hour;
  }
  const key = `${w.seed}:${c.id}:${t.id}:${t.place}`;
  let n = doorMemo.get(key);
  if (n === undefined) {
    n = boardRows(w, c, t, { dest: "any", maxDh: wallReachMi(w, c, t), query: "" }).filter((r) => vetWall(w, c, r.l) !== null).length;
    doorMemo.set(key, n);
  }
  return { n, truck: truckNumber(w, t) };
}

/**
 * A world of people's companies (population.humansOnly): the game runs no broker, so the loads that vet are hot loads,
 * which their shippers vet, and freight a player posts with vetting set.
 */
export const peoplesWorld = (w: World): boolean => w.cfg.population.humansOnly?.enabled === true;

/** The next door's line and count, or null once strict vetting passes. */
export function nextDoor(w: World, c: Company): NextDoor | null {
  if (strictPassed(w, c)) return null;
  const k = w.cfg.fraud.vetting;
  const age = dayOf(w.t, w.cfg) - c.authority.since;
  const have = Math.floor(c.delivered);
  const strictDate = shortDate(c.authority.since + k.strict.minAuthorityDays);
  const people = peoplesWorld(w);
  const line =
    age < k.standard.minAuthorityDays && !passedOnLoads(w.cfg, c)
      ? GOALS.doorStandard(shortDate(c.authority.since + k.standard.minAuthorityDays), k.standard.minAuthorityDays, people, newCarrier(w.cfg, c))
      : have >= k.strict.minDelivered
        ? GOALS.doorStrictDate(k.strict.minAuthorityDays, strictDate, people)
        : age >= k.strict.minAuthorityDays
          ? GOALS.doorStrictLoads(k.strict.minDelivered, have, k.strict.minAuthorityDays, people)
          : GOALS.doorStrict(k.strict.minDelivered, have, k.strict.minAuthorityDays, strictDate, people);
  return { line, held: vetHeld(w, c) };
}

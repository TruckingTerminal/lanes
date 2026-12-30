import { marketMood, operatingTrucks, ordersOf, type Company, type World } from "@lanes/engine";
import { closedMonths, EARNED, monthReport, openMonth, shownReport, SPENT } from "./books.js";
import { fdFull } from "./format.js";
import { firstMoodDay } from "./milestones.js";
import { nextGoal } from "./nexttruck.js";
import { DEVICE } from "./copy-server.js";
import { olderThanNotes, sinceDate } from "./server/notes.js";
import { coastsIn, companyLog, DEAR_RATE, HAUL_MI, MILES_MARK, regionsIn, STREAK_MARK, type CompanyLog } from "./records.js";

/**
 * The Company screen's trophies: sixteen things a trucker would brag about, from the first hour to the first year. Each is
 * worked out from the world alone (the company, its trucks and staff, the month books, the market's days, and the
 * company's history the page reads from the world each hour, records.ts), so it is the same after a reload and on another
 * device. `day` is the game day it was won, or null; `share` how far along it is (0 to 1), and `left` that in words.
 *
 * Worked out at most once a game hour, for the player only (trophiesOf keeps the last answer per company and hour).
 */

/** When a trophy is usually within reach: the wall reads from the first week to the first year. */
export type Reach = "week" | "month" | "season" | "year";

export interface TrophyDef {
  key: string;
  name: string;
  /** What it takes, one line. */
  line: string;
  /** Julia's line the moment it is won. */
  say: string;
  reach: Reach;
  /** An 11 × 11 drawn mark: "#" ink, "." clear (ui/PixelMark.tsx markPath). */
  mark: readonly string[];
  /** Whether it is won (and on which day) and how far along it is. */
  get: (x: Ctx) => { day: number | null; share: number; left: string };
}

export interface Trophy {
  key: string;
  name: string;
  line: string;
  say: string;
  reach: Reach;
  mark: readonly string[];
  day: number | null;
  share: number;
  left: string;
  /** Won, on a day this page can't know: its notes begin after the company did, and `day` is the company's first day. */
  undated?: true;
  /** Won before this page's notes began, or perhaps so: it is no news, so it is never marked New and never has its moment. */
  before?: true;
}

interface Ctx {
  w: World;
  c: Company;
  L: CompanyLog | null;
  today: number;
}

const clamp = (x: number): number => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
const of = (n: number, k: number, unit = ""): string => `${Math.min(n, k).toLocaleString("en-US")} of ${k.toLocaleString("en-US")}${unit}`;

/** The company's closed months, its own (begun on or after the day it began), with what each kept. */
function months(w: World, c: Company): { closedDay: number; fromDay: number; keptFd: number; loads: number; onTime: number }[] {
  return closedMonths(w, c)
    .filter((m) => m.closedDay > c.createdDay)
    .map((m) => ({ closedDay: m.closedDay, fromDay: m.fromDay, keptFd: shownReport(monthReport(m)).keptFd, loads: m.loads, onTime: m.onTime }));
}
/** How far through the open month the company is (0 to 1), and what it has kept so far (its in less its out). */
function monthSoFar(x: Ctx): { share: number; keptFd: number; fromDay: number } {
  const o = openMonth(x.w, x.c);
  const per = x.w.cfg.time.daysPerMonth;
  const share = clamp((x.w.t / x.w.cfg.time.gameMinutesPerDay - (o?.fromDay ?? x.today)) / per);
  let kept = 0;
  for (const k of [...EARNED, ...SPENT]) kept += o?.flows[k] ?? 0;
  return { share, keptFd: kept, fromDay: o?.fromDay ?? x.today };
}

/** The first slump since the company began, and the day the market came out of it (the engine's own reading, freight.ts marketMood). */
const slumpEnds = new WeakMap<World, Map<number, { scanned: number; day: number | null }>>();
function slumpRun(w: World, since: number): { from: number | null; over: number | null } {
  const from = firstMoodDay(w, since, "slumping");
  if (from === null) return { from: null, over: null };
  let per = slumpEnds.get(w);
  if (!per) slumpEnds.set(w, (per = new Map()));
  const scan = per.get(from) ?? { scanned: 0, day: null };
  const days = w.metrics.days;
  for (let i = scan.scanned; i < days.length && scan.day === null; i++) {
    if (days[i]!.day <= from) continue;
    if (marketMood({ cfg: w.cfg, metrics: { days: days.slice(0, i + 1) } } as unknown as World).state !== "slumping") scan.day = days[i]!.day;
  }
  scan.scanned = days.length;
  per.set(from, scan);
  return { from, over: scan.day };
}

const loadsDelivered = (x: Ctx): number => x.L?.total ?? Math.round(x.c.delivered);

export const TROPHIES: readonly TrophyDef[] = [
  {
    key: "firstLoad",
    name: "First load",
    line: "Deliver your first load.",
    say: "First one in. The rest is repetition.",
    reach: "week",
    mark: ["...........", ".#########.", ".#.......#.", ".#########.", ".#...#...#.", ".#...#...#.", ".#.#####.#.", ".#...#...#.", ".#...#...#.", ".#########.", "..........."],
    get: (x) => {
      const n = loadsDelivered(x);
      const booked = (x.w.trucksByCompany.get(x.c.id) ?? []).some((t) => t.loadId !== null);
      return { day: n >= 1 ? (x.L?.firstAt.loads.get(1) ?? x.L?.since ?? x.today) : null, share: n >= 1 ? 1 : booked ? 0.5 : 0.1, left: n >= 1 ? "Delivered" : booked ? "One on the way" : "None yet" };
    },
  },
  {
    key: "tenOnTime",
    name: "Ten on time",
    line: "Deliver ten loads in a row on time.",
    say: "Ten in a row on time. Shippers notice that.",
    reach: "week",
    mark: ["...#####...", "..#.....#..", ".#...#...#.", "#....#....#", "#....#....#", "#....####.#", "#.........#", "#.........#", ".#.......#.", "..#.....#..", "...#####..."],
    get: (x) => {
      const day = x.L?.firstAt.streak.get(STREAK_MARK) ?? null;
      const n = x.L?.streak ?? 0;
      return { day, share: day !== null ? 1 : n / STREAK_MARK, left: day !== null ? "Done" : `${of(n, STREAK_MARK)} in a row` };
    },
  },
  {
    key: "regions",
    name: "Four corners",
    line: "Pick up or deliver in the Northeast, the South, the Midwest and the West.",
    say: "All four corners of the map. You've seen the country now.",
    reach: "month",
    mark: [".....#.....", "....###....", "...#.#.#...", ".....#.....", ".#...#...#.", "###########", ".#...#...#.", ".....#.....", "...#.#.#...", "....###....", ".....#....."],
    get: (x) => {
      const n = x.L ? regionsIn(x.L.states).size : 0;
      const day = x.L?.firstAt.regions.get(4) ?? null;
      return { day, share: n / 4, left: day !== null ? "All four" : `${of(n, 4)} regions` };
    },
  },
  {
    key: "dearMile",
    name: "Top dollar",
    line: `Haul a load that pays ${DEAR_RATE} FD a mile or more.`,
    say: `${DEAR_RATE} a mile. Frame that rate confirmation.`,
    reach: "month",
    mark: ["...........", "...........", "..#######..", ".##.#.#.##.", "###########", ".#..#.#..#.", "..#.#.#.#..", "...#.#.#...", "....###....", ".....#.....", "..........."],
    get: (x) => {
      const best = x.L?.best.rate?.rate ?? 0;
      const day = x.L?.firstDay.rate ?? null;
      return { day, share: best / DEAR_RATE, left: day !== null ? "Done" : best > 0 ? `Best ${best.toFixed(2)} FD/mi` : "No load yet" };
    },
  },
  {
    key: "longHaul",
    name: "Long haul",
    line: `Haul one load more than ${HAUL_MI.toLocaleString("en-US")} miles.`,
    say: "Fifteen hundred miles on one load. That's a haul.",
    reach: "month",
    mark: ["....#.#....", "....#.#....", "...#...#...", "...#.#.#...", "..#.....#..", "..#..#..#..", ".#.......#.", ".#...#...#.", "#.........#", "#....#....#", "..........."],
    get: (x) => {
      const mi = x.L?.best.long?.mi ?? 0;
      const day = x.L?.firstDay.haul ?? null;
      return { day, share: mi / HAUL_MI, left: day !== null ? "Done" : mi > 0 ? `Longest ${Math.round(mi).toLocaleString("en-US")} mi` : "No load yet" };
    },
  },
  {
    key: "coast",
    name: "Coast to coast",
    line: "Pick up or deliver in an Atlantic state and in a Pacific one.",
    say: "Both oceans. You've driven all the way across the country.",
    reach: "season",
    mark: ["...........", "##.......##", "..#.....#..", "##.......##", "..#.....#..", "##.#####.##", "..#.....#..", "##.......##", "..#.....#..", "##.......##", "..........."],
    get: (x) => {
      const day = x.L?.firstDay.coast ?? null;
      const n = x.L ? coastsIn(x.L.states) : 0;
      return { day, share: n / 2, left: day !== null ? "Done" : n ? "One coast so far" : "Neither coast yet" };
    },
  },
  {
    key: "towns",
    name: "25 towns",
    line: "Pick up in 25 different towns.",
    say: "You've loaded in twenty-five towns. You know where the docks are.",
    reach: "season",
    mark: ["...#####...", "..#.....#..", ".#..###..#.", ".#..#.#..#.", ".#..###..#.", "..#.....#..", "...#...#...", "....#.#....", ".....#.....", "...........", "..#######.."],
    get: (x) => {
      const n = x.L?.towns.size ?? 0;
      const day = x.L?.firstAt.towns.get(25) ?? null;
      return { day, share: n / 25, left: day !== null ? "Done" : `${of(n, 25)} towns` };
    },
  },
  {
    key: "ownTruck",
    name: "Your own truck",
    line: "Run a truck your company owns, not a leased one.",
    say: "Your own truck. Nobody takes a share of this one.",
    reach: "season",
    mark: ["...........", "...........", "...........", "..###......", ".#...#.....", ".#.#.######", ".#...#..#.#", "..###...#.#", "...........", "...........", "..........."],
    get: (x) => {
      const day = x.L?.firstDay.owned ?? null;
      if (day !== null) return { day, share: 1, left: "Done" };
      const g = nextGoal(x.w, x.c, null);
      if (g.ordered) return { day: null, share: 0.9, left: "Ordered" };
      const goal = g.goal;
      return { day: null, share: goal ? goal.haveFd / Math.max(1, goal.ofFd) : 0, left: goal ? `${fdFull(Math.max(0, goal.haveFd))} of ${fdFull(goal.ofFd)} FD` : "Not yet" };
    },
  },
  {
    key: "firstHire",
    name: "First hire",
    line: "Put someone on the payroll besides yourself.",
    say: "Your first hire. Payday is on you now.",
    reach: "season",
    mark: ["....###....", "...#...#...", "...#...#...", "...#...#...", "....###....", "...........", "..#######..", ".#.......#.", "#.........#", "#.........#", "###########"],
    get: (x) => {
      const day = x.L?.firstDay.hire ?? null;
      return { day, share: day !== null ? 1 : operatingTrucks(x.w, x.c.id) >= 2 ? 0.5 : 0, left: day !== null ? "Done" : "Nobody yet" };
    },
  },
  {
    key: "inTheBlack",
    name: "In the black",
    line: "Finish a month with a profit.",
    say: "A month in the black. Keep doing whatever that was.",
    reach: "month",
    mark: ["...........", "......####.", "........##.", ".......#.#.", "......#....", "#....#.....", "#.#.#......", "#..#.......", "#..........", "##########.", "..........."],
    get: (x) => {
      const won = months(x.w, x.c).filter((m) => m.keptFd > 0).sort((a, b) => a.closedDay - b.closedDay)[0];
      if (won) return { day: won.closedDay, share: 1, left: "Done" };
      const so = monthSoFar(x);
      return { day: null, share: so.keptFd > 0 ? Math.max(0.1, so.share) : 0.05, left: so.keptFd > 0 ? "In profit so far" : "Not in profit yet" };
    },
  },
  {
    key: "cleanMonth",
    name: "Clean month",
    line: "Finish a month with loads delivered and none of them late.",
    say: "A whole month and nothing was late. That's a record worth keeping.",
    reach: "season",
    mark: ["..#.....#..", "###########", "#.........#", "###########", "#.........#", "#......#..#", "#.....#...#", "#.#..#....#", "#..##.....#", "###########", "..........."],
    get: (x) => {
      const won = months(x.w, x.c).filter((m) => m.loads > 0 && m.onTime >= m.loads).sort((a, b) => a.closedDay - b.closedDay)[0];
      if (won) return { day: won.closedDay, share: 1, left: "Done" };
      const so = monthSoFar(x);
      const late = x.L?.lastLate != null && x.L.lastLate >= so.fromDay ? 1 : 0;
      return { day: null, share: late > 0 ? 0 : so.share, left: late > 0 ? "Late this month" : "Nothing late so far" };
    },
  },
  {
    key: "hundred",
    name: "A hundred loads",
    line: "Deliver 100 loads.",
    say: "A hundred loads delivered. That's a business.",
    reach: "year",
    mark: ["...........", "...........", "...........", ".#..###.###", "##..#.#.#.#", ".#..#.#.#.#", ".#..#.#.#.#", "###.###.###", "...........", "...........", "..........."],
    get: (x) => {
      const n = loadsDelivered(x);
      const day = n >= 100 ? (x.L?.firstAt.loads.get(100) ?? x.L?.since ?? x.today) : null;
      return { day, share: n / 100, left: day !== null ? "Done" : `${of(n, 100)} loads` };
    },
  },
  {
    key: "threeTrucks",
    name: "Three trucks",
    line: "Run three trucks at once.",
    say: "Three trucks. You run a fleet now.",
    reach: "season",
    mark: ["...........", "...........", "...........", "###.###.###", "###.###.###", "###.###.###", "#.#.#.#.#.#", "...........", "###########", "...........", "..........."],
    get: (x) => {
      const n = operatingTrucks(x.w, x.c.id);
      const day = x.L?.firstAt.trucks.get(3) ?? null;
      return { day, share: n / 3, left: day !== null ? "Done" : `${of(n, 3)} running` };
    },
  },
  {
    key: "factory",
    name: "Factory fresh",
    line: "Get a brand-new truck from the factory.",
    say: "Fresh off the line. Smell that.",
    reach: "year",
    mark: ["........#..", "........#..", ".......###.", ".......###.", "#..#..#####", "##.##.#####", "###########", "#.#.#.#.#.#", "###########", "###########", "..........."],
    get: (x) => {
      const day = x.L?.firstDay.factory ?? null;
      const waiting = ordersOf(x.w, x.c.id).some((o) => o.kind !== "trailer");
      return { day, share: day !== null ? 1 : waiting ? 0.75 : 0, left: day !== null ? "Done" : waiting ? "On order" : "Not yet" };
    },
  },
  {
    key: "slump",
    name: "Rode out a slump",
    line: "Keep running through a slumping market until it turns around.",
    say: "The market slumped and you're still here. That counts.",
    reach: "year",
    mark: ["...........", "#.........#", "#.........#", ".#.......#.", ".#.......#.", "..#.....#..", "..#.....#..", "...#...#...", "....#.#....", ".....#.....", "..........."],
    get: (x) => {
      const r = slumpRun(x.w, x.c.createdDay);
      const alive = x.c.liquidatingSince === null;
      if (r.over !== null && alive) return { day: r.over, share: 1, left: "Done" };
      return { day: null, share: r.from !== null ? 0.5 : 0, left: r.from !== null ? "In a slump now" : "No slump yet" };
    },
  },
  {
    key: "miles",
    name: "100,000 miles",
    line: `Haul ${MILES_MARK.toLocaleString("en-US")} loaded miles.`,
    say: "A hundred thousand loaded miles. Most people never see that.",
    reach: "year",
    mark: ["...........", "...#####...", ".##.....##.", "#....#....#", "#.....#...#", "#......#..#", "#.........#", ".#.......#.", "..#######..", "...........", "..........."],
    get: (x) => {
      const mi = x.L?.loadedMi ?? 0;
      const day = x.L?.firstDay.miles ?? null;
      return { day, share: mi / MILES_MARK, left: day !== null ? "Done" : `${of(Math.round(mi), MILES_MARK, " mi")}` };
    },
  },
];

type Got = { day: number | null; share: number; left: string };
/** Worked out from the month books, the market's days and the people employed, which every page has from their start. */
const FROM_WORLD = new Set(["inTheBlack", "cleanMonth", "slump", "firstHire"]);
/** Counted from the loads delivered. */
const BY_LOADS = new Set(["firstLoad", "tenOnTime", "regions", "dearMile", "longHaul", "coast", "towns", "hundred", "miles"]);

/**
 * A trophy as a page can tell it whose notes began on day `from`, after the company did: the ones the world itself dates
 * keep their day, and so do the rest when nothing they count came before the notes. Any other that is won has no day, and
 * one that isn't says since when it is counted.
 */
function asCounted(key: string, r: Got, x: Ctx, from: number): Pick<Trophy, "day" | "left" | "undated" | "before"> {
  if (FROM_WORLD.has(key)) {
    if (r.day !== null) return { day: r.day, left: r.left, ...(r.day <= from ? { before: true as const } : {}) };
    if (key === "firstHire") return { day: null, left: DEVICE.nobodyHired };
    return { day: null, left: key === "cleanMonth" && (openMonth(x.w, x.c)?.fromDay ?? from) < from ? DEVICE.left("Nothing late", sinceDate(from)) : r.left };
  }
  if (key === "ownTruck") {
    // The world keeps the day a company first bought a truck.
    const bought = x.c.firstOwnedTruckDay;
    if (r.day === null ? bought === null : bought !== null && bought >= from && r.day > from) return { day: r.day, left: r.left };
  }
  // No load was delivered before the notes, so what they say of the loads is all there is; and no company without one had run three trucks or had a new one built.
  const whole = x.L !== null && x.L.total === x.L.n && x.c.milesHistory.length === 0;
  if (r.day !== null) return whole && (BY_LOADS.has(key) || r.day > from) ? { day: r.day, left: r.left } : { day: x.c.createdDay, left: r.left, undated: true, before: true };
  // These say how things stand now.
  if (whole || key === "threeTrucks" || key === "hundred" || key === "firstLoad" || r.left === "Ordered" || r.left === "On order" || r.left.endsWith(" FD")) return { day: null, left: r.left };
  if (r.left === "Not yet") return { day: null, left: DEVICE.leftNone(sinceDate(from)) };
  return { day: null, left: DEVICE.left(r.left.replace(/ (yet|so far)$/, ""), sinceDate(from)) };
}

/** The last answer per company, kept for the game hour it was worked out in. */
const KEPT = new WeakMap<World, Map<number, { hour: number; list: Trophy[] }>>();

/** The sixteen, in the wall's order, each won or not and how far along: worked out at most once a game hour. */
export function trophiesOf(w: World, c: Company): Trophy[] {
  const hour = Math.floor(w.t / 60);
  let per = KEPT.get(w);
  if (!per) KEPT.set(w, (per = new Map()));
  const kept = per.get(c.id);
  if (kept && kept.hour === hour) return kept.list;
  const x: Ctx = { w, c, L: companyLog(w, c), today: Math.floor(w.t / w.cfg.time.gameMinutesPerDay) };
  const from = olderThanNotes(w, c);
  const list = TROPHIES.map((d) => {
    let r: Got;
    try {
      r = d.get(x);
    } catch {
      r = { day: null, share: 0, left: "" };
    }
    return { key: d.key, name: d.name, line: d.line, say: d.say, reach: d.reach, mark: d.mark, day: r.day, share: r.day !== null ? 1 : clamp(r.share), left: r.left, ...(from !== null ? asCounted(d.key, r, x, from) : {}) };
  });
  per.set(c.id, { hour, list });
  return list;
}

const REACH_ORDER: Reach[] = ["week", "month", "season", "year"];
/** The trophies within reach: not won, the soonest kind first (a week's before a year's), then the furthest along; at most `n`. */
export function withinReach(list: Trophy[], n = 3): Trophy[] {
  return list
    .filter((t) => t.day === null)
    .sort((a, b) => REACH_ORDER.indexOf(a.reach) - REACH_ORDER.indexOf(b.reach) || b.share - a.share)
    .slice(0, n);
}

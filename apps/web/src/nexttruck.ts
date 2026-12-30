import type { Equipment } from "@lanes/config";
import { companyAccount, condition, nextTruckTier, tractorOrdersOf, truckCap, yardTrucks, type Company, type World } from "@lanes/engine";
import { afterHour, closedMonths, EARNED, keepNote, openMonth, SPENT, type BookLine } from "./books.js";
import { orderedFirstTruck, shownTrucks, soundPick, truckNeed, truckPlace, type ShownTruck, type TruckNeed } from "./figures.js";
import { fdDown, fdFull, fdUp, pct, wholeUp, shortDate, TIER_NAME, TRAILER_NAME } from "./format.js";
import { MONTH } from "./copy.js";
import { yardOption } from "./yardstep.js";

/**
 * Money's goal (the next truck, then a yard or the stake for more trucks): what it takes, what the company has toward it,
 * and the pace of the last four weeks from the books' own lines (books.ts). Page state only: the choice of truck is kept on
 * this device, and the daily marks the pace reads are the page's, never the world's.
 */

/** Earned and spent so far, as the month report counts them, plus loan principal repaid (cash that leaves for good). */
type Cum = { day: number; inFd: number; outFd: number };

const flowOf = (f: Partial<Record<BookLine, number>>): { inFd: number; outFd: number } => {
  let inFd = 0;
  let outFd = 0;
  for (const k of EARNED) inFd += f[k] ?? 0;
  for (const k of SPENT) outFd -= f[k] ?? 0;
  outFd -= f.principal ?? 0;
  return { inFd, outFd };
};

/** The books' totals at each month's start and now (exact points), oldest first. */
function bookPoints(w: World, c: Company): Cum[] {
  const open = openMonth(w, c);
  if (!open) return [];
  const pts: Cum[] = [];
  let inFd = 0;
  let outFd = 0;
  for (const m of [...closedMonths(w, c)].reverse()) {
    pts.push({ day: m.fromDay, inFd, outFd });
    const f = flowOf(m.flows);
    inFd += f.inFd;
    outFd += f.outFd;
  }
  pts.push({ day: open.fromDay, inFd, outFd });
  const f = flowOf(open.flows);
  pts.push({ day: w.t / w.cfg.time.gameMinutesPerDay, inFd: inFd + f.inFd, outFd: outFd + f.outFd });
  return pts;
}

/**
 * A truck's figure as it stood on a day, by its engine parts (figures.ts truckNeed), so a later look can say what moved it:
 * `g` what it took at signing, `p` the price, `s` the down payment's share (null for cash) and its parts (`cr` credit, `ag`
 * age, `mi` miles, `nb` a new business), `b` what the loan is written on, `k` the stake's share, `nt` the new equipment tax
 * in cash and `nw` 1 where the first truck's break waived it.
 */
type Snap = { g: number; p: number; s: number | null; cr: number; ag: number; mi: number; nb: number; b: number; k: number; nt: number; nw: number };
const snapOf = (n: TruckNeed): Snap => ({ g: n.grossFd, p: n.priceFd, s: n.downShare, cr: n.downParts?.credit ?? 0, ag: n.downParts?.age ?? 0, mi: n.downParts?.miles ?? 0, nb: n.downParts?.newBusiness ?? 0, b: n.baseFd, k: n.stakeShare, nt: n.newTaxFd, nw: n.newTaxWaived === "first" ? 1 : 0 });

/**
 * Each human company's totals at the start of each day, the last 40 days, and each truck the Dealer showed it that day by
 * its parts (`goals`, by the goal's key), so what moved the goal is read from the world and a reload or another device says
 * the same (an hour hook, so a reload's replay rebuilds them).
 */
const MARKS = new WeakMap<World, { day: number; by: Map<number, Cum[]>; goals?: Map<number, { day: number; trucks: Record<string, Snap> }[]> }>();
keepNote("nexttruck", MARKS);
afterHour((w) => {
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  let m = MARKS.get(w);
  if (!m) MARKS.set(w, (m = { day: -1, by: new Map() }));
  if (m.day === day) return;
  m.day = day;
  // Only at a day's first hour: a world picked up mid-day waits for the next day's start.
  if (w.t - day * w.cfg.time.gameMinutesPerDay >= 60) return;
  for (const c of w.companies) {
    if (!c.human) continue;
    const now = bookPoints(w, c).at(-1);
    if (!now) continue;
    let list = m.by.get(c.id);
    if (!list) m.by.set(c.id, (list = []));
    list.push({ ...now, day });
    if (list.length > 40) list.shift();
    if (c.role !== "carrier") continue;
    const trucks: Record<string, Snap> = {};
    for (const g of truckChoices(w, c).all) if (g.need) trucks[g.key] = snapOf(g.need);
    const goals = (m.goals ??= new Map());
    let gl = goals.get(c.id);
    if (!gl) goals.set(c.id, (gl = []));
    gl.push({ day, trucks });
    if (gl.length > 40) gl.shift();
  }
});

/** A goal's figure as marked `back` days ago or the nearest mark after it, and its day; null with no mark of it old enough (`min` days). */
function goalThen(w: World, c: Company, key: string, back: number, min = 7): { day: number; snap: Snap } | null {
  const list = MARKS.get(w)?.goals?.get(c.id) ?? [];
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  for (const e of list) {
    if (e.day < today - back) continue;
    if (e.day > today - min) return null;
    const snap = e.trucks[key];
    if (snap) return { day: e.day, snap };
  }
  return null;
}

/** One cause of a goal's move, its FD and its words. */
export interface GoalCause {
  fd: number;
  text: string;
}
/**
 * What moved a truck goal since about a month ago (the marks above, at least a week back): the change and its causes,
 * largest first, each read from the engine's parts: the price (a dealer's monthly price moves with its orders and stock),
 * the down payment's share (and which of its parts moved), the new equipment tax (the first truck's break used), the lender
 * turning to cash only or back. Null under a hundredth of the figure, or with no mark to compare.
 */
export function goalMove(w: World, c: Company, g: Goal): { sinceDay: number; deltaFd: number; causes: GoalCause[] } | null {
  if (!g.need) return null;
  const then = goalThen(w, c, g.key, w.cfg.time.daysPerMonth);
  if (!then) return null;
  const a = then.snap;
  const b = snapOf(g.need);
  const delta = b.g - a.g;
  if (Math.abs(delta) <= 0.01 * Math.max(1, a.g)) return null;
  const causes: GoalCause[] = [];
  if ((a.s === null) !== (b.s === null)) {
    causes.push({ fd: delta, text: b.s === null ? (g.need.plan.loan?.why === "full" ? "you have all the loans your credit allows, so it's cash only" : "the lender won't finance this truck anymore, so it's cash only") : "the lender now finances this truck" });
  } else {
    const shareFd = a.s !== null && b.s !== null ? b.b * (1 - b.k) * (b.s - a.s) : 0;
    const taxFd = b.nt - a.nt;
    const priceFd = delta - shareFd - taxFd;
    if (Math.abs(b.p - a.p) >= 0.005 * a.p) {
      const up = b.p > a.p;
      const by = pct(Math.abs(b.p / a.p - 1));
      const who = g.key.startsWith("new-") ? `the dealer's price ${up ? "rose" : "fell"} ${by} (it moves monthly with its orders and stock)` : g.key.startsWith("lot-") ? `the used lot's price ${up ? "rose" : "fell"} ${by}` : `its asking price ${up ? "rose" : "fell"} ${by}`;
      causes.push({ fd: priceFd, text: who });
    }
    if (a.s !== null && b.s !== null && Math.abs(b.s - a.s) >= 0.005) {
      const why: string[] = [];
      if (Math.abs(b.cr - a.cr) >= 0.005) why.push(b.cr > a.cr ? "your credit got worse" : "your credit got better");
      if (a.nb >= 0.005 && b.nb < 0.005) why.push("the extra for being a new business went away");
      if (a.nb < 0.005 && b.nb >= 0.005) why.push("an extra for being a new business was added");
      if (Math.abs(b.ag + b.mi - (a.ag + a.mi)) >= 0.005) why.push("the truck got older");
      causes.push({ fd: shareFd, text: `your down payment went from ${pct(a.s)} to ${pct(b.s)}${why.length ? ` as ${why.join(" and ")}` : ""}` });
    }
    if (Math.abs(taxFd) >= 0.5) causes.push({ fd: taxFd, text: a.nw && !b.nw ? "you've used your first truck's break on the new equipment tax" : "the new equipment tax changed" });
    if (!causes.length) causes.push({ fd: delta, text: "its taxes and the loan stake changed along with it" });
  }
  causes.sort((x, y) => Math.abs(y.fd) - Math.abs(x.fd));
  return { sinceDay: then.day, deltaFd: delta, causes: causes.filter((x) => Math.abs(x.fd) >= 0.5) };
}

/** The move in one line: "Up 21,660 FD since Jan 13: the dealer's price rose 8% … (+15,100); …". */
export function goalMoveLine(m: { sinceDay: number; deltaFd: number; causes: GoalCause[] }): string {
  const sign = (x: number) => `${x >= 0 ? "+" : "−"}${fdFull(Math.abs(x))}`;
  const parts = m.causes.map((x) => (m.causes.length > 1 ? `${x.text} (${sign(x.fd)})` : x.text));
  return `${m.deltaFd > 0 ? "Up" : "Down"} ${fdFull(Math.abs(m.deltaFd))} FD since ${shortDate(m.sinceDay)}: ${parts.join("; ")}.`;
}

/**
 * How fast a truck goal moved over the last `days` (the pace's own window), FD a week: positive when it moved away. Null
 * without a mark that far back.
 */
export function goalDrift(w: World, c: Company, g: Goal, days: number): number | null {
  if (!g.need || days < 7) return null;
  const then = goalThen(w, c, g.key, days);
  if (!then) return null;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  return ((g.need.grossFd - then.snap.g) / Math.max(1, today - then.day)) * 7;
}

/** The totals at a day's start: exact at a mark, else between the two nearest points. */
function cumAt(pts: Cum[], day: number): Cum {
  let lo: Cum | null = null;
  let hi: Cum | null = null;
  for (const p of pts) {
    if (p.day <= day && (!lo || p.day >= lo.day)) lo = p;
    if (p.day >= day && (!hi || p.day <= hi.day)) hi = p;
  }
  if (!lo) return hi ?? { day, inFd: 0, outFd: 0 };
  if (!hi || hi.day === lo.day) return lo;
  const k = (day - lo.day) / (hi.day - lo.day);
  return { day, inFd: lo.inFd + k * (hi.inFd - lo.inFd), outFd: lo.outFd + k * (hi.outFd - lo.outFd) };
}

const pointsOf = (w: World, c: Company): Cum[] => [...bookPoints(w, c), ...(MARKS.get(w)?.by.get(c.id) ?? [])];

/** This week so far (the week the weekly check closes: days 0 to 6, 7 to 13, ...), in and out. Null before the books begin. */
export function weekSoFar(w: World, c: Company): { inFd: number; outFd: number } | null {
  const pts = pointsOf(w, c);
  if (!pts.length) return null;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const now = cumAt(pts, w.t / w.cfg.time.gameMinutesPerDay);
  const start = cumAt(pts, today - (today % 7));
  return { inFd: Math.max(0, now.inFd - start.inFd), outFd: Math.max(0, now.outFd - start.outFd) };
}

/**
 * In and out over the days [fromDay, toDay), counted as weekSoFar counts them (toDay past now reads to now): a week already
 * closed, read after its close. Null before the books begin.
 */
export function flowsBetween(w: World, c: Company, fromDay: number, toDay: number): { inFd: number; outFd: number } | null {
  const pts = pointsOf(w, c);
  if (!pts.length) return null;
  const a = cumAt(pts, fromDay);
  const b = cumAt(pts, Math.min(toDay, w.t / w.cfg.time.gameMinutesPerDay));
  return { inFd: Math.max(0, b.inFd - a.inFd), outFd: Math.max(0, b.outFd - a.outFd) };
}

/** What the company kept a week over the last four weeks (fewer for a young one); null under a week of books. */
export function pace(w: World, c: Company): { perWeekFd: number; weeks: number } | null {
  const pts = pointsOf(w, c);
  if (!pts.length) return null;
  const nowDay = w.t / w.cfg.time.gameMinutesPerDay;
  const first = Math.min(...pts.map((p) => p.day), c.createdDay);
  const span = Math.min(28, nowDay - Math.max(first, c.createdDay));
  if (span < 7) return null;
  const now = cumAt(pts, nowDay);
  const then = cumAt(pts, nowDay - span);
  const kept = now.inFd - now.outFd - (then.inFd - then.outFd);
  return { perWeekFd: (kept / span) * 7, weeks: Math.round(span / 7) };
}

/** The biggest cost line in the open month and the month before it, with its FD a week. */
export function biggestCost(w: World, c: Company): { name: string; perWeekFd: number } | null {
  const open = openMonth(w, c);
  if (!open) return null;
  const last = closedMonths(w, c)[0];
  const nowDay = w.t / w.cfg.time.gameMinutesPerDay;
  const days = Math.max(1, nowDay - (last ? last.fromDay : open.fromDay));
  let best: { line: string; fd: number } | null = null;
  for (const k of SPENT) {
    const fd = -((open.flows[k] ?? 0) + (last?.flows[k] ?? 0));
    if (fd > 0.5 && (!best || fd > best.fd)) best = { line: k, fd };
  }
  return best ? { name: MONTH.row[best.line as keyof typeof MONTH.row] ?? best.line, perWeekFd: (best.fd / days) * 7 } : null;
}

/** A goal on Money: a truck to buy, a yard to hold more, or the stake for the next tier of trucks. */
export interface Goal {
  key: string;
  kind: "truck" | "yard" | "stake";
  name: string;
  /** A small line under the name: where it is, its miles, when it's ready. */
  sub: string;
  eq: Equipment | null;
  used: boolean;
  priceFd: number;
  /** What it takes in all and what the company has toward it (cash, and the hold toward its own truck where it counts). */
  ofFd: number;
  haveFd: number;
  /** The parts of ofFd, in order, and what counts toward it. */
  parts: [string, number][];
  /** The Dealer's row id for a truck; the tab for the rest. */
  open: string | null;
  tab: "market" | "business" | "finance";
  /** A truck's figure with its engine parts (figures.ts truckNeed), for what moved it; null for a yard or the stake. */
  need?: TruckNeed;
  /** A truck at or over guide.soundCondition. */
  sound?: boolean;
}

const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const keyOf = (x: ShownTruck): string => x.open;

/** What a goal still needs: a truck's to the cent, 0 exactly when the company can buy it now (figures.ts truckNeed). */
export const leftOf = (g: Goal): number => g.need?.shortFd ?? Math.max(0, g.ofFd - g.haveFd);
/** The same in whole FD, as the screens say it (figures.ts TruckNeed.toGoFd). */
export const toGoOf = (g: Goal): number => g.need?.toGoFd ?? wholeUp(leftOf(g));
/** "X of Y FD": what the company has and what the goal takes, the first rounded down and the second up while it is short. */
export const ofGoal = (g: Goal, short: boolean): [string, string] => {
  const have = Math.min(g.haveFd, g.ofFd);
  return short ? [fdDown(have), fdUp(g.ofFd)] : [fdFull(have), fdFull(g.ofFd)];
};

export function truckGoal(w: World, c: Company, x: ShownTruck, replacing: boolean): Goal {
  // The one figure (figures.ts truckNeed): what the truck takes at signing, by its parts; the cushion is advice beside it.
  const tn = truckNeed(w, c, x, replacing);
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const tier = TIER_NAME[x.spec.tier];
  const trailer = TRAILER_NAME[x.spec.trailer].toLowerCase();
  const miles = `${Math.round(x.spec.odometer / 1000)}k mi`;
  const sub =
    x.route === "new"
      ? x.arrivesDay > today
        ? `New · ready ${shortDate(x.arrivesDay)}`
        : "New"
      : x.route === "lot"
        ? `Used lot · ${miles} · ${pct(condition(w.cfg, x.spec))}`
        : `${x.place !== null ? truckPlace(w, x.place) : "Used"} · ${miles} · ${pct(condition(w.cfg, x.spec))}`;
  return { key: keyOf(x), kind: "truck", name: `${x.route === "new" ? "New" : "Used"} ${tier} · ${trailer}`, sub, eq: x.spec.trailer, used: x.route !== "new", priceFd: x.price, ofFd: tn.grossFd, haveFd: Math.max(0, cashOf(w, c)) + tn.depositFd, parts: tn.parts, open: x.open, tab: "market", need: tn, sound: condition(w.cfg, x.spec) >= w.cfg.guide.soundCondition - 1e-9 };
}

/**
 * The trucks the player may aim for (every truck the Dealer shows, cheapest first) and the default: the first-truck card's
 * own pick (figures.ts soundPick), so the card and Money price one truck.
 */
export function truckChoices(w: World, c: Company): { all: Goal[]; pick: Goal | null } {
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const own: Equipment = fleet[0]?.trailer ?? "van";
  const replacing = fleet.some((t) => t.lease === "npc");
  const shown = shownTrucks(w, c, own, replacing).sort((a, b) => a.price - b.price || a.arrivesDay - b.arrivesDay);
  const all = shown.map((x) => truckGoal(w, c, x, replacing));
  const best = soundPick(w, c, shown, own, replacing);
  return { all, pick: best ? all[shown.indexOf(best)]! : (all[0] ?? null) };
}

/** Past the trucks the yard holds: the next yard, or the stake the next tier of trucks needs, where the page knows its price. */
export function afterTrucks(w: World, c: Company): Goal | null {
  const cash = Math.max(0, cashOf(w, c));
  const cat = w.cfg.token.catalogue;
  if (cat.enabled && c.yard !== "large" && yardTrucks(w, c) <= truckCap(w, c)) {
    const item = c.yard === "none" ? "yardSmall" : "yardLarge";
    // The Business screen's own figure (yardstep.ts): the price, its sales tax and the bond still due, as the engine charges.
    const y = yardOption(w, c, item)!;
    const parts: [string, number][] = [["Price", y.priceFd], ...(y.taxFd > 0.5 ? ([["Sales tax", y.taxFd]] as [string, number][]) : []), ["Bond", y.bondFd]];
    return { key: item, kind: "yard", name: item === "yardSmall" ? "A small yard" : "A large yard", sub: `Room for ${cat.items[item].trucks} trucks`, eq: null, used: false, priceFd: y.priceFd, ofFd: y.totalFd, haveFd: cash, parts, open: null, tab: "business" };
  }
  const tier = nextTruckTier(w, c);
  if (tier) {
    const need = Math.max(0, tier.stake - c.stakedFd);
    return { key: "stake", kind: "stake", name: `Room for ${tier.trucks} trucks`, sub: `Stake ${fdFull(tier.stake)} FD total`, eq: null, used: false, priceFd: need, ofFd: need, haveFd: cash, parts: [["Still to stake", need]], open: null, tab: "finance" };
  }
  return null;
}

/** The device's kept choice of truck, per company in its world (scope: state.ts markKey). */
const KEY = "lanes.nexttruck.v1";
export function storedChoice(scope: string): string | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
    return typeof all[scope] === "string" ? all[scope]! : null;
  } catch {
    return null;
  }
}
export function storeChoice(scope: string, key: string | null): void {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, string>;
    if (key) all[scope] = key;
    else delete all[scope];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the default stands */
  }
}

/** Money's goal now: a truck already ordered (its day), the chosen truck or the default, or what comes after the trucks. */
export function nextGoal(w: World, c: Company, chosen: string | null): { goal: Goal | null; choices: Goal[]; chosen: boolean; ordered: { dueDay: number; due: boolean } | null } {
  const ordered = orderedFirstTruck(w, c);
  if (ordered) return { goal: null, choices: [], chosen: false, ordered };
  const running = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length + tractorOrdersOf(w, c.id).length;
  const leased = (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  if (!leased && running >= truckCap(w, c)) return { goal: afterTrucks(w, c), choices: [], chosen: false, ordered: null };
  const { all, pick } = truckChoices(w, c);
  const mine = chosen ? all.find((g) => g.key === chosen) : undefined;
  return { goal: mine ?? pick, choices: all, chosen: Boolean(mine), ordered: null };
}

/**
 * The nearest thing that would bring a truck goal closer, where the page can know one: a sound truck for the same freight
 * that takes less to find (a used one, mostly), with what it takes and what's still to find. Null with none.
 */
export function nearerGoal(w: World, c: Company, g: Goal): Goal | null {
  if (g.kind !== "truck") return null;
  const left = leftOf(g);
  let best: Goal | null = null;
  for (const x of truckChoices(w, c).all) {
    if (x.key === g.key || !x.sound || x.eq !== g.eq) continue;
    const l = leftOf(x);
    if (l < left * 0.9 - 0.5 && (!best || l < leftOf(best))) best = x;
  }
  return best;
}

/**
 * The gap to the next truck, as every screen says it: what the default goal (the first-truck card's own pick, Money's
 * unless the player aims elsewhere) still needs, and the goal. Null with no truck for sale.
 */
export function goalGap(w: World, c: Company): { gapFd: number; toGoFd: number; goal: Goal } | null {
  const g = truckChoices(w, c).pick;
  return g ? { gapFd: leftOf(g), toGoFd: toGoOf(g), goal: g } : null;
}

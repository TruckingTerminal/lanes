import type { Equipment } from "@lanes/config";
import { companyAccount, condition, nextTruckTier, ordersOf, truckCap, yardTrucks, type Company, type World } from "@lanes/engine";
import { afterHour, closedMonths, EARNED, keepNote, openMonth, SPENT, type BookLine } from "./books.js";
import { buyPlan } from "./finance.js";
import { buyingNew, cushion, orderedFirstTruck, shownTrucks, truckPlace, type ShownTruck } from "./figures.js";
import { fdFull, pct, shortDate, TIER_NAME, TRAILER_NAME } from "./format.js";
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

/** Each human company's totals at the start of each day, the last 40 days (an hour hook, so a reload's replay rebuilds them). */
const MARKS = new WeakMap<World, { day: number; by: Map<number, Cum[]> }>();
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
  }
});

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
}

const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const keyOf = (x: ShownTruck): string => x.open;

export function truckGoal(w: World, c: Company, x: ShownTruck, replacing: boolean): Goal {
  const plan = buyPlan(w, c, x.price, replacing, x.col, buyingNew(w, x.route, x.spec, x.price));
  const loan = plan.loan && !plan.cashOnly ? plan.loan : null;
  // costs.newEquipmentTax: its own row, or why this truck owes none; written into the loan it isn't cash now, and its row
  // is the down payment's.
  const q = plan.newTax;
  const inLoan = loan !== null && loan.taxInFd > 0.5;
  const free = q.tractorWaived === "first" ? "none on your first" : q.tractorWaived === "scrap" ? "less what your scrap covers" : null;
  const newTax: [string, number][] = inLoan ? [] : q.totalFd > 0.5 || free ? [[free ? `New equipment tax, ${free}` : "New equipment tax", q.totalFd]] : [];
  const hold = w.cfg.guide.gapCushionWeeks * cushion(w, c).avgWeeklyFd;
  const parts: [string, number][] = loan
    ? [
        [`Down payment (${pct(loan.down / Math.max(1, x.price + loan.taxInFd))}${inLoan ? " of the price and the new equipment tax" : ""})`, loan.down],
        ["The lender's stake", loan.stake],
        ["Sales tax", plan.tax],
        ...newTax,
      ]
    : [
        ["Price, in cash", x.price],
        ["Sales tax", plan.tax],
        ...newTax,
      ];
  if (hold >= 0.5) parts.push([`${w.cfg.guide.gapCushionWeeks} weeks of your costs, kept back`, hold]);
  const ofFd = parts.reduce((s, p) => s + p[1], 0);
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
  return { key: keyOf(x), kind: "truck", name: `${x.route === "new" ? "New" : "Used"} ${tier} · ${trailer}`, sub, eq: x.spec.trailer, used: x.route !== "new", priceFd: x.price, ofFd, haveFd: Math.max(0, cashOf(w, c)) + plan.deposit, parts, open: x.open, tab: "market" };
}

/**
 * The trucks the player may aim for (every truck the Dealer shows, cheapest first) and the default: the cheapest sound
 * truck for the company's own freight that stays for sale (a listing only while the company could buy it today), as
 * the Dealer's first-truck card picks.
 */
export function truckChoices(w: World, c: Company): { all: Goal[]; pick: Goal | null } {
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const own: Equipment = fleet[0]?.trailer ?? "van";
  const replacing = fleet.some((t) => t.lease === "npc");
  const shown = shownTrucks(w, c, own, replacing).sort((a, b) => a.price - b.price || a.arrivesDay - b.arrivesDay);
  const all = shown.map((x) => truckGoal(w, c, x, replacing));
  const sound = w.cfg.guide.soundCondition;
  const ok = shown.filter((x) => x.spec.trailer === own && condition(w.cfg, x.spec) >= sound - 1e-9);
  const ready = (x: ShownTruck) => {
    const g = all[shown.indexOf(x)]!;
    return g.haveFd >= g.ofFd - 0.5;
  };
  const stable = ok.find((x) => x.route !== "listing");
  const best = ok[0] && ok[0].route === "listing" && !ready(ok[0]) && stable ? stable : ok[0];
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
    return { key: "stake", kind: "stake", name: `Room for ${tier.trucks} trucks`, sub: `Stake ${fdFull(tier.stake)} FD in all`, eq: null, used: false, priceFd: need, ofFd: need, haveFd: cash, parts: [["Still to stake", need]], open: null, tab: "finance" };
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
  const running = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length + ordersOf(w, c.id).length;
  const leased = (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  if (!leased && running >= truckCap(w, c)) return { goal: afterTrucks(w, c), choices: [], chosen: false, ordered: null };
  const { all, pick } = truckChoices(w, c);
  const mine = chosen ? all.find((g) => g.key === chosen) : undefined;
  return { goal: mine ?? pick, choices: all, chosen: Boolean(mine), ordered: null };
}

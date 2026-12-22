import { crewed, dayOf, dispatchLogOf, driverFatigue, freeOf, handReachMi, hubMiles, nextLookT, resting, roundT, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { actsApplied } from "./actsapplied.js";
import { oddsAt, type Odds } from "./bidrail.js";
import { boardRows, marketHeat, rateShown, type BoardRow } from "./board.js";
import { BIDRAIL } from "./copy-bid.js";
import { CALL } from "./copy-call.js";
import { LEAVES } from "./copy-leaves.js";
import { PENDING } from "./copy-pending.js";
import { fdFull, profitSigned } from "./format.js";
import { bidsNow, daysOffOrdered, homeRunLine, homeRunPlan, limitsShown, lookLine, nextBidLine, nextLookHH, nextLookLine, nextMarkLine, nextTakes, nextThree, otherBidsBest, placeWithState, slotOpen, wouldBidOf, wouldBookOf, type NextCard } from "./limitsui.js";
import { satShown, satWords } from "./leaves.js";
import { IDLE_ALERT_HOURS, truckDayCostFd } from "./logic.js";
import { worldMark } from "./onboard.js";
import { lastLoads } from "./payday.js";
import { emptyRun } from "./rolling.js";
import { homeDaysOf, noLoadHours } from "./sitsui.js";
import { bumpData, S, toast } from "./state.js";
import { kindInView } from "./companies.js";
import { firstLoadLocked } from "./tutorial.js";
import { truckNumber } from "./trucknos.js";
import { atHomeMarket, whenAt } from "./windowsui.js";

/**
 * Your call: one decision a round window for the company, shown beside what the dispatcher will do (ui/YourCall.tsx). A
 * window runs from one board round to the next. The first call that qualifies in it is frozen for the window (its kind,
 * truck and loads), its figures read live; when it stops qualifying it folds to one line and never comes back as another
 * call in the same window. Every figure is a function's the truck card and the board already show: the board row's profit,
 * the engine's look and bid (limitsui.ts), the run home (rolling.ts emptyRun) and the odds (bidrail.ts).
 */

export type CallKind = "home" | "two";
export type DKind = "book" | "bid" | "wait" | "ordered";
export type YKind = "mark" | "warm" | "same" | "bid" | "home";
export type Answer = "book" | "bid" | "home" | "leave";

/** A call's identity, frozen for its window: the kind, the truck, the dispatcher's load and yours, and the bid's odds. */
export interface Call {
  kind: CallKind;
  truckId: number;
  d: { kind: DKind; loadId: number | null; odds: Odds | null };
  y: { kind: YKind; loadId: number | null };
  stake: number;
}

/** One half of the slip, as it reads now. */
export interface Side {
  fig: number;
  /** The big figure in words: a profit (profitSigned) or a cost ("−" and fdFull). */
  figText: string;
  /** Beside the figure: "if it wins", "a day", or none. */
  unit: string | null;
  lines: string[];
  /** Said apart, in the warning colour: a limit your road breaks (nextMarkLine); where the dispatcher's load ends, a place the company's trucks sat a day or more. */
  warn: string | null;
}

/** A call as it reads now: its sides, deadline and context. */
export interface LiveCall {
  call: Call;
  due: number;
  context: string;
  d: Side & { why: string | null };
  y: Side;
  stake: number;
  /** The truck's driver is tired (logic.tsx tiredTrucks' test): the slip stands for the tired card. */
  tired: boolean;
  /** For the buttons: Book it's board row, the bid's load and rate, the days off. */
  row: BoardRow | null;
  bidRate: number | null;
  days: number;
  lane: string | null;
}

/** The ink a landed answer stamps with, or the dispatcher's tick for Leave it. */
export type Mark = "booked" | "bidIn" | "home" | "tick";

export type CallView =
  | { kind: "live"; live: LiveCall }
  /** An answer landing: the stamp on the chosen half, the other dimmed, before the slip folds. */
  | { kind: "landed"; live: LiveCall; mark: Mark; line: string }
  | { kind: "fold"; line: string };

// --- The device's memory: lanes.calls.v1 --------------------------------------------------------------------------------

/**
 * What this device keeps of the calls, per company in its world (onboard.ts worldMark): K1's run of Leaves, the day K1 went
 * quiet, each truck's last K2 Leave (its day and the driver's fatigue), the last eight answers, and the run of paused calls
 * left or let go.
 */
export interface CallMem {
  k1Leaves: number;
  quietDay: number | null;
  k2: Record<string, { day: number; fatigue: number }>;
  answers: { win: number; kind: CallKind; truckId: number; how: Answer }[];
  pauseRun: number;
}
export const CALLS_KEY = "lanes.calls.v1";
export const freshMem = (): CallMem => ({ k1Leaves: 0, quietDay: null, k2: {}, answers: [], pauseRun: 0 });
/** Kept windows and scopes. */
export const CALLS_KEPT = 8;
const scopeOf = (w: World, c: Company): string => worldMark(w, c, "calls");
/** Without storage (a blocked browser, a test), this page's own copy. */
const fallback = new Map<string, string>();
function readAll(): Record<string, CallMem> {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(CALLS_KEY) : (fallback.get(CALLS_KEY) ?? null);
    const all = JSON.parse(raw ?? "{}") as Record<string, CallMem>;
    return all && typeof all === "object" ? all : {};
  } catch {
    return {};
  }
}
function writeAll(all: Record<string, CallMem>): void {
  const text = JSON.stringify(all);
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(CALLS_KEY, text);
    else fallback.set(CALLS_KEY, text);
  } catch {
    fallback.set(CALLS_KEY, text);
  }
}
const num = (x: unknown, d: number): number => (typeof x === "number" && Number.isFinite(x) ? x : d);
/** The company's memory on this device, or a fresh one. */
export function deviceMem(w: World, c: Company): CallMem {
  const m = readAll()[scopeOf(w, c)];
  if (!m || typeof m !== "object") return freshMem();
  return { k1Leaves: num(m.k1Leaves, 0), quietDay: typeof m.quietDay === "number" ? m.quietDay : null, k2: m.k2 && typeof m.k2 === "object" ? m.k2 : {}, answers: Array.isArray(m.answers) ? m.answers : [], pauseRun: num(m.pauseRun, 0) };
}
/** Keeps it, pruned: the last eight answers, K2 Leaves of the last four days (eight windows), the last eight companies. */
export function keepMem(w: World, c: Company, m: CallMem): void {
  const today = dayOf(w.t, w.cfg);
  const k2: CallMem["k2"] = {};
  for (const [id, x] of Object.entries(m.k2)) if (x.day >= today - CALLS_KEPT / 2) k2[id] = x;
  const all = readAll();
  const scope = scopeOf(w, c);
  delete all[scope];
  all[scope] = { ...m, k2, answers: m.answers.slice(-CALLS_KEPT) };
  const scopes = Object.keys(all);
  for (const s of scopes.slice(0, Math.max(0, scopes.length - CALLS_KEPT))) delete all[s];
  writeAll(all);
}

// --- The gate -----------------------------------------------------------------------------------------------------------

/** The company may get a call: a person's carrier, the dispatcher's limits shown, the first load's lock lifted, bidding. */
export function companyOpen(w: World, c: Company): boolean {
  return c.role === "carrier" && c.human && limitsShown(w) && !firstLoadLocked(w, c) && bidsNow(w, c);
}
/**
 * The truck may get a call: its slot open and nothing booked ahead, no hand bid standing, not parked or listed, not on days
 * off, not idle a day or more (the idle card's Ways out from 24 h, the sat card from 48 h), and free now or before the round.
 */
export function truckOpen(w: World, c: Company, t: Truck): boolean {
  if (t.companyId !== c.id || t.status === "parked" || t.status === "listed" || t.status === "retired") return false;
  if (!slotOpen(w, t) || t.nextLoadId !== undefined || w.manualBids.has(t.id) || resting(w, t)) return false;
  if (t.status === "idle" && (noLoadHours(w, t) ?? 0) >= IDLE_ALERT_HOURS) return false;
  const free = freeOf(w, t);
  return free.why === null && free.run.t <= roundT(w, w.round + 1);
}

/**
 * A call is frozen only for a truck that will still be under the idle card's 24 hours at the round: one that would pass them
 * inside the window goes to the idle card's Ways out instead, and no call stands for it half a window.
 */
export function freezeOpen(w: World, c: Company, t: Truck): boolean {
  if (!truckOpen(w, c, t)) return false;
  if (t.status !== "idle") return true;
  return (noLoadHours(w, t) ?? 0) + (roundT(w, w.round + 1) - w.t) / 60 < IDLE_ALERT_HOURS;
}

// --- The roads ------------------------------------------------------------------------------------------------------------

const laneOf = (w: World, l: Load): string => `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`;
const rowOf = (w: World, c: Company, t: Truck, id: number): BoardRow | null => boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "", id })[0] ?? null;
const cardOf = (w: World, c: Company, t: Truck, id: number): NextCard | null => nextThree(w, c, t).find((x) => x.row.l.id === id) ?? null;
const cost = (x: number): string => `−${fdFull(Math.abs(x))}`;
/** Odds in tenths, as BIDRAIL.odds says them. */
const tenths = (o: Odds): number => Math.round((10 * o.won) / o.n);
/** The first driver's words: null for the owner (you, yourself). */
const whoOf = (w: World, t: Truck): string | null => {
  const d = w.staff[t.driverId - 1];
  return !d || d.owner ? null : d.name;
};
/** The tired test of logic.tsx tiredTrucks, on the world's own fatigue figures. */
export function tiredOf(w: World, t: Truck): boolean {
  const d = w.staff[t.driverId - 1];
  if (!d || !crewed(t) || resting(w, t)) return false;
  return driverFatigue(w, t) >= w.cfg.fatigue.tiredAt || d.awayDays >= w.cfg.fatigue.roadDays;
}

type DRoad =
  | { kind: "book"; loadId: number; at: number; rate: number; fig: number }
  | { kind: "bid"; loadId: number; at: number; rate: number; rateWords: string; fig: number }
  | { kind: "wait"; at: number; fig: number };

/**
 * What the dispatcher does before the round, in this order: the look books a load before or at the round (wouldBookOf);
 * else its best bid at the round (wouldBidOf, the one otherBidsBest names); else it places nothing. `want`: a frozen road,
 * read only as that kind and load (null where the dispatcher no longer does it).
 */
function dRoad(w: World, c: Company, t: Truck, want: Call["d"] | null = null): DRoad | null {
  const next = roundT(w, w.round + 1);
  const look = wouldBookOf(w, c, t);
  if (look && look.lookT <= next) {
    if (want && (want.kind !== "book" || want.loadId !== look.loadId)) return null;
    const row = rowOf(w, c, t, look.loadId);
    return row ? { kind: "book", loadId: look.loadId, at: look.lookT, rate: look.bookNow, fig: row.profitBook } : null;
  }
  const ans = wouldBidOf(w, c, t);
  if (!ans || ans.skip !== null) return null;
  if (ans.bids.length > 0) {
    if (want && want.kind !== "bid") return null;
    const pick = want ? ans.bids.filter((b) => b.loadId === want.loadId) : ans.bids;
    const top = pick.length ? otherBidsBest(w, c, t, { ...ans, bids: pick }).top : null;
    const b = top ? pick.find((x) => x.loadId === top.loadId) : undefined;
    return top && b ? { kind: "bid", loadId: top.loadId, at: ans.roundT, rate: b.rate, rateWords: top.rate, fig: top.profitFd } : null;
  }
  if (want && want.kind !== "wait") return null;
  const at = nextLookHH(w, c, ans) !== null ? Math.min(nextLookT(w, c), ans.roundT) : ans.roundT;
  return { kind: "wait", at, fig: -truckDayCostFd(w, c, t) };
}

type YRoad = { kind: Exclude<YKind, "home">; loadId: number; fig: number; card: NextCard | null; row: BoardRow };

/** Whether a load is outside the hand bid's reach (the Next load card's own test). */
const bidOut = (w: World, c: Company, t: Truck, l: Load): boolean => !w.cfg.board.bidReachFromTown && hubMiles(w, t.hub, l.origin) > handReachMi(w, c, t);

/**
 * Your road beside the dispatcher's, from the truck's next three (nextThree), the first that qualifies: Book now past a
 * limit, for at least 75 more than the dispatcher's figure (or any, where it places nothing); Book now ending where loads
 * are warmer, for less; the dispatcher's own bid's load at Book now, when the odds are 6 in 10 or under or too few to say;
 * a bid by hand where the dispatcher places nothing. Never one that loses money, and never the dispatcher's own load but
 * the same load's Book now.
 */
function yRoad(w: World, c: Company, t: Truck, d: DRoad, odds: Odds | null): YRoad | null {
  const cards = nextThree(w, c, t);
  const dLoad = d.kind === "wait" ? null : d.loadId;
  const dFig = d.fig;
  for (const x of cards) {
    const m = x.mark;
    if (!m || (m.kind !== "region" && m.kind !== "empty" && m.kind !== "floor")) continue;
    if (x.row.l.id === dLoad || !(x.netFd > 0)) continue;
    if (d.kind !== "wait" && x.netFd < dFig + 75) continue;
    return { kind: "mark", loadId: x.row.l.id, fig: x.netFd, card: x, row: x.row };
  }
  if (d.kind !== "wait") {
    const dl = w.loads.get(d.loadId);
    const h = dl ? marketHeat(w, dl.dest, dl.equipment) : 1;
    if (h < 0.8)
      for (const x of cards) {
        if (x.mark || x.row.l.id === dLoad || !(x.netFd > 0)) continue;
        if (x.outRatio < h + 0.3 || x.netFd < 0.5 * Math.max(dFig, 0) || !(x.netFd < dFig)) continue;
        return { kind: "warm", loadId: x.row.l.id, fig: x.netFd, card: x, row: x.row };
      }
  }
  if (d.kind === "bid" && (odds === null || tenths(odds) <= 6)) {
    const row = rowOf(w, c, t, d.loadId);
    if (row && !row.block && row.l.status === "open" && row.l.bookNow > 0 && row.dh <= handReachMi(w, c, t) && row.profitBook > 0 && row.profitBook < dFig) return { kind: "same", loadId: d.loadId, fig: row.profitBook, card: cardOf(w, c, t, d.loadId), row };
  }
  if (d.kind === "wait")
    for (const x of cards) {
      const r = x.row;
      if (x.bid !== null || r.suggest === null || r.profitSuggest === null || !(r.profitSuggest > 0) || bidOut(w, c, t, r.l)) continue;
      return { kind: "bid", loadId: r.l.id, fig: r.profitSuggest, card: x, row: r };
    }
  return null;
}

/**
 * Whether one side wins on every count, and which: the profit, the certainty (a booking is certain, a bid is not) and, where
 * both roads end somewhere, the loads a truck where it ends (Y.warm and Y.same never may).
 */
export function dominates(w: World, call: Pick<Call, "d" | "y">, dFig: number, yFig: number): "d" | "y" | null {
  const heatOf = (id: number | null): number | null => {
    const l = id === null ? undefined : w.loads.get(id);
    return l ? marketHeat(w, l.dest, l.equipment) : null;
  };
  const dh = heatOf(call.d.loadId);
  const yh = heatOf(call.y.loadId);
  const counts: [number, number][] = [
    [dFig, yFig],
    [call.d.kind === "book" ? 1 : 0, call.y.kind === "bid" ? 0 : 1],
  ];
  if (dh !== null && yh !== null) counts.push([dh, yh]);
  const dWins = counts.every(([a, b]) => a >= b) && counts.some(([a, b]) => a > b);
  const yWins = counts.every(([a, b]) => b >= a) && counts.some(([a, b]) => b > a);
  return dWins ? "d" : yWins ? "y" : null;
}

// --- The chooser ----------------------------------------------------------------------------------------------------------

/** The K2 back-off: one a game day a truck; after a Leave, not until fatigue is up 0.1 or three game days have passed. */
function k2Allowed(w: World, t: Truck, mem: CallMem, k2Day: ReadonlyMap<number, number>): boolean {
  const today = dayOf(w.t, w.cfg);
  if (k2Day.get(t.id) === today) return false;
  const left = mem.k2[String(t.id)];
  return !left || today - left.day >= 3 || driverFatigue(w, t) - left.fatigue >= 0.1 - 1e-9;
}
/** The K1 back-off: after two Leaves in a row, one K1 a game day, from the day after the day it went quiet. */
export const k1Allowed = (w: World, mem: CallMem): boolean => mem.k1Leaves < 2 || mem.quietDay === null || dayOf(w.t, w.cfg) > mem.quietDay;

/** A run home (K2) for an idle truck outside the home radius: days off ordered with the home rule's run planned, or a tired driver with none ordered. */
function homeOf(w: World, c: Company, t: Truck): { call: Call; d: DRoad | null } | null {
  if (t.status !== "idle" || !crewed(t) || resting(w, t) || !w.staff[t.driverId - 1]) return null;
  const ordered = daysOffOrdered(w, t);
  if (ordered) {
    const plan = homeRunPlan(w, c, t);
    if (!plan || plan.job) return null;
  } else if (!tiredOf(w, t) || atHomeMarket(w, c, t)) return null;
  const run = emptyRun(w, t, t.hub, c.homeHub);
  if (run.arriveT === null) return null;
  const d = ordered ? null : dRoad(w, c, t);
  if (!ordered && !d) return null;
  const dFig = ordered ? homeDFig(w, c, t) : d!.fig;
  return { call: { kind: "home", truckId: t.id, d: { kind: ordered ? "ordered" : d!.kind, loadId: d && d.kind !== "wait" ? d.loadId : null, odds: null }, y: { kind: "home", loadId: null }, stake: Math.max(Math.abs(dFig), run.runFd) }, d };
}
/** The run home's own figure with days off ordered: a bid toward home's best profit if it wins, else the run's cost (homeRunPlan's FD, as its line gives it). */
function homeDFig(w: World, c: Company, t: Truck): number {
  const ans = wouldBidOf(w, c, t);
  const top = ans && ans.skip === null && ans.bids.length > 0 ? otherBidsBest(w, c, t, ans).top : null;
  if (top) return top.profitFd;
  const plan = homeRunPlan(w, c, t);
  return plan ? -Number(plan.fd.replace(/[^\d.]/g, "")) : 0;
}

/** Two roads (K1): the dispatcher's and yours, when the stake is at least 100 and neither wins on every count. */
function twoOf(w: World, c: Company, t: Truck): Call | null {
  const d = dRoad(w, c, t);
  if (!d) return null;
  const l = d.kind === "bid" ? w.loads.get(d.loadId) : undefined;
  const odds = l && d.kind === "bid" ? oddsAt(w, l, d.rate) : null;
  const y = yRoad(w, c, t, d, odds);
  if (!y || !(y.fig > 0)) return null;
  const stake = Math.max(Math.abs(d.fig), Math.abs(y.fig));
  if (stake < 100) return null;
  const call: Call = { kind: "two", truckId: t.id, d: { kind: d.kind, loadId: d.kind === "wait" ? null : d.loadId, odds }, y: { kind: y.kind, loadId: y.loadId }, stake };
  if ((y.kind === "warm" || y.kind === "same") && dominates(w, call, d.fig, y.fig) !== null) return null;
  return call;
}

let chooseMemo: { w: World | null; t: number; round: number; acts: number; at: Map<string, Call | null> } = { w: null, t: -1, round: -1, acts: -1, at: new Map() };
/**
 * The call that qualifies now for the company, or null: K2 before K1; among trucks, the largest stake. Pure over the world
 * and this device's memory (`mem`, and `k2Day`, the day each truck last had a K2 frozen); kept for the game minute.
 */
export function chooseCall(w: World, c: Company, mem: CallMem, k2Day: ReadonlyMap<number, number> = new Map()): Call | null {
  if (!companyOpen(w, c)) return null;
  const acts = actsApplied();
  if (chooseMemo.w !== w || chooseMemo.t !== w.t || chooseMemo.round !== w.round || chooseMemo.acts !== acts) chooseMemo = { w, t: w.t, round: w.round, acts, at: new Map() };
  const key = `${c.id}:${c.orders.length}:${JSON.stringify(c.orders)}:${mem.k1Leaves}:${mem.quietDay}:${JSON.stringify(mem.k2)}:${[...k2Day].join(",")}`;
  if (chooseMemo.at.has(key)) return chooseMemo.at.get(key)!;
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => freezeOpen(w, c, t));
  const best = (xs: Call[]): Call | null => xs.sort((a, b) => b.stake - a.stake || a.truckId - b.truckId)[0] ?? null;
  const homes: Call[] = [];
  const twos: Call[] = [];
  const k1 = k1Allowed(w, mem);
  for (const t of trucks) {
    const h = k2Allowed(w, t, mem, k2Day) ? homeOf(w, c, t) : null;
    if (h) homes.push(h.call);
    else if (k1) {
      const x = twoOf(w, c, t);
      if (x) twos.push(x);
    }
  }
  const out = best(homes) ?? best(twos);
  chooseMemo.at.set(key, out);
  return out;
}

// --- A call as it reads now -----------------------------------------------------------------------------------------------

const dEndLine = (w: World, id: number): string | null => {
  const l = w.loads.get(id);
  return l ? CALL.dEnd(placeWithState(w, l.destPlace), marketHeat(w, l.dest, l.equipment).toFixed(1)) : null;
};
/** Where the company's trucks sat a day or more at the load's destination (leaves.ts satShown), in the load sheet's words. */
const dSatLine = (w: World, c: Company, id: number): string | null => {
  const l = w.loads.get(id);
  const sat = l ? satShown(w, c, l.dest) : null;
  return sat ? LEAVES.sheetSat(satWords(w, sat)) : null;
};
/** The bid's odds in the sheet's words, on the odds taken when the call was frozen. */
export function oddsWords(w: World, l: Load, odds: Odds | null): string {
  return odds ? BIDRAIL.odds(odds.won, odds.n, w.net.hubs[l.origin]!.name, odds.third) : BIDRAIL.oddsFew;
}
/** The dispatcher's half of K1 (and of a tired driver's K2) from its road. */
function dSide(w: World, c: Company, t: Truck, d: DRoad, odds: Odds | null): LiveCall["d"] {
  if (d.kind === "book") {
    const l = w.loads.get(d.loadId)!;
    const card = cardOf(w, c, t, d.loadId);
    const why = card ? nextLookLine(w, c, t, card) : lookLine(w, c, t, false);
    return { fig: d.fig, figText: profitSigned(d.fig), unit: null, lines: [CALL.dBook(laneOf(w, l), whenAt(w, d.at), rateShown(l, d.rate)), dEndLine(w, d.loadId)!].filter(Boolean), warn: dSatLine(w, c, d.loadId), why };
  }
  if (d.kind === "bid") {
    const l = w.loads.get(d.loadId)!;
    const card = cardOf(w, c, t, d.loadId);
    const why = card && card.bid ? nextBidLine(w, card) : null;
    return { fig: d.fig, figText: profitSigned(d.fig), unit: CALL.ifWins, lines: [CALL.dBid(d.rateWords, laneOf(w, l), whenAt(w, d.at)), oddsWords(w, l, odds), dEndLine(w, d.loadId)!].filter(Boolean), warn: dSatLine(w, c, d.loadId), why };
  }
  return { fig: d.fig, figText: cost(d.fig), unit: CALL.aDay, lines: [CALL.dWait(whenAt(w, d.at))], warn: null, why: null };
}

/** Your half of K1 from your road. `prev`: the last reading, for words a card no longer in the next three gave. */
function ySide(w: World, c: Company, t: Truck, y: YRoad, d: DRoad, prev: LiveCall | null): Side {
  const l = y.row.l;
  const lane = laneOf(w, l);
  if (y.kind === "mark" || y.kind === "warm") {
    const takes = y.card ? CALL.yYours(nextTakes(y.card)) : (prev?.y.lines[1] ?? null);
    const warn = y.kind === "mark" ? (y.card?.mark ? nextMarkLine(w, c, y.card.mark, t, y.card) : (prev?.y.warn ?? null)) : null;
    const lines = [CALL.yBook(lane, rateShown(l, l.bookNow)), takes, y.kind === "warm" ? CALL.dEnd(placeWithState(w, l.destPlace), marketHeat(w, l.dest, l.equipment).toFixed(1)) : null].filter((x): x is string => x !== null);
    return { fig: y.fig, figText: profitSigned(y.fig), unit: null, lines, warn };
  }
  if (y.kind === "same") return { fig: y.fig, figText: profitSigned(y.fig), unit: null, lines: [CALL.ySame(rateShown(l, l.bookNow)), CALL.ySameYours(fdFull(Math.max(0, d.fig - y.fig)))], warn: null };
  return { fig: y.fig, figText: profitSigned(y.fig), unit: CALL.ifWins, lines: [CALL.yBid(lane, rateShown(l, y.row.suggest!)), CALL.yBidHold(CALL.truck(truckNumber(w, t)))], warn: null };
}

/** The context line: where the truck is free (and when, on a job), or for K2 the driver's days out. */
function contextOf(w: World, t: Truck, home: boolean): string {
  if (home) return CALL.outDays(whoOf(w, t), w.staff[t.driverId - 1]?.awayDays ?? 0);
  const free = freeOf(w, t);
  const truck = CALL.truck(truckNumber(w, t));
  const place = placeWithState(w, free.place);
  return t.status === "idle" ? CALL.freeIn(truck, place) : CALL.freeInAt(truck, place, whenAt(w, free.run.t));
}

/** A frozen call read now, its figures live; null where it no longer stands as frozen (its roads changed or lost money). */
export function liveOf(w: World, c: Company, call: Call, prev: LiveCall | null = null): LiveCall | null {
  const t = w.trucks[call.truckId - 1];
  if (!t || !companyOpen(w, c) || !truckOpen(w, c, t)) return null;
  const next = roundT(w, w.round + 1);
  const tired = tiredOf(w, t);
  if (call.kind === "home") {
    const h = homeOf(w, c, t);
    if (!h || h.call.d.kind !== call.d.kind || (h.d && h.d.kind !== "wait" && h.d.loadId !== call.d.loadId)) return null;
    const run = emptyRun(w, t, t.hub, c.homeHub);
    const days = homeDaysOf(w, c);
    const who = whoOf(w, t);
    const y: Side = { fig: -run.runFd, figText: cost(run.runFd), unit: null, lines: [CALL.sendHome(who, run.mi, whenAt(w, run.arriveT!), days), CALL.homeIdle(whenAt(w, run.arriveT! + days * w.cfg.time.gameMinutesPerDay), fdFull(truckDayCostFd(w, c, t)))], warn: null };
    const f = driverFatigue(w, t);
    const k = w.cfg.fatigue;
    const tiredLine = f >= k.tiredAt ? CALL.tired(Math.round(100 * k.paceLoss * f), (1 + k.crashMult * f).toFixed(1)) : null;
    let d: LiveCall["d"];
    let due = next;
    if (call.d.kind === "ordered") {
      const ans = wouldBidOf(w, c, t);
      const top = ans && ans.skip === null && ans.bids.length > 0 ? otherBidsBest(w, c, t, ans).top : null;
      const line = homeRunLine(w, c, t, ans, false);
      if (!line) return null;
      const fig = homeDFig(w, c, t);
      const plan = homeRunPlan(w, c, t);
      d = { fig, figText: top ? profitSigned(fig) : `−${plan?.fd ?? fdFull(Math.abs(fig))}`, unit: top ? CALL.homeBidIf : null, lines: [line], warn: null, why: null };
    } else {
      const dr = h.d!;
      const base = dSide(w, c, t, dr, null);
      const lead = dr.kind === "bid" ? CALL.keepsBids(who, whenAt(w, dr.at)) : `${CALL.keeps(who)} ${base.lines[0]}`;
      d = { ...base, lines: [lead, ...(dr.kind === "book" ? base.lines.slice(1) : [])] };
      if (dr.kind !== "bid") due = Math.min(due, dr.at);
    }
    if (tiredLine) d = { ...d, lines: [...d.lines, tiredLine] };
    return { call, due, context: contextOf(w, t, true), d, y, stake: Math.max(Math.abs(d.fig), Math.abs(y.fig)), tired, row: null, bidRate: null, days, lane: null };
  }
  const dr = dRoad(w, c, t, call.d);
  if (!dr) return null;
  const yr = yLive(w, c, t, call.y);
  if (!yr || !(yr.fig > 0)) return null;
  const d = dSide(w, c, t, dr, call.d.odds);
  const y = ySide(w, c, t, yr, dr, prev);
  const due = dr.kind === "bid" ? next : Math.min(dr.at, next);
  return { call, due, context: contextOf(w, t, false), d, y, stake: Math.max(Math.abs(d.fig), Math.abs(y.fig)), tired, row: yr.kind === "bid" ? null : yr.row, bidRate: yr.kind === "bid" ? yr.row.suggest : null, days: homeDaysOf(w, c), lane: laneOf(w, yr.row.l) };
}

/** Your frozen road read now: its load's board row and, where it is still one, its next-three card. */
function yLive(w: World, c: Company, t: Truck, y: Call["y"]): YRoad | null {
  if (y.loadId === null || y.kind === "home") return null;
  const row = rowOf(w, c, t, y.loadId);
  if (!row || row.block || row.l.status !== "open") return null;
  const card = cardOf(w, c, t, y.loadId);
  if (y.kind === "bid") return row.suggest !== null && row.profitSuggest !== null ? { kind: "bid", loadId: y.loadId, fig: row.profitSuggest, card, row } : null;
  return { kind: y.kind, loadId: y.loadId, fig: row.profitBook, card, row };
}

// --- The window's call, kept per world (what this page showed) -----------------------------------------------------------

interface End {
  line: string | null;
  mark: Mark | null;
  /** When the landing began on screen (performance.now()); null until the slip first shows it. */
  at: number | null;
}
interface Rec {
  /** The first window this page saw: no call in it (the call is rebuilt at the next window after a reload). */
  first: number;
  win: number;
  call: Call | null;
  /** The truck's loads when the call was frozen (sitsui.ts jobOf's form). */
  job: string;
  last: LiveCall | null;
  /** The minute and acts the last reading was taken at. */
  lastKey: string;
  end: End | null;
  /** "Open the bid" was pressed on this call. */
  took: boolean;
  k2Day: Map<number, number>;
  pause: { day: number | null; mark: { held: number; win: number; truckId: number } | null; lastSpeed: number; otherHour: number | null; seen: Set<string> };
}
/** The call this page froze per window, and its pauses: what this page showed this sitting. */
const SHOWN_CALLS = new WeakMap<World, Rec>();
function recOf(w: World): Rec {
  let r = SHOWN_CALLS.get(w);
  if (!r) SHOWN_CALLS.set(w, (r = { first: w.round, win: w.round, call: null, job: "", last: null, lastKey: "", end: null, took: false, k2Day: new Map(), pause: { day: null, mark: null, lastSpeed: -1, otherHour: null, seen: new Set() } }));
  if (r.win !== w.round) Object.assign(r, { win: w.round, call: null, job: "", last: null, lastKey: "", end: null, took: false });
  return r;
}
const readKey = (w: World): string => `${w.t}:${actsApplied()}:${S.handLoads.size}`;
const jobKey = (t: Truck): string => `${t.loadId ?? ""}:${t.nextLoadId ?? ""}`;
export const callId = (call: Call, win: number): string => `${win}:${call.kind}:${call.truckId}:${call.d.loadId ?? ""}:${call.y.loadId ?? ""}`;
/** How long an answer's stamp stands before the slip folds to its line. */
export const LAND_MS = 1200;

/** The dispatcher's booking of a load for the truck, from its log: when. */
function bookedAt(w: World, c: Company, truckId: number, loadId: number): number | null {
  const log = dispatchLogOf(w, c.id);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind === "book" && e.truckId === truckId && e.loadId === loadId) return e.t;
  }
  return null;
}

/** Where a frozen call ends now, or null while it stands. */
function endOf(w: World, c: Company, r: Rec, byHand: (id: number) => boolean): End | null {
  const call = r.call!;
  const t = w.trucks[call.truckId - 1];
  if (!t) return { line: null, mark: null, at: null };
  const hand = w.manualBids.get(t.id);
  if (hand) {
    const l = w.loads.get(hand.loadId);
    return { line: l ? CALL.foldBid(hand.rate.toFixed(2), laneOf(w, l), whenAt(w, roundT(w, w.round + 1))) : null, mark: hand.loadId === call.y.loadId ? "bidIn" : null, at: null };
  }
  const had = new Set(r.job.split(":"));
  const got = [t.nextLoadId, t.loadId].find((id): id is number => id !== undefined && id !== null && !had.has(String(id)));
  if (got !== undefined) {
    const l = w.loads.get(got);
    if (!l) return { line: null, mark: null, at: null };
    if (byHand(got)) return got === call.y.loadId && r.last ? { line: CALL.foldBooked(laneOf(w, l), profitSigned(r.last.y.fig)), mark: "booked", at: null } : { line: null, mark: null, at: null };
    const at = bookedAt(w, c, t.id, got);
    return { line: CALL.foldDispatcher(laneOf(w, l), at === null ? null : whenAt(w, at)), mark: null, at: null };
  }
  if (call.kind === "home" && call.d.kind !== "ordered" && (daysOffOrdered(w, t) || (t.status === "repositioning" && t.targetHub === c.homeHub))) return { line: CALL.foldHome(whoOf(w, t)), mark: null, at: null };
  for (const id of [call.y.loadId, call.d.loadId]) {
    if (id === null) continue;
    const l = w.loads.get(id);
    if (l && l.status === "open") continue;
    if (l && l.carrierId === c.id) continue;
    const lane = l ? laneOf(w, l) : (r.last?.lane ?? null);
    return { line: l && l.carrierId !== null ? CALL.foldTaken(laneOf(w, l)) : lane ? PENDING.loadGone(lane, false) : null, mark: null, at: null };
  }
  if (r.last && w.t >= r.last.due) return { line: null, mark: null, at: null };
  return null;
}

/**
 * The window's call as this page shows it, for the company: frozen the first time one qualifies in the window, read live,
 * and once it ends its one line until the round. `shown`: the slip itself is drawing it (an answer's landing starts then).
 * `byHand`: whether the page booked a load by the player's hand (state.ts handLoads).
 */
export function callView(w: World, c: Company, o: { shown?: boolean; now?: number; byHand?: (id: number) => boolean } = {}): CallView | null {
  const r = recOf(w);
  if (w.round === r.first) return null;
  const byHand = o.byHand ?? ((id: number) => S.handLoads.has(id));
  if (!r.call) {
    if (!companyOpen(w, c)) return null;
    const mem = deviceMem(w, c);
    const call = chooseCall(w, c, mem, r.k2Day);
    if (!call) return null;
    const t = w.trucks[call.truckId - 1]!;
    r.call = call;
    r.job = jobKey(t);
    if (call.kind === "home") r.k2Day.set(t.id, dayOf(w.t, w.cfg));
    else if (mem.k1Leaves >= 2) keepMem(w, c, { ...mem, quietDay: dayOf(w.t, w.cfg) });
  }
  if (!r.end) {
    const end = endOf(w, c, r, byHand);
    if (end) r.end = end;
    else if (r.last && r.lastKey === readKey(w)) return { kind: "live", live: r.last };
    else {
      const live = liveOf(w, c, r.call, r.last);
      if (!live) r.end = { line: null, mark: null, at: null };
      else {
        r.last = live;
        r.lastKey = readKey(w);
        return { kind: "live", live };
      }
    }
  }
  const e = r.end!;
  if (e.mark && r.last) {
    const now = o.now ?? (typeof performance !== "undefined" ? performance.now() : Date.now());
    if (e.at === null && o.shown) e.at = now;
    if (e.at === null || now < e.at + LAND_MS) return { kind: "landed", live: r.last, mark: e.mark, line: e.line ?? "" };
  }
  return e.line ? { kind: "fold", line: e.line } : null;
}

/** The live call now, or null. */
export function liveCall(w: World, c: Company): LiveCall | null {
  const v = callView(w, c);
  return v?.kind === "live" ? v.live : null;
}

// --- Answers --------------------------------------------------------------------------------------------------------------

/**
 * The player's answer to the live call: kept on this device (the last eight), the back-offs counted (K1's Leaves, K2's last
 * Leave, the paused calls left), the slip's landing begun, and the held speed put back where this call's own pause still
 * holds the clock (not for "bid": the player resumes once the bid is in). "bid" is a take that leaves the call standing
 * until the bid is placed.
 */
export function answerCall(w: World, c: Company, how: Answer, line: string | null = null): void {
  const r = recOf(w);
  const call = r.call;
  if (!call || r.end) return;
  const mem = deviceMem(w, c);
  const t = w.trucks[call.truckId - 1];
  const paused = r.pause.mark !== null && r.pause.mark.win === r.win && r.pause.mark.truckId === call.truckId;
  if (how === "leave") {
    if (call.kind === "two") {
      mem.k1Leaves++;
      if (mem.k1Leaves >= 2) mem.quietDay = dayOf(w.t, w.cfg);
    } else if (t) mem.k2[String(t.id)] = { day: dayOf(w.t, w.cfg), fatigue: driverFatigue(w, t) };
    if (paused) mem.pauseRun++;
  } else {
    if (call.kind === "two") {
      mem.k1Leaves = 0;
      mem.quietDay = null;
    }
    mem.pauseRun = 0;
  }
  mem.answers = [...mem.answers, { win: r.win, kind: call.kind, truckId: call.truckId, how }].slice(-CALLS_KEPT);
  keepMem(w, c, mem);
  if (how === "bid") r.took = true;
  else r.end = { line: how === "leave" ? CALL.foldLeft : how === "home" && t ? CALL.foldHome(whoOf(w, t)) : line, mark: how === "leave" ? "tick" : how === "home" ? "home" : "booked", at: null };
  if (how !== "bid") restoreHeld(w);
  if (S.game?.w === w) bumpData();
}

// --- The test clock's pause -----------------------------------------------------------------------------------------------

/** The rule for pausing the test clock on a call (pauseForCall), given what it reads. */
export function pauseDue(x: { test: boolean; speed: number; fresh: boolean; hour: number; otherHour: number | null; day: number; pausedDay: number | null; pauseRun: number; home: boolean; stake: number; avg: number }): boolean {
  return x.test && x.speed >= 3 && x.fresh && x.otherHour !== x.hour && x.pausedDay !== x.day && x.pauseRun < 2 && (x.home || x.stake >= x.avg);
}

/** The average profit of the company's last ten loads (payday.ts lastLoads); 0 with none. */
export function lastTenAvg(w: World, c: Company): number {
  const xs = lastLoads(w, c.id, 10);
  return xs.length ? xs.reduce((s, x) => s + x.profitFd, 0) / xs.length : 0;
}

/** Puts the held speed back, where this page's pause for the call still holds the clock. */
function restoreHeld(w: World): void {
  const p = recOf(w).pause;
  if (!p.mark) return;
  if (S.game?.w === w && S.speed === 0) {
    S.speed = p.mark.held;
    p.lastSpeed = S.speed;
  }
  p.mark = null;
}

/**
 * The test clock at a day in six seconds or faster stops for a new call, once a game day: a run home, or two roads with a
 * stake at or over the average of the company's last ten loads. Never in the live world, never in an hour another pause
 * held the clock (pauseForIdle), and not after two paused calls in a row were left to the dispatcher or let run without an
 * answer, until the player takes a call. True when it paused.
 */
export function pauseForCall(): boolean {
  const g = S.game;
  if (!g?.player || g.kind !== "test" || kindInView(g) !== "carrier") return false;
  const c = g.carrier ?? g.player;
  const w = g.w;
  const r = recOf(w);
  const p = r.pause;
  const hour = Math.floor(w.t / 60);
  // The clock let go of this page's pause without an answer: a paused call let run.
  if (p.mark && S.speed !== 0) {
    if (!(r.win === p.mark.win && r.took)) {
      const mem = deviceMem(w, c);
      keepMem(w, c, { ...mem, pauseRun: mem.pauseRun + 1 });
    }
    p.mark = null;
  }
  // Another pause took the clock this hour (pauseForIdle, or the player's own).
  if (S.speed === 0 && p.lastSpeed > 0 && !p.mark) p.otherHour = hour;
  p.lastSpeed = S.speed;
  const live = liveCall(w, c);
  if (!live) return false;
  const id = callId(live.call, r.win);
  const fresh = !p.seen.has(id);
  p.seen.add(id);
  const day = dayOf(w.t, w.cfg);
  const due = pauseDue({ test: true, speed: S.speed, fresh, hour, otherHour: p.otherHour, day, pausedDay: p.day, pauseRun: deviceMem(w, c).pauseRun, home: live.call.kind === "home", stake: live.stake, avg: lastTenAvg(w, c) });
  if (!due) return false;
  p.day = day;
  p.mark = { held: S.speed, win: r.win, truckId: live.call.truckId };
  S.speed = 0;
  p.lastSpeed = 0;
  const t = w.trucks[live.call.truckId - 1]!;
  toast(CALL.pausedToast(CALL.truck(truckNumber(w, t)), placeWithState(w, freeOf(w, t).place), whenAt(w, live.due)));
  bumpData();
  return true;
}

// --- For the page's other screens -----------------------------------------------------------------------------------------

/** The carrier in view and its world, or null (no company, a brokerage in view). */
function inView(): { w: World; c: Company } | null {
  const g = S.game;
  if (!g?.player || kindInView(g) !== "carrier") return null;
  const c = g.carrier ?? g.player;
  return c.role === "carrier" ? { w: g.w, c } : null;
}

/** Whether a live run home stands for the truck: the tired card leaves it out (ui/panels/Fleet.tsx TiredAlerts). */
export function homeCallStands(truckId: number): boolean {
  const x = inView();
  const live = x ? liveCall(x.w, x.c) : null;
  return live !== null && live.call.kind === "home" && live.call.truckId === truckId;
}

/** Whether a live call stands: the Truck tab's dot while another tab is open (ui/Rack.tsx). */
export function callDot(): boolean {
  const x = inView();
  return x !== null && liveCall(x.w, x.c) !== null;
}

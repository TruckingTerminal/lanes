import { companyAccount, EQUIPMENT, isRoundBoundary, lostBidWhy, planIndex, reserveFd, resting, type Company, type GameEvent, type Load, type Receivable, type Truck, type World } from "@lanes/engine";
import { CLEARS_MIN } from "../board.js";
import { afterHour, keepNote, owedBy, owedTo } from "../books.js";
import { isTestWorld } from "../game.js";
import { leaseMinFor, weekBillsFull } from "../ledger.js";
import { limitsShown } from "../limitsui.js";
import { truckBefore } from "../payday.js";
import { payLine, payProfit, payTermsAt, wholeLine } from "../rolling.js";
import { bookedBy } from "../sitsui.js";

/**
 * The recorder: a company's and the market's history, kept with this browser's copy of a world as a page note (books.ts
 * keepNote), read once a game hour (books.ts afterHour) and from the world's events (hear.ts), in play and in every replay
 * alike, so a page that replayed from the first day, one opened from a copy and one that never closed hold the same.
 * Nothing here is written to the world, and nothing is shown yet: readers.ts turns the records into figures.
 *
 * It records in a test world only (game.ts isTestWorld), and from the hour a person's carrier is in it: before the join, in
 * play or in a replay, it does nothing. In the shared world it hears no event and reads no hour, so it keeps no note there
 * and adds nothing to the page's own copy of that world.
 *
 * It keeps only what the player's own screens showed at the time. The market's records hold what an ordinary carrier's
 * board and map show: a load counts as posted once the board shows it (never another company's tender, never a load held
 * for a brokerage's answer), the loads taken and the rate they were taken at as the board's "usually clears near" reads
 * them (spot clears, no tender; a rate only over a day's CLEARS_MIN clears or more, the board's own minimum), who took a
 * load and what it was offered at, loads per truck and the reload index, the trucks a map shows idle, and the listings
 * that left the lot at their last ask. Never a single load's cleared rate or why it won, never another company's tender,
 * never a losing bid of another company, never a bid of a round still open, never another company's cash, never a lot
 * listing's buyer. A company's own records (its bids, loads, truck days, cash, payers) are kept for every person's carrier,
 * as the month books and the pay cards are, and read for that company only: a load's winning rate and why sit in the own
 * bids of the company that bid on it, as its result card showed them, and in the winner's own loads.
 *
 * Every figure is a whole number: FD rounded to the FD, rates a mile in cents, ratios in hundredths, times in game minutes
 * or hours; days are game days (time.gameMinutesPerDay), weeks seven of them, months time.daysPerMonth.
 *
 * - R1 market day: per city and trailer, each game day from the join, quiet ones too (r1Days, then r1Weeks), and the taken
 *   rate by lane (r1Lanes).
 * - R2 clears: each load taken in a round or at Book now, without its rate (r2).
 * - R3 own bids: each bid of the company's, once its round has cleared (Own.bids).
 * - R4 own loads: each load the company delivered, and when its pay came in (Own.loads, then Own.loadMonths).
 * - R5 truck day: per truck each game day, its hours by what it did, miles, fixed costs and where (Own.truckDays, then Own.truckWeeks).
 * - R6 cash day: cash, the Reserve, owed to and owed by at each day's end (Own.cash).
 * - R7 payer week: per payer each game week, how its paper to the company was paid (Own.payers).
 * - R8 the lot: each repossessed or wound-up truck's listing that left the lot, at its last ask (lot).
 */

// --- Caps --------------------------------------------------------------------------------------------------------------

/**
 * R1: daily rows for this many game days, then one row a week. The spec's 365 days of daily rows came to 1.4 MB a copy
 * (about 4 KB a day whatever the world's size: 60 cities × 3 trailers × 8 figures), so the page keeps 120: the 7, 30 and
 * 90 day figures read daily rows, and older days read weeks.
 */
export const R1_DAILY_DAYS = 120;
/** R1: weekly rows kept, two game years. */
export const R1_WEEKS = 104;
/** R1 by lane, R2 and R3: rows for this many game days. */
export const R1_LANE_DAYS = 90;
export const R2_DAYS = 90;
export const R3_DAYS = 90;
/**
 * R4: one row a load for this many game days, then one row a month by truck, driver and who booked. A row whose pay is
 * still to come stays a row; past twice this span it rolls up too, as still held.
 */
export const R4_DAILY_DAYS = 365;
/** R4: monthly rows kept, ten game years at 30 days. */
export const R4_MONTHS = 120;
/** R5: daily rows for this many game days, then one row a week by truck. */
export const R5_DAILY_DAYS = 90;
/** R5: weekly rows kept by truck, about three game years. */
export const R5_WEEKS = 156;
/** R6, R7 and R8 are small and kept for good; these bound them (R6 about 27 game years; R7 and R8 rows). */
export const R6_DAYS = 10_000;
export const R7_ROWS = 20_000;
export const R8_ROWS = 20_000;

// --- Layouts -----------------------------------------------------------------------------------------------------------

/**
 * R1 daily row, per cell (city × trailer, planIndex order): what each of its R1_F numbers is. takenRate is the mean over
 * `rated` loads: all the day's taken loads when there were CLEARS_MIN or more, else none (and takenRate 0).
 */
export const R1 = { posted: 0, taken: 1, lost: 2, postedRate: 3, takenRate: 4, rated: 5, ratio: 6, reload: 7, idle: 8 } as const;
export const R1_F = 9;
/**
 * R1 weekly row: v[0] the days in it, then per cell R1's layout, where posted, taken, lost, rated and idle are the week's
 * sums, the posted rate is a mean weighted by the loads posted and the taken rate one weighted by the loads rated, and loads
 * per truck and the reload index are means over the days.
 */
export const R1W_DAYS = 0;
/** The newest week's sums as days roll into it (working state), per cell: posted, taken, lost, the rates times their loads, rated, ratio, reload, idle. */
const SUM_F = 9;
/** The open day's counts, per cell: posted, taken, lost, the posted rates' sum, the taken rates' sum. */
const ACC_F = 5;
/** R1 by lane (stride RL_F within a day): origin and destination cities, the trailer, the loads taken and their mean rate; only lanes with CLEARS_MIN or more that day. */
export const RL = { o: 0, d: 1, eq: 2, taken: 3, rate: 4 } as const;
export const RL_F = 5;

/** R2 row (stride R2_F within a day): the hour of the day; how 0 round, 1 Book now; the ceiling and Book now in cents a mile; the winner's company id. */
export const R2 = { hour: 0, how: 1, o: 2, d: 3, eq: 4, ceiling: 5, bookNow: 6, winner: 7 } as const;
export const R2_F = 8;
export const HOW = { round: 0, bookNow: 1 } as const;

/** R3 row: result 1 won, 0 lost; winRate −1 when nobody took the load; winner 0 then; why −1 unknown, else LOST_WHY's index; by 0 the owner's own hand, 1 the dispatcher. */
export const R3 = { min: 0, round: 1, truck: 2, load: 3, o: 4, d: 5, eq: 6, rate: 7, result: 8, winRate: 9, winner: 10, why: 11, by: 12, bookNow: 13 } as const;
export const R3_F = 14;
export const LOST_WHY = ["record", "nearer", "home"] as const;

/**
 * R4 row: by 0 the owner's hand, 1 the dispatcher; tender 1 a load tendered to the company; payer the company id of the
 * invoice's payer, 0 an NPC shipper, −1 none (paid at delivery: the pay card names no payer); the cost split as the pay
 * card splits the engine's cost (rolling.ts payLine), fee the quick-pay or factoring fee; paper the invoice's FD (0 with
 * none); owedHeld what the payer held back of it; paid as PAID.
 */
export const R4 = { day: 0, truck: 1, driver: 2, by: 3, payer: 4, load: 5, o: 6, d: 7, eq: 8, loadedMi: 9, emptyMi: 10, gross: 11, fuel: 12, tolls: 13, driverPay: 14, upkeep: 15, lessor: 16, settlement: 17, fee: 18, held: 19, detention: 20, profit: 21, onTime: 22, recv: 23, dueDay: 24, paidDay: 25, paid: 26, draw: 27, tender: 28, paper: 29, owedHeld: 30 } as const;
export const R4_F = 31;
/**
 * R4's paid: 0 waiting; 1 paid; 2 held back by the payer (paidDay when the rest came); 3 what it held lost; 4 still held
 * (or still waiting) when the row rolled up; 5 the paper went to a factor at a restart, not paid to the company.
 */
export const PAID = { waiting: 0, paid: 1, heldBack: 2, lost: 3, stillHeld: 4, sold: 5 } as const;
/** R4 monthly row: sums by month, truck, driver and who booked; stillHeld the loads rolled up with their pay still to come. */
export const R4M = { month: 0, truck: 1, driver: 2, by: 3, loads: 4, gross: 5, fuel: 6, tolls: 7, driverPay: 8, upkeep: 9, lessor: 10, settlement: 11, fee: 12, profit: 13, loadedMi: 14, emptyMi: 15, onTime: 16, stillHeld: 17 } as const;
export const R4M_F = 18;

/** R5 row (stride R5_F within a day): hours loaded, empty, idle, at home, in the shop; miles; fixed costs (FD); the city at the day's end. */
export const R5 = { truck: 0, driver: 1, loaded: 2, empty: 3, idle: 4, home: 5, shop: 6, miles: 7, fixed: 8, hub: 9 } as const;
export const R5_F = 10;
/** R5 weekly row: sums by week and truck over `days` days. */
export const R5W = { week: 0, truck: 1, days: 2, loaded: 3, empty: 4, idle: 5, home: 6, shop: 7, miles: 8, fixed: 9 } as const;
export const R5W_F = 10;

/** R6 row (stride R6_F): cash, the Reserve, owed to the company and owed by it, at the day's end. */
export const R6 = { day: 0, cash: 1, reserve: 2, owedTo: 3, owedBy: 4 } as const;
export const R6_F = 5;

/** R7 row: by the week the paper settled; lateLoads by the week the load was delivered. FD: the paper paid, or what the payer held and lost. */
export const R7 = { week: 0, payer: 1, onTime: 2, onTimeFd: 3, late: 4, lateFd: 5, lost: 6, lostFd: 7, daysSum: 8, lateLoads: 9 } as const;
export const R7_F = 10;

/**
 * R8 row: a listing that left the lot. kind 0 a repossession, 1 a wound-up company's sale; tier, trailer and odometer as the
 * listing showed them when first seen; the day it was listed and the day it was gone; its last ask and its first, as seen.
 */
export const R8 = { listing: 0, kind: 1, tier: 2, trailer: 3, odometer: 4, listedDay: 5, goneDay: 6, lastAsk: 7, firstAsk: 8 } as const;
export const R8_F = 9;
export const TIERS = ["workhorse", "highwayPro", "flagship"] as const;
/** A listing watched on the lot: id, kind, first ask, tier, trailer, odometer, last ask. */
const LW = { id: 0, kind: 1, firstAsk: 2, tier: 3, trailer: 4, odometer: 5, lastAsk: 6 } as const;

// --- The note ----------------------------------------------------------------------------------------------------------

/** A day's rows, flat at the record's stride. */
export interface DayRows {
  day: number;
  v: number[];
}

/** A company's own records. */
export interface Own {
  /** R3 by day of the round. */
  bids: DayRows[];
  /** The last round whose dispatcher bids were read from the world's dispatch log. */
  bidRound: number;
  /** R4: a row each. */
  loads: number[][];
  loadMonths: number[][];
  /** Paper the company holds for its loads, not yet paid: receivable ids. */
  waiting: number[];
  /** R5 by day, and each truck's open day: hours by kind (5), the odometer at the day's start, the day. */
  truckDays: DayRows[];
  truckWeeks: number[][];
  truckOpen: Map<number, number[]>;
  /** R6, flat. */
  cash: number[];
  /** R7. */
  payers: number[][];
}

export interface Recorder {
  /** The game minute this page began recording this world: what came before it is a gap, never a zero. */
  sinceT: number;
  /** R1: the next load id not yet read, the loads posted but not on the board yet, the open ones on it with their cells. */
  seenNext: number;
  pending: number[];
  open: Map<number, number>;
  /** w.booked as the last won event or hour left it: a booking at Book now counts it up before its event, a round's clearing doesn't. */
  booked: number;
  bookedSum: number;
  /** R1: each open day's counts by cell, and by lane (lane key → loads taken, their rates' sum). */
  r1Open: Map<number, number[]>;
  laneOpen: Map<number, Map<number, number[]>>;
  r1Days: DayRows[];
  r1Weeks: DayRows[];
  r1Lanes: DayRows[];
  /** The newest week's sums, its row in r1Weeks made again from them as each day rolls in. */
  r1WeekSum: DayRows | null;
  r2: DayRows[];
  /** R8: listings read so far, the open ones watched (LW), and the ones gone. */
  lotSeen: number;
  lotWatch: number[][];
  lot: number[][];
  own: Map<number, Own>;
}

const REC = new WeakMap<World, Recorder>();
keepNote("pro.recorder", REC);

/** The world's records, or null before the first hour this page read. */
export const recorderOf = (w: World): Recorder | null => REC.get(w) ?? null;

const dayLen = (w: World): number => w.cfg.time.gameMinutesPerDay;
const cents = (perMile: number): number => Math.round(perMile * 100);
const fd = (x: number): number => Math.round(x || 0);
const eqIndex = (eq: string): number => EQUIPMENT.indexOf(eq as (typeof EQUIPMENT)[number]);
const cellsOf = (w: World): number => w.net.hubs.length * EQUIPMENT.length;
/** A lane's key in laneOpen: origin, destination and trailer. */
const laneKey = (w: World, o: number, d: number, eq: number): number => (o * w.net.hubs.length + d) * EQUIPMENT.length + eq;

/** What an ordinary carrier's board shows (board.ts boardRows): an open load, not tendered to a company, not held for a brokerage. */
const onBoard = (l: Load): boolean => l.status === "open" && l.tenderedTo === 0 && !l.hold;

/**
 * A load `winner` took as a tender, offered to it alone: a contract's load, a brokerage's tender to its own carrier, or a
 * first call it took. Read from what the take leaves on the load: the engine clears `tenderedTo` before the `won` event
 * (contracts.ts acceptTender and settleTender, standing.ts firstCallTaken), but not the contract, the own tender's pay or
 * the first call's state. (A contract's load the board showed after its tender lapsed reads as one too: the board's means
 * leave it out the same way, engine freight.ts noteClear.)
 */
export const takenAsTender = (l: Load, winner: number): boolean => l.contractId !== 0 || l.ownTenderRate !== undefined || (l.firstCall?.state === "taken" && l.firstCall.companyId === winner);
/** A load gone from the board's reach that it showed: taken by a carrier it wasn't offered to alone. */
const takenOffBoard = (l: Load): boolean => l.status !== "open" && l.carrierId !== null && !l.hold && !takenAsTender(l, l.carrierId);

function recOf(w: World, startT: number): Recorder {
  let r = REC.get(w);
  if (r) return r;
  r = { sinceT: startT, seenNext: w.nextLoadId, pending: [], open: new Map(), booked: w.booked.n, bookedSum: w.booked.rateSum, r1Open: new Map(), laneOpen: new Map(), r1Days: [], r1Weeks: [], r1Lanes: [], r1WeekSum: null, r2: [], lotSeen: w.listings.length, lotWatch: [], lot: [], own: new Map() };
  // The loads already posted when recording begins: those on the board have their losses counted from here (their posting
  // was before); those not on it yet count as posted when they show.
  for (const l of w.loads.values()) {
    if (l.status !== "open") continue;
    if (onBoard(l)) r.open.set(l.id, planIndex(l.origin, eqIndex(l.equipment)));
    else r.pending.push(l.id);
  }
  // The lot's open listings, watched from here. One already gone is not recorded.
  for (const l of w.listings) if (l.status === "open") watchListing(w, r, l);
  REC.set(w, r);
  return r;
}

const isOwn = (c: Company | undefined): c is Company => c !== undefined && c.human && c.role === "carrier";

/** Records begin at the join: once a person's carrier is in the world (or the records are already begun, as on a copy). */
const begun = (w: World): boolean => REC.has(w) || w.companies.some(isOwn);

/** The last row matching, newest first. */
function lastRow(rows: number[][], f: (x: number[]) => boolean): number[] | undefined {
  for (let i = rows.length - 1; i >= 0; i--) if (f(rows[i]!)) return rows[i];
  return undefined;
}

function ownOf(r: Recorder, id: number): Own {
  let o = r.own.get(id);
  if (!o) r.own.set(id, (o = { bids: [], bidRound: 0, loads: [], loadMonths: [], waiting: [], truckDays: [], truckWeeks: [], truckOpen: new Map(), cash: [], payers: [] }));
  return o;
}

function dayRows(rows: DayRows[], day: number): number[] {
  const last = rows[rows.length - 1];
  if (last && last.day === day) return last.v;
  // Rows come in day order; a row for an earlier day (never expected) goes in its place.
  const x: DayRows = { day, v: [] };
  let i = rows.length;
  while (i > 0 && rows[i - 1]!.day > day) i--;
  if (i > 0 && rows[i - 1]!.day === day) return rows[i - 1]!.v;
  rows.splice(i, 0, x);
  return x.v;
}

function accOf(w: World, r: Recorder, day: number): number[] {
  let a = r.r1Open.get(day);
  if (!a) r.r1Open.set(day, (a = new Array<number>(cellsOf(w) * ACC_F).fill(0)));
  return a;
}

// --- Events (hear.ts) --------------------------------------------------------------------------------------------------

/**
 * Every event of a test world once a person's carrier is in it, in play and in replays (hear.ts hearRecords, before it
 * reads only a person's company): the spot clears of every company (R1's taken, R2), a person's hand bids once their round
 * has cleared (R3), a person's deliveries (R4) and what its payers held back or lost (R4, R7). The shared world's events
 * are not heard.
 */
export function hearRecorder(w: World, e: GameEvent): void {
  if (!isTestWorld(w) || !begun(w)) return;
  if (!recorderClock.on) return heard(w, e);
  const t0 = performance.now();
  heard(w, e);
  recorderClock.ms += performance.now() - t0;
}

/** The time the recorder spends, in ms, counted only while `on` (a test that measures it turns it on). */
export const recorderClock = { on: false, ms: 0 };

function heard(w: World, e: GameEvent): void {
  if (e.kind === "won") return heardWon(w, e);
  if (!("companyId" in e)) return;
  const c = w.companies[e.companyId - 1];
  if (!isOwn(c)) return;
  if (e.kind === "lostBid") return heardLostBid(w, c, e);
  if (e.kind === "delivered") return heardDelivered(w, c, e);
  if (e.kind === "heldBack" && e.payeeId === c.id) return paperEvent(w, c, e.ref, PAID.heldBack, e.heldFd);
  if (e.kind === "owedPaid") return paperEvent(w, c, e.ref, PAID.paid, 0);
  if (e.kind === "owedLost") return paperLost(w, c, e.payerId);
}

/**
 * A load taken. One taken as a tender (takenAsTender: a contract's, a brokerage's tender to its own carrier, a first call)
 * is left out of the market's records: R1's taken and its rates, and R2, hold the spot clears only, at the rate the
 * board's "usually clears near" learns.
 */
function heardWon(w: World, e: Extract<GameEvent, { kind: "won" }>): void {
  const load = w.loads.get(e.loadId);
  if (!load) return;
  const r = recOf(w, Math.floor(w.t / 60) * 60);
  // board.ts bookLoad counts w.booked up before its event; a round's clearing, only at a round's minute, doesn't. The round
  // sets it to nothing at its end, so a booking after it reads as a change too (unless it books at exactly the rate the
  // bookings before the round summed to).
  const booking = !isRoundBoundary(w.t, w.cfg) || w.booked.n !== r.booked || w.booked.rateSum !== r.bookedSum;
  r.booked = w.booked.n;
  r.bookedSum = w.booked.rateSum;
  r.open.delete(load.id);
  const how = booking ? HOW.bookNow : HOW.round;
  const tender = takenAsTender(load, e.companyId);
  const winner = w.companies[e.companyId - 1];
  if (!tender) {
    const day = Math.floor(w.t / dayLen(w));
    const eq = eqIndex(load.equipment);
    const cell = planIndex(load.origin, eq);
    // The rate the board's means learn (engine board.ts assign): a person's hand bid cleared in a round at least
    // board.handBidLearnFloor of Book now.
    const share = w.cfg.board.handBidLearnFloor ?? 0;
    const handBid = how === HOW.round && e.manual && load.bookNow > 0 && winner !== undefined && winner.human;
    const rate = cents(handBid && share > 0 ? Math.max(e.rate, share * load.bookNow) : e.rate);
    const a = accOf(w, r, day);
    a[cell * ACC_F + 1]! += 1;
    a[cell * ACC_F + 4]! += rate;
    let lanes = r.laneOpen.get(day);
    if (!lanes) r.laneOpen.set(day, (lanes = new Map()));
    const k = laneKey(w, load.origin, load.dest, eq);
    const x = lanes.get(k);
    if (x) {
      x[0]! += 1;
      x[1]! += rate;
    } else lanes.set(k, [1, rate]);
    dayRows(r.r2, day).push(Math.floor((w.t - day * dayLen(w)) / 60), how, load.origin, load.dest, eq, cents(load.ceiling), cents(load.bookNow), e.companyId);
  }
  if (!isOwn(winner) || tender || how !== HOW.round) return;
  // R3: a person's hand bid that won; and the dispatcher's while the dispatch log isn't kept (its log gives both results).
  if (e.manual || !limitsShown(w)) ownBid(w, ownOf(r, winner.id), { truckId: e.truckId, load, rate: e.rate, won: true, by: e.manual ? 0 : 1, winRate: e.rate, winner: winner.id, why: -1 });
}

function heardLostBid(w: World, c: Company, e: Extract<GameEvent, { kind: "lostBid" }>): void {
  const load = w.loads.get(e.loadId);
  const r = recOf(w, Math.floor(w.t / 60) * 60);
  const taken = load && load.status !== "open" && load.carrierId !== null;
  const why = taken ? lostBidWhy(w, load, { truckId: e.truckId, rate: e.rate }) : null;
  ownBid(w, ownOf(r, c.id), { truckId: e.truckId, load: load ?? null, lane: { o: e.origin, d: e.dest }, rate: e.rate, won: false, by: 0, winRate: taken ? load.clearedRate : -1, winner: taken ? load.carrierId! : 0, why: why === null ? -1 : LOST_WHY.indexOf(why) });
}

function ownBid(w: World, o: Own, b: { truckId: number; load: Load | null; lane?: { o: number; d: number }; rate: number; won: boolean; by: 0 | 1; winRate: number; winner: number; why: number; round?: number; t?: number; bookNow?: number }): void {
  const t = b.t ?? w.t;
  const day = Math.floor(t / dayLen(w));
  const l = b.load;
  dayRows(o.bids, day).push(t - day * dayLen(w), b.round ?? w.round, b.truckId, l?.id ?? 0, l ? l.origin : (b.lane?.o ?? -1), l ? l.dest : (b.lane?.d ?? -1), l ? eqIndex(l.equipment) : -1, cents(b.rate), b.won ? 1 : 0, b.winRate < 0 ? -1 : cents(b.winRate), b.winner, b.why, b.by, b.bookNow !== undefined ? cents(b.bookNow) : l ? cents(l.bookNow) : -1);
}

function heardDelivered(w: World, c: Company, e: Extract<GameEvent, { kind: "delivered" }>): void {
  const truck = w.trucks[e.truckId - 1];
  const load = w.loads.get(e.loadId);
  if (!truck || !load) return;
  const r = recOf(w, Math.floor(w.t / 60) * 60);
  const o = ownOf(r, c.id);
  const day = Math.floor(w.t / dayLen(w));
  const before = truckBefore(w, truck);
  // As hear.ts reads them: the invoice this delivery raised (the newest receivable, the company's as payee), who booked
  // the load, and the pay card's Profit with the dispatcher's limits on.
  const fresh: Receivable | undefined = w.receivables.find((x) => x.id === w.nextReceivableId - 1 && x.payeeId === c.id);
  const by = bookedBy(w, c, load.id)?.by ?? "dispatcher";
  const line = payLine(w, truck, load, e.grossFd, e.costFd, before, e.rentOwedFd);
  const profit = limitsShown(w) ? payProfit(wholeLine(line)) : e.grossFd - e.costFd;
  const fee = payTermsAt(w, c, truck, fresh, e.grossFd).fee?.fd ?? 0;
  const held = fresh !== undefined && fresh.holder === c.id;
  // The payer the player's own screens name: the invoice's (Money lists it). Pay that came at delivery raised no invoice,
  // and the pay card names no payer: none.
  const payer = fresh ? fresh.payer : -1;
  const row = new Array<number>(R4_F).fill(0);
  row[R4.day] = day;
  row[R4.truck] = truck.id;
  row[R4.driver] = truck.driverId ?? 0;
  row[R4.by] = by === "you" ? 0 : 1;
  row[R4.payer] = payer;
  row[R4.load] = load.id;
  row[R4.o] = load.origin;
  row[R4.d] = load.dest;
  row[R4.eq] = eqIndex(load.equipment);
  row[R4.loadedMi] = Math.round(load.miles);
  row[R4.emptyMi] = Math.round(before.emptyMi);
  row[R4.gross] = fd(e.grossFd);
  row[R4.fuel] = fd(line.fuel);
  row[R4.tolls] = fd(line.tolls);
  row[R4.driverPay] = fd(line.driver);
  row[R4.upkeep] = fd(line.upkeep);
  row[R4.lessor] = fd(line.lessor);
  row[R4.settlement] = fd(line.settlement);
  row[R4.fee] = fd(fee);
  row[R4.held] = fd(line.held);
  row[R4.detention] = fd(line.detention);
  row[R4.profit] = fd(profit);
  row[R4.onTime] = e.onTime ? 1 : 0;
  row[R4.recv] = held ? fresh.id : 0;
  row[R4.dueDay] = held ? fresh.dueDay : -1;
  row[R4.paidDay] = held ? -1 : day;
  row[R4.paid] = held ? PAID.waiting : PAID.paid;
  row[R4.draw] = fd(line.draw);
  row[R4.tender] = takenAsTender(load, c.id) ? 1 : 0;
  row[R4.paper] = held ? fd(fresh.amountFd) : 0;
  o.loads.push(row);
  if (held) o.waiting.push(fresh.id);
  if (!e.onTime && payer >= 0) payerRow(o, Math.floor(day / 7), payer)[R7.lateLoads]! += 1;
}

/** The payer held back part of an invoice (`heldFd` of it), or paid what it held (the day the rest came). */
function paperEvent(w: World, c: Company, ref: string, state: typeof PAID.paid | typeof PAID.heldBack, heldFd: number): void {
  const m = /^receivable:(\d+)$/.exec(ref);
  if (!m) return;
  const o = REC.get(w)?.own.get(c.id);
  const row = o ? lastRow(o.loads, (x) => x[R4.recv] === Number(m[1])) : undefined;
  if (!o || !row) return;
  const day = Math.floor(w.t / dayLen(w));
  if (state === PAID.heldBack) {
    if (row[R4.paid] === PAID.waiting) {
      row[R4.paid] = PAID.heldBack;
      row[R4.owedHeld] = fd(heldFd);
    }
    return;
  }
  if (row[R4.paid] === PAID.heldBack) {
    row[R4.paidDay] = day;
    settled(o, row, day);
    row[R4.paid] = PAID.paid; // paid late: owedHeld says it was held
  }
}

/** A payer wound up with paper it had held back from the company: what it held is lost. */
function paperLost(w: World, c: Company, payerId: number): void {
  const o = REC.get(w)?.own.get(c.id);
  if (!o) return;
  const day = Math.floor(w.t / dayLen(w));
  for (const row of o.loads) {
    if (row[R4.paid] !== PAID.heldBack || row[R4.payer] !== payerId) continue;
    row[R4.paid] = PAID.lost;
    row[R4.paidDay] = day;
    settled(o, row, day);
  }
}

function payerRow(o: Own, week: number, payer: number): number[] {
  for (let i = o.payers.length - 1; i >= 0 && o.payers[i]![R7.week]! >= week - 1; i--) {
    const x = o.payers[i]!;
    if (x[R7.week] === week && x[R7.payer] === payer) return x;
  }
  const x = new Array<number>(R7_F).fill(0);
  x[R7.week] = week;
  x[R7.payer] = payer;
  o.payers.push(x);
  if (o.payers.length > R7_ROWS) o.payers.splice(0, o.payers.length - R7_ROWS);
  return x;
}

/** R7: a paper of the company's settled on `day`: on time, late (held back first) or lost (what the payer held). */
function settled(o: Own, row: number[], day: number): void {
  const p = payerRow(o, Math.floor(day / 7), row[R4.payer]!);
  if (row[R4.paid] === PAID.lost) {
    p[R7.lost]! += 1;
    p[R7.lostFd]! += row[R4.owedHeld]!;
    return;
  }
  const late = row[R4.paid] === PAID.heldBack || day > row[R4.dueDay]!;
  p[late ? R7.late : R7.onTime]! += 1;
  p[late ? R7.lateFd : R7.onTimeFd]! += row[R4.paper]!;
  p[R7.daysSum]! += day - row[R4.day]!;
}

// --- Once a game hour --------------------------------------------------------------------------------------------------

/** A test world's hour once a person's carrier is in it (the shared world's is not read): loads posted and lost, the lot, the dispatcher's settled bids, paper paid, truck hours; a day's close after its last hour. */
export function recordHour(w: World): void {
  if (!isTestWorld(w) || !begun(w)) return;
  if (!recorderClock.on) return readHour(w);
  const t0 = performance.now();
  readHour(w);
  recorderClock.ms += performance.now() - t0;
}

function readHour(w: World): void {
  const D = dayLen(w);
  const r = recOf(w, w.t - 60);
  const hourDay = Math.floor((w.t - 1) / D);
  // R1 keeps a row for every day from the join, a day with nothing posted, taken or lost included (its idle trucks, its
  // ratio, zeros): where freight posts only at a few hours, a join after the day's last posting still has its day.
  accOf(w, r, hourDay);
  readLoads(w, r, hourDay);
  readLot(w, r, hourDay);
  for (const c of w.companies) {
    if (!isOwn(c)) continue;
    const trucks = w.trucksByCompany.get(c.id) ?? [];
    let o = r.own.get(c.id);
    if (!o) {
      if (!trucks.length) continue;
      o = ownOf(r, c.id);
    }
    readBids(w, r, c, o);
    readPaper(w, c, o, hourDay);
    readTruckHours(w, c, o, trucks, hourDay);
  }
  const today = Math.floor(w.t / D);
  for (const day of [...r.r1Open.keys()].sort((a, b) => a - b)) if (day < today) closeMarketDay(w, r, day);
  for (const [id, o] of r.own) {
    const c = w.companies[id - 1]!;
    if (closeOwnDays(w, c, o, today)) trimOwn(o, today);
  }
  trimMarket(r, today);
  r.booked = w.booked.n;
  r.bookedSum = w.booked.rateSum;
}
afterHour(recordHour);

/** R1: a load the board shows for the first time: posted, at its Book now then. */
function postedNow(w: World, r: Recorder, l: Load, day: number): void {
  const cell = planIndex(l.origin, eqIndex(l.equipment));
  const a = accOf(w, r, day);
  a[cell * ACC_F]! += 1;
  a[cell * ACC_F + 3]! += cents(l.bookNow);
  if (l.status === "open") r.open.set(l.id, cell);
}

/**
 * R1: loads posted since the last hour (the ids not read yet), counted once the board shows them; and the open ones on the
 * board gone without a carrier: lost. A load tendered to a company or held for a brokerage waits until it shows; one taken
 * as a tender (takenAsTender), or gone, without showing is never counted.
 */
function readLoads(w: World, r: Recorder, day: number): void {
  for (let id = r.seenNext; id < w.nextLoadId; id++) {
    const l = w.loads.get(id);
    if (!l) continue; // posted and gone inside the hour, with nothing left to say where
    if (onBoard(l)) postedNow(w, r, l, day);
    else if (l.status === "open") r.pending.push(id);
    else if (takenOffBoard(l)) postedNow(w, r, l, day); // posted and taken off the board inside the hour
  }
  r.seenNext = Math.max(r.seenNext, w.nextLoadId);
  for (let i = r.pending.length - 1; i >= 0; i--) {
    const l = w.loads.get(r.pending[i]!);
    if (l && l.status === "open" && !onBoard(l)) continue;
    r.pending.splice(i, 1);
    // Shown since the last hour: on the board now, or taken off it by a carrier it wasn't offered to alone.
    if (l && (onBoard(l) || takenOffBoard(l))) postedNow(w, r, l, day);
  }
  let a: number[] | null = null;
  for (const [id, cell] of r.open) {
    const l = w.loads.get(id);
    if (l && l.status === "open") continue;
    r.open.delete(id);
    // Taken: its won event has counted it. Gone from the board without one: the shipper gave up (board.ts giveUp).
    if (!l || l.status === "expired") {
      a ??= accOf(w, r, day);
      a[cell * ACC_F + 2]! += 1;
    }
  }
}

/**
 * R8: the lot's listings that are a repossession (the lender sells) or a wound-up company's, watched while open, with the
 * figures they showed when first seen and the ask as it last stood; each one gone from the lot is kept, the day it went,
 * at that last ask (whether it sold, or to whom, the lot doesn't show). One gone before it was seen is not kept.
 */
function readLot(w: World, r: Recorder, day: number): void {
  for (let i = r.lotSeen; i < w.listings.length; i++) {
    const l = w.listings[i]!;
    if (l.status === "open") watchListing(w, r, l);
  }
  r.lotSeen = w.listings.length;
  for (let i = r.lotWatch.length - 1; i >= 0; i--) {
    const x = r.lotWatch[i]!;
    const l = w.listings[x[LW.id]! - 1]!;
    if (l.status === "open") {
      x[LW.lastAsk] = fd(l.askFd);
      continue;
    }
    r.lotWatch.splice(i, 1);
    r.lot.push([x[LW.id]!, x[LW.kind]!, x[LW.tier]!, x[LW.trailer]!, x[LW.odometer]!, l.listedDay, day, x[LW.lastAsk]!, x[LW.firstAsk]!]);
    if (r.lot.length > R8_ROWS) r.lot.splice(0, r.lot.length - R8_ROWS);
  }
}

/** An open listing first seen: watched with the truck's figures as the listing shows them now. */
function watchListing(w: World, r: Recorder, l: World["listings"][number]): void {
  const kind = lotKind(w, l);
  if (kind < 0) return;
  const t = w.trucks[l.truckId - 1];
  const ask = fd(l.askFd);
  r.lotWatch.push([l.id, kind, ask, t ? TIERS.indexOf(t.tier) : -1, t ? eqIndex(t.trailer) : -1, t ? Math.round(t.odometer) : 0, ask]);
}

/** A truck's listing as R8 counts it: 0 a repossession (the lender sells), 1 a company being wound up sells; −1 anything else. */
function lotKind(w: World, l: World["listings"][number]): number {
  if (!l.truckId) return -1;
  if (l.sellerId === 0) return 0;
  const seller = w.companies[l.sellerId - 1];
  return seller && seller.liquidatingSince !== null ? 1 : -1;
}

/**
 * R3: the dispatcher's bids from the world's dispatch log (dispatcherLimits.ts, kept with the limits on), each once its
 * round has cleared, with the winner and why where the log has them; only bids placed since the records began.
 */
function readBids(w: World, r: Recorder, c: Company, o: Own): void {
  const list = w.dispatchLog?.byCompany[c.id];
  if (!list || !limitsShown(w)) return;
  let top = o.bidRound;
  for (const e of list) {
    if (e.kind !== "bid" || e.round <= o.bidRound || e.round > w.round || e.result === "pending" || e.t < r.sinceT) continue;
    const load = w.loads.get(e.loadId) ?? null;
    const lostTo = e.lostTo;
    ownBid(w, o, {
      truckId: e.truckId,
      load,
      lane: laneOfPlaces(w, e),
      rate: e.rate,
      won: e.result === "won",
      by: 1,
      winRate: e.result === "won" ? e.rate : lostTo ? lostTo.rate : -1,
      winner: e.result === "won" ? c.id : (lostTo?.companyId ?? 0),
      why: lostTo?.why ? LOST_WHY.indexOf(lostTo.why) : -1,
      round: e.round,
      t: e.t,
      ...(e.bookNow !== undefined ? { bookNow: e.bookNow } : {}),
    });
    top = Math.max(top, e.round);
  }
  o.bidRound = top;
}

/** A log entry's lane in markets, from its places (the load may be gone). */
function laneOfPlaces(w: World, e: { fromPlace?: number; toPlace?: number }): { o: number; d: number } | undefined {
  const hubOf = (p: number | undefined): number => (p === undefined ? -1 : (w.net.places[p]?.market ?? -1));
  return e.fromPlace === undefined ? undefined : { o: hubOf(e.fromPlace), d: hubOf(e.toPlace) };
}

/**
 * R4: paper the company held that has left the list: paid this day, unless the payer held it back (its event said so);
 * paper still listed with another holder went to a factor (a restart's), not paid to the company.
 */
function readPaper(w: World, c: Company, o: Own, day: number): void {
  if (!o.waiting.length) return;
  const holder = new Map<number, number>();
  for (const x of w.receivables) if (x.payeeId === c.id) holder.set(x.id, x.holder);
  for (let i = o.waiting.length - 1; i >= 0; i--) {
    const id = o.waiting[i]!;
    const h = holder.get(id);
    if (h === c.id) continue;
    o.waiting.splice(i, 1);
    const row = lastRow(o.loads, (x) => x[R4.recv] === id);
    if (!row) continue;
    if (h !== undefined) {
      row[R4.paid] = PAID.sold;
      row[R4.paidDay] = day;
      continue;
    }
    if (row[R4.paid] === PAID.heldBack) continue; // held back: paid when the rest comes (owedPaid)
    row[R4.paidDay] = day;
    row[R4.paid] = PAID.paid;
    settled(o, row, day);
  }
}

/** The hour as the truck ends it: loaded (loading, on the road loaded, unloading), empty, in the shop, at home on days off, or idle. */
function hourKind(w: World, c: Company, t: Truck): number {
  switch (t.status) {
    case "loading":
    case "loaded":
    case "unloading":
      return 0;
    case "toPickup":
    case "repositioning":
      return 1;
    case "repair":
      return 4;
    default:
      return t.status === "idle" && resting(w, t) && t.hub === c.homeHub ? 3 : 2;
  }
}

function readTruckHours(w: World, c: Company, o: Own, trucks: readonly Truck[], day: number): void {
  for (const t of trucks) {
    if (t.status === "retired") continue;
    let a = o.truckOpen.get(t.id);
    if (!a || a[6] !== day) {
      if (a) closeTruckDay(w, c, o, t.id, a);
      o.truckOpen.set(t.id, (a = [0, 0, 0, 0, 0, Math.round(t.odometer), day]));
    }
    a[hourKind(w, c, t)]! += 1;
  }
}

function closeTruckDay(w: World, c: Company, o: Own, id: number, a: number[], fixedFd?: number): void {
  const t = w.trucks[id - 1];
  const v = dayRows(o.truckDays, a[6]!);
  const fixed = fixedFd ?? (t && t.companyId === c.id ? fixedPerDay(w, c, t) : 0);
  v.push(id, t?.driverId ?? 0, a[0]!, a[1]!, a[2]!, a[3]!, a[4]!, t ? Math.max(0, Math.round(t.odometer) - a[5]!) : 0, fd(fixed), t?.hub ?? -1);
  o.truckOpen.delete(id);
}

/**
 * A truck's fixed costs a day: its lease minimum, and an even share of the rest of the company's week of bills (ledger.ts
 * weekBillsFull: insurance, rentals, dispatchers, managers, yard, overhead, facilities, holding), a seventh of a week.
 */
function fixedPerDay(w: World, c: Company, t: Truck, bills?: { rest: number; n: number }): number {
  const b = bills ?? companyBills(w, c);
  return (leaseMinFor(w, t) + (b.n > 0 ? b.rest / b.n : 0)) / 7;
}

function companyBills(w: World, c: Company): { rest: number; n: number } {
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const own = trucks.reduce((s, t) => s + leaseMinFor(w, t), 0);
  return { rest: Math.max(0, weekBillsFull(w, c) - own), n: trucks.length };
}

/** R5 and R6 for each day before `today` the company has open; true when a day closed. */
function closeOwnDays(w: World, c: Company, o: Own, today: number): boolean {
  let closedAny = false;
  let bills: { rest: number; n: number } | null = null;
  for (const [id, a] of [...o.truckOpen]) {
    if (a[6]! >= today) continue;
    const t = w.trucks[id - 1];
    bills ??= companyBills(w, c);
    closeTruckDay(w, c, o, id, a, t && t.companyId === c.id ? fixedPerDay(w, c, t, bills) : 0);
    closedAny = true;
  }
  const lastCash = o.cash.length ? o.cash[o.cash.length - R6_F]! : -1;
  const closing = today - 1;
  if (closing > lastCash && w.t % dayLen(w) === 0) {
    o.cash.push(closing, fd(w.ledger.balance(companyAccount(c.id))), fd(reserveFd(w, c.id)), fd(owedTo(w, c)), fd(owedBy(w, c)));
    closedAny = true;
  }
  return closedAny;
}

/**
 * R1: a day's counts and the market as it closed: loads per truck, the reload index, the trucks a map shows idle; the
 * taken rate where the day had CLEARS_MIN loads taken or more, by cell and by lane.
 */
function closeMarketDay(w: World, r: Recorder, day: number): void {
  const a = r.r1Open.get(day)!;
  r.r1Open.delete(day);
  const C = cellsOf(w);
  const idle = new Array<number>(C).fill(0);
  for (const t of w.trucks) {
    if (t.companyId === 0 || t.status !== "idle" || t.loadId !== null) continue;
    idle[planIndex(t.hub, eqIndex(t.trailer))]! += 1;
  }
  const v = new Array<number>(C * R1_F);
  for (let i = 0; i < C; i++) {
    const posted = a[i * ACC_F]!;
    const taken = a[i * ACC_F + 1]!;
    const rated = taken >= CLEARS_MIN ? taken : 0;
    v[i * R1_F + R1.posted] = posted;
    v[i * R1_F + R1.taken] = taken;
    v[i * R1_F + R1.lost] = a[i * ACC_F + 2]!;
    v[i * R1_F + R1.postedRate] = posted ? Math.round(a[i * ACC_F + 3]! / posted) : 0;
    v[i * R1_F + R1.takenRate] = rated ? Math.round(a[i * ACC_F + 4]! / rated) : 0;
    v[i * R1_F + R1.rated] = rated;
    v[i * R1_F + R1.ratio] = Math.round((w.lastRatioEq[i] ?? 0) * 100);
    v[i * R1_F + R1.reload] = Math.round((w.reloadIndex[i] ?? 0) * 100);
    v[i * R1_F + R1.idle] = idle[i]!;
  }
  r.r1Days.push({ day, v });
  const lanes = r.laneOpen.get(day);
  r.laneOpen.delete(day);
  if (!lanes) return;
  const H = w.net.hubs.length;
  const E = EQUIPMENT.length;
  const lv: number[] = [];
  for (const k of [...lanes.keys()].sort((x, y) => x - y)) {
    const [n, sum] = lanes.get(k)!;
    if (n! < CLEARS_MIN) continue;
    const eq = k % E;
    const od = (k - eq) / E;
    lv.push(Math.floor(od / H), od % H, eq, n!, Math.round(sum! / n!));
  }
  if (lv.length) r.r1Lanes.push({ day, v: lv });
}

// --- Caps --------------------------------------------------------------------------------------------------------------

/** Every record held to its cap as of `today` (the hour's close does this; tests call it on records they made). */
export function capRecords(r: Recorder, today: number): void {
  trimMarket(r, today);
  for (const o of r.own.values()) trimOwn(o, today);
}

function trimMarket(r: Recorder, today: number): void {
  while (r.r1Days.length && r.r1Days[0]!.day < today - R1_DAILY_DAYS) rollMarketDay(r, r.r1Days.shift()!);
  if (r.r1Weeks.length > R1_WEEKS) r.r1Weeks.splice(0, r.r1Weeks.length - R1_WEEKS);
  while (r.r1Lanes.length && r.r1Lanes[0]!.day < today - R1_LANE_DAYS) r.r1Lanes.shift();
  while (r.r2.length && r.r2[0]!.day < today - R2_DAYS) r.r2.shift();
}

/** A daily R1 row into its week: the week's sums, and its row of means made again from them. */
function rollMarketDay(r: Recorder, d: DayRows): void {
  const week = Math.floor(d.day / 7);
  const C = d.v.length / R1_F;
  let sum = r.r1WeekSum;
  if (!sum || sum.day !== week) r.r1WeekSum = sum = { day: week, v: [0, ...new Array<number>(C * SUM_F).fill(0)] };
  sum.v[0]! += 1;
  for (let i = 0; i < C; i++) {
    const s = 1 + i * SUM_F;
    const p = i * R1_F;
    sum.v[s]! += d.v[p + R1.posted]!;
    sum.v[s + 1]! += d.v[p + R1.taken]!;
    sum.v[s + 2]! += d.v[p + R1.lost]!;
    sum.v[s + 3]! += d.v[p + R1.postedRate]! * d.v[p + R1.posted]!;
    sum.v[s + 4]! += d.v[p + R1.takenRate]! * d.v[p + R1.rated]!;
    sum.v[s + 5]! += d.v[p + R1.rated]!;
    sum.v[s + 6]! += d.v[p + R1.ratio]!;
    sum.v[s + 7]! += d.v[p + R1.reload]!;
    sum.v[s + 8]! += d.v[p + R1.idle]!;
  }
  const days = sum.v[0]!;
  const v = new Array<number>(1 + C * R1_F);
  v[R1W_DAYS] = days;
  for (let i = 0; i < C; i++) {
    const s = 1 + i * SUM_F;
    const q = 1 + i * R1_F;
    const posted = sum.v[s]!;
    const rated = sum.v[s + 5]!;
    v[q + R1.posted] = posted;
    v[q + R1.taken] = sum.v[s + 1]!;
    v[q + R1.lost] = sum.v[s + 2]!;
    v[q + R1.postedRate] = posted ? Math.round(sum.v[s + 3]! / posted) : 0;
    v[q + R1.takenRate] = rated ? Math.round(sum.v[s + 4]! / rated) : 0;
    v[q + R1.rated] = rated;
    v[q + R1.ratio] = Math.round(sum.v[s + 6]! / days);
    v[q + R1.reload] = Math.round(sum.v[s + 7]! / days);
    v[q + R1.idle] = sum.v[s + 8]!;
  }
  const last = r.r1Weeks[r.r1Weeks.length - 1];
  if (last && last.day === week) last.v = v;
  else r.r1Weeks.push({ day: week, v });
}

function trimOwn(o: Own, today: number): void {
  while (o.bids.length && o.bids[0]!.day < today - R3_DAYS) o.bids.shift();
  // R4: every row past the daily span whose pay is settled rolls into its month; a row still waiting or held back stays a
  // row, until twice the span, when it rolls up too, as still held (its paper no longer watched).
  if (o.loads.length && o.loads[0]![R4.day]! < today - R4_DAILY_DAYS) {
    const keep: number[][] = [];
    for (const row of o.loads) {
      if (row[R4.day]! >= today - R4_DAILY_DAYS) keep.push(row);
      else if (row[R4.paid] !== PAID.waiting && row[R4.paid] !== PAID.heldBack) rollLoad(o, row);
      else if (row[R4.day]! >= today - 2 * R4_DAILY_DAYS) keep.push(row);
      else {
        row[R4.paid] = PAID.stillHeld;
        const k = o.waiting.indexOf(row[R4.recv]!);
        if (k >= 0) o.waiting.splice(k, 1);
        rollLoad(o, row);
      }
    }
    o.loads = keep;
  }
  if (o.loadMonths.length > R4_MONTHS * 8) trimMonths(o);
  while (o.truckDays.length && o.truckDays[0]!.day < today - R5_DAILY_DAYS) rollTruckDay(o, o.truckDays.shift()!);
  const firstWeek = Math.floor(today / 7) - R5_WEEKS;
  while (o.truckWeeks.length && o.truckWeeks[0]![R5W.week]! < firstWeek) o.truckWeeks.shift();
  if (o.cash.length > R6_DAYS * R6_F) o.cash.splice(0, o.cash.length - R6_DAYS * R6_F);
}

/** Month of a day (time.daysPerMonth is 30 in every ruleset the page has seen; the row keeps the month, not the day). */
export const MONTH_DAYS = 30;

function rollLoad(o: Own, row: number[]): void {
  const month = Math.floor(row[R4.day]! / MONTH_DAYS);
  let x = o.loadMonths.find((m) => m[R4M.month] === month && m[R4M.truck] === row[R4.truck] && m[R4M.driver] === row[R4.driver] && m[R4M.by] === row[R4.by]);
  if (!x) {
    x = new Array<number>(R4M_F).fill(0);
    x[R4M.month] = month;
    x[R4M.truck] = row[R4.truck]!;
    x[R4M.driver] = row[R4.driver]!;
    x[R4M.by] = row[R4.by]!;
    o.loadMonths.push(x);
  }
  x[R4M.loads]! += 1;
  x[R4M.gross]! += row[R4.gross]!;
  x[R4M.fuel]! += row[R4.fuel]!;
  x[R4M.tolls]! += row[R4.tolls]!;
  x[R4M.driverPay]! += row[R4.driverPay]!;
  x[R4M.upkeep]! += row[R4.upkeep]!;
  x[R4M.lessor]! += row[R4.lessor]!;
  x[R4M.settlement]! += row[R4.settlement]!;
  x[R4M.fee]! += row[R4.fee]!;
  x[R4M.profit]! += row[R4.profit]!;
  x[R4M.loadedMi]! += row[R4.loadedMi]!;
  x[R4M.emptyMi]! += row[R4.emptyMi]!;
  x[R4M.onTime]! += row[R4.onTime]!;
  if (row[R4.paid] === PAID.stillHeld) x[R4M.stillHeld]! += 1;
}

/** R4's monthly rows past R4_MONTHS months go, oldest month first. */
function trimMonths(o: Own): void {
  const months = [...new Set(o.loadMonths.map((m) => m[R4M.month]!))].sort((a, b) => a - b);
  if (months.length <= R4_MONTHS) return;
  const keepFrom = months[months.length - R4_MONTHS]!;
  o.loadMonths = o.loadMonths.filter((m) => m[R4M.month]! >= keepFrom);
}

function rollTruckDay(o: Own, d: DayRows): void {
  const week = Math.floor(d.day / 7);
  for (let i = 0; i < d.v.length; i += R5_F) {
    const truck = d.v[i + R5.truck]!;
    let x = o.truckWeeks.find((r) => r[R5W.week] === week && r[R5W.truck] === truck);
    if (!x) {
      x = new Array<number>(R5W_F).fill(0);
      x[R5W.week] = week;
      x[R5W.truck] = truck;
      o.truckWeeks.push(x);
    }
    x[R5W.days]! += 1;
    x[R5W.loaded]! += d.v[i + R5.loaded]!;
    x[R5W.empty]! += d.v[i + R5.empty]!;
    x[R5W.idle]! += d.v[i + R5.idle]!;
    x[R5W.home]! += d.v[i + R5.home]!;
    x[R5W.shop]! += d.v[i + R5.shop]!;
    x[R5W.miles]! += d.v[i + R5.miles]!;
    x[R5W.fixed]! += d.v[i + R5.fixed]!;
  }
}

// --- Counts and sizes --------------------------------------------------------------------------------------------------

export interface RecordSize {
  name: string;
  rows: number;
  /** The record as JSON text, in bytes (a copy's own encoding is within a few per cent of it). */
  bytes: number;
}

const json = (x: unknown): number => JSON.stringify(x, (_k, v: unknown) => (v instanceof Map ? [...v] : v)).length;
const strideRows = (rows: DayRows[], f: number): number => rows.reduce((s, d) => s + d.v.length / f, 0);

/** Each record's rows and size, the working state apart (what the recorder holds to read the next hour). */
export function recorderSizes(w: World): RecordSize[] {
  const r = REC.get(w);
  if (!r) return [];
  const own = [...r.own.values()];
  const sum = (f: (o: Own) => number): number => own.reduce((s, o) => s + f(o), 0);
  return [
    { name: "R1 market day", rows: r.r1Days.length + r.r1Weeks.length + strideRows(r.r1Lanes, RL_F), bytes: json([r.r1Days, r.r1Weeks, r.r1Lanes]) },
    { name: "R2 clears", rows: strideRows(r.r2, R2_F), bytes: json(r.r2) },
    { name: "R3 own bids", rows: sum((o) => strideRows(o.bids, R3_F)), bytes: json(own.map((o) => o.bids)) },
    { name: "R4 own loads", rows: sum((o) => o.loads.length + o.loadMonths.length), bytes: json(own.map((o) => [o.loads, o.loadMonths])) },
    { name: "R5 truck day", rows: sum((o) => strideRows(o.truckDays, R5_F) + o.truckWeeks.length), bytes: json(own.map((o) => [o.truckDays, o.truckWeeks])) },
    { name: "R6 cash day", rows: sum((o) => o.cash.length / R6_F), bytes: json(own.map((o) => o.cash)) },
    { name: "R7 payer week", rows: sum((o) => o.payers.length), bytes: json(own.map((o) => o.payers)) },
    { name: "R8 the lot", rows: r.lot.length, bytes: json(r.lot) },
    { name: "working", rows: r.pending.length + r.open.size + r.r1Open.size + r.laneOpen.size + r.lotWatch.length, bytes: json([r.pending, r.open, r.r1Open, r.laneOpen, r.r1WeekSum, r.lotWatch, own.map((o) => [o.truckOpen, o.waiting])]) },
  ];
}

import {
  answerClocks,
  bookNowFirstOn,
  breakEvenPerMile,
  canMake,
  desperation,
  desperationParts,
  freeTimesOf,
  homeMiles,
  placeEndsInRegion,
  placeMiles,
  placeOfHub,
  truckFloor,
  crewed,
  dayOf,
  dispatchPlan,
  dispatcherFloorBasis,
  dispatcherWouldBid,
  fleetWouldBook,
  handOverWaiting,
  needsHome,
  repositionPaysOn,
  resting,
  lookTimesToRound,
  lookAfterRoundOn,
  nextLookT,
  dispatchLogOf,
  dispatchLogWithNoBids,
  dispatchRecordOf,
  homeOrderOf,
  homeRunNoticeRounds,
  mayTakeWhy,
  freeOf,
  fuelPrice,
  homeAllows,
  homePlan,
  homePlanNow,
  lookaheadValue,
  handReachMi,
  nextRoundT,
  ordersWaitForHand,
  planReadyWait,
  profitAt,
  reachLimit,
  readyAheadDaysOf,
  regionRadiusMi,
  rentDueWeek,
  rentPlanNext,
  repositionNotice,
  roundT,
  teamOf,
  windowsOn,
  type Company,
  type DispatcherWouldBid,
  type DispatchLogEntry,
  type Load,
  type NoBidEntry,
  type NoBidWhy,
  type NoRunWhy,
  type RecordEntry,
  type StandingOrder,
  type Truck,
  type World,
  type WouldBook,
  type BackhaulMark,
} from "@lanes/engine";
import { actsApplied } from "./actsapplied.js";
import { homeRunRule, hubAtHome } from "./ledger.js";
import { boardRows, ceilingShown, daysOffLeft, leaseHold, marketHeat, profitOver, rateShown, type BoardRow } from "./board.js";
import { PENDING, type NotFreeLook, type RentWeek } from "./copy-pending.js";
import { DISPATCHER_ORDERS, PLAYER_DISPATCHER_ORDERS } from "./game.js";
import { fdFull, hoursLabel, plural, profitSigned } from "./format.js";
import { movesFor, orderMissAt, otherMarket, paysFrom } from "./exits.js";
import { deliveryEtaMin, emptyRun } from "./rolling.js";
import { afterHour } from "./books.js";
import { truckNumber } from "./trucknos.js";
import { placeLabel } from "./placewords.js";
import { HAUL } from "./copy-haul.js";
import { backhaulLine, backhaulShown, cashFloorShown, heldAt, heldClause, shownUnder, underCause } from "./haulwords.js";
import { riderLine } from "./busui.js";
import { COCKPIT as COCKPIT_WORDS, DESK as COCKPIT_DESK } from "./copy-cockpit.js";
import { formOf as formOfOrders } from "./dispatcherform.js";
import { boardable, claimsAt, daysOffClockWords, releaseCostFd, truckPlan, urgentFrom, whenAt } from "./windowsui.js";

/**
 * The dispatcher inside the owner's limits, on the page (dispatcher.limits.enabled; the director's Q1, the page batch C1):
 * the switch-on sheet's choices, the truck card's three next loads, what the dispatcher did, and the notice before an
 * empty move. Every figure is the engine's (dispatcherLimits.ts, truckSits.ts, standingOrders.ts, windows.ts canMake) or
 * the board's (board.ts boardRows). Nothing here shows while the switch is off for the world.
 */
export const limitsShown = (w: World): boolean => w.cfg.dispatcher.limits.enabled;

/**
 * Page batch P6, C1: the week a load's lessor's share goes to, in the page's words (copy-pending.ts RentWeek): "next" when no
 * truck could deliver it this week (standingOrders.ts rentDueWeek), "either" when one could but this truck's own plan, the
 * dock time the sheet shows, unloads it in a later week (rentPlanNext), else "this". One helper for the load sheet's credit
 * and cash lines and the break-even and profit sheets' rows.
 */
export function rentWeekSaid(w: World, load: Load, truck: Truck | undefined): RentWeek {
  if (rentDueWeek(w, load, truck).next) return "next";
  return truck && rentPlanNext(w, load, truck) ? "either" : "this";
}

/** Q1's fixed figures for how far from home the owner may let the dispatcher send the truck (page batch P4c). */
const REGION_FIXED_MI: readonly number[] = [300, 1_000];

/**
 * Page batch P4c: the home region's choices, in miles between towns by the company's own measure (region.ts), null for
 * anywhere: 300, the config's default (dispatcher.limits.defaultRegionMi) and 1,000 in rising order with no repeat, then
 * anywhere; an owner's own radius (`own`) that is none of them joins in its place by size.
 */
export function regionChoices(w: World, own?: number | null): (number | null)[] {
  const def = w.cfg.dispatcher.limits.defaultRegionMi;
  const mi = new Set<number>(REGION_FIXED_MI);
  if (def !== null && def !== undefined) mi.add(def);
  if (own !== null && own !== undefined) mi.add(own);
  return [...[...mi].sort((a, b) => a - b), null];
}
/** The least a load must leave the owner, over break-even (Q1's fixed choices). */
export const MARGIN_CHOICES: readonly number[] = [0, 0.05, 0.1, 0.15];
/** The sheet's margin before the owner picks one. */
export const DEFAULT_MARGIN = 0.05;
/** The load the cheap way out's most-to-lose figure is worked on, in loaded miles. */
export const CHEAP_OUT_MILES = 800;

export interface LimitsChoice {
  regionMi: number | null;
  margin: number;
  cheapOut: boolean;
  /**
   * The empty-run tick (the director's ruling 3 of 2026-12-08), with dispatcher.limits.repositionPays: ticked, the reposition
   * order goes in (switchOnOrders). Absent with the switch off.
   */
  emptyRun?: boolean;
}

/** Whether the empty-run rule shows: the limits and dispatcher.limits.repositionPays on for the world. */
export const emptyRunShown = (w: World): boolean => limitsShown(w) && w.cfg.dispatcher.limits.repositionPays;
/** Whether the run test counts the whole run against a load there (dispatcher.limits.emptyRun.paysShare at 1): the lines say "even after the run" only then. */
export const runCounted = (w: World): boolean => w.cfg.dispatcher.limits.emptyRun.paysShare >= 1;
/** The cash cap on a run in words ("a tenth"), or null with no cap (dispatcher.limits.emptyRun.cashShare). */
export const cashShareWords = (w: World): string | null => {
  const x = w.cfg.dispatcher.limits.emptyRun.cashShare;
  return x === null ? null : PENDING.cashShareWords(x);
};

type Of<K extends StandingOrder["kind"]> = Extract<StandingOrder, { kind: K }>;
const find = <K extends StandingOrder["kind"]>(orders: readonly StandingOrder[], k: K) => orders.find((o): o is Of<K> => o.kind === k);

/**
 * The sheet's choices as it opens: the company's region order or the default, its floor's margin if it has one (else +5%),
 * its tick; with the empty-run rule, whether the orders already hold a reposition order. The producer's decision of
 * 2026-12-08 (page batch P1, C1): no empty run by default, so the sheet shows no tick and switches the dispatcher on
 * without the order; an owner who already has one keeps it. The order lives in the form under More rules.
 */
export function sheetChoice(w: World, c: Company): LimitsChoice {
  const floor = find(c.orders, "floor");
  const bidding = c.orders.some((o) => o.kind === "bid");
  // Page batch P90: with dispatcher.backhaul on, the tick is the backhaul rule's and a new dispatcher's starts ticked; a
  // company already bidding keeps its own tick.
  const x: LimitsChoice = { regionMi: regionRadiusMi(w, c), margin: bidding && floor ? floor.breakEvenPlusPct : DEFAULT_MARGIN, cheapOut: bidding && floor ? floor.cheapOut === true : floor?.cheapOut === true || backhaulShown(w) };
  if (emptyRunShown(w)) x.emptyRun = c.orders.some((o) => o.kind === "reposition");
  return x;
}

/** The rounds idle the empty-run tick's order waits (the director's ruling 3: "after 2 idle rounds"). */
export const RUN_AFTER_ROUNDS = 2;

/**
 * Page batch P3, H4: the empty miles a new dispatcher's first rules give (dispatcher.limits.defaultEmptyMi; 150 where the
 * config has no key). Every line and form that states the default reads this.
 */
export const defaultEmptyMi = (w: World): number => w.cfg.dispatcher.limits.defaultEmptyMi ?? 150;

/**
 * The dispatcher's first rules for this world (game.ts PLAYER_DISPATCHER_ORDERS): with the limits on, their bid, book-now
 * and contracts orders at `emptyMi` (defaultEmptyMi when not given); off, exactly as before.
 */
export function firstOrders(w: World, emptyMi: number = defaultEmptyMi(w)): StandingOrder[] {
  if (!limitsShown(w)) return PLAYER_DISPATCHER_ORDERS;
  // Page batch P90: with dispatcher.backhaul on, the floor's tick (the backhaul rule for a person's company) starts ticked.
  const ticked = backhaulShown(w);
  return withBookFirst(w, PLAYER_DISPATCHER_ORDERS.map((o) => (o.kind === "bid" || o.kind === "bookNow" || o.kind === "contracts" ? { ...o, maxDeadheadMi: emptyMi } : ticked && o.kind === "floor" ? { ...o, cheapOut: true } : o)));
}

/** Page batch P20, items 2 and 11: the rounds' hours from the config (time.boardRoundHours), "06:00 and 18:00". */
export function roundHoursWords(w: { cfg: { time: { boardRoundHours: readonly number[] } } }): string {
  const hs = w.cfg.time.boardRoundHours.map((h) => `${String(h).padStart(2, "0")}:00`);
  return hs.length <= 1 ? (hs[0] ?? "") : `${hs.slice(0, -1).join(", ")} and ${hs[hs.length - 1]}`;
}
/**
 * Page batch P20, item 1: Book now first for the world's people (dispatcher.limits.bookNowFirst with the limits on; a page's
 * company is a person's, so dispatcherLimits.ts bookNowFirstOn is true for it exactly then).
 */
export const bookFirstShown = (w: World): boolean => limitsShown(w) && w.cfg.dispatcher.limits.bookNowFirst?.enabled === true;

/**
 * Page batch P20, item 1 (the director's ruling 1, rule 2): with Book now first, the first rules carry the order to book
 * between rounds at the owner's floor, no margin of its own (board.ts lookPick: Book now at or over the truck's floor times
 * one plus the order's margin), at the bid order's empty miles. An order to book already in the list is kept as it stands.
 * Off, the list as given.
 */
export function withBookFirst(w: World, orders: StandingOrder[]): StandingOrder[] {
  if (!bookFirstShown(w) || orders.some((o) => o.kind === "bookNow")) return orders;
  const bid = find(orders, "bid");
  if (!bid) return orders;
  const at = orders.indexOf(bid) + 1;
  const book: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: bid.maxDeadheadMi };
  return [...orders.slice(0, at), book, ...orders.slice(at)];
}

/** An owner's own empty miles, the largest of their bid and book-now orders' (dispatcherLimits.ts reachLimit), or null. */
export function ownEmptyMi(orders: readonly StandingOrder[]): number | null {
  let mi: number | null = null;
  for (const o of orders) if ((o.kind === "bid" || o.kind === "bookNow") && (mi === null || o.maxDeadheadMi > mi)) mi = o.maxDeadheadMi;
  return mi;
}

/**
 * The orders the sheet saves: the dispatcher's first rules (game.ts PLAYER_DISPATCHER_ORDERS) with the floor at the chosen
 * margin and tick, a region order at the chosen radius, and the company's other orders kept (its old region order goes).
 * With `emptyRun` and `runMi` (dispatcher.limits.emptyRun.maxMi, given with the rule on), the company's own reposition
 * order if it has one, else one after RUN_AFTER_ROUNDS idle rounds, up to `runMi` hub miles; without, none.
 */
export function switchOnOrders(orders: readonly StandingOrder[], x: LimitsChoice, runMi: number | null = null, emptyMi: number | null = null, bookFirst = false): StandingOrder[] {
  const keep = orders.filter((o) => !DISPATCHER_ORDERS.has(o.kind) && o.kind !== "region");
  // Page batch P3, H4: `emptyMi` (the sheet gives defaultEmptyMi) for the bid, book-now and contracts orders; an owner with
  // bid or book-now orders keeps their own figure. Null: the first rules' own figure, as before.
  const own = ownEmptyMi(orders);
  const mi = own ?? emptyMi;
  const first = mi === null ? PLAYER_DISPATCHER_ORDERS : PLAYER_DISPATCHER_ORDERS.map((o): StandingOrder => (o.kind === "bid" || o.kind === "bookNow" || o.kind === "contracts" ? { ...o, maxDeadheadMi: mi } : o));
  const rules = first.map((o): StandingOrder => (o.kind === "floor" ? { kind: "floor", breakEvenPlusPct: x.margin, cheapOut: x.cheapOut } : o));
  // An owner's own reposition order is kept as it stands (page batch P1, C1).
  const had = find(orders, "reposition");
  const run: StandingOrder[] = x.emptyRun === true && runMi !== null ? [had ?? { kind: "reposition", afterIdleRounds: RUN_AFTER_ROUNDS, to: { openLoadsWithinMi: runMi } }] : [];
  // Page batch P20, item 1: with Book now first (`bookFirst`, bookFirstShown), the order to book between rounds: the owner's
  // own if the orders hold one (its margin and miles as they stand), else at the floor and the bid's empty miles.
  const bid = find(rules, "bid");
  const ownBook = find(orders, "bookNow");
  const book: StandingOrder[] = bookFirst && bid ? [ownBook ?? { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: bid.maxDeadheadMi }] : [];
  const at = bid ? rules.indexOf(bid) + 1 : rules.length;
  return [...rules.slice(0, at), ...book, ...rules.slice(at), ...run, { kind: "region", radiusMi: x.regionMi }, ...keep];
}

/**
 * Page batch P18, item 2: what the form's Defaults writes, the rules a new world's switch-on gives at its own defaults. With
 * the limits on: the switch-on sheet's (switchOnOrders) at the sheet's defaults for a company with no dispatcher's orders
 * (sheetChoice: the config's home region, DEFAULT_MARGIN, the cheap way out and the empty run unticked) and the world's
 * empty miles (defaultEmptyMi), the company's own figure not kept; off, the first rules (firstOrders) as the switch's one
 * button writes them (logic.tsx letDispatcherBid). The company's orders that are not the dispatcher's are kept as the
 * switch-on keeps them; game.ts DEFAULT_ORDERS is not read.
 */
export function defaultsOrders(w: World, c: Company): StandingOrder[] {
  const rest = c.orders.filter((o) => !DISPATCHER_ORDERS.has(o.kind));
  if (!limitsShown(w)) return [...firstOrders(w), ...rest];
  // Page batch P90: the cheap way out ticked by default with dispatcher.backhaul on, as the sheet's own default.
  const x: LimitsChoice = { regionMi: w.cfg.dispatcher.limits.defaultRegionMi ?? null, margin: DEFAULT_MARGIN, cheapOut: backhaulShown(w) };
  if (emptyRunShown(w)) x.emptyRun = false;
  // Page batch P20, item 1: with Book now first, the order to book between rounds at the floor (`rest` holds none).
  return switchOnOrders(rest, x, null, defaultEmptyMi(w), bookFirstShown(w));
}

/** Page batch P18, item 2: the confirm row's key, figures and words for the form's Defaults (TwoTap). */
export const DEFAULTS_KEY = "defaults";
export function defaultsTap(w: World, c: Company): { key: string; sig: string; ask: string; go: string } {
  const orders = defaultsOrders(w, c);
  const bid = find(orders, "bid");
  const floor = find(orders, "floor");
  const region = find(orders, "region");
  const pct = bid && bid.price.mode !== "ceilingPct" ? Math.round(bid.price.pct * 100) : 0;
  // Page batch P22, item 5: each tick under More rules as the orders written leave it (ui/panels/Dispatcher.tsx, formOf: the
  // order to book, the cheap way out with the limits on, the empty run, the contracts' offers), and the night-stop switch
  // below the fold, which the orders don't hold, as it is.
  const book = find(orders, "bookNow");
  const k = PENDING.defaultsTicks;
  const off = [...(book ? [] : [k.bookNow]), ...(limitsShown(w) && floor?.cheapOut !== true ? [k.cheapOut] : []), ...(find(orders, "reposition") ? [] : [k.emptyRun]), ...(find(orders, "contracts")?.acceptOffers === true ? [] : [k.contracts])];
  const off0 = off.map((x, i) => (i === 0 ? x[0]!.toUpperCase() + x.slice(1) : x));
  const bookAt = book ? PENDING.defaultsBookAt(Math.round(book.breakEvenPlusPct * 100), bookNowFirstOn(w, c)) : null;
  const ask = PENDING.defaultsAsk(pct, fdFull(bid?.maxDeadheadMi ?? defaultEmptyMi(w)), limitsShown(w) ? regionWords(region?.radiusMi ?? null) : null, PENDING.limitsFloorWords(Math.round((floor?.breakEvenPlusPct ?? 0) * 100)), bookAt, off0, w.cfg.businesses.parking.stopInTown === true);
  return { key: DEFAULTS_KEY, sig: JSON.stringify(orders), ask, go: PENDING.defaultsGo };
}

/**
 * The most one load can lose with the cheap way out ticked: an 800-mile load at the deepest the rule allows under the
 * truck's own break-even for it (economics.ts breakEvenPerMile, no empty miles), as the engine's profit counts it
 * (standingOrders.ts profitAt), in whole FD.
 */
export function cheapOutLossFd(w: World, truck: Truck): number {
  const be = breakEvenPerMile(w.cfg, truck, fuelPrice(w), CHEAP_OUT_MILES, 0);
  return Math.round(-profitAt(w, truck, be * (1 - w.cfg.dispatcher.limits.cheapOutShare), be, CHEAP_OUT_MILES));
}

/** A region choice in words: "300 mi", "Anywhere". */
export const regionWords = (mi: number | null): string => (mi === null ? PENDING.limitsRegionAny : PENDING.limitsRegionMi(fdFull(mi)));
/** A margin choice in words: "Break-even", "+5%". */
export const marginWords = (m: number): string => (m <= 0 ? PENDING.limitsMarginBreakEven : PENDING.limitsMarginPlus(Math.round(m * 100)));

// --- The truck card's next load (Q1's rule 8; the director's ruling 4 of 2026-12-08) ----------------------------------

export type NextPick = "best" | "reload" | "home" | "next";
/**
 * The first of the dispatcher's limits that stops a load (ruling 4, rule 4), in this order: it ends outside the home
 * region and no nearer home (its hub miles from home and the region's radius); its empty miles past the dispatcher's
 * reach now; Book now under the truck's floor for it (standing orders' floor, as desperation leaves it).
 */
export type NextMark =
  | { kind: "region"; mi: number; radiusMi: number }
  | { kind: "empty"; mi: number; reachMi: number }
  /** `most`: the engine's floor reason (NoBidWhy "floor"), whose `rate` is the most it may bid, not Book now. */
  | {
      kind: "floor";
      rate: number;
      floor: number;
      /** The eased-floor words beside the floor (easedYours), or null. */
      yours?: string | null;
      most?: boolean;
      /** Page batch P24, item 1: the engine's wait for a load ready on a later day, added to the floor (NoBidWhy readyWaitPerMile). */
      wait?: number;
    }
  | { kind: "home"; none: boolean; /** The truck is still running home empty: the driver is not home yet. */ run?: boolean; /** Page batch P20, item 8: the lead days with labor.homeRun.leadNoFarther (HomePlan.noFarther). */ lead?: boolean }
  /** Page batch P6, B1: the engine's other reasons (NoBidWhy); `opensT`, for a load held for local carriers, when it opens. */
  | { kind: "wont"; why: NoBidWhy; opensT: number | null };
export interface NextCard {
  row: BoardRow;
  pick: NextPick;
  /** Net at book-now (the board's profit) and over the truck-days from when it is free to its arrival at the receiver. */
  netFd: number;
  days: number;
  perDayFd: number;
  /** Your pay as the driver beside the profit (the row's draw), for a truck the owner drives; null otherwise. */
  payFd: number | null;
  /** The truck's arrival at the shipper (canMake's pickupT), and when loading starts there (its loadT; the arrival when absent). */
  pickupT: number;
  loadT: number;
  deliverByT: number;
  /**
   * The writer's pass of 2026-12-21: when unloading starts at the receiver (canMake's unloadT: after the arrival, the wait for
   * its hours and the slot), where it is an hour or more after the arrival that `days` ends at; else absent.
   */
  unloadT?: number;
  /**
   * Page batch P2, G5: for an idle truck, the load's ready time when the bid loop does not read it yet (readyLater: ready
   * after today and the days dispatcher.limits.readyAheadDays adds), so the dispatcher bids on it only from then. Else null.
   */
  readyT: number | null;
  /** Where it leaves the truck: the destination's loads per truck (board.ts marketHeat). */
  outRatio: number;
  /** The first of the dispatcher's limits that stops it; null inside them, or with the dispatcher not bidding. */
  mark: NextMark | null;
  /**
   * Page batch P14, item 3: the dispatcher's own bid on this load at the next round, from the engine's answer
   * (dispatcherWouldBid, as wouldBidOf reads it): its rate, the round's minute, the page's profit at that rate (board.ts
   * profitOver, as the card's Book now profit is), and the floor it bid from (the answer's own); null where it places none.
   */
  bid: NextBid | null;
}
export interface NextBid {
  rate: number;
  roundT: number;
  profitFd: number;
  floor: number;
  /**
   * The bid is priced from what loads usually clear near (a bid order's clearsNear price): every load booked from that
   * market before the round moves that figure (board.ts assign, freight.ts noteClear), so the rate is "about".
   */
  near?: boolean;
  /**
   * Page batch P20, item 3: dispatcher.limits.bookNowFirst binds the company (bookNowFirstOn): the bid is never under the load's
   * Book now; `raised`, the engine raised the ask to the Book now (WouldBid.raisedToBookNow).
   */
  first?: boolean;
  raised?: boolean;
  /**
   * Page batch P24, item 1 (dispatcher.limits.readyWaitFloor): the wait for a load ready on a later day the engine adds to the
   * floor (WouldBid.readyWaitPerMile, a figure a loaded mile): the least it bids is `floor` plus it. Absent with none.
   */
  wait?: number;
  /** Page batch P90 (dispatcher.backhaul): the mark of a bid the backhaul rule makes (WouldBid.backhaul). */
  backhaul?: BackhaulMark;
}

/**
 * Page batch P24, item 1: the wait for a load ready on a later day that the engine adds to a floor (standingOrders.ts
 * readyWaitPerMile, on its answers and log entries as `readyWaitPerMile`), to the cent and at least 0.01; null with none.
 */
export const waitShown = (x: number | undefined): string | null => (x !== undefined && x > 0 ? Math.max(0.01, Math.round(x * 100) / 100).toFixed(2) : null);

/** Page batch P14, item 3: the engine's bid on a card's load at the next round (NextCard.bid), or null. */
export function nextBidOf(w: World, c: Company, truck: Truck, row: BoardRow): NextBid | null {
  if (!dispatcherBids(w, c)) return null;
  const ans = wouldBidOf(w, c, truck);
  const b = ans && ans.skip === null ? ans.bids.find((x) => x.loadId === row.l.id) : undefined;
  if (!ans || !b) return null;
  // Page batch P18, item 1, and P19, item 1: where the engine read the truck's clocks at the round's minute (standingOrders.ts
  // answerClocks, with dispatcher.limits.record on for the company), the profit is the engine's own at the round (pricedAt
  // over the round's break-even), the figure its log gives the bid; two readings of one round then agree.
  const idle = answerClocks(w, c, truck, ans.roundT) !== null;
  const near = c.orders.some((o) => o.kind === "bid" && o.price.mode === "clearsNear");
  const out: NextBid = { rate: b.rate, roundT: ans.roundT, profitFd: idle ? b.profitFd : profitOver(w, truck, b.rate, row.be, row.l.miles, row.l), floor: b.floor, near };
  if (b.readyWaitPerMile !== undefined && b.readyWaitPerMile > 0) out.wait = b.readyWaitPerMile; // dispatcher.limits.readyWaitFloor
  if (b.backhaul) out.backhaul = b.backhaul; // dispatcher.backhaul
  if (bookNowFirstOn(w, c)) {
    out.first = true;
    if (b.raisedToBookNow === true) out.raised = true;
  }
  return out;
}

/**
 * Page batch P14, item 3: a card's line on its dispatcher's bid (NextCard.bid): where Book now is under the floor the bid
 * came from, that the dispatcher won't book it there; then the rate it bids at the round, and the profit at that rate if it
 * wins. Null with no bid.
 */
export function nextBidLine(w: World, x: NextCard): string | null {
  const b = x.bid;
  if (!b) return null;
  const l = x.row.l;
  // Page batch P24, item 1: Book now is read against the floor with the wait for a load ready on a later day added (the
  // look's own test, board.ts lookPick), and the wait is said beside the floor.
  const least = b.floor + (b.wait ?? 0);
  const under = l.bookNow < least - 0.005 ? PENDING.nextWontBook(l.bookNow.toFixed(2), rateShown(l, b.floor), waitShown(b.wait)) : null;
  const line = PENDING.nextBidsAt(rateShown(l, b.rate), whenAt(w, b.roundT), profitSigned(b.profitFd), under, b.near === true);
  // Page batch P18, item 7: a bid under the card's own Book now: how much more Book now makes, the card's two profits apart.
  // A won bid is paid at its own rate (board.ts award: clearedRate is the bid's rate), and the round may award it elsewhere.
  const more = Math.round(x.netFd - b.profitFd);
  // Page batch P20, item 3: where Book now first binds, the bid is never under Book now (standingOrders.ts priceLoad), so the
  // sentence never comes up; the line says instead where the ask was raised to Book now, and that the bid is the gamble for
  // more where Book now is under the floor.
  if (b.first) {
    const under = l.bookNow < least - 0.005;
    return PENDING.nextBidsFirst(rateShown(l, b.rate), whenAt(w, b.roundT), profitSigned(b.profitFd), under ? { rate: l.bookNow.toFixed(2), floor: rateShown(l, b.floor), wait: waitShown(b.wait) } : null, b.raised === true, b.near === true);
  }
  return b.rate < l.bookNow - 0.005 && more >= 1 ? `${line} ${PENDING.nextBookMore(fdFull(more))}` : line;
}

// --- Page batch P20, item 3: the next look for Book now, before the round ------------------------------------------------

let lookMemo: { w: World | null; t: number; cfg: unknown; acts: number; at: Map<number, { orders: readonly StandingOrder[]; key: string; ans: Map<number, WouldBook> }> } = { w: null, t: -1, cfg: null, acts: -1, at: new Map() };

/**
 * Page batch P23, item 1: what the fleet's answer for the looks reads of each of the company's trucks, for its memo key: the
 * place, status, next load, any hand bid (its load and rate) and the seated drivers' wish for home.
 */
function fleetKey(w: World, c: Company): string {
  return (w.trucksByCompany.get(c.id) ?? [])
    .map((t) => {
      const hand = w.manualBids.get(t.id);
      return `${t.id}:${t.place}:${t.status}:${t.nextLoadId ?? ""}:${hand ? `${hand.loadId}@${hand.rate}` : ""}:${homeKey(w, t)}`;
    })
    .join("|");
}

/**
 * Page batch P20, item 3 (the director's ruling 1): the load the company's look for Book now would book for the truck, the
 * engine's own answer (board.ts dispatcherWouldBook: the look's minute, the load, its Book now, the truck's floor it clears,
 * the empty miles and the profit at Book now as the log gives it), read as the board stands. Page batch P21: the first look
 * that books, from the next through the next round's own (board.ts lookTimesToRound, each minute's answer read as the
 * engine reads it: the floor eases with each hour the truck has no load, so a later look may book what the next one leaves).
 * Null with dispatcher.limits.bookNowFirst off for the company (dispatcherLimits.ts bookNowFirstOn: the page then reads as
 * before), with the dispatcher not bidding, or when no look through the round's books a load for the truck. Kept per game
 * minute, as wouldBidOf is.
 * Page batch P23, item 1: read for the fleet (board.ts fleetWouldBook: the looks in time order, at each the company's trucks in
 * the look's own order, a load one truck's answer takes not offered to a later truck or look), asked once for the company and
 * kept with the fleet's key (fleetKey), the company's orders and the actions applied (actsapplied.ts); the truck's entry, or
 * null where no look books it a load. So two trucks near one load are never both told the look books it.
 */
export function wouldBookOf(w: World, c: Company, t: Truck): WouldBook | null {
  if (!bookNowFirstOn(w, c) || !dispatcherBids(w, c)) return null;
  const acts = actsApplied();
  if (lookMemo.w !== w || lookMemo.t !== w.t || lookMemo.cfg !== w.cfg || lookMemo.acts !== acts) lookMemo = { w, t: w.t, cfg: w.cfg, acts, at: new Map() };
  const key = fleetKey(w, c);
  let hit = lookMemo.at.get(c.id);
  if (!hit || hit.orders !== c.orders || hit.key !== key) lookMemo.at.set(c.id, (hit = { orders: c.orders, key, ans: fleetWouldBook(w, c) }));
  return hit.ans.get(t.id) ?? null;
}

/** A load's lane with states: "Rome, GA → Lubbock, TX". */
const laneOf = (w: World, l: Load): string => `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`;

/** "40 min", "5 h", "1 d 3 h": a span of game minutes, to the hour past an hour. */
export const spanWords = (min: number): string => (min < 60 ? `${Math.max(1, Math.round(min))} min` : hoursLabel(Math.round(min / 60)));

/**
 * Page batch P20, item 6: for a load the look or a card names that is ready after the truck reaches the pickup, when it is
 * ready and about how long the truck waits there, from the engine's own plan (windows.ts canMake: the arrival and when
 * loading starts, the dock's hours counted). Null where loading starts within the hour of the arrival.
 */
export function readyWait(w: World, t: Truck, l: Load): { ready: string; wait: string } | null {
  if (l.readyT === undefined || !windowsOn(w)) return null;
  const r = canMake(w, t, l);
  if (!r.ok || r.loadT === undefined || r.loadT - r.pickupT < 60) return null;
  return { ready: whenAt(w, l.readyT), wait: spanWords(r.loadT - r.pickupT) };
}

/**
 * Page batch P20, item 3: the truck card's Leave-it line where the next look for Book now books a load for the truck before
 * the round's bids (wouldBookOf): when, the load, its Book now, the empty miles and the floor it clears, the profit as the log
 * will give it, and that another carrier may book it first; where the look is the round's own minute, that it runs before the
 * round's bids. Null where the look books nothing.
 */
export function lookLine(w: World, c: Company, t: Truck, lead = true): string | null {
  const b = wouldBookOf(w, c, t);
  if (!b) return null;
  const l = w.loads.get(b.loadId);
  if (!l) return null;
  const atRound = b.lookT === roundT(w, w.round + 1);
  const wait = readyWait(w, t, l);
  // Page batch P24, item 1: the wait for a load ready on a later day that the Book now clears over the floor (readyWaitPerMile).
  return PENDING.lookBooks(whenAt(w, b.lookT), atRound, laneOf(w, l), rateShown(l, b.bookNow), fdFull(Math.round(b.dhMi)), rateShown(l, b.floorRate), profitSigned(b.profitFd), b.mayBeSkipped, wait?.wait ?? null, lead, lookLater(w, c, b), waitShown(b.readyWaitPerMile), lookHow(w, c, t, b, l));
}

/**
 * Page batch P91: whether the look prices the truck on the load's cash cost (dispatcher.limits.cashFloor), read as the engine
 * reads the truck for the look (board.ts fleetWouldBook: answerClocks' view at the look's minute, else the truck as it
 * stands): its floor and its profit (WouldBook floorRate, profitFd) are then on the cash basis.
 */
export function lookOnCash(w: World, c: Company, t: Truck, b: WouldBook): boolean {
  if (!cashFloorShown(w)) return false;
  const v = answerClocks(w, c, t, b.lookT);
  return dispatcherFloorBasis(v?.w ?? w, c, v?.truck ?? t).basis === "cash";
}

/**
 * Page batch P91: the look's line's figures as the engine gives them: on the cash basis (lookOnCash), the floor said as on
 * cash costs and the profit as what the load adds to cash, with what the lease holds of its pay toward the owner's own
 * truck at Book now (haulwords.ts heldAt, heldClause); for a load the backhaul rule books (its mark), the truck's own floor
 * for the load it is under (the mark's ordinary floor; no figure where Book now does not show under it), never the rule's
 * least (floorRate) as the floor it clears. Null where neither applies: the line as before.
 */
function lookHow(w: World, c: Company, t: Truck, b: WouldBook, l: Load): { cash?: string; rule?: string } | null {
  const cash = lookOnCash(w, c, t, b) ? heldClause(b.profitFd, heldAt(w, t, l, b.bookNow)) : undefined;
  const rule = b.backhaul && backhaulShown(w) ? HAUL.lookRuleUnder(shownUnder(b.bookNow, b.backhaul.ordinary) ? rateShown(l, b.backhaul.ordinary) : null) : undefined;
  return cash === undefined && rule === undefined ? null : { ...(cash !== undefined ? { cash } : {}), ...(rule !== undefined ? { rule } : {}) };
}

/** Page batch P21: the look that books is later than the next one, so the floor it clears is the floor eased by then. */
function lookLater(w: World, c: Company, b: WouldBook): boolean {
  return b.lookT > nextLookT(w, c);
}

/**
 * Page batch P20, item 3: a Next load card's line where the next look books a load for the truck before the round: this card's
 * load (at its Book now, at the look's minute), or another load the look books instead, so the round's bid on this one is not
 * said. Null where the look books nothing (the card's own mark and bid lines then stand).
 */
export function nextLookLine(w: World, c: Company, t: Truck, x: NextCard): string | null {
  const b = wouldBookOf(w, c, t);
  if (!b) return null;
  const when = whenAt(w, b.lookT);
  const l = w.loads.get(b.loadId);
  if (!l) return null;
  // Page batch P91: a load the backhaul rule books (its mark) clears no eased floor: floorRate is the rule's least.
  const eased = lookLater(w, c, b) && !(b.backhaul && backhaulShown(w)) ? rateShown(l, b.floorRate) : null;
  // Page batch P24, item 1: beside the eased floor, the wait for a load ready on a later day it clears too.
  const wait = waitShown(b.readyWaitPerMile);
  if (b.loadId === x.row.l.id) return PENDING.nextLookBooksThis(when, eased, wait);
  return PENDING.nextLookBooksOther(when, laneOf(w, l), eased, wait);
}

const DAY_MIN_FLOOR = 60;
/** "Toward home" only for a load ending at least this many road miles nearer home than where the truck is free (ruling 4, rule 3). */
export const TOWARD_HOME_MI = 100;
let nextMemo: { w: World | null; t: number; acts: number; at: Map<string, { orders: readonly StandingOrder[]; cards: NextCard[] }> } = { w: null, t: -1, acts: -1, at: new Map() };

/** Whether the company's dispatcher bids now: a bid order, and not waiting for the owner's first bid by hand. */
const dispatcherBids = (w: World, c: Company): boolean => c.orders.some((o) => o.kind === "bid") && !ordersWaitForHand(w, c);
export const bidsNow = dispatcherBids;

let wouldMemo: { w: World | null; t: number; round: number; cfg: unknown; acts: number; at: Map<string, { orders: readonly StandingOrder[]; ans: DispatcherWouldBid | null }> } = { w: null, t: -1, round: -1, cfg: null, acts: -1, at: new Map() };

/**
 * Page batch P6, B1: the bid loop's own answer for the truck at the next round (standingOrders.ts dispatcherWouldBid: the
 * loads it bids on, in its order, and for each load in reach with no bid the first test that refused it), read as the
 * board stands now; null for a company the limits don't bind. Kept, as exits.ts keeps its ways out, for the world's clock
 * and round and its switches (the config), per truck (its place, status, next load and any hand bid in) and the company's
 * orders. `roundAt`: the round's minute when it is not the next round's (a test reads it on a round's own tick). Page batch
 * P6, C2: as the owner's board shows it: a bid the engine marks offBoard (it counts on another carrier's tender lapsing as
 * the round opens; the board shows the owner that load only once the tender has lapsed) is left out of `bids`, so nothing
 * the page says names or counts it.
 */
/** The seated drivers' wish for home, for the memo keys: days off ordered sets it while the clock stands on one minute. */
const homeKey = (w: World, t: Truck): string => [t.driverId, t.coDriverId].map((id) => (id > 0 && w.staff[id - 1]?.wantsHome ? 1 : 0)).join("");

export function wouldBidOf(w: World, c: Company, t: Truck, roundAt?: number): DispatcherWouldBid | null {
  // Page batch P23, item 2: dropped too when an action has been applied since (actsapplied.ts): a hand bid replaced with
  // another load or rate, a load booked by hand for another truck, an order saved inside the minute.
  const acts = actsApplied();
  if (wouldMemo.w !== w || wouldMemo.t !== w.t || wouldMemo.round !== w.round || wouldMemo.cfg !== w.cfg || wouldMemo.acts !== acts) wouldMemo = { w, t: w.t, round: w.round, cfg: w.cfg, acts, at: new Map() };
  const key = `${c.id}:${t.id}:${t.place}:${t.status}:${t.nextLoadId ?? ""}:${w.manualBids.has(t.id) ? 1 : 0}:${roundAt ?? ""}:${homeKey(w, t)}`;
  const hit = wouldMemo.at.get(key);
  if (hit && hit.orders === c.orders) return hit.ans;
  // Page batch P19, item 1: the engine reads an idle truck's clocks at the round's minute itself (standingOrders.ts
  // answerClocks, with dispatcher.limits.record on for the company): its reach, floor and driver's days out are the round's.
  const raw = roundAt === undefined ? dispatcherWouldBid(w, c, t) : dispatcherWouldBid(w, c, t, roundAt);
  const shown = raw && raw.bids.some((b) => b.offBoard) ? { ...raw, bids: raw.bids.filter((b) => !b.offBoard) } : raw;
  const ans = shown ? idleByRound(w, t, shown) : shown;
  wouldMemo.at.set(key, { orders: c.orders, ans });
  return ans;
}

/**
 * Page batch P19, item 1: the world and truck as the engine reads the truck at a round's minute `at` (the next round's by
 * default): standingOrders.ts answerClocks, the view dispatcherWouldBid reads an idle truck on (its hours with no load, its
 * reach, its floor's ease, its driver's days away and the rent week at that minute, with dispatcher.limits.record on for
 * the company); the world as it stands for any other truck, or with the switch off.
 */
export function roundView(w: World, c: Company, t: Truck, at: number = roundT(w, w.round + 1)): { w: World; t: Truck } {
  const v = answerClocks(w, c, t, at);
  return v ? { w: v.w, t: v.truck } : { w, t };
}

/** Page batch P18, item 1: the floor share the next round reads for the truck (roundView, the engine's reading). */
export function floorAtRound(w: World, c: Company, t: Truck): number {
  const view = roundView(w, c, t);
  return floorNowPct(view.w, c, view.t);
}
/**
 * Page batch P18, item 1: the truck's reach at the round the Leave-it lines read (the next round, or `roundAt`), on the
 * engine's reading for that minute (roundView). Null for a company with neither empty-mile order.
 */
export function reachAtRound(w: World, c: Company, t: Truck, roundAt?: number): ReturnType<typeof reachLimit> {
  const view = roundView(w, c, t, roundAt);
  return reachLimit(view.w, c, view.t);
}

/**
 * Page batch P16, item 1: a truck on a job is read now as planned ahead (windows.ts dispatchPlan, ahead: it also reads loads
 * ready up to the day after it is free, planLoads). One that will be free by the round's minute is idle at the round, and an
 * idle truck reads only the loads ready by the round's day (indexOpenLoads at the round's day, readyToday), and since page
 * batch P19, item 2, the days dispatcher.limits.readyAheadDays adds (readyAheadDaysOf), so its bids and refusals on loads
 * ready later are left out: the round would not read them.
 */
function idleByRound(w: World, t: Truck, ans: DispatcherWouldBid): DispatcherWouldBid {
  if (ans.skip !== null || t.status === "idle" || !windowsOn(w)) return ans;
  const free = freeOf(w, t);
  if (free.why !== null || free.run.t > ans.roundT) return ans;
  const c = w.companies[t.companyId - 1];
  const day = dayOf(ans.roundT, w.cfg) + (c ? readyAheadDaysOf(w, c) : 0);
  const later = (id: number): boolean => {
    const l = w.loads.get(id);
    return l?.readyT !== undefined && dayOf(l.readyT, w.cfg) > day;
  };
  if (!ans.bids.some((b) => later(b.loadId)) && ![...ans.wont.keys()].some(later)) return ans;
  return { ...ans, bids: ans.bids.filter((b) => !later(b.loadId)), wont: new Map([...ans.wont].filter(([id]) => !later(id))) };
}

/** A round's minute as the board's line gives it: "06:00". */
export const roundHH = (w: World, t: number): string => `${String(Math.floor((t % w.cfg.time.gameMinutesPerDay) / 60)).padStart(2, "0")}:00`;

/**
 * Page batch P6, B1: the engine's reason for a load in reach that gets no bid at the next round as a card's mark: the
 * region, the home rule and the floor (at the most it may bid) in the marks' own words; the rest as the engine names it.
 */
function markOfWhy(w: World, c: Company, truck: Truck, row: BoardRow, why: NoBidWhy): NextMark {
  if (why.kind === "home") return homePlanNow(w, c, truck).noFarther === true ? { kind: "home", none: false, lead: true } : { kind: "home", none: false };
  const radius = regionRadiusMi(w, c);
  if (why.kind === "region" && radius !== null) return { kind: "region", mi: homeMiles(w, c, row.l.destPlace), radiusMi: radius };
  if (why.kind === "floor") {
    // Page batch P24, item 1: with the wait for a load ready on a later day the engine added to the floor (readyWaitPerMile).
    const m: NextMark = { kind: "floor", rate: why.mostRate, floor: why.floorRate, yours: floorYours(w, c, truck, why.floorRate, row.be, row.l), most: true };
    if (why.readyWaitPerMile !== undefined && why.readyWaitPerMile > 0) m.wait = why.readyWaitPerMile;
    return m;
  }
  const local = why.kind === "notDispatchers" && why.why === "local" && row.l.localUntilRound > w.round;
  return { kind: "wont", why, opensT: local ? roundT(w, row.l.localUntilRound + 1) : null };
}

/**
 * The first of the dispatcher's limits that stops a board row's load for the truck (NextMark); null when none does. Page
 * batch P6, B1: where the engine's answer reads the load (dispatcherWouldBid: in the truck's reach, ready by the round's
 * day), its own reason, and null for a load it bids on; else (past its reach, ready on a later day, or a truck the loop
 * reads no load for) the page's tests below.
 */
export function nextMark(w: World, c: Company, truck: Truck, row: BoardRow, fromHub: number, fromPlace: number): NextMark | null {
  if (!dispatcherBids(w, c)) return null;
  const ans = wouldBidOf(w, c, truck);
  if (ans && ans.skip === null) {
    if (ans.bids.some((b) => b.loadId === row.l.id)) return null;
    const why = ans.wont.get(row.l.id);
    if (why) return markOfWhy(w, c, truck, row, why);
  } else if (ans?.skip === "homeNone") return { kind: "home", none: true, run: truck.status === "repositioning" };
  const radius = regionRadiusMi(w, c);
  // Page batch P4b, item 1: the region on towns, as the bid loop judges it (region.ts placeEndsInRegion, from the place the
  // truck is free in to the delivery's town), and the delivery town's miles from the home town (homeMiles).
  if (radius !== null && !placeEndsInRegion(w, c, fromPlace, row.l.destPlace)) return { kind: "region", mi: homeMiles(w, c, row.l.destPlace), radiusMi: radius };
  const lim = reachLimit(w, c, truck);
  if (lim && row.dh > lim.currentMi + 0.5) return { kind: "empty", mi: row.dh, reachMi: lim.currentMi };
  const floor = truckFloor(w, c, truck, row.l, row.be);
  // Page batch P25, item 2: Book now must clear the floor plus the wait the look adds for a load ready on a later day (lookWait).
  const wait = lookWait(w, c, truck, row.l, row.dh);
  if (row.l.bookNow < floor + wait - 0.005) {
    const m: NextMark = { kind: "floor", rate: row.l.bookNow, floor, yours: floorYours(w, c, truck, floor, row.be, row.l) };
    if (wait > 0) m.wait = wait;
    return m;
  }
  // Page batch P2, G5: the driver's home rules as the bid path reads them (truckSits.ts homePlanNow, homeAllows), so a card
  // under an idle card that says nothing in reach says why it differs.
  const home = homePlanNow(w, c, truck);
  if ((home.none || home.homewardOnly) && !homeAllows(w, c, home, fromHub, row.l)) return home.noFarther === true && !home.none ? { kind: "home", none: false, run: truck.status === "repositioning", lead: true } : { kind: "home", none: home.none, run: truck.status === "repositioning" };
  return null;
}

/**
 * Page batch P25, item 2: the wait per mile the look adds to the truck's floor for a load ready on a later day
 * (dispatcher.limits.readyWaitFloor), from the engine's planReadyWait, which reads the truck on its plan as the look reads
 * it (windows.ts dispatchPlan): an idle truck from now, the day read today; a truck on a job from its usual free time with
 * windows.planFromUsual, else none. A truck on a job the look does not plan yet is read as the look will plan it: from
 * when it is free (freeTimesOf), with its usual free time under windows.planFromUsual. 0 for a load ready on the day read
 * or with the truck there after it is ready, and for an idle truck holding its next load, which the look passes over.
 * `dh`: the empty miles from where the truck is free to the pickup.
 */
export function lookWait(w: World, c: Company, t: Truck, l: Load, dh: number): number {
  let plan = dispatchPlan(w, t);
  if (!plan && t.status !== "idle") {
    const free = freeTimesOf(w, t);
    if (free) plan = { at: t, free: null, ahead: true, startT: free.latestT, ...(w.cfg.windows?.planFromUsual === true ? { usualT: free.usualT } : {}) };
  }
  return plan ? planReadyWait(w, c, l, dh, teamOf(w, c), plan, dayOf(w.t, w.cfg)) : 0;
}

/**
 * Page batch P19, item 2: whether a load is ready on a later day than the dispatcher reads for the truck now: past today and,
 * for an idle truck of a company dispatcher.limits.readyAheadDays binds (readyAheadDaysOf), that many days past it, as the
 * bid loop and the look read an idle truck's loads (windows.ts planLoads). False with the delivery windows off.
 */
export function readyLater(w: World, c: Company, t: Truck, l: Load): boolean {
  if (l.readyT === undefined || !windowsOn(w)) return false;
  return dayOf(l.readyT, w.cfg) > dayOf(w.t, w.cfg) + (t.status === "idle" ? readyAheadDaysOf(w, c) : 0);
}

/**
 * Up to three loads the truck can make, now or after its drop, none under the card's break-even, no repeats, no label
 * twice (ruling 4, amending Q1's rule 8): (a) the best profit a day among those the dispatcher would also bid on (no
 * mark), else the best of the rest, marked; (b) the best net plus the destination's reload value (standingOrders.ts
 * lookaheadValue); (c) with the truck outside its home region or due home (standingOrders.ts homePlan), the best by (a)
 * ending at least TOWARD_HOME_MI road miles nearer home than where the truck is free; else the next by (a). Each carries
 * the first limit that stops it. Empty when nothing in reach pays. It books nothing.
 */
export function nextThree(w: World, c: Company, truck: Truck): NextCard[] {
  // Page batch P23, item 2: dropped too when an action has been applied since (actsapplied.ts).
  const acts = actsApplied();
  if (nextMemo.w !== w || nextMemo.t !== w.t || nextMemo.acts !== acts) nextMemo = { w, t: w.t, acts, at: new Map() };
  const key = `${c.id}:${truck.id}:${truck.place}:${truck.status}:${homeKey(w, truck)}`;
  const hit = nextMemo.at.get(key);
  if (hit && hit.orders === c.orders) return hit.cards;
  const free = freeOf(w, truck);
  const fromHub = w.net.places[free.place]?.market ?? truck.hub;
  const team = teamOf(w, c);
  const dayMin = w.cfg.time.gameMinutesPerDay;
  const owner = limitsShown(w);
  const cards: NextCard[] = [];
  // Page batch P3, H1: as far as the owner may book by hand for this truck (actions.ts handReachMi).
  for (const row of boardRows(w, c, truck, { dest: "any", maxDh: handReachMi(w, c, truck), query: "" })) {
    if (row.block || row.profitBook < 0) continue;
    const reach = canMake(w, truck, row.l, free);
    if (!reach.ok) continue;
    const days = Math.max(DAY_MIN_FLOOR, reach.deliverT - reach.freeT) / dayMin;
    // The producer's amendment after the tenth preview's QA: the card's arrival and loading times are the truck's own plan,
    // as the load sheet's truck line gives them (windowsui.ts truckPlan); the plan with the margin said "waits until Mon
    // 07:00 to load" for a load its sheet loads Fri 18:00. The days and the pick stay on the engine's plan.
    const run = truckPlan(w, truck, row.l, reach) ?? reach;
    const readyT = truck.status === "idle" && readyLater(w, c, truck, row.l) ? row.l.readyT! : null;
    const card: NextCard = { row, pick: "best", netFd: row.profitBook, days, perDayFd: row.profitBook / days, payFd: owner && row.draw >= 0.5 ? row.draw : null, pickupT: run.pickupT, loadT: run.loadT ?? run.pickupT, deliverByT: row.l.latestDeliveryT ?? row.l.appointmentT, readyT, outRatio: marketHeat(w, row.l.dest, row.l.equipment), mark: nextMark(w, c, truck, row, fromHub, free.place), bid: nextBidOf(w, c, truck, row) };
    if (reach.unloadT !== undefined && reach.unloadT - reach.deliverT >= 60) card.unloadT = reach.unloadT;
    cards.push(card);
  }
  const byDay = [...cards].sort((a, b) => b.perDayFd - a.perDayFd || a.row.l.id - b.row.l.id);
  // Page batch P2, G5: the first card is a load ready today when there is one.
  const today = byDay.filter((x) => x.readyT === null);
  const first = today.length ? today : byDay;
  const out: NextCard[] = [];
  const taken = new Set<number>();
  const add = (x: NextCard | undefined, pick: NextPick) => {
    if (!x) return;
    taken.add(x.row.l.id);
    out.push({ ...x, pick });
  };
  add(first.find((x) => x.mark === null) ?? first[0], "best");
  const reload = (x: NextCard) => x.netFd + lookaheadValue(w, team, x.row.l.dest, x.row.l.equipment);
  add(
    cards.filter((x) => !taken.has(x.row.l.id)).sort((a, b) => reload(b) - reload(a) || a.row.l.id - b.row.l.id)[0],
    "reload",
  );
  const radius = regionRadiusMi(w, c);
  // Page batch P4b, item 1: outside the home region by the town the truck is free in (region.ts homeMiles).
  const away = radius !== null && homeMiles(w, c, free.place) > radius;
  const dueHome = truck.driverId > 0 && homePlan(w, c, truck, { at: truck, startT: free.run.t }).homewardOnly;
  const rest = byDay.filter((x) => !taken.has(x.row.l.id));
  const homePlace = placeOfHub(c.homeHub);
  const freeToHome = placeMiles(w, free.place, homePlace);
  const homeward = away || dueHome ? rest.find((x) => placeMiles(w, x.row.l.destPlace, homePlace) <= freeToHome - TOWARD_HOME_MI) : undefined;
  if (homeward) add(homeward, "home");
  else add(rest[0], "next");
  // Page batch P4, U3: the loads the dispatcher will bid on first, then those it won't take, each in its pick's order.
  const ordered = [...out.filter((x) => x.mark === null), ...out.filter((x) => x.mark !== null)];
  nextMemo.at.set(key, { orders: c.orders, cards: ordered });
  return ordered;
}

/** A best mark's load must make at least this share of the board's biggest profit: a few FD made fast is not the best. */
export const BEST_SHARE_MIN = 0.2;

/**
 * The board's marks for a truck (ui/panels/Board.tsx): the Next load cards' own picks (nextThree) but "next", and the best's
 * profit a day for its mark. A best whose whole profit is under BEST_SHARE_MIN of the biggest profit on `rows` (unblocked,
 * at Book now) is pocket change: it gets no mark, and leads nothing.
 */
export function boardPicks(w: World, c: Company, truck: Truck, rows: readonly BoardRow[]): { picks: Map<number, NextPick>; bestDayFd: number | null } {
  const top = Math.max(0, ...rows.filter((r) => !r.block).map((r) => r.profitBook));
  const picks = new Map<number, NextPick>();
  let bestDayFd: number | null = null;
  for (const x of nextThree(w, c, truck)) {
    if (x.pick === "next") continue;
    if (x.pick === "best") {
      if (x.netFd < top * BEST_SHARE_MIN) continue;
      bestDayFd = x.perDayFd;
    }
    picks.set(x.row.l.id, x.pick);
  }
  return { picks, bestDayFd };
}

/**
 * Page batch P9, item 4: the time a Next load card's job takes, as its line gives it ("7 h", "3 d 3 h"): the card's own span
 * (NextCard.days, from when the truck is free to its arrival at the receiver, at least an hour), the span its profit a day
 * (perDayFd, the "Most profit a day" rank) is worked out over, to the nearest hour, so the rank and the line can't disagree.
 */
export const nextTakes = (x: NextCard): string => hoursLabel(Math.max(1, Math.round(x.days * 24)));

/**
 * The writer's pass of 2026-12-21: the one line for the truck's next load while
 * nothing is booked for it, never "Next:". The load the next look for Book now books (wouldBookOf), if it's still there then;
 * else the first card (nextThree) and what it hangs on: the round's bid (NextCard.bid), or a limit that stops the dispatcher
 * (its mark), which leaves it the owner's to book; else the best in reach, and nothing promised.
 */
export function eyeingLine(w: World, c: Company, t: Truck, x: NextCard): string {
  const laneOfIds = (from: number, to: number): string => PENDING.nextCardLane(placeWithState(w, from), placeWithState(w, to));
  const look = wouldBookOf(w, c, t);
  const ll = look ? w.loads.get(look.loadId) : undefined;
  if (look && ll) return COCKPIT_WORDS.eyeingLook(laneOfIds(ll.originPlace, ll.destPlace), profitSigned(look.loadId === x.row.l.id ? x.netFd : look.profitFd), whenAt(w, look.lookT));
  const lane = laneOfIds(x.row.l.originPlace, x.row.l.destPlace);
  if (x.bid) return COCKPIT_WORDS.eyeingBid(lane, profitSigned(x.bid.profitFd), whenAt(w, x.bid.roundT));
  return x.mark ? COCKPIT_WORDS.bestYours(lane, profitSigned(x.netFd)) : COCKPIT_WORDS.best(lane, profitSigned(x.netFd));
}

/**
 * The writer's pass of 2026-12-21: the pay card's line where the truck already has its next load in hand (booked as the
 * card's load was delivered, or booked ahead): that load, never a look ahead past it. Null with none.
 */
export function bookedNextLine(w: World, t: Truck): string | null {
  const id = t.status !== "idle" && t.loadId !== null ? t.loadId : t.nextLoadId;
  const l = id !== undefined && id !== null ? w.loads.get(id) : undefined;
  return l ? COCKPIT_WORDS.nextBooked(PENDING.nextCardLane(placeWithState(w, l.originPlace), placeWithState(w, l.destPlace))) : null;
}

/** Whether the truck's next slot is open for the list: crewed, and free to book (windowsui.ts boardable). */
export const slotOpen = (w: World, t: Truck): boolean => crewed(t) && boardable(w, t);

/** A place with its state: "Cedar Rapids, IA"; a section of a city with its city first, "Chicago (New City), IL" (placewords.ts). */
export const placeWithState = (w: World, p: number): string => placeLabel(w.net, p);

/**
 * Page batch P15, item 10: under the form's "Head for home after", what it does, from the engine's rules and the company's
 * own home rule (its restDays; standingOrders.ts homePlan, labor.ts dailyDrivers and homeArrival).
 */
export function homeAfterLine(w: World, c: Company): string {
  const k = w.cfg.labor.dueHomePlan;
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  return PENDING.homeAfterRule(k?.enabled ? k.leadDays : null, hm?.restDays ?? w.cfg.fatigue.resetDays, fdFull(w.cfg.map.nearbyRadiusMi));
}

/** A card's mark in words: the first limit that stops it (ruling 4, rule 4). */
export function nextMarkLine(w: World, c: Company, m: NextMark, t?: Truck, x?: NextCard): string {
  if (m.kind === "region") return PENDING.nextWontRegion(fdFull(m.mi), placeWithState(w, placeOfHub(c.homeHub)), fdFull(m.radiusMi));
  // Page batch P20, item 3: with Book now first, a load past the reach whose Book now pays (a card's profit is never under 0)
  // is the owner's to book: the card gives its profit and says so. The owner's hand reach covers every card (nextThree).
  if (m.kind === "empty") return PENDING.nextWontEmpty(fdFull(m.mi), fdFull(m.reachMi), x && bookNowFirstOn(w, c) ? profitSigned(x.netFd) : null);
  if (m.kind === "home" && m.lead === true) return PENDING.nextWont(PENDING.wontHomeNoFarther);
  if (m.kind === "home") return PENDING.nextWontHome(m.none, fdFull(w.cfg.map.nearbyRadiusMi), m.run === true);
  if (m.kind === "wont" && t && x && bookNowFirstOn(w, c)) {
    const said = wontFirst(w, c, t, x, m.why);
    if (said) return said;
  }
  if (m.kind === "wont") return PENDING.nextWont(wontWords(w, m.why, m.opensT));
  if (m.most) return PENDING.nextWont(PENDING.wontFloorMost(ceilingShown(m.rate), m.floor.toFixed(2), m.yours ?? null, waitShown(m.wait)));
  // Page batch P14, item 3: Book now under the floor, on a load the engine's answer does not read now (past the reach, ready
  // on a later day, a truck it reads no load for): the dispatcher won't book it, which is all the page can say; it may yet
  // bid on it at a later round, so not "won't take it".
  return PENDING.nextWontFloor(m.rate.toFixed(2), m.floor.toFixed(2), m.yours ?? null, waitShown(m.wait));
}

/**
 * Page batch P20, item 3: with Book now first, two of the engine's reasons said with what the look does. "closes": the pickup
 * closes before the next round; with Book now under the truck's floor for it now (truckSits.ts truckFloor) the look won't
 * book it either, so the dispatcher leaves it; with Book now at or over the floor, the next look's own answer (wouldBookOf)
 * did not name it. "cantMake": the engine's own test from the round (windows.ts canMake on the round's reading, roundView):
 * which time the truck misses, when it would be there, and the time the planner needs it by (the load's close less
 * windows.planMarginMinutes). Null where neither applies, or the test from the round passes (the old words then).
 */
function wontFirst(w: World, c: Company, t: Truck, x: NextCard, why: NoBidWhy): string | null {
  const l = x.row.l;
  const round = roundHH(w, roundT(w, w.round + 1));
  if (why.kind === "closes" && l.latestPickupT !== undefined) {
    // Page batch P21: where a look before the pickup closes books this load, the card says the look (wouldBookOf; the mark is
    // not drawn), so this line is said only where none does. The floor is the truck's floor for it at the last look before
    // the close, on the engine's reading for that minute (answerClocks), the lowest it gets in time; with no look before the
    // close, the floor now.
    const close = l.latestPickupT;
    const b = wouldBookOf(w, c, t);
    if (b && b.loadId === l.id) return PENDING.nextLookBooksThis(whenAt(w, b.lookT), lookLater(w, c, b) ? rateShown(l, b.floorRate) : null, waitShown(b.readyWaitPerMile));
    const looks = lookTimesToRound(w, c).filter((at) => at < close);
    const last = looks[looks.length - 1];
    const v = last !== undefined ? answerClocks(w, c, t, last) : null;
    const floor = v ? truckFloor(v.w, c, v.truck, l, x.row.be) : truckFloor(w, c, t, l, x.row.be);
    // Page batch P25, item 2: plus the wait that look adds for a load ready on a later day than it reads (lookWait).
    const wait = v ? lookWait(v.w, c, v.truck, l, x.row.dh) : lookWait(w, c, t, l, x.row.dh);
    const eased = last !== undefined && last > nextLookT(w, c) && v !== null;
    return PENDING.wontClosesFirst(whenAt(w, close), round, l.bookNow < floor + wait - 0.005 ? rateShown(l, floor) : null, eased, waitShown(wait));
  }
  if (why.kind === "cantMake") {
    const v = roundView(w, c, t);
    const r = canMake(v.w, v.t, l);
    if (r.ok || (r.why !== "pickup" && r.why !== "delivery")) return null;
    const margin = w.cfg.windows?.planMarginMinutes ?? 0;
    const close = r.why === "pickup" ? l.latestPickupT : l.latestDeliveryT;
    // The deadline reads the arrival with docks.lateFromArrival (live); off, the end of unloading, which the answer does not give.
    if (close === undefined || (r.why === "delivery" && !w.cfg.docks.lateFromArrival)) return null;
    const at = r.why === "pickup" ? r.pickupT : r.deliverT;
    const need = close - margin;
    return PENDING.wontCantMakeFirst(r.why, whenAt(w, at), spanWords(Math.max(1, at - need)), whenAt(w, need), margin > 0 ? spanWords(margin) : null, whenAt(w, close));
  }
  return null;
}

/**
 * Page batch P6, B1: the engine's reason a load in reach gets no bid at the next round (NoBidWhy) as the clause after "Your
 * dispatcher won't take it: "; `opensT`, for a load held for local carriers, when it opens to everyone.
 */
export function wontWords(w: World, why: NoBidWhy, opensT: number | null = null): string {
  switch (why.kind) {
    case "closes":
      return PENDING.wontCloses;
    case "notDispatchers":
      // Since engine amendment 8 the answer has no entry for a load tendered to another carrier or held for a brokerage's
      // answer (the owner's board doesn't show it); the type still names them, so they get no words.
      return why.why === "tendered" || why.why === "held" ? "" : PENDING.wontNotDispatchers(why.why, opensT !== null ? whenAt(w, opensT) : null);
    case "home":
      return PENDING.wontHome;
    case "cantMake":
      return PENDING.wontCantMake;
    case "region":
      return PENDING.wontRegion;
    case "order":
      return PENDING.wontOrder;
    case "floor":
      return PENDING.wontFloorMost(ceilingShown(why.mostRate), why.floorRate.toFixed(2), null, waitShown(why.readyWaitPerMile));
    case "overCeiling":
      return PENDING.wontOverCeiling;
    case "ownFloor":
      return PENDING.wontOwnFloor;
    case "pastBids":
      return PENDING.wontPastBids(w.cfg.board.maxBidsPerTruckPerRound);
  }
}

/**
 * Page batch P4, U2: the owner's floor pick in whole percent over break-even when a floor shown (`nowShare`, its share
 * over break-even) reads under it, eased as the truck sits (standingOrders.ts floorRate at its desperation); else null.
 */
export function floorPickEased(c: Company, nowShare: number): number | null {
  const pick = Math.round((find(c.orders, "floor")?.breakEvenPlusPct ?? 0) * 100);
  return pick > 0 && Math.max(0, Math.round(nowShare * 100)) < pick ? pick : null;
}

/**
 * Page batch P4b, item 2: beside a floor eased under the owner's pick (`yours`, whole percent), what eased it, from the
 * engine's parts (standingOrders.ts desperationParts): the larger part, the hours without a load (its own clock, worded as
 * the idle card's "no load for") or the driver's days from home, the idle part on a tie; halved at home. With no part
 * easing it, the pick alone, as P4 said it.
 */
export function easedYours(w: World, c: Company, t: Truck, yours: number, under: boolean | string = false): string {
  const p = desperationParts(w, c, t);
  if (!(p.value > 0)) return PENDING.limitsFloorYours(yours);
  // Page batch P18, item 8: at home the away part counts no days from home (the engine's count resets at the day's end).
  const cause = p.idle.part >= p.away.part ? PENDING.easedNoLoad(hoursLabel(p.idle.hours)) : p.atHome ? PENDING.easedAwayHome : PENDING.easedAway(plural(Math.floor(p.away.days), "day"));
  return PENDING.limitsFloorEased(yours, cause, p.atHome, under);
}

/**
 * Page batch P23, item 4: the bracket beside a truck's floor for a load (`floor`, a rate a mile, on the load's break-even
 * `be`): what eased it under the owner's pick (floorPickEased, easedYours), and where the floor stands under break-even (the
 * cheap way out ticked, a load into a busier market: truckSits.ts truckFloor with dispatcher.limits.readersFloor, the bid
 * loop's floor), that it does, in the cheap way out's words; null where neither applies.
 */
export function floorYours(w: World, c: Company, t: Truck, floor: number, be: number, l?: Load): string | null {
  // Page batch P91: with the load, the words for what took it under break-even (haulwords.ts underCause: the cash basis,
  // the backhaul rule's least, or the cheap way out); without it, the cheap way out's.
  const under = be > 0 && floor < be - 0.005 ? (l ? underCause(w, c, t, l, floor, be) : true) : false;
  const pick = floorPickEased(c, be > 0 ? floor / be - 1 : 0);
  if (pick !== null) return easedYours(w, c, t, pick, under);
  return under === false ? null : under === true ? PENDING.floorUnderBreakEven : under;
}

/**
 * Under the cards: when the dispatcher books instead and inside which limits, its empty miles as they are now and that
 * they have widened while the truck sits (dispatcherLimits.ts reachLimit), or that it is off and the truck waits. "Off":
 * no bid order, or the orders wait for the owner's first bid by hand (standingOrders.ts ordersWaitForHand).
 */
export function insteadLine(w: World, c: Company, t: Truck, first: NextCard | null = null): string {
  const bid = find(c.orders, "bid");
  if (!bid || ordersWaitForHand(w, c)) return PENDING.nextLoadsOff;
  const r = regionRadiusMi(w, c);
  // The producer's amendment after the eleventh preview's QA: a truck whose driver is due home takes only loads toward
  // home (standingOrders.ts homePlan, as the bid path reads it from when the truck is free), and the line says so; it read
  // "loads that end anywhere" under an idle card that said "takes only loads toward home".
  const hp = t.driverId > 0 ? homePlan(w, c, t, { at: t, startT: freeOf(w, t).run.t }) : null;
  const home = hp !== null && hp.homewardOnly;
  // Page batch P20, item 8: in the lead days with labor.homeRun.leadNoFarther (HomePlan.noFarther), the engine takes a load
  // that ends inside the home radius or no farther from home than where the truck is free (standingOrders.ts homeTakes).
  const homePlace = placeWithState(w, placeOfHub(c.homeHub));
  const where = home && hp!.noFarther === true ? PENDING.limitsWhereNoFarther(homePlace, fdFull(w.cfg.map.nearbyRadiusMi)) : home ? PENDING.limitsWhereHome : r === null ? PENDING.limitsWhereAnywhere : PENDING.limitsWhereWithin(fdFull(r), homePlace);
  const lim = reachLimit(w, c, t);
  // Page batch P18, item 1: an idle truck's rules are the round's: the reach and the floor it will bid with there. Page batch
  // P19, item 1: read on the engine's own reading for the round (answerClocks; null where it reads the truck as it stands).
  // Where the reach is wider by then, the line gives that reach, "by then", with the owner's figure and why it grows.
  const v = answerClocks(w, c, t, roundT(w, w.round + 1));
  const view = v ? { w: v.w, t: v.truck } : null;
  const then = view ? reachLimit(view.w, c, view.t) : null;
  const grows = lim !== null && then !== null && then.currentMi > lim.currentMi + 0.5;
  const mi = grows ? then!.currentMi : lim ? lim.currentMi : bid.maxDeadheadMi;
  // Page batch P2, G4: "widened" only when the limit now is past the owner's figure (reach.capMi can hold it there).
  const widened = grows ? PENDING.nextReachByThen(fdFull(lim!.ownerMi), w.cfg.bookNow.desperation.idleHours) : lim && lim.currentMi > lim.ownerMi + 0.5 ? PENDING.nextReachWidened(fdFull(lim.ownerMi)) : null;
  const fw = view?.w ?? w;
  const ft = view?.t ?? t;
  const now = floorNowPct(fw, c, ft);
  const yours = floorPickEased(c, now);
  const floorWords = PENDING.limitsFloorWords(Math.round(now * 100));
  const easedNow = yours !== null ? easedYours(fw, c, ft, yours) : null;
  // The eased words are the round's: wherever they differ from the words as things stand now (the floor eased further by
  // then, or the same floor with the round's count of hours), they end "by then".
  const yoursAtNow = view ? floorPickEased(c, floorNowPct(w, c, t)) : null;
  const easedAtNow = yoursAtNow !== null ? easedYours(w, c, t, yoursAtNow) : null;
  const eased = easedNow !== null && view && easedNow !== easedAtNow ? PENDING.easedByThen(easedNow) : easedNow;
  const rules = PENDING.insteadRules(where, floorWords, fdFull(mi), widened, eased, grows);
  const ruleLine = (): string => PENDING.nextLoadsInstead(whenAt(w, nextRoundT(w)), where, floorWords, fdFull(mi), widened, eased, false, grows);
  // Page batch P6, B1 / P15, item 1 / P16, item 1: the engine's answer for the truck at the next round (wouldBidOf). Page
  // batch P16, item 1: a truck on a job reads it too. P7's amendment kept the rules' line for a truck on a job with no bid to
  // name: its three misses were notFree answers (the truck not yet free within windows.planAheadHoursHuman of the reading,
  // windows.ts dispatchPlan) read as empty ones, and a truck free by the round is read as idle at it (idleByRound).
  const ans = wouldBidOf(w, c, t);
  const job = t.status !== "idle";
  if (!ans) return ruleLine();
  // Page batch P20, item 3: with Book now first, the next look for Book now comes before the round's bids (every
  // bookNow.autoEveryHours, and at the round before its bids): where it books a load for the truck, that is what happens first.
  const look = lookLine(w, c, t);
  if (look) return look;
  // Page batch P18, item 3: days off ordered, the truck idle or free outside the home radius: what the home rule does.
  if (ans.skip === null || ans.skip === "notFree") {
    const home = homeRunLine(w, c, t, ans);
    if (home) return home;
  }
  if (ans.skip === "notFree" && job) {
    const line = notFreeLine(w, c, t, rules);
    if (line) return line;
  }
  // The producer's amendment: a truck the round reads no load for (the answer's skip) is never told "your dispatcher bids
  // at" that round. A driver on days off, or due home with the truck home (standingOrders.ts BidSkip daysOff, homeNone):
  // no bid until the days off end, with the days left as the truck's card counts them (board.ts daysOffLeft). Any other
  // skip: no bid at that round as things stand, then the rules. On home time the line read "bids at Fri 06:00" for three
  // rounds running and no bid was placed.
  if (ans.skip === "daysOff" || ans.skip === "homeNone") {
    // The producer's amendment to P18: a truck still running home empty is not on days off and its driver is not home yet;
    // the days off start as it goes idle there (labor.ts homeArrival), and no bid is placed for it before they end.
    if (t.status === "repositioning") return PENDING.insteadHomeRunEnds(find(c.orders, "homeTime")?.restDays ?? w.cfg.fatigue.resetDays);
    // Page batch P28, items 2 and 4: a truck still on its load home (the round reads it at home: homeNone) is not on days
    // off yet; they start when it delivers there.
    if (ans.skip === "homeNone" && t.status !== "idle" && !resting(w, t)) return PENDING.insteadHomeDeliveryEnds(find(c.orders, "homeTime")?.restDays ?? w.cfg.fatigue.resetDays);
    // Page batch P18, item 8: the days off by the engine's clock where an end is set (windowsui.ts daysOffClockWords).
    const clock = daysOffClockWords(w, c, t);
    return clock ? PENDING.insteadDaysOffClock(clock, rules) : PENDING.insteadDaysOff(daysOffLeft(w, t), rules);
  }
  if (ans.skip !== null) return PENDING.insteadSkip(whenAt(w, ans.roundT), rules);
  const when = whenAt(w, ans.roundT);
  // What follows if it wins none: an idle truck sits, a truck on a job sits once it is empty, and an idle truck under a
  // standing notice that runs (noticeGoes) runs empty as that line says, so nothing here says it sits.
  const sits: "idle" | "job" | "runs" = job ? "job" : noticeGoes(w, c, t) ? "runs" : "idle";
  const skip = ans.mayBeSkipped ? PENDING.sitMayBeSkipped : null;
  // Page batch P24, item 2: with the look after the round, a truck that wins none is looked for again in the round's minute.
  const after = lookAfterShown(w, c);
  // Page batch P27, item 2: with the Book-now order, the next look before the round, named in the no-load line.
  const lookFirst = nextLookBefore(w, c, ans);
  if (first === null) {
    // No card (nothing in reach pays by the cards' test): an idle truck's cards above speak for it, so the rules' line; a
    // truck on a job, what the round holds, as under a card the round places no bid on, with no "not this one".
    if (!job) return ruleLine();
    if (ans.bids.length === 0) {
      shownBids(w, c, t, []);
      return PENDING.insteadNoBid(when, rules, sits, after, lookFirst);
    }
    const best = otherBidsBest(w, c, t, ans);
    shownBids(w, c, t, best.top ? [best.top] : []);
    return PENDING.insteadOtherBids(when, ans.bids.length, best.priced, best.top, rules, sits, skip, false, after);
  }
  const own = ans.bids.find((b) => b.loadId === first.row.l.id);
  // Page batch P16, item 1(b): the card's own line gives its bid and its profit (nextBidLine), so the line under the cards
  // says only what that line does not: the round's other bids, the most one of them can win where that is more than the
  // card's, that the truck wins one load at most, and that it may win none.
  if (own && first.bid) {
    const best = otherBidsBest(w, c, t, ans, own.loadId);
    const top = best.top && best.top.profitFd > first.bid.profitFd + 0.5 ? best.top : null;
    const l = first.row.l;
    shownBids(w, c, t, [{ loadId: l.id, lane: `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`, profitFd: first.bid.profitFd }, ...(top ? [top] : [])]);
    return PENDING.insteadAlsoBids(when, ans.bids.length - 1, best.priced, top, sits, skip, after);
  }
  // A card whose load the answer bids on but whose own bid line is missing: the rules' line, as before.
  if (own) return ruleLine();
  // Page batch P15, item 1, and P16, item 1(a) and (c): under a first card the round places no bid on, what the round holds
  // as the board stands: no bid at all, or its bids on other loads, how many, and the most one of them can make if it wins
  // (the truck takes one load a round at most). The rules follow as its limits.
  if (ans.bids.length === 0) {
    shownBids(w, c, t, []);
    return PENDING.insteadNoBid(when, rules, sits, after, lookFirst);
  }
  const best = otherBidsBest(w, c, t, ans);
  shownBids(w, c, t, best.top ? [best.top] : []);
  return PENDING.insteadOtherBids(when, ans.bids.length, best.priced, best.top, rules, sits, skip, true, after);
}

/**
 * Page batch P27, item 3: the Leave-it line for a truck on a job whose Next load block has no card (`cards`, nextThree, empty:
 * nothing on the board it can make pays it): insteadLine with no card, which says what the dispatcher does for it at its
 * next look and round. Null for an idle truck (its Ways out rows and line stand there), with a card, or where the block is
 * not drawn (the limits not shown, no crew, or a next load already held).
 */
export function jobNoCardLine(w: World, c: Company, t: Truck, cards: readonly NextCard[]): string | null {
  if (t.status === "idle" || cards.length > 0 || !limitsShown(w) || !slotOpen(w, t)) return null;
  return insteadLine(w, c, t);
}

/**
 * Page batch P27, item 2: the company's next look for Book now (board.ts nextLookT, the engine's own minute) where it comes
 * before the round the answer reads (`ans`, wouldBidOf), with the look's step in hours (bookNow.autoEveryHours); null where
 * nextLookHH gives no look (no order to book, the switch off, the truck passed over) or the next look is the round's own.
 */
export function nextLookBefore(w: World, c: Company, ans: DispatcherWouldBid): { at: string; every: number } | null {
  if (nextLookHH(w, c, ans) === null) return null;
  const at = nextLookT(w, c);
  return at < ans.roundT ? { at: whenAt(w, at), every: w.cfg.bookNow.autoEveryHours } : null;
}

/**
 * Page batch P24, item 2: whether the company's look for Book now also runs at each round once the round's new loads are
 * posted (dispatcherLimits.ts lookAfterRoundOn; board.ts autoBook, in the round's own minute), with an order to book and the
 * dispatcher bidding. No engine reader answers that look ahead (its freight is not yet posted), so the Leave-it lines say
 * it runs in place of the truck sitting past the round.
 */
export function lookAfterShown(w: World, c: Company): boolean {
  return lookAfterRoundOn(w, c) && find(c.orders, "bookNow") !== undefined && dispatcherBids(w, c);
}

/**
 * Page batch P16, item 1(d): a truck on a job that the engine's answer does not read yet (skip notFree: windows.ts
 * dispatchPlan plans a truck on a job only once it is free within windows.planAheadHoursHuman of the reading, or
 * planAheadHours for a company the limits don't bind): when it is free by the engine's own figure (freeOf), and the first
 * round at or after that many hours before it, the round the dispatcher first bids for it at as things stand. Null when the
 * engine gives no free time (freeOf's why), or for a truck it does not plan ahead at all.
 */
function notFreeLine(w: World, c: Company, t: Truck, rules: string): string | null {
  const k = w.cfg.windows;
  if (!windowsOn(w) || !k || t.nextLoadId !== undefined) return null;
  const free = freeOf(w, t);
  if (free.why !== null) return null;
  const hours = w.cfg.dispatcher.limits.enabled && c.human ? k.planAheadHoursHuman : k.planAheadHours;
  // Page batch P20, item 5 (windows.planFromUsual, ruling 4): a person's truck is planned once its usual free time
  // (windows.ts freeTimesOf usualT: the dwells and a missed slot's wait at the middle of their ranges) is within the hours,
  // and held to what it can make from the latest (latestT, freeOf's). Off, the latest only, as before.
  const two = usualShown(w, c) ? freeTimesOf(w, t) : null;
  const from = (two ? two.usualT : free.run.t) - hours * 60;
  let r = w.round + 1;
  for (let i = 0; i < 200 && roundT(w, r) < from; i++) r++;
  // The producer's amendment to P17: days off ordered (a seated driver's wantsHome) and the job in hand ends inside the
  // home radius. The days off start as the truck goes idle there (labor.ts homeArrival, standingAtHome: the engine's
  // test by the hubs, ledger.ts hubAtHome), and a truck on days off is passed over, so the round named is no promise:
  // the dispatcher bids at it only if the load has not delivered by then.
  const seated = [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
  const endHub = w.net.places[free.place]?.market;
  if (seated.some((d) => d.wantsHome) && endHub !== undefined && hubAtHome(w, c, endHub)) {
    const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
    // A truck running home empty holds no load: the same rule, in the run's words.
    const days = hm?.restDays ?? w.cfg.fatigue.resetDays;
    // Page batch P28, item 4: with labor.dueHomePlan, once the truck is planned (within the planning window) it is read where
    // it will be free, at home, and a due driver at home gets no bid (standingOrders.ts homePlan none, BidSkip "homeNone"),
    // so the round named would never see a bid: no bid until the days off end, as the line says once the round reads it.
    if (w.cfg.labor.dueHomePlan?.enabled) return t.status === "repositioning" ? PENDING.insteadHomeRunEnds(days) : PENDING.insteadHomeDeliveryEnds(days);
    return t.status === "repositioning" ? PENDING.insteadHomeOnArrival(days, whenAt(w, roundT(w, r))) : PENDING.insteadHomeOnDelivery(days, whenAt(w, roundT(w, r)));
  }
  const look = lookAhead(w, c, from);
  if (two) return PENDING.insteadNotFreeUsual(whenAt(w, two.usualT), two.latestT - two.usualT >= 60 ? whenAt(w, two.latestT) : null, hours, whenAt(w, roundT(w, r)), rules, look);
  if (look) return PENDING.insteadNotFree(hours, whenAt(w, free.run.t), whenAt(w, roundT(w, r)), rules, look);
  return PENDING.insteadNotFree(hours, whenAt(w, free.run.t), whenAt(w, roundT(w, r)), rules);
}

/**
 * Page batch P22, item 2: with dispatcher.limits.bookNowFirst for the company (bookNowFirstOn) and an order to book, the
 * looks for Book now (board.ts autoBook every bookNow.autoEveryHours, and lookBeforeRound at a round before its bids) book
 * for a truck on a job once windows.ts dispatchPlan plans it (from `from`, the planning window's start), as for an idle
 * truck: lookPick reads the truck as it will stand when free, and books the load that pays it most whose Book now is at
 * least its floor times one plus the order's own margin. The first look at or after `from` on the looks' grid, the step
 * in hours, and the margin ("5%", or null at none). Null without the switch or the order (the words as before).
 */
function lookAhead(w: World, c: Company, from: number): NotFreeLook | null {
  const book = find(c.orders, "bookNow");
  if (!book || !bookNowFirstOn(w, c) || ordersWaitForHand(w, c)) return null;
  const every = w.cfg.bookNow.autoEveryHours;
  const step = every * 60;
  const first = Math.max(Math.ceil(from / step), Math.floor(w.t / step) + 1) * step;
  return { first: whenAt(w, first), every, margin: book.breakEvenPlusPct > 0 ? `${Math.round(book.breakEvenPlusPct * 100)}%` : null };
}

/**
 * Page batch P22, item 5: the hour of the company's next look for Book now (board.ts nextLookT) for an idle truck's card,
 * with dispatcher.limits.bookNowFirst for the company, an order to book and the dispatcher bidding, where the round's answer
 * for the truck (`ans`, wouldBidOf) reads it (no skip, or the dispatch team's coverage, which the look draws for too); null
 * otherwise (no look books for a truck on days off, held for a hand bid or holding its next load: board.ts lookPick).
 */
export function nextLookHH(w: World, c: Company, ans: DispatcherWouldBid | null): string | null {
  if (!ans || (ans.skip !== null && ans.skip !== "coverage") || !find(c.orders, "bookNow") || !bookNowFirstOn(w, c) || !dispatcherBids(w, c)) return null;
  return roundHH(w, nextLookT(w, c));
}

/**
 * Page batch P20, item 5: whether the planner's two free times bind the company (windows.planFromUsual, read by
 * windows.ts dispatchPlan for a person's company the dispatcher's limits bind).
 */
export const usualShown = (w: World, c: Company): boolean => windowsOn(w) && w.cfg.windows?.planFromUsual === true && w.cfg.dispatcher.limits.enabled && c.human;

/**
 * Page batch P18, item 10: under the Leave-it line of a truck on a load not yet planned, where the engine's free time
 * (windows.ts freeOf) is more than 6 hours past the strip's ETA (rolling.ts deliveryEtaMin), what the free time counts that
 * the ETA does not. Null otherwise.
 */
export function freeCountsLine(w: World, c: Company, t: Truck): string | null {
  if (!windowsOn(w) || t.status === "idle" || t.nextLoadId !== undefined || t.loadId === null) return null;
  const cur = w.loads.get(t.loadId);
  if (!cur) return null;
  const free = freeOf(w, t);
  if (free.why !== null) return null;
  const eta = deliveryEtaMin(w, t, c, cur);
  // Page batch P20, item 5: with windows.planFromUsual, the usual free time, which the Leave-it line leads with.
  const two = usualShown(w, c) ? freeTimesOf(w, t) : null;
  if (two) return two.usualT - eta > 6 * 60 ? PENDING.freeCountsUsual(whenAt(w, two.usualT), whenAt(w, eta)) : null;
  return free.run.t - eta > 6 * 60 ? PENDING.freeCounts(whenAt(w, free.run.t), whenAt(w, eta)) : null;
}

// --- Page batch P18, item 3: days off ordered, the home rule's run ------------------------------------------------------

/** Days off ordered for the truck: a seated driver who wants home (Staff.wantsHome; labor.ts, the send-home order). */
export function daysOffOrdered(w: World, t: Truck): boolean {
  return [t.driverId, t.coDriverId].some((id) => id > 0 && w.staff[id - 1]?.wantsHome === true);
}

/**
 * Page batch P18, item 3: what the home rule does for a truck with days off ordered, as things stand (board.ts maybeReposition,
 * read through ledger.ts homeRunRule): from where it is idle (an idle truck's town, or where a truck on a job is free by the
 * engine's own figure, windows.ts freeOf), at the first round it stands idle there the bid loop bids only on loads toward home;
 * the run home empty comes at that round where the hub is within fatigue.homeward.deadheadWithinMi of home, else at the round
 * its idle rounds (Truck.idleRounds, one more each round it stands idle, 0 again as it delivers) reach
 * fatigue.homeward.deadheadAfterRounds, and with labor.homeRun.noticeRounds over 0 that many rounds after it (the run is
 * posted then; once posted, the notice's own round and figures). `runT`, that round's minute; `first`, whether it is the
 * first round; the run's miles
 * and cash as the page prices an empty run (rolling.ts emptyRun), and the days off (the home rule's restDays, else
 * fatigue.resetDays). Null without days off ordered, for a truck holding its next load, with no free time, or where the truck
 * stands (or is free) inside the home radius: the days off start there.
 */
// Page batch P28, item 4: `postT`, the minute the run's notice is posted (labor.homeRun.noticeRounds rounds before it goes,
// board.ts postHomeRun), or null where it is posted already or the switch posts none.
export interface HomeRunPlan {
  job: boolean;
  fromPlace: number;
  runT: number;
  postT: number | null;
  first: boolean;
  rounds: number;
  mi: string;
  fd: string;
  days: number;
}
export function homeRunPlan(w: World, c: Company, t: Truck): HomeRunPlan | null {
  if (!daysOffOrdered(w, t) || t.nextLoadId !== undefined || t.status === "parked" || t.status === "listed" || t.status === "retired") return null;
  const job = t.status !== "idle";
  const hm = find(c.orders, "homeTime");
  const days = hm?.restDays ?? w.cfg.fatigue.resetDays;
  // Page batch P19, item 3: a run home the home rule has posted (labor.homeRun.noticeRounds; labor.ts homeOrderOf's run, the
  // truck's notice via "home") goes at its own round with its own figures, as posted.
  const posted = job ? null : homeOrderOf(w, t)?.run;
  if (posted) {
    const fd = limitsShown(w) ? posted.cashFd : posted.costFd;
    return { job, fromPlace: t.place, runT: posted.dueT, postT: null, first: posted.round === w.round + 1, rounds: t.idleRounds + posted.round - w.round, mi: fdFull(Math.round(posted.emptyMi)), fd: fdFull(Math.round(fd)), days };
  }
  let fromPlace = t.place;
  let fromHub = t.hub;
  let r = w.round + 1;
  let idle0 = t.idleRounds;
  if (job) {
    const free = freeOf(w, t);
    if (free.why !== null) return null;
    fromPlace = free.place;
    fromHub = w.net.places[free.place]?.market ?? t.hub;
    for (let i = 0; i < 200 && roundT(w, r) < free.run.t; i++) r++;
    idle0 = 0;
  }
  const rule = homeRunRule(w, c, fromHub);
  if (rule === "home") return null;
  const k = w.cfg.fatigue.homeward.deadheadAfterRounds;
  // Page batch P19, item 3: at the round the rule would run it, with labor.homeRun.noticeRounds over 0 it posts the run that
  // many rounds ahead instead, and the run goes then (board.ts maybeReposition, postHomeRun).
  const notice = homeRunNoticeRounds(w, c);
  const ahead = (rule === "runs" ? 0 : Math.max(0, k - idle0 - 1)) + notice;
  const run = emptyRun(w, t, fromHub, c.homeHub);
  return { job, fromPlace, runT: roundT(w, r + ahead), postT: notice > 0 ? roundT(w, r + ahead - notice) : null, first: ahead === 0, rounds: job ? ahead + 1 : idle0 + ahead + 1, mi: run.mi, fd: run.fd, days };
}

/**
 * Page batch P18, item 3: the Leave-it line with days off ordered and the truck idle, or free, outside the home radius
 * (homeRunPlan): the bid loop bids only on loads toward home (standingOrders.ts homePlan), so for an idle truck the round's
 * answer (wouldBidOf) is those bids; then the run home empty, at the round and with the figures homeRunPlan gives, if it gets
 * none. Never "the truck may sit": the engine runs it home. Null where homeRunPlan is null.
 */
export function homeRunLine(w: World, c: Company, t: Truck, ans: DispatcherWouldBid | null, lead = true): string | null {
  const plan = homeRunPlan(w, c, t);
  if (!plan) return null;
  const runAt = whenAt(w, plan.runT);
  let bids: string | null = null;
  let run: string;
  // Page batch P22, item 1: the same in fewer words, for a line that runs past six lines: no best figure, no place named.
  let short: { bids: string | null; run: string } | null = null;
  if (plan.job) {
    run = PENDING.homeRunJob(placeWithState(w, plan.fromPlace), plan.first, runAt, plan.rounds, plan.mi, plan.fd);
    short = { bids: null, run: PENDING.homeRunJob(null, plan.first, runAt, plan.rounds, plan.mi, plan.fd) };
  } else {
    const next = ans && ans.skip === null ? ans : null;
    const when = whenAt(w, next?.roundT ?? roundT(w, w.round + 1));
    if (next && next.bids.length > 0) {
      const best = otherBidsBest(w, c, t, next);
      bids = PENDING.homeRunBids(when, next.bids.length, best.top ? best.top.profit : null);
      run = PENDING.homeRunIfNone(plan.first, runAt, plan.mi, plan.fd);
      short = { bids: PENDING.homeRunBids(when, next.bids.length, null), run };
    } else run = PENDING.homeRunNoBid(when, plan.first, runAt, plan.mi, plan.fd);
  }
  // Page batch P28, item 4: the minute the run's notice posts, where it is still to come.
  return PENDING.homeRunInstead(bids, run, plan.days, lead, short, plan.postT !== null ? whenAt(w, plan.postT) : null);
}

/**
 * Page batch P28, item 4: an idle truck's card line with days off ordered and the truck outside the home radius, from the
 * hour they are ordered: what the home rule does as things stand (homeRunLine without "Leave it": the bids toward home, then
 * when the run home empty is posted and goes, its miles and cost, and the days off). Null where homeRunPlan is null, for a
 * truck on a job, or once the run is posted (the notice's own line, NoticeLine, gives it then).
 */
export function homeRunCardLine(w: World, c: Company, t: Truck): string | null {
  if (!limitsShown(w) || t.status !== "idle" || homeOrderOf(w, t)?.run) return null;
  const plan = homeRunPlan(w, c, t);
  if (!plan || plan.job) return null;
  return homeRunLine(w, c, t, wouldBidOf(w, c, t), false);
}

/**
 * Page batch P28, item 4: the truck's next move is its run home: days off ordered and the home rule's run home planned for
 * the idle truck (homeRunPlan), or that run posted (labor.ts homeOrderOf's run). The empty-run order's lines (sitsui.ts
 * runYoursLine, the run button's note on the notice) do not stand beside it.
 */
export function nextMoveHome(w: World, c: Company, t: Truck): boolean {
  if (t.status !== "idle") return false;
  if (homeOrderOf(w, t)?.run) return true;
  const plan = homeRunPlan(w, c, t);
  return plan !== null && !plan.job;
}

/**
 * Page batch P15, item 1: of the engine's bids for the truck at the next round (wouldBidOf), those the page can price, and of
 * them the one with the most profit if it wins: the page's profit at the bid's rate by the card's own arithmetic (board.ts
 * profitOver over the load's board row's break-even, as nextBidOf prices a card's bid), its lane with states and its rate as
 * the board shows it. A bid whose load the board gives no row for this truck is counted, not named. `priced`: how many were.
 */
export function otherBidsBest(w: World, c: Company, t: Truck, ans: DispatcherWouldBid, except: number | null = null): { priced: number; top: { lane: string; rate: string; profit: string; profitFd: number; loadId: number } | null } {
  let priced = 0;
  // As nextBidOf's `near`: a rate priced from what loads clear near moves with every load booked before the round.
  const near = c.orders.some((o) => o.kind === "bid" && o.price.mode === "clearsNear");
  let top: { lane: string; rate: string; profit: string; profitFd: number; loadId: number } | null = null;
  // Page batch P16, item 1(b): `except`, the card's own load, which its own line prices.
  for (const b of ans.bids) {
    if (b.loadId === except) continue;
    const row = boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "", id: b.loadId })[0];
    if (!row) continue;
    priced++;
    const fd = profitOver(w, t, b.rate, row.be, row.l.miles, row.l);
    if (top === null || fd > top.profitFd) top = { lane: `${placeWithState(w, row.l.originPlace)} → ${placeWithState(w, row.l.destPlace)}`, rate: `${near ? "about " : ""}${rateShown(row.l, b.rate)}`, profit: profitSigned(fd), profitFd: fd, loadId: b.loadId };
  }
  return { priced, top };
}

/**
 * The floor over break-even as it stands now for an idle truck (page batch P1, D8): the dispatcher's own floor for it
 * (truckSits.ts truckFloor, the bid path's standingOrders.ts floorRate at the truck's desperation), as a share over a
 * break-even of 1, so a truck that has sat reads the eased floor. With the cheap way out's share left out (truckFloor's),
 * the load's markets don't move it, so any load of the truck's trailer at its hub stands for one. A truck on a job: the
 * order's own margin. The reading is taken at the truck's own desperation, given (standingOrders.ts desperation, the
 * value truckFloor reads when none is given), so it stays this floor with dispatcher.limits.cashFloor and
 * dispatcher.backhaul on: what those take under it depends on the load (its cash cost, the rule's least), which a
 * stand-in load does not carry, and their own lines say it (the desk's basis line, the rule's line, a card's take line).
 */
export function floorNowPct(w: World, c: Company, t: Truck): number {
  const floor = find(c.orders, "floor");
  if (t.status !== "idle") return floor?.breakEvenPlusPct ?? 0;
  const probe = { origin: t.hub, dest: t.hub, equipment: t.trailer } as Parameters<typeof truckFloor>[3];
  return Math.max(0, truckFloor(w, c, t, probe, 1, desperation(w, c, t)) - 1);
}

/** With the slot taken by a load booked ahead: who booked it (Load.aheadByHand: the owner) and what a release costs now. */
export function slotTakenLine(w: World, c: Company, t: Truck): string | null {
  const l = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  if (!l || !w.cfg.windows) return null;
  const cl = claimsAt(w, l);
  const fd = releaseCostFd(w, c, w.t < urgentFrom(w, l) ? cl.releaseEarlyFd : cl.releaseUrgentFd);
  // Page batch P17, item 9: the lane with states, as the board gave it.
  return PENDING.nextBookedBy(l.aheadByHand === true, placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), fdFull(fd));
}

// --- What the dispatcher did (rule 6's log) ----------------------------------------------------------------------------

/** How many of the log's lines the dispatcher's panel shows. */
export const DID_LINES = 5;

/** A hub named as its own town with its state: "Dallas, TX". */
export const hubWithState = (w: World, hub: number): string => placeWithState(w, placeOfHub(hub));

/**
 * Page batch P91: for a log line's cash figure, "part" where the truck's lease holds a share of each load's pay toward the
 * owner's own truck now (board.ts leaseHold) and the entry keeps no held figure. Null otherwise.
 */
const heldNow = (w: World, t: Truck | undefined): "part" | null => (t && leaseHold(w, t, 1) > 0 ? "part" : null);
/**
 * What a log line names as held toward the owner's own truck on a load the backhaul rule took: the mark's own figure
 * (BackhaulMark.heldFd, what the lease held of that load's pay at the rate taken), in whole FD, where the mark carries one;
 * else, for a mark written before it was kept, heldNow's "part".
 */
const heldOfMark = (w: World, t: Truck | undefined, m: BackhaulMark): number | "part" | null => (m.heldFd !== undefined ? Math.round(m.heldFd) : heldNow(w, t));

/**
 * One line of the log in words, or null for the owner's own booking (not the dispatcher's). The director's ruling 2 of
 * 2026-12-08: each line is formatted from its entry alone (dispatcherLimits.ts DispatchLogEntry), so it reads the same a
 * day later: the lane from its places, a notice's time from its game minute, its miles, cost and count, a re-post's old
 * hub and cause, a withdrawal's cause, a run's miles, a lost bid's winner by the name kept and what beat it. It never looks
 * up a load or a round. An entry written before these fields were kept still draws, in the old words. Page batch P19,
 * item 3: what a bid was judged against (dispatcherLimits.ts Judged: the owner's figure, the hours with no load, the price
 * rule) is the entry's own; an entry without them reads in the plain words.
 */
/** Page batch P90: a log line with the cheap way out's sentence after it, the line closed with a full stop first. */
const withCheap = (line: string, cheap: string): string => (cheap ? `${line.replace(/[.\s]+$/, "")}.${cheap}` : line);

export function didLine(w: World, c: Company, e: DispatchLogEntry): string | null {
  if (e.kind === "hand") return null;
  const t = w.trucks[e.truckId - 1];
  const no = t ? truckNumber(w, t) : e.truckId;
  const when = whenAt(w, e.t);
  const lane = (x: { loadId: number; fromPlace?: number; toPlace?: number }): string => {
    if (x.fromPlace !== undefined && x.toPlace !== undefined) return `${placeWithState(w, x.fromPlace)} → ${placeWithState(w, x.toPlace)}`;
    // An entry from before the lane was kept: "a load". Page batch P17, item 8(b): never the load as it is now, so the line
    // reads the same whenever it is read.
    return PENDING.didALoad;
  };
  const net = (x: number) => `${x < -0.5 ? "−" : "+"}${fdFull(Math.abs(Math.round(x)))}`;
  // Page batch P2, G1: the load's profit as the board's chip gave it for the entry's truck (profitFd, standingOrders.ts
  // profitAt), the pay card's board-said figure; an entry written before it was kept gives its net, as before.
  const profit = (x: { netFd: number; profitFd?: number }) => net(x.profitFd ?? x.netFd);
  // Page batch P2, G2: a run's figure from the entry alone, what it took from cash (cashFd), else its cost (costFd), else none.
  const runCost = (x: { costFd?: number; cashFd?: number }): { fd: string; cash: boolean } | null => {
    const fd = x.cashFd ?? x.costFd;
    return fd === undefined ? null : { fd: fdFull(Math.round(fd)), cash: x.cashFd !== undefined };
  };
  if (e.kind === "bid") {
    // Page batch P4, L7: a lost bid with no winner kept (lostTo) is one whose load no carrier took at that round
    // (dispatcherLimits.ts settleLoggedBids keeps the winner whenever one did); when the same truck won another of its
    // bids at that round (the round's other entries in this log), the line says so instead.
    const wonOther = () => dispatchLogOf(w, c.id).some((x) => x.kind === "bid" && x !== e && x.truckId === e.truckId && x.round === e.round && x.result === "won");
    // Page batch P16, item 10(d): a carrier that bid more won: the line says so, with the award rule.
    const dearer = e.lostTo !== undefined && e.lostTo.rate > e.rate + 0.005;
    const lost = e.lostTo ? PENDING.didLostTo(e.lostTo.name ?? w.companies[e.lostTo.companyId - 1]?.name ?? "", e.lostTo.rate.toFixed(2), e.lostTo.why ? PENDING.lostBeat[e.lostTo.why] : null, dearer ? e.rate.toFixed(2) : null) : wonOther() ? PENDING.didLostWonOther : PENDING.didLostOpen;
    const result = e.result === "won" ? PENDING.didWon(profit(e)) : e.result === "lost" ? lost : PENDING.didPending;
    // Page batch P19, item 3: a won bid past the owner's own empty miles, with the hours the truck had had no load, from the
    // entry (ownerMi, noLoadHours); an entry without them, nothing more.
    const past = e.result === "won" ? pastOfEntry(e) : null;
    // Page batch P20, item 4: the load's Book now against the floor the bid was priced from, and a raise to Book now, from the
    // entry (dispatcher.limits.bookNowFirst, or the record); an entry without them reads as before.
    // Page batch P24, item 1: the entry's wait for a load ready on a later day (readyWaitPerMile) is added to the floor, and said.
    const bnFloor = e.bookNow !== undefined && e.floorRate !== undefined ? PENDING.didBidBookNow(e.bookNow.toFixed(2), e.floorRate.toFixed(2), e.bookNow < e.floorRate + (e.readyWaitPerMile ?? 0) - 0.005, e.raisedToBookNow === true, e.rate > e.bookNow + 0.005, waitShown(e.readyWaitPerMile)) : "";
    // Page batch P91: on a bid the backhaul rule priced (the entry's mark), `floorRate` is the rule's least; the floor named
    // is the truck's own for the load, the mark's ordinary floor.
    const own = e.backhaul && backhaulShown(w) && e.bookNow !== undefined ? e.backhaul.ordinary : null;
    const bn = own !== null && e.bookNow !== undefined ? PENDING.didBidBookNow(e.bookNow.toFixed(2), own.toFixed(2), e.bookNow < own + (e.readyWaitPerMile ?? 0) - 0.005, e.raisedToBookNow === true, e.rate > e.bookNow + 0.005, waitShown(e.readyWaitPerMile)) : bnFloor;
    const empty = bn + (e.dhMi !== undefined && e.dhMi >= 0.5 ? PENDING.didEmptyMi(fdFull(Math.round(e.dhMi))) + (past ? PENDING.didPastYours(past.own, past.hours) : "") : "");
    // Page batch P14, item 2: a lost bid whose rate the floor set (the entry's atFloor) says so. The producer's amendment: only
    // where a carrier won it at a lower rate; a bid lost because the truck won another load, or that no carrier took, or that a
    // dearer carrier won, was not lost to its floor.
    const underbid = e.result === "lost" && e.atFloor && e.lostTo !== undefined && e.lostTo.rate < e.rate - 0.005;
    // Page batch P15, item 4: the same loss with its entry saying the floor did not set the rate: the bid order's ask did
    // (priceLoad). Page batch P19, item 3: how the order priced is the entry's own price rule (Judged.price); without it, only
    // that the bid was over the floor (didOverFloorPlain). Page batch P22, item 4: an ask raised to the load's Book now
    // (the entry's raisedToBookNow) says the Book now set it (didOverFloorRaised).
    const overFloor = e.result === "lost" && e.atFloor === false && e.lostTo !== undefined && e.lostTo.rate < e.rate - 0.005;
    // Page batch P90: a won bid the backhaul rule took (the entry's mark), as a cheap way out with its figures.
    // Page batch P91: with what of its pay is held toward your own truck: the mark's figure where it keeps one, else "part" (heldOfMark).
    const cheap = e.result === "won" && e.backhaul ? (backhaulLine(w, e.backhaul, e.rate, true, heldOfMark(w, t, e.backhaul)) ?? "") : "";
    // Page batch P91: a lost bid the rule priced at its least (atFloor on a marked entry) says so, never "your floor".
    return withCheap(PENDING.didBid(when, no, lane(e), e.rate.toFixed(2), result, empty), cheap) + (underbid ? (e.backhaul && backhaulShown(w) ? HAUL.didAtLeast : PENDING.didAtFloor) : overFloor ? (e.raisedToBookNow === true ? PENDING.didOverFloorRaised : e.price ? PENDING.didOverFloor(e.price.mode === "clearsNear") : PENDING.didOverFloorPlain) : "");
  }
  // Page batch P20, item 4: a booking at Book now with the Book now and the floor it cleared, from the entry.
  // Page batch P24, item 1: with the entry's wait for a load ready on a later day (readyWaitPerMile).
  // Page batch P90: a booking the backhaul rule made (the entry's mark), as a cheap way out with its figures.
  const cheapBook = e.kind === "book" && e.backhaul ? (backhaulLine(w, e.backhaul, e.rate, true, heldOfMark(w, t, e.backhaul)) ?? "") : "";
  // Page batch P91: a booking the rule made (its mark) was under the truck's own floor for the load, the mark's ordinary
  // floor, never "clearing your floor" at the rule's least (the entry's floorRate); a Book now at or over that floor (a
  // Book now order's margin or the wait held it) names no figure.
  if (e.kind === "book" && e.via === "bookNow" && e.bookNow !== undefined && e.backhaul && cheapBook) return withCheap(HAUL.didBookRule(when, no, lane(e), e.bookNow.toFixed(2), profit(e), shownUnder(e.bookNow, e.backhaul.ordinary) ? e.backhaul.ordinary.toFixed(2) : null), cheapBook);
  if (e.kind === "book" && e.via === "bookNow" && e.bookNow !== undefined && e.floorRate !== undefined) return withCheap(PENDING.didBookAtBookNow(when, no, lane(e), e.bookNow.toFixed(2), profit(e), e.floorRate.toFixed(2), waitShown(e.readyWaitPerMile)), cheapBook);
  if (e.kind === "book") return withCheap(PENDING.didBook(when, no, lane(e), e.rate.toFixed(2), e.via === "tender", profit(e)), cheapBook);
  if (e.kind === "notice") {
    const hub = hubWithState(w, e.hub);
    // Page batch P19, item 3: the home rule's run home for days off (via "home", labor.homeRun.noticeRounds), its own line,
    // never the empty-run order's.
    if (e.via === "home") {
      if (e.step === "withdraw") return PENDING.didHomeRunOff(when, no, hub, e.cause === "booked" ? PENDING.homeRunBooked : PENDING.noticeCause(e.cause ?? "held", null));
      const fd = e.cashFd ?? e.costFd;
      if (e.dueT !== undefined && e.emptyMi !== undefined && fd !== undefined) return PENDING.didHomeRunPost(when, no, hub, whenAt(w, e.dueT), fdFull(Math.round(e.emptyMi)), fdFull(Math.round(fd)));
    }
    if (e.step === undefined || e.dueT === undefined) return PENDING.didNotice(when, no, w.net.hubs[e.hub]!.name, whenAt(w, roundT(w, e.round)), e.updated === true);
    const at = whenAt(w, e.dueT);
    const share = cashShareWords(w);
    if (e.step === "withdraw") return PENDING.didNoticeWithdraw(when, no, hub, PENDING.noticeCause(e.cause ?? "held", share));
    if (e.step === "repost" && e.was) return PENDING.didNoticeRepost(when, no, hubWithState(w, e.was.hub), PENDING.noticeCause(e.was.cause, share), hub, at, runCost(e));
    return PENDING.didNoticePost(when, no, hub, at, runCost(e));
  }
  if (e.kind === "reposition") {
    // Page batch P19, item 3: the home rule's run home as it set out (via "home"), with its miles and cost as logged.
    const fd = e.cashFd ?? e.costFd;
    if (e.via === "home" && e.emptyMi !== undefined && fd !== undefined) return PENDING.didHomeRun(when, no, fdFull(Math.round(e.emptyMi)), fdFull(Math.round(fd)));
    return e.emptyMi !== undefined ? PENDING.didMovedMi(when, no, hubWithState(w, e.hub), fdFull(Math.round(e.emptyMi)), runCost(e)) : PENDING.didMoved(when, no, w.net.hubs[e.hub]!.name);
  }
  const tender = e.via === "tender";
  // Page batch P24, item 1: a rate at or over the floor was held by the wait for a load ready on a later day (the entry keeps
  // no figure for it), so the line never says it was under the floor alone.
  if (e.limit === "floor" && e.floorRate !== undefined && !tender) return PENDING.didPassedFloor(when, no, lane(e), e.rate.toFixed(2), e.floorRate.toFixed(2), e.rate >= e.floorRate);
  // Page batch P3, H2: a region pass with its measure (region.ts regionMeasure: since engine part 6 the delivery town's miles
  // from the home town; an entry written before keeps the hubs' figures) gives the miles; an older entry, as before.
  const miles = e.limit === "region" && e.region ? { dest: fdFull(Math.round(e.region.destMi)), radius: e.region.radiusMi === null ? null : fdFull(Math.round(e.region.radiusMi)) } : null;
  return PENDING.didPassed(when, no, lane(e), e.rate.toFixed(2), e.limit === "region", tender, e.floorRate !== undefined ? e.floorRate.toFixed(2) : null, miles);
}

/**
 * Page batch P5, B3, and P19, item 3: a won bid's empty miles past the owner's own figure as the entry kept it (Judged.ownerMi),
 * with the hours the truck had had no load at the bid (Judged.noLoadHours, the no-load clock the reach widens by), given
 * only at a day or more (the reach widens only after a day with no load). Null where the entry keeps no owner's figure (an
 * entry written before it was kept, or with dispatcher.limits.record off) or the miles are within it.
 */
export function pastOfEntry(e: { dhMi?: number; ownerMi?: number; noLoadHours?: number }): { own: string; hours: string | null } | null {
  if (e.ownerMi === undefined || e.dhMi === undefined || e.dhMi <= e.ownerMi + 0.5) return null;
  return { own: fdFull(Math.round(e.ownerMi)), hours: e.noLoadHours !== undefined && e.noLoadHours >= 24 ? hoursLabel(e.noLoadHours) : null };
}

/**
 * Page batch P5, B3: on the truck card while it heads empty to a pickup the dispatcher won past the owner's own empty
 * miles, the clause once (the newest won bid for its load in the log), from the entry (pastOfEntry); null otherwise.
 */
export function wonFarLine(w: World, c: Company, t: Truck): string | null {
  if (!limitsShown(w) || t.status !== "toPickup" || t.loadId === null) return null;
  const log = dispatchLogOf(w, c.id);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind !== "bid" || e.loadId !== t.loadId || e.result !== "won") continue;
    const past = pastOfEntry(e);
    return past && e.dhMi !== undefined ? PENDING.wonPastYoursCard(fdFull(Math.round(e.dhMi)), past.own, past.hours) : null;
  }
  return null;
}

/**
 * The last five lines of the dispatcher's log, newest first (the owner's own bookings left out). Page batch P6, A3: within a
 * round, a truck's won bid comes first among that truck's bid lines of the round, so the five never show a round's lost
 * line ("the truck won another load this round") without its won line.
 */
export function didLines(w: World, c: Company): string[] {
  return didLinesUpTo(w, c, DID_LINES);
}

/**
 * Page batch P15, item 5: the ten lines after the five (the "Earlier" fold under them), newest first, from the same log the
 * five read; the engine keeps 14 game days of it, at most 40 entries a truck and 600 in all (dispatcherLimits.ts logCapOf).
 */
export const DID_EARLIER = 10;
export function didEarlierLines(w: World, c: Company): string[] {
  return didLinesUpTo(w, c, DID_LINES + DID_EARLIER).slice(DID_LINES);
}

/** A round the empty-run order was due and planned no run (dispatcherLimits.ts RecordEntry "noRun"). */
type NoRunEntry = Extract<RecordEntry, { kind: "noRun" }>;
/**
 * A line of the log as didLinesUpTo builds it: its entry, its words, and for a round with no bid or no run the parts a run of
 * such rounds folds by (`fold`: the truck, whether planned ahead, the words with the reach left out, and the reach).
 */
type Shown = {
  e: DispatchLogEntry | NoBidEntry | NoRunEntry;
  s: string;
  fold?: { key: string; truckId: number; t: number; reach: number | null; reachSaid: boolean; ahead: boolean; why: (reach: string | null) => string; run: string | null; noRun: boolean };
  n?: number;
  firstT?: number;
  firstReach?: number | null;
};

/**
 * A line of the log as the page shows it: its words, the game minute of its newest entry, the truck it is about, and, for a
 * bid line of a round that has cleared, that round: the truck's lines with the same one belong together, and a won line may
 * point at the others (didRoundAccount).
 */
export interface DidLine {
  s: string;
  t: number;
  truckId: number;
  round: number | null;
}

const didLinesUpTo = (w: World, c: Company, n: number): string[] => didLog(w, c).slice(0, n).map((x) => x.s);

/** Every line of the log the engine keeps (14 game days: dispatcherLimits.ts logCapOf), newest first; didLines and didEarlierLines are its first. */
export function didLog(w: World, c: Company): DidLine[] {
  // Page batch P6, B2: with the rounds' no-bid entries in their places (dispatcherLimits.ts dispatchLogWithNoBids), each
  // one line by its own time; they count toward the five like any other line. Page batch P19, item 3: with
  // dispatcher.limits.record every round keeps its own entry, and a run of them with the same cause folds into one line.
  const log = dispatchLogWithNoBids(w, c.id);
  // Page batch P19, item 3: the empty-run order's rounds with no run (the engine's record, kind "noRun").
  const noRuns = dispatchRecordOf(w, c.id).filter((x): x is NoRunEntry => x.kind === "noRun");
  // Page batch P15, item 5: a truck's round with a win folds the bids it lost only because of that win (no carrier named:
  // the lines that would read didLostWonOther) into the won line's count, and shows none of them on their own. A bid lost to
  // a named carrier keeps its line.
  const wonRound = new Set(log.flatMap((e) => (e.kind === "bid" && e.result === "won" ? [`${e.truckId}:${e.round}`] : [])));
  const folded = new Map<string, number>();
  // Page batch P18, item 11: and the same round's bids lost to a named carrier, which keep their lines, counted on the won line.
  const lostNamed = new Map<string, number>();
  for (const e of log) {
    if (e.kind !== "bid" || e.result !== "lost") continue;
    const k = `${e.truckId}:${e.round}`;
    if (!wonRound.has(k)) continue;
    if (e.lostTo === undefined) folded.set(k, (folded.get(k) ?? 0) + 1);
    else lostNamed.set(k, (lostNamed.get(k) ?? 0) + 1);
  }
  const alsoRan = (e: DispatchLogEntry | NoBidEntry): boolean => e.kind === "bid" && e.result === "lost" && e.lostTo === undefined && wonRound.has(`${e.truckId}:${e.round}`);
  // Page batch P7, item 3(a): a round's no-bid line is that round's answer for the truck, so the same round's passes over
  // the floor or the region for that truck are not shown beside it (a tender refused is its own decision and stays).
  const noBidRound = new Set(log.flatMap((e) => (e.kind === "noBid" ? [`${e.truckId}:${e.round}`] : [])));
  // Page batch P18, item 3, from the engine's log since P19: the home rule's run home at a round stands for that round's
  // no-bid line for the truck, which it replaces.
  const homeRun = new Set(log.flatMap((e) => (e.kind === "reposition" && e.via === "home" ? [`${e.truckId}:${e.t}`] : [])));
  // A no-run round goes on the same round's no-bid line for the truck where there is one, else on its own line.
  const runOf = new Map(noRuns.map((x) => [`${x.truckId}:${x.round}`, x] as const));
  const runPut = new Set<NoRunEntry>();
  const shown: Shown[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind === "passed" && e.via !== "tender" && noBidRound.has(`${e.truckId}:${e.round}`)) continue;
    if (alsoRan(e)) continue;
    if (e.kind === "noBid") {
      if (homeRun.has(`${e.truckId}:${e.t}`)) continue;
      const run = runOf.get(`${e.truckId}:${e.round}`);
      if (run) runPut.add(run);
      shown.push(noBidShown(w, c, e, run ?? null));
      continue;
    }
    const line = didLine(w, c, e);
    const more = e.kind === "bid" && e.result === "won" ? (folded.get(`${e.truckId}:${e.round}`) ?? 0) : 0;
    const named = e.kind === "bid" && e.result === "won" ? (lostNamed.get(`${e.truckId}:${e.round}`) ?? 0) : 0;
    const s = line && named > 0 ? line + PENDING.didRoundAccount(more, named) : line && more > 0 ? line + PENDING.didAlsoBid(more) : line;
    if (s) shown.push({ e, s });
  }
  // The no-run rounds with no no-bid line of their own, each in its place by time.
  for (const x of noRuns) {
    if (runPut.has(x)) continue;
    const item = noRunShown(w, x);
    const at = shown.findIndex((y) => y.e.t < x.t);
    shown.splice(at < 0 ? shown.length : at, 0, item);
  }
  const sameRound = (a: Shown["e"], b: Shown["e"]): boolean => a.kind === "bid" && b.kind === "bid" && a.round === b.round && a.truckId === b.truckId;
  for (let i = 0; i < shown.length; i++) {
    const won = shown[i]!;
    if (won.e.kind !== "bid" || won.e.result !== "won") continue;
    const first = shown.findIndex((x) => sameRound(x.e, won.e));
    if (first >= 0 && first < i) shown.splice(first, 0, ...shown.splice(i, 1));
  }
  const out = foldRuns(w, shown);
  // Page batch P17, item 1(d): a round's first line for a truck (its won line first, as above) takes what became of the load
  // the page last showed a bid on for it at that round, where the round placed none on it (goneLine). A folded run of rounds
  // takes none: the sentence is one round's.
  const told = new Set<string>();
  for (const x of out) {
    if ((x.e.kind !== "noBid" && x.e.kind !== "bid") || (x.n ?? 1) > 1) continue;
    const k = `${x.e.truckId}:${x.e.round}`;
    if (told.has(k)) continue;
    told.add(k);
    const gone = goneLine(w, c, x.e.truckId, x.e.round, log);
    if (gone) x.s += gone;
  }
  return out.map((x) => ({ s: x.s, t: x.e.t, truckId: x.e.truckId, round: x.e.kind === "bid" && x.e.result !== "pending" ? x.e.round : null }));
}

/**
 * Page batch P19, item 3: a run of rounds with no bid (or with no run) for a truck, read newest first, folds into one line:
 * each such line takes the older lines of the same truck after it whose words are the same but for the reach, until a line
 * of that truck that differs; lines of other trucks between them stay in their places. The folded line gives the first and
 * the last round's time, how many rounds, and the cause, with the reach of the oldest round and, where it changed, the
 * newest's (the director's form: "Fri 06:00 to Sat 18:00 · Truck 1: no bid, 4 rounds. No load within 180 mi, then 288.").
 */
function foldRuns(w: World, shown: Shown[]): Shown[] {
  const out: Shown[] = [];
  const open = new Map<number, Shown>();
  for (const x of shown) {
    const f = x.fold;
    const truckId = x.e.truckId;
    const cur = open.get(truckId);
    if (f && cur && cur.fold!.key === f.key) {
      cur.n = (cur.n ?? 1) + 1;
      cur.firstT = f.t;
      cur.firstReach = f.reach;
      continue;
    }
    if (f) open.set(truckId, x);
    else open.delete(truckId);
    out.push(x);
  }
  for (const x of out) {
    if (!x.fold || (x.n ?? 1) < 2) continue;
    const f = x.fold;
    const t = w.trucks[f.truckId - 1];
    const no = t ? truckNumber(w, t) : f.truckId;
    const from = whenAt(w, x.firstT!);
    const to = whenAt(w, f.t);
    if (f.noRun) {
      x.s = PENDING.didNoRunRun(from, to, no, x.n!, f.why(null));
      continue;
    }
    const a = x.firstReach ?? null;
    const b = f.reach;
    const reach = f.reachSaid && a !== null && b !== null && Math.round(a) !== Math.round(b) ? PENDING.didNoBidNothingRun(fdFull(Math.round(a)), fdFull(Math.round(b))) : null;
    const why = reach ?? f.why(b === null ? null : fdFull(Math.round(b)));
    x.s = PENDING.didNoBidRun(from, to, no, x.n!, f.run ? `${why}. ${PENDING.didNoRunClause(f.run)}` : why, f.ahead);
  }
  return out;
}

// --- Page batch P18, item 9, and P19, item 3: why the empty-run order plans no run ------------------------------------------

/**
 * For an idle truck with the empty-run order ticked and no run posted for it (repositionNotice): why the order plans none
 * at the next round, by the engine's test (board.ts repositionPaid, its order's idle rounds; truckSits.ts payingMoves at the
 * next round, as exits.ts movesFor reads it; board.ts orderTarget and orderMiss, as exits.ts otherMarket and orderMissAt
 * mirror them), so the reason is the one the engine's record keeps for that round (dispatcherLimits.ts RecordEntry "noRun"):
 * "waits": the order's idle rounds are not up at the next round (`k` rounds, `passed` so far, the round it first looks,
 * `fromT`); "miss": the record's reason (NoRunWhy), with the hub it read and the order's miles where they apply. Null where
 * the order will post a run at the round as things stand, or with no order, the rule off, a truck that is not idle, or
 * days off ordered (the home rule goes first, board.ts maybeReposition). Page batch P23, item 3: null too wherever
 * maybeReposition holds the truck before the order (runOrderReads).
 */
export type RunWhy = { kind: "waits"; k: number; passed: number; fromT: number } | { kind: "miss"; why: NoRunWhy; hub: number | null; withinMi: number | null };
export function emptyRunWhy(w: World, c: Company, t: Truck, ahead = 1): RunWhy | null {
  if (t.status !== "idle" || !emptyRunShown(w) || repositionNotice(w, t) || daysOffOrdered(w, t)) return null;
  if (!runOrderReads(w, c, t)) return null;
  const orders = c.orders.filter((o): o is Extract<StandingOrder, { kind: "reposition" }> => o.kind === "reposition");
  if (!orders.length) return null;
  const k = Math.min(...orders.map((o) => o.afterIdleRounds));
  if (t.idleRounds + ahead < k) return { kind: "waits", k, passed: t.idleRounds, fromT: roundT(w, w.round + k - t.idleRounds) };
  const m = movesFor(w, c, t);
  if (m.here()) return { kind: "miss", why: "paysHere", hub: null, withinMi: null };
  if (otherMarket(w, c, t, m, ahead) !== null) return null;
  const x = orderMissAt(w, c, t, m, ahead);
  return { kind: "miss", why: x.why, hub: x.hub ?? null, withinMi: x.withinMi ?? null };
}
/**
 * Page batch P23, item 3: whether board.ts maybeReposition reaches the empty-run order for an idle truck at the next round,
 * its early returns read in its order: a truck with no driver, the company's authority not active, a driver on days off
 * (standingOrders.ts resting), a next load held, the orders waiting for the owner's first bid by hand, the home rule
 * (standingOrders.ts needsHome: days off ordered, or a seated driver at or past the home rule's days out), a leased truck's
 * hand-over run (handOverWaiting, with a bid order), and the order's rule for the company (dispatcherLimits.ts
 * repositionPaysOn). The clocks that move by the round (the days out, the days off, the hand-over's day) are read at the
 * round's minute on the engine's own view (roundView).
 */
function runOrderReads(w: World, c: Company, t: Truck): boolean {
  if (!crewed(t) || c.authority.status !== "active" || t.nextLoadId !== undefined || ordersWaitForHand(w, c)) return false;
  const v = roundView(w, c, t);
  if (resting(v.w, v.t) || needsHome(v.w, c, v.t)) return false;
  if (handOverWaiting(v.w, c, v.t) && c.orders.some((o) => o.kind === "bid")) return false;
  return repositionPaysOn(w, c);
}
/** A reason the empty-run order planned no run, in words (`past` for the log's line of a round gone by). */
export function runWhyWords(w: World, x: { why: NoRunWhy; hub?: number | null; withinMi?: number | null }, past: boolean): string {
  return PENDING.runWhy(x.why, x.hub === null || x.hub === undefined ? null : hubWithState(w, x.hub), x.withinMi === null || x.withinMi === undefined ? null : fdFull(x.withinMi), cashShareWords(w), past);
}
/** emptyRunWhy in the idle card's words. */
export function emptyRunWhyLine(w: World, c: Company, t: Truck): string | null {
  const y = emptyRunWhy(w, c, t);
  if (!y) return null;
  return y.kind === "waits" ? PENDING.runWhyWaits(y.k, y.passed, whenAt(w, y.fromT)) : PENDING.runWhyMiss(runWhyWords(w, y, false));
}

/** Page batch P19, item 3: a round the empty-run order planned no run, on its own line (no no-bid line that round). */
function noRunShown(w: World, x: NoRunEntry): Shown {
  const t = w.trucks[x.truckId - 1];
  const no = t ? truckNumber(w, t) : x.truckId;
  const why = runWhyWords(w, x, true);
  return { e: x, s: PENDING.didNoRun(whenAt(w, x.t), no, why), fold: { key: `run|${why}`, truckId: x.truckId, t: x.t, reach: null, reachSaid: false, ahead: false, why: () => why, run: null, noRun: true } };
}

/**
 * Page batch P6, B2: a round with no bid for a truck, from the engine's own entry (dispatcherLimits.ts NoBidEntry): its
 * round's time, the truck, and its cause in words. Page batch P19, item 3: what the entry was judged against is its own:
 * the reach it read (Judged.reachMi) for "nothing", and the load it names (NamedLoad, with its lane, and for a load held for
 * local carriers when it opens to everyone, opensT); a truck planned ahead on a job (Judged.ahead) is said so; and a round
 * the empty-run order was due and planned no run (the engine's record, `run`) adds its reason. An entry without these
 * fields (written before they were kept, or with dispatcher.limits.record off) reads in the plain words.
 */
export function noBidLine(w: World, c: Company, e: NoBidEntry): string {
  const run = dispatchRecordOf(w, c.id).find((x): x is NoRunEntry => x.kind === "noRun" && x.truckId === e.truckId && x.round === e.round) ?? null;
  return noBidShown(w, c, e, run).s;
}

function noBidShown(w: World, c: Company, e: NoBidEntry, run: NoRunEntry | null): Shown {
  const t = w.trucks[e.truckId - 1];
  const no = t ? truckNumber(w, t) : e.truckId;
  const lane = (x: { fromPlace: number; toPlace: number }): string => `${placeWithState(w, x.fromPlace)} → ${placeWithState(w, x.toPlace)}`;
  const named = e.named && e.cause !== "floor" ? e.named : undefined;
  const nearest = named ? PENDING.didNoBidNearest(lane(named)) : "";
  const why = (reach: string | null): string => {
    switch (e.cause) {
      case "nothing":
        // Page batch P13, item 10 gave the reach the round used; P17 kept it in the page's memory. Page batch P19, item 3: the
        // entry's own reach (Judged.reachMi); without it, the plain words.
        return PENDING.didNoBidNothing(reach);
      case "skipped":
        return PENDING.didNoBidSkipped;
      case "floor":
        // Page batch P24, item 1: the most it could bid at or over the floor: the wait for a load ready on a later day held it
        // (the entry keeps no figure for it).
        return PENDING.didNoBidFloorAt(e.fromPlace !== undefined && e.toPlace !== undefined ? lane({ fromPlace: e.fromPlace, toPlace: e.toPlace }) : PENDING.didALoad, ceilingShown(e.mostRate), e.floorRate.toFixed(2), e.mostRate > 0 && e.mostRate >= e.floorRate);
      case "order":
        return PENDING.didNoBidOrder + nearest;
      case "overCeiling":
        return PENDING.didNoBidOverCeiling + nearest;
      case "ownFloor":
        return PENDING.didNoBidOwnFloor + nearest;
      case "region":
        return PENDING.didNoBidRegion + nearest;
      case "cantMake":
        return PENDING.didNoBidCantMake + nearest;
      case "home":
        return (e.none ? PENDING.didNoBidHomeNone : PENDING.didNoBidHomeward) + nearest;
      case "closes":
        return PENDING.didNoBidCloses + nearest;
      case "notDispatchers": {
        // Since engine amendment 8 `which` never holds a load tendered to another carrier or held for a brokerage's answer;
        // the type still names them, so they are left out here for the types' sake.
        const which = e.which.flatMap((x) => (x.why === "tendered" || x.why === "held" ? [] : [{ why: x.why, n: x.n }]));
        if (which.length === 0) return PENDING.didNoBidNothing(reach);
        // Page batch P19, item 3: the load held for local carriers that opens soonest, and when, from the entry (NamedLoad's
        // opensT); P17 read it from the page's own record. Without it, left out.
        const parts = which.map((x) => PENDING.didNoBidWhich(x.why, x.n));
        if (named && named.opensT !== undefined) return PENDING.didNoBidNotYours(parts, null) + PENDING.didNoBidOpens(lane(named), whenAt(w, named.opensT));
        return PENDING.didNoBidNotYours(parts, null) + nearest;
      }
    }
  };
  const reach = e.reachMi !== undefined ? Math.round(e.reachMi) : null;
  const words = why(reach === null ? null : fdFull(reach));
  const runWhy = run ? runWhyWords(w, run, true) : null;
  // Page batch P20, item 5: a truck planned ahead keeps its latest free time on the entry (Judged.freeT): with
  // windows.planFromUsual it was planned from its usual time and held to that one, so "planned free as late as" (page batch
  // P23, item 5: the late time the plan counts, not a bound); off, "about".
  const free = e.ahead === true && e.freeT !== undefined ? { at: whenAt(w, e.freeT), latest: w.cfg.windows?.planFromUsual === true } : null;
  const s = PENDING.didNoBid(whenAt(w, e.t), no, runWhy ? `${words}. ${PENDING.didNoRunClause(runWhy)}` : words, e.ahead === true, free);
  // The words a run of rounds folds by: the same but for the reach ("nothing" with a reach, the reach's 0 apart).
  const reachSaid = why("1") !== why("2");
  const reachKey = !reachSaid ? "" : reach === null ? "none" : reach === 0 ? "zero" : "mi";
  const key = `nobid|${e.ahead === true ? 1 : 0}|${reachKey}|${why("·")}|${runWhy ?? ""}`;
  return { e, s, fold: { key, truckId: e.truckId, t: e.t, reach, reachSaid, ahead: e.ahead === true, why, run: runWhy, noRun: false } };
}

// --- Page batch P17, item 1(d): what became of a load a Leave-it line named --------------------------------------------

/** A bid the page showed with its lane in a Leave-it line, for a truck and round: its load, lane and profit if it won. */
type ShownBid = { loadId: number; lane: string; profitFd: number };
/** What the page read of a shown load once it was no longer open to the company: when (`round`, w.round then) and how. */
type Fate = { round: number; how: "booked" | "local" | "gone" | "ours" };
/**
 * Page memory, by world (never on it; a reload loses it, and the log then says nothing more): the bids the last Leave-it
 * line shown for each truck named for its next round, by `${companyId}:${truckId}:${round}`; and what became of those
 * loads, read once an hour (noteFates). Page batch P19, item 3: the one thing the engine's record does not hold, since it
 * is what the page showed: which load the Leave-it line named before the round, and that it was booked by another carrier
 * or left the board before the round. A load the round's no-bid entry names (NamedLoad) is said by the entry.
 */
const SHOWN = new WeakMap<World, Map<string, ShownBid[]>>();
const FATES = new WeakMap<World, Map<number, Fate>>();
function shownBids(w: World, c: Company, t: Truck, bids: ShownBid[]): void {
  let m = SHOWN.get(w);
  if (!m) SHOWN.set(w, (m = new Map()));
  m.set(`${c.id}:${t.id}:${w.round + 1}`, bids.map((b) => ({ loadId: b.loadId, lane: b.lane, profitFd: b.profitFd })));
}
/** Tests: the page's memory of shown bids and of the loads' fates goes, as on a reload. */
export function forgetShown(w: World): void {
  SHOWN.delete(w);
  FATES.delete(w);
}
/** How a load stands for a company now: still open to it (null), or how it went. */
function fateNow(w: World, c: Company, id: number): Fate["how"] | null {
  const l = w.loads.get(id);
  if (!l) return "gone";
  if (l.status !== "open") return l.carrierId === c.id ? "ours" : "booked";
  return mayTakeWhy(w, c, l) === "local" ? "local" : null;
}
/**
 * Once an hour, after the engine's (books.ts afterHour): for every load a Leave-it line named for a round not yet past, the
 * first hour it is seen no longer open to the company, and how. The engine books loads between rounds before the hour ends
 * (step.ts: autoBook after the round), so a load booked in the hours before round R is seen with w.round still R - 1.
 */
function noteFates(w: World): void {
  const m = SHOWN.get(w);
  if (!m) return;
  let f = FATES.get(w);
  for (const [key, bids] of m) {
    const [cid, , r] = key.split(":").map(Number) as [number, number, number];
    if (r < w.round) {
      m.delete(key);
      continue;
    }
    const c = w.companies[cid - 1];
    if (!c) continue;
    for (const b of bids) {
      if (f?.has(b.loadId)) continue;
      const how = fateNow(w, c, b.loadId);
      if (how === null) continue;
      if (!f) FATES.set(w, (f = new Map()));
      f.set(b.loadId, { round: w.round, how });
    }
  }
}
afterHour(noteFates);
/**
 * The sentence after a round's first line for a truck (didGone): of the bids the page last showed for that truck and round,
 * those the round placed no bid on (no bid entry of the truck's at that round for the load), the best-paying one whose load
 * the page saw go: booked by another carrier in an hour before the round ("booked"); held for local carriers as the round
 * opened ("local"); else off the board by the round. Nothing for a load still open to the company and not held, or won by it.
 */
function goneLine(w: World, c: Company, truckId: number, round: number, log: readonly (DispatchLogEntry | NoBidEntry)[]): string | null {
  const bids = SHOWN.get(w)?.get(`${c.id}:${truckId}:${round}`);
  if (!bids || bids.length === 0) return null;
  // Page batch P19, item 3: and none for a load the round's own no-bid entry names (NamedLoad): the entry says it.
  const bid = new Set(log.flatMap((e) => (e.kind === "bid" && e.truckId === truckId && e.round === round ? [e.loadId] : e.kind === "noBid" && e.truckId === truckId && e.round === round && e.named ? [e.named.loadId] : [])));
  let best: { b: ShownBid; how: "booked" | "local" | "gone" } | null = null;
  for (const b of bids) {
    if (bid.has(b.loadId)) continue;
    const seen = FATES.get(w)?.get(b.loadId);
    const now = seen ? null : fateNow(w, c, b.loadId);
    const how = seen ? (seen.how === "booked" && seen.round < round ? "booked" : seen.how === "local" ? "local" : seen.how === "ours" ? null : "gone") : now === null || now === "ours" ? null : now === "local" ? "local" : "gone";
    if (how === null) continue;
    if (!best || b.profitFd > best.b.profitFd) best = { b, how };
  }
  return best ? PENDING.didGone(best.b.lane, best.how) : null;
}

// --- The notice before an empty move (rule 5; the director's ruling 2 of 2026-12-08) -------------------------------------

/** The newest log entry of a truck's notice that re-posted it for this hub and time, or null (a fresh post). */
function repostOf(w: World, c: Company, t: Truck, hub: number, dueT: number): Extract<DispatchLogEntry, { kind: "notice" }> | null {
  const log = dispatchLogOf(w, c.id);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind !== "notice" || e.truckId !== t.id) continue;
    return e.step === "repost" && e.hub === hub && e.dueT === dueT && e.was ? e : null;
  }
  return null;
}

/**
 * The notice line, on every card that speaks for the idle truck: the truck card, the idle card, the sat card and the Ways
 * out card. With dispatcher.limits.repositionPays, the notice as posted (its hub, its due time, its empty miles, its cost
 * and the loads there that pay the truck with the run counted), never re-priced; a re-posted one says the plan changed
 * and why (the newest log entry for the truck, its `was`). Without those figures (the rule off): where the dispatcher will
 * move the truck and when, the empty miles and about what they cost (rolling.ts emptyRun, as the ways out price a move),
 * and the loads there that pay (the notice's own count, else the ways out's, exits.ts paysFrom). Null without one.
 */
export function noticeLine(w: World, c: Company, t: Truck): string | null {
  if (!limitsShown(w)) return null;
  const n = repositionNotice(w, t);
  if (!n) return null;
  // Page batch P19, item 3: the home rule's run home (via "home", labor.homeRun.noticeRounds) is not the empty-run order's:
  // its own line, as posted (the director's draft), with the days off the home rule gives.
  if (n.via === "home") {
    const fd = n.cashFd ?? n.costFd;
    if (n.dueT === undefined || n.emptyMi === undefined || fd === undefined) return null;
    const hm = find(c.orders, "homeTime");
    return PENDING.noticeHome(hubWithState(w, n.hub), whenAt(w, n.dueT), hm?.restDays ?? w.cfg.fatigue.resetDays, fdFull(Math.round(n.emptyMi)), fdFull(Math.round(fd)));
  }
  if (n.dueT !== undefined && n.emptyMi !== undefined && n.costFd !== undefined && n.payingLoads !== undefined) {
    const hub = hubWithState(w, n.hub);
    const re = repostOf(w, c, t, n.hub, n.dueT);
    const changed = re?.was ? PENDING.noticeChanged(re.was.cause, hubWithState(w, re.was.hub), cashShareWords(w)) : null;
    // Page batch P2: the cost as posted, what it takes from cash (cashFd; a notice posted before it was kept gives its cost);
    // the count as it stands now (exits.ts paysFrom, the run button's own), never the count frozen at posting.
    const fd = n.cashFd ?? n.costFd;
    // Page batch P16, item 2: the engine's own test, read now for the next round (noticeFate): where it fails, the line
    // never says "Runs": it gives the plan, why it won't run as things stand, and what the engine does at its next round.
    const fate = noticeFate(w, c, t);
    if (fate && fate.cause !== null) {
      return PENDING.noticeWontRun(hub, whenAt(w, n.dueT), fdFull(Math.round(n.emptyMi)), fdFull(Math.round(fd)), n.cashFd !== undefined, fate.cause, cashShareWords(w), whenAt(w, nextRoundT(w)), fate.then, changed);
    }
    const now = paysFrom(w, c, t, n.hub);
    return PENDING.noticeRuns(hub, whenAt(w, n.dueT), fdFull(Math.round(n.emptyMi)), fdFull(Math.round(fd)), now ?? n.payingLoads, changed, runCounted(w), n.cashFd !== undefined);
  }
  const run = emptyRun(w, t, t.hub, n.hub);
  const pays = n.payingLoads ?? paysFrom(w, c, t, n.hub);
  return PENDING.noticeLine(w.net.hubs[n.hub]!.name, whenAt(w, roundT(w, n.round)), run.mi, run.fd, pays, run.cash);
}

/**
 * Page batch P16, item 2: what the engine does with an idle truck's standing notice at its next round, read now (board.ts
 * repositionPaid, dispatcher.limits.repositionPays): with the round's board read for the truck (truckSits.ts payingMoves,
 * the page's exits.ts movesFor, at the next round's day), a load in reach that pays the truck where it stands takes the
 * notice away ("paysHere", then: null); else the notice's hub is tested (payingMoves.fails): it passes (cause null) and the
 * run goes at the notice's round, or it fails and the notice goes, and the reposition order looks for another hub (orderTarget,
 * mirrored in otherMarket): "another", a new notice for that hub a round ahead (repositionNoticeRounds), or "none", the
 * notice withdrawn. Null for a notice without the frozen figures (the rule off), a truck that is not idle (the round
 * reads only idle trucks), or the home rule's run home (via "home"), not the order's. Between now and the round the board, the cash and the truck's reach can move, so it is a reading.
 */
export function noticeFate(w: World, c: Company, t: Truck): { cause: "paysHere" | "region" | "loads" | "cash" | null; then: "another" | "none" | null } | null {
  const n = repositionNotice(w, t);
  if (!n || n.via === "home" || n.dueT === undefined || n.costFd === undefined || t.status !== "idle" || !emptyRunShown(w)) return null;
  const m = movesFor(w, c, t);
  if (m.here()) return { cause: "paysHere", then: null };
  const cause = m.fails(n.hub);
  if (cause === null) return { cause: null, then: null };
  return { cause, then: w.cfg.dispatcher.limits.repositionNoticeRounds > 0 && otherMarket(w, c, t, m) !== null ? "another" : "none" };
}

/** Page batch P16, item 2: whether an idle truck's standing notice runs at its round as things stand (noticeFate). */
export const noticeGoes = (w: World, c: Company, t: Truck): boolean => noticeFate(w, c, t)?.cause === null;

/** A place's own name, without its state, for the desk's short lines: "El Monte → Avondale". */
const shortLane = (w: World, l: Load): string => `${w.net.places[l.originPlace]!.name} → ${w.net.places[l.destPlace]!.name}`;

/**
 * The dispatcher's desk (ui/panels/Dispatcher.tsx): one truck's next move in a few words, from the engine's own answers: the
 * look for Book now that books it a load (wouldBookOf), else the round's first bid (wouldBidOf: its rate, lane, hour and
 * profit) or that nothing in reach pays (with the next look's hour, nextLookHH, or the round's), else why the round reads no
 * load for it (its skip). `on`: the dispatcher bids for the company; off, the truck waits for the owner.
 */
export function deskNowLine(w: World, c: Company, t: Truck, on: boolean): string {
  if (!on) return COCKPIT_DESK.waits;
  const roundAt = roundHH(w, nextRoundT(w));
  if (!limitsShown(w)) return COCKPIT_DESK.roundAt(roundAt);
  const b = wouldBookOf(w, c, t);
  const bl = b ? w.loads.get(b.loadId) : undefined;
  if (b && bl) return COCKPIT_DESK.books(shortLane(w, bl), roundHH(w, b.lookT), profitSigned(b.profitFd));
  const ans = wouldBidOf(w, c, t);
  if (!ans) return COCKPIT_DESK.roundAt(roundAt);
  if (ans.skip === null || ans.skip === "coverage") {
    const first = ans.bids[0];
    const l = first ? w.loads.get(first.loadId) : undefined;
    if (first && l) return COCKPIT_DESK.bids(rateShown(l, first.rate), shortLane(w, l), roundHH(w, ans.roundT), profitSigned(first.profitFd), ans.bids.length - 1);
    return COCKPIT_DESK.nothingPays(nextLookHH(w, c, ans) ?? roundHH(w, ans.roundT));
  }
  const skip: Record<Exclude<DispatcherWouldBid["skip"], null | "coverage">, string> = {
    noBidOrder: COCKPIT_DESK.waits,
    authority: COCKPIT_DESK.authority,
    firstByHand: COCKPIT_DESK.firstByHand,
    handBid: COCKPIT_DESK.handBid,
    notFree: COCKPIT_DESK.onJob,
    // Its driver may be on the bus to it (busui.ts riderLine).
    noDriver: riderLine(w, t) ?? COCKPIT_DESK.noDriver,
    daysOff: COCKPIT_DESK.daysOff,
    homeNone: COCKPIT_DESK.homeNone,
    handOver: COCKPIT_DESK.handOver,
  };
  return skip[ans.skip];
}

/** A ready-made set of the desk's three orders: the floor over break-even and Book now's margin in whole percent, the empty miles. */
export interface DeskStyle {
  id: "rolling" | "balanced" | "picky";
  floor: number;
  dh: number;
  bn: boolean;
  bnPct: number;
}

/**
 * The desk's three styles, each inside the form's own bounds. Balanced is what the form's Defaults writes (defaultsOrders,
 * read through formOf as the form reads it). Keep rolling: the floor at break-even (the switch-on sheet's least margin,
 * MARGIN_CHOICES), half again the default empty miles (to the form's cap) and Book now on at the floor. Picky: the sheet's
 * largest margin, about 60% of the default empty miles, and Book now as Balanced has it.
 */
export function deskStyles(w: World, c: Company, cap: number): DeskStyle[] {
  const bookFirst = bookFirstShown(w);
  const base = formOfOrders(defaultsOrders(w, c), limitsShown(w) ? defaultEmptyMi(w) : 150, bookFirst ? 0 : 0.2);
  const def = Math.min(cap, base.dh);
  const tens = (x: number): number => Math.max(0, Math.min(cap, Math.round(x / 10) * 10));
  return [
    { id: "rolling", floor: Math.round(MARGIN_CHOICES[0]! * 100), dh: tens(def * 1.5), bn: true, bnPct: 0 },
    { id: "balanced", floor: base.floor, dh: def, bn: base.bn, bnPct: base.bnPct },
    { id: "picky", floor: Math.round(MARGIN_CHOICES[MARGIN_CHOICES.length - 1]! * 100), dh: tens(def * 0.6), bn: base.bn, bnPct: base.bnPct },
  ];
}

let reachMemo: { w: World | null; key: string; rows: BoardRow[] } = { w: null, key: "", rows: [] };
/**
 * What the desk's floor and empty miles reach on the board now for a truck (the board's own rows, boardRows, from where the
 * truck picks up next): the loads it may take within `dhMi` empty miles, and of those, the ones whose Book now pays the
 * floor `floorPct` over the row's break-even (the empty miles to the pickup counted in it, as the floor counts them), and that
 * floor a mile for the middle load in reach (`floorRate`, the median break-even times the floor; null with none in reach).
 * Kept for the hour and the truck's place and status.
 */
export function deskReach(w: World, c: Company, t: Truck, dhMi: number, floorPct: number, capMi: number): { inReach: number; pays: number; floorRate: number | null } {
  const key = `${c.id}:${t.id}:${t.place}:${t.status}:${t.nextLoadId ?? ""}:${w.round}:${Math.floor(w.t / 60)}:${capMi}:${actsApplied()}`;
  if (reachMemo.w !== w || reachMemo.key !== key) reachMemo = { w, key, rows: boardRows(w, c, t, { dest: "any", maxDh: capMi, query: "" }).filter((r) => r.block === null) };
  let inReach = 0;
  let pays = 0;
  const share = 1 + Math.max(0, floorPct) / 100;
  const bes: number[] = [];
  for (const r of reachMemo.rows) {
    if (!(r.dh <= dhMi + 1e-9)) continue;
    inReach++;
    bes.push(r.be);
    if (r.l.bookNow >= r.be * share - 1e-9) pays++;
  }
  bes.sort((a, b) => a - b);
  const mid = bes.length ? (bes.length % 2 ? bes[(bes.length - 1) / 2]! : (bes[bes.length / 2 - 1]! + bes[bes.length / 2]!) / 2) : null;
  return { inReach, pays, floorRate: mid === null ? null : mid * share };
}

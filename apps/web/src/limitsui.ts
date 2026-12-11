import {
  breakEvenPerMile,
  canMake,
  desperationParts,
  homeMiles,
  placeEndsInRegion,
  placeMiles,
  placeLegMiles,
  placeOfHub,
  truckFloor,
  crewed,
  dayOf,
  dispatcherWouldBid,
  dispatchLogOf,
  dispatchLogWithNoBids,
  mayTakeWhy,
  freeOf,
  fuelPrice,
  homeAllows,
  homePlan,
  homePlanNow,
  isRoundBoundary,
  lookaheadValue,
  handReachMi,
  nextRoundT,
  ordersWaitForHand,
  profitAt,
  reachLimit,
  readyToday,
  regionRadiusMi,
  rentDueWeek,
  rentPlanNext,
  rentWeekOfT,
  repositionNotice,
  roundT,
  sitSince,
  teamOf,
  windowsOn,
  type Company,
  type DispatcherWouldBid,
  type DispatchLogEntry,
  type Load,
  type NoBidEntry,
  type NoBidWhy,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { homeRunRule, hubAtHome } from "./ledger.js";
import { boardRows, ceilingShown, daysOffLeft, marketHeat, profitOver, rateShown, type BoardRow } from "./board.js";
import { PENDING, type RentWeek } from "./copy-pending.js";
import { DISPATCHER_ORDERS, PLAYER_DISPATCHER_ORDERS } from "./game.js";
import { fdFull, hoursLabel, plural, profitSigned } from "./format.js";
import { movesFor, otherMarket, paysFrom } from "./exits.js";
import { deliveryEtaMin, emptyRun } from "./rolling.js";
import { afterHour } from "./books.js";
import { truckNumber } from "./trucknos.js";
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
  const x: LimitsChoice = { regionMi: regionRadiusMi(w, c), margin: bidding && floor ? floor.breakEvenPlusPct : DEFAULT_MARGIN, cheapOut: floor?.cheapOut === true };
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
  return PLAYER_DISPATCHER_ORDERS.map((o) => (o.kind === "bid" || o.kind === "bookNow" || o.kind === "contracts" ? { ...o, maxDeadheadMi: emptyMi } : o));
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
export function switchOnOrders(orders: readonly StandingOrder[], x: LimitsChoice, runMi: number | null = null, emptyMi: number | null = null): StandingOrder[] {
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
  return [...rules, ...run, { kind: "region", radiusMi: x.regionMi }, ...keep];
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
  const x: LimitsChoice = { regionMi: w.cfg.dispatcher.limits.defaultRegionMi ?? null, margin: DEFAULT_MARGIN, cheapOut: false };
  if (emptyRunShown(w)) x.emptyRun = false;
  return switchOnOrders(rest, x, null, defaultEmptyMi(w));
}

/** Page batch P18, item 2: the confirm row's key, figures and words for the form's Defaults (TwoTap). */
export const DEFAULTS_KEY = "defaults";
export function defaultsTap(w: World, c: Company): { key: string; sig: string; ask: string; go: string } {
  const orders = defaultsOrders(w, c);
  const bid = find(orders, "bid");
  const floor = find(orders, "floor");
  const region = find(orders, "region");
  const pct = bid && bid.price.mode !== "ceilingPct" ? Math.round(bid.price.pct * 100) : 0;
  const ask = PENDING.defaultsAsk(pct, fdFull(bid?.maxDeadheadMi ?? defaultEmptyMi(w)), limitsShown(w) ? regionWords(region?.radiusMi ?? null) : null, PENDING.limitsFloorWords(Math.round((floor?.breakEvenPlusPct ?? 0) * 100)));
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
  | { kind: "floor"; rate: number; floor: number; /** The eased-floor words beside the floor (easedYours), or null. */ yours?: string | null; most?: boolean }
  | { kind: "home"; none: boolean; /** The truck is still running home empty: the driver is not home yet. */ run?: boolean }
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
   * Page batch P2, G5: for an idle truck, the load's ready time when it is not ready today (windows.ts readyToday): the bid
   * loop offers an idle truck only loads ready today, so the dispatcher bids on it only from its ready day. Else null.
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
}

/** Page batch P14, item 3: the engine's bid on a card's load at the next round (NextCard.bid), or null. */
export function nextBidOf(w: World, c: Company, truck: Truck, row: BoardRow): NextBid | null {
  if (!dispatcherBids(w, c)) return null;
  const ans = wouldBidOf(w, c, truck);
  const b = ans && ans.skip === null ? ans.bids.find((x) => x.loadId === row.l.id) : undefined;
  if (!ans || !b) return null;
  // Page batch P18, item 1: for an idle truck the answer is the round's (roundWorld), so the profit is the engine's own at the
  // round (pricedAt over the round's break-even), the figure its log gives the bid; two readings of one round then agree.
  const idle = roundWorld(w, c, truck, ans.roundT) !== null;
  const near = c.orders.some((o) => o.kind === "bid" && o.price.mode === "clearsNear");
  return { rate: b.rate, roundT: ans.roundT, profitFd: idle ? b.profitFd : profitOver(w, truck, b.rate, row.be, row.l.miles, row.l), floor: b.floor, near };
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
  const under = l.bookNow < b.floor - 0.005 ? PENDING.nextWontBook(l.bookNow.toFixed(2), rateShown(l, b.floor)) : null;
  const line = PENDING.nextBidsAt(rateShown(l, b.rate), whenAt(w, b.roundT), profitSigned(b.profitFd), under, b.near === true);
  // Page batch P18, item 7: a bid under the card's own Book now: how much more Book now makes, the card's two profits apart.
  // A won bid is paid at its own rate (board.ts award: clearedRate is the bid's rate), and the round may award it elsewhere.
  const more = Math.round(x.netFd - b.profitFd);
  return b.rate < l.bookNow - 0.005 && more >= 1 ? `${line} ${PENDING.nextBookMore(fdFull(more))}` : line;
}

const DAY_MIN_FLOOR = 60;
/** "Toward home" only for a load ending at least this many road miles nearer home than where the truck is free (ruling 4, rule 3). */
export const TOWARD_HOME_MI = 100;
let nextMemo: { w: World | null; t: number; at: Map<string, { orders: readonly StandingOrder[]; cards: NextCard[] }> } = { w: null, t: -1, at: new Map() };

/** Whether the company's dispatcher bids now: a bid order, and not waiting for the owner's first bid by hand. */
const dispatcherBids = (w: World, c: Company): boolean => c.orders.some((o) => o.kind === "bid") && !ordersWaitForHand(w, c);
export const bidsNow = dispatcherBids;

let wouldMemo: { w: World | null; t: number; round: number; cfg: unknown; at: Map<string, { orders: readonly StandingOrder[]; ans: DispatcherWouldBid | null }> } = { w: null, t: -1, round: -1, cfg: null, at: new Map() };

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
  if (wouldMemo.w !== w || wouldMemo.t !== w.t || wouldMemo.round !== w.round || wouldMemo.cfg !== w.cfg) wouldMemo = { w, t: w.t, round: w.round, cfg: w.cfg, at: new Map() };
  const key = `${c.id}:${t.id}:${t.place}:${t.status}:${t.nextLoadId ?? ""}:${w.manualBids.has(t.id) ? 1 : 0}:${roundAt ?? ""}:${homeKey(w, t)}`;
  const hit = wouldMemo.at.get(key);
  if (hit && hit.orders === c.orders) return hit.ans;
  // Page batch P18, item 1: an idle truck is read on the world as the round will stand (roundWorld), so its reach, floor and
  // driver's days out are the round's, not this minute's.
  const at = roundAt ?? roundT(w, w.round + 1);
  const view = roundWorld(w, c, t, at);
  const raw = view ? dispatcherWouldBid(view.w, c, view.t, at) : roundAt === undefined ? dispatcherWouldBid(w, c, t) : dispatcherWouldBid(w, c, t, roundAt);
  const shown = raw && raw.bids.some((b) => b.offBoard) ? { ...raw, bids: raw.bids.filter((b) => !b.offBoard) } : raw;
  const ans = shown ? idleByRound(w, t, shown) : shown;
  wouldMemo.at.set(key, { orders: c.orders, ans });
  return ans;
}

/**
 * Page batch P18, item 1: the world as the round at `at` reads an idle truck that stays idle and where it is until then, for
 * the engine's own answer (dispatcherWouldBid) and its reach (reachLimit). The engine reads the truck's time with no load
 * (the reach's multiple and the floor's idle part), the day's diesel, the truck's hours and its days off on the world's
 * clock, so the view's clock is the round's minute. What changes at each day's end between now and the round, as the
 * engine changes it: each seated driver's days out (labor.ts dailyDrivers: back to 0 at home, one more a day away; a driver
 * with days off set is left as is), and, where a lease week closes, the week's lessor shares paid (capacity.ts
 * chargeMinimumRent sets them to 0), which the rent credit reads. Null for a truck not idle, one holding its next load, or a
 * round not after now: the world as it stands is the round's then.
 */
export function roundWorld(w: World, c: Company, t: Truck, at: number): { w: World; t: Truck } | null {
  if (t.status !== "idle" || t.nextLoadId !== undefined || !(at > w.t)) return null;
  const day = w.cfg.time.gameMinutesPerDay;
  // The day ends the round comes after: a round on a midnight runs before that day's end (step.ts stepHour).
  const nights = Math.floor((at - 1) / day) - Math.floor(w.t / day);
  const props: PropertyDescriptorMap = { t: { value: at } };
  let truck = t;
  if (nights > 0) {
    const home = hubAtHome(w, c, t.hub);
    let staff: typeof w.staff | null = null;
    for (const id of [t.driverId, t.coDriverId]) {
      const d = id > 0 ? w.staff[id - 1] : undefined;
      if (!d || d.status !== "employed" || d.kind !== "driver" || d.homeUntilDay !== null) continue;
      staff ??= [...w.staff];
      staff[id - 1] = { ...d, awayDays: home ? 0 : d.awayDays + nights };
    }
    if (staff) props.staff = { value: staff };
    if (w.cfg.freeEntry.leases.enabled && rentWeekOfT(w, at - 1) > rentWeekOfT(w, w.t) && t.leaseShareWeekFd !== 0) {
      truck = { ...t, leaseShareWeekFd: 0 };
      const trucks = [...w.trucks];
      trucks[t.id - 1] = truck;
      props.trucks = { value: trucks };
    }
  }
  return { w: Object.create(w, props) as World, t: truck };
}

/** Page batch P18, item 1: the floor share the next round reads for the truck (roundWorld), or now's where it reads none. */
export function floorAtRound(w: World, c: Company, t: Truck): number {
  const view = roundWorld(w, c, t, roundT(w, w.round + 1));
  return view ? floorNowPct(view.w, c, view.t) : floorNowPct(w, c, t);
}
/**
 * Page batch P18, item 1: the truck's reach at the round the Leave-it lines read (the next round, or `roundAt`), for an idle
 * truck on the round's view (roundWorld); now for any other. Null for a company with neither empty-mile order.
 */
export function reachAtRound(w: World, c: Company, t: Truck, roundAt?: number): ReturnType<typeof reachLimit> {
  const view = roundWorld(w, c, t, roundAt ?? roundT(w, w.round + 1));
  return view ? reachLimit(view.w, c, view.t) : reachLimit(w, c, t);
}

/**
 * Page batch P16, item 1: a truck on a job is read now as planned ahead (windows.ts dispatchPlan, ahead: it also reads loads
 * ready up to the day after it is free, planLoads). One that will be free by the round's minute is idle at the round, and an
 * idle truck reads only the loads ready by the round's day (indexOpenLoads at the round's day, readyToday), so its bids and
 * refusals on loads ready later are left out: the round would not read them.
 */
function idleByRound(w: World, t: Truck, ans: DispatcherWouldBid): DispatcherWouldBid {
  if (ans.skip !== null || t.status === "idle" || !windowsOn(w)) return ans;
  const free = freeOf(w, t);
  if (free.why !== null || free.run.t > ans.roundT) return ans;
  const day = dayOf(ans.roundT, w.cfg);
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
  if (why.kind === "home") return { kind: "home", none: false };
  const radius = regionRadiusMi(w, c);
  if (why.kind === "region" && radius !== null) return { kind: "region", mi: homeMiles(w, c, row.l.destPlace), radiusMi: radius };
  if (why.kind === "floor") {
    const pick = floorPickEased(c, row.be > 0 ? why.floorRate / row.be - 1 : 0);
    return { kind: "floor", rate: why.mostRate, floor: why.floorRate, yours: pick !== null ? easedYours(w, c, truck, pick) : null, most: true };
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
  if (row.l.bookNow < floor - 0.005) {
    const pick = floorPickEased(c, row.be > 0 ? floor / row.be - 1 : 0);
    return { kind: "floor", rate: row.l.bookNow, floor, yours: pick !== null ? easedYours(w, c, truck, pick) : null };
  }
  // Page batch P2, G5: the driver's home rules as the bid path reads them (truckSits.ts homePlanNow, homeAllows), so a card
  // under an idle card that says nothing in reach says why it differs.
  const home = homePlanNow(w, c, truck);
  if ((home.none || home.homewardOnly) && !homeAllows(w, c, home, fromHub, row.l)) return { kind: "home", none: home.none, run: truck.status === "repositioning" };
  return null;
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
  if (nextMemo.w !== w || nextMemo.t !== w.t) nextMemo = { w, t: w.t, at: new Map() };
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
    const readyT = truck.status === "idle" && !readyToday(w, row.l) && row.l.readyT !== undefined ? row.l.readyT : null;
    cards.push({ row, pick: "best", netFd: row.profitBook, days, perDayFd: row.profitBook / days, payFd: owner && row.draw >= 0.5 ? row.draw : null, pickupT: run.pickupT, loadT: run.loadT ?? run.pickupT, deliverByT: row.l.latestDeliveryT ?? row.l.appointmentT, readyT, outRatio: marketHeat(w, row.l.dest, row.l.equipment), mark: nextMark(w, c, truck, row, fromHub, free.place), bid: nextBidOf(w, c, truck, row) });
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

/**
 * Page batch P9, item 4: the time a Next load card's job takes, as its line gives it ("7 h", "3 d 3 h"): the card's own span
 * (NextCard.days, from when the truck is free to its arrival at the receiver, at least an hour), the span its profit a day
 * (perDayFd, the "Most profit a day" rank) is worked out over, to the nearest hour, so the rank and the line can't disagree.
 */
export const nextTakes = (x: NextCard): string => hoursLabel(Math.max(1, Math.round(x.days * 24)));

/** Whether the truck's next slot is open for the list: crewed, and free to book (windowsui.ts boardable). */
export const slotOpen = (w: World, t: Truck): boolean => crewed(t) && boardable(w, t);

/** A place with its state: "Cedar Rapids, IA". */
export const placeWithState = (w: World, p: number): string => {
  const x = w.net.places[p]!;
  return x.state ? `${x.name}, ${x.state}` : x.name;
};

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
export function nextMarkLine(w: World, c: Company, m: NextMark): string {
  if (m.kind === "region") return PENDING.nextWontRegion(fdFull(m.mi), placeWithState(w, placeOfHub(c.homeHub)), fdFull(m.radiusMi));
  if (m.kind === "empty") return PENDING.nextWontEmpty(fdFull(m.mi), fdFull(m.reachMi));
  if (m.kind === "home") return PENDING.nextWontHome(m.none, fdFull(w.cfg.map.nearbyRadiusMi), m.run === true);
  if (m.kind === "wont") return PENDING.nextWont(wontWords(w, m.why, m.opensT));
  if (m.most) return PENDING.nextWont(PENDING.wontFloorMost(ceilingShown(m.rate), m.floor.toFixed(2), m.yours ?? null));
  // Page batch P14, item 3: Book now under the floor, on a load the engine's answer does not read now (past the reach, ready
  // on a later day, a truck it reads no load for): the dispatcher won't book it, which is all the page can say; it may yet
  // bid on it at a later round, so not "won't take it".
  return PENDING.nextWontFloor(m.rate.toFixed(2), m.floor.toFixed(2), m.yours ?? null);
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
      return PENDING.wontFloorMost(ceilingShown(why.mostRate), why.floorRate.toFixed(2));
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
export function easedYours(w: World, c: Company, t: Truck, yours: number): string {
  const p = desperationParts(w, c, t);
  if (!(p.value > 0)) return PENDING.limitsFloorYours(yours);
  // Page batch P18, item 8: at home the away part counts no days from home (the engine's count resets at the day's end).
  const cause = p.idle.part >= p.away.part ? PENDING.easedNoLoad(hoursLabel(p.idle.hours)) : p.atHome ? PENDING.easedAwayHome : PENDING.easedAway(plural(Math.floor(p.away.days), "day"));
  return PENDING.limitsFloorEased(yours, cause, p.atHome);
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
  const home = t.driverId > 0 && homePlan(w, c, t, { at: t, startT: freeOf(w, t).run.t }).homewardOnly;
  const where = home ? PENDING.limitsWhereHome : r === null ? PENDING.limitsWhereAnywhere : PENDING.limitsWhereWithin(fdFull(r), placeWithState(w, placeOfHub(c.homeHub)));
  const lim = reachLimit(w, c, t);
  // Page batch P18, item 1: an idle truck's rules are the round's (roundWorld): the reach and the floor it will bid with
  // there. Where the reach is wider by then, the line gives that reach, "by then", with the owner's figure and why it grows.
  const view = roundWorld(w, c, t, roundT(w, w.round + 1));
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
  if (first === null) {
    // No card (nothing in reach pays by the cards' test): an idle truck's cards above speak for it, so the rules' line; a
    // truck on a job, what the round holds, as under a card the round places no bid on, with no "not this one".
    if (!job) return ruleLine();
    if (ans.bids.length === 0) {
      shownBids(w, c, t, []);
      return PENDING.insteadNoBid(when, rules, sits);
    }
    const best = otherBidsBest(w, c, t, ans);
    shownBids(w, c, t, best.top ? [best.top] : []);
    return PENDING.insteadOtherBids(when, ans.bids.length, best.priced, best.top, rules, sits, skip, false);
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
    return PENDING.insteadAlsoBids(when, ans.bids.length - 1, best.priced, top, sits, skip);
  }
  // A card whose load the answer bids on but whose own bid line is missing: the rules' line, as before.
  if (own) return ruleLine();
  // Page batch P15, item 1, and P16, item 1(a) and (c): under a first card the round places no bid on, what the round holds
  // as the board stands: no bid at all, or its bids on other loads, how many, and the most one of them can make if it wins
  // (the truck takes one load a round at most). The rules follow as its limits.
  if (ans.bids.length === 0) {
    shownBids(w, c, t, []);
    return PENDING.insteadNoBid(when, rules, sits);
  }
  const best = otherBidsBest(w, c, t, ans);
  shownBids(w, c, t, best.top ? [best.top] : []);
  return PENDING.insteadOtherBids(when, ans.bids.length, best.priced, best.top, rules, sits, skip);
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
  const from = free.run.t - hours * 60;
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
    return t.status === "repositioning" ? PENDING.insteadHomeOnArrival(days, whenAt(w, roundT(w, r))) : PENDING.insteadHomeOnDelivery(days, whenAt(w, roundT(w, r)));
  }
  return PENDING.insteadNotFree(hours, whenAt(w, free.run.t), whenAt(w, roundT(w, r)), rules);
}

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
 * fatigue.homeward.deadheadAfterRounds. `runT`, that round's minute; `first`, whether it is the first round; the run's miles
 * and cash as the page prices an empty run (rolling.ts emptyRun), and the days off (the home rule's restDays, else
 * fatigue.resetDays). Null without days off ordered, for a truck holding its next load, with no free time, or where the truck
 * stands (or is free) inside the home radius: the days off start there.
 */
export interface HomeRunPlan {
  job: boolean;
  fromPlace: number;
  runT: number;
  first: boolean;
  rounds: number;
  mi: string;
  fd: string;
  days: number;
}
export function homeRunPlan(w: World, c: Company, t: Truck): HomeRunPlan | null {
  if (!daysOffOrdered(w, t) || t.nextLoadId !== undefined || t.status === "parked" || t.status === "listed" || t.status === "retired") return null;
  const job = t.status !== "idle";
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
  const ahead = rule === "runs" ? 0 : Math.max(0, k - idle0 - 1);
  const run = emptyRun(w, t, fromHub, c.homeHub);
  const hm = find(c.orders, "homeTime");
  return { job, fromPlace, runT: roundT(w, r + ahead), first: ahead === 0, rounds: job ? ahead + 1 : idle0 + ahead + 1, mi: run.mi, fd: run.fd, days: hm?.restDays ?? w.cfg.fatigue.resetDays };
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
  if (plan.job) run = PENDING.homeRunJob(placeWithState(w, plan.fromPlace), plan.first, runAt, plan.rounds, plan.mi, plan.fd);
  else {
    const next = ans && ans.skip === null ? ans : null;
    const when = whenAt(w, next?.roundT ?? roundT(w, w.round + 1));
    if (next && next.bids.length > 0) {
      const best = otherBidsBest(w, c, t, next);
      bids = PENDING.homeRunBids(when, next.bids.length, best.top ? best.top.profit : null);
      run = PENDING.homeRunIfNone(plan.first, runAt, plan.mi, plan.fd);
    } else run = PENDING.homeRunNoBid(when, plan.first, runAt, plan.mi, plan.fd);
  }
  return PENDING.homeRunInstead(bids, run, plan.days, lead);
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
 * order's own margin.
 */
export function floorNowPct(w: World, c: Company, t: Truck): number {
  const floor = find(c.orders, "floor");
  if (t.status !== "idle") return floor?.breakEvenPlusPct ?? 0;
  const probe = { origin: t.hub, dest: t.hub, equipment: t.trailer } as Parameters<typeof truckFloor>[3];
  return Math.max(0, truckFloor(w, c, t, probe, 1) - 1);
}

/** With the slot taken by a load booked ahead: who booked it (Load.aheadByHand: the owner) and what a release costs now. */
export function slotTakenLine(w: World, c: Company, t: Truck): string | null {
  const l = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  if (!l || !w.cfg.windows) return null;
  const cl = claimsAt(w, l, l.clearedRate);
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
 * One line of the log in words, or null for the owner's own booking (not the dispatcher's). The director's ruling 2 of
 * 2026-12-08: each line is formatted from its entry alone (dispatcherLimits.ts DispatchLogEntry), so it reads the same a
 * day later: the lane from its places, a notice's time from its game minute, its miles, cost and count, a re-post's old
 * hub and cause, a withdrawal's cause, a run's miles, a lost bid's winner by the name kept and what beat it. It never looks
 * up a load or a round. An entry written before these fields were kept still draws, in the old words.
 */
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
    // Page batch P17, item 8(b): the empty miles as the entry kept them. Round 2: P5's "past your 150 mi, after 1 d idle" comes
    // from the page's record of the owner's figure and the truck's idle clock at the bid's first hour (noteClauses); with no
    // record, nothing more.
    const rec = e.result === "won" ? clauseOf(w, c, e) : undefined;
    const past = rec && rec.kind === "bid" ? pastOfRecord(rec, e.dhMi) : null;
    const empty = e.dhMi !== undefined && e.dhMi >= 0.5 ? PENDING.didEmptyMi(fdFull(Math.round(e.dhMi))) + (past ? PENDING.didPastYours(past.own, past.hours) : "") : "";
    // Page batch P14, item 2: a lost bid whose rate the floor set (the entry's atFloor) says so. The producer's amendment: only
    // where a carrier won it at a lower rate; a bid lost because the truck won another load, or that no carrier took, or that a
    // dearer carrier won, was not lost to its floor.
    const underbid = e.result === "lost" && e.atFloor && e.lostTo !== undefined && e.lostTo.rate < e.rate - 0.005;
    // Page batch P15, item 4: the same loss with its entry saying the floor did not set the rate: the bid order's ask did
    // (priceLoad). The order is the entry's own (its place in the orders); its price mode names how it asks, no figure.
    const overFloor = e.result === "lost" && e.atFloor === false && e.lostTo !== undefined && e.lostTo.rate < e.rate - 0.005;
    // Page batch P17, item 8(b): how the order priced is the orders', not the entry's (it keeps the order's place, not its
    // mode). Round 2: the mode as the page recorded it at the bid's first hour (noteClauses); with no record, only that the
    // bid was over the floor (didOverFloorPlain).
    const priced = overFloor ? clauseOf(w, c, e) : undefined;
    return PENDING.didBid(when, no, lane(e), e.rate.toFixed(2), result, empty) + (underbid ? PENDING.didAtFloor : overFloor ? (priced && priced.kind === "bid" && priced.clears !== null ? PENDING.didOverFloor(priced.clears) : PENDING.didOverFloorPlain) : "");
  }
  if (e.kind === "book") return PENDING.didBook(when, no, lane(e), e.rate.toFixed(2), e.via === "tender", profit(e));
  if (e.kind === "notice") {
    const hub = hubWithState(w, e.hub);
    if (e.step === undefined || e.dueT === undefined) return PENDING.didNotice(when, no, w.net.hubs[e.hub]!.name, whenAt(w, roundT(w, e.round)), e.updated === true);
    const at = whenAt(w, e.dueT);
    const share = cashShareWords(w);
    if (e.step === "withdraw") return PENDING.didNoticeWithdraw(when, no, hub, PENDING.noticeCause(e.cause ?? "held", share));
    if (e.step === "repost" && e.was) return PENDING.didNoticeRepost(when, no, hubWithState(w, e.was.hub), PENDING.noticeCause(e.was.cause, share), hub, at, runCost(e));
    return PENDING.didNoticePost(when, no, hub, at, runCost(e));
  }
  if (e.kind === "reposition") return e.emptyMi !== undefined ? PENDING.didMovedMi(when, no, hubWithState(w, e.hub), fdFull(Math.round(e.emptyMi)), runCost(e)) : PENDING.didMoved(when, no, w.net.hubs[e.hub]!.name);
  const tender = e.via === "tender";
  if (e.limit === "floor" && e.floorRate !== undefined && !tender) return PENDING.didPassedFloor(when, no, lane(e), e.rate.toFixed(2), e.floorRate.toFixed(2));
  // Page batch P3, H2: a region pass with its measure (region.ts regionMeasure: since engine part 6 the delivery town's miles
  // from the home town; an entry written before keeps the hubs' figures) gives the miles; an older entry, as before.
  const miles = e.limit === "region" && e.region ? { dest: fdFull(Math.round(e.region.destMi)), radius: e.region.radiusMi === null ? null : fdFull(Math.round(e.region.radiusMi)) } : null;
  return PENDING.didPassed(when, no, lane(e), e.rate.toFixed(2), e.limit === "region", tender, e.floorRate !== undefined ? e.floorRate.toFixed(2) : null, miles);
}

/**
 * Page batch P5, B3: a bid's empty miles past the owner's own figure (dispatcherLimits.ts reachLimit's ownerMi, from the
 * orders as they stand now: the entry keeps none), with how long the truck had had no load at the bid: from the time it last
 * went idle (Truck.idleSinceT) while that is still at or before the bid, else null (it has been idle again since). The
 * clock carried over an empty run (sitSinceT) is gone once a load is won, so after a run this counts from the run's end.
 * Page batch P8, item 4: so the hours are given only when they are a day or more, and null under a day. The reach widens
 * only after a day with no load (sitSinceT's clock), so a figure under a day here is idleSinceT restarted by an empty
 * run's arrival, and "after 9 h idle" beside a reach past the owner's miles read as the rule broken (the first-time
 * player's pass of 2026-12-09). The lines then fall to their form without hours. The engine is to keep the true figure on
 * the entry in its next batch.
 */
export function pastYours(w: World, c: Company, e: { truckId: number; t: number; dhMi?: number }): { own: string; hours: string | null } | null {
  const t = w.trucks[e.truckId - 1];
  const lim = t ? reachLimit(w, c, t) : null;
  if (!t || !lim || e.dhMi === undefined) return null;
  // The producer's amendment after the eleventh preview's QA: the owner's figure as first read for the entry, so a line
  // already shown is not restated against a figure set since (a bid at 147 mi empty under 180 mi read "past your 30 mi"
  // once the figure was set to 30). Kept in the page's memory, by world and entry; the entry itself holds no figure.
  let kept = OWN_KEPT.get(w);
  if (!kept) OWN_KEPT.set(w, (kept = new Map()));
  const key = `${e.truckId}:${e.t}`;
  const own = kept.get(key) ?? lim.ownerMi;
  kept.set(key, own);
  if (e.dhMi <= own + 0.5) return null;
  return { own: fdFull(own), hours: e.t - t.idleSinceT >= 24 * 60 ? hoursLabel((e.t - t.idleSinceT) / 60) : null };
}
const OWN_KEPT = new WeakMap<World, Map<string, number>>();

/**
 * Page batch P5, B3: on the truck card while it heads empty to a pickup the dispatcher won past the owner's own empty
 * miles, the clause once (the newest won bid for its load in the log); null otherwise.
 */
export function wonFarLine(w: World, c: Company, t: Truck): string | null {
  if (!limitsShown(w) || t.status !== "toPickup" || t.loadId === null) return null;
  const log = dispatchLogOf(w, c.id);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind !== "bid" || e.loadId !== t.loadId || e.result !== "won") continue;
    // Page batch P17, round 2: the log's own record where the page made one, so the card and the log say the same.
    const rec = clauseOf(w, c, e);
    const past = rec && rec.kind === "bid" ? pastOfRecord(rec, e.dhMi) : pastYours(w, c, e);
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

function didLinesUpTo(w: World, c: Company, n: number): string[] {
  // Page batch P6, B2: with the rounds' no-bid entries in their places (dispatcherLimits.ts dispatchLogWithNoBids), each
  // one line by its own time; they count toward the five like any other line.
  const log = dispatchLogWithNoBids(w, c.id);
  const also = noBidsBefore(w, c, log);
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
  const shown: { e: DispatchLogEntry | NoBidEntry | HomeRunSeen; s: string }[] = [];
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind === "passed" && e.via !== "tender" && noBidRound.has(`${e.truckId}:${e.round}`)) continue;
    if (alsoRan(e)) continue;
    const line = e.kind === "noBid" ? noBidLine(w, c, e) : didLine(w, c, e);
    const more = e.kind === "bid" && e.result === "won" ? (folded.get(`${e.truckId}:${e.round}`) ?? 0) : 0;
    const named = e.kind === "bid" && e.result === "won" ? (lostNamed.get(`${e.truckId}:${e.round}`) ?? 0) : 0;
    const before = e.kind === "noBid" ? also.get(e) : undefined;
    const s = line && named > 0 ? line + PENDING.didRoundAccount(more, named) : line && more > 0 ? line + PENDING.didAlsoBid(more) : line && before ? line + PENDING.didNoBidAlso(before.length, whenAt(w, before[0]!.t)) : line;
    if (s) shown.push({ e, s });
  }
  // Page batch P18, item 3: the home rule's run home for days off, which the engine's log does not hold, from the page's
  // record (noteHomeRuns), in its place by time; it stands for that round's no-bid line for the truck, which it replaces.
  for (const x of HOME_RUNS.get(w)?.get(c.id) ?? []) {
    const t = w.trucks[x.truckId - 1];
    const item = { e: x, s: PENDING.didHomeRun(whenAt(w, x.t), t ? truckNumber(w, t) : x.truckId, x.mi, x.fd) };
    const same = shown.findIndex((y) => y.e.kind === "noBid" && y.e.truckId === x.truckId && y.e.round === x.round);
    if (same >= 0) shown.splice(same, 1, item);
    else {
      const at = shown.findIndex((y) => y.e.t < x.t);
      shown.splice(at < 0 ? shown.length : at, 0, item);
    }
  }
  const sameRound = (a: DispatchLogEntry | NoBidEntry | HomeRunSeen, b: DispatchLogEntry | NoBidEntry | HomeRunSeen): boolean => a.kind === "bid" && b.kind === "bid" && a.round === b.round && a.truckId === b.truckId;
  for (let i = 0; i < shown.length; i++) {
    const won = shown[i]!;
    if (won.e.kind !== "bid" || won.e.result !== "won") continue;
    const first = shown.findIndex((x) => sameRound(x.e, won.e));
    if (first >= 0 && first < i) shown.splice(first, 0, ...shown.splice(i, 1));
  }
  // Page batch P17, item 1(d): a round's first line for a truck (its won line first, as above) takes what became of the load
  // the page last showed a bid on for it at that round, where the round placed none on it (goneLine).
  const told = new Set<string>();
  for (const x of shown) {
    if (x.e.kind !== "noBid" && x.e.kind !== "bid") continue;
    const k = `${x.e.truckId}:${x.e.round}`;
    if (told.has(k)) continue;
    told.add(k);
    const gone = goneLine(w, c, x.e.truckId, x.e.round, log);
    if (gone) x.s += gone;
  }
  return shown.slice(0, n).map((x) => x.s);
}

// --- Page batch P18, item 3: the run home for days off, which the engine's log does not hold -----------------------------

/**
 * A run home empty for days off the page saw start at a round (noteHomeRuns): the round's minute and number, the truck, and
 * the run's miles and cash as the page priced it then (rolling.ts emptyRun from the truck's hub). Page memory by world, never
 * on it: a reload loses it, and the log then shows the round's no-bid line as the engine wrote it.
 */
type HomeRunSeen = { kind: "homeRun"; t: number; round: number; truckId: number; mi: string; fd: string };
const HOME_RUNS = new WeakMap<World, Map<number, HomeRunSeen[]>>();
const IDLE_SEEN = new WeakMap<World, Set<number>>();
/**
 * Once an hour, after the engine's (books.ts afterHour): a truck of a human company that was idle at the hour before and now,
 * on a round's minute, runs empty to its home hub with days off ordered, its whole leg still ahead (the home rule's run,
 * board.ts maybeReposition, set as the round ended; a run the owner orders starts between hours and has moved by then).
 */
function noteHomeRuns(w: World): void {
  const before = IDLE_SEEN.get(w);
  const idle = new Set<number>();
  const round = isRoundBoundary(w.t, w.cfg);
  for (const c of w.companies) {
    if (!c.human) continue;
    for (const t of w.trucksByCompany.get(c.id) ?? []) {
      if (t.status === "idle") idle.add(t.id);
      if (!round || !before?.has(t.id) || t.status !== "repositioning" || t.targetHub !== c.homeHub || !daysOffOrdered(w, t)) continue;
      if (Math.abs(t.remainingMi - placeLegMiles(w, t.place, t.targetPlace)) > 0.5) continue;
      let m = HOME_RUNS.get(w);
      if (!m) HOME_RUNS.set(w, (m = new Map()));
      const list = m.get(c.id) ?? [];
      // Priced for the truck standing idle, as homeRunPlan priced it before the round: for a truck already running empty the
      // engine prices a turn at the nearest town (trips.ts emptyRunCost), which is another run.
      const run = emptyRun(w, Object.create(t, { status: { value: "idle" } }) as Truck, t.hub, c.homeHub);
      if (!list.some((x) => x.truckId === t.id && x.t === w.t)) list.push({ kind: "homeRun", t: w.t, round: w.round, truckId: t.id, mi: run.mi, fd: run.fd });
      const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
      m.set(c.id, list.filter((x) => x.t >= oldest));
    }
  }
  IDLE_SEEN.set(w, idle);
}
afterHour(noteHomeRuns);
/** Tests: the page's record of runs home goes, as on a reload. */
export const forgetHomeRuns = (w: World): void => {
  HOME_RUNS.delete(w);
  IDLE_SEEN.delete(w);
};

// --- Page batch P18, item 9: why the empty-run order plans no run -------------------------------------------------------

/**
 * For an idle truck with the empty-run order ticked and no run posted for it (repositionNotice): why the order plans none
 * at the next round, by the engine's test (board.ts repositionPaid, its order's idle rounds; truckSits.ts payingMoves, as
 * exits.ts movesFor reads it; board.ts orderTarget, as exits.ts otherMarket mirrors it). "waits": the order's idle rounds are
 * not up at the next round (`k` rounds, `passed` so far, the round it first looks, `fromT`); "here": a load within the truck's
 * reach pays it where it stands, which holds the truck there; "none": no hub within the order's miles (`mi`; null for an
 * order that names a hub) passes the run test. Null where the order will post a run at the round as things stand, or with
 * no order, the rule off, or a truck that is not idle.
 */
export type RunWhy = { kind: "waits"; k: number; passed: number; fromT: number } | { kind: "here" } | { kind: "none"; mi: number | null };
export function emptyRunWhy(w: World, c: Company, t: Truck, ahead = 1): RunWhy | null {
  if (t.status !== "idle" || !emptyRunShown(w) || repositionNotice(w, t)) return null;
  const orders = c.orders.filter((o): o is Extract<StandingOrder, { kind: "reposition" }> => o.kind === "reposition");
  if (!orders.length) return null;
  const k = Math.min(...orders.map((o) => o.afterIdleRounds));
  if (t.idleRounds + ahead < k) return { kind: "waits", k, passed: t.idleRounds, fromT: roundT(w, w.round + k - t.idleRounds) };
  const m = movesFor(w, c, t);
  if (m.here()) return { kind: "here" };
  if (otherMarket(w, c, t, m, ahead) !== null) return null;
  const within = orders.filter((o) => t.idleRounds + ahead >= o.afterIdleRounds && typeof o.to === "object" && "openLoadsWithinMi" in o.to).map((o) => (o.to as { openLoadsWithinMi: number }).openLoadsWithinMi);
  return { kind: "none", mi: within.length ? Math.max(...within) : null };
}
/** emptyRunWhy in the idle card's words. */
export function emptyRunWhyLine(w: World, c: Company, t: Truck): string | null {
  const y = emptyRunWhy(w, c, t);
  if (!y) return null;
  return y.kind === "waits" ? PENDING.runWhyWaits(y.k, y.passed, whenAt(w, y.fromT)) : y.kind === "here" ? PENDING.runWhyHere : PENDING.runWhyNone(y.mi === null ? null : fdFull(y.mi));
}
/**
 * For the log's no-bid line of a round (noBidLine): a truck still idle once the round has run (the afterHour hook), with the
 * empty-run order's idle rounds up (`k`, the fewest of its orders; `passed`, the truck's idle rounds then) and no run posted
 * or made. The engine logs no reason for planning none, and the board the page reads after the round is not the one the
 * order read, so the line gives only the rounds. Page memory by world; a reload loses it, and the line reads as the engine
 * wrote it.
 */
const RUN_WAITED = new WeakMap<World, Map<string, { k: number; passed: number }>>();
function noteRunWaited(w: World): void {
  if (!isRoundBoundary(w.t, w.cfg) || !emptyRunShown(w)) return;
  for (const c of w.companies) {
    if (!c.human) continue;
    for (const t of w.trucksByCompany.get(c.id) ?? []) {
      if (t.status !== "idle" || repositionNotice(w, t)) continue;
      const ks = c.orders.flatMap((o) => (o.kind === "reposition" ? [o.afterIdleRounds] : []));
      if (!ks.length || t.idleRounds < Math.min(...ks)) continue;
      let m = RUN_WAITED.get(w);
      if (!m) RUN_WAITED.set(w, (m = new Map()));
      m.set(`${t.id}:${w.round}`, { k: Math.min(...ks), passed: t.idleRounds });
    }
  }
}
afterHour(noteRunWaited);

// --- Page batch P17, item 1(d): what became of a load a Leave-it line named --------------------------------------------

/** A bid the page showed with its lane in a Leave-it line, for a truck and round: its load, lane and profit if it won. */
type ShownBid = { loadId: number; lane: string; profitFd: number };
/** What the page read of a shown load once it was no longer open to the company: when (`round`, w.round then) and how. */
type Fate = { round: number; how: "booked" | "local" | "gone" | "ours" };
/**
 * Page memory, by world (never on it; a reload loses it, and the log then says nothing more): the bids the last Leave-it
 * line shown for each truck named for its next round, by `${companyId}:${truckId}:${round}`; and what became of those
 * loads, read once an hour (noteFates).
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
  const bid = new Set(log.flatMap((e) => (e.kind === "bid" && e.truckId === truckId && e.round === round ? [e.loadId] : [])));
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

// --- Page batch P17, item 8: the no-bid rounds the engine folds away -----------------------------------------------------

/**
 * dispatcherLimits.ts logNoBid keeps only a truck's newest no-bid entry when nothing but passes or notices came after the one
 * before, so a truck that sat two rounds shows one line. The page keeps, once an hour, the no-bid entries it saw (page
 * memory by world, lost on a reload), and the kept line names the rounds of its run the engine dropped (didNoBidAlso).
 */
const NOBIDS_SEEN = new WeakMap<World, Map<number, NoBidEntry[]>>();
function noteNoBids(w: World): void {
  for (const c of w.companies) {
    if (!c.human) continue;
    const log = dispatchLogWithNoBids(w, c.id);
    if (log.length === 0) continue;
    let m = NOBIDS_SEEN.get(w);
    if (!m) NOBIDS_SEEN.set(w, (m = new Map()));
    const list = m.get(c.id) ?? [];
    for (const e of log) if (e.kind === "noBid" && !list.some((x) => x.truckId === e.truckId && x.t === e.t)) list.push({ ...e });
    // As long as the engine keeps its log (dispatcher.limits.logDays), not by the log's oldest entry: the entry it dropped
    // may have been its oldest.
    const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
    m.set(c.id, list.filter((x) => x.t >= oldest));
  }
}
afterHour(noteNoBids);
/** Tests: the page's memory of no-bid entries goes, as on a reload. */
export const forgetNoBids = (w: World): void => void NOBIDS_SEEN.delete(w);
/** For each no-bid entry in the log, the earlier no-bid entries of its truck's run the page saw and the engine dropped, oldest first. */
function noBidsBefore(w: World, c: Company, log: readonly (DispatchLogEntry | NoBidEntry)[]): Map<DispatchLogEntry | NoBidEntry, NoBidEntry[]> {
  const out = new Map<DispatchLogEntry | NoBidEntry, NoBidEntry[]>();
  const seen = NOBIDS_SEEN.get(w)?.get(c.id);
  if (!seen || seen.length === 0) return out;
  for (const e of log) {
    if (e.kind !== "noBid") continue;
    // The run: back from this entry to the truck's last entry in the log that is not a pass or a notice (logNoBid's own test).
    let since = -Infinity;
    for (const x of log) if (x !== e && x.truckId === e.truckId && x.t < e.t && x.kind !== "passed" && x.kind !== "notice" && x.t > since) since = x.t;
    const dropped = seen.filter((x) => x.truckId === e.truckId && x.t < e.t && x.t > since && !log.some((y) => y.kind === "noBid" && y.truckId === x.truckId && y.t === x.t));
    if (dropped.length > 0) out.set(e, dropped.sort((a, b) => a.t - b.t));
  }
  return out;
}

// --- Page batch P17, round 2: what a logged line told the player, recorded at the entry's first hour ---------------------

/**
 * A log entry's clauses that read more than the entry holds, as the page read them at the first hour after the entry was
 * written (the hour of its round): for a no-bid round, the reach the truck had at the round's minute (noBidReachMi) and when
 * the first load held for local carriers then opens to everyone (Load.localUntilRound + 1, its own, not always the next
 * round); for a bid, how its order priced (the order at the entry's place: from what loads usually clear near, or not;
 * null with no bid order there), the owner's own empty miles (reachLimit's ownerMi) and the truck's time idle at the bid
 * (null on a job). Page memory by world (never on it): the same from then on, lost on a reload; an entry with no record
 * takes the plain words and keeps them, since a record is never made later than that hour.
 */
type Clause =
  | { kind: "noBid"; reachMi: number | null; opensT: number | null }
  | { kind: "bid"; clears: boolean | null; ownMi: number | null; idleMin: number | null };
const CLAUSES = new WeakMap<World, Map<string, Clause & { t: number }>>();
const clauseKey = (c: Company, e: DispatchLogEntry | NoBidEntry): string | null =>
  e.kind === "noBid" ? `${c.id}:n:${e.truckId}:${e.round}:${e.t}` : e.kind === "bid" ? `${c.id}:b:${e.truckId}:${e.round}:${e.t}:${e.loadId}:${e.order}` : null;
function clauseOf(w: World, c: Company, e: DispatchLogEntry | NoBidEntry): Clause | undefined {
  const k = clauseKey(c, e);
  return k === null ? undefined : CLAUSES.get(w)?.get(k);
}
/** A no-bid line's reach in words from the record, or null (the plain words). */
function reachOf(w: World, c: Company, e: NoBidEntry): string | null {
  const rec = clauseOf(w, c, e);
  return rec && rec.kind === "noBid" && rec.reachMi !== null ? fdFull(rec.reachMi) : null;
}
/** A won bid's "past your" figures from the record (pastYours's rule: the hours only at a day or more), or null. */
function pastOfRecord(rec: Extract<Clause, { kind: "bid" }>, dhMi: number | undefined): { own: string; hours: string | null } | null {
  if (rec.ownMi === null || dhMi === undefined || dhMi <= rec.ownMi + 0.5) return null;
  return { own: fdFull(rec.ownMi), hours: rec.idleMin !== null && rec.idleMin >= 24 * 60 ? hoursLabel(rec.idleMin / 60) : null };
}
/** When the first load held for local carriers at `round`, among the loads the truck's answer reads now, opens to everyone. */
function heldOpensT(w: World, c: Company, t: Truck, round: number): number | null {
  const ans = wouldBidOf(w, c, t);
  if (!ans) return null;
  let first: number | null = null;
  for (const id of [...ans.wont.keys(), ...ans.bids.map((b) => b.loadId)]) {
    const l = w.loads.get(id);
    if (!l || !(l.localUntilRound >= round) || l.postedRound > round) continue;
    if (first === null || l.localUntilRound < first) first = l.localUntilRound;
  }
  return first === null ? null : roundT(w, first + 1);
}
/** Once an hour, after the engine's (books.ts afterHour): a record for each bid and no-bid entry written within the hour. */
export function noteClauses(w: World): void {
  const hour = 60;
  for (const c of w.companies) {
    if (!c.human) continue;
    let m = CLAUSES.get(w);
    for (const e of dispatchLogWithNoBids(w, c.id)) {
      if (e.kind !== "noBid" && e.kind !== "bid") continue;
      if (!(e.t <= w.t && w.t - e.t < hour)) continue;
      const k = clauseKey(c, e)!;
      if (m?.has(k)) continue;
      const t = w.trucks[e.truckId - 1];
      if (!t || t.id !== e.truckId) continue;
      let rec: Clause;
      if (e.kind === "noBid") {
        const local = e.cause === "notDispatchers" && e.which.some((x) => x.why === "local");
        rec = { kind: "noBid", reachMi: noBidReachMi(w, c, e), opensT: local ? heldOpensT(w, c, t, e.round) : null };
      } else {
        const placed = c.orders[e.order];
        const lim = reachLimit(w, c, t);
        // The idle clock only for a truck that was idle for this bid: none on a job (its load is another), whose idleSinceT is
        // from before the job.
        const idle = (t.loadId === null || t.loadId === e.loadId) && t.idleSinceT <= e.t ? e.t - t.idleSinceT : null;
        rec = { kind: "bid", clears: placed?.kind === "bid" ? placed.price.mode === "clearsNear" : null, ownMi: lim ? lim.ownerMi : null, idleMin: idle };
      }
      if (!m) CLAUSES.set(w, (m = new Map()));
      m.set(k, { ...rec, t: e.t });
    }
    if (m) {
      const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
      for (const [k, x] of m) if (x.t < oldest) m.delete(k);
    }
  }
}
afterHour(noteClauses);
/** Tests: the page's record of the log's clauses goes, as on a reload. */
export const forgetClauses = (w: World): void => void CLAUSES.delete(w);
/** Tests: whether the page holds a record for an entry. */
export const clauseRecorded = (w: World, c: Company, e: DispatchLogEntry | NoBidEntry): boolean => clauseOf(w, c, e) !== undefined;

/**
 * Page batch P13, item 10: the empty miles the dispatcher looked within at a no-bid round, the eased reach where it had
 * eased: the engine's own limit (dispatcherLimits.ts reachLimit, the owner's figure times the multiple the truck's time with
 * no load gives) read at the round's minute. It holds while the truck is idle in the same spell as the round (its idle clock,
 * sitSince, started at or before it), or with the reach off (no easing); else, a round from an earlier spell, null (the
 * line gives no figure). The owner's figure is the orders' now.
 */
export function noBidReachMi(w: World, c: Company, e: NoBidEntry): number | null {
  const t = w.trucks[e.truckId - 1];
  if (!t || t.id !== e.truckId) return null;
  if (w.cfg.dispatcher.limits.reach.enabled && !(t.status === "idle" && sitSince(t) <= e.t)) return null;
  const at = Object.create(w, { t: { value: e.t } }) as World;
  const lim = reachLimit(at, c, t);
  return lim ? Math.round(lim.currentMi) : null;
}

/**
 * Page batch P6, B2: a round with no bid for an idle truck, from the engine's own entry (dispatcherLimits.ts NoBidEntry):
 * its round's time, the truck, and its cause in words. Loads held for local carriers say when they open to everyone, read
 * for the newest round only (the entry keeps counts, not loads): the earliest round any load in the truck's reach now that
 * was held at that round opens (Load.localUntilRound + 1); an older round's line leaves the time out.
 */
export function noBidLine(w: World, c: Company, e: NoBidEntry): string {
  const t = w.trucks[e.truckId - 1];
  const no = t ? truckNumber(w, t) : e.truckId;
  const words = ((): string => {
    switch (e.cause) {
      case "nothing":
        // Page batch P13, item 10 gave the reach the round used (noBidReachMi), read from the truck and the orders as they are
        // now. Page batch P17, item 8(b) and round 2: the reach as the page recorded it at the round's first hour
        // (noteClauses); with no record, the plain words.
        return PENDING.didNoBidNothing(reachOf(w, c, e));
      case "skipped":
        return PENDING.didNoBidSkipped;
      case "floor":
        return PENDING.didNoBidFloorAt(e.fromPlace !== undefined && e.toPlace !== undefined ? `${placeWithState(w, e.fromPlace)} → ${placeWithState(w, e.toPlace)}` : PENDING.didALoad, ceilingShown(e.mostRate), e.floorRate.toFixed(2));
      case "order":
        return PENDING.didNoBidOrder;
      case "overCeiling":
        return PENDING.didNoBidOverCeiling;
      case "ownFloor":
        return PENDING.didNoBidOwnFloor;
      case "region":
        return PENDING.didNoBidRegion;
      case "cantMake":
        return PENDING.didNoBidCantMake;
      case "home":
        return e.none ? PENDING.didNoBidHomeNone : PENDING.didNoBidHomeward;
      case "closes":
        return PENDING.didNoBidCloses;
      case "notDispatchers": {
        // Since engine amendment 8 `which` never holds a load tendered to another carrier or held for a brokerage's answer;
        // the type still names them, so they are left out here for the types' sake.
        const which = e.which.flatMap((x) => (x.why === "tendered" || x.why === "held" ? [] : [{ why: x.why, n: x.n }]));
        if (which.length === 0) return PENDING.didNoBidNothing(reachOf(w, c, e));
        // Page batch P17, item 8(b): P7's "open to everyone from Sat 18:00" was read from the truck's answer as it stood at the
        // first reading in the round, which the entry does not hold (it keeps counts, not loads). Round 2: as the page recorded
        // it at the round's first hour (noteClauses); with no record, left out.
        const rec = which.some((x) => x.why === "local") ? clauseOf(w, c, e) : undefined;
        const opens = rec && rec.kind === "noBid" && rec.opensT !== null ? whenAt(w, rec.opensT) : null;
        return PENDING.didNoBidNotYours(which.map((x) => PENDING.didNoBidWhich(x.why, x.n)), opens);
      }
    }
  })();
  // Page batch P18, item 9: once the empty-run order's rounds have passed, that they had and that it planned no run
  // (noteRunWaited).
  const run = RUN_WAITED.get(w)?.get(`${e.truckId}:${e.round}`);
  return PENDING.didNoBid(whenAt(w, e.t), no, run ? `${words}. ${PENDING.didRunWaited(run.k, run.passed)}` : words);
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
 * notice withdrawn. Null for a notice without the frozen figures (the rule off) or a truck that is not idle (the round
 * reads only idle trucks). Between now and the round the board, the cash and the truck's reach can move, so it is a reading.
 */
export function noticeFate(w: World, c: Company, t: Truck): { cause: "paysHere" | "region" | "loads" | "cash" | null; then: "another" | "none" | null } | null {
  const n = repositionNotice(w, t);
  if (!n || n.dueT === undefined || n.costFd === undefined || t.status !== "idle" || !emptyRunShown(w)) return null;
  const m = movesFor(w, c, t);
  if (m.here()) return { cause: "paysHere", then: null };
  const cause = m.fails(n.hub);
  if (cause === null) return { cause: null, then: null };
  return { cause, then: w.cfg.dispatcher.limits.repositionNoticeRounds > 0 && otherMarket(w, c, t, m) !== null ? "another" : "none" };
}

/** Page batch P16, item 2: whether an idle truck's standing notice runs at its round as things stand (noticeFate). */
export const noticeGoes = (w: World, c: Company, t: Truck): boolean => noticeFate(w, c, t)?.cause === null;

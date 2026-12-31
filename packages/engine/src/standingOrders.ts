import type { Equipment } from "@lanes/config";
import { dockHoursAt, dockRule, nextOpen } from "./docks.js";
import { EQUIPMENT } from "./demand.js";
import { mayTakeWhy, type MayTakeWhy, type RoundView } from "./contracts.js";
import { roundT } from "./standing.js";
import { dayOf, MINUTES_PER_HOUR } from "./clock.js";
import { creditScore, loadCreditPremium } from "./credit.js";
import { breakEvenCosts, breakEvenOverCredit, breakEvenPerMile, fuelPrice, grossKept, ownerDrawFd, profitOverCredit, tripCost, weeklyMinimumRentFd } from "./economics.js";
import { clearsNear, expectedReloadDeadheadMi, expectedWaitDays, reloadGrade, type ReloadGrade } from "./freight.js";
import { companyAccount } from "./ledger.js";
import { emptyRunCost, leaseHoldFd, loadLegCash } from "./trips.js";
import { vettingBlock } from "./fraud.js";
import { centUp, clearsAt, ownFloor, ownLoadBlock } from "./brokerage.js";
import { tapRule } from "./ruleTap.js";
import { homeEdge } from "./home.js";
import { dispatchProfile, standingAtHome, type DispatchProfile } from "./labor.js";
import type { BackhaulMark, Bid, Company, Load, StandingOrder, Truck } from "./types.js";
import type { Network } from "@lanes/data";
import { bookNowFirstOn, cashLimitsOn, cheapOutBelow, readyWaitFloorOn, figures, humanOwner, laneOf, leadNoFartherOn, limitsOn, logDispatch, logNoBid, noLoadClockOn, noLoadFor, orderEmptyMi, reachMi, reachMult, readyAheadDaysOf, recordOn, rentCreditOn, type Judged, type JudgedPrice, type NamedLoad, type NoBidCause } from "./dispatcherLimits.js";
import { expectedRepairPerMile, type TruckSpec } from "./wear.js";
import { canMake, dispatchPlan, freeOf, onTimeBy, planLoads, planMakes, windowsOn, type Plan } from "./windows.js";
import { crewed, crewOf, emptyMiles, hubMiles, hubToll, type World, placeLegMiles, placeMiles, placeOfHub, placeToll, roadMilesOn } from "./world.js";
import { placeEndsInRegion, regionMeasure } from "./region.js";

/** A solo truck makes a hot load's window only on falsified logs; a team makes it legally. */
export const canMakeHot = (c: Company, t: Truck) => t.coDriverId !== 0 || c.policy.hos !== "legal";

/** Would this load's tracking show the company's illegal hours? Dispatchers steer those trucks clear of it. */
export const trackingWouldShow = (c: Company, load: Load) => load.vet === 2 && (c.policy.hos === "always" || (c.policy.hos === "hot" && load.hot > 0));

/** Which vetting tiers (Load.vet 0, 1, 2) a company's authority may take (fraud.ts vettingBlock), read once for a pass over many loads. */
export function vetAllowed(w: World, c: Company): boolean[] {
  return [true, vettingBlock(w, c, { vet: 1 } as Load) === null, vettingBlock(w, c, { vet: 2 } as Load) === null];
}

/**
 * The one test of whether a company's dispatcher may take a load for a truck, before its miles, home rules, plan and price:
 * the load is one it may take (contracts.ts mayTake), not its own brokerage's or re-posted by it, its vetting tier one the
 * authority passes (`allowed`, vetAllowed), its broker's credit at or over the company's floor, a hot load only for a
 * truck that makes its window (canMakeHot), and not one whose tracking would show the company's hours. The sealed bids
 * and book-now (board.ts autoBook) read it, and so do the page's selectors through truckSits.ts takeable.
 */
export function dispatcherMayTake(w: World, c: Company, truck: Truck, load: Load, allowed: readonly boolean[], view?: RoundView): boolean {
  return dispatcherMayTakeWhy(w, c, truck, load, allowed, view) === null;
}

/**
 * Why a load is not the dispatcher's to take (dispatcherMayTake's first refusal): mayTake's (contracts.ts MayTakeWhy:
 * tendered to another carrier, released by this one, held for a player's brokerage, held for local carriers), its own
 * brokerage's load or one it re-posted ("ownBrokerage"), a vetting tier its authority does not pass ("vetting"), its
 * broker's credit under the company's floor ("credit"), a hot load the truck can't make ("hot"), or a load whose tracking
 * would show the company's hours ("tracking").
 */
export type NotDispatchers = MayTakeWhy | "ownBrokerage" | "vetting" | "credit" | "hot" | "tracking";

/** dispatcherMayTake's first refusal, or null when the dispatcher may take the load; `view`, the round it is read for (contracts.ts mayTakeWhy). */
export function dispatcherMayTakeWhy(w: World, c: Company, truck: Truck, load: Load, allowed: readonly boolean[], view?: RoundView): NotDispatchers | null {
  const m = mayTakeWhy(w, c, load, view);
  if (m !== null) return m;
  if (load.brokerId === c.id || load.doubleBroker?.companyId === c.id) return "ownBrokerage";
  if (!allowed[load.vet]) return "vetting";
  if (load.brokerId !== null && creditScore(w, w.companies[load.brokerId - 1]!) < c.minBrokerCredit) return "credit"; // no paper below the floor
  if (load.hot > 0 && !canMakeHot(c, truck)) return "hot";
  if (trackingWouldShow(c, load)) return "tracking";
  return null;
}

/**
 * The round that runs next, as a dispatcher's test reads it with the world as it stands (contracts.ts RoundView): its
 * number, w.round + 1, and the first round minute after now (standing.ts roundT), by which the tenders that lapse as it
 * opens are read as lapsed. On a round's own tick before that round runs, that minute is the round after it; the tenders
 * that lapse as this round opens (their tenderUntil reached) read as lapsed by it all the same.
 */
export function nextRoundView(w: World): RoundView {
  return { round: w.round + 1, lapseT: roundT(w, w.round + 1) };
}

/** A driver on home time (labor.ts): the dispatcher leaves the truck alone until it's over. */
export function resting(w: World, t: Truck): boolean {
  const day = dayOf(w.t, w.cfg);
  return crewOf(w, t).some((d) => d.homeUntilDay !== null && d.homeUntilDay > day); // L5: any seated driver (crewOf)
}

/**
 * The director's rules H and C (director-playtest-rulings-2026-11-10.md), each behind its switch: why a truck's hired
 * driver won't take this load by hand (book, bid or tender), or null. H (labor.homeTimeHolds): a hired driver on home time
 * isn't called out, so a pickup before the days off end is refused; one booked ahead past them is fine. C
 * (labor.pastDueRefuses): past the home rule's days out, loads toward home only, until sent home. An owner-operator's own
 * days off are theirs to cut (the page warns first), so neither applies to the owner.
 */
export function homeBlock(w: World, c: Company, truck: Truck, load: Load): string | null {
  const k = w.cfg.labor;
  if (!truck.driverId || !(k.homeTimeHolds || k.pastDueRefuses)) return null;
  const day = dayOf(w.t, w.cfg);
  // L5 (labor.coDriversCount): every hired driver seated, the co-driver too; off, the lead (crewOf).
  for (const d of crewOf(w, truck)) {
    if (d.owner) continue;
    if (k.homeTimeHolds && d.homeUntilDay !== null && d.homeUntilDay > day) {
      const back = d.homeUntilDay * w.cfg.time.gameMinutesPerDay;
      if (Math.max(w.t, load.readyT ?? w.t) < back) return `${d.name} is home until their days off end, and this pickup is before then`;
    }
    if (k.pastDueRefuses) {
      const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
      // The red team's bundle pass, finding 5: a truck on a job is measured from where it will be free, as the dispatcher
      // measures it (dispatchPlan's `at`), not from its leg's origin.
      const at = truck.status !== "idle" && windowsOn(w) ? { ...truck, hub: w.net.places[freeOf(w, truck).place]!.market } : truck;
      if (hm && d.awayDays >= hm.afterDays && !homeward(w, c, at, load)) return `${d.name} is overdue to go home: only loads toward home until you send them home`;
    }
  }
  return null;
}

/**
 * assets.handOverAtTruck (the director's sprint §6): the order whose ready truck waits at another hub for this leased
 * truck to be turned in there, or null. Reads w.orders only (no edge to dealer.ts).
 */
export function handOverWaiting(w: World, c: Company, t: Truck): { hub: number; orderId: number } | null {
  if (t.lease !== "npc") return null;
  const day = dayOf(w.t, w.cfg);
  const o = w.orders.find((x) => x.companyId === c.id && x.replaceNpcLease && x.kind !== "trailer" && x.hub !== undefined && x.dueDay <= day);
  return o && o.hub !== t.hub ? { hub: o.hub!, orderId: o.id } : null;
}

/** The truck's driver is due home: a send-home order, or the home-time rule's days out are up. */
export function needsHome(w: World, c: Company, t: Truck): boolean {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  // L5: any seated driver (crewOf) sent home, or past the home rule's days out.
  return crewOf(w, t).some((d) => d.wantsHome || (hm !== undefined && d.awayDays >= hm.afterDays));
}

/** The dispatcher's home rules for a truck (homePlan): only loads toward home (homeward), or none at all. */
export interface HomePlan {
  homewardOnly: boolean;
  none: boolean;
  /**
   * labor.homeRun.leadNoFarther (the director's ruling 3 of 2026-12-11, rule 2; a company the limits bind): set in the
   * lead days of labor.dueHomePlan (before the home rule's days out, not yet due), where a load toward home is one that
   * ends inside the home radius or no farther from home than where the truck will be free (homeTakes). Absent otherwise.
   */
  noFarther?: true;
}

/**
 * The dispatcher's home rules for a planned truck (the switch off: needsHome, as before). labor.dueHomePlan (the
 * director's sprint §5): from leadDays before the home rule's days out, read at the plan's start, only loads toward home;
 * at or past due where the plan stands inside the home radius, nothing at all (the days off start there).
 */
export function homePlan(w: World, c: Company, t: Truck, plan: { at: Truck; startT: number }): HomePlan {
  const goHome = needsHome(w, c, t);
  const k = w.cfg.labor.dueHomePlan;
  if (!k?.enabled || !t.driverId) return { homewardOnly: goHome, none: false };
  const d = w.staff[t.driverId - 1]!;
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  const days = d.awayDays + Math.max(0, Math.floor((plan.startT - w.t) / w.cfg.time.gameMinutesPerDay));
  const due = d.wantsHome || (hm !== undefined && days >= hm.afterDays);
  const atHome = hubMiles(w, plan.at.hub, c.homeHub) <= w.cfg.map.nearbyRadiusMi;
  const lead = hm !== undefined && days >= hm.afterDays - k.leadDays;
  const out: HomePlan = { homewardOnly: goHome || due || lead, none: due && atHome };
  // labor.homeRun.leadNoFarther (ruling 3 rule 2): in the lead days only; from the due day, loads toward home as before.
  if (lead && !goHome && !due && leadNoFartherOn(w, c)) out.noFarther = true;
  return out;
}

/**
 * Whether the truck's home rules (`home`, homePlan) let the dispatcher take this load, judged for the truck free at
 * `fromHub`: any load when they don't limit it; under homewardOnly a load toward home (homewardFrom); in the lead days
 * with labor.homeRun.leadNoFarther (HomePlan.noFarther), a load that ends inside the home radius or no farther from home
 * than `fromHub`.
 */
export function homeTakes(w: World, c: Company, home: HomePlan, fromHub: number, load: Load): boolean {
  if (!home.homewardOnly) return true;
  if (home.noFarther !== true) return homewardFrom(w, c, fromHub, load);
  const toHome = hubMiles(w, load.dest, c.homeHub);
  return toHome <= w.cfg.map.nearbyRadiusMi || toHome <= hubMiles(w, fromHub, c.homeHub);
}

/** A load that brings a truck due home closer: delivers within the home radius, or well on the way. */
export function homeward(w: World, c: Company, t: Truck, load: Load): boolean {
  return homewardFrom(w, c, t.hub, load);
}

/** homeward, judged for a truck standing at `fromHub`: the load delivers within the home radius, or well nearer home than that hub. */
export function homewardFrom(w: World, c: Company, fromHub: number, load: Load): boolean {
  const toHome = hubMiles(w, load.dest, c.homeHub);
  return toHome <= w.cfg.map.nearbyRadiusMi || toHome <= hubMiles(w, fromHub, c.homeHub) - w.cfg.fatigue.homeward.closerByMi;
}

/**
 * What eases a truck's floor now (bookNow.desperation), part by part, for the page to say it from the engine's own figures.
 * `idle`: the idle part, 0 to 1, from `hours` without a load over bookNow.desperation.idleHours, read on `clock`: "noLoad"
 * (dispatcherLimits.ts noLoadFor: carried across empty moves, stopped by a booking; 0 for a truck with a load or one booked
 * ahead) for a company the no-load clock runs for (noLoadClockOn), else "idle" (Truck.idleSinceT, which restarts when the
 * truck arrives from an empty move). `away`: the driver's days away (`days`), past awayAfterDays over awayDays, 0 to 1.
 * `atHome`: the truck's hub within map.nearbyRadiusMi of the home hub, where the larger part counts atHomeMult of itself.
 * `value`: max(idle, away) × (atHome ? atHomeMult : 1), what desperation answers.
 */
export interface DesperationParts {
  idle: { part: number; hours: number; clock: "noLoad" | "idle" };
  away: { part: number; days: number };
  atHome: boolean;
  value: number;
}

/** The hours the idle part reads, and on which clock (DesperationParts.idle). */
function idleHoursOf(w: World, c: Company, t: Truck): { hours: number; clock: "noLoad" | "idle" } {
  if (noLoadClockOn(w, c)) return { hours: noLoadFor(w, t)?.hours ?? 0, clock: "noLoad" };
  return { hours: Math.max(0, w.t - t.idleSinceT) / MINUTES_PER_HOUR, clock: "idle" };
}

/** desperation's parts for the truck at `hub`; with `idle` false the idle part is 0 (its hours as read). */
function partsAt(w: World, c: Company, t: Truck, hub: number, idle: boolean): DesperationParts {
  const k = w.cfg.bookNow.desperation;
  const clock = idleHoursOf(w, c, t);
  const idlePart = idle ? Math.min(1, clock.hours / k.idleHours) : 0;
  const d = t.driverId ? w.staff[t.driverId - 1]! : null;
  const days = d ? d.awayDays : 0;
  const away = d ? Math.min(1, Math.max(0, d.awayDays - k.awayAfterDays) / k.awayDays) : 0;
  const atHome = hubMiles(w, c.homeHub, hub) <= w.cfg.map.nearbyRadiusMi;
  return { idle: { part: idlePart, hours: clock.hours, clock: clock.clock }, away: { part: away, days }, atHome, value: Math.max(idlePart, away) * (atHome ? k.atHomeMult : 1) };
}

/** For the page: what eases the truck's floor now, part by part (DesperationParts); its `value` is desperation's. */
export function desperationParts(w: World, c: Company, t: Truck): DesperationParts {
  return partsAt(w, c, t, t.hub, true);
}

/**
 * How badly this truck needs to move, 0 (content) to 1 (take anything that covers costs): time without a load (on the
 * no-load clock for a company it runs for, else the truck's idle time), and a driver's days from home. Sitting at home is
 * half as pressing. Read by the floor (floorRate), the dispatcher's bids (priceLoad) and Book now's margin, and the
 * contracts order's tenders; DesperationParts says each part.
 */
export function desperation(w: World, c: Company, t: Truck): number {
  return partsAt(w, c, t, t.hub, true).value;
}

/**
 * desperation as it would stand for the truck at `hub`, the driver's days away as now and the at-home multiple judged at
 * `hub`; with `idle` false the idle part is 0. The run test (truckSits.ts payingMoves.count) reads it with `idle` false:
 * a run counts a load only at the owner's own pick, since a run is worth its cost only for a load that pays the owner's
 * margin; the floor the truck then bids at on arrival is the eased one (desperation, on the no-load clock).
 */
export function desperationAt(w: World, c: Company, t: Truck, hub: number, idle: boolean): number {
  return partsAt(w, c, t, hub, idle).value;
}

/** Open loads indexed by origin hub and equipment, rebuilt each round. */
export type BoardIndex = Map<string, Load[]>;

export const boardKey = (hub: number, eq: string) => `${hub}|${eq}`;
/** Delivery windows: the key a load ready on a later day is filed under (the booking-ahead batches read these). */
export const readyKey = (hub: number, eq: string, day: number) => `${hub}|${eq}|${day}`;

/**
 * The open board by origin and trailer. With delivery windows on (windows.ts), a load ready on a later day is filed under
 * its ready day (readyKey), so a round's work is the freight ready today, as it was before windows.
 */
export function indexOpenLoads(w: World, day: number = dayOf(w.t, w.cfg)): BoardIndex {
  const idx: BoardIndex = new Map();
  // `day`: the day whose freight is the round's work (today; dispatcherWouldBid reads the next round's day).
  const today = windowsOn(w) ? day : null;
  for (const load of w.loads.values()) {
    if (load.status !== "open") continue;
    const ready = today !== null && load.readyT !== undefined ? dayOf(load.readyT, w.cfg) : null;
    const key = ready !== null && ready > today! ? readyKey(load.origin, load.equipment, ready) : boardKey(load.origin, load.equipment);
    let list = idx.get(key);
    if (!list) idx.set(key, (list = []));
    list.push(load);
  }
  return idx;
}

/**
 * Bid score (§Load board — bid scoring), poster defaults. A counter above the ceiling
 * ranks below every offer within it (the poster pays over its max only when it has to),
 * and among those the cheapest first.
 */
export function scoreBid(w: World, ceiling: number, rate: number, reputation: number, deadheadMi: number, homeEdge = 0): number {
  const s = w.cfg.board.scoreWeights;
  if (!(ceiling > 0)) return -Infinity;
  return (
    (rate > ceiling ? -10 : 0) +
    s.price * ((ceiling - rate) / ceiling) +
    s.reputation * reputation +
    s.deadhead * (1 - deadheadMi / w.cfg.board.deadheadScaleMi) +
    homeEdge
  );
}

/** The most a poster will pay in the round: its ceiling, or in a pinch overCeilingMax × that. */
export const hardCap = (w: World, load: Load) => load.ceiling * w.cfg.board.overCeilingMax;

/** The most a bid may be on a load: the ceiling with board.refuseOverCeiling on (and never over the hard cap), else the poster's hard cap. */
const mostBid = (w: World, load: Load): number => (w.cfg.board.refuseOverCeiling ? Math.min(load.ceiling, hardCap(w, load)) : hardCap(w, load));

/**
 * brokerage.bidAtLaneFloor: the rate a dispatcher bids on a load whose floor (brokerage.ts ownLoadBlock: another person's
 * brokerage's load, or the carrier's own brokerage's) refuses its ask `rate`: the lane's floor rounded up to the cent
 * (centUp ownFloor), where the most a bid may be (mostBid; on its own brokerage's load no more than it clears at there,
 * brokerage.ts clearsAt) is at or over it and the floor takes it. Null with the switch
 * off, for a company that is neither a person's nor a test world's stand-in (Company.standIn), where the ask is not refused,
 * or where the floor is over the most a bid may be or refuses the load at any rate (a load the carrier passed to its
 * brokerage). Reads only.
 */
export function laneFloorBid(w: World, c: Company, load: Load, rate: number): number | null {
  if (w.cfg.brokerage.bidAtLaneFloor !== true || !(c.human || c.standIn === true)) return null;
  if (ownLoadBlock(w, c, load, rate) === null) return null;
  const floor = centUp(ownFloor(w, load));
  if (!(floor > rate) || floor > clearsAt(w, load, c.id, mostBid(w, load)) + 1e-9 || ownLoadBlock(w, c, load, floor) !== null) return null;
  return floor;
}

/**
 * The first bid by hand (freeEntry.firstBidByHand; sprint 1): a one-truck company's standing orders wait until its
 * owner has placed a bid or booked a load by hand, and its truck waits at home. A fleet of two or more runs its
 * dispatcher from the start; a company that bid once stays unlocked, through a restart too.
 */
export function ordersWaitForHand(w: World, c: Company): boolean {
  if (!w.cfg.freeEntry.firstBidByHand || c.role !== "carrier" || c.firstHandBidDay !== null) return false;
  return (w.trucksByCompany.get(c.id)?.length ?? 0) <= 1;
}

/**
 * The load card's break-even for this truck (the director's ruling 5, 2026-11-02): the dispatcher's arithmetic without
 * its noise (estimateBreakEven), at a dispatch profile's foresight and reload weight: the lessor's share and the
 * settlement fee, fuel, tolls to the pickup and on the route, the climb, and the expected empty run out of the destination.
 * `dhMi` is the empty run to the pickup. The page's every screen reads this one figure (apps/web breakeven.ts), and with
 * dispatcher.limits on a human company's dispatcher prices on it, so the card and the dispatcher never disagree.
 */
export function trueBreakEven(w: World, truck: TruckSpec, load: Load, dhMi: number, tollsToPickupFd: number, foresightDays: number, reloadWeight: number, fuel: number = fuelPrice(w)): number {
  const reloadMi = expectedReloadDeadheadMi(w, load.dest, load.equipment, foresightDays);
  const tr = w.cfg.roads.terrain;
  const lane = w.net.lanes[load.laneId];
  const climbFd = tr.enabled && lane ? tr.fuelGalPerClimbM * lane.climbM * fuel : 0;
  const dh = dhMi + reloadWeight * reloadMi;
  const tolls = tollsToPickupFd + load.routeTollFd + climbFd;
  // A truck that sits (dispatcher.limits.rentCredit): a human company's own truck may count the week's minimum rent as
  // owed anyway. A spec that is no company's truck, an AI company's, or the switch off: the figure as before.
  const c = w.cfg.dispatcher.limits.rentCredit.enabled ? humanOwner(w, truck as Partial<Truck>) : null;
  const credit = c !== null ? rentCreditFd(w, truck, load) : null;
  if (credit === null) return breakEvenPerMile(w.cfg, truck, fuel, load.miles, dh, tolls);
  return breakEvenOverCredit(w.cfg, truck, breakEvenCosts(w.cfg, truck, fuel, load.miles, dh, tolls), load.miles, credit);
}

/**
 * What leaves the company for a load (dispatcher.limits.cashFloor), FD, over the empty run to the pickup (`dhMi`) and the
 * loaded miles: the fuel and the climb's (as trueBreakEven reads the climb), the fuel tax on those gallons
 * (costs.fuelTax, charged at the month's close), upkeep and expected repairs by the mile, the tolls to the pickup and on
 * the route, and the drivers' pay that leaves (trips.ts payTripCosts: none of the owner's own, economics.ts ownerDrawFd).
 * Not the weekly insurance bill (insurance.ts: owed whatever the truck hauls) nor the empty run out of the destination.
 * The lessor's share and the settlement fee come off the pay (cashBreakEven). With dispatcher.limits.legCash on: the load
 * as the ledger settles it (trips.ts loadLegCash, from where the truck stands: its own `place`), and `tollsToPickupFd` is
 * not read, since the ledger posts the tolls of the loaded leg only.
 */
export function cashCostsFd(w: World, truck: TruckSpec, load: Load, dhMi: number, tollsToPickupFd: number, fuel: number = fuelPrice(w)): number {
  if (w.cfg.dispatcher.limits.legCash?.enabled === true) return loadLegCash(w, truck, load, dhMi, fuel).totalFd;
  const cfg = w.cfg;
  const driven = load.miles + dhMi;
  const c = tripCost(cfg, truck, fuel, driven, load.miles);
  const tr = cfg.roads.terrain;
  const lane = w.net.lanes[load.laneId];
  const climbGal = tr.enabled && lane ? tr.fuelGalPerClimbM * lane.climbM : 0;
  const tax = cfg.costs.fuelTax.enabled ? (c.gallons + climbGal) * cfg.costs.fuelTax.perGal : 0;
  const draw = Math.min(c.wages, ownerDrawFd(w, { driverId: (truck as Partial<Truck>).driverId ?? 0, coDriverId: (truck as Partial<Truck>).coDriverId ?? 0, wagePerMile: truck.wagePerMile, trailer: truck.trailer }, driven));
  return c.fuel + climbGal * fuel + tax + (c.wages - draw) + c.maintenance + expectedRepairPerMile(cfg, truck) * driven + tollsToPickupFd + load.routeTollFd;
}

/**
 * dispatcher.limits.cashFloor: the load's cash cost per loaded mile, the rate at which the load adds nothing to the
 * company's cash: cashCostsFd over the share of the pay the company keeps (less the lessor's share and the settlement fee),
 * with the rent credit counted as trueBreakEven counts it (a human company's leased truck under
 * dispatcher.limits.rentCredit: the lessor's share costs only what is over the week's minimum left).
 */
export function cashBreakEven(w: World, truck: TruckSpec, load: Load, dhMi: number, tollsToPickupFd: number, fuel: number = fuelPrice(w)): number {
  const costs = cashCostsFd(w, truck, load, dhMi, tollsToPickupFd, fuel);
  const c = w.cfg.dispatcher.limits.rentCredit.enabled ? humanOwner(w, truck as Partial<Truck>) : null;
  const credit = c !== null ? rentCreditFd(w, truck, load) : null;
  if (credit === null) return costs / (load.miles * grossKept(w.cfg, truck));
  return breakEvenOverCredit(w.cfg, truck, costs, load.miles, credit);
}

/**
 * For the page's words: what a load adds to the company's cash at `rate` per mile (`addsFd`: the pay the company keeps,
 * less the lessor's share over the rent credit, less cashCostsFd), its cash cost per mile (`breakEven`, cashBreakEven) and
 * the costs themselves (`costsFd`). The empty miles and tolls to the pickup are read from where the truck stands as its
 * company reads them (world.ts emptyMiles, placeToll) unless given. Reads only; it holds whatever floor the truck is on.
 */
export function loadCash(w: World, truck: Truck, load: Load, rate: number, dhMi?: number, tollsToPickupFd?: number): { addsFd: number; breakEven: number; costsFd: number } {
  const dh = dhMi ?? emptyMiles(w, w.companies[truck.companyId - 1], truck.place, load.originPlace);
  const tolls = tollsToPickupFd ?? placeToll(w, truck.place, load.originPlace);
  const fuel = fuelPrice(w);
  const breakEven = cashBreakEven(w, truck, load, dh, tolls, fuel);
  return { addsFd: pricedAt(w, truck, rate, breakEven, load.miles, load).profitFd, breakEven, costsFd: cashCostsFd(w, truck, load, dh, tolls, fuel) };
}

/**
 * Which break-even a truck's dispatcher prices on now (dispatcher.limits.cashFloor), and why. `basis`: "cash" (the
 * load's cash cost, cashBreakEven) or "breakEven" (the card's, trueBreakEven). `why`: "off" (the switch off, or a company
 * the limits don't bind: an AI company's truck), "noDriver", "hired" (a hired driver drives it), "payLeaves" (its owner
 * drives it but the pay leaves the company, labor.owner.drawStays off), "waiting" (its owner drives it and it has had no
 * load for under `afterHours`; a truck with a load in hand or one booked ahead reads 0 hours) and "sat" (on the cash
 * basis). `hours`: its hours with no load on the clock desperation reads (the no-load clock for these companies);
 * `afterHours`: bookNow.desperation.idleHours. A booking stops the clock, so the truck is back on "breakEven" once it
 * takes a load. Reads only.
 */
export interface FloorBasis {
  basis: "breakEven" | "cash";
  why: "off" | "noDriver" | "hired" | "payLeaves" | "waiting" | "sat";
  hours: number;
  afterHours: number;
}

export function dispatcherFloorBasis(w: World, c: Company, t: Truck): FloorBasis {
  const afterHours = w.cfg.bookNow.desperation.idleHours;
  const on = w.cfg.dispatcher.limits.cashFloor?.enabled === true && cashLimitsOn(w, c) && t.companyId === c.id;
  if (!on) return { basis: "breakEven", why: "off", hours: 0, afterHours };
  const hours = idleHoursOf(w, c, t).hours;
  const d = t.driverId ? w.staff[t.driverId - 1] : undefined;
  const why: FloorBasis["why"] = !d ? "noDriver" : !d.owner ? "hired" : !w.cfg.labor.owner.drawStays ? "payLeaves" : hours >= afterHours ? "sat" : "waiting";
  return { basis: why === "sat" ? "cash" : "breakEven", why, hours, afterHours };
}

/** dispatcher.limits.cashFloor for the truck now: its dispatcher prices on the load's cash cost (dispatcherFloorBasis). */
export function cashFloorOn(w: World, c: Company, t: Truck): boolean {
  if (w.cfg.dispatcher.limits.cashFloor?.enabled !== true) return false;
  return dispatcherFloorBasis(w, c, t).basis === "cash";
}

/**
 * The least the dispatcher takes on a load on the basis it is on: floorRate on the card's break-even `be`; with
 * `cashBe` (the truck on the cash basis, cashBreakEven) the lower of that and the floor on the cash cost with no cheap way
 * out under it, so the rule never raises a floor and never goes under the load's cash cost unless the ordinary floor did.
 */
export function basisFloor(w: World, load: Load, be: number, cashBe: number | undefined, floor: Extract<StandingOrder, { kind: "floor" }> | undefined, desperate: number, below?: number): number {
  const fl = floorRate(w, load, be, floor, desperate, below);
  return cashBe === undefined ? fl : Math.min(fl, floorRate(w, load, cashBe, floor, desperate, 0));
}

/**
 * Whether the backhaul rule (dispatcher.backhaul) binds a company's dispatcher: with the switch on, every AI carrier (a
 * test world's stand-ins too), and a person's carrier whose floor order has its cheapOut flag. Where it binds, the cheap
 * way out (bookNow.desperation.belowBreakEven, dispatcher.limits.cheapOutShare) is not read.
 */
export function backhaulOn(w: World, c: Company): boolean {
  if (w.cfg.dispatcher.backhaul?.enabled !== true || c.role !== "carrier") return false;
  return !c.human || c.orders.some((o) => o.kind === "floor" && o.cheapOut === true);
}

/** dispatcher.backhaul: whether the truck itself (the fleet's, whatever plan copy `t` is) has no load in hand and none booked ahead. */
export function freeOfLoads(w: World, t: Truck): boolean {
  const real = w.trucks[t.id - 1];
  return real !== undefined && real.id === t.id && real.loadId === null && real.nextLoadId === undefined;
}

/** dispatcher.backhaul, a load under the truck's ordinary floor that saves it waiting (backhaulFloorOf). */
export interface BackhaulFloor {
  /** The least the rule takes on the load, a rate a mile: the highest of its bounds (`bound`); callers hold it to the ordinary floor. */
  floorRate: number;
  /** Which bound set it: "wait" (the days saved are worth the loss), "emptyRun", "cash", "share" or "brokered" (BackhaulMark.bound). */
  bound: Exclude<BackhaulMark["bound"], "ordinary">;
  /** The expected wait for a load where the truck stands and at the load's destination, days (freight.ts expectedWaitDays), and the difference (over 0). */
  waitHereDays: number;
  waitThereDays: number;
  savedDays: number;
  /** What the days saved are worth to the company, FD: savedDays × opportunityFdPerDay × waitWeight, atHomeMult of that at home. */
  worthFd: number;
  /** The empty run from where the truck stands to the load's destination: what it takes from cash (trips.ts emptyRunCost cashFd). */
  emptyRunFd: number;
  /** The load's cash cost per mile from where the truck stands (cashBreakEven), and the cash cost itself (cashCostsFd). */
  cashBe: number;
  cashCostsFd: number;
}

/** A bid with the backhaul rule's mark where it has one (Bid.backhaul); without, the bid as it was. */
const withMark = (bid: Bid, mark: BackhaulMark | undefined): Bid => (mark ? { ...bid, backhaul: mark } : bid);

/** A company's cash (its ledger account's balance). */
const companyCash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));

/** The rent credit cashBreakEven counts for a truck and a load (dispatcher.limits.rentCredit), or null. */
const cashCredit = (w: World, truck: TruckSpec, load: Load): number | null => (w.cfg.dispatcher.limits.rentCredit.enabled ? rentCreditFd(w, truck, load) : null);

/** The rate a mile at which a load's cash result is −`lossFd`, its cash cost `costsFd` (0 where the loss covers the cost). */
function rateForLoss(w: World, truck: TruckSpec, load: Load, costsFd: number, lossFd: number, credit: number | null): number {
  const left = costsFd - lossFd;
  if (!(left > 0)) return 0;
  return credit === null ? left / (load.miles * grossKept(w.cfg, truck)) : breakEvenOverCredit(w.cfg, truck, left, load.miles, credit);
}

/**
 * dispatcher.backhaul: the least the rule lets truck `at` (as its dispatcher plans it: windows.ts dispatchPlan's `at`) take
 * on a load under its ordinary floor, `dhMi` empty miles and `tollsToPickupFd` from the pickup; null where the rule does
 * not reach the load: the rule does not bind the company (backhaulOn), the truck has a load in hand or one booked ahead,
 * the load saves it no waiting (the expected wait for a load of its trailer at the destination, freight.ts
 * expectedWaitDays, not under the wait where it stands), or the truck's run of such loads rules the load out
 * (Truck.backhaulRun: its destination, or a pickup in a market of the run other than the one the truck stands in). The
 * least is the rate at which the load's cash result is minus what the days saved are worth (savedDays ×
 * bookNow.desperation.opportunityFdPerDay × waitWeight, atHomeMult of that at home), never under the rate at which it
 * leaves the company no worse off in cash than driving empty to the destination ("emptyRun"), the rate at which it takes at
 * most what is left of dispatcher.limits.emptyRun.cashShare of the company's cash once what the rule's loads in hand take
 * (backhaulHeldFd) and `usedFd` are taken off it ("cash": `usedFd`, what the company's earlier bids by the rule in the same
 * round, or the answers before it in the same reading, would take from its cash if won or booked, backhaulRiskFd), or
 * minCashShare × the load's cash cost per mile ("share"); and on a load a brokerage posted (`brokerId` set), never under
 * the load's cash break-even as the ledger settles it ("brokered": trips.ts loadLegCash, the rate at which the load's cash
 * result is 0). The owner's draw is left out of both sides
 * (cashCostsFd, emptyRunCost cashFd). Callers hold it to the ordinary floor. `runs` keeps each destination's empty run for
 * one reading. Reads only.
 */
export function backhaulFloorOf(w: World, c: Company, at: Truck, load: Load, dhMi: number, tollsToPickupFd: number, fuel: number = fuelPrice(w), runs?: Map<number, number>, usedFd = 0): BackhaulFloor | null {
  if (!backhaulOn(w, c) || !freeOfLoads(w, at)) return null;
  const waitHereDays = expectedWaitDays(w, at.hub, load.equipment, c);
  const waitThereDays = expectedWaitDays(w, load.dest, load.equipment, c);
  const savedDays = waitHereDays - waitThereDays;
  if (!(savedDays > 0) || !runAllows(w, at, load, waitThereDays)) return null;
  const k = w.cfg.bookNow.desperation;
  const atHome = hubMiles(w, c.homeHub, at.hub) <= w.cfg.map.nearbyRadiusMi;
  const worthFd = savedDays * k.opportunityFdPerDay * w.cfg.dispatcher.backhaul!.waitWeight * (atHome ? k.atHomeMult : 1);
  const costs = cashCostsFd(w, at, load, dhMi, tollsToPickupFd, fuel);
  const credit = cashCredit(w, at, load);
  let run = runs?.get(load.dest);
  if (run === undefined) {
    run = emptyRunCost(w, at, at.hub, load.dest).cashFd;
    runs?.set(load.dest, run);
  }
  const share = w.cfg.dispatcher.limits.emptyRun.cashShare;
  const cashBe = rateForLoss(w, at, load, costs, 0, credit);
  const bounds: [BackhaulFloor["bound"], number][] = [
    ["wait", rateForLoss(w, at, load, costs, worthFd, credit)],
    ["emptyRun", rateForLoss(w, at, load, costs, run, credit)],
    ["cash", share === null ? 0 : rateForLoss(w, at, load, costs, Math.max(0, share * Math.max(0, companyCash(w, c)) - backhaulHeldFd(w, c) - usedFd), credit)],
    ["share", w.cfg.dispatcher.backhaul!.minCashShare * cashBe],
  ];
  if (load.brokerId !== null) bounds.push(["brokered", rateForLoss(w, at, load, w.cfg.dispatcher.limits.legCash?.enabled === true ? costs : loadLegCash(w, at, load, dhMi, fuel).totalFd, 0, credit)]);
  let [bound, floorRate] = bounds[0]!;
  for (const [b, r] of bounds) if (r > floorRate) [bound, floorRate] = [b, r];
  return { floorRate, bound, waitHereDays, waitThereDays, savedDays, worthFd, emptyRunFd: run, cashBe, cashCostsFd: costs };
}

/**
 * dispatcher.backhaul: what a bid or booking the rule makes would take from the company's cash if it is won or booked: the
 * loss at its rate (its mark's cash result under 0), else 0. A truck wins at most one load a round, so its bids together
 * take at most the largest of theirs.
 */
export const backhaulRiskFd = (mark: BackhaulMark | undefined): number => (mark && mark.cashFd < 0 ? -mark.cashFd : 0);

/**
 * dispatcher.backhaul: what the loads the rule took for the company's trucks, in hand or booked ahead (each truck's
 * `loadId` and `nextLoadId`, the load still the truck's), take from its cash (Load.backhaulRiskFd), from the moment each
 * is taken until it is delivered or leaves the truck; 0 with the switch off, and for a world that keeps no fleets by
 * company (the wiki's worked example). The rule's cash bound counts it before any round's, look pass's or tender pass's
 * own (backhaulFloorOf). Reads only.
 */
export function backhaulHeldFd(w: World, c: Company): number {
  if (w.cfg.dispatcher.backhaul?.enabled !== true) return 0;
  const memo = heldMemo.get(w);
  const hit = memo?.get(c.id);
  if (hit !== undefined) return hit;
  let fd = 0;
  for (const t of w.trucksByCompany?.get(c.id) ?? []) {
    for (const id of [t.loadId, t.nextLoadId]) {
      if (id === null || id === undefined) continue;
      const l = w.loads.get(id);
      if (l?.backhaulRiskFd !== undefined && l.truckId === t.id && (l.status === "assigned" || l.status === "inTransit")) fd += l.backhaulRiskFd;
    }
  }
  memo?.set(c.id, fd);
  return fd;
}

/** backhaulHeldFd's figures for the pass in hand (heldPass), by company; kept beside the world, not in it. */
const heldMemo = new WeakMap<World, Map<number, number>>();

/**
 * Runs `fn`, a pass that takes no load and gives none up while it runs (a company's bids for a round, an answer, one
 * truck's look before its booking, the tender pass before its bookings, and loopBidsOrdinary's read of the loop for
 * whySits), with backhaulHeldFd read once a company for its length. A pass inside another shares the outer's figures.
 * Changes no answer: the sum moves only as a load is taken, delivered or released, which no such pass does.
 */
export function heldPass<T>(w: World, fn: () => T): T {
  if (heldMemo.has(w)) return fn();
  heldMemo.set(w, new Map());
  try {
    return fn();
  } finally {
    heldMemo.delete(w);
  }
}

/**
 * dispatcher.backhaul: whether the truck's run of loads taken by the rule (Truck.backhaulRun) lets a load be its next: the
 * destination not a market of the run, the pickup where the truck stands (as planned, `at`) or in a market not of the run,
 * and its wait (`waitThereDays`) under the shortest wait read along the run. dispatcher.backhaulRunLastHub: a pickup where
 * the truck stands counts only where that is the run's end (the last load's destination, the run's last market).
 */
function runAllows(w: World, at: Truck, load: Load, waitThereDays: number): boolean {
  const run = at.backhaulRun;
  if (!run) return true;
  const here = load.origin === at.hub && (w.cfg.dispatcher.backhaulRunLastHub !== true || at.hub === run.hubs[run.hubs.length - 1]);
  const allows = !run.hubs.includes(load.dest) && (here || !run.hubs.includes(load.origin)) && waitThereDays < run.waitDays;
  // The tap (measurement): a pickup where the truck stands that the guard took before backhaulRunLastHub.
  if (!allows && load.origin === at.hub && !here && !run.hubs.includes(load.dest) && waitThereDays < run.waitDays) tapRule(w, { rule: "runLastHub", t: w.t, companyId: at.companyId, truckId: at.id, loadId: load.id });
  return allows;
}

/**
 * dispatcher.backhaul, as a load is taken (board.ts assign): a load taken by the rule (`mark`) adds to the truck's run the
 * market the truck stood in when the load was read (BackhaulMark.hereHub) and the load's pickup and destination markets,
 * and the destination's wait as read then to the run's shortest, and is told to the world's tap (setBackhaulTap); any
 * other load ends the run. The load keeps what it takes from the company's cash at `rate` (Load.backhaulRiskFd), which
 * the rule's cash bound counts while the load is in hand (backhaulHeldFd). Nothing is written for a truck with no run and
 * a load with no mark.
 */
export function noteBackhaulTaken(w: World, truck: Truck, load: Load, rate: number, mark: BackhaulMark | undefined): void {
  const risk = backhaulRiskFd(mark);
  if (risk > 0) load.backhaulRiskFd = risk;
  else if (load.backhaulRiskFd !== undefined) delete load.backhaulRiskFd;
  if (!mark) {
    if (truck.backhaulRun !== undefined) delete truck.backhaulRun;
    return;
  }
  const run = truck.backhaulRun ?? { hubs: [], waitDays: mark.waitThereDays };
  if (!run.hubs.includes(mark.hereHub)) run.hubs.push(mark.hereHub);
  if (!run.hubs.includes(load.origin)) run.hubs.push(load.origin);
  if (!run.hubs.includes(load.dest)) run.hubs.push(load.dest);
  run.waitDays = Math.min(run.waitDays, mark.waitThereDays);
  truck.backhaulRun = run;
  backhaulTaps.get(w)?.({ t: w.t, companyId: truck.companyId, truckId: truck.id, loadId: load.id, origin: load.origin, dest: load.dest, miles: load.miles, rate, ...mark });
}

/** A load taken by the backhaul rule, as the world's tap is told it (setBackhaulTap). */
export type BackhaulTaken = { t: number; companyId: number; truckId: number; loadId: number; origin: number; dest: number; miles: number; rate: number } & BackhaulMark;

/** Kept beside the world, not in it: a listener for the loads the backhaul rule takes (measurement; nothing reads it). */
const backhaulTaps = new WeakMap<World, (row: BackhaulTaken) => void>();

/** Sets (or with null, clears) the world's listener for the loads the backhaul rule takes. */
export function setBackhaulTap(w: World, fn: ((row: BackhaulTaken) => void) | null): void {
  if (fn) backhaulTaps.set(w, fn);
  else backhaulTaps.delete(w);
}

/**
 * dispatcher.backhaul, the mark a load taken by the rule carries (Bid.backhaul): the card's break-even (`breakEven`), the
 * ordinary floor (`ordinary`), the least the rule took (`least`, the floor `bh` held to the ordinary floor) and the bound
 * that set it ("ordinary" where the ordinary floor did), the market the truck stands in, the waits and the days saved,
 * the empty run measured against, and the load's cash result at `rate`, from where the truck stands. Figures a mile,
 * without the wait for a later ready day. Where the truck's lease holds part of the pay toward the deposit, what it holds
 * at `rate` (`heldFd`, trips.ts leaseHoldFd).
 */
export function backhaulMarkOf(w: World, at: Truck, load: Load, rate: number, breakEven: number, ordinary: number, bh: BackhaulFloor): BackhaulMark {
  const capped = bh.floorRate > ordinary;
  const held = leaseHoldFd(w, at, rate * load.miles);
  return {
    breakEven,
    ordinary,
    least: capped ? ordinary : bh.floorRate,
    bound: capped ? "ordinary" : bh.bound,
    hereHub: at.hub,
    waitHereDays: bh.waitHereDays,
    waitThereDays: bh.waitThereDays,
    savedDays: bh.savedDays,
    emptyRunFd: bh.emptyRunFd,
    cashFd: pricedAt(w, at, rate, bh.cashBe, load.miles, load).profitFd,
    ...(held > 0 ? { heldFd: held } : {}),
  };
}

/**
 * dispatcher.backhaul: marks the hand bid in for `truck` on `load` (World.manualBids) as one the rule priced under the
 * truck's floor, with its mark (backhaulMarkOf), so the round passes the mark on as it does for a dispatcher's bid: the
 * truck's run starts and the tap is told when it wins. For a test world's stand-in's first bid by hand (agents
 * ruleBots.ts firstBidByHand), whose company the rule binds. Does nothing where the rule does not bind the company or no
 * such bid is in. Returns whether it marked it.
 */
export function markHandBidByRule(w: World, truck: Truck, load: Load, mark: BackhaulMark): boolean {
  const mb = w.manualBids.get(truck.id);
  const c = w.companies[truck.companyId - 1];
  if (!mb || mb.loadId !== load.id || !c || !backhaulOn(w, c)) return false;
  mb.backhaul = mark;
  return true;
}

/**
 * dispatcher.backhaul: how a truck ranks the loads the rule may take: the load's cash result at `rate` (on its cash cost
 * per mile `cashBe`) plus the days it saves × bookNow.desperation.opportunityFdPerDay, less the wait to its pickup
 * (`waitCost`, planWaitCost). Loads that clear the ordinary floor are ranked as without the rule, and come first.
 */
export function backhaulRank(w: World, at: Truck, load: Load, rate: number, cashBe: number, savedDays: number, waitCost: number): number {
  return pricedAt(w, at, rate, cashBe, load.miles, load).profitFd + savedDays * w.cfg.bookNow.desperation.opportunityFdPerDay - waitCost;
}

/**
 * dispatcher.backhaul: the bid on a load the rule may take. The dispatcher does not undercut: it bids the load's ceiling,
 * or its ordinary ask where that is lower (the bid order's ask, eased by desperation toward the ordinary floor `ordinary`
 * as priceLoad eases it), at least the load's Book now with `atLeastBookNow` (bookNowFirst), never under `least` and never
 * over the ceiling. The first bid order that covers the load prices it, as in priceLoad. Null where none can.
 */
function priceBackhaul(w: World, load: Load, dh: number, bidOrders: Extract<StandingOrder, { kind: "bid" }>[], breakEven: number, ordinary: number, least: number, desperate: number, reachMultiple: number, capMi: number, atLeastBookNow: boolean): { rate: number; order: Extract<StandingOrder, { kind: "bid" }>; raised: boolean } | null {
  for (const o of bidOrders) {
    if (!orderCovers(w, o, load, dh, reachMultiple, capMi)) continue;
    const eased = orderAsk(w, o, load, breakEven) * (1 - desperate * 0.5) + ordinary * desperate * 0.5;
    const raised = atLeastBookNow && eased < load.bookNow;
    const rate = Math.max(least, Math.min(raised ? load.bookNow : eased, load.ceiling));
    if (!(rate > 0) || rate > load.ceiling + 1e-9) continue;
    return { rate, order: o, raised };
  }
  return null;
}

/**
 * For the page (dispatcher.backhaul): a truck and a load as the rule reads them now, from where the truck stands as planned
 * (windows.ts dispatchPlan's `at`; the truck itself when it has no plan). Null for a truck of no company. Reads only;
 * draws nothing.
 */
export interface BackhaulReading {
  /** loadHaul's word for the load. */
  haul: "headhaul" | "backhaul" | "neither";
  /** The card's break-even per mile for the truck (trueBreakEven), and the load's cash cost per mile (cashBreakEven). */
  breakEven: number;
  cashBreakEven: number;
  /** The truck's ordinary floor (basisFloor, no cheap way out; the cash floor where the truck is on it), a rate a mile. */
  ordinary: number;
  /** The expected wait for a load of the trailer where the truck stands and at the destination, days, and the difference. */
  waitHereDays: number;
  waitThereDays: number;
  savedDays: number;
  /** Where the rule reaches the load (backhaulFloorOf): its least before the ordinary floor holds it, the bound that set it, and what the days saved are worth. */
  backhaul: { floorRate: number; bound: BackhaulFloor["bound"]; worthFd: number } | null;
  /** The least the dispatcher takes on the load now: the lower of `ordinary` and the rule's least, where the rule reaches it. */
  least: number;
  /** Which set `least`: "ordinary", or the rule's bound. */
  bound: BackhaulMark["bound"];
  /** The rate read (`rate`, else `least`) and the load's cash result at it (FD, negative for a loss; the owner's draw left in). */
  rate: number;
  cashFd: number;
  /** The empty run from where the truck stands to the load's destination: its miles and what it takes from cash (trips.ts emptyRunCost). */
  emptyRunMi: number;
  emptyRunFd: number;
}

export function backhaulReading(w: World, truck: Truck, load: Load, rate?: number): BackhaulReading | null {
  const c = truck.companyId !== 0 ? w.companies[truck.companyId - 1] : undefined;
  if (!c) return null;
  const at = dispatchPlan(w, truck)?.at ?? truck;
  const fuel = fuelPrice(w);
  const dh = emptyMiles(w, c, at.place, load.originPlace);
  const tolls = placeToll(w, at.place, load.originPlace);
  const fleet = w.trucksByCompany.get(c.id) ?? [];
  const team = dispatchProfile(w, c, fleet.filter((t) => t.status !== "parked" && t.status !== "listed").length);
  const card = trueBreakEven(w, at, load, dh, tolls, team.foresightDays, team.reloadWeight, fuel);
  const cashBe = cashBreakEven(w, at, load, dh, tolls, fuel);
  const floor = c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const onCash = cashLimitsOn(w, c) && cashFloorOn(w, c, truck) ? cashBe : undefined;
  const ordinary = basisFloor(w, load, card, onCash, floor, desperation(w, c, at), 0);
  const bh = backhaulFloorOf(w, c, at, load, dh, tolls, fuel);
  const ruled = bh !== null && bh.floorRate < ordinary;
  const least = ruled ? bh.floorRate : ordinary;
  const r = rate ?? least;
  const here = expectedWaitDays(w, at.hub, load.equipment, c);
  const there = expectedWaitDays(w, load.dest, load.equipment, c);
  const run = emptyRunCost(w, at, at.hub, load.dest);
  return {
    haul: loadHaul(w, load),
    breakEven: card,
    cashBreakEven: cashBe,
    ordinary,
    waitHereDays: here,
    waitThereDays: there,
    savedDays: Math.max(0, here - there),
    backhaul: bh ? { floorRate: bh.floorRate, bound: bh.bound, worthFd: bh.worthFd } : null,
    least,
    bound: ruled ? bh.bound : "ordinary",
    rate: r,
    cashFd: pricedAt(w, at, r, cashBe, load.miles, load).profitFd,
    emptyRunMi: run.mi,
    emptyRunFd: run.cashFd,
  };
}

/**
 * dispatcher.backhaul: whether an idle truck holds off an empty run to `target` because a load the rule would take goes
 * there or to a market with a shorter wait than the target's (freight.ts expectedWaitDays): an open load of its trailer,
 * ready by the end of tomorrow, its pickup within the truck's bid reach (the bid orders' largest figure, as
 * dispatcher.limits.reach widens it), the dispatcher's to take (dispatcherMayTake), that the rule reaches
 * (backhaulFloorOf: it saves the truck waiting) and whose most a bid may be (its ceiling, and board.overCeilingMax) clears
 * the least the rule allows on it (the lower of the ordinary floor and the rule's least). Reads only; draws nothing.
 */
export function backhaulHolds(w: World, c: Company, truck: Truck, target: number): boolean {
  if (!backhaulOn(w, c) || truck.status !== "idle" || !freeOfLoads(w, truck)) return false;
  const bidOrders = c.orders.filter((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid");
  if (bidOrders.length === 0) return false;
  const capMi = orderEmptyMi(w, c, Infinity);
  const own = Math.max(...bidOrders.map((o) => Math.min(o.maxDeadheadMi, capMi)));
  const mult = reachMult(w, c, truck);
  const reach = mult === 1 ? own : reachMi(w, own, mult);
  const floor = c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const fleet = w.trucksByCompany.get(c.id)!;
  const team = dispatchProfile(w, c, fleet.filter((t) => t.status !== "parked" && t.status !== "listed").length);
  const allowed = vetAllowed(w, c);
  const fuel = fuelPrice(w);
  const desperate = desperation(w, c, truck);
  const onCash = cashLimitsOn(w, c) && cashFloorOn(w, c, truck);
  const targetWait = expectedWaitDays(w, target, truck.trailer, c);
  const lastDay = dayOf(w.t, w.cfg) + 1;
  const runs = new Map<number, number>();
  for (const load of w.loads.values()) {
    if (load.status !== "open" || load.equipment !== truck.trailer) continue;
    if (load.readyT !== undefined && windowsOn(w) && dayOf(load.readyT, w.cfg) > lastDay) continue;
    if (load.dest !== target && !(expectedWaitDays(w, load.dest, load.equipment, c) < targetWait)) continue;
    if (placeMiles(w, truck.place, load.originPlace) > reach) continue;
    const dh = emptyMiles(w, c, truck.place, load.originPlace);
    if (dh > reach || !dispatcherMayTake(w, c, truck, load, allowed)) continue;
    const tolls = placeToll(w, truck.place, load.originPlace);
    const bh = backhaulFloorOf(w, c, truck, load, dh, tolls, fuel, runs);
    if (!bh) continue;
    const card = trueBreakEven(w, truck, load, dh, tolls, team.foresightDays, team.reloadWeight, fuel);
    const ordinary = basisFloor(w, load, card, onCash ? bh.cashBe : undefined, floor, desperate, 0);
    if (clearsAt(w, load, c.id, Math.min(load.ceiling, hardCap(w, load))) >= Math.min(ordinary, bh.floorRate)) return true;
  }
  return false;
}

/** The weekly minimum rent's week a game minute falls in: the weeks step.ts closes with chargeMinimumRent (days 0 to 6, 7 to 13, ...). */
export const rentWeekOfT = (w: World, t: number): number => Math.floor(dayOf(t, w.cfg) / 7);

/**
 * The fastest any truck covers loaded miles, for a bound on the earliest delivery: the interstate's speed
 * (roads.routing.mph[0]) at the most skilled driver's pace (1 + labor.driver.mphRange / 2) and with the company's
 * speeding (safety.speed.fastMph / hos.avgMph, when that is over 1); no stops, rest, fatigue, climb or loading.
 */
const fastestMph = (w: World): number =>
  w.cfg.roads.routing.mph[0] * (1 + w.cfg.labor.driver.mphRange / 2) * Math.max(1, w.cfg.safety.speed.fastMph / w.cfg.hos.avgMph);

/**
 * The earliest a load can be delivered with no truck named: for a load already on its way, the clock; otherwise the later
 * of the clock and its ready time (`readyT`, where it has one), the shipper's next opening (docks), and its loaded miles
 * at fastestMph; then, with docks on, the receiver's next opening (docks.ts dockHoursAt and nextOpen: a first-come or
 * daylight dock that is shut over a weekend is waited for).
 */
function earliestDeliveryT(w: World, load: Load): number {
  const docks = w.cfg.docks.enabled;
  const shipper = docks ? dockHoursAt(w, load, "pickup") : null;
  const receiver = docks ? dockHoursAt(w, load, "delivery") : null;
  let t = w.t;
  if (load.status !== "inTransit") {
    t = Math.max(w.t, load.readyT ?? w.t);
    if (shipper) t = nextOpen(w, t, shipper);
    t += (load.miles / fastestMph(w)) * MINUTES_PER_HOUR;
  }
  return receiver ? nextOpen(w, t, receiver) : t;
}

/**
 * The weeks a load's lessor's share can post in (trips.ts deliver tallies it in the week the load delivers): from the
 * week of its earliest delivery to the week of its "Deliver by" (windows.ts onTimeBy), neither earlier than the clock's
 * week. The earliest delivery is earliestDeliveryT's, a bound no truck beats, the receiver's hours counted, so a
 * delivery that must wait at a dock shut over the weekend falls in the next week. Never a truck's own plan
 * (windows.ts canMake): a plan runs at the legal pace with the longest waits, so the load can deliver before it says,
 * and a week read from it could leave out the week the share lands in. A load that cannot be delivered by its
 * "Deliver by" posts in the earliest week only.
 */
export function rentWeeksOf(w: World, load: Load): { from: number; to: number } {
  const now = rentWeekOfT(w, w.t);
  const from = Math.max(now, rentWeekOfT(w, earliestDeliveryT(w, load)));
  return { from, to: Math.max(from, rentWeekOfT(w, onTimeBy(w, load))) };
}

/**
 * A truck's weekly minimum rent in `week`: the minimum (economics.ts weeklyMinimumRentFd, the figure chargeMinimumRent
 * bills against), the shares already tallied in it (this week only: a later week has none yet), the shares at their
 * booked rates of the loads the truck holds that can post in it (rentWeeksOf; a held load counts in each week it can
 * post in; `skipLoadId` aside), and what is left, never under 0.
 */
function rentWeek(w: World, t: Truck, week: number, skipLoadId?: number): { minimumFd: number; paidFd: number; heldFd: number; leftFd: number } {
  const s = w.cfg.costs.npcLeaseShareOfGross;
  const minimumFd = weeklyMinimumRentFd(w.cfg, t);
  const paidFd = week === rentWeekOfT(w, w.t) ? t.leaseShareWeekFd : 0;
  let heldFd = 0;
  for (const id of [t.loadId, t.nextLoadId]) {
    if (id === null || id === undefined || id === skipLoadId) continue;
    const held = w.loads.get(id);
    if (!held || held.shipperId === t.companyId) continue; // its own goods pay it no share
    const span = rentWeeksOf(w, held);
    if (week >= span.from && week <= span.to) heldFd += s * held.clearedRate * held.miles;
  }
  return { minimumFd, paidFd, heldFd, leftFd: Math.max(0, minimumFd - paidFd - heldFd) };
}

/** Over the weeks a load can post in (rentWeeksOf), the week with the least left of the truck's minimum (the earliest on a tie), and that least. */
function leastRentWeek(w: World, t: Truck, load: Load): { week: number; leftFd: number } {
  const { from, to } = rentWeeksOf(w, load);
  let week = from;
  let leftFd = rentWeek(w, t, from, load.id).leftFd;
  for (let k = from + 1; k <= to; k++) {
    const left = rentWeek(w, t, k, load.id).leftFd;
    if (left < leftFd) {
      leftFd = left;
      week = k;
    }
  }
  return { week, leftFd };
}

/**
 * For the page: the week of the weekly minimum rent a load's credit is counted against (rentCreditFd's week: of the
 * weeks the load can post in, from its earliest delivery with the receiver's hours counted, the one with the least left
 * of the truck's minimum, the earliest on a tie), and whether that is a later week than the one the clock is in (`next`:
 * the sheet's "next week's minimum", and this week's unmet minimum is charged from cash when the week closes). Without a
 * truck, or for one the credit does not apply to, the week of its "Deliver by" (this week at the earliest).
 */
export function rentDueWeek(w: World, load: Load, truck?: TruckSpec): { week: number; next: boolean } {
  const t = truck && rentCreditFd(w, truck, load) !== null ? w.trucks[(truck as Truck).id - 1]! : null;
  const week = t ? leastRentWeek(w, t, load).week : rentWeeksOf(w, load).to;
  return { week, next: week > rentWeekOfT(w, w.t) };
}

/**
 * For the page's words only, never a figure: whether the truck's own plan (windows.ts canMake, the dock time the load's
 * sheet shows) has an open load, or the load the truck has booked ahead, unloading in a later week than the clock's.
 * The credit itself is counted over every week the load can post in (rentWeeksOf), so with this true and rentDueWeek's
 * `next` false the share may land in either week.
 */
export function rentPlanNext(w: World, load: Load, truck: Truck): boolean {
  if (!windowsOn(w) || !(load.status === "open" || truck.nextLoadId === load.id)) return false;
  const plan = canMake(w, truck, load).unloadT;
  return plan !== undefined && rentWeekOfT(w, plan) > rentWeekOfT(w, w.t);
}

/**
 * dispatcher.limits.rentCredit, the rent credit on a load: for a human company's leased truck that the weekly minimum rent
 * bills, `share` × the least left of the minimum over the weeks the load's share can post in (rentWeeksOf), so it never
 * counts a minimum the load's share may not land against. Null when the rule does not apply (the switch off, an AI
 * company, a truck the minimum does not bill, or a spec that is no company's truck), so every figure reads as before.
 */
export function rentCreditFd(w: World, truck: TruckSpec, load: Load): number | null {
  const c = humanOwner(w, truck as Partial<Truck>);
  if (!c || !rentCreditOn(w, c) || !w.cfg.freeEntry.leases.enabled) return null;
  const t = w.trucks[(truck as Truck).id - 1]!; // humanOwner found it
  if (t.status === "retired" || !(weeklyMinimumRentFd(w.cfg, t) > 0)) return null;
  return w.cfg.dispatcher.limits.rentCredit.share * leastRentWeek(w, t, load).leftFd;
}

/**
 * Every profit a screen shows (apps/web board.ts profitOver calls this): what a load leaves the company at `rate`, over
 * the break-even `be` it was priced at. With the rent credit on the load (rentCreditFd), the lessor's share costs only
 * what is over the credit (economics.ts profitOverCredit); otherwise (rate − be) × miles × the share of gross kept.
 */
export function profitAt(w: World, truck: Pick<Truck, "lease"> | undefined, rate: number, be: number, miles: number, load?: Load): number {
  return pricedAt(w, truck, rate, be, miles, load).profitFd;
}

/**
 * profitAt with the rent credit it was counted with: `creditFd` is rentCreditFd for the truck and the load (null: no
 * credit applied), read once, and `profitFd` is profitOverCredit at that credit, so the two always agree. A log entry
 * keeps both (dispatcherLimits.ts Priced).
 */
export function pricedAt(w: World, truck: Pick<Truck, "lease"> | undefined, rate: number, be: number, miles: number, load?: Load): { profitFd: number; creditFd: number | null } {
  const creditFd = truck && load ? rentCreditFd(w, truck as TruckSpec, load) : null;
  return { profitFd: profitOverCredit(w.cfg, truck, rate, be, miles, creditFd), creditFd };
}

/**
 * The week's rent for a truck, for the page: the minimum (null for a truck it does not bill), what the lessor's shares
 * have paid of it this week, the shares of the loads it holds that can post this week (rentWeeksOf: from their earliest
 * possible delivery to their "Deliver by"), and what is left of this week's minimum times the credit's share (0 while the
 * rent credit is off for it): the credit of a load that can only post this week.
 */
export function weekRent(w: World, truck: Truck): { minimumFd: number; paidFd: number; heldFd: number; creditFd: number } | null {
  const min = w.cfg.freeEntry.leases.enabled && truck.companyId !== 0 && truck.status !== "retired" ? weeklyMinimumRentFd(w.cfg, truck) : 0;
  if (!(min > 0)) return null;
  const r = rentWeek(w, truck, rentWeekOfT(w, w.t));
  const c = w.companies[truck.companyId - 1];
  const creditFd = c && rentCreditOn(w, c) ? w.cfg.dispatcher.limits.rentCredit.share * r.leftFd : 0;
  return { minimumFd: r.minimumFd, paidFd: r.paidFd, heldFd: r.heldFd, creditFd };
}

/**
 * board.scanFromTruck's bound, once per network: `reach[h]`, the farthest any place of market h stands from the hub's own
 * place (placeMiles, the scan's own measure), and for each market a the markets in order of how near their nearest
 * place can be to a's hub place (`key` = placeMiles(hub a, hub h) − reach[h]), so the walk stops at the first that is
 * out of reach.
 */
interface ScanIndex {
  reach: number[];
  order: { hub: number; key: number }[][];
}
const SCAN_INDEX = new WeakMap<Network, ScanIndex>();
/**
 * The miles the bound allows over the triangle: placeMiles is great-circle × circuity rounded to the mile, so each of the
 * three legs in the bound can read up to half a mile short; one more covers the trigonometry's last bits.
 */
const SCAN_SLACK_MI = 3;

function scanIndex(w: World): ScanIndex {
  const cached = SCAN_INDEX.get(w.net);
  if (cached) return cached;
  const n = w.net.hubs.length;
  const reach = new Array<number>(n).fill(0);
  for (let q = 0; q < w.net.places.length; q++) {
    const h = w.net.places[q]!.market;
    const d = placeMiles(w, placeOfHub(h), q);
    if (d > reach[h]!) reach[h] = d;
  }
  const order: ScanIndex["order"] = [];
  for (let a = 0; a < n; a++) {
    const list: { hub: number; key: number }[] = [];
    for (let h = 0; h < n; h++) list.push({ hub: h, key: placeMiles(w, placeOfHub(a), placeOfHub(h)) - reach[h]! });
    list.sort((x, y) => x.key - y.key || x.hub - y.hub);
    order.push(list);
  }
  const s = { reach, order };
  SCAN_INDEX.set(w.net, s);
  return s;
}

/**
 * The markets whose open loads a dispatcher reads for a truck standing at `at` (or planned where it will be free), with
 * `maxDh` its empty-mile limit; each load is then checked on its own pickup's miles from the truck's town.
 *
 * Off (board.scanFromTruck false): the markets within the nearby radius of the truck's market, nearest first, cut at the
 * first past maxDh + commodities.placeSlackMi hub miles, as before.
 *
 * On: every market that can hold a pickup within maxDh of the truck's town. A load files under the market of its pickup
 * place, and every place of market h stands within reach[h] of h's hub place. With P the truck's town (market a) and q a
 * pickup in market h within maxDh of P, the triangle gives placeMiles(hub a, hub h) ≤ reach[a] + maxDh + reach[h] and
 * placeMiles(P, hub h) ≤ maxDh + reach[h] (each within the slack), so the walk over a's markets in key order stops at the
 * first key past reach[a] + maxDh, and each market is read only when the second bound holds: no market that can hold
 * such a pickup is left out, and markets that can't are never read.
 */
export function scanMarkets(w: World, at: Truck, maxDh: number): number[] {
  const out: number[] = [];
  if (!w.cfg.board.scanFromTruck) {
    for (const hub of w.net.nearby[at.hub]!) {
      if (hubMiles(w, at.hub, hub) > maxDh + w.cfg.commodities.placeSlackMi) break; // nearby is sorted nearest first
      out.push(hub);
    }
    return out;
  }
  const s = scanIndex(w);
  const a = w.net.places[at.place]!.market;
  const stop = s.reach[a]! + maxDh + SCAN_SLACK_MI;
  for (const { hub, key } of s.order[a]!) {
    if (key > stop) break;
    if (placeMiles(w, at.place, placeOfHub(hub)) <= maxDh + s.reach[hub]! + SCAN_SLACK_MI) out.push(hub);
  }
  return out;
}

/**
 * Why the bid loop places no bid on a load in a truck's reach: the first of its tests that refused it, in the loop's own
 * order. "closes": its pickup closes by the round's minute, so the round gives it up as it opens (dispatcherWouldBid
 * only); "notDispatchers": not the dispatcher's to take that round (`why`, NotDispatchers; a load tendered to another
 * carrier or held for a brokerage's answer is not on this company's board and gets no entry at all); "home": the home rules
 * (homePlan's homewardOnly: only loads toward home); "cantMake": the truck can't make its pickup or its delivery
 * (windows.ts canMake); "region": it ends outside the home region and no nearer home (region.ts placeEndsInRegion);
 * "order": no bid order covers it (its trailer, its origin markets, the order's own empty miles, its least ceiling);
 * "floor": the floor is over the most a bid may be (`floorRate`, the truck's floor as desperation leaves it;
 * dispatcher.limits.readyWaitFloor: `readyWaitPerMile`, over 0 for a load ready on a later day, the wait the least adds
 * to the floor, so the least the dispatcher may bid is `floorRate` plus it; `mostRate`, the ceiling, or the poster's hard
 * cap with board.refuseOverCeiling off; dispatcher.backhaul: `backhaul`, where the rule priced the load under that floor
 * (`rate`, its bid; `least`, the rule's least without the wait, and the bound that set it) and the truck bids on it only
 * when no load it prices clears the ordinary floor, which one did); "overCeiling": a bid order
 * would ask over the ceiling with board.refuseOverCeiling on, though the floor is under it (never with
 * board.overCeilingMax at 1); "ownFloor": the own-carrier floor at the rate it would bid (brokerage.ts ownLoadBlock);
 * "pastBids": it ranks past the truck's bids for the round (board.maxBidsPerTruckPerRound; `rank`, its place).
 */
export type NoBidWhy =
  | { kind: "closes" }
  | { kind: "notDispatchers"; why: NotDispatchers }
  | { kind: "home" }
  | { kind: "cantMake" }
  | { kind: "region" }
  | { kind: "order" }
  | { kind: "floor"; mostRate: number; floorRate: number; readyWaitPerMile?: number; backhaul?: { rate: number; least: number; bound: BackhaulMark["bound"] } }
  | { kind: "overCeiling" }
  | { kind: "ownFloor" }
  | { kind: "pastBids"; rank: number };

/**
 * Why the bid loop reads no load at all for a truck: the company has no bid order ("noBidOrder"), its authority is not
 * active ("authority"), or its orders wait for the owner's first bid by hand ("firstByHand"); the truck has a hand bid in
 * for the round ("handBid"), is not free to plan (windows.ts dispatchPlan: on a job not free within the plan's hours,
 * holding its next load, parked or listed; "notFree"), has no driver ("noDriver"), its driver is on days off
 * ("daysOff"), its driver is due home and the truck is home, where the days off start ("homeNone"), or its leased
 * replacement waits at another hub ("handOver"); in the round itself, the loop's draw for a dispatch team that covers under
 * all its trucks passed it over ("coverage": never in dispatcherWouldBid's answer, which draws nothing).
 */
export type BidSkip = "noBidOrder" | "authority" | "firstByHand" | "handBid" | "notFree" | "noDriver" | "daysOff" | "coverage" | "homeNone" | "handOver";

/**
 * A bid the dispatcher's bid orders would place for a truck: the load, the rate per mile, its rank among the truck's bids
 * (0 first: the loop's own order, by (rate − break-even) × loaded miles, the destination's lookahead and the dock waits),
 * the empty miles to the pickup it is priced on, the card's break-even, the floor (the truck's floor as desperation leaves
 * it) and the profit at the rate (pricedAt, as the log's entry gives it). dispatcher.limits.readyWaitFloor:
 * `readyWaitPerMile`, over 0 for a load ready on a later day, the wait added to the floor (readyWaitPerMile, FD per loaded
 * mile): `floor` is without it, and the least the dispatcher may bid is `floor` plus it. Absent where nothing is added.
 */
export interface WouldBid {
  loadId: number;
  rate: number;
  rank: number;
  dhMi: number;
  breakEven: number;
  floor: number;
  profitFd: number;
  /**
   * The load is tendered to another carrier as the world stands, and the bid counts on that tender lapsing as the round
   * opens. The board does not show the load to this company until then: a page neither names nor counts it.
   */
  offBoard?: true;
  /**
   * dispatcher.limits.bookNowFirst (ruling 1), with the switch on: the load's Book now as the bid is priced (the rate is
   * never under it), and `raisedToBookNow` when the ask was raised to it.
   */
  bookNow?: number;
  raisedToBookNow?: true;
  readyWaitPerMile?: number;
  /** dispatcher.backhaul: a bid on a load under the truck's ordinary floor that the rule lets it take, and what it was measured against (`floor` is the rule's least). */
  backhaul?: BackhaulMark;
  /** brokerage.bidAtLaneFloor: the ask fell under the lane's floor on a brokerage's load, and the rate is that floor rounded up to the cent (laneFloorBid). */
  laneFloor?: true;
}

/**
 * dispatcherWouldBid's answer: the round it is read for (`round`, w.round + 1, and `roundT`, its game minute); why the
 * loop would read no load for the truck (`skip`, null when it reads them); `mayBeSkipped`: the company's dispatch team
 * covers under all its trucks (labor.ts coverage under 1), so the loop draws for the truck and may pass it over that
 * round (the answer draws nothing); `reachMi`, the empty miles the truck's bids reach now (the bid orders' largest
 * figure as the reach widens it); `bids`, in the loop's order; and `wont`, for each load in the truck's reach (its trailer,
 * its pickup within `reachMi` by the scan's measure) that gets no bid, why (NoBidWhy).
 */
export interface DispatcherWouldBid {
  round: number;
  roundT: number;
  skip: BidSkip | null;
  mayBeSkipped: boolean;
  reachMi: number;
  bids: WouldBid[];
  wont: Map<number, NoBidWhy>;
}

/** What the bid loop reads for a company once a round (bidsFromStandingOrders, dispatcherWouldBid). */
interface BidCtx {
  bidOrders: Extract<StandingOrder, { kind: "bid" }>[];
  floor: Extract<StandingOrder, { kind: "floor" }> | undefined;
  fuel: number;
  capMi: number;
  maxDh: number;
  team: DispatchProfile;
  allowed: boolean[];
  lim: boolean;
  below: number | undefined;
  idx: BoardIndex;
  /** dispatcherWouldBid: the round read for, and the minute its pickups close by; absent in the round itself. */
  ahead?: { view: RoundView; closeT: number };
  /** dispatcher.limits.bookNowFirst for the company (bookNowFirstOn): the ask is at least the load's Book now. */
  first: boolean;
  /** dispatcher.limits.readyAheadDays for the company (readyAheadDaysOf), and the day the index was built for. */
  readyDays: number;
  day: number;
  /**
   * dispatcher.backhaul: what the bids the rule made for the company's earlier trucks in the same round would take from its
   * cash (backhaulRiskFd: for each truck the largest of its bids', since a truck wins at most one load a round), which the
   * rule's cash bound takes off the share it allows (backhaulFloorOf `usedFd`) after what the rule's loads in hand take
   * (backhaulHeldFd). Grows as the loop goes through the fleet.
   */
  riskFd: number;
}

function bidCtx(w: World, company: Company, idx: BoardIndex, ahead?: BidCtx["ahead"]): BidCtx | BidSkip {
  const bidOrders = company.orders.filter((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid");
  if (bidOrders.length === 0) return "noBidOrder";
  if (company.authority.status !== "active") return "authority";
  if (ordersWaitForHand(w, company)) return "firstByHand";
  const floor = company.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const fuel = fuelPrice(w);
  // The orders' figures, each read at most reach.capMi for a company the limits bind with the reach on (orderEmptyMi).
  const capMi = orderEmptyMi(w, company, Infinity);
  const maxDh = Math.max(...bidOrders.map((o) => Math.min(o.maxDeadheadMi, capMi)));
  const fleet = w.trucksByCompany.get(company.id)!;
  // The dispatch team (labor.ts): past its span some trucks sit out each round, and the less skilled it is the noisier its pricing.
  const team = dispatchProfile(w, company, fleet.filter((t) => t.status !== "parked" && t.status !== "listed").length);
  const allowed = vetAllowed(w, company);
  // dispatcher.limits (a human company): the card's break-even, no noise; the cheap way out only with the floor's flag.
  const lim = limitsOn(w, company);
  const below = lim ? cheapOutBelow(w, floor) : undefined;
  const first = bookNowFirstOn(w, company);
  const readyDays = readyAheadDaysOf(w, company);
  const day = dayOf(ahead ? ahead.closeT : w.t, w.cfg);
  return ahead ? { bidOrders, floor, fuel, capMi, maxDh, team, allowed, lim, below, idx, ahead, first, readyDays, day, riskFd: 0 } : { bidOrders, floor, fuel, capMi, maxDh, team, allowed, lim, below, idx, first, readyDays, day, riskFd: 0 };
}

interface Candidate {
  bid: Bid;
  profit: number;
  order: number;
  atFloor: boolean;
  breakEven: number;
  /** The truck's floor on the load (floorRate), without the wait for a later ready day (`wait`). */
  least: number;
  /** dispatcher.limits.readyWaitFloor: readyWaitPerMile for the load (0 when nothing is added); the bid's least is `least` plus it. */
  wait: number;
  miles: number;
  dhMi: number;
  /** bookNowFirst: the ask was raised to the load's Book now (priceLoad). */
  raised: boolean;
  /** brokerage.bidAtLaneFloor: the ask was raised to the lane's floor (laneFloorBid). */
  laneFloor?: true;
  /** The bid order that priced it (dispatcher.limits.record: its price rule on the log's entry). */
  by: Extract<StandingOrder, { kind: "bid" }>;
}

/** The loop's read of one truck: its candidates in its order, the load it passed over for a limit, and (`wont`, with the limits on) why each other load in reach got no bid. */
type TruckRead =
  | { skip: BidSkip; plan?: Plan }
  | {
      skip: null;
      candidates: Candidate[];
      passed: { load: Load; profit: number; limit: "floor" | "region"; rate: number; breakEven: number; floorRate?: number; by: Extract<StandingOrder, { kind: "bid" }> } | null;
      inRange: number;
      held: number;
      reach: number;
      wont: Map<number, NoBidWhy> | null;
      /** The plan the truck was read on, and desperation as read for it (dispatcher.limits.record: the log's Judged). */
      plan: Plan;
      desperate: number;
    };

/**
 * The bid loop's own read of one truck (bidsFromStandingOrders calls it for each truck, and dispatcherWouldBid for one):
 * every test in the loop's order, the candidates ranked as the loop ranks them. `draw` is the loop's draw for a dispatch
 * team that covers under all its trucks (true: the truck sits the round out); null draws nothing. It writes nothing.
 */
function readTruck(w: World, company: Company, ctx: BidCtx, truck: Truck, handTrucks: ReadonlySet<number> | undefined, draw: (() => boolean) | null): TruckRead {
  const { bidOrders, floor, fuel, capMi, maxDh, team, allowed, lim, below, idx, first } = ctx;
  if (lim && handTrucks?.has(truck.id)) return { skip: "handBid" }; // rule 4: the owner's hand bid goes first
  // Delivery windows (batch 3, windows.ts dispatchPlan): a truck on a job is planned for its next load as it will stand
  // when free; off, or idle, `at` is the truck itself and this is today's loop.
  const plan = dispatchPlan(w, truck);
  if (!plan) return { skip: "notFree" };
  if (!crewed(truck)) return { skip: "noDriver" };
  if (resting(w, truck)) return { skip: "daysOff" };
  const at = plan.at;
  if (draw !== null && draw()) return { skip: "coverage", plan }; // past the dispatch team's span: the loop's draw passes it over
  const home = homePlan(w, company, truck, plan);
  if (home.none) return { skip: "homeNone", plan }; // labor.dueHomePlan: due, and home: nothing leaves home
  if (handOverWaiting(w, company, truck)) return { skip: "handOver" }; // §6: its replacement is ready elsewhere; it goes there next
  const goHome = home.homewardOnly;
  const desperate = desperation(w, company, at);
  // dispatcher.backhaul: where the rule binds the company the cheap way out is not read (`low`), and a truck with no load
  // in hand and none booked ahead keeps the loads under its ordinary floor that save it waiting (`cheap`,
  // backhaulFloorOf), which it bids on only when no load clears that floor.
  const rule = backhaulOn(w, company);
  const low = rule ? 0 : below;
  const cheap: Candidate[] | null = rule && freeOfLoads(w, truck) ? [] : null;
  const runs = cheap ? new Map<number, number>() : undefined;
  // dispatcher.limits.cashFloor: a truck its owner drives that has had no load for a day prices on the load's cash cost.
  const cash = cashLimitsOn(w, company) && cashFloorOn(w, company, truck);
  // dispatcher.limits.reach: a human company's truck that has sat looks farther for pickups (exactly 1 otherwise), never
  // past reach.capMi (dispatcherLimits.ts reachMi).
  const mult = reachMult(w, company, truck);
  const reach = mult === 1 ? maxDh : reachMi(w, maxDh, mult);
  // board.roadMilesHuman: a human company's empty miles to each pickup are the road's (world.ts emptyMiles).
  const road = roadMilesOn(w, company);
  const candidates: Candidate[] = [];
  let passed: Extract<TruckRead, { skip: null }>["passed"] = null;
  let inRange = 0;
  // dispatcher.limits: loads in reach the truck may take that the home rules or the region refused.
  let held = 0;
  // With the limits on, why each load in reach got no bid (the first test that refused it).
  const wont = lim ? new Map<number, NoBidWhy>() : null;
  const view = ctx.ahead?.view;
  // dispatcher.limits.readyAheadDays (ruling 1 rule 5): an idle truck also reads the loads ready by the end of that many
  // days past the index's day, and the wait for a load's ready time counts against it (planWaitCost); a truck planned ahead
  // from its usual free time (windows.planFromUsual) counts the wait from that time.
  const idleAhead = !plan.ahead && ctx.readyDays > 0 ? { day: ctx.day, days: ctx.readyDays } : undefined;
  const readyWait = idleAhead !== undefined || plan.usualT !== undefined;
  for (const hub of scanMarkets(w, at, reach)) {
    const loads = planLoads(w, plan, idx, hub, truck.trailer, boardKey, readyKey, idleAhead);
    if (!loads) continue;
    for (const load of loads) {
      // The scan's bound and the clearing's deadhead score: the quick estimate, for every company.
      const est = placeMiles(w, at.place, load.originPlace);
      if (est > reach) continue;
      // board.roadMilesHuman: the road's miles, which a human company's load is held to the reach on, priced, logged and
      // ranked by; else the estimate.
      const dh = road ? placeLegMiles(w, at.place, load.originPlace) : est;
      if (dh > reach) continue;
      // dispatcherWouldBid: a load whose pickup closes by the round's minute is given up as the round opens.
      if (ctx.ahead && load.latestPickupT !== undefined && windowsOn(w) && ctx.ahead.closeT >= load.latestPickupT) {
        wont?.set(load.id, { kind: "closes" });
        continue;
      }
      const nd = dispatcherMayTakeWhy(w, company, truck, load, allowed, view);
      if (nd !== null) {
        // A load tendered to another carrier, or held for a brokerage's answer, is not on this company's board: it gets
        // no reason, and no count in the round's no-bid entry.
        if (nd !== "tendered" && nd !== "held") wont?.set(load.id, { kind: "notDispatchers", why: nd });
        continue;
      }
      if (goHome && !homeTakes(w, company, home, at.hub, load)) {
        if (lim) held++;
        wont?.set(load.id, { kind: "home" });
        continue; // due home: only loads that head that way
      }
      if (!planMakes(w, truck, plan, load)) {
        wont?.set(load.id, { kind: "cantMake" });
        continue; // never what the truck can't make (canMake)
      }
      // dispatcher.limits, rule 1: the card's break-even (no noise, no draw) wherever it prices; rule 3 after the home rules.
      const cardBe = lim ? trueBreakEven(w, at, load, dh, placeToll(w, at.place, load.originPlace), team.foresightDays, team.reloadWeight, fuel) : undefined;
      // dispatcher.limits.cashFloor: the load's cash cost, where the truck is on that basis.
      const cashBe = cash ? cashBreakEven(w, at, load, dh, placeToll(w, at.place, load.originPlace), fuel) : undefined;
      // dispatcher.limits.readyWaitFloor: the wait for a load ready on a later day, added to the least (0 otherwise).
      const wait = lim ? planReadyWait(w, company, load, dh, team, plan, ctx.day) : 0;
      if (lim && !placeEndsInRegion(w, company, at.place, load.destPlace)) {
        const p = priceLoad(w, at, load, dh, fuel, bidOrders, floor, team, desperate, cardBe, low, mult, capMi, first, wait, cashBe);
        if (p !== null) {
          const profit = (p.rate - p.breakEven) * load.miles;
          if (!passed || profit > passed.profit) passed = { load, profit, limit: "region", rate: p.rate, breakEven: p.breakEven, by: p.order };
        }
        held++;
        wont?.set(load.id, { kind: "region" });
        continue;
      }
      inRange++;
      const priced = priceLoad(w, at, load, dh, fuel, bidOrders, floor, team, desperate, cardBe, low, mult, capMi, first, wait, cashBe);
      if (priced === null) {
        // Rule 1: one the old floor (bookNow.desperation.belowBreakEven) would have bid on is passed over for the floor.
        const old = lim ? priceLoad(w, at, load, dh, fuel, bidOrders, floor, team, desperate, cardBe, w.cfg.bookNow.desperation.belowBreakEven, mult, capMi, first, wait, cashBe) : null;
        if (old !== null) {
          const profit = (old.rate - old.breakEven) * load.miles;
          if (!passed || profit > passed.profit) passed = { load, profit, limit: "floor", rate: old.rate, breakEven: old.breakEven, floorRate: basisFloor(w, load, cardBe!, cashBe, floor, desperate, low), by: old.order };
        }
        if (wont) wont.set(load.id, priceMiss(w, company, load, dh, bidOrders, basisFloor(w, load, cardBe!, cashBe, floor, desperate, low), mult, capMi, wait));
        // dispatcher.backhaul: a load under the ordinary floor that saves the truck waiting, priced as the rule prices it
        // (not undercut: the ceiling, or the ordinary ask where lower, never under the rule's least) and ranked by its cash
        // result and the days it saves (backhaulRank).
        if (cheap) {
          const tolls = placeToll(w, at.place, load.originPlace);
          const bh = backhaulFloorOf(w, company, at, load, dh, tolls, fuel, runs, ctx.riskFd);
          if (bh) {
            const card = cardBe ?? trueBreakEven(w, at, load, dh, tolls, team.foresightDays, team.reloadWeight, fuel);
            const ordinary = basisFloor(w, load, card, cashBe, floor, desperate, 0);
            const least = Math.min(ordinary, bh.floorRate);
            const p = priceBackhaul(w, load, dh, bidOrders, cashBe ?? card, ordinary + wait, least + wait, desperate, mult, capMi, first);
            // brokerage.bidAtLaneFloor: an ask the lane's floor refuses is raised to that floor where the load allows it.
            const up = p && ownLoadBlock(w, company, load, p.rate) !== null ? laneFloorBid(w, company, load, p.rate) : null;
            const rate = p && (up ?? (ownLoadBlock(w, company, load, p.rate) === null ? clearsAt(w, load, company.id, p.rate) : null));
            if (p && rate && rate >= least + wait) {
              cheap.push({
                order: lim ? company.orders.indexOf(p.order) : -1,
                atFloor: rate === least + wait,
                breakEven: cashBe ?? card,
                least,
                wait,
                miles: load.miles,
                dhMi: dh,
                raised: p.raised,
                ...(up !== null ? { laneFloor: true as const } : {}),
                by: p.order,
                profit: backhaulRank(w, at, load, rate, bh.cashBe, bh.savedDays, planWaitCost(w, at, load, dh, team, plan, readyWait)),
                bid: withMark(
                  { loadId: load.id, truckId: truck.id, companyId: company.id, rate, deadheadMi: est, score: scoreBid(w, load.ceiling, rate, company.reputation, est, homeEdge(w, company, load.origin)), tiebreak: 0 },
                  backhaulMarkOf(w, at, load, rate, card, ordinary, bh),
                ),
              });
            }
          }
        }
        continue;
      }
      let rate = priced.rate;
      let laneFloor = false;
      if (ownLoadBlock(w, company, load, rate) !== null) {
        // brokerage.bidAtLaneFloor: an ask the lane's floor refuses is raised to that floor where the load allows it.
        const up = laneFloorBid(w, company, load, rate);
        if (up === null) {
          wont?.set(load.id, { kind: "ownFloor" });
          continue; // brokerage.ownCarrierFloor
        }
        rate = up;
        laneFloor = true;
      }
      candidates.push({
        order: lim ? company.orders.indexOf(priced.order) : -1,
        atFloor: priced.atFloor && !laneFloor,
        breakEven: priced.breakEven,
        least: wait > 0 ? basisFloor(w, load, cashBe === undefined ? priced.breakEven : cardBe!, cashBe, floor, desperate, low) : priced.least,
        wait,
        miles: load.miles,
        dhMi: dh,
        raised: priced.raised,
        ...(laneFloor ? { laneFloor: true as const } : {}),
        by: priced.order,
        profit: (rate - priced.breakEven) * load.miles + lookaheadValue(w, team, load.dest, load.equipment) - planWaitCost(w, at, load, dh, team, plan, readyWait),
        bid: {
          loadId: load.id,
          truckId: truck.id,
          companyId: company.id,
          rate,
          deadheadMi: est,
          score: scoreBid(w, load.ceiling, rate, company.reputation, est, homeEdge(w, company, load.origin)),
          tiebreak: 0,
        },
      });
    }
  }
  // dispatcher.backhaul: no load clears the ordinary floor, so the truck bids on the loads the rule may take; a load it
  // bids on that way is no longer one it got no bid for or passed over.
  if (cheap && candidates.length === 0 && cheap.length > 0) {
    candidates.push(...cheap);
    for (const c of cheap) wont?.delete(c.bid.loadId);
    if (passed && cheap.some((c) => c.bid.loadId === passed!.load.id)) passed = null;
  } else if (cheap && wont) {
    // A load clears the ordinary floor, so the rule's loads wait: each keeps its "floor" answer, with the rule's price.
    for (const c of cheap) {
      const e = wont.get(c.bid.loadId);
      if (e?.kind === "floor") wont.set(c.bid.loadId, { ...e, backhaul: { rate: c.bid.rate, least: c.least, bound: c.bid.backhaul!.bound } });
    }
  }
  candidates.sort((a, b) => b.profit - a.profit || a.bid.loadId - b.bid.loadId);
  if (wont) {
    const n = w.cfg.board.maxBidsPerTruckPerRound;
    for (let k = n; k < candidates.length; k++) wont.set(candidates[k]!.bid.loadId, { kind: "pastBids", rank: k });
    // No entry, for any reason, for a load that is not on this company's board as the world stands: one tendered to
    // another carrier (read ahead, its tender may lapse as the round opens and a later test refuse it) or held for a
    // brokerage's answer.
    for (const id of [...wont.keys()]) {
      const l = w.loads.get(id);
      if (l && ((l.tenderedTo !== 0 && l.tenderedTo !== company.id) || l.hold)) wont.delete(id);
    }
  }
  return { skip: null, candidates, passed, inRange, held, reach, wont, plan, desperate };
}

/**
 * Why priceLoad gave no rate for a load the bid orders were read for (NoBidWhy): no order covers it ("order"); the floor
 * `least`, with `wait` (dispatcher.limits.readyWaitFloor's readyWaitPerMile) added, over the most a bid of `c`'s may be ("floor":
 * mostBid, on its own brokerage's load no more than it clears at there, brokerage.ts clearsAt);
 * else an order's ask over the ceiling with board.refuseOverCeiling on.
 */
function priceMiss(w: World, c: Company, load: Load, dh: number, bidOrders: Extract<StandingOrder, { kind: "bid" }>[], least: number, reachMultiple: number, capMi: number, wait = 0): NoBidWhy {
  const hubId = w.net.hubs[load.origin]!.id;
  const covers = bidOrders.some((o) => {
    if (o.equipment && !o.equipment.includes(load.equipment)) return false;
    if (o.originHubs && !o.originHubs.includes(hubId)) return false;
    const ownMi = Math.min(o.maxDeadheadMi, capMi);
    if (dh > (reachMultiple === 1 ? ownMi : reachMi(w, ownMi, reachMultiple))) return false;
    return o.minCeilingPerMile === undefined || load.ceiling >= o.minCeilingPerMile;
  });
  if (!covers) return { kind: "order" };
  const most = clearsAt(w, load, c.id, mostBid(w, load));
  if (!(least + wait <= most) || !(most > 0)) return wait > 0 ? { kind: "floor", mostRate: most, floorRate: least, readyWaitPerMile: wait } : { kind: "floor", mostRate: most, floorRate: least };
  return { kind: "overCeiling" };
}

/**
 * Turns a company's standing orders into sealed bids for its idle trucks. This
 * is the only bidding path, used identically by humans' saved orders and bots.
 * `handTrucks` (dispatcher.limits, rule 4): trucks with a hand bid in this round, which a human company's dispatcher leaves alone.
 */
export function bidsFromStandingOrders(w: World, company: Company, idx: BoardIndex, handTrucks?: ReadonlySet<number>): Bid[] {
  return heldPass(w, () => bidsOf(w, company, idx, handTrucks)); // the held sum read once for the pass (heldPass)
}

function bidsOf(w: World, company: Company, idx: BoardIndex, handTrucks?: ReadonlySet<number>): Bid[] {
  const ctx = bidCtx(w, company, idx);
  if (typeof ctx === "string") return [];
  const out: Bid[] = [];
  const fleet = w.trucksByCompany.get(company.id)!;
  const { team, lim } = ctx;
  const rng = w.rng.dispatch;
  const draw = () => team.coverage < 1 && rng.next() >= team.coverage;
  // dispatcher.limits.record (the director's ruling 5 of 2026-12-11): every round with no bid for a truck idle or planned
  // ahead keeps its own entry, and each entry what it was judged against.
  const rec = recordOn(w, company);

  for (const truck of fleet) {
    const r = readTruck(w, company, ctx, truck, handTrucks, draw);
    if (r.skip !== null) {
      // Rule 6, Job C: an idle truck due home and at home (its days off start), or one the draw passed over, gets the
      // round's one no-bid entry (record: a truck planned ahead too).
      if (lim && (r.skip === "homeNone" || r.skip === "coverage") && (truck.status === "idle" || (rec && r.plan?.ahead === true))) {
        const cause: NoBidCause = r.skip === "homeNone" ? { cause: "home", loads: 0, n: 0, none: true } : { cause: "skipped", loads: 0 };
        logNoBid(w, company, truck, cause, rec && r.plan ? judgedOf(w, company, ctx, truck, r.plan, desperation(w, company, r.plan.at), null, ctx.bidOrders[0]!) : undefined);
      }
      continue;
    }
    const { candidates, passed } = r;
    // Freight was there but none of it paid enough: this truck isn't supply at today's rates. With dispatcher.limits, nor
    // is a truck the home rules or the region held off every load in its reach (freight.ts counts neither as capacity).
    if ((r.inRange > 0 || r.held > 0) && candidates.length === 0) truck.pricedOutRound = w.round;
    // dispatcher.limits.bestWin: each bid carries its place in this order, which the clearing reads (board.ts clearRound).
    const ranked = lim && w.cfg.dispatcher.limits.bestWin === true;
    let rank = 0;
    let risk = 0; // dispatcher.backhaul: what this truck's bids by the rule would take, the largest of them
    for (const c of candidates.slice(0, w.cfg.board.maxBidsPerTruckPerRound)) {
      if (ranked) c.bid.rank = rank++;
      out.push(c.bid);
      risk = Math.max(risk, backhaulRiskFd(c.bid.backhaul));
      if (c.laneFloor) tapRule(w, { rule: "laneFloorBid", t: w.t, companyId: company.id, truckId: truck.id, loadId: c.bid.loadId });
      // Rule 6: the log, every bid; its result once the round clears (dispatcherLimits.ts settleLoggedBids).
      if (lim) {
        const l = w.loads.get(c.bid.loadId)!;
        // dispatcher.limits.bookNowFirst, rule 8: the load's Book now and the floor the bid was priced against, and a raise.
        // dispatcher.limits.record (ruling 5 rule 2): the Book now and the floor whatever bookNowFirst, and what it was judged against.
        const vs = ctx.first || rec ? { bookNow: l.bookNow, floorRate: c.least, ...(ctx.first && c.raised ? { raisedToBookNow: true as const } : {}) } : {};
        const judged = rec ? judgedOf(w, company, ctx, truck, r.plan, r.desperate, r.reach, c.by) : {};
        const wait = c.wait > 0 ? { readyWaitPerMile: c.wait } : {}; // dispatcher.limits.readyWaitFloor
        const backhaul = c.bid.backhaul ? { backhaul: c.bid.backhaul } : {}; // dispatcher.backhaul: the mark of a load the rule bids on
        const lane = c.laneFloor ? { laneFloor: true as const } : {}; // brokerage.bidAtLaneFloor: the ask was raised to the lane's floor
        logDispatch(w, company, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: c.bid.loadId, order: c.order, atFloor: c.atFloor, result: "pending", dhMi: c.dhMi, ...vs, ...wait, ...judged, ...backhaul, ...lane, ...figures(c.bid.rate, c.breakEven, c.miles, pricedAt(w, truck, c.bid.rate, c.breakEven, c.miles, l)), ...laneOf(l) });
      }
    }
    ctx.riskFd += risk;
    if (passed) {
      const judged = rec ? judgedOf(w, company, ctx, truck, r.plan, r.desperate, r.reach, passed.by) : {};
      logDispatch(w, company, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: passed.load.id, limit: passed.limit, ...(passed.floorRate !== undefined ? { floorRate: passed.floorRate } : {}), ...(passed.limit === "region" ? { region: regionMeasure(w, company, passed.load.destPlace) } : {}), ...judged, ...figures(passed.rate, passed.breakEven, passed.load.miles, pricedAt(w, truck, passed.rate, passed.breakEven, passed.load.miles, passed.load)), ...laneOf(passed.load) });
    }
    // Rule 6, Job C: an idle truck the dispatcher placed no bid for gets one entry for the round, with why (noBidCause).
    // dispatcher.limits.record (ruling 5 rules 1 and 2): a truck planned ahead too, each round its own entry, with what it
    // was judged against and the load it names.
    if (lim && candidates.length === 0 && (truck.status === "idle" || (rec && r.plan.ahead))) {
      const cause = noBidCause(w, r.wont!);
      if (!rec) logNoBid(w, company, truck, cause);
      else {
        const named = cause.cause === "floor" ? null : namedLoad(w, r.plan.at, r.wont!, cause);
        logNoBid(w, company, truck, cause, { ...judgedOf(w, company, ctx, truck, r.plan, r.desperate, r.reach, ctx.bidOrders[0]!), ...(named ? { named } : {}) });
      }
    }
  }
  return out;
}

/**
 * The bid loop's own answer for one truck, as it would place its bids if the next round (number w.round + 1) cleared
 * with the world as it stands: the loop's own tests and ranking (readTruck, which the loop itself calls), with nothing
 * logged, drawn or counted. `roundT`: the game minute that round runs at, by which the loads whose pickup closes are
 * given up as it opens ("closes") and the tenders that lapse as it opens are back on the board (a bid on such a load
 * is marked offBoard: the board does not show the load to this company until the tender has lapsed); by default the first
 * round minute after now (standing.ts roundT). On a round's own tick before that round runs (the board's index then
 * holds the round's freight), pass the tick itself: the answer is then the loop's bids for the truck in that round, the
 * same loads at the same rates in the same order, unless `mayBeSkipped` and the loop's draw passes the truck over. The
 * loads read are those ready by the round's day (windows.ts readyToday at roundT). Null for a company the limits do not
 * bind (limitsOn: its prices draw noise, which this does not), or a truck not of the company.
 * dispatcher.limits.record (the director's ruling 5 of 2026-12-11, rule 5): an idle truck is read with its clocks at the
 * round's minute (clocksAt: its hours with no load, the reach, the floor's ease, the days away and the rent week); a truck
 * on a job is read as it stands, since its free time runs from now.
 */
export function dispatcherWouldBid(w: World, c: Company, truck: Truck, roundAt: number = roundT(w, w.round + 1)): DispatcherWouldBid | null {
  if (!limitsOn(w, c) || truck.companyId !== c.id) return null;
  const at = answerClocks(w, c, truck, roundAt);
  return at ? heldPass(at.w, () => wouldBidOn(at.w, c, at.truck, roundAt, w)) : heldPass(w, () => wouldBidOn(w, c, truck, roundAt, w));
}

/**
 * For truckSits.ts whySits: whether the bid loop, reading the truck as it reads it for a round (readTruck, the loop's own
 * tests: the board on `at`'s view and day, its pickups given up by `at.closeT` where that is given, the truck's reach, the
 * home rules, the region, the price and the own-carrier floor at the ask), would bid on any load at its ordinary floor (a
 * bid not by the backhaul rule; where board.refuseOverCeiling is off, one over the load's ceiling counts). The loop bids
 * on the loads the backhaul rule takes only where it has no such bid. Reads the world and the truck given (a reader
 * passes its own view of them), and reads the truck as if no hand bid were in for it (the round's loop passes over a
 * truck with one, BidSkip "handBid"); the bids the rule makes for the company's other trucks are not read.
 */
export function loopBidsOrdinary(w: World, c: Company, truck: Truck, at: { view: RoundView; closeT: number | null; day: number }): boolean {
  return heldPass(w, () => {
    const ctx = bidCtx(w, c, indexOpenLoads(w, at.day), at.closeT !== null ? { view: at.view, closeT: at.closeT } : undefined);
    if (typeof ctx === "string") return false;
    const r = readTruck(w, c, ctx, truck, undefined, null);
    return r.skip === null && r.candidates.some((x) => x.bid.backhaul === undefined);
  });
}

/**
 * The view an answer for the game minute `at` reads a truck through (dispatcherWouldBid, board.ts dispatcherWouldBook and
 * truckSits.ts's readers): clocksAt's, for a company dispatcher.limits.record binds (recordOn); null for any other
 * company, and where clocksAt gives none (a truck not idle or holding its next load, or `at` not after now).
 */
export function answerClocks(w: World, c: Company, truck: Truck, at: number): { w: World; truck: Truck } | null {
  return recordOn(w, c) ? clocksAt(w, c, truck, at) : null;
}

/**
 * dispatcherWouldBid's answer on the world given (the world itself, or clocksAt's view of it); `base`, the world itself.
 * dispatcher.backhaul: where the truck would bid on a load by the rule, the bids the rule would make for the company's
 * trucks before it in the loop's order count against the rule's cash bound (BidCtx riskFd), each of those trucks read as
 * this reads the truck (its clocks at the round's minute where clocksAt gives them), none passed over by a draw.
 */
function wouldBidOn(w: World, c: Company, truck: Truck, roundAt: number, base: World): DispatcherWouldBid {
  const view: RoundView = { round: w.round + 1, lapseT: roundAt };
  const empty = (skip: BidSkip, mayBeSkipped = false): DispatcherWouldBid => ({ round: view.round, roundT: roundAt, skip, mayBeSkipped, reachMi: 0, bids: [], wont: new Map() });
  const ctx = bidCtx(w, c, indexOpenLoads(w, dayOf(roundAt, w.cfg)), { view, closeT: roundAt });
  if (typeof ctx === "string") return empty(ctx);
  const mayBeSkipped = ctx.team.coverage < 1;
  const hand = new Set(w.manualBids.keys());
  const n = w.cfg.board.maxBidsPerTruckPerRound;
  let r = readTruck(w, c, ctx, truck, hand, null);
  if (r.skip === null && r.candidates.slice(0, n).some((x) => x.bid.backhaul !== undefined)) {
    let risk = 0;
    for (const t of base.trucksByCompany.get(c.id)!) {
      if (t.id === truck.id) break;
      const v = answerClocks(base, c, t, roundAt);
      ctx.riskFd = risk;
      const e = readTruck(v ? v.w : base, c, ctx, v ? v.truck : t, hand, null);
      let most = 0;
      if (e.skip === null) for (const x of e.candidates.slice(0, n)) most = Math.max(most, backhaulRiskFd(x.bid.backhaul));
      risk += most;
    }
    if (risk > 0) {
      ctx.riskFd = risk;
      r = readTruck(w, c, ctx, truck, hand, null);
    }
  }
  if (r.skip !== null) return empty(r.skip, mayBeSkipped);
  const bids = r.candidates.slice(0, w.cfg.board.maxBidsPerTruckPerRound).map((x, rank): WouldBid => {
    const l = w.loads.get(x.bid.loadId)!;
    const bid: WouldBid = { loadId: x.bid.loadId, rate: x.bid.rate, rank, dhMi: x.dhMi, breakEven: x.breakEven, floor: x.least, profitFd: pricedAt(w, truck, x.bid.rate, x.breakEven, x.miles, l).profitFd };
    if (x.wait > 0) bid.readyWaitPerMile = x.wait; // dispatcher.limits.readyWaitFloor
    if (x.bid.backhaul) bid.backhaul = x.bid.backhaul; // dispatcher.backhaul
    if (x.laneFloor) bid.laneFloor = true; // brokerage.bidAtLaneFloor
    // A tender to another carrier that lapses as the round opens: the loop bids on the load, and the board does not show
    // it to this company until then.
    if (l.tenderedTo !== 0 && l.tenderedTo !== c.id) bid.offBoard = true;
    if (ctx.first) {
      bid.bookNow = l.bookNow;
      if (x.raised) bid.raisedToBookNow = true;
    }
    return bid;
  });
  return { round: view.round, roundT: roundAt, skip: null, mayBeSkipped, reachMi: r.reach, bids, wont: r.wont! };
}

/**
 * Job C's cause for an idle truck's round with no bid (dispatcherLimits.ts NoBidCause), over the loads in its reach and
 * why each got none (readTruck's `wont`): the stage the nearest load reached, deepest first: the price (the floor, with
 * the load that came nearest: the least gap between the floor and the most it could bid per mile; or no bid order
 * covers it, its ask over the ceiling, the own-carrier floor), the home region, the pickup or the delivery it can't make,
 * the home rule, not the dispatcher's to take that round (which, the commonest first); nothing in reach.
 */
function noBidCause(w: World, wont: ReadonlyMap<number, NoBidWhy>): NoBidCause {
  const loads = wont.size;
  if (loads === 0) return { cause: "nothing", loads };
  let near: { loadId: number; mostRate: number; floorRate: number } | null = null;
  const count = new Map<string, number>();
  for (const [loadId, why] of wont) {
    count.set(why.kind, (count.get(why.kind) ?? 0) + 1);
    if (why.kind === "floor" && (!near || why.floorRate - why.mostRate < near.floorRate - near.mostRate || (why.floorRate - why.mostRate === near.floorRate - near.mostRate && loadId < near.loadId))) near = { loadId, mostRate: why.mostRate, floorRate: why.floorRate };
  }
  if (near) {
    const l = w.loads.get(near.loadId);
    return { cause: "floor", loads, n: count.get("floor")!, loadId: near.loadId, mostRate: near.mostRate, floorRate: near.floorRate, ...(l ? laneOf(l) : {}) };
  }
  for (const k of ["order", "overCeiling", "ownFloor", "region", "cantMake", "home"] as const) {
    const n = count.get(k);
    if (n) return { cause: k, loads, n };
  }
  const which = new Map<NotDispatchers, number>();
  for (const why of wont.values()) if (why.kind === "notDispatchers") which.set(why.why, (which.get(why.why) ?? 0) + 1);
  if (which.size > 0) {
    const list = [...which].map(([why, n]) => ({ why, n })).sort((a, b) => b.n - a.n || (a.why < b.why ? -1 : 1));
    return { cause: "notDispatchers", loads, n: list.reduce((s, x) => s + x.n, 0), which: list };
  }
  return { cause: "closes", loads, n: count.get("closes") ?? 0 };
}

/** A bid order's price rule as an entry keeps it (dispatcherLimits.ts JudgedPrice). */
const priceOf = (o: Extract<StandingOrder, { kind: "bid" }>): JudgedPrice => ({ mode: o.price.mode, pct: o.price.pct });

/**
 * dispatcher.limits.record (ruling 5 rule 2): what a bid-loop entry for the truck was judged against (dispatcherLimits.ts
 * Judged): the reach read (`reach`; null for a truck the loop passed over before its reach was read, which is then read
 * here as the loop reads it), the owner's figure (the bid orders' largest, read at most reach.capMi), the truck's hours
 * with no load, the floor's margin as `desperate` left it, the price rule of `by`, and the plan ahead. Reads only.
 */
function judgedOf(w: World, company: Company, ctx: BidCtx, truck: Truck, plan: Plan, desperate: number, reach: number | null, by: Extract<StandingOrder, { kind: "bid" }>): Judged {
  let mi = reach;
  if (mi === null) {
    const mult = reachMult(w, company, truck);
    mi = mult === 1 ? ctx.maxDh : reachMi(w, ctx.maxDh, mult);
  }
  const out: Judged = { reachMi: mi, ownerMi: ctx.maxDh, noLoadHours: noLoadFor(w, truck)?.hours ?? 0, floorPct: (ctx.floor?.breakEvenPlusPct ?? 0) * (1 - desperate), price: priceOf(by) };
  if (plan.ahead) {
    out.ahead = true;
    out.freeT = plan.startT;
  }
  return out;
}

/**
 * dispatcher.limits.record (ruling 5 rule 2): the load a no-bid entry names for a cause other than the floor
 * (dispatcherLimits.ts NamedLoad): of the loads in `wont` held at the cause's stage, the one whose pickup is nearest the
 * truck as planned (`at`; the scan's estimate, placeMiles; the lowest id on a tie); for "notDispatchers" with loads held for
 * local carriers, the one that opens to the company soonest (its localUntilRound, then the nearest), with the minute of the
 * round it opens at. Null when no load is held at the cause's stage ("nothing", "skipped"). Reads only.
 */
function namedLoad(w: World, at: Truck, wont: ReadonlyMap<number, NoBidWhy>, cause: NoBidCause): NamedLoad | null {
  const local = cause.cause === "notDispatchers" && cause.which.some((x) => x.why === "local");
  const stage = (why: NoBidWhy): boolean => {
    if (cause.cause === "notDispatchers") return why.kind === "notDispatchers" && (!local || why.why === "local");
    if (cause.cause === "closes") return why.kind === "closes";
    return why.kind === cause.cause;
  };
  let best: { load: Load; opens: number; mi: number } | null = null;
  for (const [id, why] of wont) {
    if (!stage(why)) continue;
    const load = w.loads.get(id);
    if (!load) continue;
    const opens = local ? load.localUntilRound : 0;
    const mi = placeMiles(w, at.place, load.originPlace);
    if (!best || opens < best.opens || (opens === best.opens && (mi < best.mi || (mi === best.mi && load.id < best.load.id)))) best = { load, opens, mi };
  }
  if (!best) return null;
  const out: NamedLoad = { loadId: best.load.id, ...laneOf(best.load) };
  if (local) out.opensT = roundT(w, best.load.localUntilRound + 1); // held through that round (contracts.ts mayTakeWhy)
  return out;
}

/**
 * dispatcher.limits.record (ruling 5 rule 5): the world as an answer for the game minute `at` reads an idle truck that
 * stays idle where it stands until then. The clock is `at`, so the truck's hours with no load (noLoadFor), its reach
 * (reachMult), the floor's ease (desperation) and its days off read as they will stand then. Each seated driver's days out
 * are moved on by the day's ends between now and `at` as labor.ts dailyDrivers moves them: back to 0 for a truck standing
 * at home (labor.ts standingAtHome), one more a day away; a driver with days off set is left as is. Where a lease week
 * closes between, the week's lessor shares paid are 0, as capacity.ts chargeMinimumRent leaves them, so the rent credit
 * reads the week `at` falls in. A round at a midnight runs before that day's end (step.ts stepHour), so a day's end at
 * `at` itself is not counted. A view over the world: it draws nothing and writes nothing to the world. Null for a truck
 * not idle or holding its next load, and for a minute not after now (the world as it stands is that minute's).
 */
export function clocksAt(w: World, c: Company, truck: Truck, at: number): { w: World; truck: Truck } | null {
  if (truck.status !== "idle" || truck.nextLoadId !== undefined || !(at > w.t)) return null;
  const day = w.cfg.time.gameMinutesPerDay;
  const nights = Math.floor((at - 1) / day) - Math.floor(w.t / day);
  const props: PropertyDescriptorMap = { t: { value: at } };
  let t = truck;
  if (nights > 0) {
    const home = standingAtHome(w, c, truck);
    let staff: World["staff"] | null = null;
    for (const id of [truck.driverId, truck.coDriverId]) {
      const d = id > 0 ? w.staff[id - 1] : undefined;
      if (!d || d.status !== "employed" || d.kind !== "driver" || d.homeUntilDay !== null) continue;
      staff ??= [...w.staff];
      staff[id - 1] = { ...d, awayDays: home ? 0 : d.awayDays + nights };
    }
    if (staff) props.staff = { value: staff };
    if (w.cfg.freeEntry.leases.enabled && rentWeekOfT(w, at - 1) > rentWeekOfT(w, w.t) && truck.leaseShareWeekFd !== 0) {
      t = { ...truck, leaseShareWeekFd: 0 };
      const trucks = [...w.trucks];
      trucks[truck.id - 1] = t;
      props.trucks = { value: trucks };
    }
  }
  return { w: Object.create(w, props) as World, truck: t };
}

/**
 * The hours a truck would wait at a closed first-come dock on this load (docks.ts), as a dispatch
 * team plans it: to the pickup at the nominal pace, the shipper's hours, loading, the legal transit,
 * then the receiver's hours. Appointment freight is booked into a slot and adds none. A skilled team
 * prices the wait at the routing time value; an untrained one barely sees it (the skill edge). FD.
 */
export function dockWaitCost(w: World, truck: Truck, load: Load, dh: number, team: DispatchProfile, startT: number = w.t): number {
  return dockWaitAt(w, load, team, startT + (dh / w.cfg.hos.avgMph) * MINUTES_PER_HOUR); // from now, or when a truck planned ahead is free
}

/** dockWaitCost for a truck at the shipper at `atPickup`. */
function dockWaitAt(w: World, load: Load, team: DispatchProfile, atPickup: number): number {
  const k = w.cfg.docks;
  if (!k.enabled || team.skill <= 0) return 0;
  if (dockRule(w, load) === "appointment") return 0;
  const shipper = dockHoursAt(w, load, "pickup");
  const receiver = dockHoursAt(w, load, "delivery");
  if (!shipper && !receiver) return 0; // both docks run around the clock
  const pickupWait = shipper ? nextOpen(w, atPickup, shipper) - atPickup : 0;
  const perDay = w.cfg.hos.drivingHoursPerDay;
  const fullDays = Math.max(0, Math.ceil(load.routeHours / perDay) - 1);
  const transitMin = (fullDays * w.cfg.hos.dutyDayHours + (load.routeHours - fullDays * perDay)) * MINUTES_PER_HOUR;
  const atDrop = atPickup + pickupWait + w.cfg.dwell.loadMinutes[1] + transitMin;
  const dropWait = receiver ? nextOpen(w, atDrop, receiver) - atDrop : 0;
  return ((pickupWait + dropWait) / MINUTES_PER_HOUR) * w.cfg.roads.routing.timeValueFdPerHour * team.skill;
}

/**
 * The director's ruling 1 rule 5 and ruling 4: what the waits at a load cost a truck that sets out at `fromT` and runs
 * `dh` empty miles at the nominal pace, priced as dockWaitCost prices a dock wait (the routing time value times the
 * team's skill; nothing for a team with none): the hours from its arrival at the shipper to the load's ready time, then
 * dockWaitCost's waits at both docks counted from the later of the two. FD.
 */
export function pickupWaitCost(w: World, load: Load, dh: number, team: DispatchProfile, fromT: number): number {
  if (team.skill <= 0) return 0;
  const arrive = fromT + (dh / w.cfg.hos.avgMph) * MINUTES_PER_HOUR;
  const atPickup = Math.max(arrive, load.readyT ?? arrive);
  return ((atPickup - arrive) / MINUTES_PER_HOUR) * w.cfg.roads.routing.timeValueFdPerHour * team.skill + dockWaitAt(w, load, team, atPickup);
}

/**
 * The waits a dispatcher's ranking counts against a load for a planned truck (the bid loop's and the Book-now look's):
 * with `readyWait` (an idle truck with dispatcher.limits.readyAheadDays over 0, or a truck planned from its usual free
 * time, windows.planFromUsual), pickupWaitCost from the plan's usual free time, or its start; otherwise dockWaitCost from
 * the plan's start, as before.
 */
export function planWaitCost(w: World, at: Truck, load: Load, dh: number, team: DispatchProfile, plan: Plan, readyWait: boolean): number {
  if (!readyWait) return dockWaitCost(w, at, load, dh, team, plan.startT);
  return pickupWaitCost(w, load, dh, team, plan.usualT ?? plan.startT);
}

/**
 * dispatcher.limits.readyWaitFloor (the producer's amendment to the director's ruling 1 rule 5; a company the limits bind,
 * readyWaitFloorOn): what a load ready on a later day must clear over the truck's floor, FD per loaded mile. For a load
 * whose ready time falls on a later game day than `readDay`, the hours from the truck's arrival at the shipper (setting
 * out at `fromT`, `dh` empty miles at the nominal pace) to the ready time, priced as pickupWaitCost prices them (its first
 * term: the routing time value times the team's skill; not the docks' own waits), over the load's loaded miles. 0 with
 * the switch off, for any other company, for a load ready on `readDay` or before (or with no ready time), where the truck
 * arrives after the ready time, and for a team with no skill. The one figure the look (board.ts lookPick), the bid loop
 * (priceLoad's least) and the readers (truckSits.ts) add.
 */
export function readyWaitPerMile(w: World, c: Company, load: Load, dh: number, team: DispatchProfile, fromT: number, readDay: number): number {
  if (!readyWaitFloorOn(w, c) || load.readyT === undefined || !(load.miles > 0) || team.skill <= 0) return 0;
  if (dayOf(load.readyT, w.cfg) <= readDay) return 0;
  const arrive = fromT + (dh / w.cfg.hos.avgMph) * MINUTES_PER_HOUR;
  if (load.readyT <= arrive) return 0;
  return (((load.readyT - arrive) / MINUTES_PER_HOUR) * w.cfg.roads.routing.timeValueFdPerHour * team.skill) / load.miles;
}

/**
 * readyWaitPerMile for a truck on its plan (windows.ts dispatchPlan), as the bid loop and the look read it: an idle truck
 * from now, the day read being `readDay` (the day the look or the round reads); a truck planned from its usual free time
 * (windows.planFromUsual) from that time, the day read being that time's day. 0 for a truck planned ahead without a usual
 * free time, whose wait for a ready time is not counted (planWaitCost counts the docks' waits only).
 */
export function planReadyWait(w: World, c: Company, load: Load, dh: number, team: DispatchProfile, plan: Plan, readDay: number): number {
  if (!plan.ahead) return readyWaitPerMile(w, c, load, dh, team, plan.startT, readDay);
  if (plan.usualT === undefined) return 0;
  return readyWaitPerMile(w, c, load, dh, team, plan.usualT, dayOf(plan.usualT, w.cfg));
}

/** A dispatch team's read of a load's break-even for this truck: the true figure, off by their noise. */
export function estimateBreakEven(w: World, truck: Truck, load: Load, dh: number, fuel: number, team: DispatchProfile): number {
  // Price in the empty run out of the destination, so a cheap load into a dead market isn't worth taking —
  // as much of it as this dispatcher knows to, and as far ahead on the season as they can see.
  const reloadMi = expectedReloadDeadheadMi(w, load.dest, load.equipment, team.foresightDays);
  // Tolls on the way to the pickup and on the load's own route are part of the cost of the load.
  const tolls = placeToll(w, truck.place, load.originPlace) + load.routeTollFd;
  // The climb's fuel (roads.terrain), read off the lane: a mountain load costs more to haul.
  const tr = w.cfg.roads.terrain;
  const lane = w.net.lanes[load.laneId];
  const climbFd = tr.enabled && lane ? tr.fuelGalPerClimbM * lane.climbM * fuel : 0;
  const trueBreakEven = breakEvenPerMile(w.cfg, truck, fuel, load.miles, dh + team.reloadWeight * reloadMi, tolls + climbFd);
  // Their read of their own costs is off by a few percent, more for an inexperienced dispatcher.
  const z = (w.rng.dispatch.next() + w.rng.dispatch.next() + w.rng.dispatch.next() - 1.5) * 2;
  return trueBreakEven * (1 + team.noise * z);
}

/**
 * What a destination is worth beyond this load, to a team that looks a few loads
 * ahead: a market whose load-to-truck ratio beats the national average promises
 * better loads next, discounted per load out.
 */
export function lookaheadValue(w: World, team: DispatchProfile, dest: number, eq: Equipment): number {
  const e = EQUIPMENT.indexOf(eq);
  const edge = (w.reloadIndex[dest * EQUIPMENT.length + e] ?? 1) / Math.max(0.01, w.reloadMean[e] ?? 1) - 1;
  let value = 0;
  let weight = 1;
  for (let i = 0; i < team.lookaheadLoads; i++) {
    weight *= w.cfg.board.lookaheadDiscount;
    value += weight * edge * w.cfg.board.lookaheadFdPerRatio;
  }
  return value;
}

/** A hub's reload index for a trailer (World.reloadIndex: its live load-to-truck ratio), 1 where none is kept. */
const reloadIndexOf = (w: World, hub: number, eq: Load["equipment"]): number => w.reloadIndex[hub * EQUIPMENT.length + EQUIPMENT.indexOf(eq)] ?? 1;

/**
 * Whether a load ends in a better market than it starts in: its destination's reload index for the load's trailer at least
 * bookNow.desperation.betterBy times its origin's, the test floorRate reads. Reads only.
 */
export function endsBetter(w: World, load: Pick<Load, "origin" | "dest" | "equipment">): boolean {
  return reloadIndexOf(w, load.dest, load.equipment) >= reloadIndexOf(w, load.origin, load.equipment) * w.cfg.bookNow.desperation.betterBy;
}

const GRADE_RANK: Record<ReloadGrade, number> = { poor: 0, fair: 1, good: 2 };

/**
 * For the page: whether a load is a headhaul, a backhaul or neither, from the reload words of its two markets for its
 * trailer (freight.ts reloadGrade: good, fair or poor): "backhaul" when its destination's word is better than its origin's,
 * "headhaul" when it is worse, else "neither". So the mark agrees with the reload word a screen shows for the destination
 * (a backhaul never ends at poor, a headhaul never at good), and a load between two markets of the same word carries
 * none, whatever their indexes. Reads only.
 */
export function loadHaul(w: World, load: Pick<Load, "origin" | "dest" | "equipment">): "headhaul" | "backhaul" | "neither" {
  const from = GRADE_RANK[reloadGrade(w, load.origin, load.equipment)];
  const to = GRADE_RANK[reloadGrade(w, load.dest, load.equipment)];
  return to > from ? "backhaul" : to < from ? "headhaul" : "neither";
}

/**
 * The least a truck will take on this load: its floor, relaxed by desperation, and
 * below break-even when a desperate truck can reach a better market on it, by `below` × desperation at most
 * (bookNow.desperation.belowBreakEven; dispatcher.limits: dispatcherLimits.ts cheapOutBelow for a human company).
 */
export function floorRate(w: World, load: Load, breakEven: number, floor: Extract<StandingOrder, { kind: "floor" }> | undefined, desperate: number, below: number = w.cfg.bookNow.desperation.belowBreakEven): number {
  const better = endsBetter(w, load);
  const margin = (floor?.breakEvenPlusPct ?? 0) * (1 - desperate) - (better ? below * desperate : 0);
  return breakEven * (1 + margin);
}

/**
 * dispatcher.backhaul, for the look (board.ts lookPick): the reach the round's bid loop reads for the truck (readTruck's:
 * the company's bid orders' empty miles, each read at most reach.capMi, widened by dispatcher.limits.reach), and whether
 * one of its bid orders covers a load `dh` empty miles from its pickup (orderCovers). Null for a company with no bid order.
 */
export function bidReachOf(w: World, company: Company, truck: Truck): { reachMi: number; covers: (load: Load, dh: number) => boolean } | null {
  const bidOrders = company.orders.filter((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid");
  if (bidOrders.length === 0) return null;
  const capMi = orderEmptyMi(w, company, Infinity);
  const maxDh = Math.max(...bidOrders.map((o) => Math.min(o.maxDeadheadMi, capMi)));
  const mult = reachMult(w, company, truck);
  return { reachMi: mult === 1 ? maxDh : reachMi(w, maxDh, mult), covers: (load, dh) => bidOrders.some((o) => orderCovers(w, o, load, dh, mult, capMi)) };
}

/**
 * Whether a bid order covers a load for a truck `dh` empty miles from its pickup: its trailers, its origin hubs, its empty
 * miles (read at most reach.capMi, `capMi`: dispatcherLimits.ts orderEmptyMi; Infinity otherwise; widened by
 * dispatcher.limits.reach's `reachMultiple`, exactly the order's figure at 1) and its least ceiling a mile.
 */
function orderCovers(w: World, o: Extract<StandingOrder, { kind: "bid" }>, load: Load, dh: number, reachMultiple: number, capMi: number): boolean {
  if (o.equipment && !o.equipment.includes(load.equipment)) return false;
  if (o.originHubs && !o.originHubs.includes(w.net.hubs[load.origin]!.id)) return false;
  const ownMi = Math.min(o.maxDeadheadMi, capMi);
  if (dh > (reachMultiple === 1 ? ownMi : reachMi(w, ownMi, reachMultiple))) return false;
  return o.minCeilingPerMile === undefined || load.ceiling >= o.minCeilingPerMile;
}

/**
 * A bid order's ask on a load, priced on `breakEven`: a counter above the book-now (else the dispatcher just books), up to
 * the ceiling, or past it when the market is that hot, taken only if nobody offers within. Weak broker paper costs more
 * to haul for (credit.ts): the ask carries the premium.
 */
function orderAsk(w: World, o: Extract<StandingOrder, { kind: "bid" }>, load: Load, breakEven: number): number {
  return (
    (o.price.mode === "ceilingPct"
      ? load.ceiling * o.price.pct
      : o.price.mode === "clearsNear"
        ? Math.max(breakEven, clearsNear(w, load) * (1 + o.price.pct)) // R1's anchor, break-even the floor
        : breakEven * (1 + o.price.pct)) * (1 + loadCreditPremium(w, load.brokerId))
  );
}

function priceLoad(
  w: World,
  truck: Truck,
  load: Load,
  dh: number,
  fuel: number,
  bidOrders: Extract<StandingOrder, { kind: "bid" }>[],
  floor: Extract<StandingOrder, { kind: "floor" }> | undefined,
  team: DispatchProfile,
  desperate = 0,
  cardBreakEven?: number,
  below?: number,
  reachMultiple = 1,
  capMi = Infinity,
  atLeastBookNow = false,
  waitPerMile = 0,
  cashBe?: number,
): { rate: number; breakEven: number; least: number; order: Extract<StandingOrder, { kind: "bid" }>; atFloor: boolean; raised: boolean } | null {
  // dispatcher.limits (a human company): the card's break-even, read by the caller, and its cheap way out; off, the noisy read.
  const card = cardBreakEven ?? estimateBreakEven(w, truck, load, dh, fuel, team);
  // dispatcher.limits.cashFloor: a truck on the cash basis prices on the load's cash cost (`cashBe`, read by the caller).
  const breakEven = cashBe ?? card;
  // dispatcher.limits.readyWaitFloor: the least raised by the wait for a load ready on a later day (readyWaitPerMile).
  const least = basisFloor(w, load, card, cashBe, floor, desperate, below) + waitPerMile;
  for (const o of bidOrders) {
    if (!orderCovers(w, o, load, dh, reachMultiple, capMi)) continue;
    const ask = orderAsk(w, o, load, breakEven);
    // A desperate truck asks less: down toward what it will accept.
    const eased = ask * (1 - desperate * 0.5) + least * desperate * 0.5;
    const plain = Math.max(least, Math.min(eased, hardCap(w, load)));
    // dispatcher.limits.bookNowFirst (ruling 1 rule 1): the ask after the easing is at least the load's Book now, which is
    // never over the ceiling, so the poster's cap never takes it back under.
    const asked = atLeastBookNow && eased < load.bookNow ? Math.max(least, Math.min(load.bookNow, hardCap(w, load))) : plain;
    const rate = clearsAt(w, load, truck.companyId, asked); // brokerage.tenderWalk: its own brokerage's load at no more than its ceiling as tendered
    if (!(rate > 0)) continue; // nobody hauls for nothing
    if (rate < least) continue;
    if (w.cfg.board.refuseOverCeiling && rate > load.ceiling + 1e-9) continue; // R17: a floor above the ceiling means no bid
    return { rate, breakEven, least, order: o, atFloor: rate === least, raised: rate > plain };
  }
  return null;
}

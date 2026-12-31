import { clearsAt, ownLoadBlock } from "./brokerage.js";
import { dayOf } from "./clock.js";
import { cheapOutBelow, limitsOn, MANUAL_BID_MAX_DEADHEAD_MI, reachLimit, readersFloorOn, readyAheadDaysOf } from "./dispatcherLimits.js";
import { fuelPrice, ownerDrawFd } from "./economics.js";
import { clearsNear } from "./freight.js";
import { dispatchProfile, type DispatchProfile } from "./labor.js";
import { companyAccount } from "./ledger.js";
import { answerClocks, backhaulFloorOf, backhaulOn, basisFloor, cashBreakEven, cashFloorOn, desperation, desperationAt, dispatcherMayTake, homePlan, homeTakes, loopBidsOrdinary, nextRoundView, ordersWaitForHand, profitAt, readyWaitPerMile, scanMarkets, trueBreakEven, vetAllowed, type HomePlan } from "./standingOrders.js";
import type { RoundView } from "./contracts.js";
import { emptyRunCost } from "./trips.js";
import type { Company, Load, StandingOrder, Truck } from "./types.js";
import { canMake, dispatchPlan, freeOf, windowsOn, type Free } from "./windows.js";
import { emptyMiles, hubMiles, placeLegMiles, placeMiles, placeOfHub, placeToll, roadMilesOn, type World } from "./world.js";
import { homeMiles, placeEndsInRegion } from "./region.js";
import { truckWeight } from "./workingTrucks.js";

/**
 * A truck that sits (dispatcher.limits.repositionPays, and the page's selectors for a truck that sits): which loads pay a
 * truck where it stands or would stand, where the dispatcher's empty move goes by them, what a load takes home, and why
 * a truck sits.
 */

/** A company's dispatch team as its sealed bids read it (standingOrders.ts bidsFromStandingOrders). */
export function teamOf(w: World, c: Company): DispatchProfile {
  return dispatchProfile(w, c, (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "parked" && t.status !== "listed").length);
}

/**
 * The truck's home rules (standingOrders.ts homePlan) as the bid loop reads them for it now, on its own plan (windows.ts
 * dispatchPlan): an idle truck where it stands from this minute; a truck on a job as it will stand when free (its days
 * away counted to when it is free, and home judged at the market it will be free in); a truck with no plan where it
 * stands, from when it is free (freeOf).
 */
export function homePlanNow(w: World, c: Company, truck: Truck): HomePlan {
  // The bid loop's own plan (windows.ts dispatchPlan): a truck on a job as it will stand when free, its market judging
  // whether it is home; with no plan (not free within the plan's hours, holding its next load), where it stands.
  const plan = dispatchPlan(w, truck);
  return homePlan(w, c, truck, plan ?? { at: truck, startT: truck.status === "idle" ? w.t : freeOf(w, truck).run.t });
}

/** No home rule: every load passes it. */
export const NO_HOME_RULE: HomePlan = { homewardOnly: false, none: false };

/**
 * Whether the home rules let the dispatcher take a load for a truck standing at `fromHub`, as the bid path applies them:
 * nothing under `none`; under `homewardOnly`, only a load toward home judged from that hub (standingOrders.ts homeTakes:
 * homewardFrom, or in the lead days with labor.homeRun.leadNoFarther, no farther from home than that hub).
 */
export function homeAllows(w: World, c: Company, home: HomePlan, fromHub: number, load: Load): boolean {
  if (home.none) return false;
  return homeTakes(w, c, home, fromHub, load);
}

/**
 * A load the company's dispatcher could take today for this truck, as it would stand at `fromHub`: open, ready today, for
 * its trailer; its pickup not closing by the next round's minute (the round gives such a load up as it opens); one the
 * dispatcher may take at the next round (standingOrders.ts dispatcherMayTake, the bid path's own test, read for the next
 * round: mayTake with that round's local-first window, a tender to another carrier read as it stands, not its
 * own brokerage's, the vetting tier, the broker's credit, a hot load's window, tracking); one the truck's home rules let
 * it take from `fromHub` (homeAllows: `home`, by default the truck's plan now, homePlanNow); not refused by the
 * own-brokerage floor at its ceiling (brokerage.ts ownLoadBlock); with delivery windows on, one whose pickup and deadline
 * the truck makes (windows.ts canMake) from `free` (where it would be free; by default where it stands now); and with the
 * limits on, ending inside the home region or nearer home (region.ts placeEndsInRegion, on towns: from `fromPlace` to the
 * delivery town) unless `anyRegion`. `allowed`: the company's vetting tiers (vetAllowed), and `home` its plan, each read
 * once for a pass over many loads. `fromPlace`: the town the run starts from; by default the town the truck stands in
 * when `fromHub` is the market it stands under, else that hub's own place. `at`: the round and minute it is read for
 * (SitsAt; the next round by default): "ready today" is ready by its day, and for an idle truck of a company
 * dispatcher.limits.readyAheadDays binds, by that many days past it (the loop's and the look's idleAhead); with
 * dispatcher.limits.record on for the company, an idle truck is read with its clocks at `at.t` (sitsView), and `home`
 * and `free`, when not given, are read there too.
 */
export function takeable(w: World, c: Company, truck: Truck, load: Load, fromHub: number, anyRegion = false, free?: Free, allowed?: readonly boolean[], home?: HomePlan, fromPlace?: number, at: SitsAt = sitsAtNextRound(w)): boolean {
  const v = sitsView(w, c, truck, at);
  const place = fromPlace ?? (fromHub === truck.hub ? truck.place : placeOfHub(fromHub));
  return takeableOn(v.w, c, v.truck, load, fromHub, anyRegion, free, allowed ?? vetAllowed(v.w, c), home ?? homePlanNow(v.w, c, v.truck), place, at);
}

/** takeable on a world and truck already read for `at` (sitsView). */
function takeableOn(w: World, c: Company, truck: Truck, load: Load, fromHub: number, anyRegion: boolean, free: Free | undefined, allowed: readonly boolean[], home: HomePlan, fromPlace: number, at: SitsAt): boolean {
  return readyBy(w, load, readyDayOf(w, c, truck, at)) && takeableAnyDay(w, c, truck, load, fromHub, fromPlace, anyRegion, free, allowed, home, at.view, at.closeT);
}

/**
 * The round the selectors read the board for: its local-first window, with a tender to another carrier read as it
 * stands (`view`, contracts.ts mayTakeWhy), the minute by which a load's closing pickup is given up (`closeT`, null for none), and the
 * day a load must be ready by (`day`).
 */
export interface SitsAt {
  view: RoundView;
  closeT: number | null;
  day: number;
  /**
   * The game minute an idle truck's clocks are read at, as the answers read them (standingOrders.ts answerClocks: with
   * dispatcher.limits.record on for the company, clocksAt's hours with no load, reach, floor's ease, days away and rent
   * week at that minute). Absent, or not after now: the clocks as they stand.
   */
  t?: number;
}

/**
 * The page's reading (the selectors' default): the next bidding round, as the bid loop will read the board then
 * (standingOrders.ts dispatcherWouldBid's default): its local-first window, the loads whose pickup closes by its minute
 * given up, the loads ready by its day, and an idle truck's clocks at its minute (`t`, as dispatcherWouldBid reads them).
 * One difference from the loop: a load tendered to another carrier is not read as open, though the tender lapse as the
 * round opens (dispatcherWouldBid marks such a bid offBoard).
 */
export function sitsAtNextRound(w: World): SitsAt {
  const next = nextRoundView(w);
  const closeT = next.lapseT ?? w.t;
  // A tender to another carrier is read as it stands (lapseT null): the board does not show that load to this company
  // until the tender has lapsed, so no selector names or counts it before then.
  return { view: { round: next.round, lapseT: null }, closeT, day: dayOf(closeT, w.cfg), t: closeT };
}

/**
 * sitsAtNextRound's board with the truck's clocks as they stand now (no `t`): the figures a page gives for the present
 * (the floor's ease, the reach and the days away now) beside the next round's board.
 */
export function sitsNow(w: World): SitsAt {
  const { view, closeT, day } = sitsAtNextRound(w);
  return { view, closeT, day };
}

/**
 * The world and truck a reading for `at` takes: for a company dispatcher.limits.record binds and `at.t` after now, an
 * idle truck's clocks at that minute (standingOrders.ts answerClocks, the answers' own view); else the world and truck as
 * they stand.
 */
export function sitsView(w: World, c: Company, truck: Truck, at: SitsAt): { w: World; truck: Truck } {
  return (at.t !== undefined ? answerClocks(w, c, truck, at.t) : null) ?? { w, truck };
}

/**
 * The last ready day a reading takes for the truck: `at.day`, and for an idle truck of a company
 * dispatcher.limits.readyAheadDays binds (readyAheadDaysOf), that many days past it, as the bid loop and the look read an
 * idle truck's loads (windows.ts planLoads's idleAhead).
 */
function readyDayOf(w: World, c: Company, truck: Truck, at: SitsAt): number {
  return truck.status === "idle" ? at.day + readyAheadDaysOf(w, c) : at.day;
}

/**
 * The round in hand (w.round) at the clock's day, with no tender lapsing and no pickup given up: the reading the
 * reposition rule (board.ts repositionPaid) has always taken, at the round's own minute after the round has run.
 */
export function sitsAtRoundInHand(w: World): SitsAt {
  return { view: { round: w.round, lapseT: null }, closeT: null, day: dayOf(w.t, w.cfg) };
}

/** A load ready by `day` (delivery windows' readyT; any load with windows off). */
function readyBy(w: World, load: Load, day: number): boolean {
  return load.readyT === undefined || !windowsOn(w) || dayOf(load.readyT, w.cfg) <= day;
}

/**
 * takeable without its ready-today test: what the dispatcher could take on the load's ready day. `view`: the round it is
 * read for (the next one: its local-first window, a tender to another carrier read as it stands).
 * `closeT`: with a game minute, a load whose pickup closes by it is not taken (the round gives it up as it opens).
 */
function takeableAnyDay(w: World, c: Company, truck: Truck, load: Load, fromHub: number, fromPlace: number, anyRegion: boolean, free: Free | undefined, allowed: readonly boolean[], home: HomePlan, view: RoundView, closeT: number | null): boolean {
  if (load.status !== "open" || load.equipment !== truck.trailer) return false;
  if (closeT !== null && windowsOn(w) && load.latestPickupT !== undefined && closeT >= load.latestPickupT) return false;
  if (!dispatcherMayTake(w, c, truck, load, allowed, view)) return false;
  if (!homeAllows(w, c, home, fromHub, load)) return false;
  if (ownLoadBlock(w, c, load, load.ceiling) !== null) return false;
  if (windowsOn(w) && load.latestPickupT !== undefined && !canMake(w, truck, load, free ?? freeOf(w, truck)).ok) return false;
  return anyRegion || !limitsOn(w, c) || placeEndsInRegion(w, c, fromPlace, load.destPlace);
}

/** Where and when the truck is free after an empty run from where it stands to a hub's own place (windows.ts Free), for canMake. */
function freeAfterRun(w: World, truck: Truck, hub: number): Free {
  const f = freeOf(w, truck);
  const run = f.run.copy();
  const to = placeOfHub(hub);
  if (truck.place !== to) run.leg(truck.place, to);
  return { ...f, run, place: to };
}

/**
 * For the page: the game minute an empty run to a hub's own place would arrive, by the plan canMake drives with
 * (windows.ts freeOf and Run): for an idle truck from where it stands and now (after the days off a booking would be held
 * for, as freeOf counts them); for a truck on a job or a run, from where and when it is free. The day's legal hours left,
 * the rest when they run out, the break and the fuel stops, at the driver's pace on the route. trips.ts emptyRunCost's
 * `hours` are driving hours only; this is the arrival. Null for a truck that cannot take loads (parked, listed,
 * retired). Reads only.
 */
export function emptyRunArrival(w: World, truck: Truck, hub: number): number | null {
  const f = freeOf(w, truck);
  if (f.why !== null) return null;
  const run = f.run.copy();
  const to = placeOfHub(hub);
  if (f.place !== to) run.leg(f.place, to);
  return run.t;
}

/** A company's cash (its ledger account's balance). */
const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));

/**
 * The card's break-even (standingOrders.ts trueBreakEven) for the truck standing at `at`, at the team's foresight and reload
 * weight; the empty miles to the pickup as its company reads them (world.ts emptyMiles: the road's for a human company
 * with board.roadMilesHuman on).
 */
export function cardBreakEvenAt(w: World, at: Truck, load: Load, team: DispatchProfile, fuel: number = fuelPrice(w)): number {
  return trueBreakEven(w, at, load, emptyMiles(w, w.companies[at.companyId - 1], at.place, load.originPlace), placeToll(w, at.place, load.originPlace), team.foresightDays, team.reloadWeight, fuel);
}

/**
 * Whether a pickup at `to` is past an empty-mile limit for a truck at `from`, as the dispatcher's scan holds it: past it by
 * the quick estimate (the scan's bound), or, for a human company with board.roadMilesHuman on, by the road's miles.
 */
function pastLimit(w: World, c: Company, from: number, to: number, limitMi: number): boolean {
  return placeMiles(w, from, to) > limitMi || (roadMilesOn(w, c) && placeLegMiles(w, from, to) > limitMi);
}

/**
 * The truck's floor on a load (the limits' rule 1): the card's break-even `be` plus the floor order's margin, as
 * desperation leaves it (the truck's own now, or `desperate` when given). With dispatcher.limits.readersFloor for the
 * company (readersFloorOn), the dispatcher's own floor: with the floor order's cheapOut ticked, eased under break-even
 * toward a better market by cheapOutShare × desperation (dispatcherLimits.ts cheapOutBelow), as the bid loop
 * (standingOrders.ts priceLoad), the look (board.ts lookPick) and the tenders ease it; off, never under break-even.
 * dispatcher.limits.cashFloor: read for the truck as it stands (no `desperate` given) with the truck on the cash basis
 * (standingOrders.ts cashFloorOn), the lower of that and the floor on the load's cash cost from where it stands
 * (basisFloor), as the bid loop, the look and the tenders read it; a reading at the owner's own pick (`desperate` given)
 * stays on break-even. dispatcher.backhaul, where the rule binds the company: no cheap way out is read, and with readersFloor
 * a reading for the truck as it stands gives a load under its ordinary floor that saves it waiting the rule's least where
 * that is lower (standingOrders.ts backhaulFloorOf); a reading at the owner's own pick does not, nor one with `backhaul`
 * false: the ordinary floor alone, as the bid loop holds a load under it while another load in the truck's reach clears
 * that floor (the rule's loads are bid on only when none does; whySits reads it so).
 */
export function truckFloor(w: World, c: Company, at: Truck, load: Load, be: number, desperate?: number, backhaul = true): number {
  const floor = c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const cashBe = desperate === undefined && cashFloorOn(w, c, at) ? cashBreakEven(w, at, load, emptyMiles(w, c, at.place, load.originPlace), placeToll(w, at.place, load.originPlace)) : undefined;
  const rule = backhaulOn(w, c);
  const readers = readersFloorOn(w, c);
  const ordinary = basisFloor(w, load, be, cashBe, floor, desperate ?? desperation(w, c, at), rule || !readers ? 0 : cheapOutBelow(w, floor));
  const bh = backhaul && rule && readers && desperate === undefined ? backhaulFloorOf(w, c, at, load, emptyMiles(w, c, at.place, load.originPlace), placeToll(w, at.place, load.originPlace)) : null;
  return bh ? Math.min(ordinary, bh.floorRate) : ordinary;
}

/**
 * dispatcher.limits.readyWaitFloor in a reading for `at`: what a load ready on a later day must clear over the truck's
 * floor (standingOrders.ts readyWaitPerMile, the one figure the bid loop and the look add), for the truck setting out
 * from where it stands at the reading's clock (sitsView's world: its clocks at `at.t` with dispatcher.limits.record, as
 * the answers read them; else now) over the empty miles the company reads (world.ts emptyMiles), the day read being
 * `at.day`, as the bid loop and the look read an idle truck's day. 0 with the switch off and for any other company.
 */
function waitHere(w: World, c: Company, truck: Truck, load: Load, team: DispatchProfile, at: SitsAt): number {
  return readyWaitPerMile(w, c, load, emptyMiles(w, c, truck.place, load.originPlace), team, w.t, at.day);
}

/**
 * Open loads for a trailer, by the market of their pickup (the market they file under): those ready by `day`, or with
 * `later` those ready on a later day (delivery windows' readyT).
 */
function openByOrigin(w: World, trailer: Truck["trailer"], day: number, later = false): Map<number, Load[]> {
  const out = new Map<number, Load[]>();
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.equipment !== trailer || readyBy(w, l, day) === later) continue;
    let list = out.get(l.origin);
    if (!list) out.set(l.origin, (list = []));
    list.push(l);
  }
  return out;
}

/**
 * repositionPays: the loads that pay an idle truck, read once a round for the truck (each figure worked out on first use).
 * A load's ceiling is read, on the carrier's own brokerage's load, as what it clears at there (brokerage.ts clearsAt).
 */
export interface PayingMoves {
  /**
   * Whether a load within the truck's current empty-mile limit (dispatcher.limits.reach) pays it where it stands: its
   * ceiling at or over the truck's floor, with dispatcher.limits.readyWaitFloor's wait added for a load ready on a later
   * day (waitHere).
   */
  here(): boolean;
  /** The empty run to a hub from where the truck stands (trips.ts emptyRunCost): its miles, its cost and what it takes from cash. */
  run(hub: number): { mi: number; costFd: number; cashFd: number };
  /**
   * The loads at a hub that pay the truck with the run counted (the run test, dispatcher.limits.emptyRun): the load's
   * pickup within the truck's current empty-mile limit (reachLimit's currentMi) of the hub's place, as here() holds it,
   * or for a truck with no bid or bookNow order (no dispatcher reach) within the owner's hand limit,
   * MANUAL_BID_MAX_DEADHEAD_MI (300 miles, what handReachMi answers for such a company); its ceiling at or over the truck's
   * floor for it at the owner's own pick (truckFloor with desperationAt: the idle part 0, the driver's days away as on
   * arrival; with dispatcher.limits.readyWaitFloor's wait for a load ready on a later day added, counted from the truck's
   * arrival at the hub), since a run is worth its cost only for a load that pays the owner's margin (the floor the truck then bids at
   * on arrival is the eased one, standingOrders.ts desperation); its break-even priced with paysShare × the run's miles
   * added to the empty miles from the hub's place to the pickup; and takeable from the hub's place (the home rules'
   * homeward judged from that hub, canMake from the truck's arrival there, the region from the hub's own place). 0 at a
   * hub that leads away from home for a truck whose home rules say go home (homewardOnly): only its home hub, or a hub
   * whose own place is nearer the home town than the town the truck stands in (region.ts homeMiles), counts loads.
   */
  count(hub: number): number;
  /**
   * Why a hub is no target for the run, or null when it is one: the hub's own place outside the home region from the town
   * the truck stands in (region.ts placeEndsInRegion, "region"), no load there pays with the run counted ("loads"), or what the run takes from the company's cash (its
   * cashFd, the figure the notice and the page give) is more than emptyRun.cashShare of the company's cash now ("cash";
   * no cap at null).
   */
  fails(hub: number): "region" | "loads" | "cash" | null;
  /**
   * The hub to run to: among hubs other than its own within `withinMi` hub miles that pass (fails), the best of (loads
   * there that pay the truck with the run counted, less the idle trucks of its trailer there, less the hub miles ÷ 200);
   * null if none.
   */
  best(withinMi: number): number | null;
}

/**
 * repositionPays, for a human company's idle truck (and the page's run button, bestRunFor): which loads pay the truck where
 * it stands, and where they pay it with an empty run counted. The truck's home rules (homePlanNow) are read once, here.
 * Read for `at` (SitsAt; the next round by default, the round in hand at the round itself): the loads ready by its day,
 * or as takeable reads them for an idle truck with dispatcher.limits.readyAheadDays; the truck's clocks at `at.t` with
 * dispatcher.limits.record (sitsView).
 */
export function payingMoves(w0: World, c: Company, truck0: Truck, at: SitsAt = sitsAtNextRound(w0)): PayingMoves {
  const { w, truck } = sitsView(w0, c, truck0, at);
  const team = teamOf(w, c);
  const fuel = fuelPrice(w);
  const byOrigin = openByOrigin(w, truck.trailer, readyDayOf(w, c, truck, at));
  const allowed = vetAllowed(w, c);
  const home = homePlanNow(w, c, truck);
  const k = w.cfg.dispatcher.limits.emptyRun;
  const runs = new Map<number, { mi: number; costFd: number; cashFd: number }>();
  const counts = new Map<number, number>();
  let idle: Map<number, number> | null = null;
  let here: boolean | null = null;
  let cash: number | null = null;
  let reach: { mi: number } | null = null;
  const run = (hub: number) => {
    let r = runs.get(hub);
    if (!r) {
      const x = emptyRunCost(w, truck, truck.hub, hub);
      runs.set(hub, (r = { mi: x.mi, costFd: x.costFd, cashFd: x.cashFd }));
    }
    return r;
  };
  const count = (hub: number): number => {
    let n = counts.get(hub);
    if (n !== undefined) return n;
    n = 0;
    const loads = byOrigin.get(hub);
    const lim = loads ? (reach ??= { mi: reachLimit(w, c, truck)?.currentMi ?? MANUAL_BID_MAX_DEADHEAD_MI }).mi : null;
    // A truck whose home rules say go home (homewardOnly) runs empty only toward home: to its home hub, or to a hub whose
    // own place is nearer the home town than the town the truck stands in (region.ts homeMiles).
    const awayFromHome = home.homewardOnly && hub !== c.homeHub && homeMiles(w, c, placeOfHub(hub)) >= homeMiles(w, c, truck.place);
    if (loads && lim !== null && !awayFromHome) {
      const from = placeOfHub(hub);
      const runMi = k.paysShare * run(hub).mi;
      const free = windowsOn(w) ? freeAfterRun(w, truck, hub) : undefined;
      const desperate = desperationAt(w, c, truck, hub, false); // the owner's own pick: the idle part 0, the driver's days as on arrival
      // dispatcher.limits.readyWaitFloor: the wait for a load ready on a later day, counted from the truck's arrival at the
      // hub's place (with windows off, from the reading's clock), the day read the later of the reading's and the arrival's.
      const fromT = free ? free.run.t : w.t;
      const day = Math.max(at.day, dayOf(fromT, w.cfg));
      for (const l of loads) {
        if (pastLimit(w, c, from, l.originPlace, lim) || !takeableOn(w, c, truck, l, hub, false, free, allowed, home, from, at)) continue;
        const be = trueBreakEven(w, truck, l, runMi + emptyMiles(w, c, from, l.originPlace), placeToll(w, from, l.originPlace), team.foresightDays, team.reloadWeight, fuel);
        const wait = readyWaitPerMile(w, c, l, emptyMiles(w, c, from, l.originPlace), team, fromT, day);
        if (clearsAt(w, l, c.id, l.ceiling) >= truckFloor(w, c, truck, l, be, desperate) + wait) n++;
      }
    }
    counts.set(hub, n);
    return n;
  };
  const fails = (hub: number): "region" | "loads" | "cash" | null => {
    if (limitsOn(w, c) && !placeEndsInRegion(w, c, truck.place, placeOfHub(hub))) return "region";
    if (count(hub) < 1) return "loads";
    if (k.cashShare !== null && run(hub).cashFd > k.cashShare * (cash ??= cashOf(w, c))) return "cash";
    return null;
  };
  return {
    here() {
      if (here !== null) return here;
      here = false;
      const lim = reachLimit(w, c, truck);
      if (!lim) return here;
      const free = windowsOn(w) ? freeOf(w, truck) : undefined;
      for (const hub of scanMarkets(w, truck, lim.currentMi)) {
        for (const l of byOrigin.get(hub) ?? []) {
          if (pastLimit(w, c, truck.place, l.originPlace, lim.currentMi) || !takeableOn(w, c, truck, l, truck.hub, false, free, allowed, home, truck.place, at)) continue;
          if (clearsAt(w, l, c.id, l.ceiling) >= truckFloor(w, c, truck, l, cardBreakEvenAt(w, truck, l, team, fuel)) + waitHere(w, c, truck, l, team, at)) return (here = true);
        }
      }
      return here;
    },
    run,
    count,
    fails,
    best(withinMi) {
      if (!idle) {
        idle = new Map();
        for (const t of w.trucks) if (t.status === "idle" && t.trailer === truck.trailer) idle.set(t.hub, (idle.get(t.hub) ?? 0) + truckWeight(w, t)); // freight.workingTrucks: 1 when off
      }
      let best: number | null = null;
      let bestValue = -Infinity;
      for (let j = 0; j < w.net.hubs.length; j++) {
        const miles = hubMiles(w, truck.hub, j);
        if (j === truck.hub || miles > withinMi || fails(j) !== null) continue;
        const value = count(j) - (idle.get(j) ?? 0) - miles / 200;
        if (value > bestValue) {
          bestValue = value;
          best = j;
        }
      }
      return best;
    },
  };
}

/**
 * For the page's run button (a truck whose owner has no reposition order): the best hub by the run test within `withinMi`
 * hub miles (dispatcher.limits.emptyRun.maxMi by default), as payingMoves.best picks it, with the run's empty miles, its
 * cost and what it takes from cash (trips.ts emptyRunCost costFd and cashFd) and the loads there that pay the truck with
 * the run counted. Null with none, for a truck that is not idle, or one of an AI company. Read for `at` as payingMoves
 * reads it (the next round by default; sitsNow for the truck's clocks as they stand).
 */
export function bestRunFor(w: World, truck: Truck, withinMi: number = w.cfg.dispatcher.limits.emptyRun.maxMi, at: SitsAt = sitsAtNextRound(w)): { hub: number; emptyMi: number; costFd: number; cashFd: number; payingLoads: number } | null {
  const c = w.companies[truck.companyId - 1];
  if (!c || !c.human || truck.status !== "idle") return null;
  const pays = payingMoves(w, c, truck, at);
  const hub = pays.best(withinMi);
  if (hub === null) return null;
  const r = pays.run(hub);
  return { hub, emptyMi: r.mi, costFd: r.costFd, cashFd: r.cashFd, payingLoads: pays.count(hub) };
}

/**
 * For the page: what a load takes home for the truck at `rate` per mile, priced at break-even `be`: the profit
 * (standingOrders.ts profitAt) plus the owner's draw on the load's own miles, the empty run to the pickup (`dhMi`) and
 * the loaded miles (economics.ts ownerDrawFd: 0 for a truck the owner does not drive).
 */
export function takeHome(w: World, truck: Truck, load: Load, rate: number, be: number, dhMi: number): { profitFd: number; drawFd: number; takeHomeFd: number } {
  const profitFd = profitAt(w, truck, rate, be, load.miles, load);
  const drawFd = ownerDrawFd(w, truck, dhMi + load.miles);
  return { profitFd, drawFd, takeHomeFd: profitFd + drawFd };
}

/** Which one limit holds a truck that sits off its best load: the margin over break-even, break-even itself, the home region, or nothing in reach. */
export type SitLimit = "margin" | "breakEven" | "region" | "nothing";

export interface WhySits {
  /** The best load within the truck's current empty-mile limit, by its profit at the ceiling; null with nothing in reach. */
  load: Load | null;
  /** Its profit at the ceiling (profitAt), what loads like it clear near (freight.ts clearsNear), its card break-even and the truck's floor, per mile. */
  profitAtCeilingFd: number;
  clearsNear: number;
  breakEven: number;
  floor: number;
  /** The limit that holds it; null when none does (the load pays the truck at its ceiling). */
  limit: SitLimit | null;
  /**
   * Held by break-even or the margin: how far the load's ceiling, the most the dispatcher could bid, falls under the floor
   * with `readyWaitPerMile` added, per mile (over 0); else 0.
   */
  shortPerMile: number;
  /**
   * dispatcher.limits.readyWaitFloor: over 0 for a best load ready on a later day, the wait it must clear over the floor
   * (standingOrders.ts readyWaitPerMile, FD per loaded mile); `floor` is without it, and the limit is read against
   * `floor` plus it ("margin" where the ceiling clears break-even). Absent where nothing is added.
   */
  readyWaitPerMile?: number;
  /**
   * Set when the truck's home rules limit its dispatcher now (homePlanNow): "homeward", only loads toward home; "none", due
   * and at home, no load at all. `held`: the loads in reach the dispatcher could otherwise take (the region aside) that the
   * home rules refuse. The figures above read only the loads the home rules let through, so with every load in reach
   * refused the limit is "nothing" and `held` is over 0.
   */
  home?: { rule: "homeward" | "none"; held: number };
  /**
   * The loads in reach the dispatcher could take but for their ready day (takeable on their ready day: the region and the
   * home rules as for the others): how many, and the earliest game minute one is ready. Absent with none.
   */
  later?: { count: number; readyT: number };
  /**
   * "firstByHand": the company's orders wait for the owner's first load by hand (standingOrders.ts ordersWaitForHand,
   * freeEntry.firstBidByHand), so the dispatcher bids on nothing and books nothing until then, whatever the figures above
   * say; it comes before every limit. Absent otherwise.
   */
  hold?: "firstByHand";
}

/**
 * For the page: why an idle truck sits (a ceiling read, on its own brokerage's load, as what it clears at there: brokerage.ts
 * clearsAt), the first limit that holds it in this order: nothing in reach, the region, the
 * floor (break-even, then the margin), and none (the load pays the truck at its ceiling: its bids are losing). Every load
 * the dispatcher could take (takeable, the region aside, the home rules counted apart in `home`) within the truck's current
 * empty-mile limit (dispatcher.limits.reach, the bid and bookNow orders') of where it stands; the best by profit at its
 * ceiling among those that end inside the home region (with the limits on), else the best of the rest, held by the
 * region. The best held by break-even when its ceiling is under the card's break-even, by the margin when under the
 * truck's floor (with dispatcher.limits.readyWaitFloor's wait added for a load ready on a later day: `readyWaitPerMile`).
 * dispatcher.backhaul: the floor is the rule's least where it is lower (truckFloor) only while the bid loop, reading the
 * truck for the round (standingOrders.ts loopBidsOrdinary, the loop's own read), bids on no load at the ordinary floor
 * (the best one included, as where board.refuseOverCeiling is off it may bid that one over its ceiling), as the loop bids
 * on the rule's loads only then. `hold`: the owner's first load by hand comes before every limit.
 * `later`: the loads in reach it could take on a later ready day, counted apart (the figures above read
 * only loads ready today). Read for `at` as takeable and payingMoves read it (SitsAt; the next round by default): "today"
 * is `at`'s day and, for a company dispatcher.limits.readyAheadDays binds, that many days past it, and with
 * dispatcher.limits.record the truck's clocks at `at.t` (sitsView).
 */
export function whySits(w0: World, truck0: Truck, at: SitsAt = sitsAtNextRound(w0)): WhySits {
  const none: WhySits = { load: null, profitAtCeilingFd: 0, clearsNear: 0, breakEven: 0, floor: 0, limit: "nothing", shortPerMile: 0 };
  const c = w0.companies[truck0.companyId - 1];
  if (!c) return none;
  const { w, truck } = sitsView(w0, c, truck0, at);
  const lim = reachLimit(w, c, truck);
  if (!lim) return none;
  // freeEntry.firstBidByHand: the orders wait for the owner's first load by hand (WhySits.hold).
  const hold = ordersWaitForHand(w, c) ? { hold: "firstByHand" as const } : {};
  const team = teamOf(w, c);
  const fuel = fuelPrice(w);
  let inRegion: { load: Load; most: number; profit: number; be: number } | null = null; // `most`: its ceiling, or what the truck clears at on its own brokerage's load
  let any: { load: Load; most: number; profit: number; be: number } | null = null;
  const readyDay = readyDayOf(w, c, truck, at);
  const byOrigin = openByOrigin(w, truck.trailer, readyDay);
  const free = windowsOn(w) ? freeOf(w, truck) : undefined;
  const allowed = vetAllowed(w, c);
  const plan = homePlanNow(w, c, truck);
  const home = plan.none || plan.homewardOnly ? { rule: plan.none ? ("none" as const) : ("homeward" as const), held: 0 } : null;
  for (const hub of scanMarkets(w, truck, lim.currentMi)) {
    for (const l of byOrigin.get(hub) ?? []) {
      if (pastLimit(w, c, truck.place, l.originPlace, lim.currentMi) || !takeableOn(w, c, truck, l, truck.hub, true, free, allowed, NO_HOME_RULE, truck.place, at)) continue;
      if (home && !homeAllows(w, c, plan, truck.hub, l)) {
        home.held++;
        continue;
      }
      const be = cardBreakEvenAt(w, truck, l, team, fuel);
      const most = clearsAt(w, l, c.id, l.ceiling);
      const x = { load: l, most, profit: profitAt(w, truck, most, be, l.miles, l), be };
      const better = (b: typeof x | null) => !b || x.profit > b.profit || (x.profit === b.profit && l.id < b.load.id);
      if (better(any)) any = x;
      if ((!limitsOn(w, c) || placeEndsInRegion(w, c, truck.place, l.destPlace)) && better(inRegion)) inRegion = x;
    }
  }
  // The loads in reach that open on a later day, judged as the dispatcher will judge them then.
  let later: { count: number; readyT: number } | undefined;
  const laterByOrigin = openByOrigin(w, truck.trailer, readyDay, true);
  if (laterByOrigin.size > 0) {
    for (const hub of scanMarkets(w, truck, lim.currentMi)) {
      for (const l of laterByOrigin.get(hub) ?? []) {
        if (pastLimit(w, c, truck.place, l.originPlace, lim.currentMi) || !takeableAnyDay(w, c, truck, l, truck.hub, truck.place, false, free, allowed, plan, at.view, at.closeT)) continue;
        const readyT = l.readyT!;
        later = later ? { count: later.count + 1, readyT: Math.min(later.readyT, readyT) } : { count: 1, readyT };
      }
    }
  }
  const best = inRegion ?? any;
  if (!best) {
    const out: WhySits = home ? { ...none, home, ...hold } : { ...none, ...hold };
    if (later) out.later = later;
    return out;
  }
  let floor = truckFloor(w, c, truck, best.load, best.be);
  // dispatcher.limits.readyWaitFloor: a load ready on a later day must clear the floor plus the wait for it.
  const wait = waitHere(w, c, truck, best.load, team, at);
  // dispatcher.backhaul: the bid loop bids on a load under the ordinary floor that the rule takes only when it bids on no
  // load at the ordinary floor; while it does (the loop's own read, loopBidsOrdinary), the best load is read against the
  // ordinary floor (the loop's answer for it is "floor", with the rule's price noted, or, where the loop may bid over a
  // ceiling, its bid on this load at the ordinary floor).
  if (inRegion && best.most >= floor + wait) {
    const ordinary = truckFloor(w, c, truck, best.load, best.be, undefined, false);
    if (ordinary > floor && best.most < ordinary + wait && loopBidsOrdinary(w, c, truck, at)) floor = ordinary;
  }
  // Under the floor (with the wait): under break-even, or over it and under the margin. A floor eased under break-even
  // (dispatcher.limits.readersFloor, the cheap way out) leaves a load between the floor and break-even paying.
  const limit: SitLimit | null = !inRegion ? "region" : best.most >= floor + wait ? null : best.most < best.be ? "breakEven" : "margin";
  const shortPerMile = limit === "breakEven" || limit === "margin" ? floor + wait - best.most : 0;
  const out: WhySits = { load: best.load, profitAtCeilingFd: best.profit, clearsNear: clearsNear(w, best.load), breakEven: best.be, floor, limit, shortPerMile, ...hold };
  if (wait > 0) out.readyWaitPerMile = wait;
  if (home) out.home = home;
  if (later) out.later = later;
  return out;
}

/**
 * For the page (nothing in reach): the nearest load past the truck's current empty-mile limit (reachLimit.currentMi) and
 * within twice it, by the empty miles from the town the truck stands in to the pickup (world.ts emptyMiles, the miles
 * `emptyMi` gives; with board.roadMilesHuman on, past the reach by the estimate or the road, as the scan holds it), that the dispatcher could take
 * (takeable, its home rules as it stands) and that pays the truck where it stands (its ceiling, or what the truck clears at on its own
 * brokerage's load (brokerage.ts clearsAt), at or over the truck's floor for it, with
 * dispatcher.limits.readyWaitFloor's wait added for a load ready on a later day, waitHere); ties to the lower load id. Null with none, or for a company with no bid or bookNow order. Read for `at` as whySits reads it.
 */
export function nearestPayingLoad(w0: World, truck0: Truck, at: SitsAt = sitsAtNextRound(w0)): { load: Load; emptyMi: number } | null {
  const c = w0.companies[truck0.companyId - 1];
  if (!c) return null;
  const { w, truck } = sitsView(w0, c, truck0, at);
  const lim = reachLimit(w, c, truck);
  if (!lim) return null;
  const team = teamOf(w, c);
  const fuel = fuelPrice(w);
  const free = windowsOn(w) ? freeOf(w, truck) : undefined;
  const allowed = vetAllowed(w, c);
  const home = homePlanNow(w, c, truck);
  const byOrigin = openByOrigin(w, truck.trailer, readyDayOf(w, c, truck, at));
  let best: { load: Load; emptyMi: number } | null = null;
  for (const hub of scanMarkets(w, truck, 2 * lim.currentMi)) {
    for (const l of byOrigin.get(hub) ?? []) {
      // Past the reach as the dispatcher holds it (pastLimit), within twice it by the scan's estimate and by the miles shown.
      const est = placeMiles(w, truck.place, l.originPlace);
      const mi = emptyMiles(w, c, truck.place, l.originPlace);
      if (!pastLimit(w, c, truck.place, l.originPlace, lim.currentMi) || est > 2 * lim.currentMi || mi > 2 * lim.currentMi) continue;
      if (best && (mi > best.emptyMi || (mi === best.emptyMi && l.id > best.load.id))) continue;
      if (!takeableOn(w, c, truck, l, truck.hub, false, free, allowed, home, truck.place, at)) continue;
      if (clearsAt(w, l, c.id, l.ceiling) < truckFloor(w, c, truck, l, cardBreakEvenAt(w, truck, l, team, fuel)) + waitHere(w, c, truck, l, team, at)) continue;
      best = { load: l, emptyMi: mi };
    }
  }
  return best;
}

/**
 * Where a load leaves a truck, for the page's list of next loads: the going rate out of a market for a trailer (the mean
 * book-now per mile of the open loads posted there, the Rates table's "Posted"; null with none) and how many there are.
 */
export function postedOut(w: World, hub: number, trailer: Truck["trailer"]): { rate: number | null; loads: number } {
  let n = 0;
  let sum = 0;
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.origin !== hub || l.equipment !== trailer) continue;
    n++;
    sum += l.bookNow;
  }
  return { rate: n > 0 ? sum / n : null, loads: n };
}

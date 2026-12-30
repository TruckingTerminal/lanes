import { brokerageLog, samePerson } from "./brokerage.js";
import { commodityAttract, hubTheftRisk, stealCargo, townNear, truckLatLon } from "./risk.js";
import { securityTheftMult } from "./labor.js";
import { crewStrike } from "./robbery.js";
import { scaleDiscount } from "./scale.js";
import { endOfLife } from "./assets.js";
import { addTrailerMiles } from "./trailers.js";
import { COMMODITIES, dcos, dexp, greatCircleMiles, NO_TERRAIN, routeTerrain, type Route } from "@lanes/data";
import { deliveryWait, detentionMinutes, pickupWait, setSlot, slotAt } from "./docks.js";
import { afterBreakdown, claimOn, noShow, noteHauled, onTimeBy, Run, whenLabel, windowsOn } from "./windows.js";
import { swapAtIdle } from "./dealer.js";
import { dockPriority, standingDelivered, standingTerms } from "./standing.js";
import { flatbedDamage, reeferUnit } from "./equipment.js";
import { winterNow } from "./safety.js";
import { payLegFuel, roadService, serviceBill, shopAt } from "./businesses.js";
import { leaveParking, legMile, parkForTheNight, planNight, siteHere, siteInReach, sitesAlong } from "./sites.js";
import { managerBreakdownMult, managerMaintenanceMult } from "./labor.js";
import { dayOf, MINUTES_PER_HOUR } from "./clock.js";
import { noteHaul, workingTrucksOf } from "./workingTrucks.js";
import { noteDelivery } from "./allowance.js";
import { clamp, fmtInt, fuelPrice, tripCost, ownerDrawFd, weeklyMinimumRentFd } from "./economics.js";
import { carryNoLoadClock, clearStop, clockStopsAtTakeOn, noLoadClockOn, noteStop, rentCreditOn } from "./dispatcherLimits.js";
import { noteEmissionCommitment, npcPayKind } from "./emission.js";
import { settleDoubleBroker } from "./fraud.js";
import { tenderedRate } from "./tenderCover.js";
import { chargeSettlement } from "./settlement.js";
import { bill, factoringLog } from "./receivables.js";
import { lockCost, locksOn, peekDiscount, stakeDiscount } from "./staking.js";
import { salesTaxOn } from "./salesTax.js";
import { creditMiles, creditDriving, homeArrival, homeTimeDue, homeTimeWaits, ownerBackOut } from "./labor.js";
import { companyAccount } from "./ledger.js";
import { payCompany } from "./solvency.js";
import { closeDutyDay, drivingLimitMin, legalDrivingMin, mphFor, safetyTick } from "./safety.js";
import { loanToSeizeAtDelivery, seize } from "./purchaseLoans.js";
import type { Company, Load, Receivable, Truck } from "./types.js";
import { breakdownsPer1000Mi, expectedRepairPerMile, type TruckSpec } from "./wear.js";
import { companyById, crewed, crewOf, hubMiles, hubRoute, hubToll, type World, emptyMiles, placeHours, placeLegMiles, placeOfHub, placeRoute, placeToll } from "./world.js";
import { repDelivered } from "./reputation.js";

/** Detention (cfg.detention): the hours of a closed-dock wait past the free time, capped per stop, priced. */
function addDetention(w: World, load: Load, stop: "pickupH" | "deliveryH", waitMin: number): void {
  const k = w.cfg.detention;
  if (!k.enabled) return;
  const h = Math.min(k.maxHours, Math.max(0, Math.floor(waitMin / MINUTES_PER_HOUR - k.freeHours)));
  if (h <= 0) return;
  const d = (load.detention ??= { pickupH: 0, deliveryH: 0, fd: 0 });
  d[stop] += h;
  d.fd += h * k.fdPerHour;
}

/**
 * The poster pays the hauler its detention with the load (cfg.detention): an NPC shipper or an NPC broker from the
 * freight faucet its pay comes from, a player's brokerage or shipper from its own account.
 */
function payDetention(w: World, load: Load, carrier: Company): number {
  const fd = load.detention?.fd ?? 0;
  if (!w.cfg.detention.enabled || fd <= 0) return 0;
  const poster = load.brokerId !== null ? companyById(w, load.brokerId) : load.shipperId !== null ? companyById(w, load.shipperId) : null;
  if (poster && poster.id === carrier.id) return 0;
  const to = companyAccount(carrier.id);
  if (poster && poster.human) {
    // insolvency.paysFromHoldings: the poster pays what it holds and the rest is held back; the hauler's books count what
    // it is paid, the rest when it is released (solvency.ts releaseOwed).
    const paid = payCompany(w, poster, carrier.id, fd, `detention:${load.id}`, { revenue: true });
    poster.operating.costFd += fd;
    return paid;
  }
  w.ledger.post(w.t, "faucet:npc_shipper", to, fd, `detention:${load.id}`);
  noteEmissionCommitment(w, fd, npcPayKind(load)); // the emission cap's draw (emission.ts)
  return fd;
}

/** Truck is at the shipper: load for 1–2 hours (plus securing a flatbed, plus waiting for a closed dock to open), then roll. */
/**
 * A truck takes its load (board.ts assign's own arithmetic, kept here so a load booked ahead starts the same way when the
 * job in hand ends): the due time by the HOS schedule, the slot, and off to the pickup, or loading where it stands.
 */
export function startJob(w: World, truck: Truck, load: Load, deadheadMi: number): void {
  const { cfg } = w;
  const { start, transitMin, dwellMin } = jobSchedule(w, truck.place, load, deadheadMi, w.t);
  // Due by the HOS schedule, and never after the shipper's appointment.
  load.dueT = Math.min(load.appointmentT, start + transitMin + dwellMin + (load.hot > 0 ? cfg.safety.hotLoads.slackMinutes : cfg.freight.deliverySlackMinutes));
  // Appointment freight (docks.ts): a delivery slot on the hour after the arrival estimate, due at its grace.
  setSlot(w, load, start + transitMin + dwellMin);
  if (load.latestDeliveryT !== undefined) load.dueT = Math.min(load.dueT, load.latestDeliveryT);
  truck.loadId = load.id;
  truck.idleRounds = 0;
  // dispatcher.limits.noLoadClockStopsAtTake: the idle clock stops as the truck takes the load, whichever way it came.
  if (truck.sitSinceT !== undefined && clockStopsAtTakeOn(w)) delete truck.sitSinceT;
  // labor.homeRun.ownerOutEndsDaysOff: an owner-operator on days off who sets out on a job is no longer on days off.
  if (truck.companyId) ownerBackOut(w, w.companies[truck.companyId - 1]!, truck);
  if (deadheadMi === 0) {
    startLoading(w, truck, load);
  } else {
    truck.status = "toPickup";
    truck.targetHub = load.origin;
    truck.targetPlace = load.originPlace;
    truck.remainingMi = placeLegMiles(w, truck.place, load.originPlace); // the bid's estimate, now the road's own figure
  }
}

/**
 * startJob's schedule for a load taken at `now` by a truck at `place`, `deadheadMi` from the pickup: the HOS schedule (11
 * driving hours, then off until the 24-hour duty day resets; a hot load's window assumes 15 driving hours a day, which a
 * solo driver makes only on falsified logs) over the roads' hours (`transitMin`), the worst-case loading and unloading
 * (`dwellMin`), and the minute it counts from (`start`: delivery windows, a truck at the shipper before the load is ready
 * waits for it, startLoading). Reads only.
 */
export function jobSchedule(w: World, place: number, load: Load, deadheadMi: number, now: number): { start: number; transitMin: number; dwellMin: number } {
  const { cfg } = w;
  const perDay = load.hot > 0 ? cfg.safety.hotLoads.hoursPerDay : cfg.hos.drivingHoursPerDay;
  const drivingH = (deadheadMi > 0 ? placeHours(w, place, load.originPlace) : 0) + load.routeHours;
  // Full rest days before the last driving day: a run of exactly one day's driving has none.
  const fullDays = Math.max(0, Math.ceil(drivingH / perDay) - 1);
  const transitMin = (fullDays * cfg.hos.dutyDayHours + (drivingH - fullDays * perDay)) * 60;
  const ops = cfg.equipmentOps;
  const dwellMin = cfg.dwell.loadMinutes[1] + cfg.dwell.unloadMinutes[1] + (ops.enabled && load.equipment === "flatbed" ? ops.flatbedSecureMinutes[1] + ops.flatbedUntarpMinutes[1] : 0);
  const start = load.readyT !== undefined ? Math.max(now, load.readyT - (deadheadMi > 0 ? placeHours(w, place, load.originPlace) * 60 : 0)) : now;
  return { start, transitMin, dwellMin };
}

/**
 * Delivery windows (batch 2): the job in hand is over, so the load booked ahead becomes the truck's (its pickup, or loading
 * here, waiting for it to be ready). Gone, or the truck with no crew: nothing starts, and a load left assigned is the
 * round's no-show. True when a job started.
 */
export function takeNextLoad(w: World, truck: Truck): boolean {
  const id = truck.nextLoadId;
  if (id === undefined) return false;
  delete truck.nextLoadId;
  const load = w.loads.get(id);
  if (!load || load.status !== "assigned" || load.truckId !== truck.id || !crewed(truck)) return false;
  delete load.ahead;
  delete load.aheadByHand;
  delete load.releaseAsk; // the truck made it to the job after all: nothing left to decide
  startJob(w, truck, load, emptyMiles(w, w.companies[truck.companyId - 1], truck.place, load.originPlace));
  return true;
}

export function startLoading(w: World, truck: Truck, load: Load, now: number = w.t): void {
  const [lo, hi] = w.cfg.dwell.loadMinutes;
  truck.status = "loading";
  truck.hub = load.origin;
  truck.targetHub = load.dest;
  truck.place = load.originPlace;
  truck.targetPlace = load.destPlace;
  truck.remainingMi = load.miles;
  let dwell = w.rng.ops.int(lo, hi);
  // Standing (standing.ts): a carrier at the dock tier with the market's shippers goes ahead of the queue at its docks.
  const ahead = dockPriority(w, truck.companyId, load.origin);
  if (ahead > 0) dwell = Math.max(0, dwell - ahead);
  const ops = w.cfg.equipmentOps;
  if (ops.enabled && load.equipment === "flatbed") dwell += w.rng.ops.int(ops.flatbedSecureMinutes[0], ops.flatbedSecureMinutes[1]); // chains, straps and tarps
  // Delivery windows (windows.ts): at the shipper before the load is ready, the truck waits for it. Dwell, not detention, and
  // the due time already counts from it (board.ts assign).
  const early = load.readyT !== undefined && load.readyT > now ? load.readyT - now : 0;
  dwell += early;
  // A first-come shipper outside its hours (docks.ts): the wait moves the due time.
  const wait = pickupWait(w, load, now + early);
  if (wait > 0) {
    dwell += wait;
    load.dueT += wait;
    if (load.latestDeliveryT !== undefined) load.dueT = Math.min(load.dueT, load.latestDeliveryT); // inside the window
    w.metrics.onDockWait(wait);
    addDetention(w, load, "pickupH", detentionMinutes(w, load, "pickup", now + early, wait));
  }
  truck.dwellMin = dwell;
  load.status = "inTransit";
}

/** At the receiver: unload for 1–2 hours (plus untarping a flatbed, plus any wait at the gate: a closed dock, an early or a missed slot). */
function startUnloading(w: World, truck: Truck, now: number): void {
  const [lo, hi] = w.cfg.dwell.unloadMinutes;
  const load = truck.loadId !== null ? w.loads.get(truck.loadId) : undefined;
  let dwell = w.rng.ops.int(lo, hi);
  // Standing: the same at the receiving market's docks.
  const ahead = load ? dockPriority(w, truck.companyId, load.dest) : 0;
  if (ahead > 0) dwell = Math.max(0, dwell - ahead);
  const ops = w.cfg.equipmentOps;
  if (load && ops.enabled && load.equipment === "flatbed") dwell += w.rng.ops.int(ops.flatbedUntarpMinutes[0], ops.flatbedUntarpMinutes[1]);
  if (load) {
    load.arrivedT = now;
    const d = deliveryWait(w, load, now);
    if (d.receiversHours) addDetention(w, load, "deliveryH", detentionMinutes(w, load, "delivery", now, d.minutes));
    if (d.minutes > 0) {
      dwell += d.minutes;
      if (d.receiversHours) load.dueT += d.minutes; // the receiver's hours aren't the carrier's fault; a missed slot is
      w.metrics.onDockWait(d.minutes);
      if (d.missed) w.metrics.onMissedSlot();
      // A loaded reefer's unit keeps running at the gate.
      if (ops.enabled && truck.trailer === "reefer" && truck.companyId) reeferUnit(w, companyById(w, truck.companyId), d.minutes, `dock:${truck.id}`);
      // Waiting out a night at a closed dock (theft.dockWaits): in the open near the gate, at the receiver's risk.
      if (dockWaitTheft(w, truck, load, d.minutes)) return;
    }
  }
  truck.status = "unloading";
  truck.dwellMin = dwell;
}

/** Each night a loaded truck waits at a closed dock, the corridor's thieves (and a hired crew) may come; true when the load is gone. */
export function dockWaitTheft(w: World, truck: Truck, load: Load, minutes: number): boolean {
  const k = w.cfg.theft;
  if (!k.enabled || !k.dockWaits || !truck.companyId || minutes < 6 * MINUTES_PER_HOUR) return false;
  const c = companyById(w, truck.companyId);
  const risk = hubTheftRisk(w, truck.hub);
  const nights = Math.max(1, Math.round(minutes / (24 * MINUTES_PER_HOUR)));
  for (let n = 0; n < nights; n++) {
    if (w.rng.ops.next() < k.oddsPerLoadedNight * risk * k.dockWaitParking * commodityAttract(w.cfg, load.commodity) * securityTheftMult(w, c)) {
      stealCargo(w, truck, c, load);
      return true;
    }
    if (w.cfg.robbery.enabled) {
      crewStrike(w, truck, c, "restArea", risk);
      if (truck.loadId === null || truck.status === "retired") return true;
    }
  }
  return false;
}

/**
 * Driving minutes a truck has left in its current duty day; opens a new day if
 * the last one ended (closing the old one's log). The limit is 11 hours, 22 for a
 * team, or 15 on falsified logs if the company runs that way (safety.ts).
 */
export function drivingMinutesLeft(w: World, truck: Truck, now: number): number {
  const { hos } = w.cfg;
  // R12's weekly clock: a restart (restartHours off duty in a row) gives the cycle back.
  if (hos.cycleHours > 0 && truck.cycleLastT !== undefined && now - truck.cycleLastT >= hos.restartHours * MINUTES_PER_HOUR) truck.cycleMin = 0;
  const resetAt = dutyResetAt(w, truck);
  if (resetAt === null || now >= resetAt) {
    closeDutyDay(w, truck);
    truck.shiftStartT = now;
    truck.shiftDrivenMin = 0;
    delete truck.turnedToday; // a new duty day: a turn made in the last one no longer counts
    if (hos.restHours > 0) truck.offDutySinceT = now;
  }
  const limit = truck.companyId ? drivingLimitMin(w, truck, companyById(w, truck.companyId)) : hos.drivingHoursPerDay * MINUTES_PER_HOUR;
  const left = limit - truck.shiftDrivenMin;
  // The weekly clock binds a legal log; a falsified one drives through it (and the day goes on the hidden log, below).
  if (hos.cycleHours > 0 && truck.companyId && limit <= legalDrivingMin(w, truck)) return Math.min(left, cycleLimitMin(w, truck) - (truck.cycleMin ?? 0));
  return left;
}

/** R12: the weekly clock's driving minutes, 70 hours a driver (a team truck has two). */
export const cycleLimitMin = (w: World, t: Truck): number => w.cfg.hos.cycleHours * MINUTES_PER_HOUR * (t.coDriverId ? 2 : 1);

/**
 * When the truck's driving hours come back (R12): with `hos.restHours` on, after that many hours off duty since it last
 * drove (never mid-drive, so no shift runs past its hours across a reset); at 0, 24 hours after the duty day opened, as
 * before. Null before the first duty day. Pure, so the screen reads the same arithmetic.
 */
export function dutyResetAt(w: World, truck: Truck): number | null {
  if (truck.shiftStartT === null) return null;
  const { hos } = w.cfg;
  if (hos.restHours > 0) return Math.max(truck.offDutySinceT ?? truck.shiftStartT, truck.shiftStartT) + hos.restHours * MINUTES_PER_HOUR;
  return truck.shiftStartT + hos.dutyDayHours * MINUTES_PER_HOUR;
}

/** Identifies a leg (from, to, loaded or not), so a truck knows when it starts a new one and which weigh stations are ahead. */
export const legKeyOf = (w: World, t: Truck) => (t.place * w.net.places.length + t.targetPlace) * 4 + (t.status === "loaded" ? 1 : t.status === "toPickup" ? 2 : 3);
const legKey = legKeyOf;

/**
 * Advances every working truck one in-game hour (§Summary — hours of service).
 * A truck gets 11 driving hours per 24-hour duty day, which opens the first time
 * it rolls and resets automatically 24 hours later: about 550 miles per day at
 * 50 mph. Loading and unloading take 1–2 hours each, on duty but not driving.
 * Within the hour, the truck can finish one activity and start the next.
 *
 * Every driven mile adds wear, and wear raises the odds of a breakdown
 * (§Events — breakdown): the truck stops 6–18 hours and, if owned, pays a tow
 * and repair bill. Trucks in the shop for a rebuild sit out until it's done.
 */
/**
 * Rule H (labor.homeTimeHolds; the red team's bundle pass, finding 3): a load booked for a truck whose hired driver is home
 * on days off waits as its next load (board.ts assign). Once the days off are over, the truck sets out when the run to the
 * shipper, by the HOS schedule as startJob counts it, plus windows.planMarginMinutes, would reach it as the load is ready.
 */
function departHeld(w: World, truck: Truck): void {
  const load = truck.nextLoadId !== undefined ? w.loads.get(truck.nextLoadId) : undefined;
  if (!load) return;
  const today = dayOf(w.t, w.cfg);
  if (crewOf(w, truck).some((d) => d.homeUntilDay !== null && d.homeUntilDay > today)) return; // still on days off (L5: any seated driver)
  if (load.readyT !== undefined) {
    const perDay = w.cfg.hos.drivingHoursPerDay;
    const drivingH = placeHours(w, truck.place, load.originPlace);
    const fullDays = Math.max(0, Math.ceil(drivingH / perDay) - 1);
    const runMin = (fullDays * w.cfg.hos.dutyDayHours + (drivingH - fullDays * perDay)) * 60 + (w.cfg.windows?.planMarginMinutes ?? 0);
    if (w.t + MINUTES_PER_HOUR + runMin < load.readyT) return; // not yet: leaving now only waits at the shipper
  }
  takeNextLoad(w, truck);
}

export function moveTrucks(w: World): void {
  const { cfg } = w;
  for (const truck of w.trucks) {
    if (truck.status === "retired" || truck.status === "listed") continue;
    if (truck.status === "idle" && truck.nextLoadId !== undefined) departHeld(w, truck);
    // Assets: a truck standing at a hub meets the end of its life (or its trailer's) there.
    if (cfg.assets.enabled && truck.status === "idle" && truck.companyId && truck.lease === "owned") {
      endOfLife(w, companyById(w, truck.companyId), truck);
      if ((truck.status as Truck["status"]) === "retired") continue; // scrapped just now
    }
    // The morning after a night at a site: the space is free once the duty day has reset (sites.ts).
    if (truck.restSite && drivingMinutesLeft(w, truck, w.t) > 1e-9) leaveParking(w, truck);
    let budget = MINUTES_PER_HOUR;
    while (budget > 1e-9 && truck.status !== "idle") {
      const now = w.t + (MINUTES_PER_HOUR - budget);

      if (truck.status === "parked") break;
      if (truck.status === "repair") {
        if (now >= truck.repairUntilT!) {
          truck.status = "idle";
          truck.repairUntilT = null;
          truck.idleRounds = 0;
          truck.idleSinceDay = dayOf(w.t, cfg);
          carryNoLoadClock(w, truck, "repair"); // the idle clock runs on over the shop, unless the truck holds a load
          truck.idleSinceT = w.t;
          if (truck.nextLoadId !== undefined) takeNextLoad(w, truck); // delivery windows: the load booked ahead
        }
        break;
      }

      if (truck.status === "loading" || truck.status === "unloading") {
        const d = Math.min(budget, truck.dwellMin);
        truck.dwellMin -= d;
        budget -= d;
        if (truck.dwellMin > 1e-9) break;
        truck.dwellMin = 0;
        if (truck.status === "loading") {
          truck.status = "loaded";
          const load = w.loads.get(truck.loadId!);
          if (load?.tenderTaken !== undefined) delete load.tenderTaken; // contracts.releaseCountsRefused: picked up, the tender is kept
          if (load) noteHauled(w, load); // brokerage.fallOffByCity: hauled from its city
        } else deliver(w, truck, now + d);
        if ((truck.status as Truck["status"]) === "retired") break; // equipmentFinance.purchase.seizeAtDelivery: taken at the delivery
        continue;
      }

      if (truck.breakdownMin > 1e-9) {
        const d = Math.min(budget, truck.breakdownMin);
        truck.breakdownMin -= d;
        budget -= d;
        if (truck.stop !== undefined && truck.breakdownMin <= 1e-9) clearStop(truck); // dispatcher.limits.record: the stop is over
        continue;
      }
      // R12: a break or a fuel stop, on duty and not driving.
      if ((truck.pauseMin ?? 0) > 1e-9) {
        const d = Math.min(budget, truck.pauseMin!);
        truck.pauseMin! -= d;
        budget -= d;
        continue;
      }
      if (truck.remainingMi <= 1e-6) {
        arrive(w, truck, now);
        continue;
      }

      const hosLeft = drivingMinutesLeft(w, truck, now);
      if (hosLeft <= 1e-9) {
        // Off duty until the duty day resets; if that's within this hour, roll on from there.
        const resetAt = dutyResetAt(w, truck)!;
        const hourEnd = w.t + MINUTES_PER_HOUR;
        if (resetAt >= hourEnd) {
          // businesses.parking.stopInTown: the town it chose to sleep in (below), a legal stop.
          if (truck.townNight) {
            delete truck.townNight;
            noteTownStay(w, truck, truck.place); // businesses.parking.townOncePerStay: the stay begins in this town
            parkForTheNight(w, truck, null, true);
            break;
          }
          // businesses.parking.townOncePerStay: a truck that has not driven since its night in a town is still there.
          if (townStayOf(w, truck) !== null) {
            parkForTheNight(w, truck, null, true);
            break;
          }
          // The night: at the site the truck stands at (a rest area or a truck stop), else on the shoulder (sites.ts).
          const r = placeRoute(w, truck.place, truck.targetPlace);
          const here = r ? siteHere(w, r, legMile(truck)) : null;
          if (here && !(here.parked < here.spaces)) w.metrics.onFull();
          // A truck already in a space here keeps it (R12's restart runs several duty days without a drive).
          const site = here && (here.parked < here.spaces || truck.restSite === here.id) ? here : null;
          // businesses.parking.stopInTownMidLeg: no site, mid-leg, a company that chose the town: the night in a town.
          // The red team's bundle pass, finding 2: once a night (the branch runs every off-duty hour; parkForTheNight's own
          // guard came after the detour), and only to a town within parking.stopInTownMaxMi.
          if (!site && truck.restShiftT !== truck.shiftStartT && cfg.businesses.enabled && cfg.businesses.parking.stopInTown && cfg.businesses.parking.stopInTownMidLeg && truck.companyId && legMile(truck) > 1e-6 && companyById(w, truck.companyId).nightStop === "town") {
            const pick = nightInTown(w, truck, cfg.businesses.parking.stopInTownMaxMi ?? Infinity);
            if (pick) {
              noteTownStay(w, truck, pick.place); // businesses.parking.townOncePerStay: the stay begins in this town
              parkForTheNight(w, truck, null, true);
              break;
            }
          }
          parkForTheNight(w, truck, site);
          break;
        }
        budget = hourEnd - resetAt;
        continue;
      }
      const key = legKey(w, truck);
      if (truck.legKey !== key) {
        truck.legKey = key;
        beginLeg(w, truck, placeRoute(w, truck.place, truck.targetPlace), now);
      }
      // businesses.parking.stopInTown: a company that chose the town doesn't set out, at a leg's start, on a run its hours
      // left can't finish with no site with room in reach: it sleeps here, the duty day closed now. With a full day's
      // hours it always sets out, so it never waits in a town for good. Only a leg the truck began idle at this town: one
      // a turn began this duty day (turnTruck's mile 0) drives on to a site or the shoulder (the red team, 0.24.1).
      if (cfg.businesses.parking.stopInTown && cfg.businesses.enabled && truck.companyId && legMile(truck) <= 1e-6 && companyById(w, truck.companyId).nightStop === "town" && !truck.turnedToday) {
        const fullDay = drivingLimitMin(w, truck, companyById(w, truck.companyId));
        const leg = placeRoute(w, truck.place, truck.targetPlace);
        const reachMi = (hosLeft / MINUTES_PER_HOUR) * (leg && leg.hours > 0 ? leg.miles / leg.hours : cfg.hos.avgMph);
        if (leg && hosLeft < fullDay - 1e-6 && truck.remainingMi > reachMi && !siteInReach(w, leg, 0, reachMi)) {
          truck.townNight = true;
          // The day's hours spent, as planNight's early stop spends them (below): no rule bills, pays, logs or tires on
          // these minutes (the weekly clock, the driver's pay and fatigue count driven minutes, the false log and the
          // fines read overMin, and the day reopens at zero before the truck drives). The full limit, not += hosLeft:
          // with the weekly clock binding, hosLeft is the cycle's remainder and the loop would come back here once per
          // remainder.
          truck.shiftDrivenMin = fullDay;
          if (cfg.hos.restHours > 0) truck.offDutySinceT = now;
          continue;
        }
      }
      // Driving on: a night in town chosen earlier and not slept (its duty day reset within the hour) no longer stands.
      if (truck.townNight) delete truck.townNight;
      // The road sets the pace: the route's miles over its hours, then the driver and the company's speed policy,
      // then the grades (roads.terrain): the leg's mountain miles run at the mountain speed.
      const route = placeRoute(w, truck.place, truck.targetPlace);
      const roadMph = route && route.hours > 0 ? route.miles / route.hours : cfg.hos.avgMph;
      const tr = cfg.roads.terrain;
      const grades = tr.enabled && truck.legMiles > 0 && truck.legMountainMi > 0 ? truck.legMiles / (truck.legMiles + truck.legMountainMi * (roadMph / tr.mountainMph - 1)) : 1;
      const mph = (truck.companyId ? mphFor(w, truck, companyById(w, truck.companyId), roadMph) : roadMph) * grades;
      let minutes = Math.min(budget, hosLeft, (truck.remainingMi / mph) * MINUTES_PER_HOUR);
      // R12: the break comes due after breakAfterHours of driving in the shift, a fuel stop every stopEveryMi; drive to it.
      const breakAfter = cfg.hos.breakAfterHours * MINUTES_PER_HOUR;
      const breakDue = cfg.hos.breakMinutes > 0 && truck.breakShiftT !== truck.shiftStartT && truck.shiftDrivenMin < breakAfter;
      if (breakDue) minutes = Math.min(minutes, breakAfter - truck.shiftDrivenMin);
      if (cfg.fuel.stopEveryMi > 0) minutes = Math.min(minutes, (Math.max(0, cfg.fuel.stopEveryMi - (truck.fuelMi ?? 0)) / mph) * MINUTES_PER_HOUR);
      let miles = Math.min(truck.remainingMi, (mph * minutes) / MINUTES_PER_HOUR);
      // The night ahead (sites.ts planNight): stop at the last site with room the hours still reach, early
      // if the next one is beyond them, and call the day done there.
      const stopAt = route ? planNight(w, truck, route, legMile(truck), (hosLeft / MINUTES_PER_HOUR) * mph, miles) : null;
      let dayDone = false;
      if (stopAt !== null) {
        miles = Math.max(0, Math.min(miles, stopAt - legMile(truck)));
        minutes = Math.min(minutes, (miles / mph) * MINUTES_PER_HOUR);
        dayDone = true;
      }
      const limit = truck.shiftDrivenMin + hosLeft;
      truck.remainingMi -= miles;
      if (miles > 0 && truck.townStay) delete truck.townStay; // driven on: the stay in town is over
      truck.shiftDrivenMin += minutes;
      if (cfg.hos.restHours > 0 && minutes > 0) truck.offDutySinceT = now + minutes;
      if (cfg.hos.breakMinutes > 0 && truck.breakShiftT !== truck.shiftStartT && truck.shiftDrivenMin >= breakAfter - 1e-6 && !dayDone && truck.remainingMi > 1e-6) {
        truck.breakShiftT = truck.shiftStartT!;
        truck.pauseMin = (truck.pauseMin ?? 0) + cfg.hos.breakMinutes;
      }
      if (cfg.fuel.stopEveryMi > 0) {
        truck.fuelMi = (truck.fuelMi ?? 0) + miles;
        if (truck.fuelMi >= cfg.fuel.stopEveryMi - 1e-6) {
          truck.fuelMi = 0;
          truck.pauseMin = (truck.pauseMin ?? 0) + cfg.fuel.stopMinutes;
        }
      }
      if (dayDone) truck.shiftDrivenMin = limit; // the hours are spent: the next pass through the loop parks
      creditDriving(w, truck, minutes);
      truck.overMin = Math.max(0, truck.shiftDrivenMin - legalDrivingMin(w, truck));
      if (cfg.hos.cycleHours > 0 && minutes > 0) {
        truck.cycleMin = (truck.cycleMin ?? 0) + minutes;
        truck.cycleLastT = now + minutes;
        if (truck.cycleMin > cycleLimitMin(w, truck)) truck.overMin = Math.max(truck.overMin, minutes); // past the weekly clock: a falsified log day
      }
      budget -= minutes;
      if (truck.status === "loaded") truck.loadedMi += miles;
      else truck.emptyMi += miles;
      truck.odometer += miles;
      if (truck.lease === "owned") truck.milesSinceRebuild += miles;
      if (truck.trailerId) addTrailerMiles(w, truck, miles); // assets: the trailer wears with its own miles
      creditMiles(w, truck, miles);
      if (miles > 0 && w.rng.ops.next() < (breakdownsPer1000Mi(cfg, truck) * managerBreakdownMult(w, companyById(w, truck.companyId)) * terrainBreakdownMult(w, truck) * miles) / 1000) breakDown(w, truck, w.t + (MINUTES_PER_HOUR - budget));
      if (truck.remainingMi <= 1e-6) truck.remainingMi = 0;
      // Enforcement and crashes (safety.ts): a crash ends the truck's hour; an out-of-service order stops it.
      if (miles > 0 && safetyTick(w, truck, miles, truck.legMiles > 0 ? 1 - truck.remainingMi / truck.legMiles : 1, w.t + (MINUTES_PER_HOUR - budget)) === "crash") break;
    }
  }
}

/**
 * A new leg: its length, tolls, highway share and terrain (roads.terrain) are read off the route; in
 * winter a leg over a pass may be held by a closure (a chain law) for a few hours before it moves. `at`: the game minute
 * the leg begins (the hour's start by default), for the stop's record (dispatcher.limits.record).
 */
export function beginLeg(w: World, truck: Truck, route: Route | null, at: number = w.t): void {
  const { cfg } = w;
  truck.legMiles = truck.remainingMi;
  truck.nextStation = 0;
  // The tolls still ahead: all of them on a fresh leg, the remaining share when a leg restarts midway (a theft, a reroute).
  truck.legTollFd = route && route.miles > 0 ? route.tollFd * Math.min(1, truck.remainingMi / route.miles) : 0;
  truck.legHighwayShare = route && route.miles > 0 ? route.highwayMi / route.miles : 0;
  const tr = cfg.roads.terrain;
  const t = tr.enabled && route ? routeTerrain(w.net.roads, route, tr) : NO_TERRAIN;
  truck.legClimbM = t.climbM;
  truck.legMountainMi = t.mountainMi;
  truck.legPassMi = t.passMi;
  if (tr.enabled && t.passMi > 0 && winterNow(w) && w.rng.ops.next() < 1 - dexp(-tr.closureOddsPerPassMi * t.passMi)) {
    const hours = w.rng.ops.int(tr.closureHours[0], tr.closureHours[1]);
    truck.breakdownMin += hours * MINUTES_PER_HOUR;
    noteStop(w, truck, "weather", townNear, at); // dispatcher.limits.record: the stop's cause (a person's company the switch binds)
    w.metrics.onPassClosure();
    if (truck.companyId) w.listener?.({ kind: "notice", companyId: truck.companyId, topic: "safety", text: `Truck ${truck.id}: weather has closed the pass for about ${hours} hours (chain law).`, tone: "bad", truckId: truck.id });
  }
}

/** Breakdown odds on grades (roads.terrain): the share of the leg on mountain grades lifts them. */
function terrainBreakdownMult(w: World, truck: Truck): number {
  const tr = w.cfg.roads.terrain;
  return tr.enabled && truck.legMiles > 0 ? 1 + tr.breakdownPerMountainShare * (truck.legMountainMi / truck.legMiles) : 1;
}

function arrive(w: World, truck: Truck, now: number): void {
  truck.remainingMi = 0;
  if (truck.status === "toPickup") {
    const load = w.loads.get(truck.loadId!)!;
    // Delivery windows (batch 2): at the shipper after its pickup closed, it's a no-show; the truck stands there empty.
    if (load.latestPickupT !== undefined && now > load.latestPickupT && windowsOn(w)) {
      noShow(w, load);
      arriveEmpty(w, truck);
      return;
    }
    startLoading(w, truck, load, now);
  }
  else if (truck.status === "loaded") startUnloading(w, truck, now);
  else arriveEmpty(w, truck);
}

/** A breakdown on the road; `at`, the game minute it happens, for the stop's record (dispatcher.limits.record). */
function breakDown(w: World, truck: Truck, at: number = w.t): void {
  const { breakdowns } = w.cfg;
  truck.breakdownMin = w.rng.ops.int(breakdowns.delayHours[0], breakdowns.delayHours[1]) * MINUTES_PER_HOUR;
  // Major repairs on an NPC lease are the lessor's (§Owned vs. leased).
  let bill = 0;
  if (truck.lease === "owned") {
    bill = w.rng.ops.int(breakdowns.repairFd[0], breakdowns.repairFd[1]);
    const company = companyById(w, truck.companyId);
    // Road service (businesses.ts): the nearest shop within reach comes out, or NPC road service; the drive out adds to the delay.
    const service = roadService(w, truck, company, bill);
    company.operating.costFd += service.paid;
    truck.breakdownMin += service.delayMin;
  }
  noteStop(w, truck, "breakdown", townNear, at); // dispatcher.limits.record: the stop's cause (a person's company the switch binds)
  w.listener?.({ kind: "breakdown", companyId: truck.companyId, truckId: truck.id, repairFd: bill });
  w.metrics.onBreakdown();
  // Delivery windows, batch 4: a breakdown that breaks the plan for the load booked ahead (windows.ts afterBreakdown);
  // windows.releaseCurrent: or for the load it's heading to.
  if (windowsOn(w) && (truck.nextLoadId !== undefined || (w.cfg.windows?.releaseCurrent === true && truck.status === "toPickup"))) afterBreakdown(w, truck);
}

/** The truck stands idle where its job ended, its job's figures cleared. */
function standIdle(w: World, truck: Truck): void {
  truck.status = "idle";
  truck.hub = truck.targetHub;
  truck.place = truck.targetPlace;
  truck.loadId = null;
  truck.idleRounds = 0;
  delete truck.turnedToday;
  truck.idleSinceDay = dayOf(w.t, w.cfg);
  truck.idleSinceT = w.t;
  truck.emptyMi = 0;
  truck.loadedMi = 0;
  truck.legKey = -1;
}

function setIdle(w: World, truck: Truck): void {
  standIdle(w, truck);
  // assets.swapAtNextIdle: a due truck ordered to replace this lease takes over now, before anything books it (dealer.ts).
  swapAtIdle(w, truck);
  // Delivery windows: the load booked ahead comes first; home time and a queued run home wait for the job after it.
  // labor.dueHomePlan (the director's ruling 17, amending §5 and 0.25.1 ruling 2): a load booked ahead is freight on, so a
  // due driver's days off wait for it as well, and start once they're home with nothing on and nothing booked; told as it goes.
  if (truck.nextLoadId !== undefined) {
    const told = w.cfg.labor.dueHomePlan?.enabled === true && homeTimeDue(w, truck) ? w.loads.get(truck.nextLoadId) : undefined;
    if (takeNextLoad(w, truck)) {
      if (told) homeTimeWaits(w, truck, told);
      return;
    }
  }
  homeArrival(w, truck);
  // labor.sendHomeToWork: the job in hand is done, so home to work now, no days off (unless the crew is going home for
  // days off anyway, which the home-time rules see to).
  if (truck.homeAfter === "work") {
    delete truck.homeAfter;
    const c = truck.companyId ? companyById(w, truck.companyId) : null;
    const resting = [truck.driverId, truck.coDriverId].some((id) => id > 0 && w.staff[id - 1]!.wantsHome);
    if (c && crewed(truck) && !resting && truck.hub !== c.homeHub) startEmptyRun(w, truck, c.homeHub);
  }
}

/** An empty run to a hub's place from where the truck stands (reposition_truck's, send_home's). */
export function startEmptyRun(w: World, truck: Truck, hub: number): void {
  truck.status = "repositioning";
  truck.targetHub = hub;
  truck.targetPlace = placeOfHub(hub);
  truck.remainingMi = placeLegMiles(w, truck.place, truck.targetPlace);
  truck.idleRounds = 0;
}

/**
 * businesses.parking.stopInTownMidLeg (option 1, the producer 2026-11-13): the night mid-leg in the town nearest the
 * truck's point, as a turn finds it (the nearest place, and the road miles to it at 1.2 × the great circle). When that
 * town lies ahead (nearer the leg's end than the truck), it's beyond the day's hours, so the nearest town not ahead of the
 * truck. The miles there and back count as driven: the leg's miles grow by both, so the trip settles them like any other
 * (fuel, pay, wear) and the truck resumes from the same point.
 */
export function nightInTown(w: World, truck: Truck, maxMi = Infinity): { place: number; offMi: number } | null {
  const pick = townForNight(w, truck, maxMi);
  if (pick === null) return null;
  // There and back: the leg is that much longer, on the trip's own settlement.
  truck.remainingMi += 2 * pick.offMi;
  truck.legMiles += 2 * pick.offMi;
  return pick;
}

/**
 * businesses.parking.townOncePerStay: the stay begins in `place`, the town the truck takes its night in, at its leg and
 * miles as they stand now (after nightInTown's detour). Off: nothing kept.
 */
function noteTownStay(w: World, truck: Truck, place: number): void {
  if (w.cfg.businesses.parking.townOncePerStay !== true) return;
  truck.townStay = { place, legKey: legKeyOf(w, truck), legMiles: truck.legMiles, remainingMi: truck.remainingMi };
}

/**
 * businesses.parking.townOncePerStay: the town the truck is staying in, if it has not driven since its night there (the
 * same leg, its legMiles and remainingMi as they were); null otherwise, or with the switch off. Reads only.
 */
export function townStayOf(w: World, truck: Truck): number | null {
  const s = truck.townStay;
  if (!s || w.cfg.businesses.parking.townOncePerStay !== true) return null;
  if (s.legKey !== legKeyOf(w, truck) || Math.abs(s.legMiles - truck.legMiles) > 1e-6 || Math.abs(s.remainingMi - truck.remainingMi) > 1e-6) return null;
  return s.place;
}

/** nightInTown's town for the truck's point on its leg, read only: the town and the miles to it, or null past `maxMi`. */
function townForNight(w: World, truck: Truck, maxMi: number): { place: number; offMi: number } | null {
  const [lat, lon] = truckLatLon(w, truck);
  const cosLat = dcos((lat * Math.PI) / 180);
  const sq = (p: { lat: number; lon: number }) => {
    const dy = p.lat - lat;
    const dx = (p.lon - lon) * cosLat;
    return dy * dy + dx * dx;
  };
  const end = w.net.places[truck.targetPlace]!;
  const toEnd = (p: { lat: number; lon: number }) => {
    const dy = p.lat - end.lat;
    const dx = (p.lon - end.lon) * cosLat;
    return dy * dy + dx * dx;
  };
  const mine = toEnd({ lat, lon });
  let best = -1;
  let bd = Infinity;
  let short = -1;
  let sd = Infinity;
  w.net.places.forEach((p, i) => {
    const d = sq(p);
    if (d < bd) {
      bd = d;
      best = i;
    }
    if (toEnd(p) >= mine && d < sd) {
      sd = d;
      short = i;
    }
  });
  const pick = toEnd(w.net.places[best]!) >= mine || short < 0 ? best : short;
  const offMi = Math.round(greatCircleMiles({ lat, lon }, w.net.places[pick]!) * 1.2);
  if (offMi > maxMi) return null; // too far off the leg: the shoulder, as before (the red team's finding 2)
  return { place: pick, offMi };
}

/**
 * Where a truck on a leg will sleep tonight, as planned now (the director's ruling 2 of 2026-12-11, rule 2), for the
 * page. Read only: it draws nothing and writes nothing. It runs the night rules of moveTrucks on the truck as it stands,
 * with the driving minutes it has left now (drivingMinutesLeft's figure, the weekly clock included, read without
 * opening a duty day) at the leg's pace as moveTrucks drives it (the route's, the driver's and the speed policy's, and
 * the grades'):
 * - "town" at the truck's own town (`offMi` 0): a night in town already chosen at the leg's start (Truck.townNight), or
 *   the leg's start rule (businesses.parking.stopInTown, "town" chosen, less than a full day's hours, the leg not
 *   finished within them and no site with room in reach);
 * - "site": the last site with room the hours reach (sites.ts planNight), or a site with room within a mile and a half of
 *   where they run out (sites.ts siteHere, as moveTrucks parks there), `mile` its mile on the leg. With the weekly clock
 *   tighter than the day, moveTrucks's stop at a site spends the clock's minutes and not the day's, and the truck drives
 *   on with what is left of both: the plan follows it there;
 * - "town" mid-leg (stopInTownMidLeg, "town" chosen): the town nightInTown would pick where the hours run out, and
 *   the miles off the leg to it (within stopInTownMaxMi);
 * - "shoulder": none of those; `place` the town nearest where the hours run out (for "near Amarillo"), `mile` that mile
 *   on the leg. A patrol's ticket there needs businesses.enabled, as parkForTheNight charges it.
 * Null when the truck is not on a leg (loaded, to its pickup, or running empty), has no company, is stopped (its stop
 * minutes, Truck.breakdownMin: a breakdown, out of service, weather, a police report; it sits past the duty reset and then
 * drives a fresh day, and the stop's own record, Truck.stop, says when it moves), finishes the leg within the hours it
 * has left, or has no driving minutes left now (its night is under way: Truck.restSite, Truck.townNight). With
 * businesses.parking.townOncePerStay, a truck with no driving minutes left that has not driven since its night in a town
 * (Truck.townStay) answers "town" at that town, `offMi` 0: the miles off the leg were taken at its first night there.
 * The plan can change: sites fill, the pace and the hours move, and a load or a turn changes the leg.
 */
export type NightPlan = { kind: "site"; siteId: number; mile: number } | { kind: "town"; place: number; offMi: number } | { kind: "shoulder"; place: number; mile: number };

export function nightPlanOf(w: World, truck: Truck): NightPlan | null {
  if (truck.status !== "loaded" && truck.status !== "toPickup" && truck.status !== "repositioning") return null;
  if (!truck.companyId) return null;
  if (truck.breakdownMin > 0) return null; // stopped: today's hours are not tonight's
  const { cfg } = w;
  const c = companyById(w, truck.companyId);
  const k = cfg.businesses;
  const town = k.enabled && k.parking.stopInTown && c.nightStop === "town";
  if (town && truck.townNight) return { kind: "town", place: truck.place, offMi: 0 };
  const route = placeRoute(w, truck.place, truck.targetPlace);
  if (!route) return null;
  // A leg not yet begun (its first hour's move runs beginLeg) is read as beginLeg will set it: its miles from here, and
  // its mountain miles off the route.
  const tr = cfg.roads.terrain;
  const v: Truck = truck.legKey === legKeyOf(w, truck) ? truck : { ...truck, legMiles: truck.remainingMi, legMountainMi: tr.enabled ? routeTerrain(w.net.roads, route, tr).mountainMi : 0 };
  // drivingMinutesLeft, read without opening a new duty day (a day whose reset has passed reads as fresh).
  const resetAt = dutyResetAt(w, truck);
  const fresh = resetAt === null || w.t >= resetAt;
  const limit = drivingLimitMin(w, truck, c);
  let dayLeft = limit - (fresh ? 0 : truck.shiftDrivenMin);
  let cycleLeft = Infinity;
  if (cfg.hos.cycleHours > 0 && limit <= legalDrivingMin(w, truck)) {
    const restarted = truck.cycleLastT !== undefined && w.t - truck.cycleLastT >= cfg.hos.restartHours * MINUTES_PER_HOUR;
    cycleLeft = cycleLimitMin(w, truck) - (restarted ? 0 : (truck.cycleMin ?? 0));
  }
  let hosLeft = Math.min(dayLeft, cycleLeft);
  if (hosLeft <= 1e-9) {
    // businesses.parking.townOncePerStay: a night under way in a town the truck has stayed in since its night there (no
    // further miles off the leg: they were taken at the first night).
    const stay = townStayOf(w, truck);
    return stay !== null ? { kind: "town", place: stay, offMi: 0 } : null;
  }
  const roadMph = route.hours > 0 ? route.miles / route.hours : cfg.hos.avgMph;
  const mile = legMile(v);
  // The leg's start rule (moveTrucks): its reach at the road's pace, as moveTrucks reads it there.
  const turned = !fresh && truck.turnedToday === true;
  if (town && mile <= 1e-6 && !turned) {
    const startReach = (hosLeft / MINUTES_PER_HOUR) * roadMph;
    if (hosLeft < limit - 1e-6 && truck.remainingMi > startReach && !siteInReach(w, route, 0, startReach)) return { kind: "town", place: truck.place, offMi: 0 };
  }
  const grades = tr.enabled && v.legMiles > 0 && v.legMountainMi > 0 ? v.legMiles / (v.legMiles + v.legMountainMi * (roadMph / tr.mountainMph - 1)) : 1;
  const mph = mphFor(w, truck, c, roadMph) * grades;
  if (mph <= 0) return null;
  let from = mile;
  for (let pass = 0; ; pass++) {
    const reach = (hosLeft / MINUTES_PER_HOUR) * mph;
    if (truck.remainingMi - (from - mile) <= reach + 1e-9) return null; // the leg ends within the hours
    const stop = planNight(w, v, route, from, reach, reach);
    const at = stop === null ? undefined : sitesAlong(w, route).find((x) => x.mile === stop);
    if (stop !== null && at) {
      // moveTrucks ends the day at the site by the minutes it read (Job C of 2026-12-11): with the weekly clock the
      // tighter, those are the clock's and not the day's, so the day keeps the difference and the truck drives on from
      // the site with what is left of both. A few passes at most: each spends the clock's minutes.
      if (cycleLeft < dayLeft - 1e-9 && pass < 8) {
        dayLeft -= cycleLeft;
        cycleLeft -= ((stop - from) / mph) * MINUTES_PER_HOUR;
        hosLeft = Math.min(dayLeft, cycleLeft);
        from = stop;
        if (hosLeft > 1e-9) continue;
      }
      return { kind: "site", siteId: at.site, mile: stop };
    }
    // Where the hours run out: the truck's point that many miles on. moveTrucks parks at a site with room within a mile
    // and a half of it (sites.ts siteHere) before it looks for a town or takes the shoulder (Job C of 2026-12-11: a site
    // just past the hours' reach, which planNight leaves out, was read as the shoulder).
    const end = from + reach;
    const atEnd = siteHere(w, route, end);
    if (atEnd && atEnd.parked < atEnd.spaces) return { kind: "site", siteId: atEnd.id, mile: sitesAlong(w, route).find((x) => x.site === atEnd.id)?.mile ?? end };
    const there: Truck = { ...v, remainingMi: truck.remainingMi - (end - mile) };
    if (town && k.parking.stopInTownMidLeg && end > 1e-6) {
      const pick = townForNight(w, there, k.parking.stopInTownMaxMi ?? Infinity);
      if (pick !== null) return { kind: "town", place: pick.place, offMi: pick.offMi };
    }
    return { kind: "shoulder", place: nearestTown(w, there).place, mile: end };
  }
}

/**
 * labor.turnWhileEmpty: a truck running empty turns for another hub from where it is now. It pays for the miles so far
 * (as a run's end does), stands at the town nearest its point on the leg (risk.ts truckLatLon) plus the miles to it,
 * and starts the new run from there.
 */
export function turnTruck(w: World, truck: Truck, hub: number): void {
  const { place: best, offMi: off } = nearestTown(w, truck);
  companyById(w, truck.companyId).operating.costFd += payTripCosts(w, truck, `turn:${truck.id}`);
  truck.place = best;
  truck.hub = w.net.places[best]!.market;
  // businesses.parking.stopInTown: this leg began at a turn, so tonight's town rule doesn't apply to it (moveTrucks).
  if (w.cfg.businesses.parking.stopInTown) truck.turnedToday = true;
  startEmptyRun(w, truck, hub);
  truck.remainingMi += off;
  truck.legMiles = truck.remainingMi;
  truck.legKey = -1;
}

/** The town nearest a moving truck's point on its leg (risk.ts truckLatLon), and the road miles to it at 1.2 × the great circle. */
export function nearestTown(w: World, truck: Truck): { place: number; offMi: number } {
  const [lat, lon] = truckLatLon(w, truck);
  let best = truck.place;
  let bd = Infinity;
  const cosLat = dcos((lat * Math.PI) / 180); // dcos and products, not Math.cos and **: each engine has its own (data/dmath.ts)
  w.net.places.forEach((p, i) => {
    const dy = p.lat - lat;
    const dx = (p.lon - lon) * cosLat;
    const d = dy * dy + dx * dx;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return { place: best, offMi: Math.round(greatCircleMiles({ lat, lon }, w.net.places[best]!) * 1.2) };
}

/**
 * An empty run's miles, hours and cost, from where the truck stands when `fromHub` is its hub (the run the engine drives:
 * its town to the hub's place, placeLegMiles; a truck running empty with labor.turnWhileEmpty from the town nearest its
 * point on the leg plus the miles to it, as turnTruck turns it), else hub to hub. The cost is fuel and the driver's pay
 * for the miles empty (economics.ts tripCost) and the tolls. The page prices every empty run by this. Reads only.
 *
 * `cashFd`: what the run takes from the company's cash when it is driven as one empty leg and settled on arrival, as
 * payTripCosts charges it (emptyRunCash): the fuel (the climb's too, less the fleet and stake discounts), the
 * maintenance (with its sales tax and the hub's shop), the driver's pay less the owner's draw (economics.ts ownerDrawFd:
 * an owner who drives keeps it in the company), and the tolls. `costFd` is tripCost's fuel and driver's pay in full,
 * and the tolls: no maintenance, no climb, no fleet or stake discount, no shop markup or sales tax, and the owner's draw
 * not taken off. So the two differ by all of those: for an owner who drives `cashFd` is usually the smaller (the pay
 * stays in the company), and for a hired driver usually the larger (the maintenance and the climb, less the discounts).
 * The run test's cash cap (truckSits.ts payingMoves.fails) reads `cashFd`. With dispatcher.limits.legCash on, `cashFd` is
 * legCash's reading of the run, the fuel tax, the expected repairs and the idling at its nights (emptyRunStops) with it.
 */
export function emptyRunCost(w: World, truck: Truck, fromHub: number, toHub: number): { mi: number; hours: number; costFd: number; cashFd: number; parts: { fuel: number; wages: number; tolls: number } } {
  const here = fromHub === truck.hub;
  const turn = here && truck.status === "repositioning" && w.cfg.labor.turnWhileEmpty ? nearestTown(w, truck) : null;
  const from = turn ? turn.place : truck.place;
  const off = turn ? turn.offMi : 0;
  const to = placeOfHub(toHub);
  const mi = here ? placeLegMiles(w, from, to) + off : hubMiles(w, fromHub, toHub);
  const run = tripCost(w.cfg, truck, fuelPrice(w), mi, 0);
  const hours = here && from !== to ? placeHours(w, from, to) + off / w.cfg.hos.avgMph : mi / w.cfg.hos.avgMph;
  const parts = { fuel: run.fuel, wages: run.wages, tolls: here ? placeToll(w, from, to) : hubToll(w, fromHub, toHub) };
  const route = here ? (from === to ? null : placeRoute(w, from, to)) : hubRoute(w, fromHub, toHub);
  const billHub = here ? truck.hub : fromHub;
  // dispatcher.limits.legCash: the run as the ledger posts it (legCash), the fuel tax, the expected repairs and the nights'
  // idling with it.
  const cashFd = w.cfg.dispatcher.limits.legCash?.enabled === true ? legCash(w, truck, { emptyMi: mi, loadedMi: 0, route, legMi: mi, billHub, stops: emptyRunStops(w, truck, hours, mi) }).totalFd : emptyRunCash(w, truck, billHub, mi, route);
  return { mi, hours, costFd: parts.fuel + parts.wages + parts.tolls, cashFd, parts };
}

/**
 * What a leg takes from its company's cash as the ledger posts it (legCash), FD, in parts: the fuel (`fuelFd`, the climb's
 * too, less the fleet, stake and lock discounts); the idling at the leg's nights (`idleFuelFd`, sites.ts parkForTheNight)
 * and a loaded reefer's unit parked (`reeferFuelFd`, equipment.ts reeferUnit), less the stake and lock discounts; the
 * gallons of all three; the fuel tax on those gallons (`fuelTaxFd`, costs.fuelTax, charged at the month's close); the
 * maintenance billed at the settling market's shop with its sales tax (`maintenanceFd`); the expected repairs
 * (`repairsFd`); the tolls (`tollsFd`); the drivers' pay that leaves the company (`wagesFd`) and the owner's own pay, which
 * stays (`drawFd`, economics.ts ownerDrawFd); `totalFd`, all but the draw.
 */
export interface LegCash {
  fuelFd: number;
  idleFuelFd: number;
  reeferFuelFd: number;
  gallons: number;
  fuelTaxFd: number;
  maintenanceFd: number;
  repairsFd: number;
  tollsFd: number;
  wagesFd: number;
  drawFd: number;
  totalFd: number;
}

/**
 * The miles one settlement pays for (payTripCosts): `emptyMi` then `loadedMi`, driven as one run with `route` the leg
 * driven last and `legMi` its miles as the truck set out on it (Truck.legMiles: a load's miles for its loaded leg, an
 * empty run's own). `pickupRoute`, for a load, the empty leg to the pickup (its grades for the breakdown odds). `billHub`,
 * where the truck stands at the settlement, whose shop bills the maintenance (a load's origin; an empty run's start).
 */
export interface LegSpec {
  emptyMi: number;
  loadedMi: number;
  route: Route | null;
  legMi: number;
  pickupRoute?: Route | null;
  billHub: number;
  /** The leg's nights and a loaded reefer's parked minutes (LegStops; trips.ts loadStops, emptyRunStops); absent, none. */
  stops?: LegStops;
}

/**
 * What a leg stands still for that the ledger charges: the nights it stands for its hours (`nights`, sites.ts
 * parkForTheNight's idling, each night once), those of them with the load aboard (`loadedNights`, a reefer's unit runs
 * equipmentOps.nightHours of each), and the minutes it waits at the receiver's gate with the load aboard (`gateMin`, a
 * reefer's unit runs through them: docks.ts deliveryWait).
 */
export interface LegStops {
  nights: number;
  loadedNights: number;
  gateMin: number;
}

/** A truck as legCash reads it: the spec, and where it has them its company, its drivers, its place and its upgrades. */
export type LegTruck = TruckSpec & Partial<Pick<Truck, "companyId" | "driverId" | "coDriverId" | "place" | "mods">>;

/**
 * The cash `leg` takes from the truck's company when it is settled, as payTripCosts and billService post it, read only (no
 * posting, no lock's budget counted). Fuel: tripCost's gallons (loaded and empty miles) and the climb's: the meters
 * climbed on the leg driven last (roads.terrain) × the share of it these miles are, weighted by the loaded share of the
 * miles between equipmentOps' loaded and empty climb; at `price`, less the fleet discount (scale.ts) and the stake's
 * (staking.ts: the lock's discount as it stands with lock discounts on). The fuel tax on those gallons. Maintenance:
 * tripCost's, the maintenance manager's cut, the same discounts, billed at `billHub`'s shop as billService prices it (the
 * company's own at its parts share, another's at its markup) with the sales tax. Expected repairs: wear.ts
 * expectedRepairPerMile (0 for a truck not owned) × the maintenance manager's cut of the breakdown odds × each leg's
 * miles at its grades' odds (roads.terrain breakdownPerMountainShare), at road service's price with no shop in reach
 * (businesses.roadService.npcMarkup, list with businesses off) with the sales tax. The tolls: the leg driven last's, the
 * share these miles cover (beginLeg, payTripCosts). The drivers' pay less the owner's draw. With `leg.stops`: the idling
 * at the leg's nights and a loaded reefer's unit parked (LegStops), the gallons with the rest. Fuel bought at the
 * company's own station or truck stop leaves it the margin, and a shop in reach of a breakdown may come out cheaper than
 * road service; this takes off neither. A night at a player's truck stop (its idling multiplier and its price), a night in
 * a town's detour, a shoulder's ticket and a flatbed's damage claim are not read.
 */
export function legCash(w: World, truck: LegTruck, leg: LegSpec, price: number = fuelPrice(w)): LegCash {
  const cfg = w.cfg;
  const c = truck.companyId ? w.companies[truck.companyId - 1] : undefined;
  const driven = leg.emptyMi + leg.loadedMi;
  const cost = tripCost(cfg, truck, price, driven, leg.loadedMi);
  const tr = cfg.roads.terrain;
  const ops = cfg.equipmentOps;
  const loadedShare = driven > 0 ? leg.loadedMi / driven : 0;
  const weight = ops.enabled ? loadedShare * ops.loadedClimbMult + (1 - loadedShare) * ops.emptyClimbMult : 1;
  const terrain = tr.enabled && leg.route ? routeTerrain(w.net.roads, leg.route, tr) : NO_TERRAIN;
  const climbGal = tr.enabled && leg.legMi > 0 ? tr.fuelGalPerClimbM * terrain.climbM * Math.min(1, driven / leg.legMi) * weight : 0;
  const keep = c ? 1 - stakeDiscount(w, c) : 1;
  const scale = c ? scaleDiscount(w, c) : 0;
  const lock = (gross: number, tiered: number): number => (c && locksOn(w) ? gross - peekDiscount(w, c, gross) : tiered);
  const gross = cost.fuel + climbGal * price;
  const fuelFd = lock(gross * (1 - scale), gross * keep * (1 - scale));
  // The leg's nights (sites.ts parkForTheNight: idleFuelGalPerDay, half with an APU, at a rest area or on the shoulder) and
  // a loaded reefer's unit at those nights and at the receiver's gate (equipment.ts reeferUnit), at `price` less the stake
  // discount (lockCost), no fleet discount.
  const st = leg.stops;
  const idleGal = st ? st.nights * cfg.costs.idleFuelGalPerDay * (truck.mods?.apu ? 0.5 : 1) : 0;
  const reeferGal = st && ops.enabled && truck.trailer === "reefer" ? ((st.loadedNights * ops.nightHours * MINUTES_PER_HOUR + st.gateMin) / MINUTES_PER_HOUR) * ops.reeferUnitGalPerHour : 0;
  const idleFuelFd = idleGal > 0 ? lock(idleGal * price, idleGal * price * keep) : 0;
  const reeferFuelFd = reeferGal > 0 ? lock(reeferGal * price, reeferGal * price * keep) : 0;
  const gallons = cost.gallons + climbGal + idleGal + reeferGal;
  const fuelTaxFd = cfg.costs.fuelTax.enabled ? gallons * cfg.costs.fuelTax.perGal : 0;
  const mgr = c ? managerMaintenanceMult(w, c) : 1;
  const listFd = lock(cost.maintenance * mgr, cost.maintenance * keep * mgr);
  let bill = listFd;
  const shop = c && listFd > 0 ? shopAt(w, leg.billHub, c.id) : null;
  if (shop && (shop.kind === "shop" || shop.kind === "truckStop")) {
    const partsFd = listFd * cfg.businesses.kinds[shop.kind].partsShare;
    bill = shop.ownerId === c!.id ? partsFd : Math.max(partsFd, listFd * shop.markup);
  }
  const maintenanceFd = bill > 0 ? bill + salesTaxOn(w, bill) : 0;
  // Expected repairs: the leg driven last at its grades' odds, the miles before it (a load's empty leg) at theirs.
  const perMi = expectedRepairPerMile(cfg, truck) * (c ? managerBreakdownMult(w, c) : 1);
  let repairsFd = 0;
  if (perMi > 0 && driven > 0) {
    const odds = (route: Route | null | undefined, mi: number): number => (tr.enabled && route && mi > 0 ? 1 + tr.breakdownPerMountainShare * (routeTerrain(w.net.roads, route, tr).mountainMi / mi) : 1);
    const lastMi = leg.pickupRoute !== undefined ? leg.loadedMi : driven;
    const listRepair = perMi * (lastMi * odds(leg.route, leg.legMi) + (driven - lastMi) * odds(leg.pickupRoute, driven - lastMi));
    const priced = listRepair * (cfg.businesses.enabled ? cfg.businesses.roadService.npcMarkup : 1);
    repairsFd = priced + salesTaxOn(w, priced);
  }
  const tollsFd = leg.route && leg.route.miles > 0 && leg.legMi > 0 ? leg.route.tollFd * Math.min(1, leg.legMi / leg.route.miles) * Math.min(1, driven / leg.legMi) : 0;
  const drawFd = Math.min(cost.wages, ownerDrawFd(w, { driverId: truck.driverId ?? 0, coDriverId: truck.coDriverId ?? 0, wagePerMile: truck.wagePerMile, trailer: truck.trailer }, driven));
  const wagesFd = cost.wages - drawFd;
  return { fuelFd, idleFuelFd, reeferFuelFd, gallons, fuelTaxFd, maintenanceFd, repairsFd, tollsFd, wagesFd, drawFd, totalFd: fuelFd + idleFuelFd + reeferFuelFd + fuelTaxFd + maintenanceFd + repairsFd + tollsFd + wagesFd };
}

/**
 * A load as the ledger settles it (legCash): the empty run of `dhMi` from where the truck stands (`truck.place`) to the
 * pickup and the loaded miles, settled together at delivery with the maintenance billed at the load's origin; the loaded
 * leg is the load's route between its places, `load.miles` long. The ledger posts the climb and the tolls of the leg
 * driven last, so the empty leg's own tolls and climb are not in it. For a truck of the fleet (or a plan's copy of one), the
 * nights and a reefer's parked minutes as loadStops reads them.
 */
export function loadLegCash(w: World, truck: LegTruck, load: Load, dhMi: number, price: number = fuelPrice(w)): LegCash {
  const route = placeRoute(w, load.originPlace, load.destPlace);
  const pickupRoute = truck.place !== undefined && dhMi > 0 && truck.place !== load.originPlace ? placeRoute(w, truck.place, load.originPlace) : null;
  const stops = hasClocks(truck) ? loadStops(w, truck, load, dhMi) : undefined;
  return legCash(w, truck, { emptyMi: dhMi, loadedMi: load.miles, route, legMi: load.miles, pickupRoute, billHub: load.origin, ...(stops ? { stops } : {}) }, price);
}

/** A truck legCash's callers pass with its hours' clocks and place (a truck of the fleet, or windows.ts dispatchPlan's copy). */
const hasClocks = (t: LegTruck): t is Truck => typeof (t as Partial<Truck>).shiftDrivenMin === "number" && typeof (t as Partial<Truck>).id === "number" && t.place !== undefined;

/**
 * What a load taken now stands still for (LegStops), read from the truck's hours as windows.ts Run plans them with the
 * dwells and a missed slot's wait at the middle of their ranges and no planning margin: the empty run to the pickup when
 * the truck is not there (`dhMi` over 0), then the haul (the waits for the ready time and the dock, the loading, the
 * loaded drive). `nights`: the run's nights (Run.nights) on both legs; `loadedNights`: those on the haul. `gateMin`, for
 * appointment freight with docks on and a reefer: the wait at the receiver docks.ts deliveryWait gives at the run's
 * arrival, against the slot startJob would set from now (jobSchedule, docks.ts slotAt), or the load's own where the truck
 * holds it. The run does not read the early stop the ledger's day can make at the last site with room on the way
 * (sites.ts planNight, with truck-stop sites on): where that stop costs the truck a night, `nights` reads short of the
 * nights the ledger charges (sites.ts parkForTheNight). Reads only.
 */
export function loadStops(w: World, truck: Truck, load: Load, dhMi: number): LegStops {
  const run = Run.start(w, truck, false, true, legClockOn(w));
  if (dhMi > 0 && truck.place !== load.originPlace) run.leg(truck.place, load.originPlace);
  const empty = run.nights;
  const { arrive } = run.haul(load);
  const loadedNights = run.nights - empty;
  let gateMin = 0;
  const k = w.cfg.docks;
  if (w.cfg.equipmentOps.enabled && truck.trailer === "reefer" && k.enabled) {
    const own = load.truckId === truck.id && load.slotT > 0;
    const plan = own ? null : jobSchedule(w, truck.place, load, dhMi, w.t);
    const slot = plan ? slotAt(w, load, plan.start + plan.transitMin + plan.dwellMin) : load.slotT;
    const a = k.appointment;
    if (slot > 0 && arrive < slot - a.earlyMinutes) gateMin = slot - a.earlyMinutes - arrive;
    else if (slot > 0 && arrive > slot + a.graceMinutes) gateMin = ((a.nextSlotHours[0] + a.nextSlotHours[1]) / 2) * MINUTES_PER_HOUR;
  }
  return { nights: run.nights, loadedNights, gateMin };
}

/**
 * dispatcher.limits.legCash.offDutyClock: the leg reader's run (loadStops, emptyRunStops) reads the truck's hours as its own
 * clocks give them back (windows.ts Run.start's `ledger`): the day's after hos.restHours since it last drove, across every
 * stop and wait together, and one night a shift.
 */
const legClockOn = (w: World): boolean => w.cfg.dispatcher.limits.legCash?.offDutyClock === true;

/** The nights an empty run of `mi` miles over `hours` of the road stands for, from the truck's hours now (Run.nights). Reads only. */
export function emptyRunStops(w: World, truck: Truck, hours: number, mi: number): LegStops {
  const run = Run.start(w, truck, false, true, legClockOn(w));
  run.drive(hours * MINUTES_PER_HOUR, mi);
  return { nights: run.nights, loadedNights: 0, gateMin: 0 };
}

/**
 * The cash an empty leg of `mi` miles along `route` takes when it is settled (payTripCosts, read only: no posting, no
 * lock's budget counted). Fuel: tripCost's gallons empty and the climb's (roads.terrain, at equipmentOps' empty weight),
 * at the fuel price, less the fleet discount (scale.ts) and the stake's (staking.ts lockCost's tiers; with lock discounts
 * on, the lock's discount as it stands). Maintenance: tripCost's, the maintenance manager's cut, the same discounts,
 * billed at `hub`'s shop as businesses.ts billService prices it (the company's own shop at its parts share, another's
 * at its markup) with the sales tax. The driver's pay less the owner's draw. The tolls: the leg's, as beginLeg sets them.
 * Fuel bought at the company's own station or truck stop leaves it the margin, which this does not take off.
 */
function emptyRunCash(w: World, truck: Truck, hub: number, mi: number, route: Route | null): number {
  const c = truck.companyId !== 0 ? w.companies[truck.companyId - 1] : undefined;
  const price = fuelPrice(w);
  const cost = tripCost(w.cfg, truck, price, mi, 0);
  const tr = w.cfg.roads.terrain;
  const ops = w.cfg.equipmentOps;
  const weight = ops.enabled ? ops.emptyClimbMult : 1;
  const climbM = tr.enabled && route ? routeTerrain(w.net.roads, route, tr).climbM : 0;
  const climbGal = tr.enabled && mi > 0 ? tr.fuelGalPerClimbM * climbM * weight : 0;
  const keep = c ? 1 - stakeDiscount(w, c) : 1;
  const scale = c ? scaleDiscount(w, c) : 0;
  const lock = (gross: number, tiered: number): number => (c && locksOn(w) ? gross - peekDiscount(w, c, gross) : tiered);
  const fuel = lock((cost.fuel + climbGal * price) * (1 - scale), (cost.fuel + climbGal * price) * keep * (1 - scale));
  const mgr = c ? managerMaintenanceMult(w, c) : 1;
  const listFd = lock(cost.maintenance * mgr, cost.maintenance * keep * mgr);
  let maintenance = 0;
  if (listFd > 0) {
    const shop = c ? shopAt(w, hub, c.id) : null;
    let bill = listFd;
    if (shop && (shop.kind === "shop" || shop.kind === "truckStop")) {
      const partsFd = listFd * w.cfg.businesses.kinds[shop.kind].partsShare;
      bill = shop.ownerId === c!.id ? partsFd : Math.max(partsFd, listFd * shop.markup);
    }
    maintenance = bill + salesTaxOn(w, bill);
  }
  const draw = Math.min(cost.wages, ownerDrawFd(w, truck, mi));
  const tolls = route && route.miles > 0 ? route.tollFd * Math.min(1, mi / route.miles) : 0;
  return fuel + maintenance + cost.wages - draw + tolls;
}

/** Where standAtTown would stop the truck now, and the empty miles it would sink (reads only; the release's Confirm). */
export function releaseStopOf(w: World, truck: Truck): { place: number; sunkMi: number } {
  if (truck.status === "loading") return { place: truck.place, sunkMi: truck.emptyMi > 0 ? truck.emptyMi : 0 }; // at the dock (finding 3)
  return truck.emptyMi > 0 ? { place: nearestTown(w, truck).place, sunkMi: truck.emptyMi } : { place: truck.place, sunkMi: 0 };
}

/**
 * windows.releaseCurrent (the director's sprint §1): a truck whose load was released before pickup stops at the town
 * nearest its point on the leg, as a turn finds it: the miles so far are paid (sunk, and the release's notice says them),
 * and it runs empty to the town and stands there. One that hasn't rolled yet stands where it is. A load booked ahead
 * comes first once it stands (setIdle). Returns the town and the empty miles sunk.
 */
export function standAtTown(w: World, truck: Truck): { place: number; sunkMi: number } {
  const sunkMi = truck.emptyMi;
  truck.loadId = null;
  // The idle clock (dispatcherLimits.ts noLoadFor) starts again at a release, as the truck's idle clock does.
  if (truck.companyId !== 0 && noLoadClockOn(w, companyById(w, truck.companyId))) truck.sitSinceT = w.t;
  if (truck.status === "loading") {
    // Waiting at the shipper's dock before the load is ready (the red team's 0.25.3 pass, finding 3): it stands in the
    // shipper's town, the empty miles there paid and sunk.
    truck.dwellMin = 0;
    abandonLeg(w, truck);
    return { place: truck.place, sunkMi: sunkMi > 0 ? sunkMi : 0 };
  }
  if (!(sunkMi > 0)) {
    abandonLeg(w, truck);
    return { place: truck.place, sunkMi: 0 };
  }
  const { place, offMi } = nearestTown(w, truck);
  companyById(w, truck.companyId).operating.costFd += payTripCosts(w, truck, `release:${truck.id}`);
  truck.place = place;
  truck.hub = w.net.places[place]!.market;
  truck.status = "repositioning";
  truck.targetPlace = place;
  truck.targetHub = truck.hub;
  truck.remainingMi = offMi;
  truck.legMiles = offMi;
  truck.legKey = -1;
  truck.idleRounds = 0;
  if (w.cfg.businesses.parking.stopInTown) truck.turnedToday = true; // the leg began at a stop, as a turn's does
  return { place, sunkMi };
}

/** Pays operating costs for the miles driven since the last settlement. Returns their total. */
export function payTripCosts(w: World, truck: Truck, ref: string): number {
  const acct = companyAccount(truck.companyId);
  const driven = truck.emptyMi + truck.loadedMi;
  const price = fuelPrice(w);
  const c = tripCost(w.cfg, truck, price, driven, truck.loadedMi);
  // The climb (roads.terrain): gallons for the meters climbed on this leg, the share these miles are of it.
  const tr = w.cfg.roads.terrain;
  // Weight (equipmentOps): a loaded trailer climbs harder than an empty one.
  const ops = w.cfg.equipmentOps;
  const loadedShare = driven > 0 ? truck.loadedMi / driven : 0;
  const weight = ops.enabled ? loadedShare * ops.loadedClimbMult + (1 - loadedShare) * ops.emptyClimbMult : 1;
  const climbGal = tr.enabled && truck.legMiles > 0 ? tr.fuelGalPerClimbM * truck.legClimbM * Math.min(1, driven / truck.legMiles) * weight : 0;
  // Tolls come due with the miles: the share of the leg's tolls these miles cover.
  const tolls = truck.legMiles > 0 ? Math.min(truck.legTollFd, truck.legTollFd * (driven / truck.legMiles)) : 0;
  truck.legTollFd -= tolls;
  truck.emptyMi = 0;
  truck.loadedMi = 0;
  // Locked FD earns its discount on fuel and maintenance (staking.ts); wages and tolls are what they are.
  const company = companyById(w, truck.companyId);
  const keep = 1 - stakeDiscount(w, company);
  company.fuelGalMonth += c.gallons + climbGal; // taxed at the month's close (fuelTax.ts)
  // Fuel at the hub's player station if there is one (businesses.ts), else the pump; maintenance at
  // the hub's shop or the NPC shop, leaner with a maintenance manager (labor.ts).
  // A big fleet buys fuel at a fleet discount (scale.ts).
  const fuel = lockCost(w, company, (c.fuel + climbGal * price) * (1 - scaleDiscount(w, company)), () => (c.fuel + climbGal * price) * keep * (1 - scaleDiscount(w, company)));
  payLegFuel(w, company, truck, fuel, driven, ref); // the block rule: the origin, then the truck stops the leg passes
  // The owner's draw (economics.ts ownerDrawFd; Jeff, 2026-11-04): the owner's own pay stays with the company, a hired driver's goes out.
  const draw = Math.min(c.wages, ownerDrawFd(w, truck, driven));
  if (c.wages - draw > 1e-9) w.ledger.post(w.t, acct, "sink:driver_wages", c.wages - draw, ref);
  company.ownerDrawFd += draw;
  const maintenance = serviceBill(w, company, truck.hub, lockCost(w, company, c.maintenance * managerMaintenanceMult(w, company), () => c.maintenance * keep * managerMaintenanceMult(w, company)), "maintenance", ref);
  w.ledger.post(w.t, acct, "sink:tolls", tolls, ref);
  // Insurance isn't per trip: the yearly policy is billed weekly (insurance.ts).
  return fuel + maintenance + c.wages - draw + tolls;
}

function arriveEmpty(w: World, truck: Truck): void {
  companyById(w, truck.companyId).operating.costFd += payTripCosts(w, truck, `reposition:${truck.id}`);
  carryNoLoadClock(w, truck); // the idle clock runs on over every empty move (dispatcherLimits.ts noLoadFor)
  setIdle(w, truck);
}

/** Stops a truck short of where it was headed (its load re-posted): it pays for the miles so far and is idle back at the hub it left. */
export function abandonLeg(w: World, truck: Truck): void {
  companyById(w, truck.companyId).operating.costFd += payTripCosts(w, truck, `abandon:${truck.id}`);
  truck.targetHub = truck.hub;
  truck.targetPlace = truck.place;
  truck.remainingMi = 0;
  setIdle(w, truck);
}

/**
 * Whoever owes for a delivered load pays `payee` `gross`: the broker (who is paid
 * by its NPC shipper, minus the odd default), the player shipper (paid by the NPC
 * market for the goods), or the NPC shipper directly. `factor` is what a late hot
 * load still pays of the full amount.
 */
function collectUpstream(w: World, load: Load, payee: Company, gross: number, factor: number, ref: string, leased = false): Receivable | null {
  const { cfg } = w;
  const payeeAcct = companyAccount(payee.id);
  const truckId = load.truckId ?? undefined;
  let paper: Receivable | null = null;
  // The factoring log: brokered and direct NPC freight, and what it paid the carrier.
  if (cfg.token.payment.enabled && load.shipperId === null) {
    const side = factoringLog(w)[load.brokerId !== null ? "brokered" : "direct"];
    side.loads++;
    side.payFd += gross;
    side.miles += load.miles;
  }
  if (load.brokerId !== null) {
    const broker = companyById(w, load.brokerId);
    const brokerAcct = companyAccount(broker.id);
    // Credit risk: some NPC shippers don't pay, more often in a downturn. The
    // broker owes its carrier either way.
    const { brokerRisk } = cfg;
    const slump = Math.max(0, 1 - w.feeds.cycle(dayOf(w.t, cfg)));
    const defaulted = w.rng.ops.next() < brokerRisk.defaultRate * (1 + brokerRisk.downturnSensitivity * slump);
    // Player brokerages (brokerage.ts): a load its owner's own carrier hauled counts once per person, for the carrier.
    const ownHaul = samePerson(w, broker.id, payee.id);
    // brokerage.tenderWalk: on its own carrier's haul the brokerage is paid what the shipper tendered the load at.
    const billed = (ownHaul ? tenderedRate(load) : load.shipperRate) * load.miles * factor;
    if (!defaulted) {
      bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee: broker, amountFd: billed, ref, npcKind: npcPayKind(load) });
      w.ledger.post(w.t, brokerAcct, "sink:board_fee", lockCost(w, broker, cfg.board.posterFeePct * billed, () => cfg.board.posterFeePct * billed * (1 - stakeDiscount(w, broker))), ref);
      if (!ownHaul) awardMiles(w, broker, cfg.miles.brokerPerMile * load.miles, load.laneId);
      broker.operating.revenueFd += billed;
      broker.operating.costFd += cfg.board.posterFeePct * billed;
    } else {
      w.metrics.onShipperDefault();
    }
    const before = w.receivables.length;
    bill(w, { payer: broker.id, payee, amountFd: gross, ref, leased, truckId });
    // The broker's paper the payee waits on, for the fee's refund if the broker is wound up before it pays (receivables.ts).
    const last = w.receivables.length > before ? w.receivables[w.receivables.length - 1]! : null;
    paper = last && last.payer === broker.id && last.payeeId === payee.id ? last : null;
    broker.operating.costFd += gross;
    broker.openBrokerLoads--;
    if (!ownHaul) broker.loadsThisWeek++;
    else brokerageLog(w).countedOnce++;
  } else if (load.shipperId !== null) {
    // Player-shipper freight: the NPC market buys the goods from the shipper,
    // who pays the carrier. A company hauling its own freight pays itself nothing.
    const shipper = companyById(w, load.shipperId);
    const shipperAcct = companyAccount(shipper.id);
    const fee = lockCost(w, shipper, cfg.board.posterFeePct * load.saleValue, () => cfg.board.posterFeePct * load.saleValue * (1 - stakeDiscount(w, shipper)));
    bill(w, { payer: 0, faucet: "faucet:npc_market", payee: shipper, amountFd: load.saleValue, ref, npcKind: "market" }); // drawn on the emission budget (receivables.ts bill)
    const before = w.receivables.length;
    if (shipper.id !== payee.id) bill(w, { payer: shipper.id, payee, amountFd: gross, ref, leased, truckId, shipperPaper: true });
    // The paper the payee waits on, if it waits (token.settlementFee's refund reads it).
    const last = w.receivables.length > before ? w.receivables[w.receivables.length - 1]! : null;
    paper = last && last.shipperPaper && last.payer === shipper.id && last.payeeId === payee.id ? last : null;
    w.ledger.post(w.t, shipperAcct, "sink:board_fee", fee, ref);
    const facility = w.facilities[load.facilityId! - 1];
    // Self-hauled freight's carrier side is the owner's own cost, so only the goods margin counts here.
    if (facility) facility.netFd += load.saleValue - fee - (shipper.id !== payee.id ? gross : 0);
    if (shipper.id !== payee.id) {
      awardMiles(w, shipper, cfg.facilities.shipperMilesPerMile * load.miles, load.laneId);
      shipper.loadsThisWeek++;
    }
  } else {
    // Standing: the market's paper falls due sooner for a carrier at the net tier there (receivables.ts bill).
    const termsDays = standingTerms(w, payee, load);
    bill(w, { payer: 0, faucet: "faucet:npc_shipper", payee, amountFd: gross, ref, leased, truckId, npcKind: npcPayKind(load), ...(termsDays !== undefined ? { termsDays } : {}) });
  }
  return paper;
}

/**
 * A leased truck's carrier paid `paid` for freight: the lessor's share of it (sink:npc_lease, counted in the week's shares),
 * and, while the lease's deposit is short, the hold toward it (refundable, so not a cost). Returns the share. At delivery
 * (deliver) and when a held-back payment for the load is released (solvency.ts releaseOwed).
 */
export function payLeaseShare(w: World, truck: Truck, carrierAcct: string, paid: number, ref: string): number {
  const lease = paid * w.cfg.costs.npcLeaseShareOfGross;
  w.ledger.post(w.t, carrierAcct, "sink:npc_lease", lease, ref);
  truck.leaseShareWeekFd += lease;
  // A lease priced by value: the lessor holds back part of each settlement until the deposit is whole
  // (refundable, so not a cost).
  const owed = truck.depositDueFd - truck.depositFd;
  if (owed > 0.005 && paid > 0) {
    const hold = Math.min(owed, paid * w.cfg.freeEntry.leases.byValue.escrowShareOfPay);
    truck.depositLockedFd = (truck.depositLockedFd ?? 0) + w.ledger.post(w.t, carrierAcct, "sink:lease_deposit", hold, `deposit:${truck.id}`);
    truck.depositFd += hold;
  }
  return lease;
}

/**
 * What a leased truck's lease would hold toward the deposit (freeEntry.leases.byValue, payLeaseShare's hold) from a
 * load's pay `paidFd`: escrowShareOfPay of it, at most what the deposit still lacks, while it lacks more than 0.005 FD; 0
 * for an owned truck and for no pay. Reads only.
 */
export function leaseHoldFd(w: World, truck: Pick<Truck, "lease" | "depositDueFd" | "depositFd">, paidFd: number): number {
  const owed = truck.depositDueFd - truck.depositFd;
  if (truck.lease === "owned" || owed <= 0.005 || paidFd <= 0) return 0;
  return Math.min(owed, paidFd * w.cfg.freeEntry.leases.byValue.escrowShareOfPay);
}

/** The free tier "spendOnly": after launch the free path's earnings on its NPC lease are spend-only until a truck is owned. */
export function lockFreePathPay(w: World, carrier: Company, truck: Truck, paid: number): void {
  if (w.cfg.freeEntry.freePath === "spendOnly" && truck.lease === "npc" && paid > 0 && w.token.launchDay !== null) {
    carrier.freePathLockedFd += w.ledger.lock(companyAccount(carrier.id), paid);
  }
}

function deliver(w: World, truck: Truck, now: number): void {
  const { cfg } = w;
  const load = w.loads.get(truck.loadId!)!;
  const carrier = companyById(w, truck.companyId);
  const carrierAcct = companyAccount(carrier.id);
  const ref = `load:${load.id}`;
  // A perishable past its spoil time is a total loss: no freight pay, and a cargo claim on the carrier.
  const k = COMMODITIES[load.commodity]!;
  // When the truck reached the receiver (docks.lateFromArrival), as the mark below reads it.
  const arrived = cfg.docks.lateFromArrival && load.arrivedT !== undefined ? load.arrivedT : now;
  // windows.spoilAfterDeadline (the sprint pass): with windows on, the spoil clock runs from "Deliver by" and reads the
  // arrival, so nothing spoils before the card's one deadline; off, from the appointment at the end of unloading.
  const spoilAfter = windowsOn(w) && cfg.windows!.spoilAfterDeadline === true && load.latestDeliveryT !== undefined;
  const spoiled = k.spoilHours !== null && (spoilAfter ? arrived > load.latestDeliveryT! + k.spoilHours * MINUTES_PER_HOUR : now > load.appointmentT + k.spoilHours * MINUTES_PER_HOUR);
  // windows.oneDeadline (the director's ruling 1): while windows are on, on time means by the load's "Deliver by", the
  // deadline its late claim reads; off, the due time set at booking (startJob), as before.
  const oneDeadline = windowsOn(w) && cfg.windows!.oneDeadline && load.latestDeliveryT !== undefined;
  const deadline = onTimeBy(w, load);
  // A hot load delivered late pays only part of its premium. safety.hotLoads.premiumFromArrival (the sprint pass): late
  // means arrived late, as the mark and the claim read it; off, the end of unloading.
  const hotAt = cfg.safety.hotLoads.premiumFromArrival === true ? arrived : now;
  const factor = spoiled ? 0 : load.hot > 0 && hotAt > deadline ? (1 + cfg.safety.hotLoads.lateKeepsPremium * (load.hot - 1)) / load.hot : 1;
  const gross = load.clearedRate * load.miles * factor;

  // A double-brokered load pays the company that re-posted it, which then pays the hauler — or doesn't.
  // A company hauling its own freight pays itself nothing: no revenue, no lease share on it.
  const db = load.doubleBroker ? companyById(w, load.doubleBroker.companyId) : null;
  const upstream = db ? load.doubleBroker!.upstreamRate * load.miles * factor : gross;
  const paper = spoiled ? null : collectUpstream(w, load, db ?? carrier, upstream, factor, ref, !db && truck.lease === "npc");
  const own = load.shipperId === carrier.id;
  const paid = own || spoiled ? 0 : db ? settleDoubleBroker(w, load, carrier, gross, upstream) : gross;
  // token.settlementFee: on what the carrier is paid, from the carrier (settlement.ts); none on its own brokerage's tender.
  // The red team's bundle pass, finding 6: freight an NPC shipper pays for is charged once on the carrier's pay, whoever
  // tendered it (a carrier's own brokerage included); the exemption between one owner's companies stays for a player
  // shipper's own goods.
  const settled = chargeSettlement(w, carrier.id, load.shipperId, paid, ref, db ? null : paper);
  // Detention, its own line in the settlement (cfg.detention), to the carrier that waited.
  const detained = spoiled || own ? 0 : payDetention(w, load, carrier);
  carrier.operating.revenueFd += detained;

  let costs = payTripCosts(w, truck, ref) + settled;
  // An open deck in the weather (equipmentOps): a damage claim at the receiver.
  const damage = cfg.equipmentOps.enabled && load.equipment === "flatbed" ? flatbedDamage(w, truck, carrier, load) : 0;
  costs += damage;
  if (spoiled) {
    const claim = cfg.commodities.spoilClaimShare * load.cargoValue;
    w.ledger.post(w.t, carrierAcct, "sink:cargo_claims", claim, ref);
    costs += claim;
    // windows.spoilAfterDeadline: the clock ran from "Deliver by", so the notice reads from it (the director's sprint §10).
    const text = spoilAfter
      ? `Load #${load.id} (${k.name.toLowerCase()}) arrived ${Math.round((arrived - load.latestDeliveryT!) / MINUTES_PER_HOUR)} h past its Deliver by (${whenLabel(w, load.latestDeliveryT!)}) and was refused as spoiled: you get no pay and a ${fmtInt(claim)} FD cargo claim.`
      : `Load #${load.id} (${k.name.toLowerCase()}) arrived ${Math.round((now - load.appointmentT) / MINUTES_PER_HOUR)} h past its appointment and was rejected as spoiled: you get no pay and a ${Math.round(claim)} FD cargo claim.`;
    w.listener?.({ kind: "notice", companyId: carrier.id, topic: "safety", text, tone: "bad", truckId: truck.id });
  }
  let rentOwedFd: number | undefined;
  if (truck.lease !== "owned") {
    const lease = paid * cfg.costs.npcLeaseShareOfGross;
    // dispatcher.limits.rentCredit: the part of this share the week's minimum rent would have billed anyway (the
    // smaller of the share and what was left of the minimum before it), for the pay line; the ledger is unchanged.
    if (rentCreditOn(w, carrier) && cfg.freeEntry.leases.enabled) {
      const min = weeklyMinimumRentFd(cfg, truck);
      if (min > 0) rentOwedFd = Math.min(lease, Math.max(0, min - truck.leaseShareWeekFd));
    }
    costs += payLeaseShare(w, truck, carrierAcct, paid, ref);
  }
  carrier.operating.revenueFd += paid;
  lockFreePathPay(w, carrier, truck, paid);
  carrier.operating.costFd += costs;

  // On-time and reputation. docks.lateFromArrival: from the truck's arrival at the receiver, so a wait for its dock
  // isn't the carrier's lateness.
  const at = arrived;
  // windows.spoilAfterDeadline: a spoiled load is never on time.
  const late = at > deadline || (spoilAfter && spoiled);
  noteHaul(w, truck, load.miles); // freight.workingTrucks: the delivered load's miles (off: nothing)
  noteDelivery(w, carrier, truck, load, spoiled); // token.exchange.allowance: the odometer, the allowance and the pot's pay (off: nothing)
  let onTime: number = cfg.miles.onTime.onTime;
  // windows.oneDeadline: no early tier (the producer's choice (c), 2026-11-13): the old due time retires entirely, and the
  // deadline's 35 to 168 hours of slack would make nearly every load "early". On time or late only.
  if (!oneDeadline && !late && at <= load.dueT - cfg.freight.earlyThresholdMinutes) onTime = cfg.miles.onTime.early;
  else if (late) onTime = cfg.miles.onTime.late;
  carrier.delivered++;
  carrier.loadsThisWeek++;
  if (!late) carrier.onTime++;
  else carrier.late++;
  // Delivery windows (batch 2; the director's call 1): past the hard deadline it is delivered and paid, and claimed
  // (windows.lateClaimShare of the pay as booked), with today's late rules above and below. A spoiled load is refused, with
  // its own cargo claim, as before.
  if (!spoiled && load.latestDeliveryT !== undefined && at > load.latestDeliveryT && windowsOn(w)) costs += claimOn(w, carrier, load, cfg.windows!.lateClaimShare, "late");
  // Smoothed on-time rate: a company's record, not its size, sets its reputation.
  const prior = cfg.reputation.priorLoads;
  // Delivery windows: loads booked and never hauled (Company.failed) count as late ones; absent, the same arithmetic.
  carrier.reputation = (carrier.onTime + prior * cfg.reputation.start) / (carrier.delivered + (carrier.failed ?? 0) + prior);
  // reputation.threeParts (reputation.ts): the parts in place of the on-time rate; a delivery past "Deliver by" and a
  // cargo claim are dated service failures.
  repDelivered(w, carrier, load, late, spoiled || damage > 0);
  // Standing (standing.ts): the market's scorecard, on time as counted above; a spoiled or damaged load is a claim.
  standingDelivered(w, carrier, load, !late, spoiled || damage > 0, paid);

  // Miles (§Points): loaded miles × on-time × margin factor × reputation × truck ladder.
  // Miles are earned on what the haul was worth, own freight included.
  const earned = own ? gross : paid;
  const margin = earned > 0 ? (earned - costs) / earned : -1;
  const marginFactor = clamp(margin / cfg.miles.marginTarget, cfg.miles.marginClamp[0], cfg.miles.marginClamp[1]);
  // A hot load's premium is part of its reference, so paying it isn't an outlier.
  const ref0 = load.refRate * (load.hot || 1);
  const outlier = Math.abs(load.clearedRate - ref0) / ref0 > cfg.miles.rateOutlierPct;
  // Flat per loaded mile (Jeff, 2026-10-29): no truck ladder, since every wallet is an MC and a ladder would pay splitting a fleet across them.
  const amount = outlier ? 0 : load.miles * onTime * marginFactor * reputationFactor(w, carrier);
  awardMiles(w, carrier, amount, load.laneId);

  w.metrics.onDelivery(w, carrier, load, earned, costs, onTime);
  w.listener?.({ kind: "delivered", companyId: carrier.id, truckId: truck.id, loadId: load.id, origin: load.origin, dest: load.dest, grossFd: paid, costFd: costs, onTime: !late, ...(rentOwedFd !== undefined ? { rentOwedFd } : {}) });
  load.status = "delivered";
  w.loads.delete(load.id);
  if (truck.sitSinceT !== undefined) delete truck.sitSinceT; // the idle clock starts at the delivery
  if (seizeAtDelivery(w, truck)) return;
  setIdle(w, truck);
}

/**
 * equipmentFinance.purchase.seizeAtDelivery: a person's truck on a defaulted loan, its delivery paid and settled, is taken
 * by the lender where it stands, as the weekly check takes an idle one (purchaseLoans.ts seize: the crew stays with the
 * company without a truck, the trailer and the loan's books go as there, a load booked ahead goes back on the board with no
 * claim, and the notices). False, and nothing done, when no such loan binds the truck.
 */
function seizeAtDelivery(w: World, truck: Truck): boolean {
  const loan = loanToSeizeAtDelivery(w, truck);
  if (!loan) return false;
  standIdle(w, truck);
  seize(w, loan);
  return true;
}

export function reputationFactor(w: World, c: Company): number {
  const { reputation, miles } = w.cfg;
  const level = Math.min(reputation.maxLevel, Math.floor(Math.sqrt(c.delivered / reputation.loadsPerLevelSq)));
  return miles.reputationRange[0] + ((miles.reputationRange[1] - miles.reputationRange[0]) * level) / reputation.maxLevel;
}

/**
 * The most Miles a company is granted in a day: miles.dailyCapPerCompany, or with miles.dailyCapPerTruck over 0 that many
 * for each of its working trucks (workingTrucks.ts), whichever is more.
 */
export function milesDayLimit(w: World, c: Company): number {
  const { dailyCapPerCompany, dailyCapPerTruck = 0 } = w.cfg.miles;
  return dailyCapPerTruck > 0 ? Math.max(dailyCapPerCompany, dailyCapPerTruck * workingTrucksOf(w, c)) : dailyCapPerCompany;
}

/** Applies the per-lane-pair and daily caps (§Points — anti-farming). */
function awardMiles(w: World, c: Company, amount: number, laneId: number): void {
  const day = dayOf(w.t, w.cfg);
  if (c.milesByDay.day !== day) {
    c.milesByDay = { day, amount: 0 };
    c.lanePairToday.clear();
  }
  const pair = (c.lanePairToday.get(laneId) ?? 0) + 1;
  c.lanePairToday.set(laneId, pair);
  if (pair > w.cfg.miles.maxLoadsPerLanePairPerDay) return;
  const granted = Math.max(0, Math.min(amount, milesDayLimit(w, c) - c.milesByDay.amount));
  c.milesByDay.amount += granted;
  c.milesTotal += granted;
}

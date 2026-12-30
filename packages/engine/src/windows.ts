/**
 * Delivery windows (item 4, batch 1: windows and loss). Config `windows`; engineering's proposal
 * (engineering-item4-delivery-windows.md), the director's calls (DECISIONS.md 2026-11-08) and the economy's sizes
 * (studio/reviews/economy-delivery-windows.md).
 *
 * - Posting (freight.ts): NPC and facility freight draws a lead from windows.leadDays (a contract tender is for now). The
 *   load is ready at its shipper's dock on the lead day, its pickup closes windows.pickupHours later, and it must be
 *   delivered within the legal transit and the commodity's window after that; a hot load's deadline is one only a team
 *   or more hours than one driver may legally run can make.
 * - The round (board.ts): unbooked when its pickup closes, a load is lost (giveUp: the broker's fall-off charge, NPC
 *   direct freight lost and counted, a player shipper's goods unsold), with no slide and no re-post. While more than
 *   windows.urgencyRounds rounds of slack remain its price holds; in those last rounds it walks (urgencyStep).
 * - The dispatcher's index (standingOrders.ts indexOpenLoads) files a load under its ready day: a round's work is the
 *   freight ready today, as before.
 *
 * Batch 2, booking ahead:
 * - canMake: whether a truck, free when its job in hand ends, reaches a load's pickup before it closes and delivers it by
 *   its deadline at the legal pace (a team's with a team). It reads the world and changes nothing, w.rng included.
 * - By hand (actions.ts), a busy truck books one load ahead (Truck.nextLoadId, the load "assigned" with `ahead`), never a
 *   third; it becomes the truck's load when the job in hand ends (trips.ts setIdle and takeNextLoad).
 * - Claims, carrier to poster (`claimOn`): a release before the pickup (releaseLoad, windows.cancelClaimShare: early, or in
 *   the urgency rounds), a no-show (noShow: booked, not at the shipper when its pickup closed; the load is lost), and a
 *   late delivery (after latestDeliveryT: delivered and paid, and claimed; trips.ts deliver). A release and a no-show also
 *   mark the carrier's record (Company.failed).
 *
 * Off, nothing here runs: windowsOn is read at posting, at the round, at the index and in the ratio, and every field it
 * sets is absent on a load posted while off, so those loads take today's path wherever they go.
 */
import { COMMODITIES, dpow } from "@lanes/data";
import type { EconomyConfig, Equipment } from "@lanes/config";
import { dayOf, MINUTES_PER_HOUR } from "./clock.js";
import { dockHoursAt, dockRule, nextOpen, type DockHours } from "./docks.js";
import { EQUIPMENT, planIndex } from "./demand.js";
import { giveUp } from "./board.js";
import { samePerson } from "./brokerage.js";
import { tenderReleased } from "./contracts.js";
import { feeCeased } from "./fees.js";
import { fmtInt } from "./economics.js";
import { companyAccount } from "./ledger.js";
import { driverFatigue } from "./labor.js";
import { drivingLimitMin, legalDrivingMin, reopenLoad } from "./safety.js";
import { dockPriorityMin, standingHit } from "./standing.js";
import { reserveHeldFd } from "./cashReserve.js";
import { cycleLimitMin, dutyResetAt, legKeyOf, standAtTown } from "./trips.js";
import { limitsOn, noLoadClockOn } from "./dispatcherLimits.js";
import type { Company, Facility, Load, Truck } from "./types.js";
import { companyById, crewed, crewOf, placeHours, placeLegMiles, placeRoute, type World } from "./world.js";
import { repFailed } from "./reputation.js";

/** windows.enabled; a config without the key (an older profile) reads as off. */
export const windowsOn = (w: World): boolean => w.cfg.windows?.enabled === true;
/** brokerRisk.fallOffLine: the AI brokers' cover rule with windows off too, and the walk's reach at the fall-off line. */
export const fallOffLineOn = (w: World): boolean => w.cfg.brokerRisk.fallOffLine?.enabled === true;
/** Whether the AI brokers' per-hub cover rule runs: with windows, or with the fall-off line on. */
export const brokerCoverOn = (w: World): boolean => windowsOn(w) || (fallOffLineOn(w) && w.cfg.windows !== undefined);

/** Minutes for `hours` of driving at `perDay` driving hours a day, with the rest between duty days (freight.ts, board.ts). */
export function transitMinutes(cfg: EconomyConfig, hours: number, perDay: number): number {
  const fullDays = Math.max(0, Math.ceil(hours / perDay) - 1);
  return (fullDays * cfg.hos.dutyDayHours + (hours - fullDays * perDay)) * 60;
}

/**
 * A commodity's delivery window in hours: its windowHours (packages/data commodities.ts) times windows.windowScale, to the
 * hour (the director's sprint §18). Every read of windowHours goes through this: openWindow's deadline and appointment,
 * freight.ts's appointment with windows off, and the guide's table. At 1, or with no key, it's the table's hours.
 */
export function windowHoursOf(cfg: EconomyConfig, commodity: number): number {
  const hours = COMMODITIES[commodity]!.windowHours;
  const scale = cfg.windows?.windowScale ?? 1;
  return scale === 1 ? hours : Math.round(hours * scale);
}

/** A lead in days from windows.leadDays: a bucket by weight, then a day inside it. Draws only from w.rng.windows. */
export function drawLeadDays(w: World): number {
  const buckets = w.cfg.windows!.leadDays;
  const rng = w.rng.windows;
  const [from, to] = buckets[rng.weighted(buckets.map((b) => b[2]))]!;
  return to > from ? rng.int(from, to) : from;
}

/** When a load posted now with this lead is ready: the posting time plus the lead, at the shipper's dock's next opening. */
export function readyAt(w: World, load: Load, leadDays: number): number {
  const t = w.t + leadDays * w.cfg.time.gameMinutesPerDay;
  const hours = w.cfg.docks.enabled ? dockHoursAt(w, load, "pickup") : null;
  return hours ? nextOpen(w, t, hours) : t;
}

/** windows.fullOpenDay's dock hours for this load's pickup: null with the rule or the docks off, or at a dock with no hours. */
function ruledHours(w: World, load: Load): DockHours | null {
  const mode = w.cfg.windows?.fullOpenDay;
  if ((mode !== true && mode !== "move") || !w.cfg.docks.enabled) return null;
  return dockHoursAt(w, load, "pickup");
}

/**
 * The director's §24 (ruling 21 amended), its one test: the dock keeps a loading's hours (dwell.loadMinutes[1]) open in one
 * stretch between `from` and `to`, the ready time and the ready time plus pickupHours.
 */
export function loadableBetween(w: World, h: DockHours, from: number, to: number): boolean {
  const D = w.cfg.time.gameMinutesPerDay;
  const need = w.cfg.dwell.loadMinutes[1];
  for (let day = Math.floor(from / D); day * D <= to; day++) {
    if (!h.days.includes((day + w.cfg.time.weekdayOfDay0) % 7)) continue;
    const open = Math.max(from, day * D + h.open * 60);
    const close = Math.min(to, day * D + h.close * 60);
    if (close - open >= need) return true;
  }
  return false;
}

/** §24: the end of the last open hours at or before `t`: `t` itself while the dock is open then, else the close before it. */
export function lastOpenEnd(w: World, h: DockHours, t: number): number {
  const D = w.cfg.time.gameMinutesPerDay;
  for (let day = Math.floor(t / D); day > Math.floor(t / D) - 8; day--) {
    if (!h.days.includes((day + w.cfg.time.weekdayOfDay0) % 7)) continue;
    const open = day * D + h.open * 60;
    const close = day * D + h.close * 60;
    if (t >= open) return Math.min(t, close);
  }
  return t;
}

/** The pickup dock's first full open day at or after `t`, its opening and its close; null with the rule off or no hours. */
export function fullOpenDay(w: World, load: Load, t: number): { open: number; close: number } | null {
  const h = ruledHours(w, load);
  if (!h) return null;
  const D = w.cfg.time.gameMinutesPerDay;
  const first = Math.floor(t / D);
  for (let day = first; day < first + 8; day++) {
    if (!h.days.includes((day + w.cfg.time.weekdayOfDay0) % 7)) continue;
    const open = day * D + h.open * 60;
    if (open >= t) return { open, close: day * D + h.close * 60 };
  }
  return null;
}

/** Sets a just-posted load's window. Its appointment moves with the ready time and sits inside the window. */
export function openWindow(w: World, load: Load, leadDays: number): void {
  const { cfg } = w;
  const k = cfg.windows!;
  let readyT = readyAt(w, load, leadDays);
  let latestPickupT = readyT + (dockRule(w, load) === "appointment" ? k.pickupHours.appointment : k.pickupHours.firstCome) * 60;
  // windows.fullOpenDay, the director's ruling 21 as amended by §24: one test, a loading's hours open inside the window.
  // Yes: nothing moves to another day; the close is the end of the last open hours inside it, never a time the dock is
  // shut ("clip"). No: the window is the dock's next full open day, ready at its opening ("move"). "Deliver by" counts
  // from the close, a hot load's deadline and the appointment from the ready time, in both cases.
  if (load.windowShift !== undefined) delete load.windowShift;
  const h = ruledHours(w, load);
  if (h && k.fullOpenDay === "move") {
    // The director's §28: no loading's hours in the window, so the load is ready at the dock's next opening, and its
    // window runs from there as any load's posted at that opening does. A loadable window is left as it is.
    if (!loadableBetween(w, h, readyT, latestPickupT)) {
      const next = fullOpenDay(w, load, readyT);
      if (next) {
        latestPickupT = next.open + (latestPickupT - readyT);
        readyT = next.open;
        load.windowShift = "move";
      }
    }
  } else if (h) {
    if (loadableBetween(w, h, readyT, latestPickupT)) {
      const close = lastOpenEnd(w, h, latestPickupT);
      if (close < latestPickupT) {
        latestPickupT = close;
        load.windowShift = "clip";
      }
    } else {
      const full = fullOpenDay(w, load, readyT);
      if (full) {
        readyT = full.open;
        latestPickupT = full.close;
        load.windowShift = "move";
      }
    }
  }
  const loadsFrom = readyT;
  const deliverFrom = latestPickupT;
  const legal = transitMinutes(cfg, load.routeHours, cfg.hos.drivingHoursPerDay);
  const windowMin = windowHoursOf(cfg, load.commodity) * 60;
  let latestDeliveryT = deliverFrom + legal + windowMin;
  if (load.hot > 0) {
    // The director's call 4: a hot load keeps its draw, and its deadline is today's hot rule (safety.hotLoads, the due time
    // at booking: the hot pace, the dock time and the slack) counted from the moment it's ready, a window meant for a team
    // or a driver over the legal hours.
    const hl = cfg.safety.hotLoads;
    const ops = cfg.equipmentOps;
    const dwell = cfg.dwell.loadMinutes[1] + cfg.dwell.unloadMinutes[1] + (ops.enabled && load.equipment === "flatbed" ? ops.flatbedSecureMinutes[1] + ops.flatbedUntarpMinutes[1] : 0);
    latestDeliveryT = loadsFrom + transitMinutes(cfg, load.routeHours, hl.hoursPerDay) + dwell + hl.slackMinutes;
  }
  load.readyT = readyT;
  load.latestPickupT = latestPickupT;
  load.latestDeliveryT = latestDeliveryT;
  load.appointmentT = Math.min(loadsFrom + windowMin + legal, latestDeliveryT); // §24: from the ready time, moved or not
}

/** True when a load counts in today's work: no window, windows off, or ready by today's end. */
export function readyToday(w: World, load: Load): boolean {
  return load.readyT === undefined || !windowsOn(w) || dayOf(load.readyT, w.cfg) <= dayOf(w.t, w.cfg);
}

/** True when the load's pickup has closed (windows on): it can no longer be booked, and the next round loses it. */
export const pickupClosed = (w: World, load: Load): boolean => load.latestPickupT !== undefined && windowsOn(w) && w.t >= load.latestPickupT;

/** Who posted a load, for the lost-freight metrics: an NPC shipper direct, an AI broker, a player's brokerage, a facility. */
export type PosterKind = "npc" | "broker" | "brokerage" | "shipper";
export const POSTER_KINDS: readonly PosterKind[] = ["npc", "broker", "brokerage", "shipper"];

/** A player poster: a person's company or a player's brokerage (brokerage.ts): its pay never walks (QA's S4), but for brokerage.tenderWalk (walkTender). */
function byPlayer(w: World, id: number | null): boolean {
  const c = id !== null ? w.companies[id - 1] : undefined;
  return c !== undefined && (c.human || c.partnerId !== undefined);
}

export function posterKind(w: World, load: Load): PosterKind {
  if (load.shipperId !== null) return "shipper";
  if (load.brokerId === null) return "npc";
  return byPlayer(w, load.brokerId) ? "brokerage" : "broker";
}

/** Minutes between board rounds. */
const roundMinutes = (w: World): number => w.cfg.time.gameMinutesPerDay / w.cfg.time.boardRoundHours.length;

/** In its last rounds: no more than windows.urgencyRounds rounds of slack before the pickup closes. */
export function urgent(w: World, load: Load): boolean {
  return load.latestPickupT !== undefined && load.latestPickupT - w.t <= w.cfg.windows!.urgencyRounds * roundMinutes(w);
}

/**
 * One round of the urgency walk (the director's call 3): the ceiling steps as a rollover's does (`raiseCeiling`, board.ts:
 * an NPC shipper raises it, a broker eats it up to its fall-off reach) and book-now walks from where it opened to the
 * ceiling over windows.urgencyRounds steps (R11's walk), never above it. At most that many steps; a player poster's pay
 * never walks, but for a shipper's tender to a person's brokerage with brokerage.tenderWalk on (walkTender). The
 * appointment never moves. True when the price moved.
 */
export function urgencyStep(w: World, load: Load, raiseCeiling: (w: World, load: Load) => void): boolean {
  const k = w.cfg.windows!;
  const steps = load.urgentSteps ?? 0;
  if (steps >= k.urgencyRounds) return false;
  load.urgentSteps = steps + 1;
  if (byPlayer(w, load.shipperId ?? load.brokerId)) return walkTender(w, load);
  raiseCeiling(w, load);
  const open = (load.bookNowOpen ??= load.bookNow);
  load.bookNow = Math.min(load.ceiling, open + (load.ceiling - open) * Math.min(1, load.urgentSteps / k.urgencyRounds));
  return true;
}

/**
 * brokerage.tenderWalk: the urgency walk's step (`load.urgentSteps`, already counted) for a load a shipper tendered to a
 * person's brokerage. Book now goes from where it opened to the ceiling over windows.urgencyRounds steps, and never falls at
 * a step. What the shipper pays the brokerage rises by board.rolloverCeilingStep, no further than tenderWalk.overOwn times
 * what the load's own ceiling would be by now (ownCeiling; null: no limit), and not at all where it is there already; the
 * ceiling rises by the same part, so the brokerage keeps the margin it posted at. With tenderWalk.minPassOn over 0 it rises
 * only where the load's ceiling, as it stands, is at least that many times what the load's own ceiling was before this step
 * (passesOn). A load out to the brokerage's own carrier, one a carrier passed to its brokerage, one a carrier re-posted, a
 * person's own freight and every load of a brokerage stopped for a fee (token.fees) or being wound up stay as posted. True
 * when the load walked; false, always, with the switch off.
 */
function walkTender(w: World, load: Load): boolean {
  const walk = w.cfg.brokerage.tenderWalk;
  if (walk?.enabled !== true || load.shipperId !== null || load.brokerId === null || load.tenderedTo !== 0 || load.passedBy !== undefined || load.doubleBroker) return false;
  const b = w.companies[load.brokerId - 1]!;
  if (!b.human || b.role !== "broker" || b.liquidatingSince !== null || feeCeased(w, b)) return false;
  const { overOwn = 1, minPassOn = 0 } = walk;
  const steps = load.urgentSteps!;
  const passesOn = !(minPassOn > 0) || load.ceiling >= minPassOn * ownCeiling(w, load, steps - 1) * (1 - 1e-9); // a load posted right at the line stays there as both rise
  const most = overOwn === null ? Infinity : overOwn * ownCeiling(w, load, steps);
  const part = Math.min(1 + w.cfg.board.rolloverCeilingStep, most / load.shipperRate);
  if (passesOn && part > 1) {
    load.tenderedAt ??= load.shipperRate;
    load.shipperRate *= part;
    load.ceiling *= part;
  }
  const open = (load.bookNowOpen ??= load.bookNow);
  load.bookNow = Math.min(load.ceiling, Math.max(load.bookNow, open + (load.ceiling - open) * Math.min(1, steps / w.cfg.windows!.urgencyRounds)));
  return true;
}

/**
 * The ceiling a load tendered to a brokerage would have after `steps` urgency steps, had its shipper posted it itself: what it
 * would have opened at (spotShipperRate, as a tender the brokerage declines goes on), raised once for each (raiseCeiling, board.ts).
 */
function ownCeiling(w: World, load: Load, steps: number): number {
  let fd = load.spotShipperRate;
  for (let k = 0; k < steps; k++) fd *= 1 + w.cfg.board.rolloverCeilingStep;
  return fd;
}

// --- Booking ahead (batch 2) ---------------------------------------------------------------------------------------

/** A truck that may book a load ahead: on a job or an empty run, or in the shop; never parked, listed or retired. */
export const AHEAD_STATUSES: ReadonlySet<Truck["status"]> = new Set(["toPickup", "loading", "loaded", "unloading", "repositioning", "repair"]);

/** canMake's answer: whether, and the figures a refusal names. */
export interface Reach {
  ok: boolean;
  /**
   * Why not: the truck can't take loads now, it already has one booked ahead, it misses the pickup, or the deadline; or
   * (labor.dueHomePlan, the director's ruling 17) the days off a booking now would be held for end after the pickup closes.
   */
  why: "busy" | "ahead" | "pickup" | "delivery" | "daysOff" | null;
  /** When and where the truck is free of its job in hand (now and here when idle). */
  freeT: number;
  freePlace: number;
  /** Its arrival at the shipper, and at the receiver. */
  pickupT: number;
  deliverT: number;
  /**
   * The game minute loading starts at the shipper: after the wait for the load to be ready and for the dock to open,
   * before the dwell (Run.haul). The arrival itself when the load is ready and the dock open then. Absent when the check
   * failed before the haul was planned (busy, ahead, days off, the pickup).
   */
  loadT?: number;
  /**
   * The game minute unloading starts at the receiver: after the arrival, the wait for its hours and the appointment slot
   * (Run.receive). Present wherever loadT is.
   */
  unloadT?: number;
}

/**
 * canMake (batch 2): the truck's projected free time and place, then the run to this load's pickup and on to its receiver,
 * against latestPickupT and latestDeliveryT. Driving follows the roads (route hours) within the legal hours, a team's with
 * a team (safety.ts legalDrivingMin): the day's hours left now (dutyResetAt, read without opening a new duty day), a rest
 * of hos.restHours when they run out, R12's break once a shift and the fuel stops. At each end the truck waits for the
 * load to be ready and for the dock to open (docks.ts nextOpen, which draws nothing; deliveryWait draws and isn't used),
 * then the dwell at its longest. The deadline reads the arrival when docks.lateFromArrival is on, as deliver does.
 * It reads only: no write to the truck, the load or w.rng.
 */
export function canMake(w: World, truck: Truck, load: Load, free: Free = freeOf(w, truck)): Reach {
  if (free.why !== null) return { ok: false, why: free.why, freeT: free.run.t, freePlace: free.place, pickupT: free.run.t, deliverT: free.run.t };
  if (truck.status !== "idle" && truck.nextLoadId !== undefined && truck.nextLoadId !== load.id) return { ok: false, why: "ahead", freeT: free.run.t, freePlace: free.place, pickupT: free.run.t, deliverT: free.run.t };
  const r = free.run.copy();
  const freeT = r.t;
  const answer = (why: Reach["why"], pickupT: number, deliverT: number, loadT?: number, unloadT?: number): Reach =>
    loadT === undefined ? { ok: why === null, why, freeT, freePlace: free.place, pickupT, deliverT } : unloadT === undefined ? { ok: why === null, why, freeT, freePlace: free.place, pickupT, deliverT, loadT } : { ok: why === null, why, freeT, freePlace: free.place, pickupT, deliverT, loadT, unloadT };
  // labor.dueHomePlan (the director's ruling 17's guard): held for days off that end after the pickup closes.
  if (free.daysOffUntil !== undefined && load.latestPickupT !== undefined && free.daysOffUntil > load.latestPickupT) return answer("daysOff", freeT, freeT);
  // To this load's shipper, before its pickup closes; then on to its receiver, by its deadline.
  if (free.place !== load.originPlace) r.leg(free.place, load.originPlace);
  const pickupT = r.t;
  // With windows.planMarginMinutes to spare at each (a plan that makes it by minutes is a coin toss).
  const margin = w.cfg.windows?.planMarginMinutes ?? 0;
  if (load.latestPickupT !== undefined && pickupT + margin > load.latestPickupT) return answer("pickup", pickupT, pickupT);
  const run = r.haul(load);
  const at = w.cfg.docks.lateFromArrival ? run.arrive : run.done;
  if (load.latestDeliveryT !== undefined && at + margin > load.latestDeliveryT) return answer("delivery", pickupT, run.arrive, run.loadT, run.unloadT);
  return answer(null, pickupT, run.arrive, run.loadT, run.unloadT);
}

/** A truck free of its job in hand: when (its run's clock) and where; `why` when it can't take loads at all. */
export interface Free {
  run: Run;
  place: number;
  why: "busy" | null;
  /** labor.dueHomePlan (the director's ruling 17): an idle truck a booking would be held for days off is free when they end. */
  daysOffUntil?: number;
}

/**
 * Rule H's hold (labor.homeTimeHolds; the red team's bundle pass, finding 3): a load booked now for an idle truck whose hired
 * driver is home on days off waits for them, and the truck sets out once they end (board.ts assign, trips.ts departHeld).
 * The minute they end, or null when a booking now isn't held. Reads only.
 */
export function daysOffHold(w: World, truck: Truck): number | null {
  if (truck.status !== "idle" || !windowsOn(w) || !w.cfg.labor.homeTimeHolds) return null;
  const day = dayOf(w.t, w.cfg);
  // L5 (labor.coDriversCount): a hired driver seated on days off, the co-driver too, until the last of them ends; off, the
  // lead (crewOf).
  let end: number | null = null;
  for (const d of crewOf(w, truck)) if (!d.owner && d.homeUntilDay !== null && d.homeUntilDay > day) end = Math.max(end ?? 0, d.homeUntilDay * w.cfg.time.gameMinutesPerDay);
  return end;
}

/**
 * The truck's projected free time and place (canMake's first half, once per truck for the dispatcher, batch 3): here and now
 * when idle; else the rest of its job in hand (the leg, the wait for readyT and the docks, the dwell at its longest, the haul
 * and the unloading), an empty run's arrival, or the shop's end. Reads only.
 */
export function freeOf(w: World, truck: Truck, fromArrival?: boolean): Free {
  return freeFrom(w, truck, Run.start(w, truck, fromArrival));
}

/**
 * The director's ruling 4 of 2026-12-11, the usual free time: freeOf's run of the job in hand, with each dwell still to
 * come at the middle of its range (a dwell under way as it stands), the docks' hours as they fall and no planning margin
 * (a dock open on arrival is open, however soon it closes; the day's drive runs to the end of its hours), a set slot as
 * set (early: its early window; missed: the next slot at the middle of its range), the shop, a stop and the days off as
 * freeOf reads them. It draws no random number and changes no state. Never later than freeOf's time.
 */
export function usualFreeOf(w: World, truck: Truck): Free {
  return freeFrom(w, truck, Run.start(w, truck, undefined, true));
}

/**
 * For the page (ruling 4): a truck's two free times of its job in hand, the usual (usualFreeOf) and the latest (freeOf,
 * the time the dispatcher holds a load to: canMake), as game minutes, and the place it is free in. Now and here for an
 * idle truck. Null for a truck that cannot take loads (parked, listed or retired).
 */
export function freeTimesOf(w: World, truck: Truck): { usualT: number; latestT: number; place: number } | null {
  const latest = freeOf(w, truck);
  if (latest.why !== null) return null;
  return { usualT: usualFreeOf(w, truck).run.t, latestT: latest.run.t, place: latest.place };
}

/** freeOf's body, on a run started by the caller (freeOf: the latest; usualFreeOf: the usual). */
function freeFrom(w: World, truck: Truck, r: Run): Free {
  if (truck.status === "parked" || truck.status === "listed" || truck.status === "retired") return { run: r, place: truck.place, why: "busy" };
  if (truck.status === "repair") r.until(Math.max(r.t, truck.repairUntilT ?? r.t));
  r.stop(truck.breakdownMin + (truck.pauseMin ?? 0));
  let place = truck.place;
  const cur = truck.loadId !== null ? w.loads.get(truck.loadId) : undefined;
  if (truck.status === "repositioning") {
    r.legLeft(truck);
    place = truck.targetPlace;
  } else if (cur) {
    if (truck.status === "toPickup") {
      r.legLeft(truck);
      r.haul(cur);
    } else if (truck.status === "loading") {
      r.stop(truck.dwellMin);
      r.drive(cur.routeHours * MINUTES_PER_HOUR, cur.miles);
      r.receive(cur);
    } else if (truck.status === "loaded") {
      r.legLeft(truck);
      r.receive(cur);
    } else if (truck.status === "unloading") {
      r.stop(truck.dwellMin);
    }
    place = cur.destPlace;
  }
  // labor.dueHomePlan (the director's ruling 17's guard): the days off a booking now would be held for are time the truck
  // isn't free, so canMake refuses a pickup the hold would turn into a no-show.
  const off = w.cfg.labor.dueHomePlan?.enabled === true ? daysOffHold(w, truck) : null;
  if (off !== null && off > r.t) {
    r.until(off);
    return { run: r, place, why: null, daysOffUntil: off };
  }
  return { run: r, place, why: null };
}

/** The middle of a [least, most] range (usualFreeOf's dwells and missed slot). */
const mid = (range: readonly [number, number] | readonly number[]): number => (range[0]! + range[1]!) / 2;

/**
 * canMake's clock: a truck's time and its legal driving hours left in the shift, run forward by stops and drives. The
 * route's hours at this driver's own pace (skill and fatigue, as safety.ts mphFor; never the company's speeding), within
 * the legal hours (a team's with a team), a rest of hos.restHours when they run out, R12's break once a shift past
 * breakAfterHours, the fuel stops; a stop as long as a rest gives the hours back. R12's weekly clock (hos.cycleHours): once
 * the week's hours run out, a restart of hos.restartHours, as trips.ts drivingMinutesLeft waits for one; a stop that long
 * restarts it. Docks by nextOpen and the appointment slot already set (no draw; a missed slot's wait at its longest).
 * windows.planMarginMinutes at the edges: a dock closing within it counts as closed, and a day that can't finish the drive
 * with that much of its hours to spare ends that much early (a truck stops at the last site within its hours, sites.ts
 * planNight). canMake asks the same margin to spare at the pickup and the deadline. windows.restUntilReset (a truck of a
 * company the dispatcher's limits bind, standing off duty with its duty day's reset ahead): until the run first drives,
 * that reset is known (`reset`), as trips.ts moveTrucks keeps the truck off duty until it and sets out from it; and with
 * its week's hours spent on a legal log, when its weekly hours come back (`restartT`, Run.weekBack), as
 * drivingMinutesLeft gives them back.
 */
export class Run {
  private constructor(
    private readonly w: World,
    private readonly limit: number,
    /** Driving minutes per route minute: this driver's pace. */
    private readonly pace: number,
    public t: number,
    private left: number,
    private shift: number,
    /** The weekly clock's driving minutes left, and a full week's (Infinity with the clock off). */
    private cycleLeft: number,
    private readonly cycleFull: number,
    /** windows.marginFromArrival: the margin at the shipper's dock counts from the arrival, not the ready time (haul). */
    private readonly fromArrival: boolean,
    /** usualFreeOf (ruling 4): the dwells and a missed slot's wait at the middle of their ranges, and no planning margin. */
    private readonly usual: boolean = false,
    /**
     * windows.restUntilReset: the game minute the truck's duty day resets (trips.ts dutyResetAt), known while the run has
     * not yet driven; null otherwise. Reaching it gives the day's hours back; a run out of hours stands until it.
     */
    private reset: number | null = null,
    /**
     * windows.restUntilReset, a week spent: hos.restartHours past the truck's last driven minute, the first minute its
     * weekly hours can come back, known while the run has not yet driven; null otherwise. `resetsFrom`: the first of the
     * duty resets that fall while it stands (Run.weekBack).
     */
    private restartT: number | null = null,
    private resetsFrom: number | null = null,
  ) {}

  /**
   * The nights the run stands for its day's or its week's hours, as trips.ts moveTrucks charges a night (sites.ts
   * parkForTheNight): a stand from the minute the hours run out that lasts past the end of that hour, once a shift (a stand
   * before the run first drives is not counted when the truck's night for its shift is already charged: Truck.restShiftT
   * at its shiftStartT). Stops (Run.stop) are not nights. Read by trips.ts loadStops; it changes no time.
   */
  nights = 0;
  /** The truck's night for its shift already charged, until the run drives, stops as long as a rest or stands once. */
  private charged = false;
  /**
   * dispatcher.limits.legCash.offDutyClock (the leg reader's run, Run.start's `ledger`): the hours read as the truck's own
   * clocks give them back. The day's hours come back once hos.restHours have passed since the run last drove (`offFrom`,
   * the truck's offDutySinceT before it drives; trips.ts dutyResetAt), across every stop and wait together, and a run out of
   * hours stands until then; the week's once hos.restartHours have passed since it last drove (`cycleFrom`, the truck's
   * cycleLastT; trips.ts drivingMinutesLeft). The shift's night already charged (Truck.restShiftT) holds until the run's
   * truck opens a new duty day, as parkForTheNight charges one night a shift, driven or not; a fresh day opens a new shift.
   * It drives each day to the end of its hours: the ledger's day can end earlier, at the last site with room the hours
   * reach (sites.ts planNight, with truck-stop sites on), which this does not read, so where that costs a night the run's
   * nights fall short of the ledger's.
   */
  private ledger = false;
  private offFrom: number | null = null;
  private cycleFrom: number | null = null;
  /** Run.ledger: the truck's company, whose place in a market's standing takes minutes off its dwells (standing.ts dockPriority). */
  private companyId = 0;

  /**
   * From now: the day's hours left read without opening a new duty day (dutyResetAt), a fresh day once it has reset.
   * `fromArrival`: windows.marginFromArrival for this plan (the page's sheet asks for it whatever the switch).
   */
  static start(w: World, truck: Truck, fromArrival: boolean = w.cfg.windows?.marginFromArrival === true, usual = false, ledger = false): Run {
    const limit = legalDrivingMin(w, truck);
    const reset = dutyResetAt(w, truck);
    const fresh = reset === null || w.t >= reset;
    // windows.restUntilReset, for a company the limits bind: a day not yet reset comes back at its reset, as moveTrucks has
    // it (the time off duty already taken counts); a fresh day, or any other company, as before.
    const company = truck.companyId ? w.companies[truck.companyId - 1] : undefined;
    const known = !fresh && w.cfg.windows?.restUntilReset === true && company !== undefined && limitsOn(w, company) ? reset : null;
    const skill = 1 + w.cfg.labor.driver.mphRange * (truck.driverSkill - 0.5);
    const tired = 1 - w.cfg.fatigue.paceLoss * driverFatigue(w, truck);
    const hos = w.cfg.hos;
    const cycleFull = hos.cycleHours > 0 ? cycleLimitMin(w, truck) : Infinity;
    const restarted = truck.cycleLastT !== undefined && w.t - truck.cycleLastT >= hos.restartHours * MINUTES_PER_HOUR;
    const cycleLeft = hos.cycleHours > 0 ? cycleFull - (restarted ? 0 : (truck.cycleMin ?? 0)) : Infinity;
    // windows.restUntilReset, the week spent (the same companies): the minute the weekly hours come back, as
    // drivingMinutesLeft gives them back; only on a legal log, which the weekly clock binds (a falsified one drives through).
    const spent = cycleLeft <= 1e-9 && truck.cycleLastT !== undefined && w.cfg.windows?.restUntilReset === true && company !== undefined && limitsOn(w, company) && drivingLimitMin(w, truck, company) <= limit;
    const restartT = spent ? truck.cycleLastT! + hos.restartHours * MINUTES_PER_HOUR : null;
    const run = new Run(w, limit, 1 / Math.max(0.5, skill * tired), w.t, fresh ? limit : Math.max(0, limit - truck.shiftDrivenMin), fresh ? 0 : truck.shiftDrivenMin, cycleLeft, cycleFull, fromArrival, usual, known, restartT, spent ? (fresh ? w.t : reset) : null);
    run.charged = truck.restShiftT !== null && truck.restShiftT === truck.shiftStartT;
    if (ledger) {
      // dispatcher.limits.legCash.offDutyClock: the truck's own clocks (Run.ledger).
      run.ledger = true;
      run.charged = !fresh && run.charged;
      run.offFrom = fresh || truck.shiftStartT === null ? null : Math.max(truck.offDutySinceT ?? truck.shiftStartT, truck.shiftStartT);
      run.cycleFrom = truck.cycleLastT ?? null;
      run.companyId = truck.companyId;
    }
    return run;
  }

  /**
   * windows.restUntilReset: when a truck standing with its week spent gets its weekly hours back, as trips.ts moveTrucks
   * reads them: drivingMinutesLeft gives the week back at the first minute it is asked at or after `restartT`
   * (hos.restartHours past the truck's last driven minute), and it is asked at each hour's start (step.ts runs moveTrucks
   * on the hour) and at each duty reset within an hour (moveTrucks rolls on from the reset). The duty resets from
   * `resetT` (the day's own; now for a day already reset) come every hos.restHours (each opens a new day at its minute, the
   * truck still off duty: drivingMinutesLeft sets shiftStartT and offDutySinceT to it), or every dutyDayHours with
   * restHours at 0. `day`: a duty day has opened by then, so the day's hours are full (none driven since). Reads only.
   */
  static weekBack(w: World, restartT: number, resetT: number | null): { t: number; day: boolean } {
    const hos = w.cfg.hos;
    let t = Math.ceil(restartT / MINUTES_PER_HOUR - 1e-9) * MINUTES_PER_HOUR;
    const step = (hos.restHours > 0 ? hos.restHours : hos.dutyDayHours) * MINUTES_PER_HOUR;
    if (resetT !== null && step > 0) {
      // The first duty reset at or after restartT, if it falls before that hour's start.
      const d = resetT >= restartT ? resetT : resetT + Math.ceil((restartT - resetT) / step - 1e-9) * step;
      if (d < t) t = d;
    }
    return { t, day: resetT !== null && resetT <= t };
  }

  copy(): Run {
    const run = new Run(this.w, this.limit, this.pace, this.t, this.left, this.shift, this.cycleLeft, this.cycleFull, this.fromArrival, this.usual, this.reset, this.restartT, this.resetsFrom);
    run.nights = this.nights;
    run.charged = this.charged;
    run.ledger = this.ledger;
    run.offFrom = this.offFrom;
    run.cycleFrom = this.cycleFrom;
    run.companyId = this.companyId;
    return run;
  }

  /** A stand for the hours that began at `from` and ends now: a night (Run.nights) when it lasts past the end of that hour. */
  private night(from: number): void {
    if (!this.charged && this.t >= Math.floor(from / MINUTES_PER_HOUR) * MINUTES_PER_HOUR + MINUTES_PER_HOUR) this.nights++;
    this.charged = false;
  }

  /**
   * windows.restUntilReset: the week spent and its restart known, the weekly hours come back at `at` (the minute the truck is
   * next asked at or after restartT), and with a duty day opened by then, the day's hours too.
   */
  private weekBackAt(at: number): void {
    this.cycleLeft = this.cycleFull;
    if (this.resetsFrom !== null && this.resetsFrom <= at) {
      this.left = this.limit;
      this.shift = 0;
      this.reset = null;
    }
    this.restartT = null;
    this.resetsFrom = null;
  }

  /** windows.restUntilReset: the known reset reached, the day's hours come back (drivingMinutesLeft opens a new duty day). */
  private resetReached(): void {
    if (this.reset === null || this.t < this.reset) return;
    this.left = this.limit;
    this.shift = 0;
    this.reset = null;
  }

  /** Run.ledger: a new duty day, the day's hours back and a new shift (no night charged in it); the off-duty clock waits for the next drive. */
  private dayBack(): void {
    this.left = this.limit;
    this.shift = 0;
    this.charged = false;
    this.offFrom = null;
    this.reset = null;
  }

  private get restart(): number {
    return this.w.cfg.hos.restartHours * MINUTES_PER_HOUR;
  }

  private get rest(): number {
    const hos = this.w.cfg.hos;
    return (hos.restHours > 0 ? hos.restHours : hos.dutyDayHours - hos.drivingHoursPerDay) * MINUTES_PER_HOUR;
  }

  /** Standing still: a stop as long as a rest gives the hours back. */
  stop(min: number): void {
    if (!(min > 0)) return;
    this.t += min;
    if (this.ledger && this.w.cfg.hos.restHours > 0) {
      // Run.ledger: the hours since the run last drove, every stop and wait together.
      if (this.offFrom !== null && this.t - this.offFrom >= this.rest) this.dayBack();
      if (this.cycleFrom !== null && this.t - this.cycleFrom >= this.restart) this.cycleLeft = this.cycleFull;
    } else if (min >= this.rest) {
      this.left = this.limit;
      this.shift = 0;
      this.charged = false;
    }
    if ((!this.ledger || this.w.cfg.hos.restHours <= 0) && min >= this.restart) this.cycleLeft = this.cycleFull;
    this.resetReached(); // windows.restUntilReset: a stop that reaches the known reset
    // And a stop that reaches the known restart: the truck is asked as it sets out from the stop.
    if (this.restartT !== null && this.t >= this.restartT) this.weekBackAt(this.t);
  }

  until(at: number): void {
    this.stop(at - this.t);
  }

  drive(min: number, mi: number): void {
    const hos = this.w.cfg.hos;
    const breakAfter = hos.breakAfterHours * MINUTES_PER_HOUR;
    let need = min * this.pace;
    while (need > 1e-9) {
      if (this.cycleLeft <= 1e-9 && this.restartT !== null) {
        // windows.restUntilReset: the week spent before the run has driven, the truck stands until its weekly hours come
        // back (Run.weekBack), as moveTrucks sets out then.
        const from = this.t;
        if (this.t < this.restartT) this.t = Run.weekBack(this.w, this.restartT, this.resetsFrom).t;
        this.night(from);
        this.weekBackAt(this.t);
        continue;
      }
      if (this.cycleLeft <= 1e-9 && this.ledger && hos.restHours > 0 && this.cycleFrom !== null) {
        // Run.ledger, the week spent on the way: the truck stands until it is next asked at or after hos.restartHours past
        // its last drive (Run.weekBack: each hour's start and each duty reset, the resets every hos.restHours from that
        // drive). A duty day opened by a reset while it stood is the same stop (sites.ts parkForTheNight's sameStop), so the
        // shift it sets out in has its night charged, unless that day opens as it sets out.
        const from = this.t;
        const firstReset = (this.offFrom ?? from) + this.rest;
        const back = Run.weekBack(this.w, this.cycleFrom + this.restart, firstReset).t;
        this.t = Math.max(this.t, back);
        this.night(from);
        const sinceFirst = this.t - firstReset;
        const atReset = sinceFirst >= -1e-9 && Math.abs(sinceFirst - Math.round(sinceFirst / this.rest) * this.rest) < 1e-6;
        this.charged = !atReset && firstReset < this.t;
        this.cycleLeft = this.cycleFull;
        this.left = this.limit;
        this.shift = 0;
        this.offFrom = null;
        continue;
      }
      if (this.cycleLeft <= 1e-9) {
        // The week's hours are spent: a restart, which gives the day's hours back too.
        const from = this.t;
        this.t += this.restart;
        this.night(from);
        this.cycleLeft = this.cycleFull;
        this.left = this.limit;
        this.shift = 0;
        if (this.ledger) this.offFrom = null;
        continue;
      }
      if (this.left <= 1e-9) {
        // windows.restUntilReset: out of hours before the run has driven, the truck stands until its known reset (trips.ts
        // moveTrucks: off duty until dutyResetAt, rolling on from there); else a whole rest from here.
        const from = this.t;
        if (this.reset !== null) this.t = Math.max(this.t, this.reset);
        else if (this.ledger && this.offFrom !== null && this.w.cfg.hos.restHours > 0) this.t = Math.max(this.t, this.offFrom + this.rest); // Run.ledger: dutyResetAt
        else this.t += this.rest;
        this.night(from);
        this.left = this.limit;
        this.shift = 0;
        this.reset = null;
        if (this.ledger) this.offFrom = null;
        continue;
      }
      let d = Math.min(need, this.left, this.cycleLeft);
      // The day ends before the drive does, or within the margin of its hours: the truck stops at a site short of them.
      const ends = need > this.left - this.margin + 1e-9;
      if (ends) d = Math.min(d, Math.max(0, this.left - this.margin));
      const breakDue = hos.breakMinutes > 0 && this.shift < breakAfter && this.shift + d > breakAfter;
      if (breakDue) d = breakAfter - this.shift;
      this.t += d;
      need -= d;
      this.left -= d;
      this.cycleLeft -= d;
      this.shift += d;
      if (d > 0) {
        // Driven: the time off duty starts again (the known reset and restart no longer stand).
        this.reset = null;
        this.restartT = null;
        this.resetsFrom = null;
        // Run.ledger: the shift's night stays charged until a new duty day; the clocks count from this drive's end.
        if (this.ledger) {
          this.offFrom = this.t;
          this.cycleFrom = this.t;
        } else this.charged = false;
      }
      if (breakDue) this.t += hos.breakMinutes;
      else if (ends) this.left = 0;
    }
    const fuel = this.w.cfg.fuel;
    if (fuel.stopEveryMi > 0) this.t += Math.floor(mi / fuel.stopEveryMi) * fuel.stopMinutes;
  }

  /** Place to place by road. */
  leg(a: number, b: number): void {
    this.drive(placeHours(this.w, a, b) * MINUTES_PER_HOUR, a === b ? 0 : placeLegMiles(this.w, a, b));
  }

  /** The rest of the truck's leg in hand, its grades included (roads.terrain, as trips.ts moveTrucks slows on them). */
  legLeft(truck: Truck): void {
    const r = placeRoute(this.w, truck.place, truck.targetPlace);
    const tr = this.w.cfg.roads.terrain;
    const roadMph = r && r.hours > 0 ? r.miles / r.hours : this.w.cfg.hos.avgMph;
    const grades = tr.enabled && truck.legMiles > 0 && truck.legMountainMi > 0 ? truck.legMiles / (truck.legMiles + truck.legMountainMi * (roadMph / tr.mountainMph - 1)) : 1;
    this.drive(((truck.remainingMi / roadMph) * MINUTES_PER_HOUR) / grades, truck.remainingMi);
  }

  /**
   * At the receiver: its hours, the appointment slot already set (early: wait for it; missed: the next, at its longest),
   * unloading. Answers the minute unloading starts.
   */
  receive(l: Load): number {
    this.until(this.dockOpen(l, "delivery"));
    const k = this.w.cfg.docks;
    if (k.enabled && l.slotT > 0) {
      const a = k.appointment;
      if (this.t < l.slotT - a.earlyMinutes) this.until(l.slotT - a.earlyMinutes);
      else if (this.t > l.slotT + a.graceMinutes) this.stop((this.usual ? mid(a.nextSlotHours) : a.nextSlotHours[1]) * MINUTES_PER_HOUR);
    }
    const unloadT = this.t;
    this.stop(this.unloadDwell(l));
    return unloadT;
  }

  /**
   * When the dock is open for this arrival: now, its next opening, or, closing within the margin, the opening after.
   * `arrival`: when the truck got there, if before now (it waited for the ready time); the margin counts from it.
   */
  dockOpen(l: Load, end: "pickup" | "delivery", arrival: number = this.t): number {
    const h = this.w.cfg.docks.enabled ? dockHoursAt(this.w, l, end) : null;
    if (!h) return this.t;
    const open = nextOpen(this.w, this.t, h);
    if (open > this.t) return open;
    const edge = Math.max(this.t, arrival + this.margin);
    const after = nextOpen(this.w, edge, h);
    return after > edge ? after : this.t;
  }

  private get margin(): number {
    if (this.usual) return 0;
    return this.w.cfg.windows?.planMarginMinutes ?? 0;
  }

  loadDwell(l: Load): number {
    const ops = this.w.cfg.equipmentOps;
    if (this.usual) return this.ahead(mid(this.w.cfg.dwell.loadMinutes), l.origin) + (ops.enabled && l.equipment === "flatbed" ? mid(ops.flatbedSecureMinutes) : 0);
    return this.w.cfg.dwell.loadMinutes[1] + (ops.enabled && l.equipment === "flatbed" ? ops.flatbedSecureMinutes[1] : 0);
  }

  /** Run.ledger: a dwell less what the company's standing at `hub` takes off it now, as trips.ts startLoading and startUnloading do. */
  private ahead(dwell: number, hub: number): number {
    if (!this.ledger) return dwell;
    const off = dockPriorityMin(this.w, this.companyId, hub);
    return off > 0 ? Math.max(0, dwell - off) : dwell;
  }

  unloadDwell(l: Load): number {
    const ops = this.w.cfg.equipmentOps;
    if (this.usual) return this.ahead(mid(this.w.cfg.dwell.unloadMinutes), l.dest) + (ops.enabled && l.equipment === "flatbed" ? mid(ops.flatbedUntarpMinutes) : 0);
    return this.w.cfg.dwell.unloadMinutes[1] + (ops.enabled && l.equipment === "flatbed" ? ops.flatbedUntarpMinutes[1] : 0);
  }

  /**
   * From the shipper's dock to the receiver: ready, open, loaded, driven; the arrival, when the unloading is done, and when
   * the loading starts (`loadT`, after the waits for the ready time and the dock, before the dwell).
   */
  haul(l: Load): { arrive: number; done: number; loadT: number; unloadT: number } {
    const arrival = this.t;
    this.until(Math.max(this.t, l.readyT ?? this.t));
    this.until(this.dockOpen(l, "pickup", this.fromArrival ? arrival : this.t));
    const loadT = this.t;
    this.stop(this.loadDwell(l));
    this.drive(l.routeHours * MINUTES_PER_HOUR, l.miles);
    const arrive = this.t;
    const unloadT = this.receive(l);
    return { arrive, done: this.t, loadT, unloadT };
  }
}

/** "Tue 09:00": a game minute as the engine's refusals say it (time.weekdayOfDay0 names day 0). */
export function whenLabel(w: World, t: number): string {
  const day = dayOf(t, w.cfg);
  const m = Math.floor(t) % w.cfg.time.gameMinutesPerDay;
  return `${DAY_NAMES[(day + w.cfg.time.weekdayOfDay0) % 7]} ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/**
 * windows.oneDeadline (the director's ruling 1): the time a load counts as on time by. While windows and the rule are on,
 * its "Deliver by" (latestDeliveryT), the deadline its late claim reads; else the due time set at booking (trips.ts
 * startJob). trips.ts deliver marks it, and the page's late chips read the same.
 */
export function onTimeBy(w: World, load: Load): number {
  return windowsOn(w) && w.cfg.windows!.oneDeadline && load.latestDeliveryT !== undefined ? load.latestDeliveryT : load.dueT;
}

/** canMake's refusal, with its figures: when and where the truck is free, when it gets there, and the time it misses. */
export function reachRefusal(w: World, load: Load, r: Reach): string {
  const place = (i: number) => w.net.places[i]!.name;
  if (r.why === "ahead") return "this truck already has its next load booked: release it first";
  if (r.why === "busy") return "this truck can't take a load now";
  if (r.why === "daysOff") return `this truck's driver is off until ${whenLabel(w, r.freeT)}, after the pickup closes ${whenLabel(w, load.latestPickupT!)}`;
  const free = r.freeT > w.t ? `the truck is free ${whenLabel(w, r.freeT)} in ${place(r.freePlace)}` : `from ${place(r.freePlace)}, the truck`;
  const verb = r.freeT > w.t ? " and" : "";
  if (r.why === "pickup") {
    // Refused for windows.planMarginMinutes while it arrives before the close: it would make it with less than that to spare.
    if (r.pickupT <= load.latestPickupT!) return `${free}${verb} would reach ${place(load.originPlace)} ${whenLabel(w, r.pickupT)}, with under ${w.cfg.windows?.planMarginMinutes ?? 0} minutes to spare before the pickup closes ${whenLabel(w, load.latestPickupT!)}`;
    return `${free}${verb} would reach ${place(load.originPlace)} ${whenLabel(w, r.pickupT)}, after the pickup closes ${whenLabel(w, load.latestPickupT!)}`;
  }
  return `${free}${verb} would deliver in ${place(load.destPlace)} ${whenLabel(w, r.deliverT)}, after the ${whenLabel(w, load.latestDeliveryT!)} deadline`;
}

export type ClaimKind = "cancel" | "noshow" | "late";

/**
 * A claim at `share` of the load's pay, before any cap: `share` × the claim's rate × miles. The claim's rate is the load's
 * claimRate where it has one (windows.claimsOnBookNow: the Book now a person's hand bid won it under), else the rate won.
 * claimOn charges it and the release ask quotes it (loadAsk, afterBreakdown), so the figure asked is the figure charged.
 */
export function claimFd(load: Load, share: number): number {
  return share * (load.claimRate ?? load.clearedRate) * load.miles;
}

/**
 * A claim on a carrier for a load it booked (the economy's sizes): `share` of the load's pay as booked (the rate on the
 * card, fuel and tolls in), from the carrier to whoever it took the load from: the company that re-posted it, else the
 * broker or the player shipper (a player poster's claims follow the same shares). NPC paper's goes to
 * sink:service_failure, and so does one between one owner's two sides (no untaxed transfer). Posted like any bill: it may
 * take the carrier under zero. Ref `claim:{kind}:{load id}`. Returns what it took.
 */
export function claimOn(w: World, carrier: Company, load: Load, share: number, kind: ClaimKind): number {
  // The red team's bundle pass, finding 1 (the blocker): no claim takes a carrier below zero (what it holds is the most it
  // pays), and a cancel claim always goes to the sink: a released load is back on the board, so its poster has lost
  // nothing, and a claim paid to another company was a transfer between players, repeatable with no haul.
  // windows.claimsInFull (the sprint pass): the claim in full, as any bill; only a player poster's part is capped, at
  // what the carrier held (below).
  const inFull = w.cfg.windows?.claimsInFull === true;
  const fd = inFull ? claimFd(load, share) : Math.min(claimFd(load, share), Math.max(0, w.ledger.balance(companyAccount(carrier.id))));
  if (!(fd > 0.005)) return 0;
  const db = load.doubleBroker && load.doubleBroker.companyId !== carrier.id ? load.doubleBroker.companyId : null;
  const payeeId = kind === "cancel" ? null : db ?? load.brokerId ?? load.shipperId;
  const payee = payeeId !== null && payeeId !== carrier.id && !samePerson(w, carrier.id, payeeId) ? companyById(w, payeeId) : null;
  const ref = `claim:${kind}:${load.id}`;
  // In full, the poster's part is at most what the carrier held (cash, the Reserve and what's settling out of it), so a
  // claim never pays one company FD another never had; the rest goes to the sink, which mints nothing.
  // Signed cash: a carrier already below zero has that much less to cover a poster's part (the red team's re-probe).
  const toPayee = payee && inFull ? Math.min(fd, Math.max(0, w.ledger.balance(companyAccount(carrier.id)) + reserveHeldFd(w, carrier.id))) : payee ? fd : 0;
  if (!inFull) w.ledger.post(w.t, companyAccount(carrier.id), payee ? companyAccount(payee.id) : "sink:service_failure", fd, ref);
  else {
    if (payee && toPayee > 0.005) w.ledger.post(w.t, companyAccount(carrier.id), companyAccount(payee.id), toPayee, ref);
    if (fd - toPayee > 0.005) w.ledger.post(w.t, companyAccount(carrier.id), "sink:service_failure", fd - toPayee, ref);
  }
  carrier.operating.costFd += fd;
  if (payee) payee.operating.revenueFd += toPayee;
  const what = kind === "late" ? `was delivered after its ${whenLabel(w, load.latestDeliveryT ?? w.t)} deadline` : kind === "noshow" ? "wasn't picked up before its pickup closed" : "was released before its pickup";
  // In full with the poster's part capped: the carrier's line says how much of it the poster got.
  const split = payee !== null && fd - toPayee > 0.005;
  w.listener?.({ kind: "notice", companyId: carrier.id, topic: "board", text: `Load #${load.id} ${what}. The claim is ${fmtInt(fd)} FD${payee ? (split ? `, with ${fmtInt(toPayee)} FD of it to ${payee.name}` : `, paid to ${payee.name}`) : ""}.`, tone: "bad", truckId: load.truckId ?? undefined });
  if (payee && toPayee > 0.005) w.listener?.({ kind: "notice", companyId: payee.id, topic: "board", text: `Load #${load.id} ${what}: its carrier paid you ${fmtInt(toPayee)} FD as a claim.`, tone: "info" });
  return fd;
}

/** A load booked and never hauled marks the carrier's record (Company.failed), as a late delivery does, without counting as delivered. */
function markFailed(w: World, c: Company, kind: "release" | "noShow"): void {
  c.failed = (c.failed ?? 0) + 1;
  const prior = w.cfg.reputation.priorLoads;
  c.reputation = (c.onTime + prior * w.cfg.reputation.start) / (c.delivered + c.failed + prior);
  repFailed(w, c, kind); // reputation.threeParts: a dated service failure, in place of the on-time rate
}

/**
 * release_load: the carrier drops a load booked ahead, or with windows.releaseCurrent (the director's sprint §1) the load
 * its truck is heading to, until it's picked up. The cancel claim (windows.cancelClaimShare: early, or in the urgency
 * rounds), the mark on its record, and the load back on the board as it stands (safety.ts reopenLoad), for anyone who can
 * still make it but the releasing carrier. Past its pickup's close it's a no-show instead. A truck released from the load
 * it was heading to stops at the next town (trips.ts standAtTown), and a load booked ahead moves up, checked again.
 */
export function releaseLoad(w: World, company: Company, load: Load, breakdown = false): string | null {
  const truck = load.truckId !== null ? w.trucks[load.truckId - 1] : undefined;
  const onCurrent = w.cfg.windows?.releaseCurrent === true;
  const waiting = truck !== undefined && waitingAtDock(w, truck, load);
  const current = onCurrent && load.ahead !== true && truck !== undefined && truck.loadId === load.id && (truck.status === "toPickup" || waiting);
  if ((load.status !== "assigned" && !(current && waiting)) || (load.ahead !== true && !current) || load.carrierId !== company.id) return onCurrent ? "you can only release a load you haven't picked up yet" : "only a load booked ahead can be released";
  // contracts.releaseCountsRefused: a release a breakdown forced, or one answering the breakdown's ask, leaves an accepted
  // tender as it was.
  const forced = breakdown || load.releaseAsk !== undefined;
  if (pickupClosed(w, load)) {
    noShow(w, load, forced);
    return null;
  }
  const k = w.cfg.windows!;
  // Batch 4: a release a breakdown forced (the dispatcher's at once, or the player's answer to the ask) is at the early
  // share, wherever the pickup stands (the director): the carrier reported it, as carriers do. The red team's bundle pass,
  // finding 7: the ask's early share lasts a board round from the ask; after that the usual shares apply.
  const early = breakdown || (load.releaseAsk !== undefined && w.t - load.releaseAsk.t <= roundMinutes(w));
  const claim = claimOn(w, company, load, early || !urgent(w, load) ? k.cancelClaimShare.early : k.cancelClaimShare.urgent, "cancel");
  tenderReleased(w, company, load, claim, "release", forced); // contracts.releaseCountsRefused
  markFailed(w, company, "release");
  standingHit(w, company, load, "release"); // standing.ts: a hit with the market's shippers
  // Finding 1: the same carrier never books it again, so a load's claims can't repeat through rebooking.
  load.releasedBy = [...(load.releasedBy ?? []), company.id];
  if (truck && truck.nextLoadId === load.id) delete truck.nextLoadId;
  delete load.ahead;
  delete load.aheadByHand;
  delete load.byHand;
  delete load.releaseAsk;
  const stop = current ? standAtTown(w, truck!) : null;
  if (current) delete load.detention; // a dock's wait was this carrier's, not the next one's
  reopenLoad(w, load);
  if (stop && truck) {
    const town = w.net.places[stop.place]!.name;
    w.listener?.({ kind: "notice", companyId: company.id, topic: "board", text: `Truck ${truck.id} stops in ${town}: load #${load.id} was released before pickup${stop.sunkMi >= 0.5 ? `, and the truck's ${fmtInt(stop.sunkMi)} empty miles so far earn nothing` : ""}.`, tone: "bad", truckId: truck.id });
    recheckAfterRelease(w, truck, `Truck ${truck.id} stops in ${town}, so`);
  }
  return null;
}

/**
 * At the shipper before the load is ready (the red team's 0.25.3 pass, finding 3): the truck waits at the dock as `loading`
 * and the load reads in transit, but nothing is in the trailer yet, so with windows.releaseCurrent it may be released as on
 * the way. Reads only.
 */
export function waitingAtDock(w: World, truck: Truck, load: Load): boolean {
  return truck.loadId === load.id && truck.status === "loading" && load.readyT !== undefined && w.t < load.readyT;
}

/**
 * windows.releaseCurrent: after a release, the load the truck holds next is checked again. A load booked ahead moves up
 * once the truck stands (canMake reads it from the town); one that already moved up (the truck hadn't rolled) is the
 * truck's load, read as the breakdown's ask reads it. One the truck can't make is the breakdown's ask again.
 */
function recheckAfterRelease(w: World, truck: Truck, why: string): void {
  const next = truck.nextLoadId !== undefined ? w.loads.get(truck.nextLoadId) : undefined;
  if (next && next.status === "assigned" && next.ahead === true && !next.releaseAsk) {
    if (!canMake(w, truck, next).ok) loadAsk(w, truck, next, why, !next.aheadByHand);
    return;
  }
  const cur = truck.status === "toPickup" && truck.loadId !== null ? w.loads.get(truck.loadId) : undefined;
  if (cur && cur.status === "assigned" && !cur.releaseAsk && !currentMakes(w, truck, cur)) loadAsk(w, truck, cur, why, !cur.byHand);
}

/** windows.releaseCurrent: when a truck heading to its load reaches the pickup (the rest of the leg, after a stop or the shop), as canMake's clock runs. Reads only. */
export function pickupReachT(w: World, truck: Truck): number {
  const r = Run.start(w, truck);
  if (truck.status === "repair") r.until(Math.max(r.t, truck.repairUntilT ?? r.t));
  r.stop(truck.breakdownMin + (truck.pauseMin ?? 0));
  r.legLeft(truck);
  return r.t;
}
const currentMakes = (w: World, truck: Truck, load: Load): boolean => load.latestPickupT === undefined || pickupReachT(w, truck) + (w.cfg.windows?.planMarginMinutes ?? 0) <= load.latestPickupT;

/**
 * The breakdown's ask on a load (batch 4's rule, windows.releaseCurrent's reach): a bot, or a player's dispatcher on a load
 * it booked itself (`dispatchers`), releases it at once at the early share; otherwise the player is asked, release or
 * keep, and unanswered the close makes it a no-show. True when it was released.
 */
function loadAsk(w: World, truck: Truck, load: Load, why: string, dispatchers: boolean): boolean {
  const c = companyById(w, truck.companyId);
  const fd = claimFd(load, w.cfg.windows!.cancelClaimShare.early);
  const where = `${w.net.places[load.originPlace]!.name} by ${whenLabel(w, load.latestPickupT ?? w.t)}`;
  if (!c.human || (dispatcherOn(c) && dispatchers)) {
    const id = load.id;
    releaseLoad(w, c, load, true);
    w.listener?.({ kind: "notice", companyId: c.id, topic: "board", text: `${why} it can't reach ${where}. Your dispatcher released load #${id} for a ${fmtInt(fd)} FD claim.`, tone: "bad", truckId: truck.id });
    return true;
  }
  load.releaseAsk = { truckId: truck.id, fd, t: w.t };
  w.listener?.({ kind: "notice", companyId: c.id, topic: "board", text: `${why} it can't reach ${where}. Release load #${load.id} now (−${fmtInt(fd)} FD) or keep it.`, tone: "bad", truckId: truck.id });
  return false;
}

/**
 * A no-show: booked, and its truck not at the shipper when the pickup closed (the round's check, or a truck arriving
 * after it). The no-show claim, the mark on the record, and the load is lost as an unbooked one is (board.ts giveUp: the
 * broker's fall-off, counted): nobody can make a closed pickup. A truck heading for it runs on empty to the town; a load
 * booked ahead just leaves the truck's plan. contracts.releaseCountsRefused: an accepted tender counts as refused, unless
 * `forced` (a release a breakdown forced, or one answering its ask, that found the pickup closed) or with the breakdown's
 * ask still standing on it, unanswered.
 */
export function noShow(w: World, load: Load, forced = false): void {
  const carrier = load.carrierId !== null ? companyById(w, load.carrierId) : null;
  if (carrier) {
    const claim = claimOn(w, carrier, load, w.cfg.windows!.noShowClaimShare, "noshow");
    tenderReleased(w, carrier, load, claim, "noShow", forced || load.releaseAsk !== undefined); // contracts.releaseCountsRefused
    markFailed(w, carrier, "noShow");
    standingHit(w, carrier, load, "noShow"); // standing.ts: a hit with the market's shippers
  }
  const truck = load.truckId !== null ? w.trucks[load.truckId - 1] : undefined;
  if (truck && truck.nextLoadId === load.id) delete truck.nextLoadId;
  else if (truck && truck.loadId === load.id) {
    truck.loadId = null;
    if (truck.status === "toPickup") {
      truck.status = "repositioning";
      truck.legKey = legKeyOf(w, truck);
    }
    // The idle clock starts at the no-show, as at a release (trips.ts standAtTown): the hours the truck held the load are not
    // hours with no load (dispatcherLimits.ts noLoadFor).
    if (truck.companyId !== 0 && noLoadClockOn(w, companyById(w, truck.companyId))) truck.sitSinceT = w.t;
  }
  delete load.ahead;
  giveUp(w, load, true);
}

// --- The dispatcher two deep (batch 3) ---------------------------------------------------------------------------

/**
 * How the dispatcher (standingOrders.ts bids, board.ts autoBook) plans a truck. Idle: as today, from here and now, with
 * canMake's projection only while windows are on (a windowed load must pass it, as by hand). On a job (windows on, nothing
 * booked ahead, crewed, free within windows.planAheadHours): `at` is the truck as it will stand when free (its place, its
 * market, idle from then), so the deadhead runs from the current receiver and the lookahead from there; it bids for and
 * books only what canMake passes, and the win is booked ahead (board.ts assign). Null: the dispatcher leaves the truck be.
 */
export interface Plan {
  at: Truck;
  free: Free | null;
  ahead: boolean;
  /** When the truck sets out for the pickup: now, or when it's free. */
  startT: number;
  /**
   * windows.planFromUsual (the director's ruling 4 of 2026-12-11), for a truck planned ahead: its usual free time
   * (usualFreeOf), from which the wait to a pickup is counted in its ranking (standingOrders.ts planWaitCost). Absent
   * with the switch off, for an idle truck, and for a company the switch does not bind.
   */
  usualT?: number;
}

export function dispatchPlan(w: World, truck: Truck): Plan | null {
  // Rule H's hold (the red team's finding 3): an idle truck holding its next load waits for it (trips.ts departHeld).
  if (truck.status === "idle" && truck.nextLoadId !== undefined) return null;
  if (truck.status === "idle") return { at: truck, free: windowsOn(w) ? freeOf(w, truck) : null, ahead: false, startT: w.t };
  if (!windowsOn(w) || !AHEAD_STATUSES.has(truck.status) || truck.nextLoadId !== undefined || !crewed(truck)) return null;
  const free = freeOf(w, truck);
  // dispatcher.limits, rule 4: a human company's truck is planned once free within windows.planAheadHoursHuman.
  const human = w.cfg.dispatcher.limits.enabled && w.companies[truck.companyId - 1]?.human === true;
  const hours = human ? w.cfg.windows!.planAheadHoursHuman : w.cfg.windows!.planAheadHours;
  // windows.planFromUsual (ruling 4): such a truck is planned once its usual free time is within the hours; it still takes
  // only what it can make from the latest (`free`, which planMakes reads).
  const usual = human && w.cfg.windows!.planFromUsual === true && free.why === null ? usualFreeOf(w, truck) : null;
  if (free.why !== null || (usual ? usual.run.t : free.run.t) - w.t > hours * MINUTES_PER_HOUR) return null;
  const place = free.place;
  const hub = w.net.places[place]!.market;
  const at: Truck = { ...truck, status: "idle", loadId: null, place, targetPlace: place, hub, targetHub: hub, remainingMi: 0, idleSinceT: free.run.t };
  return usual ? { at, free, ahead: true, startT: free.run.t, usualT: usual.run.t } : { at, free, ahead: true, startT: free.run.t };
}

/** Whether a planned truck may take this load: always, unless windows are on and it's booked ahead or windowed (canMake). */
export function planMakes(w: World, truck: Truck, plan: Plan, load: Load): boolean {
  if (!plan.free || (!plan.ahead && load.latestPickupT === undefined)) return true;
  return canMake(w, truck, load, plan.free).ok;
}

/**
 * The open loads a planned truck reads at a hub, from the board index (standingOrders.ts indexOpenLoads): the freight ready
 * today, as today; a truck planned ahead also reads what will be ready by the day after it's free (its readyKey days),
 * which canMake then sorts. `idleAhead` (dispatcher.limits.readyAheadDays, ruling 1 rule 5): an idle truck also reads the
 * loads ready by the end of `days` game days past `day`, the day the index was built for; absent or 0, today's only.
 */
export function planLoads(w: World, plan: Plan, idx: Map<string, Load[]>, hub: number, eq: string, boardKey: (hub: number, eq: string) => string, readyKey: (hub: number, eq: string, day: number) => string, idleAhead?: { day: number; days: number }): Load[] | undefined {
  const today = idx.get(boardKey(hub, eq));
  if (!plan.ahead) {
    if (!idleAhead || idleAhead.days <= 0) return today;
    const out = today ? [...today] : [];
    for (let d = idleAhead.day + 1; d <= idleAhead.day + idleAhead.days; d++) out.push(...(idx.get(readyKey(hub, eq, d)) ?? []));
    return out;
  }
  const out = today ? [...today] : [];
  for (let d = dayOf(w.t, w.cfg) + 1; d <= dayOf(plan.startT, w.cfg) + 1; d++) out.push(...(idx.get(readyKey(hub, eq, d)) ?? []));
  return out;
}

// --- Batch 4: unserved demand, the same-day premium, release on a breakdown ----------------------------------------

/** NPC shippers' freight, the only kind the lost-load memory counts (the director): direct, or tendered to an AI broker. */
const npcFreight = (w: World, load: Load): boolean => {
  const kind = posterKind(w, load);
  return kind === "npc" || kind === "broker";
};

/** The lost-load memory brought to now: each hub-and-trailer count decayed by windows.lostMemoryHalfLifeDays. */
export function lostMemory(w: World): number[] | null {
  const m = w.lostMem;
  if (!m) return null;
  if (w.t > m.t) {
    const f = dpow(0.5, (w.t - m.t) / (w.cfg.windows!.lostMemoryHalfLifeDays * w.cfg.time.gameMinutesPerDay)); // dpow, not **: engines' pow differ
    for (let k = 0; k < m.v.length; k++) m.v[k] = m.v[k]! * f;
    m.t = w.t;
  }
  return m.v;
}

/** A load lost at its pickup's close (board.ts giveUp): NPC freight joins its hub's memory of unhauled demand. */
export function noteLost(w: World, load: Load): void {
  if (!npcFreight(w, load)) return;
  tally(w, npcKey(load.origin), "lost"); // batch 7: against what was posted there (noteNpcPosted), for the facility test
  if (!w.lostMem) w.lostMem = { t: w.t, v: new Array<number>(w.net.hubs.length * EQUIPMENT.length).fill(0) };
  const v = lostMemory(w)!;
  v[planIndex(load.origin, EQUIPMENT.indexOf(load.equipment))]! += 1;
}

/**
 * The same-day premium at posting (freight.ts, NPC loads only): a load whose lead is 0 and that isn't hot pays
 * windows.sameDayPremium on its reference, and its ceiling, book-now and shipper rates follow, as the remote premium's do.
 * Returns the multiplier for a broker's contract (1 when none applies).
 */
export function sameDayMult(w: World, load: Load, leadDays: number): number {
  const p = w.cfg.windows!.sameDayPremium;
  if (leadDays !== 0 || load.hot > 0 || !(p > 1)) return 1;
  load.refRate *= p;
  load.ceiling *= p;
  load.bookNow = Math.min(load.ceiling, load.bookNow * p);
  load.shipperRate *= p;
  load.spotShipperRate *= p;
  load.sameDay = true;
  return p;
}

/** A company's dispatcher is on: it bids or books by standing order. */
const dispatcherOn = (c: Company): boolean => c.orders.some((o) => o.kind === "bid" || o.kind === "bookNow");

/**
 * Batch 4, release on a breakdown (the director's rule: nothing happens to a company the player did not set up). After a
 * breakdown, a truck's load booked ahead is checked again (canMake, the stop in its free time). If the truck can no longer
 * make it: a bot, or a player's dispatcher on a load it booked itself, releases it at once at the early share (the notice
 * says so, for the client's Needs-you report); a load the player booked by hand, or any load with the dispatcher off, waits
 * on the player (Load.releaseAsk: release_load at the early share, or keep_load), and unanswered the close makes it a
 * no-show at its share, as today.
 */
export function afterBreakdown(w: World, truck: Truck): void {
  // windows.releaseCurrent (the director's sprint §1): the load it's heading to first; released, the load ahead was checked with it.
  if (w.cfg.windows?.releaseCurrent === true && truck.status === "toPickup" && truck.loadId !== null) {
    const cur = w.loads.get(truck.loadId);
    if (cur && cur.status === "assigned" && !cur.releaseAsk && !currentMakes(w, truck, cur) && loadAsk(w, truck, cur, `Truck ${truck.id}'s breakdown means`, !cur.byHand)) return;
  }
  const load = truck.nextLoadId !== undefined ? w.loads.get(truck.nextLoadId) : undefined;
  if (!load || load.status !== "assigned" || load.ahead !== true || load.releaseAsk) return;
  const r = canMake(w, truck, load);
  if (r.ok) return;
  const c = companyById(w, truck.companyId);
  const fd = claimFd(load, w.cfg.windows!.cancelClaimShare.early);
  const where = `${w.net.places[load.originPlace]!.name} by ${whenLabel(w, load.latestPickupT ?? w.t)}`;
  if (!c.human || (dispatcherOn(c) && !load.aheadByHand)) {
    const id = load.id;
    releaseLoad(w, c, load, true);
    w.listener?.({ kind: "notice", companyId: c.id, topic: "board", text: `Truck ${truck.id} broke down and can't reach ${where}. Your dispatcher released load #${id} for a ${fmtInt(fd)} FD claim.`, tone: "bad", truckId: truck.id });
    return;
  }
  load.releaseAsk = { truckId: truck.id, fd, t: w.t };
  w.listener?.({ kind: "notice", companyId: c.id, topic: "board", text: `Truck ${truck.id}'s breakdown means it can't reach ${where}. Release load #${load.id} now (−${fmtInt(fd)} FD) or keep it.`, tone: "bad", truckId: truck.id });
}

/** keep_load: the player keeps a load booked ahead after a breakdown's ask; the close decides, as for any load. */
export function keepLoad(w: World, company: Company, load: Load): string | null {
  if (!load.releaseAsk || load.carrierId !== company.id) return "nothing to keep: no breakdown has asked about that load";
  delete load.releaseAsk;
  return null;
}

// --- Batch 6: who covers what they take ----------------------------------------------------------

/**
 * A tally's key. Batch 7: the AI brokers' tenders at a hub, all of them together (the freight nobody can haul is the
 * hub's; batch 6 kept one per broker and hub, and at 60 brokers a broker-hub never reached coverMinLoads). A hub's
 * facility freight. A hub's NPC shippers' freight, as the lost-load memory counts it (batch 7, the facility test).
 */
export const brokerKey = (hub: number): string => `b:${hub}`;
export const facilityKey = (hub: number): string => `f:${hub}`;
export const npcKey = (hub: number): string => `n:${hub}`;

/**
 * Counts a load taken (`taken`) or lost at its pickup's close (`lost`) under a key, on today's entry (windows on only;
 * with windows off, the AI brokers' hub keys alone while brokerRisk.fallOffLine is on, a fall-off counted as lost), or
 * hauled (`hauled`, noteHauled).
 */
export function tally(w: World, key: string, kind: "taken" | "lost" | "hauled"): void {
  if (!windowsOn(w) && !(key.startsWith("b:") && brokerCoverOn(w))) return;
  const day = dayOf(w.t, w.cfg);
  const keep = w.cfg.windows!.coverDays;
  const t = (w.winTally ??= {});
  const list = (t[key] ??= []);
  let last = list[list.length - 1];
  if (!last || last.day !== day) list.push((last = { day, taken: 0, lost: 0 }));
  last[kind] = (last[kind] ?? 0) + 1;
  while (list.length && list[0]!.day <= day - keep) list.shift();
}

/** The trailing week's loads taken and lost under a key, and the lost share once coverMinLoads were taken (else null). */
export function lostShare(w: World, key: string): { taken: number; lost: number; share: number | null } {
  const k = w.cfg.windows!;
  const day = dayOf(w.t, w.cfg);
  let taken = 0;
  let lost = 0;
  for (const e of w.winTally?.[key] ?? []) {
    if (e.day <= day - k.coverDays) continue;
    taken += e.taken;
    lost += e.lost;
  }
  return { taken, lost, share: taken >= k.coverMinLoads ? Math.min(1, lost / taken) : null };
}

/**
 * brokerage.fallOffByCity: a truck left its shipper's dock with this load (trips.ts), so a load of the shippers' own is
 * counted as hauled from its city, on the day's entry of the same tally its lost ones are counted in (noteLost). Kept only
 * with that rule on.
 */
export function noteHauled(w: World, load: Load): void {
  if (w.cfg.brokerage.fallOffByCity?.enabled !== true || !npcFreight(w, load)) return;
  tally(w, npcKey(load.origin), "hauled");
}

/** A city's shippers' own loads whose outcome came in the trailing coverDays: hauled (noteHauled), and lost with nobody having booked them (noteLost). */
export function cityOutcomes(w: World, hub: number): { hauled: number; lost: number } {
  const day = dayOf(w.t, w.cfg);
  let hauled = 0;
  let lost = 0;
  for (const e of w.winTally?.[npcKey(hub)] ?? []) {
    if (e.day <= day - w.cfg.windows!.coverDays) continue;
    hauled += e.hauled ?? 0;
    lost += e.lost;
  }
  return { hauled, lost };
}

/** An AI broker (not a person's company or a player's brokerage), whose tenders the cover rule reads. */
export const aiBroker = (w: World, id: number): boolean => !byPlayer(w, id);

/**
 * windows.brokerMaxLostShare: the AI brokers lose too much of what they take at this hub for this broker to take
 * another tender there (batch 7: the hub's tally across the AI brokers). A player's brokerage is held by it only with
 * windows.coverEveryBroker on (Jeff, 2026-12-06); the tally stays the AI brokers' alone either way.
 */
export function brokerUncovered(w: World, brokerId: number, hub: number): boolean {
  if (!brokerCoverOn(w)) return false;
  if (w.cfg.windows!.coverEveryBroker !== true && !aiBroker(w, brokerId)) return false;
  return hubUncovered(w, hub);
}

/** The hub's AI brokers lost brokerMaxLostShare or more of what they took over the trailing coverDays. */
function hubUncovered(w: World, hub: number): boolean {
  const s = lostShare(w, brokerKey(hub)).share;
  return s !== null && s >= w.cfg.windows!.brokerMaxLostShare;
}

/**
 * The hubs whose shippers offer this broker no tender today under the cover rule (brokerUncovered), with the AI brokers'
 * loads taken and lost there over the trailing coverDays; empty when the rule doesn't hold this broker. For the
 * brokerage's panel.
 */
export function uncoveredHubsFor(w: World, brokerId: number): { hub: number; taken: number; lost: number }[] {
  if (!brokerCoverOn(w)) return [];
  if (w.cfg.windows!.coverEveryBroker !== true && !aiBroker(w, brokerId)) return [];
  const out: { hub: number; taken: number; lost: number }[] = [];
  for (const key of Object.keys(w.winTally ?? {})) {
    if (!key.startsWith("b:")) continue;
    const hub = Number(key.slice(2));
    if (!hubUncovered(w, hub)) continue;
    const { taken, lost } = lostShare(w, key);
    out.push({ hub, taken, lost });
  }
  return out.sort((a, b) => a.hub - b.hub);
}

/**
 * The chance a facility's load is hauled before its pickup closes, for the bots' facility test (ruleBots chooseFacility):
 * one less the hub's facility lost share over the trailing week. Batch 7: with too few facility loads to read, one less
 * the hub's NPC shippers' lost share over the same week (the freight the lost-load memory counts, NPC direct and the AI
 * brokers', posted against lost at the close), so a facility is bought only where loads are being hauled. With too few of
 * those either (under coverMinLoads in the week), nothing says freight moves there: 0. Batch 6's fallback, the board's
 * fill over the window's rounds, read a first-come hub at a fill of 0.52 as 95% covered.
 */
export function facilityCovered(w: World, hub: number, _eq: Equipment): number {
  const s = lostShare(w, facilityKey(hub)).share;
  if (s !== null) return 1 - s;
  const npc = lostShare(w, npcKey(hub)).share;
  return npc !== null ? 1 - npc : 0;
}

/** Batch 7: an NPC shippers' load posted at its hub, counted as the lost-load memory counts freight (npcFreight). */
export function noteNpcPosted(w: World, load: Load): void {
  if (npcFreight(w, load)) tally(w, npcKey(load.origin), "taken");
}

/**
 * Windows batch 9 (economy-delivery-windows-batch8-2026-11-13.md): how far the lost-load memory lifts the hub's reference
 * for a trailer: the last posting's ratio with the memory over the ratio without it, to the windows exponent (the one
 * the reference reads, freight.ts). 1 with a quiet memory, or with windows off.
 */
export function memoryLift(w: World, hub: number, eq: Equipment): number {
  if (!windowsOn(w) || !w.lastRatioEqBase) return 1;
  const k = planIndex(hub, EQUIPMENT.indexOf(eq));
  const base = w.lastRatioEqBase[k]!;
  return base > 0 ? dpow(w.lastRatioEq[k]! / base, w.cfg.windows!.ratioExponent) : 1;
}

/**
 * windows.facilityCloseWeeks: a facility closed by its owner. It stops posting and its upkeep stops (step.ts skips a
 * facility with no owner), its slot goes back to the supply, and nothing is paid back, as at a liquidation; the loads it
 * posted stay its owner's to sell. The smallest honest sale: no bot buys a facility on the asset market, so a listing
 * would stand unsold and keep losing.
 */
/**
 * Windows batch 8: a bot facility closed at a loss blocks bot facilities at its hub for windows.facilityBlockWeeks, so
 * the next bot doesn't rebuild where the last one failed (ruleBots chooseFacility reads facilityBlocked).
 */
export function blockFacilityHub(w: World, hub: number): void {
  if (!windowsOn(w)) return;
  (w.facilityBlocked ??= {})[hub] = dayOf(w.t, w.cfg) + 7 * w.cfg.windows!.facilityBlockWeeks;
}

/** Whether bots may not buy a facility at this hub today (blockFacilityHub). */
export const facilityBlocked = (w: World, hub: number): boolean => windowsOn(w) && (w.facilityBlocked?.[hub] ?? -Infinity) > dayOf(w.t, w.cfg);

export function closeFacility(w: World, f: Facility): void {
  if (f.ownerId === 0) return;
  const owner = f.ownerId;
  f.ownerId = 0;
  w.facilitySupply[f.type]++;
  w.listener?.({ kind: "notice", companyId: owner, topic: "board", text: `Closed your ${f.type} at ${w.net.hubs[f.hub]!.name}: it ran at a loss.`, tone: "info" });
}


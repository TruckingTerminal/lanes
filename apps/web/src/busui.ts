import { busRide, busToTruckOn, dayOf, heldFor, onTheBus, sendBlock, type Company, type Staff, type Truck, type World } from "@lanes/engine";
import { FIXES } from "./copy-fixes.js";
import { PENDING } from "./copy-pending.js";
import { fdFull, weekdayDate } from "./format.js";

/**
 * The bus to a truck on the page (labor.busToTruck; the director's sprint §19 and §20): who can ride to an empty seat, at
 * what fare and how long, and who's on the way. The engine's own checks and prices (labor.ts sendBlock, busRide); the page
 * offers only what they allow (R7).
 */

/**
 * A rider's ride to a truck, as the button says it: the town they leave from, the time and its arrival date, and the fare.
 * The player round of 2026-11-24 (item 4): the date is the engine's own (labor.ts startRide: today + busRide's arriveDays),
 * the same day riderLine names once they ride, so the sheet and the line can't disagree.
 */
export function rideWords(w: World, s: Staff, t: Truck): { from: string; time: string; fare: string; fareFd: number; arriveDay: number } {
  const r = busRide(w, s.lastHub!, t.hub);
  const from = s.lastPlace !== undefined ? w.net.places[s.lastPlace]!.name : w.net.hubs[s.lastHub!]!.name;
  const arriveDay = dayOf(w.t, w.cfg) + r.arriveDays;
  return { from, time: PENDING.rideArrives(FIXES.rideDays(r.arriveDays), weekdayDate(arriveDay)), fare: fdFull(r.fareFd), fareFd: r.fareFd, arriveDay };
}

/** §19: the trucks `s` can be sent to by bus now. */
export const sendTargets = (w: World, c: Company, s: Staff, trucks: Truck[]): Truck[] => (busToTruckOn(w) ? trucks.filter((t) => sendBlock(w, c, s, t) === null) : []);

/** §19, the empty truck's card: the nearest driver of the company who can ride to it, with the ride; null when none can. */
export function nearestRider(w: World, c: Company, t: Truck): { s: Staff; label: string } | null {
  if (!busToTruckOn(w)) return null;
  let best: { s: Staff; days: number } | null = null;
  for (const s of w.staffByCompany.get(c.id) ?? []) {
    if (sendBlock(w, c, s, t) !== null) continue;
    const days = busRide(w, s.lastHub!, t.hub).days;
    if (!best || days < best.days) best = { s, days };
  }
  if (!best) return null;
  const r = rideWords(w, best.s, t);
  return { s: best.s, label: FIXES.sendButton(best.s.owner ? null : best.s.name, r.from, r.time, r.fare) };
}

/** §19: the rider on the way to this truck's held seat, as the card says it; null when none. */
export function riderLine(w: World, t: Truck): string | null {
  const s = busToTruckOn(w) ? heldFor(w, t) : undefined;
  return s ? FIXES.riderOnWay(s.owner ? null : s.name, weekdayDate(s.bus!.arriveDay)) : null;
}

/**
 * QA's 0.25.5 replay (items 1 and 2): a seat held for a rider on the bus to it (labor.ts heldFor). The engine refuses a hire
 * or another driver for it (offerStaff, seatBlock), so Staff's hire and seat rows and Needs you don't offer it (R7).
 */
export const seatHeld = (w: World, t: Truck): boolean => busToTruckOn(w) && heldFor(w, t) !== undefined;

/**
 * QA's 0.25.5 replay (item 3): a driver's Staff row while they ride: to a truck, the town it waits in and the arrival; home,
 * the bus home's line as before. Null when they aren't on the bus.
 */
export function busRowLine(w: World, s: Staff): string | null {
  if (!onTheBus(s)) return null;
  const b = s.bus!;
  if (b.to === undefined) return FIXES.onBus(weekdayDate(b.arriveDay));
  const t = w.trucks[b.to - 1];
  const place = b.toPlace ?? t?.place;
  const town = place !== undefined ? w.net.places[place]!.name : t ? w.net.hubs[t.hub]!.name : "";
  return FIXES.onBusTo(town, weekdayDate(b.arriveDay));
}

/** QA's 0.25.5 replay (item 3): riding to a truck whose seat is held for them, not paid with no truck waiting for a seat. */
export const ridingToSeat = (s: Staff): boolean => onTheBus(s) && s.bus!.to !== undefined;

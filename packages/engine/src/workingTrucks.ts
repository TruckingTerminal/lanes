/**
 * A truck counts as capacity by its work (freight.workingTrucks, off by default).
 *
 * Where the engine counts trucks as capacity, each truck of a company counts its weight, from 0 to 1, in place of 1:
 * metrics.ts trucks in service (the population dial reads it); freight.ts the idle trucks in a hub's load-to-truck ratio;
 * board.ts the open-load surplus repositioning reads; contracts.ts a carrier's room for contracts and the carriers fit for
 * an offer; truckSits.ts the idle trucks by hub.
 *
 * A truck's weight:
 * - with a load in hand, 1;
 * - otherwise its loaded miles delivered in the last `days` days over `barMiles`, at most 1.
 * A truck new to its company has delivered nothing there, so it counts from its first load in hand; a truck that changes
 * company starts a new record. Trucks of no company (companyId 0) count 1.
 *
 * Three limits can grow with a company's working trucks, the sum of those weights over its fleet (workingTrucksOf), each by
 * a key of its own that is 0 by default: the Miles of a day (trips.ts milesDayLimit), the week's profit free of the profit
 * tax (token.ts profitTaxFreeFd) and the FD sold in a day (token.ts sellLimitFd).
 *
 * The deliveries are also what the freight rules' idleAfterDays reads (followTrucks.ts, localFreight.ts; 0 by default):
 * how long a truck they count for being in service alone goes on counting without one (serviceCount).
 *
 * The weights are set once a day (step.ts endOfDay, just before the day's metrics close) and read until the next day's;
 * a truck with no weight yet counts 1. Nothing is drawn from any world stream. With the switch off nothing is written and
 * every truck counts 1.
 */
import { dayOf } from "./clock.js";
import type { Company, Truck } from "./types.js";
import type { World } from "./world.js";

/** A truck's deliveries for its current company: `hauls` holds pairs, [day, loaded miles, day, loaded miles, …], oldest first. */
interface WorkRecord {
  co: number;
  hauls: number[];
}

/** The world's state for the rule (World.workTrucks), made on first use. */
export interface WorkingTrucksState {
  /** By truck id: its company and its deliveries inside the window. */
  recs: Record<number, WorkRecord>;
  /** The weight of each company truck by id, as of the last daily sweep. */
  weight: Record<number, number>;
}

export const workingTrucksOn = (w: World): boolean => w.cfg.freight.workingTrucks?.enabled === true;

const state = (w: World): WorkingTrucksState => (w.workTrucks ??= { recs: {}, weight: {} });

/** The truck's weight as capacity: 1 with the switch off, for a truck of no company, and for a truck with no weight yet. */
export function truckWeight(w: World, t: Truck): number {
  if (!workingTrucksOn(w) || t.companyId === 0) return 1;
  return w.workTrucks?.weight[t.id] ?? 1;
}

/**
 * A company's working trucks: the weights of its trucks that are not retired, parked or listed, added up. A truck new to
 * the company today, which has no delivery there and no weight of its own yet, counts from its first load in hand. After its
 * first delivery there it counts the weight set last night (1 where none was set) until the next midnight. With the switch
 * off each counts 1. A brokerage has no trucks: 0.
 */
export function workingTrucksOf(w: World, c: Company): number {
  let n = 0;
  for (const t of w.trucksByCompany.get(c.id) ?? []) {
    if (t.status === "retired" || t.status === "parked" || t.status === "listed") continue;
    const arrived = workingTrucksOn(w) && w.workTrucks?.recs[t.id]?.co !== c.id;
    n += arrived ? (t.loadId !== null ? 1 : 0) : truckWeight(w, t);
  }
  return n;
}

/**
 * Whether a truck with no work of late still counts where it counts for being in service alone, `idleAfterDays` game days
 * read at the end of game day `day`: it has a load in hand, or it delivered one for its company within that many days (the
 * day itself included), or its company is younger than that. Always with `idleAfterDays` 0 or absent, and with the switch
 * off, where no delivery is recorded. The records go back `days` days (sweepWorkingTrucks), so a longer idleAfterDays
 * finds no delivery older than that.
 */
export function atWork(w: World, t: Truck, day: number, idleAfterDays = 0): boolean {
  if (!(idleAfterDays > 0) || !workingTrucksOn(w) || t.companyId === 0) return true;
  if (t.loadId !== null || day - w.companies[t.companyId - 1]!.createdDay < idleAfterDays) return true;
  const r = w.workTrucks?.recs[t.id];
  // Oldest first, in pairs: the last pair's day is the last delivery's.
  return r !== undefined && r.co === t.companyId && r.hauls.length > 0 && r.hauls[r.hauls.length - 2]! > day - idleAfterDays;
}

/**
 * What a company truck in service counts for the freight rules at the end of game day `day`: its weight by its work; or,
 * where it counts for being in service alone (in an opening, and with no weight yet), 1, and 0 once it is not at work
 * (atWork).
 */
export function serviceCount(w: World, t: Truck, day: number, opening: boolean, idleAfterDays = 0): number {
  const weighed = workingTrucksOn(w) && w.workTrucks?.weight[t.id] !== undefined;
  if (!opening && weighed) return truckWeight(w, t);
  return atWork(w, t, day, idleAfterDays) ? 1 : 0;
}

/** A delivery (trips.ts deliver): the truck's loaded miles, on today's date, for its current company. */
export function noteHaul(w: World, t: Truck, miles: number): void {
  if (!workingTrucksOn(w) || t.companyId === 0) return;
  const s = state(w);
  const r = s.recs[t.id];
  const day = dayOf(w.t, w.cfg);
  if (!r || r.co !== t.companyId) s.recs[t.id] = { co: t.companyId, hauls: [day, miles] };
  else r.hauls.push(day, miles);
}

/** Daily, just before the day's metrics close: each company truck's weight for the day to come. */
export function sweepWorkingTrucks(w: World, day: number): void {
  if (!workingTrucksOn(w)) return;
  const k = w.cfg.freight.workingTrucks;
  const s = state(w);
  const weight: Record<number, number> = {};
  for (const t of w.trucks) {
    if (t.companyId === 0) continue;
    let r = s.recs[t.id];
    if (!r || r.co !== t.companyId) s.recs[t.id] = r = { co: t.companyId, hauls: [] };
    // Deliveries on day − days or earlier leave the window.
    let i = 0;
    while (i < r.hauls.length && r.hauls[i]! <= day - k.days) i += 2;
    if (i > 0) r.hauls.splice(0, i);
    let mi = 0;
    for (let j = 1; j < r.hauls.length; j += 2) mi += r.hauls[j]!;
    weight[t.id] = t.loadId !== null ? 1 : Math.min(1, mi / Math.max(1, k.barMiles));
  }
  // Trucks no longer of a company keep no record.
  for (const id of Object.keys(s.recs)) if (!(Number(id) in weight)) delete s.recs[Number(id)];
  s.weight = weight;
}

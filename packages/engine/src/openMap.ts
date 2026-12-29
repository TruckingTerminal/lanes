/**
 * The map opens city by city (freight.openMap, off by default).
 *
 * Each hub is open or closed. The config's `start` hubs are open from the world's first day; a hub never closes. At a
 * closed hub:
 * - its NPC shippers and its facilities post nothing (demand.ts planFreight, through followFactor; freight.ts);
 * - no NPC load, facility load or contract offer is sent to it (freight.ts, contracts.ts), and its own market offers no
 *   contract; a town belongs to its hub's market, so it closes with the hub;
 * - no contract or dedicated lane from or to it is offered, taken (contracts.ts acceptOffer), tendered (freight.ts) or
 *   renewed (contracts.ts weeklyContracts);
 * - no company is based there: the page's join reads closedHubRefusal, and the agents draw homes from open starters;
 * - nothing is bought there (actions.ts buy_facility, businesses.ts buyBusiness), nor a truck stop built on a site
 *   nearest it (businesses.ts buyTruckStop, sites.ts siteHub), and a new facility's outlook there is nothing (demand.ts
 *   facilityOutlook);
 * - no truck runs empty there: by hand (actions.ts reposition_truck), by a reposition order (an order that names it is
 *   recorded as missing it for "closed", board.ts orderMiss) or on a stuck truck's way out (board.ts, freight.ts
 *   bestExitHub).
 *
 * Once a game day (step.ts endOfDay, after the working trucks' sweep, before the day's metrics close) the counted trucks
 * over the open hubs join a window. When the window holds `windowDays` days and its mean is over `trucksPerHub`, the
 * closed hub with the fewest road miles to any open hub opens (ties: the larger weight, then the earlier hub) and the
 * window starts again empty.
 *
 * Counted trucks: every company truck in service (not retired, parked or listed), each by its working-truck weight
 * (workingTrucks.ts; 1 with that switch off or before its first sweep).
 *
 * With freight.localFreight on (localFreight.ts) every hub is open and this rule reads as off.
 *
 * State: World.openMap, made on the first daily step with the switch on. Nothing is drawn from any world stream. With the
 * switch off every hub is open and nothing is written.
 */
import type { Truck } from "./types.js";
import { truckWeight } from "./workingTrucks.js";
import type { World } from "./world.js";

/** The world's state for the rule (World.openMap). */
export interface OpenMapState {
  /** Open, by hub index. */
  open: boolean[];
  /** The counted trucks over the open hubs, a day at a time, since the last opening. */
  hist: number[];
  /** Each opening: the game day and the hub's id. */
  opened: { day: number; hub: string }[];
}

/** freight.localFreight (localFreight.ts), which needs freight.followTrucks: every city open, each city's freight by its own trucks. */
export const localFreightOn = (w: World): boolean => w.cfg.freight.localFreight?.enabled === true && w.cfg.freight.followTrucks?.enabled === true;

/** Whether the map opens city by city: freight.openMap, and never with freight.localFreight on, where no city is closed. */
export const openMapOn = (w: World): boolean => w.cfg.freight.openMap?.enabled === true && !localFreightOn(w);

/** Whether a hub is open: always with the switch off; before the first daily step, whether it is a `start` hub. */
export function hubOpen(w: World, hubIdx: number): boolean {
  if (!openMapOn(w)) return true;
  const open = w.openMap?.open;
  return open ? open[hubIdx] === true : w.cfg.freight.openMap.start.includes(w.net.hubs[hubIdx]!.id);
}

/** The open hubs' indices (every hub with the switch off). */
export function openHubs(w: World): number[] {
  return w.net.hubs.map((_, i) => i).filter((i) => hubOpen(w, i));
}

/** Whether the hub with this id is open (true for an id that names no hub). */
export function hubIdOpen(w: World, hubId: string): boolean {
  const i = w.net.hubs.findIndex((h) => h.id === hubId);
  return i < 0 || hubOpen(w, i);
}

/** How many open hubs a refusal names: the nearest by road, so the words stay short however many are open. */
const REFUSAL_NAMES = 3;

/**
 * The plain words anything at a closed hub is refused with (a start, an empty run, a purchase, a contract), naming the
 * open hubs nearest it by road (at most three, nearest first; ties: the earlier hub); null when the hub is open (or the
 * switch is off).
 */
export function closedHubRefusal(w: World, hubId: string): string | null {
  const i = w.net.hubs.findIndex((h) => h.id === hubId);
  if (i < 0 || hubOpen(w, i)) return null;
  const H = w.net.hubs.length;
  const near = openHubs(w)
    .sort((a, b) => w.net.miles[i * H + a]! - w.net.miles[i * H + b]! || a - b)
    .slice(0, REFUSAL_NAMES)
    .map((j) => w.net.hubs[j]!.name);
  const list = near.length > 1 ? `${near.slice(0, -1).join(", ")} and ${near.at(-1)}` : (near[0] ?? "");
  return `${w.net.hubs[i]!.name} isn't open yet: the map opens one city at a time, and the next one opens once the trucks fill the open ones. Nearest open: ${list}.`;
}

/** A destination's weights (one per lane of the origin, net.lanesFrom order) with closed hubs at 0; the array itself with the switch off. */
export function openDestWeights(w: World, origin: number, weights: number[]): number[] {
  if (!openMapOn(w)) return weights;
  const lanes = w.net.lanesFrom[origin]!;
  return weights.map((x, j) => (hubOpen(w, lanes[j]!.dest) ? x : 0));
}

/** With the switch on, whether every destination weight is 0 (a draw would land on a closed hub); false with it off. */
export function noOpenDest(w: World, weights: readonly number[]): boolean {
  return openMapOn(w) && !weights.some((x) => x > 0);
}

/** Whether a truck is a company's and in service: not retired, parked or listed. */
export const inService = (t: Truck): boolean => t.companyId !== 0 && t.status !== "retired" && t.status !== "parked" && t.status !== "listed";

/** The trucks the map and the freight count: every company truck in service, each by its working-truck weight. */
export function countedTrucks(w: World): number {
  let n = 0;
  for (const t of w.trucks) if (inService(t)) n += truckWeight(w, t);
  return n;
}

/**
 * The mean of counted trucks per open hub the map opens over: trucksPerHub, or in a test world (one with stand-ins)
 * population.humansOnly.testTrucksPerHub when that is set.
 */
export function mapTrucksPerHub(w: World): number {
  const t = w.standIns ? w.cfg.population.humansOnly?.testTrucksPerHub : null;
  return t !== null && t !== undefined ? t : w.cfg.freight.openMap.trucksPerHub;
}

/** Daily (step.ts): the window's day, and an opening when the window's mean is over trucksPerHub (mapTrucksPerHub). */
export function dailyOpenMap(w: World, day: number): void {
  if (!openMapOn(w)) return;
  const k = w.cfg.freight.openMap;
  const s = (w.openMap ??= { open: w.net.hubs.map((h) => k.start.includes(h.id)), hist: [], opened: [] });
  const open = s.open;
  const n = open.filter(Boolean).length;
  s.hist.push(countedTrucks(w) / Math.max(1, n));
  while (s.hist.length > k.windowDays) s.hist.shift();
  const mean = s.hist.reduce((a, b) => a + b, 0) / s.hist.length;
  if (s.hist.length < k.windowDays || !(mean > mapTrucksPerHub(w)) || n >= open.length) return;
  // The closed hub nearest by road to any open one; ties: the larger weight, then the earlier hub.
  const H = w.net.hubs.length;
  let best = -1;
  let bestMi = Infinity;
  for (let i = 0; i < H; i++) {
    if (open[i]) continue;
    let mi = Infinity;
    for (let j = 0; j < H; j++) if (open[j]) mi = Math.min(mi, w.net.miles[i * H + j]!);
    if (mi < bestMi || (mi === bestMi && best >= 0 && w.net.hubs[i]!.weight > w.net.hubs[best]!.weight)) {
      best = i;
      bestMi = mi;
    }
  }
  if (best < 0) return;
  open[best] = true;
  s.opened.push({ day, hub: w.net.hubs[best]!.id });
  s.hist = [];
}

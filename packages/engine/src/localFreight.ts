/**
 * Every city open, and each city's freight follows the trucks there (freight.localFreight, off by default).
 *
 * On (with freight.followTrucks on, whose target, trailer split and cycle it keeps; with that off it does nothing):
 * - no city is closed, whatever freight.openMap says (openMap.ts openMapOn reads false);
 * - each city has a multiplier of its own on its NPC shippers' expected loads (demand.ts planFreight, through
 *   followTrucks.ts followFactor) in place of the nation's one.
 *
 * Once a game day (step.ts endOfDay, from followTrucks.ts dailyFollowTrucks) each city's multiplier is set for the day to
 * come:
 *
 *   base(city)    = the NPC loads a day the city would post at multiplier 1 (cityLoadsAtOne: its part of loadsAtOne), so
 *                   the cities' bases add up to the nation's.
 *   counted(city) = the trucks counted for it (localCounts). Each company truck in service counts its working-truck weight
 *                   (workingTrucks.ts), or 1 while its home city's opening runs; `homeShare` of it for its company's home
 *                   city and the rest for the city it is in, or will next be free in (nextFreeHub). So the cities' counts
 *                   add up to the nation's.
 *   wanted        = followTarget x counted(city) / base(city), at least the floor's and at most the ceiling's.
 *   the floor     = `floorLoadsDay` loads a day for a city of the average size (hub weight), by size for the others; with
 *                   `floorAdds`, the counted trucks' loads come on top of it.
 *   called        = the part of the city's loads its counted trucks call for: followTarget x counted(city) over the loads at
 *                   its multiplier, at most 1. The rest is freight the city posts whoever is there.
 *   the ceiling   = `fullWorld`: that multiple of the city's loads at multiplier 1, its share of freight.baseLoadsPerRound,
 *                   the national freight a round of the engine's full world.
 *   the caps      = from yesterday's toward the wanted one by at most growthCapPerMonth up or fallCapPerMonth down over
 *                   daysPerMonth a day, or by `stepLoadsDay` loads a day where that is more, either way: a small city
 *                   follows its few trucks within days, a big one at the caps' pace.
 *   the opening   = for `openingDays` days (whole ones, rounded; 0: none) from the day the city's first truck is based
 *                   there: every truck based there counts 1 from its first day, and the multiplier takes the wanted one with
 *                   no growth cap. On the first day after, it falls at once to the wanted one where that is lower. A city with
 *                   no truck based there at openingDays days' ends in a row starts a new opening with its next first truck.
 *   idleAfterDays = over 0, a truck that counts 1 for being in service alone (in an opening) counts 0 once it has no load
 *                   in hand and has delivered none for that many days, its company no younger than that
 *                   (workingTrucks.ts serviceCount). The opening's own days go by the trucks based there, as without it.
 *
 * As with the nation's multiplier, the floor, the ceiling and the caps hold the multiplier, not the loads posted: the
 * seasons, the sector, weather, the cycle feed and the emission's volume lever multiply on top in planFreight, and the
 * stabilizer's volume dial and the player-base scale are inside `base`. Before the first daily step every city is at its
 * floor.
 *
 * With followTrucks.byTrailer on, the called part of each city's loads is split between the trailers by the trucks counted
 * for the city, and the rest by the nation's (followTrucks.ts trailerShares, the standing share as there):
 *
 *   loads(trailer) = loads(city) x (called x the city's share of the trailer + (1 - called) x the nation's)
 *
 * NPC shippers tender to brokers from the called part alone, and a broker takes a tender as often as the city's trucks call
 * for a load (cityBrokered); the rest is posted to the board.
 *
 * Docks open in step (openPlaceCount, placeOpen). A city's places have one fixed order (dockOrder): its own point first,
 * then the largest first by the freight they ship and receive. The first of them are open: the multiplier over the
 * ceiling's, as a share of the places, and at least `leastPlaces`. An NPC load's shipper and receiver, and a new contract
 * offer's, are drawn from the open places (openMix, openShippers, openReceivers); a contract keeps its own two places for
 * its term, and an offer made anew on its lane (a renewal's, a lane offered again) draws again the one that is not open then
 * (contracts.ts openEnds); a player's facility ships from its city's own point, always open.
 *
 * The rates read the designed level whatever a city's volume (cityRatio; freight.ts loadTruckRatios): each city's NPC
 * capacity in the load-to-truck ratio takes its own multiplier (cityCapacityScale), as followTrucks.capacityFollows does
 * for the nation; the open loads left from earlier rounds count by the part of the city's loads its trucks call for
 * (cityStockPart; `stock` sets how); and the ratio leans on the designed one with the weight of `steadyTrucks` trucks, so a few loads or one
 * idle truck near a small city move it little, and a big city's reads as it would without it. As that ratio does not tell
 * how many loads a city posts, the expected wait there (freight.ts expectedWaitDays) is at least the time between the new
 * loads expected near it (World.lastNewNear).
 *
 * State: World.localFreight, made on the first daily step with the switch on; World.freightFollow holds the nation's
 * figures made from it. Nothing is drawn from any world stream. With the switch off nothing is written and no reader
 * changes.
 */
import type { Equipment } from "@lanes/config";
import { COMMODITIES, COMMODITY_COUNT, commoditiesFor, PLACE_OF_HUB, seasonMult, type Economy, type Network } from "@lanes/data";
import { clamp } from "./economics.js";
import { followByTrailerOn, followTarget, trailerShares } from "./followTrucks.js";
import { inService, localFreightOn } from "./openMap.js";
import type { Truck } from "./types.js";
import { serviceCount } from "./workingTrucks.js";
import type { World } from "./world.js";

const TRAILERS: readonly Equipment[] = ["van", "reefer", "flatbed"];
const E = TRAILERS.length;
const at = (hubIdx: number, e: number): number => hubIdx * E + e;

/** The world's state for the rule (World.localFreight), by hub index: the multipliers for the day to come and what set them. */
export interface LocalFreightState {
  /** The game day it was last set. */
  day: number;
  /** Each city's multiplier, and with byTrailer each trailer's there (three a city: van, reefer, flatbed). */
  mult: number[];
  byTrailer?: number[];
  /** The trucks counted for each city. */
  counted: number[];
  /** The part of each city's loads its counted trucks call for: the wanted loads over the multiplier's, at most 1. */
  called: number[];
  /** The day whose end first counted a truck based there, for the opening running or last run; null before the first. */
  first: (number | null)[];
  /** The last day a truck in service was based there; null before the first. */
  last: (number | null)[];
}

const K = (w: World) => w.cfg.freight.localFreight!;

/** Every hub's weight added up, and the average city's. */
function weights(net: Network): { all: number; mean: number } {
  let all = 0;
  for (const h of net.hubs) all += h.weight;
  return { all, mean: all / Math.max(1, net.hubs.length) };
}

/** The NPC loads a day of one trailer a city would post at multiplier 1: its part of followTrucks.ts loadsAtOneFor. */
export function cityLoadsAtOneFor(w: World, hubIdx: number, eq: Equipment): number {
  const { cfg, net } = w;
  const h = net.hubs[hubIdx]!;
  return ((cfg.freight.baseLoadsPerRound * h.weight * cfg.freight.equipmentShare[eq] * h.imbalance[eq]) / weights(net).all) * cfg.time.boardRoundHours.length * w.stab.volumeMult * w.demandScale;
}

/** The NPC loads a day a city would post at multiplier 1, every trailer. */
export const cityLoadsAtOne = (w: World, hubIdx: number): number => TRAILERS.reduce((s, e) => s + cityLoadsAtOneFor(w, hubIdx, e), 0);

/** The ceiling's multiplier, at least 0. */
const fullMult = (w: World): number => Math.max(0, K(w).fullWorld);

/** A city's floor in loads a day: floorLoadsDay (at least 0) by its size over the average city's. */
export const cityFloorDay = (w: World, hubIdx: number): number => (Math.max(0, K(w).floorLoadsDay) * w.net.hubs[hubIdx]!.weight) / weights(w.net).mean;

/** The multiplier at a city's floor, never over the ceiling. */
function floorMult(w: World, hubIdx: number): number {
  const base = cityLoadsAtOne(w, hubIdx);
  return base > 0 ? Math.min(fullMult(w), cityFloorDay(w, hubIdx) / base) : 0;
}

/**
 * The city a truck counts for by where it is: the city its next load ahead delivers to, else its load in hand's, else the
 * one an empty run is heading for, else the one it stands in (a truck in the shop, resting or idle).
 */
export function nextFreeHub(w: World, t: Truck): number {
  const ahead = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  if (ahead) return ahead.dest;
  const load = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  if (load) return load.dest;
  return t.status === "repositioning" ? t.targetHub : t.hub;
}

/** The trucks counted for each city, and by trailer there (three a city), with the openings that hold for the day to come. */
export interface LocalCounts {
  counted: number[];
  byTrailer: number[];
  /** Company trucks in service based at each city. */
  based: number[];
}

/** The whole days a city's opening lasts; 0, no city has one. */
const openingDays = (w: World): number => Math.max(0, Math.round(K(w).openingDays));

/** Whether a city's opening holds for the multiplier of the day after `day`, its first truck counted at the end of `first`. */
const inOpening = (w: World, first: number | null, day: number): boolean => first !== null && day - first < openingDays(w);

/** The trucks counted for each city as the world stands, the openings read from `first` (each city's first day). */
export function localCounts(w: World, day: number, first: readonly (number | null)[]): LocalCounts {
  const n = w.net.hubs.length;
  const counted = new Array<number>(n).fill(0);
  const byTrailer = new Array<number>(n * E).fill(0);
  const based = new Array<number>(n).fill(0);
  const home = clamp(K(w).homeShare, 0, 1);
  for (const t of w.trucks) {
    if (!inService(t)) continue;
    const from = w.companies[t.companyId - 1]!.homeHub;
    based[from]!++;
    const x = serviceCount(w, t, day, inOpening(w, first[from] ?? null, day), K(w).idleAfterDays);
    const e = TRAILERS.indexOf(t.trailer);
    const to = nextFreeHub(w, t);
    counted[from]! += x * home;
    counted[to]! += x * (1 - home);
    byTrailer[at(from, e)]! += x * home;
    byTrailer[at(to, e)]! += x * (1 - home);
  }
  return { counted, byTrailer, based };
}

/** The figures of the nation's multiplier the cities' add up to, for World.freightFollow (followTrucks.ts). */
export interface LocalNation {
  /** The loads a day at the cities' multipliers, before the factors after them. */
  loads: number;
  counted: number;
  /** Each trailer's part of `loads`. */
  byTrailer: Record<Equipment, number>;
}

/** Daily (followTrucks.ts dailyFollowTrucks): each city's multiplier for the day to come. */
export function dailyLocalFreight(w: World, day: number): LocalNation {
  const k = K(w);
  const n = w.net.hubs.length;
  const s = w.localFreight;
  const dpm = w.cfg.time.daysPerMonth;
  const target = followTarget(w, day);
  const full = fullMult(w);
  const span = openingDays(w);
  // A city's first truck: in a city with none yet, or none at the ends of the last `span` days. With no openings, no day is it.
  const first = s ? [...s.first] : new Array<number | null>(n).fill(null);
  const last = s ? [...s.last] : new Array<number | null>(n).fill(null);
  const here = new Array<boolean>(n).fill(false);
  for (const t of w.trucks) if (inService(t)) here[w.companies[t.companyId - 1]!.homeHub] = true;
  for (let i = 0; i < n; i++) {
    if (!here[i]) continue;
    if (span > 0 && (last[i] === null || day - last[i]! > span)) first[i] = day;
    last[i] = day;
  }
  const c = localCounts(w, day, first);
  const by = followByTrailerOn(w);
  const nationBy: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
  c.byTrailer.forEach((x, j) => (nationBy[TRAILERS[j % E]!] += x));
  const nationShare = by ? trailerShares(w, nationBy) : null;
  const mult = new Array<number>(n).fill(0);
  const called = new Array<number>(n).fill(0);
  const byTrailer = new Array<number>(n * E).fill(0);
  const nation: LocalNation = { loads: 0, counted: 0, byTrailer: { van: 0, reefer: 0, flatbed: 0 } };
  for (let i = 0; i < n; i++) {
    const base = cityLoadsAtOne(w, i);
    nation.counted += c.counted[i]!;
    if (!(base > 0)) continue;
    const floor = floorMult(w, i);
    const asked = (target * c.counted[i]!) / base;
    const wanted = clamp(k.floorAdds ? floor + asked : asked, floor, full);
    const prev = s?.mult[i];
    const step = k.stepLoadsDay / base;
    let m = wanted;
    if (prev !== undefined) {
      const opening = inOpening(w, first[i]!, day);
      const after = span > 0 && first[i] !== null && day - first[i]! === span;
      const up = opening ? wanted : Math.min(wanted, prev + Math.max((prev * k.growthCapPerMonth) / dpm, step));
      m = after && wanted < prev ? wanted : Math.max(up, prev - Math.max((prev * k.fallCapPerMonth) / dpm, step));
    }
    m = clamp(m, floor, full);
    mult[i] = m;
    const part = m > 0 ? Math.min(1, asked / m) : 0;
    called[i] = part;
    nation.loads += m * base;
    // Each trailer's loads: the called part by the trucks counted for the city, the rest by the nation's.
    const own = nationShare && part > 0 ? trailerShares(w, { van: c.byTrailer[at(i, 0)]!, reefer: c.byTrailer[at(i, 1)]!, flatbed: c.byTrailer[at(i, 2)]! }) : null;
    TRAILERS.forEach((eq, e) => {
      const one = cityLoadsAtOneFor(w, i, eq);
      const share = nationShare ? (own ? part * own[eq] + (1 - part) * nationShare[eq] : nationShare[eq]) : null;
      const x = share !== null ? (one > 0 ? (m * share * base) / one : 0) : m;
      byTrailer[at(i, e)] = x;
      nation.byTrailer[eq] += x * one;
    });
  }
  w.localFreight = { day, mult, ...(by ? { byTrailer } : {}), counted: c.counted, called, first, last };
  return nation;
}

/** A city's multiplier on its NPC shippers' loads, or with byTrailer one trailer's; its floor before the first daily step. */
export function cityMult(w: World, hubIdx: number, eq?: Equipment): number {
  const s = w.localFreight;
  if (!s) return floorMult(w, hubIdx);
  if (eq !== undefined && s.byTrailer && followByTrailerOn(w)) return s.byTrailer[at(hubIdx, TRAILERS.indexOf(eq))]!;
  return s.mult[hubIdx]!;
}

/** The part of a city's loads its counted trucks call for (LocalFreightState.called); 0 before the first daily step. */
export const cityCalled = (w: World, hubIdx: number): number => w.localFreight?.called[hubIdx] ?? 0;

/**
 * The part of freight.npcBrokerOnlyShare a city's shippers tender to brokers (freight.ts generateRoundFreight): shippers
 * tender from the called part of the city's loads, and a broker takes a tender there as often as the city's trucks call for
 * a load, so cityCalled twice. The rest is posted to the board. 1 where the trucks call for all the city posts.
 */
export function cityBrokered(w: World, hubIdx: number): number {
  const c = cityCalled(w, hubIdx);
  return c * c;
}

/**
 * The part of a city's open loads from earlier rounds the load-to-truck ratio counts, by localFreight.stock: "called",
 * cityCalled; "all", 1; "none", 0.
 */
export function cityStockPart(w: World, hubIdx: number): number {
  const k = K(w).stock;
  return k === "all" ? 1 : k === "none" ? 0 : cityCalled(w, hubIdx);
}

/**
 * The load-to-truck ratio near a city (freight.ts loadTruckRatios), before the clamp: `loads` over `trucks`, each with the
 * designed ratio's part of `steadyTrucks` trucks added. `designed` is the loads the NPC shippers near are expected to post
 * this round and the NPC capacity near they are over; with none expected, the ratio is `loads` over `trucks`, held over
 * at least one truck.
 */
export function cityRatio(w: World, loads: number, trucks: number, designed: { loads: number; cap: number }): number {
  const lean = designed.cap > 0 ? Math.max(0, K(w).steadyTrucks) : 0;
  if (!(lean > 0)) return loads / Math.max(designed.cap > 0 ? Math.min(1, designed.cap) : 1, trucks);
  return (loads + (lean * designed.loads) / designed.cap) / (trucks + lean);
}

/** Each city's places in their fixed order, and each place's position in its city's; static, so kept per economy and config. */
interface DockOrder {
  order: number[][];
  rank: Int32Array;
}
const orders = new WeakMap<Economy, WeakMap<object, DockOrder>>();

/**
 * Each city's places in the order they open: its own point first, then the largest first (ties: the earlier place). A
 * place's size is its share of what the city ships and of what it receives over the year: for each trailer, by the
 * freight's share of the trailer, its part of the city's production of the trailer's commodities, and its part of the
 * city's consumption of each of them, a commodity weighed by the nation's production of it.
 */
export function dockOrder(w: World): DockOrder {
  const eco = w.net.economy;
  let byCfg = orders.get(eco);
  if (!byCfg) orders.set(eco, (byCfg = new WeakMap()));
  const kept = byCfg.get(w.cfg);
  if (kept) return kept;
  const C = COMMODITY_COUNT;
  const share = w.cfg.freight.equipmentShare;
  const nation = new Float64Array(C);
  for (let j = 0; j < eco.production.length; j++) nation[j % C]! += eco.production[j]!;
  const nationOf: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
  COMMODITIES.forEach((k, c) => (nationOf[k.equipment] += nation[c]!));
  const rank = new Int32Array(eco.places.length);
  const order = eco.byMarket.map((list, m) => {
    const ships: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
    const takes = new Float64Array(C);
    for (const p of list) {
      COMMODITIES.forEach((k, c) => {
        ships[k.equipment] += eco.production[p * C + c]!;
        takes[c]! += eco.consumption[p * C + c]!;
      });
    }
    const size = new Map<number, number>();
    for (const p of list) {
      let x = 0;
      COMMODITIES.forEach((k, c) => {
        if (ships[k.equipment] > 0) x += (share[k.equipment] * eco.production[p * C + c]!) / ships[k.equipment];
        if (takes[c]! > 0 && nationOf[k.equipment] > 0) x += (share[k.equipment] * (nation[c]! / nationOf[k.equipment]) * eco.consumption[p * C + c]!) / takes[c]!;
      });
      size.set(p, x);
    }
    const own = PLACE_OF_HUB[m]!;
    const sorted = [...list].sort((a, b) => Number(b === own) - Number(a === own) || size.get(b)! - size.get(a)! || a - b);
    sorted.forEach((p, i) => (rank[p] = i));
    return sorted;
  });
  const out = { order, rank };
  byCfg.set(w.cfg, out);
  return out;
}

/** How many of a city's places are open: its multiplier's share of the ceiling's, at least leastPlaces; every one with the switch off. */
export function openPlaceCount(w: World, hubIdx: number): number {
  const n = w.net.economy.byMarket[hubIdx]!.length;
  if (!localFreightOn(w)) return n;
  const full = fullMult(w);
  const part = full > 0 ? cityMult(w, hubIdx) / full : 1;
  return Math.min(n, Math.max(1, K(w).leastPlaces, Math.ceil(n * part - 1e-9)));
}

/** Whether a place ships and receives NPC freight today: among its city's open places; always with the switch off. */
export function placeOpen(w: World, place: number): boolean {
  if (!localFreightOn(w)) return true;
  return dockOrder(w).rank[place]! < openPlaceCount(w, w.net.economy.places[place]!.market);
}

/** A city's open places, in their order. */
export const openPlaces = (w: World, hubIdx: number): number[] => dockOrder(w).order[hubIdx]!.slice(0, openPlaceCount(w, hubIdx));

/** data flows.ts originWeights over a city's open places: who there ships a commodity this month, by weight. */
export function openShippers(w: World, hubIdx: number, c: number, month: number): { place: number; weight: number }[] {
  const { production, places } = w.net.economy;
  const out: { place: number; weight: number }[] = [];
  for (const p of openPlaces(w, hubIdx)) {
    const weight = production[p * COMMODITY_COUNT + c]! * seasonMult(c, places[p]!, month);
    if (weight > 0) out.push({ place: p, weight });
  }
  return out;
}

/** data flows.ts destWeights over a city's open places: who there receives a commodity, by weight. */
export function openReceivers(w: World, hubIdx: number, c: number): { place: number; weight: number }[] {
  const { consumption } = w.net.economy;
  const out: { place: number; weight: number }[] = [];
  for (const p of openPlaces(w, hubIdx)) {
    const weight = consumption[p * COMMODITY_COUNT + c]!;
    if (weight > 0) out.push({ place: p, weight });
  }
  return out;
}

/**
 * data flows.ts marketMix over open places: what a city's open places ship this month on a trailer, by weight, of the
 * commodities an open place at `dest` receives. Empty where there is none: such a load runs between the two cities' own
 * points, as one of a commodity with no shipper or receiver does with the switch off.
 */
export function openMix(w: World, hubIdx: number, dest: number, eq: Equipment, month: number): { commodity: number; weight: number }[] {
  const { production, consumption, places } = w.net.economy;
  const from = openPlaces(w, hubIdx);
  const to = openPlaces(w, dest);
  const out: { commodity: number; weight: number }[] = [];
  for (const c of commoditiesFor(eq)) {
    let x = 0;
    for (const p of from) x += production[p * COMMODITY_COUNT + c]! * seasonMult(c, places[p]!, month);
    if (x > 0 && to.some((p) => consumption[p * COMMODITY_COUNT + c]! > 0)) out.push({ commodity: c, weight: x });
  }
  return out;
}

/** One city for the page (localCities). */
export interface LocalCity {
  /** The city's hub index. */
  hub: number;
  /** The companies based there with a truck in service, and those trucks. */
  companies: number;
  trucksBased: number;
  /** The trucks counted for it at the last daily step. */
  counted: number;
  /** Its multiplier, and the loads a day it makes before seasons, the sector, weather, the cycle feed and the emission's volume lever. */
  mult: number;
  loadsDay: number;
  /** The same at its floor and at its ceiling. */
  floorDay: number;
  ceilingDay: number;
  /** Its places open today, and all of them. */
  placesOpen: number;
  places: number;
  /** The days left of its opening, the day to come included; 0 with none running. */
  openingLeft: number;
}

/** For the page: every city's companies, trucks counted, loads a day and open places. Null with the switch off. Reads only. */
export function localCities(w: World): LocalCity[] | null {
  if (!localFreightOn(w)) return null;
  const s = w.localFreight;
  const trucks = w.net.hubs.map(() => 0);
  const cos = w.net.hubs.map(() => new Set<number>());
  for (const t of w.trucks) {
    if (!inService(t)) continue;
    const home = w.companies[t.companyId - 1]!.homeHub;
    trucks[home]!++;
    cos[home]!.add(t.companyId);
  }
  return w.net.hubs.map((_, i) => {
    const base = cityLoadsAtOne(w, i);
    const first = s?.first[i] ?? null;
    return {
      hub: i,
      companies: cos[i]!.size,
      trucksBased: trucks[i]!,
      counted: s?.counted[i] ?? 0,
      mult: cityMult(w, i),
      loadsDay: cityMult(w, i) * base,
      floorDay: floorMult(w, i) * base,
      ceilingDay: fullMult(w) * base,
      placesOpen: openPlaceCount(w, i),
      places: w.net.economy.byMarket[i]!.length,
      openingLeft: s && first !== null ? Math.max(0, openingDays(w) - (s.day - first)) : 0,
    };
  });
}

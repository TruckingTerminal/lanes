/**
 * NPC shippers post in step with the trucks at work (freight.followTrucks, off by default).
 *
 * Once a game day (step.ts endOfDay, after the working trucks' sweep and the map's day, before the day's metrics close)
 * one national multiplier on NPC shippers' expected loads (demand.ts planFreight, through followFactor) is set for the
 * day to come:
 *
 *   target a truck a day = perTruckDay x (1 + cycleAmp x sin(2 pi day / cycleDays + phase)), held inside `band`; the phase
 *                          comes from the world's seed by an integer hash (no draw).
 *   base                 = the NPC loads a day the open hubs would post at multiplier 1: baseLoadsPerRound by the open
 *                          hubs' share of hub weight, each by its trailer mix and imbalance, times the rounds a day, times
 *                          the stabilizer's volume dial and the player-base scale. So this rule stands in for those two
 *                          national scalars; seasons, the sector, weather and the cycle feed and the emission's volume
 *                          lever still multiply on top, in planFreight, as before.
 *   wanted multiplier    = target x counted trucks / base (followCounted).
 *   the multiplier       moves from yesterday's toward the wanted one by at most growthCapPerMonth up or fallCapPerMonth
 *                          down over daysPerMonth each day (compounded over a month: about +28% or -22% at 0.25), and is
 *                          never under minLoadsDay / base. On its first day it takes the wanted one (or that floor) at
 *                          once; before the first day's end it is 1.
 *
 * The floor and the caps hold the multiplier, not the loads posted: the factors after it (seasons, the emission's volume
 * lever, ...) can put the loads under minLoadsDay, a city that opens adds its loads to `base` at once, and a move of the
 * volume dial or the player-base scale reaches the loads at once and is worked back at the caps' pace.
 *
 * opening (freight.followTrucks.opening, off by default): for each of a world's first `days` game days the counted
 * trucks are every company truck in service, each counting 1 from its first day (followCounted), and the multiplier takes
 * the wanted one with no growth cap (the fall cap and the floor as above). On the first day after them the count is the
 * working weights again and the multiplier falls at once to the wanted one where that is lower; from then on the caps
 * hold it. Only this multiplier reads the opening's count; the working weights and their other readers are unchanged.
 * With `opening.idleAfterDays` over 0, a truck that counts for being in service alone counts 0 once it has no load in hand
 * and has delivered none for that many days, its company no younger than that (workingTrucks.ts serviceCount).
 *
 * byTrailer (freight.followTrucks.byTrailer, off by default): the day's NPC loads at the multiplier are split between the
 * trailers by the trucks each pulls (followCountedByTrailer: the same count as the multiplier's, by the truck's trailer),
 * each trailer's share at least `standingShare` (the others share the rest by their trucks; with no truck counted, each
 * trailer's share at multiplier 1). A trailer's multiplier is the day's multiplier times its share of the loads over its
 * share of loadsAtOne (loadsAtOneFor), so the loads at the multipliers add up to the day's multiplier times loadsAtOne,
 * as without it: the total is unchanged in this reference measure. planFreight reads each trailer's (followFactor with
 * the trailer); the loads it plans can differ a little from the total without it, as the factors that multiply on top
 * (each trailer's seasons, the sector, weather and the cycle feed) differ by trailer. followTrailers reads each trailer's
 * figures for the day.
 *
 * With freight.localFreight on (localFreight.ts) each city has a multiplier of its own in place of the nation's, read here
 * by followFactor and npcCapacityScale for a hub; this state then holds the nation's figures the cities' add up to: `mult`
 * is the loads a day at the cities' multipliers over `base`, and each trailer's the same for the trailer.
 *
 * State: World.freightFollow, made on the first daily step with the switch on. Nothing is drawn from any world stream.
 * With the switch off the factor is 1 at every open hub and nothing is written.
 */
import type { Equipment } from "@lanes/config";
import { dsin } from "@lanes/data";
import { cityMult, dailyLocalFreight, localCounts } from "./localFreight.js";
import { hubOpen, inService, localFreightOn } from "./openMap.js";
import { serviceCount } from "./workingTrucks.js";
import type { Truck } from "./types.js";
import type { World } from "./world.js";

const TRAILERS: readonly Equipment[] = ["van", "reefer", "flatbed"];

/** The world's state for the rule (World.freightFollow): the multiplier for the day to come and the figures it was set from. */
export interface FreightFollowState {
  mult: number;
  /** The game day it was last set. */
  day: number;
  counted: number;
  base: number;
  target: number;
  /** byTrailer: each trailer's multiplier for the day to come, and its share of the day's loads. Absent with it off. */
  byTrailer?: Record<Equipment, number>;
  trailerShare?: Record<Equipment, number>;
}

export const followTrucksOn = (w: World): boolean => w.cfg.freight.followTrucks?.enabled === true;

/** freight.followTrucks.byTrailer: whether the day's loads are split between the trailers by their trucks. */
export const followByTrailerOn = (w: World): boolean => followTrucksOn(w) && w.cfg.freight.followTrucks.byTrailer?.enabled === true;

/**
 * The multiplier on NPC shippers' loads, the open map aside: 1 with the switch off or before it is first set; with
 * byTrailer, the trailer's own multiplier where `eq` is given. With followTrucks.capacityFollows, the hubs' NPC capacity in
 * the load-to-truck ratio reads it (npcCapacityScale).
 */
export function followMult(w: World, eq?: Equipment): number {
  if (!followTrucksOn(w) || !w.freightFollow) return 1;
  const by = w.freightFollow.byTrailer;
  return eq !== undefined && by !== undefined && followByTrailerOn(w) ? by[eq] : w.freightFollow.mult;
}

/** followMult for a hub's NPC shippers: with freight.localFreight on, the city's own multiplier (localFreight.ts cityMult). */
const hubMult = (w: World, eq?: Equipment, hubIdx?: number): number => (hubIdx !== undefined && localFreightOn(w) ? cityMult(w, hubIdx, eq) : followMult(w, eq));

/**
 * freight.followTrucks.capacityFollows: whether the hubs' NPC capacity in the load-to-truck ratio is scaled
 * (npcCapacityScale). Always with freight.localFreight on.
 */
export const capacityFollowsOn = (w: World): boolean => followTrucksOn(w) && (w.cfg.freight.followTrucks.capacityFollows === true || localFreightOn(w));

/**
 * freight.followTrucks.capacityFollows: the scale on each hub's NPC capacity in the load-to-truck ratio
 * (npc.trucksPerHubWeight x the hub's weight x the trailer's share; freight.ts loadTruckRatios), and the ratio's floor in
 * place of one truck: followMult (the trailer's own with byTrailer where `eq` is given, the day's without it) x the
 * stabilizer's volume dial x the player-base scale x perTruckDay / the target the round's loads follow (the target the
 * multiplier was last set from, FreightFollowState.target; before the first set, today's followTarget; a target of 0
 * takes no swing). planFreight posts each hub's NPC loads at its loads with the multiplier, the dial and the scale at 1,
 * times all three, so this round's NPC loads near a hub over the scaled capacity read those loads over the unscaled
 * capacity, times the target over perTruckDay: the designed level with the cycle's swing on it, whatever the count of
 * trucks, the caps on the multiplier, the opening, the open map, the dial or the scale. 1 with the switch off. 0 where
 * the product is not a positive finite number: the trailer's multiplier is 0 (a standing share of 0 with none of its
 * trucks counted, or no loads at multiplier 1 for it) or the day's is (minLoadsDay 0 with no truck counted), so no NPC
 * loads are posted there and there is nothing to scale; the ratio's floor there is one truck, as with the switch off.
 * `hubIdx`: with freight.localFreight on, the scale at that hub, by its own multiplier; without it, the same everywhere.
 */
export function npcCapacityScale(w: World, eq?: Equipment, hubIdx?: number): number {
  if (!capacityFollowsOn(w)) return 1;
  const target = w.freightFollow?.target ?? followTarget(w, dayOfFollow(w));
  const swing = target > 0 ? w.cfg.freight.followTrucks.perTruckDay / target : 1;
  const s = hubMult(w, eq, hubIdx) * w.stab.volumeMult * w.demandScale * swing;
  return s > 0 && Number.isFinite(s) ? s : 0;
}

/** NPC shippers' factor at a hub (demand.ts planFreight): 0 at a closed hub, else followMult; with freight.localFreight on, the city's own. */
export function followFactor(w: World, hubIdx: number, eq?: Equipment): number {
  if (!hubOpen(w, hubIdx)) return 0;
  return hubMult(w, eq, hubIdx);
}

/**
 * One trailer's part of the day's NPC loads with byTrailer on (followTrailers): its share of the day's loads in the
 * reference measure (`share`), its multiplier (`mult`, followFactor's for the trailer), its loads a day at multiplier 1
 * (`atOne`, loadsAtOneFor as the world stands) and the trucks counted for it (`counted`, followCountedByTrailer's as the
 * world stands: the opening's count or the working weights).
 */
export interface TrailerFollow {
  share: number;
  mult: number;
  atOne: number;
  counted: number;
}

/**
 * For the page: each trailer's share of the day's NPC loads and its multiplier as the day's step set them
 * (FreightFollowState byTrailer and trailerShare), beside its loads at multiplier 1 and its trucks counted as the world
 * stands. So `mult` × `atOne` is the loads a day planned for the trailer before seasons, the sector, weather, the cycle
 * feed and the emission's volume lever. Null with freight.followTrucks.byTrailer off or before the multiplier is first set.
 */
export function followTrailers(w: World): Record<Equipment, TrailerFollow> | null {
  const s = w.freightFollow;
  if (!followByTrailerOn(w) || !s?.byTrailer || !s.trailerShare) return null;
  const counted = followCountedByTrailer(w, dayOfFollow(w));
  const one = (e: Equipment): TrailerFollow => ({ share: s.trailerShare![e], mult: s.byTrailer![e], atOne: loadsAtOneFor(w, e), counted: counted[e] });
  return { van: one("van"), reefer: one("reefer"), flatbed: one("flatbed") };
}

/** The day followCountedByTrailer is read for now: the day whose end sets the next multiplier. */
const dayOfFollow = (w: World): number => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);

/** NPC loads a day the open hubs would post at multiplier 1 (see the file's head). */
export function loadsAtOne(w: World): number {
  const { cfg, net } = w;
  const sh = cfg.freight.equipmentShare;
  let all = 0;
  let open = 0;
  net.hubs.forEach((h, i) => {
    all += h.weight;
    if (hubOpen(w, i)) open += h.weight * (sh.van * h.imbalance.van + sh.reefer * h.imbalance.reefer + sh.flatbed * h.imbalance.flatbed);
  });
  return ((cfg.freight.baseLoadsPerRound * open) / all) * cfg.time.boardRoundHours.length * w.stab.volumeMult * w.demandScale;
}

/** byTrailer: the NPC loads a day of one trailer the open hubs would post at multiplier 1 (loadsAtOne's, for that trailer alone). */
export function loadsAtOneFor(w: World, eq: Equipment): number {
  const { cfg, net } = w;
  const sh = cfg.freight.equipmentShare[eq];
  let all = 0;
  let open = 0;
  net.hubs.forEach((h, i) => {
    all += h.weight;
    if (hubOpen(w, i)) open += h.weight * sh * h.imbalance[eq];
  });
  return ((cfg.freight.baseLoadsPerRound * open) / all) * cfg.time.boardRoundHours.length * w.stab.volumeMult * w.demandScale;
}

/** The cycle's phase from the world's seed, in [0, 2 pi). */
export function followPhase(seed: number): number {
  const h = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return (2 * Math.PI * h) / 4294967296;
}

/** The target loads a day for each counted truck on a game day: the cycle's swing on perTruckDay, held inside the band. */
export function followTarget(w: World, day: number): number {
  const k = w.cfg.freight.followTrucks;
  const swing = 1 + k.cycleAmp * dsin((2 * Math.PI * day) / k.cycleDays + followPhase(w.seed));
  return Math.max(k.band[0], Math.min(k.band[1], k.perTruckDay * swing));
}

/**
 * freight.followTrucks.opening: the opening's length in game days (0 with it off). Its days are the world's days 0 to
 * days - 1; the multiplier set at the end of `day` is for day + 1.
 */
export function followOpeningDays(w: World): number {
  const o = w.cfg.freight.followTrucks?.opening;
  return followTrucksOn(w) && o?.enabled === true ? Math.max(0, o.days) : 0;
}

/** Whether the multiplier for the day after `day` is an opening day's (freight.followTrucks.opening). */
export const followOpening = (w: World, day: number): boolean => day + 1 < followOpeningDays(w);

/** What a truck in service counts for the multiplier of the day after `day`: in the opening 1, else its working weight (serviceCount, with opening.idleAfterDays). */
const countOf = (w: World, t: Truck, day: number, opening: boolean): number => serviceCount(w, t, day, opening, w.cfg.freight.followTrucks.opening?.idleAfterDays);

/**
 * The trucks the multiplier for the day after `day` counts: during the opening every company truck in service, each 1
 * (none retired, parked, listed or of no company); otherwise each by its working weight, as openMap.ts countedTrucks. With
 * opening.idleAfterDays over 0, a truck counted for being in service alone is left out once it is not at work (countOf).
 * With freight.localFreight on, the cities' counts added up (localCounts).
 */
export function followCounted(w: World, day: number): number {
  if (localFreightOn(w)) return localCounts(w, day, w.localFreight?.first ?? []).counted.reduce((s, x) => s + x, 0);
  const opening = followOpening(w, day);
  let n = 0;
  for (const t of w.trucks) if (inService(t)) n += countOf(w, t, day, opening);
  return n;
}

/** byTrailer: followCounted's trucks by the trailer each pulls (the opening's count, else the working weights); with freight.localFreight on, the cities' (localCounts). */
export function followCountedByTrailer(w: World, day: number): Record<Equipment, number> {
  const n: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
  if (localFreightOn(w)) {
    localCounts(w, day, w.localFreight?.first ?? []).byTrailer.forEach((x, j) => (n[TRAILERS[j % TRAILERS.length]!] += x));
    return n;
  }
  const opening = followOpening(w, day);
  for (const t of w.trucks) {
    if (!inService(t)) continue;
    n[t.trailer] += countOf(w, t, day, opening);
  }
  return n;
}

/**
 * byTrailer: each trailer's share of the day's loads from the trucks counted for it: its trucks' share, at least
 * `standingShare` (held in [0, 1/3]); the trailers over it share what the others leave by their trucks. With no truck
 * counted, each trailer's share of loadsAtOne.
 */
export function trailerShares(w: World, counted: Record<Equipment, number>): Record<Equipment, number> {
  const k = w.cfg.freight.followTrucks.byTrailer;
  const least = Math.max(0, Math.min(1 / 3, k?.standingShare ?? 0));
  const total = TRAILERS.reduce((s, e) => s + counted[e], 0);
  if (!(total > 0)) {
    const base = TRAILERS.map((e) => loadsAtOneFor(w, e));
    const sum = base.reduce((s, x) => s + x, 0);
    return { van: sum > 0 ? base[0]! / sum : 1 / 3, reefer: sum > 0 ? base[1]! / sum : 1 / 3, flatbed: sum > 0 ? base[2]! / sum : 1 / 3 };
  }
  // The trailers under the least take it; the rest share what is left by their trucks. A trailer pushed under the least
  // by that sharing takes it too (at most two passes: three trailers, the least at most a third).
  const held = new Set<Equipment>();
  for (let pass = 0; pass < TRAILERS.length; pass++) {
    const free = TRAILERS.filter((e) => !held.has(e));
    const left = 1 - least * held.size;
    const trucks = free.reduce((s, e) => s + counted[e], 0);
    let changed = false;
    for (const e of free) {
      if ((trucks > 0 ? (left * counted[e]) / trucks : left / free.length) < least) {
        held.add(e);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const free = TRAILERS.filter((e) => !held.has(e));
  const left = 1 - least * held.size;
  const trucks = free.reduce((s, e) => s + counted[e], 0);
  const share = { van: least, reefer: least, flatbed: least };
  for (const e of free) share[e] = trucks > 0 ? (left * counted[e]) / trucks : left / free.length;
  return share;
}

/** Daily (step.ts): the multiplier for the day to come. */
export function dailyFollowTrucks(w: World, day: number): void {
  if (!followTrucksOn(w)) return;
  if (localFreightOn(w)) {
    // freight.localFreight: each city's multiplier, and here the nation's figures they add up to.
    const { loads, counted, byTrailer } = dailyLocalFreight(w, day);
    const base = loadsAtOne(w);
    w.freightFollow = { mult: base > 0 ? loads / base : 0, day, counted, base, target: followTarget(w, day) };
    if (followByTrailerOn(w)) {
      const of = (x: (e: Equipment) => number): Record<Equipment, number> => ({ van: x("van"), reefer: x("reefer"), flatbed: x("flatbed") });
      w.freightFollow.byTrailer = of((e) => (loadsAtOneFor(w, e) > 0 ? byTrailer[e] / loadsAtOneFor(w, e) : 0));
      w.freightFollow.trailerShare = of((e) => (loads > 0 ? byTrailer[e] / loads : 0));
    }
    return;
  }
  const k = w.cfg.freight.followTrucks;
  const counted = followCounted(w, day);
  const base = loadsAtOne(w);
  const target = followTarget(w, day);
  const floor = base > 0 ? k.minLoadsDay / base : 0;
  const wanted = base > 0 ? (target * counted) / base : 0;
  const dpm = w.cfg.time.daysPerMonth;
  const s = w.freightFollow;
  // opening: no growth cap while it runs; on its first day after, down to the wanted one at once where that is lower.
  const opening = followOpening(w, day);
  const after = !opening && followOpeningDays(w) > 0 && day + 1 === followOpeningDays(w);
  const up = opening ? wanted : Math.min(s ? s.mult * (1 + k.growthCapPerMonth / dpm) : wanted, wanted);
  const m = !s ? wanted : after && wanted < s.mult ? wanted : Math.max(s.mult * (1 - k.fallCapPerMonth / dpm), up);
  const mult = Math.max(floor, m);
  w.freightFollow = { mult, day, counted, base, target };
  if (followByTrailerOn(w)) {
    // byTrailer: the day's loads at `mult` split between the trailers by their trucks.
    const share = trailerShares(w, followCountedByTrailer(w, day));
    const by: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
    for (const e of TRAILERS) {
      const one = loadsAtOneFor(w, e);
      by[e] = one > 0 ? (mult * share[e] * base) / one : 0;
    }
    w.freightFollow.byTrailer = by;
    w.freightFollow.trailerShare = share;
  }
}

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
 *   wanted multiplier    = target x counted trucks / base (openMap.ts countedTrucks).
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
 *
 * State: World.freightFollow, made on the first daily step with the switch on. Nothing is drawn from any world stream.
 * With the switch off the factor is 1 at every open hub and nothing is written.
 */
import { dsin } from "@lanes/data";
import { countedTrucks, hubOpen } from "./openMap.js";
import type { World } from "./world.js";

/** The world's state for the rule (World.freightFollow): the multiplier for the day to come and the figures it was set from. */
export interface FreightFollowState {
  mult: number;
  /** The game day it was last set. */
  day: number;
  counted: number;
  base: number;
  target: number;
}

export const followTrucksOn = (w: World): boolean => w.cfg.freight.followTrucks?.enabled === true;

/** NPC shippers' factor at a hub (demand.ts planFreight): 0 at a closed hub, else the multiplier (1 with the switch off or before it is first set). */
export function followFactor(w: World, hubIdx: number): number {
  if (!hubOpen(w, hubIdx)) return 0;
  return followTrucksOn(w) && w.freightFollow ? w.freightFollow.mult : 1;
}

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

/**
 * The trucks the multiplier for the day after `day` counts: during the opening every company truck in service, each 1
 * (none retired, parked, listed or of no company); otherwise countedTrucks, by the working weights.
 */
export function followCounted(w: World, day: number): number {
  if (!followOpening(w, day)) return countedTrucks(w);
  let n = 0;
  for (const t of w.trucks) if (t.companyId !== 0 && t.status !== "retired" && t.status !== "parked" && t.status !== "listed") n++;
  return n;
}

/** Daily (step.ts): the multiplier for the day to come. */
export function dailyFollowTrucks(w: World, day: number): void {
  if (!followTrucksOn(w)) return;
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
  w.freightFollow = { mult: Math.max(floor, m), day, counted, base, target };
}

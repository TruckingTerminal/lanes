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

/** Daily (step.ts): the multiplier for the day to come. */
export function dailyFollowTrucks(w: World, day: number): void {
  if (!followTrucksOn(w)) return;
  const k = w.cfg.freight.followTrucks;
  const counted = countedTrucks(w);
  const base = loadsAtOne(w);
  const target = followTarget(w, day);
  const floor = base > 0 ? k.minLoadsDay / base : 0;
  const wanted = base > 0 ? (target * counted) / base : 0;
  const dpm = w.cfg.time.daysPerMonth;
  const s = w.freightFollow;
  const m = s ? Math.max(s.mult * (1 - k.fallCapPerMonth / dpm), Math.min(s.mult * (1 + k.growthCapPerMonth / dpm), wanted)) : wanted;
  w.freightFollow = { mult: Math.max(floor, m), day, counted, base, target };
}

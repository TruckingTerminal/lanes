import type { World } from "./world.js";

/**
 * What one of these rules did, as the world's tap is told it (setRuleTap; measurement, nothing reads it):
 * - "laneFloorBid" (brokerage.bidAtLaneFloor): a bid placed at the lane's floor, its ask raised to it (standingOrders.ts).
 * - "restartDeposit" (population.humansOnly.standInRestartDeposit): a stand-in's restart lease holding its deposit (`n`, FD).
 * - "runLastHub" (dispatcher.backhaulRunLastHub): a pickup in a market of the run refused that the guard took before.
 * - "standInClock" (population.humansOnly.standInNoLoadClock): a stand-in's idle clock kept over an empty move.
 * - "standInsCap" (population.humansOnly.standInsCapStrict): stand-ins not admitted this month (`n`) that the count of
 *   companies with a truck today alone would have admitted.
 */
export type RuleTouch = {
  rule: "laneFloorBid" | "restartDeposit" | "runLastHub" | "standInClock" | "standInsCap";
  t: number;
  companyId: number;
  truckId?: number;
  loadId?: number;
  n?: number;
};

/** Kept beside the world, not in it. */
const ruleTaps = new WeakMap<World, (row: RuleTouch) => void>();

/** Sets (or with null, clears) the world's listener for what these rules did. */
export function setRuleTap(w: World, fn: ((row: RuleTouch) => void) | null): void {
  if (fn) ruleTaps.set(w, fn);
  else ruleTaps.delete(w);
}

/** Tells the world's listener, if it has one. */
export function tapRule(w: World, row: RuleTouch): void {
  ruleTaps.get(w)?.(row);
}

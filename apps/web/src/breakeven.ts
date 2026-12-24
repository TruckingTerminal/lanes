import type { Equipment } from "@lanes/config";
import { PLACE_OF_HUB } from "@lanes/data";
import { placeMiles, placeToll, trueBreakEven as engineTrueBreakEven, type Load, type TruckSpec, type World } from "@lanes/engine";

/**
 * The one break-even every screen shows (the director's ruling 5, 2026-11-02): the profit chip on a load card, S3's
 * "Your break-even" row, S7's pay line and the hub card's season line all call this, so no two of them disagree.
 * It is the dispatcher's arithmetic without its noise, the engine's own figure (standingOrders.ts trueBreakEven), which
 * a human company's dispatcher prices on with dispatcher.limits on: the lessor's share, fuel, tolls and the climb, and
 * the expected empty run out of the destination, at the dispatcher's foresight and reload weight. `dhMi` is the empty
 * run to the pickup.
 */
export function trueBreakEven(w: World, truck: TruckSpec, load: Load, dhMi: number, tollsToPickupFd: number, foresightDays: number, reloadWeight: number): number {
  return engineTrueBreakEven(w, truck, load, dhMi, tollsToPickupFd, foresightDays, reloadWeight);
}

/** A new owner's dispatch: the human owner's skill on the dispatcher's ranges (labor.ts dispatchProfile, alone). */
export function newOwnerDispatch(w: World): { foresightDays: number; reloadWeight: number } {
  const { labor, board } = w.cfg;
  const skill = labor.owner.humanSkill;
  const lerp = (r: readonly [number, number]) => r[0] + (r[1] - r[0]) * skill;
  return { foresightDays: Math.round(lerp(labor.dispatcher.foresightDays)), reloadWeight: board.reloadWeight * lerp(labor.dispatcher.reloadAware) };
}

/**
 * The starter: the free path's leased Workhorse with a dry van, new to the road. The lessor's policy covers it, so, like
 * every company's lessor's truck (world.ts syncTruck), it counts no insurance.
 */
export const STARTER_TRUCK: TruckSpec = { tier: "workhorse", trailer: "van", lease: "npc", odometer: 0, milesSinceRebuild: 0, insuranceMult: 0 };

/**
 * A starter's break-even on a load, the truck standing at the hub. Page batch P92, item 3: `trailer`, the starter's trailer
 * (STARTER_TRUCK with that trailer; the dry van by default).
 */
export function starterBreakEven(w: World, hub: number, load: Load, trailer: Equipment = "van"): number {
  const at = PLACE_OF_HUB[hub]!;
  const d = newOwnerDispatch(w);
  const truck = trailer === STARTER_TRUCK.trailer ? STARTER_TRUCK : { ...STARTER_TRUCK, trailer };
  return trueBreakEven(w, truck, load, placeMiles(w, at, load.originPlace), placeToll(w, at, load.originPlace), d.foresightDays, d.reloadWeight);
}

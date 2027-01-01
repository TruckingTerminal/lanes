import { applyLevers, LEVERS_BEFORE_2026_12_25, LEVERS_BEFORE_2026_12_30, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { MAP_OPENS } from "./freight-ways.js";

/**
 * The live set as it ran before 2026-12-25: the 20 levers of @lanes/config LEVERS_BEFORE_2026_12_25 at their values
 * before that day (the balance dial's one way under the emission cap among them), and the two sizes of freight.followTrucks it changed that day at theirs. For
 * the tests of other rules whose numbers were read at that price level and those loads; the tests of a world as a player
 * meets it read withLiveLevers. Every other live lever stays live. The network carries the lanes' base rates and the
 * places (@lanes/data buildNetwork), so a world on this set takes a network built from it. The map opened one city at a time
 * then (freight-ways.ts MAP_OPENS), whichever way the live levers place the freight now, and the 3 brokerage levers of
 * LEVERS_BEFORE_2026_12_30 were off.
 */
export const BEFORE_2026_12_25: Record<string, unknown> = {
  ...LEVERS_BEFORE_2026_12_25,
  "freight.followTrucks.perTruckDay": 0.9,
  "freight.followTrucks.band": [0.4125, 0.9375],
  ...MAP_OPENS,
  ...LEVERS_BEFORE_2026_12_30,
};
for (const p of Object.keys(BEFORE_2026_12_25)) if (!(p in LIVE_LEVERS || p in MAP_OPENS)) throw new Error(`live-before-2026-12-25: ${p} is not a live lever`);

export const liveBefore20261225 = (): EconomyConfig => applyLevers(withLiveLevers(), BEFORE_2026_12_25);

import { applyLevers, LEVERS_BEFORE_2026_12_26, LEVERS_BEFORE_2026_12_30, LIVE_LEVERS, type EconomyConfig } from "@lanes/config";
import { liveWith, MAP_OPENS } from "./freight-ways.js";

/**
 * The live set as it ran before 2026-12-26: the 3 levers of @lanes/config LEVERS_BEFORE_2026_12_26 at their values before
 * that day (the company fees, the allowance on FD sold and the team's share held by the Reserve, all off). For the tests
 * of a world that ran before the fees were switched on; the tests of a world as a player meets it read withLiveLevers.
 * The map opened one city at a time then (freight-ways.ts MAP_OPENS), and
 * the 6 brokerage levers of LEVERS_BEFORE_2026_12_30 were off. Every other live lever stays live.
 */
for (const p of Object.keys(LEVERS_BEFORE_2026_12_26)) if (!(p in LIVE_LEVERS)) throw new Error(`live-before-2026-12-26: ${p} is not a live lever`);

export const liveBefore20261226 = (): EconomyConfig => applyLevers(liveWith(MAP_OPENS), { ...LEVERS_BEFORE_2026_12_30, ...LEVERS_BEFORE_2026_12_26 });

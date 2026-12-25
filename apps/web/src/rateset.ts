import type { EconomyConfig } from "@lanes/config";

/**
 * How the game sets a market's rate, as the page's words read it: which terms the load-to-truck ratio holds under this
 * config (engine freight.ts generateRoundFreight and loadTruckRatios), so a sentence about one is said only where it is so.
 */

/**
 * Whether freight lost at its pickup's close lifts the loads posted there next: it does while delivery windows are on and
 * each lost load is counted for more than nothing (windows.lostMemoryWeight). At 0 a lost load stops counting once it has
 * left the board, and the ratio reads the loads waiting against the trucks.
 */
export const lostFreightLifts = (cfg: EconomyConfig): boolean => cfg.windows?.enabled === true && cfg.windows.lostMemoryWeight > 0;

/**
 * Whether the baseline of trucks at each market moves with the freight posted for the trucks at work (engine followTrucks.ts
 * npcCapacityScale: freight.followTrucks.capacityFollows, with followTrucks on); else it is sized to the market and fixed.
 */
export const baselineFollows = (cfg: EconomyConfig): boolean => cfg.freight.followTrucks?.enabled === true && cfg.freight.followTrucks.capacityFollows === true;

/** An end of the ratio's reading (its clamp) as the page prints it: to one decimal, a whole number without its ".0", as Rates' "6+". */
export const ratioEnd = (x: number): string => x.toFixed(1).replace(/\.0$/, "");

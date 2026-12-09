import { applyLevers, economyConfig, LIVE_LEVERS, type EconomyConfig } from "@lanes/config";
import { GAME_CONFIG } from "../src/game.js";

/**
 * The fifteen live levers of ruleset 0.27.0 (the dispatcher's ruleset, live.ts), for the page's tests of the page as it
 * was before them: a test of the old page switches them back to the base config's values in its own config, the way
 * the engine's tests start their cfgWith from the base. Every other live lever stays live.
 */
export const LEVERS_027 = [
  "board.scanFromTruck",
  "dispatcher.limits.enabled",
  "dispatcher.limits.rentCredit.enabled",
  "dispatcher.limits.reach.enabled",
  "dispatcher.limits.reach.capMult",
  "dispatcher.limits.reach.capMi",
  "dispatcher.limits.repositionPays",
  "dispatcher.limits.bestWin",
  "dispatcher.limits.repositionNoticeRounds",
  "dispatcher.limits.emptyRun.paysShare",
  "dispatcher.limits.emptyRun.cashShare",
  "dispatcher.limits.emptyRun.maxMi",
  "board.roadMilesHuman",
  "dispatcher.limits.defaultEmptyMi",
  "dispatcher.limits.defaultRegionMi",
] as const;

for (const p of LEVERS_027) if (!(p in LIVE_LEVERS)) throw new Error(`off027: ${p} is not a live lever`);

const at = (cfg: EconomyConfig, path: string): unknown =>
  path.split(".").reduce<unknown>((n, k) => (n as Record<string, unknown>)[k], cfg);

/** The base config's values of the 0.27.0 levers. */
export const BASE_027: Record<string, unknown> = Object.fromEntries(LEVERS_027.map((p) => [p, at(economyConfig, p)]));

/** A config (the page's own by default) with the 0.27.0 levers at the base config's values. */
export const off027 = (cfg: EconomyConfig = GAME_CONFIG): EconomyConfig => applyLevers(cfg, BASE_027);

/** Switches a game's world back to the page as it was before 0.27.0. */
export const setOff027 = (g: { w: { cfg: EconomyConfig } }): void => {
  g.w.cfg = off027(g.w.cfg);
};

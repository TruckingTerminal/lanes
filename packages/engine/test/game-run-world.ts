import { GAME_RUN_LEVERS, gameRunConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";

/**
 * A world of the game's companies, as the live levers ran before the world of people's companies (2026-12-23): every hub
 * open, NPC shippers' loads not following the trucks, every truck counting 1, the population dial on, and the
 * dispatcher's cash floor, leg cash and backhaul rule off (@lanes/config GAME_RUN_LEVERS). For the tests of other rules
 * that read a world of rule bots spread over every hub; the world of people's companies has its own tests. Every other
 * live lever stays live.
 */
for (const p of Object.keys(GAME_RUN_LEVERS)) if (!(p in LIVE_LEVERS)) throw new Error(`game-run-world: ${p} is not a live lever`);

/** A config (the live set by default) with a world of the game's companies. */
export const gameRunWorld = (cfg: EconomyConfig = withLiveLevers()): EconomyConfig => gameRunConfig(cfg);

import { applyLevers, GAME_RUN_LEVERS, gameRunConfig, LIVE_LEVERS, type EconomyConfig } from "@lanes/config";
import { EVERY_CITY_OPEN, MAP_OPENS, NEITHER_WAY } from "../../../packages/engine/test/freight-ways.js";
import { BEFORE_2026_12_25 } from "../../../packages/engine/test/live-before-2026-12-25.js";
import { GAME_CONFIG } from "../src/game.js";

/**
 * A world of the game's companies, as the page ran before the world of people's companies (2026-12-23): a test world opens
 * with the rule bots' population over every hub, every hub open, NPC shippers' loads not following the trucks, every truck
 * counting 1, the population dial on, and the dispatcher's cash floor, leg cash and backhaul rule off (@lanes/config
 * GAME_RUN_LEVERS). For the page's tests of other screens that read such a world; the world of people's companies has its
 * own tests. Every other live lever stays live.
 */
for (const p of Object.keys(GAME_RUN_LEVERS)) if (!(p in LIVE_LEVERS)) throw new Error(`gamerun: ${p} is not a live lever`);

/** A config (the page's own by default) with a world of the game's companies, its freight placed neither way (freight-ways.ts). */
export const gameRun = (cfg: EconomyConfig = GAME_CONFIG): EconomyConfig => applyLevers(gameRunConfig(cfg), NEITHER_WAY);

/** The page's config with a world of the game's companies. */
export const GAME_RUN: EconomyConfig = gameRun();

/** The page's config with its freight placed each way (freight-ways.ts), whichever way the live levers stand. */
export const MAP_CONFIG: EconomyConfig = applyLevers(GAME_CONFIG, MAP_OPENS);
export const OPEN_CONFIG: EconomyConfig = applyLevers(GAME_CONFIG, EVERY_CITY_OPEN);

/**
 * The page's config with the live set as it ran before 2026-12-25 (packages/engine/test/live-before-2026-12-25.ts): the
 * price level, the loads and the rules of the levers that changed that day at their values before, every other lever live.
 * For the page's tests of other things that read a world at that price level and those loads.
 */
export const LIVE_BEFORE: EconomyConfig = applyLevers(GAME_CONFIG, BEFORE_2026_12_25);

/** Sets these levers in the page's own config (GAME_CONFIG) in place, and returns what puts back the values it had. */
export function setPageLevers(levers: Record<string, unknown>): () => void {
  const node = (path: string): { n: Record<string, unknown>; k: string } => {
    const keys = path.split(".");
    let n = GAME_CONFIG as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) n = n[k] as Record<string, unknown>;
    return { n, k: keys[keys.length - 1]! };
  };
  const was = Object.keys(levers).map((p) => ({ ...node(p), v: node(p).n[node(p).k] }));
  for (const [p, v] of Object.entries(levers)) {
    const { n, k } = node(p);
    n[k] = v;
  }
  return () => {
    for (const { n, k, v } of was) n[k] = v;
  };
}

/** Sets the page's own config to the live set as it ran before 2026-12-25 (LIVE_BEFORE), and returns what puts it back. */
export const setPageLiveBefore = (): (() => void) => setPageLevers(BEFORE_2026_12_25);

/**
 * Runs `fn` with the page's own config (GAME_CONFIG, which a shared world and the page's readers read) in a world of the
 * game's companies, and puts it back after, as the page's tests may vary that config. For a test of a screen or a world
 * that reads GAME_CONFIG itself, as it ran before the world of people's companies.
 */
export async function withGameRun<T>(fn: () => Promise<T> | T): Promise<T> {
  const back = setPageLevers({ ...GAME_RUN_LEVERS, ...NEITHER_WAY });
  try {
    return await fn();
  } finally {
    back();
  }
}

/**
 * `brokerage.enabled` in the page's own config (companies.ts and tabs.ts read it) and in GAME_RUN (a test world's) as one
 * switch, for a test that flips it as it flipped the page's config before.
 */
export const BROKERAGE_BOTH: { enabled: boolean } = {
  get enabled(): boolean {
    return GAME_RUN.brokerage.enabled;
  },
  set enabled(on: boolean) {
    (GAME_CONFIG.brokerage as { enabled: boolean }).enabled = on;
    (GAME_RUN.brokerage as { enabled: boolean }).enabled = on;
  },
};

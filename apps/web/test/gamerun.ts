import { GAME_RUN_LEVERS, gameRunConfig, LIVE_LEVERS, type EconomyConfig } from "@lanes/config";
import { GAME_CONFIG } from "../src/game.js";

/**
 * A world of the game's companies, as the page ran before the world of people's companies (2026-12-23): a test world opens
 * with the rule bots' population over every hub, every hub open, NPC shippers' loads not following the trucks, every truck
 * counting 1, the population dial on, and the dispatcher's cash floor, leg cash and backhaul rule off (@lanes/config
 * GAME_RUN_LEVERS). For the page's tests of other screens that read such a world; the world of people's companies has its
 * own tests. Every other live lever stays live.
 */
for (const p of Object.keys(GAME_RUN_LEVERS)) if (!(p in LIVE_LEVERS)) throw new Error(`gamerun: ${p} is not a live lever`);

/** A config (the page's own by default) with a world of the game's companies. */
export const gameRun = (cfg: EconomyConfig = GAME_CONFIG): EconomyConfig => gameRunConfig(cfg);

/** The page's config with a world of the game's companies. */
export const GAME_RUN: EconomyConfig = gameRun();

/**
 * Runs `fn` with the page's own config (GAME_CONFIG, which a shared world and the page's readers read) in a world of the
 * game's companies, and puts it back after, as the page's tests may vary that config. For a test of a screen or a world
 * that reads GAME_CONFIG itself, as it ran before the world of people's companies.
 */
export async function withGameRun<T>(fn: () => Promise<T> | T): Promise<T> {
  const node = (path: string): { n: Record<string, unknown>; k: string } => {
    const keys = path.split(".");
    let n = GAME_CONFIG as unknown as Record<string, unknown>;
    for (const k of keys.slice(0, -1)) n = n[k] as Record<string, unknown>;
    return { n, k: keys[keys.length - 1]! };
  };
  const was = Object.keys(GAME_RUN_LEVERS).map((p) => ({ ...node(p), v: node(p).n[node(p).k] }));
  for (const [p, v] of Object.entries(GAME_RUN_LEVERS)) {
    const { n, k } = node(p);
    n[k] = v;
  }
  try {
    return await fn();
  } finally {
    for (const { n, k, v } of was) n[k] = v;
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

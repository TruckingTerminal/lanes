import type { EconomyConfig } from "@lanes/config";
import type { Company, World } from "@lanes/engine";
import { newWorld, RULESET, TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * A test world for the fee screens (fees-a.test.ts, help-lines-fees-a.test.ts): the base rules with the fees, the allowance
 * and the team's share to the reserve switched on or off, one company at LAX, and its fee account opened (a day's end has
 * passed). No warm start: the screens read the fee account, not the market. `at` puts the account in a state by hand, so a
 * test needn't run weeks of game time to reach one.
 */
export function feesConfig(on: boolean, prepay: Partial<{ discountFromWeeks: number }> = {}, payIn: "fd" | "usd" | "either" = "fd"): EconomyConfig {
  const b = GAME_RUN;
  const t = b.token;
  return {
    ...b,
    token: {
      ...t,
      fees: { ...t.fees, enabled: on, payIn, prepay: { ...t.fees.prepay, ...prepay } },
      exchange: { ...t.exchange, allowance: { ...t.exchange.allowance, enabled: on } },
      circular: { ...t.circular, teamToReserve: on },
    },
  } as EconomyConfig;
}

export interface FeesWorld {
  g: TestGame;
  c: Company;
  w: World;
}

/** A world and its company, the game in S (`hours`: game hours run after the join, so the fees open the account; `start`: how it begins). */
export function feesWorld(cfg: EconomyConfig, seed = 5_353, hours = 24, start: "oo" | "fleet" = "oo"): FeesWorld {
  const w = newWorld(seed, cfg, "test");
  const make = TestGame as unknown as new (log: unknown, w: World) => TestGame;
  const g = Reflect.construct(make, [{ v: 1, ruleset: RULESET, seed, name: "", start, hub: "", t: w.t, acts: [] }, w]) as TestGame;
  for (let h = 0; h < 6; h++) g.stepHour();
  const c = g.join("Mesa Lantern Freight", start, "LAX")!;
  for (let h = 0; h < hours; h++) g.stepHour();
  storage();
  S.game = g as never;
  return { g, c, w };
}

/** The page keeps a test world in localStorage: a map stands in for it. */
export function storage(): void {
  const gl = globalThis as { localStorage?: unknown };
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
}

export type HandState = "calm" | "coming" | "dueSoon" | "stopped" | "winding" | "closed";

/**
 * Puts the company's fee account in a state by hand (and its authority back, for every state but the two closed ones):
 * "winding" is closed for fees with its liquidation still running, "closed" with it over and the way back open.
 */
export function at({ w, c }: FeesWorld, s: HandState, o: { credit?: number } = {}): void {
  const r = w.fees!.co[c.id]!;
  const day = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const week = w.cfg.token.fees.weekUsd;
  Object.assign(r, { dueUsd: 0, dueExtraUsd: 0, unpaid: 0, closed: false, shut: false, liq: false, owed: [], bills: [], bar: null, credit: o.credit ?? 0 });
  c.authority.status = "active";
  c.liquidatingSince = null;
  if (s === "calm") r.next = day + 20;
  if (s === "coming") r.next = day + 6;
  if (s === "dueSoon") r.next = day + 2;
  if (s === "stopped") Object.assign(r, { next: day + 20, dueUsd: week, unpaid: 1, bills: [[week, day]] });
  if (s === "winding" || s === "closed") {
    Object.assign(r, { next: day + 20, closed: true, liq: true, shut: s === "closed", owed: [[week, 0], [week, day]] });
    c.authority.status = "revoked";
    if (s === "winding") c.liquidatingSince = day;
  }
}

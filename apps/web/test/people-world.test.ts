import "./seed.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GAME_RUN_LEVERS, LIVE_LEVERS } from "@lanes/config";
import { companyAccount, encodeWorld, hubOpen } from "@lanes/engine";
import { GAME_CONFIG, LEVERS, PLAYER_DISPATCHER_ORDERS, RULESET, TestGame, type TestLog } from "../src/game.js";
import { rankStarters } from "../src/hubcard.js";
import { readTest } from "../src/state.js";
import { GAME_RUN, LIVE_BEFORE } from "./gamerun.js";

/**
 * The live config since 2026-12-23 is a world of people's companies (config/live.ts): a test world opens with the
 * stand-ins over the open starter hubs, every city is open, each city's NPC freight follows the trucks there, and a person's
 * dispatcher reads its cash, a leg's cash and the backhaul rule. The page's own game object makes that world, runs it a
 * month and replays it from its log; a world saved under the earlier levers reads as from older rules.
 */
const DAY = 24;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a test world of people's companies, on the live config", () => {
  it("the page's config carries the switch", () => {
    const k = GAME_CONFIG.population.humansOnly;
    expect([k.enabled, k.standIns, k.standInsPerMonth, k.standInsCap, k.testTrucksPerHub, k.firstBidEases]).toEqual([true, 60, 10, 400, 15, true]);
    expect([k.standInTrailers, k.standInCashFloor, k.standInLeasesAgain]).toEqual(["mix", true, true]);
    expect(GAME_CONFIG.population.dial.enabled).toBe(false);
    expect([GAME_CONFIG.freight.workingTrucks.enabled, GAME_CONFIG.freight.followTrucks.enabled, GAME_CONFIG.freight.localFreight!.enabled, GAME_CONFIG.freight.openMap!.enabled]).toEqual([true, true, true, false]);
    expect(GAME_CONFIG.freight.followTrucks.opening).toMatchObject({ enabled: true });
    expect([GAME_CONFIG.freight.followTrucks.perTruckDay, GAME_CONFIG.freight.followTrucks.band]).toEqual([0.8, [0.36667, 0.83333]]);
    expect([GAME_CONFIG.freight.followTrucks.minLoadsDay, GAME_CONFIG.freight.followTrucks.growthCapPerMonth]).toEqual([20, 1]);
    expect([GAME_CONFIG.freight.followTrucks.byTrailer?.enabled, GAME_CONFIG.freight.followTrucks.capacityFollows]).toEqual([true, true]);
    expect([k.standInRestartDeposit, k.standInsCapStrict, k.standInNoLoadClock]).toEqual([true, true, true]);
    expect([GAME_CONFIG.dispatcher.limits.cashFloor?.enabled, GAME_CONFIG.dispatcher.limits.legCash?.enabled]).toEqual([true, true]);
    expect(GAME_CONFIG.dispatcher.backhaul).toMatchObject({ enabled: true, waitWeight: 2 });
    expect(GAME_CONFIG.labor.owner.drawOwnShare?.enabled).toBe(true);
    // Freight districts, off in the page's tests of a world of the game's companies and of the live set before 2026-12-25.
    expect([GAME_CONFIG, GAME_RUN, LIVE_BEFORE].map((c) => c.freight.districts?.enabled)).toEqual([true, false, false]);
    // Every one of these paths is a live lever, and the earlier world's values are kept for the tests (GAME_RUN_LEVERS).
    for (const p of Object.keys(GAME_RUN_LEVERS)) expect(p in LIVE_LEVERS, p).toBe(true);
  });

  it("is made, runs thirty game days with a company of the player's and its dispatcher, and replays from its log the same", async () => {
    const g = await TestGame.create(undefined, undefined, 2_312);
    expect(g.log.levers).toBe(LEVERS);
    expect(g.w.net.places.length).toBe(8_600);
    // The stand-ins only: no company the rule bots' population would bring.
    expect(g.w.companies.length).toBeGreaterThanOrEqual(GAME_CONFIG.population.humansOnly.standIns);
    expect(g.w.companies.every((c) => c.standIn === true)).toBe(true);
    // The rings offer open starter hubs only.
    const ring = rankStarters(g.w);
    expect(ring.length).toBeGreaterThan(0);
    for (const i of ring) expect(hubOpen(g.w, i)).toBe(true);
    const hub = g.w.net.hubs[ring[0]!]!.id;
    const c = g.join("Open Road Freight", "oo", hub)!;
    expect(c).not.toBeNull();
    expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    const t0 = g.w.t;
    for (let h = 0; h < 30 * DAY; h++) g.stepHour();
    expect(g.w.t - t0).toBe(30 * DAY * 60);
    expect(g.w.companies.some((x) => x.id === c.id)).toBe(true);
    expect(Number.isFinite(g.w.ledger.balance(companyAccount(c.id)))).toBe(true);
    // A month on, more stand-ins have come (population.humansOnly.standInsPerMonth).
    expect(g.w.companies.filter((x) => x.standIn === true).length).toBeGreaterThan(GAME_CONFIG.population.humansOnly.standIns);
    // The page's restore from the first day, as Continue does with no copy: the same world, and it steps on the same.
    const r = await TestGame.restore(JSON.parse(JSON.stringify(g.log)) as TestLog);
    expect(r.w.t).toBe(g.w.t);
    expect(r.player!.id).toBe(c.id);
    expect(encodeWorld(r.w)).toBe(encodeWorld(g.w));
    for (let h = 0; h < 2 * DAY; h++) {
      g.stepHour();
      r.stepHour();
    }
    expect(encodeWorld(r.w)).toBe(encodeWorld(g.w));
  }, 400_000);
});

describe("a test world saved under the earlier rules", () => {
  const stored = (log: unknown) => {
    const m = new Map<string, string>([["lanes.testworld.v1", JSON.stringify(log)]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
  };
  const base = { v: 1, seed: 7, name: "Old Freight", start: "oo", hub: "LAX", warm: 246, t: 300 * 60, acts: [] };

  it("reads as from older rules with the same ruleset and no stamp of the live levers, or another stamp: the title offers a new world", () => {
    stored({ ...base, ruleset: RULESET });
    expect(readTest()).toBe("stale");
    stored({ ...base, ruleset: RULESET, levers: "00000000" });
    expect(readTest()).toBe("stale");
  });

  it("reads as from older rules under another ruleset, with the stamp or without", () => {
    stored({ ...base, ruleset: `${RULESET}-older`, levers: LEVERS });
    expect(readTest()).toBe("stale");
    stored({ ...base, ruleset: `${RULESET}-older` });
    expect(readTest()).toBe("stale");
  });

  it("a log saved under this build's rules and levers reads as it was saved", () => {
    const log = { ...base, hub: "DAL", ruleset: RULESET, levers: LEVERS };
    stored(log);
    expect(readTest()).toEqual(log);
  });
});

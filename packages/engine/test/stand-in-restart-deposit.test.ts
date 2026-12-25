import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, economyConfig, type EconomyConfig, type Equipment } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  companyAccount,
  createWorld,
  detachTruck,
  formCompany,
  leaseAgain,
  leaseValueFd,
  processLiquidations,
  setRuleTap,
  startLiquidation,
  stepHour,
  type Company,
  type RuleTouch,
  type World,
} from "../src/index.js";

/**
 * population.humansOnly.standInRestartDeposit: a test world's stand-in that restarts after a wind-up on a new NPC lease has
 * the lease's deposit held back from pay, as a newcomer's lease (world.ts formCompany) and a lease taken again
 * (capacity.ts leaseAgain) have it; off, as before, only a company whose wind-up settles fully (a person's) has it.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const GAME: EconomyConfig = applyLevers({ ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false } }, { "freeEntry.leases.byValue.enabled": true });
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;

const fleetOf = (w: World, c: Company) => w.trucksByCompany.get(c.id)!;
const npcOf = (w: World, c: Company) => fleetOf(w, c).find((t) => t.lease === "npc");
const cfgWith = (on: boolean) => applyLevers(GAME, { "population.humansOnly.standInRestartDeposit": on });

function freePath(w: World, trailer: Equipment, standIn: boolean): Company {
  const c = formCompany(w, { name: "Co", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, ...(trailer !== "van" ? { trailer } : {}) });
  if (standIn) c.standIn = true;
  return c;
}

/** Its trucks taken, then wound up and restarted once the wait is over. */
function windUpAndRestart(w: World, c: Company): void {
  for (const t of [...fleetOf(w, c)]) {
    detachTruck(w, t);
    t.status = "retired";
  }
  startLiquidation(w, c);
  w.t += (w.cfg.insolvency.restartAfterDays + 1) * DAY;
  processLiquidations(w);
  expect(c.liquidatingSince).toBeNull();
}

describe("population.humansOnly.standInRestartDeposit: the setting", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.population.humansOnly.standInRestartDeposit ?? false).toBe(false);
    expect(withLiveLevers().population.humansOnly.standInRestartDeposit).toBe(true);
    expect(LIVE.population.humansOnly.standInRestartDeposit).toBe(false);
    expect(cfgWith(true).population.humansOnly.standInRestartDeposit).toBe(true);
  });
});

describe("population.humansOnly.standInRestartDeposit: a stand-in's restart", () => {
  for (const trailer of ["van", "reefer", "flatbed"] as const) {
    it(`${trailer}: on, the new lease's deposit is held back from pay as a newcomer's and leaseAgain's; off, none is`, () => {
      for (const on of [false, true]) {
        const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 3 });
        const c = freePath(w, trailer, true);
        const newcomer = npcOf(w, c)!.depositDueFd;
        expect(newcomer).toBeGreaterThan(0);
        const told: RuleTouch[] = [];
        setRuleTap(w, (r) => told.push(r));
        windUpAndRestart(w, c);
        const t = npcOf(w, c)!;
        // The world's tap (setRuleTap) is told the deposit held.
        expect(told.filter((r) => r.rule === "restartDeposit").map((r) => [r.truckId, r.n])).toEqual(on ? [[t.id, t.depositDueFd]] : []);
        expect(t.trailer).toBe(trailer);
        expect(t.depositFd).toBe(0);
        const share = w.cfg.freeEntry.leases.byValue.depositShare;
        expect(t.depositDueFd).toBeCloseTo(on ? share * leaseValueFd(w.cfg, t) : 0, 9);
        if (on) {
          expect(t.depositDueFd).toBeCloseTo(newcomer, 9);
          // The same as a stand-in taking the lease again.
          const d = freePath(w, trailer, true);
          for (const x of [...fleetOf(w, d)]) {
            detachTruck(w, x);
            x.status = "retired";
          }
          expect(leaseAgain(w, d)).toBeNull();
          expect(npcOf(w, d)!.depositDueFd).toBeCloseTo(t.depositDueFd, 9);
        }
      }
    });
  }

  it("with leases not priced by value, nothing is held, on or off", () => {
    for (const on of [false, true]) {
      const w = createWorld({ cfg: applyLevers(cfgWith(on), { "freeEntry.leases.byValue.enabled": false }), net, feeds: neutralFeeds, seed: 3 });
      const c = freePath(w, "van", true);
      windUpAndRestart(w, c);
      expect(npcOf(w, c)!.depositDueFd).toBe(0);
    }
  });

  it("a rule bot that is no stand-in restarts as before with it on: nothing held", () => {
    const w = createWorld({ cfg: cfgWith(true), net, feeds: neutralFeeds, seed: 3 });
    const c = freePath(w, "van", false);
    windUpAndRestart(w, c);
    expect(npcOf(w, c)!.depositDueFd).toBe(0);
  });
});

describe("population.humansOnly.standInRestartDeposit: a world of rule bots", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  /**
   * A world of rule bots, three of its free owner-operators wound up on its first hour (their trucks taken), stepped past
   * their restart on a new NPC lease: the hash of the whole world, and how many restarted.
   */
  function botsWorld(cfg: EconomyConfig): { hash: string; restarted: number } {
    const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 7 }) }, seed: 7 });
    populate(w, { freeOwnerOperators: 24, fleets: 3, brokers: 2 });
    const wound = w.companies.filter((c) => c.role === "carrier" && !c.human && c.standIn !== true && fleetOf(w, c).length === 1).slice(0, 3);
    expect(wound.length).toBe(3);
    for (const c of wound) {
      for (const t of [...fleetOf(w, c)]) {
        detachTruck(w, t);
        t.status = "retired";
      }
      startLiquidation(w, c);
    }
    const days = w.cfg.insolvency.restartAfterDays + 6;
    for (let h = 0; h < days * 24; h++) stepHour(w, ruleBotHook);
    const restarted = wound.filter((c) => c.liquidatingSince === null && npcOf(w, c) !== undefined).length;
    const ledger = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.bankruptcies]);
    return { hash: sha(JSON.stringify({ t: w.t, next: w.nextLoadId, ledger, loads: [...w.loads.values()], trucks: w.trucks, rng: w.rng })), restarted };
  }

  it("steps the same with the setting on as off, through the restarts of three bots that are no stand-ins", () => {
    const base = applyLevers({ ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false } }, { "freeEntry.leases.byValue.enabled": true });
    const off = botsWorld(base);
    const on = botsWorld(applyLevers(base, { "population.humansOnly.standInRestartDeposit": true }));
    expect(off.restarted).toBe(3);
    expect(on.restarted).toBe(3);
    expect(on.hash).toBe(off.hash);
  }, 180_000);
});

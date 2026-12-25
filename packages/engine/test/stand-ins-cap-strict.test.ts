import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import { createWorld, detachTruck, hubOpen, setRuleTap, startLiquidation, type Company, type RuleTouch, type World } from "../src/index.js";

/**
 * population.humansOnly.standInsCapStrict: the month's arrivals of stand-ins count toward standInsCap every company of the
 * game that may have a truck again (a stand-in that leases again, one in liquidation, one with a truck on order), so the
 * companies of the game with a truck never pass the cap; off, only those with a truck that day.
 */
const LIVE = gameRunWorld();
const GAME: EconomyConfig = { ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false } };
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;

const cfgWith = (on: boolean): EconomyConfig =>
  applyLevers(GAME, {
    "population.humansOnly.enabled": true,
    "population.humansOnly.standIns": 4,
    "population.humansOnly.standInsPerMonth": 3,
    "population.humansOnly.standInsCap": 4,
    "population.humansOnly.standInLeasesAgain": true,
    "population.humansOnly.standInsCapStrict": on,
    "population.dial.enabled": false,
  });

function world(on: boolean): World {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 9 }) }, seed: 9, test: true });
  const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
  populate(w, { freeOwnerOperators: 4, fleets: 0, brokers: 0, homes, standIns: true });
  return w;
}

function takeTrucks(w: World, c: Company): void {
  for (const t of [...w.trucksByCompany.get(c.id)!]) {
    detachTruck(w, t);
    t.status = "retired";
  }
}

const withTruck = (w: World) => w.companies.filter((c) => c.id !== 0 && !c.human && (w.trucksByCompany.get(c.id) ?? []).some((t) => t.status !== "retired")).length;

/** The bots' day at the start of the next game month. */
function monthStart(w: World): void {
  w.t = w.cfg.time.daysPerMonth * DAY;
  ruleBotHook(w, w.cfg.time.daysPerMonth);
}

describe("population.humansOnly.standInsCapStrict", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.population.humansOnly.standInsCapStrict ?? false).toBe(false);
    expect(withLiveLevers().population.humansOnly.standInsCapStrict).toBe(true);
    expect(LIVE.population.humansOnly.standInsCapStrict).toBe(false);
    expect(cfgWith(true).population.humansOnly.standInsCapStrict).toBe(true);
  });

  it("a stand-in left with no truck that leases again the same day: off, the month passes the cap by one; on, it stays at the cap", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const standIns = w.companies.filter((c) => c.standIn === true);
      expect(standIns).toHaveLength(4);
      expect(withTruck(w)).toBe(4);
      takeTrucks(w, standIns[0]!);
      expect(withTruck(w)).toBe(3);
      const told: RuleTouch[] = [];
      setRuleTap(w, (r) => told.push(r));
      monthStart(w);
      expect(w.standIns!.arrived).toBe(on ? 0 : 1);
      expect(withTruck(w)).toBe(on ? 4 : 5);
      // The world's tap (setRuleTap) is told the arrival the count held back.
      expect(told.filter((r) => r.rule === "standInsCap").map((r) => r.n)).toEqual(on ? [1] : []);
    }
  });

  it("a stand-in in liquidation counts toward the cap with it on", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const c = w.companies.find((x) => x.standIn === true)!;
      takeTrucks(w, c);
      startLiquidation(w, c);
      monthStart(w);
      expect(w.standIns!.arrived).toBe(on ? 0 : 1);
    }
  });

  it("under the cap, the month's arrivals are as before", () => {
    for (const on of [false, true]) {
      const w = world(on);
      w.cfg = applyLevers(w.cfg, { "population.humansOnly.standInsCap": 6 });
      monthStart(w);
      expect(w.standIns!.arrived).toBe(2);
      expect(withTruck(w)).toBe(6);
    }
  });
});

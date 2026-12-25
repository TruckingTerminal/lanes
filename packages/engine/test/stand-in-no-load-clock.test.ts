import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { applyAction, createWorld, desperationParts, dispatcherFloorBasis, formCompany, noLoadClockOn, setRuleTap, stepHour, type Company, type RuleTouch, type World } from "../src/index.js";

/**
 * population.humansOnly.standInNoLoadClock: a test world's stand-in's hours without a load are read on a person's no-load
 * clock (dispatcherLimits.ts noLoadClockOn), carried over an empty move; off, on its idle clock, which starts again as the
 * truck arrives from the move.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const HOUR = 60;

const cfgWith = (on: boolean): EconomyConfig =>
  applyLevers(LIVE, {
    "population.humansOnly.standInNoLoadClock": on,
    "dispatcher.limits.cashFloor.enabled": true,
    "population.humansOnly.standInCashFloor": true,
    "breakdowns.per1000MiNew": 0,
  });

/** A free-path carrier at Dallas with no orders, its truck idle since `sat` hours before. */
function scene(on: boolean, standIn: boolean, sat: number): { w: World; c: Company } {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 5 });
  w.loads.clear();
  const c = formCompany(w, { name: "Carrier", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true });
  if (standIn) c.standIn = true;
  c.orders = [];
  const truck = w.trucksByCompany.get(c.id)![0]!;
  truck.idleSinceT = w.t - sat * HOUR;
  return { w, c };
}

/** Runs the truck empty to Houston (an empty move, as the dispatcher's run and the owner's start it) and steps until it stands idle there. */
function runEmpty(w: World, c: Company): number {
  const truck = w.trucksByCompany.get(c.id)![0]!;
  const start = w.t;
  const hou = net.hubs.findIndex((h) => h.id === "HOU");
  expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "HOU" })).toMatchObject({ ok: true });
  const moved = truck.status === "repositioning";
  for (let h = 0; h < 96 && truck.status !== "idle"; h++) {
    stepHour(w);
    for (const l of [...w.loads.values()]) if (l.status === "open") w.loads.delete(l.id);
  }
  expect(moved).toBe(true);
  expect(truck.hub).toBe(hou);
  expect(truck.loadId).toBeNull();
  return (w.t - start) / HOUR;
}

describe("population.humansOnly.standInNoLoadClock", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.population.humansOnly.standInNoLoadClock ?? false).toBe(false);
    expect(withLiveLevers().population.humansOnly.standInNoLoadClock).toBe(true);
    expect(LIVE.population.humansOnly.standInNoLoadClock).toBe(false);
    expect(cfgWith(true).population.humansOnly.standInNoLoadClock).toBe(true);
  });

  it("on, the clock runs for a stand-in (with the dispatcher's limits on), never for another AI company; off, for neither", () => {
    expect(LIVE.dispatcher.limits.enabled).toBe(true);
    for (const on of [false, true]) {
      const s = scene(on, true, 0);
      expect(noLoadClockOn(s.w, s.c)).toBe(on);
      const b = scene(on, false, 0);
      expect(noLoadClockOn(b.w, b.c)).toBe(false);
    }
  });

  it("a stand-in that sat past a day and ran empty: on, its hours run on over the move and it stays on the cash basis; off, they start again on arrival", () => {
    const sat = LIVE.bookNow.desperation.idleHours + 6;
    for (const on of [false, true]) {
      const { w, c } = scene(on, true, sat);
      const truck = w.trucksByCompany.get(c.id)![0]!;
      expect(dispatcherFloorBasis(w, c, truck).basis).toBe("cash");
      const told: RuleTouch[] = [];
      setRuleTap(w, (r) => told.push(r));
      const took = runEmpty(w, c);
      // The world's tap (setRuleTap) is told the clock kept over the move.
      expect(told.filter((r) => r.rule === "standInClock").map((r) => r.truckId)).toEqual(on ? [truck.id] : []);
      const idle = desperationParts(w, c, truck).idle;
      if (on) {
        expect(idle.clock).toBe("noLoad");
        expect(idle.hours).toBeCloseTo(sat + took, 6);
        expect(dispatcherFloorBasis(w, c, truck).basis).toBe("cash");
      } else {
        expect(idle.clock).toBe("idle");
        expect(idle.hours).toBeLessThan(took);
        expect(dispatcherFloorBasis(w, c, truck).basis).toBe("breakEven");
      }
    }
  });

  it("another AI company's truck reads its idle clock with it on, as before", () => {
    const sat = LIVE.bookNow.desperation.idleHours + 6;
    const { w, c } = scene(true, false, sat);
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const took = runEmpty(w, c);
    const idle = desperationParts(w, c, truck).idle;
    expect(idle.clock).toBe("idle");
    expect(idle.hours).toBeLessThan(took);
  });
});

import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig, type Equipment } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  capacityFollowsOn,
  createTruck,
  createWorld,
  dailyFollowTrucks,
  dailyOpenMap,
  followCountedByTrailer,
  followFactor,
  followMult,
  followTrailers,
  formCompany,
  generateRoundFreight,
  hubOpen,
  loadsAtOneFor,
  planIndex,
  sweepWorkingTrucks,
  type World,
} from "@lanes/engine";

/**
 * freight.followTrucks.capacityFollows: each hub's NPC capacity in the load-to-truck ratio takes the multiplier the NPC
 * loads take (followMult), so the ratio reads the same at the same loads per truck whatever the size of the world. And
 * the readers: followMult (followFactor without the open map) and followTrailers (each trailer's share, multiplier, loads
 * at multiplier 1 and trucks counted).
 */
const LIVE = applyLevers(withLiveLevers(), {
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.openMap.enabled": false,
});
const net = buildNetwork(hubs, LIVE);
const ROOM = applyLevers(LIVE, { "token.staking.enabled": false, "token.catalogue.enabled": false, "company.maxTrucks": 10_000 });
const FOLLOW = applyLevers(ROOM, { "freight.followTrucks.enabled": true });
const BY = applyLevers(FOLLOW, { "freight.followTrucks.byTrailer.enabled": true });
const DAY = LIVE.time.gameMinutesPerDay;
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
/** A world whose follow multiplier was set at the end of day 0 for `trucks` vans and `reefers` reefers at Dallas. */
function followed(cfg: EconomyConfig, trucks: number, reefers = 0, seed = 7): World {
  const w = world(cfg, seed);
  const c = formCompany(w, { name: "Fleet", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  for (let i = 0; i < trucks; i++) createTruck(w, c, "owned", "workhorse", "van");
  for (let i = 0; i < reefers; i++) createTruck(w, c, "owned", "workhorse", "reefer");
  w.t = DAY - 1;
  sweepWorkingTrucks(w, 0);
  dailyOpenMap(w, 0);
  dailyFollowTrucks(w, 0);
  w.t = DAY;
  return w;
}
/** The load-to-truck ratio by hub and trailer after `rounds` rounds of freight, the loads left on the board, as
 * generateRoundFreight leaves it (w.lastRatioEq). */
const ratios = (w: World, rounds = 4): Float64Array => {
  for (let r = 0; r < rounds; r++) generateRoundFreight(w);
  return Float64Array.from(w.lastRatioEq);
};
const DAL = net.hubs.findIndex((h) => h.id === "DAL");
/** Hubs with no idle truck of the test's fleet near them (the fleet stands at Dallas). */
const awayFromFleet = [...net.hubs.keys()].filter((i) => !net.nearby[i]!.includes(DAL));
/** The same world's round with the switch off and on: the loads are drawn before the capacity, so they are the same. */
function pair(cfg: EconomyConfig, trucks: number, reefers = 0) {
  const on = applyLevers(cfg, { "freight.followTrucks.capacityFollows": true });
  const a = followed(cfg, trucks, reefers);
  const b = followed(on, trucks, reefers);
  expect(b.freightFollow).toEqual(a.freightFollow);
  return { off: ratios(a), on: ratios(b), w: b };
}
/** Hub-trailer cells where both ratios are inside the clamp: there, on = off / the trailer's multiplier. */
function inside(w: World, off: Float64Array, on: Float64Array, e: number): number[] {
  const [lo] = w.cfg.rates.ratioClamp;
  const hi = w.cfg.windows?.enabled ? (w.cfg.windows.ratioClampTop ?? w.cfg.rates.ratioClamp[1]) : w.cfg.rates.ratioClamp[1];
  const share = w.cfg.freight.equipmentShare[TRAILERS[e]!];
  // the capacity near the hub with the switch on, over the ratio's floor of one truck
  const capNear = (i: number) => net.nearby[i]!.reduce((a, j) => a + w.cfg.npc.trucksPerHubWeight * net.hubs[j]!.weight * share, 0) * followMult(w, TRAILERS[e]);
  return awayFromFleet.filter((i) => {
    const k = planIndex(i, e);
    return off[k]! > lo && off[k]! < hi && on[k]! > lo && on[k]! < hi && capNear(i) >= 1;
  });
}

describe("freight.followTrucks.capacityFollows: the config", () => {
  it("is off in the base config and in the live levers; it can be set by its config path; it needs followTrucks", () => {
    expect(economyConfig.freight.followTrucks.capacityFollows ?? false).toBe(false);
    expect(withLiveLevers().freight.followTrucks.capacityFollows ?? false).toBe(false);
    expect(applyLevers(FOLLOW, { "freight.followTrucks.capacityFollows": true }).freight.followTrucks.capacityFollows).toBe(true);
    expect(capacityFollowsOn(world(applyLevers(FOLLOW, { "freight.followTrucks.capacityFollows": true })))).toBe(true);
    expect(capacityFollowsOn(world(applyLevers(ROOM, { "freight.followTrucks.capacityFollows": true })))).toBe(false);
    expect(capacityFollowsOn(world(FOLLOW))).toBe(false);
  });
});

describe("followMult and followFactor", () => {
  it("followMult is 1 with followTrucks off or before the multiplier is set, and followFactor is followMult at an open hub, 0 at a closed one", () => {
    expect(followMult(world(ROOM))).toBe(1);
    expect(followMult(world(FOLLOW))).toBe(1);
    const w = followed(FOLLOW, 30);
    expect(w.freightFollow).toBeDefined();
    expect(followMult(w)).toBe(w.freightFollow!.mult);
    expect(followMult(w, "reefer")).toBe(w.freightFollow!.mult); // byTrailer off: one multiplier
    for (let i = 0; i < net.hubs.length; i++) expect(followFactor(w, i, "van")).toBe(hubOpen(w, i) ? followMult(w, "van") : 0);
    const b = followed(BY, 30, 5);
    for (const e of TRAILERS) expect(followMult(b, e)).toBe(b.freightFollow!.byTrailer![e]);
    expect(followMult(b)).toBe(b.freightFollow!.mult);
  });
});

describe("followTrailers", () => {
  it("null with byTrailer off or before the multiplier is set; else each trailer's share, multiplier, loads at multiplier 1 and trucks counted", () => {
    expect(followTrailers(followed(FOLLOW, 30))).toBeNull();
    expect(followTrailers(world(BY))).toBeNull();
    const w = followed(BY, 30, 5);
    const f = followTrailers(w)!;
    const counted = followCountedByTrailer(w, Math.floor(w.t / DAY));
    let share = 0;
    for (const e of TRAILERS) {
      expect(f[e].share).toBe(w.freightFollow!.trailerShare![e]);
      expect(f[e].mult).toBe(w.freightFollow!.byTrailer![e]);
      expect(f[e].atOne).toBe(loadsAtOneFor(w, e));
      expect(f[e].counted).toBe(counted[e]);
      share += f[e].share;
    }
    expect(share).toBeCloseTo(1, 12);
    expect(f.van.counted).toBeGreaterThan(f.reefer.counted);
    expect(f.flatbed.counted).toBe(0);
  });
});

describe("freight.followTrucks.capacityFollows: the ratio", () => {
  it("on, the hubs' capacity takes the multiplier: away from the fleet, each ratio inside the clamp is off's over the multiplier", () => {
    for (const trucks of [400, 2000]) {
      const { off, on, w } = pair(FOLLOW, trucks);
      const m = followMult(w, "van");
      expect(m).not.toBe(1);
      const cells = inside(w, off, on, 0);
      expect(cells.length).toBeGreaterThan(5);
      for (const i of cells) expect(on[planIndex(i, 0)]!).toBeCloseTo(off[planIndex(i, 0)]! / m, 9);
    }
  });

  it("so at the same loads per truck the ratio reads alike in a small world and a large one; off, the large world's reads higher", () => {
    const mean = (r: Float64Array) => awayFromFleet.reduce((a, i) => a + r[planIndex(i, 0)]!, 0) / awayFromFleet.length;
    const small = pair(FOLLOW, 400);
    const large = pair(FOLLOW, 2000);
    expect(large.w.freightFollow!.mult).toBeGreaterThan(3 * small.w.freightFollow!.mult);
    expect(mean(large.off) / mean(small.off)).toBeGreaterThan(2);
    expect(Math.abs(mean(large.on) / mean(small.on) - 1)).toBeLessThan(0.25);
  });

  it("at multiplier 1 the ratio is the same as off", () => {
    const on = applyLevers(FOLLOW, { "freight.followTrucks.capacityFollows": true });
    const b = world(on);
    expect(followMult(b)).toBe(1);
    expect([...ratios(b)]).toEqual([...ratios(world(FOLLOW))]);
  });

  it("with byTrailer, each trailer's capacity takes the trailer's own multiplier", () => {
    const { off, on, w } = pair(BY, 1500, 150);
    TRAILERS.forEach((eq, e) => {
      const m = followMult(w, eq);
      expect(m).toBe(w.freightFollow!.byTrailer![eq]);
      for (const i of inside(w, off, on, e)) expect(on[planIndex(i, e)]!).toBeCloseTo(off[planIndex(i, e)]! / m, 9);
    });
    expect(inside(w, off, on, 0).length).toBeGreaterThan(5);
  });
});

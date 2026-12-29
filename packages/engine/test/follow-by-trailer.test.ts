import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LEVERS_BEFORE_2026_12_26, withLiveLevers, type EconomyConfig, type Equipment } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck,
  createWorld,
  dailyFollowTrucks,
  dailyOpenMap,
  followCounted,
  followCountedByTrailer,
  followFactor,
  formCompany,
  hubOpen,
  loadsAtOne,
  loadsAtOneFor,
  planFreight,
  planIndex,
  sweepWorkingTrucks,
  trailerShares,
  type Company,
  type World,
} from "@lanes/engine";
import { liveWith, NEITHER_WAY } from "./freight-ways.js";

/**
 * freight.followTrucks.byTrailer: the day's NPC loads at the follow multiplier are split between the trailers by the
 * trucks each pulls, each trailer keeping at least standingShare; the day's total is as without it. Off: nothing written,
 * one multiplier for every trailer.
 */
/** The live set with the follow rules, each way of placing the freight (freight-ways.ts) and the people's companies off, so each test turns on the ones it reads; and the levers before 2026-12-26, since a company's fleet here is dozens of trucks and with the fees on one that hasn't filed runs three. */
const LIVE = applyLevers(liveWith(NEITHER_WAY), {
  ...LEVERS_BEFORE_2026_12_26,
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.followTrucks.byTrailer.enabled": false,
  "freight.followTrucks.capacityFollows": false,
});
const net = buildNetwork(hubs, LIVE);
const ROOM = applyLevers(LIVE, { "token.staking.enabled": false, "token.catalogue.enabled": false, "company.maxTrucks": 10_000 });
const FOLLOW = applyLevers(ROOM, { "freight.followTrucks.enabled": true });
const BY = applyLevers(FOLLOW, { "freight.followTrucks.byTrailer.enabled": true });
const DAY = LIVE.time.gameMinutesPerDay;
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
function company(w: World, name: string): Company {
  return formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
}
function fleet(w: World, c: Company, n: number, trailer: Equipment = "van"): void {
  for (let i = 0; i < n; i++) addTruck(w, c, "owned", "workhorse", trailer);
}
/** The rules' daily step on `day`, at the day's last minute, as step.ts runs them. */
function day(w: World, d: number): void {
  w.t = (d + 1) * DAY - 1;
  sweepWorkingTrucks(w, d);
  dailyOpenMap(w, d);
  dailyFollowTrucks(w, d);
}
const sum = (r: Record<Equipment, number>) => r.van + r.reefer + r.flatbed;

describe("the config", () => {
  it("is off in the base config and on in the live levers, with a standing share of 5%", () => {
    expect(economyConfig.freight.followTrucks.byTrailer).toEqual({ enabled: false, standingShare: 0.05 });
    expect(withLiveLevers().freight.followTrucks.byTrailer).toEqual({ enabled: true, standingShare: 0.05 });
    expect(FOLLOW.freight.followTrucks.byTrailer?.enabled).toBe(false);
  });
});

describe("each trailer's share of the day's loads", () => {
  it("follows the trucks each trailer pulls, each at least the standing share", () => {
    const w = world(BY);
    expect(trailerShares(w, { van: 100, reefer: 0, flatbed: 0 })).toEqual({ van: 0.9, reefer: 0.05, flatbed: 0.05 });
    const mixed = trailerShares(w, { van: 50, reefer: 30, flatbed: 20 });
    expect(mixed.van).toBeCloseTo(0.5, 12);
    expect(mixed.reefer).toBeCloseTo(0.3, 12);
    expect(mixed.flatbed).toBeCloseTo(0.2, 12);
    // A trailer under the least takes it; the others share the rest by their trucks.
    const few = trailerShares(w, { van: 90, reefer: 6, flatbed: 4 });
    expect(few.flatbed).toBe(0.05);
    expect(few.van).toBeCloseTo((0.95 * 90) / 96, 12);
    expect(few.reefer).toBeCloseTo((0.95 * 6) / 96, 12);
    for (const s of [mixed, few]) expect(sum(s)).toBeCloseTo(1, 12);
  });

  it("with no truck counted, each trailer's share of the loads at multiplier 1", () => {
    const w = world(BY);
    const s = trailerShares(w, { van: 0, reefer: 0, flatbed: 0 });
    for (const e of TRAILERS) expect(s[e]).toBeCloseTo(loadsAtOneFor(w, e) / loadsAtOne(w), 12);
  });

  it("the standing share is held to a third at most", () => {
    const w = world(applyLevers(BY, { "freight.followTrucks.byTrailer.standingShare": 0.5 }));
    const s = trailerShares(w, { van: 100, reefer: 0, flatbed: 0 });
    for (const e of TRAILERS) expect(s[e]).toBeCloseTo(1 / 3, 12);
  });
});

describe("the day's multipliers", () => {
  it("the trailers' loads at multiplier 1 add up to loadsAtOne", () => {
    const w = world(BY);
    expect(loadsAtOneFor(w, "van") + loadsAtOneFor(w, "reefer") + loadsAtOneFor(w, "flatbed")).toBeCloseTo(loadsAtOne(w), 9);
  });

  it("counts the multiplier's trucks by trailer: the same trucks, split", () => {
    const w = world(BY);
    const c = company(w, "Alder");
    fleet(w, c, 30, "van");
    fleet(w, c, 7, "reefer");
    fleet(w, c, 3, "flatbed");
    w.trucks[0]!.status = "retired";
    const n = followCountedByTrailer(w, 0);
    expect(n).toEqual({ van: 29, reefer: 7, flatbed: 3 });
    expect(sum(n)).toBe(followCounted(w, 0));
  });

  it("each trailer's loads are its share of the day's, and the day's total is the multiplier's, as without it", () => {
    const on = world(BY);
    const off = world(FOLLOW);
    for (const w of [on, off]) {
      const c = company(w, "Birch");
      fleet(w, c, 120, "van");
      fleet(w, c, 20, "reefer");
      day(w, 0);
    }
    const s = on.freightFollow!;
    expect(s.mult).toBe(off.freightFollow!.mult);
    expect(off.freightFollow!.byTrailer).toBeUndefined();
    const share = s.trailerShare!;
    expect(share.flatbed).toBe(0.05);
    expect(share.van).toBeCloseTo((0.95 * 120) / 140, 12);
    let total = 0;
    for (const e of TRAILERS) {
      const loads = loadsAtOneFor(on, e) * s.byTrailer![e];
      expect(loads).toBeCloseTo(share[e] * s.mult * s.base, 9);
      total += loads;
    }
    expect(total).toBeCloseTo(s.mult * s.base, 9);
  });

  it("NPC shippers' expected loads at each hub are the plain ones times the trailer's multiplier; off, times the one multiplier", () => {
    const plain = world(ROOM);
    const on = world(BY);
    const off = world(FOLLOW);
    for (const w of [on, off]) {
      fleet(w, company(w, "Cedar"), 150, "van");
      day(w, 0);
    }
    const a = planFreight(plain, 1).npcExpected;
    const b = planFreight(on, 1).npcExpected;
    const c = planFreight(off, 1).npcExpected;
    for (let i = 0; i < net.hubs.length; i++) {
      TRAILERS.forEach((e, k) => {
        expect(followFactor(on, i, e)).toBe(hubOpen(on, i) ? on.freightFollow!.byTrailer![e] : 0);
        expect(followFactor(off, i, e)).toBe(followFactor(off, i));
        expect(b[planIndex(i, k)]).toBeCloseTo(a[planIndex(i, k)]! * on.freightFollow!.byTrailer![e], 9);
        expect(c[planIndex(i, k)]).toBeCloseTo(a[planIndex(i, k)]! * off.freightFollow!.mult, 9);
      });
    }
    // All vans: the reefer and flatbed freight is the standing share of the day's each, the van freight the rest.
    expect(on.freightFollow!.trailerShare).toEqual({ van: 0.9, reefer: 0.05, flatbed: 0.05 });
  });

  it("needs followTrucks: with it off the factor is 1 and nothing is written", () => {
    const w = world(applyLevers(ROOM, { "freight.followTrucks.byTrailer.enabled": true }));
    fleet(w, company(w, "Dogwood"), 50);
    day(w, 0);
    expect(w.freightFollow).toBeUndefined();
    for (let i = 0; i < net.hubs.length; i++) for (const e of TRAILERS) expect(followFactor(w, i, e)).toBe(1);
  });
});

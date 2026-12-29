import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig, type Equipment } from "@lanes/config";
import { buildNetwork, dpow, hubs, neutralFeeds } from "@lanes/data";
import {
  capacityFollowsOn,
  createTruck,
  createWorld,
  dailyFollowTrucks,
  dailyOpenMap,
  followCountedByTrailer,
  followFactor,
  followMult,
  followTarget,
  followTrailers,
  formCompany,
  generateRoundFreight,
  hubOpen,
  loadsAtOneFor,
  loadTruckRatios,
  npcCapacityScale,
  planFreight,
  planIndex,
  stepHour,
  sweepWorkingTrucks,
  type World,
} from "@lanes/engine";
import { liveWith, NEITHER_WAY } from "./freight-ways.js";

/**
 * freight.followTrucks.capacityFollows: each hub's NPC capacity in the load-to-truck ratio, and the ratio's floor in
 * place of one truck, take npcCapacityScale: the NPC loads' multiplier (followMult, the trailer's own with byTrailer) x
 * the stabilizer's volume dial x the player-base scale x perTruckDay / the target the round's loads follow. So a round's
 * NPC loads near a hub over the capacity read the loads the hubs near post at multiplier 1 with the dial and the scale at
 * 1, over the capacity near, times the target over perTruckDay (the designed level with the cycle's swing on it),
 * whatever the count of trucks, the caps on the multiplier, its floor, the opening, the open map, the dial, the scale or a
 * trailer's standing share. The ratios read here have ROUNDS rounds of those loads on the board and nothing else: the
 * board's stock from earlier rounds, the lost-load memory, a facility's loads and contract tenders are not scaled, and
 * where freight goes unhauled the stock and the memory hold a running world's ratio above that level. Where the scale is 0
 * (nothing to scale) the floor is one truck. And the readers: followMult (followFactor without the open map) and
 * followTrailers (each trailer's share, multiplier, loads at multiplier 1 and trucks counted).
 */
/** The live set with the follow rules, each way of placing the freight (freight-ways.ts) and the people's companies off, so each test turns on the ones it reads. */
const LIVE = applyLevers(liveWith(NEITHER_WAY), {
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.followTrucks.byTrailer.enabled": false,
  "freight.followTrucks.capacityFollows": false,
});
const net = buildNetwork(hubs, LIVE);
const ROOM = applyLevers(LIVE, { "token.staking.enabled": false, "token.catalogue.enabled": false, "company.maxTrucks": 10_000 });
/** followTrucks on with a test world's freight settings, the opening off unless a case turns it on. */
const FOLLOW = applyLevers(ROOM, {
  "freight.followTrucks.enabled": true,
  "freight.followTrucks.opening.enabled": false,
  "freight.followTrucks.perTruckDay": 0.8,
  "freight.followTrucks.band": [0.36667, 0.83333],
  "freight.followTrucks.growthCapPerMonth": 1.0,
  "freight.followTrucks.minLoadsDay": 20,
});
const BY = applyLevers(FOLLOW, { "freight.followTrucks.byTrailer.enabled": true });
const on = (cfg: EconomyConfig): EconomyConfig => applyLevers(cfg, { "freight.followTrucks.capacityFollows": true });
const DAY = LIVE.time.gameMinutesPerDay;
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

interface Fleet {
  vans: number;
  reefers?: number;
  seed?: number;
  /** The game day whose end sets the multiplier first (0 by default); the day after it is the day read. */
  day?: number;
}

/** A world whose follow multiplier was set at the end of `day` for `vans` vans and `reefers` reefers at Dallas. */
function followed(cfg: EconomyConfig, f: Fleet): World {
  const w = world(cfg, f.seed ?? 7);
  const c = formCompany(w, { name: "Fleet", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  for (let i = 0; i < f.vans; i++) createTruck(w, c, "owned", "workhorse", "van");
  for (let i = 0; i < (f.reefers ?? 0); i++) createTruck(w, c, "owned", "workhorse", "reefer");
  const day = f.day ?? 0;
  w.t = (day + 1) * DAY - 1;
  sweepWorkingTrucks(w, day);
  dailyOpenMap(w, day);
  dailyFollowTrucks(w, day);
  w.t = (day + 1) * DAY;
  return w;
}

/** Steps the multiplier `days` more days (each day's end sets the next day's), the clock at the day after. */
function stepDays(w: World, days: number): void {
  for (let k = 0; k < days; k++) {
    const day = Math.floor(w.t / DAY);
    w.t = (day + 1) * DAY - 1;
    dailyFollowTrucks(w, day);
    w.t = (day + 1) * DAY;
  }
}

/** Steps days until the multiplier is the wanted one (the caps not holding it): the dial and the scale worked back. */
function workBack(w: World, most = 200): boolean {
  for (let k = 0; k < most; k++) {
    stepDays(w, 1);
    const s = w.freightFollow!;
    if (k > 10 && Math.abs(s.mult / ((s.target * s.counted) / s.base) - 1) < 1e-12) return true;
  }
  return false;
}

const DAL = net.hubs.findIndex((h) => h.id === "DAL");
/** Hubs with no idle truck of the test's fleet near them (the fleet stands at Dallas). */
const awayFromFleet = [...net.hubs.keys()].filter((i) => !net.nearby[i]!.includes(DAL));
const dayOfW = (w: World): number => Math.floor(w.t / DAY);
const clampOf = (w: World): [number, number] => [w.cfg.rates.ratioClamp[0], w.cfg.windows?.enabled ? (w.cfg.windows.ratioClampTop ?? w.cfg.rates.ratioClamp[1]) : w.cfg.rates.ratioClamp[1]];
const capNear = (cfg: EconomyConfig, i: number, eq: Equipment): number => net.nearby[i]!.reduce((a, j) => a + cfg.npc.trucksPerHubWeight * net.hubs[j]!.weight * cfg.freight.equipmentShare[eq], 0);

/** Rounds of NPC loads on the board in the ratios read here: about what the board holds at the live levers. */
const ROUNDS = 4;

/**
 * The ratio (loadTruckRatios) on ROUNDS rounds of the NPC loads planFreight expects (no draw), nothing else on the board,
 * read as the round reads it while windows are on (the memory-free loads the same).
 */
function expectedRatio(w: World): Float64Array {
  const loads = planFreight(w, dayOfW(w)).npcExpected.map((x) => x * ROUNDS);
  return loadTruckRatios(w, loads, w.cfg.windows?.enabled ? Float64Array.from(loads) : null).ratioEq;
}

/** The loads planFreight expects at each hub on `w`'s day in a world on `w`'s config with followTrucks off (multiplier 1, the dial and the scale at 1), its cities opened as `w`'s. */
function atOne(w: World): Float64Array {
  const ref = world(applyLevers(w.cfg, { "freight.followTrucks.enabled": false }), w.seed);
  ref.t = w.t;
  if (w.openMap) ref.openMap = structuredClone(w.openMap);
  expect(followMult(ref)).toBe(1);
  expect(ref.stab.volumeMult).toBe(1);
  expect(ref.demandScale).toBe(1);
  return planFreight(ref, dayOfW(ref)).npcExpected.map((x) => x * ROUNDS);
}

/**
 * The designed level: the loads the hubs near post at multiplier 1 with the dial and the scale at 1, over the NPC
 * capacity near (at least one truck), times the target `w`'s loads follow over perTruckDay, inside the clamp.
 */
function designed(w: World): Float64Array {
  const L1 = atOne(w);
  const swing = w.freightFollow!.target / w.cfg.freight.followTrucks.perTruckDay;
  const [lo, hi] = clampOf(w);
  const out = new Float64Array(net.hubs.length * TRAILERS.length);
  for (let i = 0; i < net.hubs.length; i++) {
    TRAILERS.forEach((eq, e) => {
      const l = net.nearby[i]!.reduce((a, j) => a + L1[planIndex(j, e)]!, 0);
      out[planIndex(i, e)] = Math.min(hi, Math.max(lo, (l / Math.max(1, capNear(w.cfg, i, eq))) * swing));
    });
  }
  return out;
}

/** Every open hub-trailer cell away from the fleet: the expected ratio is the designed level (to 1e-9). */
function expectDesigned(w: World): void {
  const got = expectedRatio(w);
  const want = designed(w);
  const [lo, hi] = clampOf(w);
  let n = 0;
  let inside = 0;
  for (const i of awayFromFleet) {
    if (!hubOpen(w, i)) continue;
    for (const e of [0, 1, 2]) {
      const k = planIndex(i, e);
      expect(got[k]!).toBeCloseTo(want[k]!, 9);
      n++;
      if (want[k]! > lo && want[k]! < hi) inside++;
    }
  }
  expect(n).toBeGreaterThan(3);
  expect(inside).toBeGreaterThan(n / 2);
}

describe("freight.followTrucks.capacityFollows: the config", () => {
  it("is off in the base config and on in the live levers; it can be set by its config path; it needs followTrucks", () => {
    expect(economyConfig.freight.followTrucks.capacityFollows ?? false).toBe(false);
    expect(withLiveLevers().freight.followTrucks.capacityFollows).toBe(true);
    expect(FOLLOW.freight.followTrucks.capacityFollows).toBe(false);
    expect(on(FOLLOW).freight.followTrucks.capacityFollows).toBe(true);
    expect(capacityFollowsOn(world(on(FOLLOW)))).toBe(true);
    expect(capacityFollowsOn(world(on(ROOM)))).toBe(false);
    expect(capacityFollowsOn(world(FOLLOW))).toBe(false);
  });
});

describe("followMult and followFactor", () => {
  it("followMult is 1 with followTrucks off or before the multiplier is set, and followFactor is followMult at an open hub, 0 at a closed one", () => {
    expect(followMult(world(ROOM))).toBe(1);
    expect(followMult(world(FOLLOW))).toBe(1);
    const w = followed(FOLLOW, { vans: 30 });
    expect(w.freightFollow).toBeDefined();
    expect(followMult(w)).toBe(w.freightFollow!.mult);
    expect(followMult(w, "reefer")).toBe(w.freightFollow!.mult); // byTrailer off: one multiplier
    for (let i = 0; i < net.hubs.length; i++) expect(followFactor(w, i, "van")).toBe(hubOpen(w, i) ? followMult(w, "van") : 0);
    const b = followed(BY, { vans: 30, reefers: 5 });
    for (const e of TRAILERS) expect(followMult(b, e)).toBe(b.freightFollow!.byTrailer![e]);
    expect(followMult(b)).toBe(b.freightFollow!.mult);
  });
});

describe("followTrailers", () => {
  it("null with byTrailer off or before the multiplier is set; else each trailer's share, multiplier, loads at multiplier 1 and trucks counted", () => {
    expect(followTrailers(followed(FOLLOW, { vans: 30 }))).toBeNull();
    expect(followTrailers(world(BY))).toBeNull();
    const w = followed(BY, { vans: 30, reefers: 5 });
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

describe("npcCapacityScale", () => {
  it("1 with the switch off; on, followMult x the volume dial x the player-base scale x perTruckDay / the target the multiplier was set from", () => {
    const off = followed(FOLLOW, { vans: 400 });
    expect(npcCapacityScale(off)).toBe(1);
    expect(npcCapacityScale(off, "van")).toBe(1);
    const w = followed(on(FOLLOW), { vans: 400 });
    w.stab.volumeMult = 1.1;
    w.demandScale = 1.5;
    const ptd = w.cfg.freight.followTrucks.perTruckDay;
    expect(w.freightFollow!.target).toBe(followTarget(w, 0));
    expect(npcCapacityScale(w)).toBeCloseTo((followMult(w) * 1.1 * 1.5 * ptd) / w.freightFollow!.target, 12);
    const b = followed(on(BY), { vans: 400, reefers: 20 });
    for (const e of TRAILERS) expect(npcCapacityScale(b, e)).toBeCloseTo((followMult(b, e) * ptd) / b.freightFollow!.target, 12);
    expect(npcCapacityScale(b)).toBeCloseTo((followMult(b) * ptd) / b.freightFollow!.target, 12);
  });

  it("before the multiplier is first set: the dial and the scale over today's target", () => {
    const w = world(on(FOLLOW));
    w.t = 3 * DAY + 60;
    expect(w.freightFollow).toBeUndefined();
    expect(npcCapacityScale(w)).toBeCloseTo(w.cfg.freight.followTrucks.perTruckDay / followTarget(w, 3), 12);
  });
});

describe("freight.followTrucks.capacityFollows: ROUNDS rounds of the NPC loads planFreight expects over the capacity read the designed level", () => {
  it("across sizes (44, 100, 400 and 2000 vans): the ratio is the designed level, and the reference's ratio term with it; off, it grows with the size", () => {
    const sizes = [44, 100, 400, 2000];
    const ws = sizes.map((vans) => followed(on(FOLLOW), { vans }));
    for (let k = 1; k < ws.length; k++) expect(followMult(ws[k]!)).toBeGreaterThan(followMult(ws[k - 1]!));
    for (const w of ws) expectDesigned(w);
    const ex = ws[0]!.cfg.windows!.ratioExponent;
    const term = (w: World, i: number) => dpow(expectedRatio(w)[planIndex(i, 0)]!, ex);
    for (const i of awayFromFleet) for (const w of ws.slice(1)) expect(term(w, i)).toBeCloseTo(term(ws[0]!, i), 9);
    // Off, the ratio away from the fleet grows with the multiplier.
    const offs = sizes.map((vans) => followed(FOLLOW, { vans }));
    const mean = (w: World) => awayFromFleet.reduce((a, i) => a + expectedRatio(w)[planIndex(i, 0)]!, 0) / awayFromFleet.length;
    for (let k = 1; k < offs.length; k++) expect(mean(offs[k]!)).toBeGreaterThanOrEqual(mean(offs[k - 1]!));
    expect(mean(offs[3]!)).toBeGreaterThan(2 * mean(offs[2]!));
  });

  it("at the floor in place of one truck: cells whose capacity near is under one truck read the designed level too", () => {
    const w = followed(on(FOLLOW), { vans: 44 });
    const cells = awayFromFleet.filter((i) => capNear(w.cfg, i, "reefer") < 1);
    expect(cells.length).toBeGreaterThan(0);
    expect(npcCapacityScale(w, "reefer")).toBeLessThan(1);
    const got = expectedRatio(w);
    const want = designed(w);
    for (const i of cells) expect(got[planIndex(i, 1)]!).toBeCloseTo(want[planIndex(i, 1)]!, 9);
  });

  it("the volume dial at 1.25: at once, and after the multiplier has worked it back", () => {
    const w = followed(on(FOLLOW), { vans: 300 });
    stepDays(w, 20);
    const m0 = followMult(w);
    w.stab.volumeMult = 1.25;
    expect(followMult(w)).toBe(m0);
    expectDesigned(w);
    expect(workBack(w)).toBe(true);
    expectDesigned(w);
  });

  it("the player-base scale at 2: at once, and after the multiplier has worked it back", () => {
    const w = followed(on(FOLLOW), { vans: 300 });
    stepDays(w, 20);
    const m0 = followMult(w);
    w.demandScale = 2;
    expectDesigned(w);
    expect(followMult(w)).toBe(m0);
    expect(workBack(w)).toBe(true);
    expectDesigned(w);
  });

  it("at the minLoadsDay floor (1, 5 and 20 vans): the multiplier on its floor, the expected loads over the capacity at the designed level", () => {
    for (const vans of [1, 5, 20]) {
      const w = followed(on(FOLLOW), { vans });
      expect(w.freightFollow!.mult).toBeCloseTo(w.cfg.freight.followTrucks.minLoadsDay / w.freightFollow!.base, 12);
      expect(w.freightFollow!.mult).toBeGreaterThan((w.freightFollow!.target * w.freightFollow!.counted) / w.freightFollow!.base);
      expectDesigned(w);
    }
  });

  it("with the growth cap and with the fall cap binding", () => {
    const up = followed(on(FOLLOW), { vans: 100 });
    up.freightFollow!.mult /= 4;
    stepDays(up, 1);
    expect(up.freightFollow!.mult).toBeLessThan(((up.freightFollow!.target * up.freightFollow!.counted) / up.freightFollow!.base) * 0.5);
    expectDesigned(up);
    const down = followed(on(FOLLOW), { vans: 100 });
    down.freightFollow!.mult *= 4;
    stepDays(down, 1);
    expect(down.freightFollow!.mult).toBeGreaterThan(((down.freightFollow!.target * down.freightFollow!.counted) / down.freightFollow!.base) * 2);
    expectDesigned(down);
  });

  it("in the opening (every truck counted 1, no growth cap)", () => {
    const cfg = on(applyLevers(FOLLOW, { "freight.followTrucks.opening.enabled": true, "freight.workingTrucks.enabled": true }));
    const w = followed(cfg, { vans: 150, day: 10 });
    expect(w.freightFollow!.counted).toBe(150);
    expectDesigned(w);
  });

  it("with four cities open (the open map's large multiplier): each open city's ratio at the designed level of a world with those cities open", () => {
    const cfg = on(applyLevers(FOLLOW, { "freight.openMap.enabled": true }));
    const w = followed(cfg, { vans: 200 });
    expect(net.hubs.filter((_, i) => hubOpen(w, i)).length).toBe(4);
    expect(followMult(w)).toBeGreaterThan(1);
    const got = expectedRatio(w);
    const want = designed(w);
    let n = 0;
    for (let i = 0; i < net.hubs.length; i++) {
      if (!hubOpen(w, i) || net.nearby[i]!.includes(DAL)) continue;
      for (const e of [0, 1, 2]) {
        expect(got[planIndex(i, e)]!).toBeCloseTo(want[planIndex(i, e)]!, 9);
        n++;
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  it("byTrailer: a trailer on its standing share reads its own designed level, as the vans do", () => {
    for (const share of [0.05, 0.1]) {
      const w = followed(on(applyLevers(BY, { "freight.followTrucks.byTrailer.standingShare": share })), { vans: 300 });
      expect(w.freightFollow!.trailerShare!.reefer).toBeCloseTo(share, 12);
      expect(Math.abs(followMult(w, "reefer") / followMult(w, "van") - 1)).toBeGreaterThan(0.05);
      expectDesigned(w);
    }
  });

  it("the cycle's top against its bottom: the ratio over the designed level at the target of perTruckDay differs by followTarget's ratio", () => {
    const cfg = on(FOLLOW);
    const probe = world(cfg);
    const days = [...Array(180).keys()];
    const top = days.reduce((a, d) => (followTarget(probe, d) > followTarget(probe, a) ? d : a), 0);
    const bottom = days.reduce((a, d) => (followTarget(probe, d) < followTarget(probe, a) ? d : a), 0);
    /** A van cell away from the fleet inside the clamp: its ratio over its loads at multiplier 1 over its capacity. */
    const over = (day: number) => {
      const w = followed(cfg, { vans: 300, day });
      const got = expectedRatio(w);
      const L1 = atOne(w);
      const [lo, hi] = clampOf(w);
      const i = awayFromFleet.find((x) => got[planIndex(x, 0)]! > lo && got[planIndex(x, 0)]! < hi && capNear(cfg, x, "van") >= 1)!;
      const l = net.nearby[i]!.reduce((a, j) => a + L1[planIndex(j, 0)]!, 0);
      return { over: got[planIndex(i, 0)]! / (l / capNear(cfg, i, "van")), target: w.freightFollow!.target };
    };
    const a = over(top);
    const b = over(bottom);
    expect(a.target).toBeGreaterThan(b.target * 1.2);
    expect(a.over / b.over).toBeCloseTo(a.target / b.target, 9);
    expect(a.over).toBeCloseTo(a.target / cfg.freight.followTrucks.perTruckDay, 9);
  });
});

describe("freight.followTrucks.capacityFollows: the round's ratio (generateRoundFreight)", () => {
  /** The same world's rounds with the switch off and on: the loads are drawn before the capacity, so they are the same. */
  function pair(cfg: EconomyConfig, f: Fleet) {
    const a = followed(cfg, f);
    const b = followed(on(cfg), f);
    expect(b.freightFollow).toEqual(a.freightFollow);
    for (let r = 0; r < ROUNDS; r++) {
      generateRoundFreight(a);
      generateRoundFreight(b);
    }
    return { off: Float64Array.from(a.lastRatioEq), on: Float64Array.from(b.lastRatioEq), offHub: Float64Array.from(a.lastRatio), onHub: Float64Array.from(b.lastRatio), w: b };
  }

  it("on, each ratio away from the fleet inside the clamp is off's over npcCapacityScale, the floor's cells included", () => {
    let floorCells = 0;
    for (const vans of [400, 2000]) {
      const { off, on: onR, offHub, onHub, w } = pair(FOLLOW, { vans });
      const s = npcCapacityScale(w, "van");
      expect(Math.abs(s - 1)).toBeGreaterThan(0.01);
      const [lo, hi] = clampOf(w);
      let cells = 0;
      for (const i of awayFromFleet) {
        for (const e of [0, 1, 2]) {
          const k = planIndex(i, e);
          if (off[k]! > lo && off[k]! < hi && onR[k]! > lo && onR[k]! < hi) {
            expect(onR[k]!).toBeCloseTo(off[k]! / s, 9);
            cells++;
            if (capNear(w.cfg, i, TRAILERS[e]!) < 1) floorCells++;
          }
        }
        if (offHub[i]! > lo && offHub[i]! < hi && onHub[i]! > lo && onHub[i]! < hi) expect(onHub[i]!).toBeCloseTo(offHub[i]! / npcCapacityScale(w), 9);
      }
      expect(cells).toBeGreaterThan(5);
    }
    expect(floorCells).toBeGreaterThan(0);
  });

  it("with byTrailer, each trailer's ratio takes the trailer's own scale", () => {
    const { off, on: onR, w } = pair(BY, { vans: 1500, reefers: 150 });
    const [lo, hi] = clampOf(w);
    TRAILERS.forEach((eq, e) => {
      const s = npcCapacityScale(w, eq);
      expect(s).toBeCloseTo((followMult(w, eq) * w.cfg.freight.followTrucks.perTruckDay) / w.freightFollow!.target, 12);
      let cells = 0;
      for (const i of awayFromFleet) {
        const k = planIndex(i, e);
        if (off[k]! > lo && off[k]! < hi && onR[k]! > lo && onR[k]! < hi) {
          expect(onR[k]!).toBeCloseTo(off[k]! / s, 9);
          cells++;
        }
      }
      expect(cells).toBeGreaterThan(0);
    });
  });

  it("off, loadTruckRatios gives the ratio as before: the floor one truck, the capacity unscaled", () => {
    const w = followed(FOLLOW, { vans: 400 });
    const loads = planFreight(w, dayOfW(w)).npcExpected;
    const r = loadTruckRatios(w, loads, null).ratioEq;
    const [lo, hi] = clampOf(w);
    for (const i of awayFromFleet) {
      const l = net.nearby[i]!.reduce((a, j) => a + loads[planIndex(j, 0)]!, 0);
      expect(r[planIndex(i, 0)]!).toBe(Math.min(hi, Math.max(lo, l / Math.max(1, capNear(w.cfg, i, "van")))));
    }
  });
});

describe("freight.followTrucks.capacityFollows: a scale of 0 or not finite, and the floor in place of one truck", () => {
  const [LO, HI_RATES] = LIVE.rates.ratioClamp;
  const HI = LIVE.windows!.ratioClampTop ?? HI_RATES;
  const clampTo = (x: number, hi = HI): number => Math.min(hi, Math.max(LO, x));
  const near = (a: ArrayLike<number>, i: number, e: number): number => net.nearby[i]!.reduce((s, j) => s + a[planIndex(j, e)]!, 0);
  const finite = (a: ArrayLike<number> | null | undefined): boolean => a !== null && a !== undefined && Array.from(a).every((x) => Number.isFinite(x));

  /** The ratios with `stock` loads at every hub of every trailer on top of what planFreight expects (the memory-free loads the same). */
  function ratiosWithStock(w: World, stock: number) {
    const loads = planFreight(w, dayOfW(w)).npcExpected.map((x) => x + stock);
    return { loads, ...loadTruckRatios(w, loads, Float64Array.from(loads)) };
  }

  /** Every trailer's ratio, its memory-free ratio and the hub's ratio finite and inside the clamp; `e`'s cells over a floor of one truck (no capacity of it near, no idle truck of it there). */
  function expectFloorOne(w: World, e: number, stock: number) {
    const { loads, ratio, ratioEq, ratioEqBase } = ratiosWithStock(w, stock);
    expect(finite(ratio) && finite(ratioEq) && finite(ratioEqBase)).toBe(true);
    for (const i of awayFromFleet) {
      const k = planIndex(i, e);
      expect(ratioEq[k]!).toBe(clampTo(near(loads, i, e) / 1));
      expect(ratioEqBase![k]!).toBe(clampTo(near(loads, i, e) / 1, HI_RATES));
    }
    const empty = ratiosWithStock(w, 0); // a trailer with no loads near and no truck: 0 over one truck, the clamp's bottom
    expect(finite(empty.ratioEq) && finite(empty.ratio)).toBe(true);
    for (const i of awayFromFleet) if (near(empty.loads, i, e) === 0) expect(empty.ratioEq[planIndex(i, e)]!).toBe(LO);
  }

  it("a standing share of 0 with none of a trailer's trucks counted: its scale is 0, and its ratio reads its loads near over one truck", () => {
    const w = followed(on(applyLevers(BY, { "freight.followTrucks.byTrailer.standingShare": 0 })), { vans: 300 });
    expect(w.freightFollow!.byTrailer!.reefer).toBe(0);
    expect(npcCapacityScale(w, "reefer")).toBe(0);
    expect(npcCapacityScale(w, "van")).toBeGreaterThan(0);
    expectFloorOne(w, 1, 0.25);
  });

  it("no loads at multiplier 1 for a trailer (its share of the freight 0): its scale is 0, and its ratio reads its loads near over one truck", () => {
    const cfg = on(applyLevers(BY, { "freight.equipmentShare.van": 0.78, "freight.equipmentShare.flatbed": 0 }));
    const w = followed(cfg, { vans: 300 });
    expect(loadsAtOneFor(w, "flatbed")).toBe(0);
    expect(npcCapacityScale(w, "flatbed")).toBe(0);
    expectFloorOne(w, 2, 0.25);
  });

  it("minLoadsDay 0 with no truck counted: the multiplier and every scale are 0, and every ratio, the hub's included, reads its loads near over one truck", () => {
    const w = followed(on(applyLevers(FOLLOW, { "freight.followTrucks.minLoadsDay": 0 })), { vans: 0 });
    expect(w.freightFollow!.mult).toBe(0);
    expect(npcCapacityScale(w)).toBe(0);
    for (const e of TRAILERS) expect(npcCapacityScale(w, e)).toBe(0);
    for (const e of [0, 1, 2]) expectFloorOne(w, e, 0.25);
    const { loads, ratio } = ratiosWithStock(w, 0.25);
    for (let i = 0; i < net.hubs.length; i++) expect(ratio[i]!).toBe(clampTo((near(loads, i, 0) + near(loads, i, 1) + near(loads, i, 2)) / 1));
  });

  it("a target of 0 (the band's bottom at 0): no swing, so the scale is the multiplier x the dial x the scale, over 0 and finite", () => {
    const w = followed(on(applyLevers(FOLLOW, { "freight.followTrucks.band": [0, 0] })), { vans: 30 });
    expect(w.freightFollow!.target).toBe(0);
    w.stab.volumeMult = 1.1;
    w.demandScale = 1.5;
    expect(followMult(w)).toBeGreaterThan(0);
    expect(npcCapacityScale(w)).toBeCloseTo(followMult(w) * 1.1 * 1.5, 12);
    const { ratio, ratioEq, ratioEqBase } = ratiosWithStock(w, 0.25);
    expect(finite(ratio) && finite(ratioEq) && finite(ratioEqBase)).toBe(true);
  });

  it("a product that is not a finite number (the dial at Infinity, or not a number): the scale is 0 and the ratios are finite", () => {
    for (const dial of [Number.POSITIVE_INFINITY, Number.NaN]) {
      const w = followed(on(FOLLOW), { vans: 30 });
      w.stab.volumeMult = dial;
      expect(npcCapacityScale(w)).toBe(0);
      const loads = new Float64Array(net.hubs.length * TRAILERS.length).fill(0.5);
      const r = loadTruckRatios(w, loads, Float64Array.from(loads));
      expect(finite(r.ratio) && finite(r.ratioEq) && finite(r.ratioEqBase)).toBe(true);
    }
  });

  it("where the scaled capacity near is under the scale, the floor binds: the trailer's ratio, its memory-free ratio and the hub's ratio read the loads near over the scale", () => {
    // The ratio's top at 6 (the live levers' 2.5 holds the hub's ratio, three trailers' loads over one floor, at the clamp).
    const w = followed(on(applyLevers(FOLLOW, { "npc.trucksPerHubWeight": 0.02, "windows.ratioClampTop": 6 })), { vans: 20 });
    const [, top] = clampOf(w);
    const s = npcCapacityScale(w, "van");
    expect(npcCapacityScale(w)).toBe(s); // byTrailer off: one scale
    expect(s).toBeGreaterThan(0);
    expect(Math.abs(s - 1)).toBeGreaterThan(0.1);
    const sizes = net.hubs.map((_, i) => net.nearby[i]!.length).sort((a, b) => a - b);
    const c = s / sizes[sizes.length >> 1]!; // the loads at each hub: about the scale over the hubs near
    const loads = new Float64Array(net.hubs.length * TRAILERS.length).fill(c);
    const base = loads.map((x) => 0.7 * x);
    const { ratio, ratioEq, ratioEqBase } = loadTruckRatios(w, loads, base);
    let eqIn = 0;
    let baseIn = 0;
    let hubIn = 0;
    for (const i of awayFromFleet) {
      let t = 0;
      for (const e of [0, 1, 2]) {
        const te = capNear(w.cfg, i, TRAILERS[e]!) * s;
        expect(te).toBeLessThan(s);
        t += te;
        const k = planIndex(i, e);
        expect(ratioEq[k]!).toBeCloseTo(clampTo(near(loads, i, e) / s, top), 12);
        expect(ratioEqBase![k]!).toBeCloseTo(clampTo(near(base, i, e) / s, HI_RATES), 12);
        if (ratioEq[k]! > LO && ratioEq[k]! < top) eqIn++;
        if (ratioEqBase![k]! > LO && ratioEqBase![k]! < HI_RATES) baseIn++;
      }
      expect(t).toBeLessThan(s);
      expect(ratio[i]!).toBeCloseTo(clampTo((near(loads, i, 0) + near(loads, i, 1) + near(loads, i, 2)) / s, top), 12);
      if (ratio[i]! > LO && ratio[i]! < top) hubIn++;
    }
    expect(Math.min(eqIn, baseIn, hubIn)).toBeGreaterThan(3);
  });

  it("worlds stepped hour by hour with each scale of 0 or no swing: every ratio, reload index and contract index stays finite", () => {
    const cases: [EconomyConfig, number][] = [
      [on(applyLevers(BY, { "freight.followTrucks.byTrailer.standingShare": 0 })), 6],
      [on(applyLevers(BY, { "freight.equipmentShare.van": 0.78, "freight.equipmentShare.flatbed": 0 })), 6],
      [on(applyLevers(FOLLOW, { "freight.followTrucks.minLoadsDay": 0 })), 0],
      [on(applyLevers(FOLLOW, { "freight.followTrucks.band": [0, 0] })), 6],
    ];
    for (const [cfg, vans] of cases) {
      const w = world(cfg, 11);
      const c = formCompany(w, { name: "Fleet", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
      for (let k = 0; k < vans; k++) createTruck(w, c, "owned", "workhorse", "van");
      while (dayOfW(w) < 4) stepHour(w);
      expect(w.freightFollow).toBeDefined();
      for (const a of [w.lastRatio, w.lastRatioEq, w.lastRatioEqBase, w.reloadIndex, w.reloadMean, w.reloadIndexBase, w.reloadMeanBase, w.contractIndex, w.contractIndexBase]) expect(finite(a)).toBe(true);
      for (const l of w.loads.values()) expect(Number.isFinite(l.refRate) && Number.isFinite(l.ceiling)).toBe(true);
    }
  });
});

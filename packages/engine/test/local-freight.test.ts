import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig, type Equipment } from "@lanes/config";
import { buildNetwork, COMMODITY_COUNT, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { liveWith, MAP_OPENS } from "./freight-ways.js";
import {
  cityBrokered,
  cityCalled,
  cityFloorDay,
  cityLoadsAtOne,
  cityLoadsAtOneFor,
  cityMult,
  cityRatio,
  cityStockPart,
  closedHubRefusal,
  countedTrucks,
  createTruck,
  createWorld,
  dailyFollowTrucks,
  dailyOpenMap,
  dayOf,
  expectedWaitDays,
  followCounted,
  followFactor,
  followTarget,
  followTrailers,
  formCompany,
  generateRoundFreight,
  hubOpen,
  isLocal,
  loadsAtOne,
  loadsAtOneFor,
  localCities,
  localCounts,
  localFreightOn,
  localShare,
  nextFreeHub,
  npcCapacityScale,
  openHubs,
  openMapOn,
  openMix,
  openPlaceCount,
  openPlaces,
  openReceivers,
  openShippers,
  dockOrder,
  placeOpen,
  planFreight,
  planIndex,
  repostContracts,
  sweepWorkingTrucks,
  trailerShares,
  weeklyContracts,
  type Company,
  type Contract,
  type Load,
  type World,
} from "@lanes/engine";

/**
 * freight.localFreight (localFreight.ts), with freight.followTrucks on: every city is open whatever freight.openMap says;
 * each city's NPC loads follow the trucks counted for it (the target x the count over its loads at multiplier 1), with a
 * floor and a ceiling by its size, caps on the move and a least step a day, and an opening from its first truck; its places
 * open in step, the largest first; and the load-to-truck ratio near it reads the designed level whatever its volume. The
 * part of its loads its trucks call for goes to the trailers by those trucks, the rest by the nation's; shippers tender to
 * brokers by that part; and the expected wait is at least the time between new loads. Days played through the engine's step
 * are in local-freight-days.test.ts; the switch's state is restored there and in checkpoint.test.ts.
 */
const LIVE = applyLevers(liveWith(MAP_OPENS), { "token.staking.enabled": false, "token.catalogue.enabled": false, "company.maxTrucks": 10_000 });
const net = buildNetwork(hubs, LIVE);
/** A plain floor of 1.5 with no loads on top, for the tests that count a city's loads by its trucks alone; `local` names every value. */
const K = { homeShare: 0.5, floorLoadsDay: 1.5, floorAdds: false, fullWorld: 1, growthCapPerMonth: 1, fallCapPerMonth: 0.25, stepLoadsDay: 1, openingDays: 30, leastPlaces: 5, steadyTrucks: 5, stock: "called" as "called" | "all" | "none" };
const local = (over: Partial<typeof K> = {}, more: Record<string, unknown> = {}): EconomyConfig =>
  applyLevers(LIVE, { "freight.localFreight.enabled": true, ...Object.fromEntries(Object.entries({ ...K, ...over }).map(([k, v]) => [`freight.localFreight.${k}`, v])), ...more } as never);
const ON = local();
/** Without the working weights: every truck in service counts 1, on every day. */
const EACH = local({}, { "freight.workingTrucks.enabled": false });
/** The config's own values, the switch on; and without the working weights. */
const SET = applyLevers(LIVE, { "freight.localFreight.enabled": true } as never);
const SET_EACH = applyLevers(LIVE, { "freight.localFreight.enabled": true, "freight.workingTrucks.enabled": false } as never);
const DAY = LIVE.time.gameMinutesPerDay;
const H = net.hubs.length;
const hub = (id: string): number => net.hubs.findIndex((h) => h.id === id);
const DAL = hub("DAL");
const FAR = hub("FAR");
const DEN = hub("DEN");
const CHI = hub("CHI");
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];
const sum = (xs: ArrayLike<number>): number => Array.from(xs).reduce((a, b) => a + b, 0);

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
const company = (w: World, home: string, name = `Fleet ${home}`): Company => formCompany(w, { name, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human: true });
const fleet = (w: World, c: Company, n: number, eq: Equipment = "van") => Array.from({ length: n }, () => createTruck(w, c, "owned", "workhorse", eq));
/** One day's end: the weights, the map's day and the multipliers for the day to come. */
function day(w: World, d: number): void {
  w.t = (d + 1) * DAY - 1;
  sweepWorkingTrucks(w, d);
  dailyOpenMap(w, d);
  dailyFollowTrucks(w, d);
  w.t = (d + 1) * DAY;
}
const loadsDay = (w: World, i: number): number => cityMult(w, i) * cityLoadsAtOne(w, i);
/** A city's loads a day by trailer: van, reefer, flatbed. */
const byTrailer = (w: World, i: number): number[] => TRAILERS.map((eq) => cityMult(w, i, eq) * cityLoadsAtOneFor(w, i, eq));

describe("the switch", () => {
  it("is off in the config and on in the live levers with openMap off, and with it off nothing is written and the freight is the nation's", () => {
    expect(economyConfig.freight.localFreight).toEqual({ enabled: false, ...K, floorLoadsDay: 5, floorAdds: true, idleAfterDays: 0 });
    // The live levers name every one of its values but idleAfterDays beside the switch, at the config's.
    expect(withLiveLevers().freight.localFreight).toEqual({ ...economyConfig.freight.localFreight, enabled: true });
    expect(Object.keys(LIVE_LEVERS).filter((p) => p.startsWith("freight.localFreight.")).sort()).toEqual(["enabled", ...Object.keys(K)].map((k) => `freight.localFreight.${k}`).sort());
    expect(withLiveLevers().freight.openMap.enabled).toBe(false);
    const w = world(LIVE);
    fleet(w, company(w, "DAL"), 3);
    day(w, 0);
    expect(localFreightOn(w)).toBe(false);
    expect(w.localFreight).toBeUndefined();
    expect(localCities(w)).toBeNull();
    expect(openMapOn(w)).toBe(true);
    expect(openHubs(w)).toHaveLength(4);
    expect(followFactor(w, DAL)).toBe(w.freightFollow!.mult);
    expect(placeOpen(w, 0)).toBe(true);
    expect(openPlaceCount(w, DAL)).toBe(net.economy.byMarket[DAL]!.length);
    generateRoundFreight(w);
    expect(w.lastNewNear).toBeUndefined();
  });

  it("needs followTrucks: without it the map and the freight are as with the switch off", () => {
    const w = world(local({}, { "freight.followTrucks.enabled": false }));
    expect(localFreightOn(w)).toBe(false);
    expect(openMapOn(w)).toBe(true);
    day(w, 0);
    expect(w.localFreight).toBeUndefined();
    expect(followFactor(w, DAL)).toBe(1);
  });
});

describe("1. every city open", () => {
  it("no city is closed whatever openMap says, and the map's rule writes nothing", () => {
    const w = world(ON);
    expect(ON.freight.openMap.enabled).toBe(true);
    expect(openMapOn(w)).toBe(false);
    expect(openHubs(w)).toHaveLength(H);
    expect(closedHubRefusal(w, "FAR")).toBeNull();
    day(w, 0);
    expect(w.openMap).toBeUndefined();
    const plan = planFreight(w, 1);
    for (let i = 0; i < H; i++) expect(plan.npcExpected[planIndex(i, 0)]!).toBeGreaterThan(0);
  });
});

describe("2. a city's freight follows the trucks there", () => {
  it("a truck counts for its company's home city and for the city it is or will next be free in, by the split", () => {
    const w = world(EACH);
    const [a, b, c, d, e] = fleet(w, company(w, "DAL"), 5);
    const at = (dest: number): Load => ({ dest }) as Load;
    a!.hub = FAR; // stands in Fargo
    w.loads.set(901, at(DEN));
    w.loads.set(902, at(FAR));
    b!.status = "loaded";
    b!.loadId = 901; // delivers in Denver
    c!.status = "loaded";
    c!.loadId = 901;
    c!.nextLoadId = 902; // then runs its next load to Fargo
    d!.status = "repositioning";
    d!.targetHub = DEN;
    expect([a, b, c, d, e].map((t) => nextFreeHub(w, t!))).toEqual([FAR, DEN, FAR, DEN, DAL]);
    const none = new Array<number | null>(H).fill(null);
    const n = localCounts(w, 0, none);
    expect(n.counted[DAL]).toBeCloseTo(5 * 0.5 + 0.5, 12);
    expect(n.counted[DEN]).toBeCloseTo(1, 12);
    expect(n.counted[FAR]).toBeCloseTo(1, 12);
    expect(sum(n.counted)).toBeCloseTo(countedTrucks(w), 12);
    expect(n.based[DAL]).toBe(5);
    const home = world(local({ homeShare: 1 }, { "freight.workingTrucks.enabled": false }));
    const x = fleet(home, company(home, "DAL"), 1)[0]!;
    x.hub = FAR;
    expect(localCounts(home, 0, none).counted[DAL]).toBe(1);
    const away = world(local({ homeShare: 0 }, { "freight.workingTrucks.enabled": false }));
    const y = fleet(away, company(away, "DAL"), 1)[0]!;
    y.hub = FAR;
    expect(localCounts(away, 0, none).counted[FAR]).toBe(1);
  });

  it("counts the working weights once the opening is over: a truck that never hauls counts nothing, one with a load in hand 1", () => {
    const w = world(ON);
    const [idle, hauling] = fleet(w, company(w, "DAL"), 2);
    w.loads.set(901, { dest: DAL } as Load);
    hauling!.status = "loaded";
    hauling!.loadId = 901;
    expect(idle!.loadId).toBeNull();
    sweepWorkingTrucks(w, 40);
    const over = new Array<number | null>(H).fill(null);
    expect(localCounts(w, 40, over).counted[DAL]).toBe(1);
    // In the city's opening both count.
    const first = [...over];
    first[DAL] = 40;
    expect(localCounts(w, 40, first).counted[DAL]).toBe(2);
    expect(localCounts(w, 69, first).counted[DAL]).toBe(2);
    expect(localCounts(w, 70, first).counted[DAL]).toBe(1);
  });

  it("a city's loads a day are the day's target for each of its trucks, linearly, whatever the other cities hold", () => {
    for (const n of [5, 10, 20]) {
      const w = world(EACH);
      fleet(w, company(w, "DAL"), n);
      day(w, 0);
      const t = followTarget(w, 0);
      expect(loadsDay(w, DAL)).toBeCloseTo(t * n, 9);
      expect(loadsDay(w, DEN)).toBeCloseTo(cityFloorDay(w, DEN), 9);
      fleet(w, company(w, "DEN"), 4);
      day(w, 1);
      expect(loadsDay(w, DAL)).toBeCloseTo(followTarget(w, 1) * n, 9);
      expect(loadsDay(w, DEN)).toBeCloseTo(followTarget(w, 1) * 4, 9);
    }
  });

  it("the loads planned at a city are its demand at its own multiplier; the nation's figures are the cities' added up", () => {
    const w = world(EACH);
    fleet(w, company(w, "DAL"), 12);
    fleet(w, company(w, "DEN"), 3, "reefer");
    day(w, 0);
    expect(sum(net.hubs.map((_, i) => cityLoadsAtOne(w, i)))).toBeCloseTo(loadsAtOne(w), 9);
    const f = w.freightFollow!;
    expect(f.counted).toBeCloseTo(15, 12);
    expect(followCounted(w, 0)).toBeCloseTo(15, 12);
    expect(f.mult * f.base).toBeCloseTo(sum(net.hubs.map((_, i) => loadsDay(w, i))), 9);
    for (const eq of TRAILERS) {
      const all = sum(net.hubs.map((_, i) => cityMult(w, i, eq) * cityLoadsAtOneFor(w, i, eq)));
      expect(f.byTrailer![eq] * loadsAtOneFor(w, eq)).toBeCloseTo(all, 9);
      expect(followTrailers(w)![eq].mult).toBe(f.byTrailer![eq]);
    }
    expect(sum(TRAILERS.map((eq) => followTrailers(w)![eq].counted))).toBeCloseTo(15, 12);
    // Each trailer's share of the nation's loads is its loads over all of them.
    const all = sum(net.hubs.map((_, i) => loadsDay(w, i)));
    TRAILERS.forEach((eq, e) => expect(f.trailerShare![eq]).toBeCloseTo(sum(net.hubs.map((_, i) => byTrailer(w, i)[e]!)) / all, 12));
    expect(sum(TRAILERS.map((eq) => f.trailerShare![eq]))).toBeCloseTo(1, 12);
  });

  it("a city's loads at multiplier 1 move with the volume dial, and the cities' add up to the nation's at any setting of it", () => {
    const w = world(EACH);
    const was = net.hubs.map((_, i) => cityLoadsAtOne(w, i));
    w.stab.volumeMult = 0.8;
    net.hubs.forEach((_, i) => expect(cityLoadsAtOne(w, i)).toBeCloseTo(0.8 * was[i]!, 9));
    expect(sum(net.hubs.map((_, i) => cityLoadsAtOne(w, i)))).toBeCloseTo(loadsAtOne(w), 9);
    // The loads a day a truck calls for stay the target's.
    fleet(w, company(w, "DAL"), 12);
    day(w, 0);
    expect(loadsDay(w, DAL)).toBeCloseTo(followTarget(w, 0) * 12, 9);
  });

  it("a truck counts in full by its own home city's opening, wherever it stands", () => {
    const w = world(ON);
    const [t] = fleet(w, company(w, "DAL"), 1);
    t!.hub = FAR;
    sweepWorkingTrucks(w, 40);
    const first = new Array<number | null>(H).fill(null);
    expect(sum(localCounts(w, 40, first).counted)).toBe(0); // it never hauled
    first[FAR] = 40;
    expect(sum(localCounts(w, 40, first).counted)).toBe(0); // Fargo's opening is not its own
    first[FAR] = null;
    first[DAL] = 40;
    const n = localCounts(w, 40, first).counted;
    expect([n[DAL], n[FAR]]).toEqual([0.5, 0.5]);
  });

  it("each city's trailers split its loads by the trucks counted there; a city with none, by the nation's", () => {
    const w = world(EACH);
    fleet(w, company(w, "DAL"), 12);
    fleet(w, company(w, "DEN"), 4, "reefer");
    day(w, 0);
    const part = (i: number, eq: Equipment): number => (cityMult(w, i, eq) * cityLoadsAtOneFor(w, i, eq)) / loadsDay(w, i);
    expect(TRAILERS.map((eq) => part(DAL, eq))).toEqual([expect.closeTo(0.9, 9), expect.closeTo(0.05, 9), expect.closeTo(0.05, 9)]);
    expect(TRAILERS.map((eq) => part(DEN, eq))).toEqual([expect.closeTo(0.05, 9), expect.closeTo(0.9, 9), expect.closeTo(0.05, 9)]);
    expect(part(FAR, "van")).toBeCloseTo(0.95 * (12 / 16), 9);
    expect(part(FAR, "flatbed")).toBeCloseTo(0.05, 9);
  });

  it("the part of a city's loads its trucks call for goes to the trailers by those trucks, and the rest by the nation's", () => {
    const w = world(SET_EACH);
    fleet(w, company(w, "DAL"), 12);
    fleet(w, company(w, "DEN"), 4, "reefer");
    const [away] = fleet(w, company(w, "HOU"), 6, "flatbed");
    away!.hub = DEN;
    day(w, 0);
    const n = localCounts(w, 0, w.localFreight!.first);
    const nation = trailerShares(w, { van: 12, reefer: 4, flatbed: 6 });
    let partly = 0;
    for (let i = 0; i < H; i++) {
      const own = trailerShares(w, { van: n.byTrailer[i * 3]!, reefer: n.byTrailer[i * 3 + 1]!, flatbed: n.byTrailer[i * 3 + 2]! });
      const c = cityCalled(w, i);
      expect(c).toBeCloseTo((followTarget(w, 0) * n.counted[i]!) / loadsDay(w, i), 12);
      if (c > 0 && c < 1) partly++;
      TRAILERS.forEach((eq, e) => expect(byTrailer(w, i)[e]).toBeCloseTo(loadsDay(w, i) * (c * own[eq] + (1 - c) * nation[eq]), 9));
      expect(sum(byTrailer(w, i))).toBeCloseTo(loadsDay(w, i), 9);
    }
    expect(partly).toBe(3);
    expect(cityCalled(w, FAR)).toBe(0);
  });

  it("one truck due in a city it isn't based in adds the loads it calls for, by its trailer, to the city's own split, for the days it counts there", () => {
    const w = world(SET_EACH);
    fleet(w, company(w, "DEN"), 12);
    fleet(w, company(w, "MEM"), 6, "reefer");
    const [flat] = fleet(w, company(w, "HOU"), 6, "flatbed");
    day(w, 0);
    day(w, 1);
    const before = byTrailer(w, CHI);
    expect(sum(before)).toBeCloseTo(cityFloorDay(w, CHI), 9);
    const home = flat!.hub;
    flat!.hub = CHI;
    day(w, 2);
    const own = trailerShares(w, { van: 0, reefer: 0, flatbed: 1 });
    const calls = followTarget(w, 2) * 0.5;
    TRAILERS.forEach((eq, e) => expect(byTrailer(w, CHI)[e]).toBeCloseTo(before[e]! + calls * own[eq], 9));
    flat!.hub = home;
    day(w, 3);
    TRAILERS.forEach((_, e) => expect(byTrailer(w, CHI)[e]).toBeCloseTo(before[e]!, 9));
  });

  it("a truck of a small working weight moves a city's split by the loads that weight calls for", () => {
    const w = world(SET);
    fleet(w, company(w, "DAL"), 30);
    const [flat] = fleet(w, company(w, "HOU"), 6, "flatbed");
    flat!.hub = CHI;
    for (let d = 0; d < 31; d++) day(w, d);
    for (const t of w.trucks) w.workTrucks!.weight[t.id] = 1;
    w.workTrucks!.weight[flat!.id] = 0;
    dailyFollowTrucks(w, 31);
    const none = byTrailer(w, CHI);
    w.workTrucks!.weight[flat!.id] = 0.001;
    dailyFollowTrucks(w, 32);
    expect(w.localFreight!.counted[CHI]).toBeCloseTo(0.0005, 12);
    TRAILERS.forEach((_, e) => expect(Math.abs(byTrailer(w, CHI)[e]! - none[e]!)).toBeLessThan(0.001));
  });
});

describe("3. a floor everywhere", () => {
  it("a city with no truck posts the floor by its size, and before the first day's end every city is at it", () => {
    const w = world(ON);
    const mean = sum(net.hubs.map((h) => h.weight)) / H;
    for (const at of [0, 1]) {
      for (let i = 0; i < H; i++) expect(loadsDay(w, i)).toBeCloseTo((1.5 * net.hubs[i]!.weight) / mean, 9);
      if (at === 0) day(w, 0);
    }
    expect(sum(net.hubs.map((_, i) => loadsDay(w, i)))).toBeCloseTo(1.5 * H, 9);
    const high = world(local({ floorLoadsDay: 3 }));
    expect(loadsDay(high, FAR)).toBeCloseTo(2 * loadsDay(w, FAR), 9);
  });

  it("with floorAdds a city's trucks call for loads on top of its floor, up to the ceiling; without it, the larger of the two", () => {
    for (const adds of [true, false]) {
      const w = world(local({ floorAdds: adds }, { "freight.workingTrucks.enabled": false }));
      fleet(w, company(w, "DAL"), 10);
      fleet(w, company(w, "FAR"), 60);
      day(w, 0);
      expect(loadsDay(w, DAL)).toBeCloseTo((adds ? cityFloorDay(w, DAL) : 0) + followTarget(w, 0) * 10, 9);
      expect(loadsDay(w, DEN)).toBeCloseTo(cityFloorDay(w, DEN), 9);
      expect(cityMult(w, FAR)).toBe(1);
    }
  });

  it("a floor under 0 reads as 0", () => {
    const w = world(local({ floorLoadsDay: -2 }, { "freight.workingTrucks.enabled": false }));
    expect(cityFloorDay(w, DAL)).toBe(0);
    fleet(w, company(w, "DAL"), 5);
    day(w, 0);
    expect(loadsDay(w, DEN)).toBe(0);
    expect(loadsDay(w, DAL)).toBeCloseTo(followTarget(w, 0) * 5, 9);
    expect(Math.min(...planFreight(w, 1).npcExpected)).toBe(0);
  });
});

describe("4. a ceiling at a city's share of the full world", () => {
  it("holds a city's loads at its part of baseLoadsPerRound however many trucks it holds", () => {
    const w = world(EACH);
    fleet(w, company(w, "FAR"), 60);
    day(w, 0);
    expect(cityMult(w, FAR)).toBe(1);
    const one = sum(TRAILERS.map((eq) => (LIVE.freight.baseLoadsPerRound * net.hubs[FAR]!.weight * LIVE.freight.equipmentShare[eq] * net.hubs[FAR]!.imbalance[eq]) / sum(net.hubs.map((h) => h.weight))));
    expect(loadsDay(w, FAR)).toBeCloseTo(one * LIVE.time.boardRoundHours.length, 9);
    // The trailers' own multipliers may be over it; the city's loads are not.
    expect(sum(TRAILERS.map((eq) => cityMult(w, FAR, eq) * cityLoadsAtOneFor(w, FAR, eq)))).toBeCloseTo(loadsDay(w, FAR), 9);
    const half = world(local({ fullWorld: 0.5 }, { "freight.workingTrucks.enabled": false }));
    fleet(half, company(half, "FAR"), 60);
    day(half, 0);
    expect(cityMult(half, FAR)).toBe(0.5);
    const under = world(local({ fullWorld: -1 }, { "freight.workingTrucks.enabled": false }));
    fleet(under, company(under, "FAR"), 60);
    day(under, 0);
    net.hubs.forEach((_, i) => expect(cityMult(under, i)).toBe(0)); // under 0 it reads as 0
    expect(localCities(under)![FAR]!.ceilingDay).toBe(0);
  });

  it("the part of a city's loads its trucks call for is at most all of them, where they call for more than it posts", () => {
    const w = world(EACH);
    fleet(w, company(w, "FAR"), 60);
    day(w, 0);
    expect(followTarget(w, 0) * w.localFreight!.counted[FAR]!).toBeGreaterThan(2 * loadsDay(w, FAR));
    expect(cityCalled(w, FAR)).toBe(1);
    expect(cityStockPart(w, FAR)).toBe(1);
    expect(sum(byTrailer(w, FAR))).toBeCloseTo(loadsDay(w, FAR), 9);
  });
});

describe("5. the caps, the step and the opening", () => {
  /** A Dallas of `n` trucks counting 1 each, its opening long over, at the multiplier the caps left it. */
  function settled(n: number, days: number): World {
    const w = world(EACH);
    const c = company(w, "DAL");
    fleet(w, c, n);
    for (let d = 0; d <= days; d++) day(w, d);
    return w;
  }

  it("past its opening a big city moves at most the caps' share a day, and a small one by the step where that is more", () => {
    const w = settled(30, 31);
    const before = cityMult(w, DAL);
    const base = cityLoadsAtOne(w, DAL);
    fleet(w, w.companies[0]!, 300);
    day(w, 32);
    expect(cityMult(w, DAL)).toBeCloseTo(before * (1 + 1 / 30) > before + 1 / base ? before * (1 + 1 / 30) : before + 1 / base, 12);
    const small = settled(3, 31);
    const was = loadsDay(small, DAL);
    fleet(small, small.companies[0]!, 20);
    day(small, 32);
    expect(loadsDay(small, DAL) - was).toBeCloseTo(1, 9);
    day(small, 33);
    expect(loadsDay(small, DAL) - was).toBeCloseTo(2, 9);
    for (const t of small.trucks.slice(5)) t.status = "parked";
    day(small, 34);
    expect(loadsDay(small, DAL) - was).toBeCloseTo(1, 9);
  });

  it("with no step only the caps move it", () => {
    const w = world(local({ stepLoadsDay: 0 }, { "freight.workingTrucks.enabled": false }));
    const c = company(w, "DAL");
    fleet(w, c, 10);
    for (let d = 0; d <= 31; d++) day(w, d);
    const before = cityMult(w, DAL);
    fleet(w, c, 50);
    day(w, 32);
    expect(cityMult(w, DAL)).toBeCloseTo(before * (1 + 1 / 30), 12);
    for (const t of w.trucks) t.status = "parked";
    day(w, 33);
    expect(cityMult(w, DAL)).toBeCloseTo(before * (1 + 1 / 30) * (1 - 0.25 / 30), 12);
  });

  it("a city's opening runs from its first truck, not the world's first day: the wanted loads at once, every truck counting 1", () => {
    const w = world(ON);
    fleet(w, company(w, "DAL"), 2);
    for (let d = 0; d < 60; d++) day(w, d);
    expect(w.localFreight!.first[DAL]).toBe(0);
    expect(w.localFreight!.first[DEN]).toBeNull();
    // Dallas' trucks never hauled: after its opening they count nothing, and it stands at its floor.
    expect(loadsDay(w, DAL)).toBeCloseTo(cityFloorDay(w, DAL), 9);
    fleet(w, company(w, "DEN"), 12);
    day(w, 60);
    expect(w.localFreight!.first[DEN]).toBe(60);
    expect(loadsDay(w, DEN)).toBeCloseTo(followTarget(w, 60) * 12, 9);
    expect(localCities(w)![DEN]!.openingLeft).toBe(30);
    fleet(w, w.companies[1]!, 6);
    day(w, 61);
    expect(loadsDay(w, DEN)).toBeCloseTo(followTarget(w, 61) * 18, 9);
    for (let d = 62; d < 90; d++) day(w, d);
    expect(loadsDay(w, DEN)).toBeCloseTo(followTarget(w, 89) * 18, 9);
    // The day after its thirty: the trucks that never hauled count nothing, and the city falls at once.
    day(w, 90);
    expect(loadsDay(w, DEN)).toBeCloseTo(cityFloorDay(w, DEN), 9);
    expect(localCities(w)![DEN]!.openingLeft).toBe(0);
  });

  it("inside an opening a city that loses trucks comes down at the fall cap, and at once on the day after it", () => {
    const w = world(local({ stepLoadsDay: 0 }, { "freight.workingTrucks.enabled": false }));
    const trucks = fleet(w, company(w, "DAL"), 30);
    for (let d = 0; d < 5; d++) day(w, d);
    for (const t of trucks.slice(5)) t.status = "parked";
    let was = cityMult(w, DAL);
    for (let d = 5; d < 30; d++) {
      day(w, d);
      expect(cityMult(w, DAL)).toBeCloseTo(was * (1 - 0.25 / 30), 12);
      was = cityMult(w, DAL);
    }
    day(w, 30);
    expect(loadsDay(w, DAL)).toBeCloseTo(followTarget(w, 30) * 5, 9);
  });

  it("a city opens again with a new first truck after thirty days' ends in a row with none based there, not after twenty-nine", () => {
    for (const [none, opens] of [[29, false], [30, true]] as const) {
      const w = world(ON);
      const [t] = fleet(w, company(w, "DEN"), 1);
      for (let d = 0; d < 40; d++) day(w, d);
      t!.status = "parked";
      for (let d = 40; d < 40 + none; d++) day(w, d);
      expect(w.localFreight!.last[DEN]).toBe(39);
      t!.status = "idle";
      day(w, 40 + none);
      expect(w.localFreight!.first[DEN]).toBe(opens ? 40 + none : 0);
      expect(localCities(w)![DEN]!.openingLeft).toBe(opens ? 30 : 0);
    }
  });

  it("with openingDays 0 no city has an opening: no first day is kept, the weights count from the start and the fall cap always holds", () => {
    const w = world(local({ openingDays: 0, stepLoadsDay: 0 }, { "freight.workingTrucks.enabled": false }));
    const trucks = fleet(w, company(w, "DAL"), 30);
    for (let d = 0; d <= 40; d++) day(w, d);
    expect(w.localFreight!.first.every((x) => x === null)).toBe(true);
    expect(localCities(w)![DAL]!.openingLeft).toBe(0);
    for (const t of trucks.slice(5)) t.status = "parked";
    let was = cityMult(w, DAL);
    for (let d = 41; d < 45; d++) {
      day(w, d);
      expect(cityMult(w, DAL)).toBeCloseTo(was * (1 - 0.25 / 30), 12);
      was = cityMult(w, DAL);
    }
    const weights = world(local({ openingDays: 0 }));
    fleet(weights, company(weights, "DAL"), 4);
    sweepWorkingTrucks(weights, 40);
    expect(localCounts(weights, 40, new Array<number | null>(H).fill(40)).counted[DAL]).toBe(0); // none has hauled
  });

  it("a fraction of openingDays rounds to whole days, the day after them included", () => {
    const loads = (openingDays: number): number[] => {
      const w = world(local({ openingDays }));
      fleet(w, company(w, "DAL"), 30); // trucks that never haul: they count in the opening alone
      return Array.from({ length: 9 }, (_, d) => (day(w, d), loadsDay(w, DAL)));
    };
    const five = loads(5);
    expect(loads(4.5)).toEqual(five);
    expect(loads(5.4)).toEqual(five);
    expect(five[4]).toBeCloseTo(followTarget(world(ON), 4) * 30, 9);
    expect(five[5]).toBeCloseTo(cityFloorDay(world(ON), DAL), 9);
    expect(loads(-3)).toEqual(loads(0));
  });
});

describe("6. docks open in step", () => {
  it("a city's places have one fixed order, its own point first, then the largest by freight", () => {
    const w = world(ON);
    const { order, rank } = dockOrder(w);
    for (let m = 0; m < H; m++) {
      expect([...order[m]!].sort((a, b) => a - b)).toEqual([...net.economy.byMarket[m]!].sort((a, b) => a - b));
      expect(order[m]![0]).toBe(PLACE_OF_HUB[m]);
      order[m]!.forEach((p, i) => expect(rank[p]).toBe(i));
    }
    expect(dockOrder(world(ON, 99)).order).toBe(order);
    // The open places ship and receive more of Dallas' freight than the same number of its later ones.
    const eco = net.economy;
    const C = eco.production.length / eco.places.length;
    const made = (ps: number[]): number => sum(ps.map((p) => sum(eco.production.subarray(p * C, (p + 1) * C)) / sum(eco.marketProduction.subarray(DAL * C, (DAL + 1) * C)) + sum(eco.consumption.subarray(p * C, (p + 1) * C))));
    expect(made(order[DAL]!.slice(1, 50))).toBeGreaterThan(made(order[DAL]!.slice(50, 99)));
  });

  it("the share of places open is the multiplier's of the ceiling, at least the least, and more open as it grows", () => {
    const w = world(EACH);
    const n = net.economy.byMarket[DAL]!.length;
    const c = company(w, "DAL");
    let was = 0;
    for (const [d, add] of [[0, 5], [1, 10], [2, 60]] as const) {
      fleet(w, c, add);
      day(w, d);
      expect(openPlaceCount(w, DAL)).toBe(Math.ceil(n * cityMult(w, DAL) - 1e-9));
      expect(openPlaceCount(w, DAL)).toBeGreaterThan(was);
      was = openPlaceCount(w, DAL);
      expect(openPlaces(w, DAL)).toEqual(dockOrder(w).order[DAL]!.slice(0, was));
      expect(net.economy.byMarket[DAL]!.filter((p) => placeOpen(w, p))).toHaveLength(was);
    }
    expect(was).toBe(n);
    expect(openPlaceCount(world(local({ leastPlaces: 20 })), FAR)).toBe(Math.min(20, net.economy.byMarket[FAR]!.length));
  });

  it("NPC loads run between open places, on commodities both ends' open places trade", () => {
    const w = world(ON);
    fleet(w, company(w, "DAL"), 10);
    day(w, 0);
    const loads: Load[] = [];
    for (let r = 0; r < 12; r++) loads.push(...generateRoundFreight(w).loads);
    expect(loads.length).toBeGreaterThan(100);
    for (const l of loads) {
      expect(placeOpen(w, l.originPlace)).toBe(true);
      expect(placeOpen(w, l.destPlace)).toBe(true);
      expect(net.economy.places[l.originPlace]!.market).toBe(l.origin);
      expect(net.economy.places[l.destPlace]!.market).toBe(l.dest);
    }
    const mix = openMix(w, DAL, DEN, "van", 5);
    expect(mix.length).toBeGreaterThan(0);
    for (const { commodity } of mix) {
      expect(openShippers(w, DAL, commodity, 5).length).toBeGreaterThan(0);
      expect(openReceivers(w, DEN, commodity).length).toBeGreaterThan(0);
    }
  });

  it("a commodity open shippers make and only shut places receive is not in the mix", () => {
    // Every city at one open place, its own point; Denver's own point receives none of one commodity, and its others still do.
    const cfg = local({ floorLoadsDay: 0, leastPlaces: 1 });
    const c = openMix(world(cfg), DAL, DEN, "van", 5)[0]!.commodity;
    const consumption = net.economy.consumption.slice();
    consumption[PLACE_OF_HUB[DEN]! * COMMODITY_COUNT + c] = 0;
    const w = createWorld({ cfg, net: { ...net, economy: { ...net.economy, consumption } }, feeds: neutralFeeds, seed: 7 });
    expect(openPlaces(w, DEN)).toEqual([PLACE_OF_HUB[DEN]]);
    expect(net.economy.byMarket[DEN]!.some((x) => consumption[x * COMMODITY_COUNT + c]! > 0)).toBe(true);
    expect(openShippers(w, DAL, c, 5).length).toBeGreaterThan(0);
    const mix = openMix(w, DAL, DEN, "van", 5).map((x) => x.commodity);
    expect(mix).toEqual(openMix(world(cfg), DAL, DEN, "van", 5).map((x) => x.commodity).filter((x) => x !== c));
    expect(openMix(w, DAL, FAR, "van", 5).map((x) => x.commodity)).toContain(c);
  });

  /** Carriers based in Dallas whose trucks stand in Denver, so Dallas is at its floor with few places open; contracts off the sales reps' book. */
  const carriers = (on = net): World => {
    const cfg = local({ homeShare: 0 }, { "freight.workingTrucks.enabled": false, "contracts.direct.enabled": false });
    const w = createWorld({ cfg, net: on, feeds: neutralFeeds, seed: 7 });
    for (let k = 0; k < 14; k++) for (const t of fleet(w, company(w, "DAL", `Fleet ${k}`), 3)) t.hub = DEN;
    for (let d = 0; d < 7; d++) day(w, d);
    return w;
  };

  it("a new contract offer runs between open places, where few of the origin's are", () => {
    const w = carriers();
    expect(openPlaceCount(w, DAL)).toBeLessThan(0.2 * net.economy.byMarket[DAL]!.length);
    for (let k = 0; k < 10; k++) weeklyContracts(w);
    const offers = w.contracts.filter((c) => c.status === "offered" && c.origin === DAL);
    expect(offers.length).toBeGreaterThan(8);
    expect(offers.some((c) => c.originPlace !== PLACE_OF_HUB[DAL])).toBe(true);
    for (const c of offers) {
      expect(placeOpen(w, c.originPlace)).toBe(true);
      expect(placeOpen(w, c.destPlace)).toBe(true);
    }
  });

  /** Eight active contracts whose term ends today, by `kinds` in turn: 0, both ends open; 1, the origin's shut; 2, the destination's; 3, both. */
  const lanes = (w: World, kinds = [0, 1, 2, 3]): Contract[] => {
    for (let k = 0; k < 10; k++) weeklyContracts(w);
    const offers = w.contracts.filter((c) => c.status === "offered" && c.origin === DAL).slice(0, 8);
    const last = (i: number): number => dockOrder(w).order[i]!.at(-1)!;
    w.contracts = [...offers];
    offers.forEach((c, k) => {
      const kind = kinds[k % kinds.length]!;
      if (kind === 1 || kind === 3) c.originPlace = last(c.origin);
      if (kind >= 2) c.destPlace = last(c.dest);
      c.status = "active";
      c.startDay = 0;
      c.endDay = dayOf(w.t, w.cfg);
    });
    return offers;
  };
  const keptEnds = (w: World, was: Contract, now: Contract): void => {
    expect([now.origin, now.dest, now.equipment]).toEqual([was.origin, was.dest, was.equipment]);
    expect([placeOpen(w, now.originPlace), placeOpen(w, now.destPlace)]).toEqual([true, true]);
    expect([net.economy.places[now.originPlace]!.market, net.economy.places[now.destPlace]!.market]).toEqual([was.origin, was.dest]);
    if (placeOpen(w, was.originPlace)) expect(now.originPlace).toBe(was.originPlace);
    if (placeOpen(w, was.destPlace)) expect(now.destPlace).toBe(was.destPlace);
  };

  it("a contract keeps its two places for its term; a renewal's offer keeps the open ones and draws again one that is not", () => {
    const w = carriers();
    const old = lanes(w);
    expect(old).toHaveLength(8);
    const ends = old.map((c) => [c.originPlace, c.destPlace]);
    for (const c of old) c.endDay += 7;
    weeklyContracts(w);
    expect(old.map((c) => [c.status, c.originPlace, c.destPlace])).toEqual(ends.map(([o, d]) => ["active", o, d]));
    for (const c of old) c.endDay -= 7;
    const n = w.contracts.length;
    weeklyContracts(w);
    const renewed = w.contracts.slice(n, n + old.length); // a term's end offers its renewal before any new lane
    expect(renewed.map((c) => c.carrierId)).toEqual(old.map((c) => c.carrierId));
    renewed.forEach((c, k) => keptEnds(w, old[k]!, c));
    expect(old.map((c) => [c.originPlace, c.destPlace])).toEqual(ends);
  });

  it("a shipper drawn again ships a commodity the receiver that stays receives", () => {
    const consumption = net.economy.consumption.slice();
    const production = net.economy.production.slice();
    const w = carriers({ ...net, economy: { ...net.economy, consumption, production } });
    const old = lanes(w, [1]);
    expect(old.every((c) => c.equipment === "van")).toBe(true);
    // The receivers that stay are left with one commodity, and one open place in Dallas ships it.
    const only = openMix(w, DAL, old[0]!.dest, "van", 0)[0]!.commodity;
    const shipper = openShippers(w, DAL, only, 0).at(-1)!.place;
    for (const c of old) for (let k = 0; k < COMMODITY_COUNT; k++) consumption[c.destPlace * COMMODITY_COUNT + k] = k === only ? 1 : 0;
    for (const x of openPlaces(w, DAL)) if (x !== shipper) production[x * COMMODITY_COUNT + only] = 0;
    const n = w.contracts.length;
    weeklyContracts(w);
    expect(w.contracts.slice(n, n + old.length).map((c) => [c.originPlace, c.destPlace])).toEqual(old.map((c) => [shipper, c.destPlace]));
  });

  it("a receiver drawn again receives a commodity the shipper that stays ships", () => {
    const consumption = net.economy.consumption.slice();
    const production = net.economy.production.slice();
    const w = carriers({ ...net, economy: { ...net.economy, consumption, production } });
    const old = lanes(w, [2]);
    expect(old.every((c) => c.equipment === "van")).toBe(true);
    // The shippers that stay are left with one commodity, the lightest in the lane's mix, and one open place at each
    // destination receives it: a commodity drawn from the whole mix would send some of the eight to another place.
    const only = openMix(w, DAL, old[0]!.dest, "van", 0).at(-1)!.commodity;
    const ends = new Map(old.map((c) => [c.dest, openReceivers(w, c.dest, only).at(-1)?.place]));
    for (const c of old) for (let k = 0; k < COMMODITY_COUNT; k++) production[c.originPlace * COMMODITY_COUNT + k] = k === only ? 1 : 0;
    for (const [dest, one] of ends) for (const x of openPlaces(w, dest)) consumption[x * COMMODITY_COUNT + only] = x === (one ?? PLACE_OF_HUB[dest]) ? 1 : 0;
    const n = w.contracts.length;
    weeklyContracts(w);
    expect(w.contracts.slice(n, n + old.length).map((c) => [c.originPlace, c.destPlace])).toEqual(old.map((c) => [c.originPlace, ends.get(c.dest) ?? PLACE_OF_HUB[c.dest]]));
  });

  it("a closed company's lane offered to another carrier keeps the open places and draws again one that is not", () => {
    const w = carriers();
    const old = lanes(w);
    const from = w.companies.find((c) => c.name === "Fleet 0")!;
    for (const c of old) c.carrierId = from.id;
    w.contracts.forEach((c) => (c.loadsPerWeek = 1));
    const again = repostContracts(w, from);
    expect(again).toHaveLength(8);
    again.forEach((c, k) => keptEnds(w, old[k]!, c));
  });

  it("with the switch off a renewal's offer keeps its places, wherever they are", () => {
    const w = world(applyLevers(LIVE, { "freight.workingTrucks.enabled": false, "contracts.direct.enabled": false } as never));
    for (let k = 0; k < 14; k++) fleet(w, company(w, "DAL", `Fleet ${k}`), 3);
    for (let d = 0; d < 7; d++) day(w, d);
    const old = lanes(w);
    const n = w.contracts.length;
    weeklyContracts(w);
    expect(w.contracts.slice(n, n + old.length).map((c) => [c.originPlace, c.destPlace])).toEqual(old.map((c) => [c.originPlace, c.destPlace]));
  });
});

describe("7. the rates read the designed level whatever the city's volume", () => {
  /** The mean load-to-truck ratio near a city over many rounds, the board cleared after each. */
  function ratios(w: World, i: number, rounds = 60): number {
    let s = 0;
    for (let r = 0; r < rounds; r++) {
      w.loads.clear();
      generateRoundFreight(w);
      s += w.lastRatioEq[planIndex(i, 0)]!;
    }
    return s / rounds;
  }
  /** A city with no other within the ratio's radius. */
  const alone = [...net.hubs.keys()].find((i) => net.nearby[i]!.length === 1 && net.hubs[i]!.weight < 1.3)!;
  /** The fleet's trucks busy elsewhere, so no idle truck stands in the city. */
  const lit = (n: number): World => {
    const w = world(EACH);
    for (const t of fleet(w, company(w, net.hubs[alone]!.id), n)) {
      t.status = "repair";
      t.hub = alone;
    }
    day(w, 0);
    return w;
  };

  it("the capacity takes the city's own multiplier, and the ratio is the same dark, lit or full", () => {
    const dark = lit(0);
    const some = lit(5);
    const full = lit(200);
    expect(loadsDay(some, alone)).toBeGreaterThan(2 * loadsDay(dark, alone));
    expect(cityMult(full, alone)).toBe(1);
    expect(npcCapacityScale(some, "van", alone) / npcCapacityScale(dark, "van", alone)).toBeCloseTo(cityMult(some, alone, "van") / cityMult(dark, alone, "van"), 9);
    const h = net.hubs[alone]!;
    const plan = (w: World): number => planFreight(w, 1).npcExpected[planIndex(alone, 0)]!;
    const cap = (w: World): number => LIVE.npc.trucksPerHubWeight * h.weight * LIVE.freight.equipmentShare.van * npcCapacityScale(w, "van", alone);
    const designed = plan(full) / cap(full);
    for (const w of [dark, some]) expect(plan(w) / cap(w)).toBeCloseTo(designed, 9);
    for (const w of [dark, some, full]) expect(ratios(w, alone) / designed).toBeCloseTo(1, 1);
  });

  it("an idle truck near a small city moves its ratio by the steady trucks' share, and the lean fades in a big one", () => {
    const w = world(ON);
    const designed = { loads: 0.9, cap: 1 };
    expect(cityRatio(w, 0.9, 1, designed)).toBeCloseTo(0.9, 12);
    expect(cityRatio(w, 0.9, 2, designed)).toBeCloseTo((0.9 + 5 * 0.9) / 7, 12);
    expect(cityRatio(w, 900, 2000, { loads: 900, cap: 1000 })).toBeCloseTo(0.45, 2);
    expect(cityRatio(world(local({ steadyTrucks: 0 })), 0.9, 2, designed)).toBeCloseTo(0.45, 12);
    expect(cityRatio(w, 3, 0, { loads: 0, cap: 0 })).toBe(3);
  });

  it("open loads left at a dark city are not a shortage of trucks: they count by the part of its loads its trucks call for", () => {
    const w = world(EACH);
    fleet(w, company(w, "DAL"), 10);
    day(w, 0);
    expect(cityStockPart(w, DAL)).toBeCloseTo(1, 9);
    expect(cityStockPart(w, FAR)).toBe(0);
    expect(cityStockPart(world(local({ stock: "all" })), FAR)).toBe(1);
    const none = world(local({ stock: "none" }, { "freight.workingTrucks.enabled": false }));
    fleet(none, company(none, "DAL"), 10);
    day(none, 0);
    expect(cityStockPart(none, DAL)).toBe(0);
    // Thirty rounds nobody hauled, still near the designed ratio.
    const x = lit(0);
    for (let r = 0; r < 30; r++) generateRoundFreight(x);
    const cap = LIVE.npc.trucksPerHubWeight * net.hubs[alone]!.weight * LIVE.freight.equipmentShare.van * npcCapacityScale(x, "van", alone);
    const designed = planFreight(x, 1).npcExpected[planIndex(alone, 0)]! / cap;
    expect(Math.abs(x.lastRatioEq[planIndex(alone, 0)]! / designed - 1)).toBeLessThan(0.35);
  });

  it("an open load counts by the part called for where it is picked up, not where it delivers", () => {
    /** The van ratios near Dallas and Fargo in a world with sixty open loads left on one lane; the same draws in each. */
    const ratios = (from: number, to: number): number[] => {
      const w = world(EACH);
      fleet(w, company(w, "DAL"), 10).forEach((t) => (t.status = "repair"));
      day(w, 0);
      const one = generateRoundFreight(world(EACH)).loads.find((l) => l.equipment === "van")!;
      if (from >= 0) for (let k = 0; k < 60; k++) w.loads.set(900_000 + k, { ...one, id: 900_000 + k, origin: from, dest: to, status: "open", readyT: undefined });
      generateRoundFreight(w);
      return [w.lastRatioEq[planIndex(DAL, 0)]!, w.lastRatioEq[planIndex(FAR, 0)]!];
    };
    const [dal, far] = ratios(-1, -1);
    expect(ratios(FAR, DAL)).toEqual([dal, far]); // none of Fargo's loads is called for
    const out = ratios(DAL, FAR);
    expect(out[0]).toBeGreaterThan(dal!);
    expect(out[1]).toBe(far);
  });

  it("the ratio of all the trailers together leans on the designed one as each trailer's does", () => {
    const w = world(local({ steadyTrucks: 1e6 }, { "freight.workingTrucks.enabled": false }));
    fleet(w, company(w, "DAL"), 10);
    day(w, 0);
    const plan = planFreight(w, dayOf(w.t, w.cfg)).npcExpected;
    generateRoundFreight(w);
    for (let i = 0; i < H; i++) {
      let loads = 0;
      let cap = 0;
      for (const j of net.nearby[i]!) {
        TRAILERS.forEach((eq, e) => {
          loads += plan[planIndex(j, e)]!;
          cap += LIVE.npc.trucksPerHubWeight * net.hubs[j]!.weight * LIVE.freight.equipmentShare[eq] * npcCapacityScale(w, eq, j);
        });
      }
      expect(w.lastRatio[i]).toBeCloseTo(Math.max(LIVE.rates.ratioClamp[0], loads / cap), 3);
    }
  });
});

describe("the expected wait", () => {
  /** The new loads of each trailer expected near each hub in the round to come: NPC and facility loads, within the nearby radius. */
  const near = (w: World): number[][] => {
    const plan = planFreight(w, dayOf(w.t, w.cfg));
    const at = Array.from(plan.npcExpected);
    w.facilities.forEach((f, k) => (at[planIndex(f.hub, TRAILERS.indexOf(f.equipment))]! += plan.facilityExpected[k]!));
    return net.hubs.map((_, i) => TRAILERS.map((_, e) => sum(net.nearby[i]!.map((j) => at[planIndex(j, e)]!))));
  };
  /** One over the ratio a company sees at a hub, less one, in rounds: the wait with the switch off. */
  const byRatio = (w: World, i: number, e: number, part: number): number => Math.max(0, 1 / Math.max(0.02, w.reloadIndex[planIndex(i, e)]! * part) - 1);
  const rounds = LIVE.time.boardRoundHours.length;
  const most = LIVE.bookNow.desperation.maxWaitDays;

  it("is at least the time between the trailer's new loads near the city, a visitor's between those not held for local carriers", () => {
    const w = world(SET);
    const c = company(w, "FAR");
    fleet(w, c, 2);
    day(w, 0);
    w.facilities.push({ id: 1, type: "warehouse", lockedBasisFd: 0, ownerId: c.id, hub: FAR, equipment: "van", boughtDay: 0, netFd: 0 } as World["facilities"][number]);
    const n = near(w);
    expect(n[FAR]![0]).toBeGreaterThan(planFreight(w, 1).npcExpected[planIndex(FAR, 0)]!);
    generateRoundFreight(w);
    let raised = 0;
    for (let i = 0; i < H; i++) {
      TRAILERS.forEach((eq, e) => {
        for (const who of [null, c]) {
          const part = who && isLocal(w, who, i) ? 1 : 1 - localShare(w, i, eq);
          const between = 1 / (n[i]![e]! * part);
          expect(expectedWaitDays(w, i, eq, who)).toBeCloseTo(Math.min(most, Math.max(byRatio(w, i, e, part), between) / rounds), 9);
          if (between > byRatio(w, i, e, part)) raised++;
        }
      });
    }
    expect(raised).toBeGreaterThan(H);
    expect(isLocal(w, c, FAR)).toBe(true);
  });

  it("is the longest one where no load of the trailer is expected, and the ratio's alone before the first round and with the switch off", () => {
    const w = world(local({ floorLoadsDay: 0 }));
    expect(expectedWaitDays(w, FAR, "van", null)).toBe(Math.min(most, byRatio(w, FAR, 0, 1 - localShare(w, FAR, "van")) / rounds));
    generateRoundFreight(w);
    expect(expectedWaitDays(w, FAR, "van", null)).toBe(most);
    const off = world(LIVE);
    day(off, 0);
    for (let r = 0; r < 4; r++) generateRoundFreight(off);
    for (let i = 0; i < H; i++) TRAILERS.forEach((eq, e) => expect(expectedWaitDays(off, i, eq, null)).toBe(Math.min(most, byRatio(off, i, e, 1 - localShare(off, i, eq)) / rounds)));
  });
});

describe("tenders to brokers", () => {
  /** The share of each city's new NPC loads a broker with room for all of them holds, over many rounds; before the first day's end with `ended` false. */
  const tendered = (cfg: EconomyConfig, rounds = 400, ended = true): { share: number[]; w: World } => {
    const w = world(applyLevers(cfg, { "token.payment.factoring.contract.enabled": false } as never));
    formCompany(w, { name: "Broker", role: "broker", homeHubId: "DEN", strategy: "test", orders: [], freePath: false }).orders = [{ kind: "broker", marginPct: 0.1, maxOpenLoads: 1e9 }];
    fleet(w, company(w, "DAL"), 20).forEach((t) => (t.status = "repair"));
    fleet(w, company(w, "FAR"), 60).forEach((t) => (t.status = "repair"));
    if (ended) day(w, 0);
    const all = new Array<number>(H).fill(0);
    const held = new Array<number>(H).fill(0);
    for (let r = 0; r < rounds; r++) {
      w.loads.clear();
      for (const l of generateRoundFreight(w).loads) {
        all[l.origin]!++;
        if (l.brokerId !== null) held[l.origin]!++;
      }
    }
    return { share: all.map((n, i) => (n > 0 ? held[i]! / n : 0)), w };
  };

  it("shippers tender by the part of the city's loads its trucks call for, twice over: none in a city with no truck, the config's share where they call for all", () => {
    const k = LIVE.freight.npcBrokerOnlyShare;
    const { share, w } = tendered(SET_EACH);
    const c = cityCalled(w, DAL);
    expect(c).toBeGreaterThan(0.4);
    expect(c).toBeLessThan(0.8);
    expect(cityBrokered(w, DAL)).toBeCloseTo(c * c, 12);
    expect(Math.abs(share[DAL]! - k * c * c)).toBeLessThan(0.02);
    expect(cityCalled(w, FAR)).toBe(1);
    expect(Math.abs(share[FAR]! - k)).toBeLessThan(0.04);
    expect(share[DEN]).toBe(0);
  });

  it("before a world's first day has ended no city's trucks are counted, and none tenders, whatever trucks it has", () => {
    const { share, w } = tendered(SET_EACH, 60, false);
    expect(w.localFreight).toBeUndefined();
    for (let i = 0; i < H; i++) expect([cityCalled(w, i), cityBrokered(w, i), share[i]]).toEqual([0, 0, 0]);
    // The day's end counts them, and the same world tenders.
    day(w, 0);
    expect(cityBrokered(w, FAR)).toBe(1);
  });

  it("with the switch off they tender the config's share in every open city", () => {
    const { share, w } = tendered(applyLevers(LIVE, { "freight.workingTrucks.enabled": false } as never));
    for (const i of openHubs(w)) expect(Math.abs(share[i]! - LIVE.freight.npcBrokerOnlyShare)).toBeLessThan(0.04);
  });
});

describe("the page's reader", () => {
  it("gives each city its companies, trucks, loads a day and open places", () => {
    const w = world(EACH);
    fleet(w, company(w, "DAL", "One"), 3);
    fleet(w, company(w, "DAL", "Two"), 1);
    day(w, 0);
    const c = localCities(w)!;
    expect(c).toHaveLength(H);
    expect(c[DAL]).toEqual({
      hub: DAL,
      companies: 2,
      trucksBased: 4,
      counted: 4,
      mult: cityMult(w, DAL),
      loadsDay: loadsDay(w, DAL),
      floorDay: expect.closeTo(cityFloorDay(w, DAL), 9),
      ceilingDay: cityLoadsAtOne(w, DAL),
      placesOpen: openPlaceCount(w, DAL),
      places: net.economy.byMarket[DAL]!.length,
      openingLeft: 30,
    });
    expect(c[FAR]).toMatchObject({ companies: 0, trucksBased: 0, counted: 0, openingLeft: 0 });
    expect(hubOpen(w, FAR)).toBe(true);
  });
});

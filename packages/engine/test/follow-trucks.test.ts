import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, dsin, hubs, neutralFeeds } from "@lanes/data";
import { botState, chooseFacility, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import {
  acceptOffer,
  addTruck,
  applyAction,
  bestExitHub,
  closedHubRefusal,
  companyAccount,
  countedTrucks,
  createWorld,
  dailyFollowTrucks,
  dailyOpenMap,
  decodeWorld,
  dispatchRecordOf,
  encodeWorld,
  facilityOutlook,
  followCounted,
  followFactor,
  followOpening,
  followOpeningDays,
  followPhase,
  followTarget,
  formCompany,
  hubMiles,
  hubOpen,
  loadsAtOne,
  mapTrucksPerHub,
  noteHaul,
  openDestWeights,
  openHubs,
  placeOfHub,
  planFreight,
  planIndex,
  runBoardRound,
  seatDriver,
  siteHub,
  stepHour,
  sweepWorkingTrucks,
  weeklyContracts,
  type Company,
  type Contract,
  type World,
} from "@lanes/engine";

/**
 * NPC shippers post in step with the trucks at work (freight.followTrucks; followTrucks.ts) and the map opens city by city
 * (freight.openMap; openMap.ts). With both switches off, every hub is open, the factor is 1 and nothing is written.
 */
/**
 * The live set with these rules off, so each test turns on the ones it reads: the world of the game's companies, as the live
 * levers ran before 2026-12-23 (game-run-world.ts), so a rule's sizes are the base config's.
 */
const LIVE = applyLevers(gameRunWorld(), {
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.openMap.enabled": false,
});
const net = buildNetwork(hubs, LIVE);
/** Room for big fleets in one company (no stake or yard needed), so a test can set the truck count it wants. */
const ROOM = applyLevers(LIVE, { "token.staking.enabled": false, "token.catalogue.enabled": false, "company.maxTrucks": 10_000 });
const FOLLOW = applyLevers(ROOM, { "freight.followTrucks.enabled": true });
const MAP = applyLevers(ROOM, { "freight.openMap.enabled": true });
const BOTH = applyLevers(ROOM, { "freight.followTrucks.enabled": true, "freight.openMap.enabled": true });
const ALL = applyLevers(BOTH, { "freight.workingTrucks.enabled": true });
const F = LIVE.freight.followTrucks;
const M = LIVE.freight.openMap;
const DAY = LIVE.time.gameMinutesPerDay;
const H = net.hubs.length;
const idx = (id: string) => net.hubs.findIndex((h) => h.id === id);

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
function company(w: World, name: string, human = true, home = "DAL"): Company {
  return formCompany(w, { name, role: "carrier", homeHubId: home, strategy: human ? "test" : "oo:test", orders: [], freePath: false, human });
}
/** `n` vans for a company. */
function fleet(w: World, c: Company, n: number): void {
  for (let i = 0; i < n; i++) addTruck(w, c, "owned", "workhorse", "van");
}
/** The rules' daily step on `day`, at the day's last minute, as step.ts runs them. */
function day(w: World, d: number): void {
  w.t = (d + 1) * DAY - 1;
  sweepWorkingTrucks(w, d);
  dailyOpenMap(w, d);
  dailyFollowTrucks(w, d);
}

describe("the config", () => {
  it("both rules are off in the base config, with their settings", () => {
    expect(economyConfig.freight.followTrucks).toEqual({ enabled: false, perTruckDay: 1.2, band: [0.55, 1.25], cycleAmp: 0.3, cycleDays: 180, minLoadsDay: 40, growthCapPerMonth: 0.25, fallCapPerMonth: 0.25, opening: { enabled: false, days: 30, idleAfterDays: 0 }, byTrailer: { enabled: false, standingShare: 0.05 }, capacityFollows: false });
    expect(economyConfig.freight.openMap).toEqual({ enabled: false, start: ["DAL", "HOU", "MEM", "ATL"], trucksPerHub: 25, windowDays: 28 });
  });

  it("the map's start names hubs only, at least one of them a starter, so a world can be joined and can open", () => {
    const ids = new Set(net.hubs.map((h) => h.id));
    for (const id of M.start) expect(ids.has(id), id).toBe(true);
    expect(M.start.some((id) => net.starterIdx.includes(idx(id)))).toBe(true);
  });
});

describe("freight follows the trucks", () => {
  it("the target is perTruckDay swung by the cycle, inside the band, and repeats every cycleDays", () => {
    const w = world(FOLLOW, 11);
    const phase = followPhase(w.seed);
    let clipped = 0;
    let free = 0;
    for (let d = 0; d < F.cycleDays; d++) {
      const x = followTarget(w, d);
      const raw = F.perTruckDay * (1 + F.cycleAmp * dsin((2 * Math.PI * d) / F.cycleDays + phase));
      expect(x).toBeGreaterThanOrEqual(F.band[0]);
      expect(x).toBeLessThanOrEqual(F.band[1]);
      if (raw > F.band[1]) {
        expect(x).toBe(F.band[1]);
        clipped++;
      } else {
        expect(x).toBe(raw);
        free++;
      }
      expect(followTarget(w, d + F.cycleDays)).toBeCloseTo(x, 9);
    }
    // At 1.2 a truck a day, 30% either side: the peak is held at the band's top, the trough (0.84) is inside it.
    expect(clipped).toBeGreaterThan(0);
    expect(free).toBeGreaterThan(0);
    expect(Math.min(...Array.from({ length: F.cycleDays }, (_, d) => followTarget(w, d)))).toBeCloseTo(F.perTruckDay * (1 - F.cycleAmp), 3);
  });

  it("the cycle's phase comes from the seed", () => {
    expect(followPhase(7)).not.toBe(followPhase(8));
    expect(followPhase(7)).toBe(followPhase(7));
    for (const s of [0, 1, 7, 2101, 4_000_000_000]) {
      expect(followPhase(s)).toBeGreaterThanOrEqual(0);
      expect(followPhase(s)).toBeLessThan(2 * Math.PI);
    }
  });

  it("the first day takes the wanted multiplier at once: the target's loads for the counted trucks over the loads at 1", () => {
    const w = world(FOLLOW);
    fleet(w, company(w, "Alder"), 200);
    day(w, 0);
    const s = w.freightFollow!;
    expect(s.counted).toBe(200);
    expect(s.base).toBe(loadsAtOne(w));
    expect(s.target).toBe(followTarget(w, 0));
    expect(s.mult).toBeCloseTo((s.target * 200) / s.base, 12);
    expect(s.mult * s.base).toBeGreaterThan(F.minLoadsDay);
  });

  it("never under minLoadsDay loads a day: with no trucks at all the multiplier is the floor", () => {
    const w = world(FOLLOW);
    day(w, 0);
    expect(w.freightFollow!.counted).toBe(0);
    expect(w.freightFollow!.mult * w.freightFollow!.base).toBeCloseTo(F.minLoadsDay, 9);
  });

  it("moves at most growthCapPerMonth up and fallCapPerMonth down a month, a day's share a day, to the floor", () => {
    const w = world(FOLLOW);
    const c = company(w, "Birch");
    fleet(w, c, 100);
    day(w, 0);
    const m0 = w.freightFollow!.mult;
    fleet(w, c, 150); // two and a half times the trucks: the wanted multiplier is far above
    const dpm = LIVE.time.daysPerMonth;
    let m = m0;
    for (let d = 1; d <= 10; d++) {
      day(w, d);
      m *= 1 + F.growthCapPerMonth / dpm;
      expect(w.freightFollow!.mult).toBeCloseTo(m, 12);
    }
    // A month of the cap is a quarter more, not ten times.
    expect(w.freightFollow!.mult / m0).toBeLessThan(1 + F.growthCapPerMonth / 2);
    for (const t of w.trucks) t.status = "retired"; // none counted: the wanted multiplier is 0
    for (let d = 11; d <= 20; d++) {
      day(w, d);
      m *= 1 - F.fallCapPerMonth / dpm;
      expect(w.freightFollow!.mult).toBeCloseTo(m, 12);
    }
    for (let d = 21; d < 2000 && w.freightFollow!.mult * w.freightFollow!.base > F.minLoadsDay + 1e-9; d++) day(w, d);
    expect(w.freightFollow!.mult * w.freightFollow!.base).toBeCloseTo(F.minLoadsDay, 9);
  });

  it("NPC shippers' expected loads at each hub are the plain ones times the multiplier", () => {
    const off = world(ROOM);
    const on = world(FOLLOW);
    fleet(on, company(on, "Dogwood"), 150);
    day(on, 0);
    const mult = on.freightFollow!.mult;
    expect(mult).not.toBe(1);
    const a = planFreight(off, 1).npcExpected;
    const b = planFreight(on, 1).npcExpected;
    for (let k = 0; k < a.length; k++) expect(b[k]).toBeCloseTo(a[k]! * mult, 9);
    for (let i = 0; i < H; i++) expect(followFactor(on, i)).toBe(mult);
  });

  it("counts every company truck in service by its working weight: people's and the game's alike, none retired, parked, listed or of no company", () => {
    const w = world(ALL);
    const person = company(w, "Elm", true, "DAL");
    const standIn = company(w, "Fir", false, "HOU");
    fleet(w, person, 3);
    fleet(w, standIn, 3);
    expect(countedTrucks(w)).toBe(6); // no weights yet: each counts 1
    const [a, b, c] = w.trucksByCompany.get(person.id)!;
    const [d, e] = w.trucksByCompany.get(standIn.id)!;
    a!.loadId = 1; // a load in hand: 1
    d!.loadId = 2;
    b!.status = "parked";
    e!.status = "listed";
    c!.status = "retired";
    const npc = addTruck(w, person, "owned", "workhorse", "van");
    npc.companyId = 0;
    day(w, 0);
    // a and d count 1; the standIn's third truck has delivered nothing (0); the rest are out of service or of no company.
    expect(countedTrucks(w)).toBe(2);
    expect(w.freightFollow!.counted).toBe(2);
  });

  it("with the switch off, writes nothing and the factor is 1", () => {
    const w = world(ROOM);
    fleet(w, company(w, "Gum"), 50);
    day(w, 0);
    expect(w.freightFollow).toBeUndefined();
    expect(w.openMap).toBeUndefined();
    for (let i = 0; i < H; i++) expect(followFactor(w, i)).toBe(1);
  });
});

describe("a new world's opening (freight.followTrucks.opening)", () => {
  const OPEN = applyLevers(ALL, { "freight.followTrucks.opening.enabled": true });
  const N = OPEN.freight.followTrucks.opening!.days;
  const dpm = LIVE.time.daysPerMonth;
  /** `n` vans that have hauled nothing yet, and `k` that each delivered a full bar of loaded miles today. */
  function trucks(w: World, n: number, k = 0): Company {
    const c = company(w, "Opening");
    fleet(w, c, n + k);
    const all = w.trucksByCompany.get(c.id)!;
    for (const t of all.slice(n)) noteHaul(w, t, ALL.freight.workingTrucks.barMiles);
    return c;
  }

  it("is off in the base config and on in the live levers since 2026-12-23, lasts workingTrucks.days, and is set by its path", () => {
    expect(economyConfig.freight.followTrucks.opening).toEqual({ enabled: false, days: economyConfig.freight.workingTrucks.days, idleAfterDays: 0 });
    expect(withLiveLevers().freight.followTrucks.opening?.enabled).toBe(true);
    expect(followOpeningDays(world(ALL))).toBe(0);
    expect(followOpeningDays(world(OPEN))).toBe(N);
    // With the multiplier itself off the opening is too.
    expect(followOpeningDays(world(applyLevers(OPEN, { "freight.followTrucks.enabled": false })))).toBe(0);
    expect([followOpening(world(OPEN), 0), followOpening(world(OPEN), N - 2), followOpening(world(OPEN), N - 1)]).toEqual([true, true, false]);
  });

  it("each opening day counts every company truck in service as 1 from its first day, where the working weights count 0", () => {
    for (const on of [false, true]) {
      const w = world(on ? OPEN : ALL);
      const c = trucks(w, 60);
      const [a, b] = w.trucksByCompany.get(c.id)!;
      a!.status = "parked";
      b!.status = "retired";
      const npc = addTruck(w, c, "owned", "workhorse", "van");
      npc.companyId = 0;
      day(w, 0);
      expect(countedTrucks(w)).toBe(0); // the working weights: nothing hauled yet
      expect(w.freightFollow!.counted).toBe(on ? 58 : 0);
      expect(followCounted(w, 0)).toBe(on ? 58 : 0);
      const s = w.freightFollow!;
      // Off: the floor, minLoadsDay a day; on: the wanted multiplier for 58 trucks.
      expect(s.mult).toBeCloseTo(on ? (s.target * 58) / s.base : F.minLoadsDay / s.base, 12);
    }
  });

  it("climbs to the wanted multiplier at once while the opening runs; the fall cap still holds it", () => {
    const w = world(OPEN);
    const c = trucks(w, 100);
    day(w, 0);
    const m0 = w.freightFollow!.mult;
    fleet(w, c, 150); // two and a half times the trucks: no growth cap
    day(w, 1);
    const s = w.freightFollow!;
    expect(s.counted).toBe(250);
    expect(s.mult).toBeCloseTo((s.target * 250) / s.base, 12);
    expect(s.mult / m0).toBeGreaterThan(2);
    for (const t of w.trucksByCompany.get(c.id)!.slice(0, 200)) t.status = "retired"; // four fifths gone: the fall cap
    day(w, 2);
    expect(w.freightFollow!.mult).toBeCloseTo(s.mult * (1 - F.fallCapPerMonth / dpm), 12);
  });

  it("on the first day after it the count is the working weights and the multiplier falls at once to the wanted one; then the caps hold it", () => {
    for (const on of [false, true]) {
      const w = world(on ? OPEN : ALL);
      const c = trucks(w, 100, 50); // 100 that never haul, 50 that do
      const hauled = w.trucksByCompany.get(c.id)!.slice(100);
      for (let d = 0; d < N - 1; d++) {
        for (const t of hauled) noteHaul(w, t, ALL.freight.workingTrucks.barMiles);
        day(w, d);
      }
      const last = w.freightFollow!.mult;
      expect(w.freightFollow!.counted).toBe(on ? 150 : 50);
      for (const t of hauled) noteHaul(w, t, ALL.freight.workingTrucks.barMiles);
      day(w, N - 1);
      const s = w.freightFollow!;
      expect(s.counted).toBe(50);
      const wanted = (s.target * 50) / s.base;
      if (on) expect(s.mult).toBeCloseTo(wanted, 12); // what the 100 that never hauled lifted is gone at once
      else expect(s.mult).toBeCloseTo(Math.max(last * (1 - F.fallCapPerMonth / dpm), Math.min(last * (1 + F.growthCapPerMonth / dpm), wanted)), 12);
      // From then on the growth cap holds it, as without the opening.
      fleet(w, c, 200);
      for (const t of w.trucksByCompany.get(c.id)!.slice(150)) noteHaul(w, t, ALL.freight.workingTrucks.barMiles);
      day(w, N);
      expect(w.freightFollow!.counted).toBe(250);
      expect(w.freightFollow!.mult).toBeCloseTo(s.mult * (1 + F.growthCapPerMonth / dpm), 12);
    }
  });

  it("only the multiplier reads the opening's count: the working weights and the map's window are as without it", () => {
    const cfg = (on: boolean) => applyLevers(ALL, { "freight.followTrucks.opening.enabled": on, "freight.openMap.trucksPerHub": 10 });
    const run = (on: boolean) => {
      const w = world(cfg(on));
      trucks(w, 44); // 11 a start hub's worth, none hauling: over 10 only if counted by service
      const seen: number[][] = [];
      for (let d = 0; d < M.windowDays + 2; d++) {
        day(w, d);
        seen.push([countedTrucks(w), w.openMap!.open.filter(Boolean).length, w.openMap!.hist.length]);
      }
      return { seen, weights: w.workTrucks!.weight, mult: w.freightFollow!.mult };
    };
    const off = run(false);
    const on = run(true);
    expect(on.seen).toEqual(off.seen);
    expect(on.weights).toEqual(off.weights);
    expect(off.seen.at(-1)![1]).toBe(M.start.length); // no city opened on trucks that never hauled
  });

  it("a world restored during the opening steps on as the straight run", () => {
    const cfg = applyLevers(OPEN, { "freight.openMap.trucksPerHub": 3, "freight.openMap.windowDays": 3 });
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_223 });
    populate(w, { freeOwnerOperators: 16, fleets: 2, brokers: 0, homes: M.start });
    for (let h = 0; h < 3 * 24; h++) stepHour(w, ruleBotHook);
    const enc = (x: World) => encodeWorld(x, botState(x));
    const { w: r, extras } = decodeWorld(enc(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    restoreBotState(r, extras as BotState);
    for (let d = 1; d <= 2; d++) {
      for (let h = 0; h < 24; h++) {
        stepHour(w, ruleBotHook);
        stepHour(r, ruleBotHook);
      }
      expect(enc(r)).toBe(enc(w));
    }
    expect(w.freightFollow!.counted).toBe(followCounted(w, w.freightFollow!.day));
  }, 120_000);
});

describe("the map opens city by city", () => {
  it("before the first daily step the start hubs are open, and every hub with the switch off", () => {
    const w = world(MAP);
    expect(openHubs(w).map((i) => net.hubs[i]!.id).sort()).toEqual([...M.start].sort());
    expect(openHubs(world(LIVE)).length).toBe(H);
    day(w, 0);
    expect(w.openMap!.open.filter(Boolean).length).toBe(M.start.length);
  });

  it("opens nothing while the window's mean is at or under trucksPerHub, or before it holds windowDays days", () => {
    const w = world(MAP);
    fleet(w, company(w, "Hazel"), M.trucksPerHub * M.start.length); // exactly trucksPerHub a hub: not over
    for (let d = 0; d < 3 * M.windowDays; d++) day(w, d);
    expect(w.openMap!.opened).toEqual([]);
    const v = world(MAP);
    fleet(v, company(v, "Ivy"), M.trucksPerHub * M.start.length + 1);
    for (let d = 0; d < M.windowDays - 1; d++) day(v, d);
    expect(v.openMap!.opened).toEqual([]);
    day(v, M.windowDays - 1);
    expect(v.openMap!.opened.map((o) => o.day)).toEqual([M.windowDays - 1]);
  });

  it("opens the closed hub nearest by road to an open one, then starts the window again", () => {
    const w = world(applyLevers(MAP, { "freight.openMap.trucksPerHub": 5 }));
    fleet(w, company(w, "Juniper"), 100); // over 5 a hub at every size of the map here
    const order: string[] = [];
    for (let d = 0; d < 8 * M.windowDays; d++) {
      const before = [...(w.openMap?.open ?? net.hubs.map((h) => M.start.includes(h.id)))];
      day(w, d);
      const s = w.openMap!;
      if (s.opened.length > order.length) {
        const o = s.opened.at(-1)!;
        order.push(o.hub);
        expect(o.day).toBe(order.length * M.windowDays - 1);
        expect(s.hist).toEqual([]);
        // Nearest by road to any hub open before it; ties: the larger weight.
        const near = (i: number) => Math.min(...before.flatMap((x, j) => (x ? [net.miles[i * H + j]!] : [])));
        const closed = before.flatMap((x, i) => (x ? [] : [i]));
        const best = Math.min(...closed.map(near));
        const tied = closed.filter((i) => near(i) === best);
        const top = Math.max(...tied.map((i) => net.hubs[i]!.weight));
        const want = tied.find((i) => net.hubs[i]!.weight === top)!;
        expect(o.hub).toBe(net.hubs[want]!.id);
      }
    }
    expect(order.length).toBe(8);
    expect(new Set(order).size).toBe(8);
    expect(order.every((id) => !M.start.includes(id))).toBe(true);
    // A hub never closes.
    expect(w.openMap!.open.filter(Boolean).length).toBe(M.start.length + 8);
  });

  it("a test world (one with stand-ins) opens on population.humansOnly.testTrucksPerHub when set; the shared world on the map's own", () => {
    const cfg = applyLevers(MAP, { "population.humansOnly.testTrucksPerHub": 3 });
    const shared = world(cfg);
    const test = world(cfg);
    test.standIns = { arrived: 0, days: [] };
    expect([mapTrucksPerHub(shared), mapTrucksPerHub(test)]).toEqual([M.trucksPerHub, 3]);
    expect(mapTrucksPerHub(Object.assign(world(MAP), { standIns: { arrived: 0, days: [] } }))).toBe(M.trucksPerHub);
    // Four trucks a hub over the window: the test world opens a hub, the shared world doesn't.
    for (const w of [shared, test]) fleet(w, company(w, "Thistle"), 16);
    for (let d = 0; d < M.windowDays; d++) {
      day(shared, d);
      day(test, d);
    }
    expect([openHubs(shared).length, openHubs(test).length]).toEqual([4, 5]);
  });

  it("counts the people's and the game's trucks over the open hubs", () => {
    const w = world(MAP);
    fleet(w, company(w, "Kauri", false, "HOU"), 101); // a company run by the game: 101 over four hubs is 25.25
    for (let d = 0; d < M.windowDays; d++) day(w, d);
    expect(w.openMap!.opened.length).toBe(1);
  });

  it("a closed hub: no join, no NPC freight from it, no load to it, no contract from or to it", () => {
    // Contracts without sales reps or standing, so any carrier with room may be offered one.
    const w = world(applyLevers(BOTH, { "contracts.direct.enabled": false, "contracts.maxPerCompany": 10, "standing.enabled": false }), 20_261_109);
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6, homes: M.start });
    expect(closedHubRefusal(w, "DAL")).toBeNull();
    expect(closedHubRefusal(w, "LAX")).toMatch(/^Los Angeles isn't open yet: .* Nearest open: Dallas, Houston and Memphis\.$/);
    for (let h = 0; h < 4 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.freightFollow!.mult).toBeGreaterThan(0);
    const loads = [...w.loads.values()];
    expect(loads.length).toBeGreaterThan(0);
    for (const l of loads) {
      expect(hubOpen(w, l.origin), net.hubs[l.origin]!.id).toBe(true);
      expect(hubOpen(w, l.dest), net.hubs[l.dest]!.id).toBe(true);
    }
    const plan = planFreight(w, 4).npcExpected;
    for (let i = 0; i < H; i++) for (let e = 0; e < 3; e++) if (!hubOpen(w, i)) expect(plan[planIndex(i, e)]).toBe(0);
    // A week of contract offers: none from or to a closed hub.
    for (let k = 0; k < 4; k++) {
      weeklyContracts(w);
      w.t += 7 * DAY;
    }
    expect(w.contracts.length).toBeGreaterThan(0);
    for (const k of w.contracts) {
      expect(hubOpen(w, k.origin)).toBe(true);
      expect(hubOpen(w, k.dest)).toBe(true);
    }
    // A destination's weights: 0 at a closed hub, as given at an open one.
    const o = idx("DAL");
    const ws = net.lanesFrom[o]!.map(() => 1);
    expect(openDestWeights(w, o, ws)).toEqual(net.lanesFrom[o]!.map((l) => (hubOpen(w, l.dest) ? 1 : 0)));
  }, 120_000);
});

describe("a closed hub refuses everything", () => {
  /** A map world with the ladder open, standing on and contracts without sales reps, populated at the start hubs. */
  function shut(seed = 20_261_222): World {
    const cfg = applyLevers(MAP, { "unlockLadder.enabled": false, "standing.enabled": true, "contracts.direct.enabled": false, "contracts.maxPerCompany": 10 });
    const w = world(cfg, seed);
    populate(w, { freeOwnerOperators: 16, fleets: 4, brokers: 2, homes: M.start });
    return w;
  }
  const van = (w: World) => w.companies.find((c) => c.role === "carrier" && w.trucksByCompany.get(c.id)!.some((t) => t.trailer === "van"))!;
  const rich = (w: World, c: Company) => w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 10_000_000, "test");
  const notForMap = (r: { ok: boolean; reason?: string }) => (r.ok ? "" : String(r.reason));
  /** An offered contract, taken: active. */
  function active(w: World): { k: Contract; c: Company } {
    for (let i = 0; i < 6 && !w.contracts.some((k) => k.status === "offered"); i++) {
      weeklyContracts(w);
      w.t += 7 * DAY;
    }
    const k = w.contracts.find((x) => x.status === "offered")!;
    const c = w.companies[k.carrierId - 1]!;
    rich(w, c);
    expect(acceptOffer(w, c, k)).toBeNull();
    return { k, c };
  }

  it("no company is based there: every home the game draws is open", () => {
    const w = world(MAP, 31);
    populate(w, { freeOwnerOperators: 60, fleets: 20, brokers: 8 }); // homes drawn from the starter hubs by size
    expect(w.companies.length).toBe(88);
    for (const c of w.companies) expect(hubOpen(w, c.homeHub), net.hubs[c.homeHub]!.id).toBe(true);
  });

  it("no facility or business is bought there", () => {
    const w = shut();
    const c = van(w);
    rich(w, c);
    expect(applyAction(w, c.id, { type: "buy_facility", facility: "warehouse", hubId: "LAX" })).toEqual({ ok: false, reason: closedHubRefusal(w, "LAX") });
    expect(w.facilities.length).toBe(0);
    expect(applyAction(w, c.id, { type: "buy_business", kind: "shop", hubId: "LAX" })).toEqual({ ok: false, reason: closedHubRefusal(w, "LAX") });
    expect(notForMap(applyAction(w, c.id, { type: "buy_facility", facility: "warehouse", hubId: "DAL" }))).not.toMatch(/isn't open yet/);
  });

  it("nor a truck stop on the interstate near it: a site keeps the rules of the city nearest it", () => {
    const w = shut();
    const c = van(w);
    rich(w, c);
    const site = (open: boolean) => w.sites.find((s) => s.businessId === 0 && hubOpen(w, siteHub(w, s)) === open)!;
    const far = site(false);
    const near = site(true);
    far.open = near.open = true;
    const city = net.hubs[siteHub(w, far)]!.id;
    expect(applyAction(w, c.id, { type: "buy_business", kind: "truckStop", siteId: far.id })).toEqual({ ok: false, reason: closedHubRefusal(w, city) });
    expect(far.businessId).toBe(0);
    expect(applyAction(w, c.id, { type: "buy_business", kind: "truckStop", siteId: near.id })).toEqual({ ok: true });
    // The same site with the map off: built on.
    w.cfg = applyLevers(w.cfg, { "freight.openMap.enabled": false });
    expect(applyAction(w, c.id, { type: "buy_business", kind: "truckStop", siteId: far.id })).toEqual({ ok: true });
    expect(far.businessId).toBeGreaterThan(0);
  });

  it("a facility there (as a world switched on with one might hold) ships nothing", () => {
    const w = shut();
    const c = van(w);
    const lax = idx("LAX");
    w.facilities.push({ id: 1, type: "warehouse", lockedBasisFd: 0, ownerId: c.id, hub: lax, equipment: "van", boughtDay: 0, netFd: 0 } as World["facilities"][number]);
    expect(planFreight(w, 0).facilityExpected[0]).toBe(0);
    for (let h = 0; h < 3 * 24; h++) stepHour(w, ruleBotHook);
    expect([...w.loads.values()].filter((l) => l.facilityId === 1)).toEqual([]);
  }, 60_000);

  it("no truck runs empty there: not by hand, not by the nearest-starter order, not on a stuck truck's way out", () => {
    const w = shut();
    const c = van(w);
    const t = w.trucksByCompany.get(c.id)![0]!;
    expect(applyAction(w, c.id, { type: "reposition_truck", truckId: t.id, hubId: "LAX" })).toEqual({ ok: false, reason: closedHubRefusal(w, "LAX") });
    expect(notForMap(applyAction(w, c.id, { type: "reposition_truck", truckId: t.id, hubId: M.start.find((id) => idx(id) !== t.hub)! }))).not.toMatch(/isn't open yet/);
    // Every way out of every open hub is to an open hub.
    for (const h of openHubs(w)) {
      const out = bestExitHub(w, h, "van");
      if (out) expect(hubOpen(w, out.hub), net.hubs[out.hub]!.id).toBe(true);
    }
    // An open hub that isn't a starter, whose nearest starter is closed: the order runs to the nearest open starter.
    const m = world(applyLevers(MAP, { "freeEntry.firstBidByHand": false }), 5); // the dispatcher moves the truck from the start
    dailyOpenMap(m, 0);
    const near = (h: number, pool: readonly number[]) => pool.reduce((a, b) => (hubMiles(m, h, b) < hubMiles(m, h, a) ? b : a));
    const from = [...Array(H).keys()].find((h) => !net.starterIdx.includes(h) && !hubOpen(m, near(h, net.starterIdx)))!;
    m.openMap!.open[from] = true;
    populate(m, { freeOwnerOperators: 1, fleets: 0, brokers: 0, homes: ["DAL"] });
    const bot = m.companies[0]!;
    bot.orders = [{ kind: "reposition", afterIdleRounds: 1, to: "nearestStarterHub" }];
    const truck = m.trucksByCompany.get(bot.id)![0]!;
    truck.hub = from;
    truck.place = placeOfHub(from);
    truck.idleRounds = 10;
    for (let h = 0; h < 48 && truck.status === "idle"; h++) stepHour(m);
    const open = net.starterIdx.filter((i) => hubOpen(m, i));
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(near(from, open));
  }, 60_000);

  it("no dedicated lane from or to it", () => {
    const w = shut();
    const c = van(w);
    const home = c.homeHub;
    const toClosed = net.lanesFrom[home]!.find((l) => !hubOpen(w, l.dest))!;
    const toOpen = net.lanesFrom[home]!.find((l) => hubOpen(w, l.dest))!;
    const lax = idx("LAX");
    const tier = (hub: number, lane: number) => {
      c.standing ??= {};
      c.standing[hub] = { tier: 10, days: [], lastLoadT: w.t, trend: [], log: [], lanes: [lane * 4, lane * 4] };
    };
    tier(home, toClosed.id);
    tier(lax, net.lanesFrom[lax]![0]!.id);
    weeklyContracts(w);
    expect(w.contracts.filter((k) => k.carrierId === c.id && k.dedicated === true)).toEqual([]);
    // The same carrier on a lane to an open hub is offered one.
    tier(home, toOpen.id);
    weeklyContracts(w);
    const k = w.contracts.find((x) => x.carrierId === c.id && x.dedicated === true)!;
    expect([k.origin, k.dest]).toEqual([home, toOpen.dest]);
  });

  it("no contract from or to it is taken, tendered or renewed", () => {
    const w = shut(20_261_223);
    for (let i = 0; i < 4 && !w.contracts.some((k) => k.status === "offered"); i++) {
      weeklyContracts(w);
      w.t += 7 * DAY;
    }
    const k = w.contracts.find((x) => x.status === "offered")!;
    const c = w.companies[k.carrierId - 1]!;
    rich(w, c);
    // The map's state as if the offer's destination were closed (a world switched on with contracts already in it).
    dailyOpenMap(w, 0);
    w.openMap!.open[k.dest] = false;
    expect(acceptOffer(w, c, k)).toBe(closedHubRefusal(w, net.hubs[k.dest]!.id));
    expect(k.status).toBe("offered");
    w.openMap!.open[k.dest] = true;
    expect(acceptOffer(w, c, k)).toBeNull();
    // Active, then its destination closed: no tender for it, and at its end no new term.
    w.openMap!.open[k.dest] = false;
    const before = new Set(w.loads.keys());
    for (let h = 0; h < 4 * 24; h++) stepHour(w, ruleBotHook);
    expect([...w.loads.values()].filter((l) => !before.has(l.id) && l.contractId === k.id)).toEqual([]);
    k.endDay = Math.floor(w.t / DAY);
    k.acceptance = 1;
    const n = w.contracts.length;
    weeklyContracts(w);
    expect(k.status).not.toBe("active");
    expect(w.contracts.slice(n).filter((x) => x.carrierId === c.id && x.origin === k.origin && x.dest === k.dest)).toEqual([]);
  }, 60_000);
});

describe("a closed hub, the words and the choices", () => {
  it("the refusal names the open hubs nearest it by road, at most three, nearest first", () => {
    const w = world(MAP);
    dailyOpenMap(w, 0);
    const nearest = (from: number, n: number) =>
      openHubs(w)
        .sort((a, b) => hubMiles(w, from, a) - hubMiles(w, from, b) || a - b)
        .slice(0, n)
        .map((j) => net.hubs[j]!.name);
    const [a, b, c] = nearest(idx("LAX"), 3);
    expect(closedHubRefusal(w, "LAX")).toBe(`Los Angeles isn't open yet: the map opens one city at a time, and the next one opens once the trucks fill the open ones. Nearest open: ${a}, ${b} and ${c}.`);
    // Late in a world, twenty more open: still the three nearest.
    for (const i of [...Array(H).keys()].filter((i) => !hubOpen(w, i)).slice(0, 20)) w.openMap!.open[i] = true;
    expect(openHubs(w).length).toBe(M.start.length + 20);
    const shut = [...Array(H).keys()].find((i) => !hubOpen(w, i))!;
    const [x, y, z] = nearest(shut, 3);
    expect(closedHubRefusal(w, net.hubs[shut]!.id)!.endsWith(`Nearest open: ${x}, ${y} and ${z}.`)).toBe(true);
    // One open hub: its name alone.
    for (let i = 0; i < H; i++) w.openMap!.open[i] = i === idx("DAL");
    expect(closedHubRefusal(w, "LAX")).toMatch(/Nearest open: Dallas\.$/);
  });

  it("the bots pick facility sites among the open hubs: nothing is in the outlook at a closed one", () => {
    const m = world(applyLevers(MAP, { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false }), 43);
    populate(m, { freeOwnerOperators: 12, fleets: 0, brokers: 0, homes: M.start });
    // Two days of a board, so the fill rates a site's payback reads are the board's.
    for (let h = 0; h < 2 * 24; h++) stepHour(m, ruleBotHook);
    for (let i = 0; i < H; i++) if (!hubOpen(m, i)) expect(facilityOutlook(m, "warehouse", i, 0).loadsPerRound).toBe(0);
    const pick = chooseFacility(m, 1e9, 1e9);
    expect(pick).not.toBeNull();
    expect(hubOpen(m, pick!.hub), net.hubs[pick!.hub]!.id).toBe(true);
    // The hub the choice names, closed: a choice blind to the map still names it; the bots' choice moves to an open hub.
    const blind = () => {
      const rules = m.cfg;
      m.cfg = applyLevers(rules, { "freight.openMap.enabled": false });
      try {
        return chooseFacility(m, 1e9, 1e9)!;
      } finally {
        m.cfg = rules;
      }
    };
    expect(blind().hub).toBe(pick!.hub);
    m.openMap!.open[pick!.hub] = false;
    expect(blind().hub).toBe(pick!.hub);
    const moved = chooseFacility(m, 1e9, 1e9)!;
    expect(moved.hub).not.toBe(pick!.hub);
    expect(hubOpen(m, moved.hub), net.hubs[moved.hub]!.id).toBe(true);
    m.openMap!.open[pick!.hub] = true;
    // Rich bots over a few days: whatever facility or business they buy is at or near an open hub.
    for (const c of m.companies) m.ledger.post(m.t, "faucet:starting_grant", companyAccount(c.id), 5_000_000, "test");
    for (let h = 0; h < 3 * 24; h++) stepHour(m, ruleBotHook);
    for (const f of m.facilities) expect(hubOpen(m, f.hub), net.hubs[f.hub]!.id).toBe(true);
    for (const b of m.businesses) expect(hubOpen(m, b.kind === "truckStop" ? siteHub(m, m.sites[b.site - 1]!) : b.hub), b.kind).toBe(true);
  }, 60_000);

  it("the bots build truck stops near open hubs, where the busiest site for sale, the pick blind to the map, is near a closed one", () => {
    // Every other business out of reach, so a rich bot's business is a truck stop.
    const priced = { "businesses.kinds.shop.priceFd": 1e12, "businesses.kinds.dealership.priceFd": 1e12, "businesses.kinds.fuelStation.priceFd": 1e12 };
    const m = world(applyLevers(MAP, { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, ...priced }), 43);
    populate(m, { freeOwnerOperators: 12, fleets: 0, brokers: 0, homes: M.start });
    for (const c of m.companies) m.ledger.post(m.t, "faucet:starting_grant", companyAccount(c.id), 5_000_000, "test");
    // A pick blind to the map takes the busiest site for sale; it is near a closed hub, so the engine would refuse it.
    const busiest = m.sites.filter((s) => s.open && s.businessId === 0).sort((a, b) => b.traffic - a.traffic || a.id - b.id)[0]!;
    expect(hubOpen(m, siteHub(m, busiest))).toBe(false);
    for (let h = 0; h < 14 * 24; h++) stepHour(m, ruleBotHook);
    const stops = m.businesses.filter((b) => b.kind === "truckStop");
    expect(stops.length).toBeGreaterThan(0);
    for (const b of stops) expect(hubOpen(m, siteHub(m, m.sites[b.site - 1]!)), net.hubs[siteHub(m, m.sites[b.site - 1]!)]!.id).toBe(true);
    expect(busiest.businessId).toBe(0);
  }, 60_000);

  it("a reposition order that names a closed hub runs nowhere, and the record keeps the round as closed", () => {
    const HOUR = 60;
    const cfg = (map: boolean) =>
      applyLevers(ROOM, {
        "freight.openMap.enabled": map,
        "unlockLadder.enabled": false,
        "unlockLadder.beta.enabled": false,
        "breakdowns.per1000MiNew": 0,
        "dispatcher.limits.enabled": true,
        "dispatcher.limits.defaultRegionMi": null,
        "dispatcher.limits.record.enabled": true,
      });
    /** The record's last no-run round for an owner-operator at Dallas whose empty-run order names `to`, after two rounds with no load. */
    const missed = (map: boolean, to: string) => {
      const w = createWorld({ cfg: cfg(map), net, feeds: neutralFeeds, seed: 7 });
      w.loads.clear();
      w.t = 2 * DAY + 6 * HOUR;
      const c = formCompany(w, { name: "Named Run", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
      c.orders = [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0.1 } }, { kind: "reposition", afterIdleRounds: 1, to: { hubId: to } }];
      c.firstHandBidDay = 0;
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
      const t = addTruck(w, c, "owned", "workhorse", "van");
      seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, t);
      t.idleSinceT = w.t;
      for (let r = 0; r < 2; r++) {
        for (const l of [...w.loads.values()]) if (l.status === "open") w.loads.delete(l.id);
        w.t += 12 * HOUR;
        runBoardRound(w);
      }
      expect(t.status).toBe("idle");
      return dispatchRecordOf(w, c.id).filter((e) => e.kind === "noRun").at(-1);
    };
    expect(missed(true, "LAX")).toMatchObject({ kind: "noRun", order: 1, why: "closed", hub: idx("LAX") });
    // An open hub it names, and the same closed one with the map off: the run test's own reason.
    expect(missed(true, "HOU")).toMatchObject({ why: "loads", hub: idx("HOU") });
    expect(missed(false, "LAX")).toMatchObject({ why: "loads", hub: idx("LAX") });
  });
});

describe("the switches off", () => {
  function run(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_109 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    for (let h = 0; h < 4 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.openMap).toBeUndefined();
    expect(w.freightFollow).toBeUndefined();
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.operating]);
    return createHash("sha256").update(JSON.stringify({ t: w.t, supply: w.ledger.supply(), books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, contracts: w.contracts })).digest("hex").slice(0, 16);
  }

  it("a world is the same as one whose config has no such keys", () => {
    const absent = structuredClone(LIVE) as unknown as { freight: Record<string, unknown>; population: Record<string, unknown> };
    delete absent.freight.followTrucks;
    delete absent.freight.openMap;
    delete absent.population.humansOnly;
    expect(run(absent as unknown as EconomyConfig)).toBe(run(LIVE));
  }, 120_000);
});

describe("a copy of a world", () => {
  it("carries the map and the multiplier, and a world restored at a day boundary steps on as the original", () => {
    const cfg = applyLevers(ALL, { "freight.openMap.trucksPerHub": 3, "freight.openMap.windowDays": 3 });
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_109 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 0, homes: M.start });
    for (let h = 0; h < 8 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.openMap!.opened.length).toBeGreaterThan(0);
    const enc = (x: World) => encodeWorld(x, botState(x));
    const { w: r, extras } = decodeWorld(enc(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    restoreBotState(r, extras as BotState);
    expect(r.openMap).toEqual(w.openMap);
    expect(r.freightFollow).toEqual(w.freightFollow);
    for (let d = 1; d <= 3; d++) {
      for (let h = 0; h < 24; h++) {
        stepHour(w, ruleBotHook);
        stepHour(r, ruleBotHook);
      }
      expect(enc(r)).toBe(enc(w));
    }
  }, 120_000);
});

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import {
  addTruck,
  boardKey,
  companyAccount,
  contractRoom,
  createWorld,
  dayOf,
  decodeWorld,
  encodeWorld,
  formCompany,
  fuelPrice,
  generateRoundFreight,
  noteHaul,
  offerStaff,
  offerVolume,
  openLoadSurplus,
  payingMoves,
  stepHour,
  sweepWorkingTrucks,
  truckWeight,
  weeklyContracts,
  type Company,
  type Truck,
  type World,
} from "@lanes/engine";
import { poolOf } from "../src/labor.js";
import { askingPay } from "../src/world.js";

/**
 * A truck counts as capacity by its work (freight.workingTrucks; workingTrucks.ts): 1 with a load in hand, else its loaded
 * miles delivered in the last `days` days over `barMiles`, at most 1; read by every count of trucks as capacity. With the
 * switch off, every truck counts 1 and nothing is written.
 */
/** The live set with the rules that read the weights off, so each test turns on the one it reads. */
const LIVE = applyLevers(withLiveLevers(), {
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.openMap.enabled": false,
});
const net = buildNetwork(hubs, LIVE);
const ON = applyLevers(LIVE, { "freight.workingTrucks.enabled": true });
const OFF = applyLevers(ON, { "freight.workingTrucks.enabled": false });
const K = ON.freight.workingTrucks;
const DAY = ON.time.gameMinutesPerDay;
const WEEK = 7 * DAY;

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });
function company(w: World, name: string): Company {
  return formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
}
const van = (w: World, c: Company): Truck => addTruck(w, c, "owned", "workhorse", "van");
/** A delivery of `miles` loaded miles on `day`. */
function haul(w: World, t: Truck, day: number, miles: number): void {
  w.t = day * DAY;
  noteHaul(w, t, miles);
}
/** The day's sweep, at the day's last minute. */
function sweep(w: World, day: number): void {
  w.t = (day + 1) * DAY - 1;
  sweepWorkingTrucks(w, day);
}
/** A populated world, stepped `days` days. */
function populated(cfg: EconomyConfig, days: number, seed = 20_261_109): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
  for (let h = 0; h < days * 24; h++) stepHour(w, ruleBotHook);
  return w;
}
/** The world's copy, with `cfg` attached. */
const copy = (w: World, cfg: EconomyConfig): World => decodeWorld(encodeWorld(w), { cfg, net: w.net, feeds: w.feeds }).w;

describe("the weight", () => {
  it("is off in the base config and the live levers", () => {
    expect(LIVE.freight.workingTrucks).toEqual({ enabled: false, days: 30, barMiles: 2000 });
  });

  it("a truck with no weight yet counts 1; a truck new to its company counts 0 until a load is in hand", () => {
    const w = world(ON);
    const t = van(w, company(w, "Alder"));
    expect(truckWeight(w, t)).toBe(1);
    sweep(w, 0);
    expect(truckWeight(w, t)).toBe(0);
    t.loadId = 4_242;
    sweep(w, 1);
    expect(truckWeight(w, t)).toBe(1);
    t.loadId = null;
    sweep(w, 2);
    expect(truckWeight(w, t)).toBe(0);
  });

  it("2,000 loaded miles inside the window count 1, 500 count 0.25, more than 2,000 still 1", () => {
    const w = world(ON);
    const c = company(w, "Birch");
    const [a, b, d] = [van(w, c), van(w, c), van(w, c)];
    haul(w, a, 1, 1_200);
    haul(w, a, 5, 800);
    haul(w, b, 3, 500);
    haul(w, d, 2, 3_000);
    sweep(w, 10);
    expect(truckWeight(w, a)).toBe(1);
    expect(truckWeight(w, b)).toBe(0.25);
    expect(truckWeight(w, d)).toBe(1);
    // Read until the next sweep: a delivery after it counts from the next one.
    haul(w, b, 11, 500);
    expect(truckWeight(w, b)).toBe(0.25);
    sweep(w, 11);
    expect(truckWeight(w, b)).toBe(0.5);
  });

  it("a delivery leaves the window `days` days after its day", () => {
    const w = world(ON);
    const t = van(w, company(w, "Cedar"));
    haul(w, t, 10, 500);
    haul(w, t, 20, 1_000);
    sweep(w, 10 + K.days - 1);
    expect(truckWeight(w, t)).toBe(0.75);
    sweep(w, 10 + K.days);
    expect(truckWeight(w, t)).toBe(0.5);
    expect(w.workTrucks!.recs[t.id]!.hauls).toEqual([20, 1_000]);
    sweep(w, 20 + K.days);
    expect(truckWeight(w, t)).toBe(0);
    expect(w.workTrucks!.recs[t.id]!.hauls).toEqual([]);
  });

  it("a truck moved to another company starts a new record, at the sweep or at its next delivery", () => {
    const w = world(ON);
    const [a, b] = [company(w, "Dogwood"), company(w, "Elm")];
    const t = van(w, a);
    const u = van(w, a);
    haul(w, t, 1, 2_000);
    haul(w, u, 1, 2_000);
    sweep(w, 1);
    expect([truckWeight(w, t), truckWeight(w, u)]).toEqual([1, 1]);
    t.companyId = b.id;
    u.companyId = b.id;
    haul(w, u, 2, 500); // its first delivery for the new company
    sweep(w, 2);
    expect(truckWeight(w, t)).toBe(0);
    expect(truckWeight(w, u)).toBe(0.25);
    expect(w.workTrucks!.recs[t.id]).toEqual({ co: b.id, hauls: [] });
    expect(w.workTrucks!.recs[u.id]).toEqual({ co: b.id, hauls: [2, 500] });
  });

  it("a truck of no company counts 1 and keeps no record", () => {
    const w = world(ON);
    const t = van(w, company(w, "Fir"));
    haul(w, t, 1, 500);
    sweep(w, 1);
    expect(truckWeight(w, t)).toBe(0.25);
    t.companyId = 0;
    expect(truckWeight(w, t)).toBe(1);
    haul(w, t, 2, 500);
    sweep(w, 2);
    expect(truckWeight(w, t)).toBe(1);
    expect(w.workTrucks!.recs[t.id]).toBeUndefined();
    expect(w.workTrucks!.weight[t.id]).toBeUndefined();
  });

  it("with the switch off, writes nothing and every truck counts 1", () => {
    const w = world(OFF);
    const t = van(w, company(w, "Gum"));
    haul(w, t, 1, 500);
    sweep(w, 1);
    expect(w.workTrucks).toBeUndefined();
    expect(truckWeight(w, t)).toBe(1);
  });
});

describe("the switch off", () => {
  function run(cfg: EconomyConfig): { digest: string; w: World } {
    const w = populated(cfg, 4);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.operating]);
    const digest = createHash("sha256").update(JSON.stringify({ t: w.t, supply: w.ledger.supply(), books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, contracts: w.contracts })).digest("hex").slice(0, 16);
    return { digest, w };
  }

  it("a world is the same as one whose config has no such key, and every count is the plain count", () => {
    const absent = structuredClone(OFF) as unknown as { freight: Record<string, unknown> };
    delete absent.freight.workingTrucks;
    const off = run(OFF);
    expect(run(absent as unknown as EconomyConfig).digest).toBe(off.digest);
    expect(off.w.workTrucks).toBeUndefined();
    for (const d of off.w.metrics.days) expect(Number.isInteger(d.trucksInService)).toBe(true);
    const last = off.w.metrics.days.at(-1)!;
    expect(last.trucksInService).toBe(off.w.trucks.filter((t) => t.companyId !== 0 && t.status !== "retired" && t.status !== "parked" && t.status !== "listed").length);
  }, 120_000);
});

describe("each count of trucks as capacity reads the weights", () => {
  it("trucks in service (metrics.ts): the sum of the weights", () => {
    for (const cfg of [ON, OFF]) {
      const w = world(cfg);
      const c = company(w, "Hazel");
      const [a, b] = [van(w, c), van(w, c)];
      van(w, c);
      haul(w, a, 0, 500);
      haul(w, b, 0, 2_000);
      sweep(w, 0);
      const m = w.metrics.closeDay(w, 0, fuelPrice(w));
      expect(m.trucksInService).toBe(cfg === ON ? 1.25 : 3);
    }
  });

  it("contract room (contracts.ts): the weights times the loads a truck takes a week", () => {
    expect(ON.contracts.direct.enabled).toBe(true);
    for (const cfg of [ON, OFF]) {
      const w = world(cfg);
      const c = company(w, "Ivy");
      const [a, b] = [van(w, c), van(w, c)];
      addTruck(w, c, "owned", "workhorse", "reefer");
      haul(w, a, 0, 500);
      haul(w, b, 0, 2_000);
      sweep(w, 0);
      expect(contractRoom(w, c, "van")).toBe((cfg === ON ? 1.25 : 2) * ON.contracts.direct.loadsPerTruckWeek);
      expect(contractRoom(w, c, "reefer")).toBe((cfg === ON ? 0 : 1) * ON.contracts.direct.loadsPerTruckWeek);
    }
  });

  /** Direct freight off (contract room unlimited): the fit filters alone decide. */
  const NO_DIRECT = (cfg: EconomyConfig) => applyLevers(cfg, { "contracts.direct.enabled": false, "contracts.maxPerCompany": 10 });
  function small(cfg: EconomyConfig): World {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 13 });
    populate(w, { freeOwnerOperators: 8, fleets: 3, brokers: 1 });
    return w;
  }
  /** Every company truck at `miles` delivered today, then the day's sweep. */
  function workAll(w: World, miles: number): void {
    const day = dayOf(w.t, w.cfg);
    for (const t of w.trucks) if (t.companyId !== 0 && miles > 0) noteHaul(w, t, miles);
    sweepWorkingTrucks(w, day);
  }

  it("the carriers fit for a contract offer (contracts.ts weeklyContracts): none whose trucks all weigh 0", () => {
    const weeks = (w: World) => {
      for (let i = 0; i < 6; i++) {
        weeklyContracts(w);
        w.t += WEEK;
      }
      return JSON.stringify(w.contracts);
    };
    const off = small(NO_DIRECT(applyLevers(OFF, { "standing.enabled": false })));
    const idle = small(NO_DIRECT(applyLevers(ON, { "standing.enabled": false })));
    const working = small(NO_DIRECT(applyLevers(ON, { "standing.enabled": false })));
    workAll(idle, 0);
    workAll(working, K.barMiles);
    const offText = weeks(off);
    expect(off.contracts.length).toBeGreaterThan(0);
    weeks(idle);
    expect(idle.contracts).toEqual([]);
    expect(weeks(working)).toBe(offText);
  });

  it("the carriers fit for a dedicated lane (contracts.ts): none whose trucks of its trailer all weigh 0", () => {
    const offered = (cfg: EconomyConfig, miles: number | null): boolean => {
      const w = small(NO_DIRECT(cfg));
      const c = w.companies.find((x) => x.role === "carrier" && w.trucksByCompany.get(x.id)!.some((t) => t.trailer === "van"))!;
      const hub = c.homeHub;
      const lane = w.net.lanesFrom[hub]![1] ?? w.net.lanesFrom[hub]![0]!;
      c.standing ??= {};
      c.standing[hub] = { tier: 10, days: [], lastLoadT: w.t, trend: [], log: [], lanes: [lane.id * 4, lane.id * 4, w.net.lanesFrom[hub]![0]!.id * 4] };
      if (miles !== null) workAll(w, miles);
      weeklyContracts(w);
      return w.contracts.some((k) => k.carrierId === c.id && k.dedicated === true);
    };
    expect(offered(OFF, null)).toBe(true);
    expect(offered(ON, 0)).toBe(false);
    expect(offered(ON, K.barMiles)).toBe(true);
  });

  it("an offer carries whole loads a week with the switch on (contracts.ts): with room for a load and a half, a dedicated lane is offered at 1", () => {
    const on = world(ON);
    expect(offerVolume(on, 3, 1.5)).toBe(1);
    expect(offerVolume(on, 2, 4)).toBe(2);
    expect(offerVolume(on, 3, Infinity)).toBe(3);
    // Off, the room as it stands.
    expect(offerVolume(world(OFF), 3, 1.5)).toBe(1.5);
    // Direct freight on (the live levers), and no weekly offers but the dedicated lane's.
    const w = small(applyLevers(ON, { "contracts.offerShareOfLocals": 0 }));
    const c = w.companies.find((x) => x.role === "carrier" && w.trucksByCompany.get(x.id)!.some((t) => t.trailer === "van"))!;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 500_000, "test");
    const rep = poolOf(w, "salesRep")[0]!;
    expect(offerStaff(w, c, rep, askingPay(w, rep) * 1.2, 0)).toBeNull();
    const hub = c.homeHub;
    const lane = w.net.lanesFrom[hub]![1] ?? w.net.lanesFrom[hub]![0]!;
    c.standing ??= {};
    c.standing[hub] = { tier: 10, days: [], lastLoadT: w.t, trend: [], log: [], lanes: [lane.id * 4, lane.id * 4, w.net.lanesFrom[hub]![0]!.id * 4] };
    // One van at three quarters of the bar and its other trucks at nothing: room for three quarters of a truck's loads.
    const perTruck = ON.contracts.direct.loadsPerTruckWeek;
    expect(Number.isInteger(0.75 * perTruck)).toBe(false);
    noteHaul(w, w.trucksByCompany.get(c.id)!.find((t) => t.trailer === "van")!, 0.75 * K.barMiles);
    sweepWorkingTrucks(w, dayOf(w.t, w.cfg));
    expect(contractRoom(w, c, "van")).toBe(0.75 * perTruck);
    weeklyContracts(w);
    expect(w.contracts.filter((k) => k.carrierId === c.id).map((k) => [k.dedicated === true, k.loadsPerWeek])).toEqual([[true, Math.floor(0.75 * perTruck)]]);
  });

  it("the open-load surplus (board.ts): each idle truck takes its weight off its hub's open loads", () => {
    const w = populated(ON, 3);
    const off = openLoadSurplus({ ...w, cfg: OFF });
    const on = openLoadSurplus(w);
    const expected = new Map(off);
    for (const t of w.trucks) {
      if (t.status !== "idle" || t.companyId === 0) continue;
      const key = boardKey(t.hub, t.trailer);
      expected.set(key, (expected.get(key) ?? 0) + 1 - truckWeight(w, t));
    }
    expect([...on.keys()].sort()).toEqual([...expected.keys()].sort());
    for (const [key, x] of expected) expect(on.get(key)).toBeCloseTo(x, 9);
    expect([...on].some(([key, x]) => Math.abs(x - off.get(key)!) > 0.5)).toBe(true);
  }, 120_000);

  /** A populated world at 19:00 of its first day, many trucks idle. S: the idle company trucks with odd ids; S weighs 0, every other company truck 1. */
  function weighed(): { on: World; S: Set<number> } {
    const on = createWorld({ cfg: ON, net, feeds: neutralFeeds, seed: 20_261_109 });
    populate(on, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    for (let h = 0; h < 19; h++) stepHour(on, ruleBotHook);
    const S = new Set(on.trucks.filter((t) => t.status === "idle" && t.companyId !== 0 && t.id % 2 === 1).map((t) => t.id));
    const weight: Record<number, number> = {};
    for (const t of on.trucks) if (t.companyId !== 0) weight[t.id] = S.has(t.id) ? 0 : 1;
    on.workTrucks = { recs: {}, weight };
    return { on, S };
  }

  it("the idle trucks in a hub's load-to-truck ratio (freight.ts): a truck of weight 0 counts as one priced out", () => {
    const { on, S } = weighed();
    expect(S.size).toBeGreaterThan(0);
    const out = copy(on, OFF);
    for (const t of out.trucks) if (S.has(t.id)) t.pricedOutRound = out.round;
    const plain = copy(on, OFF);
    for (const x of [on, out, plain]) generateRoundFreight(x);
    expect(Array.from(on.lastRatioEq)).toEqual(Array.from(out.lastRatioEq));
    expect(Array.from(on.lastRatioEq)).not.toEqual(Array.from(plain.lastRatioEq));
  }, 120_000);

  it("the idle trucks by hub for an empty run (truckSits.ts payingMoves): a truck of weight 0 counts as one not idle", () => {
    const { on, S } = weighed();
    const out = copy(on, OFF);
    for (const t of out.trucks) if (S.has(t.id)) t.status = "repair";
    const plain = { ...on, cfg: OFF } as World;
    let differ = 0;
    let n = 0;
    for (const t of on.trucks) {
      if (t.status !== "idle" || t.companyId === 0 || S.has(t.id)) continue;
      n++;
      const c = on.companies[t.companyId - 1]!;
      const best = payingMoves(on, c, t).best(800);
      expect(payingMoves(out, out.companies[t.companyId - 1]!, out.trucks[t.id - 1]!).best(800)).toBe(best);
      if (payingMoves(plain, c, t).best(800) !== best) differ++;
    }
    expect(n).toBeGreaterThan(0);
    expect(differ).toBeGreaterThan(0);
  }, 120_000);
});

describe("a copy of a world", () => {
  it("carries the records and weights, and a world restored at a day boundary steps on as the original", () => {
    const w = populated(ON, 3);
    const enc = (x: World) => encodeWorld(x, botState(x));
    const { w: r, extras } = decodeWorld(enc(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    restoreBotState(r, extras as BotState);
    expect(r.workTrucks).toEqual(w.workTrucks);
    expect(Object.values(w.workTrucks!.weight).some((x) => x > 0 && x < 1)).toBe(true);
    for (let d = 1; d <= 3; d++) {
      for (let h = 0; h < 24; h++) {
        stepHour(w, ruleBotHook);
        stepHour(r, ruleBotHook);
      }
      expect(enc(r)).toBe(enc(w));
    }
  }, 120_000);
});

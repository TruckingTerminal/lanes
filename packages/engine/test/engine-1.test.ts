import { describe, expect, it } from "vitest";
import { economyConfig as cfg, type EconomyConfig } from "@lanes/config";
import { hubs, neutralFeeds } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  breakdownsPer1000Mi,
  breakEvenPerMile,
  buildReport,
  companyAccount,
  condition,
  createWorld,
  effectiveMpg,
  formCompany,
  fscPerMile,
  Ledger,
  liveGameMinutes,
  planFreight,
  hubDemandPerRound,
  EQUIPMENT,
  planIndex,
  runDays,
  scoreBid,
  seasonality,
  reloadFactor,
  expectedReloadDeadheadMi,
  tripCost,
} from "@lanes/engine";
import type { Truck } from "../src/types.js";
import { net, calm, NEW_WORKHORSE, fund, carrier, testLoad, smallWorld } from "./engine-kit.js";

describe("network", () => {
  it("seeds about 60 hubs with the 10 starters first", () => {
    expect(hubs.length).toBe(60);
    expect(hubs.slice(0, 10).every((h) => h.isStarter)).toBe(true);
    expect(net.starterIdx).toHaveLength(10);
  });

  it("keeps every lane within 1,500 miles", () => {
    expect(net.lanes.length).toBeGreaterThan(1000);
    expect(Math.max(...net.lanes.map((l) => l.miles))).toBeLessThanOrEqual(cfg.map.maxLaneMiles);
  });
});

describe("ledger", () => {
  it("balances and classifies faucets, sinks and transfers", () => {
    const l = new Ledger(true);
    l.post(0, "faucet:npc_shipper", "co:1", 3000, "a");
    l.post(0, "co:1", "co:2", 1000.5, "b");
    l.post(0, "co:2", "sink:fuel", 708.25, "c");
    l.assertBalanced();
    expect(l.entries.map((e) => e.kind)).toEqual(["faucet", "transfer", "sink"]);
    expect(l.supply()).toBeCloseTo(3000 - 708.25, 6);
  });

  it("rejects reversed entries", () => {
    const l = new Ledger(false);
    expect(() => l.post(0, "co:1", "faucet:npc_shipper", 1, "x")).toThrow();
    expect(() => l.post(0, "sink:fuel", "co:1", 1, "x")).toThrow();
  });
});

describe("spec formulas", () => {
  it("reproduces the worked example (1,000 loaded mi, 150 deadhead, fuel at base)", () => {
    const c = tripCost(cfg, NEW_WORKHORSE, 4.0, 1150, 1000);
    expect(c.fuel).toBeCloseTo(707.7, 1);
    expect(c.wages).toBeCloseTo(862.5, 1);
    expect(c.insurance).toBeCloseTo(80, 6);
    // Spec rounds maintenance to the tractor's 0.15/mi; the dry van adds 0.03/mi.
    expect(1150 * cfg.tractors.workhorse.maintPerMile).toBeCloseTo(172.5, 1);
  });

  it("FSC passes 80% of a fuel move: +0.40 fuel → ~49 FD on 1,000 mi", () => {
    expect(fscPerMile(cfg, 4.4) * 1000).toBeCloseTo(49.2, 1);
  });

  it("break-even for a free lease on that trip sits below the ~3.00 ceiling", () => {
    const be = breakEvenPerMile(cfg, { ...NEW_WORKHORSE, lease: "npc" }, 4.0, 1000, 150);
    expect(be).toBeGreaterThan(2);
    expect(be).toBeLessThan(2.6);
  });

  it("scores cheaper, closer, more reputable bids higher", () => {
    const w = smallWorld(1);
    expect(scoreBid(w, 3, 2.7, 0.5, 0)).toBeGreaterThan(scoreBid(w, 3, 2.9, 0.5, 0));
    expect(scoreBid(w, 3, 2.7, 0.5, 20)).toBeGreaterThan(scoreBid(w, 3, 2.7, 0.5, 120));
    expect(scoreBid(w, 3, 2.7, 0.9, 50)).toBeGreaterThan(scoreBid(w, 3, 2.7, 0.2, 50));
  });

  it("follows each region's own season: Miami produce peaks in late spring, then goes dead; Georgia peaks later", () => {
    const w = smallWorld(1);
    const hub = (id: string) => w.net.hubs.findIndex((h) => h.id === id);
    const mia = hub("MIA");
    const sav = hub("SAV");
    const rate = (i: number, eq: "van" | "reefer" | "flatbed", day: number) => seasonality(w, i, eq, day).rate;
    // Slow build through winter, a frenzy in late May, dead from August through October.
    expect(rate(mia, "reefer", 20)).toBeLessThan(1.02);
    expect(rate(mia, "reefer", 75)).toBeLessThan(rate(mia, "reefer", 115));
    expect(rate(mia, "reefer", 145)).toBeGreaterThan(1.15);
    expect(rate(mia, "reefer", 270)).toBeLessThan(0.9);
    expect(seasonality(w, mia, "reefer", 145).volume).toBeGreaterThan(seasonality(w, mia, "reefer", 270).volume * 1.5);
    // Georgia's peak comes after Miami's: in July Savannah is still hot while Miami is falling.
    expect(rate(sav, "reefer", 190) - rate(mia, "reefer", 190)).toBeGreaterThan(0.05);
    // Dry van rises with the produce season too, by less; flatbed follows van.
    expect(rate(mia, "van", 145)).toBeGreaterThan(1.05);
    expect(rate(mia, "van", 145)).toBeLessThan(rate(mia, "reefer", 145));
    expect(rate(mia, "flatbed", 145)).toBeGreaterThan(1);
    // Late December slows freight everywhere.
    expect(seasonality(w, mia, "van", 360).volume).toBeLessThan(seasonality(w, mia, "van", 345).volume);
  });

  it("prices destinations: freight into a slack market pays more, and dispatchers price in the empty run out", () => {
    const w = smallWorld(1);
    // Hub 0's vans pile up; hub 1's van market is tight; the national van average sits at 1.
    w.reloadIndex[planIndex(0, 0)] = 0.5;
    w.reloadIndex[planIndex(1, 0)] = 2;
    w.reloadMean[0] = 1;
    w.net.hubs[0]!.imbalance.van = 1;
    w.net.hubs[1]!.imbalance.van = 1;
    expect(reloadFactor(w, 0, "van")).toBeGreaterThan(1.1);
    expect(reloadFactor(w, 1, "van")).toBeLessThan(0.9);
    expect(expectedReloadDeadheadMi(w, 0, "van")).toBeGreaterThan(expectedReloadDeadheadMi(w, 1, "van") * 3);
  });

  it("maps live time at 6 real hours per in-game day", () => {
    expect(liveGameMinutes(6 * 3_600_000, 0, cfg)).toBe(1440);
  });
});

describe("hours of service and dock time", () => {
  /** One truck, one long haul it is sure to win; returns what happened hour by hour. */
  function longHaul(seed: number, c: EconomyConfig = calm, onHour?: (t: Truck, offBefore: number | undefined, shiftBefore: number | null) => void) {
    const w = createWorld({ cfg: c, net, feeds: neutralFeeds, seed });
    const co = formCompany(w, {
      name: "Solo",
      role: "carrier",
      homeHubId: "DAL",
      strategy: "test",
      orders: [{ kind: "bid", maxDeadheadMi: 0, price: { mode: "ceilingPct", pct: 1 } }],
      freePath: true,
      ownerSkill: 0.5, // a typical driver: exactly 50 mph
    });
    const truck = w.trucksByCompany.get(co.id)![0]!;
    const lane = net.lanesFrom[truck.hub]!.reduce((a, b) => (b.miles > a.miles ? b : a));
    const load = testLoad(w, lane);
    w.loads.set(load.id, load);
    runDays(w, 6 / 24); // to the 06:00 round
    expect(truck.status).toBe("loading");
    const loadId = truck.loadId;
    const assignedT = w.t;
    const milesByDutyDay = new Map<number, number>();
    const statuses = new Set<string>();
    let driven = 0;
    for (let h = 0; h < 24 * 6 && truck.loadId === loadId; h++) {
      const before = truck.emptyMi + truck.loadedMi;
      const offBefore = truck.offDutySinceT;
      const shiftBefore = truck.shiftStartT;
      runDays(w, 1 / 24);
      onHour?.(truck, offBefore, shiftBefore);
      statuses.add(truck.status);
      // On delivery the truck may win its next load within the same hour; stop at ours.
      const delivered = truck.loadId !== loadId;
      const delta = delivered ? lane.miles - driven : truck.emptyMi + truck.loadedMi - before;
      driven += delta;
      if (truck.shiftStartT === null) continue; // still at the dock, no duty day opened yet
      const day = truck.shiftStartT;
      milesByDutyDay.set(day, (milesByDutyDay.get(day) ?? 0) + delta);
    }
    return { w, truck, lane, assignedT, deliveredT: w.t, milesByDutyDay: [...milesByDutyDay.values()], statuses };
  }

  it("drives a full duty day's miles at the road's pace and never more", () => {
    const { lane, milesByDutyDay, truck } = longHaul(11);
    expect(lane.miles).toBeGreaterThan(1100);
    expect(truck.status).toBe("idle");
    // 11 hours at the fastest road (an interstate) is the most a day can hold; a full day is at least 11 hours at the slowest.
    for (const m of milesByDutyDay) expect(m).toBeLessThanOrEqual(cfg.hos.drivingHoursPerDay * cfg.roads.routing.mph[0] + 1e-6);
    for (const m of milesByDutyDay.slice(0, -1)) expect(m).toBeGreaterThanOrEqual(cfg.hos.drivingHoursPerDay * cfg.roads.routing.mph[1] * 0.9);
  });

  it("R12 at its defaults leaves today's rule untouched: no field set, the 24-hour reset", () => {
    const { truck, milesByDutyDay } = longHaul(11);
    expect([truck.offDutySinceT, truck.breakShiftT, truck.pauseMin, truck.fuelMi]).toEqual([undefined, undefined, undefined, undefined]);
    expect(milesByDutyDay.length).toBeGreaterThan(1);
  });

  it("R12 at its values: the hours come back only after 10 hours off, with a break and fuel stops on the way", () => {
    const r12: EconomyConfig = { ...calm, hos: { ...calm.hos, restHours: 10, breakMinutes: 30 }, fuel: { ...calm.fuel, stopEveryMi: 400, stopMinutes: 15 } };
    const gaps: number[] = [];
    const { truck, milesByDutyDay, lane } = longHaul(11, r12, (t, offBefore, shiftBefore) => {
      // A new duty day opened this hour: it is at least 10 hours after the truck last drove.
      if (shiftBefore !== null && t.shiftStartT !== shiftBefore && offBefore !== undefined) gaps.push(t.shiftStartT! - offBefore);
      expect(t.shiftDrivenMin).toBeLessThanOrEqual(r12.hos.drivingHoursPerDay * 60 + 1e-6);
    });
    expect(lane.miles).toBeGreaterThan(1100);
    expect(milesByDutyDay.length).toBeGreaterThan(1);
    expect(gaps.length).toBeGreaterThan(0);
    for (const g of gaps) expect(g).toBeGreaterThanOrEqual(10 * 60 - 1e-6);
    expect(truck.breakShiftT).toBeDefined();
    expect(truck.fuelMi).toBeDefined();
  });

  it("adds 1–2 hours loading and 1–2 hours unloading to the trip", () => {
    const { lane, assignedT, deliveredT, milesByDutyDay, statuses } = longHaul(12);
    expect(statuses.has("loaded")).toBe(true);
    expect(statuses.has("unloading")).toBe(true);
    const drivingMin = (lane.miles / cfg.hos.avgMph) * 60;
    const restMin = (milesByDutyDay.length - 1) * (24 - cfg.hos.drivingHoursPerDay) * 60;
    const elapsed = deliveredT - assignedT;
    // Hour-granular stepping can add up to an hour at delivery.
    expect(elapsed).toBeGreaterThanOrEqual(drivingMin + 120);
    expect(elapsed).toBeLessThanOrEqual(drivingMin + restMin + 240 + 60);
  });
});

describe("simulation", () => {
  it("is deterministic: same seed + config → identical results", () => {
    const a = smallWorld(42);
    const b = smallWorld(42);
    runDays(a, 20, ruleBotHook);
    runDays(b, 20, ruleBotHook);
    expect(JSON.stringify(a.metrics.days)).toBe(JSON.stringify(b.metrics.days));
    expect(a.companies.map((c) => c.milesTotal)).toEqual(b.companies.map((c) => c.milesTotal));
  });

  it("diverges with a different seed", () => {
    const a = smallWorld(1);
    const b = smallWorld(2);
    runDays(a, 10, ruleBotHook);
    runDays(b, 10, ruleBotHook);
    expect(JSON.stringify(a.metrics.days)).not.toBe(JSON.stringify(b.metrics.days));
  });

  it("keeps the ledger balanced every tick and moves freight", () => {
    const w = smallWorld(7, true);
    runDays(w, 30, ruleBotHook); // stepHour asserts balance after every tick
    const days = w.metrics.days;
    expect(days).toHaveLength(30);
    expect(days.reduce((s, d) => s + d.delivered, 0)).toBeGreaterThan(500);
    expect(w.ledger.entries.every((e) => e.amount > 0)).toBe(true);
    // Every FD created came from a faucet entry and every FD destroyed went to a sink.
    const faucets = w.ledger.entries.filter((e) => e.kind === "faucet").reduce((s, e) => s + e.amount, 0);
    const sinks = w.ledger.entries.filter((e) => e.kind === "sink").reduce((s, e) => s + e.amount, 0);
    expect(w.ledger.supply()).toBeCloseTo(faucets - sinks, 2);
  });

  it("never lets a truck drive past its company's hours limit in a duty day", () => {
    const w = smallWorld(3);
    for (let h = 0; h < 24 * 5; h++) {
      runDays(w, 1 / 24, ruleBotHook);
      for (const t of w.trucks) {
        if (t.companyId === 0) continue;
        const c = w.companies[t.companyId - 1]!;
        // Legal: 11 hours solo, 22 for a team; a company running over hours gets 4 more.
        const limit = (t.coDriverId ? cfg.safety.hos.teamHours : cfg.hos.drivingHoursPerDay) + (c.policy.hos === "legal" || t.coDriverId ? 0 : cfg.safety.hos.overHours);
        expect(t.shiftDrivenMin).toBeLessThanOrEqual(limit * 60 + 1e-6);
      }
    }
  });

  it("produces a report with every kill-criteria metric", () => {
    const w = smallWorld(5);
    // Long enough for the six-month warm-up the supply check skips and the strategy table's minimum age.
    runDays(w, 200, ruleBotHook);
    const r = buildReport(w);
    expect(r.quarters).toHaveLength(2);
    expect(r.supply.fromGrants).toBeGreaterThan(0);
    expect(r.supply.afterWarmup).toBeGreaterThan(0);
    expect(r.supply.yearOverYear).toBeNull(); // one partial season
    expect(r.strategies.length).toBeGreaterThan(0);
    expect(r.freePath.companies).toBe(120);
  });
});

describe("truck wear and rebuilds", () => {
  it("wears owned trucks with miles; the NPC lessor keeps leased trucks serviced", () => {
    const worn = { ...NEW_WORKHORSE, milesSinceRebuild: 100_000 };
    expect(condition(cfg, NEW_WORKHORSE)).toBe(1);
    expect(condition(cfg, worn)).toBeCloseTo(0.5, 6);
    expect(condition(cfg, { ...worn, milesSinceRebuild: 1e9 })).toBe(0);
    expect(condition(cfg, { ...worn, lease: "npc" })).toBe(cfg.wear.npcLeaseCondition);
  });

  it("makes a worn truck burn more fuel, cost more to maintain, break down more and need a higher rate", () => {
    const worn = { ...NEW_WORKHORSE, milesSinceRebuild: 160_000 };
    expect(effectiveMpg(cfg, worn)).toBeLessThan(effectiveMpg(cfg, NEW_WORKHORSE));
    const fresh = tripCost(cfg, NEW_WORKHORSE, 4, 1000, 1000);
    const tired = tripCost(cfg, worn, 4, 1000, 1000);
    expect(tired.fuel).toBeGreaterThan(fresh.fuel);
    expect(tired.maintenance).toBeGreaterThan(fresh.maintenance);
    expect(breakdownsPer1000Mi(cfg, worn)).toBeGreaterThan(3 * breakdownsPer1000Mi(cfg, NEW_WORKHORSE));
    expect(breakEvenPerMile(cfg, worn, 4, 1000, 100)).toBeGreaterThan(breakEvenPerMile(cfg, NEW_WORKHORSE, 4, 1000, 100) * 1.08);
  });

  it("gives million-mile trucks their fuel bonus: +1% per 5 levels, capped at +4%", () => {
    const veteran = { ...NEW_WORKHORSE, odometer: 1_000_000 };
    expect(effectiveMpg(cfg, veteran) / effectiveMpg(cfg, NEW_WORKHORSE)).toBeCloseTo(1.04, 6);
    expect(effectiveMpg(cfg, { ...NEW_WORKHORSE, odometer: 260_000 }) / effectiveMpg(cfg, NEW_WORKHORSE)).toBeCloseTo(1.01, 6);
  });

  it("rebuilds for FD, takes the truck off the road for two days and restores condition", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 1, keepLedgerEntries: true });
    const co = carrier(w);
    const truck = addTruck(w, co, "owned", "workhorse", "van", false, { odometer: 300_000, milesSinceRebuild: 90_000, builtDay: -700 });
    fund(w, co.id, 20_000);
    const before = w.ledger.balance(companyAccount(co.id));
    expect(applyAction(w, co.id, { type: "rebuild_truck", truckId: truck.id })).toEqual({ ok: true });
    // An old truck costs more to restore: ×1.6 at 300k miles.
    expect(w.ledger.balance(companyAccount(co.id))).toBeCloseTo(before - cfg.wear.rebuildFd.workhorse * 1.6, 2);
    expect(w.ledger.entries.at(-1)).toMatchObject({ to: "sink:rebuild", kind: "sink" });
    expect(truck.status).toBe("repair");
    expect(condition(cfg, truck)).toBe(1);
    runDays(w, 1);
    expect(truck.status).toBe("repair");
    runDays(w, 1.05);
    expect(truck.status).toBe("idle");
    // A nearly-new truck can't be rebuilt, so FD can't be parked in fresh condition.
    expect(applyAction(w, co.id, { type: "rebuild_truck", truckId: truck.id }).ok).toBe(false);
  });

  it("bills owners for breakdowns and delays the trip", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 4, keepLedgerEntries: true });
    populate(w, { freeOwnerOperators: 40, fleets: 20, brokers: 4 });
    runDays(w, 30, ruleBotHook);
    const bills = w.ledger.entries.filter((e) => e.to === "sink:repairs" && e.ref.startsWith("breakdown:"));
    expect(w.metrics.days.reduce((s, d) => s + d.breakdowns, 0)).toBeGreaterThan(bills.length); // leased trucks: delay, no bill
    expect(bills.length).toBeGreaterThan(0);
    for (const b of bills) {
      expect(b.amount).toBeGreaterThanOrEqual(cfg.breakdowns.repairFd[0]);
      expect(b.amount).toBeLessThanOrEqual(cfg.breakdowns.repairFd[1]);
    }
  });
});

describe("facilities", () => {
  it("are bought for FD, pay weekly upkeep and originate freight at their hub", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 2, keepLedgerEntries: true });
    const co = carrier(w);
    fund(w, co.id, 200_000);
    expect(applyAction(w, co.id, { type: "buy_facility", facility: "factory", hubId: "CHI" })).toEqual({ ok: true });
    expect(w.facilitySupply.factory).toBe(cfg.facilities.types.factory.pocCap - 1);
    const f = w.facilities[0]!;
    expect(net.hubs[f.hub]!.id).toBe("CHI");
    runDays(w, 7);
    const upkeep = w.ledger.entries.filter((e) => e.to === "sink:facility_upkeep");
    expect(upkeep).toHaveLength(1);
    expect(upkeep[0]!.amount).toBe(cfg.facilities.types.factory.upkeepPerWeekFd);
    // With no trucks in this world its freight rolls, then goes unsold: no NPC expediter hauls it (0.17.0).
    expect(w.metrics.days.reduce((s, d) => s + d.facilityPosted, 0)).toBeGreaterThan(10);
    expect(w.metrics.days.reduce((s, d) => s + d.expired, 0)).toBeGreaterThan(0);
    expect(w.ledger.entries.some((e) => e.from === "faucet:npc_market")).toBe(false);
    expect([...w.loads.values()].every((l) => l.roundsUnfilled < cfg.board.giveUpAfterRounds + cfg.leverage.localRounds)).toBe(true);
  });

  it("take freight out of the hub's demand, never more than 60% of it", () => {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 3 });
    const co = carrier(w);
    fund(w, co.id, 2_000_000);
    for (let k = 0; k < 6; k++) applyAction(w, co.id, { type: "buy_facility", facility: "warehouse", hubId: "MCO" });
    const hub = net.hubs.findIndex((h) => h.id === "MCO");
    const plan = planFreight(w, 0);
    const demand = hubDemandPerRound(w, hub, "van", 0);
    const player = [...plan.facilityExpected].reduce((a, b) => a + b, 0);
    expect(player).toBeCloseTo(cfg.facilities.maxPlayerShareOfHub * demand, 6); // six warehouses overfill Orlando's van demand
    expect(plan.npcExpected[planIndex(hub, EQUIPMENT.indexOf("van"))]! + player).toBeCloseTo(demand, 6);
    // A seventh facility is over the company cap.
    expect(applyAction(w, co.id, { type: "buy_facility", facility: "warehouse", hubId: "ATL" }).ok).toBe(false);
  });

  it("pay the shipper the sale value and the carrier its rate on delivery", () => {
    const w = createWorld({ cfg: calm, net, feeds: neutralFeeds, seed: 5, keepLedgerEntries: true });
    const shipper = carrier(w, "Shipper");
    fund(w, shipper.id, 200_000);
    applyAction(w, shipper.id, { type: "buy_facility", facility: "warehouse", hubId: "DAL" });
    const hauler = carrier(w, "Hauler");
    for (let k = 0; k < 6; k++) addTruck(w, hauler, "owned", "workhorse", "van");
    // Dallas freight only, and straight back to Dallas after each delivery, so the trucks keep meeting the facility's loads.
    applyAction(w, hauler.id, {
      type: "set_standing_orders",
      orders: [
        { kind: "bid", maxDeadheadMi: 0, originHubs: ["DAL"], price: { mode: "ceilingPct", pct: 1 } },
        { kind: "reposition", afterIdleRounds: 1, to: { hubId: "DAL" } },
      ],
    });
    runDays(w, 10);
    const sales = w.ledger.entries.filter((e) => e.from === "faucet:npc_market" && e.to === companyAccount(shipper.id));
    const paid = w.ledger.entries.filter((e) => e.from === companyAccount(shipper.id) && e.to === companyAccount(hauler.id));
    expect(paid.length).toBeGreaterThan(0);
    expect(sales.length).toBeGreaterThanOrEqual(paid.length);
    expect(shipper.milesTotal).toBeGreaterThan(0); // shipper Miles: 0.15 × load miles
  });
});

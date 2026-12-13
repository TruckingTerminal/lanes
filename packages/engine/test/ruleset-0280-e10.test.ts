import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  cycleLimitMin,
  bookLoad,
  companyAccount,
  createWorld,
  formCompany,
  freeTimesOf,
  stepHour,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";
import { nightPlanOf, townStayOf } from "../src/trips.js";

/**
 * The next ruleset's engine, part 10: under businesses.parking.townOncePerStay, a town night's detour is taken once for a
 * stay (trips.ts moveTrucks, noteTownStay, townStayOf): a truck that has not driven since its night in a town is still in
 * that town at each further night, its leg's miles not added to again; driving on, the next night's town is found afresh.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const ATL = hubIdx("ATL");
const LAX = hubIdx("LAX");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;

// The live levers with the limits on, the region anywhere, no breakdowns, the unlock ladder off.
const CFG: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const OFF = applyLevers(CFG, { "businesses.parking.townOncePerStay": false });
// A day's driving hours: a week with this much left sets out at a leg's start with a full day and spends both mid-leg.
const DAY_HOURS = LIVE.hos.drivingHoursPerDay;
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 };

/** A van load between two hubs' own towns, open, ready now, its pickup open a day and its "Deliver by" six days on. */
function load(w: World, from: number, to: number, over: Partial<Load> = {}): Load {
  const a = PLACE_OF_HUB[from]!;
  const b = PLACE_OF_HUB[to]!;
  const miles = Math.round(placeLegMiles(w, a, b));
  const l: Load = {
    id: w.nextLoadId++, laneId: 0, origin: from, dest: to, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 3,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: a, destPlace: b, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 6 * DAY,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/**
 * A person's company at Dallas whose one van, the owner at the wheel, is booked by hand on Dallas to Atlanta (835 road
 * miles: a day's hours, a rest of hos.restHours mid-leg, then the rest of the leg). Day 2, 06:00.
 */
function onTheRoad(cfg: EconomyConfig, human = true, to = ATL): { w: World; c: Company; truck: Truck; job: Load } {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7, keepLedgerEntries: true });
  w.loads.clear();
  w.t = 2 * DAY + 6 * HOUR;
  const c = formCompany(w, { name: human ? "Mine" : "Bot", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = [BOOK];
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = w.trucksByCompany.get(c.id)?.[0] ?? addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = PLACE_OF_HUB[DAL]!;
  truck.hub = truck.targetHub = DAL;
  const job = load(w, DAL, to);
  expect(bookLoad(w, c, truck, job, 0, true)).toBeNull();
  return { w, c, truck, job };
}

/**
 * A person's truck, its company with the town night (businesses.parking.townByDefault), on Dallas to `to`, every site
 * full, so each night mid-leg is in a town. `weekHours`: the hours of its week left as it sets out.
 */
function inTown(cfg: EconomyConfig, weekHours: number | null, to = ATL, human = true) {
  const r = onTheRoad(cfg, human, to);
  if (human) expect(r.c.nightStop).toBe("town");
  else r.c.nightStop = "town";
  for (const s of r.w.sites) s.parked = s.spaces;
  if (weekHours !== null) {
    r.truck.cycleMin = cycleLimitMin(r.w, r.truck) - weekHours * HOUR;
    r.truck.cycleLastT = r.w.t;
  }
  return r;
}

const nightsBilled = (w: World, truck: Truck) => w.ledger.entries.filter((e) => e.to === "sink:idle_fuel" && e.ref === `rest:${truck.id}`).length;

type Row = { t: number; remainingMi: number; legMiles: number; usualT: number; latestT: number; stay: number | null; billed: number };

/** Hour by hour until the truck's miles left fall below where they stood after its first night in a town (the roll). */
function throughTheStay(w: World, truck: Truck): { rows: Row[]; before: { remainingMi: number; legMiles: number } } {
  let before: { remainingMi: number; legMiles: number } | null = null;
  const rows: Row[] = [];
  for (let h = 0; h < 80; h++) {
    const mi = truck.remainingMi;
    const legMiles = truck.legMiles;
    stepHour(w);
    if (before === null) {
      // The first town night: the leg grows by the detour while the truck stands.
      if (truck.status === "loaded" && legMiles > 1e-6 && truck.legMiles > legMiles + 1e-6) before = { remainingMi: mi, legMiles };
      else continue;
    }
    if (rows.length > 0 && truck.remainingMi < Math.min(rows[0]!.remainingMi, rows[rows.length - 1]!.remainingMi) - 1e-6) return { rows, before };
    const f = freeTimesOf(w, truck)!;
    rows.push({ t: w.t, remainingMi: truck.remainingMi, legMiles: truck.legMiles, usualT: f.usualT, latestT: f.latestT, stay: townStayOf(w, truck), billed: nightsBilled(w, truck) });
  }
  throw new Error("the truck never rolled on from its town");
}

describe("businesses.parking.townOncePerStay: a town night's detour is taken once for a stay", () => {
  it("the switch: off in the base, on in the live levers", () => {
    expect(economyConfig.businesses.parking.townOncePerStay).toBe(false);
    expect(LIVE.businesses.parking.townOncePerStay).toBe(true);
  });

  it("a person's truck mid-leg with its week spent: the leg's miles left never grow over the restart, one night billed; off, they grow at each duty day", () => {
    const { w, truck } = inTown(CFG, DAY_HOURS);
    const { rows } = throughTheStay(w, truck);
    expect(rows.length).toBeGreaterThanOrEqual(30); // the restart's hours
    const first = rows[0]!;
    expect(first.stay).not.toBeNull();
    for (const r of rows) {
      expect(r.remainingMi).toBeCloseTo(first.remainingMi, 6);
      expect(r.legMiles).toBeCloseTo(first.legMiles, 6);
      expect(r.stay).toBe(first.stay);
      // The further nights of the stay bill nothing (sites.ts parkForTheNight: a duty day with no mile driven is the same stop).
      expect(r.billed).toBe(first.billed);
    }
    expect(first.billed).toBeGreaterThanOrEqual(1);

    const off = inTown(OFF, DAY_HOURS);
    const o = throughTheStay(off.w, off.truck);
    expect(o.rows.some((r) => r.remainingMi > o.rows[0]!.remainingMi + 1)).toBe(true);
    expect(o.rows[o.rows.length - 1]!.billed).toBe(o.rows[0]!.billed);
  });

  it("the same truck's usual and latest free times stand at one minute at each hour from its first town night to the roll", () => {
    const { w, truck } = inTown(CFG, DAY_HOURS);
    const { rows } = throughTheStay(w, truck);
    for (const r of rows) {
      expect(r.usualT).toBeCloseTo(rows[0]!.usualT, 6);
      expect(r.latestT).toBeCloseTo(rows[0]!.latestT, 6);
    }
  });

  it("nightPlanOf for the standing truck names the town it stands in, with no further miles off the leg", () => {
    const { w, truck } = inTown(CFG, DAY_HOURS);
    for (let h = 0; h < 30 && townStayOf(w, truck) === null; h++) stepHour(w);
    const stay = townStayOf(w, truck);
    expect(stay).not.toBeNull();
    for (let h = 0; h < 20; h++) {
      expect(nightPlanOf(w, truck)).toEqual({ kind: "town", place: stay, offMi: 0 });
      stepHour(w);
    }
  });

  it("a truck that drives on between two nights takes a new town's detour at the second", () => {
    // Dallas to Los Angeles, two nights mid-leg; a town within reach of both (stopInTownMaxMi raised for this world).
    const { w, truck } = inTown(applyLevers(CFG, { "businesses.parking.stopInTownMaxMi": 1_000 }), null, LAX);
    const nights: { legMiles: number; drovenBefore: number; place: number | null }[] = [];
    let lastOdo = truck.odometer;
    for (let h = 0; h < 72 && truck.status !== "unloading" && truck.status !== "idle"; h++) {
      const legMiles = truck.legMiles;
      const key = truck.legKey;
      stepHour(w);
      if (truck.status === "loaded" && truck.legKey === key && truck.legMiles > legMiles + 1e-6) {
        nights.push({ legMiles: truck.legMiles - legMiles, drovenBefore: truck.odometer - lastOdo, place: townStayOf(w, truck) });
        lastOdo = truck.odometer;
      }
    }
    expect(nights.length).toBeGreaterThanOrEqual(2);
    expect(nights[1]!.drovenBefore).toBeGreaterThan(100);
    expect(nights[1]!.legMiles).toBeGreaterThan(0);
    expect(nights[1]!.place).not.toBeNull();
    expect(nights[1]!.place).not.toBe(nights[0]!.place);
  });

  it("a truck that stands in its own town at a leg's start (Truck.townNight) with its week spent stays a night in that town", () => {
    // Half an hour of its week left: the leg's start rule (hours under a full day, the leg not finished within them, no
    // site with room in reach) keeps it in Dallas for the night.
    const { w, truck } = inTown(CFG, 0.5);
    for (let h = 0; h < 20; h++) {
      stepHour(w);
      if (townStayOf(w, truck) !== null) break;
    }
    const stay = townStayOf(w, truck);
    expect(stay).toBe(truck.place);
    expect(stay).toBe(PLACE_OF_HUB[DAL]);
    const legMiles0 = truck.remainingMi;
    for (let h = 0; h < 24 && w.t - truck.cycleLastT! < w.cfg.hos.restartHours * HOUR - HOUR; h++) {
      expect(townStayOf(w, truck)).toBe(stay);
      expect(nightPlanOf(w, truck)).toEqual({ kind: "town", place: stay, offMi: 0 });
      expect(truck.remainingMi).toBeCloseTo(legMiles0, 6);
      stepHour(w);
    }
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "businesses.parking.townOncePerStay": false })));
  }, 120_000);

  it("a stay in the first town of the list (place 0) holds as any other: the leg's miles stand at the next duty days", () => {
    const { w, truck } = inTown(CFG, DAY_HOURS);
    for (let h = 0; h < 80 && townStayOf(w, truck) === null; h++) stepHour(w);
    expect(townStayOf(w, truck)).not.toBeNull();
    truck.townStay!.place = 0;
    const at = { remainingMi: truck.remainingMi, legMiles: truck.legMiles };
    for (let h = 0; h < 24; h++) {
      stepHour(w);
      expect(townStayOf(w, truck)).toBe(0);
      expect(truck.remainingMi).toBeCloseTo(at.remainingMi, 6);
      expect(truck.legMiles).toBeCloseTo(at.legMiles, 6);
    }
  });
});

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  bookLoad,
  companyAccount,
  createWorld,
  dispatchLogOf,
  dispatchPlan,
  dutyResetAt,
  fleetWouldBook,
  formCompany,
  freeTimesOf,
  stepHour,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";
import { liveWith, MAP_OPENS } from "./freight-ways.js";
import { liveBefore20261225 } from "./live-before-2026-12-25.js";

/**
 * The next ruleset's engine, part 8: canMake's clock (windows.ts Run.start) knows a resting truck's duty reset
 * (windows.restUntilReset), as trips.ts moveTrucks does, so a person's truck's usual and latest free times stand still
 * through its rest, and the dispatcher plans it ahead from the time it will in fact be free.
 */
const LIVE = liveWith(MAP_OPENS);
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const ATL = hubIdx("ATL");
const LAX = hubIdx("LAX");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;

// The live levers with the limits on, the region anywhere, no breakdowns, the unlock ladder off.
const sceneCfg = (base: EconomyConfig): EconomyConfig => ({
  ...base,
  breakdowns: { ...base.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...base.unlockLadder, enabled: false, beta: { ...base.unlockLadder.beta, enabled: false } },
  dispatcher: { ...base.dispatcher, limits: { ...base.dispatcher.limits, enabled: true, defaultRegionMi: null } },
});
const CFG = sceneCfg(LIVE);
const OFF = applyLevers(CFG, { "windows.restUntilReset": false });
// The live set as it ran before 2026-12-25 (live-before-2026-12-25.ts), with a network of its own: its price level and the
// towns of places.ts. There the truck drives 553 miles before its rest; on the live set, whose sites stand at other miles of
// the same road, 323.
const BEFORE = sceneCfg(liveBefore20261225());
const netBefore = buildNetwork(hubs, BEFORE);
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
function onTheRoad(cfg: EconomyConfig, human = true, on = net): { w: World; c: Company; truck: Truck; job: Load } {
  const w = createWorld({ cfg, net: on, feeds: neutralFeeds, seed: 7 });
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
  const job = load(w, DAL, ATL);
  expect(bookLoad(w, c, truck, job, 0, true)).toBeNull();
  return { w, c, truck, job };
}

/** Steps the world to the first hour the truck stands on its loaded leg off duty, its reset ahead and miles to go. */
function toTheRest(w: World, truck: Truck): void {
  for (let h = 0; h < 30; h++) {
    const mi = truck.remainingMi;
    stepHour(w);
    const reset = dutyResetAt(w, truck);
    if (truck.status === "loaded" && truck.remainingMi > 1 && truck.remainingMi === mi && reset !== null && reset > w.t) return;
  }
  throw new Error("the truck never stopped for its rest");
}

/** The free times at each hour from now to the end of the truck's rest (the hours whose start is before the reset). */
function throughTheRest(w: World, truck: Truck): { t: number; usualT: number; latestT: number; planned: boolean }[] {
  const out: { t: number; usualT: number; latestT: number; planned: boolean }[] = [];
  const reset = dutyResetAt(w, truck)!;
  while (w.t < reset) {
    const f = freeTimesOf(w, truck)!;
    out.push({ t: w.t, usualT: f.usualT, latestT: f.latestT, planned: dispatchPlan(w, truck) !== null });
    stepHour(w);
  }
  return out;
}

describe("windows.restUntilReset: the run knows a resting truck's reset", () => {
  it("is off in the base config and on in the live levers; it can be set by its config path", () => {
    expect(economyConfig.windows.restUntilReset).toBe(false);
    expect(LIVE.windows.restUntilReset).toBe(true);
    expect(OFF.windows.restUntilReset).toBe(false);
  });

  // On the live set the truck, 323 miles on at its rest, makes its fuel stop (every fuel.stopEveryMi) in the hour after it,
  // with over fuel.stopEveryMi still to go: the run counts its stops from the miles left (Run.drive), so it counts the one
  // just made as still to come, and the times stand one stop later. Before, no stop falls in that hour.
  it.each([
    ["the live set", CFG, net, CFG.fuel.stopMinutes],
    ["the live set before 2026-12-25", BEFORE, netBefore, 0],
  ] as const)("%s: through the rest the usual and the latest free times stand at one minute, switch on; off, they move later hour by hour; when the rest ends they stand where they stood, a fuel stop made in that hour apart", (_, cfg, roads, stop) => {
    const on = onTheRoad(cfg, true, roads);
    toTheRest(on.w, on.truck);
    const rows = throughTheRest(on.w, on.truck);
    expect(rows.length).toBeGreaterThanOrEqual(5);
    for (const r of rows) {
      expect(r.usualT).toBeCloseTo(rows[0]!.usualT, 6);
      expect(r.latestT).toBeCloseTo(rows[0]!.latestT, 6);
    }
    // The rest over, the truck on the road again: the times as they stood, and the fuel stop where one was made.
    const sinceFuel = on.truck.fuelMi!;
    stepHour(on.w);
    expect(on.truck.fuelMi! < sinceFuel).toBe(stop > 0);
    expect(on.truck.status).toBe("loaded");
    const after = freeTimesOf(on.w, on.truck)!;
    expect(Math.abs(after.usualT - rows[0]!.usualT - stop)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.latestT - rows[0]!.latestT - stop)).toBeLessThanOrEqual(1);

    const off = onTheRoad(applyLevers(cfg, { "windows.restUntilReset": false }), true, roads);
    toTheRest(off.w, off.truck);
    const late = throughTheRest(off.w, off.truck);
    expect(late.length).toBe(rows.length);
    for (let k = 1; k < late.length; k++) {
      expect(late[k]!.usualT).toBeCloseTo(late[k - 1]!.usualT + HOUR, 6);
      expect(late[k]!.latestT).toBeGreaterThan(late[k - 1]!.latestT);
    }
    // Off, every reading in the rest is later than the switch's.
    for (const r of late) expect(r.usualT).toBeGreaterThanOrEqual(rows[0]!.usualT - 1e-6);
    expect(late[late.length - 1]!.usualT).toBeGreaterThan(rows[0]!.usualT + 3 * HOUR);
  });

  it("the world stepped on: the truck is free within the range the answer gave during the rest (the unloading at its own draw)", () => {
    const { w, truck, job } = onTheRoad(CFG);
    toTheRest(w, truck);
    const said = freeTimesOf(w, truck)!;
    // On through the delivery: while unloading, the reading is the minute the truck will be free (the dwell as drawn).
    let freeT: number | null = null;
    for (let h = 0; h < 30 && freeT === null; h++) {
      stepHour(w);
      if (truck.status === "unloading" && truck.loadId === job.id) freeT = freeTimesOf(w, truck)!.usualT;
      if (truck.status === "idle" && freeT === null) freeT = w.t; // free within the hour: at most its end
    }
    expect(freeT).not.toBeNull();
    expect(job.status).not.toBe("open");
    expect(freeT!).toBeLessThanOrEqual(said.latestT + 1e-6);
    // The usual time counts the unloading at the middle of its range; the draw may fall under it by up to half the range.
    const halfUnload = (w.cfg.dwell.unloadMinutes[1] - w.cfg.dwell.unloadMinutes[0]) / 2;
    expect(freeT!).toBeGreaterThanOrEqual(said.usualT - halfUnload - 1e-6);
  });

  it("the dispatcher plans the truck at the look where its usual free time first comes within planAheadHoursHuman, during the rest, switch on; off, not in the rest", () => {
    // The live set before 2026-12-25: at its price level no load the rounds post pays enough for the look to book it ahead,
    // which would end the plan before the rest does.
    const hours = BEFORE.windows.planAheadHoursHuman * HOUR;
    const on = onTheRoad(BEFORE, true, netBefore);
    toTheRest(on.w, on.truck);
    const rows = throughTheRest(on.w, on.truck);
    const first = rows.findIndex((r) => r.planned);
    expect(first).toBeGreaterThan(0);
    expect(rows[first]!.usualT - rows[first]!.t).toBeLessThanOrEqual(hours);
    expect(rows[first - 1]!.usualT - rows[first - 1]!.t).toBeGreaterThan(hours);
    for (const r of rows.slice(first)) expect(r.planned).toBe(true);

    const off = onTheRoad(applyLevers(BEFORE, { "windows.restUntilReset": false }), true, netBefore);
    toTheRest(off.w, off.truck);
    expect(throughTheRest(off.w, off.truck).some((r) => r.planned)).toBe(false);
  });

  it("the look's booking for the truck falls at the minute fleetWouldBook named an hour or more before, during the rest", () => {
    // The live set before 2026-12-25: its truck rests far enough on that the look falls in the rest. On the live set it rests
    // sooner, and its free time comes within the look's hours only once it drives again (ruleset-0280-e9.test.ts has this
    // test on the live set, through a restart).
    const { w, c, truck } = onTheRoad(BEFORE, true, netBefore);
    toTheRest(w, truck);
    // At Atlanta, where the truck will be free: a long load at a high Book now, ready from the usual free time on.
    const said = freeTimesOf(w, truck)!;
    const next = load(w, ATL, LAX, { bookNow: 30, readyT: said.usualT, latestPickupT: said.latestT + DAY, latestDeliveryT: said.latestT + 8 * DAY });
    const reset = dutyResetAt(w, truck)!;
    let named: { at: number; lookT: number } | null = null;
    while (w.t < reset && !(truck.nextLoadId === next.id)) {
      const ans = fleetWouldBook(w, c).get(truck.id);
      if (ans && ans.loadId === next.id && named === null) named = { at: w.t, lookT: ans.lookT };
      stepHour(w);
    }
    expect(named).not.toBeNull();
    expect(named!.lookT - named!.at).toBeGreaterThanOrEqual(HOUR);
    expect(truck.nextLoadId).toBe(next.id);
    const e = dispatchLogOf(w, c.id).find((x): x is Extract<DispatchLogEntry, { kind: "book" }> => x.kind === "book" && x.loadId === next.id)!;
    expect(e.t).toBe(named!.lookT);
    expect(e.t).toBeLessThan(reset);
  });

  it("an AI company's truck: the times move with the rest as before, the switch on", () => {
    const bot = onTheRoad(CFG, false);
    toTheRest(bot.w, bot.truck);
    const rows = throughTheRest(bot.w, bot.truck);
    for (let k = 1; k < rows.length; k++) expect(rows[k]!.usualT).toBeCloseTo(rows[k - 1]!.usualT + HOUR, 6);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_212 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "windows.restUntilReset": false })));
  }, 120_000);
});

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  cycleLimitMin,
  Run,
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

/**
 * The next ruleset's engine, part 9: under windows.restUntilReset, canMake's clock (windows.ts Run.start, Run.weekBack)
 * knows when a truck standing with its week's hours spent gets them back, as trips.ts drivingMinutesLeft gives them back
 * (the first hour's start, or duty reset, at or after hos.restartHours past its last driven minute), so a person's truck's
 * usual and latest free times stand still through its restart, and the dispatcher plans it ahead from them.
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
const OFF = applyLevers(CFG, { "windows.restUntilReset": false });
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
function onTheRoad(cfg: EconomyConfig, human = true): { w: World; c: Company; truck: Truck; job: Load } {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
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

/**
 * A person's (or a bot's) truck on Dallas to Atlanta with eight hours of its week left as it sets out. Its company stops
 * at a site or on the shoulder at night (nightStop unset), so its leg's miles stand while it waits.
 */
function weekNearlySpent(cfg: EconomyConfig, human = true) {
  const r = onTheRoad(cfg, human);
  delete r.c.nightStop;
  r.truck.cycleMin = cycleLimitMin(r.w, r.truck) - 8 * HOUR;
  r.truck.cycleLastT = r.w.t;
  return r;
}

const restartMin = LIVE.hos.restartHours * HOUR;
const weekSpent = (w: World, t: Truck) => cycleLimitMin(w, t) - (t.cycleMin ?? 0) <= 1e-9 && t.cycleLastT !== undefined && w.t - t.cycleLastT < restartMin;

/** Steps the world to the first hour the truck stands on its loaded leg with its week spent and miles to go. */
function toTheRestart(w: World, truck: Truck): void {
  for (let h = 0; h < 30; h++) {
    const mi = truck.remainingMi;
    stepHour(w);
    if (truck.status === "loaded" && truck.remainingMi > 1 && truck.remainingMi === mi && weekSpent(w, truck)) return;
  }
  throw new Error("the truck never stood for its restart");
}

/** The free times at each hour from now while the truck stands with its week spent, and the hour it set out again. */
function throughTheRestart(w: World, truck: Truck): { rows: { t: number; usualT: number; latestT: number; planned: boolean; booked: boolean }[]; setOut: number } {
  const rows: { t: number; usualT: number; latestT: number; planned: boolean; booked: boolean }[] = [];
  for (let h = 0; h < 48; h++) {
    const f = freeTimesOf(w, truck)!;
    if (weekSpent(w, truck)) rows.push({ t: w.t, usualT: f.usualT, latestT: f.latestT, planned: dispatchPlan(w, truck) !== null, booked: truck.nextLoadId !== undefined });
    const mi = truck.remainingMi;
    const hourStart = w.t;
    stepHour(w);
    if (truck.remainingMi < mi) return { rows, setOut: hourStart };
  }
  throw new Error("the truck never set out again");
}

describe("windows.restUntilReset: the run knows when a spent week comes back", () => {
  it("through the restart the usual and the latest free times stand at one minute, switch on; off, they move later hour by hour", () => {
    const on = weekNearlySpent(CFG);
    toTheRestart(on.w, on.truck);
    const a = throughTheRestart(on.w, on.truck);
    expect(a.rows.length).toBeGreaterThanOrEqual(20);
    for (const r of a.rows) {
      expect(r.usualT).toBeCloseTo(a.rows[0]!.usualT, 6);
      expect(r.latestT).toBeCloseTo(a.rows[0]!.latestT, 6);
    }
    // On the road again an hour: the times as they stood, but for a fuel stop the run counts on the miles left (Run.drive
    // takes floor(mi / fuel.stopEveryMi) stops), which an hour's miles can take one off.
    const after = freeTimesOf(on.w, on.truck)!;
    const fuelStop = on.w.cfg.fuel.stopMinutes;
    expect(Math.abs(after.usualT - a.rows[0]!.usualT)).toBeLessThanOrEqual(fuelStop + 1);
    expect(Math.abs(after.latestT - a.rows[0]!.latestT)).toBeLessThanOrEqual(fuelStop + 1);

    const off = weekNearlySpent(OFF);
    toTheRestart(off.w, off.truck);
    const b = throughTheRestart(off.w, off.truck);
    expect(b.rows.length).toBe(a.rows.length);
    for (let k = 1; k < b.rows.length; k++) {
      expect(b.rows[k]!.usualT).toBeCloseTo(b.rows[k - 1]!.usualT + HOUR, 6);
      expect(b.rows[k]!.latestT).toBeGreaterThan(b.rows[k - 1]!.latestT);
    }
    expect(b.rows[b.rows.length - 1]!.usualT).toBeGreaterThan(a.rows[0]!.usualT + 12 * HOUR);
  });

  it("the world stepped on: the truck sets out in the hour starting at the minute the run stood until, and is free within the range the answer gave during the restart", () => {
    const { w, truck, job } = weekNearlySpent(CFG);
    toTheRestart(w, truck);
    const back = Run.weekBack(w, truck.cycleLastT! + restartMin, dutyResetAt(w, truck));
    // In this world the week comes back at the first hour's start past the restart's hours (the duty resets fall later).
    expect(back.t).toBe(Math.ceil((truck.cycleLastT! + restartMin) / HOUR) * HOUR);
    expect(back.day).toBe(true);
    const said = freeTimesOf(w, truck)!;
    const { setOut } = throughTheRestart(w, truck);
    expect(setOut).toBe(back.t);
    let freeT: number | null = null;
    for (let h = 0; h < 30 && freeT === null; h++) {
      if (truck.status === "unloading" && truck.loadId === job.id) freeT = freeTimesOf(w, truck)!.usualT;
      else stepHour(w);
      if (truck.status === "idle" && freeT === null) freeT = w.t;
    }
    expect(freeT).not.toBeNull();
    expect(freeT!).toBeLessThanOrEqual(said.latestT + 1e-6);
    const halfUnload = (w.cfg.dwell.unloadMinutes[1] - w.cfg.dwell.unloadMinutes[0]) / 2;
    expect(freeT!).toBeGreaterThanOrEqual(said.usualT - halfUnload - 1e-6);
  });

  it("the plan ahead opens during the restart at the hour the usual free time first comes within planAheadHoursHuman, switch on; off, not in the restart", () => {
    const hours = CFG.windows.planAheadHoursHuman * HOUR;
    const on = weekNearlySpent(CFG);
    toTheRestart(on.w, on.truck);
    const { rows } = throughTheRestart(on.w, on.truck);
    const first = rows.findIndex((r) => r.planned);
    expect(first).toBeGreaterThan(0);
    expect(rows[first]!.usualT - rows[first]!.t).toBeLessThanOrEqual(hours);
    expect(rows[first - 1]!.usualT - rows[first - 1]!.t).toBeGreaterThan(hours);
    // From then on the truck is planned until the look books its next load.
    for (const r of rows.slice(first)) expect(r.planned || r.booked).toBe(true);

    const off = weekNearlySpent(OFF);
    toTheRestart(off.w, off.truck);
    expect(throughTheRestart(off.w, off.truck).rows.some((r) => r.planned)).toBe(false);
  });

  it("the look's booking for the truck falls at the minute fleetWouldBook named an hour or more before, during the restart", () => {
    const { w, c, truck } = weekNearlySpent(CFG);
    toTheRestart(w, truck);
    const said = freeTimesOf(w, truck)!;
    const next = load(w, ATL, LAX, { bookNow: 30, readyT: said.usualT, latestPickupT: said.latestT + DAY, latestDeliveryT: said.latestT + 8 * DAY });
    const back = Run.weekBack(w, truck.cycleLastT! + restartMin, dutyResetAt(w, truck)).t;
    let named: { at: number; lookT: number } | null = null;
    while (w.t < back && truck.nextLoadId !== next.id) {
      const ans = fleetWouldBook(w, c).get(truck.id);
      if (ans && ans.loadId === next.id && named === null) named = { at: w.t, lookT: ans.lookT };
      stepHour(w);
    }
    expect(named).not.toBeNull();
    expect(named!.lookT - named!.at).toBeGreaterThanOrEqual(HOUR);
    expect(truck.nextLoadId).toBe(next.id);
    const e = dispatchLogOf(w, c.id).find((x): x is Extract<DispatchLogEntry, { kind: "book" }> => x.kind === "book" && x.loadId === next.id)!;
    expect(e.t).toBe(named!.lookT);
    expect(e.t).toBeLessThan(back);
  });

  it("Run.weekBack: the first hour's start at or after the restart's end, or a duty reset before it, and whether a day has opened by then", () => {
    const w = createWorld({ cfg: CFG, net, feeds: neutralFeeds, seed: 7 });
    const rest = CFG.hos.restHours * HOUR;
    // A duty reset 20 minutes past the restart's end and before the next hour's start: the week comes back at it.
    expect(Run.weekBack(w, 1000 * HOUR + 30, 1000 * HOUR + 50 - 2 * rest)).toEqual({ t: 1000 * HOUR + 50, day: true });
    // Every duty reset before the restart's end: the next hour's start, a day opened.
    expect(Run.weekBack(w, 1000 * HOUR + 30, 990 * HOUR)).toEqual({ t: 1001 * HOUR, day: true });
    // On the hour: that minute.
    expect(Run.weekBack(w, 1000 * HOUR, 999 * HOUR)).toEqual({ t: 1000 * HOUR, day: true });
    // No duty reset by then: the day's hours as they stand.
    expect(Run.weekBack(w, 1000 * HOUR + 30, 1002 * HOUR)).toEqual({ t: 1001 * HOUR, day: false });
  });

  it("an AI company's truck: the times move with the restart as before, the switch on", () => {
    const bot = weekNearlySpent(CFG, false);
    toTheRestart(bot.w, bot.truck);
    const { rows } = throughTheRestart(bot.w, bot.truck);
    for (let k = 1; k < rows.length; k++) expect(rows[k]!.usualT).toBeCloseTo(rows[k - 1]!.usualT + HOUR, 6);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_213 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "windows.restUntilReset": false })));
  }, 120_000);
});

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  bookLoad,
  cardBreakEvenAt,
  cheapOutBelow,
  companyAccount,
  createWorld,
  dayOf,
  desperation,
  dispatchLogOf,
  dispatchPlan,
  dispatcherWouldBid,
  dispatcherWouldBook,
  floorRate,
  formCompany,
  offAtHomeTrucks,
  payingMoves,
  planReadyWait,
  readyWaitPerMile,
  roundT,
  runBoardRound,
  startHomeTime,
  stepHour,
  teamOf,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 7: the wait for a load ready on a later day counts in the floor's test
 * (dispatcher.limits.readyWaitFloor: the look, the bid loop and the readers, from standingOrders.ts readyWaitPerMile); no
 * idle fuel on days off only for a day that began with the driver on days off (labor.homeRun.noIdleFuelOnDaysOff,
 * Staff.daysOffFromT); and a look after the round's new freight (dispatcher.limits.lookAfterRound, board.ts autoBook).
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const OKC = hubIdx("OKC");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;

// The live levers with the limits on, the region anywhere, no breakdowns, the unlock ladder off.
const CFG: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const WAIT_OFF = applyLevers(CFG, { "dispatcher.limits.readyWaitFloor.enabled": false });
const AFTER_OFF = applyLevers(CFG, { "dispatcher.limits.lookAfterRound.enabled": false });
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.3 };
const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 250, price: { mode: "breakEvenPlus", pct: 0.1 } };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 };
const ROUND = 2 * DAY + 6 * HOUR; // a round's minute (boardRoundHours 6 and 18)

/** A world with no loads, its clock at `t` (default day 2, 08:00: a look's hour between rounds). */
function world(cfg: EconomyConfig = CFG, t = 2 * DAY + 8 * HOUR): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  w.loads.clear();
  w.t = t;
  return w;
}

/** A carrier at Dallas with one owned van, its owner at the wheel, idle for two hours. */
function carrier(w: World, orders: StandingOrder[], human = true, name = human ? "Mine" : "Bot"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = DALLAS;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - 2 * HOUR;
  return { c, truck };
}

/** A van load from `from` to `to` (Dallas to Houston by default), open, with no window unless `over` gives one. */
function load(w: World, over: Partial<Load> = {}, from = DAL, to = HOU): Load {
  const fromPlace = PLACE_OF_HUB[from]!;
  const toPlace = PLACE_OF_HUB[to]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === from && l.dest === to);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: from, dest: to, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A load ready on `day` at `hour`, its pickup open a day from then and its "Deliver by" five days on. */
const readyOn = (day: number, hour: number): Partial<Load> => {
  const readyT = day * DAY + hour * HOUR;
  return { readyT, latestPickupT: readyT + DAY, latestDeliveryT: readyT + 5 * DAY };
};

type BidEntry = Extract<DispatchLogEntry, { kind: "bid" }>;
type BookEntry = Extract<DispatchLogEntry, { kind: "book" }>;
const bidEntry = (w: World, c: Company, loadId: number) => dispatchLogOf(w, c.id).find((e): e is BidEntry => e.kind === "bid" && e.loadId === loadId);
const bookEntry = (w: World, c: Company, loadId: number) => dispatchLogOf(w, c.id).find((e): e is BookEntry => e.kind === "book" && e.loadId === loadId);
const has = (t: Truck, l: Load) => t.loadId === l.id || t.nextLoadId === l.id;

/** The look's floor on a load for an idle truck where it stands now (the floor order's margin as desperation leaves it). */
function lookFloor(w: World, c: Company, at: Truck, l: Load): number {
  const be = cardBreakEvenAt(w, at, l, teamOf(w, c));
  return floorRate(w, l, be, FLOOR as Extract<StandingOrder, { kind: "floor" }>, desperation(w, c, at), cheapOutBelow(w, FLOOR as Extract<StandingOrder, { kind: "floor" }>));
}

// --- 1. The wait for a load ready on a later day counts in the floor's test ------------------------------------------

describe("item 1: the wait for a load ready on a later day counts in the floor's test (dispatcher.limits.readyWaitFloor)", () => {
  it("is off in the base config and on in the live levers; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.readyWaitFloor?.enabled).toBe(false);
    expect(LIVE.dispatcher.limits.readyWaitFloor?.enabled).toBe(true);
    expect(WAIT_OFF.dispatcher.limits.readyWaitFloor?.enabled).toBe(false);
  });

  it("the figure: the hours from arrival to the ready time at the routing time value times the team's skill, per loaded mile; 0 for a load ready on the day read, a team with no skill, an AI company and the switch off", () => {
    const w = world();
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const bot = carrier(w, [FLOOR, BID, BOOK], false);
    const L = load(w, readyOn(3, 20));
    const team = teamOf(w, me.c);
    expect(team.skill).toBeGreaterThan(0);
    const fig = readyWaitPerMile(w, me.c, L, 0, team, w.t, 2);
    expect(fig).toBeCloseTo(((L.readyT! - w.t) / HOUR) * w.cfg.roads.routing.timeValueFdPerHour * team.skill / L.miles, 9);
    // 100 empty miles: the arrival is that much later and the wait that much shorter.
    expect(readyWaitPerMile(w, me.c, L, 100, team, w.t, 2)).toBeCloseTo(((L.readyT! - w.t - (100 / w.cfg.hos.avgMph) * HOUR) / HOUR) * w.cfg.roads.routing.timeValueFdPerHour * team.skill / L.miles, 9);
    expect(readyWaitPerMile(w, me.c, L, 0, team, w.t, 3)).toBe(0); // ready on the day read
    expect(readyWaitPerMile(w, me.c, L, 0, { ...team, skill: 0 }, w.t, 2)).toBe(0);
    expect(readyWaitPerMile(w, bot.c, L, 0, teamOf(w, bot.c), w.t, 2)).toBe(0);
    const off = world(WAIT_OFF);
    const o = carrier(off, [FLOOR, BID, BOOK]);
    expect(readyWaitPerMile(off, o.c, load(off, readyOn(3, 20)), 0, teamOf(off, o.c), off.t, 2)).toBe(0);
  });

  /** One load in reach, ready late tomorrow, its Book now just over the look's floor and its ceiling just over that. */
  function lateLoad(cfg: EconomyConfig) {
    const w = world(cfg);
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const L = load(w, readyOn(3, 20));
    const fl = lookFloor(w, me.c, me.truck, L);
    L.bookNow = fl * 1.001;
    L.ceiling = fl * 1.002;
    return { w, me, L, fl };
  }

  it("off: the look books a load ready late tomorrow at a Book now just over the floor, and the truck waits for it; the bid loop bids on it and the readers say it pays here", () => {
    const { w, me, L } = lateLoad(WAIT_OFF);
    const ans = dispatcherWouldBid(w, me.c, me.truck)!;
    expect(ans.bids.some((b) => b.loadId === L.id)).toBe(true);
    expect(ans.bids.every((b) => b.readyWaitPerMile === undefined)).toBe(true);
    expect(payingMoves(w, me.c, me.truck).here()).toBe(true);
    const why = whySits(w, me.truck);
    expect(why.load?.id).toBe(L.id);
    expect(why.limit).toBeNull();
    expect(why.readyWaitPerMile).toBeUndefined();
    expect(dispatcherWouldBook(w, me.c, me.truck)?.loadId).toBe(L.id);
    autoBook(w);
    expect(has(me.truck, L)).toBe(true);
    expect(L.readyT!).toBeGreaterThan(w.t + DAY);
    expect(bookEntry(w, me.c, L.id)!.readyWaitPerMile).toBeUndefined();
  });

  it("on: the look leaves it, the bid loop places no bid (its floor with the wait over the ceiling), and the readers say it does not pay here", () => {
    const { w, me, L } = lateLoad(CFG);
    expect(dispatcherWouldBook(w, me.c, me.truck)).toBeNull();
    const ans = dispatcherWouldBid(w, me.c, me.truck)!;
    expect(ans.skip).toBeNull();
    expect(ans.bids).toEqual([]);
    const why0 = ans.wont.get(L.id);
    expect(why0?.kind).toBe("floor");
    if (why0?.kind === "floor") {
      expect(why0.readyWaitPerMile!).toBeGreaterThan(0);
      expect(why0.floorRate).toBeLessThanOrEqual(why0.mostRate);
      expect(why0.floorRate + why0.readyWaitPerMile!).toBeGreaterThan(why0.mostRate);
    }
    expect(payingMoves(w, me.c, me.truck).here()).toBe(false);
    const why = whySits(w, me.truck);
    expect(why.load?.id).toBe(L.id);
    expect(why.limit).toBe("margin");
    expect(why.readyWaitPerMile!).toBeGreaterThan(0);
    expect(why.shortPerMile).toBeCloseTo(why.floor + why.readyWaitPerMile! - L.ceiling, 9);
    autoBook(w);
    expect(L.status).toBe("open");
    expect(me.truck.status).toBe("idle");
    // The round: no bid placed.
    w.t = roundT(w, w.round + 1);
    runBoardRound(w);
    expect(bidEntry(w, me.c, L.id)).toBeUndefined();
    expect(has(me.truck, L)).toBe(false);
  });

  it("on: a load that clears the floor with the wait added is booked, and the entry and the answer give the wait beside the floor without it", () => {
    const w = world();
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const L = load(w, readyOn(3, 20));
    const fl = lookFloor(w, me.c, me.truck, L);
    const plan = dispatchPlan(w, me.truck)!;
    const wait = planReadyWait(w, me.c, L, 0, teamOf(w, me.c), plan, dayOf(w.t, w.cfg));
    expect(wait).toBeGreaterThan(0);
    L.bookNow = (fl + wait) * 1.001;
    autoBook(w);
    expect(has(me.truck, L)).toBe(true);
    const e = bookEntry(w, me.c, L.id)!;
    expect(e.floorRate).toBeCloseTo(fl, 9);
    expect(e.readyWaitPerMile).toBeCloseTo(wait, 9);
    expect(e.bookNow!).toBeGreaterThanOrEqual(e.floorRate! + e.readyWaitPerMile!);
  });

  it("on: the next look's answer gives the wait it tests, and Book now clears the floor with it", () => {
    const w = world();
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const L = load(w, readyOn(3, 20));
    L.bookNow = 25;
    const b = dispatcherWouldBook(w, me.c, me.truck)!;
    expect(b.loadId).toBe(L.id);
    expect(b.readyWaitPerMile!).toBeGreaterThan(0);
    expect(b.bookNow).toBeGreaterThanOrEqual(b.floorRate + b.readyWaitPerMile!);
  });

  it("on: a load that clears the floor with the wait is bid on, the ask at least the floor plus the wait, as the answer and the log's entry give them", () => {
    const w = world();
    const me = carrier(w, [FLOOR, BID]);
    const L = load(w, readyOn(3, 20));
    const ans = dispatcherWouldBid(w, me.c, me.truck)!;
    const b = ans.bids.find((x) => x.loadId === L.id)!;
    expect(b.readyWaitPerMile!).toBeGreaterThan(0);
    expect(b.rate).toBeGreaterThanOrEqual(b.floor + b.readyWaitPerMile! - 1e-9);
    w.t = roundT(w, w.round + 1);
    runBoardRound(w);
    const e = bidEntry(w, me.c, L.id)!;
    expect(e.readyWaitPerMile!).toBeGreaterThan(0);
    expect(e.rate).toBeGreaterThanOrEqual(e.floorRate! + e.readyWaitPerMile! - 1e-9);
    expect(e.result).toBe("won");
  });

  it("on: a load ready later today is tested as before: booked just over the floor, with no wait in the test or the entry", () => {
    for (const cfg of [CFG, WAIT_OFF]) {
      const w = world(cfg);
      const me = carrier(w, [FLOOR, BID, BOOK]);
      const L = load(w, readyOn(2, 20));
      L.bookNow = lookFloor(w, me.c, me.truck, L) * 1.001;
      expect(readyWaitPerMile(w, me.c, L, 0, teamOf(w, me.c), w.t, 2)).toBe(0);
      autoBook(w);
      expect(has(me.truck, L)).toBe(true);
      expect(bookEntry(w, me.c, L.id)!.readyWaitPerMile).toBeUndefined();
    }
  });

  /** A truck on its way to a pickup at Oklahoma City for a load to Dallas, planned from its usual free time. */
  function onAJob(cfg: EconomyConfig) {
    const w = world({ ...cfg, windows: { ...cfg.windows, planAheadHoursHuman: 48 } });
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const job = load(w, { bookNow: 3 }, OKC, DAL);
    expect(bookLoad(w, me.c, me.truck, job, 200, true)).toBeNull();
    const plan = dispatchPlan(w, me.truck)!;
    expect(plan.ahead).toBe(true);
    expect(plan.usualT).toBeDefined();
    return { w, me, plan };
  }

  it("a truck planned from its usual free time: a load ready on a later day than that time's day counts the wait from it, switch on; one ready on that day is tested as before", () => {
    for (const cfg of [WAIT_OFF, CFG]) {
      const on = cfg === CFG;
      const { w, me, plan } = onAJob(cfg);
      const day = dayOf(plan.usualT!, w.cfg);
      const later = load(w, readyOn(day + 1, 20));
      const team = teamOf(w, me.c);
      const wait = planReadyWait(w, me.c, later, 0, team, plan, dayOf(w.t, w.cfg));
      if (on) {
        expect(wait).toBeCloseTo(readyWaitPerMile(w, me.c, later, 0, team, plan.usualT!, day), 9);
        expect(wait).toBeCloseTo(((later.readyT! - plan.usualT!) / HOUR) * w.cfg.roads.routing.timeValueFdPerHour * team.skill / later.miles, 9);
      } else expect(wait).toBe(0);
      later.bookNow = lookFloor(w, me.c, plan.at, later) * 1.001;
      autoBook(w);
      expect(has(me.truck, later)).toBe(!on);
    }
    // Ready on the usual time's own day: no wait, booked as before.
    const { w, me, plan } = onAJob(CFG);
    const sameDay = load(w, { readyT: plan.usualT! + 30, latestPickupT: plan.usualT! + DAY, latestDeliveryT: plan.usualT! + 5 * DAY });
    if (dayOf(sameDay.readyT!, w.cfg) === dayOf(plan.usualT!, w.cfg)) {
      expect(planReadyWait(w, me.c, sameDay, 0, teamOf(w, me.c), plan, dayOf(w.t, w.cfg))).toBe(0);
      sameDay.bookNow = lookFloor(w, me.c, plan.at, sameDay) * 1.001;
      autoBook(w);
      expect(has(me.truck, sameDay)).toBe(true);
    }
  });

  it("a truck planned ahead with no usual free time counts no wait", () => {
    const { w, me, plan } = onAJob(CFG);
    const bare = { ...plan, usualT: undefined };
    const later = load(w, readyOn(dayOf(plan.startT, w.cfg) + 1, 20));
    expect(planReadyWait(w, me.c, later, 0, teamOf(w, me.c), bare, dayOf(w.t, w.cfg))).toBe(0);
  });
});

// --- 2. No idle fuel on days off: only for a day that began on days off ---------------------------------------------

describe("item 2: no idle fuel on days off, only for a day that began with the driver on days off (labor.homeRun.noIdleFuelOnDaysOff)", () => {
  const ON = applyLevers(CFG, { "labor.homeRun.noIdleFuelOnDaysOff": true });
  const HOME3: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 3 };
  const idleFuel = (w: World) => (w.ledger.totals.get("sink:idle_fuel") ?? 0) / 100;

  /** The idle fuel charged at the end of each day from `t`'s day through `t`'s day plus `days`, days off ordered at `t`. */
  function fuelByDay(cfg: EconomyConfig, t: number, days: number, drove = false): number[] {
    const w = world(cfg, t);
    const me = carrier(w, [HOME3]);
    const d = w.staff[me.truck.driverId - 1]!;
    if (drove) d.drivenMinToday = 120;
    startHomeTime(w, me.c, me.truck);
    const out: number[] = [];
    const first = dayOf(t, w.cfg);
    for (let day = first; day <= first + days; day++) {
      // Step to the day's last hour, then over its end.
      while (w.t < (day + 1) * DAY - HOUR) stepHour(w);
      const before = idleFuel(w);
      stepHour(w);
      out.push(idleFuel(w) - before);
    }
    return out;
  }

  it("startHomeTime keeps when the days off began: now, or the next day's first minute for a driver who drove that day; with the switch off, nothing is kept", () => {
    const w = world(ON, 2 * DAY + 15 * HOUR);
    const me = carrier(w, [HOME3]);
    startHomeTime(w, me.c, me.truck);
    expect(w.staff[me.truck.driverId - 1]!.daysOffFromT).toBe(w.t);
    const w2 = world(ON, 2 * DAY + 15 * HOUR);
    const me2 = carrier(w2, [HOME3]);
    w2.staff[me2.truck.driverId - 1]!.drivenMinToday = 60;
    startHomeTime(w2, me2.c, me2.truck);
    expect(w2.staff[me2.truck.driverId - 1]!.daysOffFromT).toBe(3 * DAY);
    const w3 = world(CFG, 2 * DAY + 15 * HOUR);
    const me3 = carrier(w3, [HOME3]);
    startHomeTime(w3, me3.c, me3.truck);
    expect(w3.staff[me3.truck.driverId - 1]!.daysOffFromT).toBeUndefined();
  });

  it("days off ordered late in a day waive nothing that day", () => {
    const w = world(ON, 2 * DAY + 22 * HOUR);
    const me = carrier(w, [HOME3]);
    startHomeTime(w, me.c, me.truck);
    expect(offAtHomeTrucks(w, 2)!.has(me.truck.id)).toBe(false);
    expect(offAtHomeTrucks(w, 3)!.has(me.truck.id)).toBe(true);
    expect(fuelByDay(ON, 2 * DAY + 22 * HOUR, 0)[0]!).toBeGreaterThan(0);
  });

  it("three days off ordered in the afternoon waive the following days and not the first; off, every day is charged", () => {
    const on = fuelByDay(ON, 2 * DAY + 15 * HOUR, 3);
    expect(on[0]!).toBeGreaterThan(0); // day 2: ordered in its afternoon
    expect(on[1]).toBe(0); // day 3
    expect(on[2]).toBe(0); // day 4
    expect(on[3]!).toBeGreaterThan(0); // day 5: back from days off
    const off = fuelByDay(CFG, 2 * DAY + 15 * HOUR, 3);
    for (const x of off) expect(x).toBeGreaterThan(0);
  });

  it("a driver who drove home has the day after waived, as before", () => {
    const on = fuelByDay(ON, 2 * DAY + 15 * HOUR, 1, true);
    expect(on[0]!).toBeGreaterThan(0); // the day driven
    expect(on[1]).toBe(0); // the day after
  });
});

// --- 3. A look after the round's new freight -----------------------------------------------------------------------

describe("item 3: a look after the round's new freight (dispatcher.limits.lookAfterRound)", () => {
  it("is off in the base config and on in the live levers; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.lookAfterRound?.enabled).toBe(false);
    expect(LIVE.dispatcher.limits.lookAfterRound?.enabled).toBe(true);
    expect(AFTER_OFF.dispatcher.limits.lookAfterRound?.enabled).toBe(false);
  });

  /** The round's open loads other than `keep` taken off the board, so the test's own load is the only one posted at it. */
  function onlyThese(w: World, keep: Load[]): void {
    const ids = new Set(keep.map((l) => l.id));
    for (const [id, l] of [...w.loads]) if (l.status === "open" && !ids.has(id)) w.loads.delete(id);
  }

  /**
   * A world with a person's company and a bot at Dallas at a round: the person's truck bids on a load and loses it to the
   * bot's lower hand bid; after the round a load is posted at that round's number. Then autoBook at the round's minute.
   */
  function lostThenPosted(cfg: EconomyConfig) {
    const w = world(cfg, ROUND);
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const bot = carrier(w, [BID, BOOK], false);
    const lost = load(w, { bookNow: 0.5, ceiling: 30 });
    w.manualBids.set(bot.truck.id, { loadId: lost.id, rate: 0.6 });
    runBoardRound(w);
    expect(bidEntry(w, me.c, lost.id)?.result).toBe("lost");
    expect(has(bot.truck, lost)).toBe(true);
    expect(me.truck.status).toBe("idle");
    onlyThese(w, []);
    const posted = load(w, { bookNow: 25, ceiling: 30, postedRound: w.round });
    autoBook(w);
    return { w, me, posted };
  }

  it("on: a truck whose bid lost at the round books a load posted at that round, in that minute; off: not until the next look two hours on", () => {
    const on = lostThenPosted(CFG);
    expect(has(on.me.truck, on.posted)).toBe(true);
    expect(bookEntry(on.w, on.me.c, on.posted.id)!.t).toBe(ROUND);

    const off = lostThenPosted(AFTER_OFF);
    expect(off.posted.status).toBe("open");
    expect(off.me.truck.status).toBe("idle");
    for (let h = 0; h < 2; h++) {
      stepHour(off.w);
      if (off.w.t < ROUND + 2 * HOUR) expect(off.posted.status).toBe("open");
    }
    expect(off.w.t).toBe(ROUND + 2 * HOUR);
    expect(has(off.me.truck, off.posted)).toBe(true);
    expect(bookEntry(off.w, off.me.c, off.posted.id)!.t).toBe(ROUND + 2 * HOUR);
  });

  it("a truck that won at the round holds its load and is not looked for after it; the next look plans it ahead as before", () => {
    const w = world(CFG, ROUND);
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const won = load(w, { bookNow: 0.5, ceiling: 30 });
    runBoardRound(w);
    expect(bidEntry(w, me.c, won.id)?.result).toBe("won");
    expect(has(me.truck, won)).toBe(true);
    onlyThese(w, []);
    // At Houston, where the truck will be free: a load it could take next.
    const next = load(w, { bookNow: 25, ceiling: 30, postedRound: w.round, ...readyOn(2, 20) }, HOU, DAL);
    const plan = dispatchPlan(w, me.truck);
    autoBook(w);
    expect(has(me.truck, next)).toBe(false);
    expect(next.status).toBe("open");
    // Planned ahead, the look two hours on takes it (the skip is the round's alone).
    if (plan !== null) {
      stepHour(w);
      stepHour(w);
      expect(has(me.truck, next)).toBe(true);
    }
  });

  it("the look before the bids still runs first: a load on the board before the round is booked at its Book now, with no bid from the truck that round, and the truck is not looked for again after the round", () => {
    const w = world(CFG, ROUND);
    const me = carrier(w, [FLOOR, BID, BOOK]);
    const first = load(w, { bookNow: 25, ceiling: 30 });
    runBoardRound(w);
    expect(has(me.truck, first)).toBe(true);
    expect(first.clearedRate).toBe(25);
    expect(bookEntry(w, me.c, first.id)!.t).toBe(ROUND);
    expect(dispatchLogOf(w, me.c.id).some((e) => e.kind === "bid")).toBe(false);
    onlyThese(w, []);
    const after = load(w, { bookNow: 25, ceiling: 30, postedRound: w.round, ...readyOn(2, 20) }, HOU, DAL);
    autoBook(w);
    expect(has(me.truck, after)).toBe(false);
  });
});

// --- The bots' world -----------------------------------------------------------------------------------------------

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_212 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with the three switches on and off", () => {
    const on = applyLevers(LIVE, { "dispatcher.limits.readyWaitFloor.enabled": true, "dispatcher.limits.lookAfterRound.enabled": true, "labor.homeRun.noIdleFuelOnDaysOff": true });
    const off = applyLevers(LIVE, { "dispatcher.limits.readyWaitFloor.enabled": false, "dispatcher.limits.lookAfterRound.enabled": false, "labor.homeRun.noIdleFuelOnDaysOff": false });
    expect(botsWorld(on)).toBe(botsWorld(off));
  }, 120_000);
});

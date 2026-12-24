import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  clocksAt,
  companyAccount,
  createWorld,
  dispatchLogOf,
  dispatchLogWithNoBids,
  dispatchRecordOf,
  dispatcherWouldBid,
  dispatcherWouldBook,
  drivingLimitMin,
  dutyResetAt,
  formCompany,
  inspect,
  legMile,
  nextLookT,
  nightPlanOf,
  parkForTheNight,
  runBoardRound,
  standingAtHome,
  startEmptyRun,
  stealCargo,
  stepHour,
  stopOf,
  ticketsOf,
  type Company,
  type DispatchLogEntry,
  type Load,
  type NightPlan,
  type NoBidEntry,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, placeLegMiles, placeRoute, seatDriver } from "../src/world.js";
import { sitesAlong } from "../src/sites.js";
import { roundT } from "../src/standing.js";

/**
 * The next ruleset's engine, part 3 (the director's ruling 5 of 2026-12-11, the record), behind
 * dispatcher.limits.record: each rule with the switch on and off; a bots-only world equal on and off; and two checks of
 * part 2 (the night's plan against the night a live world gives).
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;
const HOUSTON = PLACE_OF_HUB[HOU]!;

// The live levers with the dispatcher's limits on, the region anywhere, no breakdowns, and the record as given.
const cfgWith = (record: boolean, over: Partial<EconomyConfig> = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  ...over,
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null, record: { enabled: record } } },
});
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const BID = (mi = 300, pct = 0.1, over: object = {}): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct }, ...over });
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.3 };

/** A world with no loads, its clock at `t` (default day 2, 06:00: a round's minute). */
function world(cfg: EconomyConfig, t = 2 * DAY + 6 * HOUR, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  w.t = t;
  return w;
}

/** A carrier at `home` with one owned van, its owner at the wheel, idle since now in `place` (its home town by default). */
function carrier(w: World, name: string, human: boolean, orders: StandingOrder[], place = DALLAS, home = "DAL"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = place;
  truck.hub = truck.targetHub = net.places[place]!.market;
  truck.idleSinceT = w.t;
  return { c, truck };
}
const driverOf = (w: World, t: Truck) => w.staff[t.driverId - 1]!;

/** A van load between two towns on the markets' lane, open, with no window. */
function load(w: World, from: number, to: number, over: Partial<Load> = {}): Load {
  const origin = net.places[from]!.market;
  const dest = net.places[to]!.market;
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest);
  const miles = Math.round(placeLegMiles(w, from, to));
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin, dest, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** The next round, 12 hours on: the open loads taken off the board first (a truck's own load stays), then the round. */
function nextRound(w: World): void {
  for (const l of [...w.loads.values()]) if (l.status === "open") w.loads.delete(l.id);
  w.t += 12 * HOUR;
  runBoardRound(w);
}

const noBids = (w: World, c: Company, truckId: number) => dispatchLogWithNoBids(w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truckId);
const JUDGED = ["reachMi", "ownerMi", "noLoadHours", "floorPct", "price", "ahead", "freeT", "named"] as const;
const hasJudged = (e: object) => JUDGED.some((k) => k in e);

describe("the switch", () => {
  it("is off in the base config and on in the live levers, and can be set by its path", () => {
    expect(economyConfig.dispatcher.limits.record?.enabled ?? false).toBe(false);
    expect(LIVE.dispatcher.limits.record?.enabled).toBe(true);
    expect(applyLevers(LIVE, { "dispatcher.limits.record.enabled": true }).dispatcher.limits.record).toEqual({ enabled: true });
  });
});

describe("rule 1: a line for every round with no bid", () => {
  it("off: an idle truck's run of rounds keeps only the newest entry; on: each round keeps its own", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      const me = carrier(w, "Mine", true, [HOME, BID()]);
      for (let k = 0; k < 3; k++) nextRound(w);
      const list = noBids(w, me.c, me.truck.id);
      expect(list.length).toBe(on ? 3 : 1);
      expect(list.every((e) => e.cause === "nothing")).toBe(true);
      expect(list.map((e) => e.round)).toEqual(on ? [w.round - 2, w.round - 1, w.round] : [w.round]);
    }
  });

  it("off: a truck planned ahead on a job writes none; on: its round with no bid is logged, planned ahead, with its free time", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      const me = carrier(w, "Mine", true, [HOME, BID()]);
      startEmptyRun(w, me.truck, HOU);
      w.t += 12 * HOUR;
      runBoardRound(w);
      expect(me.truck.status).toBe("repositioning");
      const list = noBids(w, me.c, me.truck.id);
      if (!on) expect(list).toEqual([]);
      else {
        expect(list.length).toBe(1);
        expect(list[0]).toMatchObject({ cause: "nothing", ahead: true });
        expect(list[0]!.freeT!).toBeGreaterThan(w.t);
      }
    }
  });

  it("a bot's company writes no log on or off", () => {
    const w = world(cfgWith(true));
    const bot = carrier(w, "Bot", false, [HOME, BID()]);
    for (let k = 0; k < 2; k++) nextRound(w);
    expect(dispatchLogWithNoBids(w, bot.c.id)).toEqual([]);
  });
});

describe("rule 2: what each entry was judged against", () => {
  it("a bid and a no-bid entry: on, the reach and the owner's figure, the hours with no load, the floor, the price rule; off, none", () => {
    for (const on of [false, true]) {
      // The Book now and the floor on a bid entry with bookNowFirst on: ruleset-0280-e1.test.ts, ruling 1 rule 1.
      const w = world(applyLevers(cfgWith(on), { "dispatcher.limits.bookNowFirst.enabled": false }));
      const me = carrier(w, "Mine", true, [HOME, FLOOR, BID(300, 0.1)]);
      me.truck.idleSinceT = w.t - 6 * HOUR;
      load(w, DALLAS, HOUSTON);
      w.t += 12 * HOUR;
      runBoardRound(w);
      const bid = dispatchLogOf(w, me.c.id).find((e): e is Extract<DispatchLogEntry, { kind: "bid" }> => e.kind === "bid")!;
      expect(bid).toBeDefined();
      if (!on) {
        expect(hasJudged(bid)).toBe(false);
        expect("bookNow" in bid || "floorRate" in bid).toBe(false);
        continue;
      }
      expect(bid.reachMi).toBe(300);
      expect(bid.ownerMi).toBe(300);
      expect(bid.noLoadHours).toBeCloseTo(18, 6);
      expect(bid.price).toEqual({ mode: "breakEvenPlus", pct: 0.1 });
      expect(bid.floorPct!).toBeGreaterThan(0);
      expect(bid.floorPct!).toBeLessThan(0.3);
      expect(bid.bookNow).toBe(20);
      expect(bid.floorRate).toBeCloseTo(bid.breakEven * (1 + bid.floorPct!), 6);
      expect(bid.raisedToBookNow).toBeUndefined();
    }
  });

  it("a no-bid entry names the load held for local carriers and the round it opens at; off, it names none", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      // Home at Dallas, the truck at Houston: not local there.
      const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
      const held = load(w, HOUSTON, DALLAS, { localUntilRound: w.round + 3 });
      w.t += 12 * HOUR;
      runBoardRound(w);
      const e = noBids(w, me.c, me.truck.id).at(-1)!;
      expect(e.cause).toBe("notDispatchers");
      if (!on) {
        expect(hasJudged(e)).toBe(false);
        continue;
      }
      expect(e.named).toEqual({ loadId: held.id, fromPlace: HOUSTON, toPlace: DALLAS, opensT: roundT(w, held.localUntilRound + 1) });
      expect(e.named!.opensT!).toBeGreaterThan(w.t);
      expect(e.reachMi).toBe(300);
    }
  });

  it("a booking at Book now: on, the reach, the order's figure, the hours, the floor and the order's own margin; off, none", () => {
    for (const on of [false, true]) {
      // The Book now and the floor on a booking with bookNowFirst on: ruleset-0280-e1.test.ts, ruling 1 rules 2 and 3.
      const w = world(applyLevers(cfgWith(on), { "dispatcher.limits.bookNowFirst.enabled": false }), 2 * DAY + 8 * HOUR);
      const me = carrier(w, "Mine", true, [HOME, FLOOR, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 }]);
      me.truck.idleSinceT = w.t - 3 * HOUR;
      load(w, DALLAS, HOUSTON);
      autoBook(w);
      const book = dispatchLogOf(w, me.c.id).find((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book")!;
      expect(book).toBeDefined();
      if (!on) {
        expect(hasJudged(book)).toBe(false);
        expect("bookNow" in book || "floorRate" in book).toBe(false);
        continue;
      }
      expect(book).toMatchObject({ reachMi: 250, ownerMi: 250, price: { mode: "bookNow", pct: 0 }, bookNow: 20 });
      expect(book.noLoadHours).toBeCloseTo(3, 6);
      expect(book.floorRate).toBeCloseTo(book.breakEven * (1 + book.floorPct!), 6);
    }
  });
});

describe("rule 3: the empty-run order's rounds with no run, and the run home", () => {
  const REPO: StandingOrder = { kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } };

  it("due with nothing that pays within its miles: on, the record keeps the round, the nearest hub and the test it failed; off, nothing", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      const me = carrier(w, "Mine", true, [HOME, BID(), REPO]);
      nextRound(w); // idle rounds 1: the order is due
      nextRound(w);
      const rec = dispatchRecordOf(w, me.c.id).filter((e) => e.kind === "noRun");
      if (!on) {
        expect(rec).toEqual([]);
        expect(w.dispatchLog?.record).toBeUndefined();
        continue;
      }
      expect(rec.length).toBeGreaterThanOrEqual(1);
      const last = rec.at(-1)!;
      expect(last).toMatchObject({ kind: "noRun", truckId: me.truck.id, order: 2, why: "loads", withinMi: 400 });
      if (last.kind !== "noRun") throw new Error("kind");
      // The nearest hub within the order's miles.
      let near = -1;
      for (let j = 0; j < net.hubs.length; j++) if (j !== DAL && hubMiles(w, DAL, j) <= 400 && (near < 0 || hubMiles(w, DAL, j) < hubMiles(w, DAL, near))) near = j;
      expect(last.hub).toBe(near);
      expect(me.truck.status).toBe("idle");
    }
  });

  it("due with a load that pays where the truck stands: on, the round is kept as paysHere; off, nothing", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      // A bid order that bids on nothing (its least ceiling over every load), so the load stays on the board.
      const me = carrier(w, "Mine", true, [HOME, BID(300, 0.1, { minCeilingPerMile: 1000 }), REPO]);
      nextRound(w);
      load(w, DALLAS, HOUSTON);
      w.t += 12 * HOUR;
      runBoardRound(w);
      const rec = dispatchRecordOf(w, me.c.id);
      if (!on) expect(rec).toEqual([]);
      else expect(rec.at(-1)).toMatchObject({ kind: "noRun", why: "paysHere", order: 2 });
    }
  });

  it("the home rule's run home that goes at once: on, logged as it sets out with its miles and cost; off, unlogged", () => {
    for (const on of [false, true]) {
      // The run home posted a round ahead: ruleset-0280-e2.test.ts, ruling 3 rule 3.
      const w = world(applyLevers(cfgWith(on), { "labor.homeRun.noticeRounds": 0 }));
      const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
      driverOf(w, me.truck).awayDays = 22;
      nextRound(w);
      expect(me.truck.status).toBe("repositioning");
      const moves = dispatchLogOf(w, me.c.id).filter((e) => e.kind === "reposition");
      if (!on) expect(moves).toEqual([]);
      else {
        expect(moves.length).toBe(1);
        expect(moves[0]).toMatchObject({ via: "home", hub: DAL });
        const m = moves[0] as Extract<DispatchLogEntry, { kind: "reposition" }>;
        expect(m.emptyMi!).toBeCloseTo(placeLegMiles(w, HOUSTON, DALLAS), 6);
        expect(m.costFd!).toBeGreaterThan(0);
      }
    }
  });
});

describe("rule 4: a stopped truck's cause and its end", () => {
  it("a breakdown: on, on the truck while it lasts and in the record as it began, gone when it ends; off, nothing kept", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on, { breakdowns: { ...LIVE.breakdowns, per1000MiNew: 1e9 } }));
      const me = carrier(w, "Mine", true, [HOME, BID()]);
      startEmptyRun(w, me.truck, HOU);
      stepHour(w);
      expect(me.truck.breakdownMin).toBeGreaterThan(0);
      if (!on) {
        expect(me.truck.stop).toBeUndefined();
        expect(stopOf(w, me.truck)).toBeNull();
        expect(dispatchRecordOf(w, me.c.id)).toEqual([]);
        continue;
      }
      const s = stopOf(w, me.truck)!;
      expect(s.cause).toBe("breakdown");
      expect(s.sinceT).toBeGreaterThan(w.t - HOUR);
      expect(s.sinceT).toBeLessThanOrEqual(w.t);
      // Its expected end: the minute it began and the stop minutes then; the hour since took off what it ran.
      expect(s.endT).toBeCloseTo(w.t + me.truck.breakdownMin, 6);
      const rec = dispatchRecordOf(w, me.c.id).filter((e) => e.kind === "stop");
      expect(rec.length).toBe(1);
      expect(rec[0]).toMatchObject({ kind: "stop", truckId: me.truck.id, cause: "breakdown", endT: s.endT, place: s.place });
      // No more breakdowns: the stop runs out and the truck's record goes with it.
      w.cfg = { ...w.cfg, breakdowns: { ...w.cfg.breakdowns, per1000MiNew: 0 } };
      for (let h = 0; h < 30 && me.truck.breakdownMin > 0; h++) stepHour(w);
      expect(me.truck.breakdownMin).toBe(0);
      expect(me.truck.stop).toBeUndefined();
      expect(stopOf(w, me.truck)).toBeNull();
      expect(Math.abs(w.t - s.endT)).toBeLessThanOrEqual(HOUR);
    }
  });

  it("the police report after a theft, and an inspection's out-of-service order: on, each named; off, nothing", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      const me = carrier(w, "Mine", true, [HOME, BID()]);
      const L = load(w, DALLAS, HOUSTON, { cargoValue: 1000 });
      L.status = "assigned";
      L.carrierId = me.c.id;
      L.truckId = me.truck.id;
      me.truck.loadId = L.id;
      me.truck.status = "loaded";
      me.truck.targetPlace = HOUSTON;
      me.truck.targetHub = HOU;
      me.truck.remainingMi = me.truck.legMiles = placeLegMiles(w, DALLAS, HOUSTON);
      stealCargo(w, me.truck, me.c, L);
      expect(me.truck.stop?.cause).toBe(on ? "police" : undefined);
      me.truck.breakdownMin = 0;
      // Over the hours at a level 3 inspection: the driver out of service until the rest is served.
      let oos = false;
      for (let k = 0; k < 20 && !oos; k++) {
        me.truck.overMin = 60;
        oos = inspect(w, me.truck, me.c, 3, "a test");
      }
      expect(oos).toBe(true);
      expect(me.truck.stop?.cause).toBe(on ? "inspection" : undefined);
      if (on) expect(dispatchRecordOf(w, me.c.id).map((e) => (e.kind === "stop" ? e.cause : e.kind))).toEqual(["police", "inspection"]);
    }
  });
});

describe("rule 5: answers for a later minute, with the truck's clocks advanced", () => {
  it("dispatcherWouldBid: on, an idle truck's reach is the round's, as the round then logs it; off, now's", () => {
    const answers: number[] = [];
    for (const on of [false, true]) {
      const w = world(cfgWith(on), 2 * DAY + 8 * HOUR);
      const me = carrier(w, "Mine", true, [HOME, BID(300)], HOUSTON);
      // 20 hours with no load now; 30 at the 18:00 round, when the reach has begun to widen.
      me.truck.idleSinceT = w.t - 20 * HOUR;
      const before = JSON.stringify({ truck: me.truck, staff: w.staff, rng: w.rng });
      const ans = dispatcherWouldBid(w, me.c, me.truck)!;
      expect(JSON.stringify({ truck: me.truck, staff: w.staff, rng: w.rng })).toBe(before);
      answers.push(ans.reachMi);
      w.t = ans.roundT;
      runBoardRound(w);
      const logged = noBids(w, me.c, me.truck.id).at(-1)!;
      if (on) expect(ans.reachMi).toBeCloseTo(logged.reachMi!, 6);
    }
    expect(answers[0]).toBe(300);
    expect(answers[1]!).toBeGreaterThan(300);
  });

  it("dispatcherWouldBook: on, the floor the next look clears is eased as it will be then, as the look then logs it; off, now's", () => {
    const floors: number[] = [];
    for (const on of [false, true]) {
      const w = world(cfgWith(on), 2 * DAY + 8 * HOUR);
      const me = carrier(w, "Mine", true, [HOME, FLOOR, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 }]);
      me.truck.idleSinceT = w.t - 20 * HOUR;
      load(w, DALLAS, HOUSTON);
      const ans = dispatcherWouldBook(w, me.c, me.truck)!;
      expect(ans.lookT).toBe(nextLookT(w, me.c));
      floors.push(ans.floorRate);
      w.t = ans.lookT;
      autoBook(w);
      const book = dispatchLogOf(w, me.c.id).find((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book")!;
      if (on) expect(ans.floorRate).toBeCloseTo(book.floorRate!, 6);
    }
    expect(floors[1]!).toBeLessThan(floors[0]!);
  });

  it("clocksAt: the days away past each day's end, back to 0 at home; the lease week's shares; nothing for a truck on a job", () => {
    const w = world(cfgWith(true), 2 * DAY + 20 * HOUR);
    const away = carrier(w, "Away", true, [HOME, BID()], HOUSTON);
    const home = carrier(w, "Home", true, [HOME, BID()]);
    driverOf(w, away.truck).awayDays = 4;
    driverOf(w, home.truck).awayDays = 4;
    const at = 4 * DAY + 6 * HOUR; // two days' ends on
    const a = clocksAt(w, away.c, away.truck, at)!;
    expect(a.w.t).toBe(at);
    expect(a.w.staff[away.truck.driverId - 1]!.awayDays).toBe(6);
    expect(w.staff[away.truck.driverId - 1]!.awayDays).toBe(4);
    expect(w.t).toBe(2 * DAY + 20 * HOUR);
    expect(standingAtHome(w, home.c, home.truck)).toBe(true);
    expect(standingAtHome(w, away.c, away.truck)).toBe(false);
    expect(clocksAt(w, home.c, home.truck, at)!.w.staff[home.truck.driverId - 1]!.awayDays).toBe(0);
    // Not after now: the world as it stands.
    expect(clocksAt(w, away.c, away.truck, w.t)).toBeNull();
    startEmptyRun(w, away.truck, DAL);
    expect(clocksAt(w, away.c, away.truck, at)).toBeNull();
  });
});

describe("rule 6: the shoulder tickets", () => {
  it("on: each ticket kept with its time, truck, place and sum; off: none", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on, { businesses: { ...LIVE.businesses, parking: { ...LIVE.businesses.parking, patrolOdds: 1 } } }));
      const me = carrier(w, "Mine", true, [HOME, BID()]);
      startEmptyRun(w, me.truck, HOU);
      me.truck.legMiles = me.truck.remainingMi;
      me.truck.remainingMi /= 2;
      me.truck.shiftStartT = w.t - 12 * HOUR;
      me.truck.restShiftT = null;
      parkForTheNight(w, me.truck, null);
      const list = ticketsOf(w, me.c.id);
      if (!on) expect(list).toEqual([]);
      else {
        expect(list.length).toBe(1);
        expect(list[0]).toMatchObject({ t: w.t, truckId: me.truck.id, fd: LIVE.businesses.parking.shoulderFineFd });
        expect(list[0]!.place).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_213 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, log: w.dispatchLog ?? null }));
  }

  it("a bots-only world on the live levers steps five days the same with the switch on and off", () => {
    expect(botsWorld(applyLevers(LIVE, { "dispatcher.limits.record.enabled": true }))).toBe(botsWorld(LIVE));
  }, 120_000);

  it("with two owner-operators, the switch on changes nothing in the world but what it keeps", () => {
    function run(on: boolean): string {
      const cfg = applyLevers(LIVE, { "dispatcher.limits.record.enabled": on });
      const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 44 });
      populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
      for (const hub of ["DAL", "MIA"]) {
        const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
        c.orders = [HOME, { kind: "bid", maxDeadheadMi: 180, price: { mode: "clearsNear", pct: 0 } }, { kind: "floor", breakEvenPlusPct: 0.05 }, { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } }];
        c.firstHandBidDay = 0;
        seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, w.trucksByCompany.get(c.id)![0]!);
      }
      for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
      const trucks = w.trucks.map((t) => {
        const { stop: _s, ...rest } = t;
        return rest;
      });
      const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
      return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks, staff: w.staff, rng: w.rng }));
    }
    expect(run(true)).toBe(run(false));
  }, 120_000);
});

describe("Job C 1: the night's plan against the night (nightPlanOf)", () => {
  type Slept = { kind: "site"; siteId: number } | { kind: "town"; offMi: number } | { kind: "shoulder"; mile: number };
  type Night = { truckId: number; t: number; plan: NightPlan | null; resting: boolean; onLeg: boolean; slept: Slept };

  for (const seed of [43, 44])
  it(`ten days of a live world with four owner-operators (seed ${seed}): the plan read in the hour each night begins is where the truck sleeps`, () => {
    const w = createWorld({ cfg: LIVE, net, feeds: neutralFeeds, seed });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    const players: Truck[] = [];
    for (const [hub, night] of [["DAL", "town"], ["MIA", undefined], ["CHI", "town"], ["LAX", undefined]] as const) {
      const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
      if (night) c.nightStop = night;
      else delete c.nightStop;
      c.orders = [HOME, { kind: "bid", maxDeadheadMi: 180, price: { mode: "clearsNear", pct: 0 } }, { kind: "floor", breakEvenPlusPct: 0.05 }];
      c.firstHandBidDay = 0;
      const truck = w.trucksByCompany.get(c.id)![0]!;
      seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
      players.push(truck);
    }
    // The truck a night is charged to: parkForTheNight sets restShiftT to the duty day just before it counts the night
    // (metrics.onNight), so it is the player truck whose restShiftT moved to its duty day this hour, not yet counted.
    const nights: Night[] = [];
    let atStart = new Map<number, { plan: NightPlan | null; restShiftT: number | null; resting: boolean; onLeg: boolean; legMiles: number; legKey: number }>();
    const ON_LEG = new Set<Truck["status"]>(["loaded", "toPickup", "repositioning"]);
    // The night under way at the hour's start: parked for it, or the day's hours spent with the reset still ahead (a
    // breakdown, a break or a fuel stop can hold the parking past the minute the hours ran out).
    const spent = (t: Truck): boolean => {
      if (t.restShiftT !== null && t.restShiftT === t.shiftStartT) return true;
      const reset = dutyResetAt(w, t);
      return reset !== null && w.t < reset && t.shiftDrivenMin >= drivingLimitMin(w, t, w.companies[t.companyId - 1]!) - 1e-6;
    };
    const counted = new Set<number>();
    const onNight = w.metrics.onNight.bind(w.metrics);
    w.metrics.onNight = (where: "site" | "shoulder") => {
      for (const truck of players) {
        const p = atStart.get(truck.id)!;
        if (counted.has(truck.id) || truck.restShiftT === null || truck.restShiftT !== truck.shiftStartT || truck.restShiftT === p.restShiftT) continue;
        counted.add(truck.id);
        const mile = legMile(truck);
        // "site" counts a site's night and a town's: a site is the one the truck holds a space at, where it stands.
        const route = placeRoute(w, truck.place, truck.targetPlace);
        const held = truck.restSite > 0 && route ? sitesAlong(w, route).find((x) => x.site === truck.restSite && Math.abs(x.mile - mile) <= 1.5) : undefined;
        const slept: Slept =
          where === "shoulder"
            ? { kind: "shoulder", mile }
            : held
              ? { kind: "site", siteId: held.site }
              : { kind: "town", offMi: truck.legKey === p.legKey ? (truck.legMiles - p.legMiles) / 2 : -1 };
        nights.push({ truckId: truck.id, t: w.t, plan: p.plan, resting: p.resting, onLeg: p.onLeg, slept });
        break;
      }
      onNight(where);
    };
    for (let h = 0; h < 10 * 24; h++) {
      atStart = new Map(players.map((t) => [t.id, { plan: nightPlanOf(w, t), restShiftT: t.restShiftT, resting: spent(t), onLeg: ON_LEG.has(t.status), legMiles: t.legMiles, legKey: t.legKey }]));
      counted.clear();
      stepHour(w, ruleBotHook);
    }
    const agree = (n: Night): boolean => {
      const p = n.plan;
      if (!p || p.kind !== n.slept.kind) return false;
      if (p.kind === "site" && n.slept.kind === "site") return p.siteId === n.slept.siteId;
      if (p.kind === "town" && n.slept.kind === "town") return n.slept.offMi < 0 || Math.abs(p.offMi - n.slept.offMi) < 1;
      if (p.kind === "shoulder" && n.slept.kind === "shoulder") return Math.abs(p.mile - n.slept.mile) < 0.5;
      return false;
    };
    // Not read, null by design: a night begun in an hour that opened with the night under way (its day's hours spent, or
    // its day reset within the hour and a few minutes driven), or with the truck not yet on the leg it slept on (loading).
    const read = nights.filter((n) => !(n.plan === null && (n.resting || !n.onLeg)));
    const off = read.filter((n) => !agree(n));
    console.log(`JOBC1 seed ${seed} nights ${nights.length} read ${read.length} resting ${nights.filter((n) => n.plan === null && n.resting).length} offLeg ${nights.filter((n) => n.plan === null && !n.onLeg).length} agreed ${read.length - off.length} by kind ${JSON.stringify(read.reduce<Record<string, number>>((m, n) => ((m[n.slept.kind] = (m[n.slept.kind] ?? 0) + 1), m), {}))}`);
    for (const n of off) console.log(`JOBC1 miss ${JSON.stringify(n)}`);
    expect(read.length).toBeGreaterThan(10);
    expect(off).toEqual([]);
  }, 300_000);
});

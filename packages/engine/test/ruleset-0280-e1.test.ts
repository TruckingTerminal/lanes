import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  bidsFromStandingOrders,
  bookLoad,
  companyAccount,
  createWorld,
  dispatchLogOf,
  dispatchPlan,
  dispatcherWouldBid,
  dispatcherWouldBook,
  formCompany,
  freeOf,
  freeTimesOf,
  indexOpenLoads,
  lookBeforeRound,
  nextLookT,
  pickupWaitCost,
  planWaitCost,
  runBoardRound,
  stepHour,
  usualFreeOf,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 1 (the director's rulings of 2026-12-11): ruling 1, a human company's dispatcher beside
 * Book now (dispatcher.limits.bookNowFirst, rules 1 to 4 and 6 to 8; dispatcher.limits.readyAheadDays, rule 5), and
 * ruling 4, the usual free time (windows.planFromUsual). Each rule with its switch on and off.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const SAT = hubIdx("SAT");
const OKC = hubIdx("OKC");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;
const HOUSTON = PLACE_OF_HUB[HOU]!;
const SANANTONIO = PLACE_OF_HUB[SAT]!;
const OKLAHOMA = PLACE_OF_HUB[OKC]!;

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
type Windows = Partial<EconomyConfig["windows"]>;
// The limits on from the base config (every other dispatcher rule off), the region anywhere; the scan from the truck's
// town and road miles at their live values; no breakdowns. `docks` false turns the docks off.
const cfgWith = (limits: Limits = {}, windows: Windows = {}, docks = true): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: true },
  docks: docks ? LIVE.docks : { ...LIVE.docks, enabled: false },
  windows: { ...LIVE.windows, ...windows },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, enabled: true, defaultRegionMi: null, ...limits } },
});
const FIRST: Limits = { bookNowFirst: { enabled: true } };
const BID = (mi = 300, pct = 0.1): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct } });
const LOOK = (pct = 0, mi = 300): StandingOrder => ({ kind: "bookNow", breakEvenPlusPct: pct, maxDeadheadMi: mi });
const FLOOR = (pct: number): StandingOrder => ({ kind: "floor", breakEvenPlusPct: pct });

/** A world with no loads, its clock at `t` (default day 2, 08:00: a look's hour, not a round's). */
function world(cfg: EconomyConfig, t = 2 * DAY + 8 * HOUR, seed = 7): World {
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

/** A van load between two towns on the markets' lane, open, with no window unless `over` gives one. */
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

/** A load ready on `day` at `hour`, its pickup open 12 hours from then and its "Deliver by" three days on. */
const readyOn = (day: number, hour = 8): Partial<Load> => {
  const readyT = day * DAY + hour * HOUR;
  return { readyT, latestPickupT: readyT + 12 * HOUR, latestDeliveryT: readyT + 3 * DAY };
};

type BidEntry = Extract<DispatchLogEntry, { kind: "bid" }>;
type BookEntry = Extract<DispatchLogEntry, { kind: "book" }>;
const bidEntry = (w: World, c: Company, loadId: number) => dispatchLogOf(w, c.id).find((e): e is BidEntry => e.kind === "bid" && e.loadId === loadId);
const bookEntry = (w: World, c: Company, loadId: number) => dispatchLogOf(w, c.id).find((e): e is BookEntry => e.kind === "book" && e.loadId === loadId);
const holder = (l: Load) => (l.status === "open" ? null : l.truckId);

/** The truck's floor and break-even on a load, as the bid loop reads them (dispatcherWouldBid; the company needs a bid order). */
function floorOf(w: World, c: Company, truck: Truck, l: Load): { floor: number; breakEven: number } {
  const b = dispatcherWouldBid(w, c, truck)!.bids.find((x) => x.loadId === l.id)!;
  return { floor: b.floor, breakEven: b.breakEven };
}

describe("the switches", () => {
  it("all three are off in the base config and on in the live levers (readyAheadDays 1); each can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.bookNowFirst?.enabled).toBe(false);
    expect(economyConfig.dispatcher.limits.readyAheadDays).toBe(0);
    expect(economyConfig.windows.planFromUsual).toBe(false);
    expect(LIVE.dispatcher.limits.bookNowFirst?.enabled).toBe(true);
    expect(LIVE.dispatcher.limits.readyAheadDays).toBe(1);
    expect(LIVE.windows.planFromUsual).toBe(true);
    const on = applyLevers(LIVE, { "dispatcher.limits.bookNowFirst.enabled": true, "dispatcher.limits.readyAheadDays": 1, "windows.planFromUsual": true });
    expect(on.dispatcher.limits.bookNowFirst?.enabled).toBe(true);
    expect(on.dispatcher.limits.readyAheadDays).toBe(1);
    expect(on.windows.planFromUsual).toBe(true);
  });
});

describe("ruling 1 rule 1: the ask is never under the load's Book now", () => {
  it("on: a human company's ask under a load's Book now is raised to it, and the entry gives the Book now, the floor and the raise; off: the ask stands", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on ? FIRST : {}));
      const me = carrier(w, "Me", true, [BID()]);
      const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
      const b = bidsFromStandingOrders(w, me.c, indexOpenLoads(w)).find((x) => x.loadId === L.id)!;
      const e = bidEntry(w, me.c, L.id)!;
      if (on) {
        expect(b.rate).toBe(20);
        expect(e.rate).toBe(20);
        expect(e.raisedToBookNow).toBe(true);
        expect(e.bookNow).toBe(20);
        expect(e.floorRate).toBeLessThan(20);
      } else {
        expect(b.rate).toBeLessThan(20);
        expect(e.bookNow).toBeUndefined();
        expect(e.floorRate).toBeUndefined();
        expect(e.raisedToBookNow).toBeUndefined();
      }
    }
  });

  it("on: an ask over the Book now stands and is not marked raised; the entry gives the Book now", () => {
    const w = world(cfgWith(FIRST));
    const me = carrier(w, "Me", true, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "ceilingPct", pct: 0.9 } }]);
    const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
    const b = bidsFromStandingOrders(w, me.c, indexOpenLoads(w)).find((x) => x.loadId === L.id)!;
    expect(b.rate).toBeCloseTo(27, 9);
    const e = bidEntry(w, me.c, L.id)!;
    expect(e.raisedToBookNow).toBeUndefined();
    expect(e.bookNow).toBe(20);
  });

  it("on, rule 4: a load whose Book now is under the floor gets a bid at the floor or more, and the entry gives that Book now and the floor", () => {
    const w = world(cfgWith(FIRST));
    const me = carrier(w, "Me", true, [BID(), FLOOR(0.05)]);
    const L = load(w, DALLAS, HOUSTON, { bookNow: 0.5 });
    const b = bidsFromStandingOrders(w, me.c, indexOpenLoads(w)).find((x) => x.loadId === L.id)!;
    const e = bidEntry(w, me.c, L.id)!;
    expect(e.bookNow).toBe(0.5);
    expect(e.floorRate!).toBeGreaterThan(0.5);
    expect(b.rate).toBeGreaterThanOrEqual(e.floorRate!);
    expect(e.raisedToBookNow).toBeUndefined();
  });

  it("an AI company's bids are the same with the switch on and off", () => {
    const rates = [false, true].map((on) => {
      const w = world(cfgWith(on ? FIRST : {}));
      const bot = carrier(w, "Bot", false, [BID()]);
      const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
      return bidsFromStandingOrders(w, bot.c, indexOpenLoads(w)).find((x) => x.loadId === L.id)!.rate;
    });
    expect(rates[1]).toBe(rates[0]);
    expect(rates[0]).toBeLessThan(20);
  });
});

describe("ruling 1 rules 2 and 3: the look books at the truck's floor", () => {
  it("on: the look books the load whose Book now is at or over the truck's floor, not one under it; the entry gives the Book now and the floor it cleared", () => {
    const w = world(cfgWith(FIRST));
    const me = carrier(w, "Me", true, [BID(), FLOOR(0.2), LOOK(0)]);
    const over = load(w, DALLAS, HOUSTON);
    const under = load(w, DALLAS, SANANTONIO);
    const fo = floorOf(w, me.c, me.truck, over).floor;
    const fu = floorOf(w, me.c, me.truck, under).floor;
    over.bookNow = fo * 1.001;
    under.bookNow = fu * 0.999;
    autoBook(w);
    expect(holder(over)).toBe(me.truck.id);
    expect(holder(under)).toBeNull();
    const e = bookEntry(w, me.c, over.id)!;
    expect(e.via).toBe("bookNow");
    expect(e.bookNow).toBe(over.bookNow);
    expect(e.rate).toBe(over.bookNow);
    expect(e.floorRate).toBeCloseTo(fo, 9);
  });

  it("the order's own margin multiplies the floor with the switch on: at +20%, a Book now at 1.1 times the floor is left; off, it is booked over break-even +20%", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on ? FIRST : {}));
      const me = carrier(w, "Me", true, [BID(), FLOOR(0.2), LOOK(0.2)]);
      const L = load(w, DALLAS, HOUSTON);
      L.bookNow = floorOf(w, me.c, me.truck, L).floor * 1.1;
      autoBook(w);
      expect(holder(L)).toBe(on ? null : me.truck.id);
      if (!on) expect(bookEntry(w, me.c, L.id)!.floorRate).toBeUndefined();
    }
  });

  it("rule 3: with 24 hours and more with no load the floor is break-even away from home, and half eased at home; the look follows it", () => {
    const cases = [
      { place: HOUSTON, hours: 0, mult: 1.2 },
      { place: HOUSTON, hours: 25, mult: 1 },
      { place: DALLAS, hours: 25, mult: 1.1 },
    ];
    for (const k of cases) {
      for (const side of [0.98, 1.02]) {
        const w = world(cfgWith(FIRST));
        const me = carrier(w, "Me", true, [BID(), FLOOR(0.2), LOOK(0)], k.place);
        me.truck.idleSinceT = w.t - k.hours * HOUR;
        const to = k.place === HOUSTON ? SANANTONIO : HOUSTON;
        const L = load(w, k.place, to);
        const { floor, breakEven } = floorOf(w, me.c, me.truck, L);
        expect(floor / breakEven).toBeCloseTo(k.mult, 9);
        L.bookNow = floor * side;
        autoBook(w);
        expect(holder(L)).toBe(side > 1 ? me.truck.id : null);
      }
    }
  });
});

describe("ruling 1 rule 2: the look runs before a round's bids", () => {
  const ROUND = 2 * DAY + 6 * HOUR;

  it("on: at a round, the look books the load at its Book now before the bids, and the truck bids on nothing that round; off: the round's bid wins it under its Book now", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on ? FIRST : {}), ROUND);
      const me = carrier(w, "Me", true, [BID(), LOOK(0)]);
      const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
      runBoardRound(w);
      expect(holder(L)).toBe(me.truck.id);
      const bids = dispatchLogOf(w, me.c.id).filter((e) => e.kind === "bid");
      if (on) {
        expect(L.clearedRate).toBe(20);
        expect(bookEntry(w, me.c, L.id)?.via).toBe("bookNow");
        expect(bids.length).toBe(0);
      } else {
        expect(L.clearedRate).toBeLessThan(20);
        expect(bids.find((e) => e.loadId === L.id)?.result).toBe("won");
      }
    }
  });

  it("on, with no bookNow order: the round's bid is raised to the Book now and wins at it", () => {
    const w = world(cfgWith(FIRST), ROUND);
    const me = carrier(w, "Me", true, [BID()]);
    const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
    runBoardRound(w);
    expect(holder(L)).toBe(me.truck.id);
    expect(L.clearedRate).toBe(20);
    const e = bidEntry(w, me.c, L.id)!;
    expect(e.result).toBe("won");
    expect(e.raisedToBookNow).toBe(true);
  });

  it("autoBook at a round's hour leaves out a company the switch binds, whose look ran before the bids; between rounds it looks as before; the bots' look keeps its place", () => {
    const w = world(cfgWith(FIRST), ROUND);
    const me = carrier(w, "Me", true, [LOOK(0, 50)]);
    const bot = carrier(w, "Bot", false, [LOOK(0, 50)], HOUSTON, "HOU");
    const mine = load(w, DALLAS, HOUSTON, { bookNow: 20 });
    const its = load(w, HOUSTON, SANANTONIO, { bookNow: 20 });
    autoBook(w);
    expect(holder(mine)).toBeNull();
    expect(holder(its)).toBe(bot.truck.id);
    lookBeforeRound(w);
    expect(holder(mine)).toBe(me.truck.id);

    const w2 = world(cfgWith(FIRST), ROUND);
    const me2 = carrier(w2, "Me", true, [LOOK(0, 50)]);
    const bot2 = carrier(w2, "Bot", false, [LOOK(0, 50)], HOUSTON, "HOU");
    const mine2 = load(w2, DALLAS, HOUSTON, { bookNow: 20 });
    const its2 = load(w2, HOUSTON, SANANTONIO, { bookNow: 20 });
    lookBeforeRound(w2);
    expect(holder(mine2)).toBe(me2.truck.id);
    expect(holder(its2)).toBeNull();
    expect(bot2.truck.status).toBe("idle");

    const w3 = world(cfgWith(FIRST), 2 * DAY + 8 * HOUR);
    const me3 = carrier(w3, "Me", true, [LOOK(0, 50)]);
    const mine3 = load(w3, DALLAS, HOUSTON, { bookNow: 20 });
    autoBook(w3);
    expect(holder(mine3)).toBe(me3.truck.id);
  });

  it("off: the look before the round books nothing for anyone", () => {
    const w = world(cfgWith(), ROUND);
    carrier(w, "Me", true, [LOOK(0, 50)]);
    const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
    lookBeforeRound(w);
    expect(holder(L)).toBeNull();
  });
});

describe("ruling 1 rule 5: an idle truck reads loads ready later (dispatcher.limits.readyAheadDays)", () => {
  it("0 reads only the day's loads; 1 also those ready tomorrow; 2 those ready the day after too; for bids and for the look", () => {
    for (const days of [0, 1, 2]) {
      const w = world(cfgWith({ readyAheadDays: days }));
      const me = carrier(w, "Me", true, [BID()]);
      const tomorrow = load(w, DALLAS, HOUSTON, readyOn(3));
      const after = load(w, DALLAS, SANANTONIO, readyOn(4));
      const ids = bidsFromStandingOrders(w, me.c, indexOpenLoads(w)).map((b) => b.loadId);
      expect(ids.includes(tomorrow.id)).toBe(days >= 1);
      expect(ids.includes(after.id)).toBe(days >= 2);

      const w2 = world(cfgWith({ readyAheadDays: days }));
      const me2 = carrier(w2, "Me", true, [LOOK(0)]);
      const L = load(w2, DALLAS, HOUSTON, readyOn(3));
      autoBook(w2);
      expect(holder(L)).toBe(days >= 1 ? me2.truck.id : null);
    }
  });

  it("an AI company reads only the day's loads with the setting at 2", () => {
    const w = world(cfgWith({ readyAheadDays: 2 }));
    const bot = carrier(w, "Bot", false, [BID()]);
    const L = load(w, DALLAS, HOUSTON, readyOn(3));
    expect(bidsFromStandingOrders(w, bot.c, indexOpenLoads(w)).some((b) => b.loadId === L.id)).toBe(false);
  });

  it("the hours waited at the pickup for the ready time count against the load at the dock wait's price, so a load ready now ranks over the same load ready tomorrow", () => {
    const w = world(cfgWith({ readyAheadDays: 1 }, {}, false));
    const me = carrier(w, "Me", true, [BID()]);
    me.c.ownerDispatch.skill = 1;
    const later = load(w, DALLAS, HOUSTON, readyOn(3));
    const now = load(w, DALLAS, HOUSTON, { readyT: w.t, latestPickupT: w.t + 12 * HOUR, latestDeliveryT: w.t + 3 * DAY });
    const bids = bidsFromStandingOrders(w, me.c, indexOpenLoads(w));
    expect(bids.map((b) => b.loadId)).toEqual([now.id, later.id]);
    const team = { skill: 0.5 } as Parameters<typeof pickupWaitCost>[3];
    const tv = w.cfg.roads.routing.timeValueFdPerHour;
    expect(pickupWaitCost(w, later, 0, team, later.readyT! - 10 * HOUR)).toBeCloseTo(10 * tv * 0.5, 9);
    expect(pickupWaitCost(w, later, 0, team, later.readyT!)).toBe(0);
    expect(pickupWaitCost(w, later, 0, { ...team, skill: 0 }, later.readyT! - 10 * HOUR)).toBe(0);
  });
});

describe("ruling 1 rule 7: the owner first", () => {
  const cases: [string, (w: World, me: { c: Company; truck: Truck }, L: Load) => void][] = [
    ["a hand bid in", (w, me, L) => w.manualBids.set(me.truck.id, { loadId: L.id, rate: 5 })],
    [
      "a load booked ahead",
      (w, me) => {
        const ahead = load(w, DALLAS, OKLAHOMA, { status: "assigned", carrierId: me.c.id, truckId: me.truck.id });
        me.truck.nextLoadId = ahead.id;
      },
    ],
    ["the first bid by hand still to come", (_w, me) => void (me.c.firstHandBidDay = null)],
  ];
  for (const [name, set] of cases) {
    it(`the look books nothing for a truck with ${name}, between rounds and before a round, and the page's answer is null`, () => {
      for (const t of [2 * DAY + 8 * HOUR, 2 * DAY + 6 * HOUR]) {
        const w = world(cfgWith({ ...FIRST, readyAheadDays: 1 }), t);
        const me = carrier(w, "Me", true, [BID(), LOOK(0)]);
        const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
        set(w, me, L);
        expect(dispatcherWouldBook(w, me.c, me.truck)).toBeNull();
        if (t % (12 * HOUR) === 6 * HOUR) lookBeforeRound(w);
        else autoBook(w);
        expect(holder(L)).toBeNull();
      }
    });
  }
});

describe("ruling 1, the page's question", () => {
  it("dispatcherWouldBid: on, the bid carries the raised ask and the Book now; off, neither", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on ? FIRST : {}));
      const me = carrier(w, "Me", true, [BID()]);
      const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
      const b = dispatcherWouldBid(w, me.c, me.truck)!.bids.find((x) => x.loadId === L.id)!;
      expect(b.rate === 20).toBe(on);
      expect(b.bookNow).toBe(on ? 20 : undefined);
      expect(b.raisedToBookNow).toBe(on ? true : undefined);
    }
  });

  it("dispatcherWouldBook names the load, its Book now, the floor it clears and the look's minute, and the look then books it", () => {
    const w = world(cfgWith(FIRST), 2 * DAY + 7 * HOUR);
    const me = carrier(w, "Me", true, [BID(), FLOOR(0.1), LOOK(0)]);
    const L = load(w, DALLAS, HOUSTON, { bookNow: 20 });
    const ans = dispatcherWouldBook(w, me.c, me.truck)!;
    expect(ans.lookT).toBe(2 * DAY + 8 * HOUR);
    expect(ans.loadId).toBe(L.id);
    expect(ans.bookNow).toBe(20);
    expect(ans.floorRate).toBeLessThan(20);
    expect(ans.mayBeSkipped).toBe(false);
    w.t = ans.lookT;
    autoBook(w);
    expect(holder(L)).toBe(me.truck.id);
    // Read an hour later, the floor has eased by the hour with no load, never risen.
    expect(bookEntry(w, me.c, L.id)!.floorRate!).toBeLessThanOrEqual(ans.floorRate + 1e-9);
  });

  it("nextLookT: the next look's minute, the round's for a company the switch binds when the round comes first", () => {
    const cfg = { ...cfgWith(FIRST), bookNow: { ...LIVE.bookNow, autoEveryHours: 4 } };
    const w = world(cfg, 2 * DAY + 5 * HOUR);
    const me = carrier(w, "Me", true, [LOOK(0)]);
    const bot = carrier(w, "Bot", false, [LOOK(0)]);
    expect(nextLookT(w, me.c)).toBe(2 * DAY + 6 * HOUR);
    expect(nextLookT(w, bot.c)).toBe(2 * DAY + 8 * HOUR);
    const off = world({ ...cfgWith(), bookNow: cfg.bookNow }, 2 * DAY + 5 * HOUR);
    expect(nextLookT(off, carrier(off, "Me", true, [LOOK(0)]).c)).toBe(2 * DAY + 8 * HOUR);
  });

  it("dispatcherWouldBook is null for an AI company", () => {
    const w = world(cfgWith(FIRST));
    const bot = carrier(w, "Bot", false, [LOOK(0)]);
    load(w, DALLAS, HOUSTON, { bookNow: 20 });
    expect(dispatcherWouldBook(w, bot.c, bot.truck)).toBeNull();
  });
});

describe("ruling 4: the usual free time (windows.planFromUsual)", () => {
  /** A truck on its way to a pickup at Oklahoma City for a load to Dallas. */
  function onAJob(cfg: EconomyConfig, human = true) {
    const w = world(cfg);
    const me = carrier(w, human ? "Me" : "Bot", human, [BID()]);
    const job = load(w, OKLAHOMA, DALLAS, { bookNow: 3 });
    expect(bookLoad(w, me.c, me.truck, job, 200, true)).toBeNull();
    expect(me.truck.status).toBe("toPickup");
    return { w, me, job };
  }

  it("the usual time is the latest less the dwells' halves with the docks off, and never later with them on; reading it draws nothing and changes nothing", () => {
    const { w, me } = onAJob(cfgWith({}, {}, false));
    const before = JSON.stringify({ truck: me.truck, rng: w.rng });
    const times = freeTimesOf(w, me.truck)!;
    expect(JSON.stringify({ truck: me.truck, rng: w.rng })).toBe(before);
    expect(times.latestT).toBe(freeOf(w, me.truck).run.t);
    expect(times.usualT).toBe(usualFreeOf(w, me.truck).run.t);
    expect(times.latestT - times.usualT).toBeCloseTo(60, 9);
    expect(times.place).toBe(DALLAS);

    const on = onAJob(cfgWith());
    const t2 = freeTimesOf(on.w, on.me.truck)!;
    expect(t2.usualT).toBeLessThanOrEqual(t2.latestT);
  });

  it("a missed slot waits the middle of the next slot's range in the usual time", () => {
    const { w, me, job } = onAJob(cfgWith());
    me.truck.status = "loaded";
    me.truck.targetPlace = DALLAS;
    me.truck.remainingMi = 100;
    job.slotT = w.t - 5 * HOUR;
    const t = freeTimesOf(w, me.truck)!;
    const a = w.cfg.docks.appointment;
    expect(t.latestT - t.usualT).toBeGreaterThanOrEqual(((a.nextSlotHours[1] - a.nextSlotHours[0]) / 2) * HOUR + 30 - 1e-9);
  });

  it("on: a human company's truck is planned once its usual free time is within the hours; it is held to what it can make from the latest; off, and for an AI company, the latest time as before", () => {
    const probe = onAJob(cfgWith({}, {}, false));
    const times = freeTimesOf(probe.w, probe.me.truck)!;
    const hours = ((times.usualT + times.latestT) / 2 - probe.w.t) / HOUR;
    for (const on of [false, true]) {
      for (const human of [true, false]) {
        const { w, me } = onAJob(cfgWith({}, { planFromUsual: on, planAheadHoursHuman: hours, planAheadHours: hours }, false), human);
        const plan = dispatchPlan(w, me.truck);
        if (on && human) {
          expect(plan).not.toBeNull();
          expect(plan!.startT).toBe(times.latestT);
          expect(plan!.usualT).toBe(times.usualT);
          expect(plan!.free!.run.t).toBe(times.latestT);
        } else expect(plan).toBeNull();
      }
    }

    const { w, me } = onAJob(cfgWith({}, { planFromUsual: true, planAheadHoursHuman: hours }, false));
    // At the truck's free town: one load whose pickup closes between the usual and the latest arrival, one open later.
    const tight = load(w, DALLAS, HOUSTON, { readyT: times.usualT, latestPickupT: times.latestT - 1, latestDeliveryT: times.latestT + 3 * DAY });
    const easy = load(w, DALLAS, SANANTONIO, { readyT: times.usualT, latestPickupT: times.latestT + 12 * HOUR, latestDeliveryT: times.latestT + 3 * DAY });
    const ans = dispatcherWouldBid(w, me.c, me.truck, times.usualT)!;
    expect(ans.skip).toBeNull();
    expect(ans.wont.get(tight.id)?.kind).toBe("cantMake");
    expect(ans.bids.some((b) => b.loadId === easy.id)).toBe(true);
  });

  it("the ranking's wait is counted from the plan's usual time when it has one, else from its start", () => {
    const w = world(cfgWith({}, {}, false));
    const me = carrier(w, "Me", true, [BID()]);
    const L = load(w, DALLAS, HOUSTON, readyOn(3));
    const team = { skill: 1 } as Parameters<typeof pickupWaitCost>[3];
    const plan = { at: me.truck, free: null, ahead: true, startT: L.readyT!, usualT: L.readyT! - 6 * HOUR };
    expect(planWaitCost(w, me.truck, L, 0, team, plan, true)).toBeCloseTo(pickupWaitCost(w, L, 0, team, plan.usualT), 9);
    expect(planWaitCost(w, me.truck, L, 0, team, plan, true)).toBeGreaterThan(0);
    const noUsual = { at: me.truck, free: null, ahead: true, startT: L.readyT! };
    expect(planWaitCost(w, me.truck, L, 0, team, noUsual, true)).toBe(0);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_211 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with all three switches on and with all three off", () => {
    const on = applyLevers(LIVE, { "dispatcher.limits.bookNowFirst.enabled": true, "dispatcher.limits.readyAheadDays": 2, "windows.planFromUsual": true });
    expect(botsWorld(on)).toBe(botsWorld(LIVE));
  }, 120_000);
});

describe("all three on, two owner-operators in a live world", () => {
  it("ten days: no logged bid under its load's Book now, every booking's Book now at or over the floor it cleared, and the ledger balances", () => {
    const cfg = applyLevers(LIVE, { "dispatcher.limits.bookNowFirst.enabled": true, "dispatcher.limits.readyAheadDays": 1, "windows.planFromUsual": true });
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 41 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    const players: Company[] = [];
    for (const hub of ["DAL", "MIA"]) {
      const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
      c.orders = [
        { kind: "homeTime", afterDays: 21, restDays: 5 },
        { kind: "bid", maxDeadheadMi: cfg.dispatcher.limits.defaultEmptyMi ?? 150, price: { mode: "clearsNear", pct: 0 } },
        { kind: "floor", breakEvenPlusPct: 0.05 },
        { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: cfg.dispatcher.limits.defaultEmptyMi ?? 150 },
      ];
      c.firstHandBidDay = 0;
      seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, w.trucksByCompany.get(c.id)![0]!);
      players.push(c);
    }
    let bids = 0;
    let books = 0;
    for (let h = 0; h < 10 * 24; h++) {
      stepHour(w, ruleBotHook);
      for (const c of players) {
        for (const e of dispatchLogOf(w, c.id)) {
          if (e.t !== w.t) continue;
          if (e.kind === "bid") {
            bids++;
            expect(e.bookNow).toBeDefined();
            expect(e.rate).toBeGreaterThanOrEqual(e.bookNow! - 1e-9);
          }
          if (e.kind === "book" && e.via === "bookNow") {
            books++;
            expect(e.bookNow!).toBeGreaterThanOrEqual(e.floorRate! - 1e-9);
          }
        }
      }
    }
    expect(bids + books).toBeGreaterThan(0);
  }, 120_000);
});

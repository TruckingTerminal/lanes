import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB, syntheticCassCycle } from "@lanes/data";
import { botState, populate, restoreBotState, ruleBotHook, type BotState } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  autoTenders,
  backhaulFloorOf,
  backhaulHeldFd,
  backhaulHolds,
  backhaulOn,
  backhaulRank,
  backhaulReading,
  bidsFromStandingOrders,
  bookLoad,
  cardBreakEvenAt,
  cashBreakEven,
  cashCostsFd,
  companyAccount,
  createWorld,
  decodeWorld,
  desperationParts,
  dispatcherWouldBid,
  dispatchLogOf,
  dispatcherWouldBook,
  emptyRunCost,
  encodeWorld,
  fleetWouldBook,
  expectedWaitDays,
  formCompany,
  fuelPrice,
  grossKept,
  hubOpen,
  indexOpenLoads,
  loadLegCash,
  lookaheadValue,
  newStaff,
  nextLookT,
  payingMoves,
  pricedAt,
  reopenLoad,
  runBoardRound,
  setBackhaulTap,
  sitsAtRoundInHand,
  stakeFd,
  stepHour,
  teamOf,
  truckFloor,
  type BackhaulTaken,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World, loadHaul } from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * dispatcher.backhaul: a truck with no load takes a cheap load toward a market where it waits less rather than sit or run
 * there empty. R1, the asks on loads that clear the ordinary floor are as without the rule; R2, a load under that floor
 * only when none clears it, and only one that saves waiting; R3, its least; R4, its price; R5, picking among such loads;
 * R6, the empty run, the run guard, who and the cash floor; R7, what the page reads; and the log.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const SAT = hubIdx("SAT");
const OKC = hubIdx("OKC");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;

const BASE: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const cfgWith = (on: boolean, more: Record<string, unknown> = {}) => applyLevers(BASE, { "dispatcher.backhaul.enabled": on, ...more });
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const BIDS: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } };
const floorOrder = (cheapOut: boolean): StandingOrder => ({ kind: "floor", breakEvenPlusPct: 0, ...(cheapOut ? { cheapOut: true } : {}) });

/** The van reload index at a hub, the national mean held at 1 (reloadOdds is then the hub's imbalance times it). */
function setIndex(w: World, hub: number, v: number): void {
  w.reloadIndex[hub * 3] = v;
  w.reloadMean[0] = 1;
}

/**
 * A world with no loads, its clock at a round's minute (day 2, 06:00); Dallas slow for vans (a visitor waits the most,
 * maxWaitDays), Houston less so (about 3 days), the rest even (half a day).
 */
function world(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  w.t = 2 * DAY + 6 * HOUR;
  for (let i = 0; i < net.hubs.length; i++) setIndex(w, i, 1);
  setIndex(w, DAL, 0.3);
  setIndex(w, HOU, 0.6);
  return w;
}

/** Sets a company's cash to `fd`. */
function setCash(w: World, c: Company, fd: number): void {
  const now = w.ledger.balance(companyAccount(c.id));
  if (fd > now) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), fd - now, "test");
  else if (fd < now) w.ledger.post(w.t, companyAccount(c.id), "sink:test", now - fd, "test");
}

/** A carrier homed at `home` (Atlanta by default, so Dallas is away), human or AI, with `cash` FD and `orders`. */
function company(w: World, human: boolean, orders: StandingOrder[], home = "ATL", cash = 400_000): Company {
  const c = formCompany(w, { name: human ? "Mine" : "Bot", role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  setCash(w, c, cash);
  c.authority.since -= 400;
  return c;
}

/** An owned van at `hub`, idle `idleFor` minutes, driven by the owner (`owner`) or a hired driver. */
function truckAt(w: World, c: Company, hub: number, idleFor: number, owner = true): Truck {
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  let s = owner ? w.staffByCompany.get(c.id)!.find((x) => x.owner && !x.truckId) : undefined;
  if (!s) {
    s = newStaff(w, "driver", 0.6, 0.6);
    s.status = "employed";
    s.companyId = c.id;
    s.owner = owner;
    s.pay = owner ? w.cfg.labor.owner.driverPayPerMile : 0.6;
    w.staffByCompany.get(c.id)!.push(s);
  }
  seatDriver(w, s, truck);
  truck.place = truck.targetPlace = PLACE_OF_HUB[hub]!;
  truck.hub = truck.targetHub = hub;
  truck.idleSinceT = w.t - idleFor;
  return truck;
}

/** A van load from `from` to `to`, open, posted for the round about to run; no window unless `over` sets one. */
function load(w: World, from: number, to: number, over: Partial<Load> = {}): Load {
  const fromPlace = PLACE_OF_HUB[from]!;
  const toPlace = PLACE_OF_HUB[to]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === from && l.dest === to);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: from, dest: to, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 30,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A load's price set to `rate` a mile, Book now and ceiling alike. */
const priceAt = (L: Load, rate: number) => {
  L.ceiling = L.bookNow = rate;
};

/** A person's company (cheapOut as given) with one owner-driven van at Dallas, idle `idleFor`, and one load Dallas to Houston. */
function setUp(on: boolean, idleFor = 0, cheapOut = true, more: Record<string, unknown> = {}, home = "ATL") {
  const w = world(cfgWith(on, more));
  const c = company(w, true, [HOME, BIDS, floorOrder(cheapOut)], home);
  const truck = truckAt(w, c, DAL, idleFor);
  const L = load(w, DAL, HOU);
  const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
  const cash = cashBreakEven(w, truck, L, 0, 0);
  return { w, c, truck, L, card, cash };
}

const bidOn = (w: World, c: Company, t: Truck, L: Load) => dispatcherWouldBid(w, c, t, w.t)?.bids.find((b) => b.loadId === L.id) ?? null;

/** The van wait at a hub for a company (freight.ts expectedWaitDays). */
const waitAt = (w: World, c: Company, hub: number) => expectedWaitDays(w, hub, "van", c);

describe("dispatcher.backhaul: the switch and who it binds", () => {
  it("is off in the base config, with minCashShare 0.5 and waitWeight 1, and on in the live levers since 2026-12-23 with waitWeight 2; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.backhaul).toEqual({ enabled: false, minCashShare: 0.5, waitWeight: 1 });
    expect(withLiveLevers().dispatcher.backhaul).toEqual({ enabled: true, minCashShare: 0.5, waitWeight: 2 });
    expect(LIVE.dispatcher.backhaul?.enabled).toBe(false);
    const on = applyLevers(LIVE, { "dispatcher.backhaul.enabled": true, "dispatcher.backhaul.waitWeight": 2 });
    expect(on.dispatcher.backhaul).toEqual({ enabled: true, minCashShare: 0.5, waitWeight: 2 });
  });

  it("binds every AI carrier, and a person's carrier only with its floor order's cheapOut flag; nothing with the switch off", () => {
    for (const on of [false, true]) {
      const w = world(cfgWith(on));
      const bot = company(w, false, [BIDS, floorOrder(false)]);
      const mine = company(w, true, [BIDS, floorOrder(false)]);
      const ticked = company(w, true, [BIDS, floorOrder(true)]);
      const broker = formCompany(w, { name: "Brk", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: false });
      expect([backhaulOn(w, bot), backhaulOn(w, mine), backhaulOn(w, ticked), backhaulOn(w, broker)]).toEqual(on ? [true, false, true, false] : [false, false, false, false]);
    }
  });

  it("where it binds, the cheap way out is not read: a person's cheapOutShare and an AI's belowBreakEven", () => {
    // A hired driver's truck idle a day and more (desperation 1); the load's destination on the truck's run, so the rule
    // does not reach it either: with the switch on nothing goes under the ordinary floor.
    const more = { "dispatcher.limits.cheapOutShare": 0.5, "bookNow.desperation.belowBreakEven": 0.5 };
    for (const on of [false, true]) {
      const w = world(cfgWith(on, more));
      const c = company(w, true, [HOME, BIDS, floorOrder(true)]);
      const truck = truckAt(w, c, DAL, 30 * HOUR, false);
      const L = load(w, DAL, HOU);
      const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
      priceAt(L, 0.8 * card);
      truck.backhaulRun = { hubs: [HOU], waitDays: 0 };
      expect(bidOn(w, c, truck, L) !== null).toBe(!on);
      const bot = company(w, false, [HOME, BIDS, floorOrder(false)]);
      const t2 = truckAt(w, bot, DAL, 30 * HOUR, false);
      t2.backhaulRun = { hubs: [HOU], waitDays: 0 };
      expect(bidsFromStandingOrders(w, bot, indexOpenLoads(w)).some((b) => b.truckId === t2.id && b.loadId === L.id)).toBe(!on);
    }
  });
});

describe("dispatcher.backhaul, R1: no new pressure on asks", () => {
  it("desperation is read as without the rule: a truck on its first free round in a slow market is not desperate", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = setUp(on, 0);
      const p = desperationParts(w, c, truck);
      expect(Object.keys(p).sort()).toEqual(["atHome", "away", "idle", "value"]);
      expect(p.value).toBe(0);
      const idle = setUp(on, 30 * HOUR);
      expect(desperationParts(idle.w, idle.c, idle.truck).value).toBe(1);
    }
  });

  it("a load that clears the ordinary floor gets the bid it gets with the rule off", () => {
    const rates: number[][] = [];
    let first = 0;
    for (const on of [false, true]) {
      const row: number[] = [];
      // A first free round, a load into a market with a shorter wait; an ask over Book now (20% over break-even).
      const { w, c, truck, L, card } = setUp(on, 0);
      c.orders = [HOME, { ...BIDS, price: { mode: "breakEvenPlus", pct: 0.2 } } as StandingOrder, floorOrder(true)];
      L.ceiling = 1.5 * card;
      L.bookNow = 1.01 * card;
      row.push(bidOn(w, c, truck, L)!.rate);
      first = 1.2 * card;
      // Idle a day and more (desperation 1), a load into a market with a longer wait.
      const idle = setUp(on, 30 * HOUR);
      setIndex(idle.w, OKC, 0.25);
      const flat = load(idle.w, DAL, OKC);
      const fc = cardBreakEvenAt(idle.w, idle.truck, flat, teamOf(idle.w, idle.c), fuelPrice(idle.w));
      flat.ceiling = 1.5 * fc;
      flat.bookNow = 1.01 * fc;
      row.push(bidOn(idle.w, idle.c, idle.truck, flat)!.rate);
      rates.push(row);
    }
    expect(rates[1]).toEqual(rates[0]);
    // The order's own ask, not eased: the truck is not desperate on its first free round.
    expect(rates[0]![0]).toBeCloseTo(first, 9);
  });
});

describe("dispatcher.backhaul, R2: the cheap load is the fallback", () => {
  it("a free truck with no load over its ordinary floor bids on one under it that saves it waiting; off, it bids on none", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card } = setUp(on, 0);
      priceAt(L, 0.85 * card);
      expect(waitAt(w, c, HOU)).toBeLessThan(waitAt(w, c, DAL));
      const b = bidOn(w, c, truck, L);
      expect(b !== null).toBe(on);
      if (b) {
        expect(b.rate).toBeLessThan(card);
        expect(b.backhaul?.savedDays).toBeCloseTo(waitAt(w, c, DAL) - waitAt(w, c, HOU), 9);
      }
      // An AI carrier's truck the same.
      const bot = company(w, false, [HOME, BIDS, floorOrder(false)]);
      const t2 = truckAt(w, bot, DAL, 0);
      expect(bidsFromStandingOrders(w, bot, indexOpenLoads(w)).some((x) => x.truckId === t2.id && x.loadId === L.id)).toBe(on);
    }
  });

  it("while any load in reach clears the ordinary floor, the truck bids on that one and on none under it", () => {
    const { w, c, truck, L, card } = setUp(true, 0);
    priceAt(L, 0.85 * card);
    const ok = load(w, DAL, OKC);
    priceAt(ok, cardBreakEvenAt(w, truck, ok, teamOf(w, c), fuelPrice(w)) + 0.3);
    const ids = dispatcherWouldBid(w, c, truck, w.t)!.bids.map((b) => b.loadId);
    expect(ids).toEqual([ok.id]);
    // The AI carrier the same.
    const bot = company(w, false, [HOME, BIDS, floorOrder(false)]);
    const t2 = truckAt(w, bot, DAL, 0);
    const mine = bidsFromStandingOrders(w, bot, indexOpenLoads(w)).filter((x) => x.truckId === t2.id);
    expect(mine.some((x) => x.loadId === ok.id)).toBe(true);
    expect(mine.some((x) => x.loadId === L.id)).toBe(false);
  });

  it("a load that saves no waiting, or a truck with a load in hand or booked ahead: nothing under the ordinary floor", () => {
    const { w, c, truck, L, card } = setUp(true, 0);
    priceAt(L, 0.85 * card);
    expect(backhaulFloorOf(w, c, truck, L, 0, 0)).not.toBeNull();
    // Houston as slow as Dallas: no wait saved.
    setIndex(w, HOU, 0.3);
    expect(backhaulFloorOf(w, c, truck, L, 0, 0)).toBeNull();
    expect(bidOn(w, c, truck, L)).toBeNull();
    setIndex(w, HOU, 0.6);
    truck.nextLoadId = 999;
    expect(backhaulFloorOf(w, c, truck, L, 0, 0)).toBeNull();
    delete truck.nextLoadId;
    truck.loadId = 999;
    expect(backhaulFloorOf(w, c, truck, L, 0, 0)).toBeNull();
  });

  it("between rounds a person's look books such a load at its Book now only when nothing in reach clears the ordinary floor", () => {
    for (const on of [false, true]) {
      for (const other of [false, true]) {
        const { w, c, truck, L, card } = setUp(on, 0);
        c.orders = [...c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
        L.ceiling = 0.9 * card;
        L.bookNow = 0.85 * card;
        // To a market as slow as Dallas (no wait saved): with `other`, a load whose ceiling clears the floor but whose
        // Book now does not, which the round's bid would take; else one under the floor.
        setIndex(w, OKC, 0.25);
        const ok = load(w, DAL, OKC);
        const fc = cardBreakEvenAt(w, truck, ok, teamOf(w, c), fuelPrice(w));
        ok.ceiling = other ? fc + 0.3 : 0.5 * fc;
        ok.bookNow = 0.45 * fc;
        w.t += HOUR;
        const would = dispatcherWouldBook(w, c, truck);
        autoBook(w);
        const takes = on && !other;
        expect(L.truckId === truck.id).toBe(takes);
        expect(would?.loadId === L.id).toBe(takes);
        if (takes) expect(L.clearedRate).toBe(L.bookNow);
      }
    }
  });
});

describe("dispatcher.backhaul, R2: the look reads the bids' reach", () => {
  it("a person's look books no load under the floor while one in the bid orders' reach past its own clears it", () => {
    for (const over of [true, false]) {
      const w = world(cfgWith(true));
      const c = company(w, true, [HOME, BIDS, floorOrder(true), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 50 }]);
      const truck = truckAt(w, c, DAL, 0);
      const A = load(w, DAL, HOU);
      priceAt(A, 0.85 * cardBreakEvenAt(w, truck, A, teamOf(w, c), fuelPrice(w)));
      // B: picked up in a town 80 to 130 mi from Dallas, past the look's 50 mi and inside the bids' 150 mi.
      const dallas = PLACE_OF_HUB[DAL]!;
      let far = -1;
      for (let p = 0; p < net.places.length && far < 0; p++) {
        const m = placeLegMiles(w, dallas, p);
        if (m > 80 && m < 130) far = p;
      }
      const B = load(w, DAL, OKC);
      B.originPlace = far;
      B.origin = net.places[far]!.market;
      const cardB = cardBreakEvenAt(w, truck, B, teamOf(w, c), fuelPrice(w));
      // Over the floor the round's bids take it; under it (and to a market as slow as Dallas), nothing clears the floor.
      if (!over) setIndex(w, OKC, 0.25);
      priceAt(B, over ? 1.4 * cardB : 0.5 * cardB);
      w.t += HOUR; // between rounds
      const bid = dispatcherWouldBid(w, c, truck)!.bids.map((b) => b.loadId);
      expect(bid).toEqual(over ? [B.id] : [A.id]);
      expect(dispatcherWouldBook(w, c, truck)?.loadId ?? null).toBe(over ? null : A.id);
      autoBook(w);
      expect(A.truckId === truck.id).toBe(!over);
      expect(B.status).toBe("open");
    }
  });
});

describe("dispatcher.backhaul, R3: the least", () => {
  /** Dallas and Houston close (a third of a day saved), the share bound off: the days saved set the least. */
  const near = (weight: number, home = "ATL") => {
    const s = setUp(true, 0, true, { "dispatcher.backhaul.minCashShare": 0, "dispatcher.backhaul.waitWeight": weight }, home);
    setIndex(s.w, DAL, home === "DAL" ? 0.5 : 1);
    setIndex(s.w, HOU, 1.2);
    return s;
  };

  it("is the rate at which the load's cash result is minus the days saved × opportunityFdPerDay × waitWeight", () => {
    const k = economyConfig.bookNow.desperation;
    const floors: number[] = [];
    for (const weight of [0.5, 1]) {
      const { w, c, truck, L } = near(weight);
      const saved = waitAt(w, c, DAL) - waitAt(w, c, HOU);
      const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
      expect(bh.savedDays).toBeCloseTo(saved, 12);
      expect(bh.worthFd).toBeCloseTo(saved * k.opportunityFdPerDay * weight, 9);
      expect(bh.bound).toBe("wait");
      expect(pricedAt(w, truck, bh.floorRate, bh.cashBe, L.miles, L).profitFd).toBeCloseTo(-bh.worthFd, 4);
      floors.push(bh.floorRate);
    }
    expect(floors[1]).toBeLessThan(floors[0]!);
  });

  it("at home the saving counts atHomeMult of itself", () => {
    const { w, c, truck, L } = near(1, "DAL");
    const saved = waitAt(w, c, DAL) - waitAt(w, c, HOU);
    expect(saved).toBeGreaterThan(0);
    const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
    expect(bh.worthFd).toBeCloseTo(saved * 400 * economyConfig.bookNow.desperation.atHomeMult, 9);
    expect(bh.bound).toBe("wait");
    expect(pricedAt(w, truck, bh.floorRate, bh.cashBe, L.miles, L).profitFd).toBeCloseTo(-bh.worthFd, 4);
  });

  it("is never under the empty run's bound, the cash share's or minCashShare × the cash cost per mile", () => {
    // Many days saved: worth more than the empty run, so the empty run (or the share) sets the least.
    const { w, c, truck, L } = setUp(true, 0);
    const costs = cashCostsFd(w, truck, L, 0, 0);
    const kept = L.miles * grossKept(w.cfg, truck);
    const run = emptyRunCost(w, truck, DAL, HOU).cashFd;
    const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
    expect(bh.worthFd).toBeGreaterThan(run);
    expect(bh.emptyRunFd).toBeCloseTo(run, 6);
    expect(bh.cashBe).toBeCloseTo(costs / kept, 9);
    const byRun = (costs - run) / kept;
    expect(bh.floorRate).toBeCloseTo(Math.max(byRun, 0.5 * bh.cashBe), 9);
    expect(bh.bound).toBe(byRun > 0.5 * bh.cashBe ? "emptyRun" : "share");
    // With no share bound: the empty run's; the load then leaves the company exactly the empty run poorer.
    for (const weight of [1, 2]) {
      const free = setUp(true, 0, true, { "dispatcher.backhaul.minCashShare": 0, "dispatcher.backhaul.waitWeight": weight });
      const bf = backhaulFloorOf(free.w, free.c, free.truck, free.L, 0, 0)!;
      expect(bf.bound).toBe("emptyRun");
      expect(pricedAt(free.w, free.truck, bf.floorRate, bf.cashBe, free.L.miles, free.L).profitFd).toBeCloseTo(-bf.emptyRunFd, 4);
    }
    // The cash share: a company with 100 FD loses at most cashShare of it.
    const poor = setUp(true, 0, true, { "dispatcher.backhaul.minCashShare": 0 });
    setCash(poor.w, poor.c, 100);
    const bp = backhaulFloorOf(poor.w, poor.c, poor.truck, poor.L, 0, 0)!;
    expect(bp.bound).toBe("cash");
    expect(-pricedAt(poor.w, poor.truck, bp.floorRate, bp.cashBe, poor.L.miles, poor.L).profitFd).toBeCloseTo(poor.w.cfg.dispatcher.limits.emptyRun.cashShare! * 100, 4);
    // A waitWeight that makes the days worth less than the empty run, with the run's bound: the run's still holds it.
    const low = setUp(true, 0, true, { "dispatcher.backhaul.minCashShare": 0, "dispatcher.backhaul.waitWeight": 0.01 });
    const bl = backhaulFloorOf(low.w, low.c, low.truck, low.L, 0, 0)!;
    expect(bl.worthFd).toBeLessThan(bl.emptyRunFd);
    expect(bl.bound).toBe("wait");
    expect(-pricedAt(low.w, low.truck, bl.floorRate, bl.cashBe, low.L.miles, low.L).profitFd).toBeLessThanOrEqual(bl.emptyRunFd + 1e-6);
  });

  it("is never over the ordinary floor", () => {
    const { w, c, truck, L, card } = setUp(true, 0, true, { "dispatcher.backhaul.minCashShare": 4 });
    const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
    expect(bh.floorRate).toBeGreaterThan(card);
    expect(truckFloor(w, c, truck, L, card)).toBeCloseTo(card, 9);
    expect(backhaulReading(w, truck, L)).toMatchObject({ bound: "ordinary" });
    priceAt(L, 0.95 * card);
    expect(bidOn(w, c, truck, L)).toBeNull();
    // And under it where the bound is lower: the reader's floor is the rule's least.
    const s = setUp(true, 0);
    expect(truckFloor(s.w, s.c, s.truck, s.L, s.card)).toBeCloseTo(backhaulFloorOf(s.w, s.c, s.truck, s.L, 0, 0)!.floorRate, 9);
  });
});

describe("dispatcher.backhaul, R3: the cash share is the company's, across a round and a look", () => {
  /**
   * A company with `cash` FD and three vans at Dallas (hired drivers), three loads Dallas to Houston priced (ceiling and
   * Book now) just over the rule's least for the first truck, which the cash share sets with 500 FD.
   */
  function three(human: boolean, cash: number) {
    const w = world(cfgWith(true, { "labor.dispatcher.noise": [0, 0], "labor.owner.span": 3 })); // the owner dispatches all three
    const orders = human ? [HOME, BIDS, floorOrder(true), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 } as StandingOrder] : [BIDS, floorOrder(false)];
    const c = company(w, human, orders, "ATL", 500);
    const trucks = [0, 1, 2].map(() => truckAt(w, c, DAL, 0, false));
    const loads = [0, 1, 2].map(() => load(w, DAL, HOU));
    const bh = backhaulFloorOf(w, c, trucks[0]!, loads[0]!, 0, 0)!;
    expect(bh.bound).toBe("cash");
    for (const L of loads) priceAt(L, bh.floorRate + 1e-6);
    setCash(w, c, cash);
    const rows: BackhaulTaken[] = [];
    setBackhaulTap(w, (r) => rows.push(r));
    return { w, c, trucks, loads, rows, share: w.cfg.dispatcher.limits.emptyRun.cashShare! };
  }

  it("in one round the loads the rule takes for a company's trucks lose at most the share of its cash together", () => {
    for (const human of [false, true]) {
      // A person's company: its look runs before the round's bids at the round's minute (bookNowFirst), and counts with them.
      const { w, rows, share } = three(human, 500);
      runBoardRound(w);
      expect(rows).toHaveLength(1);
      expect(-rows.reduce((x, r) => x + r.cashFd, 0)).toBeLessThanOrEqual(share * 500 + 1e-6);
      // With cash enough, each truck takes one.
      const rich = three(human, 400_000);
      runBoardRound(rich.w);
      expect(rich.rows).toHaveLength(3);
    }
  });

  it("the would-bid answer counts the bids the rule makes for the trucks before it in the loop", () => {
    const { w, c, trucks, loads } = three(true, 500);
    w.t += HOUR; // read for the next round from between rounds
    const ids = (t: Truck) => dispatcherWouldBid(w, c, t)!.bids.map((b) => b.loadId);
    expect(ids(trucks[0]!).sort()).toEqual(loads.map((l) => l.id).sort());
    expect(ids(trucks[1]!)).toEqual([]);
    expect(ids(trucks[2]!)).toEqual([]);
    // The trucks before it with nothing to bid on by the rule (a run that rules every load out): it bids.
    trucks[0]!.backhaulRun = { hubs: [HOU], waitDays: 0 };
    trucks[1]!.backhaulRun = { hubs: [HOU], waitDays: 0 };
    expect(ids(trucks[2]!).length).toBe(3);
  });

  it("in one pass of the look the rule's bookings for a company's trucks lose at most the share of its cash together", () => {
    const { w, c, loads, rows, share } = three(true, 500);
    w.t += HOUR; // between rounds
    const look = nextLookT(w, c);
    const fleet = [...fleetWouldBook(w, c).values()].filter((k) => k.lookT === look);
    autoBook(w);
    expect(loads.filter((l) => l.status !== "open")).toHaveLength(1);
    expect(rows).toHaveLength(1); // the tap tells a load as it is taken, a booking too
    expect(-rows[0]!.cashFd).toBeLessThanOrEqual(share * 500 + 1e-6);
    expect(fleet).toHaveLength(1);
    const rich = three(true, 400_000);
    rich.w.t += HOUR;
    expect([...fleetWouldBook(rich.w, rich.c).values()].filter((k) => k.lookT === nextLookT(rich.w, rich.c))).toHaveLength(3);
    autoBook(rich.w);
    expect(rich.loads.filter((l) => l.status !== "open")).toHaveLength(3);
  });
});

describe("dispatcher.backhaul, R3: the cash share holds across a day, while the rule's loads are in hand", () => {
  /**
   * A company with 500 FD and `n` vans at Dallas (hired drivers), `n` loads Dallas to Houston priced just over the rule's
   * least for the first truck, which the cash share sets: each would take the whole share.
   */
  function fleet(human: boolean, n: number) {
    const w = world(cfgWith(true, { "labor.dispatcher.noise": [0, 0], "labor.owner.span": n }));
    const orders = human ? [HOME, BIDS, floorOrder(true), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 } as StandingOrder] : [BIDS, floorOrder(false)];
    const c = company(w, human, orders, "ATL", 500);
    const trucks = Array.from({ length: n }, () => truckAt(w, c, DAL, 0, false));
    const loads = Array.from({ length: n }, () => load(w, DAL, HOU));
    const bh = backhaulFloorOf(w, c, trucks[0]!, loads[0]!, 0, 0)!;
    expect(bh.bound).toBe("cash");
    for (const L of loads) priceAt(L, bh.floorRate + 1e-6);
    const rows: BackhaulTaken[] = [];
    setBackhaulTap(w, (r) => rows.push(r));
    return { w, c, trucks, loads, rows, share: w.cfg.dispatcher.limits.emptyRun.cashShare! };
  }

  it("a person's look at 08, 10, 12, 14 and 16 takes one such load in all, and the next round's bids none", () => {
    const { w, c, loads, rows, share } = fleet(true, 5);
    for (const h of [8, 10, 12, 14, 16]) {
      w.t = 2 * DAY + h * HOUR;
      autoBook(w);
    }
    expect(loads.filter((l) => l.status !== "open")).toHaveLength(1);
    expect(rows).toHaveLength(1);
    // What the load takes is kept on it and counted while it is in hand.
    const taken = loads.find((l) => l.status !== "open")!;
    expect(taken.backhaulRiskFd).toBeCloseTo(-rows[0]!.cashFd, 9);
    expect(backhaulHeldFd(w, c)).toBeCloseTo(-rows[0]!.cashFd, 9);
    expect(backhaulHeldFd(w, c)).toBeLessThanOrEqual(share * 500 + 1e-6);
    // The next round, at 18:00: its look and its bids leave the rest alone.
    w.t = 2 * DAY + 18 * HOUR;
    runBoardRound(w);
    expect(rows).toHaveLength(1);
    expect(loads.filter((l) => l.status !== "open")).toHaveLength(1);
  });

  it("an AI fleet's rounds at 06 and 18 take one such load in all", () => {
    const { w, loads, rows } = fleet(false, 3);
    runBoardRound(w);
    expect(rows).toHaveLength(1);
    w.t += 12 * HOUR;
    // The freight the round posted goes, so the next round reads these loads alone.
    for (const [id, l] of [...w.loads]) if (l.status === "open" && !loads.includes(l)) w.loads.delete(id);
    for (const L of loads) if (L.status === "open") L.postedRound = w.round + 1;
    runBoardRound(w);
    expect(rows).toHaveLength(1);
    expect(loads.filter((l) => l.status !== "open")).toHaveLength(1);
  });

  it("the would-bid and would-book answers count the loads in hand: none for the trucks left", () => {
    const { w, c, trucks, loads } = fleet(true, 3);
    w.t = 2 * DAY + 8 * HOUR;
    autoBook(w);
    const left = trucks.filter((t) => t.loadId === null && t.nextLoadId === undefined);
    expect(left).toHaveLength(2);
    for (const t of left) expect(dispatcherWouldBid(w, c, t)!.bids.filter((b) => loads.some((l) => l.id === b.loadId))).toEqual([]);
    expect([...fleetWouldBook(w, c).keys()].filter((id) => left.some((t) => t.id === id))).toEqual([]);
  });

  it("a load that leaves the truck no longer counts, and one taken again without a mark loses its figure", () => {
    const { w, c, trucks, loads } = fleet(true, 3);
    w.t = 2 * DAY + 8 * HOUR;
    autoBook(w);
    const L = loads.find((l) => l.status !== "open")!;
    const t = trucks.find((x) => x.loadId === L.id || x.nextLoadId === L.id)!;
    expect(backhaulHeldFd(w, c)).toBeGreaterThan(0);
    // Put back on the board, the truck free again: nothing in hand.
    if (t.loadId === L.id) t.loadId = null;
    else delete t.nextLoadId;
    t.status = "idle";
    reopenLoad(w, L);
    expect(backhaulHeldFd(w, c)).toBe(0);
    expect(L.backhaulRiskFd).toBeGreaterThan(0);
    // Booked again by the owner's own hand (no mark): the load keeps no figure.
    setCash(w, c, 400_000);
    priceAt(L, 30);
    expect(bookLoad(w, c, t, L, 0, true)).toBeNull();
    expect(L.backhaulRiskFd).toBeUndefined();
    expect(backhaulHeldFd(w, c)).toBe(0);
  });

  it("delivered, the load no longer counts; a copy of the world counts the same loads in hand", () => {
    const { w, c, trucks, loads, rows } = fleet(true, 2);
    w.t = 2 * DAY + 8 * HOUR;
    autoBook(w);
    expect(rows).toHaveLength(1);
    const held = backhaulHeldFd(w, c);
    expect(held).toBeGreaterThan(0);
    // A copy: the same count, and its next look takes nothing more, as the original's.
    const { w: r } = decodeWorld(encodeWorld(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    expect(backhaulHeldFd(r, r.companies[c.id - 1]!)).toBeCloseTo(held, 12);
    w.t = r.t = 2 * DAY + 10 * HOUR;
    autoBook(w);
    autoBook(r);
    expect(encodeWorld(r)).toBe(encodeWorld(w));
    expect(loads.filter((l) => l.status !== "open")).toHaveLength(1);
    // Stepped to its delivery: its figure stays on the load, and the company's count leaves it out.
    const L = loads.find((l) => l.status !== "open")!;
    for (const x of trucks) if (x.loadId !== L.id && x.nextLoadId !== L.id) x.backhaulRun = { hubs: [HOU, DAL], waitDays: 0 }; // the other truck takes nothing by the rule
    for (let h = 0; h < 48 && L.status !== "delivered"; h++) stepHour(w);
    expect(L.status).toBe("delivered");
    expect(L.backhaulRiskFd).toBeGreaterThan(0);
    let inHand = 0;
    for (const x of trucks) for (const id of [x.loadId, x.nextLoadId]) if (id !== null && id !== undefined) inHand += w.loads.get(id)?.backhaulRiskFd ?? 0;
    expect(backhaulHeldFd(w, c)).toBeCloseTo(inHand, 9);
    expect(trucks.some((x) => x.loadId === L.id || x.nextLoadId === L.id)).toBe(false);
  });
});

describe("dispatcher.backhaul, R3: a brokerage's load is never taken at a cash loss", () => {
  /** setUp's load, posted by an AI brokerage where `brokered`, else by its shipper; legCash as given. */
  function posted(brokered: boolean, legCash = true) {
    const s = setUp(true, 0, true, { "dispatcher.limits.legCash.enabled": legCash });
    if (brokered) {
      const b = formCompany(s.w, { name: "Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: false });
      setCash(s.w, b, 100_000);
      expect(stakeFd(s.w, b, 50_000)).toBeNull(); // its bond, for what it owes carriers
      s.L.brokerId = b.id;
    }
    s.c.orders = [...s.c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
    return s;
  }

  it("the least on a brokerage's load is never under its cash break-even by the ledger's reading; a shipper's load as before", () => {
    const ship = posted(false);
    const sb = backhaulFloorOf(ship.w, ship.c, ship.truck, ship.L, 0, 0)!;
    const bro = posted(true);
    const bb = backhaulFloorOf(bro.w, bro.c, bro.truck, bro.L, 0, 0)!;
    const cashBe = cashBreakEven(bro.w, bro.truck, bro.L, 0, 0);
    expect(sb.floorRate).toBeLessThan(cashBe);
    expect(cashBe).toBeLessThan(bro.card);
    expect(bb).toMatchObject({ bound: "brokered" });
    expect(bb.floorRate).toBeCloseTo(cashBe, 9);
    expect(sb.bound).not.toBe("brokered");
    // With legCash off the bound still reads the ledger's cost (trips.ts loadLegCash).
    const off = posted(true, false);
    const bo = backhaulFloorOf(off.w, off.c, off.truck, off.L, 0, 0)!;
    expect(bo.bound).toBe("brokered");
    expect(bo.floorRate).toBeCloseTo(loadLegCash(off.w, off.truck, off.L, 0).totalFd / (off.L.miles * grossKept(off.w.cfg, off.truck)), 9);
    // The page reads the same.
    expect(backhaulReading(bro.w, bro.truck, bro.L)).toMatchObject({ bound: "brokered", backhaul: { bound: "brokered" } });
    expect(backhaulReading(bro.w, bro.truck, bro.L)!.least).toBeCloseTo(cashBe, 9);
  });

  it("priced between the old least and its cash break-even: the rule bids on and books the shipper's load only", () => {
    for (const brokered of [false, true]) {
      const { w, c, truck, L } = posted(brokered);
      const cashBe = cashBreakEven(w, truck, L, 0, 0);
      // The least the rule would read with no broker on the load, and the cash break-even: priced half way.
      const unbrokered = backhaulFloorOf(w, c, truck, { ...L, brokerId: null }, 0, 0)!;
      expect(unbrokered.floorRate).toBeLessThan(cashBe);
      priceAt(L, (unbrokered.floorRate + cashBe) / 2);
      expect(bidOn(w, c, truck, L) !== null).toBe(!brokered);
      w.t += HOUR; // between rounds
      expect(dispatcherWouldBook(w, c, truck)?.loadId === L.id).toBe(!brokered);
      autoBook(w);
      expect(L.truckId === truck.id).toBe(!brokered);
    }
  });

  it("at or over its cash break-even a brokerage's load is taken, the new bound in its mark", () => {
    const { w, c, truck, L } = posted(true);
    const cashBe = cashBreakEven(w, truck, L, 0, 0);
    priceAt(L, cashBe + 0.01);
    const b = bidOn(w, c, truck, L)!;
    expect(b.backhaul).toMatchObject({ bound: "brokered" });
    expect(b.backhaul!.least).toBeCloseTo(cashBe, 9);
    w.t += HOUR;
    const k = dispatcherWouldBook(w, c, truck)!;
    expect(k.backhaul).toMatchObject({ bound: "brokered" });
    autoBook(w);
    expect(L.truckId).toBe(truck.id);
    const e = dispatchLogOf(w, c.id).find((x) => x.kind === "book" && x.loadId === L.id)!;
    expect(e.kind === "book" && e.backhaul?.bound).toBe("brokered");
  });
});

describe("dispatcher.backhaul, R3: a contract tender", () => {
  const CONTRACTS: StandingOrder = { kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 300 };
  /** setUp's company with a contracts order, and its load Dallas to Houston tendered to it under an active contract at `rate`. */
  function tendered(on: boolean, rate: (s: ReturnType<typeof setUp>, least: number) => number) {
    const s = setUp(on);
    s.c.orders = [...s.c.orders, CONTRACTS];
    // The rule's least read with the switch on, so both arms price the tender alike.
    const probe = setUp(true);
    const bh = backhaulFloorOf(probe.w, probe.c, probe.truck, probe.L, 0, 0)!;
    const id = 1 + s.w.contracts.length;
    const r = rate(s, bh.floorRate);
    s.w.contracts.push({
      id, carrierId: s.c.id, origin: DAL, dest: HOU, laneId: s.L.laneId, equipment: "van", originPlace: s.L.originPlace, destPlace: s.L.destPlace,
      ratePerMile: r, loadsPerWeek: 1, startDay: 0, endDay: 1_000, offerExpiresDay: 0, tendered: 1, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0,
    });
    s.L.contractId = id;
    s.L.tenderedTo = s.c.id;
    s.L.tenderUntil = s.w.t + DAY;
    return { ...s, least: bh.floorRate, rate: r };
  }

  it("is taken down to the rule's least, with its mark; refused under it; refused under the ordinary floor with the rule off", () => {
    for (const on of [true, false]) {
      // Between the rule's least and the card's break-even.
      const { w, c, truck, L, card, least, rate } = tendered(on, (s, least) => (least + s.card) / 2);
      expect(rate).toBeLessThan(card);
      const taken = autoTenders(w).filter((x) => x.load.id === L.id);
      expect(taken.length).toBe(on ? 1 : 0);
      if (on) {
        expect(taken[0]!.truck.id).toBe(truck.id);
        expect(taken[0]!.backhaul).toMatchObject({ least, savedDays: expect.any(Number), hereHub: DAL });
      } else {
        const pass = dispatchLogOf(w, c.id).find((e) => e.kind === "passed" && e.loadId === L.id);
        expect(pass).toMatchObject({ via: "tender", limit: "floor" });
      }
    }
    // Under the least: refused, the least logged as the floor.
    const under = tendered(true, (_s, least) => least - 0.05);
    expect(autoTenders(under.w).filter((x) => x.load.id === under.L.id)).toEqual([]);
    const pass = dispatchLogOf(under.w, under.c.id).find((e) => e.kind === "passed" && e.loadId === under.L.id) as { floorRate?: number } | undefined;
    expect(pass?.floorRate).toBeCloseTo(under.least, 9);
  });

  it("the tenders the rule takes for a company count against its cash share together", () => {
    const w = world(cfgWith(true, { "labor.dispatcher.noise": [0, 0], "labor.owner.span": 3 }));
    const c = company(w, true, [HOME, BIDS, floorOrder(true), CONTRACTS], "ATL", 500);
    const trucks = [0, 1, 2].map(() => truckAt(w, c, DAL, 0, false));
    const loads = [0, 1, 2].map(() => load(w, DAL, HOU));
    const bh = backhaulFloorOf(w, c, trucks[0]!, loads[0]!, 0, 0)!;
    expect(bh.bound).toBe("cash");
    loads.forEach((L, i) => {
      const id = 1 + w.contracts.length;
      w.contracts.push({
        id, carrierId: c.id, origin: DAL, dest: HOU, laneId: L.laneId, equipment: "van", originPlace: L.originPlace, destPlace: L.destPlace,
        ratePerMile: bh.floorRate + 1e-6, loadsPerWeek: 1, startDay: 0, endDay: 1_000, offerExpiresDay: 0, tendered: 1, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0,
      });
      Object.assign(L, { contractId: id, tenderedTo: c.id, tenderUntil: w.t + DAY + i });
    });
    const taken = autoTenders(w);
    expect(taken).toHaveLength(1);
    expect(taken[0]!.backhaul!.cashFd).toBeGreaterThanOrEqual(-w.cfg.dispatcher.limits.emptyRun.cashShare! * 500 - 1e-6);
  });
});

describe("dispatcher.backhaul, R4: no undercut", () => {
  it("on such a load every dispatcher bids its ceiling, not its least; a person's bid is never under Book now", () => {
    const { w, c, truck, L, card } = setUp(true, 0);
    L.ceiling = 0.9 * card;
    L.bookNow = 0.8 * card;
    const least = backhaulFloorOf(w, c, truck, L, 0, 0)!.floorRate;
    expect(least).toBeLessThan(L.bookNow);
    const b = bidOn(w, c, truck, L)!;
    expect(b.rate).toBeCloseTo(L.ceiling, 12);
    expect(b.floor).toBeCloseTo(least, 12);
    const bot = company(w, false, [HOME, BIDS, floorOrder(false)]);
    const t2 = truckAt(w, bot, DAL, 0);
    const ai = bidsFromStandingOrders(w, bot, indexOpenLoads(w)).find((x) => x.truckId === t2.id && x.loadId === L.id)!;
    expect(ai.rate).toBeCloseTo(L.ceiling, 12);
    // Two trucks after the same load bid the same rate: the round goes to one of them at the ceiling.
    runBoardRound(w);
    expect([truck.id, t2.id]).toContain(L.truckId);
    expect(L.clearedRate).toBeCloseTo(L.ceiling, 12);
  });

  it("its ordinary ask where that is lower than the ceiling, and never under its least", () => {
    const { w, c, truck, L, card } = setUp(true, 0);
    const pct = (p: number): StandingOrder => ({ kind: "bid", maxDeadheadMi: 150, price: { mode: "ceilingPct", pct: p } });
    c.orders = [HOME, pct(0.95), floorOrder(true)];
    const least = backhaulFloorOf(w, c, truck, L, 0, 0)!.floorRate;
    L.ceiling = 0.9 * card;
    L.bookNow = 0.5 * least; // under the least, so the person's Book now does not raise the bid
    expect(bidOn(w, c, truck, L)!.rate).toBeCloseTo(0.95 * L.ceiling, 12);
    c.orders = [HOME, pct(0.1), floorOrder(true)];
    expect(0.1 * L.ceiling).toBeLessThan(least);
    expect(bidOn(w, c, truck, L)!.rate).toBeCloseTo(least, 12);
  });

  it("a person's look takes no such load whose Book now is under the least; the round still bids its ceiling", () => {
    const { w, c, truck, L, card } = setUp(true, 0);
    c.orders = [...c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
    const least = backhaulFloorOf(w, c, truck, L, 0, 0)!.floorRate;
    L.ceiling = 0.9 * card;
    L.bookNow = 0.9 * least;
    w.t += HOUR;
    autoBook(w);
    expect(L.status).toBe("open");
    w.t += 11 * HOUR;
    expect(bidOn(w, c, truck, L)!.rate).toBeCloseTo(L.ceiling, 12);
  });
});

describe("dispatcher.backhaul, R5: picking among such loads", () => {
  it("the most cash result plus the days saved × opportunityFdPerDay; the card's order would pick the other", () => {
    const { w, c, truck, L } = setUp(true, 0);
    // Houston and San Antonio both markets with no wait (the same days saved); San Antonio's the better lookahead.
    setIndex(w, HOU, 2);
    setIndex(w, SAT, 3);
    const far = load(w, DAL, SAT);
    const team = teamOf(w, c);
    const card = cardBreakEvenAt(w, truck, L, team, fuelPrice(w));
    const cardFar = cardBreakEvenAt(w, truck, far, team, fuelPrice(w));
    priceAt(L, 0.95 * card);
    priceAt(far, 0.85 * cardFar);
    const bids = dispatcherWouldBid(w, c, truck, w.t)!.bids;
    expect(bids.map((b) => b.loadId).sort()).toEqual([L.id, far.id].sort());
    const saved = waitAt(w, c, DAL) - waitAt(w, c, HOU);
    expect(waitAt(w, c, DAL) - waitAt(w, c, SAT)).toBe(saved);
    const rank = (b: (typeof bids)[number]) => {
      const l = w.loads.get(b.loadId)!;
      return pricedAt(w, truck, b.rate, cashBreakEven(w, truck, l, b.dhMi, 0), l.miles, l).profitFd + saved * 400;
    };
    expect(bids[0]!.loadId).toBe(L.id);
    expect(rank(bids[0]!)).toBeGreaterThan(rank(bids[1]!));
    expect(backhaulRank(w, truck, L, bids[0]!.rate, cashBreakEven(w, truck, L, 0, 0), saved, 0)).toBeCloseTo(rank(bids[0]!), 6);
    // The order for loads over the floor (rate less break-even, by the mile, and the lookahead) puts San Antonio first.
    const ordinary = (l: Load, be: number) => (l.ceiling - be) * l.miles + lookaheadValue(w, team, l.dest, "van");
    expect(ordinary(far, cardFar)).toBeGreaterThan(ordinary(L, card));
  });
});

describe("dispatcher.backhaul, R6: the empty run, the run guard and the rest kept", () => {
  /** An AI carrier with a reposition order to Houston, its van at Dallas, and a load ready tomorrow to `to` at 0.9 of its card. */
  function aiSetUp(on: boolean, to: number) {
    const w = world(cfgWith(on));
    setIndex(w, SAT, 0.5);
    const c = company(w, false, [BIDS, floorOrder(false), { kind: "reposition", afterIdleRounds: 0, to: { hubId: "HOU" } }]);
    const truck = truckAt(w, c, DAL, 0);
    const tomorrow = 3 * DAY + 6 * HOUR;
    const L = load(w, DAL, to, { readyT: tomorrow, latestPickupT: tomorrow + 12 * HOUR, latestDeliveryT: tomorrow + 3 * DAY, appointmentT: tomorrow + 2 * DAY });
    const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
    priceAt(L, 0.9 * card);
    return { w, c, truck, L };
  }

  it("an AI truck holds its empty run while a load the rule takes goes to that hub or to a market with a shorter wait; off, it runs", () => {
    for (const on of [false, true]) {
      for (const to of [HOU, OKC]) {
        const { w, c, truck } = aiSetUp(on, to);
        expect(waitAt(w, c, OKC)).toBeLessThan(waitAt(w, c, HOU));
        expect(backhaulHolds(w, c, truck, HOU)).toBe(on);
        runBoardRound(w);
        expect(truck.status).toBe(on ? "idle" : "repositioning");
      }
    }
  });

  it("a load to a market with a longer wait than the run's hub does not hold it", () => {
    const { w, c, truck } = aiSetUp(true, SAT);
    expect(waitAt(w, c, SAT)).toBeGreaterThan(waitAt(w, c, HOU));
    expect(backhaulHolds(w, c, truck, HOU)).toBe(false);
    runBoardRound(w);
    expect(truck.status).toBe("repositioning");
  });

  it("a person's truck: a load the rule takes pays it where it stands, so the empty-run order runs nothing", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card } = setUp(on, 0);
      priceAt(L, 0.85 * card);
      expect(payingMoves(w, c, truck, sitsAtRoundInHand(w)).here()).toBe(on);
    }
  });

  it("along a run the truck never goes back to a market of the run, and each market waits less than any before", () => {
    const { w, c, truck, L, card } = setUp(true, 0);
    priceAt(L, 0.85 * card);
    const rows: BackhaulTaken[] = [];
    setBackhaulTap(w, (r) => rows.push(r));
    runBoardRound(w);
    expect(L.truckId).toBe(truck.id);
    expect(rows.map((r) => r.loadId)).toEqual([L.id]);
    const houWait = rows[0]!.waitThereDays; // Houston's wait as the load was taken
    expect(truck.backhaulRun).toEqual({ hubs: [DAL, HOU], waitDays: houWait });
    // Delivered at Houston; the markets turn: Houston now the slowest, Dallas as Houston was.
    L.status = "delivered";
    Object.assign(truck, { status: "idle", loadId: null, place: PLACE_OF_HUB[HOU]!, targetPlace: PLACE_OF_HUB[HOU]!, hub: HOU, targetHub: HOU, idleSinceT: w.t });
    delete truck.nextLoadId;
    setIndex(w, HOU, 0.3);
    setIndex(w, DAL, 0.6);
    const back = load(w, HOU, DAL);
    priceAt(back, 0.85 * cardBreakEvenAt(w, truck, back, teamOf(w, c), fuelPrice(w)));
    expect(waitAt(w, c, DAL)).toBeLessThan(waitAt(w, c, HOU));
    expect(backhaulFloorOf(w, c, truck, back, 0, 0)).toBeNull();
    expect(bidOn(w, c, truck, back)).toBeNull();
    // A market not in the run: only where it waits less than the run's shortest so far.
    setIndex(w, OKC, 0.6);
    const on = load(w, HOU, OKC);
    priceAt(on, 0.85 * cardBreakEvenAt(w, truck, on, teamOf(w, c), fuelPrice(w)));
    expect(waitAt(w, c, OKC)).toBeCloseTo(houWait, 12);
    expect(backhaulFloorOf(w, c, truck, on, 0, 0)).toBeNull();
    setIndex(w, OKC, 0.8);
    expect(backhaulFloorOf(w, c, truck, on, 0, 0)).not.toBeNull();
    // Without the run the load back would be taken under the floor.
    delete truck.backhaulRun;
    expect(bidOn(w, c, truck, back)).not.toBeNull();
  });

  it("a run holds the market the truck stood in when it took its first load, picked up in another market: no load back there", () => {
    const [ONT, LAX, PHX] = ["ONT", "LAX", "PHX"].map(hubIdx) as [number, number, number];
    const w = world(cfgWith(true, { "labor.dispatcher.noise": [0, 0] }));
    setIndex(w, ONT, 0.3);
    setIndex(w, LAX, 0.3);
    setIndex(w, PHX, 0.8);
    const c = company(w, false, [BIDS, floorOrder(false)]);
    const truck = truckAt(w, c, ONT, 0);
    const first = load(w, LAX, PHX);
    priceAt(first, 0.85 * cardBreakEvenAt(w, truck, first, teamOf(w, c), fuelPrice(w)));
    runBoardRound(w);
    expect(first.truckId).toBe(truck.id);
    expect(truck.backhaulRun!.hubs).toEqual([ONT, LAX, PHX]);
    // Delivered at Phoenix; Ontario now waits less than Phoenix did when the first load was taken.
    first.status = "delivered";
    Object.assign(truck, { status: "idle", loadId: null, place: PLACE_OF_HUB[PHX]!, targetPlace: PLACE_OF_HUB[PHX]!, hub: PHX, targetHub: PHX, idleSinceT: w.t });
    setIndex(w, PHX, 0.3);
    setIndex(w, ONT, 0.95);
    const back = load(w, PHX, ONT);
    priceAt(back, 0.85 * cardBreakEvenAt(w, truck, back, teamOf(w, c), fuelPrice(w)));
    expect(waitAt(w, c, ONT)).toBeLessThan(truck.backhaulRun!.waitDays);
    expect(backhaulFloorOf(w, c, truck, back, 0, 0)).toBeNull();
    w.t += 4 * HOUR;
    runBoardRound(w);
    expect(back.truckId).toBeNull();
    // With no run the rule reaches it.
    delete truck.backhaulRun;
    expect(backhaulFloorOf(w, c, truck, back, 0, 0)).not.toBeNull();
  });

  it("along a run a load picked up in another market of the run is not reached; one picked up where the truck stands is", () => {
    const [EWR, PHL, CHI] = ["EWR", "PHL", "CHI"].map(hubIdx) as [number, number, number];
    const w = world(cfgWith(true, { "labor.dispatcher.noise": [0, 0] }));
    setIndex(w, EWR, 0.3);
    setIndex(w, PHL, 0.3);
    setIndex(w, CHI, 0.9);
    const c = company(w, false, [BIDS, floorOrder(false)]);
    const truck = truckAt(w, c, PHL, 0);
    truck.backhaulRun = { hubs: [EWR, PHL], waitDays: 5 };
    const there = load(w, EWR, CHI);
    priceAt(there, 0.85 * cardBreakEvenAt(w, truck, there, teamOf(w, c), fuelPrice(w)));
    const dh = placeLegMiles(w, truck.place, there.originPlace);
    expect(dh).toBeLessThan(150);
    expect(backhaulFloorOf(w, c, truck, there, dh, 0)).toBeNull();
    const here = load(w, PHL, CHI);
    priceAt(here, 0.85 * cardBreakEvenAt(w, truck, here, teamOf(w, c), fuelPrice(w)));
    expect(backhaulFloorOf(w, c, truck, here, 0, 0)).not.toBeNull();
    here.status = "expired"; // off the board: the round reads the other load alone
    runBoardRound(w);
    expect(there.truckId).toBeNull();
    // With no run the rule reaches the load at the other market and the round gives it to the truck.
    const w2 = world(cfgWith(true, { "labor.dispatcher.noise": [0, 0] }));
    for (const [h, v] of [[EWR, 0.3], [PHL, 0.3], [CHI, 0.9]] as const) setIndex(w2, h, v);
    const c2 = company(w2, false, [BIDS, floorOrder(false)]);
    const t2 = truckAt(w2, c2, PHL, 0);
    const there2 = load(w2, EWR, CHI);
    priceAt(there2, 0.85 * cardBreakEvenAt(w2, t2, there2, teamOf(w2, c2), fuelPrice(w2)));
    expect(backhaulFloorOf(w2, c2, t2, there2, dh, 0)).not.toBeNull();
    runBoardRound(w2);
    expect(there2.truckId).toBe(t2.id);
  });

  it("the owner's own booking is not limited, and a load taken any other way ends the run", () => {
    const { w, c, truck } = setUp(true, 0);
    truck.backhaulRun = { hubs: [OKC, DAL], waitDays: 0.1 };
    setCash(w, c, 0);
    const L = load(w, DAL, OKC);
    expect(bookLoad(w, c, truck, L, 0, true, 0.2)).toBeNull();
    expect(L.truckId).toBe(truck.id);
    expect(truck.backhaulRun).toBeUndefined();
  });

  it("with the cash floor: such a load is on the lower of the ordinary floor (the cash floor's) and the rule's least", () => {
    for (const on of [false, true]) {
      // The owner's truck idle a day and more: on the cash basis, desperation 1 away from home.
      const { w, c, truck, L, card, cash } = setUp(on, 30 * HOUR, true, { "dispatcher.limits.cashFloor.enabled": true });
      const bh = backhaulFloorOf(w, c, truck, L, 0, 0);
      expect(bh !== null).toBe(on);
      // Off: the cash floor (cheapOut's 12% under the card's is over it). On: the rule's least, under the cash floor.
      expect(truckFloor(w, c, truck, L, card)).toBeCloseTo(on ? Math.min(cash, bh!.floorRate) : Math.min(cash, card * (1 - 0.12)), 9);
      if (on) expect(bh!.floorRate).toBeLessThan(cash);
      // A load into a market with a longer wait: the cash floor, either way.
      const flat = load(w, DAL, OKC);
      setIndex(w, OKC, 0.25);
      const fc = cardBreakEvenAt(w, truck, flat, teamOf(w, c), fuelPrice(w));
      expect(truckFloor(w, c, truck, flat, fc)).toBeCloseTo(Math.min(fc, cashBreakEven(w, truck, flat, 0, 0)), 9);
    }
  });
});

describe("dispatcher.backhaul, R7: what the page reads", () => {
  it("backhaulReading gives the waits, the days saved, the least and its bound, the cash result and the empty run", () => {
    const off = setUp(false, 0);
    const ro = backhaulReading(off.w, off.truck, off.L)!;
    expect(ro).toMatchObject({ backhaul: null, bound: "ordinary" });
    expect(ro.least).toBeCloseTo(off.card, 9);
    const { w, c, truck, L, card, cash } = setUp(true, 0);
    const r = backhaulReading(w, truck, L, 0.85 * card)!;
    const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
    expect(r).toMatchObject({ haul: loadHaul(w, L), backhaul: { floorRate: bh.floorRate, bound: bh.bound, worthFd: bh.worthFd }, bound: bh.bound, rate: 0.85 * card });
    expect(r.waitHereDays).toBeCloseTo(waitAt(w, c, DAL), 12);
    expect(r.waitThereDays).toBeCloseTo(waitAt(w, c, HOU), 12);
    expect(r.savedDays).toBeCloseTo(bh.savedDays, 12);
    expect(r.breakEven).toBeCloseTo(card, 9);
    expect(r.cashBreakEven).toBeCloseTo(cash, 9);
    expect(r.ordinary).toBeCloseTo(card, 9);
    expect(r.least).toBeCloseTo(bh.floorRate, 9);
    expect(r.least).toBeCloseTo(truckFloor(w, c, truck, L, card), 9);
    expect(r.cashFd).toBeCloseTo(pricedAt(w, truck, 0.85 * card, cash, L.miles, L).profitFd, 6);
    expect(r.emptyRunFd).toBeCloseTo(bh.emptyRunFd, 6);
    expect(r.emptyRunMi).toBe(emptyRunCost(w, truck, DAL, HOU).mi);
  });

  it("the would-bid and would-book answers carry the rule's mark on such a load only", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card } = setUp(on, 0);
      c.orders = [...c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
      priceAt(L, 0.85 * card);
      const b = bidOn(w, c, truck, L);
      expect(b?.backhaul?.least ?? null).toBe(on ? b!.floor : null);
      w.t += HOUR;
      const k = dispatcherWouldBook(w, c, truck);
      expect(k?.backhaul !== undefined).toBe(on);
      if (k?.backhaul) expect(k.backhaul.least).toBeCloseTo(k.floorRate, 12);
    }
  });
});

describe("dispatcher.backhaul: the log", () => {
  const withMark = (e: DispatchLogEntry) => (e.kind === "bid" || e.kind === "book") && e.backhaul !== undefined;

  it("a load won under the ordinary floor by the rule: its bid entry keeps the least, its bound, the days saved and the empty run", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card } = setUp(on, 0);
      priceAt(L, 0.85 * card);
      const saved = waitAt(w, c, DAL) - waitAt(w, c, HOU); // as the round reads them
      const rows: BackhaulTaken[] = [];
      setBackhaulTap(w, (r) => rows.push(r));
      runBoardRound(w);
      const e = dispatchLogOf(w, c.id).find((x): x is Extract<DispatchLogEntry, { kind: "bid" }> => x.kind === "bid" && x.loadId === L.id);
      if (!on) {
        expect(e).toBeUndefined();
        expect(rows).toEqual([]);
        continue;
      }
      expect(e?.result).toBe("won");
      const m = e!.backhaul!;
      expect(e!.rate).toBeLessThan(m.ordinary);
      expect(m.breakEven).toBeCloseTo(card, 6);
      expect(m.least).toBeCloseTo(e!.floorRate!, 12);
      expect(m.savedDays).toBeCloseTo(saved, 9);
      expect(m.emptyRunFd).toBeCloseTo(emptyRunCost(w, truck, DAL, HOU).cashFd, 6);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ loadId: L.id, truckId: truck.id, rate: e!.rate, least: m.least, bound: m.bound, savedDays: m.savedDays, emptyRunFd: m.emptyRunFd });
    }
  });

  it("a booking at Book now by the rule keeps the same on its entry; a load over the floor keeps none", () => {
    for (const over of [false, true]) {
      const { w, c, truck, L, card } = setUp(true, 0);
      c.orders = [...c.orders, { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
      priceAt(L, over ? card + 0.3 : 0.85 * card);
      w.t += HOUR; // between rounds
      autoBook(w);
      expect(L.truckId).toBe(truck.id);
      const e = dispatchLogOf(w, c.id).find((x) => x.kind === "book" && x.loadId === L.id)!;
      expect(withMark(e)).toBe(!over);
      expect(truck.backhaulRun !== undefined).toBe(!over);
    }
  });
});

describe("dispatcher.backhaul: what the lease holds toward the owner's truck, in the mark", () => {
  it("a leased truck whose deposit is short: the mark keeps the hold at the rate, as the ledger holds it at delivery; an owned truck's keeps none", () => {
    for (const leased of [true, false]) {
      const w = world(cfgWith(true));
      const c = formCompany(w, { name: "Mine", role: "carrier", homeHubId: "ATL", strategy: "test", orders: [], freePath: leased, human: true });
      c.orders = [HOME, BIDS, floorOrder(true), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }];
      c.firstHandBidDay = 0;
      setCash(w, c, 400_000);
      c.authority.since -= 400;
      let truck: Truck;
      if (leased) {
        truck = w.trucksByCompany.get(c.id)![0]!;
        truck.place = truck.targetPlace = PLACE_OF_HUB[DAL]!;
        truck.hub = truck.targetHub = DAL;
        expect(truck.lease).toBe("npc");
        expect(truck.depositDueFd - truck.depositFd).toBeGreaterThan(1);
      } else truck = truckAt(w, c, DAL, 0);
      const L = load(w, DAL, HOU);
      priceAt(L, 0.85 * cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w)));
      w.t += HOUR; // between rounds
      autoBook(w);
      expect(L.truckId).toBe(truck.id);
      const e = dispatchLogOf(w, c.id).find((x): x is Extract<DispatchLogEntry, { kind: "book" }> => x.kind === "book" && x.loadId === L.id)!;
      const m = e.backhaul!;
      expect(m).toBeDefined();
      if (!leased) {
        expect(m.heldFd).toBeUndefined();
        continue;
      }
      const owed = truck.depositDueFd - truck.depositFd;
      expect(m.heldFd).toBeCloseTo(Math.min(owed, e.rate * L.miles * w.cfg.freeEntry.leases.byValue.escrowShareOfPay), 9);
      const before = truck.depositFd;
      for (let h = 0; h < 72 && L.status !== "delivered"; h++) stepHour(w);
      expect(L.status).toBe("delivered");
      expect(L.clearedRate).toBeCloseTo(e.rate, 12);
      expect(truck.depositFd - before).toBeCloseTo(m.heldFd!, 6);
    }
  });
});

describe("dispatcher.backhaul: a copy of a world", () => {
  it("a bots' world with the rule on, restored with trucks on a run, steps on as the original", () => {
    const w = createWorld({ cfg: applyLevers(LIVE, { "dispatcher.backhaul.enabled": true }), net, feeds: neutralFeeds, seed: 20_261_223 });
    populate(w, { freeOwnerOperators: 40, fleets: 4, brokers: 2 });
    const rows: BackhaulTaken[] = [];
    setBackhaulTap(w, (r) => rows.push(r));
    for (let h = 0; h < 10 * 24 && !w.trucks.some((t) => t.backhaulRun !== undefined); h++) stepHour(w, ruleBotHook);
    expect(rows.length).toBeGreaterThan(0);
    const onRun = w.trucks.filter((t) => t.backhaulRun !== undefined);
    expect(onRun.length).toBeGreaterThan(0);
    const enc = (x: World) => encodeWorld(x, botState(x));
    const { w: r, extras } = decodeWorld(enc(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    restoreBotState(r, extras as BotState);
    for (const t of onRun) expect(r.trucks[t.id - 1]!.backhaulRun).toEqual(t.backhaulRun);
    for (let d = 1; d <= 3; d++) {
      for (let h = 0; h < 24; h++) {
        stepHour(w, ruleBotHook);
        stepHour(r, ruleBotHook);
      }
      expect(enc(r)).toBe(enc(w));
    }
  }, 120_000);

  it("a world with a person's company, the cash floor and stand-ins on, restored mid-run, steps on as the original", () => {
    const game: EconomyConfig = { ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false }, token: { ...LIVE.token, enabled: true } };
    const cfg = applyLevers(game, {
      "population.dial.enabled": false,
      "freight.workingTrucks.enabled": true,
      "freight.followTrucks.enabled": true,
      "freight.openMap.enabled": true,
      "population.humansOnly.enabled": true,
      "population.humansOnly.standIns": 30,
      "population.humansOnly.standInsPerMonth": 0,
      "population.humansOnly.standInsCap": 30,
      "population.humansOnly.firstBidEases": true,
      "dispatcher.backhaul.enabled": true,
      "dispatcher.limits.cashFloor.enabled": true,
      "dispatcher.limits.legCash.enabled": true,
      "labor.owner.drawOwnShare.enabled": true,
    });
    const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 47 }) }, seed: 47, test: true });
    const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
    populate(w, { freeOwnerOperators: 30, fleets: 0, brokers: 0, homes, standIns: true });
    const orders: StandingOrder[] = [
      { kind: "bid", maxDeadheadMi: 150, price: { mode: "clearsNear", pct: 0 } },
      floorOrder(true),
      { kind: "bookNow", breakEvenPlusPct: 0.2, maxDeadheadMi: 150 },
      HOME,
    ];
    const me = formCompany(w, { name: "Me", role: "carrier", homeHubId: homes[0]!, strategy: "player:me", human: true, orders, freePath: true });
    me.firstHandBidDay = 0;
    const rows: BackhaulTaken[] = [];
    setBackhaulTap(w, (r) => rows.push(r));
    for (let h = 0; h < 30 * 24 && !(h >= 10 * 24 && w.trucks.some((t) => t.backhaulRun !== undefined)); h++) stepHour(w, ruleBotHook);
    expect(rows.length).toBeGreaterThan(0);
    expect(w.companies.some((x) => x.standIn === true && x.firstHandBidDay !== null)).toBe(true);
    expect(dispatchLogOf(w, me.id).some((e) => (e as { backhaul?: unknown }).backhaul !== undefined)).toBe(true); // the person's dispatcher took one
    const onRun = w.trucks.filter((t) => t.backhaulRun !== undefined);
    expect(onRun.length).toBeGreaterThan(0);
    const enc = (x: World) => encodeWorld(x, botState(x));
    const { w: r, extras } = decodeWorld(enc(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    restoreBotState(r, extras as BotState);
    for (const t of onRun) expect(r.trucks[t.id - 1]!.backhaulRun).toEqual(t.backhaulRun);
    expect(r.companies.filter((x) => x.standIn === true).length).toBe(w.companies.filter((x) => x.standIn === true).length);
    for (let d = 1; d <= 3; d++) {
      for (let h = 0; h < 24; h++) {
        stepHour(w, ruleBotHook);
        stepHour(r, ruleBotHook);
      }
      expect(enc(r)).toBe(enc(w));
    }
  }, 240_000);
});

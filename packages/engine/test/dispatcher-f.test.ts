import { describe, expect, it } from "vitest";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  autoBook,
  bidsFromStandingOrders,
  canMake,
  cardBreakEvenAt,
  companyAccount,
  createWorld,
  dispatchLogOf,
  emptyRunArrival,
  emptyRunCost,
  formCompany,
  homeMiles,
  freeOf,
  handReachMi,
  indexOpenLoads,
  MANUAL_BID_MAX_DEADHEAD_MI,
  moveTrucks,
  payingMoves,
  placeHours,
  placeLegMiles,
  placeMiles,
  placeOfHub,
  placeToll,
  profitAt,
  profitOverCredit,
  reachLimit,
  reachRefusal,
  rentCreditFd,
  rentDueWeek,
  runBoardRound,
  startEmptyRun,
  teamOf,
  trueBreakEven,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch F, engine side (patch 1): a log entry's profit is the chip's (profitAt); an empty run's cash
 * beside its cost (trips.ts emptyRunCost cashFd), carried on the notice, its log entries and the move's; the reach's cap
 * in miles (dispatcher.limits.reach.capMi); when loading starts at the shipper (windows.ts Reach.loadT); and the arrival
 * of an empty run by the plan canMake drives with (truckSits.ts emptyRunArrival). Patch 2: a human company's empty miles to
 * a pickup by the road (board.roadMilesHuman, world.ts emptyMiles).
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's switches start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on since 0.27.0, which would run each rule's tests under all the others. The live set itself is
// held in live-levers.test.ts.
const cfgWith = (limits: Limits = {}, over: Partial<EconomyConfig> = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: economyConfig.board.roadMilesHuman },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, defaultRegionMi: null, ...limits } },
  ...over,
});
const LIMITS: Limits = { enabled: true };
const RENT = (on: boolean): Limits => ({ rentCredit: { enabled: on, share: 1 } });
const REACH = (capMi: number | null = null): Limits => ({ reach: { enabled: true, perDay: 1, capMult: 2, capMi } });
const BID = (mi = 150, pct = 0.1): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct } });
const LOOK = (mi = 150): StandingOrder => ({ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: mi });

function carrier(w: World, name: string, human: boolean, orders: StandingOrder[], lease: "npc" | "owned" = "npc"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, lease, "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

function world(cfg: EconomyConfig, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  return w;
}

function load(w: World, origin: number, dest: number, over: Partial<Load> = {}): Load {
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A lane out of a hub of 150 to 600 miles, ending as near Dallas as any (inside any region). */
const laneFrom = (o: number) => net.lanes.filter((l) => l.origin === o && l.miles > 150 && l.miles < 600).sort((a, b) => hubMiles({ net } as World, a.dest, DAL) - hubMiles({ net } as World, b.dest, DAL))[0]!;
const ofKind = <K extends DispatchLogEntry["kind"]>(w: World, c: Company, kind: K) => dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: K }> => e.kind === kind);
/** A board round, then the round's own new freight taken off again. */
const round = (w: World): void => {
  const keep = new Set([...w.loads.keys()]);
  runBoardRound(w);
  for (const id of [...w.loads.keys()]) if (!keep.has(id)) w.loads.delete(id);
};
/** The empty miles from Dallas's own place to a hub's. */
const fromDal = (hub: number) => placeMiles({ net } as World, PLACE_OF_HUB[DAL]!, PLACE_OF_HUB[hub]!);

describe("item 1: a log entry's profit is the chip's", () => {
  /** A truck idle at Dallas with a load there; `lease` its lease, the rent credit on or off. */
  const setup = (lease: "npc" | "owned", credit: boolean, orders: StandingOrder[] = [BID()], limits: Limits = {}) => {
    const w = world(cfgWith({ ...LIMITS, ...RENT(credit), ...limits }));
    const { c, truck } = carrier(w, "Chip Freight", true, orders, lease);
    w.t = 2 * DAY;
    truck.idleSinceT = w.t;
    const l = load(w, DAL, laneFrom(DAL).dest);
    return { w, c, truck, l };
  };

  it("a sealed bid's profitFd is profitAt for its truck: a leased truck with the rent credit on and off, and an owned truck", () => {
    for (const [lease, credit] of [["npc", true], ["npc", false], ["owned", false]] as const) {
      const { w, c, truck, l } = setup(lease, credit);
      if (lease === "npc" && credit) expect(rentCreditFd(w, truck, l)!).toBeGreaterThan(0);
      bidsFromStandingOrders(w, c, indexOpenLoads(w));
      const [e] = ofKind(w, c, "bid");
      expect(e).toBeDefined();
      expect(e!.profitFd).toBeCloseTo(profitAt(w, truck, e!.rate, e!.breakEven, l.miles, l), 9);
      // The estimated net leaves out the lessor's share; the chip's takes it off.
      if (lease === "npc" && !credit) expect(e!.profitFd!).toBeLessThan(e!.netFd);
    }
  });

  it("a book-now booking, a hand booking and a pass for the region each carry profitFd = profitAt", () => {
    // Book now (autoBook): the dispatcher's own booking.
    const b = setup("npc", true, [LOOK()]);
    autoBook(b.w);
    const [book] = ofKind(b.w, b.c, "book");
    expect(book).toMatchObject({ via: "bookNow", loadId: b.l.id });
    expect(book!.profitFd).toBeCloseTo(profitAt(b.w, b.truck, book!.rate, book!.breakEven, b.l.miles, b.l), 9);
    // By hand: the owner's own booking.
    const h = setup("npc", true, []);
    expect(applyAction(h.w, h.c.id, { type: "book_load", truckId: h.truck.id, loadId: h.l.id })).toEqual({ ok: true });
    const [hand] = ofKind(h.w, h.c, "hand");
    expect(hand!.profitFd).toBeCloseTo(profitAt(h.w, h.truck, hand!.rate, hand!.breakEven, h.l.miles, h.l), 9);
    // Passed for the region: a load that ends far from home with a region of 50 hub miles.
    const p = setup("npc", false, [BID()], { defaultRegionMi: 50 });
    const far = net.lanes.filter((l) => l.origin === DAL && hubMiles(p.w, l.dest, DAL) > 300).sort((x, y) => x.miles - y.miles)[0]!;
    p.w.loads.clear();
    const fl = load(p.w, DAL, far.dest);
    bidsFromStandingOrders(p.w, p.c, indexOpenLoads(p.w));
    const [passed] = ofKind(p.w, p.c, "passed");
    expect(passed).toMatchObject({ limit: "region", loadId: fl.id });
    expect(passed!.profitFd).toBeCloseTo(profitAt(p.w, p.truck, passed!.rate, passed!.breakEven, fl.miles, fl), 9);
  });

  it("the limits off: no log, and the bids are the same", () => {
    const on = setup("npc", true);
    const off = setup("npc", true, [BID()], { enabled: false });
    const a = bidsFromStandingOrders(on.w, on.c, indexOpenLoads(on.w));
    const b = bidsFromStandingOrders(off.w, off.c, indexOpenLoads(off.w));
    expect(dispatchLogOf(off.w, off.c.id)).toEqual([]);
    expect(a.map((x) => x.loadId)).toEqual(b.map((x) => x.loadId));
  });
});

describe("item 2: an empty run's cash", () => {
  /** The ledger keeps whole cents, each posting rounded (fuel, maintenance, its tax, the pay, the tolls). */
  const CENTS = 0.03;
  /** Drives a truck idle at Dallas empty to Houston, hour by hour (only the trucks move), and gives the cash it took. */
  const drive = (w: World, c: Company, truck: Truck): number => {
    const before = w.ledger.balance(companyAccount(c.id));
    startEmptyRun(w, truck, HOU);
    for (let h = 0; h < 24 && truck.status !== "idle"; h++) {
      moveTrucks(w);
      w.t += 60;
    }
    expect(truck.status).toBe("idle");
    expect(truck.hub).toBe(HOU);
    return before - w.ledger.balance(companyAccount(c.id));
  };
  const setup = () => {
    const w = world(cfgWith());
    const { c, truck } = carrier(w, "Run Freight", true, []);
    w.t = 3 * DAY + 6 * 60;
    return { w, c, truck };
  };

  it("an owner who drives: cashFd is what the company's cash falls by, the driver's pay kept in the company", () => {
    const { w, c, truck } = setup();
    expect(w.staff[truck.driverId - 1]!.owner).toBe(true);
    const run = emptyRunCost(w, truck, truck.hub, HOU);
    expect(run.mi).toBe(placeLegMiles(w, truck.place, placeOfHub(HOU)));
    expect(run.parts.wages).toBeGreaterThan(0);
    expect(run.cashFd).toBeLessThan(run.costFd); // the pay stays
    expect(Math.abs(drive(w, c, truck) - run.cashFd)).toBeLessThan(CENTS);
  });

  it("a hired driver: cashFd is what the company's cash falls by, the driver's pay paid out", () => {
    const { w, c, truck } = setup();
    const s = w.staff.find((x) => x.kind === "driver" && x.status === "pool" && !x.owner)!;
    s.status = "employed";
    s.companyId = c.id;
    s.pay = 0.6;
    w.staffByCompany.get(c.id)!.push(s);
    seatDriver(w, s, truck);
    expect(w.staff[truck.driverId - 1]!.owner).toBe(false);
    const run = emptyRunCost(w, truck, truck.hub, HOU);
    expect(run.parts.wages).toBeCloseTo(0.6 * run.mi, 9);
    expect(run.cashFd).toBeGreaterThan(run.costFd); // the pay goes out with the rest, and the maintenance too
    expect(Math.abs(drive(w, c, truck) - run.cashFd)).toBeLessThan(CENTS);
  });

  /** repositionPays: a truck at Dallas ordered to a hub past its reach where a load pays it, the notice two rounds ahead. */
  const posted = (pays: boolean) => {
    const w = world(cfgWith({ enabled: true, repositionPays: pays, repositionNoticeRounds: 2 }));
    const x = net.hubs.map((_, j) => j).filter((j) => j !== DAL && hubMiles(w, DAL, j) <= 350 && fromDal(j) > 170).sort((a, b) => fromDal(a) - fromDal(b))[0]!;
    const { c, truck } = carrier(w, "Notice Freight", true, [LOOK(), { kind: "reposition", afterIdleRounds: 0, to: { hubId: net.hubs[x]!.id } }]);
    load(w, x, laneFrom(x).dest);
    return { w, c, truck, x };
  };

  it("repositionPays: the notice, its post and the move made carry the run's cost and cash", () => {
    const { w, c, truck, x } = posted(true);
    round(w);
    const run = emptyRunCost(w, truck, truck.hub, x);
    expect(truck.moveNotice).toMatchObject({ hub: x });
    expect(truck.moveNotice!.costFd).toBeCloseTo(run.costFd, 9);
    expect(truck.moveNotice!.cashFd).toBeCloseTo(run.cashFd, 9);
    const [post] = ofKind(w, c, "notice");
    expect(post).toMatchObject({ step: "post", hub: x });
    expect(post!.cashFd).toBeCloseTo(run.cashFd, 9);
    round(w);
    const before = emptyRunCost(w, truck, truck.hub, x);
    round(w);
    expect(truck.status).toBe("repositioning");
    const [move] = ofKind(w, c, "reposition");
    expect(move).toMatchObject({ hub: x, emptyMi: before.mi });
    expect(move!.costFd).toBeCloseTo(before.costFd, 9);
    expect(move!.cashFd).toBeCloseTo(before.cashFd, 9);
  });

  it("repositionPays: a withdrawal carries the notice's cash as posted", () => {
    const { w, c, truck, x } = posted(true);
    round(w);
    const cash = truck.moveNotice!.cashFd!;
    for (const l of [...w.loads.values()]) if (l.origin === x) w.loads.delete(l.id);
    round(w);
    const last = ofKind(w, c, "notice").at(-1)!;
    expect(last).toMatchObject({ step: "withdraw", cause: "loads", hub: x });
    expect(last.cashFd).toBe(cash);
  });

  it("repositionPays off: the limits' notice and move carry no figures", () => {
    const { w, c, truck } = posted(false);
    round(w);
    expect(truck.moveNotice).toBeDefined();
    expect(truck.moveNotice!.cashFd).toBeUndefined();
    round(w);
    round(w);
    for (const e of dispatchLogOf(w, c.id)) expect("cashFd" in e).toBe(false);
  });
});

describe("item 3: the reach's cap in miles", () => {
  it("is null in the base config and 800 in the live levers since 0.27.0", () => {
    expect(economyConfig.dispatcher.limits.reach.capMi).toBeNull();
    expect(LIVE.dispatcher.limits.reach.capMi).toBe(800);
  });

  /** A truck idle at Dallas `idleH` hours with a bid order at 150 miles. */
  const sat = (capMi: number | null, idleH = 48, orders: StandingOrder[] = [BID()], limits: Limits = {}) => {
    const w = world(cfgWith({ ...REACH(capMi), ...limits }));
    const { c, truck } = carrier(w, "Reach Freight", true, orders);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - idleH * 60;
    return { w, c, truck };
  };

  it("reachLimit: capMi null as before; below the owner's figure, the figure; between, capMi; above the multiple's, the multiple's", () => {
    const lim = (cap: number | null, h: number) => {
      const s = sat(cap, h);
      return reachLimit(s.w, s.c, s.truck)!;
    };
    expect(lim(null, 48)).toEqual({ ownerMi: 150, currentMi: 300, mult: 2, capMi: null, atCap: true });
    expect(lim(null, 36)).toMatchObject({ currentMi: 225, mult: 1.5, atCap: false });
    expect(lim(100, 0)).toMatchObject({ currentMi: 150, mult: 1, capMi: 100, atCap: true });
    expect(lim(100, 48)).toMatchObject({ currentMi: 150, mult: 2, capMi: 100, atCap: true });
    expect(lim(200, 24)).toMatchObject({ currentMi: 150, capMi: 200, atCap: false });
    expect(lim(200, 30)).toMatchObject({ currentMi: 187.5, capMi: 200, atCap: false });
    expect(lim(200, 36)).toMatchObject({ currentMi: 200, capMi: 200, atCap: true });
    expect(lim(200, 48)).toMatchObject({ currentMi: 200, capMi: 200, atCap: true });
    expect(lim(400, 36)).toMatchObject({ currentMi: 225, capMi: 400, atCap: false });
    expect(lim(400, 48)).toMatchObject({ currentMi: 300, capMi: 400, atCap: true });
    // The reach off: the owner's figure and never at the cap.
    const off = sat(200);
    off.w.cfg = cfgWith({ reach: { enabled: false, perDay: 1, capMult: 2, capMi: 200 } });
    expect(reachLimit(off.w, off.c, off.truck)).toEqual({ ownerMi: 150, currentMi: 150, mult: 1, capMi: 200, atCap: false });
  });

  /** A hub whose own place stands 190 to 290 miles from Dallas's (past the owner's 150, inside the doubled 300). */
  const far = net.hubs.map((_, j) => j).filter((j) => fromDal(j) > 190 && fromDal(j) < 290 && laneFrom(j)).sort((a, b) => fromDal(a) - fromDal(b))[0]!;
  const d = fromDal(far);

  it("the bid loop: a pickup just inside the capped reach is bid and one just outside is not", () => {
    const bids = (cap: number | null, idleH = 48) => {
      const s = sat(cap, idleH);
      const l = load(s.w, far, laneFrom(far).dest);
      return bidsFromStandingOrders(s.w, s.c, indexOpenLoads(s.w)).some((b) => b.loadId === l.id);
    };
    expect(bids(null)).toBe(true);
    expect(bids(d)).toBe(true); // just inside
    expect(bids(d - 1)).toBe(false); // just outside
    expect(bids(100)).toBe(false); // below the owner's figure: 150
    expect(bids(400)).toBe(true); // above the multiple's: 300
    expect(bids(400, 0)).toBe(false); // not sat yet: 150
  });

  it("two bid orders: each order's own limit is capped where it prices the load (priceLoad)", () => {
    // A pickup 200 to 245 miles out; orders of 150 (first) and 250 (second). Capped 10 miles short of the pickup, the first
    // widens only to the cap and passes it by, and the second, over the cap, reads the cap (part 7: dispatcherLimits.ts
    // orderEmptyMi) and passes it by too. Capped 10 miles past it, the first widens to the cap and prices it. No cap: the
    // first widens to 300 and prices it.
    const mid = net.hubs.map((_, j) => j).filter((j) => fromDal(j) > 200 && fromDal(j) < 245 && laneFrom(j)).sort((a, b) => fromDal(a) - fromDal(b))[0]!;
    const order = (cap: number | null) => {
      const s = sat(cap, 48, [BID(150, 0.3), BID(250)], LIMITS);
      const l = load(s.w, mid, laneFrom(mid).dest);
      bidsFromStandingOrders(s.w, s.c, indexOpenLoads(s.w));
      return ofKind(s.w, s.c, "bid").find((x) => x.loadId === l.id)?.order;
    };
    expect(order(null)).toBe(0);
    expect(order(fromDal(mid) - 10)).toBeUndefined();
    expect(order(fromDal(mid) + 10)).toBe(0);
  });

  it("book-now: a pickup just inside the capped reach is booked and one just outside is not", () => {
    const booked = (cap: number | null) => {
      const s = sat(cap, 48, [LOOK()]);
      const l = load(s.w, far, laneFrom(far).dest);
      autoBook(s.w);
      return l.status !== "open";
    };
    expect(booked(null)).toBe(true);
    expect(booked(d)).toBe(true);
    expect(booked(d - 1)).toBe(false);
  });
});

describe("item 4: when loading starts", () => {
  /** windows on (live), docks as given; a truck idle at Dallas and a load at Houston ready at `readyT`. */
  const setup = (docks: boolean, readyAfterMin: number | null) => {
    const w = world(cfgWith({}, { docks: { ...LIVE.docks, enabled: docks } }));
    const { truck } = carrier(w, "Dock Freight", true, []);
    w.t = 3 * DAY + 6 * 60;
    const lane = laneFrom(HOU);
    const arrive = canMake(w, truck, load(w, HOU, lane.dest)).pickupT;
    w.loads.clear();
    const l = load(w, HOU, lane.dest, {
      readyT: readyAfterMin === null ? w.t : arrive + readyAfterMin,
      latestPickupT: arrive + (readyAfterMin ?? 0) + 3 * DAY,
      latestDeliveryT: arrive + (readyAfterMin ?? 0) + 10 * DAY,
    });
    return { w, truck, l, arrive };
  };

  it("a load ready on arrival: loading starts at the arrival (docks off), or at the dock's opening (docks on)", () => {
    const off = setup(false, null);
    const r = canMake(off.w, off.truck, off.l);
    expect(r.ok).toBe(true);
    expect(r.pickupT).toBe(off.arrive);
    expect(r.loadT).toBe(r.pickupT);
    const on = setup(true, null);
    const q = canMake(on.w, on.truck, on.l);
    expect(q.pickupT).toBe(on.arrive);
    expect(q.loadT!).toBeGreaterThanOrEqual(q.pickupT);
    expect(q.loadT! - q.pickupT).toBeLessThan(3 * DAY);
  });

  it("a load ready a day after the arrival: pickupT is still the arrival, loadT the ready time", () => {
    const s = setup(false, DAY);
    const r = canMake(s.w, s.truck, s.l);
    expect(r.ok).toBe(true);
    expect(r.pickupT).toBe(s.arrive);
    expect(r.loadT).toBe(s.l.readyT);
  });

  it("absent where the check fails before the haul is planned; present when only the deadline is missed", () => {
    const s = setup(false, null);
    s.l.latestPickupT = s.w.t + 1;
    const late = canMake(s.w, s.truck, s.l);
    expect(late.why).toBe("pickup");
    expect(late.loadT).toBeUndefined();
    s.l.latestPickupT = s.arrive + DAY;
    s.l.latestDeliveryT = s.arrive + 60;
    const missed = canMake(s.w, s.truck, s.l);
    expect(missed.why).toBe("delivery");
    expect(missed.loadT).toBe(missed.pickupT);
  });
});

describe("item 5: an empty run's arrival by the driver's hours", () => {
  /** A hub whose own place is 7 to 9 road hours from Dallas's. */
  const far = net.hubs.map((_, j) => j).find((j) => {
    const h = placeHours({ net, cfg: LIVE } as unknown as World, PLACE_OF_HUB[DAL]!, PLACE_OF_HUB[j]!);
    return h > 7 && h < 9;
  })!;

  it("is canMake's arrival at the hub's place; a driver with three hours left arrives after a rest, later than one with a full day", () => {
    const w = world(cfgWith());
    const { truck } = carrier(w, "Rest Freight", true, []);
    w.t = 3 * DAY + 6 * 60;
    const lane = laneFrom(far);
    const at = (): number => {
      const l = load(w, far, lane.dest);
      const r = canMake(w, truck, l);
      w.loads.delete(l.id);
      const t = emptyRunArrival(w, truck, far)!;
      expect(t).toBe(r.pickupT);
      return t;
    };
    const fresh = at();
    expect(fresh).toBeGreaterThan(w.t);
    // The day's hours nearly spent: three left, the duty day not yet reset.
    expect(freeOf(w, truck).run.t).toBe(w.t); // an idle truck is free now
    truck.shiftStartT = w.t - 9 * 60;
    truck.offDutySinceT = w.t;
    truck.shiftDrivenMin = LIVE.hos.drivingHoursPerDay * 60 - 180;
    const tired = at();
    expect(tired - fresh).toBeGreaterThan(0.5 * LIVE.hos.restHours * 60);
    // Driving hours alone (emptyRunCost) say nothing of the rest.
    expect(w.t + emptyRunCost(w, truck, truck.hub, far).hours * 60).toBeLessThan(tired);
  });

  it("is null for a truck that cannot take loads", () => {
    const w = world(cfgWith());
    const { truck } = carrier(w, "Parked Freight", true, []);
    truck.status = "parked";
    expect(emptyRunArrival(w, truck, HOU)).toBeNull();
  });
});

describe("item 6 (patch 2): a human company's empty miles to a pickup are the road's", () => {
  /**
   * From the network: the pair of hub places, 100 to 260 estimated miles apart, whose road runs farthest over the
   * estimate (and at least a quarter over it), with lanes out of the pickup's hub.
   */
  const w0 = createWorld({ cfg: LIVE, net, feeds: neutralFeeds, seed: 7 });
  let pair: { from: number; to: number; est: number; road: number } | null = null;
  for (let a = 0; a < net.hubs.length; a++) {
    for (let b = 0; b < net.hubs.length; b++) {
      if (a === b || !laneFrom(b)) continue;
      const est = placeMiles(w0, PLACE_OF_HUB[a]!, PLACE_OF_HUB[b]!);
      if (est < 100 || est > 260) continue;
      const road = placeLegMiles(w0, PLACE_OF_HUB[a]!, PLACE_OF_HUB[b]!);
      if (road > 1.25 * est && (!pair || road / est > pair.road / pair.est)) pair = { from: a, to: b, est, road };
    }
  }
  const P = pair!;
  /** The midpoint of the two measures: inside the reach by the estimate, outside by the road. */
  const between = Math.round((P.est + P.road) / 2);

  /** A truck idle at the pair's first hub (its home), the switch on or off, a load at the second hub's place. */
  const setup = (on: boolean, orders: StandingOrder[], human = true, limits: Limits = LIMITS) => {
    const w = world(cfgWith(limits, { board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: on } }));
    const c = formCompany(w, { name: human ? "Road Freight" : "Bot Freight", role: "carrier", homeHubId: net.hubs[P.from]!.id, strategy: "test", orders: [], freePath: false, human });
    c.orders = orders;
    c.firstHandBidDay = 0;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
    c.authority.since -= 400;
    const truck = addTruck(w, c, "npc", "workhorse", "van");
    seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
    w.t = 2 * DAY;
    truck.idleSinceT = w.t;
    const l = load(w, P.to, laneFrom(P.to).dest);
    return { w, c, truck, l };
  };
  const CEIL = (mi: number): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "ceilingPct", pct: 0.9 } });

  it("the pair's road runs over a quarter past its estimate; the switch is off in the base and on in the live levers since 0.27.0", () => {
    expect(P.road).toBeGreaterThan(1.25 * P.est);
    expect(economyConfig.board.roadMilesHuman).toBe(false);
    expect(LIVE.board.roadMilesHuman).toBe(true);
  });

  it("on: the bid is priced, logged and held to the reach on the road's miles, and scores as it does off", () => {
    const on = setup(true, [CEIL(P.road + 10)]);
    const off = setup(false, [CEIL(P.road + 10)]);
    const [a] = bidsFromStandingOrders(on.w, on.c, indexOpenLoads(on.w));
    const [b] = bidsFromStandingOrders(off.w, off.c, indexOpenLoads(off.w));
    expect(a!.loadId).toBe(on.l.id);
    // The clearing's measure: the estimate for both, and the same score.
    expect(a!.deadheadMi).toBe(P.est);
    expect(b!.deadheadMi).toBe(P.est);
    expect(a!.rate).toBe(b!.rate);
    expect(a!.score).toBe(b!.score);
    // The log and the break-even: the road's.
    const [e] = ofKind(on.w, on.c, "bid");
    const [f] = ofKind(off.w, off.c, "bid");
    expect(e!.dhMi).toBe(P.road);
    expect(f!.dhMi).toBe(P.est);
    const team = teamOf(on.w, on.c);
    const toll = placeToll(on.w, on.truck.place, on.l.originPlace);
    expect(e!.breakEven).toBeCloseTo(trueBreakEven(on.w, on.truck, on.l, P.road, toll, team.foresightDays, team.reloadWeight), 9);
    expect(e!.breakEven).toBeCloseTo(cardBreakEvenAt(on.w, on.truck, on.l, team), 9);
    expect(f!.breakEven).toBeCloseTo(trueBreakEven(off.w, off.truck, off.l, P.est, toll, team.foresightDays, team.reloadWeight), 9);
    expect(e!.breakEven).toBeGreaterThan(f!.breakEven);
  });

  it("on: a load inside the reach by the estimate and outside by the road gets no bid, and no booking; off, it does", () => {
    for (const on of [true, false]) {
      const s = setup(on, [CEIL(between)]);
      expect(bidsFromStandingOrders(s.w, s.c, indexOpenLoads(s.w)).some((b) => b.loadId === s.l.id)).toBe(!on);
      const k = setup(on, [LOOK(between)]);
      autoBook(k.w);
      expect(k.l.status === "open").toBe(on);
    }
  });

  it("on: the sitting truck's reach test reads the road's miles (payingMoves.here, whySits)", () => {
    for (const on of [true, false]) {
      const s = setup(on, [LOOK(between)]);
      expect(payingMoves(s.w, s.c, s.truck).here()).toBe(!on);
      const why = whySits(s.w, s.truck);
      expect(why.load?.id ?? null).toBe(on ? null : s.l.id);
      if (!on) expect(why.breakEven).toBeCloseTo(cardBreakEvenAt(s.w, s.truck, s.l, teamOf(s.w, s.c)), 9);
    }
  });

  it("on: a hand booking's figures read the road's miles", () => {
    for (const on of [true, false]) {
      const s = setup(on, []);
      expect(applyAction(s.w, s.c.id, { type: "book_load", truckId: s.truck.id, loadId: s.l.id })).toEqual({ ok: true });
      const [hand] = ofKind(s.w, s.c, "hand");
      const team = teamOf(s.w, s.c);
      const be = trueBreakEven(s.w, s.truck, s.l, on ? P.road : P.est, placeToll(s.w, PLACE_OF_HUB[P.from]!, s.l.originPlace), team.foresightDays, team.reloadWeight);
      expect(hand!.breakEven).toBeCloseTo(be, 9);
    }
  });

  it("a bot company in the same world prices exactly as with the switch off", () => {
    const on = setup(true, [BID(P.road + 10)], false);
    const off = setup(false, [BID(P.road + 10)], false);
    // The same world otherwise: the dispatcher's noise draws in the same order.
    const a = bidsFromStandingOrders(on.w, on.c, indexOpenLoads(on.w));
    const b = bidsFromStandingOrders(off.w, off.c, indexOpenLoads(off.w));
    expect(a.length).toBeGreaterThan(0);
    expect(a).toEqual(b);
    expect(cardBreakEvenAt(on.w, on.truck, on.l, teamOf(on.w, on.c))).toBe(cardBreakEvenAt(off.w, off.truck, off.l, teamOf(off.w, off.c)));
  });
});

describe("part 3", () => {
  /** A hub whose own place stands 320 to 450 estimated miles from Dallas's, with lanes out of it. */
  const far = net.hubs.map((_, j) => j).filter((j) => fromDal(j) > 320 && fromDal(j) < 450 && laneFrom(j)).sort((a, b) => fromDal(a) - fromDal(b))[0]!;
  const d = fromDal(far);
  /** A company's truck idle at Dallas `idleH` hours; the limits on or off; the reach on, capped at `capMi`. */
  const hand = (limits: boolean, orders: StandingOrder[], idleH = 0, capMi: number | null = null, human = true) => {
    const w = world(cfgWith({ enabled: limits, ...REACH(capMi) }));
    const { c, truck } = carrier(w, human ? "Hand Freight" : "Bot Freight", human, orders);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - idleH * 60;
    return { w, c, truck };
  };

  describe("item 7: by hand as far as the dispatcher may", () => {
    it("the hand reach: 300 with the limits off; the larger of 300 and the owner's figure on; the widened figure, capped, once the truck has sat; never past the cap", () => {
      const off = hand(false, [BID(500)]);
      expect(handReachMi(off.w, off.c, off.truck)).toBe(MANUAL_BID_MAX_DEADHEAD_MI);
      const at = (limits: boolean, orders: StandingOrder[], idleH = 0, capMi: number | null = null, human = true) => {
        const s = hand(limits, orders, idleH, capMi, human);
        return handReachMi(s.w, s.c, s.truck);
      };
      expect(at(false, [BID(500)], 48)).toBe(300);
      expect(at(true, [BID(150)])).toBe(300);
      expect(at(true, [BID(400)])).toBe(400);
      expect(at(true, [])).toBe(300);
      expect(at(true, [BID(200)], 48)).toBe(400);
      expect(at(true, [BID(200)], 48, 350)).toBe(350);
      expect(at(true, [BID(500)], 48, 350)).toBe(350); // part 7: an owner's figure over the cap reads the cap (orderEmptyMi)
      // A bot company: the hand reach as before.
      expect(at(true, [BID(500)], 48, null, false)).toBe(300);
      // A truck on a job reads the owner's figure: the reach widens only an idle truck's limit.
      const busy = hand(true, [BID(200)], 48);
      busy.truck.status = "toPickup";
      expect(handReachMi(busy.w, busy.c, busy.truck)).toBe(300);
      busy.truck.status = "idle";
      expect(handReachMi(busy.w, busy.c, busy.truck)).toBe(400);
    });

    it("a hand booking and a hand bid just inside the hand reach are taken, and just outside refused at the figure", () => {
      for (const kind of ["book_load", "place_bid"] as const) {
        const inside = hand(true, [BID(d)]);
        const a = load(inside.w, far, laneFrom(far).dest);
        const act = (s: ReturnType<typeof hand>, l: Load) =>
          applyAction(s.w, s.c.id, kind === "book_load" ? { type: "book_load", truckId: s.truck.id, loadId: l.id } : { type: "place_bid", truckId: s.truck.id, loadId: l.id, rate: 20 });
        expect(act(inside, a)).toEqual({ ok: true });
        const outside = hand(true, [BID(d - 1)]);
        const b = load(outside.w, far, laneFrom(far).dest);
        const why = kind === "book_load" ? `the pickup is more than ${d - 1} miles away` : `more than ${d - 1} miles empty to the pickup`;
        expect(act(outside, b)).toEqual({ ok: false, reason: why });
        // The limits off: refused at 300, as before.
        const off = hand(false, [BID(d)]);
        const e = load(off.w, far, laneFrom(far).dest);
        expect(act(off, e)).toEqual({ ok: false, reason: kind === "book_load" ? "the pickup is more than 300 miles away" : "more than 300 miles empty to the pickup" });
      }
    });

    it("a bot company is refused past 300 whatever its orders say", () => {
      const s = hand(true, [BID(d + 50)], 0, null, false);
      const l = load(s.w, far, laneFrom(far).dest);
      expect(applyAction(s.w, s.c.id, { type: "book_load", truckId: s.truck.id, loadId: l.id })).toEqual({ ok: false, reason: "the pickup is more than 300 miles away" });
    });
  });

  describe("item 8: what a region pass was measured on", () => {
    it("a bid-loop pass for the region keeps the radius and the delivery town's miles from the home town", () => {
      const w = world(cfgWith({ enabled: true, defaultRegionMi: 50 }));
      const { c } = carrier(w, "Region Freight", true, [BID()]);
      const lane = net.lanes.filter((l) => l.origin === DAL && hubMiles(w, l.dest, DAL) > 300).sort((x, y) => x.miles - y.miles)[0]!;
      const l = load(w, DAL, lane.dest);
      bidsFromStandingOrders(w, c, indexOpenLoads(w));
      const [p] = ofKind(w, c, "passed");
      expect(p).toMatchObject({ limit: "region", loadId: l.id, region: { radiusMi: 50, destMi: homeMiles(w, c, l.destPlace) } });
    });

    it("a tender's pass for the region keeps them too; a floor pass has none", () => {
      const tender = (orders: StandingOrder[], rate: number, far: boolean) => {
        const w = world(cfgWith({ enabled: true }));
        const { c } = carrier(w, "Tender Freight", true, [{ kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 300 }, ...orders]);
        const lane = far ? net.lanes.find((l) => l.origin === DAL && hubMiles(w, l.dest, DAL) > 900)! : laneFrom(DAL);
        w.contracts.push({ id: w.nextContractId++, carrierId: c.id, origin: DAL, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: rate, loadsPerWeek: 2, startDay: 0, endDay: 90, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
        load(w, DAL, lane.dest, { contractId: w.contracts.at(-1)!.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60 });
        autoBook(w);
        return { p: ofKind(w, c, "passed")[0]!, dest: lane.dest, w, c };
      };
      const r = tender([{ kind: "region", radiusMi: 400 }], 6, true);
      expect(r.p).toMatchObject({ via: "tender", limit: "region", region: { radiusMi: 400, destMi: homeMiles(r.w, r.c, PLACE_OF_HUB[r.dest]!) } });
      const f = tender([{ kind: "floor", breakEvenPlusPct: 5 }], 0.5, false);
      expect(f.p).toMatchObject({ via: "tender", limit: "floor" });
      expect(f.p.region).toBeUndefined();
    });
  });

  describe("item 9: which week's lease minimum a load counts toward", () => {
    it("a load due this week counts toward this week; one due next week toward next week", () => {
      const w = world(cfgWith());
      w.t = 1 * DAY;
      const now = load(w, DAL, laneFrom(DAL).dest, { latestDeliveryT: 3 * DAY, dueT: 3 * DAY });
      const later = load(w, DAL, laneFrom(DAL).dest, { latestDeliveryT: 9 * DAY, dueT: 9 * DAY });
      expect(rentDueWeek(w, now)).toEqual({ week: 0, next: false });
      expect(rentDueWeek(w, later)).toEqual({ week: 1, next: true });
      // A load past due counts toward this week at the earliest.
      w.t = 10 * DAY;
      expect(rentDueWeek(w, now)).toEqual({ week: 1, next: false });
    });
  });

  describe("item 10: the refusal for a pickup reached inside the margin", () => {
    it("arriving before the close with under the margin to spare says so; arriving after the close says that", () => {
      const w = world(cfgWith());
      const { truck } = carrier(w, "Margin Freight", true, []);
      w.t = 3 * DAY + 6 * 60;
      const lane = laneFrom(HOU);
      const arrive = canMake(w, truck, load(w, HOU, lane.dest)).pickupT;
      const margin = LIVE.windows.planMarginMinutes;
      expect(margin).toBeGreaterThan(30);
      const at = (close: number) => {
        const l = load(w, HOU, lane.dest, { readyT: w.t, latestPickupT: close, latestDeliveryT: close + 10 * DAY });
        const r = canMake(w, truck, l);
        expect(r.why).toBe("pickup");
        return reachRefusal(w, l, r);
      };
      const inside = at(arrive + 30);
      expect(inside).toMatch(new RegExp(`reaches .+ \\w{3} \\d\\d:\\d\\d, with under ${margin} minutes to spare before the pickup closes \\w{3} \\d\\d:\\d\\d$`));
      expect(inside).not.toMatch(/after the pickup closes/);
      expect(at(arrive - 30)).toMatch(/reaches .+ \w{3} \d\d:\d\d, after the pickup closes \w{3} \d\d:\d\d$/);
    });
  });
});

describe("part 4", () => {
  describe("item 11: the lease-minimum credit a logged profit was counted with", () => {
    /** A truck idle at Dallas with a load there; `lease` its lease, the rent credit on or off. */
    const setup = (lease: "npc" | "owned", credit: boolean, orders: StandingOrder[] = [BID()], limits: Limits = {}) => {
      const w = world(cfgWith({ ...LIMITS, ...RENT(credit), ...limits }));
      const { c, truck } = carrier(w, "Credit Freight", true, orders, lease);
      w.t = 2 * DAY;
      truck.idleSinceT = w.t;
      const l = load(w, DAL, laneFrom(DAL).dest);
      return { w, c, truck, l };
    };
    /** The entry's creditFd is the credit as it stood before the entry was written, and its profitFd the profit over it. */
    const counted = (s: ReturnType<typeof setup>, e: { rate: number; breakEven: number; profitFd?: number; creditFd?: number | null } | undefined, credit: number | null, l: Load = s.l) => {
      expect(e).toBeDefined();
      expect(e!.creditFd).toBe(credit);
      expect(e!.profitFd).toBe(profitOverCredit(s.w.cfg, s.truck, e!.rate, e!.breakEven, l.miles, credit));
    };

    it("a leased truck with the credit on: each priced entry keeps rentCreditFd at writing, and its profit is counted over it", () => {
      // A sealed bid.
      const b = setup("npc", true);
      const bc = rentCreditFd(b.w, b.truck, b.l);
      expect(bc!).toBeGreaterThan(0);
      bidsFromStandingOrders(b.w, b.c, indexOpenLoads(b.w));
      counted(b, ofKind(b.w, b.c, "bid")[0], bc);
      // A book-now booking: the credit before the booking, not after it.
      const k = setup("npc", true, [LOOK()]);
      const kc = rentCreditFd(k.w, k.truck, k.l);
      autoBook(k.w);
      counted(k, ofKind(k.w, k.c, "book")[0], kc);
      // A hand booking.
      const h = setup("npc", true, []);
      const hc = rentCreditFd(h.w, h.truck, h.l);
      expect(applyAction(h.w, h.c.id, { type: "book_load", truckId: h.truck.id, loadId: h.l.id })).toEqual({ ok: true });
      counted(h, ofKind(h.w, h.c, "hand")[0], hc);
      // A pass for the region.
      const p = setup("npc", true, [BID()], { defaultRegionMi: 50 });
      const lane = net.lanes.filter((x) => x.origin === DAL && hubMiles(p.w, x.dest, DAL) > 300).sort((x, y) => x.miles - y.miles)[0]!;
      p.w.loads.clear();
      const fl = load(p.w, DAL, lane.dest);
      const pc = rentCreditFd(p.w, p.truck, fl);
      expect(pc!).toBeGreaterThan(0);
      bidsFromStandingOrders(p.w, p.c, indexOpenLoads(p.w));
      counted(p, ofKind(p.w, p.c, "passed")[0], pc, fl);
    });

    it("the credit off, and an owned truck with it on: creditFd is null and the profit is profitAt's", () => {
      for (const [lease, credit] of [["npc", false], ["owned", true]] as const) {
        const s = setup(lease, credit);
        expect(rentCreditFd(s.w, s.truck, s.l)).toBeNull();
        bidsFromStandingOrders(s.w, s.c, indexOpenLoads(s.w));
        const [e] = ofKind(s.w, s.c, "bid");
        counted(s, e, null);
        expect(e!.profitFd).toBe(profitAt(s.w, s.truck, e!.rate, e!.breakEven, s.l.miles, s.l));
      }
    });
  });

  describe("item 12: the first rules' empty miles", () => {
    it("is 150 in the base config and 180 in the live levers since 0.27.0; a config written before it reads as no figure", () => {
      expect(economyConfig.dispatcher.limits.defaultEmptyMi).toBe(150);
      expect(LIVE.dispatcher.limits.defaultEmptyMi).toBe(180);
      const { defaultEmptyMi: _, ...older } = economyConfig.dispatcher.limits;
      const cfg: EconomyConfig = { ...economyConfig, dispatcher: { ...economyConfig.dispatcher, limits: older } };
      expect(cfg.dispatcher.limits.defaultEmptyMi ?? 150).toBe(150);
    });
  });
});

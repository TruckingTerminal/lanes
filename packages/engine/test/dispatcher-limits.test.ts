import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  afterBreakdown,
  applyAction,
  autoBook,
  bidsFromStandingOrders,
  companyAccount,
  createWorld,
  decodeWorld,
  dispatchLogOf,
  dispatchPlan,
  dispatchProfile,
  encodeWorld,
  formCompany,
  fuelPrice,
  indexOpenLoads,
  invalidOrders,
  logDispatch,
  operatingTrucks,
  placeMiles,
  placeToll,
  planIndex,
  repositionNotice,
  runBoardRound,
  stepHour,
  trueBreakEven,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * The dispatcher's limits (dispatcher.limits.enabled, the dispatcher's ruleset, the director's Q1): with the switch on, a
 * human company's standing orders price on the card's break-even, go under it only by the cheap way out, keep to the home
 * region, leave a truck with a hand bid alone, post a notice before a reposition and keep a log; the owner's own bookings
 * and bids are never limited, and the AI companies are untouched. Off, everything goes as before.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's switches start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on since 0.27.0, which would run each rule's tests under all the others. The live set itself is
// held in live-levers.test.ts.
const cfgWith = (on: boolean, limits: Limits = {}, more: (c: EconomyConfig) => EconomyConfig = (c) => c): EconomyConfig =>
  more({
    ...LIVE,
    breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
    unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
    board: { ...LIVE.board, scanFromTruck: economyConfig.board.scanFromTruck, roadMilesHuman: economyConfig.board.roadMilesHuman },
    dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, ...limits, enabled: on } },
  });

const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0.1 } };

function carrier(w: World, name: string, human: boolean, orders: StandingOrder[], home = "DAL"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders; // set directly: the validation is tested on its own
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

function world(cfg: EconomyConfig, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  return w;
}

/** Puts an idle truck at a hub's own place, idle since `idleHours` ago. */
function standAt(w: World, t: Truck, hub: number, idleHours = 0): void {
  t.hub = t.targetHub = hub;
  t.place = t.targetPlace = PLACE_OF_HUB[hub]!;
  t.idleSinceT = w.t - idleHours * 60;
}

function load(w: World, origin: number, dest: number, over: Partial<Load> = {}): Load {
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 8, bookNow: 7,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** The card's break-even for this truck on this load, as the page reads it (apps/web breakeven.ts). */
function cardBe(w: World, c: Company, t: Truck, l: Load): number {
  const prof = dispatchProfile(w, c, operatingTrucks(w, c.id));
  return trueBreakEven(w, t, l, placeMiles(w, t.place, l.originPlace), placeToll(w, t.place, l.originPlace), prof.foresightDays, prof.reloadWeight);
}

const bids = (w: World, c: Company, hand?: Set<number>) => bidsFromStandingOrders(w, c, indexOpenLoads(w), hand);

/** A lane out of an origin away from Dallas, its destination's market better than the origin's (bookNow.desperation.betterBy). */
function awayLane(w: World): { o: number; d: number } {
  const lane = net.lanes.find((l) => hubMiles(w, l.origin, DAL) > 400 && l.miles > 200 && l.miles < 500)!;
  w.reloadIndex[lane.origin * 3] = 1;
  w.reloadIndex[lane.dest * 3] = 2;
  return { o: lane.origin, d: lane.dest };
}

describe("the dispatcher's limits: the switch and the orders (dispatcher.limits.enabled)", () => {
  it("is off in the base config and on in the live levers since 0.27.0", () => {
    expect(economyConfig.dispatcher.limits.enabled).toBe(false);
    expect(LIVE.dispatcher.limits.enabled).toBe(true);
    expect(economyConfig.dispatcher.limits).toMatchObject({ enabled: false, cheapOutShare: 0.12, defaultRegionMi: 600, repositionNoticeRounds: 1, logDays: 14, logCap: 600 });
    expect(economyConfig.windows.planAheadHoursHuman).toBe(12);
  });

  it("off: a region order is refused as unknown, and a floor's extra field is ignored, as before", () => {
    const cfg = cfgWith(false);
    expect(invalidOrders(cfg, [{ kind: "region", radiusMi: 300 }])).toBe("unknown standing order");
    expect(invalidOrders(cfg, [{ kind: "floor", breakEvenPlusPct: 0.1, cheapOut: "yes" } as unknown as StandingOrder])).toBeNull();
  });

  it("on: a region order and the floor's flag are checked like the others", () => {
    const cfg = cfgWith(true);
    expect(invalidOrders(cfg, [{ kind: "region", radiusMi: 300 }])).toBeNull();
    expect(invalidOrders(cfg, [{ kind: "region", radiusMi: null }])).toBeNull();
    expect(invalidOrders(cfg, [{ kind: "region", radiusMi: -1 }])).toBe("bad region");
    expect(invalidOrders(cfg, [{ kind: "region", radiusMi: Infinity }])).toBe("bad region");
    expect(invalidOrders(cfg, [{ kind: "region", radiusMi: "far" } as unknown as StandingOrder])).toBe("bad region");
    expect(invalidOrders(cfg, [{ kind: "floor", breakEvenPlusPct: 0.1, cheapOut: true }])).toBeNull();
    expect(invalidOrders(cfg, [{ kind: "floor", breakEvenPlusPct: 0.1, cheapOut: "yes" } as unknown as StandingOrder])).toBe("bad floor");
  });
});

describe("rule 1: the floor is the card's break-even", () => {
  it("on: a human company's bid is priced on the card's break-even, no noise; its logged break-even is the card's", () => {
    const w = world(cfgWith(true, { defaultRegionMi: null }));
    const { c, truck } = carrier(w, "Card Freight", true, [BID, { kind: "floor", breakEvenPlusPct: 0.05 }]);
    const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
    const l = load(w, DAL, lane.dest);
    const be = cardBe(w, c, truck, l);
    const out = bids(w, c);
    expect(out).toHaveLength(1);
    expect(out[0]!.rate).toBeCloseTo(be * 1.1, 9);
    const e = dispatchLogOf(w, c.id).find((x) => x.kind === "bid")!;
    expect(e.kind === "bid" && e.breakEven).toBe(be);
    expect(e.kind === "bid" && e.netFd).toBeCloseTo((be * 1.1 - be) * l.miles, 6);
  });

  it("off: the same company's bid is priced on the dispatcher's noisy read, and nothing is logged", () => {
    const w = world(cfgWith(false));
    const { c, truck } = carrier(w, "Card Freight", true, [BID, { kind: "floor", breakEvenPlusPct: 0.05 }]);
    const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
    const l = load(w, DAL, lane.dest);
    const out = bids(w, c);
    expect(out).toHaveLength(1);
    expect(Math.abs(out[0]!.rate - cardBe(w, c, truck, l) * 1.1)).toBeGreaterThan(1e-6);
    expect(dispatchLogOf(w, c.id)).toEqual([]);
  });

  it("on: a human company never books at book-now under the card's break-even plus the floor's margin; at it, it books", () => {
    const w = world(cfgWith(true, { defaultRegionMi: null }));
    const { c, truck } = carrier(w, "Book Freight", true, [{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 300 }, { kind: "floor", breakEvenPlusPct: 0.05 }]);
    const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
    const l = load(w, DAL, lane.dest);
    const be = cardBe(w, c, truck, l);
    l.bookNow = be * 1.05 * 0.999;
    autoBook(w);
    expect(l.status).toBe("open");
    l.bookNow = be * 1.05 * 1.001;
    autoBook(w);
    expect(l.carrierId).toBe(c.id);
    const e = dispatchLogOf(w, c.id).at(-1)!;
    expect(e.kind === "book" && e.via).toBe("bookNow");
    expect(e.kind === "book" && e.breakEven).toBe(be);
  });

  it("on: an AI company's dispatcher is untouched: the same noisy read as with the switch off", () => {
    const run = (on: boolean) => {
      const w = world(cfgWith(on));
      const { c } = carrier(w, "Bot Freight", false, [BID, { kind: "floor", breakEvenPlusPct: 0.05 }]);
      const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
      load(w, DAL, lane.dest);
      return { out: bids(w, c), log: dispatchLogOf(w, c.id) };
    };
    const off = run(false);
    const on = run(true);
    expect(on.out).toEqual(off.out);
    expect(on.log).toEqual([]);
  });
});

describe("rule 2: the cheap way out", () => {
  const desperateBid = (on: boolean, floor: StandingOrder, limits: Limits = {}) => {
    const w = world(cfgWith(on, { defaultRegionMi: null, ...limits }));
    const { c, truck } = carrier(w, "Cheap Freight", true, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0 } }, floor]);
    const { o, d } = awayLane(w);
    standAt(w, truck, o, 48); // idle two days, away from home: desperate
    const l = load(w, o, d);
    return { out: bids(w, c), be: cardBe(w, c, truck, l), w, c };
  };

  it("on, no flag: a desperate truck bound for a better market still bids at the card's break-even, never under it", () => {
    const { out, be } = desperateBid(true, { kind: "floor", breakEvenPlusPct: 0 });
    expect(out).toHaveLength(1);
    expect(out[0]!.rate).toBeCloseTo(be, 9);
  });

  it("on, cheapOut: the same truck goes under break-even, by at most cheapOutShare", () => {
    const { out, be } = desperateBid(true, { kind: "floor", breakEvenPlusPct: 0, cheapOut: true });
    expect(out[0]!.rate).toBeLessThan(be);
    expect(out[0]!.rate).toBeGreaterThanOrEqual(be * (1 - 0.12) - 1e-9);
    expect(out[0]!.rate).toBeCloseTo(be * (1 - 0.06), 9); // the ask halfway down to the floor at full desperation
    const k = desperateBid(true, { kind: "floor", breakEvenPlusPct: 0, cheapOut: true }, { cheapOutShare: 0.05 });
    expect(k.out[0]!.rate).toBeCloseTo(k.be * (1 - 0.025), 9);
  });

  it("off: the flag reads nothing; the old relaxation (bookNow.desperation.belowBreakEven) on the noisy read", () => {
    const a = desperateBid(false, { kind: "floor", breakEvenPlusPct: 0 });
    const b = desperateBid(false, { kind: "floor", breakEvenPlusPct: 0, cheapOut: true });
    expect(b.out).toEqual(a.out);
    expect(a.out).toHaveLength(1);
  });

  it("on: a load the old relaxation would have bid under break-even is logged as passed over for the floor", () => {
    const { w, c } = desperateBid(true, { kind: "floor", breakEvenPlusPct: 0 });
    // Make the ceiling the only room: under break-even, over the old floor.
    const l = [...w.loads.values()][0]!;
    w.loads.clear();
    const be = cardBe(w, c, w.trucksByCompany.get(c.id)![0]!, l);
    l.ceiling = be * 0.95;
    w.loads.set(l.id, l);
    const out = bids(w, c);
    expect(out).toEqual([]);
    const passed = dispatchLogOf(w, c.id).filter((e) => e.kind === "passed");
    expect(passed.at(-1)).toMatchObject({ kind: "passed", loadId: l.id, limit: "floor" });
    // It keeps the rate the dispatcher would have bid (under break-even, at the ceiling at most), the floor it fell under,
    // and the load's lane.
    const e = passed.at(-1)!;
    expect(e.kind === "passed" && e.floorRate).toBeCloseTo(be, 9);
    expect(e.rate).toBeLessThan(be);
    expect(e.rate).toBeLessThanOrEqual(l.ceiling + 1e-9);
    expect(e).toMatchObject({ fromPlace: l.originPlace, toPlace: l.destPlace });
  });
});

describe("rule 3: the home region", () => {
  const near = () => net.lanes.find((l) => l.origin === DAL && hubMiles({ net } as World, l.dest, DAL) < 300 && l.miles > 100)!;
  const far = () => net.lanes.find((l) => l.origin === DAL && hubMiles({ net } as World, l.dest, DAL) > 900)!;

  it("on: from home, only a load that ends inside the radius is bid; the other is logged as passed over for the region", () => {
    const w = world(cfgWith(true));
    const { c } = carrier(w, "Region Freight", true, [BID, { kind: "region", radiusMi: 400 }]);
    const a = load(w, DAL, near().dest);
    const b = load(w, DAL, far().dest);
    const out = bids(w, c);
    expect(out.map((x) => x.loadId)).toEqual([a.id]);
    expect(dispatchLogOf(w, c.id).find((e) => e.kind === "passed")).toMatchObject({ loadId: b.id, limit: "region" });
  });

  it("on: with no region order the default radius holds; null is anywhere", () => {
    const w = world(cfgWith(true, { defaultRegionMi: 600 }));
    const { c } = carrier(w, "Region Freight", true, [BID]);
    const a = load(w, DAL, near().dest);
    load(w, DAL, far().dest);
    expect(bids(w, c).map((x) => x.loadId)).toEqual([a.id]);
    const w2 = world(cfgWith(true, { defaultRegionMi: null }));
    const two = carrier(w2, "Region Freight", true, [BID]);
    load(w2, DAL, near().dest);
    load(w2, DAL, far().dest);
    expect(bids(w2, two.c)).toHaveLength(2);
  });

  it("on: far from home, a load outside the region that ends nearer home is taken", () => {
    const w = world(cfgWith(true));
    const { c, truck } = carrier(w, "Region Freight", true, [BID, { kind: "region", radiusMi: 200 }]);
    const lane = net.lanes.find((l) => hubMiles(w, l.origin, DAL) > 900 && hubMiles(w, l.dest, DAL) > 200 && hubMiles(w, l.dest, DAL) < hubMiles(w, l.origin, DAL) - 200 && l.miles < 600)!;
    standAt(w, truck, lane.origin);
    const l = load(w, lane.origin, lane.dest);
    expect(bids(w, c).map((x) => x.loadId)).toEqual([l.id]);
  });

  it("off: the region reads nothing: both loads are bid", () => {
    const w = world(cfgWith(false));
    const { c } = carrier(w, "Region Freight", true, [BID]);
    load(w, DAL, near().dest);
    load(w, DAL, far().dest);
    expect(bids(w, c)).toHaveLength(2);
  });

  it("on: a contract tender that ends outside the region is not taken; inside, it is, and logged", () => {
    const run = (dest: number) => {
      const w = world(cfgWith(true));
      const { c, truck } = carrier(w, "Tender Freight", true, [{ kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 300 }, { kind: "region", radiusMi: 400 }]);
      const lane = net.lanes.find((l) => l.origin === DAL && l.dest === dest)!;
      w.contracts.push({ id: w.nextContractId++, carrierId: c.id, origin: DAL, dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[dest]!, ratePerMile: 6, loadsPerWeek: 2, startDay: 0, endDay: 90, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
      const l = load(w, DAL, dest, { contractId: w.contracts.at(-1)!.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60 });
      autoBook(w);
      return { l, c, truck, w };
    };
    const out = run(far().dest);
    expect(out.l.status).toBe("open");
    const inside = run(near().dest);
    expect(inside.l.carrierId).toBe(inside.c.id);
    expect(dispatchLogOf(inside.w, inside.c.id).at(-1)).toMatchObject({ kind: "book", via: "tender", loadId: inside.l.id, rate: 6 });
  });
});

describe("rule 4: owner first", () => {
  it("on: a truck with a hand bid in this round gets no standing-order bid; off, the board filters it later as before", () => {
    const w = world(cfgWith(true, { defaultRegionMi: null }));
    const { c, truck } = carrier(w, "Hand Freight", true, [BID]);
    const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
    load(w, DAL, lane.dest);
    expect(bids(w, c, new Set([truck.id]))).toEqual([]);
    expect(bids(w, c, new Set())).toHaveLength(1);
    const w2 = world(cfgWith(false));
    const two = carrier(w2, "Hand Freight", true, [BID]);
    load(w2, DAL, lane.dest);
    expect(bids(w2, two.c, new Set([two.truck.id]))).toHaveLength(1);
  });

  it("on: a human company's truck in the shop is planned only once free within planAheadHoursHuman; the AI's within planAheadHours", () => {
    const more = (c: EconomyConfig): EconomyConfig => ({ ...c, windows: { ...c.windows, planAheadHours: 48, planAheadHoursHuman: 12 } });
    const shop = (on: boolean, human: boolean) => {
      const w = world(cfgWith(on, {}, more));
      const { truck } = carrier(w, "Plan Freight", human, [BID]);
      truck.status = "repair";
      truck.repairUntilT = w.t + 20 * 60;
      return dispatchPlan(w, truck);
    };
    expect(shop(true, true)).toBeNull();
    expect(shop(true, false)).not.toBeNull();
    expect(shop(false, true)).not.toBeNull();
  });
});

describe("rule 5: a notice before a reposition", () => {
  const REPO = (to: number): StandingOrder => ({ kind: "reposition", afterIdleRounds: 1, to: { hubId: net.hubs[to]!.id } });
  const target = hubIdx("HOU");
  const setup = (on: boolean) => {
    const w = world(cfgWith(on, { defaultRegionMi: null }));
    const { c, truck } = carrier(w, "Move Freight", true, [REPO(target)]);
    return { w, c, truck };
  };

  it("off: the reposition order moves the idle truck at once", () => {
    const { w, truck } = setup(false);
    runBoardRound(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(target);
    expect(truck.moveNotice).toBeUndefined();
  });

  it("on: the move is posted on the truck first and comes a round later; the log has both", () => {
    const { w, c, truck } = setup(true);
    runBoardRound(w);
    expect(truck.status).toBe("idle");
    expect(repositionNotice(w, truck)).toEqual({ round: w.round + 1, hub: target, postedRound: w.round });
    runBoardRound(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(target);
    expect(repositionNotice(w, truck)).toBeNull();
    expect(dispatchLogOf(w, c.id).map((e) => e.kind)).toEqual(["notice", "reposition"]);
  });

  it("on: an act of the owner on the orders meanwhile clears the notice and the move; the next round posts it afresh", () => {
    const { w, c, truck } = setup(true);
    runBoardRound(w);
    expect(truck.moveNotice).toBeDefined();
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: [REPO(target)] })).toEqual({ ok: true });
    expect(truck.moveNotice).toBeUndefined();
    runBoardRound(w);
    expect(truck.status).toBe("idle");
    expect(repositionNotice(w, truck)?.round).toBe(w.round + 1);
  });

  it("on: an act of the owner on the truck clears it too; a refused act does not", () => {
    const { w, c, truck } = setup(true);
    runBoardRound(w);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: 999_999 }).ok).toBe(false);
    expect(truck.moveNotice).toBeDefined();
    const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
    const l = load(w, DAL, lane.dest);
    expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: 7 })).toEqual({ ok: true });
    expect(truck.moveNotice).toBeUndefined();
  });

  it("on: the dispatcher's own booking for the truck before the round calls the move off", () => {
    const w = world(cfgWith(true, { defaultRegionMi: null }));
    const { c, truck } = carrier(w, "Move Freight", true, [REPO(target), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 300 }]);
    runBoardRound(w);
    expect(truck.moveNotice).toBeDefined();
    const lane = net.lanes.find((l) => l.origin === truck.hub && l.miles > 200 && l.miles < 500)!;
    const l = load(w, truck.hub, lane.dest);
    autoBook(w);
    expect(l.carrierId).toBe(c.id);
    expect(truck.moveNotice).toBeUndefined();
    expect(repositionNotice(w, truck)).toBeNull();
  });

  it("on: the stuck run (no reposition order) is posted first too; off, it moves at once", () => {
    const stuck = (on: boolean) => {
      const w = world(cfgWith(on, { defaultRegionMi: null }));
      const { truck } = carrier(w, "Stuck Freight", true, [{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 300 }]);
      standAt(w, truck, hubIdx("MIA"));
      truck.idleRounds = 50;
      ratios(w, truck.hub);
      runBoardRound(w);
      return { w, truck };
    };
    /** The truck's market reloads nobody; every other reloads at once. */
    const ratios = (w: World, here: number) => {
      for (let j = 0; j < net.hubs.length; j++) w.reloadIndex[planIndex(j, 0)] = j === here ? 0.02 : 5;
    };
    const off = stuck(false);
    expect(off.truck.status).toBe("repositioning");
    const on = stuck(true);
    expect(on.truck.status).toBe("idle");
    expect(repositionNotice(on.w, on.truck)?.hub).toBe(off.truck.targetHub);
    expect(dispatchLogOf(on.w, on.truck.companyId).at(-1)).toMatchObject({ kind: "notice", via: "stuck" });
    ratios(on.w, on.truck.hub);
    runBoardRound(on.w);
    expect(on.truck.status).toBe("repositioning");
    expect(on.truck.targetHub).toBe(off.truck.targetHub);
  });

  it("on: a move that would no longer be made at its round is not made", () => {
    const { w, c, truck } = setup(true);
    runBoardRound(w);
    c.orders = []; // no move any more (not through an action, so only the round's own check sees it)
    runBoardRound(w);
    expect(truck.status).toBe("idle");
    expect(truck.moveNotice).toBeUndefined();
  });
});

describe("rule 6: the log", () => {
  it("on: a bid won and a bid lost, with who took it and at what rate", () => {
    const w = world(cfgWith(true, { defaultRegionMi: null }));
    const { c } = carrier(w, "Log Freight", true, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 1 } }]);
    const ai = carrier(w, "Bot Freight", false, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "ceilingPct", pct: 0.4 } }]);
    const lanes = net.lanes.filter((l) => l.origin === DAL && l.miles > 200 && l.miles < 500);
    const a = load(w, DAL, lanes[0]!.dest);
    const b = load(w, DAL, lanes[1]!.dest);
    // The bot bids on both, the cheaper; it wins one, and the human the other.
    runBoardRound(w);
    const log = dispatchLogOf(w, c.id).filter((e) => e.kind === "bid");
    expect(log).toHaveLength(2);
    const won = log.find((e) => e.kind === "bid" && e.result === "won")!;
    const lost = log.find((e) => e.kind === "bid" && e.result === "lost")!;
    expect(won).toBeDefined();
    expect(lost).toBeDefined();
    const lostLoad = lost.loadId === a.id ? a : b;
    expect(lost.kind === "bid" && lost.lostTo).toMatchObject({ companyId: ai.c.id, rate: lostLoad.clearedRate });
    expect(won.kind === "bid" && won.order).toBe(0);
  });

  it("drops entries older than logDays and keeps at most logCap a company", () => {
    const w = world(cfgWith(true, { logDays: 2, logCap: 5 }));
    const { c } = carrier(w, "Log Freight", true, [BID]);
    const e = (t: number) => ({ kind: "reposition" as const, t, truckId: 1, hub: 0, via: "order" as const });
    for (let i = 0; i < 8; i++) logDispatch(w, c, e(i));
    expect(dispatchLogOf(w, c.id).map((x) => x.t)).toEqual([3, 4, 5, 6, 7]);
    w.t = 3 * w.cfg.time.gameMinutesPerDay;
    logDispatch(w, c, e(w.t));
    expect(dispatchLogOf(w, c.id).map((x) => x.t)).toEqual([w.t]);
  });

  it("a full log of the cap's size stays small", () => {
    // logPerTruck raised past the cap for a one-truck company, so the cap itself is what is measured.
    const w = world(cfgWith(true, { logPerTruck: 1_000 }));
    const { c } = carrier(w, "Log Freight", true, [BID]);
    // The page batch lowered the base cap to 600 and gave a bid its empty miles (dhMi): the bound follows the cap.
    for (let i = 0; i < 2_500; i++) logDispatch(w, c, { kind: "bid", t: w.t, round: 1_461, truckId: 12_345, loadId: 1_234_567, order: 0, atFloor: false, result: "lost", lostTo: { companyId: 1_234, rate: 2.345678901234567 }, dhMi: 1_234.5678901234, rate: 2.345678901234567, breakEven: 1.234567890123456, netFd: 456.78901234567 });
    expect(dispatchLogOf(w, c.id)).toHaveLength(600);
    expect(JSON.stringify(w.dispatchLog).length).toBeLessThan(170_000);
  });

  it("a world restored from a cut with a log and a notice in it steps on exactly as the world replayed", () => {
    const w = world(cfgWith(true, { defaultRegionMi: null }));
    carrier(w, "Cut Freight", true, [BID, { kind: "reposition", afterIdleRounds: 1, to: { hubId: "HOU" } }]);
    for (let h = 0; h < 30; h++) stepHour(w);
    expect(w.dispatchLog).toBeDefined();
    const r = decodeWorld(encodeWorld(w), { cfg: w.cfg, net: w.net, feeds: w.feeds }).w;
    expect(encodeWorld(r)).toBe(encodeWorld(w));
    for (let h = 0; h < 40; h++) {
      stepHour(w);
      stepHour(r);
    }
    expect(encodeWorld(r)).toBe(encodeWorld(w));
  });
});

describe("rule 7: the owner's own bookings are never limited", () => {
  const tight = (): { w: World; c: Company; truck: Truck; l: Load } => {
    const w = world(cfgWith(true));
    const { c, truck } = carrier(w, "Own Freight", true, [BID, { kind: "floor", breakEvenPlusPct: 5 }, { kind: "region", radiusMi: 0 }]);
    const lane = net.lanes.find((l) => l.origin === DAL && hubMiles(w, l.dest, DAL) > 300 && l.miles < 600)!;
    const l = load(w, DAL, lane.dest, { bookNow: 0.5, ceiling: 8 });
    return { w, c, truck, l };
  };

  it("on: the owner's Book now goes through outside the region and under the floor", () => {
    const { w, c, truck, l } = tight();
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    expect(l.carrierId).toBe(c.id);
  });

  it("on: the owner's hand bid goes through and wins the round", () => {
    const { w, c, truck, l } = tight();
    expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: 0.6 })).toEqual({ ok: true });
    runBoardRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.truckId).toBe(truck.id);
  });

  it("on: the dispatcher never releases a load the owner booked ahead; one it booked itself it releases, as before", () => {
    const ahead = (byHand: boolean) => {
      const w = world(cfgWith(true, { defaultRegionMi: null }));
      const { c, truck } = carrier(w, "Ahead Freight", true, [BID]);
      const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 200 && l.miles < 500)!;
      const l = load(w, DAL, lane.dest, { status: "assigned", carrierId: c.id, latestPickupT: w.t + 60 });
      truck.status = "repair";
      truck.repairUntilT = w.t + 48 * 60;
      truck.nextLoadId = l.id;
      l.truckId = truck.id;
      l.ahead = true;
      l.booked = true;
      if (byHand) l.aheadByHand = true;
      afterBreakdown(w, truck);
      return l;
    };
    const own = ahead(true);
    expect(own.status).toBe("assigned");
    expect(own.releaseAsk).toBeDefined();
    const its = ahead(false);
    expect(its.status).not.toBe("assigned");
  });
});

describe("rule 8: the AI companies, and a world with no human company", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  const run = (on: boolean) => {
    const cfg = { ...LIVE, dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: on } } };
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_206 });
    populate(w, { freeOwnerOperators: 12, fleets: 3, brokers: 3 });
    for (let h = 0; h < 4 * 24; h++) stepHour(w, ruleBotHook);
    return sha(JSON.stringify({ t: w.t, trucks: w.trucks, loads: [...w.loads.values()], books: w.companies.map((c) => w.ledger.balance(companyAccount(c.id))), rng: w.rng, days: w.metrics.days, fuel: fuelPrice(w) }));
  };

  it("on with no human company, four days step byte for byte as with the switch off", () => {
    expect(run(true)).toBe(run(false));
  });
});

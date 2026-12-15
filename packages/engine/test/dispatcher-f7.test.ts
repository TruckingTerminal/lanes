import { describe, expect, it } from "vitest";
import { economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  autoBook,
  autoTenders,
  bidsFromStandingOrders,
  clearRound,
  companyAccount,
  createWorld,
  dispatchLogOf,
  factoringLog,
  formCompany,
  handReachMi,
  indexOpenLoads,
  logDispatch,
  reachLimit,
  runBoardRound,
  settleLoggedBids,
  type Bid,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch F, engine side, part 7: a truck the dispatcher bid on several loads for is awarded the best of
 * them it is sure to win (dispatcher.limits.bestWin, board.ts clearRound), and an order's empty-mile figure is read at most
 * reach.capMi for a company the limits bind (dispatcherLimits.ts orderEmptyMi).
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const SAT = hubIdx("SAT");
const OKC = hubIdx("OKC");
const LIT = hubIdx("LIT");
const DAY = LIVE.time.gameMinutesPerDay;
const DALLAS = PLACE_OF_HUB[DAL]!;

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's limits start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on, which would run each rule's tests under all the others. The scan from the truck's town and road
// miles are on (their live values); the region is anywhere.
const cfgWith = (limits: Limits = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: true },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, defaultRegionMi: null, ...limits } },
});
const BEST: Limits = { enabled: true, bestWin: true };
const CAP: Limits = { enabled: true, reach: { enabled: true, perDay: 1, capMult: 5, capMi: 800 } };
const BID = (mi = 300): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct: 0.1 } });
const LOOK = (mi = 300): StandingOrder => ({ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: mi });
const CONTRACTS = (mi = 300): StandingOrder => ({ kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: mi });

function world(cfg: EconomyConfig, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  w.t = 2 * DAY;
  return w;
}

function carrier(w: World, name: string, human: boolean, orders: StandingOrder[] = []): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.idleSinceT = w.t;
  return { c, truck };
}

/** Puts an idle truck in a town, idle since now. */
function standIn(w: World, t: Truck, place: number): void {
  t.place = t.targetPlace = place;
  t.hub = t.targetHub = net.places[place]!.market;
  t.idleSinceT = w.t;
}

/** A load between two towns, filed under their markets, on the markets' lane. */
function load(w: World, from: number, to: number, over: Partial<Load> = {}): Load {
  const origin = net.places[from]!.market;
  const dest = net.places[to]!.market;
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest);
  const miles = Math.round(placeLegMiles(w, from, to));
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin, dest, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A bid as the clearing reads it; the list handed to clearRound is in its sorted order already. */
const bid = (l: Load, t: Truck, rate: number, rank?: number): Bid => ({ loadId: l.id, truckId: t.id, companyId: t.companyId, rate, deadheadMi: 0, score: 0, tiebreak: 0, ...(rank !== undefined ? { rank } : {}) });

/** A human company's truck and two rivals' (AI companies'), all idle at Dallas, and four loads out of Dallas. */
function field(limits: Limits = BEST) {
  const w = world(cfgWith(limits));
  const me = carrier(w, "Best Freight", true);
  const r1 = carrier(w, "Rival One", false);
  const r2 = carrier(w, "Rival Two", false);
  const [A, B, C, D] = [HOU, SAT, OKC, LIT].map((h) => load(w, DALLAS, PLACE_OF_HUB[h]!));
  return { w, me, r1, r2, A: A!, B: B!, C: C!, D: D! };
}
const holder = (l: Load) => (l.status === "open" ? null : l.truckId);

describe("bestWin: the truck is awarded the best load it is sure to win", () => {
  it("two bids it would win, the worse for the truck sorting first: it is awarded the better; the other goes to the next bid on it, or stays open", () => {
    for (const next of [true, false]) {
      const { w, me, r1, A, B } = field();
      const bids = [bid(A, me.truck, 2, 1), bid(B, me.truck, 2, 0), ...(next ? [bid(A, r1.truck, 2.5)] : [])];
      const out = clearRound(w, bids, new Set());
      expect(holder(B)).toBe(me.truck.id);
      expect(holder(A)).toBe(next ? r1.truck.id : null);
      expect(out.cleared).toBe(next ? 2 : 1);
      expect(out.clearedRateSum).toBeCloseTo(next ? 4.5 : 2, 9);
      expect(me.c.bidStats.wins).toBe(1);
    }
  });

  it("the better bid contested (a rival's bid sorts ahead of it and the rival's truck is free): the truck takes the bid the loop reached", () => {
    const { w, me, r1, A, B } = field();
    clearRound(w, [bid(A, me.truck, 2, 1), bid(B, r1.truck, 2.5), bid(B, me.truck, 2, 0)], new Set());
    expect(holder(A)).toBe(me.truck.id);
    expect(holder(B)).toBe(r1.truck.id);
  });

  it("the rival ahead was taken earlier in the round: the better bid is sure, and the truck gets it", () => {
    const { w, me, r1, A, B, C } = field();
    clearRound(w, [bid(C, r1.truck, 2.5), bid(A, me.truck, 2, 1), bid(B, r1.truck, 2.5), bid(B, me.truck, 2, 0)], new Set());
    expect(holder(C)).toBe(r1.truck.id);
    expect(holder(B)).toBe(me.truck.id);
    expect(holder(A)).toBeNull();
  });

  it("three bids, the best contested and the second sure, the loop reaching the third first: it gets the second", () => {
    const { w, me, r1, A, B, C } = field();
    clearRound(w, [bid(C, me.truck, 2, 2), bid(A, r1.truck, 2.5), bid(A, me.truck, 2, 0), bid(B, me.truck, 2, 1)], new Set());
    expect(holder(B)).toBe(me.truck.id);
    expect(holder(A)).toBe(r1.truck.id);
    expect(holder(C)).toBeNull();
  });

  it("a rival's bid ahead counts as live even when its own check would refuse it", () => {
    const { w, me, r1, A, B } = field();
    B.passedBy = r1.c.id; // brokerage.ownCarrierFloor (live): the rival never takes B
    clearRound(w, [bid(A, me.truck, 2, 1), bid(B, r1.truck, 2.5), bid(B, me.truck, 2, 0)], new Set());
    expect(holder(A)).toBe(me.truck.id);
    expect(holder(B)).toBeNull();
  });

  it("the better bid over the broker's AP cap is not chosen; the books after the round hold the awards, and bookingsCapped moves only for bids the loop refused", () => {
    // Over the cap: the truck keeps the bid reached; a rival's later bid on the better load is refused by the loop (one count).
    {
      const { w, me, r1, r2, A, B, C } = field();
      expect(w.cfg.token.payment.factoring.contract.enabled).toBe(true);
      const broker = formCompany(w, { name: "Bond Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: false });
      broker.stakedFd = 1_000;
      B.brokerId = broker.id;
      C.brokerId = broker.id;
      const before = factoringLog(w).bookingsCapped;
      clearRound(w, [bid(A, me.truck, 2, 1), bid(C, r1.truck, 600 / C.miles), bid(B, me.truck, 1_200 / B.miles, 0), bid(B, r2.truck, 1_200 / B.miles)], new Set());
      expect(holder(A)).toBe(me.truck.id);
      expect(holder(C)).toBe(r1.truck.id);
      expect(holder(B)).toBeNull();
      expect(factoringLog(w).bookingsCapped).toBe(before + 1);
    }
    // Within the cap: the truck is awarded the better load, and only it is booked: a rival's later bid fits the bond beside
    // it (half and half), which it would not with the bid reached booked too.
    {
      const { w, me, r1, A, B, C } = field();
      const broker = formCompany(w, { name: "Bond Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: false });
      broker.stakedFd = 1_000;
      for (const l of [A, B, C]) l.brokerId = broker.id;
      const before = factoringLog(w).bookingsCapped;
      clearRound(w, [bid(A, me.truck, 400 / A.miles, 1), bid(B, me.truck, 500 / B.miles, 0), bid(C, r1.truck, 500 / C.miles)], new Set());
      expect(holder(B)).toBe(me.truck.id);
      expect(holder(C)).toBe(r1.truck.id);
      expect(holder(A)).toBeNull();
      expect(factoringLog(w).bookingsCapped).toBe(before);
    }
  });

  it("the better bid under the own-carrier floor (a load the company passed to its brokerage) is not chosen", () => {
    const { w, me, A, B } = field();
    expect(w.cfg.brokerage.ownCarrierFloor).toBe(true);
    B.passedBy = me.c.id;
    clearRound(w, [bid(A, me.truck, 2, 1), bid(B, me.truck, 2, 0)], new Set());
    expect(holder(A)).toBe(me.truck.id);
    expect(holder(B)).toBeNull();
  });

  it("with the switch off, or no bid carrying a rank, the award is the first reached", () => {
    for (const [limits, ranked] of [[{ enabled: true, bestWin: false }, true], [{ enabled: false, bestWin: true }, true], [BEST, false]] as const) {
      const { w, me, A, B } = field(limits);
      clearRound(w, [bid(A, me.truck, 2, ranked ? 1 : undefined), bid(B, me.truck, 2, ranked ? 0 : undefined)], new Set());
      expect(holder(A)).toBe(me.truck.id);
      expect(holder(B)).toBeNull();
    }
  });
});

describe("bestWin: which bids carry a rank", () => {
  /** A truck idle at Dallas with an order to bid and three loads out of Dallas in reach. */
  const bidsOf = (limits: Limits, human: boolean) => {
    const w = world(cfgWith(limits));
    const { c } = carrier(w, "Rank Freight", human, [BID(300)]);
    for (const h of [HOU, SAT, OKC]) load(w, DALLAS, PLACE_OF_HUB[h]!);
    return bidsFromStandingOrders(w, c, indexOpenLoads(w));
  };

  it("a human company's dispatcher's bids with the limits and the switch on: 0, 1, 2 in the order it places them", () => {
    const bids = bidsOf(BEST, true);
    expect(bids.length).toBeGreaterThan(1);
    expect(bids.map((b) => b.rank)).toEqual(bids.map((_, i) => i));
  });

  it("none on an AI company's bids, on a human company's with the limits off, or with the switch off", () => {
    for (const [limits, human] of [[BEST, false], [{ enabled: false, bestWin: true }, true], [{ enabled: true, bestWin: false }, true]] as const) {
      const bids = bidsOf(limits, human);
      expect(bids.length).toBeGreaterThan(0);
      expect(bids.every((b) => b.rank === undefined)).toBe(true);
    }
  });

  it("a hand bid carries none and is untouched: the truck takes the load bid by hand", () => {
    const setup = () => {
      const w = world(cfgWith(BEST));
      const { c, truck } = carrier(w, "Hand Freight", true, [BID(300)]);
      const ls = [HOU, SAT, OKC].map((h) => load(w, DALLAS, PLACE_OF_HUB[h]!));
      return { w, c, truck, ls };
    };
    // The load its dispatcher wants least, read on a twin of the world.
    const twin = setup();
    const ranked = bidsFromStandingOrders(twin.w, twin.c, indexOpenLoads(twin.w));
    const at = twin.ls.findIndex((l) => l.id === ranked[ranked.length - 1]!.loadId);
    const { w, c, truck, ls } = setup();
    const last = ls[at]!;
    expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: last.id, rate: 15 })).toEqual({ ok: true }); // board.handBidFloor: at least half of the 29 Book now
    const keep = new Set([...w.loads.keys()]);
    runBoardRound(w);
    for (const id of [...w.loads.keys()]) if (!keep.has(id)) w.loads.delete(id);
    expect(holder(last)).toBe(truck.id);
    const log = dispatchLogOf(w, c.id);
    expect(log.filter((e) => e.kind === "bid")).toEqual([]);
    expect(log.filter((e) => e.kind === "hand").map((e) => (e as Extract<DispatchLogEntry, { kind: "hand" }>).loadId)).toEqual([last.id]);
  });
});

describe("bestWin: the log after the round", () => {
  it("won for the bid awarded; lost for the other, to the carrier that then took its load, or with nobody named when none did", () => {
    for (const next of [true, false]) {
      const { w, me, r1, A, B } = field();
      for (const [l, order] of [[A, 1], [B, 0]] as const) {
        logDispatch(w, me.c, { kind: "bid", t: w.t, round: w.round, truckId: me.truck.id, loadId: l.id, order, atFloor: false, result: "pending", rate: 2, breakEven: 1, netFd: 1 });
      }
      clearRound(w, [bid(A, me.truck, 2, 1), bid(B, me.truck, 2, 0), ...(next ? [bid(A, r1.truck, 2.5)] : [])], new Set());
      settleLoggedBids(w, me.c);
      const entries = dispatchLogOf(w, me.c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "bid" }> => e.kind === "bid");
      const of = (l: Load) => entries.find((e) => e.loadId === l.id)!;
      expect(of(B).result).toBe("won");
      expect(of(A).result).toBe("lost");
      if (next) expect(of(A).lostTo).toMatchObject({ companyId: r1.c.id, rate: 2.5 });
      else expect(of(A).lostTo).toBeUndefined();
    }
  });
});

describe("an order's empty miles read at most reach.capMi", () => {
  /** Towns by the road from Dallas: one farther than the cap and one between the hand limit of 300 and the cap. */
  const towns = (w: World) => {
    const by = (lo: number, hi: number) =>
      hubs.map((_, h) => PLACE_OF_HUB[h]!).find((p) => {
        const mi = placeLegMiles(w, DALLAS, p);
        return mi > lo && mi < hi;
      })!;
    return { far: by(950, 1_900), mid: by(450, 750) };
  };
  const away = (w: World, from: number) => PLACE_OF_HUB[[HOU, SAT, OKC].find((h) => PLACE_OF_HUB[h] !== from)!]!;

  it("the dispatcher's reach and the hand reach: an order at 2,000 mi reads the cap; at 300 and at the cap exactly, as before; the limits off, as before", () => {
    const at = (limits: Limits, mi: number, sat = 0) => {
      const w = world(cfgWith(limits));
      const { c, truck } = carrier(w, "Reach Freight", true, [BID(mi)]);
      truck.idleSinceT = w.t - sat * DAY;
      const lim = reachLimit(w, c, truck)!;
      return { ownerMi: lim.ownerMi, currentMi: lim.currentMi, hand: handReachMi(w, c, truck) };
    };
    expect(at(CAP, 2_000)).toEqual({ ownerMi: 800, currentMi: 800, hand: 800 });
    expect(at(CAP, 2_000, 3)).toEqual({ ownerMi: 800, currentMi: 800, hand: 800 });
    expect(at(CAP, 300)).toEqual({ ownerMi: 300, currentMi: 300, hand: 300 });
    expect(at(CAP, 300, 3)).toEqual({ ownerMi: 300, currentMi: 800, hand: 800 });
    expect(at(CAP, 800)).toEqual({ ownerMi: 800, currentMi: 800, hand: 800 });
    // The limits off: the figure as set, and the hand limit of 300.
    expect(at({ ...CAP, enabled: false }, 2_000)).toEqual({ ownerMi: 2_000, currentMi: 2_000, hand: 300 });
    // No cap in miles: the figure as set.
    expect(at({ ...CAP, reach: { enabled: true, perDay: 1, capMult: 5, capMi: null } }, 2_000)).toEqual({ ownerMi: 2_000, currentMi: 2_000, hand: 2_000 });
  });

  it("a hand bid: an order at 2,000 mi lets the owner bid to the cap and no farther; the limits off, 300", () => {
    for (const on of [true, false]) {
      const w = world(cfgWith({ ...CAP, enabled: on }));
      const { c, truck } = carrier(w, "Hand Reach", true, [BID(2_000)]);
      const { far, mid } = towns(w);
      standIn(w, truck, DALLAS);
      const lf = load(w, far, away(w, far));
      const lm = load(w, mid, away(w, mid));
      // At least half of the 29 Book now (board.handBidFloor), so only the reach refuses.
      const farBid = applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: lf.id, rate: 15 });
      expect(farBid.ok).toBe(false);
      expect((farBid as { reason: string }).reason).toContain(on ? "800" : "300");
      expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: lm.id, rate: 15 }).ok).toBe(on);
    }
  });

  it("Book now: an order at 2,000 mi books a pickup within the cap and none past it; the limits off, the pickup past the cap too", () => {
    for (const [on, which] of [[true, "far"], [true, "mid"], [false, "far"]] as const) {
      const w = world(cfgWith({ ...CAP, enabled: on }));
      const { truck } = carrier(w, "Book Reach", true, [LOOK(2_000)]);
      const t = towns(w);
      standIn(w, truck, DALLAS);
      const l = load(w, t[which], away(w, t[which]));
      autoBook(w);
      expect(holder(l)).toBe(on && which === "far" ? null : truck.id);
    }
  });

  it("a tender: an order at 2,000 mi takes a pickup within the cap and none past it; the limits off, the pickup past the cap too", () => {
    for (const [on, which] of [[true, "far"], [true, "mid"], [false, "far"]] as const) {
      const w = world(cfgWith({ ...CAP, enabled: on }));
      const { c, truck } = carrier(w, "Tender Reach", true, [CONTRACTS(2_000)]);
      const t = towns(w);
      standIn(w, truck, DALLAS);
      const l = load(w, t[which], away(w, t[which]), { tenderedTo: c.id, ownTenderRate: 25 });
      const taken = autoTenders(w).filter((x) => x.load.id === l.id);
      expect(taken.length).toBe(on && which === "far" ? 0 : 1);
    }
  });
});

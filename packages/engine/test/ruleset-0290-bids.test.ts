import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, COMMODITIES, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  afterBreakdown,
  applyAction,
  brokerageLog,
  clearRound,
  clearsNear,
  companyAccount,
  createWorld,
  formCompany,
  isRoundBoundary,
  noShow,
  ownFloor,
  partnerOf,
  stepHour,
  type Company,
  type GameEvent,
  type Load,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 5, for a person's company. board.handBidFloor (actions.ts place_bid): a hand bid is at
 * least the config's share of the load's Book now when it is placed. board.handBidLearnFloor (board.ts assign): a hand bid
 * that clears in the round under that share of Book now teaches "clears near" and the brokerages' lane and hub rates the
 * share of Book now; the pay is the rate won. windows.claimsOnBookNow (board.ts assign, windows.ts claimOn): a load its
 * hand bid wins under Book now is claimed on Book now. brokerage.playerCarrierFloor (brokerage.ts ownLoadBlock): a load
 * another person's brokerage posted pays the carrier at least the lane's floor. A bot's bids, bookings, claims and what the
 * board learns from them are unchanged.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);

// The live levers (all four switches on), no breakdowns, the unlock ladder off, player brokerages open.
const ON: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  brokerage: { ...LIVE.brokerage, enabled: true },
  token: { ...LIVE.token, staking: { ...LIVE.token.staking, enabled: true }, payment: { ...LIVE.token.payment, enabled: true, factoring: { ...LIVE.token.payment.factoring, contract: { ...LIVE.token.payment.factoring.contract, enabled: true } } } },
};
const FLOOR_OFF = applyLevers(ON, { "board.handBidFloor": 0 });
const LEARN_OFF = applyLevers(ON, { "board.handBidLearnFloor": 0 });
const CLAIMS_OFF = applyLevers(ON, { "windows.claimsOnBookNow": false });
const PLAYER_OFF = applyLevers(ON, { "brokerage.playerCarrierFloor": false });

const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;
const DRY = COMMODITIES.findIndex((c) => c.equipment === "van" && c.spoilHours === null);
/** A town in the Dallas market other than the hub's own place: a truck there runs empty to a Dallas pickup. */
const NEAR = net.places.findIndex((p, i) => p.market === DAL && i !== PLACE_OF_HUB[DAL]);

const world = (cfg: EconomyConfig, seed = 7): World => createWorld({ cfg, net, feeds: neutralFeeds, seed });

/** A carrier at Dallas with an idle crewed van, a person's unless `human` is false. */
function carrier(w: World, name: string, human = true): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400; // a year's authority, past the posters' vetting
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/** A carrier with its own brokerage (formed through the action); the brokerage is a person's when the carrier is. */
function withBrokerage(w: World, name: string, human = true): { c: Company; truck: Truck; b: Company } {
  const { c, truck } = carrier(w, name, human);
  const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 20_000;
  expect(applyAction(w, c.id, { type: "form_brokerage", name: `${name} Brokerage`, capitalFd: capital })).toEqual({ ok: true });
  return { c, truck, b: partnerOf(w, c)! };
}

/** An open van load on the Dallas lane, Book now 2.00 under a 2.80 ceiling, posted by no broker unless `over` says so. */
function load(w: World, over: Partial<Load> = {}): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 2.8, bookNow: 2.0,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: DRY, originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A load `b` posted on the board, on a lane whose market rate is `market` per mile. */
function brokerLoad(w: World, b: Company, market: number, over: Partial<Load> = {}): Load {
  brokerageLog(w).laneRates[lane.id] = [market, 10];
  b.openBrokerLoads++;
  return load(w, { brokerId: b.id, ...over });
}

/** Steps to the next board round, where sealed bids clear. */
function toRound(w: World): void {
  do stepHour(w);
  while (!isRoundBoundary(w.t, w.cfg));
}

/** Every posting from now on whose ref is `ref`, summed. */
function postedTo(w: World, ref: string): () => number {
  let fd = 0;
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, x, r, mode) => {
    if (r === ref) fd += x;
    return post(t, from, to, x, r, mode);
  };
  return () => Math.round(fd * 100) / 100;
}

function events(w: World): GameEvent[] {
  const out: GameEvent[] = [];
  w.listener = (e) => out.push(e);
  return out;
}

const bid = (w: World, c: Company, truck: Truck, l: Load, rate: number) => applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate });
const book = (w: World, c: Company, truck: Truck, l: Load) => applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id });
const cents = (fd: number) => Math.round(fd * 100) / 100;

describe("the switches", () => {
  it("are off in the base config and at the ruling's values in the live levers", () => {
    expect(economyConfig.board.handBidFloor).toBe(0);
    expect(economyConfig.board.handBidLearnFloor).toBe(0);
    expect(economyConfig.windows.claimsOnBookNow).toBe(false);
    expect(economyConfig.brokerage.playerCarrierFloor).toBe(false);
    expect(LIVE.board.handBidFloor).toBe(0.5);
    expect(LIVE.board.handBidLearnFloor).toBe(0.85);
    expect(LIVE.board.handBidLearnFloor).toBe(LIVE.brokerage.band[0]);
    expect(LIVE.windows.claimsOnBookNow).toBe(true);
    expect(LIVE.brokerage.playerCarrierFloor).toBe(true);
  });
});

describe("board.handBidFloor: a hand bid at least half of Book now", () => {
  it("a person's bid under half of Book now is refused with the ruling's words; one at half is accepted", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 0.99)).toEqual({ ok: false, reason: "A bid must be at least half of Book now: 1.00/mi." });
    expect(w.manualBids.has(truck.id)).toBe(false);
    expect(bid(w, c, truck, l, 1.0)).toEqual({ ok: true });
    expect(w.manualBids.get(truck.id)).toEqual({ loadId: l.id, rate: 1.0 });
  });

  it("at exactly the floor it is accepted, a cent under it is refused; the words give the floor rounded up to the cent", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const l = load(w, { bookNow: 2.345 });
    const floor = 0.5 * l.bookNow;
    expect(bid(w, c, truck, l, floor - 0.01)).toEqual({ ok: false, reason: "A bid must be at least half of Book now: 1.18/mi." });
    expect(bid(w, c, truck, l, floor)).toEqual({ ok: true });
    expect(bid(w, c, truck, l, 1.18)).toEqual({ ok: true });
  });

  it("reads the floor from the config number: moved to 0.4, the floor and the words move with it", () => {
    const w = world(applyLevers(ON, { "board.handBidFloor": 0.4 }));
    const { c, truck } = carrier(w, "Person");
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 0.79)).toEqual({ ok: false, reason: "A bid must be at least 40% of Book now: 0.80/mi." });
    expect(bid(w, c, truck, l, 0.8)).toEqual({ ok: true });
  });

  it("reads Book now as it stands when the bid is placed", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const l = load(w, { bookNow: 2.0 });
    l.bookNow = 2.4;
    expect(bid(w, c, truck, l, 1.1).ok).toBe(false);
    expect(bid(w, c, truck, l, 1.2)).toEqual({ ok: true });
  });

  it("a load with no Book now price takes no floor", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Person");
    const l = load(w, { bookNow: 0 });
    expect(bid(w, c, truck, l, 0.3)).toEqual({ ok: true });
  });

  it("a bot's bid under half of Book now is accepted and wins, unchanged", () => {
    const w = world(ON);
    const { c, truck } = carrier(w, "Bot", false);
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 0.6)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.clearedRate).toBe(0.6);
  });

  it("off: a person's bid under half of Book now is accepted and wins, as before", () => {
    const w = world(FLOOR_OFF);
    const { c, truck } = carrier(w, "Person");
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 0.6)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.clearedRate).toBe(0.6);
  });
});

describe("board.handBidLearnFloor: what the board learns from a hand bid cleared under 85% of Book now", () => {
  /** One hand bid at `rate` on a 2.00 Book now load, cleared in the round; what the board then knows of the lane. */
  function cleared(cfg: EconomyConfig, rate: number, human = true) {
    const w = world(cfg, 11);
    const { c, truck } = carrier(w, "Bidder", human);
    const l = load(w, { bookNow: 2.0 });
    const next = load(w, { bookNow: 2.0 }); // a second load on the lane, to read "clears near" for
    expect(bid(w, c, truck, l, rate)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    const log = brokerageLog(w);
    return { l, near: clearsNear(w, next), clears: w.clears, lane: log.laneRates[lane.id], hub: log.hubRates[`${lane.origin}:van`] };
  }

  it("a person's clear at 0.6 of Book now moves 'clears near' and the lane and hub rates as a clear at 0.85 would; its pay is the rate won", () => {
    const low = cleared(ON, 0.6 * 2.0);
    const at = cleared(ON, 0.85 * 2.0);
    expect(low.l.clearedRate).toBe(1.2);
    expect(at.l.clearedRate).toBe(1.7);
    expect(low.near).toBe(at.near);
    expect(low.clears).toEqual(at.clears);
    expect(low.lane).toEqual([1.7, 1]);
    expect(low.lane).toEqual(at.lane);
    expect(low.hub).toEqual(at.hub);
  });

  it("a clear at or over 85% of Book now is learned as it cleared", () => {
    const over = cleared(ON, 1.9);
    expect(over.lane).toEqual([1.9, 1]);
  });

  it("a bot's clear at 0.6 of Book now is learned at 0.6, unchanged", () => {
    const low = cleared(ON, 1.2, false);
    const at = cleared(ON, 1.7, false);
    expect(low.lane).toEqual([1.2, 1]);
    expect(low.near).not.toBe(at.near);
    expect(low.near).toBe(cleared(LEARN_OFF, 1.2, false).near);
  });

  it("off: a person's clear at 0.6 of Book now is learned at 0.6, as before", () => {
    const low = cleared(LEARN_OFF, 1.2);
    expect(low.lane).toEqual([1.2, 1]);
    expect(low.near).not.toBe(cleared(LEARN_OFF, 1.7).near);
  });
});

describe("windows.claimsOnBookNow: claims on a load a person's hand bid won under Book now", () => {
  /** A hand bid at 0.6 of a 2.00 Book now from a town near Dallas, won in the round: the truck heads for the pickup. */
  function won(cfg: EconomyConfig, human = true) {
    const w = world(cfg, 13);
    const { c, truck } = carrier(w, "Bidder", human);
    truck.place = NEAR;
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 1.2)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.clearedRate).toBe(1.2);
    return { w, c, truck, l };
  }
  const k = ON.windows;

  it("a release charges the claim on Book now", () => {
    const { w, c, truck, l } = won(ON);
    expect(truck.status).toBe("toPickup");
    expect(l.claimRate).toBe(2.0);
    const claim = postedTo(w, `claim:cancel:${l.id}`);
    expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
    expect(claim()).toBe(cents(k.cancelClaimShare.early * 2.0 * l.miles));
    expect(l.status).toBe("open");
    expect(l.claimRate).toBeUndefined(); // back on the board: the next carrier's claims are its own
  });

  it("a no-show charges the claim on Book now", () => {
    const { w, l } = won(ON);
    const claim = postedTo(w, `claim:noshow:${l.id}`);
    noShow(w, l);
    expect(claim()).toBe(cents(k.noShowClaimShare * 2.0 * l.miles));
  });

  it("a late delivery charges the claim on Book now and pays the rate won", () => {
    const { w, c, l } = won(ON);
    l.latestDeliveryT = w.t + 1;
    const claim = postedTo(w, `claim:late:${l.id}`);
    const seen = events(w);
    for (let h = 0; h < 72 && l.status !== "delivered"; h++) stepHour(w);
    expect(l.status).toBe("delivered");
    expect(claim()).toBe(cents(k.lateClaimShare * 2.0 * l.miles));
    const done = seen.find((e) => e.kind === "delivered" && e.loadId === l.id);
    expect(done && done.kind === "delivered" && done.companyId).toBe(c.id);
    expect(done && done.kind === "delivered" && done.grossFd).toBeCloseTo(1.2 * l.miles, 6);
  });

  it("a load delivered on time pays the rate won, with no claim", () => {
    const { w, l } = won(ON);
    l.latestDeliveryT = w.t + 7 * w.cfg.time.gameMinutesPerDay;
    const claim = postedTo(w, `claim:late:${l.id}`);
    const seen = events(w);
    for (let h = 0; h < 72 && l.status !== "delivered"; h++) stepHour(w);
    expect(l.status).toBe("delivered");
    expect(claim()).toBe(0);
    const done = seen.find((e) => e.kind === "delivered" && e.loadId === l.id);
    expect(done && done.kind === "delivered" && done.onTime).toBe(true);
    expect(done && done.kind === "delivered" && done.grossFd).toBeCloseTo(1.2 * l.miles, 6);
  });

  it("a load won at or over Book now, and a load booked at Book now, keep their claims on the rate", () => {
    const w = world(ON, 17);
    const { c, truck } = carrier(w, "Bidder");
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 2.0)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.claimRate).toBeUndefined();
    const w2 = world(ON, 18);
    const p = carrier(w2, "Booker");
    const l2 = load(w2, { bookNow: 2.0 });
    expect(book(w2, p.c, p.truck, l2)).toEqual({ ok: true });
    expect(l2.claimRate).toBeUndefined();
  });

  it("a bot's release of a load won at 0.6 of Book now is claimed on the rate won, unchanged", () => {
    const { w, c, l } = won(ON, false);
    expect(l.claimRate).toBeUndefined();
    const claim = postedTo(w, `claim:cancel:${l.id}`);
    expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
    expect(claim()).toBe(cents(k.cancelClaimShare.early * 1.2 * l.miles));
  });

  it("off: a person's release of a load won at 0.6 of Book now is claimed on the rate won, as before", () => {
    const { w, c, l } = won(CLAIMS_OFF);
    expect(l.claimRate).toBeUndefined();
    const claim = postedTo(w, `claim:cancel:${l.id}`);
    expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
    expect(claim()).toBe(cents(k.cancelClaimShare.early * 1.2 * l.miles));
  });
});

describe("windows.claimsOnBookNow: a breakdown's release ask quotes the claim the release charges", () => {
  const share = ON.windows.cancelClaimShare.early;

  /** The ask on the load the truck heads for, which it can no longer make; then the release, answering it. */
  function current(cfg: EconomyConfig, seed: number) {
    const w = world(cfg, seed);
    const { c, truck } = carrier(w, "Bidder");
    truck.place = NEAR;
    const l = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, l, 1.2)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(truck.status).toBe("toPickup");
    l.latestPickupT = w.t + 1; // it can't reach the pickup in time now
    afterBreakdown(w, truck);
    const asked = l.releaseAsk!.fd;
    const claim = postedTo(w, `claim:cancel:${l.id}`);
    expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
    return { asked, charged: claim(), miles: l.miles };
  }

  /** The ask on a load booked ahead, won by hand while the truck is on a job, which it can no longer make; then the release. */
  function ahead(cfg: EconomyConfig, seed: number) {
    const w = world(cfg, seed);
    const { c, truck } = carrier(w, "Bidder");
    truck.place = NEAR;
    const first = load(w, { bookNow: 2.0 });
    expect(bid(w, c, truck, first, 2.0)).toEqual({ ok: true });
    toRound(w);
    expect(first.carrierId).toBe(c.id);
    // Out of the first load's destination, where the truck will be free.
    const back = net.lanes.find((x) => x.origin === lane.dest)!;
    const l = load(w, { bookNow: 2.0, laneId: back.id, origin: back.origin, dest: back.dest, miles: back.miles, originPlace: PLACE_OF_HUB[back.origin]!, destPlace: PLACE_OF_HUB[back.dest]!, routeHours: back.miles / 50 });
    expect(bid(w, c, truck, l, 1.2)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.ahead).toBe(true);
    expect(truck.nextLoadId).toBe(l.id);
    l.latestPickupT = w.t + 1; // it can't make the pickup after its job now
    afterBreakdown(w, truck);
    expect(first.releaseAsk).toBeUndefined();
    const asked = l.releaseAsk!.fd;
    const claim = postedTo(w, `claim:cancel:${l.id}`);
    expect(applyAction(w, c.id, { type: "release_load", loadId: l.id })).toEqual({ ok: true });
    return { asked, charged: claim(), miles: l.miles };
  }

  it("on the load the truck heads for: the ask's figure is the release's claim, on Book now", () => {
    const r = current(ON, 31);
    expect(cents(r.asked)).toBe(r.charged);
    expect(r.charged).toBe(cents(share * 2.0 * r.miles));
  });

  it("on a load booked ahead: the ask's figure is the release's claim, on Book now", () => {
    const r = ahead(ON, 32);
    expect(cents(r.asked)).toBe(r.charged);
    expect(r.charged).toBe(cents(share * 2.0 * r.miles));
  });

  it("off: both asks quote and charge the claim on the rate won, as before", () => {
    for (const r of [current(CLAIMS_OFF, 31), ahead(CLAIMS_OFF, 32)]) {
      expect(cents(r.asked)).toBe(r.charged);
      expect(r.charged).toBe(cents(share * 1.2 * r.miles));
    }
  });
});

describe("brokerage.playerCarrierFloor: a load another person's brokerage posted pays at least the lane's floor", () => {
  /** Person A with a brokerage, person B a carrier, and a bot carrier, each with an idle van at Dallas. */
  function setup(cfg: EconomyConfig, seed: number) {
    const w = world(cfg, seed);
    const a = withBrokerage(w, "Alpha");
    const p = carrier(w, "Bravo");
    const bot = carrier(w, "Bot", false);
    return { w, a, p, bot };
  }
  const WORDS = (f: number) => `a load from another player's brokerage has to pay at least the lane's floor of ${f.toFixed(2)}/mi`;

  it("a person's carrier can neither bid nor book under the lane's floor on another person's brokerage's load", () => {
    const { w, a, p } = setup(ON, 21);
    expect(a.b.human).toBe(true);
    const l = brokerLoad(w, a.b, 2.6, { bookNow: 2.0 });
    const floor = ownFloor(w, l);
    expect(floor).toBeCloseTo(2.21, 9);
    expect(bid(w, p.c, p.truck, l, 2.2)).toEqual({ ok: false, reason: WORDS(2.21) });
    expect(book(w, p.c, p.truck, l)).toEqual({ ok: false, reason: WORDS(2.21) });
    expect(l.status).toBe("open");
    expect(bid(w, p.c, p.truck, l, floor)).toEqual({ ok: true });
    toRound(w);
    expect(l.carrierId).toBe(p.c.id);
    expect(l.clearedRate).toBeCloseTo(floor, 9);
  });

  it("a person's carrier books another person's brokerage's load at a Book now at the floor", () => {
    const { w, a, p } = setup(ON, 22);
    const l = brokerLoad(w, a.b, 2.6, { bookNow: 2.21 });
    expect(book(w, p.c, p.truck, l)).toEqual({ ok: true });
    expect(l.carrierId).toBe(p.c.id);
  });

  it("the same carrier bids and books under that floor on an NPC load and on an AI broker's load", () => {
    const { w, p } = setup(ON, 23);
    const npc = load(w, { bookNow: 2.0 });
    brokerageLog(w).laneRates[lane.id] = [2.6, 10];
    expect(bid(w, p.c, p.truck, npc, 1.5)).toEqual({ ok: true });
    expect(book(w, p.c, p.truck, npc)).toEqual({ ok: true });
    const s = setup(ON, 24);
    const ai = withBrokerage(s.w, "Robo", false);
    const l = brokerLoad(s.w, ai.b, 2.6, { bookNow: 2.0 });
    expect(bid(s.w, s.p.c, s.p.truck, l, 1.5)).toEqual({ ok: true });
    expect(book(s.w, s.p.c, s.p.truck, l)).toEqual({ ok: true });
  });

  it("the own brokerage's rule is unchanged: its own carrier is refused in its own words", () => {
    const { w, a } = setup(ON, 25);
    const l = brokerLoad(w, a.b, 2.6, { bookNow: 2.0 });
    const r = bid(w, a.c, a.truck, l, 1.5);
    expect(r).toEqual({ ok: false, reason: `your own brokerage's load has to pay you at least the lane's floor of ${ownFloor(w, l).toFixed(2)}/mi` });
  });

  it("a bot carrier bids and books under the floor on a person's brokerage's load, unchanged", () => {
    const { w, a, bot } = setup(ON, 26);
    const l = brokerLoad(w, a.b, 2.6, { bookNow: 2.0 });
    expect(bid(w, bot.c, bot.truck, l, 1.5)).toEqual({ ok: true });
    expect(book(w, bot.c, bot.truck, l)).toEqual({ ok: true });
    expect(l.carrierId).toBe(bot.c.id);
  });

  it("the round's clearing reads it, with the own brokerage's rule off", () => {
    const run = (cfg: EconomyConfig) => {
      const { w, a, p } = setup(cfg, 27);
      const l = brokerLoad(w, a.b, 2.6, { bookNow: 2.0 });
      clearRound(w, [{ loadId: l.id, truckId: p.truck.id, companyId: p.c.id, rate: 1.5, deadheadMi: 0, score: 1, tiebreak: 0 }], new Set([p.truck.id]));
      return l.carrierId;
    };
    const ownOff = applyLevers(ON, { "brokerage.ownCarrierFloor": false });
    expect(run(ownOff)).toBeNull();
    expect(run(applyLevers(ownOff, { "brokerage.playerCarrierFloor": false }))).not.toBeNull();
  });

  it("off: a person's carrier bids and books under the floor on another person's brokerage's load, as before", () => {
    const { w, a, p } = setup(PLAYER_OFF, 28);
    const l = brokerLoad(w, a.b, 2.6, { bookNow: 2.0 });
    expect(bid(w, p.c, p.truck, l, 1.5)).toEqual({ ok: true });
    expect(book(w, p.c, p.truck, l)).toEqual({ ok: true });
    expect(l.carrierId).toBe(p.c.id);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_214 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.orders, c.reputation]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, clears: w.clears, log: w.brokerageLog, accounts: [...w.ledger.accounts()] }));
  }

  it("a bots-only world on the live levers steps ten days the same with all four switches on and off", () => {
    const off = applyLevers(LIVE, { "board.handBidFloor": 0, "board.handBidLearnFloor": 0, "windows.claimsOnBookNow": false, "brokerage.playerCarrierFloor": false });
    expect(botsWorld(LIVE)).toBe(botsWorld(off));
  }, 300_000);
});

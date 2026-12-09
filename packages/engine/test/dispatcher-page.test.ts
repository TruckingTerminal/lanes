import { describe, expect, it } from "vitest";
import { withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  bidsFromStandingOrders,
  companyAccount,
  createWorld,
  dispatchLogOf,
  formCompany,
  indexOpenLoads,
  nextRoundT,
  placeMiles,
  postedOut,
  roundT,
  teamOf,
  cardBreakEvenAt,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The dispatcher's ruleset, the page batch C1: what the engine gives the page for the dispatcher inside the owner's limits.
 * The log records the owner's own bookings (so the month report can set the dispatcher's beside them) and each bid's
 * empty miles (so the page can say a bid went past the owner's own figure); roundT dates a posted move; postedOut reads
 * where a load leaves a truck. None of it changes a rule.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const DAL = net.hubs.findIndex((h) => h.id === "DAL");
type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
const cfgWith = (on: boolean, limits: Limits = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: on, defaultRegionMi: null, ...limits } },
});
const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.1 } };

function world(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  return w;
}
function carrier(w: World, name: string, human: boolean, orders: StandingOrder[]): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "npc", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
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
const laneFrom = (o: number) => net.lanes.find((l) => l.origin === o && l.miles > 200 && l.miles < 500)!;

describe("the log for the page (dispatcher.limits, rule 6)", () => {
  it("on: the owner's own Book now is logged as theirs, priced on the card's break-even where the truck stood", () => {
    const w = world(cfgWith(true));
    const { c, truck } = carrier(w, "Own Freight", true, [BID]);
    const l = load(w, DAL, laneFrom(DAL).dest);
    const be = cardBreakEvenAt(w, truck, l, teamOf(w, c));
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    const e = dispatchLogOf(w, c.id).at(-1)!;
    expect(e).toMatchObject({ kind: "hand", truckId: truck.id, loadId: l.id, rate: l.bookNow });
    expect(e.kind === "hand" && e.breakEven).toBe(be);
    expect(e.kind === "hand" && e.netFd).toBeCloseTo((l.bookNow - be) * l.miles, 9);
  });

  it("off, and for an AI company on, nothing is logged", () => {
    for (const [on, human] of [[false, true], [true, false]] as const) {
      const w = world(cfgWith(on));
      const { c, truck } = carrier(w, "Own Freight", human, [BID]);
      const l = load(w, DAL, laneFrom(DAL).dest);
      expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
      expect(dispatchLogOf(w, c.id)).toEqual([]);
      expect(w.dispatchLog).toBeUndefined();
    }
  });

  it("a dispatcher's bid carries its empty miles to the pickup, the bid's own figure", () => {
    const w = world(cfgWith(true));
    const { c, truck } = carrier(w, "Bid Freight", true, [BID]);
    const l = load(w, DAL, laneFrom(DAL).dest, { ceiling: 30, bookNow: 29 });
    const bids = bidsFromStandingOrders(w, c, indexOpenLoads(w));
    expect(bids).toHaveLength(1);
    const e = dispatchLogOf(w, c.id).find((x) => x.kind === "bid")!;
    expect(e.kind === "bid" && e.dhMi).toBe(bids[0]!.deadheadMi);
    expect(e.kind === "bid" && e.dhMi).toBe(placeMiles(w, truck.place, l.originPlace));
  });
});

describe("roundT: the game minute a board round runs at", () => {
  it("the next round is nextRoundT, each one after it a round's spacing on; a round already run is now", () => {
    const w = world(cfgWith(true));
    w.t += 7 * 60 + 13; // between two rounds
    const hours = [...w.cfg.time.boardRoundHours].sort((a, b) => a - b);
    expect(hours).toEqual([6, 18]);
    const next = nextRoundT(w);
    expect(roundT(w, w.round)).toBe(w.t);
    expect(roundT(w, w.round - 3)).toBe(w.t);
    expect(roundT(w, w.round + 1)).toBe(next);
    expect(roundT(w, w.round + 2)).toBe(next + 12 * 60);
    expect(roundT(w, w.round + 3)).toBe(next + 24 * 60);
    expect(next).toBeGreaterThan(w.t);
    expect(next - w.t).toBeLessThanOrEqual(12 * 60);
  });
});

describe("postedOut: where a load leaves a truck", () => {
  it("the mean book-now of the open loads posted out of a market for a trailer, and their count; none, null", () => {
    const w = world(cfgWith(true));
    const dest = laneFrom(DAL).dest;
    load(w, DAL, dest, { bookNow: 2 });
    load(w, DAL, dest, { bookNow: 3 });
    load(w, DAL, dest, { bookNow: 9, status: "assigned" });
    load(w, DAL, dest, { bookNow: 9, equipment: "reefer" });
    expect(postedOut(w, DAL, "van")).toEqual({ rate: 2.5, loads: 2 });
    expect(postedOut(w, dest, "van")).toEqual({ rate: null, loads: 0 });
  });
});

describe("the log's cap (dispatcher.limits.logCap)", () => {
  it("holds a whole round of a 30-truck fleet: its bids and a pass a truck, and a booking, a notice, a move and a hand booking each", () => {
    const k = withLiveLevers();
    const round = 30 * (k.board.maxBidsPerTruckPerRound + 1) + 30 * 4;
    expect(round).toBeLessThanOrEqual(k.dispatcher.limits.logCap);
    expect(k.dispatcher.limits.logCap).toBe(600);
  });
});

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import { addTruck, applyAction, brokerageLog, companyAccount, createWorld, formCompany, isRoundBoundary, ownBand, ownFloor, partnerOf, stepHour, type Company, type Load, type Truck, type World } from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * brokerage.ownCarrierFloor (Jeff's ruleset of 2026-12-06, 0.26.0): a carrier takes a load its own brokerage posted, by
 * Book now or a sealed bid, only at a pay at or over the lane band's floor (brokerage.ts ownFloor: band[0] × the lane's
 * market rate, not lowered to the load's ceiling), and never a load it passed to that brokerage. Other carriers' bids
 * and bookings on the same load are untouched. Off, every one of them goes through as before.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const cfgWith = (on: boolean): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  brokerage: { ...LIVE.brokerage, enabled: true, ownCarrierFloor: on },
  token: { ...LIVE.token, staking: { ...LIVE.token.staking, enabled: true }, payment: { ...LIVE.token.payment, enabled: true, factoring: { ...LIVE.token.payment.factoring, contract: { ...LIVE.token.payment.factoring.contract, enabled: true } } } },
});
const DAL = net.hubs.findIndex((h) => h.id === "DAL");
const lane = net.lanes.find((l) => l.origin === DAL && l.miles > 300 && l.miles < 600)!;

function carrier(w: World, name: string): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400; // a year's authority, past the posters' vetting
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/** A carrier with its own brokerage, a second carrier with none, both with an idle crewed van at Dallas. */
function setup(on: boolean, seed: number) {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed });
  const { c, truck } = carrier(w, "Owner Freight");
  const capital = w.cfg.token.staking.roles.broker + w.cfg.permits.brokerLicenseRenewalFd + 20_000;
  expect(applyAction(w, c.id, { type: "form_brokerage", name: "Owner Brokerage", capitalFd: capital })).toEqual({ ok: true });
  const b = partnerOf(w, c)!;
  const other = carrier(w, "Other Freight");
  return { w, c, truck, b, d: other.c, dTruck: other.truck };
}

function load(w: World, over: Partial<Load>): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 2.8, bookNow: 2.0,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A load posted on the board by the brokerage, on a lane whose market rate is `market` per mile. */
function brokerLoad(w: World, b: Company, market: number, over: Partial<Load> = {}): Load {
  brokerageLog(w).laneRates[lane.id] = [market, 10];
  b.openBrokerLoads++;
  return load(w, { brokerId: b.id, ...over });
}

/** A direct contract tender to `c`, passed to its brokerage and posted at no margin. */
function passedLoad(w: World, c: Company, b: Company): Load {
  w.contracts.push({ id: w.nextContractId++, carrierId: c.id, origin: lane.origin, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 3, loadsPerWeek: 2, startDay: 0, endDay: 90, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
  const l = load(w, { contractId: w.contracts.at(-1)!.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60, bookNow: 2.6 });
  expect(applyAction(w, c.id, { type: "pass_tender", loadId: l.id })).toEqual({ ok: true });
  expect(applyAction(w, b.id, { type: "post_tender", loadId: l.id, marginPct: 0 })).toEqual({ ok: true });
  expect(l.passedBy).toBe(c.id);
  return l;
}

/** Steps to the next board round, where sealed bids clear. */
function clearRound(w: World): void {
  do stepHour(w);
  while (!isRoundBoundary(w.t, w.cfg));
}

const PASSED = /passed that load/;
const FLOOR = /at least the lane's floor/;

describe("a carrier takes its own brokerage's load at or over the lane's floor (brokerage.ownCarrierFloor)", () => {
  it("is on in the live levers and off in the base config", () => {
    expect(LIVE.brokerage.ownCarrierFloor).toBe(true);
    expect(economyConfig.brokerage.ownCarrierFloor).toBe(false);
  });

  it("on: the floor is band[0] × the lane's market rate", () => {
    const { w, b } = setup(true, 1);
    const l = brokerLoad(w, b, 2.6);
    expect(ownFloor(w, l)).toBeCloseTo(2.6 * w.cfg.brokerage.band[0], 9);
  });

  it("on: the carrier's hand bid under the floor on its brokerage's load is refused; the same bid at the floor is taken and wins the round", () => {
    const { w, c, truck, b } = setup(true, 2);
    const l = brokerLoad(w, b, 2.6);
    const floor = ownFloor(w, l);
    const under = applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: 1.5 });
    expect(under.ok).toBe(false);
    expect(!under.ok && under.reason).toMatch(FLOOR);
    expect(w.manualBids.has(truck.id)).toBe(false);
    expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: floor })).toEqual({ ok: true });
    clearRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.clearedRate).toBeCloseTo(floor, 9);
  });

  it("on: the carrier's Book now under the floor is refused; at a book-now at the floor it books", () => {
    const { w, c, truck, b } = setup(true, 3);
    const l = brokerLoad(w, b, 2.6, { bookNow: 2.0 });
    const r = applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toMatch(FLOOR);
    expect(l.status).toBe("open");
    l.bookNow = ownFloor(w, l);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    expect(l.carrierId).toBe(c.id);
  });

  it("on: the floor reads the lane, not the load's ceiling: a load whose ceiling is under the floor is not the own carrier's to take", () => {
    const { w, c, truck, b, d, dTruck } = setup(true, 4);
    const l = brokerLoad(w, b, 3.0, { ceiling: 2.4, bookNow: 2.4 });
    expect(ownBand(w, l)[0]).toBeCloseTo(2.4, 9); // the band of a tender to the own carrier is lowered to the ceiling
    expect(ownFloor(w, l)).toBeCloseTo(2.55, 9);
    const bid = applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: 2.4 });
    expect(!bid.ok && bid.reason).toMatch(FLOOR);
    const book = applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id });
    expect(!book.ok && book.reason).toMatch(FLOOR);
    expect(applyAction(w, d.id, { type: "book_load", truckId: dTruck.id, loadId: l.id })).toEqual({ ok: true });
    expect(l.carrierId).toBe(d.id);
  });

  it("on: the brokerage's own tender (tenderOwn) keeps its band check and is taken at its pay", () => {
    const { w, c, truck, b } = setup(true, 5);
    const l = brokerLoad(w, b, 3.0, { ceiling: 2.4, bookNow: 2.4 });
    const [lo] = ownBand(w, l);
    expect(applyAction(w, b.id, { type: "tender_own", loadId: l.id, rate: lo })).toEqual({ ok: true });
    expect(applyAction(w, c.id, { type: "accept_tender", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    expect(l.carrierId).toBe(c.id);
    expect(l.clearedRate).toBeCloseTo(lo, 9);
  });

  it("on: a load the carrier passed to its brokerage is refused on Book now and on a bid, at any price", () => {
    const { w, c, truck, b } = setup(true, 6);
    const l = passedLoad(w, c, b);
    l.bookNow = l.ceiling;
    const book = applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id });
    expect(!book.ok && book.reason).toMatch(PASSED);
    const bid = applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: l.ceiling });
    expect(!bid.ok && bid.reason).toMatch(PASSED);
    expect(l.status).toBe("open");
  });

  it("on: another carrier's bid under the floor on the same load is taken and wins, as before", () => {
    const { w, d, dTruck, b } = setup(true, 7);
    const l = brokerLoad(w, b, 2.6);
    expect(applyAction(w, d.id, { type: "place_bid", truckId: dTruck.id, loadId: l.id, rate: 1.5 })).toEqual({ ok: true });
    clearRound(w);
    expect(l.carrierId).toBe(d.id);
    expect(l.clearedRate).toBeCloseTo(1.5, 9);
  });

  it("on: another carrier books the same load now under the floor, and books a load the first carrier passed", () => {
    const { w, c, d, dTruck, b } = setup(true, 8);
    const l = brokerLoad(w, b, 2.6, { bookNow: 2.0 });
    expect(applyAction(w, d.id, { type: "book_load", truckId: dTruck.id, loadId: l.id })).toEqual({ ok: true });
    expect(l.carrierId).toBe(d.id);
    const w2 = setup(true, 9);
    const p = passedLoad(w2.w, w2.c, w2.b);
    expect(applyAction(w2.w, w2.d.id, { type: "book_load", truckId: w2.dTruck.id, loadId: p.id })).toEqual({ ok: true });
    expect(p.carrierId).toBe(w2.d.id);
    expect(w2.c.id).not.toBe(p.carrierId);
    expect(c.id).not.toBe(l.carrierId);
  });

  it("off: the carrier's bid and Book now under the floor and on a load it passed all go through, as before", () => {
    const { w, c, truck, b } = setup(false, 10);
    const l = brokerLoad(w, b, 2.6);
    expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: l.id, rate: 1.5 })).toEqual({ ok: true });
    clearRound(w);
    expect(l.carrierId).toBe(c.id);
    expect(l.clearedRate).toBeCloseTo(1.5, 9);

    const s2 = setup(false, 11);
    const l2 = brokerLoad(s2.w, s2.b, 2.6, { bookNow: 2.0 });
    expect(applyAction(s2.w, s2.c.id, { type: "book_load", truckId: s2.truck.id, loadId: l2.id })).toEqual({ ok: true });

    const s3 = setup(false, 12);
    const p = passedLoad(s3.w, s3.c, s3.b);
    expect(applyAction(s3.w, s3.c.id, { type: "place_bid", truckId: s3.truck.id, loadId: p.id, rate: 0.5 })).toEqual({ ok: true });
    expect(applyAction(s3.w, s3.c.id, { type: "book_load", truckId: s3.truck.id, loadId: p.id })).toEqual({ ok: true });
    expect(p.carrierId).toBe(s3.c.id);
  });

  it("off: a ten-day world with the bots' own brokerages is byte-identical with the key absent", () => {
    const off = cfgWith(false);
    const { ownCarrierFloor: _x, ...brokerage } = off.brokerage;
    const digest = (cfg: EconomyConfig): string => {
      const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_206 });
      populate(w, { freeOwnerOperators: 40, fleets: 12, brokers: 6 });
      for (const c of w.companies) if (c.strategy.startsWith("fleet:")) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 150_000, "test"); // room to form a brokerage
      for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
      expect(w.companies.some((c) => c.role === "broker" && c.partnerId !== undefined)).toBe(true);
      const s = JSON.stringify({ t: w.t, next: w.nextLoadId, supply: w.ledger.supply(), books: w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]), days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, log: w.brokerageLog });
      return createHash("sha256").update(s).digest("hex").slice(0, 16);
    };
    expect(digest({ ...off, brokerage } as unknown as EconomyConfig)).toBe(digest(off));
  }, 240_000);
});

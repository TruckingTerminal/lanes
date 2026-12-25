import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { applyAction, brokerageLog, clearSkipsPrices, companyAccount, createWorld, formCompany, laneRate, noteClear, onAssign, playerPosted, samePerson, type Company, type Load, type World } from "../src/index.js";

/**
 * brokerage.laneRateSkipsPlayerLoads: the lane's and the origin market's trailing cleared rates (brokerage.ts laneRate)
 * take no clear on a load a person's brokerage posted (playerPosted), whoever hauls it; a clear on any other load joins
 * them as before. Off, every clear joins them but one between a person's own two companies. The lane's and the market's
 * clearing rates "clears near" reads (freight.ts noteClear) take neither a clear on such a load nor one between a
 * person's own two companies (clearSkipsPrices); their timing shares (clearsWhen) take every clear. And laneRate, with
 * no lane or market rate to read, gives the load's own reference (its hot premium in it) in place of its ceiling.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");

const cfgWith = (on: boolean): EconomyConfig =>
  applyLevers(LIVE, { "brokerage.laneRateSkipsPlayerLoads": on, "breakdowns.per1000MiNew": 0, "token.payment.factoring.contract.enabled": false });

function company(w: World, name: string, role: "carrier" | "broker", human: boolean): Company {
  const c = formCompany(w, { name, role, homeHubId: "DAL", strategy: "test", orders: [], freePath: role === "carrier", human });
  c.orders = [];
  c.firstHandBidDay = 0;
  c.minBrokerCredit = 0;
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  return c;
}

/** A Dallas to Houston van load posted by `brokerId` (null: a shipper's own), open, Book now 3.2 a mile. */
function load(w: World, brokerId: number | null): Load {
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: DAL, dest: HOU, miles: lane.miles, equipment: "van",
    brokerId, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 4, spotShipperRate: 4, refRate: 2.5, ceiling: 3.5, bookNow: 3.2,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[HOU]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}

function world(on: boolean): World {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 6 });
  w.loads.clear();
  return w;
}

/** The lane's and the market's clearing rates "clears near" reads, and their timing shares, for `l`. */
const near = (w: World, l: Load) => JSON.stringify([w.clears?.lane[`${l.laneId}:${l.equipment}`] ?? null, w.clears?.hub[`${l.origin}:${l.equipment}`] ?? null]);
const when = (w: World, l: Load) => JSON.stringify([w.clearsWhen?.lane[`${l.laneId}:${l.equipment}`] ?? null, w.clearsWhen?.hub[`${l.origin}:${l.equipment}`] ?? null]);

const tables = (w: World, l: Load) => {
  const log = brokerageLog(w);
  return JSON.stringify([log.laneRates[String(l.laneId)] ?? null, log.hubRates[`${l.origin}:${l.equipment}`] ?? null]);
};

describe("brokerage.laneRateSkipsPlayerLoads", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.brokerage.laneRateSkipsPlayerLoads ?? false).toBe(false);
    expect(withLiveLevers().brokerage.laneRateSkipsPlayerLoads).toBe(true);
    expect(LIVE.brokerage.laneRateSkipsPlayerLoads).toBe(false);
    expect(cfgWith(true).brokerage.laneRateSkipsPlayerLoads).toBe(true);
  });

  it("a clear on a load a person's brokerage posted: on, the lane's and the market's rates do not take it; off, they do", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "Brokerage", "broker", true);
      const carrier = company(w, "Bot Carrier", "carrier", false);
      const l = load(w, broker.id);
      expect(playerPosted(w, l)).toBe(true);
      const before = tables(w, l);
      onAssign(w, l, carrier.id, 2.9);
      expect(tables(w, l) === before).toBe(on);
    }
  });

  it("a clear on an AI broker's load or a shipper's own joins them, on or off", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "AI Broker", "broker", false);
      const carrier = company(w, "Carrier", "carrier", true);
      for (const l of [load(w, broker.id), load(w, null)]) {
        expect(playerPosted(w, l)).toBe(false);
        const before = tables(w, l);
        onAssign(w, l, carrier.id, 2.9);
        expect(tables(w, l)).not.toBe(before);
      }
    }
  });

  it("noteClear on a load a person's brokerage posted: on, the clearing rates do not take it and the timing shares do; off, both take it", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "Brokerage", "broker", true);
      const carrier = company(w, "Bot Carrier", "carrier", false);
      const l = load(w, broker.id);
      expect(clearSkipsPrices(w, l, carrier.id)).toBe(on);
      const before = near(w, l);
      const whenBefore = when(w, l);
      noteClear(w, l, 2.9, carrier.id);
      expect(near(w, l) === before).toBe(on);
      expect(when(w, l)).not.toBe(whenBefore);
    }
  });

  it("noteClear between a person's own two companies (no person's brokerage): on, the clearing rates do not take it; off, they do", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "Own Brokerage", "broker", false);
      const carrier = company(w, "Own Carrier", "carrier", false);
      broker.partnerId = carrier.id;
      carrier.partnerId = broker.id;
      const l = load(w, broker.id);
      expect(playerPosted(w, l)).toBe(false);
      expect(samePerson(w, broker.id, carrier.id)).toBe(true);
      expect(clearSkipsPrices(w, l, carrier.id)).toBe(on);
      const before = near(w, l);
      const whenBefore = when(w, l);
      noteClear(w, l, 2.9, carrier.id);
      expect(near(w, l) === before).toBe(on);
      expect(when(w, l)).not.toBe(whenBefore);
      // Another carrier hauling the same broker's load: the rates take it, on or off.
      const other = company(w, "Other Carrier", "carrier", false);
      const l2 = load(w, broker.id);
      expect(clearSkipsPrices(w, l2, other.id)).toBe(false);
      const before2 = near(w, l2);
      noteClear(w, l2, 2.7, other.id);
      expect(near(w, l2)).not.toBe(before2);
    }
  });

  it("noteClear on an AI broker's load or a shipper's own: the clearing rates take it, on or off", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "AI Broker", "broker", false);
      const carrier = company(w, "Carrier", "carrier", true);
      for (const l of [load(w, broker.id), load(w, null)]) {
        expect(clearSkipsPrices(w, l, carrier.id)).toBe(false);
        const before = near(w, l);
        noteClear(w, l, 2.9, carrier.id);
        expect(near(w, l)).not.toBe(before);
      }
    }
  });

  it("laneRate with no lane or market rate: on, the load's own reference with its hot premium; off, its ceiling", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "Brokerage", "broker", true);
      const l = load(w, broker.id);
      expect(laneRate(w, l)).toBe(on ? 2.5 : 3.5);
      l.hot = 1.2;
      l.ceiling = 3.5 * 1.2;
      expect(laneRate(w, l)).toBeCloseTo(on ? 2.5 * 1.2 : 3.5 * 1.2, 12);
      brokerageLog(w).hubRates[`${l.origin}:${l.equipment}`] = [2.2, 10];
      expect(laneRate(w, l)).toBe(2.2);
    }
  });

  it("a person's carrier booking the load by hand: on, the lane's rate stays; off, it moves toward the clear", () => {
    for (const on of [false, true]) {
      const w = world(on);
      const broker = company(w, "Brokerage", "broker", true);
      const carrier = company(w, "Carrier", "carrier", true);
      const l = load(w, broker.id);
      brokerageLog(w).laneRates[String(l.laneId)] = [2.0, 10];
      expect(laneRate(w, l)).toBe(2.0);
      const truck = w.trucksByCompany.get(carrier.id)![0]!;
      const before = near(w, l);
      expect(applyAction(w, carrier.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
      if (on) expect(laneRate(w, l)).toBe(2.0);
      else expect(laneRate(w, l)).toBeGreaterThan(2.0);
      expect(near(w, l) === before).toBe(on); // the booking's clear (board.ts assign) reaches noteClear with the carrier
    }
  });
});

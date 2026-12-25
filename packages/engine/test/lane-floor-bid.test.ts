import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  bidsFromStandingOrders,
  brokerageLog,
  cardBreakEvenAt,
  cashBreakEven,
  cashFloorOn,
  centUp,
  companyAccount,
  createWorld,
  dispatcherWouldBid,
  dispatchLogOf,
  formCompany,
  fuelPrice,
  indexOpenLoads,
  ownFloor,
  ownLoadBlock,
  runBoardRound,
  setRuleTap,
  teamOf,
  type Company,
  type Load,
  type RuleTouch,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles } from "../src/world.js";

/**
 * brokerage.bidAtLaneFloor: where a dispatcher's ask on a load another person's brokerage posted (or its own brokerage's)
 * falls under the lane's floor (brokerage.ts ownFloor, which ownLoadBlock holds a person's carrier and a test world's
 * stand-in to), and the most a bid may be is at or over that floor rounded up to the cent, the dispatcher bids that figure
 * in place of passing the load. Off: it passes the load ("ownFloor"), as before.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;

const BASE: EconomyConfig = applyLevers(LIVE, {
  "breakdowns.per1000MiNew": 0,
  "labor.dispatcher.noise": [0, 0],
  "dispatcher.limits.cashFloor.enabled": true,
  "population.humansOnly.standInCashFloor": true,
  "brokerage.playerCarrierFloor": true,
  // The test's brokerage posts no bond: the AP cap (a broker's load clears only within what its bond covers) is set aside.
  "token.payment.factoring.contract.enabled": false,
});
const cfgWith = (on: boolean, more: Record<string, unknown> = {}) => applyLevers(BASE, { "brokerage.bidAtLaneFloor": on, ...more });

const ORDERS = (): StandingOrder[] => [
  { kind: "homeTime", afterDays: 21, restDays: 5 },
  { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } },
  { kind: "floor", breakEvenPlusPct: 0 },
];

/** A world with no loads, its clock at a round's minute (day 2, 06:00). */
function world(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  w.t = 2 * DAY + 6 * HOUR;
  return w;
}

/** A one-truck carrier at Dallas, a person's or a test world's stand-in, its owner at the wheel of an owned van idle 30 hours (on the cash basis). */
function carrier(w: World, who: "person" | "standIn" | "bot"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Carrier ${who}`, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: who === "person" });
  if (who === "standIn") c.standIn = true;
  c.orders = ORDERS();
  c.firstHandBidDay = 0;
  c.minBrokerCredit = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  expect(w.staff[truck.driverId - 1]?.owner).toBe(true);
  truck.place = truck.targetPlace = PLACE_OF_HUB[DAL]!;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - 30 * HOUR;
  return { c, truck };
}

/** A person's brokerage posting a Dallas to Houston van load, open, no window, its lane's market rate set to `laneRate` from ten clears. */
function brokered(w: World, laneRate: number): Load {
  const b = formCompany(w, { name: "Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  const fromPlace = PLACE_OF_HUB[DAL]!;
  const toPlace = PLACE_OF_HUB[HOU]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: DAL, dest: HOU, miles, equipment: "van",
    brokerId: b.id, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  brokerageLog(w).laneRates[lane.id] = [laneRate, 10];
  return l;
}

/**
 * A carrier and a person's brokerage's load whose lane floor is `over` a mile over the load's cash cost for the truck (or
 * with `anchor` "card", over its card break-even), its ceiling `room` over the lane floor and its Book now at the cash cost
 * (so the ask, on the cash basis, falls under the floor).
 */
function setUp(on: boolean, who: "person" | "standIn" | "bot", over = 0.6, room = 0.5, more: Record<string, unknown> = {}, anchor: "cash" | "card" = "cash") {
  const w = world(cfgWith(on, more));
  const { c, truck } = carrier(w, who);
  const L = brokered(w, 1);
  const cash = cashBreakEven(w, truck, L, 0, 0);
  const base = anchor === "cash" ? cash : cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
  brokerageLog(w).laneRates[L.laneId] = [(base + over) / w.cfg.brokerage.band[0], 10];
  const floor = ownFloor(w, L);
  L.ceiling = floor + room;
  L.bookNow = cash;
  return { w, c, truck, L, cash, floor };
}

const bidOn = (w: World, c: Company, L: Load) => bidsFromStandingOrders(w, c, indexOpenLoads(w)).find((b) => b.loadId === L.id) ?? null;

describe("brokerage.bidAtLaneFloor: the setting", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.brokerage.bidAtLaneFloor ?? false).toBe(false);
    expect(withLiveLevers().brokerage.bidAtLaneFloor).toBe(true);
    expect(LIVE.brokerage.bidAtLaneFloor).toBe(false);
    expect(applyLevers(LIVE, { "brokerage.bidAtLaneFloor": true }).brokerage.bidAtLaneFloor).toBe(true);
  });
});

describe("brokerage.bidAtLaneFloor: a person's company's dispatcher, or a test world's stand-in's, its ask under the floor of a load the lane's floor holds it to", () => {
  for (const who of ["person", "standIn"] as const) {
    it(`${who}: off, the load is passed ("ownFloor"); on, the dispatcher bids the floor rounded up to the cent and wins the round at it`, () => {
      for (const on of [false, true]) {
        const { w, c, truck, L, cash, floor } = setUp(on, who);
        expect(cashFloorOn(w, c, truck)).toBe(true);
        expect(ownLoadBlock(w, c, L, cash)).not.toBeNull();
        expect(ownLoadBlock(w, c, L, centUp(floor))).toBeNull();
        const bid = bidOn(w, c, L);
        expect(bid !== null).toBe(on);
        if (bid) expect(bid.rate).toBe(centUp(floor));
        if (who === "person") {
          const ans = dispatcherWouldBid(w, c, truck, w.t)!;
          if (on) expect(ans.bids).toMatchObject([{ loadId: L.id, rate: centUp(floor), laneFloor: true }]);
          else expect(ans.wont.get(L.id)).toEqual({ kind: "ownFloor" });
        }
        const told: RuleTouch[] = [];
        setRuleTap(w, (r) => told.push(r));
        runBoardRound(w);
        expect(L.truckId === truck.id).toBe(on);
        // The world's tap (setRuleTap) is told the bid placed at the floor.
        expect(told.filter((r) => r.rule === "laneFloorBid").map((r) => [r.companyId, r.truckId, r.loadId])).toEqual(on ? [[c.id, truck.id, L.id]] : []);
        if (on) {
          expect(L.clearedRate).toBe(centUp(floor));
          expect(L.clearedRate).toBeGreaterThanOrEqual(floor - 1e-9);
          if (who === "person") expect(dispatchLogOf(w, c.id).find((e) => e.kind === "bid" && e.loadId === L.id)).toMatchObject({ laneFloor: true });
        } else if (who === "person") {
          expect(dispatchLogOf(w, c.id).some((e) => e.kind === "bid" && e.loadId === L.id)).toBe(false);
        }
      }
    });
  }

  it("off the cash basis (its ask on the card's break-even) the same: off, the load is passed; on, it bids the floor rounded up to the cent", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, floor } = setUp(on, "person", 0.3, 0.5, {}, "card");
      truck.idleSinceT = w.t;
      expect(cashFloorOn(w, c, truck)).toBe(false);
      const ans = dispatcherWouldBid(w, c, truck, w.t)!;
      if (on) expect(ans.bids).toMatchObject([{ loadId: L.id, rate: centUp(floor), laneFloor: true }]);
      else expect(ans.wont.get(L.id)).toEqual({ kind: "ownFloor" });
      expect(bidOn(w, c, L)?.rate ?? null).toBe(on ? centUp(floor) : null);
    }
  });

  it("the carrier's own brokerage's load (brokerage.ownCarrierFloor): a person's carrier bids the floor with it on; an AI carrier with a brokerage of its own passes it, on or off", () => {
    for (const who of ["person", "bot"] as const) {
      for (const on of [false, true]) {
        const { w, c, L, floor } = setUp(on, who, 0.3, 0.5, { "brokerage.ownCarrierFloor": true, "brokerage.playerCarrierFloor": false }, "card");
        const b = w.companies[L.brokerId! - 1]!;
        b.human = who === "person";
        b.partnerId = c.id;
        c.partnerId = b.id;
        expect(ownLoadBlock(w, c, L, floor - 0.1)).not.toBeNull();
        expect(ownLoadBlock(w, c, L, centUp(floor))).toBeNull();
        expect(bidOn(w, c, L)?.rate ?? null).toBe(on && who === "person" ? centUp(floor) : null);
      }
    }
  });

  it("a ceiling under the floor rounded up: no bid, on or off", () => {
    for (const on of [false, true]) {
      const { w, c, L, floor } = setUp(on, "person", 0.6, 0);
      L.ceiling = centUp(floor) - 0.005;
      expect(bidOn(w, c, L)).toBeNull();
    }
  });

  it("an ask over the floor bids as before, on or off", () => {
    const off = setUp(false, "person", -0.3, 1);
    expect(off.floor).toBeLessThan(off.cash);
    const on = setUp(true, "person", -0.3, 1);
    expect(bidOn(on.w, on.c, on.L)!.rate).toBe(bidOn(off.w, off.c, off.L)!.rate);
  });

  it("an AI carrier that is no stand-in is not held to the floor on a person's brokerage's load and bids as before with it on", () => {
    const off = setUp(false, "bot", 0.3, 0.5, {}, "card");
    const on = setUp(true, "bot", 0.3, 0.5, {}, "card");
    expect(bidOn(on.w, on.c, on.L)!.rate).toBeLessThan(on.floor);
    expect(ownLoadBlock(on.w, on.c, on.L, on.cash)).toBeNull();
    expect(bidOn(on.w, on.c, on.L)!.rate).toBe(bidOn(off.w, off.c, off.L)!.rate);
  });

  it("a load the carrier passed to its brokerage never comes back, at the floor either", () => {
    const { w, c, L } = setUp(true, "person", 0.6, 0.5, { "brokerage.ownCarrierFloor": true });
    L.passedBy = c.id;
    expect(bidOn(w, c, L)).toBeNull();
  });
});

describe("brokerage.bidAtLaneFloor: the backhaul rule's bid", () => {
  it("a stand-in's bid by the rule under the floor is raised to it where the ceiling allows; off, the load is passed", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, floor } = setUp(on, "standIn", 0.3, 0.5, { "dispatcher.backhaul.enabled": true }, "card");
      // Dallas slow for vans and Houston quick: the load saves the truck waiting. The ordinary floor over the ceiling.
      for (let i = 0; i < net.hubs.length; i++) w.reloadIndex[i * 3] = 1;
      w.reloadMean[0] = 1;
      w.reloadIndex[DAL * 3] = 0.3;
      w.reloadIndex[HOU * 3] = 2;
      c.orders = ORDERS().map((o) => (o.kind === "floor" ? { ...o, breakEvenPlusPct: 3 } : o));
      truck.idleSinceT = w.t; // off the cash basis: the rule prices it
      const bid = bidOn(w, c, L);
      expect(bid !== null).toBe(on);
      if (bid) {
        expect(bid.backhaul).toBeDefined();
        expect(bid.rate).toBe(centUp(floor));
        expect(bid.backhaul!.cashFd).toBeGreaterThan(-1e9);
      }
    }
  });
});

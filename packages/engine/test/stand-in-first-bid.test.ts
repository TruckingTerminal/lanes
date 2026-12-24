import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { botState, populate, ruleBotHook } from "@lanes/agents";
import {
  applyAction,
  backhaulFloorOf,
  formCompany,
  ownFloor,
  ownLoadBlock,
  cardBreakEvenAt,
  createWorld,
  dayOf,
  desperation,
  expectedWaitDays,
  floorRate,
  fuelPrice,
  ordersWaitForHand,
  runBoardRound,
  setBackhaulTap,
  teamOf,
  type BackhaulTaken,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles } from "../src/world.js";

/**
 * population.humansOnly.firstBidEases: a test world's stand-in prices its first bid by hand on the floor its dispatcher
 * would use for the truck, eased with the truck's hours without a load, and takes the backhaul rule's load where
 * dispatcher.backhaul is on; off, and for the game's own bots, it bids only over its break-even.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const BASE: EconomyConfig = applyLevers(LIVE, {
  "breakdowns.per1000MiNew": 0,
  "labor.dispatcher.noise": [0, 0], // the dispatcher reads its break-even without noise, so the test knows the figure
  "population.humansOnly.standIns": 1,
  "population.humansOnly.standInsPerMonth": 0,
});
const net = buildNetwork(hubs, BASE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = BASE.time.gameMinutesPerDay;
const HOUR = 60;

/** The van reload index at a hub, the national mean held at 1. */
function setIndex(w: World, hub: number, v: number): void {
  w.reloadIndex[hub * 3] = v;
  w.reloadMean[0] = 1;
}

/**
 * A world with one owner-operator of the game at Dallas (a stand-in where `standIn`), its board empty, its clock at day
 * 3, 10:00; its truck idle at home `idleFor` minutes; Dallas slow for vans, Houston a market with no wait.
 */
function setUp(more: Record<string, unknown>, standIn: boolean, idleFor: number) {
  const cfg = applyLevers(BASE, { "population.humansOnly.enabled": standIn, ...more });
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  populate(w, { freeOwnerOperators: 1, fleets: 0, brokers: 0, homes: ["DAL"], standIns: standIn });
  w.loads.clear();
  w.t = 3 * DAY + 10 * HOUR;
  for (let i = 0; i < net.hubs.length; i++) setIndex(w, i, 1);
  setIndex(w, DAL, 0.3);
  setIndex(w, HOU, 2);
  const c = w.companies[0]!;
  c.authority.status = "active";
  const truck = w.trucksByCompany.get(c.id)![0]!;
  expect(truck.hub).toBe(DAL);
  expect(truck.status).toBe("idle");
  truck.idleSinceT = w.t - idleFor;
  expect(ordersWaitForHand(w, c)).toBe(true);
  const marked = botState(w).profiles.some(([, p]) => (p as { standIn?: boolean }).standIn === true);
  expect(marked).toBe(standIn);
  return { w, c, truck };
}

/** An open van load Dallas to Houston, ceiling and Book now at `rate` a mile. */
function load(w: World, rate: number): Load {
  const fromPlace = PLACE_OF_HUB[DAL]!;
  const toPlace = PLACE_OF_HUB[HOU]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: DAL, dest: HOU, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: rate, bookNow: rate,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}

const floorOf = (c: Company) => c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
/** The truck's card break-even on a load (the dispatcher's read, its noise off). */
const cardOf = (w: World, c: Company, truck: Truck, L: Load) => cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
/** The day's bots' turn, as the day's end runs it; the stand-in's hand bid, if any. */
function botsTurn(w: World, truck: Truck) {
  ruleBotHook(w, dayOf(w.t, w.cfg));
  return w.manualBids.get(truck.id) ?? null;
}

describe("population.humansOnly.firstBidEases: a stand-in's first booking", () => {
  it("is off in the base config, and can be set by its path", () => {
    expect(economyConfig.population.humansOnly.firstBidEases).toBe(false);
    expect(applyLevers(LIVE, { "population.humansOnly.firstBidEases": true }).population.humansOnly.firstBidEases).toBe(true);
  });

  it("eases with the truck's hours without a load as its dispatcher's floor would; off, only over its break-even", () => {
    for (const on of [false, true]) {
      for (const idle of [0, 30 * HOUR]) {
        const { w, c, truck } = setUp({ "population.humansOnly.firstBidEases": on }, true, idle);
        const L = load(w, 1);
        const be = cardOf(w, c, truck, L);
        const d = desperation(w, c, truck);
        expect(d).toBe(idle === 0 ? 0 : w.cfg.bookNow.desperation.atHomeMult); // at home: half
        const eased = floorRate(w, L, be, floorOf(c), d);
        const plain = floorRate(w, L, be, floorOf(c), 0);
        if (idle > 0) expect(eased).toBeLessThan(be);
        // Priced between the eased floor and break-even (and under the floor with no hours on the clock).
        const price = idle === 0 ? (be + plain) / 2 - 0.2 : (eased + be) / 2;
        L.ceiling = L.bookNow = price;
        expect(price).toBeLessThan(plain);
        const bid = botsTurn(w, truck);
        const bids = on && idle > 0;
        expect(bid?.loadId === L.id).toBe(bids);
        if (bid) {
          expect(bid.rate).toBeGreaterThanOrEqual(eased - 1e-9);
          expect(bid.rate).toBeLessThanOrEqual(L.ceiling + 1e-9);
        }
      }
    }
  });

  it("with the backhaul rule on, takes a load under its floor that saves it waiting, at the ceiling and not under the rule's least", () => {
    for (const on of [false, true]) {
      const { w, c, truck } = setUp({ "population.humansOnly.firstBidEases": on, "dispatcher.backhaul.enabled": true }, true, 0);
      expect(expectedWaitDays(w, HOU, "van", c)).toBeLessThan(expectedWaitDays(w, DAL, "van", c));
      const L = load(w, 1);
      const be = cardOf(w, c, truck, L);
      const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
      expect(bh).not.toBeNull();
      L.ceiling = L.bookNow = Math.max(bh.floorRate, 0.5 * be) + 0.05;
      expect(L.ceiling).toBeLessThan(be);
      const bid = botsTurn(w, truck);
      expect(bid?.loadId === L.id).toBe(on);
      if (bid) {
        expect(bid.rate).toBeGreaterThanOrEqual(bh.floorRate - 1e-9);
        expect(bid.rate).toBeLessThanOrEqual(L.ceiling + 1e-9);
      }
    }
    // A load that saves no waiting: none, either way.
    const { w, truck } = setUp({ "population.humansOnly.firstBidEases": true, "dispatcher.backhaul.enabled": true }, true, 0);
    setIndex(w, HOU, 0.3);
    const L = load(w, 1);
    L.ceiling = L.bookNow = 0.6 * cardOf(w, w.companies[0]!, truck, L);
    expect(botsTurn(w, truck)).toBeNull();
  });

  it("its first bid by the rule carries the rule's mark, and winning it starts the truck's run as a dispatcher's bid does", () => {
    for (const under of [true, false]) {
      const { w, c, truck } = setUp({ "population.humansOnly.firstBidEases": true, "dispatcher.backhaul.enabled": true }, true, 0);
      const L = load(w, 1);
      const be = cardOf(w, c, truck, L);
      const bh = backhaulFloorOf(w, c, truck, L, 0, 0)!;
      // Under the floor, a load the rule takes; over break-even, an ordinary one.
      L.ceiling = L.bookNow = under ? Math.max(bh.floorRate, 0.5 * be) + 0.05 : be + 0.3;
      const bid = botsTurn(w, truck)!;
      expect(bid.loadId).toBe(L.id);
      expect(bid.backhaul !== undefined).toBe(under);
      if (bid.backhaul) {
        expect(bid.backhaul).toMatchObject({ least: Math.min(bh.floorRate, bid.backhaul.ordinary), hereHub: DAL, savedDays: bh.savedDays });
        expect(bid.rate).toBeGreaterThanOrEqual(bid.backhaul.least - 1e-9);
      }
      const rows: BackhaulTaken[] = [];
      setBackhaulTap(w, (r) => rows.push(r));
      runBoardRound(w);
      expect(L.truckId).toBe(truck.id);
      expect(rows.map((r) => r.loadId)).toEqual(under ? [L.id] : []);
      expect(truck.backhaulRun).toEqual(under ? { hubs: [DAL, HOU], waitDays: rows[0]!.waitThereDays } : undefined);
    }
  });

  it("the game's own bots (no stand-in mark) bid as before with the switch on", () => {
    const { w, c, truck } = setUp({ "population.humansOnly.firstBidEases": true }, false, 30 * HOUR);
    const L = load(w, 1);
    const be = cardOf(w, c, truck, L);
    const eased = floorRate(w, L, be, floorOf(c), desperation(w, c, truck));
    L.ceiling = L.bookNow = (eased + be) / 2;
    expect(botsTurn(w, truck)).toBeNull();
  });
});

describe("brokerage.playerCarrierFloor: a test world's stand-in on a load a person's brokerage posted", () => {
  /** A person's brokerage (or an AI broker's, `human` false) posting the Dallas to Houston load at `rate` a mile. */
  function brokered(w: World, rate: number, human = true): Load {
    const b = formCompany(w, { name: "Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
    const L = load(w, rate);
    L.brokerId = b.id;
    return L;
  }

  it("holds a stand-in to the lane's floor as it holds a person's carrier; the game's own bots are not held", () => {
    for (const standIn of [true, false]) {
      const { w, c, truck } = setUp({ "brokerage.playerCarrierFloor": true }, standIn, 0);
      expect(c.standIn === true).toBe(standIn);
      const L = brokered(w, 2);
      const floor = ownFloor(w, L);
      expect(floor).toBeLessThan(L.ceiling);
      expect(ownLoadBlock(w, c, L, floor - 0.1) !== null).toBe(standIn);
      expect(ownLoadBlock(w, c, L, floor)).toBeNull();
      // Its hand bid under the floor is refused by the order itself; at the floor it is taken.
      expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: L.id, rate: floor - 0.1 }).ok).toBe(!standIn);
      expect(applyAction(w, c.id, { type: "place_bid", truckId: truck.id, loadId: L.id, rate: floor }).ok).toBe(true);
      // A load an AI broker posted: not held.
      const ai = brokered(w, 2, false);
      expect(ownLoadBlock(w, c, ai, 0.1)).toBeNull();
      // Off: nobody held.
      const off = setUp({ "brokerage.playerCarrierFloor": false }, standIn, 0);
      expect(ownLoadBlock(off.w, off.c, brokered(off.w, 2), 0.1)).toBeNull();
    }
  });
});


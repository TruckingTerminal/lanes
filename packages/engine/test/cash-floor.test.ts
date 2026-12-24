import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  breakEvenCosts,
  cardBreakEvenAt,
  cashBreakEven,
  cashCostsFd,
  cashFloorOn,
  companyAccount,
  createWorld,
  dispatcherFloorBasis,
  dispatcherWouldBid,
  formCompany,
  fuelPrice,
  grossKept,
  loadCash,
  newStaff,
  pricedAt,
  runBoardRound,
  sitsAtRoundInHand,
  stepHour,
  teamOf,
  truckFloor,
  wagesFor,
  whySits,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * dispatcher.limits.cashFloor: a truck its owner drives, once it has had no load for bookNow.desperation.idleHours,
 * prices on the load's cash cost (standingOrders.ts cashBreakEven) in place of the card's break-even, which counts the
 * owner's own pay; back on the card's once it takes a load. Hired drivers' trucks and AI companies' trucks are unchanged.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;

const BASE: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const cfgWith = (on: boolean, more: Record<string, unknown> = {}) => applyLevers(BASE, { "dispatcher.limits.cashFloor.enabled": on, ...more });
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0 };
const BIDS: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } };
const ORDERS = [HOME, BIDS, FLOOR];

/** A world with no loads, its clock at a round's minute (day 2, 06:00). */
function world(cfg: EconomyConfig): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  w.t = 2 * DAY + 6 * HOUR;
  return w;
}

/** An owned van at Dallas, idle `idleFor` minutes, driven by the owner (`owner`) or a hired driver. */
function truckFor(w: World, c: Company, idleFor: number, owner: boolean): Truck {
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
  truck.place = truck.targetPlace = DALLAS;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - idleFor;
  return truck;
}

function company(w: World, human: boolean): Company {
  const c = formCompany(w, { name: human ? "Mine" : "Bot", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = ORDERS;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  return c;
}

/** A van load from Dallas to Houston, open, no window, posted for the round about to run. */
function load(w: World, over: Partial<Load> = {}): Load {
  const fromPlace = PLACE_OF_HUB[DAL]!;
  const toPlace = PLACE_OF_HUB[HOU]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: DAL, dest: HOU, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/**
 * A person's company with one van at Dallas, its owner at the wheel (or a hired driver), idle `idleFor`; one load whose
 * ceiling and Book now sit halfway between the floor on the load's cash cost and the floor on the card's break-even.
 */
function setUp(on: boolean, idleFor: number, owner = true, more: Record<string, unknown> = {}) {
  const w = world(cfgWith(on, more));
  const c = company(w, true);
  const truck = truckFor(w, c, idleFor, owner);
  const L = load(w);
  const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
  const cash = cashBreakEven(w, truck, L, 0, 0);
  L.ceiling = L.bookNow = (card + cash) / 2;
  return { w, c, truck, L, card, cash };
}

const bidsOn = (w: World, c: Company, t: Truck, L: Load) => dispatcherWouldBid(w, c, t, w.t)?.bids.some((b) => b.loadId === L.id) ?? false;

describe("dispatcher.limits.cashFloor: the switch", () => {
  it("is off in the base config and on in the live levers since 2026-12-23; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.cashFloor?.enabled).toBe(false);
    expect(withLiveLevers().dispatcher.limits.cashFloor?.enabled).toBe(true);
    expect(LIVE.dispatcher.limits.cashFloor?.enabled).toBe(false);
    expect(applyLevers(LIVE, { "dispatcher.limits.cashFloor.enabled": true }).dispatcher.limits.cashFloor?.enabled).toBe(true);
  });
});

describe("dispatcher.limits.cashFloor: the load's cash cost", () => {
  it("cashCostsFd leaves out the owner's own pay and nothing else the card counts for the trip; a hired driver's pay stays in", () => {
    const { w, truck, L } = setUp(true, 30 * HOUR);
    const fuel = fuelPrice(w);
    const wages = wagesFor(w.cfg, truck, L.miles);
    const cash = cashCostsFd(w, truck, L, 0, 0, fuel);
    // The card's costs with no reload run: the owner's pay is the one part the cash cost leaves out here.
    const card = breakEvenCosts(w.cfg, truck, fuel, L.miles, 0, 0);
    expect(wages).toBeGreaterThan(0);
    expect(cash).toBeLessThan(card - wages * 0.8);
    const hired = setUp(true, 30 * HOUR, false);
    const hiredWages = wagesFor(hired.w.cfg, hired.truck, hired.L.miles);
    expect(cashCostsFd(hired.w, hired.truck, hired.L, 0, 0, fuelPrice(hired.w)) - cashCostsFd(w, truck, L, 0, 0, fuel)).toBeCloseTo(hiredWages, 6);
  });

  it("cashBreakEven is the cost over the pay the company keeps; loadCash adds nothing at it and the pay kept over it above it", () => {
    const { w, truck, L, cash } = setUp(true, 30 * HOUR);
    const costs = cashCostsFd(w, truck, L, 0, 0);
    expect(cash).toBeCloseTo(costs / (L.miles * grossKept(w.cfg, truck)), 9);
    const at = loadCash(w, truck, L, cash, 0, 0);
    expect(at.breakEven).toBeCloseTo(cash, 9);
    expect(at.costsFd).toBeCloseTo(costs, 6);
    expect(at.addsFd).toBeCloseTo(0, 4);
    const over = loadCash(w, truck, L, cash + 0.5);
    expect(over.addsFd).toBeCloseTo(pricedAt(w, truck, cash + 0.5, cash, L.miles, L).profitFd, 6);
    expect(over.addsFd).toBeGreaterThan(0);
  });
});

describe("dispatcher.limits.cashFloor: which floor the dispatcher is on (dispatcherFloorBasis)", () => {
  it("off with the switch off; on, waiting under a day and on the cash basis once the owner's truck has had no load for idleHours", () => {
    const off = setUp(false, 30 * HOUR);
    expect(dispatcherFloorBasis(off.w, off.c, off.truck)).toMatchObject({ basis: "breakEven", why: "off" });
    expect(cashFloorOn(off.w, off.c, off.truck)).toBe(false);
    const idleHours = BASE.bookNow.desperation.idleHours;
    const early = setUp(true, (idleHours - 1) * HOUR);
    expect(dispatcherFloorBasis(early.w, early.c, early.truck)).toEqual({ basis: "breakEven", why: "waiting", hours: idleHours - 1, afterHours: idleHours });
    const sat = setUp(true, (idleHours + 6) * HOUR);
    expect(dispatcherFloorBasis(sat.w, sat.c, sat.truck)).toEqual({ basis: "cash", why: "sat", hours: idleHours + 6, afterHours: idleHours });
    expect(cashFloorOn(sat.w, sat.c, sat.truck)).toBe(true);
  });

  it("a hired driver's truck, a truck whose owner's pay leaves the company and an AI company's truck stay on the card's", () => {
    const hired = setUp(true, 40 * HOUR, false);
    expect(dispatcherFloorBasis(hired.w, hired.c, hired.truck)).toMatchObject({ basis: "breakEven", why: "hired" });
    const leaves = setUp(true, 40 * HOUR, true, { "labor.owner.drawStays": false });
    expect(dispatcherFloorBasis(leaves.w, leaves.c, leaves.truck)).toMatchObject({ basis: "breakEven", why: "payLeaves" });
    const w = world(cfgWith(true));
    const bot = company(w, false);
    const t = truckFor(w, bot, 40 * HOUR, true);
    expect(dispatcherFloorBasis(w, bot, t)).toMatchObject({ basis: "breakEven", why: "off" });
    expect(cashFloorOn(w, bot, t)).toBe(false);
  });
});

describe("dispatcher.limits.cashFloor: the dispatcher's bids and the readers", () => {
  it("a load whose ceiling is under the card's floor and over the cash floor: bid on only on the cash basis", () => {
    for (const [on, idle, owner, bids] of [
      [false, 30, true, false],
      [true, 12, true, false],
      [true, 30, true, true],
      [true, 30, false, false],
    ] as const) {
      const { w, c, truck, L, card, cash } = setUp(on, idle * HOUR, owner);
      expect(cash).toBeLessThan(card - 0.2);
      expect(bidsOn(w, c, truck, L)).toBe(bids);
      if (bids) {
        const b = dispatcherWouldBid(w, c, truck, w.t)!.bids.find((x) => x.loadId === L.id)!;
        expect(b.rate).toBeGreaterThanOrEqual(cash - 1e-9);
        expect(b.rate).toBeLessThanOrEqual(L.ceiling + 1e-9);
      }
    }
  });

  it("the readers' floor and whySits read the floor on the basis the truck is on", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card, cash } = setUp(on, 30 * HOUR);
      expect(truckFloor(w, c, truck, L, card)).toBeCloseTo(on ? cash : card, 9);
      const why = whySits(w, truck, sitsAtRoundInHand(w));
      expect(why.load?.id).toBe(L.id);
      expect(why.limit).toBe(on ? null : "breakEven");
      expect(why.floor).toBeCloseTo(on ? cash : card, 9);
    }
  });

  it("the floor on the cash basis is never over the card's floor: a load clearing the card's is bid on either way", () => {
    for (const on of [false, true]) {
      const { w, c, truck, L, card } = setUp(on, 30 * HOUR);
      L.ceiling = L.bookNow = card + 0.3;
      expect(bidsOn(w, c, truck, L)).toBe(true);
    }
  });

  it("the round books the load for the sat truck, and the truck is back on the card's basis with the load in hand", () => {
    const { w, c, truck, L } = setUp(true, 30 * HOUR);
    runBoardRound(w);
    expect(truck.loadId === L.id || truck.nextLoadId === L.id).toBe(true);
    expect(dispatcherFloorBasis(w, c, truck)).toMatchObject({ basis: "breakEven", hours: 0 });
    const off = setUp(false, 30 * HOUR);
    runBoardRound(off.w);
    expect(off.L.status).toBe("open");
  });
});

describe("dispatcher.limits.cashFloor: worlds without a person's company", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_223 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const ledger = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, ledger, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, log: w.dispatchLog ?? null }));
  }

  it("a bots-only world on the live levers steps five days the same with the switch on", () => {
    expect(botsWorld(applyLevers(LIVE, { "dispatcher.limits.cashFloor.enabled": true }))).toBe(botsWorld(LIVE));
  });
});

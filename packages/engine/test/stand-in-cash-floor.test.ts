import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  bidsFromStandingOrders,
  cardBreakEvenAt,
  cashBreakEven,
  cashFloorOn,
  cashLimitsOn,
  companyAccount,
  createWorld,
  dispatcherFloorBasis,
  formCompany,
  fuelPrice,
  hubOpen,
  indexOpenLoads,
  limitsOn,
  runBoardRound,
  standInCashOn,
  stepHour,
  teamOf,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles } from "../src/world.js";

/**
 * population.humansOnly.standInCashFloor: with dispatcher.limits.cashFloor on, a test world's stand-in's dispatcher puts
 * its truck on the cash basis as a person's company's does (dispatcherLimits.ts standInCashOn), its hours read on the
 * clock its desperation reads (an AI company's idle clock, Truck.idleSinceT); off, a stand-in prices on the card's
 * break-even as every AI company does.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;

const BASE: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
};
const cfgWith = (cashFloor: boolean, standIns: boolean) =>
  applyLevers(BASE, { "dispatcher.limits.cashFloor.enabled": cashFloor, "population.humansOnly.standInCashFloor": standIns, "labor.dispatcher.noise": [0, 0] });
const ORDERS: StandingOrder[] = [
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

/** A one-truck AI carrier at Dallas, a test world's stand-in or not, its owner at the wheel of an owned van idle `idleFor`. */
function carrier(w: World, standIn: boolean, idleFor: number): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: "Bot", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  if (standIn) c.standIn = true;
  c.orders = ORDERS;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  expect(w.staff[truck.driverId - 1]?.owner).toBe(true);
  truck.place = truck.targetPlace = PLACE_OF_HUB[DAL]!;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - idleFor;
  return { c, truck };
}

/** A van load Dallas to Houston, open, no window, posted for the round about to run. */
function load(w: World): Load {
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
  };
  w.loads.set(l.id, l);
  return l;
}

/** A carrier with one load priced halfway between the floor on the load's cash cost and the floor on the card's break-even. */
function setUp(cashFloor: boolean, standIns: boolean, standIn = true, idleFor = 30 * HOUR) {
  const w = world(cfgWith(cashFloor, standIns));
  const { c, truck } = carrier(w, standIn, idleFor);
  const L = load(w);
  const card = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
  const cash = cashBreakEven(w, truck, L, 0, 0);
  L.ceiling = L.bookNow = (card + cash) / 2;
  return { w, c, truck, L, card, cash };
}

const bidsOn = (w: World, c: Company, L: Load) => bidsFromStandingOrders(w, c, indexOpenLoads(w)).some((b) => b.loadId === L.id);

describe("population.humansOnly.standInCashFloor: the setting", () => {
  it("is off in the base config and on in the live levers since 2026-12-23; it can be set by its config path", () => {
    expect(economyConfig.population.humansOnly.standInCashFloor).toBe(false);
    expect(withLiveLevers().population.humansOnly.standInCashFloor ?? false).toBe(true);
    expect(LIVE.population.humansOnly.standInCashFloor ?? false).toBe(false);
    expect(applyLevers(LIVE, { "population.humansOnly.standInCashFloor": true }).population.humansOnly.standInCashFloor).toBe(true);
  });

  it("binds a test world's stand-in only: never another AI company or a person's, whose own rule is limitsOn", () => {
    const w = world(cfgWith(true, true));
    const s = carrier(w, true, 0).c;
    const bot = carrier(w, false, 0).c;
    expect(standInCashOn(w, s)).toBe(true);
    expect(standInCashOn(w, bot)).toBe(false);
    expect(cashLimitsOn(w, bot)).toBe(false);
    const off = world(cfgWith(true, false));
    expect(standInCashOn(off, carrier(off, true, 0).c)).toBe(false);
    // A person's company: as limitsOn says, whatever the setting.
    const me = formCompany(w, { name: "Me", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    expect(standInCashOn(w, me)).toBe(false);
    expect(cashLimitsOn(w, me)).toBe(limitsOn(w, me));
  });
});

describe("population.humansOnly.standInCashFloor: the stand-in's dispatcher", () => {
  it("on, with the cash floor on: a stand-in's truck is on the cash basis once it has had no load for idleHours", () => {
    const idleHours = BASE.bookNow.desperation.idleHours;
    const early = setUp(true, true, true, (idleHours - 1) * HOUR);
    expect(dispatcherFloorBasis(early.w, early.c, early.truck)).toMatchObject({ basis: "breakEven", why: "waiting" });
    const sat = setUp(true, true);
    expect(dispatcherFloorBasis(sat.w, sat.c, sat.truck)).toMatchObject({ basis: "cash", why: "sat" });
    expect(cashFloorOn(sat.w, sat.c, sat.truck)).toBe(true);
  });

  it("off, with the cash floor off, or for an AI company that is no stand-in: on the card's", () => {
    for (const [cashFloor, standIns, standIn] of [
      [true, false, true],
      [false, true, true],
      [true, true, false],
    ] as const) {
      const { w, c, truck } = setUp(cashFloor, standIns, standIn);
      expect(dispatcherFloorBasis(w, c, truck)).toMatchObject({ basis: "breakEven", why: "off" });
      expect(cashFloorOn(w, c, truck)).toBe(false);
    }
  });

  it("a load whose ceiling is under the card's floor and over the cash floor: bid on and won only on the cash basis", () => {
    for (const [cashFloor, standIns, standIn, bids] of [
      [true, true, true, true],
      [true, false, true, false],
      [false, true, true, false],
      [true, true, false, false],
    ] as const) {
      const { w, c, truck, L, card, cash } = setUp(cashFloor, standIns, standIn);
      expect(cash).toBeLessThan(card - 0.2);
      expect(bidsOn(w, c, L)).toBe(bids);
      runBoardRound(w);
      expect(truck.loadId === L.id || truck.nextLoadId === L.id).toBe(bids);
    }
  });
});

describe("population.humansOnly.standInCashFloor: a test world with the cash floor off", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function standInsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed: 5 }) }, seed: 5, test: true });
    const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
    populate(w, { freeOwnerOperators: 20, fleets: 0, brokers: 0, homes, standIns: true });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const ledger = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, ledger, loads: [...w.loads.values()], trucks: w.trucks, rng: w.rng }));
  }

  it("steps five days the same with the setting on as off", () => {
    const game: EconomyConfig = { ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false } };
    const base = applyLevers(game, { "population.humansOnly.enabled": true, "population.humansOnly.standIns": 20, "population.humansOnly.standInsPerMonth": 0, "population.dial.enabled": false });
    expect(standInsWorld(applyLevers(base, { "population.humansOnly.standInCashFloor": true }))).toBe(standInsWorld(base));
  }, 120_000);
});

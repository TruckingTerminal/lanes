import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  cardBreakEvenAt,
  cheapOutBelow,
  companyAccount,
  createWorld,
  desperation,
  dispatchLogOf,
  dispatchRecordOf,
  dispatcherWouldBid,
  dispatcherWouldBook,
  EQUIPMENT,
  fleetWouldBook,
  floorRate,
  formCompany,
  fuelPrice,
  lookTimesToRound,
  newStaff,
  nightPlanOf,
  payingMoves,
  reachLimit,
  runBoardRound,
  sitsAtRoundInHand,
  startEmptyRun,
  stationsOnLeg,
  stepHour,
  teamOf,
  truckFloor,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type WouldBook,
  type World,
} from "../src/index.js";
import { hubMiles, placeLegMiles, placeMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 6: the readers' floor is the dispatcher's (dispatcher.limits.readersFloor: the cheap way
 * out in truckSits.ts truckFloor); a company's looks leave a load its own trucks bid on by hand (bookNowFirst); no night
 * plan for a stopped truck (trips.ts nightPlanOf); an inspection's stop begins at the minute the truck stops
 * (safety.ts inspect, safetyTick); and the fleet's answer for the looks (board.ts fleetWouldBook).
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;
const HOUSTON = PLACE_OF_HUB[HOU]!;

const CFG: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.3 };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 };

/** A world with no loads, its clock at `t` (default day 2, 08:00: between rounds). */
function world(cfg: EconomyConfig = CFG, t = 2 * DAY + 8 * HOUR): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  w.loads.clear();
  w.t = t;
  return w;
}

/** A truck at Dallas for the company, crewed (the owner first, then a hired driver), idle since `idleFor` minutes ago. */
function truckFor(w: World, c: Company, idleFor: number): Truck {
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  let s = w.staffByCompany.get(c.id)!.find((x) => x.owner && !x.truckId);
  if (!s) {
    s = newStaff(w, "driver", 0.6, 0.6);
    s.status = "employed";
    s.companyId = c.id;
    s.pay = 0.6;
    w.staffByCompany.get(c.id)!.push(s);
  }
  seatDriver(w, s, truck);
  truck.place = truck.targetPlace = DALLAS;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - idleFor;
  return truck;
}

/** A person's carrier at Dallas with `n` owned vans, the owner at the wheel of the first. */
function carrier(w: World, orders: StandingOrder[], n = 1, idleFor = 2 * HOUR): { c: Company; trucks: Truck[] } {
  const c = formCompany(w, { name: "Mine", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const trucks: Truck[] = [];
  for (let i = 0; i < n; i++) trucks.push(truckFor(w, c, idleFor));
  return { c, trucks };
}

/** A van load from `from` to `to` (Dallas to Houston by default), open, with no window. */
function load(w: World, over: Partial<Load> = {}, from = DAL, to = HOU): Load {
  const fromPlace = PLACE_OF_HUB[from]!;
  const toPlace = PLACE_OF_HUB[to]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === from && l.dest === to);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: from, dest: to, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

const has = (t: Truck, l: Load) => t.loadId === l.id || t.nextLoadId === l.id;
const books = (w: World, c: Company) => dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book");

// --- 1. The readers' floor takes the cheap way out ------------------------------------------------------------------

describe("item 1: the readers' floor is the dispatcher's (dispatcher.limits.readersFloor)", () => {
  it("is off in the base config and on in the live levers; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.limits.readersFloor?.enabled).toBe(false);
    expect(LIVE.dispatcher.limits.readersFloor?.enabled).toBe(true);
    expect(applyLevers(LIVE, { "dispatcher.limits.readersFloor.enabled": false }).dispatcher.limits.readersFloor?.enabled).toBe(false);
  });

  const CHEAP: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.05, cheapOut: true };
  const BIDS: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } };
  const REPO: StandingOrder = { kind: "reposition", afterIdleRounds: 0, to: { openLoadsWithinMi: 400 } };
  const vanIdx = EQUIPMENT.indexOf("van");

  /**
   * At a round's minute (day 2, 06:00): a truck that has sat a day and a half at Dallas, its owner's floor with the cheap
   * way out ticked; a load from Dallas to a market with the better reload, its ceiling between the floor the cheap way
   * out eases to and the floor without it; and a load that pays at the nearest other hub within the order's miles.
   */
  function setUp(on: boolean, bidOrder: StandingOrder = BIDS) {
    // The run at once, with no notice a round ahead (dispatcher.limits.repositionNoticeRounds 0).
    const cfg = applyLevers(CFG, { "dispatcher.limits.readersFloor.enabled": on, "dispatcher.limits.repositionNoticeRounds": 0 });
    const w = world(cfg, 2 * DAY + 6 * HOUR);
    const { c, trucks } = carrier(w, [HOME, bidOrder, CHEAP, REPO], 1, 12 * HOUR);
    const truck = trucks[0]!;
    w.reloadIndex[HOU * EQUIPMENT.length + vanIdx] = 3 * (w.reloadIndex[DAL * EQUIPMENT.length + vanIdx] ?? 1);
    // Posted for the round about to run, so the round's rollover leaves its ceiling as set here.
    const L = load(w, { bookNow: 0.5, postedRound: w.round + 1 });
    const desp = desperation(w, c, truck);
    const be = cardBreakEvenAt(w, truck, L, teamOf(w, c), fuelPrice(w));
    const eased = floorRate(w, L, be, CHEAP as Extract<StandingOrder, { kind: "floor" }>, desp, cheapOutBelow(w, CHEAP as Extract<StandingOrder, { kind: "floor" }>));
    const plain = floorRate(w, L, be, CHEAP as Extract<StandingOrder, { kind: "floor" }>, desp, 0);
    L.ceiling = (eased + plain) / 2;
    // The nearest hub past the truck's reach (by the estimate and by the road) and within the order's miles.
    const reach = reachLimit(w, c, truck)!.currentMi;
    const past = (j: number) => placeMiles(w, DALLAS, PLACE_OF_HUB[j]!) > reach + 10 && placeLegMiles(w, DALLAS, PLACE_OF_HUB[j]!) > reach + 10;
    let other = -1;
    for (let j = 0; j < net.hubs.length; j++) if (j !== DAL && past(j) && (other < 0 || hubMiles(w, DAL, j) < hubMiles(w, DAL, other))) other = j;
    expect(other).toBeGreaterThanOrEqual(0);
    expect(hubMiles(w, DAL, other)).toBeLessThanOrEqual(400);
    const lane = net.lanes.filter((x) => x.origin === other && x.miles > 100 && x.miles < 800).sort((a, b) => a.miles - b.miles || a.id - b.id)[0]!;
    load(w, { bookNow: 0.5 }, other, lane.dest);
    return { w, c, truck, L, desp, be, eased, plain, other };
  }

  it("the floor each reader judges by: with the switch on, the dispatcher's eased floor; off, never under break-even", () => {
    for (const on of [true, false]) {
      const { w, c, truck, L, desp, be, eased, plain } = setUp(on);
      expect(desp).toBeGreaterThan(0);
      expect(eased).toBeLessThan(plain - 0.01);
      expect(truckFloor(w, c, truck, L, be)).toBeCloseTo(on ? eased : plain, 9);
      // The loop bids on the load either way: its floor is the eased one.
      expect(dispatcherWouldBid(w, c, truck, w.t)!.bids.some((b) => b.loadId === L.id)).toBe(true);
      expect(payingMoves(w, c, truck, sitsAtRoundInHand(w)).here()).toBe(on);
      const why = whySits(w, truck, sitsAtRoundInHand(w));
      expect(why.load?.id).toBe(L.id);
      expect(why.limit).toBe(on ? null : L.ceiling < be ? "breakEven" : "margin");
      expect(why.floor).toBeCloseTo(on ? eased : plain, 9);
    }
  });

  it("an AI company's floor in the readers stays as it was with the switch on", () => {
    const w = world(CFG, 2 * DAY + 6 * HOUR);
    const bot = formCompany(w, { name: "Bot", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [HOME, BIDS, CHEAP], freePath: false, human: false });
    const truck = truckFor(w, bot, 36 * HOUR);
    w.reloadIndex[HOU * EQUIPMENT.length + vanIdx] = 3 * (w.reloadIndex[DAL * EQUIPMENT.length + vanIdx] ?? 1);
    const L = load(w);
    const be = cardBreakEvenAt(w, truck, L, teamOf(w, bot), fuelPrice(w));
    expect(truckFloor(w, bot, truck, L, be)).toBeCloseTo(floorRate(w, L, be, CHEAP as Extract<StandingOrder, { kind: "floor" }>, desperation(w, bot, truck), 0), 9);
  });

  it("the empty-run order at a round: off, it runs the truck to the other hub past the load its dispatcher bids on; on, it holds it (paysHere)", () => {
    for (const on of [false, true]) {
      // The bid order's least ceiling over every load, so the load stays on the board for the order to read; the
      // dispatcher's own answer with the bid order as set above bids on it (the test before).
      const { w, c, truck, L, other } = setUp(on, { ...BIDS, minCeilingPerMile: 1000 } as StandingOrder);
      const pays = payingMoves(w, c, truck, sitsAtRoundInHand(w));
      expect(pays.here()).toBe(on);
      expect(pays.fails(other)).toBeNull();
      runBoardRound(w);
      expect(L.status).toBe("open");
      if (on) {
        expect(truck.status).toBe("idle");
        expect(dispatchRecordOf(w, c.id).at(-1)).toMatchObject({ kind: "noRun", why: "paysHere" });
      } else {
        expect(truck.status).toBe("repositioning");
        expect(truck.targetHub).toBe(other);
        expect(dispatchLogOf(w, c.id).some((e) => e.kind === "reposition" && e.truckId === truck.id && e.via === "order")).toBe(true);
      }
    }
  });
});

// --- 2. The company's own looks leave a load the owner bid on by hand -------------------------------------------------

describe("item 2: a look of the company's leaves a load one of its trucks has a hand bid on (bookNowFirst)", () => {
  /** Two idle trucks; one load whose Book now clears both floors; truck A bids on it by hand. */
  function setUp(first: boolean, t: number) {
    const cfg = first ? CFG : applyLevers(CFG, { "dispatcher.limits.bookNowFirst.enabled": false });
    const w = world(cfg, t);
    const { c, trucks } = carrier(w, [HOME, FLOOR, BOOK], 2);
    const [a, b] = trucks as [Truck, Truck];
    const L = load(w, { bookNow: 6, ceiling: 7 });
    // Without the hand bid, the look would book the load for a truck.
    expect(dispatcherWouldBook(w, c, b)?.loadId).toBe(L.id);
    w.manualBids.set(a.id, { loadId: L.id, rate: 6.5 });
    return { w, c, a, b, L };
  }

  it("a look between rounds: on, it leaves the load and books nothing else; the hand bid clears at the round; off by path, the other truck's look books it and the hand bid is dropped", () => {
    for (const first of [true, false]) {
      const { w, c, a, b, L } = setUp(first, 2 * DAY + 7 * HOUR);
      expect(dispatcherWouldBook(w, c, b)?.loadId ?? null).toBe(first ? null : L.id);
      w.t = 2 * DAY + 8 * HOUR;
      autoBook(w);
      if (!first) {
        expect(has(b, L)).toBe(true);
        expect(books(w, c).map((e) => e.loadId)).toEqual([L.id]);
        continue;
      }
      expect(L.status).toBe("open");
      expect(books(w, c)).toEqual([]);
      w.t = 2 * DAY + 18 * HOUR;
      runBoardRound(w);
      expect(has(a, L)).toBe(true);
      expect(L.clearedRate).toBeCloseTo(6.5, 9);
      expect(b.status).toBe("idle");
    }
  });

  it("the round's own look: it leaves the load, and the hand bid clears in that round's clearing", () => {
    const { w, c, a, b, L } = setUp(true, 2 * DAY + 17 * HOUR);
    w.t = 2 * DAY + 18 * HOUR;
    runBoardRound(w);
    expect(has(a, L)).toBe(true);
    expect(L.clearedRate).toBeCloseTo(6.5, 9);
    expect(books(w, c).filter((e) => e.via === "bookNow")).toEqual([]);
    expect(b.status).toBe("idle");
  });

  it("a hand bid that loses at the round loses as it would have: the load goes to the better bid, the company's look still left it", () => {
    const { w, c, a, b, L } = setUp(true, 2 * DAY + 17 * HOUR);
    // Another carrier's hand bid at a lower rate takes the load in the clearing.
    const rival = formCompany(w, { name: "Rival", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    rival.firstHandBidDay = 0;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(rival.id), 400_000, "test");
    rival.authority.since -= 400;
    const r = truckFor(w, rival, 2 * HOUR);
    w.manualBids.set(r.id, { loadId: L.id, rate: 3 });
    w.t = 2 * DAY + 18 * HOUR;
    runBoardRound(w);
    expect(has(r, L)).toBe(true);
    expect(has(a, L)).toBe(false);
    expect(books(w, c).filter((e) => e.via === "bookNow")).toEqual([]);
    expect(b.status).toBe("idle");
  });
});

// --- 3. Tonight's stop for a stopped truck ----------------------------------------------------------------------------

describe("item 3: nightPlanOf for a stopped truck", () => {
  it("null while the truck is stopped (its stop minutes on it), the plan again once they are gone", () => {
    const w = world(CFG, 2 * DAY + 6 * HOUR);
    const { trucks } = carrier(w, [HOME, FLOOR]);
    const truck = trucks[0]!;
    startEmptyRun(w, truck, hubIdx("ATL"));
    const plan = nightPlanOf(w, truck);
    expect(plan).not.toBeNull();
    truck.breakdownMin = 5 * HOUR;
    expect(nightPlanOf(w, truck)).toBeNull();
    truck.breakdownMin = 0;
    expect(nightPlanOf(w, truck)).toEqual(plan);
  });
});

// --- 4. A stop's minute for an inspection and for out of service --------------------------------------------------------

describe("item 4: an inspection's out-of-service stop begins at the minute the truck stops", () => {
  it("the record's start is the minute the drive step ended, and its end the minute the truck drives again", () => {
    const e = LIVE.safety.enforcement;
    const cfg: EconomyConfig = {
      ...CFG,
      safety: {
        ...CFG.safety,
        crash: { ...CFG.safety.crash, per1MMi: 0 },
        enforcement: { ...e, stationOpen: 1, pullIn: { clean: 1, alert: 1, conditional: 1, unsatisfactory: 1, newEntrant: 1 }, inspectShare: 1, levels: [0, 1, 0] as unknown as typeof e.levels, policePer1000Mi: 0, defectDetect: 1, defectOos: 1 },
      },
    };
    const w = world(cfg, 2 * DAY + 6 * HOUR);
    const { c, trucks } = carrier(w, [HOME, FLOOR]);
    const truck = trucks[0]!;
    const far = hubIdx("ATL");
    expect(stationsOnLeg(w, DALLAS, PLACE_OF_HUB[far]!).length).toBeGreaterThan(0);
    startEmptyRun(w, truck, far);
    truck.defects = 5;
    let hourStart = 0;
    let driven = 0;
    for (let h = 0; h < 24 && truck.stop === undefined; h++) {
      hourStart = w.t;
      const before = truck.shiftDrivenMin;
      stepHour(w);
      driven = truck.shiftDrivenMin - before;
    }
    const s = truck.stop!;
    expect(s.cause).toBe("outOfService");
    // It stopped after the minutes it drove that hour (none of them before a stop or a break), not at the hour's start.
    expect(driven).toBeGreaterThan(0);
    expect(s.sinceT).toBeCloseTo(hourStart + driven, 6);
    expect(dispatchRecordOf(w, c.id).filter((x) => x.kind === "stop").at(-1)).toMatchObject({ t: s.sinceT, endT: s.endT });
    // Its end is the minute the stop minutes run out: the hour they end in, they run from its start.
    let ended = false;
    for (let h = 0; h < 24 && !ended; h++) {
      const left = truck.breakdownMin;
      if (left > 0 && left <= HOUR) {
        ended = true;
        expect(w.t + left).toBeCloseTo(s.endT, 6);
      }
      stepHour(w);
    }
    expect(ended).toBe(true);
    expect(truck.stop).toBeUndefined();
  });
});

// --- 5. The fleet's answer for the looks ---------------------------------------------------------------------------------

describe("item 5: fleetWouldBook", () => {
  it("two idle trucks in reach of one load whose Book now clears both floors: the first in the look's order gets it, the second its next pick; the look then books what the answer gave", () => {
    const w = world();
    const { c, trucks } = carrier(w, [HOME, FLOOR, BOOK], 2);
    const [a, b] = trucks as [Truck, Truck];
    a.idleSinceT -= HOUR; // the longer wait: first in the look's line (dispatcher.limits.fairTurn)
    const L = load(w, { bookNow: 6 });
    const M = load(w, { bookNow: 4.5 });
    // Each alone: the same load for both.
    expect(dispatcherWouldBook(w, c, a)?.loadId).toBe(L.id);
    expect(dispatcherWouldBook(w, c, b)?.loadId).toBe(L.id);
    const ans = fleetWouldBook(w, c);
    expect(ans.get(a.id)).toMatchObject({ loadId: L.id, mayBeSkipped: false });
    expect(ans.get(b.id)).toMatchObject({ loadId: M.id, mayBeSkipped: false });
    expect(ans.get(a.id)).toEqual(dispatcherWouldBook(w, c, a));
    // The world at the look: each truck books what the answer gave.
    const lookT = ans.get(a.id)!.lookT;
    expect(ans.get(b.id)!.lookT).toBe(lookT);
    w.t = lookT;
    autoBook(w);
    expect(has(a, L)).toBe(true);
    expect(has(b, M)).toBe(true);
  });

  it("with one load only, the second truck gets none", () => {
    const w = world();
    const { c, trucks } = carrier(w, [HOME, FLOOR, BOOK], 2);
    const [a, b] = trucks as [Truck, Truck];
    a.idleSinceT -= HOUR; // the longer wait: first in the look's line (dispatcher.limits.fairTurn)
    const L = load(w, { bookNow: 6 });
    const ans = fleetWouldBook(w, c);
    expect(ans.get(a.id)?.loadId).toBe(L.id);
    expect(ans.has(b.id)).toBe(false);
    w.t = ans.get(a.id)!.lookT;
    autoBook(w);
    expect(has(a, L)).toBe(true);
    expect(b.status).toBe("idle");
  });

  it("a later look takes a load the earlier looks left: the answer names that look", () => {
    const w = world();
    const { c, trucks } = carrier(w, [HOME, FLOOR, BOOK], 2);
    const [a, b] = trucks as [Truck, Truck];
    a.idleSinceT -= HOUR; // the longer wait: first in the look's line (dispatcher.limits.fairTurn)
    const L = load(w, { bookNow: 6 });
    const M = load(w);
    const ts = lookTimesToRound(w, c);
    // M's Book now between the floor at the first look and a later look's eased floor.
    M.bookNow = 29;
    const floors = ts.map((t) => {
      w.loads.delete(L.id);
      const x = dispatcherWouldBook(w, c, b, t)!.floorRate;
      w.loads.set(L.id, L);
      return x;
    });
    const j = floors.findIndex((f) => f < floors[0]! - 0.02);
    expect(j).toBeGreaterThan(0);
    M.bookNow = Math.round(((floors[0]! + floors[j]!) / 2) * 100) / 100;
    const ans = fleetWouldBook(w, c);
    expect(ans.get(a.id)).toMatchObject({ loadId: L.id, lookT: ts[0] });
    expect(ans.get(b.id)).toMatchObject({ loadId: M.id, lookT: ts[j] });
    // Stepped to each look in turn, the company's looks book as the answer said.
    for (const t of ts.slice(0, j + 1)) {
      w.t = t;
      if (t === ts[ts.length - 1]) runBoardRound(w);
      else autoBook(w);
    }
    expect(has(a, L)).toBe(true);
    expect(has(b, M)).toBe(true);
  });

  it("one truck alone: the answer is the first look's that books, from dispatcherWouldBook over lookTimesToRound", () => {
    for (const h of [7, 8, 9, 11, 13, 16, 17]) {
      for (const bookNow of [6, 3.2]) {
        const w = world(CFG, 2 * DAY + h * HOUR);
        const { c, trucks } = carrier(w, [HOME, FLOOR, BOOK], 1, 30 * HOUR);
        const truck = trucks[0]!;
        load(w, { bookNow });
        let first: WouldBook | null = null;
        for (const t of lookTimesToRound(w, c)) {
          first = dispatcherWouldBook(w, c, truck, t);
          if (first) break;
        }
        const ans = fleetWouldBook(w, c);
        expect(ans.get(truck.id) ?? null).toEqual(first);
      }
    }
  });

  it("empty for an AI company, and nothing drawn or written", () => {
    const w = world();
    const bot = formCompany(w, { name: "Bot", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [FLOOR, BOOK], freePath: false, human: false });
    truckFor(w, bot, 2 * HOUR);
    load(w, { bookNow: 9 });
    expect(fleetWouldBook(w, bot).size).toBe(0);
    const { c } = carrier(w, [HOME, FLOOR, BOOK], 2);
    const before = JSON.stringify({ rng: w.rng, loads: [...w.loads.values()], trucks: w.trucks, log: w.dispatchLog ?? null });
    expect(fleetWouldBook(w, c).size).toBeGreaterThan(0);
    expect(JSON.stringify({ rng: w.rng, loads: [...w.loads.values()], trucks: w.trucks, log: w.dispatchLog ?? null })).toBe(before);
  });
});

// --- The bots' world -------------------------------------------------------------------------------------------------------

describe("the bots' world", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_212 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const ledger = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, ledger, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, log: w.dispatchLog ?? null }));
  }

  it("a bots-only world on the live levers steps five days the same with dispatcher.limits.readersFloor set off by path", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "dispatcher.limits.readersFloor.enabled": false })));
  }, 300_000);
});

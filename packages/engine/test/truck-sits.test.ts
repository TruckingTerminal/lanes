import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  autoBook,
  bidsFromStandingOrders,
  breakEvenOverCredit,
  companyAccount,
  createWorld,
  dispatchLogOf,
  dispatchProfile,
  formCompany,
  fuelPrice,
  indexOpenLoads,
  operatingTrucks,
  placeLegMiles,
  placeMiles,
  placeOfHub,
  placeToll,
  profitAt,
  profitOverCredit,
  reachLimit,
  reachMult,
  rentCreditFd,
  repositionNotice,
  runBoardRound,
  settlementShare,
  stepHour,
  takeHome,
  trueBreakEven,
  wagesFor,
  weekRent,
  weeklyMinimumRentFd,
  whySits,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * A truck that sits (the dispatcher's ruleset, batch B): three rules for a human company's truck, each behind its own
 * switch under dispatcher.limits, off in the base and on in the live levers since 0.27.0. rentCredit: a leased truck's
 * break-even counts the lessor's share only above what is left of the week's minimum rent. reach: the empty-mile limit
 * grows after a day idle. repositionPays: the dispatcher's empty move counts only loads that pay the truck, and a
 * standing notice keeps its round. And the page's selectors.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const DAY = LIVE.time.gameMinutesPerDay;

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's switches start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on since 0.27.0, which would run each rule's tests under all the others. The live set itself is
// held in live-levers.test.ts.
const cfgWith = (limits: Limits = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: economyConfig.board.scanFromTruck, roadMilesHuman: economyConfig.board.roadMilesHuman },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, defaultRegionMi: null, ...limits } },
});
const RENT = (share = 1): Limits => ({ rentCredit: { enabled: true, share } });
const REACH: Limits = { reach: { enabled: true, perDay: 1, capMult: 2 } };

const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.1 } };

function carrier(w: World, name: string, human: boolean, orders: StandingOrder[], lease: "npc" | "owned" = "npc", home = "DAL"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, lease, "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

function world(cfg: EconomyConfig, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  return w;
}

function standAt(w: World, t: Truck, hub: number, idleHours = 0): void {
  t.hub = t.targetHub = hub;
  t.place = t.targetPlace = PLACE_OF_HUB[hub]!;
  t.idleSinceT = w.t - idleHours * 60;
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

const laneFrom = (o: number, lo = 200, hi = 500) => net.lanes.find((l) => l.origin === o && l.miles > lo && l.miles < hi)!;
/** The longest lane out of a hub. */
const anyLane = (o: number) => net.lanes.filter((l) => l.origin === o).sort((a, b) => b.miles - a.miles)[0]!;
/** Takes off the board the freight a round made (generated at its end), keeping the test's own loads. */
const onlyOwn = (w: World, own: Load[]) => {
  const keep = new Set(own.map((l) => l.id));
  for (const l of [...w.loads.values()]) if (!keep.has(l.id)) w.loads.delete(l.id);
};

function cardBe(w: World, c: Company, t: Truck, l: Load): number {
  const prof = dispatchProfile(w, c, operatingTrucks(w, c.id));
  return trueBreakEven(w, t, l, placeMiles(w, t.place, l.originPlace), placeToll(w, t.place, l.originPlace), prof.foresightDays, prof.reloadWeight);
}

/** The card's break-even with the rules' switches as given, the same world otherwise. */
function beWith(w: World, c: Company, t: Truck, l: Load, limits: Limits): number {
  const keep = w.cfg;
  w.cfg = { ...keep, dispatcher: { ...keep.dispatcher, limits: { ...keep.dispatcher.limits, ...limits } } };
  const be = cardBe(w, c, t, l);
  w.cfg = keep;
  return be;
}

const S = LIVE.costs.npcLeaseShareOfGross;
const F = settlementShare(LIVE);

describe("the switches", () => {
  it("are off in the base config and on in the live levers since 0.27.0", () => {
    expect(economyConfig.dispatcher.limits.rentCredit).toEqual({ enabled: false, share: 1 });
    expect(economyConfig.dispatcher.limits.reach).toEqual({ enabled: false, perDay: 1, capMult: 2, capMi: null });
    expect(economyConfig.dispatcher.limits.repositionPays).toBe(false);
    expect(LIVE.dispatcher.limits.rentCredit).toEqual({ enabled: true, share: 1 });
    expect(LIVE.dispatcher.limits.reach).toEqual({ enabled: true, perDay: 1, capMult: 5, capMi: 800 });
    expect(LIVE.dispatcher.limits.repositionPays).toBe(true);
  });
});

describe("rule 1: the week's rent is owed anyway (rentCredit)", () => {
  it("the arithmetic: costs ÷ (mi × (1 − f)) while the share fits inside the credit, else (costs − credit) ÷ (mi × (1 − s − f)); they meet at the boundary", () => {
    const npc = { lease: "npc" as const };
    const costs = 900;
    const mi = 400;
    const edge = (S * costs) / (1 - F);
    expect(breakEvenOverCredit(LIVE, npc, costs, mi, edge + 50)).toBe(costs / (mi * (1 - F)));
    expect(breakEvenOverCredit(LIVE, npc, costs, mi, edge)).toBe(costs / (mi * (1 - F)));
    expect(breakEvenOverCredit(LIVE, npc, costs, mi, edge - 50)).toBe((costs - (edge - 50)) / (mi * (1 - S - F)));
    expect(breakEvenOverCredit(LIVE, npc, costs, mi, edge - 1e-9)).toBeCloseTo(costs / (mi * (1 - F)), 9);
    // No credit: the figure as before.
    expect(breakEvenOverCredit(LIVE, npc, costs, mi, 0)).toBe(costs / (mi * ((1 - S) - F)));
  });

  it("the profit: gross × (1 − f) − max(0, s × gross − credit) − costs, 0 at break-even on both branches", () => {
    const npc = { lease: "npc" as const };
    const costs = 900;
    const mi = 400;
    for (const credit of [10, 60, 400]) {
      const be = breakEvenOverCredit(LIVE, npc, costs, mi, credit);
      expect(profitOverCredit(LIVE, npc, be, be, mi, credit)).toBeCloseTo(0, 9);
      for (const rate of [2, 3.5, 6]) {
        const gross = rate * mi;
        expect(profitOverCredit(LIVE, npc, rate, be, mi, credit)).toBeCloseTo(gross * (1 - F) - Math.max(0, S * gross - credit) - costs, 9);
      }
    }
    // No credit: (rate − be) × miles × the share kept, as the page had it.
    expect(profitOverCredit(LIVE, npc, 3, 2, mi, null)).toBe((3 - 2) * mi * ((1 - S) - F));
    expect(profitOverCredit(LIVE, { lease: "owned" }, 3, 2, mi, 0)).toBe((3 - 2) * mi * (1 - F));
  });

  it("on: the credit is the minimum less this week's shares less the held loads due this week; a later week counts only held loads due in it", () => {
    const w = world(cfgWith(RENT()));
    const { truck } = carrier(w, "Rent Freight", true, [BID]);
    const min = weeklyMinimumRentFd(w.cfg, truck);
    expect(min).toBeGreaterThan(100);
    const lane = laneFrom(DAL);
    const thisWeek = load(w, DAL, lane.dest, { latestDeliveryT: 3 * DAY });
    // Ready next week: its share can post only in next week (standingOrders.ts rentWeeksOf).
    const nextWeek = load(w, DAL, lane.dest, { readyT: 8 * DAY, latestDeliveryT: 9 * DAY });
    expect(rentCreditFd(w, truck, thisWeek)).toBe(min);
    truck.leaseShareWeekFd = 40;
    expect(rentCreditFd(w, truck, thisWeek)).toBe(min - 40);
    expect(rentCreditFd(w, truck, nextWeek)).toBe(min);
    // A load the truck holds, due next week, at its booked rate.
    const held = load(w, DAL, lane.dest, { status: "assigned", clearedRate: 0.1, readyT: 8 * DAY, latestDeliveryT: 10 * DAY });
    truck.nextLoadId = held.id;
    expect(rentCreditFd(w, truck, nextWeek)).toBeCloseTo(min - S * 0.1 * held.miles, 9);
    expect(rentCreditFd(w, truck, thisWeek)).toBe(min - 40);
    expect(rentCreditFd(w, truck, held)).toBe(min); // a held load is not counted against itself
    truck.leaseShareWeekFd = min + 10;
    expect(rentCreditFd(w, truck, thisWeek)).toBe(0); // never under 0
    // The knob scales it.
    w.cfg = cfgWith(RENT(0.5));
    truck.leaseShareWeekFd = 40;
    expect(rentCreditFd(w, truck, thisWeek)).toBe(0.5 * (min - 40));
  });

  it("on: the card's break-even falls by the credit on the truck the minimum bills; off, for an AI company or an owned truck, it is the figure as before", () => {
    const w = world(cfgWith(RENT()));
    const { c, truck } = carrier(w, "Rent Freight", true, [BID]);
    const lane = laneFrom(DAL);
    const l = load(w, DAL, lane.dest, { latestDeliveryT: 3 * DAY });
    const off = beWith(w, c, truck, l, { rentCredit: { enabled: false, share: 1 } });
    const costs = off * l.miles * ((1 - S) - F);
    const min = weeklyMinimumRentFd(w.cfg, truck);
    // Branch 2: a small credit.
    truck.leaseShareWeekFd = min - 20;
    expect(cardBe(w, c, truck, l)).toBeCloseTo((costs - 20) / (l.miles * (1 - S - F)), 9);
    // No credit left: to the last bit.
    truck.leaseShareWeekFd = min;
    expect(cardBe(w, c, truck, l)).toBe(off);
    // Branch 1: a credit the whole share fits inside (the knob raised for the test).
    truck.leaseShareWeekFd = 0;
    w.cfg = cfgWith(RENT(1_000));
    expect(cardBe(w, c, truck, l)).toBeCloseTo(costs / (l.miles * (1 - F)), 9);
    // An AI company's truck and a human company's owned truck: as before.
    const ai = carrier(w, "Robot Freight", false, [BID]);
    expect(cardBe(w, ai.c, ai.truck, l)).toBe(beWith(w, ai.c, ai.truck, l, { rentCredit: { enabled: false, share: 1 } }));
    const own = carrier(w, "Owned Freight", true, [BID], "owned");
    expect(rentCreditFd(w, own.truck, l)).toBeNull();
    expect(cardBe(w, own.c, own.truck, l)).toBe(beWith(w, own.c, own.truck, l, { rentCredit: { enabled: false, share: 1 } }));
  });

  it("on: profitAt reads the credit, so the profit at break-even is 0 and over it the lessor takes only what is past the credit", () => {
    const w = world(cfgWith(RENT()));
    const { c, truck } = carrier(w, "Rent Freight", true, [BID]);
    const lane = laneFrom(DAL);
    const l = load(w, DAL, lane.dest, { latestDeliveryT: 3 * DAY });
    const min = weeklyMinimumRentFd(w.cfg, truck);
    truck.leaseShareWeekFd = min - 30;
    const be = cardBe(w, c, truck, l);
    expect(profitAt(w, truck, be, be, l.miles, l)).toBeCloseTo(0, 6);
    const costs = (be * l.miles * (1 - S - F)) + 30;
    const gross = (be + 1) * l.miles;
    expect(profitAt(w, truck, be + 1, be, l.miles, l)).toBeCloseTo(gross * (1 - F) - Math.max(0, S * gross - 30) - costs, 6);
    // Off: the old figure to the last bit.
    w.cfg = cfgWith();
    expect(profitAt(w, truck, be + 1, be, l.miles, l)).toBe((be + 1 - be) * l.miles * ((1 - S) - F));
  });

  it("on: a human company's dispatcher bids on the lower break-even (the limits' rule 1 reads it)", () => {
    const run = (rent: boolean) => {
      const w = world(cfgWith({ enabled: true, ...(rent ? RENT() : {}) }));
      const { c, truck } = carrier(w, "Rent Freight", true, [BID, { kind: "floor", breakEvenPlusPct: 0 }]);
      const lane = laneFrom(DAL);
      const l = load(w, DAL, lane.dest, { latestDeliveryT: 3 * DAY, ceiling: 20 });
      const bids = bidsFromStandingOrders(w, c, indexOpenLoads(w));
      return { rate: bids.find((b) => b.loadId === l.id)!.rate, be: cardBe(w, c, truck, l) };
    };
    const off = run(false);
    const on = run(true);
    expect(on.rate).toBeCloseTo(on.be * 1.1, 9);
    expect(on.rate).toBeLessThan(off.rate);
  });

  it("at delivery the event records the rent the load paid that was owed anyway; the ledger posts the same entries on and off", () => {
    const run = (on: boolean) => {
      const w = world(cfgWith(on ? RENT() : {}));
      const { c, truck } = carrier(w, "Rent Freight", true, []);
      const min = weeklyMinimumRentFd(w.cfg, truck);
      truck.leaseShareWeekFd = min - 25;
      const lane = laneFrom(DAL, 100, 250);
      const l = load(w, DAL, lane.dest);
      const events: { rentOwedFd?: number; grossFd: number }[] = [];
      w.listener = (e) => {
        if (e.kind === "delivered" && e.loadId === l.id) events.push(e);
      };
      expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
      for (let h = 0; h < 72 && events.length === 0; h++) stepHour(w);
      const books = [...w.ledger.accounts()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
      return { events, books, min };
    };
    const off = run(false);
    const on = run(true);
    expect(off.events.length).toBe(1);
    expect(on.events.length).toBe(1);
    expect(off.events[0]!.rentOwedFd).toBeUndefined();
    const share = on.events[0]!.grossFd * S;
    expect(on.events[0]!.rentOwedFd).toBeCloseTo(Math.min(share, 25), 9);
    expect(on.books).toEqual(off.books);
  });
});

describe("rule 2: a truck that sits looks farther (reach)", () => {
  /** A lane whose pickup hub stands 170 to 280 place miles from Dallas: past the owner's 150, inside 300. */
  const farLane = () => {
    const w0 = world(LIVE);
    return net.lanes.find((l) => {
      const d = placeMiles(w0, PLACE_OF_HUB[DAL]!, PLACE_OF_HUB[l.origin]!);
      return d > 170 && d < 280 && l.miles > 200 && l.miles < 600;
    })!;
  };
  /** board.scanFromTruck on, so the scan's bound follows the grown limit past the nearby radius. */
  const scanCfg = (limits: Limits): EconomyConfig => ({ ...cfgWith(limits), board: { ...LIVE.board, scanFromTruck: true } });
  it("the limit: the owner's figure to 24 h idle, × 1.5 at 36 h, × 2 at 48 h and after; off, an AI company or a busy truck: the owner's", () => {
    const w = world(cfgWith(REACH));
    const { c, truck } = carrier(w, "Reach Freight", true, [BID]);
    const at = (h: number) => {
      truck.idleSinceT = w.t - h * 60;
      return reachLimit(w, c, truck)!.currentMi;
    };
    w.t = 10 * DAY;
    expect(at(0)).toBe(150);
    expect(at(24)).toBe(150);
    expect(at(36)).toBe(225);
    expect(at(48)).toBe(300);
    expect(at(96)).toBe(300);
    expect(reachLimit(w, c, truck)).toEqual({ ownerMi: 150, currentMi: 300, mult: 2, capMi: null, atCap: true });
    truck.status = "toPickup";
    expect(reachMult(w, c, truck)).toBe(1);
    truck.status = "idle";
    const ai = carrier(w, "Robot Freight", false, [BID]);
    ai.truck.idleSinceT = w.t - 96 * 60;
    expect(reachMult(w, ai.c, ai.truck)).toBe(1);
    w.cfg = cfgWith();
    expect(reachMult(w, c, truck)).toBe(1);
  });

  it("new standing orders leave the clock as it was; an empty move by the dispatcher does not restart it, and a load stops it", () => {
    const w = world(cfgWith({ ...REACH, enabled: true }));
    const { c, truck } = carrier(w, "Reach Freight", true, [BID]);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - 48 * 60;
    expect(reachMult(w, c, truck)).toBe(2);
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: [BID] }).ok).toBe(true);
    expect(reachMult(w, c, truck)).toBe(2);
    // The dispatcher's move keeps the clock: the reposition order runs the truck to Houston (the notice first).
    c.orders = [BID, { kind: "reposition", afterIdleRounds: 0, to: { hubId: "HOU" } }];
    runBoardRound(w);
    onlyOwn(w, []);
    runBoardRound(w);
    expect(truck.status).toBe("repositioning");
    const since = w.t - 48 * 60;
    expect(truck.sitSinceT).toBe(since); // carried over the move
    for (let h = 0; h < 60 && truck.status !== "idle"; h++) stepHour(w);
    expect(truck.status).toBe("idle");
    expect(truck.hub).toBe(hubIdx("HOU"));
    expect(truck.idleSinceT).toBeGreaterThan(since);
    expect(reachMult(w, c, truck)).toBe(2);
    // A load: the truck no longer sits.
    const l = load(w, truck.hub, laneFrom(truck.hub).dest);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    expect(truck.sitSinceT).toBeUndefined();
  });

  it("on: a pickup past the owner's figure is bid once the truck has sat, and not before; off, never", () => {
    const far = farLane();
    const run = (limits: Limits, idleH: number) => {
      const w = world(scanCfg(limits));
      const { c, truck } = carrier(w, "Reach Freight", true, [BID]);
      w.t = 10 * DAY;
      standAt(w, truck, DAL, idleH);
      const l = load(w, far.origin, far.dest, { ceiling: 30 });
      return bidsFromStandingOrders(w, c, indexOpenLoads(w)).some((b) => b.loadId === l.id);
    };
    expect(run(REACH, 12)).toBe(false);
    expect(run(REACH, 48)).toBe(true);
    expect(run({}, 48)).toBe(false);
    expect(run({ ...REACH, enabled: true }, 48)).toBe(true); // with the limits on too
    expect(run({ ...REACH, enabled: true }, 12)).toBe(false);
  });

  it("on: book-now reaches the same farther pickup once the truck has sat", () => {
    const far = farLane();
    const run = (limits: Limits, idleH: number) => {
      const w = world(scanCfg(limits));
      const { c, truck } = carrier(w, "Reach Freight", true, [{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }]);
      w.t = 10 * DAY;
      standAt(w, truck, DAL, idleH);
      const l = load(w, far.origin, far.dest, { bookNow: 25, ceiling: 30 });
      autoBook(w);
      return l.carrierId === c.id;
    };
    expect(run(REACH, 12)).toBe(false);
    expect(run(REACH, 48)).toBe(true);
    expect(run({}, 48)).toBe(false);
  });
});

describe("rule 3: the empty move counts loads that pay (repositionPays)", () => {
  const PAYS: Limits = { enabled: true, repositionPays: true };
  const HOU = hubIdx("HOU");
  const REPO_TO = (hub: number): StandingOrder => ({ kind: "reposition", afterIdleRounds: 1, to: { hubId: net.hubs[hub]!.id } });

  it("on: a reposition order to a named hub is not posted while a load in reach pays the truck; off, it is", () => {
    // The floor at break-even; book-now asks break-even × 6, so the dispatcher books nothing and the load stays open,
    // though at its ceiling it pays the truck.
    const ORDERS: StandingOrder[] = [{ kind: "floor", breakEvenPlusPct: 0 }, { kind: "bookNow", breakEvenPlusPct: 5, maxDeadheadMi: 150 }, REPO_TO(HOU)];
    const setup = (pays: boolean) => {
      const w = world(cfgWith({ enabled: true, repositionPays: pays }));
      const { c, truck } = carrier(w, "Move Freight", true, ORDERS);
      truck.idleRounds = 5;
      const l = load(w, DAL, laneFrom(DAL).dest, { ceiling: 30, bookNow: 1 });
      runBoardRound(w);
      expect(l.status).toBe("open");
      return { w, c, truck, l };
    };
    const off = setup(false);
    expect(off.truck.moveNotice?.hub).toBe(HOU);
    expect(off.truck.moveNotice?.payingLoads).toBeUndefined();
    const on = setup(true);
    expect(on.truck.moveNotice).toBeUndefined();
    expect(dispatchLogOf(on.w, on.c.id).some((e) => e.kind === "notice")).toBe(false);
    // The paying load gone and none at Houston that pays with the run counted: no move is posted.
    onlyOwn(on.w, []);
    runBoardRound(on.w);
    expect(on.truck.moveNotice).toBeUndefined();
    // A load at Houston that pays the truck after the run: the move is posted, with what the page shows.
    onlyOwn(on.w, []);
    const there = load(on.w, HOU, laneFrom(HOU).dest, { ceiling: 30, bookNow: 1 });
    runBoardRound(on.w);
    expect(there.status).toBe("open");
    expect(repositionNotice(on.w, on.truck)).toMatchObject({ hub: HOU, emptyMi: placeLegMiles(on.w, on.truck.place, placeOfHub(HOU)), payingLoads: 1 });
  });

  it("on: the open-loads order goes to the hub with loads that pay the truck, not the one with the most loads", () => {
    const pick = (pays: boolean) => {
      const w = world(cfgWith({ enabled: true, repositionPays: pays }));
      // The bookNow order gives the truck a reach: the run's count holds a load at the hub to it.
      const { truck } = carrier(w, "Move Freight", true, [{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 }, { kind: "reposition", afterIdleRounds: 0, to: { openLoadsWithinMi: 400 } }]);
      truck.idleRounds = 5;
      const near = net.hubs.map((_, j) => j).filter((j) => j !== DAL && hubMiles(w, DAL, j) < 350).sort((a, b) => hubMiles(w, DAL, a) - hubMiles(w, DAL, b));
      const [many, one] = [near[0]!, near[1]!];
      for (let i = 0; i < 6; i++) load(w, many, anyLane(many).dest, { ceiling: 0.5, bookNow: 0.4 }); // pay nobody
      const good = load(w, one, anyLane(one).dest, { ceiling: 30, bookNow: 29 });
      runBoardRound(w);
      return { many, one, hub: repositionNotice(w, truck)?.hub ?? (truck.status === "repositioning" ? truck.targetHub : null), notice: truck.moveNotice, good };
    };
    const off = pick(false);
    expect(off.hub).toBe(off.many);
    const on = pick(true);
    expect(on.hub).toBe(on.one);
    expect(on.notice?.payingLoads).toBe(1);
  });

  it("on: the stuck run moves no truck of a human company, even toward a load that pays it", () => {
    const stuck = (limits: Limits) => {
      const w = world(cfgWith(limits));
      const { truck } = carrier(w, "Stuck Freight", true, [{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 50 }]);
      truck.idleRounds = 50;
      const target = net.hubs.findIndex((_, j) => j !== DAL && hubMiles(w, DAL, j) > 120 && hubMiles(w, DAL, j) < 300);
      load(w, target, anyLane(target).dest, { ceiling: 30, bookNow: 29 });
      runBoardRound(w);
      runBoardRound(w);
      return { truck, target, w };
    };
    const on = stuck(PAYS);
    expect(on.truck.moveNotice).toBeUndefined();
    expect(on.truck.status).toBe("idle");
    expect(dispatchLogOf(on.w, on.truck.companyId).some((e) => e.kind === "notice" || e.kind === "reposition")).toBe(false);
  });

  it("with the limits on and repositionPays off, a posted notice keeps its round: a new target hub is brought up to date and the truck goes there at that round", () => {
    const w = world(cfgWith({ enabled: true, repositionNoticeRounds: 2 }));
    const { c, truck } = carrier(w, "Move Freight", true, [REPO_TO(HOU)]);
    truck.idleRounds = 5;
    runBoardRound(w);
    const due = truck.moveNotice!.round;
    expect(truck.moveNotice!.hub).toBe(HOU);
    const AUS = net.hubs.findIndex((_, j) => j !== DAL && j !== HOU && hubMiles(w, DAL, j) < 400);
    c.orders = [REPO_TO(AUS)]; // not through an action: the dispatcher's own target changes
    runBoardRound(w);
    expect(truck.moveNotice).toMatchObject({ hub: AUS, round: due });
    expect(dispatchLogOf(w, c.id).at(-1)).toMatchObject({ kind: "notice", hub: AUS, round: due, updated: true });
    runBoardRound(w);
    expect(w.round).toBe(due);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(AUS);
    expect(dispatchLogOf(w, c.id).map((e) => e.kind)).toEqual(["notice", "notice", "reposition"]);
  });
});

describe("the page's selectors", () => {
  it("takeHome: the profit plus the owner's draw on the empty run and the loaded miles; 0 draw for a truck the owner does not drive", () => {
    const w = world({ ...cfgWith(), labor: { ...LIVE.labor, owner: { ...LIVE.labor.owner, drawStays: true } } });
    const { c, truck } = carrier(w, "Draw Freight", true, [BID]);
    const l = load(w, DAL, laneFrom(DAL).dest);
    const be = cardBe(w, c, truck, l);
    const x = takeHome(w, truck, l, be + 0.5, be, 40);
    expect(x.profitFd).toBe(profitAt(w, truck, be + 0.5, be, l.miles, l));
    expect(x.drawFd).toBe(wagesFor(w.cfg, truck, 40 + l.miles));
    expect(x.takeHomeFd).toBe(x.profitFd + x.drawFd);
    truck.driverId = 0;
    expect(takeHome(w, truck, l, be + 0.5, be, 40).drawFd).toBe(0);
  });

  it("weekRent: the minimum, what loads have paid of it, the held loads due this week, and the credit a load due this week would get", () => {
    const w = world(cfgWith(RENT()));
    const { truck } = carrier(w, "Rent Freight", true, [BID]);
    const min = weeklyMinimumRentFd(w.cfg, truck);
    truck.leaseShareWeekFd = 30;
    const held = load(w, DAL, laneFrom(DAL).dest, { status: "assigned", clearedRate: 0.1, latestDeliveryT: 2 * DAY });
    truck.nextLoadId = held.id;
    const r = weekRent(w, truck)!;
    expect(r.minimumFd).toBe(min);
    expect(r.paidFd).toBe(30);
    expect(r.heldFd).toBeCloseTo(S * 0.1 * held.miles, 9);
    expect(r.creditFd).toBeCloseTo(min - 30 - S * 0.1 * held.miles, 9);
    w.cfg = cfgWith();
    expect(weekRent(w, truck)!.creditFd).toBe(0);
    const own = carrier(w, "Owned Freight", true, [BID], "owned");
    expect(weekRent(w, own.truck)).toBeNull();
  });

  it("whySits: nothing in reach, break-even, the margin, the region, and none", () => {
    const w = world(cfgWith({ enabled: true, defaultRegionMi: 600 }));
    const { c, truck } = carrier(w, "Sit Freight", true, [BID, { kind: "floor", breakEvenPlusPct: 0.5 }]);
    expect(whySits(w, truck).limit).toBe("nothing");
    const lane = laneFrom(DAL);
    const l = load(w, DAL, lane.dest, { ceiling: 0.5 });
    const be = cardBe(w, c, truck, l);
    let why = whySits(w, truck);
    expect(why).toMatchObject({ load: l, limit: "breakEven", breakEven: be });
    expect(why.profitAtCeilingFd).toBe(profitAt(w, truck, 0.5, be, l.miles, l));
    l.ceiling = be * 1.2; // over break-even, under the floor's 50%
    why = whySits(w, truck);
    expect(why.limit).toBe("margin");
    expect(why.floor).toBeCloseTo(be * 1.5, 9);
    l.ceiling = be * 2;
    expect(whySits(w, truck).limit).toBeNull();
    w.loads.delete(l.id);
    const farLane = net.lanes.find((x) => x.origin === DAL && hubMiles(w, x.dest, DAL) > 900)!;
    const far = load(w, DAL, farLane.dest, { ceiling: 30 });
    expect(whySits(w, truck)).toMatchObject({ load: far, limit: "region" });
  });
});

describe("a world with no human company", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  const run = (on: boolean) => {
    const all: Limits = on ? { enabled: true, ...RENT(), ...REACH, repositionPays: true } : {};
    const cfg = { ...LIVE, dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, ...all } } };
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_207 });
    populate(w, { freeOwnerOperators: 12, fleets: 3, brokers: 3 });
    for (let h = 0; h < 4 * 24; h++) stepHour(w, ruleBotHook);
    return sha(JSON.stringify({ t: w.t, trucks: w.trucks, loads: [...w.loads.values()], books: w.companies.map((c) => w.ledger.balance(companyAccount(c.id))), rng: w.rng, days: w.metrics.days, fuel: fuelPrice(w) }));
  };

  it("with all three switches on (and the limits), four days step byte for byte as with them off", () => {
    expect(run(true)).toBe(run(false));
  });
});

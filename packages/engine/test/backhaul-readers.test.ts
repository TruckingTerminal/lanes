import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  answerClocks,
  autoBook,
  backhaulFloorOf,
  backhaulOn,
  brokerageLog,
  cardBreakEvenAt,
  cashFloorOn,
  companyAccount,
  createWorld,
  dayOf,
  desperation,
  dispatcherWouldBid,
  dispatcherWouldBook,
  dispatchLogOf,
  emptyMiles,
  floorRate,
  formCompany,
  hourlyLabor,
  isRoundBoundary,
  loopBidsOrdinary,
  moveTrucks,
  ownLoadBlock,
  payingMoves,
  placeToll,
  roundT,
  runBoardRound,
  sitsAtNextLook,
  sitsAtNextRound,
  sitsAtRoundInHand,
  sitsNow,
  stepHour,
  takeable,
  teamOf,
  truckFloor,
  whySits,
  type Company,
  type DispatcherWouldBid,
  type Load,
  type NoBidWhy,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";
import { liveWith, MAP_OPENS, WAYS } from "./freight-ways.js";

/**
 * The readers for a sitting truck (truckSits.ts whySits, payingMoves.here, truckFloor) against the bid loop's answer
 * (standingOrders.ts dispatcherWouldBid) under the backhaul rule (dispatcher.backhaul) on the live levers: the loop bids on
 * a load the rule takes under the ordinary floor only when no load it prices clears that floor, and whySits reads the
 * best load so; while one does, the loop's "floor" answer for a load the rule priced carries the rule's price.
 * The worlds run both ways the freight can be placed (freight-ways.ts); the scenes set by hand run the first.
 */
const LIVE = liveWith(MAP_OPENS);
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");

// ruleset-0280-e4.test.ts's first rules with the switch-on order to book and the empty-run order; CHEAP_RULES with the
// owner's floor taking the cheap way out, which binds a person's company to the backhaul rule.
const LOOK_RULES = (): StandingOrder[] => [
  { kind: "homeTime", afterDays: 21, restDays: 5 },
  { kind: "bid", maxDeadheadMi: LIVE.dispatcher.limits.defaultEmptyMi ?? 150, price: { mode: "clearsNear", pct: 0 } },
  { kind: "floor", breakEvenPlusPct: 0.05 },
  { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 150 },
  { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: LIVE.dispatcher.limits.defaultEmptyMi ?? 150 },
  { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } },
];
const CHEAP_RULES = (): StandingOrder[] => LOOK_RULES().map((o) => (o.kind === "floor" ? { ...o, cheapOut: true } : o));

function ownerOperator(w: World, hub: string, rules: () => StandingOrder[]): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
  c.orders = rules();
  c.firstHandBidDay = 0;
  const truck = w.trucksByCompany.get(c.id)![0]!;
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/** One hour as step.ts stepHour runs it, with `beforeRound` called on a round's own tick before the round runs. */
function stepWithRound(w: World, beforeRound: () => void): void {
  if (!isRoundBoundary(w.t + HOUR, w.cfg) || (w.t + HOUR) % DAY === 0) {
    stepHour(w, ruleBotHook);
    return;
  }
  moveTrucks(w);
  hourlyLabor(w);
  w.t += HOUR;
  beforeRound();
  runBoardRound(w);
  if ((w.t / HOUR) % w.cfg.bookNow.autoEveryHours === 0) autoBook(w);
  w.ledger.assertBalanced();
}

const CHECK_HOURS = new Set([7, 10, 13, 16, 19, 22]);

/** ruleset-0280-e4.test.ts's agreement between rounds: whySits's load, takeable on every load in reach, and payingMoves.here, against the bid loop's answer. */
function bidMisses(w: World, c: Company, truck: Truck, ans: DispatcherWouldBid, at: string): string[] {
  const misses: string[] = [];
  const shown = ans.bids.filter((b) => !b.offBoard);
  const bid = new Set(shown.map((b) => b.loadId));
  const why = whySits(w, truck);
  const past = why.load !== null && ans.wont.get(why.load.id)?.kind === "pastBids" && shown.length > 0;
  if (why.load && why.limit === null && !bid.has(why.load.id) && !past) misses.push(`${at}: whySits pays ${why.load.id}, answer ${JSON.stringify(ans.wont.get(why.load.id) ?? null)}`);
  if (why.load && why.limit === "region" && ans.wont.get(why.load.id)?.kind !== "region") misses.push(`${at}: whySits region ${why.load.id}`);
  if (why.load && (why.limit === "breakEven" || why.limit === "margin") && ans.wont.get(why.load.id)?.kind !== "floor") misses.push(`${at}: whySits ${why.limit} ${why.load.id}`);
  if (why.limit === "nothing" && shown.length > 0) misses.push(`${at}: whySits nothing, answer bids ${[...bid].join(",")}`);
  for (const b of ans.bids) if (takeable(w, c, truck, w.loads.get(b.loadId)!, truck.hub) === (b.offBoard === true)) misses.push(`${at}: bid ${b.loadId} offBoard ${b.offBoard === true}`);
  for (const [id, x] of ans.wont) {
    if (x.kind === "ownFloor") continue;
    const t = takeable(w, c, truck, w.loads.get(id)!, truck.hub);
    const before = x.kind === "closes" || x.kind === "notDispatchers" || x.kind === "home" || x.kind === "cantMake" || x.kind === "region";
    if (t === before) misses.push(`${at}: load ${id} ${x.kind} takeable ${t}`);
  }
  const here = payingMoves(w, c, truck).here();
  if (here !== shown.length > 0) misses.push(`${at}: here ${here}, bids ${shown.length}`);
  return misses;
}

/** The look's agreement: a load the next look would book and the board shows the company is takeable and pays here, read for the look. */
function lookMisses(w: World, c: Company, truck: Truck, at: string): string[] | null {
  const book = dispatcherWouldBook(w, c, truck);
  if (!book) return null;
  const l = w.loads.get(book.loadId)!;
  if (l.tenderedTo !== 0 && l.tenderedTo !== c.id) return null;
  const s = sitsAtNextLook(w, c);
  const misses: string[] = [];
  if (!takeable(w, c, truck, l, truck.hub, false, undefined, undefined, undefined, undefined, s)) misses.push(`${at}: look ${l.id} takeable false`);
  if (!payingMoves(w, c, truck, s).here()) misses.push(`${at}: look ${l.id} here false`);
  return misses;
}

interface Run {
  bidChecks: number;
  lookChecks: number;
  orderChecks: number;
  /** Bid-loop answers holding a load the rule priced under the ordinary floor for a load that clears it. */
  ruleNoted: number;
  /** Bid-loop answers with a bid the rule made. */
  ruleBids: number;
  misses: string[];
}

/** ruleset-0280-e4.test.ts's play: the bid loop's answers at six hours a day, the look's every hour, and the empty-run order's after each round. */
function play(cfg: EconomyConfig, seeds: number[], days: number, hubsOf: string[], rules: () => StandingOrder[]): Run {
  const out: Run = { bidChecks: 0, lookChecks: 0, orderChecks: 0, ruleNoted: 0, ruleBids: 0, misses: [] };
  for (const seed of seeds) {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    const players = hubsOf.map((h) => ownerOperator(w, h, rules));
    const end = w.t + days * DAY;
    while (w.t < end) {
      let named: { c: Company; truck: Truck; loadId: number; lookT: number; hereNow: boolean }[] = [];
      const round = w.round;
      stepWithRound(w, () => {
        named = [];
        for (const { c, truck } of players) {
          const b = truck.status === "idle" ? dispatcherWouldBook(w, c, truck) : null;
          if (b) named.push({ c, truck, loadId: b.loadId, lookT: b.lookT, hereNow: payingMoves(w, c, truck, { ...sitsNow(w), closeT: w.t, day: dayOf(w.t, w.cfg) }).here() });
        }
      });
      if (w.round !== round) {
        for (const { c, truck, loadId, lookT, hereNow } of named) {
          if (w.loads.get(loadId)?.status !== "open") continue;
          if (!dispatchLogOf(w, c.id).some((e) => e.kind === "reposition" && e.t === w.t && e.truckId === truck.id && e.via === "order")) continue;
          if (lookT === w.t || hereNow) out.misses.push(`seed ${seed} t ${w.t} truck ${truck.id}: run empty at the round past load ${loadId}, which the look at ${lookT} would book`);
        }
        for (const { c, truck } of players) {
          if (truck.status !== "idle") continue;
          const book = dispatcherWouldBook(w, c, truck);
          if (!book || w.loads.get(book.loadId)!.postedRound >= w.round) continue;
          out.orderChecks++;
          const at = `seed ${seed} t ${w.t} truck ${truck.id} look ${book.loadId}`;
          if (payingMoves(w, c, truck, sitsAtRoundInHand(w)).here()) {
            if (truck.moveNotice?.postedRound === w.round && truck.moveNotice.via === "order") out.misses.push(`${at}: run posted`);
          } else if (!payingMoves(w, c, truck, { ...sitsAtRoundInHand(w), t: book.lookT }).here()) out.misses.push(`${at}: here false at the round in hand and at the look's minute`);
        }
      }
      const h = (w.t % DAY) / HOUR;
      for (const { c, truck } of players) {
        if (truck.status !== "idle") continue;
        const at = `seed ${seed} t ${w.t} truck ${truck.id}`;
        const look = lookMisses(w, c, truck, at);
        if (look) {
          out.lookChecks++;
          out.misses.push(...look);
        }
        if (!CHECK_HOURS.has(h)) continue;
        const ans = dispatcherWouldBid(w, c, truck)!;
        if (ans.skip !== null) continue;
        out.bidChecks++;
        if ([...ans.wont.values()].some((x) => x.kind === "floor" && x.backhaul !== undefined)) out.ruleNoted++;
        if (ans.bids.some((b) => b.backhaul !== undefined)) out.ruleBids++;
        out.misses.push(...bidMisses(w, c, truck, ans, at));
      }
    }
  }
  return out;
}

const OPEN_STARTERS = ["DAL", "HOU", "ATL", "MEM"];
const SEEDS = [11, 23, 37, 41, 59, 73];

describe("the readers against the bid loop on the live levers, the backhaul rule on", () => {
  it("the live levers have the rule and the readers' floor on, and open these four starters", () => {
    expect(LIVE.dispatcher.backhaul?.enabled).toBe(true);
    expect(LIVE.dispatcher.limits.readersFloor?.enabled).toBe(true);
    expect([...LIVE.freight.openMap.start].sort()).toEqual([...OPEN_STARTERS].sort());
  });

  // Each way's least checks: with every city open and the freight spread over them, the companies' trucks are read idle less often,
  // and none of them has a load the rule takes beside one that clears the floor.
  const LEAST = { bids: { [WAYS[0][0]]: 400, [WAYS[1][0]]: 100 }, looks: { [WAYS[0][0]]: 50, [WAYS[1][0]]: 30 }, noted: { [WAYS[0][0]]: 1, [WAYS[1][0]]: 0 } };
  // With every city open, two more days, for as many checks: hot loads go to the carriers with clean loads there since 2026-12-30.
  const DAYS = { [WAYS[0][0]]: 20, [WAYS[1][0]]: 22 };

  it.each(WAYS)(
    "%s: the cheap way out ticked, four owner-operators at the open starters, six seeds, 20 days or 22: no miss; the loop bids by the rule, and notes the rule's price on a load it holds for one over the ordinary floor",
    (way, levers) => {
      const r = play(liveWith(levers), SEEDS, DAYS[way]!, OPEN_STARTERS, CHEAP_RULES);
      expect(r.misses).toEqual([]);
      expect(r.bidChecks).toBeGreaterThan(LEAST.bids[way]!);
      expect(r.lookChecks).toBeGreaterThan(LEAST.looks[way]!);
      expect(r.ruleBids).toBeGreaterThan(0);
      expect(r.ruleNoted).toBeGreaterThanOrEqual(LEAST.noted[way]!);
    },
    900_000,
  );

  it.each(WAYS)(
    "%s: the cheap way out not ticked (the rule does not bind a person's company then), the same world: no miss, and no answer carries the rule",
    (way, levers) => {
      const r = play(liveWith(levers), SEEDS, DAYS[way]!, OPEN_STARTERS, LOOK_RULES);
      expect(r.misses).toEqual([]);
      expect(r.bidChecks).toBeGreaterThan(LEAST.bids[way]!);
      expect(r.lookChecks).toBeGreaterThan(LEAST.looks[way]!);
      expect(r.ruleBids + r.ruleNoted).toBe(0);
    },
    900_000,
  );
});

// --- One truck, its loads set by hand ------------------------------------------------------------------------------

/** The van reload index at a hub, the national mean held at 1 (freight.ts expectedWaitDays reads it). */
function setIndex(w: World, hub: number, v: number): void {
  w.reloadIndex[hub * 3] = v;
  w.reloadMean[0] = 1;
}

/** A person's owner-operator at Dallas on CHEAP_RULES, its board empty, the clock at day 3, 05:30, Dallas slow for vans and every other market quick. */
function setUp(cfg: EconomyConfig = LIVE): { w: World; c: Company; truck: Truck } {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  w.loads.clear();
  w.t = 3 * DAY + 5 * HOUR + 30;
  for (let i = 0; i < net.hubs.length; i++) setIndex(w, i, 2);
  setIndex(w, DAL, 0.3);
  const c = formCompany(w, { name: "Me", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = CHEAP_RULES();
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  expect(w.staff[truck.driverId - 1]?.owner).toBe(true);
  truck.place = truck.targetPlace = PLACE_OF_HUB[DAL]!;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t;
  return { w, c, truck };
}

/** An open van load from `origin` (Dallas by default) to `dest`, ready at `readyT` (with a pickup window of two days and a week to deliver), ceiling and Book now at `rate`. */
function load(w: World, dest: number, rate: number, readyT: number, origin = DAL): Load {
  const fromPlace = PLACE_OF_HUB[origin]!;
  const toPlace = PLACE_OF_HUB[dest]!;
  const miles = Math.round(placeLegMiles(w, fromPlace, toPlace));
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: rate, bookNow: rate,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: fromPlace, destPlace: toPlace, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    readyT, latestPickupT: readyT + 2 * DAY, latestDeliveryT: readyT + 7 * DAY,
  };
  w.loads.set(l.id, l);
  return l;
}

/**
 * The truck's floors on a load as the readers read it for the next round: with the rule's least (truckFloor), and the
 * ordinary one (the floor order's margin as desperation eases it; no cheap way out under the rule; the truck is not on the
 * cash basis).
 */
function floors(w: World, c: Company, truck: Truck, l: Load): { rule: number; ordinary: number } {
  const v = answerClocks(w, c, truck, roundT(w, w.round + 1)) ?? { w, truck };
  const be = cardBreakEvenAt(v.w, v.truck, l, teamOf(v.w, c));
  expect(cashFloorOn(v.w, c, v.truck)).toBe(false);
  const ordinary = floorRate(v.w, l, be, c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor"), desperation(v.w, c, v.truck), 0);
  return { rule: truckFloor(v.w, c, v.truck, l, be), ordinary };
}

describe("a load the rule takes under the ordinary floor, beside a load over it", () => {
  /**
   * A load to Houston ready tomorrow, its ceiling between the rule's least and the ordinary floor (the wait for its ready
   * time added to each), long enough to be the best by profit at its ceiling; and, unless `alone`, a short load to a
   * nearby market, ready now, over the ordinary floor.
   */
  function scene(alone: boolean, cfg: EconomyConfig = LIVE) {
    const { w, c, truck } = setUp(cfg);
    expect(backhaulOn(w, c)).toBe(true);
    const tomorrow = (dayOf(w.t, w.cfg) + 1) * DAY + 10 * HOUR;
    const X = load(w, HOU, 10, tomorrow);
    const fx = floors(w, c, truck, X);
    expect(fx.rule).toBeLessThan(fx.ordinary - 0.3);
    const wait = whySits(w, truck).readyWaitPerMile ?? 0;
    expect(wait).toBeGreaterThan(0);
    X.ceiling = X.bookNow = (fx.rule + fx.ordinary) / 2 + wait;
    let Y: Load | null = null;
    if (!alone) {
      const near = net.lanes.filter((l) => l.origin === DAL && l.dest !== HOU && l.miles < 230).sort((a, b) => a.miles - b.miles)[0]!;
      Y = load(w, near.dest, 10, w.t - HOUR);
      Y.ceiling = Y.bookNow = floors(w, c, truck, Y).ordinary + 0.05;
    }
    return { w, c, truck, X, Y, fx, wait };
  }

  it("the loop bids on the load over the ordinary floor; its answer for the rule's load is \"floor\" at the ordinary floor, with the rule's price", () => {
    const { w, c, truck, X, Y, fx } = scene(false);
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.bids.map((b) => b.loadId)).toEqual([Y!.id]);
    expect(ans.bids[0]!.backhaul).toBeUndefined();
    const e = ans.wont.get(X.id) as Extract<NoBidWhy, { kind: "floor" }>;
    expect(e.kind).toBe("floor");
    expect(e.floorRate).toBeCloseTo(fx.ordinary, 9);
    expect(e.backhaul).toBeDefined();
    expect(e.backhaul!.least).toBeCloseTo(fx.rule, 9);
    expect(e.backhaul!.rate).toBeLessThanOrEqual(X.ceiling + 1e-9);
    expect(e.backhaul!.rate).toBeGreaterThanOrEqual(fx.rule - 1e-9);
    const v = answerClocks(w, c, truck, roundT(w, w.round + 1))!;
    expect(e.backhaul!.bound).toBe(backhaulFloorOf(v.w, c, v.truck, X, emptyMiles(v.w, c, v.truck.place, X.originPlace), placeToll(v.w, v.truck.place, X.originPlace))!.bound);
  });

  it("whySits names the rule's load, the best at its ceiling, held by the ordinary floor, as the loop holds it; payingMoves.here counts a paying load", () => {
    const { w, c, truck, X, fx, wait } = scene(false);
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(X.id);
    expect(why.floor).toBeCloseTo(fx.ordinary, 9);
    expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
    expect(why.shortPerMile).toBeCloseTo(fx.ordinary + wait - X.ceiling, 9);
    expect(payingMoves(w, c, truck).here()).toBe(true);
    // truckFloor itself, read for one load, still gives the rule's least.
    expect(floors(w, c, truck, X).rule).toBeCloseTo(fx.rule, 9);
  });

  it("truckFloor with `backhaul` false reads the ordinary floor; by default the rule's least, the lower", () => {
    const { w, c, truck, X, fx } = scene(false);
    const v = answerClocks(w, c, truck, roundT(w, w.round + 1))!;
    const be = cardBreakEvenAt(v.w, v.truck, X, teamOf(v.w, c));
    expect(truckFloor(v.w, c, v.truck, X, be, undefined, false)).toBeCloseTo(fx.ordinary, 12);
    expect(truckFloor(v.w, c, v.truck, X, be)).toBeCloseTo(fx.rule, 12);
    expect(fx.rule).toBeLessThan(fx.ordinary);
  });

  it("alone, the loop bids on it by the rule, and whySits says it pays at the rule's least", () => {
    const { w, c, truck, X, fx } = scene(true);
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.bids.map((b) => b.loadId)).toEqual([X.id]);
    expect(ans.bids[0]!.backhaul).toBeDefined();
    expect(ans.wont.has(X.id)).toBe(false);
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(X.id);
    expect(why.limit).toBeNull();
    expect(why.floor).toBeCloseTo(fx.rule, 9);
    expect(payingMoves(w, c, truck).here()).toBe(true);
  });

  it("alone, where the loop may bid over a ceiling (board.refuseOverCeiling off): the loop bids it at the ordinary floor, not by the rule, and whySits reads it against the ordinary floor", () => {
    const { w, c, truck, X, fx, wait } = scene(true, applyLevers(LIVE, { "board.refuseOverCeiling": false, "board.overCeilingMax": 1.5 }));
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.bids.map((b) => b.loadId)).toEqual([X.id]);
    expect(ans.bids[0]!.backhaul).toBeUndefined();
    expect(ans.bids[0]!.rate).toBeGreaterThan(X.ceiling);
    const v = answerClocks(w, c, truck, roundT(w, w.round + 1))!;
    expect(loopBidsOrdinary(v.w, c, v.truck, sitsAtNextRound(w))).toBe(true);
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(X.id);
    expect(why.floor).toBeCloseTo(fx.ordinary, 9);
    expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
    expect(why.shortPerMile).toBeCloseTo(fx.ordinary + wait - X.ceiling, 9);
    // With the live levers (over a ceiling refused) the same load alone is the rule's: no ordinary bid.
    const live = scene(true);
    const lv = answerClocks(live.w, live.c, live.truck, roundT(live.w, live.w.round + 1))!;
    expect(loopBidsOrdinary(lv.w, live.c, lv.truck, sitsAtNextRound(live.w))).toBe(false);
  });

  /**
   * The rule's load X beside a short load Y over the ordinary floor at its ceiling that another person's brokerage posted,
   * the lane's floor between the dispatcher's ask (the ordinary floor) and Y's ceiling: the loop's ask is under the lane's
   * floor (ownLoadBlock), so with brokerage.bidAtLaneFloor off it passes Y ("ownFloor"), and on it bids Y at the floor.
   */
  function brokeredScene(bidAtLaneFloor: boolean) {
    const s = scene(true, applyLevers(LIVE, { "brokerage.bidAtLaneFloor": bidAtLaneFloor }));
    const { w, c, truck } = s;
    expect(w.cfg.brokerage.playerCarrierFloor).toBe(true);
    const near = net.lanes.filter((l) => l.origin === DAL && l.dest !== HOU && l.miles < 230).sort((a, b) => a.miles - b.miles)[0]!;
    const Y = load(w, near.dest, 10, w.t - HOUR);
    const b = formCompany(w, { name: "Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
    c.minBrokerCredit = 0;
    Y.brokerId = b.id;
    Y.refRate = 0.5; // what loads like it clear near reads low: the dispatcher's ask is its floor
    const fy = floors(w, c, truck, Y);
    Y.ceiling = fy.ordinary + 0.05;
    Y.bookNow = fy.ordinary - 0.2;
    brokerageLog(w).laneRates[Y.laneId] = [(fy.ordinary + 0.03) / w.cfg.brokerage.band[0], 10];
    expect(ownLoadBlock(w, c, Y, Y.ceiling)).toBeNull();
    expect(ownLoadBlock(w, c, Y, fy.ordinary)).not.toBeNull();
    return { ...s, Y };
  }

  it("beside a load another person's brokerage posted whose lane floor the loop's ask falls under: the loop passes it and bids by the rule, and whySits says the rule's load pays at the rule's least", () => {
    const { w, c, truck, X, Y, fx } = brokeredScene(false);
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.wont.get(Y.id)).toEqual({ kind: "ownFloor" });
    expect(ans.bids.map((b) => b.loadId)).toEqual([X.id]);
    expect(ans.bids[0]!.backhaul).toBeDefined();
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(X.id);
    expect(why.limit).toBeNull();
    expect(why.floor).toBeCloseTo(fx.rule, 9);
    expect(bidMisses(w, c, truck, ans, "brokered")).toEqual([]);
  });

  it("the same with brokerage.bidAtLaneFloor on: the loop bids that load at the lane's floor, and whySits reads the rule's load against the ordinary floor", () => {
    const { w, c, truck, X, Y, fx } = brokeredScene(true);
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.bids.map((b) => [b.loadId, b.laneFloor === true, b.backhaul === undefined])).toEqual([[Y.id, true, true]]);
    expect(ans.wont.get(X.id)?.kind).toBe("floor");
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(X.id);
    expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
    expect(why.floor).toBeCloseTo(fx.ordinary, 9);
    expect(bidMisses(w, c, truck, ans, "brokered, at the floor")).toEqual([]);
  });

  it("beside a load past the bid order's reach and inside Book now's: the loop bids by the rule, and whySits says the rule's load pays at the rule's least", () => {
    const { w, c, truck, X, fx } = scene(true);
    c.orders = CHEAP_RULES().map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 60 } : o.kind === "bookNow" ? { ...o, maxDeadheadMi: 300 } : o));
    const other = net.lanes
      .filter((l) => l.origin !== DAL && l.dest !== HOU && l.dest !== DAL)
      .map((l) => ({ l, mi: placeLegMiles(w, PLACE_OF_HUB[DAL]!, PLACE_OF_HUB[l.origin]!) }))
      .filter((x) => x.mi > 90 && x.mi < 250 && x.l.miles < 400)
      .sort((a, b) => a.mi - b.mi)[0]!;
    const Y = load(w, other.l.dest, 10, w.t - HOUR, other.l.origin);
    Y.ceiling = Y.bookNow = floors(w, c, truck, Y).ordinary + 0.3;
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.bids.map((b) => b.loadId)).toEqual([X.id]);
    expect(ans.bids[0]!.backhaul).toBeDefined();
    expect(ans.wont.has(Y.id)).toBe(false);
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(X.id);
    expect(why.limit).toBeNull();
    expect(why.floor).toBeCloseTo(fx.rule, 9);
  });

  it("the round takes as the answer says: the load over the ordinary floor; the rule's stays on the board", () => {
    const { w, c, truck, X, Y } = scene(false);
    while (!isRoundBoundary(w.t, w.cfg)) w.t += 30;
    const ans = dispatcherWouldBid(w, c, truck, w.t)!;
    expect(ans.bids.map((b) => b.loadId)).toEqual([Y!.id]);
    expect(ans.wont.get(X.id)).toMatchObject({ kind: "floor", backhaul: { least: expect.any(Number) } });
    runBoardRound(w);
    expect(truck.loadId === Y!.id || truck.nextLoadId === Y!.id).toBe(true);
    expect(X.status).toBe("open");
  });
});

import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  companyAccount,
  createWorld,
  dayOf,
  dispatcherWouldBid,
  dispatcherWouldBook,
  dispatchLogOf,
  dispatchRecordOf,
  formCompany,
  hourlyLabor,
  isRoundBoundary,
  moveTrucks,
  nearestPayingLoad,
  nextLookT,
  payingMoves,
  roundT,
  runBoardRound,
  sitsAtNextLook,
  sitsAtNextRound,
  sitsAtRoundInHand,
  sitsNow,
  stepHour,
  takeable,
  whySits,
  type Company,
  type DispatcherWouldBid,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 4: truckSits.ts's readers for a sitting truck (takeable, whySits, payingMoves and its
 * here, count, fails and best, nearestPayingLoad) read the loads the bid loop and the Book-now look read
 * (dispatcher.limits.readyAheadDays: an idle truck's loads ready by the end of that many days ahead) and, with
 * dispatcher.limits.record, an idle truck's clocks at the minute they answer for (SitsAt.t, standingOrders.ts
 * answerClocks), as dispatcherWouldBid and dispatcherWouldBook do.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");

/** The eight levers the producer's switch-on of 0.28.0 sets in live.ts, each set off by its path. */
const EIGHT_OFF: Record<string, unknown> = {
  "dispatcher.limits.bookNowFirst.enabled": false,
  "dispatcher.limits.readyAheadDays": 0,
  "windows.planFromUsual": false,
  "businesses.parking.townByDefault": false,
  "labor.homeRun.callOff": false,
  "labor.homeRun.leadNoFarther": false,
  "labor.homeRun.noticeRounds": 0,
  "dispatcher.limits.record.enabled": false,
};

// The page's first rules (as dispatcher-f8.test.ts reads them), and with the page's switch-on order to book between
// rounds at the owner's floor and the empty-run order ticked.
const FIRST_RULES = (): StandingOrder[] => [
  { kind: "homeTime", afterDays: 21, restDays: 5 },
  { kind: "bid", maxDeadheadMi: LIVE.dispatcher.limits.defaultEmptyMi ?? 150, price: { mode: "clearsNear", pct: 0 } },
  { kind: "floor", breakEvenPlusPct: 0.05 },
  { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 150 },
];
const LOOK_RULES = (): StandingOrder[] => [
  ...FIRST_RULES(),
  { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: LIVE.dispatcher.limits.defaultEmptyMi ?? 150 },
  { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } },
];

function ownerOperator(w: World, hub: string, rules: () => StandingOrder[]): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
  c.orders = rules();
  c.firstHandBidDay = 0;
  const truck = w.trucksByCompany.get(c.id)![0]!;
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/** One hour as step.ts stepHour runs it, with `beforeRound` called on a round's own tick before the round runs (dispatcher-f8.test.ts). */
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
const STARTERS = ["DAL", "HOU", "ATL", "CHI", "LAX", "EWR", "MEM", "CMH", "PHX", "MIA"];

/** dispatcher-f8.test.ts's agreement between rounds: whySits's load, takeable on every load in reach, and payingMoves.here, against the bid loop's answer. */
function bidMisses(w: World, c: Company, truck: Truck, ans: DispatcherWouldBid, at: string): string[] {
  const misses: string[] = [];
  const shown = ans.bids.filter((b) => !b.offBoard);
  const bid = new Set(shown.map((b) => b.loadId));
  const why = whySits(w, truck);
  // whySits's load pays and the truck bids, the load ranked past its bids for the round (board.maxBidsPerTruckPerRound):
  // whySits picks the best by profit at the ceiling, the loop ranks by its own order, so with more paying loads than bids
  // it may fall past them. Not a miss: the truck has its bids.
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

/**
 * The look's agreement: a load the next look would book (dispatcherWouldBook) and the board shows the company is takeable
 * and pays the truck where it stands (payingMoves.here), each read for the look (sitsAtNextLook). Null when the look
 * names no such load.
 */
function lookMisses(w: World, c: Company, truck: Truck, at: string): string[] | null {
  const book = dispatcherWouldBook(w, c, truck);
  if (!book) return null;
  const l = w.loads.get(book.loadId)!;
  if (l.tenderedTo !== 0 && l.tenderedTo !== c.id) return null; // not on the company's board until the tender lapses
  const s = sitsAtNextLook(w, c);
  const misses: string[] = [];
  if (!takeable(w, c, truck, l, truck.hub, false, undefined, undefined, undefined, undefined, s)) misses.push(`${at}: look ${l.id} takeable false`);
  if (!payingMoves(w, c, truck, s).here()) misses.push(`${at}: look ${l.id} here false`);
  return misses;
}

interface Run {
  bidChecks: number;
  lookChecks: number;
  /** Bid-loop answers with a load whose wait for a later ready day counts in its floor (dispatcher.limits.readyWaitFloor, part 7). */
  waitChecks: number;
  orderChecks: number;
  /**
   * Runs the empty-run order made at a round past a load a later look (after the round) would book: the order reads the
   * truck's clocks at the round's minute and the look at its own, so a load the reach or the floor takes in only by the
   * look's minute holds the look and not the order (reported, not changed: a rule change).
   */
  pastLaterLook: string[];
  misses: string[];
}

/**
 * Plays live worlds and holds the readers to the answers: the bid loop's at the six hours dispatcher-f8.test.ts reads,
 * the look's at every hour, and after each round the empty-run order's: an idle truck whose next look would book a load
 * already on the board as the order ran is one a load pays where it stands (payingMoves.here at the round in hand), and
 * has no run posted that round; and no truck is run empty by the order at a round past a load still open that the
 * round's own look would book. Where the look named is a later one's and the truck's reading at the round's minute counts
 * no paying load (the clocks read at two minutes), the case is kept apart in `pastLaterLook`.
 */
function play(cfg: EconomyConfig, seeds: number[], days: number, hubsOf: string[], rules: () => StandingOrder[]): Run {
  const out: Run = { bidChecks: 0, lookChecks: 0, waitChecks: 0, orderChecks: 0, pastLaterLook: [], misses: [] };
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
          // The reading at the round's own minute, the clocks as they stand: on a round's tick before the round runs,
          // sitsNow reads the round after it (its day and the loads ready by it), so the minute and day are set here.
          if (b) named.push({ c, truck, loadId: b.loadId, lookT: b.lookT, hereNow: payingMoves(w, c, truck, { ...sitsNow(w), closeT: w.t, day: dayOf(w.t, w.cfg) }).here() });
        }
      });
      if (w.round !== round) {
        for (const { c, truck, loadId, lookT, hereNow } of named) {
          if (w.loads.get(loadId)?.status !== "open") continue; // gone at the round (the round's look, a bid, another carrier)
          if (!dispatchLogOf(w, c.id).some((e) => e.kind === "reposition" && e.t === w.t && e.truckId === truck.id && e.via === "order")) continue;
          const at = `seed ${seed} t ${w.t} truck ${truck.id}: run empty at the round past load ${loadId}, which the look at ${lookT} would book`;
          // The round's own look runs before the order: never past a load it would book. A later look's: only where the
          // truck's reading at the round's minute counts no paying load.
          if (lookT === w.t || hereNow) out.misses.push(at);
          else out.pastLaterLook.push(at);
        }
        for (const { c, truck } of players) {
          if (truck.status !== "idle") continue;
          const book = dispatcherWouldBook(w, c, truck);
          if (!book || w.loads.get(book.loadId)!.postedRound >= w.round) continue; // posted after the order ran
          out.orderChecks++;
          const at = `seed ${seed} t ${w.t} truck ${truck.id} look ${book.loadId}`;
          if (payingMoves(w, c, truck, sitsAtRoundInHand(w)).here()) {
            if (truck.moveNotice?.postedRound === w.round && truck.moveNotice.via === "order") out.misses.push(`${at}: run posted`);
          } else if (!payingMoves(w, c, truck, { ...sitsAtRoundInHand(w), t: book.lookT }).here()) out.misses.push(`${at}: here false at the round in hand and at the look's minute`);
          else out.pastLaterLook.push(`${at}: here false at the round in hand, true at the look's minute ${book.lookT}`);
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
        if (ans.bids.some((b) => (b.readyWaitPerMile ?? 0) > 0) || [...ans.wont.values()].some((x) => x.kind === "floor" && (x.readyWaitPerMile ?? 0) > 0)) out.waitChecks++;
        out.misses.push(...bidMisses(w, c, truck, ans, at));
      }
    }
  }
  return out;
}

describe("the agreement: the readers against the bid loop's and the look's answers", () => {
  it(
    "on the live levers, six seeds, four owner-operators on the first rules with the switch-on order to book and the empty-run order, 20 days: no miss",
    () => {
      const r = play(LIVE, [11, 23, 37, 41, 59, 73], 20, ["DAL", "MIA", "ATL", "CHI"], LOOK_RULES);
      expect(r.misses).toEqual([]);
      expect(r.bidChecks).toBeGreaterThan(80);
      expect(r.lookChecks).toBeGreaterThan(5);
      // dispatcher.limits.readyWaitFloor (part 7), on in the live levers: answers where the wait counted in the floor.
      expect(r.waitChecks).toBeGreaterThan(0);
    },
    900_000,
  );

  for (const path of ["dispatcher.limits.readyAheadDays", "dispatcher.limits.bookNowFirst.enabled", "dispatcher.limits.record.enabled", "dispatcher.limits.readyWaitFloor.enabled", "dispatcher.limits.lookAfterRound.enabled"]) {
    it(
      `with ${path} set off by path, three seeds, ten owner-operators at the starter hubs, 12 days: no miss`,
      () => {
        const cfg = applyLevers(LIVE, { [path]: path.endsWith("readyAheadDays") ? 0 : false });
        const r = play(cfg, [11, 23, 37], 12, STARTERS, LOOK_RULES);
        expect(r.misses).toEqual([]);
        expect(r.bidChecks).toBeGreaterThan(40);
        expect(r.lookChecks).toBeGreaterThan(0);
      },
      900_000,
    );
  }

  it(
    "with all eight levers of the switch-on set off by path, dispatcher-f8.test.ts's world (two owner-operators on the first rules, six seeds, 20 days): no miss",
    () => {
      const r = play(applyLevers(LIVE, EIGHT_OFF), [11, 23, 37, 41, 59, 73], 20, ["DAL", "MIA"], FIRST_RULES);
      expect(r.misses).toEqual([]);
      expect(r.bidChecks).toBeGreaterThan(80);
    },
    900_000,
  );
});

/** LOOK_RULES with the owner's floor taking the cheap way out (the floor order's cheapOut). */
const CHEAP_RULES = (): StandingOrder[] => LOOK_RULES().map((o) => (o.kind === "floor" ? { ...o, cheapOut: true } : o));

describe("the agreement with the cheap way out ticked (dispatcher.limits.readersFloor, part 6)", () => {
  it(
    "on the live levers, six seeds, four owner-operators whose floor takes the cheap way out, 20 days: no miss",
    () => {
      const r = play(LIVE, [11, 23, 37, 41, 59, 73], 20, ["DAL", "MIA", "ATL", "CHI"], CHEAP_RULES);
      expect(r.misses).toEqual([]);
      expect(r.bidChecks).toBeGreaterThan(80);
      expect(r.lookChecks).toBeGreaterThan(5);
    },
    900_000,
  );

  it(
    "with dispatcher.limits.readersFloor set off by path, the same world: the misses the switch clears",
    () => {
      const r = play(applyLevers(LIVE, { "dispatcher.limits.readersFloor.enabled": false }), [11, 23, 37, 41, 59, 73], 20, ["DAL", "MIA", "ATL", "CHI"], CHEAP_RULES);
      expect(r.misses.length).toBeGreaterThan(0);
    },
    900_000,
  );
});

// --- Small worlds: one company, the loads set by hand ------------------------------------------------------------

function bare(cfg: EconomyConfig = LIVE, t = 1 * DAY + 1 * HOUR): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  w.loads.clear();
  w.t = t;
  return w;
}

function company(w: World, home: string, orders: StandingOrder[], human = true): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Test ${home}`, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "npc", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.idleSinceT = w.t;
  return { c, truck };
}

const laneOut = (o: number, lo = 150, hi = 600) => net.lanes.filter((l) => l.origin === o && l.miles > lo && l.miles < hi).sort((a, b) => a.miles - b.miles || a.id - b.id)[0]!;

function load(w: World, origin: number, over: Partial<Load> = {}, lane = laneOut(origin)): Load {
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A load ready `days` after the clock's day, at 10:00, its pickup open two days from then and delivery a week on. */
const readyIn = (w: World, days: number): Partial<Load> => {
  const readyT = (Math.floor(w.t / DAY) + days) * DAY + 10 * HOUR;
  return { readyT, latestPickupT: readyT + 2 * DAY, latestDeliveryT: readyT + 7 * DAY };
};

describe("dispatcher.limits.readyAheadDays: the loads the readers read", () => {
  it("on: a load ready tomorrow is takeable, pays here, is the whySits load and is nearest; one ready the day after is counted later; off by path, tomorrow's is counted later", () => {
    for (const on of [true, false]) {
      const w = bare(on ? LIVE : applyLevers(LIVE, { "dispatcher.limits.readyAheadDays": 0 }));
      const { c, truck } = company(w, "DAL", FIRST_RULES());
      const tomorrow = load(w, DAL, readyIn(w, 1));
      const after = load(w, DAL, readyIn(w, 2), laneOut(DAL, 600, 1200));
      const ans = dispatcherWouldBid(w, c, truck)!;
      expect(ans.bids.some((b) => b.loadId === tomorrow.id)).toBe(on);
      expect(takeable(w, c, truck, tomorrow, truck.hub)).toBe(on);
      expect(takeable(w, c, truck, after, truck.hub)).toBe(false);
      expect(payingMoves(w, c, truck).here()).toBe(on);
      const why = whySits(w, truck);
      expect(why.load?.id ?? null).toBe(on ? tomorrow.id : null);
      expect(why.later).toEqual(on ? { count: 1, readyT: after.readyT } : { count: 2, readyT: tomorrow.readyT });
    }
  });

  it("an AI company's truck reads only the loads ready by the round's day, as its bids do", () => {
    const w = bare();
    const { c, truck } = company(w, "DAL", FIRST_RULES(), false);
    const tomorrow = load(w, DAL, readyIn(w, 1));
    expect(takeable(w, c, truck, tomorrow, truck.hub)).toBe(false);
  });

  it("a load past the reach ready tomorrow: nearestPayingLoad names it; with readyAheadDays off by path, none", () => {
    const w = bare();
    const { truck } = company(w, "DAL", FIRST_RULES());
    let from = -1;
    for (let j = 0; j < net.hubs.length && from < 0; j++) {
      if (j === DAL) continue;
      const l = load(w, j, readyIn(w, 1));
      if (nearestPayingLoad(w, truck)?.load.id === l.id) from = j;
      w.loads.delete(l.id);
    }
    expect(from).toBeGreaterThanOrEqual(0);
    const off = bare(applyLevers(LIVE, { "dispatcher.limits.readyAheadDays": 0 }));
    const o = company(off, "DAL", FIRST_RULES());
    load(off, from, readyIn(off, 1));
    expect(nearestPayingLoad(off, o.truck)).toBeNull();
  });
});

describe("the minute read (SitsAt.t, dispatcher.limits.record)", () => {
  /** An idle truck at Dallas with no load for 20 hours, the clock at 01:00, five hours before the round. */
  function sat(cfg: EconomyConfig = LIVE) {
    const w = bare(cfg);
    const s = company(w, "DAL", FIRST_RULES());
    s.truck.idleSinceT = w.t - 20 * HOUR;
    return { w, ...s };
  }

  it("the default reading is the next round's minute; sitsNow reads the clocks now; the round in hand reads now", () => {
    const { w } = sat();
    const next = roundT(w, w.round + 1);
    expect(next).toBe(w.t + 5 * HOUR);
    expect(sitsAtNextRound(w).t).toBe(next);
    expect(sitsNow(w)).toEqual({ ...sitsAtNextRound(w), t: undefined });
    expect(sitsAtRoundInHand(w).t).toBeUndefined();
  });

  it("a load whose ceiling is between the floor at the round and the floor now: the round bids on it, and the readers read for the round agree; read now, or with the record off by path, it is under the floor", () => {
    const probe = sat();
    const l0 = load(probe.w, DAL);
    const round = whySits(probe.w, probe.truck);
    const now = whySits(probe.w, probe.truck, sitsNow(probe.w));
    expect(round.load?.id).toBe(l0.id);
    expect(round.floor).toBeLessThan(now.floor);
    const ceiling = (round.floor + now.floor) / 2;
    for (const record of [true, false]) {
      const { w, c, truck } = sat(record ? LIVE : applyLevers(LIVE, { "dispatcher.limits.record.enabled": false }));
      const l = load(w, DAL, { ceiling, bookNow: ceiling * 0.9 });
      expect(dispatcherWouldBid(w, c, truck)!.bids.map((b) => b.loadId)).toEqual(record ? [l.id] : []);
      expect(whySits(w, truck).limit).toBe(record ? null : "margin");
      expect(payingMoves(w, c, truck).here()).toBe(record);
      // Now, and at the round in hand (the empty-run order's own reading), the clocks as they stand.
      expect(whySits(w, truck, sitsNow(w)).limit).toBe("margin");
      expect(payingMoves(w, c, truck, sitsNow(w)).here()).toBe(false);
      expect(payingMoves(w, c, truck, sitsAtRoundInHand(w)).here()).toBe(false);
    }
  });
});

describe("the look (dispatcherWouldBook) and the empty-run order", () => {
  const LOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 };

  it("sitsAtNextLook: at the next round's minute, that round's reading; between rounds, the look's minute on the round in hand", () => {
    const w = bare(LIVE, 1 * DAY + 5 * HOUR);
    const { c } = company(w, "DAL", [...FIRST_RULES(), LOOK]);
    expect(nextLookT(w, c)).toBe(roundT(w, w.round + 1));
    expect(sitsAtNextLook(w, c)).toEqual(sitsAtNextRound(w));
    w.t = 1 * DAY + 7 * HOUR;
    w.round = 1;
    expect(nextLookT(w, c)).toBe(1 * DAY + 8 * HOUR);
    expect(sitsAtNextLook(w, c)).toEqual({ view: { round: 1, lapseT: null }, closeT: 1 * DAY + 8 * HOUR, day: 1, t: 1 * DAY + 8 * HOUR });
  });

  it("a load ready tomorrow the look would book is takeable and pays here, read for the look, between rounds and at a round", () => {
    for (const t of [1 * DAY + 7 * HOUR, 1 * DAY + 5 * HOUR]) {
      const w = bare(LIVE, t);
      const { c, truck } = company(w, "DAL", [...FIRST_RULES(), LOOK]);
      const l = load(w, DAL, readyIn(w, 1));
      expect(dispatcherWouldBook(w, c, truck)?.loadId).toBe(l.id);
      const s = sitsAtNextLook(w, c);
      expect(takeable(w, c, truck, l, truck.hub, false, undefined, undefined, undefined, undefined, s)).toBe(true);
      expect(payingMoves(w, c, truck, s).here()).toBe(true);
    }
  });

  it("at a round, a load ready tomorrow that pays where the truck stands holds it: the order plans no run and the record says paysHere; with readyAheadDays off by path, the order posts its run", () => {
    const REPO: StandingOrder = { kind: "reposition", afterIdleRounds: 0, to: { openLoadsWithinMi: 400 } };
    for (const on of [true, false]) {
      const w = bare(on ? LIVE : applyLevers(LIVE, { "dispatcher.limits.readyAheadDays": 0 }), 1 * DAY + 5 * HOUR);
      // A bid order that bids on nothing (its least ceiling over every load), so the loads stay on the board.
      const { c, truck } = company(w, "DAL", [{ kind: "homeTime", afterDays: 21, restDays: 5 }, { kind: "bid", maxDeadheadMi: 150, price: { mode: "clearsNear", pct: 0 }, minCeilingPerMile: 1000 }, { kind: "floor", breakEvenPlusPct: 0.05 }, REPO]);
      load(w, DAL, readyIn(w, 1));
      // A load that pays at the nearest hub within the order's miles, ready today.
      let other = -1;
      for (let j = 0; j < net.hubs.length; j++) if (j !== DAL && (other < 0 || hubMiles(w, DAL, j) < hubMiles(w, DAL, other))) other = j;
      expect(hubMiles(w, DAL, other)).toBeLessThanOrEqual(400);
      load(w, other, {}, laneOut(other, 100, 800));
      w.t = 1 * DAY + 6 * HOUR;
      runBoardRound(w);
      if (on) {
        expect(truck.moveNotice).toBeUndefined();
        expect(dispatchRecordOf(w, c.id).at(-1)).toMatchObject({ kind: "noRun", why: "paysHere" });
      } else expect(truck.moveNotice).toMatchObject({ hub: other, via: "order" });
    }
  });
});

describe("the bots' world", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_212 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng, log: w.dispatchLog ?? null }));
  }

  it("a bots-only world on the live levers steps five days the same as with the switches the readers follow (readyAheadDays, record) set off by path", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "dispatcher.limits.readyAheadDays": 0, "dispatcher.limits.record.enabled": false })));
  }, 300_000);
});

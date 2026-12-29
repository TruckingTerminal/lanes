import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  aroundTheClock,
  autoBook,
  bidsFromStandingOrders,
  canMake,
  chargeMinimumRent,
  dispatcherMayTake,
  dispatchLogOf,
  dockHoursAt,
  homePlan,
  indexOpenLoads,
  rentCreditFd,
  rentDueWeek,
  rentPlanNext,
  rentWeekOfT,
  rentWeeksOf,
  roundT,
  vetAllowed,
  weeklyMinimumRentFd,
  type GameEvent,
  type Load,
  type NoBidWhy,
  companyAccount,
  createWorld,
  dispatcherWouldBid,
  dispatchLogWithNoBids,
  formCompany,
  hourlyLabor,
  isRoundBoundary,
  moveTrucks,
  payingMoves,
  runBoardRound,
  stepHour,
  takeable,
  whySits,
  type Company,
  type DispatcherWouldBid,
  type NoBidEntry,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";
import { liveWith, MAP_OPENS, WAYS } from "./freight-ways.js";

/**
 * The dispatcher's batch F, engine side, part 8: one account of the bid loop (standingOrders.ts dispatcherWouldBid, the
 * loop's own read of a truck), the page's selectors held to it, the round's no-bid entry, the week's lease minimum told
 * to the listener, and the rent credit's week counting the receiver's hours.
 * The worlds run both ways the freight can be placed (freight-ways.ts); the small ones, set by hand, the first.
 */
const LIVE = liveWith(MAP_OPENS);
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;

// The page's first rules (apps/web/src/game.ts PLAYER_DISPATCHER_ORDERS, as the switch-on sheet saves them): the bid order
// at what loads clear near with break-even the floor, at the first empty miles (dispatcher.limits.defaultEmptyMi); a floor
// at +5%; contracts not signed; no region order and no reposition order. Home time as every company joins with it.
const FIRST_RULES = (): StandingOrder[] => [
  { kind: "homeTime", afterDays: 21, restDays: 5 },
  { kind: "bid", maxDeadheadMi: LIVE.dispatcher.limits.defaultEmptyMi ?? 150, price: { mode: "clearsNear", pct: 0 } },
  { kind: "floor", breakEvenPlusPct: 0.05 },
  { kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 150 },
];

/** A human owner-operator at a starter hub with a leased truck, its first bid by hand behind it, on the first rules. */
function ownerOperator(w: World, hub: string): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
  c.orders = FIRST_RULES();
  c.firstHandBidDay = 0;
  // The free path's leased Workhorse and dry van (world.ts formCompany), its owner at the wheel.
  const truck = w.trucksByCompany.get(c.id)![0]!;
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

function liveWorld(seed: number, cfg: EconomyConfig): { w: World; players: { c: Company; truck: Truck }[] } {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
  return { w, players: [ownerOperator(w, "DAL"), ownerOperator(w, "MIA")] };
}

/**
 * One hour as step.ts stepHour runs it, with `beforeRound` called on a round's own tick before the round runs. A round
 * never falls at midnight (time.boardRoundHours), so the day's end and the agents' hook stay with stepHour.
 */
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

const SEEDS = [11, 23, 37, 41, 59, 73];

describe("part 8, job A: the bid loop's own answer (dispatcherWouldBid)", () => {
  // A truck on its way to a load whose pickup closes at the round is answered as it stands, a truck on a job ("notFree"): the
  // round gives that load up as it opens, which frees the truck, and then the loop bids for it.
  it.each(WAYS)(
    "%s: on six seeds, two owner-operators on the first rules, 20 days: at every round, the answer on the round's own tick equals the bids the loop then places for the truck",
    (_, way) => {
      let rounds = 0;
      let withBids = 0;
      let noBids = 0;
      let givenUp = 0;
      const misses: string[] = [];
      for (const seed of SEEDS) {
        const { w, players } = liveWorld(seed, liveWith(way));
        const end = w.t + 20 * DAY;
        while (w.t < end) {
          let before: { c: Company; truck: Truck; ans: DispatcherWouldBid; idle: boolean; closes: boolean }[] = [];
          stepWithRound(w, () => {
            before = players.map(({ c, truck }) => ({ c, truck, ans: dispatcherWouldBid(w, c, truck, w.t)!, idle: truck.status === "idle", closes: truck.status === "toPickup" && (w.loads.get(truck.loadId!)!.latestPickupT ?? Infinity) <= w.t }));
          });
          if (before.length === 0) continue;
          rounds++;
          for (const { c, truck, ans, idle, closes } of before) {
            // The loop's bids: its log's bid entries for the round and the truck, written in the order it ranks them.
            const log = dispatchLogWithNoBids(w, c.id);
            const placed = log.filter((e) => e.kind === "bid" && e.round === w.round && e.truckId === truck.id).map((e) => (e.kind === "bid" ? `${e.loadId}@${e.rate}` : ""));
            const would = ans.mayBeSkipped ? null : ans.bids.map((b) => `${b.loadId}@${b.rate}`);
            if (closes && ans.skip === "notFree" && placed.length > 0) {
              givenUp++;
              continue;
            }
            if (would === null) misses.push(`seed ${seed} round ${w.round} truck ${truck.id}: mayBeSkipped`);
            else if (would.join(",") !== placed.join(",")) misses.push(`seed ${seed} round ${w.round} truck ${truck.id}: would ${would.join(",")} placed ${placed.join(",")} skip ${ans.skip}`);
            if (ans.bids.some((b, k) => b.rank !== k)) misses.push(`seed ${seed} round ${w.round} truck ${truck.id}: ranks out of order`);
            if (placed.length > 0) withBids++;
            // Job C: an idle truck with no bid, read (its loads in reach), has the round's no-bid entry.
            const noBid = log.find((e): e is NoBidEntry => e.kind === "noBid" && e.round === w.round && e.truckId === truck.id);
            if (idle && placed.length === 0 && ans.skip === null) {
              noBids++;
              if (!noBid) misses.push(`seed ${seed} round ${w.round} truck ${truck.id}: no noBid entry`);
              else {
                // The answer read before the round also holds the loads whose pickup closes by its minute, which the round
                // gives up before the loop reads the board.
                const n = [...ans.wont.values()].filter((x) => x.kind !== "closes").length;
                if (noBid.loads !== n) misses.push(`seed ${seed} round ${w.round} truck ${truck.id}: noBid over ${noBid.loads} loads, answer ${n}`);
              }
            } else if (noBid && placed.length > 0) misses.push(`seed ${seed} round ${w.round} truck ${truck.id}: noBid beside bids`);
          }
        }
      }
      expect(misses).toEqual([]);
      expect(rounds).toBe(SEEDS.length * 40);
      expect(withBids).toBeGreaterThan(20);
      expect(noBids).toBeGreaterThan(5);
      expect(givenUp).toBeLessThanOrEqual(way === MAP_OPENS ? 0 : 3);
    },
    600_000,
  );

  it.each(WAYS)(
    "%s: the page's selectors agree with it between rounds: whySits's load, takeable on every load in reach, and payingMoves.here",
    (_, way) => {
      const misses: string[] = [];
      let checks = 0;
      for (const seed of SEEDS) {
        const { w, players } = liveWorld(seed, liveWith(way));
        const end = w.t + 20 * DAY;
        while (w.t < end) {
          stepHour(w, ruleBotHook);
          const h = (w.t % DAY) / HOUR;
          if (h !== 7 && h !== 10 && h !== 13 && h !== 16 && h !== 19 && h !== 22) continue;
          for (const { c, truck } of players) {
            if (truck.status !== "idle") continue;
            const ans = dispatcherWouldBid(w, c, truck)!;
            if (ans.skip !== null) continue;
            checks++;
            const at = `seed ${seed} t ${w.t} truck ${truck.id}`;
            // The bids on loads the board shows the company (a bid that counts on another carrier's tender lapsing is
            // marked offBoard, and no selector reads that load before the tender has lapsed).
            const shown = ans.bids.filter((b) => !b.offBoard);
            const bid = new Set(shown.map((b) => b.loadId));
            // whySits: a load it says pays the truck (limit null) has a bid; one it holds for the region or the floor gets
            // none, for that reason.
            const why = whySits(w, truck);
            if (why.load && why.limit === null && !bid.has(why.load.id)) misses.push(`${at}: whySits pays ${why.load.id}, answer ${JSON.stringify(ans.wont.get(why.load.id) ?? null)}`);
            if (why.load && why.limit === "region" && ans.wont.get(why.load.id)?.kind !== "region") misses.push(`${at}: whySits region ${why.load.id}, answer ${JSON.stringify(ans.wont.get(why.load.id) ?? null)}`);
            if (why.load && (why.limit === "breakEven" || why.limit === "margin") && ans.wont.get(why.load.id)?.kind !== "floor") misses.push(`${at}: whySits ${why.limit} ${why.load.id}, answer ${JSON.stringify(ans.wont.get(why.load.id) ?? null)}`);
            if (why.limit === "nothing" && shown.length > 0) misses.push(`${at}: whySits nothing, answer bids ${[...bid].join(",")}`);
            // takeable: true for every load the answer bids on or prices; false for every load it refuses before the price.
            for (const b of ans.bids) if (takeable(w, c, truck, w.loads.get(b.loadId)!, truck.hub) === (b.offBoard === true)) misses.push(`${at}: bid ${b.loadId} offBoard ${b.offBoard === true} takeable ${b.offBoard === true}`);
            for (const [id, x] of ans.wont) {
              const t = takeable(w, c, truck, w.loads.get(id)!, truck.hub);
              // Refused before the price: not takeable. Priced (the floor, the order's price, the ceiling, the bid count): takeable.
              // The own-brokerage floor is read at the ceiling by takeable (brokerage.ts ownLoadBlock), at the price by the loop.
              if (x.kind === "ownFloor") continue;
              const before = x.kind === "closes" || x.kind === "notDispatchers" || x.kind === "home" || x.kind === "cantMake" || x.kind === "region";
              if (t === before) misses.push(`${at}: load ${id} ${JSON.stringify(x)} takeable ${t}`);
            }
            const here = payingMoves(w, c, truck).here();
            if (here !== shown.length > 0) misses.push(`${at}: here ${here}, bids ${shown.length}`);
          }
        }
      }
      expect(misses).toEqual([]);
      expect(checks).toBeGreaterThan(80);
    },
    600_000,
  );
});

// --- Small worlds: one company, the loads set by hand ------------------------------------------------------------

const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const BASE = LIVE;

function bare(seed = 7, cfg: EconomyConfig = BASE): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  return w;
}

function company(w: World, home: string, human = true, orders: StandingOrder[] = FIRST_RULES()): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: `Test ${home}`, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "npc", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/** Stands an idle truck at a hub's own town. */
function standAt(t: Truck, hub: number): void {
  t.place = t.targetPlace = PLACE_OF_HUB[hub]!;
  t.hub = t.targetHub = hub;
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

const noBidsOf = (w: World, c: Company, truckId: number) => dispatchLogWithNoBids(w, c.id).filter((e): e is NoBidEntry => e.kind === "noBid" && e.truckId === truckId);

describe("part 8, job A: the round a selector reads (case 3, local carriers; tenders that lapse)", () => {
  it("a load held for local carriers through the next round is not the dispatcher's to take, with that reason; one held only through the round just run is", () => {
    const w = bare();
    const { c, truck } = company(w, "MIA");
    standAt(truck, DAL);
    w.round = 10;
    const held = load(w, DAL, { localUntilRound: 11 });
    const opens = load(w, DAL, { localUntilRound: 10 }, laneOut(DAL, 600, 1200));
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.round).toBe(11);
    expect(ans.wont.get(held.id)).toEqual({ kind: "notDispatchers", why: "local" });
    expect(ans.bids.map((b) => b.loadId)).toEqual([opens.id]);
    // The page's selector reads the same round: the held load is not takeable, the one that opens at it is.
    expect(takeable(w, c, truck, held, truck.hub)).toBe(false);
    expect(takeable(w, c, truck, opens, truck.hub)).toBe(true);
    // Read for the round in hand (w.round), as the selector read it before, the one that opens looked held.
    expect(dispatcherMayTake(w, c, truck, opens, vetAllowed(w, c))).toBe(false);
  });

  it("a tender to another carrier that lapses as the next round opens gets the loop's bid, marked off the board; the selectors read the tender as it stands; a tendered load has no entry", () => {
    const w = bare();
    const { c, truck } = company(w, "DAL");
    const other = company(w, "HOU", false).c;
    const lapsing = load(w, DAL, { tenderedTo: other.id, tenderUntil: w.t + 6 * HOUR, contractId: 1 });
    const called = load(w, DAL, { tenderedTo: other.id, tenderUntil: w.t + 6 * HOUR, firstCall: { companyId: other.id, round: w.round + 1, localUntil: 0, state: "open" } }, laneOut(DAL, 600, 1200));
    const ans = dispatcherWouldBid(w, c, truck, w.t + 6 * HOUR)!;
    expect(ans.bids.map((b) => [b.loadId, b.offBoard])).toEqual([[lapsing.id, true]]);
    // The one with a first call open stays tendered: no bid, and no entry, as the board shows this company neither load.
    expect(ans.wont.has(called.id)).toBe(false);
    // Read before its minute, the tender still stands: no bid and no entry.
    const before = dispatcherWouldBid(w, c, truck, w.t + 5 * HOUR)!;
    expect(before.bids).toEqual([]);
    expect(before.wont.size).toBe(0);
    // The selectors read the tender as it stands: not takeable until it has lapsed.
    expect(takeable(w, c, truck, lapsing, truck.hub)).toBe(false);
    lapsing.tenderedTo = 0;
    expect(takeable(w, c, truck, lapsing, truck.hub)).toBe(true);
    expect(dispatcherWouldBid(w, c, truck, w.t + 6 * HOUR)!.bids.map((b) => [b.loadId, b.offBoard])).toEqual([[lapsing.id, undefined]]);
  });

  it("a load whose pickup closes by the round's minute is given up as it opens: no bid, reason closes, and takeable says no", () => {
    const w = bare();
    const { c, truck } = company(w, "DAL");
    const next = roundT(w, w.round + 1);
    const closing = load(w, DAL, { latestPickupT: next - HOUR, latestDeliveryT: next + 10 * DAY });
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.wont.get(closing.id)).toEqual({ kind: "closes" });
    expect(takeable(w, c, truck, closing, truck.hub)).toBe(false);
    // On the closing load's own terms an hour earlier the round would still take it.
    expect(dispatcherWouldBid(w, c, truck, next - 2 * HOUR)!.bids.map((b) => b.loadId)).toEqual([closing.id]);
  });

  it("an AI company, and a human company with the limits off, get no answer", () => {
    const w = bare();
    expect(dispatcherWouldBid(w, company(w, "DAL", false).c, w.trucks.at(-1)!)).toBeNull();
    w.cfg = { ...BASE, dispatcher: { ...BASE.dispatcher, limits: { ...BASE.dispatcher.limits, enabled: false } } };
    const h = company(w, "HOU");
    expect(dispatcherWouldBid(w, h.c, h.truck)).toBeNull();
  });
});

describe("part 8, case 2: the home rule's days are counted from now to when the truck is free", () => {
  it("the same truck, free at the same minute, is due home read 26 hours ahead and not read 14 hours ahead", () => {
    const w = bare();
    const { c, truck } = company(w, "DAL");
    const k = w.cfg.labor.dueHomePlan;
    expect(k.enabled).toBe(true);
    const d = w.staff[truck.driverId - 1]!;
    d.awayDays = 21 - k.leadDays - 1; // one day short of the lead
    const free = w.t + 26 * HOUR;
    expect(homePlan(w, c, truck, { at: truck, startT: free }).homewardOnly).toBe(true);
    w.t += 12 * HOUR; // the clock 12 hours on, the driver's days away unchanged until midnight
    expect(homePlan(w, c, truck, { at: truck, startT: free }).homewardOnly).toBe(false);
  });
});

describe("part 8, job C: the round's no-bid entry", () => {
  it("an idle truck with every load in reach held for local carriers gets one entry for the round, which says so; a run of them keeps only the newest", () => {
    // Every round its own entry with dispatcher.limits.record: ruleset-0280-e3.test.ts, rule 1.
    const w = bare(7, applyLevers(BASE, { "dispatcher.limits.record.enabled": false }));
    const { c, truck } = company(w, "MIA");
    standAt(truck, DAL);
    const a = load(w, DAL);
    const b = load(w, DAL, {}, laneOut(DAL, 600, 1200));
    for (let r = 0; r < 3; r++) {
      w.round++;
      a.localUntilRound = b.localUntilRound = w.round;
      expect(bidsFromStandingOrders(w, c, indexOpenLoads(w))).toEqual([]);
    }
    const runs = noBidsOf(w, c, truck.id);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ round: w.round, cause: "notDispatchers", loads: 2, n: 2, which: [{ why: "local", n: 2 }] });
    // The page's list leaves them out.
    expect(dispatchLogOf(w, c.id).some((e) => (e.kind as string) === "noBid")).toBe(false);
    // A bid ends the run: the next round with no bid writes a new entry beside the old one.
    w.round++;
    a.localUntilRound = b.localUntilRound = 0;
    expect(bidsFromStandingOrders(w, c, indexOpenLoads(w)).length).toBe(2);
    w.round++;
    a.localUntilRound = b.localUntilRound = w.round;
    bidsFromStandingOrders(w, c, indexOpenLoads(w));
    expect(noBidsOf(w, c, truck.id).map((e) => e.round)).toEqual([w.round - 2, w.round]);
  });

  it("nothing in reach, and under the floor with the load that came nearest", () => {
    // Every round its own entry with dispatcher.limits.record: ruleset-0280-e3.test.ts, rule 1.
    const w = bare(7, applyLevers(BASE, { "dispatcher.limits.record.enabled": false }));
    const { c, truck } = company(w, "DAL");
    w.round++;
    bidsFromStandingOrders(w, c, indexOpenLoads(w));
    expect(noBidsOf(w, c, truck.id).at(-1)).toMatchObject({ cause: "nothing", loads: 0 });
    const low = load(w, DAL, { ceiling: 0.5, bookNow: 0.4 });
    const lower = load(w, DAL, { ceiling: 0.2, bookNow: 0.1 }, laneOut(DAL, 600, 1200));
    w.round++;
    const ans = dispatcherWouldBid(w, c, truck, w.t)!;
    expect(ans.wont.get(low.id)?.kind).toBe("floor");
    expect(ans.wont.get(lower.id)?.kind).toBe("floor");
    bidsFromStandingOrders(w, c, indexOpenLoads(w));
    const e = noBidsOf(w, c, truck.id).at(-1)!;
    // The nearest: the load whose most it could bid came closest to its floor.
    const gap = (l: Load) => {
      const x = ans.wont.get(l.id) as Extract<NoBidWhy, { kind: "floor" }>;
      return x.floorRate - x.mostRate;
    };
    const near = gap(low) <= gap(lower) ? low : lower;
    const x = ans.wont.get(near.id) as Extract<NoBidWhy, { kind: "floor" }>;
    expect(e).toMatchObject({ cause: "floor", loads: 2, n: 2, loadId: near.id, mostRate: near.ceiling, floorRate: x.floorRate, fromPlace: near.originPlace, toPlace: near.destPlace });
    expect(x.floorRate).toBeGreaterThan(near.ceiling);
    // A run of rounds with no bid keeps one entry for the truck.
    expect(noBidsOf(w, c, truck.id)).toHaveLength(1);
  });
});

describe("part 8, job B: the week's lease minimum", () => {
  it("a week closed with the minimum unmet tells the listener the company, the truck, the week and what left its cash", () => {
    const w = bare();
    const { c, truck } = company(w, "DAL");
    const min = weeklyMinimumRentFd(w.cfg, truck);
    expect(min).toBeGreaterThan(100);
    const seen: GameEvent[] = [];
    w.listener = (e) => seen.push(e);
    w.t = 7 * DAY; // the week of days 0 to 6 closes at its end
    truck.leaseShareWeekFd = 100;
    const cash = w.ledger.balance(companyAccount(c.id));
    chargeMinimumRent(w);
    expect(seen).toEqual([{ kind: "leaseMinimum", companyId: c.id, truckId: truck.id, week: 0, minimumFd: min, paidFd: 100, takenFd: min - 100 }]);
    expect(cash - w.ledger.balance(companyAccount(c.id))).toBeCloseTo(min - 100, 6);
    // Met: no charge, no event.
    seen.length = 0;
    truck.leaseShareWeekFd = min;
    chargeMinimumRent(w);
    expect(seen).toEqual([]);
  });

  it("a delivery that waits for a receiver shut over the weekend counts on next week's minimum: the credit's week is the delivery's own", () => {
    const w = bare();
    w.cfg = { ...BASE, dispatcher: { ...BASE.dispatcher, limits: { ...BASE.dispatcher.limits, rentCredit: { enabled: true, share: 1 } } } };
    const { truck } = company(w, "DAL");
    const min = weeklyMinimumRentFd(w.cfg, truck);
    // A dry-van load out of Dallas to a town whose first-come receiver keeps weekday business hours (docks.ts
    // aroundTheClock false).
    const pick = (() => {
      for (const lane of net.lanes.filter((l) => l.origin === DAL && l.miles > 250 && l.miles < 700)) {
        const town = net.places.findIndex((p, i) => p.market === lane.dest && !aroundTheClock(w, i));
        if (town < 0) continue;
        const l = load(w, DAL, { destPlace: town, latestDeliveryT: 12 * DAY, dueT: 12 * DAY }, lane);
        const h = dockHoursAt(w, l, "delivery");
        if (h && !h.days.includes(5) && !h.days.includes(6)) return l;
        w.loads.delete(l.id);
      }
      return null;
    })();
    expect(pick).not.toBeNull();
    const l = pick!;
    expect(w.cfg.time.weekdayOfDay0).toBe(0); // day 0 a Monday: day 4 is a Friday, day 7 the next Monday
    // Friday 16:00: the truck reaches the receiver after it shuts, and unloads Monday.
    w.t = 4 * DAY + 16 * HOUR;
    const unloadT = canMake(w, truck, l).unloadT!;
    expect(Math.floor(unloadT / DAY)).toBe(7);
    expect(rentDueWeek(w, l, truck)).toEqual({ week: 1, next: true });
    expect(rentCreditFd(w, truck, l)).toBe(min);
    // With this week's minimum met by another load's share, next week's is still the load's whole credit.
    truck.leaseShareWeekFd = min;
    expect(rentCreditFd(w, truck, l)).toBe(min);
    // Tuesday morning the same load unloads the same week: this week's minimum, met, so no credit.
    w.t = 1 * DAY + 6 * HOUR;
    expect(rentDueWeek(w, l, truck)).toEqual({ week: 0, next: false });
    expect(rentCreditFd(w, truck, l)).toBe(0);
  });
});

// --- The producer's amendment 8 -------------------------------------------------------------------------------------

describe("part 8, amendment 8: what the board does not show has no entry", () => {
  it("a load tendered to another carrier or held for a brokerage's answer has no entry for any reason, and the round's no-bid entry does not count it", () => {
    const w = bare();
    const { c, truck } = company(w, "DAL");
    const other = company(w, "HOU", false).c;
    const next = roundT(w, w.round + 1);
    // Tendered past the round; tendered and lapsing as the round opens, then refused by the floor; tendered with its
    // pickup closing by the round; held for a brokerage's answer, with and without a closing pickup.
    const far = laneOut(DAL, 600, 1200);
    const tendered = load(w, DAL, { tenderedTo: other.id, tenderUntil: next + 10 * HOUR, contractId: 1 });
    const lapsingLow = load(w, DAL, { tenderedTo: other.id, tenderUntil: next, contractId: 1, ceiling: 0.2, bookNow: 0.1 }, far);
    const closing = load(w, DAL, { tenderedTo: other.id, tenderUntil: next + 10 * HOUR, contractId: 1, latestPickupT: next - HOUR, latestDeliveryT: next + 10 * DAY });
    const hold = { brokerId: other.id, until: next + 10 * HOUR, declinable: true };
    const held = load(w, DAL, { hold }, far);
    const heldClosing = load(w, DAL, { hold, latestPickupT: next - HOUR, latestDeliveryT: next + 10 * DAY });
    const ans = dispatcherWouldBid(w, c, truck)!;
    expect(ans.skip).toBeNull();
    expect(ans.bids).toEqual([]);
    for (const l of [tendered, lapsingLow, closing, held, heldClosing]) expect(ans.wont.has(l.id)).toBe(false);
    expect(ans.wont.size).toBe(0);
    // One load the board does show, under the floor: the only entry, and the only load the round's no-bid entry counts.
    const low = load(w, DAL, { ceiling: 0.3, bookNow: 0.2 });
    expect([...dispatcherWouldBid(w, c, truck)!.wont.keys()]).toEqual([low.id]);
    w.round++;
    expect(bidsFromStandingOrders(w, c, indexOpenLoads(w))).toEqual([]);
    expect(noBidsOf(w, c, truck.id).at(-1)).toMatchObject({ cause: "floor", loads: 1, n: 1, loadId: low.id });
  });
});

describe("part 8, amendment 8: the credit's weeks never lean on a truck's plan", () => {
  it("a load the truck's plan unloads next week but which can be delivered this week counts this week's minimum too: no credit when it is met", () => {
    const w = bare();
    w.cfg = { ...BASE, dispatcher: { ...BASE.dispatcher, limits: { ...BASE.dispatcher.limits, rentCredit: { enabled: true, share: 1 } } } };
    const { truck } = company(w, "DAL");
    const min = weeklyMinimumRentFd(w.cfg, truck);
    expect(min).toBeGreaterThan(0);
    // Friday morning, a dry-van load out of Dallas to a receiver on weekday hours: the fastest drive reaches it open on
    // Friday; the truck's own plan, at the legal pace with its rest, reaches it shut and unloads on Monday.
    const found = (() => {
      for (const hour of [4, 5, 6, 7, 8]) {
        w.t = 4 * DAY + hour * HOUR;
        for (const lane of net.lanes.filter((l) => l.origin === DAL && l.miles > 350 && l.miles < 800)) {
          const town = net.places.findIndex((p, i) => p.market === lane.dest && !aroundTheClock(w, i));
          if (town < 0) continue;
          const l = load(w, DAL, { destPlace: town, latestDeliveryT: 12 * DAY, dueT: 12 * DAY }, lane);
          const plan = canMake(w, truck, l).unloadT;
          if (plan !== undefined && Math.floor(plan / DAY) >= 7 && rentWeeksOf(w, l).from === 0) return l;
          w.loads.delete(l.id);
        }
      }
      return null;
    })();
    expect(found).not.toBeNull();
    const l = found!;
    expect(rentPlanNext(w, l, truck)).toBe(true);
    expect(rentWeeksOf(w, l)).toEqual({ from: 0, to: 1 });
    // Nothing paid this week: either week has the whole minimum left, and the earlier is named.
    expect(rentCreditFd(w, truck, l)).toBe(min);
    expect(rentDueWeek(w, l, truck)).toEqual({ week: 0, next: false });
    // This week's minimum met by another load's share: the share may land this week against nothing, so no credit.
    truck.leaseShareWeekFd = min;
    expect(rentCreditFd(w, truck, l)).toBe(0);
    expect(rentDueWeek(w, l, truck)).toEqual({ week: 0, next: false });
    expect(rentPlanNext(w, l, truck)).toBe(true);
  });

  it.each(WAYS)(
    "%s: four seeds, four owner-operators, 28 days, two of them run at the company's own pace on hours and speed: no load the dispatcher bid on and won delivers in a week before the first week its credit was counted over",
    (_, way) => {
      const misses: string[] = [];
      let delivered = 0;
      let early = 0;
      for (const seed of [11, 23, 37, 41]) {
        const w = createWorld({ cfg: liveWith(way), net, feeds: neutralFeeds, seed });
        populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
        const players = ["DAL", "MIA", "ATL", "CHI"].map((hub) => ownerOperator(w, hub));
        for (const { c } of players.slice(0, 2)) c.policy = { ...c.policy, hos: "always", speed: "always" };
        const mine = new Set(players.map(({ c }) => c.id));
        // The weeks the credit was counted over when the loop bid on a load, by truck and load; and the week the truck's
        // plan had it unloading.
        const spans = new Map<string, { from: number; to: number; planWeek: number | null }>();
        w.listener = (e) => {
          if (e.kind !== "delivered" || !mine.has(e.companyId)) return;
          const span = spans.get(`${e.truckId}:${e.loadId}`);
          if (!span) return;
          delivered++;
          const week = rentWeekOfT(w, w.t);
          if (span.planWeek !== null && week < span.planWeek) early++;
          if (week < span.from) misses.push(`seed ${seed} truck ${e.truckId} load ${e.loadId}: delivered in week ${week}, counted from week ${span.from}`);
        };
        const end = w.t + 28 * DAY;
        while (w.t < end) {
          stepWithRound(w, () => {
            for (const { c, truck } of players) {
              for (const b of dispatcherWouldBid(w, c, truck, w.t)!.bids) {
                const l = w.loads.get(b.loadId)!;
                const plan = canMake(w, truck, l).unloadT;
                spans.set(`${truck.id}:${l.id}`, { ...rentWeeksOf(w, l), planWeek: plan === undefined ? null : rentWeekOfT(w, plan) });
              }
            }
          });
        }
      }
      expect(misses).toEqual([]);
      expect(delivered).toBeGreaterThan(80);
      // The plan is no such bound: some of these loads delivered in a week before the one their truck's plan named.
      expect(early).toBeGreaterThan(0);
    },
    600_000,
  );
});

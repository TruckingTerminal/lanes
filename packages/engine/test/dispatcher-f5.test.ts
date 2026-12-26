import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, LEVERS_BEFORE_2026_12_26, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB, PLACE_ROUTES_MAX, placeRoute, ROAD_ROUTES_MAX } from "@lanes/data";
import {
  addTruck,
  applyAction,
  attachTruck,
  bidsFromStandingOrders,
  cardBreakEvenAt,
  companyAccount,
  createWorld,
  desperation,
  desperationAt,
  detachTruck,
  dispatchLogOf,
  dispatchPlan,
  emptyRunCost,
  formCompany,
  indexOpenLoads,
  logCapOf,
  logDispatch,
  noLoadFor,
  noShow,
  payingMoves,
  placeMiles,
  MANUAL_BID_MAX_DEADHEAD_MI,
  pruneDispatchLog,
  reachLimit,
  rentCreditFd,
  rentDueWeek,
  stepHour,
  teamOf,
  trucksNamed,
  trueBreakEven,
  truckFloor,
  weeklyMinimumRentFd,
  type Action,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch F, engine side, part 5: the run test's cash cap reads what the run takes from cash; the run's
 * count holds a load to the truck's reach from the hub and prices its floor as the truck will stand on arrival; the rent
 * credit is the least left over the weeks a load's share can post in; a posted move goes with the truck's company and
 * the owner's act is read before it is applied; the stored log is pruned daily and capped per truck; the route caches
 * are bounded; a no-show restarts the idle clock; a truck the region holds is not counted as capacity; and the owner's
 * booking for a truck on a job is priced from where it will be free.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const DAY = LIVE.time.gameMinutesPerDay;
const S = LIVE.costs.npcLeaseShareOfGross;

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's switches start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on since 0.27.0, which would run each rule's tests under all the others. The live set itself is
// held in live-levers.test.ts.
const cfgWith = (limits: Limits = {}, over: Partial<EconomyConfig> = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: economyConfig.board.scanFromTruck, roadMilesHuman: economyConfig.board.roadMilesHuman },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, defaultRegionMi: null, ...limits } },
  ...over,
});
const PAYS: Limits = { enabled: true, repositionPays: true };
const RENT: Limits = { rentCredit: { enabled: true, share: 1 } };
const TO = (hub: number): StandingOrder => ({ kind: "reposition", afterIdleRounds: 0, to: { hubId: net.hubs[hub]!.id } });
const LOOK = (mi = 150): StandingOrder => ({ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: mi });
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

function load(w: World, origin: number, dest: number, over: Partial<Load> = {}): Load {
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A lane out of a hub of 150 to 600 miles, ending as near Dallas as any. */
const laneFrom = (o: number) => net.lanes.filter((l) => l.origin === o && l.miles > 150 && l.miles < 600).sort((a, b) => hubMiles({ net } as World, a.dest, DAL) - hubMiles({ net } as World, b.dest, DAL))[0]!;
/** A hub 200 to 350 hub miles from Dallas with lanes out of it. */
const far = net.hubs.map((_, j) => j).filter((j) => j !== DAL && hubMiles({ net } as World, DAL, j) > 200 && hubMiles({ net } as World, DAL, j) <= 350 && laneFrom(j)).sort((a, b) => hubMiles({ net } as World, DAL, a) - hubMiles({ net } as World, DAL, b))[0]!;
const ofKind = <K extends DispatchLogEntry["kind"]>(w: World, c: Company, kind: K) => dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: K }> => e.kind === kind);
const notice = (w: World): NonNullable<Truck["moveNotice"]> => ({ round: w.round + 1, hub: far, postedRound: w.round, emptyMi: 250, payingLoads: 1, dueT: w.t + 12 * 60, costFd: 400, cashFd: 300, via: "order" });

describe("item 1: the cash cap tests what the run takes from cash", () => {
  it("an owner who drives: a share between the run's cash take and its cost passes; one under its cash take fails", () => {
    const at = (share: (r: { costFd: number; cashFd: number }, cash: number) => number) => {
      const w = world(cfgWith(PAYS));
      const { c, truck } = carrier(w, "Cash Freight", true, [LOOK(), TO(far)]);
      load(w, far, laneFrom(far).dest);
      const r = emptyRunCost(w, truck, truck.hub, far);
      const cash = w.ledger.balance(companyAccount(c.id));
      w.cfg = cfgWith({ ...PAYS, emptyRun: { paysShare: 1, cashShare: share(r, cash), maxMi: 400 } });
      return { r, fails: payingMoves(w, c, truck).fails(far) };
    };
    const mid = at((r, cash) => (r.cashFd + r.costFd) / 2 / cash);
    // The owner's draw stays in the company: the run takes less from cash than its cost.
    expect(mid.r.cashFd).toBeLessThan(mid.r.costFd);
    expect(mid.fails).toBeNull();
    expect(at((r, cash) => (r.cashFd / cash) * 0.99).fails).toBe("cash");
    expect(at((r, cash) => (r.cashFd / cash) * 1.01).fails).toBeNull();
  });
});

describe("items 2 and 11: a load counts for a run only if the dispatcher could take it once there", () => {
  /** A place of market `far` at least `minMi` estimated miles from its hub's own place, and those miles. */
  const outer = (minMi: number) => {
    const from = PLACE_OF_HUB[far]!;
    const i = net.places.map((p, k) => ({ p, k })).filter((x) => x.p.market === far && placeMiles({ net } as World, from, x.k) > minMi).sort((a, b) => placeMiles({ net } as World, from, a.k) - placeMiles({ net } as World, from, b.k))[0];
    return i ? { place: i.k, mi: placeMiles({ net } as World, from, i.k) } : null;
  };

  it("within the truck's reach from the hub's town: counted; past it: not", () => {
    const o = outer(160)!;
    expect(o).not.toBeNull();
    const count = (orders: StandingOrder[], originPlace: number) => {
      const w = world(cfgWith(PAYS));
      const { c, truck } = carrier(w, "Reach Freight", true, orders);
      load(w, far, laneFrom(far).dest, { originPlace });
      return payingMoves(w, c, truck).count(far);
    };
    expect(count([LOOK(), TO(far)], PLACE_OF_HUB[far]!)).toBe(1);
    expect(count([LOOK(150), TO(far)], o.place)).toBe(0);
    expect(count([LOOK(Math.ceil(o.mi) + 5), TO(far)], o.place)).toBe(1);
  });

  it("no bid or bookNow order: the owner's hand limit (300 miles) from the hub's town", () => {
    expect(MANUAL_BID_MAX_DEADHEAD_MI).toBe(300);
    const from = PLACE_OF_HUB[far]!;
    const at = (lo: number, hi: number) => net.hubs.map((_, j) => PLACE_OF_HUB[j]!).find((p) => placeMiles({ net } as World, from, p) > lo && placeMiles({ net } as World, from, p) < hi)!;
    const inside = at(200, 295);
    const outside = at(305, 420);
    expect(inside).toBeDefined();
    expect(outside).toBeDefined();
    const count = (originPlace: number) => {
      const w = world(cfgWith(PAYS));
      const { c, truck } = carrier(w, "Hand Freight", true, [TO(far)]);
      expect(reachLimit(w, c, truck)).toBeNull();
      load(w, far, laneFrom(far).dest, { originPlace });
      return payingMoves(w, c, truck).count(far);
    };
    expect(count(from)).toBe(1);
    expect(count(inside)).toBe(1);
    expect(count(outside)).toBe(0);
  });

  it("the floor is priced as the truck will stand on arrival: the idle part at 0, the driver's days away as now", () => {
    const w = world(cfgWith(PAYS));
    const { c, truck } = carrier(w, "Floor Freight", true, [LOOK(), TO(far), { kind: "floor", breakEvenPlusPct: 0.5 }]);
    w.t = 5 * DAY;
    truck.idleSinceT = w.t - 200 * 60; // long idle: desperation now is at its full
    const l = load(w, far, laneFrom(far).dest);
    const team = teamOf(w, c);
    const be = trueBreakEven(w, truck, l, emptyRunCost(w, truck, truck.hub, far).mi, 0, team.foresightDays, team.reloadWeight);
    expect(desperation(w, c, truck)).toBeGreaterThan(0);
    expect(desperationAt(w, c, truck, far, false)).toBe(0);
    const now = truckFloor(w, c, truck, l, be);
    const arrival = truckFloor(w, c, truck, l, be, 0);
    expect(arrival).toBeCloseTo(be * 1.5, 9);
    expect(now).toBeLessThan(arrival);
    l.ceiling = (now + arrival) / 2; // pays at today's desperation, not on arrival
    expect(payingMoves(w, c, truck).count(far)).toBe(0);
    l.ceiling = arrival + 0.01;
    expect(payingMoves(w, c, truck).count(far)).toBe(1);
    // The driver's days away count as now.
    l.ceiling = (now + arrival) / 2;
    const k = w.cfg.bookNow.desperation;
    w.staff[truck.driverId - 1]!.awayDays = k.awayAfterDays + k.awayDays;
    expect(desperationAt(w, c, truck, far, false)).toBe(1);
    expect(payingMoves(w, c, truck).count(far)).toBe(1);
  });
});

describe("item 3: the rent credit is the least left over the weeks a load's share can post in", () => {
  const setup = () => {
    const w = world(cfgWith(RENT));
    const { truck } = carrier(w, "Rent Freight", true, [BID]);
    const min = weeklyMinimumRentFd(w.cfg, truck);
    expect(min).toBeGreaterThan(100);
    return { w, truck, min, lane: laneFrom(DAL) };
  };

  it("a minimum covered this week: a load that can deliver before the week turns and is due after it gets no credit", () => {
    const { w, truck, min, lane } = setup();
    w.t = 1 * DAY;
    truck.leaseShareWeekFd = min;
    const l = load(w, DAL, lane.dest, { latestDeliveryT: 9 * DAY, dueT: 9 * DAY });
    expect(rentCreditFd(w, truck, l)).toBe(0);
    expect(rentDueWeek(w, l, truck)).toEqual({ week: 0, next: false });
    // Without a truck, the week of its "Deliver by", as before.
    expect(rentDueWeek(w, l)).toEqual({ week: 1, next: true });
  });

  it("the same load when it cannot deliver before the week turns: next week's left", () => {
    const { w, truck, min, lane } = setup();
    w.t = 7 * DAY - 60; // an hour before the week turns: the load can't be delivered in this week
    truck.leaseShareWeekFd = min;
    const l = load(w, DAL, lane.dest, { latestDeliveryT: 9 * DAY, dueT: 9 * DAY });
    expect(rentCreditFd(w, truck, l)).toBe(min);
    expect(rentDueWeek(w, l, truck)).toEqual({ week: 1, next: true });
    // Ready only next week: the same.
    w.t = 1 * DAY;
    const later = load(w, DAL, lane.dest, { readyT: 8 * DAY, latestDeliveryT: 9 * DAY, dueT: 9 * DAY });
    expect(rentCreditFd(w, truck, later)).toBe(min);
  });

  it("nothing paid this week: this week's left (the earliest week on a tie)", () => {
    const { w, truck, min, lane } = setup();
    w.t = 1 * DAY;
    const thisWeek = load(w, DAL, lane.dest, { latestDeliveryT: 3 * DAY, dueT: 3 * DAY });
    const spans = load(w, DAL, lane.dest, { latestDeliveryT: 9 * DAY, dueT: 9 * DAY });
    expect(rentCreditFd(w, truck, thisWeek)).toBe(min);
    expect(rentCreditFd(w, truck, spans)).toBe(min);
    expect(rentDueWeek(w, spans, truck)).toEqual({ week: 0, next: false });
    truck.leaseShareWeekFd = 40;
    expect(rentCreditFd(w, truck, spans)).toBe(min - 40);
  });

  it("a held load counts in each week it can post in", () => {
    const { w, truck, min, lane } = setup();
    w.t = 1 * DAY;
    truck.leaseShareWeekFd = 40;
    // Held, due next week but able to deliver this week: counted in both.
    const held = load(w, DAL, lane.dest, { status: "assigned", clearedRate: 0.1, latestDeliveryT: 9 * DAY, dueT: 9 * DAY });
    truck.nextLoadId = held.id;
    const h = S * 0.1 * held.miles;
    const thisWeek = load(w, DAL, lane.dest, { latestDeliveryT: 3 * DAY, dueT: 3 * DAY });
    const nextOnly = load(w, DAL, lane.dest, { readyT: 8 * DAY, latestDeliveryT: 10 * DAY, dueT: 10 * DAY });
    expect(rentCreditFd(w, truck, thisWeek)).toBeCloseTo(min - 40 - h, 9);
    expect(rentCreditFd(w, truck, nextOnly)).toBeCloseTo(min - h, 9);
    // A held load is not counted against itself: the least of this week's (paid 40) and next week's.
    expect(rentCreditFd(w, truck, held)).toBe(min - 40);
  });
});

describe("item 4: a posted move goes with the truck's company", () => {
  it("cleared when the truck leaves the fleet and when it joins another", () => {
    const w = world(cfgWith(PAYS));
    const { truck } = carrier(w, "Fleet Freight", true, [LOOK(), TO(far)]);
    const other = carrier(w, "Other Freight", true, []);
    truck.moveNotice = notice(w);
    detachTruck(w, truck);
    expect(truck.moveNotice).toBeUndefined();
    truck.moveNotice = notice(w);
    attachTruck(w, truck, other.c.id);
    expect(truck.moveNotice).toBeUndefined();
  });

  it("a returned player lease: the notice is cleared and the lessee's own act logs its withdrawal", () => {
    const w = world(cfgWith(PAYS));
    const lessor = carrier(w, "Lessor Freight", true, [], "owned");
    const t = addTruck(w, lessor.c, "owned", "workhorse", "van");
    const lessee = carrier(w, "Lessee Freight", true, [LOOK(), TO(far)]);
    expect(applyAction(w, lessor.c.id, { type: "offer_lease", truckId: t.id, weeklyFd: 500, minWeeks: 1 }).ok).toBe(true);
    expect(applyAction(w, lessee.c.id, { type: "take_lease", offerId: w.leaseOffers.at(-1)!.id }).ok).toBe(true);
    expect(t.companyId).toBe(lessee.c.id);
    t.moveNotice = notice(w);
    expect(applyAction(w, lessee.c.id, { type: "return_lease", truckId: t.id })).toEqual({ ok: true });
    expect(t.companyId).toBe(lessor.c.id);
    expect(t.moveNotice).toBeUndefined();
    const withdrawn = ofKind(w, lessee.c, "notice").filter((e) => e.step === "withdraw");
    expect(withdrawn).toHaveLength(1);
    expect(withdrawn[0]).toMatchObject({ cause: "owner", truckId: t.id, hub: far });
    expect(ofKind(w, lessor.c, "notice")).toEqual([]);
  });

  it("the trucks an action names under any field", () => {
    const w = world(cfgWith(PAYS));
    const { c, truck } = carrier(w, "Named Freight", true, []);
    const driver = w.staff[truck.driverId - 1]!;
    const held = load(w, DAL, laneFrom(DAL).dest, { status: "assigned", carrierId: c.id, truckId: truck.id });
    const ids = (a: Action) => trucksNamed(w, a).map((t) => t.id);
    expect(ids({ type: "park_truck", truckId: truck.id })).toEqual([truck.id]);
    expect(ids({ type: "release_load", loadId: held.id })).toEqual([truck.id]);
    expect(ids({ type: "release_staff", staffId: driver.id })).toEqual([truck.id]);
    expect(ids({ type: "assign_driver", staffId: driver.id, truckId: truck.id })).toEqual([truck.id]);
    expect(ids({ type: "set_staff_pay", staffId: driver.id, pay: 0.7 })).toEqual([]);
    if (truck.trailerId) expect(ids({ type: "scrap_trailer", trailerId: truck.trailerId })).toEqual([truck.id]);
    expect(ids({ type: "wait" })).toEqual([]);
  });

  it("an act on another of the company's trucks leaves a notice alone; a refused act clears none", () => {
    const w = world(cfgWith(PAYS));
    const { c, truck } = carrier(w, "Two Freight", true, [LOOK(), TO(far)]);
    const second = addTruck(w, c, "owned", "workhorse", "van");
    truck.moveNotice = notice(w);
    applyAction(w, c.id, { type: "park_truck", truckId: second.id });
    expect(truck.moveNotice).toBeDefined();
    expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "NOWHERE" }).ok).toBe(false);
    expect(truck.moveNotice).toBeDefined();
    expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "HOU" })).toEqual({ ok: true });
    expect(truck.moveNotice).toBeUndefined();
  });
});

describe("item 5: the stored log is bounded for every company", () => {
  const entry = (t: number, truckId: number): DispatchLogEntry => ({ kind: "hand", t, truckId, loadId: 1, rate: 2, breakEven: 1, netFd: 1 });

  it("logPerTruck is 40 in the base beside logCap; a company keeps min(logCap, 40 × its trucks), the oldest dropped first", () => {
    expect(LIVE.dispatcher.limits.logPerTruck).toBe(40);
    // The levers before 2026-12-26: the log's cap is read on five trucks, and with the fees on a company that hasn't filed runs three.
    const before = (limits: Limits) => applyLevers(cfgWith(limits), LEVERS_BEFORE_2026_12_26);
    const w = world(before({ enabled: true }));
    const { c, truck } = carrier(w, "Log Freight", true, []);
    expect(logCapOf(w, c)).toBe(40);
    for (let i = 0; i < 50; i++) logDispatch(w, c, entry(w.t + i, truck.id));
    const list = dispatchLogOf(w, c.id);
    expect(list).toHaveLength(40);
    expect(list[0]!.t).toBe(w.t + 10);
    for (let i = 0; i < 4; i++) addTruck(w, c, "owned", "workhorse", "van");
    expect(logCapOf(w, c)).toBe(200);
    w.cfg = before({ enabled: true, logCap: 120 });
    expect(logCapOf(w, c)).toBe(120);
    // A config without the key keeps only logCap.
    const { logPerTruck: _, ...older } = w.cfg.dispatcher.limits;
    w.cfg = { ...w.cfg, dispatcher: { ...w.cfg.dispatcher, limits: { ...older, logCap: 300 } } };
    expect(logCapOf(w, c)).toBe(300);
  });

  it("once a game day: every company's list drops what is past logDays, and a company that left the market has none", () => {
    const w = world(cfgWith({ enabled: true }));
    const quiet = carrier(w, "Quiet Freight", true, []);
    const gone = carrier(w, "Gone Freight", true, []);
    logDispatch(w, quiet.c, entry(w.t, quiet.truck.id));
    logDispatch(w, gone.c, entry(w.t, gone.truck.id));
    gone.c.retiredDay = 0;
    w.t += (LIVE.dispatcher.limits.logDays + 1) * DAY;
    expect(w.dispatchLog!.byCompany[quiet.c.id]).toHaveLength(1); // stored until the day's housekeeping
    pruneDispatchLog(w);
    expect(w.dispatchLog!.byCompany[quiet.c.id]).toBeUndefined();
    expect(w.dispatchLog!.byCompany[gone.c.id]).toBeUndefined();
    // The day's end runs it.
    const w2 = world(cfgWith({ enabled: true }));
    const q2 = carrier(w2, "Quiet Freight", true, []);
    logDispatch(w2, q2.c, entry(w2.t, q2.truck.id));
    w2.t += (LIVE.dispatcher.limits.logDays + 1) * DAY;
    expect(w2.dispatchLog!.byCompany[q2.c.id]).toHaveLength(1);
    for (let h = 0; h < 24; h++) stepHour(w2);
    expect(w2.dispatchLog!.byCompany[q2.c.id]).toBeUndefined();
  });
});

describe("item 7: the road caches are bounded", () => {
  it("at most the set number of routes each, the oldest dropped first; a route read again after it was dropped equals the first", () => {
    expect(PLACE_ROUTES_MAX).toBe(16_384);
    expect(ROAD_ROUTES_MAX).toBe(16_384);
    const n = buildNetwork(hubs, LIVE);
    n.placeRoutesMax = 3;
    n.roads.routesMax = 3;
    const from = PLACE_OF_HUB[DAL]!;
    const to = net.places.map((_, k) => k).filter((k) => k !== from && net.places[k]!.market !== DAL).slice(0, 8);
    const first = placeRoute(n, from, to[0]!)!;
    expect(first).not.toBeNull();
    const copy = { miles: first.miles, hours: first.hours, tollFd: first.tollFd, highwayMi: first.highwayMi, edges: [...first.edges], cum: [...first.cum] };
    for (const b of to.slice(1)) placeRoute(n, from, b);
    expect(n.placeRoutes.size).toBeLessThanOrEqual(3);
    expect(n.placeRoutes.has(from * 1_000_000 + to[0]!)).toBe(false);
    expect(n.roads.routesKept).toBeLessThanOrEqual(3);
    const again = placeRoute(n, from, to[0]!)!;
    expect(again).not.toBe(first);
    expect({ miles: again.miles, hours: again.hours, tollFd: again.tollFd, highwayMi: again.highwayMi, edges: [...again.edges], cum: [...again.cum] }).toEqual(copy);
    // And the same as an unbounded network's.
    const wide = placeRoute(buildNetwork(hubs, LIVE), from, to[0]!)!;
    expect([...wide.edges]).toEqual(copy.edges);
    expect(wide.miles).toBe(copy.miles);
  });
});

describe("item 8: a missed pickup restarts the no-load clock", () => {
  it("a human company's truck: the clock starts at the no-show; an AI company's: unchanged", () => {
    for (const human of [true, false]) {
      const w = world(cfgWith({ enabled: true }));
      const { c, truck } = carrier(w, human ? "Late Freight" : "Bot Freight", human, []);
      w.t = 3 * DAY;
      truck.idleSinceT = w.t - 30 * 60;
      const l = load(w, far, laneFrom(far).dest, { status: "assigned", carrierId: c.id, truckId: truck.id, latestPickupT: w.t - 60, latestDeliveryT: w.t + 2 * DAY });
      truck.loadId = l.id;
      truck.status = "toPickup";
      noShow(w, l);
      expect(truck.loadId).toBeNull();
      if (human) {
        expect(truck.sitSinceT).toBe(w.t);
        truck.status = "idle";
        expect(noLoadFor(w, truck)!.hours).toBe(0);
      } else expect(truck.sitSinceT).toBeUndefined();
    }
  });
});

describe("item 9: a truck only the region holds is not idle capacity", () => {
  it("every load in reach refused for the region and none bid on: priced out this round; the limits off, it bids", () => {
    for (const on of [true, false]) {
      const w = world(cfgWith({ enabled: on, defaultRegionMi: 50 }));
      const { c, truck } = carrier(w, "Region Freight", true, [BID]);
      const lane = net.lanes.filter((l) => l.origin === DAL && hubMiles(w, l.dest, DAL) > 300).sort((x, y) => x.miles - y.miles)[0]!;
      load(w, DAL, lane.dest);
      w.round = 3;
      const bids = bidsFromStandingOrders(w, c, indexOpenLoads(w));
      if (on) {
        expect(bids).toEqual([]);
        expect(truck.pricedOutRound).toBe(3);
      } else {
        expect(bids).toHaveLength(1);
        expect(truck.pricedOutRound).not.toBe(3);
      }
    }
  });
});

describe("item 10: the owner's booking for a truck on a job is priced from where it will be free", () => {
  it("the hand entry's break-even is the card's from the truck's free place", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Ahead Freight", true, []);
    const first = net.lanes.filter((l) => l.origin === DAL && l.miles > 120 && l.miles < 260).sort((a, b) => a.miles - b.miles)[0]!;
    const a = load(w, DAL, first.dest);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: a.id })).toEqual({ ok: true });
    stepHour(w);
    stepHour(w);
    const plan = dispatchPlan(w, truck);
    expect(plan).not.toBeNull();
    expect(plan!.at.place).not.toBe(truck.place);
    const b = load(w, first.dest, laneFrom(first.dest).dest);
    const team = teamOf(w, c);
    const fromFree = cardBreakEvenAt(w, plan!.at, b, team);
    const fromHere = cardBreakEvenAt(w, truck, b, team);
    expect(fromFree).not.toBeCloseTo(fromHere, 6);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: b.id })).toEqual({ ok: true });
    const hand = ofKind(w, c, "hand").find((e) => e.loadId === b.id)!;
    expect(hand.breakEven).toBeCloseTo(fromFree, 9);
  });
});

describe("part 5b: the log keeps a booking's entry while its load is on the truck", () => {
  const other = (t: number, truckId: number): DispatchLogEntry => ({ kind: "reposition", t, truckId, hub: 0, via: "order" });
  const setup = () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Kept Freight", true, []);
    const l = load(w, DAL, laneFrom(DAL).dest, { status: "assigned", carrierId: c.id, truckId: truck.id });
    truck.loadId = l.id;
    const ahead = load(w, laneFrom(DAL).dest, laneFrom(laneFrom(DAL).dest).dest, { status: "assigned", carrierId: c.id, truckId: truck.id });
    truck.nextLoadId = ahead.id;
    logDispatch(w, c, { kind: "book", t: w.t, truckId: truck.id, loadId: l.id, via: "bookNow", rate: 2, breakEven: 1, netFd: 1 });
    logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: ahead.id, order: 0, atFloor: false, result: "won", rate: 2, breakEven: 1, netFd: 1 });
    return { w, c, truck, l, ahead };
  };
  const find = (w: World, c: Company, loadId: number) => dispatchLogOf(w, c.id).find((e) => "loadId" in e && e.loadId === loadId);

  it("past the cap: the booking and the won bid of loads still on the truck stay, the oldest of the others go, and the list holds the cap", () => {
    const { w, c, truck, l, ahead } = setup();
    const cap = logCapOf(w, c);
    for (let i = 1; i <= cap + 25; i++) logDispatch(w, c, other(w.t + i, truck.id));
    const list = w.dispatchLog!.byCompany[c.id]!;
    expect(list).toHaveLength(cap);
    expect(find(w, c, l.id)).toMatchObject({ kind: "book" });
    expect(find(w, c, ahead.id)).toMatchObject({ kind: "bid", result: "won" });
    expect(list.at(-1)!.t).toBe(w.t + cap + 25);
    expect(list[2]!.t).toBe(w.t + 25 + 3); // the 27 oldest others went, the two kept entries in their place
    // Delivered: off the truck, its entry goes at the next write like any other.
    truck.loadId = null;
    l.status = "delivered";
    logDispatch(w, c, other(w.t + cap + 26, truck.id));
    expect(find(w, c, l.id)).toBeUndefined();
    expect(find(w, c, ahead.id)).toBeDefined();
    expect(w.dispatchLog!.byCompany[c.id]!).toHaveLength(cap);
  });

  it("past logDays: kept while its load is on the truck, dropped by the day's prune once it is off", () => {
    const { w, c, truck, l, ahead } = setup();
    w.t += (LIVE.dispatcher.limits.logDays + 1) * DAY;
    for (let i = 0; i < 5; i++) logDispatch(w, c, other(w.t + i, truck.id));
    pruneDispatchLog(w);
    expect(w.dispatchLog!.byCompany[c.id]!).toHaveLength(7);
    expect(w.dispatchLog!.byCompany[c.id]!.find((e) => "loadId" in e && e.loadId === l.id)).toBeDefined();
    truck.loadId = null;
    delete truck.nextLoadId;
    pruneDispatchLog(w);
    const list = w.dispatchLog!.byCompany[c.id]!;
    expect(list).toHaveLength(5);
    expect(list.some((e) => "loadId" in e && (e.loadId === l.id || e.loadId === ahead.id))).toBe(false);
    expect(list.length).toBeLessThanOrEqual(logCapOf(w, c));
  });
});

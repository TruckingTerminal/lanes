import { describe, expect, it } from "vitest";
import { economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  bidsFromStandingOrders,
  companyAccount,
  createWorld,
  desperation,
  desperationAt,
  desperationParts,
  dispatchLogOf,
  endsInRegion,
  endsInRegionAt,
  formCompany,
  homeMiles,
  homeMilesKnown,
  indexOpenLoads,
  noLoadFor,
  payingMoves,
  placeEndsInRegion,
  placeEndsInRegionAt,
  reachMult,
  regionMeasure,
  stepHour,
  truckFloor,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, placeMiles, seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch F, engine side, part 6: the home region measured on towns (region.ts); one clock eases the floor
 * and widens the reach (standingOrders.ts desperationParts); a truck due home runs empty only toward home; and a sitting
 * truck's reason counts the loads that open on a later day (truckSits.ts WhySits.later).
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const placeIdx = (name: string, state: string) => net.places.findIndex((p) => p.name === name && p.state === state);
const DAL = hubIdx("DAL");
const OKC = hubIdx("OKC");
const SAT = hubIdx("SAT");
const HOU = hubIdx("HOU");
const LIT = hubIdx("LIT");
const DAY = LIVE.time.gameMinutesPerDay;
const DALLAS = PLACE_OF_HUB[DAL]!;
// The third preview's towns (QA, Dallas home, region 300).
const NASHVILLE = placeIdx("Nashville", "TN");
const HOPKINSVILLE = placeIdx("Hopkinsville", "KY");
const SALEM = placeIdx("Salem", "MO");
const UNION_CITY = placeIdx("Union City", "TN");
const EVANSVILLE = placeIdx("Evansville", "IN");
const MEMPHIS = placeIdx("Memphis", "TN");

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's limits start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on since 0.27.0, which would run each rule's tests under all the others. The scan from the truck's
// town and road miles are on here (their live values), since the region reads the company's own empty-mile measure and
// the QA cases stand in towns their markets' scan does not reach; a test that needs road miles off says so.
const cfgWith = (limits: Limits = {}, over: Partial<EconomyConfig> = {}, road = true): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: road },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, defaultRegionMi: null, ...limits } },
  ...over,
});
const REGION = (mi: number | null = 300): Limits => ({ enabled: true, defaultRegionMi: mi });
const BID = (mi = 300): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct: 0.1 } });
const LOOK = (mi = 150): StandingOrder => ({ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: mi });
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.1 };

function carrier(w: World, human: boolean, orders: StandingOrder[], lease: "npc" | "owned" = "owned"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: human ? "Town Freight" : "Town Bots", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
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

/** Puts an idle truck in a town (its market as the place files it), idle since `idleHours` ago. */
function standIn(w: World, t: Truck, place: number, idleHours = 0): void {
  t.place = t.targetPlace = place;
  t.hub = t.targetHub = net.places[place]!.market;
  t.idleSinceT = w.t - idleHours * 60;
}

/** A load between two towns, filed under their markets, on the markets' lane. */
function load(w: World, from: number, to: number, over: Partial<Load> = {}): Load {
  const origin = net.places[from]!.market;
  const dest = net.places[to]!.market;
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest)!;
  const miles = Math.round(placeLegMiles(w, from, to));
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

const bidOn = (w: World, c: Company, l: Load) => bidsFromStandingOrders(w, c, indexOpenLoads(w)).some((b) => b.loadId === l.id);
const ofKind = <K extends DispatchLogEntry["kind"]>(w: World, c: Company, kind: K) => dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: K }> => e.kind === kind);

describe("R1: the home region is measured on towns", () => {
  it("the QA towns: each delivery town and its market sit on either side of the line", () => {
    const w = world(cfgWith(REGION()));
    const { c } = carrier(w, true, [BID()]);
    for (const p of [NASHVILLE, HOPKINSVILLE, SALEM, UNION_CITY, EVANSVILLE, MEMPHIS]) expect(p).toBeGreaterThanOrEqual(0);
    // Salem files under St. Louis, whose own town is farther from Dallas than Nashville; Salem itself is nearer.
    const stlTown = PLACE_OF_HUB[net.places[SALEM]!.market]!;
    expect(homeMiles(w, c, SALEM)).toBeLessThan(homeMiles(w, c, NASHVILLE));
    expect(homeMiles(w, c, stlTown)).toBeGreaterThan(homeMiles(w, c, NASHVILLE));
    // Union City files under Memphis, which is nearer Dallas than Union City itself.
    expect(net.places[UNION_CITY]!.market).toBe(net.places[MEMPHIS]!.market);
    expect(homeMiles(w, c, MEMPHIS)).toBeLessThan(homeMiles(w, c, UNION_CITY));
  });

  it("QA case 1: a truck at Nashville bids Hopkinsville to Salem, which ends nearer home than it stands", () => {
    const w = world(cfgWith(REGION()));
    const { c, truck } = carrier(w, true, [BID()]);
    standIn(w, truck, NASHVILLE);
    const l = load(w, HOPKINSVILLE, SALEM);
    expect(placeEndsInRegion(w, c, NASHVILLE, SALEM)).toBe(true);
    // Measured on the two markets' own towns (the hub wrapper), the run does not end nearer home.
    expect(endsInRegion(w, c, truck.hub, l.dest)).toBe(false);
    expect(bidOn(w, c, l)).toBe(true);
    expect(ofKind(w, c, "passed").some((e) => e.limit === "region")).toBe(false);
  });

  it("QA case 2: a truck at Union City bids Evansville to Memphis, nearer home than the town it stands in", () => {
    const w = world(cfgWith(REGION()));
    const { c, truck } = carrier(w, true, [BID()]);
    standIn(w, truck, UNION_CITY);
    const l = load(w, EVANSVILLE, MEMPHIS);
    expect(truck.hub).toBe(l.dest); // the truck's market is the delivery's market
    expect(placeEndsInRegion(w, c, UNION_CITY, MEMPHIS)).toBe(true);
    expect(endsInRegion(w, c, truck.hub, l.dest)).toBe(false);
    expect(bidOn(w, c, l)).toBe(true);
  });

  it("inside the radius by its town and outside by its market, and the reverse", () => {
    const w = world(cfgWith(REGION()));
    const { c } = carrier(w, true, [BID()]);
    const stl = net.places[SALEM]!.market;
    const bna = net.places[HOPKINSVILLE]!.market;
    // From the home town itself, "nearer home than it starts" never holds: only the radius decides.
    const salem = homeMiles(w, c, SALEM);
    const stlTown = homeMiles(w, c, PLACE_OF_HUB[stl]!);
    expect(salem).toBeLessThan(stlTown);
    const r1 = Math.round((salem + stlTown) / 2);
    expect(placeEndsInRegionAt(w, c, DALLAS, SALEM, r1)).toBe(true);
    expect(endsInRegionAt(w, c, DAL, stl, r1)).toBe(false);
    const hop = homeMiles(w, c, HOPKINSVILLE);
    const bnaTown = homeMiles(w, c, PLACE_OF_HUB[bna]!);
    expect(hop).toBeGreaterThan(bnaTown);
    const r2 = Math.round((hop + bnaTown) / 2);
    expect(placeEndsInRegionAt(w, c, DALLAS, HOPKINSVILLE, r2)).toBe(false);
    expect(endsInRegionAt(w, c, DAL, bna, r2)).toBe(true);
    expect(placeEndsInRegionAt(w, c, DALLAS, HOPKINSVILLE, null)).toBe(true);
  });

  it("the miles are the company's own: road miles with board.roadMilesHuman, the estimate without", () => {
    const road = world(cfgWith(REGION()));
    const a = carrier(road, true, [BID()]).c;
    expect(homeMiles(road, a, SALEM)).toBe(placeLegMiles(road, DALLAS, SALEM));
    // Road miles off for this test: the quick estimate.
    const est = world(cfgWith(REGION(), {}, false));
    const b = carrier(est, true, [BID()]).c;
    expect(homeMiles(est, b, SALEM)).toBe(placeMiles(est, DALLAS, SALEM));
    // An AI company reads the estimate as well.
    const bots = carrier(road, false, [BID()]).c;
    expect(homeMiles(road, bots, SALEM)).toBe(placeMiles(road, DALLAS, SALEM));
    expect(homeMiles(road, a, DALLAS)).toBe(0);
  });

  it("the road table holds one number a place, filled as asked, and outlives the route cache", () => {
    const w = world(cfgWith(REGION()));
    const { c } = carrier(w, true, [BID()]);
    const before = homeMilesKnown(w, c);
    const far = net.places.findIndex((p, i) => i !== DALLAS && p.state === "ME");
    const first = homeMiles(w, c, far);
    expect(homeMilesKnown(w, c)).toBe(before + 1);
    expect(homeMiles(w, c, far)).toBe(first);
    expect(homeMilesKnown(w, c)).toBe(before + 1);
    w.net.placeRoutes.clear();
    expect(homeMiles(w, c, far)).toBe(first);
    expect(homeMilesKnown(w, c)).toBe(before + 1);
  });

  it("the run test reads the target hub's own town from the truck's", () => {
    const w = world(cfgWith({ ...REGION(), repositionPays: true }));
    const { c, truck } = carrier(w, true, [LOOK()]);
    standIn(w, truck, UNION_CITY);
    const mem = net.places[MEMPHIS]!.market;
    // Memphis's own town is nearer home than Union City: not refused for the region (no load there: "loads").
    expect(payingMoves(w, c, truck).fails(mem)).toBe("loads");
    // A hub whose own town is farther from home than Union City and past the radius: refused for the region.
    const out = net.hubs.findIndex((_, j) => homeMiles(w, c, PLACE_OF_HUB[j]!) > Math.max(300, homeMiles(w, c, UNION_CITY)));
    expect(payingMoves(w, c, truck).fails(out)).toBe("region");
  });

  it("a region pass logs the radius and the delivery town's miles from the home town", () => {
    const w = world(cfgWith(REGION()));
    const { c, truck } = carrier(w, true, [BID()]);
    standIn(w, truck, NASHVILLE);
    const l = load(w, HOPKINSVILLE, EVANSVILLE);
    expect(homeMiles(w, c, EVANSVILLE)).toBeGreaterThan(homeMiles(w, c, NASHVILLE));
    expect(bidOn(w, c, l)).toBe(false);
    const pass = ofKind(w, c, "passed").find((e) => e.loadId === l.id)!;
    expect(pass.limit).toBe("region");
    expect(pass.region).toEqual({ radiusMi: 300, destMi: homeMiles(w, c, EVANSVILLE) });
    expect(regionMeasure(w, c, EVANSVILLE)).toEqual(pass.region);
  });

  it("an AI company, and a human company with the limits off, bid the same load with no region", () => {
    for (const [human, limits] of [[false, REGION()], [true, { ...REGION(), enabled: false }]] as const) {
      const w = world(cfgWith(limits));
      const { c, truck } = carrier(w, human, [BID()]);
      standIn(w, truck, NASHVILLE);
      const l = load(w, HOPKINSVILLE, EVANSVILLE);
      expect(bidOn(w, c, l)).toBe(true);
      expect(dispatchLogOf(w, c.id)).toEqual([]);
    }
  });
});

describe("R2: one clock eases the floor and widens the reach", () => {
  const REACH: Limits = { enabled: true, reach: { enabled: true, perDay: 1, capMult: 2, capMi: null } };

  it("the parts read the no-load clock for a company it runs for, from the same hour as the reach", () => {
    const w = world(cfgWith(REACH));
    const { c, truck } = carrier(w, true, [LOOK(), FLOOR]);
    w.t = 10 * DAY;
    // No load for 36 hours, but just arrived from an empty move (the truck's idle time restarted 2 hours ago).
    truck.idleSinceT = w.t - 2 * 60;
    truck.sitSinceT = w.t - 36 * 60;
    const p = desperationParts(w, c, truck);
    expect(p.idle).toEqual({ part: 1, hours: 36, clock: "noLoad" });
    expect(p.idle.hours).toBe(noLoadFor(w, truck)!.hours);
    expect(reachMult(w, c, truck)).toBe(1.5);
    expect(p.value).toBe(desperation(w, c, truck));
    expect(p.away).toEqual({ part: 0, days: 0 });
  });

  it("the days-out part says the driver's days", () => {
    const w = world(cfgWith(REACH));
    const { c, truck } = carrier(w, true, [LOOK(), FLOOR]);
    const k = w.cfg.bookNow.desperation;
    w.staff[truck.driverId! - 1]!.awayDays = k.awayAfterDays + k.awayDays / 2;
    const p = desperationParts(w, c, truck);
    expect(p.away).toEqual({ part: 0.5, days: k.awayAfterDays + k.awayDays / 2 });
    expect(p.atHome).toBe(true);
    expect(p.value).toBe(Math.max(p.idle.part, 0.5) * k.atHomeMult);
  });

  it("a truck that arrives from an empty move keeps its eased floor; a booking restarts it", () => {
    const w = world(cfgWith(REACH));
    const { c, truck } = carrier(w, true, [LOOK(), FLOOR]);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - 30 * 60;
    const before = desperation(w, c, truck);
    expect(before).toBeGreaterThan(0);
    expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "HOU" })).toEqual({ ok: true });
    for (let h = 0; h < 48 && truck.status !== "idle"; h++) stepHour(w);
    expect(truck.status).toBe("idle");
    expect(truck.idleSinceT).toBeGreaterThan(10 * DAY); // the truck's own idle time restarted on arrival
    const l = load(w, PLACE_OF_HUB[truck.hub]!, DALLAS);
    expect(desperation(w, c, truck)).toBeGreaterThanOrEqual(before);
    expect(truckFloor(w, c, truck, l, 2)).toBeLessThanOrEqual(truckFloor(w, c, truck, l, 2, before));
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
    expect(desperationParts(w, c, truck).idle).toEqual({ part: 0, hours: 0, clock: "noLoad" });
  });

  it("the run test's floor on arrival is the owner's own pick: the idle part 0, whatever the clock", () => {
    const w = world(cfgWith(REACH));
    const { c, truck } = carrier(w, true, [LOOK(), FLOOR]);
    w.t = 10 * DAY;
    truck.sitSinceT = w.t - 40 * 60;
    expect(desperation(w, c, truck)).toBeGreaterThan(0);
    expect(desperationAt(w, c, truck, OKC, false)).toBe(0);
  });

  it("an AI company reads the truck's idle time, as before", () => {
    const w = world(cfgWith(REACH));
    const { c, truck } = carrier(w, false, [LOOK(), FLOOR]);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - 6 * 60;
    truck.sitSinceT = w.t - 36 * 60;
    expect(desperationParts(w, c, truck).idle).toEqual({ part: 0.25, hours: 6, clock: "idle" });
  });
});

describe("R3: a truck whose driver is due home runs empty only toward home", () => {
  const HOME_TIME: StandingOrder = { kind: "homeTime", afterDays: 10, restDays: 2 };
  const cfg = cfgWith({ enabled: true, repositionPays: true }, { labor: { ...LIVE.labor, dueHomePlan: { ...LIVE.labor.dueHomePlan, enabled: true, leadDays: 5 } } });

  /**
   * A truck at San Antonio, its driver `away` days out under a ten-day home rule, with a load to Dallas at Houston (its
   * own town nearer Dallas than San Antonio) and one at Little Rock (farther).
   */
  function setup(away: number) {
    const w = world(cfg);
    const { c, truck } = carrier(w, true, [LOOK(), HOME_TIME]);
    standIn(w, truck, PLACE_OF_HUB[SAT]!);
    w.staff[truck.driverId! - 1]!.awayDays = away;
    load(w, PLACE_OF_HUB[HOU]!, DALLAS);
    load(w, PLACE_OF_HUB[LIT]!, DALLAS);
    return { w, c, truck };
  }

  it("due home: a hub farther from home with a homeward load counts none; a hub nearer home counts it", () => {
    const { w, c, truck } = setup(7);
    expect(homeMiles(w, c, PLACE_OF_HUB[HOU]!)).toBeLessThan(homeMiles(w, c, truck.place));
    expect(homeMiles(w, c, PLACE_OF_HUB[LIT]!)).toBeGreaterThan(homeMiles(w, c, truck.place));
    const pays = payingMoves(w, c, truck);
    expect(pays.count(LIT)).toBe(0);
    expect(pays.fails(LIT)).toBe("loads");
    expect(pays.count(HOU)).toBe(1);
  });

  it("due home at Oklahoma City: San Antonio, farther from home, counts none", () => {
    const w = world(cfg);
    const { c, truck } = carrier(w, true, [LOOK(), HOME_TIME]);
    standIn(w, truck, PLACE_OF_HUB[OKC]!);
    w.staff[truck.driverId! - 1]!.awayDays = 7;
    load(w, PLACE_OF_HUB[SAT]!, DALLAS);
    expect(payingMoves(w, c, truck).count(SAT)).toBe(0);
    w.staff[truck.driverId! - 1]!.awayDays = 0;
    expect(payingMoves(w, c, truck).count(SAT)).toBe(1);
  });

  it("not due home: the farther hub counts its load, as before", () => {
    const { w, c, truck } = setup(0);
    expect(payingMoves(w, c, truck).count(LIT)).toBe(1);
  });
});

describe("R4: a sitting truck's reason counts the loads that open on a later day", () => {
  const cfg = cfgWith({ enabled: true });

  function setup() {
    const w = world(cfg);
    const { c, truck } = carrier(w, true, [LOOK(300)]);
    w.t = 10 * DAY;
    standIn(w, truck, DALLAS);
    return { w, c, truck };
  }

  it("a load in reach ready tomorrow and nothing today: nothing, with the later load and its ready time", () => {
    const { w, truck } = setup();
    const okc = PLACE_OF_HUB[OKC]!;
    const readyT = 11 * DAY + 8 * 60;
    load(w, okc, DALLAS, { readyT });
    const why = whySits(w, truck);
    expect(why.limit).toBe("nothing");
    expect(why.later).toEqual({ count: 1, readyT });
  });

  it("a load ready tomorrow that ends outside the region is not counted; nothing later: no field", () => {
    const { w, c, truck } = setup();
    c.orders = [...c.orders, { kind: "region", radiusMi: 300 }];
    const okc = PLACE_OF_HUB[OKC]!;
    const farTown = net.hubs.map((_, j) => PLACE_OF_HUB[j]!).find((p) => homeMiles(w, c, p) > 900 && net.lanes.some((l) => l.origin === OKC && l.dest === net.places[p]!.market))!;
    load(w, okc, farTown, { readyT: 11 * DAY });
    expect(whySits(w, truck).later).toBeUndefined();
    expect("later" in whySits(w, truck)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  bidsFromStandingOrders,
  companyAccount,
  createWorld,
  dispatchLogOf,
  dispatchPlan,
  formCompany,
  homePlan,
  homePlanNow,
  homeward,
  homewardFrom,
  indexOpenLoads,
  nearestPayingLoad,
  NO_HOME_RULE,
  payingMoves,
  placeMiles,
  runBoardRound,
  takeable,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch E, engine side: the sitting truck's tests (truckSits.ts takeable and every reader of it) apply
 * the truck's home rules as the bid path does, homeward judged from the hub the truck would stand at; a notice's log
 * entries keep the place the truck stood at when each was written.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const SAT = hubIdx("SAT");
const OKC = hubIdx("OKC");
const CHI = hubIdx("CHI");

type Limits = Partial<EconomyConfig["dispatcher"]["limits"]>;
// The dispatcher's switches start from the base config (off), and each test switches on what it tests: the live levers
// switch every rule on since 0.27.0, which would run each rule's tests under all the others. The live set itself is
// held in live-levers.test.ts.
const cfgWith = (limits: Limits = {}, dueHomePlan = true): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: economyConfig.board.roadMilesHuman },
  labor: { ...LIVE.labor, dueHomePlan: { ...LIVE.labor.dueHomePlan, enabled: dueHomePlan, leadDays: 5 } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...economyConfig.dispatcher.limits, defaultRegionMi: null, ...limits } },
});
const PAYS: Limits = { enabled: true, repositionPays: true, repositionNoticeRounds: 2 };
const TO = (hub: number): StandingOrder => ({ kind: "reposition", afterIdleRounds: 0, to: { hubId: net.hubs[hub]!.id } });
/** A bookNow order that gives the truck a reach (reachLimit) and books nothing in a board round (runBoardRound never books). */
const LOOK = (mi = 150): StandingOrder => ({ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: mi });
/** The home rule: due at ten days out (labor.dueHomePlan's lead: toward home only from five). */
const HOME_TIME: StandingOrder = { kind: "homeTime", afterDays: 10, restDays: 2 };

function carrier(w: World, orders: StandingOrder[]): { c: Company; truck: Truck } {
  const c = formCompany(w, { name: "Home Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "npc", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  return { c, truck };
}

/**
 * A human company's truck at Dallas, its owner-driver `away` days out under the home rule; its home at Chicago unless
 * `home` says otherwise. The board starts empty.
 */
function setup(away: number, orders: StandingOrder[], cfg: EconomyConfig = cfgWith(PAYS), home = CHI): { w: World; c: Company; truck: Truck } {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  w.loads.clear();
  const { c, truck } = carrier(w, orders);
  c.homeHub = home;
  w.staff[truck.driverId - 1]!.awayDays = away;
  return { w, c, truck };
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

/** A board round, then the round's own new freight taken off again. */
const round = (w: World): void => {
  const keep = new Set([...w.loads.keys()]);
  runBoardRound(w);
  for (const id of [...w.loads.keys()]) if (!keep.has(id)) w.loads.delete(id);
};
const notices = (w: World, c: Company) => dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "notice" }> => e.kind === "notice");

describe("item 1: the home rules in the sitting truck's tests", () => {
  /** Dallas → San Antonio in reach and Houston → San Antonio at a hub past it: neither toward Chicago. */
  const world = (away: number, cfg?: EconomyConfig) => {
    const s = setup(away, [LOOK(), HOME_TIME, TO(HOU)], cfg);
    const here = load(s.w, DAL, SAT);
    const there = load(s.w, HOU, SAT);
    return { ...s, here, there };
  };

  it("not due home: a load that is not toward home pays in reach and at a nearby hub, and every test counts it", () => {
    const { w, c, truck, here, there } = world(0);
    expect(homePlanNow(w, c, truck)).toEqual({ homewardOnly: false, none: false });
    expect(takeable(w, c, truck, here, truck.hub)).toBe(true);
    expect(takeable(w, c, truck, there, HOU)).toBe(true);
    const pays = payingMoves(w, c, truck);
    expect(pays.here()).toBe(true);
    expect(pays.count(HOU)).toBe(1);
    expect(pays.fails(HOU)).toBeNull();
    expect(nearestPayingLoad(w, truck)).toEqual({ load: there, emptyMi: placeMiles(w, truck.place, there.originPlace) });
    const why = whySits(w, truck);
    expect(why).toMatchObject({ load: here, limit: null });
    expect(why.home).toBeUndefined();
  });

  it("due home (labor.dueHomePlan's lead days): the same loads are refused by every test, and whySits says the home rules hold them", () => {
    // The lead days with labor.homeRun.leadNoFarther: ruleset-0280-e2.test.ts, ruling 3 rule 2.
    const { w, c, truck, here, there } = world(7, applyLevers(cfgWith(PAYS), { "labor.homeRun.leadNoFarther": false }));
    expect(homePlanNow(w, c, truck)).toEqual({ homewardOnly: true, none: false });
    expect(homeward(w, c, truck, here)).toBe(false);
    expect(homewardFrom(w, c, HOU, there)).toBe(false);
    expect(takeable(w, c, truck, here, truck.hub)).toBe(false);
    expect(takeable(w, c, truck, there, HOU)).toBe(false);
    expect(takeable(w, c, truck, here, truck.hub, false, undefined, undefined, NO_HOME_RULE)).toBe(true);
    const pays = payingMoves(w, c, truck);
    expect(pays.here()).toBe(false);
    expect(pays.count(HOU)).toBe(0);
    expect(pays.fails(HOU)).toBe("loads");
    expect(nearestPayingLoad(w, truck)).toBeNull();
    expect(whySits(w, truck)).toMatchObject({ load: null, limit: "nothing", home: { rule: "homeward", held: 1 } });
  });

  it("due home: nearestPayingLoad names a load toward home, and whySits reads only the loads toward home", () => {
    const { w, c, truck, here } = world(7);
    const toward = load(w, HOU, OKC); // Houston → Oklahoma City: well nearer Chicago than Dallas, where the truck stands
    expect(homeward(w, c, truck, toward)).toBe(true);
    expect(nearestPayingLoad(w, truck)).toEqual({ load: toward, emptyMi: placeMiles(w, truck.place, toward.originPlace) });
    const okc = load(w, DAL, OKC); // in reach, toward Chicago from Dallas
    expect(takeable(w, c, truck, okc, truck.hub)).toBe(true);
    expect(payingMoves(w, c, truck).here()).toBe(true);
    const why = whySits(w, truck);
    expect(why).toMatchObject({ load: okc, limit: null, home: { rule: "homeward", held: 1 } });
    expect(why.load).not.toBe(here);
  });

  it("a notice: posted for the hub when the truck is not due home; due home, none is posted for a hub whose loads are not toward home", () => {
    const posted = (away: number) => {
      const s = setup(away, [LOOK(), HOME_TIME, TO(HOU)]);
      load(s.w, HOU, SAT);
      round(s.w);
      return s;
    };
    const ctl = posted(0);
    expect(ctl.truck.moveNotice).toMatchObject({ hub: HOU, payingLoads: 1 });
    const due = posted(7);
    expect(due.truck.moveNotice).toBeUndefined();
    expect(due.truck.status).toBe("idle");
    expect(notices(due.w, due.c)).toHaveLength(0);
  });

  it("a load at another hub is judged toward home from that hub, as the bid path judges it once the truck stands there; a run there, away from home, is not made", () => {
    // The lead days with labor.homeRun.leadNoFarther: ruleset-0280-e2.test.ts, ruling 3 rule 2.
    const { w, c, truck } = setup(7, [LOOK(), HOME_TIME, TO(HOU)], applyLevers(cfgWith(PAYS), { "labor.homeRun.leadNoFarther": false }));
    const l = load(w, HOU, DAL); // nearer Chicago than Houston, not than Dallas
    expect(homewardFrom(w, c, HOU, l)).toBe(true);
    expect(homeward(w, c, { ...truck, hub: HOU }, l)).toBe(true);
    expect(homeward(w, c, truck, l)).toBe(false);
    expect(takeable(w, c, truck, l, truck.hub)).toBe(false);
    expect(takeable(w, c, truck, l, HOU)).toBe(true);
    // Houston's own town is farther from Chicago than Dallas: a truck due home runs empty only toward home, so the hub counts
    // no load and no notice is posted (part 6, R3).
    expect(payingMoves(w, c, truck).count(HOU)).toBe(0);
    round(w);
    expect(truck.moveNotice).toBeUndefined();
  });

  it("due and at home: nothing is takeable, not even a load toward home; whySits says the home rules hold every load", () => {
    const { w, c, truck } = setup(10, [LOOK(300), HOME_TIME], cfgWith(PAYS), DAL);
    const toward = load(w, OKC, DAL);
    const away = load(w, DAL, SAT);
    expect(homePlanNow(w, c, truck)).toEqual({ homewardOnly: true, none: true });
    for (const l of [toward, away]) {
      expect(takeable(w, c, truck, l, truck.hub, false, undefined, undefined, NO_HOME_RULE)).toBe(true);
      expect(takeable(w, c, truck, l, truck.hub)).toBe(false);
    }
    const pays = payingMoves(w, c, truck);
    expect(pays.here()).toBe(false);
    expect(pays.count(OKC)).toBe(0);
    expect(nearestPayingLoad(w, truck)).toBeNull();
    expect(whySits(w, truck)).toMatchObject({ load: null, limit: "nothing", home: { rule: "none", held: 2 } });
  });

  it("labor.dueHomePlan off: takeable reads needsHome's old rule, as the bid path does, load by load", () => {
    const cfg = cfgWith({ enabled: true }, false);
    const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0 } };
    const check = (away: number, dest: number): { takeable: boolean; bid: boolean; plan: ReturnType<typeof homePlanNow> } => {
      const { w, c, truck } = setup(away, [BID, HOME_TIME], cfg);
      const l = load(w, DAL, dest);
      const plan = homePlanNow(w, c, truck);
      expect(plan).toEqual(homePlan(w, c, truck, dispatchPlan(w, truck)!));
      const bid = bidsFromStandingOrders(w, c, indexOpenLoads(w)).some((b) => b.loadId === l.id);
      return { takeable: takeable(w, c, truck, l, truck.hub), bid, plan };
    };
    // Seven days out: the lead days are the switch's, so nothing holds the truck; ten: due home, toward home only.
    expect(check(7, SAT)).toEqual({ takeable: true, bid: true, plan: { homewardOnly: false, none: false } });
    expect(check(7, OKC)).toEqual({ takeable: true, bid: true, plan: { homewardOnly: false, none: false } });
    expect(check(10, SAT)).toEqual({ takeable: false, bid: false, plan: { homewardOnly: true, none: false } });
    expect(check(10, OKC)).toEqual({ takeable: true, bid: true, plan: { homewardOnly: true, none: false } });
  });
});

describe("item 2: where the truck stood, on a notice's log entries", () => {
  const posted = () => {
    const s = setup(0, [LOOK(), TO(HOU)], cfgWith(PAYS), DAL);
    load(s.w, HOU, SAT);
    round(s.w);
    expect(notices(s.w, s.c).at(-1)).toMatchObject({ step: "post", hub: HOU, fromPlace: s.truck.place });
    expect(s.truck.place).toBe(PLACE_OF_HUB[DAL]);
    return s;
  };

  it("a post carries the truck's place; so does a withdrawal by the re-check", () => {
    const { w, c, truck } = posted();
    w.loads.clear();
    round(w);
    expect(notices(w, c).at(-1)).toMatchObject({ step: "withdraw", cause: "loads", fromPlace: truck.place });
  });

  it("a withdrawal for the owner's action carries the truck's place, and the entries keep it as written", () => {
    const { w, c, truck } = posted();
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: [LOOK()] }).ok).toBe(true);
    expect(notices(w, c).at(-1)).toMatchObject({ step: "withdraw", cause: "owner", fromPlace: truck.place });
    const before = JSON.stringify(notices(w, c));
    truck.place = PLACE_OF_HUB[HOU]!;
    expect(JSON.stringify(notices(w, c))).toBe(before);
  });
});

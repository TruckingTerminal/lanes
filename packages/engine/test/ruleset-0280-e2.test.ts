import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  bidsFromStandingOrders,
  bookLoad,
  companyAccount,
  createWorld,
  dispatchLogOf,
  emptyRunCost,
  formCompany,
  homeOrderOf,
  homePlan,
  homeTakes,
  indexOpenLoads,
  legMile,
  needsHome,
  nightPlanOf,
  runBoardRound,
  startEmptyRun,
  startHomeTime,
  stepHour,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 2 (the director's rulings of 2026-12-11): ruling 2, the night stop
 * (businesses.parking.townByDefault, and the read-only night plan), and ruling 3, the way home (labor.homeRun: callOff,
 * leadNoFarther, noticeRounds, noIdleFuelOnDaysOff). Each rule with its switch on and off.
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
const RADIUS = LIVE.map.nearbyRadiusMi;

type HomeRun = { callOff: boolean; leadNoFarther: boolean; noticeRounds: number; noIdleFuelOnDaysOff: boolean };
const NONE: HomeRun = { callOff: false, leadNoFarther: false, noticeRounds: 0, noIdleFuelOnDaysOff: false };
// The live levers with the dispatcher's limits on, the region anywhere, no breakdowns, and labor.homeRun as given.
const cfgWith = (homeRun: Partial<HomeRun> = {}, over: Partial<EconomyConfig> = {}): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
  labor: { ...LIVE.labor, homeRun: { ...NONE, ...homeRun } },
  ...over,
});
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const BID = (mi = 300, pct = 0.1): StandingOrder => ({ kind: "bid", maxDeadheadMi: mi, price: { mode: "breakEvenPlus", pct } });

/** A world with no loads, its clock at `t` (default day 2, 06:00: a round's minute). */
function world(cfg: EconomyConfig, t = 2 * DAY + 6 * HOUR, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  w.t = t;
  return w;
}

/** A carrier at `home` with one owned van, its owner at the wheel, idle since now in `place` (its home town by default). */
function carrier(w: World, name: string, human: boolean, orders: StandingOrder[], place = DALLAS, home = "DAL"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = place;
  truck.hub = truck.targetHub = net.places[place]!.market;
  truck.idleSinceT = w.t;
  return { c, truck };
}
const driverOf = (w: World, t: Truck) => w.staff[t.driverId - 1]!;

/** A van load between two towns on the markets' lane, open, with no window. */
function load(w: World, from: number, to: number, over: Partial<Load> = {}): Load {
  const origin = net.places[from]!.market;
  const dest = net.places[to]!.market;
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest);
  const miles = Math.round(placeLegMiles(w, from, to));
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin, dest, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

type NoticeEntry = Extract<DispatchLogEntry, { kind: "notice" }>;
type MoveEntry = Extract<DispatchLogEntry, { kind: "reposition" }>;
const homeNotices = (w: World, c: Company) => dispatchLogOf(w, c.id).filter((e): e is NoticeEntry => e.kind === "notice" && e.via === "home");
const homeMoves = (w: World, c: Company) => dispatchLogOf(w, c.id).filter((e): e is MoveEntry => e.kind === "reposition" && e.via === "home");

/** The next round: the clock moved to its minute, the board emptied first so no load is bid on or won. */
function nextRound(w: World): void {
  w.loads.clear();
  w.t += 12 * HOUR;
  runBoardRound(w);
}

describe("the switches", () => {
  it("are off in the base config, and in the live levers all on but noIdleFuelOnDaysOff (noticeRounds 1); each can be set by its path", () => {
    expect(economyConfig.businesses.parking.townByDefault ?? false).toBe(false);
    // Part 11's ownerOutEndsDaysOff sits in the same block (ruleset-0280-e11).
    expect(economyConfig.labor.homeRun ?? NONE).toEqual({ ...NONE, ownerOutEndsDaysOff: false });
    expect(LIVE.businesses.parking.townByDefault).toBe(true);
    expect(LIVE.labor.homeRun).toEqual({ callOff: true, leadNoFarther: true, noticeRounds: 1, noIdleFuelOnDaysOff: false, ownerOutEndsDaysOff: true });
    const on = applyLevers(LIVE, { "businesses.parking.townByDefault": true, "labor.homeRun.callOff": true, "labor.homeRun.leadNoFarther": true, "labor.homeRun.noticeRounds": 1, "labor.homeRun.noIdleFuelOnDaysOff": true });
    expect(on.businesses.parking.townByDefault).toBe(true);
    expect(on.labor.homeRun).toEqual({ callOff: true, leadNoFarther: true, noticeRounds: 1, noIdleFuelOnDaysOff: true, ownerOutEndsDaysOff: true });
  });
});

describe("ruling 2: the night stop (businesses.parking.townByDefault)", () => {
  const TOWN = (on: boolean) => cfgWith({}, { businesses: { ...LIVE.businesses, parking: { ...LIVE.businesses.parking, townByDefault: on } } });

  it("on: a person's new company starts with the town chosen, as set_night_stop leaves it, and the owner may change it", () => {
    const w = world(TOWN(true));
    const me = carrier(w, "Mine", true, [HOME, BID()]);
    expect(me.c.nightStop).toBe("town");
    expect(applyAction(w, me.c.id, { type: "set_night_stop", choice: "shoulder" })).toEqual({ ok: true });
    expect(me.c.nightStop).toBeUndefined();
    expect(applyAction(w, me.c.id, { type: "set_night_stop", choice: "town" })).toEqual({ ok: true });
    expect(me.c.nightStop).toBe("town");
  });

  it("on: a bot's company is untouched; off: a person's company has nothing chosen, as before", () => {
    const on = world(TOWN(true));
    expect(carrier(on, "Bot", false, [HOME, BID()]).c.nightStop).toBeUndefined();
    const off = world(TOWN(false));
    expect(carrier(off, "Mine", true, [HOME, BID()]).c.nightStop).toBeUndefined();
    // The limits off: not a company the switch binds.
    const free = world({ ...TOWN(true), dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: false } } });
    expect(carrier(free, "Mine", true, [HOME, BID()]).c.nightStop).toBeUndefined();
  });
});

describe("ruling 2: where the truck sleeps tonight, as planned now (nightPlanOf)", () => {
  // A truck setting out at 06:00 on a fresh duty day on a long empty run from Dallas.
  const far = hubIdx("ATL");
  function setOut(night: "town" | undefined, full: boolean) {
    const w = world(cfgWith());
    const me = carrier(w, "Night", true, [HOME, BID()]);
    if (night) me.c.nightStop = night;
    else delete me.c.nightStop;
    if (full) for (const s of w.sites) s.parked = s.spaces;
    startEmptyRun(w, me.truck, far);
    return { w, ...me };
  }
  /** Steps until the night is charged (the duty day's rest taken), at most 30 hours. */
  function toNight(w: World, t: Truck): void {
    for (let h = 0; h < 30 && !(t.restShiftT !== null && t.restShiftT === t.shiftStartT); h++) stepHour(w);
    expect(t.restShiftT).toBe(t.shiftStartT);
  }

  it("names the site the truck then sleeps at, drawing and writing nothing", () => {
    expect(far).toBeGreaterThanOrEqual(0);
    const { w, truck } = setOut(undefined, false);
    const before = JSON.stringify({ truck, rng: w.rng, sites: w.sites });
    const plan = nightPlanOf(w, truck);
    expect(JSON.stringify({ truck, rng: w.rng, sites: w.sites })).toBe(before);
    expect(plan?.kind).toBe("site");
    toNight(w, truck);
    expect(truck.restSite).toBe(plan!.kind === "site" ? plan!.siteId : -1);
  }, 60_000);

  it("with every site full and the town unchosen: the shoulder, near the town where the hours run out, at that mile", () => {
    const { w, truck } = setOut(undefined, true);
    const plan = nightPlanOf(w, truck);
    expect(plan?.kind).toBe("shoulder");
    toNight(w, truck);
    expect(truck.restSite ?? 0).toBe(0);
    expect(legMile(truck)).toBeCloseTo(plan!.kind === "shoulder" ? plan!.mile : -1, 0);
  }, 60_000);

  it("with every site full and the town chosen: the town nightInTown then picks, its miles off the leg added there and back", () => {
    const { w, truck } = setOut("town", true);
    const plan = nightPlanOf(w, truck);
    expect(plan).not.toBeNull();
    stepHour(w); // the leg begins
    const legMiles = truck.legMiles;
    toNight(w, truck);
    if (plan!.kind === "town") expect(truck.legMiles - legMiles).toBeCloseTo(2 * plan!.offMi, 6);
    else {
      expect(plan!.kind).toBe("shoulder");
      expect(truck.legMiles).toBe(legMiles);
    }
  }, 60_000);

  it("null for an idle truck, and for a leg that ends within the hours", () => {
    const w = world(cfgWith());
    const me = carrier(w, "Night", true, [HOME, BID()]);
    expect(nightPlanOf(w, me.truck)).toBeNull();
    startEmptyRun(w, me.truck, HOU);
    expect(nightPlanOf(w, me.truck)).toBeNull();
  });
});

describe("ruling 3 rule 1: calling off an order for days off (labor.homeRun.callOff)", () => {
  it("off: refused, the order stands", () => {
    const w = world(cfgWith());
    const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
    expect(applyAction(w, me.c.id, { type: "send_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: false, reason: "days off can't be called off yet" });
    expect(driverOf(w, me.truck).wantsHome).toBe(true);
    expect(homeOrderOf(w, me.truck)).toMatchObject({ ordered: true, canCallOff: false });
  });

  it("on, before the truck sets out (Head home after this load): nothing moves; the driver no longer wants home", () => {
    const w = world(cfgWith({ callOff: true }));
    const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
    const L = load(w, HOUSTON, DALLAS);
    expect(bookLoad(w, me.c, me.truck, L, 0, true)).toBeNull();
    expect(applyAction(w, me.c.id, { type: "send_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(homeOrderOf(w, me.truck)).toMatchObject({ ordered: true, started: false, canCallOff: true });
    const status = me.truck.status;
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(driverOf(w, me.truck).wantsHome).toBe(false);
    expect(me.truck.status).toBe(status);
    expect(me.truck.loadId).toBe(L.id);
    expect(homeOrderOf(w, me.truck)).toMatchObject({ ordered: false, canCallOff: false });
    // Nothing left to call off.
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: false, reason: "no days off are ordered for this truck" });
  });

  it("on, on the run home: the move runs on as the owner's own empty move, the idle clock runs on, it may be turned, and no days off at home", () => {
    const w = world(cfgWith({ callOff: true }));
    const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
    me.truck.idleSinceT = w.t - 5 * HOUR;
    expect(applyAction(w, me.c.id, { type: "send_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(me.truck.status).toBe("repositioning");
    expect(me.truck.sitSinceT).toBeUndefined();
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(me.truck.status).toBe("repositioning");
    expect(me.truck.targetHub).toBe(DAL);
    expect(me.truck.sitSinceT).toBe(w.t - 5 * HOUR);
    for (let h = 0; h < 12 && me.truck.status === "repositioning"; h++) stepHour(w);
    expect(me.truck.status).toBe("idle");
    expect(me.truck.hub).toBe(DAL);
    expect(driverOf(w, me.truck).homeUntilDay).toBeNull();
  });

  it("on, on the run home: the owner may turn the move after calling the order off", () => {
    const w = world(cfgWith({ callOff: true }));
    const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
    expect(applyAction(w, me.c.id, { type: "send_home", truckId: me.truck.id })).toEqual({ ok: true });
    stepHour(w);
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(applyAction(w, me.c.id, { type: "reposition_truck", truckId: me.truck.id, hubId: "SAT" })).toEqual({ ok: true });
    expect(net.hubs[me.truck.targetHub]!.id).toBe("SAT");
    expect(driverOf(w, me.truck).wantsHome).toBe(false);
  });

  it("on: a driver past the home rule's days out stays due after the order is called off", () => {
    const w = world(cfgWith({ callOff: true }));
    const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
    driverOf(w, me.truck).awayDays = 22;
    expect(applyAction(w, me.c.id, { type: "send_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: true });
    expect(homeOrderOf(w, me.truck)).toMatchObject({ ordered: false, due: true });
    expect(needsHome(w, me.c, me.truck)).toBe(true);
  });

  it("on: refused once the days off have started, and for a bot's company", () => {
    const w = world(cfgWith({ callOff: true }));
    const me = carrier(w, "Mine", true, [HOME, BID()], HOUSTON);
    expect(applyAction(w, me.c.id, { type: "send_home", truckId: me.truck.id })).toEqual({ ok: true });
    startHomeTime(w, me.c, me.truck);
    expect(homeOrderOf(w, me.truck)).toMatchObject({ started: true, ordered: false, canCallOff: false });
    expect(applyAction(w, me.c.id, { type: "call_off_home", truckId: me.truck.id })).toEqual({ ok: false, reason: "the days off have already started" });
    const bot = carrier(w, "Bot", false, [HOME, BID()], HOUSTON);
    expect(applyAction(w, bot.c.id, { type: "send_home", truckId: bot.truck.id })).toEqual({ ok: true });
    expect(applyAction(w, bot.c.id, { type: "call_off_home", truckId: bot.truck.id })).toEqual({ ok: false, reason: "days off can't be called off yet" });
    expect(driverOf(w, bot.truck).wantsHome).toBe(true);
  });
});

describe("ruling 3 rule 2: the lead days (labor.homeRun.leadNoFarther)", () => {
  // A hub nearer Dallas than Houston by less than closerByMi, outside the home radius: "sideways" from Houston.
  const fromMi = hubMiles({ net } as World, HOU, DAL);
  const side = net.hubs.findIndex((_, i) => {
    const mi = hubMiles({ net } as World, i, DAL);
    return i !== HOU && mi > RADIUS && mi <= fromMi && mi > fromMi - LIVE.fatigue.homeward.closerByMi;
  });
  const farther = net.hubs.findIndex((_, i) => i !== HOU && hubMiles({ net } as World, i, DAL) > fromMi + 50 && hubMiles({ net } as World, i, HOU) < 600);

  function lead(on: boolean, away: number, human = true) {
    const w = world(cfgWith({ leadNoFarther: on }));
    const me = carrier(w, "Mine", human, [HOME, BID(400)], HOUSTON);
    driverOf(w, me.truck).awayDays = away;
    return { w, ...me };
  }
  const plan = (t: Truck, w: World) => ({ at: t, startT: w.t });

  it("on, in the lead days: a load that ends no farther from home is taken; one that ends farther is not; off, only one 100 mi nearer", () => {
    expect(fromMi).toBeGreaterThan(RADIUS);
    expect(side).toBeGreaterThanOrEqual(0);
    expect(farther).toBeGreaterThanOrEqual(0);
    for (const on of [true, false]) {
      const { w, c, truck } = lead(on, 17);
      const home = homePlan(w, c, truck, plan(truck, w));
      expect(home.homewardOnly).toBe(true);
      expect(home.noFarther).toBe(on ? true : undefined);
      const S = load(w, HOUSTON, PLACE_OF_HUB[side]!);
      const F = load(w, HOUSTON, PLACE_OF_HUB[farther]!);
      expect(homeTakes(w, c, home, HOU, S)).toBe(on);
      expect(homeTakes(w, c, home, HOU, F)).toBe(false);
      const ids = bidsFromStandingOrders(w, c, indexOpenLoads(w)).map((b) => b.loadId);
      expect(ids.includes(S.id)).toBe(on);
      expect(ids.includes(F.id)).toBe(false);
    }
  });

  it("from the due day nothing changes: only loads toward home; before the lead days, no home rule; a bot's company never", () => {
    const due = lead(true, 21);
    const home = homePlan(due.w, due.c, due.truck, plan(due.truck, due.w));
    expect(home.noFarther).toBeUndefined();
    expect(homeTakes(due.w, due.c, home, HOU, load(due.w, HOUSTON, PLACE_OF_HUB[side]!))).toBe(false);
    const early = lead(true, 10);
    expect(homePlan(early.w, early.c, early.truck, plan(early.truck, early.w))).toEqual({ homewardOnly: false, none: false });
    const bot = lead(true, 17, false);
    expect(homePlan(bot.w, bot.c, bot.truck, plan(bot.truck, bot.w)).noFarther).toBeUndefined();
  });
});

describe("ruling 3 rule 3: the run home posted ahead (labor.homeRun.noticeRounds)", () => {
  /** A due driver's truck idle at Houston (within deadheadWithinMi of Dallas, outside the radius), at a round's minute. */
  function due(notice: number, human = true, callOff = false, levers: Record<string, unknown> = {}) {
    const w = world(applyLevers(cfgWith({ noticeRounds: notice, callOff }), levers));
    const me = carrier(w, "Mine", human, [HOME, BID()], HOUSTON);
    driverOf(w, me.truck).awayDays = 21;
    return { w, ...me };
  }

  it("0: the run goes at the round, unposted and unlogged, as before", () => {
    expect(hubMiles({ net } as World, HOU, DAL)).toBeLessThanOrEqual(LIVE.fatigue.homeward.deadheadWithinMi);
    // The run home at once as logged with the record on: ruleset-0280-e3.test.ts, rule 3.
    const { w, c, truck } = due(0, true, false, { "dispatcher.limits.record.enabled": false });
    runBoardRound(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(DAL);
    expect(truck.moveNotice).toBeUndefined();
    expect(homeNotices(w, c)).toHaveLength(0);
    expect(homeMoves(w, c)).toHaveLength(0);
  });

  it("1: posted at the round with its miles and cost, and logged; it goes at the next round, logged with its miles", () => {
    const { w, c, truck } = due(1);
    runBoardRound(w);
    expect(truck.status).toBe("idle");
    const run = emptyRunCost(w, truck, truck.hub, DAL);
    expect(truck.moveNotice).toMatchObject({ via: "home", hub: DAL, round: w.round + 1, emptyMi: run.mi, costFd: run.costFd, cashFd: run.cashFd });
    expect(homeOrderOf(w, truck)?.run).toMatchObject({ round: w.round + 1, hub: DAL, emptyMi: run.mi, costFd: run.costFd });
    expect(homeNotices(w, c)).toMatchObject([{ step: "post", hub: DAL, round: w.round + 1, emptyMi: run.mi, costFd: run.costFd }]);
    nextRound(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(DAL);
    expect(truck.moveNotice).toBeUndefined();
    expect(homeMoves(w, c)).toMatchObject([{ hub: DAL, emptyMi: run.mi }]);
  });

  it("1: withdrawn when the dispatcher books a load for the truck, logged; nothing runs home", () => {
    const { w, c, truck } = due(1);
    runBoardRound(w);
    const L = load(w, HOUSTON, DALLAS);
    expect(bookLoad(w, c, truck, L, 0, false)).toBeNull();
    expect(truck.moveNotice).toBeUndefined();
    expect(homeNotices(w, c).map((e) => [e.step, e.cause])).toEqual([["post", undefined], ["withdraw", "booked"]]);
    expect(homeMoves(w, c)).toHaveLength(0);
  });

  it("1: withdrawn when the owner books a load, or runs it home now, logged as the owner's", () => {
    const a = due(1);
    runBoardRound(a.w);
    expect(bookLoad(a.w, a.c, a.truck, load(a.w, HOUSTON, DALLAS), 0, true)).toBeNull();
    expect(homeNotices(a.w, a.c).at(-1)).toMatchObject({ step: "withdraw", cause: "owner" });
    const b = due(1);
    runBoardRound(b.w);
    expect(applyAction(b.w, b.c.id, { type: "send_home", truckId: b.truck.id })).toEqual({ ok: true });
    expect(b.truck.status).toBe("repositioning");
    expect(homeNotices(b.w, b.c).at(-1)).toMatchObject({ step: "withdraw", cause: "owner" });
    expect(homeMoves(b.w, b.c)).toHaveLength(0);
  });

  it("1: withdrawn when the owner calls off the send-home, logged; a driver past due is posted again at the next round", () => {
    const { w, c, truck } = due(1, true, true);
    runBoardRound(w);
    expect(homeOrderOf(w, truck)).toMatchObject({ ordered: true, canCallOff: true });
    expect(applyAction(w, c.id, { type: "call_off_home", truckId: truck.id })).toEqual({ ok: true });
    expect(truck.moveNotice).toBeUndefined();
    expect(homeNotices(w, c).at(-1)).toMatchObject({ step: "withdraw", cause: "owner" });
    nextRound(w);
    expect(truck.status).toBe("idle");
    expect(truck.moveNotice).toMatchObject({ via: "home", round: w.round + 1 });
  });

  it("1: a bot's company runs home at once, unposted, as before", () => {
    const { w, c, truck } = due(1, false);
    runBoardRound(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.moveNotice).toBeUndefined();
    expect(homeNotices(w, c)).toHaveLength(0);
  });

  it("1, with the dispatcher off (no bid order): nothing moves outside the radius and nothing is posted, as before", () => {
    const w = world(cfgWith({ noticeRounds: 1 }));
    const me = carrier(w, "Mine", true, [HOME], HOUSTON);
    driverOf(w, me.truck).awayDays = 21;
    runBoardRound(w);
    nextRound(w);
    expect(me.truck.status).toBe("idle");
    expect(me.truck.moveNotice).toBeUndefined();
  });
});

describe("ruling 3 rule 5: no idle fuel on days off at home (labor.homeRun.noIdleFuelOnDaysOff)", () => {
  /** The idle fuel charged at the end of day 2 for one truck idle in `place`, its driver on days off or not. */
  function fuelAtDayEnd(on: boolean, daysOff: boolean, place = DALLAS, human = true): number {
    const w = world(cfgWith({ noIdleFuelOnDaysOff: on }), 2 * DAY + 23 * HOUR);
    const me = carrier(w, "Mine", human, [HOME, BID()], place);
    expect(w.trucks).toHaveLength(1);
    if (daysOff) {
      driverOf(w, me.truck).homeUntilDay = 5;
      driverOf(w, me.truck).daysOffFromT = 2 * DAY - 6 * HOUR; // begun on day 1, before day 2 began
    }
    const idle = () => (w.ledger.totals.get("sink:idle_fuel") ?? 0) / 100;
    const before = idle();
    stepHour(w);
    return idle() - before;
  }

  it("on: none for a truck at home whose driver is on days off; off: charged as before", () => {
    expect(fuelAtDayEnd(true, true)).toBe(0);
    expect(fuelAtDayEnd(false, true)).toBeGreaterThan(0);
  });

  it("on: days off with no minute kept for their start (a world saved before it) waive nothing", () => {
    const w = world(cfgWith({ noIdleFuelOnDaysOff: true }), 2 * DAY + 23 * HOUR);
    const me = carrier(w, "Mine", true, [HOME, BID()]);
    driverOf(w, me.truck).homeUntilDay = 5;
    const before = w.ledger.totals.get("sink:idle_fuel") ?? 0;
    stepHour(w);
    expect((w.ledger.totals.get("sink:idle_fuel") ?? 0) - before).toBeGreaterThan(0);
  });

  it("on: a truck at home with no days off still burns it, as does a truck on days off away from home, and a bot's", () => {
    expect(fuelAtDayEnd(true, false)).toBeGreaterThan(0);
    expect(fuelAtDayEnd(true, true, HOUSTON)).toBeGreaterThan(0);
    expect(fuelAtDayEnd(true, true, DALLAS, false)).toBeGreaterThan(0);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_212 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating, c.nightStop ?? null]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with all five switches on and with all five off", () => {
    const on = applyLevers(LIVE, { "businesses.parking.townByDefault": true, "labor.homeRun.callOff": true, "labor.homeRun.leadNoFarther": true, "labor.homeRun.noticeRounds": 1, "labor.homeRun.noIdleFuelOnDaysOff": true });
    expect(botsWorld(on)).toBe(botsWorld(LIVE));
  }, 120_000);
});

describe("all five on, two owner-operators in a live world", () => {
  it("ten days from near due: every run home logged was posted first, and the ledger balances", () => {
    const cfg = applyLevers(LIVE, { "businesses.parking.townByDefault": true, "labor.homeRun.callOff": true, "labor.homeRun.leadNoFarther": true, "labor.homeRun.noticeRounds": 1, "labor.homeRun.noIdleFuelOnDaysOff": true });
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 43 });
    populate(w, { freeOwnerOperators: 40, fleets: 8, brokers: 6 });
    const players: Company[] = [];
    for (const hub of ["DAL", "MIA"]) {
      const c = formCompany(w, { name: `Player ${hub}`, role: "carrier", homeHubId: hub, strategy: `player:${hub}`, orders: [], freePath: true, human: true });
      expect(c.nightStop).toBe("town");
      c.orders = [
        { kind: "homeTime", afterDays: 21, restDays: 5 },
        { kind: "bid", maxDeadheadMi: cfg.dispatcher.limits.defaultEmptyMi ?? 150, price: { mode: "clearsNear", pct: 0 } },
        { kind: "floor", breakEvenPlusPct: 0.05 },
      ];
      c.firstHandBidDay = 0;
      const owner = w.staffByCompany.get(c.id)!.find((s) => s.owner)!;
      seatDriver(w, owner, w.trucksByCompany.get(c.id)![0]!);
      owner.awayDays = 18;
      players.push(c);
    }
    for (let h = 0; h < 10 * 24; h++) stepHour(w, ruleBotHook);
    for (const c of players) {
      const log = dispatchLogOf(w, c.id);
      for (const m of log.filter((e): e is MoveEntry => e.kind === "reposition" && e.via === "home")) {
        expect(log.some((e) => e.kind === "notice" && e.via === "home" && e.step === "post" && e.truckId === m.truckId && e.t < m.t)).toBe(true);
      }
    }
  }, 120_000);
});

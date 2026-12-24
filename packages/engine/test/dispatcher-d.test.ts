import { describe, expect, it } from "vitest";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  applyAction,
  autoBook,
  bestRunFor,
  bidsFromStandingOrders,
  companyAccount,
  createWorld,
  dispatchLogOf,
  emptyRunCost,
  endsInRegionAt,
  formCompany,
  fuelPrice,
  hubToll,
  indexOpenLoads,
  lastLostBid,
  lostBidWhy,
  nearestPayingLoad,
  nearestTown,
  noLoadFor,
  payingMoves,
  placeLegMiles,
  placeMiles,
  placeOfHub,
  placeToll,
  reachLimit,
  roundT,
  runBoardRound,
  startHomeTime,
  stepHour,
  takeable,
  teamOf,
  tripCost,
  trueBreakEven,
  truckFloor,
  whySits,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * The dispatcher's batch D, engine side: the open-loads target leaves the round's surplus alone until the truck moves; a
 * posted notice names one hub and runs there or is withdrawn; the dispatcher's own empty run only where a load pays the
 * truck with the run counted and within its share of cash, and only under the reposition order; one idle clock; a log
 * whose entries keep what their lines need; one test for a load the dispatcher could take; and the page's selectors.
 * Every rule is behind dispatcher.limits switches, off in the base.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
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
const PAYS: Limits = { enabled: true, repositionPays: true };
const OPEN = (mi = 400, after = 0): StandingOrder => ({ kind: "reposition", afterIdleRounds: after, to: { openLoadsWithinMi: mi } });
const TO = (hub: number): StandingOrder => ({ kind: "reposition", afterIdleRounds: 0, to: { hubId: net.hubs[hub]!.id } });
/** A bookNow order that gives the truck a reach (reachLimit) and books nothing in a board round (runBoardRound never books). */
const LOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 150 };

function carrier(w: World, name: string, human: boolean, orders: StandingOrder[], home = "DAL"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: home, strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "npc", "workhorse", "van");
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

/** A lane out of a hub of 200 to 500 miles, ending near Dallas (so inside any region). */
const laneFrom = (o: number) => net.lanes.filter((l) => l.origin === o && l.miles > 150 && l.miles < 600).sort((a, b) => hubMiles({ net } as World, a.dest, DAL) - hubMiles({ net } as World, b.dest, DAL))[0]!;
/** Hubs other than Dallas within `mi` hub miles of it, nearest first. */
const nearDal = (mi: number) => net.hubs.map((_, j) => j).filter((j) => j !== DAL && hubMiles({ net } as World, DAL, j) <= mi).sort((a, b) => hubMiles({ net } as World, DAL, a) - hubMiles({ net } as World, DAL, b));
/** Takes off the board the freight a round made (generated at its end), keeping the test's own loads. */
const onlyOwn = (w: World, own: Load[]) => {
  const keep = new Set(own.map((l) => l.id));
  for (const l of [...w.loads.values()]) if (!keep.has(l.id)) w.loads.delete(l.id);
};
/** A board round, then the round's own new freight taken off again. */
const round = (w: World): void => {
  const keep = [...w.loads.values()];
  runBoardRound(w);
  onlyOwn(w, keep);
};
const notices = (w: World, c: Company) => dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "notice" }> => e.kind === "notice");

describe("E1: the open-loads target under repositionPays", () => {
  /** Two hubs near Dallas, X with two loads and farther than Y with one, within 200 miles of each other (an AI picks X by the surplus). */
  const setup = (humanPaysHere: boolean, humanOrders = true) => {
    const w = world(cfgWith(PAYS));
    const human = carrier(w, "Here Freight", true, humanOrders ? [LOOK, OPEN()] : [LOOK]);
    const ai = carrier(w, "Bot Freight", false, [OPEN()]);
    const near = nearDal(400);
    const y = near[0]!;
    const x = near.find((j) => hubMiles(w, DAL, j) > hubMiles(w, DAL, y) && hubMiles(w, DAL, j) < hubMiles(w, DAL, y) + 150)!;
    load(w, x, laneFrom(x).dest);
    load(w, x, laneFrom(x).dest);
    load(w, y, laneFrom(y).dest);
    if (humanPaysHere) load(w, DAL, laneFrom(DAL).dest);
    w.round = 1; // the round's rotating order starts with the first truck, the human company's
    runBoardRound(w);
    return { w, human, ai, x, y };
  };

  it("on: a move not made, held by a load that pays here, leaves the surplus as it was: the AI truck after it goes where it would without it", () => {
    const control = setup(false, false);
    expect(control.ai.truck.targetHub).toBe(control.x);
    const held = setup(true);
    expect(held.human.truck.moveNotice).toBeUndefined();
    expect(held.human.truck.status).toBe("idle");
    expect(held.ai.truck.targetHub).toBe(held.x);
  });

  it("on: a notice posted moves nothing in the surplus either; the AI truck after it goes where it would without it", () => {
    const posted = setup(false);
    expect(posted.human.truck.moveNotice?.hub).toBe(posted.x);
    expect(posted.ai.truck.targetHub).toBe(posted.x);
  });
});

describe("ruling 2: a notice names one hub and runs there", () => {
  // LOOK gives the truck a reach: payingMoves.count holds a load at the hub to it.
  const two = (limits: Limits = {}, orders: StandingOrder[] = [LOOK, OPEN()]) => {
    const w = world(cfgWith({ ...PAYS, repositionNoticeRounds: 2, ...limits }));
    const { c, truck } = carrier(w, "Notice Freight", true, orders);
    const [h1, h2] = nearDal(350);
    return { w, c, truck, h1: h1!, h2: h2! };
  };

  it("on: the posted hub, miles, cost, count and time stay as posted, and at its round the truck goes there though another hub now scores higher", () => {
    const { w, c, truck, h1, h2 } = two();
    load(w, h1, laneFrom(h1).dest);
    round(w);
    const posted = { ...truck.moveNotice! };
    expect(posted).toMatchObject({ hub: h1, round: w.round + 2, payingLoads: 1, emptyMi: placeLegMiles(w, truck.place, placeOfHub(h1)) });
    expect(posted.dueT).toBe(roundT(w, w.round + 2));
    expect(posted.costFd).toBeCloseTo(emptyRunCost(w, truck, truck.hub, h1).costFd, 9);
    for (let i = 0; i < 4; i++) load(w, h2, laneFrom(h2).dest);
    load(w, h1, laneFrom(h1).dest);
    round(w);
    expect(truck.moveNotice).toEqual(posted);
    round(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(h1);
    const log = dispatchLogOf(w, c.id);
    expect(log.map((e) => (e.kind === "notice" ? e.step : e.kind))).toEqual(["post", "reposition"]);
    expect(log[1]).toMatchObject({ kind: "reposition", hub: h1, emptyMi: posted.emptyMi });
  });

  it("on: a posted hub that stops passing is withdrawn and another that passes is posted afresh, its round counted anew; nothing moves that round", () => {
    const { w, c, truck, h1, h2 } = two();
    const first = load(w, h1, laneFrom(h1).dest);
    load(w, h2, laneFrom(h2).dest);
    round(w);
    expect(truck.moveNotice?.hub).toBe(h1);
    w.loads.delete(first.id); // its loads went
    round(w);
    expect(truck.status).toBe("idle");
    expect(truck.moveNotice).toMatchObject({ hub: h2, round: w.round + 2 });
    expect(notices(w, c).at(-1)).toMatchObject({ step: "repost", hub: h2, round: w.round + 2, was: { hub: h1, cause: "loads" } });
    round(w);
    expect(truck.status).toBe("idle");
    round(w);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(h2);
    expect(dispatchLogOf(w, c.id).map((e) => (e.kind === "notice" ? e.step : e.kind))).toEqual(["post", "repost", "reposition"]);
  });

  it("on: withdrawn with no new notice when no hub passes, when a load in reach pays here, when the owner acts, and when a load is booked, each logged with its cause", () => {
    // A hub past the truck's reach (the bookNow order's 150 mi), so its load does not hold the truck where it stands.
    const x = nearDal(350).find((j) => placeMiles({ net } as World, PLACE_OF_HUB[DAL]!, PLACE_OF_HUB[j]!) > 170)!;
    const cause = (act: (s: ReturnType<typeof two>) => void): string | undefined => {
      const s = two({}, [LOOK, OPEN()]);
      load(s.w, x, laneFrom(x).dest);
      round(s.w);
      expect(s.truck.moveNotice?.hub).toBe(x);
      act(s);
      expect(s.truck.moveNotice).toBeUndefined();
      const last = notices(s.w, s.c).at(-1)!;
      expect(last.step).toBe("withdraw");
      expect(last.hub).toBe(x);
      return last.cause;
    };
    expect(cause((s) => {
      onlyOwn(s.w, []);
      round(s.w);
    })).toBe("loads");
    expect(cause((s) => {
      load(s.w, DAL, laneFrom(DAL).dest);
      round(s.w);
    })).toBe("paysHere");
    expect(cause((s) => {
      expect(applyAction(s.w, s.c.id, { type: "set_standing_orders", orders: [LOOK] }).ok).toBe(true);
    })).toBe("owner");
    expect(cause((s) => {
      const l = load(s.w, DAL, laneFrom(DAL).dest);
      expect(applyAction(s.w, s.c.id, { type: "book_load", truckId: s.truck.id, loadId: l.id })).toEqual({ ok: true });
    })).toBe("owner");
    expect(cause((s) => {
      const l = load(s.w, DAL, laneFrom(DAL).dest);
      autoBook(s.w);
      expect(l.carrierId).toBe(s.c.id);
    })).toBe("booked");
  });

  it("on: each re-check reads the cash cap; a run past its share of cash now is withdrawn for the cash", () => {
    const { w, c, truck, h1 } = two();
    load(w, h1, laneFrom(h1).dest);
    round(w);
    expect(truck.moveNotice?.hub).toBe(h1);
    const cost = emptyRunCost(w, truck, truck.hub, h1).costFd;
    const cash = w.ledger.balance(companyAccount(c.id));
    w.ledger.post(w.t, companyAccount(c.id), "sink:tolls", cash - cost * 5, "test"); // a tenth of what is left is under the run's cost
    round(w);
    expect(truck.moveNotice).toBeUndefined();
    expect(notices(w, c).at(-1)).toMatchObject({ step: "withdraw", cause: "cash" });
  });

  it("on: the log's notice entries keep their figures once their rounds have run and the loads have left the board", () => {
    const { w, c, h1, h2 } = two();
    const first = load(w, h1, laneFrom(h1).dest);
    load(w, h2, laneFrom(h2).dest);
    round(w);
    w.loads.delete(first.id);
    round(w);
    const before = JSON.stringify(notices(w, c));
    expect(notices(w, c)).toHaveLength(2);
    for (const e of notices(w, c)) expect(e).toMatchObject({ dueT: expect.any(Number), emptyMi: expect.any(Number), costFd: expect.any(Number), payingLoads: 1 });
    w.loads.clear();
    for (let i = 0; i < 4; i++) round(w);
    expect(JSON.stringify(notices(w, c).slice(0, 2))).toBe(before);
  });

  it("off (the limits alone): a changed target is still brought up to date at the posted round, as before", () => {
    const { w, c, truck } = two({ repositionPays: false }, [TO(HOU)]);
    round(w);
    expect(truck.moveNotice).toMatchObject({ hub: HOU });
    expect(truck.moveNotice!.dueT).toBeUndefined();
    expect(notices(w, c)[0]!.step).toBeUndefined();
  });
});

describe("ruling 3: the dispatcher's own empty run", () => {
  /** A hub 200 to 350 hub miles from Dallas, with a load whose ceiling is set by the test. */
  const far = () => nearDal(350).find((j) => hubMiles({ net } as World, DAL, j) > 200)!;

  it("a hub is a target only where a load pays with the run counted: at paysShare 0 the truck as if at the hub, at 1 the whole run", () => {
    const x = far();
    const at = (paysShare: number) => {
      const w = world(cfgWith({ ...PAYS, emptyRun: { paysShare, cashShare: null, maxMi: 400 } }));
      const { c, truck } = carrier(w, "Run Freight", true, [LOOK, TO(x)]);
      const l = load(w, x, laneFrom(x).dest);
      const team = teamOf(w, c);
      const run = emptyRunCost(w, truck, truck.hub, x).mi;
      const be0 = trueBreakEven(w, truck, l, 0, 0, team.foresightDays, team.reloadWeight);
      const be1 = trueBreakEven(w, truck, l, run, 0, team.foresightDays, team.reloadWeight);
      expect(be1).toBeGreaterThan(be0);
      l.ceiling = (truckFloor(w, c, truck, l, be0) + truckFloor(w, c, truck, l, be1)) / 2;
      const pays = payingMoves(w, c, truck);
      const out = { count: pays.count(x), fails: pays.fails(x) };
      round(w);
      return { ...out, notice: truck.moveNotice };
    };
    expect(at(0)).toMatchObject({ count: 1, fails: null, notice: { hub: x, payingLoads: 1 } });
    const whole = at(1);
    expect(whole).toMatchObject({ count: 0, fails: "loads" });
    expect(whole.notice).toBeUndefined();
  });

  it("what the run takes from cash (cashFd) is at most cashShare of the company's cash; null is no cap", () => {
    const x = far();
    const fails = (share: (cost: number, cash: number) => number | null) => {
      const w = world(cfgWith(PAYS));
      const { c, truck } = carrier(w, "Cash Freight", true, [LOOK, TO(x)]);
      load(w, x, laneFrom(x).dest);
      const cost = emptyRunCost(w, truck, truck.hub, x).cashFd;
      const cash = w.ledger.balance(companyAccount(c.id));
      w.cfg = cfgWith({ ...PAYS, emptyRun: { paysShare: 1, cashShare: share(cost, cash), maxMi: 400 } });
      return payingMoves(w, c, truck).fails(x);
    };
    expect(fails((cost, cash) => (cost / cash) * 0.5)).toBe("cash");
    expect(fails((cost, cash) => (cost / cash) * 2)).toBeNull();
    expect(fails(() => null)).toBeNull();
  });

  it("the notice's count is the hub's loads that pay by the same test, and a hub outside the region is no target", () => {
    const x = far();
    const w = world(cfgWith(PAYS));
    const { c, truck } = carrier(w, "Count Freight", true, [LOOK, TO(x)]);
    load(w, x, laneFrom(x).dest);
    load(w, x, laneFrom(x).dest);
    load(w, x, laneFrom(x).dest, { ceiling: 0.3, bookNow: 0.2 });
    const pays = payingMoves(w, c, truck);
    expect(pays.count(x)).toBe(2);
    round(w);
    expect(truck.moveNotice?.payingLoads).toBe(2);
    c.orders.push({ kind: "region", radiusMi: Math.floor(hubMiles(w, DAL, x) / 2) });
    expect(payingMoves(w, c, truck).fails(x)).toBe("region");
  });

  it("emptyRunCost: fuel and the driver's pay for the empty miles and the tolls, from the truck's town; hub to hub from another hub; from the turn point on a run", () => {
    const x = far();
    const w = world(cfgWith());
    const { truck } = carrier(w, "Cost Freight", true, []);
    const mi = placeLegMiles(w, truck.place, placeOfHub(x));
    const tc = tripCost(w.cfg, truck, fuelPrice(w), mi, 0);
    const here = emptyRunCost(w, truck, truck.hub, x);
    expect(here.mi).toBe(mi);
    expect(here.parts).toEqual({ fuel: tc.fuel, wages: tc.wages, tolls: placeToll(w, truck.place, placeOfHub(x)) });
    expect(here.costFd).toBe(tc.fuel + tc.wages + here.parts.tolls);
    const away = emptyRunCost(w, truck, HOU, x);
    expect(away.mi).toBe(hubMiles(w, HOU, x));
    expect(away.parts.tolls).toBe(hubToll(w, HOU, x));
    // Running empty, with labor.turnWhileEmpty: from the town nearest its point on the leg, plus the miles to it.
    expect(applyAction(w, truck.companyId, { type: "reposition_truck", truckId: truck.id, hubId: net.hubs[HOU]!.id }).ok).toBe(true);
    for (let h = 0; h < 3; h++) stepHour(w);
    expect(truck.status).toBe("repositioning");
    const turn = nearestTown(w, truck);
    expect(emptyRunCost(w, truck, truck.hub, x).mi).toBe(placeLegMiles(w, turn.place, placeOfHub(x)) + turn.offMi);
  });

  it("on: with no reposition order the dispatcher never runs the truck empty, whatever pays elsewhere, over three game days", () => {
    const w = world(cfgWith(PAYS));
    const { c, truck } = carrier(w, "Wait Freight", true, [{ kind: "bookNow", breakEvenPlusPct: 100, maxDeadheadMi: 50 }]);
    load(w, far(), laneFrom(far()).dest);
    for (let h = 0; h < 3 * 24; h++) {
      stepHour(w);
      expect(truck.status).not.toBe("repositioning");
    }
    expect(dispatchLogOf(w, c.id).some((e) => e.kind === "notice" || e.kind === "reposition")).toBe(false);
  });

  it("the switch: off by default, with emptyRun's figures in the base; on in the live levers since 0.27.0, with theirs", () => {
    expect(economyConfig.dispatcher.limits.emptyRun).toEqual({ paysShare: 1, cashShare: 0.1, maxMi: 400 });
    expect(economyConfig.dispatcher.limits.repositionPays).toBe(false);
    expect(LIVE.dispatcher.limits.emptyRun).toEqual({ paysShare: 0, cashShare: 0.2, maxMi: 800 });
    expect(LIVE.dispatcher.limits.repositionPays).toBe(true);
  });
});

describe("ruling 5: one idle clock", () => {
  const REACH: Limits = { reach: { enabled: true, perDay: 1, capMult: 2 } };

  it("saving the standing orders restarts nothing; the reach's multiple applies to the owner's new figure", () => {
    const w = world(cfgWith({ ...REACH, enabled: true }));
    const { c, truck } = carrier(w, "Clock Freight", true, [LOOK]);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - 48 * 60;
    expect(noLoadFor(w, truck)).toEqual({ sinceT: w.t - 48 * 60, hours: 48 });
    expect(applyAction(w, c.id, { type: "set_standing_orders", orders: [{ ...LOOK, maxDeadheadMi: 200 }] }).ok).toBe(true);
    expect(noLoadFor(w, truck)!.hours).toBe(48);
    expect(reachLimit(w, c, truck)).toEqual({ ownerMi: 200, currentMi: 400, mult: 2, capMi: null, atCap: true });
  });

  it("runs on across the owner's own empty move, as across the dispatcher's", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Clock Freight", true, []);
    w.t = 10 * DAY;
    const since = w.t - 30 * 60;
    truck.idleSinceT = since;
    expect(applyAction(w, c.id, { type: "reposition_truck", truckId: truck.id, hubId: "HOU" }).ok).toBe(true);
    expect(noLoadFor(w, truck)!.sinceT).toBe(since);
    for (let h = 0; h < 60 && truck.status !== "idle"; h++) stepHour(w);
    expect(truck.status).toBe("idle");
    expect(truck.idleSinceT).toBeGreaterThan(since);
    expect(noLoadFor(w, truck)!.sinceT).toBe(since);
  });

  it("stops when a load is booked and starts again at its delivery", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Clock Freight", true, []);
    w.t = 10 * DAY;
    truck.idleSinceT = w.t - 30 * 60;
    truck.sitSinceT = w.t - 40 * 60;
    const l = load(w, DAL, laneFrom(DAL).dest);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: l.id })).toEqual({ ok: true });
    expect(noLoadFor(w, truck)).toBeNull();
    expect(truck.sitSinceT).toBeUndefined();
    let delivered = -1;
    for (let h = 0; h < 120 && delivered < 0; h++) {
      stepHour(w);
      if (truck.loadId === null && truck.status === "idle") delivered = truck.idleSinceT;
    }
    expect(delivered).toBeGreaterThan(10 * DAY);
    expect(noLoadFor(w, truck)!.sinceT).toBe(delivered);
  });

  it("starts again when the days off end", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Clock Freight", true, []);
    w.t = 10 * DAY + 600;
    truck.idleSinceT = w.t - 30 * 60;
    startHomeTime(w, c, truck);
    const end = w.staff[truck.driverId - 1]!.homeUntilDay! * DAY;
    expect(end).toBeGreaterThan(w.t);
    expect(noLoadFor(w, truck)).toEqual({ sinceT: end, hours: 0 });
  });

  it("runs for a human company with the limits or the reach on, and for no other truck; an AI company's truck carries no new field", () => {
    const at = (limits: Limits, human: boolean) => {
      const w = world(cfgWith(limits));
      const { truck } = carrier(w, "Clock Freight", human, []);
      return noLoadFor(w, truck);
    };
    expect(at({ enabled: true }, true)).not.toBeNull();
    expect(at(REACH, true)).not.toBeNull();
    expect(at({}, true)).toBeNull();
    expect(at({ enabled: true, ...REACH }, false)).toBeNull();
    // A bot's reposition, out and back: no clock field on its truck.
    const w = world(cfgWith({ ...PAYS, ...REACH }));
    const { truck } = carrier(w, "Bot Freight", false, [TO(HOU)]);
    for (let h = 0; h < 48 && !(truck.status === "idle" && truck.hub === HOU); h++) stepHour(w);
    expect(truck.hub).toBe(HOU);
    expect("sitSinceT" in truck).toBe(false);
  });
});

describe("E3: the log keeps what it wrote", () => {
  it("a lost bid keeps its lane, the winner's name and rate as they were, after the load has left the board; lastLostBid reads it", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Log Freight", true, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 1 } }]);
    const ai = carrier(w, "Bot Freight", false, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "ceilingPct", pct: 0.4 } }]);
    const lanes = net.lanes.filter((l) => l.origin === DAL && l.miles > 200 && l.miles < 500);
    load(w, DAL, lanes[0]!.dest, { ceiling: 8, bookNow: 7 });
    load(w, DAL, lanes[1]!.dest, { ceiling: 8, bookNow: 7 });
    runBoardRound(w);
    const lost = dispatchLogOf(w, c.id).find((e) => e.kind === "bid" && e.result === "lost")!;
    expect(lost.kind).toBe("bid");
    const l = w.loads.get(lost.kind === "bid" ? lost.loadId : 0)!;
    expect(lost).toMatchObject({ fromPlace: l.originPlace, toPlace: l.destPlace, lostTo: { companyId: ai.c.id, name: "Bot Freight", rate: l.clearedRate, why: null } });
    const kept = JSON.stringify(lost);
    w.loads.delete(l.id);
    ai.c.name = "Renamed Freight";
    for (let i = 0; i < 2; i++) runBoardRound(w);
    expect(JSON.stringify(dispatchLogOf(w, c.id).find((e) => e.kind === "bid" && e.result === "lost"))).toBe(kept);
    // The other truck's bid won, so this one is busy: the page asks for the newest lost bid since the truck last had a load.
    const lostTruck = lost.kind === "bid" ? lost.truckId : 0;
    expect(lostTruck).toBe(truck.id);
    truck.sitSinceT = 0;
    expect(lastLostBid(w, truck)).toMatchObject({ loadId: lost.kind === "bid" ? lost.loadId : 0, fromPlace: lost.kind === "bid" ? lost.fromPlace : 0, winner: { name: "Bot Freight", why: null } });
    truck.sitSinceT = w.t + 1;
    expect(lastLostBid(w, truck)).toBeNull();
  });

  it("lostBidWhy: the term that gave a higher winning bid the most over this one; null when the winner bid the same or less", () => {
    const w = world(cfgWith({ enabled: true }));
    const mine = carrier(w, "Far Freight", true, []);
    const them = carrier(w, "Near Freight", false, []);
    mine.truck.place = PLACE_OF_HUB[HOU]!;
    const l = load(w, DAL, laneFrom(DAL).dest, { status: "assigned", carrierId: them.c.id, truckId: them.truck.id, clearedRate: 3 });
    expect(lostBidWhy(w, l, { truckId: mine.truck.id, rate: 2 })).toBe("nearer");
    expect(lostBidWhy(w, l, { truckId: mine.truck.id, rate: 3 })).toBeNull();
  });

  it("a tender refused for the region is logged as a pass at the tender's rate, once a round; the owner's booking keeps its lane", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Tender Freight", true, [{ kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 300 }, { kind: "region", radiusMi: 400 }]);
    const lane = net.lanes.find((l) => l.origin === DAL && hubMiles(w, l.dest, DAL) > 900)!;
    w.contracts.push({ id: w.nextContractId++, carrierId: c.id, origin: DAL, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 6, loadsPerWeek: 2, startDay: 0, endDay: 90, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
    const l = load(w, DAL, lane.dest, { contractId: w.contracts.at(-1)!.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60 });
    autoBook(w);
    autoBook(w);
    expect(l.carrierId).toBeNull();
    const passed = dispatchLogOf(w, c.id).filter((e) => e.kind === "passed");
    expect(passed).toHaveLength(1);
    expect(passed[0]).toMatchObject({ via: "tender", limit: "region", loadId: l.id, truckId: truck.id, rate: 6, fromPlace: l.originPlace, toPlace: l.destPlace });
    const own = load(w, DAL, laneFrom(DAL).dest);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: own.id })).toEqual({ ok: true });
    expect(dispatchLogOf(w, c.id).at(-1)).toMatchObject({ kind: "hand", loadId: own.id, fromPlace: own.originPlace, toPlace: own.destPlace });
  });

  it("a tender refused for the floor is logged as a pass with the floor it fell under", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c } = carrier(w, "Tender Freight", true, [{ kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: 300 }, { kind: "floor", breakEvenPlusPct: 5 }]);
    const lane = laneFrom(DAL);
    w.contracts.push({ id: w.nextContractId++, carrierId: c.id, origin: DAL, dest: lane.dest, laneId: lane.id, equipment: "van", originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[lane.dest]!, ratePerMile: 0.5, loadsPerWeek: 2, startDay: 0, endDay: 90, offerExpiresDay: 0, tendered: 0, accepted: 0, acceptance: 1, cut: false, status: "active", stakeFd: 0 });
    const l = load(w, DAL, lane.dest, { contractId: w.contracts.at(-1)!.id, tenderedTo: c.id, tenderUntil: w.t + 12 * 60 });
    autoBook(w);
    const p = dispatchLogOf(w, c.id).find((e) => e.kind === "passed")!;
    expect(p).toMatchObject({ via: "tender", limit: "floor", loadId: l.id, rate: 0.5 });
    expect(p.kind === "passed" && p.floorRate).toBeGreaterThan(0.5);
  });
});

describe("E5: one test for a load the dispatcher could take", () => {
  it("a load the authority may not take, a hot load a solo truck on legal hours can't make and a windowed pickup it can't reach are no loads in reach, as the bid path never bids them", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c, truck } = carrier(w, "Young Freight", true, [{ kind: "bid", maxDeadheadMi: 300, price: { mode: "breakEvenPlus", pct: 0 } }]);
    c.authority.since = Math.floor(w.t / DAY); // a new authority: strict vetting refuses it
    const dest = laneFrom(DAL).dest;
    const vetted = load(w, DAL, dest, { vet: 2 });
    const hot = load(w, DAL, dest, { hot: 1.5 });
    const lateHub = nearDal(300).find((j) => hubMiles(w, DAL, j) > 150)!;
    const late = load(w, lateHub, laneFrom(lateHub).dest, { latestPickupT: w.t + 30 });
    const fine = load(w, DAL, dest);
    for (const l of [vetted, hot, late]) expect(takeable(w, c, truck, l, truck.hub)).toBe(false);
    expect(takeable(w, c, truck, fine, truck.hub)).toBe(true);
    const bidOn = new Set(bidsFromStandingOrders(w, c, indexOpenLoads(w)).map((b) => b.loadId));
    expect(bidOn.has(vetted.id) || bidOn.has(hot.id) || bidOn.has(late.id)).toBe(false);
    // The sat card's best in reach and the count at a hub skip them too.
    w.loads.delete(fine.id);
    expect(whySits(w, truck).limit).toBe("nothing");
    const x = nearDal(300)[0]!;
    const atX = load(w, x, laneFrom(x).dest, { vet: 2 });
    expect(payingMoves(w, c, truck).count(x)).toBe(0);
    atX.vet = 0;
    expect(payingMoves(w, c, truck).count(x)).toBe(1);
  });
});

describe("the page's selectors", () => {
  it("endsInRegionAt: the region test at a radius given, null anywhere", () => {
    const w = world(cfgWith({ enabled: true }));
    const { c } = carrier(w, "Region Freight", true, []);
    const d = net.hubs.findIndex((_, j) => hubMiles(w, DAL, j) > 700 && hubMiles(w, DAL, j) < 950);
    expect([300, 600, 1_000, null].map((r) => endsInRegionAt(w, c, DAL, d, r))).toEqual([false, false, true, true]);
  });

  it("nearestPayingLoad: past the reach now and within twice it, the nearest load that pays the truck where it stands, with its empty miles", () => {
    // Empty miles by the estimate, as `dist` reads them: road miles (live since 0.27.0) have their own tests (dispatcher-f item 6).
    const w = world({ ...cfgWith({ enabled: true }), board: { ...LIVE.board, scanFromTruck: true, roadMilesHuman: false } });
    const { truck } = carrier(w, "Reach Freight", true, [LOOK]);
    const dist = (j: number) => placeMiles(w, truck.place, PLACE_OF_HUB[j]!);
    const inside = net.hubs.findIndex((_, j) => j !== DAL && dist(j) > 160 && dist(j) < 290);
    const beyond = net.hubs.findIndex((_, j) => j !== DAL && dist(j) > 320 && dist(j) < 500);
    load(w, beyond, laneFrom(beyond).dest);
    expect(nearestPayingLoad(w, truck)).toBeNull();
    const l = load(w, inside, laneFrom(inside).dest);
    expect(nearestPayingLoad(w, truck)).toEqual({ load: l, emptyMi: dist(inside) });
    l.ceiling = 0.2;
    expect(nearestPayingLoad(w, truck)).toBeNull();
  });

  it("bestRunFor: for a truck whose owner has no reposition order, the best hub by the run test with its miles, cost and count; none for an AI company", () => {
    const w = world(cfgWith({ enabled: true }));
    // No bid or bookNow order: the run's count holds a load to the owner's hand limit from the hub's town.
    const { c, truck } = carrier(w, "Button Freight", true, []);
    const x = nearDal(350)[1]!;
    load(w, x, laneFrom(x).dest);
    const run = emptyRunCost(w, truck, truck.hub, x);
    expect(bestRunFor(w, truck)).toEqual({ hub: x, emptyMi: run.mi, costFd: run.costFd, cashFd: run.cashFd, payingLoads: payingMoves(w, c, truck).count(x) });
    expect(bestRunFor(w, truck, hubMiles(w, DAL, x) - 1)).toBeNull();
    const ai = carrier(w, "Bot Freight", false, []);
    expect(bestRunFor(w, ai.truck)).toBeNull();
  });

  it("whySits: held by the floor, the ceiling's shortfall under it per mile, over 0; none held, 0", () => {
    const w = world(cfgWith({ enabled: true }));
    const { truck } = carrier(w, "Sit Freight", true, [LOOK, { kind: "floor", breakEvenPlusPct: 0.5 }]);
    const l = load(w, DAL, laneFrom(DAL).dest);
    const be = whySits(w, truck).breakEven;
    l.ceiling = be * 1.2;
    const why = whySits(w, truck);
    expect(why.limit).toBe("margin");
    expect(why.shortPerMile).toBeCloseTo(why.floor - l.ceiling, 9);
    expect(why.shortPerMile).toBeGreaterThan(0);
    l.ceiling = be * 2;
    expect(whySits(w, truck)).toMatchObject({ limit: null, shortPerMile: 0 });
  });
});

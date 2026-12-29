import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  applyAction,
  companyAccount,
  createWorld,
  dayOf,
  dispatchLogOf,
  dispatcherWouldBid,
  formCompany,
  homeOrderOf,
  offAtHomeTrucks,
  resting,
  startHomeTime,
  stepHour,
  type Company,
  type Load,
  type Staff,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine, part 11: an owner-operator on days off whose truck sets out on a job is no longer on days off
 * from that minute (labor.homeRun.ownerOutEndsDaysOff; labor.ts ownerBackOut, called from trips.ts startJob). A hired
 * driver's days off are unchanged.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const OKC = hubIdx("OKC");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;

// The live levers with the limits on, the region anywhere, no breakdowns, the unlock ladder off.
const CFG: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
// Part 7's idle fuel waiver on, so the days off keep when they began (Staff.daysOffFromT).
const ON = applyLevers(CFG, { "labor.homeRun.noIdleFuelOnDaysOff": true });
const OFF = applyLevers(ON, { "labor.homeRun.ownerOutEndsDaysOff": false });
const HOME5: StandingOrder = { kind: "homeTime", afterDays: 14, restDays: 5 };
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.3 };
const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 250, price: { mode: "breakEvenPlus", pct: 0.1 } };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 };

/** A carrier at Dallas with one owned van, its owner at the wheel, idle for two hours. */
function carrier(w: World, orders: StandingOrder[], human = true, name = human ? "Mine" : "Bot"): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = DALLAS;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - 2 * HOUR;
  return { c, truck };
}

/** A van load from `from` to `to` (Dallas to Oklahoma City by default), open, with no window unless `over` gives one. */
function load(w: World, over: Partial<Load> = {}, from = DAL, to = OKC): Load {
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

const perDiemPosts = (w: World, s: Staff) => w.ledger.entries.filter((e) => e.to === "sink:per_diem" && e.ref === `perdiem:${s.id}`).length;

/**
 * A person's owner-operator at Dallas, home for five days off from day 2 08:00 (home until day 7), stepped to day 3
 * 10:00: one day off at home ended. Its orders: a floor, a bid, Book now and the home rule (14 days out, 5 days off).
 */
function atHome(cfg: EconomyConfig) {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7, keepLedgerEntries: true });
  w.loads.clear();
  w.t = 2 * DAY + 8 * HOUR;
  const me = carrier(w, [FLOOR, BID, BOOK, HOME5]);
  const owner = w.staff[me.truck.driverId - 1]!;
  owner.awayDays = 6;
  startHomeTime(w, me.c, me.truck);
  while (w.t < 3 * DAY + 10 * HOUR) stepHour(w);
  return { w, ...me, owner };
}

describe("labor.homeRun.ownerOutEndsDaysOff: an owner-operator who goes back out is no longer on days off", () => {
  it("the switch: off in the base, on in the live levers", () => {
    expect(economyConfig.labor.homeRun?.ownerOutEndsDaysOff).toBe(false);
    expect(LIVE.labor.homeRun?.ownerOutEndsDaysOff).toBe(true);
  });

  it("a load booked by hand on days off: at the job's start the owner's days off are cleared, the truck is not resting and the idle fuel waiver no longer names it", () => {
    const { w, c, truck, owner } = atHome(ON);
    // Before: on days off, one day off at home counted, the waiver naming the truck for today.
    expect(owner.homeUntilDay).toBe(7);
    expect(owner.daysOffFromT).toBe(2 * DAY + 8 * HOUR);
    expect(resting(w, truck)).toBe(true);
    expect(owner.awayDays).toBe(0);
    expect(owner.restDays).toBe(1);
    expect(offAtHomeTrucks(w, 3)!.has(truck.id)).toBe(true);
    expect(homeOrderOf(w, truck)).toEqual({ ordered: false, started: true, canCallOff: false, due: false, run: null });
    const job = load(w, { readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 5 * DAY });
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: job.id })).toEqual({ ok: true });
    // The job started where the truck stands (loading at Dallas).
    expect(truck.loadId).toBe(job.id);
    expect(truck.status).toBe("loading");
    expect(owner.homeUntilDay).toBeNull();
    expect(owner.daysOffFromT).toBeUndefined();
    expect(resting(w, truck)).toBe(false);
    expect(offAtHomeTrucks(w, 3)!.has(truck.id)).toBe(false);
    // The days-away count as it stood; nothing ordered, started or due; no run home.
    expect(owner.awayDays).toBe(0);
    expect(owner.restDays).toBe(1);
    expect(owner.wantsHome).toBe(false);
    expect(homeOrderOf(w, truck)).toEqual({ ordered: false, started: false, canCallOff: false, due: false, run: null });
  });

  it("switch off: the job starts all the same and the days off stand (home until day 7, resting)", () => {
    const { w, c, truck, owner } = atHome(OFF);
    const job = load(w, { readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 5 * DAY });
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: job.id })).toEqual({ ok: true });
    expect(truck.loadId).toBe(job.id);
    expect(owner.homeUntilDay).toBe(7);
    expect(resting(w, truck)).toBe(true);
    expect(homeOrderOf(w, truck)!.started).toBe(true);
  });

  it("stepped on to the delivery in Oklahoma City: on, not on days off there and the dispatcher wins its next load at that evening's round, no per diem; off, it sits for days off away from home and pays per diem", () => {
    for (const cfg of [ON, OFF]) {
      const { w, c, truck, owner } = atHome(cfg);
      const job = load(w, { readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 5 * DAY });
      expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: job.id })).toEqual({ ok: true });
      for (let h = 0; h < 24 && job.status !== "delivered"; h++) stepHour(w);
      expect(job.status).toBe("delivered");
      const deliveredBy = w.t;
      expect(dayOf(w.t, w.cfg)).toBe(3);
      const on = cfg === ON;
      expect(resting(w, truck)).toBe(!on);
      const perDiem0 = perDiemPosts(w, owner);
      if (on) {
        // The dispatcher bid for its next load at the round of the hour it delivered (18:00) and won it: the bid loop read
        // the truck as any working truck.
        expect(truck.loadId).not.toBeNull();
        expect(truck.loadId).not.toBe(job.id);
        const e = dispatchLogOf(w, c.id).find((x) => "loadId" in x && x.loadId === truck.loadId && x.t <= deliveredBy);
        expect(e?.kind).toBe("bid");
        expect(homeOrderOf(w, truck)).toEqual({ ordered: false, started: false, canCallOff: false, due: false, run: null });
      } else {
        expect(truck.status).toBe("idle");
        expect(truck.hub).toBe(OKC);
        // The round's answer: passed over for days off.
        expect(dispatcherWouldBid(w, c, truck)!.skip).toBe("daysOff");
        expect(homeOrderOf(w, truck)).toEqual({ ordered: false, started: true, canCallOff: false, due: false, run: null });
      }
      while (w.t < 5 * DAY + HOUR) stepHour(w);
      if (on) expect(perDiemPosts(w, owner)).toBe(perDiem0);
      else {
        // Idle at Oklahoma City a day and more, away from home: a layover's per diem at the day's end.
        expect(truck.loadId).toBeNull();
        expect(perDiemPosts(w, owner)).toBeGreaterThan(perDiem0);
      }
    }
  });

  it("the days-away count: zero at the cut (a day off at home ended), one at the end of the day the owner drove out, as dailyDrivers counts it either way", () => {
    for (const cfg of [ON, OFF]) {
      const { w, c, truck, owner } = atHome(cfg);
      const job = load(w, { readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 5 * DAY });
      expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: job.id })).toEqual({ ok: true });
      expect(owner.awayDays).toBe(0);
      while (w.t < 4 * DAY + HOUR) stepHour(w);
      expect(owner.awayDays).toBe(1);
      expect(owner.restDays).toBe(0);
    }
  });
});

describe("a hired driver's days off are unchanged (rule H)", () => {
  /** A second van at Dallas for the person's company, a driver from the pool hired to it, home for five days off. */
  function hired(cfg: EconomyConfig, withOwner: boolean) {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
    w.loads.clear();
    w.t = 2 * DAY + 8 * HOUR;
    const me = carrier(w, [FLOOR, BID, HOME5]);
    const d: Staff = w.staff.find((s) => s.kind === "driver" && s.status === "pool")!;
    Object.assign(d, { status: "employed", companyId: me.c.id, pay: 0.6, hiredDay: 0, offer: null, unseatedWeeks: 0 });
    w.staffByCompany.get(me.c.id)!.push(d);
    let truck = me.truck;
    if (withOwner) seatDriver(w, d, truck, true);
    else {
      truck = addTruck(w, me.c, "owned", "workhorse", "van");
      seatDriver(w, d, truck);
      truck.place = truck.targetPlace = DALLAS;
      truck.hub = truck.targetHub = DAL;
      truck.idleSinceT = w.t - 2 * HOUR;
    }
    startHomeTime(w, me.c, truck);
    while (w.t < 3 * DAY + 10 * HOUR) stepHour(w);
    return { w, c: me.c, truck, d, owner: w.staff[me.truck.driverId - 1]! };
  }

  it("a pickup before the days off end is refused; one after them waits as the next load, and the days off stand", () => {
    const { w, c, truck, d } = hired(ON, false);
    expect(d.homeUntilDay).toBe(7);
    const soon = load(w, { readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 5 * DAY });
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: soon.id })).toEqual({ ok: false, reason: `${d.name} is home until their days off end, and this pickup is before then` });
    const later = load(w, { readyT: 7 * DAY + 8 * HOUR, latestPickupT: 8 * DAY, latestDeliveryT: 12 * DAY });
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: later.id })).toEqual({ ok: true });
    expect(truck.nextLoadId).toBe(later.id);
    expect(truck.loadId).toBeNull();
    expect(d.homeUntilDay).toBe(7);
    expect(resting(w, truck)).toBe(true);
  });

  it("the owner with a hired co-driver, both on days off: rule H holds the truck as for the hired driver, and the owner's days off stand", () => {
    const { w, c, truck, d, owner } = hired(ON, true);
    expect(truck.coDriverId).toBe(d.id);
    expect(owner.homeUntilDay).toBe(7);
    expect(d.homeUntilDay).toBe(7);
    const soon = load(w, { readyT: w.t, latestPickupT: w.t + DAY, latestDeliveryT: w.t + 5 * DAY });
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: soon.id })).toEqual({ ok: false, reason: `${d.name} is home until their days off end, and this pickup is before then` });
    const later = load(w, { readyT: 7 * DAY + 8 * HOUR, latestPickupT: 8 * DAY, latestDeliveryT: 12 * DAY });
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: later.id })).toEqual({ ok: true });
    expect(truck.nextLoadId).toBe(later.id);
    expect(owner.homeUntilDay).toBe(7);
    expect(resting(w, truck)).toBe(true);
  });
});

describe("the bots' world does not move", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
  function botsWorld(cfg: EconomyConfig): string {
    const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_215 });
    populate(w, { freeOwnerOperators: 16, fleets: 3, brokers: 3 });
    for (let h = 0; h < 5 * 24; h++) stepHour(w, ruleBotHook);
    const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
    return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
  }

  it("a bots-only world on the live levers steps five days the same with the switch on and off", () => {
    expect(botsWorld(LIVE)).toBe(botsWorld(applyLevers(LIVE, { "labor.homeRun.ownerOutEndsDaysOff": false })));
  }, 120_000);
});

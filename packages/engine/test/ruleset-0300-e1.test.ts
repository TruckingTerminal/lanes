import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  addTruck,
  autoBook,
  companyAccount,
  createWorld,
  decodeWorld,
  encodeWorld,
  fairTurnPlace,
  fleetWouldBook,
  formCompany,
  lookBeforeRound,
  lookLine,
  nextLookT,
  stepHour,
  turnDraw,
  waitLine,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { newStaff, placeMiles, placeLegMiles, seatDriver } from "../src/world.js";

/**
 * The next ruleset's engine 0300-e1: the human companies' trucks take their turns at a look for Book now in one line, the
 * longest wait for a load first (dispatcher.limits.fairTurn; dispatcherLimits.ts lookLine and waitLine; board.ts autoBook,
 * lookBeforeRound, fleetWouldBook and fairTurnPlace).
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const DAY = LIVE.time.gameMinutesPerDay;
const HOUR = 60;
const DALLAS = PLACE_OF_HUB[DAL]!;
const HOUSTON = PLACE_OF_HUB[HOU]!;

// The live levers with the limits on, the region anywhere, no breakdowns, the unlock ladder off, and an owner who
// dispatches ten trucks (no truck passed over by the dispatch team's draw).
const CFG: EconomyConfig = {
  ...LIVE,
  labor: { ...LIVE.labor, owner: { ...LIVE.labor.owner, span: 10 } },
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const OFF = applyLevers(CFG, { "dispatcher.limits.fairTurn.enabled": false });
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.3 };
const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 250, price: { mode: "breakEvenPlus", pct: 0.1 } };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 };
const BETWEEN = 2 * DAY + 8 * HOUR; // a look's hour between rounds
const ROUND = 2 * DAY + 6 * HOUR; // a round's minute (boardRoundHours 6 and 18)

function world(cfg: EconomyConfig = CFG, t = BETWEEN, seed = 7): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed });
  w.loads.clear();
  w.t = t;
  return w;
}

let n = 0;
/**
 * A carrier at Dallas with a van for each figure in `idleH`, each idle that many hours (null: no driver on it, idle an
 * hour); the owner drives the first, a hired driver each other.
 */
function carrier(w: World, idleH: (number | null)[], human = true): { c: Company; trucks: Truck[] } {
  const c = formCompany(w, { name: `${human ? "Mine" : "Bot"} ${++n}`, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human });
  c.orders = [FLOOR, BID, BOOK];
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const trucks = idleH.map((h, i) => {
    const truck = addTruck(w, c, "owned", "workhorse", "van");
    truck.place = truck.targetPlace = DALLAS;
    truck.hub = truck.targetHub = DAL;
    truck.idleSinceT = w.t - (h ?? 1) * HOUR;
    if (h === null) return truck;
    const s = i === 0 ? w.staffByCompany.get(c.id)!.find((x) => x.owner)! : newStaff(w, "driver", 0.6, 0.6);
    if (i > 0) {
      s.status = "employed";
      s.companyId = c.id;
      s.pay = 0.5;
      w.staffByCompany.get(c.id)!.push(s);
    }
    seatDriver(w, s, truck);
    return truck;
  });
  return { c, trucks };
}

/** An open van load from Dallas to Houston that every truck at Dallas would book, at a Book now of `bookNow`. */
function load(w: World, bookNow = 25): Load {
  const miles = Math.round(placeLegMiles(w, DALLAS, HOUSTON));
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: DAL, dest: HOU, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: DALLAS, destPlace: HOUSTON, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}

const has = (t: Truck, l: Load) => t.loadId === l.id || t.nextLoadId === l.id;
const turnIds = (w: World) => lookLine(w)!.map((x) => x.truck.id);
/** The turns as the look took them before the switch: each company in turn, its trucks in their own order. */
const formed = (w: World) => w.companies.flatMap((c) => (w.trucksByCompany.get(c.id) ?? []).map((truck) => ({ c, truck })));

// --- The switch -----------------------------------------------------------------------------------------------------

describe("the switch (dispatcher.limits.fairTurn)", () => {
  it("is off in the base config and on in the live levers", () => {
    expect(economyConfig.dispatcher.limits.fairTurn).toEqual({ enabled: false });
    expect(LIVE.dispatcher.limits.fairTurn).toEqual({ enabled: true });
  });

  it("no line with the switch off, with the limits off, or with fewer than two human companies' trucks", () => {
    const off = world(OFF);
    carrier(off, [1, 5]);
    carrier(off, [9]);
    expect(lookLine(off)).toBeNull();
    const noLimits = world(applyLevers(CFG, { "dispatcher.limits.enabled": false }));
    carrier(noLimits, [1, 5]);
    expect(lookLine(noLimits)).toBeNull();
    const one = world();
    carrier(one, [2, 3], false);
    carrier(one, [7]);
    carrier(one, [4, 8], false);
    expect(lookLine(one)).toBeNull();
    carrier(one, [9]);
    expect(lookLine(one)).not.toBeNull();
  });

  it("off: the first company formed books the load, its first truck first, as before", () => {
    const w = world(OFF);
    const a = carrier(w, [1, 5]);
    const b = carrier(w, [9]);
    const l = load(w);
    autoBook(w);
    expect(has(a.trucks[0]!, l)).toBe(true);
    expect(b.trucks[0]!.loadId).toBeNull();
  });
});

// --- The line -------------------------------------------------------------------------------------------------------

describe("the line", () => {
  it("across two companies with several trucks: the longest wait first, dealt into the human companies' places; the AI company keeps its own", () => {
    const w = world();
    const a = carrier(w, [5, 1, 9]);
    const bot = carrier(w, [20], false);
    const b = carrier(w, [7, 3]);
    const [a1, a2, a3] = a.trucks;
    const [b1, b2] = b.trucks;
    expect(turnIds(w)).toEqual([a3!.id, b1!.id, a1!.id, bot.trucks[0]!.id, b2!.id, a2!.id]);
    expect(lookLine(w)![3]!.c).toBe(bot.c);
    // One load: the truck waiting longest books it, though the bot's truck has waited longer still.
    const l = load(w);
    autoBook(w);
    expect(has(a3!, l)).toBe(true);
    // Four loads: in the line's order, the bot's truck after the first three.
    const w2 = world();
    const x = carrier(w2, [5, 1, 9]);
    const y = carrier(w2, [20], false);
    const z = carrier(w2, [7, 3]);
    const ls = [load(w2, 29), load(w2, 27), load(w2, 25), load(w2, 24)];
    autoBook(w2);
    expect(has(x.trucks[2]!, ls[0]!)).toBe(true);
    expect(has(z.trucks[0]!, ls[1]!)).toBe(true);
    expect(has(x.trucks[0]!, ls[2]!)).toBe(true);
    expect(y.trucks[0]!.loadId ?? y.trucks[0]!.nextLoadId).toBe(ls[3]!.id);
    expect(x.trucks[1]!.loadId).toBeNull();
    expect(z.trucks[1]!.loadId).toBeNull();
  });

  it("an idle truck that never books gives its company's other trucks nothing", () => {
    const w = world();
    const a = carrier(w, [2, null]); // its second truck has no driver
    a.trucks[1]!.idleSinceT = w.t - 30 * HOUR;
    const b = carrier(w, [5]);
    expect(turnIds(w)).toEqual([a.trucks[1]!.id, b.trucks[0]!.id, a.trucks[0]!.id]);
    const l = load(w);
    autoBook(w);
    expect(has(b.trucks[0]!, l)).toBe(true);
    expect(a.trucks[0]!.loadId).toBeNull();
  });

  it("every AI company keeps its places; the human companies' turns as many as their trucks, in their places", () => {
    const w = world();
    const shape: [boolean, number[]][] = [[false, [3]], [true, [1, 6]], [false, [2, 8]], [false, [4]], [true, [9]], [true, [2, 2, 7]], [false, [5]]];
    for (const [human, h] of shape) carrier(w, h, human);
    for (let k = 0; k < 20; k++) {
      w.t = BETWEEN + k * 2 * HOUR;
      const was = formed(w);
      const line = lookLine(w)!;
      expect(line.length).toBe(was.length);
      line.forEach((x, i) => {
        expect(x.c.human).toBe(was[i]!.c.human);
        expect(x.c.id).toBe(x.truck.companyId);
        if (!x.c.human) expect(x.truck).toBe(was[i]!.truck);
      });
      const ids = (xs: { c: Company; truck: Truck }[]) => xs.filter((x) => x.c.human).map((x) => x.truck.id).sort((p, q) => p - q);
      expect(ids(line)).toEqual(ids(was));
    }
  });

  it("a truck holding a load, or on days off with its clock not yet started, comes after every truck waiting, as it comes", () => {
    const w = world();
    const a = carrier(w, [4, 6, 3]);
    const b = carrier(w, [2, 8]);
    const job = load(w);
    a.trucks[0]!.loadId = job.id; // on a job
    b.trucks[1]!.idleSinceT = b.trucks[1]!.sitSinceT = w.t + 5 * HOUR; // days off
    expect(turnIds(w)).toEqual([a.trucks[1]!.id, a.trucks[2]!.id, b.trucks[0]!.id, a.trucks[0]!.id, b.trucks[1]!.id]);
  });

  it("the look before the round's bids takes the same line", () => {
    const w = world(CFG, ROUND);
    const a = carrier(w, [2, 1]);
    const b = carrier(w, [6]);
    const l1 = load(w, 29);
    const l2 = load(w, 25);
    const booked = lookBeforeRound(w);
    expect(booked.size).toBe(2);
    expect(has(b.trucks[0]!, l1)).toBe(true);
    expect(has(a.trucks[0]!, l2)).toBe(true);
    expect(a.trucks[1]!.loadId).toBeNull();
  });

  it("from one person on: the longest-waiting truck of a company picks first", () => {
    const w = world();
    const a = carrier(w, [1, 6, 3]);
    const ls = [load(w, 29), load(w, 27)];
    autoBook(w);
    expect(has(a.trucks[1]!, ls[0]!)).toBe(true);
    expect(has(a.trucks[2]!, ls[1]!)).toBe(true);
    expect(a.trucks[0]!.loadId).toBeNull();
  });
});

// --- Equal waits ----------------------------------------------------------------------------------------------------

describe("equal waits: the hash", () => {
  it("each of 10 trucks with ids that follow one another comes first about a tenth of the time, and last as often", () => {
    for (const seed of [7, 20_261_217]) {
      const w = world(CFG, 0, seed);
      const trucks = Array.from({ length: 5 }, () => carrier(w, [0, 0]).trucks).flat();
      expect(trucks.map((t) => t.id)).toEqual(trucks.map((_, i) => trucks[0]!.id + i));
      for (const t of trucks) t.idleSinceT = -60;
      const first = new Map<number, number>();
      const last = new Map<number, number>();
      const looks = 20_000;
      for (let k = 0; k < looks; k++) {
        w.t = k * HOUR;
        const line = waitLine(w, trucks, w.t);
        first.set(line[0]!.id, (first.get(line[0]!.id) ?? 0) + 1);
        last.set(line[9]!.id, (last.get(line[9]!.id) ?? 0) + 1);
      }
      for (const t of trucks) {
        // A tenth is 2,000; three and a half standard deviations either side is about ±150.
        expect(first.get(t.id)! / looks).toBeGreaterThan(0.0925);
        expect(first.get(t.id)! / looks).toBeLessThan(0.1075);
        expect(last.get(t.id)! / looks).toBeGreaterThan(0.0925);
        expect(last.get(t.id)! / looks).toBeLessThan(0.1075);
      }
    }
  });

  it("every order of three comes about as often as another; the same from the same seed and minute; no number taken from the world's streams", () => {
    const w = world(CFG, 0);
    const { trucks } = carrier(w, [0, 0, 0]);
    for (const t of trucks) t.idleSinceT = -60;
    const before = JSON.stringify(w.rng);
    const count = new Map<string, number>();
    const looks = 12_000;
    for (let k = 0; k < looks; k++) {
      w.t = k * 60;
      const key = waitLine(w, trucks, w.t).map((t) => t.id).join();
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    expect(count.size).toBe(6);
    for (const v of count.values()) expect(Math.abs(v / looks - 1 / 6)).toBeLessThan(0.02);
    expect(JSON.stringify(w.rng)).toBe(before);
    const again = world(CFG, 0);
    carrier(again, [0, 0, 0]);
    expect(turnDraw(again, 1234, trucks[1]!.id)).toBe(turnDraw(w, 1234, trucks[1]!.id));
  });
});

// --- The page's readers ---------------------------------------------------------------------------------------------

describe("fleetWouldBook reads the fleet in the look's line", () => {
  for (const on of [true, false]) {
    it(`a fleet of three with different waits: its answers are what the look then books (the switch ${on ? "on" : "off"})`, () => {
      const w = world(on ? CFG : OFF, BETWEEN - HOUR);
      const a = carrier(w, [1, 8, 4]);
      const ls = [load(w, 25), load(w, 29), load(w, 27)];
      expect(nextLookT(w, a.c)).toBe(BETWEEN);
      const ans = fleetWouldBook(w, a.c);
      expect(ans.size).toBe(3);
      w.t = BETWEEN;
      autoBook(w);
      for (const t of a.trucks) expect(ans.get(t.id)!.loadId).toBe(t.loadId ?? t.nextLoadId);
      // On: the truck waiting longest has the best load; off, the first truck.
      expect(has(on ? a.trucks[1]! : a.trucks[0]!, ls[1]!)).toBe(true);
    });
  }
});

describe("fairTurnPlace", () => {
  it("the truck's place among the human companies' trucks waiting with the same trailer within the radius", () => {
    const w = world();
    const a = carrier(w, [3, 9]);
    const b = carrier(w, [5, 1]);
    const bot = carrier(w, [20], false);
    const reefer = addTruck(w, b.c, "owned", "workhorse", "reefer");
    reefer.place = reefer.targetPlace = DALLAS;
    reefer.idleSinceT = w.t - 40 * HOUR;
    const far = carrier(w, [30]);
    far.trucks[0]!.place = far.trucks[0]!.targetPlace = HOUSTON;
    expect(placeMiles(w, DALLAS, HOUSTON)).toBeGreaterThan(w.cfg.map.nearbyRadiusMi);
    expect(fairTurnPlace(w, a.trucks[1]!)).toEqual({ place: 1, of: 4 });
    expect(fairTurnPlace(w, b.trucks[0]!)).toEqual({ place: 2, of: 4 });
    expect(fairTurnPlace(w, a.trucks[0]!)).toEqual({ place: 3, of: 4 });
    expect(fairTurnPlace(w, b.trucks[1]!)).toEqual({ place: 4, of: 4 });
    expect(fairTurnPlace(w, reefer)).toEqual({ place: 1, of: 1 });
    expect(fairTurnPlace(w, far.trucks[0]!)).toEqual({ place: 1, of: 1 });
    expect(fairTurnPlace(w, bot.trucks[0]!)).toBeNull();
    const job = load(w);
    a.trucks[0]!.loadId = job.id;
    expect(fairTurnPlace(w, a.trucks[0]!)).toBeNull();
    expect(fairTurnPlace(w, b.trucks[1]!)).toEqual({ place: 3, of: 3 });
    const off = world(OFF);
    const o = carrier(off, [3, 9]);
    expect(fairTurnPlace(off, o.trucks[0]!)).toBeNull();
  });
});

// --- The worlds -----------------------------------------------------------------------------------------------------

const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

/** The bots' world on the live levers with `people` people's companies of `each` trucks formed among them, run `days` days. */
function run(cfg: EconomyConfig, people: number, days: number, each = 1): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 20_261_217 });
  populate(w, { freeOwnerOperators: 10, fleets: 2, brokers: 2 });
  for (let i = 0; i < people; i++) {
    const c = formCompany(w, { name: `Owner Freight ${i + 1}`, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [FLOOR, BID, BOOK], freePath: false, human: true });
    c.firstHandBidDay = 0;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
    for (let k = 0; k < each; k++) {
      const truck = addTruck(w, c, "owned", "workhorse", "van");
      if (k === 0) seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
    }
  }
  populate(w, { freeOwnerOperators: 4, fleets: 1, brokers: 0 });
  for (let h = 0; h < days * 24; h++) stepHour(w, ruleBotHook);
  return w;
}
const digest = (w: World) => {
  const books = w.companies.map((c) => [c.id, w.ledger.balance(companyAccount(c.id)), c.delivered, c.onTime, c.operating]);
  return sha(JSON.stringify({ t: w.t, next: w.nextLoadId, books, days: w.metrics.days, loads: [...w.loads.values()], trucks: w.trucks, staff: w.staff, rng: w.rng }));
};
const LIVE_OFF = applyLevers(LIVE, { "dispatcher.limits.fairTurn.enabled": false });

describe("the worlds", () => {
  it("with no person, and with one person with one truck, a world run four days is the same with the switch on and off", () => {
    for (const people of [0, 1]) expect(digest(run(LIVE, people, 4))).toBe(digest(run(LIVE_OFF, people, 4)));
  }, 300_000);

  it("with several people, two worlds from the same record, one saved and reloaded in the middle of a day, stay equal", () => {
    const a = run(LIVE, 4, 1, 2);
    for (let h = 0; h < 13; h++) stepHour(a, ruleBotHook); // the middle of the second day
    const r = decodeWorld(encodeWorld(a), { cfg: a.cfg, net: a.net, feeds: a.feeds }).w;
    const ids = (x: World) => lookLine(x)!.map((y) => y.truck.id);
    expect(ids(r)).toEqual(ids(a));
    // Stepped on without the bots' hook, which keeps its own state beside the world.
    for (let h = 0; h < 30; h++) {
      stepHour(a);
      stepHour(r);
      expect(ids(r)).toEqual(ids(a));
    }
    expect(encodeWorld(r)).toBe(encodeWorld(a));
  }, 300_000);
});

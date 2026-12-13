import { describe, expect, it } from "vitest";
import { withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import {
  addTruck,
  autoBook,
  companyAccount,
  createWorld,
  dispatchLogOf,
  dispatcherWouldBook,
  formCompany,
  lookTimesToRound,
  nextLookT,
  runBoardRound,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
} from "../src/index.js";
import { placeLegMiles, seatDriver } from "../src/world.js";
import { roundT } from "../src/standing.js";

/**
 * Page batch P21 (a reader only): dispatcherWouldBook for any of the company's looks for Book now up to the next round's
 * own (lookTimesToRound), read as the next look's answer is read. The default answer as before; a later look's answer
 * names a load whose Book now the eased floor reaches only then, and the look at that minute books it; the same for the
 * round's own look; a minute not in the list gives null.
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

const CFG: EconomyConfig = {
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  dispatcher: { ...LIVE.dispatcher, limits: { ...LIVE.dispatcher.limits, enabled: true, defaultRegionMi: null } },
};
const OFF: EconomyConfig = { ...CFG, dispatcher: { ...CFG.dispatcher, limits: { ...CFG.dispatcher.limits, bookNowFirst: { enabled: false } } } };
const HOME: StandingOrder = { kind: "homeTime", afterDays: 21, restDays: 5 };
const FLOOR: StandingOrder = { kind: "floor", breakEvenPlusPct: 0.3 };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 250 };
const BID: StandingOrder = { kind: "bid", maxDeadheadMi: 250, price: { mode: "breakEvenPlus", pct: 0.3 } };

/** A world with no loads, its clock at `t` (default day 2, 08:00: between rounds). */
function world(cfg: EconomyConfig = CFG, t = 2 * DAY + 8 * HOUR): World {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
  w.loads.clear();
  w.t = t;
  return w;
}

/** A person's carrier at Dallas with one owned van, its owner at the wheel, idle since `idleFor` minutes ago. */
function carrier(w: World, name: string, orders: StandingOrder[], idleFor = 2 * HOUR): { c: Company; truck: Truck } {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  truck.place = truck.targetPlace = DALLAS;
  truck.hub = truck.targetHub = DAL;
  truck.idleSinceT = w.t - idleFor;
  return { c, truck };
}

/** A van load Dallas to Houston, open, with no window. */
function load(w: World, over: Partial<Load> = {}): Load {
  const miles = Math.round(placeLegMiles(w, DALLAS, HOUSTON));
  const lane = net.lanes.find((l) => l.origin === DAL && l.dest === HOU);
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin: DAL, dest: HOU, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 20,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: DALLAS, destPlace: HOUSTON, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  return l;
}

/** The floor the truck's look at each minute clears for a load (its Book now set far over any floor first). */
function floorsAt(w: World, me: { c: Company; truck: Truck }, l: Load, ts: number[]): number[] {
  const was = l.bookNow;
  l.bookNow = 29;
  const out = ts.map((t) => dispatcherWouldBook(w, me.c, me.truck, t)!.floorRate);
  l.bookNow = was;
  return out;
}

const bookOf = (w: World, c: Company) => dispatchLogOf(w, c.id).find((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book");

describe("lookTimesToRound", () => {
  it("with Book now first, the looks from the next through the next round's own, ascending; without, the next look only", () => {
    const w = world();
    const me = carrier(w, "Mine", [HOME, FLOOR, BOOK]);
    const ts = lookTimesToRound(w, me.c);
    const step = CFG.bookNow.autoEveryHours * HOUR;
    expect(ts[0]).toBe(nextLookT(w, me.c));
    expect(ts[ts.length - 1]).toBe(roundT(w, w.round + 1));
    for (let i = 1; i < ts.length; i++) expect(ts[i]!).toBeGreaterThan(ts[i - 1]!);
    for (const t of ts.slice(0, -1)) expect(t % step).toBe(0);
    expect(ts).toEqual([10, 12, 14, 16, 18].map((h) => 2 * DAY + h * HOUR));
    // At a round's minute already past: the next round's.
    const r = world(CFG, 2 * DAY + 17 * HOUR);
    const at17 = carrier(r, "At17", [HOME, FLOOR, BOOK]);
    expect(lookTimesToRound(r, at17.c)).toEqual([2 * DAY + 18 * HOUR]);
    // Off: the next look only.
    const o = world(OFF);
    const off = carrier(o, "Off", [HOME, FLOOR, BOOK]);
    expect(lookTimesToRound(o, off.c)).toEqual([nextLookT(o, off.c)]);
  });
});

describe("dispatcherWouldBook at a given look", () => {
  it("the default answer is the one at the next look, for every truck at several minutes; a minute not in the list gives null", () => {
    for (const h of [7, 8, 9, 11, 13, 16, 17, 19]) {
      const w = world(CFG, 2 * DAY + h * HOUR);
      const a = carrier(w, "A", [HOME, FLOOR, BOOK], 2 * HOUR);
      const b = carrier(w, "B", [HOME, FLOOR, BOOK, BID], 30 * HOUR);
      const c = carrier(w, "C", [HOME, FLOOR, BID], 10 * HOUR);
      load(w, { bookNow: 6 });
      load(w, { bookNow: 3.2 });
      for (const me of [a, b, c]) {
        const next = dispatcherWouldBook(w, me.c, me.truck);
        expect(dispatcherWouldBook(w, me.c, me.truck, nextLookT(w, me.c))).toEqual(next);
        expect(dispatcherWouldBook(w, me.c, me.truck, nextLookT(w, me.c) + 1)).toBeNull();
        expect(dispatcherWouldBook(w, me.c, me.truck, nextLookT(w, me.c) + HOUR)).toBeNull();
      }
    }
  });

  it("a load the next look leaves under the floor and a later look books: the later answer names it, and the look then books it", () => {
    const w = world();
    const me = carrier(w, "Mine", [HOME, FLOOR, BOOK]);
    const l = load(w);
    const ts = lookTimesToRound(w, me.c);
    const floors = floorsAt(w, me, l, ts);
    // The floor eases with each hour the truck has no load.
    for (let i = 1; i < floors.length; i++) expect(floors[i]!).toBeLessThanOrEqual(floors[i - 1]!);
    const j = floors.findIndex((f) => f < floors[0]! - 0.02);
    expect(j).toBeGreaterThan(0);
    expect(j).toBeLessThan(ts.length - 1); // a look between rounds
    l.bookNow = Math.round(((floors[0]! + floors[j]!) / 2) * 100) / 100;
    for (let i = 0; i < j; i++) expect(dispatcherWouldBook(w, me.c, me.truck, ts[i])).toBeNull();
    expect(dispatcherWouldBook(w, me.c, me.truck)).toBeNull();
    const ans = dispatcherWouldBook(w, me.c, me.truck, ts[j])!;
    expect(ans.loadId).toBe(l.id);
    expect(ans.lookT).toBe(ts[j]);
    expect(ans.bookNow).toBe(l.bookNow);
    // The world at that minute, nothing else booked: the look books that load at that Book now, clearing that floor.
    w.t = ts[j]!;
    autoBook(w);
    expect(l.status).not.toBe("open");
    expect(me.truck.loadId === l.id || me.truck.nextLoadId === l.id).toBe(true);
    const book = bookOf(w, me.c)!;
    expect(book.loadId).toBe(l.id);
    expect(book.bookNow).toBe(ans.bookNow);
    expect(book.floorRate!).toBeCloseTo(ans.floorRate, 6);
  });

  it("the same for the round's own look, run before the round's bids", () => {
    // Idle a while, so the floor's ease runs on to the round and has not reached its least by then.
    const w = world(CFG, 2 * DAY + 14 * HOUR);
    const me = carrier(w, "Mine", [HOME, FLOOR, BOOK], 2 * HOUR);
    const l = load(w);
    const ts = lookTimesToRound(w, me.c);
    expect(ts).toEqual([16, 18].map((h) => 2 * DAY + h * HOUR));
    const floors = floorsAt(w, me, l, ts);
    expect(floors[1]!).toBeLessThan(floors[0]! - 0.02);
    l.bookNow = Math.round(((floors[0]! + floors[1]!) / 2) * 100) / 100;
    expect(dispatcherWouldBook(w, me.c, me.truck, ts[0])).toBeNull();
    const ans = dispatcherWouldBook(w, me.c, me.truck, ts[1])!;
    expect(ans.loadId).toBe(l.id);
    w.t = ts[1]!;
    runBoardRound(w);
    expect(me.truck.loadId === l.id || me.truck.nextLoadId === l.id).toBe(true);
    const book = bookOf(w, me.c)!;
    expect(book.loadId).toBe(l.id);
    expect(book.via).toBe("bookNow");
    expect(book.bookNow).toBe(ans.bookNow);
    expect(book.floorRate!).toBeCloseTo(ans.floorRate, 6);
  });

  it("null for an AI company and for a truck not of the company, at any minute", () => {
    const w = world();
    const me = carrier(w, "Mine", [HOME, FLOOR, BOOK]);
    const bot = formCompany(w, { name: "Bot", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [FLOOR, BOOK], freePath: false, human: false });
    load(w, { bookNow: 9 });
    for (const t of lookTimesToRound(w, me.c)) {
      expect(dispatcherWouldBook(w, bot, me.truck, t)).toBeNull();
    }
    expect(dispatcherWouldBook(w, me.c, me.truck, lookTimesToRound(w, me.c)[0])).not.toBeNull();
  });
});

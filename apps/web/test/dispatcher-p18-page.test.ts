import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayOf, dispatcherWouldBid, dispatchLogOf, dispatchRecordOf, hourOf, hubMiles, logDispatch, noteStop, noteTicket, townNear, type DispatchLogEntry, placeLegMiles, placeMiles, placeOfHub, reachLimit, roundT, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, type BoardRow } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { DEFAULT_ORDERS, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { bookFirstShown, DEFAULT_MARGIN, DEFAULTS_KEY, defaultEmptyMi, runWhyWords, defaultsOrders, defaultsTap, didLine, didLines, easedYours, emptyRunWhy, emptyRunWhyLine, nextBidLine, firstOrders, homeRunPlan, insteadLine, nextBidOf, nextMarkLine, nextThree, otherBidsBest, placeWithState, reachAtRound, regionWords, roundView, sheetChoice, switchOnOrders, wouldBidOf, type NextCard } from "../src/limitsui.js";
import { emptyRun, forgetTickets, holdNeeds, holdOf, holdWhy, holdWords, lessorRowsOf, letShoulderPass, shoulderNeedOf, wholeLine, type PayLine } from "../src/rolling.js";
import { monthBridge } from "../src/ui/MonthReport.js";
import { STOP_RUNS_KEY, stopRunsTap } from "../src/ui/LimitsUI.js";
import { sitFigure } from "../src/sitsui.js";
import { truckNumber } from "../src/trucknos.js";
import { daysOffClock, daysOffClockWords, reachChip, whenAt } from "../src/windowsui.js";
import { S } from "../src/state.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P18 of the dispatcher's set (2026-12-11): 1 the round's answer read at the round's hour; 2 Defaults puts back
 * a new world's rules and asks first; 3 days off ordered; and the smaller items after them. Levers set in the test, not read
 * from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const here = dirname(fileURLToPath(import.meta.url));
export const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
/** Lines at a phone's width: 44 characters, words wrapped whole. */
export const lines44 = (s: string): number => {
  let n = 1;
  let cur = 0;
  for (const word of s.split(" ")) {
    const add = cur === 0 ? word.length : cur + 1 + word.length;
    if (add > 44 && cur > 0) {
      n++;
      cur = word.length;
    } else cur = add;
  }
  return n;
};

async function game(seed = 7_181): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P18 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
export const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.toast = null;
    S.confirm = null;
    S.tapConfirm = null;
    S.delivered = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
async function sitting(seed?: number, floor = 0): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow").map((o) => (o.kind === "bid" ? { ...o, maxDeadheadMi: 180 } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: floor }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
function loadAt(g: TestGame, truck: Truck, hub: number, x: Partial<Load> = {}, nth = 0): Load {
  const w = g.w;
  const lane = w.net.lanes.filter((y) => y.origin === hub && y.dest !== hub)[nth]!;
  const from = placeOfHub(hub);
  const to = placeOfHub(lane.dest);
  const miles = Math.round(placeLegMiles(w, from, to));
  const l = {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles, equipment: truck.trailer,
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 30, bookNow: 29,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: from, destPlace: to, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...x,
  } as Load;
  w.loads.set(l.id, l);
  return l;
}
const clearBoard = (g: TestGame): void => {
  for (const [id, l] of g.w.loads) if (l.status === "open") g.w.loads.delete(id);
};
const rowOf = (g: TestGame, c: Company, truck: Truck, l: Load): BoardRow => boardRows(g.w, c, truck, { dest: "any", maxDh: 5_000, query: "" }).find((r) => r.l.id === l.id)!;
/** A load the dispatcher bids on at its floor: its ceiling well over the break-even, Book now under it. */
function biddable(g: TestGame, c: Company, truck: Truck, hub: number, nth = 0): Load {
  const l = loadAt(g, truck, hub, { bookNow: 0, ceiling: 30 }, nth);
  const be = rowOf(g, c, truck, l).be;
  l.ceiling = Math.round(be * 1.8 * 100) / 100;
  l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
  return l;
}
/** Steps to the round after now at `hour` (06 or 18), the hour hooks running. */
const toRoundAt = (g: TestGame, hour: number): void => {
  for (let i = 0; i < 48; i++) {
    clearBoard(g);
    g.stepHour();
    if (g.w.t % 60 === 0 && hourOf(g.w.t, g.w.cfg) === hour && (g.w.cfg.time.boardRoundHours as readonly number[]).includes(hour)) return;
  }
  throw new Error("no round");
};
/** A hub whose town is between `lo` and `hi` road miles from the truck's town, by the scan's measure too. */
const hubBetween = (g: TestGame, truck: Truck, lo: number, hi: number): number => {
  const h = g.w.net.hubs.map((_, i) => i).find((x) => {
    const p = placeOfHub(x);
    const road = placeLegMiles(g.w, truck.place, p);
    return road > lo && road < hi && placeMiles(g.w, truck.place, p) < hi && g.w.net.lanes.some((y) => y.origin === x && y.dest !== x);
  });
  if (h === undefined) throw new Error(g.w.net.hubs.map((_, x) => [x, Math.round(placeLegMiles(g.w, truck.place, placeOfHub(x))), Math.round(placeMiles(g.w, truck.place, placeOfHub(x)))]).filter((a) => a[1]! < 500).map((a) => a.join("/")).join(" "));
  return h;
};

/**
 * Item 1's played hours: the answer read at T0, then the world stepped hour by hour to the round with the board held still
 * (every other company's orders emptied, every load posted after T0 taken off the board, no Book now on the test loads);
 * the engine's own bids at the round, in its log, are the answer's, at the same rates and with the same profit.
 */
function playToRound(g: TestGame, c: Company, truck: Truck, keep: Set<number>): { roundT: number; bids: { loadId: number; rate: number; profitFd: number }[] } {
  const r0 = g.w.round;
  const hold = (): void => {
    for (const x of g.w.companies) if (x.id !== c.id) x.orders = [];
    for (const [id, l] of g.w.loads) if (l.status === "open" && !keep.has(id)) g.w.loads.delete(id);
  };
  for (let i = 0; i < 13 && g.w.round === r0; i++) {
    hold();
    g.stepHour();
  }
  const roundT = g.w.t;
  const bids = dispatchLogOf(g.w, c.id)
    .filter((e) => e.kind === "bid" && e.truckId === truck.id && e.t === roundT)
    .map((e) => {
      const b = e as Extract<typeof e, { kind: "bid" }>;
      return { loadId: b.loadId, rate: b.rate, profitFd: b.profitFd ?? NaN };
    });
  return { roundT, bids };
}
const answerBids = (g: TestGame, c: Company, truck: Truck): { roundT: number; bids: { loadId: number; rate: number; profitFd: number }[] } => {
  const ans = wouldBidOf(g.w, c, truck)!;
  expect(ans.skip).toBe(null);
  return { roundT: ans.roundT, bids: ans.bids.map((b) => ({ loadId: b.loadId, rate: b.rate, profitFd: b.profitFd })) };
};
const sameBids = (a: { loadId: number; rate: number; profitFd: number }[], b: { loadId: number; rate: number; profitFd: number }[]): void => {
  const by = (x: { loadId: number }, y: { loadId: number }) => x.loadId - y.loadId;
  const A = [...a].sort(by);
  const B = [...b].sort(by);
  expect(A.map((x) => x.loadId)).toEqual(B.map((x) => x.loadId));
  for (let i = 0; i < A.length; i++) {
    expect(A[i]!.rate).toBeCloseTo(B[i]!.rate, 6);
    expect(A[i]!.profitFd).toBeCloseTo(B[i]!.profitFd, 4);
  }
};
/**
 * Page batch P19, item 1: the engine's answer on the world as it stands, the reading the page took before P18 (the clocks
 * as they are now): dispatcher.limits.record off by path, so the answer reads no clocks at the round's minute.
 */
const asIsBids = (g: TestGame, c: Company, truck: Truck): ReturnType<typeof dispatcherWouldBid> => {
  const cfg = g.w.cfg;
  g.w.cfg = { ...cfg, dispatcher: { ...cfg.dispatcher, limits: { ...cfg.dispatcher.limits, record: { enabled: false } } as Limits } };
  try {
    return dispatcherWouldBid(g.w, c, truck);
  } finally {
    g.w.cfg = cfg;
  }
};
/** The truck idle since `hours` before now on the no-load clock, standing in its town. */
const idleFor = (g: TestGame, truck: Truck, hours: number): void => {
  expect(truck.status).toBe("idle");
  truck.idleSinceT = g.w.t - hours * 60;
  delete truck.sitSinceT;
};

describe("P18 item 1: the round's answer is read at the round's hour", () => {
  it("(a) idle 22 h at the reading, 34 h at the round, a load between its reach now and its reach then: the round's bids, rates and profits", async () => {
    const { g, c, truck } = await sitting(7_181, 0.25);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    const farHub = hubBetween(g, truck, 186, 250);
    const far = biddable(g, c, truck, farHub);
    idleFor(g, truck, 22);
    const now = reachLimit(g.w, c, truck)!;
    const then = reachAtRound(g.w, c, truck)!;
    expect(now.currentMi).toBeCloseTo(180, 6);
    expect(then.currentMi).toBeCloseTo(255, 6);
    expect(placeLegMiles(g.w, truck.place, far.originPlace)).toBeGreaterThan(now.currentMi);
    // The old reading (the engine's answer on the world as it stands) leaves the far load out: its reach is 180 now.
    expect(asIsBids(g, c, truck)!.bids.map((b) => b.loadId)).toEqual([near.id]);
    const read = answerBids(g, c, truck);
    expect(read.bids.map((b) => b.loadId).sort()).toEqual([near.id, far.id].sort());
    const played = playToRound(g, c, truck, new Set([near.id, far.id]));
    expect(played.roundT).toBe(read.roundT);
    sameBids(played.bids, read.bids);
  });

  it("(b) a floor that eases between the reading and the round: the bid's rate is the round's", async () => {
    const { g, c, truck } = await sitting(7_182, 0.25);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    idleFor(g, truck, 4);
    // The engine's answer on the world as it stands (the old reading): the floor and the ask at 4 h with no load.
    const asIs = asIsBids(g, c, truck)!.bids[0]!.rate;
    const read = answerBids(g, c, truck);
    expect(read.bids.map((b) => b.loadId)).toEqual([near.id]);
    // The floor eases by the round (the idle part grows from 4 h to 16 h): the round's rate is under the rate read now.
    expect(read.bids[0]!.rate).toBeLessThan(asIs - 0.005);
    const played = playToRound(g, c, truck, new Set([near.id]));
    sameBids(played.bids, read.bids);
  });

  it("(c) idle under a day at both, the floor at break-even: the same bids", async () => {
    const { g, c, truck } = await sitting(7_183, 0);
    clearBoard(g);
    toRoundAt(g, 6);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    const other = biddable(g, c, truck, truck.hub, 1);
    idleFor(g, truck, 2);
    const asIs = asIsBids(g, c, truck)!.bids;
    const read = answerBids(g, c, truck);
    expect(read.bids.length).toBe(2);
    // Under a day the ask still comes down toward the floor as the hours with no load grow (standingOrders.ts priceLoad), so
    // no rate at the round is over the reading now's, and one over break-even is under it.
    for (const b of read.bids) expect(b.rate).toBeLessThanOrEqual(asIs.find((x) => x.loadId === b.loadId)!.rate + 1e-9);
    expect(read.bids.some((b) => b.rate < asIs.find((x) => x.loadId === b.loadId)!.rate - 0.005)).toBe(true);
    const played = playToRound(g, c, truck, new Set([near.id, other.id]));
    sameBids(played.bids, read.bids);
  });

  it("(d) reach easing switched off: the far load stays out at the round too, and the floor's easing is the round's", async () => {
    const { g, c, truck } = await sitting(7_184, 0.25);
    withLimits(g, { reach: { ...REACH, enabled: false } });
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    const far = biddable(g, c, truck, hubBetween(g, truck, 186, 250));
    idleFor(g, truck, 22);
    expect(reachAtRound(g.w, c, truck)!.currentMi).toBeCloseTo(180, 6);
    const asIs = asIsBids(g, c, truck)!.bids[0]!.rate;
    const read = answerBids(g, c, truck);
    expect(read.bids.map((b) => b.loadId)).toEqual([near.id]);
    expect(read.bids[0]!.rate).toBeLessThan(asIs - 0.005);
    const played = playToRound(g, c, truck, new Set([near.id, far.id]));
    sameBids(played.bids, read.bids);
  });

  it("(e) a round past midnight: the driver's days out at the round, and a lease week that closes between", async () => {
    const { g, c, truck } = await sitting(7_185, 0.25);
    // Away from home, so the days out count one more at the day's end.
    c.homeHub = g.w.net.hubs.map((_, i) => i).find((h) => placeMiles(g.w, placeOfHub(h), truck.place) > 1_500)!;
    clearBoard(g);
    // The 18:00 round on the last day of a lease week, so the 06:00 round after it is in the next week.
    for (let i = 0; i < 8; i++) {
      toRoundAt(g, 18);
      if (dayOf(g.w.t, g.w.cfg) % 7 === 6) break;
    }
    expect(dayOf(g.w.t, g.w.cfg) % 7).toBe(6);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    idleFor(g, truck, 1);
    const d = g.w.staff[truck.driverId - 1]!;
    d.awayDays = 24;
    truck.leaseShareWeekFd = 100;
    g.w.cfg = { ...g.w.cfg };
    // Page batch P19, item 1: the engine's own reading at the round's minute (standingOrders.ts answerClocks, limitsui.ts roundView).
    const view = roundView(g.w, c, truck, wouldBidOf(g.w, c, truck)!.roundT);
    expect(view.w).not.toBe(g.w);
    expect(view.w.staff[truck.driverId - 1]!.awayDays).toBe(25);
    expect(g.w.staff[truck.driverId - 1]!.awayDays).toBe(24);
    expect(g.w.cfg.freeEntry.leases.enabled).toBe(true);
    expect(view.t.leaseShareWeekFd).toBe(0);
    expect(truck.leaseShareWeekFd).toBe(100);
    const read = answerBids(g, c, truck);
    expect(read.bids.map((b) => b.loadId)).toEqual([near.id]);
    const played = playToRound(g, c, truck, new Set([near.id]));
    expect(g.w.staff[truck.driverId - 1]!.awayDays).toBe(25);
    sameBids(played.bids, read.bids);
  });

  it("the card's bid profit is the round's, and two readings of one round give the same bid", async () => {
    const { g, c, truck } = await sitting(7_186, 0.25);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    idleFor(g, truck, 16);
    const first = nextBidOf(g.w, c, truck, rowOf(g, c, truck, near))!;
    const keep = new Set([near.id]);
    for (let h = 0; h < 6; h++) {
      for (const x of g.w.companies) if (x.id !== c.id) x.orders = [];
      for (const [id, l] of g.w.loads) if (l.status === "open" && !keep.has(id)) g.w.loads.delete(id);
      g.stepHour();
    }
    const second = nextBidOf(g.w, c, truck, rowOf(g, c, truck, near))!;
    expect(second.roundT).toBe(first.roundT);
    expect(second.rate).toBeCloseTo(first.rate, 6);
    expect(second.profitFd).toBeCloseTo(first.profitFd, 4);
    const played = playToRound(g, c, truck, keep);
    expect(played.bids[0]!.rate).toBeCloseTo(first.rate, 6);
    expect(played.bids[0]!.profitFd).toBeCloseTo(first.profitFd, 4);
  });

  it("the rules give the reach the round will use where it is wider: 'by then', the owner's figure and why", async () => {
    const { g, c, truck } = await sitting(7_187, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    idleFor(g, truck, 22);
    const line = insteadLine(g.w, c, truck, null);
    expect(line).toContain("up to 255 mi empty by then (your 180 mi, wider after a day with no load)");
    // Under a day at both: no "by then".
    idleFor(g, truck, 2);
    g.w.cfg = { ...g.w.cfg };
    expect(insteadLine(g.w, c, truck, null)).not.toContain("by then");
    expect(PENDING.nextReachByThen("180", 24)).toBe("your 180 mi, wider after a day with no load");
  });

  it("'It is the only load it bids on' only where the round's answer holds one bid", async () => {
    const { g, c, truck } = await sitting(7_188, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    const near = biddable(g, c, truck, truck.hub);
    const far = biddable(g, c, truck, hubBetween(g, truck, 186, 250));
    idleFor(g, truck, 22);
    const row = rowOf(g, c, truck, near);
    const card = { row, bid: nextBidOf(g.w, c, truck, row), mark: null } as unknown as NextCard;
    const line = insteadLine(g.w, c, truck, card);
    expect(line).not.toContain("the only load");
    expect(line).toContain("also bids at");
    expect(far.id).toBeGreaterThan(0);
  });
});

describe("P18 item 2: Defaults puts back a new world's rules, and asks first", () => {
  const owned: StandingOrder[] = [
    { kind: "bid", maxDeadheadMi: 400, price: { mode: "clearsNear", pct: 0.2 } },
    { kind: "floor", breakEvenPlusPct: 0.3, cheapOut: true },
    { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 800 } },
    { kind: "bookNow", breakEvenPlusPct: 0.1, maxDeadheadMi: 400 },
    { kind: "contracts", acceptOffers: true, spotAbovePct: null, maxDeadheadMi: 400 },
    { kind: "homeTime", afterDays: 10, restDays: 3 },
    { kind: "region", radiusMi: 300 },
  ];
  it("with the limits on: the switch-on sheet's rules at its defaults, the world's empty miles, the company's other orders kept", async () => {
    const { g, c } = await game(7_191);
    withLimits(g, ALL_ON);
    c.orders = structuredClone(owned);
    const out = defaultsOrders(g.w, c);
    const mi = defaultEmptyMi(g.w);
    const of = <K extends StandingOrder["kind"]>(k: K) => out.filter((o): o is Extract<StandingOrder, { kind: K }> => o.kind === k);
    expect(of("bid")).toEqual([{ kind: "bid", maxDeadheadMi: mi, price: { mode: "clearsNear", pct: 0 } }]);
    expect(of("floor")).toEqual([{ kind: "floor", breakEvenPlusPct: DEFAULT_MARGIN, cheapOut: false }]);
    expect(of("reposition")).toEqual([]);
    // Page batch P20, item 1: with Book now first (on in the live levers), Defaults puts back the order to book between rounds
    // at the floor and the bid's empty miles, never the owner's own; off, none, as before.
    expect(bookFirstShown(g.w)).toBe(true);
    expect(of("bookNow")).toEqual([{ kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: mi }]);
    expect(of("contracts")).toEqual([{ kind: "contracts", acceptOffers: false, spotAbovePct: null, maxDeadheadMi: mi }]);
    expect(of("homeTime")).toEqual([{ kind: "homeTime", afterDays: 10, restDays: 3 }]);
    expect(of("region")).toEqual([{ kind: "region", radiusMi: g.w.cfg.dispatcher.limits.defaultRegionMi ?? null }]);
    // The same rules a new company's switch-on sheet saves at its defaults.
    const { c: fresh } = await game(7_192);
    const x = sheetChoice(g.w, { ...fresh, orders: fresh.orders.filter((o) => o.kind !== "region") });
    const sheet = switchOnOrders([], x, null, mi, bookFirstShown(g.w)).filter((o) => o.kind !== "region");
    expect(out.filter((o) => o.kind !== "region" && o.kind !== "homeTime")).toEqual(sheet);
    // game.ts DEFAULT_ORDERS stays as it is.
    expect(DEFAULT_ORDERS.find((o) => o.kind === "bid")).toEqual({ kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0.25 } });
  });

  it("with the limits off: the first rules, as the switch's one button writes them", async () => {
    const { g, c } = await game(7_193);
    withLimits(g, { enabled: false });
    c.orders = structuredClone(owned);
    expect(defaultsOrders(g.w, c)).toEqual([...firstOrders(g.w), { kind: "homeTime", afterDays: 10, restDays: 3 }, { kind: "region", radiusMi: 300 }]);
  });

  it("asks first in the form's own words, in at most five lines, and the guide's row says what it sets", async () => {
    const { g, c } = await game(7_194);
    withLimits(g, ALL_ON);
    c.orders = structuredClone(owned);
    const x = defaultsTap(g.w, c);
    expect(x.key).toBe(DEFAULTS_KEY);
    // Page batch P22, item 5: what Put back does to each tick under More rules, and the night stop left as it is.
    expect(x.ask.startsWith(`Put back a new game's rules? Bid at what loads usually clear near, plus 0%, up to ${defaultEmptyMi(g.w)} mi empty. Home region: ${regionWords(g.w.cfg.dispatcher.limits.defaultRegionMi ?? null)}. Floor: break-even +5%.`)).toBe(true);
    expect(x.ask).toContain("Cheap way out, empty run, contracts: off.");
    expect(lines44(x.ask)).toBeLessThanOrEqual(6);
    expect(x.go).toBe("Put back");
    withLimits(g, { enabled: false });
    expect(defaultsTap(g.w, c).ask).not.toContain("Home region");
    expect(PENDING.guideBidClears(0)).toContain("Defaults sets it back to 0%, the same as a new game.");
    const panel = src("ui", "panels", "Dispatcher.tsx");
    expect(panel).not.toContain("DEFAULT_ORDERS");
    expect(panel).toContain("x={defaultsTap(w, c)}");
    expect(panel).toContain("const orders = defaultsOrders(w, c);");
  });
});

describe("P18 item 3: days off ordered, the lines say what the home rule does", () => {
  const farHome = (g: TestGame, truck: Truck, lo: number, hi: number): number => g.w.net.hubs.map((_, i) => i).find((h) => hubMiles(g.w, truck.hub, h) > lo && hubMiles(g.w, truck.hub, h) < hi)!;
  const order = (g: TestGame, truck: Truck): void => {
    g.w.staff[truck.driverId - 1]!.wantsHome = true;
    g.w.cfg = { ...g.w.cfg };
  };
  it("idle within the run's miles of home: no load toward home, so it runs home empty at the round, with its miles and cash", async () => {
    const { g, c, truck } = await sitting(7_195, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.homeHub = farHome(g, truck, 200, 380);
    order(g, truck);
    // Page batch P19: with labor.homeRun.noticeRounds 1 (the live levers) the round posts the run, and it goes a round later.
    expect(g.w.cfg.labor.homeRun?.noticeRounds).toBe(1);
    const plan = homeRunPlan(g.w, c, truck)!;
    expect(plan.first).toBe(false);
    expect(plan.runT).toBe(roundT(g.w, g.w.round + 2));
    const run = emptyRun(g.w, truck, truck.hub, c.homeHub);
    const when = whenAt(g.w, plan.runT);
    const line = insteadLine(g.w, c, truck, null);
    expect(line).toContain(`If it gets none by ${when}, the truck runs home empty then: ${run.mi} mi, about ${run.fd} FD.`);
    expect(line).not.toContain("might sit");
    expect(lines44(line)).toBeLessThanOrEqual(6);
    expect(sitFigure(g.w, truck)).toBe(`Its driver is due home. Unless the truck wins a load toward home first, it runs home empty at ${when}: ${run.mi} mi, about ${run.fd} FD.`);
    // Once the round has posted it, the run is the notice's: its own round, the first, and its own figures.
    playToRound(g, c, truck, new Set());
    clearBoard(g);
    const posted = homeRunPlan(g.w, c, truck)!;
    expect(posted.first).toBe(true);
    expect(posted.runT).toBe(plan.runT);
    expect(insteadLine(g.w, c, truck, null)).toBe(`The driver is due home. Leave it and your dispatcher bids only on loads toward home. There are none to bid on at ${when}, so the truck runs home empty then: ${posted.mi} mi, about ${posted.fd} FD. Then ${plan.days} days off.`);
  });

  it("idle farther than the run's miles: it waits for a load toward home until its idle rounds are up", async () => {
    const { g, c, truck } = await sitting(7_196, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.homeHub = farHome(g, truck, g.w.cfg.fatigue.homeward.deadheadWithinMi + 50, 5_000);
    order(g, truck);
    truck.idleRounds = 1;
    const k = g.w.cfg.fatigue.homeward.deadheadAfterRounds;
    const plan = homeRunPlan(g.w, c, truck)!;
    expect(plan.first).toBe(false);
    // The round the rule runs it posts it (labor.homeRun.noticeRounds 1), and it goes a round after.
    expect(plan.runT).toBe(roundT(g.w, g.w.round + k));
    const line = insteadLine(g.w, c, truck, null);
    expect(line).toContain(`If it gets none by ${whenAt(g.w, plan.runT)}, the truck runs home empty then:`);
    expect(line).not.toContain("might sit");
  });

  it("the round runs it home: the log shows the run, in the brief's form, and not the round's no-bid line beside it", async () => {
    const { g, c, truck } = await sitting(7_197, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.homeHub = farHome(g, truck, 200, 380);
    order(g, truck);
    const run = emptyRun(g.w, truck, truck.hub, c.homeHub);
    // Page batch P19, item 3: the first round posts the run home (labor.homeRun.noticeRounds 1), the next runs it; both lines
    // are the engine's own entries (via "home"), so a reload reads them the same.
    const posted = playToRound(g, c, truck, new Set());
    expect(posted.bids).toEqual([]);
    expect(truck.status).toBe("idle");
    expect(truck.moveNotice?.via).toBe("home");
    const no = truckNumber(g.w, truck);
    expect(didLines(g.w, c)).toContain(
      `${whenAt(g.w, posted.roundT)} · Truck ${no} heads home to ${placeWithState(g.w, placeOfHub(c.homeHub))} for days off. Until ${whenAt(g.w, truck.moveNotice!.dueT!)}, your dispatcher still takes a load that ends closer to home. If it finds none by then, the truck runs home empty: ${run.mi} mi, about ${run.fd} FD.`,
    );
    const played = playToRound(g, c, truck, new Set());
    expect(played.bids).toEqual([]);
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(c.homeHub);
    const lines = didLines(g.w, c);
    const at = whenAt(g.w, played.roundT);
    expect(lines).toContain(`${at} · Truck ${no} runs home empty for days off: ${run.mi} mi, about ${run.fd} FD.`);
    expect(lines.some((s) => s.startsWith(`${at} · Truck ${no}: no bid`))).toBe(false);
    expect(dispatchLogOf(g.w, c.id).some((e) => e.kind === "reposition" && e.via === "home" && e.t === played.roundT)).toBe(true);
  });

  it("on a job ending outside the home radius: the run from where it is free, at the first round after it is empty", async () => {
    const { g, c, truck } = await sitting(7_198, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    const l = biddable(g, c, truck, truck.hub);
    l.bookNow = 3;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
    c.homeHub = farHome(g, truck, 200, 5_000);
    order(g, truck);
    const plan = homeRunPlan(g.w, c, truck);
    if (plan === null) return; // the load ends inside the home radius: P17's line, tested there
    expect(plan.job).toBe(true);
    const line = insteadLine(g.w, c, truck, null);
    expect(line).toContain("The driver is due home. Leave it and your dispatcher bids only on loads toward home.");
    expect(line).toContain(plan.first ? `from ${placeWithState(g.w, plan.fromPlace)} at the first round after it's empty` : `waits at ${placeWithState(g.w, plan.fromPlace)} and runs home empty at the ${plan.rounds}th round after it's empty, about ${whenAt(g.w, plan.runT)}`);
    expect(line).not.toContain("might sit");
  });
});

describe("P18 item 5: a stop on the road named by what set it", () => {
  it("weather is held by weather, with its hours, and Needs you does not count it; a breakdown is broken down and counts", async () => {
    const { g, truck } = await game(7_201);
    truck.breakdownMin = 7 * 60 + 20;
    // Page batch P19, item 4: no cause kept by the engine: the hours left, as before.
    expect(holdWords(g.w, truck)).toBe("stopped, about 8 h");
    const town = placeWithState(g.w, townNear(g.w, truck));
    const end = whenAt(g.w, g.w.t + truck.breakdownMin);
    // The engine's record of the stop (dispatcherLimits.ts noteStop, as trips.ts, safety.ts and risk.ts call it).
    noteStop(g.w, truck, "weather", townNear);
    expect(holdOf(g.w, truck)?.cause).toBe("weather");
    expect(holdWords(g.w, truck)).toBe(`held by weather near ${town}, moves about ${end}`);
    expect(holdNeeds(g.w, truck)).toBe(false);
    noteStop(g.w, truck, "breakdown", townNear);
    expect(holdWords(g.w, truck)).toBe(`broken down near ${town}, moves about ${end}`);
    expect(holdNeeds(g.w, truck)).toBe(true);
    noteStop(g.w, truck, "outOfService", townNear);
    expect(holdWords(g.w, truck)).toBe(`out of service near ${town}, moves about ${end}`);
    expect(holdNeeds(g.w, truck)).toBe(true);
    noteStop(g.w, truck, "police", townNear);
    expect(holdWords(g.w, truck)).toBe(`stopped for the police report near ${town}, moves about ${end}`);
    expect(holdNeeds(g.w, truck)).toBe(false);
    expect(holdWhy(g.w, truck)).toContain(`It moves again about ${end}.`);
    truck.breakdownMin = 0;
    expect(holdWords(g.w, truck)).toBeNull();
    expect(holdOf(g.w, truck)).toBeNull();
    const logic = src("logic.tsx");
    expect(logic).toContain("else if (t.breakdownMin > 0 && holdNeeds(w, t))");
    expect(logic).not.toContain('<span class="bad"> · broken down</span>');
    // Page batch P19, item 4: the page reads no events for it any more.
    expect(src("main.tsx")).not.toContain("noteHold(w, e);");
  });
});

describe("P18 item 6: the month's lessor note ties to its row in whole FD", () => {
  // Six cards whose lessor share is 250.6 FD each: each card shows 251 (rolling.ts wholeLine), the books hold 1,503.6 (a
  // row of 1,504); each paid 53 of the week's 318 minimum, so its lessor row shows 198.
  const line = (): PayLine => ({ load: 1_002.4, settlement: 0, fuel: 300, tolls: 0, driver: 0, upkeep: 100, lessor: 250.6, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: 351.8, rent: 53 }) as PayLine;
  it("cards rounded up one by one: the note gives their sum and how far it is over the row", () => {
    let cards = 0;
    let minimum = 0;
    let exact = 0;
    for (let i = 0; i < 6; i++) {
      const raw = line();
      const card = wholeLine(raw);
      const lr = lessorRowsOf(card, true);
      cards += lr.minimum === null ? lr.share : lr.counted >= 0.5 ? lr.counted : 0;
      minimum += card.rent ?? 0;
      exact += raw.lessor;
    }
    expect(cards).toBe(1_188);
    expect(minimum).toBe(318);
    const row = Math.round(exact);
    expect(row).toBe(1_504);
    const month = {
      fromDay: 0, closedDay: 30, drawFd: 0, keptFd: 1_000, idleFuelFd: 0, loads: 6,
      spent: [{ line: "lessor", fd: row }], earned: [],
      delivered: { dispatcher: { loads: 6, profitFd: 1_000 }, owner: { loads: 0, profitFd: 0 } },
      offCard: { costs: { minimum }, income: {}, cardDrawFd: 0, idleFuelFd: 0, cardRows: { fuel: 0, upkeep: 0, tolls: 0, driver: 0, lessor: cards } },
    } as unknown as Parameters<typeof monthBridge>[0];
    const note = monthBridge(month).lessorNote!;
    expect(note).toBe("The lessor rows on your pay cards add up to 1,188. The other 318 is the weekly lease minimum, paid out of the same 25%. Together that's 1,506, which is 2 over this row because each card's share is rounded to whole FD.");
    expect(lines44(note)).toBeLessThanOrEqual(6);
    // The walkthrough's figures: 8,204 and 1,272 over a row of 9,473.
    expect(PENDING.monthLessorNote("8,204", "1,272", "25%", null, 3, "9,476")).toBe(
      "The lessor rows on your pay cards add up to 8,204. The other 1,272 is the weekly lease minimum, paid out of the same 25%. Together that's 9,476, which is 3 over this row because each card's share is rounded to whole FD.",
    );
  });
});

describe("P18 item 11: a round with a win reads as one account; one tap opens one row", () => {
  it("the won line counts the bids the round placed, the ones the win dropped and the ones lost to other carriers", async () => {
    const { g, c, truck } = await sitting(7_203);
    const w = g.w;
    const [a, b] = [placeOfHub(1), placeOfHub(2)];
    const p = { rate: 3, breakEven: 2.5, netFd: 100, profitFd: 100, fromPlace: a, toPlace: b };
    const bid = (loadId: number, result: "won" | "lost", lostTo?: object): DispatchLogEntry => ({ kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId, order: 0, atFloor: false, result, dhMi: 40, ...p, ...(lostTo ? { lostTo } : {}) }) as DispatchLogEntry;
    logDispatch(w, c, bid(9_100_001, "won"));
    for (let i = 0; i < 3; i++) logDispatch(w, c, bid(9_100_010 + i, "lost"));
    for (let i = 0; i < 4; i++) logDispatch(w, c, bid(9_100_020 + i, "lost", { companyId: 1, rate: 2.9, name: "Rival Lines", why: null }));
    await withGame(g, () => {
      const lines = didLines(w, c);
      const won = didLine(w, c, bid(9_100_001, "won"))!;
      expect(lines[0]).toBe(won + PENDING.didRoundAccount(3, 4));
      // Page batch P22, item 4: only the bids lost to other carriers have lines; the dropped ones are counted.
      expect(PENDING.didRoundAccount(3, 4)).toBe(" (8 bids this round: this one won, 3 were dropped when it did, and 4 lost to other carriers and have their own lines)");
      expect(PENDING.didRoundAccount(0, 1)).toBe(" (2 bids this round: this one won, and 1 lost to another carrier and has its own line)");
    });
  });

  it("Stop empty runs: each card's row has its own key, and Needs you opens the row of the card it lands on", async () => {
    const { g, c } = await game(7_204);
    withLimits(g, ALL_ON);
    const keys = ["card", "wall", "idle", "sat", "ways"].map((p) => stopRunsTap(g.w, c, p).key);
    expect(new Set(keys).size).toBe(5);
    expect(stopRunsTap(g.w, c).key).toBe(STOP_RUNS_KEY);
    expect(src("logic.tsx")).toContain('const ask = stopRunsTap(w, c, !own ? "card" : satTruck(t) ? "sat" : own.key.startsWith("wall:") ? "wall" : "idle");');
    expect(src("ui", "panels", "Fleet.tsx")).toContain('<NoticeLine t={t} place="wall" />');
    expect(src("ui", "SitsUI.tsx")).toContain('<NoticeLine t={t} place="sat" />');
  });
});

describe("P18 item 4: a shoulder ticket stays in Needs you, and the strip does not say the dispatcher picks the stop", () => {
  const parking = (g: TestGame): void => {
    const b = g.w.cfg.businesses;
    g.w.cfg = { ...g.w.cfg, businesses: { ...b, enabled: true, parking: { ...b.parking, stopInTown: true } } };
  };
  // Page batch P19, item 4: the engine's own record of the ticket (dispatcherLimits.ts noteTicket, as sites.ts calls it).
  const ticket = (g: TestGame, c: Company, truck: Truck): void => noteTicket(g.w, c, truck, 250, townNear);
  it("the newest ticket with the month's count and sum, until Leave it off or the tick; a reload forgets only Leave it off", async () => {
    const { g, c, truck } = await game(7_211);
    parking(g);
    c.nightStop = "shoulder" as Company["nightStop"];
    expect(shoulderNeedOf(g.w, c)).toBeNull();
    ticket(g, c, truck);
    expect(shoulderNeedOf(g.w, c)).toMatchObject({ fd: 250, count: 1, sumFd: 250, truckId: truck.id });
    g.stepHour();
    ticket(g, c, truck);
    const two = shoulderNeedOf(g.w, c)!;
    expect(two).toMatchObject({ count: 2, sumFd: 500, t: g.w.t });
    // Page batch P20, item 7: the town the ticket was near, and the switch's place just under More rules.
    const text = PENDING.needShoulder(1, "250", "Tue 02:00", 2, "500", PENDING.nightStopSwitchName, "Barstow, CA");
    expect(text).toBe(`Truck 1 got a 250 FD ticket Tue 02:00 for a night on the shoulder near Barstow, CA (2 this month, 500 FD). Turn on "Stop in a town at night" here, or on Your dispatcher's card, just under More rules.`);
    expect(lines44(text)).toBeLessThanOrEqual(5);
    expect(PENDING.needShoulder(1, "250", "Tue 02:00", 1, "250", PENDING.nightStopSwitchName)).not.toContain("this month");
    for (const mid of [true, false]) expect(lines44(PENDING.shoulderAsk(mid, 30))).toBeLessThanOrEqual(5);
    expect(PENDING.shoulderAsk(true, 30)).toContain("the miles there and back count as driven");
    // The tick takes it away; unticked again, it is back until let pass.
    c.nightStop = "town" as Company["nightStop"];
    expect(shoulderNeedOf(g.w, c)).toBeNull();
    c.nightStop = "shoulder" as Company["nightStop"];
    expect(shoulderNeedOf(g.w, c)).not.toBeNull();
    letShoulderPass(g.w, c);
    expect(shoulderNeedOf(g.w, c)).toBeNull();
    g.stepHour();
    ticket(g, c, truck);
    expect(shoulderNeedOf(g.w, c)).toMatchObject({ count: 3, sumFd: 750 });
    letShoulderPass(g.w, c);
    expect(shoulderNeedOf(g.w, c)).toBeNull();
    // A reload keeps the tickets (the engine's) and loses only the minute let pass (the page's): the card is back.
    forgetTickets(g.w);
    expect(shoulderNeedOf(g.w, c)).toMatchObject({ count: 3, sumFd: 750 });
    // The card's buttons: the tick through the confirm row, and Leave it off beside it.
    const logic = src("logic.tsx");
    expect(logic).toContain('run: () => act({ type: "set_night_stop", choice: "town" }, PENDING_RULES.nightStopSaved),');
    expect(logic).toContain('tap: needTap(ticketed, { key: "shoulder"');
    expect(logic).toContain("button: PENDING.shoulderLeaveOff,");
    expect(src("main.tsx")).not.toContain("noteShoulder(w, e);");
    // The strip: no "your dispatcher picks the stop" where the truck can only reach the shoulder.
    expect(src("ui", "panels", "Rolling.tsx")).not.toContain("ROLLING.tonightDispatcher");
  });
});

describe("P18 item 7: a bid under the card's own Book now says what Book now makes more", () => {
  it("the bid's line, then Book now's margin over it; none where the bid is not under Book now", async () => {
    const { g, c, truck } = await game(7_212);
    const l = loadAt(g, truck, truck.hub, { bookNow: 10.17 });
    const x = { row: { l }, netFd: 2_015, bid: { rate: 8.01, floor: 6, roundT: roundT(g.w, g.w.round + 1), profitFd: 1_004 } } as unknown as NextCard;
    const line = nextBidLine(g.w, x)!;
    expect(line.endsWith(" Book now makes 1,011 more, and the load is yours right away. The bid could win it for less, or lose it.")).toBe(true);
    expect(lines44(line)).toBeLessThanOrEqual(6);
    l.bookNow = 8;
    expect(nextBidLine(g.w, x)).not.toContain("Book now makes");
    void c;
  });
});

describe("P18 item 8: days off at home by the engine's clock, no days from home", () => {
  it("before they start, from and to; once started, the days left by the same clock; the floor names no days from home", async () => {
    const { g, c, truck } = await sitting(7_213);
    const w = g.w;
    const d = w.staff[truck.driverId - 1]!;
    const day = dayOf(w.t, w.cfg);
    const D = w.cfg.time.gameMinutesPerDay;
    const ordered = c.orders.find((o) => o.kind === "homeTime")?.restDays ?? w.cfg.fatigue.resetDays;
    // Driven today: the days off start tomorrow (labor.ts startHomeTime).
    d.drivenMinToday = 60;
    d.homeUntilDay = day + 1 + ordered;
    expect(daysOffClockWords(w, c, truck)).toBe(`${ordered} days off, from ${whenAt(w, (day + 1) * D)} to ${whenAt(w, (day + 1 + ordered) * D)}`);
    // The next day, started: the days left count down by the same clock, today counted.
    d.drivenMinToday = 0;
    d.homeUntilDay = day + ordered;
    expect(daysOffClock(w, c, truck)!.left).toBe(ordered);
    d.homeUntilDay = day + 2;
    expect(daysOffClockWords(w, c, truck)).toBe(`${ordered} days off, from ${whenAt(w, (day + 2 - ordered) * D)} to ${whenAt(w, (day + 2) * D)}, 2 days left`);
    expect(PENDING.insteadDaysOffClock("5 days off, from Sat 00:00 to Thu 00:00, 4 days left", "loads that end anywhere")).toBe(
      "Leave it and your dispatcher won't bid for this truck while its driver is on days off (5 days off, from Sat 00:00 to Thu 00:00, 4 days left). After that, it bids again on loads that end anywhere.",
    );
    // At home the floor's away part counts no days from home.
    d.homeUntilDay = null;
    d.awayDays = 22;
    c.homeHub = truck.hub;
    const eased = easedYours(w, c, truck, 10);
    expect(eased).not.toMatch(/days? from home/);
    if (eased !== PENDING.limitsFloorYours(10) && !eased.includes("no load")) expect(eased).toContain(PENDING.easedAwayHome);
  });
});

describe("P18 item 9: the empty-run order says why no run is planned", () => {
  it("before its rounds are up, the rounds it waits and those gone by; after, the reason the engine's record then keeps, in the log too", async () => {
    const { g, c, truck } = await sitting(7_214);
    const w = g.w;
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.orders = [...c.orders, { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 800 } }];
    truck.idleRounds = 0;
    const waits = emptyRunWhy(w, c, truck)!;
    expect(waits).toEqual({ kind: "waits", k: 2, passed: 0, fromT: roundT(w, w.round + 2) });
    expect(emptyRunWhyLine(w, c, truck)).toBe(`No empty run is planned yet. Your empty-run order waits for 2 rounds with no load, and 0 have passed. It first checks at ${whenAt(w, roundT(w, w.round + 2))}.`);
    truck.idleRounds = 1;
    // Page batch P19, item 3: the reason the order's own test gives for the next round (board.ts orderMiss), which the
    // engine's record keeps when the round comes (dispatcherLimits.ts RecordEntry "noRun").
    const miss = emptyRunWhy(w, c, truck)!;
    expect(miss.kind).toBe("miss");
    const line = emptyRunWhyLine(w, c, truck)!;
    expect(line.startsWith("No empty run is planned as things stand: ")).toBe(true);
    expect(lines44(line)).toBeLessThanOrEqual(6);
    const played = playToRound(g, c, truck, new Set());
    expect(truck.status).toBe("idle");
    const rec = dispatchRecordOf(w, c.id).find((x) => x.kind === "noRun" && x.truckId === truck.id && x.t === played.roundT);
    expect(rec).toBeDefined();
    if (miss.kind !== "miss" || rec?.kind !== "noRun") throw new Error("no reason");
    expect({ why: rec.why, hub: rec.hub ?? null, withinMi: rec.withinMi ?? null }).toEqual({ why: miss.why, hub: miss.hub, withinMi: miss.withinMi });
    await withGame(g, () => {
      const at = whenAt(w, played.roundT);
      const said = didLines(w, c).find((s) => s.startsWith(`${at} · Truck ${truckNumber(w, truck)}: no bid.`));
      expect(said).toBeDefined();
      expect(said).toContain(` Your empty-run order planned no run: ${runWhyWords(w, rec, true)}.`);
    });
  });
});

describe("P18 item 10: small lines", () => {
  it("the pickup it cannot make names the load; the not-yet-planned line keeps the 12 hours and the round apart", async () => {
    const { g, truck } = await game(7_215);
    const l = loadAt(g, truck, truck.hub, { latestPickupT: g.w.t + 60 });
    const chip = reachChip(g.w, l, { ok: false, why: "pickup", pickupT: g.w.t + 240 } as never, 1)!;
    const from = g.w.net.places[l.originPlace]!.name;
    const to = g.w.net.places[l.destPlace]!.name;
    expect(chip).toBe(`Truck 1 can't make the ${from} → ${to} load: its pickup closes ${whenAt(g.w, g.w.t + 60)}, and the truck reaches ${from} ${whenAt(g.w, g.w.t + 240)}.`);
    const s = PENDING.insteadNotFree(12, "Sat 17:46", "Sat 06:00", "loads that end anywhere, at break-even +5% or better, up to 180 mi empty");
    expect(s).toBe("The truck is free about Sat 17:46, often sooner. Leave it and your dispatcher bids from 12 h before that, first at Sat 06:00, give or take a round. It bids on loads that end anywhere, at break-even +5% or better, up to 180 mi empty. It might win none.");
    expect(lines44(s)).toBeLessThanOrEqual(6);
    const counts = PENDING.freeCounts("Sat 17:46", "Fri 15:46");
    expect(counts).toBe("The truck is free about Sat 17:46, later than its Fri 15:46 ETA. That counts the longest dock time and any wait for the receiver's hours or appointment.");
    expect(lines44(counts)).toBeLessThanOrEqual(4);
    expect(src("limitsui.ts")).toContain("return free.run.t - eta > 6 * 60 ? PENDING.freeCounts(whenAt(w, free.run.t), whenAt(w, eta)) : null;");
    expect(src("ui", "LimitsUI.tsx")).toContain("{freeCountsLine(w, c, t) ? <p class=\"muted small freecounts\">{freeCountsLine(w, c, t)}</p> : null}");
  });
});

describe("the producer's amendments", () => {
  const farHome = (g: TestGame, truck: Truck, lo: number, hi: number): number => g.w.net.hubs.map((_, i) => i).find((h) => hubMiles(g.w, truck.hub, h) > lo && hubMiles(g.w, truck.hub, h) < hi)!;

  it("the run home's log line keeps the miles and cash the Leave-it line gave, and on the run the line speaks of the run", async () => {
    const { g, c, truck } = await sitting(7_197, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.homeHub = farHome(g, truck, 200, 380);
    g.w.staff[truck.driverId - 1]!.wantsHome = true;
    // The live world's switch: a truck already running empty is priced as a turn at the nearest town (trips.ts emptyRunCost).
    g.w.cfg = { ...g.w.cfg, labor: { ...g.w.cfg.labor, turnWhileEmpty: true } };
    const plan = homeRunPlan(g.w, c, truck)!;
    expect(insteadLine(g.w, c, truck, null)).toContain(`the truck runs home empty then: ${plan.mi} mi, about ${plan.fd} FD.`);
    // An idle truck keeps its last leg's miles: here twice the run's, so the engine reads the truck as midway on its leg.
    truck.legMiles = 2 * placeLegMiles(g.w, truck.place, placeOfHub(c.homeHub));
    // Page batch P19: the first round posts the run home (labor.homeRun.noticeRounds 1), the next runs it, and the engine
    // logs it with its figures as it sets out.
    playToRound(g, c, truck, new Set());
    expect(truck.moveNotice?.via).toBe("home");
    const played = playToRound(g, c, truck, new Set());
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(c.homeHub);
    // Priced for the truck as it stands now, the run reads as a turn: another figure, and not the log's.
    expect(emptyRun(g.w, truck, truck.hub, c.homeHub).mi).not.toBe(plan.mi);
    expect(didLines(g.w, c)).toContain(`${whenAt(g.w, played.roundT)} · Truck ${truckNumber(g.w, truck)} runs home empty for days off: ${plan.mi} mi, about ${plan.fd} FD.`);
    // On the run the Leave-it line never speaks of a load the truck does not hold.
    const line = insteadLine(g.w, c, truck, null);
    expect(line).not.toContain("this load");
    expect(line).not.toContain("delivers");
    // Inside the home radius the round reads no load for the truck: the line still speaks of the run, never of days off begun.
    expect(["daysOff", "homeNone"]).toContain(dispatcherWouldBid(g.w, c, truck)?.skip);
    expect(line).toMatch(/^If you leave it, the \d+ days off already ordered start when this run gets home, unless a load is booked ahead first\. Your dispatcher won't bid for this truck until the days off end\.$/);
    expect(line).not.toContain("is on days off");
    expect(lines44(line)).toBeLessThanOrEqual(6);
    expect(nextMarkLine(g.w, c, { kind: "home", none: true, run: true })).toBe("Your dispatcher won't take it: the driver starts days off when this run ends at home, so the truck doesn't leave until they're over.");
    expect(nextMarkLine(g.w, c, { kind: "home", none: true })).toBe("Your dispatcher won't take it: the driver is home and due for days off, so the truck doesn't leave until they're over.");
    const arrive = PENDING.insteadHomeOnArrival(5, "Wed 18:00");
    expect(arrive).toBe("If you leave it, the 5 days off already ordered start when this run gets home, unless a load is booked ahead first. Your dispatcher bids at Wed 18:00 only if the truck isn't home by then, and not during the days off.");
    expect(lines44(arrive)).toBeLessThanOrEqual(6);
  });

  it("a long run home the planner does not read yet: the days off start when the truck arrives, and no load is spoken of", async () => {
    const { g, c, truck } = await sitting(7_198, 0);
    clearBoard(g);
    toRoundAt(g, 18);
    clearBoard(g);
    c.homeHub = farHome(g, truck, 900, 5_000);
    g.w.staff[truck.driverId - 1]!.wantsHome = true;
    g.w.cfg = { ...g.w.cfg };
    // Past the home rule's miles, it runs home empty once it has waited the rule's rounds.
    truck.idleRounds = g.w.cfg.fatigue.homeward.deadheadAfterRounds;
    // Page batch P19: posted at the first round (labor.homeRun.noticeRounds 1), run at the next.
    playToRound(g, c, truck, new Set());
    expect(truck.moveNotice?.via).toBe("home");
    playToRound(g, c, truck, new Set());
    expect(truck.status).toBe("repositioning");
    expect(truck.targetHub).toBe(c.homeHub);
    expect(dispatcherWouldBid(g.w, c, truck)?.skip).toBe("notFree");
    const line = insteadLine(g.w, c, truck, null);
    // Page batch P28, item 4: with labor.dueHomePlan the round reads the truck at home once it is planned and places no bid
    // (BidSkip homeNone), so no round is named: no bid until the days off end.
    expect(line).toMatch(/^If you leave it, the \d+ days off already ordered start when this run gets home, unless a load is booked ahead first\. Your dispatcher won't bid for this truck until the days off end\.$/);
    expect(lines44(line)).toBeLessThanOrEqual(6);
  });

  it("a bid priced from what loads clear near gives its rate as about; a bid priced over break-even gives it plain", async () => {
    expect(PENDING.nextBidsAt("5.38", "Fri 06:00", "+449", null, true)).toBe("Leave it and your dispatcher bids about 5.38 at Fri 06:00, about +449 if it wins.");
    expect(PENDING.nextBidsAt("5.38", "Fri 06:00", "+449", null)).toBe("Leave it and your dispatcher bids 5.38 at Fri 06:00, about +449 if it wins.");
    expect(PENDING.nextBidsAt("3.10", "Fri 06:00", "+48", "Under.", true)).toBe("Under. Leave it and it bids about 3.10 at Fri 06:00, about +48 if it wins.");
    const { g, c, truck } = await sitting(7_213, 0);
    clearBoard(g);
    const l = loadAt(g, truck, truck.hub, { bookNow: 3, ceiling: 30 });
    await withGame(g, () => {
      // The switch-on rules price a bid from what loads clear near: every load booked before the round moves that figure.
      expect(c.orders.some((o) => o.kind === "bid" && o.price.mode === "clearsNear")).toBe(true);
      const bid = nextBidOf(g.w, c, truck, rowOf(g, c, truck, l))!;
      expect(bid.near).toBe(true);
      const x = { row: { l }, netFd: 0, bid } as unknown as NextCard;
      // Page batch P20, item 2: with Book now first a bid raised to Book now gives "at least" the near figure.
      expect(nextBidLine(g.w, x)!).toMatch(bid.raised === true ? /your dispatcher bids at least / : /your dispatcher bids about /);
      expect(lines44(nextBidLine(g.w, { ...x, netFd: 9_999, bid: { ...bid, rate: 2, profitFd: 10 } })!)).toBeLessThanOrEqual(6);
      // The best other bid's rate, in the sentence that counts the round's bids, is "about" the same way.
      expect(otherBidsBest(g.w, c, truck, wouldBidOf(g.w, c, truck)!).top?.rate).toMatch(/^about \d/);
      // A bid priced over break-even is the engine's own figure for the round: no "about" on the rate.
      c.orders = c.orders.map((o) => (o.kind === "bid" ? { ...o, price: { mode: "breakEvenPlus", pct: 0.25 } } : o)) as StandingOrder[];
      const plain = nextBidOf(g.w, c, truck, rowOf(g, c, truck, l));
      if (plain) {
        expect(plain.near).toBe(false);
        expect(nextBidLine(g.w, { ...x, bid: plain })!).not.toContain("bids about");
      }
    });
  });

  it("days off ordered with the clock standing still: the round's answer and the cards are read afresh", async () => {
    const { g, c, truck } = await sitting(7_214, 0);
    clearBoard(g);
    loadAt(g, truck, truck.hub, { bookNow: 3, ceiling: 30 });
    await withGame(g, () => {
      const ans = wouldBidOf(g.w, c, truck);
      const cards = nextThree(g.w, c, truck);
      expect(wouldBidOf(g.w, c, truck)).toBe(ans);
      expect(nextThree(g.w, c, truck)).toBe(cards);
      // The order sets the driver's wish for home; the clock, the config and the company's orders are as they were.
      g.w.staff[truck.driverId - 1]!.wantsHome = true;
      expect(wouldBidOf(g.w, c, truck)).not.toBe(ans);
      expect(nextThree(g.w, c, truck)).not.toBe(cards);
    });
  });

  it("the empty-run order's reasons are readings of the board as it stands", () => {
    expect(PENDING.runWhyHere).toBe("No empty run is planned as things stand. A load within reach pays from where the truck is, so your order keeps it here.");
    // Page batch P19, item 3: the reason the engine's record keeps (NoRunWhy), read for the next round.
    const none = PENDING.runWhyMiss(PENDING.runWhy("nothing", null, "800", null, false));
    expect(none).toBe("No empty run is planned as things stand: no other market is within 800 mi.");
    expect(lines44(none)).toBeLessThanOrEqual(5);
  });
});

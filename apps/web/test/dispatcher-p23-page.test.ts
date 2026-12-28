import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  addTruck,
  autoBook,
  dispatcherWouldBook,
  dispatchLogOf,
  dispatchRecordOf,
  EQUIPMENT,
  hourOf,
  hubMiles,
  lookTimesToRound,
  newStaff,
  noteStop,
  placeLegMiles,
  placeOfHub,
  roundT,
  seatDriver,
  startEmptyRun,
  townNear,
  truckFloor,
  type Company,
  type DispatchLogEntry,
  type Load,
  type StandingOrder,
  type Truck,
} from "@lanes/engine";
import { noteActApplied } from "../src/actsapplied.js";
import { boardRows, rateShown, type BoardRow } from "../src/board.js";
import { PENDING, lines44 } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { emptyRunWhy, emptyRunWhyLine, floorYours, insteadLine, lookLine, nextMark, nextMarkLine, nextThree, placeWithState, wouldBidOf, wouldBookOf } from "../src/limitsui.js";
import { holdWords, nightFirstShown, nightStop } from "../src/rolling.js";
import { floorWords, sitFigure } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P23 (2026-12-12): the page's side of the independent review. The look's answer is read for the fleet (board.ts
 * fleetWouldBook); every reading kept for the game minute is read afresh after an action (actsapplied.ts); the empty-run
 * order's reason follows the engine's holds before the order (board.ts maybeReposition); a floor the cheap way out eases
 * under break-even is never called "break-even"; and the words for the order to book, the late free time and a stopped truck.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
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
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};

/** A reading with every kept reading dropped first: the reading a fresh minute would give. */
const afresh = <T,>(f: () => T): T => {
  noteActApplied();
  return f();
};

/** The company's rules: a bid order at 180 mi, the order to book at the floor, the floor `floor`, the region anywhere, and `more`. */
function rules(floor: Extract<StandingOrder, { kind: "floor" }>, more: StandingOrder[] = []): StandingOrder[] {
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow" && o.kind !== "bid");
  return [
    ...keep,
    { kind: "bid", maxDeadheadMi: 180, price: { mode: "breakEvenPlus", pct: 0.05 } },
    { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 },
    floor,
    { kind: "region", radiusMi: null },
    ...more,
  ];
}

/** A person's company at LAX with the rules above, the clock two hours after the round in hand, the board cleared. */
async function sitting(seed: number, more: StandingOrder[] = [], clock = true): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P23 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  c.firstHandBidDay = 0;
  expect(g.act({ type: "set_standing_orders", orders: rules({ kind: "floor", breakEvenPlusPct: 0 }, more) }).ok).toBe(true);
  const w = g.w;
  if (clock) {
    w.t = roundT(w, w.round) + 2 * 60;
    expect(w.t).toBeLessThan(roundT(w, w.round + 1) - 4 * 60);
  }
  truck.idleSinceT = w.t - 2 * 60;
  delete truck.sitSinceT;
  clearBoard(g);
  return { g, c, truck };
}

/** A second truck for the company, a hired driver at the wheel, idle where the first stands. */
function secondTruck(g: TestGame, c: Company, a: Truck): Truck {
  const w = g.w;
  const b = addTruck(w, c, "owned", "workhorse", a.trailer);
  const s = newStaff(w, "driver", 0.6, 0.6);
  s.status = "employed";
  s.companyId = c.id;
  s.pay = 0.6;
  w.staffByCompany.get(c.id)!.push(s);
  seatDriver(w, s, b);
  b.place = b.targetPlace = a.place;
  b.hub = b.targetHub = a.hub;
  b.idleSinceT = a.idleSinceT;
  return b;
}

function loadAt(g: TestGame, truck: Truck, x: Partial<Load> = {}, nth = 0): Load {
  const w = g.w;
  const lane = w.net.lanes.filter((y) => y.origin === truck.hub && y.dest !== truck.hub)[nth]!;
  const from = truck.place;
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
const laneOf = (g: TestGame, l: Load): string => `${placeWithState(g.w, l.originPlace)} → ${placeWithState(g.w, l.destPlace)}`;
const has = (t: Truck, l: Load): boolean => t.loadId === l.id || t.nextLoadId === l.id;
/** A hub farther than `mi` from the company's home hub, with lanes out of it. */
const farHub = (g: TestGame, c: Company, mi: number): number => g.w.net.hubs.map((_, i) => i).find((i) => hubMiles(g.w, c.homeHub, i) > mi && g.w.net.lanes.some((y) => y.origin === i && y.dest !== i))!;
const moveTo = (g: TestGame, t: Truck, hub: number): void => {
  t.hub = t.targetHub = hub;
  t.place = t.targetPlace = placeOfHub(hub);
};

/**
 * Two idle trucks at one town and two loads whose Book now clears both trucks' floors: L, the one each truck alone would
 * book (the look's own pick, by what it pays the truck), and M, the other.
 */
async function twoTrucks(seed: number): Promise<{ g: TestGame; c: Company; a: Truck; b: Truck; L: Load; M: Load }> {
  const { g, c, truck: a } = await sitting(seed);
  const b = secondTruck(g, c, a);
  const one = loadAt(g, a, { bookNow: 29 }, 0);
  const two = loadAt(g, a, { bookNow: 20 }, 1);
  const pick = alone(g, c, a)?.loadId;
  expect(alone(g, c, b)?.loadId).toBe(pick);
  const [L, M] = pick === one.id ? [one, two] : [two, one];
  expect(pick).toBe(L.id);
  return { g, c, a, b, L, M };
}
/** The truck read alone, as the page read it before: the first look that books it a load. */
const alone = (g: TestGame, c: Company, t: Truck) => lookTimesToRound(g.w, c).map((x) => dispatcherWouldBook(g.w, c, t, x)).find((x) => x !== null);

// --- Item 1: the look's answer for the fleet ---------------------------------------------------------------------------

describe("P23 item 1: the look's answer is read for the fleet", () => {
  it("two idle trucks in reach of one load that clears both floors: one card names it, the other its own next pick; the look then books what each card named", async () => {
    const { g, c, a, b, L, M } = await twoTrucks(7_231);
    const w = g.w;
    await withGame(g, () => {
      // Each truck alone: the same load for both, the answer the page read before.
      expect(alone(g, c, a)?.loadId).toBe(L.id);
      expect(alone(g, c, b)?.loadId).toBe(L.id);
      const x = wouldBookOf(w, c, a)!;
      const y = wouldBookOf(w, c, b)!;
      expect(new Set([x.loadId, y.loadId])).toEqual(new Set([L.id, M.id]));
      expect(x.mayBeSkipped).toBe(false);
      expect(y.mayBeSkipped).toBe(false);
      // One card names L, the other M: never both L.
      const lines = [lookLine(w, c, a)!, lookLine(w, c, b)!];
      expect(lines.filter((s) => s.includes(laneOf(g, L))).length).toBe(1);
      expect(lines.filter((s) => s.includes(laneOf(g, M))).length).toBe(1);
      for (const s of lines) expect(lines44(s)).toBeLessThanOrEqual(6);
      expect(sitFigure(w, a)).toBe(lookLine(w, c, a, false));
      expect(sitFigure(w, b)).toBe(lookLine(w, c, b, false));
      // The world at the look: each truck books the load its card named, and the log says so.
      expect(x.lookT).toBe(y.lookT);
      // Every other company's orders emptied, so no other carrier books a load first.
      for (const o of w.companies) if (o.id !== c.id) o.orders = [];
      w.t = x.lookT;
      autoBook(w);
      const named = new Map([[a.id, x.loadId], [b.id, y.loadId]]);
      for (const t of [a, b]) expect(t.loadId === named.get(t.id) || t.nextLoadId === named.get(t.id)).toBe(true);
      const books = dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book" && e.t === x.lookT);
      expect(new Map(books.map((e) => [e.truckId, e.loadId]))).toEqual(named);
    });
  }, 180_000);

  it("with the one load only: one card names it, and the other says what it says where no look books", async () => {
    const { g, c, a, b, L, M } = await twoTrucks(7_232);
    const w = g.w;
    w.loads.delete(M.id);
    await withGame(g, () => {
      const x = wouldBookOf(w, c, a);
      const y = wouldBookOf(w, c, b);
      expect([x?.loadId, y?.loadId].filter((id) => id === L.id).length).toBe(1);
      const none = x === null ? a : b;
      expect(wouldBookOf(w, c, none)).toBeNull();
      expect(lookLine(w, c, none)).toBeNull();
      expect(insteadLine(w, c, none)).not.toContain(laneOf(g, L) + " at Book now");
      const lookT = (x ?? y)!.lookT;
      for (const o of w.companies) if (o.id !== c.id) o.orders = [];
      w.t = lookT;
      autoBook(w);
      expect(has(none === a ? b : a, L)).toBe(true);
      expect(none.status).toBe("idle");
      expect(none.nextLoadId).toBeUndefined();
    });
  }, 180_000);

  it("the page reads the fleet's answer once for the company and keeps it", () => {
    const s = src("limitsui.ts");
    expect(s).toContain("ans: fleetWouldBook(w, c)");
    expect(s).toContain("return hit.ans.get(t.id) ?? null;");
    expect(s).not.toContain("ans = dispatcherWouldBook(w, c, t, at);");
  });
});

// --- Item 2: kept readings read afresh after an action ------------------------------------------------------------------

describe("P23 item 2: the readings kept for the game minute read afresh after an action", () => {
  it("every place an action is applied counts it, and every kept reading is dropped when the count moves", () => {
    // (An order that throws partway goes up from the catch between the two: no reading is kept of a world it broke.)
    expect(src("game.ts")).toMatch(/r = applyAction\(this\.w, who\.id, action\);\n    \} catch \(e\) \{[^}]*throw e;\n    \}\n    \/\/ Page batch P23, item 2: the readings kept for the game minute read afresh after it \(actsapplied\.ts\)\.\n    noteActApplied\(\);/);
    const live = src("live.ts");
    expect(live.match(/noteActApplied\(\)/g)?.length).toBe(2);
    expect(src("state.ts")).toContain("const r = g.act(a, as);");
    // limitsui.ts: wouldBidOf, wouldBookOf, nextThree, and the desk's reach on the board (deskReach, wave 4).
    for (const [file, n] of [["exits.ts", 1], ["sitsui.ts", 1], ["limitsui.ts", 4], ["logic.tsx", 1]] as const) expect(src(file).match(/actsApplied\(\)/g)?.length).toBe(n);
  });

  it("a changed order saved inside the minute: the empty-run reason reads afresh", async () => {
    const { g, c, truck } = await sitting(7_233, [{ kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } }]);
    const w = g.w;
    truck.idleRounds = 3;
    const l = loadAt(g, truck, { bookNow: 0 });
    const be = rowOf(g, c, truck, l).be;
    l.ceiling = Math.round(be * 1.3 * 100) / 100;
    l.bookNow = Math.round(be * 1.25 * 100) / 100;
    await withGame(g, () => {
      const t0 = w.t;
      expect(emptyRunWhy(w, c, truck)).toEqual({ kind: "miss", why: "paysHere", hub: null, withinMi: null });
      const before = emptyRunWhyLine(w, c, truck);
      // The floor raised to 100%: the load no longer pays the truck where it stands.
      expect(g.act({ type: "set_standing_orders", orders: rules({ kind: "floor", breakEvenPlusPct: 1 }, [{ kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } }]) }).ok).toBe(true);
      expect(w.t).toBe(t0);
      const after = emptyRunWhy(w, c, truck);
      expect(after).not.toEqual({ kind: "miss", why: "paysHere", hub: null, withinMi: null });
      expect(after).toEqual(afresh(() => emptyRunWhy(w, c, truck)));
      expect(emptyRunWhyLine(w, c, truck)).not.toBe(before);
    });
  }, 180_000);

  it("days off ordered inside the minute: the idle card and the round's answer read afresh", async () => {
    const { g, c, truck } = await sitting(7_234);
    const w = g.w;
    loadAt(g, truck, { bookNow: 0 });
    await withGame(g, () => {
      expect(truck.hub).toBe(c.homeHub);
      const t0 = w.t;
      const card0 = sitFigure(w, truck);
      const ans0 = wouldBidOf(w, c, truck);
      expect(ans0?.skip).toBeNull();
      // At home, so the days off start at once; the truck stays idle where it stands.
      expect(g.act({ type: "send_home", truckId: truck.id }).ok).toBe(true);
      expect(w.t).toBe(t0);
      expect(truck.status).toBe("idle");
      const card = sitFigure(w, truck);
      expect(card).not.toBe(card0);
      expect(card).toBe(afresh(() => sitFigure(w, truck)));
      expect(wouldBidOf(w, c, truck)?.skip).toBe("daysOff");
    });
  }, 180_000);

  it("days off ordered and called off inside the minute: the truck card and the round's answer read afresh", async () => {
    const { g, c, truck } = await sitting(7_235);
    const w = g.w;
    moveTo(g, truck, farHub(g, c, 400));
    await withGame(g, () => {
      const t0 = w.t;
      expect(g.act({ type: "send_home", truckId: truck.id }).ok).toBe(true);
      const ordered = insteadLine(w, c, truck);
      expect(ordered).toBe(afresh(() => insteadLine(w, c, truck)));
      expect(g.act({ type: "call_off_home", truckId: truck.id }).ok).toBe(true);
      expect(w.t).toBe(t0);
      const called = insteadLine(w, c, truck);
      expect(called).not.toBe(ordered);
      expect(called).toBe(afresh(() => insteadLine(w, c, truck)));
      expect(wouldBidOf(w, c, truck)).toEqual(afresh(() => wouldBidOf(w, c, truck)));
      expect(nextThree(w, c, truck)).toEqual(afresh(() => nextThree(w, c, truck)));
    });
  }, 180_000);

  it("a hand bid replaced with another load inside the minute: the other truck's card follows", async () => {
    const { g, c, a, b, L, M } = await twoTrucks(7_236);
    const w = g.w;
    await withGame(g, () => {
      const first = wouldBookOf(w, c, a)!.loadId === L.id ? a : b;
      const other = first === a ? b : a;
      const t0 = w.t;
      // The other truck bids by hand on L: the company's looks leave L, so the first truck's card names M.
      expect(g.act({ type: "place_bid", truckId: other.id, loadId: L.id, rate: 25 }).ok).toBe(true);
      expect(wouldBookOf(w, c, first)?.loadId).toBe(M.id);
      expect(lookLine(w, c, first)).toContain(laneOf(g, M));
      // The hand bid moved to M: the first truck's card names L again.
      expect(g.act({ type: "place_bid", truckId: other.id, loadId: M.id, rate: 19 }).ok).toBe(true);
      expect(w.t).toBe(t0);
      expect(wouldBookOf(w, c, first)?.loadId).toBe(L.id);
      expect(lookLine(w, c, first)).toContain(laneOf(g, L));
      expect(wouldBookOf(w, c, first)).toEqual(afresh(() => wouldBookOf(w, c, first)));
      expect(wouldBidOf(w, c, other)).toEqual(afresh(() => wouldBidOf(w, c, other)));
    });
  }, 180_000);

  it("a load booked by hand inside the minute: another truck's card stops naming it", async () => {
    const { g, c, a, b, L } = await twoTrucks(7_237);
    const w = g.w;
    await withGame(g, () => {
      const first = wouldBookOf(w, c, a)!.loadId === L.id ? a : b;
      const other = first === a ? b : a;
      expect(lookLine(w, c, first)).toContain(laneOf(g, L));
      expect(wouldBidOf(w, c, first)?.bids.some((x) => x.loadId === L.id)).toBe(true);
      const t0 = w.t;
      expect(g.act({ type: "book_load", truckId: other.id, loadId: L.id }).ok).toBe(true);
      expect(w.t).toBe(t0);
      expect(wouldBookOf(w, c, first)?.loadId).not.toBe(L.id);
      expect(lookLine(w, c, first) ?? "").not.toContain(laneOf(g, L));
      expect(wouldBidOf(w, c, first)?.bids.some((x) => x.loadId === L.id) ?? false).toBe(false);
      expect(nextThree(w, c, first).some((x) => x.row.l.id === L.id)).toBe(false);
    });
  }, 180_000);
});

// --- Item 3: the empty-run order's reason follows the engine's holds ------------------------------------------------------

describe("P23 item 3: no empty-run reason where the engine holds the truck before the order", () => {
  it("a driver past the home rule's days out with no order given, between midnight and the next round: no reason; one day short: the reason", async () => {
    const { g, c, truck } = await sitting(7_238, [{ kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } }, { kind: "homeTime", afterDays: 21, restDays: 5 }], false);
    const w = g.w;
    moveTo(g, truck, farHub(g, c, 400));
    // To 02:00, between midnight and the 06:00 round.
    for (let i = 0; i < 30 && !(hourOf(w.t, w.cfg) === 2); i++) {
      clearBoard(g);
      g.stepHour();
    }
    clearBoard(g);
    expect(hourOf(w.t, w.cfg)).toBe(2);
    expect(truck.status).toBe("idle");
    expect(roundT(w, w.round + 1) - w.t).toBe(4 * 60);
    truck.idleRounds = 3;
    const d = w.staff[truck.driverId - 1]!;
    expect(d.wantsHome).toBe(false);
    await withGame(g, () => {
      d.awayDays = 20;
      noteActApplied();
      const why = emptyRunWhy(w, c, truck);
      expect(why).not.toBeNull();
      expect(emptyRunWhyLine(w, c, truck)).not.toBeNull();
      d.awayDays = 21;
      noteActApplied();
      expect(emptyRunWhy(w, c, truck)).toBeNull();
      expect(emptyRunWhyLine(w, c, truck)).toBeNull();
    });
    // The round: the home rule takes the truck (its driver now wants home), and the engine records no round of the empty-run order for it.
    const r0 = w.round;
    for (let i = 0; i < 6 && w.round === r0; i++) {
      for (const x of w.companies) if (x.id !== c.id) x.orders = [];
      clearBoard(g);
      g.stepHour();
    }
    expect(d.wantsHome).toBe(true);
    expect(dispatchRecordOf(w, c.id).some((x) => x.kind === "noRun" && x.truckId === truck.id && x.t === w.t)).toBe(false);
  }, 180_000);

  it("before midnight, one day short of the days out now and at them by the round: no reason, as the round reads the days out", async () => {
    const { g, c, truck } = await sitting(7_239, [{ kind: "reposition", afterIdleRounds: 1, to: { openLoadsWithinMi: 400 } }, { kind: "homeTime", afterDays: 21, restDays: 5 }], false);
    const w = g.w;
    moveTo(g, truck, farHub(g, c, 400));
    for (let i = 0; i < 30 && !(hourOf(w.t, w.cfg) === 20); i++) {
      clearBoard(g);
      g.stepHour();
    }
    clearBoard(g);
    expect(hourOf(w.t, w.cfg)).toBe(20);
    truck.idleRounds = 3;
    const d = w.staff[truck.driverId - 1]!;
    await withGame(g, () => {
      d.awayDays = 20;
      noteActApplied();
      expect(emptyRunWhy(w, c, truck)).toBeNull();
      d.awayDays = 19;
      noteActApplied();
      expect(emptyRunWhy(w, c, truck)).not.toBeNull();
    });
  }, 180_000);

  it("the holds read in board.ts maybeReposition's order", () => {
    const s = src("limitsui.ts");
    expect(s).toContain("if (!crewed(t) || c.authority.status !== \"active\" || t.nextLoadId !== undefined || ordersWaitForHand(w, c)) return false;");
    expect(s).toContain("if (resting(v.w, v.t) || needsHome(v.w, c, v.t)) return false;");
    expect(s).toContain("if (handOverWaiting(v.w, c, v.t) && c.orders.some((o) => o.kind === \"bid\")) return false;");
  });
});

// --- Item 4: a floor eased under break-even is said so ------------------------------------------------------------------

describe("P23 item 4: a floor the cheap way out eases under break-even is never called break-even", () => {
  it("an owner who ticks the cheap way out: the floor's words and its bracket say it; one who does not: as before", async () => {
    const { g, c, truck } = await sitting(7_240);
    const w = g.w;
    moveTo(g, truck, farHub(g, c, 400));
    truck.idleSinceT = w.t - 30 * 60;
    delete truck.sitSinceT;
    const l = loadAt(g, truck, { bookNow: 0 });
    const e = EQUIPMENT.indexOf(l.equipment);
    w.reloadIndex[l.dest * EQUIPMENT.length + e] = 3 * (w.reloadIndex[l.origin * EQUIPMENT.length + e] ?? 1);
    const be = rowOf(g, c, truck, l).be;
    await withGame(g, () => {
      for (const ticked of [true, false]) {
        expect(g.act({ type: "set_standing_orders", orders: rules({ kind: "floor", breakEvenPlusPct: 0.3, cheapOut: ticked }) }).ok).toBe(true);
        const floor = truckFloor(w, c, truck, l, be);
        // A load whose ceiling and Book now fall under the floor, so its card is marked by the floor.
        l.ceiling = Math.round(floor * 0.95 * 100) / 100;
        l.bookNow = Math.round(floor * 0.9 * 100) / 100;
        noteActApplied();
        const words = floorWords(l, floor, be);
        const bracket = floorYours(w, c, truck, floor, be);
        const row = rowOf(g, c, truck, l);
        const m = nextMark(w, c, truck, row, truck.hub, truck.place);
        expect(m?.kind).toBe("floor");
        const line = nextMarkLine(w, c, m!, truck);
        if (ticked) {
          expect(floor).toBeLessThan(be - 0.005);
          expect(words).toBe(PENDING.floorCheapOut(rateShown(l, floor)));
          expect(words).not.toMatch(/^break-even/);
          expect(bracket).toContain(PENDING.floorUnderBreakEven);
          expect(line).toContain(PENDING.floorUnderBreakEven);
          expect(PENDING.sitShortUnder("A", "B", "1.00", "+5", null, words)).toBe(`Best in reach: A → B makes +5 FD at its ceiling of 1.00/mi. That's not enough for your floor of ${rateShown(l, floor)}/mi, under break-even with Cheap way out on.`);
        } else {
          expect(floor).toBeGreaterThanOrEqual(be - 0.005);
          expect(words).toBe(PENDING.limitsFloorWords(Math.max(0, Math.round((floor / be - 1) * 100))));
          expect(bracket ?? "").not.toContain(PENDING.floorUnderBreakEven);
          expect(line).not.toContain(PENDING.floorUnderBreakEven);
        }
        expect(lines44(line)).toBeLessThanOrEqual(6);
      }
    });
  }, 180_000);

  it("the eased bracket's longest form still fits six lines", () => {
    const s = PENDING.nextWontFloor("10.00", "10.00", PENDING.limitsFloorEased(500, PENDING.easedAwayHome, true, true));
    expect(s).toContain("; under break-even with Cheap way out on)");
    expect(lines44(s)).toBeLessThanOrEqual(6);
    expect(PENDING.limitsFloorEased(5, "no load for 1 d", false)).toBe("eased from your +5%: no load for 1 d");
  });
});

// --- Item 5: words ------------------------------------------------------------------------------------------------------

describe("P23 item 5: the order to book, the late free time and a stopped truck", () => {
  it("the order to book says the floor is the truck's at the look, easing with the config's hours; six lines at most", async () => {
    const { g } = await sitting(7_241);
    const k = g.w.cfg.bookNow;
    const rounds = "06:00 and 18:00";
    const all = [PENDING.bookFirstOn(k.autoEveryHours, rounds, k.desperation.idleHours), PENDING.limitsBookFirst(k.autoEveryHours, null, k.desperation.idleHours), PENDING.limitsBookFirst(k.autoEveryHours, "5%", k.desperation.idleHours), PENDING.guideBookFirst(k.autoEveryHours, rounds, k.desperation.idleHours)];
    for (const s of all) {
      expect(s).toMatch(new RegExp(`all the way by ${k.desperation.idleHours} (h|hours)`));
      expect(s).toMatch(/floor at the time|The floor eases the longer the truck goes without a load/);
      expect(lines44(s)).toBeLessThanOrEqual(6);
      expect(s).not.toContain("\u2014");
    }
    // Page batch P24, item 2: and the look after the round from its switch.
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain("PENDING.bookFirstOn(w.cfg.bookNow.autoEveryHours, roundHoursWords(w), w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true)");
    expect(src("ui", "LimitsUI.tsx")).toContain("PENDING.limitsBookFirst(w.cfg.bookNow.autoEveryHours, ownBookNowPlus(c), w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true)");
    expect(src("guide", "operations.ts")).toContain("PENDING.guideBookFirst(cfg.bookNow.autoEveryHours, roundHoursWords({ cfg }), cfg.bookNow.desperation.idleHours, lookAfterCfg(cfg))");
  }, 180_000);

  it("the late free time is the time the dispatcher plans for, never a bound", () => {
    const usual = PENDING.insteadNotFreeUsual("Mon 06:00", "Mon 09:00", 12, "Sun 18:00", "loads that end anywhere");
    expect(usual).toContain("its next load must still work from Mon 09:00");
    const guide = PENDING.guideRounds("06:00 and 18:00", 2, 12, 1).join(" ");
    const log = PENDING.didNoBid("Fri 06:00", 1, "No load", true, { at: "Mon 09:00", latest: true });
    expect(log).toContain("which must still work from Mon 09:00");
    for (const s of [usual, guide, log]) {
      expect(s).not.toContain("at the latest");
      expect(s).not.toContain("its latest time");
    }
    expect(guide).toContain("though the truck can run later than that");
    for (const s of PENDING.guideRounds("06:00 and 18:00", 2, 12, 1)) expect(lines44(s.replace(/<\/?b>/g, ""))).toBeLessThanOrEqual(6);
  });

  it("a stopped truck on a long run: its card gives the stop's cause and expected end, and no tonight line", async () => {
    const { g, c, truck } = await sitting(7_242);
    const w = g.w;
    expect(nightFirstShown(w)).toBe(true);
    startEmptyRun(w, truck, farHub(g, c, 1_200));
    const planned = nightStop(w, truck, c);
    expect(planned).not.toBeNull();
    truck.breakdownMin = 5 * 60;
    noteStop(w, truck, "breakdown", townNear);
    const town = placeWithState(w, townNear(w, truck));
    expect(holdWords(w, truck)).toBe(`broken down near ${town}, moves about ${whenAt(w, w.t + 5 * 60)}`);
    expect(nightStop(w, truck, c)).toBeNull();
    // The truck card draws the tonight line only for a planned stop.
    expect(src("ui", "panels", "Rolling.tsx")).toContain("{stop && nightFirstShown(w) ? <p class=\"muted small tonight\">");
    truck.breakdownMin = 0;
    expect(nightStop(w, truck, c)).toEqual(planned);
  }, 180_000);
});

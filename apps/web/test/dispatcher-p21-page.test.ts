import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { answerClocks, autoBook, dispatchLogOf, dispatcherWouldBook, lookTimesToRound, nextLookT, placeLegMiles, placeOfHub, roundT, truckFloor, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import { boardRows, rateShown, type BoardRow } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { insteadLine, lookLine, nextBidLine, nextBidOf, nextLookLine, nextMarkLine, placeWithState, roundHH, wouldBookOf, type NextCard, type NextMark } from "../src/limitsui.js";
import { handBidTap, sitFigure } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P21 (2026-12-12): the page reads the first look for Book now that books, from the next through the next
 * round's own (board.ts lookTimesToRound, dispatcherWouldBook at each minute): the floor eases with each hour a truck has no
 * load, so a later look may book what the next one leaves. A card never promises a bid where a look books first, nor says
 * both that the dispatcher books a load and that it leaves it.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const lines44 = (s: string): number => {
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

/**
 * A sitting truck with the dispatcher on: a bid order at 180 mi (breakEvenPlus `bidPct`), a floor of 30%, the region
 * anywhere, and the order to book at Book now with its own `margin`; the clock two hours after the round in hand, so there
 * are looks between now and the next round, and the truck idle two hours, so its floor eases over them.
 */
async function sitting(seed = 7_301, margin = 0, bidPct = 0.05): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P21 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow" && o.kind !== "bid");
  const orders: StandingOrder[] = [
    ...keep,
    { kind: "bid", maxDeadheadMi: 180, price: { mode: "breakEvenPlus", pct: bidPct } },
    { kind: "bookNow", breakEvenPlusPct: margin, maxDeadheadMi: 180 },
    { kind: "floor", breakEvenPlusPct: 0.3 },
    { kind: "region", radiusMi: null },
  ];
  expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  const w = g.w;
  w.t = roundT(w, w.round) + 2 * 60;
  expect(w.t).toBeLessThan(roundT(w, w.round + 1) - 4 * 60);
  truck.idleSinceT = w.t - 2 * 60;
  for (const [id, l] of w.loads) if (l.status === "open") w.loads.delete(id);
  return { g, c, truck };
}
function loadAt(g: TestGame, truck: Truck, x: Partial<Load> = {}, nth = 0): Load {
  const w = g.w;
  const hub = truck.hub;
  const lane = w.net.lanes.filter((y) => y.origin === hub && y.dest !== hub)[nth]!;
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
const rowOf = (g: TestGame, c: Company, truck: Truck, l: Load): BoardRow => boardRows(g.w, c, truck, { dest: "any", maxDh: 5_000, query: "" }).find((r) => r.l.id === l.id)!;
/** The floor each look clears for a load (its Book now set far over any floor while it is read). */
function floorsAt(g: TestGame, c: Company, truck: Truck, l: Load, ts: number[]): number[] {
  const was = l.bookNow;
  l.bookNow = 29;
  const out = ts.map((t) => dispatcherWouldBook(g.w, c, truck, t)!.floorRate);
  l.bookNow = was;
  return out;
}
/** The first look after the next whose floor is under the next look's, and a Book now between the two floors. */
function laterLook(g: TestGame, c: Company, truck: Truck, l: Load): { ts: number[]; j: number; floors: number[] } {
  const ts = lookTimesToRound(g.w, c);
  expect(ts.length).toBeGreaterThanOrEqual(3);
  const floors = floorsAt(g, c, truck, l, ts);
  const j = floors.findIndex((f) => f < floors[0]! - 0.02);
  expect(j).toBeGreaterThan(0);
  l.bookNow = Math.round(((floors[0]! + floors[j]!) / 2) * 100) / 100;
  return { ts, j, floors };
}
const card = (g: TestGame, c: Company, truck: Truck, l: Load): NextCard => ({ row: rowOf(g, c, truck, l), netFd: 0, bid: nextBidOf(g.w, c, truck, rowOf(g, c, truck, l)), mark: null }) as unknown as NextCard;

describe("P21: the first look that books, through the round's own", () => {
  it("a load the next look leaves under the floor and a later look books: every line says that look, no bid; the look then books it", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadAt(g, truck);
    const { ts, j, floors } = laterLook(g, c, truck, l);
    await withGame(g, () => {
      expect(dispatcherWouldBook(w, c, truck)).toBeNull();
      const b = wouldBookOf(w, c, truck)!;
      expect(b.loadId).toBe(l.id);
      expect(b.lookT).toBe(ts[j]);
      expect(b.lookT).toBeGreaterThan(nextLookT(w, c));
      const eased = rateShown(l, b.floorRate);
      expect(b.floorRate).toBeCloseTo(floors[j]!, 6);
      // The Next load card: the look's minute and the floor eased by then; the bid line is not drawn where a look books.
      const x = card(g, c, truck, l);
      expect(nextLookLine(w, c, truck, x)).toBe(PENDING.nextLookBooksThis(whenAt(w, ts[j]!), eased));
      expect(src("ui", "LimitsUI.tsx")).toContain('{x.bid && !look ? <p class="small nextbidline">{nextBidLine(w, x)}</p> : null}');
      // The Leave-it line and the idle card: the look first, with the floor "eased to ... by then".
      const line = lookLine(w, c, truck)!;
      expect(line).toContain(`at ${whenAt(w, ts[j]!)}`);
      expect(line).toContain(`over your floor, eased to ${eased} by then`);
      expect(lines44(line)).toBeLessThanOrEqual(6);
      expect(insteadLine(w, c, truck)).toBe(line);
      expect(sitFigure(w, truck)).toBe(lookLine(w, c, truck, false));
      expect(insteadLine(w, c, truck)).not.toContain("bids");
    });
    // The world at that look, nothing else booked: the look books it at its Book now, clearing that floor.
    w.t = ts[j]!;
    autoBook(w);
    expect(truck.loadId === l.id || truck.nextLoadId === l.id).toBe(true);
    const book = dispatchLogOf(w, c.id).find((e): e is Extract<DispatchLogEntry, { kind: "book" }> => e.kind === "book")!;
    expect(book.loadId).toBe(l.id);
    expect(book.bookNow).toBe(l.bookNow);
  }, 120_000);

  it("a load a later look books, on the card of another load: it says that look books the other one instead", async () => {
    const { g, c, truck } = await sitting(7_302);
    const w = g.w;
    const other = loadAt(g, truck, {}, 0);
    const { ts, j } = laterLook(g, c, truck, other);
    // This card's load: Book now under the floor at every look.
    const mine = loadAt(g, truck, { bookNow: 0.5 }, 1);
    await withGame(g, () => {
      const b = wouldBookOf(w, c, truck)!;
      expect(b.loadId).toBe(other.id);
      const said = nextLookLine(w, c, truck, card(g, c, truck, mine))!;
      expect(said).toBe(PENDING.nextLookBooksOther(whenAt(w, ts[j]!), `${placeWithState(w, other.originPlace)} → ${placeWithState(w, other.destPlace)}`, rateShown(other, b.floorRate)));
      expect(said).toContain("instead");
      expect(lines44(said)).toBeLessThanOrEqual(6);
    });
  }, 120_000);

  it("a pickup that closes before the round, the floor easing under Book now in time: the card says the look books it, never that it leaves it", async () => {
    const { g, c, truck } = await sitting(7_303);
    const w = g.w;
    const l = loadAt(g, truck);
    const { ts, j } = laterLook(g, c, truck, l);
    const round = roundT(w, w.round + 1);
    l.latestPickupT = Math.min(round - 30, ts[j]! + 3 * 60);
    l.readyT = w.t;
    await withGame(g, () => {
      const b = wouldBookOf(w, c, truck);
      expect(b?.loadId).toBe(l.id);
      expect(b!.lookT).toBeLessThan(l.latestPickupT!);
      const m = { kind: "wont", why: { kind: "closes" }, opensT: null } as NextMark;
      const said = nextMarkLine(w, c, m, truck, card(g, c, truck, l));
      expect(said).toContain("books it");
      expect(said).not.toContain("leaves it");
      // Another load whose pickup closes then, its Book now under the floor at the last look before the close: it leaves it,
      // with that floor, the lowest in time (the look books the first load instead).
      const lo = loadAt(g, truck, { bookNow: 0.5, latestPickupT: l.latestPickupT!, readyT: w.t }, 1);
      const looks = lookTimesToRound(w, c).filter((t) => t < l.latestPickupT!);
      const last = looks[looks.length - 1]!;
      expect(last).toBeGreaterThan(nextLookT(w, c));
      const v = answerClocks(w, c, truck, last)!;
      const floor = truckFloor(v.w, c, v.truck, lo, rowOf(g, c, truck, lo).be);
      const left = nextMarkLine(w, c, m, truck, card(g, c, truck, lo));
      expect(left).toBe(PENDING.wontClosesFirst(whenAt(w, lo.latestPickupT!), roundHH(w, round), rateShown(lo, floor), true));
      expect(left).not.toContain("books");
      expect(lines44(left)).toBeLessThanOrEqual(6);
    });
  }, 120_000);

  it("the bid line where the order to book has a margin of its own: no look books, and the bid is raised to Book now", async () => {
    const { g, c, truck } = await sitting(7_304, 0.1, 0.05);
    const w = g.w;
    const l = loadAt(g, truck);
    const ts = lookTimesToRound(w, c);
    const floors = floorsAt(g, c, truck, l, ts);
    // Over the floor at the round, under the floor plus the order's 10% at every look.
    l.bookNow = Math.round(floors[floors.length - 1]! * 1.05 * 100) / 100;
    await withGame(g, () => {
      expect(wouldBookOf(w, c, truck)).toBeNull();
      const x = card(g, c, truck, l);
      expect(nextLookLine(w, c, truck, x)).toBeNull();
      expect(x.bid).not.toBeNull();
      expect(x.bid!.raised).toBe(true);
      expect(x.bid!.rate).toBeCloseTo(l.bookNow, 6);
      const line = nextBidLine(w, x)!;
      expect(line).toContain("That's the load's Book now, and it never bids under that.");
      expect(lines44(line)).toBeLessThanOrEqual(6);
    });
  }, 120_000);
});

describe("P21: three small things", () => {
  it("Call off names the home rule; the loads table's Bid asks first; the lines' longest forms fit six lines", () => {
    expect(PENDING.callOffHomeAsk(true, false)).toContain("so it can order the days off again at any round when the truck is idle.");
    expect(lines44(PENDING.callOffHomeAsk(true, true))).toBeLessThanOrEqual(6);
    const loads = src("ui", "panels", "Loads.tsx");
    expect(loads).toContain('x={handBidTap(w, l, truck, askRate ?? 0, "table")}');
    expect(handBidTap.length).toBe(5);
    const long = "Rancho Cucamonga, CA → Albuquerque, NM";
    for (const skip of [false, true])
      for (const atRound of [false, true])
        for (const later of [false, true]) expect(lines44(PENDING.lookBooks("Fri 18:00", atRound, long, "12.80", "112", "12.35", "+11,412", skip, "1 d 19 h", true, later))).toBeLessThanOrEqual(6);
    for (const s of [PENDING.nextLookBooksThis("Fri 14:00", "12.35"), PENDING.nextLookBooksOther("Fri 14:00", long, "12.35"), PENDING.wontClosesFirst("Fri 14:00", "18:00", "12.35", true), PENDING.wontClosesFirst("Fri 14:00", "18:00", null)])
      expect(lines44(s)).toBeLessThanOrEqual(6);
  });
});

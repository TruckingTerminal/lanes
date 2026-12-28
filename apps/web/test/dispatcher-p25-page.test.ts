import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { dayOf, placeLegMiles, placeOfHub, roundT, truckFloor, type Company, type Load, type StandingOrder, type Truck, type World } from "@lanes/engine";
import { noteActApplied } from "../src/actsapplied.js";
import { PENDING, fitsSix } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { lookWait, nextMarkLine, nextThree, waitShown, wouldBidOf } from "../src/limitsui.js";
import { S } from "../src/state.js";
import { beatArrives, topUnder } from "../src/ui/Walkthrough.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P25 (2026-12-12): Julia's first board beat opens with her card's top under the sheet's header, as the beats
 * after it do; and the Next load card's own floor test, for a load the engine's answer does not read, counts the wait the
 * look adds for a load ready on a later day (dispatcher.limits.readyWaitFloor) and says it beside the floor.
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

/** A reading with every kept reading dropped first. */
const afresh = <T,>(f: () => T): T => {
  noteActApplied();
  return f();
};

/** The company's rules: a bid order at 180 mi, the order to book at the floor, the floor at `pct` over break-even, the region anywhere. */
function rules(pct: number): StandingOrder[] {
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region" && o.kind !== "bookNow" && o.kind !== "bid");
  return [
    ...keep,
    { kind: "bid", maxDeadheadMi: 180, price: { mode: "breakEvenPlus", pct: 0.05 } },
    { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 },
    { kind: "floor", breakEvenPlusPct: pct },
    { kind: "region", radiusMi: null },
  ];
}

/** A person's company at LAX with the rules above, the clock two hours after the round in hand, the board cleared. */
async function sitting(seed: number, pct = 0.3): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P25 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  c.firstHandBidDay = 0;
  expect(g.act({ type: "set_standing_orders", orders: rules(pct) }).ok).toBe(true);
  const w = g.w;
  w.t = roundT(w, w.round) + 2 * 60;
  truck.idleSinceT = w.t - 2 * 60;
  delete truck.sitSinceT;
  for (const [id, l] of w.loads) if (l.status === "open") w.loads.delete(id);
  // No other carrier books a load first.
  for (const o of w.companies) if (o.id !== c.id) o.orders = [];
  return { g, c, truck };
}

/** A load out of the truck's town on its `nth` lane. */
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

/**
 * Ready at 20:00 `days` days after the next round's day. Two days or more: past the day dispatcher.limits.readyAheadDays
 * adds, so the round's answer does not read it and the card's own floor test does.
 */
function readyIn(w: World, days: number): Partial<Load> {
  const day = dayOf(roundT(w, w.round + 1), w.cfg) + days;
  const readyT = day * w.cfg.time.gameMinutesPerDay + 20 * 60;
  return { readyT, latestPickupT: readyT + w.cfg.time.gameMinutesPerDay, latestDeliveryT: readyT + 5 * w.cfg.time.gameMinutesPerDay };
}

/** A truck's Next load card for the load. */
const cardOf = (w: World, c: Company, t: Truck, l: Load) => nextThree(w, c, t).find((x) => x.row.l.id === l.id);

// --- Item 1: Julia's first board beat ------------------------------------------------------------------------------------

describe("P25 item 1: every beat of Julia's opens with her card's top under the header", () => {
  it("the scroll that brings a card's top under its box: the browser's K2 reading goes from -41 to 91; never under 0", () => {
    // K2: the sheet's top at 83, scrolled to 268, her card's top at -41. The new scroll puts the card's top 8 px under 83.
    const s = topUnder(268, -41, 83);
    expect(s).toBe(136);
    expect(-41 + (268 - s)).toBe(91);
    // A card already under the top stays where the box allows: never a scroll under 0.
    expect(topUnder(0, 120, 83)).toBe(29);
    expect(topUnder(0, 85, 83)).toBe(0);
  });

  it("a beat new to the screen is placed; the same beat again (a re-render, the list back after a load's sheet) is not", () => {
    expect(beatArrives(null, "truck:0")).toBe(true);
    expect(beatArrives("truck:2", "loads:0")).toBe(true);
    expect(beatArrives("loads:0", "loads:1")).toBe(true);
    expect(beatArrives("loads:0", "loads:0")).toBe(false);
  });

  it("the board opens at its top after Show me the board, and each beat's card is placed as it mounts, by walkTop", () => {
    const ui = src("ui", "Walkthrough.tsx");
    expect(ui).toMatch(/S\.sheet = "full";\s*\n\s*setTab\("loads"\);\s*\n\s*tabTop\(\);/);
    expect(ui).toContain("<BeatArrive id={`${b.screen}:${b.i}`} />");
    // Page batch P26, item 1: walkTop's scroll is cardShift's, which keeps topUnder's rule where the card fits its view.
    expect(ui).toContain("box.scrollTop = Math.max(0, box.scrollTop + cardShift(c.top, c.bottom, r.top, viewFoot(r), gap));");
    // The buttons keep their look: Next, Show me the board and Got it are still small primary buttons.
    expect(ui).toContain("<Btn sm primary help=\"walk.showBoard\" onClick={toBoard}>");
    expect(ui).toContain('<Btn sm primary help="walk.gotIt" onClick={() => mark(["arrival", "say:board"])}>');
    expect(ui).toContain("<Btn sm primary help=\"cap.beat\" onClick={(ev: MouseEvent) => (settleShown(`tut:${b.screen}:${b.i + 1}`), mark(), walkTop(");
  });
});

// --- Item 2: the card's own floor test counts the wait -------------------------------------------------------------------

describe("P25 item 2: the Next load card's own refusal counts the wait for a load ready on a later day", () => {
  it("the words: the wait beside the floor, after an easing; none at 0; inside six lines", () => {
    expect(PENDING.nextWontFloor("10.20", "10.53", null, "0.48")).toBe("Your dispatcher won't book it at 10.20 a mile; it needs 11.01: your floor of 10.53 and 0.48 for the wait at the pickup.");
    expect(PENDING.nextWontFloor("10.20", "10.53")).toBe("Your dispatcher won't book it at 10.20 a mile, under your floor of 10.53 for this load.");
    const eased = PENDING.nextWontFloor("10.20", "14.75", "eased from your +300%: no load for 1 h", "0.48");
    expect(eased).toBe("Your dispatcher won't book it at 10.20 a mile; it needs 15.23: your floor of 14.75 (eased from your +300%: no load for 1 h) and 0.48 for the wait at the pickup.");
    expect(fitsSix(eased)).toBe(true);
    const closes = PENDING.wontClosesFirst("Sun 00:30", "06:00", "10.53", true, "0.48");
    expect(closes).toBe("Its pickup closes Sun 00:30, before the 06:00 round, and Book now is under the 11.01 it needs: your floor of 10.53 (eased as far as it gets by then) and 0.48 for the wait at the pickup. Your dispatcher won't book it.");
    expect(fitsSix(closes)).toBe(true);
    expect(PENDING.wontClosesFirst("Sun 00:30", "06:00", "10.53")).toBe("Its pickup closes Sun 00:30, before the 06:00 round, and Book now is under your floor of 10.53 for this load. Your dispatcher won't book it.");
  });

  it("Book now at or over the floor and under the floor plus the wait: refused, with the wait beside the floor; over both, no floor mark", async () => {
    const { g, c, truck } = await sitting(25_201);
    const w = g.w;
    await withGame(g, () => {
      const L = loadAt(g, truck, readyIn(w, 2));
      // Past the days the round reads: the engine's answer neither bids on it nor gives a reason, so the card tests it itself.
      const ans = afresh(() => wouldBidOf(w, c, truck))!;
      expect(ans.bids.some((b) => b.loadId === L.id)).toBe(false);
      expect(ans.wont.has(L.id)).toBe(false);
      const x0 = cardOf(w, c, truck, L)!;
      const F = truckFloor(w, c, truck, L, x0.row.be);
      const W = lookWait(w, c, truck, L, x0.row.dh);
      expect(W).toBeGreaterThan(0.02);
      L.bookNow = F + W / 2;
      L.ceiling = F + W / 2 + 0.01;
      const x = afresh(() => cardOf(w, c, truck, L))!;
      expect(x.mark?.kind).toBe("floor");
      if (x.mark?.kind !== "floor") return;
      expect(x.mark.most).toBeUndefined();
      expect(x.mark.rate).toBeGreaterThanOrEqual(x.mark.floor);
      expect(x.mark.wait).toBeCloseTo(W, 9);
      const line = nextMarkLine(w, c, x.mark, truck, x);
      expect(line).toBe(PENDING.nextWontFloor(x.mark.rate.toFixed(2), x.mark.floor.toFixed(2), x.mark.yours ?? null, waitShown(W)));
      expect(line).toContain(`: your floor of ${x.mark.floor.toFixed(2)}`);
      expect(line).toContain(` and ${waitShown(W)} for the wait at the pickup.`);
      expect(line).toContain("; it needs ");
      expect(line).not.toContain("\u2014");
      expect(fitsSix(line)).toBe(true);
      // Over the floor plus the wait: no floor mark.
      L.bookNow = F + W + 0.05;
      L.ceiling = F + W + 0.06;
      expect(afresh(() => cardOf(w, c, truck, L))!.mark?.kind).not.toBe("floor");
    });
  }, 120_000);

  it("Book now under the floor itself: the wait still given beside it; with the switch off, no wait", async () => {
    const { g, c, truck } = await sitting(25_202);
    const w = g.w;
    await withGame(g, () => {
      const L = loadAt(g, truck, readyIn(w, 2));
      const x0 = cardOf(w, c, truck, L)!;
      const F = truckFloor(w, c, truck, L, x0.row.be);
      const W = lookWait(w, c, truck, L, x0.row.dh);
      expect(W).toBeGreaterThan(0);
      L.bookNow = F * 0.9;
      L.ceiling = F * 0.9 + 0.01;
      const x = afresh(() => cardOf(w, c, truck, L))!;
      expect(x.mark?.kind).toBe("floor");
      if (x.mark?.kind !== "floor") return;
      const line = nextMarkLine(w, c, x.mark, truck, x);
      expect(line).toBe(PENDING.nextWontFloor(x.mark.rate.toFixed(2), x.mark.floor.toFixed(2), x.mark.yours ?? null, waitShown(W)));
      expect(line).toContain(`: your floor of ${x.mark.floor.toFixed(2)}`);
      expect(line).toContain(` and ${waitShown(W)} for the wait at the pickup.`);
      expect(line).toContain("; it needs ");
      expect(fitsSix(line)).toBe(true);
      // The switch off: the engine's figure is 0, and the line is the floor alone.
      w.cfg = applyLevers(w.cfg, { "dispatcher.limits.readyWaitFloor.enabled": false });
      expect(lookWait(w, c, truck, L, x0.row.dh)).toBe(0);
      const off = afresh(() => cardOf(w, c, truck, L))!;
      expect(off.mark?.kind).toBe("floor");
      if (off.mark?.kind !== "floor") return;
      expect(off.mark.wait).toBeUndefined();
      expect(nextMarkLine(w, c, off.mark, truck, off)).not.toContain("for the wait");
    });
  }, 120_000);

  it("a load ready later the same day the look reads carries no wait and reads as now", async () => {
    const { g, c, truck } = await sitting(25_203);
    const w = g.w;
    await withGame(g, () => {
      // Ready at 23:00 today: later than now, on the day the look reads.
      const day = dayOf(w.t, w.cfg);
      const readyT = day * w.cfg.time.gameMinutesPerDay + 23 * 60;
      expect(readyT).toBeGreaterThan(w.t);
      const L = loadAt(g, truck, { readyT, latestPickupT: readyT + w.cfg.time.gameMinutesPerDay, latestDeliveryT: readyT + 5 * w.cfg.time.gameMinutesPerDay });
      const x0 = cardOf(w, c, truck, L)!;
      expect(lookWait(w, c, truck, L, x0.row.dh)).toBe(0);
      const F = truckFloor(w, c, truck, L, x0.row.be);
      L.bookNow = F * 0.9;
      L.ceiling = F * 0.9 + 0.01;
      const x = afresh(() => cardOf(w, c, truck, L))!;
      expect(x.mark?.kind).toBe("floor");
      if (x.mark?.kind !== "floor") return;
      expect(x.mark.wait).toBeUndefined();
      expect(nextMarkLine(w, c, x.mark, truck, x)).not.toContain("for the wait");
    });
  }, 120_000);

  it("the floor's own words on the page for a load ready on a later day read the wait: nextMark and the closes line", () => {
    const ui = src("limitsui.ts");
    expect(ui).toContain("const wait = lookWait(w, c, truck, row.l, row.dh);");
    expect(ui).toContain("if (row.l.bookNow < floor + wait - 0.005) {");
    expect(ui).toContain("const wait = v ? lookWait(v.w, c, v.truck, l, x.row.dh) : lookWait(w, c, t, l, x.row.dh);");
    expect(ui).toContain("return plan ? planReadyWait(w, c, l, dh, teamOf(w, c), plan, dayOf(w.t, w.cfg)) : 0;");
  });
});

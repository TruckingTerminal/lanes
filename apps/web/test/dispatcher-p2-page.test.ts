import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  cardBreakEvenAt,
  dispatchLogOf,
  emptyRunArrival,
  emptyRunCost,
  fuelPrice,
  logDispatch,
  payingMoves,
  sitsNow,
  placeLegMiles,
  placeMiles,
  placeOfHub,
  ownerDrawFd,
  expectedRepairPerMile,
  profitOverCredit,
  tripCost,
  reachLimit,
  readyToday,
  teamOf,
  whySits,
  type Company,
  type Load,
  type Reach,
  type StandingOrder,
  type Truck,
} from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { exitsFor, paysFrom } from "../src/exits.js";
import { breakdown } from "../src/explain.js";
import { fdFull } from "../src/format.js";
import { TestGame } from "../src/game.js";
import { didLine, nextThree, noticeFate, noticeLine, switchOnOrders } from "../src/limitsui.js";
import { checkIdleAlerts, idleTitle, statusText, todayIdleLine } from "../src/logic.js";
import { emptyRun, payLine, wholeLine } from "../src/rolling.js";
import { boardSaidLine, bookedBy, dispatcherSaidAt, reachIdleLine, reachSheetLine, reachWidest, saidParts, sitFigure, wholeAsides } from "../src/sitsui.js";
import { feed, S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { reachChip, whenAt } from "../src/windowsui.js";
import { exitLine } from "../src/ui/WaysOut.js";
import { profitOfCard } from "../src/ui/panels/Rolling.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P2 of the dispatcher's set: the page reads what engine batch F added, so each figure a player is told is one
 * figure wherever it shows. G1 the log's profit; G2 an empty run's cash; G3 the count beside a run; G4 the reach's widest in
 * miles; G5 the wait at the shipper and a load not ready today; G6 the truck waiting for its load; G7 the empty miles to a
 * pickup; G8 a run's arrival; G9 the driver at home with the days off due; G10 the lessor's row, the tight pickup, the
 * Today line's clock and the gap between the board's figure and the pay card's. Each with its switch on; off, as before.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const withReach = (g: TestGame, x: Partial<Limits["reach"]>): void => withLimits(g, { reach: { ...g.w.cfg.dispatcher.limits.reach, ...x } });
const withRoads = (g: TestGame, on: boolean): void => {
  g.w.cfg = { ...g.w.cfg, board: { ...g.w.cfg.board, roadMilesHuman: on } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const OFF: Partial<Limits> = { enabled: false, repositionPays: false };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P2 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and store (toasts, the ticker and the tab switch read them). */
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, matchMedia: () => ({ matches: false }) };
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
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
const bidding = (orders: readonly StandingOrder[], mi: number): StandingOrder[] => orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: mi } : o));
const switchOn = (g: TestGame, c: Company, mi?: number): void => {
  c.firstHandBidDay = 0;
  const on = switchOnOrders(c.orders, { regionMi: null, margin: 0.05, cheapOut: false });
  expect(g.act({ type: "set_standing_orders", orders: mi === undefined ? on : bidding(on, mi) }).ok).toBe(true);
};
/** Hubs other than the truck's within `mi` hub miles, nearest first. */
const hubsNear = (g: TestGame, truck: Truck, n = 6): number[] =>
  g.w.net.hubs
    .map((_, i) => i)
    .filter((i) => i !== truck.hub)
    .sort((a, b) => placeMiles(g.w, truck.place, placeOfHub(a)) - placeMiles(g.w, truck.place, placeOfHub(b)))
    .slice(0, n);
const lanePlaces = (l: Load) => ({ fromPlace: l.originPlace, toPlace: l.destPlace });

describe("G1: the log's bid, book, hand and pass lines give the chip's profit, the pay card's board-said figure", () => {
  it("profitFd when the entry kept it, its net before; the pay card's figure is the same number", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    const l = row.l;
    const base = { t: w.t, truckId: truck.id, loadId: l.id, rate: 2.5, breakEven: row.be, netFd: 111.4, ...lanePlaces(l) };
    logDispatch(w, c, { kind: "bid", round: w.round, order: 0, atFloor: false, result: "won", dhMi: row.dh, profitFd: 187.6, ...base });
    const log = dispatchLogOf(w, c.id);
    const bid = log[log.length - 1]!;
    expect(didLine(w, c, bid)).toContain(PENDING.didWon("+188"));
    // The pay card's board-said figure for that load (main.tsx: bookedBy, then dispatcherSaidAt) is the entry's own.
    const by = bookedBy(w, c, l.id)!;
    expect(by).toMatchObject({ by: "dispatcher", profitFd: 187.6, dhMi: row.dh });
    const said = dispatcherSaidAt(w, c, truck, l, by.breakEven, by.dhMi!, undefined, by.profitFd)!;
    expect(Math.round(said.fd)).toBe(188);
    // Book and pass lines: the same figure from the entry.
    logDispatch(w, c, { kind: "book", via: "bookNow", profitFd: -42.2, ...base });
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toContain("−42");
    // An entry from before profitFd was kept: its net, as before.
    logDispatch(w, c, { kind: "book", via: "bookNow", ...base });
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toContain("+111");
    expect(dispatcherSaidAt(w, c, truck, l, row.be, row.dh, undefined)!.fd).not.toBe(187.6);
    // Off: no board-said line at all.
    withLimits(g, OFF);
    expect(dispatcherSaidAt(w, c, truck, l, row.be, row.dh, undefined, 187.6)).toBeNull();
    expect(src("main.tsx")).toContain("by.dhMi ?? truckBefore(w, truck).emptyMi, e.rentOwedFd, by.profitFd, by.creditFd, by.t)");
  }, 120_000);
});

describe("G2: every empty run's figure is what it takes from cash, said so", () => {
  it("the run's helper, the buttons, the ways out, the notice, the log and Needs you read cashFd; the sheet adds to it", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const hub = hubsNear(g, truck)[2]!;
    const x = emptyRunCost(w, truck, truck.hub, hub);
    const r = emptyRun(w, truck, truck.hub, hub);
    expect(r.cash).toBe(true);
    expect(r.runFd).toBe(x.cashFd);
    expect(r.fd).toBe(fdFull(Math.round(x.cashFd)));
    expect(x.cashFd).not.toBeCloseTo(x.costFd, 0);
    // The run's "?" sheet: its rows add to the cash figure, and it says what is left out.
    await withGame(g, () => {
      const b = breakdown(w, c, "move.cost", { truckId: truck.id, toHub: hub })!;
      const n = (s: string) => Number(s.replace(/[^\d.−-]/g, "").replace("−", "-"));
      expect(b.rows.reduce((a, row) => a + n(row.value), 0)).toBe(n(b.total.value));
      expect(n(b.total.value)).toBe(Math.round(x.cashFd));
      expect(b.notes).toContain(PENDING.runSheetLeftOut);
    });
    // The ways out and the run buttons: "from cash".
    for (const e of exitsFor(w, c, truck)) {
      expect(e.cash).toBe(true);
      expect(exitLine(w, e)).toContain(" FD from cash");
    }
    // Page batch P6, A6: the name on the button, the facts on its second line.
    expect(PENDING.satRunFacts("220", "180", 3, true)).toBe("220 mi · about 180 FD from cash · 3 loads pay there");
    expect(PENDING.movePrice("220", "180", "4 h driving", true)).toBe("220 mi empty · about 180 FD from cash · 4 h driving");
    // The notice as posted, by its cash figure; one posted before cashFd: its cost, said as before.
    truck.moveNotice = { round: w.round + 1, hub, postedRound: w.round, emptyMi: x.mi, payingLoads: 2, dueT: w.t + 120, costFd: x.costFd, cashFd: x.cashFd };
    await withGame(g, () => {
      // Page batch P16, item 2: where the engine's test fails as things stand the line gives the plan, with the same figure.
      const runs = noticeFate(w, c, truck)?.cause === null;
      expect(noticeLine(w, c, truck)).toContain(runs ? `mi, about ${fdFull(Math.round(x.cashFd))} FD from cash.` : `mi, about ${fdFull(Math.round(x.cashFd))} FD from cash). `);
      delete truck.moveNotice!.cashFd;
      expect(noticeLine(w, c, truck)).toContain(runs ? `costing about ${fdFull(Math.round(x.costFd))} FD` : `mi, about ${fdFull(Math.round(x.costFd))} FD). `);
    });
    delete truck.moveNotice;
    // The log's notice and run lines: from the entry alone.
    const e = { t: w.t, truckId: truck.id, hub, via: "order" as const };
    logDispatch(w, c, { kind: "notice", round: w.round, step: "post", dueT: w.t + 60, emptyMi: x.mi, payingLoads: 2, costFd: x.costFd, cashFd: x.cashFd, ...e });
    // Page batch P16, item 2: the post says the run is planned and when it goes.
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toMatch(new RegExp(`, about ${fdFull(Math.round(x.cashFd))} FD from cash\\. It goes only if a load there still pays then and nothing in reach pays from where the truck is\\.$`));
    logDispatch(w, c, { kind: "reposition", emptyMi: x.mi, costFd: x.costFd, ...e });
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toMatch(new RegExp(`, about ${fdFull(Math.round(x.costFd))} FD\\.$`));
    logDispatch(w, c, { kind: "reposition", emptyMi: x.mi, ...e });
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toMatch(/ mi\.$/);
    expect(PENDING.needNotice("Truck 2", "Dallas", "Tue 09:00", "180", true)).toBe("Truck 2 runs empty to Dallas at Tue 09:00, about 180 FD from cash, unless a load turns up");
    expect(PENDING.needNotice("Truck 2", "Dallas", "Tue 09:00")).toBe("Truck 2 runs empty to Dallas at Tue 09:00 unless a load turns up");
    // Off: the run's cost, as main prices it.
    withLimits(g, OFF);
    const off = emptyRun(w, truck, truck.hub, hub);
    expect(off.cash).toBe(false);
    expect(off.runFd).toBe(x.costFd);
    for (const ex of exitsFor(w, c, truck)) expect(exitLine(w, ex)).not.toContain("from cash");
  }, 120_000);
});

describe("G3: the count beside a run is the paying moves' count for an idle truck; none for a truck not idle", () => {
  it("with emptyRunShown every exit's count is payingMoves(...).count(hub) read now; a busy truck gives none; off, the board's", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    // Page batch P24, item 4: since P19 a run the owner makes now is counted on the reading with the truck's clocks as they
    // stand (exits.ts paysFrom, movesFor "now": truckSits.ts sitsNow), so the count compared is that reading's. With
    // dispatcher.limits.readyWaitFloor a load ready on a later day counts its wait from the truck's arrival at the hub, which
    // differs between a run made now and the round's reading.
    const moves = payingMoves(w, c, truck, sitsNow(w));
    const exits = exitsFor(w, c, truck);
    for (const e of exits) expect(e.pays).toBe(moves.count(e.hub));
    for (const hub of hubsNear(g, truck)) expect(paysFrom(w, c, truck, hub)).toBe(moves.count(hub));
    // Not idle: no count rather than one measured from somewhere else.
    const was = truck.status;
    truck.status = "repair";
    for (const hub of hubsNear(g, truck, 3)) expect(paysFrom(w, c, truck, hub)).toBeNull();
    expect(PENDING.exitTo("Dallas", "220", "180", "4 h driving", null, true)).toBe("Dallas · 220 mi empty · about 180 FD from cash · 4 h driving");
    truck.status = was;
    // Off: the board's count, a number for every hub, as before.
    withLimits(g, OFF);
    for (const hub of hubsNear(g, truck, 3)) expect(typeof paysFrom(w, c, truck, hub)).toBe("number");
  }, 120_000);
});

describe("G4: the reach lines give the widest in miles, the cap counted", () => {
  it("cap 800: 150 at 5x reads up to 750; 200 reads up to 800; 800 never widens; 900 reads as 800 and the line says so", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withReach(g, { enabled: true, perDay: 1, capMult: 5, capMi: 800 });
    const w = g.w;
    expect(reachWidest(w, 150)).toEqual({ mi: 750, never: false, capped: false });
    expect(reachWidest(w, 200)).toEqual({ mi: 800, never: false, capped: true });
    // Page batch P6, C1: since engine part 7 an owner's figure over the cap reads as the cap (dispatcherLimits.ts orderEmptyMi).
    expect(reachWidest(w, 800)).toEqual({ mi: 800, never: true, capped: false });
    expect(reachWidest(w, 900)).toEqual({ mi: 800, never: true, capped: false });
    switchOn(g, c, 200);
    // Fresh: as set, then how far it goes.
    truck.sitSinceT = w.t - 60;
    expect(reachIdleLine(w, c, truck)).toBe(PENDING.reachNoLoad("200", "200", "soon", "800", null, w.cfg.bookNow.desperation.idleHours, "800"));
    expect(reachIdleLine(w, c, truck)).toContain("up to 800 mi.");
    // Sat long enough for 5x: the cap in miles stops it at 800, said in miles, never "5 times".
    truck.sitSinceT = w.t - 10 * 24 * 60;
    expect(reachLimit(w, c, truck)).toMatchObject({ currentMi: 800, atCap: true });
    expect(reachIdleLine(w, c, truck)).toBe("Looking 800 mi out for a load. That's the 200 mi in your dispatcher's rules, widened as far as it goes.");
    // 150: 5x is 750, under the cap: the multiple is the limit.
    expect(g.act({ type: "set_standing_orders", orders: bidding(c.orders, 150) }).ok).toBe(true);
    expect(reachLimit(w, c, truck)).toMatchObject({ currentMi: 750, atCap: true });
    expect(reachIdleLine(w, c, truck)).toContain("750 mi out for a load. That's the 150 mi in your dispatcher's rules");
    // 800, the cap: never widened, and the line says so.
    expect(g.act({ type: "set_standing_orders", orders: bidding(c.orders, 800) }).ok).toBe(true);
    expect(reachLimit(w, c, truck)).toMatchObject({ ownerMi: 800, currentMi: 800, atCap: true });
    expect(reachIdleLine(w, c, truck)).toBe("Looking 800 mi out for a load, in your dispatcher's rules. That doesn't grow while the truck sits, because only empty miles set under 800 do.");
    // 900 (an order from before the form's top was the cap): the engine reads it as 800, and the line never says "as you set it".
    expect(g.act({ type: "set_standing_orders", orders: bidding(c.orders, 900) }).ok).toBe(true);
    expect(reachLimit(w, c, truck)).toMatchObject({ ownerMi: 800, currentMi: 800, atCap: true });
    expect(reachIdleLine(w, c, truck)).toBe("Looking 800 mi out for a load. That's the farthest it goes, so your 900 mi counts as 800.");
    expect(reachSheetLine(w)).toBe("After a day idle, your dispatcher adds this distance again each day, a little every hour, up to 5 times this distance, never past 800 mi, and only inside your home region. If you set 800 mi, it stays at 800.");
    // The switch-on sheet's line: the widest in miles, or that it keeps looking as far as set.
    expect(PENDING.limitsNoRun(fdFull(reachWidest(w, 200).mi), "200")).toContain("up to 800 mi empty.");
    expect(PENDING.limitsNoRun(null, "900")).toBe("A truck with no load in reach stays where it is until you move it or its driver heads home. Your dispatcher keeps looking 900 mi out for a load.");
    delete truck.sitSinceT;
    // No cap in miles: as before (the multiple).
    withReach(g, { capMult: 2, capMi: null });
    expect(reachWidest(w, 200)).toEqual({ mi: 400, never: false, capped: false });
    expect(reachSheetLine(w)).toBe(PENDING.reachSheet(PENDING.reachTimes(2), true, null));
  }, 120_000);
});

describe("G5: the Next load cards say the wait at the shipper and a load not ready today", () => {
  it("each card's loading time is canMake's loadT; a load not ready today carries its ready time; the first card is ready today when one is", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    switchOn(g, c);
    const w = g.w;
    await withGame(g, () => {
      const cards = nextThree(w, c, truck);
      expect(cards.length).toBeGreaterThan(0);
      for (const x of cards) {
        expect(x.loadT).toBeGreaterThanOrEqual(x.pickupT);
        if (x.readyT !== null) {
          expect(readyToday(w, x.row.l)).toBe(false);
          expect(x.readyT).toBe(x.row.l.readyT);
        } else expect(truck.status !== "idle" || readyToday(w, x.row.l) || x.row.l.readyT === undefined).toBe(true);
      }
      // The first card: ready today when any card that could lead is.
      const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block && r.profitBook >= 0);
      if (rows.some((r) => readyToday(w, r.l)) && cards.some((x) => x.readyT === null)) expect(cards[0]!.readyT).toBeNull();
    });
    expect(PENDING.nextCardWhenWaits("Tue 09:00", "Wed 06:00", "Thu 18:00")).toBe("Arrives about Tue 09:00, waits until Wed 06:00 to load · Deliver by Thu 18:00");
    expect(PENDING.nextCardNotReady("Wed 06:00", true)).toBe("It's not ready until Wed 06:00, and your dispatcher won't bid on it until that day.");
    expect(PENDING.nextCardNotReady("Wed 06:00", false)).toBe("It's not ready until Wed 06:00.");
    expect(PENDING.nextWontHome(true)).toBe("Your dispatcher won't take it: the driver is home and due for days off, so the truck doesn't leave until they're over.");
    const ui = src("ui", "LimitsUI.tsx");
    expect(ui).toContain("PENDING.nextCardNotReady(");
    expect(ui).toContain("PENDING.nextCardWhenWaits(");
  }, 120_000);
});

describe("G6: a truck at the shipper before its load is ready is waiting for it", () => {
  it("status loading with readyT ahead reads the wait and the ready time; at or past it, loading; off, as before", async () => {
    const { g, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const l = [...w.loads.values()].find((x) => x.status === "open")!;
    const keep = { status: truck.status, loadId: truck.loadId, readyT: l.readyT };
    truck.status = "loading";
    truck.loadId = l.id;
    l.readyT = w.t + 300;
    await withGame(g, () => {
      const at = w.net.places[truck.place]!.name;
      expect(statusText(truck)).toBe(PENDING.waitingForLoad(at, whenAt(w, l.readyT!)));
      expect(statusText(truck)).toBe(`Waiting at ${at} for the load, ready ${whenAt(w, l.readyT!)}`);
      l.readyT = w.t;
      expect(statusText(truck)).toBe(`Loading at ${at}`);
      l.readyT = w.t + 300;
      withLimits(g, OFF);
      expect(statusText(truck)).toBe(`Loading at ${at}`);
    });
    truck.status = keep.status;
    truck.loadId = keep.loadId;
    l.readyT = keep.readyT;
  }, 120_000);
});

describe("G7: empty miles to a pickup are the company's own (emptyMiles)", () => {
  it("roads on: the row's dh is the road's and its break-even the card's; the log's dhMi the row's; off, the estimate", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withRoads(g, true);
    const w = g.w;
    const team = teamOf(w, c);
    const fuel = fuelPrice(w);
    const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block).slice(0, 8);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      expect(r.dh).toBe(placeLegMiles(w, truck.place, r.l.originPlace));
      expect(r.be).toBeCloseTo(cardBreakEvenAt(w, truck, r.l, team, fuel), 9);
    }
    // The dispatcher's bid entry keeps the row's empty miles.
    const r = rows[0]!;
    logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: r.l.id, order: 0, atFloor: false, result: "pending", rate: r.l.bookNow, breakEven: r.be, netFd: 0, dhMi: r.dh, ...lanePlaces(r.l) });
    const e = dispatchLogOf(w, c.id).at(-1)!;
    expect(e.kind === "bid" ? e.dhMi : null).toBe(r.dh);
    // Off: the quick estimate, as before.
    withRoads(g, false);
    for (const x of boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((y) => !y.block).slice(0, 8)) expect(x.dh).toBe(placeMiles(w, truck.place, x.l.originPlace));
    // Every pickup reading on the page goes through emptyMiles (the notes list the callers kept on placeMiles).
    for (const f of [["board.ts"], ["explain.ts"], ["logic.tsx"], ["ui", "WhatNow.tsx"], ["ui", "panels", "Loads.tsx"], ["ui", "panels", "Contracts.tsx"], ["ui", "panels", "Brokerage.tsx"]]) expect(src(...f)).toContain("emptyMiles(");
  }, 120_000);
});

describe("G8: a run's button and its way-out row give the arrival", () => {
  it("the time is emptyRunArrival's, said with the driving hours; off, the driving hours alone", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const hub = hubsNear(g, truck)[3]!;
    const r = emptyRun(w, truck, truck.hub, hub);
    const at = emptyRunArrival(w, truck, hub)!;
    expect(r.arriveT).toBe(at);
    expect(r.time).toMatch(new RegExp(`driving, arrives ${whenAt(w, at)}$`));
    for (const e of exitsFor(w, c, truck)) expect(exitLine(w, e)).toContain(`arrives ${whenAt(w, emptyRunArrival(w, truck, e.hub)!)}`);
    expect(PENDING.runArrives("8 h", "Wed 06:00")).toBe("8 h driving, arrives Wed 06:00");
    withLimits(g, OFF);
    const off = emptyRun(w, truck, truck.hub, hub);
    expect(off.arriveT).toBeNull();
    expect(off.time).not.toContain("arrives");
  }, 120_000);
});

describe("G9: the driver due home and at home gets its own line", () => {
  it("whySits home rule none: nothing leaves until the days off end, with when once they have started", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    switchOn(g, c);
    const w = g.w;
    const d = w.staff[truck.driverId - 1]!;
    d.wantsHome = true;
    expect(truck.hub).toBe(c.homeHub);
    expect(whySits(w, truck).home?.rule).toBe("none");
    const line = sitFigure(w, truck)!;
    expect(line.startsWith("Its driver is home and due days off, so your dispatcher won't book anything until they end")).toBe(true);
    expect(PENDING.sitHomeNone("Fri 06:00")).toBe("Its driver is home and due days off, so your dispatcher won't book anything until they end, Fri 06:00.");
    expect(PENDING.sitHomeNone(null)).toBe("Its driver is home and due days off, so your dispatcher won't book anything until they end.");
    d.wantsHome = false;
    withLimits(g, OFF);
    expect(sitFigure(w, truck)).toBeNull();
  }, 120_000);
});

describe("G10: the lessor's row, the tight pickup, the Today line's clock, and the gap between the board and the pay card", () => {
  it("the lessor's row says what it is: of the whole load past the minimum when the credit covers the share break-even holds", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    expect(truck.lease).not.toBe("owned");
    const share = `${Math.round(w.cfg.costs.npcLeaseShareOfGross * 100)}%`;
    const labels = new Set<string>();
    await withGame(g, () => {
      for (const r of boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((x) => !x.block).slice(0, 20)) {
        const b = breakdown(w, c, "board.profitChip", { loadId: r.l.id, truckId: truck.id });
        const row = b?.rows.find((x) => x.key === "pay.lessorShare");
        if (row) labels.add(row.label.replace(/[\d,]+ FD/, "N FD"));
      }
    });
    for (const x of labels) expect([PENDING.lessorPastCredit(share, "N"), PENDING.lessorPastCredit(share, "N", true), PENDING.lessorOfMargin(share)]).toContain(x);
    expect(PENDING.lessorPastCredit("25%", "340")).toBe("Minus the lessor's 25% of the whole load, past the 340 FD of lease minimum you owe anyway");
  }, 120_000);

  it("a pickup missed by the plan's margin, at or before the close, reads too tight; after the close, as before", async () => {
    const { g, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const l = [...w.loads.values()].find((x) => x.status === "open" && x.latestPickupT !== undefined)!;
    const no = truckNumber(w, truck);
    const r = (pickupT: number): Reach => ({ ok: false, why: "pickup", freeT: w.t, freePlace: truck.place, pickupT, deliverT: pickupT + 600 }) as Reach;
    const at = w.net.places[l.originPlace]!.name;
    const tight = reachChip(w, l, r(l.latestPickupT! - 30), no)!;
    expect(tight).toContain(`Truck ${no} reaches ${at} `);
    expect(tight).toContain(`before the pickup closes, ${whenAt(w, l.latestPickupT!)}. That's too tight to plan on.`);
    expect(reachChip(w, l, r(l.latestPickupT!), no)).toContain("too tight to plan on.");
    expect(reachChip(w, l, r(l.latestPickupT! + 30), no)).not.toContain("too tight");
    withLimits(g, OFF);
    expect(reachChip(w, l, r(l.latestPickupT! - 30), no)).not.toContain("too tight");
  }, 120_000);

  it("the Today line's no-load-for runs on the idle card's clock (one clock), rewritten in place; off, as before", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    switchOn(g, c);
    const w = g.w;
    await withGame(g, () => {
      truck.idleSinceT = w.t - 26 * 60;
      truck.sitSinceT = w.t - 26 * 60;
      checkIdleAlerts();
      const line = () => feed(g as never).ticker.find((x) => x.key === `idle:${truck.id}`)?.text ?? "";
      const first = line();
      // Page batch P9, item 6: the truck has its own card on the Truck tab, whose title is its one line (idleTitle), so
      // Today has none for it (P6, A7 gave Today one line, todayIdleLine, as well).
      expect(first).toBe("");
      const title = idleTitle(truck);
      expect(title).toContain(": no load for 1 d 2 h");
      // Three hours on, the same day and reason: the card's line reads the clock as it is now, not as it was.
      truck.idleSinceT -= 3 * 60;
      truck.sitSinceT -= 3 * 60;
      checkIdleAlerts();
      expect(line()).toBe("");
      expect(idleTitle(truck)).not.toBe(title);
      expect(idleTitle(truck)).toContain(": no load for 1 d 5 h");
      // A truck with no card of its own (no driver) keeps Today's line, on the same clock.
      const d = truck.driverId;
      truck.driverId = 0;
      checkIdleAlerts();
      expect(line()).toBe(todayIdleLine(truck));
      truck.driverId = d;
      // Off: the line keeps main's rule (written once a day): pushed in main's words, then left as written.
      withLimits(g, OFF);
      checkIdleAlerts();
      const off = line();
      truck.idleSinceT -= 2 * 60;
      checkIdleAlerts();
      expect(line()).toBe(off);
    });
  }, 120_000);

  it("the dispatcher's board-said figure against the pay card in a test world: the gap measured and its parts named", async () => {
    const { g, c, truck } = await game(7_177);
    withLimits(g, ALL_ON);
    switchOn(g, c);
    const w = g.w;
    type Seen = { load: Load; grossFd: number; costFd: number; rentOwedFd?: number; emptyMi: number; fuel: number };
    const seen: Seen[] = [];
    let emptyBefore = truck.emptyMi;
    // The fuel price each hour, so the bid's own can be read back at its minute.
    const fuelAt = new Map<number, number>();
    g.onEvent((e) => {
      if (e.kind === "delivered" && e.truckId === truck.id) {
        const load = w.loads.get(e.loadId);
        if (load && bookedBy(w, c, load.id)?.by === "dispatcher") seen.push({ load, grossFd: e.grossFd, costFd: e.costFd, rentOwedFd: e.rentOwedFd, emptyMi: emptyBefore, fuel: fuelPrice(w) });
      }
    });
    for (let h = 0; h < 24 * 12 && seen.length === 0; h++) {
      emptyBefore = truck.emptyMi;
      fuelAt.set(w.t, fuelPrice(w));
      g.stepHour();
    }
    expect(seen.length).toBeGreaterThan(0);
    const s = seen[0]!;
    const by = bookedBy(w, c, s.load.id)!;
    const entry = [...dispatchLogOf(w, c.id)].reverse().find((e) => "loadId" in e && e.loadId === s.load.id && (e.kind === "book" || (e.kind === "bid" && e.result === "won")))!;
    const line = payLine(w, truck, s.load, s.grossFd, s.costFd, { emptyMi: s.emptyMi, depositFd: truck.depositFd ?? 0 }, s.rentOwedFd);
    const card = profitOfCard(wholeLine(line), s.rentOwedFd !== undefined);
    const said = dispatcherSaidAt(w, c, truck, s.load, by.breakEven, by.dhMi ?? s.emptyMi, s.rentOwedFd, by.profitFd, by.creditFd)!;
    const asides = wholeAsides(said.asides);
    const saidAll = Math.round(said.fd) + asides.runFd + asides.repairsFd + asides.insuranceFd;
    // The board's figure is the log's (G1), never re-priced to meet the card.
    expect(said.fd).toBe(by.profitFd);
    const gap = card - saidAll;
    // The gap, by part (a cost the card charged above the estimate is negative): the fuel price between the bid and the
    // delivery; the empty miles driven against those the bid priced; the week's lease minimum read at the bid against the
    // delivery's; and the rest, the card's own trip costs (the engine's: the fuel burned on each road, the climbs, the
    // tolls) against the board's per-mile estimate. Beside it, the card's cost rows and the estimate's, row by row.
    const miles = s.load.miles;
    const dhBid = by.dhMi ?? s.emptyMi;
    const tr = w.cfg.roads.terrain;
    const lane = w.net.lanes[s.load.laneId];
    const rows = (fuel: number, dh: number) => {
      const x = tripCost(w.cfg, truck, fuel, dh + miles, miles);
      const draw = Math.min(x.wages, ownerDrawFd(w, truck, dh + miles));
      const climb = tr.enabled && lane ? tr.fuelGalPerClimbM * lane.climbM * fuel : 0;
      return { fuel: x.fuel + climb, driver: x.wages - draw, draw, upkeep: x.maintenance, tolls: s.load.routeTollFd, repairs: expectedRepairPerMile(w.cfg, truck) * (dh + miles), insurance: x.insurance };
    };
    const sum = (r: ReturnType<typeof rows>) => r.fuel + r.driver + r.draw + r.upkeep + r.tolls;
    const fuelBid = fuelAt.get(entry.t) ?? fuelAt.get(entry.t - (entry.t % 60)) ?? s.fuel;
    const fuelPart = -(sum(rows(s.fuel, dhBid)) - sum(rows(fuelBid, dhBid)));
    const emptyPart = -(sum(rows(s.fuel, s.emptyMi)) - sum(rows(s.fuel, dhBid)));
    const creditPart = profitOverCredit(w.cfg, truck, s.load.clearedRate, by.breakEven, miles, s.rentOwedFd ?? null) - by.profitFd!;
    const tripPart = gap - fuelPart - emptyPart - creditPart;
    const x = wholeLine(line);
    const e = rows(fuelBid, dhBid);
    const r0 = (v: number) => Math.round(v);
    console.log(
      `P2 G10 gap: load ${s.load.id}, ${miles} mi at ${s.load.clearedRate.toFixed(2)}; card ${card}; said ${r0(said.fd)} + set aside ${asides.runFd}/${asides.repairsFd}/${asides.insuranceFd} = ${saidAll}; gap ${gap}. ` +
        `Parts: fuel price ${fuelBid.toFixed(3)} at the bid, ${s.fuel.toFixed(3)} at delivery: ${r0(fuelPart)}; empty ${r0(dhBid)} mi priced, ${r0(s.emptyMi)} driven: ${r0(emptyPart)}; ` +
        `the lease minimum at delivery (${r0(s.rentOwedFd ?? 0)}) against the bid's: ${r0(creditPart)}; the card's trip costs against the estimate: ${r0(tripPart)}. ` +
        `Card rows fuel ${x.fuel} driver ${x.driver} draw ${x.draw} upkeep ${x.upkeep} tolls ${x.tolls} lessor ${x.lessor} rent ${x.rent ?? 0} fee ${x.settlement}; ` +
        `estimate rows fuel ${r0(e.fuel)} driver ${r0(e.driver)} draw ${r0(e.draw)} upkeep ${r0(e.upkeep)} tolls ${r0(e.tolls)} repairs ${r0(e.repairs)} insurance ${r0(e.insurance)}.`,
    );
    expect(Number.isFinite(gap)).toBe(true);
    // Page batch P3, H7 and P3b: past the minimum's change, the line names detention, the load's pay against booked and the
    // trip's own cost, so its figures add to the card's profit in whole FD.
    const figs = { profit: card, detention: x.detention, load: x.load };
    const p = saidParts(said, figs);
    const rentMoved = said.rent ? said.rent.found - said.rent.counted : 0;
    expect(saidAll + rentMoved + p.detention + p.paid + p.trip).toBe(card);
    const words = boardSaidLine(said, figs);
    if (p.trip !== 0) expect(words).toContain(`The trip cost ${fdFull(Math.abs(p.trip))} ${p.trip < 0 ? "more" : "less"} than the board's estimate.`);
    else expect(words).not.toContain("The trip cost");
    console.log(`P3 H7: ${words} (card ${card})`);
  }, 300_000);
});

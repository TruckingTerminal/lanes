import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cardBreakEvenAt, dispatchLogOf, dockHoursAt, fuelPrice, logDispatch, nextOpen, teamOf, truckFloor, whySits, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, profitOver } from "../src/board.js";
import { fdFull } from "../src/format.js";
import { TUTORIAL } from "../src/copy.js";
import { FIXES } from "../src/copy-fixes.js";
import { PENDING } from "../src/copy-pending.js";
import { breakdown, centsAddingTo } from "../src/explain.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLine, floorAtRound, floorNowPct, floorPickEased, hubWithState, insteadLine, nextMarkLine, nextThree, placeWithState, switchOnOrders } from "../src/limitsui.js";
import { statusText } from "../src/logic.js";
import { boardSaidAt, boardSaidLine, dispatcherSaidAt, handOn, leaseWeekOf, setAsides, sitFigure, sitWays, type BoardSaid, type SitWay } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { bidByHand } from "../src/ui/SitsUI.js";
import { exitButton, exitLine } from "../src/ui/WaysOut.js";
import { exitsFor } from "../src/exits.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P4 of the dispatcher's set: U1 the pay card's lease clause gives one signed figure; U2 the floor's easing is
 * said where it is picked and where it shows; U3 the idle card's loads that pay match what the player then sees; L4 to
 * L7, and QA's Q1 to Q5. Each with the levers a test needs set in the test.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const OFF: Partial<Limits> = { enabled: false, repositionPays: false };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P4 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and media query (toasts and the tab switch read them). */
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
    S.openLoad = null;
    S.boardReachOnce = null;
    S.bidFirstOnce = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A truck sitting with the limits on and the owner's floor at `pct` over break-even (a share: 0.1 is +10%). */
async function sitting(pct: number): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}

/** The board-said line read back: its figures, signed as the line says them, so a test can add them up. */
function lineFigures(line: string): number[] {
  const n = (x: string) => Number(x.replace(/,/g, ""));
  const out: number[] = [];
  const said = /board said ([+−])([\d,]+)/.exec(line)!;
  out.push((said[1] === "−" ? -1 : 1) * n(said[2]!));
  const aside = /after setting aside (.*?)\. This card/.exec(line);
  if (aside) for (const m of aside[1]!.matchAll(/([\d,]+) (?:for|toward)/g)) out.push(n(m[1]!));
  // Page batch P11, item 8: the clause's one figure, as what it does to profit against the board's figure.
  const rent = /That's why profit is ([\d,]+) (above|below) the board's figure\.|That puts profit ([\d,]+) above the board's figure\.|That puts profit ([\d,]+) below the board's figure\./.exec(line);
  if (rent) out.push(rent[1] ? (rent[2] === "below" ? -1 : 1) * n(rent[1]) : rent[3] ? n(rent[3]) : -n(rent[4]!));
  const detention = /Detention added ([\d,]+), which the board doesn't count\./.exec(line);
  if (detention) out.push(n(detention[1]!));
  const paid = /The load paid ([\d,]+) (less|more) than it was booked at\./.exec(line);
  if (paid) out.push((paid[2] === "less" ? -1 : 1) * n(paid[1]!));
  const trip = /The trip cost ([\d,]+) (more|less) than the board's estimate\./.exec(line);
  if (trip) out.push((trip[2] === "more" ? -1 : 1) * n(trip[1]!));
  return out;
}
const sum = (xs: number[]): number => xs.reduce((s, x) => s + x, 0);

describe("U1: the pay card's lease clause says which way it moved the profit, in one figure", () => {
  const base: BoardSaid = { fd: 1_045, dispatcher: true, asides: { runFd: 93.2, repairsFd: 0, insuranceFd: 0 }, rent: { counted: 0, found: 318, newWeek: false }, bookedFd: 2_302 };

  it("found over counted: not counted against the load; found under counted: counted more against it; a later lease week leads the clause", () => {
    // Page batch P8, item 2: the clause says what the card does and doesn't count against the load, never "more profit".
    // Page batch P11, item 8: two short sentences, the second saying what it does to profit against the board's.
    expect(boardSaidLine(base)).toContain(" 318 more of the lessor's share than the board counted went toward this week's lease minimum, which you owe anyway. That puts profit 318 above the board's figure.");
    expect(boardSaidLine({ ...base, rent: { counted: 0, found: 318, newWeek: true } })).toContain(". A new lease week started before the load delivered, so 318 of the lessor's share went toward the new week's minimum, which you owe anyway. That puts profit 318 above the board's figure.");
    expect(boardSaidLine({ ...base, rent: { counted: 1_100, found: 30, newWeek: false } })).toContain(" 1,070 less of the lessor's share than the board counted went toward this week's lease minimum. That puts profit 1,070 below the board's figure.");
    // Page batch P11, item 8: the under side says the week turned over too, as it did.
    expect(boardSaidLine({ ...base, rent: { counted: 100, found: 30, newWeek: true } })).toContain(" A new lease week started before the load delivered, so 70 less of the lessor's share than the board counted went toward the new week's minimum. That puts profit 70 below the board's figure.");
    expect(boardSaidLine(base)).not.toContain("not the");
  });

  it("the line's figures add to the card's Profit in whole FD, the clause read as its signed figure", () => {
    // QA's Brookfield → Herrin: 1,045 + 93 + 318 − 3 = 1,453.
    const card = { profit: 1_453, detention: 0, load: 2_302 };
    const line = boardSaidLine(base, card);
    expect(line).toContain("The trip cost 3 more than the board's estimate.");
    expect(sum(lineFigures(line))).toBe(1_453);
    const less = { ...base, rent: { counted: 400, found: 150, newWeek: false } };
    const l2 = boardSaidLine(less, { profit: 900, detention: 12, load: 2_290 });
    expect(l2).toContain("That puts profit 250 below the board's figure.");
    expect(sum(lineFigures(l2))).toBe(900);
  });

  it("booked in an earlier lease week than it delivered in: by hand from the kept booking time, the dispatcher's from its entry", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    expect(truck.lease).not.toBe("owned");
    const r = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).find((x) => !x.block && x.l.bookNow * x.l.miles * w.cfg.costs.npcLeaseShareOfGross > 400)!;
    const l = r.l;
    l.clearedRate = l.bookNow;
    const asides = setAsides(w, c, truck, l, r.dh);
    const lastWeek = w.t - 8 * w.cfg.time.gameMinutesPerDay;
    expect(leaseWeekOf(w, lastWeek)).toBeLessThan(leaseWeekOf(w, w.t));
    const at = { credit: 100, drawFd: 0, asides };
    expect(boardSaidAt(w, truck, l, r.be, { ...at, t: lastWeek }, 300)!.rent).toEqual({ counted: 100, found: 300, newWeek: true });
    expect(boardSaidAt(w, truck, l, r.be, { ...at, t: w.t }, 300)!.rent).toEqual({ counted: 100, found: 300, newWeek: false });
    // A booking kept before its time was: no lead, as before.
    expect(boardSaidAt(w, truck, l, r.be, at, 300)!.rent).toEqual({ counted: 100, found: 300, newWeek: false });
    expect(dispatcherSaidAt(w, c, truck, l, r.be, r.dh, 300, 155, 100, lastWeek)!.rent).toEqual({ counted: 100, found: 300, newWeek: true });
    // The booking's time is kept with the sheet's figures and the log's entry (sitsui.ts bookedSitOf, bookedBy).
    expect(src("sitsui.ts")).toContain("asides: setAsides(w, w.companies[truck.companyId - 1]!, truck, row.l, row.dh), t: w.t });");
    expect(src("main.tsx")).toContain("e.rentOwedFd, by.profitFd, by.creditFd, by.t) : null;");
  }, 120_000);
});

describe("U2: the floor's easing is said where it is picked and where it shows", () => {
  it("the switch-on sheet's line under the floor's buttons, only for a pick over break-even", () => {
    expect(PENDING.limitsFloorEases(24)).toBe("It eases the longer a truck goes without a load, down to break-even after a day, and when its driver has been away from home a long time. At home, it eases half as much.");
    expect(PENDING.limitsFloorEases(36)).toContain("down to break-even after 36 hours, and");
    const sheet = src("ui", "LimitsUI.tsx");
    expect(sheet).toContain("{x.margin > 0 ? <p class=\"muted small limitseases\">{PENDING.limitsFloorEases(w.cfg.bookNow.desperation.idleHours)}</p> : null}");
  });

  it("the Leave-it line names the pick when the floor shown is eased under it; a fresh truck reads the pick alone", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    c.firstHandBidDay = 0;
    expect(g.act({ type: "set_standing_orders", orders: switchOnOrders(c.orders, { regionMi: null, margin: 0.1, cheapOut: false }) }).ok).toBe(true);
    const w = g.w;
    await withGame(g, () => {
      truck.idleSinceT = w.t;
      expect(Math.round(floorNowPct(w, c, truck) * 100)).toBe(10);
      // Page batch P18, item 1: the floor the next round reads; eased by then, the words end "by then".
      const fresh = Math.round(floorAtRound(w, c, truck) * 100);
      expect(insteadLine(w, c, truck)).toContain(fresh === 10 ? "at break-even +10% or better, up to" : `at ${PENDING.limitsFloorWords(fresh)} or better (eased from your +10%: no load for `);
      if (fresh !== 10) expect(insteadLine(w, c, truck)).toContain("half as much at home by then), up to");
      // Twelve hours idle (at home, Los Angeles): eased.
      truck.idleSinceT = w.t - 12 * 60;
      const now = Math.round(floorNowPct(w, c, truck) * 100);
      expect(now).toBeLessThan(10);
      // Page batch P4b, item 2: the pick with its cause, the engine's own hours without a load (desperationParts).
      // Page batch P18, item 1: the floor and its cause as the next round reads them.
      expect(insteadLine(w, c, truck)).toContain(`at ${PENDING.limitsFloorWords(Math.round(floorAtRound(w, c, truck) * 100))} or better (eased from your +10%: no load for `);
      expect(insteadLine(w, c, truck)).toContain("half as much at home by then), up to");
    });
    expect(floorPickEased(c, 0.09)).toBe(10);
    expect(floorPickEased(c, 0.1)).toBeNull();
    expect(floorPickEased({ ...c, orders: switchOnOrders(c.orders, { regionMi: null, margin: 0, cheapOut: false }) } as Company, 0)).toBeNull();
    // The Next load card's floor mark and the idle card's reason say it too.
    expect(nextMarkLine(g.w, c, { kind: "floor", rate: 2.1, floor: 2.3, yours: PENDING.limitsFloorYours(10) })).toBe("Your dispatcher won't book it at 2.10 a mile, under your floor of 2.30 for this load (+10% as you set it).");
    expect(nextMarkLine(g.w, c, { kind: "floor", rate: 2.1, floor: 2.3 })).toBe("Your dispatcher won't book it at 2.10 a mile, under your floor of 2.30 for this load."); // Page batch P14, item 3: "won't book it"
    // Page batch P6, A1: the idle card's floor reason no longer gives the floor or its easing (the Leave-it line carries it).
    expect(src("sitsui.ts")).not.toContain("easedYours(w, c, t, yours)");
  }, 120_000);
});

describe("U3: the loads the idle card says pay the truck match what the player then sees", () => {
  it("the loads pay if a bid wins, the named load at the truck's floor for it; its way is the bid at that rate", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const why0 = whySits(w, truck);
    expect(why0.load).not.toBeNull();
    why0.load!.ceiling = 50;
    // Page batch P5, B1: Book now red, so the card's move is the bid.
    why0.load!.bookNow = 0.5;
    // Page batch P19: with the next ruleset's levers (the bids ranked with the loads ready tomorrow, a bid never under Book
    // now), the engine's answer can put another load first; the named load is the only one on the board here.
    for (const [id, x] of w.loads) if (x.status === "open" && id !== why0.load!.id) w.loads.delete(id);
    c.orders = [...c.orders];
    const why = whySits(w, truck);
    expect(why.limit).toBeNull();
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const l = why.load!;
      const be = cardBreakEvenAt(w, truck, l, teamOf(w, c), fuelPrice(w));
      const rate = Math.ceil(truckFloor(w, c, truck, l, be) * 100 - 1e-6) / 100;
      const line = sitFigure(w, truck)!;
      // Page batch P6, B1: the promise as the engine's answer reads it, the named load its first bid.
      expect(line).toMatch(/^As things stand, your dispatcher bids on .+ at \d\d:00/);
      expect(line).toContain(`${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`);
      // Page batch P5, B1: the figure named is the load's break-even, as its sheet names it.
      const row = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "", id: l.id })[0]!;
      expect(line.endsWith(` That load loses ${fdFull(Math.round(-row.profitBook))} at Book now (0.50/mi) and makes money only if the bid is over its break-even of ${row.be.toFixed(2)}/mi.`)).toBe(true);
      const ways = sitWays(w, c, truck);
      expect(ways[0]).toMatchObject({ kind: "bid", loadId: l.id, rate });
      // The sheet the bid opens: the bid first at that rate (read once), the load in the board's list beneath it.
      bidByHand(truck, l.id, rate);
      expect(S.bidFirstOnce).toEqual({ loadId: l.id, rate });
      const dh = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "", id: l.id })[0]!.dh;
      expect(S.boardReachOnce!.mi).toBeGreaterThanOrEqual(Math.ceil(dh));
    });
  }, 120_000);

  it("never Book now at a loss: a bid at the least rate that pays where one under the ceiling does, else no button and the reason says so", async () => {
    const { g, c, truck } = await sitting(5);
    const w = g.w;
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const why = whySits(w, truck);
      expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
      const l = why.load!;
      const row0 = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "", id: l.id })[0]!;
      // Book now under break-even; the ceiling over it, so a bid pays (the floor at +500% still holds it).
      l.bookNow = Math.round(row0.be * 0.6 * 100) / 100;
      l.ceiling = Math.round(row0.be * 1.3 * 100) / 100;
      c.orders = [...c.orders];
      const h = handOn(w, c, truck);
      if (h && h.row.l.id === l.id) {
        expect(h.row.profitBook).toBeLessThan(0);
        expect(h.rate).not.toBeNull();
        const ways = sitWays(w, c, truck);
        expect(ways.some((x) => x.kind === "book")).toBe(false);
        expect(ways[0]).toMatchObject({ kind: "bid", loadId: l.id, rate: h.rate });
        // The least rate that pays: its profit 0 or more, a cent under it less (or the sheet's floor, break-even).
        expect(profitOver(w, truck, h.rate!, h.row.be, l.miles, l)).toBeGreaterThanOrEqual(0);
        if (h.rate! > Math.ceil(h.row.be * 100 - 1e-6) / 100) expect(profitOver(w, truck, h.rate! - 0.01, h.row.be, l.miles, l)).toBeLessThan(0);
        expect(sitFigure(w, truck)).not.toContain(PENDING.sitNoRatePays);
      }
      // The ceiling under break-even: nothing pays; no button for the load, and the reason says so.
      l.ceiling = Math.round(row0.be * 0.7 * 100) / 100;
      c.orders = [...c.orders];
      const h2 = handOn(w, c, truck);
      if (h2 && h2.row.l.id === l.id) {
        expect(h2.rate).toBeNull();
        const ways = sitWays(w, c, truck);
        expect(ways.some((x) => (x.kind === "book" || x.kind === "bid") && (x.kind === "book" ? x.row.l.id : x.loadId) === l.id)).toBe(false);
        expect(sitFigure(w, truck)!.endsWith(` ${PENDING.sitNoRatePays}`)).toBe(true);
      }
      // Whatever the load: no Book now way on the card has a profit under 0.
      for (const x of sitWays(w, c, truck) as SitWay[]) if (x.kind === "book") expect(x.profitFd).toBeGreaterThanOrEqual(0);
    });
    expect(PENDING.sitNoRatePays).toBe("That load doesn't pay this truck even at its ceiling.");
  }, 120_000);

  it("the sheet opened from the card puts the bid first only when Book now is red; from the board, its order holds", () => {
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("return once !== null && once.loadId === l.id && r.profitBook < 0 && once.rate <= hi + 1e-9 && !bidHere ? once.rate : null;");
    expect(board).toContain("const start = bidHere ? mine!.rate : (bidFirst ?? r.suggest);");
    // The bid rail: the sheet opened with the bid first opens its handle at that rate, so the main button is the bid and
    // Book now stands beside it, smaller; at Book now's mark the main button is Book now.
    expect(board).toContain("const rail = railOf(w, w.companies[truck.companyId - 1]!, r, firstLoadLocked(w, me()) && !bidHere ? l.bookNow : start);");
    expect(board).toContain("const mainBook = atBook || bidGone || liveBid === null;");
    const first = board.indexOf("{mainBook ? bookButton : null}");
    const stepper = board.indexOf("<div class=\"row stepper\">");
    const second = board.indexOf("{mainBook ? null : bookButton}");
    expect(first).toBeGreaterThan(stepper);
    expect(second).toBeGreaterThan(first);
    expect(src("ui", "SitsUI.tsx")).toContain("S.bidFirstOnce = rate !== null ? { loadId, rate } : null;");
  });

  it("Next load lists the loads the dispatcher will bid on before those it won't take", async () => {
    const { g, c, truck } = await sitting(0.3);
    const w = g.w;
    await withGame(g, () => {
      truck.idleSinceT = w.t;
      const cards = nextThree(w, c, truck);
      const firstMarked = cards.findIndex((x) => x.mark !== null);
      if (firstMarked >= 0) for (const x of cards.slice(firstMarked)) expect(x.mark).not.toBeNull();
    });
    expect(src("limitsui.ts")).toContain("const ordered = [...out.filter((x) => x.mark === null), ...out.filter((x) => x.mark !== null)];");
  }, 120_000);
});

describe("L4 to L7", () => {
  it("L4: a Next load card the dispatcher won't take says only when the load is ready", () => {
    expect(PENDING.nextCardNotReady("Tue 06:00", false)).toBe("It's not ready until Tue 06:00.");
    // Page batch P20, item 1: with Book now first's verb.
    expect(src("ui", "LimitsUI.tsx")).toContain("PENDING.nextCardNotReady(whenAt(w, x.readyT), bidsNow(w, ownerOf(t)) && x.mark === null, readyAheadDaysOf(w, ownerOf(t)), bookNowFirstOn(w, ownerOf(t)))");
    // Page batch P19, item 2: with dispatcher.limits.readyAheadDays the dispatcher reads a load from the day before it is ready.
    expect(PENDING.nextCardNotReady("Tue 06:00", true, 1)).toBe("It's not ready until Tue 06:00, and your dispatcher won't bid on it until the day before.");
    expect(PENDING.nextCardNotReady("Tue 06:00", true)).toBe("It's not ready until Tue 06:00, and your dispatcher won't bid on it until that day.");
  });

  it("L5: the form's empty miles read as a pickup's; with the limits on, the region and the floor sit in the first rows", () => {
    expect(PENDING.emptyUpToPickup).toBe("Empty miles to a pickup, up to");
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(form).toContain("<Label for=\"o-dh\">{PENDING.emptyUpToPickup}</Label>");
    const more = form.indexOf("{DISPATCHER.moreRules}");
    // The dispatcher's desk (wave 4): the floor is the first of the desk's controls, with the limits on or off; the region
    // and the cheap way out moved under More rules.
    expect(form.indexOf('<div class="deskctl">{floorRows}</div>')).toBeGreaterThan(0);
    expect(form.indexOf('<div class="deskctl">{floorRows}</div>')).toBeLessThan(more);
    expect(form.indexOf("<LimitsFields only=\"region\"")).toBeGreaterThan(more);
    expect(form.indexOf("<LimitsFields only=\"cheapOut\"")).toBeGreaterThan(more);
  });

  it("L6: Julia's truck step ends at \"Don't let it sit.\" with the limits on", () => {
    // Her words on the truck card stand behind her chevron now (TUTORIAL.truckMore).
    expect(TUTORIAL.truckMore("Dallas", "25%", false, true)[1]).toMatch(/still costs you money\. Don't let it sit\.$/);
    expect(TUTORIAL.truckMore("Dallas", "25%", false)[1]).toMatch(/still costs you money, so it won't wait long\.$/);
    expect(src("ui", "Walkthrough.tsx")).toContain("fleet, !!S.game && limitsShown(S.game.w))");
  });

  it("L7: a lost bid with no winner kept says the load stayed open, or that the truck won another bid that round", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const [a, b] = [...w.loads.values()].filter((x) => x.status === "open");
    const p = { rate: 2.5, breakEven: 2, netFd: 200, fromPlace: a!.originPlace, toPlace: a!.destPlace };
    await withGame(g, () => {
      logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: a!.id, order: 0, atFloor: false, result: "lost", ...p });
      expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toMatch(/: lost, no carrier took the load this round$/);
      logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: b!.id, order: 0, atFloor: false, result: "won", ...p });
      const log = dispatchLogOf(w, c.id);
      expect(didLine(w, c, log.at(-2)!)).toMatch(/: lost, the truck won another load this round$/);
      logDispatch(w, c, { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: a!.id, order: 0, atFloor: false, result: "lost", lostTo: { companyId: 1, rate: 2.98, name: "S. Maldonado Trucking", why: "nearer" }, ...p });
      // Page batch P16, item 10(d): the winner bid more than this bid's 2.50, so the line says so, with the award rule.
      expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toMatch(/: lost to S\. Maldonado Trucking at 2\.98\/mi, above your [\d.]+: loads are awarded on rate, the carrier's record, its home market and how close its truck is, and this carrier won with a truck closer to the pickup$/);
    });
  }, 120_000);
});

describe("QA's Q1 to Q5", () => {
  it("Q1: the break-even sheet's rows add to its total to the cent, the remainder on the largest cost; the profit sheet's rows add to its Profit", async () => {
    expect(centsAddingTo([1.004, 1.074, 0.324, 0.104, -0.294], 2.19)).toEqual([100, 106, 32, 10, -29]);
    expect(centsAddingTo([0.333, 0.333, 0.334], 1)).toEqual([33, 33, 34]);
    const { g, c, truck } = await game();
    const w = g.w;
    const per = (v: string) => Math.round(Number(v.replace("−", "-").replace("/mi", "")) * 100);
    const whole = (v: string) => Number(v.replace("−", "-").replace(/[ ,]|FD|\+/g, ""));
    for (const on of [true, false]) {
      withLimits(g, on ? ALL_ON : OFF);
      await withGame(g, () => {
        const rows = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).filter((r) => !r.block).slice(0, 12);
        expect(rows.length).toBeGreaterThan(3);
        for (const r of rows) {
          const be = breakdown(w, c, "truck.breakEven", { loadId: r.l.id, truckId: truck.id })!;
          const cents = be.rows.filter((x) => x.value.endsWith("/mi")).map((x) => per(x.value));
          expect(sum(cents)).toBe(per(be.total.value));
          // The ÷ share row is there on a leased truck, with no figure of its own.
          expect(be.rows.some((x) => x.value === "included")).toBe(truck.lease !== "owned");
          const p = breakdown(w, c, "board.profitChip", { loadId: r.l.id, truckId: truck.id })!;
          expect(sum(p.rows.map((x) => whole(x.value)))).toBe(whole(p.total.value));
        }
      });
    }
  }, 120_000);

  it("Q2: a truck at a shipper shut when it came waits for the dock to open, after any wait for the load's ready time", async () => {
    const { g, truck } = await game();
    g.w.cfg = { ...g.w.cfg, docks: { ...g.w.cfg.docks, enabled: true } };
    const w = g.w;
    const keep = { status: truck.status, loadId: truck.loadId, dwellMin: truck.dwellMin };
    // A first-come load whose pickup dock keeps hours, and a minute when that dock is shut.
    const l = [...w.loads.values()].find((x) => dockHoursAt(w, x, "pickup") !== null) as Load | undefined;
    expect(l).toBeDefined();
    const h = dockHoursAt(w, l!, "pickup")!;
    let t = w.t;
    while (nextOpen(w, t, h) === t) t += 60;
    const opens = nextOpen(w, t, h);
    const at = w.net.places[truck.place]!.name;
    const readyKeep = l!.readyT;
    const clock = w.t;
    w.t = t;
    truck.status = "loading";
    truck.loadId = l!.id;
    l!.readyT = t - 60;
    for (const on of [true, false]) {
      withLimits(g, on ? ALL_ON : OFF);
      await withGame(g, () => {
        // Waiting for the opening: the dwell runs past it.
        truck.dwellMin = opens - t + 90;
        expect(statusText(truck)).toBe(FIXES.waitingForDock(at, whenAt(w, opens)));
        expect(statusText(truck)).toBe(`Waiting at ${at} for the dock to open ${whenAt(w, opens)}`);
        // A loading that began before the close ends before the opening: loading.
        truck.dwellMin = 30;
        expect(statusText(truck)).toBe(`Loading at ${at}`);
      });
    }
    // Both: the load's ready time first (with the limits on, as before).
    withLimits(g, ALL_ON);
    await withGame(g, () => {
      l!.readyT = t + 60;
      truck.dwellMin = opens - t + 90;
      expect(statusText(truck)).toBe(PENDING.waitingForLoad(at, whenAt(w, l!.readyT)));
    });
    w.t = clock;
    l!.readyT = readyKeep;
    truck.status = keep.status;
    truck.loadId = keep.loadId;
    truck.dwellMin = keep.dwellMin;
  }, 120_000);

  it("Q3: the board's slider starts at the truck's reach past the default until the player moves it", () => {
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("const maxDh = maxDhSet ?? Math.max(Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI), Math.ceil(handReachMi(w, c, truck)));");
    expect(src("ui", "panels", "Loads.tsx")).toContain("const maxDh = maxDhSet ?? Math.max(MANUAL_BID_MAX_DEADHEAD_MI, handMi);");
  });

  it("Q5: the truck card's ways out name the town with its state", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    await withGame(g, () => {
      const exits = exitsFor(w, c, truck).filter((e) => !e.home);
      expect(exits.length).toBeGreaterThan(0);
      for (const e of exits) {
        expect(exitLine(w, e).startsWith(`${hubWithState(w, e.hub)} · `)).toBe(true);
        expect(exitButton(w, e)).toContain(hubWithState(w, e.hub));
      }
    });
    // Page batch P12, item 2: the list's short form, the town with its state still first.
    expect(src("ui", "panels", "Fleet.tsx")).toContain("PENDING.exitToShort(hubWithState(w, x.i), ");
  }, 120_000);
});

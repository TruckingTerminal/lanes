import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  aroundTheClock,
  autoBook,
  canMake,
  dispatcherWouldBid,
  rentDueWeek,
  rentPlanNext,
  dispatchLogOf,
  emptyMiles,
  homeMiles,
  hourlyLabor,
  isRoundBoundary,
  logDispatch,
  logNoBid,
  moveTrucks,
  placeLegMiles,
  placeOfHub,
  roundT,
  runBoardRound,
  whySits,
  type Company,
  type DispatchLogEntry,
  type GameEvent,
  type Load,
  type StandingOrder,
  type Truck,
} from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { bidCeiling, blockReason, boardRows, localOpensWords, profitOver, rateShown } from "../src/board.js";
import { FIXES } from "../src/copy-fixes.js";
import { SECURITY, WALL } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { fdFull, hoursLabel, TRAILER_NAME } from "../src/format.js";
import { ledgerFd } from "../src/ledger.js";
/** Page batch P13, item 10: the reach as the no-bid line says it. */
const reachSaid = (mi: number | null): string | null => (mi === null ? null : fdFull(mi));
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLine, didLines, DID_LINES, nextMarkLine, nextThree, noBidLine, placeWithState, rentWeekSaid, roundHH, wontWords, wouldBidOf } from "../src/limitsui.js";
import { checkIdleAlerts, satTitle, todayIdleLine, wallLine, wallTrucks } from "../src/logic.js";
import { bookableNow, handOn, leaseMinimumLine, rentCreditLine, runYoursLine, sheetCashOf, signedFd, sitFigure, sitWays, wallReachMi } from "../src/sitsui.js";
import { feed, S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { outsideLines } from "../src/ui/LimitsUI.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P6 of the dispatcher's set, step A, after the eighth preview: A1 the idle card's best load in reach in FD, not a
 * floor a mile; A2 Book now only for a load the owner may book this minute, and loads held for local carriers said with
 * when they open; A3 a round's won line never dropped while its lost lines show; A4 the truck-outside note in the form;
 * A5 a cash figure over zero beside a profit under it says why; A6 whose move an empty run is, and the run button's facts
 * on a second line; A7 Today's one line for an idle truck, and one figure for the time; A8 small words. Levers set in the
 * test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P6 Freight", "oo", "LAX")!;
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
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A truck sitting with the limits on, the owner's floor at `pct` over break-even (a share) and the region at `region`. */
async function sitting(pct: number, region: number | null = null): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct }, { kind: "region", radiusMi: region }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** A load at the truck's own town to a neighbouring market, open, at these figures (the P5 test's shape). */
function loadAt(g: TestGame, truck: Truck, x: Partial<Load>): Load {
  const w = g.w;
  const lane = w.net.lanes.find((y) => y.origin === truck.hub && y.dest !== truck.hub)!;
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

describe("A1: the idle card's best load in reach in FD, not a floor a mile", () => {
  it("a load that loses at its ceiling: what it pays at most a mile and what the trip loses there, the sheet's own profit", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 1.2, bookNow: 1.1 });
    c.orders = [...c.orders];
    truck.idleSinceT = w.t - 30 * 60;
    const why = whySits(w, truck);
    expect(why.load?.id).toBe(l.id);
    expect(why.limit).toBe("breakEven");
    await withGame(g, () => {
      const line = sitFigure(w, truck)!;
      const loss = Math.round(-why.profitAtCeilingFd);
      expect(loss).toBeGreaterThan(0);
      expect(line).toBe(PENDING.sitShortLoss(placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), bidCeiling(l).toFixed(2), fdFull(loss), null));
      // The figure is the load sheet's own profit at that rate (board.ts profitOver on the row's break-even).
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!;
      expect(Math.round(-profitOver(w, truck, bidCeiling(l), row.be, l.miles, l))).toBe(loss);
      // No floor a mile, no easing (the truck card's Leave-it line carries it).
      expect(line).not.toMatch(/short of your floor|floor of \d|eased/);
    });
  }, 120_000);

  it("a load away from the truck names its empty miles beside the FD", async () => {
    const { g, c, truck } = await sitting(5);
    const w = g.w;
    truck.idleSinceT = w.t - 30 * 60;
    const why = whySits(w, truck);
    expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
    const l = why.load!;
    await withGame(g, () => {
      const line = sitFigure(w, truck)!;
      const dh = Math.round(emptyMiles(w, c, truck.place, l.originPlace));
      const p = Math.round(why.profitAtCeilingFd);
      if (dh >= 1) expect(line).toContain(`, counting its ${fdFull(dh)} empty miles to the pickup`);
      expect(line).toContain(p < 0 ? ` loses ${fdFull(-p)} FD even at its ceiling of ` : ` makes ${signedFd(p)} FD at its ceiling of `);
      expect(line).not.toMatch(/short of your floor|eased/);
    });
  }, 120_000);

  it("the drafts", () => {
    expect(PENDING.sitShortLoss("Pembroke Pines, FL", "Vero Beach South, FL", "4.24", "1,045", "284")).toBe(
      "Best in reach: Pembroke Pines, FL → Vero Beach South, FL loses 1,045 FD even at its ceiling of 4.24/mi, counting its 284 empty miles to the pickup.",
    );
    expect(PENDING.sitShortUnder("A, TX", "B, TX", "3.10", "+120", null, "break-even +5%")).toBe("Best in reach: A, TX → B, TX makes +120 FD at its ceiling of 3.10/mi. That's not enough for your floor of break-even +5%.");
  });
});

describe("A2: Book now only for a load the owner may book this minute", () => {
  it("loads in reach held for local carriers: said apart, with when they open; no Book now; the engine refuses the booking too", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    c.localBanUntilDay = 1e9; // not local anywhere
    const l = loadAt(g, truck, { localUntilRound: w.round + 1, ceiling: 50, bookNow: 40 });
    c.orders = [...c.orders];
    truck.idleSinceT = w.t - 30 * 60;
    expect(whySits(w, truck).limit).toBe("nothing");
    const hh = localOpensWords(w, l); // page batch P30, item 9: the round after the hold's last
    await withGame(g, () => {
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!;
      expect(row.block).toBe(WALL.localFirst(hh));
      expect(bookableNow(w, c, truck, row)).toBe(false);
      const line = sitFigure(w, truck)!;
      // Page batch P6, B1: the engine's answer for the next round holds it (it is local through w.round + 1), so it opens at
      // the round after.
      expect(line).toContain(` ${PENDING.sitNothingLocal(1, whenAt(w, roundT(w, w.round + 2)))}`);
      expect(line).not.toContain("won't take");
      expect(sitWays(w, c, truck).some((x) => x.kind === "book")).toBe(false);
    });
    const r = g.act({ type: "book_load", truckId: truck.id, loadId: l.id });
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.reason).toBe("local carriers go first for now");
  }, 120_000);

  it("a load the card offers at Book now books; with the authority not active, no button and no Book now sentence", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const l = whySits(w, truck).load!;
    l.ceiling = 50;
    l.bookNow = 40;
    // Page batch P6, B1: the card names the engine's first bid, so the board holds this load alone.
    for (const [id, x] of w.loads) if (x.status === "open" && id !== l.id) w.loads.delete(id);
    c.orders = [...c.orders];
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const row = handOn(w, c, truck)!.row;
      expect(bookableNow(w, c, truck, row)).toBe(true);
      expect(sitWays(w, c, truck)[0]).toMatchObject({ kind: "book" });
      // Page batch P12, item 7: the one load's form, "Book now gets it for sure", beside the dispatcher's bid.
      expect(sitFigure(w, truck)).toContain("Book now gets it for sure");
      const was = c.authority.status;
      c.authority.status = "suspended" as typeof was;
      c.orders = [...c.orders];
      expect(bookableNow(w, c, truck, row)).toBe(false);
      expect(sitWays(w, c, truck).some((x) => x.kind === "book")).toBe(false);
      expect(sitFigure(w, truck) ?? "").not.toContain("Book now gets it");
      c.authority.status = was;
      c.orders = [...c.orders];
    });
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
  }, 120_000);

  it("the draft", () => {
    expect(PENDING.sitNothingLocal(2, "Wed 18:00")).toBe("2 loads in reach are held for local carriers next round. They start opening to everyone at Wed 18:00.");
    expect(PENDING.sitNothingLocal(1, "Thu 06:00")).toBe("1 load in reach is held for local carriers next round. It opens to everyone at Thu 06:00.");
  });
});

describe("A3: What the dispatcher did keeps a round's won line", () => {
  it("five lost lines and a win in one round: the win is on the list, first of its round", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const [a, b] = [placeOfHub(1), placeOfHub(2)];
    const p = { rate: 3, breakEven: 2.5, netFd: 100, profitFd: 100, fromPlace: a, toPlace: b };
    const bid = (loadId: number, round: number, result: "won" | "lost"): DispatchLogEntry => ({ kind: "bid", t: w.t, round, truckId: truck.id, loadId, order: 0, atFloor: false, result, dhMi: 40, ...p }) as DispatchLogEntry;
    // An older round's lines, then this round's: the win written first, five losses after it.
    logDispatch(w, c, bid(9_000_001, w.round - 1, "lost"));
    logDispatch(w, c, bid(9_000_002, w.round, "won"));
    for (let i = 0; i < 5; i++) logDispatch(w, c, bid(9_000_010 + i, w.round, "lost"));
    await withGame(g, () => {
      const lines = didLines(w, c);
      // Page batch P15, item 5: the round's five also-rans fold into its won line, which stays first; the older round's
      // line follows it.
      const won = didLine(w, c, bid(9_000_002, w.round, "won"))!;
      expect(lines[0]).toBe(won + PENDING.didAlsoBid(5));
      expect(lines.some((s) => s.includes(PENDING.didLostWonOther))).toBe(false);
      expect(lines).toHaveLength(2);
      expect(lines.length).toBeLessThanOrEqual(DID_LINES);
    });
  }, 120_000);
});

describe("A4: the truck-outside note in the dispatcher's form", () => {
  it("each truck outside the region the form holds gets the note; anywhere, or a wide region, none", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    const far = w.net.hubs.map((_, i) => i).find((h) => homeMiles(w, c, placeOfHub(h)) > 700)!;
    truck.place = placeOfHub(far);
    truck.hub = far;
    const mi = homeMiles(w, c, truck.place);
    expect(outsideLines(w, c, 300)).toEqual([PENDING.limitsTruckOutside(truckNumber(w, truck), fdFull(Math.round(mi)), placeWithState(w, placeOfHub(c.homeHub)))]);
    expect(outsideLines(w, c, null)).toEqual([]);
    expect(outsideLines(w, c, Math.ceil(mi) + 1)).toEqual([]);
    const ui = src("ui", "LimitsUI.tsx");
    expect(ui).toContain("const outside = only === \"cheapOut\" ? [] : outsideLines(w, c, picked !== undefined ? picked : (shown ?? null));");
    expect(ui).toContain("onChange={pick}");
  }, 120_000);
});

describe("A5: a cash figure over zero beside a profit under it", () => {
  it("the note names what makes the difference from the sheet's own figures, and only then", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    let seen = 0;
    await withGame(g, () => {
      const be = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!.be;
      for (let k = 0.5; k <= 1.2; k += 0.01) {
        l.bookNow = Math.round(be * k * 100) / 100;
        const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!;
        const x = sheetCashOf(w, c, truck, row)!;
        const profit = Math.round(row.profitBook);
        if (x.cash >= 1 && profit <= -1) {
          seen++;
          expect(x.over).not.toBeNull();
          expect(x.over!.startsWith(`The trip loses ${fdFull(-profit)}, but your cash still comes out ${signedFd(x.cash)}. That's because the profit counts `)).toBe(true);
          // Page batch P7, item 2: the hold, the minimum's part and any fee follow when over 0.
          expect(x.over!).toMatch(/ as costs and the cash doesn't(\. The cash does take off .+)?\.$/);
          if (Math.round(row.draw) >= 1) expect(x.over).toContain(`your pay ${fdFull(Math.round(row.draw))}`);
        } else expect(x.over).toBeNull();
      }
    });
    expect(seen).toBeGreaterThan(0);
    expect(PENDING.sheetCashOverLoss("+332", [PENDING.sheetCashOverAside("590", "run"), PENDING.sheetCashOverPay("204")], "59")).toBe(
      "The trip loses 59, but your cash still comes out +332. That's because the profit counts the 590 set aside for the empty run after this load and your pay 204 as costs and the cash doesn't.",
    );
    expect(src("ui", "panels", "Board.tsx")).toContain("{PENDING.sheetCashNote(cash.terms)}{cash.over ? ` ${cash.over}` : \"\"}");
  }, 120_000);
});

describe("A6: whose move an empty run is, and the run button's facts apart from its name", () => {
  it("from a day with no load and no reposition order, the line; with the order, or under a day, none", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    await withGame(g, () => {
      truck.idleSinceT = w.t - 30 * 60;
      expect(c.orders.some((o) => o.kind === "reposition")).toBe(false);
      expect(runYoursLine(w, c, truck)).toBe(PENDING.sitRunYours);
      truck.idleSinceT = w.t - 10 * 60;
      expect(runYoursLine(w, c, truck)).toBeNull();
      truck.idleSinceT = w.t - 30 * 60;
      c.orders = [...c.orders, { kind: "reposition", afterIdleRounds: 2, to: { openLoadsWithinMi: 400 } }];
      expect(runYoursLine(w, c, truck)).toBeNull();
      c.orders = c.orders.filter((o) => o.kind !== "reposition");
      // The empty-run rule off: the dispatcher's own stuck run may still move it, so no line.
      withLimits(g, { repositionPays: false });
      expect(runYoursLine(w, c, truck)).toBeNull();
      withLimits(g, { repositionPays: true });
      const run = sitWays(w, c, truck).find((x) => x.kind === "run");
      if (run && run.kind === "run") {
        expect(run.label).toMatch(/^Run empty to [^·]+$/);
        expect(run.facts).toMatch(/^[\d,]+ mi · about [\d,]+ FD/);
      }
    });
    expect(PENDING.sitRunYours).toBe("Your dispatcher won't run this truck empty to find a load. That's your call: run it, or wait while it keeps looking.");
    expect(PENDING.sitRunName("Charlotte, NC")).toBe("Run empty to Charlotte, NC");
    expect(PENDING.sitRunFacts("606", "480", 2, false, true, "11 h driving, arrives Fri 03:54")).toBe("606 mi · about 480 FD from cash · 11 h driving, arrives Fri 03:54 · 2 loads there pay this truck");
    const ui = src("ui", "SitsUI.tsx");
    expect(ui).toContain("{yours ? <p class=\"small runyours\">{yours}</p> : null}");
    expect(ui).toContain("<small class=\"btnnote\">{x.facts}</small>");
  }, 120_000);
});

describe("A7: Today doesn't repeat the idle card; one figure for the time", () => {
  it("Today's line is the truck, where and the clock; the sat card's title gives the body's figure", async () => {
    const { g, truck } = await sitting(0);
    const w = g.w;
    await withGame(g, () => {
      truck.idleSinceT = w.t - (2 * 24 + 22) * 60;
      truck.idleRounds = 1;
      checkIdleAlerts();
      const line = () => feed(g as never).ticker.find((x) => x.key === `idle:${truck.id}`)?.text;
      // Page batch P9, item 6: the truck's own card (here the sat card) is on the Truck tab, so Today has no line for it.
      expect(line()).toBeUndefined();
      // A truck with no card of its own (no driver): Today's one line, the truck, where and the clock.
      const d = truck.driverId;
      truck.driverId = 0;
      checkIdleAlerts();
      expect(line()).toBe(`Truck ${truckNumber(w, truck)} idle at ${placeWithState(w, truck.place)}: no load for ${hoursLabel(70)}`);
      expect(line()).toBe(todayIdleLine(truck));
      truck.driverId = d;
      expect(satTitle(truck)).toBe(PENDING.satTitle(truckNumber(w, truck), hoursLabel(70), placeWithState(w, truck.place)));
    });
    // Page batch P10, item 7: checkAttention's skip of "idle:" keys went; no attention item carries one (attentionItems:
    // driver, debt, cash, dispatch, defects), so no toast line of Today ever repeated the idle card's.
    expect(src("logic.tsx")).not.toContain('a.key.startsWith("idle:")');
  }, 120_000);
});

describe("A8: small words", () => {
  it("no Tap at laptop width; no crime on the hub sheet", () => {
    expect(PENDING.dispatcherUnsaved).not.toMatch(/\btap\b/i);
    expect(PENDING.dispatcherUnsaved).toBe("Not saved yet. Press Save to use these rules.");
    expect(SECURITY.card.risky).toBe("Security: risky. Nights here raise your insurance.");
    expect(SECURITY.card.watch).toBe("Security: watch. Nights here raise your insurance a little.");
  });
});

// --- Step B: the engine's part 8 (standingOrders.ts dispatcherWouldBid, the round's no-bid entry, the lease minimum's event)

/**
 * One hour as the engine's stepHour runs it, with `beforeRound` called on a round's own tick before the round runs (the
 * engine's dispatcher-f8 test's stepping); other hours as the test page steps them.
 */
function stepWithRound(g: TestGame, beforeRound: () => void): void {
  const w = g.w;
  const day = w.cfg.time.gameMinutesPerDay;
  if (!isRoundBoundary(w.t + 60, w.cfg) || (w.t + 60) % day === 0) {
    g.stepHour();
    return;
  }
  moveTrucks(w);
  hourlyLabor(w);
  w.t += 60;
  beforeRound();
  runBoardRound(w);
  if ((w.t / 60) % w.cfg.bookNow.autoEveryHours === 0) autoBook(w);
}

describe("B1: the idle card's promise is the engine's own", () => {
  it("on three seeded worlds, on each round's own tick before it runs: every load the card promises is bid on in the round's log; a logged bid it did not promise was off the board", async () => {
    let promised = 0;
    let none = 0;
    const misses: string[] = [];
    for (const [seed, hub] of [[4_242, "LAX"], [11, "DAL"], [23, "MIA"]] as const) {
      const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
      const c = g.join(`Page P6 B1 ${seed}`, "oo", hub)!;
      const truck = g.w.trucksByCompany.get(c.id)![0]!;
      withLimits(g, { enabled: true });
      c.firstHandBidDay = 0;
      expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
      const w = g.w;
      const end = w.t + 5 * w.cfg.time.gameMinutesPerDay;
      const trailer = TRAILER_NAME[truck.trailer].toLowerCase();
      await withGame(g, () => {
        while (w.t < end) {
          let tick: { line: string; lead: string | null; beside: string | null; shown: Set<number>; offBoard: Set<number> } | null = null;
          stepWithRound(g, () => {
            if (truck.status !== "idle") return;
            // The card on the round's own tick, and the engine's answer it reads (wouldBidOf: the offBoard bids left out).
            const line = sitFigure(w, truck, w.t) ?? "";
            const shown = wouldBidOf(w, c, truck, w.t)!;
            const raw = dispatcherWouldBid(w, c, truck, w.t)!;
            const first = shown.bids[0] ? w.loads.get(shown.bids[0].loadId)! : null;
            const n = shown.bids.length;
            const hh = roundHH(w, w.t);
            const lane = first ? `${placeWithState(w, first.originPlace)} → ${placeWithState(w, first.destPlace)}` : "";
            const lead = first ? (n === 1 ? `As things stand, your dispatcher bids on ${lane} at ${hh}.` : `As things stand, your dispatcher bids on ${n} ${trailer} loads at ${hh}, starting with ${lane}.`) : null;
            // Page batch P12, item 7: beside a Book now that pays, the lead carries the first bid's own rate.
            const rate = first ? rateShown(first, shown.bids[0]!.rate) : "";
            const beside = first ? (n === 1 ? `As things stand, your dispatcher bids about ${rate}/mi on ${lane} at ${hh}: ` : `As things stand, your dispatcher bids on ${n} ${trailer} loads at ${hh}, ${lane} first, at about ${rate}/mi: `) : null;
            tick = { line, lead, beside, shown: new Set(shown.bids.map((b) => b.loadId)), offBoard: new Set(raw.bids.filter((b) => b.offBoard).map((b) => b.loadId)) };
          });
          if (!tick) continue;
          const t: { line: string; lead: string | null; beside: string | null; shown: Set<number>; offBoard: Set<number> } = tick;
          const logged = dispatchLogOf(w, c.id).filter((e): e is Extract<DispatchLogEntry, { kind: "bid" }> => e.kind === "bid" && e.round === w.round && e.truckId === truck.id);
          const ids = new Set(logged.map((e) => e.loadId));
          if (t.lead === null) {
            none++;
            if (t.line.includes("As things stand")) misses.push(`${seed} r${w.round}: promised with no bid shown: ${t.line}`);
          } else {
            promised++;
            if (!t.line.startsWith(t.lead) && !t.line.startsWith(t.beside!)) misses.push(`${seed} r${w.round}: card ${t.line}, expected ${t.lead}`);
          }
          for (const id of t.shown) if (!ids.has(id)) misses.push(`${seed} r${w.round}: promised ${id}, no bid in the log`);
          for (const id of ids) if (!t.shown.has(id) && !t.offBoard.has(id)) misses.push(`${seed} r${w.round}: bid ${id} in the log, neither promised nor off the board`);
        }
      });
    }
    expect(misses).toEqual([]);
    expect(promised).toBeGreaterThan(0);
    expect(none).toBeGreaterThan(0);
  }, 600_000);

  it("the wall card's heading follows the body: nothing pays at Book now, and the dispatcher bids at the round", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    loadAt(g, truck, { ceiling: 50, bookNow: 0.5 });
    c.orders = [...c.orders];
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck)!;
      expect(ans.bids).toHaveLength(1);
      expect(wallTrucks().some((x) => x.id === truck.id)).toBe(true);
      const title = wallLine(truck);
      // Page batch P11, item 2: with a reach for the truck the heading names it (wallReachMi, the reach line's own figure).
      expect(title).toBe(PENDING.stuckBidsReach(truckNumber(w, truck), w.net.places[truck.place]!.name, fdFull(wallReachMi(w, c, truck)), roundHH(w, ans.roundT)));
      expect(title).not.toContain("nothing in reach pays");
      expect(sitFigure(w, truck)).toMatch(/^As things stand, your dispatcher bids on /);
      // A dispatch team that covers under all its trucks: the card says the round may pass this one over.
      ans.mayBeSkipped = true;
      expect(sitFigure(w, truck)).toContain(` ${PENDING.sitMayBeSkipped}`);
    });
  }, 120_000);

  it("a Next load card's won't-take reason is the engine's reason for that load", async () => {
    const { g, c, truck } = await sitting(0.5);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 30, bookNow: 29 });
    await withGame(g, () => {
      const be = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!.be;
      // Book now pays the truck, but the floor at +50% is over the ceiling.
      l.ceiling = Math.round(be * 1.25 * 100) / 100;
      l.bookNow = Math.round(be * 1.2 * 100) / 100;
      c.orders = [...c.orders];
      const why = wouldBidOf(w, c, truck)!.wont.get(l.id);
      expect(why?.kind).toBe("floor");
      const card = nextThree(w, c, truck).find((x) => x.row.l.id === l.id)!;
      expect(card.mark).toMatchObject({ kind: "floor", most: true });
      const f = why as Extract<typeof why, { kind: "floor" }>;
      expect(nextMarkLine(w, c, card.mark!)).toMatch(new RegExp(`^Your dispatcher won't take it: it pays at most ${f.mostRate.toFixed(2)} a mile, under your floor of ${f.floorRate.toFixed(2)} for this load`));
    });
  }, 120_000);

  it("the drafts and the engine's other reasons in words", () => {
    expect(PENDING.sitLosing(3, "dry van", "06:00", "A, TX", "B, TX", "4.76", "C, TX → D, TX", null, "", null)).toBe(
      "As things stand, your dispatcher bids on 3 dry van loads at 06:00, starting with A, TX → B, TX. Its bids are losing. Its last bid was 4.76 a mile on C, TX → D, TX; no carrier took it.",
    );
    expect(PENDING.stuckBids(1, "Denver", "18:00")).toBe("Truck 1 is idle at Denver: nothing pays at Book now, but your dispatcher plans to bid at 18:00.");
    expect(PENDING.sitWontBest("A, TX", "B, TX", PENDING.wontCloses)).toBe("Best in reach: A, TX → B, TX. Your dispatcher won't take it: its pickup closes before the next round.");
    const w = { cfg: { board: { maxBidsPerTruckPerRound: 3 } } } as never;
    expect(PENDING.nextWont(wontWords(w, { kind: "pastBids", rank: 3 }))).toBe("Your dispatcher won't take it: it bids on at most 3 loads per truck each round, and this one ranks lower.");
    expect(wontWords(w, { kind: "notDispatchers", why: "released" })).toBe("you released it");
    expect(wontWords(w, { kind: "cantMake" })).toBe("the truck can't make its pickup or delivery in time");
    expect(wontWords(w, { kind: "order" })).toBe("your bid orders don't cover it");
    expect(wontWords(w, { kind: "overCeiling" })).toBe("your bid orders would ask over its ceiling");
    expect(wontWords(w, { kind: "home" })).toBe("the driver is due home, so it only takes loads toward home");
    expect(wontWords(w, { kind: "region" })).toBe("it ends outside your home region");
  });
});

describe("B2: the no-bid line reads the engine's entry", () => {
  it("each cause in words; a run of rounds is one line at the latest; loads held for local carriers say when they open", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const no = truckNumber(w, truck);
    await withGame(g, () => {
      logNoBid(w, c, truck, { cause: "nothing", loads: 0 });
      // Page batch P17, item 8(b): with no record, the plain words.
      expect(didLines(w, c)[0]).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNothing(null)));
      // Page batch P19, item 3: the entry's own reach (dispatcher.limits.record, Judged.reachMi) gives the reach the round
      // used (page batch P13, item 10; sitting(0): empty miles 0, where the truck stands).
      const judged = { kind: "noBid" as const, t: w.t, round: w.round, truckId: truck.id, cause: "nothing" as const, loads: 0, reachMi: 0 };
      expect(noBidLine(w, c, judged)).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNothing(reachSaid(0))));
      // The next round: the run keeps one line, at that round.
      const t0 = w.t;
      w.t += 6 * 60;
      w.round++;
      const l = loadAt(g, truck, { localUntilRound: w.round + 1, ceiling: 50, bookNow: 40 });
      // Written without what it was judged against (the record off), the engine keeps only the newest entry of the run.
      logNoBid(w, c, truck, { cause: "notDispatchers", loads: 1, n: 1, which: [{ why: "local", n: 1 }] });
      const lines = didLines(w, c).filter((x) => x.includes(`Truck ${no}: no bid`));
      expect(lines).toHaveLength(1);
      expect(lines[0]).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNotYours([PENDING.didNoBidWhich("local", 1)], null)));
      expect(lines[0]).not.toContain(whenAt(w, t0) + " ·");
      // Page batch P19, item 3: when the held load opens is the entry's own (NamedLoad.opensT), with its lane.
      const opensT = roundT(w, l.localUntilRound + 1);
      const named = { kind: "noBid" as const, t: w.t, round: w.round, truckId: truck.id, cause: "notDispatchers" as const, loads: 1, n: 1, which: [{ why: "local" as const, n: 1 }], named: { loadId: l.id, fromPlace: l.originPlace, toPlace: l.destPlace, opensT } };
      expect(noBidLine(w, c, named)).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNotYours([PENDING.didNoBidWhich("local", 1)], null) + PENDING.didNoBidOpens(`${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`, whenAt(w, opensT))));
      const floor = { cause: "floor" as const, loads: 2, n: 2, loadId: l.id, mostRate: 3.1, floorRate: 3.4, fromPlace: l.originPlace, toPlace: l.destPlace };
      const e = { kind: "noBid" as const, t: w.t, round: w.round, truckId: truck.id };
      expect(noBidLine(w, c, { ...e, ...floor })).toBe(PENDING.didNoBid(whenAt(w, w.t), no, `Closest to your floor: ${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)} pays at most 3.10/mi, under your floor of 3.40/mi`));
      expect(noBidLine(w, c, { ...e, cause: "home", loads: 0, n: 0, none: true })).toContain(PENDING.didNoBidHomeNone);
      expect(noBidLine(w, c, { ...e, cause: "home", loads: 3, n: 3 })).toContain(PENDING.didNoBidHomeward);
      expect(noBidLine(w, c, { ...e, cause: "skipped", loads: 0 })).toContain(PENDING.didNoBidSkipped);
      for (const k of ["order", "overCeiling", "ownFloor", "region", "cantMake", "closes"] as const) expect(noBidLine(w, c, { ...e, cause: k, loads: 1, n: 1 })).toMatch(/: no bid\. [A-Z].+\.$/);
      // An older round's local line leaves the time out (the entry keeps counts, not loads).
      expect(noBidLine(w, c, { ...e, round: w.round - 1, cause: "notDispatchers", loads: 2, n: 2, which: [{ why: "local", n: 1 }, { why: "vetting", n: 1 }] })).toBe(
        PENDING.didNoBid(whenAt(w, w.t), no, "1 load in reach held for local carriers; 1 load in reach whose broker's vetting you don't pass yet"),
      );
      // Loads off the owner's board are not counted: with only those, nothing in reach.
      expect(noBidLine(w, c, { ...e, cause: "notDispatchers", loads: 2, n: 2, which: [{ why: "tendered", n: 1 }, { why: "held", n: 1 }] })).toBe(PENDING.didNoBid(whenAt(w, w.t), no, PENDING.didNoBidNothing(null)));
      expect(noBidLine(w, c, { ...e, round: w.round - 1, cause: "notDispatchers", loads: 2, n: 2, which: [{ why: "tendered", n: 1 }, { why: "vetting", n: 1 }] })).not.toMatch(/another carrier|brokerage/);
      // Among the other lines by time, and within the five.
      expect(didLines(w, c).length).toBeLessThanOrEqual(DID_LINES);
    });
    expect(src("ui", "LimitsUI.tsx")).not.toContain("noBidLine(w, c, t)");
    expect(src("sitsui.ts")).not.toContain("export function noBidLine");
  }, 120_000);
});

describe("B3: the week's lease minimum", () => {
  it("a Today line the moment a week closes with the minimum unmet, from the engine's event", async () => {
    const { g, c, truck } = await game();
    expect(g.act({ type: "set_standing_orders", orders: [] }).ok).toBe(true);
    const seen: Extract<GameEvent, { kind: "leaseMinimum" }>[] = [];
    g.onEvent((e) => {
      if (e.kind === "leaseMinimum" && e.companyId === c.id) seen.push(e);
    });
    const w = g.w;
    for (let h = 0; h < 8 * 24 && seen.length === 0; h++) g.stepHour();
    expect(seen.length).toBeGreaterThan(0);
    const e = seen[0]!;
    expect(e.truckId).toBe(truck.id);
    const line = leaseMinimumLine(w, e);
    // Page batch P16, item 5: the week's figures, what the loads paid and what came out of cash at the close.
    const when = whenAt(w, w.t);
    // Page batch P20, item 10: the figures in the ledger's cents first (ledger.ts ledgerFd), as the week's close posts them.
    const min = Math.round(ledgerFd(e.minimumFd));
    const taken = Math.round(ledgerFd(e.takenFd));
    if (e.paidFd < 0.5) expect(line).toBe(`Last week's lease minimum was ${fdFull(min)}. No load paid toward it, so ${fdFull(taken)} came out of cash at ${when}.`);
    else expect(line).toBe(PENDING.todayLeaseMinimum(fdFull(taken), fdFull(min), fdFull(min - taken), when));
    expect(PENDING.todayLeaseMinimum("318", "318", null, "Mon 00:00")).toBe("Last week's lease minimum was 318. No load paid toward it, so 318 came out of cash at Mon 00:00.");
    expect(PENDING.todayLeaseMinimum("118", "318", "200", "Mon 00:00")).toBe("Last week's lease minimum was 318. The lessor's share of your loads paid 200, and 118 came out of cash at Mon 00:00.");
    expect(PENDING.todayLeaseMinimum("118", "318", "200", "Mon 00:00", 2)).toMatch(/^Truck 2's lease minimum last week was 318\. /);
    expect(src("main.tsx")).toContain('if (e.kind === "leaseMinimum") push(s, leaseMinimumLine(w, e), "warn");');
  }, 300_000);
});

// --- Step C: after engine amendment 8 -------------------------------------------------------------------------------------

/**
 * A load from the truck's town to a town on weekday dock hours (docks.ts aroundTheClock false, shut Saturday and Sunday),
 * read on Friday at one of `hours`, for which `pick` holds; null when none of the truck's lanes has one.
 */
function fridayLoad(g: TestGame, truck: Truck, hours: number[], pick: (l: Load) => boolean): Load | null {
  const w = g.w;
  const day = w.cfg.time.gameMinutesPerDay;
  let fri = Math.floor(w.t / day);
  while ((fri + w.cfg.time.weekdayOfDay0) % 7 !== 4) fri++;
  for (const hour of hours) {
    w.t = fri * day + hour * 60;
    for (const lane of w.net.lanes.filter((x) => x.origin === truck.hub && x.miles > 250 && x.miles < 800)) {
      for (let town = 0; town < w.net.places.length; town++) {
        if (w.net.places[town]!.market !== lane.dest || aroundTheClock(w, town)) continue;
        const l = loadAt(g, truck, { laneId: lane.id, dest: lane.dest, destPlace: town, miles: lane.miles, routeHours: lane.miles / 50, latestDeliveryT: w.t + 8 * day, dueT: w.t + 8 * day });
        if (pick(l)) return l;
        w.loads.delete(l.id);
      }
    }
  }
  return null;
}

describe("C1: the cash note's week, from rentDueWeek and rentPlanNext", () => {
  it("a load the truck's plan unloads on Monday but which can be delivered on Friday reads either week; one that must wait for a dock shut over the weekend reads next week's", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const day = w.cfg.time.gameMinutesPerDay;
    const either = fridayLoad(g, truck, [4, 5, 6, 7, 8], (l) => {
      const plan = canMake(w, truck, l).unloadT;
      return plan !== undefined && !rentDueWeek(w, l, truck).next && rentPlanNext(w, l, truck);
    });
    expect(either).not.toBeNull();
    await withGame(g, () => {
      expect(rentWeekSaid(w, either!, truck)).toBe("either");
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: either!.id })[0]!;
      expect(sheetCashOf(w, c, truck, row)!.terms).toContain("toward this week's lease minimum (next week's if it delivers after Sunday, as planned)");
      expect(rentCreditLine(w, truck, either!) ?? "").toContain("goes first toward this week's lease minimum (next week's if it delivers after Sunday, as planned).");
    });
    w.loads.delete(either!.id);
    const next = fridayLoad(g, truck, [16, 17, 18], (l) => rentDueWeek(w, l, truck).next);
    expect(next).not.toBeNull();
    expect(Math.floor(canMake(w, truck, next!).unloadT! / day)).toBeGreaterThan(Math.floor(w.t / day));
    await withGame(g, () => {
      expect(rentWeekSaid(w, next!, truck)).toBe("next");
      const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "", id: next!.id })[0]!;
      expect(sheetCashOf(w, c, truck, row)!.terms).toContain("toward next week's lease minimum");
    });
    // One helper at the four places; none reads rentDueWeek's flag on its own.
    for (const f of ["sitsui.ts", "explain.ts"]) expect(src(f)).not.toContain("rentDueWeek(");
    expect(src("explain.ts").match(/rentWeekSaid\(w, l, t\)/g)).toHaveLength(2);
    expect(src("sitsui.ts").match(/rentWeekSaid\(w, (l|row\.l), truck\)/g)).toHaveLength(2);
  }, 120_000);

  it("the drafts", () => {
    expect(PENDING.cashMinimum("120", "either")).toBe("120 to the lessor toward this week's lease minimum (next week's if it delivers after Sunday, as planned)");
    expect(PENDING.cashMinimum("120", "next")).toBe(PENDING.cashMinimum("120", true));
    expect(PENDING.beRentCreditRow("340", "either")).toBe("Minus 340 FD of lease minimum you owe anyway (next week's if it delivers after Sunday, as planned)");
    expect(PENDING.lessorPastCredit("25%", "340", "either")).toBe("Minus the lessor's 25% of the whole load, past the 340 FD of lease minimum you owe anyway (next week's if it delivers after Sunday, as planned)");
    expect(PENDING.rentCreditSheet("25%", "300", "this")).toBe(PENDING.rentCreditSheet("25%", "300"));
  });
});

describe("C2: a bid that counts on another carrier's tender lapsing is left out of the card", () => {
  it("the engine bids on it off the board; the card neither counts nor names it, and the heading doesn't say it bids", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const other = w.companies.find((x) => x.id !== c.id && x.role === "carrier")!;
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 0.5, tenderedTo: other.id, tenderUntil: roundT(w, w.round + 1), contractId: 1 });
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const raw = dispatcherWouldBid(w, c, truck)!;
      expect(raw.bids.map((b) => [b.loadId, b.offBoard])).toEqual([[l.id, true]]);
      expect(wouldBidOf(w, c, truck)!.bids).toEqual([]);
      expect(boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).some((r) => r.l.id === l.id)).toBe(false);
      expect(sitFigure(w, truck) ?? "").not.toContain("As things stand");
      expect(wallLine(truck)).not.toContain("your dispatcher plans to bid at");
      expect(nextThree(w, c, truck).some((x) => x.row.l.id === l.id)).toBe(false);
    });
  }, 120_000);
});

describe("C3: the board hides a load held for a brokerage's answer; the wall says the engine's reason", () => {
  it("a held load is on neither board; the local-carriers wall only for a load held for local carriers", async () => {
    const { g, c, truck } = await sitting(0);
    const w = g.w;
    clearBoard(g);
    const broker = w.companies.find((x) => x.id !== c.id && x.role === "broker") ?? w.companies.find((x) => x.id !== c.id)!;
    const held = loadAt(g, truck, { hold: { brokerId: broker.id, until: w.t + 6 * 60, declinable: true } });
    c.localBanUntilDay = 1e9; // not local anywhere
    const local = loadAt(g, truck, { localUntilRound: w.round + 1 });
    await withGame(g, () => {
      const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" });
      expect(rows.some((r) => r.l.id === held.id)).toBe(false);
      expect(rows.find((r) => r.l.id === local.id)?.block).toBe(WALL.localFirst(localOpensWords(w, local))); // page batch P30, item 9
      // Asked for directly, the held load reads its own words, never the local-carriers wall.
      expect(blockReason(w, c, truck, held)).toBe(PENDING.wallNotOffered);
      held.hold = undefined;
      held.releasedBy = [c.id];
      expect(blockReason(w, c, truck, held)).toBe(FIXES.releasedByYou);
    });
    expect(src("ui", "panels", "Loads.tsx")).toContain("if (l.hold) continue;");
    expect(src("board.ts")).toContain("if (l.hold) continue;");
    // The brokerage's own list of what it holds reads the loads itself, not the board's rows.
    expect(src("ui", "panels", "Brokerage.tsx")).toContain("held: open.filter((l) => l.hold?.brokerId === c.id)");
    expect(src("ui", "panels", "Brokerage.tsx")).not.toContain("boardRows(");
  }, 120_000);
});

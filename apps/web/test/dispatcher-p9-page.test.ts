import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ComponentChildren, VNode } from "preact";
import { bookNowFirstOn, dayOf, placeLegMiles, placeOfHub, reachLimit, readyAheadDaysOf, roundT, whySits, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, rateShown, type BoardRow } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { fdFull, hoursLabel, pct, profitNotRed, profitSigned, roundsToZero, TRAILER_NAME } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { hubWithState, nextTakes, nextThree, placeWithState, readyWait, type NextCard } from "../src/limitsui.js";
import { checkIdleAlerts, idleTitle, stuckTrucks, wallTrucks } from "../src/logic.js";
import {
  cardRoundHH,
  confirmOf,
  confirmWords,
  heldOf,
  laterLoads,
  laterNamed,
  nextHeldLine,
  pickLater,
  reachIdleLine,
  reachSheetLine,
  redLaneLine,
  sheetCashOf,
  sitFigure,
  sitWays,
  tapWay,
  waySig,
  type SitWay,
} from "../src/sitsui.js";
import { feed, S, todaysTicker } from "../src/state.js";
import { emptyLine, NextLoadCard } from "../src/ui/LimitsUI.js";
import { ProfitChip } from "../src/ui/ProfitChip.js";
import { wayGo } from "../src/ui/SitsUI.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P9 of the dispatcher's set, after the first-time player's pass on the shipped build (2026-12-09), all about a
 * truck with no load and the load it takes next: 1 the idle card names the load ready later, with its Book now first;
 * 2 a second tap before a way out that books a load or runs the truck empty; 3 the Next load card says what the lease
 * holds toward the owner's own truck; 4 "takes about" in place of the rate a day; 5 the reach line gives the rate; 6 Today
 * says an idle truck once; 7 a profit that rounds to nothing. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
/** The live set's reach: five times the owner's figure at most, never past 800 mi, one more of it a day. */
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_949): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P9 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
/** The page's state on the test world, with a browser's timer and media query (toasts and the card read them). */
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
    S.openLoad = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** A truck sitting with the limits on, its floor at break-even, the region anywhere and its empty miles at `emptyMi`. */
async function sitting(emptyMi = 180): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region").map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: emptyMi } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: 0 }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** A load at the truck's own town to a neighbouring market, open, at these figures. */
function loadAt(g: TestGame, truck: Truck, x: Partial<Load>, nth = 0): Load {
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
/**
 * A load ready later: at `hh` on the day after the next round's and the days dispatcher.limits.readyAheadDays reads ahead
 * (page batch P19, item 2: an idle truck reads the loads ready by the end of those days as the round's).
 */
const tomorrow = (g: TestGame, hh = 18): number => {
  const day = g.w.cfg.time.gameMinutesPerDay;
  return (dayOf(roundT(g.w, g.w.round + 1), g.w.cfg) + 1 + (g.w.cfg.dispatcher.limits.readyAheadDays ?? 0)) * day + hh * 60;
};
/** The truck's board row for a load as the truck card's Next load reads it (the hand reach). */
const handRow = (g: TestGame, c: Company, truck: Truck, l: Load): BoardRow | undefined => boardRows(g.w, c, truck, { dest: "any", maxDh: 10_000, query: "", id: l.id })[0];
/** A VNode's text, its children's strings in order, without rendering (a component's own children are read as given). */
function textOf(x: ComponentChildren): string {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(textOf).join("");
  const v = x as VNode<{ children?: ComponentChildren }>;
  return textOf(v.props?.children);
}

describe("1: the idle card names the load ready later, with its Book now first", () => {
  it("one load: named with its empty miles, ready time and the Next load card's profit; Book now first, above the run", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const readyT = tomorrow(g);
    const l = loadAt(g, truck, { readyT });
    await withGame(g, () => {
      const why = whySits(w, truck);
      expect(why.limit).toBe("nothing");
      expect(why.later).toEqual({ count: 1, readyT });
      // The page's reading is the engine's count: the load is in reach, ready later, and one the dispatcher would take.
      const loads = laterLoads(w, c, truck)!;
      expect(loads.map((x) => x.id)).toEqual([l.id]);
      const named = laterNamed(w, c, truck)!;
      expect(named.row.l.id).toBe(l.id);
      expect(named.more).toBe(0);
      expect(named.book).toBe(true);
      expect(named.row.dh).toBeLessThanOrEqual(reachLimit(w, c, truck)!.currentMi + 0.5);
      // One figure: the truck card's Next load gives the same profit and Book now for the load at this minute.
      const card = nextThree(w, c, truck).find((x) => x.row.l.id === l.id)!;
      expect(card).toBeDefined();
      expect(card.netFd).toBe(named.row.profitBook);
      expect(card.readyT).toBe(readyT);
      const trailer = TRAILER_NAME[truck.trailer].toLowerCase();
      const mi = fdFull(reachLimit(w, c, truck)!.currentMi);
      const line = sitFigure(w, truck);
      expect(line).toBe(PENDING.sitNothingLaterNamed(trailer, mi, cardRoundHH(w, c, truck), placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), fdFull(Math.round(card.row.dh)), whenAt(w, readyT), profitSigned(card.netFd), 0, true, readyAheadDaysOf(w, c), readyWait(w, truck, l)?.wait ?? null, bookNowFirstOn(w, c)));
      expect(line).toContain(`${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}, ${fdFull(Math.round(card.row.dh))} mi away, is ready ${whenAt(w, readyT)}: profit ${profitSigned(card.netFd)}.`);
      // Page batch P12, item 6: leaving it is a bid only if no one has booked it first.
      // Page batch P20, item 6: the named line cut to six lines, with the wait for a Book it and Book now first's verb.
      const wait = readyWait(w, truck, l)?.wait ?? null;
      expect(line).toContain(`Book it to hold it${wait ? ` (a wait of about ${wait})` : ""}, or leave it and your dispatcher ${bookNowFirstOn(w, c) ? "tries for" : "bids on"} it from the day before.`);
      // Book now first, named as the Next load card names its Book now; any run after it.
      const ways = sitWays(w, c, truck);
      const first = ways[0] as Extract<SitWay, { kind: "book" }>;
      expect(first.kind).toBe("book");
      expect(first.row.l.id).toBe(l.id);
      // Page batch P12, item 5: the button speaks in profit (and your pay where the owner drives).
      expect(first.label).toBe(PENDING.sitBookShort(profitSigned(card.netFd), card.payFd === null ? null : fdFull(card.payFd)));
      expect(first.profitFd).toBe(card.netFd);
      const run = ways.findIndex((x) => x.kind === "run");
      if (run >= 0) expect(run).toBeGreaterThan(0);
    });
  }, 120_000);

  it("several: the one with the most profit, and the others in the line's own words", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const readyT = tomorrow(g);
    const low = loadAt(g, truck, { readyT, bookNow: 12, ceiling: 14 });
    const high = loadAt(g, truck, { readyT: readyT + 60, bookNow: 29 });
    await withGame(g, () => {
      expect(whySits(w, truck).later?.count).toBe(2);
      const named = laterNamed(w, c, truck)!;
      expect(named.row.l.id).toBe(high.id);
      expect(named.more).toBe(1);
      expect(named.row.profitBook).toBeGreaterThan(handRow(g, c, truck, low)!.profitBook);
      const line = sitFigure(w, truck)!;
      // Page batch P20, item 6: the named line cut to six lines, with the wait for a Book it and Book now first's verb.
      expect(line).toContain(" 1 more later.");
      expect(line).toContain(`your dispatcher ${bookNowFirstOn(w, c) ? "tries for" : "bids on"} each from the day before.`);
      expect(line).toContain(`is ready ${whenAt(w, high.readyT!)}: profit ${profitSigned(named.row.profitBook)}.`);
    });
    expect(PENDING.sitNothingLaterNamed("dry van", "188", "18:00", "Thornton, CO", "Baton Rouge, LA", "12", "Tue 06:00", "+2,002", 0, true)).toBe(
      "Nothing within 188 mi to bid on at 18:00. Thornton, CO → Baton Rouge, LA, 12 mi away, is ready Tue 06:00: profit +2,002. Book it to hold it, or leave it and your dispatcher bids on it then.",
    );
    expect(PENDING.sitNothingLaterNamed("dry van", "188", "18:00", "Thornton, CO", "Baton Rouge, LA", "12", "Tue 06:00", "+2,002", 2, true)).toContain(
      "profit +2,002. 2 more later. Book it to hold it, or leave it and your dispatcher bids on each from the day it's ready.",
    );
  }, 120_000);

  it("no Book now on offer: the line still names it and when it is ready, with no button", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const readyT = tomorrow(g);
    // Book now under the truck's costs: never a Book now at a loss.
    const l = loadAt(g, truck, { readyT, bookNow: 0.5 });
    await withGame(g, () => {
      const named = laterNamed(w, c, truck)!;
      expect(named.row.l.id).toBe(l.id);
      expect(named.row.profitBook).toBeLessThan(0);
      expect(named.book).toBe(false);
      const line = sitFigure(w, truck)!;
      // The producer's amendment: a red Book now is said as that, not as a "profit" beside "your dispatcher bids on it".
      // Page batch P20, item 6: the named line cut to six lines, with the wait for a Book it and Book now first's verb.
      expect(line).toContain(`is ready ${whenAt(w, readyT)}. Book now would be ${profitSigned(named.row.profitBook).slice(1)} in the red. Your dispatcher ${bookNowFirstOn(w, c) ? "tries for" : "bids on"} it from the day before.`);
      expect(line).not.toContain("profit −");
      expect(line).not.toContain("Book it now");
      expect(sitWays(w, c, truck).some((x) => x.kind === "book")).toBe(false);
    });
    expect(PENDING.sitNothingLaterNamed("dry van", "188", "18:00", "A, CO", "B, LA", "12", "Tue 06:00", "−40", 0, false)).toBe(
      "Nothing within 188 mi to bid on at 18:00. A, CO → B, LA, 12 mi away, is ready Tue 06:00. Book now would be 40 in the red. Your dispatcher bids on it then.",
    );
    // Not red, and no Book now on offer for another reason: the profit as before.
    expect(PENDING.sitNothingLaterNamed("dry van", "188", "18:00", "A, CO", "B, LA", "12", "Tue 06:00", "+40", 1, false)).toBe(
      "Nothing within 188 mi to bid on at 18:00. A, CO → B, LA, 12 mi away, is ready Tue 06:00: profit +40. 1 more later. Your dispatcher bids on each from the day it's ready.",
    );
  }, 120_000);

  it("when the page can't tell which loads the count counts, it names none and the line is as before", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { readyT: tomorrow(g) });
    const rows = boardRows(w, c, truck, { dest: "any", maxDh: 10_000, query: "" });
    // The guard: the page's reading must give the engine's count, else no load is named.
    expect(pickLater(1, [l], rows)?.row.l.id).toBe(l.id);
    expect(pickLater(2, [l], rows)).toBeNull();
    expect(pickLater(1, [l], [])).toBeNull();
    expect(pickLater(0, [], rows)).toBeNull();
    // sitFigure keeps the old line when laterNamed gives none.
    expect(src("sitsui.ts")).toContain("const named = why.later ? laterNamed(w, c, t, roundAt) : null;");
    expect(src("sitsui.ts")).toContain("if (why.later) return PENDING.sitNothingLater(");
    expect(src("sitsui.ts")).toContain("const pick = loads ? pickLater(why.later.count, loads,");
  }, 120_000);
});

describe("2: a second tap before a way out that books a load or runs the truck empty", () => {
  it("Book now: one tap changes nothing; the second books; Cancel, another truck and a moved figure go back to the first step", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { readyT: tomorrow(g) });
    await withGame(g, () => {
      const ways = sitWays(w, c, truck);
      const book = ways[0]!;
      expect(book.kind).toBe("book");
      // The first tap opens the confirm and does nothing else.
      const before = JSON.stringify({ status: l.status, carrier: l.carrierId, next: truck.nextLoadId ?? null, load: truck.loadId, t: truck.status });
      const tap = tapWay(w, truck, book);
      expect(tap.go).toBe(false);
      expect(tap.open).not.toBeNull();
      expect(JSON.stringify({ status: l.status, carrier: l.carrierId, next: truck.nextLoadId ?? null, load: truck.loadId, t: truck.status })).toBe(before);
      // The confirm shows the figures the button showed.
      const live = confirmOf(w, truck, ways, tap.open)!;
      // Page batch P11, item 1: the row names the empty miles to the pickup too, and its action is "Book it".
      // Page batch P12, item 5: a load ready later says the truck waits for it (here: its pickup is where it stands).
      const bw = book as Extract<SitWay, { kind: "book" }>;
      expect(live.ask).toBe(PENDING.sitConfirmBook(placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), fdFull(bw.row.dh), profitSigned(bw.profitFd), null, PENDING.sitConfirmWait(bw.row.dh < 1, whenAt(w, l.readyT!))));
      expect(live.go).toBe("Book it");
      // Cancel (no confirm open), another truck, a round passing: the first step.
      expect(confirmOf(w, truck, ways, null)).toBeNull();
      expect(confirmOf(w, { ...truck, id: truck.id + 1_000 }, ways, tap.open)).toBeNull();
      const r0 = w.round;
      w.round = r0 + 1;
      expect(confirmOf(w, truck, ways, tap.open)).toBeNull();
      w.round = r0;
      expect(confirmOf(w, truck, ways, tap.open)).not.toBeNull();
      // A figure under it moves (Book now, so its profit): the first step.
      const bn = l.bookNow;
      l.bookNow = bn - 2;
      w.t += 1; // a fresh minute for the page's memo
      const moved = sitWays(w, c, truck);
      expect(waySig(w, moved[0]!)).not.toBe(tap.open!.sig);
      expect(confirmOf(w, truck, moved, tap.open)).toBeNull();
      l.bookNow = bn;
      w.t += 1;
      // The second tap does what the one tap did: the load is the truck's.
      const again = sitWays(w, c, truck);
      const open = tapWay(w, truck, again[0]!).open;
      const go = confirmOf(w, truck, again, open)!;
      wayGo(truck, go.way);
      expect(l.status).not.toBe("open");
      expect(l.carrierId).toBe(c.id);
    });
  }, 120_000);

  it("the run: its confirm gives the button's miles and cash; Bid by hand and an order change stay one tap", async () => {
    const { g, truck } = await sitting();
    const w = g.w;
    const run: SitWay = { kind: "run", exit: { hub: 3, home: false, runFd: 596, cash: true, mi: "708", fd: "596", time: "2 days driving", pays: 5 }, label: "Run empty to El Paso, TX", facts: "708 mi · about 596 FD from cash", note: null };
    const home: SitWay = { ...run, exit: { ...(run as Extract<SitWay, { kind: "run" }>).exit, home: true, mi: "1,021", fd: "917" } } as SitWay;
    await withGame(g, () => {
      const t = tapWay(w, truck, run);
      expect(t.go).toBe(false);
      // Page batch P11, item 1: a run to another town names the town, as the button did.
      const to = `Send it to ${hubWithState(w, 3)}? 708 mi empty · about 596 FD from cash`;
      expect(confirmWords(w, run)).toEqual({ ask: to, go: "Run empty" });
      expect(confirmWords(w, home)).toEqual({ ask: "Run it home, then keep working? 1,021 mi empty · about 917 FD from cash", go: "Run home" });
      expect(confirmOf(w, truck, [run], t.open)?.ask).toBe(to);
      // A cost that moves: the first step.
      const dearer = { ...run, facts: "708 mi · about 640 FD from cash", exit: { ...(run as Extract<SitWay, { kind: "run" }>).exit, fd: "640" } } as SitWay;
      expect(confirmOf(w, truck, [dearer], t.open)).toBeNull();
      // One tap: the bid sheet, an order change; a tap on either closes an open confirm.
      const bid: SitWay = { kind: "bid", loadId: 1, label: "Bid by hand on A → B", rate: null, note: null };
      const order: SitWay = { kind: "order", change: "floor", orders: [], label: "Set floor", done: "done", note: PENDING.sitOrderNote };
      expect(tapWay(w, truck, bid)).toEqual({ open: null, go: true });
      expect(tapWay(w, truck, order)).toEqual({ open: null, go: true });
    });
    expect(PENDING.sitConfirmBook("Thornton, CO", "Baton Rouge, LA", "32", "+2,002")).toBe("Book it? Thornton, CO → Baton Rouge, LA · 32 mi empty · profit +2,002");
    expect(PENDING.sitConfirmCancel).toBe("Cancel");
    // The card: every way's tap goes through tapWay; the action button only does it; Escape cancels; one confirm at a time.
    const ui = src("ui", "SitsUI.tsx");
    expect(ui.match(/onClick=\{\(ev\) => tap\(x, ev\)\}/g)?.length).toBe(4);
    // Page batch P10, item 1: the one confirm open is the page's (S.tapConfirm), shared with the truck card's home buttons.
    expect(ui).toContain("const open = S.tapConfirm;");
    expect(ui).toContain('if (ev.key !== "Escape") return;');
    expect(ui).toContain("class=\"btn primary sitconfirmgo\"");
    expect(ui).toContain("wayGo(t, live!.way, ev);");
    // Page batch P10, item 1: the row's rules hold wherever a second tap sits, the idle card's ways among them.
    expect(src("page.html")).toContain(".sitconfirm .row .btn { width: auto; flex: 1 1 0; min-height: 40px; }");
  }, 120_000);
});

describe("3: the Next load card says what the lease holds toward the owner's own truck", () => {
  it("the load sheet's figure and its share; no line when nothing is held", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, {});
    expect(truck.lease).not.toBe("owned");
    truck.depositDueFd = Math.max(truck.depositDueFd ?? 0, (truck.depositFd ?? 0) + 50_000);
    await withGame(g, () => {
      const card = nextThree(w, c, truck).find((x) => x.row.l.id === l.id)!;
      const row = card.row;
      const held = heldOf(row);
      expect(held).toBeGreaterThan(0);
      const gross = l.bookNow * l.miles;
      expect(nextHeldLine(w, row)).toBe(PENDING.nextCardHeld(fdFull(held), pct(held / gross)));
      // The figure is the one the load sheet's cash line takes off.
      expect(sheetCashOf(w, c, truck, row)!.terms).toContain(PENDING.cashHeld(fdFull(held)));
      expect(textOf(NextLoadCard({ t: truck, x: card }))).toContain(PENDING.nextCardHeld(fdFull(held), pct(held / gross)));
      // Nothing held: no line.
      truck.depositFd = truck.depositDueFd;
      w.t += 1;
      const none = nextThree(w, c, truck).find((x) => x.row.l.id === l.id)!;
      expect(heldOf(none.row)).toBe(0);
      expect(nextHeldLine(w, none.row)).toBeNull();
      expect(textOf(NextLoadCard({ t: truck, x: none }))).not.toContain("held toward your own truck");
    });
    expect(PENDING.nextCardHeld("877", "30%")).toBe("877 of what it pays (30%) is held toward your own truck. It's still yours (see Money).");
  }, 120_000);
});

describe("4: \"takes about\" in place of the rate a day", () => {
  it("the time is the span the rate was worked out over, under a day and over a day", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    await withGame(g, () => {
      const cards = nextThree(w, c, truck);
      expect(cards.length).toBeGreaterThan(0);
      for (const x of cards) {
        // The rank's own span: profit a day times the days is the profit, and the line gives those days.
        expect(x.perDayFd * x.days).toBeCloseTo(x.netFd, 6);
        expect(nextTakes(x)).toBe(hoursLabel(Math.max(1, Math.round(x.days * 24))));
        expect(textOf(NextLoadCard({ t: truck, x }))).toContain(PENDING.nextCardNet(profitSigned(x.netFd), nextTakes(x)));
        expect(textOf(NextLoadCard({ t: truck, x }))).not.toMatch(/\d a day/);
      }
    });
    const at = (hours: number) => nextTakes({ days: hours / 24 } as NextCard);
    expect(at(6.8)).toBe("7 h");
    expect(at(3 * 24 + 3.2)).toBe("3 d 3 h");
    expect(at(0.4)).toBe("1 h");
    expect(PENDING.nextCardNet("+1,376", at(7))).toBe("Profit +1,376 · takes about 7 h");
    expect(PENDING.nextCardNet("+1,780", at(75))).toBe("Profit +1,780 · takes about 3 d 3 h");
    // The sort and its heading are as they were.
    expect(src("limitsui.ts")).toContain("perDayFd: row.profitBook / days");
    expect(src("limitsui.ts")).toContain("const byDay = [...cards].sort((a, b) => b.perDayFd - a.perDayFd || a.row.l.id - b.row.l.id);");
    expect(PENDING.nextPick.best).toBe("Most profit per day");
  });
});

describe("5: the reach line gives the rate", () => {
  it("at 180 mi: under a day, past a day and at the cap, every figure from the rules; the same rule on the form, the sheet and the guide", async () => {
    const { g, c, truck } = await sitting(180);
    const w = g.w;
    const idle = (hours: number) => {
      truck.sitSinceT = undefined;
      truck.idleSinceT = w.t - hours * 60;
    };
    await withGame(g, () => {
      expect(truck.status).toBe("idle");
      idle(2);
      expect(reachIdleLine(w, c, truck)).toBe("Looking 180 mi out for a load, in your dispatcher's rules. Once the truck has had no load for 24 hours, it looks 180 mi farther each day, a little every hour, up to 800 mi.");
      idle(25);
      expect(reachLimit(w, c, truck)!.currentMi).toBeCloseTo(187.5, 6);
      expect(reachIdleLine(w, c, truck)).toBe("Looking 188 mi out for a load. That's the 180 mi in your dispatcher's rules, plus 180 mi for each day with no load after the first, added by the hour, up to 800 mi.");
      idle(24 * 5);
      expect(reachIdleLine(w, c, truck)).toBe("Looking 800 mi out for a load. That's the 180 mi in your dispatcher's rules, widened as far as it goes.");
      // The form, the switch-on sheet and the guide's table: the same rule.
      expect(reachSheetLine(w)).toBe("After a day idle, your dispatcher adds this distance again each day, a little every hour, up to 5 times this distance, never past 800 mi, and only inside your home region. If you set 800 mi, it stays at 800.");
      expect(emptyLine(w, c)).toBe("It sends a truck up to 180 mi empty to a pickup. Once the truck has gone a day without a load, that grows by 180 mi a day, a little every hour, up to 800 mi. You can change the 180 in the dispatcher's form.");
      const guide = guidePages(w.cfg).map((p) => p.html).join("\n");
      expect(guide).toContain("Once a truck has had no load for a day, your dispatcher adds your figure again each day, a little every hour, up to 5 times your figure and never past 800 mi.");
      // The figures are read from the rules: half the figure a day.
      withLimits(g, { reach: { ...REACH, perDay: 0.5 } });
      idle(2);
      expect(reachIdleLine(w, c, truck)).toBe("Looking 180 mi out for a load, in your dispatcher's rules. Once the truck has had no load for 24 hours, it looks 90 mi farther each day, a little every hour, up to 800 mi.");
      idle(48);
      expect(reachIdleLine(w, c, truck)).toBe("Looking 270 mi out for a load. That's the 180 mi in your dispatcher's rules, plus 90 mi for each day with no load after the first, added by the hour, up to 800 mi.");
      expect(reachSheetLine(w)).toContain("After a day idle, your dispatcher adds half this distance again each day, a little every hour, up to 5 times this distance");
      expect(emptyLine(w, c)).toContain("Once the truck has gone a day without a load, that grows by 90 mi a day, a little every hour, up to 800 mi.");
      expect(guidePages(w.cfg).map((p) => p.html).join("\n")).toContain("your dispatcher adds half your figure again each day, a little every hour, up to 5 times your figure");
    });
    // The truck card's line for a pickup past the owner's miles says the same rule, in words.
    expect(PENDING.wonPastYoursCard("359", "180", null)).toBe("It's 359 mi empty to this pickup, past your 180 mi. Your dispatcher looks farther by the hour after a truck's first day with no load.");
  }, 120_000);
});

describe("6: Today says an idle truck once", () => {
  it("a truck with its own card on the tab: no Today line, and the card's title is the one line; a truck with no card keeps its Today line", async () => {
    const { g, truck } = await sitting();
    const w = g.w;
    await withGame(g, () => {
      truck.sitSinceT = undefined;
      truck.idleSinceT = w.t - 25 * 60;
      truck.idleRounds = 2;
      const key = `idle:${truck.id}`;
      // An old line under the key (written before this batch) goes too.
      feed(g as never).ticker.unshift({ text: "Truck 1 idle at somewhere", cls: "bad", key, t: w.t });
      checkIdleAlerts();
      const card = wallTrucks().some((x) => x.id === truck.id) || stuckTrucks().some((x) => x.id === truck.id);
      expect(card).toBe(true);
      const today = todaysTicker(g as never).filter((x) => /no load for/.test(x.text) || x.key === key);
      expect(today).toEqual([]);
      expect(idleTitle(truck)).toMatch(/^Truck \d+ at .+: no load for 1 d 1 h$/);
      // No driver, so no card of its own: Today keeps the line.
      const d = truck.driverId;
      truck.driverId = 0;
      checkIdleAlerts();
      expect(todaysTicker(g as never).filter((x) => x.key === key).length).toBe(1);
      truck.driverId = d;
      checkIdleAlerts();
      expect(todaysTicker(g as never).some((x) => x.key === key)).toBe(false);
    });
    expect(src("logic.tsx")).toContain("if (limits && hasOwnCard(t)) {");
  }, 120_000);
});

describe("7: a profit that rounds to nothing", () => {
  it("−0.3 and +0.3 read 0 with no sign, take neither red line, and the chip draws no zero red", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, {});
    const row0 = handRow(g, c, truck, l)!;
    for (const x of [-0.3, 0.3, -0.49]) {
      expect(roundsToZero(x)).toBe(true);
      expect(profitSigned(x)).toBe("0");
      expect(profitNotRed(x)).toBe(true);
    }
    expect(profitSigned(-0.6)).toBe("−1");
    expect(profitSigned(1_376.2)).toBe("+1,376");
    expect(profitNotRed(-0.6)).toBe(false);
    for (const profitBook of [-0.3, 0.3]) {
      for (const draw of [392, 0]) {
        const r = { ...row0, profitBook, draw };
        const line = redLaneLine(w, r, "2.59");
        expect(line).toBe(PENDING.laneUnderBreakEvenZero("2.59", row0.be.toFixed(2), rateShown(l, l.bookNow), draw > 0));
        expect(line).not.toMatch(/\bred\b|green|loses|ahead/);
        expect(line).not.toBe(PENDING.laneUnderBreakEven("2.59", row0.be.toFixed(2)));
      }
      // The chip: "0", drawn as a profit of 0 or more.
      const chip = ProfitChip({ p: { profit: profitBook, cash: profitBook, held: 0 } }) as VNode<{ class: string; children: ComponentChildren }>;
      expect(chip.props.class).toContain("good");
      expect(chip.props.class).not.toContain("bad");
      expect(textOf(chip)).toBe("0");
    }
    const red = ProfitChip({ p: { profit: -0.6, cash: -0.6, held: 0 } }) as VNode<{ class: string }>;
    expect(red.props.class).toContain("bad");
    expect(textOf(red)).toBe("−1");
    expect(PENDING.laneUnderBreakEvenZero("2.59", "3.14", "3.14", true)).toBe("Bids here clear near 2.59, under your break-even of 3.14. Book now at 3.14 just about covers its costs and your pay, for a profit of 0.");
    expect(PENDING.laneUnderBreakEvenZero("2.59", "3.14", "3.14", false)).toBe("Bids here clear near 2.59, under your break-even of 3.14. Book now at 3.14 just about covers its costs, for a profit of 0.");
    // The Next load card and the idle card's Book now read the same "0".
    await withGame(g, () => {
      const x = nextThree(w, c, truck).find((y) => y.row.l.id === l.id)!;
      expect(textOf(NextLoadCard({ t: truck, x: { ...x, netFd: 0.3 } }))).toContain("Profit 0 · takes about");
    });
    // The load sheet: its row, its Book now button and its line under the bid box.
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("const bookUp = profitNotRed(r.profitBook);");
    expect(board).toContain('const signed = (x: number) => (roundsToZero(x) ? "0" : `${x >= 0 ? "+" : "−"}${money(x)}`);');
    expect(board).toContain("const laneLine = bookUp && !roundsToZero(r.profitBook) ? PENDING.laneUnderBreakEvenBook(");
    expect(src("ui", "SitsUI.tsx")).toContain("profitSigned(x.profitFd)");
  }, 120_000);
});

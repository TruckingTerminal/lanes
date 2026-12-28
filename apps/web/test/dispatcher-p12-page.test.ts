import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dayOf, placeLegMiles, placeOfHub, reachLimit, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, rateShown, type BoardRow } from "../src/board.js";
import { MONTH } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { DH_CAP_LIMITS, formOf, ordersFrom } from "../src/dispatcherform.js";
import { fdFull, profitSigned, TRAILER_NAME } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { operationsPages } from "../src/guide/operations.js";
import { hubWithState, placeWithState, wouldBidOf } from "../src/limitsui.js";
import { costChipWord } from "../src/moneymotion.js";
import {
  asidesFd,
  askStands,
  bookAsk,
  bookFacts,
  bookRedLine,
  heldOf,
  leaseLine,
  nextBookTap,
  reachIdleLine,
  reachSheetLine,
  redLaneLine,
  rowYourPay,
  satLooksLine,
  satRentLine,
  setAsides,
  sheetCashOf,
  sitFigure,
  tapAsk,
  weekClosesAt,
  wholeAsides,
} from "../src/sitsui.js";
import { act, S } from "../src/state.js";
import { emptyLine, noRunLine } from "../src/ui/LimitsUI.js";
import { savedToast, typedNum } from "../src/ui/panels/Dispatcher.js";
import { setTapConfirm } from "../src/ui/SitsUI.js";
import { reloadWhere, stepText, walkSteps } from "../src/walkthrough.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P12 of the dispatcher's set (2026-12-10): 1 the load sheet's Book now asks once; 2 "Send to" fits a phone; 3 a
 * red load's sheet gives one answer; 4 a typed 0 in the empty miles is 0; 5 the idle card's Book now speaks in profit; 6 the
 * "leave it" clause; 7 the dispatcher's bid beside Book now; 8 the pay card's lead line; 9 Julia's four changes; 10 the lease
 * minimum's close and the idle fuel chip. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");
const count = (s: string, x: string): number => s.split(x).length - 1;

async function game(seed = 5_353): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P12 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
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
    S.delivered = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};
/** The dispatcher on, inside the limits, its floor at break-even, the region anywhere and its empty miles at `emptyMi`. */
async function sitting(seed?: number, emptyMi = 180): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region").map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: emptyMi } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: 0 }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
/** A load from `hub` to a neighbouring market, open, at these figures. */
function loadFrom(g: TestGame, truck: Truck, hub: number, x: Partial<Load>, nth = 0): Load {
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
/** What changes in the world when a button does its work: the company's trucks, the loads it holds and its cash. */
const stateOf = (g: TestGame, c: Company): string => {
  const w = g.w;
  const trucks = (w.trucksByCompany.get(c.id) ?? []).map((t) => ({ id: t.id, status: t.status, hub: t.hub, load: t.loadId, next: t.nextLoadId ?? null }));
  const loads = [...w.loads.values()].filter((l) => l.carrierId === c.id).map((l) => ({ id: l.id, status: l.status, truck: l.truckId }));
  return JSON.stringify({ trucks, loads, cash: w.ledger.balance(`co:${c.id}`) });
};

describe("1: the load sheet's Book now asks once", () => {
  it("one tap changes nothing; Cancel and a moved figure go back; the second does what the one tap did (twin worlds)", async () => {
    const a = await sitting(5_454);
    const b = await sitting(5_454);
    for (const x of [a, b]) clearBoard(x.g);
    const la = loadFrom(a.g, a.truck, a.truck.hub, {});
    const lb = loadFrom(b.g, b.truck, b.truck.hub, {});
    // Before page batch P12: the sheet's one tap (the table's: the same action, Board.tsx's book() awaits the same order).
    await withGame(b.g, () => act({ type: "book_load", truckId: b.truck.id, loadId: lb.id }, "Booked. The truck is on its way"));
    await withGame(a.g, () => {
      const row = rowOf(a.g, a.c, a.truck, la);
      for (const where of ["sheet", "table"] as const) {
        const x = nextBookTap(a.g.w, row, a.truck, where);
        const before = stateOf(a.g, a.c);
        setTapConfirm(tapAsk(a.truck, x));
        expect(stateOf(a.g, a.c)).toBe(before);
        expect(askStands(S.tapConfirm, a.truck, x)).toBe(true);
        setTapConfirm(null);
        expect(askStands(S.tapConfirm, a.truck, x)).toBe(false);
        setTapConfirm(tapAsk(a.truck, x));
        a.g.w.round += 1;
        expect(askStands(S.tapConfirm, a.truck, nextBookTap(a.g.w, row, a.truck, where))).toBe(false);
        a.g.w.round -= 1;
        // A profit that moves: back to the first step too.
        expect(askStands(S.tapConfirm, a.truck, nextBookTap(a.g.w, { ...row, profitBook: row.profitBook - 50 }, a.truck, where))).toBe(false);
        expect(askStands(S.tapConfirm, a.truck, nextBookTap(a.g.w, row, a.truck, where))).toBe(true);
        setTapConfirm(null);
      }
      // Each button's row is its own: the sheet's never opens as the Next load card's or the table's.
      expect(nextBookTap(a.g.w, row, a.truck, "sheet").key).not.toBe(nextBookTap(a.g.w, row, a.truck, "next").key);
      expect(nextBookTap(a.g.w, row, a.truck, "sheet").key).not.toBe(nextBookTap(a.g.w, row, a.truck, "table").key);
      // The second tap: the one tap's action.
      act({ type: "book_load", truckId: a.truck.id, loadId: la.id }, "Booked. The truck is on its way");
    });
    expect(stateOf(a.g, a.c).replaceAll(`"id":${la.id}`, "L")).toBe(stateOf(b.g, b.c).replaceAll(`"id":${lb.id}`, "L"));
  }, 300_000);

  it("the sheet's own figures in the row; a red load's one sentence on every Book now row", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, {});
    const row = rowOf(g, c, truck, l);
    const from = placeWithState(w, l.originPlace);
    const to = placeWithState(w, l.destPlace);
    expect(nextBookTap(w, row, null, "sheet").ask).toBe(`Book it? ${from} → ${to} · ${fdFull(row.dh)} mi empty · profit ${profitSigned(row.profitBook)}`);
    expect(PENDING.sitConfirmBook("Columbus, OH", "Washington, DC", "12", "+370")).toBe("Book it? Columbus, OH → Washington, DC · 12 mi empty · profit +370");
    // Red at Book now, the owner driving: the sentence in place of the profit clause, from one function (bookRedLine).
    const red = { ...row, profitBook: -194, draw: 404 };
    // Page batch P13, item 1: in profit and cash, no "ahead"; without the truck the page has no cash figure, so the first part.
    const line = bookRedLine(w, red, null)!;
    expect(line).toBe("Book now puts you 194 in the red, counting your pay of 404 as a cost.");
    expect(bookAsk(w, red)).toBe(`Book it? ${from} → ${to} · ${fdFull(row.dh)} mi empty. Book now puts you 194 in the red, counting your pay of 404 as a cost.`);
    for (const where of ["next", "sheet", "table"] as const) expect(nextBookTap(w, red, null, where).ask).toBe(bookAsk(w, red));
    expect(PENDING.sitConfirmBook("Bedford, PA", "White Oak, OH", "141", "−194", PENDING.bookRed("194", "404", 210))).toBe("Book it? Bedford, PA → White Oak, OH · 141 mi empty. Red by 194 at Book now. With your pay of 404 you end about 210 ahead.");
    // The idle card's book way reads the same question (confirmWords → bookAsk).
    // Page batch P28, item 1: the action names the cut of an owner's days off where the booking makes one (bookGo).
    expect(src("sitsui.ts")).toContain("if (x.kind === \"book\") return { ask: bookAsk(w, { ...x.row, profitBook: x.profitFd }, t), go: bookGo(w, t) };");
    // Limits off: no money lines, the P11 clause.
    withLimits(g, { enabled: false });
    expect(bookRedLine(w, red, truck)).toBeNull();
    expect(bookAsk(w, red)).toBe(`Book it? ${from} → ${to} · ${fdFull(row.dh)} mi empty · Book now would be 194 in the red`);
  }, 120_000);

  it("where the row sits: the sheet's Book now and the table's; Bid stays one tap; a shut Book now opens none; the Truck tab at its top", () => {
    const board = src("ui", "panels", "Board.tsx");
    // Page batch P28, item 1: the row's action is the booking itself; the row says what it does to days off (one confirm).
    expect(board).toContain('<TwoTap key="book" t={truck} x={nextBookTap(w, r, truck, "sheet")} go={() => void book()}>');
    // The bid rail: Book now is the main button at its mark (or with no bid to make), the smaller one beside the bid otherwise.
    expect(board).toContain('<Btn primary={bookUp && mainBook} sm={!mainBook} class={mainBook ? "bidmain" : "bidother"} disabled={!!r.block || !crewed(truck)} onClick={tap} help="sheet.book"');
    // Page batch P20, item 10: the bid asks first too, in its own row, the one tap's action its go.
    expect(count(board, "<TwoTap")).toBe(2);
    expect(board).toContain('x={handBidTap(w, l, truck, liveBid ?? 0, "sheet")} go={() => void placeBid()}');
    const loads = src("ui", "panels", "Loads.tsx");
    // Page batch P13, item 1: with the hold and the block, as the board's row has them.
    expect(loads).toContain('nextBookTap(w, { l, dh: r.dh, profitBook: r.profitBook, draw: ownerDrawFd(w, truck, l.miles + r.dh), heldBook: leaseHold(w, truck, l.bookNow * l.miles), block: r.block }, truck, "table")');
    expect(loads).toContain('<Btn act="book_load" primary disabled={off} onClick={tap} help="sheet.book"');
    // Page batch P21: the table's bid asks first too, in its own row, the one tap's action its go.
    expect(count(loads, "<TwoTap")).toBe(2);
    expect(loads).toContain('x={handBidTap(w, l, truck, askRate ?? 0, "table")} go={() => placeBid()}');
    // After a sheet booking the shared scroll box goes back to its top.
    expect(board).toContain('setTab("fleet");\n    tabAtTop();');
    expect(board).toContain('document.querySelectorAll<HTMLElement>(".sheetbody, .panelbox")');
    // The row comes into view whole as it opens.
    const sits = src("ui", "SitsUI.tsx");
    expect(sits).toContain('.focus({ preventScroll: true });');
    expect(sits).toContain('row.scrollIntoView({ block: "nearest" });');
    expect(src("ui", "LimitsUI.tsx")).toContain("<TwoTap t={t} x={nextBookTap(w, x.row, t)} go={book}>");
  });
});

describe("2: \"Send to\" fits a phone", () => {
  it("the short option: town, miles, FD and count; the longest town name stays short", async () => {
    expect(PENDING.exitToShort("Columbus, OH", "109", "87", 2)).toBe("Columbus, OH · 109 mi · 87 FD · 2 loads pay");
    expect(PENDING.exitToShort("Columbus, OH", "109", "87", 1)).toBe("Columbus, OH · 109 mi · 87 FD · 1 load pays");
    // Page batch P13, item 9: "· 0 loads pay", the same form as the others.
    expect(PENDING.exitToShort("Columbus, OH", "109", "87", 0)).toBe("Columbus, OH · 109 mi · 87 FD · 0 loads pay");
    expect(PENDING.exitToShort("Columbus, OH", "109", "87", null)).toBe("Columbus, OH · 109 mi · 87 FD");
    const { g } = await game();
    const w = g.w;
    const longest = w.net.hubs.map((_, i) => hubWithState(w, i)).sort((a, b) => b.length - a.length)[0]!;
    // Three-figure miles and FD and a two-figure count (a run "Send to" lists is to a market near the truck): about the
    // width of a phone's select; the old option ran some 40 characters longer. A longer one is cut by the select's width
    // (page.html), never widening the card.
    const opt = PENDING.exitToShort(longest, "999", "999", 12);
    expect(opt.length, opt).toBeLessThanOrEqual(52);
    expect(PENDING.exitTo(longest, "999", "999", "2 days driving, arrives Wed 06:00", 12, true).length).toBeGreaterThan(opt.length + 30);
  }, 120_000);

  it("the select's class and the rules that hold it and the confirm row inside the card", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain('<select id={`send-${t.id}`} class="sendselect"');
    expect(fleet).toContain("{PENDING.exitToShort(hubWithState(w, x.i), x.run.mi, x.run.fd, x.pays)}");
    const page = src("page.html");
    const phone = page.slice(page.indexOf("@media (max-width: 899px)"));
    expect(page).toContain("select { max-width: 100%; }");
    expect(phone).toContain(".sendselect { flex: 1 1 100%; width: 100%; min-width: 0; }");
    expect(page).toContain(".overflow { min-width: 0; max-width: 100%; }");
    expect(page).toContain(".sitconfirm { min-width: 0; max-width: 100%; }");
    expect(page).toContain(".sitconfirm > p { overflow-wrap: anywhere; margin: 0; }");
    expect(page).toContain(".sitconfirm .row .btn { width: auto; flex: 1 1 0; min-height: 40px; }");
  });
});

describe("3: a red load's sheet gives one answer", () => {
  it("the five cases: under your pay, over it, as much as it, a hired driver, a loss that rounds to 0", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    // Page batch P13, item 1: the P12 forms ("ahead", "behind", "even") went; with no truck (no cash figure) the first part.
    const rr = (profitBook: number, draw: number) => ({ l: null as never, dh: 0, profitBook, draw });
    expect(bookRedLine(w, rr(-194, 404), null)).toBe("Book now puts you 194 in the red, counting your pay of 404 as a cost.");
    expect(bookRedLine(w, rr(-520, 404), null)).toBe("Book now puts you 520 in the red, counting your pay of 404 as a cost.");
    expect(bookRedLine(w, rr(-404, 404), null)).toBe("Book now puts you 404 in the red, counting your pay of 404 as a cost.");
    expect(bookRedLine(w, rr(-194, 0), null)).toBe("Book now puts you 194 in the red: the load pays less than it costs to run.");
    expect(bookRedLine(w, rr(-0.4, 404), null)).toBeNull();
    expect(bookRedLine(w, rr(12, 404), null)).toBeNull();
    expect(PENDING.bookRed("1,194", "2,404", 1_210)).toBe("Red by 1,194 at Book now. With your pay of 2,404 you end about 1,210 ahead.");
    // The fold's line keeps its bids part, without "ahead".
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, {});
    const row = rowOf(g, c, truck, l);
    const under = { ...row, profitBook: -194, draw: 404, be: 4.5 } as BoardRow;
    expect(rowYourPay(w, under)).toBe(404);
    expect(redLaneLine(w, under, "3.10")).toBe("Bids here clear near 3.10, under your break-even of 4.50, and Book now is in the red too.");
    expect(redLaneLine(w, under, "3.10")).not.toContain("ahead");
    // Over the pay, and a hired driver: the line as before.
    expect(redLaneLine(w, { ...under, profitBook: -520 } as BoardRow, "3.10")).toBe(PENDING.laneUnderBreakEven("3.10", "4.50"));
    expect(redLaneLine(w, { ...under, draw: 0 } as BoardRow, "3.10")).toBe(PENDING.laneUnderBreakEven("3.10", "4.50"));
    // The sheet draws it directly under its Profit at book-now row.
    const board = src("ui", "panels", "Board.tsx");
    const profitRow = board.indexOf("[LOAD.profitBook, <Fig");
    const redRow = board.indexOf('...(redLine ? ([["", <span class="small redbook">{redLine}</span>, true]]');
    expect(profitRow).toBeGreaterThan(0);
    expect(redRow).toBeGreaterThan(profitRow);
    expect(board.slice(profitRow, redRow).split("\n").length).toBe(2);
  }, 120_000);

  it("the cash line keeps its reason and drops \"Without them\" on a red load; the two figures differ by the set-asides", async () => {
    expect(PENDING.sheetCashUnderOnly("120", "60", "this", "+287")).toBe("Cash is under zero only because 120 is held toward your own truck (still yours) and 60 goes to this week's lease minimum (owed with or without a load). Without them it would be +287.");
    expect(PENDING.sheetCashUnderOnly("120", "60", "this", null)).toBe("Cash is under zero only because 120 is held toward your own truck (still yours) and 60 goes to this week's lease minimum (owed with or without a load).");
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, {});
    const row = rowOf(g, c, truck, l);
    // A truck of its own: no lease minimum in the cash, so the hold is the only term past the set-asides and your pay.
    truck.lease = "owned";
    const asides = asidesFd(wholeAsides(setAsides(w, c, truck, l, row.dh)));
    let saw = 0;
    // A row whose cash falls under zero only by the hold: red, no "Without" clause; its twin that pays keeps it.
    for (const profitBook of [-194, 194]) {
      const draw = Math.round(Math.max(row.draw, 404));
      const r = { ...row, profitBook, heldBook: 194 + asides + draw + 400, draw } as BoardRow;
      const cash = sheetCashOf(w, c, truck, r)!;
      // The cash without the hold is the profit, the set-asides and your pay (less any fee); the red line's "ahead" is the
      // profit and your pay: the two differ by the set-asides (less the fee).
      const without = cash.cash + heldOf(r);
      const ahead = Math.round(r.profitBook) + Math.round(r.draw);
      if (!/quick pay|factor/.test(cash.terms)) expect(without - ahead).toBe(asides);
      expect(cash.cash).toBeLessThan(0);
      if (cash.under) {
        saw++;
        expect(cash.under.startsWith("Cash is under zero only because"), cash.under).toBe(true);
        expect(cash.under.includes("Without"), String(profitBook)).toBe(profitBook > 0);
      }
    }
    expect(saw).toBe(2);
  }, 120_000);
});

describe("4: a typed 0 in the empty miles is 0", () => {
  it("the form: an empty field is the default, 0 is 0, the top and the least are held; the other fields", () => {
    const f = formOf(PLAYER_DISPATCHER_ORDERS, 180);
    const bid = (o: StandingOrder[]) => o.find((x) => x.kind === "bid") as Extract<StandingOrder, { kind: "bid" }>;
    const floor = (o: StandingOrder[]) => o.find((x) => x.kind === "floor") as Extract<StandingOrder, { kind: "floor" }>;
    const home = (o: StandingOrder[]) => o.find((x) => x.kind === "homeTime") as Extract<StandingOrder, { kind: "homeTime" }>;
    const save = (x: Partial<typeof f>) => ordersFrom({ ...f, ...x }, true, PLAYER_DISPATCHER_ORDERS, true, false, 180, DH_CAP_LIMITS);
    expect(bid(save({ dh: NaN })).maxDeadheadMi).toBe(180);
    expect(bid(save({ dh: 0 })).maxDeadheadMi).toBe(0);
    expect(bid(save({ dh: 120 })).maxDeadheadMi).toBe(120);
    expect(bid(save({ dh: 9_999 })).maxDeadheadMi).toBe(DH_CAP_LIMITS);
    expect(bid(save({ dh: -5 })).maxDeadheadMi).toBe(0);
    // The floor at 0 is break-even; empty, as before (0). The bid's percent the same.
    expect(floor(save({ floor: 0 })).breakEvenPlusPct).toBe(0);
    expect(floor(save({ floor: NaN })).breakEvenPlusPct).toBe(0);
    expect(floor(save({ floor: 5 })).breakEvenPlusPct).toBeCloseTo(0.05);
    expect(bid(save({ pct: NaN })).price.pct).toBe(0);
    // Days home: empty is 21, a typed 0 is held at its least, 1 (the old `|| 21` saved 0 as 21).
    expect(home(save({ homeAfter: NaN })).afterDays).toBe(21);
    expect(home(save({ homeAfter: 0 })).afterDays).toBe(1);
    expect(home(save({ homeAfter: 14 })).afterDays).toBe(14);
    // Book now's percent: 0 stays 0, empty 0.
    expect((save({ bn: true, bnPct: 0 }).find((x) => x.kind === "bookNow") as { breakEvenPlusPct: number }).breakEvenPlusPct).toBe(0);
    expect((save({ bn: true, bnPct: NaN }).find((x) => x.kind === "bookNow") as { breakEvenPlusPct: number }).breakEvenPlusPct).toBe(0);
    // The field's reading: empty is NaN, "0" is 0.
    expect(typedNum("")).toBeNaN();
    expect(typedNum("  ")).toBeNaN();
    expect(typedNum("0")).toBe(0);
    expect(typedNum(undefined)).toBeNaN();
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(form).toContain('dh: numOrEmpty("o-dh"),');
    expect(form).toContain('homeAfter: numOrEmpty("o-home-after"),');
    // No `||` turns an allowed 0 into a default in what Save writes.
    const code = src("dispatcherform.ts")
      .split("\n")
      .filter((x) => !/^\s*(\/\/|\*|\/\*)/.test(x))
      .join("\n");
    expect(code).not.toMatch(/f\.\w+ \|\|/);
    expect(code).not.toMatch(/\) \|\| 21/);
  });

  it("Save's toast says a figure the field held: the most, the least; else as before", () => {
    const orders = (mi: number): StandingOrder[] => [{ kind: "bid", maxDeadheadMi: mi, price: { mode: "clearsNear", pct: 0 } }];
    expect(savedToast(5_000, orders(800), 800)).toBe("Dispatcher saved. Empty miles saved as 800, the most allowed.");
    expect(savedToast(-5, orders(0), 800)).toBe("Dispatcher saved. Empty miles saved as 0, the least allowed.");
    expect(savedToast(0, orders(0), 800)).toBe("Dispatcher saved.");
    expect(savedToast(NaN, orders(180), 800)).toBe("Dispatcher saved.");
    expect(savedToast(240, orders(240), 800)).toBe("Dispatcher saved.");
  });

  it("the engine takes 0: no farther on the first day or any day; every reach line reads true at 0", async () => {
    const { g, c, truck } = await sitting(5_353, 0);
    const w = g.w;
    // world.ts invalidOrders took it (sitting's act would have failed); the figure kept is 0.
    expect((c.orders.find((o) => o.kind === "bid") as { maxDeadheadMi: number }).maxDeadheadMi).toBe(0);
    const day = w.cfg.time.gameMinutesPerDay;
    for (const days of [0, 1, 2, 5, 10]) {
      truck.idleSinceT = w.t - days * day;
      truck.idleRounds = days * 2;
      const lim = reachLimit(w, c, truck)!;
      expect(lim.ownerMi, String(days)).toBe(0);
      expect(lim.currentMi, String(days)).toBe(0);
    }
    await withGame(g, () => {
      expect(reachIdleLine(w, c, truck)).toBe("Looking only at loads that start at the truck's location. It doesn't look farther while it sits.");
      expect(satLooksLine(w, c, truck)).toBe("Your dispatcher looks only at loads that start at the truck's location.");
      expect(emptyLine(w, c)).toBe("It only takes loads that start at the truck's location. You can change that in the dispatcher's form.");
      expect(noRunLine(w, c, { regionMi: null, margin: 0, cheapOut: false })).toBe("If there's no load at the truck's location, the truck stays there until you move it or its driver heads home. Your dispatcher doesn't look any farther while it sits.");
    });
    expect(reachSheetLine(w, 0)).toBe("At 0, your dispatcher takes only loads that start at the truck's location, and it doesn't look farther while the truck sits.");
    expect(reachSheetLine(w, 180)).toBe(reachSheetLine(w));
    expect(PENDING.nextWontEmpty("12", "0")).toBe("Your dispatcher won't take it: it's 12 mi empty to the pickup, and it only takes loads that start at the truck's location.");
    expect(PENDING.nextWontEmpty("212", "180")).toBe("Your dispatcher won't take it: it's 212 mi empty to the pickup, past the 180 mi it looks out right now.");
    expect(PENDING.stuckPaysReach(1, "Denver", "0")).toBe("Truck 1 is idle at Denver. Nothing that starts where it is pays.");
    expect(PENDING.stuckBidsReach(1, "Denver", "0", "18:00")).toBe("Truck 1 is idle at Denver. Nothing that starts where it is pays at Book now. As things stand, your dispatcher bids at 18:00.");
    expect(PENDING.sitNothing("dry van", "0")).toBe("There's no dry van load your dispatcher would take today that starts at the truck's location.");
    expect(PENDING.sitNothingLater("dry van", "0", 1, "Wed 18:00", "06:00")).toBe("Right now, there's no dry van load that starts at the truck's location and that your dispatcher would bid on at 06:00. 1 load it would take is ready Wed 18:00. It bids on that one then, and on anything that turns up sooner.");
    expect(PENDING.sitNothingLaterNamed("dry van", "0", "06:00", "A", "B", "0", "Wed 18:00", "+470", 0, false)).toMatch(/^Nothing at the truck's location to bid on at 06:00\./);
    expect(PENDING.nextLoadsInstead("18:00", "anywhere", "break-even", "0", null)).toBe("Leave it, and your dispatcher bids at 18:00 on loads that end anywhere, at break-even or better, and only if they start at the truck's location.");
    expect(PENDING.limitsNoRun(null, "0")).toContain("doesn't look any farther while it sits");
    expect(PENDING.sitReach("50", "0")).toBe("Set empty miles to 50 (now 0)");
    // The other figures keep their words.
    expect(PENDING.sitNothing("dry van", "180")).toBe("There's no dry van load within 180 mi your dispatcher would take today.");
    expect(PENDING.satLooks("180")).toBe("Your dispatcher looks 180 mi out now.");
    expect(PENDING.limitsEmptyMi("180")).toBe("It sends a truck up to 180 mi empty to a pickup. You can change that in the dispatcher's form.");
    // The guide's row.
    const cfg = { ...GAME_RUN, dispatcher: { ...GAME_RUN.dispatcher, limits: { ...GAME_RUN.dispatcher.limits, ...ALL_ON } } } as typeof GAME_RUN;
    const html = operationsPages(cfg).find((p) => p.id === "orders")!.html;
    expect(html).toContain("At 0, it takes only loads that start at the truck's location, and it never looks farther.");
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain('reachSheetLine(w, typedNum(text("o-dh",');
  }, 120_000);
});

describe("5: the idle card's Book now speaks in profit", () => {
  it("the line under the button: miles, and the ready time only for a load ready later; the button and the confirm", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const now = loadFrom(g, truck, truck.hub, {});
    const later = loadFrom(g, truck, truck.hub, { readyT: w.t + 2 * w.cfg.time.gameMinutesPerDay }, 1);
    const rNow = rowOf(g, c, truck, now);
    const rLater = rowOf(g, c, truck, later);
    expect(bookFacts(w, c, truck, rNow)).toBe(`${fdFull(rNow.dh)} mi empty`);
    expect(bookFacts(w, c, truck, rLater)).toBe(`${fdFull(rLater.dh)} mi empty · ready ${whenAt(w, later.readyT!)}`);
    expect(bookFacts(w, c, truck, rLater)).not.toContain("cash");
    expect(PENDING.sitBookFactsReady("0", "Wed 18:00")).toBe("0 mi empty · ready Wed 18:00");
    expect(PENDING.sitBookShort("+470", "189")).toBe("Book now · profit +470 · your pay 189");
    expect(PENDING.sitBookShort("+470", null)).toBe("Book now · profit +470");
    expect(PENDING.sitConfirmBook("White Oak, OH", "Pittsburgh, PA", "0", "+470", null, PENDING.sitConfirmWait(true, "Wed 18:00"))).toBe("Book it? White Oak, OH → Pittsburgh, PA · 0 mi empty · profit +470. The truck waits here until Wed 18:00.");
    expect(PENDING.sitConfirmWait(false, "Wed 18:00")).toBe("The truck waits at the pickup until Wed 18:00.");
    // Ready now: no wait clause (the plan loads on arrival).
    expect(bookAsk(w, rNow, truck)).toBe(`Book it? ${placeWithState(w, now.originPlace)} → ${placeWithState(w, now.destPlace)} · ${fdFull(rNow.dh)} mi empty · profit ${profitSigned(rNow.profitBook)}`);
    const sits = src("sitsui.ts");
    expect(sits).toContain("label: PENDING.sitBookShort(profitSigned(later.row.profitBook), pay === null ? null : fdFull(pay))");
    // The load sheet keeps its cash line.
    expect(src("ui", "panels", "Board.tsx")).toContain("[PENDING.sheetCashRow,");
  }, 120_000);
});

describe("6: the \"leave it\" clause", () => {
  it("with Book now on offer: Book it holds it, or leave it; without, the bid alone (page batch P20, item 6: the line cut to six lines)", () => {
    expect(PENDING.sitNothingLaterNamed("dry van", "180", "06:00", "White Oak, OH", "Pittsburgh, PA", "0", "Wed 18:00", "+470", 0, true)).toBe(
      "Nothing within 180 mi to bid on at 06:00. White Oak, OH → Pittsburgh, PA, 0 mi away, is ready Wed 18:00: profit +470. Book it to hold it, or leave it and your dispatcher bids on it then.",
    );
    expect(PENDING.sitNothingLaterNamed("dry van", "180", "06:00", "A", "B", "0", "Wed 18:00", "+470", 0, false)).toBe(
      "Nothing within 180 mi to bid on at 06:00. A → B, 0 mi away, is ready Wed 18:00: profit +470. Your dispatcher bids on it then.",
    );
    expect(PENDING.sitNothingLaterNamed("dry van", "180", "06:00", "A", "B", "0", "Wed 18:00", "+470", 2, true)).toContain("or leave it and your dispatcher bids on each from the day it's ready.");
  });
});

describe("7: the dispatcher's bid beside Book now", () => {
  it("the words, a bid under, at and over Book now; the fallback without the engine's answer", () => {
    for (const [bid, profit] of [["3.91", "+122"], ["5.10", "+337"], ["5.40", "+380"]] as const)
      expect(PENDING.sitBidsBeside(1, "dry van", "06:00", "Pittsburgh, PA", "Dundalk, MD", bid, profit, "5.10", "+337")).toBe(
        `As things stand, your dispatcher bids about ${bid}/mi on Pittsburgh, PA → Dundalk, MD at 06:00: profit about ${profit} if it wins. Book now gets it for sure at 5.10/mi: profit +337.`,
      );
    expect(PENDING.sitBidsBeside(3, "dry van", "06:00", "A", "B", "3.91", "+122", "5.10", "+337")).toBe("As things stand, your dispatcher bids on 3 dry van loads at 06:00, A → B first, at about 3.91/mi: profit about +122 if it wins. Book now gets that load for sure at 5.10/mi: profit +337.");
    const own = PENDING.sitBidsOwnRate(1, "dry van", "06:00", "A", "B", "5.10", "+337");
    expect(own).toBe("As things stand, your dispatcher bids on A → B at 06:00. It sets its own rate near where bids here clear. That can be well under Book now, which gets that load for sure at 5.10/mi: profit +337.");
    expect(own).not.toContain("A bid under its break-even");
    expect(PENDING.sitBidsBeside(1, "dry van", "06:00", "A", "B", "3.91", "+122", "5.10", "+337")).not.toContain("break-even");
  });

  it("the figures are the engine's answer's: its first bid's rate and profit, beside the board row's Book now", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, { bookNow: 4, ceiling: 6 });
    truck.idleSinceT = w.t - 30 * 60;
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck);
      const line = sitFigure(w, truck);
      if (ans && ans.skip === null && ans.bids.length === 1 && ans.bids[0]!.loadId === l.id && line?.startsWith("As things stand, your dispatcher bids about")) {
        const b = ans.bids[0]!;
        const row = rowOf(g, c, truck, l);
        expect(line).toBe(PENDING.sitBidsBeside(1, TRAILER_NAME[truck.trailer].toLowerCase(), line.match(/at (\d\d:\d\d):/)![1]!, placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), rateShown(l, b.rate), profitSigned(b.profitFd), rateShown(l, l.bookNow), profitSigned(row.profitBook)));
      }
    });
    const sits = src("sitsui.ts");
    expect(sits).toContain("PENDING.sitBidsBeside(n, trailer, hh, from, to, rateShown(l, b.rate), profitSigned(b.profitFd), rate, profitSigned(row.profitBook))");
    expect(sits).toContain("PENDING.sitBidsOwnRate(n, trailer, nextRoundHH(w), from, to, rate, profitSigned(h.row.profitBook))");
    expect(sits).not.toContain("PENDING.sitPaysBookNow(");
  }, 120_000);
});

describe("8: the pay card's lead line", () => {
  it("green, red, 0: the profit as the card gives it, the cash after it; on both cards, under the title", () => {
    expect(PENDING.payLead("+437", "+91")).toBe("Profit +437 FD · cash +91");
    expect(PENDING.payLead(profitSigned(-120), "−20")).toBe("Profit −120 FD · cash −20");
    expect(PENDING.payLead(profitSigned(0.3), "+5")).toBe("Profit 0 FD · cash +5");
    expect(`${PENDING.payLeadProfit("+437")}${PENDING.payLeadCash("+91")}`).toBe(PENDING.payLead("+437", "+91"));
    // Pay day: the profit leads both cards as their large figure (PayHero), red under 0, with the cash under it, before the
    // folded rows.
    const rolling = src("ui", "panels", "Rolling.tsx");
    expect(rolling).toContain("<PayHero d={d} profit={profit} cash={cash} stamp={k} />");
    expect(rolling).toContain("<PayHero d={shown} profit={profit} cash={d.line.yours} stamp={k} />");
    expect(rolling).toContain('<p class={cls("payfig", loss && "bad")}>');
    for (const i of [rolling.indexOf("<PayHero d={d} profit={profit} cash={cash} stamp={k} />"), rolling.indexOf("<PayHero d={shown} profit={profit} cash={d.line.yours} stamp={k} />")]) expect(rolling.indexOf("<Kv rows={rows} />", i)).toBeGreaterThan(i);
  });
});

describe("9: Julia", () => {
  it("\"The reload\" names where the truck is, or home", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const step = walkSteps(GAME_RUN, w.net.hubs[c.homeHub]!.name).find((s) => s.id === "reload")!;
    const home = w.net.places[placeOfHub(c.homeHub)]!.name;
    expect(reloadWhere(w, c)).toEqual({ town: home, mi: null });
    expect(stepText(step, w, c).brief).toBe(`Your trailer is empty at home in ${home}. Start with the nearest load: empty miles pay nothing and burn fuel.`);
    expect(stepText(step, w, c).say[0]).toMatch(new RegExp(`^Your truck is empty at home in ${home}, with a driver asking what's next\\. The Loads tab's Nearest sort is for exactly this moment\\.`));
    // Away: its town and miles from home.
    const dal = w.net.hubs.findIndex((h) => h.id === "DAL");
    truck.hub = dal;
    truck.place = placeOfHub(dal);
    const at = reloadWhere(w, c)!;
    expect(at.town).toBe(w.net.places[truck.place]!.name);
    expect(Number(at.mi!.replace(/,/g, ""))).toBeGreaterThan(100);
    expect(stepText(step, w, c).brief).toBe(`Your trailer is empty in ${at.town}, ${at.mi} mi from home. Start with the nearest load: driving home empty turns a good load into a bad week.`);
    expect(stepText(step, w, c).say[0]!.startsWith(`Your truck is empty in ${at.town}, ${at.mi} mi from home, with a driver asking what's next. The Loads tab's`)).toBe(true);
    expect(stepText(step, w, c).say[1]).toBe(step.say[1]);
    expect(PENDING.walkReloadBrief("White Oak", "100")).toBe("Your trailer is empty in White Oak, 100 mi from home. Start with the nearest load: driving home empty turns a good load into a bad week.");
    expect(PENDING.walkReloadOpen("White Oak", "100")).toBe("Your truck is empty in White Oak, 100 mi from home, with a driver asking what's next.");
    expect(PENDING.walkReloadOpen("Columbus", null)).toBe("Your truck is empty at home in Columbus, with a driver asking what's next.");
    // Other steps keep their words.
    const board = walkSteps(GAME_RUN).find((s) => s.id === "board")!;
    expect(stepText(board, w, c).brief).toBe(board.brief);
  }, 120_000);

  it("the board beats wait over an open load sheet; the pay step goes first while a pay card is open; the move's offer says its cost", () => {
    const ui = src("ui", "Walkthrough.tsx");
    expect(ui).toContain('if (screen === "loads" && S.openLoad !== null) return null;');
    expect(ui).toContain('if (milestoneHeld() && step.id !== "paid") return null;');
    const paid = ui.indexOf('if (paying?.id === "paid" && momentHere(paying)) return bare(paying.mood);');
    expect(paid).toBeGreaterThan(0);
    expect(paid).toBeLessThan(ui.indexOf("  if (milestoneHeld()) {\n    const ms = MilestoneLine();"));
    const offers = src("ui", "OrderOffers.tsx");
    expect(offers).toContain("if (!k || S.delivered !== null) return null;");
    expect(offers).toContain('k === "reposition" ? PENDING.offerRepositionCost');
    expect(PENDING.offerRepositionCost).toBe("That's twice now a truck has been stuck where nothing pays. I can have the dispatcher move an idle truck toward freight after two rounds. It runs empty, and the fuel, tolls and other running costs come out of your cash. Want me to turn that on?");
  });
});

describe("10: the lease minimum's close; the fuel while idle", () => {
  it("unpaid: when the rest leaves cash; paid: met; no minimum: no line", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const closes = weekClosesAt(w);
    const week = Math.floor(dayOf(w.t, w.cfg) / 7);
    expect(closes).toBe(whenAt(w, (week + 1) * 7 * w.cfg.time.gameMinutesPerDay));
    expect(closes).toMatch(/00:00$/);
    // Page batch P13, item 3: and that the lessor's share of each load goes toward it.
    expect(PENDING.leasedMinimum(false, "25%", "0", "318", "Mon 00:00")).toBe("Leased: the lessor keeps 25% · this week's minimum 0 of 318 paid · the lessor's 25% of each load goes toward it · the rest comes out of cash when the week closes, Mon 00:00");
    expect(PENDING.leasedMinimum(false, "25%", null, "318", "Mon 00:00")).toBe("Leased: the lessor keeps 25% · this week's minimum met");
    expect(PENDING.satRent("0", "318", "Mon 00:00")).toBe("This week's lease minimum: 0 of 318 paid · the rest comes out of cash when the week closes, Mon 00:00.");
    expect(PENDING.satRent(null, "318", "Mon 00:00")).toBe("This week's lease minimum: met.");
    await withGame(g, () => {
      truck.leaseShareWeekFd = 0;
      const line = leaseLine(w, truck);
      if (line !== null) expect(line.endsWith(` · the rest comes out of cash when the week closes, ${closes}`)).toBe(true);
      const sat = satRentLine(w, truck);
      if (sat !== null) expect(sat.endsWith(` · the rest comes out of cash when the week closes, ${closes}.`)).toBe(true);
      truck.leaseShareWeekFd = 1e9;
      expect(leaseLine(w, truck) ?? "met").toContain("met");
      expect(leaseLine(w, truck) ?? "").not.toContain("comes out of cash");
      // A truck of its own: no minimum, no line.
      truck.lease = "owned";
      expect(leaseLine(w, truck)).toBeNull();
    });
    expect(c.id).toBeGreaterThan(0);
  }, 120_000);

  it("the cost chip: fuel burned while idle by its ledger ref, other fuel and the idle fee as before", () => {
    expect(costChipWord("fuel", "idle:3")).toBe("fuel while idle");
    expect(costChipWord("fuel", "leg:3")).toBe((MONTH.row as Record<string, string>).fuel!.toLowerCase());
    expect(costChipWord("idle", "idle:3")).toBe(((MONTH.row as Record<string, string | undefined>).idle ?? "idle").toLowerCase());
    expect(src("main.tsx")).toContain("costLeft(fd, costChipWord(line, ref));");
  });
});

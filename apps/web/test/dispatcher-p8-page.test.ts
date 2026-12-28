import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { ComponentChildren, VNode } from "preact";
import { logDispatch, placeLegMiles, placeOfHub, reachLimit, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, type BoardRow } from "../src/board.js";
import { DELIVERED } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { breakdown } from "../src/explain.js";
import { fdFull, hoursLabel } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLine, pastOfEntry, wonFarLine } from "../src/limitsui.js";
import { lessorRowsOf, payLine, wholeLine, type PayLine } from "../src/rolling.js";
import { boardLegend, boardSaidLine, bookRedLine, cashSaid, redLaneLine, rowYourPay, sheetCashOf, type BoardSaid } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { Kv } from "../src/ui/bits.js";
import { Fig } from "../src/ui/Explain.js";
import { ProfitCard, profitOfCard } from "../src/ui/panels/Rolling.js";
import { setOff027 } from "./off027.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P8 of the dispatcher's set, after the first-time player's pass on the shipped build (2026-12-09): 1 the pay
 * card's lessor row (one cost row, a note with no figure); 2 the "At booking the board said" sentence's lease clause; 3 a
 * red load's sheet line when it is red by less than your pay; 4 the hours after a pickup past the owner's empty miles only
 * at a day or more; 5 the board's legend line. Levers set in the test, not read from live.ts, but for item 5's off027.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P8 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
  }
};
async function sitting(): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game();
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: 0 }, { kind: "region", radiusMi: null }];
  expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
  return x;
}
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
const rowOf = (g: TestGame, c: Company, truck: Truck, l: Load): BoardRow => boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "", id: l.id })[0]!;

/** Every vnode under a tree (the card is called as a function: its children are vnodes, not rendered). */
function nodes(x: ComponentChildren, out: VNode[] = []): VNode[] {
  if (Array.isArray(x)) for (const y of x) nodes(y, out);
  else if (x && typeof x === "object" && "type" in (x as VNode)) {
    const v = x as VNode<{ children?: ComponentChildren }>;
    out.push(v);
    nodes(v.props.children, out);
  }
  return out;
}
const textOf = (x: ComponentChildren): string => (typeof x === "string" || typeof x === "number" ? String(x) : Array.isArray(x) ? x.map(textOf).join("") : x && typeof x === "object" && "props" in (x as VNode) ? textOf((x as VNode<{ children?: ComponentChildren }>).props.children) : "");
type CardRow = { label: string; value: string; wide: boolean; fig: VNode<{ k: string; ctx: Record<string, number | undefined> }> | null };
/** The pay card's rows as the Kv draws them, and its paragraphs' text. */
function cardOf(line: PayLine): { rows: CardRow[]; texts: string[] } {
  const d = { from: "A", to: "B", lateH: 0, line, paid: "", hiredDriver: null, limits: { minimum: true, said: null, fee: null, when: null } };
  const tree = ProfitCard({ d } as never);
  const all = nodes(tree);
  const kv = all.find((v) => v.type === Kv)! as VNode<{ rows: [ComponentChildren, ComponentChildren, boolean?][] }>;
  const rows = kv.props.rows.map(([k, v, wide]) => {
    const fig = v && typeof v === "object" && (v as VNode).type === Fig ? (v as CardRow["fig"]) : null;
    return { label: textOf(k), value: textOf(v), wide: !!wide, fig };
  });
  const texts = all.filter((v) => v.type === "p").map((v) => textOf((v as VNode<{ children?: ComponentChildren }>).props.children));
  return { rows, texts };
}
/** A row's figure as a number: "2,924", "+50", "−413", "0". */
const valueOf = (v: string): number => (v.startsWith("−") ? -1 : 1) * Number(v.replace(/[^\d]/g, ""));

describe("1: the pay card's lessor row, one cost row and a note with no figure", () => {
  it("part of the share, all of it, and none to the minimum: the rows add to Profit, no plus but detention, no −0, the sheet's last figure the row's", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    const s = w.cfg.costs.npcLeaseShareOfGross;
    const share = `${Math.round(s * 100)}%`;
    expect(truck.lease).not.toBe("owned");
    const gross = l.bookNow * l.miles;
    const before = { emptyMi: 25, depositFd: (truck.depositFd ?? 0) - 40 };
    const lineOf = (rent?: number): PayLine => wholeLine(payLine(w, truck, l, gross, gross * 0.7, before, rent));
    const part = lineOf(68.4);
    const all = lineOf(gross * s);
    const none = lineOf();
    const withDetention = (x: PayLine): PayLine => ({ ...x, detention: 50, detentionAt: { pickupH: 2, deliveryH: 0 }, yours: x.yours + 50 });
    const cases = [
      { name: "part", line: part },
      { name: "part, detention", line: withDetention(part) },
      { name: "all", line: all },
      { name: "none", line: none },
    ];
    await withGame(g, () => {
      for (const x of cases) {
        const { rows, texts } = cardOf(x.line);
        const r = lessorRowsOf(x.line, true);
        const profit = profitOfCard(x.line, true);
        // The rows' figures add to Profit; the note has no figure in the amount column.
        const counted = rows.filter((y) => !y.wide);
        expect(counted.reduce((a, y) => a + valueOf(y.value), 0)).toBe(profit);
        expect(texts.some((t) => t.includes(`${PENDING.payProfit} ${profit < 0 ? "−" : "+"}${fdFull(Math.abs(profit))} FD`))).toBe(true);
        // No row carries a plus but detention (the load's own row is unsigned).
        for (const y of counted) if (y.value.startsWith("+")) expect(y.label).toBe(DELIVERED.detention(2, "pickup"));
        if (x.line.detention > 0) expect(counted.some((y) => y.value === "+50")).toBe(true);
        // No row reads "−0".
        expect(counted.some((y) => y.value === "−0")).toBe(false);
        // The lessor's row: one, with its figure sheet, whose last figure is the row's.
        const lessor = counted.filter((y) => y.fig?.props.k === "pay.lessorShare");
        expect(lessor).toHaveLength(1);
        const row = lessor[0]!;
        const sheet = breakdown(w, c, "pay.lessorShare", row.fig!.props.ctx as never)!;
        expect(sheet).not.toBeNull();
        expect(sheet.total!.value).toBe(`${fdFull(Math.abs(valueOf(row.value)))} FD`);
        expect(Math.abs(valueOf(row.value))).toBe(r.counted);
        // The share, 25% of the load's whole figure (wholeLine: never the rounding remainder).
        expect(r.share).toBe(Math.round(x.line.load * s));
        const notes = rows.filter((y) => y.wide);
        if (x.name.startsWith("part")) {
          expect(r.minimum).toBe(68);
          expect(row.label).toBe(PENDING.payLessorPast(share, fdFull(r.share)));
          expect(row.value).toBe(`−${fdFull(r.share - 68)}`);
          expect(notes.map((y) => y.value)).toEqual([PENDING.payLessorNote("68")]);
          // The sheet: the share, the part that paid the minimum, and what is left as the figure counted here.
          expect(sheet.rows.map((y) => [y.label, y.value]).slice(2)).toEqual([
            [PENDING.lessorSheetShare, `${fdFull(r.share)} FD`],
            [PENDING.lessorSheetMinimum, "−68 FD"],
          ]);
          expect(sheet.total!.label).toBe(PENDING.lessorSheetCounted);
          // The cash sentence keeps its clause for the minimum, after the note.
          expect(texts.some((t) => t.includes("and the 68 lease minimum."))).toBe(true);
        } else if (x.name === "all") {
          expect(r.minimum).toBe(r.share);
          expect(row.label).toBe(PENDING.payLessorAllMinimum(share, fdFull(r.share)));
          expect(row.value).toBe("0");
          expect(notes.map((y) => y.value)).toEqual([PENDING.payLessorNote(null)]);
          expect(sheet.total!.value).toBe("0 FD");
          expect(sheet.rows.slice(2).map((y) => y.value)).toEqual([`${fdFull(r.share)} FD`, `−${fdFull(r.share)} FD`]);
          expect(texts.some((t) => t.includes(`the ${fdFull(r.share)} lease minimum.`))).toBe(true);
        } else {
          // No part to the minimum: the row as it is today.
          expect(r.minimum).toBeNull();
          expect(row.label).toBe(DELIVERED.lessor(share));
          expect(row.value).toBe(`−${fdFull(r.share)}`);
          expect(notes).toHaveLength(0);
          expect(sheet.total!.label).toBe("The lessor's share");
          expect(texts.some((t) => t.includes("lease minimum"))).toBe(false);
        }
      }
    });
    // The words, in full.
    expect(PENDING.payLessorPast("25%", "731")).toBe("The lessor's 25% is 731. This load's cost is only the part past this week's lease minimum");
    expect(PENDING.payLessorNote("318")).toBe("The other 318 paid this week's lease minimum. You owe that with or without a load, so it isn't this load's cost. It still comes out of cash, below.");
    expect(PENDING.payLessorAllMinimum("25%", "306")).toBe("The lessor's 25% is 306. All of it paid this week's lease minimum");
    expect(PENDING.payLessorNote(null)).toBe("You owe that with or without a load, so it isn't this load's cost. It still comes out of cash, below.");
    expect(PENDING.cashMinimumOf("318")).toBe("the 318 lease minimum");
    // The old card (the limits off) keeps its single row.
    expect(src("ui", "panels", "Rolling.tsx")).toContain('f("pay.lessorShare", DELIVERED.lessor(pct(GAME_CONFIG.costs.npcLeaseShareOfGross)), minus(d.line.lessor), d.line.load, d.line.lessor)');
  }, 120_000);
});

/** The board-said line read back: its figures, signed as the line says them (the P3 and P4 tests' reader, P8's clause). */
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

describe("2: the board-said sentence's lease clause", () => {
  const base: BoardSaid = { fd: 837, dispatcher: true, asides: { runFd: 181.2, repairsFd: 0, insuranceFd: 0 }, rent: { counted: 0, found: 318, newWeek: true }, bookedFd: 3_669 };
  it("more and less, in the new words, and the sentence's figures still add to the card's Profit", () => {
    // The player's Arvada → Phoenix: 837 + 181 + 318 − 16 = 1,320.
    const more = boardSaidLine(base, { profit: 1_320, detention: 0, load: 3_669 });
    // Page batch P11, item 8: two short sentences.
    expect(more).toContain(" A new lease week started before the load delivered, so 318 of the lessor's share went toward the new week's minimum, which you owe anyway. That puts profit 318 above the board's figure.");
    expect(more).not.toContain("more profit");
    expect(more).toContain("The trip cost 16 more than the board's estimate.");
    expect(sum(lineFigures(more))).toBe(1_320);
    expect(boardSaidLine({ ...base, rent: { counted: 0, found: 318, newWeek: false } })).toContain(". 318 more of the lessor's share than the board counted went toward this week's lease minimum, which you owe anyway. That puts profit 318 above the board's figure.");
    const lessSaid = { ...base, rent: { counted: 400, found: 82, newWeek: false } };
    const less = boardSaidLine(lessSaid, { profit: 700, detention: 12, load: 3_669 });
    expect(less).toContain(" 318 less of the lessor's share than the board counted went toward this week's lease minimum. That puts profit 318 below the board's figure.");
    expect(less).not.toContain("less profit");
    expect(sum(lineFigures(less))).toBe(700);
    // Page batch P11, item 8: the under side says the week turned over too.
    expect(boardSaidLine({ ...lessSaid, rent: { counted: 400, found: 82, newWeek: true } })).toContain(" A new lease week started before the load delivered, so 318 less of the lessor's share than the board counted went toward the new week's minimum. That puts profit 318 below the board's figure.");
  });
});

describe("3: a red load's sheet line when Book now is red by less than your pay", () => {
  it("red by less than your pay: the three figures are the sheet's; red by more, or no pay of yours: as before", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    await withGame(g, () => {
      const row0 = rowOf(g, c, truck, l);
      // The sheet's own figures (Board.tsx): the Profit at book-now row, signed(r.profitBook), and the Your pay row, fdFull(sheetPay).
      const shownProfit = (x: number) => `${x >= 0 ? "+" : "−"}${fdFull(Math.abs(x))}`;
      for (const [profitBook, draw] of [[-185.4, 745.2], [-12.6, 204.4], [-743.6, 745.2], [-185.4, 745.6]] as const) {
        const r = { ...row0, profitBook, draw };
        const pay = rowYourPay(w, r)!;
        expect(pay).not.toBeNull();
        const loss = shownProfit(r.profitBook).slice(1);
        const yours = fdFull(pay);
        const ahead = Number(yours.replace(/,/g, "")) - Number(loss.replace(/,/g, ""));
        expect(ahead).toBeGreaterThan(0);
        // Page batch P12, item 3: the fold's line keeps its bids part; the sheet's red line under its Profit row gives the
        // three figures (bookRedLine), from the same rows.
        const line = redLaneLine(w, r, "2.59");
        expect(line).toBe(PENDING.laneUnderBreakEvenRed("2.59", r.be.toFixed(2)));
        // Page batch P13, item 1: told in profit and cash, the sheet's own cash figure (sheetCashOf); no "ahead".
        const cash = sheetCashOf(w, c, truck, r)!.cash;
        expect(bookRedLine(w, r, truck)).toBe(`Book now puts you ${loss} in the red, counting your pay of ${yours} as a cost. Cash from this load: about ${cashSaid(cash)}.`);
      }
      // Red by the pay or more: the line as before.
      for (const [profitBook, draw] of [[-745.2, 745.2], [-900, 745], [-1_500, 204]] as const) {
        expect(redLaneLine(w, { ...row0, profitBook, draw }, "2.59")).toBe(PENDING.laneUnderBreakEven("2.59", row0.be.toFixed(2)));
      }
      // A hired driver: no pay of yours on the sheet, the line as before.
      const hired = { ...row0, profitBook: -185, draw: 0 };
      expect(rowYourPay(w, hired)).toBeNull();
      expect(redLaneLine(w, hired, "2.59")).toBe(PENDING.laneUnderBreakEven("2.59", row0.be.toFixed(2)));
    });
    // The brief's example, in full.
    expect(PENDING.laneUnderBreakEvenPay("2.59", "3.14", "185", "745", "560")).toBe(
      "Bids here clear near 2.59, under your break-even of 3.14, and Book now is red too. At Book now it is red by 185, less than your pay of 745, so it still leaves you about 560 ahead.",
    );
    expect(PENDING.laneUnderBreakEven("2.59", "3.14")).toBe("Bids here clear near 2.59, under your break-even of 3.14, and Book now loses too, so this load will likely lose money either way.");
    // Page batch P13, the producer's review: Julia's board step no longer says "ahead"; the load's sheet says its cash.
    expect(PENDING.iuliiaBoardChip(true, true)).toContain("A red load can still put cash in your hand, since you still get your pay. Its sheet shows what it does to your cash.");
    expect(PENDING.iuliiaBoardChip(true, true)).not.toMatch(/ahead|behind|about even/);
    expect(PENDING.boardNothingPaysYourPay).toBe("Every load here is red. None of them covers its costs plus your pay as the driver, but you still get your pay.");
    expect(src("ui", "panels", "Board.tsx")).toContain(": redLaneLine(w, r, rateShown(l, clears));");
  }, 120_000);

  it("with the limits off there is no pay of yours on the sheet: the line as before", async () => {
    const { g, c, truck } = await game();
    setOff027(g);
    const w = g.w;
    clearBoard(g);
    const l = loadAt(g, truck, { ceiling: 50, bookNow: 3 });
    await withGame(g, () => {
      const r = { ...rowOf(g, c, truck, l), profitBook: -185, draw: 745 };
      expect(rowYourPay(w, r)).toBeNull();
      expect(redLaneLine(w, r, "2.59")).toBe(PENDING.laneUnderBreakEven("2.59", r.be.toFixed(2)));
    });
  }, 120_000);
});

describe("4: the hours beside a pickup past the owner's empty miles, only at a day or more", () => {
  it("under a day: no hours, the lines' form without them; a day or more: the hours", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    await withGame(g, () => {
      const own = reachLimit(w, c, truck)!.ownerMi;
      const [a, b] = [placeOfHub(1), placeOfHub(2)];
      const plain = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: 9_999_997, order: 0, atFloor: false, result: "won", rate: 4.89, breakEven: 3, netFd: 2_487, profitFd: 2_487, dhMi: 359, fromPlace: a, toPlace: b } as Extract<DispatchLogEntry, { kind: "bid" }>;
      expect(359).toBeGreaterThan(own + 0.5);
      // Page batch P19, item 3: the owner's figure and the hours with no load are the entry's own (dispatcher.limits.record,
      // Judged ownerMi and noLoadHours); the truck's clocks after the bid change nothing.
      const at = (h: number) => ({ ...plain, ownerMi: own, noLoadHours: h }) as Extract<DispatchLogEntry, { kind: "bid" }>;
      for (const h of [1, 9, 23.98]) {
        expect(pastOfEntry(at(h))).toEqual({ own: fdFull(own), hours: null });
        expect(didLine(w, c, at(h))).toContain(`, 359 mi empty (past your ${fdFull(own)} mi: your dispatcher looks farther by the hour while a truck has no load)`);
        expect(didLine(w, c, at(h))).not.toContain(" with no load)");
      }
      for (const h of [24, 32, 63]) {
        expect(pastOfEntry(at(h))).toEqual({ own: fdFull(own), hours: hoursLabel(h) });
        expect(didLine(w, c, at(h))).toContain(`(past your ${fdFull(own)} mi, after ${hoursLabel(h)} with no load)`);
      }
      // Without the owner's figure kept: no clause.
      expect(pastOfEntry(plain)).toBeNull();
      // The truck card while it heads empty to that pickup: from the newest won entry for its load.
      const keep = { status: truck.status, loadId: truck.loadId };
      truck.status = "toPickup";
      truck.loadId = 9_999_997;
      logDispatch(w, c, at(9));
      truck.idleSinceT = w.t - 40 * 60;
      expect(wonFarLine(w, c, truck)).toBe(PENDING.wonPastYoursCard("359", fdFull(own), null));
      expect(wonFarLine(w, c, truck)).toBe(`It's 359 mi empty to this pickup, past your ${fdFull(own)} mi. Your dispatcher looks farther by the hour after a truck's first day with no load.`);
      logDispatch(w, c, at(32));
      expect(wonFarLine(w, c, truck)).toBe(PENDING.wonPastYoursCard("359", fdFull(own), hoursLabel(32)));
      truck.status = keep.status;
      truck.loadId = keep.loadId;
    });
    expect(src("limitsui.ts")).toContain("hours: e.noLoadHours !== undefined && e.noLoadHours >= 24 ? hoursLabel(e.noLoadHours) : null");
  }, 120_000);
});

describe("5: the board's legend under its header line", () => {
  it("one line with the limits on, none with them off; drawn under the header, above the all-red line", async () => {
    const { g } = await game();
    expect(g.w.cfg.dispatcher.limits.enabled).toBe(true);
    expect(boardLegend(g.w)).toBe("The green or red figure on each load is its profit.");
    expect(boardLegend(g.w)).toBe(PENDING.boardChipLegend);
    setOff027(g);
    expect(boardLegend(g.w)).toBeNull();
    // The board's head (the bid's wave): every card says its figure is the profit ("FD profit"), so the board says it once,
    // there, and the head is the trucks, the place, the count, the round, sort and filter.
    const board = src("ui", "panels", "Board.tsx");
    expect(board).not.toContain("boardLegend(w) ?");
    expect(board).toContain("<span class=\"lcunit\">{held ? <span class={p.cash < -0.5 ? \"warn\" : undefined}>{CHIP.cash(chipCash(p.cash))}</span> : BOARD.profitLabel}</span>");
    expect(board.split("<BoardHead ").length - 1).toBe(1);
  }, 120_000);
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildNetwork, commoditiesFor, hubs, loadPlaces, marketMix, originWeights, PLACE_OF_HUB } from "@lanes/data";
import { dayOf, emptyRunCost, EQUIPMENT, homeCallOffOn, logNoBid, placeLegMiles, placeOfHub, reachLimit, weekRent, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, leaseHold, rateShown, type BoardRow } from "../src/board.js";
import { idleFuelWeek } from "../src/books.js";
import { CHIP } from "../src/copy.js";
import { MENUS } from "../src/copy-menus.js";
import { PENDING } from "../src/copy-pending.js";
import { fdFull, profitSigned, weekdayDate } from "../src/format.js";
import { ledgerFd } from "../src/ledger.js";
import { hubState, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { didLines, hubWithState, noBidLine, placeWithState } from "../src/limitsui.js";
import { costChipText, costChipWord, mergeCost, MERGE_MS } from "../src/moneymotion.js";
import { emptyRun } from "../src/rolling.js";
import {
  afterHomeTap,
  afterRunHome,
  bookAsk,
  bookRedLine,
  cashSaid,
  confirmWords,
  creditWhole,
  homeDaysOf,
  homeMinimumDue,
  homeTap,
  leaseLine,
  nextBookTap,
  queuedJob,
  rentCreditLine,
  returnLeaseOpens,
  rowYourPay,
  runTap,
  satRentLine,
  sheetCashOf,
  weekCloseT,
  weekClosesAt,
} from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { ordersWait, stepText, walkProgress, walkSteps } from "../src/walkthrough.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P13 of the dispatcher's set (2026-12-10): 1 a red load says what it does to cash; 2 Julia inside a pay card;
 * 3 the lease line says how the minimum gets paid; 4 the chip names two costs and Money counts idle fuel; 5 the Next load
 * card's Book now gives the profit; 6 the "after this run" rows; 7 Julia after the first delivery; 8 the load sheet's money
 * list on a phone; 9 "Send to"; 10 the no-bid log line; 11 Return lease says when it opens; 12 a town's state. Levers set in
 * the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 5_353): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P13 Freight", "oo", "LAX")!;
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

describe("1: a red load says what it does to cash", () => {
  it("each case in words, the cash the sheet's own; never 'ahead'", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, { bookNow: 1.9, ceiling: 3 });
    await withGame(g, () => {
      const row = rowOf(g, c, truck, l);
      expect(row.profitBook).toBeLessThan(-0.5);
      const loss = fdFull(Math.round(-row.profitBook));
      const cashOf = (r: BoardRow) => sheetCashOf(w, c, truck, r)!.cash;
      // The owner with pay: the cash is sheetCashOf's, "−N" under zero.
      const cash = cashOf(row);
      const pay = fdFull(rowYourPay(w, row)!);
      expect(bookRedLine(w, row, truck)).toBe(`Book now puts you ${loss} in the red, counting your pay of ${pay} as a cost. Cash from this load: about ${cashSaid(cash)}.`);
      // Above zero: "+N"; at a rounded zero: "0"; both from the same function (more pay, the same loss).
      const up = { ...row, draw: row.draw + 500 - cash };
      expect(cashOf(up)).toBe(500);
      expect(bookRedLine(w, up, truck)).toBe(`Book now puts you ${loss} in the red, counting your pay of ${fdFull(rowYourPay(w, up)!)} as a cost. Cash from this load: about +500.`);
      const zero = { ...row, draw: row.draw - cash };
      expect(cashOf(zero)).toBe(0);
      expect(bookRedLine(w, zero, truck)).toMatch(/Cash from this load: about 0\.$/);
      expect(cashSaid(0.4)).toBe("0");
      expect(cashSaid(-0.4)).toBe("0");
      expect(cashSaid(-1)).toBe("−1");
      expect(cashSaid(120)).toBe("+120");
      // A hired driver (no pay of yours): the load pays less than it costs to run, and the cash.
      const hired = { ...row, draw: 0 };
      expect(bookRedLine(w, hired, truck)).toBe(`Book now puts you ${loss} in the red: the load pays less than it costs to run. Cash from this load: about ${cashSaid(cashOf(hired))}.`);
      // Cash not known: no truck, a blocked row (the sheet has no cash line) or the limits off: the first part alone.
      expect(bookRedLine(w, row, null)).toBe(`Book now puts you ${loss} in the red, counting your pay of ${pay} as a cost.`);
      expect(bookRedLine(w, { ...row, block: "vetting" }, truck)).toBe(`Book now puts you ${loss} in the red, counting your pay of ${pay} as a cost.`);
      // Not red: nothing.
      expect(bookRedLine(w, { ...row, profitBook: 12 }, truck)).toBeNull();
      expect(bookRedLine(w, { ...row, profitBook: -0.4 }, truck)).toBeNull();
      // The confirm row carries the sentence; no "ahead" in any of them.
      const ask = bookAsk(w, row, truck);
      expect(ask).toContain(`Book now puts you ${loss} in the red, counting your pay of ${pay} as a cost. Cash from this load: about ${cashSaid(cash)}.`);
      for (const x of [ask, bookRedLine(w, up, truck)!, bookRedLine(w, hired, truck)!]) expect(x).not.toMatch(/ahead|behind|even\./);
      // The Next load card (x.row: the board's row), the idle card (the same builder) and the sheet: one row, one cash.
      for (const where of ["next", "sheet", "table"] as const) expect(nextBookTap(w, row, truck, where).ask).toBe(ask);
      // The idle card's Book now way (its confirm row, with the truck).
      expect(confirmWords(w, { kind: "book", row, profitFd: row.profitBook, payFd: rowYourPay(w, row), facts: null }, truck)!.ask).toBe(ask);
      // The loads table builds its row as Loads.tsx does: the same cash as the board's sheet.
      const table = { l, dh: row.dh, profitBook: row.profitBook, draw: row.draw, heldBook: leaseHold(w, truck, l.bookNow * l.miles), block: row.block };
      expect(bookRedLine(w, table, truck)).toBe(bookRedLine(w, row, truck));
      expect(sheetCashOf(w, c, truck, table)!.cash).toBe(cash);
    });
    // The sheet's cash line is unchanged; the sources carry the cash to every Book now row.
    expect(src("ui", "panels", "Board.tsx")).toContain("const redLine = bookRedLine(w, r, truck);");
    expect(src("ui", "panels", "Loads.tsx")).toContain("heldBook: leaseHold(w, truck, l.bookNow * l.miles), block: r.block }, truck, \"table\")");
    expect(src("ui", "LimitsUI.tsx")).toContain("nextBookTap(w, x.row, t)");
    expect(PENDING.bookRedCash("74", "656", "−1")).toBe("Book now puts you 74 in the red, counting your pay of 656 as a cost. Cash from this load: about −1.");
    expect(PENDING.bookRedCash("74", null, "−18")).toBe("Book now puts you 74 in the red: the load pays less than it costs to run. Cash from this load: about −18.");
    expect(PENDING.bookRedCash("74", "656", null)).toBe("Book now puts you 74 in the red, counting your pay of 656 as a cost.");
    expect(PENDING.sitConfirmBook("Columbus, OH", "Warwick, RI", "145", "−74", PENDING.bookRedCash("74", "656", "−1"))).toBe(
      "Book it? Columbus, OH → Warwick, RI · 145 mi empty. Book now puts you 74 in the red, counting your pay of 656 as a cost. Cash from this load: about −1.",
    );
  }, 120_000);
});

describe("the producer's review: Julia's board step and every red line say no 'ahead'", () => {
  it("her sentence; no string the page shows about a red load says ahead, behind or about even", () => {
    for (const [lessor, own] of [[true, true], [false, true]] as const) {
      const julia = PENDING.iuliiaBoardChip(lessor, own);
      expect(julia).toContain("no matter how good the rate looks. A red load can still put cash in your hand, since you still get your pay. Its sheet shows what it does to your cash. A gray chip");
      expect(julia).not.toMatch(/ahead|behind|about even/);
    }
    expect(PENDING.iuliiaBoardChip(true, false)).not.toMatch(/ahead|behind|about even/);
    for (const x of [PENDING.bookRedCash("74", "656", "−1"), PENDING.bookRedCash("74", null, "+5"), PENDING.laneUnderBreakEvenRed("2.59", "3.14")]) expect(x).not.toMatch(/ahead|behind|about even/);
    // The old forms are read by nothing the page shows.
    for (const f of [["sitsui.ts"], ["ui", "panels", "Board.tsx"], ["ui", "panels", "Loads.tsx"], ["ui", "LimitsUI.tsx"], ["ui", "SitsUI.tsx"]]) {
      expect(src(...f)).not.toContain("PENDING.bookRed(");
      expect(src(...f)).not.toContain("laneUnderBreakEvenPay(");
    }
  });
});

describe("2: Julia's step on the paper", () => {
  it("both paper blocks turn the panel tokens to paper and text on the accent to paper; the plates keep their own words", () => {
    const page = src("page.html");
    expect(page).toContain(":is(.delivered, .monthcard) { --bg-primary: var(--paper); --bg-secondary: #e8d9c2; --bg-panel: var(--paper); --bg-input-alt: #e8d9c2; --text-on-accent: var(--paper); }");
    // Page batch P33: the plates keep their own enamel and label colours on the paper, so no button takes the paper's colour.
    expect(page).not.toContain(".btn:where(:not(.ghost, .primary, .tabs .btn, .seg .btn, .speeds .btn)), html[data-kit] :is(.delivered, .monthcard) .btn.danger");
    expect(page).toContain(".btn:where(.primary, .on):where(:not(.ghost, .tabs .btn)) { --pl: var(--plate-primary); --pl-hover: var(--plate-primary-hover); --pl-press: var(--plate-primary-press); color: var(--plate-on-lit);");
    // The card the step sits in takes the panel token (so the paper's, inside it).
    expect(page).toContain(".card { background: var(--bg-panel);");
    expect(src("ui", "panels", "Rolling.tsx")).toContain('<StepMoment only="paid" />');
  });
});

describe("3: the lease line says how the minimum gets paid", () => {
  it("none, part and all paid; another share; the sheet's unpaid is the card's minimum less its paid", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const closes = weekClosesAt(w);
    expect(truck.lease).toBe("npc");
    expect(PENDING.leasedMinimum(false, "25%", "0", "318", "Mon 00:00")).toBe("Leased: the lessor keeps 25% · this week's minimum 0 of 318 paid · the lessor's 25% of each load goes toward it · the rest comes out of cash when the week closes, Mon 00:00");
    expect(PENDING.satRent("0", "318", "Mon 00:00", "25%")).toBe("This week's lease minimum: 0 of 318 paid · the lessor's 25% of each load goes toward it · the rest comes out of cash when the week closes, Mon 00:00.");
    expect(PENDING.homeMinimumDue("Mon 00:00", "318")).toBe("The 318 still owed on the lease minimum is due Mon 00:00.");
    await withGame(g, () => {
      // None paid.
      truck.leaseShareWeekFd = 0;
      // Page batch P20, item 10: the minimum in the ledger's cents first, the figure the week's close posts.
      const m = Math.round(ledgerFd(weekRent(w, truck)!.minimumFd));
      const min = fdFull(m);
      expect(leaseLine(w, truck)).toBe(`Leased: the lessor keeps 25% · this week's minimum 0 of ${min} paid · the lessor's 25% of each load goes toward it · the rest comes out of cash when the week closes, ${closes}`);
      expect(satRentLine(w, truck)).toBe(`This week's lease minimum: 0 of ${min} paid · the lessor's 25% of each load goes toward it · the rest comes out of cash when the week closes, ${closes}.`);
      // Part paid: the sheet's "N still unpaid" is the card's minimum less its paid, as shown. Page batch P22, item 3: the
      // unpaid from the ledger's cents (318.50 less 166.40 is 152.10: 152), the paid the minimum less it (167).
      truck.leaseShareWeekFd = 166.4;
      expect(leaseLine(w, truck)).toContain(`this week's minimum ${fdFull(m - 152)} of ${min} paid · the lessor's 25% of each load goes toward it`);
      const l = loadFrom(g, truck, truck.hub, { bookNow: 3, ceiling: 4 });
      expect(creditWhole(w, truck, l)).toBe(152);
      expect(rentCreditLine(w, truck, l)).toContain("You owe 152 of that anyway");
      // The sheet's cash takes that same whole figure off (at most the lessor's share of the load): a cent more paid moves neither.
      const row = rowOf(g, c, truck, l);
      const cash = sheetCashOf(w, c, truck, row)!.cash;
      truck.leaseShareWeekFd = 166.3;
      expect(creditWhole(w, truck, l)).toBe(152);
      expect(sheetCashOf(w, c, truck, row)!.cash).toBe(cash);
      truck.leaseShareWeekFd = 167.6;
      if (151 <= l.bookNow * l.miles * w.cfg.costs.npcLeaseShareOfGross) expect(sheetCashOf(w, c, truck, row)!.cash).toBe(cash + 1);
      // All paid: the line as it was.
      truck.leaseShareWeekFd = 1e9;
      expect(leaseLine(w, truck)).toBe("Leased: the lessor keeps 25% · this week's minimum met");
      // Another share: the lease's own.
      truck.leaseShareWeekFd = 0;
      w.cfg = { ...w.cfg, costs: { ...w.cfg.costs, npcLeaseShareOfGross: 0.3 } };
      expect(leaseLine(w, truck)).toContain("the lessor keeps 30% · this week's minimum 0 of");
      expect(leaseLine(w, truck)).toContain("· the lessor's 30% of each load goes toward it ·");
      expect(satRentLine(w, truck)).toContain("· the lessor's 30% of each load goes toward it ·");
      w.cfg = { ...w.cfg, costs: { ...w.cfg.costs, npcLeaseShareOfGross: 0.25 } };
    });
  }, 120_000);

  it("Home time rows: the minimum still due when the days off run past the close; nothing when paid, short or not leased", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const hub = w.net.hubs.findIndex((h) => h.id === "DAL");
    truck.hub = hub;
    truck.place = placeOfHub(hub);
    await withGame(g, () => {
      truck.leaseShareWeekFd = 0;
      const min = Math.round(Number(leaseLine(w, truck)!.match(/0 of ([\d,]+) paid/)![1]!.replace(/,/g, "")));
      const due = `The ${fdFull(min)} still owed on the lease minimum is due ${weekClosesAt(w)}.`;
      // Days off long enough to pass the close (it is at most 7 days off): idle row and after this run.
      const idle = homeTap(w, c, truck, "days", 8);
      // Page batch P16, item 8: the row in the button's words.
      expect(idle.ask).toMatch(/^Run it home for 8 days off\? .* mi empty · .*\. The [\d,]+ still owed on the lease minimum is due /);
      expect(idle.ask.endsWith(due)).toBe(true);
      const after = afterHomeTap(w, c, truck, "days", 8);
      expect(after.ask).toMatch(/^Head home after this (load|run) for 8 days off\? /);
      // Page batch P20, item 8: where calling off is on (labor.homeRun.callOff), the row says it can be, until the days off start.
      expect(after.ask).toContain(`. ${due} ${homeCallOffOn(w, c) ? "You can call it off until the days off start." : "You can't call it off later."}`);
      // The minute the days off end, against the close: before it, nothing.
      expect(homeMinimumDue(w, truck, weekCloseT(w) + 1)).toBe(due);
      expect(homeMinimumDue(w, truck, weekCloseT(w))).toBeNull();
      expect(homeMinimumDue(w, truck, w.t)).toBeNull();
      // Paid: nothing added.
      truck.leaseShareWeekFd = 1e9;
      expect(homeTap(w, c, truck, "days", 8).ask).not.toContain("lease minimum");
      expect(afterHomeTap(w, c, truck, "days", 8).ask).not.toContain("lease minimum");
      // Part paid: the card's minimum less its paid. Page batch P22, item 3: the unpaid from the ledger's cents (318.50 less
      // 100.40 is 218.10: 218).
      truck.leaseShareWeekFd = 100.4;
      expect(homeMinimumDue(w, truck, weekCloseT(w) + 1)).toBe(`The 218 still owed on the lease minimum is due ${weekClosesAt(w)}.`);
      // The truck's own: nothing.
      truck.lease = "owned";
      expect(homeMinimumDue(w, truck, weekCloseT(w) + 1)).toBeNull();
      expect(homeTap(w, c, truck, "days", 8).ask).not.toContain("lease minimum");
      // The work row never carries it.
      truck.lease = "npc";
      truck.leaseShareWeekFd = 0;
      expect(homeTap(w, c, truck, "work", 8).ask).not.toContain("lease minimum");
    });
  }, 120_000);
});

describe("4: the chip names two costs; Money counts the idle fuel", () => {
  it("one, two and three costs", () => {
    const one = mergeCost(null, 41, "settlement fee", 1_000);
    expect(costChipText(one)).toBe(MENUS.costChipOne("41", "settlement fee"));
    // Two: both named with their figures, the largest first, whichever came first.
    const two = mergeCost(mergeCost(null, 30, "per diem", 1_000), 32, "fuel while idle", 1_000 + MERGE_MS);
    expect(costChipText(two)).toBe("−62 FD · fuel while idle 32 · per diem 30");
    expect(PENDING.costChipTwo("62", "fuel while idle", "32", "per diem", "30")).toBe("−62 FD · fuel while idle 32 · per diem 30");
    // Two trucks' idle fuel is one word: with per diem, still two named.
    const trucks = mergeCost(mergeCost(mergeCost(null, 32, "fuel while idle", 0), 32, "fuel while idle", 10), 30, "per diem", 20);
    expect(costChipText(trucks)).toBe("−94 FD · fuel while idle 64 · per diem 30");
    // Three or more: the count.
    const three = mergeCost(mergeCost(one, 120, "fuel", 1_000 + MERGE_MS), 51, "tolls", 1_000 + MERGE_MS + 10);
    expect(costChipText(three)).toBe("−212 FD · 3 costs");
    expect(src("ui", "TopBar.tsx")).toContain("{costChipText(chip)}");
    // The chip's word by the entry's ref: idle at the day's end, a night's rest on the road, fuel on the road.
    expect(costChipWord("fuel", "idle:3")).toBe("fuel while idle");
    expect(costChipWord("fuel", "rest:3")).toBe("fuel while resting");
    expect(costChipWord("fuel", "load:3")).toBe("fuel");
    // The chip starts at the cash box's left edge; on a phone it hangs from the top bar and wraps inside the screen.
    const page = src("page.html");
    expect(page).toContain(".costchip { position: absolute; top: calc(100% + 6px); left: 0; z-index: 25; white-space: nowrap;");
    expect(page).toContain("  .cashwrap { position: static; }");
    expect(page).toContain("  .costchip { left: 8px; max-width: calc(100% - 16px); white-space: normal; text-align: left; }");
  });

  it("Money's row: the week's idle fuel so far, shown once any; none before", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    expect(idleFuelWeek(w, c)).toBe(0);
    // The engine's own posting at the day's end (step.ts: an idle truck with a driver seated) lands in the week's figure.
    expect(truck.status).toBe("idle");
    expect(truck.driverId).toBeTruthy();
    for (let h = 0; h < 30; h++) g.stepHour();
    const week = Math.floor(dayOf(w.t, w.cfg) / 7);
    const fd = idleFuelWeek(w, c);
    if (truck.status === "idle") expect(fd).toBeGreaterThan(0);
    // A posting by hand adds to it; a new week starts it again.
    w.ledger.post(w.t, `co:${c.id}`, "sink:idle_fuel", 10, `idle:${truck.id}`);
    expect(idleFuelWeek(w, c)).toBeCloseTo(fd + 10, 6);
    w.t = (week + 1) * 7 * w.cfg.time.gameMinutesPerDay + 60;
    expect(idleFuelWeek(w, c)).toBe(0);
    expect(PENDING.moneyIdleFuel).toBe("Fuel while idle or resting");
    expect(PENDING.moneyIdleFuelValue("32")).toBe("32 FD so far");
    // Page batch P16, item 9: on the driver's days off too.
    expect(PENDING.moneyIdleFuelNote).toBe("You pay this at the end of each day for a truck that sits idle with a driver on it, even on the driver's days off, and for each night's rest on the road.");
    // A night's rest on the road posts to the same sink on its own ref: the week's figure counts it too.
    w.t = week * 7 * w.cfg.time.gameMinutesPerDay + 120;
    const before = idleFuelWeek(w, c);
    w.ledger.post(w.t, `co:${c.id}`, "sink:idle_fuel", 7, `rest:${truck.id}`);
    expect(idleFuelWeek(w, c)).toBeCloseTo(before + 7, 6);
    const money = src("ui", "panels", "Money.tsx");
    expect(money).toContain("[PENDING.moneyIdleFuel, PENDING.moneyIdleFuelValue(fdFull(idleFuel))]");
    expect(money).toContain("...(idleFuel >= 0.5");
  }, 120_000);
});

describe("5: the Next load card's Book now gives the profit", () => {
  it("the sheet's words, rate then the card's profit", () => {
    expect(CHIP.book("4.58", "+325")).toBe("Book now · 4.58/mi · +325");
    const card = src("ui", "LimitsUI.tsx");
    expect(card).toContain("{CHIP.book(rateShown(l, l.bookNow), profitSigned(x.netFd))}");
    // The card's own Profit line takes the same figure.
    expect(card).toContain("PENDING.nextCardNet(profitSigned(x.netFd), nextTakes(x),");
    expect(card).not.toContain("PENDING.nextCardBook(");
    // The longest it can read fits a phone's card on one line (28 characters at the button's 11 px).
    expect(CHIP.book(rateShown({ bookNow: 12.34, ceiling: 30 } as Load, 12.34), profitSigned(-12_345)).length).toBeLessThanOrEqual(30);
  });
});

describe("6: the after-this-run rows", () => {
  it("the run's cost from the job's end, by the idle row's estimate; both close 'Once set, it can't be called off.'", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, { bookNow: 3, ceiling: 4 });
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
    await withGame(g, () => {
      const job = queuedJob(w, c, truck);
      const run = afterRunHome(w, c, truck)!;
      // The idle row's estimate for the same run, the truck standing at the job's end.
      const there = { ...truck, hub: l.dest, place: l.destPlace, status: "idle" } as Truck;
      const idle = emptyRun(w, there, l.dest, c.homeHub);
      expect(run.fd).toBe(idle.fd);
      expect(run.cash).toBe(idle.cash);
      expect(run.mi).toBe(fdFull(emptyRunCost(w, there, l.dest, c.homeHub).mi));
      const x = afterHomeTap(w, c, truck, "work", homeDaysOf(w, c));
      expect(x.ask).toBe(`Run it home after this ${truck.loadId !== null ? "load" : "run"}, then keep working? It runs home empty once a job ends with no load booked ahead: from ${job.end} about ${job.mi} mi, about ${idle.fd} FD from cash. You can't call it off later.`);
      const days = homeDaysOf(w, c);
      expect(afterHomeTap(w, c, truck, "days", days).ask.endsWith(`. ${homeCallOffOn(w, c) ? "You can call it off until the days off start." : "You can't call it off later."}`)).toBe(true);
      expect(afterHomeTap(w, c, truck, "days", days).ask).not.toContain("You can't call it off");
    });
    expect(PENDING.afterHomeConfirm("Ravenna", "145", "130", true)).toBe("Run it home after this run, then keep working? It runs home empty once a job ends with no load booked ahead: from Ravenna about 145 mi, about 130 FD from cash. You can't call it off later.");
    expect(PENDING.afterHomeConfirm("Ravenna", "145", "130", false)).toBe("Run it home after this run, then keep working? It runs home empty once a job ends with no load booked ahead: from Ravenna about 145 mi, about 130 FD. You can't call it off later.");
  }, 120_000);
});

describe("7: Julia after the first delivery", () => {
  it("the designed order: the dispatcher's step after the first delivery, the reload after the second", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const ids = walkSteps(GAME_RUN).map((s) => s.id);
    expect(ids.indexOf("orders")).toBeLessThan(ids.indexOf("paid"));
    expect(ids.indexOf("paid")).toBeLessThan(ids.indexOf("reload"));
    const waits = (s: { id: string }) => s.id === "orders" && ordersWait(w, c, false);
    // One delivery, the truck idle and empty, the dispatcher off: the dispatcher's step.
    c.firstHandBidDay = 0;
    c.delivered = 1;
    expect(truck.status).toBe("idle");
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits).step?.id).toBe("orders");
    // Two delivered, the dispatcher on: the reload, with the truck idle and nothing picked.
    c.delivered = 2;
    expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits).step?.id).toBe("reload");
  }, 120_000);

  it("the two strings", async () => {
    const { g, c } = await game();
    const steps = walkSteps(GAME_RUN);
    const costs = stepText(steps.find((s) => s.id === "costs")!, g.w, c).say.join(" ");
    expect(costs).toContain("The Money tab shows this week's costs and your cash day by day. Read it weekly, like an executive, with tea.");
    expect(costs).not.toContain("twenty days");
    const haul = stepText(steps.find((s) => s.id === "haul")!, g.w, c).say.join(" ");
    // Page batch P17, item 10(b): shorter, the ETA still on the truck's card.
    expect(haul).toContain("The ETA on its card counts the wait.");
    expect(haul).not.toContain("Fleet card");
  }, 120_000);
});

describe("8: the load sheet's money list on a phone", () => {
  it("a sentence row stacks under its label; no value under 140 px on the sheet", () => {
    const page = src("page.html");
    expect(page).toContain(".loadsheet .kv { grid-template-columns: minmax(0, max-content) minmax(140px, 1fr); }");
    expect(page).toContain(".kv > dt.kvlead, .kv > dd.kvunder { grid-column: 1 / -1; }");
    const bits = src("ui", "bits.tsx");
    expect(bits).toContain('class={wide === "stack" ? "kvlead" : undefined}');
    expect(bits).toContain('class={wide === "stack" ? "kvunder" : undefined}');
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain('(clearsTiming(w, l) ? "stack" : false) as "stack" | false');
  });
});

describe("9: Send to", () => {
  it("the option at 0 loads; the row says nothing there pays, else as before", async () => {
    expect(PENDING.exitToShort("Pittsburgh, PA", "323", "453", 0)).toBe("Pittsburgh, PA · 323 mi · 453 FD · 0 loads pay");
    expect(PENDING.exitToShort("Pittsburgh, PA", "323", "453", 1)).toBe("Pittsburgh, PA · 323 mi · 453 FD · 1 load pays");
    expect(PENDING.exitToShort("Pittsburgh, PA", "323", "453", 2)).toBe("Pittsburgh, PA · 323 mi · 453 FD · 2 loads pay");
    const { g } = await sitting();
    const w = g.w;
    const hub = w.net.hubs.findIndex((h) => h.id === "PIT");
    const none = runTap(w, { hub, mi: "323", fd: "453", cash: true, pays: 0 });
    expect(none.ask).toBe(`Send it to ${hubWithState(w, hub)}? 323 mi empty · about 453 FD from cash. Nothing there pays this truck today.`);
    const two = runTap(w, { hub, mi: "323", fd: "453", cash: true, pays: 2 });
    expect(two.ask).toBe(`Send it to ${hubWithState(w, hub)}? 323 mi empty · about 453 FD from cash`);
    expect(runTap(w, { hub, mi: "323", fd: "453", cash: true }).ask).toBe(two.ask);
    expect(none.sig).not.toBe(two.sig);
    const page = src("page.html");
    expect(page).toContain(".sendselect { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }");
    expect(page).toContain(".movebtn > .fig { margin: 0; }");
    expect(src("ui", "panels", "Fleet.tsx")).toContain("pays: runs.find((x) => x.i === hub)?.pays ?? null");
  }, 120_000);
});

describe("10: the log's words for a round with no bid", () => {
  it("at reach 0, at the set reach and at an eased reach", async () => {
    for (const [emptyMi, idleH] of [[0, 0], [180, 0], [180, 50]] as const) {
      const { g, c, truck } = await sitting(5_353, emptyMi);
      const w = g.w;
      clearBoard(g);
      truck.idleSinceT = w.t - idleH * 60;
      truck.sitSinceT = undefined;
      const no = truckNumber(w, truck);
      await withGame(g, () => {
        // Page batch P17, item 8(b): an entry without the reach it used, the plain words.
        const plain = { kind: "noBid" as const, t: w.t - 1, round: w.round, truckId: truck.id, cause: "nothing" as const, loads: 0 };
        expect(noBidLine(w, c, plain)).toBe(`${whenAt(w, w.t - 1)} · Truck ${no}: no bid. No load it can haul in reach.`);
        // Page batch P19, item 3: the engine's entry keeps the reach it used (dispatcher.limits.record), and the line gives it.
        const lim = Math.round(reachLimit(w, c, truck)!.currentMi);
        logNoBid(w, c, truck, { cause: "nothing", loads: 0 }, { reachMi: reachLimit(w, c, truck)!.currentMi });
        const line = didLines(w, c)[0]!;
        if (emptyMi === 0) {
          expect(line).toBe(`${whenAt(w, w.t)} · Truck ${no}: no bid. No load it can haul starts at the truck's location (empty miles 0).`);
        } else if (idleH === 0) {
          expect(lim).toBe(180);
          expect(line).toBe(`${whenAt(w, w.t)} · Truck ${no}: no bid. No load it can haul within 180 mi empty.`);
        } else {
          expect(lim).toBeGreaterThan(180);
          expect(line).toBe(`${whenAt(w, w.t)} · Truck ${no}: no bid. No load it can haul within ${fdFull(lim)} mi empty.`);
        }
        expect(line).not.toContain("for its trailer");
        // The figure is the entry's: the truck's clock started again after it changes nothing.
        truck.sitSinceT = w.t;
        expect(didLines(w, c)[0]).toBe(line);
      });
    }
  }, 300_000);
});

describe("11: Return lease says when it opens", () => {
  it("inside the term, on the day it opens, after it, and on a truck not on a second lease", async () => {
    const { g, truck } = await game();
    const w = g.w;
    const term = w.cfg.freeEntry.leases.minTermDays;
    const today = dayOf(w.t, w.cfg);
    truck.lease = "lessor";
    truck.leasedDay = today;
    expect(returnLeaseOpens(w, truck)).toBe(`You can return this lease from ${weekdayDate(today + term)}. It runs at least ${term} days.`);
    truck.leasedDay = today - term + 1;
    expect(returnLeaseOpens(w, truck)).toBe(`You can return this lease from ${weekdayDate(today + 1)}. It runs at least ${term} days.`);
    truck.leasedDay = today - term;
    expect(returnLeaseOpens(w, truck)).toBeNull();
    truck.leasedDay = today - term - 3;
    expect(returnLeaseOpens(w, truck)).toBeNull();
    truck.leasedDay = today;
    truck.lease = "owned";
    expect(returnLeaseOpens(w, truck)).toBeNull();
    truck.lease = "npc";
    expect(returnLeaseOpens(w, truck)).toBeNull();
    expect(PENDING.returnLeaseOpens("Thu Feb 8", 28)).toBe("You can return this lease from Thu Feb 8. It runs at least 28 days.");
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain('{t.lease === "lessor" && returnLeaseOpens(w, t) !== null ? (');
    expect(fleet).toContain('<span class="muted small returnopens">{returnLeaseOpens(w, t)}</span>');
  }, 120_000);
});

describe("12: a town's state", () => {
  it("a hub's own town takes the state of the place at the hub's coordinates", async () => {
    const { g } = await game();
    const w = g.w;
    const at = (id: string) => w.net.hubs.findIndex((h) => h.id === id);
    expect(hubWithState(w, at("EWR"))).toBe("Newark, NJ");
    expect(placeWithState(w, placeOfHub(at("EWR")))).toBe("Newark, NJ");
    const raw = buildNetwork(hubs, GAME_RUN);
    const changed: string[] = [];
    hubs.forEach((h, i) => {
      const p = PLACE_OF_HUB[i]!;
      const was = `${raw.places[p]!.name}, ${raw.places[p]!.state}`;
      const now = `${w.net.places[p]!.name}, ${w.net.places[p]!.state}`;
      if (raw.places[p]!.name !== h.name) expect(w.net.places[p]!.state).toBe(hubState(raw.places, h));
      if (raw.places[p]!.name !== h.name && raw.places[p]!.state !== w.net.places[p]!.state) changed.push(`${was} -> ${now}`);
    });
    expect(changed).toEqual(["New York City, NY -> Newark, NJ"]);
    expect(hubWithState(w, at("ONT"))).toBe("Ontario, CA");
    expect(hubWithState(w, at("OAK"))).toBe("Oakland, CA");
  }, 120_000);

  it("the words go on the page's copy: the economy's places, which a rule reads, keep the data's own name and state", async () => {
    const { g } = await game();
    const w = g.w;
    const ewr = w.net.hubs.findIndex((h) => h.id === "EWR");
    const p = PLACE_OF_HUB[ewr]!;
    const data = loadPlaces();
    // Two arrays: the economy's is never the page's, and every one of its places is the data's.
    expect(w.net.economy.places).not.toBe(w.net.places);
    expect(w.net.economy.places.length).toBe(w.net.places.length);
    w.net.economy.places.forEach((q, i) => {
      expect(q.name).toBe(data[i]!.name);
      expect(q.state).toBe(data[i]!.state);
    });
    expect([w.net.economy.places[p]!.name, w.net.economy.places[p]!.state]).toEqual(["New York City", "NY"]);
    expect([w.net.places[p]!.name, w.net.places[p]!.state]).toEqual(["Newark", "NJ"]);
    // The page's copy differs only in the words: same coordinates and market, place by place.
    w.net.places.forEach((q, i) => {
      const e = w.net.economy.places[i]!;
      expect([q.lat, q.lon, q.market, q.pop]).toEqual([e.lat, e.lon, e.market, e.pop]);
    });
    // The rule that reads a state (data flows.ts seasonMult, through marketMix and originWeights) gives the same answer for the
    // Newark hub's market every month and for every trailer, from buildNetwork alone and from newWorld's net.
    const raw = buildNetwork(hubs, GAME_RUN);
    const market = w.net.economy.places[p]!.market;
    for (let month = 0; month < 12; month++) {
      for (const eq of EQUIPMENT) {
        expect(marketMix(w.net.economy, market, eq, month)).toEqual(marketMix(raw.economy, market, eq, month));
        for (const c of commoditiesFor(eq)) expect(originWeights(w.net.economy, market, c, month)).toEqual(originWeights(raw.economy, market, c, month));
      }
    }
    expect(src("game.ts")).toContain("const net = { ...built, places };");
  }, 120_000);
});

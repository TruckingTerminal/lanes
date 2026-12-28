import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { emptyMiles, profitOverCredit, rentCreditFd, settlementShare, weekRent, whySits, type Company, type StandingOrder, type Truck } from "@lanes/engine";
import { fdFull } from "../src/format.js";
import { ledgerFd } from "../src/ledger.js";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, chipPair, clearsNear, rateShown, type BoardRow } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { exitsFor } from "../src/exits.js";
import { breakdown } from "../src/explain.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { checkIdleAlerts, idleWhy, satTitle, satTruck, satTrucks, todayIdleLine, wallAt } from "../src/logic.js";
import { payLine, payProfit, wholeLine, type PayLine } from "../src/rolling.js";
import {
  asidesFd,
  boardBeats,
  boardSaidAt,
  boardSaidLine,
  cashTerms,
  leaseLine,
  nothingPaysLine,
  reachIdleLine,
  reachSheetLine,
  rentCreditLine,
  rowYourPay,
  SAT_HOURS,
  satRentLine,
  weekClosesAt,
  setAsides,
  sheetCashLine,
  sitFigure,
  sitWays,
  wallReachMi,
  type SitWay,
} from "../src/sitsui.js";
import { limitsShown, placeWithState, waitShown } from "../src/limitsui.js";
import { feed, S, truckNo } from "../src/state.js";
import { ReachLine } from "../src/ui/SitsUI.js";
import { profitOfCard } from "../src/ui/panels/Rolling.js";
import { DISPATCHER } from "../src/copy.js";
import { off027 } from "./off027.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * A truck that sits, and the first board, on the page (the page batch C2, the director's rulings of 2026-12-07, and the
 * dispatcher preview's page batch of 2026-12-08: one money figure): your pay beside a profit, the board's line when
 * nothing pays, the week's minimum on the sheet, the truck card and the pay card, how
 * far the dispatcher looks, the card for a truck that has sat, and the explain sheets agreeing with the chip. Each part
 * shows only with its switch on for the world; with every switch off the page is as before.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const ALL_ON: Partial<Limits> = { enabled: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };

/** `cfg`: off027() for a test of the page as it was before ruleset 0.27.0 turned the dispatcher's switches on live. */
async function game(seed = 4_242, cfg?: EconomyConfig): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, cfg ?? GAME_RUN);
  const c = g.join("Sits Freight", "oo", "LAX")!;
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
const rowsOf = (g: TestGame, c: Company, t: Truck): BoardRow[] => boardRows(g.w, c, t, { dest: "any", maxDh: 300, query: "" });
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

describe("with every switch off the page is as before", () => {
  it("nothing new draws or moves", async () => {
    const { g, c, truck } = await game(4_242, off027(GAME_RUN));
    const w = g.w;
    expect(w.cfg.dispatcher.limits.enabled).toBe(false);
    expect(w.cfg.dispatcher.limits.rentCredit.enabled).toBe(false);
    expect(w.cfg.dispatcher.limits.reach.enabled).toBe(false);
    const rows = rowsOf(g, c, truck);
    expect(rows.length).toBeGreaterThan(0);
    await withGame(g, () => {
      for (const r of rows) {
        expect(rowYourPay(w, r)).toBeNull();
        expect(rentCreditLine(w, truck, r.l)).toBeNull();
        expect(sheetCashLine(w, c, truck, r)).toBeNull();
      }
      expect(nothingPaysLine(w, rows.map((r) => ({ ...r, profitBook: -1 })))).toBeNull();
      expect(leaseLine(w, truck)).toBeNull();
      expect(boardBeats(w, truck, true)).toBeNull();
      // The chip keeps its cash figure on a leased truck with the limits off.
      expect(chipPair(w, truck, 100, 1000, 50).held).toBeGreaterThan(0);
      expect(reachIdleLine(w, c, truck)).toBeNull();
      expect(wallReachMi(w, c, truck)).toBe(300);
      expect(sitFigure(w, truck)).toBeNull();
      truck.idleSinceT = w.t - (SAT_HOURS + 1) * 60;
      expect(satTruck(truck)).toBe(false);
      expect(satTrucks()).toEqual([]);
      expect(ReachLine({ t: truck })).toBeNull();
      // The board-said record with nothing switched on keeps the old line.
      expect(boardSaidAt(w, truck, rows[0]!.l, rows[0]!.be, { credit: null, drawFd: 100, asides: { runFd: 1, repairsFd: 1, insuranceFd: 1 } }, undefined)).toBeNull();
      // The profit sheet's lessor row is the old one, and the break-even sheet has no rent row.
      const ctx = { loadId: rows[0]!.l.id, truckId: truck.id };
      const chip = breakdown(w, c, "board.profitChip", ctx)!;
      expect(chip.rows.some((x) => x.label === PENDING.lessorOfMargin(`${Math.round(w.cfg.costs.npcLeaseShareOfGross * 100)}%`))).toBe(true);
      expect(chip.how).toBeUndefined();
      expect(breakdown(w, c, "truck.breakEven", ctx)!.rows.some((x) => /lease minimum you owe anyway/.test(x.label))).toBe(false);
    });
    // The pay line with no rent: no rent key, exactly as before.
    const l = rows[0]!.l;
    const gross = l.bookNow * l.miles;
    const before = { emptyMi: 20, depositFd: truck.depositFd ?? 0 };
    const a = payLine(w, truck, l, gross, gross * 0.6, before);
    expect("rent" in a).toBe(false);
    expect(payLine(w, truck, l, gross, gross * 0.6, before, undefined)).toEqual(a);
    expect("rent" in wholeLine(a)).toBe(false);
  }, 120_000);
});

describe("one money figure: your pay beside every profit (ruling 1 of 2026-12-08, dispatcher.limits.enabled)", () => {
  it("your pay is the row's own draw, never added to the profit; the chip carries no cash", async () => {
    const { g, c, truck } = await game();
    withLimits(g, { enabled: true });
    const rows = rowsOf(g, c, truck);
    let n = 0;
    for (const r of rows) {
      expect(r.draw).toBeGreaterThan(0);
      expect(rowYourPay(g.w, r)).toBe(r.draw);
      // The chip's one figure: its cash is its profit, nothing held beside it.
      const pair = chipPair(g.w, truck, r.profitBook, r.l.bookNow * r.l.miles, r.draw);
      expect(pair).toEqual({ profit: r.profitBook, cash: r.profitBook, held: 0 });
      n++;
    }
    expect(n).toBeGreaterThan(0);
    // A truck the owner doesn't drive (no draw) shows none.
    expect(rowYourPay(g.w, { ...rows[0]!, draw: 0 })).toBeNull();
    // No "take home" and no chip cash left on the board's card or the sheet.
    const b = src("ui", "panels", "Board.tsx");
    expect(b).not.toMatch(/takeHome|rowTakeHome/);
    expect(b).toContain("PENDING.yourPayChip(");
  }, 120_000);

  it("the board's line when nothing pays, and Julia's beats on an all-red first board", async () => {
    const { g, c, truck } = await game();
    withLimits(g, { enabled: true });
    const rows = rowsOf(g, c, truck);
    const losing = rows.map((r) => ({ ...r, block: null, profitBook: -10 }));
    expect(nothingPaysLine(g.w, losing)).toBe(PENDING.boardNothingPaysYourPay);
    expect(nothingPaysLine(g.w, losing.map((r) => ({ ...r, draw: 0 })))).toBe(PENDING.boardNothingPays);
    // One load at a profit, or none open to the truck: no line.
    expect(nothingPaysLine(g.w, [...losing, { ...losing[0]!, profitBook: 5 }])).toBeNull();
    expect(nothingPaysLine(g.w, losing.map((r) => ({ ...r, block: "Closed" })))).toBeNull();
    expect(nothingPaysLine(g.w, [])).toBeNull();
    // P4: "All red? Breathe." rides in her chip beat when nothing is green, and her first-load beat promises no green chip.
    const red = boardBeats(g.w, truck, true)!;
    expect(red.chip).toContain("All red? Breathe.");
    expect(red.first).toBe(PENDING.iuliiaBoardFirstAllRed);
    expect(red.first).not.toContain("green chip");
    const some = boardBeats(g.w, truck, false)!;
    expect(some.chip).not.toContain("All red");
    expect(some.first).toBeNull();
    expect(some.chip).toContain("your pay as the driver");
    // A hired driver's truck: her all-red line (the owner's pay still comes) stays out; the first-load beat still promises no green chip.
    const hired = boardBeats(g.w, { ...truck, driverId: 0 }, true)!;
    expect(hired.chip).not.toContain("All red");
    expect(hired.chip).not.toContain("your pay");
    expect(hired.first).toBe(PENDING.iuliiaBoardFirstAllRed);
    // The board says what it showed; the walkthrough's beats read it (no once-line the caption could swallow).
    expect(src("ui", "panels", "Board.tsx")).toContain("boardShown.allRed");
    expect(src("ui", "Walkthrough.tsx")).toContain("boardBeats(");
  }, 120_000);
});

describe("the week's rent (ruling 1, dispatcher.limits.rentCredit)", () => {
  it("the sheet's line under break-even and the truck card's line read the engine's credit and week", async () => {
    // The credit alone first, the limits off: the page as it was before 0.27.0 switched them on together.
    const { g, c, truck } = await game(4_242, off027(GAME_RUN));
    withLimits(g, { rentCredit: { enabled: true, share: 1 } });
    const r = rowsOf(g, c, truck)[0]!;
    const credit = rentCreditFd(g.w, truck, r.l)!;
    expect(credit).toBeGreaterThan(0.5);
    // Page batch P20, item 10: the unpaid minimum in the ledger's cents first (ledger.ts ledgerFd), as the week's close posts it.
    expect(rentCreditLine(g.w, truck, r.l)).toBe(PENDING.rentCreditSheet(`${Math.round(g.w.cfg.costs.npcLeaseShareOfGross * 100)}%`, Math.round(ledgerFd(credit)).toLocaleString("en-US")));
    // The truck card's one line needs the limits on too.
    expect(leaseLine(g.w, truck)).toBeNull();
    withLimits(g, ALL_ON);
    const wk = weekRent(g.w, truck)!;
    // Page batch P20, item 10: the minimum in the ledger's cents first (ledger.ts ledgerFd), as the week's close posts it.
    const minWk = Math.round(ledgerFd(wk.minimumFd));
    const paid = Math.round(wk.paidFd) >= minWk ? null : Math.round(wk.paidFd).toLocaleString("en-US");
    // Page batch P12, item 10: while part is unpaid, when the rest leaves cash (the week's close).
    const closes = paid === null ? null : weekClosesAt(g.w);
    expect(leaseLine(g.w, truck)).toBe(PENDING.leasedMinimum(truck.lease === "lessor", `${Math.round(g.w.cfg.costs.npcLeaseShareOfGross * 100)}%`, paid, minWk.toLocaleString("en-US"), closes));
    // Page batch P13, item 3: and, while part is unpaid, that the lessor's share of each load pays it.
    expect(satRentLine(g.w, truck)).toBe(PENDING.satRent(paid, minWk.toLocaleString("en-US"), closes, `${Math.round(g.w.cfg.costs.npcLeaseShareOfGross * 100)}%`));
    // Capped: never "X of Y" with X over Y.
    expect(PENDING.leasedMinimum(false, "25%", null, "318")).toContain("minimum met");
    expect(PENDING.satRent(null, "318")).toBe("This week's lease minimum: met.");
  }, 120_000);

  it("the pay card's two rows: the rows add, line by line, to Yours in whole FD, with and without them", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const s = w.cfg.costs.npcLeaseShareOfGross;
    const addsUp = (x: PayLine) => {
      const rent = x.rent ?? 0;
      const above = x.load + x.detention - x.fuel - x.tolls - x.driver - x.upkeep - x.lessor + rent - x.settlement - x.draw;
      expect(above).toBe(payProfit(x));
      expect(payProfit(x) - x.held + x.draw - rent).toBe(x.yours);
      for (const v of [x.load, x.fuel, x.tolls, x.driver, x.upkeep, x.lessor, x.settlement, x.held, x.draw, x.yours, rent]) expect(Number.isInteger(v)).toBe(true);
    };
    for (const r of rowsOf(g, c, truck).slice(0, 12)) {
      const gross = r.l.bookNow * r.l.miles + 0.37;
      const cost = gross * (s + settlementShare(w.cfg)) + 0.41 * r.l.miles + 13.3;
      const before = { emptyMi: 37, depositFd: (truck.depositFd ?? 0) - 40.6 };
      const plain = wholeLine(payLine(w, truck, r.l, gross, cost, before));
      addsUp(plain);
      // The whole share owed anyway: the rent row reads the lessor's row.
      const whole = wholeLine(payLine(w, truck, r.l, gross, cost, before, gross * s));
      expect(whole.rent).toBe(whole.lessor);
      addsUp(whole);
      // Part of it: its own figure; the rows the old card had are the same figures.
      const part = wholeLine(payLine(w, truck, r.l, gross, cost, before, 68.4));
      expect(part.rent).toBe(68);
      addsUp(part);
      expect({ ...part, rent: undefined }).toEqual({ ...plain, rent: undefined });
      // The profit counts the rent owed anyway; Yours, the cash the load moved, doesn't move.
      expect(payProfit(part)).toBe(payProfit(plain) + 68);
      expect(part.yours).toBe(plain.yours);
    }
    // Never more than the lessor's share; nothing at 0.
    const l = rowsOf(g, c, truck)[0]!.l;
    expect(payLine(w, truck, l, 1000, 600, { emptyMi: 0, depositFd: truck.depositFd ?? 0 }, 9999).rent).toBe(1000 * s);
    expect("rent" in payLine(w, truck, l, 1000, 600, { emptyMi: 0, depositFd: truck.depositFd ?? 0 }, 0)).toBe(false);
    // The limits' card (ProfitCard) ends on Profit: its rows add to it, the lessor's row past the minimum when one is owed,
    // and its cash line adds to Yours: the profit, plus your pay, less the hold and the minimum.
    for (const r of rowsOf(g, c, truck).slice(0, 6)) {
      const gross = r.l.bookNow * r.l.miles;
      const x = wholeLine(payLine(w, truck, r.l, gross, gross * 0.7, { emptyMi: 25, depositFd: truck.depositFd ?? 0 }, 90.2));
      expect(profitOfCard(x, true)).toBe(payProfit(x));
      expect(profitOfCard(x, true) + x.draw - x.held - (x.rent ?? 0)).toBe(x.yours);
      const y = wholeLine(payLine(w, truck, r.l, gross, gross * 0.7, { emptyMi: 25, depositFd: truck.depositFd ?? 0 }));
      expect(profitOfCard(y, false)).toBe(payProfit(y));
      expect(profitOfCard(y, false) + y.draw - y.held).toBe(y.yours);
    }
    // The cash line's terms in the amendment's order, each at 0 left out.
    expect(cashTerms(347, 247, 206, null)).toBe("the profit, plus your pay 347, minus 247 held toward your own truck, still yours (see Money) and 206 to the lessor toward this week's lease minimum");
    expect(cashTerms(0, 0, 206, null)).toBe("the profit, minus 206 to the lessor toward this week's lease minimum");
    expect(cashTerms(347, 0, 0, null)).toBe("the profit, plus your pay 347");
    expect(PENDING.sheetCash("−111", cashTerms(347, 247, 206, null))).toBe("Cash from this load, about −111: the profit, plus your pay 347, minus 247 held toward your own truck, still yours (see Money) and 206 to the lessor toward this week's lease minimum.");
    // The old card keeps its rows (the switch off); the new card reads the line's figures, with no cash figure before it.
    const card = src("ui", "panels", "Rolling.tsx");
    expect(card).toContain("if (d.limits) return <ProfitCard");
    expect(card.indexOf("PENDING.payProfit}")).toBeLessThan(card.indexOf("PENDING.payCash("));
    // The delivered event's own figure feeds it.
    expect(src("main.tsx")).toContain("e.rentOwedFd);");
  }, 120_000);

  it("what the board said: the figure, the set-asides the settlement doesn't charge, and the rent clause when the two differ", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    withLimits(g, ALL_ON);
    const r = rowsOf(g, c, truck)[0]!;
    const l = r.l;
    const cleared = l.clearedRate;
    l.clearedRate = l.bookNow;
    try {
      const asides = setAsides(w, c, truck, l, r.dh);
      // Each part is the break-even's own: the empty run after the drop, repairs on every mile, insurance's share.
      expect(asides.runFd).toBeGreaterThanOrEqual(0);
      expect(asides.repairsFd).toBeGreaterThanOrEqual(0);
      const at = { credit: 100, drawFd: 250, asides };
      const same = boardSaidAt(w, truck, l, r.be, at, 100)!;
      expect(same.fd).toBe(profitOverCredit(w.cfg, truck, l.bookNow, r.be, l.miles, 100));
      expect(same.rent).toBeNull();
      expect(same.dispatcher).toBe(false);
      const diff = boardSaidAt(w, truck, l, r.be, at, 30)!;
      expect(diff.rent).toEqual({ counted: 100, found: 30, newWeek: false });
      // Each side is capped at the lessor's share of the load, as the profit counts it: both over it, no clause.
      const shareFd = l.bookNow * l.miles * w.cfg.costs.npcLeaseShareOfGross;
      expect(shareFd).toBeGreaterThan(100);
      expect(boardSaidAt(w, truck, l, r.be, { ...at, credit: shareFd + 50 }, shareFd + 500)!.rent).toBeNull();
      expect(boardSaidAt(w, truck, l, r.be, at, shareFd + 500)!.rent).toEqual({ counted: 100, found: Math.round(shareFd), newWeek: false });
      // Page batch P11, item 8: the lease clause in two short sentences, the second its part of the gap.
      const text = boardSaidLine({ ...diff, fd: 12, asides: { runFd: 40.4, repairsFd: 0.2, insuranceFd: 9 } });
      expect(text).toBe("At booking, the board said +12, after setting aside 40 for the empty run after this load and 9 toward insurance. This card doesn't charge those; they come later. 70 less of the lessor's share than the board counted went toward this week's lease minimum. That puts profit 70 below the board's figure.");
      expect(boardSaidLine({ fd: -5, dispatcher: true, asides: { runFd: 0, repairsFd: 0, insuranceFd: 0 }, rent: null, bookedFd: 0 })).toBe("When your dispatcher booked it, the board said −5.");
      // The load sheet's cash estimate: the board's profit plus the set-asides, plus your pay, less the hold and the minimum.
      const line = sheetCashLine(w, c, truck, r)!;
      const credit = rentCreditFd(w, truck, l) ?? 0;
      const minimum = Math.min(Math.max(0, credit), l.bookNow * l.miles * w.cfg.costs.npcLeaseShareOfGross);
      // Each term in whole FD, the figure their sum (the set-aside named as a term).
      const cash = Math.round(r.profitBook) + Math.round(asidesFd(asides)) + Math.round(r.draw) - Math.round(r.heldBook) - Math.round(minimum);
      expect(line.startsWith(`Cash from this load, about ${cash < -0.5 ? "−" : "+"}${Math.abs(cash).toLocaleString("en-US")}: the profit`)).toBe(true);
      // The limits off: no record.
      withLimits(g, { enabled: false });
      expect(boardSaidAt(w, truck, l, r.be, at, 30)).toBeNull();
    } finally {
      l.clearedRate = cleared;
    }
    // Recorded at the board's Book now and bid, and at the list's.
    expect(src("ui", "panels", "Board.tsx").match(/S\.bookedSit\.set\(l\.id, bookedSitOf\(w, truck, r\)\);/g)?.length).toBe(2);
    expect(src("ui", "LimitsUI.tsx").match(/S\.bookedSit\.set\(l\.id, bookedSitOf\(w, t, x\.row\)\);/g)?.length).toBe(2);
  }, 120_000);
});

describe("reach (ruling 2, dispatcher.limits.reach)", () => {
  it("the truck card's idle line and the form's line read the engine's limit", async () => {
    // The reach alone first, the limits off: the page as it was before 0.27.0 switched them on together.
    const { g, c, truck } = await game(4_242, off027(GAME_RUN));
    withLimits(g, { reach: { enabled: true, perDay: 1, capMult: 2 } });
    // The dispatcher's first rules, set straight on the company so the sitting clock reads the truck's idle time alone.
    c.orders = PLAYER_DISPATCHER_ORDERS.map((o) => ({ ...o }));
    expect(truck.status).toBe("idle");
    truck.idleSinceT = g.w.t;
    expect(reachIdleLine(g.w, c, truck)).toBe(PENDING.reachIdle("150", "150", "soon"));
    truck.idleSinceT = g.w.t - 36 * 60;
    expect(reachIdleLine(g.w, c, truck)).toBe(PENDING.reachIdle("225", "150", "growing"));
    truck.idleSinceT = g.w.t - 60 * 60;
    expect(reachIdleLine(g.w, c, truck)).toBe(PENDING.reachIdle("300", "150", "widest"));
    // Page batch P9, item 5: the rate (reach.perDay 1: this far again a day, added by the hour) before the most it reaches.
    expect(reachSheetLine(g.w)).toBe("After a day idle, your dispatcher adds this distance again each day, a little every hour, up to twice this distance.");
    withLimits(g, { enabled: true });
    expect(reachSheetLine(g.w)).toBe("After a day idle, your dispatcher adds this distance again each day, a little every hour, up to twice this distance, and only inside your home region.");
    // The wall card reads the dispatcher's current limit with the limits on.
    expect(wallReachMi(g.w, c, truck)).toBe(300);
    truck.idleSinceT = g.w.t - 36 * 60;
    expect(wallReachMi(g.w, c, truck)).toBe(225);
    await withGame(g, () => {
      expect(wallAt(truck).rows).toBe(boardRows(g.w, c, truck, { dest: "any", maxDh: 225, query: "" }).length);
    });
    // The live reach (0.27.0): five times the figure, never past 800 mi.
    g.w.cfg = GAME_CONFIG;
    expect(reachSheetLine(g.w)).toBe("After a day idle, your dispatcher adds this distance again each day, a little every hour, up to 5 times this distance, never past 800 mi, and only inside your home region. If you set 800 mi, it stays at 800.");
  }, 120_000);
});

describe("a truck that has sat (ruling 3, dispatcher.limits.enabled)", () => {
  /** The limits on, the region anywhere and the floor `pct` over break-even, the first bid by hand behind it. */
  async function sitting(pct: number, region: number | null = null, cheapOut = false): Promise<{ g: TestGame; c: Company; truck: Truck }> {
    const x = await game();
    withLimits(x.g, { enabled: true });
    x.c.firstHandBidDay = 0;
    const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region");
    const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: pct, ...(cheapOut ? { cheapOut: true } : {}) }, { kind: "region", radiusMi: region }];
    expect(x.g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
    return x;
  }

  it("from a day idle the reason is one figure: the best load in reach against the floor, from the engine's whySits", async () => {
    const { g, c, truck } = await sitting(5);
    const why = whySits(g.w, truck);
    expect(why.load).not.toBeNull();
    expect(why.limit === "margin" || why.limit === "breakEven").toBe(true);
    const l = why.load!;
    const name = (p: number) => placeWithState(g.w, p);
    // Page batch P19, item 1: the card's clears figure is the board's present one (board.ts clearsNear at now); whySits
    // reads it at the next round's minute, and the time-weighted figure moves between the two.
    const clears = rateShown(l, clearsNear(g.w, l));
    const line = sitFigure(g.w, truck)!;
    // Page batch P6, A1: the ceiling a mile and what the trip makes or loses at it in FD (the engine's profit at the
    // ceiling), with its empty miles named; no floor a mile.
    const p = Math.round(why.profitAtCeilingFd);
    const dhMi = Math.round(emptyMiles(g.w, c, truck.place, l.originPlace));
    const dh = dhMi >= 1 ? fdFull(dhMi) : null;
    const ceiling = (Math.floor(l.ceiling * 100 + 1e-6) / 100).toFixed(2);
    // Page batch P24, item 1: a best load ready on a later day says the wait the engine adds to the floor (WhySits.readyWaitPerMile);
    // its ceiling at or over the floor, the wait alone holds it (sitShortWait).
    const wait = waitShown(why.readyWaitPerMile);
    const fw = PENDING.limitsFloorWords(Math.max(0, Math.round((why.floor / why.breakEven - 1) * 100)));
    expect(line).toBe(wait !== null && l.ceiling >= why.floor ? PENDING.sitShortWait(name(l.originPlace), name(l.destPlace), ceiling, fw, `${wait}/mi`) : p < 0 ? PENDING.sitShortLoss(name(l.originPlace), name(l.destPlace), ceiling, fdFull(-p), dh) : PENDING.sitShortUnder(name(l.originPlace), name(l.destPlace), ceiling, `+${fdFull(p)}`, dh, fw, wait !== null ? `${wait}/mi` : null));
    // The figure matches the board's own for that load: its break-even and what it usually clears near.
    const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 1_000, query: "" }).find((r) => r.l.id === l.id)!;
    expect(row.be).toBeCloseTo(why.breakEven, 9);
    expect(rateShown(l, row.clears)).toBe(clears);
    await withGame(g, () => {
      truck.idleSinceT = g.w.t - 12 * 60;
      expect(idleWhy(truck).why).not.toBe(line);
      truck.idleSinceT = g.w.t - 25 * 60;
      expect(idleWhy(truck).why).toBe(line);
    });
  }, 120_000);

  it("the region, and nothing in reach, say so", async () => {
    const r = await sitting(0, 0);
    const why = whySits(r.g.w, r.truck);
    if (why.limit === "region") expect(sitFigure(r.g.w, r.truck)).toContain("and your home region stops at 0 mi.");
    const n = await sitting(0);
    const keep = n.c.orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: 0 } : o));
    expect(n.g.act({ type: "set_standing_orders", orders: keep }).ok).toBe(true);
    const bare = n.g.w.net.places.findIndex((p, i) => i !== n.truck.place && p.market === n.truck.hub && ![...n.g.w.loads.values()].some((l) => l.originPlace === i));
    expect(bare).toBeGreaterThanOrEqual(0);
    n.truck.place = bare;
    expect(whySits(n.g.w, n.truck).limit).toBe("nothing");
    expect(sitFigure(n.g.w, n.truck)).toBe(PENDING.sitNothing("dry van", "0"));
  }, 120_000);

  it("at two days its one card goes first, with at most three ways out in the ruling's order", async () => {
    const { g, c, truck } = await sitting(5);
    await withGame(g, () => {
      // Two days on the clock and a bidding round where it stands (ruling 5).
      truck.idleRounds = 1;
      truck.idleSinceT = g.w.t - 47 * 60;
      expect(satTruck(truck)).toBe(false);
      truck.idleSinceT = g.w.t - (SAT_HOURS + 2) * 60;
      expect(satTruck(truck)).toBe(true);
      expect(satTitle(truck)).toBe(PENDING.satTitle(truckNo(truck.id), "2 d 2 h", placeWithState(g.w, truck.place)));
      const ways = sitWays(g.w, c, truck);
      expect(ways.length).toBeLessThanOrEqual(3);
      const why = whySits(g.w, truck);
      // (a) the best load, booked at Book now from its board row, with its profit and your pay.
      const book = ways.find((x): x is Extract<SitWay, { kind: "book" }> => x.kind === "book");
      if (book) {
        expect(ways[0]).toBe(book);
        expect(book.row.l.id).toBe(why.load!.id);
        expect(book.row.block).toBeNull();
        expect(book.payFd).toBe(rowYourPay(g.w, book.row));
      }
      // (c) the run, last: the run test's best hub, else the first way out.
      const run = ways.find((x): x is Extract<SitWay, { kind: "run" }> => x.kind === "run");
      if (run) expect(ways[ways.length - 1]).toBe(run);
      else expect(exitsFor(g.w, c, truck)).toEqual([]);
      // (b) the margin held it: the floor to break-even, saved as the form saves it; then that offer goes.
      const order = ways.find((x): x is Extract<SitWay, { kind: "order" }> => x.kind === "order");
      if (why.limit === "margin") {
        expect(order?.change).toBe("floor");
        expect(g.act({ type: "set_standing_orders", orders: order!.orders }).ok).toBe(true);
        expect(c.orders.find((x) => x.kind === "floor")).toEqual({ kind: "floor", breakEvenPlusPct: 0 });
        expect(sitWays(g.w, c, truck).find((x) => x.kind === "order" && x.change === "floor")).toBeUndefined();
      }
    });
  }, 120_000);

  it("the cheap way out is offered only when break-even holds the load within cheapOutShare, and never twice", async () => {
    const { g, c, truck } = await sitting(0);
    const why = whySits(g.w, truck);
    const order = sitWays(g.w, c, truck).find((x): x is Extract<SitWay, { kind: "order" }> => x.kind === "order");
    const within = why.limit === "breakEven" && why.load!.ceiling >= why.breakEven * (1 - g.w.cfg.dispatcher.limits.cheapOutShare);
    expect(order?.change === "cheapOut").toBe(within);
    if (order && within) {
      expect(order.label).toContain("Allow Cheap way out · it can lose up to ");
      expect(g.act({ type: "set_standing_orders", orders: order.orders }).ok).toBe(true);
      expect((c.orders.find((x) => x.kind === "floor") as { cheapOut?: boolean }).cheapOut).toBe(true);
    }
    const ticked = await sitting(0, null, true);
    expect(sitWays(ticked.g.w, ticked.c, ticked.truck).some((x) => x.kind === "order" && x.change === "cheapOut")).toBe(false);
  }, 120_000);
});

describe("the sheets agree with the chip (rentCredit on)", () => {
  it("the break-even sheet's parts add to the card's break-even with the credit's row; the profit sheet's rows to the chip", async () => {
    const { g, c, truck } = await game();
    withLimits(g, { rentCredit: { enabled: true, share: 1 } });
    const parse = (v: string) => Number(v.replace(/[^\d.−-]/g, "").replace("−", "-"));
    for (const r of rowsOf(g, c, truck).slice(0, 8)) {
      const ctx = { loadId: r.l.id, truckId: truck.id };
      const be = breakdown(g.w, c, "truck.breakEven", ctx)!;
      expect(be.total.value).toBe(`${r.be.toFixed(2)}/mi`);
      expect(be.rows.some((x) => /lease minimum you owe anyway/.test(x.label))).toBe(true);
      const chip = breakdown(g.w, c, "board.profitChip", ctx)!;
      expect(chip.total.value).toBe(`${r.profitBook < 0 ? "−" : ""}${Math.round(Math.abs(r.profitBook)).toLocaleString("en-US")} FD`);
      // The lessor's row, when there is one, says what it is (page batch P2, G10): with the credit covering the share that
      // break-even holds, the share of the whole load past the minimum; past it, the share of what the load pays over
      // break-even, and the row is that figure.
      const share = g.w.cfg.costs.npcLeaseShareOfGross;
      const lessor = chip.rows.find((x) => x.key === "pay.lessorShare");
      if (lessor?.label === PENDING.lessorOfMargin(`${Math.round(share * 100)}%`)) expect(Math.abs(parse(lessor.value) + share * (r.l.bookNow - r.be) * r.l.miles)).toBeLessThanOrEqual(1);
      else if (lessor) expect(lessor.label.startsWith(`Minus the lessor's ${Math.round(share * 100)}% of the whole load, past the `)).toBe(true);
      const sum = chip.rows.reduce((s, x) => s + parse(x.value), 0);
      expect(Math.abs(sum - r.profitBook)).toBeLessThanOrEqual(2);
    }
  }, 120_000);
});

describe("the profit sheet with the limits on (P5)", () => {
  it("whole FD rows, each signed, add to the chip; the heading names the loaded miles; the page's minus sign", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const parse = (v: string) => Number(v.replace(/[^\d+−-]/g, "").replace("−", "-"));
    for (const r of rowsOf(g, c, truck).slice(0, 10)) {
      const ctx = { loadId: r.l.id, truckId: truck.id };
      const chip = breakdown(g.w, c, "board.profitChip", ctx)!;
      expect(chip.rows.reduce((s, x) => s + parse(x.value), 0)).toBe(Math.round(r.profitBook));
      for (const x of chip.rows) expect(x.value).toMatch(/^[+−]\d/);
      expect(chip.how).toBe(PENDING.profitSheetHow(Math.round(r.l.miles).toLocaleString("en-US")));
      const be = breakdown(g.w, c, "truck.breakEven", ctx)!;
      for (const x of be.rows) expect(x.value).not.toMatch(/^-/);
    }
    expect(src("ui", "Explain.tsx")).toContain("b?.how ?? entry.how");
  }, 120_000);
});

describe("the idle line follows the switch (P8)", () => {
  it("a day's idle line saying the dispatcher is off goes when the idle clock restarts under a day", async () => {
    const { g, c, truck } = await game();
    c.firstHandBidDay = 0;
    c.orders = c.orders.filter((o) => o.kind !== "bid");
    S.game = g as never;
    try {
      const has = () => feed(g as never).ticker.find((x) => x.key === `idle:${truck.id}`)?.text;
      truck.status = "idle";
      truck.idleSinceT = g.w.t - 30 * 60;
      checkIdleAlerts();
      // Page batch P6, A7: with the limits on, Today's line is one line and the idle card carries the reason.
      if (limitsShown(g.w)) {
        // Page batch P9, item 6: the truck's own card is on the Truck tab (its title the one line), so Today has none.
        expect(has()).toBeUndefined();
        expect(todayIdleLine(truck)).toMatch(/: no load for \d/);
        expect(idleWhy(truck).why).toBe(DISPATCHER.offIdle);
      } else expect(has()).toContain(DISPATCHER.offIdle);
      // Switched on, and the truck's idle clock under a day: the line goes, never left saying the dispatcher is off.
      c.orders = PLAYER_DISPATCHER_ORDERS.map((o) => ({ ...o }));
      truck.idleSinceT = g.w.t - 2 * 60;
      checkIdleAlerts();
      expect(has()).toBeUndefined();
    } finally {
      S.game = null;
    }
  }, 120_000);
});

describe("everything on together keeps the config the page's", () => {
  it("the live config holds every switch on since 0.27.0, the reach at five times and 800 mi", () => {
    expect(GAME_CONFIG.dispatcher.limits.enabled).toBe(true);
    expect(GAME_CONFIG.dispatcher.limits.rentCredit.enabled).toBe(true);
    expect(GAME_CONFIG.dispatcher.limits.reach.enabled).toBe(true);
    expect(GAME_CONFIG.dispatcher.limits.reach.capMult).toBe(5);
    expect(GAME_CONFIG.dispatcher.limits.reach.capMi).toBe(800);
    // And off in the page's tests of the page as it was.
    const off = off027(GAME_RUN);
    expect([off.dispatcher.limits.enabled, off.dispatcher.limits.rentCredit.enabled, off.dispatcher.limits.reach.enabled]).toEqual([false, false, false]);
  });
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { dispatchLogOf, handReachMi, logDispatch, MANUAL_BID_MAX_DEADHEAD_MI, rentCreditFd, rentDueWeek, weeklyMinimumRentFd, type Company, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows } from "../src/board.js";
import { PENDING } from "../src/copy-pending.js";
import { formOf, ordersFrom } from "../src/dispatcherform.js";
import { breakdown } from "../src/explain.js";
import { TestGame, PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { bookFirstShown, defaultEmptyMi, didLine, firstOrders, ownEmptyMi, switchOnOrders } from "../src/limitsui.js";
import { boardSaidAt, boardSaidLine, bookedSitOf, cashTerms, dispatcherSaidAt, rentCreditLine, saidParts, setAsides, type BoardSaid, type CardFigures } from "../src/sitsui.js";
import { payLine, wholeLine } from "../src/rolling.js";
import { S } from "../src/state.js";
import { profitOfCard } from "../src/ui/panels/Rolling.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P3 of the dispatcher's set: H1 the hand reach is the truck's own (handReachMi) wherever the page reads it;
 * H2 a region pass gives its miles; H3 a load due in a later week says next week's minimum; H4 the first rules' empty miles
 * read dispatcher.limits.defaultEmptyMi; H5 a dispatcher's load gets the minimum clause from its entry's creditFd; H6 the
 * break-even sheet reads the empty miles from where the board row does; H7 the board-said line's figures add to the card's
 * profit. Each with the limits on; off, as before.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
const withCfg = (g: TestGame, f: (c: EconomyConfig) => EconomyConfig): void => {
  g.w.cfg = f(g.w.cfg);
};
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: { enabled: true, perDay: 1, capMult: 2 } };
const OFF: Partial<Limits> = { enabled: false, repositionPays: false };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 4_242): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P3 Freight", "oo", "LAX")!;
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
const bidding = (orders: readonly StandingOrder[], mi: number): StandingOrder[] => orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: mi } : o));
const emptyOf = (orders: readonly StandingOrder[]): number[] => orders.filter((o) => o.kind === "bid" || o.kind === "bookNow" || o.kind === "contracts").map((o) => (o as { maxDeadheadMi: number }).maxDeadheadMi);
/**
 * A load whose share can only post in the week after the clock's (standingOrders.ts rentDueWeek): ready a week from now,
 * its "Deliver by" the day after. One that could deliver this week is counted against the week with the least left.
 */
const dueNextWeek = (g: TestGame, l: Load): void => {
  const later = g.w.t + 8 * 24 * 60;
  l.readyT = g.w.t + 7 * 24 * 60;
  l.dueT = later;
  if (l.latestDeliveryT !== undefined) l.latestDeliveryT = later;
};

/** The board-said line read back: its figures, signed as the line says them, so a test can add them up. */
function lineFigures(line: string): number[] {
  const n = (x: string) => Number(x.replace(/,/g, ""));
  const out: number[] = [];
  const said = /board said ([+−])([\d,]+)/.exec(line)!;
  out.push((said[1] === "−" ? -1 : 1) * n(said[2]!));
  const aside = /after setting aside (.*?)\. This card/.exec(line);
  if (aside) for (const m of aside[1]!.matchAll(/([\d,]+) (?:for|toward)/g)) out.push(n(m[1]!));
  // Page batch P4, U1: the clause's one signed figure; page batch P11, item 8: what it does to profit against the board's
  // figure (the whole gap, "That is why profit is {d} above/below the board's", or its part, "That adds/takes {d} ...").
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

describe("H1: the hand reach is the truck's own: as far as its dispatcher may, 300 with the limits off", () => {
  it("a truck that has sat goes past 300 by hand: no block on the row, the bid and Book now taken; off, refused past 300", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withCfg(g, (x) => ({ ...x, board: { ...x.board, bidReachFromTown: true } }));
    const w = g.w;
    c.firstHandBidDay = 0;
    expect(g.act({ type: "set_standing_orders", orders: bidding(switchOnOrders(c.orders, { regionMi: null, margin: 0.05, cheapOut: false }), 250) }).ok).toBe(true);
    expect(truck.status).toBe("idle");
    truck.idleSinceT = w.t - 72 * 60;
    truck.sitSinceT = w.t - 72 * 60;
    const handMi = handReachMi(w, c, truck);
    expect(handMi).toBeGreaterThan(MANUAL_BID_MAX_DEADHEAD_MI);
    const far = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).filter((r) => !r.block && r.dh > MANUAL_BID_MAX_DEADHEAD_MI && r.dh <= handMi);
    expect(far.length).toBeGreaterThan(1);
    const [bid, book] = far;
    expect(g.act({ type: "place_bid", truckId: truck.id, loadId: bid!.l.id, rate: bid!.l.ceiling })).toEqual({ ok: true });
    // The page's own checks read the same figure: the slider's top, the sheet's bid line, the tender search, the next cards.
    for (const f of ["ui/panels/Board.tsx", "ui/panels/Loads.tsx", "ui/panels/Brokerage.tsx", "ui/panels/Contracts.tsx", "ui/LimitsUI.tsx", "logic.tsx", "nextstep.ts", "limitsui.ts", "sitsui.ts"]) expect(src(...f.split("/"))).toContain("handReachMi(w, ");
    expect(src("ui", "panels", "Board.tsx")).toContain("hubMiles(w, truck.hub, l.origin) > handMi");
    // Off: the hand reach is 300 again, and the engine refuses the same load.
    withLimits(g, OFF);
    expect(handReachMi(w, c, truck)).toBe(MANUAL_BID_MAX_DEADHEAD_MI);
    const off = g.act({ type: "place_bid", truckId: truck.id, loadId: book!.l.id, rate: book!.l.ceiling });
    expect(off.ok).toBe(false);
    expect(off.ok === false && off.reason).toContain(`more than ${MANUAL_BID_MAX_DEADHEAD_MI} empty miles to the pickup`);
    // On again: Book now takes it.
    withLimits(g, ALL_ON);
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: book!.l.id })).toEqual({ ok: true });
  }, 120_000);

  it("the board's line beside a reach from the truck card keeps its first sentence", () => {
    expect(PENDING.boardReachFromCard(4, "420")).toBe("Showing loads up to 420 mi empty. That's as far as your dispatcher looks for Truck 4 right now.");
  });
});

describe("H2: a region pass says how far the delivery ends from home and the region's radius", () => {
  it("an entry with its region measure gives both; an older entry keeps the old words", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const l = [...w.loads.values()].find((x) => x.status === "open")!;
    const p = { rate: 2.5, breakEven: 2, netFd: 200 };
    logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, limit: "region", region: { radiusMi: 600, destMi: 839.6 }, ...p });
    const withMiles = didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)!;
    expect(withMiles).toContain("it ends 840 mi from home, and your home region stops at 600 mi");
    logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, limit: "region", region: { radiusMi: null, destMi: 1_210 }, ...p });
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toContain("it ends 1,210 mi from home, outside your home region");
    logDispatch(w, c, { kind: "passed", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, limit: "region", ...p });
    expect(didLine(w, c, dispatchLogOf(w, c.id).at(-1)!)).toContain("it ends outside your home region");
  }, 120_000);
});

describe("H3: a load that counts toward a later week's minimum says next week's", () => {
  it("the sheet's lease sentence and cash terms, the break-even and profit sheets' credit rows, the pay card's lessor row", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withCfg(g, (x) => ({ ...x, freeEntry: { ...x.freeEntry, leases: { ...x.freeEntry.leases, enabled: true } } }));
    const w = g.w;
    expect(truck.lease).not.toBe("owned");
    const rows = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block);
    const row = rows.find((r) => (rentCreditFd(w, truck, r.l) ?? 0) >= 1)!;
    expect(row).toBeDefined();
    const l = row.l;
    expect(rentDueWeek(w, l, truck).next).toBe(false);
    expect(rentCreditLine(w, truck, l)).toContain("goes first toward this week's lease minimum");
    dueNextWeek(g, l);
    expect(rentDueWeek(w, l, truck).next).toBe(true);
    expect(rentCreditLine(w, truck, l)).toContain("goes first toward next week's lease minimum");
    await withGame(g, () => {
      const be = breakdown(w, c, "truck.breakEven", { loadId: l.id, truckId: truck.id })!;
      expect(be.rows.some((r) => r.label.includes("FD of next week's lease minimum you owe anyway"))).toBe(true);
    });
    // The words themselves, this week's and next.
    expect(PENDING.cashMinimum("120", true)).toBe("120 to the lessor toward next week's lease minimum");
    expect(cashTerms(300, 0, 120, null, null, true)).toContain("next week's lease minimum");
    expect(cashTerms(300, 0, 120, null)).toContain("this week's lease minimum");
    // The pay card is written at delivery, and the settlement bills the week of the delivery itself: its row and its cash
    // terms always say this week's (page batch P3b).
    // Page batch P8, item 1: the row names the whole share and counts the part past this week's minimum; a note says why.
    expect(PENDING.payLessorPast("25%", "731")).toBe("The lessor's 25% is 731. This load's cost is only the part past this week's lease minimum");
    expect(PENDING.beRentCreditRow("340", false)).toBe("Minus 340 FD of lease minimum you owe anyway");
    expect(PENDING.lessorPastCredit("25%", "340", true)).toBe("Minus the lessor's 25% of the whole load, past the 340 FD of next week's lease minimum you owe anyway");
    expect(src("main.tsx")).not.toContain("rentDueWeek(");
    expect(src("ui", "panels", "Rolling.tsx")).toContain("PENDING.payLessorPast(share, fdFull(lessorRows.share))");
    // Page batch P5, S8: the pay card's terms carry the lessor's share and whole take.
    expect(src("ui", "panels", "Rolling.tsx")).toContain("cashTerms(l.draw, l.held, rent, fee, null, false, { share, allFd: l.lessor })");
  }, 120_000);
});

describe("H4: the first rules' empty miles read dispatcher.limits.defaultEmptyMi", () => {
  it("180 in the key: the switch-on, the first rules and the form give 180; an owner's own figure stays; off, as before", async () => {
    const { g, c } = await game();
    withLimits(g, { ...ALL_ON, defaultEmptyMi: 180 } as Partial<Limits>);
    const w = g.w;
    expect(defaultEmptyMi(w)).toBe(180);
    // Page batch P20, item 1: with Book now first (on in the live levers) the first rules also carry the order to book
    // between rounds, at the same empty miles.
    expect(bookFirstShown(w)).toBe(true);
    expect(emptyOf(firstOrders(w))).toEqual([...emptyOf(PLAYER_DISPATCHER_ORDERS), 0].map(() => 180));
    // A company with no bid or book-now order: the sheet's switch-on saves 180, and says so.
    expect(ownEmptyMi(c.orders.filter((o) => o.kind !== "bid" && o.kind !== "bookNow"))).toBeNull();
    const fresh = switchOnOrders([], { regionMi: 600, margin: 0.05, cheapOut: false }, null, defaultEmptyMi(w));
    expect(emptyOf(fresh).every((x) => x === 180)).toBe(true);
    expect(PENDING.limitsEmptyMi("180")).toBe("It sends a truck up to 180 mi empty to a pickup. You can change that in the dispatcher's form.");
    // An owner who set their own: kept.
    const own = switchOnOrders(bidding(PLAYER_DISPATCHER_ORDERS, 240), { regionMi: 600, margin: 0.05, cheapOut: false }, null, defaultEmptyMi(w));
    expect(ownEmptyMi(own)).toBe(240);
    // The form: a company with no bid order reads the key's figure, and a blank field saves it.
    expect(formOf([], 180).dh).toBe(180);
    // Page batch P12, item 4: a blank field reads NaN (Dispatcher.tsx typedNum), not 0, which is now a figure of its own.
    const saved = ordersFrom({ ...formOf([], 180), dh: NaN }, true, [], true, false, 180);
    expect(ownEmptyMi(saved)).toBe(180);
    // Page batch P5, B3: the sheet's reach line is emptyLine's, the widening in the same sentence where the reach widens.
    expect(src("ui", "LimitsUI.tsx")).toContain("const mi = sheetEmptyMi(w, c);");
    expect(src("ui", "LimitsUI.tsx")).toContain("PENDING.limitsEmptyMi(fdFull(mi))");
    // Off: the first rules as they are, the key unread.
    withLimits(g, OFF);
    expect(firstOrders(w)).toBe(PLAYER_DISPATCHER_ORDERS);
  }, 120_000);
});

describe("H5: a dispatcher's load gets the minimum clause from its entry's creditFd, as a hand booking does", () => {
  it("with creditFd the clause is boardSaidAt's; without it, none", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    expect(truck.lease).not.toBe("owned");
    // A load whose lessor's share at book-now is over the 240 found, so neither side is capped at the share: the first such
    // row (with 0.27.0's road miles live, the board's first open row may be a load too short for it).
    const share = w.cfg.costs.npcLeaseShareOfGross;
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block && share * r.l.bookNow * r.l.miles >= 240)!;
    const l = row.l;
    l.clearedRate = l.bookNow;
    const asides = setAsides(w, c, truck, l, row.dh);
    const hand = boardSaidAt(w, truck, l, row.be, { credit: 90, drawFd: row.draw, asides }, 240)!;
    expect(hand.rent).toMatchObject({ counted: 90, found: 240 });
    const disp = dispatcherSaidAt(w, c, truck, l, row.be, row.dh, 240, 155.2, 90)!;
    expect(disp.rent).toEqual(hand.rent);
    // Page batch P11, item 8: the clause's second sentence says what it does to profit against the board's.
    expect(boardSaidLine(disp)).toMatch(/150 more of the lessor's share than the board counted went toward this week's lease minimum, which you owe anyway\. (That puts profit 150 above the board's figure|That's why profit is 150 above the board's figure)\./);
    // No credit counted at booking: null, as boardSaidAt gives it.
    expect(dispatcherSaidAt(w, c, truck, l, row.be, row.dh, 240, 155.2, null)!.rent).toEqual(boardSaidAt(w, truck, l, row.be, { credit: null, drawFd: 0, asides }, 240)!.rent);
    // An entry written before creditFd was kept: no clause.
    expect(dispatcherSaidAt(w, c, truck, l, row.be, row.dh, 240, 155.2)!.rent).toBeNull();
    expect(src("main.tsx")).toContain("by.profitFd, by.creditFd, by.t)");
  }, 120_000);
});

describe("H6: the break-even sheet reads the empty miles from where the board row does", () => {
  it("a truck on a job: the sheet's break-even is the row's, from where the truck will be free", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withCfg(g, (x) => ({ ...x, windows: { ...x.windows!, enabled: true } }));
    const w = g.w;
    const first = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: first.l.id })).toEqual({ ok: true });
    expect(truck.status).not.toBe("idle");
    const rows = boardRows(w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).slice(0, 12);
    expect(rows.length).toBeGreaterThan(0);
    await withGame(g, () => {
      for (const r of rows) {
        const be = breakdown(w, c, "truck.breakEven", { loadId: r.l.id, truckId: truck.id })!;
        expect(be.total.value).toBe(`${r.be.toFixed(2).replace("-", "−")}/mi`);
      }
    });
  }, 120_000);
});

describe("H7: the board-said line ends with the trip's own cost against the estimate, so its figures add to the card", () => {
  it("a hand booking and a dispatcher's: the line's figures add to the card's profit in whole FD", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    const l = row.l;
    l.clearedRate = l.bookNow;
    const asides = setAsides(w, c, truck, l, row.dh);
    const saids: BoardSaid[] = [
      boardSaidAt(w, truck, l, row.be, { credit: 90, drawFd: row.draw, asides }, 240)!,
      boardSaidAt(w, truck, l, row.be, { credit: null, drawFd: row.draw, asides }, undefined)!,
      dispatcherSaidAt(w, c, truck, l, row.be, row.dh, 240, -37.6, 90)!,
      dispatcherSaidAt(w, c, truck, l, row.be, row.dh, undefined, 412.4)!,
    ];
    // No detention, and the load's row what it was booked at: only the trip's clause past the minimum.
    for (const s of saids)
      for (const card of [-310, 0, 57, 1_234, Math.round(s.fd)]) {
        const figs: CardFigures = { profit: card, detention: 0, load: Math.round(s.bookedFd) };
        const line = boardSaidLine(s, figs);
        expect(sum(lineFigures(line))).toBe(card);
        const p = saidParts(s, figs);
        expect([p.detention, p.paid]).toEqual([0, 0]);
        expect(line).not.toContain("Detention added");
        expect(line).not.toContain("than it was booked at");
        if (p.trip === 0) expect(line).not.toContain("The trip cost");
        else expect(line).toContain(`The trip cost ${Math.abs(p.trip).toLocaleString("en-US")} ${p.trip < 0 ? "more" : "less"} than the board's estimate.`);
      }
    // Without the card's figures (a caller that has none): the line as before.
    expect(boardSaidLine(saids[0]!)).not.toContain("The trip cost");
    expect(src("ui", "panels", "Rolling.tsx")).toContain("boardSaidLine(said, { profit, detention: l.detention, load: l.load })");
  }, 120_000);
});

describe("P3b: the pay card speaks of the week the settlement billed; detention and the load's pay are named apart from the trip", () => {
  it("the board counted more of the minimum than the settlement found: this week's on the card, the clause week-free, the figures adding to Profit", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    withCfg(g, (x) => ({ ...x, freeEntry: { ...x.freeEntry, leases: { ...x.freeEntry.leases, enabled: true } } }));
    const w = g.w;
    expect(truck.lease).not.toBe("owned");
    const minimum = weeklyMinimumRentFd(w.cfg, truck);
    expect(minimum).toBeGreaterThan(100);
    // At booking nothing of this week's minimum is paid, so the board counts the whole of it; by delivery other shares
    // have all but met it, so the settlement finds 50 of it unpaid.
    const nearlyMet = () => void (truck.leaseShareWeekFd = minimum - 50);
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    const at = bookedSitOf(w, truck, row);
    expect(at.credit ?? 0).toBeGreaterThan(50);
    let seen: { said: BoardSaid; grossFd: number; costFd: number; rentOwedFd?: number; emptyMi: number } | null = null;
    let emptyBefore = truck.emptyMi;
    g.onEvent((e) => {
      if (e.kind === "delivered" && e.loadId === row.l.id && !seen) {
        const load = w.loads.get(e.loadId)!;
        seen = { said: boardSaidAt(w, truck, load, row.be, at, e.rentOwedFd)!, grossFd: e.grossFd, costFd: e.costFd, rentOwedFd: e.rentOwedFd, emptyMi: emptyBefore };
      }
    });
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id })).toEqual({ ok: true });
    for (let h = 0; h < 24 * 10 && !seen; h++) {
      nearlyMet();
      emptyBefore = truck.emptyMi;
      g.stepHour();
    }
    expect(seen).not.toBeNull();
    const d = seen!;
    expect(d.rentOwedFd).toBe(50);
    const x = wholeLine(payLine(w, truck, row.l, d.grossFd, d.costFd, { emptyMi: d.emptyMi, depositFd: truck.depositFd ?? 0 }, d.rentOwedFd));
    const profit = profitOfCard(x, true);
    // The card's lessor row and its cash term: this week's, always (Rolling.tsx passes no week).
    const share = `${Math.round(w.cfg.costs.npcLeaseShareOfGross * 100)}%`;
    expect(share).toMatch(/%$/);
    expect(PENDING.payLessorPast(share, "1")).toContain("this week's lease minimum");
    expect(cashTerms(x.draw, x.held, x.rent ?? 0, null)).toContain("50 to the lessor toward this week's lease minimum");
    // The clause: week-free on the counted side, this week's on the settlement's; the figures add to Profit.
    expect(d.said.rent).toMatchObject({ found: 50 });
    const line = boardSaidLine(d.said, { profit, detention: x.detention, load: x.load });
    const dRent = Math.abs(50 - d.said.rent!.counted).toLocaleString("en-US");
    // Page batch P11, item 8: the clause's second sentence, the whole gap or its part.
    expect(line).toContain(50 > d.said.rent!.counted ? `${dRent} more of the lessor's share than the board counted went toward this week's lease minimum, which you owe anyway. ` : `${dRent} less of the lessor's share than the board counted went toward this week's lease minimum. `);
    expect(line).toMatch(50 > d.said.rent!.counted ? new RegExp(`(That puts profit ${dRent} above|That's why profit is ${dRent} above) the board's figure\\.`) : new RegExp(`(That puts profit ${dRent} below|That's why profit is ${dRent} below) the board's figure\\.`));
    expect(line).not.toContain("next week");
    expect(sum(lineFigures(line))).toBe(profit);
    console.log(`P3b-1: ${line} (card ${profit})`);
  }, 300_000);

  it("detention and a cut in the load's pay are named apart from the trip, and the line still adds to Profit", async () => {
    const { g, c, truck } = await game();
    withLimits(g, ALL_ON);
    const w = g.w;
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    const l = row.l;
    l.clearedRate = l.bookNow;
    const booked = l.clearedRate * l.miles;
    const said = boardSaidAt(w, truck, l, row.be, bookedSitOf(w, truck, row), undefined)!;
    expect(said.bookedFd).toBeCloseTo(booked, 6);
    // A pay line at delivery, from the card's own arithmetic (rolling.ts payLine, then wholeLine): the costs as the engine
    // would split them (the lessor's share, the fee, the rest the trip's), with the load's detention and its gross.
    const card = (grossFd: number, detentionFd: number): CardFigures & { x: ReturnType<typeof wholeLine> } => {
      if (detentionFd > 0) l.detention = { pickupH: 3, deliveryH: 0, fd: detentionFd };
      else delete l.detention;
      const costFd = grossFd * w.cfg.costs.npcLeaseShareOfGross + 640.4;
      const x = wholeLine(payLine(w, truck, l, grossFd, costFd, { emptyMi: row.dh, depositFd: 0 }));
      return { profit: profitOfCard(x, false), detention: x.detention, load: x.load, x };
    };
    // Detention: named, the pay as booked, the rest the trip's.
    const det = card(booked, 37.4);
    const withDet = boardSaidLine(said, det);
    expect(withDet).toContain("Detention added 37, which the board doesn't count.");
    expect(withDet).not.toContain("than it was booked at");
    expect(saidParts(said, det)).toMatchObject({ detention: 37, paid: 0 });
    expect(sum(lineFigures(withDet))).toBe(det.profit);
    // A pay cut (a late hot load's premium, a claim): named, the rest the trip's.
    const cut = card(booked - 123.6, 0);
    const withCut = boardSaidLine(said, cut);
    expect(withCut).toContain(`The load paid ${(Math.round(booked) - Math.round(booked - 123.6)).toLocaleString("en-US")} less than it was booked at.`);
    expect(withCut).not.toContain("Detention added");
    expect(sum(lineFigures(withCut))).toBe(cut.profit);
    // Both together, and a load that paid more: still adding up.
    for (const [gross, dt] of [[booked - 77.2, 12.6], [booked + 41, 0], [booked, 0.4]] as const) {
      const f = card(gross, dt);
      expect(sum(lineFigures(boardSaidLine(said, f)))).toBe(f.profit);
    }
    expect(boardSaidLine(said, card(booked + 41, 0))).toContain("The load paid 41 more than it was booked at.");
    // The trip's clause is what is left: detention moves it by no more than the card's own rounding (wholeLine puts its
    // remainder of a few FD on the largest cost, and the trip's clause carries the card's rounding).
    const plain = card(booked, 0);
    const p = saidParts(said, plain);
    expect([p.detention, p.paid]).toEqual([0, 0]);
    expect(Math.abs(saidParts(said, det).trip - p.trip)).toBeLessThanOrEqual(1);
    delete l.detention;
  }, 120_000);
});

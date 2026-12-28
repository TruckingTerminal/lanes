import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { companyAccount, dayOf, dispatchLogOf, freeOf, logCapOf, fuelPrice, hubMiles, logDispatch, placeLegMiles, placeOfHub, stakeDiscount, weekRent, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck, type World } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, profitOver, rateShown, type BoardRow } from "../src/board.js";
import { closedMonths, monthReport, noteDelivered, shownReport, type MonthReport } from "../src/books.js";
import { DISPATCHER, MONTH } from "../src/copy.js";
import { PENDING, PENDING_EXPLAIN, lines44 } from "../src/copy-pending.js";
import { fdFull, profitSigned, shortDate } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { fuelTaxSoFar, ledgerFd, sitCostOf } from "../src/ledger.js";
import { didEarlierLines, didLine, didLines, DID_EARLIER, DID_LINES, homeAfterLine, insteadLine, nextThree, otherBidsBest, placeWithState, wouldBidOf, type NextCard } from "../src/limitsui.js";
import { wallLine } from "../src/logic.js";
import { deliveredCash, payLine, payProfit, wholeLine, type PayLine, type TruckBefore } from "../src/rolling.js";
import { homeMinimumDue, leaseLine, minimumPaidByLoad, sitCostLine, weekCloseT, weekClosesAt } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { monthBridge, monthSpan, openingLine, taxesNote } from "../src/ui/MonthReport.js";
import { scrollBoxesOf, type ScrollNode } from "../src/ui/Walkthrough.js";
import { costsFigures } from "../src/walkthrough.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P15 of the dispatcher's set (2026-12-10): 1 "Leave it" says what the round holds; 2 "kept" means one thing; 3 the
 * month card ties to the pay cards by kind; 4 a lost bid says what set its rate; 5 the log folds a round's also-rans; 6 a load's
 * sheet opens at its top; 7 Home time and a load that pays the minimum; 8 sitting's cost and the night-stop tick; 9 the books'
 * month in days; 10 "Head for home after" says what it does. Levers set in the test, not read from live.ts.
 */
type Limits = EconomyConfig["dispatcher"]["limits"];
const withLimits = (g: TestGame, x: Partial<Limits>): void => {
  g.w.cfg = { ...g.w.cfg, dispatcher: { ...g.w.cfg.dispatcher, limits: { ...g.w.cfg.dispatcher.limits, ...x } } };
};
/** A new config object: wouldBidOf's memo is read again (it keys on the config). */
const fresh = (g: TestGame): void => {
  g.w.cfg = { ...g.w.cfg };
};
const REACH = { enabled: true, perDay: 1, capMult: 5, capMi: 800 };
const ALL_ON: Partial<Limits> = { enabled: true, repositionPays: true, rentCredit: { enabled: true, share: 1 }, reach: REACH };
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 5_353): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P15 Freight", "oo", "LAX")!;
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
/** The dispatcher on, inside the limits, its floor at `floor` over break-even, the region anywhere, its empty miles at 180. */
async function sitting(seed?: number, floor = 0): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const x = await game(seed);
  withLimits(x.g, ALL_ON);
  x.c.firstHandBidDay = 0;
  const keep = PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "floor" && o.kind !== "region").map((o) => (o.kind === "bid" || o.kind === "bookNow" ? { ...o, maxDeadheadMi: 180 } : o));
  const orders: StandingOrder[] = [...keep, { kind: "floor", breakEvenPlusPct: floor }, { kind: "region", radiusMi: null }];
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
/** A load the dispatcher bids on: Book now under its break-even, a ceiling well over it (as P14's item 3 built one). */
function biddable(g: TestGame, c: Company, truck: Truck, nth: number, over = 1.6): Load {
  const l = loadFrom(g, truck, truck.hub, { bookNow: 29, ceiling: 30 }, nth);
  const be = rowOf(g, c, truck, l).be;
  l.bookNow = Math.round(be * 0.97 * 100) / 100;
  l.ceiling = Math.round(be * over * 100) / 100;
  l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
  return l;
}
/** A card for a load the round places no bid on: the card's own row, no bid. */
const noBidCard = (g: TestGame, c: Company, truck: Truck, l: Load): NextCard => ({ row: rowOf(g, c, truck, l), bid: null, mark: null }) as unknown as NextCard;
/** A far hub's load: past the 180 mi the dispatcher reaches, so the round places no bid on it. */
function farLoad(g: TestGame, c: Company, truck: Truck): Load {
  const w = g.w;
  const far = w.net.hubs.map((_, i) => i).find((h) => hubMiles(w, truck.hub, h) > 600 && w.net.lanes.some((y) => y.origin === h && y.dest !== h))!;
  const l = loadFrom(g, truck, far, { bookNow: 29, ceiling: 30 });
  return l;
}
const sgn = (x: number): string => `${x < 0 ? "−" : "+"}${fdFull(Math.abs(x))}`;

/**
 * Two months played in a test world, an owner who drives, the first load by hand and the rest by the dispatcher, each
 * delivery's pay card noted as main.tsx notes it (its Profit, its minimum part, its pay row and its cost rows), the first
 * pay card kept, the cash the company opened at, and the fuel tax's next close read before and after the first close.
 */
interface Played {
  g: TestGame;
  c: Company;
  months: MonthReport[];
  raws: MonthReport[];
  firstCard: { line: PayLine; grossFd: number } | null;
  openedAt: number;
  closes: { before: number | null; after: number | null; closedT: number | null };
}
const PLAYED = new Map<number, Promise<Played>>();
function played(seed: number, n = 2): Promise<Played> {
  const key = seed * 10 + n;
  if (!PLAYED.has(key)) PLAYED.set(key, play(seed, n));
  return PLAYED.get(key)!;
}
async function play(seed: number, n: number): Promise<Played> {
  const { g, c, truck } = await game(seed);
  const w = g.w;
  withLimits(g, ALL_ON);
  const openedAt = w.ledger.balance(companyAccount(c.id));
  const hand = new Set<number>();
  const before = new Map<number, TruckBefore>();
  let firstCard: Played["firstCard"] = null;
  g.onEvent((e) => {
    if (e.kind !== "delivered" || e.companyId !== c.id) return;
    const t = w.trucks[e.truckId - 1];
    const l = w.loads.get(e.loadId);
    if (!t || !l) return;
    const line = payLine(w, t, l, e.grossFd, e.costFd, before.get(t.id) ?? { emptyMi: 0, depositFd: t.depositFd ?? 0 }, e.rentOwedFd);
    if (!firstCard) firstCard = { line, grossFd: e.grossFd };
    const card = wholeLine(line);
    noteDelivered(w, c.id, hand.has(l.id) ? "owner" : "dispatcher", payProfit(card), { rentFd: card.rent ?? 0, drawFd: card.draw, rows: { fuel: card.fuel, upkeep: card.upkeep, tolls: card.tolls, driver: card.driver } });
  });
  const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((x) => !x.block && x.profitBook > 0)!;
  hand.add(row.l.id);
  expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
  expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
  const closes: Played["closes"] = { before: null, after: null, closedT: null };
  for (let h = 0; h < (30 * n + 10) * 24 && closedMonths(w, c).length < n; h++) {
    for (const t of w.trucksByCompany.get(c.id) ?? []) before.set(t.id, { emptyMi: t.emptyMi, depositFd: t.depositFd ?? 0 });
    const was = closedMonths(w, c).length;
    if (was === 0) closes.before = fuelTaxSoFar(w, c)?.closesT ?? closes.before;
    g.stepHour();
    if (was === 0 && closedMonths(w, c).length === 1) closes.closedT = w.t;
    if (closedMonths(w, c).length === 1 && closes.after === null) closes.after = fuelTaxSoFar(w, c)?.closesT ?? null;
  }
  const kept = [...closedMonths(w, c)].reverse();
  const raws = kept.map((m) => monthReport(m));
  return { g, c, months: raws.map(shownReport), raws, firstCard, openedAt, closes };
}

/** A month as the screen shows it, built by hand (P14's player's January). */
function month(x: Partial<MonthReport>): MonthReport {
  return {
    closedDay: 29,
    fromDay: 0,
    earned: [{ line: "loads", fd: 14_818 }],
    spent: [
      { line: "fuel", fd: 4_021 },
      { line: "fuelTax", fd: 503 },
      { line: "wages", fd: 90 },
      { line: "lessor", fd: 4_786 },
      { line: "overhead", fd: 300 },
      { line: "taxes", fd: 82 },
      { line: "tolls", fd: 428 },
    ],
    earnedFd: 14_818,
    spentFd: 10_210,
    keptFd: 4_608,
    cashStart: 0,
    owedChange: 0,
    payChange: 0,
    moved: [],
    cashEnd: 5_163,
    loads: 7,
    onTimePct: 1,
    loadedMi: 3_884,
    allMi: 5_145,
    drawFd: 3_859,
    taken: 0,
    takenLoansFd: 0,
    delivered: { dispatcher: { loads: 4, profitFd: 2_338 }, owner: { loads: 3, profitFd: 960 } },
    offCard: { costs: { minimum: 1_072, fuelTax: 503, overhead: 300, taxes: 82, idleFuel: 330, perDiem: 90, runs: 160 }, income: {}, cardDrawFd: 3_847, idleFuelFd: 330 },
    idleFuelFd: 330,
    ...x,
  };
}
/** Every whole figure in a phrase ("1,072", "300"), as numbers. */
const nums = (s: string): number[] => [...s.matchAll(/(?<![\d.])(\d{1,3}(?:,\d{3})*|\d+)(?![\d.])/g)].map((m) => Number(m[1]!.replace(/,/g, "")));

describe("1: 'Leave it' says what the round holds", () => {
  it("no bid, one bid, several, one it can't price, a skip, a coverage skip, no answer, a truck on a job; the idle card beside each", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const far = farLoad(g, c, truck);
    fresh(g);
    await withGame(g, () => {
      const card = noBidCard(g, c, truck, far);
      // (a) The answer has no bid: the truck may sit, said as the board stands; the rules follow.
      const ans = wouldBidOf(w, c, truck)!;
      expect(ans.skip).toBeNull();
      expect(ans.bids.length).toBe(0);
      const when = whenAt(w, ans.roundT);
      const none = insteadLine(w, c, truck, card);
      expect(none).toMatch(new RegExp(`^If you leave it, your dispatcher has no load to bid on at ${when} as things stand, so the truck might sit\\. It bids on loads that end anywhere, at break-even or better, up to `));
      expect(none).not.toContain("other load");
      console.log("P15 item 1 (a):", none);
      // The idle card above it: it names the round and promises nothing for it.
      const wall = wallLine(truck);
      console.log("P15 item 1 idle card (a):", wall);
      expect(wall).not.toMatch(/(it|dispatcher) bids at/);
      if (/pays\./.test(wall)) expect(wall).toMatch(/The next round is at \d\d:00\. As things stand, your dispatcher has no load to bid on\.$/);
    });
    // (b) One bid, on another load: its lane, its rate and the page's profit at that rate, the card's own arithmetic.
    const one = biddable(g, c, truck, 0);
    fresh(g);
    await withGame(g, () => {
      const card = noBidCard(g, c, truck, far);
      const ans = wouldBidOf(w, c, truck)!;
      expect(ans.bids.map((b) => b.loadId)).toEqual([one.id]);
      const b = ans.bids[0]!;
      const row = rowOf(g, c, truck, one);
      const fd = profitOver(w, truck, b.rate, row.be, one.miles, one);
      // Against the Next load card's own figure for that load (nextThree's bid, priced by nextBidOf).
      const own = nextThree(w, c, truck).find((x) => x.row.l.id === one.id);
      if (own?.bid) expect(own.bid.profitFd).toBe(fd);
      const lane = `${placeWithState(w, one.originPlace)} → ${placeWithState(w, one.destPlace)}`;
      const line = insteadLine(w, c, truck, card);
      expect(line.startsWith(`Leave it and your dispatcher bids at ${whenAt(w, ans.roundT)} on 1 other load, not this one: ${lane} at about ${rateShown(one, b.rate)}/mi, about ${profitSigned(fd)} if it wins. `)).toBe(true);
      // Page batch P22, item 1: the limits only where the line fits six lines with them.
      expect(line.includes(" It takes loads that end anywhere, at break-even or better, up to ") || !line.includes(" It takes ")).toBe(true);
      expect(lines44(line)).toBeLessThanOrEqual(6);
      console.log("P15 item 1 (b) one:", line);
      const wall = wallLine(truck);
      console.log("P15 item 1 idle card (b):", wall);
      expect(wall).not.toMatch(/; it bids at/);
      if (/Book now/.test(wall)) expect(wall).toMatch(/\. As things stand, your dispatcher bids at \d\d:00\.$/);
    });
    // Several: the count, that it can win one at most, and the most of them by the same arithmetic.
    const two = biddable(g, c, truck, 1, 1.9);
    const three = biddable(g, c, truck, 2, 2.2);
    fresh(g);
    await withGame(g, () => {
      const card = noBidCard(g, c, truck, far);
      const ans = wouldBidOf(w, c, truck)!;
      const ids = ans.bids.map((b) => b.loadId).sort();
      expect(ids).toEqual([one.id, two.id, three.id].sort());
      const priced = ans.bids.map((b) => {
        const l = w.loads.get(b.loadId)!;
        const row = rowOf(g, c, truck, l);
        return { l, b, fd: profitOver(w, truck, b.rate, row.be, l.miles, l) };
      });
      const top = priced.reduce((a, x) => (x.fd > a.fd ? x : a));
      const lane = `${placeWithState(w, top.l.originPlace)} → ${placeWithState(w, top.l.destPlace)}`;
      const line = insteadLine(w, c, truck, card);
      expect(line.startsWith(`Leave it and your dispatcher bids at ${whenAt(w, ans.roundT)} on 3 other loads, not this one. The best one makes about ${profitSigned(top.fd)} (${lane} at about ${rateShown(top.l, top.b.rate)}/mi). `)).toBe(true);
      // Page batch P22, item 1: the limits only where the line fits six lines with them.
      expect(lines44(line)).toBeLessThanOrEqual(6);
      expect(otherBidsBest(w, c, truck, ans).top!.loadId).toBe(top.l.id);
      console.log("P15 item 1 (b) several:", line);
      // A bid the page can't price (no row for the truck): counted, not named, and the most is "of the 3 on your board".
      const fake = { ...ans.bids[0]!, loadId: 9_999_999 };
      ans.bids.push(fake);
      const four = insteadLine(w, c, truck, card);
      expect(four).toContain("on 4 other loads, not this one. The best of the 3 on your board makes about ");
      // None priced: the count alone.
      ans.bids.splice(0, ans.bids.length, fake, { ...fake, loadId: 9_999_998 });
      expect(insteadLine(w, c, truck, card)).toMatch(new RegExp(`^Leave it and your dispatcher bids at ${whenAt(w, ans.roundT)} on 2 other loads, not this one\\. `));
      // The dispatch team may pass the truck over (mayBeSkipped): said after it, so nothing promises the round.
      ans.mayBeSkipped = true;
      // Page batch P16, item 1: then the caution every form naming a bid ends on.
      // Page batch P22, item 1: the long caution where the line fits six lines with it, else the short one with the team's.
      const skipped = insteadLine(w, c, truck, card);
      expect(skipped.endsWith(` ${PENDING.sitMayBeSkipped} It'll win one at most, maybe none: bids can lose, and other carriers can book loads first. If none wins, the truck sits.`) || skipped.endsWith(" It might skip this truck. It'll win one at most, maybe none.")).toBe(true);
      expect(lines44(skipped)).toBeLessThanOrEqual(6);
      // (c) A skip: no bid at that round as things stand, then the rules, with no "other" (the producer's amendment to P16).
      (ans as { skip: string | null }).skip = "coverage";
      expect(insteadLine(w, c, truck, card)).toMatch(/^If you leave it, your dispatcher won't bid for this truck at .+ as things stand\. When it does bid, it bids on loads that end /);
    });
    // (c) No answer (the limits off): the rules' line.
    withLimits(g, { enabled: false });
    await withGame(g, () => {
      expect(wouldBidOf(w, c, truck)).toBeNull();
      expect(insteadLine(w, c, truck, noBidCard(g, c, truck, far))).not.toContain("no load to bid on");
    });
    // Page batch P16, item 1: a truck on a job reads the answer too (jobLine is gone): as the board stands where it reads the
    // truck, when it starts where it does not yet (notFree), and for any other skip that it places no bid (dispatcher-p16-page).
    withLimits(g, ALL_ON);
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: one.id }).ok).toBe(true);
    fresh(g);
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck)!;
      const line = insteadLine(w, c, truck, noBidCard(g, c, truck, far));
      if (ans.skip === null) expect(line).toMatch(/once it(?: is|'s) empty/);
      else if (ans.skip === "notFree") { expect(line.startsWith("The truck is free about ")).toBe(true); expect(line).toContain("Leave it and"); }
      else expect(line).toMatch(/^(If you leave it, your dispatcher won't bid for this truck at .+ as things stand|Leave it and your dispatcher won't bid for this truck while its driver is on days off)/);
    });
  }, 300_000);

  it("the strings, and where they show", () => {
    expect(PENDING.insteadNoBid("Sat 06:00", "loads that end anywhere, at break-even +4% or better (eased from your +5%: no load for 4 h), up to 180 mi empty")).toBe(
      "If you leave it, your dispatcher has no load to bid on at Sat 06:00 as things stand, so the truck might sit. It bids on loads that end anywhere, at break-even +4% or better (eased from your +5%: no load for 4 h), up to 180 mi empty.",
    );
    const rules = "loads that end anywhere, at break-even +4% or better, up to 180 mi empty";
    // Page batch P22, item 1: the limits go where they run the line past six lines, then the caution shortens.
    expect(PENDING.insteadOtherBids("Sat 06:00", 1, 1, { lane: "Phoenix, AZ → Chula Vista, CA", rate: "2.02", profit: "+52" }, rules)).toBe(
      "Leave it and your dispatcher bids at Sat 06:00 on 1 other load, not this one: Phoenix, AZ → Chula Vista, CA at 2.02/mi, about +52 if it wins. Another carrier could book it first, or the bid could lose. Either way, the truck sits.",
    );
    // Page batch P22, item 1: the limits go where they run the line past six lines, then the caution shortens.
    expect(PENDING.insteadOtherBids("Sat 06:00", 3, 3, { lane: "Phoenix, AZ → Chula Vista, CA", rate: "2.02", profit: "+52" }, rules)).toBe(
      "Leave it and your dispatcher bids at Sat 06:00 on 3 other loads, not this one. The best one makes about +52 (Phoenix, AZ → Chula Vista, CA at 2.02/mi). It'll win one at most, maybe none.",
    );
    expect(PENDING.insteadRules("anywhere", "break-even", "0", null)).toBe("loads that end anywhere, at break-even or better, and only if they start at the truck's location");
    expect(PENDING.stuckBidsReach(1, "Phoenix", "180", "18:00")).toBe("Truck 1 is idle at Phoenix. Nothing within your dispatcher's 180 mi pays at Book now. As things stand, your dispatcher bids at 18:00.");
    expect(PENDING.stuckPaysReach(1, "Phoenix", "180", "18:00")).toBe("Truck 1 is idle at Phoenix. Nothing within your dispatcher's 180 mi pays. The next round is at 18:00. As things stand, your dispatcher has no load to bid on.");
    expect(PENDING.stuckPaysReach(1, "Phoenix", "180")).toBe("Truck 1 is idle at Phoenix. Nothing within your dispatcher's 180 mi pays.");
    const logic = src("logic.tsx");
    expect(logic).toContain("const none = ans !== null && ans.skip === null && ans.bids.length === 0;");
    expect(src("ui", "LimitsUI.tsx")).toContain("<p class=\"muted small\">{insteadLine(w, c, t, cards[0]!)}</p>");
    // The engine's rule the "one at most" rests on: dispatcher.limits.bestWin gives a truck one load a round.
    const board = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "engine", "src", "board.ts"), "utf8");
    expect(board).toContain("truckTaken");
  });
});

describe("2: 'kept' means one thing", () => {
  it("Julia's figure is the pay card's cash, in whole FD with its sign, and the costs and the hold make it on the screen", async () => {
    const p = await played(5_353);
    const w = p.g.w;
    const line = p.firstCard!.line;
    const whole = wholeLine(line);
    for (const fee of [null, { kind: "quick" as const, fd: p.firstCard!.grossFd * 0.02 }, { kind: "factor" as const, fd: 41.6 }]) {
      const f = costsFigures(line, fee);
      // The pay card's cash line (ui/panels/Rolling.tsx ProfitCard): profit + draw − held − rent − the fee.
      const card = payProfit(whole) + whole.draw - whole.held - (whole.rent ?? 0) - Math.round(fee?.fd ?? 0);
      expect(f.cash).toBe(card);
      expect(f.cash).toBe(deliveredCash(line, fee).cash);
      // What Julia names adds to it: paid, less fuel, every other cost, the fee and the hold.
      expect(f.paid - f.fuel - f.rest.reduce((a, b) => a + b, 0) - (f.fee?.fd ?? 0) - f.held).toBe(f.cash);
    }
    const s = PENDING.costsLastLoadAll("Phoenix", "Chula Vista", "827", "348", ["the lessor 207", "upkeep 96", "the settlement fee 8"], "248", "−80", "Thu Feb 1");
    expect(s).toBe("Your last load, Phoenix → Chula Vista, paid 827 FD. Fuel took 348, the lessor 207, upkeep 96, the settlement fee 8, and 248 was held toward your own truck. Cash from this load: −80 FD. The month report shows up on Money on Thu Feb 1, with the full picture.");
    expect(827 - 348 - 207 - 96 - 8 - 248).toBe(-80);
    expect(PENDING.costsLastLoad("A", "B", "1", "2", "3", "4", "5", "+6", "Mon")).not.toMatch(/kept/);
    expect(PENDING.costsLastLoadAll("A", "B", "1", "2", [PENDING.costsQuickPay("9")], "5", "+6", "Mon")).toContain(", quick pay 9, and 5 was held toward your own truck. Cash from this load: +6 FD.");
    // The fee reaches the step from hear.ts's note of the delivery.
    expect(src("hear.ts")).toContain("fee: payTermsAt(w, c, truck, fresh, e.grossFd).fee });");
    expect(src("walkthrough.ts")).toContain("signedWhole(p.cash)");
    // No string on the page says "you kept" a load's figure; Julia's month line keeps "what you kept".
    for (const f of ["copy.ts", "copy-pending.ts"]) expect(src(f)).not.toMatch(/; you kept \$\{kept\}/);
    expect(PENDING.costsMonth).toContain("what came in, what went out, and what you kept");
    void w;
  }, 900_000);
});

describe("3: the month card ties to the pay cards by kind", () => {
  it("a played month: each kind's figure, and the figures make the sentence's total; the upkeep and tax notes add up", async () => {
    const p = await played(5_353);
    const r = p.months[0]!;
    const b = monthBridge(r);
    console.log("P15 item 3 played:", JSON.stringify({ line: b.line, upkeep: b.upkeepNote, tax: b.taxNote, spent: r.spent, off: r.offCard, opening: r.opening }));
    expect(b.line).not.toBeNull();
    // A month's kinds with figures only where they make the total; else the kinds alone. Two seeds' first months.
    const other = (await played(7_001, 1)).months[0]!;
    for (const m of [r, other]) {
      const x = monthBridge(m);
      console.log("P15 item 3 month:", x.figures, x.line);
      const mid = /weren't on any load's card: (.+?)\.(?: Those add up to ([\d,]+), within ([\d,]+) FD of it, because each figure is rounded\.)? That leaves/.exec(x.line ?? "");
      if (!mid) continue;
      const figs = [...mid[1]!.matchAll(/, ([\d,]+)(?=;|$)/g)].map((y) => Number(y[1]!.replace(/,/g, "")));
      if (x.figures) {
        expect(figs.length).toBe(x.kinds.length);
        const listed = figs.reduce((a, y) => a + y, 0);
        // The producer's amendment: the figures make the total, or the sentence gives what they come to and how far that is
        // from it, no more than the cards', the month's and the kinds' rounding to whole FD can make.
        if (mid[2] === undefined) expect(listed).toBe(x.diff);
        else {
          expect(Number(mid[2].replace(/,/g, ""))).toBe(listed);
          expect(Number(mid[3]!.replace(/,/g, ""))).toBe(Math.abs(x.diff! - listed));
          expect(Math.abs(x.diff! - listed)).toBeGreaterThan(0);
          expect(Math.abs(x.diff! - listed)).toBeLessThanOrEqual((m.loads + 1) / 2 + x.kinds.length / 2);
        }
      } else expect(figs.length).toBe(0);
    }
    // The upkeep note: the cards' rows as they summed, and the books' parts on the loads summing to their figure.
    const off = r.offCard!;
    expect(off.cardRows).toBeDefined();
    if (b.upkeepNote) {
      const rows = off.cardRows!;
      expect(b.upkeepNote.startsWith(`The Truck upkeep rows on your pay cards add up to ${fdFull(rows.upkeep)}, and with their `)).toBe(true);
      expect(b.upkeepNote).toContain(` rows they come to ${fdFull(rows.fuel + rows.upkeep + rows.tolls + rows.driver)}. Each card estimates how its load's costs split`);
      const books = /For your loads, the books show (.+)\. That adds up to ([\d,]+)(?:,|\.)/.exec(b.upkeepNote)!;
      const parts = nums(books[1]!.replace(/\(under Taxes\)/g, ""));
      expect(parts.reduce((a, x) => a + x, 0)).toBe(Number(books[2]!.replace(/,/g, "")));
    }
    // The Taxes note: its parts make the Taxes row.
    const taxes = r.spent.find((x) => x.line === "taxes")?.fd ?? 0;
    if (b.taxNote) expect(nums(b.taxNote).reduce((a, x) => a + x, 0)).toBe(taxes);
    expect(taxesNote(r)).toBe(b.taxNote);
  }, 900_000);

  it("the player's January with figures; a month where they cannot add; the other sign", () => {
    const b = monthBridge(month({}));
    expect(b.figures).toBe(true);
    expect(b.line).toBe(
      "Your loads' pay cards add up to +3,298 (4 your dispatcher booked, +2,338; 3 you booked, +960). 2,549 of the month's costs weren't on any load's card: the weekly lease minimum, 1,072; fuel tax, 503; fuel while idle or resting, 330; office, permits and bonds, 300; runs with no load (their fuel, tolls and upkeep, and your pay for driving them), 172; per diem, 90; and taxes, 82. That leaves +749.",
    );
    expect(1_072 + 503 + 330 + 300 + 172 + 90 + 82).toBe(2_549);
    // The producer's amendment: rounding leaves the figures 1 off the total: no figure is moved to fit; the sentence gives
    // what they come to and how far that is from the total.
    const off = monthBridge(month({ offCard: { ...month({}).offCard!, costs: { ...month({}).offCard!.costs, minimum: 1_072.5 } } }));
    expect(off.figures).toBe(true);
    expect(off.line).toContain("weren't on any load's card: the weekly lease minimum, 1,073; fuel tax, 503; fuel while idle or resting, 330;");
    expect(off.line).toContain("and taxes, 82. Those add up to 2,550, within 1 FD of it, because each figure is rounded. That leaves +749.");
    const under = monthBridge(month({ offCard: { ...month({}).offCard!, costs: { ...month({}).offCard!.costs, minimum: 1_070.4 } } }));
    expect(under.line).toContain("the weekly lease minimum, 1,070;");
    expect(under.line).toContain("and taxes, 82. Those add up to 2,547, within 2 FD of it, because each figure is rounded. That leaves +749.");
    // Past what rounding can make (seven cards and the month, 4; seven kinds, 3.5): the kinds alone, as before.
    const far = monthBridge(month({ offCard: { ...month({}).offCard!, costs: { ...month({}).offCard!.costs, minimum: 1_090 } } }));
    expect(far.figures).toBe(false);
    expect(far.line).toContain("weren't on any load's card: the weekly lease minimum; fuel tax; fuel while idle or resting;");
    // Income over costs: both with figures.
    const other = monthBridge(month({ earned: [{ line: "loads", fd: 14_218 }, { line: "goods", fd: 600 }], loads: 3, delivered: { dispatcher: { loads: 2, profitFd: 100 }, owner: { loads: 1, profitFd: 49 } }, offCard: { costs: { overhead: 300 }, income: { goods: 900 }, cardDrawFd: 3_859, idleFuelFd: 0 }, idleFuelFd: 0 }));
    expect(other.line).toContain("Outside your loads' cards, the month took in 600 more than it spent: goods sold to the market, 900, minus office, permits and bonds, 300.");
  });

  it("the upkeep note against the cards' rows and the books; the Taxes row by part", () => {
    const base = month({});
    const cardRows = { fuel: 5_115, upkeep: 1_565, tolls: 16, driver: 0 };
    const onCard = { fuel: 5_079.25, maintenance: 1_496.41, taxes: 104.75, tolls: 15.21, lessor: 7_068.59 };
    const r = month({ spent: [...base.spent.filter((x) => x.line !== "taxes"), { line: "maintenance", fd: 1_496 }, { line: "taxes", fd: 105 }], offCard: { ...base.offCard!, cardRows, onCard, taxBy: { cards: 104.75 } } });
    const b = monthBridge(r);
    expect(b.upkeepNote).toBe(
      "The Truck upkeep rows on your pay cards add up to 1,565, and with their Fuel and Tolls rows they come to 6,696. Each card estimates how its load's costs split into those rows, so only the total matches the rows here. For your loads, the books show fuel 5,079, maintenance and repairs 1,496, tolls 15 and sales tax on the upkeep 105 (under Taxes). That adds up to 6,695, 1 under the cards because each card is rounded to whole FD.",
    );
    expect(5_115 + 1_565 + 16).toBe(6_696);
    expect(5_079 + 1_496 + 15 + 105).toBe(6_695);
    // The producer's amendment: a kind whose whole row was on the loads takes the row's own figure (a row's whole FD is its
    // largest-remainder share, which can be the amount's floor): 15.6 of tolls under a Tolls row of 15 reads "tolls 15".
    const tolls = month({ ...r, spent: [...r.spent.filter((x) => x.line !== "tolls"), { line: "tolls", fd: 15 }], offCard: { ...r.offCard!, onCard: { ...onCard, tolls: 15.6 } } });
    expect(monthBridge(tolls).upkeepNote).toContain(", tolls 15 and sales tax on the upkeep 105 (under Taxes). That adds up to 6,695,");
    // Farther from the row than 1 FD (part of the row was off the loads): the loads' own amount, rounded.
    const part = month({ ...r, spent: [...r.spent.filter((x) => x.line !== "tolls"), { line: "tolls", fd: 40 }], offCard: { ...r.offCard!, onCard: { ...onCard, tolls: 15.6 } } });
    expect(monthBridge(part).upkeepNote).toContain(", tolls 16 and sales tax on the upkeep 105 (under Taxes). That adds up to 6,696");
    expect(b.taxNote).toBe("All of it: 105 sales tax on your loads' truck upkeep, inside your pay cards' costs.");
    // Two parts that make the row; parts that don't make it say nothing.
    const two = month({ spent: [...base.spent.filter((x) => x.line !== "taxes"), { line: "taxes", fd: 124 }], offCard: { ...base.offCard!, taxBy: { cards: 100.2, holding_cost: 23.6 } } });
    expect(taxesNote(two)).toBe("Of this: 100 sales tax on your loads' truck upkeep, inside your pay cards' costs; and 24 holding cost on cash over your working capital.");
    expect(taxesNote(month({ spent: [...base.spent.filter((x) => x.line !== "taxes"), { line: "taxes", fd: 125 }], offCard: { ...base.offCard!, taxBy: { cards: 100.2, holding_cost: 23.6 } } }))).toBeNull();
    // The cards and the books farther apart than the cards' rounding: no note.
    expect(monthBridge(month({ ...r, offCard: { ...r.offCard!, cardRows: { ...cardRows, fuel: 5_200 } } })).upkeepNote).toBeNull();
    // A month whose cards were not all counted: no upkeep note.
    expect(monthBridge(month({ ...r, loads: 8 })).upkeepNote).toBeNull();
    // The explainers say where the sales tax on upkeep sits.
    expect(PENDING_EXPLAIN["month.taxes"]!.how).toContain("A load's pay card includes the sales tax on its upkeep in its costs. Here, that tax is under Taxes, not Maintenance and repairs.");
    expect(PENDING_EXPLAIN["month.maintenance"]!.how).toContain("The sales tax on it is under Taxes.");
  });

  it("a first month's opening line against the cash the company opened at; a second month without it", async () => {
    const p = await played(5_353);
    const [first, second] = p.months;
    expect(p.openedAt).toBe(4_700);
    expect(first!.opening).toBeDefined();
    expect(openingLine(first!)).toBe(`Of the ${fdFull(5_000)}, 300 went to office, permits and bonds the day your company started, so you began the game with ${fdFull(p.openedAt)}.`);
    expect(first!.moved.find((x) => x.line === "capital")!.fd).toBe(5_000);
    expect(second).toBeDefined();
    expect(second!.opening).toBeUndefined();
    expect(openingLine(second!)).toBeNull();
    // A first month whose figures don't add: none.
    expect(openingLine({ ...first!, opening: { ...first!.opening!, cashFd: 4_699 } })).toBeNull();
    const card = src("ui", "MonthReport.tsx");
    expect(card).toContain('{x.line === "capital" && first && opening ? (');
    expect(card).toContain("const opening = first ? openingLine(r) : null;");
  }, 900_000);
});

describe("4: a lost bid says what set its rate", () => {
  it("lost to a lower rate at the floor, over it, to a dearer carrier, and to the truck's own win", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadFrom(g, truck, truck.hub, {});
    const order = c.orders.findIndex((o) => o.kind === "bid");
    const bidOrder = c.orders[order] as Extract<StandingOrder, { kind: "bid" }>;
    expect(bidOrder.price.mode).toBe("clearsNear");
    const base = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, order, rate: 3.1, breakEven: 3.1, netFd: 0, dhMi: 0, fromPlace: l.originPlace, toPlace: l.destPlace } as unknown as DispatchLogEntry;
    const lostTo = { companyId: 1, rate: 2.9, name: "Rival Lines" };
    expect(didLine(w, c, { ...base, result: "lost", atFloor: true, lostTo } as DispatchLogEntry)!.endsWith("lost to Rival Lines at 2.90/mi. Your bid was your floor for that load.")).toBe(true);
    // Page batch P17, item 8(b): with no record of how the order priced, the plain words.
    const over = { ...base, result: "lost", atFloor: false, lostTo } as DispatchLogEntry;
    expect(didLine(w, c, over)!.endsWith("lost to Rival Lines at 2.90/mi. Your bid was over your floor. This one cleared lower.")).toBe(true);
    // Page batch P19, item 3: the price rule the entry kept (dispatcherLimits.ts Judged.price), the engine's own record.
    const near = { ...over, price: { mode: "clearsNear", pct: 0.1 } } as DispatchLogEntry;
    logDispatch(w, c, near);
    expect(didLine(w, c, near)!.endsWith("lost to Rival Lines at 2.90/mi. Your bid was over your floor, based on what loads like it usually clear near. This one cleared lower.")).toBe(true);
    // A line keeps its words when the order's price mode is changed after.
    const mode = bidOrder.price.mode;
    (bidOrder.price as { mode: string }).mode = "breakEvenPlus";
    expect(didLine(w, c, near)!.endsWith("based on what loads like it usually clear near. This one cleared lower.")).toBe(true);
    (bidOrder.price as { mode: string }).mode = mode;
    // A bid its order priced another way: no "clear near".
    const other = { ...over, loadId: l.id + 1_000_000, price: { mode: "breakEvenPlus", pct: 0.1 } } as DispatchLogEntry;
    logDispatch(w, c, other);
    expect(didLine(w, c, other)!.endsWith("Your bid was over your floor, priced from your bid order. This one cleared lower.")).toBe(true);
    // No price rule kept (the record off, or an entry from before): the plain words.
    const none = { ...over, order: c.orders.length + 5 } as DispatchLogEntry;
    logDispatch(w, c, none);
    expect(didLine(w, c, none)!.endsWith("Your bid was over your floor. This one cleared lower.")).toBe(true);
    // A dearer carrier, no carrier, a win: nothing added.
    for (const e of [
      { ...base, result: "lost", atFloor: false, lostTo: { ...lostTo, rate: 3.3 } },
      { ...base, result: "lost", atFloor: false },
      { ...base, result: "won", atFloor: false },
    ]) expect(didLine(w, c, e as DispatchLogEntry)).not.toMatch(/your floor/);
    // The engine's rule (standingOrders.ts priceLoad), which the notes state.
    const so = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "engine", "src", "standingOrders.ts"), "utf8");
    expect(so).toContain("const eased = ask * (1 - desperate * 0.5) + least * desperate * 0.5;");
    expect(so).toContain("const plain = Math.max(least, Math.min(eased, hardCap(w, load)));");
    expect(so).toContain("atFloor: rate === least");
  }, 120_000);
});

describe("5: the log folds a round's also-rans into its won line", () => {
  const entry = (w: World, truck: Truck, l: Load, round: number, t: number, x: Partial<{ result: string; lostTo: unknown }>): DispatchLogEntry =>
    ({ kind: "bid", t, round, truckId: truck.id, loadId: l.id, order: 0, rate: 3.1, breakEven: 3.1, netFd: 0, profitFd: 50, dhMi: 0, atFloor: false, fromPlace: l.originPlace, toPlace: l.destPlace, result: "pending", ...x }) as unknown as DispatchLogEntry;

  it("one win and four also-rans; a win and a named loss; no win; the fold", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadFrom(g, truck, truck.hub, {});
    await withGame(g, () => {
      const no = truckNumber(w, truck);
      // Round 1: a win and four lost only because of it.
      const r1 = w.round;
      logDispatch(w, c, entry(w, truck, l, r1, w.t, { result: "won" }));
      for (let i = 0; i < 4; i++) logDispatch(w, c, entry(w, truck, l, r1, w.t, { result: "lost" }));
      let lines = didLines(w, c);
      expect(lines.filter((s) => s.includes(PENDING.didLostWonOther)).length).toBe(0);
      expect(lines[0]!.endsWith(" (its bids on 4 other loads were dropped when this one won)")).toBe(true);
      expect(lines[0]).toContain(`Truck ${no} bid`);
      // Round 2: a win, one lost to a named carrier (its own line), one also-ran.
      const r2 = r1 + 1;
      logDispatch(w, c, entry(w, truck, l, r2, w.t + 60, { result: "won" }));
      logDispatch(w, c, entry(w, truck, l, r2, w.t + 60, { result: "lost", lostTo: { companyId: 1, rate: 2.9, name: "Rival Lines" } }));
      logDispatch(w, c, entry(w, truck, l, r2, w.t + 60, { result: "lost" }));
      lines = didLines(w, c);
      // Page batch P18, item 11: with a loss to a named carrier in the round, the won line gives the round's whole account.
      expect(lines[0]!.endsWith(PENDING.didRoundAccount(1, 1))).toBe(true);
      expect(lines.some((s) => s.includes("lost to Rival Lines at 2.90/mi"))).toBe(true);
      // Round 3: no win; its losses keep their lines.
      const r3 = r2 + 1;
      logDispatch(w, c, entry(w, truck, l, r3, w.t + 120, { result: "lost" }));
      logDispatch(w, c, entry(w, truck, l, r3, w.t + 120, { result: "lost" }));
      lines = didLines(w, c);
      expect(lines.filter((s) => s.endsWith(PENDING.didLostOpen)).length).toBe(2);
      // The fold: the five, then the next ten, newest first, from the same log.
      for (let k = 0; k < 14; k++) logDispatch(w, c, entry(w, truck, l, r3 + 1 + k, w.t + 180 + k * 60, { result: "lost" }));
      const five = didLines(w, c);
      const ten = didEarlierLines(w, c);
      expect(five.length).toBe(DID_LINES);
      expect(ten.length).toBe(DID_EARLIER);
      expect(dispatchLogOf(w, c.id).length).toBeGreaterThan(DID_LINES + DID_EARLIER);
      // The ten follow the five: none repeated, and the fifteen read newest first as one list.
      expect(ten.every((s) => !five.includes(s))).toBe(true);
      const times = [...five, ...ten].map((s) => s.split(" · ")[0]!);
      const at = dispatchLogOf(w, c.id).map((e) => whenAt(w, e.t));
      expect(times.every((x, i) => i === 0 || at.lastIndexOf(x) <= at.lastIndexOf(times[i - 1]!))).toBe(true);
    });
    const ui = src("ui", "LimitsUI.tsx");
    expect(ui).toContain('<details class="fold didearlier">');
    // The producer's amendment: the summary takes the fold's rule and the phone's 40 px target.
    expect(ui).toContain('<summary class="small tap40" {...help("desk.didEarlier")}>{PENDING.didEarlier}</summary>');
    expect(PENDING.didEarlier).toBe("Earlier");
    expect(PENDING.didAlsoBid(1)).toBe(" (its bid on 1 other load was dropped when this one won)");
    // The engine keeps 14 days, 40 entries a truck and 600 in all.
    expect(w.cfg.dispatcher.limits.logDays).toBe(14);
    expect(logCapOf(w, c)).toBe(Math.min(600, 40 * (w.trucksByCompany.get(c.id)?.length ?? 1)));
  }, 120_000);
});

describe("6: a load's sheet opens at its top", () => {
  it("the boxes that scroll around a card, nearest first: the phone's sheet past a panel that doesn't, the laptop's panel", () => {
    const node = (parent: ScrollNode | null, scrollHeight: number, clientHeight: number, overflow: string, scrollTop = 0) => ({ parentElement: parent, scrollHeight, clientHeight, scrollTop, overflow });
    type N = ReturnType<typeof node>;
    const of = (el: N) => el.overflow;
    // Phone: card in .panelbox (visible, taller than its box), in .sheetbody (auto, scrolled to 1,297), in the page.
    const page = node(null, 2_000, 800, "visible");
    const sheet = node(page, 4_000, 700, "auto", 1_297);
    const panel = node(sheet, 3_900, 3_900, "visible");
    const card = node(panel, 80, 80, "visible");
    expect(scrollBoxesOf<N>(card, of)).toEqual([sheet]);
    // Laptop: the panel scrolls itself.
    const pagel = node(null, 900, 900, "visible");
    const panell = node(pagel, 3_000, 800, "scroll", 640);
    const cardl = node(panell, 80, 80, "visible");
    expect(scrollBoxesOf<N>(cardl, of)).toEqual([panell]);
    // Nothing scrolls: none.
    expect(scrollBoxesOf<N>(node(node(null, 10, 10, "auto"), 5, 5, "visible"), of)).toEqual([]);
    expect(scrollBoxesOf<N>(null, of)).toEqual([]);
    const board = src("ui", "panels", "Board.tsx");
    // The sheet opens at its top; the list's place is kept when a card opens it and put back on Back or a bid; a booking
    // goes to the Truck tab at its top (P12) and forgets it.
    expect(board).toContain("useLayoutEffect(() => sheetAtTop(top.current), [l.id]);");
    expect(board).toContain('<div class="stack loadsheet" ref={top}>');
    expect(board).toContain("onClick={(ev) => openLoad(l.id, ev.currentTarget as Element)}");
    expect(board).toContain("if (id === null) listBack();");
    expect(board).toContain("    listAt = [];\n    setTab(\"fleet\");\n    tabAtTop();");
    expect(board.match(/listBack\(\);/g)?.length).toBe(2);
    expect(src("ui", "Walkthrough.tsx")).toContain("const box = scrollBoxesOf(card, (el) => getComputedStyle(el).overflowY)[0] ?? null;");
  });
});

describe("7: Home time and a load that pays the minimum", () => {
  it("all of the unpaid part, part of it, none, after the close, no load; the truck card's figures and the delivery's", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    await withGame(g, () => {
      // No load: the line as before.
      const r0 = weekRent(w, truck)!;
      expect(truck.lease).not.toBe("owned");
      // Page batch P20, item 10: the minimum in the ledger's cents first (ledger.ts ledgerFd), the figure the week's close posts.
      const unpaid0 = Math.round(ledgerFd(r0.minimumFd)) - Math.round(r0.paidFd);
      expect(unpaid0).toBeGreaterThan(0);
      expect(minimumPaidByLoad(w, truck, unpaid0)).toBeNull();
      expect(homeMinimumDue(w, truck, weekCloseT(w) + 1)).toBe(`The ${fdFull(unpaid0)} still owed on the lease minimum is due ${weekClosesAt(w)}.`);
      // The truck card's figures: paid of the minimum, and the unpaid is their difference.
      expect(leaseLine(w, truck)).toContain(`${fdFull(Math.round(r0.paidFd))} of ${fdFull(Math.round(ledgerFd(r0.minimumFd)))} paid`);
    });
    // A load booked: its lessor share, when it delivers before the close.
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, { bookNow: 9, ceiling: 30 });
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
    await withGame(g, () => {
      const r = weekRent(w, truck)!;
      const unpaid = Math.round(ledgerFd(r.minimumFd)) - Math.round(r.paidFd); // page batch P20, item 10: in the ledger's cents first
      const share = Math.round(w.cfg.costs.npcLeaseShareOfGross * l.clearedRate * l.miles);
      expect(freeOf(w, truck).run.t).toBeLessThan(weekCloseT(w));
      expect(minimumPaidByLoad(w, truck, unpaid)).toBe(Math.min(unpaid, share));
      const line = homeMinimumDue(w, truck, weekCloseT(w) + 1)!;
      console.log("P15 item 7:", line, JSON.stringify({ unpaid, share }));
      expect(line).toBe(share >= unpaid ? `This load pays the ${fdFull(unpaid)} still owed on the lease minimum.` : `This load pays ${fdFull(share)} of your unpaid ${fdFull(unpaid)} lease minimum, leaving ${fdFull(unpaid - share)} due ${weekClosesAt(w)}.`);
      // Part of it: a load whose share is under the unpaid part.
      const was = l.clearedRate;
      l.clearedRate = (unpaid / 2) / (w.cfg.costs.npcLeaseShareOfGross * l.miles);
      const part = Math.round(w.cfg.costs.npcLeaseShareOfGross * l.clearedRate * l.miles);
      expect(homeMinimumDue(w, truck, weekCloseT(w) + 1)).toBe(`This load pays ${fdFull(part)} of your unpaid ${fdFull(unpaid)} lease minimum, leaving ${fdFull(unpaid - part)} due ${weekClosesAt(w)}.`);
      l.clearedRate = was;
      // None: the company's own goods pay the lessor no share.
      l.shipperId = c.id;
      expect(minimumPaidByLoad(w, truck, unpaid)).toBeNull();
      l.shipperId = null;
      // Delivering after the close: the line as before.
      const hours = l.routeHours;
      l.routeHours = 24 * 30;
      expect(freeOf(w, truck).run.t).toBeGreaterThanOrEqual(weekCloseT(w));
      expect(homeMinimumDue(w, truck, weekCloseT(w) + 1)).toBe(`The ${fdFull(unpaid)} still owed on the lease minimum is due ${weekClosesAt(w)}.`);
      l.routeHours = hours;
    });
    // The delivery: what the week's shares paid moves by the share the line named (no detention on this load).
    const r1 = weekRent(w, truck)!;
    const before = r1.paidFd;
    const said = minimumPaidByLoad(w, truck, Math.round(r1.minimumFd) - Math.round(r1.paidFd));
    const close = weekCloseT(w);
    for (let h = 0; h < 24 * 5 && truck.loadId === l.id; h++) g.stepHour();
    expect(truck.loadId).not.toBe(l.id);
    expect(w.t).toBeLessThan(close);
    const paidNow = weekRent(w, truck)!.paidFd;
    if (said !== null) expect(Math.abs(Math.min(Math.round(r1.minimumFd) - Math.round(before), Math.round(paidNow - before)) - said)).toBeLessThanOrEqual(1);
  }, 300_000);
});

describe("8: sitting's cost, and where the night-stop tick is", () => {
  it("the idle card's figure is the day's end posting, without per diem at home and with it away", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    withLimits(g, ALL_ON);
    const seen: { kind: string; fd: number; said: { fuelFd: number; perDiemFd: number } | null }[] = [];
    const post = w.ledger.post.bind(w.ledger);
    w.ledger.post = (t, from, to, amountFd, ref, mode) => {
      if (from === companyAccount(c.id) && ((to === "sink:idle_fuel" && ref === `idle:${truck.id}`) || to === "sink:per_diem")) seen.push({ kind: to, fd: amountFd, said: sitCostOf(w, truck) });
      return post(t, from, to, amountFd, ref, mode);
    };
    expect(truck.status).toBe("idle");
    const k = w.cfg.costs.idleFuelGalPerDay * fuelPrice(w) * (truck.mods.apu ? 0.5 : 1) * (1 - stakeDiscount(w, c));
    expect(sitCostOf(w, truck)!.fuelFd).toBe(Math.round(k));
    expect(sitCostOf(w, truck)!.perDiemFd).toBe(0);
    expect(sitCostLine(w, truck)).toBe(`Sitting costs about ${fdFull(Math.round(k))} FD a day in fuel, charged at the end of each day.`);
    // To the day's end at home: fuel, and no per diem.
    const day = dayOf(w.t, w.cfg);
    while (dayOf(w.t, w.cfg) === day) g.stepHour();
    const fuel = seen.filter((x) => x.kind === "sink:idle_fuel");
    expect(fuel.length).toBe(1);
    expect(Math.round(fuel[0]!.fd)).toBe(fuel[0]!.said!.fuelFd);
    expect(seen.filter((x) => x.kind === "sink:per_diem").length).toBe(0);
    // Away from home, idle a full day: per diem charging, named with its figure.
    const far = w.net.hubs.map((_, i) => i).find((h) => hubMiles(w, c.homeHub, h) > w.cfg.map.nearbyRadiusMi + 50)!;
    truck.hub = far;
    truck.place = placeOfHub(far);
    truck.idleSinceT = w.t - w.cfg.time.gameMinutesPerDay;
    const away = sitCostOf(w, truck)!;
    expect(away.perDiemFd).toBe(Math.round(w.cfg.labor.driver.perDiemFd * (truck.mods.sleeper ? 0.5 : 1)));
    expect(sitCostLine(w, truck)).toBe(`Sitting costs about ${fdFull(away.fuelFd)} FD a day in fuel, charged at the end of each day, and ${fdFull(away.perDiemFd)} FD a day in per diem while it sits away from home.`);
    seen.length = 0;
    const day2 = dayOf(w.t, w.cfg);
    while (dayOf(w.t, w.cfg) === day2) g.stepHour();
    const pd = seen.filter((x) => x.kind === "sink:per_diem");
    expect(pd.length).toBe(1);
    expect(Math.round(pd[0]!.fd)).toBe(pd[0]!.said!.perDiemFd);
    const f2 = seen.filter((x) => x.kind === "sink:idle_fuel");
    expect(Math.round(f2[0]!.fd)).toBe(f2[0]!.said!.fuelFd);
    // A truck on a job: none.
    expect(sitCostOf(w, { ...truck, status: "loaded" } as Truck)).toBeNull();
    expect(src("ui", "SitsUI.tsx")).toContain('{cost ? <p class="small sitcost">{cost}</p> : null}');
    expect(src("ui", "panels", "Fleet.tsx")).toContain('{limits && sitCostLine(w, t) ? <p class="small sitcost">{sitCostLine(w, t)}</p> : null}');
    // The producer's amendment: the idle card too (a truck a day idle with loads in reach that pay), and under the Leave-it line
    // of an idle truck with no card of its own at the top of the tab.
    expect(src("ui", "panels", "Fleet.tsx").split('{limits && sitCostLine(w, t) ? <p class="small sitcost">{sitCostLine(w, t)}</p> : null}').length - 1).toBe(2);
    expect(src("ui", "LimitsUI.tsx").split('{sit ? <p class="small sitcost">{sit}</p> : null}').length - 1).toBe(2);
    expect(src("ui", "LimitsUI.tsx")).toContain('const sit = t.status === "idle" && !resting(w, t) && !wallTrucks().some((x) => x.id === t.id) && !stuckTrucks().some((x) => x.id === t.id) ? sitCostLine(w, t) : null;');
  }, 300_000);

  it("the shoulder sentence names the card, the tab and the switch's place against the form", () => {
    expect(PENDING.shoulderPointer(PENDING.nightStopSwitchName, DISPATCHER.title, DISPATCHER.moreRules)).toBe("To stop in a town when one is in reach, turn on Stop in a town at night on Your dispatcher's card, on the Truck tab, just under More rules.");
    const form = src("ui", "panels", "Dispatcher.tsx");
    // The switch is after the More rules fold closes, not inside it.
    expect(form.indexOf("name={PENDING.nightStopSwitchName}")).toBeGreaterThan(form.lastIndexOf("</details>", form.indexOf("name={PENDING.nightStopSwitchName}")));
    expect(form.indexOf("<summary class=\"tap40\" onClick={() => iuliiaFirst(\"dispatcher:rules\")}>{DISPATCHER.moreRules}</summary>")).toBeLessThan(form.indexOf("name={PENDING.nightStopSwitchName}"));
    expect(src("ui", "panels", "Fleet.tsx")).toContain("<DispatcherCard />");
    expect(src("ui", "panels", "Rolling.tsx")).toContain("PENDING.shoulderPointer(PENDING.nightStopSwitchName, DISPATCHER.title, DISPATCHER.moreRules)");
  });
});

describe("9: the books' month in days", () => {
  it("the fuel tax's period and next close across a close; the card's days for a first month and a later one", async () => {
    const p = await played(5_353);
    const w = p.g.w;
    const days = w.cfg.time.daysPerMonth;
    expect(days).toBe(30);
    // Before the close, the next close is the close itself; after it, one period later.
    expect(p.closes.before).toBe(p.closes.closedT);
    expect(p.closes.after! - p.closes.before!).toBe(days * w.cfg.time.gameMinutesPerDay);
    expect(PENDING.moneyFuelTaxNote("0.20", "Fri Mar 2 00:00", days)).toBe("You pay 0.20 FD for each gallon you burn. The bill comes when this 30-day month closes: Fri Mar 2 00:00."); // page batch P20, item 10
    expect(src("ui", "panels", "Money.tsx")).toContain("PENDING.moneyFuelTaxNote(tax.perGal.toFixed(2), whenAt(w, tax.closesT, true), w.cfg.time.daysPerMonth)");
    // The card's days: the first month from the day the company began to the day before its close; a later one from the
    // close (its first day) to the day before the next.
    const [first, second] = p.months;
    expect(first!.fromDay).toBe(p.c.createdDay);
    expect(monthSpan(first!)).toBe(`${shortDate(first!.fromDay)} to ${shortDate(first!.closedDay - 1)}`);
    expect(monthSpan(first!)).toBe("Jan 11 to Jan 30");
    expect(second!.fromDay).toBe(first!.closedDay);
    expect(monthSpan(second!)).toBe(`${shortDate(first!.closedDay)} to ${shortDate(second!.closedDay - 1)}`);
    expect(second!.closedDay - second!.fromDay).toBe(days);
    // The close: as the day the report's closedDay names begins (Jan 31 00:00 for January).
    expect(p.closes.closedT).toBe(first!.closedDay * w.cfg.time.gameMinutesPerDay);
    expect(monthSpan({ fromDay: 0, closedDay: 30 })).toBe("Jan 1 to Jan 30");
    expect(src("ui", "MonthReport.tsx")).toContain('<p class="small muted monthspan">{monthSpan(r)}</p>');
    void MONTH;
  }, 900_000);
});

describe("10: 'Head for home after' says what it does", () => {
  it("the form's words from the rules; the due-home lines say when the count starts again", async () => {
    const { g, c } = await game();
    const w = g.w;
    w.cfg = { ...w.cfg, labor: { ...w.cfg.labor, dueHomePlan: { enabled: true, leadDays: 5 } } };
    expect(homeAfterLine(w, c)).toBe(
      "Starting 5 days before that, your dispatcher takes only loads toward home. Once the days are up and the truck is within 150 mi of home, the driver starts 5 days off. Days out start over at 0 at the end of any day the truck is sitting within 150 mi of home, with or without days off. To give days off anytime, use Home time on the truck's card.",
    );
    w.cfg = { ...w.cfg, labor: { ...w.cfg.labor, dueHomePlan: { enabled: false, leadDays: 5 } } };
    expect(homeAfterLine(w, c)).toBe(
      "Once the days are up, your dispatcher takes only loads toward home. When the truck is within 150 mi of home, the driver starts 5 days off. Days out start over at 0 at the end of any day the truck is sitting within 150 mi of home, with or without days off. To give days off anytime, use Home time on the truck's card.",
    );
    expect(PENDING.nextWontHome(false, "150")).toBe("Your dispatcher won't take it: the driver is due home, so it only takes loads toward home. Days out start over at 0 at the end of any day the truck is sitting within 150 mi of home, with or without days off.");
    expect(PENDING.sitHomeOnly("dry van", "150")).toBe("Its driver is due home, so your dispatcher takes only loads toward home. No dry van load in reach that way pays this truck. Days out start over at 0 at the end of any day the truck is sitting within 150 mi of home, with or without days off.");
    expect(src("ui", "panels", "Dispatcher.tsx")).toContain('<p class="muted small homeafterrule">{homeAfterLine(w, c)}</p>');
  }, 120_000);

  it("the rule as the player met it: a day's end standing at home sets the count to 0 with no days off", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const d = w.staff[truck.driverId - 1]!;
    d.awayDays = 20;
    expect(hubMiles(w, c.homeHub, truck.hub)).toBeLessThanOrEqual(w.cfg.map.nearbyRadiusMi);
    expect(truck.status).toBe("idle");
    const day = dayOf(w.t, w.cfg);
    while (dayOf(w.t, w.cfg) === day) g.stepHour();
    expect(d.awayDays).toBe(0);
    expect(d.homeUntilDay).toBeNull();
  }, 120_000);
});

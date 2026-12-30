import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { bestRunFor, dayOf, homeCallOffOn, dispatchLogOf, emptyRunCost, logDispatch, placeLegMiles, placeOfHub, type Company, type DispatchLogEntry, type Load, type StandingOrder, type Truck } from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { boardRows, profitOver, rateShown, type BoardRow } from "../src/board.js";
import { closedMonths, monthReport, noteDelivered, shownReport, type MonthReport } from "../src/books.js";
import { MONTH } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { fdFull, profitSigned, weekdayDate } from "../src/format.js";
import { DEFAULT_ORDERS, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { fuelTaxSoFar, perDiemRule, weekCosts } from "../src/ledger.js";
import { cashShareWords, didLine, insteadLine, nextBidLine, nextThree, wouldBidOf, type NextCard } from "../src/limitsui.js";
import { costChipWord } from "../src/moneymotion.js";
import { payLine, payProfit, wholeLine, type TruckBefore } from "../src/rolling.js";
import { afterHomeTap, afterRunHome, homeDaysOf, losingWhat, lostAtFloor, offerRunTap, queuedJob, returnLeaseOpens } from "../src/sitsui.js";
import { S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { monthBridge } from "../src/ui/MonthReport.js";
import { ordersWait, reloadAhead, stepText, walkProgress, walkSteps } from "../src/walkthrough.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P14 of the dispatcher's set (2026-12-10): 1 the month card adds up from the pay cards to Kept; 2 a losing bid
 * says what set it; 3 the Next load card says what leaving a load to the dispatcher does; 4 the fuel tax on Money before
 * it is charged; 5 per diem's one name and when it charges; 6 Julia's "Turn it on" asks once; 7 Home time's run home; 8
 * Julia's Next keeps her words in view; 9 What now? and Return lease; 10 the reload with the dispatcher off. Levers set in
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
  const c = g.join("Page P14 Freight", "oo", "LAX")!;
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

/** The signed whole figure as the month card gives it ("+749", "−80"). */
const sgn = (x: number): string => `${x < 0 ? "−" : "+"}${fdFull(Math.abs(x))}`;

/**
 * A month played to its close in a test world, an owner who drives, the first load booked by hand and the rest by the
 * dispatcher, each delivery's pay card noted as main.tsx notes it (its Profit, its minimum part and its pay row, from the
 * truck as the page last saw it before the hour).
 */
async function playedMonth(seed: number): Promise<{ g: TestGame; c: Company; r: MonthReport; raw: MonthReport }> {
  const { g, c, truck } = await game(seed);
  const w = g.w;
  withLimits(g, ALL_ON);
  const hand = new Set<number>();
  const before = new Map<number, TruckBefore>();
  g.onEvent((e) => {
    if (e.kind !== "delivered" || e.companyId !== c.id) return;
    const t = w.trucks[e.truckId - 1];
    const l = w.loads.get(e.loadId);
    if (!t || !l) return;
    const card = wholeLine(payLine(w, t, l, e.grossFd, e.costFd, before.get(t.id) ?? { emptyMi: 0, depositFd: t.depositFd ?? 0 }, e.rentOwedFd));
    noteDelivered(w, c.id, hand.has(l.id) ? "owner" : "dispatcher", payProfit(card), { rentFd: card.rent ?? 0, drawFd: card.draw });
  });
  const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((x) => !x.block && x.profitBook > 0)!;
  hand.add(row.l.id);
  expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
  expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
  for (let h = 0; h < 40 * 24 && closedMonths(w, c).length < 1; h++) {
    for (const t of w.trucksByCompany.get(c.id) ?? []) before.set(t.id, { emptyMi: t.emptyMi, depositFd: t.depositFd ?? 0 });
    g.stepHour();
  }
  const m = closedMonths(w, c)[0]!;
  const raw = monthReport(m);
  return { g, c, r: shownReport(raw), raw };
}

/** A month as the screen shows it, built by hand for the cases a played month can't be steered into. */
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

describe("1: the month card adds up from the pay cards to Kept", () => {
  it("a played month: Kept less your pay is the profit row; the cards and the middle figure make it; the kinds are Spent rows above 0", async () => {
    const { r, raw } = await playedMonth(5_353);
    const b = monthBridge(r);
    // The owner drove: the pay row is the month's draw, and Kept less it is the profit row, in whole FD as shown.
    expect(r.drawFd).toBeGreaterThan(0);
    expect(b.pay).toBe(r.drawFd);
    expect(b.profit).toBe(r.keptFd - r.drawFd);
    // The heading leads with the profit row's figure, then Kept's.
    expect(b.heading).toContain(`profit ${sgn(b.profit!)} FD`);
    expect(b.heading).toContain(r.keptFd < 0 ? `lost ${fdFull(-r.keptFd)} FD` : `kept ${fdFull(r.keptFd)} FD`);
    // Both kinds of booking delivered, and the line starts from their sum.
    const d = r.delivered!;
    expect(d.owner.loads).toBeGreaterThanOrEqual(1);
    expect(d.dispatcher.loads).toBeGreaterThanOrEqual(1);
    const sum = d.owner.profitFd + d.dispatcher.profitFd;
    expect(b.line).toContain(`Your loads' pay cards add up to ${sgn(sum)} (${d.dispatcher.loads} your dispatcher booked, ${sgn(d.dispatcher.profitFd)}; ${d.owner.loads} you booked, ${sgn(d.owner.profitFd)}).`);
    // The cards less the middle figure is the profit row, and the line ends on it.
    expect(sum - b.diff!).toBe(b.profit);
    expect(b.line!.endsWith(`That leaves ${sgn(b.profit!)}.`)).toBe(true);
    if (b.diff! > 0) expect(b.line).toContain(`${fdFull(b.diff!)} of the month's costs`);
    // What the books kept beside the lines accounts for the middle figure, to the cards' rounding: every cost no card
    // carried, less income on none, plus the owner's pay on miles no card counted.
    const off = raw.offCard!;
    const tracked = Object.values(off.costs).reduce((s, x) => s + x, 0) - Object.values(off.income).reduce((s, x) => s + x, 0) + (r.drawFd - off.cardDrawFd);
    console.log(JSON.stringify({ heading: b.heading, line: b.line, diff: b.diff, tracked, costs: off.costs, income: off.income, cardDraw: off.cardDrawFd, draw: r.drawFd, spent: r.spent, earned: r.earned, kept: r.keptFd, fuelIdle: b.fuelIdle }));
    expect(Math.abs(b.diff! - tracked)).toBeLessThanOrEqual((d.owner.loads + d.dispatcher.loads) / 2 + 2);
    // Each kind named sits in a row the card shows above 0 (the owner's pay on other miles in the pay row).
    const rows: Record<string, string[]> = { minimum: ["lessor"], minimumShort: ["lessor"], lessor: ["lessor"], idleFuel: ["fuel"], runs: ["fuel", "maintenance", "tolls", "wages", "taxes"], runsPay: ["fuel", "maintenance", "tolls", "wages", "taxes"], perDiem: ["wages"], bus: ["wages"] };
    expect(b.kinds.length).toBeGreaterThan(0);
    for (const k of b.kinds) {
      if (k === "pay") continue;
      expect((rows[k] ?? [k]).some((line) => (r.spent.find((x) => x.line === line)?.fd ?? 0) > 0 || (line === "fees" && (r.earned.find((x) => x.line === "fees")?.fd ?? 0) < 0))).toBe(true);
      expect(b.line).toContain(PENDING.monthKind[k]!);
    }
    // The Fuel row's line: the month's idle and resting fuel, whole, never over the row.
    if (r.idleFuelFd >= 1) expect(b.fuelIdle).toBe(`of which ${fdFull(Math.min(r.idleFuelFd, r.spent.find((x) => x.line === "fuel")!.fd))} FD while idle or resting`);
  }, 600_000);

  it("the player's January, line by line: 4,608 − 3,859 = 749, and 3,298 − 2,549 = 749", () => {
    const r = month({});
    const b = monthBridge(r);
    expect(b.heading).toBe("January · profit +749 FD · kept 4,608 FD");
    expect(b.pay).toBe(3_859);
    expect(b.profit).toBe(749);
    expect(r.keptFd - b.pay!).toBe(b.profit);
    expect(b.diff).toBe(2_549);
    expect(3_298 - b.diff!).toBe(b.profit);
    // The kinds: the minimum's part of the share, the tax, the idle fuel, the office, the runs with the pay for them (the
    // month's draw 12 over the cards' rows), the per diem and the taxes, largest first; each a Spent row above 0.
    // Page batch P15, item 3(a): each kind with its figure, the figures making 2,549.
    expect(b.line).toBe(
      "Your loads' pay cards add up to +3,298 (4 your dispatcher booked, +2,338; 3 you booked, +960). 2,549 of the month's costs weren't on any load's card: the weekly lease minimum, 1,072; fuel tax, 503; fuel while idle or resting, 330; office, permits and bonds, 300; runs with no load (their fuel, tolls and upkeep, and your pay for driving them), 172; per diem, 90; and taxes, 82. That leaves +749.",
    );
    expect(b.fuelIdle).toBe("of which 330 FD while idle or resting");
    // The pay on other miles within the rounding the cards can make is not named. Page batch P15, the producer's amendment:
    // the kinds keep their figures, and the sentence says what they come to and how far that is from the total.
    const near = monthBridge(month({ offCard: { ...month({}).offCard!, cardDrawFd: 3_855, costs: { minimum: 1_072, fuelTax: 503, overhead: 300, taxes: 86, idleFuel: 330, perDiem: 90, runs: 164 } } })).line;
    expect(near).toContain("runs with no load (their fuel, tolls and upkeep), 164; per diem, 90;");
    expect(near).toContain("Those add up to 2,545, within 4 FD of it, because each figure is rounded. That leaves +749.");
    // A kind whose row the card does not show above 0 is not named (no Insurance row).
    expect(monthBridge(month({ offCard: { ...month({}).offCard!, costs: { ...month({}).offCard!.costs, insurance: 40 } } })).line).not.toContain("insurance");
  });

  it("the other sign: income on no card over the costs on none", () => {
    const r = month({
      earned: [
        { line: "loads", fd: 14_218 },
        { line: "goods", fd: 600 },
      ],
      loads: 3,
      delivered: { dispatcher: { loads: 2, profitFd: 100 }, owner: { loads: 1, profitFd: 49 } },
      offCard: { costs: { overhead: 300 }, income: { goods: 900 }, cardDrawFd: 3_859, idleFuelFd: 0 },
      idleFuelFd: 0,
    });
    const b = monthBridge(r);
    expect(b.diff).toBe(149 - 749);
    expect(149 - b.diff!).toBe(b.profit);
    expect(b.line).toBe("Your loads' pay cards add up to +149 (2 your dispatcher booked, +100; 1 you booked, +49). Outside your loads' cards, the month took in 600 more than it spent: goods sold to the market, 900, minus office, permits and bonds, 300. That leaves +749.");
    expect(b.fuelIdle).toBeNull();
    // Costs over the cards, with income on none too: net of it.
    const net = monthBridge(month({ offCard: { costs: { overhead: 3_000 }, income: { otherIn: 451 }, cardDrawFd: 3_859, idleFuelFd: 0 } }));
    expect(net.line).toContain("2,549 of the month's costs weren't on any load's card, after taking off income that wasn't on one either: office, permits and bonds, 3,000, minus other income, 451.");
  });

  it("a difference of 0, a hired-driver month, a month without the split, a loss", () => {
    // 0: no middle sentence.
    const zero = monthBridge(month({ delivered: { dispatcher: { loads: 4, profitFd: 500 }, owner: { loads: 3, profitFd: 249 } } }));
    expect(zero.diff).toBe(0);
    expect(zero.line).toBe("Your loads' pay cards add up to +749 (4 your dispatcher booked, +500; 3 you booked, +249). That leaves +749.");
    // Hired drivers only: no pay row, no profit row, the heading as before, and the line ends on Kept.
    const hired = monthBridge(month({ loads: 5, drawFd: 0, offCard: { costs: { overhead: 300, fuelTax: 503, perDiem: 90 }, income: {}, cardDrawFd: 0, idleFuelFd: 0 }, delivered: { dispatcher: { loads: 5, profitFd: 5_501 }, owner: { loads: 0, profitFd: 0 } } }));
    expect(hired.pay).toBeNull();
    expect(hired.profit).toBeNull();
    expect(hired.heading).toBe(MONTH.header("January", "4,608"));
    expect(hired.heading).toBe("January · kept 4,608 FD");
    expect(hired.diff).toBe(5_501 - 4_608);
    expect(hired.line).toBe("Your loads' pay cards add up to +5,501 (5 loads, all booked by your dispatcher). 893 of the month's costs weren't on any load's card: fuel tax, 503; office, permits and bonds, 300; and per diem, 90. That leaves Kept at +4,608.");
    // Without the split: the two rows only.
    const none = monthBridge(month({ delivered: undefined }));
    expect(none.line).toBeNull();
    expect(none.pay).toBe(3_859);
    expect(none.profit).toBe(749);
    // A month under its pay: the profit row red, the heading says so.
    const lost = monthBridge(month({ keptFd: 3_000, earnedFd: 13_210, earned: [{ line: "loads", fd: 13_210 }] }));
    expect(lost.profit).toBe(-859);
    expect(lost.heading).toBe("January · profit −859 FD · kept 3,000 FD");
    expect(monthBridge(month({ keptFd: -80, drawFd: 0 })).heading).toBe("January · lost 80 FD");
    expect(monthBridge(month({ keptFd: -80 })).heading).toBe("January · profit −3,939 FD · lost 80 FD");
    // A difference nothing kept beside the books carries: the cards' rounding.
    expect(monthBridge(month({ offCard: { costs: {}, income: {}, cardDrawFd: 3_859, idleFuelFd: 0 }, delivered: { dispatcher: { loads: 4, profitFd: 502 }, owner: { loads: 3, profitFd: 249 } } })).line).toBe(
      "Your loads' pay cards add up to +751 (4 your dispatcher booked, +502; 3 you booked, +249). The cards and the books differ by 2 FD, because each card is rounded to whole FD. That leaves +749.",
    );
    // The producer's amendment: a difference past the cards' rounding with no kind to name (a month kept before this batch,
    // or one the books began counting part-way through) is said without kinds, never as rounding; the other sign likewise.
    const bare = "Your loads' pay cards add up to +3,298 (4 your dispatcher booked, +2,338; 3 you booked, +960). 2,549 of the month's costs weren't on any load's card. That leaves +749.";
    expect(monthBridge(month({ offCard: undefined })).line).toBe(bare);
    expect(monthBridge(month({ offCard: { ...month({}).offCard!, partial: true } })).line).toBe(bare);
    expect(monthBridge(month({ offCard: undefined, delivered: { dispatcher: { loads: 4, profitFd: 300 }, owner: { loads: 3, profitFd: 249 } } })).line).toBe(
      "Your loads' pay cards add up to +549 (4 your dispatcher booked, +300; 3 you booked, +249). Outside your loads' cards, the month took in 200 more than it spent. That leaves +749.",
    );
    // The sentence only when the cards counted are all of the month's deliveries: with one missing, the two rows alone.
    const short = monthBridge(month({ loads: 8 }));
    expect(short.line).toBeNull();
    expect(short.pay).toBe(3_859);
    expect(short.profit).toBe(749);
    expect(short.heading).toBe("January · profit +749 FD · kept 4,608 FD");
    // A part-counted month gives no idle fuel under Fuel either, and the books mark a month they join part-way.
    const kept = { closedDay: 29, fromDay: 0, cashStart: 0, cashEnd: 0, owedStart: 0, owedEnd: 0, goodsOwedStart: 0, goodsOwedEnd: 0, payStart: 0, payEnd: 0, flows: {}, loadedMi: 0, emptyMi: 0, drawStart: 0, drawEnd: 0, loads: 0, onTime: 0, taken: 0, takenLoansFd: 0 };
    const whole = { costs: {}, income: {}, cardDrawFd: 0, idleFuelFd: 330 };
    expect(monthReport({ ...kept, offCard: whole } as unknown as Parameters<typeof monthReport>[0]).idleFuelFd).toBe(330);
    expect(monthReport({ ...kept, offCard: { ...whole, partial: true } } as unknown as Parameters<typeof monthReport>[0]).idleFuelFd).toBe(0);
    expect(monthReport(kept as unknown as Parameters<typeof monthReport>[0]).idleFuelFd).toBe(0);
    expect(src("books.ts")).toContain("idleFuelFd: 0, partial: true })");
    // "Other loads, not this one" only where the engine's answer reads the round for the truck.
    // Page batch P16, item 1: insteadLine returns the rules' line for no answer, and for a skip that it places no bid, before
    // any form that names the round's bids.
    expect(src("limitsui.ts")).toContain("if (!ans) return ruleLine();");
    expect(src("limitsui.ts")).toContain("if (ans.skip !== null) return PENDING.insteadSkip(whenAt(w, ans.roundT), rules);");
  });

  it("the Fuel row's line with idle fuel and without; the card's rows in place of the old lines", () => {
    expect(monthBridge(month({ idleFuelFd: 330 })).fuelIdle).toBe("of which 330 FD while idle or resting");
    expect(monthBridge(month({ idleFuelFd: 0 })).fuelIdle).toBeNull();
    expect(monthBridge(month({ idleFuelFd: 0.4 })).fuelIdle).toBeNull();
    const card = src("ui", "MonthReport.tsx");
    expect(card).toContain('<Row label={PENDING.monthPayRow} value={`−${amount(b.pay)}`} />');
    expect(card).toContain("<Row label={PENDING.monthProfitRow} value={signed(b.profit)} strong bad={b.profit < 0} />");
    expect(card).toContain('{x.line === "fuel" && b.fuelIdle ? (');
    expect(card).not.toContain("monthDelivered(");
    expect(card).not.toContain("MONTH.draw(");
    expect(PENDING.monthPayRow).toBe("Your pay as the driver, which stayed with the company");
    expect(PENDING.monthProfitRow).toBe("Profit, with your pay counted as a cost");
    // The month-close line and the return card keep their own words.
    expect(src("ui", "Milestones.tsx")).toContain("MILESTONE.monthClose.at(fdFull(rep.earnedFd), fdFull(rep.spentFd), fdFull(rep.keptFd))");
  });
});

describe("2: a losing bid says what set it", () => {
  it("the form's line, true to priceLoad: never under the floor, the floor where loads clear under it, none over the ceiling", () => {
    expect(PENDING.bidFloorLine).toBe("It never bids under your floor for the load. That's your break-even, counting the empty miles to the pickup, plus your margin, and it eases as the truck waits. If loads clear under that, your dispatcher bids the floor, or nothing if the load can't pay it.");
    const form = src("ui", "panels", "Dispatcher.tsx");
    expect(form).toContain('{(bid?.price.mode ?? "clearsNear") === "clearsNear" ? <p class="muted small bidfloorline">{PENDING.bidFloorLine}</p> : null}');
    // The engine's rule the line states: the rate never under `least` (the floor), atFloor when it is the floor, and no
    // bid when the floor is over the ceiling with refuseOverCeiling on.
    const so = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "engine", "src", "standingOrders.ts"), "utf8");
    expect(so).toContain("const eased = ask * (1 - desperate * 0.5) + least * desperate * 0.5;");
    expect(so).toContain("const plain = Math.max(least, Math.min(eased, hardCap(w, load)));");
    // With dispatcher.limits.bookNowFirst off the rate is `plain`; on, an ask under the load's Book now is raised to it.
    expect(so).toContain("const asked = atLeastBookNow && eased < load.bookNow ? Math.max(least, Math.min(load.bookNow, hardCap(w, load))) : plain;");
    // brokerage.tenderWalk: on its own brokerage's load the rate is what the carrier clears at there, and still never under the floor.
    expect(so).toContain("const rate = clearsAt(w, load, truck.companyId, asked);");
    expect(so).toContain("if (rate < least) continue;");
    expect(so).toContain("if (w.cfg.board.refuseOverCeiling && rate > load.ceiling + 1e-9) continue;");
    expect(so).toContain("return { rate, breakEven, least, order: o, atFloor: rate === least, raised: rate > plain };");
  });

  it("the log's lost bid at the floor ends with the floor; a lost bid over it and a won bid at it do not", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const l = loadFrom(g, truck, truck.hub, {});
    const base = { kind: "bid", t: w.t, round: w.round, truckId: truck.id, loadId: l.id, order: 0, rate: 3.1, breakEven: 3.1, netFd: 0, dhMi: 0, fromPlace: l.originPlace, toPlace: l.destPlace } as unknown as DispatchLogEntry;
    const lostTo = { companyId: 1, rate: 2.9, name: "Rival Lines" };
    const at = didLine(w, c, { ...base, result: "lost", atFloor: true, lostTo } as DispatchLogEntry)!;
    expect(at.endsWith("lost to Rival Lines at 2.90/mi. Your bid was your floor for that load.")).toBe(true);
    // Page batch P15, item 4: over the floor, the line says what priced it, not the floor.
    expect(didLine(w, c, { ...base, result: "lost", atFloor: false, lostTo } as DispatchLogEntry)).not.toContain("your floor for that load");
    expect(didLine(w, c, { ...base, result: "lost", atFloor: false, lostTo } as DispatchLogEntry)).toContain(". Your bid was over your floor. This one cleared lower.");
    // The producer's amendment: only a bid a carrier won at a lower rate; not one no carrier took, nor one a dearer carrier won.
    expect(didLine(w, c, { ...base, result: "lost", atFloor: true } as DispatchLogEntry)).not.toContain("your floor");
    expect(didLine(w, c, { ...base, result: "lost", atFloor: true, lostTo: { ...lostTo, rate: 3.3 } } as DispatchLogEntry)).not.toContain("your floor");
    expect(didLine(w, c, { ...base, result: "won", atFloor: true } as DispatchLogEntry)).not.toContain("your floor");
    expect(didLine(w, c, { ...base, result: "pending", atFloor: true } as DispatchLogEntry)).not.toContain("your floor");
    // Needs you and the idle card: lostAtFloor reads the same entry.
    const entry = { ...base, result: "lost", atFloor: true, lostTo } as DispatchLogEntry;
    logDispatch(w, c, entry);
    expect(dispatchLogOf(w, c.id).length).toBeGreaterThan(0);
    expect(lostAtFloor(w, truck, { t: w.t, loadId: l.id })).toBe(true);
    expect(lostAtFloor(w, truck, { t: w.t + 1, loadId: l.id })).toBe(false);
    (entry as { atFloor: boolean }).atFloor = false;
    expect(lostAtFloor(w, truck, { t: w.t, loadId: l.id })).toBe(false);
  }, 120_000);

  it("after the last bid: the floor's margin now, the form's least, and Book now by hand", async () => {
    const at0 = await sitting(undefined, 0);
    expect(losingWhat(at0.c)).toBe("Your floor is set at break-even, the lowest setting. You can still book a load under it by hand with Book now.");
    const at5 = await sitting(undefined, 0.05);
    expect(losingWhat(at5.c)).toBe("Your floor is set at break-even +5%. You can lower it as far as break-even. You can still book a load under it by hand with Book now.");
    const line = PENDING.sitLosing(2, "Dry van", "06:00", "Los Angeles, CA", "Phoenix, AZ", "3.10", "Los Angeles → Phoenix", "Rival Lines", "2.90", null, true, losingWhat(at5.c));
    expect(line).toContain("Its last bid was 3.10 a mile on Los Angeles → Phoenix, your floor for that load; Rival Lines won at 2.90. Your floor is set at break-even +5%. You can lower it as far as break-even. You can still book a load under it by hand with Book now.");
    expect(PENDING.sitLosing(2, "Dry van", "06:00", "Los Angeles, CA", "Phoenix, AZ", "3.10", "Los Angeles → Phoenix", null, "", null)).toMatch(/Its last bid was 3\.10 a mile on Los Angeles → Phoenix; no carrier took it\.$/);
    const sit = src("sitsui.ts");
    expect(sit.match(/lostAtFloor\(w, t, lost\), losingWhat\(c\)\)/g)?.length).toBe(2);
  }, 120_000);
});

describe("3: the Next load card says what leaving it to the dispatcher does", () => {
  it("a load it bids on under Book now's floor: won't book it at Book now, bids the floor's rate at the round, the page's profit there", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, { bookNow: 29, ceiling: 30 });
    const be = rowOf(g, c, truck, l).be;
    l.bookNow = Math.round(be * 0.97 * 100) / 100;
    l.ceiling = Math.round(be * 1.6 * 100) / 100;
    l.spotShipperRate = l.shipperRate = l.ceiling * 1.2;
    await withGame(g, () => {
      const ans = wouldBidOf(w, c, truck)!;
      const b = ans.bids.find((x) => x.loadId === l.id)!;
      expect(b).toBeDefined();
      // Profit at Book now is under 0, so the card shows only where its profit is at least 0; the line is the card's own.
      const row = rowOf(g, c, truck, l);
      const x = { row, bid: { rate: b.rate, roundT: ans.roundT, profitFd: profitOver(w, truck, b.rate, row.be, l.miles, l), floor: b.floor } } as unknown as NextCard;
      const line = nextBidLine(w, x)!;
      expect(l.bookNow).toBeLessThan(b.floor);
      expect(line).toBe(`Your dispatcher won't book it at ${l.bookNow.toFixed(2)} a mile, under your floor of ${rateShown(l, b.floor)} for this load. Leave it and it bids ${rateShown(l, b.rate)} at ${whenAt(w, ans.roundT)}, about ${profitSigned(x.bid!.profitFd)} if it wins.`);
      expect(b.rate).toBeGreaterThanOrEqual(b.floor - 1e-9);
      console.log("P14 item 3 line:", line);
      // Book now over the floor: only the bid.
      l.bookNow = Math.round(b.floor * 1.1 * 100) / 100;
      expect(nextBidLine(w, x)).toBe(`Leave it and your dispatcher bids ${rateShown(l, b.rate)} at ${whenAt(w, ans.roundT)}, about ${profitSigned(x.bid!.profitFd)} if it wins.`);
      // The card from nextThree carries the same bid, and its profit is the page's at that rate.
      const card = nextThree(w, c, truck).find((y) => y.row.l.id === l.id)!;
      expect(card.bid).not.toBeNull();
      expect(card.bid!.rate).toBe(b.rate);
      expect(card.bid!.profitFd).toBe(profitOver(w, truck, b.rate, card.row.be, l.miles, l));
      expect(card.mark).toBeNull();
      // No bid: no line.
      expect(nextBidLine(w, { ...x, bid: null })).toBeNull();
      // Under a first card the round places no bid on, "Leave it" is for other loads; under one it bids on, as before.
      // Page batch P15, item 1: a card whose load the answer bids on reads the rules' line; under a card it places no bid on,
      // what the round holds (dispatcher-p15-page).
      expect(insteadLine(w, c, truck, { ...card, bid: null })).toMatch(/^Leave it, and your dispatcher bids at .+ on loads that end /);
      // Page batch P16, item 1(b): under a card the round bids on, only what the card's own line does not say.
      expect(insteadLine(w, c, truck, card)).toMatch(/^(It's the only load it bids on|Your dispatcher also bids) at /);
      expect(insteadLine(w, c, truck, card)).not.toContain(rateShown(l, b.rate) + " at");
    });
  }, 120_000);

  it("'won't take it' only where it neither books nor bids; the strings", () => {
    expect(PENDING.nextWontFloor("2.40", "3.10")).toBe("Your dispatcher won't book it at 2.40 a mile, under your floor of 3.10 for this load.");
    expect(PENDING.nextWontBook("2.40", "3.10")).toBe("Your dispatcher won't book it at 2.40 a mile, under your floor of 3.10 for this load.");
    expect(PENDING.nextBidsAt("3.10", "Tue Jan 2 06:00", "+48", PENDING.nextWontBook("2.40", "3.10"))).toBe("Your dispatcher won't book it at 2.40 a mile, under your floor of 3.10 for this load. Leave it and it bids 3.10 at Tue Jan 2 06:00, about +48 if it wins.");
    const card = src("ui", "LimitsUI.tsx");
    // Page batch P20, item 3: where the next look books this load, the look's line stands in the bid's place.
    expect(card).toContain('{x.bid && !look ? <p class="small nextbidline">{nextBidLine(w, x)}</p> : null}');
    expect(card).toContain("<p class=\"muted small\">{insteadLine(w, c, t, cards[0]!)}</p>");
  });
});

describe("4: the fuel tax on Money before it is charged", () => {
  it("the month's gallons so far at the rate, charged at the month's close; none with the tax off or no gallon", async () => {
    const { g, c } = await game();
    const w = g.w;
    w.cfg = { ...w.cfg, costs: { ...w.cfg.costs, fuelTax: { ...w.cfg.costs.fuelTax, enabled: true, perGal: 0.5 } } };
    c.fuelGalMonth = 1_006.4;
    const x = fuelTaxSoFar(w, c)!;
    expect(x.fd).toBeCloseTo(503.2, 6);
    expect(x.perGal).toBe(0.5);
    // The close: the end of the month's last day (step.ts runs monthlyFuelTax there).
    const per = w.cfg.time.daysPerMonth;
    const today = dayOf(w.t, w.cfg);
    expect(x.closesT).toBe((Math.floor(today / per) + 1) * per * w.cfg.time.gameMinutesPerDay);
    expect(x.closesT).toBeGreaterThan(w.t);
    // Page batch P15, item 9(a): the books' period and the next close (page batch P20, item 10: one form of words, "this
    // 30-day month", the period the row's "this month" reads).
    expect(PENDING.moneyFuelTaxNote("0.50", whenAt(w, x.closesT, true), per)).toBe(`You pay 0.50 FD for each gallon you burn. The bill comes when this ${per}-day month closes: ${whenAt(w, x.closesT, true)}.`);
    expect(PENDING.moneyFuelTax).toBe("Fuel tax so far this month");
    c.fuelGalMonth = 0;
    expect(fuelTaxSoFar(w, c)).toBeNull();
    c.fuelGalMonth = 10;
    w.cfg = { ...w.cfg, costs: { ...w.cfg.costs, fuelTax: { ...w.cfg.costs.fuelTax, enabled: false } } };
    expect(fuelTaxSoFar(w, c)).toBeNull();
    const money = src("ui", "panels", "Money.tsx");
    expect(money).toContain("[PENDING.moneyFuelTax, `${fdFull(tax.fd)} FD`],");
    expect(money).toContain("PENDING.moneyFuelTaxNote(tax.perGal.toFixed(2), whenAt(w, tax.closesT, true), w.cfg.time.daysPerMonth)");
    // The engine's rule: gallons on the company, taxed at the close.
    const ft = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "packages", "engine", "src", "fuelTax.ts"), "utf8");
    expect(ft).toContain("fuelGalMonth");
  }, 120_000);
});

describe("5: per diem has one name", () => {
  it("the chip says per diem for a per diem posting; wages and a bus fare keep the row's", () => {
    expect(costChipWord("wages", "perdiem:4")).toBe("per diem");
    expect(costChipWord("wages", "bus:4")).toBe(MONTH.row.wages!.toLowerCase());
    expect(costChipWord("wages", "wage:4")).toBe(MONTH.row.wages!.toLowerCase());
  });

  it("Money's row: the rate, a sleeper's half, charging now or not", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    const r = perDiemRule(w, c);
    expect(r.perDay).toBe(w.cfg.labor.driver.perDiemFd);
    expect(r.nowFd).toBe(weekCosts(w, c).perDiemPerDay);
    const fd = fdFull(r.perDay);
    expect(PENDING.moneyPerDiem(fd, null, null)).toBe(`${fd} FD per driver for each full day a truck sits idle away from home · not charging now`);
    expect(PENDING.moneyPerDiem(fd, fdFull(r.perDay / 2), "60")).toBe(`${fd} FD (${fdFull(r.perDay / 2)} with a sleeper) per driver for each full day a truck sits idle away from home · charging now, 60 FD per day`);
    expect(PENDING.moneyPerDiem(fd, "all", "30")).toBe(`Half of ${fd} FD (a sleeper) per driver for each full day a truck sits idle away from home · charging now, 30 FD per day`);
    expect(r.trucks).toBe(1);
    truck.mods.sleeper = true;
    expect(perDiemRule(w, c).sleepers).toBe(1);
    const money = src("ui", "panels", "Money.tsx");
    expect(money).toContain('perDiem.sleepers === 0 ? null : perDiem.sleepers === perDiem.trucks ? "all" : fdFull(perDiem.perDay / 2)');
    expect(money).toContain("perDiem.nowFd >= 0.5 ? fdFull(perDiem.nowFd) : null");
  }, 120_000);
});

describe("6: Julia's Turn it on asks once more", () => {
  it("its row: what it switches on, how far, the cost from cash, where to switch it off", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    const base = DEFAULT_ORDERS.find((o): o is Extract<StandingOrder, { kind: "reposition" }> => o.kind === "reposition")!;
    const mi = (base.to as { openLoadsWithinMi: number }).openLoadsWithinMi;
    expect(mi).toBe(400);
    expect(base.afterIdleRounds).toBe(2);
    await withGame(g, () => {
      const x = offerRunTap(w, c, truck, base.afterIdleRounds, mi);
      expect(x.go).toBe("Turn it on");
      expect(x.key).toBe("offer:reposition");
      const share = cashShareWords(w)!;
      expect(x.ask.startsWith(`Turn on empty runs? After 2 idle rounds, your dispatcher moves an idle truck empty to a market up to 400 mi away where a load pays even after the cost of the run, and only if the run takes no more than ${share} of your cash. `)).toBe(true);
      expect(x.ask.endsWith(" You can turn it off in Your dispatcher, under More rules.")).toBe(true);
      const best = bestRunFor(w, truck, mi);
      if (best) {
        expect(x.ask).toContain(`Right now, truck ${truckNumber(w, truck)} would run to `);
        expect(x.ask).toContain(`: about ${fdFull(Math.round(best.emptyMi))} mi, about ${fdFull(Math.round(best.cashFd))} FD from cash, about ${(best.cashFd / best.emptyMi).toFixed(2)} FD an empty mile.`);
        console.log("P14 item 6 ask:", x.ask);
      } else {
        let near = -1;
        for (let j = 0; j < w.net.hubs.length; j++) if (j !== truck.hub && (near < 0 || placeLegMiles(w, truck.place, placeOfHub(j)) < placeLegMiles(w, truck.place, placeOfHub(near)))) near = j;
        const r = emptyRunCost(w, truck, truck.hub, near);
        expect(x.ask).toContain(`Each empty mile costs about ${(r.cashFd / r.mi).toFixed(2)} FD from cash.`);
        console.log("P14 item 6 ask:", x.ask);
      }
      // No board: no run now, a mile's cost.
      clearBoard(g);
      const y = offerRunTap(w, c, truck, 2, 400);
      expect(y.ask).toMatch(/ Each empty mile costs about \d+\.\d\d FD from cash\. You can turn it off/);
      console.log("P14 item 6 ask, no board:", y.ask);
    });
    expect(PENDING.offerRunAsk(2, "400", false, null, null)).toBe("Turn on empty runs? After 2 idle rounds, your dispatcher moves an idle truck empty to a market up to 400 mi away with more open freight. You can turn it off in Your dispatcher, under More rules.");
    const offers = src("ui", "OrderOffers.tsx");
    expect(offers).toContain("<TwoTap t={{ id: 0 }} x={tap} go={yes}>");
  }, 120_000);
});

describe("7: Home time after this run gives the run's cost", () => {
  it("the Send home row's figures, before the lease line; none for a job that ends at home", async () => {
    const { g, c, truck } = await sitting();
    const w = g.w;
    clearBoard(g);
    const l = loadFrom(g, truck, truck.hub, { bookNow: 3, ceiling: 4 });
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: l.id }).ok).toBe(true);
    await withGame(g, () => {
      const job = queuedJob(w, c, truck);
      const run = afterRunHome(w, c, truck)!;
      const days = homeDaysOf(w, c);
      const ask = afterHomeTap(w, c, truck, "days", days).ask;
      // Page batch P17, item 10(a): the run's figures in the rule's sentence.
      const said = `: from ${job.end} ${job.mi} mi, about ${run.fd} FD from cash.`;
      expect(ask).toContain(`${said} `);
      console.log("P14 item 7 ask:", ask);
      // The Send home row's own figures.
      expect(afterHomeTap(w, c, truck, "work", days).ask).toContain(`: from ${job.end} about ${job.mi} mi, about ${run.fd} FD from cash.`);
      // Before the lease line, when one is said.
      truck.leaseShareWeekFd = 0;
      const long = afterHomeTap(w, c, truck, "days", 8).ask;
      if (long.includes("lease minimum")) expect(long.indexOf(said)).toBeLessThan(long.indexOf("lease minimum"));
      // Page batch P20, item 8: where calling off is on, the row says it can be, until the days off start.
      expect(long.endsWith(homeCallOffOn(w, c) ? "You can call it off until the days off start." : "You can't call it off later.")).toBe(true);
    });
    expect(PENDING.afterDaysRun("Fresno", "212", "380", true)).toBe("from Fresno 212 mi, about 380 FD from cash");
    expect(PENDING.afterDaysConfirm("150", 2, 3, null, null)).not.toContain(": from ");
  }, 120_000);
});

describe("8: Julia's Next keeps her words in view", () => {
  it("Next scrolls her card's top under the bar, in the sheet, the panel and the window; the dispatcher step's way there", async () => {
    const walk = src("ui", "Walkthrough.tsx");
    // The producer's amendment: the nearest ancestor that scrolls (a phone's .panelbox does not; its .sheetbody does).
    // Page batch P15, item 6: the same test, in scrollBoxesOf, shared with the load sheet.
    expect(walk).toContain("const box = scrollBoxesOf(card, (el) => getComputedStyle(el).overflowY)[0] ?? null;");
    expect(walk).toContain("if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(overflowY(box))) out.push(box);");
    expect(walk).not.toContain('card.closest<HTMLElement>(".sheetbody, .panelbox")');
    expect(walk).toContain('document.querySelectorAll<HTMLElement>(".topbar, .side > .rackbar")');
    expect(walk.match(/walkTop\(\(ev\.currentTarget as Element \| null\)\?\.closest\("\.walk\.moment"\) \?\? null\)/g)?.length).toBe(2);
    const { g, c } = await game();
    const orders = stepText(walkSteps(GAME_RUN).find((s) => s.id === "orders")!, g.w, c).say.join(" ");
    expect(orders).toContain("Your dispatcher follows them for every truck you don't handle yourself. Scroll down the Truck tab to Your dispatcher.");
    expect(orders).not.toContain("at the bottom of the Truck tab");
  }, 120_000);
});

describe("9: What now? and Return lease", () => {
  it("inside the term: the opens line and no button; once open, the button with its second tap", () => {
    const now = src("ui", "WhatNow.tsx");
    expect(now).toContain("const opens = returnLeaseOpens(w, lt);");
    expect(now).toContain("reason: `${reason} ${NOW.leaseReason2(fd(leaseMinFor(w, lt)))} ${opens}`, button: NOW.leaseButton, go: () => {}, noButton: true };");
    expect(now).toContain("if (view.noButton) return null;");
    expect(PENDING.returnLeaseOpens(weekdayDate(12), 28)).toBe(`You can return this lease from ${weekdayDate(12)}. It runs at least 28 days.`);
  });

  it("returnLeaseOpens is null once the term is past, so the button comes back", async () => {
    const { g, truck } = await game();
    const w = g.w;
    truck.lease = "lessor";
    truck.leasedDay = dayOf(w.t, w.cfg);
    expect(returnLeaseOpens(w, truck)).not.toBeNull();
    truck.leasedDay = dayOf(w.t, w.cfg) - w.cfg.freeEntry.leases.minTermDays;
    expect(returnLeaseOpens(w, truck)).toBeNull();
  }, 120_000);
});

describe("10: with the dispatcher off, the reload shows once", () => {
  it("orders waits for the reload while it is unsaid; once said, orders comes back", async () => {
    const { g, c, truck } = await game();
    const w = g.w;
    c.firstHandBidDay = 0;
    c.delivered = 2;
    expect(c.orders.some((o) => o.kind === "bid")).toBe(false);
    expect(truck.status).toBe("idle");
    let said = false;
    const waits = (s: { id: string }) => s.id === "orders" && (ordersWait(w, c, false) || reloadAhead(w, c, said));
    expect(reloadAhead(w, c, false)).toBe(true);
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits).step?.id).toBe("reload");
    // Said (Next, or skipped): orders again, and the reload does not come back.
    said = true;
    expect(walkProgress(GAME_RUN, w, c, [], undefined, waits).step?.id).toBe("orders");
    said = false;
    // The dispatcher on: orders is done, the reload stands as before (P13).
    expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    expect(reloadAhead(w, c, false)).toBe(false);
    expect(g.act({ type: "set_standing_orders", orders: [] }).ok).toBe(true);
    // One delivery only, or the reload done: no wait.
    c.delivered = 1;
    expect(reloadAhead(w, c, false)).toBe(false);
    c.delivered = 3;
    expect(reloadAhead(w, c, false)).toBe(false);
    c.delivered = 2;
    // A load picked: the reload is done.
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((x) => !x.block)!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
    expect(reloadAhead(w, c, false)).toBe(false);
    const walk = src("ui", "Walkthrough.tsx");
    expect(walk).toContain('const said = S.onboard.seen.includes(stepKey(g.w, c, "say:reload")) || skippedSteps(S.onboard.seen, g.w, c).includes("reload");');
    expect(walk).toContain("return ordersWait(g.w, c, S.delivered !== null) || reloadAhead(g.w, c, said);");
  }, 120_000);
});

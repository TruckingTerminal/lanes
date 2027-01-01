import {
  bestRunFor,
  repositionPaysOn,
  bookingCapWouldBlock,
  breakEvenCosts,
  brokerBooks,
  crewed,
  ownLoadBlock,
  pickupClosed,
  bookNowFirstOn,
  cardBreakEvenAt,
  dayOf,
  dispatchLogOf,
  dispatchProfile,
  emptyMiles,
  emptyRunCost,
  expectedReloadDeadheadMi,
  expectedRepairPerMile,
  freeOf,
  fuelPrice,
  homeCallOffOn,
  ownerOutEndsDaysOffOn,
  homePlan,
  homeTakes,
  homeMiles,
  hookedTrailer,
  placeLegMiles,
  placeEndsInRegionAt,
  lastLostBid,
  handReachMi,
  nearestPayingLoad,
  nextRoundT,
  noLoadFor,
  operatingTrucks,
  ownerDrawFd,
  placeMiles,
  placeOfHub,
  profitOverCredit,
  reachLimit,
  regionRadiusMi,
  repositionNotice,
  rentCreditFd,
  rentCreditOn,
  reachCapMi,
  reachMi,
  scanMarkets,
  sitsAtNextRound,
  readyWaitPerMile,
  sitsNow,
  readyAheadDaysOf,
  homePlanNow,
  takeable,
  teamOf,
  tripCost,
  truckFloor,
  vetAllowed,
  weekRent,
  weeklyMinimumRentFd,
  whySits,
  windowsOn,
  leaseTermLeftFd,
  roundT,
  type DispatcherWouldBid,
  type WhySits,
  type Company,
  type Load,
  type StandingOrder,
  type Truck,
  type World,
  backhaulReading,
} from "@lanes/engine";
import { leaseBackCost, leaseBackWords } from "./leaseui.js";
import type { Equipment } from "@lanes/config";
import { actsApplied } from "./actsapplied.js";
import { bidCeiling, bidRange, boardRows, clearsNear, cutsDaysOff, daysOffLeft, loadFor, nextRoundHH, profitOver, rateShown, type BoardRow } from "./board.js";
import { PENDING, type RentWeek } from "./copy-pending.js";
import { dhCapLimits } from "./dispatcherform.js";
import { exitsFor, type Exit } from "./exits.js";
import { fdFull, hoursLabel, pct, profitNotRed, profitSigned, roundsToZero, TRAILER_NAME, weekdayDate } from "./format.js";
import { BIDRAIL } from "./copy-bid.js";
import { bidsNow, nextMoveHome, cashShareWords, cheapOutLossFd, CHEAP_OUT_MILES, emptyRunShown, homeRunPlan, hubWithState, limitsShown, lookLine, lookOnCash, nextThree, readyWait, placeWithState, reachAtRound, regionChoices, roundView, regionWords, rentWeekSaid, roundHH, runCounted, waitShown, wontWords, wouldBidOf, wouldBookOf } from "./limitsui.js";
import { HAUL } from "./copy-haul.js";
import { FIRST_LOAD } from "./copy-cockpit.js";
import { backhaulShown, takeLine, underCause } from "./haulwords.js";
import { emptyRun } from "./rolling.js";
import { ledgerFd, minimumWhole, sitCostOf } from "./ledger.js";
import { booksSawT, rentChargedAt } from "./books.js";
import { truckNumber } from "./trucknos.js";
import { bidMiss, truckPlan, whenAt } from "./windowsui.js";

/**
 * A truck that sits, and the first board, on the page (the page batch C2, the director's rulings of 2026-12-07, and his
 * ruling 1 of 2026-12-08, one money figure): your pay beside a profit, the board's line when nothing pays, the week's lease
 * minimum, the pay card's board-said and cash lines, how far the dispatcher looks, and the card for a truck that has sat.
 * Every figure is the engine's (truckSits.ts whySits, standingOrders.ts rentCreditFd and weekRent, economics.ts
 * breakEvenCosts, dispatcherLimits.ts reachLimit) or the board's (board.ts boardRows); nothing here shows while its switch
 * is off for the world: the money lines, the board's line and the truck that has sat under dispatcher.limits.enabled, the
 * minimum under dispatcher.limits.rentCredit, the reach under dispatcher.limits.reach.
 */

/** A figure with its sign, whole FD: "+100", "−506". */
export const signedFd = (x: number): string => `${x < -0.5 ? "−" : "+"}${fdFull(Math.abs(x))}`;

// --- One money figure (the director's ruling 1 of 2026-12-08) ----------------------------------------------------------

/**
 * Your pay beside a board row's profit, for a truck its owner drives: the owner's pay as the driver on the empty run to the
 * pickup and the loaded miles (board.ts BoardRow.draw, economics.ts ownerDrawFd), the pay card's own figure. Never added
 * to the profit. Null with the limits off for the world, or for a truck whose driver is not the owner.
 */
export function rowYourPay(w: World, row: Pick<BoardRow, "draw">): number | null {
  if (!limitsShown(w) || !(row.draw >= 0.5)) return null;
  return row.draw;
}

/**
 * Page batch P12: what a Book now button books from, a board row's figures (the load sheet's, the Next load card's, the idle
 * card's; the laptop table's row, whose `draw` it works out as the board does: economics.ts ownerDrawFd).
 */
// Page batch P13, item 1: with the hold toward the owner's truck at Book now and the row's block where the button has them
// (every board row; the laptop table's passes its own), so the confirm row can give the sheet's cash figure (bookCashOf).
export type BookRow = Pick<BoardRow, "l" | "dh" | "profitBook" | "draw"> & Partial<Pick<BoardRow, "heldBook" | "block">>;

/**
 * Page batch P13, item 1: the load sheet's "Cash from this load" figure for a Book now row and its truck, from the one
 * function the sheet's cash line reads (sheetCashOf), so the red sentence, the confirm rows and the cash line can never
 * differ. Null where the page cannot work it out: no truck given, a row without its hold (heldBook), a blocked row, or the
 * limits off (sheetCashOf's own nulls).
 */
export function bookCashOf(w: World, row: BookRow, t: Truck | null): number | null {
  if (!t || row.heldBook === undefined) return null;
  const c = w.companies[t.companyId - 1];
  if (!c) return null;
  return sheetCashOf(w, c, t, { ...row, heldBook: row.heldBook, block: row.block ?? null })?.cash ?? null;
}

/** Page batch P13, item 1: a whole cash figure as the red sentence gives it: "+120", "0" at zero, "−1". */
export const cashSaid = (cash: number): string => (Math.round(cash) === 0 ? "0" : signedFd(cash));

/**
 * Page batch P12, items 1 and 3: Book now red, in one sentence, from the row's own figures in whole FD. The load sheet's line
 * under its Profit row and every Book now confirm row read it. Null when Book now is not red (0 or more, or a loss that rounds
 * to 0: P9's line stands), or with the limits off (no money lines: the confirm row keeps its P11 clause).
 * Page batch P13, item 1: told in the pay card's two figures, profit and cash (PENDING.bookRedCash): the loss (the Profit at
 * book-now row's size), your pay as the driver counted as a cost where the sheet shows it (rowYourPay), and the sheet's own
 * cash figure for the load and the truck `t` (bookCashOf); no "ahead" figure. Without a cash figure, the first part alone.
 */
export function bookRedLine(w: World, row: BookRow, t: Truck | null): string | null {
  if (!limitsShown(w) || profitNotRed(row.profitBook)) return null;
  const loss = Math.round(-row.profitBook);
  const pay = rowYourPay(w, row);
  const cash = bookCashOf(w, row, t);
  return PENDING.bookRedCash(fdFull(loss), pay === null ? null : fdFull(pay), cash === null ? null : cashSaid(cash));
}

/**
 * Page batch P8, item 3: the load sheet's line under the bid box where bids clear under break-even and Book now is red too
 * (Board.tsx laneLine, when Book now's profit is under 0). When the sheet shows your pay as the driver (rowYourPay) and Book
 * now's loss is smaller than it, the line keeps only its bids part (laneUnderBreakEvenRed): what the load does, in profit and
 * in cash, is the sheet's red line under Profit (bookRedLine; page batches P12 item 3 and P13 item 1). Else, a loss of your
 * pay or more or a hired driver, the line as before. `clears`, where bids clear as the sheet shows it.
 */
export function redLaneLine(w: World, r: BoardRow, clears: string): string {
  const be = r.be.toFixed(2);
  const pay = rowYourPay(w, r);
  // Page batch P9, item 7: a Book now profit that rounds to 0 FD, either side of zero, takes neither red line: the sheet's
  // row reads "0" with no sign, so the line says Book now about covers its costs (and your pay, where the sheet shows it).
  if (roundsToZero(r.profitBook)) return PENDING.laneUnderBreakEvenZero(clears, be, rateShown(r.l, r.l.bookNow), pay !== null);
  const loss = Math.round(Math.abs(r.profitBook));
  if (pay === null || r.profitBook >= 0 || loss >= Math.round(pay)) return PENDING.laneUnderBreakEven(clears, be);
  // Page batch P12, item 3: the sheet's red line under Profit at book-now (bookRedLine) says what the load does (P13, item 1:
  // its profit and its cash), so this line keeps only the bids part.
  return PENDING.laneUnderBreakEvenRed(clears, be);
}

/** Page batch P8, item 5: the board's legend under its header line, with the limits on; null with them off. */
export const boardLegend = (w: World): string | null => (limitsShown(w) ? PENDING.boardChipLegend : null);

/** The board's line when no load in view shows a profit for the truck: one line, why. Null when one does, or with the limits off. */
export function nothingPaysLine(w: World, rows: readonly BoardRow[]): string | null {
  if (!limitsShown(w)) return null;
  const open = rows.filter((r) => !r.block);
  if (!open.length || open.some((r) => r.profitBook >= 0)) return null;
  return open.some((r) => r.draw > 0) ? PENDING.boardNothingPaysYourPay : PENDING.boardNothingPays;
}

/**
 * Julia's board beats on a first board with the limits on (ui/Walkthrough.tsx tutorialBeat): the chip beat in the
 * director's words, with "All red? Breathe." added when nothing in view is green and the owner drives, and the first-load beat that promises no
 * green chip on a board that has none. Null with the limits off (her beats as they are). `allRed`: the board's own
 * nothingPaysLine for the rows on show (boardShown).
 */
export function boardBeats(w: World, truck: Truck | undefined, allRed: boolean): { chip: string; first: string | null } | null {
  if (!limitsShown(w)) return null;
  const own = truck ? ownerDrawFd(w, truck, 1) > 0 : true;
  const chip = PENDING.iuliiaBoardChip(truck?.lease !== "owned", own);
  // "All red? Breathe." says the owner's pay still comes: only for an owner who drives the truck.
  return { chip: allRed && own ? `${chip} ${PENDING.iuliiaBoardAllRed}` : chip, first: allRed ? PENDING.iuliiaBoardFirstAllRed : null };
}

/** What the board in view showed last: whether nothing on it was green (Board.tsx sets it as it draws; Julia's beats read it). */
export const boardShown = { allRed: false };

// --- The week's lease minimum (dispatcher.limits.rentCredit) --------------------------------------------------------

/** The load sheet's line under break-even: the lessor's share counts only past the week's unpaid minimum. Null with no credit. */
export function rentCreditLine(w: World, truck: Truck, l: Load): string | null {
  const credit = creditWhole(w, truck, l);
  if (credit === null || credit < 1) return null;
  return PENDING.rentCreditSheet(pct(w.cfg.costs.npcLeaseShareOfGross), fdFull(credit), rentWeekSaid(w, l, truck));
}

/**
 * Page batch P13, item 3: the week's minimum still unpaid that a load's share goes to first (standingOrders.ts rentCreditFd),
 * in whole FD, from the same whole figures the truck card shows: counted against this week, the card's minimum less its paid
 * (and less the shares of loads the truck holds, which the card does not count yet), so "153 still unpaid" never sits beside
 * "166 of 318 paid". Against a later week, or with a share of the credit other than all of it, the credit rounded. Null with
 * no credit.
 */
export function creditWhole(w: World, truck: Truck, l: Load): number | null {
  const credit = rentCreditFd(w, truck, l);
  if (credit === null) return null;
  const r = weekRent(w, truck);
  // Counted against this week: the engine's credit is this week's unpaid part (weekRent's figures), all of it.
  const thisWeek = r !== null && w.cfg.dispatcher.limits.rentCredit.share === 1 && Math.abs(credit - Math.max(0, r.minimumFd - r.paidFd - r.heldFd)) < 1e-6;
  if (!thisWeek || !(credit > 0)) return Math.round(credit);
  // Page batch P22, item 3: the unpaid part as every line gives it (ledger.ts minimumWhole).
  return Math.max(0, minimumWhole(r.minimumFd, r.paidFd).unpaid - Math.round(r.heldFd));
}

/**
 * The week's minimum as the truck card says it, capped: what the lessor's shares paid of it this week (engine weekRent,
 * the shares the pay cards showed), in whole FD, or null once they reach it ("met"); never "X of Y" with X over Y.
 */
function minimumPaid(r: { paidFd: number; minimumFd: number }): string | null {
  // Page batch P22, item 3: the paid part as the minimum less the unpaid, both from the ledger's cents (ledger.ts minimumWhole).
  const x = minimumWhole(r.minimumFd, r.paidFd);
  return x.unpaid === 0 ? null : fdFull(x.paid);
}

/**
 * The truck card's one line for the lessor and the week's minimum (the director's ruling 1 of 2026-12-08), in place of the
 * lease's line, with the limits and the rent credit on for a truck the minimum bills. Null otherwise: the card keeps its line.
 */
export function leaseLine(w: World, t: Truck): string | null {
  const c = w.companies[t.companyId - 1];
  if (!limitsShown(w) || !c || !rentCreditOn(w, c) || t.lease === "owned") return null;
  const r = weekRent(w, t);
  if (!r) return null;
  const paid = minimumPaid(r);
  return PENDING.leasedMinimum(t.lease === "lessor", pct(w.cfg.costs.npcLeaseShareOfGross), paid, fdFull(Math.round(ledgerFd(r.minimumFd))), paid === null ? null : weekClosesAt(w));
}

/**
 * Page batch P12, item 10: when this week's lease minimum is billed, as the page writes times ("Mon 00:00"): capacity.ts
 * chargeMinimumRent runs in step.ts's weekly close, the end of each seventh day (days 0 to 6, 7 to 13, ...: standingOrders.ts
 * rentWeekOfT), so at the first minute of the next week; the part the week's shares left unpaid is then taken from cash.
 */
export function weekClosesAt(w: World): string {
  return whenAt(w, weekCloseT(w));
}
/** Page batch P13, item 3: the game minute this week's lease minimum is billed (weekClosesAt's). */
export function weekCloseT(w: World): number {
  const week = Math.floor(dayOf(w.t, w.cfg) / 7);
  return (week + 1) * 7 * w.cfg.time.gameMinutesPerDay;
}

/**
 * Page batch P13, item 3: the Home time rows' sentence (idle, and after this run): for a leased truck the minimum bills (the
 * limits and the rent credit on, as leaseLine), whose week's minimum is not all paid and whose days off run past the week's
 * close (`offUntilT`, the earliest they can end), what is still unpaid when the week closes: the truck card's minimum less its
 * paid, in the whole figures the card shows (minimumPaid). Null otherwise: nothing is added.
 */
export function homeMinimumDue(w: World, t: Truck, offUntilT: number): string | null {
  const c = w.companies[t.companyId - 1];
  if (!limitsShown(w) || !c || !rentCreditOn(w, c) || t.lease === "owned") return null;
  const r = weekRent(w, t);
  if (!r || minimumPaid(r) === null || !(offUntilT > weekCloseT(w))) return null;
  const unpaid = minimumWhole(r.minimumFd, r.paidFd).unpaid;
  // Page batch P15, item 7: what the load in hand's lessor share pays of it when it delivers before the close.
  const pays = minimumPaidByLoad(w, t, unpaid);
  return PENDING.homeMinimumDue(weekClosesAt(w), fdFull(unpaid), pays === null ? null : pays >= unpaid ? "all" : fdFull(pays), pays !== null && pays < unpaid ? fdFull(unpaid - pays) : null);
}

/** Page batch P15, item 8(a): the idle card's line (ledger.ts sitCostOf, the engine's rules for what sitting costs a day). */
export function sitCostLine(w: World, t: Truck): string | null {
  const x = sitCostOf(w, t);
  return x ? PENDING.sitCost(fdFull(x.fuelFd), x.perDiemFd > 0 ? fdFull(x.perDiemFd) : null) : null;
}

/**
 * Page batch P15, item 7: of this week's unpaid minimum (`unpaid`, whole FD as the row gives it), what the lessor's share of
 * the load booked or aboard (Truck.loadId; not the company's own goods, which pay the lessor no share: standingOrders.ts
 * rentWeek) pays when it delivers, in whole FD, at most `unpaid`. The share is the engine's own figure for a held load
 * (npcLeaseShareOfGross × its cleared rate × its miles, rentWeek's), posted to the week the delivery falls in
 * (capacity.ts: the shares tallied in the week pay its minimum). The delivery is the page's projection of the job's end
 * (windows.ts freeOf, the job in hand); null when that is at or after the week's close, when the projection runs into days
 * off, or with no such load. A load booked ahead of it (Truck.nextLoadId) is not counted: the page does not project it.
 */
export function minimumPaidByLoad(w: World, t: Truck, unpaid: number): number | null {
  if (!(unpaid > 0) || t.loadId === null) return null;
  const l = w.loads.get(t.loadId);
  if (!l || l.shipperId === t.companyId) return null;
  const free = freeOf(w, t);
  if (free.daysOffUntil !== undefined || !(free.run.t < weekCloseT(w))) return null;
  const share = Math.round(w.cfg.costs.npcLeaseShareOfGross * l.clearedRate * l.miles);
  return share > 0 ? Math.min(unpaid, share) : null;
}

/**
 * What the board counted on a load that the settlement doesn't charge it (ruling 1, rule 4), in FD: the empty run after
 * the drop (the expected reload's empty miles at the dispatch team's reload weight, its fuel, pay and upkeep), repairs on
 * every mile of it, and insurance's share. The break-even's own parts (economics.ts breakEvenCosts, as standingOrders.ts
 * trueBreakEven builds it), so the booking figure plus these is the pay card's Profit but for the estimate's error.
 * `dhMi`: the empty miles to the pickup.
 */
export interface SetAsides {
  runFd: number;
  repairsFd: number;
  insuranceFd: number;
}
export function setAsides(w: World, c: Company, truck: Truck, load: Load, dhMi: number): SetAsides {
  const prof = dispatchProfile(w, c, operatingTrucks(w, c.id));
  const fuel = fuelPrice(w);
  const reload = prof.reloadWeight * expectedReloadDeadheadMi(w, load.dest, load.equipment, prof.foresightDays);
  const repairMi = expectedRepairPerMile(w.cfg, truck);
  const run = breakEvenCosts(w.cfg, truck, fuel, load.miles, dhMi + reload) - breakEvenCosts(w.cfg, truck, fuel, load.miles, dhMi) - repairMi * reload;
  return { runFd: Math.max(0, run), repairsFd: repairMi * (load.miles + dhMi + reload), insuranceFd: tripCost(w.cfg, truck, fuel, load.miles + dhMi, load.miles).insurance };
}
export const asidesFd = (a: SetAsides): number => a.runFd + a.repairsFd + a.insuranceFd;

/**
 * What the board said at booking, kept for the pay card (S.bookedSit): the rent credit the chip's profit counted then
 * (standingOrders.ts rentCreditFd; null without one), the owner's draw on the empty run and the loaded miles, and the
 * set-asides (setAsides) as the board counted them.
 */
export interface BookedSit {
  credit: number | null;
  drawFd: number;
  asides: SetAsides;
  /** The game minute it was booked or bid on (page batch P4, U1: the pay card says when it delivered in a later lease week). */
  t?: number;
}
export const bookedSitOf = (w: World, truck: Truck, row: BoardRow): BookedSit => ({ credit: rentCreditFd(w, truck, row.l), drawFd: row.draw, asides: setAsides(w, w.companies[truck.companyId - 1]!, truck, row.l, row.dh), t: w.t });

/** The lease week a game minute falls in (standingOrders.ts rentWeekOfT: the minimum's week). */
export const leaseWeekOf = (w: World, t: number): number => Math.floor(dayOf(t, w.cfg) / 7);

/**
 * The pay card's board-said line with the limits on (ruling 1, rule 4): the board's figure at the rate the load cleared
 * (economics.ts profitOverCredit, the chip's own arithmetic, at the credit counted then), each set-aside the settlement
 * doesn't charge, who booked it, and the rent counted at booking against what the settlement found (the delivered
 * event's rentOwedFd), each no more than the lessor's share of the load, when the two differ in whole FD.
 */
export interface BoardSaid {
  fd: number;
  dispatcher: boolean;
  asides: SetAsides;
  /**
   * The minimum counted at booking, whichever week it was, against this week's that the settlement billed (page batch P3b);
   * `newWeek`: booked in an earlier lease week than it delivered in, when the booking's time was kept (page batch P4, U1).
   */
  rent: { counted: number; found: number; newWeek: boolean } | null;
  /** What the load was booked at, the rate it cleared × its loaded miles, in FD: the card's load row is set against it (P3b). */
  bookedFd: number;
}

/**
 * The minimum counted at booking (`credit`) against what the settlement found (`rentOwedFd`), each capped at the lessor's
 * share of the load, as the profit counts the credit; null when they agree in whole FD (or no credit was counted). One
 * rule for a hand booking and a dispatcher's (page batch P3, H5).
 */
function rentSaid(w: World, truck: Truck, load: Load, credit: number | null, rentOwedFd: number | undefined, bookedT?: number): BoardSaid["rent"] {
  const share = truck.lease !== "owned" ? w.cfg.costs.npcLeaseShareOfGross : 0;
  const cap = share * load.clearedRate * load.miles;
  const counted = credit === null ? null : Math.min(Math.max(0, credit), cap);
  const found = rentOwedFd !== undefined ? Math.min(Math.max(0, rentOwedFd), cap) : counted === null ? null : 0;
  // Read at delivery (the delivered event), so the clock's week is the delivery's.
  const newWeek = bookedT !== undefined && leaseWeekOf(w, w.t) > leaseWeekOf(w, bookedT);
  return counted !== null && found !== null && Math.round(counted) !== Math.round(found) ? { counted: Math.round(counted), found: Math.round(found), newWeek } : null;
}
/** A load booked by hand this sitting, from what was kept at booking (S.bookedBe, S.bookedSit). Null with the limits off. */
export function boardSaidAt(w: World, truck: Truck, load: Load, be: number, at: BookedSit | undefined, rentOwedFd: number | undefined): BoardSaid | null {
  if (!at || !limitsShown(w)) return null;
  const fd = profitOverCredit(w.cfg, truck, load.clearedRate, be, load.miles, at.credit);
  // Each side capped at the lessor's share of the load, as the profit counts the credit: the clause shows only when the profit moved.
  return { fd, dispatcher: false, asides: at.asides, rent: rentSaid(w, truck, load, at.credit, rentOwedFd, at.t), bookedFd: load.clearedRate * load.miles };
}

/** Who booked a load, from the dispatcher's log (dispatcherLimits.ts): the owner's own entry, or the dispatcher's booking or won bid. */
export function bookedBy(w: World, c: Company, loadId: number): { by: "you" | "dispatcher"; breakEven: number; t: number; profitFd?: number; creditFd?: number | null; dhMi?: number } | null {
  const log = dispatchLogOf(w, c.id);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (!("loadId" in e) || e.loadId !== loadId) continue;
    // The entry's profit as the chip gave it (Priced.profitFd), when it was kept (page batch P2, G1).
    // Page batch P3, H5: with it, the minimum that profit was counted with (creditFd, null for none), when kept.
    const profit = e.kind === "hand" || e.kind === "book" || e.kind === "bid" ? { ...(e.profitFd !== undefined ? { profitFd: e.profitFd } : {}), ...(e.creditFd !== undefined ? { creditFd: e.creditFd } : {}) } : {};
    if (e.kind === "hand") return { by: "you", breakEven: e.breakEven, t: e.t, ...profit };
    // A won bid's empty miles as the bid priced them (its dhMi), so the set-asides read the miles the board counted.
    if (e.kind === "bid" && e.result === "won") return { by: "dispatcher", breakEven: e.breakEven, t: e.t, ...profit, ...(e.dhMi !== undefined ? { dhMi: e.dhMi } : {}) };
    if (e.kind === "book") return { by: "dispatcher", breakEven: e.breakEven, t: e.t, ...profit };
  }
  return null;
}

/**
 * The board-said line for a load the dispatcher booked (ruling 1, rule 4: "a dispatcher's load gets it too"): the board's
 * figure at the rate it cleared from the break-even the dispatcher priced it at (its log entry), the credit read from the
 * settlement's rentOwedFd (the dispatcher's credit at booking is not kept), and the set-asides from the empty miles the
 * truck ran to the pickup. Null with the limits off.
 */
export function dispatcherSaidAt(w: World, c: Company, truck: Truck, load: Load, breakEven: number, emptyMi: number, rentOwedFd: number | undefined, profitFd?: number, creditFd?: number | null, bookedT?: number): BoardSaid | null {
  if (!limitsShown(w)) return null;
  // Page batch P3, H5: with the entry's creditFd, the minimum counted at booking against the settlement's, as a hand
  // booking's (rentSaid); an entry written before it was kept: no clause, as before.
  const bookedFd = load.clearedRate * load.miles;
  if (profitFd !== undefined && creditFd !== undefined) return { fd: profitFd, dispatcher: true, asides: setAsides(w, c, truck, load, emptyMi), rent: rentSaid(w, truck, load, creditFd, rentOwedFd, bookedT), bookedFd };
  // Page batch P2, G1: the chip's profit as the log entry kept it (Priced.profitFd, standingOrders.ts profitAt at booking,
  // the log line's own figure), so the log and the pay card give one figure; an entry written before it: as before.
  if (profitFd !== undefined) return { fd: profitFd, dispatcher: true, asides: setAsides(w, c, truck, load, emptyMi), rent: null, bookedFd };
  const credit = rentCreditOn(w, c) && rentOwedFd !== undefined ? rentOwedFd : null;
  return { fd: profitOverCredit(w.cfg, truck, load.clearedRate, breakEven, load.miles, credit), dispatcher: true, asides: setAsides(w, c, truck, load, emptyMi), rent: null, bookedFd };
}

/** The pay card's figures the board-said line reads, in whole FD (rolling.ts wholeLine): Profit, the Detention row and the load's row. */
export interface CardFigures {
  profit: number;
  detention: number;
  load: number;
}

/**
 * The board-said line in words: the figure signed, each set-aside in whole FD that is 1 or more, the minimum's clause; with
 * the card's figures, then detention, the load's pay against what it was booked at, and the trip's own cost (saidParts).
 */
export function boardSaidLine(s: BoardSaid, card: CardFigures | null = null): string {
  const a = s.asides;
  const p = card === null ? null : saidParts(s, card);
  const asides = [
    ...(a.runFd >= 0.5 ? [PENDING.paySaidRun(fdFull(a.runFd))] : []),
    ...(a.repairsFd >= 0.5 ? [PENDING.paySaidRepairs(fdFull(a.repairsFd))] : []),
    ...(a.insuranceFd >= 0.5 ? [PENDING.paySaidInsurance(fdFull(a.insuranceFd))] : []),
  ];
  // Page batch P4, U1: one signed figure, found less counted, which is what the clause moves the profit by.
  const parts = p
    ? {
        detention: p.detention >= 1 ? fdFull(p.detention) : null,
        paid: p.paid !== 0 ? { fd: fdFull(Math.abs(p.paid)), less: p.paid < 0 } : null,
        trip: p.trip !== 0 ? { fd: fdFull(Math.abs(p.trip)), more: p.trip < 0 } : null,
      }
    : null;
  // Page batch P11, item 8: the lease clause says what it does to profit, the whole gap (`sole`) when nothing else in the line
  // moves profit from the board's figure, and whether the board counted any of the share at booking (`counted`).
  const sole = asides.length === 0 && (parts === null || (parts.detention === null && parts.paid === null && parts.trip === null));
  const rent = s.rent ? { fd: fdFull(Math.abs(s.rent.found - s.rent.counted)), more: s.rent.found > s.rent.counted, newWeek: s.rent.newWeek, counted: s.rent.counted >= 0.5, sole } : null;
  return PENDING.paySaid(signedFd(s.fd), s.dispatcher, asides, rent, parts);
}

/**
 * Page batch P3, H7 and P3b: what the board-said line names past the board's figure, in whole FD, so its figures add to
 * the card's Profit: the detention paid with the load (the card's Detention row; the board doesn't count it), the load's
 * row against what it was booked at (`paid`, negative when it paid less: a hot load's premium cut, a claim), and the rest,
 * the trip's own cost against the board's estimate (`trip`, negative when the trip cost more). The rest is the card's
 * Profit less the board's figure as the line shows it, the set-asides (each in whole FD, none under 1), the minimum's
 * change (found less counted), the detention and the load's pay against booked.
 */
export function saidParts(s: BoardSaid, card: CardFigures): { detention: number; paid: number; trip: number } {
  const a = wholeAsides(s.asides);
  const named = (x: number) => (x >= 1 ? x : 0);
  const rent = s.rent ? s.rent.found - s.rent.counted : 0;
  // The board's figure as the line shows it (signedFd: the whole FD of its size, with its sign).
  const said = (s.fd < -0.5 ? -1 : 1) * Math.round(Math.abs(s.fd));
  const detention = Math.max(0, Math.round(card.detention));
  const paid = Math.round(card.load) - Math.round(s.bookedFd);
  const trip = Math.round(card.profit) - said - named(a.runFd) - named(a.repairsFd) - named(a.insuranceFd) - rent - detention - paid;
  return { detention, paid, trip };
}

/** A fee taken from a load's pay as it lands: quick pay's, or the factor's (rolling.ts paidLine's terms), in FD. */
export interface PayFee {
  kind: "quick" | "factor";
  fd: number;
}
/** The fee a company's terms would take from a load's pay of `grossFd` on this truck (the lessor's loads pay today, none). */
export function feeOf(w: World, c: Company, truck: Truck, grossFd: number): PayFee | null {
  if (truck.lease === "npc") return null;
  if (c.factoring) return { kind: "factor", fd: grossFd * (c.factoring.rate ?? w.cfg.token.payment.factoring.discountNpc) };
  if (c.payTerms === "quick") return { kind: "quick", fd: grossFd * w.cfg.token.payment.quickPayPct };
  return null;
}

/** Set-asides in whole FD, each rounded on its own (the load sheet's estimate names each; its sum is theirs). */
export const wholeAsides = (a: SetAsides): SetAsides => ({ runFd: Math.round(a.runFd), repairsFd: Math.round(a.repairsFd), insuranceFd: Math.round(a.insuranceFd) });

/**
 * The cash line's terms after "the profit" (the pay card's and the load sheet's), each at 0 left out. `asides`: the load
 * sheet's estimate only, what the board set aside that the settlement doesn't charge, each part over 0 a term named as the
 * pay card's board-said line names it (page batch P1, D2: one name on both).
 */
export function cashTerms(payFd: number, heldFd: number, minimumFd: number, fee: PayFee | null, asides: SetAsides | null = null, next: boolean | RentWeek = false, lessor: { share: string; allFd: number } | null = null): string {
  // Page batch P5, S8, and P7, item 1: on the pay card (`lessor` set), whose rows show the whole share and the minimum's
  // part, the clause names only "the 306 lease minimum"; the load sheet keeps its own clause.
  const minimum = (fd: number): string => (lessor ? PENDING.cashMinimumOf(fdFull(fd)) : PENDING.cashMinimum(fdFull(fd), next));
  const less = [
    ...(heldFd >= 0.5 ? [PENDING.cashHeld(fdFull(heldFd))] : []),
    ...(minimumFd >= 0.5 ? [minimum(minimumFd)] : []),
    ...(fee && fee.fd >= 0.5 ? [(fee.kind === "quick" ? PENDING.cashQuickPay : PENDING.cashFactor)(fdFull(fee.fd))] : []),
  ];
  const plus = asides
    ? [
        ...(asides.runFd >= 0.5 ? [PENDING.cashAside(fdFull(asides.runFd), "run")] : []),
        ...(asides.repairsFd >= 0.5 ? [PENDING.cashAside(fdFull(asides.repairsFd), "repairs")] : []),
        ...(asides.insuranceFd >= 0.5 ? [PENDING.cashAside(fdFull(asides.insuranceFd), "insurance")] : []),
      ]
    : [];
  return PENDING.cashTerms(payFd >= 0.5 ? fdFull(payFd) : null, less, plus);
}

/**
 * The load sheet's last money line (the producer's amendment to ruling 1, rule 2): the cash at delivery as the pay card
 * will give it, an estimate at Book now, in the pay card's terms and order: the sheet's profit at Book now, plus what the
 * board set aside that the settlement doesn't charge (named as a term when over 0, so the settlement's profit is the two
 * together), plus your pay, less the hold toward your own truck, the lessor's share that goes to the week's minimum and any
 * quick-pay or factor fee. Each term in whole FD, and the figure is their sum, so the sentence adds up. Null with the
 * limits off.
 */
export function sheetCashLine(w: World, c: Company, truck: Truck, row: BoardRow): string | null {
  const x = sheetCashOf(w, c, truck, row);
  return x ? PENDING.sheetCash(signedFd(x.cash), x.terms) : null;
}

/**
 * Page batch P9, item 3: what the lease holds of a load toward the owner's own truck, in whole FD, as the load sheet's cash
 * line counts it (sheetCashOf's `held`, the row's heldBook at Book now): one figure for the sheet and the truck card's Next
 * load. 0 for a truck whose lease holds nothing.
 */
export const heldOf = (row: Pick<BoardRow, "heldBook">): number => Math.round(row.heldBook);

/**
 * Page batch P9, item 3: the Next load card's line under its profit, on a truck whose lease holds a share of each load:
 * the figure the load sheet's cash line takes off (heldOf) and its share of what the load pays at Book now. Null when
 * nothing is held, or with the limits off (the chip says the hold then).
 */
export function nextHeldLine(w: World, row: BoardRow): string | null {
  const held = heldOf(row);
  const gross = row.l.bookNow * row.l.miles;
  if (!limitsShown(w) || held < 1 || !(gross > 0)) return null;
  return PENDING.nextCardHeld(fdFull(held), pct(held / gross));
}

/**
 * Page batch P5, S1: sheetCashLine's figure (whole FD, its terms' sum) and its terms, for the sheet's row and its note.
 * Page batch P6, A5: `over`, with the cash over zero and the profit under it, the clause that names what makes the
 * difference: the terms the profit takes off and the cash counts (the set-asides and your pay, from the same figures),
 * and the trip's own loss; else null.
 */
export function sheetCashOf(w: World, c: Company, truck: Truck, row: Pick<BoardRow, "l" | "dh" | "profitBook" | "draw" | "heldBook" | "block">): { cash: number; terms: string; over: string | null; under: string | null } | null {
  if (!limitsShown(w) || row.block) return null;
  const gross = row.l.bookNow * row.l.miles;
  const profit = Math.round(row.profitBook);
  const parts = wholeAsides(setAsides(w, c, truck, row.l, row.dh));
  const asides = asidesFd(parts);
  const pay = Math.round(row.draw);
  const held = heldOf(row);
  // Page batch P13, item 3: the minimum's part in the whole figure the sheet's line above gives (creditWhole), the lessor's
  // share of the load at most.
  const credit = creditWhole(w, truck, row.l);
  const share = gross * w.cfg.costs.npcLeaseShareOfGross;
  const minimum = credit !== null && truck.lease !== "owned" ? (credit <= share ? credit : Math.round(share)) : 0;
  const fee0 = feeOf(w, c, truck, gross);
  const fee = fee0 ? { ...fee0, fd: Math.round(fee0.fd) } : null;
  const cash = profit + asides + pay - held - minimum - (fee?.fd ?? 0);
  const named = [
    ...(parts.runFd >= 0.5 ? [PENDING.sheetCashOverAside(fdFull(parts.runFd), "run")] : []),
    ...(parts.repairsFd >= 0.5 ? [PENDING.sheetCashOverAside(fdFull(parts.repairsFd), "repairs")] : []),
    ...(parts.insuranceFd >= 0.5 ? [PENDING.sheetCashOverAside(fdFull(parts.insuranceFd), "insurance")] : []),
    ...(pay >= 0.5 ? [PENDING.sheetCashOverPay(fdFull(pay))] : []),
  ];
  const week = rentWeekSaid(w, row.l, truck);
  // Page batch P7, item 2 (QA's row 15): the terms the cash takes off and the profit doesn't (the hold, the minimum's part,
  // any fee), each over 0, so the loss, the parts named and the cash agree in whole FD.
  const less = [
    ...(held >= 1 ? [PENDING.sheetCashOverHeld(fdFull(held))] : []),
    ...(minimum >= 1 ? [PENDING.sheetCashOverMinimum(fdFull(minimum), week)] : []),
    ...(fee && fee.fd >= 1 ? [PENDING.sheetCashOverFee(fdFull(fee.fd), fee.kind)] : []),
  ];
  const over = cash >= 1 && profit <= -1 && named.length ? PENDING.sheetCashOverLoss(signedFd(cash), named, fdFull(-profit), less) : null;
  // Page batch P7, item 2: the sibling of `over`. Cash under zero only because of the hold toward the owner's own truck
  // (still theirs) and the week's minimum (owed with or without a load): it says so, and what the cash would be without
  // them. Under zero even without them, nothing.
  const heldPart = held >= 1 ? held : 0;
  const minPart = minimum >= 1 ? minimum : 0;
  const without = cash + heldPart + minPart;
  // Page batch P12, item 3: on a load red at Book now the reason stays and "Without them it would be …" goes: the red line
  // under the sheet's Profit row says what the load does (bookRedLine; P13, item 1: it repeats this line's cash figure).
  const red = !profitNotRed(row.profitBook);
  const under = cash <= -1 && without >= 1 ? PENDING.sheetCashUnderOnly(heldPart ? fdFull(heldPart) : null, minPart ? fdFull(minPart) : null, week, red ? null : signedFd(without)) : null;
  return { cash, terms: cashTerms(pay, held, minimum, fee, parts, week), over, under };
}

// --- Reach (ruling 2) ----------------------------------------------------------------------------------------------------

/** Whether the reach rule shows: dispatcher.limits.reach on for the world. */
export const reachShown = (w: World): boolean => w.cfg.dispatcher.limits.reach.enabled;

/**
 * The widest the reach takes an owner's empty-mile figure (page batch P2, G4): reachMi at the cap's multiple, so it never
 * passes dispatcher.limits.reach.capMi; `never` when that is the figure itself (a figure at or over capMi is never
 * widened); `capped` when capMi stops it short of the multiple.
 */
export function reachWidest(w: World, ownerMi0: number): { mi: number; never: boolean; capped: boolean } {
  const mult = w.cfg.dispatcher.limits.reach.capMult;
  // Page batch P6, C1: a figure over the cap reads as the cap, as the engine reads an owner's figure (orderEmptyMi).
  const cap = reachCapMi(w);
  const ownerMi = cap !== null && reachShown(w) && limitsShown(w) ? Math.min(ownerMi0, cap) : ownerMi0;
  const mi = reachMi(w, ownerMi, mult);
  const never = mi <= ownerMi + 0.5;
  return { mi, never, capped: !never && ownerMi * mult > mi + 0.5 };
}

/** The truck card's idle line: how far the dispatcher looks for this truck now and the owner's own figure; null without a limit. */
export function reachIdleLine(w: World, c: Company, t: Truck): string | null {
  if (!reachShown(w) || !c.human || t.status !== "idle") return null;
  const lim = reachLimit(w, c, t);
  if (!lim) return null;
  const cap = w.cfg.dispatcher.limits.reach.capMult;
  const widest = reachWidest(w, lim.ownerMi);
  // Page batch P2, G4: the stage by the engine's own answer (reachLimit atCap), so a figure the cap in miles holds reads as
  // never widening, and the widest is reachMi's, never the multiple the cap stops short of.
  const stage = widest.never ? "never" : lim.currentMi <= lim.ownerMi + 0.5 ? "soon" : lim.atCap ? "widest" : "growing";
  const capMi = reachCapMi(w);
  // Page batch P6, C1: an order's figure over the cap, which the engine reads as the cap: never "as you set it".
  const set = Math.max(-1, ...c.orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" ? o.maxDeadheadMi : -1)));
  if (limitsShown(w) && set > lim.ownerMi + 0.5) return PENDING.reachOverCap(fdFull(lim.currentMi), fdFull(set));
  // Page batch P12, item 4: a figure of 0 (the engine takes it: world.ts invalidOrders allows 0) is 0 every day
  // (dispatcherLimits.ts reachMi), so only loads that start where the truck stands.
  if (lim.ownerMi < 0.5 && lim.currentMi < 0.5) return PENDING.reachZero;
  // One idle clock (the director's ruling 5 of 2026-12-08), with the limits on: "no load for", and the widest it goes.
  // Page batch P9, item 5: the miles it adds a day (reachStepMi), from the truck's own figure and the config.
  if (limitsShown(w)) return PENDING.reachNoLoad(fdFull(lim.currentMi), fdFull(lim.ownerMi), stage, fdFull(widest.mi), widest.capped ? null : PENDING.reachTimesDone(cap), w.cfg.bookNow.desperation.idleHours, capMi === null ? null : fdFull(capMi), fdFull(reachStepMi(w, lim.ownerMi)));
  return PENDING.reachIdle(fdFull(lim.currentMi), fdFull(lim.ownerMi), stage === "never" ? "widest" : stage);
}

/**
 * Page batch P9, item 5: the miles the reach adds to an owner's empty-mile figure for each day with no load past
 * bookNow.desperation.idleHours (engine dispatcherLimits.ts reachMult: 1 + reach.perDay × the idle days past them, so the
 * limit grows by reach.perDay × the figure a day, to the widest).
 */
export const reachStepMi = (w: World, ownerMi: number): number => w.cfg.dispatcher.limits.reach.perDay * ownerMi;

/** The dispatcher form's line under the empty-mile choice: the multiple, and with reach.capMi the miles it never passes. */
export const reachSheetLine = (w: World, shownMi: number | null = null): string => {
  // Page batch P12, item 4: with the field at 0 (`shownMi`, the figure the form shows), what 0 does: it never widens.
  if (shownMi !== null && Math.round(shownMi) === 0) return PENDING.reachSheetZero;
  const cap = reachCapMi(w);
  // Page batch P9, item 5: the rate (reach.perDay) after bookNow.desperation.idleHours.
  return PENDING.reachSheet(PENDING.reachTimes(w.cfg.dispatcher.limits.reach.capMult), limitsShown(w), cap === null ? null : fdFull(cap), w.cfg.dispatcher.limits.reach.perDay, w.cfg.bookNow.desperation.idleHours);
};

/**
 * The miles the wall card reads loads within (logic.tsx wallAt): with the limits on, the dispatcher's current empty-mile
 * limit for the truck (dispatcherLimits.ts reachLimit); else, or with no bid or bookNow order, the board's 300.
 */
export function wallReachMi(w: World, c: Company, t: Truck): number {
  const lim = limitsShown(w) ? reachLimit(w, c, t) : null;
  return lim ? lim.currentMi : 300;
}

// --- A truck that has sat (ruling 3) -------------------------------------------------------------------------------------

/** From this many hours idle the idle card's reason carries a figure; from SAT_HOURS the truck's one card goes first. */
export const SIT_FIGURE_HOURS = 24;
export const SAT_HOURS = 48;

/**
 * One idle clock (the director's ruling 5 of 2026-12-08): with the limits on, the hours a truck has had no load
 * (dispatcherLimits.ts noLoadFor, the dispatcher's own clock, across every empty move); null with the limits off for the
 * world or a company the clock doesn't run for (the page keeps its old clock then).
 */
export function noLoadHours(w: World, t: Truck): number | null {
  if (!limitsShown(w)) return null;
  const c = w.companies[t.companyId - 1];
  if (!c?.human) return null;
  return noLoadFor(w, t)?.hours ?? 0;
}

/**
 * The sat card is due (ruling 5, rule 3): 48 hours on the clock, once the truck has also sat a bidding round where it
 * stands (Truck.idleRounds, which an empty move's arrival sets back to 0), as the dispatcher bids once after a move.
 */
export const satDue = (hours: number, t: Truck): boolean => hours >= SAT_HOURS && t.idleRounds >= 1;

interface SitMemo {
  orders: readonly StandingOrder[];
  why: WhySits;
  ways?: SitWay[];
  paying?: number;
  hand?: HandOn | null;
  /** Page batch P9, item 1: the load the idle card names among those ready later (laterNamed). */
  later?: LaterNamed | null;
}

/**
 * Page batch P4, U3: the owner's own move on the load the idle card names, read once: its board row (within the hand
 * reach, not blocked), and the least rate at or under its ceiling that pays the truck (`rate`; null when none does).
 * For the bids-losing reason (WhySits.limit null) the rate is the truck's floor for the load as the dispatcher bids it
 * (truckSits.ts truckFloor on the card's break-even), the figure the card names; otherwise the least bid in the sheet's
 * range (board.ts bidRange) whose profit (profitOver, the chip's) is 0 or more.
 */
export interface HandOn {
  row: BoardRow;
  rate: number | null;
}
export function handOn(w: World, c: Company, t: Truck): HandOn | null {
  const memo = sitOf(w, t);
  if (memo.hand !== undefined) return memo.hand;
  const l = namedLoad(w, c, t);
  const row = l ? rowOf(w, c, t, l.id) : undefined;
  memo.hand = row ? { row, rate: bidding(w, c, t) ? namedFloor(w, c, t, row.l) : leastPaying(w, c, t, row) } : null;
  return memo.hand;
}

/**
 * Page batch P7, item 4: the idle card's Book now button's second line, from the load sheet's own figures: the empty miles
 * to the pickup (the row's, as the sheet's Miles row gives them) and the cash at delivery (sheetCashOf), "386 mi empty ·
 * cash ≈ +298"; null when the sheet gives no cash figure.
 */
// Page batch P12, item 5: the line speaks in profit (the button carries it), so the cash goes from it: the empty miles, and for
// a load ready later (its ready time after now) when it is ready, "0 mi empty · ready Wed 18:00". The load sheet keeps the cash.
export function bookFacts(w: World, c: Company, t: Truck, row: BoardRow): string | null {
  const ready = row.l.readyT !== undefined && row.l.readyT > w.t ? whenAt(w, row.l.readyT) : null;
  return PENDING.sitBookFactsReady(fdFull(Math.round(row.dh)), ready);
}

/**
 * Page batch P12, item 5: for a Book now's confirm row, the truck's wait for the load when its plan loads later than it
 * arrives (windowsui.ts truckPlan, as the Next load card's "waits" line reads it): where it waits (here, when the pickup is
 * where the truck stands) and until when; null when it loads on arrival, or with no plan (the windows off, or a truck that
 * can't make it).
 */
export function bookWait(w: World, t: Truck, row: Pick<BoardRow, "l" | "dh">): string | null {
  const plan = truckPlan(w, t, row.l);
  if (!plan || plan.loadT === undefined || !(plan.loadT > plan.pickupT + 0.5) || !(plan.loadT > w.t + 0.5)) return null;
  return PENDING.sitConfirmWait(row.dh < 1, whenAt(w, plan.loadT));
}

/**
 * Page batch P12, items 1, 3 and 5: the confirm row's question for a Book now, wherever its button is: the lane, the empty
 * miles and the profit at Book now (the row's own), Book now's red sentence in place of the profit for a red load
 * (bookRedLine), and the truck's wait for a load it would wait for (bookWait, with the truck).
 */
// Page batch P28, item 1: where the booking cuts an owner's days off, the days-off line (cutDaysOffWords) ends the question,
// so the one row says it and no second sheet follows.
export function bookAsk(w: World, row: BookRow, t: Truck | null = null): string {
  const l = row.l;
  const ask = PENDING.sitConfirmBook(placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), fdFull(row.dh), profitSigned(row.profitBook), bookRedLine(w, row, t), t ? bookWait(w, t, row) : null);
  const cut = cutDaysOffWords(w, t, l, false);
  // The producer's amendment after the browser check: the question's figures end with a full stop before the days-off line.
  return cut ? `${/[.?!]$/.test(ask) ? ask : `${ask}.`} ${cut}` : ask;
}

/** Page batch P28, item 1: a Book now row's action, "Book it", or where it cuts the owner's days off, that it does. */
export const bookGo = (w: World, t: Truck | null): string => (t && cutsDaysOff(w, t) !== null ? PENDING.cutDaysOffBookGo : PENDING.sitConfirmBookGo);

/**
 * Page batch P28, item 1: the director's rule H, the owner's half (board.ts cutsDaysOff: an owner-operator on days off at
 * home, labor.homeTimeHolds): what booking `l` (or, `bid`, a hand bid on it that wins) does to the days off, in the words of
 * the engine (copy-pending.ts cutDaysOffLine). With labor.homeRun.ownerOutEndsDaysOff for the company the days off end as
 * the truck sets out on the job (trips.ts startJob, labor.ts ownerBackOut): the days off had at home (Staff.restDays) and
 * left (daysOffLeft), the days out as they stand (Staff.awayDays), fatigue.resetDays, and the home rule's days out. Without
 * it, the days off stand to their end (Staff.homeUntilDay). Null where the booking cuts no days off.
 */
export function cutDaysOffWords(w: World, t: Truck | null, l: Load, bid: boolean): string | null {
  if (!t) return null;
  const had = cutsDaysOff(w, t);
  if (had === null) return null;
  const c = w.companies[t.companyId - 1]!;
  const d = w.staff[t.driverId - 1]!;
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  const until = d.homeUntilDay !== null ? whenAt(w, d.homeUntilDay * w.cfg.time.gameMinutesPerDay) : null;
  const lane = `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`;
  return PENDING.cutDaysOffLine(lane, bid, ownerOutEndsDaysOffOn(w, c), had, daysOffLeft(w, t), d.awayDays, w.cfg.fatigue.resetDays, hm?.afterDays ?? null, until);
}

/**
 * Page batch P7, item 6: the Bid by hand button's second line, from the load's board row as its sheet reads it: where bids
 * clear (board.ts clearsNear, shown under the ceiling as the sheet shows it) and the truck's break-even, "Bids clear near
 * 3.09; break-even 3.72."; null when the board holds no row for the load.
 */
export function bidNote(w: World, c: Company, t: Truck, loadId: number): string | null {
  const row = rowOf(w, c, t, loadId);
  return row ? PENDING.sitBidNote(rateShown(row.l, clearsNear(w, row.l)), row.be.toFixed(2)) : null;
}

/** A load's board row for the truck within the hand reach, not greyed; undefined when the board holds none. */
const rowOf = (w: World, c: Company, t: Truck, loadId: number): BoardRow | undefined => boardRows(w, c, t, { dest: "any", maxDh: handReachMi(w, c, t), query: "" }).find((r) => r.l.id === loadId && !r.block);

/**
 * Page batch P6, B1: whether the dispatcher bids for the truck at the next round, by the engine's own answer (limitsui.ts
 * wouldBidOf: a bid in it), or, for a company it doesn't answer for, by whySits (no limit in the way).
 */
function bidding(w: World, c: Company, t: Truck): boolean {
  const ans = wouldBidOf(w, c, t);
  return ans ? ans.skip === null && ans.bids.length > 0 : whyOf(w, t).limit === null;
}

/**
 * The load the idle card names: with the engine's answer bidding, the first load it bids on (rank 0); else the best in reach
 * (whySits), none when nothing is in reach.
 */
function namedLoad(w: World, c: Company, t: Truck): Load | null {
  const ans = wouldBidOf(w, c, t);
  const first = ans && ans.skip === null ? ans.bids[0] : undefined;
  if (first) return w.loads.get(first.loadId) ?? null;
  const why = whyOf(w, t);
  return why.limit === "nothing" ? null : why.load;
}

/**
 * Page batch P6, A2: whether the owner may book a board row's load for this idle truck this minute: the test the board's own
 * rows use to grey a load (BoardRow.block: released, vetting and the authority's age, a hot load, the reach, the home
 * rules, held for local carriers this round, a next load already booked), and the engine's own refusals at book_load that
 * the row doesn't carry (actions.ts book_load, board.ts bookLoad): the truck idle and crewed, the authority active, the
 * pickup not closed, the empty miles within the hand reach, a book-now price, the own-brokerage floor and the broker's bond.
 */
export function bookableNow(w: World, c: Company, t: Truck, row: BoardRow): boolean {
  const l = row.l;
  if (row.block || l.status !== "open" || !(l.bookNow > 0)) return false;
  if (t.status !== "idle" || !crewed(t) || t.nextLoadId !== undefined || c.authority.status !== "active") return false;
  if (pickupClosed(w, l) || row.dh > handReachMi(w, c, t)) return false;
  if (ownLoadBlock(w, c, l, l.bookNow) !== null) return false;
  return l.brokerId === null || bookingCapWouldBlock(w, l, l.bookNow, brokerBooks(w)) === null;
}

/** The truck's floor for a load as the dispatcher bids it, to the cent above, held to the load's ceiling. */
function namedFloor(w: World, c: Company, t: Truck, l: Load): number {
  const be = cardBreakEvenAt(w, t, l, teamOf(w, c), fuelPrice(w));
  return Math.min(Math.floor(loadFor(w, c, l).ceiling * 100 + 1e-6) / 100, Math.ceil(truckFloor(w, c, t, l, be) * 100 - 1e-6) / 100);
}

/** The least bid in the sheet's range whose profit is 0 or more, by the cent; null when the ceiling's doesn't pay. */
function leastPaying(w: World, c: Company, t: Truck, row: BoardRow): number | null {
  const [lo, hi] = bidRange(w, row.l, row.be, c);
  const pays = (r: number) => profitOver(w, t, r, row.be, row.l.miles, row.l) >= -1e-9;
  if (!pays(hi)) return null;
  // Profit rises with the rate: halve the cents between the range's ends.
  let a = Math.round(lo * 100);
  let b = Math.round(hi * 100);
  if (pays(a / 100)) return a / 100;
  while (b - a > 1) {
    const m = Math.floor((a + b) / 2);
    if (pays(m / 100)) b = m;
    else a = m;
  }
  return b / 100;
}
let sitMemo: { w: World | null; t: number; cfg: unknown; acts: number; at: Map<string, SitMemo> } = { w: null, t: -1, cfg: null, acts: -1, at: new Map() };
/**
 * The engine's why a truck sits (truckSits.ts whySits), kept for the game minute with what the page works out from it: the
 * idle card reads it on every draw. An order saved within the minute (a way out's order change) reads afresh. Page batch
 * P23, item 2: so does any action applied within it (actsapplied.ts: days off ordered or called off, a load booked).
 */
function sitOf(w: World, t: Truck): SitMemo {
  const acts = actsApplied();
  if (sitMemo.w !== w || sitMemo.t !== w.t || sitMemo.cfg !== w.cfg || sitMemo.acts !== acts) sitMemo = { w, t: w.t, cfg: w.cfg, acts, at: new Map() };
  const orders = w.companies[t.companyId - 1]?.orders ?? [];
  const key = `${t.id}:${t.place}:${t.status}`;
  const hit = sitMemo.at.get(key);
  if (hit && hit.orders === orders) return hit;
  const x: SitMemo = { orders, why: whySits(w, t) };
  sitMemo.at.set(key, x);
  return x;
}
const whyOf = (w: World, t: Truck): WhySits => sitOf(w, t).why;

/**
 * The truck's floor in words: "break-even", or "break-even +5%" as far as the floor stands over it now. Page batch P23, item
 * 4: a floor under break-even (the cheap way out ticked, a load into a busier market: truckSits.ts truckFloor with
 * dispatcher.limits.readersFloor) is never called "break-even": its rate for the load, and that the cheap way out took it
 * under break-even.
 */
// Page batch P91: `why`, the words for what took it under break-even (haulwords.ts underCause), where the caller has them.
export const floorWords = (l: Load, floor: number, be: number, why: ((floor: number, be: number) => string) | null = null): string =>
  be > 0 && floor < be - 0.005 ? PENDING.floorCheapOut(rateShown(l, floor), why ? why(floor, be) : null) : PENDING.limitsFloorWords(be > 0 ? Math.max(0, Math.round((floor / be - 1) * 100)) : 0);

/** Whether the truck's dispatcher takes only loads toward home now (standingOrders.ts homePlan, as the bid path reads it). */
function dueHome(w: World, c: Company, t: Truck): boolean {
  return t.driverId > 0 && homePlan(w, c, t, { at: t, startT: freeOf(w, t).run.t }).homewardOnly;
}

/**
 * Bids losing's count: the loads within the dispatcher's reach at the next round, inside the home region, that it could take
 * for the truck (truckSits.ts takeable) and that pay the truck at their ceiling (its floor on the card's break-even, as whySits
 * reads them); for a truck due home, only those toward home (standingOrders.ts homeward, the bid path's own home rule,
 * which takeable leaves out). Page batch P19, item 1: the reach, the floor and the free time are read on the engine's own
 * reading of the truck at the round (limitsui.ts roundView), as whySits reads them beside it.
 */
export function payingInReach(w: World, c: Company, t: Truck): number {
  const memo = sitOf(w, t);
  if (memo.paying !== undefined) return memo.paying;
  const v = roundView(w, c, t);
  const lim = reachLimit(v.w, c, v.t);
  let n = 0;
  if (lim) {
    const team = teamOf(w, c);
    const fuel = fuelPrice(w);
    const free = windowsOn(w) ? freeOf(v.w, v.t) : undefined;
    const allowed = vetAllowed(w, c);
    // Page batch P20, item 8: the engine's own home test (standingOrders.ts homeTakes, which the bid loop and the look call),
    // with labor.homeRun.leadNoFarther in the lead days; standingOrders.ts homeward was narrower there.
    const home = dueHome(w, c, t) ? homePlan(w, c, t, { at: t, startT: freeOf(w, t).run.t }) : null;
    // Page batch P24, item 1 (dispatcher.limits.readyWaitFloor): a load ready on a later day pays only at or over the floor plus
    // the wait for it, as whySits reads it beside this count (truckSits.ts waitHere: from the reading's clock, the round's day).
    const day = sitsAtNextRound(w).day;
    for (const x of w.loads.values()) {
      const l = loadFor(w, c, x);
      // Past the reach as the engine's scan holds it (truckSits.ts pastLimit): by the quick estimate, or by the road's miles
      // for a human company with board.roadMilesHuman on (world.ts emptyMiles; page batch P2, G7).
      if (l.status !== "open" || l.equipment !== t.trailer || placeMiles(w, t.place, l.originPlace) > lim.currentMi || emptyMiles(w, c, t.place, l.originPlace) > lim.currentMi) continue;
      if (!takeable(w, c, t, l, t.hub, false, free, allowed)) continue;
      if (home && !homeTakes(w, c, home, t.hub, l)) continue;
      const wait = readyWaitPerMile(v.w, c, l, emptyMiles(w, c, t.place, l.originPlace), team, v.w.t, day);
      if (l.ceiling >= truckFloor(v.w, c, v.t, l, cardBreakEvenAt(w, t, l, team, fuel)) + wait) n++;
    }
  }
  memo.paying = n;
  return n;
}

/**
 * The idle card's one figure (ruling 3; the director's ruling 6 of 2026-12-08), with the limits on, by the engine's order
 * (truckSits.ts whySits): nothing in reach (the trailer and the reach); the region (the best load in reach, what loads like
 * it clear near, how far from home it ends against the region); the floor (that load, what it clears near, the most the
 * dispatcher could bid, its ceiling, and how far that falls short of the floor, WhySits.shortPerMile, never "0.00"); and,
 * when a load in reach inside the region pays the truck at its ceiling, its bids losing: how many pay it, and its newest
 * lost bid since the clock started (dispatcherLimits.ts lastLostBid), else when the dispatcher bids next. Null with the
 * limits off.
 */
// Page batch P92, item 1: while the company's dispatcher waits for the owner's first load by hand (firstLoadHold), the card
// leads with that (FIRST_LOAD.sitLead), then the reason as sitReason reads it without the home rule's run home, which
// waits for the same first load (board.ts maybeReposition).
export function sitFigure(w: World, t: Truck, roundAt?: number): string | null {
  if (!limitsShown(w)) return null;
  if (!firstLoadHold(w, t)) return sitReason(w, t, roundAt, true);
  const rest = sitReason(w, t, roundAt, false);
  return rest ? `${FIRST_LOAD.sitLead} ${rest}` : FIRST_LOAD.sitLead;
}

/**
 * Page batch P92, item 1: whether the truck's company's dispatcher waits for the owner's first load by hand (truckSits.ts
 * WhySits.hold "firstByHand": freeEntry.firstBidByHand, read for a truck with a reach), so it bids on nothing and books
 * nothing for the truck until then.
 */
export const firstLoadHold = (w: World, t: Truck): boolean => whyOf(w, t).hold === "firstByHand";

/** sitFigure's reason, in the engine's order; `homeRunFirst`: whether the home rule's run home is said first. */
function sitReason(w: World, t: Truck, roundAt: number | undefined, homeRunFirst: boolean): string | null {
  const why = whyOf(w, t);
  const c = w.companies[t.companyId - 1]!;
  const trailer = TRAILER_NAME[t.trailer].toLowerCase();
  // Page batch P6, B1: the promise is the engine's own (limitsui.ts wouldBidOf, standingOrders.ts dispatcherWouldBid): with a
  // bid in its answer for the next round, the card says it bids, how many and which first, before any other reason.
  const ans = wouldBidOf(w, c, t, roundAt);
  // Page batch P18, item 3: days off ordered and the truck idle outside the home radius: when the home rule runs it home
  // empty (limitsui.ts homeRunPlan), never that it sits.
  const homeRun = homeRunFirst ? homeRunPlan(w, c, t) : null;
  if (homeRun && !homeRun.job) return PENDING.sitHomeRun(whenAt(w, homeRun.runT), homeRun.mi, homeRun.fd);
  // Page batch P20, item 3: with Book now first, the next look for Book now comes before the round's bids: where it books a
  // load for the truck (limitsui.ts lookLine, board.ts dispatcherWouldBook), the card says that first.
  const look = lookLine(w, c, t, false);
  if (look) {
    // Page batch P90: a load taken by the backhaul rule or on the cash basis says what it costs and gains (haulwords.ts takeLine).
    const b = wouldBookOf(w, c, t);
    const bl = b ? w.loads.get(b.loadId) : undefined;
    // Page batch P91: where the look's line already gave the load's cash figure with what is held toward the owner's own
    // truck (limitsui.ts lookOnCash), the take line does not say it again.
    return withTake(look, b && bl ? takeLine(w, c, t, bl, b.bookNow, b.backhaul, b.dhMi, lookOnCash(w, c, t, b)) : null);
  }
  if (ans && ans.skip === null && ans.bids.length > 0) {
    const b = ans.bids[0]!;
    const bl = w.loads.get(b.loadId);
    return withTake(promiseLine(w, c, t, ans, trailer), bl ? takeLine(w, c, t, bl, b.rate, b.backhaul, b.dhMi) : null);
  }
  if (why.limit === "nothing" || !why.load) {
    // Loads in reach, every one held by the home rules (truckSits.ts WhySits.home): the truck is due home, not out of loads.
    // Page batch P20, item 8: in the lead days with labor.homeRun.leadNoFarther, the engine's test is "no farther from home".
    if (why.home?.rule === "homeward" && why.home.held > 0) return PENDING.sitHomeOnly(trailer, fdFull(w.cfg.map.nearbyRadiusMi), homePlan(w, c, t, { at: t, startT: freeOf(w, t).run.t }).noFarther === true);
    // Page batch P2, G9: due home and at home (WhySits.home "none"): nothing leaves until the days off end, said with when
    // they end once they have started (the driver's homeUntilDay).
    if (why.home?.rule === "none") return PENDING.sitHomeNone(daysOffEnd(w, t));
    // Page batch P18, item 1: the reach the round reads (limitsui.ts reachAtRound), since the answer is the round's.
    const lim = reachAtRound(w, c, t, roundAt);
    if (!lim) return null;
    // Page batch P5, B4: the loads on the board in reach for the trailer past those it would take later, which it won't take:
    // one clause says where each says why.
    // Page batch P6, A2: those the board greys as held for local carriers this round (its own block, board.ts blockReason)
    // are said apart, with when they open to everyone, not as loads the dispatcher won't take.
    // Page batch P6, B1: with the engine's answer, its own reasons count them (NoBidWhy: notDispatchers "local", held at the
    // next round, said with when the first opens), else the board's grey as before.
    let local = 0;
    let others = 0;
    let opens = "";
    if (ans && ans.skip === null) {
      let first: number | null = null;
      for (const [id, x] of ans.wont) {
        if (x.kind !== "notDispatchers" || x.why !== "local") {
          others++;
          continue;
        }
        local++;
        const u = w.loads.get(id)?.localUntilRound;
        if (u !== undefined && (first === null || u < first)) first = u;
      }
      if (first !== null) opens = whenAt(w, roundT(w, first + 1));
    } else others = Math.max(0, boardRows(w, c, t, { dest: "any", maxDh: lim.currentMi, query: "" }).length - (why.later?.count ?? 0));
    const tail = `${others > 0 ? ` ${PENDING.sitNothingOthers(others)}` : ""}${local > 0 ? ` ${PENDING.sitNothingLocal(local, opens)}` : ""}`;
    // Page batch P4b, item 3: loads in reach the dispatcher could take on a later ready day (WhySits.later): how many, and
    // from when, as it bids on them only from that day.
    // Page batch P9, item 1: with the one of them the page can name (laterNamed: of the loads the count counts, the most
    // profit at Book now), the line names it with its empty miles, ready time and the Next load card's profit, and says
    // Book now holds it when the owner may book it (its button, sitWays, first on the card); else the line as before.
    const named = why.later ? laterNamed(w, c, t, roundAt) : null;
    if (named) {
      const nl = named.row.l;
      return PENDING.sitNothingLaterNamed(trailer, fdFull(lim.currentMi), cardRoundHH(w, c, t, roundAt), placeWithState(w, nl.originPlace), placeWithState(w, nl.destPlace), fdFull(Math.round(named.row.dh)), whenAt(w, nl.readyT!), profitSigned(named.row.profitBook), named.more, named.book, readyAheadDaysOf(w, c), readyWait(w, t, nl)?.wait ?? null, bookNowFirstOn(w, c)) + tail;
    }
    if (why.later) return PENDING.sitNothingLater(trailer, fdFull(lim.currentMi), why.later.count, whenAt(w, why.later.readyT), cardRoundHH(w, c, t, roundAt), readyAheadDaysOf(w, c)) + tail;
    return PENDING.sitNothing(trailer, fdFull(lim.currentMi)) + tail;
  }
  const l = loadFor(w, c, why.load);
  const from = placeWithState(w, l.originPlace);
  const to = placeWithState(w, l.destPlace);
  // Page batch P19, item 1: what loads like it clear near as the board gives it now (board.ts clearsNear), the present's
  // figure; whySits reads it at the round's minute.
  const clears = rateShown(l, clearsNear(w, l));
  // Page batch P5, S3: a load the dispatcher will bid on from its ready day leads, before a best-in-reach load the owner's
  // rules refuse.
  const lead = why.later && why.limit !== null ? laterLead(w, c, t, cardRoundHH(w, c, t, roundAt)) : "";
  if (why.limit === "region") {
    const radius = regionRadiusMi(w, c);
    return lead + withNoPay(w, c, t, PENDING.sitRegion(from, to, clears, fdFull(homeMiles(w, c, l.destPlace)), placeWithState(w, placeOfHub(c.homeHub)), radius === null ? regionWords(null) : fdFull(radius)));
  }
  if (why.limit === null && ans) {
    // Page batch P6, B1: whySits finds a load that pays, but the engine's answer bids on none: its own reason for the load.
    const x = ans.skip === null ? ans.wont.get(l.id) : undefined;
    if (!x) return null;
    const opensT = x.kind === "notDispatchers" && x.why === "local" && l.localUntilRound > w.round ? roundT(w, l.localUntilRound + 1) : null;
    return lead + PENDING.sitWontBest(from, to, wontWords(w, x, opensT));
  }
  if (why.limit === null) {
    const n = payingInReach(w, c, t);
    if (n === 0) return PENDING.sitHomeOnly(trailer, fdFull(w.cfg.map.nearbyRadiusMi));
    const lost = lastLostBid(w, t);
    // Page batch P4, U3; P5, B1: no lost bid yet. Book now's figure first when it pays 0 or more there, else what Book now
    // loses; the figure named is the load's break-even, as its sheet names it (the board row's, else the engine's).
    if (!lost) {
      const h = handOn(w, c, t);
      const be = (h?.row.be ?? why.breakEven).toFixed(2);
      const rate = rateShown(l, l.bookNow);
      // Page batch P6, A2: Book now's sentence only for a load the owner may book this minute (bookableNow).
      // Page batch P12, item 7: no answer from the engine to read the bid from here, so the line says how the dispatcher
      // prices, beside Book now's figure (sitBidsOwnRate, in place of sitPaysBookNow's break-even sentence).
      if (h && h.row.profitBook >= 0 && bookableNow(w, c, t, h.row)) return PENDING.sitBidsOwnRate(n, trailer, nextRoundHH(w), from, to, rate, profitSigned(h.row.profitBook));
      return PENDING.sitLosingNone(n, trailer, nextRoundHH(w), from, to, be, h && h.row.profitBook < 0 ? { loss: fdFull(Math.round(-h.row.profitBook)), rate } : null);
    }
    const lane = lost.fromPlace !== null && lost.toPlace !== null ? `${placeWithState(w, lost.fromPlace)} → ${placeWithState(w, lost.toPlace)}` : PENDING.didALoad;
    const win = lost.winner;
    return PENDING.sitLosing(n, trailer, nextRoundHH(w), from, to, lost.rate.toFixed(2), lane, win ? win.name : null, win ? win.rate.toFixed(2) : "", win?.why ? PENDING.lostBeat[win.why] : null, lostAtFloor(w, t, lost), losingWhat(c));
  }
  return lead + shortLine(w, c, t, why, from, to);
}

/** Page batch P90: a card's line with the take line after it, where there is one. */
const withTake = (line: string, take: string | null): string => (take ? `${line} ${take}` : line);

/** Page batch P14, item 2: whether a truck's lost bid (lastLostBid's) had its rate set by the floor, from its log entry. */
export function lostAtFloor(w: World, t: Truck, lost: { t: number; loadId: number }): boolean {
  return dispatchLogOf(w, t.companyId).some((e) => e.kind === "bid" && e.truckId === t.id && e.loadId === lost.loadId && e.t === lost.t && e.result === "lost" && e.atFloor);
}
/**
 * Page batch P14, item 2: after a losing bid, what the owner can do, true of the form: the floor's margin as set (the floor
 * order's, the owner's pick; it eases as the truck waits) and the form's least (0, dispatcherform.ts), and Book now by hand.
 */
export function losingWhat(c: Company): string {
  const floor = c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const pct = Math.round((floor?.breakEvenPlusPct ?? 0) * 100);
  return PENDING.losingWhat(PENDING.limitsFloorWords(pct), pct <= 0);
}

/**
 * Page batch P6, B1: the idle card's promise from the engine's answer (dispatcherWouldBid), read as the board stands: how
 * many loads it bids on at the round (`roundT`'s hour) and the first, by the loop's own order; then its newest lost bid since
 * the clock started (dispatcherLimits.ts lastLostBid), else Book now's figure on that first load when the owner may book it
 * this minute and it pays 0 or more there, else what Book now loses there and its break-even (the board row's, else the
 * engine's); and, with a dispatch team that covers under all its trucks, that the round may pass this truck over.
 */
function promiseLine(w: World, c: Company, t: Truck, ans: DispatcherWouldBid, trailer: string): string {
  const b = ans.bids[0]!;
  const l = loadFor(w, c, w.loads.get(b.loadId)!);
  const from = placeWithState(w, l.originPlace);
  const to = placeWithState(w, l.destPlace);
  const n = ans.bids.length;
  const hh = roundHH(w, ans.roundT);
  const skip = ans.mayBeSkipped ? ` ${PENDING.sitMayBeSkipped}` : "";
  const lost = lastLostBid(w, t);
  if (lost) {
    const lane = lost.fromPlace !== null && lost.toPlace !== null ? `${placeWithState(w, lost.fromPlace)} → ${placeWithState(w, lost.toPlace)}` : PENDING.didALoad;
    const win = lost.winner;
    return PENDING.sitLosing(n, trailer, hh, from, to, lost.rate.toFixed(2), lane, win ? win.name : null, win ? win.rate.toFixed(2) : "", win?.why ? PENDING.lostBeat[win.why] : null, lostAtFloor(w, t, lost), losingWhat(c)) + skip;
  }
  const row = rowOf(w, c, t, l.id);
  const be = (row?.be ?? b.breakEven).toFixed(2);
  const rate = rateShown(l, l.bookNow);
  // Page batch P12, item 7: the dispatcher's own bid beside Book now, both from the engine and the board: the answer's first
  // bid (its rate as the board shows rates, and its profit at that rate, pricedAt's) and Book now's rate and profit (the row's).
  // A bid at or over Book now reads the same: it still wins only at the round, where Book now gets the load for sure.
  if (row && row.profitBook >= 0 && bookableNow(w, c, t, row)) return PENDING.sitBidsBeside(n, trailer, hh, from, to, rateShown(l, b.rate), profitSigned(b.profitFd), rate, profitSigned(row.profitBook)) + skip;
  return PENDING.sitLosingNone(n, trailer, hh, from, to, be, row && row.profitBook < 0 ? { loss: fdFull(Math.round(-row.profitBook)), rate } : null) + skip;
}

/**
 * Page batch P6, A1: the floor's reason (WhySits.limit "breakEven" or "margin") without a floor a mile that folds the empty
 * miles in: what the load pays at most a mile (its ceiling, the most the dispatcher could bid), and what the trip loses at
 * that in FD, or makes there under the owner's floor, with its empty miles to the pickup named. The figure is the engine's
 * (WhySits.profitAtCeilingFd: standingOrders.ts profitAt at the ceiling, the chip's own arithmetic, so the load's sheet gives
 * the same profit at that rate). The easing is left to the truck card's Leave-it line (limitsui.ts insteadLine).
 */
function shortLine(w: World, c: Company, t: Truck, why: WhySits, from: string, to: string): string {
  const l = loadFor(w, c, why.load!);
  // The ceiling as the load's sheet shows it (board.ts bidCeiling).
  const ceiling = bidCeiling(l).toFixed(2);
  const dhMi = Math.round(emptyMiles(w, c, t.place, l.originPlace));
  const dh = dhMi >= 1 ? fdFull(dhMi) : null;
  const p = Math.round(l === why.load ? why.profitAtCeilingFd : profitOver(w, t, l.ceiling, why.breakEven, l.miles, l));
  // Page batch P24, item 1 (dispatcher.limits.readyWaitFloor): a load ready on a later day must clear the floor plus the wait
  // for it (WhySits.readyWaitPerMile). Its ceiling at or over the floor: the wait is what holds it, said with both figures.
  const wait = waitShown(why.readyWaitPerMile);
  // Page batch P91: a floor under break-even says what took it there (haulwords.ts underCause).
  const cause = (floor: number, be: number): string => underCause(w, c, t, l, floor, be);
  if (wait !== null && l.ceiling >= why.floor) return PENDING.sitShortWait(from, to, ceiling, floorWords(l, why.floor, why.breakEven, cause), `${wait}/mi`);
  if (p < 0) return PENDING.sitShortLoss(from, to, ceiling, fdFull(-p), dh);
  return PENDING.sitShortUnder(from, to, ceiling, profitSigned(p), dh, floorWords(l, why.floor, why.breakEven, cause), wait !== null ? `${wait}/mi` : null);
}

/**
 * Page batch P5, S3: the first Next load card (limitsui.ts nextThree) ready on a later day with no mark, a load the
 * dispatcher bids on from that day, as a sentence to lead the reason; "" when there is none.
 */
function laterLead(w: World, c: Company, t: Truck, hh: string): string {
  const x = nextThree(w, c, t).find((n) => n.readyT !== null && n.mark === null);
  return x ? `${PENDING.sitLaterLead(placeWithState(w, x.row.l.originPlace), placeWithState(w, x.row.l.destPlace), whenAt(w, x.readyT!), hh, readyAheadDaysOf(w, c))} ` : "";
}

/**
 * Page batch P7, item 5: the hour of the round the idle card reads (the engine's answer's round, else the board's next
 * round), "18:00".
 */
export function cardRoundHH(w: World, c: Company, t: Truck, roundAt?: number): string {
  const ans = wouldBidOf(w, c, t, roundAt);
  return ans ? roundHH(w, ans.roundT) : nextRoundHH(w);
}

/**
 * Page batch P9, item 1: the loads truckSits.ts whySits counts in WhySits.later, read with the engine's own selectors as
 * whySits reads them: filed under a market the dispatcher's scan reaches (standingOrders.ts scanMarkets at the round's reach),
 * open for the truck's trailer, ready on a later day than the next round's (sitsAtNextRound) and, for an idle truck, than
 * the days dispatcher.limits.readyAheadDays reads ahead of it (page batch P19, item 2: readyAheadDaysOf), the pickup within the reach
 * by the quick estimate and by the miles its company reads (as payingInReach holds it), and one the dispatcher could take
 * on its ready day (truckSits.ts takeable with the next round's reading at that day: the region, the home rules as the bid
 * path reads them, homePlanNow, and the rest). Null for a truck with no reach (no bid or bookNow order); none with the
 * delivery windows off (every load is ready).
 */
export function laterLoads(w: World, c: Company, t: Truck): Load[] | null {
  // Page batch P19, item 1: on the engine's reading of the truck at the round (limitsui.ts roundView), as whySits reads it.
  const v = roundView(w, c, t);
  const lim = reachLimit(v.w, c, v.t);
  if (!lim) return null;
  if (!windowsOn(w)) return [];
  const at = sitsAtNextRound(w);
  const free = freeOf(v.w, v.t);
  const allowed = vetAllowed(w, c);
  const home = homePlanNow(v.w, c, v.t);
  const hubs = new Set(scanMarkets(v.w, v.t, lim.currentMi));
  const ahead = t.status === "idle" ? readyAheadDaysOf(w, c) : 0;
  const out: Load[] = [];
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.equipment !== t.trailer || l.readyT === undefined || !hubs.has(l.origin)) continue;
    const day = dayOf(l.readyT, w.cfg);
    if (day <= at.day + ahead) continue;
    if (placeMiles(w, t.place, l.originPlace) > lim.currentMi || emptyMiles(w, c, t.place, l.originPlace) > lim.currentMi) continue;
    if (takeable(w, c, t, l, t.hub, false, free, allowed, home, t.place, { ...at, day })) out.push(l);
  }
  return out;
}

/**
 * Page batch P9, item 1: the load the idle card names when its reason is that nothing is there to bid on at the next round
 * but loads it would take are ready later (sitFigure's WhySits.later line): of the loads the count counts (laterLoads,
 * named only when the page's reading gives the engine's count, so the load named is always one of them), the one with the
 * most profit at Book now (its board row within the hand reach, the row the truck card's Next load reads: one figure for
 * both), ties to the lower load id; `more`, the others counted; `book`, whether Book now is on offer for it (it pays 0 or
 * more there and the owner may book it this minute, bookableNow). Null when the card says something else first (the
 * dispatcher bids at the round, the home rules, a load in reach), or when the page can't tell which loads the count counts.
 */
export interface LaterNamed {
  row: BoardRow;
  more: number;
  book: boolean;
}
export function laterNamed(w: World, c: Company, t: Truck, roundAt?: number): LaterNamed | null {
  const memo = sitOf(w, t);
  const hit = roundAt === undefined ? memo.later : undefined;
  if (hit !== undefined) return hit;
  const named = laterNamedNow(w, c, t, roundAt);
  if (roundAt === undefined) memo.later = named;
  return named;
}
function laterNamedNow(w: World, c: Company, t: Truck, roundAt?: number): LaterNamed | null {
  const why = whyOf(w, t);
  if (!why.later || (why.limit !== "nothing" && why.load)) return null;
  if (why.home?.rule === "none" || (why.home?.rule === "homeward" && why.home.held > 0)) return null;
  const ans = wouldBidOf(w, c, t, roundAt);
  if (ans && ans.skip === null && ans.bids.length > 0) return null;
  const loads = laterLoads(w, c, t);
  const pick = loads ? pickLater(why.later.count, loads, boardRows(w, c, t, { dest: "any", maxDh: handReachMi(w, c, t), query: "" })) : null;
  return pick ? { ...pick, book: pick.row.profitBook >= 0 && bookableNow(w, c, t, pick.row) } : null;
}

/**
 * Page batch P9, item 1, the guard: of the loads the page read (`loads`), the board row with the most profit at Book now
 * (ties to the lower load id) and how many others, only when the page's reading gives the engine's count (`count`,
 * WhySits.later.count); null when the two differ (the page can't tell which loads the count counts) or no row is on the
 * board for them.
 */
export function pickLater(count: number, loads: readonly Load[], rows: readonly BoardRow[]): { row: BoardRow; more: number } | null {
  if (loads.length !== count || count < 1) return null;
  const ids = new Set(loads.map((l) => l.id));
  let best: BoardRow | null = null;
  for (const r of rows) {
    if (!ids.has(r.l.id)) continue;
    if (!best || r.profitBook > best.profitBook || (r.profitBook === best.profitBook && r.l.id < best.l.id)) best = r;
  }
  return best ? { row: best, more: count - 1 } : null;
}

/** Page batch P4, U3: the reason, and that the named load pays the truck at no rate up to its ceiling when so (handOn). */
function withNoPay(w: World, c: Company, t: Truck, reason: string): string {
  const h = handOn(w, c, t);
  return h && h.rate === null && h.row.profitBook < 0 ? `${reason} ${PENDING.sitNoRatePays}` : reason;
}

/** When the truck's driver's days off end (Staff.homeUntilDay, from today on), in words; null when none are set. */
function daysOffEnd(w: World, t: Truck): string | null {
  const d = t.driverId > 0 ? w.staff[t.driverId - 1] : undefined;
  const day = d?.homeUntilDay;
  if (day === null || day === undefined || day * w.cfg.time.gameMinutesPerDay <= w.t) return null;
  return whenAt(w, day * w.cfg.time.gameMinutesPerDay);
}

/**
 * A way out for a truck that has sat (the director's ruling 7 of 2026-12-08), one tap: the owner's own move on the named
 * load (Book now from its board row, with its profit and your pay; or the bid sheet), the one order change that would have
 * let the dispatcher take it (saved as the form saves, with its toast), or a run empty (its price, and the loads that pay
 * there: with the run counted by the run test, or as the ways out count them).
 */
export type SitWay =
  /**
   * Page batch P7, item 4: `facts`, the button's second line, the empty miles to the pickup and the sheet's cash (bookFacts).
   * Page batch P9, item 1: `label`, the button's name when the line above it names the load (the load ready later:
   * "Book now · 4.07/mi", as the truck card's Next load names its Book now); else satBook's.
   */
  | { kind: "book"; row: BoardRow; profitFd: number; payFd: number | null; facts: string | null; label?: string }
  /**
   * `rate`: the least rate that pays the truck, the sheet's first bid (handOn); null to open the sheet as the board does.
   * Page batch P7, item 6: `note`, the button's second line, where bids clear and the break-even, from the load's board row
   * (the sheet's own figures); null when the board holds no row for the load, and the button stays one line.
   */
  | { kind: "bid"; loadId: number; label: string; rate: number | null; note: string | null }
  /** `note`: the button's second line, that it changes the standing orders for every truck (page batch P1, B3). */
  | { kind: "order"; change: "region" | "floor" | "cheapOut" | "emptyMi"; orders: StandingOrder[]; label: string; done: string; note: string }
  /**
   * `note`: with a notice posted for another town, why the two differ (page batch P1, C3); null otherwise. Page batch P6,
   * A6: `label` the button's name ("Run empty to Charlotte, NC"), `facts` its miles, cost, arrival and loads there.
   */
  | { kind: "run"; exit: Exit; label: string; facts: string; note: string | null };

type FloorOrder = Extract<StandingOrder, { kind: "floor" }>;

/** Orders with one kind's order put in place of the old one (or added at the end). */
function withOrder(orders: readonly StandingOrder[], o: StandingOrder): StandingOrder[] {
  return orders.some((x) => x.kind === o.kind) ? orders.map((x) => (x.kind === o.kind ? o : x)) : [...orders, o];
}

/** The run's rounding for the empty miles a way out raises the owner's figure to (ruling 7: "rounded up to 50"). */
export const REACH_STEP_MI = 50;

/**
 * The toast after the empty miles are raised (page batch P1, B2): the owner's figure set and how far the truck looks now,
 * both read from dispatcherLimits.ts reachLimit on the new orders, and, when the two differ, how long the truck has had no
 * load (the reach widens with it).
 */
export function reachDone(w: World, c: Company, t: Truck, orders: StandingOrder[]): string {
  const lim = reachLimit(w, { ...c, orders }, t)!;
  // Page batch P2, G4: wider only when the limit now is past the figure set (reach.capMi can hold it there).
  const wider = lim.currentMi > lim.ownerMi + 0.5;
  return PENDING.sitReachDone(fdFull(lim.ownerMi), truckNumber(w, t), fdFull(lim.currentMi), wider ? hoursLabel(noLoadHours(w, t) ?? 0) : null);
}

/**
 * The ways out for the reason the truck sits (ruling 7), the same on the idle card from 24 h and the sat card at 48 h, at
 * most three, in the ruling's order: (a) the owner's own move on the named load, (b) the one order change, (c) the run.
 * Region: Book the load; widen the region to the smallest of the region choices (limitsui.ts regionChoices) that takes it in
 * (region.ts placeEndsInRegionAt, the truck's town to the delivery's). Margin: Book; the floor to break-even. Under break-even: Book; the cheap way out,
 * only unticked and with the load within cheapOutShare of break-even. Nothing in reach: the owner's empty miles raised to
 * reach the nearest load that pays from here (truckSits.ts nearestPayingLoad), rounded up to 50, within the form's limit.
 * Bids losing: the bid sheet for the named load. The run: the best hub by the run test (truckSits.ts bestRunFor) with its
 * miles, cost and count, else the first way out (exits.ts exitsFor), as the owner's own run. Book shows only for a load the
 * owner can book from the board now. Empty with the limits off.
 */
export function sitWays(w: World, c: Company, t: Truck): SitWay[] {
  if (!limitsShown(w)) return [];
  const memo = sitOf(w, t);
  if (memo.ways) return memo.ways;
  const why = memo.why;
  // Page batch P6, B1: the load the card names (the engine's first bid when it bids) and whether it bids, as sitFigure reads them.
  const named = namedLoad(w, c, t);
  const l = named && loadFor(w, c, named);
  const bids = bidding(w, c, t);
  const out: SitWay[] = [];
  const hand = handOn(w, c, t);
  const row = hand?.row;
  // (a) the owner's own move on the named load. Page batch P4, U3: never Book now at a loss: a bid where one at or under
  // the ceiling pays the truck, else no button for the load (sitFigure says it pays at no rate its shipper takes).
  const bidWay = (id: number, rate: number | null): SitWay => ({ kind: "bid", loadId: id, label: PENDING.sitBid(placeWithState(w, l!.originPlace), placeWithState(w, l!.destPlace)), rate, note: bidNote(w, c, t, id) });
  const bookWay = (r: BoardRow): SitWay => ({ kind: "book", row: r, profitFd: r.profitBook, payFd: rowYourPay(w, r), facts: bookFacts(w, c, t, r) });
  // Page batch P5, B1: with no limit in the way, Book now when the named load pays 0 or more there, else the bid sheet.
  // Page batch P6, A2: Book now only for a load the owner may book this minute (bookableNow: the board's grey and the
  // engine's own refusals).
  const book = row && row.profitBook >= 0 && bookableNow(w, c, t, row);
  if (l && bids) out.push(row && book ? bookWay(row) : bidWay(l.id, hand?.rate ?? namedFloor(w, c, t, l)));
  else if (row && book) out.push(bookWay(row));
  else if (row && hand!.rate !== null && bidMiss(w, c, t, row.l) === null) out.push(bidWay(row.l.id, hand!.rate));
  // Page batch P9, item 1: nothing to bid on at the round and a load it would take ready later: that load's Book now first,
  // above the run, when the owner may book it (laterNamed, the load the card's line names).
  if (!out.length) {
    const later = laterNamed(w, c, t);
    // Page batch P12, item 5: its button speaks in profit (and your pay, where the owner drives), as the card's other Book now.
    const pay = later?.book ? rowYourPay(w, later.row) : null;
    if (later?.book) out.push({ ...bookWay(later.row), label: PENDING.sitBookShort(profitSigned(later.row.profitBook), pay === null ? null : fdFull(pay)) });
  }
  // (b) the one order change.
  const floor = c.orders.find((o): o is FloorOrder => o.kind === "floor");
  if (bids) {
    // The dispatcher bids at the next round: no order change is the way out.
  } else if (firstLoadHold(w, t)) {
    // Page batch P92, item 1: the dispatcher waits for the owner's first load by hand, so no order change moves the truck
    // until then; the card's first button is the board (ui/SitsUI.tsx SitWays).
  } else if (l && why.limit === "region") {
    const r0 = regionRadiusMi(w, c);
    const r = r0 === null ? undefined : regionChoices(w).find((x) => (x === null || x > r0) && placeEndsInRegionAt(w, c, t.place, l.destPlace, x));
    if (r !== undefined) {
      const mi = r === null ? null : fdFull(r);
      out.push({ kind: "order", change: "region", orders: withOrder(c.orders, { kind: "region", radiusMi: r }), label: PENDING.sitWiden(mi, placeWithState(w, placeOfHub(c.homeHub))), done: PENDING.sitWidenDone(mi), note: PENDING.sitOrderNote });
    }
    // Page batch P24, item 1: a load held by the wait for it (WhySits.readyWaitPerMile) is offered the floor at break-even
    // only where its ceiling clears break-even plus the wait; the cheap way out likewise, with the wait added.
  } else if (l && why.limit === "margin" && floor && floor.breakEvenPlusPct > 0 && l.ceiling >= why.breakEven + (why.readyWaitPerMile ?? 0)) {
    out.push({ kind: "order", change: "floor", orders: withOrder(c.orders, { ...floor, breakEvenPlusPct: 0 }), label: PENDING.satFloor(PENDING.limitsMarginPlus(Math.round(floor.breakEvenPlusPct * 100))), done: PENDING.satFloorDone, note: PENDING.sitOrderNote });
  } else if (l && why.limit === "breakEven" && floor?.cheapOut !== true && backhaulShown(w)) {
    // Page batch P90: with dispatcher.backhaul on the tick is the backhaul rule's, offered where the best load ends in a
    // market where the truck would wait less (standingOrders.ts backhaulReading's savedDays).
    if ((backhaulReading(w, t, l)?.savedDays ?? 0) > 0) {
      const ticked: FloorOrder = floor ? { ...floor, cheapOut: true } : { kind: "floor", breakEvenPlusPct: 0, cheapOut: true };
      out.push({ kind: "order", change: "cheapOut", orders: withOrder(c.orders, ticked), label: HAUL.satCheapOut, done: HAUL.satCheapOutDone, note: PENDING.sitOrderNote });
    }
  } else if (l && why.limit === "breakEven" && floor?.cheapOut !== true && l.ceiling >= why.breakEven * (1 - w.cfg.dispatcher.limits.cheapOutShare) + (why.readyWaitPerMile ?? 0)) {
    const ticked: FloorOrder = floor ? { ...floor, cheapOut: true } : { kind: "floor", breakEvenPlusPct: 0, cheapOut: true };
    out.push({ kind: "order", change: "cheapOut", orders: withOrder(c.orders, ticked), label: PENDING.satCheapOut(fdFull(cheapOutLossFd(w, t)), fdFull(CHEAP_OUT_MILES)), done: PENDING.satCheapOutDone, note: PENDING.sitOrderNote });
  } else if (why.limit === "nothing") {
    const lim = reachLimit(w, c, t);
    const near = lim ? nearestPayingLoad(w, t) : null;
    const mi = near ? Math.ceil(near.emptyMi / REACH_STEP_MI) * REACH_STEP_MI : 0;
    if (lim && near && mi > lim.ownerMi && mi <= dhCapLimits(w)) {
      const orders = c.orders.map((o) => (o.kind === "bid" || o.kind === "bookNow" || o.kind === "contracts" ? { ...o, maxDeadheadMi: mi } : o));
      out.push({ kind: "order", change: "emptyMi", orders, label: PENDING.sitReach(fdFull(mi), fdFull(lim.ownerMi)), done: reachDone(w, c, t, orders), note: PENDING.sitOrderNote });
    }
  }
  // (c) the run. With a notice posted for another town, the button says why the two differ (it picks as before).
  // Page batch P28, item 4: the note compares the owner's run with the empty-run order's notice (its best run when posted);
  // the home rule's run home (a notice via "home") is not a best run, and beside it the note is not said.
  const posted = emptyRunShown(w) && !nextMoveHome(w, c, t) ? repositionNotice(w, t) : null;
  const differs = (hub: number): string | null => (posted && posted.hub !== hub ? PENDING.sitRunNotNotice(hubWithState(w, posted.hub)) : null);
  // Page batch P19, item 1: a run the owner makes now, so the truck's clocks as they stand (truckSits.ts sitsNow).
  const best = bestRunFor(w, t, undefined, sitsNow(w));
  if (best) {
    // Page batch P2: the run's figure and arrival as every run gives them (rolling.ts emptyRun: what it takes from cash).
    const r = emptyRun(w, t, t.hub, best.hub);
    // Page batch P6, A6: the name on the button, its facts on a second line set apart.
    out.push({ kind: "run", exit: { hub: best.hub, home: best.hub === c.homeHub, runFd: r.runFd, cash: r.cash, mi: r.mi, fd: r.fd, time: r.time, pays: best.payingLoads }, label: PENDING.sitRunName(hubWithState(w, best.hub)), facts: PENDING.sitRunFacts(r.mi, r.fd, best.payingLoads, runCounted(w), r.cash, r.time), note: differs(best.hub) });
  } else {
    const e = exitsFor(w, c, t)[0];
    if (e) out.push({ kind: "run", exit: e, label: PENDING.sitRunName(hubWithState(w, e.hub)), facts: PENDING.satRunFacts(e.mi, e.fd, e.pays, e.cash, e.time), note: differs(e.hub) });
  }
  memo.ways = out.slice(0, 3);
  return memo.ways;
}

// --- Page batch P9, item 2: a second tap on the idle card's ways out that commit the truck or spend cash ------------------

/**
 * The confirm open on a truck's ways out (ui/SitsUI.tsx SitWays): the truck, the way (wayKey) and the figures its button
 * showed when it was tapped (waySig). One at a time.
 */
export interface SitConfirm {
  truckId: number;
  key: string;
  sig: string;
  /** The truck's loads and the world's round when the row opened (jobOf): what bookedUnderLine reads it closed against. */
  job?: string;
  round?: number;
}

/** A truck's load and next load, as one string: a change while a row is open means it was booked meanwhile. */
export function jobOf(w: World, truckId: number): { job: string; round: number } | Record<string, never> {
  const t = truckId > 0 ? w.trucks[truckId - 1] : undefined;
  return t ? { job: `${t.loadId ?? ""}:${t.nextLoadId ?? ""}`, round: w.round } : {};
}

/**
 * A Book now's or a bid's row (key "…book:<id>" or "bid:…:<id>") that closed while it stood open, said in place of it: the
 * truck booked on another load meanwhile, not by the player's hand (`byHand`: the page's own record of the player's
 * bookings), or, for a bid, a round that cleared before it was placed. Null when the row closed for any other reason.
 * The engine has no action that holds the dispatcher off one truck, so it can book under an open row.
 */
export function bookedUnderLine(w: World, open: SitConfirm, load: TapAsk["load"], byHand: (loadId: number) => boolean): string | null {
  if (open.job === undefined || open.round === undefined || !load) return null;
  const t = w.trucks[open.truckId - 1];
  if (!t) return null;
  const bid = /^bid:/.test(open.key);
  // A load on the truck now that was on it neither as its load nor as its next when the row opened.
  const had = new Set(open.job.split(":"));
  const now = [t.nextLoadId, t.loadId].find((id): id is number => id !== undefined && id !== null && !had.has(String(id))) ?? null;
  const at = w.round !== open.round ? roundHH(w, roundT(w, w.round)) : null;
  if (now !== null) {
    const l = w.loads.get(now);
    if (now === load.id || byHand(now) || !l) return null;
    return BIDRAIL.bookedUnder(`${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`, at, load.lane, bid);
  }
  return bid && at !== null && w.loads.get(load.id)?.status === "open" ? BIDRAIL.roundUnder(at, load.lane) : null;
}

/** Whether a way out books a load or runs the truck empty (to another town or home): these take a second tap. */
export const wayCommits = (x: SitWay): boolean => x.kind === "book" || x.kind === "run";

/** A way out's key on the card: the kind and the load or town it is for. */
export const wayKey = (x: SitWay): string => (x.kind === "book" ? `book:${x.row.l.id}` : x.kind === "run" ? `run:${x.exit.hub}` : x.kind === "bid" ? `bid:${x.loadId}` : `order:${x.change}`);

/**
 * The figures a way's button shows, and the round: a confirm opened against them goes back to the first step when any of
 * them moves (a round passes, the run's cost, the load's profit or its cash), so nothing is confirmed against an old figure.
 */
export function waySig(w: World, x: SitWay): string {
  const figs = x.kind === "book" ? [x.row.l.bookNow.toFixed(2), profitSigned(x.profitFd), x.payFd === null ? "" : fdFull(x.payFd), x.facts ?? "", x.label ?? ""] : x.kind === "run" ? [x.label, x.facts, x.note ?? "", x.exit.mi, x.exit.fd] : [];
  return [w.round, wayKey(x), ...figs].join("|");
}

/**
 * A tap on a way's button: a way that commits opens its confirm in its place (any other confirm closes), and does nothing
 * else; any other way (Bid by hand, an order change) closes an open confirm and goes at once (`go`).
 */
export function tapWay(w: World, t: Truck, x: SitWay): { open: SitConfirm | null; go: boolean } {
  return wayCommits(x) ? { open: { truckId: t.id, key: wayKey(x), sig: waySig(w, x), ...jobOf(w, t.id) }, go: false } : { open: null, go: true };
}

/** The confirm row's words for a way that commits: the question with the button's own figures, and its action's name. */
export function confirmWords(w: World, x: SitWay, t: Truck | null = null): { ask: string; go: string } | null {
  // Page batch P11, item 1: the empty miles to the pickup beside the profit, and the town a run goes to, as every such row says them.
  // Page batch P12, items 1 and 5: the one Book now question (bookAsk), with the truck's wait for a load ready later.
  if (x.kind === "book") return { ask: bookAsk(w, { ...x.row, profitBook: x.profitFd }, t), go: bookGo(w, t) };
  if (x.kind === "run") return { ask: PENDING.sitConfirmRun(x.exit.mi, x.exit.fd, x.exit.cash, x.exit.home, x.exit.home ? null : hubWithState(w, x.exit.hub)), go: x.exit.home ? PENDING.sitConfirmHomeGo : PENDING.sitConfirmRunGo };
  return null;
}

/**
 * The confirm that stands now, with its way and words: null when none is open, it was opened on another truck, its way is
 * gone from the card, or a figure its button showed has moved since (waySig), so the row is back at the first step.
 */
export function confirmOf(w: World, t: Truck, ways: readonly SitWay[], open: SitConfirm | null): { way: SitWay; ask: string; go: string } | null {
  if (!open || open.truckId !== t.id) return null;
  const x = ways.find((y) => wayKey(y) === open.key);
  if (!x || waySig(w, x) !== open.sig) return null;
  const words = confirmWords(w, x, t);
  return words ? { way: x, ...words } : null;
}

/** Whether a confirm is one of the idle card's ways out (wayKey's kinds), not a home button's or What now?'s. */
export const isWayKey = (key: string): boolean => /^(book|run|bid|order):/.test(key);

// --- Page batch P10, item 1: the truck card's own home buttons take the same second tap ---------------------------------

/**
 * A button that takes P9's second tap, outside the idle card's ways: its key on the truck, the figures it showed when it was
 * tapped (`sig`: a confirm opened against them goes back to the first step when any moves) and the row's words.
 */
export interface TapAsk {
  key: string;
  sig: string;
  ask: string;
  go: string;
  /** Page batch P28, item 1: a Book now's or a bid's load and its lane, so a row whose load leaves the board says so. */
  load?: { id: number; lane: string };
}

/**
 * Page batch P28, item 1: the words for a load the player was booking or bidding on that is no longer open on the board
 * (another carrier booked it, or it closed): copy-pending.ts loadGone with its lane. Null while it is open or once
 * `companyId` holds it.
 */
export function loadGoneLine(w: World, id: number, lane: string | null, companyId: number, asked = true): string | null {
  const l = w.loads.get(id);
  // Open still, or booked by this company (the row's own booking, or the dispatcher's): not gone.
  if (l && (l.status === "open" || l.carrierId === companyId)) return null;
  return PENDING.loadGone(lane ?? (l ? `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}` : null), asked);
}

/**
 * The truck card's home buttons that start an empty run home on one tap, or take the truck off work for days:
 * `work`, "Run home now, then keep working" on an idle truck (reposition_truck home); `days`, "Run home now for N days off" on an idle
 * truck, and What now?'s home-due "Send home" (send_home: home empty, then days off); `nowWork` and `nowDays`, "Send home
 * now …" on a truck running empty, which turns it for home from the nearest town (send_home under labor.turnWhileEmpty).
 * Its after-this-load buttons queue the trip and costs nothing now, so it has none.
 */
export type HomeWhich = "work" | "days" | "nowWork" | "nowDays";

/** The days off a driver's home time gives (labor.ts startHomeTime: the home-time order's, else fatigue.resetDays). */
export function homeDaysOf(w: World, c: Company): number {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  return hm?.restDays ?? w.cfg.fatigue.resetDays;
}

/**
 * A home button's confirm (page batch P10, item 1): the run home as every run gives it (rolling.ts emptyRun, the price the
 * button's own line shows; for a truck running empty, the run from the town it turns at, as the engine turns it), and for
 * home time its days off. The figures in `sig` are the round, the truck's status and town, and the run's miles and cash;
 * on a truck running empty they move with every mile, so its `sig` keeps the round, its status and where it runs, and the
 * row gives the run as it stands at each draw.
 */
export function homeTap(w: World, c: Company, t: Truck, which: HomeWhich, days: number): TapAsk {
  const r = emptyRun(w, t, t.hub, c.homeHub);
  const work = which === "work" || which === "nowWork";
  const moving = which === "nowWork" || which === "nowDays";
  const figs = moving ? [t.targetHub ?? ""] : [t.hub, r.mi, r.fd, r.cash];
  // Page batch P13, item 3: home time's days off end no sooner than the run home's arrival (now, where the page has none)
  // and the days off after it; past the week's close, the minimum still due.
  const due = which === "days" ? homeMinimumDue(w, t, (r.arriveT ?? w.t) + days * w.cfg.time.gameMinutesPerDay) : null;
  return {
    key: `home:${which}`,
    sig: [w.round, t.status, ...figs, work ? "" : days, due ?? ""].join("|"),
    ask: work ? PENDING.sitConfirmRun(r.mi, r.fd, r.cash, true) : PENDING.homeConfirmDays(r.mi, r.fd, r.cash, days, due),
    go: work ? PENDING.sitConfirmHomeGo : PENDING.homeConfirmDaysGo,
  };
}

/** The ways-out list's run home (ui/WaysOut.tsx, "Run home now, then keep working"): its confirm, from the row's own figures. */
export function exitHomeTap(w: World, e: Exit): TapAsk {
  return { key: `home:exit:${e.hub}`, sig: [w.round, e.hub, e.mi, e.fd, e.cash].join("|"), ask: PENDING.sitConfirmRun(e.mi, e.fd, e.cash, true), go: PENDING.sitConfirmHomeGo };
}

// --- Page batch P11, item 1: every other button that commits the truck or spends cash takes the same second tap ------------

/**
 * A Next load card's Book now (ui/LimitsUI.tsx NextLoadCard): the card's own lane, empty miles to the pickup and profit at
 * Book now (the board row's, as the card draws them). The rate, the profit and the miles are in `sig`.
 */
// Page batch P12, item 1: the load sheet's Book now (Board.tsx, and the laptop table's, Loads.tsx) takes the same row from this
// builder, `where` keeping each button's row its own; the question is bookAsk's, with the truck's wait when `t` is given. The
// red sentence and your pay are in `sig` too, so a figure that moves takes the row back to its first step.
export function nextBookTap(w: World, row: BookRow, t: Truck | null = null, where: "next" | "sheet" | "table" = "next"): TapAsk {
  const l = row.l;
  const ask = bookAsk(w, row, t);
  return {
    key: `${where}:book:${l.id}`,
    sig: [w.round, l.id, l.bookNow.toFixed(2), profitSigned(row.profitBook), fdFull(row.dh), ask, t ? (jobOf(w, t.id).job ?? "") : ""].join("|"),
    ask,
    go: bookGo(w, t),
    load: { id: l.id, lane: `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}` },
  };
}

/**
 * The job a trip home queued "after this run" follows (trips.ts setIdle): the load booked ahead when there is one (it goes
 * first), else the load in hand; null for a truck running empty with neither. `lane`: its lane by its towns' names; `end`
 * and `mi`: the town it ends at and the engine's own leg miles from there to the home hub's town (world.ts placeLegMiles,
 * the miles trips.ts startEmptyRun gives the run), null when it ends at the home hub (no run) or no load is named.
 */
/**
 * Page batch P13, item 6: the run home a queued "after this run" trip makes from the job's end, by the estimate the idle
 * row's run uses (trips.ts emptyRunCost, through rolling.ts emptyRun's choice of figure: what leaves cash with the limits
 * on, else the run's cost), for the truck as it will stand at the job's end town (a copy placed there, idle; the world is
 * not touched). The job is queuedJob's: the load booked ahead, else the one in hand. `mi` is the engine's leg miles from that
 * town to home (queuedJob's figure). Null with no job named, or one that ends at the home hub (no run).
 */
export function afterRunHome(w: World, c: Company, t: Truck): { mi: string; fd: string; cash: boolean } | null {
  const id = t.nextLoadId ?? t.loadId ?? undefined;
  const l = id === undefined ? undefined : w.loads.get(id);
  if (!l || l.dest === c.homeHub) return null;
  const at: Truck = { ...t, hub: l.dest, place: l.destPlace, status: "idle" };
  const r = emptyRunCost(w, at, l.dest, c.homeHub);
  const cash = w.cfg.dispatcher.limits.enabled;
  return { mi: fdFull(r.mi), fd: Math.round(cash ? r.cashFd : r.costFd).toLocaleString("en-US"), cash };
}

export function queuedJob(w: World, c: Company, t: Truck): { lane: string | null; end: string | null; mi: string | null } {
  const id = t.nextLoadId ?? t.loadId ?? undefined;
  const l = id === undefined ? undefined : w.loads.get(id);
  if (!l) return { lane: null, end: null, mi: null };
  // Page batch P17, item 9: the lane with states, as the board gave it; the end town (`end`) stays as its line names it.
  const lane = `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}`;
  if (l.dest === c.homeHub) return { lane, end: null, mi: null };
  return { lane, end: w.net.places[l.destPlace]!.name, mi: fdFull(placeLegMiles(w, l.destPlace, placeOfHub(c.homeHub))) };
}

/**
 * The truck card's two after-this-load buttons ("Run home after this load, then keep working", "Head home after this load for N days off") (ui/panels/Fleet.tsx SendHomeActions) and Needs you's "Send home
 * when idle" (logic.tsx needsInView), which queue the trip home for after the job (send_home on a truck at work):
 * `work`, back to work (Truck.homeAfter), with the miles home when one job is named; `days`, home time (the drivers'
 * wantsHome), with the queued line's rule and the days off. Neither can be called off (no action clears either). `sig`: the
 * round, the truck's status, the job in hand and the one booked ahead, and the days.
 */
export function afterHomeTap(w: World, c: Company, t: Truck, which: "work" | "days", days: number): TapAsk {
  const job = queuedJob(w, c, t);
  const hw = w.cfg.fatigue.homeward;
  // Page batch P13, item 6: the run home's cost from the job's end, by the idle row's estimate (afterRunHome).
  // Page batch P14, item 7: Home time's row gives the same run home, the figures of the Send home row beside it.
  const run = afterRunHome(w, c, t);
  // Page batch P13, item 3: the days off end no sooner than the job in hand (windows.ts freeOf) and the days after it.
  const due = which === "days" ? homeMinimumDue(w, t, freeOf(w, t).run.t + days * w.cfg.time.gameMinutesPerDay) : null;
  return {
    key: `home:after:${which}`,
    sig: [w.round, t.status, t.loadId ?? "", t.nextLoadId ?? "", job.mi ?? "", run?.fd ?? "", due ?? "", which === "work" ? "" : days].join("|"),
    ask: which === "work" ? PENDING.afterHomeConfirm(job.end, job.mi, run?.fd ?? null, run?.cash ?? false, t.loadId !== null) : PENDING.afterDaysConfirm(hw.deadheadWithinMi.toLocaleString("en-US"), hw.deadheadAfterRounds / w.cfg.time.boardRoundHours.length, days, due, job.end && job.mi && run ? PENDING.afterDaysRun(job.end, job.mi, run.fd, run.cash) : null, t.loadId !== null, homeCallOffOn(w, c)),
    go: which === "work" ? PENDING.sitConfirmHomeGo : PENDING.afterDaysConfirmGo,
  };
}

/**
 * Page batch P20, item 10 (the player's change 9): a hand bid asks first, in the confirm row's form: the rate, the lane, the
 * round it clears at (logic.ts nextRoundHour, the hour the toast gives), that it can be withdrawn until then, and what a win
 * does. `where`: the Next load card's Bid ("card"), the load sheet's ("sheet") or, page batch P21, the loads table's
 * ("table", ui/panels/Loads.tsx), each its own row.
 */
export function handBidTap(w: World, l: Load, t: Truck, rate: number, where: "card" | "sheet" | "table"): TapAsk {
  const hh = nextRoundHourOf(w);
  // Page batch P28, item 1: where a win cuts the owner's days off, the row says what it does to them, and its action so.
  const cut = cutDaysOffWords(w, t, l, true);
  const ask = PENDING.handBidAsk(rate.toFixed(2), placeWithState(w, l.originPlace), placeWithState(w, l.destPlace), hh);
  return {
    key: `bid:${where}:${l.id}`,
    // The truck's loads, not its status (loading, then loaded, closed the row with no word): a load booked for it meanwhile
    // closes the row, which says so in its place (bookedUnderLine).
    sig: [w.round, rate.toFixed(2), jobOf(w, t.id).job ?? "", w.manualBids.get(t.id)?.loadId ?? "", cut ?? ""].join("|"),
    ask: cut ? `${ask} ${cut}` : ask,
    go: cut ? PENDING.cutDaysOffBidGo : PENDING.handBidGo,
    load: { id: l.id, lane: `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}` },
  };
}
/** The next round's hour, "18:00" (limitsui.ts roundHH of the next round's minute: the round the bids clear at). */
const nextRoundHourOf = (w: World): string => roundHH(w, roundT(w, w.round + 1));

/**
 * Return lease (the truck card's, and What now?'s lease answer): what actions.ts return_lease does (capacity.ts returnLease,
 * world.ts detachTruck), with its figures: the crew unseated and kept, the lease deposit back to cash, an owned trailer on
 * it leaving the books with it (assets on).
 */
export function returnLeaseTap(w: World, t: Truck): TapAsk {
  const seat = [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
  const crew = seat.length === 0 ? null : seat.some((s) => s.owner) ? "you" : seat.map((s) => s.name).join(" and ");
  const deposit = t.depositFd > 0.5 ? fdFull(t.depositFd) : null;
  const tr = w.cfg.assets.enabled ? hookedTrailer(w, t) : null;
  const trailer = tr !== null && tr.lease === "owned";
  return {
    key: "lease:return",
    sig: [w.round, t.status, t.driverId, t.coDriverId, deposit ?? "", trailer].join("|"),
    ask: PENDING.returnLeaseConfirm(truckNumber(w, t), crew, deposit, trailer),
    go: PENDING.returnLeaseGo,
  };
}

/**
 * Page batch P13, item 11: while the engine refuses a second lease's return for its minimum term (capacity.ts returnLease:
 * "inside the minimum lease term" while the days since Truck.leasedDay are under freeEntry.leases.minTermDays, unless the
 * company is being wound up), the line in Return lease's place: the day it opens, in the page's weekday form, and the
 * term. Null once it opens, for a truck the button is not for (not a second lease), or a company being wound up.
 */
export function returnLeaseOpens(w: World, t: Truck): string | null {
  const c = w.companies[t.companyId - 1];
  if (t.lease !== "lessor" || !c || c.liquidatingSince !== null) return null;
  const term = w.cfg.freeEntry.leases.minTermDays;
  const opens = (t.leasedDay ?? 0) + term;
  if (dayOf(w.t, w.cfg) >= opens) return null;
  return PENDING.returnLeaseOpens(weekdayDate(opens), term);
}

/** Fix N defects (the truck card, Needs you): the button's own count and price, from cash. */
export function fixTap(w: World, t: Truck): TapAsk {
  const fd = fdFull(t.defects * w.cfg.safety.maintenance.fixFdPerDefect);
  return { key: "fix", sig: [w.round, t.defects, fd].join("|"), ask: PENDING.fixConfirm(t.defects, fd), go: PENDING.fixGo };
}

/** Send (driver) from (town) on a truck with no driver (labor.busToTruck): the ride's own figures (busui.ts rideWords). */
export function riderTap(w: World, s: { id: number; name: string; owner?: boolean }, ride: { from: string; time: string; fare: string }): TapAsk {
  return { key: `rider:${s.id}`, sig: [w.round, s.id, ride.from, ride.time, ride.fare].join("|"), ask: PENDING.riderConfirm(s.owner ? null : s.name, ride.from, ride.time, ride.fare), go: PENDING.riderGo };
}

/**
 * An empty run to a town by the owner's hand, outside the idle card's ways (the truck card's Send to …, the ways-out list's
 * runs, What now?'s): the run's own figures (rolling.ts emptyRun, as its button shows them), the town named. Its action is
 * the button's old press, which still shows R6's card over guard.confirmShareOfCash of cash.
 */
export function runTap(w: World, run: { hub: number; mi: string; fd: string; cash: boolean; pays?: number | null }, where: "send" | "exit" | "now" | "why" = "send"): TapAsk {
  // `where`: the button's place (the truck card's Send to, the ways-out list, What now?, the idle reason's own run with the
  // limits off, logic.tsx), so two on the page at once never open together.
  // Page batch P13, item 9: `pays`, the loads that would pay this truck there as the button's list counts them (exits.ts
  // paysFrom); at 0 the row says that nothing there pays it today. Null or absent (no true count): as before.
  const ask = PENDING.sitConfirmRun(run.mi, run.fd, run.cash, false, hubWithState(w, run.hub));
  const none = run.pays === 0;
  return { key: `${where}:${run.hub}`, sig: [w.round, run.hub, run.mi, run.fd, run.cash, none].join("|"), ask: none ? `${ask}. ${PENDING.runNothingPays}` : ask, go: PENDING.sitConfirmRunGo };
}

/**
 * Rent (the truck card's trailer rental, assets on): the trailer picked (`type`, its name `name`), its week from cash
 * (trailers.ts billRentals: assets.rental.weeklyFd) and the minimum term the toast names (assets.rental.minWeeks).
 */
export function rentTap(w: World, type: Equipment, name: string): TapAsk {
  const fd = fdFull(w.cfg.assets.rental.weeklyFd[type]);
  return { key: `rent:${type}`, sig: [w.round, type, fd].join("|"), ask: PENDING.rentConfirm(name, fd, w.cfg.assets.rental.minWeeks), go: PENDING.rentGo };
}

/** Needs you's Accept on a contract tender: it books the load for the truck named. */
export function tenderTap(w: World, t: Truck, l: Load): TapAsk {
  return { key: `tender:${l.id}`, sig: [w.round, l.id].join("|"), ask: PENDING.tenderConfirm(truckNumber(w, t), w.net.places[l.originPlace]!.name, w.net.places[l.destPlace]!.name), go: PENDING.tenderGo };
}

/**
 * "Return to its owner" (ui/panels/Yard.tsx TruckAssetActions, a truck leased in from another player): what actions.ts
 * return_lease does for it (playerLeases.ts endPlayerLease): inside the lease's minimum term the weeks left are billed to
 * the owner from cash (`owed`, whole weeks at the weekly price), the crew is unseated (it stays with the company), the
 * truck goes back to its owner's fleet.
 */
export function ownerReturnTap(w: World, t: Truck): TapAsk {
  const seat = [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
  const crew = seat.length === 0 ? null : seat.some((s) => s.owner) ? "you" : seat.map((s) => s.name).join(" and ");
  const today = dayOf(w.t, w.cfg);
  // Page batch P30, item 4: for a person's company (assets.playerLeases.cashBacked) the row says what the company holds
  // and the day it goes back free (leaseui.ts leaseBackCost).
  const back = leaseBackCost(w, w.companies[t.companyId - 1]!, t);
  if (back) {
    const v = leaseBackWords(back);
    return { key: "lease:owner", sig: [w.round, t.status, t.driverId, t.coDriverId, v.owed, v.holds].join("|"), ask: PENDING.ownerReturnConfirmHeld(truckNumber(w, t), crew, v.owed, v.holds, v.free), go: PENDING.ownerReturnGo };
  }
  const owedFd = leaseTermLeftFd(t, today);
  const owed = owedFd > 0.5 ? fdFull(owedFd) : null;
  return { key: "lease:owner", sig: [w.round, t.status, t.driverId, t.coDriverId, owed ?? ""].join("|"), ask: PENDING.ownerReturnConfirm(truckNumber(w, t), crew, owed), go: PENDING.ownerReturnGo };
}

/** A yard trailer's Refurbish (ui/panels/Yard.tsx YardCard): its price from cash (assets.trailer.refurbFd) and its day in the shop. */
export function refurbTap(w: World, tr: { id: number; type: Equipment }): TapAsk {
  const fd = fdFull(w.cfg.assets.trailer.refurbFd[tr.type]);
  return { key: `refurb:${tr.id}`, sig: [w.round, tr.id, fd].join("|"), ask: PENDING.refurbConfirm(TRAILER_NAME[tr.type], fd), go: PENDING.refurbGo };
}

/** A tap on such a button: its confirm, in place of any other (one at a time); nothing else. */
/**
 * Page batch P14, item 6: Julia's "Turn it on" for the reposition order (ui/OrderOffers.tsx), its second tap. What it switches
 * on (game.ts DEFAULT_ORDERS' reposition order: after `rounds` idle rounds, a hub within `mi` hub miles; with repositionPays
 * on for the company, board.ts orderTarget: only a hub where a load pays with the run counted, and only a run whose cash is
 * within emptyRun.cashShare of the company's cash, truckSits.ts payingMoves.fails), what a run costs (the truck's best run
 * now, bestRunFor within the order's miles, else a mile of an empty run from the truck's town to the nearest other market by road:
 * trips.ts emptyRunCost, its cash where the limits are on, as rolling.ts emptyRun reads it), and where to switch it off.
 * `t`, the truck that stood where nothing paid (or the company's first); `rounds` and `mi`, the order's own.
 */
export function offerRunTap(w: World, c: Company, t: Truck | null, rounds: number, mi: number): TapAsk {
  const pays = repositionPaysOn(w, c);
  const share = pays ? cashShareWords(w) : null;
  const cash = w.cfg.dispatcher.limits.enabled;
  let cost: string | null = null;
  if (t) {
    const best = pays && t.status === "idle" ? bestRunFor(w, t, mi, sitsNow(w)) : null;
    const fd = best ? (cash ? best.cashFd : best.costFd) : 0;
    if (best && best.emptyMi >= 1) cost = PENDING.offerRunNow(truckNumber(w, t), placeWithState(w, placeOfHub(best.hub)), fdFull(Math.round(best.emptyMi)), fdFull(Math.round(fd)), (fd / best.emptyMi).toFixed(2), cash);
    else {
      // The nearest other market by road from the town the truck stands in (placeLegMiles), never through the hubs' own miles.
      let near = -1;
      let nearMi = Infinity;
      for (let j = 0; j < w.net.hubs.length; j++) {
        if (j === t.hub) continue;
        const d = placeLegMiles(w, t.place, placeOfHub(j));
        if (d < nearMi) (near = j), (nearMi = d);
      }
      const r = near >= 0 ? emptyRunCost(w, t, t.hub, near) : null;
      if (r && r.mi >= 1) cost = PENDING.offerRunMile(((cash ? r.cashFd : r.costFd) / r.mi).toFixed(2), cash);
    }
  }
  const ask = PENDING.offerRunAsk(rounds, fdFull(mi), pays, share, cost);
  return { key: "offer:reposition", sig: ask, ask, go: PENDING.offerYes };
}

export const tapAsk = (t: { id: number }, x: TapAsk): SitConfirm => ({ truckId: t.id, key: x.key, sig: x.sig });

/** Whether the confirm open is this button's, on this truck, against the figures it shows now. */
export const askStands = (open: SitConfirm | null, t: { id: number }, x: TapAsk): boolean => open !== null && open.truckId === t.id && open.key === x.key && open.sig === x.sig;

/**
 * Page batch P6, B3: Today's line for the engine's GameEvent "leaseMinimum" (capacity.ts chargeMinimumRent: a week closed
 * with the truck's lease minimum unmet): the shortfall taken to the lessor, and whether any load's share paid toward it;
 * the truck named when the company runs more than one.
 */
export function leaseMinimumLine(w: World, e: { truckId: number; minimumFd: number; paidFd: number; takenFd: number; companyId: number }): string {
  const t = w.trucks[e.truckId - 1];
  const many = (w.trucksByCompany.get(e.companyId)?.filter((x) => x.status !== "retired").length ?? 0) > 1;
  // Page batch P16, item 5: the part the loads paid as the minimum less what cash paid, in the whole figures shown.
  // Page batch P20, item 10: in the ledger's cents first (ledger.ts ledgerFd), the figure the chip and the month give.
  // Page batch P22, item 3: the minimum and the unpaid part (what the close took: takenFd, the minimum less paidFd) from the
  // ledger's cents, the paid part their difference (ledger.ts minimumWhole).
  const x = minimumWhole(e.minimumFd, e.paidFd);
  return PENDING.todayLeaseMinimum(fdFull(x.unpaid), fdFull(x.min), e.paidFd >= 0.5 ? fdFull(x.paid) : null, whenAt(w, w.t), many && t ? truckNumber(w, t) : null);
}

/**
 * Page batch P16, item 5: Today's lines on the day a lease week closes (capacity.ts chargeMinimumRent at the first minute of
 * days 7, 14, ...: rentWeekOfT's weeks), for each of the company's trucks billed a minimum then (economics.ts
 * weeklyMinimumRentFd over 0, not retired, on the books before the close) that the books saw no charge for at that minute
 * (books.ts rentChargedAt): the week's lessor shares met its minimum and cash paid nothing. A truck charged has the engine's
 * own line (the GameEvent leaseMinimum, leaseMinimumLine). Empty on any other day, or with leases off.
 */
export function leasePaidLines(w: World, c: Company): string[] {
  const dayMin = w.cfg.time.gameMinutesPerDay;
  const day = dayOf(w.t, w.cfg);
  const closeT = day * dayMin;
  // The books must have been reading the ledger at the close (books.ts booksSawT), or no charge seen says nothing.
  if (!w.cfg.freeEntry.leases.enabled || day === 0 || day % 7 !== 0 || c.createdDay >= day || !booksSawT(w, closeT)) return [];
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const out: string[] = [];
  for (const t of trucks) {
    const min = weeklyMinimumRentFd(w.cfg, t);
    if (!(min > 0) || (t.lease === "lessor" && (t.leasedDay ?? 0) >= day) || rentChargedAt(w, c, t.id, closeT) !== null) continue;
    out.push(PENDING.todayLeasePaid(fdFull(Math.round(ledgerFd(min))), trucks.length > 1 ? truckNumber(w, t) : null));
  }
  return out;
}

/**
 * Page batch P16, item 5: Money's lease minimum this week, from the truck cards' own figures (engine weekRent per truck: its
 * minimum and what the lessor's shares paid of it, in whole FD, the paid capped at the minimum, as leaseLine says "met"):
 * the sum of the minimums, the sum paid, and whether every truck's is met. Null with none billed.
 */
export function leaseWeekPaid(w: World, c: Company): { minFd: number; paidFd: number; all: boolean } | null {
  let minFd = 0;
  let paidFd = 0;
  let all = true;
  for (const t of w.trucksByCompany.get(c.id) ?? []) {
    const r = weekRent(w, t);
    if (!r) continue;
    // Page batch P22, item 3: each truck's as its card gives it (ledger.ts minimumWhole).
    const { min, paid } = minimumWhole(r.minimumFd, r.paidFd);
    minFd += min;
    paidFd += paid;
    if (paid < min) all = false;
  }
  return minFd > 0 ? { minFd, paidFd, all } : null;
}

/** The sat card's minimum line: how much of the week's minimum the loads have paid, capped (null for a truck it doesn't bill). */
export function satRentLine(w: World, t: Truck): string | null {
  const r = weekRent(w, t);
  if (!r) return null;
  // Page batch P12, item 10: while part is unpaid, when the rest leaves cash.
  const paid = minimumPaid(r);
  // Page batch P13, item 3: and that the lessor's share of each load pays it.
  return PENDING.satRent(paid, fdFull(Math.round(ledgerFd(r.minimumFd))), paid === null ? null : weekClosesAt(w), pct(w.cfg.costs.npcLeaseShareOfGross));
}

/**
 * Page batch P6, A6: on the idle card (and the sat card) from a day with no load, whose move an empty run is: with the
 * empty-run rule on (dispatcher.limits.repositionPays: the dispatcher's own stuck run is off) and the dispatcher bidding
 * with no reposition order, the dispatcher never moves the truck empty, so the run is the owner's call. Null otherwise.
 */
// Page batch P28, item 4: not where the truck's next move is its run home (limitsui.ts nextMoveHome): the line speaks for the
// empty-run order, which never moves the truck to find a load; the home rule's run home is another rule, said on its own line.
export function runYoursLine(w: World, c: Company, t: Truck): string | null {
  if (!emptyRunShown(w) || t.status !== "idle" || !bidsNow(w, c) || c.orders.some((o) => o.kind === "reposition") || nextMoveHome(w, c, t)) return null;
  const h = noLoadHours(w, t);
  return h !== null && h >= SIT_FIGURE_HOURS ? PENDING.sitRunYours : null;
}

/** The sat card's reach line, with reach on: how far the dispatcher looks now. */
export function satLooksLine(w: World, c: Company, t: Truck): string | null {
  const lim = reachShown(w) ? reachLimit(w, c, t) : null;
  return lim ? PENDING.satLooks(fdFull(lim.currentMi)) : null;
}

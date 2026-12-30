import type { Equipment, TractorTier } from "@lanes/config";
import {
  activeLoanOn,
  availableSupplyFor,
  bestSource,
  cashWith,
  dealerPrice,
  financeBlock,
  lentOnFd,
  listPrice,
  loanLandsFd,
  ordersOf,
  ownsTruck,
  peekDiscount,
  postedFd,
  scaleDiscount,
  collateralOf,
  lotSpec,
  NEW_TRUCK,
  type Collateral,
  listingBlock,
  lotPrice,
  npcDealerDays,
  npcDealerMult,
  companyAccount,
  financedBase,
  financedCashNeed,
  salesTaxOn,
  borrowLender,
  lendNowFd,
  contractOn,
  depositCredit,
  leaseDepositFd,
  exitAccount,
  factoringLog,
  factoringRate,
  factoringRateFor,
  fuelPrice,
  openPurchaseLoans,
  purchaseTerms,
  reserveHeldFd,
  stakeAccount,
  trailerValue,
  tripCost,
  truckValue,
  type Company,
  type Listing,
  type Loan,
  type PurchaseLoan,
  type Truck,
  type TruckSpec,
  type World,
} from "@lanes/engine";
import { newEquipmentTaxLive, newEquipmentTaxOn, newPartsOf, sourceParts, stockParts, type Action, type NewEquipmentTax, type NewParts, type Source } from "@lanes/engine";
import { fd, fdFull, pct, shortDate } from "./format.js";
import { HELD_BESIDE } from "./copy-cockpit.js";

/**
 * Finance's figures (specs/finance.md), read from the rules without touching the world. The month of running one truck
 * is the client's arithmetic on the engine's own cost rules until the economy's helper lands (the spec's question 1).
 */

/** UX's proposed `ui.finance.milesPerMonth`: a month's driving for one truck. A client constant until the economy signs it off. */
export const MILES_PER_MONTH = 12_000;
/**
 * Page batch P85a, item 7: the miles a week a driver's shown weekly pay is worked from (a month's MILES_PER_MONTH over the
 * month's weeks), said beside it, so it doesn't read against severance and the sign-on bonus, which the engine works from
 * labor.hiring.milesPerWeek (labor.ts severance, signOnBonus).
 */
export const driverWeekMiles = (cfg: { time: { daysPerMonth: number } }): number => Math.round((MILES_PER_MONTH * 7) / cfg.time.daysPerMonth);
/** The share of those miles driven loaded (the rest empty to the next pickup), for the same arithmetic. */
const LOADED_SHARE = 0.85;

/** Does the company own a truck yet (state B), or is it still on the lessor's (state A)? */
export const ownsATruck = (w: World, c: Company): boolean => (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned" && t.status !== "retired");

/**
 * About a month of running one owned Workhorse with a dry van: fuel, the driver's pay, maintenance, insurance and the
 * expected repairs over MILES_PER_MONTH, plus a month of a purchase loan's first payments on a new one, at the Dealer's
 * price today and this company's terms: the loan the Dealer's sheet shows (buyPlan), so the two figures are one. Help,
 * Finance and More all read it, in whole FD.
 */
export function monthOfCosts(w: World, c: Company): number {
  const truck: TruckSpec = { tier: "workhorse", trailer: "van", lease: "owned", odometer: 0, milesSinceRebuild: 0 };
  const loaded = MILES_PER_MONTH * LOADED_SHARE;
  const run = tripCost(w.cfg, truck, fuelPrice(w), MILES_PER_MONTH, loaded);
  const running = run.fuel + run.wages + run.maintenance + run.insurance;
  const k = w.cfg.equipmentFinance.purchase;
  const src = rigSource(w, c, "rig", "workhorse", "van");
  const plan = k.enabled ? buyPlan(w, c, src.price, false, NEW_TRUCK, sourceParts(w, c.id, src, "rig", "workhorse", "van"), saleOf(w, src, "rig", "workhorse", "van")) : null;
  const weeks = w.cfg.time.daysPerMonth / 7;
  return running + (plan?.loan ? plan.loan.weekly * weeks : 0);
}

/** The lease deposit that counts toward the first truck. */
export const leaseDeposit = (w: World, c: Company): number => depositCredit(w, c);

/**
 * Page batch P92, item 2: what is held toward the company's leased truck so far (solvency.ts leaseDepositFd: the deposit its
 * NPC-leased truck holds), and the most the lease holds (that truck's Truck.depositDueFd), null where it sets none. Null
 * while what is held rounds to no whole FD. The cash beside it is the ledger's balance alone (ui/TopBar.tsx, ui/panels/Money.tsx).
 */
export function heldTowardTruck(w: World, c: Company): { heldFd: number; dueFd: number | null } | null {
  const held = leaseDepositFd(w, c);
  if (!(Math.round(held) > 0)) return null;
  const due = (w.trucksByCompany.get(c.id) ?? []).find((t) => t.lease === "npc")?.depositDueFd ?? 0;
  return { heldFd: held, dueFd: Math.round(due) > 0 ? due : null };
}

/**
 * Page batch P92, item 2: the help lines' word for it (HELD_BESIDE.how): the share of each leased settlement the lease holds
 * (freeEntry.leases.byValue.escrowShareOfPay) and the most it holds, where the lease sets one.
 */
export const heldHow = (w: World, x: { dueFd: number | null }): string => HELD_BESIDE.how(pct(w.cfg.freeEntry.leases.byValue.escrowShareOfPay), x.dueFd === null ? null : fdFull(x.dueFd));

/** The trailer hooked to a truck, at its value (truckValue counts it with the tractor); 0 without assets or a trailer. */
const hookedTrailerFd = (w: World, t: Truck): number => {
  const tr = w.cfg.assets.enabled && t.trailerId ? w.trailers[t.trailerId - 1] : undefined;
  return tr ? trailerValue(w, tr) : 0;
};

/**
 * The Company card's net worth: cash; the trucks in the fleet at their value, a tractor leased in from another company
 * (lessorId, as econMonth.ts companyWealthFd reads it) by its hooked trailer only, the tractor being its owner's; the
 * owner's tractors leased out to other companies; the lease deposit held toward a truck of its own (depositCredit); the
 * Reserve with what is settling out of it (reserveHeldFd); and the stake with the exit queue (the two ledger accounts).
 */
export function netWorthFd(w: World, c: Company): number {
  let fdHeld = w.ledger.balance(companyAccount(c.id)) + depositCredit(w, c) + reserveHeldFd(w, c.id) + w.ledger.balance(stakeAccount(c.id)) + w.ledger.balance(exitAccount(c.id));
  for (const t of w.trucksByCompany.get(c.id) ?? []) fdHeld += t.lessorId && t.lessorId !== c.id ? hookedTrailerFd(w, t) : truckValue(w, t);
  for (const t of w.trucks) if (t.lessorId === c.id && t.companyId !== c.id && t.status !== "retired") fdHeld += truckValue(w, t) - hookedTrailerFd(w, t);
  return fdHeld;
}

/** The factoring rate this company would sign at today. */
export const rateToday = (w: World, c: Company): number => (c.role === "broker" ? w.cfg.token.payment.factoring.contract.brokerRate : factoringRateFor(w, c));

/** The contract's log line: what it has factored and what it has kept, so far. */
export function contractSoFar(w: World, c: Company): { invoicesFd: number; feesFd: number } | null {
  const f = c.factoring;
  if (!f || f.log === undefined) return null;
  const e = factoringLog(w).contracts[f.log];
  return e ? { invoicesFd: e.invoicesFd, feesFd: e.feesFd } : null;
}

/** The fold's rows: the rate at 1, 5, 10, 20, 30 … trucks, stopping at the company cap, the company's own size marked. */
export function rateLadder(w: World, trucks: number): { n: number; rate: number; you: boolean }[] {
  const max = w.cfg.company.maxTrucks;
  const ns = [1, 5, 10, 20, 30, 40, 50].filter((n) => n <= max);
  if (!ns.includes(trucks) && trucks >= 1 && trucks <= max) ns.push(trucks);
  return ns.sort((a, b) => a - b).map((n) => ({ n, rate: factoringRate(w, n), you: n === trucks }));
}

/** Loads for player shippers wait net even under contract: how many, and how much. */
export function playerPaperWaiting(w: World, c: Company): { n: number; fd: number } {
  let n = 0;
  let fd = 0;
  for (const r of w.receivables) if (r.holder === c.id && r.payer !== 0) (n++, (fd += r.amountFd));
  return { n, fd };
}

/** The company runs a truck the lessor pays on delivery. */
export const hasLeasedTrucks = (w: World, c: Company): boolean => (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease !== "owned" && t.status !== "retired");

/** A loan as Finance lists it: the truck, what's owed, the weekly payment, the weeks left, misses. */
export interface LoanRow {
  kind: "purchase" | "equipment";
  id: number;
  truckId: number;
  owedFd: number;
  weeklyFd: number;
  weeksLeft: number;
  /** Weeks of the term already paid. */
  weeksPaid: number;
  missed: number;
}
export function loanRows(w: World, c: Company): LoanRow[] {
  const ef = w.cfg.equipmentFinance;
  const eq = w.finance.loans.filter((l: Loan) => l.borrowerId === c.id && l.status === "active");
  const pu = openPurchaseLoans(w, c.id).filter((l: PurchaseLoan) => l.status === "active");
  const row = (kind: LoanRow["kind"], id: number, truckId: number, owed: number, original: number, termWeeks: number, rate: number, missed: number): LoanRow => {
    const step = original / termWeeks;
    const weeksLeft = Math.ceil(owed / Math.max(1e-9, step) - 1e-9);
    return { kind, id, truckId, owedFd: owed, weeklyFd: Math.min(owed, step) + owed * rate, weeksLeft, weeksPaid: Math.max(0, termWeeks - weeksLeft), missed };
  };
  return [
    ...pu.map((l) => row("purchase", l.id, l.truckId, l.principalFd, l.originalFd, l.termWeeks, l.weeklyRate, l.missed)),
    ...eq.map((l) => row("equipment", l.id, l.truckId, l.principalFd, l.originalFd, ef.termWeeks, ef.weeklyRate, l.missed)),
  ];
}

/**
 * What each owned, unpledged truck can borrow today (R7: only what the lender gives): the engine's own figure (finance.ts
 * lendNowFd: 98% of the loan-to-value cap, no more than the pool's cash, floored to the hundred). Nothing while
 * borrowLender is off, so the rows don't show.
 */
export function borrowable(w: World, trucks: Truck[]): { t: Truck; cap: number }[] {
  if (borrowLender(w) === "off") return [];
  return trucks
    .filter((t) => t.lease === "owned" && !activeLoanOn(w, t.id))
    .map((t) => ({ t, cap: lendNowFd(w, t.companyId, t) }))
    .filter((x) => x.cap >= 100);
}

/** The weekly payment on an equipment loan of this size, at its first week. */
export const equipmentWeekly = (w: World, fd: number): number => fd / w.cfg.equipmentFinance.termWeeks + fd * w.cfg.equipmentFinance.weeklyRate;

export { contractOn };

/**
 * Where a truck is bought, for what the rules read beside its price (actions.ts buy_asset, buy_listing): a person's
 * dealership (its business id), a listing, an early delivery's fee, and what the unit is worth to the lender where its
 * seller sets the price (equipmentFinance.purchase.loanOnValue). None of it for the game's own dealer and used lot.
 */
export interface Sale {
  dealershipId?: number;
  listing?: boolean;
  worthFd?: number;
  earlyFd?: number;
}
/** A new rig or a tractor alone from this source: a dealership's is worth the game dealer's list price, as the lender reads it. */
export const saleOf = (w: World, src: Pick<Source, "dealershipId">, kind: "rig" | "tractor", tier: TractorTier, type: Equipment): Sale | undefined =>
  src.dealershipId ? { dealershipId: src.dealershipId, worthFd: listPrice(w, kind, tier, type) } : undefined;
/** A listed truck: worth its value, its trailer with it when it goes along. */
export const saleOfListing = (w: World, l: Pick<Listing, "truckId">): Sale => ({ listing: true, worthFd: truckValue(w, w.trucks[l.truckId - 1]!) });
/** A buy order's sale, from the order itself. */
export function saleFor(w: World, a: Extract<Action, { type: "buy_asset" }> | Extract<Action, { type: "buy_listing" }>): Sale | undefined {
  if (a.type === "buy_listing") {
    const l = w.listings[a.listingId - 1];
    return l && l.truckId > 0 ? saleOfListing(w, l) : undefined;
  }
  return a.dealershipId ? saleOf(w, { dealershipId: a.dealershipId }, w.cfg.assets.enabled && a.tractorOnly ? "tractor" : "rig", a.tier, a.trailer) : undefined;
}

/** What the game's own dealer and used lot charge this company for a truck at this price: less its staking lock's discount, as actions.ts buy_asset works it out. */
const lessLock = (w: World, c: Company, priceFd: number): number => priceFd - peekDiscount(w, c, priceFd);
/** The used lot's price for a Workhorse with this trailer, as this company pays it. */
export const lotAsk = (w: World, c: Company, trailer: Equipment): number => lessLock(w, c, lotPrice(w, "workhorse", trailer) * npcDealerMult(w));
/** The cheapest place to buy a new rig or a tractor alone (bestSource), the game's dealer at what it charges this company: a fleet's discount (scale.ts) and a staking lock's off its list. */
export function rigSource(w: World, c: Company, kind: "rig" | "tractor", tier: TractorTier, type: Equipment): Source {
  const src = bestSource(w, c.id, kind, tier, type);
  const game: Source = { dealershipId: 0, price: lessLock(w, c, listPrice(w, kind, tier, type) * npcDealerMult(w) * (1 - scaleDiscount(w, c))), days: npcDealerDays(w) };
  // A dealership under the game dealer's list isn't the cheaper of the two when this company's discounts bring that under it.
  return src.dealershipId && !(game.price <= src.price && rigLeft(w, c, game, kind, tier, type)) ? src : game;
}
/** A new truck from this source is there to order: a dealership's stock, or the game dealer's supply with the part of it kept for first trucks (world.ts availableSupplyFor). */
export function rigLeft(w: World, c: Company, src: Pick<Source, "dealershipId">, kind: "rig" | "tractor", tier: TractorTier, type: Equipment): boolean {
  if (src.dealershipId) return true;
  const first = !(w.trucksByCompany.get(c.id) ?? []).some((t) => ownsTruck(w, t)) && ordersOf(w, c.id).length === 0;
  return availableSupplyFor(w, kind, tier, type, first) > 0;
}
/** None left for this company, and some set aside for companies buying their first truck (world.ts starterReserve). */
export const rigHeld = (w: World, c: Company, src: Pick<Source, "dealershipId">, kind: "rig" | "tractor", tier: TractorTier, type: Equipment): boolean =>
  !rigLeft(w, c, src, kind, tier, type) && availableSupplyFor(w, kind, tier, type, true) > 0;
/** The game dealer's price with assets off: its one price for the rig, less the same discounts. */
export const plainAsk = (w: World, c: Company, tier: TractorTier, trailer: Equipment): number => lessLock(w, c, dealerPrice(w, { tier, trailer }) * npcDealerMult(w) * (1 - scaleDiscount(w, c)));

/**
 * Buying a truck at a price (the Dealer, QA's Finance replay): what cash pays and what a purchase loan pays, from the
 * engine's own arithmetic and checks (actions.ts buy_asset and buy_listing, purchaseLoans.ts financeBlock, ledger.ts
 * postedFd). Replacing the lessor's truck, its deposit credit counts toward either (world.ts releaseDepositFor), but not
 * at a person's dealership, where the lease keeps it until the truck arrives.
 */
export interface BuyPlan {
  price: number;
  tax: number;
  /** costs.newEquipmentTax on what is bought new (engine newEquipmentTax.ts): each part, the total and why a part owes none. */
  newTax: NewEquipmentTax;
  /** An early delivery's fee, 0 with none. */
  earlyFd: number;
  /** The least cash a purchase for cash goes through with, to the cent, and whether the company has it. */
  cashNeed: number;
  cashOk: boolean;
  /** What the company can put toward it: cash, plus the lease deposit when the truck replaces the lessor's. */
  have: number;
  /**
   * The loan: offered when the rule allows one; its numbers (`taxInFd`, the new-equipment tax written into it; `lentOnFd`,
   * the part of the price it is written on, and `restFd`, the rest, which is paid in cash; `cashNeed`, the least cash it
   * goes through with, to the cent); why it can't, if it can't.
   */
  loan: { down: number; taxInFd: number; lentOnFd: number; restFd: number; loanFd: number; stake: number; weekly: number; termWeeks: number; weeklyRate: number; cashNeed: number; ok: boolean; why: "full" | "short" | null } | null;
  /** The lease deposit counted toward it (replacing the lessor's truck), and the cash out of pocket now after it. */
  deposit: number;
  cashNowFd: number;
  loanNowFd: number | null;
  /** equipmentFinance.purchase.collateral: the lender won't finance this truck (its age or miles): cash only, and why. */
  cashOnly: string | null;
}
const cents = (fd: number): number => Math.round(fd * 100) / 100;
/** The least whole cents at or over an amount, as a balance held in cents compares with it. */
function centsUp(fd: number): number {
  let n = Math.ceil(fd * 100);
  while ((n - 1) / 100 >= fd) n--;
  while (n / 100 < fd) n++;
  return n / 100;
}
/**
 * A purchase's figures, for cash and on a loan. `truck` is what the lender reads with collateral on (engine
 * purchaseLoans.ts): a listing's truck, the used lot's rig, a new one; past its caps there is no loan (`cashOnly`).
 * `sale`: where it is bought (Sale); left out, the game's own dealer or used lot.
 */
export function buyPlan(w: World, c: Company, price: number, replacing: boolean, truck?: Collateral, buying?: NewParts, sale?: Sale): BuyPlan {
  const newTax = newEquipmentTaxOn(w, c, buying?.tractorFd ?? 0, buying?.trailerFd ?? 0);
  const tax = salesTaxOn(w, price);
  const earlyFd = sale?.earlyFd ?? 0;
  const deposit = replacing && !sale?.dealershipId ? depositCredit(w, c) : 0;
  const have = cashWith(w, c.id, deposit);
  // What the purchase posts, each charge to the cent: a listing's price in its two parts, the market's fee and the seller's
  // (market.ts listingBlock).
  const feeFd = sale?.listing ? price * w.cfg.usedMarket.feePct : 0;
  const cashNeed = sale?.listing ? postedFd(feeFd, price - feeFd, tax) : postedFd(price, tax, newTax.totalFd, earlyFd);
  // A dealership owner's own stock that owes nothing is taken whatever its cash (dealerships.ts stockBlock).
  const cashOk = have >= cashNeed || (!!sale?.dealershipId && cashNeed <= 0);
  const k = w.cfg.equipmentFinance.purchase;
  const worth = sale?.worthFd;
  const lentFd = lentOnFd(w, price, worth);
  let loan: BuyPlan["loan"] = null;
  let cashOnly: string | null = null;
  if (k.enabled) {
    const t = purchaseTerms(w, c, truck);
    if (t.declined) cashOnly = t.declined;
    else if (lentFd > 0.01) {
      // costs.newEquipmentTax.financed: the tax on new trucks and trailers is in the loan with the price (purchaseLoans.ts).
      const base = financedBase(w, c, price, buying, worth);
      const loanFd = base * (1 - t.downShare);
      // The cash that signs the loan, and the cash that pays every charge once the loan has landed.
      const landsFd = loanLandsFd(w, c, price, truck, buying, worth);
      const need = Math.max(centsUp(financedCashNeed(w, c, price, truck, buying, worth)), cents(Math.max(cashNeed, postedFd(price, tax, newTax.totalFd)) - landsFd));
      const full = openPurchaseLoans(w, c.id).length >= t.maxLoans;
      const ok = financeBlock(w, c, price, deposit, truck, buying, worth) === null && cashWith(w, c.id, deposit + landsFd) >= cashNeed;
      loan = {
        down: base * t.downShare,
        taxInFd: base - lentFd,
        lentOnFd: lentFd,
        restFd: price - lentFd,
        loanFd,
        stake: loanFd * k.stakeShare,
        weekly: loanFd / t.termWeeks + loanFd * t.weeklyRate,
        termWeeks: t.termWeeks,
        weeklyRate: t.weeklyRate,
        cashNeed: need,
        ok,
        why: full ? "full" : ok ? null : "short",
      };
    }
  }
  // The engine releases the deposit into cash before it takes the price or the loan's cash (world.ts releaseDepositFor),
  // so what leaves the player's pocket now is the need less the deposit (QA's Dealer replay: the sheet said "applied"
  // and still counted it).
  return { price, tax, newTax, earlyFd, cashNeed, cashOk, have, loan, deposit, cashNowFd: Math.max(0, cents(cashNeed - deposit)), loanNowFd: loan ? Math.max(0, cents(loan.cashNeed - deposit)) : null, cashOnly };
}

/** The part of the price a loan is written on and the rest, in whole FD that add up to the price as it is shown. */
export function lentWords(l: NonNullable<BuyPlan["loan"]>): [string, string] {
  const price = Math.round(l.lentOnFd + l.restFd);
  const rest = Math.max(1, Math.round(l.restFd));
  return [fdFull(price - rest), fdFull(rest)];
}

/** The loan of a plan the company may still take: none where its credit allows no further loan. */
export const openLoan = (p: BuyPlan): BuyPlan["loan"] => (p.loan && p.loan.why !== "full" ? p.loan : null);
/** What a purchase takes in cash today, before the deposit counts: on the loan where one is open to the company, else the full price. */
export const planNeed = (p: BuyPlan): number => openLoan(p)?.cashNeed ?? p.cashNeed;
/** The same after the deposit. */
export const planNowFd = (p: BuyPlan): number => (openLoan(p) ? p.loanNowFd! : p.cashNowFd);
/** What the company is still short of for it, to the cent; 0 where the purchase goes through, for cash or on the loan. */
export const planShortFd = (p: BuyPlan): number => (p.cashOk || p.loan?.ok ? 0 : Math.max(0, cents(planNeed(p) - p.have)));

/** What the new-equipment tax reads on a buy order: a new rig's or tractor's parts (a dealership's stock, else the price split by list); none for the used lot, a listing or dollars. */
export function newPartsFor(w: World, c: Company, a: Extract<Action, { type: "buy_asset" }> | Extract<Action, { type: "buy_listing" }>, price: number): NewParts | undefined {
  if (a.type !== "buy_asset" || a.used || a.pay === "usd") return undefined;
  const kind = w.cfg.assets.enabled && a.tractorOnly ? "tractor" : "rig";
  const b = a.dealershipId ? w.businesses[a.dealershipId - 1] : undefined;
  return b ? stockParts(w, b, c.id, kind, a.tier, a.trailer) : newPartsOf(w, kind, a.tier, a.trailer, price);
}

/**
 * A new trailer alone from this source: the cash it takes (with the new-equipment tax on, the price and both taxes, as
 * actions.ts buy_trailer checks; off, the price) and its tax lines.
 */
export function trailerBuy(w: World, c: Company, src: Source, type: Equipment, sales: string): { needFd: number; lines: [string, string][] | null } {
  const p = buyPlan(w, c, src.price, false, undefined, sourceParts(w, c.id, src, "trailer", "workhorse", type));
  return newEquipmentTaxLive(w) ? { needFd: p.price + p.tax + p.newTax.totalFd, lines: taxLines(w, p, sales) } : { needFd: src.price, lines: null };
}

/** The buy sheet's words for the tax on new trucks and trailers (Jeff, 2026-12-17). */
const NEW_TAX = {
  name: "New equipment tax",
  first: "your first new truck",
  inLoan: ", in the loan",
  /** A loan written on less than the price takes that part's share of the tax; the rest of it is cash now. */
  partInLoan: (fd: string) => `, ${fd} FD of it in the loan`,
  scrapTruck: (day: string) => `you scrapped a truck on ${day}`,
  scrapTrailer: (day: string) => `you scrapped a trailer on ${day}`,
  noneOn: (part: string, why: string) => `none on the ${part}, because ${why}`,
};

/**
 * The buy sheet's tax lines (costs.newEquipmentTax on): the sales tax, then "New equipment tax", 0 FD with the reason
 * where it is waived, and on a loan that carries it, that it is in the loan. Null with the switch off or nothing new bought.
 */
export function taxLines(w: World, p: BuyPlan, sales: string, onLoan = false): [string, string][] | null {
  const q = p.newTax;
  const tractor = q.tractorFd > 0 || q.tractorWaived !== null;
  const trailer = q.trailerFd > 0 || q.trailerWaived !== null;
  if (!newEquipmentTaxLive(w) || !(tractor || trailer)) return null;
  const why = (part: "tractor" | "trailer"): string | null => {
    const waived = part === "tractor" ? q.tractorWaived : q.trailerWaived;
    const day = part === "tractor" ? q.tractorScrapDay : q.trailerScrapDay;
    return waived === "first" ? NEW_TAX.first : waived === "scrap" && day !== null ? (part === "tractor" ? NEW_TAX.scrapTruck : NEW_TAX.scrapTrailer)(shortDate(day)) : null;
  };
  const reasons: string[] = [];
  if (q.tractorWaived === "first") reasons.push(NEW_TAX.first);
  else {
    const t = why("tractor");
    const r = why("trailer");
    // A rig with one part waived names the part; a part bought alone, or both waived, needs no name.
    const both = tractor && trailer && q.totalFd <= 0.005;
    if (t) reasons.push(tractor && trailer && !both ? NEW_TAX.noneOn("tractor", t) : t);
    if (r) reasons.push(tractor && trailer && !both ? NEW_TAX.noneOn("trailer", r) : r);
  }
  const taxInFd = p.loan?.taxInFd ?? 0;
  // Whole FD, as the sheet's sums beside them (the test players of 2026-12-21: "k" figures that should add up).
  const value = `${fdFull(q.totalFd)} FD${onLoan && taxInFd > 0.5 ? (q.totalFd - taxInFd > 0.5 ? NEW_TAX.partInLoan(fdFull(taxInFd)) : NEW_TAX.inLoan) : ""}${reasons.length ? `: ${reasons.join("; ")}` : ""}`;
  return [
    [sales, `${fdFull(p.tax)} FD`],
    [NEW_TAX.name, value],
  ];
}

/** A new rig the page prices, and the dealership it comes from (0: the game's dealer). */
export type NewRig = { price: number; tier: TractorTier; trailer: Equipment; days: number; dealershipId: number };
/**
 * The cheapest new rig the company could order today: from a player dealership's stock, or the NPC dealer while the
 * factory has the tractor and the trailer (rigLeft: none left, or the rest set aside for first trucks, otherwise). Null if none.
 */
/** `only`: the cheapest pulling this trailer (the first-truck verdict prices the company's own freight). */
export function cheapestNewRig(w: World, c: Company, only?: Equipment): NewRig | null {
  let best: NewRig | null = null;
  for (const tier of ["workhorse", "highwayPro", "flagship"] as const) {
    for (const trailer of only ? [only] : (["van", "reefer", "flatbed"] as const)) {
      const src = rigSource(w, c, "rig", tier, trailer);
      // `days`: its source's wait (a player dealership's stock, or the NPC dealer's queue), for the first-truck figure's date.
      if (rigLeft(w, c, src, "rig", tier, trailer) && (!best || src.price < best.price)) best = { price: src.price, tier, trailer, days: src.days, dealershipId: src.dealershipId };
    }
  }
  return best;
}

/**
 * Step 9's state from the Dealer's own figures (Jeff, 2026-11-02: the step reads the gap; QA's step-9 replay): only routes
 * the company can take now count. The used lot when it has a rig the company can pay for (cash, or a loan); else the
 * cheapest listing nothing but cash stands in the way of, if the company has it; else a new Workhorse with a van on a
 * purchase loan. The figures are the Dealer's net ones: what's needed now after the lease deposit, against cash alone.
 */
export function firstTruckRoute(w: World, c: Company): { route: "lot" | "listing" | "loan" | "short" | "none"; listing: { truckId: number; askFd: number } | null; need: number; have: number; restockDay: number } {
  const replacing = (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  const can = (price: number, truck: Collateral, sale?: Sale) => {
    const p = buyPlan(w, c, price, replacing, truck, undefined, sale);
    return p.cashOk || Boolean(p.loan?.ok);
  };
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  // The lot restocks at the close of every seventh day (step.ts, (day + 1) % 7 === 0): on the morning after it.
  let d = today;
  while ((d + 1) % 7 !== 0) d++;
  const restockDay = d + 1;
  // A new rig only while the factory or a dealership has one (QA's phone check: the line offered a sold-out Workhorse).
  const rig = cheapestNewRig(w, c);
  const newPlan = rig ? buyPlan(w, c, rig.price, replacing, NEW_TRUCK, sourceParts(w, c.id, rig, "rig", rig.tier, rig.trailer), saleOf(w, rig, "rig", rig.tier, rig.trailer)) : null;
  const cashNow = w.ledger.balance(companyAccount(c.id));
  const base = { need: newPlan ? planNowFd(newPlan) : 0, have: cashNow, restockDay };
  if (w.cfg.usedMarket.npcLot.enabled && w.cfg.assets.enabled && w.usedLot.stock > 0 && can(lotAsk(w, c, "van"), collateralOf(w, lotSpec(w, "van")))) return { route: "lot", listing: null, ...base };
  // A listing counts when nothing but cash would refuse it (listingBlock with cash set aside) and the cash is there.
  const listings = w.listings
    .filter((l) => l.status === "open" && l.truckId > 0 && listingBlock(w, c.id, l.id, Infinity) === null && can(l.askFd, collateralOf(w, w.trucks[l.truckId - 1]!), saleOfListing(w, l)))
    .sort((a, b) => a.askFd - b.askFd);
  if (listings[0]) return { route: "listing", listing: { truckId: listings[0].truckId, askFd: listings[0].askFd }, ...base };
  if (!newPlan) return { route: "none", listing: null, ...base };
  return { route: newPlan.loan?.ok || newPlan.cashOk ? "loan" : "short", listing: null, ...base };
}

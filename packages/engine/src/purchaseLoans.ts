/**
 * Purchase loans (equipmentFinance.purchase; Jeff, 2026-10-31): a truck bought on credit from the NPC
 * lender, secured by the truck itself and an FD stake.
 *
 * The buyer puts down a share of the price and locks a stake against the loan; the lender pays the rest
 * (a faucet, which the purchase sinks straight back) and is repaid weekly with interest (sinks). The
 * stronger the buyer's credit (credit.ts), the less it puts down, the lower its rate and the more loans
 * it may carry. Two missed payments default the loan: the lender takes the truck the next time it's idle
 * at a hub, at its market value, the stake covers what that doesn't, and the rest is written off. A truck
 * that leaves its owner while its loan is open settles it at once (world.ts detachTruck).
 *
 * Risk pricing (equipmentFinance.purchase.risk, off by default): the rate also follows the borrower's leverage, and
 * a bust covenant brings a thin borrower's default forward (riskPremium below).
 */
import { rigParts } from "./betaLocks.js";
import { dayOf } from "./clock.js";
import { clamp, fmtInt } from "./economics.js";
import { creditScore, recordPayment } from "./credit.js";
import { orderPrice, ordersOf, trailerValue, truckValue } from "./dealer.js";
import { companyAccount, postedFd } from "./ledger.js";
import { salesTaxOn } from "./salesTax.js";
import { newEquipmentTaxFd, type NewParts } from "./newEquipmentTax.js";
import { reopenLoad } from "./safety.js";
import type { Company, Load, PurchaseLoan, Truck } from "./types.js";
import { countsWithRig, hookedTrailer } from "./trailers.js";
import { cashWith, closePurchaseLoan, companyById, detachTruck, lenderHoldsOn, loanKeepsLock, loanStakeAccount, truckById, type World } from "./world.js";
import { endPlayerLease } from "./playerLeases.js";

const lerp = (a: number, b: number, s: number) => a + (b - a) * s;

/** The truck as the lender reads it (equipmentFinance.purchase.collateral): its age in years and its odometer. */
export interface Collateral {
  ageYears: number;
  odometer: number;
}
/** A new rig or tractor from a dealer: no age, no miles. */
export const NEW_TRUCK: Collateral = { ageYears: 0, odometer: 0 };
/** A truck's (or a used lot rig's) age and miles, a year being the calendar's season (dealer.ts lotSpec counts so). */
export const collateralOf = (w: World, t: { builtDay: number; odometer: number }): Collateral => ({ ageYears: Math.max(0, (dayOf(w.t, w.cfg) - t.builtDay) / w.cfg.time.daysPerSeason), odometer: t.odometer });

/** The terms of a purchase loan; `declined` when the lender won't write one on this truck, and the down payment's parts. */
export interface PurchaseTerms {
  downShare: number;
  weeklyRate: number;
  maxLoans: number;
  termWeeks: number;
  /** collateral on: why the lender won't finance this truck (cash only), else null. */
  declined: string | null;
  /** collateral on: the down payment's shares, for the sheet to say why (credit, the truck's age and miles, a new business). */
  parts?: { credit: number; age: number; miles: number; newBusiness: number };
}

/**
 * What the lender offers this company, from its credit: strong (100) gets the first of each range. With
 * equipmentFinance.purchase.collateral on and the truck given, it reads the truck too (age and miles, never condition), and
 * a company under a year old puts more down, whatever it owns; off, or with no truck, the credit alone.
 */
export function purchaseTerms(w: World, c: Company, truck?: Collateral): PurchaseTerms {
  const k = w.cfg.equipmentFinance.purchase;
  const weak = 1 - clamp(creditScore(w, c) / 100, 0, 1);
  const base: PurchaseTerms = {
    downShare: lerp(k.downShare[0], k.downShare[1], weak),
    weeklyRate: lerp(k.weeklyRate[0], k.weeklyRate[1], weak),
    maxLoans: Math.round(lerp(k.maxLoans[0], k.maxLoans[1], weak)),
    termWeeks: k.termWeeks,
    declined: null,
  };
  const col = k.collateral;
  if (col?.enabled !== true) return base;
  const daysPerYear = w.cfg.time.daysPerSeason;
  // The new-business points read the authority's age alone, whatever the company owns: a wreck bought and resold, or a truck
  // ordered, no longer ends them (the red team's 0.24.1 pass §7; the economy's call).
  const fresh = dayOf(w.t, w.cfg) - c.authority.since < col.newBusiness.years * daysPerYear;
  const newBusiness = fresh ? col.newBusiness.downAdd : 0;
  const age = truck ? Math.max(0, truck.ageYears - col.freeYears) * col.downPerYear : 0;
  const miles = truck ? (Math.max(0, truck.odometer - col.freeMiles) / 100_000) * col.downPer100kMi : 0;
  const parts = { credit: base.downShare, age, miles, newBusiness };
  const terms: PurchaseTerms = { ...base, downShare: Math.min(col.maxDownShare, base.downShare + age + miles + newBusiness), parts };
  if (!truck) return terms;
  if (truck.ageYears > col.declineOverYears) return { ...terms, declined: `the lender won't finance a truck over ${col.declineOverYears} years old: cash only` };
  if (truck.odometer > col.declineOverMiles) return { ...terms, declined: `the lender won't finance a truck past ${col.declineOverMiles.toLocaleString("en-US")} miles: cash only` };
  const weeksPerYear = daysPerYear / 7;
  terms.termWeeks = Math.max(col.minTermWeeks, Math.min(k.termWeeks, Math.floor((col.payoffYears - truck.ageYears) * weeksPerYear)));
  terms.weeklyRate = base.weeklyRate + Math.max(0, truck.ageYears - col.freeYears) * col.weeklyRatePerYear;
  return terms;
}

export function openPurchaseLoans(w: World, companyId: number): PurchaseLoan[] {
  return w.purchaseLoans.filter((l) => l.borrowerId === companyId && (l.status === "active" || l.status === "defaulted"));
}

/**
 * The cash a financed purchase at this price needs: the down payment, the stake and the sales tax (on this truck, collateral
 * on), and the tax on new trucks and trailers on what is `buying` new (newEquipmentTax.ts; none for a used truck). With
 * equipmentFinance.purchase.loanOnValue on and `valueFd` given, the price over what the loan is written on is in it too.
 */
export function financedCashNeed(w: World, c: Company, priceFd: number, truck?: Collateral, buying?: NewParts, valueFd?: number): number {
  const { downShare } = purchaseTerms(w, c, truck);
  const base = financedBase(w, c, priceFd, buying, valueFd);
  const taxNow = priceFd + newEquipmentTaxFd(w, c, buying) - base; // the new-equipment tax left out of the loan, and the price over the value
  return base * downShare + base * (1 - downShare) * w.cfg.equipmentFinance.purchase.stakeShare + salesTaxOn(w, priceFd) + taxNow;
}

/**
 * equipmentFinance.purchase.loanOnValue: the part of a price a purchase loan is written on: the price, or where that is
 * lower, `valueFd` (what exactly what is sold is worth: a listed truck with the trailer that goes with it, or a new unit's
 * list price) times 1 + valueSlack. The price where no value is given, as at the game's own dealer and used lot.
 */
export function lentOnFd(w: World, priceFd: number, valueFd?: number): number {
  const k = w.cfg.equipmentFinance.purchase;
  return k.loanOnValue === true && valueFd !== undefined ? Math.min(priceFd, valueFd * (1 + (k.valueSlack ?? 0))) : priceFd;
}

/**
 * What a purchase loan is written on: the price, and with costs.newEquipmentTax.financed the tax on what is `buying` new
 * with it, as a dealer rolls the excise tax into the truck's note. The sales tax is always cash at signing. A price over
 * what the lender lends on (lentOnFd) leaves the rest of it, and that part's share of the tax, to the buyer's cash.
 */
export function financedBase(w: World, c: Company, priceFd: number, buying?: NewParts, valueFd?: number): number {
  const lent = lentOnFd(w, priceFd, valueFd);
  const tax = w.cfg.costs.newEquipmentTax?.financed === true ? newEquipmentTaxFd(w, c, buying) : 0;
  return lent + (lent < priceFd ? (tax * lent) / priceFd : tax);
}

/** What a purchase loan at this price adds to its buyer's cash as the ledger posts it: the loan less its stake, each to the cent. */
export function loanLandsFd(w: World, c: Company, priceFd: number, truck?: Collateral, buying?: NewParts, valueFd?: number): number {
  const loanFd = financedBase(w, c, priceFd, buying, valueFd) * (1 - purchaseTerms(w, c, truck).downShare);
  const stakeFd = loanFd * w.cfg.equipmentFinance.purchase.stakeShare;
  return (Math.round(loanFd * 100) - (stakeFd > 0.005 ? Math.round(stakeFd * 100) : 0)) / 100;
}

/**
 * Why a purchase loan at this price would be refused, without opening one: the same checks financePurchase makes, with
 * `extraFd` counted as cash (a lease deposit about to be released toward the truck). Null when it would go through.
 * `valueFd`: what the unit sold is worth, which the loan is written on where the price is over it (lentOnFd).
 */
export function financeBlock(w: World, c: Company, priceFd: number, extraFd = 0, truck?: Collateral, buying?: NewParts, valueFd?: number): string | null {
  const k = w.cfg.equipmentFinance.purchase;
  if (!k.enabled) return "purchase loans aren't available";
  const lent = lentOnFd(w, priceFd, valueFd);
  if (lent <= 0.01) return "nothing to finance";
  const terms = purchaseTerms(w, c, truck);
  if (terms.declined) return terms.declined;
  if (openPurchaseLoans(w, c.id).length >= terms.maxLoans) return `your credit allows ${terms.maxLoans} open loans at most`;
  const needFd = financedCashNeed(w, c, priceFd, truck, buying, valueFd);
  // The price and its taxes are paid in full: the cash has to hold them once the loan has landed, to the cent, as the ledger
  // posts each.
  const dueFd = postedFd(priceFd, salesTaxOn(w, priceFd), newEquipmentTaxFd(w, c, buying));
  if (cashWith(w, c.id, extraFd) >= needFd && cashWith(w, c.id, extraFd + loanLandsFd(w, c, priceFd, truck, buying, valueFd)) >= dueFd) return null;
  return lent < priceFd ? `you need ${fmtInt(Math.ceil(needFd))} FD in cash for this purchase: the loan is written on the truck's value, not its price` : "not enough FD for the down payment and the loan's stake";
}

/**
 * Opens a loan for a purchase at this price, before the purchase itself: the lender's share lands in the
 * buyer's account and the stake is locked, so the purchase then pays the full price as for cash. Returns
 * the loan, or why not. `valueFd` as in financeBlock.
 */
export function financePurchase(w: World, c: Company, priceFd: number, truck?: Collateral, buying?: NewParts, valueFd?: number): PurchaseLoan | string {
  const why = financeBlock(w, c, priceFd, 0, truck, buying, valueFd);
  if (why) return why;
  const k = w.cfg.equipmentFinance.purchase;
  const terms = purchaseTerms(w, c, truck);
  const loanFd = financedBase(w, c, priceFd, buying, valueFd) * (1 - terms.downShare);
  const loan: PurchaseLoan = {
    id: w.purchaseLoans.length + 1,
    borrowerId: c.id,
    orderId: 0,
    truckId: 0,
    originalFd: loanFd,
    principalFd: loanFd,
    weeklyRate: terms.weeklyRate,
    termWeeks: terms.termWeeks,
    stakeFd: loanFd * k.stakeShare,
    missed: 0,
    status: "active",
    ...(loanKeepsLock(w) ? { lockedPaidFd: 0 } : {}), // its count begins (countPrincipal)
  };
  w.purchaseLoans.push(loan);
  w.ledger.post(w.t, "faucet:npc_finance", companyAccount(c.id), loanFd, `loan:${loan.id}`);
  if (loan.stakeFd > 0.005) w.ledger.post(w.t, companyAccount(c.id), loanStakeAccount(loan.id), loan.stakeFd, `loan:${loan.id}`);
  w.purchaseLending.madeFd += loanFd;
  return loan;
}

/**
 * equipmentFinance.purchase.loanKeepsLock: once a financed purchase is paid, the free FD its buyer holds over what it held
 * just before the loan landed (`freeBeforeFd`; undefined for a purchase without a loan) is made spend-only. The free FD the
 * buyer already had stays free. While the loan is open its payments add to the truck's spend-only basis (countPrincipal), and
 * what the truck brings when it leaves pays the loan free FD first (world.ts closePurchaseLoan).
 */
export function keepLoanLocked(w: World, companyId: number, freeBeforeFd: number | undefined): void {
  if (freeBeforeFd === undefined || !loanKeepsLock(w)) return;
  const acct = companyAccount(companyId);
  w.ledger.lock(acct, w.ledger.free(acct) - freeBeforeFd);
}

/**
 * The spend-only basis a purchase starts its truck with: the spend-only FD paid for it (`paidFd`). With loanKeepsLock on and a
 * loan of `loanFd` behind the price, no more than the price less the loan: the rest of the price is the lender's until it is
 * repaid.
 */
export function boughtBasisFd(w: World, paidFd: number, priceFd: number, loanFd: number): number {
  return loanFd > 0 && loanKeepsLock(w) ? Math.min(paidFd, Math.max(0, priceFd - loanFd)) : paidFd;
}

/**
 * equipmentFinance.purchase.loanKeepsLock: `paidFd` of a loan's principal has just been paid in spend-only FD (its balance
 * already less the payment). It counts in the basis of the truck the loan is on, or of the order while that is on its way, and
 * no further than the principal is down from what was lent: a missed payment's interest, which joins the balance, adds
 * nothing. Only a loan whose count has begun counts (PurchaseLoan.lockedPaidFd): one made with the key on, or open at a launch
 * that ran with betaLocks.assets and the key on. Of a rig whose trailer's basis counts with it (trailers.ts countsWithRig),
 * each part takes its share of what it is worth over its own basis.
 */
function countPrincipal(w: World, loan: PurchaseLoan, paidFd: number): void {
  const before = loan.lockedPaidFd;
  if (!loanKeepsLock(w) || before === undefined) return;
  const fd = Math.min(paidFd, loan.originalFd - loan.principalFd - before);
  if (!(fd > 0)) return;
  loan.lockedPaidFd = before + fd;
  if (loan.truckId === 0) {
    const order = w.orders.find((o) => o.id === loan.orderId);
    if (order) order.lockedPaidFd = (order.lockedPaidFd ?? 0) + fd;
    return;
  }
  const truck = truckById(w, loan.truckId);
  const tr = hookedTrailer(w, truck);
  let trailerFd = 0;
  if (countsWithRig(w, tr) && tr.companyId === loan.borrowerId) {
    const [tractorRoom, room] = rigParts(w, truck).map((p) => Math.max(0, p.worthFd - p.basisFd)) as [number, number];
    if (room > 0) trailerFd = Math.min(room, (fd * room) / (room + tractorRoom));
    tr.lockedBasisFd = (tr.lockedBasisFd ?? 0) + trailerFd;
  }
  truck.lockedBasisFd = (truck.lockedBasisFd ?? 0) + fd - trailerFd;
}

/**
 * Undoes a loan whose purchase then fell through: the lender's share goes back and the stake is released, and as much of
 * the buyer's cash is spend-only again as the share took of it. The cash is as it was before the loan landed, free and
 * spend-only.
 */
export function cancelPurchaseLoan(w: World, loan: PurchaseLoan): void {
  const acct = companyAccount(loan.borrowerId);
  const stake = w.ledger.balance(loanStakeAccount(loan.id));
  if (stake > 0.005) w.ledger.post(w.t, loanStakeAccount(loan.id), acct, stake, `loan:${loan.id}`);
  const carried = w.ledger.post(w.t, acct, "sink:npc_finance", loan.originalFd, `loan:${loan.id}`);
  if (carried > 0) w.ledger.lockOrOwe(acct, carried);
  w.purchaseLending.madeFd -= loan.originalFd;
  loan.principalFd = 0;
  loan.status = "closed";
}

/** A dealer order's loan takes the truck it paid for as security when the truck arrives. */
export function bindOrderLoan(w: World, orderId: number, truckId: number): void {
  const loan = w.purchaseLoans.find((l) => l.orderId === orderId && l.truckId === 0);
  if (loan) loan.truckId = truckId;
}

/** What a company owes: its open purchase loans and its Equipment Finance loans. */
export function debtFd(w: World, companyId: number): number {
  let debt = 0;
  for (const l of openPurchaseLoans(w, companyId)) debt += l.principalFd;
  for (const l of w.finance.loans) if (l.borrowerId === companyId && (l.status === "active" || l.status === "defaulted")) debt += l.principalFd;
  return debt;
}

/**
 * Debt over equity, as the lender reads the books: cash, the trucks and spare trailers it owns or has on order and
 * its loan stakes, less what it owes. No debt is 0; equity at or under nothing is Infinity.
 */
export function debtToEquity(w: World, c: Company): number {
  const debt = debtFd(w, c.id);
  if (debt <= 0.01) return 0;
  let assets = Math.max(0, w.ledger.balance(companyAccount(c.id)));
  for (const t of w.trucksByCompany.get(c.id) ?? []) if (t.status !== "retired" && (!t.lessorId || t.lessorId === c.id)) assets += truckValue(w, t);
  for (const tr of w.trailersByCompany.get(c.id) ?? []) if (tr.lease === "owned" && tr.status !== "hooked") assets += trailerValue(w, tr);
  for (const o of ordersOf(w, c.id)) assets += orderPrice(w, o); // a truck on order counts at its price
  for (const l of openPurchaseLoans(w, c.id)) assets += w.ledger.balance(loanStakeAccount(l.id));
  const equity = assets - debt;
  return equity > 0.01 ? debt / equity : Infinity;
}

/** A week of the payments on a company's active purchase loans, at their credit rates. */
export function weeklyLoanPayments(w: World, companyId: number): number {
  let s = 0;
  for (const l of openPurchaseLoans(w, companyId)) if (l.status === "active") s += Math.min(l.principalFd, l.originalFd / l.termWeeks) + l.principalFd * l.weeklyRate;
  return s;
}

/**
 * Risk pricing (equipmentFinance.purchase.risk): the weekly rate a borrower pays over each loan's credit rate, and
 * whether it is in breach of the bust covenant. Nothing when the switch is off or the company owes nothing.
 */
export function riskPremium(w: World, c: Company): { rate: number; breach: boolean } {
  const k = w.cfg.equipmentFinance.purchase.risk;
  if (!k.enabled) return { rate: 0, breach: false };
  const de = debtToEquity(w, c);
  if (de === 0) return { rate: 0, breach: false };
  let rate = Math.min(k.maxPremium, k.perDebtToEquity * Math.max(0, de - k.freeDebtToEquity));
  let breach = false;
  const cv = k.covenant;
  if (cv.enabled && w.feeds.cycle(dayOf(w.t, w.cfg)) < cv.bustBelow && w.ledger.balance(companyAccount(c.id)) < cv.coverWeeks * weeklyLoanPayments(w, c.id)) {
    breach = true;
    rate += cv.premium;
  }
  return { rate, breach };
}

/** What risk pricing has done in this world (reports only): premiums paid, borrower-weeks in breach, covenant defaults. */
const riskTally = new WeakMap<World, { premiumFd: number; payingWeeks: number; breachWeeks: number; covenantDefaults: number }>();
export const riskStats = (w: World) => riskTally.get(w) ?? { premiumFd: 0, payingWeeks: 0, breachWeeks: 0, covenantDefaults: 0 };

/**
 * Weekly: each open loan pays its interest and an even share of what it borrowed. A borrower who can't
 * pay misses (the interest is added to what's owed); after `missedToDefault` misses in a row the loan
 * defaults, and the lender takes the truck the next time it's idle at a hub. With risk pricing on, the
 * interest includes the borrower's premium (a sink of its own, `loan_risk`), and a borrower in breach of
 * the bust covenant defaults on its first miss. equipmentFinance.purchase.cure, for a person's company: a miss also keeps
 * what it left unpaid (PurchaseLoan.missedOwed), and the check that defaults the loan takes no truck: the company is told
 * what restoring it costs and by which day (GameEvent loanDefaulted, cureLoan); from the next check, not restored, the
 * lender takes the truck as without it.
 */
export function weeklyPurchaseLoans(w: World): void {
  const k = w.cfg.equipmentFinance.purchase;
  const risks = new Map<number, { rate: number; breach: boolean }>();
  const riskOf = (id: number) => {
    let r = risks.get(id);
    if (!r) {
      risks.set(id, (r = riskPremium(w, w.companies[id - 1]!)));
      if (k.risk.enabled && (r.rate > 0 || r.breach)) {
        let t = riskTally.get(w);
        if (!t) riskTally.set(w, (t = { premiumFd: 0, payingWeeks: 0, breachWeeks: 0, covenantDefaults: 0 }));
        if (r.rate > 0) t.payingWeeks++;
        if (r.breach) t.breachWeeks++;
      }
    }
    return r;
  };
  for (const loan of w.purchaseLoans) {
    if (loan.status === "active") {
      const acct = companyAccount(loan.borrowerId);
      const risk = k.risk.enabled ? riskOf(loan.borrowerId) : { rate: 0, breach: false };
      const premium = loan.principalFd * risk.rate;
      const interest = loan.principalFd * loan.weeklyRate + premium;
      const principal = Math.min(loan.principalFd, loan.originalFd / loan.termWeeks);
      if (w.ledger.balance(acct) >= interest + principal) {
        if (premium > 0.005) {
          w.ledger.post(w.t, acct, "sink:loan_risk", premium, `loan:${loan.id}`);
          riskTally.get(w)!.premiumFd += premium;
        }
        if (interest - premium > 0.005) w.ledger.post(w.t, acct, "sink:loan_interest", interest - premium, `loan:${loan.id}`);
        const carried = principal > 0.005 ? w.ledger.post(w.t, acct, "sink:loan_principal", principal, `loan:${loan.id}`) : 0;
        w.purchaseLending.interestFd += interest;
        loan.principalFd -= principal;
        countPrincipal(w, loan, carried);
        loan.missed = 0;
        if (loan.missedOwed) delete loan.missedOwed; // what it missed stays in the balance, as the missed interest does
        repaidIfClear(w, loan);
      } else {
        loan.missed++;
        const cure = cureOn(w, loan.borrowerId);
        if (cure) {
          // The principal part due: no more than what the missed parts before it leave of the balance.
          const due = Math.min(principal, Math.max(0, loan.principalFd - missedOwedFd(loan)));
          const m = (loan.missedOwed ??= { interestFd: 0, premiumFd: 0, principalFd: 0 });
          m.interestFd += interest - premium;
          m.premiumFd += premium;
          m.principalFd += due;
        }
        loan.principalFd += interest;
        if (loan.missed >= (risk.breach ? k.risk.covenant.missedToDefault : k.missedToDefault)) {
          loan.status = "defaulted";
          w.purchaseLending.defaults++;
          if (risk.breach && loan.missed < k.missedToDefault) riskTally.get(w)!.covenantDefaults++;
          if (cure) {
            // The check runs as a day ends (step.ts endOfDay, the clock already on the next day): the next one closes the
            // day a week on.
            loan.cureByDay = dayOf(w.t, w.cfg) - 1 + 7;
            const c = cureCost(w, loan);
            w.listener?.({ kind: "loanDefaulted", companyId: loan.borrowerId, loanId: loan.id, truckId: loan.truckId, owedFd: c.owedFd, feeFd: c.feeFd, dueFd: c.dueFd, byDay: loan.cureByDay });
          }
        }
      }
    }
    if (loan.status === "defaulted" && !inCureWeek(w, loan)) seize(w, loan);
  }
}

/** A loan whose balance is paid off is repaid, and its stake goes back to the borrower. */
function repaidIfClear(w: World, loan: PurchaseLoan): void {
  if (loan.principalFd > 0.01) return;
  loan.principalFd = 0;
  const stake = w.ledger.balance(loanStakeAccount(loan.id));
  if (stake > 0.005) w.ledger.post(w.t, loanStakeAccount(loan.id), companyAccount(loan.borrowerId), stake, `loan:${loan.id}`);
  loan.status = "repaid";
}

/** equipmentFinance.purchase.cure binds the company: the switch on and the company a person's. */
const cureOn = (w: World, companyId: number): boolean => w.cfg.equipmentFinance.purchase.cure?.enabled === true && companyId > 0 && companyById(w, companyId).human;

/** equipmentFinance.purchase.cure: what a loan's missed payments left unpaid (PurchaseLoan.missedOwed), in all; 0 with none. */
export function missedOwedFd(loan: PurchaseLoan): number {
  const m = loan.missedOwed;
  return m ? m.interestFd + m.premiumFd + m.principalFd : 0;
}

/**
 * equipmentFinance.purchase.cure: a loan in default inside its week, the day of the next weekly check not yet passed (it
 * is paid by the end of PurchaseLoan.cureByDay). The lender takes no truck then, neither at the weekly check nor at a
 * delivery. False with the switch off and for a bot.
 */
export function inCureWeek(w: World, loan: PurchaseLoan): boolean {
  return loan.status === "defaulted" && loan.cureByDay !== undefined && dayOf(w.t, w.cfg) <= loan.cureByDay && cureOn(w, loan.borrowerId);
}

/** equipmentFinance.purchase.cure: what restoring a loan costs: what its missed payments left unpaid, the late fee (lateFeeShare of it), and the sum. */
export function cureCost(w: World, loan: PurchaseLoan): { owedFd: number; feeFd: number; dueFd: number } {
  const owedFd = missedOwedFd(loan);
  const feeFd = owedFd * (w.cfg.equipmentFinance.purchase.cure?.lateFeeShare ?? 0);
  return { owedFd, feeFd, dueFd: owedFd + feeFd };
}

/** A sum asked for, rounded up to the whole FD, and a sum held, rounded down: the words never show the two equal when the one falls short. */
const asked = (fd: number) => fmtInt(Math.ceil(fd - 0.005));
const held = (fd: number) => fmtInt(Math.floor(Math.max(0, fd) + 0.005));

/**
 * equipmentFinance.purchase.cure (Jeff, 2026-12-01, item 6): the borrower restores its loan in default, inside the week
 * (inCureWeek), paying from cash what the missed payments left unpaid and the late fee. The interest, the risk premium and
 * the principal go to the sinks a payment on time puts them in, the fee to the loan interest's; the balance stands where
 * every payment made on time would have left it. The loan is active again with no misses, its next payment due at the next
 * weekly check; the credit record takes the payment as late. Null when done, else why not.
 */
export function cureLoan(w: World, c: Company, loanId: number): string | null {
  const loan = w.purchaseLoans.find((l) => l.id === loanId);
  if (!loan || loan.borrowerId !== c.id) return "no such loan";
  if (!cureOn(w, c.id)) return "the lender doesn't restore a loan in default";
  if (loan.status !== "defaulted") return "the loan isn't in default";
  if (!inCureWeek(w, loan)) return loan.cureByDay !== undefined ? `the day to restore this loan, day ${loan.cureByDay}, has passed` : "the day to restore this loan has passed";
  const acct = companyAccount(c.id);
  const { feeFd, dueFd } = cureCost(w, loan);
  const cash = w.ledger.balance(acct);
  if (cash + 0.005 < dueFd) return `Restoring this loan costs ${asked(dueFd)} FD: what its missed payments left unpaid, plus the late fee. You have ${held(cash)} FD in cash.`;
  const m = loan.missedOwed ?? { interestFd: 0, premiumFd: 0, principalFd: 0 };
  if (m.premiumFd > 0.005) {
    w.ledger.post(w.t, acct, "sink:loan_risk", m.premiumFd, `loan:${loan.id}`);
    premiumPaid(w, m.premiumFd);
  }
  if (m.interestFd > 0.005) w.ledger.post(w.t, acct, "sink:loan_interest", m.interestFd, `loan:${loan.id}`);
  const carried = m.principalFd > 0.005 ? w.ledger.post(w.t, acct, "sink:loan_principal", m.principalFd, `loan:${loan.id}`) : 0;
  if (feeFd > 0.005) w.ledger.post(w.t, acct, "sink:loan_interest", feeFd, `loan:${loan.id}`);
  w.purchaseLending.interestFd += m.interestFd + m.premiumFd + feeFd;
  loan.principalFd -= m.interestFd + m.premiumFd + m.principalFd;
  countPrincipal(w, loan, carried);
  loan.missed = 0;
  delete loan.missedOwed;
  delete loan.cureByDay;
  loan.status = "active";
  recordPayment(c, dueFd, true);
  repaidIfClear(w, loan);
  return null;
}

/**
 * equipmentFinance.lenderHoldsTruck: what paying a purchase loan off before its term ends costs today: its balance and a
 * week's interest on it, at the loan's credit rate and the borrower's risk premium, as the weekly payment charges them; and
 * the stake that comes back.
 */
export function payOffCost(w: World, loan: PurchaseLoan): { balanceFd: number; interestFd: number; premiumFd: number; dueFd: number; stakeFd: number } {
  const balanceFd = loan.principalFd;
  const interestFd = balanceFd * loan.weeklyRate;
  const premiumFd = balanceFd * riskPremium(w, companyById(w, loan.borrowerId)).rate;
  return { balanceFd, interestFd, premiumFd, dueFd: balanceFd + interestFd + premiumFd, stakeFd: w.ledger.balance(loanStakeAccount(loan.id)) };
}

/**
 * equipmentFinance.lenderHoldsTruck, for a person's company: the borrower pays its purchase loan off from cash before its
 * term ends (payOffCost). The loan is repaid, its stake goes back, and the lender holds the truck no longer. A loan in
 * default is restored first (cureLoan); one whose truck isn't delivered yet waits for it.
 */
export function payOffLoan(w: World, c: Company, loanId: number): string | null {
  const loan = w.purchaseLoans.find((l) => l.id === loanId);
  if (!loan || loan.borrowerId !== c.id || (loan.status !== "active" && loan.status !== "defaulted")) return "no such loan";
  if (!lenderHoldsOn(w, c.id)) return "the lender takes a loan's payments weekly";
  if (loan.status === "defaulted") return "the loan is in default: restore it first";
  if (loan.truckId === 0) return "its truck isn't delivered yet";
  const acct = companyAccount(c.id);
  const { balanceFd, interestFd, premiumFd, dueFd } = payOffCost(w, loan);
  const cash = w.ledger.balance(acct);
  if (cash + 0.005 < dueFd) return `Paying off this loan costs ${asked(dueFd)} FD: its balance plus a week's interest. You have ${held(cash)} FD in cash.`;
  if (premiumFd > 0.005) {
    w.ledger.post(w.t, acct, "sink:loan_risk", premiumFd, `loan:${loan.id}`);
    premiumPaid(w, premiumFd);
  }
  if (interestFd > 0.005) w.ledger.post(w.t, acct, "sink:loan_interest", interestFd, `loan:${loan.id}`);
  const carried = balanceFd > 0.005 ? w.ledger.post(w.t, acct, "sink:loan_principal", balanceFd, `loan:${loan.id}`) : 0;
  w.purchaseLending.interestFd += interestFd + premiumFd;
  loan.principalFd = 0;
  countPrincipal(w, loan, carried);
  loan.missed = 0;
  if (loan.missedOwed) delete loan.missedOwed;
  repaidIfClear(w, loan);
  return null;
}

/** A risk premium paid outside the weekly check, in the reports' tally (riskStats). */
function premiumPaid(w: World, fd: number): void {
  let t = riskTally.get(w);
  if (!t) riskTally.set(w, (t = { premiumFd: 0, payingWeeks: 0, breachWeeks: 0, covenantDefaults: 0 }));
  t.premiumFd += fd;
}

/**
 * equipmentFinance.purchase.seizeAtDelivery (the director's ruling 6d of 2026-12-14; Jeff, 2026-12-01, item 6): the
 * defaulted loan whose truck the lender takes at the delivery that truck has just made (trips.ts deliver), for a person's
 * company; undefined for a bot, a loan not in default, and with the switch off.
 */
export function loanToSeizeAtDelivery(w: World, truck: Truck): PurchaseLoan | undefined {
  if (!seizeAtDeliveryOn(w, truck.companyId)) return undefined;
  return w.purchaseLoans.find((l) => l.status === "defaulted" && l.truckId === truck.id && l.borrowerId === truck.companyId && !inCureWeek(w, l));
}

/** equipmentFinance.purchase.seizeAtDelivery binds the company: the switch on and the company a person's. */
const seizeAtDeliveryOn = (w: World, companyId: number): boolean => w.cfg.equipmentFinance.purchase.seizeAtDelivery === true && companyId > 0 && companyById(w, companyId).human;

/**
 * equipmentFinance.purchase.seizeAtDelivery: a load booked ahead for a truck the lender takes (seize, at the weekly check
 * or at a delivery) goes back on the board as any load put back (safety.ts reopenLoad), with no claim on the carrier and
 * no mark on its record. The load put back, if any.
 */
function aheadBackOnBoard(w: World, truck: Truck): Load | undefined {
  const next = truck.nextLoadId !== undefined ? w.loads.get(truck.nextLoadId) : undefined;
  delete truck.nextLoadId;
  if (next === undefined || next.status !== "assigned" || next.truckId !== truck.id) return undefined;
  delete next.ahead;
  delete next.aheadByHand;
  delete next.byHand;
  delete next.releaseAsk;
  reopenLoad(w, next);
  return next;
}

/**
 * The lender takes a defaulted loan's truck at its market value once it's idle at a hub (a truck still on
 * order, or gone, leaves only the stake). The stake covers what the truck doesn't; the rest is written
 * off, and any value over what's owed goes back to the borrower. equipmentFinance.purchase.seizeAtDelivery, for a person's
 * company: also at the truck's delivery (trips.ts deliver), the truck standing idle there; and, at either, a load booked
 * ahead for the truck goes back on the board with no claim (aheadBackOnBoard).
 */
export function seize(w: World, loan: PurchaseLoan): void {
  if (loan.truckId === 0) {
    if (w.orders.some((o) => o.id === loan.orderId)) return; // still at the dealer: wait for it
    closePurchaseLoan(w, loan, true);
    return;
  }
  const truck = truckById(w, loan.truckId);
  if (truck.companyId !== loan.borrowerId) {
    // equipmentFinance.lenderHoldsTruck: a person's loan is never closed as lost while its truck runs in another fleet. A
    // tractor the borrower leased out comes back from the lessee, the lease ended with nothing owed on its term, once it
    // stands idle at a hub, and is taken as any other; till then the loan waits.
    if (!lenderHoldsOn(w, loan.borrowerId) || truck.companyId === 0 || truck.status === "retired") {
      closePurchaseLoan(w, loan, true);
      return;
    }
    if (truck.lessorId !== loan.borrowerId || (truck.status !== "idle" && truck.status !== "parked")) return;
    const lesseeId = truck.companyId;
    if (endPlayerLease(w, truck, true) !== null) return;
    w.listener?.({ kind: "notice", companyId: lesseeId, topic: "fleet", text: `The lender took back Truck ${truck.id}, leased from ${companyById(w, loan.borrowerId).name}, because its owner's loan is in default.`, tone: "bad", truckId: truck.id });
  }
  if (truck.status !== "idle" && truck.status !== "parked") return;
  const back = seizeAtDeliveryOn(w, loan.borrowerId) ? aheadBackOnBoard(w, truck) : undefined;
  const value = truckValue(w, truck);
  const owed = loan.principalFd;
  const covered = Math.min(value, loan.principalFd);
  loan.principalFd -= covered;
  if (value - covered > 0.01) w.ledger.post(w.t, "faucet:npc_finance", companyAccount(loan.borrowerId), value - covered, `seized:${loan.id}`);
  loan.seized = true;
  closePurchaseLoan(w, loan, true);
  // Off the borrower's books; the lender sells it on away from this market.
  detachTruck(w, truck);
  truck.status = "retired";
  w.purchaseLending.seized++;
  // Client batch 8a item 19 (the borrower: two trucks went without a word): the borrower hears it on the day, with the
  // figures as they stood. A listener line only; nothing in the world reads it.
  w.listener?.({ kind: "notice", companyId: loan.borrowerId, topic: "fleet", text: seizedNotice(truck.id, loan.missed, owed, covered, value - covered), tone: "bad", truckId: truck.id });
  if (back) w.listener?.({ kind: "notice", companyId: loan.borrowerId, topic: "board", text: `Load #${back.id}, booked ahead for Truck ${truck.id}, is back on the board because the lender took the truck. You don't owe a claim.`, tone: "info", truckId: truck.id });
}

/** The lender's notice (the writer may reword it): the truck, what the loan owed, what the truck's value covered, what came back. */
export function seizedNotice(truckId: number, missed: number, owedFd: number, coveredFd: number, backFd: number): string {
  // The writer's lines (writer-client8a-2026-11-10.md section 1): what seize() does, said whole, including what's written
  // off and the stake that comes back.
  const rest = owedFd - coveredFd;
  const tail =
    backFd > 0.5
      ? ` The truck was worth ${fmtInt(backFd)} FD more than the loan. You got that back, along with the loan's stake.`
      : rest > 0.5
        ? ` The truck covered ${fmtInt(coveredFd)} FD of it. The rest, ${fmtInt(rest)} FD, came out of the loan's stake and then your cash. Any stake left over came back to you, and anything they didn't cover was written off.`
        : " The loan's stake came back to you.";
  const after = missed > 0 ? ` after ${missed} missed ${missed === 1 ? "payment" : "payments"}` : "";
  return `The lender took Truck ${truckId}${after}. You still owed ${fmtInt(owedFd)} FD on its loan, which is now closed.${tail}`;
}

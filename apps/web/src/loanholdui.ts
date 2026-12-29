import { activeLoanOn, companyAccount, lenderHoldsOn, loanFloorFd, loanHoldBlock, loansOwedOn, payOffCost, purchaseLoanOn, tradeInLoanBlock, type Truck, type World } from "@lanes/engine";
import { PENDING } from "./copy-pending.js";
import { fdFull } from "./format.js";
import { truckWordsIn } from "./trucknos.js";

/**
 * Page batch P32, item A: a truck with a loan on it is the lender's until the loan is paid off
 * (equipmentFinance.lenderHoldsTruck). The page reads the engine's sentences and figures (finance.ts loanHoldBlock,
 * loansOwedOn; market.ts loanFloorFd; dealerships.ts tradeInLoanBlock; purchaseLoans.ts payOffCost); with the switch off,
 * or for a bot, each reader answers null or 0 and the screens say what they said before.
 */

/** A sum asked for, rounded up to the whole FD, and a sum held, rounded down, as purchaseLoans.ts payOffLoan words them. */
const askedFd = (fd: number): string => fdFull(Math.ceil(fd - 0.005));
const heldFd = (fd: number): string => fdFull(Math.floor(Math.max(0, fd) + 0.005));

/** An engine's sentence with the truck by the player's number, or null. */
const said = (w: World, text: string | null): string | null => (text === null ? null : truckWordsIn(w, text));

/** Why the owner may not offer this truck for lease or scrap it (finance.ts loanHoldBlock), or null. */
export const loanHeld = (w: World, t: Truck): string | null => (t.companyId ? said(w, loanHoldBlock(w, t.companyId, t)) : null);

/**
 * The id of the truck's loan row on Finance (ui/panels/Finance.tsx gives each loan row this id): its purchase loan's,
 * else its Equipment Finance loan's; "fin-loans", the card, with none.
 */
export function loanAnchor(w: World, truckId: number): string {
  const pl = purchaseLoanOn(w, truckId);
  if (pl) return loanRowId("purchase", pl.id);
  const fl = activeLoanOn(w, truckId);
  return fl ? loanRowId("equipment", fl.id) : "fin-loans";
}
export const loanRowId = (kind: "purchase" | "equipment", id: number): string => `fin-loan-${kind}-${id}`;

/**
 * Sell's listing (ui/panels/Fleet.tsx, confirmspecs.ts sell): at the truck's value, its floor 60% of it, or where the
 * engine's floor for the truck's loans (market.ts loanFloorFd) is higher, that floor in whole FD, rounded up (never over
 * the asking price). `shut` when even the asking price is under the loans' floor: what the loans owe and what a sale at
 * the value brings after the market's fee. `loanFloorFd` 0 where the usual floor stands.
 */
export function sellPlan(w: World, t: Truck, valueFd: number, truckNo: number): { floorFd: number; loanFloorFd: number; shut: string | null } {
  const usual = valueFd * 0.6;
  const lf = t.companyId ? loanFloorFd(w, t.companyId, t) : 0;
  if (!(lf > usual)) return { floorFd: usual, loanFloorFd: 0, shut: null };
  if (valueFd + 0.005 < lf) {
    const owed = loansOwedOn(w, t.id);
    return { floorFd: usual, loanFloorFd: 0, shut: PENDING.sellShutLoan(truckNo, askedFd(owed), fdFull(Math.round(valueFd)), heldFd(valueFd * (1 - w.cfg.usedMarket.feePct))) };
  }
  const floorFd = Math.min(valueFd, Math.ceil(lf - 0.005));
  return { floorFd, loanFloorFd: floorFd, shut: null };
}

/** Trade in, the best offer refused for the loans on the truck (dealerships.ts tradeInLoanBlock): the engine's sentence, or null. */
export const tradeInHeld = (w: World, t: Truck, offerFd: number): string | null => (t.companyId ? said(w, tradeInLoanBlock(w, t.companyId, t, offerFd)) : null);

/**
 * A listing's price path (market.ts stepListings: a cut of `stepFd` a week while the price stays at or over the floor): the
 * weeks it is cut and the lowest price it reaches.
 */
export function pricePath(askFd: number, floorFd: number, stepFd: number): { weeks: number; lowFd: number } {
  const weeks = stepFd > 0 ? Math.max(0, Math.floor((askFd - floorFd) / stepFd + 1e-9)) : 0;
  return { weeks, lowFd: askFd - weeks * stepFd };
}

/** An active purchase loan on a delivered truck that may be paid off today, what it costs, and what the company holds. */
export interface PayOff {
  loanId: number;
  truckId: number;
  /** Its balance and a week's interest (purchaseLoans.ts payOffCost). */
  dueFd: number;
  /** The stake that comes back. */
  stakeFd: number;
  /** Paid off, no loan is left on the truck: the owner may lease it out or scrap it. */
  frees: boolean;
  cashFd: number;
  /** How much more cash paying it off needs; 0 when cash covers it (payOffLoan refuses under the sum). */
  shortFd: number;
}

/**
 * Finance's pay-off row: null where the engine takes no such order (purchaseLoans.ts payOffLoan): the rule off, a bot, a
 * loan not active (one in default has its own row), its truck not yet delivered, the company being wound up.
 */
export function payOffOf(w: World, loanId: number): PayOff | null {
  const loan = w.purchaseLoans.find((l) => l.id === loanId);
  if (!loan || loan.status !== "active" || loan.truckId === 0 || !lenderHoldsOn(w, loan.borrowerId)) return null;
  if (w.companies[loan.borrowerId - 1]!.liquidatingSince !== null) return null;
  const { dueFd, stakeFd } = payOffCost(w, loan);
  const cashFd = w.ledger.balance(companyAccount(loan.borrowerId));
  return { loanId, truckId: loan.truckId, dueFd, stakeFd, frees: activeLoanOn(w, loan.truckId) === undefined, cashFd, shortFd: cashFd + 0.005 < dueFd ? dueFd - cashFd : 0 };
}

/** The pay-off's figures as the page says them: the sum (up), the stake (down; null under one FD), how much more is needed. */
export function payOffWords(x: PayOff): { sum: string; stake: string | null; more: string | null } {
  return { sum: askedFd(x.dueFd), stake: x.stakeFd >= 0.5 ? heldFd(x.stakeFd) : null, more: x.shortFd > 0 ? askedFd(x.shortFd) : null };
}

/** pay_off_loan's refusals as a player reads them; the cash refusal is already the engine's full sentence. */
export function payOffRefusal(reason: string): string {
  const r = reason.toLowerCase();
  if (r.startsWith("no such loan")) return PENDING.payOffGone;
  if (r.startsWith("the lender takes a loan's payments weekly")) return PENDING.payOffWeekly;
  if (r.startsWith("the loan is in default")) return PENDING.payOffDefaulted;
  if (r.startsWith("its truck isn't delivered")) return PENDING.payOffOnOrder;
  if (r.startsWith("the company is being liquidated")) return PENDING.payOffWinding;
  return reason;
}

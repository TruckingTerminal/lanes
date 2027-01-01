/**
 * The fees (token.fees, off by default): what a person's carrier pays the studio to run, and what happens when it doesn't.
 *
 * Free to start. A person's carrier starts without authority to cash out: it hauls, but may not sell FD (token.ts sellFd)
 * and runs at most `includedTrucks` trucks (staking.ts truckCap). Filing authority (the order pay_fee with `file`) costs
 * the authority fee, `authorityUsd` grown from the company's first day by `interestPctMonth` a real month (`monthDays` game
 * days), compounded, with any week due paid alongside. The allowance its miles earned before it filed counts from then
 * (allowance.ts).
 *
 * Every week of `weekDays` game days from its first day the company owes `weekUsd`, and `extraTruckUsd` for each truck over
 * `includedTrucks` at the most it had in service at a day's end that week (idle and parked trucks count). The bill falls
 * due at the week's end; prepaid credit pays it first. With `dueFromCash` (its owner may switch it off for its own
 * company: set_fee_from_cash) what credit left of it is taken from the company's cash in FD at the day's price, split as
 * any fee paid in FD, if the cash covers all of it; else nothing is taken from the cash. A bill left unpaid is taken the
 * same way at the first day's end the cash covers all that is due, before a new bill falls due that midnight. No bill is
 * taken from the wallet's dollars but by the owner's own order. The feed is told of each bill paid from the cash.
 *
 * Unpaid means stop. While a bill is due and unpaid the company and its brokerage take no order but pay_fee, the orders
 * that bring it its own money to pay with and the settings that move no money (feeOrderRefusal, actions.ts); its trucks
 * bid on, book and run empty to nothing (board.ts), its contracts dispatch nothing (contracts.ts), its brokerage takes no
 * tender (freight.ts), neither hires (labor.ts), no contract is offered to it or signed for it (contracts.ts), its
 * open lease offers are withdrawn and none is taken (playerLeases.ts), and its businesses and facilities serve only its
 * own trucks (feeIdle); loads already booked are delivered, drivers due days off still go home, and the game's own bills
 * run on. Its waiting bridge requests do not clear (token.ts dailyBridge). Each week that falls due meanwhile is added to
 * what is due, with its own due day. When `liquidateAfterWeeks` bills in a row are unpaid, its authority is revoked and
 * barred until it comes back (a bar the safety rules had set is kept to the side) and the company liquidated
 * (solvency.ts startLiquidation: its trucks fire-sold on the lot at a falling price, its loans and leases settled as in
 * any liquidation), and a brokerage of its owner's with it, its licence revoked and barred the same way. With
 * `repostContracts` its active contracts end and each is offered again to another carrier at the origin market. From
 * then until it comes back it and its brokerage take no order but pay_fee (and set_pro, a test world's). Once the
 * liquidation is over for both (its owned trucks and trailers sold, its tractors out on lease back, nothing of theirs on
 * the lot or on order, no broker load open, and the wait done) the company is shut: its month's fuel tax is charged, and
 * from then, every day while it stays closed, what each of the two holds over the paper it owes is forfeited, its waiting
 * bridge requests with it: `forfeitBurnShare` burned and the rest to the haul pot (allowance.ts), which pays the companies
 * that are paid up by the loaded mile. Spend-only FD forfeited stays spend-only where the pot pays it. FD from the opening
 * auction that lands in a company closed for fees at the token's launch, or in the brokerage wound up with it, is kept
 * from the forfeit for `shutAuctionGraceDays` game days, counted from the shut where that comes later; so is FD it pays
 * them at the midnight that closes them. What a closure would forfeit today, and what it would keep back for paper, is
 * read before it (feeClosureForfeit).
 *
 * A closed company comes back (pay_fee) once it is shut by paying the weeks it left unpaid, each with interest from its
 * due day, and `comebackUsd`: from the FD it holds, and what that doesn't cover from the wallet's dollars at the day's
 * price, before and after the token's launch alike (a debt it keeps rides along); it buys no FD. What the getters name is
 * what is taken (feeComebackPay). A comeback is not a bankruptcy: nothing it owes is written off (solvency.ts refile with
 * keepDebts), and it and its brokerage start again, the carrier without authority, its authority fee and its weeks counted
 * from that day. If a bar the safety rules set before the liquidation still runs, the comeback ends the closure only: the
 * authority stays revoked until that bar ends and the usual refile restarts it; a company barred for good can't come back,
 * and its brokerage stays closed.
 *
 * A stop doesn't hold the insolvency count (solvency.ts checkSolvency): the weekly check runs for a stopped company and
 * its brokerage as for any other, whether and whenever the bill is paid, and one beyond `insolvency.debtLimitFd` for
 * `insolvency.weeksInDebt` checks is wound up for its debts. A closure does hold it: closed for fees, both are in
 * liquidation until the comeback, and no check counts for a company in liquidation.
 * A company wound up for its debts, or with its authority revoked, keeps what it owes in fees through the wind-up: a
 * bill unpaid when it starts stays due, the week that ends as it starts falls due (windUpWeek), no week falls due during
 * it, and feeState and the other getters answer for it all along. Its owner may pay the bills due meanwhile (pay_fee), and
 * weeks ahead, with nothing from the company: from the FD of the owner's brokerage, while that may send its carrier money
 * by the ordinary rule (brokerage.ts capitalHeld), over what the restart would call back from it today
 * (insolvency.capitalCallBack), and the rest of a bill from the wallet's dollars (feeWindUpFunds, feeBillPay). Paid, the
 * brokerage works again at once. No day's end takes a fee from a brokerage's FD, and outside such a wind-up pay_fee takes
 * none from it either. A filing and Pro wait for the restart (windUpHolds). Barred for good it has none, and after its
 * wind-up's first midnight no bill falls due: it files no authority, buys no Pro and pays no weeks ahead. It starts again
 * without authority when it restarts, its authority fee owed again at its next cash-out with interest from that day, its
 * weeks from that day, and a bill still unpaid still due.
 *
 * Weeks may be paid ahead (pay_fee with `prepayWeeks`): whole weeks at today's bill, `prepay.discountPct` off when
 * `prepay.discountFromWeeks` or more are paid at once (else at the full price), up to `prepay.maxWeeks` weeks of credit,
 * which is held at face value, drawn first at each bill, and never refunded.
 *
 * At the token's launch (feesAtLaunch) the haul pot's whole balance is counted spend-only, and paid out as such from then.
 * With `launchEndsBetaPaid` what was paid ahead in FD before it ends there: the credit, Pro's weeks past the one running
 * (pro.ts proAtLaunch) and the filing, the authority fee then owed again with interest from the launch day; a part paid in
 * dollars stays.
 *
 * Fees are paid in FD at the day's price (feePriceUsd) or in dollars, as `payIn` allows. A bill due paid in FD by the
 * order is paid as a comeback is: from the FD the company holds, and the rest from the wallet's dollars at the day's
 * price (feeBillPay names it; for a company being wound up, its brokerage's FD in the place of its own); a filing, weeks
 * ahead and a bill due in an order that buys Pro too take FD only. Of FD paid, `burnShare` is burned and the rest held in
 * the studio's account (FEES_HELD), never sold. Of dollars paid, `burnShare` buys FD back to burn (the treasury's buyback
 * queue; before launch, the seed escrow) and the rest is the studio's revenue. `cashOutFeePct` of the dollars a person's
 * company takes out through the bridge is the studio's revenue too.
 *
 * The state (World.fees) is made the first time the rule runs and travels in the world's checkpoint. A person's carrier's
 * account opens when it is founded (world.ts formCompany); a company already in the world when the rule is switched on
 * has its account opened by the day's end, and starts its weeks and its authority fee's interest that day. Only
 * repostContracts draws, from the contracts' stream. With the switch off nothing is written and every company plays as
 * before.
 */
import { dpow } from "@lanes/data";
import { allowanceFiled, HAUL_POT } from "./allowance.js";
import { tractorScrapFd } from "./assets.js";
import { callBackDueFd, capitalHeld, partnerOf } from "./brokerage.js";
import { businessesOf } from "./businesses.js";
import { reserveAccount, reserveFd, reserveHeldFd, reserveOn, reserveOutAccount } from "./cashReserve.js";
import { dayOf } from "./clock.js";
import { repostContracts } from "./contracts.js";
import { stockRefundFd } from "./dealerships.js";
import { ordersOf, trailerPrice, trailerValue, truckValue } from "./dealer.js";
import { facilitiesOf } from "./demand.js";
import { settleFuelTax } from "./fuelTax.js";
import { depositorValue, loansOwedOn, POOL_ACCOUNT, poolCash } from "./finance.js";
import { companyAccount } from "./ledger.js";
import { leasedOut, ownsTruck } from "./playerLeases.js";
import { poolDepositorValue, poolLineCash } from "./pools.js";
import { PERMANENT_BAR } from "./safety.js";
import { bondHeld, brokerApFd, cashNowRate, contractAccount, HOLDER_POOL } from "./receivables.js";
import { settlementShare } from "./settlement.js";
import { leaseDepositFd, liquidationHolds, refile, settlesFully, startLiquidation } from "./solvency.js";
import { exitAccount, lockedStakeFd, locksOn, stakeAccount } from "./staking.js";
import { airdropAtLiquidation, bridgeAccount } from "./token.js";
import { trailerScrapFd, trailersOf } from "./trailers.js";
import type { Action, Company, Listing, PoolLine, TruckOrder } from "./types.js";
import { detachTruck, loanStakeAccount, purchaseLoanOn, type World } from "./world.js";

/** The studio's account: the part of the FD fees paid that isn't burned, held and never sold. */
export const FEES_HELD = "studio:fees";
/** The exchange pool's FD account (token.ts EXCHANGE_ACCOUNT; token.ts imports this module). */
const POOL = "co:pool:exchange";

/**
 * Auction FD kept from a closed company's forfeit through its days of grace, the last of them the day before `until`:
 * shutAuctionGraceDays from its landing, or from the shut where that comes later (null until the shut).
 */
export interface AuctionHold {
  fd: number;
  until: number | null;
}

/** A person's carrier's fee account (World.fees.co). */
export interface FeeAccount {
  /** The game day the next week's bill falls due (at the end of the day before it). */
  next: number;
  /** Dollars due and unpaid; while over 0 the company is stopped. */
  dueUsd: number;
  /** The part of the bill due for trucks over includedTrucks. */
  dueExtraUsd: number;
  /** The most trucks in service at a day's end in the billing week so far. */
  peak: number;
  /** Bills unpaid in a row, the one due now included (0 when nothing is due). */
  unpaid: number;
  /** Authority filed (its fee paid); false until the company files, and again after a restart or a comeback. */
  auth: boolean;
  /** The day the authority fee's interest runs from. */
  authFrom: number;
  /** Prepaid credit, dollars at face value. */
  credit: number;
  /** In a liquidation now. */
  liq: boolean;
  /** Liquidated for unpaid fees and not come back; shut: its liquidation is over and its leased truck handed back. */
  closed: boolean;
  shut: boolean;
  /** The bills left unpaid at the liquidation, [dollars, due day]: the comeback pays them with interest. */
  owed: [number, number][];
  /** The weekly bills due and unpaid now, [dollars after credit, due day], oldest first (they add up to dueUsd). */
  bills: [number, number][];
  /** The bar the authority had when the fee liquidation began (Company.authority.barredUntil; null: it wasn't revoked). */
  bar: number | null;
  /** The owner's brokerage, wound up with it at its liquidation for fees, and the bar its licence had then (as `bar`). */
  bro?: number;
  broBar?: number | null;
  /** Paid so far: dollars, FD and the dollars the FD stood for, and weekly bills paid. */
  paidUsd: number;
  paidFd: number;
  paidFdUsd: number;
  weeksPaid: number;
  /** The owner switched off taking its bills from its cash (dueFromCash; set_fee_from_cash). Absent: on. */
  cashOff?: true;
  /** FD from the opening auction that landed in it while it was closed for fees or at the midnight that closed it, and in the brokerage wound up with it. */
  held?: AuctionHold;
  broHeld?: AuctionHold;
  /** Before the token's launch: the part of the credit paid ahead in dollars, and the authority filed with dollars (launchEndsBetaPaid keeps both). */
  creditUsd?: number;
  authUsd?: true;
}

/** The world's state for the fees (World.fees). */
export interface FeesState {
  co: Record<number, FeeAccount>;
  /** Spend-only FD in the haul pot from forfeits: a payout from the pot carries its share of it, locked again at the payee. */
  potLockedFd: number;
  /** The studio's dollar revenue from fees: what wasn't spent buying FD back, and the cash-out fee. */
  revenueUsd: number;
  /**
   * The last price (dollars an FD) a fee paid in FD was counted at: feePriceUsd's fallback while the pool has none. A fee
   * paid before the token's launch leaves the price it would have had without fees.betaPriceUsd (reservePriceUsd).
   */
  lastPriceUsd?: number;
  /** What the opening auction paid each company not closed for fees, by company id, from the launch to that midnight's fees (dailyFees), which hold it for one they close. */
  landed?: Record<number, number>;
}

export const feesOn = (w: World): boolean => w.cfg.token.fees?.enabled === true;

const state = (w: World): FeesState => (w.fees ??= { co: {}, potLockedFd: 0, revenueUsd: 0 });
const cents = (x: number) => Math.round(x * 100) / 100;
/** Up and down to the cent, the quotient first rounded to a millionth so a float's last bit (10.21 / 0.01 = 1021.0000000000001) moves no cent. */
const centsUp = (x: number) => Math.ceil(Math.round(x * 1e6) / 1e4) / 100;
const centsDown = (x: number) => Math.floor(Math.round(x * 1e6) / 1e4) / 100;

/** The billing week in game days, at least 1. */
export const feeWeekDays = (w: World): number => Math.max(1, w.cfg.token.fees.weekDays || 1);
/** The interest month in game days, at least 1. */
const monthDays = (w: World): number => Math.max(1, w.cfg.token.fees.monthDays || 1);

/** A company the fees fall on: a person's carrier still trading. */
function feePayer(c: Company): boolean {
  return c.human === true && c.role === "carrier" && c.liquidatingSince === null && c.windingDownDay === undefined && c.retiredDay === undefined;
}

/**
 * A person's carrier being wound up for its debts or with its authority revoked, not for unpaid fees (feeOwed's `windUp`),
 * whose account the fees have opened: pay_fee takes its bills and weeks ahead, nothing of them from it (feeWindUpFunds).
 */
function inWindUp(w: World, c: Company): boolean {
  if (!feesOn(w) || c.human !== true || c.role !== "carrier" || c.liquidatingSince === null || c.retiredDay !== undefined) return false;
  const r = w.fees?.co[c.id];
  return r !== undefined && !r.closed;
}

/** Its authority revoked for good: a carrier that doesn't restart from its wind-up. */
const barredForGood = (c: Company): boolean => c.authority.status === "revoked" && c.authority.barredUntil !== null && c.authority.barredUntil >= PERMANENT_BAR;

/**
 * Why a carrier files no authority and buys no Pro (pro.ts payWithPro) while it is wound up for its debts or with its
 * authority revoked: it waits for its restart, or, barred for good, has none. Null at any other time (closed for unpaid
 * fees included).
 */
export function windUpHolds(w: World, c: Company): string | null {
  if (c.liquidatingSince === null || feeRecord(w, c)?.closed === true) return null;
  return barredForGood(c) ? "the company is barred for good: it can't file its authority or buy Pro" : "the company is being liquidated: filing its authority or buying Pro has to wait for its restart";
}

/** The person's carrier whose fees a company goes by: itself, or a person's brokerage's carrier. */
function carrierOf(w: World, c: Company): Company {
  if (c.role === "broker" && c.human === true && c.partnerId !== undefined) return w.companies[c.partnerId - 1] ?? c;
  return c;
}

/** Trucks in service: owned or leased, not retired. */
function trucksIn(w: World, c: Company): number {
  let n = 0;
  for (const t of w.trucksByCompany.get(c.id) ?? []) if (t.status !== "retired") n++;
  return n;
}

/** The person's carrier whose fee account, authority and bills a company goes by (itself, or a brokerage's carrier); null for a company that pays no fees. */
export function feeFiler(w: World, c: Company): Company | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  return x.human === true && x.role === "carrier" ? x : null;
}

/** At a person's carrier's founding (world.ts formCompany): its fee account opens, so its first bill's day is fixed from its first day. */
export function openFeeAccount(w: World, c: Company): void {
  if (feePayer(c) && feesOn(w)) account(w, c);
}

/** The company's account, opened on first use: its weeks and its authority fee's interest from its first day the fees see. */
function account(w: World, c: Company): FeeAccount {
  const s = state(w);
  const from = Math.max(c.createdDay, dayOf(w.t, w.cfg));
  return (s.co[c.id] ??= { next: from + feeWeekDays(w), dueUsd: 0, dueExtraUsd: 0, peak: trucksIn(w, c), unpaid: 0, auth: false, authFrom: from, credit: 0, liq: false, closed: false, shut: false, owed: [], bills: [], bar: null, paidUsd: 0, paidFd: 0, paidFdUsd: 0, weeksPaid: 0 });
}

/** A bill's items [dollars, day] with interest on `day`, and without, to the cent. */
function withInterest(w: World, items: readonly [number, number][], day: number): { usd: number; principal: number } {
  const k = w.cfg.token.fees;
  const g = 1 + k.interestPctMonth / 100;
  let usd = 0;
  let principal = 0;
  for (const [x, d] of items) {
    principal += x;
    usd += x * dpow(g, Math.max(0, day - d) / monthDays(w));
  }
  return { usd: cents(usd), principal: cents(principal) };
}

/** A weekly bill and its parts: `baseUsd` (weekUsd) and extraTruckUsd for each of `trucks` over includedTrucks. */
export interface FeeBill {
  usd: number;
  baseUsd: number;
  trucks: number;
  extraTrucks: number;
  extraUsd: number;
}

/** The weekly bill for `trucks` trucks in service. */
function billParts(w: World, trucks: number): FeeBill {
  const k = w.cfg.token.fees;
  const extraTrucks = Math.max(0, trucks - k.includedTrucks);
  const extraUsd = cents(k.extraTruckUsd * extraTrucks);
  return { usd: cents(k.weekUsd + extraUsd), baseUsd: k.weekUsd, trucks, extraTrucks, extraUsd };
}

/** Today's weekly bill: on the trucks in service now. */
const weekBill = (w: World, c: Company): number => billParts(w, trucksIn(w, c)).usd;

/** The company's fee account (null with the fees off or before the fees first saw it). Read only. */
export function feeRecord(w: World, c: Company): Readonly<FeeAccount> | null {
  return feesOn(w) ? (w.fees?.co[c.id] ?? null) : null;
}

/**
 * Dollars due and unpaid now, a person's carrier being wound up for its debts included: the bill stands through the
 * wind-up and after it until it is paid (0 with the fees off, before its first bill, closed for fees, or for a company
 * that pays none).
 */
export function feeDueUsd(w: World, c: Company): number {
  if (!feesOn(w) || c.human !== true || c.role !== "carrier" || c.retiredDay !== undefined) return 0;
  const r = w.fees?.co[c.id];
  return r && !r.closed ? r.dueUsd : 0;
}

/** A bill is due and unpaid: the company's trucks take no load. */
export function feeParked(w: World, c: Company): boolean {
  return feeDueUsd(w, c) > 0.005;
}

/** The fee account of the person's carrier a company goes by while it is stopped (a bill unpaid) or closed for fees, else null. */
function holding(w: World, c: Company): FeeAccount | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  if (x.human !== true || x.role !== "carrier" || x.retiredDay !== undefined) return null;
  const r = w.fees?.co[x.id];
  return r && (r.closed || r.dueUsd > 0.005) ? r : null;
}

/**
 * The person's carrier a company goes by (itself, or a brokerage's carrier) is stopped for a bill unpaid, or closed for
 * fees from its liquidation until its comeback: the company takes no order but those feeOrderRefusal lets through, no load,
 * no tender and no hire.
 */
export function feeCeased(w: World, c: Company): boolean {
  return holding(w, c) !== null;
}

/**
 * The orders that bring a stopped company (not a closed one) its own money to pay with, each into its own account: none
 * moves FD out of it or starts work. Its Reserve, an invoice cashed, a cash-out taken back, FD bought, its pool deposits,
 * its stake, its Equipment Finance deposit and the rest of its airdrop.
 */
const FUNDING: ReadonlySet<Action["type"]> = new Set<Action["type"]>(["wait", "reserve_withdraw", "cash_invoice", "cancel_withdrawal", "buy_fd", "withdraw_pool", "unstake_fd", "withdraw_finance", "claim_airdrop_now"]);
/** The settings a stopped company (not a closed one) may change: none moves money or adds a truck, and the stop keeps them from starting work. */
const SETTINGS: ReadonlySet<Action["type"]> = new Set<Action["type"]>(["set_compliance", "set_standing_orders", "set_auto_staff", "set_vetting", "set_night_stop", "standing_seen", "set_fee_from_cash"]);

/**
 * Why the fees refuse a company's order, or null (actions.ts). Stopped, it and its brokerage may pay, bring their own
 * money in (FUNDING; bid_auction while the token isn't live), move capital from the brokerage to the carrier that owes,
 * and change the settings that move no money (SETTINGS). Closed for fees, pay_fee and set_pro only until the comeback,
 * which pay_fee pays from the FD the company holds and the wallet's dollars, so it buys no FD.
 */
export function feeOrderRefusal(w: World, c: Company, a: Action): string | null {
  const r = holding(w, c);
  if (!r || a.type === "pay_fee" || a.type === "set_pro") return null;
  const own = carrierOf(w, c) === c;
  if (r.closed) return own ? "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" : "its carrier was liquidated for unpaid fees";
  if (FUNDING.has(a.type) || SETTINGS.has(a.type) || (a.type === "bid_auction" && w.token.launchDay === null) || (a.type === "transfer_capital" && !own)) return null;
  return own ? "a fee is due: pay it first" : "its carrier has a fee due";
}

/** What could come to a company's cash now, from each source a stop leaves open (feeMoneyFrom). */
export interface FeeMoneyFrom {
  /** Its Reserve withdrawn now, all of it: in its cash at the end of `day` (cashReserve.settleDays on). 0 with the Reserve off. */
  reserve: { fd: number; day: number };
  /** Withdrawn from the Reserve already and on its way: the sum, and the day's end the last of it lands. Null when none. */
  reserveComing: { fd: number; day: number } | null;
  /** Its invoices that may be cashed now, each less its cash-now fee (receivables.ts cashNowRate), and how many. */
  invoices: { fd: number; count: number };
  /** Its cash-outs waiting on the bridge, taken back now, less the burn for taking them back. */
  cashOutsFd: number;
  /** A carrier's: what its brokerage may move to it now, the moving fee paid on top from the brokerage's cash. */
  brokerageFd: number;
  /**
   * Its stake that no lock holds, taken back (token.staking; 0 with it off): the usual way, `fd` in its cash at the end of
   * `day` at the soonest (the exit queue's daily limit can make it later); at once, `nowFd`, the instant haircut burned.
   */
  stake: { fd: number; day: number; nowFd: number };
  /** Stake taken back already and in the exit queue: the sum, and the day the last of it is due. Null when none. */
  stakeComing: { fd: number; day: number } | null;
  /** Its Equipment Finance deposit withdrawn now, as far as the pool's cash goes: in its cash at once. */
  financeFd: number;
  /** Each lending pool it holds units in, withdrawn now: their value now, in its cash at the end of `day` at the soonest (the pool's daily exit limit can make it later). */
  pools: { line: PoolLine; fd: number; day: number }[];
  /** Pool units withdrawn already and waiting: their value now, and the day the last is due. Null when none. */
  poolsComing: { fd: number; day: number } | null;
  /** The rest of its airdrop claimed now, less the haircut: in its cash at once (`day` today), or queued behind the supply ceiling (`day` null). 0 with the logbook on. */
  airdrop: { fd: number; day: number | null };
}

/**
 * What could come to a company's cash now, one figure per source a stop leaves open: the Reserve after its delay, its
 * invoices cashed now less the fee, its cash-outs taken back less the burn, (a carrier's) its brokerage's cash less the
 * moving fee, its stake (the usual way after the exit days, or now less the haircut), its Equipment Finance deposit, its
 * pool deposits after their exit days, and the rest of its airdrop less the haircut. A source the company's state refuses
 * now (closed for fees, being wound up, under its stake) reads 0. A company being wound up pays no fee from its own cash,
 * whatever comes to it (feeWindUpFunds). Read only. Null with the fees off.
 */
export function feeMoneyFrom(w: World, c: Company): FeeMoneyFrom | null {
  if (!feesOn(w)) return null;
  const day = dayOf(w.t, w.cfg);
  const open = (a: Action) => feeOrderRefusal(w, c, a) === null;
  const out: FeeMoneyFrom = {
    reserve: { fd: 0, day: day + w.cfg.cashReserve.settleDays },
    reserveComing: null,
    invoices: { fd: 0, count: 0 },
    cashOutsFd: 0,
    brokerageFd: 0,
    stake: { fd: 0, day: day + w.cfg.token.staking.exitDays, nowFd: 0 },
    stakeComing: null,
    financeFd: 0,
    pools: [],
    poolsComing: null,
    airdrop: { fd: 0, day },
  };
  moneyFromHoldings(w, c, day, open, out);
  if (reserveOn(w)) {
    const fd = Math.floor(reserveFd(w, c.id) * 100) / 100;
    if (fd > 0.005 && open({ type: "reserve_withdraw", fd })) out.reserve.fd = fd;
    const coming = c.reserveOut ?? [];
    if (coming.length > 0) out.reserveComing = { fd: cents(coming.reduce((a, x) => a + x.fd, 0)), day: Math.max(...coming.map((x) => x.day)) };
  }
  for (const r of w.receivables) {
    if (r.holder !== c.id || !open({ type: "cash_invoice", receivableId: r.id })) continue;
    const rate = cashNowRate(w, c, r);
    if (typeof rate === "string") continue;
    out.invoices.fd += r.amountFd * (1 - rate);
    out.invoices.count++;
  }
  out.invoices.fd = cents(out.invoices.fd);
  if (w.cfg.token.bridge.enabled && c.withdrawals.length > 0 && open({ type: "cancel_withdrawal" })) {
    const held = w.ledger.balance(bridgeAccount(c.id));
    out.cashOutsFd = cents(held - Math.floor(held * w.cfg.token.bridge.cancelBurn * 100) / 100);
  }
  const b = c.role === "carrier" ? partnerOf(w, c) : null;
  if (b && b.role === "broker" && b.partnerId === c.id && capitalHeld(w, b) === null) {
    const fd = Math.floor((w.ledger.balance(companyAccount(b.id)) / (1 + w.cfg.brokerage.transferFeePct)) * 100) / 100;
    if (fd > 0.005 && feeOrderRefusal(w, b, { type: "transfer_capital", fd }) === null) out.brokerageFd = fd;
  }
  return out;
}

/** feeMoneyFrom's sources the company holds: its stake, its Equipment Finance deposit, its pool deposits and its airdrop. */
function moneyFromHoldings(w: World, c: Company, day: number, open: (a: Action) => boolean, out: FeeMoneyFrom): void {
  const st = w.cfg.token.staking;
  if (st.enabled) {
    // As unstake_fd takes it without breaking a lock: the stake no lock holds, never below what a bond backs.
    let free = c.stakedFd - (locksOn(w) ? lockedStakeFd(w, c) : 0);
    if (bondHeld(w, c)) free = Math.min(free, c.stakedFd - brokerApFd(w, c.id));
    const fd = Math.round(Math.max(0, Math.min(free, c.stakedFd, w.ledger.balance(stakeAccount(c.id)))) * 100) / 100;
    if (fd > 0.005 && open({ type: "unstake_fd", fd, instant: false })) {
      const whole = Math.round(fd * 100);
      out.stake = { fd, day: day + st.exitDays, nowFd: (whole - Math.round(whole * st.instantHaircut)) / 100 };
    }
    if (c.unstaking.length > 0) out.stakeComing = { fd: cents(c.unstaking.reduce((a, e) => a + e.fd, 0)), day: Math.max(...c.unstaking.map((e) => e.day)) };
  }
  const fin = Math.min(depositorValue(w, c.id), poolCash(w));
  if (fin > 0.01 && open({ type: "withdraw_finance", amountFd: fin })) out.financeFd = cents(fin);
  if (w.cfg.token.pools.enabled) {
    let coming = 0;
    let last = -1;
    for (const line of Object.keys(w.pools) as PoolLine[]) {
      const fd = Math.floor(poolDepositorValue(w, line, c.id) * 100) / 100;
      if (fd > 0.005 && open({ type: "withdraw_pool", line, amountFd: fd })) out.pools.push({ line, fd, day: day + w.cfg.token.pools.exitDays });
      const p = w.pools[line];
      const price = p.totalShares > 0 ? poolLineCash(w, line) / p.totalShares : 1;
      for (const e of p.exiting) {
        if (e.companyId !== c.id) continue;
        coming += e.shares * price;
        last = Math.max(last, e.day);
      }
    }
    if (last >= 0) out.poolsComing = { fd: cents(coming), day: last };
  }
  const a = c.airdrop;
  if (a && !w.cfg.token.airdrop.logbook.enabled && a.weeksLeft > 0 && !a.claimedEarly && open({ type: "claim_airdrop_now" })) {
    const left = a.totalFd - a.unlockedFd - a.forfeitedFd;
    const fd = cents(left - left * w.cfg.token.airdrop.instantClaimHaircut);
    if (fd > 0.005) out.airdrop = { fd, day: w.token.ceiling.holding ? null : day };
  }
}

/**
 * A business or facility whose owner (a person's company) is stopped or closed for fees serves only the owner's own
 * trucks (`buyerId`): to anyone else it is as if it weren't there, so it earns nothing; its upkeep runs on. False with the
 * fees off.
 */
export function feeIdle(w: World, ownerId: number, buyerId?: number): boolean {
  if (!feesOn(w) || !(ownerId > 0) || ownerId === buyerId) return false;
  const o = w.companies[ownerId - 1];
  return o !== undefined && o.human === true && holding(w, o) !== null;
}

/** The company (or its brokerage's carrier) hasn't filed authority: it may not sell FD and runs at most includedTrucks trucks. */
export function feeFree(w: World, c: Company): boolean {
  if (!feesOn(w)) return false;
  const x = carrierOf(w, c);
  if (x.human !== true || x.role !== "carrier") return false;
  const r = w.fees?.co[x.id];
  return r ? !r.auth : true;
}

/**
 * The truck limit before filing, for an order that adds a truck (buy_asset, buy_listing, lease_truck, take_lease): its
 * own refusal while the trucks in service and the tractors on order reach includedTrucks; null when it may (`replaces`:
 * the truck takes the free path's leased truck's place) or when the company has filed.
 */
export function feeTruckRefusal(w: World, c: Company, replaces = false): string | null {
  if (replaces || c.role !== "carrier" || !feeFree(w, c)) return null;
  const n = w.cfg.token.fees.includedTrucks;
  const onOrder = w.orders.filter((o) => o.companyId === c.id && o.kind !== "trailer").length;
  return trucksIn(w, c) + onOrder >= n ? `until you file your authority you can run ${n} trucks` : null;
}

/** The trucks a carrier may run under the fees (staking.ts truckCap): includedTrucks without authority, else no limit. */
export function feeTruckLimit(w: World, c: Company): number {
  return c.role === "carrier" && feeFree(w, c) ? w.cfg.token.fees.includedTrucks : Infinity;
}

/** Liquidated for unpaid fees, the liquidation over and the authority revoked: the company may come back (pay_fee), unless barred for good. */
export function feeClosed(w: World, c: Company): boolean {
  const r = feesOn(w) ? w.fees?.co[c.id] : undefined;
  return r?.closed === true && r.shut && c.authority.status === "revoked";
}

/**
 * Paid up today: a person's carrier trading, its authority not revoked, not closed for fees and nothing due. Only these are
 * paid from the haul pot while the fees are on (allowance.ts). With the fees off, every company is.
 */
export function feePaidUp(w: World, c: Company): boolean {
  if (!feesOn(w)) return true;
  if (!feePayer(c) || c.authority.status === "revoked") return false;
  if (w.fees?.co[c.id]?.closed === true) return false;
  return !feeParked(w, c);
}

/** The company's waiting bridge requests stay waiting: no authority, stopped, or closed for fees. */
export function feeBridgeHeld(w: World, c: Company): boolean {
  if (!feesOn(w)) return false;
  return feeFree(w, c) || feeCeased(w, c) || w.fees?.co[carrierOf(w, c).id]?.closed === true;
}

/**
 * Dollars an FD, for a fee paid in FD. Once the token is live: the pool's price; while the pool has none (no dollars or no
 * FD in it), the last price a fee was counted at, else the launch's price. Before: fees.betaPriceUsd where it is set (over
 * 0), else the auction's reserve price, else the catalogue's reference price. The config's launch price stands in last, so
 * a fee in FD always has a price (0 only if every one of those is 0). fees.floorPriceUsd, over 0, is the least it is once
 * the token is live, whichever of them gives it.
 */
export function feePriceUsd(w: World): number {
  if (w.token.launchDay !== null) return Math.max(livePriceUsd(w), w.cfg.token.fees?.floorPriceUsd ?? 0);
  const set = w.cfg.token.fees?.betaPriceUsd ?? 0;
  return set > 0 ? set : reservePriceUsd(w);
}

/** feePriceUsd once the token is live, before fees.floorPriceUsd. */
function livePriceUsd(w: World): number {
  const fd = w.ledger.balance(POOL);
  if (fd > 0 && w.token.poolUsd > 0) return w.token.poolUsd / fd;
  const last = w.fees?.lastPriceUsd ?? 0;
  if (last > 0) return last;
  if (w.token.launchPriceUsd > 0) return w.token.launchPriceUsd;
  return referencePriceUsd(w);
}

/** feePriceUsd before the token's launch without fees.betaPriceUsd: the auction's reserve price, else the reference price. */
function reservePriceUsd(w: World): number {
  const a = w.cfg.token.launch.auction;
  return a.enabled && a.reservePriceUsd > 0 ? a.reservePriceUsd : referencePriceUsd(w);
}

/** The catalogue's reference price, else the config's launch price. */
function referencePriceUsd(w: World): number {
  const ref = w.cfg.token.catalogue.usdWindow.referencePriceUsd;
  return ref > 0 ? ref : Math.max(0, w.cfg.token.launch.priceUsd);
}

/** The FD that pays `usd` of fees now, rounded up to the cent (Infinity only when feePriceUsd is 0). */
export function feeFdFor(w: World, usd: number): number {
  const p = feePriceUsd(w);
  return p > 0 ? centsUp(usd / p) : Infinity;
}

/** The authority fee a company that hasn't filed would pay today, with its interest: null when it has filed or pays none. */
export function feeAuthority(w: World, c: Company): { usd: number; principalUsd: number; sinceDay: number } | null {
  if (!feesOn(w) || c.role !== "carrier" || !feeFree(w, c)) return null;
  const r = w.fees?.co[c.id];
  if (r?.closed) return null;
  const since = r ? r.authFrom : Math.max(c.createdDay, dayOf(w.t, w.cfg));
  const v = withInterest(w, [[w.cfg.token.fees.authorityUsd, since]], dayOf(w.t, w.cfg));
  return { usd: v.usd, principalUsd: v.principal, sinceDay: since };
}

/** A company closed for fees that may come back some day (not barred for good): its account. */
function closedAccount(w: World, c: Company): FeeAccount | null {
  const r = feesOn(w) ? w.fees?.co[c.id] : undefined;
  return r?.closed === true && !(r.bar !== null && r.bar >= PERMANENT_BAR) ? r : null;
}

/**
 * What a company closed for fees would pay to come back today: the bills it left unpaid with interest to today, and
 * comebackUsd. It answers while the company is still being liquidated too (the price grows by the interest until it pays;
 * feeComebackDay says from when it may). Null if it isn't closed for fees or is barred for good.
 */
export function feeComebackUsd(w: World, c: Company): number | null {
  const r = closedAccount(w, c);
  if (!r) return null;
  return cents(withInterest(w, r.owed, dayOf(w.t, w.cfg)).usd + w.cfg.token.fees.comebackUsd);
}

/**
 * From when a company closed for fees may come back: today once its liquidation is over (feeClosed); while it is being
 * liquidated, the earliest day it may be over (the day after its start + insolvency.restartAfterDays; later if its fleet
 * isn't sold by then, as the fire sale goes). Null if it isn't closed for fees or is barred for good.
 */
export function feeComebackDay(w: World, c: Company): { day: number; now: boolean } | null {
  if (!closedAccount(w, c)) return null;
  const today = dayOf(w.t, w.cfg);
  if (feeClosed(w, c)) return { day: today, now: true };
  return { day: Math.max(today + 1, (c.liquidatingSince ?? today) + w.cfg.insolvency.restartAfterDays + 1), now: false };
}

/** What filing authority costs today: a closed company's comeback once it may, else the authority fee with interest and any bill due. 0 for a company that has filed, or one being liquidated for fees. */
export function feeFileUsd(w: World, c: Company): number {
  const back = feeClosed(w, c) ? feeComebackUsd(w, c) : null;
  if (back !== null) return back;
  const a = feeAuthority(w, c);
  return a ? cents(a.usd + feeDueUsd(w, c)) : 0;
}

/** The share of a person's company's cash-out dollars taken as the cash-out fee (0 when off). */
export function feeCashOutShare(w: World, c: Company): number {
  const k = w.cfg.token.fees;
  if (!feesOn(w) || !(k.cashOutFeePct > 0) || c.human !== true) return 0;
  return Math.min(1, k.cashOutFeePct / 100);
}

/** The cash-out fee on `usd` dollars leaving through the bridge (token.ts settleSale), to the cent, counted as the studio's revenue. */
export function cashOutFee(w: World, c: Company, usd: number): number {
  const share = feeCashOutShare(w, c);
  if (!(share > 0) || !(usd > 0)) return 0;
  const cut = Math.min(usd, cents(usd * share));
  state(w).revenueUsd += cut;
  return cut;
}

/** What a cash-out would cost in fees today, before the FD leaves: the authority fee with interest (not yet filed), the bill due, and the share of the dollars taken. */
export function cashOutFees(w: World, c: Company): { usd: number; authorityUsd: number; dueUsd: number; cashOutPct: number } {
  const authority = feeAuthority(w, carrierOf(w, c))?.usd ?? 0;
  const due = feeDueUsd(w, carrierOf(w, c));
  return { usd: cents(authority + due), authorityUsd: authority, dueUsd: due, cashOutPct: feeCashOutShare(w, c) * 100 };
}

/**
 * The company's prepaid credit, the whole weeks it covers at today's bill, and the due day it first falls short of one
 * at that bill (feeCreditCover reads the coming bill and the launch too); null with the fees off or before its account
 * opens.
 */
export function feeCredit(w: World, c: Company): { usd: number; weeks: number; runsOutDay: number } | null {
  const r = feeRecord(w, c);
  if (!r) return null;
  const bill = weekBill(w, c);
  const weeks = bill > 0 ? Math.floor((r.credit + 1e-9) / bill) : 0;
  return { usd: cents(r.credit), weeks, runsOutDay: r.next + weeks * feeWeekDays(w) };
}

/**
 * This week's bill so far (a brokerage: its carrier's): `peak` on the most trucks in service at a day's end this week or
 * today, whichever is more (the bill if the week ended today), and `today` on today's trucks. Null with the fees off or
 * for a company that pays none.
 */
export function feeWeekBill(w: World, c: Company): { peak: FeeBill; today: FeeBill } | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  if (!feePayer(x)) return null;
  const now = trucksIn(w, x);
  return { peak: billParts(w, Math.max(w.fees?.co[x.id]?.peak ?? 0, now)), today: billParts(w, now) };
}

/**
 * The day the token's launch starts (step.ts launches it at that midnight, before the midnight's fees), while what was
 * paid ahead in FD is to end at it (launchEndsBetaPaid); null once it has launched, or with none of it to end.
 */
function launchEndsOn(w: World): number | null {
  const { token, time } = w.cfg;
  if (!token.enabled || w.token.launchDay !== null || token.fees.launchEndsBetaPaid !== true) return null;
  return Math.max(dayOf(w.t, w.cfg) + 1, Math.round(token.betaYears * time.daysPerSeason));
}

/**
 * The credit held that a bill falling due on `day` would find: all of it, or from the launch on (launchEndsOn) the part
 * paid in dollars.
 */
function creditOn(w: World, r: Readonly<FeeAccount> | undefined, day: number): number {
  const launch = launchEndsOn(w);
  return r === undefined ? 0 : launch !== null && day >= launch ? Math.min(r.credit, r.creditUsd ?? 0) : r.credit;
}

/** How far the credit paid ahead reaches (feeCreditCover). */
export interface FeeCreditCover {
  /** The day of the first bill it would not pay in full. */
  day: number;
  /** What would be left to pay of the coming bill, in dollars (0 when the credit pays all of it). */
  comingLeftUsd: number;
  /** The token's launch is what ends it: the credit paid in FD that ends there would have paid the bill of `day`. */
  launchEnds: boolean;
}

/**
 * How far the credit held reaches (a brokerage: its carrier's), with `moreUsd` of it bought today, at face value, in `pay`
 * (payIn's, FD unless it is "usd"): over the coming bill, on the week's peak trucks (feeNextDraw), and the weeks after at
 * today's bill, the part paid in FD drawn first and ended by the token's launch (launchEndsBetaPaid). A bill unpaid now
 * isn't counted: it is paid before weeks ahead are. For a company being wound up the bills are those after its restart,
 * if that comes as soon as it can. `moreUsd` counts up to the room left to pay ahead (feePrepayRoom). Null with the fees
 * off, for a company that pays none or is barred for good, and when no bill would use the credit up.
 */
export function feeCreditCover(w: World, c: Company, moreUsd = 0, pay: "usd" | "fd" = feePayIn(w)): FeeCreditCover | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  const wind = inWindUp(w, x);
  if (!feePayer(x) && (!wind || barredForGood(x))) return null;
  const today = dayOf(w.t, w.cfg);
  const wd = feeWeekDays(w);
  const r = w.fees?.co[x.id];
  const bill = weekBill(w, x);
  // The coming bill and the day of the one after it. A wind-up's first midnight still bills a week that ends at it.
  const after = wind && (r!.liq || r!.next > today + 1);
  let day = after ? (r!.liq ? r!.next : windUpNext(w, x, today)) : (r?.next ?? Math.max(x.createdDay, today) + wd);
  let next = wind && !after ? windUpNext(w, x, today + 1) : day + wd;
  let asks = after ? bill : billParts(w, Math.max(r?.peak ?? 0, trucksIn(w, x))).usd;
  const launch = launchEndsOn(w);
  const more = moreUsd > 0 ? Math.min(moreUsd, feePrepayRoom(w, x)?.usd ?? 0) : 0;
  let inUsd = Math.min(r?.credit ?? 0, r?.creditUsd ?? 0) + (pay === "usd" ? more : 0);
  let inFd = (r?.credit ?? 0) + more - inUsd;
  let ended = 0;
  let comingLeftUsd: number | null = null;
  for (;;) {
    if (launch !== null && day >= launch) {
      ended += inFd;
      inFd = 0;
    }
    const left = Math.max(0, cents(asks - inFd - inUsd));
    comingLeftUsd ??= left;
    if (left > 0.005) return { day, comingLeftUsd, launchEnds: ended > 0 && cents(left - ended) <= 0.005 };
    if (!(bill > 0.005)) return null;
    const fromFd = Math.min(inFd, asks);
    inFd -= fromFd;
    inUsd = Math.max(0, inUsd - (asks - fromFd));
    asks = bill;
    day = next;
    next += wd;
  }
}

/**
 * The next bill (a brokerage: its carrier's): its day and what it will ask after the credit that day finds (creditOn),
 * on the week's peak trucks (feeWeekBill); a bill due now is reported as due today. Before the company's account opens
 * (at the end of its first day the fees see it trading) the day is the one it will be: its first day + weekDays, or for
 * a company already there when the fees were switched on, today + weekDays. Null with the fees off or for a company
 * that pays none (in a liquidation with nothing due, closed or no person's carrier), when it can't be known.
 */
export function feeNextDue(w: World, c: Company): { day: number; usd: number; overdue: boolean } | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  const due = feeDueUsd(w, x);
  if (due > 0.005) return { day: dayOf(w.t, w.cfg), usd: due, overdue: true };
  if (!feePayer(x)) return null;
  const r = w.fees?.co[x.id];
  const next = r ? r.next : Math.max(x.createdDay, dayOf(w.t, w.cfg)) + feeWeekDays(w);
  return { day: next, usd: Math.max(0, cents(feeWeekBill(w, x)!.peak.usd - creditOn(w, r, next))), overdue: false };
}

/** Where a company stands with its fees (a brokerage: its carrier's). */
export type FeeState = "none" | "paidUp" | "dueSoon" | "stopped" | "liquidated";

/**
 * "liquidated": closed for unpaid fees (in its liquidation or after); "stopped": a bill due and unpaid (being wound up for
 * its debts too: it stays due until its owner pays it, then or after the restart); "dueSoon": the next bill falls due
 * within a real day (weekDays / 7 game days) and the credit doesn't cover it; "paidUp": otherwise; "none": the fees are
 * off, or the company is no person's carrier or brokerage, or isn't trading and has nothing due.
 */
export function feeState(w: World, c: Company): FeeState {
  if (!feesOn(w)) return "none";
  const x = carrierOf(w, c);
  if (x.human !== true || x.role !== "carrier") return "none";
  if (w.fees?.co[x.id]?.closed === true) return "liquidated";
  if (feeParked(w, x)) return "stopped";
  if (!feePayer(x)) return "none";
  const next = feeNextDue(w, x)!;
  return next.usd > 0.005 && next.day - dayOf(w.t, w.cfg) <= feeWeekDays(w) / 7 ? "dueSoon" : "paidUp";
}

/** What the company owes and why (a brokerage: its carrier's); null with the fees off or for a company that pays none, isn't closed and has nothing due. */
export interface FeeOwed {
  /** Due now and unpaid (the company is stopped while it is over 0), and the day the oldest bill unpaid fell due. */
  dueUsd: number;
  dueDay: number | null;
  /** Each bill due now, oldest first: dollars (after credit) and its due day. */
  dueWeeks: { usd: number; dueDay: number }[];
  /** The bills due: the weeks' fees, the trucks over includedTrucks in them and their part, and the prepaid credit they took. */
  weekUsd: number;
  trucksOver: number;
  trucksUsd: number;
  creditUsedUsd: number;
  /** Bills unpaid in a row (liquidateAfterWeeks of them liquidate the company). */
  unpaidInARow: number;
  /**
   * Being wound up now, for its debts or with its authority revoked: what is due stays due until it is paid, no week falls
   * due meanwhile, and pay_fee takes nothing from the company for it (feeWindUpFunds).
   */
  windUp: boolean;
  /** The authority fee at the first cash-out, its interest, and the day the interest runs from (null once filed). */
  authorityUsd: number;
  authorityInterestUsd: number;
  authoritySinceDay: number | null;
  /**
   * A company closed for fees (in its liquidation or after): each bill left unpaid with its interest today and its due
   * day, what coming back costs today, and from when it may come back (feeComebackDay; `now` once its liquidation is over).
   */
  unpaidWeeks: { usd: number; interestUsd: number; dueDay: number }[];
  comebackUsd: number | null;
  comebackDay: { day: number; now: boolean } | null;
}

export function feeOwed(w: World, c: Company): FeeOwed | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  const k = w.cfg.token.fees;
  const r = w.fees?.co[x.id];
  const closed = r?.closed === true;
  const due = feeDueUsd(w, x);
  if (!closed && !feePayer(x) && !(due > 0.005)) return null;
  const day = dayOf(w.t, w.cfg);
  const trucksUsd = due > 0.005 ? (r?.dueExtraUsd ?? 0) : 0;
  const bills = due > 0.005 && r ? r.bills : [];
  const weekUsd = due > 0.005 ? k.weekUsd * Math.max(1, bills.length) : 0;
  const auth = feeAuthority(w, x);
  return {
    dueUsd: due,
    dueDay: due > 0.005 && r ? (bills[0]?.[1] ?? r.next - feeWeekDays(w)) : null,
    dueWeeks: bills.map(([usd, d]) => ({ usd, dueDay: d })),
    weekUsd,
    trucksOver: k.extraTruckUsd > 0 ? Math.round(trucksUsd / k.extraTruckUsd) : 0,
    trucksUsd,
    creditUsedUsd: due > 0.005 ? Math.max(0, cents(weekUsd + trucksUsd - due)) : 0,
    unpaidInARow: due > 0.005 ? Math.max(1, r?.unpaid ?? 0) : 0,
    windUp: !closed && x.liquidatingSince !== null,
    authorityUsd: auth?.principalUsd ?? 0,
    authorityInterestUsd: auth ? cents(auth.usd - auth.principalUsd) : 0,
    authoritySinceDay: auth?.sinceDay ?? null,
    unpaidWeeks: closed ? r!.owed.map(([usd, d]) => { const v = withInterest(w, [[usd, d]], day); return { usd: v.usd, interestUsd: cents(v.usd - v.principal), dueDay: d }; }) : [],
    comebackUsd: closed ? feeComebackUsd(w, x) : null,
    comebackDay: closed ? feeComebackDay(w, x) : null,
  };
}

/** A listing on the used lot: its price now and its next weekly drop (market.ts stepListings), or that it leaves the lot then. */
export interface LotListing {
  listingId: number;
  truckId: number;
  trailerId: number;
  sellerId: number;
  /** "fireSale": a company being liquidated; "repossession": Equipment Finance's; "owner": an owner's own listing. */
  kind: "fireSale" | "repossession" | "owner";
  /** The seller was closed for unpaid fees (its liquidation's fire sale). */
  feeClosure: boolean;
  /** The ask it was listed at (null for a listing made before the fees were on). */
  startAskFd: number | null;
  askFd: number;
  floorFd: number;
  /** The game day the price next drops (at that day's end), and the price then; null: it leaves the lot that day. */
  nextDropDay: number;
  nextAskFd: number | null;
}

/** The used lot's open listings, oldest first: each one's price now and its next drop. None with the fees off. */
export function lotListings(w: World): LotListing[] {
  if (!feesOn(w)) return [];
  const day = dayOf(w.t, w.cfg);
  const nextDropDay = day + ((6 - (day % 7) + 7) % 7); // the weekly step runs at the end of each day d with (d + 1) % 7 === 0
  const out: LotListing[] = [];
  for (const l of w.listings) {
    if (l.status !== "open") continue;
    const feeClosure = l.sellerId !== 0 && w.fees?.co[l.sellerId]?.closed === true;
    out.push({ listingId: l.id, truckId: l.truckId, trailerId: l.trailerId, sellerId: l.sellerId, kind: lotKind(w, l), feeClosure, startAskFd: l.startAskFd ?? null, askFd: l.askFd, floorFd: l.floorFd, nextDropDay, nextAskFd: l.stepFd > 0 && l.askFd - l.stepFd >= l.floorFd ? l.askFd - l.stepFd : lotHolds(w, l) ? l.askFd : null });
  }
  return out;
}

function lotKind(w: World, l: Listing): LotListing["kind"] {
  if (l.sellerId === 0) return "repossession";
  return w.companies[l.sellerId - 1]?.liquidatingSince !== null ? "fireSale" : "owner";
}

/** A dealership's own used lot holds a trade-in at its floor until it sells (market.ts stepListings). */
function lotHolds(w: World, l: Listing): boolean {
  if (l.sellerId === 0 || l.trailerId) return false;
  const seller = w.companies[l.sellerId - 1];
  const truck = w.trucks[l.truckId - 1];
  return seller !== undefined && seller.liquidatingSince === null && truck !== undefined && truck.companyId === 0;
}

/** `usd` dollars of fees taken from the company's wallet and split: burnShare buys FD back to burn, the rest is revenue. */
function chargeUsd(w: World, c: Company, r: FeeAccount, usd: number): void {
  c.usd.wallet -= usd;
  c.usd.in += usd;
  const buy = usd * w.cfg.token.fees.burnShare;
  state(w).revenueUsd += usd - buy;
  if (w.token.launchDay !== null) {
    w.token.treasury.usd += buy;
    w.token.treasury.buybackQueueUsd += buy;
  } else w.token.treasury.seedEscrowUsd += buy;
  r.paidUsd += usd;
}

/** What pays the fees of a company being wound up (feeWindUpFunds). */
export interface FeeWindUpFunds {
  /** The owner's brokerage, or null with none. */
  brokerageId: number | null;
  /** The FD of its cash that pay_fee may take now, over `callBackFd`; 0 while it may not send money (`held`). */
  fd: number;
  /**
   * What the carrier's restart would call back from it if it came today (insolvency.capitalCallBack), which no fee takes;
   * 0 for a carrier barred for good, which doesn't restart.
   */
  callBackFd: number;
  /** Why the brokerage may not send its carrier money now (brokerage.ts capitalHeld), or null. */
  held: string | null;
}

/**
 * What pays the fees of a person's carrier (a brokerage: its carrier's) while it is wound up for its debts or with its
 * authority revoked, with the wallet's dollars: its owner's brokerage's FD, when that may send its carrier money by the
 * ordinary rule. Nothing of the carrier's own does. Read only. Null at any other time.
 */
export function feeWindUpFunds(w: World, c: Company): FeeWindUpFunds | null {
  const x = carrierOf(w, c);
  if (!inWindUp(w, x)) return null;
  const b = partnerOf(w, x);
  if (!b || b.role !== "broker" || b.partnerId !== x.id || b.retiredDay !== undefined) return { brokerageId: null, fd: 0, callBackFd: 0, held: null };
  const callBackFd = barredForGood(x) ? 0 : callBackDueFd(w, x);
  const held = capitalHeld(w, b);
  return { brokerageId: b.id, fd: held === null ? Math.max(0, centsDown(w.ledger.balance(companyAccount(b.id)) - callBackFd)) : 0, callBackFd, held };
}

/**
 * pay_fee's refusal in a wind-up when `u` and the wallet's dollars don't cover it; `ahead`: weeks ahead in FD, which
 * take no dollars.
 */
function windUpShort(u: FeeWindUpFunds, ahead: boolean): string {
  if (u.brokerageId === null) return ahead ? "during its liquidation, a company's weeks ahead are paid in FD by its brokerage, and it has none" : "not enough dollars";
  if (u.held !== null) {
    const why = u.held.replace(/^the (company|brokerage)/, "it");
    return ahead ? `its brokerage can't pay now: ${why}` : `not enough dollars, and its brokerage can't pay now: ${why}`;
  }
  return `not enough FD in its brokerage${u.callBackFd > 0 ? " over the capital to be called back" : ""}${ahead ? "" : " or dollars"}`;
}

/**
 * How `due` dollars of fees would be paid now, and why not (`refusal`), changing nothing; chargeFee takes exactly this.
 * In dollars: `usd` from the wallet. In FD: `fd` at the day's `price`, `inFd` of it from the account of the company
 * `fromId` (its own; being wound up, its brokerage's: feeWindUpFunds), of which `reserveFd` more must stay (what the same
 * order pays next: Pro, pro.ts). `withUsd` (a comeback, a bill due): the account pays what FD it holds over `reserveFd`
 * (none when it is below 0, so a debt rides along) and the wallet `usd`, the rest of `due` at the day's price to the cent
 * rounded up: with no FD held, `due` itself.
 */
interface FeeSplit {
  fd: number;
  fromId: number;
  inFd: number;
  usd: number;
  price: number;
  refusal: string | null;
}

function splitFee(w: World, c: Company, due: number, pay: "usd" | "fd", reserveFd = 0, withUsd = false): FeeSplit {
  const price = feePriceUsd(w);
  const u = feeWindUpFunds(w, c);
  const fromId = u?.brokerageId ?? c.id;
  if (pay === "usd") return { fd: 0, fromId, inFd: 0, usd: due, price, refusal: due > c.usd.wallet + 1e-9 ? "not enough dollars" : null };
  const fd = feeFdFor(w, due);
  if (!Number.isFinite(fd)) return { fd, fromId, inFd: 0, usd: 0, price, refusal: "FD has no dollar price right now" };
  const bal = u ? u.fd : w.ledger.balance(companyAccount(c.id));
  if (bal >= fd + reserveFd - 1e-9) return { fd, fromId, inFd: fd, usd: 0, price, refusal: null };
  const inFd = Math.max(0, centsDown(bal - reserveFd));
  if (!withUsd || (reserveFd > 0 && bal < reserveFd - 1e-9)) return { fd, fromId, inFd, usd: 0, price, refusal: u ? windUpShort(u, true) : "not enough FD" };
  const usd = centsUp(Math.max(0, due - inFd * price));
  return { fd, fromId, inFd, usd, price, refusal: usd > c.usd.wallet + 1e-9 ? (u ? windUpShort(u, false) : "not enough FD or dollars") : null };
}

/**
 * Takes `due` dollars of fees from the company in dollars or FD as splitFee splits it; the company's account counts it.
 * Of FD, burnShare burned and the rest held by the studio; of dollars (chargeUsd), burnShare to buy FD back and the rest
 * revenue. The feed is told of one paid in a wind-up: `weeks` bills due, or paid `ahead`.
 */
function chargeFee(w: World, c: Company, r: FeeAccount, due: number, pay: "usd" | "fd", reserveFd = 0, withUsd = false, told?: { ahead: boolean; weeks: number }): string | null {
  const k = w.cfg.token.fees;
  const s = splitFee(w, c, due, pay, reserveFd, withUsd);
  if (s.refusal) return s.refusal;
  if (told && inWindUp(w, c)) w.listener?.({ kind: "feePaidInWindUp", companyId: c.id, brokerageId: s.inFd > 0 ? s.fromId : null, ...told, usd: due, fromBrokerageFd: s.inFd, fromWalletUsd: s.usd, priceUsd: s.price });
  if (pay === "usd") {
    chargeUsd(w, c, r, s.usd);
    return null;
  }
  const acct = companyAccount(s.fromId);
  state(w).lastPriceUsd = w.token.launchDay === null ? reservePriceUsd(w) : s.price; // fees.betaPriceUsd counts for nothing after the launch
  const burn = cents(s.inFd * k.burnShare);
  const held = cents(s.inFd - burn);
  if (burn > 0) w.ledger.post(w.t, acct, "sink:buyback", burn, `fee:burn:${c.id}`);
  if (held > 0) w.ledger.post(w.t, acct, FEES_HELD, held, `fee:held:${c.id}`);
  r.paidFd += s.inFd;
  r.paidFdUsd += s.usd > 0 ? Math.max(0, cents(due - s.usd)) : due;
  if (s.usd > 0) chargeUsd(w, c, r, s.usd);
  return null;
}

/** What pay_fee would take today for a comeback (feeComebackPay) or for the bills due (feeBillPay). */
export interface FeeComebackPay {
  /** The price today: dollars (feeComebackUsd; for the bills due feeDueUsd), and FD at the day's price. */
  usd: number;
  fd: number;
  /**
   * What pay_fee takes for it: FD from the company's cash, or, for a company being wound up (feeWindUpFunds), FD from its
   * brokerage's cash and none from its own; and dollars from the wallet for the rest.
   */
  fromFd: number;
  fromBrokerageFd: number;
  fromWalletUsd: number;
  /** pay_fee would be taken now; else `refusal`, the words it would give. */
  now: boolean;
  refusal: string | null;
}

/**
 * What coming back would take today (a brokerage: its carrier's), as pay_fee would take it, in `pay` (payIn's, FD unless
 * it is "usd"): the FD the company holds first and the rest from the wallet's dollars at the day's price, the same before
 * and after the token's launch; and whether pay_fee would be taken now (not while the liquidation runs, nor with the
 * wallet short). Null with the fees off, for a company not closed for fees, or one barred for good.
 */
export function feeComebackPay(w: World, c: Company, pay: "usd" | "fd" = feePayIn(w)): FeeComebackPay | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  const usd = feeComebackUsd(w, x);
  if (usd === null) return null;
  return payToday(w, x, usd, pay, feeClosed(w, x) ? null : "the company is being liquidated for unpaid fees: it may come back once that is over");
}

/**
 * What pay_fee would take today for the bills due (a brokerage: its carrier's), in `pay` (payIn's, FD unless it is "usd"):
 * the FD the company holds first and the rest from the wallet's dollars at the day's price, as a comeback is paid (a debt
 * it has rides along); for a company being wound up, its brokerage's FD first (feeWindUpFunds) and none of its own; and
 * whether pay_fee would be taken now (not with the wallet short). A filing takes FD only, the bills with it (feeFileUsd),
 * and so does an order that buys Pro too. Null with the fees off or with nothing due.
 */
export function feeBillPay(w: World, c: Company, pay: "usd" | "fd" = feePayIn(w)): FeeComebackPay | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  const usd = feeDueUsd(w, x);
  return usd > 0.005 ? payToday(w, x, usd, pay, feePayer(x) || inWindUp(w, x) ? null : paysNoFee(x)) : null;
}

/** The way fees are paid unless an order says otherwise: FD, or dollars with payIn "usd". */
const feePayIn = (w: World): "usd" | "fd" => (w.cfg.token.fees.payIn === "usd" ? "usd" : "fd");

/** Why pay_fee refuses `pay` as a way to pay (payIn), or null. */
function payInRefusal(w: World, pay: "usd" | "fd"): string | null {
  const { payIn } = w.cfg.token.fees;
  return payIn === "either" || payIn === pay ? null : payIn === "usd" ? "fees are paid in dollars" : "fees are paid in FD";
}

/**
 * Why pay_fee refuses a company that isn't a payer now (feePayer), nor being wound up with a fee account (inWindUp),
 * nor closed for fees.
 */
const paysNoFee = (c: Company): string => (c.liquidatingSince !== null && c.role === "carrier" && c.human === true ? "the company is being liquidated: its fees are paid after its restart" : "this company pays no fees");

/** `usd` dollars of fees as pay_fee would take them today (splitFee, the wallet's dollars for what FD doesn't cover), refused for `why`, the way to pay or the wallet, in that order. */
function payToday(w: World, c: Company, usd: number, pay: "usd" | "fd", why: string | null): FeeComebackPay {
  const s = splitFee(w, c, usd, pay, 0, true);
  const refusal = why ?? payInRefusal(w, pay) ?? s.refusal;
  const own = s.fromId === c.id;
  return { usd, fd: pay === "usd" ? feeFdFor(w, usd) : s.fd, fromFd: own ? s.inFd : 0, fromBrokerageFd: own ? 0 : s.inFd, fromWalletUsd: s.usd, now: refusal === null, refusal };
}

/**
 * Room left to pay ahead (a brokerage: its carrier's; one being wound up too): maxWeeks of today's bill less the credit
 * held, and the whole weeks it takes. Null with the fees off, paying ahead off, or for a company that pays none or is
 * barred for good.
 */
export function feePrepayRoom(w: World, c: Company): { usd: number; weeks: number } | null {
  if (!feesOn(w) || !w.cfg.token.fees.prepay.enabled) return null;
  const x = carrierOf(w, c);
  if (!feePayer(x) && (!inWindUp(w, x) || barredForGood(x))) return null;
  const bill = weekBill(w, x);
  const room = Math.max(0, cents(w.cfg.token.fees.prepay.maxWeeks * bill - (w.fees?.co[x.id]?.credit ?? 0)));
  return { usd: room, weeks: bill > 0 ? Math.floor((room + 0.005) / bill) : 0 };
}

/** The share taken off `n` weeks paid ahead at once: discountPct from discountFromWeeks weeks on, else none. */
export function prepayDiscount(w: World, n: number): number {
  const p = w.cfg.token.fees.prepay;
  return n >= p.discountFromWeeks ? p.discountPct / 100 : 0;
}

/**
 * Prepaid weeks (pay_fee with prepayWeeks): `n` whole weeks at today's bill for the bill x n x (1 - discountPct/100), or
 * the bill x n when `n` is under discountFromWeeks, charged as any fee, all of it in FD (a company being wound up: its
 * brokerage's, feeWindUpFunds) or all of it in dollars; the credit is kept at face value. Refused while a bill is due, for
 * a company that pays none, for one barred for good (no bill would draw it), and past maxWeeks x today's bill of credit.
 */
function prepayFee(w: World, c: Company, pay: "usd" | "fd", closed: boolean, n: number, reserveFd: number): string | null {
  const k = w.cfg.token.fees;
  if (!k.prepay.enabled) return "fees can't be paid ahead";
  if (closed || (!feePayer(c) && !inWindUp(w, c))) return "this company pays no fees";
  if (barredForGood(c)) return "no bill falls due for a company barred for good: there are no weeks to pay ahead";
  if (!Number.isInteger(n) || n < 1) return "pay ahead in whole weeks";
  const r = account(w, c);
  if (r.dueUsd > 0.005) return "pay what's due before you pay ahead";
  const bill = weekBill(w, c);
  const face = cents(bill * n);
  if (r.credit + face > k.prepay.maxWeeks * bill + 0.005) return `pay at most ${k.prepay.maxWeeks} weeks ahead`;
  const cost = cents(face * (1 - prepayDiscount(w, n)));
  const err = cost > 0.005 ? chargeFee(w, c, r, cost, pay, reserveFd, false, { ahead: true, weeks: n }) : null;
  if (err) return err;
  r.credit = cents(r.credit + face);
  if (pay === "usd" && w.token.launchDay === null) r.creditUsd = cents((r.creditUsd ?? 0) + face);
  return null;
}

/** Credit drawn for a bill: the part paid in dollars before the launch (creditUsd) is drawn last. Returns what was drawn. */
function drawCredit(r: FeeAccount, usd: number): number {
  const draw = Math.min(r.credit, usd);
  r.credit = cents(r.credit - draw);
  if (r.creditUsd !== undefined) {
    r.creditUsd = Math.min(r.creditUsd, r.credit);
    if (!(r.creditUsd > 0.005)) delete r.creditUsd;
  }
  return draw;
}

/**
 * The order pay_fee: what is due, in dollars or FD as payIn allows; in FD, what the company holds pays first and the
 * wallet's dollars the rest (feeBillPay). `file`: a company without authority files it, paying the authority fee with its
 * interest and any bill due, all in the one way. A closed company comes back, paid as a bill due is (feeComebackPay). For
 * one being wound up the bills due and weeks ahead are taken, from its brokerage's FD and the wallet's dollars
 * (feeWindUpFunds), never from its own cash; a filing is not (windUpHolds). `prepayWeeks`: weeks paid ahead.
 * `reserveFd`: the order buys Pro too, this much FD after the fee (pro.ts payWithPro): it stays in the account or the fee
 * is refused, and a bill due takes FD only.
 */
export function payFee(w: World, c: Company, pay: "usd" | "fd", file = false, prepayWeeks?: number, reserveFd?: number): string | null {
  if (!feesOn(w)) return "there are no fees";
  const k = w.cfg.token.fees;
  const comeback = feeClosed(w, c);
  const was = w.fees?.co[c.id];
  if (was?.closed && !comeback) return "the company is being liquidated for unpaid fees: it may come back once that is over";
  if (comeback && was!.bar !== null && was!.bar >= PERMANENT_BAR) return "this account is barred for good";
  if (!feePayer(c) && !comeback) {
    if (!inWindUp(w, c)) return paysNoFee(c);
    if (file && prepayWeeks === undefined && !was!.auth) return windUpHolds(w, c);
  }
  const wrongPay = payInRefusal(w, pay);
  if (wrongPay) return wrongPay;
  if (prepayWeeks !== undefined) return prepayFee(w, c, pay, comeback, prepayWeeks, reserveFd ?? 0);
  const r = account(w, c);
  const day = dayOf(w.t, w.cfg);
  const filing = !comeback && !r.auth && file;
  const weekDue = filing && r.dueUsd > 0.005 ? r.dueUsd : 0;
  const authority = filing ? withInterest(w, [[k.authorityUsd, r.authFrom]], day) : null;
  // What is taken is what the getters name: the comeback's price (feeComebackUsd), the filing's (feeFileUsd), the bills due (feeDueUsd).
  const due = comeback ? feeComebackUsd(w, c)! : authority ? cents(authority.usd + weekDue) : r.dueUsd;
  if (!(due > 0.005)) return "nothing is due";
  // A comeback and a bill due are paid alike, before and after the launch: the FD it holds, the rest from the wallet's
  // dollars. A filing, and a bill due in an order that buys Pro too, take one or the other whole.
  const err = chargeFee(w, c, r, due, pay, reserveFd, comeback || (!filing && reserveFd === undefined), { ahead: false, weeks: Math.max(1, r.bills.length) });
  if (err) return err;
  if (weekDue > 0 || (!filing && !comeback)) r.weeksPaid += Math.max(1, r.bills.length);
  r.dueExtraUsd = 0;
  r.dueUsd = 0;
  r.bills = [];
  r.unpaid = 0;
  if (comeback) {
    r.weeksPaid += r.owed.length;
    r.owed = [];
    r.closed = false;
    r.shut = false;
    delete r.held;
    delete r.broHeld;
    delete r.authUsd;
    const bar = r.bar;
    r.bar = null;
    bringBack(w, r, day);
    if (bar !== null && day < bar) {
      // A bar the safety rules set still runs: the closure ends, and the authority stays revoked until that bar ends and
      // the usual refile restarts the company (safety.ts dailySafety), its weeks then counted from its restart.
      c.authority.barredUntil = bar;
      return null;
    }
    // Back without authority: the bar lifted and a new authority, nothing it owes written off (solvency.ts refile with
    // keepDebts); the authority fee and the weeks count from today.
    r.liq = false;
    r.auth = false;
    r.authFrom = day;
    r.next = day + 1 + feeWeekDays(w);
    c.authority.barredUntil = day;
    refile(w, c, true);
    r.peak = trucksIn(w, c);
    return null;
  }
  if (filing) {
    // Authority filed: the truck limit lifts and the allowance its miles earned meanwhile counts from now.
    r.auth = true;
    if (pay === "usd" && w.token.launchDay === null) r.authUsd = true;
    allowanceFiled(w, c);
  }
  return null;
}

/**
 * The order set_fee_from_cash: whether the carrier's bills are taken from its cash, those falling due and those still
 * unpaid (dueFromCash; on until its owner switches it off). Moves no money itself, so it is taken while stopped: switched
 * on then, the day's end takes what is due if the cash covers it.
 */
export function setFeeFromCash(w: World, c: Company, on: boolean): string | null {
  if (!feesOn(w)) return "there are no fees";
  if (w.cfg.token.fees.dueFromCash !== true) return "bills aren't taken from cash";
  if (!feePayer(c)) return "this company pays no fees";
  const r = account(w, c);
  if (on) delete r.cashOff;
  else r.cashOff = true;
  return null;
}

/** Bills are taken from the company's cash (payFromCash): dueFromCash on, its owner's switch on, and FD a way to pay. */
const cashPaysBills = (w: World, r: FeeAccount): boolean => w.cfg.token.fees.dueFromCash === true && r.cashOff !== true && w.cfg.token.fees.payIn !== "usd";

/**
 * At a day's end: what is due now, `usd` for `weeks` weekly bills, the oldest due on `dueDay` (after `creditUsd` drawn from
 * credit), taken from the company's cash in FD at the day's price as any fee paid in FD, if its cash covers all of it; else
 * nothing is taken. The wallet's dollars pay none of it. Returns whether it was taken.
 */
function payFromCash(w: World, c: Company, r: FeeAccount, usd: number, creditUsd: number, dueDay: number, weeks: number): boolean {
  if (!cashPaysBills(w, r)) return false;
  const s = splitFee(w, c, usd, "fd");
  if (s.refusal || chargeFee(w, c, r, usd, "fd") !== null) return false;
  w.listener?.({ kind: "feePaidFromCash", companyId: c.id, dueDay, weeks, usd, creditUsd, fd: s.inFd, priceUsd: s.price });
  return true;
}

/** What the next bill will draw (feeNextDraw). */
export interface FeeNextDraw {
  /** The day it falls due (at the end of the day before), and all that is due then: any bill unpaid now and the week's bill on its peak trucks so far. */
  day: number;
  usd: number;
  /** What it would draw from credit paid ahead, and from the company's cash: dollars, and FD at today's price. */
  fromCreditUsd: number;
  fromCashUsd: number;
  fromCashFd: number;
  /**
   * The FD the cash lacks for `fromCashFd` as things stand, to the cent rounded up (a cash below 0 adds to it). 0 when the
   * cash covers it, and with nothing drawn from the cash (the owner's switch off included).
   */
  lacksFd: number;
  /** Credit and cash pay all of it, so nothing stops. */
  covered: boolean;
  /** The owner's switch (set_fee_from_cash): cash is drawn only while it is on. */
  on: boolean;
  /**
   * While a bill is unpaid and the switch is on: what today's end would take from the cash for all that is due now, in
   * dollars and in FD at today's price, whether the cash covers it now (else nothing is taken and the stop goes on), and
   * the FD the cash lacks for it, to the cent rounded up (0 when covered). Null with nothing unpaid or nothing drawn from
   * the cash.
   */
  tonight: { usd: number; fd: number; covered: boolean; lacksFd: number } | null;
}

/**
 * The next bill as it would be drawn if it fell due today (a brokerage: its carrier's): a bill unpaid now first, from
 * the cash; then the week's, credit first and, while the owner's switch is on, the rest from the company's cash, all of
 * it or nothing; read on the week's trucks so far and today's price and cash. Credit paid in FD is not drawn by a bill
 * of the token's launch or after it (creditOn). While a bill is unpaid `tonight` is what today's end would take for it.
 * Null with the fees or dueFromCash off, or for a company that pays none.
 */
export function feeNextDraw(w: World, c: Company): FeeNextDraw | null {
  if (!feesOn(w) || w.cfg.token.fees.dueFromCash !== true) return null;
  const x = carrierOf(w, c);
  if (!feePayer(x)) return null;
  const r = w.fees?.co[x.id];
  const due = r && r.dueUsd > 0.005 ? r.dueUsd : 0;
  const peak = feeWeekBill(w, x)!.peak.usd;
  const usd = cents(due + peak);
  const day = r ? r.next : Math.max(x.createdDay, dayOf(w.t, w.cfg)) + feeWeekDays(w);
  const fromCreditUsd = due > 0 ? 0 : Math.min(creditOn(w, r, day), peak);
  const rest = Math.max(0, cents(usd - fromCreditUsd));
  const on = r?.cashOff !== true;
  const fromCashUsd = on && w.cfg.token.fees.payIn !== "usd" ? rest : 0;
  const held = w.ledger.balance(companyAccount(x.id));
  // Drawn apart, the bill unpaid first (feesDay): each part's FD to the cent.
  const dueFd = fromCashUsd > 0.005 && due > 0 ? feeFdFor(w, due) : 0;
  const fromCashFd = fromCashUsd > 0.005 ? cents(dueFd + feeFdFor(w, Math.max(0, cents(rest - due)))) : 0;
  const lacks = (fd: number): number => (fd > 0 ? Math.max(0, centsUp(fd - held)) : 0);
  const lacksFd = lacks(fromCashFd);
  const covered = rest <= 0.005 || (fromCashUsd > 0.005 && lacksFd === 0);
  const tonight = dueFd > 0 ? { usd: due, fd: dueFd, covered: lacks(dueFd) === 0, lacksFd: lacks(dueFd) } : null;
  return { day, usd, fromCreditUsd, fromCashUsd, fromCashFd, lacksFd, covered, on, tonight };
}

/**
 * At each day's end (step.ts, after the bridge and the buyback): a closed company's liquidation watched to its end and its
 * holdings forfeited; a company back from a liquidation starts again without authority; the bills still unpaid taken from
 * the cash where it covers all of them; then the week's bill falls due where its day has come (the next day starts it),
 * drawn from credit first and the rest from the cash; and the company liquidated when the bills unpaid in a row reach
 * liquidateAfterWeeks.
 */
export function dailyFees(w: World, day: number): void {
  if (!feesOn(w)) return;
  const k = w.cfg.token.fees;
  const wd = feeWeekDays(w);
  const s = state(w);
  const start = day + 1; // the day the midnight starts
  for (const c of w.companies) feesDay(w, c, day, k, wd, s, start);
  delete s.landed; // the auction FD of a company this midnight didn't close is its own
}

/** One company's turn at the day's end (dailyFees). */
function feesDay(w: World, c: Company, day: number, k: World["cfg"]["token"]["fees"], wd: number, s: FeesState, start: number): void {
  if (!feePayer(c)) {
    const was = s.co[c.id];
    if (!was) return;
    if (c.liquidatingSince !== null && !was.closed) windUpWeek(w, c, was, start);
    if (c.liquidatingSince !== null) was.liq = true;
    if (was.closed && !was.shut && c.liquidatingSince !== null) shutWhenDone(w, c, was, day);
    if (was.closed && was.shut) {
      // What it holds over the paper it owes is forfeited (forfeit keeps back what the paper needs), but auction FD
      // still in its days of grace.
      if (graceOver(was.held, start)) delete was.held;
      if (graceOver(was.broHeld, start)) delete was.broHeld;
      forfeit(w, c, was.held?.fd ?? 0);
      const b = woundUp(w, was);
      if (b) forfeit(w, b, was.broHeld?.fd ?? 0);
    }
    return;
  }
  const r = account(w, c);
  if (r.liq) {
    // Back from a liquidation (solvency.ts restart): without authority, its authority fee and weeks from tomorrow; a bill
    // it left unpaid stays due, so the restart hauls nothing until it is paid.
    r.liq = false;
    r.auth = false;
    delete r.authUsd;
    if (!(r.dueUsd > 0.005)) {
      r.dueUsd = 0;
      r.dueExtraUsd = 0;
      r.bills = [];
      r.unpaid = 0;
    }
    r.authFrom = start;
    r.next = start + wd;
    r.peak = trucksIn(w, c);
  }
  r.peak = Math.max(r.peak, trucksIn(w, c));
  // dueFromCash: what is still unpaid is taken from the cash at the first day's end it covers all of it, before a new bill
  // falls due: the company runs again, and a bill falling due now is the first unpaid if the cash doesn't cover it too.
  if (r.dueUsd > 0.005 && payFromCash(w, c, r, r.dueUsd, 0, r.bills[0]?.[1] ?? r.next - wd, Math.max(1, r.bills.length))) {
    r.weeksPaid += Math.max(1, r.bills.length);
    r.dueUsd = 0;
    r.dueExtraUsd = 0;
    r.bills = [];
    r.unpaid = 0;
  }
  while (start >= r.next) {
    const dueDay = r.next;
    r.next += wd;
    const peak = Math.max(r.peak, trucksIn(w, c));
    r.peak = trucksIn(w, c); // the next billing week starts from today's fleet
    const extra = k.extraTruckUsd * Math.max(0, peak - k.includedTrucks);
    const bill = k.weekUsd + extra;
    if (r.dueUsd > 0.005) {
      // The cash didn't cover the bills unpaid: this week's is added to them.
      r.unpaid = Math.max(1, r.unpaid) + 1; // the bills outstanding and this week's
      r.bills.push([bill, dueDay]);
      if (k.liquidateAfterWeeks > 0 && r.unpaid >= k.liquidateAfterWeeks) {
        // The bills left unpaid, each from its due day: the comeback's price.
        r.owed = r.bills;
        r.bills = [];
        r.dueExtraUsd = 0;
        liquidateForFees(w, c, r, day, r.unpaid);
        r.liq = true;
        r.closed = true;
        break;
      }
      r.dueUsd = cents(r.dueUsd + bill);
      r.dueExtraUsd = cents(r.dueExtraUsd + extra);
      continue;
    }
    r.dueExtraUsd = extra;
    r.dueUsd = k.weekUsd + extra;
    let drawn = 0;
    if (r.credit > 0.005) {
      // Prepaid credit pays the bill first; only a shortfall is due.
      drawn = drawCredit(r, r.dueUsd);
      r.dueUsd = cents(r.dueUsd - drawn);
      if (r.dueUsd <= 0.005) {
        r.dueUsd = 0;
        r.dueExtraUsd = 0;
        r.weeksPaid++;
      }
    }
    // dueFromCash: the rest taken from the cash if it covers all of it; only then is nothing due.
    if (r.dueUsd > 0.005 && payFromCash(w, c, r, r.dueUsd, drawn, dueDay, 1)) {
      r.dueUsd = 0;
      r.dueExtraUsd = 0;
      r.weeksPaid++;
    }
    if (r.dueUsd > 0.005) {
      r.bills = [[r.dueUsd, dueDay]];
      r.unpaid = 1;
      // The stop: its open lease offers are withdrawn, as a liquidation withdraws them.
      for (const o of w.leaseOffers) if (o.status === "open" && o.lessorId === c.id) o.status = "withdrawn";
    }
  }
}

/** Auction FD's days of grace are over on the day `start`: the forfeit takes it. */
const graceOver = (h: AuctionHold | undefined, start: number): boolean => h !== undefined && h.until !== null && start >= h.until;

/**
 * A person's carrier being wound up for its debts (solvency.ts), at each day's end of it. The week that ends as its
 * wind-up starts falls due as any week does: from the credit first, and what is left due (nothing from the cash: its
 * creditors' now) until pay_fee pays it, then or after the restart. No week falls due while it is wound up: `next` is
 * kept at the first bill's day if it restarts as soon as it can (the restart sets the day then).
 */
function windUpWeek(w: World, c: Company, r: FeeAccount, start: number): void {
  const k = w.cfg.token.fees;
  if (!r.liq && start >= r.next) {
    const { usd: bill, extraUsd: extra } = billParts(w, Math.max(r.peak, trucksIn(w, c)));
    const left = r.dueUsd > 0.005 ? bill : cents(bill - drawCredit(r, bill));
    if (left > 0.005) {
      if (r.dueUsd > 0.005) r.unpaid = Math.max(1, r.unpaid) + 1;
      else {
        r.bills = [];
        r.dueExtraUsd = 0;
        r.unpaid = 1;
      }
      r.bills.push([left, r.next]);
      r.dueUsd = cents(r.dueUsd + left);
      r.dueExtraUsd = cents(r.dueExtraUsd + extra);
    } else r.weeksPaid++;
  }
  r.next = windUpNext(w, c, start);
}

/**
 * Its first bill's day after a wind-up, read on the day `start` of it, if it restarts as soon as it can: its authority
 * revoked, when its bar ends (safety.ts dailySafety); barred for good, never, so the day moves on.
 */
function windUpNext(w: World, c: Company, start: number): number {
  const { status, barredUntil } = c.authority;
  const back = status !== "revoked" ? c.liquidatingSince! + w.cfg.insolvency.restartAfterDays : barredUntil !== null && !barredForGood(c) ? barredUntil : 0;
  return Math.max(start + 1, back) + feeWeekDays(w);
}

/**
 * For tests (the page's too): closes a person's carrier for unpaid fees now, through the rule's own path. Its bills are
 * set unpaid to liquidateAfterWeeks - 1 weeks ending today, and its turn of today's end runs (feesDay): the next bill falls
 * due unpaid, its authority is revoked and its liquidation starts; its cash is not drawn for them (dueFromCash), and its
 * owner's switch is left as it was. The liquidation then runs as any; step the world past insolvency.restartAfterDays to
 * see it end. Refused with the fees off or for a company that pays none.
 */
export function feeCloseNow(w: World, c: Company): string | null {
  if (!feesOn(w)) return "there are no fees";
  if (!feePayer(c)) return "this company pays no fees";
  const k = w.cfg.token.fees;
  if (!(k.liquidateAfterWeeks > 0)) return "liquidateAfterWeeks is 0: unpaid bills never close a company";
  const wd = feeWeekDays(w);
  const day = dayOf(w.t, w.cfg);
  const r = account(w, c);
  const bill = weekBill(w, c);
  const run = Math.max(1, k.liquidateAfterWeeks - 1);
  r.credit = 0;
  r.next = day + 1;
  r.bills = Array.from({ length: run }, (_, i): [number, number] => [bill, day + 1 - (run - i) * wd]);
  r.dueUsd = cents(bill * run);
  r.dueExtraUsd = cents((bill - k.weekUsd) * run);
  r.unpaid = run;
  const off = r.cashOff;
  r.cashOff = true;
  feesDay(w, c, day, k, wd, state(w), day + 1);
  if (off) r.cashOff = off;
  else delete r.cashOff;
  return null;
}

/**
 * The authority revoked and barred until a comeback (payFee) for unpaid fees (no stake slashed), the contracts offered
 * again, and the liquidation started; and the same for the owner's brokerage, its licence revoked and barred and its
 * liquidation started with the carrier's. An authority already revoked keeps its revocation; its bar is kept in the
 * account (FeeAccount.bar, broBar) and held for good meanwhile, so it can't end while the company is closed. What the
 * opening auction paid either at this midnight's launch is held from the forfeit, its days of grace from the shut.
 */
function liquidateForFees(w: World, c: Company, r: FeeAccount, day: number, weeks: number): void {
  if (w.cfg.token.fees.repostContracts) repostContracts(w, c);
  r.bar = barForFees(c, day, `Authority revoked: the weekly fee went unpaid ${weeks} weeks in a row.`);
  if (c.liquidatingSince === null) startLiquidation(w, c);
  const landed = state(w).landed;
  if (landed?.[c.id]) r.held = { fd: landed[c.id]!, until: null };
  const b = brokerageOf(w, c);
  if (!b) return;
  r.bro = b.id;
  if (landed?.[b.id]) r.broHeld = { fd: landed[b.id]!, until: null };
  r.broBar = barForFees(b, day, `License revoked: its carrier's weekly fee went unpaid ${weeks} weeks in a row.`);
  if (b.liquidatingSince === null) startLiquidation(w, b);
}

/** Revokes a company's authority for unpaid fees and bars it until a comeback; returns the bar it had if it was revoked already (else null). */
function barForFees(x: Company, day: number, text: string): number | null {
  const a = x.authority;
  let kept: number | null = null;
  if (a.status !== "revoked") {
    a.status = "revoked";
    a.revocations++;
    a.lastRevokedDay = day;
    a.suspendedUntil = null;
    a.record.push({ day, text });
  } else kept = a.barredUntil;
  a.barredUntil = PERMANENT_BAR; // until a comeback (payFee)
  return kept;
}

/** A person's carrier's own brokerage, trading or not (not one that has left the market). */
function brokerageOf(w: World, c: Company): Company | null {
  const b = c.partnerId !== undefined ? w.companies[c.partnerId - 1] : undefined;
  return b && b.role === "broker" && b.partnerId === c.id && b.retiredDay === undefined ? b : null;
}

/** The brokerage wound up with a carrier closed for fees, while it is. */
function woundUp(w: World, r: FeeAccount): Company | null {
  const b = r.bro !== undefined ? w.companies[r.bro - 1] : undefined;
  return b && b.retiredDay === undefined ? b : null;
}

/** A liquidation for fees is over for `x`: nothing left that its liquidation sells, hands back or waits on, nothing of it on the lot, its stake back and the wait done. */
function overForFees(w: World, x: Company, day: number): boolean {
  if (x.liquidatingSince === null || liquidationHolds(w, x) || x.orders.length > 0 || x.stakedFd >= 0.01) return false;
  if (day - x.liquidatingSince < w.cfg.insolvency.restartAfterDays) return false;
  return !w.listings.some((l) => l.status === "open" && l.sellerId === x.id);
}

/**
 * A closed company's liquidation is over, and its brokerage's with it, but for the free path's leased truck: the lease
 * goes back, the month's fuel tax so far is charged, and it is shut. From then nothing but paper lands in its account.
 */
function shutWhenDone(w: World, c: Company, r: FeeAccount, day: number): void {
  if (!overForFees(w, c, day)) return;
  const b = woundUp(w, r);
  if (b && b.liquidatingSince !== null && !overForFees(w, b, day)) return;
  const fleet = w.trucksByCompany.get(c.id) ?? [];
  for (const t of fleet) if (t.lease === "npc" && t.status !== "retired" && t.status !== "idle" && t.status !== "parked") return;
  for (const t of [...fleet]) {
    if (t.lease !== "npc" || t.status === "retired") continue;
    detachTruck(w, t);
    t.status = "retired";
  }
  settleFuelTax(w, c);
  r.shut = true;
  // Auction FD that landed while it was being liquidated: its days of grace count from the shut, when it may come back.
  const until = day + 1 + w.cfg.token.fees.shutAuctionGraceDays;
  if (r.held) r.held.until ??= until;
  if (r.broHeld) r.broHeld.until ??= until;
}

/** Shut for fees: liquidated for unpaid fees, its liquidation over and not come back. False with the fees off. */
export function feeShut(w: World, c: Company): boolean {
  const r = feesOn(w) ? w.fees?.co[c.id] : undefined;
  return r?.closed === true && r.shut;
}

/**
 * At the comeback (payFee): the brokerage wound up with the carrier comes back with it, refiled with nothing it owes
 * written off; a bar its licence had before runs on to its day, and the usual refile restarts it then.
 */
function bringBack(w: World, r: FeeAccount, day: number): void {
  const b = woundUp(w, r);
  const bar = r.broBar ?? null;
  delete r.bro;
  delete r.broBar;
  if (!b || b.authority.status !== "revoked") return;
  if (bar !== null && day < bar) {
    b.authority.barredUntil = bar;
    return;
  }
  b.authority.barredUntil = day;
  refile(w, b, true);
}

/** The open paper a company owes (receivables.ts, paid from it at the due days). */
function paperOwed(w: World, c: Company): number {
  let x = 0;
  for (const r of w.receivables) if (r.payer === c.id) x += r.amountFd;
  return x;
}

/** Of `holdsFd`, what a closure keeps back for the `paperFd` it owes, and what it forfeits over it (0 with nothing over it), to the cent. */
const overPaper = (holdsFd: number, paperFd: number): { keptFd: number; forfeitFd: number } => ({
  keptFd: cents(Math.max(0, Math.min(holdsFd, paperFd))),
  forfeitFd: Math.max(0, Math.floor((holdsFd - paperFd) * 100) / 100),
});

/** What a forfeit of `fd` burns (forfeitBurnShare) and what goes to the haul pot. */
function forfeitSplit(w: World, fd: number): { burn: number; pot: number } {
  const burn = cents(fd * Math.max(0, Math.min(1, w.cfg.token.fees.forfeitBurnShare)));
  return { burn, pot: cents(fd - burn) };
}

/** What a closure would take from one company today (feeClosureForfeit), FD to the cent. */
export interface FeeForfeitPart {
  companyId: number;
  /** Its cash; below 0 a debt, which what comes in pays first. */
  cashFd: number;
  /** Its Reserve, and what is on its way out of it. */
  reserveFd: number;
  /** Its stake, and the stake in the exit queue. */
  stakeFd: number;
  /** Its Equipment Finance deposit, as far as the pool's cash goes. */
  financeFd: number;
  /** The bonds of its yard and its businesses and the stakes of its contracts. */
  bondsFd: number;
  /** The deposit its leased truck holds. */
  leaseDepositFd: number;
  /** Its dealerships' new stock, sold back to the NPC dealer. */
  stockFd: number;
  /** The open invoices it holds, at face value, each paid by its due day. */
  invoicesFd: number;
  /** Its cash-outs waiting on the bridge. */
  cashOutsFd: number;
  /** Its lending-pool withdrawals on their way, at today's value. */
  poolExitsFd: number;
  /** Taken from the sum of those before the forfeit: its airdrop paid spend-only and not spent, which burns; its judgments; and its fuel tax so far this month. */
  airdropBurnFd: number;
  judgmentsFd: number;
  fuelTaxFd: number;
  /** The sum of the ten less those three: what it would hold at its shut, before its trucks and trailers. */
  holdsFd: number;
  /** The paper it owes; what is kept back for it (or pays it, falling due before the shut); and what is forfeited over it. */
  paperFd: number;
  keptFd: number;
  forfeitFd: number;
  /**
   * Its own trucks and trailers, those on order among them, sold for it: how many, and what they would bring after the
   * market fee, the settlement fee and the loans on them, each sold at its first price (`firstPriceFd`), or none sold and
   * each scrapped (`scrapFd`). Below 0: the loans take more than they bring.
   */
  fleet: { trucks: number; trailers: number; onOrder: number; firstPriceFd: number; scrapFd: number };
  /** Its places, closed with nothing paid for them but their bonds: businesses and facilities. */
  businesses: number;
  facilities: number;
}

/** What a closure for fees would forfeit today (feeClosureForfeit), the carrier's part and its brokerage's (null without one). */
export interface FeeClosureForfeit {
  carrier: FeeForfeitPart;
  brokerage: FeeForfeitPart | null;
  /** The two parts added up. */
  holdsFd: number;
  paperFd: number;
  keptFd: number;
  forfeitFd: number;
  /** Of forfeitFd: what burns and what goes to the haul pot. */
  burnFd: number;
  potFd: number;
  /** What would be forfeited in all with the fleet's sale: each truck and trailer sold at its first price, or each scrapped. */
  withFleetFd: { firstPriceFd: number; scrapFd: number };
  /** The rest of its airdrop, never paid to it. */
  airdropFd: number;
}

/**
 * Everything a closure for unpaid fees would forfeit if it began now (a brokerage: its carrier's), source by source, what
 * it keeps back for the paper the company owes, and that paper's total; the forfeit itself counts by the same rule
 * (overPaper, forfeitSplit). Read on today's holdings: what the company earns, spends or pays until its shut isn't in it.
 * Its lending-pool deposits, its wallet's dollars and Pro stay its own. Read only. Null with the fees off, for a company
 * that pays none or is being wound up, and once closed.
 */
export function feeClosureForfeit(w: World, c: Company): FeeClosureForfeit | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  if (!feePayer(x) || w.fees?.co[x.id]?.closed === true) return null;
  const b = brokerageOf(w, x);
  const carrier = forfeitPart(w, x, poolCash(w));
  const brokerage = b ? forfeitPart(w, b, poolCash(w) - carrier.financeFd) : null;
  const parts = brokerage ? [carrier, brokerage] : [carrier];
  const sum = (f: (p: FeeForfeitPart) => number) => cents(parts.reduce((a, p) => a + f(p), 0));
  const forfeitFd = sum((p) => p.forfeitFd);
  const split = parts.map((p) => forfeitSplit(w, p.forfeitFd));
  const withFleet = (f: (p: FeeForfeitPart) => number) => sum((p) => overPaper(p.holdsFd + f(p), p.paperFd).forfeitFd);
  return {
    carrier,
    brokerage,
    holdsFd: sum((p) => p.holdsFd),
    paperFd: sum((p) => p.paperFd),
    keptFd: sum((p) => p.keptFd),
    forfeitFd,
    burnFd: cents(split.reduce((a, s) => a + s.burn, 0)),
    potFd: cents(split.reduce((a, s) => a + s.pot, 0)),
    withFleetFd: { firstPriceFd: withFleet((p) => p.fleet.firstPriceFd), scrapFd: withFleet((p) => p.fleet.scrapFd) },
    airdropFd: cents([x, ...(b ? [b] : [])].reduce((a, o) => a + airdropAtLiquidation(o, 0).lostFd, 0)),
  };
}

/** One company's part of feeClosureForfeit; `financeCashFd`: the Equipment Finance pool's cash left for its deposit. */
function forfeitPart(w: World, c: Company, financeCashFd: number): FeeForfeitPart {
  const bal = (a: string) => w.ledger.balance(a);
  // The factoring contract's stake goes to the pool that holds the company's paper; else it comes back.
  const f = c.factoring;
  const factoringFd = f && f.rate === undefined && !w.receivables.some((r) => r.payeeId === c.id && r.holder === HOLDER_POOL) ? f.stakeFd : 0;
  const own = businessesOf(w, c.id);
  let poolExitsFd = 0;
  for (const line of Object.keys(w.pools) as PoolLine[]) {
    const p = w.pools[line];
    const price = p.totalShares > 0 ? poolLineCash(w, line) / p.totalShares : 1;
    for (const e of p.exiting) if (e.companyId === c.id) poolExitsFd += e.shares * price;
  }
  const fuel = w.cfg.costs.fuelTax;
  const x = {
    cashFd: cents(bal(companyAccount(c.id))),
    reserveFd: cents(reserveOn(w) ? reserveHeldFd(w, c.id) : 0),
    stakeFd: cents(bal(stakeAccount(c.id)) + bal(exitAccount(c.id))),
    financeFd: cents(Math.max(0, Math.min(depositorValue(w, c.id), financeCashFd))),
    bondsFd: cents(c.yardBondFd + own.reduce((a, b) => a + b.bondFd, 0) + c.insuranceStakeFd + factoringFd),
    leaseDepositFd: cents(settlesFully(w, c) ? leaseDepositFd(w, c) : 0),
    stockFd: cents(own.reduce((a, b) => a + stockRefundFd(w, b), 0)),
    invoicesFd: cents(w.receivables.reduce((a, r) => a + (r.holder === c.id ? r.amountFd : 0), 0)),
    cashOutsFd: cents(bal(bridgeAccount(c.id))),
    poolExitsFd: cents(poolExitsFd),
  };
  const inFd = Object.values(x).reduce((a, v) => a + v, 0);
  // The spend-only FD in its cash once its liquidation has brought these back to it.
  const lease = (w.trucksByCompany.get(c.id) ?? []).find((t) => t.lease === "npc");
  const lockedFd =
    [companyAccount, reserveAccount, reserveOutAccount, stakeAccount, exitAccount, contractAccount].reduce((a, of) => a + w.ledger.locked(of(c.id)), 0) +
    Math.min(x.financeFd, w.ledger.locked(POOL_ACCOUNT)) +
    Math.min(x.leaseDepositFd, lease?.depositLockedFd ?? 0) +
    own.reduce((a, b) => a + Math.min(stockRefundFd(w, b), b.stockLockedFd ?? 0), 0);
  const airdropBurnFd = airdropAtLiquidation(c, lockedFd).burnFd;
  const judgmentsFd = cents(Math.max(0, c.judgmentFd));
  const fuelTaxFd = cents(fuel.enabled ? c.fuelGalMonth * fuel.perGal : 0);
  const holdsFd = cents(inFd - airdropBurnFd - judgmentsFd - fuelTaxFd);
  const paperFd = cents(paperOwed(w, c));
  return { companyId: c.id, ...x, airdropBurnFd, judgmentsFd, fuelTaxFd, holdsFd, paperFd, ...overPaper(holdsFd, paperFd), fleet: fleetSale(w, c), businesses: own.length, facilities: facilitiesOf(w, c.id).length };
}

/** A company's trucks and trailers as its liquidation sells them (solvency.ts processLiquidations): at the first price, and as scrap; the loans on them paid, a purchase loan's stake back. */
function fleetSale(w: World, c: Company): FeeForfeitPart["fleet"] {
  const { insolvency, assets } = w.cfg;
  const net = insolvency.fireSaleStartPctOfValue * (1 - w.cfg.usedMarket.feePct) * (1 - settlementShare(w.cfg));
  const out = { trucks: 0, trailers: 0, onOrder: 0, firstPriceFd: 0, scrapFd: 0 };
  const add = (valueFd: number, scrapFd: number, owedFd: number) => {
    out.firstPriceFd += valueFd * net - owedFd;
    out.scrapFd += (assets.enabled ? scrapFd : 0) - owedFd;
  };
  const riding = new Set<number>(); // its own trailers behind its own trucks: valued and scrapped with the truck
  for (const t of w.trucks) {
    if (t.status === "retired" || !(leasedOut(t) ? t.lessorId === c.id : t.companyId === c.id && ownsTruck(w, t))) continue;
    const tr = t.companyId === c.id && t.trailerId ? w.trailers[t.trailerId - 1] : undefined;
    const mine = tr !== undefined && tr.lease === "owned" && tr.companyId === c.id;
    if (mine) riding.add(tr.id);
    const loan = purchaseLoanOn(w, t.id);
    out.trucks++;
    add(truckValue(w, mine || !assets.enabled ? t : { ...t, trailerId: 0 }), tractorScrapFd(w, t) + (mine ? trailerScrapFd(w, tr) : 0), loansOwedOn(w, t.id) - (loan ? w.ledger.balance(loanStakeAccount(loan.id)) : 0));
  }
  if (assets.enabled) {
    for (const tr of trailersOf(w, c.id)) {
      if (tr.lease !== "owned" || tr.status === "gone") continue;
      out.trailers++;
      if (!riding.has(tr.id)) add(trailerValue(w, tr), trailerScrapFd(w, tr), 0);
    }
  }
  for (const o of ordersOf(w, c.id)) {
    const loan = w.purchaseLoans.find((l) => l.orderId === o.id && l.borrowerId === c.id && l.truckId === 0 && l.status === "active");
    out.onOrder++;
    add(orderValue(w, o), orderScrapFd(w, o), loan ? loan.principalFd - w.ledger.balance(loanStakeAccount(loan.id)) : 0);
  }
  out.firstPriceFd = cents(out.firstPriceFd);
  out.scrapFd = cents(out.scrapFd);
  return out;
}

/** What an order would be worth used if it were delivered today. */
function orderValue(w: World, o: TruckOrder): number {
  const u = o.used;
  const truck = o.kind === "trailer" ? 0 : truckValue(w, { tier: o.tier, trailer: o.trailer, lease: "owned", odometer: u?.odometer ?? 0, milesSinceRebuild: u?.milesSinceRebuild ?? 0, rebuilds: u?.rebuilds ?? 0, builtDay: u?.builtDay ?? dayOf(w.t, w.cfg) });
  return truck + (w.cfg.assets.enabled && o.kind !== "tractor" ? trailerPrice(w, o.trailer) : 0);
}

/** What an order would bring as scrap (assets.ts tractorScrapFd, trailers.ts trailerScrapFd). */
function orderScrapFd(w: World, o: TruckOrder): number {
  const k = w.cfg.assets;
  return (o.kind === "trailer" ? 0 : k.tractor.scrapShare * w.cfg.dealerFd.tractor[o.tier]) + (o.kind === "tractor" ? 0 : k.trailer.scrapShare * w.cfg.dealerFd.trailer[o.trailer]);
}

/**
 * A closed company forfeits what its account holds over the paper it owes and over `keepFd` (auction FD in its days of
 * grace), its waiting bridge requests brought back to it first: forfeitBurnShare burned, the rest to the haul pot.
 * Spend-only FD goes to each in proportion; the pot's spend-only part is counted (potLockedFd) and a payout carries its
 * share of it (forfeitPotLock).
 */
function forfeit(w: World, c: Company, keepFd = 0): void {
  const s = state(w);
  const acct = companyAccount(c.id);
  const bridge = `co:bridge:${c.id}`;
  const queued = w.ledger.balance(bridge);
  if (queued > 0.005 && c.withdrawals.length > 0) {
    w.ledger.post(w.t, bridge, acct, queued, `forfeit:bridge:${c.id}`);
    w.token.bridge.requestedFd -= c.withdrawals.reduce((a, x) => a + x.fd, 0);
    c.withdrawals = [];
  }
  const fd = overPaper(w.ledger.balance(acct) - keepFd, paperOwed(w, c)).forfeitFd;
  if (!(fd >= 0.01)) return;
  const lockedIn = Math.floor(Math.min(w.ledger.locked(acct), fd) * 100) / 100;
  const { burn, pot } = forfeitSplit(w, fd);
  const lockedPot = Math.min(pot, cents((lockedIn * pot) / fd));
  const lockedBurn = Math.min(burn, cents(lockedIn - lockedPot));
  if (lockedBurn > 0) w.ledger.post(w.t, acct, "sink:buyback", lockedBurn, `forfeit:burn:${c.id}`, "lockedFirst");
  if (burn - lockedBurn >= 0.01) w.ledger.post(w.t, acct, "sink:buyback", cents(burn - lockedBurn), `forfeit:burn:${c.id}`, "freeOnly");
  if (lockedPot > 0) w.ledger.post(w.t, acct, HAUL_POT, lockedPot, `forfeit:pot:${c.id}`, "lockedFirst");
  if (pot - lockedPot >= 0.01) w.ledger.post(w.t, acct, HAUL_POT, cents(pot - lockedPot), `forfeit:pot:${c.id}`, "freeOnly");
  s.potLockedFd += lockedPot;
}

/**
 * At the token's launch (token.ts launchToken, after its reset): all the haul pot holds is counted spend-only, as the
 * working capital a company keeps is, and a payout of it is spend-only at the payee (forfeitPotLock). With
 * launchEndsBetaPaid, what was paid ahead in FD before the launch ends: the credit (but its part paid in dollars) and the
 * filing (but one paid with dollars), the authority fee then counted again from today; Pro's weeks: pro.ts proAtLaunch.
 */
export function feesAtLaunch(w: World): void {
  if (!feesOn(w)) return;
  const s = state(w);
  s.potLockedFd = w.ledger.balance(HAUL_POT);
  const ends = w.cfg.token.fees.launchEndsBetaPaid === true;
  const day = dayOf(w.t, w.cfg);
  for (const r of Object.values(s.co)) {
    if (ends) {
      r.credit = Math.min(r.credit, r.creditUsd ?? 0);
      if (r.auth && r.authUsd !== true) {
        r.auth = false;
        r.authFrom = day;
      }
    }
    delete r.creditUsd;
    delete r.authUsd;
  }
}

/**
 * The opening auction's FD paid to a bidder at the launch (token.ts clearAuction): landing in a company closed for fees or
 * in the brokerage wound up with it, it is kept from the forfeit for shutAuctionGraceDays game days, from that day or,
 * while the liquidation still runs, from the shut. A comeback in that time finds it there: the carrier's pays for it.
 * Landing in a company not closed, it is noted until that midnight's fees have run (dailyFees): the closure that starts
 * then holds it the same way (liquidateForFees).
 */
export function feeAuctionLanded(w: World, c: Company, fd: number): void {
  const r = feesOn(w) ? w.fees?.co[carrierOf(w, c).id] : undefined;
  const days = w.cfg.token.fees.shutAuctionGraceDays;
  if (!r || !(days > 0) || !(fd > 0)) return;
  if (!r.closed) {
    const landed = (state(w).landed ??= {});
    landed[c.id] = cents((landed[c.id] ?? 0) + fd);
    return;
  }
  const bro = c.role === "broker";
  if (bro && r.bro !== c.id) return;
  const had = (bro ? r.broHeld : r.held)?.fd ?? 0;
  const hold: AuctionHold = { fd: cents(had + fd), until: r.shut ? dayOf(w.t, w.cfg) + days : null };
  if (bro) r.broHeld = hold;
  else r.held = hold;
}

/** A payout of `pay` from the haul pot that held `potBefore`: the spend-only part it carries, taken off the count; the caller locks it at the payee. */
export function forfeitPotLock(w: World, pay: number, potBefore: number): number {
  const s = w.fees;
  const held = s?.potLockedFd ?? 0;
  if (!s || !(held > 0) || !(potBefore > 0)) return 0;
  const x = Math.min(held, cents((pay * held) / potBefore));
  s.potLockedFd = held - x;
  return x;
}

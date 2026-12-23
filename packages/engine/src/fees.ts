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
 * due at the week's end; prepaid credit pays it first.
 *
 * Unpaid means stop. While a bill is due and unpaid the company and its brokerage take no order but pay_fee, the orders
 * that bring it its own money to pay with and the settings that move no money (feeOrderRefusal, actions.ts); its trucks
 * bid on, book and run empty to nothing (board.ts), its contracts dispatch nothing (contracts.ts), its brokerage takes no
 * tender (freight.ts), neither hires (labor.ts), no contract is offered to it again (contracts.ts repostContracts), its
 * open lease offers are withdrawn and none is taken (playerLeases.ts), and its businesses and facilities serve only its
 * own trucks (feeIdle); loads already booked are delivered, drivers due days off still go home, and the game's own bills
 * run on. Its waiting bridge requests do not clear (token.ts dailyBridge). Each week that falls due meanwhile is added to
 * what is due, with its own due day. When `liquidateAfterWeeks` bills in a row are unpaid, its authority is revoked and
 * barred until it comes back (a bar the safety rules had set is kept to the side) and the company liquidated
 * (solvency.ts startLiquidation: its trucks fire-sold on the lot at a falling price, its loans and leases settled as in
 * any liquidation), and a brokerage of its owner's with it, its licence revoked and barred the same way. With
 * `repostContracts` its active contracts end and each is offered again to another carrier at the origin market. From
 * then until it comes back it and its brokerage take no order but pay_fee. Once the liquidation is over for both (its
 * owned trucks and trailers sold, its tractors out on lease back, nothing of theirs on the lot or on order, no broker
 * load open, and the wait done) the company is shut: its month's fuel tax is charged, and from then, every day while it
 * stays closed, what each of the two holds over the paper it owes is forfeited, its waiting bridge requests with it:
 * `forfeitBurnShare` burned and the rest to the haul pot (allowance.ts), which pays the companies that are paid up by the
 * loaded mile. Spend-only FD forfeited stays spend-only where the pot pays it.
 *
 * A closed company comes back (pay_fee) once it is shut by paying the weeks it left unpaid, each with interest from its
 * due day, and `comebackUsd`. Shut, it may buy FD for it (buy_fd); before the token launches, when there is no FD to buy,
 * the comeback's order pays in dollars from the wallet, at the day's price, what its FD doesn't cover. A comeback is not a
 * bankruptcy: nothing it owes is written off (solvency.ts refile with keepDebts), and it and its brokerage start again,
 * the carrier without authority, its authority fee and its weeks counted from that day. If a bar the safety rules set
 * before the liquidation still runs, the comeback ends the closure only: the authority stays revoked until that bar ends
 * and the usual refile restarts it; a company barred for good can't come back, and its brokerage stays closed. A company
 * the engine liquidates for its debts starts again without authority when it restarts, its authority fee owed again at
 * its next cash-out with interest from that day, and a bill it left unpaid still due.
 *
 * Weeks may be paid ahead (pay_fee with `prepayWeeks`): whole weeks at today's bill, `prepay.discountPct` off when
 * `prepay.discountFromWeeks` or more are paid at once (else at the full price), up to `prepay.maxWeeks` weeks of credit, which is held at face value, drawn first at each bill, and never refunded.
 *
 * Fees are paid in FD at the day's price (feePriceUsd) or in dollars, as `payIn` allows. Of FD paid, `burnShare` is burned
 * and the rest held in the studio's account (FEES_HELD), never sold. Of dollars paid, `burnShare` buys FD back to burn
 * (the treasury's buyback queue; before launch, the seed escrow) and the rest is the studio's revenue. `cashOutFeePct` of
 * the dollars a person's company takes out through the bridge is the studio's revenue too.
 *
 * The state (World.fees) is made the first time the rule runs and travels in the world's checkpoint. A person's carrier's
 * account opens when it is founded (world.ts formCompany); a company already in the world when the rule is switched on
 * has its account opened by the day's end, and starts its weeks and its authority fee's interest that day. Only repostContracts draws, from the contracts' stream. With the switch
 * off nothing is written and every company plays as before.
 */
import { dpow } from "@lanes/data";
import { allowanceFiled, HAUL_POT } from "./allowance.js";
import { capitalHeld, partnerOf } from "./brokerage.js";
import { reserveFd, reserveOn } from "./cashReserve.js";
import { dayOf } from "./clock.js";
import { repostContracts } from "./contracts.js";
import { settleFuelTax } from "./fuelTax.js";
import { companyAccount } from "./ledger.js";
import { PERMANENT_BAR } from "./safety.js";
import { cashNowRate } from "./receivables.js";
import { liquidationHolds, refile, startLiquidation } from "./solvency.js";
import { bridgeAccount } from "./token.js";
import type { Action, Company, Listing } from "./types.js";
import { detachTruck, type World } from "./world.js";

/** The studio's account: the part of the FD fees paid that isn't burned, held and never sold. */
export const FEES_HELD = "studio:fees";
/** The exchange pool's FD account (token.ts EXCHANGE_ACCOUNT; token.ts imports this module). */
const POOL = "co:pool:exchange";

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
}

/** The world's state for the fees (World.fees). */
export interface FeesState {
  co: Record<number, FeeAccount>;
  /** Spend-only FD in the haul pot from forfeits: a payout from the pot carries its share of it, locked again at the payee. */
  potLockedFd: number;
  /** The studio's dollar revenue from fees: what wasn't spent buying FD back, and the cash-out fee. */
  revenueUsd: number;
  /** The last price (dollars an FD) a fee paid in FD was counted at: feePriceUsd's fallback while the pool has none. */
  lastPriceUsd?: number;
}

export const feesOn = (w: World): boolean => w.cfg.token.fees?.enabled === true;

const state = (w: World): FeesState => (w.fees ??= { co: {}, potLockedFd: 0, revenueUsd: 0 });
const cents = (x: number) => Math.round(x * 100) / 100;

/** The billing week in game days, at least 1. */
export const feeWeekDays = (w: World): number => Math.max(1, w.cfg.token.fees.weekDays || 1);
/** The interest month in game days, at least 1. */
const monthDays = (w: World): number => Math.max(1, w.cfg.token.fees.monthDays || 1);

/** A company the fees fall on: a person's carrier still trading. */
function feePayer(c: Company): boolean {
  return c.human === true && c.role === "carrier" && c.liquidatingSince === null && c.windingDownDay === undefined && c.retiredDay === undefined;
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

/** Dollars due and unpaid now (0 with the fees off, before its first bill, or for a company that pays none). */
export function feeDueUsd(w: World, c: Company): number {
  if (!feesOn(w) || !feePayer(c)) return 0;
  return w.fees?.co[c.id]?.dueUsd ?? 0;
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
const SETTINGS: ReadonlySet<Action["type"]> = new Set<Action["type"]>(["set_compliance", "set_standing_orders", "set_auto_staff", "set_vetting", "set_night_stop", "standing_seen"]);

/**
 * Why the fees refuse a company's order, or null (actions.ts). Stopped, it and its brokerage may pay, bring their own
 * money in (FUNDING; bid_auction while the token isn't live), move capital from the brokerage to the carrier that owes,
 * and change the settings that move no money (SETTINGS). Closed for fees, pay_fee only until the comeback; once shut (and
 * not barred for good) the carrier may also buy FD to pay it with.
 */
export function feeOrderRefusal(w: World, c: Company, a: Action): string | null {
  const r = holding(w, c);
  if (!r || a.type === "pay_fee" || a.type === "set_pro") return null;
  const own = carrierOf(w, c) === c;
  if (r.closed) {
    if (own && a.type === "buy_fd" && feeClosed(w, c) && closedAccount(w, c) !== null) return null;
    return own ? "the company was liquidated for unpaid fees: pay them to come back once its liquidation is over" : "its carrier was liquidated for unpaid fees";
  }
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
}

/**
 * What could come to a company's cash now, one figure per source a stop leaves open: the Reserve after its delay, its
 * invoices cashed now less the fee, its cash-outs taken back less the burn, and (a carrier's) its brokerage's cash less
 * the moving fee. A source the company's state refuses now (closed for fees, being wound up, under its stake) reads 0.
 * Read only. Null with the fees off.
 */
export function feeMoneyFrom(w: World, c: Company): FeeMoneyFrom | null {
  if (!feesOn(w)) return null;
  const day = dayOf(w.t, w.cfg);
  const open = (a: Action) => feeOrderRefusal(w, c, a) === null;
  const out: FeeMoneyFrom = { reserve: { fd: 0, day: day + w.cfg.cashReserve.settleDays }, reserveComing: null, invoices: { fd: 0, count: 0 }, cashOutsFd: 0, brokerageFd: 0 };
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
 * FD in it), the last price a fee was counted at, else the launch's price. Before: the auction's reserve price, else the
 * catalogue's reference price. The config's launch price stands in last, so a fee in FD always has a price (0 only if
 * every one of those is 0).
 */
export function feePriceUsd(w: World): number {
  if (w.token.launchDay !== null) {
    const fd = w.ledger.balance(POOL);
    if (fd > 0 && w.token.poolUsd > 0) return w.token.poolUsd / fd;
    const last = w.fees?.lastPriceUsd ?? 0;
    if (last > 0) return last;
    if (w.token.launchPriceUsd > 0) return w.token.launchPriceUsd;
  } else {
    const a = w.cfg.token.launch.auction;
    if (a.enabled && a.reservePriceUsd > 0) return a.reservePriceUsd;
  }
  const ref = w.cfg.token.catalogue.usdWindow.referencePriceUsd;
  return ref > 0 ? ref : Math.max(0, w.cfg.token.launch.priceUsd);
}

/** The FD that pays `usd` of fees now, rounded up to the cent (Infinity only when feePriceUsd is 0). */
export function feeFdFor(w: World, usd: number): number {
  const p = feePriceUsd(w);
  return p > 0 ? Math.ceil((usd / p) * 100) / 100 : Infinity;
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

/** The company's prepaid credit, the whole weeks it covers at today's bill, and the due day it first falls short of a bill; null with the fees off or before its account opens. */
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
 * The next bill (a brokerage: its carrier's): its day and what it will ask after credit, on the week's peak trucks
 * (feeWeekBill); a bill due now is reported as due today. Before the company's account opens (at the end of its first
 * day the fees see it trading) the day is the one it will be: its first day + weekDays, or for a company already there
 * when the fees were switched on, today + weekDays. Null with the fees off or for a company that pays none (in a
 * liquidation, closed or no person's carrier), when it can't be known.
 */
export function feeNextDue(w: World, c: Company): { day: number; usd: number; overdue: boolean } | null {
  if (!feesOn(w)) return null;
  const x = carrierOf(w, c);
  if (!feePayer(x)) return null;
  const r = w.fees?.co[x.id];
  if (r && r.dueUsd > 0.005) return { day: dayOf(w.t, w.cfg), usd: r.dueUsd, overdue: true };
  const next = r ? r.next : Math.max(x.createdDay, dayOf(w.t, w.cfg)) + feeWeekDays(w);
  return { day: next, usd: Math.max(0, cents(feeWeekBill(w, x)!.peak.usd - (r?.credit ?? 0))), overdue: false };
}

/** Where a company stands with its fees (a brokerage: its carrier's). */
export type FeeState = "none" | "paidUp" | "dueSoon" | "stopped" | "liquidated";

/**
 * "liquidated": closed for unpaid fees (in its liquidation or after); "stopped": a bill due and unpaid; "dueSoon": the next
 * bill falls due within a real day (weekDays / 7 game days) and the credit doesn't cover it; "paidUp": otherwise;
 * "none": the fees are off, or the company is no person's carrier or brokerage, or isn't trading.
 */
export function feeState(w: World, c: Company): FeeState {
  if (!feesOn(w)) return "none";
  const x = carrierOf(w, c);
  if (x.human !== true || x.role !== "carrier") return "none";
  if (w.fees?.co[x.id]?.closed === true) return "liquidated";
  if (!feePayer(x)) return "none";
  if (feeParked(w, x)) return "stopped";
  const next = feeNextDue(w, x)!;
  return next.usd > 0.005 && next.day - dayOf(w.t, w.cfg) <= feeWeekDays(w) / 7 ? "dueSoon" : "paidUp";
}

/** What the company owes and why (a brokerage: its carrier's); null with the fees off or for a company that pays none and isn't closed. */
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
  if (!closed && !feePayer(x)) return null;
  const day = dayOf(w.t, w.cfg);
  const due = feeDueUsd(w, x);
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

/**
 * Takes `due` dollars of fees from the company in dollars or FD and splits it; the company's account counts it. In FD,
 * `reserveFd` more must stay in the account (what the same order pays next: Pro, pro.ts). `withUsd` (a comeback before the
 * token launches, when no FD can be bought): the FD the account doesn't hold is bought within the order at the day's
 * price, paid from the wallet as a fee in dollars.
 */
function chargeFee(w: World, c: Company, r: FeeAccount, due: number, pay: "usd" | "fd", reserveFd = 0, withUsd = false): string | null {
  const k = w.cfg.token.fees;
  if (pay === "usd") {
    if (due > c.usd.wallet + 1e-9) return "not enough dollars";
    chargeUsd(w, c, r, due);
    return null;
  }
  const price = feePriceUsd(w);
  const fd = feeFdFor(w, due);
  if (!Number.isFinite(fd)) return "FD has no dollar price now";
  const acct = companyAccount(c.id);
  let inFd = fd;
  let usd = 0;
  if (w.ledger.balance(acct) < fd + reserveFd - 1e-9) {
    if (!withUsd || (reserveFd > 0 && w.ledger.balance(acct) < reserveFd - 1e-9)) return "not enough FD";
    inFd = Math.max(0, Math.floor((w.ledger.balance(acct) - reserveFd) * 100) / 100);
    usd = Math.ceil((fd - inFd) * price * 100) / 100;
    if (usd > c.usd.wallet + 1e-9) return "not enough FD or dollars";
  }
  state(w).lastPriceUsd = price;
  const burn = cents(inFd * k.burnShare);
  const held = cents(inFd - burn);
  if (burn > 0) w.ledger.post(w.t, acct, "sink:buyback", burn, `fee:burn:${c.id}`);
  if (held > 0) w.ledger.post(w.t, acct, FEES_HELD, held, `fee:held:${c.id}`);
  r.paidFd += inFd;
  r.paidFdUsd += usd > 0 ? Math.max(0, cents(due - usd)) : due;
  if (usd > 0) chargeUsd(w, c, r, usd);
  return null;
}

/** Room left to pay ahead (a brokerage: its carrier's): maxWeeks of today's bill less the credit held, and the whole weeks it takes. Null with the fees off, paying ahead off, or for a company that pays none. */
export function feePrepayRoom(w: World, c: Company): { usd: number; weeks: number } | null {
  if (!feesOn(w) || !w.cfg.token.fees.prepay.enabled) return null;
  const x = carrierOf(w, c);
  if (!feePayer(x)) return null;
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
 * the bill x n when `n` is under discountFromWeeks, charged as any fee; the credit is kept at face value. Refused while a bill is due, for a company that pays none, and past
 * maxWeeks x today's bill of credit.
 */
function prepayFee(w: World, c: Company, pay: "usd" | "fd", closed: boolean, n: number, reserveFd: number): string | null {
  const k = w.cfg.token.fees;
  if (!k.prepay.enabled) return "fees can't be paid ahead";
  if (closed || !feePayer(c)) return "this company pays no fees";
  if (!Number.isInteger(n) || n < 1) return "pay ahead in whole weeks";
  const r = account(w, c);
  if (r.dueUsd > 0.005) return "pay the fee that is due first";
  const bill = weekBill(w, c);
  const face = cents(bill * n);
  if (r.credit + face > k.prepay.maxWeeks * bill + 0.005) return `at most ${k.prepay.maxWeeks} weeks ahead`;
  const cost = cents(face * (1 - prepayDiscount(w, n)));
  const err = cost > 0.005 ? chargeFee(w, c, r, cost, pay, reserveFd) : null;
  if (err) return err;
  r.credit = cents(r.credit + face);
  return null;
}

/**
 * The order pay_fee: what is due, in dollars or FD as payIn allows. `file`: a company without authority files it, paying
 * the authority fee with its interest and any bill due. A closed company comes back. `prepayWeeks`: weeks paid ahead.
 * `reserveFd`: FD the same order pays after the fee, left in the account or the fee is refused (pro.ts payWithPro).
 */
export function payFee(w: World, c: Company, pay: "usd" | "fd", file = false, prepayWeeks?: number, reserveFd = 0): string | null {
  if (!feesOn(w)) return "there are no fees";
  const k = w.cfg.token.fees;
  const comeback = feeClosed(w, c);
  const was = w.fees?.co[c.id];
  if (was?.closed && !comeback) return "the company is being liquidated for unpaid fees: it may come back once that is over";
  if (comeback && was!.bar !== null && was!.bar >= PERMANENT_BAR) return "this account is barred for good";
  if (!feePayer(c) && !comeback) return c.liquidatingSince !== null && c.role === "carrier" && c.human === true ? "the company is being wound up: its fees are paid after its restart" : "this company pays no fees";
  if (k.payIn !== "either" && k.payIn !== pay) return k.payIn === "usd" ? "fees are paid in dollars" : "fees are paid in FD";
  if (prepayWeeks !== undefined) return prepayFee(w, c, pay, comeback, prepayWeeks, reserveFd);
  const r = account(w, c);
  const day = dayOf(w.t, w.cfg);
  const owed = comeback ? withInterest(w, r.owed, day) : null;
  const filing = !comeback && !r.auth && file;
  const weekDue = filing && r.dueUsd > 0.005 ? r.dueUsd : 0;
  const authority = filing ? withInterest(w, [[k.authorityUsd, r.authFrom]], day) : null;
  const due = owed ? owed.usd + k.comebackUsd : authority ? authority.usd + weekDue : r.dueUsd;
  if (!(due > 0.005)) return "nothing is due";
  const err = chargeFee(w, c, r, due, pay, reserveFd, comeback && w.token.launchDay === null);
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
    allowanceFiled(w, c);
  }
  return null;
}

/**
 * At each day's end (step.ts, after the bridge and the buyback): a closed company's liquidation watched to its end and its
 * holdings forfeited; a company back from a liquidation starts again without authority; the week's bill falls due where
 * its day has come (the next day starts it), drawn from credit first; and the company liquidated when the bills unpaid in
 * a row reach liquidateAfterWeeks.
 */
export function dailyFees(w: World, day: number): void {
  if (!feesOn(w)) return;
  const k = w.cfg.token.fees;
  const wd = feeWeekDays(w);
  const s = state(w);
  const start = day + 1; // the day the midnight starts
  for (const c of w.companies) feesDay(w, c, day, k, wd, s, start);
}

/** One company's turn at the day's end (dailyFees). */
function feesDay(w: World, c: Company, day: number, k: World["cfg"]["token"]["fees"], wd: number, s: FeesState, start: number): void {
  if (!feePayer(c)) {
    const was = s.co[c.id];
    if (!was) return;
    if (c.liquidatingSince !== null) was.liq = true;
    if (was.closed && !was.shut && c.liquidatingSince !== null) shutWhenDone(w, c, was, day);
    if (was.closed && was.shut) {
      if (!owesPaper(w, c)) forfeit(w, c);
      const b = woundUp(w, was);
      if (b && !owesPaper(w, b)) forfeit(w, b);
    }
    return;
  }
  const r = account(w, c);
  if (r.liq) {
    // Back from a liquidation (solvency.ts restart): without authority, its authority fee and weeks from tomorrow; a bill
    // it left unpaid stays due, so the restart hauls nothing until it is paid.
    r.liq = false;
    r.auth = false;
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
  while (start >= r.next) {
    const dueDay = r.next;
    r.next += wd;
    const peak = Math.max(r.peak, trucksIn(w, c));
    r.peak = trucksIn(w, c); // the next billing week starts from today's fleet
    const extra = k.extraTruckUsd * Math.max(0, peak - k.includedTrucks);
    const bill = k.weekUsd + extra;
    if (r.dueUsd > 0.005) {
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
    if (r.credit > 0.005) {
      // Prepaid credit pays the bill first; only a shortfall is due.
      const draw = Math.min(r.credit, r.dueUsd);
      r.credit = cents(r.credit - draw);
      r.dueUsd = cents(r.dueUsd - draw);
      if (r.dueUsd <= 0.005) {
        r.dueUsd = 0;
        r.dueExtraUsd = 0;
        r.weeksPaid++;
      }
    }
    if (r.dueUsd > 0.005) {
      r.bills = [[r.dueUsd, dueDay]];
      // The stop: its open lease offers are withdrawn, as a liquidation withdraws them.
      for (const o of w.leaseOffers) if (o.status === "open" && o.lessorId === c.id) o.status = "withdrawn";
    }
  }
}

/**
 * For tests (the page's too): closes a person's carrier for unpaid fees now, through the rule's own path. Its bills are
 * set unpaid to liquidateAfterWeeks - 1 weeks ending today, and its turn of today's end runs (feesDay): the next bill falls
 * due unpaid, its authority is revoked and its liquidation starts. The liquidation then runs as any; step the world past
 * insolvency.restartAfterDays to see it end. Refused with the fees off or for a company that pays none.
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
  feesDay(w, c, day, k, wd, state(w), day + 1);
  return null;
}

/**
 * The authority revoked and barred until a comeback (payFee) for unpaid fees (no stake slashed), the contracts offered
 * again, and the liquidation started; and the same for the owner's brokerage, its licence revoked and barred and its
 * liquidation started with the carrier's. An authority already revoked keeps its revocation; its bar is kept in the
 * account (FeeAccount.bar, broBar) and held for good meanwhile, so it can't end while the company is closed.
 */
function liquidateForFees(w: World, c: Company, r: FeeAccount, day: number, weeks: number): void {
  if (w.cfg.token.fees.repostContracts) repostContracts(w, c);
  r.bar = barForFees(c, day, `Authority revoked: the weekly fee went unpaid ${weeks} weeks in a row.`);
  if (c.liquidatingSince === null) startLiquidation(w, c);
  const b = brokerageOf(w, c);
  if (!b) return;
  r.bro = b.id;
  r.broBar = barForFees(b, day, `Licence revoked: its carrier's weekly fee went unpaid ${weeks} weeks in a row.`);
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
const owesPaper = (w: World, c: Company): boolean => w.receivables.some((r) => r.payer === c.id);

/**
 * A closed company forfeits what its account holds over the paper it owes, its waiting bridge requests brought back to it
 * first: forfeitBurnShare burned, the rest to the haul pot. Spend-only FD goes to each in proportion; the pot's spend-only
 * part is counted (potLockedFd) and a payout carries its share of it (forfeitPotLock).
 */
function forfeit(w: World, c: Company): void {
  const s = state(w);
  const acct = companyAccount(c.id);
  const bridge = `co:bridge:${c.id}`;
  const queued = w.ledger.balance(bridge);
  if (queued > 0.005 && c.withdrawals.length > 0) {
    w.ledger.post(w.t, bridge, acct, queued, `forfeit:bridge:${c.id}`);
    w.token.bridge.requestedFd -= c.withdrawals.reduce((a, x) => a + x.fd, 0);
    c.withdrawals = [];
  }
  const fd = Math.floor((w.ledger.balance(acct) - paperOwed(w, c)) * 100) / 100;
  if (!(fd >= 0.01)) return;
  const lockedIn = Math.floor(Math.min(w.ledger.locked(acct), fd) * 100) / 100;
  const share = Math.max(0, Math.min(1, w.cfg.token.fees.forfeitBurnShare));
  const burn = cents(fd * share);
  const pot = cents(fd - burn);
  const lockedPot = Math.min(pot, cents((lockedIn * pot) / fd));
  const lockedBurn = Math.min(burn, cents(lockedIn - lockedPot));
  if (lockedBurn > 0) w.ledger.post(w.t, acct, "sink:buyback", lockedBurn, `forfeit:burn:${c.id}`, "lockedFirst");
  if (burn - lockedBurn >= 0.01) w.ledger.post(w.t, acct, "sink:buyback", cents(burn - lockedBurn), `forfeit:burn:${c.id}`, "freeOnly");
  if (lockedPot > 0) w.ledger.post(w.t, acct, HAUL_POT, lockedPot, `forfeit:pot:${c.id}`, "lockedFirst");
  if (pot - lockedPot >= 0.01) w.ledger.post(w.t, acct, HAUL_POT, cents(pot - lockedPot), `forfeit:pot:${c.id}`, "freeOnly");
  s.potLockedFd += lockedPot;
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

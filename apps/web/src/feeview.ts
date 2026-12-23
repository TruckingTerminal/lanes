import {
  businessesOf,
  capitalHeld,
  companyAccount,
  dayOf,
  facilitiesOf,
  feeAuthority,
  feeComebackDay,
  feeComebackUsd,
  feeCredit,
  feeFdFor,
  feeFiler,
  feeMoneyFrom,
  feeNextDue,
  feeOrderRefusal,
  feeOwed,
  feePrepayRoom,
  feePriceUsd,
  feeRecord,
  feeShut,
  feeState,
  feeWeekBill,
  feeWeekDays,
  liquidationHolds,
  lotListings,
  prepayDiscount,
  tokenLive,
  type Action,
  type Company,
  type FeeBill,
  type FeeOwed,
  type FeeState,
  type World,
} from "@lanes/engine";
import { FEES } from "./copy-fees.js";
import { fdFull, grouped, hhmm, shortDate, weekdayDate } from "./format.js";

/**
 * The fees as the page reads them (engine fees.ts): every call into the engine's fee rules is in this file, so a rename
 * there is one edit here. The notice, the card on Money and the Fees page read a FeeView; nothing here writes the world.
 * Each figure is an engine getter's: the week's bill and its parts (feeWeekBill), the next bill on the week's peak
 * (feeNextDue), the room left to pay ahead (feePrepayRoom) and its discount (prepayDiscount), who pays for a brokerage
 * (feeFiler), and a closed company's way back and its day (feeComebackUsd, feeComebackDay).
 *
 * The notice's states: "none" (the fees are off, or the company pays none: nothing is drawn), "calm" (paid up, the next
 * bill more than `comingDays` away or covered by credit), "coming" (the next bill within `comingDays` and not covered),
 * "dueSoon", "stopped" and "closed" (the engine's dueSoon, stopped and liquidated: from the first day of its fee
 * liquidation until it comes back).
 */
export type NoticeState = "none" | "calm" | "coming" | "dueSoon" | "stopped" | "closed";

/** The fee rules' numbers from the config; the billing week is the engine's (feeWeekDays). */
export function feeRules(w: World) {
  const k = w.cfg.token.fees;
  const weekDays = feeWeekDays(w);
  return {
    weekUsd: k.weekUsd,
    weekDays,
    includedTrucks: k.includedTrucks,
    extraTruckUsd: k.extraTruckUsd,
    liquidateAfterWeeks: k.liquidateAfterWeeks,
    authorityUsd: k.authorityUsd,
    interestPctMonth: k.interestPctMonth,
    payIn: k.payIn,
    burnShare: k.burnShare,
    comebackUsd: k.comebackUsd,
    prepay: { enabled: k.prepay.enabled, discountPct: k.prepay.discountPct, maxWeeks: k.prepay.maxWeeks, fromWeeks: Math.max(1, k.prepay.discountFromWeeks) },
    /** A real day in game days: the engine's dueSoon reads one (the week / 7). */
    realDay: weekDays / 7,
  };
}

/** "Coming due": the next bill within two real days. */
export const comingDays = (w: World): number => 2 * feeRules(w).realDay;

const cents = (x: number): number => Math.round(x * 100) / 100;

/** Dollars to the cent: "$5.00", "$1,250.50". */
export const usdc = (x: number): string => {
  const v = cents(x);
  return `$${grouped(Math.floor(v))}.${String(Math.round((v - Math.floor(v)) * 100)).padStart(2, "0")}`;
};
/** An FD figure of the fees, by the page's one rule for FD (format.ts fdFull): whole FD with thousands separators, "2,500". */
export const fdc = (x: number): string => (Number.isFinite(x) ? fdFull(x) : "–");
/** A percent from a share or a percent figure: "5%". */
export const pctOf = (x: number): string => `${Math.round(x * 100) / 100}%`;

/** What `n` weeks ahead cost now, as the engine charges them: today's bill n times (their face), less prepayDiscount. */
export function prepayPrice(w: World, c: Company, n: number): { faceUsd: number; usd: number; fd: number; off: boolean } {
  const bill = feeWeekBill(w, c)?.today.usd ?? 0;
  const face = cents(bill * n);
  const off = prepayDiscount(w, n);
  const usd = cents(face * (1 - off));
  return { faceUsd: face, usd, fd: feeFdFor(w, usd), off: off > 0 };
}

/** Whether `n` weeks paid at once take the discount (the engine's prepayDiscount: from discountFromWeeks on). */
export const aheadOff = (w: World, n: number): boolean => prepayDiscount(w, n) > 0;

/** The most whole weeks that may be paid ahead now (the engine's feePrepayRoom); 0 when none may. */
export const prepayRoom = (w: World, c: Company): number => feePrepayRoom(w, c)?.weeks ?? 0;

/** The person's carrier whose fees a company goes by (the engine's feeFiler): a person's brokerage goes by its carrier. */
export const feeCarrier = (w: World, c: Company): Company => feeFiler(w, c) ?? c;

/** The notice's state for a company (a brokerage: its carrier's). Read every game minute by the watch, so kept cheap. */
export function noticeState(w: World, c0: Company): NoticeState {
  const c = feeCarrier(w, c0);
  const s: FeeState = feeState(w, c);
  if (s === "none") return "none";
  if (s === "liquidated") return "closed";
  if (s === "stopped") return "stopped";
  if (s === "dueSoon") return "dueSoon";
  const next = feeNextDue(w, c);
  const day = w.t / w.cfg.time.gameMinutesPerDay;
  return next && next.usd > 0.005 && next.day - day <= comingDays(w) ? "coming" : "calm";
}

export interface FeeView {
  state: NoticeState;
  carrier: Company;
  /** The game minute now and the next bill: its day (it falls due as that day begins), what it asks after credit, in FD. */
  t: number;
  next: { day: number; usd: number; fd: number; overdue: boolean; dueT: number } | null;
  /** This week's bill so far: on the week's peak trucks (what is billed), and on today's (what a week ahead costs). */
  bill: { peak: FeeBill; today: FeeBill } | null;
  credit: { usd: number; weeks: number; runsOutDay: number } | null;
  owed: FeeOwed | null;
  /** Stopped: the game day the company closes if the next bill goes unpaid too (it closes as that day begins). */
  closeDay: number | null;
  /**
   * Closed for fees: what coming back costs today in dollars and FD, and from when it may (`now` once its liquidation is
   * over); null for an account barred for good.
   */
  comeback: { usd: number; fd: number; day: number; now: boolean } | null;
  authority: { usd: number; principalUsd: number; sinceDay: number } | null;
  /** Dollars an FD for a fee now, and what the company holds to pay with. */
  priceUsd: number;
  cashFd: number;
  walletUsd: number;
  /** No weekly bill paid yet: the first is still to come. */
  first: boolean;
  room: number;
}

/** Everything the screens show of a company's fees; null when the fees are off or it pays none (draw nothing). */
export function feeView(w: World, c0: Company): FeeView | null {
  const state = noticeState(w, c0);
  if (state === "none") return null;
  const c = feeCarrier(w, c0);
  const k = feeRules(w);
  const day = w.cfg.time.gameMinutesPerDay;
  const n = feeNextDue(w, c);
  const rec = feeRecord(w, c);
  const owed = feeOwed(w, c);
  const backUsd = state === "closed" ? feeComebackUsd(w, c) : null;
  const backDay = state === "closed" ? feeComebackDay(w, c) : null;
  const closeDay = state === "stopped" && rec && owed ? rec.next + Math.max(0, k.liquidateAfterWeeks - 1 - owed.unpaidInARow) * k.weekDays : null;
  return {
    state,
    carrier: c,
    t: w.t,
    next: n ? { ...n, fd: feeFdFor(w, n.usd), dueT: n.overdue ? w.t : n.day * day } : null,
    bill: feeWeekBill(w, c),
    credit: feeCredit(w, c),
    owed,
    closeDay,
    comeback: backUsd !== null && backDay ? { usd: backUsd, fd: feeFdFor(w, backUsd), day: backDay.day, now: backDay.now } : null,
    authority: feeAuthority(w, c),
    priceUsd: feePriceUsd(w),
    cashFd: w.ledger.balance(companyAccount(c.id)),
    walletUsd: c.usd.wallet,
    first: (rec?.weeksPaid ?? 0) === 0 && (rec?.dueUsd ?? 0) <= 0.005 && state !== "closed",
    room: state === "stopped" || state === "closed" ? 0 : prepayRoom(w, c),
  };
}

/** The FD that pays `usd` of fees now. */
export const fdFor = (w: World, usd: number): number => feeFdFor(w, usd);

/** What a pay in FD or dollars can't cover now: the reason a pay button is shut, or null. */
export function cantPay(v: FeeView, usd: number, pay: "fd" | "usd", fd: number): string | null {
  if (pay === "usd") return usd > v.walletUsd + 1e-9 ? FEES.shortUsd(usdc(v.walletUsd)) : null;
  if (!Number.isFinite(fd)) return FEES.noPrice;
  return fd > v.cashFd + 1e-9 ? FEES.shortFd(fdc(v.cashFd)) : null;
}

/** The ways a fee may be paid in this world, FD first. */
export function payWays(w: World): ("fd" | "usd")[] {
  const p = feeRules(w).payIn;
  return p === "either" ? ["fd", "usd"] : [p];
}

/** The pay_fee orders the screens send. */
export const PAY = {
  due: (pay: "fd" | "usd") => ({ type: "pay_fee" as const, in: pay }),
  ahead: (pay: "fd" | "usd", weeks: number) => ({ type: "pay_fee" as const, in: pay, prepayWeeks: weeks }),
};

/** A bill's day as said: "at the start of Fri Mar 3". */
export const dueWords = (day: number): string => FEES.at(weekdayDate(day));
/** A date alone, short: "Mar 3". */
export const dateShort = (day: number): string => shortDate(day);

/**
 * Time left to a game minute, in game time first ("3 days 4 h", "5 h", "40 min"), and the real time beside it when the
 * page knows the world's speed (`realMs`: the live world's clock).
 */
export function leftWords(minutes: number, realMs: number | null = null, perDay = 1440): string {
  const m = Math.max(0, Math.round(minutes));
  const d = Math.floor(m / perDay);
  const h = Math.floor((m % perDay) / 60);
  const game = d > 0 ? `${d} ${d === 1 ? "day" : "days"}${h ? ` ${h} h` : ""}` : h > 0 ? `${h} h` : m > 0 ? `${m} min` : FEES.now;
  if (realMs === null) return game;
  return FEES.real(game, realWords(realMs));
}
/** Real time, as the live world's other lines say it: "45s", "12m", "2h 05m", "3d 4h". */
function realWords(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s}s`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  if (m < 48 * 60) return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

/** The clock time a bill falls due, for a tooltip or a test: "00:00". */
export const dueClock = (t: number): string => hhmm(t);

// --- Where the money can come from, while a fee is due ------------------------------------------------------------------

/** The places a stopped company may raise money from (the orders the engine still takes from it), in the order shown. */
export type SourceKey = "reserve" | "reserveComing" | "invoices" | "cashouts" | "buy" | "brokerage" | "stake" | "airdrop";

export interface Source {
  key: SourceKey;
  /** What it would bring, in FD (the Reserve, invoices, cash-outs, the brokerage, the stake) or dollars (the wallet, to buy FD). */
  fd: number;
  usd: number;
  /** The game day it reaches cash (the Reserve's withdrawal lands at that day's end); null: at once, or not said. */
  day: number | null;
  /** How many (invoices). */
  count: number;
}

/**
 * Where a stopped company's money can come from: each order the engine still takes from it that brings its own money to
 * its cash. The Reserve, the Reserve already on its way, invoices cashed now, cash-outs taken back and the brokerage's
 * cash are the engine's own figures (feeMoneyFrom: each as the order would bring it into cash); the wallet's dollars to
 * buy FD with once the token trades, the stake and the rest of the airdrop are the company's own, with their doors on
 * Money and Finance. A place that would bring nothing is left out; none while the company is closed (only the fee itself
 * is taken then), nor while it runs. The engine also takes pool withdrawals and Equipment Finance deposits back while
 * stopped; the page has no screen for either, so they have no row.
 */
export function moneySources(w: World, c0: Company): Source[] {
  const c = feeCarrier(w, c0);
  if (noticeState(w, c) !== "stopped") return [];
  const m = feeMoneyFrom(w, c);
  if (!m) return [];
  const out: Source[] = [];
  const row = (key: SourceKey, fd: number, o: Partial<Source> = {}) => out.push({ key, fd, usd: 0, day: null, count: 0, ...o });
  if (m.reserve.fd >= 0.5) row("reserve", m.reserve.fd, { day: m.reserve.day });
  if (m.reserveComing && m.reserveComing.fd >= 0.5) row("reserveComing", m.reserveComing.fd, { day: m.reserveComing.day });
  if (m.invoices.fd >= 0.5) row("invoices", m.invoices.fd, { count: m.invoices.count });
  if (m.cashOutsFd >= 0.5) row("cashouts", m.cashOutsFd);
  if (tokenLive(w) && c.usd.wallet >= 1 && open(w, c, "buy_fd")) row("buy", 0, { usd: c.usd.wallet });
  if (m.brokerageFd >= 0.5) row("brokerage", m.brokerageFd);
  if (c.stakedFd >= 1 && open(w, c, "unstake_fd")) row("stake", c.stakedFd, { day: dayOf(w.t, w.cfg) + w.cfg.token.staking.exitDays });
  const a = c.airdrop;
  if (tokenLive(w) && a && a.weeksLeft > 0 && !a.claimedEarly && open(w, c, "claim_airdrop_now")) row("airdrop", 0);
  return out;
}

/** The fees let the company give an order of this kind now (fees.ts feeOrderRefusal; the order's other rules aside). */
const open = (w: World, c: Company, type: Action["type"]): boolean => feeOrderRefusal(w, c, { type } as Action) === null;

// --- Every other order, shut beforehand while the fees stop it ------------------------------------------------------------

/**
 * Why the fees shut a press that gives an order of `type` for the company in view (or `as`, its carrier or brokerage), in
 * the words a refused press gets (feeRefusal's), or null: the engine's own answer (fees.ts feeOrderRefusal) for that
 * company now. A control whose order the engine takes while stopped (paying, bringing money in, the settings) stays open.
 */
export function feeShutWords(w: World, c: Company | null, type: Action["type"]): string | null {
  if (!c) return null;
  const r = feeOrderRefusal(w, c, { type } as Action);
  return r === null ? null : refusalText(r);
}

/**
 * Whether a refusal said on a screen was the fees' (feeRefusal's words for a fee due or a closure) and no longer stands:
 * the company it came from runs again. A screen that keeps a refusal line drops such a one then.
 */
export function feeWordsGone(w: World, c: Company | null, text: string): boolean {
  if (!c || (text !== FEES.refused && text !== FEES.refusedBroker && text !== FEES.refusedClosed)) return false;
  const s = noticeState(w, c);
  return s !== "stopped" && s !== "closed";
}

/** A fee refusal's words, without the band's pulse (a shut press says them before it is pressed). */
function refusalText(reason: string): string | null {
  const r = reason.toLowerCase();
  if (r.startsWith(FEE_DUE_REFUSAL)) return FEES.refused;
  if (r.startsWith("its carrier has a fee due")) return FEES.refusedBroker;
  if (r.startsWith("the company was liquidated for unpaid fees") || r.startsWith("its carrier was liquidated for unpaid fees") || r.startsWith("the company is being liquidated for unpaid fees")) return FEES.refusedClosed;
  return null;
}

// --- A closed company: its way back -------------------------------------------------------------------------------------

/**
 * How the way back would be paid now, as the engine's pay_fee takes it (fees.ts payFee, chargeFee): in dollars from the
 * wallet where fees are paid in dollars; in FD where they are paid in FD, from the FD the company holds, and before the
 * token launches the FD it doesn't hold bought within the order at the day's price from the wallet's dollars. The engine
 * has no getter for that split, so `fromFd` and `fromUsd` follow chargeFee's own arithmetic here, in this one place.
 * `why`: the reason the order would be refused now, else null.
 */
export interface BackPay {
  usd: number;
  fd: number;
  /** FD taken from the company's cash, and the dollars taken from its wallet for the rest (0 when the FD covers it). */
  fromFd: number;
  fromUsd: number;
  /** The token trades: the way back is paid in FD only, bought on Money first where the cash is short. */
  live: boolean;
  why: string | null;
}

export function backPay(w: World, v: FeeView, pay: "fd" | "usd"): BackPay | null {
  const b = v.comeback;
  if (!b) return null;
  const live = w.token.launchDay !== null;
  if (pay === "usd") return { usd: b.usd, fd: b.fd, fromFd: 0, fromUsd: b.usd, live, why: b.usd > v.walletUsd + 1e-9 ? FEES.shortUsd(usdc(v.walletUsd)) : null };
  if (!Number.isFinite(b.fd)) return { usd: b.usd, fd: b.fd, fromFd: 0, fromUsd: 0, live, why: FEES.noPrice };
  if (v.cashFd >= b.fd - 1e-9) return { usd: b.usd, fd: b.fd, fromFd: b.fd, fromUsd: 0, live, why: null };
  if (live) return { usd: b.usd, fd: b.fd, fromFd: b.fd, fromUsd: 0, live, why: FEES.shortFd(fdc(v.cashFd)) };
  const fromFd = Math.max(0, Math.floor(v.cashFd * 100) / 100);
  const fromUsd = Math.ceil((b.fd - fromFd) * v.priceUsd * 100) / 100;
  return { usd: b.usd, fd: b.fd, fromFd, fromUsd, live, why: fromUsd > v.walletUsd + 1e-9 ? FEES.shortBoth(fdc(v.cashFd), usdc(v.walletUsd)) : null };
}

/**
 * What a closed company's way back still waits for (the engine's feeComebackDay, and liquidationHolds for itself and the
 * brokerage wound up with it): "date" while the liquidation's least wait runs (the day it is over at the soonest); "trucks"
 * once that day has passed and what it owns is still on the lot or out (its listings still open are counted); "now" once
 * it may come back; null when it can't (barred for good).
 */
export type BackWait = { kind: "date"; day: number; holds: boolean } | { kind: "trucks"; listed: number } | { kind: "now" } | null;

export function backWait(w: World, v: FeeView): BackWait {
  const b = v.comeback;
  if (!b) return null;
  if (b.now) return { kind: "now" };
  const c = v.carrier;
  const today = dayOf(w.t, w.cfg);
  const { listed, holds } = windingHolds(w, c);
  const since = c.liquidatingSince;
  const waited = since !== null && today - since >= w.cfg.insolvency.restartAfterDays;
  return waited && holds ? { kind: "trucks", listed } : { kind: "date", day: b.day, holds };
}

/**
 * What a closed company's wind-up still holds (liquidationHolds for itself and the brokerage wound up with it), with its
 * listings still open on the lot counted; read whether or not it may come back.
 */
export function windingHolds(w: World, c: Company): { listed: number; holds: boolean } {
  const bro = woundUpBrokerage(w, c);
  const listed = lotListings(w).filter((l) => l.sellerId === c.id || (bro !== null && l.sellerId === bro.id)).length;
  return { listed, holds: liquidationHolds(w, c) || (bro !== null && bro.liquidatingSince !== null && liquidationHolds(w, bro)) || listed > 0 };
}

/** The person's brokerage wound up with its carrier at a fee closure (the engine's fee account keeps it), else null. */
export function woundUpBrokerage(w: World, c: Company): Company | null {
  const id = feeRecord(w, c)?.bro;
  const b = id !== undefined ? w.companies[id - 1] : undefined;
  return b && b.retiredDay === undefined ? b : null;
}

/**
 * The person's brokerage as a stop or a closing touches it (A3): stopped, it takes no tender and may move its cash to the
 * carrier; closed, it is wound up with the carrier: its open loads run to delivery, what it holds is forfeited when the
 * liquidation is over, and it comes back with the carrier (not where the carrier is barred for good). Null for a person
 * with no brokerage.
 */
export interface BrokerageAt {
  name: string;
  /** Stopped: whether its cash may move to the carrier now (the engine's capitalHeld). */
  canMove: boolean;
  /** Its cash now, and its loads still on the road. */
  cashFd: number;
  openLoads: number;
  /** Wound up with the carrier (closed for fees). */
  woundUp: boolean;
}

export function brokerageAt(w: World, c: Company): BrokerageAt | null {
  const closed = noticeState(w, c) === "closed";
  const b = closed ? woundUpBrokerage(w, c) : c.partnerId !== undefined ? (w.companies[c.partnerId - 1] ?? null) : null;
  if (!b || b.role !== "broker" || b.human !== true || b.retiredDay !== undefined) return null;
  return { name: b.name, canMove: capitalHeld(w, b) === null, cashFd: w.ledger.balance(companyAccount(b.id)), openLoads: Math.max(0, b.openBrokerLoads), woundUp: closed };
}

/**
 * What a closed company comes back with (A4): the free path's leased truck and none of its own (they were sold), and
 * what it owed still owed: its cash where it is below 0 and its judgments, as the engine keeps them through a comeback
 * (solvency.ts refile with keepDebts).
 */
export function backWith(w: World, v: FeeView): { cashFd: number; judgmentFd: number } {
  return { cashFd: v.cashFd, judgmentFd: v.carrier.judgmentFd ?? 0 };
}

/**
 * Whether a closed company is shut (the engine's feeShut): its wind-up over and what it held forfeited. Until then what it
 * holds is still to be forfeited at the shut.
 */
export const feeIsShut = (w: World, v: FeeView): boolean => v.state === "closed" && feeShut(w, v.carrier);

/** A brokerage wound up with its carrier comes back with no licence stake where staking is on (token.staking). */
export const stakingOn = (w: World): boolean => w.cfg.token.staking?.enabled === true;

/** The free path's lease deposit toward a first truck starts again after a comeback (freeEntry.leases.byValue). */
export const leaseDepositOn = (w: World): boolean => {
  const b = w.cfg.freeEntry.leases.byValue;
  return b.enabled && b.depositToPurchase;
};

/** An FD figure that may be below zero, with the minus the page prints: "−500". */
export const fdSigned = (x: number): string => (x < -0.005 ? `−${fdc(-x)}` : fdc(x));

/** The stop's lists say what the company has that a stop touches: places that serve others (a business or facility of its own). */
export function ownsPlaces(w: World, c: Company): boolean {
  return businessesOf(w, c.id).length > 0 || facilitiesOf(w, c.id).length > 0;
}

// --- A press refused because of the fees -------------------------------------------------------------------------------

/** The engine's refusal while a fee is due and unpaid (fees.ts feeOrderRefusal, board.ts bookLoad). */
export const FEE_DUE_REFUSAL = "a fee is due";
let refusedHook: (closed: boolean) => void = () => {};
let closedNow: () => boolean = () => false;
/** What a refusal for a fee does on the page besides its words (ui/FeeNotice.tsx: the band pulses, Pay now in view). */
export function setFeeRefusedHook(f: (closed: boolean) => void, closed: () => boolean): void {
  refusedHook = f;
  closedNow = closed;
}

/**
 * A refusal's words when the fees are behind it, in Julia's words; null for any other refusal. A fee due (the carrier's
 * or, seen from its brokerage, its carrier's) and a company closed for fees point at the band and the Fees page, and the
 * band pulses; the truck limit before filing and a sale before filing point at filing on the Fees page.
 */
export function feeRefusal(reason: string): string | null {
  const r = reason.toLowerCase();
  if (r.startsWith(FEE_DUE_REFUSAL)) {
    refusedHook(false);
    return FEES.refused;
  }
  if (r.startsWith("its carrier has a fee due")) {
    refusedHook(false);
    return FEES.refusedBroker;
  }
  if (r.startsWith("the company was liquidated for unpaid fees") || r.startsWith("its carrier was liquidated for unpaid fees") || r.startsWith("the company is being liquidated for unpaid fees")) {
    refusedHook(true);
    return FEES.refusedClosed;
  }
  if ((r.startsWith("your authority is revoked") || r.startsWith("the company is being wound up")) && closedNow()) {
    refusedHook(true);
    return FEES.refusedClosed;
  }
  const limit = /^until you file your authority you can run (\d+) trucks/.exec(r);
  if (limit) return FEES.refusedLimit(Number(limit[1]));
  if (r.startsWith("file your authority first")) return FEES.refusedFile;
  if (r.startsWith("this account is barred for good")) return FEES.refusedBarred;
  return null;
}

/** The day of the first bill the company pays itself after `addUsd` more credit (its credit drawn at each bill). */
export function selfPayDay(w: World, v: FeeView, addUsd = 0): number | null {
  if (!v.next || v.next.overdue || !v.bill) return null;
  const bill = v.bill.today.usd;
  if (!(bill > 0)) return null;
  const weeks = Math.floor(((v.credit?.usd ?? 0) + addUsd + 1e-9) / bill);
  return v.next.day + weeks * feeRules(w).weekDays;
}

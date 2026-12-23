import {
  cashNowRate,
  companyAccount,
  feeAuthority,
  feeComebackDay,
  feeComebackUsd,
  feeCredit,
  feeFdFor,
  feeFiler,
  feeNextDue,
  feeOwed,
  feePrepayRoom,
  feePriceUsd,
  feeRecord,
  feeState,
  feeWeekBill,
  feeWeekDays,
  prepayDiscount,
  reserveFd,
  reserveOn,
  tokenLive,
  type Company,
  type FeeBill,
  type FeeOwed,
  type FeeState,
  type World,
} from "@lanes/engine";
import { FEES } from "./copy-fees.js";
import { grouped, hhmm, shortDate, weekdayDate } from "./format.js";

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
/** FD to the cent, as a fee is paid: "50.00". */
export const fdc = (x: number): string => {
  if (!Number.isFinite(x)) return "–";
  const v = cents(x);
  return `${grouped(Math.floor(v))}.${String(Math.round((v - Math.floor(v)) * 100)).padStart(2, "0")}`;
};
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
export type SourceKey = "reserve" | "invoices" | "cashouts" | "buy" | "brokerage";

export interface Source {
  key: SourceKey;
  /** What it would bring, in FD (the Reserve, invoices, cash-outs, the brokerage) or dollars (the wallet, to buy FD). */
  fd: number;
  usd: number;
  /** Game days until it reaches cash (the Reserve's settle), 0 at once. */
  days: number;
}

/**
 * Where a stopped company's money can come from: each order the engine still takes from it that brings its own money to
 * its cash, with what it would bring where the engine can say. A place that would bring nothing is left out; none while
 * the company is closed (only the fee itself is taken then), nor while it runs.
 */
export function moneySources(w: World, c0: Company): Source[] {
  const c = feeCarrier(w, c0);
  if (noticeState(w, c) !== "stopped") return [];
  const out: Source[] = [];
  if (reserveOn(w)) {
    const fd = reserveFd(w, c.id);
    if (fd >= 0.5) out.push({ key: "reserve", fd, usd: 0, days: Math.max(0, w.cfg.cashReserve.settleDays) });
  }
  let cashNow = 0;
  for (const r of w.receivables) {
    if (r.holder !== c.id) continue;
    const rate = cashNowRate(w, c, r);
    if (typeof rate === "number") cashNow += r.amountFd * (1 - rate);
  }
  if (cashNow >= 0.5) out.push({ key: "invoices", fd: cashNow, usd: 0, days: 0 });
  const bridge = w.cfg.token.bridge;
  const waiting = c.withdrawals.reduce((s, r) => s + r.fd, 0);
  if (bridge.enabled && waiting >= 0.5) out.push({ key: "cashouts", fd: waiting * (1 - bridge.cancelBurn), usd: 0, days: 0 });
  if (tokenLive(w) && c.usd.wallet >= 1) out.push({ key: "buy", fd: 0, usd: c.usd.wallet, days: 0 });
  const b = c.partnerId !== undefined ? w.companies[c.partnerId - 1] : undefined;
  if (b && b.role === "broker" && b.human === true && b.liquidatingSince === null) {
    const fd = w.ledger.balance(companyAccount(b.id)) / (1 + w.cfg.brokerage.transferFeePct);
    if (fd >= 0.5) out.push({ key: "brokerage", fd, usd: 0, days: 0 });
  }
  return out;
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

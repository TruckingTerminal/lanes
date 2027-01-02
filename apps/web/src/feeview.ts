import {
  businessesOf,
  capitalHeld,
  companyAccount,
  dayOf,
  facilitiesOf,
  feeAuthority,
  feeBillPay,
  feeClosureForfeit,
  feeComebackDay,
  feeComebackPay,
  feeComebackUsd,
  feeCredit,
  feeCreditCover,
  feeFdFor,
  feeFiler,
  feeMoneyFrom,
  feeNextDraw,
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
  feeWindUpFunds,
  liquidationHolds,
  lotListings,
  PERMANENT_BAR,
  prepayDiscount,
  threePartsOn,
  tokenLive,
  weeklyMinimumRentFd,
  type Action,
  type Company,
  type FeeBill,
  type FeeClosureForfeit,
  type FeeComebackPay,
  type FeeCreditCover,
  type FeeNextDraw,
  type FeeOwed,
  type FeeState,
  type FeeWindUpFunds,
  type PoolLine,
  type World,
} from "@lanes/engine";
import { closedMonths, openMonth, owedBy } from "./books.js";
import { cleanLoads } from "./brokerrules.js";
import { FEES, type BrokerHold } from "./copy-fees.js";
import { fdCents } from "./copy-sale.js";
import { fdFull, grouped, hhmm, shortDate, weekdayDate } from "./format.js";
import { heldBackFor } from "./owedui.js";

/**
 * The fees as the page reads them (engine fees.ts): every call into the engine's fee rules is in this file, so a rename
 * there is one edit here. The notice, the card on Money and the Fees page read a FeeView; nothing here writes the world.
 * Each figure is an engine getter's: the week's bill and its parts (feeWeekBill), the next bill on the week's peak
 * (feeNextDue), what that bill will draw from credit and from the company's cash, and whether they cover it (feeNextDraw),
 * the room left to pay ahead (feePrepayRoom) and its discount (prepayDiscount), who pays for a brokerage (feeFiler), what
 * pay_fee takes for the bills due (feeBillPay) and for a closed company's way back (feeComebackPay, feeComebackUsd,
 * feeComebackDay), and what a closure would forfeit today (feeClosureForfeit).
 *
 * The notice's states: "none" (the fees are off, or the company pays none: nothing is drawn), "calm" (paid up, the next
 * bill more than `comingDays` away or covered by credit), "coming" (the next bill within `comingDays` and not covered),
 * "dueSoon", "stopped" and "closed" (the engine's dueSoon, stopped and liquidated: from the first day of its fee
 * liquidation until it comes back). A company being wound up, not for fees, with nothing due reads "calm": its Fees page
 * still sells weeks ahead.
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
    /** What a closure's forfeit burns; the rest goes to the haulers' pot. */
    forfeitBurnShare: k.forfeitBurnShare,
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
/** FD that pays a fee, what is lacking for it and what is held to pay it: to the cent where it has cents, as the engine takes it. */
export const fdPay = (x: number): string => (Number.isFinite(x) ? (x < -0.005 ? `−${fdCents(-x)}` : fdCents(x)) : "–");
/** A percent from a share or a percent figure: "5%". */
export const pctOf = (x: number): string => `${Math.round(x * 100) / 100}%`;

/**
 * Today's bill for a week. In a wind-up feeWeekBill reads nothing, while the room to pay ahead still does: maxWeeks of that
 * bill, less the credit held (feePrepayRoom).
 */
function weekToday(w: World, c: Company): number {
  const bill = feeWeekBill(w, c);
  if (bill) return bill.today.usd;
  const room = feePrepayRoom(w, c);
  return room && room.usd > 0.005 ? cents((room.usd + (feeCredit(w, c)?.usd ?? 0)) / w.cfg.token.fees.prepay.maxWeeks) : 0;
}

/** What `n` weeks ahead cost now, as the engine charges them: today's bill n times (their face), less prepayDiscount. */
export function prepayPrice(w: World, c: Company, n: number): { faceUsd: number; usd: number; fd: number; off: boolean } {
  const face = cents(weekToday(w, c) * n);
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
  if (s === "none") return feeWindUpFunds(w, c) ? "calm" : "none";
  if (s === "liquidated") return "closed";
  if (s === "stopped") return "stopped";
  if (s === "dueSoon") return "dueSoon";
  const next = feeNextDue(w, c);
  const day = w.t / w.cfg.time.gameMinutesPerDay;
  return next && next.day - day <= comingDays(w) && next.usd > 0.005 ? "coming" : "calm";
}

/** The credit held that was paid in FD, which the token's launch ends (launchEnds). */
const fdCredit = (w: World, c: Company): number => Math.max(0, (feeCredit(w, c)?.usd ?? 0) - (feeRecord(w, c)?.creditUsd ?? 0));

/**
 * The token launches before the coming bill is paid, so credit paid in FD covers none of it: as much as may still be paid
 * ahead (feePrepayRoom) would leave that bill to pay, and the launch is why (feeCreditCover).
 */
function launchFirst(w: World, c: Company): boolean {
  const x = feeCreditCover(w, c, feePrepayRoom(w, c)?.usd ?? 0, "fd");
  return x !== null && x.comingLeftUsd > 0.005 && x.launchEnds;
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
  /**
   * The next bill as the engine would draw it (feeNextDraw): from credit, then from the company's cash, whether they cover
   * it, the owner's switch, and what tonight takes while a bill is unpaid. Null where no bill is ever taken from cash
   * (dueFromCash off, or fees paid in dollars), and while the company is being wound up.
   */
  draw: FeeNextDraw | null;
  /** FD the cash lacks for the draw, the engine's own figure: tonight's while a bill is unpaid, else the next bill's (feeNextDraw lacksFd); 0 when it covers it or the owner's switch is off. */
  lacksFd: number;
  /** Being wound up, for its debts or a revoked authority: what is due can be paid, and weeks ahead, with nothing from the company (funds). */
  windUp: boolean;
  /** Then: what pays its fees beside the wallet's dollars (the engine's feeWindUpFunds), the brokerage's name, and how much of its cash is kept back (callBackFd, up to what it holds); null outside one. */
  funds: (FeeWindUpFunds & { name: string; keptFd: number }) | null;
  /** The week that ends at the wind-up's first midnight is still to fall due then; no later one does. */
  windTonight: boolean;
  /** Wound up with its authority barred for good: it never restarts (safety.ts), and it is sold no weeks ahead. */
  barred: boolean;
  /** The token trades: a bill still to come takes an FD figure that moves with the day's price. */
  live: boolean;
  /** The token launches before the next bill is paid and ends what is paid ahead in FD (launchFirst): no week ahead paid in FD can cover that bill. */
  launch: boolean;
  /** This world takes fees in dollars too. */
  dollars: boolean;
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
  const funds = feeWindUpFunds(w, c);
  const windUp = funds !== null;
  const barred = windUp && barredForGood(c);
  const cashFd = w.ledger.balance(companyAccount(c.id));
  const draw = cashDraw(w, c);
  const bill = feeWeekBill(w, c);
  const credit = feeCredit(w, c);
  // With dollars taken too, a week ahead can still be paid in them; FD credit held ends all the same.
  const launch = n !== null && !n.overdue && launchFirst(w, c) && (fdCredit(w, c) > 0.005 || !payWays(w).includes("usd"));
  const closeDay = state === "stopped" && !windUp && rec && owed ? rec.next + Math.max(0, k.liquidateAfterWeeks - 1 - owed.unpaidInARow) * k.weekDays : null;
  return {
    state,
    carrier: c,
    t: w.t,
    next: n ? { ...n, fd: feeFdFor(w, n.usd), dueT: n.overdue ? w.t : n.day * day } : null,
    bill,
    credit,
    owed,
    closeDay,
    comeback: backUsd !== null && backDay ? { usd: backUsd, fd: feeFdFor(w, backUsd), day: backDay.day, now: backDay.now } : null,
    authority: feeAuthority(w, c),
    draw,
    lacksFd: (draw?.tonight ?? draw)?.lacksFd ?? 0,
    windUp,
    funds: funds && {
      ...funds,
      name: funds.brokerageId === null ? "" : (w.companies[funds.brokerageId - 1]?.name ?? ""),
      keptFd: funds.brokerageId === null ? 0 : Math.max(0, Math.min(funds.callBackFd, w.ledger.balance(companyAccount(funds.brokerageId)))),
    },
    windTonight: windUp && rec !== null && !rec.liq && rec.next <= dayOf(w.t, w.cfg) + 1,
    barred,
    live: tokenLive(w),
    launch,
    dollars: payWays(w).includes("usd"),
    priceUsd: feePriceUsd(w),
    cashFd,
    walletUsd: c.usd.wallet,
    first: (rec?.weeksPaid ?? 0) === 0 && (rec?.dueUsd ?? 0) <= 0.005 && state !== "closed",
    room: state === "stopped" || state === "closed" || barred ? 0 : prepayRoom(w, c),
  };
}

/** Its authority is revoked with no end to the bar. */
const barredForGood = (c: Company): boolean => c.authority.status === "revoked" && c.authority.barredUntil !== null && c.authority.barredUntil >= PERMANENT_BAR;

/** The next bill's draw (feeNextDraw), where bills may be taken from the company's cash: never where fees are paid in dollars alone. */
const cashDraw = (w: World, c: Company): FeeNextDraw | null => (feeRules(w).payIn === "usd" ? null : feeNextDraw(w, c));

/** Whether the next bill is taken from the company's cash by itself, as its owner's switch stands (set_fee_from_cash). */
export const fromCash = (v: FeeView): boolean => v.draw !== null && v.draw.on;
/** The next bill is covered as things stand: by credit, or by credit and the cash it is taken from. */
export const billCovered = (v: FeeView): boolean => (v.draw ? v.draw.covered : (v.next?.usd ?? 0) <= 0.005);
/** An FD figure a bill still to come would take: "about" once the token trades, since its price moves. */
export const fdLater = (v: FeeView, fd: number): string => (v.live ? FEES.about(fdc(fd)) : fdPay(fd));

/** What was paid ahead in FD ends at the token's launch, which is still to come (token.fees.launchEndsBetaPaid). */
export const launchEnds = (w: World): boolean => w.cfg.token.fees.launchEndsBetaPaid === true && w.token.launchDay === null;
/** The filing the company has ends at the token's launch: one paid in FD (launchEnds). */
export const filingEnds = (w: World, c: Company): boolean => launchEnds(w) && feeRecord(w, c)?.authUsd !== true;

/** The FD that pays `usd` of fees now. */
export const fdFor = (w: World, usd: number): number => feeFdFor(w, usd);

/** One bill of the weekly fee ahead: the day it is due, the day whose end it settles in, and the FD it takes. */
export interface FeeNight {
  day: number;
  night: number;
  fd: number;
}
/**
 * The weekly fee's bills up to the night `last`, for the two pictures of cash ahead (figures.ts cashPath, pro/ahead.ts), as
 * the engine takes them (fees.ts feesDay): a bill unpaid is taken tonight, then each week's as its day starts, from credit
 * first. This week's is on the most trucks run in it so far; the later ones on today's. The owner's switch for paying from
 * cash moves nothing here: the fee is owed either way. Empty for a company that pays none of its own; `noPrice`: a bill has
 * no FD price now and is left out.
 */
export function feeNights(w: World, c: Company, last: number): { bills: FeeNight[]; noPrice: boolean } {
  const bills: FeeNight[] = [];
  let noPrice = false;
  const bill = feeCarrier(w, c) === c ? feeWeekBill(w, c) : null;
  if (!bill) return { bills, noPrice };
  const today = dayOf(w.t, w.cfg);
  const r = feeRecord(w, c);
  const add = (day: number, night: number, usd: number): void => {
    if (!(usd > 0.005)) return;
    const fd = feeFdFor(w, usd);
    if (Number.isFinite(fd)) bills.push({ day, night, fd });
    else noPrice = true;
  };
  add(today, today, r?.dueUsd ?? 0);
  let credit = r?.credit ?? 0;
  const first = r?.next ?? Math.max(c.createdDay, today) + feeWeekDays(w);
  for (let day = first; day - 1 <= last; day += feeWeekDays(w)) {
    const usd = (day === first ? bill.peak : bill.today).usd;
    const used = Math.min(credit, usd);
    credit -= used;
    add(day, day - 1, cents(usd - used));
  }
  return { bills, noPrice };
}

/** An order for weeks of the fee paid ahead: its day, the weeks, and whether FD paid. */
export interface AheadOrder {
  day: number;
  weeks: number;
  inFd: boolean;
}
/** A carrier's orders for weeks paid ahead, oldest first: state.ts hands over the reader, since it holds the game and its list of orders. */
let aheadOrders = (_w: World, _c: Company): AheadOrder[] => [];
export const readAheadOrders = (read: (w: World, c: Company) => AheadOrder[]): void => void (aheadOrders = read);

/**
 * What the weekly fee put into the company's spending of its last `weeks` closed weeks, the newest closed at the check of
 * the day `check`: the burned part of each bill taken in them and of the weeks paid ahead in them, which is all of a fee the
 * engine counts as spending (the rest is held by the studio). A bill is taken after the check of its own midnight, so it is
 * in the next week's; one that weeks paid ahead covered took no cash.
 * An estimate: the books date a fee by its month alone, so each is at today's bill and at most what its month burned. In a
 * shared world the page has no list of the orders, so weeks paid ahead stay in, and a bill they covered may count as paid.
 */
export function feeSpent(w: World, c: Company, check: number, weeks: number): number {
  const r = feeCarrier(w, c) === c ? feeRecord(w, c) : null;
  const usd = r ? feeWeekBill(w, c)?.peak.usd : undefined;
  if (!r || usd === undefined) return 0;
  const fd = feeFdFor(w, usd);
  if (!Number.isFinite(fd)) return 0;
  const wd = feeWeekDays(w);
  const from = check - 7 * weeks;
  const open = openMonth(w, c);
  const months = open ? [open, ...closedMonths(w, c)] : [];
  const burned = new Map(months.map((m) => [m, Math.max(0, -(m.flows.token ?? 0))]));
  let sum = 0;
  const take = (day: number, paidFd: number): void => {
    const month = months.find((m) => m.fromDay <= day);
    const part = Math.min(cents(paidFd * w.cfg.token.fees.burnShare), month ? burned.get(month)! : 0);
    if (month) burned.set(month, burned.get(month)! - part);
    sum += part;
  };
  // An order is given by day, before its own midnight's check.
  const ahead = aheadOrders(w, c).filter((o) => o.day >= r.authFrom);
  for (const o of ahead) if (o.inFd && o.day > from && o.day <= check) take(o.day, prepayPrice(w, c, o.weeks).fd);
  let credit = 0;
  for (let due = r.authFrom + wd; due < r.next; due += wd) {
    credit += ahead.reduce((s, o) => s + (o.day >= due - wd && o.day < due ? o.weeks : 0), 0);
    if (credit > 0) credit--;
    else if (due - 1 >= from && due - 1 < check && !r.bills.some(([, day]) => day === due)) take(due - 1, fd);
  }
  return sum;
}

/**
 * What a pay in FD or dollars can't cover now, for what takes FD alone or dollars alone: weeks paid ahead (in a wind-up, FD
 * from the brokerage: FeeView.funds). The reason its button is shut, or null. A bill due and the way back read billPay and
 * backPay.
 */
export function cantPay(v: FeeView, usd: number, pay: "fd" | "usd", fd: number): string | null {
  if (pay === "usd") return usd > v.walletUsd + 1e-9 ? FEES.shortUsd(usdc(usd), usdc(v.walletUsd)) : null;
  if (!Number.isFinite(fd)) return FEES.noPrice;
  if (v.funds) return fd > v.funds.fd + 1e-9 || v.funds.held !== null || v.funds.brokerageId === null ? aheadShort(v, v.dollars, fdPay(fd)) : null;
  return fd > v.cashFd + 1e-9 ? FEES.shortFd(fdPay(fd), fdPay(v.cashFd)) : null;
}

/** Why the brokerage can't pay weeks ahead in FD in a wind-up. `dollars`: this world takes fees in dollars too. */
function aheadShort(v: FeeView, dollars: boolean, need: string | null): string {
  const u = v.funds!;
  if (u.brokerageId === null) return FEES.windAheadNone(dollars);
  const hold = brokerHold(u.held);
  return hold ? FEES.windAheadHeld(u.name, hold) : FEES.windAheadShort(need, u.name, fdPay(u.fd), u.keptFd >= 0.5 ? fdc(u.keptFd) : null);
}

/**
 * pay_fee's refusals in a wind-up (the engine's own words, fees.ts windUpShort and payFee), as the page says them: what is
 * missing and what would open it. `need`: what the pay takes, where it is known. Null for any other refusal.
 */
export function windWords(v: FeeView, reason: string, need: { usd: string; fd: string } | null): string | null {
  const r = reason.toLowerCase();
  const u = v.funds;
  if (r.startsWith("the company is being liquidated: filing its authority")) return v.barred ? FEES.windUpFileBarred : FEES.windUpFile;
  if (r.startsWith("the company is barred for good: it can't file its authority")) return FEES.windUpFileBarred;
  if (r.startsWith("no bill falls due for a company barred for good")) return FEES.aheadBarred;
  if (!u) return null;
  const have = usdc(v.walletUsd);
  if (r === "not enough dollars") return FEES.windShortWallet(need?.usd ?? null, have, u.brokerageId !== null);
  if (r.startsWith("not enough dollars, and its brokerage can't pay now")) return FEES.windShortHeld(u.name, brokerHold(reason.slice(reason.indexOf(": ") + 2))!, need?.usd ?? null, have);
  if (r.startsWith("not enough fd in its brokerage") && r.endsWith(" or dollars")) return FEES.windShortBoth(need, u.name, fdPay(u.fd), u.keptFd >= 0.5 ? fdc(u.keptFd) : null, have);
  if (r.startsWith("not enough fd in its brokerage") || r.startsWith("its brokerage can't pay now") || r.startsWith("during its liquidation, a company's weeks ahead")) return aheadShort(v, v.dollars, null);
  return null;
}

/** The ways a fee may be paid in this world, FD first. */
export function payWays(w: World): ("fd" | "usd")[] {
  const p = feeRules(w).payIn;
  return p === "either" ? ["fd", "usd"] : [p];
}

/** The fee orders the screens send. */
export const PAY = {
  due: (pay: "fd" | "usd") => ({ type: "pay_fee" as const, in: pay }),
  /** The owner's switch: whether bills are taken from the company's cash. It moves no money. */
  fromCash: (on: boolean) => ({ type: "set_fee_from_cash" as const, on }),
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
export type SourceKey = "reserve" | "reserveComing" | "invoices" | "cashouts" | "buy" | "brokerage" | "stake" | "stakeComing" | "finance" | "pool" | "poolsComing" | "airdrop";

export interface Source {
  key: SourceKey;
  /** What it would bring, in FD (the Reserve, invoices, cash-outs, the brokerage, the stake) or dollars (the wallet, to buy FD). */
  fd: number;
  usd: number;
  /** The game day it reaches cash, as that day begins (the stake's and a pool's at the soonest); null: at once, or not said. */
  day: number | null;
  /** How many (invoices). */
  count: number;
  /** Taken back at once instead, what it brings after the burn (the stake). */
  nowFd: number;
  /** Claimed now, it waits its turn behind the supply ceiling (the airdrop). */
  queued: boolean;
  /** The lending pool (a pool's deposit). */
  line: PoolLine | null;
}

/** Whether the screens say where the company's own cash can be raised from (a wind-up's fees never come from it: FeeView.funds): while stopped, and while a bill close ahead is to come from cash that is short of it. */
export function needsMoney(v: FeeView): boolean {
  if (v.state === "stopped") return !v.windUp;
  return (v.state === "coming" || v.state === "dueSoon") && fromCash(v) && !billCovered(v);
}

/**
 * Where the money for a fee can come from: the engine's own figures (feeMoneyFrom), each as its order would bring it into
 * the company's cash: the Reserve and what is on its way out of it, invoices cashed now, cash-outs taken back, the
 * brokerage's cash, the stake and what is on its way out of it, the Equipment Finance deposit, each pool's deposit and what
 * is on its way out of them, and the rest of the airdrop. While a bill close ahead is short, the wallet's dollars too, to
 * buy FD with once the token trades; a bill already due takes those dollars itself (feeBillPay). A place that would bring
 * nothing is left out; none while the company is closed, wound up, or needs none.
 */
export function moneySources(w: World, c0: Company): Source[] {
  const c = feeCarrier(w, c0);
  const v = feeView(w, c);
  if (!v || !needsMoney(v)) return [];
  const m = feeMoneyFrom(w, c);
  if (!m) return [];
  const out: Source[] = [];
  const row = (key: SourceKey, fd: number, o: Partial<Source> = {}) => {
    if (fd >= 0.5 || (o.usd ?? 0) >= 1) out.push({ key, fd, usd: 0, day: null, count: 0, nowFd: 0, queued: false, line: null, ...o });
  };
  row("reserve", m.reserve.fd, { day: m.reserve.day });
  if (m.reserveComing) row("reserveComing", m.reserveComing.fd, { day: m.reserveComing.day });
  row("invoices", m.invoices.fd, { count: m.invoices.count });
  row("cashouts", m.cashOutsFd);
  if (v.state !== "stopped" && v.live && open(w, c, "buy_fd")) row("buy", 0, { usd: c.usd.wallet });
  row("brokerage", m.brokerageFd);
  row("stake", m.stake.fd, { day: m.stake.day, nowFd: m.stake.nowFd });
  if (m.stakeComing) row("stakeComing", m.stakeComing.fd, { day: m.stakeComing.day });
  row("finance", m.financeFd);
  for (const p of m.pools) row("pool", p.fd, { day: p.day, line: p.line });
  if (m.poolsComing) row("poolsComing", m.poolsComing.fd, { day: m.poolsComing.day });
  row("airdrop", m.airdrop.fd, { queued: m.airdrop.day === null });
  return out;
}

/** The fees let the company give an order of this kind now (fees.ts feeOrderRefusal; the order's other rules aside). */
const open = (w: World, c: Company, type: Action["type"]): boolean => feeOrderRefusal(w, c, { type } as Action) === null;

// --- Every other order, shut beforehand while the fees stop it ------------------------------------------------------------

/**
 * Why the fees shut a press that gives an order of `type` for the company in view (or `as`, its carrier or brokerage), in
 * the words a refused press gets (feeRefusal's), or null: the engine's own answer (fees.ts feeOrderRefusal) for that
 * company now, and through a wind-up the orders that wait for its restart (windUpShuts), a fee due or not. A control whose
 * order the engine takes while stopped (paying, bringing money in, the settings) stays open.
 */
export function feeShutWords(w: World, c: Company | null, type: Action["type"]): string | null {
  if (!c) return null;
  const r = feeOrderRefusal(w, c, { type } as Action);
  if (r !== null) return refusalText(r, waitWords(w, c, type));
  if (!windUpShuts(w, c, type)) return null;
  return waitWords(w, c, type)?.own ?? (barredForGood(c) ? FEES.windUpBarred : FEES.waitWindUp);
}

/** The orders the engine refuses a company being wound up, a fee due or not (actions.ts LIQUIDATING_BLOCKED). */
export const WIND_UP_SHUT: ReadonlySet<Action["type"]> = new Set<Action["type"]>(["place_bid", "book_load", "reposition_truck", "buy_asset", "buy_trailer", "rent_trailer", "buy_facility", "lease_truck", "borrow", "buy_listing", "unpark_truck", "offer_staff", "take_lease", "buy_asset_sale", "list_asset_sale", "expedite_order", "cure_loan", "pay_off_loan"]);
/** The orders it still takes from one whose authority is revoked (actions.ts ALLOWED_REVOKED); it refuses every other. */
export const REVOKED_OPEN: ReadonlySet<Action["type"]> = new Set<Action["type"]>(["wait", "transfer_capital", "reserve_withdraw", "cash_invoice", "cure_loan", "pay_off_loan", "refile_authority", "buy_fd", "bid_auction", "sell_fd", "cancel_withdrawal", "offer_fd", "claim_airdrop_now", "withdraw_finance", "withdraw_listing", "set_compliance", "set_vetting", "set_auto_staff", "standing_seen", "pay_fee", "set_pro", "set_fee_from_cash"]);

/** Two more it refuses then, each in the order's own rule: FD put into the Reserve (cashReserve.ts depositReserve) and an invoice cashed (receivables.ts cashNowRate). */
const WIND_UP_SHUT_TOO: ReadonlySet<Action["type"]> = new Set<Action["type"]>(["reserve_deposit", "cash_invoice"]);

/** Whether the standing orders wait for the restart too: a setting of the world's (insolvency.blocksStandingOrders), for a person's company. */
const ordersWait = (w: World, c: Company): boolean => c.human && w.cfg.insolvency.blocksStandingOrders === true;

/** With the fees on, whether the engine refuses the carrier's own order of `type` through its whole wind-up, not for unpaid fees. */
const windUpShuts = (w: World, c: Company, type: Action["type"]): boolean =>
  c.role !== "broker" &&
  c.liquidatingSince !== null &&
  feeWindUpFunds(w, c) !== null &&
  (WIND_UP_SHUT.has(type) || WIND_UP_SHUT_TOO.has(type) || (type === "set_standing_orders" && ordersWait(w, c)) || (c.authority.status === "revoked" && !REVOKED_OPEN.has(type)));

/** While the carrier is wound up, not for unpaid fees: whether the engine refuses `c` (it or its brokerage) an order of `type`, for the wind-up or a fee due. A list of things to do leaves such a press out. */
export const windUpRefuses = (w: World, c: Company, type: Action["type"]): boolean => feeWindUpFunds(w, c) !== null && feeShutWords(w, c, type) !== null;

/**
 * Whether a refusal said on a screen was the fees' (feeRefusal's words for a fee due or a closure) and no longer stands:
 * the company it came from runs again. A screen that keeps a refusal line drops such a one then.
 */
export function feeWordsGone(w: World, c: Company | null, text: string): boolean {
  if (!c || (text !== FEES.refused && text !== FEES.refusedBroker && text !== FEES.refusedClosed && text !== FEES.refusedWindUp && text !== FEES.refusedWindFee && text !== FEES.refusedBrokerWind && text !== FEES.windUpBarred)) return false;
  const s = noticeState(w, c);
  return s !== "stopped" && s !== "closed";
}

/**
 * Why a press waits while the company is wound up with a bill due, null while it isn't: the company's own (`own`) for its
 * restart, or for good where its authority is barred for good, and only until the bill is paid where its order (`type`,
 * where known) is one the wind-up doesn't refuse; its brokerage's (`broker`) only until the bill is paid.
 */
export function waitWords(w: World, c0: Company, type?: Action["type"]): { own: string; broker: string } | null {
  const c = feeCarrier(w, c0);
  return feeOwed(w, c)?.windUp === true ? { own: type && !windUpShuts(w, c, type) ? FEES.refusedWindFee : barredForGood(c) ? FEES.windUpBarred : FEES.refusedWindUp, broker: FEES.refusedBrokerWind } : null;
}

/** A fee refusal's words, without the band's pulse (a shut press says them before it is pressed). `wait`: waitWords. */
function refusalText(reason: string, wait: { own: string; broker: string } | null): string | null {
  const r = reason.toLowerCase();
  if (r.startsWith(FEE_DUE_REFUSAL)) return wait?.own ?? FEES.refused;
  if (r.startsWith("its carrier has a fee due")) return wait?.broker ?? FEES.refusedBroker;
  if (r.startsWith("the company was liquidated for unpaid fees") || r.startsWith("its carrier was liquidated for unpaid fees") || r.startsWith("the company is being liquidated for unpaid fees")) return FEES.refusedClosed;
  return null;
}

// --- Paying a bill due, and the way back ----------------------------------------------------------------------------------

/**
 * What pay_fee takes now, for a bill due (the engine's feeBillPay) or the way back (feeComebackPay): the FD the company
 * holds first and the rest from the wallet's dollars, or dollars alone where that way is picked. `why`: the reason the
 * order would be refused now, in the page's words, else null.
 */
export interface PayPlan {
  usd: number;
  fd: number;
  /** FD taken from the company's cash (in a wind-up none of it), from its brokerage's (in a wind-up only), and the dollars taken from the wallet for the rest (0 when the FD covers it). */
  fromFd: number;
  fromBroFd: number;
  fromUsd: number;
  why: string | null;
}

const planOf = (v: FeeView, p: FeeComebackPay | null): PayPlan | null => (p ? { usd: p.usd, fd: p.fd, fromFd: p.fromFd, fromBroFd: p.fromBrokerageFd, fromUsd: p.fromWalletUsd, why: p.refusal === null ? null : payRefusal(v, p.refusal, p) } : null);

/** What the pay button takes for the bills due now; null with nothing due. */
export const billPay = (w: World, v: FeeView, pay: "fd" | "usd"): PayPlan | null => planOf(v, feeBillPay(w, v.carrier, pay));
/** What the way back takes now; null for a company not closed for fees, or barred for good. */
export const backPay = (w: World, v: FeeView, pay: "fd" | "usd"): PayPlan | null => planOf(v, feeComebackPay(w, v.carrier, pay));

/** The engine's refusal of a pay_fee (feeBillPay, feeComebackPay), in the page's words with what it takes and what the company has. */
function payRefusal(v: FeeView, reason: string, p: FeeComebackPay): string {
  const wind = windWords(v, reason, { usd: usdc(p.usd), fd: fdPay(p.fd) });
  if (wind !== null) return wind;
  const r = reason.toLowerCase();
  if (r === "not enough fd or dollars") return FEES.shortBoth(usdc(p.usd), fdPay(p.fd), fdPay(v.cashFd), usdc(v.walletUsd));
  if (r === "not enough fd") return FEES.shortFd(fdPay(p.fd), fdPay(v.cashFd));
  if (r === "not enough dollars") return FEES.shortUsd(usdc(p.usd), usdc(v.walletUsd));
  if (r.startsWith("fd has no dollar price")) return FEES.noPrice;
  if (r.startsWith("the company is being liquidated for unpaid fees")) return FEES.backNotYet;
  return `${reason.charAt(0).toUpperCase()}${reason.slice(1)}.`;
}

// --- What a closure would take ---------------------------------------------------------------------------------------------

/** What a closure for fees would forfeit today (the engine's feeClosureForfeit), with the brokerage's name where it has a part, and the airdrop's spend-only FD that would burn, the two parts' together; null once closed or while wound up. */
export function closureTakes(w: World, v: FeeView): (FeeClosureForfeit & { brokerName: string | null; hasFleet: boolean; airdropBurnFd: number }) | null {
  const f = feeClosureForfeit(w, v.carrier);
  if (!f) return null;
  const { trucks, trailers, onOrder } = f.carrier.fleet;
  return { ...f, airdropBurnFd: f.carrier.airdropBurnFd + (f.brokerage?.airdropBurnFd ?? 0), brokerName: f.brokerage ? (w.companies[f.brokerage.companyId - 1]?.name ?? null) : null, hasFleet: trucks + trailers + onOrder > 0 };
}

/**
 * How a closure takes an airdrop here: true, it was paid at once as spend-only FD (token.airdrop.logbook with paidLocked)
 * and what is unspent of it burns; false, the rest of it is never paid (the engine's airdropAtLiquidation).
 */
export const airdropSpendOnly = (w: World): boolean => w.cfg.token.airdrop.logbook.enabled && w.cfg.token.airdrop.logbook.paidLocked;

/** How long a closure counts where a load's poster vets (fraud.ts vettingBlock): from the comeback under standard vetting, from the close under strict. */
export const closeVetDays = (w: World): { newDays: number; revokedDays: number; loads?: number } => {
  const v = w.cfg.fraud.vetting;
  const loads = cleanLoads(w.cfg);
  return { newDays: v.standard.minAuthorityDays, revokedDays: v.strict.revokedLookbackDays, ...(loads > 0 ? { loads } : {}) };
};

/** FD from the opening auction kept from a closed company's forfeit for its way back (the fee account's `held`), and the day it is kept until (null: counted from the wind-up's end). */
export function heldForBack(w: World, c: Company): { fd: number; until: number | null } | null {
  const h = feeRecord(w, c)?.held;
  return h && h.fd >= 0.5 ? { fd: h.fd, until: h.until } : null;
}

// --- A closed company: its way back -------------------------------------------------------------------------------------

/**
 * What a closed company's way back still waits for (the engine's feeComebackDay, and liquidationHolds for itself and the
 * brokerage wound up with it): "date" while the liquidation's least wait runs (the day it is over at the soonest); "trucks"
 * once that day has passed and what it owns is still on the lot or out (its listings still open are counted), or its
 * brokerage's loads are still on the road; "now" once it may come back; null when it can't (barred for good). `trucks` and
 * `loads`: which of the two it waits for. `leased`: its leased truck is still with it (windingHolds).
 */
export type BackWait =
  | { kind: "date"; day: number; trucks: boolean; loads: boolean; leased: boolean }
  | { kind: "trucks"; listed: number; trucks: boolean; loads: boolean; leased: boolean }
  | { kind: "now" }
  | null;

export function backWait(w: World, v: FeeView): BackWait {
  const b = v.comeback;
  if (!b) return null;
  if (b.now) return { kind: "now" };
  const c = v.carrier;
  const today = dayOf(w.t, w.cfg);
  const { listed, trucks, loads, leased } = windingHolds(w, c);
  const since = c.liquidatingSince;
  const waited = since !== null && today - since >= w.cfg.insolvency.restartAfterDays;
  return waited && (trucks || loads) ? { kind: "trucks", listed, trucks, loads, leased } : { kind: "date", day: b.day, trucks, loads, leased };
}

/**
 * What a closed company's wind-up still holds (liquidationHolds for itself and the brokerage wound up with it), with its
 * listings still open on the lot counted; read whether or not it may come back. `trucks`: something to sell or scrap;
 * `loads`: the brokerage's loads still on the road, which have nothing to sell. `leased`: the free path's leased truck is
 * still with it and its week's minimum is over 0: the engine hands the lease back when the liquidation is over (fees.ts
 * shutWhenDone) and charges the minimum each week until then (capacity.ts chargeMinimumRent).
 */
export function windingHolds(w: World, c: Company): { listed: number; trucks: boolean; loads: boolean; leased: boolean } {
  const bro = woundUpBrokerage(w, c);
  const listed = lotListings(w).filter((l) => l.sellerId === c.id || (bro !== null && l.sellerId === bro.id)).length;
  const leased = (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc" && t.status !== "retired" && weeklyMinimumRentFd(w.cfg, t) > 0);
  return { listed, trucks: liquidationHolds(w, c) || listed > 0, loads: bro !== null && bro.liquidatingSince !== null && liquidationHolds(w, bro), leased };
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
  /** What keeps its cash from moving to the carrier now (the engine's capitalHeld), null with nothing; and whether it has any to move (feeMoneyFrom). */
  hold: BrokerHold | null;
  hasCash: boolean;
  /** Its licence was revoked for reasons of its own before the close (the fee account's broBar): the day that bar ends, or "good" for one with no end. */
  bar: number | "good" | null;
  /** Its cash now, and its loads still on the road. */
  cashFd: number;
  openLoads: number;
  /** Wound up with the carrier (closed for fees). */
  woundUp: boolean;
}

/** The engine's reason a brokerage's cash is held (brokerage.ts capitalHeld), as the page words it. */
export function brokerHold(reason: string | null): BrokerHold | null {
  if (reason === null) return null;
  if (reason.includes("being liquidated")) return "windUp";
  if (reason.includes("below its bond")) return "bond";
  return reason.includes("below its minimum stake") ? "stake" : "debt";
}

export function brokerageAt(w: World, c: Company): BrokerageAt | null {
  const closed = noticeState(w, c) === "closed";
  const b = closed ? woundUpBrokerage(w, c) : c.partnerId !== undefined ? (w.companies[c.partnerId - 1] ?? null) : null;
  if (!b || b.role !== "broker" || b.human !== true || b.retiredDay !== undefined) return null;
  const bar = closed ? (feeRecord(w, c)?.broBar ?? null) : null;
  return { name: b.name, hold: brokerHold(capitalHeld(w, b)), hasCash: (feeMoneyFrom(w, c)?.brokerageFd ?? 0) >= 0.5, bar: bar === null || bar <= dayOf(w.t, w.cfg) ? null : bar >= PERMANENT_BAR ? "good" : bar, cashFd: w.ledger.balance(companyAccount(b.id)), openLoads: Math.max(0, b.openBrokerLoads), woundUp: closed };
}

/**
 * What a closed company still owes through a comeback, which writes nothing off (solvency.ts refile with keepDebts): its
 * cash where it is below 0, its judgments, the paper it owes (the invoices it still has to pay), and what it holds back for
 * other companies' bills.
 */
export function backWith(w: World, v: FeeView): { cashFd: number; judgmentFd: number; paperFd: number; heldBackFd: number } {
  return { cashFd: v.cashFd, judgmentFd: v.carrier.judgmentFd ?? 0, paperFd: owedBy(w, v.carrier), heldBackFd: heldBackFor(w, v.carrier).oweFd };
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

/** How many days a comeback's new authority reads its old safety record where that is worse (reputation.threeParts, reputation.ts repRefile); null with reputation in three parts off, where the records start again. */
export const oldSafetyDays = (w: World): number | null => (threePartsOn(w) ? w.cfg.reputation.threeParts.refileLookbackDays : null);

/** The stop's lists say what the company has that a stop touches: places that serve others (a business or facility of its own). */
export function ownsPlaces(w: World, c: Company): boolean {
  return businessesOf(w, c.id).length > 0 || facilitiesOf(w, c.id).length > 0;
}

// --- A press refused because of the fees -------------------------------------------------------------------------------

/** The engine's refusal while a fee is due and unpaid (fees.ts feeOrderRefusal, board.ts bookLoad). */
export const FEE_DUE_REFUSAL = "a fee is due";
let refusedHook: (closed: boolean) => void = () => {};
let closedNow: () => boolean = () => false;
let waitNow: (type?: Action["type"]) => { own: string; broker: string } | null = () => null;
let windNow: (reason: string) => string | null = () => null;
/** What a refusal for a fee does on the page besides its words (ui/FeeNotice.tsx: the band pulses, Pay now in view). */
export function setFeeRefusedHook(f: (closed: boolean) => void, closed: () => boolean, wait: (type?: Action["type"]) => { own: string; broker: string } | null, wind: (reason: string) => string | null): void {
  refusedHook = f;
  closedNow = closed;
  waitNow = wait;
  windNow = wind;
}

/**
 * A refusal's words when the fees are behind it, in Julia's words; null for any other refusal. A fee due (the carrier's
 * or, seen from its brokerage, its carrier's) and a company closed for fees point at the band and the Fees page, and the
 * band pulses; the truck limit before filing and a sale before filing point at filing on the Fees page. `type`: the order
 * refused, where known.
 */
export function feeRefusal(reason: string, type?: Action["type"]): string | null {
  const r = reason.toLowerCase();
  if (r.startsWith(FEE_DUE_REFUSAL)) {
    refusedHook(false);
    return waitNow(type)?.own ?? FEES.refused;
  }
  if (r.startsWith("its carrier has a fee due")) {
    refusedHook(false);
    return waitNow()?.broker ?? FEES.refusedBroker;
  }
  if (r.startsWith("the company was liquidated for unpaid fees") || r.startsWith("its carrier was liquidated for unpaid fees") || r.startsWith("the company is being liquidated for unpaid fees")) {
    refusedHook(true);
    return FEES.refusedClosed;
  }
  if ((r.startsWith("your authority is revoked") || r.startsWith("the company is being liquidated")) && closedNow()) {
    refusedHook(true);
    return FEES.refusedClosed;
  }
  const limit = /^until you file your authority you can run (\d+) trucks/.exec(r);
  if (limit) return FEES.refusedLimit(Number(limit[1]));
  if (r.startsWith("file your authority first")) return FEES.refusedFile;
  if (r.startsWith("this account is barred for good")) return FEES.refusedBarred;
  // A fee refused in a wind-up: what is missing, for the company in view now.
  return windNow(reason);
}

/**
 * The ask's and the toast's words on how far the credit then goes, with `addUsd` more of it paid in `pay` (the engine's
 * feeCreditCover): the day of the first bill it doesn't cover, or that it leaves part of the coming one, or that the token's
 * launch ends it first. In a wind-up the bills are those after the restart, and on its first night the week that ends then. "" where no bill comes.
 */
export function coverWords(w: World, v: FeeView, addUsd: number, pay: "fd" | "usd"): string {
  const x = feeCreditCover(w, v.carrier, addUsd, pay);
  if (!x) return "";
  if (x.comingLeftUsd <= 0.005) {
    if (v.windUp && v.windTonight && x.day < firstBackBill(w, v.carrier) + feeWeekDays(w)) return FEES.coverWindTonightOnly;
    return (!v.windUp ? FEES.cover : v.windTonight ? FEES.coverWindTonight : FEES.coverWind)(weekdayDate(x.day));
  }
  if (x.launchEnds || (v.launch && pay === "fd")) return v.windUp ? FEES.coverWindNone : FEES.coverNone;
  if (v.windUp) return FEES.coverWindPart(v.windTonight);
  return v.bill ? FEES.coverPart(v.bill.peak.trucks, fromCash(v)) : "";
}

/** On a wind-up's first night, the day of the first bill after the restart if that comes as soon as it can (fees.ts windUpNext). Only compared with feeCreditCover's day, never shown. */
function firstBackBill(w: World, c: Company): number {
  const { status, barredUntil } = c.authority;
  const back = status === "revoked" ? (barredUntil ?? 0) : c.liquidatingSince! + w.cfg.insolvency.restartAfterDays;
  return Math.max(dayOf(w.t, w.cfg) + 2, back) + feeWeekDays(w);
}

/** How far the credit held goes (feeCreditCover); null where no bill comes for it, or while one is unpaid. */
export const creditReach = (w: World, v: FeeView): FeeCreditCover | null => (v.state === "stopped" ? null : feeCreditCover(w, v.carrier));

/**
 * Whether a company is closed for unpaid fees and can still come back once they're paid: "own" for the carrier that owes
 * them, "carrier" for the brokerage closed along with it. Null for any other company, and for one barred for good, whose
 * authority reads the same as a fee closure's (the closure's bar has no end until a comeback).
 */
export function feesWayBack(w: World, c: Company): "own" | "carrier" | null {
  const v = feeView(w, c);
  if (!v || v.state !== "closed" || v.comeback === null) return null;
  if (v.carrier.id === c.id) return "own";
  const b = woundUpBrokerage(w, v.carrier);
  return b !== null && b.id === c.id && brokerageAt(w, v.carrier)?.bar !== "good" ? "carrier" : null;
}

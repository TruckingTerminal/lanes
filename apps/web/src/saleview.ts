import {
  allowanceFd,
  allowanceHeldFd,
  allowancePerMile,
  bridgeDelayDays,
  buyFeeRate,
  cashOutFees,
  dayOf,
  companyAccount,
  EXCHANGE_ACCOUNT,
  feeAuthority,
  feeBridgeHeld,
  feeCeased,
  feeFdFor,
  feeFileUsd,
  feeFiler,
  feeFree,
  feeOwed,
  feePaidUp,
  feePriceUsd,
  feeState,
  feeTruckLimit,
  PERMANENT_BAR,
  haulOdometer,
  haulPot,
  haulPotDrawn,
  launchFeeRate,
  launchTaxRate,
  quoteSale,
  sellableFd,
  tokenLive,
  type Company,
  type World,
} from "@lanes/engine";
import type { EconomyConfig } from "@lanes/config";
import { fleetCaps } from "./figures.js";

/**
 * Selling FD under the fees and the allowance (token.fees, token.exchange.allowance): every engine call of the FD sale
 * block, filing authority and the haulers' pot goes through this file, so a rename in the engine is one edit here. Each
 * reader returns null when its switch is off, and the screens (ui/FdSale.tsx) then draw nothing of theirs.
 */

export const feesOn = (w: World): boolean => w.cfg.token.fees?.enabled === true;
export const allowanceOn = (w: World): boolean => w.cfg.token.exchange.allowance?.enabled === true;
/** The pot pays carriers with either switch on (allowance.ts potOn). */
export const potOn = (w: World): boolean => feesOn(w) || allowanceOn(w);

/** How fees may be paid (config payIn): the buttons the filing box shows. */
export function payWays(w: World): ("fd" | "usd")[] {
  const p = w.cfg.token.fees.payIn;
  return p === "either" ? ["fd", "usd"] : p === "usd" ? ["usd"] : ["fd"];
}

/** Filing authority: what it costs today and what it changes. */
export interface Filing {
  /** A brokerage: its carrier files; nothing to press here. */
  carrierFiles: boolean;
  /** What pay_fee with `file` charges now, in dollars, and the FD that pays it at today's price. */
  usd: number;
  fd: number;
  priceUsd: number;
  /** The authority fee itself, the interest it has grown since `sinceDay`, and a week's bill due now paid alongside. */
  principalUsd: number;
  interestUsd: number;
  sinceDay: number;
  dueUsd: number;
  /** The rate the fee grows at: percent a real month of `monthDays` game days. */
  interestPctMonth: number;
  monthDays: number;
  /** The allowance the company's miles earned before filing, counted from the day it files. */
  heldFd: number;
  /** The trucks the company may run until it files. */
  truckLimit: number;
  /** The trucks it may run once the filing lifts that limit: the least of its yard, stake, managers and size (figures.ts fleetCaps). */
  truckCap: number;
  /** The token trades: filing opens selling. Before its launch nothing sells yet. */
  live: boolean;
  /** The day the token's launch ended the filing it had paid in FD (token.fees.launchEndsBetaPaid), else null. */
  endedDay: number | null;
  /** The token has yet to launch, and a filing paid in FD now ends when it does. */
  endsAtLaunch: boolean;
  /** What the company holds to pay with: FD in its account (spend-only included) and dollars in its wallet. */
  cashFd: number;
  walletUsd: number;
}

/** null with the fees off, once filed, for a company closed for fees (its comeback is the Fees page's), or for a company that pays none. */
export function filing(w: World, c: Company): Filing | null {
  if (!feesOn(w) || !feeFree(w, c) || feeState(w, c) === "liquidated") return null;
  const k = w.cfg.token.fees;
  const a = feeFiler(w, c) === c ? feeAuthority(w, c) : null;
  const base = { endedDay: null, endsAtLaunch: k.launchEndsBetaPaid === true && w.token.launchDay === null, interestPctMonth: k.interestPctMonth, monthDays: k.monthDays, heldFd: allowanceHeldFd(w, c), truckLimit: k.includedTrucks, truckCap: fleetCaps(w, c).cap, live: tokenLive(w), cashFd: w.ledger.balance(companyAccount(c.id)), walletUsd: c.usd.wallet, priceUsd: feePriceUsd(w) };
  if (!a) return { ...base, carrierFiles: true, usd: 0, fd: 0, principalUsd: 0, interestUsd: 0, sinceDay: 0, dueUsd: 0 };
  const usd = feeFileUsd(w, c);
  const limit = feeTruckLimit(w, c);
  return {
    ...base,
    carrierFiles: false,
    usd,
    fd: feeFdFor(w, usd),
    principalUsd: a.principalUsd,
    interestUsd: Math.max(0, Math.round((a.usd - a.principalUsd) * 100) / 100),
    sinceDay: a.sinceDay,
    dueUsd: Math.max(0, Math.round((usd - a.usd) * 100) / 100),
    truckLimit: Number.isFinite(limit) ? limit : k.includedTrucks,
    // The launch counts the authority fee again from its own day for a company whose filing it ends (fees.ts feesAtLaunch).
    endedDay: k.launchEndsBetaPaid === true && w.token.launchDay !== null && a.sinceDay === w.token.launchDay && c.createdDay < w.token.launchDay ? w.token.launchDay : null,
  };
}

/** The selling allowance: how much sells at the normal fee today and how loaded miles earn more. */
export interface Allowance {
  fd: number;
  /** Earned before filing, waiting for it. */
  heldFd: number;
  /** FD a loaded mile adds now, and at the top of the ramp. */
  perMileNow: number;
  perMileFull: number;
  /** The haul odometer (loaded miles over trucks in service) and the miles at which the ramp tops out. */
  odometer: number;
  rampMiles: number;
  /** The fee a sale beyond the allowance pays, at least. */
  highRate: number;
}

export function allowance(w: World, c: Company): Allowance | null {
  if (!allowanceOn(w)) return null;
  const k = w.cfg.token.exchange.allowance;
  return { fd: allowanceFd(w, c), heldFd: allowanceHeldFd(w, c), perMileNow: allowancePerMile(w, c), perMileFull: k.perMile, odometer: haulOdometer(w, c), rampMiles: k.rampMiles, highRate: k.penaltyPct };
}

/** A sale of `fd` FD quoted now, changing nothing. */
export interface Quote {
  fd: number;
  /** The fee in all, as a share of the sale, and in FD. */
  rate: number;
  feeFd: number;
  /** The parts inside and beyond the allowance, and the fee each pays (the engine's quoteSale). */
  insideFd: number;
  beyondFd: number;
  normalRate: number;
  highRate: number;
  /** FD that reaches the market after the fee, the dollars it fetches at today's pool, and those dollars after the cash-out fee. */
  netFd: number;
  usd: number;
  cashOutPct: number;
  landsUsd: number;
}

/** null with the allowance off or for nothing typed. The rates and the part inside the allowance are the engine's (quoteSale). */
export function quote(w: World, c: Company, fd: number): Quote | null {
  if (!allowanceOn(w) || !(fd > 0)) return null;
  const q = quoteSale(w, c, fd);
  const insideFd = Math.min(fd, Math.max(0, q.insideFd));
  const beyondFd = Math.max(0, fd - insideFd);
  const feeFd = Math.round(fd * q.rate * 100) / 100;
  const netFd = Math.max(0, fd - feeFd);
  const pool = w.ledger.balance(EXCHANGE_ACCOUNT);
  const usd = pool + netFd > 0 ? (w.token.poolUsd * netFd) / (pool + netFd) : 0;
  const cashOutPct = cashOutFees(w, c).cashOutPct;
  return { fd, rate: q.rate, feeFd, insideFd, beyondFd, normalRate: q.normalRate, highRate: q.penaltyRate, netFd, usd, cashOutPct, landsUsd: usd * (1 - cashOutPct / 100) };
}

/** Why selling is shut by the fees now, or null: a fee due and unpaid (a brokerage's sale opens once it is paid, its carrier wound up or not), the company itself being wound up with one due (`barred`: its authority barred for good, so it never restarts), or closed for fees. */
export function saleShut(w: World, c: Company): "stopped" | "windUp" | "barred" | "closed" | null {
  if (!feesOn(w)) return null;
  const s = feeState(w, c);
  if (s === "liquidated") return "closed";
  if (!feeCeased(w, c)) return null;
  if (c.role === "broker" || !feeOwed(w, c)?.windUp) return "stopped";
  const a = (feeFiler(w, c) ?? c).authority;
  return a.status === "revoked" && (a.barredUntil ?? 0) >= PERMANENT_BAR ? "barred" : "windUp";
}

/** Selling needs authority filed first: the sell button leads to the filing box. */
export const mustFile = (w: World, c: Company): boolean => feesOn(w) && feeFree(w, c) && feeState(w, c) !== "liquidated";

/** Why the company's waiting cash-outs don't clear now, or null. */
export function cashOutsHeld(w: World, c: Company): "file" | "stopped" | "closed" | null {
  if (!feeBridgeHeld(w, c) || c.withdrawals.length === 0) return null;
  if (feeState(w, c) === "liquidated") return "closed";
  if (feeCeased(w, c)) return "stopped";
  return "file";
}

export const sellable = (w: World, c: Company): number => sellableFd(w, c);
/** The bridge's wait for a withdrawal asked on `day`, in game days. */
export const bridgeDays = (w: World, day: number): number => bridgeDelayDays(w, day);
export const today = (w: World): number => dayOf(w.t, w.cfg);

/** What the exchange takes today (token.ts buyFeeRate, launchTaxRate, settleSale), as shares of a trade. */
export interface ExchangeRates {
  /** Of the dollars of a small buy today, and once the launch fee is over. */
  buy: number;
  buyNormal: number;
  /** The exchange's fee on a sale: where it starts, and its ceiling. */
  sellFrom: number;
  sellTo: number;
  /** The calendar's early-sale tax today; 0 with it off or over, and with the allowance on, which takes its place. */
  tax: number;
  /** The share of the treasury's revenue that buys FD back. */
  buyback: number;
}

export function exchangeRates(w: World): ExchangeRates {
  const k = w.cfg.token.exchange;
  const sellFrom = Math.max(k.sellFeePct, saleMeetsLaunchFee(w.cfg) ? launchFeeRate(w, k.sellFeePct) : 0);
  return { buy: buyFeeRate(w, 0), buyNormal: k.buyFeePct, sellFrom, sellTo: Math.max(k.sellFeeMax, sellFrom), tax: allowanceOn(w) ? 0 : launchTaxRate(w), buyback: w.cfg.token.treasury.buybackShare };
}

/** Whether a company's sale can meet the exchange's launch fee: not where the bridge holds every sale for at least the days it runs (token.ts bridgeDelayDays, dailyBridge). */
export const saleMeetsLaunchFee = (cfg: EconomyConfig): boolean => {
  const { bridge, exchange } = cfg.token;
  return exchange.launchFee.enabled && !(bridge.enabled && bridge.delayDays.start >= exchange.launchFee.days);
};

// --- The haulers' pot ---------------------------------------------------------------------------------------------------

export interface Pot {
  fd: number;
  ratePerMile: number;
  /** The pay period's first day, its length, and the day the next rate is set. */
  periodStart: number;
  periodDays: number;
  nextRateDay: number;
  /** What the carrier drew from the pot in the pay period now and in all (the engine's haulPotDrawn). */
  drewPeriodFd: number;
  drewAllFd: number;
  /** Paid up today: only these carriers are paid from the pot. */
  paidUp: boolean;
}

/** null with both switches off, and for any company but a person's carrier (only those are paid). */
export function pot(w: World, c: Company): Pot | null {
  if (!potOn(w) || c.human !== true || c.role !== "carrier") return null;
  const p = haulPot(w);
  const days = Math.max(1, w.cfg.token.exchange.allowance.payEveryDays);
  const drawn = haulPotDrawn(w, c);
  return {
    fd: p.fd,
    ratePerMile: p.ratePerMile,
    periodStart: p.periodStart,
    periodDays: days,
    nextRateDay: p.periodStart < 0 ? today(w) + days : p.periodStart + days,
    drewPeriodFd: drawn?.periodFd ?? 0,
    drewAllFd: drawn?.totalFd ?? 0,
    paidUp: feePaidUp(w, c),
  };
}

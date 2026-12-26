import type { EconomyConfig } from "@lanes/config";
import {
  allowancePerMile,
  allowanceRate,
  dailyAllowance,
  feeAuthority,
  feeComebackDay,
  feeComebackUsd,
  feeCreditCover,
  feeFdFor,
  feePriceUsd,
  feeWeekBill,
  feeWeekDays,
  type Company,
  type Truck,
  type World,
} from "@lanes/engine";
import { perFd, usdCents } from "../copy-sale.js";
import { comingDays, fdPay, prepayPrice } from "../feeview.js";

/**
 * The company fees' figures for the wiki (token.fees, token.exchange.allowance): each is the engine's own getter's
 * (fees.ts, allowance.ts), asked of a company with nothing but a fleet and a fee account, on a day before the token's
 * launch unless said. No formula of the rules is repeated here. apps/web/test/w93-wiki.test.ts holds each figure to a
 * real world's company.
 */

/** What a scene sets: the trucks in service now, the week's most, the day, and the account's own fields. */
interface Scene {
  trucks?: number;
  peak?: number;
  day?: number;
  live?: boolean;
  /** Being wound up since this day. */
  since?: number;
  account?: Partial<{ credit: number; closed: boolean; owed: [number, number][] }>;
  odo?: number;
  cleared?: number;
  /** The haulers' pot, and the loaded miles paid-up carriers delivered in its period so far. */
  pot?: { fd: number; miles: number };
}

/** A person's carrier with `trucks` trucks and a fee account, and the parts of a world the getters read. */
function scene(cfg: EconomyConfig, s: Scene): { w: World; c: Company } {
  const trucks = s.trucks ?? cfg.token.fees.includedTrucks;
  const c = { id: 1, role: "carrier", human: true, createdDay: 0, liquidatingSince: s.since ?? null, authority: { status: "active", barredUntil: null } } as unknown as Company;
  const account = { next: cfg.token.fees.weekDays, dueUsd: 0, dueExtraUsd: 0, peak: s.peak ?? trucks, unpaid: 0, auth: false, authFrom: 0, credit: 0, liq: false, closed: false, shut: false, owed: [], bills: [], bar: null, ...s.account };
  const w = {
    cfg,
    t: (s.day ?? 0) * cfg.time.gameMinutesPerDay,
    companies: [c],
    trucksByCompany: new Map([[c.id, Array.from({ length: trucks }, () => ({ status: "idle" }) as unknown as Truck)]]),
    token: { launchDay: s.live ? 0 : null, launchPriceUsd: 0, poolUsd: 0 },
    ledger: { balance: () => s.pot?.fd ?? 0 },
    fees: { co: { [c.id]: account }, potLockedFd: 0, revenueUsd: 0 },
    allowance: { odo: { [c.id]: s.odo ?? 0 }, cleared: { [c.id]: s.cleared ?? 0 }, period: { start: 0, miles: s.pot?.miles ?? 0, rate: 0 } },
  } as unknown as World;
  return { w, c };
}

/** Dollars to the cent and the FD that pays them today, as the fee screens write a fee: "$5.00 (500 FD)". */
export const feeSaid = (cfg: EconomyConfig, usd: number): string => `${usdCents(usd)} (${feeFdSaid(cfg, usd)})`;
/** The FD that pays `usd` of fees before the token's launch, with its unit. */
export const feeFdSaid = (cfg: EconomyConfig, usd: number): string => `${fdPay(feeFd(cfg, usd))} FD`;
export const feeFd = (cfg: EconomyConfig, usd: number): number => feeFdFor(scene(cfg, {}).w, usd);
/** The price an FD is counted at before the launch, written: "$0.01". */
export const feePriceSaid = (cfg: EconomyConfig): string => perFd(feePriceUsd(scene(cfg, {}).w));

/** The bill's week in game days, and how long before a bill credit doesn't cover the notice stands, in game days. */
export const billDays = (cfg: EconomyConfig): number => feeWeekDays(scene(cfg, {}).w);
export const noticeDays = (cfg: EconomyConfig): number => comingDays(scene(cfg, {}).w);

/** A week's bill in dollars with `peak` the most trucks in service at a day's end of it. */
export function weekBillUsd(cfg: EconomyConfig, peak: number): number {
  const { w, c } = scene(cfg, { trucks: peak });
  return feeWeekBill(w, c)!.peak.usd;
}

/** The authority fee `after` game days from the company's first, its interest in. */
export function authorityUsd(cfg: EconomyConfig, after: number): number {
  const { w, c } = scene(cfg, { day: after });
  return feeAuthority(w, c)!.usd;
}

/** What `n` weeks ahead cost a company of `trucks` trucks: their face, the price and the FD for it. */
export function aheadPrice(cfg: EconomyConfig, trucks: number, n: number): { faceUsd: number; usd: number; fd: number; off: boolean } {
  const { w, c } = scene(cfg, { trucks });
  return prepayPrice(w, c, n);
}

/** Bills in full that `credit` dollars pay a company that runs `trucks` trucks from now on, and what the next one is short. */
export function creditReach(cfg: EconomyConfig, credit: number, trucks: number): { bills: number; shortUsd: number } {
  const { w, c } = scene(cfg, { trucks, account: { credit } });
  const cover = feeCreditCover(w, c)!;
  const wd = feeWeekDays(w);
  const bills = Math.round((cover.day - wd) / wd);
  const left = creditAfter(cfg, credit, trucks, bills);
  return { bills, shortUsd: left };
}

/** What the first bill the credit can't pay in full leaves to pay. */
function creditAfter(cfg: EconomyConfig, credit: number, trucks: number, bills: number): number {
  const rest = credit - bills * weekBillUsd(cfg, trucks);
  const { w, c } = scene(cfg, { trucks, account: { credit: Math.max(0, rest) } });
  return feeCreditCover(w, c)!.comingLeftUsd;
}

/** What coming back costs on the day `on`: bills of `usd` dollars left unpaid, each due on its day. */
export function comebackUsd(cfg: EconomyConfig, owed: [number, number][], on: number): number {
  const { w, c } = scene(cfg, { day: on, account: { closed: true, owed } });
  return feeComebackUsd(w, c)!;
}

/** Game days from the midnight a company closes for unpaid fees to the first it may come back, its wind-up done as soon as it can be. */
export function comebackWait(cfg: EconomyConfig): number {
  const { w, c } = scene(cfg, { since: 0, account: { closed: true, owed: [] } });
  return feeComebackDay(w, c)!.day;
}

/** The allowance a loaded mile adds, in FD, at a haul odometer of `odo` miles: once the token trades, and before its launch. */
export function allowancePerMileAt(cfg: EconomyConfig, odo: number, live = true): number {
  const { w, c } = scene(cfg, { odo, live });
  return allowancePerMile(w, c);
}

/** The fee rate on a sale of `fd` with `cleared` of allowance, where the exchange's normal rate for it is `normal`. */
export function saleRate(cfg: EconomyConfig, fd: number, cleared: number, normal: number): number {
  const { w, c } = scene(cfg, { cleared, live: true });
  return allowanceRate(w, c, fd, normal);
}

/** The rate the haulers' pot sets, in FD a loaded mile, when a pay period ends with `fd` in it and `miles` delivered. */
export function potRate(cfg: EconomyConfig, fd: number, miles: number): number {
  const { w } = scene(cfg, { live: true, pot: { fd, miles } });
  dailyAllowance(w, cfg.token.exchange.allowance.payEveryDays - 1);
  return w.allowance!.period.rate;
}

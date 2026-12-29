/**
 * Pro (token.pro): who is Pro, and nothing more; no rule reads it yet.
 *
 * A company a person founds (its strategy "player:<key>", the account) is Pro on trial to the end of its first fee week,
 * once per account: the world lists the accounts that have had one (World.proTrials), so a company formed again by the
 * same account starts without. Pro is paid with the weekly fee (the order pay_fee with `pro`): a week at `weekUsd`, in FD
 * at the day's price, all of it to the studio's account (fees.ts FEES_HELD), none burned; with `prepayWeeks` the weeks are
 * paid ahead at the fee's prepay discount, up to its maxWeeks past today's week. Pro's weeks are the company's fee weeks
 * (its fee account's, else counted from its first day); Pro lapses at the minute its last paid week ends, and the Pro-only
 * orders it would put to sleep then (Company.pro.asleep) don't exist yet. A person's brokerage goes by its carrier's Pro.
 * In a test world (createWorld's `test`) the order set_pro switches it on or off by hand; any other world refuses it.
 *
 * Switched on over a world that has run, no company is Pro until it pays; only companies formed from then on have a
 * trial. Off, nothing is written: no company field, no world field.
 */
import { dayOf } from "./clock.js";
import { feeClosed, feeFdFor, feeRecord, FEES_HELD, feesOn, feeWeekDays, payFee, prepayDiscount, windUpHolds } from "./fees.js";
import { companyAccount } from "./ledger.js";
import type { Company } from "./types.js";
import type { World } from "./world.js";

export const proOn = (w: World): boolean => w.cfg.token.pro?.enabled === true;

/** The account prefix of a person's company (the page's joinCompany: strategy "player:<key>"). */
const ACCOUNT = "player:";

const cents = (x: number) => Math.round(x * 100) / 100;

/** The company whose Pro a company goes by: itself, or a person's brokerage's carrier. */
function holderOf(w: World, c: Company): Company {
  if (c.role === "broker" && c.human === true && c.partnerId !== undefined) return w.companies[c.partnerId - 1] ?? c;
  return c;
}

/** The game minute the company's fee week holding `minute` ends: its fee account's weeks, else weeks from its first day. */
export function proWeekEnd(w: World, c: Company, minute: number): number {
  const DAY = w.cfg.time.gameMinutesPerDay;
  const wd = feeWeekDays(w);
  const next = feeRecord(w, c)?.next ?? c.createdDay + wd;
  const d = Math.floor(minute / DAY);
  return (d < next ? next : next + (Math.floor((d - next) / wd) + 1) * wd) * DAY;
}

/** At a company's founding (world.ts formCompany): a person's first company on this account is Pro to the end of its first fee week. */
export function startProTrial(w: World, c: Company): void {
  if (!proOn(w) || c.human !== true || !c.strategy.startsWith(ACCOUNT)) return;
  const trials = (w.proTrials ??= []);
  if (trials.includes(c.strategy)) return;
  trials.push(c.strategy);
  c.pro = { paidThrough: proWeekEnd(w, c, w.t), kind: "trial", asleep: [] };
}

export interface ProStatus {
  /** Pro now. */
  active: boolean;
  kind: "trial" | "paid" | "test";
  /** The game minute it runs to (it lapses then); for Pro switched on by hand, Number.MAX_SAFE_INTEGER. */
  paidThrough: number;
  /** The game day that minute starts (the first day without Pro). */
  endsDay: number;
}

/** A company's Pro (a person's brokerage: its carrier's): null with the switch off or when it has never been Pro. */
export function proStatus(w: World, c: Company): ProStatus | null {
  if (!proOn(w)) return null;
  const p = holderOf(w, c).pro;
  if (!p) return null;
  return { active: w.t < p.paidThrough, kind: p.kind, paidThrough: p.paidThrough, endsDay: dayOf(p.paidThrough, w.cfg) };
}

/** Pro now (false with the switch off). */
export const proActive = (w: World, c: Company): boolean => proStatus(w, c)?.active === true;

/** The account (a person's company strategy, "player:<key>") has had its trial. */
export const proTrialUsed = (w: World, account: string): boolean => w.proTrials?.includes(account) === true;

/** Dollars for Pro: this week alone at weekUsd, or `aheadWeeks` weeks paid ahead at the fee's prepay discount (fees.ts prepayDiscount). */
export function proPriceUsd(w: World, aheadWeeks?: number): number {
  const k = w.cfg.token.pro.weekUsd;
  if (aheadWeeks === undefined) return k;
  return cents(k * aheadWeeks * (1 - prepayDiscount(w, aheadWeeks)));
}

/**
 * The order pay_fee with `pro`: the fee as pay_fee pays it when the order carries one (a bill due, then in FD only, a
 * filing, weeks ahead, a comeback), then Pro: this week, or `prepayWeeks` weeks paid ahead, in FD to the studio's
 * account. Refused whole when the FD isn't there for both, and, with or without a fee, for a carrier being wound up for
 * its debts or with its authority revoked (fees.ts windUpHolds). Pro's paid weeks follow on from the last one paid, or
 * from today's week after a lapse.
 */
export function payWithPro(w: World, c: Company, pay: "usd" | "fd", file = false, prepayWeeks?: number): string | null {
  if (!proOn(w)) return "Pro isn't available";
  if (pay !== "fd") return "Pro is paid in FD";
  if (c.human !== true || c.role !== "carrier") return "only a player's carrier can pay for Pro";
  const held = windUpHolds(w, c);
  if (held) return held;
  const k = w.cfg.token.fees;
  if (prepayWeeks !== undefined && (!Number.isInteger(prepayWeeks) || prepayWeeks < 1)) return "pay ahead in whole weeks";
  const weeks = prepayWeeks ?? 1;
  const DAY = w.cfg.time.gameMinutesPerDay;
  const week = feeWeekDays(w) * DAY;
  const thisWeek = proWeekEnd(w, c, w.t);
  if (proWeekEnd(w, c, Math.max(w.t, c.pro?.paidThrough ?? 0)) + (weeks - 1) * week > thisWeek + (k.prepay.maxWeeks - 1) * week) return `pay at most ${k.prepay.maxWeeks} weeks ahead`;
  const fd = feeFdFor(w, proPriceUsd(w, prepayWeeks));
  if (!Number.isFinite(fd)) return "FD has no dollar price right now";
  const acct = companyAccount(c.id);
  if (w.ledger.balance(acct) < fd - 1e-9) return "not enough FD";
  if (feesOn(w)) {
    const due = (feeRecord(w, c)?.dueUsd ?? 0) > 0.005;
    if (file || prepayWeeks !== undefined || due || feeClosed(w, c)) {
      const err = payFee(w, c, pay, file, prepayWeeks, fd);
      if (err) return err;
    }
  }
  if (fd > 0) w.ledger.post(w.t, acct, FEES_HELD, fd, `pro:${c.id}`);
  const from = Math.max(w.t, c.pro?.paidThrough ?? 0);
  c.pro = { paidThrough: proWeekEnd(w, c, from) + (weeks - 1) * week, kind: "paid", asleep: c.pro?.asleep ?? [] };
  return null;
}

/**
 * At the token's launch (token.ts launchToken), with the fees on and token.fees.launchEndsBetaPaid: Pro paid for weeks past
 * the fee week running now, paid in beta FD, ends with that week. A trial and Pro switched on by hand in a test world are
 * left as they are.
 */
export function proAtLaunch(w: World): void {
  if (!proOn(w) || !feesOn(w) || w.cfg.token.fees.launchEndsBetaPaid !== true) return;
  for (const c of w.companies) {
    const p = c.pro;
    if (!p || p.kind !== "paid" || !(p.paidThrough > w.t)) continue;
    p.paidThrough = Math.min(p.paidThrough, proWeekEnd(w, c, w.t));
  }
}

/** The order set_pro: Pro on (to no end) or off (lapsed now), by hand, in a test world only. */
export function setProTest(w: World, c: Company, on: boolean): string | null {
  if (!proOn(w)) return "Pro isn't available";
  if (w.test !== true) return "Pro can be switched by hand only in a test world";
  const h = holderOf(w, c);
  h.pro = { paidThrough: on ? Number.MAX_SAFE_INTEGER : Math.min(w.t, h.pro?.paidThrough ?? w.t), kind: "test", asleep: h.pro?.asleep ?? [] };
  return null;
}

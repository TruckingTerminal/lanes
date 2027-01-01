import { companyAccount, dayOf, feeDueUsd, feeFdFor, feeRecord, feeWeekDays, PERMANENT_BAR, proOn, proPriceUsd, proStatus, proWeekEnd, windUpHolds, type Action, type Company, type World } from "@lanes/engine";
import { PRO } from "../copy-pro.js";
import { fdPay } from "../feeview.js";
import { weekdayDate } from "../format.js";
import { isTestWorld } from "../game.js";

/**
 * The page's one reader of the engine's Pro (packages/engine/src/pro.ts): no other page file imports it, and only the
 * screens that carry something of Pro read this one (apps/web/test/pro-guard.test.ts holds the list). Pro shows only in a
 * test world this page runs, with the engine's switch on (token.pro.enabled); anywhere else every answer here is no, and
 * nothing of Pro is drawn. Nothing here writes the world.
 */

/** Whether Pro shows at all in this world. */
export const proShown = (w: World): boolean => isTestWorld(w) && proOn(w);

/** Whether the company has Pro now (a person's brokerage goes by its carrier); false where Pro doesn't show. */
export const proNow = (w: World, c: Company | null | undefined): boolean => !!c && proShown(w) && proStatus(w, c)?.active === true;

/** Whether this is the last game day of a company's included first week: Pro ends as the next day begins. */
export function trialLastDay(w: World, c: Company | null | undefined): boolean {
  const st = c && proShown(w) ? proStatus(w, c) : null;
  return st?.active === true && st.kind === "trial" && st.endsDay === dayOf(w.t, w.cfg) + 1;
}

/** How a company came by its Pro: its included first week, a week paid for, or a test world's switch. */
export type ProHow = "trial" | "paid" | "test";

/** The orders of Pro, each for the person's carrier: the current fee week in FD, and a test world's switch. */
export const PRO_ORDER = {
  week: (): Action => ({ type: "pay_fee", in: "fd", pro: true }),
  hand: (on: boolean): Action => ({ type: "set_pro", on }),
};

/** A day as the lines say the moment it begins: "the start of Mon Mar 3". */
export const startOf = (day: number): string => `the start of ${weekdayDate(day)}`;

/**
 * Why a week of Pro can't be paid for now: the engine's own refusal (`engine`, pro.ts payWithPro) where the page shuts the
 * button for that, and the sentence the page says. Three reasons are the page's own (`engine` null), because the order
 * would do something else than the button says, where the engine takes it: the company has this week already (it would buy
 * the one after it), its weekly fee is due (it would pay that bill too), or it is closed over unpaid fees. The engine may
 * refuse those orders too, for a reason of its own: with Pro on by hand it is too many weeks ahead, and with a fee due the
 * cash may not cover both.
 */
export interface ProShut {
  engine: string | null;
  say: string;
}

export function proShut(w: World, c: Company): ProShut | null {
  const st = proStatus(w, c);
  if (st?.active) return { engine: null, say: st.kind === "test" ? PRO.whyByHand : st.kind === "trial" ? PRO.whyTrial(startOf(st.endsDay)) : PRO.whyPaid(startOf(st.endsDay)) };
  const held = windUpHolds(w, c);
  if (held) return { engine: held, say: c.authority.status === "revoked" && (c.authority.barredUntil ?? 0) >= PERMANENT_BAR ? PRO.whyBarred : PRO.whyWindUp };
  const r = feeRecord(w, c);
  // Closed over fees: it may come back, unless its authority was barred for good before that.
  if (r?.closed === true) return { engine: null, say: (r.bar ?? 0) >= PERMANENT_BAR ? PRO.whyBarred : PRO.whyClosed };
  if (feeDueUsd(w, c) > 0.005) return { engine: null, say: PRO.whyDue };
  const fd = feeFdFor(w, proPriceUsd(w));
  if (!Number.isFinite(fd)) return { engine: "FD has no dollar price right now", say: PRO.whyNoPrice };
  const have = w.ledger.balance(companyAccount(c.id));
  return have < fd - 1e-9 ? { engine: "not enough FD", say: PRO.whyShort(fdPay(fd), fdPay(have)) } : null;
}

export interface ProView {
  /** The carrier whose Pro it is. */
  carrier: Company;
  active: boolean;
  /** How it came by the Pro it has, or last had; null for a company that never had it. */
  how: ProHow | null;
  /** The game day it ends, or ended, as that day begins; null for one that never had it or has it by hand. */
  endsDay: number | null;
  /** Game minutes until then, 0 once it has ended. */
  leftMin: number;
  /** A week's price: dollars, and the FD that pays it now (not finite while FD has no price). */
  usd: number;
  fd: number;
  cashFd: number;
  /** The fee week's length in game days, and the day the current one ends: where a week paid for now runs to. */
  weekDays: number;
  buysToDay: number;
  /** Why the week can't be paid for now, or null. */
  shut: ProShut | null;
  /** This world was made with the switch on, so the order set_pro works in it. */
  hand: boolean;
}

/** All the Pro page shows of a person's carrier; null where Pro doesn't show. */
export function proView(w: World, c: Company): ProView | null {
  if (!proShown(w)) return null;
  const st = proStatus(w, c);
  const byHand = st?.kind === "test";
  return {
    carrier: c,
    active: st?.active === true,
    how: st?.kind ?? null,
    endsDay: st && !byHand ? st.endsDay : null,
    leftMin: st && !byHand ? Math.max(0, st.paidThrough - w.t) : 0,
    usd: proPriceUsd(w),
    fd: feeFdFor(w, proPriceUsd(w)),
    cashFd: w.ledger.balance(companyAccount(c.id)),
    weekDays: feeWeekDays(w),
    buysToDay: dayOf(proWeekEnd(w, c, w.t), w.cfg),
    shut: proShut(w, c),
    hand: w.test === true,
  };
}

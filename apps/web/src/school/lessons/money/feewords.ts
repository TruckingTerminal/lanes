import type { EconomyConfig } from "@lanes/config";
import { feeFdFor } from "@lanes/engine";
import { usdCents } from "../../../copy-sale.js";
import { fdPay } from "../../../feeview.js";
import { tabLocked } from "../../../tutorial.js";
import { feeFd } from "../../../wiki/feefacts.js";
import type { Ctx } from "../../kit.js";

/**
 * What the fee lessons of the Money course share (token.fees, token.exchange.allowance): whether the world on screen has
 * the company fees, the rules they are read from where it hasn't, and what a step says when its control isn't there.
 * Every figure is wiki/feefacts.ts's, which asks the engine's own getters.
 */

/** Whether the world on screen charges the company fees. */
export const feesOn = (x: Ctx): boolean => x.cfg.token.fees.enabled;
/** Whether the world on screen has launched its token: what the launch ends has ended, and nothing paid after it ends that way. */
export const launched = (x: Ctx): boolean => !!x.w && x.w.token.launchDay !== null;
/** Whether FD sold is held to the allowance here. */
export const allowanceHere = (x: Ctx): boolean => x.cfg.token.exchange.allowance.enabled;

const ON = new WeakMap<EconomyConfig, EconomyConfig>();
/** The rules a fee lesson reads its figures from: the world's own, with the fees and the allowance on where it has them off. */
export function feeRulesOf(x: Ctx): EconomyConfig {
  const t = x.cfg.token;
  if (t.fees.enabled && t.exchange.allowance.enabled) return x.cfg;
  let on = ON.get(x.cfg);
  if (!on) {
    on = { ...x.cfg, token: { ...t, fees: { ...t.fees, enabled: true }, exchange: { ...t.exchange, allowance: { ...t.exchange.allowance, enabled: true } } } };
    ON.set(x.cfg, on);
  }
  return on;
}

/** A fee lesson's first words: where the world has no fees, one sentence that says so, then the same words. */
export const opening =
  (words: string) =>
  (x: Ctx): string =>
    feesOn(x) ? words : `This world doesn't have company fees. This lesson shows how they work in worlds that do. ${words}`;

/** A fee in dollars and the FD that pays it at today's price in the world on screen: "$5.00 (500 FD)". */
export function feeToday(x: Ctx, usd: number): string {
  const fd = x.w && feesOn(x) ? feeFdFor(x.w, usd) : feeFd(feeRulesOf(x), usd);
  return Number.isFinite(fd) ? `${usdCents(usd)} (${fdPay(fd)} FD)` : usdCents(usd);
}

/**
 * What a step on a fee control says where the control isn't on screen: what it is, after a word on why it isn't here (no fees
 * in this world, no company yet, Money still locked), or before `else_` where the company has the fees and the control not now.
 */
export const feeNotHere =
  (what: string | ((x: Ctx) => string), else_ = "") =>
  (x: Ctx): string => {
    const words = typeof what === "string" ? what : what(x);
    if (!feesOn(x)) return `There's nothing to point at here, because this world doesn't have company fees. ${words}`;
    if (!x.w || !x.c) return `You'll get this one when you have a company. ${words}`;
    if (tabLocked(x.w, x.c, "money")) return `Money opens once you've booked or bid on your first load. ${words}`;
    return else_ ? `${words} ${else_}` : words;
  };

/** Real days in the shared world, from game days: "7 real days". */
export function realDays(x: Ctx, gameDays: number): string {
  const n = Math.round((gameDays * x.cfg.time.realHoursPerGameDayLive) / 24);
  return `${n} real ${n === 1 ? "day" : "days"}`;
}

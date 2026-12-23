/**
 * The selling allowance (token.exchange.allowance, off by default): work earns the right to sell.
 *
 * Every company keeps a haul odometer: each load its own truck delivers adds the load's loaded miles over the company's
 * trucks in service at the time, so a fleet's odometer runs at its average truck's pace. Each such load also adds to the
 * company's allowance `perMile` FD a loaded mile, times the ramp (the odometer before the load over `rampMiles`, at most
 * 1) and, before the token launches, times `beforeLaunch`. A spoiled load adds nothing.
 *
 * A game company's sale through the bridge (token.ts settleSale) pays the exchange's normal fee on the part inside its
 * allowance, and the larger of the normal fee and `penaltyPct` on the rest, in place of the calendar's early-sale tax;
 * FD the company bought pays as any other. The part sold inside the allowance comes off it. A brokerage's sales read and
 * use its carrier's allowance (Company.partnerId).
 *
 * The penalty's part above the normal fee goes to the haul pot (HAUL_POT). The pot pays people's carriers for the loaded
 * miles they deliver: each pay period of `payEveryDays` days sets the rate for the next, the pot's balance at the
 * period's end over the loaded miles people's carriers delivered in it (0 with none), and each delivery is paid that rate
 * a loaded mile, never more than the pot holds, to the cent rounded down.
 *
 * With the fees on (token.fees, fees.ts) the pot also takes what companies closed for unpaid fees forfeit, and runs even
 * with the allowance off; it pays only carriers paid up that day (fees.ts feePaidUp), and counts only their miles; a
 * payout carries its share of the pot's spend-only FD, locked again at the payee. A company that hasn't filed authority
 * may not sell: the allowance its loads add is held, and counts from the day it files.
 *
 * The state (World.allowance) is made the first time the rule uses it and travels in the world's checkpoint. Nothing is
 * drawn from a world stream. With the switch off nothing is written and every sale pays as before.
 */
import { feeFree, feePaidUp, feesOn, forfeitPotLock } from "./fees.js";
import { companyAccount } from "./ledger.js";
import type { Company, Load, Truck } from "./types.js";
import type { World } from "./world.js";

/** The haul pot: the penalties paid on sales beyond an allowance, paid out to people's carriers by the loaded mile. */
export const HAUL_POT = "pot:haul";

/** The world's state for the rule (World.allowance). */
export interface AllowanceState {
  /** The haul odometer by company id: loaded miles delivered, each load's over the company's trucks in service then. */
  odo: Record<number, number>;
  /** The FD each company may sell at the normal fee now, by company id. */
  cleared: Record<number, number>;
  /** token.fees: the allowance a company's loads added before it filed authority, by company id; it counts from the filing. */
  held?: Record<number, number>;
  /** The pay period: its first day (-1 before the first), the loaded miles people's carriers delivered in it, and the rate in force (FD a loaded mile). */
  period: { start: number; miles: number; rate: number };
  /** Totals: allowance granted and used, FD paid into the pot by sales, and FD the pot paid out. */
  totals: { grantedFd: number; usedFd: number; penaltyFd: number; paidFd: number };
  /** What each carrier drew from the haul pot, by company id: [in all, in the pay period that started on `day`, day]; written at its first draw. */
  drawn?: Record<number, [number, number, number]>;
}

export const allowanceOn = (w: World): boolean => w.cfg.token.exchange.allowance?.enabled === true;
/** The haul pot pays out: with the allowance on, or the fees (their forfeits). */
const potOn = (w: World): boolean => allowanceOn(w) || feesOn(w);

const state = (w: World): AllowanceState =>
  (w.allowance ??= { odo: {}, cleared: {}, period: { start: -1, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } });

/** The company whose odometer and allowance a company's sales read: its own, or a brokerage's carrier's. */
export function allowanceHolder(c: Company): number {
  return c.role === "broker" && c.partnerId !== undefined ? c.partnerId : c.id;
}

/** The FD a company may sell at the normal fee now (a brokerage: its carrier's). 0 with the switch off. */
export function allowanceFd(w: World, c: Company): number {
  if (!allowanceOn(w)) return 0;
  return w.allowance?.cleared[allowanceHolder(c)] ?? 0;
}

/** token.fees: the allowance the company's loads added before it filed authority, counted from the filing. */
export function allowanceHeldFd(w: World, c: Company): number {
  if (!allowanceOn(w)) return 0;
  return w.allowance?.held?.[allowanceHolder(c)] ?? 0;
}

/** The company's haul odometer in loaded miles (a brokerage: its carrier's). 0 with the switch off or before its first load. */
export function haulOdometer(w: World, c: Company): number {
  if (!allowanceOn(w)) return 0;
  return w.allowance?.odo[allowanceHolder(c)] ?? 0;
}

/** The allowance a loaded mile adds now at the company's odometer: perMile x the ramp (x beforeLaunch before launch). */
export function allowancePerMile(w: World, c: Company): number {
  const k = w.cfg.token.exchange.allowance;
  if (!allowanceOn(w)) return 0;
  const odo = w.allowance?.odo[allowanceHolder(c)] ?? 0;
  const ramp = k.rampMiles > 0 ? Math.min(1, odo / k.rampMiles) : 1;
  return k.perMile * ramp * (w.token.launchDay !== null ? 1 : k.beforeLaunch);
}

/** The haul pot's balance and the rate it pays a loaded mile in this period (0 before its first period ends). */
export function haulPot(w: World): { fd: number; ratePerMile: number; periodStart: number } {
  return { fd: w.ledger.balance(HAUL_POT), ratePerMile: w.allowance?.period.rate ?? 0, periodStart: w.allowance?.period.start ?? -1 };
}

/**
 * A delivery (trips.ts deliver): the odometer, the allowance the load adds, and the pot's pay for it. `spoiled`: the load
 * spoiled (no freight pay, nothing added). Only the company's own truck counts.
 */
export function noteDelivery(w: World, c: Company, truck: Truck, load: Load, spoiled: boolean): void {
  if (!potOn(w) || spoiled || truck.companyId !== c.id) return;
  const s = state(w);
  if (allowanceOn(w)) {
    const k = w.cfg.token.exchange.allowance;
    let trucks = 0;
    for (const t of w.trucksByCompany.get(c.id) ?? []) if (t.status !== "retired") trucks++;
    const before = s.odo[c.id] ?? 0;
    s.odo[c.id] = before + load.miles / Math.max(1, trucks);
    const ramp = k.rampMiles > 0 ? Math.min(1, before / k.rampMiles) : 1;
    const add = load.miles * k.perMile * ramp * (w.token.launchDay !== null ? 1 : k.beforeLaunch);
    if (add > 0 && feeFree(w, c)) {
      (s.held ??= {})[c.id] = (s.held[c.id] ?? 0) + add;
    } else if (add > 0) {
      s.cleared[c.id] = (s.cleared[c.id] ?? 0) + add;
      s.totals.grantedFd += add;
    }
  }
  if (!c.human || c.role !== "carrier") return;
  const fees = feesOn(w);
  if (fees && !feePaidUp(w, c)) return;
  s.period.miles += load.miles;
  const pot = w.ledger.balance(HAUL_POT);
  const pay = Math.floor(Math.min(s.period.rate * load.miles, pot) * 100) / 100;
  if (pay < 0.01) return;
  w.ledger.post(w.t, HAUL_POT, companyAccount(c.id), pay, `haul:${c.id}:${load.id}`);
  if (fees) {
    // The spend-only share of the payout: locked where the payee holds that much free FD, and the rest owed as spend-only
    // FD, locked from the next free FD it receives (ledger.ts lockOrOwe).
    const locked = forfeitPotLock(w, pay, pot);
    if (locked > 0) w.ledger.lockOrOwe(companyAccount(c.id), locked);
  }
  s.totals.paidFd += pay;
  const d = ((s.drawn ??= {})[c.id] ??= [0, 0, s.period.start]);
  if (d[2] !== s.period.start) {
    d[1] = 0;
    d[2] = s.period.start;
  }
  d[0] = Math.round((d[0] + pay) * 100) / 100;
  d[1] = Math.round((d[1] + pay) * 100) / 100;
}

/** What a company's carrier (a brokerage: its carrier) drew from the haul pot: in all, and in the pay period now (from `periodStart`). Null with the pot off. */
export function haulPotDrawn(w: World, c: Company): { totalFd: number; periodFd: number; periodStart: number } | null {
  if (!potOn(w)) return null;
  const start = w.allowance?.period.start ?? -1;
  const d = w.allowance?.drawn?.[allowanceHolder(c)];
  return { totalFd: d?.[0] ?? 0, periodFd: d && d[2] === start ? d[1] : 0, periodStart: start };
}

/** token.fees: the company filed authority; the allowance its loads added meanwhile counts from now. */
export function allowanceFiled(w: World, c: Company): void {
  const s = w.allowance;
  const held = s?.held?.[c.id] ?? 0;
  if (!s || !(held > 0)) return;
  delete s.held![c.id];
  s.cleared[c.id] = (s.cleared[c.id] ?? 0) + held;
  s.totals.grantedFd += held;
}

/** Daily (step.ts, before the bridge clears): the pay period's turn, when it ends today. */
export function dailyAllowance(w: World, day: number): void {
  if (!potOn(w)) return;
  const k = w.cfg.token.exchange.allowance;
  const s = state(w);
  if (s.period.start < 0) s.period.start = day;
  if (day - s.period.start + 1 >= Math.max(1, k.payEveryDays)) {
    s.period.rate = s.period.miles > 0 ? w.ledger.balance(HAUL_POT) / s.period.miles : 0;
    s.period.start = day + 1;
    s.period.miles = 0;
  }
}

/**
 * The fee rate a sale of `x` FD by the company pays with the allowance on, given the exchange's `normal` rate for it:
 * the normal rate on the part inside the allowance, the larger of the normal rate and penaltyPct on the rest, weighted
 * by FD. For a sale of nothing, the rate of its first FD.
 */
export function allowanceRate(w: World, c: Company, x: number, normal: number): number {
  const k = w.cfg.token.exchange.allowance;
  const cleared = w.allowance?.cleared[allowanceHolder(c)] ?? 0;
  const top = Math.max(normal, k.penaltyPct);
  if (!(x > 0)) return cleared > 0 ? normal : top;
  const inside = Math.min(x, cleared);
  return (inside * normal + (x - inside) * top) / x;
}

/** After a sale of `fd` FD (gross) by the company: the part inside its allowance comes off it; `toPot` went to the pot. */
export function allowanceSold(w: World, c: Company, fd: number, toPot: number): void {
  const s = state(w);
  const id = allowanceHolder(c);
  const used = Math.min(Math.max(0, fd), s.cleared[id] ?? 0);
  if (used > 0) {
    s.cleared[id] = (s.cleared[id] ?? 0) - used;
    s.totals.usedFd += used;
  }
  s.totals.penaltyFd += toPot;
}

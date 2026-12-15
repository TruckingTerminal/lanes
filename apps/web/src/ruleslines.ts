import {
  loanToSeizeAtDelivery,
  busToTruckOn,
  companyAccount,
  crewed,
  dispatchersOf,
  dispatchProfile,
  facilityCap,
  fleetOverheadPerWeek,
  heldFor,
  hubMiles,
  loadFactor,
  managerEffect,
  managersOf,
  managerSkill,
  onTheBus,
  operatingTrucks,
  ordersOf,
  spanOf,
  stakeDiscount,
  truckCap,
  windUpFd,
  yardTrucks,
  type Company,
  type Staff,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { PENDING } from "./copy-pending.js";
import { fdFull, pct, weekdayDate } from "./format.js";
import { loanRows } from "./finance.js";
import { fleetCaps, nextWeeklyCheckDay } from "./figures.js";
import { CAPS } from "./copy.js";
import { weekCosts } from "./ledger.js";
import { windUpParts } from "./reserveui.js";

/**
 * The player round of 2026-11-24, second page batch: screens that hid a rule the engine runs. Each line here says the rule
 * as the engine runs it today, from the world's own figures; nothing here writes to the world.
 */

const today = (w: World): number => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);

// --- Item 1: loans in default --------------------------------------------------------------------------------------

/** A loan in default: no payment is taken on it again, and the lender takes its truck. */
export interface DefaultedLoan {
  kind: "purchase" | "equipment";
  id: number;
  truckId: number;
  owedFd: number;
}

/** The company's loans in default (purchaseLoans.ts weeklyPurchaseLoans, finance.ts serviceLoans set "defaulted"). */
export function defaultedLoans(w: World, c: Company): DefaultedLoan[] {
  return [
    ...w.purchaseLoans.filter((l) => l.borrowerId === c.id && l.status === "defaulted").map((l) => ({ kind: "purchase" as const, id: l.id, truckId: l.truckId, owedFd: l.principalFd })),
    ...w.finance.loans.filter((l) => l.borrowerId === c.id && l.status === "defaulted").map((l) => ({ kind: "equipment" as const, id: l.id, truckId: l.truckId, owedFd: l.principalFd })),
  ];
}

/**
 * When the lender takes the truck, as the engine decides it: a purchase loan's at a weekly check where it stands idle or
 * parked (purchaseLoans.ts seize, from weeklyPurchaseLoans); an equipment loan's at the end of a day where it does
 * (market.ts repossessDefaults, from endOfDay); a truck still on order once it's handed over.
 */
export function loanTakeLine(w: World, l: DefaultedLoan, truckNo: (id: number) => number): string {
  if (l.truckId === 0) return PENDING.loanTakeOnOrder;
  // Page batch P30, item 8: where the lender also takes it at its next delivery (purchaseLoans.ts loanToSeizeAtDelivery).
  const t = w.trucks[l.truckId - 1];
  if (l.kind === "purchase" && t && loanToSeizeAtDelivery(w, t)) return PENDING.loanTakeDelivery(truckNo(l.truckId), weekdayDate(nextWeeklyCheckDay(w)));
  return l.kind === "purchase" ? PENDING.loanTakeWeekly(truckNo(l.truckId), weekdayDate(nextWeeklyCheckDay(w))) : PENDING.loanTakeDaily(truckNo(l.truckId));
}

/** The loan in default on this truck, if any (the truck's card). */
export const truckDefault = (w: World, t: Truck): DefaultedLoan | undefined => (t.companyId ? defaultedLoans(w, w.companies[t.companyId - 1]!).find((l) => l.truckId === t.id) : undefined);

// --- Item 3: a hire auto-staff held ---------------------------------------------------------------------------------

/**
 * The hire auto-staff held on its last pass (labor.ts autoStaff sets Company.hireBlock when cash covers less than
 * guard.hireCoverWeeks of the new wages), with the truck it was for: a driver's is the first empty seat the engine fills
 * (no driver, idle or in the shop, not promised to a hire away nor held for a rider on the bus). Null while auto-staff
 * is off, when nothing was held, or when that seat has since been filled.
 */
export function heldHire(w: World, c: Company): { kind: Staff["kind"]; truck: Truck | null; weeklyFd: number; needFd: number; cashFd: number; weeks: number } | null {
  const b = c.hireBlock;
  if (!c.autoStaff || !b) return null;
  let truck: Truck | null = null;
  if (b.kind === "driver") {
    const promised = new Set<number>();
    for (const s of w.staff) if (s.offer && s.offer.companyId === c.id && s.offer.truckId) promised.add(s.offer.truckId);
    truck =
      (w.trucksByCompany.get(c.id) ?? [])
        .filter((t) => !crewed(t) && (t.status === "idle" || t.status === "repair") && !promised.has(t.id) && !(busToTruckOn(w) && heldFor(w, t)))
        .sort((a, b) => a.id - b.id)[0] ?? null;
    if (!truck) return null;
  }
  return { kind: b.kind, truck, weeklyFd: b.weeklyFd, needFd: b.needFd, cashFd: w.ledger.balance(companyAccount(c.id)), weeks: w.cfg.guard.hireCoverWeeks };
}

/** The held hire's two lines: what was held and why, in figures; and the way. */
export function heldHireLines(w: World, c: Company, truckNo: (id: number) => number): { key: string; truckId: number | null; text: string; way: string } | null {
  const h = heldHire(w, c);
  if (!h) return null;
  const who = PENDING.hireHeldWho(h.kind, h.truck ? truckNo(h.truck.id) : null);
  return {
    key: `held:${h.kind}:${h.truck?.id ?? 0}`,
    truckId: h.truck?.id ?? null,
    text: PENDING.hireHeld(who, h.weeks, fdFull(h.needFd), fdFull(h.weeklyFd), fdFull(h.cashFd)),
    way: h.cashFd + 1e-9 >= h.needFd ? PENDING.hireHeldWayNow : PENDING.hireHeldWay(fdFull(h.needFd)),
  };
}

// --- Item 5: a truck bought with no driver free for it ----------------------------------------------------------------

/**
 * The buy sheet's further risks: no driver free for the new truck (drivers with no truck, less the empty seats and the
 * trucks already on order that wait for them; a rider on the bus to a seat is that seat's), and the dispatch span it
 * stretches (dispatchProfile's coverage with it on the road). None when it replaces the lessor's truck, whose driver moves.
 */
export function buyRisks(w: World, c: Company, financed: boolean, replacing: boolean): string[] {
  if (replacing) return [];
  const out: string[] = [];
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired" && t.status !== "listed");
  const free = (w.staffByCompany.get(c.id) ?? []).filter((s) => s.kind === "driver" && s.status === "employed" && s.truckId === 0 && !s.offer && !(onTheBus(s) && s.bus!.to !== undefined)).length;
  const empty = fleet.filter((t) => !crewed(t) && !(busToTruckOn(w) && heldFor(w, t))).length;
  const onOrder = ordersOf(w, c.id).length;
  if (free - empty - onOrder <= 0) out.push(PENDING.buyNoDriver(financed ? weekdayDate(nextWeeklyCheckDay(w)) : null));
  const run = operatingTrucks(w, c.id) + onOrder + 1;
  const prof = dispatchProfile(w, c, run);
  if (prof.coverage < 1) out.push(PENDING.buyStretches(prof.span, run, pct(1 - prof.coverage)));
  return out;
}

// --- Item 6: a dispatcher's hire, the trade ----------------------------------------------------------------------------

/**
 * dispatchProfile's span and skill (labor.ts), with `extra` counted as one of the team: the same arithmetic, so the hire
 * sheet can say the trade before the tap. Without `extra` it is dispatchProfile's own figures (the test holds that).
 */
export function teamWith(w: World, c: Company, operating: number, extra?: Staff): { span: number; skill: number } {
  const { labor } = w.cfg;
  let span = labor.owner.span;
  let weighted = span * c.ownerDispatch.skill;
  for (const d of [...dispatchersOf(w, c.id), ...(extra ? [extra] : [])]) {
    const s = spanOf(w, d);
    span += s;
    weighted += s * d.skill;
  }
  const m = labor.managers;
  const hasOps = m.enabled && managersOf(w, c.id, "opsManager").length > 0;
  const ops = hasOps ? managerEffect(w, c, "opsManager") : 0;
  const team = weighted / span;
  const ladder = labor.ladder.enabled ? loadFactor(w, operating / span, team) : 1;
  const ceo = m.roles ? m.ceo.dispatchBonus * managerSkill(w, c.id, "ceo") : 0;
  return { span, skill: Math.min(1, team * ladder + m.ops.skillBonus * ops + ceo) };
}

/** The dispatcher hire sheet's lines: the trucks it covers and the skill before and after; and a line when it's lower. */
export function dispatchTrade(w: World, c: Company, s: Staff): string[] {
  const operating = operatingTrucks(w, c.id);
  const before = teamWith(w, c, operating);
  const after = teamWith(w, c, operating, s);
  const lines = [PENDING.hireDispatchTrade(spanOf(w, s), after.span, pct(before.skill), pct(after.skill))];
  if (after.skill < before.skill - 0.005) lines.push(PENDING.hireDispatchLower);
  return lines;
}

// --- Item 7: a driver due home on hire ----------------------------------------------------------------------------------

/**
 * A driver hired past the company's home rule goes home first (standingOrders.ts needsHome: days out at or past the
 * homeTime order's afterDays). At home (inside the home radius) the days off start today (labor.ts startHomeTime, with
 * labor.homeAtOnce) and the truck rolls when they end; away, the dispatcher takes it home first, or with the dispatcher
 * off (labor.homeNeedsDispatcher, no bidding order) nothing does but the player's Send home.
 */
export function homeFirst(w: World, c: Company, s: Staff, t: Truck | undefined, truckNo: (id: number) => number): string | null {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  if (s.kind !== "driver" || !hm || s.awayDays < hm.afterDays) return null;
  const head = PENDING.hireHomeFirst(s.name, s.awayDays, hm.afterDays);
  if (!t) return head;
  const days = hm.restDays;
  const n = truckNo(t.id);
  if (hubMiles(w, c.homeHub, t.hub) <= w.cfg.map.nearbyRadiusMi) return `${head} ${PENDING.hireHomeHere(days, n, weekdayDate(today(w) + days))}`;
  const home = w.net.hubs[c.homeHub]!.name;
  const byHand = w.cfg.labor.homeNeedsDispatcher && !c.orders.some((o) => o.kind === "bid");
  return `${head} ${byHand ? PENDING.hireHomeAwayHand(days, n, home) : PENDING.hireHomeAway(days, n, home)}`;
}

// --- Item 8: what a stake opens ---------------------------------------------------------------------------------------

/**
 * A stake of `fd` more, before it's made: the caps and the discount it moves (staking.ts truckCap, facilityCap,
 * stakeDiscount read on the company with the stake added; nothing is written), the yard where it binds first, and how it
 * comes back (unstakeFd: the exit queue, or at once less the haircut).
 */
export function stakeOutcome(w: World, c: Company, fd: number): { lines: string[]; opens: boolean } {
  const k = w.cfg.token.staking;
  const after = { ...c, stakedFd: c.stakedFd + fd } as Company;
  const lines: string[] = [];
  const t0 = truckCap(w, c);
  const t1 = truckCap(w, after);
  const f0 = facilityCap(w, c);
  const f1 = facilityCap(w, after);
  const d0 = stakeDiscount(w, c);
  const d1 = stakeDiscount(w, after);
  if (t1 > t0) lines.push(PENDING.stakeOpensTrucks(t0, t1));
  if (f1 > f0) lines.push(PENDING.stakeOpensFacilities(f0, f1));
  if (d1 > d0 + 1e-9) lines.push(PENDING.stakeOpensDiscount(pct(d0), pct(d1)));
  const opens = lines.length > 0;
  if (!opens) lines.push(PENDING.stakeOpensNothing);
  // The stake's own tier count, where the yard (or the company limit) holds the fleet under it.
  let tier = 0;
  for (const [trucks, stake] of k.truckTiers) if (after.stakedFd + 1e-9 >= stake) tier = Math.max(tier, trucks);
  const yard = w.cfg.token.catalogue.enabled ? yardTrucks(w, c) : Infinity;
  if (k.enabled && tier > t1 && yard <= t1) lines.push(PENDING.stakeYardHolds(yard, tier));
  lines.push(PENDING.stakeBack(k.exitDays, pct(1 - k.instantHaircut)));
  return { lines, opens };
}

// --- Item 9: what the next weekly check needs ------------------------------------------------------------------------

/**
 * For the debt count to stop (solvency.ts checkSolvency, after the week's bills in step.ts): the figure it reads
 * (windUpFd) must be over the line after the check's bills. The bills are the week's fixed ones (the lease minimums,
 * insurance, the yard, the fleet overhead, facility upkeep); a loan payment is taken only from cash that covers it, so
 * it never takes the figure under a line at or below zero, and is said apart. Null when the count isn't running or due.
 */
export function debtStop(w: World, c: Company): { lines: string[]; needFd: number } | null {
  const k = w.cfg.insolvency;
  const now = windUpFd(w, c);
  if (c.weeksInDebt === 0 && now >= -k.debtLimitFd) return null;
  const wk = weekCosts(w, c);
  let upkeep = 0;
  for (const f of w.facilities) if (f.ownerId === c.id) upkeep += w.cfg.facilities.types[f.type].upkeepPerWeekFd;
  const bills = wk.leaseMinimum + wk.insurance + wk.yard + fleetOverheadPerWeek(w.cfg, operatingTrucks(w, c.id)) + upkeep;
  const line = -k.debtLimitFd;
  const need = Math.max(0, line - now + bills);
  const day = weekdayDate(nextWeeklyCheckDay(w));
  // Page batch P30, item 3: the parts the check counts, the lessor's deposit too where it holds any (reserveui.ts windUpParts).
  const parts = windUpParts(w, c);
  const reserve: boolean | string = parts.depositFd > 0 ? `${parts.words.charAt(0).toLowerCase()}${parts.words.slice(1)} together` : k.countReserve === true;
  const lines = [need >= 0.5 ? PENDING.debtStop(day, fdFull(line), fdFull(now), fdFull(bills), fdFull(need), reserve) : PENDING.debtStopHold(day, fdFull(line), fdFull(now), fdFull(bills), reserve)];
  const loans = loanRows(w, c);
  if (loans.length) lines.push(PENDING.debtStopLoans(loans.length, fdFull(loans.reduce((s, l) => s + l.weeklyFd, 0))));
  return { lines, needFd: need };
}

// --- Question 11: the truck cap's refusal ---------------------------------------------------------------------------------

/**
 * The engine refuses a truck past truckCap (the least of the stake's tier, the yard and the company limit) as "company
 * truck cap", which read as the company limit of 30 beside a yard of 5. The page names the cap that binds (figures.ts
 * fleetCaps, as the caps line does); any other reason is passed through.
 */
export function capRefusal(w: World, c: Company, reason: string): string {
  if (reason !== "company truck cap") return reason;
  const k = fleetCaps(w, c);
  return PENDING.truckCapRefused(CAPS.binding[k.binding.kind](k.binding.n));
}

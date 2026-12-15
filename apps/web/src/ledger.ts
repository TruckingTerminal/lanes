import {
  companyAccount,
  DISPATCH_RETAINER,
  dayOf,
  fleetOverheadPerWeek,
  fuelPrice,
  holdingCostApplies,
  hubMiles,
  insuredValue,
  isManager,
  leasedOut,
  leaseValueFd,
  locksOn,
  operatingCount,
  operatingTrucks,
  peekDiscount,
  spanOf,
  stakeDiscount,
  weeklyMinimumRentFd,
  workingCapital,
  yardPerTruck,
  type Company,
  type Truck,
  type World,
} from "@lanes/engine";
import { nextWeeklyCheckDay } from "./figures.js";

/**
 * Money as a ledger (specs/first-ten-minutes.md, S8): what is owed to the company and when, what this week will cost
 * it, and its standing, each read from the same rules that bill it (capacity.ts chargeMinimumRent, insurance.ts
 * billInsurance, home.ts chargeYards, labor.ts per diem), without touching the world.
 */

export interface Invoice {
  id: number;
  amountFd: number;
  dueDay: number;
}

/** The company's open invoices, soonest due first. */
export function invoices(w: World, c: Company): Invoice[] {
  return w.receivables
    .filter((r) => r.holder === c.id)
    .map((r) => ({ id: r.id, amountFd: r.amountFd, dueDay: r.dueDay }))
    .sort((a, b) => a.dueDay - b.dueDay || a.id - b.id);
}

export interface WeekCosts {
  /** Leased trucks whose share of the week's loads falls short of the rent pay the difference: the most this can be. */
  leaseMinimum: number;
  insurance: number;
  /** Of `insurance`: the liability policy (per insured truck) and physical-damage cover on what the company owns (assets). */
  insuranceLiability: number;
  insuranceDamage: number;
  yard: number;
  /** Per diem a day for each driver idle away from home a day or more, now. */
  perDiemPerDay: number;
}

/**
 * A leased truck's weekly minimum, as capacity.ts chargeMinimumRent bills it: the larger of the flat minimum (an extra
 * lease) and the by-value share. The one figure the truck card, Finance, What now? and the Dealer all show (QA's R20
 * replay: the card said 250 where the lease row said 910). 0 for a truck that isn't leased.
 */
export function leaseMinFor(w: World, t: Truck): number {
  const rules = w.cfg.freeEntry.leases;
  const leased = t.lease === "lessor" || (rules.byValue.enabled && t.lease === "npc");
  if (!leased) return 0;
  const byValue = rules.byValue.enabled ? rules.byValue.weeklyShareOfValue * leaseValueFd(w.cfg, t) : 0;
  // Page batch P20, item 10: in the ledger's cents, the figure the week's close posts (ledgerFd).
  return ledgerFd(Math.max(t.lease === "lessor" ? rules.minWeeklyFd : 0, byValue));
}

/**
 * Page batch P20, item 10 (the player's change 6): an amount as the engine's ledger posts it, in whole cents (ledger.ts
 * toCents). A lease minimum the rules work out at 318.4999... FD is posted as 318.50, so the cost chip and the month's
 * sums read 319 where the page's own rounding read 318; every line that gives the minimum reads it in cents first.
 */
export const ledgerFd = (fd: number): number => Math.round(fd * 100) / 100;

/**
 * Page batch P22, item 3: a week's lease minimum and what is paid toward it and unpaid, as every line that gives them says
 * them (the truck card, Money, Today, the idle and sat lines, the Home time rows, the pay card): the minimum from the
 * ledger's cents (ledgerFd), rounded; the unpaid part from the ledger's cents too (capacity.ts chargeMinimumRent posts the
 * minimum less the week's lessor shares, in cents, at the week's close), rounded; the paid part as their difference. So the
 * three always add up, and the unpaid part is what the week's close takes from cash (318.4999... less 307.48 posts 11.02:
 * 319, 308 paid, 11 unpaid).
 */
export function minimumWhole(minimumFd: number, paidFd: number): { min: number; paid: number; unpaid: number } {
  const min = Math.round(ledgerFd(minimumFd));
  const unpaid = Math.min(min, Math.max(0, Math.round(ledgerFd(minimumFd - paidFd))));
  return { min, paid: min - unpaid, unpaid };
}

export function weekCosts(w: World, c: Company): WeekCosts {
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  let leaseMinimum = 0;
  for (const t of trucks) leaseMinimum += leaseMinFor(w, t);
  const ins = insuranceWeek(w, c);
  const day = w.cfg.time.gameMinutesPerDay;
  let perDiemPerDay = 0;
  for (const t of trucks) {
    if (t.status !== "idle" || t.hub === c.homeHub || w.t - t.idleSinceT < day) continue;
    perDiemPerDay += w.cfg.labor.driver.perDiemFd * (t.mods.sleeper ? 0.5 : 1);
  }
  return { leaseMinimum, insurance: ins.total, insuranceLiability: ins.liability, insuranceDamage: ins.damage, yard: yardWeek(w, c), perDiemPerDay };
}

/**
 * A week of the company's insurance as insurance.ts billInsurance charges it: the policy for each truck on the road that
 * isn't the NPC lessor's (its policy covers those), physical-damage cover on what the company owns, less the stake's
 * discount (staking.ts lockCost: a lock's discount where locks are on, else the stake's tier); split into the policy and
 * the cover in the same proportion. Nothing for a company with no such truck, or one that has left the market.
 */
function insuranceWeek(w: World, c: Company): { total: number; liability: number; damage: number } {
  if (c.retiredDay !== undefined) return { total: 0, liability: 0, damage: 0 };
  let insured = 0;
  for (const t of w.trucksByCompany.get(c.id) ?? []) if (t.lease !== "npc" && t.status !== "parked" && t.status !== "listed" && t.status !== "retired") insured++;
  if (insured === 0) return { total: 0, liability: 0, damage: 0 };
  const liability = (insured * c.insurance.annualPerTruck) / 52;
  const damage = w.cfg.assets.enabled ? (w.cfg.assets.physicalDamage.annualShareOfValue * insuredValue(w, c)) / 52 : 0;
  const gross = liability + damage;
  const total = locksOn(w) ? gross - peekDiscount(w, c, gross) : gross * (1 - stakeDiscount(w, c));
  const k = gross > 0 ? total / gross : 0;
  return { total, liability: liability * k, damage: damage * k };
}

/**
 * The week's insurance as the next weekly check charges it, with its two parts: the check runs as its day closes, the clock
 * on the next day, so what the company owns is valued at that day's age.
 */
export function insuranceAtCheck(w: World, c: Company): { total: number; liability: number; damage: number } {
  return insuranceWeek({ ...w, t: (nextWeeklyCheckDay(w) + 1) * w.cfg.time.gameMinutesPerDay }, c);
}

/** A week of yard rent as home.ts chargeYards charges it: each truck the company keeps past its first, parked and listed ones too. */
function yardWeek(w: World, c: Company): number {
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
  return trucks > 1 ? (trucks - 1) * yardPerTruck(w, c) : 0;
}

/** A bill the weekly check charges a company (step.ts, the week's close, before solvency.ts checkSolvency). */
export type WeekBillKind = "leaseMinimum" | "trailerRent" | "leaseIn" | "dispatchers" | "managers" | "insurance" | "yard" | "overhead" | "facilities" | "businesses" | "holding";

export interface WeekBill {
  kind: WeekBillKind;
  fd: number;
}

/**
 * Page batch P31, item C: the bills the next weekly check will charge the company as things stand, row by row, each as
 * the engine posts it (in the ledger's cents), and their sum; `day`, the day whose close runs the check (figures.ts
 * nextWeeklyCheckDay); `leaseMinimumFd`, the week's full lease minimum, of which the row is the part the loads' shares
 * haven't paid. The rows, in the order the check charges them: business upkeep (businesses.ts weeklyBusinesses), facility
 * upkeep, fleet overhead (overhead.ts, by operating trucks), the lease minimum still unpaid this week (capacity.ts
 * chargeMinimumRent: the minimum less the week's lessor shares), trailer rentals (trailers.ts billRentals), the rent on
 * tractors leased in from other companies (playerLeases.ts billPlayerLeases), dispatchers' and managers' pay (labor.ts
 * payDispatchers: a dispatcher's for the trucks it runs past the owner's own, a quarter of it at least; a manager's whole
 * week), insurance (billInsurance, on what the company owns valued as of the check), the yard (chargeYards), and the holding
 * cost on cash over working capital where it applies (solvency.ts chargeHoldingCost: on cash after the bills before it,
 * against working capital with this week's spending counted, about, since what else this week spends moves it). Loan
 * payments are not here: each is taken only from cash that covers it (purchaseLoans.ts weeklyPurchaseLoans, finance.ts
 * serviceLoans). Rows of nothing are left out.
 */
export function weekBills(w: World, c: Company): { rows: WeekBill[]; fd: number; day: number; leaseMinimumFd: number } {
  const cfg = w.cfg;
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const all: WeekBill[] = [];
  const add = (kind: WeekBillKind, fd: number) => all.push({ kind, fd });
  let businesses = 0;
  if (cfg.businesses.enabled) for (const b of w.businesses) if (b.ownerId === c.id) businesses += ledgerFd(cfg.businesses.kinds[b.kind].upkeepPerWeekFd);
  let facilities = 0;
  for (const f of w.facilities) if (f.ownerId === c.id) facilities += ledgerFd(cfg.facilities.types[f.type].upkeepPerWeekFd);
  let leaseMinimum = 0;
  let leaseMinimumFd = 0;
  if (cfg.freeEntry.leases.enabled)
    for (const t of trucks) {
      const min = weeklyMinimumRentFd(cfg, t);
      if (!(min > 0)) continue;
      leaseMinimumFd += ledgerFd(min);
      if (min - t.leaseShareWeekFd > 0) leaseMinimum += ledgerFd(min - t.leaseShareWeekFd);
    }
  let trailerRent = 0;
  if (cfg.assets.enabled) for (const tr of w.trailersByCompany.get(c.id) ?? []) if (tr.lease === "rental") trailerRent += ledgerFd(cfg.assets.rental.weeklyFd[tr.type]);
  let leaseIn = 0;
  if (cfg.assets.enabled) for (const t of trucks) if (leasedOut(t)) leaseIn += ledgerFd(t.leaseWeekFd);
  // labor.ts payDispatchers: the best dispatcher takes the trucks past the owner's span first; each is billed for the
  // trucks it runs over its span, a quarter of its pay at least (the retainer).
  let dispatchers = 0;
  let managers = 0;
  const team = (w.staffByCompany.get(c.id) ?? []).filter((s) => s.kind === "dispatcher").sort((a, b) => b.skill - a.skill || a.id - b.id);
  let left = Math.max(0, operatingCount(w, c.id) - cfg.labor.owner.span);
  for (const d of team) {
    const span = spanOf(w, d);
    const run = Math.min(span, left);
    left -= run;
    dispatchers += ledgerFd(d.pay * Math.max(DISPATCH_RETAINER, run / span));
  }
  for (const s of w.staffByCompany.get(c.id) ?? []) if (s.status === "employed" && isManager(s.kind)) managers += ledgerFd(s.pay);
  add("leaseMinimum", leaseMinimum);
  add("trailerRent", trailerRent);
  add("leaseIn", leaseIn);
  add("dispatchers", dispatchers);
  add("managers", managers);
  const insurance = ledgerFd(insuranceAtCheck(w, c).total);
  add("insurance", insurance);
  add("yard", ledgerFd(yardWeek(w, c)));
  add("overhead", ledgerFd(fleetOverheadPerWeek(cfg, operatingTrucks(w, c.id))));
  add("facilities", facilities);
  add("businesses", businesses);
  const before = all.reduce((s, r) => s + r.fd, 0);
  add("holding", holdingAtCheck(w, c, before, before - leaseIn - (c.insurance.writer === "pool" ? insurance : 0)));
  const rows = all.filter((r) => r.fd >= 0.005);
  return { rows, fd: rows.reduce((s, r) => s + r.fd, 0), day: nextWeeklyCheckDay(w), leaseMinimumFd };
}

/**
 * The holding cost the check would charge on cash (solvency.ts chargeHoldingCost): where it applies, on cash after the bills
 * before it (`billsFd`) over working capital as the check reads it, this week's spending so far and the bills that are
 * spending (`spentFd`) counted into it (step.ts pushes the week's spending first). 0 for a company it doesn't charge.
 */
function holdingAtCheck(w: World, c: Company, billsFd: number, spentFd: number): number {
  if (!holdingCostApplies(w) || c.liquidatingSince !== null || c.retiredDay !== undefined || c.role === "holder") return 0;
  const acct = companyAccount(c.id);
  const week = (w.ledger.outflowCents(acct) - c.lastOutflowCents) / 100 + spentFd;
  const spends = [...c.weeklySpend, week].slice(-w.cfg.seasonClose.workingCapitalWeeks);
  const capital = workingCapital(w, { ...c, weeklySpend: spends });
  const excess = w.ledger.balance(acct) - billsFd - capital;
  return excess > 0 ? ledgerFd(excess * w.cfg.holdingCost.weeklyRate) : 0;
}

/**
 * Page batch P31, item C: a week of the check's bills with the full lease minimum in place of the part still unpaid, for
 * a line that speaks of a week's cost rather than of what the next check will charge.
 */
export function weekBillsFull(w: World, c: Company): number {
  const b = weekBills(w, c);
  const unpaid = b.rows.find((r) => r.kind === "leaseMinimum")?.fd ?? 0;
  return b.fd - unpaid + b.leaseMinimumFd;
}

/**
 * Page batch P14, item 4: the fuel tax on the month's gallons so far (fuelTax.ts monthlyFuelTax: every gallon burned in the
 * month, on the road as each trip settles and idling at each day's end, Company.fuelGalMonth, taxed at costs.fuelTax.perGal
 * at the month's close), the rate, and the minute the close charges it (step.ts: the end of the day before a multiple of
 * time.daysPerMonth, as figures.ts nextEvent reads it). Read from the world, never stored; null with the tax off or no
 * gallon burned this month.
 */
export function fuelTaxSoFar(w: World, c: Company): { fd: number; perGal: number; closesT: number } | null {
  const k = w.cfg.costs.fuelTax;
  if (!k.enabled || !(c.fuelGalMonth > 0)) return null;
  let m = dayOf(w.t, w.cfg);
  while ((m + 1) % w.cfg.time.daysPerMonth !== 0) m++;
  return { fd: c.fuelGalMonth * k.perGal, perGal: k.perGal, closesT: (m + 1) * w.cfg.time.gameMinutesPerDay };
}

/**
 * Page batch P14, item 5: per diem as the rule charges it (labor.ts dailyDrivers): at each day's end, for each driver of a
 * truck that stood idle away from home all that day (idle a full day or more, undriven); a sleeper halves it. `perDay`, the
 * rule's rate (labor.driver.perDiemFd); `sleepers`, how many of the company's trucks have a sleeper, of `trucks`; `nowFd`,
 * what a day costs at the trucks as they stand now (weekCosts' perDiemPerDay, 0: not charging now).
 */
export function perDiemRule(w: World, c: Company): { perDay: number; sleepers: number; trucks: number; nowFd: number } {
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  return { perDay: w.cfg.labor.driver.perDiemFd, sleepers: trucks.filter((t) => t.mods.sleeper).length, trucks: trucks.length, nowFd: weekCosts(w, c).perDiemPerDay };
}

/** Miles: the company's standing in the beta. */
export const milesOf = (c: Company): number => c.milesHistory.reduce((a, b) => a + b, 0) + c.milesTotal;

/**
 * Page batch P15, item 8(a): what sitting costs a day, by the engine's own rules, for the idle card (the wall card and the sat
 * card). Fuel (step.ts, at each day's end): a crewed truck idle as the day ends burns costs.idleFuelGalPerDay at the day's
 * diesel price (fuelPrice), half with an APU, less the stake's discount (staking.ts lockCost: a lock's discount where locks
 * are on, else the stake's tier). Per diem (labor.ts dailyDrivers, at each day's end): each seated driver of a truck idle a
 * full day or more, standing outside the home radius (map.nearbyRadiusMi of the home hub), who drove no hours that day,
 * costs labor.driver.perDiemFd, half with a sleeper; named only where this day's end will charge it. Whole FD,
 * "about": the price of diesel moves each day. Null for a truck that isn't idle and crewed, or with nothing to say.
 */
/**
 * The engine's at-home test for a truck standing at `hub` (labor.ts standingAtHome): inside the home radius, by the hubs.
 * This is the radius that starts ordered days off and stops per diem, not the dispatcher's home region, which the page
 * reads on towns (limitsui.ts).
 */
export function hubAtHome(w: World, c: Company, hub: number): boolean {
  return hubMiles(w, c.homeHub, hub) <= w.cfg.map.nearbyRadiusMi;
}

/**
 * Page batch P18, item 3: the home rule for a truck whose driver wants home (board.ts maybeReposition, at each round for an
 * idle truck after the round's bids clear), standing idle at `hub`: inside the home radius the days off start there
 * ("home", labor.ts startHomeTime); within fatigue.homeward.deadheadWithinMi of the home hub by the hubs it runs home empty
 * at that round ("runs"); else it waits for a load toward home and runs home empty at the round its idle rounds reach
 * fatigue.homeward.deadheadAfterRounds ("waits").
 */
export function homeRunRule(w: World, c: Company, hub: number): "home" | "runs" | "waits" {
  const miles = hubMiles(w, hub, c.homeHub);
  if (miles <= w.cfg.map.nearbyRadiusMi) return "home";
  return miles <= w.cfg.fatigue.homeward.deadheadWithinMi ? "runs" : "waits";
}

export function sitCostOf(w: World, t: Truck): { fuelFd: number; perDiemFd: number } | null {
  const c = w.companies[t.companyId - 1];
  if (!c || t.status !== "idle" || !t.driverId) return null;
  const gross = w.cfg.costs.idleFuelGalPerDay * fuelPrice(w) * (t.mods.apu ? 0.5 : 1);
  const fuelFd = Math.round(locksOn(w) ? gross - peekDiscount(w, c, gross) : gross * (1 - stakeDiscount(w, c)));
  // Page batch P17, item 6: per diem as the engine will charge it at this day's end (labor.ts dailyDrivers), each seated
  // driver's own: not home then (the truck standing idle within the home radius, standingAtHome, or a day off that counts
  // there; the engine's day then is today + 1), no hours driven today, and the truck idle a full day by the day's end. It was read as "idle a full day now",
  // so a line drawn before the hour the day's idling passed 24 h left it out and one drawn after named it, the same day.
  const atHome = hubAtHome(w, c, t.hub);
  const day = w.cfg.time.gameMinutesPerDay;
  const today = Math.floor(w.t / day);
  const end = (today + 1) * day;
  const lab = w.cfg.labor;
  let perDiemFd = 0;
  for (const id of [t.driverId, t.coDriverId]) {
    if (!(id > 0)) continue;
    const d = w.staff[id - 1]!;
    const dayOff = lab.daysOffFull === true && d.homeUntilDay !== null && today + 1 <= d.homeUntilDay && d.drivenMinToday === 0 && (!lab.truckLessHomeByHub || atHome);
    if (atHome || dayOff || d.drivenMinToday > 0 || end - t.idleSinceT < day) continue;
    perDiemFd += lab.driver.perDiemFd * (t.mods.sleeper ? 0.5 : 1);
  }
  perDiemFd = Math.round(perDiemFd);
  return fuelFd > 0 || perDiemFd > 0 ? { fuelFd, perDiemFd } : null;
}

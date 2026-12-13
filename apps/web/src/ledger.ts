import { dayOf, fuelPrice, hubMiles, insuredValue, leaseValueFd, locksOn, peekDiscount, stakeDiscount, yardPerTruck, type Company, type Truck, type World } from "@lanes/engine";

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
  const rules = w.cfg.freeEntry.leases;
  const trucks = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  let leaseMinimum = 0;
  for (const t of trucks) leaseMinimum += leaseMinFor(w, t);
  // The lessor's policy covers its own trucks; the company's covers the rest that are on the road.
  const insured = trucks.filter((t) => t.lease !== "npc" && t.status !== "parked" && t.status !== "listed").length;
  const pd = insured && w.cfg.assets.enabled ? (w.cfg.assets.physicalDamage.annualShareOfValue * insuredValue(w, c)) / 52 : 0;
  const disc = insured ? 1 - stakeDiscount(w, c) : 0;
  const insuranceLiability = ((insured * c.insurance.annualPerTruck) / 52) * disc;
  const insuranceDamage = pd * disc;
  const insurance = insuranceLiability + insuranceDamage;
  const yard = Math.max(0, trucks.length - 1) * yardPerTruck(w, c);
  const day = w.cfg.time.gameMinutesPerDay;
  let perDiemPerDay = 0;
  for (const t of trucks) {
    if (t.status !== "idle" || t.hub === c.homeHub || w.t - t.idleSinceT < day) continue;
    perDiemPerDay += w.cfg.labor.driver.perDiemFd * (t.mods.sleeper ? 0.5 : 1);
  }
  return { leaseMinimum, insurance, insuranceLiability, insuranceDamage, yard, perDiemPerDay };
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

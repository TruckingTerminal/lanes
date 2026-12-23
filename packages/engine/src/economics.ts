import type { EconomyConfig, Equipment, TractorTier } from "@lanes/config";
import { dayOf } from "./clock.js";
import { effectiveMpg, expectedRepairPerMile, leaseValueFd, maintenancePerMile, type TruckSpec } from "./wear.js";
import type { World } from "./world.js";
import { settlementShare } from "./settlement.js";

/** In-game diesel (§Rates — scaled fuel), times the rack-spread stabilizer. */
export function fuelPrice(w: World): number {
  const { fuel } = w.cfg;
  const real = w.feeds.dieselRatio(dayOf(w.t, w.cfg));
  const scaled = clamp(1 + fuel.realStrength * (real - 1), fuel.clamp[0], fuel.clamp[1]);
  return fuel.baseFd * scaled * w.stab.rackSpread;
}

/** Fuel surcharge per mile: passes 80% of the move off base to shippers. */
export function fscPerMile(cfg: EconomyConfig, price: number): number {
  return (cfg.fuel.surchargePassThrough * (price - cfg.fuel.baseFd)) / cfg.fuel.surchargeMpg;
}

export function maintPerMile(cfg: EconomyConfig, tier: TractorTier, trailer: Equipment): number {
  return cfg.tractors[tier].maintPerMile + cfg.trailers[trailer].maintPerMile;
}

/**
 * Variable cost of driving `driven` miles with `loaded` of them loaded, at the
 * truck's current wear. Excludes the lease share and breakdown repair bills,
 * which are paid when they happen.
 */
export function tripCost(cfg: EconomyConfig, truck: TruckSpec & { mods?: { aero?: boolean; tires?: boolean } }, fuel: number, driven: number, loaded: number) {
  // Upgrades (items.ts): an aero kit saves 5% of fuel, premium tires 20% of maintenance.
  // The trailer pass (equipmentOps): a loaded mile burns more than an empty one, a loaded reefer's unit
  // runs by the hour, and drivers earn more per mile on reefer and flatbed freight.
  const ops = cfg.equipmentOps;
  const empty = Math.max(0, driven - loaded);
  const weighted = ops.enabled ? loaded * ops.loadedFuelMult + empty * ops.emptyFuelMult : driven;
  const unit = ops.enabled && truck.trailer === "reefer" ? (loaded / ops.reeferUnitMph) * ops.reeferUnitGalPerHour : 0;
  const gallons = (weighted / effectiveMpg(cfg, truck)) * (truck.mods?.aero ? 0.95 : 1) + unit;
  return {
    gallons,
    fuel: gallons * fuel,
    wages: wagesFor(cfg, truck, driven),
    maintenance: driven * maintenancePerMile(cfg, truck) * (truck.mods?.tires ? 0.8 : 1),
    // Billed weekly per truck on a yearly policy (insurance.ts); here, its share per loaded mile.
    insurance: ((loaded * cfg.insurance.baseAnnualPerTruck) / cfg.insurance.loadedMilesPerYear) * (truck.insuranceMult ?? 1),
  };
}

/**
 * Lowest per-mile rate that covers the trip: variable costs at current wear,
 * expected repairs, and the NPC lease share. A worn truck's break-even is higher,
 * so it loses bids to fresher trucks; that, not a rule, is the incentive to rebuild.
 */
export function breakEvenPerMile(cfg: EconomyConfig, truck: TruckSpec, fuel: number, loadedMi: number, deadheadMi: number, tollFd = 0): number {
  return breakEvenCosts(cfg, truck, fuel, loadedMi, deadheadMi, tollFd) / (loadedMi * grossKept(cfg, truck));
}

/**
 * The costs break-even covers on a load (breakEvenPerMile's numerator): fuel, wages, maintenance, insurance's share per
 * loaded mile, expected repairs and the tolls.
 */
export function breakEvenCosts(cfg: EconomyConfig, truck: TruckSpec, fuel: number, loadedMi: number, deadheadMi: number, tollFd = 0): number {
  const driven = loadedMi + deadheadMi;
  const c = tripCost(cfg, truck, fuel, driven, loadedMi);
  return c.fuel + c.wages + c.maintenance + c.insurance + expectedRepairPerMile(cfg, truck) * driven + tollFd;
}

/** The share of gross the company keeps: less the lessor's share on a leased truck, and token.settlementFee (0 off). */
export function grossKept(cfg: EconomyConfig, truck: Pick<TruckSpec, "lease">): number {
  return (truck.lease !== "owned" ? 1 - cfg.costs.npcLeaseShareOfGross : 1) - settlementShare(cfg);
}

/**
 * dispatcher.limits.rentCredit, the break-even per loaded mile of `costs` (breakEvenCosts) over `loadedMi` when the
 * lessor's share costs nothing more up to `creditFd` (the week's minimum rent is owed anyway): with s the lessor's share
 * and f the settlement fee, costs ÷ (mi × (1 − f)) while the share at that rate fits inside the credit
 * (s × costs ÷ (1 − f) ≤ credit), else (costs − credit) ÷ (mi × (1 − s − f)). The two meet at the boundary.
 */
export function breakEvenOverCredit(cfg: EconomyConfig, truck: Pick<TruckSpec, "lease">, costs: number, loadedMi: number, creditFd: number): number {
  const s = truck.lease !== "owned" ? cfg.costs.npcLeaseShareOfGross : 0;
  const f = settlementShare(cfg);
  if ((s * costs) / (1 - f) <= creditFd) return costs / (loadedMi * (1 - f));
  return (costs - creditFd) / (loadedMi * grossKept(cfg, truck));
}

/**
 * What a load leaves the company at `rate` per mile over break-even `be` (rule 1.3 of dispatcher.limits.rentCredit):
 * gross × (1 − f) − max(0, s × gross − credit) − costs, with the costs read back from `be` on the branch it was priced on
 * (breakEvenOverCredit). With no credit, (rate − be) × miles × the share of gross kept, as before.
 */
export function profitOverCredit(cfg: EconomyConfig, truck: Pick<TruckSpec, "lease"> | undefined, rate: number, be: number, miles: number, creditFd: number | null): number {
  if (creditFd === null || !(creditFd > 0) || !truck) return (rate - be) * miles * ((truck && truck.lease !== "owned" ? 1 - cfg.costs.npcLeaseShareOfGross : 1) - settlementShare(cfg));
  const s = truck.lease !== "owned" ? cfg.costs.npcLeaseShareOfGross : 0;
  const f = settlementShare(cfg);
  const gross = rate * miles;
  const costs = s * be * miles <= creditFd ? be * miles * (1 - f) : be * miles * grossKept(cfg, truck) + creditFd;
  return gross * (1 - f) - Math.max(0, s * gross - creditFd) - costs;
}

/**
 * The weekly minimum rent on a truck, as capacity.ts chargeMinimumRent bills it (with freeEntry.leases on): an extra
 * lease's flat minimum, or with leases priced by value a share of the truck's value, which covers the free path's truck
 * too; the larger of the two. 0 for a truck it leaves out (owned, or the free path's without byValue).
 */
export function weeklyMinimumRentFd(cfg: EconomyConfig, t: Pick<TruckSpec, "tier" | "trailer" | "lease">): number {
  const rules = cfg.freeEntry.leases;
  const leased = t.lease === "lessor" || (rules.byValue.enabled && t.lease === "npc");
  if (!leased) return 0;
  const byValue = rules.byValue.enabled ? rules.byValue.weeklyShareOfValue * leaseValueFd(cfg, t) : 0;
  return Math.max(t.lease === "lessor" ? rules.minWeeklyFd : 0, byValue);
}

/** A whole number with thousands separators, the same on every runtime (no locale). */
export function fmtInt(x: number): string {
  const s = String(Math.round(Math.abs(x)));
  let out = "";
  for (let i = 0; i < s.length; i++) out += (i > 0 && (s.length - i) % 3 === 0 ? "," : "") + s[i];
  return (x < 0 ? "-" : "") + out;
}

/** A finite number within [lo, hi]: the check every player-supplied number gets before it touches the ledger. */
export const finiteIn = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi;

export function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

/** A leg's driver pay: the truck's wage per mile (its driver's), more on reefer and flatbed freight (equipmentOps). */
export function wagesFor(cfg: EconomyConfig, truck: { wagePerMile?: number; trailer: Equipment }, driven: number): number {
  const ops = cfg.equipmentOps;
  return driven * (truck.wagePerMile ?? cfg.costs.driverWagePerMile) * (ops.enabled ? ops.driverPayMult[truck.trailer] : 1);
}

/**
 * The owner's draw on a leg (Jeff, 2026-11-04: "pay it to myself"): when the owner drives and `labor.owner.drawStays`,
 * the driver's pay stays with the company, since it is the owner's own; it is still priced into break-even (tripCost's
 * wages), so one-truck carriers don't bid their labor away. 0 for a hired driver or with the switch off. A team
 * (`coDriverId`) with labor.owner.drawOwnShare on: the owner's own share of the team's pay, the owner's pay ×
 * labor.driver.teamPayShare, whichever seat the owner is in (the other driver's share leaves as wages); off, the whole
 * team's pay with the owner at the wheel and none with the owner as co-driver.
 */
export function ownerDrawFd(w: { cfg: EconomyConfig; staff: readonly { owner: boolean; pay: number }[] }, truck: { driverId: number; coDriverId?: number; wagePerMile?: number; trailer: Equipment }, driven: number): number {
  if (!w.cfg.labor.owner.drawStays || !truck.driverId) return 0;
  const d = w.staff[truck.driverId - 1];
  if (truck.coDriverId && w.cfg.labor.owner.drawOwnShare?.enabled === true) {
    const co = w.staff[truck.coDriverId - 1];
    const owner = d?.owner ? d : co?.owner ? co : undefined;
    return owner ? wagesFor(w.cfg, { wagePerMile: owner.pay * w.cfg.labor.driver.teamPayShare, trailer: truck.trailer }, driven) : 0;
  }
  return d?.owner ? wagesFor(w.cfg, truck, driven) : 0;
}

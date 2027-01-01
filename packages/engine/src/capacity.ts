import type { Equipment, TractorTier } from "@lanes/config";
import { dayOf } from "./clock.js";
import { ordersOf, tractorOrdersOf } from "./dealer.js";
import { feeTruckRefusal } from "./fees.js";
import { truckCap } from "./staking.js";
import { engineLimitsOn, managersBlock } from "./engineLimits.js";
import { companyAccount } from "./ledger.js";
import { weeklyMinimumRentFd } from "./economics.js";
import type { Company, Truck } from "./types.js";
import { leaseValueFd } from "./wear.js";
import { ownsTruck } from "./playerLeases.js";
import { createTruck, detachTruck, type World } from "./world.js";

/**
 * Free entry: capacity that can grow into a boom. Carriers that own a truck can
 * lease more from the NPC lessor, and the dealer adds to its caps when they run
 * low while freight goes uncovered.
 */
const TIERS: TractorTier[] = ["workhorse", "highwayPro", "flagship"];
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];

export function lessorTrucksOf(w: World, companyId: number): Truck[] {
  return w.trucksByCompany.get(companyId)!.filter((t) => t.lease === "lessor");
}

export function leaseTruck(w: World, c: Company, trailer: Equipment): string | null {
  const { cfg } = w;
  const rules = cfg.freeEntry.leases;
  if (!rules.enabled) return "no extra leases";
  if (c.role !== "carrier") return "only a carrier can run trucks";
  if (c.liquidatingSince !== null) return "in liquidation";
  const fleet = w.trucksByCompany.get(c.id)!;
  if (!fleet.some((t) => ownsTruck(w, t))) return "you need to own a truck before leasing more"; // assets.leasedInNotOwned
  const feeLimit = feeTruckRefusal(w, c); // token.fees: the limit before filing (off: none)
  if (feeLimit) return feeLimit;
  // company.engineLimits: of what is on order, the tractors count; off, the trailers too.
  const trucks = fleet.length + (engineLimitsOn(w, c) ? tractorOrdersOf(w, c.id) : ordersOf(w, c.id)).length;
  const managers = managersBlock(w, c, trucks);
  if (managers) return managers;
  if (trucks >= truckCap(w, c, false)) return "the company is at its truck limit";
  if (lessorTrucksOf(w, c.id).length >= rules.maxPerCompany) return "the company is at its lease limit";
  if (w.lessor.out >= w.lessor.fleet) return "the lessor has no trucks left to lease";
  // A lease priced by value: the deposit up front, refunded when the truck goes back.
  const byValue = rules.byValue;
  const deposit = byValue.enabled ? byValue.depositShare * leaseValueFd(cfg, { tier: "workhorse", trailer, lease: "lessor" }) : 0;
  if (deposit > 0 && w.ledger.balance(companyAccount(c.id)) < deposit) return "not enough FD for the lessor's deposit";
  const t = createTruck(w, c, "lessor", "workhorse", trailer);
  w.lessor.out++;
  if (deposit > 0) {
    t.depositLockedFd = w.ledger.post(w.t, companyAccount(c.id), "sink:lease_deposit", deposit, `deposit:${t.id}`);
    t.depositFd = t.depositDueFd = deposit;
  }
  return null;
}

/**
 * The free path's NPC lease taken again (population.humansOnly.standInLeasesAgain, read by the agents for a test world's
 * stand-in): a Workhorse and the company's lease trailer (Company.leaseTrailer; a dry van when absent), for a carrier with
 * no truck and none on order, its deposit held back from pay as formCompany holds a newcomer's. Refused in liquidation,
 * winding down or retired, with the authority revoked, or with no room under the truck cap or the fees' limit.
 */
export function leaseAgain(w: World, c: Company): string | null {
  if (c.role !== "carrier") return "only a carrier can run trucks";
  if (c.liquidatingSince !== null) return "in liquidation";
  if (c.windingDownDay !== undefined || c.retiredDay !== undefined) return "leaving the market";
  if (c.authority.status === "revoked") return "the authority is revoked";
  if ((w.trucksByCompany.get(c.id) ?? []).length > 0 || ordersOf(w, c.id).length > 0) return "the company has a truck";
  const feeLimit = feeTruckRefusal(w, c);
  if (feeLimit) return feeLimit;
  if (truckCap(w, c, false) < 1) return "the company is at its truck limit";
  const t = createTruck(w, c, "npc", "workhorse", c.leaseTrailer ?? "van");
  const byValue = w.cfg.freeEntry.leases.byValue;
  if (byValue.enabled) t.depositDueFd = byValue.depositShare * leaseValueFd(w.cfg, t);
  return null;
}

/** Hands a leased truck back: idle at a hub, past the minimum term (waived in liquidation). */
export function returnLease(w: World, c: Company, truck: Truck): string | null {
  if (truck.companyId !== c.id || truck.lease !== "lessor") return "not a truck you lease";
  if (truck.status !== "idle") return "the truck must be idle at a hub";
  const held = dayOf(w.t, w.cfg) - (truck.leasedDay ?? 0);
  if (held < w.cfg.freeEntry.leases.minTermDays && c.liquidatingSince === null) return "the minimum lease term isn't over";
  detachTruck(w, truck);
  truck.status = "retired";
  w.lessor.out--;
  return null;
}

/**
 * Weekly: a leased truck whose share didn't reach the minimum rent pays the difference. Priced by value
 * (freeEntry.leases.byValue), the minimum is also a share of the truck's value, and it covers the free
 * path's truck too. Each charge tells the listener (GameEvent "leaseMinimum").
 */
export function chargeMinimumRent(w: World): void {
  for (const t of w.trucks) {
    const min = weeklyMinimumRentFd(w.cfg, t); // economics.ts: one figure, which the rent credit reads too
    if (min > 0 && t.companyId !== 0 && t.status !== "retired") {
      const short = min - t.leaseShareWeekFd;
      if (short > 0) {
        w.ledger.post(w.t, companyAccount(t.companyId), "sink:npc_lease", short, `rent:${t.id}`);
        // For the page's Today line: the week closed (the days step.ts closes it on), the minimum, what the week's shares
        // paid of it, and what was taken from cash.
        w.listener?.({ kind: "leaseMinimum", companyId: t.companyId, truckId: t.id, week: Math.floor((dayOf(w.t, w.cfg) - 1) / 7), minimumFd: min, paidFd: t.leaseShareWeekFd, takenFd: short });
      }
    }
    t.leaseShareWeekFd = 0;
  }
}

/** Freight is going uncovered when the board's smoothed fill rate for this equipment is low. */
function uncovered(w: World, eq: Equipment): boolean {
  return w.fillRate[eq] < w.cfg.freeEntry.dealerGrowth.uncoveredFillRate;
}

function anyUncovered(w: World): boolean {
  return TRAILERS.some((eq) => uncovered(w, eq));
}

/**
 * Monthly: the lessor grows its fleet when nearly all of it is out and freight
 * is going uncovered, and lets it shrink (never below what's out) when leases
 * come back; the dealer adds 5% to any cap that's nearly sold out while freight
 * that equipment would haul goes uncovered.
 */
export function monthlyCapacity(w: World): void {
  const { freeEntry: fe } = w.cfg;
  const l = w.lessor;
  if (fe.leases.enabled) {
    const util = l.fleet > 0 ? l.out / l.fleet : 1;
    if (util >= fe.leases.tightUtilization && anyUncovered(w)) l.fleet = Math.min(fe.leases.maxFleet, Math.ceil(l.fleet * (1 + fe.leases.growthPerMonth)));
    else if (util < fe.leases.slackUtilization) l.fleet = Math.max(l.out, fe.leases.startFleet, Math.floor(l.fleet * (1 - fe.leases.shrinkPerMonth)));
    l.peakFleet = Math.max(l.peakFleet, l.fleet);
  }
  if (!fe.dealerGrowth.enabled) return;
  const g = fe.dealerGrowth;
  const grow = (left: number, cap: number) => (left < g.lowSupplyShare * cap ? Math.round(g.growthPerMonth * cap) : 0);
  // Tractors haul anything, so any uncovered equipment counts; the starter reserve isn't open to fleets, so it doesn't count as supply left.
  if (anyUncovered(w)) {
    for (const tier of TIERS) {
      const left = w.supply.tractor[tier] - (tier === "workhorse" ? w.starterReserve.workhorse : 0);
      const add = grow(left, w.supplyCap.tractor[tier]);
      w.supply.tractor[tier] += add;
      w.supplyCap.tractor[tier] += add;
      w.capAddedUnits += add;
    }
  }
  for (const eq of TRAILERS) {
    if (!uncovered(w, eq)) continue;
    const left = w.supply.trailer[eq] - (eq === "van" ? w.starterReserve.van : 0);
    const add = grow(left, w.supplyCap.trailer[eq]);
    w.supply.trailer[eq] += add;
    w.supplyCap.trailer[eq] += add;
  }
}

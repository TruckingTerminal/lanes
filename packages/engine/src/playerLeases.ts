/**
 * Player lessors (assets.enabled; the EVE plan, step 4, Jeff 2026-10-30). An owner leases a tractor to
 * another carrier by the week, for a minimum term it sets. The tractor runs under the lessee: its crew,
 * its trailer (a spare from its yard or a rental), its fuel and maintenance, its insurance. The title
 * stays the lessor's: the lessee can't sell, borrow against, rebuild or scrap it, a write-off's payout
 * and the scrap value go to the lessor, and any loan stays the lessor's. The lessor's own trailer stays
 * in the lessor's yard. The free path keeps its NPC lease, so newcomers never depend on a player.
 */
import { dayOf } from "./clock.js";
import { companyAccount } from "./ledger.js";
import { notice } from "./safety.js";
import { fitTrailer, unhook } from "./trailers.js";
import type { Company, LeaseOffer, Truck } from "./types.js";
import { freshPaperwork, staffById, syncTruck, unseatDriver, type World } from "./world.js";
import { tractorOrdersOf, truckValue } from "./dealer.js";
import { feeCeased, feeTruckRefusal } from "./fees.js";
import { truckCap } from "./staking.js";
import { managersBlock } from "./engineLimits.js";
import { chargeSettlement } from "./settlement.js";
import { holdsFd, payCompany } from "./solvency.js";
import { fmtInt } from "./economics.js";
import { loanHoldBlock } from "./finance.js";

export const openLeaseOffers = (w: World): LeaseOffer[] => w.leaseOffers.filter((o) => o.status === "open");

/** Leased out to another carrier (the operator isn't the owner). */
export const leasedOut = (t: Truck): boolean => t.lessorId !== 0 && t.lessorId !== t.companyId;

/**
 * A tractor its company owns. With assets.leasedInNotOwned (the director's ruling 6a of 2026-12-14), a tractor a person's
 * company leases in from another company is not its own; off, or for a bot, any tractor bought outright is.
 */
export function ownsTruck(w: World, t: Truck): boolean {
  if (t.lease !== "owned") return false;
  if (w.cfg.assets.leasedInNotOwned !== true || !leasedOut(t)) return true;
  return w.companies[t.companyId - 1]?.human !== true;
}

/** assets.playerLeases.cashBacked (the director's ruling 2 of 2026-12-14): its bounds bind a person's company. */
const cashBacked = (w: World, c: Company): boolean => w.cfg.assets.playerLeases.cashBacked === true && c.human;

const pct = (share: number) => `${Math.round(share * 10_000) / 100}%`;
/** A sum asked for, rounded up to the whole FD, and a sum held, rounded down: the words never show the two equal when the one falls short. */
const asked = (fd: number) => fmtInt(Math.ceil(fd - 0.005));
const held = (fd: number) => fmtInt(Math.floor(Math.max(0, fd) + 0.005));
const weeksOfRent = (n: number) => (n === 1 ? "a week's rent" : `${["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][n] ?? n} weeks' rent`);

function unseatCrew(w: World, truck: Truck): void {
  if (truck.coDriverId) unseatDriver(w, staffById(w, truck.coDriverId));
  if (truck.driverId) unseatDriver(w, staffById(w, truck.driverId));
}

function moveFleet(w: World, truck: Truck, to: Company): void {
  const from = w.trucksByCompany.get(truck.companyId);
  if (from) {
    const i = from.indexOf(truck);
    if (i >= 0) from.splice(i, 1);
  }
  truck.companyId = to.id;
  w.trucksByCompany.get(to.id)!.push(truck);
  if (truck.moveNotice !== undefined) delete truck.moveNotice; // a posted move is its company's: it goes with the change of fleet
  // dispatcher.backhaulRunEndsOnFleetChange: so does a run of the backhaul rule's loads (Truck.backhaulRun).
  if (truck.backhaulRun !== undefined && w.cfg.dispatcher.backhaulRunEndsOnFleetChange === true) delete truck.backhaulRun;
}

/**
 * assets.playerLeases.cashBacked: the most a week's rent may be for this tractor offered for lease (offerLease refuses over
 * it), maxWeeklyShareOfValue of its value as it is offered, without the trailer it pulls (that stays in the lessor's yard);
 * and that value. The refusal words the cap in whole FD, rounded down.
 */
export function maxLeaseRent(w: World, truck: Truck): { capFd: number; valueFd: number } {
  const valueFd = truckValue(w, { ...truck, trailerId: 0 });
  return { capFd: w.cfg.assets.playerLeases.maxWeeklyShareOfValue * valueFd, valueFd };
}

/** assets.playerLeases.cashBacked: the rent taking this offer needs in hand (takeLease), takeWeeks of its weekly rent. */
export const leaseTakeNeedFd = (w: World, o: LeaseOffer): number => w.cfg.assets.playerLeases.takeWeeks * o.weeklyFd;

/**
 * What is left of a leased-in tractor's minimum term on `today`, at its weekly rent: the whole weeks to the term's last day,
 * rounded up (endPlayerLease charges it on a hand-back inside the term); 0 from that day on.
 */
export function leaseTermLeftFd(truck: Truck, today: number): number {
  return today < truck.leaseMinUntilDay ? Math.ceil((truck.leaseMinUntilDay - today) / 7) * truck.leaseWeekFd : 0;
}

/** Offers an idle owned tractor for lease. It parks off the road; its own trailer waits in the yard. */
export function offerLease(w: World, c: Company, truck: Truck, weeklyFd: number, minWeeks: number): string | null {
  const k = w.cfg.assets.playerLeases;
  if (!w.cfg.assets.enabled) return "no player leases";
  if (truck.companyId !== c.id || truck.lease !== "owned" || leasedOut(truck)) return "not a truck you own";
  if (truck.status !== "idle" && truck.status !== "parked") return "the truck must be idle or parked at a hub";
  if (weeklyFd < k.weeklyFdRange[0] || weeklyFd > k.weeklyFdRange[1]) return `the weekly rent must be between ${k.weeklyFdRange[0]} and ${k.weeklyFdRange[1]} FD`;
  if (!Number.isInteger(minWeeks) || minWeeks < 1 || minWeeks > k.maxMinWeeks) return `the minimum term must be 1 to ${k.maxMinWeeks} weeks`;
  if (cashBacked(w, c)) {
    const { capFd: cap, valueFd: value } = maxLeaseRent(w, truck);
    if (weeklyFd > cap + 0.005) return `The rent for this tractor can be at most ${fmtInt(Math.floor(cap + 0.005))} FD a week: ${pct(k.maxWeeklyShareOfValue)} of its ${fmtInt(value)} FD value.`;
  }
  if (w.listings.some((l) => l.truckId === truck.id && l.status === "open")) return "the truck is for sale";
  if (openLeaseOffers(w).some((o) => o.truckId === truck.id)) return "it's already up for lease";
  const loanHeld = loanHoldBlock(w, c.id, truck); // equipmentFinance.lenderHoldsTruck
  if (loanHeld) return loanHeld;
  unseatCrew(w, truck);
  unhook(w, truck);
  truck.status = "parked";
  w.manualBids.delete(truck.id);
  w.leaseOffers.push({ id: w.leaseOffers.length + 1, truckId: truck.id, lessorId: c.id, weeklyFd, minWeeks, listedDay: dayOf(w.t, w.cfg), status: "open" });
  return null;
}

export function withdrawLeaseOffer(w: World, c: Company, offerId: number): string | null {
  const o = w.leaseOffers[offerId - 1];
  if (!o || o.status !== "open" || o.lessorId !== c.id) return "no such offer";
  o.status = "withdrawn";
  return null;
}

/** Takes a tractor on lease: it joins the lessee's fleet at the hub where it stands, with the lessee's trailer. */
export function takeLease(w: World, lessee: Company, o: LeaseOffer): string | null {
  if (!w.cfg.assets.enabled) return "no player leases";
  if (o.status !== "open") return "that offer is gone";
  // equipmentFinance.lenderHoldsTruck: an offer whose tractor has a loan on it is closed, and the take refused.
  const loanHeld = loanHoldBlock(w, o.lessorId, w.trucks[o.truckId - 1]!);
  if (loanHeld) {
    o.status = "withdrawn";
    return loanHeld;
  }
  if (o.lessorId === lessee.id) return "that's your own truck";
  // token.fees: a lessor stopped or closed for unpaid fees leases nothing out (its open offers are withdrawn at the stop).
  const lessor = w.companies[o.lessorId - 1];
  if (lessor && feeCeased(w, lessor)) return "the owner isn't leasing it out now";
  if (lessee.role !== "carrier") return "only a carrier can run trucks";
  if (lessee.liquidatingSince !== null) return "in liquidation";
  const fleet = w.trucksByCompany.get(lessee.id)!;
  const feeLimit = feeTruckRefusal(w, lessee); // token.fees: the limit before filing (off: none)
  if (feeLimit) return feeLimit;
  const managers = managersBlock(w, lessee, fleet.length + tractorOrdersOf(w, lessee.id).length); // company.engineLimits (off: none)
  if (managers) return managers;
  if (fleet.length + tractorOrdersOf(w, lessee.id).length >= truckCap(w, lessee, false)) return "the company is at its truck limit";
  const truck = w.trucks[o.truckId - 1]!;
  if (truck.companyId !== o.lessorId || truck.status !== "parked") return "that truck isn't available";
  if (cashBacked(w, lessee)) {
    // Nothing moves here: the check makes sure the first bills can be paid, and the weekly bill does the rest.
    const k = w.cfg.assets.playerLeases;
    const need = leaseTakeNeedFd(w, o);
    const holds = holdsFd(w, lessee.id);
    if (holds + 0.005 < need) return `To take this lease, you need ${weeksOfRent(k.takeWeeks)} in hand: ${asked(need)} FD. You have ${held(holds)} FD.`;
  }
  const today = dayOf(w.t, w.cfg);
  moveFleet(w, truck, lessee);
  truck.lessorId = o.lessorId;
  truck.leaseWeekFd = o.weeklyFd;
  truck.leaseMinUntilDay = today + o.minWeeks * 7;
  truck.status = "idle";
  truck.idleRounds = 0;
  truck.idleSinceDay = today;
  truck.idleSinceT = w.t;
  if (truck.sitSinceT !== undefined) delete truck.sitSinceT; // the idle clock starts on its first day in the fleet
  freshPaperwork(truck);
  fitTrailer(w, truck, truck.trailer);
  syncTruck(w, truck);
  o.status = "taken";
  w.metrics.onPlayerLease();
  notice(w, o.lessorId, "fleet", `Truck ${truck.id} went out on lease at ${Math.round(o.weeklyFd)} FD a week for at least ${o.minWeeks} weeks.`, "good", truck.id);
  return null;
}

/**
 * The tractor goes back to its owner where it stands, idle: the lessee's trailer stays with the lessee (in
 * its yard, or back to the lessor if a rental). Handed back inside the minimum term, the lessee owes the
 * rest of it, unless `waive` (a liquidation on either side).
 */
export function endPlayerLease(w: World, truck: Truck, waive = false): string | null {
  if (!leasedOut(truck)) return "not a leased truck";
  if (truck.status !== "idle" && truck.status !== "parked") return "the truck must be idle at a hub";
  const lessee = w.companies[truck.companyId - 1]!;
  const lessor = w.companies[truck.lessorId - 1]!;
  const today = dayOf(w.t, w.cfg);
  if (!waive && today < truck.leaseMinUntilDay) {
    const owed = leaseTermLeftFd(truck, today);
    // assets.playerLeases.cashBacked: a person's company hands a tractor back inside its term only holding the rest of it.
    const holds = cashBacked(w, lessee) ? holdsFd(w, lessee.id) : Infinity;
    if (owed > 0.01 && holds + 0.005 < owed) {
      const day = `day ${truck.leaseMinUntilDay}`;
      return `Handing Truck ${truck.id} back before ${day} costs the rent for the rest of its term, ${asked(owed)} FD, and you have ${held(holds)} FD. You can hand it back for free from ${day}.`;
    }
    if (owed > 0.01) payCompany(w, lessee, lessor.id, owed, `lease:term:${truck.id}`); // insolvency.paysFromHoldings: what the lessee holds, the rest held back
  }
  unseatCrew(w, truck);
  unhook(w, truck);
  w.manualBids.delete(truck.id);
  moveFleet(w, truck, lessor);
  truck.lessorId = 0;
  truck.leaseWeekFd = 0;
  truck.leaseMinUntilDay = 0;
  truck.status = "idle";
  truck.idleRounds = 0;
  truck.idleSinceDay = today;
  truck.idleSinceT = w.t;
  if (truck.sitSinceT !== undefined) delete truck.sitSinceT; // the idle clock starts on its first day in the fleet
  freshPaperwork(truck);
  fitTrailer(w, truck, truck.trailer);
  syncTruck(w, truck);
  notice(w, lessor.id, "fleet", `Truck ${truck.id} came back from its lease.`, "info", truck.id);
  return null;
}

/** Weekly: every lessee pays its lessor the week's rent. */
export function billPlayerLeases(w: World): void {
  if (!w.cfg.assets.enabled) return;
  for (const t of w.trucks) {
    if (!leasedOut(t) || t.status === "retired") continue;
    // insolvency.paysFromHoldings: the lessee pays what it holds and the rest is held back; the lessor's fee is on what it is
    // paid, the rest's when it is released (solvency.ts releaseOwed).
    const paid = payCompany(w, w.companies[t.companyId - 1]!, t.lessorId, t.leaseWeekFd, `lease:week:${t.id}`, { fee: true });
    chargeSettlement(w, t.lessorId, t.companyId, paid, `lease:week:${t.id}`); // token.settlementFee, from the lessor
    w.companies[t.companyId - 1]!.operating.costFd += t.leaseWeekFd;
  }
}

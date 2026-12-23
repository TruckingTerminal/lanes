import { crewed, feeState, type Company, type World } from "@lanes/engine";

/**
 * The first load's lock (Jeff, 2026-11-04: a real tutorial, where no other menu opens until the first load is booked).
 * Read from the world, never saved: a carrier with no bid or booking by hand, no load on a truck and nothing delivered
 * is locked to Truck and Loads; Money, More and everything under them wait. The beats she says meanwhile are
 * copy.ts TUTORIAL, played by ui/Walkthrough.tsx FirstLoad.
 */
export const FIRST_LOAD_TABS: readonly string[] = ["fleet", "loads"];

/**
 * Whether a tab is shut by the first load's lock. Client batch 8a item 47 (the stubborn specialist: More said Staff was
 * locked, "First, a load", while What now?'s HIRE A DRIVER opened it): one answer from every door. Hiring is allowed
 * before the first load, and the one reason to hire then is a truck with no driver; with one, Staff and More (the way
 * to it) open, as Staff's own teaser does ("or a truck without a driver").
 */
export function tabLocked(w: World, c: Company | null, tab: string): boolean {
  if (FIRST_LOAD_TABS.includes(tab) || !firstLoadLocked(w, c)) return false;
  if ((tab === "staff" || tab === "more") && hasDriverlessTruck(w, c!)) return false;
  // token.fees: a company the fee has stopped or closed books nothing until it is paid, so the lock would never lift;
  // Money, where the Fees page is, stays open to it.
  if (tab === "money" && (feeState(w, c!) === "stopped" || feeState(w, c!) === "liquidated")) return false;
  return true;
}
const hasDriverlessTruck = (w: World, c: Company): boolean =>
  (w.trucksByCompany.get(c.id) ?? []).some((t) => !crewed(t) && t.status !== "listed" && t.status !== "parked" && t.status !== "retired");

export function firstLoadLocked(w: World, c: Company | null): boolean {
  if (!c || c.role !== "carrier" || c.liquidatingSince !== null) return false;
  // A company started again after a wind-up isn't a first-timer: its deliveries read from 0 again (solvency.ts restart), but
  // its Money and the rest stay open (page batch P32).
  if (c.firstHandBidDay !== null || c.delivered > 0 || c.bankruptcies > 0) return false;
  return !(w.trucksByCompany.get(c.id) ?? []).some((t) => t.loadId !== null);
}

/**
 * What lifted the first load's lock: a load the company holds (booked, won or delivered), or only a bid by hand still
 * waiting for its round, or neither (the bid lost). The player round of 2026-11-24: Julia said "Yours." the moment a bid went in, before it cleared;
 * "Yours." is for a load booked or won.
 */
export function unlockedBy(w: World, c: Company): "load" | "bid" | "none" {
  if (c.delivered > 0) return "load";
  const trucks = w.trucksByCompany.get(c.id) ?? [];
  if (trucks.some((t) => t.loadId !== null)) return "load";
  return trucks.some((t) => w.manualBids.has(t.id)) ? "bid" : "none";
}

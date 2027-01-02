import type { Company, World } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { truckNumber, truckNosState } from "../../trucknos.js";

/** Whether a truck is in the company's fleet now. */
export function inFleet(w: World, c: Company, id: number): boolean {
  const t = w.trucks[id - 1];
  return !!t && t.companyId === c.id && t.status !== "retired";
}

/**
 * What is said after the name of a truck that isn't in the fleet now. One of the company's own out with another company names
 * it as its lessor for as long as the lease runs; the engine clears that when a truck comes back, is sold, is scrapped or is
 * taken by a lender (playerLeases.ts endPlayerLease, world.ts detachTruck).
 */
export function truckAway(w: World, c: Company, id: number): string | undefined {
  if (inFleet(w, c, id)) return undefined;
  return w.trucks[id - 1]?.lessorId === c.id ? PRO.truckOut : PRO.truckGone;
}

/**
 * A truck of the company's record by the number it has, or had, in the company's own fleet. trucknos.ts truckNumber gives a
 * truck that was sold its number in the buyer's, which a truck the company still has may carry. Numbers are given once in a
 * company and never again, so a departed truck's is no other truck's; one that left before it had a number is said to have
 * none on record, and never goes by the engine's id.
 */
export function truckName(w: World, c: Company, id: number): string {
  const no = inFleet(w, c, id) ? truckNumber(w, w.trucks[id - 1]!) : truckNosState(w).nos?.get(c.id)?.byTruck.get(id);
  return no ? PRO.bidTruck(no) : PRO.truckNoNumber;
}

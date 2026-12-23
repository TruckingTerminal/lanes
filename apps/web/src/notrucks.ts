import { dayOf, feeState, tractorOrdersOf, type Company, type World } from "@lanes/engine";

/**
 * Why a company has no truck to run, for the two screens that are about trucks (Truck and Loads): it is being wound up
 * (and when it starts again, as What now? says it: nextstep.ts), its first truck is ordered and on its way, or it has none.
 * Null while it has a truck. `trucks` is the page's own count (state.ts myTrucks).
 */
export type NoTrucks = { kind: "fees" } | { kind: "wind"; backDay: number; days: number; share: number } | { kind: "coming"; day: number } | { kind: "none" };
export function noTrucksOf(w: World, c: Company, trucks: number): NoTrucks | null {
  if (trucks > 0) return null;
  const today = dayOf(w.t, w.cfg);
  // token.fees: closed for unpaid fees, it starts again only by its comeback (the Fees page), never on a lease by itself.
  if (w.cfg.token?.fees?.enabled && feeState(w, c) === "liquidated") return { kind: "fees" };
  if (c.liquidatingSince !== null) {
    const wait = w.cfg.insolvency.restartAfterDays;
    const backDay = c.liquidatingSince + wait;
    return { kind: "wind", backDay, days: Math.max(0, backDay - today), share: wait > 0 ? Math.max(0, Math.min(1, (today - c.liquidatingSince) / wait)) : 1 };
  }
  const due = tractorOrdersOf(w, c.id).map((o) => o.dueDay);
  return due.length ? { kind: "coming", day: Math.min(...due) } : { kind: "none" };
}

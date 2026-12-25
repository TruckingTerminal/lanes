import type { Company, Truck, World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";
import type { LastSettled, TruckBefore } from "./rolling.js";
import type { LaneEnds } from "./placewords.js";

/**
 * What the page keeps of each delivery, by company (hear.ts notes it as the engine settles the load, in play and in every
 * replay): each load's pay-card Profit, for the month report's best and worst load (ui/MonthReport.tsx) and Finance's
 * average load; the last one's pay line, for the guide's costs step; and each truck as the hour before its delivery left it.
 * Kept per world, beside the books, and with a browser's own copy of it.
 */
export type LoadProfit = { day: number; from: string; to: string; grossFd: number; profitFd: number } & LaneEnds;
const LOADS = new WeakMap<World, Map<number, LoadProfit[]>>();
keepNote("payday", LOADS);

export function noteLoadProfit(w: World, companyId: number, x: LoadProfit): void {
  let m = LOADS.get(w);
  if (!m) LOADS.set(w, (m = new Map()));
  const xs = m.get(companyId) ?? [];
  xs.push(x);
  // Three months of a busy fleet is plenty for the reports on screen.
  if (xs.length > 600) xs.splice(0, xs.length - 600);
  m.set(companyId, xs);
}

/** The loads delivered from `fromDay` up to (not including) `toDay`. */
export function loadsBetween(w: World, companyId: number, fromDay: number, toDay: number): LoadProfit[] {
  return (LOADS.get(w)?.get(companyId) ?? []).filter((x) => x.day >= fromDay && x.day < toDay);
}
/** The company's last `n` deliveries, newest last. */
export const lastLoads = (w: World, companyId: number, n: number): LoadProfit[] => (LOADS.get(w)?.get(companyId) ?? []).slice(-n);

const SETTLED = new WeakMap<World, Map<number, LastSettled>>();
keepNote("payday.settled", SETTLED);
/**
 * Keeps the company's last delivered load as its pay card read it, for the guide's costs step in the first month (the
 * director's ruling on the player round of 2026-11-24, item 8).
 */
export function noteSettled(w: World, c: Company, x: LastSettled): void {
  let m = SETTLED.get(w);
  if (!m) SETTLED.set(w, (m = new Map()));
  m.set(c.id, x);
}
export const lastSettled = (w: World, c: Company): LastSettled | null => SETTLED.get(w)?.get(c.id) ?? null;

const BEFORE = new WeakMap<World, Map<number, TruckBefore>>();
keepNote("payday.before", BEFORE);
/**
 * Once an hour: each person's trucks as the hour left them. The engine clears a trip's empty miles and moves the deposit as
 * it settles the load, so the pay line of a delivery reads them from here.
 */
export function noteTrucksBefore(w: World): void {
  const m = new Map<number, TruckBefore>();
  for (const c of w.companies) if (c.human && c.role === "carrier") for (const t of w.trucksByCompany.get(c.id) ?? []) m.set(t.id, { emptyMi: t.emptyMi, depositFd: t.depositFd ?? 0 });
  if (m.size || BEFORE.has(w)) BEFORE.set(w, m);
}
afterHour(noteTrucksBefore);
/** The truck as the last hour left it; one not seen yet, as it stands with no empty miles. */
export const truckBefore = (w: World, t: Truck): TruckBefore => BEFORE.get(w)?.get(t.id) ?? { emptyMi: 0, depositFd: t.depositFd ?? 0 };

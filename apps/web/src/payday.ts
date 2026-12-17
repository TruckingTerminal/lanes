import type { World } from "@lanes/engine";

/**
 * Each delivery's pay-card Profit by company, as this page saw it (main.tsx, a replay's too), for the month report's best
 * and worst load (ui/MonthReport.tsx). Kept per world, beside the books; a page that reloads mid-month has seen only part
 * of it, which the report checks against the month's own count of loads before naming either.
 */
export type LoadProfit = { day: number; from: string; to: string; profitFd: number };
const LOADS = new WeakMap<World, Map<number, LoadProfit[]>>();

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

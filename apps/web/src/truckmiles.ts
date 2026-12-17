import { dayOf, type Truck, type World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";

/**
 * A truck's miles a week, off its odometer: read once a game day for the trucks of the companies people run. Every world
 * on the page is rebuilt by replaying its log and this hook runs in that replay as in play (books.ts afterHour), so a
 * reload reads the same miles. It only reads: nothing here is written to the world. (A truck's loadedMi and emptyMi are
 * the run under way, not a record.)
 */
interface Reading {
  co: number;
  /** The odometer at the start of each day read, oldest first, at most KEEP_DAYS + 1. */
  days: { day: number; odo: number }[];
}
const KEEP_DAYS = 28;
/** Days a truck must have run with the company before its own miles are used. */
const LEAST_DAYS = 14;
const READ = new WeakMap<World, { day: number; by: Map<number, Reading> }>();
keepNote("truckmiles", READ);

export function readTruckMiles(w: World): void {
  const day = dayOf(w.t, w.cfg);
  let s = READ.get(w);
  if (!s) READ.set(w, (s = { day: -1, by: new Map() }));
  if (s.day === day) return;
  s.day = day;
  for (const c of w.companies) {
    if (!c.human) continue;
    for (const t of w.trucksByCompany.get(c.id) ?? []) {
      if (t.status === "retired") {
        s.by.delete(t.id);
        continue;
      }
      let r = s.by.get(t.id);
      if (!r || r.co !== c.id) s.by.set(t.id, (r = { co: c.id, days: [] }));
      r.days.push({ day, odo: t.odometer });
      if (r.days.length > KEEP_DAYS + 1) r.days.shift();
    }
  }
}
afterHour(readTruckMiles);

/** The truck's miles a week over the last four weeks, or since the company had it; null before it has run two weeks. */
export function milesAWeek(w: World, t: Truck): number | null {
  const r = READ.get(w)?.by.get(t.id);
  const first = r?.days[0];
  if (!r || r.co !== t.companyId || !first) return null;
  const days = (w.t - first.day * w.cfg.time.gameMinutesPerDay) / w.cfg.time.gameMinutesPerDay;
  const mi = t.odometer - first.odo;
  return days >= LEAST_DAYS && mi > 0 ? (mi * 7) / days : null;
}

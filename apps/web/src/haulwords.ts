import { backhaulReading, dispatcherFloorBasis, loadCash, loadHaul, type BackhaulMark, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { HAUL } from "./copy-haul.js";
import { fdFull, hoursLabel, profitSigned } from "./format.js";
import type { HelpKey } from "./helplines.js";
import { truckNumber } from "./trucknos.js";

/**
 * Page batch P90: what the screens say of headhauls and backhauls (standingOrders.ts loadHaul), of the floor a truck's
 * dispatcher prices on (dispatcher.limits.cashFloor: dispatcherFloorBasis, loadCash, backhaulReading) and of the backhaul
 * rule (dispatcher.backhaul: the mark a load the rule takes carries, BackhaulMark). Every figure is an engine getter's;
 * the page only words it. Each line is drawn only with its switch on for the world.
 */

/** The dispatcher's limits for the world (limitsui.ts limitsShown, read here without that module). */
const limitsOn = (w: World): boolean => w.cfg.dispatcher.limits.enabled;

/** dispatcher.limits.cashFloor on for the world, with the limits: the floor's basis is said. */
export const cashFloorShown = (w: World): boolean => limitsOn(w) && w.cfg.dispatcher.limits.cashFloor?.enabled === true;

/** dispatcher.backhaul on for the world, with the limits: the floor order's tick is the rule's, and its loads are said. */
export const backhaulShown = (w: World): boolean => limitsOn(w) && w.cfg.dispatcher.backhaul?.enabled === true;

/** A load's mark: "backhaul", "headhaul", or null for neither (loadHaul). */
export function haulOf(w: World, l: Pick<Load, "origin" | "dest" | "equipment">): "backhaul" | "headhaul" | null {
  const h = loadHaul(w, l);
  return h === "neither" ? null : h;
}

/** The help line's key for a mark. */
export const haulHelp = (h: "backhaul" | "headhaul"): HelpKey => (h === "backhaul" ? "load.backhaul" : "load.headhaul");

/** Days of waiting as people say them, to the nearest half day: "about half a day", "about 2 days". */
export function daysSaid(days: number): string {
  const halves = Math.max(1, Math.round(days * 2));
  return HAUL.days(Math.floor(halves / 2), halves % 2 === 1);
}

/** The hours a truck waits before the cash basis, as said: "a day", "2 days", "18 h". */
export const afterSaid = (h: number): string => (h === 24 ? "a day" : h > 0 && h % 24 === 0 ? `${h / 24} days` : `${h} h`);

/** "Truck 3" where the company runs more than one truck, else null (the line then says "Your truck"). */
function truckName(w: World, c: Company, t: Truck): string | null {
  const n = (w.trucksByCompany.get(c.id) ?? []).filter((x) => x.status !== "retired").length;
  return n > 1 ? `Truck ${truckNumber(w, t)}` : null;
}

/**
 * The Dispatcher's desk, beside the floor: which break-even the truck's dispatcher prices on and why
 * (dispatcherFloorBasis). Null with dispatcher.limits.cashFloor off, and where the basis reads "off".
 */
export function basisLine(w: World, c: Company, t: Truck): string | null {
  if (!cashFloorShown(w)) return null;
  const b = dispatcherFloorBasis(w, c, t);
  const name = truckName(w, c, t);
  switch (b.why) {
    case "off":
      return null;
    case "waiting":
      return HAUL.basisWaiting(name, afterSaid(b.afterHours), hoursLabel(Math.floor(b.hours)));
    case "sat":
      return HAUL.basisSat(name, hoursLabel(Math.floor(b.hours)));
    case "hired":
      return HAUL.basisHired(name);
    case "payLeaves":
      return HAUL.basisPayLeaves(name);
    case "noDriver":
      return HAUL.basisNoDriver(name);
  }
}

/**
 * A load the dispatcher would take at `rate` with the truck on the cash basis (dispatcherFloorBasis "cash"), under the
 * card's break-even (backhaulReading's): how far under, and what it adds to cash (loadCash). Null with the switch off, the
 * truck on the card's break-even, or a rate at or over it.
 */
export function cashTakeLine(w: World, c: Company, t: Truck, l: Load, rate: number, dhMi?: number): string | null {
  if (!cashFloorShown(w) || dispatcherFloorBasis(w, c, t).basis !== "cash") return null;
  const r = backhaulReading(w, t, l, rate);
  if (!r || rate > r.breakEven - 0.005) return null;
  const adds = loadCash(w, t, l, rate, dhMi).addsFd;
  return HAUL.cashTake((r.breakEven - rate).toFixed(2), profitSigned(adds));
}

/**
 * A load the backhaul rule takes at `rate`, from its mark: where it still adds cash, how far under break-even, what it adds,
 * the waiting saved and the empty run it beats; where it takes cash, what it takes against the empty run, and the waiting
 * saved. `did`: the dispatcher's log's past-tense words. Null with dispatcher.backhaul off.
 */
export function backhaulLine(w: World, m: BackhaulMark, rate: number, did = false): string | null {
  if (!backhaulShown(w)) return null;
  const saved = daysSaid(m.savedDays);
  const run = fdFull(Math.round(m.emptyRunFd));
  if (Math.round(m.cashFd) >= 0) {
    const under = Math.max(0, m.breakEven - rate).toFixed(2);
    return did ? HAUL.didAdds(under, profitSigned(m.cashFd), saved, run) : HAUL.takeAdds(under, profitSigned(m.cashFd), saved, run);
  }
  const takes = fdFull(Math.round(-m.cashFd));
  return did ? HAUL.didCosts(takes, run, saved) : HAUL.takeCosts(takes, run, saved);
}

/**
 * The line beside a load the dispatcher will take for a truck, by the rule or on the cash basis (the rule's line first);
 * null where neither applies.
 */
export function takeLine(w: World, c: Company, t: Truck, l: Load, rate: number, mark: BackhaulMark | undefined, dhMi?: number): string | null {
  return (mark ? backhaulLine(w, mark, rate) : null) ?? cashTakeLine(w, c, t, l, rate, dhMi);
}

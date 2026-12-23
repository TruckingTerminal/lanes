import { backhaulReading, desperation, dispatcherFloorBasis, loadCash, loadHaul, truckFloor, type BackhaulMark, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { leaseHold } from "./board.js";
import { HAUL } from "./copy-haul.js";
import { PENDING } from "./copy-pending.js";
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

/** Page batch P91: a rate a mile to the cent, as the lines show it: "0.70", "0.00". */
const cents = (x: number): string => x.toFixed(2);

/** Page batch P91: whether `a` is under `b` as the lines show rates, to the cent. */
export const shownUnder = (a: number, b: number): boolean => Number(cents(a)) < Number(cents(b));

/**
 * Page batch P91: where a rate stands against the card's break-even `be`, for the rule's line: under it by a figure, at it
 * (a figure that rounds to 0.00), or over it (`did`, the log's tense), saying "but not your floor" where the rate shows
 * under `floor`, the truck's own floor for the load (the mark's ordinary floor), or where none is given. `under`: the rate
 * is under break-even by a figure that shows.
 */
export function beWhere(be: number, rate: number, did: boolean, floor?: number): { words: string; under: boolean } {
  const gap = Number(cents(be - rate));
  if (gap > 0) return { words: HAUL.beUnder(cents(gap)), under: true };
  return { words: gap === 0 ? HAUL.beAt : HAUL.beOver(did, floor === undefined || shownUnder(rate, floor)), under: false };
}

/**
 * Page batch P91: what the lease holds toward the owner's own truck of a load's pay at `rate` (board.ts leaseHold, the
 * reader the load sheet's cash line and the Next load card's held line take off, there at Book now), in whole FD; 0 for a
 * truck whose lease holds nothing.
 */
export const heldAt = (w: World, t: Truck, l: Pick<Load, "miles">, rate: number): number => Math.round(leaseHold(w, t, rate * l.miles));

/**
 * Page batch P91: the clause after a load's cash figure (`cashFd`) where the lease holds part of its pay toward the owner's
 * own truck (`held`, heldAt): the held figure and what that leaves for the account; "part" where the page holds no figure
 * for it (a log entry); "" where nothing is held.
 */
export function heldClause(cashFd: number, held: number | "part" | null): string {
  if (held === "part") return HAUL.heldPart;
  if (held === null || held < 1) return "";
  return HAUL.heldFig(fdFull(held), profitSigned(Math.round(cashFd) - held));
}

/**
 * A load the dispatcher would take at `rate` with the truck on the cash basis (dispatcherFloorBasis "cash"), under the
 * card's break-even (backhaulReading's): how far under, and what it adds to cash (loadCash), with what the lease holds of
 * its pay toward the owner's own truck (heldAt) where it holds some, unless `noHeld` (a line before it said it). Null with
 * the switch off, the truck on the card's break-even, or a rate that does not show under it.
 */
export function cashTakeLine(w: World, c: Company, t: Truck, l: Load, rate: number, dhMi?: number, noHeld = false): string | null {
  if (!cashFloorShown(w) || dispatcherFloorBasis(w, c, t).basis !== "cash") return null;
  const r = backhaulReading(w, t, l, rate);
  if (!r) return null;
  const at = beWhere(r.breakEven, rate, false);
  if (!at.under) return null;
  const adds = loadCash(w, t, l, rate, dhMi).addsFd;
  return HAUL.cashTake(cents(r.breakEven - rate), profitSigned(adds), noHeld ? "" : heldClause(adds, heldAt(w, t, l, rate)));
}

/**
 * A load the backhaul rule takes at `rate`, from its mark: where it still adds cash, where the rate stands against break-even
 * (beWhere: under by a figure, at it, or over it but under the owner's floor), what it adds, the waiting saved and the empty
 * run it beats; where it takes cash, what it takes against the empty run, and the waiting saved. `did`: the dispatcher's
 * log's past-tense words. `held`: what the lease holds of the load's pay toward the owner's own truck (heldAt), or "part"
 * where the page has no figure for it (heldClause). Null with dispatcher.backhaul off.
 */
export function backhaulLine(w: World, m: BackhaulMark, rate: number, did = false, held: number | "part" | null = null): string | null {
  if (!backhaulShown(w)) return null;
  const saved = daysSaid(m.savedDays);
  const run = fdFull(Math.round(m.emptyRunFd));
  const kept = heldClause(m.cashFd, held);
  if (Math.round(m.cashFd) >= 0) {
    const at = beWhere(m.breakEven, rate, did, m.ordinary);
    return did ? HAUL.didAdds(at.words, profitSigned(m.cashFd), saved, run, kept) : HAUL.takeAdds(at.words, profitSigned(m.cashFd), saved, run, kept, at.under);
  }
  const takes = fdFull(Math.round(-m.cashFd));
  return did ? HAUL.didCosts(takes, run, saved, kept) : HAUL.takeCosts(takes, run, saved, kept);
}

/**
 * The line beside a load the dispatcher will take for a truck, by the rule or on the cash basis (the rule's line first);
 * null where neither applies. Page batch P91: with what the lease holds of the load's pay toward the owner's own truck at
 * `rate` (heldAt), unless `noHeld` (a line before it said it).
 */
export function takeLine(w: World, c: Company, t: Truck, l: Load, rate: number, mark: BackhaulMark | undefined, dhMi?: number, noHeld = false): string | null {
  return (mark ? backhaulLine(w, mark, rate, false, noHeld ? null : heldAt(w, t, l, rate)) : null) ?? cashTakeLine(w, c, t, l, rate, dhMi, noHeld);
}

/**
 * Page batch P91: what took a truck's floor `floor` for a load under the card's break-even `be` (a floor under break-even),
 * in the words beside it: the backhaul rule where its least is what the reading took (backhaulReading: a bound other than
 * the ordinary floor, and the floor under the ordinary one); the cash basis where the truck is on it (dispatcherFloorBasis "cash") and the floor is
 * under the one the card's break-even gives with the owner's own cheap way out (truckFloor at the truck's desperation, which
 * reads neither the cash basis nor the rule); else the cheap way out's own words (PENDING.floorUnderBreakEven).
 */
export function underCause(w: World, c: Company, t: Truck, l: Load, floor: number, be: number): string {
  if (backhaulShown(w)) {
    const r = backhaulReading(w, t, l);
    if (r && r.bound !== "ordinary" && shownUnder(floor, r.ordinary)) return HAUL.underRule;
  }
  if (cashFloorShown(w) && dispatcherFloorBasis(w, c, t).basis === "cash" && shownUnder(floor, truckFloor(w, c, t, l, be, desperation(w, c, t)))) return HAUL.underCash;
  return PENDING.floorUnderBreakEven;
}

/**
 * Page batch P91: under the desk's line on what sets a bid where loads clear under the floor (PENDING.bidFloorLine, "It never
 * bids under your floor"), its one exception with dispatcher.backhaul on and the floor order's cheap way out ticked
 * (`ticked`, as the form shows it); null otherwise.
 */
export const bidFloorRule = (w: World, ticked: boolean): string | null => (backhaulShown(w) && ticked ? HAUL.bidFloorRule : null);

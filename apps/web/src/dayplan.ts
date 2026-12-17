import { crewed, daysOffHold, placeLegMiles, Run, type Company, type Truck, type World } from "@lanes/engine";
import { PLAN } from "./copy-cockpit.js";
import { restsAhead } from "./rolling.js";
import { boardable, daysOffClock, whenAt } from "./windowsui.js";

/**
 * The Trucks tab's plan: each truck's next three days, read from the world without changing it. The job in hand and the
 * load booked after it are the engine's own clock (windows.ts Run, as usualFreeOf and canMake run it: the usual dwells,
 * the docks' hours, the legal hours), so a block ends where the board's "free at" says the truck is free. The nights off
 * are rolling.ts restsAhead's, and the days off at home windowsui.ts daysOffClock's.
 */

/** The plan's span, in hours from now. */
export const PLAN_HOURS = 72;

export type BlockKind = "load" | "next" | "empty" | "shop" | "stop";

export interface PlanBlock {
  kind: BlockKind;
  /** Game minutes it starts and ends. */
  a: number;
  b: number;
  /** The place it ends at. */
  place: number;
  loadId?: number;
  /** A load's empty run to its pickup ends here (the minute it reaches the shipper), when it has one. */
  pickupT?: number;
  /** The minute loading starts, after any wait for the load to be ready and the dock to open. */
  loadT?: number;
  /** Waits at a dock an hour or longer: for the load, the shipper's hours, the receiver's hours or slot. */
  waits?: [number, number][];
}

/** A wait worth drawing: an hour or more. */
const WAIT_MIN = 60;
const waitsOf = (...ws: [number, number][]): [number, number][] => ws.filter(([a, b]) => b - a >= WAIT_MIN);

export interface PlanRow {
  truckId: number;
  /** What keeps the truck off the plan altogether, or null. */
  off: "parked" | "listed" | "noDriver" | null;
  blocks: PlanBlock[];
  /** Nights off and restarts, and days off at home. */
  rests: [number, number][];
  home: [number, number] | null;
  /** When and where the truck comes free after its last block (the gap to fill). */
  free: { t: number; place: number };
  /** The gap can take a load now (windowsui.ts boardable: idle, or busy with no load booked ahead). */
  fillable: boolean;
}

/** The plan of one truck from now. */
export function truckPlan(w: World, c: Company, t: Truck): PlanRow {
  const base = { truckId: t.id, blocks: [] as PlanBlock[], rests: [] as [number, number][], home: null, free: { t: w.t, place: t.place }, fillable: false };
  if (t.status === "parked" || t.status === "retired") return { ...base, off: "parked" };
  if (t.status === "listed") return { ...base, off: "listed" };
  const blocks: PlanBlock[] = [];
  // The usual run of the job in hand (windows.ts freeFrom's order, the usual dwells: usualFreeOf).
  const r = Run.start(w, t, undefined, true);
  if (t.status === "repair") {
    const a = r.t;
    r.until(Math.max(r.t, t.repairUntilT ?? r.t));
    if (r.t > a) blocks.push({ kind: "shop", a, b: r.t, place: t.place });
  }
  if (t.breakdownMin > 0) {
    const a = r.t;
    r.stop(t.breakdownMin + (t.pauseMin ?? 0));
    blocks.push({ kind: "stop", a, b: r.t, place: t.place });
  } else r.stop(t.pauseMin ?? 0);
  let place = t.place;
  const cur = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  if (t.status === "repositioning") {
    const a = r.t;
    r.legLeft(t);
    place = t.targetPlace;
    blocks.push({ kind: "empty", a, b: r.t, place });
  } else if (cur) {
    const a = r.t;
    let pickupT: number | undefined;
    let loadT: number | undefined;
    let waits: [number, number][] = [];
    if (t.status === "toPickup") {
      r.legLeft(t);
      pickupT = r.t;
      const h = r.haul(cur);
      loadT = h.loadT;
      waits = waitsOf([pickupT, h.loadT], [h.arrive, h.unloadT]);
    } else if (t.status === "loading") {
      r.stop(t.dwellMin);
      r.drive(cur.routeHours * 60, cur.miles);
      const arrive = r.t;
      waits = waitsOf([arrive, r.receive(cur)]);
    } else if (t.status === "loaded") {
      r.legLeft(t);
      const arrive = r.t;
      waits = waitsOf([arrive, r.receive(cur)]);
    } else if (t.status === "unloading") {
      r.stop(t.dwellMin);
    }
    place = cur.destPlace;
    blocks.push({ kind: "load", a, b: r.t, place, loadId: cur.id, ...(pickupT !== undefined && pickupT > a ? { pickupT } : {}), ...(loadT !== undefined ? { loadT } : {}), ...(waits.length ? { waits } : {}) });
  }
  // labor.dueHomePlan: a booking now waits for the days off (windows.ts freeFrom).
  const held = w.cfg.labor.dueHomePlan?.enabled === true ? daysOffHold(w, t) : null;
  if (held !== null && held > r.t) r.until(held);
  const freeT = r.t;
  const freePlace = place;
  // The load booked after it, as canMake plans it from the free time and place.
  const nx = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  let loadT: number | null = null;
  if (nx) {
    const a = r.t;
    if (place !== nx.originPlace) r.leg(place, nx.originPlace);
    const pickupT = r.t;
    const h = r.haul(nx);
    loadT = h.loadT;
    place = nx.destPlace;
    const waits = waitsOf([pickupT, h.loadT], [h.arrive, h.unloadT]);
    blocks.push({ kind: "next", a, b: r.t, place, loadId: nx.id, ...(pickupT > a ? { pickupT } : {}), loadT: h.loadT, ...(waits.length ? { waits } : {}) });
  }
  const rests = crewed(t) ? restsAhead(w, t, c, nx && loadT !== null ? { freeT, emptyMi: freePlace === nx.originPlace ? 0 : placeLegMiles(w, freePlace, nx.originPlace), loadT, miles: nx.miles } : undefined) : [];
  const k = daysOffClock(w, c, t);
  const home: [number, number] | null = k ? [Math.max(w.t, k.startT), k.endT] : held !== null && held > w.t ? [w.t, held] : null;
  return {
    truckId: t.id,
    off: crewed(t) ? null : "noDriver",
    blocks,
    rests,
    home,
    free: { t: r.t, place },
    fillable: crewed(t) && boardable(w, t),
  };
}

/** A minute's place on the plan, 0 at now and 1 at its end (clamped). */
export function planX(w: World, t: number): number {
  return Math.max(0, Math.min(1, (t - w.t) / (PLAN_HOURS * 60)));
}

/** The midnights inside the plan, for its day lines and labels. */
export function planMidnights(w: World): number[] {
  const D = w.cfg.time.gameMinutesPerDay;
  const out: number[] = [];
  for (let m = (Math.floor(w.t / D) + 1) * D; m < w.t + PLAN_HOURS * 60; m += D) out.push(m);
  return out;
}


/** What a block is, in one line (the line under the plan when it is tapped). */
export function blockLine(w: World, b: PlanBlock): string {
  const place = (p: number) => w.net.places[p]!.name;
  const l = b.loadId !== undefined ? w.loads.get(b.loadId) : undefined;
  if (b.kind === "next" && l) return PLAN.nextLine(place(l.originPlace), place(l.destPlace), whenAt(w, b.loadT ?? b.pickupT ?? b.a), whenAt(w, b.b));
  if (b.kind === "load" && l) return PLAN.loadLine(place(l.originPlace), place(l.destPlace), whenAt(w, b.b));
  if (b.kind === "empty") return PLAN.emptyLine(place(b.place), whenAt(w, b.b));
  if (b.kind === "shop") return PLAN.shopLine(whenAt(w, b.b));
  return PLAN.stopLine(whenAt(w, b.b));
}

/** The gap after a truck's last block: where and when it comes free, and whether a load can fill it now. */
export function gapLine(w: World, row: PlanRow): string {
  const at = w.net.places[row.free.place]!.name;
  const when = row.free.t > w.t ? whenAt(w, row.free.t) : null;
  return row.fillable ? PLAN.gapLine(at, when) : PLAN.gapTaken(at, when ?? PLAN.nowWord);
}

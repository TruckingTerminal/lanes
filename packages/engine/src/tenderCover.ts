/**
 * What shippers look at before they tender a load to a person's brokerage (config brokerage.tenderReach), and what a
 * brokered load that falls off costs its broker (brokerRisk.fallOffShare, and brokerage.fallOffByCity on it). Each switch
 * is off by default. freight.ts tenderToBroker asks mayTender for each brokerage; board.ts giveUp asks fallOffShareOf.
 */
import type { Equipment } from "@lanes/config";
import { vettingBlock } from "./fraud.js";
import type { Company, Load, Truck, VettingTier } from "./types.js";
import { cityOutcomes } from "./windows.js";
import { crewed, placeMiles, type World } from "./world.js";

const isPersons = (b: Company | undefined): b is Company => b !== undefined && b.human && b.role === "broker";

// --- Which tenders reach a brokerage ------------------------------------------------------------

/**
 * Whether a shipper may tender this load to the brokerage now (brokerage.tenderReach). Always with the switch off, and for
 * the game's own brokers: they have a rule of their own, the cover rule on what they lose at a hub (windows.ts brokerUncovered).
 */
export function mayTender(w: World, b: Company, load: Load): boolean {
  if (w.cfg.brokerage.tenderReach?.enabled !== true || !isPersons(b)) return true;
  return inReach(w, b.vetting, load);
}

/** brokerage.tenderReach, read once a game minute, so once a round, for each pickup, trailer and vetting: the trucks near that may take a load. */
interface Near {
  t: number;
  /** Where each trailer's trucks stand or come free, with whose they are. */
  trucks: Map<Equipment, { place: number; carriers: Company[] }[]>;
  counts: Map<string, number>;
}
const nearOf = new WeakMap<World, Near>();

/**
 * Where a truck comes free: the receiver of the load booked ahead for it, else of the load it is on (one it is still on its
 * way to pick up too: it leaves that pickup loaded), else where its empty run ends, else where it stands.
 */
export function comesFreeAt(w: World, truck: Truck): number {
  const load = (truck.nextLoadId !== undefined ? w.loads.get(truck.nextLoadId) : undefined) ?? (truck.loadId !== null ? w.loads.get(truck.loadId) : undefined);
  if (load) return load.destPlace;
  return truck.status === "repositioning" ? truck.targetPlace : truck.place;
}

function near(w: World): Near {
  const was = nearOf.get(w);
  if (was && was.t === w.t) return was;
  const by = new Map<Equipment, Map<number, Company[]>>();
  for (const t of w.trucks) {
    if (t.status === "parked" || t.status === "listed" || t.status === "retired" || !crewed(t)) continue;
    const c = w.companies[t.companyId - 1];
    if (!c || c.role !== "carrier" || c.authority.status !== "active" || c.liquidatingSince !== null) continue;
    const place = comesFreeAt(w, t);
    let places = by.get(t.trailer);
    if (!places) by.set(t.trailer, (places = new Map()));
    const at = places.get(place);
    if (at) at.push(c);
    else places.set(place, [c]);
  }
  const trucks = new Map([...by].map(([eq, places]) => [eq, [...places].map(([place, carriers]) => ({ place, carriers }))] as const));
  const next: Near = { t: w.t, trucks, counts: new Map() };
  nearOf.set(w, next);
  return next;
}

/** The trucks of the load's trailer that stand, or come free, within brokerage.tenderReach.miles of its pickup and that this vetting lets take it. */
export function trucksInReach(w: World, vet: VettingTier, load: Load): number {
  const x = near(w);
  const key = `${load.originPlace}:${load.equipment}:${vet}`;
  const known = x.counts.get(key);
  if (known !== undefined) return known;
  const { miles } = w.cfg.brokerage.tenderReach!;
  let n = 0;
  for (const { place, carriers } of x.trucks.get(load.equipment) ?? []) {
    if (placeMiles(w, place, load.originPlace) > miles) continue;
    for (const c of carriers) if (vettingBlock(w, c, { vet } as Load) === null) n++;
  }
  x.counts.set(key, n);
  return n;
}

function inReach(w: World, vet: VettingTier, load: Load): boolean {
  const { miles, loadsPerTruck } = w.cfg.brokerage.tenderReach!;
  // A hot load's vetting is standard at the least (freight.ts finish).
  const trucks = trucksInReach(w, load.hot > 0 ? (Math.max(1, vet) as VettingTier) : vet, load);
  if (trucks === 0) return false;
  const room = trucks * loadsPerTruck;
  let open = 0;
  for (const l of w.loads.values()) {
    if (l.brokerId === null || l.status !== "open" || l.equipment !== load.equipment || !isPersons(w.companies[l.brokerId - 1])) continue;
    if (placeMiles(w, l.originPlace, load.originPlace) <= miles && ++open >= room) return false;
  }
  return true;
}

// --- What a lost load costs ---------------------------------------------------------------------

/**
 * brokerage.fallOffByCity: the part of a city's freight that carriers hauled, 0 to 1. Of the shippers' own loads there whose
 * outcome is known over the trailing week (windows.ts cityOutcomes: a truck left with it, or it was lost unbooked at its
 * pickup's close; one still waiting is neither), the part hauled, with `leanLoads` hauled ones added: 1 where none is known.
 */
export function cityHauled(w: World, hub: number): number {
  const lean = w.cfg.brokerage.fallOffByCity?.leanLoads ?? 0;
  const { hauled, lost } = cityOutcomes(w, hub);
  return lost > 0 ? (hauled + lean) / (hauled + lost + lean) : 1;
}

/**
 * The fall-off charge as a share of what the shipper would have paid: brokerRisk.fallOffShare, and with
 * brokerage.fallOffByCity on, that times the part of the pickup city's freight carriers hauled, never under `floorShare`.
 * One rule for every broker, a person's and the game's own. A load booked and not picked up (`noShow`) gives the whole
 * charge: a carrier had taken it, so what the city's carriers leave says nothing of it. Reads only.
 */
export function fallOffShareOf(w: World, load: Load, noShow = load.status !== "open"): number {
  const whole = w.cfg.brokerRisk.fallOffShare;
  const k = w.cfg.brokerage.fallOffByCity;
  if (k?.enabled !== true || noShow) return whole;
  return Math.min(whole, Math.max(k.floorShare, whole * cityHauled(w, load.origin)));
}

/** What a brokered load would cost its broker if it fell off now, in FD: an open one as lost at its pickup's close, a booked one as a no-show. Reads only. */
export function fallOffFdNow(w: World, load: Load): number {
  return fallOffShareOf(w, load) * tenderedRate(load) * load.miles;
}

/** What the load's shipper pays per mile as it was tendered: shipperRate, before any raise of brokerage.tenderWalk (Load.tenderedAt). */
export const tenderedRate = (load: Load): number => load.tenderedAt ?? load.shipperRate;

import type { Company, Truck, World } from "@lanes/engine";
import { businessesAt, businessPriceFd, companyAccount, itemPriceFd, salesTaxOn, trailerCap, yardTrucks, type BusinessKind, type HubBusinessKind } from "@lanes/engine";
import { itemSaving } from "./confirmspecs.js";

/**
 * The yard's next step and the upgrades, worked out once for the Business screen, the yard fold on the Truck tab and
 * Money's goal, so the card, its Confirm and the goal read one figure: the engine's own charge (items.ts buyItem): the
 * catalogue price at today's index, the sales tax on it, and the bond still due (a large yard counts the small one's).
 */
export type YardItem = "yardSmall" | "yardLarge" | "trailerSpace";
export interface YardStep {
  item: YardItem;
  priceFd: number;
  taxFd: number;
  /** Bond still to put in now; for a large yard, the large bond less what the small one already holds. */
  bondFd: number;
  /** All of it: what leaves cash. */
  totalFd: number;
  /** The bond the company holds once it's bought, all of it returned when the yard is sold. */
  bondHeldFd: number;
  /** Trucks the company may run before and after; null for trailer space. */
  trucks: [number, number] | null;
  /** Trailers of its own it may keep before and after (assets on), else null. */
  trailers: [number, number] | null;
  cashFd: number;
  /** What's missing, 0 when it can be bought. */
  shortFd: number;
}

const cashOf = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));

/** One yard purchase as the engine charges it, or null when it isn't on offer to this company. */
export function yardOption(w: World, c: Company, item: YardItem): YardStep | null {
  const cat = w.cfg.token.catalogue;
  if (!cat.enabled) return null;
  const a = w.cfg.assets;
  if (item === "yardSmall" && c.yard !== "none") return null;
  if (item === "yardLarge" && c.yard === "large") return null;
  if (item === "trailerSpace" && (!a.enabled || c.yard === "none" || (c.trailerSpaces + 1) * a.yard.spacePerPurchase > a.yard.maxExtraSpace)) return null;
  const priceFd = itemPriceFd(w, item);
  const taxFd = salesTaxOn(w, priceFd);
  const spec = cat.items[item];
  const bond = "bondFd" in spec ? spec.bondFd : 0;
  const bondFd = Math.max(0, bond - (item === "yardLarge" ? c.yardBondFd : 0));
  const totalFd = priceFd + taxFd + bondFd;
  const cashFd = cashOf(w, c);
  const capNow = a.enabled ? trailerCap(w, c) : null;
  const size = item === "yardSmall" ? "small" : item === "yardLarge" ? "large" : c.yard;
  const capAfter = capNow === null ? null : item === "trailerSpace" ? capNow + a.yard.spacePerPurchase : a.yard[size].trailers + c.trailerSpaces * a.yard.spacePerPurchase;
  return {
    item,
    priceFd,
    taxFd,
    bondFd,
    totalFd,
    bondHeldFd: c.yardBondFd + bondFd,
    trucks: item === "trailerSpace" ? null : [yardTrucks(w, c), cat.items[item as "yardSmall" | "yardLarge"].trucks],
    trailers: capNow === null || capAfter === null ? null : [capNow, capAfter],
    cashFd,
    shortFd: Math.max(0, totalFd - cashFd),
  };
}

/** The next yard step: the small yard, then the large one, then more trailer space; null at the end of the road. */
export function yardStep(w: World, c: Company): YardStep | null {
  return yardOption(w, c, c.yard === "none" ? "yardSmall" : c.yard === "small" ? "yardLarge" : "trailerSpace");
}

/** Every yard purchase open to the company now, the next step first. */
export function yardOptions(w: World, c: Company): YardStep[] {
  return (["yardSmall", "yardLarge", "trailerSpace"] as const).map((i) => yardOption(w, c, i)).filter((x): x is YardStep => x !== null);
}

export type Mod = "apu" | "aero" | "tires" | "sleeper";
export const MODS: readonly Mod[] = ["aero", "tires", "apu", "sleeper"];
export interface ModRow {
  mod: Mod;
  /** What leaves cash: the price at today's index and the sales tax on it. */
  priceFd: number;
  /** The page's saving a week at this truck's miles (confirmspecs.ts itemSaving), the same figure its Confirm reads. */
  perWeekFd: number;
  /** Weeks to pay for itself at that saving, rounded up; null when it saves nothing measurable. */
  weeks: number | null;
  /** Whether the miles are the truck's own (two weeks run) or a usual truck's until then. */
  ownRecord: boolean;
  /** The miles a week the saving is worked at. */
  perWeekMi: number;
  fitted: boolean;
}

/** A truck's four upgrades, quickest to pay back first, fitted ones last. */
export function modRows(w: World, c: Company, t: Truck): ModRow[] {
  return MODS.map((mod) => {
    const list = itemPriceFd(w, mod);
    const priceFd = list + salesTaxOn(w, list);
    const s = itemSaving(w, c, mod, t);
    return { mod, priceFd, perWeekFd: s.perWeekFd, weeks: s.perWeekFd > 0.5 ? Math.ceil(priceFd / s.perWeekFd) : null, ownRecord: s.ownRecord, perWeekMi: s.perWeekMi, fitted: !!t.mods[mod] };
  }).sort((a, b) => Number(a.fitted) - Number(b.fitted) || (a.weeks ?? 1e9) - (b.weeks ?? 1e9));
}

/** What a business costs to open now: its price at today's index, the sales tax on it, and the bond (businesses.ts pay). */
export function businessCost(w: World, kind: BusinessKind, priceFd: number = businessPriceFd(w, kind as HubBusinessKind)): { priceFd: number; taxFd: number; bondFd: number; totalFd: number } {
  const taxFd = salesTaxOn(w, priceFd);
  const bondFd = w.cfg.businesses.kinds[kind].bondFd;
  return { priceFd, taxFd, bondFd, totalFd: priceFd + taxFd + bondFd };
}

/** At one hub: how many of a kind stand there, how many are a person's, and whether there is room for one more. */
export function businessCount(w: World, hub: number, kind: HubBusinessKind, human: (c: Company) => boolean, me: number): { n: number; people: number; yours: number; room: number } {
  const here = businessesAt(w, hub, kind);
  const yours = here.filter((b) => b.ownerId === me).length;
  // Other people's: the owners that are players, the company itself counted apart.
  const people = here.filter((b) => {
    const o = w.companies[b.ownerId - 1];
    return o && b.ownerId !== me ? human(o) : false;
  }).length;
  return { n: here.length, people, yours, room: Math.max(0, w.cfg.businesses.kinds[kind].perHub - here.length) };
}

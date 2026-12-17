/**
 * The tax on new trucks and trailers (costs.newEquipmentTax; Jeff, 2026-12-17), as the federal excise tax on new heavy
 * trucks and trailers is charged at the first retail sale: `pct` of the price before tax, on a new tractor and on a new
 * trailer, each part of a rig on its own, on top of the sales tax. A sink, paid at the purchase, in cash or, `financed`,
 * in the purchase loan (purchaseLoans.ts financedBase), for every company.
 *
 * Two ways not to owe it:
 * - `firstNewFree`: a company's first new tractor, with the trailer bought in the same order. Once per person (kept through
 *   a wind-up and a restart, the same company id; a person's carrier and brokerage share it), once per company for an AI.
 * - `scrapCredit`: a tractor (or trailer) its owner of title held `heldDays` or more, scrapped by hand or at the end of its
 *   life, gives that owner one credit for the next new tractor (or trailer), good for `goodForDays`. The credit that runs
 *   out first is used first, after `firstNewFree`. Credits stay with the company that earned them.
 *
 * newEquipmentTaxOn answers what a purchase owes and why a part is waived, changing nothing; chargeNewEquipmentTax charges
 * it and uses up the mark or the credit. With the switch off both return zeros and nothing is written.
 */
import type { Equipment, TractorTier } from "@lanes/config";
import { dayOf } from "./clock.js";
import { tractorPrice, trailerPrice } from "./dealer.js";
import { companyAccount } from "./ledger.js";
import type { Company, Trailer, Truck, TruckOrder } from "./types.js";
import type { World } from "./world.js";

/** A credit for one scrapped tractor or trailer: its owner, the day it was scrapped and the last day it can be used. */
export interface ScrapCredit {
  companyId: number;
  kind: "tractor" | "trailer";
  scrappedDay: number;
  lastDay: number;
  /** The scrapped tractor's or trailer's id. */
  itemId: number;
}

/** The world's state for the tax (World.newEquipmentTax), made on first use: companies whose first new truck went tax-free, and the open credits. */
export interface NewEquipmentTaxState {
  firstUsed: number[];
  credits: ScrapCredit[];
}

/** What is being bought new: the tractor's price and the trailer's, before tax (0 for a part not bought). */
export interface NewParts {
  tractorFd: number;
  trailerFd: number;
}

export type TaxWaiver = "first" | "scrap" | null;

/** What a new purchase owes: each part's tax, the total, and why a part owes none ("first", "scrap" or null). */
export interface NewEquipmentTax {
  tractorFd: number;
  trailerFd: number;
  totalFd: number;
  tractorWaived: TaxWaiver;
  trailerWaived: TaxWaiver;
  /** For a part waived by a credit: the day the truck (or trailer) behind it was scrapped. */
  tractorScrapDay: number | null;
  trailerScrapDay: number | null;
}

const NONE: NewEquipmentTax = { tractorFd: 0, trailerFd: 0, totalFd: 0, tractorWaived: null, trailerWaived: null, tractorScrapDay: null, trailerScrapDay: null };

/** The switch (a config without the key reads as off). */
export const newEquipmentTaxLive = (w: World): boolean => w.cfg.costs.newEquipmentTax?.enabled === true;
const creditsOn = (w: World): boolean => newEquipmentTaxLive(w) && w.cfg.costs.newEquipmentTax.scrapCredit.enabled === true;

/** A price split into its tractor and trailer parts by their list prices today (a rig's discounts fall on both alike). */
export function newPartsOf(w: World, kind: TruckOrder["kind"], tier: TractorTier, type: Equipment, priceFd: number): NewParts {
  if (kind === "trailer") return { tractorFd: 0, trailerFd: priceFd };
  if (kind === "tractor") return { tractorFd: priceFd, trailerFd: 0 };
  const t = tractorPrice(w, tier);
  const r = trailerPrice(w, type);
  const tractorFd = t + r > 0 ? (priceFd * t) / (t + r) : priceFd;
  return { tractorFd, trailerFd: priceFd - tractorFd };
}

/** Whether the company's (or, for a person, its partner's) first new truck has gone tax-free. */
function firstUsed(w: World, c: Company): boolean {
  const used = w.newEquipmentTax?.firstUsed;
  if (!used) return false;
  return used.includes(c.id) || (c.human && c.partnerId !== undefined && used.includes(c.partnerId));
}

/** The company's credit of this kind that runs out first today, or null. */
function nextCredit(w: World, companyId: number, kind: ScrapCredit["kind"], today: number): ScrapCredit | null {
  let best: ScrapCredit | null = null;
  for (const k of w.newEquipmentTax?.credits ?? []) {
    if (k.companyId !== companyId || k.kind !== kind || k.lastDay < today) continue;
    if (!best || k.lastDay < best.lastDay) best = k;
  }
  return best;
}

/** What buying these parts new would owe this company today, and why a part owes none. Changes nothing. */
export function newEquipmentTaxOn(w: World, c: Company, tractorFd: number, trailerFd: number): NewEquipmentTax {
  if (!newEquipmentTaxLive(w)) return NONE;
  const k = w.cfg.costs.newEquipmentTax;
  const today = dayOf(w.t, w.cfg);
  const q: NewEquipmentTax = { ...NONE };
  const tractor = tractorFd > 0;
  const trailer = trailerFd > 0;
  if (tractor && k.firstNewFree && !firstUsed(w, c)) {
    q.tractorWaived = "first";
    if (trailer) q.trailerWaived = "first";
  }
  if (creditsOn(w)) {
    const t = tractor && !q.tractorWaived ? nextCredit(w, c.id, "tractor", today) : null;
    if (t) [q.tractorWaived, q.tractorScrapDay] = ["scrap", t.scrappedDay];
    const r = trailer && !q.trailerWaived ? nextCredit(w, c.id, "trailer", today) : null;
    if (r) [q.trailerWaived, q.trailerScrapDay] = ["scrap", r.scrappedDay];
  }
  q.tractorFd = tractor && !q.tractorWaived ? tractorFd * k.pct : 0;
  q.trailerFd = trailer && !q.trailerWaived ? trailerFd * k.pct : 0;
  q.totalFd = q.tractorFd + q.trailerFd;
  return q;
}

/** The total of newEquipmentTaxOn for these parts (0 with none given or the switch off). */
export const newEquipmentTaxFd = (w: World, c: Company, parts?: NewParts): number => (parts ? newEquipmentTaxOn(w, c, parts.tractorFd, parts.trailerFd).totalFd : 0);

const stateOf = (w: World): NewEquipmentTaxState => (w.newEquipmentTax ??= { firstUsed: [], credits: [] });

/** Charges the tax on a new purchase to the buyer, using up the first-truck mark or the credits that waive it. Returns what it owed. */
export function chargeNewEquipmentTax(w: World, c: Company, tractorFd: number, trailerFd: number, ref: string): NewEquipmentTax {
  const q = newEquipmentTaxOn(w, c, tractorFd, trailerFd);
  if (!newEquipmentTaxLive(w)) return q;
  const today = dayOf(w.t, w.cfg);
  if (q.tractorWaived === "first") stateOf(w).firstUsed.push(c.id);
  for (const kind of ["tractor", "trailer"] as const) {
    if ((kind === "tractor" ? q.tractorWaived : q.trailerWaived) !== "scrap") continue;
    const s = stateOf(w);
    const used = nextCredit(w, c.id, kind, today)!;
    s.credits = s.credits.filter((x) => x !== used && x.lastDay >= today);
  }
  if (q.totalFd > 0.005) w.ledger.post(w.t, companyAccount(c.id), "sink:new_equipment_tax", q.totalFd, ref);
  return q;
}

/** The first day scrapping this tractor or trailer would earn a credit (its owner's day of getting it plus heldDays). */
export function scrapCreditFromDay(w: World, item: Pick<Truck | Trailer, "builtDay" | "heldFromDay">): number {
  return (item.heldFromDay ?? item.builtDay) + w.cfg.costs.newEquipmentTax.scrapCredit.heldDays;
}

/**
 * What scrapping this tractor or trailer today would earn: the last day its credit could be used, or null (the switch off,
 * or held too short).
 */
export function scrapCreditLastDay(w: World, item: Pick<Truck | Trailer, "builtDay" | "heldFromDay">): number | null {
  if (!creditsOn(w)) return null;
  const today = dayOf(w.t, w.cfg);
  return today >= scrapCreditFromDay(w, item) ? today + w.cfg.costs.newEquipmentTax.scrapCredit.goodForDays : null;
}

/** A tractor or trailer scrapped by hand or at the end of its life: its owner of title earns a credit if it held it long enough. */
export function earnScrapCredit(w: World, ownerId: number, kind: ScrapCredit["kind"], item: Pick<Truck | Trailer, "id" | "builtDay" | "heldFromDay">): void {
  if (ownerId <= 0) return;
  const lastDay = scrapCreditLastDay(w, item);
  if (lastDay === null) return;
  const today = dayOf(w.t, w.cfg);
  const s = stateOf(w);
  s.credits = s.credits.filter((x) => x.lastDay >= today);
  s.credits.push({ companyId: ownerId, kind, scrappedDay: today, lastDay, itemId: item.id });
}

/** The company's open credits, the one that runs out first first (the page reads them). */
export function scrapCreditsOf(w: World, companyId: number): ScrapCredit[] {
  const today = dayOf(w.t, w.cfg);
  return (w.newEquipmentTax?.credits ?? []).filter((x) => x.companyId === companyId && x.lastDay >= today).sort((a, b) => a.lastDay - b.lastDay);
}

/** Stamps the day a tractor or trailer came to its owner of title, with credits on (world.ts createTruck, attachTruck; trailers.ts). */
export function noteHeldFrom(w: World, item: Truck | Trailer): void {
  if (creditsOn(w)) item.heldFromDay = dayOf(w.t, w.cfg);
}

/**
 * The Dealer's used-lot fold (ui/pro/LotPro.tsx): the record of trucks that left the lot over a span, and one saved search
 * over the trucks listed now. The record is the page recorder's (recorder.ts R8): trucks a lender took back or a closed
 * company left, each at the ask it last stood at. It can't say whether a truck was bought or taken off, so nothing here
 * says "sold". The search is the player's own and no part of the world: the browser keeps it, by company, as ranks.ts keeps
 * its rivals. Nothing is written to the world, the record or the notes.
 */
import type { Equipment } from "@lanes/config";
import { EQUIPMENT, type Company, type Truck, type World } from "@lanes/engine";
import { dealerUsed } from "../figures.js";
import { lotOn, lotRows } from "../lotview.js";
import { worldMark } from "../onboard.js";
import { lotGone, lotSummary, type LotGone } from "./readers.js";
import { TIERS, type Recorder } from "./recorder.js";

export type Tier = (typeof TIERS)[number];

/** The listings gone in the last `span` full days, newest first. */
export const goneIn = (rec: Pick<Recorder, "lot">, today: number, span: number): LotGone[] => lotGone(rec).filter((r) => r.goneDay >= today - span && r.goneDay < today).sort((a, b) => b.goneDay - a.goneDay || b.listing - a.listing);

export interface TierGone {
  /** Null: every truck. */
  tier: Tier | null;
  n: number;
  median: number;
  days: number;
}
/** Those rows in brief: all of them, then each tier that has any where there is more than one. */
export function goneBrief(gone: readonly LotGone[]): TierGone[] {
  const of = (tier: Tier | null): TierGone => {
    const s = lotSummary(tier === null ? gone : gone.filter((r) => r.tier === tier));
    return { tier, n: s.n, median: s.median ?? 0, days: s.daysOnLot ?? 0 };
  };
  const tiers = TIERS.map(of).filter((r) => r.n > 0);
  return gone.length ? [of(null), ...(tiers.length > 1 ? tiers : [])] : [];
}

// --- The saved search ----------------------------------------------------------------------------------------------------

/** What the player looks for; a part left null takes any. */
export interface LotSearch {
  tier: Tier | null;
  trailer: Equipment | null;
  /** The most it asks, in FD, and the most miles on it. */
  price: number | null;
  miles: number | null;
}
export const ANY: LotSearch = { tier: null, trailer: null, price: null, miles: null };
export const isAny = (s: LotSearch): boolean => s.tier === null && s.trailer === null && s.price === null && s.miles === null;

const KEY = "lanes.prolot.v1";
/** The searches set on this page, for a browser that keeps nothing. */
const here = new Map<string, LotSearch>();
const scopeOf = (w: World, c: Company): string => worldMark(w, c, "pro.lot");
const stored = (): Record<string, unknown> => {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
/** A kept search read back; whatever isn't a part of one reads as any. */
function clean(x: unknown): LotSearch {
  const s = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  return { tier: TIERS.find((t) => t === s.tier) ?? null, trailer: EQUIPMENT.find((t) => t === s.trailer) ?? null, price: num(s.price), miles: num(s.miles) };
}

export function lotSearch(w: World, c: Company): LotSearch {
  const k = scopeOf(w, c);
  return here.get(k) ?? clean(stored()[k]);
}
/** Keeps the company's one search; one that takes any truck is forgotten. */
export function keepSearch(w: World, c: Company, s: LotSearch): void {
  const k = scopeOf(w, c);
  here.set(k, s);
  try {
    const all = stored();
    if (isAny(s)) delete all[k];
    else all[k] = s;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: this page remembers */
  }
}

/** A truck on the Dealer's Listed floor: its listing, which names its place there, and its ask now. */
export interface Listed {
  listing: number;
  truck: Truck;
  ask: number;
}
/** The trucks on the Listed floor for the company in view that the search takes, cheapest first. Price and miles count as the screen shows them, in whole ones. */
export function lotMatches(w: World, c: Company, s: LotSearch): Listed[] {
  const all: Listed[] = lotOn(w) ? lotRows(w, c, "price").map((r) => ({ listing: r.listingId, truck: r.truck, ask: r.askFd })) : dealerUsed(w, c).map((r) => ({ listing: r.l.id, truck: r.t, ask: r.l.askFd }));
  return all
    .filter(({ truck: t, ask }) => (s.tier === null || t.tier === s.tier) && (s.trailer === null || t.trailer === s.trailer) && (s.price === null || Math.round(ask) <= s.price) && (s.miles === null || Math.round(t.odometer) <= s.miles))
    .sort((a, b) => a.ask - b.ask || a.listing - b.listing);
}

/**
 * The used lot's falling prices and the truck limit before a company files its authority, as the page reads them (the
 * engine's fees, token.fees: lotListings with each listing's fee closure and starting ask, feeTruckLimit and the limit's
 * own refusal, feeTruckRefusal). Every engine call of the lot's screens is here, so a change in the engine's names is one
 * edit. With the fees off every reader returns null or an empty list and nothing of this is drawn.
 */
import { dayOf, feesOn, feeState, feeTruckLimit, feeTruckRefusal, lotListings, tractorOrdersOf, type Company, type LotListing, type Truck, type World } from "@lanes/engine";
import { FEES } from "./copy-fees.js";
import { waitWords } from "./feeview.js";
import { LOT } from "./copy-lot.js";
import { fdFull, realUntil, TIER_NAME, TRAILER_NAME, weekdayDate } from "./format.js";
import { pushKeyed, rewriteKeyed, S, type Session } from "./state.js";

/** A listing's kind in the page's words: the engine's three, with a fire sale of a company closed for unpaid fees apart. */
export type LotKind = "feeClosure" | LotListing["kind"];

/** One truck on the lot, as its card shows it. */
export interface LotRow {
  listingId: number;
  truck: Truck;
  kind: LotKind;
  askFd: number;
  floorFd: number;
  /** The ask it was listed at, where the engine kept it (null for a listing older than the fees). */
  startAskFd: number | null;
  /** The day the price next changes (at that day's end) and the days to it from today. */
  dropDay: number;
  days: number;
  /** The ask after the next drop; null: it leaves the lot that day unsold. Equal to the ask: it holds at its floor. */
  nextAskFd: number | null;
}

/** The two orders the lot's floor can be read in. */
export type LotSort = "price" | "drop";
/** The order chosen, kept while the page is open. */
export const LOT_VIEW: { sort: LotSort } = { sort: "price" };

/** The fees are on: the lot's prices and the truck limit are drawn. */
export const lotOn = (w: World): boolean => feesOn(w);

/** The engine's kind, with a truck taken back from a company closed for unpaid fees apart (LotListing.feeClosure). */
const kindOf = (l: LotListing): LotKind => (l.feeClosure ? "feeClosure" : l.kind);

/** Leaving soonest first, then the cheapest after the next drop; a price that holds goes after one that falls. */
function byDrop(a: LotRow, b: LotRow): number {
  const gone = (x: LotRow) => (x.nextAskFd === null ? 0 : 1);
  return a.dropDay - b.dropDay || gone(a) - gone(b) || (a.nextAskFd ?? a.askFd) - (b.nextAskFd ?? b.askFd) || a.listingId - b.listingId;
}

/** The trucks on the lot another company may buy (its own and its former trucks left out), in the order chosen. Empty with the fees off. */
export function lotRows(w: World, c: Company, sort: LotSort = LOT_VIEW.sort): LotRow[] {
  if (!lotOn(w)) return [];
  const today = dayOf(w.t, w.cfg);
  const out: LotRow[] = [];
  for (const l of lotListings(w)) {
    if (l.truckId <= 0 || l.sellerId === c.id) continue;
    if (w.listings[l.listingId - 1]?.formerOwnerId === c.id) continue;
    const truck = w.trucks[l.truckId - 1];
    if (!truck) continue;
    out.push({ listingId: l.listingId, truck, kind: kindOf(l), askFd: l.askFd, floorFd: l.floorFd, startAskFd: l.startAskFd, dropDay: l.nextDropDay, days: Math.max(0, l.nextDropDay - today), nextAskFd: l.nextAskFd });
  }
  return out.sort(sort === "price" ? (a, b) => a.askFd - b.askFd || a.listingId - b.listingId : byDrop);
}

/** A listing's next change: its day ("Sun Dec 27") and the time to it in game days, with the real time in a live world. */
export function dropWhen(w: World, r: LotRow): { date: string; left: string } {
  const g = S.game;
  const at = (r.dropDay + 1) * w.cfg.time.gameMinutesPerDay;
  const real = g && g.kind === "live" && g.w === w ? realUntil(g.msUntil(at)) : null;
  return { date: weekdayDate(r.dropDay), left: LOT.left(r.days, real) };
}

/** The truck limit before filing: the limit and the trucks that count against it, as the engine counts them (trucks in service and tractors on order). Null once filed, or with the fees off. */
export function feeLimit(w: World, c: Company): { limit: number; running: number } | null {
  if (!lotOn(w)) return null;
  const limit = feeTruckLimit(w, c);
  if (!Number.isFinite(limit)) return null;
  const inService = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
  return { limit, running: inService + tractorOrdersOf(w, c.id).length };
}

/** Why every control that adds a truck is shut by an unpaid fee (the engine refuses it stopped, and closed for fees): null when none. */
export function feeShutWhy(w: World, c: Company): string | null {
  if (!lotOn(w) || c.role !== "carrier") return null;
  const s = feeState(w, c);
  return s === "stopped" ? (waitWords(w, c)?.own ?? FEES.refused) : s === "liquidated" ? FEES.refusedClosed : null;
}

/** Whether an engine refusal is the limit before filing's own (feeTruckRefusal), or the truck cap it binds through. */
export const isFeeLimit = (w: World, c: Company, why: string | null): boolean => why !== null && (why === "the company is at its truck limit" || why === feeTruckRefusal(w, c));

/**
 * Why the limit before filing shuts a control that adds a truck (the engine's own refusal, feeTruckRefusal, ahead of the
 * order), in Julia's words; null when it doesn't. `otherCap`: the company's other truck limits (figures.ts fleetCaps): a
 * lower one binds first and keeps its own words.
 */
export function feeLimitWhy(w: World, c: Company, otherCap = Infinity): string | null {
  const f = feeLimit(w, c);
  if (!f || otherCap < f.limit || feeTruckRefusal(w, c) === null) return null;
  return LOT.limitShut(f.limit, f.running);
}

/** A truck's name on the lot: "Workhorse + Dry van". */
export const lotName = (t: Truck): string => `${TIER_NAME[t.tier]} + ${TRAILER_NAME[t.trailer]}`;

/**
 * The feed's word when trucks taken back for unpaid fees reach the lot: once a listing, and at most one line a game day,
 * its count kept current as more come that day. The first look only sets a baseline; another company's trucks only.
 * Read once a game hour.
 */
const SEEN = new WeakMap<World, { ids: Set<number>; hour: number; day: number; n: number; from: number }>();
export function noteLot(s: Session): void {
  const w = s.w;
  if (!lotOn(w)) return;
  const hour = Math.floor(w.t / 60);
  const was = SEEN.get(w);
  if (was && was.hour === hour) return;
  const me = s.player?.id ?? -1;
  const fresh: { l: LotListing; t: Truck }[] = [];
  const ids = was?.ids ?? new Set<number>();
  for (const l of lotListings(w)) {
    if (l.truckId <= 0 || ids.has(l.listingId) || !l.feeClosure) continue;
    ids.add(l.listingId);
    const t = w.trucks[l.truckId - 1];
    if (t && l.sellerId !== me) fresh.push({ l, t });
  }
  const day = dayOf(w.t, w.cfg);
  const replaying = "replaying" in s && s.replaying;
  if (!was || s !== S.game || replaying || !fresh.length) {
    SEEN.set(w, { ids, hour, day: was?.day ?? -1, n: was?.n ?? 0, from: was?.from ?? Infinity });
    return;
  }
  const same = was.day === day;
  const n = (same ? was.n : 0) + fresh.length;
  const from = Math.min(same ? was.from : Infinity, ...fresh.map((x) => x.l.askFd));
  SEEN.set(w, { ids, hour, day, n, from });
  const key = `lotfee:${day}`;
  const one = fresh[0]!;
  const text = n === 1 ? LOT.feedOne(lotName(one.t), fdFull(one.l.askFd), fdFull(one.l.floorFd)) : LOT.feedMany(n, fdFull(from));
  if (same) rewriteKeyed(s, key, text);
  else pushKeyed(s, key, text);
}

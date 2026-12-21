import type { Company, Load, Truck, World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";
import { bidCeiling, bidFloorOf, bidRange, clearsNear, type BoardRow } from "./board.js";

/**
 * The load sheet's bid rail (ui/BidRail.tsx): one line from the lowest rate a bid may be to the ceiling, with the
 * break-even, where loads like it clear and Book now marked on it, and how often a bid at the handle's rate would have won
 * out of the load's market lately. Every rate is one the sheet already shows (board.ts); what the rounds did with the
 * loads is read from the world once a game hour (books.ts afterHour), so a reload's replay rebuilds it. Page state only.
 */

/**
 * What one board round did with the loads of a market and trailer that were up for bids as its wait began, one entry a load:
 * its reference a mile when the wait began (`base`), and what became of it: nothing (nobody took it), `went` (what it
 * cleared for in the round, its rate a mile over that reference, the engine's ratio rule), or `gone` (booked before the
 * round, how far into the wait, in game minutes).
 */
interface Seen {
  base: number;
  /** What sorts it into its third: its reference over the whole trip. */
  pay: number;
  went?: number;
  gone?: number;
}
interface RoundTally {
  round: number;
  seen: Seen[];
}
interface Store {
  round: number;
  /** When the wait for the next round began. */
  since: number;
  /** The loads up for bids since the last round: their market and trailer, and their reference. */
  up: Map<number, { key: string; base: number; pay: number }>;
  tallies: Map<string, RoundTally[]>;
}
const STORES = new WeakMap<World, Store>();
keepNote("bidrail", STORES);
/** How many rounds back are read: a week of them. */
export const ROUNDS_KEPT = 14;
/** Fewer loads than this in the window, and the rail says it can't say. */
export const LOADS_MIN = 4;
/** Fewer loads than this in the load's own third of its market, and the odds are of the whole market. */
export const THIRD_MIN = 8;

/** What a load's rate is measured against: its own reference with its hot premium (freight.ts clearsBase). */
const baseOf = (l: Load): number => Math.max(0.01, l.refRate * (l.hot || 1));
/** What a load pays over its whole trip, at its reference: what sorts it among its market's loads. */
const payOf = (l: Load): number => baseOf(l) * (l.miles || 1);
const marketKey = (l: Load): string => `${l.origin}:${l.equipment}`;
/** A load anyone may bid on at the next round: open, no contract's, held for nobody, its pickup open past the round. */
const upForBids = (w: World, l: Load): boolean => l.status === "open" && l.contractId === 0 && !l.hold && l.firstCall?.state !== "open" && l.localUntilRound === 0 && !shutsBeforeRound(w, l);

/** Reads the hour: a load booked since the last reading, and, when a round has cleared, what it did with each load that was up. */
export function readRounds(w: World): void {
  let s = STORES.get(w);
  const tally = (key: string): RoundTally => {
    const list = s!.tallies.get(key) ?? [];
    let t = list[list.length - 1];
    if (t?.round !== s!.round) {
      t = { round: s!.round, seen: [] };
      list.push(t);
      s!.tallies.set(key, list);
    }
    return t;
  };
  const cleared = s !== undefined && s.round !== w.round;
  if (s) {
    for (const [id, u] of s.up) {
      const l = w.loads.get(id);
      const taken = l !== undefined && l.status !== "open" && l.carrierId !== null;
      if (taken || (cleared && l?.status === "open")) {
        // Still open after the round: nobody took it. Cleared in it: what it went for. Before it: booked while bids waited.
        const at = { base: u.base, pay: u.pay };
        tally(u.key).seen.push(!taken ? at : cleared ? { ...at, went: l.clearedRate / u.base } : { ...at, gone: w.t - s.since });
      }
      if (l?.status !== "open") s.up.delete(id);
    }
  }
  if (s && !cleared) return;
  s ??= { round: w.round, since: w.t, up: new Map(), tallies: new Map() };
  STORES.set(w, s);
  s.round = w.round;
  s.since = w.t;
  s.up = new Map();
  for (const l of w.loads.values()) if (upForBids(w, l)) s.up.set(l.id, { key: marketKey(l), base: baseOf(l), pay: payOf(l) });
  for (const [key, list] of s.tallies) {
    const kept = list.filter((t) => t.round > w.round - ROUNDS_KEPT);
    if (kept.length) s.tallies.set(key, kept);
    else s.tallies.delete(key);
  }
}
afterHour(readRounds);

/** A load's pay over its trip against its market's this week, in thirds: 0 the lowest-paying, 2 the best-paying. */
export type Third = 0 | 1 | 2;
export interface Odds {
  won: number;
  n: number;
  /** The third of its market the loads counted are in, or null when they are the whole market's. */
  third: Third | null;
}
/** The odds of one moment: how often a bid at a rate would have won, read from what was kept when it was taken. */
export interface OddsBook {
  at(rate: number): Odds | null;
}

/**
 * How often a bid placed now would have won out of the load's market, for its trailer, over the last week's rounds, taken
 * once: the clock running on, or a round clearing, never moves it, so for a higher rate it never reads higher (the load
 * sheet keeps one for as long as it is open). Of the loads still up at this point of a wait: won are the ones nobody took
 * and the ones that went for more than the rate; lost, the ones that went for it or less and the ones booked before their
 * round. Loads like this one are counted: those in the same third of the market's pay (what the trip pays at its
 * reference, cut at the week's own thirds), when there are THIRD_MIN of them; else the whole market. Null at any rate while there are too few.
 */
export function oddsBook(w: World, l: Load): OddsBook {
  const s = STORES.get(w);
  const elapsed = s ? w.t - s.since : 0;
  const seen: Seen[] = [];
  for (const t of s?.tallies.get(marketKey(l)) ?? []) {
    if (t.round <= w.round - ROUNDS_KEPT) continue;
    for (const x of t.seen) if (x.gone === undefined || x.gone > elapsed) seen.push(x);
  }
  const base = baseOf(l);
  const pay = payOf(l);
  let pick = seen;
  let third: Third | null = null;
  const sorted = seen.map((x) => x.pay).sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length / 3)];
  const hi = sorted[Math.floor((2 * sorted.length) / 3)];
  if (lo !== undefined && hi !== undefined && hi - lo > 1e-6) {
    const of = (b: number): Third => (b >= hi ? 2 : b >= lo ? 1 : 0);
    const mine = of(pay);
    const like = seen.filter((x) => of(x.pay) === mine);
    if (like.length >= THIRD_MIN) {
      pick = like;
      third = mine;
    }
  }
  const n = pick.length;
  return {
    at: (rate) => (n < LOADS_MIN ? null : { won: pick.filter((x) => x.gone === undefined && (x.went === undefined || x.went * base > rate + 0.005)).length, n, third }),
  };
}

/** The odds at one rate, now (oddsBook): for a sheet that stays open, keep the book. */
export const oddsAt = (w: World, l: Load, rate: number): Odds | null => oddsBook(w, l).at(rate);

/** The next board round's game minute (the engine's round hours, 06:00 and 18:00). */
export function nextRoundT(w: World): number {
  const day = w.cfg.time.gameMinutesPerDay;
  const hours = [...w.cfg.time.boardRoundHours].sort((a, b) => a - b);
  const start = Math.floor(w.t / day) * day;
  for (let d = 0; d < 2; d++) for (const h of hours) if (start + d * day + h * 60 > w.t) return start + d * day + h * 60;
  return w.t + day;
}

/** Delivery windows: the pickup closes at or before the next round, so the load is lost before a bid on it can clear (board.ts runBoardRound). */
export const shutsBeforeRound = (w: World, l: Load): boolean => l.latestPickupT !== undefined && l.latestPickupT <= nextRoundT(w);

const centDown = (x: number): number => Math.floor(x * 100 + 1e-6) / 100;
const centUp = (x: number): number => Math.ceil(x * 100 - 1e-6) / 100;

export interface Rail {
  /** The rail's ends: the lowest rate a bid may be (the engine's floor, or a little under the lowest mark), and the top a bid may reach. */
  lo: number;
  hi: number;
  be: number;
  clears: number;
  book: number;
  /** Where the handle opens. */
  start: number;
}

/**
 * The rail for a load and truck. It opens at the player's own bid, else at the rate given (the idle card's "bid by hand"),
 * else at the sheet's suggestion, else at Book now when it pays, else at what clears nearby when that pays, else at the
 * least rate that pays; with nothing paying, at Book now.
 */
export function railOf(w: World, c: Company, r: BoardRow, mine: number | null = null, given: number | null = null): Rail {
  const l = r.l;
  const [, hi] = bidRange(w, l, r.be, c);
  const floor = bidFloorOf(w, c, l);
  const clears = Math.min(bidCeiling(l), clearsNear(w, l));
  const book = l.bookNow;
  const low = Math.min(r.be, clears, book);
  const lo = Math.min(hi, floor > 0 ? floor : Math.max(0.01, centDown(low * 0.9)));
  const hold = (x: number) => Math.round(Math.min(hi, Math.max(lo, x)) * 100) / 100;
  const pays = (x: number) => x >= r.be - 1e-9;
  const start = mine ?? given ?? r.suggest ?? (r.profitBook >= 0 && book <= hi + 1e-9 ? book : pays(clears) && clears <= hi ? clears : centUp(r.be) <= hi ? centUp(r.be) : book);
  return { lo, hi, be: r.be, clears, book, start: hold(start) };
}

/** A rate's place on the rail, 0 to 100. */
export const railPct = (rail: Rail, x: number): number => (rail.hi - rail.lo < 0.005 ? 100 : Math.max(0, Math.min(100, ((x - rail.lo) / (rail.hi - rail.lo)) * 100)));
/** The rate at a place on the rail (0 to 1), to the cent. */
export const railRate = (rail: Rail, f: number): number => Math.round((rail.lo + Math.max(0, Math.min(1, f)) * (rail.hi - rail.lo)) * 100) / 100;

export interface RailMark {
  key: "be" | "clears" | "book";
  rate: number;
  pct: number;
  /** 0: the first row of labels under the rail; 1: the second, where a label would run into the one before it. */
  tier: 0 | 1;
  /** False when its label has room on neither row: the tick stays, its figure is said elsewhere on the sheet. */
  label: boolean;
}

/**
 * The marks on the rail, left to right, that fall on it; a label is about `labelPct` of the rail wide. Labels are placed
 * Book now first, then the break-even, then what clears: each on the first row where it runs into no label placed, else
 * the second; with room on neither (three marks close together), its label is left off and its tick stays.
 */
export function railMarks(rail: Rail, labelPct = 30): RailMark[] {
  const raw: { key: RailMark["key"]; rate: number }[] = [
    { key: "book", rate: rail.book },
    { key: "be", rate: rail.be },
    { key: "clears", rate: rail.clears },
  ];
  const on = raw.filter((m) => m.rate >= rail.lo - 0.005 && m.rate <= rail.hi + 0.005);
  const rows: [number, number][][] = [[], []];
  const out: RailMark[] = [];
  for (const m of on) {
    const p = railPct(rail, m.rate);
    // A label is centred on its mark, held inside the rail at its ends.
    const left = Math.max(0, Math.min(100 - labelPct, p - labelPct / 2));
    const span: [number, number] = [left, left + labelPct];
    const free = (row: [number, number][]) => row.every(([a, b]) => span[1] <= a + 1e-9 || span[0] >= b - 1e-9);
    const tier: 0 | 1 = free(rows[0]!) ? 0 : 1;
    const label = free(rows[tier]!);
    if (label) rows[tier]!.push(span);
    out.push({ key: m.key, rate: m.rate, pct: p, tier, label });
  }
  return out.sort((a, b) => a.rate - b.rate);
}


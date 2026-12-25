import { dayOf, dispatchLogOf, type Company, type DispatchLogEntry, type World } from "@lanes/engine";
import { ROUNDLINE } from "./copy-round.js";
import { profitSigned, roundsToZero, shortDate } from "./format.js";
import { placeWithState, roundHH } from "./limitsui.js";
import { cityName } from "./placewords.js";
import { play } from "./sound.js";
import { S, toastRich, type Session } from "./state.js";

/** A dispatcher's bid as its log keeps it. */
export type BidEntry = Extract<DispatchLogEntry, { kind: "bid" }>;

/**
 * The newest cleared board round's dispatcher bids, one entry a load: `won`, the loads it won; `lost`, the loads another
 * carrier took (`lostTo`); `open`, the loads no carrier took at the round (no `lostTo`). `n`, the loads bid on. `dropped`:
 * bids the round passed over because their truck won another load, or because another of the company's own trucks took
 * the load; they are not counted in `n`. `t`, the round's minute.
 */
export interface RoundResult {
  round: number;
  t: number;
  n: number;
  won: BidEntry[];
  lost: (BidEntry & { lostTo: NonNullable<BidEntry["lostTo"]> })[];
  open: BidEntry[];
  dropped: number;
}

/** The bids of the newest cleared round in the log, oldest first, and that round; null with none. */
function roundBids(w: World, c: Company): { round: number; t: number; bids: BidEntry[] } | null {
  const log = dispatchLogOf(w, c.id);
  let i = log.length - 1;
  let head: BidEntry | null = null;
  for (; i >= 0; i--) {
    const e = log[i]!;
    if (e.kind === "bid" && e.result !== "pending") {
      head = e;
      break;
    }
  }
  if (!head) return null;
  // A round's bids are all written at the round's minute, so they sit together at the end of the log's cleared bids.
  const bids: BidEntry[] = [];
  for (; i >= 0; i--) {
    const e = log[i]!;
    if (e.t < head.t) break;
    if (e.kind === "bid" && e.round === head.round && e.result !== "pending") bids.push(e);
  }
  return { round: head.round, t: head.t, bids: bids.reverse() };
}

/**
 * What the dispatcher's bids did at the last board round, from the dispatcher's log alone (dispatcherLimits.ts
 * dispatchLogOf). Null when the newest cleared round in the log is not the world's last round (`w.round`), or the
 * dispatcher bid nothing in it. The owner's own bids are not in this log as bids: they keep their own result card.
 */
export function lastRound(w: World, c: Company): RoundResult | null {
  const r = roundBids(w, c);
  if (!r || r.round !== w.round) return null;
  const wonTrucks = new Set(r.bids.filter((e) => e.result === "won").map((e) => e.truckId));
  const byLoad = new Map<number, BidEntry[]>();
  for (const e of r.bids) byLoad.set(e.loadId, [...(byLoad.get(e.loadId) ?? []), e]);
  const out: RoundResult = { round: r.round, t: r.t, n: 0, won: [], lost: [], open: [], dropped: 0 };
  for (const es of byLoad.values()) {
    const won = es.find((e) => e.result === "won");
    if (won) {
      out.won.push(won);
      out.dropped += es.length - 1;
      continue;
    }
    const lost = es.find((e) => e.lostTo !== undefined && e.lostTo.companyId !== c.id);
    if (lost) {
      out.lost.push(lost as RoundResult["lost"][number]);
      out.dropped += es.length - 1;
      continue;
    }
    // No carrier took the load at the round, or one of the company's own trucks did. A bid whose truck won another load is
    // dropped; so is a load another of the company's trucks took (its own won entry says so).
    const still = es.filter((e) => e.lostTo === undefined && !wonTrucks.has(e.truckId));
    if (still.length > 0) {
      out.open.push(still[0]!);
      out.dropped += es.length - 1;
    } else out.dropped += es.length;
  }
  out.n = out.won.length + out.lost.length + out.open.length;
  if (out.n === 0) return null;
  const byT = (a: BidEntry, b: BidEntry): number => a.t - b.t || a.truckId - b.truckId || a.loadId - b.loadId;
  out.won.sort(byT);
  out.lost.sort(byT);
  out.open.sort(byT);
  return out;
}

/** An entry's profit as the log keeps it: `profitFd`, else (an entry written before it was kept) its net. */
const profitOf = (e: BidEntry): number => e.profitFd ?? e.netFd;
/** The entry with the most profit at stake; the first on a tie. */
const most = <T extends BidEntry>(es: readonly T[]): T | null => es.reduce<T | null>((a, e) => (a === null || profitOf(e) > profitOf(a) ? e : a), null);

/** The loss to a named carrier the round's line and toast name: the one with the most profit at stake. Null with none. */
export const namedLoss = (r: RoundResult): RoundResult["lost"][number] | null => most(r.lost);

/** A carrier's name as the log keeps it, else the company's own (as limitsui.ts didLine reads it). */
const nameOf = (w: World, lostTo: NonNullable<BidEntry["lostTo"]>): string => lostTo.name ?? w.companies[lostTo.companyId - 1]?.name ?? "";

/** One carrier that took loads the dispatcher bid on, within the log's days: how many loads, since when, and the newest. */
export interface Taker {
  companyId: number;
  name: string;
  n: number;
  firstT: number;
  last: BidEntry;
}

/**
 * The carriers that took loads the dispatcher bid on, over the log (14 game days): a load counts once, however many of the
 * company's trucks bid on it. Most first, then the newest. The company's own trucks are never a taker.
 */
export function takers(w: World, c: Company): Taker[] {
  const by = new Map<number, { loads: Set<number>; firstT: number; last: BidEntry }>();
  for (const e of dispatchLogOf(w, c.id)) {
    if (e.kind !== "bid" || e.result !== "lost" || !e.lostTo || e.lostTo.companyId === c.id) continue;
    const x = by.get(e.lostTo.companyId);
    if (!x) by.set(e.lostTo.companyId, { loads: new Set([e.loadId]), firstT: e.t, last: e });
    else {
      x.loads.add(e.loadId);
      x.last = e;
    }
  }
  return [...by].map(([companyId, x]) => ({ companyId, name: nameOf(w, x.last.lostTo!), n: x.loads.size, firstT: x.firstT, last: x.last })).sort((a, b) => b.n - a.n || b.last.t - a.last.t || a.companyId - b.companyId);
}

/** A lane from the entry's places: with states ("Savannah, GA → Hartford, CT"), or `short`, the place names alone. */
function laneOf(w: World, e: BidEntry, short: boolean): string {
  if (e.fromPlace === undefined || e.toPlace === undefined) return "a load";
  const at = (p: number): string => (short ? cityName(w.net, p) : placeWithState(w, p));
  return `${at(e.fromPlace)} → ${at(e.toPlace)}`;
}

/**
 * The round's one line on the dispatcher's summary, from `r` (lastRound): every bid won; a load another carrier took (the
 * one with the most profit at stake), with both rates as the log keeps them; or a load no carrier took. `short`: the
 * lanes by their place names alone (a section of a city by its city), for a line that runs past two lines.
 */
export function roundLine(w: World, r: RoundResult, short = false): string {
  const hh = roundHH(w, r.t);
  const named = namedLoss(r);
  if (named) return ROUNDLINE.lostTo(hh, r.won.length, r.n, nameOf(w, named.lostTo), laneOf(w, named, short), named.lostTo.rate.toFixed(2), named.rate.toFixed(2));
  const open = most(r.open);
  if (open) return ROUNDLINE.open(hh, r.won.length, r.n, laneOf(w, open, short));
  if (r.won.length === 1) {
    const e = r.won[0]!;
    return ROUNDLINE.oneWon(hh, laneOf(w, e, short), e.rate.toFixed(2), roundsToZero(profitOf(e)) ? null : profitSigned(profitOf(e)));
  }
  return ROUNDLINE.allWon(hh, r.n);
}

/** The line under the toast: a carrier that has taken two or more loads the dispatcher bid on. Null under two. */
export function takerLine(w: World, t: Taker): string | null {
  return t.n >= 2 ? ROUNDLINE.taker(t.name, t.n, shortDate(dayOf(t.firstT, w.cfg))) : null;
}

/**
 * The round line split around its won count ("won 1 of 3"), so the count can be drawn on its own; null for a line with
 * none (one load won, said by its lane).
 */
export function wonSplit(line: string): { before: string; won: number; after: string } | null {
  const m = / won (\d+) of /.exec(line);
  if (!m) return null;
  const at = m.index + 5;
  return { before: line.slice(0, at), won: Number(m[1]), after: line.slice(at + m[1]!.length) };
}

/** The last round this page has said, or passed over, per world. */
const SAID = new WeakMap<World, number>();
/** The world and round at which this page was first seen hidden, while it stays hidden. */
let hiddenFrom: { w: World; round: number } | null = null;

const pageHidden = (): boolean => typeof document !== "undefined" && document.hidden;

/**
 * After each board round: the toast for a load another carrier took from the dispatcher's bids, once per round, with how
 * often that carrier has lately. Silent for a round of wins only (the line says it), for a test world faster than a day a
 * minute, for a world not on screen, while a live world replays, for the rounds before the page first saw the world, and
 * for rounds that cleared while the page was hidden for more than a round.
 */
export function noteRound(s: Session, hidden = pageHidden()): void {
  const w = s.w;
  const said = SAID.get(w);
  if (said === undefined || s !== S.game || ("replaying" in s && s.replaying)) {
    SAID.set(w, w.round);
    return;
  }
  if (hidden) {
    if (!hiddenFrom || hiddenFrom.w !== w) hiddenFrom = { w, round: w.round };
    return;
  }
  const away = hiddenFrom;
  hiddenFrom = null;
  if (said >= w.round) return;
  SAID.set(w, w.round);
  if (away && away.w === w && w.round >= away.round + 2) return;
  if (s.kind === "test" && S.speed > 2) return;
  const c = s.carrier;
  if (!c) return;
  const r = lastRound(w, c);
  const named = r ? namedLoss(r) : null;
  if (!r || !named) return;
  const taker = takers(w, c).find((x) => x.companyId === named.lostTo.companyId);
  const sub = taker ? takerLine(w, taker) : null;
  toastRich({ text: roundLine(w, r), ...(sub ? { sub } : {}) });
  play("lost");
}

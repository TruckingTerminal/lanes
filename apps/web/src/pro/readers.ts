import { HOW, LOST_WHY, MONTH_DAYS, PAID, R1, R1_F, R1W_DAYS, R2, R2_F, R3, R3_F, R4, R4M, R5, R5_F, R5W, R6, R6_F, R8, RL, RL_F, TIERS, type DayRows, type Own, type Recorder } from "./recorder.js";

/**
 * Readers of the recorder's records (recorder.ts) for the screens to come: pure functions of the records and the day they
 * are read on, nothing else. A span of `span` game days ends with the last day closed before `today` (days today − span
 * to today − 1). A day the records don't cover (before the recorder began, or past what a record keeps) is counted as a
 * gap, never as a zero; a figure with nothing under it is null.
 */

/** A city and trailer's cell in R1 (planIndex order: three trailers a city, van, reefer, flatbed). */
export const cellOf = (hub: number, eq: number): number => hub * 3 + eq;

const firstDay = (rec: Pick<Recorder, "sinceT">, minutesPerDay: number): number => Math.floor(rec.sinceT / minutesPerDay);
const mean = (sum: number, n: number): number | null => (n > 0 ? sum / n : null);

// --- Markets (R1, R2) --------------------------------------------------------------------------------------------------

export interface CityFigures {
  /** Days with a record in the span, and days without one. */
  days: number;
  gapDays: number;
  posted: number;
  taken: number;
  lost: number;
  /**
   * Book now a mile as loads were posted, weighted by the loads posted; the rate a mile loads were taken at, over the days
   * whose taken rate was kept (CLEARS_MIN loads or more), weighted by those loads (FD); `rated` those loads.
   */
  postedRate: number | null;
  takenRate: number | null;
  rated: number;
  /** Loads per truck and the reload index at each day's end, and idle trucks then, averaged over the days. */
  loadsPerTruck: number | null;
  reload: number | null;
  idle: number | null;
}

/** A city and trailer over the span: from the daily rows, and the weekly ones for days older than those. */
export function cityFigures(rec: Pick<Recorder, "r1Days" | "r1Weeks">, cell: number, today: number, span: number): CityFigures {
  const from = today - span;
  let days = 0;
  let posted = 0;
  let taken = 0;
  let lost = 0;
  let postedSum = 0;
  let takenSum = 0;
  let rated = 0;
  let ratioSum = 0;
  let reloadSum = 0;
  let idleSum = 0;
  const firstDaily = rec.r1Days[0]?.day ?? today;
  for (const d of rec.r1Days) {
    if (d.day < from || d.day >= today) continue;
    const p = cell * R1_F;
    days++;
    posted += d.v[p + R1.posted]!;
    taken += d.v[p + R1.taken]!;
    lost += d.v[p + R1.lost]!;
    postedSum += d.v[p + R1.postedRate]! * d.v[p + R1.posted]!;
    takenSum += d.v[p + R1.takenRate]! * d.v[p + R1.rated]!;
    rated += d.v[p + R1.rated]!;
    ratioSum += d.v[p + R1.ratio]!;
    reloadSum += d.v[p + R1.reload]!;
    idleSum += d.v[p + R1.idle]!;
  }
  // Weeks rolled up from days past the daily span: a week counts when it starts inside the span.
  for (const x of rec.r1Weeks) {
    const start = x.day * 7;
    if (start < from || start >= firstDaily) continue;
    const s = 1 + cell * R1_F;
    const n = x.v[R1W_DAYS]!;
    days += n;
    posted += x.v[s + R1.posted]!;
    taken += x.v[s + R1.taken]!;
    lost += x.v[s + R1.lost]!;
    postedSum += x.v[s + R1.postedRate]! * x.v[s + R1.posted]!;
    takenSum += x.v[s + R1.takenRate]! * x.v[s + R1.rated]!;
    rated += x.v[s + R1.rated]!;
    ratioSum += x.v[s + R1.ratio]! * n;
    reloadSum += x.v[s + R1.reload]! * n;
    idleSum += x.v[s + R1.idle]!;
  }
  const c = (x: number | null) => (x === null ? null : x / 100);
  return {
    days,
    gapDays: Math.max(0, span - days),
    posted,
    taken,
    lost,
    postedRate: c(mean(postedSum, posted)),
    takenRate: c(mean(takenSum, rated)),
    rated,
    loadsPerTruck: c(mean(ratioSum, days)),
    reload: c(mean(reloadSum, days)),
    idle: mean(idleSum, days),
  };
}

/** R1's open day (recorder.ts accOf): five numbers a cell, the loads posted first and the sum of their first prices, in cents, fourth. */
const OPEN = { posted: 0, postedSum: 3 } as const;
const OPEN_F = 5;

/**
 * Book now a mile as today's loads were posted so far, from the recorder's open day: cityFigures' `postedRate` for the day
 * not closed yet, and how many loads that is. Null before the day's first loads.
 */
export function postedToday(rec: Pick<Recorder, "r1Open">, cell: number, today: number): { rate: number; loads: number } | null {
  const a = rec.r1Open.get(today);
  const loads = a?.[cell * OPEN_F + OPEN.posted] ?? 0;
  const c = mean(a?.[cell * OPEN_F + OPEN.postedSum] ?? 0, loads);
  return c === null ? null : { rate: c / 100, loads };
}

export interface LaneFigures {
  /** Days in the span the clears cover, and the rest. */
  days: number;
  gapDays: number;
  clears: number;
  byHow: { round: number; bookNow: number };
  /**
   * The mean rate a mile loads were taken at, from R1's lane rows (the days the lane had CLEARS_MIN clears or more; `rated`
   * those clears); the mean ceiling and Book now the clears had (R2, FD); and that rate as a share of that Book now.
   */
  rate: number | null;
  rated: number;
  ceiling: number | null;
  bookNow: number | null;
  ofBookNow: number | null;
}

/**
 * A lane's clears over the span (R2, and R1's lane rows for the rate): origin and destination cities and the trailer (−1
 * for either). `sinceDay`: the first day the recorder read (a span reaching before it, or past R2's days, has gap days).
 */
export function laneFigures(rec: Pick<Recorder, "r2" | "r1Lanes">, o: number, d: number, eq: number, today: number, span: number, sinceDay: number): LaneFigures {
  const from = today - span;
  let clears = 0;
  let ceiling = 0;
  let bookNow = 0;
  const byHow = { round: 0, bookNow: 0 };
  for (const x of rec.r2) {
    if (x.day < from || x.day >= today) continue;
    for (let i = 0; i < x.v.length; i += R2_F) {
      if (x.v[i + R2.o] !== o || x.v[i + R2.d] !== d || (eq >= 0 && x.v[i + R2.eq] !== eq)) continue;
      clears++;
      ceiling += x.v[i + R2.ceiling]!;
      bookNow += x.v[i + R2.bookNow]!;
      if (x.v[i + R2.how] === HOW.round) byHow.round++;
      else byHow.bookNow++;
    }
  }
  let rateSum = 0;
  let rated = 0;
  for (const x of rec.r1Lanes) {
    if (x.day < from || x.day >= today) continue;
    for (let i = 0; i < x.v.length; i += RL_F) {
      if (x.v[i + RL.o] !== o || x.v[i + RL.d] !== d || (eq >= 0 && x.v[i + RL.eq] !== eq)) continue;
      rateSum += x.v[i + RL.rate]! * x.v[i + RL.taken]!;
      rated += x.v[i + RL.taken]!;
    }
  }
  const kept = rec.r2.length ? rec.r2[0]!.day : today;
  const covered = Math.max(0, today - Math.max(from, kept, sinceDay));
  const c = (x: number | null) => (x === null ? null : x / 100);
  const rate = mean(rateSum, rated);
  const bn = mean(bookNow, clears);
  return { days: covered, gapDays: span - covered, clears, byHow, rate: c(rate), rated, ceiling: c(mean(ceiling, clears)), bookNow: c(bn), ofBookNow: rate !== null && bn ? rate / bn : null };
}

/** The same figures over 7, 30 and 90 game days. */
export const SPANS = [7, 30, 90] as const;
export function citySpans(rec: Pick<Recorder, "r1Days" | "r1Weeks">, cell: number, today: number): Record<(typeof SPANS)[number], CityFigures> {
  return { 7: cityFigures(rec, cell, today, 7), 30: cityFigures(rec, cell, today, 30), 90: cityFigures(rec, cell, today, 90) };
}
export function laneSpans(rec: Pick<Recorder, "r2" | "r1Lanes">, o: number, d: number, eq: number, today: number, sinceDay: number): Record<(typeof SPANS)[number], LaneFigures> {
  return { 7: laneFigures(rec, o, d, eq, today, 7, sinceDay), 30: laneFigures(rec, o, d, eq, today, 30, sinceDay), 90: laneFigures(rec, o, d, eq, today, 90, sinceDay) };
}

/** How far back a record goes by `today`: its first day, the days it has had since, and the days among the last `span` with no row. */
export interface RecordReach {
  from: number;
  days: number;
  missing: number[];
}
/**
 * The market record's reach: every day the page reads leaves a row in R1 (quiet days too), so a day of it with none was not
 * recorded, in this record or in the company's own. `since`: a later first day (a company that came after the record began).
 */
export function recordReach(rec: Pick<Recorder, "r1Days" | "sinceT">, today: number, span: number, minutesPerDay: number, since = 0): RecordReach {
  const from = Math.min(today, Math.max(firstDay(rec, minutesPerDay), since));
  return { from, days: today - from, missing: gapDays(rec.r1Days, Math.max(from, today - span), today) };
}

/** The last days a market's way is read over, the days before those it is held against, and the fewest on record in each. */
export const WAY = { last: 7, before: 21, lastLeast: 5, beforeLeast: 7 } as const;
/** How much loads per truck must have moved: this share of the earlier figure and this many loads a truck, as marketlens.ts trendOf asks of Rates' own arrows. */
export const WAY_SHARE = 0.15;
export const WAY_LOADS = 0.15;

export interface MarketWay {
  /** 1 heating up, −1 cooling off, 0 steady. */
  dir: -1 | 0 | 1;
  /** Loads per truck over the last days and over the days before them, and how many days on record each figure holds. */
  last: number;
  before: number;
  lastDays: number;
  beforeDays: number;
}

/**
 * Where a market has been going: its mean loads per truck over the last WAY.last days against the WAY.before days before
 * them, from recorded days alone. Null with too few of either on record. It says what has happened and nothing else.
 */
export function marketWay(rec: Pick<Recorder, "r1Days" | "r1Weeks">, cell: number, today: number): MarketWay | null {
  const a = cityFigures(rec, cell, today, WAY.last);
  const b = cityFigures(rec, cell, today - WAY.last, WAY.before);
  if (a.days < WAY.lastLeast || b.days < WAY.beforeLeast) return null;
  const last = a.loadsPerTruck!;
  const before = b.loadsPerTruck!;
  // Means of hundredths: a move of exactly the share counts, whatever the last binary digit says.
  const e = 1e-9;
  const up = last + e >= before * (1 + WAY_SHARE) && last - before + e >= WAY_LOADS;
  const down = last * (1 + WAY_SHARE) <= before + e && before - last + e >= WAY_LOADS;
  return { dir: up ? 1 : down ? -1 : 0, last, before, lastDays: a.days, beforeDays: b.days };
}

/** A lane's key in laneRates. */
export const laneId = (o: number, d: number, eq: number): string => `${o}-${d}-${eq}`;

/**
 * The mean rate a mile each lane's loads were taken at over each span, by laneId: laneFigures' `rate` for every lane at once, in
 * one pass of R1's lane rows, which hold only the days a lane had CLEARS_MIN loads taken or more. A lane or a span not in
 * it had no such day.
 */
export function laneRates(rec: Pick<Recorder, "r1Lanes">, today: number, spans: readonly number[]): Map<string, (number | null)[]> {
  const sums = new Map<string, [number, number][]>();
  for (const x of rec.r1Lanes) {
    if (x.day >= today || x.day < today - Math.max(...spans)) continue;
    for (let i = 0; i < x.v.length; i += RL_F) {
      const k = laneId(x.v[i + RL.o]!, x.v[i + RL.d]!, x.v[i + RL.eq]!);
      let s = sums.get(k);
      if (!s) sums.set(k, (s = spans.map(() => [0, 0])));
      spans.forEach((n, j) => {
        if (x.day < today - n) return;
        s![j]![0] += x.v[i + RL.rate]! * x.v[i + RL.taken]!;
        s![j]![1] += x.v[i + RL.taken]!;
      });
    }
  }
  return new Map([...sums].map(([k, s]) => [k, s.map(([sum, n]) => (n > 0 ? sum / n / 100 : null))]));
}

// --- Bids (R3) ---------------------------------------------------------------------------------------------------------

/**
 * What came of a bid, as far as the record has it. `won`; `mine`: another truck of the company's took the load; `taken`:
 * another carrier won it at the round, at `rate`, and what put it ahead (`why`: "rate" a lower rate, one of LOST_WHY, and
 * where the record has no reason "same" for the same rate to the cent, else null); `nobody`: no carrier took it at the
 * round. A bid by hand whose load went before its round never ran in it, and the record has no row of it.
 */
export type BidEnd =
  | { kind: "won" }
  | { kind: "mine"; rate: number }
  | { kind: "taken"; winner: number; rate: number; why: "rate" | "same" | (typeof LOST_WHY)[number] | null }
  | { kind: "nobody" };

export interface BidLine {
  truck: number;
  /** The lane's cities; −1 where the load left the record without one. */
  o: number;
  d: number;
  eq: number;
  rate: number;
  /** The load's Book now then; null where it isn't on record. */
  bookNow: number | null;
  by: "you" | "dispatcher";
  end: BidEnd;
  /** A lost bid of a truck that won another load at the same round. */
  wonOther: boolean;
}
/** One cleared round's bids: how many could win (couldWin) and how many won, and the ones on this page, whether they could or not. */
export interface BidRound {
  day: number;
  /** The round's minute of that day. */
  min: number;
  round: number;
  bids: number;
  won: number;
  lines: BidLine[];
}

/**
 * Whether the bid at `i` counts in a round's count and in the win rates: not one whose truck won another load at the same
 * round (`winners`: the trucks that won one at it), nor one on a load another of the company's own trucks won.
 */
const couldWin = (v: readonly number[], i: number, me: number, winners: ReadonlySet<number> | undefined): boolean =>
  v[i + R3.result] === 1 || (v[i + R3.winner] !== me && !winners?.has(v[i + R3.truck]!));

/**
 * The company's bids round by round, the newest round first, `take` of them after the first `skip`: a round cut by a page
 * goes on on the next. Only cleared rounds are in the record. Days are read from the newest back, as far as the page needs.
 * `me`: the company's id.
 */
export function bidRounds(own: Pick<Own, "bids">, me: number, skip: number, take: number): { rounds: BidRound[]; more: boolean } {
  const rounds: BidRound[] = [];
  let seen = 0;
  for (let n = own.bids.length - 1; n >= 0; n--) {
    const { day, v } = own.bids[n]!;
    const by = new Map<number, number[]>();
    for (let i = 0; i < v.length; i += R3_F) {
      const at = by.get(v[i + R3.round]!);
      if (at) at.push(i);
      else by.set(v[i + R3.round]!, [i]);
    }
    for (const [round, at] of [...by].sort((a, b) => b[0] - a[0])) {
      if (seen >= skip + take) return { rounds, more: true };
      const wins = new Set(at.filter((i) => v[i + R3.result] === 1).map((i) => v[i + R3.truck]!));
      const cut = at.slice(Math.max(0, skip - seen), skip + take - seen);
      seen += at.length;
      if (!cut.length) continue;
      const lines = cut.map((i): BidLine => {
        const won = v[i + R3.result] === 1;
        return {
          truck: v[i + R3.truck]!,
          o: v[i + R3.o]!,
          d: v[i + R3.d]!,
          eq: v[i + R3.eq]!,
          rate: v[i + R3.rate]! / 100,
          bookNow: v[i + R3.bookNow]! > 0 ? v[i + R3.bookNow]! / 100 : null,
          by: v[i + R3.by] === 1 ? "dispatcher" : "you",
          end: endOf(v, i, me),
          wonOther: !won && wins.has(v[i + R3.truck]!),
        };
      });
      rounds.push({ day, min: v[at[0]! + R3.min]!, round, bids: at.filter((i) => couldWin(v, i, me, wins)).length, won: at.filter((i) => v[i + R3.result] === 1).length, lines });
    }
  }
  return { rounds, more: seen > skip + take };
}

function endOf(v: readonly number[], i: number, me: number): BidEnd {
  if (v[i + R3.result] === 1) return { kind: "won" };
  const winner = v[i + R3.winner]!;
  const won = v[i + R3.winRate]!;
  if (winner <= 0 || won < 0) return { kind: "nobody" };
  const rate = won / 100;
  if (winner === me) return { kind: "mine", rate };
  const mine = v[i + R3.rate]!;
  const why = v[i + R3.why]!;
  return { kind: "taken", winner, rate, why: won < mine ? "rate" : why >= 0 ? LOST_WHY[why]! : won === mine ? "same" : null };
}

export interface WinCount {
  bids: number;
  won: number;
  /** won ÷ bids; null with no bid. */
  share: number | null;
}
const winOf = (bids: number, won: number): WinCount => ({ bids, won, share: bids > 0 ? won / bids : null });

/** Where a bid's price sits against the load's Book now: these are the bands' lower edges (the last is Book now and over). */
export const PRICE_BANDS = [0, 0.8, 0.9, 0.95, 1] as const;

export interface WinRates {
  all: WinCount;
  /** By lane, `${origin}-${destination}-${trailer}`. */
  byLane: Map<string, WinCount>;
  /** By the bid as a share of Book now, one band per PRICE_BANDS edge; bids with no Book now apart. */
  byPrice: WinCount[];
  noBookNow: WinCount;
  /** Lost bids by what beat them (LOST_WHY), where it was known; and by the carrier that took the load. */
  lostWhy: Record<(typeof LOST_WHY)[number] | "rate" | "unknown", number>;
  lostTo: Map<number, number>;
}

/**
 * The company's bids over the span (R3) that could win (couldWin), by lane and by price as a share of Book now. `me`: the
 * company's id; `by`: 0 the owner's hand, 1 the dispatcher, absent both.
 */
export function winRates(own: Pick<Own, "bids">, me: number, today: number, span: number, by?: 0 | 1): WinRates {
  const from = today - span;
  const lanes = new Map<string, [number, number]>();
  const bands = PRICE_BANDS.map(() => [0, 0]);
  const none = [0, 0];
  let bids = 0;
  let won = 0;
  const lostWhy = { record: 0, nearer: 0, home: 0, rate: 0, unknown: 0 };
  const lostTo = new Map<number, number>();
  for (const d of own.bids) {
    if (d.day < from || d.day >= today) continue;
    const winners = new Map<number, Set<number>>();
    for (let i = 0; i < d.v.length; i += R3_F) {
      if (d.v[i + R3.result] !== 1) continue;
      const round = d.v[i + R3.round]!;
      winners.set(round, (winners.get(round) ?? new Set()).add(d.v[i + R3.truck]!));
    }
    for (let i = 0; i < d.v.length; i += R3_F) {
      if (by !== undefined && d.v[i + R3.by] !== by) continue;
      if (!couldWin(d.v, i, me, winners.get(d.v[i + R3.round]!))) continue;
      const w = d.v[i + R3.result] === 1 ? 1 : 0;
      bids++;
      won += w;
      const key = `${d.v[i + R3.o]}-${d.v[i + R3.d]}-${d.v[i + R3.eq]}`;
      const l = lanes.get(key) ?? [0, 0];
      l[0]++;
      l[1] += w;
      lanes.set(key, l);
      const bn = d.v[i + R3.bookNow]!;
      if (bn > 0) {
        const share = d.v[i + R3.rate]! / bn;
        let b = 0;
        for (let k = 0; k < PRICE_BANDS.length; k++) if (share >= PRICE_BANDS[k]!) b = k;
        bands[b]![0]!++;
        bands[b]![1]! += w;
      } else {
        none[0]!++;
        none[1]! += w;
      }
      if (w) continue;
      const winner = d.v[i + R3.winner]!;
      if (winner > 0) lostTo.set(winner, (lostTo.get(winner) ?? 0) + 1);
      const why = d.v[i + R3.why]!;
      // A bid beaten at a lower rate than the winner's: the price; a higher bid winning on the board's score: what the log said.
      if (why >= 0) lostWhy[LOST_WHY[why]!]++;
      else if (d.v[i + R3.winRate]! >= 0 && d.v[i + R3.winRate]! < d.v[i + R3.rate]!) lostWhy.rate++;
      else lostWhy.unknown++;
    }
  }
  return { all: winOf(bids, won), byLane: new Map([...lanes].map(([k, [b, x]]) => [k, winOf(b, x)])), byPrice: bands.map(([b, x]) => winOf(b!, x!)), noBookNow: winOf(none[0]!, none[1]!), lostWhy, lostTo };
}

/** A lane's loads that one carrier took from the company's bids: how many, the mean rate a mile it won them at, and the company's own mean bid on them (its lowest that could win, on a load with more than one). */
export interface LostLane {
  o: number;
  d: number;
  eq: number;
  loads: number;
  theirs: number;
  yours: number;
}
/** What one carrier took from the company's bids. `busy`: the loads it won where every truck of the company's that bid had won another at the same round. */
export interface LostTo {
  loads: number;
  busy: number;
  /** The most loads first. */
  lanes: LostLane[];
}

/**
 * The loads `rival` won at a round over a bid of the company's (`me`), by lane, as far back as R3 goes: a load counts once,
 * however many trucks bid on it, and only if one of those bids could have won it (couldWin). The rate each went for is the
 * one the company's own result showed. Another company's losing bid is nowhere in the record.
 */
export function loadsLostTo(own: Pick<Own, "bids">, me: number, rival: number): LostTo {
  const loads = new Map<string, { o: number; d: number; eq: number; theirs: number; yours: number | null }>();
  for (const { day, v } of own.bids) {
    const winners = new Map<number, Set<number>>();
    for (let i = 0; i < v.length; i += R3_F) {
      if (v[i + R3.result] !== 1) continue;
      const round = v[i + R3.round]!;
      winners.set(round, (winners.get(round) ?? new Set()).add(v[i + R3.truck]!));
    }
    for (let i = 0; i < v.length; i += R3_F) {
      if (v[i + R3.result] === 1 || v[i + R3.winner] !== rival || v[i + R3.winRate]! < 0) continue;
      const round = v[i + R3.round]!;
      const load = v[i + R3.load]!;
      // A load gone from the world before its row was written has no id: its round, lane and rate name it.
      const k = load > 0 ? String(load) : `${day}-${round}-${v[i + R3.o]}-${v[i + R3.d]}-${v[i + R3.eq]}-${v[i + R3.winRate]}`;
      let x = loads.get(k);
      if (!x) loads.set(k, (x = { o: v[i + R3.o]!, d: v[i + R3.d]!, eq: v[i + R3.eq]!, theirs: v[i + R3.winRate]! / 100, yours: null }));
      if (couldWin(v, i, me, winners.get(round))) x.yours = Math.min(x.yours ?? Infinity, v[i + R3.rate]! / 100);
    }
  }
  const lanes = new Map<string, LostLane>();
  let busy = 0;
  for (const x of loads.values()) {
    if (x.yours === null) {
      busy++;
      continue;
    }
    const k = laneId(x.o, x.d, x.eq);
    const l = lanes.get(k) ?? { o: x.o, d: x.d, eq: x.eq, loads: 0, theirs: 0, yours: 0 };
    lanes.set(k, { ...l, loads: l.loads + 1, theirs: l.theirs + x.theirs, yours: l.yours + x.yours });
  }
  const out = [...lanes.values()].map((l) => ({ ...l, theirs: l.theirs / l.loads, yours: l.yours / l.loads })).sort((a, b) => b.loads - a.loads || a.o - b.o || a.d - b.d || a.eq - b.eq);
  return { loads: loads.size - busy, busy, lanes: out };
}

/** What other carriers took from the company's bids over some days: at how many rounds, how many loads, and each winner's share of them, the most first. `bids`: the company's bids then, whatever came of them. */
export interface RoundsLost {
  bids: number;
  rounds: number;
  loads: number;
  to: { winner: number; loads: number }[];
}
/**
 * The loads other carriers won at a round over a bid of the company's that could have won it (couldWin), over the days from
 * `from` to the one before `to`: loadsLostTo's own count, for every winner at once. A load counts once, and nothing says what
 * another company bid and lost.
 */
export function roundsLost(own: Pick<Own, "bids">, me: number, from: number, to: number): RoundsLost {
  const loads = new Map<string, number>();
  const rounds = new Set<string>();
  let bids = 0;
  for (const { day, v } of own.bids) {
    if (day < from || day >= to) continue;
    const winners = new Map<number, Set<number>>();
    for (let i = 0; i < v.length; i += R3_F) {
      bids++;
      if (v[i + R3.result] !== 1) continue;
      const round = v[i + R3.round]!;
      winners.set(round, (winners.get(round) ?? new Set()).add(v[i + R3.truck]!));
    }
    for (let i = 0; i < v.length; i += R3_F) {
      const winner = v[i + R3.winner]!;
      const round = v[i + R3.round]!;
      if (v[i + R3.result] === 1 || winner <= 0 || v[i + R3.winRate]! < 0 || winner === me || !couldWin(v, i, me, winners.get(round))) continue;
      const load = v[i + R3.load]!;
      loads.set(load > 0 ? String(load) : `${day}-${round}-${v[i + R3.o]}-${v[i + R3.d]}-${v[i + R3.eq]}-${v[i + R3.winRate]}`, winner);
      rounds.add(`${day}-${round}`);
    }
  }
  const by = new Map<number, number>();
  for (const winner of loads.values()) by.set(winner, (by.get(winner) ?? 0) + 1);
  return { bids, rounds: rounds.size, loads: loads.size, to: [...by].map(([winner, n]) => ({ winner, loads: n })).sort((a, b) => b.loads - a.loads || a.winner - b.winner) };
}

// --- Trucks and drivers (R4, R5) ---------------------------------------------------------------------------------------

/** A delivered load on its own, from its row (R4). `gross`: what the load paid, without its `detention`; `profit` as haulFigures adds it up. */
export interface DeliveredLoad {
  load: number;
  truck: number;
  o: number;
  d: number;
  gross: number;
  detention: number;
  profit: number;
  loadedMi: number;
}
/** The loads delivered from `from` to the day before `to`, the most profit first. */
export const deliveredIn = (own: Pick<Own, "loads">, from: number, to: number): DeliveredLoad[] =>
  own.loads
    .filter((r) => r[R4.day]! >= from && r[R4.day]! < to)
    .map((r) => ({ load: r[R4.load]!, truck: r[R4.truck]!, o: r[R4.o]!, d: r[R4.d]!, gross: r[R4.gross]!, detention: r[R4.detention]!, profit: r[R4.profit]!, loadedMi: r[R4.loadedMi]! }))
    .sort((a, b) => b.profit - a.profit || a.load - b.load);

export interface HaulFigures {
  loads: number;
  gross: number;
  profit: number;
  loadedMi: number;
  emptyMi: number;
  /** Empty miles as a share of all miles; null with none. */
  emptyShare: number | null;
  /**
   * Each cost a mile over all miles, loaded and empty (FD), as the profit counts it; null with no miles. `driver` has the
   * owner's own pay in it; `lessor` is the lessor's share past the part that paid the week's lease minimum. `all` is what the
   * loads paid, detention with it, less their profit: the whole cost. `fee`, the quick pay and factoring fees, is in no profit
   * and not in `all`.
   */
  perMile: { fuel: number; tolls: number; driver: number; upkeep: number; lessor: number; settlement: number; fee: number; all: number } | null;
  onTime: number;
  /** From R5: days idle, at home and in the shop (24 hours to a day), the fixed costs over the span (FD), and days recorded. */
  idleDays: number;
  homeDays: number;
  shopDays: number;
  fixed: number;
  truckDays: number;
}

const blank = (): HaulFigures => ({ loads: 0, gross: 0, profit: 0, loadedMi: 0, emptyMi: 0, emptyShare: null, perMile: null, onTime: 0, idleDays: 0, homeDays: 0, shopDays: 0, fixed: 0, truckDays: 0 });
/** `lessor`: the whole share; `detention`: what the docks paid, no cost, kept to work the cost out. */
type Costs = { fuel: number; tolls: number; driver: number; upkeep: number; lessor: number; settlement: number; fee: number; detention: number };
const noCosts = (): Costs => ({ fuel: 0, tolls: 0, driver: 0, upkeep: 0, lessor: 0, settlement: 0, fee: 0, detention: 0 });

/** The costs a mile (HaulFigures.perMile). */
function milesCost(c: Costs, gross: number, profit: number, mi: number): HaulFigures["perMile"] {
  const all = gross + c.detention - profit;
  const plain = c.fuel + c.tolls + c.driver + c.upkeep + c.settlement;
  const lessor = Math.min(c.lessor, Math.max(0, all - plain));
  return { fuel: c.fuel / mi, tolls: c.tolls / mi, driver: c.driver / mi, upkeep: c.upkeep / mi, lessor: lessor / mi, settlement: c.settlement / mi, fee: c.fee / mi, all: all / mi };
}

function finish(m: Map<number, HaulFigures & { costs?: Costs; idleH?: number; homeH?: number; shopH?: number }>): Map<number, HaulFigures> {
  const out = new Map<number, HaulFigures>();
  for (const [k, x] of [...m].sort((a, b) => a[0] - b[0])) {
    const mi = x.loadedMi + x.emptyMi;
    const c = x.costs;
    out.set(k, {
      loads: x.loads,
      gross: x.gross,
      profit: x.profit,
      loadedMi: x.loadedMi,
      emptyMi: x.emptyMi,
      emptyShare: mi > 0 ? x.emptyMi / mi : null,
      perMile: mi > 0 && c ? milesCost(c, x.gross, x.profit, mi) : null,
      onTime: x.onTime,
      idleDays: (x.idleH ?? 0) / 24,
      homeDays: (x.homeH ?? 0) / 24,
      shopDays: (x.shopH ?? 0) / 24,
      fixed: x.fixed,
      truckDays: x.truckDays,
    });
  }
  return out;
}

/** What haulFigures counts by: the truck, its driver, who booked the load (0 the owner's hand, 1 the dispatch team), or the fleet as one (0). */
export type HaulKey = "truck" | "driver" | "by" | "fleet";

/** Who and what is the company's now, which no row says: whether a truck is in its fleet, and whether a person is its owner or on its payroll. */
export interface Ours {
  truck: (id: number) => boolean;
  person: (id: number) => boolean;
}

/**
 * The people who drove for the company, by its rows alone. R5 closes a truck's day with whoever sits in it at midnight, and
 * by the midnight of the day a truck was sold that can be the buyer's driver. So a person is taken from a load's row, or
 * from a truck day after which the truck was still the company's: it has a row on the next recorded day too, or on the last
 * one recorded it is in the fleet now.
 */
function droveForUs(own: Pick<Own, "loads" | "loadMonths" | "truckDays">, ours: Ours | undefined): Set<number> {
  const people = new Set<number>();
  for (const r of own.loads) people.add(r[R4.driver]!);
  for (const r of own.loadMonths) people.add(r[R4M.driver]!);
  const trucksOn = (d: DayRows): Set<number> => new Set(d.v.filter((_, i) => i % R5_F === R5.truck));
  own.truckDays.forEach((d, i) => {
    const next = own.truckDays[i + 1];
    const after = next ? trucksOn(next) : null;
    for (let k = 0; k < d.v.length; k += R5_F) {
      const truck = d.v[k + R5.truck]!;
      if (after ? after.has(truck) : ours?.truck(truck)) people.add(d.v[k + R5.driver]!);
    }
  });
  return people;
}

/**
 * Profit, the cost a mile split, the empty share and idle days over the span, by truck, by driver, by who booked the load or
 * for the fleet as one (`key`): from each load's row (R4) and the monthly rows of loads rolled up (a month counts when it
 * starts inside the span; its rows have no detention and no owner's pay of their own, so a cost a mile reads as it does over
 * daily rows only within R4's daily span); and the truck days (R5, with its weekly rows past R5's daily span), which name no
 * booker. By driver, a truck day counts for a person who drove for the company (droveForUs) or is its own now (`ours`), and
 * else for nobody in the seat (0).
 */
export function haulFigures(own: Pick<Own, "loads" | "loadMonths" | "truckDays" | "truckWeeks">, today: number, span: number, key: HaulKey, ours?: Ours): Map<number, HaulFigures> {
  const from = today - span;
  const pick = (r: readonly number[], c: { truck: number; driver: number; by: number }): number => (key === "fleet" ? 0 : r[c[key]]!);
  const m = new Map<number, HaulFigures & { costs: Costs; idleH: number; homeH: number; shopH: number }>();
  const at = (k: number) => {
    let x = m.get(k);
    if (!x) m.set(k, (x = { ...blank(), costs: noCosts(), idleH: 0, homeH: 0, shopH: 0 }));
    return x;
  };
  for (const r of own.loads) {
    if (r[R4.day]! < from || r[R4.day]! >= today) continue;
    const x = at(pick(r, R4));
    x.loads++;
    x.gross += r[R4.gross]!;
    x.profit += r[R4.profit]!;
    x.loadedMi += r[R4.loadedMi]!;
    x.emptyMi += r[R4.emptyMi]!;
    x.onTime += r[R4.onTime]!;
    x.costs.fuel += r[R4.fuel]!;
    x.costs.tolls += r[R4.tolls]!;
    x.costs.driver += r[R4.driverPay]! + r[R4.draw]!;
    x.costs.upkeep += r[R4.upkeep]!;
    x.costs.lessor += r[R4.lessor]!;
    x.costs.settlement += r[R4.settlement]!;
    x.costs.fee += r[R4.fee]!;
    x.costs.detention += r[R4.detention]!;
  }
  for (const r of own.loadMonths) {
    // A load is in its row or in its month, never both (a row still waiting stays a row while later ones roll up).
    const start = r[R4M.month]! * MONTH_DAYS;
    if (start < from || start >= today) continue;
    const x = at(pick(r, R4M));
    x.loads += r[R4M.loads]!;
    x.gross += r[R4M.gross]!;
    x.profit += r[R4M.profit]!;
    x.loadedMi += r[R4M.loadedMi]!;
    x.emptyMi += r[R4M.emptyMi]!;
    x.onTime += r[R4M.onTime]!;
    x.costs.fuel += r[R4M.fuel]!;
    x.costs.tolls += r[R4M.tolls]!;
    x.costs.driver += r[R4M.driverPay]!;
    x.costs.upkeep += r[R4M.upkeep]!;
    x.costs.lessor += r[R4M.lessor]!;
    x.costs.settlement += r[R4M.settlement]!;
    x.costs.fee += r[R4M.fee]!;
  }
  const firstTruckDay = own.truckDays[0]?.day ?? today;
  const crew = key === "driver" ? droveForUs(own, ours) : null;
  const seat = (id: number): number => (crew!.has(id) || ours?.person(id) ? id : 0);
  for (const d of own.truckDays) {
    if (key === "by" || d.day < from || d.day >= today) continue;
    for (let i = 0; i < d.v.length; i += R5_F) {
      const x = at(key === "fleet" ? 0 : key === "driver" ? seat(d.v[i + R5.driver]!) : d.v[i + R5.truck]!);
      x.idleH += d.v[i + R5.idle]!;
      x.homeH += d.v[i + R5.home]!;
      x.shopH += d.v[i + R5.shop]!;
      x.fixed += d.v[i + R5.fixed]!;
      x.truckDays++;
    }
  }
  // Weekly truck rows carry no driver: they count by truck and for the fleet only.
  if (key === "truck" || key === "fleet")
    for (const r of own.truckWeeks) {
      const start = r[R5W.week]! * 7;
      if (start < from || start >= firstTruckDay) continue;
      const x = at(key === "fleet" ? 0 : r[R5W.truck]!);
      x.idleH += r[R5W.idle]!;
      x.homeH += r[R5W.home]!;
      x.shopH += r[R5W.shop]!;
      x.fixed += r[R5W.fixed]!;
      x.truckDays += r[R5W.days]!;
    }
  return finish(m);
}

// --- Payers (R4) -------------------------------------------------------------------------------------------------------

/** One payer's loads and its paper to the company, by exact days: the loads by the day delivered, the paper by the day it was settled. */
export interface PayerFigures {
  /** The loads delivered in the span, what they paid, and FD a loaded mile; null with no miles. `spot`: those paid for on delivery (the lessor, the factor or quick pay), which leave no paper to wait for. */
  loads: number;
  gross: number;
  payPerMile: number | null;
  spot: number;
  /** The paper settled in the span: paid (`late` of it after its due day, or held back first), and lost when its payer was wound up. */
  paid: number;
  late: number;
  lost: number;
  lostFd: number;
  /** Late or lost as a share of paid or lost; mean days from delivery to pay over what was paid. Null with none. */
  lateShare: number | null;
  daysToPay: number | null;
  /** Paper that went to a factor in the span before it was settled: cashed early, or taken at a restart. */
  sold: number;
  /** Paper not settled yet, whenever it was delivered, held back or still to come due. */
  open: number;
}

/**
 * The day an invoice's money came in, from its row (paid, and with no part of it held back before): the midnight that ends the
 * day the recorder wrote, since the engine settles paper as a day closes (receivables.ts) and the recorder names the day
 * that closed. So an invoice paid when it was due has its due day here. The rest of a held-back one carries the day it came.
 */
const moneyDay = (r: readonly number[]): number => (r[R4.owedHeld]! > 0 ? r[R4.paidDay]! : r[R4.paidDay]! + 1);

/**
 * By payer over the span (company id; 0 for the game's own shippers; −1 for quick pay, whose pay card names no payer), from
 * each load's row (R4). A payer with paper still open is in it whatever the span.
 */
export function payerFigures(own: Pick<Own, "loads">, today: number, span: number): Map<number, PayerFigures> {
  const m = new Map<number, PayerFigures & { mi: number; days: number }>();
  const at = (p: number) => {
    let x = m.get(p);
    if (!x) m.set(p, (x = { loads: 0, gross: 0, payPerMile: null, spot: 0, paid: 0, late: 0, lost: 0, lostFd: 0, lateShare: null, daysToPay: null, sold: 0, open: 0, mi: 0, days: 0 }));
    return x;
  };
  const inSpan = (day: number): boolean => day >= today - span && day < today;
  for (const r of own.loads) {
    const p = r[R4.payer]!;
    const paid = r[R4.paid]!;
    const held = r[R4.recv]! > 0;
    if (inSpan(r[R4.day]!)) {
      const x = at(p);
      x.loads++;
      x.gross += r[R4.gross]!;
      x.mi += r[R4.loadedMi]!;
      if (!held) x.spot++;
    }
    if (!held) continue;
    if (paid === PAID.waiting || paid === PAID.heldBack) {
      at(p).open++;
      continue;
    }
    if (paid === PAID.paid) {
      const day = moneyDay(r);
      if (!inSpan(day)) continue;
      const x = at(p);
      x.paid++;
      x.days += day - r[R4.day]!;
      if (r[R4.owedHeld]! > 0 || day > r[R4.dueDay]!) x.late++;
      continue;
    }
    if (!inSpan(r[R4.paidDay]!)) continue;
    if (paid === PAID.lost) {
      const x = at(p);
      x.lost++;
      x.lostFd += r[R4.owedHeld]!;
    } else if (paid === PAID.sold) at(p).sold++;
  }
  const out = new Map<number, PayerFigures>();
  for (const [p, { mi, days, ...x }] of [...m].sort((a, b) => a[0] - b[0])) {
    const n = x.paid + x.lost;
    out.set(p, { ...x, payPerMile: mean(x.gross, mi), daysToPay: mean(days, x.paid), lateShare: n > 0 ? (x.late + x.lost) / n : null });
  }
  return out;
}

// --- Cash (R6) ---------------------------------------------------------------------------------------------------------

export interface CashDay {
  day: number;
  cash: number;
  reserve: number;
  owedTo: number;
  owedBy: number;
}

/** The cash line in full, oldest first, and the first day it has: the days before it are a gap. */
export function cashLine(own: Pick<Own, "cash">): { days: CashDay[]; fromDay: number | null } {
  const days: CashDay[] = [];
  for (let i = 0; i < own.cash.length; i += R6_F) days.push({ day: own.cash[i + R6.day]!, cash: own.cash[i + R6.cash]!, reserve: own.cash[i + R6.reserve]!, owedTo: own.cash[i + R6.owedTo]!, owedBy: own.cash[i + R6.owedBy]! });
  return { days, fromDay: days[0]?.day ?? null };
}

/** What a company is owed less what it owes at the end of each day on record (`net`), and what it owes (`owes`). */
export const owedEnds = (own: Pick<Own, "cash">): Map<number, { net: number; owes: number }> => new Map(cashLine(own).days.map((d) => [d.day, { net: d.owedTo - d.owedBy, owes: d.owedBy }]));

/** The cash line over a span: what a screen draws, with the days nobody recorded named and never drawn as zero. */
export interface CashSpan {
  /** The span's first day, and how many days it covers with today. */
  from: number;
  days: number;
  /** The days on record in it, oldest first, in runs of days next to each other: between two runs lie missing days. */
  runs: CashDay[][];
  /** The days of it before today with no row. */
  missing: number[];
  /** Whether the record holds days before the span. */
  older: boolean;
}

/**
 * The last `span` game days of the cash line with today (null: from the company's first day), `since` being that first
 * day. A company younger than the span has its own days alone.
 */
export function cashSpan(own: Pick<Own, "cash"> | null, today: number, since: number, span: number | null): CashSpan {
  const all = own ? cashLine(own).days.filter((d) => d.day < today) : [];
  const first = Math.min(since, all[0]?.day ?? today, today);
  const from = span === null ? first : Math.max(first, today - span + 1);
  const runs: CashDay[][] = [];
  const missing: number[] = [];
  let next = from;
  for (const d of all) {
    if (d.day < from) continue;
    for (; next < d.day; next++) missing.push(next);
    const run = runs.at(-1);
    if (run && run.at(-1)!.day === d.day - 1) run.push(d);
    else runs.push([d]);
    next = d.day + 1;
  }
  for (; next < today; next++) missing.push(next);
  return { from, days: today - from + 1, runs, missing, older: all.length > 0 && all[0]!.day < from };
}

// --- The lot (R8) ------------------------------------------------------------------------------------------------------

export interface LotGone {
  listing: number;
  kind: "repossession" | "woundUp";
  /** As the listing showed them when first seen. */
  tier: (typeof TIERS)[number] | null;
  trailer: number;
  odometer: number;
  listedDay: number;
  /** The day it was gone from the lot (sold or taken off: the lot doesn't say), and its ask then and when first seen. */
  goneDay: number;
  lastAsk: number;
  firstAsk: number;
}

/** The listings gone from the lot, oldest first; `tier` and `kind` filter. */
export function lotGone(rec: Pick<Recorder, "lot">, tier?: (typeof TIERS)[number], kind?: LotGone["kind"]): LotGone[] {
  const out: LotGone[] = [];
  for (const r of rec.lot) {
    const s: LotGone = {
      listing: r[R8.listing]!,
      kind: r[R8.kind] === 0 ? "repossession" : "woundUp",
      tier: TIERS[r[R8.tier]!] ?? null,
      trailer: r[R8.trailer]!,
      odometer: r[R8.odometer]!,
      listedDay: r[R8.listedDay]!,
      goneDay: r[R8.goneDay]!,
      lastAsk: r[R8.lastAsk]!,
      firstAsk: r[R8.firstAsk]!,
    };
    if ((tier === undefined || s.tier === tier) && (kind === undefined || s.kind === kind)) out.push(s);
  }
  return out;
}

/** The lot in brief: how many listings went, the median last ask, and the mean days from listing to gone. */
export function lotSummary(gone: readonly LotGone[]): { n: number; median: number | null; daysOnLot: number | null } {
  const p = gone.map((s) => s.lastAsk).sort((a, b) => a - b);
  const median = p.length ? (p.length % 2 ? p[(p.length - 1) / 2]! : (p[p.length / 2 - 1]! + p[p.length / 2]!) / 2) : null;
  return { n: gone.length, median, daysOnLot: mean(gone.reduce((s, x) => s + (x.goneDay - x.listedDay), 0), gone.length) };
}

// --- Gaps --------------------------------------------------------------------------------------------------------------

/** The first game day the records cover in full; days before it are a gap (the day the recorder began may be partial). */
export const recordedFrom = (rec: Pick<Recorder, "sinceT">, minutesPerDay: number): number => {
  const d = firstDay(rec, minutesPerDay);
  return rec.sinceT % minutesPerDay === 0 ? d : d + 1;
};

/** The days of a record's daily rows inside [from, to): a day with no row there is a gap. */
export function gapDays(rows: readonly DayRows[], from: number, to: number): number[] {
  const have = new Set(rows.map((d) => d.day));
  const out: number[] = [];
  for (let d = from; d < to; d++) if (!have.has(d)) out.push(d);
  return out;
}

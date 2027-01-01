import { HOW, LOST_WHY, MONTH_DAYS, R1, R1_F, R1W_DAYS, R2, R2_F, R3, R3_F, R4, R4M, R5, R5_F, R5W, R6, R6_F, R7, R8, RL, RL_F, TIERS, type DayRows, type Own, type Recorder } from "./recorder.js";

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

// --- Bids (R3) ---------------------------------------------------------------------------------------------------------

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

/** The company's bids over the span (R3), by lane and by price as a share of Book now. `by`: 0 the owner's hand, 1 the dispatcher, absent both. */
export function winRates(own: Pick<Own, "bids">, today: number, span: number, by?: 0 | 1): WinRates {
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
    for (let i = 0; i < d.v.length; i += R3_F) {
      if (by !== undefined && d.v[i + R3.by] !== by) continue;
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

// --- Trucks and drivers (R4, R5) ---------------------------------------------------------------------------------------

export interface HaulFigures {
  loads: number;
  gross: number;
  profit: number;
  loadedMi: number;
  emptyMi: number;
  /** Empty miles as a share of all miles; null with none. */
  emptyShare: number | null;
  /** Each cost a mile over all miles, loaded and empty (FD); null with no miles. */
  perMile: { fuel: number; tolls: number; driver: number; upkeep: number; lessor: number; settlement: number; fee: number } | null;
  onTime: number;
  /** From R5: days idle, at home and in the shop (24 hours to a day), the fixed costs over the span (FD), and days recorded. */
  idleDays: number;
  homeDays: number;
  shopDays: number;
  fixed: number;
  truckDays: number;
}

const blank = (): HaulFigures => ({ loads: 0, gross: 0, profit: 0, loadedMi: 0, emptyMi: 0, emptyShare: null, perMile: null, onTime: 0, idleDays: 0, homeDays: 0, shopDays: 0, fixed: 0, truckDays: 0 });
type Costs = { fuel: number; tolls: number; driver: number; upkeep: number; lessor: number; settlement: number; fee: number };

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
      perMile: mi > 0 && c ? { fuel: c.fuel / mi, tolls: c.tolls / mi, driver: c.driver / mi, upkeep: c.upkeep / mi, lessor: c.lessor / mi, settlement: c.settlement / mi, fee: c.fee / mi } : null,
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

/**
 * Profit, the cost a mile split, the empty share and idle days over the span, by truck (`key` "truck") or by driver
 * ("driver"): from each load's row (R4) and the monthly rows of loads rolled up (a month counts when it starts inside the
 * span); and the truck days (R5, with its weekly rows past R5's daily span).
 */
export function haulFigures(own: Pick<Own, "loads" | "loadMonths" | "truckDays" | "truckWeeks">, today: number, span: number, key: "truck" | "driver"): Map<number, HaulFigures> {
  const from = today - span;
  const m = new Map<number, HaulFigures & { costs: Costs; idleH: number; homeH: number; shopH: number }>();
  const at = (k: number) => {
    let x = m.get(k);
    if (!x) m.set(k, (x = { ...blank(), costs: { fuel: 0, tolls: 0, driver: 0, upkeep: 0, lessor: 0, settlement: 0, fee: 0 }, idleH: 0, homeH: 0, shopH: 0 }));
    return x;
  };
  for (const r of own.loads) {
    if (r[R4.day]! < from || r[R4.day]! >= today) continue;
    const x = at(key === "truck" ? r[R4.truck]! : r[R4.driver]!);
    x.loads++;
    x.gross += r[R4.gross]!;
    x.profit += r[R4.profit]!;
    x.loadedMi += r[R4.loadedMi]!;
    x.emptyMi += r[R4.emptyMi]!;
    x.onTime += r[R4.onTime]!;
    x.costs.fuel += r[R4.fuel]!;
    x.costs.tolls += r[R4.tolls]!;
    x.costs.driver += r[R4.driverPay]!;
    x.costs.upkeep += r[R4.upkeep]!;
    x.costs.lessor += r[R4.lessor]!;
    x.costs.settlement += r[R4.settlement]!;
    x.costs.fee += r[R4.fee]!;
  }
  for (const r of own.loadMonths) {
    // A load is in its row or in its month, never both (a row still waiting stays a row while later ones roll up).
    const start = r[R4M.month]! * MONTH_DAYS;
    if (start < from || start >= today) continue;
    const x = at(key === "truck" ? r[R4M.truck]! : r[R4M.driver]!);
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
  for (const d of own.truckDays) {
    if (d.day < from || d.day >= today) continue;
    for (let i = 0; i < d.v.length; i += R5_F) {
      const x = at(key === "truck" ? d.v[i + R5.truck]! : d.v[i + R5.driver]!);
      x.idleH += d.v[i + R5.idle]!;
      x.homeH += d.v[i + R5.home]!;
      x.shopH += d.v[i + R5.shop]!;
      x.fixed += d.v[i + R5.fixed]!;
      x.truckDays++;
    }
  }
  // Weekly truck rows carry no driver: they count by truck only.
  if (key === "truck")
    for (const r of own.truckWeeks) {
      const start = r[R5W.week]! * 7;
      if (start < from || start >= firstTruckDay) continue;
      const x = at(r[R5W.truck]!);
      x.idleH += r[R5W.idle]!;
      x.homeH += r[R5W.home]!;
      x.shopH += r[R5W.shop]!;
      x.fixed += r[R5W.fixed]!;
      x.truckDays += r[R5W.days]!;
    }
  return finish(m);
}

// --- Payers (R4, R7) ---------------------------------------------------------------------------------------------------

export interface PayerFigures {
  paid: number;
  onTime: number;
  late: number;
  lost: number;
  /** Late as a share of what was paid or lost; mean days from delivery to pay; FD a loaded mile from R4's rows in the span. */
  lateShare: number | null;
  daysToPay: number | null;
  payPerMile: number | null;
  lateLoads: number;
}

/** By payer (company id; 0 for the NPC shippers; −1 for loads paid at delivery, which name none), over the weeks that end in the span. */
export function payerFigures(own: Pick<Own, "payers" | "loads">, today: number, span: number): Map<number, PayerFigures> {
  const fromWeek = Math.floor((today - span) / 7);
  const m = new Map<number, { onTime: number; late: number; lost: number; days: number; lateLoads: number; gross: number; mi: number }>();
  const at = (p: number) => {
    let x = m.get(p);
    if (!x) m.set(p, (x = { onTime: 0, late: 0, lost: 0, days: 0, lateLoads: 0, gross: 0, mi: 0 }));
    return x;
  };
  for (const r of own.payers) {
    if (r[R7.week]! < fromWeek || r[R7.week]! * 7 >= today) continue;
    const x = at(r[R7.payer]!);
    x.onTime += r[R7.onTime]!;
    x.late += r[R7.late]!;
    x.lost += r[R7.lost]!;
    x.days += r[R7.daysSum]!;
    x.lateLoads += r[R7.lateLoads]!;
  }
  for (const r of own.loads) {
    if (r[R4.day]! < today - span || r[R4.day]! >= today) continue;
    const x = at(r[R4.payer]!);
    x.gross += r[R4.gross]!;
    x.mi += r[R4.loadedMi]!;
  }
  const out = new Map<number, PayerFigures>();
  for (const [p, x] of [...m].sort((a, b) => a[0] - b[0])) {
    const paid = x.onTime + x.late;
    out.set(p, { paid, onTime: x.onTime, late: x.late, lost: x.lost, lateShare: paid + x.lost > 0 ? (x.late + x.lost) / (paid + x.lost) : null, daysToPay: mean(x.days, paid), payPerMile: mean(x.gross, x.mi), lateLoads: x.lateLoads });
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

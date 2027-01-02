import "./seed.js";
import { describe, expect, it } from "vitest";
import { bidRounds, cashLine, cellOf, cityFigures, citySpans, haulFigures, laneFigures, lotGone, lotSummary, payerFigures, postedToday, PRICE_BANDS, winRates } from "../src/pro/readers.js";
import { capRecords, HOW, PAID, R1, R1_DAILY_DAYS, R1_F, R1_WEEKS, R2_DAYS, R2_F, R3, R3_F, R4, R4_DAILY_DAYS, R4_F, R4M, R5, R5_DAILY_DAYS, R5_F, R6_F, R7, R7_F, R8, R8_F, type Own, type Recorder } from "../src/pro/recorder.js";

/**
 * The recorder's readers and caps (pro/readers.ts, pro/recorder.ts capRecords) on records made here, so each figure can be
 * worked out by hand: a span ends the day before `today`; days with no record are gaps, never zeros; a record past its daily
 * span rolls into weeks or months and its totals stay.
 */
const CELLS = 6; // two cities × three trailers
const own = (): Own => ({ bids: [], bidRound: 0, loads: [], loadMonths: [], waiting: [], truckDays: [], truckWeeks: [], truckOpen: new Map(), cash: [], payers: [] });
const rec = (): Recorder => ({ sinceT: 0, seenNext: 1, pending: [], open: new Map(), booked: 0, bookedSum: 0, r1Open: new Map(), laneOpen: new Map(), r1Days: [], r1Weeks: [], r1Lanes: [], r1WeekSum: null, r2: [], lotSeen: 0, lotWatch: [], lot: [], own: new Map() });

/**
 * A market day: in cell 1 (city 0, reefer), posted = 10, taken = day % 8, lost 1, rates 200 and 180 + day % 3 cents (the
 * taken rate kept only on a day of 5 loads taken or more, as the recorder keeps it), ratio 50 + day % 10, reload 80, idle 2.
 */
const takenOf = (day: number): number => day % 8;
const ratedOf = (day: number): number => (takenOf(day) >= 5 ? takenOf(day) : 0);
function marketDay(day: number): number[] {
  const v = new Array<number>(CELLS * R1_F).fill(0);
  const p = 1 * R1_F;
  v[p + R1.posted] = 10;
  v[p + R1.taken] = takenOf(day);
  v[p + R1.lost] = 1;
  v[p + R1.postedRate] = 200;
  v[p + R1.takenRate] = ratedOf(day) ? 180 + (day % 3) : 0;
  v[p + R1.rated] = ratedOf(day);
  v[p + R1.ratio] = 50 + (day % 10);
  v[p + R1.reload] = 80;
  v[p + R1.idle] = 2;
  return v;
}

function loadRow(day: number, truck: number, driver: number, extra: Partial<Record<keyof typeof R4, number>> = {}): number[] {
  const x = new Array<number>(R4_F).fill(0);
  Object.assign(x, { [R4.day]: day, [R4.truck]: truck, [R4.driver]: driver, [R4.by]: 1, [R4.payer]: 9, [R4.loadedMi]: 500, [R4.emptyMi]: 100, [R4.gross]: 1500, [R4.fuel]: 300, [R4.tolls]: 30, [R4.driverPay]: 240, [R4.upkeep]: 60, [R4.profit]: 800, [R4.onTime]: 1, [R4.paid]: 1, [R4.paidDay]: day, [R4.dueDay]: -1 });
  for (const [k, v] of Object.entries(extra)) x[R4[k as keyof typeof R4]] = v!;
  return x;
}

describe("market readers (R1, R2)", () => {
  it("a city's figures over 7, 30 and 90 days, weighted by loads, with the days before the records a gap", () => {
    const r = rec();
    for (let d = 50; d < 100; d++) r.r1Days.push({ day: d, v: marketDay(d) });
    const s = citySpans(r, cellOf(0, 1), 100);
    expect(s[7]).toMatchObject({ days: 7, gapDays: 0, posted: 70, lost: 7, postedRate: 2, idle: 2 });
    const week = [93, 94, 95, 96, 97, 98, 99];
    expect(s[7].taken).toBe(week.reduce((a, d) => a + takenOf(d), 0));
    // The taken rate over the days it was kept only, weighted by their loads; the other days' loads count as taken, unrated.
    const rated = week.reduce((a, d) => a + ratedOf(d), 0);
    expect(s[7].rated).toBe(rated);
    expect(rated).toBeLessThan(s[7].taken);
    const takenSum = week.reduce((a, d) => a + ratedOf(d) * (180 + (d % 3)), 0);
    expect(s[7].takenRate).toBeCloseTo(takenSum / rated / 100, 10);
    expect(s[7].loadsPerTruck).toBeCloseTo([93, 94, 95, 96, 97, 98, 99].reduce((a, d) => a + 50 + (d % 10), 0) / 7 / 100, 10);
    // Fifty days recorded: the 90-day span has forty days of gap, and its averages are over the fifty.
    expect(s[90]).toMatchObject({ days: 50, gapDays: 40, posted: 500 });
    // Another cell: nothing posted there, so no rate, never a rate of zero.
    expect(cityFigures(r, cellOf(1, 2), 100, 7)).toMatchObject({ posted: 0, postedRate: null, takenRate: null, rated: 0, loadsPerTruck: 0 });
  });

  it("past its daily span R1 rolls into weeks, and a long span reads the same totals", () => {
    const r = rec();
    for (let d = 0; d < 400; d++) r.r1Days.push({ day: d, v: marketDay(d) });
    const before = cityFigures(r, cellOf(0, 1), 400, 400);
    capRecords(r, 400);
    expect(r.r1Days[0]!.day).toBe(400 - R1_DAILY_DAYS);
    expect(r.r1Weeks.reduce((s, x) => s + x.v[0]!, 0)).toBe(400 - R1_DAILY_DAYS);
    const after = cityFigures(r, cellOf(0, 1), 400, 400);
    expect(after).toMatchObject({ days: 400, gapDays: 0, posted: before.posted, taken: before.taken, rated: before.rated, lost: before.lost, idle: before.idle });
    expect(after.postedRate).toBe(before.postedRate);
    // Means kept to the cent and the hundredth: within rounding of the daily figures.
    expect(Math.abs(after.takenRate! - before.takenRate!)).toBeLessThan(0.01);
    expect(Math.abs(after.loadsPerTruck! - before.loadsPerTruck!)).toBeLessThan(0.01);
    // Weeks past R1_WEEKS go.
    const long = rec();
    for (let d = 0; d < 1200; d++) {
      long.r1Days.push({ day: d, v: marketDay(d) });
      capRecords(long, d + 1);
    }
    expect(long.r1Weeks.length).toBe(R1_WEEKS);
    expect(long.r1Days.length).toBe(R1_DAILY_DAYS);
  });

  it("a lane's clears: the rate from the lane's kept days, the ceiling and Book now, the share of Book now, how they were taken; R2 keeps its days", () => {
    const r = rec();
    const row = (how: number, o: number, d: number, eq: number, bookNow: number) => [6, how, o, d, eq, 300, bookNow, 4];
    for (let day = 0; day < 100; day++) {
      r.r2.push({ day, v: [...row(HOW.round, 1, 2, 0, 250), ...row(HOW.bookNow, 1, 2, 0, 250), ...row(HOW.round, 2, 1, 0, 200)] });
      // R1's lane rows: lane 1→2 van kept on even days (6 clears at 225), lane 2→1 never.
      if (day % 2 === 0) r.r1Lanes.push({ day, v: [1, 2, 0, 6, 225] });
    }
    const f = laneFigures(r, 1, 2, 0, 100, 7, 0);
    // Days 93 to 99: R2's 14 clears; the rate from the three even days' 18.
    expect(f).toMatchObject({ days: 7, gapDays: 0, clears: 14, byHow: { round: 7, bookNow: 7 }, rate: 2.25, rated: 18, ceiling: 3, bookNow: 2.5 });
    expect(f.ofBookNow).toBeCloseTo(0.9, 10);
    expect(laneFigures(r, 1, 2, -1, 100, 7, 0).clears).toBe(14);
    // A lane whose days never had enough clears: clears counted, no rate.
    expect(laneFigures(r, 2, 1, 0, 100, 7, 0)).toMatchObject({ clears: 7, rate: null, rated: 0, ofBookNow: null });
    expect(r2Rows(r)).toBe(300);
    capRecords(r, 100);
    expect(r.r2[0]!.day).toBe(100 - R2_DAYS);
    expect(r.r1Lanes[0]!.day).toBe(100 - R2_DAYS);
    // Days past R2's span, or before the recorder began, are gaps.
    const g = laneFigures(r, 1, 2, 0, 100, 180, 0);
    expect(g.days).toBe(R2_DAYS);
    expect(g.gapDays).toBe(180 - R2_DAYS);
    expect(laneFigures(r, 1, 2, 0, 100, 180, 30).days).toBe(70);
  });
});

const r2Rows = (r: Recorder): number => r.r2.reduce((s, d) => s + d.v.length / R2_F, 0);

describe("today's posted rate (R1's open day)", () => {
  it("is the mean first price of the cell's loads posted today, and nothing before the first or from another day", () => {
    const r = rec();
    // The open day's five numbers a cell: posted, taken, lost, the posted rates' sum and the taken rates', in cents.
    const a = new Array<number>(CELLS * 5).fill(0);
    a.splice(5, 5, 4, 2, 1, 1_010, 470);
    r.r1Open.set(12, a);
    expect(postedToday(r, cellOf(0, 1), 12)!.rate).toBeCloseTo(2.525, 10);
    expect(postedToday(r, cellOf(0, 1), 12)!.loads).toBe(4);
    expect([postedToday(r, cellOf(0, 0), 12), postedToday(r, cellOf(0, 2), 12), postedToday(r, cellOf(0, 1), 13), postedToday(rec(), 0, 12)]).toEqual([null, null, null, null]);
  });
});

describe("bid readers (R3)", () => {
  it("win rate by lane and by price as a share of Book now, and what beat the bids lost", () => {
    const o = own();
    const ME = 7;
    const bid = (truck: number, o_: number, d: number, rate: number, bookNow: number, won: boolean, winRate: number, winner: number, why: number, by: 0 | 1, round = 1) => {
      const x = new Array<number>(R3_F).fill(0);
      Object.assign(x, { [R3.o]: o_, [R3.d]: d, [R3.eq]: 0, [R3.rate]: rate, [R3.bookNow]: bookNow, [R3.result]: won ? 1 : 0, [R3.winRate]: winRate, [R3.winner]: winner, [R3.why]: why, [R3.by]: by, [R3.round]: round, [R3.truck]: truck });
      return x;
    };
    o.bids.push({ day: 10, v: [...bid(1, 1, 2, 200, 250, true, 200, ME, -1, 1), ...bid(2, 1, 2, 240, 250, false, 230, 5, -1, 1), ...bid(3, 1, 2, 260, 250, false, 270, 5, 1, 0), ...bid(4, 3, 4, 100, 0, false, -1, 0, -1, 1)] });
    const x = winRates(o, ME, 11, 7);
    expect(x.all).toEqual({ bids: 4, won: 1, share: 0.25 });
    expect(x.byLane.get("1-2-0")).toEqual({ bids: 3, won: 1, share: 1 / 3 });
    expect(x.byLane.get("3-4-0")).toEqual({ bids: 1, won: 0, share: 0 });
    // 200/250 = 0.8; 240/250 = 0.96; 260/250 = 1.04: bands from PRICE_BANDS.
    const band = (share: number): number => PRICE_BANDS.reduce<number>((b, edge, i) => (share >= edge ? i : b), 0);
    expect(x.byPrice[band(0.8)]).toEqual({ bids: 1, won: 1, share: 1 });
    expect(x.byPrice[band(0.96)]).toEqual({ bids: 1, won: 0, share: 0 });
    expect(x.byPrice[band(1.04)]).toEqual({ bids: 1, won: 0, share: 0 });
    expect(x.noBookNow).toEqual({ bids: 1, won: 0, share: 0 });
    expect(x.lostWhy).toEqual({ record: 0, nearer: 1, home: 0, rate: 1, unknown: 1 });
    expect(x.lostTo.get(5)).toBe(2);
    expect(winRates(o, ME, 11, 7, 0).all.bids).toBe(1);
    // Outside the span: nothing, and no share.
    expect(winRates(o, ME, 30, 7).all).toEqual({ bids: 0, won: 0, share: null });
    // Bids that couldn't win any more are in no count: truck 1's other bids at the round it won, whoever took the load or
    // nobody, and truck 2's bid on the load truck 1 won. Truck 1's bid at the next round could, and is.
    o.bids.push({ day: 10, v: [...bid(1, 5, 6, 260, 250, false, 230, 5, -1, 1), ...bid(1, 5, 6, 260, 250, false, -1, 0, -1, 1), ...bid(2, 1, 2, 210, 250, false, 200, ME, -1, 1)] });
    o.bids = [{ day: 10, v: o.bids.flatMap((d) => d.v) }];
    expect(winRates(o, ME, 11, 7)).toEqual(x);
    // The hand's bid wins for the truck, so its dispatcher's bid at the round is out of the dispatcher's own count too.
    const two = own();
    two.bids.push({ day: 10, v: [...bid(1, 1, 2, 200, 250, true, 200, ME, -1, 0), ...bid(1, 1, 2, 240, 250, false, 230, 5, -1, 1), ...bid(1, 1, 2, 240, 250, false, 230, 5, -1, 1, 2)] });
    expect(winRates(two, ME, 11, 7, 1).all).toEqual({ bids: 1, won: 0, share: 0 });
    // A round's own count is the same one, and its list still has every bid.
    const rounds = bidRounds(o, ME, 0, 99).rounds;
    expect(rounds.map((r) => [r.won, r.bids, r.lines.length])).toEqual([[x.all.won, x.all.bids, 7]]);
    expect(bidRounds(two, ME, 0, 99).rounds.map((r) => [r.won, r.bids, r.lines.length])).toEqual([[0, 1, 1], [1, 1, 2]]);
  });
});

describe("truck and driver readers (R4, R5)", () => {
  it("profit, the cost a mile split, the empty share and idle days, by truck and by driver", () => {
    const o = own();
    o.loads.push(loadRow(5, 1, 11), loadRow(6, 1, 11), loadRow(6, 2, 12, { emptyMi: 0, profit: 500, onTime: 0 }));
    const v: number[] = [];
    v.push(1, 11, 10, 2, 12, 0, 0, 600, 30, 0);
    v.push(2, 12, 0, 0, 0, 0, 24, 0, 30, 0);
    o.truckDays.push({ day: 6, v });
    const t = haulFigures(o, 7, 7, "truck");
    expect(t.get(1)).toMatchObject({ loads: 2, gross: 3000, profit: 1600, loadedMi: 1000, emptyMi: 200, onTime: 2, idleDays: 0.5, shopDays: 0, fixed: 30, truckDays: 1 });
    expect(t.get(1)!.emptyShare).toBeCloseTo(200 / 1200, 10);
    expect(t.get(1)!.perMile!.fuel).toBeCloseTo(600 / 1200, 10);
    expect(t.get(2)).toMatchObject({ loads: 1, profit: 500, emptyShare: 0, shopDays: 1 });
    const d = haulFigures(o, 7, 7, "driver");
    expect([...d.keys()]).toEqual([11, 12]);
    expect(d.get(11)!.idleDays).toBe(0.5);
  });

  it("R4 rolls into months past its daily span, R5 into weeks, and the totals stay; paper still waiting stays a row", () => {
    const o = own();
    const today = R4_DAILY_DAYS + 40;
    for (let day = 0; day < today; day++) o.loads.push(loadRow(day, 1 + (day % 2), 20 + (day % 2), day === 30 ? { paid: PAID.waiting, paidDay: -1, recv: 77 } : {}));
    o.waiting.push(77);
    for (let day = 0; day < today; day++) o.truckDays.push({ day, v: [1, 20, 8, 4, 6, 4, 2, 400, 25, 3] });
    const before = haulFigures(o, today, today, "truck");
    const r = rec();
    r.own.set(1, o);
    capRecords(r, today);
    // Every settled row past the span rolled into its month; the waiting one stays a row, and the rows after it roll too.
    expect(o.loads[0]![R4.day]).toBe(30);
    expect(o.loads[1]![R4.day]).toBe(40);
    expect(o.loadMonths.reduce((s, m) => s + m[R4M.loads]!, 0)).toBe(39);
    expect(o.truckDays[0]!.day).toBe(today - R5_DAILY_DAYS);
    const after = haulFigures(o, today, today, "truck");
    // Months and weeks count when they start inside the span: the whole span here, so every load and every truck day.
    for (const k of [1, 2]) expect(after.get(k)?.loads).toBe(before.get(k)?.loads);
    expect(after.get(1)!.profit).toBe(before.get(1)!.profit);
    expect(after.get(1)!.idleDays).toBe(before.get(1)!.idleDays);
    expect(after.get(1)!.truckDays).toBe(today);
    // Once it is paid, it rolls too.
    o.loads[0]![R4.paid] = PAID.paid;
    capRecords(r, today);
    expect(o.loads[0]![R4.day]).toBe(today - R4_DAILY_DAYS);
  });

  it("a held-back row that never settles stays a row for twice the span, then rolls up as still held; R4 stays bounded", () => {
    const o = own();
    const r = rec();
    r.own.set(1, o);
    // A load held back by its payer on day 10, the rest never paid; then a settled load a day for three spans.
    o.loads.push(loadRow(10, 1, 20, { paid: PAID.heldBack, paidDay: -1, recv: 5, owedHeld: 400 }));
    o.waiting.push(5);
    let most = 0;
    for (let day = 11; day < 10 + 3 * R4_DAILY_DAYS; day++) {
      o.loads.push(loadRow(day, 1, 20));
      capRecords(r, day + 1);
      most = Math.max(most, o.loads.length);
    }
    // At most a span of rows and the held one, never every load.
    expect(most).toBeLessThanOrEqual(R4_DAILY_DAYS + 2);
    expect(o.loads.some((x) => x[R4.recv] === 5)).toBe(false);
    expect(o.waiting).toEqual([]);
    expect(o.loadMonths.reduce((s, m) => s + m[R4M.stillHeld]!, 0)).toBe(1);
    // Every load is still counted, in its rows or its month.
    expect(o.loadMonths.reduce((s, m) => s + m[R4M.loads]!, 0) + o.loads.length).toBe(3 * R4_DAILY_DAYS);
  });
});

describe("payer, cash and lot readers (R7, R6, R8)", () => {
  it("days to pay and the share paid late by payer, with pay a mile from the loads", () => {
    const o = own();
    const p = (week: number, payer: number, onTime: number, late: number, lost: number, days: number, lateLoads: number) => {
      const x = new Array<number>(R7_F).fill(0);
      Object.assign(x, { [R7.week]: week, [R7.payer]: payer, [R7.onTime]: onTime, [R7.late]: late, [R7.lost]: lost, [R7.daysSum]: days, [R7.lateLoads]: lateLoads });
      return x;
    };
    o.payers.push(p(1, 9, 3, 1, 0, 120, 1), p(2, 9, 1, 0, 1, 30, 0), p(2, 0, 2, 0, 0, 0, 0));
    o.loads.push(loadRow(10, 1, 1), loadRow(11, 1, 1, { payer: 0, gross: 1000 }));
    const f = payerFigures(o, 21, 21);
    expect(f.get(9)).toMatchObject({ paid: 5, onTime: 4, late: 1, lost: 1, daysToPay: 30, lateLoads: 1, payPerMile: 3 });
    expect(f.get(9)!.lateShare).toBeCloseTo(2 / 6, 10);
    expect(f.get(0)).toMatchObject({ paid: 2, daysToPay: 0, lateShare: 0, payPerMile: 2 });
  });

  it("the cash line in full, from its first day", () => {
    const o = own();
    o.cash.push(10, 500, 0, 20, 5, 11, 450, 10, 0, 0);
    expect(o.cash.length / R6_F).toBe(2);
    expect(cashLine(o)).toEqual({ fromDay: 10, days: [{ day: 10, cash: 500, reserve: 0, owedTo: 20, owedBy: 5 }, { day: 11, cash: 450, reserve: 10, owedTo: 0, owedBy: 0 }] });
    expect(cashLine(own())).toEqual({ fromDay: null, days: [] });
  });

  it("the listings gone from the lot, by tier and kind, at their last ask, with the figures first seen", () => {
    const r = rec();
    const gone = (id: number, kind: number, tier: number, listed: number, goneDay: number, lastAsk: number) => {
      const x = new Array<number>(R8_F).fill(0);
      Object.assign(x, { [R8.listing]: id, [R8.kind]: kind, [R8.tier]: tier, [R8.trailer]: 0, [R8.odometer]: 300000, [R8.listedDay]: listed, [R8.goneDay]: goneDay, [R8.lastAsk]: lastAsk, [R8.firstAsk]: lastAsk + 1000 });
      return x;
    };
    r.lot.push(gone(1, 0, 0, 5, 7, 20000), gone(2, 0, 0, 10, 24, 30000), gone(3, 1, 0, 12, 16, 40000), gone(4, 0, 2, 3, 9, 90000));
    const work = lotGone(r, "workhorse");
    expect(work.map((s) => s.listing)).toEqual([1, 2, 3]);
    expect(work[0]).toEqual({ listing: 1, kind: "repossession", tier: "workhorse", trailer: 0, odometer: 300000, listedDay: 5, goneDay: 7, lastAsk: 20000, firstAsk: 21000 });
    expect(lotGone(r, undefined, "woundUp").map((s) => s.listing)).toEqual([3]);
    expect(lotSummary(work)).toEqual({ n: 3, median: 30000, daysOnLot: (2 + 14 + 4) / 3 });
    expect(lotSummary([])).toEqual({ n: 0, median: null, daysOnLot: null });
  });
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Company, Load, Truck, World } from "@lanes/engine";
import { LOADS_MIN, nextRoundT, oddsAt, oddsBook, railMarks, THIRD_MIN, railOf, railPct, railRate, readRounds, shutsBeforeRound, type Rail } from "../src/bidrail.js";
import { dropResults, nextResult, pushResult, resultsWaiting } from "../src/bidresults.js";
import { bidRange, boardRows, profitOver } from "../src/board.js";
import { BIDRAIL } from "../src/copy-bid.js";
import { TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The bid (the load sheet's rail, its odds line, the bids out, the round's result): the rail's ends and where it opens, its
 * marks' rows, what the rounds did with a market's loads read once an hour, the round's hour, and the results that wait behind one another.
 */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 7_117): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Rail Test Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
  }
};

describe("the rail", () => {
  it("runs from the lowest rate a bid may be to the bid range's top, and opens where the page's advice stands", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).filter((r) => !r.block);
      expect(rows.length).toBeGreaterThan(5);
      for (const r of rows) {
        const rail = railOf(g.w, c, r, null);
        const [, hi] = bidRange(g.w, r.l, r.be, c);
        expect(rail.hi).toBe(hi);
        expect(rail.lo).toBeLessThanOrEqual(rail.hi);
        expect(rail.start).toBeGreaterThanOrEqual(rail.lo - 1e-9);
        expect(rail.start).toBeLessThanOrEqual(rail.hi + 1e-9);
        // The suggestion first; else Book now when it pays and can be reached; a given rate before both.
        if (r.suggest !== null) expect(rail.start).toBeCloseTo(Math.min(hi, Math.max(rail.lo, r.suggest)), 2);
        else if (r.profitBook >= 0 && r.l.bookNow <= hi) expect(rail.start).toBeCloseTo(Math.max(rail.lo, r.l.bookNow), 2);
        expect(railOf(g.w, c, r, rail.hi).start).toBeCloseTo(rail.hi, 2);
        // A rate on the rail and back.
        expect(railRate(rail, railPct(rail, rail.start) / 100)).toBeCloseTo(rail.start, 2);
      }
    });
  }, 120_000);

  it("its marks are the break-even, what clears and Book now, left to right; a label that would run into the one before drops a row", () => {
    const rail: Rail = { lo: 2, hi: 4, be: 2.5, clears: 2.6, book: 3.8, start: 3 };
    const m = railMarks(rail);
    expect(m.map((x) => x.key)).toEqual(["be", "clears", "book"]);
    expect(m.map((x) => x.tier)).toEqual([0, 1, 0]);
    // A mark off the rail is left out.
    expect(railMarks({ ...rail, be: 1.5 }).map((x) => x.key)).toEqual(["clears", "book"]);
    // Three close together: Book now and the break-even keep their labels; what clears keeps its tick, its label left off.
    const three = railMarks({ lo: 1.7, hi: 3.97, be: 3.19, clears: 3.35, book: 3.38, start: 3.38 });
    expect(three.map((x) => [x.key, x.tier, x.label])).toEqual([["be", 1, true], ["clears", 1, false], ["book", 0, true]]);
    expect(railPct(rail, 3)).toBe(50);
    expect(railRate(rail, 0.25)).toBe(2.5);
  });
});

describe("how often a rate would have won", () => {
  /** A world with only what the reading needs: the round's number, the minute, the loads and the round's hours. */
  const load = (id: number, over: Partial<Load> = {}): Load => ({ id, origin: 1, dest: 2, equipment: "van", status: "open", contractId: 0, localUntilRound: 0, hot: 1, refRate: 2, bookNow: 2, miles: 100, carrierId: null, clearedRate: 0, ...over }) as Load;
  const world = (loads: Load[]): World => ({ round: 10, t: 360, loads: new Map(loads.map((l) => [l.id, l])), cfg: { time: { gameMinutesPerDay: 1440, boardRoundHours: [6, 18] } } }) as unknown as World;

  it("counts the loads nobody took as won at any rate, the ones a round cleared by what they went for, and the ones booked first as lost", () => {
    const l = [1, 2, 3, 4, 5, 6].map((id) => load(id));
    // One more whose pickup closes before the round, and one on a contract: no bid could win either, so neither is counted.
    const w = world([...l, load(7, { latestPickupT: 1000 }), load(8, { contractId: 5 })]);
    readRounds(w);
    expect(oddsAt(w, l[0]!, 2)).toBeNull();
    // Three hours in, load 1 is booked.
    w.t += 180;
    Object.assign(l[0]!, { status: "assigned", carrierId: 9, clearedRate: 2 });
    readRounds(w);
    // The round: load 2 clears at 1.80 and load 3 at 2.20; loads 4 and 5 are left; load 6 is given up.
    w.t += 540;
    w.round++;
    Object.assign(l[1]!, { status: "assigned", carrierId: 9, clearedRate: 1.8 });
    Object.assign(l[2]!, { status: "assigned", carrierId: 9, clearedRate: 2.2 });
    w.loads.delete(6);
    readRounds(w);
    const ask = load(20);
    // At the wait's start all five are read: under 1.80 wins the two it cleared and the two nobody took; between, one and two; over, two.
    expect(oddsAt(w, ask, 1.5)).toEqual({ won: 4, n: 5, third: null });
    expect(oddsAt(w, ask, 2)).toEqual({ won: 3, n: 5, third: null });
    expect(oddsAt(w, ask, 2.5)).toEqual({ won: 2, n: 5, third: null });
    // A book taken now is of this moment: the clock running on doesn't move it.
    const book = oddsBook(w, ask);
    // Four hours into the wait, a load booked three hours into its own is no longer one like it.
    w.t += 240;
    expect(oddsAt(w, ask, 2)).toEqual({ won: 3, n: 4, third: null });
    expect(book.at(2)).toEqual({ won: 3, n: 5, third: null });
    // Another trailer, or another market: nothing to say.
    expect(oddsAt(w, load(21, { equipment: "reefer" }), 2)).toBeNull();
    expect(oddsAt(w, load(22, { origin: 3 }), 2)).toBeNull();
  });

  it("is read from a running world, never more won than there were, and no better for a higher rate", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      for (let h = 0; h < 24 * 6; h++) g.stepHour();
      let said = 0;
      for (const r of boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" })) {
        const [low, at, high] = [0.01, r.l.bookNow, 1e6].map((x) => oddsAt(g.w, r.l, x));
        if (!at) continue;
        said++;
        expect(at.n).toBeGreaterThanOrEqual(LOADS_MIN);
        expect(low!.won).toBeGreaterThanOrEqual(at.won);
        expect(at.won).toBeGreaterThanOrEqual(high!.won);
        expect(low!.won).toBeLessThanOrEqual(at.n);
      }
      expect(said).toBeGreaterThan(0);
    });
  }, 120_000);

  it("counts the loads in this one's third of its market's pay when there are enough, and says which", () => {
    // Twenty-four loads, eight at each of three pays (the trip's at its reference): the best-paying went for well over their
    // reference, the rest at it.
    const pays = [1, 2, 3];
    const l = pays.flatMap((p, k) => Array.from({ length: THIRD_MIN }, (_, i) => load(100 + k * THIRD_MIN + i, { refRate: p })));
    const w = world(l);
    readRounds(w);
    w.t += 720;
    w.round++;
    for (const x of l) Object.assign(x, { status: "assigned", carrierId: 9, clearedRate: x.refRate === 3 ? 3.6 : x.refRate });
    readRounds(w);
    // A best-paying load (reference 3): a bid at 3.30 a mile, 1.1 of it, would have beaten every one of its own third...
    const best = oddsAt(w, load(200, { refRate: 3 }), 3.3)!;
    expect(best).toEqual({ won: THIRD_MIN, n: THIRD_MIN, third: 2 });
    // ...and at 1.25 of its reference, none of them.
    expect(oddsAt(w, load(201, { refRate: 3 }), 3.75)).toEqual({ won: 0, n: THIRD_MIN, third: 2 });
    // A lowest-paying one is read against its own third.
    expect(oddsAt(w, load(202, { refRate: 1 }), 1.1)).toEqual({ won: 0, n: THIRD_MIN, third: 0 });
    expect(BIDRAIL.odds(6, 10, "Atlanta", 2)).toBe("At this rate you'd have won about 6 in 10 of the best-paying loads out of Atlanta this week.");
    expect(BIDRAIL.odds(0, 10, "Atlanta", 0)).toBe("At this rate you'd have won hardly any of the lowest-paying loads out of Atlanta this week.");
    expect(BIDRAIL.odds(10, 10, "Atlanta", 1)).toBe("At this rate you'd have won nearly every one of the middle-paying loads out of Atlanta this week.");
  });

  it("over a running world, along the whole rail: never higher for a higher rate, and still while the sheet's clock runs", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      for (let h = 0; h < 24 * 8; h++) g.stepHour();
      let said = 0;
      let thirds = 0;
      const kept: { at: (x: number) => unknown; along: number[]; before: unknown[] }[] = [];
      for (const r of boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" })) {
        const rail = railOf(g.w, c, r, null);
        const book = oddsBook(g.w, r.l);
        const along = Array.from({ length: 41 }, (_, i) => railRate(rail, i / 40));
        const before = along.map((x) => book.at(x));
        if (!before[0]) continue;
        said++;
        if (before[0].third !== null) thirds++;
        for (let i = 1; i < before.length; i++) {
          expect(before[i]!.n).toBe(before[0].n);
          expect(before[i]!.won).toBeLessThanOrEqual(before[i - 1]!.won);
          expect(Math.round((10 * before[i]!.won) / before[i]!.n)).toBeLessThanOrEqual(Math.round((10 * before[i - 1]!.won) / before[i - 1]!.n));
        }
        kept.push({ at: (x) => book.at(x), along, before });
      }
      // Each book keeps its moment while the world runs on, through a round.
      for (let h = 0; h < 13; h++) g.stepHour();
      for (const k of kept) expect(k.along.map((x) => k.at(x))).toEqual(k.before);
      expect(said).toBeGreaterThan(0);
      expect(thirds).toBeGreaterThan(0);
    });
  }, 120_000);

  it("is said in tenths, in plain words", () => {
    expect(BIDRAIL.odds(8, 10, "Louisville")).toBe("At this rate you'd have won about 8 in 10 loads out of Louisville this week.");
    expect(BIDRAIL.odds(1, 200, "Louisville")).toBe("At this rate you'd have won hardly any load out of Louisville this week.");
    expect(BIDRAIL.odds(199, 200, "Louisville")).toBe("At this rate you'd have won nearly every load out of Louisville this week.");
    expect(BIDRAIL.oddsFew).toBe("Not enough loads here yet to say how often this rate wins.");
  });
});

describe("the round", () => {
  it("is the next 06:00 or 18:00, and a load whose pickup closes by then can't be won by a bid", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      const day = g.w.cfg.time.gameMinutesPerDay;
      for (let h = 0; h < 30; h++) {
        const t = nextRoundT(g.w);
        expect(t).toBeGreaterThan(g.w.t);
        expect(t - g.w.t).toBeLessThanOrEqual(12 * 60);
        expect([6, 18]).toContain(((t % day) / 60) | 0);
        g.stepHour();
      }
      const r = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" })[0]!;
      const was = r.l.latestPickupT;
      r.l.latestPickupT = nextRoundT(g.w);
      expect(shutsBeforeRound(g.w, r.l)).toBe(true);
      r.l.latestPickupT = nextRoundT(g.w) + 1;
      expect(shutsBeforeRound(g.w, r.l)).toBe(false);
      r.l.latestPickupT = was;
      if (was === undefined) delete r.l.latestPickupT;
    });
  }, 120_000);
});

describe("the round's results", () => {
  const res = (at: number, won: boolean) => ({ at, won, from: "A", to: "B", rate: 3, winning: won ? 3 : 2.9, be: 2, total: 900, seen: false });
  it("one of the same round waits behind an unseen one; another round's or a seen one takes its place", () => {
    S.result = null;
    dropResults();
    pushResult(res(5, true));
    pushResult(res(5, false));
    pushResult(res(5, true));
    expect(S.result!.won).toBe(true);
    expect(resultsWaiting()).toBe(2);
    nextResult();
    expect(S.result!.won).toBe(false);
    expect(resultsWaiting()).toBe(1);
    S.result!.seen = true;
    pushResult(res(6, true));
    expect(resultsWaiting()).toBe(0);
    pushResult(res(7, false));
    expect(S.result!.at).toBe(7);
    nextResult();
    expect(S.result).toBeNull();
  });

  it("won says what it left over Book now's figure then, as the sheet works it out", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      const r = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).find((x) => !x.block)!;
      const vs = profitOver(g.w, truck, r.l.bookNow + 0.1, r.be, r.l.miles, r.l) - profitOver(g.w, truck, r.l.bookNow, r.be, r.l.miles, r.l);
      expect(vs).toBeGreaterThan(0);
      expect(src("main.tsx")).toContain("profitOver(w, w.trucks[e.truckId - 1], e.rate, mine.be, load.miles, load) - profitOver(w, w.trucks[e.truckId - 1], load.bookNow, mine.be, load.miles, load)");
      expect(BIDRAIL.wonVsBook("132", true)).toBe("You make 132 FD more than at Book now.");
      expect(BIDRAIL.yours(4.1, 3.95, 2.67)).toBe("Your bid 4.10, 0.15 over that · your break-even 2.67");
      expect(BIDRAIL.yours(3.9, 3.95, 2.67)).toBe("Your bid 3.90 · your break-even 2.67");
    });
  }, 120_000);
});

describe("the sheet and the board", () => {
  it("draw the rail under the ticket, one main button and the other beside it, the bids out and a head of two rows", () => {
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("<BidRail");
    expect(board).toContain("<RoundRing p={roundProgress()} left={nextRoundWait()} hour={nextRoundHour()} />");
    expect(board).toContain("{mainBook ? BIDRAIL.book(signed(r.profitBook)) : BIDRAIL.bookSmall(rateShown(l, l.bookNow))}");
    expect(board).toContain("<BidsOut />");
    expect(board).toContain("<BoardHead ");
    // The profit at the handle's rate is the one the bid button gives (profitOver), and Book now's at its mark.
    expect(board).toContain("const railProfit = atBook ? r.profitBook : profitOver(w, truck, railAt, r.be, l.miles, l);");
    const css = src("page.html");
    expect(css).toContain('html[data-motion="full"] .resultcard.fresh');
    expect(css).toContain('html[data-motion="calm"] .bidrail:not(.dragging)');
  });
});

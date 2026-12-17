import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Company, Load, Truck, World } from "@lanes/engine";
import { LOADS_MIN, nextRoundT, oddsAt, railMarks, railOf, railPct, railRate, readRounds, shutsBeforeRound, type Rail } from "../src/bidrail.js";
import { dropResults, nextResult, pushResult, resultsWaiting } from "../src/bidresults.js";
import { bidRange, boardRows, profitOver } from "../src/board.js";
import { BIDRAIL } from "../src/copy-bid.js";
import { TestGame } from "../src/game.js";
import { S } from "../src/state.js";

/**
 * The bid (the load sheet's rail, its odds line, the bids out, the round's result): the rail's ends and where it opens, its
 * marks' rows, what the rounds did with a market's loads read once an hour, the round's hour, and the results that wait behind one another.
 */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");

async function game(seed = 7_117): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed);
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
    expect(railPct(rail, 3)).toBe(50);
    expect(railRate(rail, 0.25)).toBe(2.5);
  });
});

describe("how often a rate would have won", () => {
  /** A world with only what the reading needs: the round's number, the minute, the loads and the round's hours. */
  const load = (id: number, over: Partial<Load> = {}): Load => ({ id, origin: 1, dest: 2, equipment: "van", status: "open", contractId: 0, localUntilRound: 0, hot: 1, refRate: 2, bookNow: 2, carrierId: null, clearedRate: 0, ...over }) as Load;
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
    expect(oddsAt(w, ask, 1.5)).toEqual({ won: 4, n: 5 });
    expect(oddsAt(w, ask, 2)).toEqual({ won: 3, n: 5 });
    expect(oddsAt(w, ask, 2.5)).toEqual({ won: 2, n: 5 });
    // Four hours into the wait, a load booked three hours into its own is no longer one like it.
    w.t += 240;
    expect(oddsAt(w, ask, 2)).toEqual({ won: 3, n: 4 });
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

  it("is said in tenths, in plain words", () => {
    expect(BIDRAIL.odds(8, 10, "Louisville")).toBe("At this rate you'd have won about 8 in 10 loads out of Louisville this week.");
    expect(BIDRAIL.odds(1, 200, "Louisville")).toBe("At this rate you'd have won hardly any load out of Louisville this week.");
    expect(BIDRAIL.odds(199, 200, "Louisville")).toBe("At this rate you'd have won nearly every load out of Louisville this week.");
    expect(BIDRAIL.oddsFew).toBe("Too few loads here yet to say how often this rate wins.");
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
      expect(BIDRAIL.wonVsBook("132", true)).toBe("132 FD more than Book now was.");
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

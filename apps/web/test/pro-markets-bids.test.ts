import "./seed.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applyLevers } from "@lanes/config";
import { bookLoad, EQUIPMENT, hubOpen, planIndex } from "@lanes/engine";
import { MAP_OPENS } from "../../../packages/engine/test/freight-ways.js";

/** Every reader of the record counted as the page calls it. */
const calls = vi.hoisted(() => ({ n: {} as Record<string, number> }));
vi.mock("../src/pro/readers.js", async (original) => {
  const m = await original<Record<string, unknown>>();
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, typeof v === "function" ? (...a: unknown[]) => ((calls.n[k] = (calls.n[k] ?? 0) + 1), (v as (...x: unknown[]) => unknown)(...a)) : v]));
});

import { PENDING_EXPLAIN } from "../src/copy-pending.js";
import { PRO, PRO_PARTS } from "../src/copy-pro.js";
import { EXPLAIN } from "../src/copy.js";
import { PRO_EXPLAIN } from "../src/explain.js";
import { hhmm, weekdayDate } from "../src/format.js";
import { helpLine } from "../src/helplines.js";
import { trendOf } from "../src/marketlens.js";
import { marketWay, WAY } from "../src/pro/readers.js";
import { R1, R1_F, R3, R3_F, recorderOf, takenAsTender, type DayRows } from "../src/pro/recorder.js";
import { bumpData, S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { ratioShown, ratioTop } from "../src/ui/panels/Rates.js";
import { BIDS_PAGE, BidsPro, WIN_LANES } from "../src/ui/pro/BidsPro.js";
import { MarketsPro } from "../src/ui/pro/MarketsPro.js";
import { RackBody } from "../src/ui/Rack.js";
import type { Tab } from "../src/tabs.js";
import { hearRecords } from "../src/hear.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { browserBits, drawScreen, isPro, noTrucks, type PastWorld, pastWorld, PRO_ON, proWorld, putAway, SCREENS, setSwitch, stand } from "./pro-world.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * The two folds of LANES Pro's third round: "Markets over time" on Rates (ui/pro/MarketsPro.tsx) and "Your bids" on
 * Loads (ui/pro/BidsPro.tsx). The figures are held against counts of the record's own rows made here, by other means than
 * the readers'.
 */
const DAY = 1440;
let x: PastWorld;
let keep: { days: DayRows[]; lanes: DayRows[]; bids: DayRows[]; since: number; t: number };
const was = { game: S.game, tab: S.tab, hub: S.selHub };
const rec = () => recorderOf(S.game!.w)!;
const own = () => rec().own.get(S.game!.carrier!.id)!;
const today = (): number => Math.floor(S.game!.w.t / DAY);
const copy = (r: readonly DayRows[]): DayRows[] => r.map((d) => ({ day: d.day, v: [...d.v] }));

beforeAll(() => {
  browserBits();
  x = pastWorld(7_441, 45);
  keep = { days: copy(rec().r1Days), lanes: copy(rec().r1Lanes), bids: copy(own().bids), since: rec().sinceT, t: x.w.t };
}, 240_000);
afterEach(() => {
  S.game = x.g as never;
  x.w.t = keep.t;
  Object.assign(rec(), { r1Days: copy(keep.days), r1Lanes: copy(keep.lanes), sinceT: keep.since });
  own().bids = copy(keep.bids);
  S.selHub = null;
  S.ratesEq = "van";
  setSwitch(x.w, true);
  putAway();
});
afterAll(() => {
  putAway();
  S.game = was.game;
  S.tab = was.tab;
  S.selHub = was.hub;
});

const words = (e: MiniEl): string => (e.childNodes.length ? e.childNodes.map((n) => (n instanceof MiniEl ? words(n) : n.data)).join(" ") : "").replace(/\s+/g, " ").trim();
const has = (e: MiniEl, c: string): boolean => (e.getAttribute("class") ?? "").split(" ").includes(c);
const byHelp = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === k);
const byId = (root: MiniEl, id: string): MiniEl | undefined => all(root).find((e) => e.getAttribute("id") === id);
const tags = (root: MiniEl, t: string): MiniEl[] => all(root).filter((e) => e.localName === t);
/** A table's rows as their cells' words. */
const cells = (t: MiniEl): string[][] => tags(t, "tr").map((r) => r.childNodes.filter((n): n is MiniEl => n instanceof MiniEl).map(words)).filter((r) => r.length);

/** A tab drawn whole; `table`: the Loads tab's table. */
async function on<T>(tab: Tab, f: (root: MiniEl, again: () => Promise<void>) => Promise<T> | T, o: { width?: number; table?: boolean } = {}): Promise<T> {
  return withMiniDom(async (root) => {
    paperCanvas();
    (document as unknown as { body: MiniEl }).body = root;
    S.tab = tab;
    const again = async (): Promise<void> => (bumpData(), draw(root, h(RackBody, null)), await settle());
    await again();
    if (o.table) {
      press(byHelp(root, "board.table")[0]!);
      await settle();
      expect(all(root).some((e) => has(e, "boardtable"))).toBe(true);
    }
    return f(root, again);
  }, { width: o.width });
}
/** The fold, opened as a press opens it. */
async function open(root: MiniEl, k: "markets" | "bids"): Promise<MiniEl> {
  const d = byId(root, `pro-fold-${k}`)!;
  d.open = true;
  press(d, "toggle");
  await settle();
  return byId(root, `pro-fold-${k}`)!;
}
const readers = (): number => Object.values(calls.n).reduce((s, n) => s + n, 0);

describe("markets over time", () => {
  /** Book now and loads per truck over the days given, counted from R1's rows one by one. */
  const byHand = (hub: number, e: number, from: number, to: number) => {
    const at = (hub * 3 + e) * R1_F;
    const rows = keep.days.filter((d) => d.day >= from && d.day < to);
    const loads = rows.map((d) => d.v[at + R1.posted]!);
    const n = loads.reduce((a, b) => a + b, 0);
    return { rate: n ? rows.reduce((s, d, i) => s + (d.v[at + R1.postedRate]! / 100) * loads[i]!, 0) / n : null, ratio: rows.reduce((s, d) => s + d.v[at + R1.ratio]! / 100, 0) / rows.length };
  };
  const shown = (r: number): string => ratioShown(r, ratioTop(x.w));
  const figures = (f: MiniEl): string[][] => cells(tags(f, "table")[0]!).slice(1);

  it("each span's Book now and loads per truck are the mean of its recorded days, beside today's so far, for each trailer", async () => {
    stand(x, "paid");
    const t = today();
    expect(keep.days.length).toBe(t);
    for (const eq of EQUIPMENT) {
      S.ratesEq = eq;
      S.selTruck = null;
      await on("rates", async (root, again) => {
        const e = EQUIPMENT.indexOf(eq);
        for (const hub of [x.c.homeHub, 0, 11]) {
          S.selHub = hub;
          await again();
          const f = await open(root, "markets");
          // The trailer is the one Rates shows.
          const head = tags(f, "h4").map(words)[0]!;
          const shownEq = EQUIPMENT.find((q) => head === PRO.cityHead({ van: "Dry van", reefer: "Reefer", flatbed: "Flatbed" }[q], x.w.net.hubs[hub]!.name))!;
          expect(shownEq, head).toBe(eq);
          const say = (k: string, r: { rate: number | null; ratio: number }) => [k, r.rate === null ? PRO.nonePosted : `${r.rate.toFixed(2)}/mi`, shown(r.ratio)];
          // Today's loads at their first price, off the record's open day: five numbers a cell, the count first and the rates' sum fourth.
          const [posted, , , sum] = rec().r1Open.get(t)!.slice((hub * 3 + e) * 5, (hub * 3 + e + 1) * 5) as [number, number, number, number];
          const now = { rate: posted ? sum / posted / 100 : null, ratio: x.w.lastRatioEq[planIndex(hub, e)]! };
          const [k, rate, ratio] = say(posted ? PRO.todayLoads(posted) : PRO.today, now);
          expect(figures(f)).toEqual([[k, posted ? rate : PRO.noneYet, ratio], say(PRO.lastDays(7), byHand(hub, e, t - 7, t)), say(PRO.lastDays(30), byHand(hub, e, t - 30, t)), say(PRO.allDays(t), byHand(hub, e, 0, t))]);
          // Today's loads per truck are what the table of every market on this screen has.
          const row = cells(all(root).find((q) => has(q, "ratesmarkets"))!).find((r) => r[0] === x.w.net.hubs[hub]!.name)!;
          expect(row[1]).toBe(shown(now.ratio));
          expect(words(f)).toContain(PRO.reach(weekdayDate(0), t));
          expect(words(f)).not.toContain("recorded, so");
        }
      });
    }
  });

  it("today so far is the loads posted since midnight at their first price, as the world is seen to post them, and not the open loads at the price they ask now", async () => {
    const g = proWorld(7_451);
    S.game = g.g as never;
    g.g.onEvent((e) => hearRecords(g.w, e));
    g.c.delivered = 1;
    stand(g, "paid");
    const { w } = g;
    const todays = (): Promise<string[]> => on("rates", async (root) => cells(tags(await open(root, "markets"), "table")[0]!)[1]!);
    while (w.t % DAY !== 0) g.g.stepHour();
    S.selHub = g.c.homeHub;
    expect((await todays()).slice(0, 2)).toEqual([PRO.today, PRO.noneYet]);
    // Each load the first hour the board shows it, or finds it taken off the board already, at its price then.
    const seen = new Set(w.loads.keys());
    const posted = new Map<number, number[]>();
    const watch = (): void => {
      for (const l of w.loads.values()) {
        if (seen.has(l.id) || l.hold || (l.status === "open" ? l.tenderedTo !== 0 : l.carrierId === null || takenAsTender(l, l.carrierId))) continue;
        seen.add(l.id);
        if (l.equipment === "van") posted.set(l.origin, [...(posted.get(l.origin) ?? []), Math.round(l.bookNow * 100)]);
      }
    };
    let apart = 0;
    const counts = new Set<number>();
    for (let hour = 1; hour <= 20; hour++) {
      g.g.stepHour();
      watch();
      if (hour % 4) continue;
      // The five markets with the most loads today, and the two with the fewest.
      const most = [...posted.keys()].sort((a, b) => posted.get(b)!.length - posted.get(a)!.length);
      for (const hub of [...most.slice(0, 5), ...most.slice(-2)]) {
        S.selHub = hub;
        const p = posted.get(hub)!;
        const first = `${(p.reduce((a, b) => a + b, 0) / p.length / 100).toFixed(2)}/mi`;
        counts.add(p.length);
        // The row says how many loads that price rests on, as they were counted here.
        expect((await todays()).slice(0, 2), `${hub} ${hour}`).toEqual([p.length === 1 ? "Today so far · 1 load" : `Today so far · ${p.length} loads`, first]);
        const now = [...w.loads.values()].filter((l) => l.status === "open" && l.equipment === "van" && l.origin === hub).map((l) => l.bookNow);
        if (now.length && `${(now.reduce((a, b) => a + b, 0) / now.length).toFixed(2)}/mi` !== first) apart++;
      }
    }
    expect(apart).toBeGreaterThan(3);
    expect(counts.has(1)).toBe(true);
    expect(Math.max(...counts)).toBeGreaterThan(3);
  }, 240_000);

  it("a day the record misses is said, and left out of the figures and never a zero", async () => {
    stand(x, "paid");
    const t = today();
    const gone = t - 3;
    rec().r1Days = rec().r1Days.filter((d) => d.day !== gone);
    keep.days = keep.days.filter((d) => d.day !== gone);
    try {
      S.selHub = x.c.homeHub;
      await on("rates", async (root) => {
        const f = await open(root, "markets");
        const e = byHand(x.c.homeHub, 0, t - 7, t);
        expect(figures(f)[1]).toEqual([PRO.lastDays(7), `${e.rate!.toFixed(2)}/mi`, shown(e.ratio)]);
        expect(words(f)).toContain(PRO.daysMissing(1, weekdayDate(gone)));
      });
      // A whole week missing: its figures say so.
      rec().r1Days = rec().r1Days.filter((d) => d.day < t - 7);
      await on("rates", async (root) => {
        const f = await open(root, "markets");
        expect(figures(f)[1]).toEqual([PRO.lastDays(7), PRO.notRecorded, PRO.notRecorded]);
        expect(words(f)).toContain(PRO.daysMissing(7, ""));
        expect(words(f)).toContain(PRO.wayNone);
      });
    } finally {
      keep.days = copy(pastDays);
    }
  });
  let pastDays: DayRows[];
  beforeAll(() => void (pastDays = copy(keep.days)));

  it("a record a hundred days long fills every span and says nothing of its start", async () => {
    x.w.t += (100 - today()) * DAY;
    stand(x, "paid");
    rec().r1Days = Array.from({ length: 100 }, (_, i) => ({ day: i, v: [...pastDays[i % pastDays.length]!.v] }));
    await on("rates", async (root) => {
      const f = await open(root, "markets");
      expect(figures(f).map((r) => r[0])).toEqual([PRO.today, PRO.lastDays(7), PRO.lastDays(30), PRO.lastDays(90)]);
      expect(words(f)).not.toContain("The record starts");
    });
  });

  it("only open cities are offered, in a world that has closed ones, and the one in view", async () => {
    const game = await TestGame.create(undefined, undefined, 7_452, applyLevers(PRO_ON, { "population.humansOnly.enabled": true, "population.dial.enabled": false, "freight.workingTrucks.enabled": true, "freight.followTrucks.enabled": true, ...MAP_OPENS }));
    const g = { g: game, w: game.w, c: game.join("Shut Door Freight", "oo", "DAL")! };
    S.game = game as never;
    g.g.onEvent((e) => hearRecords(g.w, e));
    g.c.delivered = 1;
    stand(g, "paid");
    const every = g.w.net.hubs.map((_, i) => i);
    const shut = every.filter((i) => !hubOpen(g.w, i));
    expect([shut.length > 5, every.length - shut.length > 2]).toEqual([true, true]);
    const offered = (): Promise<number[]> => on("rates", async (root) => tags(byHelp(await open(root, "markets"), "pro.city")[0]!, "option").map((o) => Number(o.getAttribute("value"))).sort((a, b) => a - b));
    S.selHub = every.find((i) => hubOpen(g.w, i))!;
    expect(await offered()).toEqual(every.filter((i) => !shut.includes(i)));
    // A closed city marked on the map is the one in view, so the picker names it, and no other closed one.
    S.selHub = shut[0]!;
    expect(await offered()).toEqual(every.filter((i) => !shut.includes(i) || i === shut[0]));
  }, 240_000);

  it("the city picked is the one marked on the map", async () => {
    stand(x, "paid");
    await on("rates", async (root, again) => {
      const f = await open(root, "markets");
      const pick = byHelp(f, "pro.city")[0]!;
      const offered = tags(pick, "option").map((o) => Number(o.getAttribute("value")));
      const names = offered.map((i) => x.w.net.hubs[i]!.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en-US")));
      const other = offered.find((i) => !words(f).includes(PRO.cityHead("Dry van", x.w.net.hubs[i]!.name)))!;
      (pick as unknown as { value: string }).value = String(other);
      press(pick, "change");
      await again();
      expect(S.selHub).toBe(other);
      expect(words(byId(root, "pro-fold-markets")!)).toContain(PRO.cityHead("Dry van", x.w.net.hubs[other]!.name));
    });
  });

  describe("heating up, cooling off, steady", () => {
    /** 28 days of one cell: loads per truck over the 21 days before and the last 7. */
    const made = (before: number[], last: number[]): { r1Days: DayRows[]; r1Weeks: DayRows[] } => {
      const row = (day: number, ratio: number): DayRows => {
        const v = new Array<number>(R1_F).fill(0);
        v[R1.ratio] = Math.round(ratio * 100);
        return { day, v };
      };
      return { r1Days: [...before.map((r, i) => row(100 - 7 - before.length + i, r)), ...last.map((r, i) => row(100 - last.length + i, r))], r1Weeks: [] };
    };
    const flat = (r: number, n: number): number[] => new Array<number>(n).fill(r);
    const dir = (before: number, last: number): number | null => marketWay(made(flat(before, 21), flat(last, 7)), 0, 100)?.dir ?? null;

    it("asks for 15% and 0.15 loads a truck at once, each way", () => {
      // At 2.00: 15% is 0.30 and decides.
      expect([dir(2, 2.3), dir(2, 2.29), dir(2.3, 2), dir(2.29, 2)]).toEqual([1, 0, -1, 0]);
      // At 0.50: 0.15 loads a truck decides, though 15% is less.
      expect([dir(0.5, 0.65), dir(0.5, 0.64), dir(0.65, 0.5), dir(0.64, 0.5)]).toEqual([1, 0, -1, 0]);
      expect(dir(1, 1)).toBe(0);
    });

    it("the thresholds are the ones Rates' own arrows have", () => {
      // Exactly at the edge, where the last binary digit decides for the arrows, this rule's own test is the one above.
      const edge = (b: number, l: number): boolean => Math.abs(l - b) === 15 || l * 100 === b * 115 || b * 100 === l * 115;
      let moved = 0;
      for (let b = 20; b <= 400; b += 7)
        for (let l = 20; l <= 400; l += 11) {
          if (edge(b, l)) continue;
          expect(dir(b / 100, l / 100), `${b} ${l}`).toBe(trendOf(l / 100, b / 100));
          if (dir(b / 100, l / 100)) moved++;
        }
      expect(moved).toBeGreaterThan(500);
    });

    it("reads the last 7 days against the 21 before them, and nothing older or of today", () => {
      const r = made(flat(1, 21), flat(2, 7));
      r.r1Days.unshift({ day: 100 - 29, v: made([], flat(9, 1)).r1Days[0]!.v });
      r.r1Days.push({ day: 100, v: made([], flat(9, 1)).r1Days[0]!.v });
      expect(marketWay(r, 0, 100)).toMatchObject({ dir: 1, last: 2, before: 1, lastDays: 7, beforeDays: 21 });
    });

    it("says nothing with fewer than 5 of the last 7 days or 7 of the days before on record", () => {
      expect([WAY.lastLeast, WAY.beforeLeast]).toEqual([5, 7]);
      expect(marketWay(made(flat(1, 21), flat(2, 5)), 0, 100)?.dir).toBe(1);
      expect(marketWay(made(flat(1, 21), flat(2, 4)), 0, 100)).toBeNull();
      expect(marketWay(made(flat(1, 7), flat(2, 7)), 0, 100)?.dir).toBe(1);
      expect(marketWay(made(flat(1, 6), flat(2, 7)), 0, 100)).toBeNull();
    });

    it("a steady city's two figures stand against each other, never called close", () => {
      expect(PRO.wayFlat("0.57", "0.71", 21)).toBe("There were 0.57 loads per truck over the last 7 days, against 0.71 over the 21 recorded days before that.");
    });

    it("the screen has one word of the three, both figures, and says it is the past", async () => {
      stand(x, "paid");
      S.selHub = x.c.homeHub;
      const set = (r: number): void => {
        for (const d of rec().r1Days) if (d.day >= today() - 7) d.v[x.c.homeHub * 3 * R1_F + R1.ratio] = Math.round(r * 100);
          else d.v[x.c.homeHub * 3 * R1_F + R1.ratio] = 100;
      };
      for (const [r, word, line] of [[1.2, PRO.way.up, PRO.wayUp("1.20", "1.00", 21)], [0.8, PRO.way.down, PRO.wayDown("0.80", "1.00", 21)], [1.1, PRO.way.flat, PRO.wayFlat("1.10", "1.00", 21)]] as const) {
        set(r);
        await on("rates", async (root) => {
          const f = await open(root, "markets");
          const say = byHelp(f, "pro.way");
          expect(say.map(words)).toEqual([word]);
          expect(words(f)).toContain(`${word} ${line} ${PRO.notForecast}`);
        });
      }
    });
  });

  describe("lanes", () => {
    /** The lanes Rates lists, in its order, read off its own table. */
    const listed = (root: MiniEl): string[] => cells(tags(root, "table").find((t) => words(t).startsWith("Lane Loads"))!).slice(1).map((r) => r[0]!);
    const idOf = (name: string): [number, number] => name.split(" → ").map((n) => x.w.net.hubs.findIndex((q) => q.name === n)) as [number, number];

    it("nothing of lanes where no lane on the board has a past rate on record, or none is on the board", async () => {
      stand(x, "paid");
      const t = today();
      const quiet = (f: MiniEl): void => {
        expect([tags(f, "table").length, tags(f, "h4").length]).toEqual([1, 1]);
        expect(words(f).replace(PRO.marketsTitle, "")).not.toMatch(/\blanes?\b|Too few/i);
        expect(words(f)).toContain(PRO.notForecast);
      };
      await on("rates", async (root, again) => {
        const names = listed(root);
        expect(names.length).toBeGreaterThan(3);
        quiet(await open(root, "markets"));
        // Rates on record for a lane that isn't on the board, for another trailer of one that is, and from before every span.
        const [o, d] = idOf(names[0]!);
        rec().r1Lanes = [{ day: t - 2, v: [o, o, 0, 6, 200, o, d, 1, 6, 200] }];
        await again();
        quiet(byId(root, "pro-fold-markets")!);
        rec().r1Lanes = [{ day: t - 2, v: [o, d, 0, 6, 200] }];
        await again();
        expect(words(byId(root, "pro-fold-markets")!)).toContain(PRO.lanesHead);
      });
      await withMiniDom(async (root) => {
        draw(root, h(MarketsPro, { eq: "van", lanes: [], ratio: String }));
        await settle();
        quiet(await open(root, "markets"));
      });
    });

    it("the lanes Rates lists, in its order, with the rate their loads went for over each span; a lane or a span with too few says so", async () => {
      stand(x, "paid");
      const t = today();
      await on("rates", async (root, again) => {
        const names = listed(root);
        const [a, b] = [idOf(names[0]!), idOf(names[2]!)];
        // Six loads at 2.00 two days ago and five at 3.10 twenty days ago on the first; five forty days ago on the third.
        rec().r1Lanes = [
          { day: t - 40, v: [...b, 0, 5, 150] },
          { day: t - 20, v: [...a, 0, 5, 310, ...a, 1, 9, 999] },
          { day: t - 2, v: [...a, 0, 6, 200] },
          { day: t, v: [...a, 0, 9, 999] },
        ];
        await again();
        const f = await open(root, "markets");
        const got = cells(tags(f, "table")[1]!);
        expect(got[0]).toEqual([PRO.laneCol, PRO.colRate, PRO.lastDays(7), PRO.lastDays(30), PRO.allDays(t)]);
        expect(got.slice(1).map((r) => r[0])).toEqual(names);
        const both = `${((6 * 2 + 5 * 3.1) / 11).toFixed(2)}/mi`;
        expect(got[1]!.slice(2)).toEqual(["2.00/mi", both, both]);
        expect(got[3]!.slice(2)).toEqual([PRO.spanFew, PRO.spanFew, "1.50/mi"]);
        for (const i of [2, 4]) expect(got[i]!.slice(2)).toEqual([PRO.laneFew]);
        expect(words(f)).toContain(PRO.lanesNote(5));
      });
    });
  });
});

/** A bid's row in the record, by hand. */
type Bid = { min?: number; round?: number; truck?: number; o?: number; d?: number; eq?: number; rate?: number; won?: boolean; winRate?: number; winner?: number; why?: number; by?: 0 | 1; bookNow?: number };
const bid = (b: Bid): number[] => {
  const v = new Array<number>(R3_F).fill(0);
  const put = (k: keyof typeof R3, n: number): void => void (v[R3[k]] = n);
  put("min", b.min ?? 360);
  put("round", b.round ?? 1);
  put("truck", b.truck ?? 1);
  put("load", 9);
  put("o", b.o ?? 1);
  put("d", b.d ?? 2);
  put("eq", b.eq ?? 0);
  put("rate", b.rate ?? 250);
  put("result", b.won ? 1 : 0);
  put("winRate", b.won ? (b.rate ?? 250) : (b.winRate ?? -1));
  put("winner", b.winner ?? 0);
  put("why", b.why ?? -1);
  put("by", b.by ?? 1);
  put("bookNow", b.bookNow ?? 300);
  return v;
};

describe("your bids", () => {
  const nameOf = (id: number): string => x.w.companies[id - 1]!.name;
  const hub = (i: number): string => x.w.net.hubs[i]!.name;
  const roundsOf = (f: MiniEl): { head: string; bids: string[] }[] => {
    const ul = all(f).find((e) => has(e, "pro-rounds"));
    return ul ? ul.childNodes.filter((n): n is MiniEl => n instanceof MiniEl).map((li) => ({ head: words(all(li).find((e) => has(e, "pro-roundhead"))!), bids: tags(all(li).find((e) => has(e, "pro-roundbids"))!, "li").map(words) })) : [];
  };
  /** Each row of the record, newest round first, as it is kept: [day, row]. */
  const rows = (bids: readonly DayRows[]): [number, number[]][] => bids.flatMap((d) => Array.from({ length: d.v.length / R3_F }, (_, i) => [d.day, d.v.slice(i * R3_F, (i + 1) * R3_F)] as [number, number[]])).sort((a, b) => b[0] - a[0] || b[1][R3.round]! - a[1][R3.round]!);

  /** The bids that could still win: the ones won, and of the lost ones those whose truck won nothing at the round, on a load no truck of the company's own won. */
  const could = (some: readonly [number, number[]][]): [number, number[]][] =>
    some.filter(([d, v]) => v[R3.result] === 1 || (v[R3.winner] !== x.c.id && !some.some(([e, u]) => e === d && u[R3.round] === v[R3.round] && u[R3.result] === 1 && u[R3.truck] === v[R3.truck])));

  it("every bid on record once, round by round from the newest, with its lane, truck, rates and count, a page at a time", async () => {
    stand(x, "paid");
    const every = rows(keep.bids);
    expect(every.length).toBeGreaterThan(BIDS_PAGE * 2);
    // Some of them were a truck's that had won another load by then: in the list, and in no count.
    expect(could(every).length).toBeLessThan(every.length);
    const noOf = (id: number): number => truckNumber(x.w, x.w.trucks[id - 1]!);
    await on("loads", async (root) => {
      let f = await open(root, "bids");
      const seen: string[] = [];
      const pages = Math.ceil(every.length / BIDS_PAGE);
      for (let p = 0; p < pages; p++) {
        const got = roundsOf(f);
        expect(got.reduce((s, r) => s + r.bids.length, 0)).toBe(Math.min(BIDS_PAGE, every.length - p * BIDS_PAGE));
        for (const r of got) {
          const some = every.filter(([d, v]) => r.head.startsWith(`${weekdayDate(d)}, ${hhmm(v[R3.min]!)}`));
          expect(r.head).toContain(PRO.roundWon(some.filter(([, v]) => v[R3.result] === 1).length, could(some).length));
        }
        seen.push(...got.flatMap((r) => r.bids));
        // The whole fold's rows: the rounds, their bids and the tables'.
        expect(got.length + got.reduce((s, r) => s + r.bids.length, 0) + tags(f, "tr").length).toBeLessThanOrEqual(BIDS_PAGE * 2 + WIN_LANES + 8);
        expect([byHelp(f, "pro.newer").length, byHelp(f, "pro.older").length]).toEqual([p > 0 ? 1 : 0, p < pages - 1 ? 1 : 0]);
        if (p < pages - 1) {
          press(byHelp(f, "pro.older")[0]!);
          await settle();
          f = byId(root, "pro-fold-bids")!;
        }
      }
      expect(seen.length).toBe(every.length);
      every.forEach(([, v], i) => {
        const at = PRO.bidAt(v[R3.by] === 1 ? "dispatcher" : "you", (v[R3.rate]! / 100).toFixed(2), (v[R3.bookNow]! / 100).toFixed(2));
        expect(seen[i], String(i)).toContain(`${hub(v[R3.o]!)} → ${hub(v[R3.d]!)} ${PRO.bidTruck(noOf(v[R3.truck]!))} ${at}`);
        expect(seen[i]!.endsWith(PRO.bidWon), String(i)).toBe(v[R3.result] === 1);
      });
      press(byHelp(f, "pro.newer")[0]!);
      await settle();
      expect(roundsOf(byId(root, "pro-fold-bids")!).flatMap((r) => r.bids)).toEqual(seen.slice((pages - 2) * BIDS_PAGE, (pages - 1) * BIDS_PAGE));
    });
  });

  it("says what came of each bid, and why as far as the record has it", async () => {
    stand(x, "paid");
    const t = today();
    const them = x.w.companies.find((c) => c.id !== x.c.id && c.name)!.id;
    const who = nameOf(them);
    const me = x.c.id;
    const say = async (rowsNow: Bid[]): Promise<string[]> => {
      own().bids = [{ day: t - 1, v: rowsNow.flatMap(bid) }];
      return on("loads", async (root) => roundsOf(await open(root, "bids"))[0]!.bids.map((b) => b.slice(b.indexOf("/mi.", b.indexOf("Book now")) + 5)));
    };
    const lost = { winner: them, winRate: 240 };
    expect(await say([{ won: true }])).toEqual([PRO.bidWon]);
    expect(await say([lost])).toEqual([PRO.lostRate(who, "2.40")]);
    // At the same rate: the reason where the record has one, and only without one that it doesn't say.
    expect(await say([{ ...lost, winRate: 250 }])).toEqual([PRO.lostSame(who)]);
    for (const [why, line] of [[0, PRO.lostRecord], [1, PRO.lostNearer], [2, PRO.lostHome]] as const) expect(await say([{ ...lost, winRate: 250, why }])).toEqual([line(who, "2.50")]);
    for (const [why, line] of [[0, PRO.lostRecord], [1, PRO.lostNearer], [2, PRO.lostHome], [-1, PRO.lostNoWhy]] as const) expect(await say([{ ...lost, winRate: 260, why }])).toEqual([line(who, "2.60")]);
    expect(await say([{ winner: me, winRate: 240 }])).toEqual([PRO.lostMine("2.40")]);
    expect(await say([{}])).toEqual([PRO.nobody]);
    expect(await say([{ by: 0 }])).toEqual([PRO.nobody]);
    expect(await say([{ won: true }, lost, {}])).toEqual([PRO.bidWon, PRO.lostBusy(who, "2.40"), PRO.nobodyBusy]);
    // Another truck's win at the round is no reason for this one's loss.
    expect(await say([{ won: true, truck: 2 }, lost])).toEqual([PRO.bidWon, PRO.lostRate(who, "2.40")]);
    // The round's count, and the win rates, hold the bids that could win; the list under it has them all.
    const counts = async (rowsNow: Bid[]): Promise<[string, number, string]> => {
      own().bids = [{ day: t - 1, v: rowsNow.flatMap(bid) }];
      return on("loads", async (root) => {
        const f = await open(root, "bids");
        const r = roundsOf(f)[0]!;
        return [/Won \d+ of \d+/.exec(r.head)![0], r.bids.length, cells(tags(f, "table")[0]!)[0]![1]!];
      });
    };
    expect(await counts([{ won: true }, lost, {}])).toEqual(["Won 1 of 1", 3, "1 of 1 · 100%"]);
    expect(await counts([{ won: true, truck: 2 }, { winner: me, winRate: 240 }])).toEqual(["Won 1 of 1", 2, "1 of 1 · 100%"]);
    expect(await counts([{ won: true, truck: 2 }, lost, {}])).toEqual(["Won 1 of 3", 3, "1 of 3 · 33%"]);
    // A lane and a Book now that left the record; and a truck that never had a number here, by no number at all.
    const mine = x.w.trucksByCompany.get(x.c.id)![0]!;
    const other = x.w.trucks.find((k) => k.companyId !== x.c.id && k.id > 50)!;
    for (const [truck, name] of [[mine.id, PRO.bidTruck(1)], [other.id, PRO.truckNoNumber]] as const) {
      own().bids = [{ day: t - 1, v: bid({ truck, o: -1, d: -1, eq: -1, bookNow: -1, by: 0 }) }];
      await on("loads", async (root) => {
        const b = roundsOf(await open(root, "bids"))[0]!.bids[0]!;
        expect(b.startsWith(`${PRO.laneUnknown} ${name} ${PRO.bidAt("you", "2.50", null)}`), b).toBe(true);
      });
    }
  });

  it("in a world that plays it: a bid by hand on a load a rival booked before the round never ran, and the fold says such a bid isn't there", async () => {
    const g = proWorld(7_448);
    S.game = g.g as never;
    g.g.onEvent((e) => hearRecords(g.w, e));
    g.c.delivered = 1;
    stand(g, "paid");
    const truck = g.w.trucksByCompany.get(g.c.id)![0]!;
    let said = "";
    for (let hour = 0; hour < 24 * 6 && !said; hour++) {
      g.g.stepHour();
      for (const l of [...g.w.loads.values()]) {
        if (said || l.status !== "open") continue;
        const ask = l.bookNow - 0.01;
        if (!g.g.act({ type: "place_bid", truckId: truck.id, loadId: l.id, rate: ask }).ok) continue;
        for (const t of g.w.trucks) {
          if (said || t.companyId === g.c.id || t.status !== "idle" || t.hub !== l.origin) continue;
          const them = g.w.companies[t.companyId - 1]!;
          if (bookLoad(g.w, them, t, l, 0, false) === null) said = PRO.bidAt("you", ask.toFixed(2), l.bookNow.toFixed(2));
        }
        if (!said) g.g.act({ type: "cancel_bid", truckId: truck.id });
      }
    }
    expect(said).toBeTruthy();
    expect(g.w.manualBids.has(truck.id)).toBe(true);
    for (let hour = 0; hour < 24; hour++) g.g.stepHour();
    expect(g.w.manualBids.has(truck.id)).toBe(false);
    // Its next round has a bid of its own, which the fold lists; the one before is nowhere in it.
    let next = 0;
    for (let hour = 0; hour < 24 * 12 && !own()?.bids.length; hour++) {
      for (const l of [...g.w.loads.values()]) if (!g.w.manualBids.has(truck.id) && l.status === "open" && g.g.act({ type: "place_bid", truckId: truck.id, loadId: l.id, rate: l.bookNow - 0.02 }).ok) next = l.bookNow - 0.02;
      g.g.stepHour();
    }
    await on("loads", async (root) => {
      const f = words(await open(root, "bids"));
      expect(f).toContain(`You bid ${next.toFixed(2)}/mi`);
      expect(f).not.toContain(said);
      expect(f).toContain(PRO.bidsKept);
      expect(PRO.bidsKept).toContain("gone before its round");
    });
  }, 240_000);

  it("wins by lane and by price over each span are the record's own counts of full days", async () => {
    stand(x, "paid");
    const t = today();
    // Today's bid is in the list and in no span.
    own().bids = [...copy(keep.bids).filter((d) => d.day < t), { day: t, v: bid({ won: true, rate: 999, round: 9_999 }) }];
    await on("loads", async (root) => {
      let f = await open(root, "bids");
      for (const n of [7, 30, 90]) {
        press(byHelp(f, "pro.span").find((b) => b.getAttribute("data-help-arg") === String(n))!);
        await settle();
        f = byId(root, "pro-fold-bids")!;
        const some = could(rows(keep.bids)).filter(([d]) => d >= t - n && d < t).map(([, v]) => v);
        const count = (k: (v: number[]) => string): Map<string, string> => {
          const m = new Map<string, [number, number]>();
          for (const v of some) m.set(k(v), [(m.get(k(v))?.[0] ?? 0) + v[R3.result]!, (m.get(k(v))?.[1] ?? 0) + 1]);
          return new Map([...m].map(([a, [w, b]]) => [a, PRO.winShare(w, b, `${Math.round((w / b) * 100)}%`)]));
        };
        const [allOf, lanes, price] = tags(f, "table").map(cells) as [string[][], string[][], string[][]];
        if (!some.length) {
          expect(words(f)).toContain(PRO.winNone(n));
          continue;
        }
        // Named by its days as Rates' fold names them: the span, or all there is where the record is shorter.
        expect(allOf).toEqual([[n === 90 ? `All ${t} days on record` : `Last ${n} days`, count(() => "")!.get("")!]]);
        const byLane = count((v) => `${hub(v[R3.o]!)} → ${hub(v[R3.d]!)} · ${["dry van", "reefer", "flatbed"][v[R3.eq]!]}`);
        expect(lanes.length).toBe(Math.min(WIN_LANES, byLane.size));
        for (const [k, s] of lanes) expect(s, k).toBe(byLane.get(k!));
        const many = lanes.map(([, s]) => Number(/of (\d+)/.exec(s!)![1]));
        // The lanes with the most bids, and not merely some in order.
        const most = [...byLane.values()].map((s) => Number(/of (\d+)/.exec(s)![1])).sort((a, b) => b - a);
        expect(many).toEqual(most.slice(0, WIN_LANES));
        if (n === 90) expect(most[0]).toBeGreaterThan(most.at(-1)!);
        const byPrice = count((v) => {
          const s = v[R3.rate]! / v[R3.bookNow]!;
          return s >= 1 ? "At Book now or over" : s >= 0.95 ? "95% to 100% of Book now" : s >= 0.9 ? "90% to 95% of Book now" : s >= 0.8 ? "80% to 90% of Book now" : "Under 80% of Book now";
        });
        expect(new Map(price as [string, string][])).toEqual(byPrice);
      }
    });
  });

  it("a bid waiting for its round isn't there, and is once the round is over", async () => {
    const g = proWorld(7_447);
    S.game = g.g as never;
    g.g.onEvent((e) => hearRecords(g.w, e));
    g.c.delivered = 1;
    stand(g, "paid");
    const truck = g.w.trucksByCompany.get(g.c.id)![0]!;
    const fold = (): Promise<string> => on("loads", async (root) => words(await open(root, "bids")));
    let rate = 0;
    for (let hour = 0; hour < 24 * 6 && !rate; hour++) {
      g.g.stepHour();
      for (const l of g.w.loads.values()) if (!rate && l.status === "open" && g.g.act({ type: "place_bid", truckId: truck.id, loadId: l.id, rate: l.bookNow - 0.03 }).ok) rate = l.bookNow - 0.03;
    }
    expect(rate).toBeGreaterThan(0);
    const said = PRO.bidAt("you", rate.toFixed(2), (rate + 0.03).toFixed(2));
    let hours = 0;
    while (!own()?.bids.some((d) => d.v.length)) {
      const now = await fold();
      expect(now).toContain(PRO.bidsNone);
      expect(now).not.toContain(rate.toFixed(2));
      g.g.stepHour();
      expect(++hours).toBeLessThan(24);
    }
    expect(await fold()).toContain(said);
    // With that round on record, the next bid in leaves the fold as it was.
    let next = false;
    for (let hour = 0; hour < 24 * 12 && !next; hour++) {
      const before = await fold();
      for (const l of g.w.loads.values()) if (!next && l.status === "open" && g.g.act({ type: "place_bid", truckId: truck.id, loadId: l.id, rate: l.bookNow - 0.04 }).ok) next = true;
      if (next) expect(await fold()).toBe(before);
      g.g.stepHour();
    }
    expect(next).toBe(true);
  }, 240_000);

  it("no other company's bid that lost is there", async () => {
    stand(x, "paid");
    const before = await on("loads", async (root) => words(await open(root, "bids")));
    // Every company the fold names won a load the company bid on, or is the company's own.
    const winners = new Set(rows(keep.bids).filter(([, v]) => v[R3.result] === 0 && v[R3.winner]! > 0).map(([, v]) => nameOf(v[R3.winner]!)));
    const others = x.w.companies.map((c) => c.name).filter((n) => n.length > 5 && !winners.has(n));
    expect(others.length).toBeGreaterThan(50);
    expect(others.filter((n) => before.includes(n))).toEqual([]);
    const mine = new Set(x.w.trucksByCompany.get(x.c.id)!.map((t) => t.id));
    expect(rows(own().bids).every(([, v]) => mine.has(v[R3.truck]!))).toBe(true);
  });

  it("for a company that came after the record began, the line says the company's own first day", async () => {
    stand(x, "paid");
    const t = today();
    const came = x.c.createdDay;
    x.c.createdDay = 30;
    try {
      // A day the market's record misses from before the company came is none of its days.
      rec().r1Days = rec().r1Days.filter((d) => d.day !== 20);
      await on("loads", async (root) => {
        const f = words(await open(root, "bids"));
        expect(f).toContain(PRO.reach(weekdayDate(30), t - 30));
        // And the win rate names the company's own days, where they are fewer than the span.
        press(byHelp(root, "pro.span")[1]!);
        await settle();
        expect(cells(tags(byId(root, "pro-fold-bids")!, "table")[0]!)[0]![0]).toBe(`All ${t - 30} days on record`);
        expect(f).not.toContain(weekdayDate(20));
      });
      // Rates' record is the market's, whenever the company came.
      await on("rates", async (root) => expect(words(await open(root, "markets"))).toContain(PRO.reach(weekdayDate(0), t)));
    } finally {
      x.c.createdDay = came;
    }
  });

  it("a company with no bid through a round has one calm sentence and no table", async () => {
    stand(x, "paid");
    own().bids = [];
    await on("loads", async (root) => {
      const f = await open(root, "bids");
      expect(words(f)).toContain(PRO.bidsNone);
      expect([tags(f, "table").length, tags(f, "ul").length, byHelp(f, "pro.span").length]).toEqual([0, 0, 0]);
    });
  });
});

describe("a company on its third day", () => {
  it("both folds say how young the record is, and show no figure of a day that isn't there", async () => {
    const g = proWorld(7_446);
    S.game = g.g as never;
    g.g.onEvent((e) => hearRecords(g.w, e));
    g.c.firstHandBidDay = 0;
    g.c.delivered = 1;
    expect(g.g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    while (Math.floor(g.w.t / DAY) < 2 || g.w.t % DAY < 600) g.g.stepHour();
    stand(g, "trial");
    await on("rates", async (root) => {
      const f = await open(root, "markets");
      expect(cells(tags(f, "table")[0]!).slice(1).map((r) => r[0]!.replace(/ · \d+ loads?$/, ""))).toEqual([PRO.today, PRO.allDays(2)]);
      expect(words(f)).toContain(PRO.reach(weekdayDate(0), 2));
      expect(words(f)).toContain(PRO.wayNone);
      expect(words(f)).not.toMatch(/NaN|undefined|null|Infinity/);
    });
    await on("loads", async (root) => {
      const f = await open(root, "bids");
      expect(words(f)).not.toMatch(/NaN|undefined|null|Infinity/);
      expect(words(f)).toContain(own().bids.length ? PRO.reach(weekdayDate(g.c.createdDay), 2 - g.c.createdDay) : PRO.bidsNone);
    });
    // The first day: nothing closed yet.
    const keepT = g.w.t;
    g.w.t = 700;
    rec().r1Days = [];
    await on("rates", async (root) => {
      const f = await open(root, "markets");
      expect(cells(tags(f, "table")[0]!).slice(1).map((r) => r[0])).toEqual([PRO.today]);
      expect(words(f)).toContain(PRO.reachNone);
    });
    // A bid through its round on that day is there, with no line on a record of days: none has closed.
    own().bids = [{ day: 0, v: bid({ min: 360, by: 0 }) }];
    await on("loads", async (root) => {
      const f = words(await open(root, "bids"));
      expect(f).toContain(`${PRO.bidAt("you", "2.50", "3.00")} ${PRO.nobody}`);
      expect(f).not.toContain(PRO.reachNone);
      expect(f).not.toContain("The record starts");
    });
    // With one day closed the line is there, and the win rate names that day.
    g.w.t = DAY + 60;
    await on("loads", async (root) => {
      const f = await open(root, "bids");
      expect(words(f)).toContain(PRO.reach(weekdayDate(g.c.createdDay), 1));
      expect(cells(tags(f, "table")[0]!)).toEqual([["The 1 day on record", "0 of 1 · 0%"]]);
    });
    g.w.t = keepT;
  }, 240_000);
});

describe("where they stand", () => {
  const PLACES = [["rates", false, "markets"], ["loads", false, "bids"], ["loads", true, "bids"]] as const;

  it("a shut fold calls no reader, on Rates, on the board with a truck to book and with none, and on its table; an open one does", async () => {
    stand(x, "paid");
    for (const [tab, table, k] of PLACES)
      for (const none of [false, true]) {
        if (none && tab === "rates") continue;
        const look = () =>
          on(tab, async (root, again) => {
            calls.n = {};
            await again();
            await again();
            expect(byId(root, `pro-fold-${k}`), `${tab} ${table}`).toBeTruthy();
            expect(calls.n, `${tab} ${table} ${none}`).toEqual({});
            await open(root, k);
            expect(readers(), `${tab} ${table} ${none}`).toBeGreaterThan(1);
            // Shut again, it costs nothing again.
            const d = byId(root, `pro-fold-${k}`)!;
            d.open = false;
            press(d, "toggle");
            await settle();
            calls.n = {};
            await again();
            expect(calls.n).toEqual({});
            // The table has its own line for a company with no idle truck, and the fold is under it too.
            if (table && none)
              await noTrucks(x, async () => {
                await again();
                expect(words(root)).toContain("You don't have any idle trucks right now");
                expect([byId(root, "pro-fold-bids") !== undefined, calls.n]).toEqual([true, {}]);
              });
          }, { table });
        await (none && !table ? noTrucks(x, look) : look());
      }
  });

  it("a shut fold reads nothing off the record itself either, whatever it calls", async () => {
    stand(x, "paid");
    let reads = 0;
    /** Every field of the record counted as it is read; returns what puts it back. */
    const watch = (o: object): (() => void) => {
      const plain = Object.getOwnPropertyDescriptors(o);
      for (const k of Object.keys(plain)) {
        let v = plain[k]!.value as unknown;
        Object.defineProperty(o, k, { configurable: true, enumerable: true, get: () => (reads++, v), set: (n: unknown) => void (v = n) });
      }
      return () => Object.defineProperties(o, plain);
    };
    const mine = own();
    const back = [watch(mine), watch(rec())];
    try {
      for (const [tab, table, k] of PLACES)
        for (const none of [false, true]) {
          if (none && (tab === "rates" || table)) continue;
          const look = () =>
            on(tab, async (root, again) => {
              reads = 0;
              await again();
              await again();
              expect(byId(root, `pro-fold-${k}`)).toBeTruthy();
              expect(reads, `${tab} ${table} ${none}, shut`).toBe(0);
              await open(root, k);
              expect(reads, `${tab} ${table} ${none}, open`).toBeGreaterThan(0);
            }, { table });
          await (none ? noTrucks(x, look) : look());
        }
    } finally {
      for (const f of back.reverse()) f();
    }
  });

  /** Both folds drawn by themselves with every figure they have, opened, and every control of theirs pressed. (A figure's press opens the sheet, which is Explain.tsx's.) */
  const pressAll = async (): Promise<number> => {
    let pressed = 0;
    await withMiniDom(async (root) => {
      const lane = (d: DayRows[]): void => void (rec().r1Lanes = d);
      lane([{ day: today() - 1, v: [1, 2, 0, 5, 222] }]);
      const again = async (): Promise<void> => (bumpData(), draw(root, h("div", null, h(MarketsPro, { eq: "van", lanes: [{ o: 1, d: 2, n: 1, sum: 2 }], ratio: String }), h(BidsPro, null))), await settle());
      await again();
      for (const k of ["markets", "bids"] as const) await open(root, k);
      const pick = byHelp(root, "pro.city")[0]!;
      (pick as unknown as { value: string }).value = "3";
      press(pick, "change");
      await again();
      for (const k of ["pro.rate", "pro.ratio", "pro.way", "pro.laneRate", "pro.round", "pro.win"]) expect(byHelp(root, k).length, k).toBeGreaterThan(0);
      for (const k of ["pro.older", "pro.newer", "pro.span"]) {
        const n = byHelp(root, k).length;
        expect(n, k).toBeGreaterThan(0);
        for (let i = 0; i < (k === "pro.span" ? n : 1); i++) {
          press(byHelp(root, k)[i]!);
          pressed++;
          await settle();
          await again();
        }
      }
      for (const k of ["markets", "bids"] as const) {
        const d = byId(root, `pro-fold-${k}`)!;
        d.open = false;
        press(d, "toggle");
        await settle();
      }
    });
    return pressed;
  };

  it("opening the folds and pressing all there is in them writes nothing to the browser's storage", async () => {
    stand(x, "paid");
    const gl = globalThis as Record<string, unknown>;
    const names = ["localStorage", "sessionStorage", "indexedDB"] as const;
    const had = names.map((k) => Object.getOwnPropertyDescriptor(gl, k));
    const writes: string[] = [];
    const m = new Map<string, string>();
    const store = (name: string) =>
      new Proxy({ getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => (writes.push(`${name} ${k}`), void m.set(k, v)), removeItem: (k: string) => void writes.push(`${name} ${k}`), clear: () => void writes.push(name), open: () => (writes.push(name), {}) } as Record<string, unknown>, {
        set: (_o, k) => (writes.push(`${name} ${String(k)}`), true),
      });
    for (const k of names) Object.defineProperty(gl, k, { configurable: true, writable: true, value: store(k) });
    try {
      expect(await pressAll()).toBe(5);
      expect(writes).toEqual([]);
      // And a write would be seen.
      localStorage.setItem("a", "b");
      (sessionStorage as unknown as Record<string, string>).c = "d";
      expect(writes).toEqual(["localStorage a", "sessionStorage c"]);
    } finally {
      names.forEach((k, i) => (had[i] ? Object.defineProperty(gl, k, had[i]!) : delete gl[k]));
    }
  });

  it("the folds read the world's clock and never the real one", async () => {
    stand(x, "paid");
    const Real = Date;
    const reads: string[] = [];
    /** A read by the page's own code, and not by the test runner's, nor by the page's redraw, which times itself (state.ts emit). */
    const note = (): void => {
      const from = (new Error().stack ?? "").split("\n").find((l) => l.includes("/apps/web/src/"));
      if (from && !/at emit \(.*\/src\/state\.ts/.test(from)) reads.push(from.trim());
    };
    const Watched = new Proxy(Real, {
      construct: (t, a: unknown[], n) => (a.length || note(), Reflect.construct(t, a, n) as object),
      apply: (t, self, a) => (note(), Reflect.apply(t as never, self, a) as string),
      get: (t, k) => (k === "now" ? () => (note(), Real.now()) : (Reflect.get(t, k) as unknown)),
    });
    const perf = performance.now.bind(performance);
    const spy = vi.spyOn(performance, "now").mockImplementation(() => (note(), perf()));
    vi.stubGlobal("Date", Watched);
    try {
      expect(await pressAll()).toBe(5);
      expect(reads).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
      spy.mockRestore();
    }
    expect(Date).toBe(Real);
  });

  it("with Pro the fold, without it the locked row once, where Pro shows; nothing where it doesn't", async () => {
    for (const width of [1280, 375])
      for (const [tab, table, k] of PLACES) {
        if (table && width === 375) continue;
        for (const s of ["paid", "trial", "handOn", "lapsed", "lapsedPaid", "never", "handOff"] as const) {
          const has = s === "paid" || s === "trial" || s === "handOn";
          stand(x, s);
          setSwitch(x.w, true);
          const look = () =>
            on(tab, (root) => {
              expect([all(root).filter((e) => e.getAttribute("id") === `pro-fold-${k}`).length, all(root).filter((e) => e.getAttribute("id") === `pro-row-${k}`).length], `${tab} ${s}`).toEqual(has ? [1, 0] : [0, 1]);
              expect(words(root).includes(k === "markets" ? PRO.lockedMarkets : PRO.lockedBids)).toBe(!has);
            }, { table, width });
          await look();
          if (tab === "loads" && !table) await noTrucks(x, look);
        }
        setSwitch(x.w, false);
        await on(tab, (root) => expect(all(root).filter(isPro)).toEqual([]), { table, width });
      }
  }, 240_000);

  it("no screen shows two locked rows with its folds shut", async () => {
    for (const s of ["lapsed", "never"] as const) {
      stand(x, s);
      for (const name of Object.keys(SCREENS)) {
        const sc = SCREENS[name]!;
        if (!sc.tab) continue;
        await on(sc.tab, (root) => {
          const inFold = (e: MiniEl): boolean => tags(root, "details").some((d) => !d.open && all(d).includes(e));
          expect(all(root).filter((e) => has(e, "pro-row") && !inFold(e)).length, `${name} ${s}`).toBeLessThanOrEqual(1);
        });
      }
    }
  }, 240_000);

  it("the board's foot, below its last load", async () => {
    stand(x, "paid");
    await on("loads", (root) => {
      const stack = tags(root, "div").filter((e) => e.childNodes.includes(byId(root, "pro-fold-bids")!))[0]!;
      const kids = stack.childNodes.filter((n): n is MiniEl => n instanceof MiniEl);
      expect(kids.at(-1)!.getAttribute("id")).toBe("pro-fold-bids");
    });
  });

  it("switched off, drawing them is nothing at all", async () => {
    setSwitch(x.w, false);
    await withMiniDom(async (root) => {
      draw(root, h(BidsPro, null));
      await settle();
      expect(words(root)).toBe("");
    });
    const r = await drawScreen("rates");
    expect(r.text).not.toContain(PRO.marketsTitle);
  });
});

describe("Julia's word on every figure", () => {
  it("each figure of the two folds has a line under the pointer and a sheet, and no sheet takes another's key", async () => {
    stand(x, "paid");
    const t = today();
    const used = new Set<string>();
    for (const [tab, k] of [["rates", "markets"], ["loads", "bids"]] as const)
      await on(tab, async (root, again) => {
        if (k === "markets") {
          const names = cells(tags(root, "table").find((q) => words(q).startsWith("Lane Loads"))!)[1]![0]!.split(" → ").map((n) => x.w.net.hubs.findIndex((q) => q.name === n));
          rec().r1Lanes = [{ day: t - 1, v: [...names, 0, 5, 222] }];
          await again();
        }
        const f = await open(root, k);
        for (const e of all(f).filter((q) => q.getAttribute("data-explain"))) {
          used.add(e.getAttribute("data-explain")!);
          expect(helpLine(e.getAttribute("data-help")!)).toBeTruthy();
        }
      });
    // The other folds' figures are held by pro-people.test.ts and pro-ahead-lot.test.ts, the letter's by pro-report.test.ts.
    expect([...used, "pro.cash"].sort()).toEqual(Object.keys(PRO_EXPLAIN).filter((k) => !/^pro\.(haul|team|pay|lost|ahead|lot|report)/.test(k)).sort());
    for (const k of Object.keys(PRO_EXPLAIN)) {
      expect(PENDING_EXPLAIN[k]).toBe(PRO_EXPLAIN[k]);
      expect(k in EXPLAIN(x.w.cfg), k).toBe(false);
      for (const s of Object.values(PRO_EXPLAIN[k]!)) {
        expect(s.length).toBeGreaterThan(20);
        expect(s).not.toMatch(/—|win more|earn more/);
      }
    }
  });

  it("what a posted rate and a win rate are, in the words that hold for them", () => {
    expect(PRO_EXPLAIN["pro.rate"]!.what).toBe("The average price per mile that loads out of this city were first posted at. It shows you what this place usually pays.");
    expect(PRO_EXPLAIN["pro.rate"]!.how).toBe("Every row averages the loads posted in that time, at their first price. A load that waits can cost more later, so the board can show higher prices than these.");
    expect(PRO_EXPLAIN["pro.rate"]!.moves).toBe("The season, and how many trucks are around.");
    expect(helpLine("pro.rate")).toBe("The average price loads out of this city were first posted at. Tap to see how it's counted.");
    expect(helpLine("pro.win")).toBe("How often a bid won when its truck was still free to take the load. Tap to see what counts.");
    expect(PRO_EXPLAIN["pro.win"]!.how).toBe("Once a truck wins a load, its other bids at that round can't win, so they aren't counted. With only a few bids, this can swing a lot.");
    expect(PRO_EXPLAIN["pro.win"]!.moves).toBe("Your price next to Book now, your on-time record, and how close your trucks are.");
    expect(PRO_EXPLAIN["pro.round"]!.how).toContain("A bid isn't counted if its truck won another load at this round, or if another of your trucks won that load.");
    expect(Object.values(PRO_EXPLAIN["pro.round"]!).join(" ")).not.toContain("counts here too");
    expect(PRO.bidsNone).toBe("None of your bids on record has been through a round yet. Once one has, you'll see here how it did.");
    expect([PRO.today, PRO.noneYet, PRO.marketsTitle, PRO_PARTS.find((p) => p.id === "markets")!.name]).toEqual(["Today so far", "None posted yet", "Markets over time", "Markets over time"]);
  });

  it("the kept cash line's sheet is true of it: the whole line, not the last few weeks", () => {
    expect(PRO_EXPLAIN["pro.cash"]!.what).toContain("as far back as the line goes");
    expect(PENDING_EXPLAIN["money.trend"]?.what ?? EXPLAIN(x.w.cfg)["money.trend"]!.what).not.toBe(PRO_EXPLAIN["pro.cash"]!.what);
  });

  it("the sheets' own numbers are the rule's", () => {
    expect(PRO_EXPLAIN["pro.way"]!.how).toContain(`the last ${WAY.last} days with the ${WAY.before} days before`);
    expect(PRO_EXPLAIN["pro.laneRate"]!.how).toContain("5 or more loads");
  });
});

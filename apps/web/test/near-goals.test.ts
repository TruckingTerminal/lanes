import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { standingCard, type Company } from "@lanes/engine";
import { boardRows, vetWall } from "../src/board.js";
import { GOALS } from "../src/copy-goals.js";
import { fdFull, shortDate } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame, type TestLog } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { coOf, nextDoor, nextStreakMark, progressOf, STREAK_MARKS, strictPassed, weekView, type CoWeeks, type Pick } from "../src/neargoals.js";
import { flowsBetween, pace, weekSoFar } from "../src/nexttruck.js";
import { loadsBetween } from "../src/payday.js";
import { bookedBetween } from "../src/people.js";
import { pickRival, rivalGapLine, spotOf } from "../src/ranks.js";
import { companyLog } from "../src/records.js";
import { wallReachMi } from "../src/sitsui.js";
import { GAME_RUN } from "./gamerun.js";

const DAY = 1440;
const WEEK = 7 * DAY;
const up50 = (x: number): number => Math.ceil(x / 50) * 50;

/** A one-truck company that books its first load by hand and then lets the dispatcher work, as the page's first hour goes. */
async function start(seed: number, hub: string) {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  g.onEvent((e) => hearRecords(g.w, e));
  const c = g.join("Week Three Freight", "oo", hub)!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
  g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id });
  g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
  return { g, c };
}

/** What a pick's target must be, read from the named function as the week began (the hour the pick was made). */
function expectTarget(g: TestGame, c: Company, x: Pick, week: number, co: CoWeeks): void {
  const w = g.w;
  const from = week * 7;
  const L = companyLog(w, c);
  switch (x.kind) {
    case "ahead":
      expect(!pace(w, c) || pace(w, c)!.perWeekFd <= 0).toBe(true);
      break;
    case "kept": {
      const p = pace(w, c)!.perWeekFd;
      const f = flowsBetween(w, c, from - 7, from);
      const last = f ? f.inFd - f.outFd : null;
      expect(x.target).toBe(up50(0.75 * (last !== null && last > 0 ? Math.min(p, last) : p)));
      break;
    }
    case "bestDay":
      expect(x.target).toBe(co.history.find((h) => h.week === week - 1)!.best);
      expect(L!.n).toBeGreaterThanOrEqual(5);
      break;
    case "loads": {
      const last = loadsBetween(w, c.id, from - 7, from).length;
      const weeks = Math.max(1, Math.min(4, Math.floor((from - c.createdDay) / 7)));
      const usual = Math.round(loadsBetween(w, c.id, from - 7 * weeks, from).length / weeks);
      expect(x.target).toBe(Math.max(2, Math.min(last + 1, usual)));
      expect(x.target).toBeLessThanOrEqual(Math.max(2, last + 1));
      break;
    }
    case "streak": {
      const last = loadsBetween(w, c.id, from - 7, from).length;
      expect(x.target).toBe(nextStreakMark(L!.streak));
      expect(STREAK_MARKS).toContain(x.target);
      expect(x.target - L!.streak).toBeLessThanOrEqual(last + 1);
      break;
    }
    case "towns": {
      const last = loadsBetween(w, c.id, from - 7, from).length;
      expect(last).toBeGreaterThanOrEqual(3);
      expect(x.target).toBe(L!.towns.size + (last >= 5 ? 2 : 1));
      break;
    }
    case "tier": {
      const card = standingCard(w, c, x.hub!)!;
      expect(x.target).toBe(card.next!.tier);
      // The next tier's loads are in: the gap is within last week's loads + 1, and here within none.
      expect(card.next!.loads - card.score).toBeLessThanOrEqual(1e-9);
      break;
    }
    case "rival": {
      const r = pickRival(w, c, "miles")!;
      expect(r.ahead).toBe(true);
      expect(x.rivalId).toBe(r.spot.row.c.id);
      expect(rivalGapLine(w, c, "miles", r.spot)).not.toBeNull();
      break;
    }
    case "yours": {
      const last = bookedBetween(w, c, from - 7, from).you.loads;
      expect(x.target).toBe(Math.min(3, Math.max(1, last + 1)));
      break;
    }
  }
}

/** Where a pick stands, against its source, at this hour. */
function expectProgress(g: TestGame, c: Company, x: Pick, week: number, co: CoWeeks): void {
  const w = g.w;
  const from = week * 7;
  const L = companyLog(w, c);
  const p = progressOf(w, c, x, week);
  switch (x.kind) {
    case "ahead": {
      const f = weekSoFar(w, c)!;
      const k = f.inFd - f.outFd;
      expect(p.figure).toBe(GOALS.aheadNow(`${k >= 0.5 ? "+" : ""}${fdFull(k)}`));
      break;
    }
    case "kept": {
      const f = weekSoFar(w, c)!;
      expect(p.figure).toBe(GOALS.keptNow(fdFull(f.inFd - f.outFd)));
      break;
    }
    case "bestDay":
      if (L && Math.floor(L.today.day / 7) === week) expect(co.best).toBeGreaterThanOrEqual(L.today.payFd);
      expect(p.figure).toBe(GOALS.bestDayNow(fdFull(co.best)));
      break;
    case "loads":
      expect(p.figure).toBe(GOALS.loadsNow(loadsBetween(w, c.id, from, from + 7).length, x.target));
      break;
    case "streak":
      expect(p.figure).toBe(GOALS.streakNow(L?.streak ?? 0));
      break;
    case "towns":
      expect(p.figure).toBe(GOALS.townsNow(Math.min((L?.towns.size ?? 0) - x.base, x.target - x.base), x.target - x.base));
      break;
    case "tier": {
      const card = standingCard(w, c, x.hub!)!;
      if (card.next && card.next.tier <= x.target) expect(p.share).toBeCloseTo(Math.min(1, Math.max(0, card.score) / card.next.loads), 9);
      break;
    }
    case "rival": {
      const r = spotOf(w, w.companies[x.rivalId! - 1]!, "miles");
      if (r) expect(p.figure).toBe(x.doneT !== undefined ? GOALS.rivalPassed(w.companies[x.rivalId! - 1]!.name) : rivalGapLine(w, c, "miles", r));
      break;
    }
    case "yours":
      expect(p.figure).toBe(GOALS.yoursNow(bookedBetween(w, c, from, from + 7).you.loads, x.target));
      break;
  }
}

/** Steps a world hour by hour for `days`, checking the picks, the targets, the progress and done as it goes. */
function run(g: TestGame, c: Company, days: number) {
  const seen = new Map<string, number>();
  const weeks: { week: number; kinds: string[] }[] = [];
  let lastWeek: number | null = null;
  let lastClosed: number | null = null;
  let judged = 0;
  for (let h = 0; h < 24 * days; h++) {
    g.stepHour();
    const w = g.w;
    const co = coOf(w, c.id);
    if (!co) continue;
    if (co.closed && co.closed.week !== lastClosed) {
      // The week's turn: the money goals and the tier judged as Sunday's review left them, the count into the history.
      const cw: number = co.closed.week;
      lastClosed = cw;
      expect(w.t).toBe((cw * 7 + 7) * DAY);
      const f = flowsBetween(w, c, cw * 7, cw * 7 + 7)!;
      for (const x of co.closed.picks) {
        if (x.kind === "ahead") expect(x.doneT !== undefined, "ahead").toBe(f.inFd - f.outFd > 0.5);
        if (x.kind === "kept") expect(x.doneT !== undefined, "kept").toBe(f.inFd - f.outFd >= x.target - 0.5);
        if (x.kind === "tier") expect(x.doneT !== undefined, "tier").toBe(standingCard(w, c, x.hub!)!.tier >= x.target);
        if (x.doneT !== undefined && seen.has(`${cw}:${x.slot}`)) expect(x.doneT).toBe(seen.get(`${cw}:${x.slot}`));
      }
      expect(co.history.at(-1)).toEqual({ week: cw, done: co.closed.picks.filter((x) => x.doneT !== undefined).length, of: co.closed.picks.length, best: co.history.at(-1)!.best });
      judged += co.closed.picks.filter((x) => x.slot === 0).length;
    }
    if (co.week === null) continue;
    const week = co.week;
    if (week !== lastWeek) {
      // A new week's three: picked at its first hour, or at the first load while three days or more remain.
      const dayStart = w.t % WEEK < 60;
      expect(dayStart || (week * 7 + 7) * DAY - w.t >= 3 * DAY).toBe(true);
      if (lastWeek !== null) expect(dayStart).toBe(true);
      // One per slot, the money and work slots always, the third when one fits.
      const slots = co.picks.map((x) => x.slot);
      expect(slots.slice(0, 2)).toEqual([0, 1]);
      expect(slots.length === 2 || slots[2] === 2).toBe(true);
      for (const x of co.picks) expectTarget(g, c, x, week, co);
      weeks.push({ week, kinds: co.picks.map((x) => x.kind) });
      lastWeek = week;
    }
    for (const x of co.picks) {
      expectProgress(g, c, x, week, co);
      const key = `${week}:${x.slot}`;
      if (x.doneT !== undefined) {
        // Done is set once; the money goals and the tier only at a week's turn, after Sunday's review.
        if (seen.has(key)) expect(x.doneT).toBe(seen.get(key));
        seen.set(key, x.doneT);
        if (x.kind === "ahead" || x.kind === "kept" || x.kind === "tier") expect(x.doneT % WEEK).toBe(0);
      } else expect(seen.has(key)).toBe(false);
    }
  }
  return { weeks, judged, co: coOf(g.w, c.id)! };
}

describe("this week's three", () => {
  for (const [seed, hub] of [
    [12345, "DAL"],
    [777, "CHI"],
  ] as const) {
    it(`picks one goal a slot each week from the world's own counts, and follows them to done (seed ${seed})`, async () => {
      const { g, c } = await start(seed, hub);
      const w = g.w;
      // The next door before day 30: the standard words, the config's days, the board's held loads.
      const k = w.cfg.fraud.vetting;
      const door0 = nextDoor(w, c)!;
      expect(door0.line).toBe(GOALS.doorStandard(shortDate(c.authority.since + k.standard.minAuthorityDays), k.standard.minAuthorityDays));
      const t1 = w.trucksByCompany.get(c.id)![0]!;
      const held = boardRows(w, c, t1, { dest: "any", maxDh: wallReachMi(w, c, t1), query: "" }).filter((r) => vetWall(w, c, r.l) !== null).length;
      expect(door0.held).toEqual({ n: held, truck: 1 });

      const { weeks, judged, co } = run(g, c, 42);
      expect(weeks.length).toBeGreaterThanOrEqual(4);
      expect(judged).toBeGreaterThanOrEqual(3);
      // Every closed week is in the history, once, with its count.
      for (const h of co.history) {
        expect(h.done).toBeLessThanOrEqual(h.of);
        expect(h.of === 2 || h.of === 3).toBe(true);
      }
      expect(new Set(co.history.map((h) => h.week)).size).toBe(co.history.length);
      const v = weekView(w, c)!;
      expect(v.rows.map((r) => r.pick)).toEqual(co.picks);

      // Past day 30, the strict words with the config's floors and the company's own count.
      const age = Math.floor(w.t / DAY) - c.authority.since;
      if (!strictPassed(w, c) && age >= k.standard.minAuthorityDays) {
        const d = nextDoor(w, c)!;
        const have = Math.floor(c.delivered);
        const date = shortDate(c.authority.since + k.strict.minAuthorityDays);
        expect([GOALS.doorStrict(k.strict.minDelivered, have, k.strict.minAuthorityDays, date), GOALS.doorStrictDate(k.strict.minAuthorityDays, date), GOALS.doorStrictLoads(k.strict.minDelivered, have, k.strict.minAuthorityDays)]).toContain(d.line);
        const t = w.trucksByCompany.get(c.id)![0]!;
        const n = boardRows(w, c, t, { dest: "any", maxDh: wallReachMi(w, c, t), query: "" }).filter((r) => vetWall(w, c, r.l) !== null).length;
        expect(d.held!.n).toBe(n);
      }

      // History is capped at 52 weeks.
      for (let i = 0; i < 60; i++) co.history.unshift({ week: -100 - i, done: 0, of: 3, best: 0 });
      const before = co.week!;
      while (coOf(w, c.id)!.week === before) g.stepHour();
      expect(co.history).toHaveLength(52);
      expect(co.history.at(-1)!.week).toBe(before);

      if (seed === 12345) {
        // Another device replays the log and gets the same picks, the same done minutes and the same history.
        const r = await TestGame.restore(JSON.parse(JSON.stringify(g.log)) as TestLog, undefined, null, hearRecords, GAME_RUN);
        const again = coOf(r.w, r.player!.id)!;
        const mine = coOf(w, c.id)!;
        expect(again.week).toBe(mine.week);
        expect(again.picks).toEqual(mine.picks);
        expect(again.history).toEqual(mine.history.filter((h) => h.week >= 0));
      }
    }, 600_000);
  }

  it("says nothing that promises money or tokens", () => {
    const texts: string[] = [];
    const walk = (o: unknown): void => {
      if (typeof o === "string") texts.push(o);
      else if (typeof o === "function") texts.push(String((o as (...a: unknown[]) => unknown)("2", "3", "4", "Jan 2")));
      else if (o && typeof o === "object") for (const v of Object.values(o)) walk(v);
    };
    walk(GOALS);
    expect(texts.length).toBeGreaterThan(40);
    for (const t of texts) expect(t, t).not.toMatch(/earn|reward|bonus|token/i);
    // The next door says "vet" and no other word for why brokers check carriers.
    for (const t of [GOALS.doorStandard("Feb 1", 30), GOALS.doorStrict(25, 19, 90, "Apr 1"), GOALS.doorOpen]) expect(t).toMatch(/\bvet\b/);
  });

  it("sits on Money before the next truck, its moment beside the trophies', its count on Company", () => {
    const src = (p: string) => readFileSync(join(__dirname, "..", "src", p), "utf8");
    const money = src("ui/panels/Money.tsx");
    expect(money.indexOf("<NearGoals />")).toBeGreaterThan(0);
    expect(money.indexOf("<NearGoals />")).toBeLessThan(money.indexOf("<NextTruck />"));
    const hero = src("ui/HeroMoment.tsx");
    const guard = /watchTrophies\((.+)\);/.exec(hero)![1]!;
    expect(hero).toContain(`watchGoals(${guard});`);
    expect(hero.indexOf("watchGoals(")).toBeGreaterThan(hero.indexOf("watchTrophies("));
    expect(src("ui/panels/Company.tsx")).toMatch(/function RecordsCard[\s\S]*<WeeksAllThree c=\{c\} \/>[\s\S]*function Plate/);
  });
});

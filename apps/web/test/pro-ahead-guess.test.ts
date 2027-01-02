import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyAction, askOf, companyAccount, createTruck, feeRecord, payFloor, poolOf, type Company } from "@lanes/engine";
import { owedBy, owedTo } from "../src/books.js";
import { PRO } from "../src/copy-pro.js";
import { leaseWeeklyMin } from "../src/confirmspecs.js";
import { breakdown, PRO_EXPLAIN, type Breakdown } from "../src/explain.js";
import { openLoan } from "../src/finance.js";
import { fdFull, shortDate, weekdayDate } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { weekCosts } from "../src/ledger.js";
import { flowsBetween, nextGoal, pace, storeChoice, truckChoices } from "../src/nexttruck.js";
import { fourWeeks, guessAhead, moneyAhead, nextTruckAhead, type Ahead, type Guess, type NextTruck } from "../src/pro/ahead.js";
import { ANY, isAny, keepSearch, lotMatches, lotSearch } from "../src/pro/lotwatch.js";
import { haulFigures } from "../src/pro/readers.js";
import { R4, R6, R6_F, recorderOf, TIERS } from "../src/pro/recorder.js";
import { bumpData, markKey, S } from "../src/state.js";
import { AheadPro } from "../src/ui/pro/AheadPro.js";
import { HaulsPro } from "../src/ui/pro/HaulsPro.js";
import { LotPro } from "../src/ui/pro/LotPro.js";
import { feesWorld } from "./fees-a-world.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";
import { quietWorld, watchCash, type Posted, type QuietWorld } from "./pro-quiet.js";
import { browserBits, cashOf, cashTo, pastWorld, PRO_ON, putAway, stand, type FeesWorld } from "./pro-world.js";

/**
 * The guesses in "Your money, further ahead" (ui/pro/AheadPro.tsx, pro/ahead.ts): the second line on the chart, the next
 * truck's payback and its cost a week bought and leased; and the count on the used lot's own row (ui/pro/LotPro.tsx). The
 * guess is held against a company played on, which pays every bill it gets.
 */
const DAY = 1440;
const today = (o: FeesWorld): number => Math.floor(o.w.t / DAY);
/** A two-truck company under its dispatcher, with cash enough for every bill. */
function steadyWorld(seed: number): FeesWorld {
  // The cash comes on its first day, a part of one, which is in no four full weeks.
  const x = feesWorld(PRO_ON, seed, 10, "fleet");
  const { g, w, c } = x;
  g.onEvent((e) => hearRecords(w, e));
  c.firstHandBidDay = 0;
  cashTo(w, c, 200_000);
  const second = w.trucksByCompany.get(c.id)!.find((t) => !t.driverId)!;
  const s = poolOf(w, "driver")[0]!;
  for (const a of [{ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: second.id }, { type: "pay_fee", in: "fd", file: true }, { type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }] as const) expect(g.act(a as never).ok).toBe(true);
  return x;
}

interface Look {
  day: number;
  a: Ahead;
  g: Guess;
  owed: number;
}
let x: FeesWorld;
let q: QuietWorld;
/** The fold's words the night before its four weeks are up, and at each look from then on. */
let early: { text: string; paths: number; figs: string[] };
let ready = 0;
const looks: Look[] = [];
const daily = new Map<number, number>();
let posts: Posted[] = [];
const was = { game: S.game, tab: S.tab };

const words = (e: MiniEl): string => (e.childNodes.length ? e.childNodes.map((n) => (n instanceof MiniEl ? words(n) : n.data)).join(" ") : "").replace(/\s+/g, " ").trim();
const tags = (root: MiniEl, t: string): MiniEl[] => all(root).filter((e) => e.localName === t);
const figs = (root: MiniEl): MiniEl[] => all(root).filter((e) => /\bfig\b/.test(e.getAttribute("class") ?? ""));
const fig = (root: MiniEl, k: string): MiniEl | undefined => figs(root).find((e) => e.getAttribute("data-explain") === k);
const byId = (root: MiniEl, id: string): MiniEl => all(root).find((e) => e.getAttribute("id") === id)!;
const byHelp = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === k);

/** One fold drawn by itself, opened. */
const draws = { ahead: () => h(AheadPro, { above: true }), lot: () => h(LotPro, null), people: () => h(HaulsPro, null) };
function on<T>(k: keyof typeof draws, f: (fold: () => MiniEl) => Promise<T> | T, shut = false): Promise<T> {
  return withMiniDom(async (root) => {
    paperCanvas();
    draw(root, draws[k]());
    await settle();
    if (!shut) {
      const d = byId(root, `pro-fold-${k}`);
      d.open = true;
      press(d, "toggle");
      await settle();
    }
    return f(() => byId(root, `pro-fold-${k}`));
  });
}
/** What the sheet of a figure is given to show. */
async function sheet(k: string): Promise<Breakdown> {
  return on("ahead", (f) => {
    const real = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = (() => 0) as never;
    (globalThis as { history?: unknown }).history ??= { state: null, pushState: () => undefined };
    try {
      press(fig(f(), k)!);
      // As the sheet itself reads them (ui/Explain.tsx).
      return breakdown(x.w, x.c, S.explain!.key, S.explain!.ctx)!;
    } finally {
      S.explain = null;
      globalThis.requestAnimationFrame = real;
    }
  });
}

beforeAll(async () => {
  browserBits();
  // What a figure's press marks it with.
  (MiniEl.prototype as unknown as { classList: object }).classList ??= { add: () => undefined, remove: () => undefined };
  q = await quietWorld();
  x = steadyWorld(7_501);
  const { g, w, c } = x;
  S.game = g as never;
  stand(x, "paid");
  ready = fourWeeks(w, c)!.day;
  const watch = watchCash(x);
  posts = watch.posts;
  while (today(x) < ready + 56) {
    g.stepHour();
    if (w.t % DAY !== 0) continue;
    const day = today(x);
    daily.set(day, cashOf(w, c));
    // It pays everything it owes, every day.
    expect([feeRecord(w, c)!.dueUsd ?? 0, c.liquidatingSince]).toEqual([0, null]);
    if (day === ready - 1) {
      stand(x, "paid");
      early = await on("ahead", (f) => ({ text: words(f()), paths: all(f()).filter((e) => e.getAttribute("class") === "pro-guess").length, figs: figs(f()).map((e) => e.getAttribute("data-explain")!) }));
    }
    if (day >= ready && (day - ready) % 7 === 0 && day <= ready + 28) {
      const a = moneyAhead(w, c)!;
      looks.push({ day, a, g: guessAhead(w, c, a)!, owed: owedTo(w, c) });
    }
  }
  watch.stop();
  stand(x, "paid");
}, 600_000);
afterEach(() => {
  S.game = x.g as never;
  (x.g as unknown as { inView: string }).inView = "carrier";
  storeChoice(markKey("nexttruck"), null);
  stand(x, "paid");
});
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

describe("the second line: if your next weeks go like your last four", () => {
  it("waits for four full weeks on record, says the day it starts, and is there that day", async () => {
    const row = recorderOf(x.w)!.own.get(x.c.id)!.cash;
    const days = Array.from({ length: row.length / R6_F }, (_, i) => row[i * R6_F + R6.day]!);
    // Every one of the 28 full days before it is on record, and the day before them, whose end is where they start.
    for (let d = ready - 29; d < ready; d++) expect(days, String(d)).toContain(d);
    expect(ready).toBe(days[0]! + 29);
    for (const s of [PRO.aheadGuessFrom(weekdayDate(ready)), PRO.nextFrom(weekdayDate(ready)), PRO.aheadWhat(90)]) expect(early.text).toContain(s);
    for (const s of [PRO.aheadGuess(28), PRO.aheadKeyGuess(28), "a guess"]) expect(early.text).not.toContain(s);
    expect([early.paths, early.figs.filter((k) => ["pro.aheadGuess", "pro.aheadPayback", "pro.aheadBuy", "pro.aheadLease"].includes(k))]).toEqual([0, []]);
    expect(looks[0]!.day).toBe(ready);
    await on("ahead", (f) => {
      const said = words(f());
      for (const s of [PRO.aheadWhat(90), PRO.aheadGuess(28), PRO.aheadKeyBooks, "A guess at the next four weeks"]) expect(said).toContain(s);
      for (const s of ["four full weeks on record", "missing a day", PRO.aheadFalls]) expect(said).not.toContain(s);
    });
  });

  it("is a dashed line of its own class over the next four weeks alone, in the picture's label as a guess, with its end in a row to the nearest thousand", async () => {
    const a = moneyAhead(x.w, x.c)!;
    const g = guessAhead(x.w, x.c, a)!;
    expect(g.nights.map((n) => n.night)).toEqual(Array.from({ length: 28 }, (_, i) => today(x) + i));
    expect(g.end).toBeGreaterThan(10_000);
    const end = fdFull(Math.round(g.end / 1_000) * 1_000);
    await on("ahead", (f) => {
      const [line] = all(f()).filter((e) => e.localName === "path" && e.getAttribute("class") === "pro-guess");
      const at = line!.getAttribute("d")!.split(/[ML]/).filter(Boolean).map((p) => p.trim().split(",").map(Number));
      expect(at.length).toBe(29);
      const lowest = Math.min(...at.map((p) => p[1]!));
      // As far along as its nights are on the books' line of 90.
      expect([at[0]![0], at.at(-1)![0], lowest > 0, Math.max(...at.map((p) => p[1]!)) < 120]).toEqual([7, 108.4, true, true]);
      expect(tags(f(), "svg")[0]!.getAttribute("aria-label")).toContain(`The dashed line is a guess at the next four weeks. It ends at about ${end} FD.`);
      const rows = tags(tags(f(), "table")[0]!, "tr").map((r) => tags(r, "td").map(words));
      expect(rows.slice(2)).toEqual([["After 90 days", `${fdFull(a.end)} FD`], ["In four weeks, as a guess", `about ${end} FD`]]);
      // The low point, the sums and the day list stay the books' own.
      expect(rows[1]![1]).toContain(fdFull(a.low.fd));
    });
  });

  /** The place in the cash record of a day's row. */
  const rowAt = (d: number): number => {
    const row = recorderOf(x.w)!.own.get(x.c.id)!.cash;
    return Array.from({ length: row.length / R6_F }, (_, j) => j * R6_F).find((j) => row[j + R6.day] === d)!;
  };

  it("each of the four weeks is what the books say was kept in it before the holding cost, as Money's pace counts it, and how much more was owed at its end; a typical week is the middle two", () => {
    const { w, c } = x;
    expect(w.t % DAY).toBe(0);
    const t = today(x);
    const g = guessAhead(w, c, moneyAhead(w, c)!)!;
    const row = recorderOf(w)!.own.get(c.id)!.cash;
    const owed = (d: number): number => row[rowAt(d) + R6.owedTo]! - row[rowAt(d) + R6.owedBy]!;
    expect(g.weeks.map((k) => [k.from, k.to])).toEqual([[t - 28, t - 21], [t - 21, t - 14], [t - 14, t - 7], [t - 7, t]]);
    let held = 0;
    let all4 = 0;
    for (const k of g.weeks) {
      const f = flowsBetween(w, c, k.from, k.to)!;
      // What the game really took at that week's check.
      const took = -posts.filter((p) => /^holding:/.test(p.ref) && p.night! >= k.from && p.night! < k.to).reduce((s, p) => s + p.fd, 0);
      held += took;
      all4 += f.inFd - f.outFd;
      expect(took).toBeGreaterThan(300);
      expect(Math.abs(k.fd - (f.inFd - f.outFd + owed(k.to - 1) - owed(k.from - 1) + took)), `${k.from}: ${took}`).toBeLessThan(took * 0.1);
    }
    expect(held).toBeGreaterThan(1_200);
    expect(all4).toBeCloseTo(pace(w, c)!.perWeekFd * 4, 2);
    // The record keeps whole FD.
    expect(Math.abs(owed(t - 1) - owedTo(w, c) + owedBy(w, c))).toBeLessThanOrEqual(1);
    const by = g.weeks.map((k) => k.fd).sort((p, v) => p - v);
    expect(g.weekFd).toBeCloseTo((by[1]! + by[2]!) / 2, 6);
    expect([by[0], by[3]]).toEqual([g.weeks.find((k) => k.use === "worst")!.fd, g.weeks.find((k) => k.use === "best")!.fd]);
    expect(g.weeks.filter((k) => k.use === "counts").length).toBe(2);
  });

  it("one lucky week and one very bad one move nothing", () => {
    const { w, c } = x;
    const a = moneyAhead(w, c)!;
    const g = guessAhead(w, c, a)!;
    const row = recorderOf(w)!.own.get(c.id)!.cash;
    // 80,000 more owed at the end of the third week: it gains that, and the fourth loses it.
    const i = rowAt(today(x) - 8) + R6.owedTo;
    const had = row[i]!;
    row[i] = had + 80_000;
    try {
      const b = guessAhead(w, c, a)!;
      expect(b.weeks.map((k) => k.use)).toEqual(["counts", "counts", "best", "worst"]);
      expect([b.weeks[2]!.fd - g.weeks[2]!.fd, b.weeks[3]!.fd - g.weeks[3]!.fd]).toEqual([expect.closeTo(80_000, 4), expect.closeTo(-80_000, 4)]);
      expect(b.weekFd).toBeCloseTo((g.weeks[0]!.fd + g.weeks[1]!.fd) / 2, 4);
    } finally {
      row[i] = had;
    }
  });

  it("the fee goes in on its own night, and at each weekly check the holding cost comes off the dashed line's own cash, by the engine's rule", () => {
    const { w, c } = x;
    const a = moneyAhead(w, c)!;
    const g = guessAhead(w, c, a)!;
    const check = a.items.find((i) => i.kind === "bills")!.night;
    const mid = (xs: number[]): number => [...xs].sort((p, v) => p - v).slice(1, 3).reduce((s, v) => s + v, 0) / 2;
    const spends = [...c.weeklySpend];
    const spend = mid(spends.slice(-4));
    let cash = a.now;
    let took = 0;
    let checks = 0;
    for (const n of g.nights) {
      cash += g.weekFd / 7;
      if ((n.night - check) % 7 === 0) {
        checks++;
        spends.push(spend);
        if (spends.length > w.cfg.seasonClose.workingCapitalWeeks) spends.shift();
        const over = cash - Math.max(w.cfg.holdingCost.minProtectedFd, spends.reduce((s, v) => s + v, 0));
        expect(over, "the company holds more than its working capital").toBeGreaterThan(0);
        took += over * w.cfg.holdingCost.weeklyRate;
        cash -= over * w.cfg.holdingCost.weeklyRate;
      }
      cash += a.items.filter((i) => i.night === n.night && i.kind === "fee").reduce((s, i) => s + i.fd, 0);
      expect(n.fd, String(n.night)).toBeCloseTo(cash, 1);
    }
    expect(checks).toBe(4);
    expect(a.items.some((i) => i.kind === "fee" && i.night < today(x) + 28)).toBe(true);
    expect(g.holdingFd).toBeCloseTo(took, 1);
    expect(g.end).toBe(g.nights.at(-1)!.fd);
    // More cash, more of it: on this line's own, and not on the books'.
    const books = a.items.filter((i) => i.kind === "holding" && i.night < today(x) + 28).reduce((s, i) => s - i.fd, 0);
    expect(Math.abs(books - g.holdingFd)).toBeGreaterThan(50);
  });

  it("with a day missing inside the four weeks, or the one they start from, there is no guess: that is said, with the day it is back", async () => {
    const { w, c } = x;
    const own = recorderOf(w)!.own.get(c.id)!;
    const had = own.cash;
    const without = (d: number): number[] => had.filter((_, i) => Math.floor(i / R6_F) * R6_F !== rowAt(d));
    const t = today(x);
    try {
      for (const d of [t - 1, t - 12, t - 29]) {
        own.cash = had;
        own.cash = without(d);
        expect([fourWeeks(w, c)!.gap, fourWeeks(w, c)!.ready, guessAhead(w, c, moneyAhead(w, c)!)]).toEqual([d + 30, true, null]);
        await on("ahead", (f) => {
          const said = words(f());
          expect(said).toContain(PRO.aheadGuessGap(weekdayDate(d + 30)));
          for (const s of [PRO.aheadGuess(28), PRO.aheadKeyGuess(28), "four full weeks on record"]) expect(said).not.toContain(s);
          expect([fig(f(), "pro.aheadGuess"), all(f()).some((e) => e.getAttribute("class") === "pro-guess")]).toEqual([undefined, false]);
          // The next truck's figures rest on days that are on record, and stay.
          expect(fig(f(), "pro.aheadPayback")).toBeDefined();
        });
      }
      // The day before them is no part of it, which is the day it says it is back.
      own.cash = had;
      own.cash = without(t - 30);
      expect([fourWeeks(w, c)!.gap, guessAhead(w, c, moneyAhead(w, c)!) === null]).toEqual([null, false]);
    } finally {
      own.cash = had;
    }
  });

  it("counts nothing twice: an invoice, a bill and a loan on the books move the first line and not the second", () => {
    const { w, c } = x;
    const a = moneyAhead(w, c)!;
    const g = guessAhead(w, c, a)!;
    const mine = w.receivables.filter((r) => r.payeeId === c.id && r.holder === c.id);
    expect(mine.length).toBeGreaterThan(3);
    const due = mine.map((r) => r.dueDay);
    try {
      // The same invoices due another day.
      mine.forEach((r) => (r.dueDay = today(x) + 80));
      const b = moneyAhead(w, c)!;
      expect(Math.abs(b.nights[27]!.fd - a.nights[27]!.fd)).toBeGreaterThan(10_000);
      expect(guessAhead(w, c, b)!.nights).toEqual(g.nights);
    } finally {
      mine.forEach((r, i) => (r.dueDay = due[i]!));
    }
    // A loan signed today: four weeks of it are in no pace yet, and its payments are on the first line alone.
    w.purchaseLoans.push({ ...structuredClone(q.w.purchaseLoans[0]!), borrowerId: c.id, status: "active", principalFd: 52_000, originalFd: 52_000, termWeeks: 52 } as never);
    try {
      const b = moneyAhead(w, c)!;
      expect(a.end - b.end).toBeGreaterThan(10_000);
      expect(guessAhead(w, c, b)!.nights.map((n) => n.fd)).toEqual(g.nights.map((n) => n.fd));
    } finally {
      w.purchaseLoans.pop();
    }
    // Neither line holds more than the cash, the weeks and what has a day of its own.
    const own = a.items.filter((i) => i.night < today(x) + 28 && (i.kind === "fee" || i.kind === "reserve" || i.kind === "rent" || i.kind === "permit"));
    expect(g.end - a.now).toBeCloseTo(g.weekFd * 4 - g.holdingFd + own.reduce((s, i) => s + i.fd, 0), 2);
  });

  it("played on: a steady company's guess is never under zero, and lands nearer to what came than it would with the open invoices added again", () => {
    expect(looks.length).toBe(5);
    for (const { day, a, g, owed } of looks) {
      for (const n of g.nights) expect(n.fd, `${day}, ${n.night}`).toBeGreaterThan(0);
      const off = g.end - daily.get(day + 28)!;
      expect(Math.abs(off), `${day}: ${off}`).toBeLessThan(owed / 2);
      expect(a.now).toBe(daily.get(day));
    }
  });

  it("adds the year's permit back where the four weeks hold one, and puts the next on its own night", () => {
    const { w, c } = x;
    const cfg = w.cfg;
    const g = guessAhead(w, c, moneyAhead(w, c)!)!;
    try {
      // `years`: of beta, so the token's launch stays far off.
      const year = (n: number): void => void (w.cfg = { ...cfg, time: { ...cfg.time, daysPerSeason: n }, token: { ...cfg.token, betaYears: 9 } });
      year(today(x) - 10);
      const permit = cfg.permits.carrierAuthorityFd;
      expect(guessAhead(w, c, moneyAhead(w, c)!)!.weeks.map((k, i) => Math.round((k.fd - g.weeks[i]!.fd) * 100) / 100)).toEqual([0, 0, permit, 0]);
      // Paid in the night before a week starts, it is the week before's.
      year(today(x) - 14);
      expect(guessAhead(w, c, moneyAhead(w, c)!)!.weeks.map((k, i) => Math.round((k.fd - g.weeks[i]!.fd) * 100) / 100)).toEqual([0, permit, 0, 0]);
      year(today(x) + 20);
      const b = guessAhead(w, c, moneyAhead(w, c)!)!;
      expect([b.weekFd - g.weekFd, b.apartFd - g.apartFd]).toEqual([expect.closeTo(0, 4), expect.closeTo(-permit, 4)]);
    } finally {
      w.cfg = cfg;
    }
  });

  it("rent paid and had between two companies, which the books file as moved, goes in on its own nights", () => {
    const { w, c, buyer, out } = q;
    const had = out.leaseMinUntilDay;
    out.leaseMinUntilDay = today(q) + 60;
    try {
      const apart = (co: Company): number => moneyAhead(w, co)!.nights.at(-1)!.apart;
      const fees = (co: Company): number => moneyAhead(w, co)!.items.filter((i) => i.kind === "fee" || i.kind === "reserve").reduce((s, i) => s + i.fd, 0);
      const checks = moneyAhead(w, buyer)!.items.filter((i) => i.kind === "bills").length;
      expect(apart(buyer) - fees(buyer)).toBeCloseTo(-checks * out.leaseWeekFd, 2);
      const rent = moneyAhead(w, c)!.items.filter((i) => i.kind === "rent");
      expect(rent.length).toBeGreaterThan(5);
      expect(apart(c) - fees(c)).toBeCloseTo(rent.reduce((s, i) => s + i.fd, 0), 2);
    } finally {
      out.leaseMinUntilDay = had;
    }
  });

  it("its sheet adds up what it is made of", async () => {
    const a = moneyAhead(x.w, x.c)!;
    const g = guessAhead(x.w, x.c, a)!;
    const b = await sheet("pro.aheadGuess");
    const n = (s: string): number => Number(s.replace(/[^\d−]/g, "").replace("−", "-"));
    const named = { counts: "counts", best: "best, left out", worst: "worst, left out" };
    expect(b.rows.map((r) => r.label)).toEqual([...g.weeks.map((k) => `${shortDate(k.from)} to ${shortDate(k.to - 1)} (${named[k.use]})`), "A typical week", PRO.aheadNow, "Four weeks like that", "Holding cost", "On days of their own, like the weekly fee"]);
    const v = b.rows.map((r) => n(r.value));
    const two = v.slice(0, 4).filter((_, i) => b.rows[i]!.label.endsWith("(counts)"));
    expect(two.length).toBe(2);
    expect(Math.abs((two[0]! + two[1]!) / 2 - v[4]!)).toBeLessThanOrEqual(1);
    expect(Math.abs(v[6]! - v[4]! * 4)).toBeLessThanOrEqual(2);
    expect(Math.abs(v.slice(5).reduce((s, k) => s + k, 0) - g.end)).toBeLessThanOrEqual(2);
    expect([v[5], n(b.total.value)]).toEqual([Math.round(a.now), Math.round(g.end / 1_000) * 1_000]);
    // Under 10,000 it reads to the hundred: the same weeks with the typical one's gain out of each, and little cash in hand.
    const { w, c } = x;
    const own = recorderOf(w)!.own.get(c.id)!;
    const [had, rows, out] = [cashOf(w, c), own.cash, w.ledger.outflowCents(companyAccount(c.id))];
    own.cash = [...rows];
    for (let k = 1; k <= 4; k++) own.cash[rowAt(today(x) - 29 + 7 * k) + R6.owedTo]! -= g.weekFd * k;
    cashTo(w, c, 5_430);
    try {
      const low = guessAhead(w, c, moneyAhead(w, c)!)!.end;
      expect([low > 3_000, low < 7_000, Math.round(low / 100) % 10 !== 0]).toEqual([true, true, true]);
      await on("ahead", (f) => expect(words(fig(f(), "pro.aheadGuess")!)).toBe(`about ${fdFull(Math.round(low / 100) * 100)} FD`));
    } finally {
      own.cash = rows;
      cashTo(w, c, had);
      c.lastOutflowCents += w.ledger.outflowCents(companyAccount(c.id)) - out;
    }
  });

  it("with the brokerage in view it is the carrier's alone, and that is said", async () => {
    const p = pastWorld(7_451, 32);
    S.game = p.g as never;
    stand(p, "paid");
    (p.g as unknown as { inView: string }).inView = "brokerage";
    expect([fourWeeks(p.w, p.bro), guessAhead(p.w, p.bro, moneyAhead(p.w, p.bro)!)]).toEqual([null, null]);
    await on("ahead", (f) => {
      const said = words(f());
      expect(said).toContain(PRO.aheadGuessCarrier(p.c.name));
      for (const s of [PRO.aheadGuess(28), PRO.nextHead, "as a guess"]) expect(said).not.toContain(s);
      expect(all(f()).some((e) => e.getAttribute("class") === "pro-guess")).toBe(false);
    });
  }, 120_000);
});

describe("the sheets' own words", () => {
  const how = (k: string): string => `${PRO_EXPLAIN[k]!.how} ${PRO_EXPLAIN[k]!.moves ?? ""}`;
  it("say what each figure leaves out and where it comes from, and none of what was found false", () => {
    const has: [string, string][] = [
      ["pro.aheadPayback", "It's counted the same way as the profit on Staff, over the last 28 days. If the lessor took a share of those loads, I add it back, because a truck you own keeps it."],
      ["pro.aheadPayback", "Your weekly bills, loan interest and the weekly fee aren't in it, so the real wait can be longer. What the truck is still worth when you sell it isn't in it either."],
      ["pro.aheadGuess", "I leave out the best week and the worst one, and the average of the other two is a typical week."],
      ["pro.aheadGuess", "It comes off at each weekly check, on the cash this line has by then."],
      ["pro.aheadBuy", "one more truck on your liability insurance"],
      ["pro.aheadLease", "one more truck on your liability insurance"],
      ["pro.ahead.invoice", "Invoices you cashed early or sold to a factor aren't here, because you've already been paid for them."],
      ["pro.lotNow", "Press See it for everything it costs to buy."],
      ["pro.aheadLow", "Every load that pays you before that day."],
    ];
    for (const [k, said] of has) expect(how(k), k).toContain(said);
    const all = Object.values(PRO_EXPLAIN).map((e) => [e.what, e.how, e.moves].join(" ")).join(" ");
    for (const gone of ["same profit you see on Staff", "a bill you can choose", "check night", "Check night"]) expect(all).not.toContain(gone);
  });
});

describe("what happens at midnight, as the line under the days says it", () => {
  it("the money due on the new day comes in first, and then the bills of the day that ended go out, every night of a played company that has both", () => {
    const nights = new Map<number, { ins: number[]; outs: number[]; refs: string[] }>();
    for (const p of posts) {
      if (p.night === null) continue;
      const n = nights.get(p.night) ?? nights.set(p.night, { ins: [], outs: [], refs: [] }).get(p.night)!;
      if (/^receivable:/.test(p.ref) && p.fd > 0) n.ins.push(n.refs.length);
      // The bills the picture dates: the weekly check's, the holding cost, the fee and the fuel tax.
      if (p.fd < 0 && /^(bus|holding|loan|fee:burn|fee:held|ifta|yard|trailer):/.test(p.ref)) n.outs.push(n.refs.length);
      n.refs.push(p.ref);
    }
    const both = [...nights.values()].filter((n) => n.ins.length && n.outs.length);
    expect(both.length).toBeGreaterThan(2);
    for (const n of both) expect(Math.max(...n.ins), n.refs.join(" ")).toBeLessThan(Math.min(...n.outs));
  });
});

describe("the next truck, in the same fold", () => {
  const next = (): NextTruck => {
    const t = nextTruckAhead(x.w, x.c, null);
    expect(typeof t).toBe("object");
    return t as NextTruck;
  };
  const leased = (t: NextTruck): Exclude<NextTruck["lease"], "own" | null> => {
    expect(typeof t.lease).toBe("object");
    return t.lease as never;
  };

  it("is the truck Money is aiming for, the player's pick too; its payback is the price over the profit a truck made in a week, as Trucks and people counts it", async () => {
    const { w, c } = x;
    const t = next();
    const goal = nextGoal(w, c, null).goal!;
    expect([t.goal.key, t.costFd]).toEqual([goal.key, goal.need!.plan.cashNeed]);
    expect(t.costFd).toBeGreaterThan(goal.priceFd);
    const f = haulFigures(recorderOf(w)!.own.get(c.id)!, today(x), 28, "fleet").get(0)!;
    expect(t.profitFd).toBeCloseTo((f.profit / f.truckDays) * 7, 6);
    expect(t.weeks).toBe(Math.round(t.costFd / t.profitFd));
    await on("ahead", (f2) => {
      const said = words(f2());
      for (const s of [`This is the truck Money counts toward: ${goal.name}. It's the cheapest one in good shape for the freight you haul, unless you picked another there.`, PRO.paybackIf]) expect(said).toContain(s);
      expect(words(fig(f2(), "pro.aheadPayback")!)).toBe(`about ${t.weeks} weeks`);
      expect(said).not.toMatch(/will earn|will pay/);
    });
    const other = truckChoices(w, c).all.find((g) => g.key !== goal.key && g.priceFd !== goal.priceFd)!;
    storeChoice(markKey("nexttruck"), other.key);
    await on("ahead", (f2) => expect(words(f2())).toContain(PRO.nextWhich(other.name)));
    const b = await sheet("pro.aheadPayback");
    expect(b.rows.map((r) => r.label)).toEqual([PRO.paybackRows.price, PRO.paybackRows.profit]);
    expect(b.rows[1]!.value).toBe(`${fdFull(t.profitFd)} FD`);
    // No truck of its is the lessor's. The owner drives one of them, so one more takes a hired driver, and the sheet ends with that.
    expect([t.lessorFd, t.hire]).toEqual([0, true]);
    expect(b.how).toBe(`${PRO_EXPLAIN["pro.aheadPayback"]!.how} If you drive now, a hired driver's pay makes the wait longer.`);
    const owner = w.staff.find((s) => s.owner && w.trucksByCompany.get(c.id)!.some((v) => v.driverId === s.id))!;
    owner.owner = false;
    try {
      expect(next().hire).toBe(false);
      expect((await sheet("pro.aheadPayback")).how).toBeUndefined();
    } finally {
      owner.owner = true;
    }
  });

  it("the profit is the one Trucks and people shows, at the one span both can count", async () => {
    const { w, c } = x;
    // Its first span is 7 days: the same reader, the same row.
    const f = haulFigures(recorderOf(w)!.own.get(c.id)!, today(x), 7, "fleet").get(0)!;
    await on("people", (fold) => expect(words(fold())).toContain(`${fdFull(f.profit)} FD`));
  });

  it("a week bought is the Dealer's first loan payment, one more truck on the policy, the cover on its price and its upkeep; a week leased is the lessor's share, at least its minimum, the policy and upkeep", async () => {
    const { w, c } = x;
    const t = next();
    const plan = t.goal.need!.plan;
    expect([t.buy.pay, t.buy.loanWeeks]).toEqual([Math.round(openLoan(plan)!.weekly), plan.loan!.termWeeks]);
    expect(t.buy.cover).toBeGreaterThan(0);
    const f = haulFigures(recorderOf(w)!.own.get(c.id)!, today(x), 28, "fleet").get(0)!;
    const share = (f.gross / f.truckDays) * 7 * w.cfg.costs.npcLeaseShareOfGross;
    const lease = leased(t);
    expect(lease.pay).toBe(Math.round(Math.max(share, leaseWeeklyMin(w, t.goal.eq!))));
    expect(t.miles).toBeCloseTo(((f.loadedMi + f.emptyMi) / f.truckDays) * 7, 6);
    // Its owner pays for repairs; a lessor pays them on its own.
    expect(t.buy.upkeep).toBeGreaterThan(lease.upkeep);
    // The policy's own price for a truck, as the weekly check bills the two it has; a second leased truck is on it as well.
    const policy = Math.round(weekCosts(w, c).insuranceLiability / 2);
    expect(policy).toBeGreaterThan(50);
    expect([t.buy.liability, lease.liability, lease.cover]).toEqual([policy, policy, 0]);
    for (const k of ["pro.aheadBuy", "pro.aheadLease"]) expect((await sheet(k)).rows.find((r) => r.label === "Liability insurance")!.value).toBe(`${policy} FD`);
    for (const [k, week] of [["pro.aheadBuy", t.buy], ["pro.aheadLease", lease]] as const) {
      expect(week.fd).toBe(week.pay + week.liability + week.cover + week.upkeep);
      const b = await sheet(k);
      const n = (s: string): number => Number(s.replace(/\D/g, ""));
      expect(b.rows.reduce((s, r) => s + n(r.value), 0)).toBe(week.fd);
      await on("ahead", (fold) => expect(words(fig(fold(), k)!)).toBe(`about ${fdFull(week.fd)} FD`));
    }
    await on("ahead", (fold) => {
      const said = words(fold());
      for (const s of [PRO.buyWhat, PRO.leaseWhat, PRO.bothWays]) expect(said).toContain(s);
      expect(said).not.toMatch(/cheaper|you should|go with|a better/i);
      expect(said.includes(PRO.leaseTier)).toBe(t.tier !== "workhorse");
    });
    // A truck that isn't a Workhorse, another carrier's up for sale, its tier by hand: the lessor has none, and that is said.
    const truck = w.trucks.find((v) => v.lease === "owned" && v.companyId > 0 && v.companyId !== c.id && v.status !== "retired")!;
    const tier = truck.tier;
    truck.tier = TIERS[1]!;
    const id = w.listings.length + 1;
    w.listings.push({ id, truckId: truck.id, sellerId: truck.companyId, formerOwnerId: 0, status: "open", askFd: 20_000, floorFd: 20_000, stepFd: 1, listedDay: today(x) } as never);
    try {
      storeChoice(markKey("nexttruck"), `used-${id}`);
      const other = nextTruckAhead(w, c, `used-${id}`) as NextTruck;
      expect([other.goal.key, other.tier]).toEqual([`used-${id}`, TIERS[1]]);
      await on("ahead", (fold) => expect(words(fold())).toContain(PRO.leaseTier));
    } finally {
      truck.tier = tier;
      w.listings.pop();
    }
  });

  it("where the lender writes no loan, the week has no payment in it and the price is said to be paid up front; where the loads paid little, the lessor's minimum counts", async () => {
    const { w, c } = x;
    const cfg = w.cfg;
    const own = recorderOf(w)!.own.get(c.id)!;
    const loads = own.loads;
    try {
      w.cfg = { ...cfg, equipmentFinance: { ...cfg.equipmentFinance, purchase: { ...cfg.equipmentFinance.purchase, enabled: false } } };
      const t = next();
      expect([t.buy.pay, t.buy.loanWeeks]).toEqual([0, null]);
      await on("ahead", (f) => expect(words(f())).toContain(PRO.buyCashWhat));
      expect((await sheet("pro.aheadBuy")).rows.length).toBe(3);
      w.cfg = cfg;
      // A single load in the four weeks.
      own.loads = loads.slice(-1);
      const few = next();
      expect([leased(few).least, leased(few).pay]).toEqual([true, Math.round(leaseWeeklyMin(w, few.goal.eq!))]);
      expect((await sheet("pro.aheadLease")).rows[0]!.label).toBe(PRO.weekRows.least);
    } finally {
      w.cfg = cfg;
      own.loads = loads;
    }
  });

  it("a company on the lessor's truck: the lessor's share goes back into the profit, since the truck it buys in its place keeps it; and no lease figure, with the Dealer's own reason", async () => {
    // One truck from the lessor, hauling for five weeks; the cash for its own comes on the first, part day.
    const o = feesWorld(PRO_ON, 7_505, 10, "oo");
    const { g, w, c } = o;
    g.onEvent((e) => hearRecords(w, e));
    c.firstHandBidDay = 0;
    cashTo(w, c, 300_000);
    for (const a of [{ type: "pay_fee", in: "fd", file: true }, { type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }] as const) expect(g.act(a as never).ok).toBe(true);
    const fleet = (): { lease: string }[] => w.trucksByCompany.get(c.id)!.filter((t) => t.status !== "retired");
    expect(fleet().map((t) => t.lease)).toEqual(["npc"]);
    while (!fourWeeks(w, c)!.ready || w.t % DAY !== 0) g.stepHour();
    S.game = g as never;
    stand(o, "paid");
    /** A week of a truck's loads over the 28 days, less every cost but the lessor's, from the rows themselves. */
    const kept = (): { own: number; lessor: number; profit: number } => {
      const r = recorderOf(w)!.own.get(c.id)!;
      const t0 = today(o);
      const rows = r.loads.filter((v) => v[R4.day]! >= t0 - 28 && v[R4.day]! < t0);
      const sum = (...k: (keyof typeof R4)[]): number => rows.reduce((s, v) => s + k.reduce((p, j) => p + v[R4[j]]!, 0), 0) / 4;
      expect(haulFigures(r, t0, 28, "fleet").get(0)!.truckDays).toBe(28);
      return { own: sum("gross", "detention") - sum("fuel", "tolls", "driverPay", "draw", "upkeep", "settlement"), lessor: sum("lessor"), profit: sum("profit") };
    };
    const k = kept();
    expect(k.lessor).toBeGreaterThan(500);
    const t = nextTruckAhead(w, c, null) as NextTruck;
    expect(t.profitFd).toBeCloseTo(k.own, 0);
    expect(t.profitFd).toBeGreaterThan(k.profit + 200);
    expect(t.profitFd - t.lessorFd).toBeCloseTo(k.profit, 6);
    expect(t.weeks).toBe(Math.round(t.costFd / k.own));
    // It takes the lessor's place, so the one who drives now goes on driving.
    expect([t.lease, t.hire]).toEqual(["own", false]);
    await on("ahead", (f) => {
      const row = tags(f(), "tr").map((r) => tags(r, "td").map(words)).find((r) => r[0] === PRO.weekLease);
      expect(row).toEqual([PRO.weekLease, "You must own a truck first."]);
      expect(fig(f(), "pro.aheadLease")).toBeUndefined();
      expect(words(fig(f(), "pro.aheadPayback")!)).toBe(PRO.paybackWeeks(t.weeks!));
      for (const s of [PRO.leaseWhat, PRO.leaseTier, PRO.bothWays]) expect(words(f())).not.toContain(s);
    });
    const dealer = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", "ui", "panels", "Dealer.tsx"), "utf8");
    expect(dealer).toContain(`needsOwned: "${PRO.leaseOwn}"`);
    const b = await on("ahead", (f) => {
      const real = globalThis.requestAnimationFrame;
      globalThis.requestAnimationFrame = (() => 0) as never;
      try {
        press(fig(f(), "pro.aheadPayback")!);
        return breakdown(w, c, S.explain!.key, S.explain!.ctx)!;
      } finally {
        S.explain = null;
        globalThis.requestAnimationFrame = real;
      }
    });
    expect([b.how, b.rows.map((r) => [r.label, r.value])]).toEqual([undefined, [[PRO.paybackRows.price, `${fdFull(t.costFd)} FD`], [PRO.paybackRows.profit, `${fdFull(k.profit)} FD`], ["The lessor's share, added back", `${fdFull(t.lessorFd)} FD`]]]);
    // It buys in the lessor's place, by an ordinary order, and hauls with its own.
    const order = g.act({ type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: true, used: true, finance: false } as never);
    expect(order.ok ? "" : order.reason).toBe("");
    for (let hour = 0; hour < 24 * 90 && !(fleet().length === 1 && fleet()[0]!.lease === "owned"); hour++) g.stepHour();
    expect(fleet().map((v) => v.lease)).toEqual(["owned"]);
    const from = today(o) + 1;
    while (today(o) < from + 28 || w.t % DAY !== 0) g.stepHour();
    const after = kept();
    expect([after.lessor, c.liquidatingSince, feeRecord(w, c)!.dueUsd ?? 0]).toEqual([0, null, 0]);
    const own = nextTruckAhead(w, c, null) as NextTruck;
    expect([own.lessorFd, own.profitFd, own.hire]).toEqual([0, expect.closeTo(after.profit, 6), true]);
    expect(typeof own.lease).toBe("object");
  }, 240_000);

  it("with no truck to name it says why, and gives no number", async () => {
    const { w, c } = x;
    const none = async (line: string): Promise<void> => {
      await on("ahead", (f) => {
        expect(words(f())).toContain(line);
        for (const k of ["pro.aheadPayback", "pro.aheadBuy", "pro.aheadLease"]) expect(fig(f(), k)).toBeUndefined();
      });
    };
    // Its yard full: two more trucks standing in it.
    const list = [...w.trucksByCompany.get(c.id)!];
    const n = w.trucks.length;
    for (let i = 0; i < 40 && nextGoal(w, c, null).goal?.kind === "truck"; i++) createTruck(w, c, "owned", "workhorse", "van");
    expect(nextGoal(w, c, null).goal?.kind).not.toBe("truck");
    await none(PRO.nextNone.room);
    w.trucksByCompany.set(c.id, list);
    w.trucks.length = n;
    const o = { companyId: c.id, kind: "rig", tier: "workhorse", trailer: "van", replaceNpcLease: true, dueDay: today(x) + 5 };
    w.orders.push(o as never);
    try {
      await none(PRO.nextNone.ordered);
    } finally {
      w.orders.pop();
    }
  });
});

describe("a company that stopped hauling and still pays its bills", () => {
  it("has a line that falls, said calmly, and no payback", async () => {
    const { g, w, c } = q;
    S.game = g as never;
    const loaded = (): boolean => haulFigures(recorderOf(w)!.own.get(c.id)!, today(q), 28, "fleet").get(0)?.loads !== 0;
    for (let hour = 0; hour < 24 * 60 && (loaded() || !fourWeeks(w, c)!.ready || w.receivables.some((r) => r.payeeId === c.id)); hour++) g.stepHour();
    expect([loaded(), feeRecord(w, c)!.dueUsd ?? 0, c.liquidatingSince]).toEqual([false, 0, null]);
    stand(q, "paid");
    const a = moneyAhead(w, c)!;
    const u = guessAhead(w, c, a)!;
    expect(u.weekFd).toBeLessThan(0);
    expect(u.end).toBeLessThan(a.now);
    expect(PRO.aheadFalls).toContain("In a typical week");
    await on("ahead", (f) => {
      const said = words(f());
      for (const s of [PRO.aheadFalls, PRO.nextNoProfit]) expect(said).toContain(s);
      expect(said).not.toMatch(/warning|danger|trouble|broke|bankrupt|careful/i);
      expect(fig(f(), "pro.aheadPayback")).toBeUndefined();
      expect(fig(f(), "pro.aheadBuy")).toBeDefined();
      // The guess is in no red.
      expect(all(fig(f(), "pro.aheadGuess")!).some((e) => /\bbad\b/.test(e.getAttribute("class") ?? ""))).toBe(false);
    });
  }, 240_000);
});

describe("the count on the used lot's own row", () => {
  const badge = (f: () => MiniEl): string | undefined => {
    const e = all(f()).find((v) => /\bpro-badge\b/.test(v.getAttribute("class") ?? ""));
    return e && words(e);
  };

  it("follows a truck that is listed and then leaves, shut and open, and is always the open fold's own count", async () => {
    const { g, w, c, buyer, sold } = q;
    S.game = g as never;
    stand(q, "paid");
    const say = async (): Promise<number> => {
      const n = lotMatches(w, c, lotSearch(w, c)).length;
      expect(await on("lot", (f) => badge(f), true)).toBe(PRO.lotBadge(n));
      await on("lot", (f) => {
        expect(badge(f)).toBe(PRO.lotBadge(n));
        expect(words(f())).toContain(n ? PRO.lotMatch(n) : PRO.lotNoMatch);
        expect(byHelp(f(), "pro.lotSee").length).toBe(Math.min(20, n));
      });
      return n;
    };
    // No search: no count.
    expect(isAny(lotSearch(w, c))).toBe(true);
    expect(await on("lot", (f) => badge(f), true)).toBeUndefined();
    keepSearch(w, c, { ...ANY, price: 9_000 });
    try {
      expect(await say()).toBe(0);
      const until = (f: () => { ok: boolean; reason?: string }): void => {
        let r = f();
        for (let hour = 0; hour < 24 * 20 && !r.ok; hour++) (g.stepHour(), (r = f()));
        expect(r.ok ? "" : r.reason).toBe("");
      };
      until(() => applyAction(w, buyer.id, { type: "list_truck", truckId: sold.id, askFd: 8_000, floorFd: 8_000, stepFd: 100 }));
      stand(q, "paid");
      const listing = w.listings.find((l) => l.truckId === sold.id && l.status === "open")!;
      expect(await say()).toBe(1);
      // A day later it is there still; then its owner takes it down.
      for (let hour = 0; hour < 24 && listing.status === "open"; hour++) g.stepHour();
      stand(q, "paid");
      expect(await say()).toBe(listing.status === "open" ? 1 : 0);
      if (listing.status === "open") until(() => applyAction(w, buyer.id, { type: "withdraw_listing", listingId: listing.id }));
      stand(q, "paid");
      expect([await say(), listing.status === "open"]).toEqual([0, false]);
    } finally {
      keepSearch(w, c, ANY);
    }
  }, 120_000);

  it("counts three as three, and takes a truck at the price and the miles the screen shows for it", async () => {
    const { w, c } = x;
    const n0 = w.listings.length;
    const trucks = w.trucks.filter((t) => t.lease === "owned" && t.companyId > 0 && t.companyId !== c.id && t.status !== "retired").slice(0, 3);
    const miles = trucks.map((t) => t.odometer);
    trucks.forEach((t, i) => {
      w.listings.push({ id: w.listings.length + 1, truckId: t.id, sellerId: t.companyId, formerOwnerId: 0, status: "open", askFd: 6_000.49 + i * 100, floorFd: 5_000, stepFd: 1, listedDay: today(x) } as never);
      t.odometer = 1_000.4 + i * 100;
    });
    try {
      keepSearch(w, c, { ...ANY, price: 6_300 });
      expect(await on("lot", (f) => badge(f), true)).toBe("3 matches");
      await on("lot", (f) => {
        expect([badge(f), byHelp(f(), "pro.lotSee").length]).toEqual(["3 matches", 3]);
        expect(words(f())).toContain("3 trucks match right now.");
        expect(words(f())).toContain("6,000 FD");
      });
      const ids = (s: Partial<typeof ANY>): number[] => lotMatches(w, c, { ...ANY, ...s }).map((r) => r.truck.id);
      // 6,000.49 FD and 1,000.4 miles stand there as 6,000 and 1,000.
      expect([ids({ price: 6_000 }), ids({ price: 5_999 })]).toEqual([[trucks[0]!.id], []]);
      expect([ids({ miles: 1_000, price: 6_300 }), ids({ miles: 999, price: 6_300 })]).toEqual([[trucks[0]!.id], []]);
    } finally {
      w.listings.length = n0;
      trucks.forEach((t, i) => (t.odometer = miles[i]!));
      keepSearch(w, c, ANY);
    }
  });

  it("changes at once as the search does, and goes with it", async () => {
    await on("lot", async (f) => {
      const price = byHelp(f(), "pro.lotPick")[2]! as MiniEl & { value: string };
      price.value = "1";
      press(price, "input");
      await settle();
      expect(badge(f)).toBe(PRO.lotBadge(0));
      press(byHelp(f(), "pro.lotClear")[0]!);
      await settle();
      expect(badge(f)).toBeUndefined();
      for (const s of [PRO.lotFindWhat, PRO.lotFindKept]) expect(words(f())).toContain(s);
    });
    expect(lotSearch(x.w, x.c as Company)).toEqual(ANY);
    bumpData();
  });
});

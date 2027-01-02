import "./seed.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { applyAction, companyAccount, encodeWorld, feeFdFor, feeRecord, type Company } from "@lanes/engine";

/** The folds' own readers counted as the page calls them. */
const { calls, counted } = vi.hoisted(() => {
  const calls = { n: 0, of: new Set<string>() };
  const counted = (m: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, typeof v === "function" ? (...a: unknown[]) => (calls.n++, calls.of.add(k), (v as (...x: unknown[]) => unknown)(...a)) : v]));
  return { calls, counted };
});
vi.mock("../src/pro/ahead.js", async (original) => counted(await original<Record<string, unknown>>()));
vi.mock("../src/pro/lotwatch.js", async (original) => counted(await original<Record<string, unknown>>()));

import { PENDING_EXPLAIN } from "../src/copy-pending.js";
import { PRO } from "../src/copy-pro.js";
import { PRO_EXPLAIN } from "../src/explain.js";
import { fdFull, shortDate, weekdayDate } from "../src/format.js";
import { hearRecords } from "../src/hear.js";
import { invoices, weekBills } from "../src/ledger.js";
import { lotRows } from "../src/lotview.js";
import { AHEAD_DAYS, aheadSums, moneyAhead, type Ahead } from "../src/pro/ahead.js";
import { ANY, keepSearch, lotMatches, lotSearch } from "../src/pro/lotwatch.js";
import { recorderOf } from "../src/pro/recorder.js";
import { bumpData, S } from "../src/state.js";
import { Finance } from "../src/ui/panels/Finance.js";
import { AheadPro } from "../src/ui/pro/AheadPro.js";
import { LotPro } from "../src/ui/pro/LotPro.js";
import { RackBody } from "../src/ui/Rack.js";
import { at } from "./fees-a-world.js";
import { quietWorld, watchCash, type QuietWorld } from "./pro-quiet.js";
import { browserBits, cashOf, cashTo, pastWorld, proWorld, putAway, setSwitch, stand, type FeesWorld, type PastWorld } from "./pro-world.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * The two folds of LANES Pro's fifth round: "Your money, further ahead" on Finance (ui/pro/AheadPro.tsx, pro/ahead.ts) and
 * "The used lot's history" on the Dealer (LotPro.tsx, pro/lotwatch.ts). The money is held against a company that stopped
 * hauling and was played on for 90 days, posting by posting; the lot against the record's own rows.
 */
const DAY = 1440;
type K = "ahead" | "lot";
const TAB = { ahead: "finance", lot: "market" } as const;
let x: PastWorld;
let q: QuietWorld;
let lot0: number[][];
let held0: World0;
type World0 = { receivables: unknown[]; fee: object; liq: number | null };
const was = { game: S.game, tab: S.tab };
const today = (o: FeesWorld = x): number => Math.floor(o.w.t / DAY);
const inView = (o: FeesWorld, k: "carrier" | "brokerage"): void => void ((o.g as unknown as { inView: string }).inView = k);

beforeAll(async () => {
  browserBits();
  q = await quietWorld();
  x = pastWorld(7_451, 60);
  lot0 = structuredClone(recorderOf(x.w)!.lot);
  held0 = { receivables: [...x.w.receivables], fee: structuredClone(feeRecord(x.w, x.c)!), liq: x.c.liquidatingSince };
}, 400_000);
afterEach(() => {
  S.game = x.g as never;
  inView(x, "carrier");
  recorderOf(x.w)!.lot = structuredClone(lot0);
  x.w.receivables = [...held0.receivables] as never;
  Object.assign(feeRecord(x.w, x.c)!, structuredClone(held0.fee));
  x.c.liquidatingSince = held0.liq;
  setSwitch(x.w, true);
  localStorage.removeItem("lanes.prolot.v1");
  putAway();
});
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

const words = (e: MiniEl): string => (e.childNodes.length ? e.childNodes.map((n) => (n instanceof MiniEl ? words(n) : n.data)).join(" ") : "").replace(/\s+/g, " ").trim();
const byHelp = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === k);
const byId = (root: MiniEl, id: string): MiniEl | undefined => all(root).find((e) => e.getAttribute("id") === id);
const tags = (root: MiniEl, t: string): MiniEl[] => all(root).filter((e) => e.localName === t);
/** A table's rows: each its name, then its other cells, with their labels. */
const rowsOf = (t: MiniEl): string[][] => tags(t, "tr").map((r) => tags(r, "td").map((d) => [d.getAttribute("data-label"), words(d)].filter(Boolean).join(" ")));

/** A whole screen, its fold opened where there is one. */
async function on<T>(k: K, f: (root: MiniEl, fold: () => MiniEl) => Promise<T> | T, o: { width?: number; shut?: boolean } = {}): Promise<T> {
  return withMiniDom(async (root) => {
    paperCanvas();
    (document as unknown as { body: MiniEl }).body = root;
    S.tab = TAB[k];
    bumpData();
    draw(root, h(RackBody, null));
    await settle();
    const d = byId(root, `pro-fold-${k}`);
    if (d && !o.shut) {
      d.open = true;
      press(d, "toggle");
      await settle();
    }
    return f(root, () => byId(root, `pro-fold-${k}`)!);
  }, { width: o.width });
}
const fold = (k: K): Promise<string> => on(k, (_, f) => words(f()));
async function set(f: () => MiniEl, i: number, value: string): Promise<void> {
  const e = byHelp(f(), "pro.lotPick")[i]! as MiniEl & { value: string };
  e.value = value;
  press(e, i < 2 ? "change" : "input");
  await settle();
}

describe("your money, further ahead: the walk", () => {
  it("for a company that stopped hauling, every invoice, bill, payment, rent and fee comes on its night to the cent, and nothing else is missing but what the fold says it leaves out", () => {
    const { g, w, c } = q;
    S.game = g as never;
    const a = moneyAhead(w, c)!;
    const t0 = today(q);
    expect(a.nights.map((n) => n.night)).toEqual(Array.from({ length: AHEAD_DAYS }, (_, i) => t0 + i));
    for (const k of ["invoice", "reserve", "rent", "holding", "loan", "fee", "tax"] as const) expect(a.items.some((i) => i.kind === k), k).toBe(true);
    const { posts, stop } = watchCash(q);
    const ends = new Map<number, number>();
    try {
      while (w.t < (t0 + AHEAD_DAYS) * DAY) {
        g.stepHour();
        if (w.t % DAY === 0) ends.set(w.t / DAY - 1, cashOf(w, c));
      }
    } finally {
      stop();
    }
    const REF: [string, RegExp][] = [["invoice", /^receivable:/], ["reserve", /^reserve:/], ["rent", /^(fee:)?lease:week:/], ["loan", /^(loan|payment):/], ["fee", /^fee:(burn|held):/], ["tax", /^ifta:/], ["holding", /^holding:/]];
    const sum = (v: number[]): number => v.reduce((s, n) => s + n, 0);
    // A truck that stands idle or parked costs a little each day, and the lessee may pay on past the term: the fold counts neither.
    const extra = posts.filter((p) => !REF.some(([, re]) => re.test(p.ref)));
    expect([...new Set(extra.map((p) => p.to))].filter((t) => !["sink:idle_fee", "sink:idle_fuel", "sink:per_diem"].includes(t))).toEqual([]);
    const termEnd = q.out.leaseMinUntilDay;
    let past = 0;
    for (const { night } of a.nights) {
      for (const [kind, re] of REF) {
        const real = sum(posts.filter((p) => p.night === night && re.test(p.ref)).map((p) => p.fd));
        const said = sum(a.items.filter((i) => i.night === night && i.kind === kind).map((i) => i.fd));
        if (kind === "rent" && night + 1 > termEnd) {
          expect(said).toBe(0);
          past += real;
        } else if (kind === "holding") expect(Math.abs(real - said), `holding, ${night}`).toBeLessThan(90);
        else expect(real, `${kind}, ${night}`).toBeCloseTo(said, 1);
      }
    }
    expect(past).toBeGreaterThan(0);
    // What is left between the two is those small costs, the rent past the term, and the holding cost on both.
    const off = ends.get(t0 + AHEAD_DAYS - 1)! - a.end - sum(extra.map((p) => p.fd)) - past;
    expect(Math.abs(off)).toBeLessThan(0.002 * a.end);
  }, 240_000);

  it("the weekly bills are Money's own (which dispatcher-p31-page.test.ts holds to the ledger), now and at the checks after it, with a lessor's truck at its full minimum", () => {
    const bills = (o: FeesWorld): { fd: number; full: number; lease: number } => {
      const b = weekBills(o.w, o.c);
      const of = (k: string): number => b.rows.find((r) => r.kind === k)?.fd ?? 0;
      const flat = b.fd - of("holding") - of("leaseMinimum");
      return { fd: flat + of("leaseMinimum"), full: flat + b.leaseMinimumFd, lease: b.leaseMinimumFd };
    };
    for (const [o, leased] of [[pastWorld(7_466, 20), false], [proWorld(7_467), true]] as const) {
      S.game = o.g as never;
      // Loads have paid the lessor a part of this week's minimum.
      if (leased) for (const t of o.w.trucksByCompany.get(o.c.id)!) t.leaseShareWeekFd = 40;
      const said = moneyAhead(o.w, o.c)!.items.filter((i) => i.kind === "bills").map((i) => [i.night, -i.fd] as const);
      expect(said.length).toBeGreaterThanOrEqual(12);
      expect(said.map(([n]) => n - said[0]![0])).toEqual(said.map((_, i) => 7 * i));
      const now = bills(o);
      expect(now.lease > 0).toBe(leased);
      expect(said[0]![1]).toBeCloseTo(now.fd, 1);
      for (const [night, fd] of said.slice(1, 3)) {
        while (o.w.t < (night + 1) * DAY - 60) o.g.stepHour();
        // A bill repeats as it stands today: insurance goes by what the company owns, which wears a little each week.
        const real = bills(o).full;
        expect(Math.abs(fd - real) / real, `${leased} ${night}: ${fd} and ${real}`).toBeLessThan(0.05);
      }
      if (leased) expect([said[1]![1], now.full - now.fd]).toEqual([expect.closeTo(now.full, 1), expect.closeTo(40, 1)]);
    }
  }, 120_000);

  it("a truck leased out counts until its shortest term is up, and not once it is handed back; a truck sold to another company is in none of it", () => {
    const { g, w, c, buyer, out, sold } = q;
    S.game = g as never;
    // Its term is over now: it can come back any day.
    expect(out.companyId).toBe(buyer.id);
    expect(moneyAhead(w, c)!.items.some((i) => i.kind === "rent")).toBe(false);
    const had = out.leaseMinUntilDay;
    out.leaseMinUntilDay = today(q) + 15;
    const rent = moneyAhead(w, c)!.items.filter((i) => i.kind === "rent");
    expect(rent.length).toBe(2);
    for (const r of rent) expect([r.id, r.fd]).toEqual([out.id, 198]);
    out.leaseMinUntilDay = had;
    let r = applyAction(w, buyer.id, { type: "return_lease", truckId: out.id });
    for (let hour = 0; hour < 24 * 20 && !r.ok; hour++) (g.stepHour(), (r = applyAction(w, buyer.id, { type: "return_lease", truckId: out.id })));
    expect([r.ok ? "" : r.reason, out.companyId, out.lessorId]).toEqual(["", c.id, 0]);
    const a = moneyAhead(w, c)!;
    expect(a.items.some((i) => i.kind === "rent")).toBe(false);
    expect(a.items.some((i) => i.id === sold.id && i.kind !== "invoice")).toBe(false);
  }, 120_000);

  it("each item adds to the next night's cash, the end is now plus all of them, and the low point is the first night at the lowest", () => {
    for (const c of [x.c, x.bro]) {
      const a = moneyAhead(x.w, c)!;
      expect(a.now).toBe(cashOf(x.w, c));
      let bal = a.now;
      for (const n of a.nights) {
        bal += a.items.filter((i) => i.night === n.night).reduce((s, i) => s + i.fd, 0);
        expect(n.fd).toBeCloseTo(bal, 4);
      }
      expect(a.end).toBe(a.nights.at(-1)!.fd);
      expect(aheadSums(a).reduce((s, r) => s + r.fd, 0)).toBeCloseTo(a.end - a.now, 4);
      const least = Math.min(a.now, ...a.nights.map((n) => n.fd));
      expect(a.low.fd).toBeCloseTo(least, 1);
      if (a.low.night !== null) expect(a.nights.find((n) => n.fd < least + 0.005)!.night).toBe(a.low.night);
    }
  });

  it("at midnight money due on the new day comes in before the bills of the day that ended, as the engine settles them (pro-ahead-guess.test.ts): an invoice due the morning after the check counts first", () => {
    const check = moneyAhead(x.w, x.c)!.items.find((i) => i.kind === "bills")!.night;
    x.w.receivables = [{ id: 8_000_001, payer: 0, faucet: "faucet:test", payeeId: x.c.id, holder: x.c.id, amountFd: 777, dueDay: check + 1 }] as never;
    const a = moneyAhead(x.w, x.c)!;
    const of = a.items.filter((i) => i.night === check);
    expect(of.map((i) => i.kind).slice(0, 2)).toEqual(["invoice", "bills"]);
    expect([of[0]!.day, of[0]!.fd]).toEqual([check + 1, 777]);
  });

  it("the fee: the whole of it in FD on each day it falls due, a bill unpaid tonight, credit first, and there with the cash switch off", () => {
    const { w, c } = x;
    const t = today();
    const fee = (): [number, number, number][] => moneyAhead(w, c)!.items.filter((i) => i.kind === "fee").map((i) => [i.day, i.night, i.fd]);
    const one = feeFdFor(w, w.cfg.token.fees.weekUsd);
    expect(one).toBeGreaterThan(1);
    at(x, "dueSoon");
    expect(fee()).toEqual([2, 30, 58, 86].map((d) => [t + d, t + d - 1, -one]));
    (feeRecord(w, c) as { cashOff?: boolean }).cashOff = true;
    expect(fee().length).toBe(4);
    delete (feeRecord(w, c) as { cashOff?: boolean }).cashOff;
    at(x, "stopped");
    expect(fee()).toEqual([[t, t, -one], [t + 20, t + 19, -one], [t + 48, t + 47, -one], [t + 76, t + 75, -one]]);
    // A week and a half paid ahead.
    at(x, "dueSoon", { credit: w.cfg.token.fees.weekUsd * 1.5 });
    expect(fee().map(([d, , fd]) => [d, Math.round(fd)])).toEqual([[t + 30, Math.round(-one / 2)], [t + 58, Math.round(-one)], [t + 86, Math.round(-one)]]);
    // Five trucks at a day's end this week, two now: the coming bill is on the five.
    at(x, "dueSoon");
    (feeRecord(w, c) as { peak: number }).peak = 5;
    const more = feeFdFor(w, w.cfg.token.fees.weekUsd + 2 * w.cfg.token.fees.extraTruckUsd);
    expect(fee().map((f) => f[2])).toEqual([-more, -one, -one, -one]);
  });

  it("is no forecast: a load on a truck and a bid put nothing in it, and the free picture's daily cost isn't there", () => {
    const { g, w, c } = x;
    const mine = new Set(w.trucksByCompany.get(c.id)!.map((t) => t.id));
    const hauling = (): boolean => [...w.trucksByCompany.get(c.id)!].some((t) => t.status !== "idle" && t.status !== "parked");
    for (let hour = 0; hour < 24 * 10 && !hauling(); hour++) g.stepHour();
    expect(hauling()).toBe(true);
    const a = moneyAhead(w, c)!;
    expect(a.items.filter((i) => i.kind === "invoice").map((i) => i.id).sort()).toEqual(invoices(w, c).map((i) => i.id).sort());
    expect(mine.size).toBeGreaterThan(0);
    // No night moves without an item of its own.
    let bal = a.now;
    for (const n of a.nights) {
      if (!a.items.some((i) => i.night === n.night)) expect(n.fd).toBe(bal);
      bal = n.fd;
    }
  }, 60_000);

  it("a loan payment is spending, so it raises the working capital the holding cost leaves alone: the next check's cost falls by the rate on twice the payment", () => {
    const { w, c } = x;
    const { weeklyRate: rate, minProtectedFd } = w.cfg.holdingCost;
    const spends = [...c.weeklySpend];
    // Working capital well over the least the rule protects, with cash well over both.
    c.weeklySpend = spends.map((v) => v + minProtectedFd);
    const first = (): { night: number; fd: number } => moneyAhead(w, c)!.items.find((i) => i.kind === "holding")!;
    const had = cashOf(w, c);
    try {
      cashTo(w, c, 900_000);
      const a = first();
      const loan = { ...q.w.purchaseLoans[0]!, borrowerId: c.id, status: "active", originalFd: 104_000, principalFd: 104_000, termWeeks: 104, weeklyRate: 0.002 };
      w.purchaseLoans.push(loan as never);
      const pay = 1_000 + 104_000 * 0.002;
      try {
        const b = first();
        expect(moneyAhead(w, c)!.items.find((i) => i.kind === "loan")).toMatchObject({ night: a.night, fd: -pay });
        expect(b.night).toBe(a.night);
        expect(b.fd - a.fd).toBeCloseTo(2 * pay * rate, 1);
        expect(b.fd).toBeLessThan(0);
      } finally {
        w.purchaseLoans.pop();
      }
    } finally {
      // Taken off by hand, and no spending of the company's week.
      const out = w.ledger.outflowCents(companyAccount(c.id));
      cashTo(w, c, had);
      c.lastOutflowCents += w.ledger.outflowCents(companyAccount(c.id)) - out;
      c.weeklySpend = spends;
    }
  });

  it("the year's permit is there when its night is, and the picture stops the day before the token's launch", () => {
    const { w, c } = x;
    const cfg = w.cfg;
    const t = today();
    try {
      w.cfg = { ...cfg, time: { ...cfg.time, daysPerSeason: t + 40 }, token: { ...cfg.token, betaYears: 2 } };
      const a = moneyAhead(w, c)!;
      expect(a.items.filter((i) => i.kind === "permit").map((i) => [i.night, i.fd])).toEqual([[t + 39, -cfg.permits.carrierAuthorityFd]]);
      expect([a.launch, a.nights.length]).toEqual([null, AHEAD_DAYS]);
      w.cfg = { ...w.cfg, token: { ...cfg.token, betaYears: 1 } };
      const b = moneyAhead(w, c)!;
      // The launch's own midnight, which resets the cash, is the end of day t + 39.
      expect([b.launch, b.nights.length, b.nights.at(-1)!.night, b.items.some((i) => i.kind === "permit")]).toEqual([t + 40, 39, t + 38, false]);
      for (const n of a.nights.slice(0, 39)) expect(b.nights.find((m) => m.night === n.night)!.fd).toBeCloseTo(n.fd, 4);
    } finally {
      w.cfg = cfg;
    }
  });
});

describe("your money, further ahead: the fold", () => {
  it("says now, the lowest with its night, and the end; each kind's total; and every item on its day, twenty at a time", async () => {
    stand(x, "paid");
    const a = moneyAhead(x.w, x.c)!;
    expect(a.items.length).toBeGreaterThan(20);
    await on("ahead", async (_, f) => {
      const said = words(f());
      for (const s of [PRO.aheadWhat(90), PRO.aheadNot, PRO.aheadStarts, PRO.aheadPaid, PRO.aheadVersus]) expect(said).toContain(s);
      // The next truck's rows stand between the sums and the days (pro-ahead-guess.test.ts).
      const [figs, sums] = tags(f(), "table") as [MiniEl, MiniEl];
      const days = (): MiniEl => tags(f(), "table").at(-1)!;
      const night = a.low.night === null ? PRO.aheadLowNow : `the night of ${weekdayDate(a.low.night)}`;
      expect(rowsOf(figs).slice(0, 3)).toEqual([["Cash now", `${fdFull(a.now)} FD`], ["Lowest", `${fdFull(a.low.fd)} FD, ${night}`], ["After 90 days", `${fdFull(a.end)} FD`]]);
      // The holding cost alone can differ from the real bill, and reads "about".
      const amount = (i: { kind: string; fd: number }): string => `${i.kind === "holding" ? "about " : ""}${i.fd > 0 ? "+" : ""}${fdFull(i.fd)} FD`;
      expect(a.items.slice(0, 20).some((i) => i.kind === "holding")).toBe(true);
      expect(rowsOf(sums)).toEqual(aheadSums(a).map((r) => [PRO.aheadKind[r.kind], amount(r)]));
      const want = (from: number): string[] => a.items.slice(from, from + 20).map((i) => `${weekdayDate(i.day)} ${amount(i)}`);
      const got = (t: MiniEl): string[] => tags(t, "tr").map((r) => tags(r, "td").map(words).join(" "));
      expect(got(days())).toEqual(want(0));
      press(byHelp(f(), "pro.next")[0]!);
      await settle();
      expect(got(days())).toEqual(want(20));
      press(byHelp(f(), "pro.before")[0]!);
      await settle();
      expect(got(days())).toEqual(want(0));
    });
  });

  it("marks the low point where it is on the line, and says it when cash would go under zero", async () => {
    stand(x, "paid");
    const had = cashOf(x.w, x.c);
    try {
      await on("ahead", (_, f) => {
        expect(words(f())).not.toContain("under zero");
        expect(tags(f(), "circle").map((e) => e.getAttribute("class"))).toEqual(["aheadlow"]);
      });
      x.w.receivables = [];
      at(x, "dueSoon");
      cashTo(x.w, x.c, 100);
      const a = moneyAhead(x.w, x.c)!;
      const first = a.nights.find((n) => n.fd < 0)!;
      await on("ahead", (_, f) => {
        expect(words(f())).toContain(PRO.aheadUnder(weekdayDate(first.night)));
        expect(tags(f(), "circle").map((e) => e.getAttribute("class"))).toEqual(["aheadlow under"]);
        // On the line, as far along it as the night is: the picture is 340 wide with 7 left at each side.
        const at = a.nights.findIndex((n) => n.night === a.low.night) + 1;
        const mark = tags(f(), "circle")[0]!;
        expect(Number(mark.getAttribute("cx"))).toBeCloseTo(7 + (at / 90) * 326, 0);
        expect(tags(f(), "path")[0]!.getAttribute("d")).toContain(`H${mark.getAttribute("cx")} V${mark.getAttribute("cy")}`);
        expect(tags(f(), "svg")[0]!.getAttribute("aria-label")).toContain(PRO.aheadChart(90, fdFull(a.low.fd), PRO.aheadNight(weekdayDate(a.low.night!))));
      });
    } finally {
      cashTo(x.w, x.c, had);
    }
  });

  it("in the company that stopped: its loan and its lease by their trucks' numbers, and the truck it sold named nowhere", async () => {
    S.game = q.g as never;
    stand(q, "paid");
    // Out on lease again, for the lines that name it.
    const { w, c, buyer, out, bought } = q;
    let r = q.g.act({ type: "offer_lease", truckId: out.id, weeklyFd: 200, minWeeks: 4 });
    for (let hour = 0; hour < 24 * 10 && !r.ok; hour++) (q.g.stepHour(), (r = q.g.act({ type: "offer_lease", truckId: out.id, weeklyFd: 200, minWeeks: 4 })));
    let took = applyAction(w, buyer.id, { type: "take_lease", offerId: w.leaseOffers.find((o) => o.truckId === out.id && o.status === "open")!.id });
    for (let hour = 0; hour < 24 * 10 && !took.ok; hour++) (q.g.stepHour(), (took = applyAction(w, buyer.id, { type: "take_lease", offerId: w.leaseOffers.find((o) => o.truckId === out.id && o.status === "open")!.id })));
    expect(took.ok ? "" : took.reason).toBe("");
    await on("ahead", (_, f) => {
      const names = new Set(tags(tags(f(), "table").at(-1)!, "td").map((d) => d.getAttribute("data-label")).filter(Boolean));
      expect(names).toContain(`Lease rent · ${PRO.bidTruck(2)}`);
      expect([...names].filter((n) => n!.startsWith("Loan payment"))).toEqual([`Loan payment · ${PRO.bidTruck(3)}`]);
      expect(words(f())).not.toContain(PRO.bidTruck(1));
    });
    expect([bought.companyId, moneyAhead(w, c)!.items.some((i) => i.kind === "invoice")]).toEqual([c.id, false]);
  }, 120_000);

  it("with the brokerage in view: whose figures they are, what it owes carriers and is owed, and who pays the fee", async () => {
    stand(x, "paid");
    const t = today();
    x.w.receivables = [
      { id: 8_000_001, payer: 0, faucet: "faucet:test", payeeId: x.bro.id, holder: x.bro.id, amountFd: 2_500, dueDay: t + 12 },
      { id: 8_000_002, payer: x.bro.id, payeeId: x.c.id, holder: x.c.id, amountFd: 2_100, dueDay: t + 5 },
    ] as never;
    inView(x, "brokerage");
    expect(S.game!.player).toBe(x.bro);
    await on("ahead", (_, f) => {
      const said = words(f());
      for (const s of ["These are Mesa Logistics' figures.", PRO.aheadNotBroker, `${x.c.name} pays the weekly fee`, "Carrier pay you owe −2,100 FD", "Invoices +2,500 FD"]) expect(said).toContain(s);
      for (const s of [PRO.aheadNot, PRO.aheadVersus, "Weekly fee"]) expect(said).not.toContain(s);
    });
    inView(x, "carrier");
    await on("ahead", (_, f) => {
      const said = words(f());
      expect(said).toContain("Invoices +2,100 FD");
      for (const s of ["These are", "Carrier pay", "pays the weekly fee"]) expect(said).not.toContain(s);
    });
  });

  it("a company being wound up has no picture, a loan in default and a fee without a price are said, and nothing dated says so", async () => {
    stand(x, "paid");
    x.c.liquidatingSince = today();
    expect(moneyAhead(x.w, x.c)).toBeNull();
    await withMiniDom(async (root) => {
      draw(root, h(AheadPro, { above: false }));
      const d = byId(root, "pro-fold-ahead")!;
      d.open = true;
      press(d, "toggle");
      await settle();
      expect(words(root)).toContain(PRO.aheadStopped);
      expect(tags(root, "table").length).toBe(0);
    });
    x.c.liquidatingSince = held0.liq;
    const loan = { ...q.w.purchaseLoans[0]!, borrowerId: x.c.id, status: "defaulted" };
    x.w.purchaseLoans.push(loan as never);
    try {
      expect(await fold("ahead")).toContain(PRO.aheadDefaulted);
      expect(moneyAhead(x.w, x.c)!.items.some((i) => i.kind === "loan")).toBe(false);
    } finally {
      x.w.purchaseLoans.pop();
    }
    expect(await fold("ahead")).not.toContain(PRO.aheadDefaulted);
  });

  it("the day before the launch has no days to show, and says that, not that the company has stopped; two days before, it shows one", async () => {
    stand(x, "paid");
    const { w, c } = x;
    const cfg = w.cfg;
    const launchIn = (days: number): void => void (w.cfg = { ...cfg, time: { ...cfg.time, daysPerSeason: today() + days }, token: { ...cfg.token, betaYears: 1 } });
    try {
      launchIn(1);
      expect([moneyAhead(w, c)!.nights, moneyAhead(w, c)!.launch]).toEqual([[], today() + 1]);
      await on("ahead", (_, f) => {
        expect(words(f())).toContain("The token launches tomorrow, so there are no days to show before it.");
        expect(words(f())).not.toContain(PRO.aheadStopped);
        expect([tags(f(), "table").length, tags(f(), "svg").length]).toEqual([0, 0]);
      });
      launchIn(2);
      expect(moneyAhead(w, c)!.nights.length).toBe(1);
      const said = await fold("ahead");
      expect(said).toContain(`and the launch resets the cash above your working capital.`);
      expect(said).toContain(weekdayDate(today() + 2));
      expect(said).not.toContain(PRO.aheadTomorrow);
    } finally {
      w.cfg = cfg;
    }
  });

  it("FD on its way out of a stake is no item, since its day can slip: one sentence says it isn't there, for as long as some waits", async () => {
    stand(x, "paid");
    const { w, c } = x;
    const SAYS = "FD on its way out of your stake isn't in here.";
    expect(await fold("ahead")).not.toContain(SAYS);
    const items = moneyAhead(w, c)!.items;
    const had = [...c.unstaking];
    c.unstaking.push({ fd: 5_000, day: today() + 9 });
    try {
      expect(await fold("ahead")).toContain(SAYS);
      expect(moneyAhead(w, c)!.items).toEqual(items);
    } finally {
      c.unstaking.splice(0, c.unstaking.length, ...had);
    }
    expect(await fold("ahead")).not.toContain(SAYS);
  });
});

/** A truck's row by hand, gone from the lot. */
const gone = (i: number, e: Partial<{ tier: number; trailer: number; listed: number; gone: number; last: number; first: number; kind: number; miles: number }> = {}): number[] => [i, e.kind ?? 0, e.tier ?? 0, e.trailer ?? 0, e.miles ?? 400_000, e.listed ?? today() - 12, e.gone ?? today() - 2, e.last ?? 30_000, e.first ?? 40_000];

describe("the used lot's history", () => {
  it("counts the trucks gone over each span, the price in the middle and the days listed, by tier where there are several, and lists them newest first", async () => {
    stand(x, "paid");
    const t = today();
    recorderOf(x.w)!.lot = [
      gone(1, { tier: 2, gone: t - 40, listed: t - 45, last: 90_000, first: 95_000 }),
      gone(2, { tier: 0, trailer: 1, gone: t - 20, listed: t - 30, last: 20_000, kind: 1 }),
      gone(3, { tier: 0, gone: t - 7, listed: t - 10, last: 24_000 }),
      gone(4, { tier: 1, trailer: 2, gone: t - 3, listed: t - 7, last: 61_000, first: 70_500, miles: 123_456 }),
      // Gone today: it joins tomorrow.
      gone(5, { tier: 0, gone: t, last: 1_111 }),
    ];
    const brief = (n: number, mid: string, days: string): string[] => [`Left the lot ${n === 1 ? "1 truck" : `${n} trucks`}`, `Typical last price ${mid} FD`, `Listed for ${days}`];
    await on("lot", async (_, f) => {
      const two = (): string[][][] => tags(f(), "table").map(rowsOf);
      // Thirty days at first.
      expect(two()[0]).toEqual([["All trucks", ...brief(3, "24,000", "5.7 days")], ["Workhorse", ...brief(2, "22,000", "6.5 days")], ["Highway Pro", ...brief(1, "61,000", "4 days")]]);
      expect(two()[1]).toEqual([
        [`Highway Pro + Flatbed · 123,456 mi · left ${weekdayDate(t - 3)}`, "Last price 61,000 FD", "First price 70,500 FD", "Listed for 4 days"],
        [`Workhorse + Dry van · 400,000 mi · left ${weekdayDate(t - 7)}`, "Last price 24,000 FD", "First price 40,000 FD", "Listed for 3 days"],
        [`Workhorse + Reefer · 400,000 mi · left ${weekdayDate(t - 20)}`, "Last price 20,000 FD", "First price 40,000 FD", "Listed for 10 days"],
      ]);
      press(byHelp(f(), "pro.days").find((b) => b.getAttribute("data-help-arg") === "7")!);
      await settle();
      expect(two()[0]!.map((r) => r[0])).toEqual(["All trucks", "Workhorse", "Highway Pro"]);
      expect(two()[1]!.length).toBe(2);
      press(byHelp(f(), "pro.days").find((b) => b.getAttribute("data-help-arg") === "90")!);
      await settle();
      expect(two()[1]!.length).toBe(4);
      // It never says a truck was sold, and says what it can't know.
      const said = words(f());
      expect(said).not.toMatch(/\bsold for\b|\bsold at\b/);
      for (const s of [PRO.lotWhat, PRO.lotAsked, PRO.fullDays]) expect(said).toContain(s);
    });
  });

  it("twenty rows at a time; and with none gone, that", async () => {
    stand(x, "paid");
    recorderOf(x.w)!.lot = Array.from({ length: 23 }, (_, i) => gone(i + 1, { last: 10_000 + i }));
    await on("lot", async (_, f) => {
      const n = (): number => tags(tags(f(), "table")[1]!, "tr").length;
      expect(n()).toBe(20);
      press(byHelp(f(), "pro.next")[0]!);
      await settle();
      expect(n()).toBe(3);
    });
    recorderOf(x.w)!.lot = [];
    expect(await fold("lot")).toContain(PRO.lotNone(30));
  });

  it("the record as the played world wrote it: no other listing is in it", () => {
    for (const r of lot0) expect([0, 1]).toContain(r[1]);
    // An owner's own listing that sold, in the company that stopped: not on record.
    expect(q.w.listings.some((l) => l.truckId === q.sold.id && l.status === "sold")).toBe(true);
    expect(recorderOf(q.w)!.lot.some((r) => q.w.listings[r[0]! - 1]!.truckId === q.sold.id)).toBe(false);
  });
});

describe("the one search kept for the player", () => {
  /** Trucks another company lists now. */
  const list = (n: number): number[] => {
    const trucks = x.w.trucks.filter((t) => t.companyId > 0 && t.companyId !== x.c.id && t.companyId !== x.bro.id && t.status !== "retired").slice(0, n);
    return trucks.map((t, i) => {
      const id = x.w.listings.length + 1;
      x.w.listings.push({ id, truckId: t.id, sellerId: t.companyId, formerOwnerId: 0, status: "open", askFd: 20_000 + 5_000 * i, floorFd: 15_000, stepFd: 500, listedDay: today() } as never);
      return id;
    });
  };
  const KEY = "lanes.prolot.v1";

  it("finds the trucks on the Listed floor it fits, cheapest first, and See it puts one on the floor", async () => {
    stand(x, "paid");
    const n0 = x.w.listings.length;
    const ids = list(6);
    try {
      const floor = lotRows(x.w, x.c);
      expect(ids.every((id) => floor.some((r) => r.listingId === id))).toBe(true);
      await on("lot", async (root, f) => {
        expect(words(f())).toContain(PRO.lotSet);
        expect(byHelp(f(), "pro.lotSee").length).toBe(0);
        await set(f, 2, "30000");
        const want = floor.filter((r) => r.askFd <= 30_000).sort((a, b) => a.askFd - b.askFd || a.listingId - b.listingId);
        expect(want.length).toBeGreaterThan(1);
        expect(words(f())).toContain(PRO.lotMatch(want.length));
        expect(tags(tags(f(), "table")[0]!, "tr").map((r) => words(tags(r, "td")[1]!))).toEqual(want.map((r) => `${fdFull(r.askFd)} FD`));
        const cash = cashOf(x.w, x.c);
        press(byHelp(f(), "pro.lotSee")[1]!);
        await settle();
        expect([S.dealerFocus, cashOf(x.w, x.c)]).toEqual([null, cash]);
        expect(byId(root, `used-${want[1]!.listingId}`)!.getAttribute("aria-pressed")).toBe("true");
        await set(f, 2, "1");
        expect(words(f())).toContain(PRO.lotNoMatch);
        press(byHelp(f(), "pro.lotClear")[0]!);
        await settle();
        expect(words(f())).toContain(PRO.lotSet);
      });
      // Each part narrows it, alone.
      const t = [...floor].sort((a, b) => a.truck.odometer - b.truck.odometer)[0]!.truck;
      expect(floor.some((r) => r.truck.odometer > t.odometer)).toBe(true);
      for (const [s, fits] of [[{ tier: t.tier }, (r: typeof t) => r.tier === t.tier], [{ trailer: t.trailer }, (r: typeof t) => r.trailer === t.trailer], [{ miles: Math.round(t.odometer) }, (r: typeof t) => Math.round(r.odometer) <= Math.round(t.odometer)]] as const)
        expect(lotMatches(x.w, x.c, { ...ANY, ...s }).map((r) => r.listing).sort()).toEqual(floor.filter((r) => fits(r.truck)).map((r) => r.listingId).sort());
    } finally {
      x.w.listings.length = n0;
    }
  });

  it("is kept in the browser by company and nowhere else: no world, record or note moves, and a browser that keeps nothing or junk does no harm", async () => {
    stand(x, "paid");
    const json = (): string => JSON.stringify([encodeWorld(x.w), recorderOf(x.w)!.lot, recorderOf(x.w)!.own.get(x.c.id)]);
    const before = json();
    await on("lot", async (_, f) => {
      await set(f, 0, "flagship");
      await set(f, 1, "reefer");
      await set(f, 3, "250000");
    });
    expect(json()).toBe(before);
    const kept = JSON.parse(localStorage.getItem(KEY)!) as Record<string, unknown>;
    expect(Object.values(kept)).toEqual([{ tier: "flagship", trailer: "reefer", price: null, miles: 250_000 }]);
    expect(lotSearch(x.w, x.c)).toEqual({ tier: "flagship", trailer: "reefer", price: null, miles: 250_000 });
    // Another company in another world, or in this one, has its own.
    expect([lotSearch(q.w, q.c), lotSearch(x.w, { ...x.c, id: 999 } as Company)]).toEqual([ANY, ANY]);
    keepSearch(q.w, q.c, { ...ANY, price: 5 });
    expect(Object.keys(JSON.parse(localStorage.getItem(KEY)!) as object).length).toBe(2);
    keepSearch(x.w, x.c, ANY);
    expect(Object.values(JSON.parse(localStorage.getItem(KEY)!) as object)).toEqual([{ ...ANY, price: 5 }]);
    // Junk, read afresh for a company this page hasn't set one for.
    const other = (id: number): Company => ({ ...x.c, id }) as Company;
    const scope = (id: number): string => Object.keys(kept)[0]!.replace(String(x.c.id), String(id));
    localStorage.setItem(KEY, JSON.stringify({ [scope(901)]: { tier: "rocket", trailer: 4, price: "9", miles: -2 } }));
    expect(lotSearch(x.w, other(901))).toEqual(ANY);
    for (const bad of ["{", "[]", "null", "7"]) {
      localStorage.setItem(KEY, bad);
      expect(lotSearch(x.w, other(902))).toEqual(ANY);
    }
    const real = localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    try {
      keepSearch(x.w, other(903), { ...ANY, miles: 9 });
      expect(lotSearch(x.w, other(903)).miles).toBe(9);
    } finally {
      (globalThis as { localStorage?: unknown }).localStorage = real;
      keepSearch(q.w, q.c, ANY);
    }
  });

  it("is still there when Pro has ended and is back, and with the brokerage in view", async () => {
    stand(x, "paid");
    await on("lot", (_, f) => set(f, 0, "flagship"));
    stand(x, "lapsed");
    await on("lot", (root) => expect(byHelp(root, "pro.lotPick").length).toBe(0));
    stand(x, "paid");
    const chosen = (f: () => MiniEl): string | undefined => byHelp(f(), "pro.lotPick")[0]!.getAttribute("value") ?? undefined;
    await on("lot", (_, f) => expect(chosen(f)).toBe("flagship"));
    inView(x, "brokerage");
    await on("lot", (_, f) => expect(chosen(f)).toBe("flagship"));
    keepSearch(x.w, x.c, ANY);
  });
});

describe("both folds", () => {
  it("where they stand: one fold with Pro and one locked row without it on each screen, at both widths, for the carrier and its brokerage, and nothing with the switch off", async () => {
    for (const width of [1280, 375])
      for (const view of ["carrier", "brokerage"] as const)
        for (const k of ["ahead", "lot"] as const) {
          inView(x, view);
          const ids = (o: { shut: true } = { shut: true }): Promise<string[]> => on(k, (root) => all(root).map((e) => e.getAttribute("id") ?? "").filter((i) => i.startsWith("pro-")), { width, ...o });
          for (const s of ["trial", "paid", "handOn"] as const) {
            stand(x, s);
            expect(await ids(), `${k} ${s} ${view}`).toEqual([`pro-fold-${k}`]);
          }
          for (const s of ["lapsed", "lapsedPaid", "never", "handOff"] as const) {
            stand(x, s);
            expect(await ids(), `${k} ${s} ${view}`).toEqual([`pro-row-${k}`]);
            await on(k, (root) => expect(words(byId(root, `pro-row-${k}`)!)).toContain(k === "ahead" ? PRO.lockedAhead : PRO.lockedLot), { width });
          }
          setSwitch(x.w, false);
          expect(await ids()).toEqual([]);
          setSwitch(x.w, true);
        }
  }, 120_000);

  it("Finance's stands right under the free picture, and what the row says is free on Money is there", async () => {
    stand(x, "lapsed");
    await on("ahead", (root) => {
      const order = all(root).map((e) => e.getAttribute("id") ?? "").filter((i) => ["fin-ahead", "pro-row-ahead", "fin-paid"].includes(i));
      expect(order).toEqual(["fin-ahead", "pro-row-ahead", "fin-paid"]);
    });
    x.w.receivables.push({ id: 8_000_003, payer: 0, faucet: "faucet:test", payeeId: x.bro.id, holder: x.bro.id, amountFd: 4_321, dueDay: today() + 12 } as never);
    for (const view of ["carrier", "brokerage"] as const) {
      inView(x, view);
      await withMiniDom(async (root) => {
        paperCanvas();
        S.tab = "money";
        bumpData();
        draw(root, h(RackBody, null));
        await settle();
        const said = words(root);
        const owed = [...invoices(x.w, S.game!.player!)].sort((a, b) => a.dueDay - b.dueDay);
        expect(owed.length, view).toBeGreaterThan(0);
        expect(said, view).toMatch(/owed to you/i);
        // Each open invoice by its amount and its day, in the fold's own rows or its sum.
        const open = all(root).filter((e) => e.localName === "details");
        for (const d of open) {
          d.open = true;
          press(d, "toggle");
        }
        await settle();
        // Rows that came since a drawing two seconds ago wait behind their pill (CashNow.tsx).
        for (const b of byHelp(root, "cashnow.newPill")) press(b);
        await settle();
        expect(words(root), view).toContain(fdFull(owed[0]!.amountFd));
        expect(words(root), view).toContain(shortDate(owed[0]!.dueDay));
      });
    }
  });

  // The search is read from the browser by lotwatch.ts alone, whose calls are counted here.
  it("a shut fold and a locked row read nothing off the record, and call no reader but the search's own on the lot's row with Pro; an open one does", async () => {
    stand(x, "paid");
    const rec = recorderOf(x.w)!;
    const rows = rec.lot;
    let reads = 0;
    Object.defineProperty(rec, "lot", { configurable: true, enumerable: true, get: () => (reads++, rows), set: () => undefined });
    try {
      for (const search of [ANY, { ...ANY, price: 9_000_000 }])
        for (const k of ["ahead", "lot"] as const)
          for (const [s, shut] of [["paid", true], ["lapsed", false]] as const) {
            stand(x, s);
            keepSearch(x.w, x.c, search);
            reads = 0;
            calls.of.clear();
            const counts = k === "lot" && s === "paid";
            await on(
              k,
              (root) => {
                expect([...calls.of], `${k} ${s}`).toEqual(!counts ? [] : search === ANY ? ["lotSearch", "isAny"] : ["lotSearch", "isAny", "lotMatches"]);
                expect(reads).toBe(0);
                // The count: on the fold's own row with Pro and a search, and nowhere on a locked row.
                expect(all(root).some((e) => /\bpro-badge\b/.test(e.getAttribute("class") ?? ""))).toBe(counts && search !== ANY);
              },
              { shut },
            );
          }
      keepSearch(x.w, x.c, ANY);
      stand(x, "paid");
      calls.n = 0;
      await on("ahead", () => expect(calls.n).toBeGreaterThan(0));
      calls.n = reads = 0;
      await on("lot", () => expect(Math.min(reads, calls.n)).toBeGreaterThan(0));
    } finally {
      Object.defineProperty(rec, "lot", { configurable: true, enumerable: true, writable: true, value: rows });
    }
  });

  it("open, paged, picked and shut, they change no world, record or browser store, and read no clock and no chance", async () => {
    stand(x, "paid");
    recorderOf(x.w)!.lot = Array.from({ length: 23 }, (_, i) => gone(i + 1));
    const json = (): string => JSON.stringify([encodeWorld(x.w), recorderOf(x.w)!.lot, recorderOf(x.w)!.own.get(x.c.id)]);
    const before = json();
    const store = localStorage.getItem("lanes.prolot.v1");
    const clock = vi.spyOn(Date, "now");
    const dice = vi.spyOn(Math, "random");
    try {
      await withMiniDom(async (root) => {
        draw(root, h("div", null, h(AheadPro, { above: true }), h(LotPro, null)));
        await settle();
        clock.mockClear();
        dice.mockClear();
        for (const d of tags(root, "details")) {
          d.open = true;
          press(d, "toggle");
        }
        await settle();
        for (const k of ["pro.next", "pro.days", "pro.before"]) for (const b of byHelp(root, k)) press(b);
        await settle();
        expect(words(root)).toContain(PRO.aheadListHead);
      });
      expect([clock.mock.calls.length, dice.mock.calls.length]).toEqual([0, 0]);
    } finally {
      clock.mockRestore();
      dice.mockRestore();
    }
    expect([json(), localStorage.getItem("lanes.prolot.v1")]).toEqual([before, store]);
  });

  it("every figure has a help line of Pro's and a sheet of its own", async () => {
    stand(x, "paid");
    recorderOf(x.w)!.lot = [gone(1)];
    const n0 = x.w.listings.length;
    const t = x.w.trucks.find((v) => v.companyId > 0 && v.companyId !== x.c.id && v.companyId !== x.bro.id)!;
    x.w.listings.push({ id: n0 + 1, truckId: t.id, sellerId: t.companyId, formerOwnerId: 0, status: "open", askFd: 9_000, floorFd: 9_000, stepFd: 1, listedDay: today() } as never);
    keepSearch(x.w, x.c, { ...ANY, price: 10_000 });
    const seen = new Set<string>();
    try {
      for (const k of ["ahead", "lot"] as const)
        await on(k, (_, f) => {
          for (const e of all(f())) {
            if (!/\bfig\b/.test(e.getAttribute("class") ?? "")) continue;
            const key = e.getAttribute("data-explain")!;
            seen.add(key);
            expect(PRO_EXPLAIN[key], key).toBeDefined();
            expect(e.getAttribute("data-help"), key).toMatch(/^pro\./);
          }
          // An amount of FD stands only in such a figure, but for the one the line under the chart gives.
          for (const d of tags(f(), "td")) if (/\d FD/.test(words(d))) expect(all(d).some((e) => /\bfig\b/.test(e.getAttribute("class") ?? "")), words(d)).toBe(true);
        });
    } finally {
      x.w.listings.length = n0;
      keepSearch(x.w, x.c, ANY);
    }
    expect([...seen].filter((k) => k.startsWith("pro.lot")).sort()).toEqual(["pro.lotAsk", "pro.lotDays", "pro.lotFirst", "pro.lotGone", "pro.lotNow", "pro.lotTypical"]);
    for (const k of Object.keys(PRO.aheadKind)) expect(PENDING_EXPLAIN[`pro.ahead.${k}`], k).toBeDefined();
  });

  it("on a company's first day, its third, and with a day missing, each says only what is so", async () => {
    const y = proWorld(7_446);
    S.game = y.g as never;
    y.g.onEvent((e) => hearRecords(y.w, e));
    stand(y, "trial");
    const say = (k: K): Promise<string> =>
      withMiniDom(async (root) => {
        draw(root, k === "ahead" ? h(AheadPro, { above: false }) : h(LotPro, null));
        const d = byId(root, `pro-fold-${k}`)!;
        d.open = true;
        press(d, "toggle");
        await settle();
        return words(root);
      });
    const t0 = y.w.t;
    const sinceT = recorderOf(y.w)!.sinceT;
    y.w.t = Math.floor(sinceT / DAY) * DAY + 600;
    const first = await say("lot");
    expect(first).toContain(PRO.reachNone);
    for (const s of ["last 0", PRO.fullDays, "The record starts"]) expect(first).not.toContain(s);
    y.w.t = t0;
    while (Math.floor(y.w.t / DAY) < y.c.createdDay + 2 || y.w.t % DAY < 600) y.g.stepHour();
    const a: Ahead = moneyAhead(y.w, y.c)!;
    expect([a.nights.length, a.now]).toEqual([90, cashOf(y.w, y.c)]);
    const money = await say("ahead");
    for (const s of [PRO.aheadWhat(90), PRO.aheadKind.fee, PRO.aheadKind.bills]) expect(money).toContain(s);
    // On the lessor's truck there is no free picture above it, and no invoice waits.
    for (const s of [PRO.aheadVersus, PRO.aheadPaid, PRO.aheadStarts]) expect(money).not.toContain(s);
    expect(await say("lot")).toMatch(/The record starts on .* so it holds \d+ days? so far\./);
    // The screen itself opens with the first load delivered; drawn by itself, the fold stands on it under the card for a first truck.
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(Finance, null));
      await settle();
      expect(all(root).map((e) => e.getAttribute("id") ?? "").filter((i) => i === "fin-ahead" || i.startsWith("pro-"))).toEqual(["pro-fold-ahead"]);
    });
    S.game = x.g as never;
    stand(x, "paid");
    const rec = recorderOf(x.w)!;
    const i = rec.r1Days.findIndex((d) => d.day === today() - 5);
    const [cut] = rec.r1Days.splice(i, 1);
    try {
      expect(await fold("lot")).toContain(PRO.daysMissing(1, weekdayDate(today() - 5)));
    } finally {
      rec.r1Days.splice(i, 0, cut!);
    }
  }, 120_000);
});

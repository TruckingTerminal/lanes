import "./seed.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { applyAction, askOf, companyAccount, feeRecord, lendNowFd, payFloor, poolOf, type Company, type World } from "@lanes/engine";
import { FINANCE } from "../src/copy.js";
import { cashDipAhead, cashPath, cushion, nextWeeklyCheckDay, type CashPath } from "../src/figures.js";
import { fdFor, feeNights, feeSpent, prepayPrice } from "../src/feeview.js";
import { loanRows } from "../src/finance.js";
import { fdFull } from "../src/format.js";
import { GAME_CONFIG, joinCompany, PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { fuelTaxSoFar, invoices, weekBills, weekBillsFull } from "../src/ledger.js";
import { moneyAhead } from "../src/pro/ahead.js";
import { S } from "../src/state.js";
import { feesWorld } from "./fees-a-world.js";
import { all, draw, MiniEl, paperCanvas, settle, withMiniDom } from "./minidom.js";
import { Finance } from "../src/ui/panels/Finance.js";
import { quietWorld, watchCash, type Posted } from "./pro-quiet.js";
import { browserBits, putAway, type FeesWorld } from "./pro-world.js";

/**
 * Page batch P102, item A: the free picture of the next 30 days (figures.ts cashPath) takes the weekly fee whole on its own
 * night, and the rent a company pays another, the holding cost, the players' pool's insurance and a loan on a truck once each;
 * weeks of the fee paid ahead are in no day's cost. Every other figure is as it was, to the cent.
 */
const DAY = 1440;
const today = (w: World): number => Math.floor(w.t / DAY);
const ok = (r: { ok: boolean; reason?: string }): void => expect(r.ok ? "" : r.reason).toBe("");
const end = (p: { days: { endFd: number }[] }): number => p.days.at(-1)!.endFd;
const fees = (p: CashPath): [number, number][] => p.days.flatMap((d) => d.flows.filter((f) => f.kind === "fee").map((f): [number, number] => [d.day, f.fd]));
const bill = (w: World, c: Company, kind: string): number => weekBills(w, c).rows.find((r) => r.kind === kind)?.fd ?? 0;
const was = { game: S.game, tab: S.tab };

/** The picture as the page drew it before this batch: no fee, and every row of the weekly check taken off the average. */
function before(w: World, c: Company, startFd?: number): { runningFd: number; days: { day: number; endFd: number }[] } {
  const p = cashPath(w, c, 30, startFd);
  const avg = cushion(w, c).avgWeeklyFd;
  let run = p.runningFd;
  if (avg > 0.5 && !p.broker) {
    const weeks = Math.max(1, Math.min(w.cfg.guide.cushionAvgWeeks, c.weeklySpend.length));
    const loans = loanRows(w, c).reduce((s, l) => s + l.weeklyFd * Math.min(1, l.weeksPaid / weeks), 0);
    const tax = fuelTaxSoFar(w, c);
    run = Math.max(0, (avg - weekBillsFull(w, c) - loans) / 7 - (tax ? tax.fd / ((today(w) % w.cfg.time.daysPerMonth) + 1) : 0));
  }
  let bal = p.startFd;
  return {
    runningFd: run,
    days: p.days.map((d) => {
      bal += d.flows.reduce((s, f) => s + (f.kind === "fee" || f.kind === "running" ? 0 : f.fd), 0) - run;
      return { day: d.day, endFd: bal };
    }),
  };
}
const asBefore = (w: World, c: Company): void => {
  const [p, b] = [cashPath(w, c), before(w, c)];
  expect(p.runningFd).toBe(b.runningFd);
  expect(fees(p)).toEqual([]);
  for (const [i, d] of p.days.entries()) expect(d.endFd).toBeCloseTo(b.days[i]!.endFd, 6);
};

/** A carrier under its dispatcher. What it is given is set aside money to the books, so no pace counts it. */
function company(seed: number, start: "oo" | "fleet", giveFd = 0, levers: Record<string, unknown> = {}): FeesWorld {
  const x = feesWorld(applyLevers(GAME_CONFIG, levers), seed, 10, start);
  const { g, w, c } = x;
  g.onEvent((e) => hearRecords(w, e));
  c.firstHandBidDay = 0;
  if (giveFd) w.ledger.post(w.t, "co:pool:surety", companyAccount(c.id), giveFd, "test:cash");
  const second = w.trucksByCompany.get(c.id)!.find((t) => !t.driverId);
  const s = poolOf(w, "driver")[0]!;
  if (second) ok(g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: second.id }));
  ok(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }));
  return x;
}
const play = (x: FeesWorld, days: number, each?: (day: number) => void): void => {
  for (let d = 0; d < days; d++) {
    for (let hour = 0; hour < 24; hour++) x.g.stepHour();
    each?.(today(x.w));
  }
};
beforeAll(browserBits);
afterEach(() => void (S.game = was.game));
afterAll(() => {
  putAway();
  S.tab = was.tab;
});

/** What a day of a played company showed, to hold against what the ledger did after it. */
interface Look {
  day: number;
  fees: [number, number][];
  pro: [number, number][];
  running: number;
  end: number;
  was: { running: number; end: number };
  spent: number;
  check: number;
  weeks: number;
  apart: number;
}

describe("the weekly fee in the next 30 days", () => {
  let x: FeesWorld;
  let posts: Posted[];
  const looks: Look[] = [];
  beforeAll(() => {
    x = company(7_621, "fleet", 20_000);
    const { w, c } = x;
    ok(x.g.act({ type: "pay_fee", in: "fd", file: true }));
    const watch = watchCash(x);
    posts = watch.posts;
    play(x, 92, (day) => {
      const [p, b] = [cashPath(w, c), before(w, c)];
      const check = nextWeeklyCheckDay(w) - 7;
      const weeks = Math.min(w.cfg.guide.cushionAvgWeeks, c.weeklySpend.length);
      const pro = moneyAhead(w, c)!.items.filter((i) => i.kind === "fee" && i.night <= day + 30).map((i): [number, number] => [Math.max(day + 1, i.night), i.fd]);
      looks.push({ day, fees: fees(p), pro, running: p.runningFd, end: end(p), was: { running: b.runningFd, end: end(b) }, spent: feeSpent(w, c, check, weeks), check, weeks, apart: bill(w, c, "holding") + bill(w, c, "leaseIn") });
    });
    watch.stop();
  }, 300_000);

  it("goes out whole on the night it falls due, the nights Pro's own walk gives it, and that is what the ledger then takes", () => {
    const real = new Map<number, number>();
    for (const q of posts) if (q.ref.startsWith("fee:")) real.set(q.night!, (real.get(q.night!) ?? 0) + q.fd);
    expect([...real].length).toBeGreaterThanOrEqual(3);
    const last = looks.at(-1)!.day;
    for (const l of looks) {
      expect(l.fees).toEqual(l.pro);
      // The fee is every 28 days: one in the picture at least, two where the next is tonight or tomorrow night.
      expect(l.fees.length).toBeGreaterThanOrEqual(1);
      for (const [night, fd] of l.fees) if (night < last && !(night === l.day + 1 && real.has(l.day))) expect([l.day, night, fd]).toEqual([l.day, night, real.get(night)]);
    }
    const whole = -looks[0]!.fees[0]![1];
    expect(whole).toBe(fdFor(x.w, x.w.cfg.token.fees.weekUsd));
  });

  it("is in the average nowhere else: what comes out of it is what the ledger burned in its weeks, and the end moves by the fee less that", () => {
    for (const l of looks) {
      const burned = posts.filter((q) => q.ref.startsWith("fee:burn") && q.night! < l.check && q.night! >= l.check - 7 * l.weeks).reduce((s, q) => s + Math.abs(q.fd), 0);
      expect([l.day, l.spent]).toEqual([l.day, burned]);
      if (l.apart || !(l.running > 0) || !(l.was.running > 0)) continue;
      expect(l.running).toBeCloseTo(l.was.running - (l.weeks ? burned / l.weeks / 7 : 0), 6);
      const whole = l.fees.reduce((s, [, fd]) => s + fd, 0);
      expect(l.end - l.was.end).toBeCloseTo(whole + (l.weeks ? (30 * burned) / l.weeks / 7 : 0), 6);
    }
    // In the first four weeks the old picture held none of it, and from then on the burned half, by the day.
    const plain = looks.filter((l) => !l.apart && l.fees.length === 1 && l.running > 0);
    const young = plain.filter((l) => l.day < 28).map((l) => Math.round(l.end - l.was.end));
    const old = plain.filter((l) => l.check > 28 && l.weeks === 4).map((l) => Math.round(l.end - l.was.end));
    expect(young.length).toBeGreaterThan(5);
    expect(old.length).toBeGreaterThan(5);
    expect(new Set(young)).toEqual(new Set([-500]));
    expect(new Set(old)).toEqual(new Set([-232]));
  });

  it("Finance says so on the night", async () => {
    const { w, c } = x;
    S.game = x.g as never;
    S.tab = "finance";
    const [night, fd] = fees(cashPath(w, c))[0]!;
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(Finance, null));
      await settle();
      const words = (e: MiniEl): string => e.childNodes.map((n) => (n instanceof MiniEl ? words(n) : n.data)).join("");
      const find = (cls: string): MiniEl => all(root).find((e) => (e.getAttribute("class") ?? "").split(" ").includes(cls))!;
      const chart = (): MiniEl => find("aheadchart");
      (chart() as unknown as { getBoundingClientRect: () => object }).getBoundingClientRect = () => ({ left: 0, width: 340 });
      // The press lands on the night: 7 in from the edge, 326 for 30 days (Finance.tsx AHEAD_W, AHEAD_PAD).
      const at = 7 + ((night - today(w)) / 30) * 326;
      for (const type of ["pointerdown", "PointerDown"]) for (const f of chart().listeners.get(type) ?? []) f.call(chart(), { type, currentTarget: chart(), clientX: at, pointerId: 1, buttons: 1 } as never);
      await settle();
      expect(words(find("aheadflows"))).toContain(`${fdFull(fd)} ${FINANCE.flow.fee}`);
      expect(FINANCE.flow.fee).toBe("weekly fee");
    });
  });
});

describe("a bill left unpaid, and weeks paid ahead", () => {
  it("with the switch for cash off, the bill due goes out on the first day drawn, each later one on its night, and none of them out of the average before it was paid", () => {
    const x = company(7_622, "fleet", 40_000);
    const { g, w, c } = x;
    ok(g.act({ type: "pay_fee", in: "fd", file: true }));
    ok(g.act({ type: "set_fee_from_cash", on: false }));
    play(x, 31);
    const r = feeRecord(w, c)!;
    expect(r.dueUsd).toBe(5);
    expect(fees(cashPath(w, c))).toEqual([[today(w) + 1, -500], [r.next - 1, -500]]);
    play(x, 5);
    // A week closed since it fell due: it isn't paid, so nothing of it is spending yet.
    expect(nextWeeklyCheckDay(w) - 7).toBeGreaterThan(r.next - 29);
    expect(feeSpent(w, c, nextWeeklyCheckDay(w) - 7, 4)).toBe(0);
    expect(fees(cashPath(w, c))[0]).toEqual([today(w) + 1, -500]);
  }, 120_000);

  it("credit pays first: no fee in the 30 days it covers, the first after it on its night, and the weeks paid ahead are in no day's cost", () => {
    const x = company(7_623, "fleet", 20_000);
    const { g, w, c } = x;
    const { posts, stop } = watchCash(x);
    const bought: { day: number; burned: number }[] = [];
    const buy = (prepayWeeks: number): void => {
      const had = posts.length;
      ok(g.act({ type: "pay_fee", in: "fd", prepayWeeks }));
      bought.push({ day: today(w), burned: posts.slice(had).reduce((s, q) => s + (q.ref.startsWith("fee:burn") ? Math.abs(q.fd) : 0), 0) });
    };
    ok(g.act({ type: "pay_fee", in: "fd", file: true }));
    buy(2);
    const counts = { bought: 0, plain: 0 };
    play(x, 92, (day) => {
      const left = feeRecord(w, c)!.credit;
      // The two weeks paid cover the bills of days 28 and 56; the third, on the night of 83, comes into the 30 days on day 53.
      if (day < 84) expect([day, left]).toEqual([day, day < 28 ? 10 : day < 56 ? 5 : 0]);
      if (day < 81) expect(fees(cashPath(w, c))).toEqual(day < 53 ? [] : [[83, -500]]);
      const check = nextWeeklyCheckDay(w) - 7;
      const weeks = Math.min(4, c.weeklySpend.length);
      // What the ledger burned in the average's weeks for weeks ahead and for the bill taken from the cash on the night of 83.
      const ahead = bought.reduce((s, b) => s + (b.day > check - 7 * weeks && b.day <= check ? b.burned : 0), 0) + (83 < check ? 250 : 0);
      expect([day, feeSpent(w, c, check, weeks)]).toEqual([day, ahead]);
      if (day === 64) {
        // Without the list, a bill the weeks ahead covered counts nothing where its month burned nothing.
        S.game = { w, carrier: c, player: c } as never;
        expect(feeSpent(w, c, check, weeks)).toBe(0);
        S.game = g as never;
      }
      if (bill(w, c, "holding")) return;
      if (ahead) expect(cashPath(w, c).runningFd).toBeCloseTo(before(w, c).runningFd - ahead / weeks / 7, 6);
      else if (day < 53) (counts.plain++, asBefore(w, c));
      if (ahead && day < 53) counts.bought++;
    });
    expect(bought).toEqual([{ day: 0, burned: 500 }]);
    expect(counts.bought).toBeGreaterThan(10);
    expect(counts.plain).toBeGreaterThan(10);
    // Four weeks at once, bought later, at the discount: the day it is in the average, all of what it burned comes out.
    buy(4);
    const half = bought[1]!.burned;
    expect(half).toBe(Math.round(prepayPrice(w, c, 4).fd * 50) / 100);
    expect(half).toBeLessThan(1_000);
    play(x, 8);
    expect(feeSpent(w, c, nextWeeklyCheckDay(w) - 7, 4)).toBe(half + 250);
    expect(cashPath(w, c).runningFd).toBeCloseTo(before(w, c).runningFd - (half + 250) / 28 + bill(w, c, "holding") / 7, 6);
    stop();
    // A page with no list of the orders (a shared world's) leaves the weeks ahead where they were, and takes out the cash bill.
    S.game = { w, carrier: c, player: c } as never;
    expect(feeSpent(w, c, nextWeeklyCheckDay(w) - 7, 4)).toBe(250);
    // The orders are the player's own carrier's, and no other company's.
    S.game = { w, carrier: null, player: null, log: g.log } as never;
    expect(feeSpent(w, c, nextWeeklyCheckDay(w) - 7, 4)).toBe(250);
  }, 120_000);

  it("weeks bought at the discount in the month it filed its authority come out at what they burned, and the filing stays in", () => {
    const x = company(7_628, "fleet", 20_000);
    const { g, w, c } = x;
    const { posts, stop } = watchCash(x);
    ok(g.act({ type: "pay_fee", in: "fd", file: true }));
    const filed = posts.length;
    ok(g.act({ type: "pay_fee", in: "fd", prepayWeeks: 4 }));
    stop();
    const burned = (from: number, to: number): number => posts.slice(from, to).reduce((s, q) => s + (q.ref.startsWith("fee:burn") ? Math.abs(q.fd) : 0), 0);
    expect(burned(0, filed)).toBeGreaterThan(100);
    play(x, 10);
    expect(feeSpent(w, c, nextWeeklyCheckDay(w) - 7, c.weeklySpend.length)).toBe(burned(filed, posts.length));
    expect(burned(filed, posts.length)).toBe(950);
  }, 60_000);

  it("weeks bought on a check's own day are in the average until the fourth check after it, and weeks paid in dollars never are", () => {
    for (const pay of ["fd", "usd"] as const) {
      // A page takes dollars only where the fees are payable in either, and only from a wallet that holds some.
      const x = company(7_623, "fleet", 20_000, pay === "usd" ? { "token.fees.payIn": "either" } : {});
      const { g, w, c } = x;
      if (pay === "usd") c.usd.wallet = 100;
      ok(g.act({ type: "pay_fee", in: "fd", file: true }));
      play(x, 6);
      ok(g.act({ type: "pay_fee", in: pay, prepayWeeks: 2 }));
      const taken: number[] = [];
      play(x, 29, () => void taken.push(feeSpent(w, c, nextWeeklyCheckDay(w) - 7, Math.min(4, c.weeklySpend.length))));
      // Day 6's midnight holds the first check it is in, day 34's the first it is out of.
      expect(taken).toEqual([...Array(28).fill(pay === "fd" ? 500 : 0), 0]);
    }
  }, 60_000);

  it("a company that isn't charged has none: the fees off, and a brokerage, whose carrier pays", () => {
    const x = company(7_624, "fleet", 20_000, { "token.fees.enabled": false });
    let plain = 0;
    play(x, 45, () => {
      if (bill(x.w, x.c, "holding")) return;
      plain++;
      asBefore(x.w, x.c);
      expect(feeNights(x.w, x.c, today(x.w) + 90)).toEqual({ bills: [], noPrice: false });
    });
    expect(plain).toBeGreaterThan(20);
    const y = company(7_625, "fleet", 200_000);
    if (y.w.ladder) y.w.ladder.brokerage = today(y.w);
    ok(y.g.act({ type: "form_brokerage", name: "Mesa Logistics", capitalFd: 100_000 }, "carrier"));
    play(y, 2);
    expect(fees(cashPath(y.w, y.c))).toHaveLength(1);
    asBefore(y.w, y.g.brokerage!);
  }, 120_000);
});

describe("the rent paid to another company and the holding cost", () => {
  /** The end of the picture with a thing set to nothing for a moment. */
  const without = (w: World, c: Company, set: () => () => void): number => {
    const back = set();
    try {
      return end(cashPath(w, c));
    } finally {
      back();
    }
  };
  const checks = (w: World): number => cashPath(w, w.companies[0]!, 30).days.filter((d) => (d.day + 1) % 7 === 0).length;

  it("a truck leased in from another company costs its rent at each check and nothing more", async () => {
    const q = await quietWorld(7_618);
    const { g, w, buyer } = q;
    // It hauls with its own truck, so its average has room for a daily cost, and has no cash over its working capital.
    ok(applyAction(w, buyer.id, { type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }));
    w.ledger.post(w.t, companyAccount(buyer.id), "co:pool:surety", w.ledger.balance(companyAccount(buyer.id)) - 15_000, "test:cash");
    for (let hour = 0; hour < 24 * 16; hour++) g.stepHour();
    const rent = bill(w, buyer, "leaseIn");
    expect([rent, bill(w, buyer, "holding")]).toEqual([200, 0]);
    const p = cashPath(w, buyer);
    expect(p.runningFd).toBeGreaterThan(50);
    const n = p.days.filter((d) => d.flows.some((f) => f.kind === "check")).length;
    const t = w.trucksByCompany.get(buyer.id)!.find((y) => y.leaseWeekFd > 0)!;
    const none = without(w, buyer, () => {
      const [fd] = [t.leaseWeekFd];
      t.leaseWeekFd = 0;
      return () => void (t.leaseWeekFd = fd);
    });
    expect(none - end(p)).toBeCloseTo(rent * n, 6);
    // Before, the daily cost fell by as much as the check took.
    expect(before(w, buyer).runningFd).toBeCloseTo(p.runningFd - rent / 7, 6);
  }, 240_000);

  it("the holding cost goes out at each check and nothing more", () => {
    const x = company(7_626, "fleet", 300_000, { "token.fees.enabled": false });
    const { w, c } = x;
    play(x, 30);
    const hold = bill(w, c, "holding");
    expect(hold).toBeGreaterThan(2_000);
    const p = cashPath(w, c);
    expect(p.runningFd).toBeGreaterThan(50);
    const none = without(w, c, () => {
      const cfg = w.cfg;
      w.cfg = applyLevers(cfg, { "holdingCost.weeklyRate": 0 });
      return () => void (w.cfg = cfg);
    });
    expect(none - end(p)).toBeCloseTo(hold * checks(w), 4);
    expect(end(before(w, c)) - end(p)).toBeCloseTo((hold / 7) * 30, -2);
  }, 120_000);
});

/**
 * The players' pools write insurance and lend on a truck only where the factoring contract doesn't stand them down (the
 * engine's poolsOn), so these worlds have it off. Everything in them is an ordinary order: one company puts money in the
 * pools, and the other, which joins after, is insured by one and borrows from the other.
 */
describe("insurance from the players' pool, and a loan on a truck", () => {
  let x: FeesWorld;
  let c: Company;
  beforeAll(() => {
    x = company(7_641, "fleet", 600_000, { "token.payment.factoring.contract.enabled": false, "token.fees.enabled": false });
    const { g, w } = x;
    ok(g.act({ type: "deposit_pool", line: "insurance", amountFd: 250_000 }));
    ok(g.act({ type: "deposit_finance", amountFd: 200_000 }));
    c = joinCompany(w, "other", "Rival Haulage", "LAX", "fleet")!;
    w.ledger.post(w.t, "co:pool:surety", companyAccount(c.id), 15_000, "test:cash");
    c.firstHandBidDay = 0;
    const s = poolOf(w, "driver")[0]!;
    ok(applyAction(w, c.id, { type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: w.trucksByCompany.get(c.id)!.find((t) => !t.driverId)!.id }));
    ok(applyAction(w, c.id, { type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }));
  });
  const without = (): { spends: number; holding: number } => ({ spends: weekBillsFull(x.w, c) - bill(x.w, c, "insurance") - bill(x.w, c, "holding"), holding: bill(x.w, c, "holding") });

  it("insurance the pool wrote is no spending to the engine, and goes out at the check alone", () => {
    const { posts, stop } = watchCash({ ...x, c });
    play(x, 9);
    stop();
    const premium = posts.filter((q) => q.ref.startsWith("pool:insurance:premium"));
    expect([c.insurance.writer, premium.length]).toEqual(["pool", 1]);
    play(x, 16);
    const ins = bill(x.w, c, "insurance");
    expect(ins).toBeGreaterThan(200);
    const p = cashPath(x.w, c);
    const tax = fuelTaxSoFar(x.w, c)!;
    const { spends, holding } = without();
    expect(p.runningFd).toBeCloseTo((cushion(x.w, c).avgWeeklyFd - spends) / 7 - tax.fd / ((today(x.w) % 30) + 1), 6);
    expect(p.runningFd).toBeCloseTo(before(x.w, c).runningFd + (ins + holding) / 7, 6);
    // The game's own insurer is spending: with the same premium from it, it comes off the average as it did.
    c.insurance.writer = "npc";
    expect(cashPath(x.w, c).runningFd).toBeCloseTo(p.runningFd - ins / 7, 6);
    c.insurance.writer = "pool";
  }, 120_000);

  it("a loan on a truck, paid on time, goes out at each check and nothing more", () => {
    const { w } = x;
    const truck = w.trucksByCompany.get(c.id)!.find((t) => lendNowFd(w, c.id, t) >= 20_000)!;
    ok(applyAction(w, c.id, { type: "borrow", truckId: truck.id, amountFd: 20_000 }));
    const { posts, stop } = watchCash({ ...x, c });
    play(x, 30);
    stop();
    const [loan, ...more] = loanRows(w, c);
    const paid = posts.filter((q) => q.ref.startsWith("payment:"));
    expect([more.length, loan!.kind, loan!.missed]).toEqual([0, "equipment", 0]);
    expect(paid.length).toBe(4);
    const ins = bill(w, c, "insurance");
    const { spends, holding } = without();
    const p = cashPath(w, c);
    expect(p.runningFd).toBeCloseTo((cushion(w, c).avgWeeklyFd - spends) / 7 - fuelTaxSoFar(w, c)!.fd / ((today(w) % 30) + 1), 6);
    expect(p.runningFd).toBeCloseTo(before(w, c).runningFd + (ins + holding + loan!.weeklyFd) / 7, 6);
    const pays = p.days.flatMap((d) => d.flows.filter((f) => f.kind === "loans"));
    expect(pays.length).toBeGreaterThanOrEqual(4);
    expect(pays.every((f) => Math.abs(f.fd + loan!.weeklyFd) < 1e-6)).toBe(true);
    // With the loan gone for a moment, the picture ends higher by its payments and nothing else.
    const real = w.finance.loans[loan!.id - 1]!;
    real.status = "repaid";
    const none = cashPath(w, c);
    real.status = "active";
    expect([none.runningFd, end(none) - end(p)]).toEqual([p.runningFd, expect.closeTo(pays.length * loan!.weeklyFd, 6)]);
  }, 120_000);
});

describe("the warning that cash drops below zero", () => {
  it("counts the fee: a company the fee alone takes under is warned, and the low is the picture's own", () => {
    const x = company(7_627, "fleet", 20_000);
    const { w, c } = x;
    ok(x.g.act({ type: "pay_fee", in: "fd", file: true }));
    let seen = 0;
    play(x, 24, () => {
      if (bill(w, c, "holding")) return;
      const now = w.ledger.balance(companyAccount(c.id));
      const [[night]] = fees(cashPath(w, c)) as [[number, number]];
      const low = before(w, c).days.reduce((a, d) => (d.endFd < a.endFd ? d : a));
      const start = now - low.endFd + 200;
      // The lowest day comes after the fee, with an invoice still to land after it.
      if (low.day < night || start < 0 || !invoices(w, c).some((i) => i.dueDay > low.day)) return;
      seen++;
      // Cash that left 200 FD at the lowest without the fee, and no warning: 300 under with it.
      expect(Math.min(...before(w, c, start).days.map((d) => d.endFd))).toBeCloseTo(200, 6);
      const dip = cashDipAhead(w, c, 30, start)!;
      expect(dip.lowFd).toBeCloseTo(300, 6);
      expect(dip.day).toBe(cashPath(w, c, 30, start).days.find((d) => d.endFd < 0)!.day);
      expect(dip.day).toBeGreaterThanOrEqual(night);
    });
    expect(seen).toBeGreaterThan(0);
  }, 120_000);
});

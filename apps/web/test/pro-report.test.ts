import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { companyAccount, decodeWorld, encodeWorld, type World } from "@lanes/engine";
import { NOW } from "../src/copy.js";
import { PENDING } from "../src/copy-pending.js";
import { PRO, PRO_PARTS } from "../src/copy-pro.js";
import { localExtras, restoreCutExtras } from "../src/cuts.js";
import { PRO_EXPLAIN } from "../src/explain.js";
import { cashDipAhead, cushion } from "../src/figures.js";
import { dateLabel, fdFull, hhmm, weekdayDate } from "../src/format.js";
import { PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { HELP_PRO } from "../src/help/pro.js";
import { sitCostOf } from "../src/ledger.js";
import { placeWithState } from "../src/limitsui.js";
import { idleHours, idleTitle, satTitle, satTruck, stuckTrucks, wallLine, wallTrucks } from "../src/logic.js";
import { flowsBetween, nextGoal } from "../src/nexttruck.js";
import { moneyAhead } from "../src/pro/ahead.js";
import { keepSearch, lotMatches } from "../src/pro/lotwatch.js";
import { loadsLostTo } from "../src/pro/readers.js";
import { R3, R3_F, R4, R4_F, R5, R5_F, R6, R6_F, recorderOf, type Own } from "../src/pro/recorder.js";
import { dueNext, letterDay, letterOf, letterRead, lettersNow, letterWaits, newestLetter, REPORT, type Letter } from "../src/pro/report.js";
import { sitFigure } from "../src/sitsui.js";
import { S, setTab, truckNo } from "../src/state.js";
import { noticeWords } from "../src/ui/FeeNotice.js";
import { feeView } from "../src/feeview.js";
import { More } from "../src/ui/More.js";
import { NextTruck } from "../src/ui/panels/Money.js";
import { ReportDoor } from "../src/ui/pro/ReportDoor.js";
import { reportMoves } from "../src/ui/pro/reportmoves.js";
import { closeReport, leaveReport, openPro, openReport, proPageOpen, reportAside, reportLeft, reportOpen, toCard } from "../src/ui/pro/route.js";
import { RackBody } from "../src/ui/Rack.js";
import { feesWorld } from "./fees-a-world.js";
import { at, browserBits, cashOf, cashTo, pastWorld, PRO_ON, putAway, setSwitch, stand, type FeesWorld, type PastWorld } from "./pro-world.js";
import { quietWorld, watchCash, type QuietWorld } from "./pro-quiet.js";
import { all, draw, MiniEl, paperCanvas, press, settle as tick, withMiniDom } from "./minidom.js";

/**
 * "My regular report" (ui/pro/ReportPro.tsx, pro/report.ts): which letters there are, what each says against the record and
 * the books, its steps, its door and dot, and what it leaves alone.
 */
const DAY = 1440;
/** The screen drawn, and what runs once it is (a Back learns its way there). */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await tick();
};
const today = (w: World): number => Math.floor(w.t / DAY);
const ownOf = ({ w, c }: FeesWorld): Own => recorderOf(w)!.own.get(c.id)!;
const was = { game: S.game, tab: S.tab };
let past: PastWorld;
let quiet: QuietWorld;
/** A company with no orders whose trucks have stood since it began, five days ago; and one a day old. */
let idle: FeesWorld;
let fresh: FeesWorld;
/** One with a dispatcher on the lessor's truck. */
let leased: FeesWorld;
beforeAll(async () => {
  browserBits();
  past = pastWorld(7_441, 100);
  quiet = await quietWorld();
  idle = feesWorld(PRO_ON, 6_466, 24 * 5, "fleet");
  fresh = feesWorld(PRO_ON, 6_467, 3);
  leased = feesWorld(PRO_ON, 6_468, 24, "oo");
  leased.c.firstHandBidDay = 0;
  leased.g.onEvent((e) => hearRecords(leased.w, e));
  leased.g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
  for (let hour = 0; hour < 24 * 20; hour++) leased.g.stepHour();
  for (const x of [past, quiet, idle, fresh, leased]) {
    x.c.firstHandBidDay = 0;
    x.c.delivered ||= 1;
    stand(x, "paid");
  }
}, 600_000);
const shut = (): void => {
  reportLeft();
  putAway();
};
beforeEach(() => {
  shut();
  S.game = past.g as never;
  stand(past, "paid");
  stand(quiet, "paid");
  at(past, "calm");
  at(quiet, "calm");
});
afterAll(() => {
  shut();
  Object.assign(S, was);
});

const key = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === k);
const has = (root: MiniEl, cls: string): MiniEl[] => all(root).filter((e) => (e.getAttribute("class") ?? "").split(" ").includes(cls));
/** The letter's screen, opened from More and drawn. */
async function letters<T>(x: FeesWorld, f: (root: MiniEl) => Promise<T> | T, width = 1280): Promise<T> {
  return withMiniDom(
    async (root) => {
      paperCanvas();
      (document as unknown as { body: MiniEl }).body = root;
      S.game = x.g as never;
      S.tab = "more";
      openReport();
      expect(reportOpen()).toBe(true);
      draw(root, h(RackBody, null));
      await settle();
      const out = await f(root);
      draw(root, null as never);
      return out;
    },
    { width },
  );
}
const textOf = (x: FeesWorld, width?: number): Promise<string> => letters(x, (r) => has(r, "pro-letter").map((e) => e.textContent).join(""), width);
/** What a letter says at another hour, the world put back after. */
function atTime<T>(w: World, t: number, f: () => T): T {
  const now = w.t;
  w.t = t;
  try {
    return f();
  } finally {
    w.t = now;
  }
}
/** The record changed for a moment. */
async function withOwn<T>(x: FeesWorld, change: Partial<Own>, f: () => Promise<T> | T): Promise<T> {
  const real = ownOf(x);
  recorderOf(x.w)!.own.set(x.c.id, { ...real, ...change });
  try {
    return await f();
  } finally {
    recorderOf(x.w)!.own.set(x.c.id, real);
  }
}
const loadRow = (v: Partial<Record<keyof typeof R4, number>>): number[] => {
  const r = new Array<number>(R4_F).fill(0);
  for (const [k, n] of Object.entries(v)) r[R4[k as keyof typeof R4]] = n;
  return r;
};
const bidRow = (v: Partial<Record<keyof typeof R3, number>>): number[] => {
  const r = new Array<number>(R3_F).fill(0);
  r[R3.winRate] = -1;
  r[R3.winner] = 0;
  r[R3.why] = -1;
  for (const [k, n] of Object.entries(v)) r[R3[k as keyof typeof R3]] = n;
  return r;
};

describe("which letters there are", () => {
  it("letter n comes at 06:00 on the company's day 4n, and the one before is the newest until then", () => {
    const x = quiet;
    const day0 = x.c.createdDay * DAY;
    for (const [t, n] of [[0, 0], [4 * DAY, 0], [4 * DAY + 359, 0], [4 * DAY + 360, 1], [8 * DAY + 359, 1], [8 * DAY + 360, 2], [20 * DAY + 360, 5]] as const) atTime(x.w, day0 + t, () => expect(newestLetter(x.w, x.c)).toBe(n));
    expect([1, 2, 7].map((n) => letterDay(x.c, n) - x.c.createdDay)).toEqual([4, 8, 28]);
    const made = x.c.createdDay;
    x.c.createdDay = made + 3;
    atTime(x.w, day0 + 7 * DAY + 360, () => expect([newestLetter(x.w, x.c), letterDay(x.c, 1)]).toEqual([1, made + 7]));
    x.c.createdDay = made;
  });

  it("the list goes back as far as the record does and no further, newest first", async () => {
    const list = lettersNow(past.w, past.c);
    const t = today(past.w);
    expect(list[0]).toBe(newestLetter(past.w, past.c));
    expect(list).toEqual([...list].sort((a, b) => b - a));
    const first = letterDay(past.c, list.at(-1)!) - 4;
    expect(first).toBeGreaterThanOrEqual(t - 90);
    expect(first - 4).toBeLessThan(t - 90);
    // A record that starts later: letters with none of its days are gone, one it holds a day of is there.
    const cash = ownOf(past).cash;
    const from = letterDay(past.c, list[3]!) - 1;
    const rows = Array.from({ length: cash.length / R6_F }, (_, i) => cash.slice(i * R6_F, (i + 1) * R6_F));
    await withOwn(past, { cash: rows.filter((r) => r[R6.day]! >= from).flat() }, () => expect(lettersNow(past.w, past.c)).toEqual(list.slice(0, 4)));
    await withOwn(past, { cash: [] }, () => expect(lettersNow(past.w, past.c)).toEqual([]));
  });

  it("the screen shows the newest open and ten older at a time, each opening in its place", () =>
    letters(past, async (root) => {
      const n = lettersNow(past.w, past.c).length - 1;
      expect(n).toBeGreaterThan(REPORT.page);
      expect(has(root, "pro-letterfold").length).toBe(REPORT.page);
      expect(has(root, "pro-moves").length + has(root, "pro-due").length).toBe(2);
      const d = has(root, "pro-letterfold")[0]!;
      expect(has(d, "pro-lettertop")).toEqual([]);
      (d as unknown as { open: boolean }).open = true;
      press(d, "toggle");
      await settle();
      expect(d.textContent).toContain(PRO.reportOldNote);
      expect(has(d, "pro-moves").length + has(d, "pro-due").length).toBe(0);
      press(key(root, "pro.next")[0]!);
      await settle();
      expect(has(root, "pro-letterfold").length).toBe(Math.min(REPORT.page, n - REPORT.page));
      expect(key(root, "pro.before").length).toBe(1);
    }));

  it("before the first letter the screen says the day and the hour it comes", async () => {
    const x = fresh;
    await letters(x, (root) => {
      expect(root.textContent).toContain(PRO.reportFirst(weekdayDate(x.c.createdDay + 4), "06:00"));
      expect(has(root, "pro-letter").length + has(root, "pro-letterfold").length).toBe(0);
    });
    S.game = past.g as never;
  });

  it("with none of its days on record the screen says so, and when the next one comes", () =>
    withOwn(past, { cash: [] }, () =>
      letters(past, (root) => expect(root.textContent).toContain(PRO.reportLost(weekdayDate(letterDay(past.c, newestLetter(past.w, past.c) + 1)), hhmm(360)))),
    ));
});

describe("what a letter says, against the record and the books", () => {
  const row = (x: FeesWorld, day: number): number[] | null => {
    const v = ownOf(x).cash;
    const i = Array.from({ length: v.length / R6_F }, (_, k) => k * R6_F).find((k) => v[k + R6.day] === day);
    return i === undefined ? null : v.slice(i, i + R6_F);
  };
  const both = (): [FeesWorld, Letter][] => [past, quiet, leased].flatMap((x) => lettersNow(x.w, x.c).map((n) => [x, letterOf(x.w, x.c, n)!] as [FeesWorld, Letter]));

  it("cash at both ends and what the company is owed are the record's day ends", () => {
    let owed = 0;
    for (const [x, l] of both()) {
      const [a, b] = [row(x, l.from - 1), row(x, l.to - 1)];
      if (l.n > 1) expect(l.cashStart).toBe(a?.[R6.cash] ?? null);
      else expect(l.cashStart).toBeNull();
      expect(l.cashEnd).toBe(b?.[R6.cash] ?? null);
      if (a && b) expect(l.owed!.upFd).toBeCloseTo(b[R6.owedTo]! - b[R6.owedBy]! - (a[R6.owedTo]! - a[R6.owedBy]!), 6);
      if (l.owed && l.owed.upFd !== 0) owed++;
    }
    expect(owed).toBeGreaterThan(10);
  });

  it("what came in and went out are the postings of its days, and with the rest they make the change in cash", () => {
    const x = pastWorld(7_446, 26);
    // Up to a day's start, and then a whole letter's days under watch.
    while (x.w.t % DAY !== 0 || (today(x.w) - x.c.createdDay) % 4 !== 0) x.g.stepHour();
    const from = today(x.w);
    const start = cashOf(x.w, x.c);
    const seen = watchCash(x);
    for (let hour = 0; hour < 24 * 4; hour++) x.g.stepHour();
    seen.stop();
    const change = cashOf(x.w, x.c) - start;
    for (let hour = 0; hour < 7; hour++) x.g.stepHour();
    const l = letterOf(x.w, x.c, newestLetter(x.w, x.c))!;
    expect([l.from, l.to]).toEqual([from, from + 4]);
    // The network's fee on a load is a cost; the weekly fee isn't one (Everything else).
    const moved = seen.posts.filter((p) => /fee/i.test(p.ref) && !p.ref.startsWith("fee:load:"));
    const sum = (ps: { fd: number }[], sign: 1 | -1): number => ps.filter((p) => p.fd * sign > 0).reduce((s, p) => s + Math.abs(p.fd), 0);
    const rest = seen.posts.filter((p) => !moved.includes(p));
    expect(seen.posts.length).toBeGreaterThan(10);
    expect(Math.abs(l.flows!.inFd - sum(rest, 1))).toBeLessThanOrEqual(1);
    expect(Math.abs(l.flows!.outFd - sum(rest, -1))).toBeLessThanOrEqual(1);
    expect(Math.abs(l.cashEnd! - l.cashStart! - change)).toBeLessThanOrEqual(1);
    expect(l.flows!.inFd - l.flows!.outFd + l.flows!.elseFd!).toBe(l.cashEnd! - l.cashStart!);
    S.game = past.g as never;
  }, 240_000);

  it("only a letter whose days all lie in the books' forty day starts has the two, and an older one says so", async () => {
    const t = today(past.w);
    for (const n of lettersNow(past.w, past.c)) {
      const l = letterOf(past.w, past.c, n)!;
      const held = l.from >= t - 39;
      expect(l.far, String(n)).toBe(!held);
      if (!held) expect(l.flows).toBeNull();
      else if (l.cashStart !== null && l.cashEnd !== null) expect(l.flows).not.toBeNull();
    }
    const old = lettersNow(past.w, past.c).slice(0, 11).at(-1)!;
    expect(letterOf(past.w, past.c, old)!.far).toBe(true);
    await letters(past, async (root) => {
      const d = has(root, "pro-letterfold").at(-1)!;
      (d as unknown as { open: boolean }).open = true;
      press(d, "toggle");
      await settle();
      expect(d.textContent).toContain(PRO.reportFar(40));
      expect(d.textContent).not.toContain(PRO.reportIn);
      expect(d.textContent).toContain(PRO.reportStart);
    });
  });

  it("loads: their count, pay, cost and the best and the weakest are the rows delivered in its days", () => {
    let many = 0;
    for (const [x, l] of both()) {
      const rows = ownOf(x).loads.filter((r) => r[R4.day]! >= l.from && r[R4.day]! < l.to);
      const sum = (k: keyof typeof R4): number => rows.reduce((s, r) => s + r[R4[k]]!, 0);
      expect(l.loads.n).toBe(rows.length);
      expect(l.loads.paidFd).toBeCloseTo(sum("gross") + sum("detention"), 4);
      expect(l.loads.paidFd - l.loads.costFd).toBeCloseTo(sum("profit"), 4);
      const parts = { driver: sum("driverPay") + sum("draw"), fuel: sum("fuel"), tolls: sum("tolls"), upkeep: sum("upkeep"), lessor: 0, settlement: sum("settlement") };
      // The lessor's share counts for what the loads' cost leaves of it, as on Staff.
      parts.lessor = Math.min(sum("lessor"), Math.max(0, l.loads.costFd - Object.values(parts).reduce((s, v) => s + v, 0)));
      const [top, next] = Object.entries(parts).sort((a, b) => b[1] - a[1]);
      if (l.loads.big) {
        expect(l.loads.big.part).toBe(top![0]);
        expect(l.loads.big.fd).toBeCloseTo(top![1], 4);
      }
      expect(l.loads.big !== null, String(l.n)).toBe(rows.length > 0 && top![1] >= 0.5 && top![1] >= 1.25 * next![1]);
      const profits = rows.map((r) => r[R4.profit]!);
      if (rows.length) expect(l.loads.best!.profit).toBe(Math.max(...profits));
      else expect(l.loads.best).toBeNull();
      if (rows.length > 1) {
        many++;
        expect(l.loads.worst!.profit).toBe(Math.min(...profits));
        expect(l.loads.worst!.load).not.toBe(l.loads.best!.load);
      } else expect(l.loads.worst).toBeNull();
    }
    expect(many).toBeGreaterThan(10);
  });

  it("on the lessor's truck its share is a cost of the loads, and the biggest one where it is", async () => {
    const list = lettersNow(leased.w, leased.c).map((n) => letterOf(leased.w, leased.c, n)!);
    expect(list.length).toBe(5);
    const shares = ownOf(leased).loads.reduce((s, r) => s + r[R4.lessor]!, 0);
    expect(shares).toBeGreaterThan(0);
    const big = list.find((l) => l.loads.big?.part === "lessor");
    if (big) expect(PRO.reportBig(PRO.reportPart.lessor, fdFull(big.loads.big!.fd))).toContain("the lessor's share (");
    const t = await textOf(leased);
    expect(t).toContain(PRO.reportMoney);
    S.game = past.g as never;
  });

  it("one load is your one load, none is said, and detention is in the pay and out of the rate", async () => {
    const n = newestLetter(past.w, past.c);
    const day = letterDay(past.c, n) - 2;
    const one = loadRow({ day, truck: 1, load: 9, o: 0, d: 1, loadedMi: 500, emptyMi: 50, gross: 1_500, detention: 100, fuel: 400, driverPay: 300, profit: 900, recv: -1, dueDay: -1, paidDay: -1 });
    await withOwn(past, { loads: [one] }, async () => {
      const t = await textOf(past);
      const [a, b] = [past.w.net.hubs[0]!.name, past.w.net.hubs[1]!.name];
      expect(t).toContain(PRO.reportOne(PRO.lane(a, b)));
      expect(t).not.toContain("Your best load");
      expect(t).toContain("You delivered 1 load. It paid 1,600 FD and cost 700 FD to haul. The biggest cost was fuel (400 FD).");
      expect(t).toContain("3.00 FD");
    });
    await withOwn(past, { loads: [] }, async () => expect(await textOf(past)).toContain(PRO.reportNoLoads));
  });

  it("trucks that sat: their idle days on record, a day's idle fuel for each, the longest first, five named and the rest counted", async () => {
    const n = newestLetter(past.w, past.c);
    const to = letterDay(past.c, n);
    let sat = 0;
    for (const [x, l] of both()) {
      const hours = new Map<number, number>();
      for (const d of ownOf(x).truckDays) if (d.day >= l.from && d.day < l.to) for (let i = 0; i < d.v.length; i += R5_F) hours.set(d.v[i + R5.truck]!, (hours.get(d.v[i + R5.truck]!) ?? 0) + d.v[i + R5.idle]!);
      const due = [...hours].filter(([, hh]) => hh >= 24).map(([t, hh]) => [t, hh / 24]);
      expect(l.sat.map((t) => [t.truck, t.days]).sort()).toEqual(due.sort());
      expect(l.sat.map((t) => t.days)).toEqual([...l.sat.map((t) => t.days)].sort((a, b) => b - a));
      for (const s of l.sat) {
        sat++;
        const t = x.w.trucks[s.truck - 1]!;
        const runs = t.companyId === x.c.id && t.driverId > 0 && !["parked", "listed", "retired"].includes(t.status);
        if (!runs) expect(s.fuelFd).toBeNull();
        else expect(s.fuelFd).toBe(Math.round(sitCostOf(x.w, { ...t, status: "idle", idleSinceT: x.w.t })!.fuelFd * s.days));
      }
    }
    expect(sat).toBeGreaterThan(5);
    const mine = past.w.trucksByCompany.get(past.c.id)![0]!.id;
    const truckDays = [1, 2, 3, 4].map((k) => ({ day: to - k, v: [mine, 901, 902, 903, 904, 905, 906].flatMap((t, i) => Object.assign(new Array<number>(R5_F).fill(0), { [R5.truck]: t, [R5.idle]: 24 - i * 2 })) }));
    await withOwn(past, { truckDays: truckDays.reverse() }, async () => {
      const l = letterOf(past.w, past.c, n)!;
      expect(l.sat.length).toBe(7);
      const t = await textOf(past);
      expect(t).toContain(PRO.reportSatMore(2));
      expect(t).toContain(PRO.reportNoFuel);
      expect(t).toContain("3.7 days");
      await letters(past, (root) => expect(has(root, "pro-sat").flatMap((e) => all(e)).filter((e) => e.localName === "tr").length).toBe(5));
    });
    await withOwn(past, { truckDays: [] }, async () => expect(await textOf(past)).toContain(PRO.reportNoSat));
  });

  it("rounds lost: the same loads the rival's own section counts, over the letter's days, and never a bid that couldn't have won", async () => {
    const n = newestLetter(past.w, past.c);
    const day = letterDay(past.c, n) - 1;
    const rivals = past.w.companies.filter((c) => c.role === "carrier" && c.id !== past.c.id).slice(0, 4).map((c) => c.id);
    const lost = (round: number, truck: number, load: number, winner: number) => bidRow({ round, truck, load, o: 0, d: 1, rate: 250, winRate: 240, winner });
    const v = [
      ...lost(1, 1, 11, rivals[0]!),
      ...lost(1, 2, 11, rivals[0]!), // the same load by a second truck
      ...lost(1, 2, 12, rivals[0]!),
      ...lost(2, 1, 13, rivals[1]!),
      ...lost(3, 1, 14, rivals[2]!),
      ...lost(3, 2, 15, rivals[3]!),
      // Its truck won another load at round 4, so this one it couldn't have hauled.
      ...bidRow({ round: 4, truck: 1, load: 16, result: 1, winRate: 250, winner: past.c.id }),
      ...lost(4, 1, 17, rivals[0]!),
      // Nobody took it.
      ...bidRow({ round: 5, truck: 1, load: 18 }),
    ];
    await withOwn(past, { bids: [{ day: day - 4, v: lost(9, 1, 99, rivals[0]!) }, { day, v }] }, async () => {
      const l = letterOf(past.w, past.c, n)!;
      expect([l.lost.rounds, l.lost.loads]).toEqual([3, 5]);
      expect(l.lost.to.map((t) => [t.winner, t.loads])).toEqual([[rivals[0], 2], [rivals[1], 1], [rivals[2], 1], [rivals[3], 1]].sort((a, b) => b[1]! - a[1]! || a[0]! - b[0]!));
      for (const t of l.lost.to) expect(t.loads).toBe(loadsLostTo({ bids: [{ day, v }] }, past.c.id, t.winner).lanes.reduce((s, x) => s + x.loads, 0));
      const t = await textOf(past);
      expect(t).toContain("In 3 rounds, other carriers won 5 loads you bid on and could have won.");
      expect(t).toContain(`${past.w.companies[rivals[0]! - 1]!.name} won 2, `);
      expect(t).toContain(" and others won 1.");
    });
    await withOwn(past, { bids: [] }, async () => expect(await textOf(past)).toContain(PRO.reportNoBids));
    await withOwn(past, { bids: [{ day, v: bidRow({ round: 5, truck: 1, load: 18 }) }] }, async () => expect(await textOf(past)).toContain(PRO.reportNoneLost));
  });

  it("a day that isn't on record is named, and the other days still count", async () => {
    const l = lettersNow(past.w, past.c).map((n) => letterOf(past.w, past.c, n)!).find((x) => x.missing.length)!;
    expect(l.missing).toEqual([past.gone]);
    expect(l.loads.n).toBe(ownOf(past).loads.filter((r) => r[R4.day]! >= l.from && r[R4.day]! < l.to).length);
    const cash = ownOf(past).cash;
    const newest = letterOf(past.w, past.c, newestLetter(past.w, past.c))!;
    const rows = Array.from({ length: cash.length / R6_F }, (_, i) => cash.slice(i * R6_F, (i + 1) * R6_F));
    await withOwn(past, { cash: rows.filter((r) => r[R6.day] !== newest.from + 1).flat() }, async () => expect(await textOf(past)).toContain(PRO.reportMissing(1, weekdayDate(newest.from + 1))));
    await withOwn(past, { cash: rows.filter((r) => r[R6.day] !== newest.to - 1).flat() }, async () => {
      const t = await textOf(past);
      expect(t).toContain(PRO.reportNoFlows);
      expect(t).not.toContain(PRO.reportEnd);
    });
  });
});

describe("more out than in while more is owed", () => {
  /** The newest letter's ends put at these figures. */
  const ends = (start: [number, number, number], end: [number, number, number]): number[] => {
    const l = letterOf(past.w, past.c, newestLetter(past.w, past.c))!;
    const cash = [...ownOf(past).cash];
    for (const [day, v] of [[l.from - 1, start], [l.to - 1, end]] as const) {
      const i = Array.from({ length: cash.length / R6_F }, (_, k) => k * R6_F).find((k) => cash[k + R6.day] === day)!;
      cash[i + R6.cash] = v[0];
      cash[i + R6.owedTo] = v[1];
      cash[i + R6.owedBy] = v[2];
    }
    return cash;
  };
  it("is said as Money's goal card says it: all of it, most of it, less what it owes, and nothing where it isn't", async () => {
    const n = newestLetter(past.w, past.c);
    const f = letterOf(past.w, past.c, n)!.flows!;
    const over = f.outFd - f.inFd;
    // The books' own in and out stay; the company is owed more or less at the end.
    const say = (up: number, by = 0) => withOwn(past, { cash: ends([50_000, 10_000, 0], [40_000, 10_000 + up, by]) }, () => letterOf(past.w, past.c, n)!);
    if (over > 0) {
      expect((await say(over + 10)).down).toEqual({ fd: over, part: "all" });
      expect((await say(Math.ceil(over * 0.6))).down).toEqual({ fd: over, part: "most" });
      expect((await say(Math.floor(over * 0.4))).down).toBeNull();
    } else expect((await say(5_000)).down).toBeNull();
    expect((await say(-500)).down).toBeNull();
    // 5,000 FD more owed to it, and 2,000 FD it came to owe.
    expect((await say(5_000, 2_000)).owed).toEqual({ upFd: 3_000, owes: true });
    await withOwn(past, { cash: ends([50_000, 10_000, 0], [40_000, 15_000, 2_000]) }, async () => expect(await textOf(past)).toContain(`${PRO.reportOwed(true)}up 3,000 FD`));
    // What it owed at the start and had paid by the end counts too.
    await withOwn(past, { cash: ends([50_000, 10_000, 2_000], [40_000, 15_000, 0]) }, async () => {
      expect(letterOf(past.w, past.c, n)!.owed).toEqual({ upFd: 7_000, owes: true });
      expect(await textOf(past)).toContain(`${PRO.reportOwed(true)}up 7,000 FD`);
    });
  });
  it("is never said of the fall in cash alone: a letter without the two figures has its rows and no such sentence", async () => {
    let fell = 0;
    for (const n of lettersNow(past.w, past.c)) {
      const l = letterOf(past.w, past.c, n)!;
      if (l.flows) continue;
      expect(l.down).toBeNull();
      if (l.cashStart !== null && l.cashEnd !== null && l.cashStart - l.cashEnd >= 0.5 && l.owed!.upFd > 0) fell++;
    }
    expect(fell).toBeGreaterThan(0);
    await letters(past, async (root) => {
      press(key(root, "pro.next")[0]!);
      await settle();
      for (const d of has(root, "pro-letterfold")) {
        (d as unknown as { open: boolean }).open = true;
        press(d, "toggle");
      }
      await settle();
      const t = has(root, "pro-letterfold").map((d) => d.textContent ?? "");
      expect(t.filter((s) => s.includes(PRO.reportFar(40)) && s.includes(PRO.reportStart) && s.includes(PRO.reportEnd) && s.includes(PRO.reportOwed(false))).length).toBeGreaterThan(3);
      expect(t.join(" ")).not.toMatch(/went down|what you're owed|Invoices take/);
    });
  });
  it("the company that stopped hauling on terms reads its costs beside what it is owed", async () => {
    const l = letterOf(quiet.w, quiet.c, newestLetter(quiet.w, quiet.c))!;
    expect(l.down).not.toBeNull();
    const t = await textOf(quiet);
    expect(t).toContain(PRO.reportDown(fdFull(l.down!.fd), fdFull(l.owed!.upFd), l.owed!.owes));
    expect(t).toContain(PRO.reportDownWhy[l.down!.part]);
    S.game = past.g as never;
  });
});

describe("what is due", () => {
  it("is Finance's own list for seven nights, one row for a kind and a day, and its sum", async () => {
    for (const x of [past, quiet]) {
      const a = moneyAhead(x.w, x.c)!;
      const d = dueNext(x.w, a);
      const t = today(x.w);
      const due = a.items.filter((i) => i.night < t + 7);
      expect(d.rows.reduce((s, r) => s + r.n, 0)).toBe(due.length);
      expect(due.length).toBeGreaterThan(2);
      expect(Math.abs(d.fd - due.reduce((s, i) => s + i.fd, 0))).toBeLessThanOrEqual(d.rows.length);
      expect(d.fd).toBe(d.rows.reduce((s, r) => s + r.fd, 0));
      expect(new Set(d.rows.map((r) => `${r.day}-${r.kind}`)).size).toBe(d.rows.length);
      const text = await textOf(x);
      for (const r of d.rows) expect(text).toContain(fdFull(r.fd));
    }
    S.game = past.g as never;
  });
  it("is in order of the day shown, and within a day in the walk's own", () => {
    for (const x of [past, quiet]) {
      const days = dueNext(x.w, moneyAhead(x.w, x.c)!).rows.map((r) => r.day);
      expect(days).toEqual([...days].sort((a, b) => a - b));
    }
    // An invoice due on a day is paid at the same midnight as the bills of the night before it.
    const a = moneyAhead(past.w, past.c)!;
    const t = today(past.w);
    const item = (kind: "invoice" | "bills" | "holding", day: number, night: number, fd: number) => ({ kind, day, night, fd });
    const d = dueNext(past.w, { ...a, items: [item("invoice", t + 2, t + 1, 900), item("bills", t + 1, t + 1, -400), item("holding", t + 1, t + 1, -50), item("invoice", t + 3, t + 2, 700)] });
    expect(d.rows.map((r) => [r.kind, r.day - t])).toEqual([["bills", 1], ["holding", 1], ["invoice", 2], ["invoice", 3]]);
  });
  it("near the launch it says where it stops, and never that nothing has a date", async () => {
    const { w } = past;
    const cfg = w.cfg;
    const t = today(w);
    const drawn: string[] = [];
    try {
      for (const ahead of [1, 2, 6, 7, 8]) {
        w.cfg = { ...cfg, token: { ...cfg.token, betaYears: (t + ahead) / cfg.time.daysPerSeason } };
        const a = moneyAhead(w, past.c)!;
        expect(a.launch).toBe(t + ahead);
        const text = await textOf(past);
        // The list covers nights t to t + 6, and the walk's last one is two days before the launch.
        expect(text.includes(PRO.reportLaunch(weekdayDate(t + ahead))), String(ahead)).toBe(ahead < 8);
        expect(text, String(ahead)).not.toContain(PRO.reportDueNone(7));
        drawn.push(text.includes(PRO.reportDueWhat) ? "rows" : "none");
      }
    } finally {
      w.cfg = cfg;
    }
    expect([drawn[0], drawn.at(-1)]).toEqual(["none", "rows"]);
    // With all seven nights walked and nothing in them, it may say so.
    expect(dueNext(w, { ...moneyAhead(w, past.c)!, items: [] })).toMatchObject({ rows: [], short: false });
  });
  it("says that a loan is in default, and where to look", async () => {
    expect(await textOf(past)).not.toContain(PRO.reportDefault);
    past.w.purchaseLoans.push({ id: past.w.purchaseLoans.length + 1, borrowerId: past.c.id, orderId: 0, truckId: past.w.trucksByCompany.get(past.c.id)![0]!.id, originalFd: 20_000, principalFd: 10_000, weeklyRate: 0.004, termWeeks: 104, stakeFd: 0, missed: 2, status: "defaulted" } as never);
    try {
      expect(await textOf(past)).toContain(PRO.reportDefault);
    } finally {
      past.w.purchaseLoans.pop();
    }
  });
  it("names the night the cash would be under zero, and has nothing to say for a company that stopped", async () => {
    const had = cashOf(past.w, past.c);
    const night = (): number | null => dueNext(past.w, moneyAhead(past.w, past.c)!).under;
    expect(night()).toBeNull();
    cashTo(past.w, past.c, 1);
    past.w.receivables.forEach((r) => void (r.payeeId === past.c.id && (r.dueDay += 60)));
    try {
      const u = night()!;
      expect(u).toBe(moneyAhead(past.w, past.c)!.nights.find((x) => x.fd < -0.5)!.night);
      expect(await textOf(past)).toContain(PRO.aheadUnder(weekdayDate(u)));
    } finally {
      past.w.receivables.forEach((r) => void (r.payeeId === past.c.id && (r.dueDay -= 60)));
      cashTo(past.w, past.c, had);
    }
    at(past, "winding");
    const t = await textOf(past);
    expect(t).toContain(PRO.aheadStopped);
    at(past, "calm");
  });
});

describe("the steps", () => {
  /** Orders sent while `f` runs. */
  const orders = async (x: FeesWorld, f: () => Promise<void>): Promise<number> => {
    const g = x.g as unknown as { act: (...a: unknown[]) => unknown };
    const own = Object.getOwnPropertyDescriptor(g, "act");
    let n = 0;
    const real = g.act.bind(x.g);
    g.act = (...a: unknown[]) => (n++, real(...a));
    try {
      await f();
    } finally {
      if (own) Object.defineProperty(g, "act", own);
      else delete (g as { act?: unknown }).act;
    }
    return n;
  };
  const moves = (x: FeesWorld) => {
    S.game = x.g as never;
    return reportMoves(x.w, x.c);
  };

  it("are three at most, and a fee that is due comes alone", () => {
    for (const x of [past, quiet]) expect(moves(x).length).toBeLessThanOrEqual(3);
    // With every truck standing nobody is told to keep hauling.
    expect(quiet.w.trucksByCompany.get(quiet.c.id)!.filter((t) => t.driverId > 0).every((t) => t.status === "idle")).toBe(true);
    for (const x of [quiet, idle]) for (const m of moves(x)) expect([PENDING.gapActionNext, NOW.gapAction]).not.toContain(m.action);
    expect(moves(past).map((m) => m.key)).toContain("goal");
    // Four more trucks with their drivers, all idle for two days, for as long as this takes: three steps still.
    const { w, c } = idle;
    const own = w.trucksByCompany.get(c.id)!;
    const like = own.find((t) => t.driverId > 0)!;
    const more = [1, 2, 3, 4].map((k) => ({ ...like, id: w.trucks.length + k, status: "idle" as const, idleSinceT: w.t - 2 * DAY }));
    w.trucks.push(...more);
    own.push(...more);
    const steps = moves(idle);
    expect(new Set([...wallTrucks(), ...stuckTrucks()].map((t) => t.id)).size).toBeGreaterThan(3);
    own.splice(own.length - more.length);
    w.trucks.splice(w.trucks.length - more.length);
    expect(steps.length).toBe(3);
    at(past, "stopped");
    const m = moves(past);
    expect(m.map((y) => y.key)).toEqual(["feeDue"]);
    at(past, "calm");
  });

  it("a fee coming that the cash doesn't cover is the band's own words, the nearer one first", () => {
    const had = cashOf(quiet.w, quiet.c);
    S.game = quiet.g as never;
    at(quiet, "dueSoon");
    cashTo(quiet.w, quiet.c, 10);
    const v = feeView(quiet.w, quiet.c)!;
    const m = moves(quiet);
    const i = m.findIndex((y) => y.key === "fee");
    expect(v.state).toBe("dueSoon");
    expect(i).toBeGreaterThanOrEqual(0);
    expect(m[i]!.action).toBe(noticeWords(v, quiet.c.name).head);
    for (const y of m.slice(0, i)) expect(y.key).not.toMatch(/^truck:|goal/);
    cashTo(quiet.w, quiet.c, had);
    expect(moves(quiet).some((y) => y.key === "fee")).toBe(false);
    at(quiet, "calm");
    S.game = past.g as never;
  });

  it("trucks that stand come the longest idle first, and before a fee that is still some days off", () => {
    const { w, c } = idle;
    S.game = idle.g as never;
    const own = w.trucksByCompany.get(c.id)!;
    const like = own.find((t) => t.driverId > 0)!;
    const more = [1, 2].map((k) => ({ ...like, id: w.trucks.length + k, status: "idle" as const, idleSinceT: like.idleSinceT - k * DAY, noLoadSinceT: w.t - (5 + k) * DAY }));
    w.trucks.push(...(more as never[]));
    own.push(...(more as never[]));
    const had = cashOf(w, c);
    at(idle, "coming");
    try {
      const m = moves(idle).filter((y) => y.key.startsWith("truck:"));
      const hours = m.map((y) => idleHours(w.trucks[Number(y.key.slice(6)) - 1]!));
      expect(new Set(hours).size).toBe(3);
      expect(hours).toEqual([...hours].sort((a, b) => b - a));
      own.splice(own.length - 1);
      w.trucks.splice(w.trucks.length - 1);
      cashTo(w, c, 10);
      expect(feeView(w, c)!.state).toBe("coming");
      expect(moves(idle).map((y) => y.key.replace(/\d+/, ""))).toEqual(["truck:", "truck:", "fee"]);
    } finally {
      cashTo(w, c, had);
      at(idle, "calm");
      while (more.includes(own.at(-1) as never)) own.pop();
      while (more.includes(w.trucks.at(-1) as never)) w.trucks.pop();
      S.game = past.g as never;
    }
  });
  it("a truck it can buy now is said with Money's own warning while the card has it, and without it once there is cash enough", async () => {
    const { w, c } = past;
    const had = cashOf(w, c);
    const g = nextGoal(w, c, null).goal!;
    const hold = w.cfg.guide.gapCushionWeeks * cushion(w, c).avgWeeklyFd;
    const needs = g.ofFd - (g.need?.depositFd ?? 0);
    expect([g.kind, hold > 1_000]).toEqual(["truck", true]);
    const card = (): Promise<string> =>
      withMiniDom(async (root) => {
        S.game = past.g as never;
        draw(root, h(NextTruck, null));
        await settle();
        return root.textContent ?? "";
      });
    try {
      cashTo(w, c, Math.ceil(needs) + 400);
      const thin = moves(past).find((m) => m.key === "goal")!;
      expect(thin.action).toBe("You have enough for your next truck.");
      expect(thin.reason).toMatch(/^You can buy it now, but that leaves you with 40\d FD\. I'd keep [\d,]+ FD on hand, which is \d+ weeks of running costs\.$/);
      expect(await card()).toContain(thin.reason);
      cashTo(w, c, Math.ceil(needs + hold) + 10);
      const fine = moves(past).find((m) => m.key === "goal")!;
      expect([fine.action, fine.reason, fine.button]).toEqual([thin.action, PRO.reportReadyWhy, thin.button]);
      expect(await card()).not.toContain("leaves you with");
    } finally {
      cashTo(w, c, had);
    }
  });
  it("cash on its way under zero is Money's own warning", () => {
    const had = cashOf(quiet.w, quiet.c);
    let seen = 0;
    for (const fd of [8_000, 4_000, 2_000, 1_000, 500, 100]) {
      cashTo(quiet.w, quiet.c, fd);
      const dip = cashDipAhead(quiet.w, quiet.c);
      const all3 = moves(quiet);
      const m = all3.find((y) => y.key === "dip");
      if (!dip) expect(m).toBeUndefined();
      else if (!all3.some((y) => y.key === "danger")) {
        seen++;
        expect(m!.action).toBe(PENDING.net30Warn(dateLabel(dip.day), fdFull(dip.lowFd), dateLabel(dip.landsDay)));
      }
    }
    cashTo(quiet.w, quiet.c, had);
    expect(seen).toBeGreaterThan(0);
    S.game = past.g as never;
  });

  it("a truck that stands has the idle card's own reason, the longest idle first, and no load is named", () => {
    const x = idle;
    S.game = x.g as never;
    const t = x.w.trucksByCompany.get(x.c.id)!.find((q) => q.driverId)!;
    expect(idleHours(t)).toBeGreaterThan(24);
    expect([...wallTrucks(), ...stuckTrucks()].map((q) => q.id)).toContain(t.id);
    const m = moves(x).find((y) => y.key === `truck:${t.id}`)!;
    expect([satTitle(t), idleTitle(t), wallLine(t)]).toContain(m.action);
    expect(m.reason).toBe(sitFigure(x.w, t) ?? "");
    // The letter has the days it stood and a day's idle fuel for each.
    const l = letterOf(x.w, x.c, newestLetter(x.w, x.c))!;
    expect(l.sat[0]!.fuelFd).toBeGreaterThan(0);
    // With its driver gone the truck still has its days, and no fuel burned.
    const driver = t.driverId;
    t.driverId = 0;
    const without = letterOf(x.w, x.c, newestLetter(x.w, x.c))!;
    t.driverId = driver;
    expect(without.sat.find((s) => s.truck === t.id)).toEqual({ ...l.sat.find((s) => s.truck === t.id)!, fuelFd: null });
    S.game = past.g as never;
  });
  it("with a dispatcher on, the reason is the one the idle card gives", () => {
    const x = pastWorld(7_449, 24);
    S.game = x.g as never;
    stand(x, "paid");
    const stood = () => [...wallTrucks(), ...stuckTrucks()].find((t) => idleHours(t) >= 24);
    for (let hour = 0; hour < 24 * 40 && !stood(); hour++) x.g.stepHour();
    const t = stood()!;
    const why = sitFigure(x.w, t)!;
    expect(why.length).toBeGreaterThan(20);
    // The step is the title's first sentence; the rest of the title and the reason stand under it, each word kept.
    const title = (): string => (satTruck(t) ? satTitle(t) : wallTrucks().includes(t) ? wallLine(t) : idleTitle(t));
    const step = () => moves(x).find((y) => y.key === `truck:${t.id}`)!;
    expect(`${step().action} ${step().reason}`).toBe(`${title()} ${why}`);
    // With a title of several sentences, at a city whose name has a full stop in it.
    const was = { place: t.place, idleSinceT: t.idleSinceT };
    Object.assign(t, { place: x.w.net.places.findIndex((p) => p.name === "St. Louis"), idleSinceT: x.w.t - 60 });
    try {
      const head = `Truck ${truckNo(t.id)} is idle at St. Louis.`;
      expect(title()).toMatch(/^Truck \d+ is idle at St\. Louis\. \S.*\.$/);
      expect(step().action).toBe(head);
      expect(`${head} ${step().reason}`.startsWith(title())).toBe(true);
    } finally {
      Object.assign(t, was);
    }
    S.game = past.g as never;
  }, 120_000);
  it("a truck that has only just come free is empty there, and its button opens Loads for it", () => {
    const y = fresh.w.trucksByCompany.get(fresh.c.id)![0]!;
    S.game = fresh.g as never;
    expect(idleHours(y)).toBeLessThan(24);
    const m = moves(fresh).find((q) => q.key === `truck:${y.id}`);
    expect(m).toMatchObject({ action: PRO.reportEmpty(truckNo(y.id), placeWithState(fresh.w, y.place)), reason: PRO.reportEmptyWhy });
    m!.go();
    expect([S.tab, S.selTruck]).toEqual(["loads", y.id]);
    S.game = past.g as never;
  });

  it("every button opens an open screen with the way back to the letter, and sends no order", async () => {
    let pressed = 0;
    for (const x of [past, quiet])
      for (const s of ["calm", "dueSoon", "stopped"] as const) {
        S.game = x.g as never;
        at(x, s);
        const n = moves(x).length;
        for (let i = 0; i < n; i++) {
          const sent = await orders(x, () =>
            letters(x, async (root) => {
              const b = key(root, "pro.reportMove")[i]!;
              press(b);
              await settle();
              draw(root, h(RackBody, null));
              await settle();
              pressed++;
              expect(has(root, "pro-report")).toEqual([]);
              const backs = all(root).filter((e) => e.getAttribute("data-help") === "back.back");
              expect(backs.length, `${s} ${i}`).toBe(1);
              if (reportAside()) expect(backs[0]!.getAttribute("data-help-arg")).toBe(PRO.reportTitle);
              press(backs[0]!);
              await settle();
              expect(reportOpen(), `${s} ${i}`).toBe(true);
              closeReport();
              expect(S.tab).toBe("more");
            }),
          );
          expect(sent).toBe(0);
          shut();
          S.game = x.g as never;
        }
        at(x, "calm");
      }
    expect(pressed).toBeGreaterThan(4);
    S.game = past.g as never;
  }, 120_000);

  it("a step lands on the first of its cards the screen has, and again at rest unless the player has gone on", () => {
    const there = new Map([["tired", "a tired card"], ["truck", "a truck card"]]);
    const landed: unknown[] = [];
    const heard = new Map<string, () => void>();
    let rest = (): void => undefined;
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => (f(), 0));
    vi.stubGlobal("setTimeout", (f: () => void) => void (rest = f));
    vi.stubGlobal("document", { querySelector: (s: string) => there.get(s) ?? null, addEventListener: (k: string, f: () => void) => void heard.set(k, f), removeEventListener: () => undefined });
    try {
      S.tab = "fleet";
      const go = () => toCard(["wall", "idle", "tired", "truck"], (el) => void landed.push(el));
      go();
      expect(landed).toEqual(["a tired card"]);
      rest();
      expect(landed.length).toBe(2);
      there.set("wall", "the wall");
      go();
      expect(landed[2]).toBe("the wall");
      heard.get("wheel")!();
      rest();
      expect(landed.length).toBe(3);
      go();
      S.tab = "money";
      rest();
      expect(landed.length).toBe(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("another tab ends the way back", () => {
    S.tab = "more";
    openReport();
    leaveReport(() => setTab("finance"));
    expect(reportAside()).toBe(true);
    setTab("fleet");
    expect(reportAside()).toBe(false);
    setTab("finance");
    expect(reportAside()).toBe(false);
  });

  it("the Dealer's kept search has a line while trucks match it, and its button opens the Dealer", async () => {
    keepSearch(past.w, past.c, { tier: null, trailer: null, price: 1e9, miles: null });
    const truck = past.w.trucks.find((t) => t.companyId > 0 && t.companyId !== past.c.id)!;
    past.w.listings.push({ id: past.w.listings.length + 1, truckId: truck.id, sellerId: truck.companyId, formerOwnerId: 0, status: "open", askFd: 30_000, floorFd: 20_000, stepFd: 1_000, listedDay: today(past.w) } as never);
    try {
      const n = lotMatches(past.w, past.c, { tier: null, trailer: null, price: 1e9, miles: null }).length;
      expect(n).toBeGreaterThan(0);
      await letters(past, async (root) => {
        expect(root.textContent).toContain(PRO.reportLot(n));
        press(key(root, "pro.reportMove").at(-1)!);
        await settle();
        expect(S.tab).toBe("market");
      });
    } finally {
      past.w.listings.pop();
      keepSearch(past.w, past.c, { tier: null, trailer: null, price: null, miles: null });
    }
    shut();
    await letters(past, (root) => expect(root.textContent).not.toMatch(/match(es)? your search/));
  });
});

describe("what came in, what went out and everything else", () => {
  /** Where each posting of a company's own cash lands while `f` runs: how far each of the three moved, by what it was for. */
  function lands({ w, c }: FeesWorld, f: () => void): { ref: string; to: string; fd: number; inFd: number; outFd: number }[] {
    const led = w.ledger as unknown as { post: (...a: unknown[]) => unknown };
    const real = led.post;
    const acct = companyAccount(c.id);
    const seen: ReturnType<typeof lands> = [];
    // Half a minute on, past the day's own mark when the day has just begun.
    const at = () => atTime(w, w.t + 0.5, () => flowsBetween(w, c, c.createdDay, 1e6) ?? { inFd: 0, outFd: 0 });
    led.post = function (this: unknown, ...a: unknown[]) {
      const [, from, to, fd, ref] = a as [number, string, string, number, string];
      if (from !== acct && to !== acct) return real.apply(w.ledger, a);
      const was = at();
      const r = real.apply(w.ledger, a);
      const now = at();
      seen.push({ ref: String(ref), to, fd, inFd: now.inFd - was.inFd, outFd: now.outFd - was.outFd });
      return r;
    };
    try {
      f();
    } finally {
      led.post = real;
    }
    return seen;
  }
  const near = (x: number, fd: number): boolean => Math.abs(x - fd) < 0.01;
  it("bill by bill: what the three sheets name is where the count has it", async () => {
    const q = await quietWorld(7_471);
    const buyer: FeesWorld = { ...q, c: q.buyer };
    const act = (to: string, fd: number, ref: string) => q.w.ledger.post(q.w.t, companyAccount(q.c.id), to, fd, ref);
    const week = (x: FeesWorld) => lands(x, () => { for (let h = 0; h < 24 * 7; h++) x.g.stepHour(); });
    // A week of each side: the lessor's rent comes in, the renter's goes out, and a truck is on a loan.
    const [a, b] = [week(q), week(buyer)];
    type Place = "out" | "else";
    const all3 = (ps: typeof a, what: RegExp, place: Place): void => {
      const some = ps.filter((p) => what.test(`${p.ref} ${p.to}`));
      expect(some.length, String(what)).toBeGreaterThan(0);
      for (const p of some) expect([near(p.inFd, 0), near(p.outFd, place === "out" ? p.fd : 0)], `${p.ref} ${p.to}`).toEqual([true, true]);
    };
    all3(a, /^lease:week:/, "else");
    all3(b, /^lease:week:/, "else");
    for (const ps of [a, b]) all3(ps, / sink:holding_cost$/, "out");
    for (const to of [/ sink:loan_principal$/, / sink:loan_interest$/, / sink:fuel_tax$/, / sink:idle_fuel$/]) all3([...a, ...b], to, "out");
    all3(a, /^reserve:/, "else");
    all3(b, /^insurance:\d+ sink:insurance$/, "out");
    // The page's own rules open no players' pool, so its premium and the payments of a loan on a truck the company owned
    // already are posted here as the engine posts them (insurance.ts, finance.ts).
    const posted = lands(q, () => {
      act("co:pool:insurance", 100, `pool:insurance:premium:${q.c.id}`);
      act("co:pool:equipment_finance", 100, "payment:1");
      act("co:pool:equipment_finance", 100, "repay:1");
      act("sink:factoring_fee", 100, "load:1");
    });
    expect(posted.map((p) => [Math.round(p.inFd), Math.round(p.outFd)])).toEqual([[0, 0], [0, 100], [0, 100], [-100, 0]]);
    // The brokerage's money moves, and the fee on moving it comes off what came in.
    cashTo(q.w, q.c, 600_000);
    if (q.w.ladder) q.w.ladder.brokerage = today(q.w);
    const made = lands(q, () => expect(q.g.act({ type: "form_brokerage", name: "Mesa Logistics", capitalFd: 100_000 }, "carrier").ok).toBe(true));
    expect(made.map((p) => [p.to.startsWith("co:"), p.fd, Math.round(p.inFd), Math.round(p.outFd)])).toEqual([[false, 3_000, -3_000, 0], [true, 100_000, 0, 0]]);
    S.game = past.g as never;
  }, 240_000);
  it("the sheets and the help lines name each of those under the one it is in", () => {
    const [into, out, rest] = ["pro.reportIn", "pro.reportOut", "pro.reportElse"].map((k) => PRO_EXPLAIN[k]!.how as string);
    for (const s of ["Rent between companies for a truck", "your brokerage", "insurance from the players' pool", "your weekly fee", "your Reserve"]) expect(rest).toContain(s);
    const not = (s: string): string => s.slice(s.indexOf("Not in it:"));
    for (const s of ["rent another company pays you for a truck", "your brokerage"]) expect(not(into!)).toContain(s);
    for (const s of ["rent you pay another company for a truck", "insurance from the players' pool", "your brokerage", "the weekly fee"]) expect(not(out!)).toContain(s);
    for (const s of ["the weekly holding cost", "every loan payment"]) expect(out!.slice(0, out!.indexOf("Not in it:"))).toContain(s);
    for (const k of ["pro.reportIn", "pro.reportOut"]) {
      expect(String((HELP_PRO as Record<string, unknown>)[k])).toMatch(/^What /);
      expect(PRO_EXPLAIN[k]!.what).toMatch(/^What /);
    }
  });
  it("the first letter says what its two figures leave out, and no other letter does", async () => {
    const first = feesWorld(PRO_ON, 6_469, 24 * 5, "fleet");
    first.c.firstHandBidDay = 0;
    stand(first, "paid");
    expect(newestLetter(first.w, first.c)).toBe(1);
    const t = await textOf(first);
    expect(t).toContain(PRO.reportIn);
    expect(t).toContain(PRO.reportFirstMoney);
    // Without the two figures there is nothing to say of them.
    await withOwn(first, { cash: ownOf(first).cash.filter((_, i, v) => v[i - (i % R6_F) + R6.day] !== letterDay(first.c, 1) - 1) }, async () => {
      const u = await textOf(first);
      expect(u).toContain(PRO.reportNoFlows);
      expect(u).not.toContain(PRO.reportFirstMoney);
    });
    for (const x of [past, quiet]) expect(await textOf(x)).not.toContain(PRO.reportFirstMoney);
    S.game = past.g as never;
  });
});

describe("the edges", () => {
  it("a letter has its two figures while its first day is one of the last forty, and is listed while it is one of the last ninety", () => {
    const now = past.w.t;
    const [flows, list] = [new Set<number>(), new Set<number>()];
    // Four days in a row, so each edge is met to the day.
    for (let k = 0; k < 4; k++)
      atTime(past.w, now + k * DAY, () => {
        const t = today(past.w);
        const ns = lettersNow(past.w, past.c);
        for (const n of ns) {
          const l = letterOf(past.w, past.c, n)!;
          expect(l.far, `${k} ${n}`).toBe(l.from < t - 39);
          flows.add(t - l.from);
        }
        const oldest = letterDay(past.c, ns.at(-1)!) - 4;
        expect(t - oldest).toBeLessThanOrEqual(90);
        expect(t - oldest).toBeGreaterThan(86);
        list.add(t - oldest);
      });
    expect([flows.has(39), flows.has(40), list.has(90)]).toEqual([true, true, true]);
  });
  it("when only the night before its days isn't on record, a letter says that and not that a part of them is missing", async () => {
    const l = letterOf(past.w, past.c, newestLetter(past.w, past.c))!;
    const cash = ownOf(past).cash.filter((_, i, v) => v[i - (i % R6_F) + R6.day] !== l.from - 1);
    await withOwn(past, { cash }, async () => {
      const t = await textOf(past);
      expect(t).toContain("I can't say what came in and went out, because the night before these days isn't on record.");
      expect(t).not.toContain(PRO.reportNoFlows);
      expect(t).toContain(PRO.reportEnd);
    });
  });
  it("rounds of two days are two rounds, whatever their numbers", async () => {
    const day = letterDay(past.c, newestLetter(past.w, past.c)) - 1;
    const rival = past.w.companies.find((c) => c.role === "carrier" && c.id !== past.c.id)!.id;
    const lost = (load: number) => bidRow({ round: 3, truck: 1, load, o: 0, d: 1, rate: 250, winRate: 240, winner: rival });
    await withOwn(past, { bids: [{ day: day - 1, v: lost(21) }, { day, v: lost(22) }] }, async () => expect(await textOf(past)).toContain(PRO.reportLostAt(2, 2)));
  });
  it("one load lost to another carrier takes the light line away", async () => {
    const good = lettersNow(past.w, past.c).slice(1).find((n) => letterOf(past.w, past.c, n)!.good)!;
    const rival = past.w.companies.find((c) => c.role === "carrier" && c.id !== past.c.id)!.id;
    const v = bidRow({ round: 3, truck: 1, load: 21, o: 0, d: 1, rate: 250, winRate: 240, winner: rival });
    await withOwn(past, { bids: [{ day: letterDay(past.c, good) - 1, v }] }, () => expect([letterOf(past.w, past.c, good)!.lost.loads, letterOf(past.w, past.c, good)!.good]).toEqual([1, false]));
  });
  it("a losing load is red, a load's Paid has its dock time in it, and a losing letter's row says loss", async () => {
    const n = newestLetter(past.w, past.c);
    const load = (i: number, day: number, profit: number, detention = 0) => loadRow({ day, truck: 1, load: i, o: 0, d: 1, loadedMi: 500, gross: 1_000, detention, fuel: 1_000 + detention - profit, profit, recv: -1 });
    const day = letterDay(past.c, n) - 2;
    await withOwn(past, { loads: [load(1, day, 500, 120), load(2, day, -300), load(3, day - 4, -300), load(4, day - 8, 250)] }, () =>
      letters(past, (root) => {
        const figs = (k: string): MiniEl[] => all(has(root, "pro-letter")[0]!).filter((e) => e.getAttribute("data-explain") === k);
        const red = (e: MiniEl): boolean => has(e, "bad").length > 0;
        expect(figs("pro.reportPaid").map((e) => e.textContent)).toEqual(["1,120 FD", "1,000 FD", "2,120 FD"]);
        expect(figs("pro.reportProfit").map((e) => [e.textContent, red(e)])).toEqual([["500 FD", false], ["−300 FD", true], ["200 FD", false]]);
        const rows = has(root, "pro-letterfold").map((d) => d.textContent ?? "");
        expect(rows[0]).toContain("1 load, 300 FD loss");
        expect(rows[1]).toContain("1 load, 250 FD profit");
        expect(rows[2]).toContain("no loads delivered");
      }),
    );
  });
});

describe("the door and its dot", () => {
  const door = (x: FeesWorld): Promise<{ text: string; dot: number; row: number }> =>
    withMiniDom(async (root) => {
      S.game = x.g as never;
      S.tab = "more";
      draw(root, h(ReportDoor, null));
      await settle();
      return { text: root.textContent ?? "", dot: has(root, "pro-dot").length, row: has(root, "pro-row").length };
    });
  it("has the newest letter's day, and a dot until that letter is opened; by company, in storage alone", async () => {
    localStorage.removeItem("lanes.proreport.v1");
    const x = idle;
    const n = newestLetter(x.w, x.c);
    expect([n, letterWaits(x.w, x.c)]).toEqual([1, true]);
    expect(await door(x)).toMatchObject({ dot: 1, row: 0 });
    expect((await door(x)).text).toContain(PRO.reportDoor(weekdayDate(letterDay(x.c, n))));
    // Another company's letter, opened, is its own.
    letterRead(x.w, x.w.companies.find((c) => c.role === "carrier" && c.id !== x.c.id)!, 999);
    expect(letterWaits(x.w, x.c)).toBe(true);
    await letters(x, () => undefined);
    shut();
    expect((await door(x)).dot).toBe(0);
    expect(Object.values(JSON.parse(localStorage.getItem("lanes.proreport.v1")!) as object)).toContain(n);
    // The next letter brings it back.
    atTime(x.w, (letterDay(x.c, n + 1) * 24 + 6) * 60, () => expect(letterWaits(x.w, x.c)).toBe(true));
    S.game = past.g as never;
  });
  it("reads nothing off the record", async () => {
    const r = recorderOf(past.w)!;
    const real = r.own;
    let reads = 0;
    Object.defineProperty(r, "own", { configurable: true, enumerable: true, get: () => (reads++, real) });
    try {
      for (const s of ["paid", "lapsed"] as const) {
        stand(past, s);
        await door(past);
      }
      expect(reads).toBe(0);
    } finally {
      Object.defineProperty(r, "own", { configurable: true, enumerable: true, writable: true, value: real });
    }
  });
  it("without Pro it is one locked row, there is no dot, and the letter can't be opened", async () => {
    for (const s of ["lapsed", "never", "handOff"] as const) {
      stand(past, s);
      const d = await door(past);
      expect([d.dot, d.row]).toEqual([0, 1]);
      expect(d.text).toContain(PRO.lockedReport);
      openReport();
      expect([reportOpen(), S.tab]).toEqual([false, "more"]);
    }
    setSwitch(past.w, false);
    expect(await door(past)).toEqual({ text: "", dot: 0, row: 0 });
    openReport();
    expect(reportOpen()).toBe(false);
    setSwitch(past.w, true);
  });
  it("leaves More's other dots as they are", () =>
    withMiniDom(async (root) => {
      paperCanvas();
      S.tab = "more";
      const others = async (): Promise<string[]> => {
        draw(root, null as never);
        draw(root, h(More, null));
        await settle();
        return has(root, "otdot").filter((e) => !has(root, "pro-dot").includes(e)).map((e) => e.getAttribute("aria-label") ?? "");
      };
      localStorage.removeItem("lanes.proreport.v1");
      const a = await others();
      letterRead(past.w, past.c, 999);
      expect(await others()).toEqual(a);
      setSwitch(past.w, false);
      expect(await others()).toEqual(a);
      setSwitch(past.w, true);
    }));
  it("from the Pro page's row the way back is the Pro page, whose own goes to where that was opened from", async () =>
    withMiniDom(async (root) => {
      paperCanvas();
      (document as unknown as { body: MiniEl }).body = root;
      S.tab = "finance";
      openPro();
      draw(root, h(RackBody, null));
      await settle();
      const b = key(root, "pro.reportDoor");
      expect(b.length).toBe(1);
      press(b[0]!);
      await settle();
      expect([reportOpen(), proPageOpen()]).toEqual([true, false]);
      // Drawn once more, so the Back's own effect has run.
      draw(root, h(RackBody, null));
      await settle();
      press(key(root, "back.back")[0]!);
      await settle();
      expect([reportOpen(), proPageOpen()]).toEqual([false, true]);
      draw(root, h(RackBody, null));
      await settle();
      press(key(root, "back.back")[0]!);
      await settle();
      expect(S.tab).toBe("finance");
      draw(root, null as never);
    }));
});

describe("with the brokerage in view", () => {
  it("the letter is the carrier's, it says so, and it has no steps", async () => {
    past.g.inView = "brokerage" as never;
    try {
      await letters(past, (root) => {
        expect(root.textContent).toContain(PRO.figuresOf(past.c.name));
        expect(root.textContent).toContain(PRO.reportMovesCarrier(past.c.name));
        expect(key(root, "pro.reportMove")).toEqual([]);
        const l = letterOf(past.w, past.c, newestLetter(past.w, past.c))!;
        expect(root.textContent).toContain(fdFull(l.cashEnd!));
      });
    } finally {
      past.g.inView = "carrier" as never;
      shut();
    }
  });
});

describe("the letter is always the same letter, and changes nothing", () => {
  it("a copy of the world says the same, at a laptop's width and a phone's", async () => {
    const here = await textOf(past);
    const real = past.w;
    expect(await textOf(past, 375)).toBe(here);
    // As a reload has it: the world and what the page keeps beside it, written out and read back.
    const { w, extras } = decodeWorld(encodeWorld(real, localExtras(real)), { cfg: real.cfg, net: real.net, feeds: real.feeds });
    restoreCutExtras(w, extras as never);
    const c = w.companies[past.c.id - 1]!;
    const list = lettersNow(real, past.c);
    expect(list.length).toBeGreaterThan(15);
    expect(lettersNow(w, c)).toEqual(list);
    for (const n of list) expect(letterOf(w, c, n)).toEqual(letterOf(real, past.c, n));
    expect(dueNext(w, moneyAhead(w, c)!)).toEqual(dueNext(real, moneyAhead(real, past.c)!));
  });
  it("reads no clock and no chance, and writes nothing but the mark", async () => {
    const real = { now: Date.now, random: Math.random };
    let n = 0;
    const set = new Set<string>();
    const store = localStorage.setItem.bind(localStorage);
    await letters(past, async (root) => {
      localStorage.setItem = (k: string, v: string) => (set.add(k), store(k, v));
      Date.now = () => (n++, real.now());
      Math.random = () => (n++, real.random());
      try {
        for (const i of lettersNow(past.w, past.c)) letterOf(past.w, past.c, i);
        reportMoves(past.w, past.c);
        letterRead(past.w, past.c, 1_000);
      } finally {
        Object.assign(Date, { now: real.now });
        Object.assign(Math, { random: real.random });
        localStorage.setItem = store;
      }
      expect(root.textContent).toBeTruthy();
    });
    expect(n).toBe(0);
    expect([...set].filter((k) => k !== "lanes.proreport.v1")).toEqual([]);
  });
});

describe("its words", () => {
  const figures = ["pro.reportCash", "pro.reportIn", "pro.reportOut", "pro.reportElse", "pro.reportOwed", "pro.reportPaid", "pro.reportProfit", "pro.reportRate", "pro.reportIdle", "pro.reportFuel", "pro.reportDue"];
  it("every figure has a sheet and a help line", async () => {
    expect(Object.keys(PRO_EXPLAIN).filter((k) => k.startsWith("pro.report")).sort()).toEqual([...figures].sort());
    for (const k of figures) {
      expect(PRO_EXPLAIN[k], k).toBeTruthy();
      expect(k in HELP_PRO, k).toBe(true);
    }
    await letters(past, (root) => {
      const figs = all(root).filter((e) => e.getAttribute("data-explain") && has(root, "pro-report").some((p) => all(p).includes(e)));
      expect(figs.length).toBeGreaterThan(8);
      for (const f of figs) expect(PRO_EXPLAIN[f.getAttribute("data-explain")!], f.getAttribute("data-explain")!).toBeTruthy();
    });
  });
  it("a light line stands only in a letter with no loss, no truck that stood, no load lost and no cash down", () => {
    let good = 0;
    for (const x of [past, quiet])
      for (const n of lettersNow(x.w, x.c)) {
        const l = letterOf(x.w, x.c, n)!;
        const rows = ownOf(x).loads.filter((r) => r[R4.day]! >= l.from && r[R4.day]! < l.to);
        const bad = l.missing.length > 0 || rows.length < 2 || rows.some((r) => r[R4.profit]! <= 0) || l.sat.length > 0 || l.lost.loads > 0 || l.cashStart === null || l.cashEnd! < l.cashStart || (l.flows !== null && l.flows.inFd < l.flows.outFd);
        expect(l.good, `${n}`).toBe(!bad);
        if (l.good) good++;
      }
    expect(good).toBeGreaterThan(0);
  });
  it("the newest letter, which has bills in it, never has the light line, and an older good one does", async () => {
    const good = lettersNow(past.w, past.c).slice(1, 11).find((n) => letterOf(past.w, past.c, n)!.good)!;
    await letters(past, async (root) => {
      expect(has(root, "pro-letter")[0]!.textContent).not.toContain(PRO.reportLight);
      const d = has(root, "pro-letterfold")[lettersNow(past.w, past.c).slice(1).indexOf(good)]!;
      (d as unknown as { open: boolean }).open = true;
      press(d, "toggle");
      await settle();
      expect(d.textContent).toContain(PRO.reportLight);
    });
    // The same good letter on the morning it came, when it was the newest.
    const now = past.w.t;
    past.w.t = letterDay(past.c, good) * DAY + 7 * 60;
    try {
      expect([newestLetter(past.w, past.c), letterOf(past.w, past.c, good)!.good]).toEqual([good, true]);
      await letters(past, (root) => expect(has(root, "pro-letter")[0]!.textContent).not.toContain(PRO.reportLight));
    } finally {
      past.w.t = now;
    }
    // One load at a loss in those days, and the line is gone.
    const loss = loadRow({ day: letterDay(past.c, good) - 1, truck: 1, load: 999_999, o: 0, d: 1, loadedMi: 500, gross: 1_000, fuel: 1_300, profit: -300, recv: -1 });
    await withOwn(past, { loads: [...ownOf(past).loads, loss] }, async () => expect(letterOf(past.w, past.c, good)!.good).toBe(false));
  });
  it("a losing load is shown with its loss and no light line", async () => {
    const n = newestLetter(past.w, past.c);
    const day = letterDay(past.c, n) - 2;
    const load = (i: number, profit: number) => loadRow({ day, truck: 1, load: i, o: 0, d: 1, loadedMi: 500, gross: 1_000, fuel: 1_000 - profit, profit, recv: -1 });
    await withOwn(past, { loads: [load(1, 500), load(2, -300)] }, async () => {
      const l = letterOf(past.w, past.c, n)!;
      expect([l.loads.best!.load, l.loads.worst!.load, l.good]).toEqual([1, 2, false]);
      expect(await textOf(past)).toContain("−300 FD");
    });
  });
  it("her words in the newest letter stay near 120, the figures, names, headings and steps aside", async () => {
    for (const x of [past, quiet]) {
      const words = await letters(x, (root) =>
        has(root, "pro-letter")
          .flatMap((e) => all(e))
          .filter((e) => e.localName === "p")
          .map((e) => e.textContent ?? "")
          .join(" ")
          .split(/\s+/)
          .filter((t) => /[a-z]/i.test(t) && t !== "FD").length,
      );
      expect(words).toBeLessThanOrEqual(135);
      shut();
    }
    S.game = past.g as never;
  });
  it("never says fold, never names a driver, and every line is 140 characters at most", async () => {
    const t = `${await textOf(past)} ${await textOf(quiet)}`;
    expect(t).not.toMatch(/\bfold\b/i);
    for (const x of [past, quiet]) for (const s of x.w.staff) if (s.companyId === x.c.id && s.name) expect(t).not.toContain(s.name);
    for (const [k, v] of Object.entries(PRO)) if (k.startsWith("report") && typeof v === "string") expect(v.length, k).toBeLessThanOrEqual(140);
    expect(PRO_PARTS.find((p) => p.id === "report")).toMatchObject({ ready: true });
    S.game = past.g as never;
  });
});

import "./seed.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { hubs } from "@lanes/data";
import { applyAction, askOf, companyAccount, creditDispatch, formCompany, payFloor, poolOf, type Company, type Staff, type Truck } from "@lanes/engine";

/** Every reader of the record counted as the page calls it. */
const calls = vi.hoisted(() => ({ n: {} as Record<string, number> }));
vi.mock("../src/pro/readers.js", async (original) => {
  const m = await original<Record<string, unknown>>();
  return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, typeof v === "function" ? (...a: unknown[]) => ((calls.n[k] = (calls.n[k] ?? 0) + 1), (v as (...x: unknown[]) => unknown)(...a)) : v]));
});

import { PENDING_EXPLAIN } from "../src/copy-pending.js";
import { PRO } from "../src/copy-pro.js";
import { EXPLAIN } from "../src/copy.js";
import { PRO_EXPLAIN } from "../src/explain.js";
import { fdFull, weekdayDate } from "../src/format.js";
import { joinCompany, PLAYER_DISPATCHER_ORDERS } from "../src/game.js";
import { hearRecords } from "../src/hear.js";
import { helpLine } from "../src/helplines.js";
import { PAID, R3, R3_F, R4, R4_F, R4M_F, R5, R5_F, recorderOf, type Own } from "../src/pro/recorder.js";
import { bumpData, S } from "../src/state.js";
import { truckNumber } from "../src/trucknos.js";
import { personLog } from "../src/people.js";
import { BidsPro } from "../src/ui/pro/BidsPro.js";
import { HaulsPro } from "../src/ui/pro/HaulsPro.js";
import { PayersPro } from "../src/ui/pro/PayersPro.js";
import { RivalPro } from "../src/ui/pro/RivalPro.js";
import { LIST_PAGE } from "../src/ui/pro/Spans.js";
import { RackBody } from "../src/ui/Rack.js";
import { closePro, proPageOpen } from "../src/ui/pro/route.js";
import { feesWorld } from "./fees-a-world.js";
import { browserBits, cashOf, cashTo, isPro, pastWorld, PRO_ON, proWorld, putAway, setSwitch, stand, type FeesWorld, type PastWorld } from "./pro-world.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * The three folds of LANES Pro's fourth round: "Trucks and people" on Staff (ui/pro/HaulsPro.tsx), "Who pays you, and how" on
 * Intel (PayersPro.tsx) and "Loads you lost to them" on another carrier's page there (RivalPro.tsx). The figures are held
 * against counts of the record's own rows made here, by other means than the readers'.
 */
const DAY = 1440;
type K = "people" | "payers" | "rivals";
let x: PastWorld;
/** A carrier whose page is looked at, which won a load the company bid on. */
let rival: Company;
let keep: Own;
const was = { game: S.game, tab: S.tab, intel: S.intel };
const own = (): Own => recorderOf(S.game!.w)!.own.get(S.game!.carrier!.id)!;
const today = (): number => Math.floor(S.game!.w.t / DAY);

beforeAll(() => {
  browserBits();
  x = pastWorld(7_441, 60);
  keep = structuredClone(own());
  const won = keep.bids.flatMap((d) => Array.from({ length: d.v.length / R3_F }, (_, i) => d.v.slice(i * R3_F, (i + 1) * R3_F))).find((v) => !v[R3.result] && v[R3.winner]! > 0 && v[R3.winner] !== x.c.id);
  rival = x.w.companies[(won?.[R3.winner] ?? x.w.companies.find((c) => c.role === "carrier" && !c.human)!.id) - 1]!;
}, 240_000);
afterEach(() => {
  S.game = x.g as never;
  Object.assign(own(), structuredClone(keep));
  S.intel = { ...was.intel, card: null, back: null, list: false };
  setSwitch(x.w, true);
  putAway();
});
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

const words = (e: MiniEl): string => (e.childNodes.length ? e.childNodes.map((n) => (n instanceof MiniEl ? words(n) : n.data)).join(" ") : "").replace(/\s+/g, " ").trim();
const has = (e: MiniEl, c: string): boolean => (e.getAttribute("class") ?? "").split(" ").includes(c);
const byHelp = (root: MiniEl, k: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === k);
const byId = (root: MiniEl, id: string): MiniEl | undefined => all(root).find((e) => e.getAttribute("id") === id);
const tags = (root: MiniEl, t: string): MiniEl[] => all(root).filter((e) => e.localName === t);
/** A table's rows: each its name, then its figures by their label. */
type Line = { name: string } & Record<string, string>;
const lines = (t: MiniEl): Line[] =>
  tags(t, "tr").map((r) => {
    const tds = tags(r, "td");
    return Object.assign({ name: words(tds[0]!) }, Object.fromEntries(tds.slice(1).map((d) => [d.getAttribute("data-label") ?? "", words(d)]))) as Line;
  });

/** Where each fold stands: its screen, drawn whole. */
const SHOW: Record<K, () => void> = {
  people: () => void (S.tab = "staff"),
  payers: () => {
    S.tab = "intel";
    S.intel = { ...S.intel, card: null };
  },
  rivals: () => {
    S.tab = "intel";
    S.intel = { ...S.intel, card: rival.id };
  },
};
const KINDS = Object.keys(SHOW) as K[];
async function on<T>(k: K, f: (root: MiniEl, again: () => Promise<void>) => Promise<T> | T, o: { width?: number } = {}): Promise<T> {
  return withMiniDom(async (root) => {
    paperCanvas();
    (document as unknown as { body: MiniEl }).body = root;
    SHOW[k]();
    const again = async (): Promise<void> => (bumpData(), draw(root, h(RackBody, null)), await settle());
    await again();
    return f(root, again);
  }, { width: o.width });
}
async function open(root: MiniEl, k: K): Promise<MiniEl> {
  const d = byId(root, `pro-fold-${k}`)!;
  expect(d, `no fold: ${words(root).slice(0, 200)}`).toBeDefined();
  d.open = true;
  press(d, "toggle");
  await settle();
  return byId(root, `pro-fold-${k}`)!;
}
async function pick(root: MiniEl, key: string, arg: string | number): Promise<void> {
  press(byHelp(root, key).find((b) => b.getAttribute("data-help-arg") === String(arg))!);
  await settle();
}
const fold = (k: K): Promise<string> => on(k, async (root) => words(await open(root, k)));

/** One load's row by hand. */
function load(e: Partial<Record<keyof typeof R4, number>>): number[] {
  const v = new Array<number>(R4_F).fill(0);
  const day = e.day ?? today() - 1;
  for (const [k, n] of Object.entries({ truck: 1, driver: 1, by: 1, payer: 0, loadedMi: 500, emptyMi: 100, gross: 1_500, profit: 700, fuel: 800, onTime: 1, recv: 1, dueDay: day + 30, paidDay: -1, paper: 1_500, ...e, day })) v[R4[k as keyof typeof R4]] = n!;
  return v;
}
/** One bid's row by hand. */
function bid(e: Partial<Record<keyof typeof R3, number>>): number[] {
  const v = new Array<number>(R3_F).fill(0);
  for (const [k, n] of Object.entries({ min: 360, round: 1, truck: 1, load: 9, o: 1, d: 2, eq: 0, rate: 250, winRate: 240, winner: rival.id, why: -1, by: 1, bookNow: 300, ...e })) v[R3[k as keyof typeof R3]] = n!;
  return v;
}
const hub = (i: number): string => x.w.net.hubs[i]!.name;
const sum = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0);

describe("trucks and people", () => {
  /** A figure's rows out of the record, counted one by one. */
  const truth = (rows: number[][], days: number[][]) => {
    const mi = sum(rows.map((r) => r[R4.loadedMi]! + r[R4.emptyMi]!));
    const cost = sum(rows.map((r) => r[R4.gross]! + r[R4.detention]! - r[R4.profit]!));
    return {
      profit: rows.length ? PRO.haulFrom(fdFull(sum(rows.map((r) => r[R4.profit]!))), rows.length) : PRO.noLoads,
      empty: mi ? `${Math.round((sum(rows.map((r) => r[R4.emptyMi]!)) / mi) * 100)}%` : undefined,
      idle: (sum(days.map((d) => d[R5.idle]!)) / 24).toFixed(1),
      of: days.length,
      cost: mi ? `${(cost / mi).toFixed(2)} FD` : undefined,
    };
  };
  const dayRows = (from: number, to: number): number[][] => keep.truckDays.filter((d) => d.day >= from && d.day < to).flatMap((d) => Array.from({ length: d.v.length / R5_F }, (_, i) => d.v.slice(i * R5_F, (i + 1) * R5_F)));

  it("each truck's and each driver's figures are the record's own over each span, and add up to the fleet's", async () => {
    stand(x, "paid");
    const t = today();
    await on("people", async (root) => {
      let f = await open(root, "people");
      for (const n of [7, 30, 90]) {
        await pick(f, "pro.days", n);
        const loads = keep.loads.filter((r) => r[R4.day]! >= t - n && r[R4.day]! < t);
        const days = dayRows(t - n, t);
        expect(loads.length).toBeGreaterThan(3);
        for (const [view, col, dcol, name] of [
          ["trucks", R4.truck, R5.truck, (id: number) => PRO.bidTruck(truckNumber(x.w, x.w.trucks[id - 1]!))],
          ["drivers", R4.driver, R5.driver, (id: number) => (id === 0 ? PRO.nobodyIn : x.w.staff[id - 1]!.owner ? PRO.you : x.w.staff[id - 1]!.name)],
        ] as const) {
          await pick(f, "pro.by", view);
          f = byId(root, "pro-fold-people")!;
          const got = lines(tags(f, "table")[0]!);
          const fleet = truth(loads, days);
          expect(got[0]).toMatchObject({ name: PRO.allTrucks, [PRO.colProfit]: fleet.profit, [PRO.colEmpty]: fleet.empty, [PRO.colIdle]: PRO.idleOfTrucks(fleet.idle, fleet.of) });
          expect(got[0]![PRO.colCost]!.startsWith(`${fleet.cost} `)).toBe(true);
          const ids = [...new Set([...loads.map((r) => r[col]!), ...days.map((d) => d[dcol]!)])];
          expect(got.length, `${view} ${n}`).toBe(ids.length + 1);
          for (const id of ids) {
            const e = truth(loads.filter((r) => r[col] === id), days.filter((d) => d[dcol] === id));
            const r = got.find((g) => g.name === name(id))!;
            expect([r[PRO.colProfit], r[PRO.colEmpty], r[PRO.colIdle], r[PRO.colCost]?.split(" FD ")[0]], name(id)).toEqual([e.profit, e.empty, e.of ? PRO.idleOf(e.idle, e.of) : undefined, e.cost?.replace(" FD", "")]);
          }
          // The rows add up to the first: loads and profit to the FD, truck days to the day.
          const fd = (s: string): [number, number] => (s === PRO.noLoads ? [0, 0] : ((m) => [Number(m[1]!.replace(/,/g, "").replace("−", "-")), Number(m[2])])(/^(−?[\d,]+) FD from (\d+) /.exec(s)!) as [number, number]);
          const each = got.map((g) => fd(g[PRO.colProfit]!));
          expect([sum(each.slice(1).map((e) => e[0])), sum(each.slice(1).map((e) => e[1]))]).toEqual(each[0]);
          expect(sum(got.slice(1).map((g) => Number(/of (\d+)/.exec(g[PRO.colIdle] ?? "of 0")![1])))).toBe(fleet.of);
          // The most profit first.
          expect(each.slice(1).map((e) => e[0])).toEqual(each.slice(1).map((e) => e[0]).sort((a, b) => b - a));
        }
        await pick(f, "pro.by", "trucks");
      }
    });
  });

  it("a mile's parts add up to its cost, with the owner's own pay in the driver's and the lessor's share past the week's minimum", async () => {
    stand(x, "paid");
    await on("people", async (root) => {
      const f = await open(root, "people");
      await pick(f, "pro.days", 90);
      for (const r of lines(tags(f, "table")[0]!)) {
        const [all1, parts] = r[PRO.colCost]!.split(" FD ");
        const each = parts!.split(", ").map((p) => Number(/ (\d+\.\d\d)$/.exec(p)![1]));
        expect(Math.abs(sum(each) - Number(all1)), r.name).toBeLessThanOrEqual(0.005 * each.length + 0.01);
        expect(parts).toContain("driver ");
      }
      // The company's truck is the owner's own to drive: the record has no hired pay on it, and his own is in the line.
      const mine = keep.loads.filter((l) => x.w.staff[l[R4.driver]! - 1]?.owner);
      expect(mine.length).toBeGreaterThan(3);
      expect(sum(mine.map((l) => l[R4.driverPay]!))).toBe(0);
      expect(sum(mine.map((l) => l[R4.draw]!))).toBeGreaterThan(0);
      own().loads = [load({ gross: 1_000, fuel: 300, tolls: 40, draw: 200, upkeep: 60, lessor: 250, settlement: 10, fee: 44, detention: 20, loadedMi: 400, emptyMi: 100, profit: 1_020 - 300 - 40 - 200 - 60 - 10 - 100 })];
      await pick(f, "pro.days", 7);
      expect(lines(tags(byId(root, "pro-fold-people")!, "table")[0]!)[0]![PRO.colCost]).toBe("1.42 FD driver 0.40, fuel 0.60, tolls 0.08, upkeep 0.12, lessor 0.20, settlement fee 0.02");
    });
  });

  it("today is in none of it, and a load lost money reads as a loss", async () => {
    stand(x, "paid");
    own().loads.push(load({ day: today(), profit: 900_000 }));
    await on("people", async (root) => expect(words(await open(root, "people"))).not.toContain("900,"));
    own().loads = [load({ profit: -312 })];
    await on("people", async (root) => {
      const f = await open(root, "people");
      // In the truck's own row as in the fleet's.
      expect(lines(tags(f, "table")[0]!).map((r) => r[PRO.colProfit]).filter((p) => p !== PRO.noLoads)).toEqual(["−312 FD from 1 load", "−312 FD from 1 load"]);
      expect(byHelp(f, "pro.haulProfit").every((e) => all(e).some((q) => has(q, "bad")))).toBe(true);
      expect(words(f)).toContain(PRO.fullDays);
    });
  });

  it("who booked: you by hand and your dispatch, adding up to all of them, and no idle time, which a booking has none of", async () => {
    stand(x, "paid");
    own().loads = [load({ by: 0, profit: 500 }), load({ profit: 300 }), load({ profit: 200 })];
    await on("people", async (root) => {
      const f = await open(root, "people");
      await pick(f, "pro.by", "dispatch");
      const got = lines(tags(byId(root, "pro-fold-people")!, "table")[0]!);
      expect(got.map((r) => [r.name, r[PRO.colProfit], r[PRO.colIdle]])).toEqual([[PRO.allLoads, "1,000 FD from 3 loads", undefined], [PRO.bookedDispatcher, "500 FD from 2 loads", undefined], [PRO.bookedHand, "500 FD from 1 load", undefined]]);
      // What each covers, once; and with no dispatcher on the payroll, no word of one.
      const t = words(byId(root, "pro-fold-people")!);
      expect(t.split(PRO.bookedWhat).length).toBe(2);
      expect(t).not.toContain(PRO.bookedTeam);
      // It is said of bookings alone.
      await pick(f, "pro.by", "trucks");
      expect(words(byId(root, "pro-fold-people")!)).not.toContain(PRO.bookedWhat);
    });
    // With none delivered, that is what it says, by the days there are.
    own().loads = [];
    await on("people", async (root) => {
      const f = await open(root, "people");
      await pick(f, "pro.by", "dispatch");
      const t = words(byId(root, "pro-fold-people")!);
      expect(t).toContain("No loads were delivered in the last 7 full days.");
      for (const s of [PRO.haulNone(7), PRO.bookedWhat]) expect(t).not.toContain(s);
      await pick(f, "pro.days", 30);
      expect(words(byId(root, "pro-fold-people")!)).toContain("No loads were delivered in the last 30 full days.");
    });
    expect(PRO.bookedNone(1)).toBe("No loads were delivered in the last 1 full day.");
  });

  it("with a dispatcher on the payroll, it says why there is no figure for each: the engine credits every load to the whole team, and no person is named", async () => {
    stand(x, "paid");
    const { w, c } = x;
    const hired: Staff[] = poolOf(w, "dispatcher").slice(0, 2);
    expect(hired.length).toBe(2);
    const staff = w.staffByCompany.get(c.id)!;
    const back = staff.slice();
    const put = hired.map((s) => ({ s, companyId: s.companyId, status: s.status, pending: s.pending }));
    const mine = c.ownerDispatch.experience;
    try {
      // On the payroll as labor.ts puts them there, without the bus ride.
      for (const s of hired) {
        s.companyId = c.id;
        s.status = "employed";
        s.pending = 0;
        staff.push(s);
      }
      // The engine's own credit of one load: some of it to everyone.
      creditDispatch(w, c);
      expect([c.ownerDispatch.experience - mine, ...hired.map((s) => s.pending)].every((v) => v > 0 && v < 1)).toBe(true);
      await on("people", async (root) => {
        const f = await open(root, "people");
        await pick(f, "pro.by", "dispatch");
        const g = byId(root, "pro-fold-people")!;
        expect(words(g)).toContain(`${PRO.bookedWhat} ${PRO.bookedTeam}`);
        expect(tags(g, "table").length).toBe(1);
        for (const s of hired) expect(words(g)).not.toContain(s.name);
      });
    } finally {
      c.ownerDispatch.experience = mine;
      for (const p of put) Object.assign(p.s, { companyId: p.companyId, status: p.status, pending: p.pending });
      staff.splice(0, staff.length, ...back);
    }
  });

  it("idle days are the hours a truck stood without a load, and not its days off at home or its time in the shop", async () => {
    stand(x, "paid");
    const t = today();
    const mine = x.w.trucksByCompany.get(x.c.id)![0]!;
    const row = (e: Partial<Record<keyof typeof R5, number>>): number[] => {
      const v = new Array<number>(R5_F).fill(0);
      for (const [k, n] of Object.entries({ truck: mine.id, driver: mine.driverId, ...e })) v[R5[k as keyof typeof R5]] = n!;
      return v;
    };
    own().loads = [];
    own().truckDays = [
      { day: t - 4, v: row({ home: 24 }) },
      { day: t - 3, v: row({ home: 12, idle: 12 }) },
      { day: t - 2, v: row({ shop: 24 }) },
      { day: t - 1, v: row({ loaded: 20, empty: 4 }) },
    ];
    await on("people", async (root) => {
      const f = await open(root, "people");
      for (const view of ["trucks", "drivers"]) {
        await pick(f, "pro.by", view);
        expect(lines(tags(byId(root, "pro-fold-people")!, "table")[0]!).map((r) => r[PRO.colIdle]), view).toEqual([PRO.idleOfTrucks("0.5", 4), PRO.idleOf("0.5", 4)]);
      }
    });
  });

  it("a truck that left the fleet and a driver who left the team keep their rows, and the words say they are gone", async () => {
    stand(x, "paid");
    // Another company's truck, which has never had a number in this one.
    const gone = x.w.trucks.find((t) => t.companyId !== x.c.id && t.id > 50)!;
    const left = x.w.staff.find((s) => s.companyId !== x.c.id && s.kind === "driver" && !s.owner)!;
    const other = x.w.staff.find((s) => s.companyId !== x.c.id && s.owner)!;
    own().loads = [load({ truck: gone.id, driver: left.id }), load({ truck: gone.id, driver: 999_999 }), load({ truck: gone.id, driver: other.id })];
    own().bids = [{ day: today() - 1, v: bid({ truck: gone.id }) }];
    await on("people", async (root) => {
      const f = await open(root, "people");
      expect(words(f)).toContain(`${PRO.truckNoNumber} · ${PRO.truckGone}`);
      // Not the engine's id, nor its number elsewhere, which is that of one here.
      expect(words(f)).not.toContain(PRO.bidTruck(gone.id));
      expect(lines(tags(f, "table")[0]!).filter((r) => r.name.startsWith(PRO.bidTruck(""))).map((r) => r.name).sort()).toEqual([PRO.bidTruck(1), PRO.bidTruck(2)]);
      await pick(f, "pro.by", "drivers");
      const t = words(byId(root, "pro-fold-people")!);
      expect(t).toContain(`${left.name} · ${PRO.personGone}`);
      expect(t).toContain(PRO.someone);
      // "You" is this company's owner alone.
      expect(t).toContain(`${other.name} · ${PRO.personGone}`);
    });
    expect(await withMiniDom(async (root) => (draw(root, h(BidsPro, null)), await settle(), words(await open(root, "bids" as K))))).toContain(PRO.truckNoNumber);
  });

  it("in a world that plays it: a truck sold to another person's company keeps the number it had here, its buyer's driver is none of ours, a truck leased out is said to be that until it is back, and a truck scrapped is gone", async () => {
    const { g, sold, buyer } = await playSale(7_462);
    stand(g, "paid");
    try {
      const { w, c } = g;
      const live = w.trucksByCompany.get(c.id)![0]!;
      const theirs = w.staff.filter((s) => s.companyId === buyer.id);
      // The trap: in the buyer's fleet the truck has the number of the one still here, and the buyer's owner closed its last day.
      expect([truckNumber(w, sold), truckNumber(w, live)]).toEqual([2, 2]);
      const ends = own().truckDays.flatMap((d) => Array.from({ length: d.v.length / R5_F }, (_, i) => ({ day: d.day, v: d.v.slice(i * R5_F, (i + 1) * R5_F) }))).filter((r) => r.v[R5.truck] === sold.id);
      expect(theirs.map((s) => s.id)).toContain(ends.at(-1)!.v[R5.driver]);
      const loads = own().loads.filter((r) => r[R4.truck] === sold.id);
      expect(loads.length).toBeGreaterThan(2);
      // The fold alone: Staff opens at a second truck and stays open, and nothing drew it here while there were two.
      const look = (): Promise<{ trucks: Line[]; drivers: Line[] }> =>
        withMiniDom(async (root) => {
          draw(root, h(HaulsPro, null));
          await settle();
          const f = await open(root, "people");
          await pick(f, "pro.days", 30);
          const trucks = lines(tags(byId(root, "pro-fold-people")!, "table")[0]!);
          await pick(f, "pro.by", "drivers");
          return { trucks, drivers: lines(tags(byId(root, "pro-fold-people")!, "table")[0]!) };
        });
      const a = await look();
      expect(a.trucks.map((r) => r.name).sort()).toEqual([PRO.allTrucks, `${PRO.bidTruck(1)} · ${PRO.truckGone}`, PRO.bidTruck(2)].sort());
      expect(a.trucks.find((r) => r.name.startsWith(PRO.bidTruck(1)))![PRO.colProfit]).toBe(PRO.haulFrom(fdFull(sum(loads.map((r) => r[R4.profit]!))), loads.length));
      // The people are ours: one "You", no name and no "You" of the buyer's, and its day with nobody in the seat, so the days add up.
      const hired = w.staffByCompany.get(c.id)!.filter((s) => !s.owner).map((s) => s.name);
      expect(a.drivers.map((r) => r.name).sort()).toEqual([PRO.allTrucks, PRO.you, PRO.nobodyIn, ...hired].sort());
      for (const s of theirs) expect(a.drivers.some((r) => r.name.includes(s.name))).toBe(false);
      const of = (r: Line): number => Number(/of (\d+)/.exec(r[PRO.colIdle] ?? "of 0")![1]);
      expect(sum(a.drivers.slice(1).map(of))).toBe(of(a.drivers[0]!));
      // Your bids name it the same.
      const bids = own().bids.flatMap((d) => Array.from({ length: d.v.length / R3_F }, (_, i) => d.v.slice(i * R3_F, (i + 1) * R3_F)));
      const n = bids.filter((v) => v[R3.truck] === sold.id).length;
      expect(n).toBeGreaterThan(0);
      const said = await withMiniDom(async (root) => {
        draw(root, h(BidsPro, null));
        await settle();
        let t = words(await open(root, "bids" as K));
        for (let b = byHelp(root, "pro.older")[0]; b; b = byHelp(root, "pro.older")[0]) {
          press(b);
          await settle();
          t += words(byId(root, "pro-fold-bids")!);
        }
        return t;
      });
      expect([said.split(`${PRO.bidTruck(1)} `).length - 1, said.split(`${PRO.bidTruck(2)} `).length - 1]).toEqual([n, bids.length - n]);
      /** The order given each hour until the engine takes it, ten days at most. */
      const until = (act: () => { ok: boolean; reason?: string }): void => {
        let why = "never tried";
        for (let hour = 0; why && hour < 24 * 10; hour++) {
          const r = act();
          why = r.ok ? "" : r.reason!;
          if (why) g.g.stepHour();
        }
        expect(why).toBe("");
      };
      const named = async (): Promise<string[]> => (await look()).trucks.slice(1).map((r) => r.name).sort();
      // The other one, leased out to that same company and run by it over two midnights: still this company's.
      until(() => g.g.act({ type: "offer_lease", truckId: live.id, weeklyFd: 100, minWeeks: 1 }));
      const offer = w.leaseOffers.find((o) => o.truckId === live.id && o.status === "open")!;
      // On offer it is still here.
      expect(await named()).toEqual([`${PRO.bidTruck(1)} · ${PRO.truckGone}`, PRO.bidTruck(2)]);
      until(() => applyAction(w, buyer.id, { type: "take_lease", offerId: offer.id }));
      // Its owner drives over in the truck it bought, and takes the wheel.
      const wheel = w.staffByCompany.get(buyer.id)!.find((q) => q.owner)!;
      until(() => applyAction(w, buyer.id, { type: "reposition_truck", truckId: sold.id, hubId: w.net.hubs[live.hub]!.id }));
      until(() => applyAction(w, buyer.id, { type: "assign_driver", staffId: wheel.id, truckId: live.id }));
      for (let hour = 0; hour < 24 * 2; hour++) g.g.stepHour();
      expect([live.companyId, live.lessorId]).toEqual([buyer.id, c.id]);
      expect(await named()).toEqual([`${PRO.bidTruck(1)} · ${PRO.truckGone}`, `${PRO.bidTruck(2)} · leased out`]);
      expect((await look()).drivers.some((r) => r.name.includes(wheel.name))).toBe(false);
      // Back again, with its plain name.
      until(() => applyAction(w, buyer.id, { type: "return_lease", truckId: live.id }));
      expect(await named()).toEqual([`${PRO.bidTruck(1)} · ${PRO.truckGone}`, PRO.bidTruck(2)]);
      // And scrapped.
      until(() => g.g.act({ type: "scrap_truck", truckId: live.id }));
      expect(live.status).toBe("retired");
      expect((await look()).trucks.map((r) => r.name)).toContain(`${PRO.bidTruck(2)} · ${PRO.truckGone}`);
    } finally {
      S.game = x.g as never;
    }
  }, 240_000);

  it("in a world that plays it: a load with two people in the truck counts for the main driver, which is said while the span holds one", async () => {
    const { w, c, g, mate } = await playTeam(7_463);
    try {
      const look = (n: number): Promise<string> =>
        on("people", async (root, again) => {
          stand({ g, c, w }, "paid");
          await again();
          const f = await open(root, "people");
          await pick(f, "pro.days", n);
          expect(words(byId(root, "pro-fold-people")!)).not.toContain(PRO.twoSeated);
          await pick(f, "pro.by", "drivers");
          return words(byId(root, "pro-fold-people")!);
        });
      const rode = personLog(w, mate)!.loads;
      expect(rode).toBeGreaterThan(1);
      expect(own().loads.length).toBe(rode);
      expect(own().loads.some((r) => r[R4.driver] === mate.id)).toBe(false);
      expect((await look(7)).split(PRO.twoSeated).length).toBe(2);
      // Apart, and a week of loads later.
      const until = (f: () => boolean, days: number): void => {
        for (let hour = 0; !f() && hour < days * 24; hour++) g.stepHour();
      };
      expect(g.act({ type: "set_standing_orders", orders: [] }).ok).toBe(true);
      until(() => g.act({ type: "assign_driver", staffId: mate.id, truckId: 0 }).ok, 10);
      expect(mate.truckId).toBe(0);
      expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
      const apart = Math.floor(w.t / DAY);
      until(() => Math.floor(w.t / DAY) >= apart + 9 && own().loads.some((r) => r[R4.day]! > apart + 1), 30);
      expect(await look(7)).not.toContain(PRO.twoSeated);
      expect(await look(30)).toContain(PRO.twoSeated);
      // The co-driver let go, the main driver's own page still tells it, at half the profit.
      expect(g.act({ type: "set_standing_orders", orders: [] }).ok).toBe(true);
      let why = "";
      until(() => ((why = ((r) => (r.ok ? "" : r.reason))(g.act({ type: "release_staff", staffId: mate.id }))), why === ""), 10);
      expect([why, mate.companyId === c.id]).toEqual(["", false]);
      expect(await look(30)).toContain(PRO.twoSeated);
      // Hired again, a person's own page starts over, where the record goes on.
      const second = w.trucksByCompany.get(c.id)!.find((t) => !t.driverId)!;
      let back = false;
      until(() => (back ||= g.act({ type: "offer_staff", staffId: mate.id, pay: Math.max(askOf(w, c, mate), payFloor(w, mate)) * 1.1, truckId: second.id }).ok), 3);
      until(() => mate.truckId === second.id && mate.companyId === c.id, 5);
      expect([mate.companyId, personLog(w, mate)?.loads ?? 0]).toEqual([c.id, 0]);
    } finally {
      S.game = x.g as never;
    }
    // Two months of loads with nobody beside the driver: no word of it.
    stand(x, "paid");
    await on("people", async (root) => {
      const f = await open(root, "people");
      await pick(f, "pro.days", 90);
      await pick(f, "pro.by", "drivers");
      expect(words(byId(root, "pro-fold-people")!)).not.toContain(PRO.twoSeated);
    });
  }, 240_000);

  it("a big fleet is shown a page at a time, each truck once", async () => {
    stand(x, "paid");
    const ids = x.w.trucks.slice(0, 47).map((t) => t.id);
    own().loads = ids.map((id, i) => load({ truck: id, profit: 1_000 - i }));
    own().truckDays = [];
    await on("people", async (root) => {
      let f = await open(root, "people");
      const seen: string[] = [];
      for (const [n, more, back] of [[LIST_PAGE, 1, 0], [LIST_PAGE, 1, 1], [7, 0, 1]] as const) {
        const every = lines(tags(f, "table")[0]!);
        // The fleet's row stands on the first page alone.
        expect(every.map((r) => r.name === PRO.allTrucks)).toEqual(every.map((_, i) => i === 0 && back === 0));
        const got = every.filter((r) => r.name !== PRO.allTrucks);
        expect([got.length, byHelp(f, "pro.next").length, byHelp(f, "pro.before").length]).toEqual([n, more, back]);
        seen.push(...got.map((r) => r[PRO.colProfit]!));
        if (more) press(byHelp(f, "pro.next")[0]!);
        await settle();
        f = byId(root, "pro-fold-people")!;
      }
      expect(seen).toEqual(ids.map((_, i) => PRO.haulFrom(fdFull(1_000 - i), 1)));
      // Another span starts from the top again.
      await pick(f, "pro.days", 30);
      expect(lines(tags(byId(root, "pro-fold-people")!, "table")[0]!)[0]!.name).toBe(PRO.allTrucks);
    });
  });
});

describe("who pays you, and how", () => {
  const named = (id: number): string => (id === 0 ? PRO.shippers : id < 0 ? PRO.quickPaid : x.w.companies[id - 1]!.name);

  it("each payer's figures are the record's own over each span, by exact days, and what isn't counted is said", async () => {
    stand(x, "paid");
    const t = today();
    await on("payers", async (root) => {
      let f = await open(root, "payers");
      let paidRows = 0;
      for (const n of [7, 30, 90]) {
        await pick(f, "pro.days", n);
        f = byId(root, "pro-fold-payers")!;
        const inside = (d: number): boolean => d >= t - n && d < t;
        const got = lines(tags(f, "table")[0]!);
        const hauled = keep.loads.filter((r) => inside(r[R4.day]!));
        // Nothing was held back in this world, so paper comes in at the midnight its due day begins.
        expect(keep.loads.every((r) => r[R4.owedHeld] === 0)).toBe(true);
        const paid = keep.loads.filter((r) => r[R4.recv]! > 0 && r[R4.paid] === PAID.paid && inside(r[R4.dueDay]!));
        const ids = [...new Set([...hauled, ...paid].map((r) => r[R4.payer]!))];
        expect(got.map((r) => r.name).sort()).toEqual(ids.map(named).sort());
        for (const id of ids) {
          const r = got.find((g) => g.name === named(id))!;
          const mine = hauled.filter((l) => l[R4.payer] === id);
          expect(r[PRO.colPays], named(id)).toBe(mine.length ? PRO.paysRate((sum(mine.map((l) => l[R4.gross]!)) / sum(mine.map((l) => l[R4.loadedMi]!))).toFixed(2), mine.length) : PRO.noneDelivered);
          const p = paid.filter((l) => l[R4.payer] === id);
          if (p.length) {
            paidRows++;
            expect(r[PRO.colTakes], named(id)).toBe(PRO.takesDays("30", p.length));
            expect(r[PRO.colLate]).toBe(PRO.lateOf(0, p.length, "0%"));
          } else expect(r[""]).toBe(PRO.noneSettled);
        }
        const still = keep.loads.filter((r) => r[R4.paid] === PAID.waiting).length;
        expect(still).toBeGreaterThan(5);
        expect(words(f)).toContain(PRO.openLeft(still));
      }
      expect(paidRows).toBeGreaterThan(2);
    });
  });

  it("an invoice is paid on the day the cash came, by the world's own ledger: its due day, 30 days on", async () => {
    const g = pastWorld(7_441, 30);
    S.game = g.g as never;
    const { w, c } = g;
    const came = new Map<number, number>();
    for (let hour = 0; hour < 24 * 8; hour++) {
      const held = w.receivables.filter((r) => r.holder === c.id).map((r) => r.id);
      const cash = w.ledger.balance(companyAccount(c.id));
      g.g.stepHour();
      for (const id of held) if (!w.receivables.some((r) => r.id === id)) came.set(id, Math.floor(w.t / DAY));
      if (held.some((id) => came.get(id) === Math.floor(w.t / DAY)) && w.t % DAY === 0) expect(w.ledger.balance(companyAccount(c.id))).not.toBe(cash);
    }
    expect(came.size).toBeGreaterThan(2);
    const rows = own().loads.filter((r) => came.has(r[R4.recv]!));
    for (const r of rows) expect(came.get(r[R4.recv]!)).toBe(r[R4.dueDay]);
    stand(g, "paid");
    while (w.t % DAY !== 600) g.g.stepHour();
    const t = today();
    const inside = [...came].filter(([, d]) => d >= t - 7 && d < t).length;
    expect(inside).toBeGreaterThan(0);
    await on("payers", async (root) => {
      const got = lines(tags(await open(root, "payers"), "table")[0]!);
      expect(sum(got.map((r) => Number(/over (\d+) invoice/.exec(r[PRO.colTakes] ?? "over 0 invoice")![1])))).toBe(inside);
      expect(got.find((r) => r.name === PRO.shippers)![PRO.colTakes]).toMatch(/^30 days over/);
    });
  }, 240_000);

  it("late, held back, never paid, cashed early, paid on delivery and quick pay, each as it is, and the worst not hidden", async () => {
    stand(x, "paid");
    const t = today();
    const at = (day: number, e: Parameters<typeof load>[0] = {}) => load({ day, payer: rival.id, paid: PAID.paid, paidDay: day + 29, ...e });
    own().loads = [
      at(t - 33), // on its due day
      at(t - 36, { paidDay: t - 4 }), // three days past it
      at(t - 34, { paidDay: t - 2, owedHeld: 300 }), // the rest came late
      at(t - 35, { paid: PAID.lost, paidDay: t - 2, owedHeld: 1_250 }),
      at(t - 20, { paid: PAID.sold, paidDay: t - 2 }),
      at(t - 2, { paid: PAID.waiting, paidDay: -1 }),
      load({ day: t - 3, payer: 0, recv: 0, paid: PAID.paid, paidDay: t - 3 }),
      load({ day: t - 3, payer: -1, recv: 0, paid: PAID.paid, paidDay: t - 3, gross: 2_000 }),
    ];
    await on("payers", async (root) => {
      const f = await open(root, "payers");
      const got = new Map(lines(tags(f, "table")[0]!).map(({ name, ...r }) => [name, r]));
      expect(got.get(rival.name)).toEqual({ [PRO.colPays]: "3.00/mi over 1 load", [PRO.colTakes]: "31.7 days over 3 invoices", [PRO.colLate]: "3 of 4 · 75%", [PRO.colLost]: "1,250 FD" });
      expect(got.get(PRO.shippers)).toEqual({ [PRO.colPays]: "3.00/mi over 1 load", "": PRO.paidOnDelivery });
      expect(got.get(PRO.quickPaid)).toEqual({ [PRO.colPays]: "4.00/mi over 1 load", "": PRO.paidOnDelivery });
      const said = words(f);
      for (const s of [PRO.openLeft(1), PRO.spotLeft(2), PRO.soldLeft(1), PRO.quickWho]) expect(said).toContain(s);
      await pick(f, "pro.days", 90);
      // Without quick pay there is no word of it.
      own().loads = own().loads.filter((r) => r[R4.payer] !== -1);
      await pick(f, "pro.days", 7);
      expect(words(byId(root, "pro-fold-payers")!)).not.toContain(PRO.quickWho);
    });
  });

  it("no payer's cash, bond, debts or credit is in the text", async () => {
    stand(x, "paid");
    const t = today();
    const { w } = x;
    const payer = w.companies.find((c) => c.id !== x.c.id && c.id !== x.bro.id && w.ledger.balance(companyAccount(c.id)) > 1_000)!;
    own().loads = [load({ day: t - 3, payer: payer.id }), load({ day: t - 32, payer: payer.id, paid: PAID.paid, paidDay: t - 3 }), load({ day: t - 3, payer: x.bro.id })];
    const said = await fold("payers");
    expect(said).toContain(payer.name);
    for (const c of [payer, x.bro]) for (const n of [w.ledger.balance(companyAccount(c.id)), c.stakedFd]) if (n > 100) expect(said).not.toContain(fdFull(n));
    expect(said).not.toMatch(/\b(cash|bond|stake|debt|loan|credit|worth)\b/i);
    // And what the figures mean says nothing of what a payer has.
    for (const k of Object.keys(PRO_EXPLAIN).filter((q) => /^pro\.(pay|lost)/.test(q))) for (const s of Object.values(PRO_EXPLAIN[k]!)) expect(s).not.toMatch(/\bbond|stake\b/);
  });

  it("with no load on record there is one calm sentence; with days and nothing in them, another", async () => {
    stand(x, "paid");
    own().loads = [];
    await on("payers", async (root) => {
      const f = await open(root, "payers");
      expect(words(f)).toContain(PRO.payersNone);
      expect([tags(f, "table").length, byHelp(f, "pro.days").length]).toEqual([0, 0]);
    });
    own().loads = [load({ day: today() - 20, payer: 0 })];
    const said = await fold("payers");
    expect(said).toContain(PRO.payersEmpty(7));
    expect(said).toContain(PRO.openLeft(1));
    // Its loads all over a year old, rolled up into their months: it has delivered before.
    own().loads = [];
    own().loadMonths = [new Array<number>(R4M_F).fill(1)];
    const old = await fold("payers");
    expect(old).toContain(PRO.payersEmpty(7));
    expect(old).not.toContain(PRO.payersNone);
  });
});

describe("loads you lost to them", () => {
  it("in a world that plays it: two companies bid on the same loads by ordinary orders, and the fold on the winner's page has each load the other lost, at the rate its own result showed", async () => {
    const { g, them } = await playRivals(7_459);
    stand(g, "paid");
    rival = them;
    try {
      const lost = own().bids.flatMap((d) => Array.from({ length: d.v.length / R3_F }, (_, i) => d.v.slice(i * R3_F, (i + 1) * R3_F))).filter((v) => !v[R3.result] && v[R3.winner] === them.id);
      expect(lost.length).toBeGreaterThan(1);
      const loads = new Map(lost.map((v) => [v[R3.load]!, v]));
      const f = await on("rivals", async (root) => {
        const d = await open(root, "rivals");
        return { said: words(d), rows: lines(tags(d, "table")[0]!) };
      });
      expect(f.said).toContain(PRO.lostAll(them.name, loads.size));
      const lane = (v: number[]): string => `${g.w.net.hubs[v[R3.o]!]!.name} → ${g.w.net.hubs[v[R3.d]!]!.name} · ${["dry van", "reefer", "flatbed"][v[R3.eq]!]}`;
      const by = new Map<string, number[][]>();
      for (const v of loads.values()) by.set(lane(v), [...(by.get(lane(v)) ?? []), v]);
      const mean = (v: number[][], k: number): string => `${(sum(v.map((r) => r[k]! / 100)) / v.length).toFixed(2)}/mi`;
      expect(new Map(f.rows.map(({ name, ...r }) => [name, r]))).toEqual(new Map([...by].map(([k, v]) => [k, { [PRO.colWon]: PRO.lostLoads(v.length), [PRO.colTheirs]: mean(v, R3.winRate), [PRO.colYours]: mean(v, R3.rate) }])));
      // On a third carrier's page, and on the company's own, nothing of it.
      rival = g.w.companies.find((c) => c.role === "carrier" && c.id !== them.id && c.id !== g.c.id)!;
      expect(await fold("rivals")).toContain(PRO.lostNone(rival.name));
      rival = g.c;
      await on("rivals", (root) => expect([byId(root, "pro-fold-rivals"), byId(root, "pro-row-rivals")]).toEqual([undefined, undefined]));
    } finally {
      rival = x.w.companies[them0 - 1]!;
    }
  }, 240_000);

  it("a load a truck of yours couldn't have hauled is counted apart and said, and one you could have won is counted once", async () => {
    stand(x, "paid");
    const t = today();
    own().bids = [
      { day: t - 2, v: [...bid({ round: 1, load: 11 }), ...bid({ round: 1, load: 11, truck: 2, rate: 244 }), ...bid({ round: 1, load: 12 }), ...bid({ round: 1, load: 13, truck: 3, rate: 300 }), ...bid({ round: 1, load: 14, truck: 3, result: 1, winner: x.c.id, winRate: 250 })] },
      // Today's rounds are over too, and in it, as in Your bids.
      { day: t, v: bid({ round: 9, load: 15, o: 3, d: 4, eq: 2, rate: 199, winRate: 180 }) },
    ];
    await on("rivals", async (root) => {
      const f = await open(root, "rivals");
      expect(words(f)).toContain(PRO.lostAll(rival.name, 3));
      expect(words(f)).toContain(PRO.lostBusyLoads(1));
      expect(words(f)).toContain(PRO.lostWhere);
      expect(lines(tags(f, "table")[0]!)).toEqual([
        { name: `${hub(1)} → ${hub(2)} · dry van`, [PRO.colWon]: "2 loads", [PRO.colTheirs]: "2.40/mi", [PRO.colYours]: "2.47/mi" },
        { name: `${hub(3)} → ${hub(4)} · flatbed`, [PRO.colWon]: "1 load", [PRO.colTheirs]: "1.80/mi", [PRO.colYours]: "1.99/mi" },
      ]);
    });
    // With none that could have been won, no table, and the apart ones still said.
    own().bids = [{ day: t - 2, v: [...bid({ round: 1, load: 13 }), ...bid({ round: 1, load: 14, result: 1, winner: x.c.id })] }];
    await on("rivals", async (root) => {
      const f = await open(root, "rivals");
      expect(tags(f, "table").length).toBe(0);
      for (const s of [PRO.lostNone(rival.name), PRO.lostBusyLoads(1)]) expect(words(f)).toContain(s);
    });
    own().bids = [];
    expect(await fold("rivals")).toContain(PRO.bidsNone);
  });

  it("the lanes with the most losses, twenty at most", async () => {
    stand(x, "paid");
    own().bids = [{ day: today() - 1, v: Array.from({ length: 25 }, (_, i) => bid({ round: i, load: 100 + i, o: 1, d: 2 + i })).concat([bid({ round: 30, load: 200, d: 26 })]).flat() }];
    await on("rivals", async (root) => {
      const f = await open(root, "rivals");
      expect(words(f)).toContain(PRO.lostMost(20));
      const got = lines(tags(f, "table")[0]!);
      expect(got.length).toBe(20);
      expect(got[0]).toMatchObject({ name: `${hub(1)} → ${hub(26)} · dry van`, [PRO.colWon]: "2 loads" });
    });
  });

  it("the rival's cash, its other lanes and its bids that lost are nowhere in it", async () => {
    stand(x, "paid");
    own().bids = [{ day: today() - 1, v: bid({}) }];
    const { w } = x;
    // Cash no other figure could read as.
    const had = cashOf(w, rival);
    cashTo(w, rival, 41_237);
    const said = await fold("rivals");
    const cash = cashOf(w, rival);
    cashTo(w, rival, had);
    expect(fdFull(cash)).toBe("41,237");
    expect(said).not.toMatch(/41,?237/);
    if (rival.stakedFd > 100) expect(said).not.toContain(fdFull(rival.stakedFd));
    expect(said).not.toMatch(/\b(cash|bond|stake|debt|loan|worth)\b/i);
    expect((said.match(/→/g) ?? []).length).toBe(1);
  });
});

/** The rival the other tests look at, by its id. */
let them0 = 0;
beforeAll(() => void (them0 = rival.id));

/** Two people's companies, each bidding by hand on the same loads at every chance, the other one lower, whose free trucks are sent after the first one's. */
async function playRivals(seed: number): Promise<{ g: FeesWorld; them: Company }> {
  const g = proWorld(seed);
  S.game = g.g as never;
  g.g.onEvent((e) => hearRecords(g.w, e));
  const them = joinCompany(g.w, "other", "Rival Haulage", "LAX", "fleet")!;
  const mine = g.w.trucksByCompany.get(g.c.id)!;
  const theirs = g.w.trucksByCompany.get(them.id)!;
  const free = (t: (typeof mine)[number]): boolean => t.status === "idle" && !!t.driverId && !g.w.manualBids.has(t.id);
  const lost = (): number => own().bids.reduce((n, d) => n + d.v.filter((id, i) => i % R3_F === R3.winner && id === them.id).length, 0);
  for (let hour = 0; hour < 24 * 45 && lost() < 6; hour++) {
    for (const l of [...g.w.loads.values()]) {
      const a = mine.find((t) => free(t) && t.trailer === l.equipment);
      const b = theirs.find((t) => free(t) && t.trailer === l.equipment);
      if (l.status !== "open" || !a || !b) continue;
      if (!g.g.act({ type: "place_bid", truckId: a.id, loadId: l.id, rate: l.bookNow - 0.03 }).ok) continue;
      if (!applyAction(g.w, them.id, { type: "place_bid", truckId: b.id, loadId: l.id, rate: l.bookNow * 0.88 }).ok) g.g.act({ type: "cancel_bid", truckId: a.id });
    }
    for (const t of theirs) if (free(t) && t.hub !== mine[0]!.hub) applyAction(g.w, them.id, { type: "reposition_truck", truckId: t.id, hubId: g.w.net.hubs[mine[0]!.hub]!.id });
    g.g.stepHour();
  }
  return { g, them };
}

/** A two-truck company and a driver hired for its second truck, both trucks under standing orders for some weeks; then its first, Truck 1, sold by ordinary orders to another person's one-truck company, whose owner takes the wheel before midnight. */
async function playSale(seed: number): Promise<{ g: FeesWorld; sold: Truck; buyer: Company }> {
  const g = feesWorld(PRO_ON, seed, 24, "fleet");
  const { w, c } = g;
  const ok = (r: { ok: boolean; reason?: string }): void => expect(r.ok ? "" : r.reason).toBe("");
  g.g.onEvent((e) => hearRecords(w, e));
  c.firstHandBidDay = 0;
  cashTo(w, c, 600_000);
  const [sold, second] = w.trucksByCompany.get(c.id)!;
  const s = poolOf(w, "driver")[0]!;
  ok(g.g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(w, c, s), payFloor(w, s)) * 1.1, truckId: second!.id }));
  ok(g.g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }));
  for (let hour = 0; hour < 24 * 20; hour++) g.g.stepHour();
  // No more loads for it; then the sale, at a city a company can start in, with the day's midnight still hours off.
  ok(g.g.act({ type: "set_standing_orders", orders: [] }));
  const here = (): boolean => sold!.status === "idle" && hubs.some((q) => q.id === w.net.hubs[sold!.hub]!.id && q.isStarter) && w.t % DAY < 16 * 60;
  for (let hour = 0; hour < 24 * 30 && !here(); hour++) {
    if (sold!.status === "idle" && sold!.driverId) g.g.act({ type: "reposition_truck", truckId: sold!.id, hubId: "LAX" });
    g.g.stepHour();
  }
  expect(here()).toBe(true);
  const buyer = joinCompany(w, "other", "Rival Haulage", w.net.hubs[sold!.hub]!.id, "oo")!;
  cashTo(w, buyer, 600_000);
  g.g.stepHour();
  ok(g.g.act({ type: "list_truck", truckId: sold!.id, askFd: 30_000, floorFd: 30_000, stepFd: 100 }));
  const at = w.listings.find((l) => l.truckId === sold!.id && l.status === "open")!;
  ok(applyAction(w, buyer.id, { type: "buy_listing", listingId: at.id }));
  expect(sold!.companyId).toBe(buyer.id);
  const owner = w.staffByCompany.get(buyer.id)!.find((q) => q.owner)!;
  if (sold!.driverId !== owner.id) ok(applyAction(w, buyer.id, { type: "assign_driver", staffId: owner.id, truckId: sold!.id }));
  for (let hour = 0; hour < 24 * 2; hour++) g.g.stepHour();
  return { g, sold: sold!, buyer };
}

/** A company whose owner drives with a hired driver beside him, under standing orders for some days. */
async function playTeam(seed: number): Promise<FeesWorld & { mate: Staff }> {
  const g = feesWorld(PRO_ON, seed, 24, "fleet");
  const { w, c } = g;
  g.g.onEvent((e) => hearRecords(w, e));
  c.firstHandBidDay = 0;
  cashTo(w, c, 600_000);
  const truck = w.trucksByCompany.get(c.id)!.find((t) => t.driverId)!;
  const second = w.trucksByCompany.get(c.id)!.find((t) => !t.driverId)!;
  const mate = poolOf(w, "driver")[0]!;
  // Hired for the second truck, as a hire has to be; then moved over.
  expect(g.g.act({ type: "offer_staff", staffId: mate.id, pay: Math.max(askOf(w, c, mate), payFloor(w, mate)) * 1.1, truckId: second.id }).ok).toBe(true);
  for (let hour = 0; hour < 24 * 10 && truck.coDriverId !== mate.id; hour++) {
    g.g.act({ type: "assign_driver", staffId: mate.id, truckId: truck.id, team: true });
    g.g.stepHour();
  }
  expect([truck.driverId > 0, truck.coDriverId]).toEqual([true, mate.id]);
  expect(g.g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
  for (let hour = 0; hour < 24 * 9; hour++) g.g.stepHour();
  return { ...g, mate };
}

describe("a company's first days", () => {
  it("on its third day each fold says how young the record is and nothing untrue; on its first, that no day has closed", async () => {
    const g = proWorld(7_446);
    S.game = g.g as never;
    g.g.onEvent((e) => hearRecords(g.w, e));
    g.c.firstHandBidDay = 0;
    g.c.delivered = 1;
    expect(g.g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    const was0 = rival;
    rival = g.w.companies.find((c) => c.role === "carrier" && c.id !== g.c.id)!;
    stand(g, "trial");
    // Inside a fold: the screens round them are no matter here.
    const say = (k: K): Promise<string> =>
      withMiniDom(async (root) => {
        draw(root, k === "people" ? h(HaulsPro, null) : k === "payers" ? h(PayersPro, null) : h(RivalPro, { c: rival }));
        await settle();
        return words(await open(root, k));
      });
    try {
      // The join's own day, before its first midnight.
      const t0 = g.w.t;
      g.w.t = g.c.createdDay * DAY + 600;
      expect(await say("people")).toContain(PRO.reachNone);
      own().loads = [load({ day: g.c.createdDay, payer: 0 })];
      // One sentence, and no word of the last 0 days.
      const pays = await say("payers");
      expect(pays).toContain(PRO.reachNone);
      for (const s of [PRO.fullDays, PRO.spanDays(7), "last 0"]) expect(pays).not.toContain(s);
      own().loads = [];
      own().bids = [{ day: g.c.createdDay, v: bid({}) }];
      const first = await say("rivals");
      expect(first).toContain(PRO.lostAll(rival.name, 1));
      for (const s of [first, await say("people")]) expect(s).not.toContain("The record starts");
      own().bids = [];
      g.w.t = t0;
      while (Math.floor(g.w.t / DAY) < g.c.createdDay + 2 || g.w.t % DAY < 600) g.g.stepHour();
      const reach = PRO.reach(weekdayDate(g.c.createdDay), 2);
      const people = await say("people");
      expect(people).toContain(reach);
      expect(people).toContain("of 2 truck days");
      const pay = await say("payers");
      expect(pay.includes(PRO.payersNone) || pay.includes(reach)).toBe(true);
      const riv = await say("rivals");
      expect(riv.includes(PRO.bidsNone) || riv.includes(reach)).toBe(true);
      for (const s of [people, pay, riv]) expect(s).not.toMatch(/NaN|undefined|null|Infinity/);
      // No day on record in the span is said by the days there are.
      own().truckDays = [];
      own().loads = [];
      expect(await say("people")).toContain(PRO.haulNone(2));
    } finally {
      rival = was0;
    }
  }, 240_000);

  it("a day the record misses is named in each fold", async () => {
    stand(x, "paid");
    const rec = recorderOf(x.w)!;
    const days = rec.r1Days;
    const t = today();
    own().bids = [{ day: t - 1, v: bid({}) }];
    rec.r1Days = days.filter((d) => d.day !== t - 3);
    try {
      for (const k of KINDS) expect(await fold(k), k).toContain(PRO.daysMissing(1, weekdayDate(t - 3)));
    } finally {
      rec.r1Days = days;
    }
  });
});

describe("where they stand", () => {
  it("with Pro the fold, without it the locked row once, where Pro shows; nothing where it doesn't; last on its screen, on a phone and a laptop", async () => {
    const line = { people: PRO.lockedPeople, payers: PRO.lockedPayers, rivals: PRO.lockedRivals };
    for (const width of [1280, 375])
      for (const k of KINDS) {
        for (const s of ["paid", "trial", "handOn", "lapsed", "lapsedPaid", "never", "handOff"] as const) {
          const pro = s === "paid" || s === "trial" || s === "handOn";
          stand(x, s);
          setSwitch(x.w, true);
          await on(k, (root) => {
            const count = (id: string): number => all(root).filter((e) => e.getAttribute("id") === id).length;
            expect(KINDS.map((q) => [count(`pro-fold-${q}`), count(`pro-row-${q}`)]), `${k} ${s}`).toEqual(KINDS.map((q) => (q !== k ? [0, 0] : pro ? [1, 0] : [0, 1])));
            expect(words(root).includes(line[k])).toBe(!pro);
            // No screen has two locked rows.
            expect(all(root).filter((e) => has(e, "pro-row")).length).toBe(pro ? 0 : 1);
            const el = byId(root, `pro-${pro ? "fold" : "row"}-${k}`)!;
            const host = all(root).find((e) => e.childNodes.includes(el))!;
            expect(host.childNodes.filter((n) => n instanceof MiniEl).at(-1)).toBe(el);
          }, { width });
        }
        setSwitch(x.w, false);
        await on(k, (root) => expect(all(root).filter(isPro)).toEqual([]), { width });
      }
  }, 240_000);

  it("the row's press opens the Pro page, and its Back returns to the screen it stood on, the same carrier's page with it", async () => {
    stand(x, "lapsed");
    for (const k of KINDS)
      await on(k, async (root, again) => {
        const before = words(root);
        press(byHelp(byId(root, `pro-row-${k}`)!, "pro.see")[0] ?? byHelp(root, "pro.see")[0]!);
        expect([S.tab, proPageOpen()], k).toEqual(["money", true]);
        closePro();
        expect([S.tab, proPageOpen()], k).toEqual([k === "people" ? "staff" : "intel", false]);
        await again();
        expect(words(root), k).toBe(before);
      });
  });

  it("not on a broker's page, on the company's own or on its brokerage's", async () => {
    stand(x, "paid");
    const was0 = rival;
    // Nobody else runs a brokerage in this world: one of another person's.
    const other = x.w.companies.find((q) => q.name === "Harbor Freight Brokers") ?? formCompany(x.w, { name: "Harbor Freight Brokers", role: "broker", homeHubId: "LAX", strategy: "player:other", human: true, orders: [], freePath: false });
    expect([other.role, other.id === x.bro.id]).toEqual(["broker", false]);
    try {
      for (const c of [x.c, x.bro, other]) {
        rival = c;
        await on("rivals", (root) => {
          expect(words(root)).toContain(c.name);
          expect(all(root).filter((e) => /^pro-/.test(e.getAttribute("id") ?? ""))).toEqual([]);
        });
      }
    } finally {
      rival = was0;
    }
  });

  it("with the brokerage in view, each of Intel's folds says first whose figures they are, with something on record and with nothing; with the carrier in view neither does", async () => {
    stand(x, "paid");
    const line = `These are ${x.c.name}'s figures.`;
    const g = x.g as unknown as { inView: string };
    try {
      for (const full of [true, false]) {
        own().loads = full ? [load({ payer: 0 })] : [];
        own().bids = full ? [{ day: today() - 1, v: bid({}) }] : [];
        for (const k of ["payers", "rivals"] as const) {
          g.inView = "brokerage";
          expect(S.game!.player).toBe(x.bro);
          await on(k, async (root) => {
            const f = await open(root, k);
            expect(words(f.childNodes.filter((n): n is MiniEl => n instanceof MiniEl)[1]!), `${k} ${full}`).toBe(line);
            expect(words(f).split(line).length).toBe(2);
          });
          g.inView = "carrier";
          expect(await fold(k)).not.toContain(line);
        }
      }
    } finally {
      g.inView = "carrier";
    }
  });

  it("a shut fold calls no reader and reads nothing off the record; an open one does", async () => {
    stand(x, "paid");
    let reads = 0;
    const watch = (o: object): (() => void) => {
      const plain = Object.getOwnPropertyDescriptors(o);
      for (const k of Object.keys(plain)) {
        let v = plain[k]!.value as unknown;
        Object.defineProperty(o, k, { configurable: true, enumerable: true, get: () => (reads++, v), set: (n: unknown) => void (v = n) });
      }
      return () => Object.defineProperties(o, plain);
    };
    const back = [watch(own()), watch(recorderOf(x.w)!)];
    try {
      for (const k of KINDS)
        await on(k, async (root, again) => {
          reads = 0;
          calls.n = {};
          await again();
          await again();
          expect([reads, calls.n], `${k}, shut`).toEqual([0, {}]);
          await open(root, k);
          expect(reads, `${k}, open`).toBeGreaterThan(0);
          const d = byId(root, `pro-fold-${k}`)!;
          d.open = false;
          press(d, "toggle");
          await settle();
          reads = 0;
          calls.n = {};
          await again();
          expect([reads, calls.n], `${k}, shut again`).toEqual([0, {}]);
        });
    } finally {
      for (const f of back.reverse()) f();
    }
  });

  /** The three folds by themselves, opened, and every control of theirs pressed; `each`: after every draw. */
  const pressAll = async (): Promise<number> => {
    let pressed = 0;
    await withMiniDom(async (root) => {
      own().loads = x.w.trucks.slice(0, 25).map((t, i) => load({ truck: t.id, payer: x.w.companies[i]!.id }));
      const again = async (): Promise<void> => (bumpData(), draw(root, h("div", null, h(HaulsPro, null), h(PayersPro, null), h(RivalPro, { c: rival }))), await settle());
      await again();
      for (const k of KINDS) await open(root, k);
      for (const k of ["pro.days", "pro.by", "pro.next", "pro.before"]) {
        const n = byHelp(root, k).length;
        expect(n, k).toBeGreaterThan(0);
        for (let i = 0; i < n; i++) {
          const b = byHelp(root, k)[i];
          if (!b) continue;
          press(b);
          pressed++;
          await settle();
          await again();
        }
      }
      for (const k of KINDS) {
        const d = byId(root, `pro-fold-${k}`)!;
        d.open = false;
        press(d, "toggle");
        await settle();
      }
    });
    return pressed;
  };

  it("opening the folds and pressing all there is in them writes nothing to the browser's storage and reads no real clock", async () => {
    stand(x, "paid");
    const gl = globalThis as Record<string, unknown>;
    const had = Object.getOwnPropertyDescriptor(gl, "localStorage");
    const writes: string[] = [];
    const reads: string[] = [];
    const store = { getItem: () => null, setItem: (k: string) => void writes.push(k), removeItem: (k: string) => void writes.push(k), clear: () => void writes.push("all") };
    Object.defineProperty(gl, "localStorage", { configurable: true, writable: true, value: store });
    const Real = Date;
    /** A read by the page's own code, and not by its redraw, which times itself (state.ts emit). */
    const note = (): void => {
      const from = (new Error().stack ?? "").split("\n").find((l) => l.includes("/apps/web/src/"));
      if (from && !/at emit \(.*\/src\/state\.ts/.test(from)) reads.push(from.trim());
    };
    vi.stubGlobal("Date", new Proxy(Real, { construct: (t, a: unknown[], n) => (a.length || note(), Reflect.construct(t, a, n) as object), get: (t, k) => (k === "now" ? () => (note(), Real.now()) : (Reflect.get(t, k) as unknown)) }));
    const perf = performance.now.bind(performance);
    const spy = vi.spyOn(performance, "now").mockImplementation(() => (note(), perf()));
    const chance = vi.spyOn(Math, "random");
    try {
      expect(await pressAll()).toBeGreaterThan(9);
      expect([writes, reads]).toEqual([[], []]);
      expect(chance).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      spy.mockRestore();
      chance.mockRestore();
      if (had) Object.defineProperty(gl, "localStorage", had);
      else delete gl.localStorage;
    }
  });

  it("the whole of a fold is at most about sixty rows", async () => {
    stand(x, "paid");
    own().loads = x.w.trucks.slice(0, 300).map((t, i) => load({ truck: t.id, payer: (i % x.w.companies.length) + 1, driver: (i % x.w.staff.length) + 1 }));
    for (const k of ["people", "payers"] as const)
      await on(k, async (root) => {
        const f = await open(root, k);
        expect(tags(f, "tr").length).toBeLessThanOrEqual(LIST_PAGE + 1);
      });
  });
});

describe("Julia's word on every figure", () => {
  it("each figure of the three folds has a line under the pointer and a sheet, and no sheet takes another's key", async () => {
    stand(x, "paid");
    const { w, c } = x;
    const s = poolOf(w, "dispatcher")[0]!;
    expect(Math.max(askOf(w, c, s), payFloor(w, s))).toBeGreaterThan(0);
    const staff = w.staffByCompany.get(c.id)!;
    const put = { companyId: s.companyId, status: s.status };
    Object.assign(s, { companyId: c.id, status: "employed" });
    staff.push(s);
    const t = today();
    own().loads.push(load({ day: t - 32, payer: rival.id, paid: PAID.lost, paidDay: t - 2, owedHeld: 100 }));
    own().bids = [{ day: t - 1, v: bid({}) }];
    const used = new Set<string>();
    try {
      for (const k of KINDS)
        await on(k, async (root) => {
          const f = await open(root, k);
          const look = (): void => {
            for (const e of all(byId(root, `pro-fold-${k}`)!).filter((q) => q.getAttribute("data-explain"))) {
              used.add(e.getAttribute("data-explain")!);
              expect(helpLine(e.getAttribute("data-help")!)).toBeTruthy();
              expect(e.getAttribute("data-help")).toBe(e.getAttribute("data-explain"));
            }
          };
          look();
          if (k === "people") await pick(f, "pro.by", "dispatch");
          look();
          // No number stands in a table outside a figure.
          for (const q of all(f).filter((e) => has(e, "num"))) expect(all(f).some((p) => has(p, "fig") && all(p).includes(q))).toBe(true);
        });
    } finally {
      Object.assign(s, put);
      staff.splice(staff.indexOf(s), 1);
    }
    expect([...used].sort()).toEqual(Object.keys(PRO_EXPLAIN).filter((k) => /^pro\.(haul|pay|lost)/.test(k)).sort());
    for (const k of used) {
      expect(PENDING_EXPLAIN[k]).toBe(PRO_EXPLAIN[k]);
      expect(k in EXPLAIN(w.cfg), k).toBe(false);
      for (const t1 of Object.values(PRO_EXPLAIN[k]!)) {
        expect(t1.length).toBeGreaterThan(20);
        expect(t1).not.toMatch(/—|win more|earn more|need Pro/);
      }
    }
  });

  it("says what each figure leaves out", () => {
    const how = (k: string): string => PRO_EXPLAIN[k]!.how;
    expect(how("pro.haulProfit")).toContain("Weekly bills, repairs, quick pay and factoring fees, and empty runs without a load at the end aren't in it.");
    expect(how("pro.haulEmpty")).toContain("An empty run without a load at the end isn't in it");
    expect(how("pro.haulIdle")).toContain("Days off at home and time in the shop aren't in it.");
    expect(how("pro.haulCost")).toContain("only past the part that paid the week's lease minimum");
    // Every part the line under the figure names is a word a player can look up here or knows from the pay card.
    expect(how("pro.haulCost")).toContain("Upkeep is the wear on the truck, charged by the mile.");
    expect(how("pro.haulCost")).toContain("The settlement fee is what the freight payment network keeps from each load's pay. A lessor's share");
    expect([PRO.colCost, PRO.colTakes]).toEqual(["Cost per mile", "Pays in"]);
    expect(how("pro.payDays")).toContain("neither does a load that was paid on delivery");
    expect(how("pro.payLate")).toContain("still open isn't counted");
    expect(how("pro.lostLoads")).toContain("Each load counts once");
    expect(how("pro.lostRate")).toContain("A carrier's losing bids stay private.");
  });
});

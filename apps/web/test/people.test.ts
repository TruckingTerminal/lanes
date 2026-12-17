import "./seed.js";
import { askOf, marketPay, payFloor, poolOf, type Company, type GameEvent, type Staff, type World } from "@lanes/engine";
import { describe, expect, it } from "vitest";
import type { ComponentChildren, VNode } from "preact";
import { PLAYER_DISPATCHER_ORDERS, TestGame, type TestLog } from "../src/game.js";
import { S } from "../src/state.js";
import { colourOf, moodTerms, nextStar, notePersonBreakdown, notePersonLoad, notePersonNotice, personLog, roadOf, workBetween } from "../src/people.js";
import { DriverOfWeek, Hero, JobsCard, LeaveCard, MoodCard, NowCard, RecordCard, WeekCard } from "../src/ui/Person.js";

/** A tree's text, function components called through (one with hooks reads as nothing here). */
export function textOf(x: ComponentChildren): string {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(textOf).join(" ");
  const v = x as VNode<{ children?: ComponentChildren }>;
  if (typeof v.type === "function") {
    try {
      return textOf((v.type as (p: unknown) => ComponentChildren)(v.props));
    } catch {
      return "";
    }
  }
  return textOf(v.props?.children);
}

/** A company's people's pages, as text. */
export function pagesOf(w: World, c: Company): { s: Staff; text: string }[] {
  return (w.staffByCompany.get(c.id) ?? []).map((s) => {
    const parts = [Hero({ s, c }), s.kind === "driver" ? NowCard({ s, c }) : WeekCard({ s, c }), s.owner ? JobsCard({ s, c }) : MoodCard({ s, c }), s.kind === "driver" ? RecordCard({ s }) : null, s.owner ? null : LeaveCard({ s, c })];
    return { s, text: parts.map(textOf).join(" | ").replace(/\s+/g, " ") };
  });
}

/** A company with a driver paid over market on truck 2, one at the pay floor on truck 1 and its owner off the road, its dispatcher bidding. */
export async function threeDrivers(seed: number): Promise<{ g: TestGame; c: Company }> {
  const g = await TestGame.create(undefined, undefined, seed);
  const c = g.join("People Freight", "fleet", "DAL")!;
  const trucks = g.w.trucksByCompany.get(c.id)!;
  const t2 = trucks.find((x) => !x.driverId)!;
  const t1 = trucks.find((x) => x.driverId)!;
  const pool = poolOf(g.w, "driver").sort((a, b) => a.id - b.id);
  const content = pool[0]!;
  g.act({ type: "offer_staff", staffId: content.id, pay: Math.max(askOf(g.w, c, content), payFloor(g.w, content)) * 1.15, truckId: t2.id });
  // The owner steps off truck 1 for a driver paid at the floor.
  const owner = g.w.staff[t1.driverId - 1]!;
  expect(g.act({ type: "assign_driver", staffId: owner.id, truckId: 0 }).ok).toBe(true);
  const under = pool.find((x) => x.id !== content.id && x.status === "pool")!;
  expect(g.act({ type: "offer_staff", staffId: under.id, pay: Math.max(askOf(g.w, c, under), payFloor(g.w, under)), truckId: t1.id }).ok).toBe(true);
  g.act({ type: "set_staff_pay", staffId: under.id, pay: Math.ceil(payFloor(g.w, under, c) * 100) / 100 });
  g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
  g.onEvent((e) => hear(g, e));
  return { g, c };
}

/** What the page notes from events, as main.tsx's hearer does (without the pay card's Profit). */
function hear(g: TestGame, e: GameEvent): void {
  const c = g.player;
  if (!c || !("companyId" in e) || e.companyId !== c.id) return;
  if (e.kind === "delivered") notePersonLoad(g.w, c, e.truckId, { from: "A", to: "B", mi: g.w.loads.get(e.loadId)?.miles ?? 0, profitFd: e.grossFd - e.costFd, onTime: e.onTime, by: "dispatcher" });
  if (e.kind === "breakdown") notePersonBreakdown(g.w, e.truckId);
  if (e.kind === "notice" && e.topic === "staff") notePersonNotice(g.w, c, e.text);
}

export function withPage<T>(g: TestGame, f: () => T): T {
  const g0 = globalThis as { window?: unknown };
  const hadWindow = "window" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }), innerHeight: 800, innerWidth: 400 };
  S.game = g as never;
  try {
    return f();
  } finally {
    S.game = null;
    if (!hadWindow) delete g0.window;
  }
}

describe("people's own pages (W7d)", () => {
  it("makes a handle, a hometown and a line from the id alone, the same every time, and never of skill, age or family", async () => {
    const g = await TestGame.create(undefined, undefined, 31);
    const towns = new Set(g.w.net.places.map((p) => (p.state ? `${p.name}, ${p.state}` : p.name)));
    const seen = new Set<string>();
    for (let id = 1; id <= 300; id++) {
      const a = colourOf(g.w, { id });
      expect(colourOf(g.w, { id })).toEqual(a);
      expect(towns.has(a.hometown)).toBe(true);
      const words = `${a.handle} ${a.line}`.toLowerCase();
      expect(words).not.toMatch(/\b(old|young|rookie|veteran|ace|pro|best|mom|dad|mother|father|son|daughter|kid|kids|grand\w*|wife|husband|family|baby|boss|champ)\b/);
      seen.add(a.handle);
    }
    expect(seen.size).toBeGreaterThan(150);
  });

  it("reads a month of three drivers: mood as the engine steps it, the record, the road and every line", async () => {
    const { g, c } = await threeDrivers(7_117);
    const hired = () => (g.w.staffByCompany.get(c.id) ?? []).filter((s) => !s.owner && s.kind === "driver");
    expect(hired().length).toBe(2);
    const adjust = g.w.cfg.labor.morale.adjust;
    let checked = 0;
    let delivered = 0;
    g.onEvent((e) => {
      if (e.kind === "delivered" && e.companyId === c.id) delivered++;
    });
    for (let d = 0; d < 35; d++) {
      for (let h = 0; h < 24; h++) {
        const before = hired().map((s) => ({ s, m: s.morale, f: s.fatigue, pay: s.pay, target: moodTerms(g.w, c, s).target }));
        g.stepHour();
        for (const b of before) {
          if (b.s.status !== "employed" || b.s.pay !== b.pay || Math.abs(b.s.morale - b.m) < 1e-12 || b.f > 0.5 || b.s.fatigue > 0.5) continue;
          // The weekly step: morale moves `adjust` of the way to the target the page shows (the same step first grows the
          // skill a little, and the market pay with it, hence two places).
          expect(b.s.morale).toBeCloseTo(b.m + adjust * (b.target - b.m), 2);
          checked++;
        }
      }
      const pages = withPage(g, () => pagesOf(g.w, c));
      for (const p of pages) expect(p.text, `${p.s.name} day ${d}`).not.toMatch(/undefined|NaN|null|Infinity|\[object|\b1 loads\b|\b1 weeks\b|\b1 trucks\b/);
    }
    expect(checked).toBeGreaterThan(0);
    // Every load delivered is on someone's record; the team's on both, its profit shared.
    const people = (g.w.staffByCompany.get(c.id) ?? []).filter((s) => s.kind === "driver");
    const logs = people.map((s) => personLog(g.w, s)!);
    expect(logs.every((L) => L !== null)).toBe(true);
    expect(logs.reduce((a, L) => a + L.loads, 0)).toBeGreaterThanOrEqual(delivered);
    expect(delivered).toBeGreaterThan(0);
    const day = Math.floor(g.w.t / 1440);
    for (const L of logs) expect(workBetween(L, 0, day + 1).loads).toBe(L.loads);
    // The road: pieces of the trucks they sat in, only.
    for (const s of people) {
      const seats = new Set(personLog(g.w, s)!.seats.map((x) => x.truck));
      for (const k of roadOf(g.w, c, s)) expect(seats.has(k.truck)).toBe(true);
    }
    expect(roadOf(g.w, c, people.find((s) => !s.owner && s.truckId)!).length).toBeGreaterThan(0);
    // Driver of the week names someone with loads.
    const dotw = withPage(g, () => textOf(DriverOfWeek({ c })));
    expect(dotw).toMatch(/Driver of the week .+ FD a day/);
  }, 240_000);

  it("says the next star in miles as the engine's weekly skill step reaches it", async () => {
    const g = await TestGame.create(undefined, undefined, 9);
    const s = poolOf(g.w, "driver").find((x) => x.potential - x.skill > 0.15 && Math.floor(x.skill * 5) < 4)!;
    const ns = nextStar(g.w, { ...s, pending: 0 })!;
    expect(ns.miles).not.toBeNull();
    // Stepping the engine's own rule week by week at 2,500 miles: the star lands within a week of the miles said.
    const L = g.w.cfg.labor.driver.learnMiles;
    let skill = s.skill;
    let mi = 0;
    while (1 + Math.min(4, Math.floor(skill * 5)) < ns.star) {
      skill += (s.potential - skill) * (2_500 / L);
      mi += 2_500;
    }
    expect(Math.abs(mi - ns.miles!)).toBeLessThanOrEqual(2_500 + ns.miles! * 0.02);
    expect(marketPay(g.w, "driver", s.skill)).toBeGreaterThan(0);
  });

  it("keeps each record through a test world's reload: the replay's events are heard", async () => {
    const { g, c } = await threeDrivers(23);
    for (let h = 0; h < 24 * 14; h++) g.stepHour();
    const r = await TestGame.restore(JSON.parse(JSON.stringify(g.log)) as TestLog, undefined, hear);
    const people = (w: World) => (w.staffByCompany.get(c.id) ?? []).filter((s) => s.kind === "driver").map((s) => [s.id, personLog(w, s)?.loads ?? 0, personLog(w, s)?.breakdowns ?? 0]);
    expect(people(r.w)).toEqual(people(g.w));
    expect(people(g.w).some(([, n]) => n! > 0)).toBe(true);
  });
});

import "./seed.js";
import { describe, expect, it } from "vitest";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { canRival, loadsToWin, pastResults, pastWeeks, pickRivals, resetKeptForTests, resultOf, rivalsOf, score, sizeGap, swapRival, thisWeek, weekOf, type Week } from "../src/rivals.js";
import { RIVALS } from "../src/copy-rivals.js";
import { gapLine, rivalLine } from "../src/ui/panels/Intel.js";

const wk = (loads: number, miles: number, onTime: number): Week => ({ wk: 0, loads, miles, onTime, trucks: 1 });

describe("Rivals", () => {
  it("scores a week on three figures and says how many loads close the gap", () => {
    expect(score(wk(3, 900, 3), wk(2, 1200, 2))).toEqual({ won: 2, lost: 1 });
    expect(resultOf(wk(3, 900, 3), wk(2, 1200, 2))).toBe("won");
    expect(resultOf(wk(2, 900, 2), wk(2, 900, 2))).toBe("level");
    // One behind on every figure: two loads take loads and on time, and the Miles with them.
    expect(loadsToWin(wk(1, 500, 1), wk(2, 1000, 2), 500)).toBe(2);
    // Level loads and on time, behind on Miles: one load wins all three.
    expect(loadsToWin(wk(2, 900, 2), wk(2, 1000, 2), 500)).toBe(1);
    expect(loadsToWin(wk(0, 0, 0), wk(40, 40_000, 40), 500)).toBeNull();
    expect(RIVALS.toWin(1, false)).toBe("One more load by Sunday wins it.");
    expect(RIVALS.toWin(3, true)).toBe("Three more loads today win it.");
  });

  it("reads every carrier's weeks from the world once an hour, picks three rivals and keeps the player's choice", async () => {
    const g = await TestGame.create(undefined, undefined, 55_433);
    const c = g.join("Rival Freight", "fleet", "DAL")!;
    if (!c.orders.some((o) => o.kind === "bid")) expect(g.act({ type: "set_standing_orders", orders: [...PLAYER_DISPATCHER_ORDERS, ...c.orders] }).ok).toBe(true);
    g.stepHour();
    // The engine's counts at the first reading: the weeks read since add up to what they rose by.
    const at = new Map(g.w.companies.map((x) => [x.id, { delivered: x.delivered, onTime: x.onTime }]));
    const start = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
    const days = 7 * 3 + (7 - (start % 7)) + 1;
    for (let h = 0; h < 24 * days; h++) g.stepHour();
    expect(g.w.seasonCloses.length).toBe(0);
    const today = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
    let moved = 0;
    for (const x of g.w.companies) {
      if (x.role !== "carrier" || !at.has(x.id)) continue;
      const weeks = [...pastWeeks(g.w, x), thisWeek(g.w, x)];
      const loads = weeks.reduce((s, y) => s + y.loads, 0);
      const onTime = weeks.reduce((s, y) => s + y.onTime, 0);
      expect(loads, x.name).toBe(Math.round(x.delivered - at.get(x.id)!.delivered));
      expect(onTime, x.name).toBe(Math.round(x.onTime - at.get(x.id)!.onTime));
      moved += loads;
      // Weeks are consecutive, Monday to Sunday, and only the figures Intel shows are kept.
      for (let i = 1; i < weeks.length; i++) expect(weeks[i]!.wk).toBe(weeks[i - 1]!.wk + 1);
      expect(Object.keys(weeks.at(-1)!).sort()).toEqual(["loads", "miles", "onTime", "trucks", "wk"]);
    }
    expect(moved).toBeGreaterThan(0);
    expect(thisWeek(g.w, c).wk).toBe(weekOf(today));
    expect(pastWeeks(g.w, c).length).toBeGreaterThanOrEqual(3);

    // Three rivals: carriers still trading, not the player, the first from its own city.
    const ids = pickRivals(g.w, c);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(canRival(c, g.w.companies[id - 1]!)).toBe(true);
    expect(g.w.companies[ids[0]! - 1]!.homeHub).toBe(c.homeHub);
    // Another person's company before a computer's of about the same size.
    const twin = [...g.w.companies].filter((x) => canRival(c, x) && !ids.includes(x.id) && x.homeHub !== c.homeHub).sort((a, b) => sizeGap(g.w, c, a) - sizeGap(g.w, c, b))[0]!;
    expect(twin.human).toBe(false);
    twin.human = true;
    try {
      expect(pickRivals(g.w, c).slice(1)).toContain(twin.id);
    } finally {
      twin.human = false;
    }

    // Kept for the browser: the same three again, and a swap puts the one picked in its place.
    resetKeptForTests();
    const scope = "test|rivals";
    const kept = rivalsOf(g.w, c, scope);
    expect(rivalsOf(g.w, c, scope)).toEqual(kept);
    const other = g.w.companies.find((x) => canRival(c, x) && !kept.includes(x.id))!;
    const next = swapRival(scope, kept, 1, other.id);
    expect(next).toEqual([kept[0], other.id, kept[2]]);
    expect(rivalsOf(g.w, c, scope)).toEqual(next);
    // A rival already kept changes place with the one it replaces.
    expect(swapRival(scope, next, 0, next[2]!)).toEqual([next[2], other.id, next[0]]);

    // Every rival has a line and a gap, and the past weeks are the weeks both were read through.
    for (const id of ids) {
      const r = g.w.companies[id - 1]!;
      expect(rivalLine(g.w, c, r).length).toBeGreaterThan(8);
      expect(gapLine(g.w, c, r, thisWeek(g.w, c), thisWeek(g.w, r))).toMatch(/\.$/);
      const past = pastResults(g.w, c, r);
      expect(past.length).toBe(pastWeeks(g.w, c).length);
      for (const p of past) expect(p.result).toBe(resultOf(pastWeeks(g.w, c).find((x) => x.wk === p.wk)!, pastWeeks(g.w, r).find((x) => x.wk === p.wk)!));
    }
  }, 300_000);
});

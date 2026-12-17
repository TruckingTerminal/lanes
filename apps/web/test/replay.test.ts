import "./seed.js";
import { askOf, payFloor, poolOf } from "@lanes/engine";
import { describe, expect, it } from "vitest";
import { PLAYER_DISPATCHER_ORDERS, TestGame, type TestLog } from "../src/game.js";
import { filmOf, KEEP_MIN, noteCost, notedFrom, weekSpec, type Film } from "../src/replay.js";

/** What a film shows, as plain numbers, to compare two of them. */
const shape = (f: Film) => ({
  t: [f.t0, f.t1],
  total: Math.round(f.spec.totalFd),
  strokes: f.strokes.map((s) => [s.truck, s.ts, s.te, s.loaded, s.pts.length, Math.round(s.len[s.len.length - 1]!)]),
  drops: f.drops.map((d) => [d.t, Math.round(d.xy[0]), Math.round(d.xy[1]), Math.round(d.payFd), d.onTime]),
  cash: f.cash.map((c) => [c.t, Math.round(c.fd)]),
  best: f.best,
});

describe("the replay (W6d)", () => {
  it("notes the player's trucks each hour, draws only roads driven, and plays the same after a reload", async () => {
    const g = await TestGame.create(undefined, undefined, 4242);
    const c = g.join("Two Lane Freight", "fleet", "DAL")!;
    const t2 = g.w.trucksByCompany.get(c.id)!.find((x) => !x.driverId)!;
    const s = poolOf(g.w, "driver")[0]!;
    g.act({ type: "offer_staff", staffId: s.id, pay: Math.max(askOf(g.w, c, s), payFloor(g.w, s)), truckId: t2.id });
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    noteCost.ms = 0;
    const t0 = performance.now();
    for (let h = 0; h < 24 * 4; h++) g.stepHour();
    const all = performance.now() - t0;
    // The notes cost well under 2% of the catch-up.
    expect(noteCost.ms / all).toBeLessThan(0.02);
    expect(notedFrom(g.w, c)).not.toBeNull();

    const f = filmOf(g.w, c, weekSpec(g.w, c));
    expect(f.quiet).toBeNull();
    expect(f.strokes.length).toBeGreaterThan(0);
    expect(f.trucks.map((t) => t.no)).toEqual([1, 2]);
    // Every load delivered since the company began is a pop, at the books' figure.
    expect(f.drops.length).toBe(c.delivered);
    expect(f.loads).toBe(c.delivered);
    expect(f.spec.totalFd).toBeCloseTo(c.operating.revenueFd - c.operating.costFd - (c.finesOffCostsFd ?? 0), 0);
    for (const st of f.strokes) {
      expect(st.te).toBeGreaterThanOrEqual(st.ts);
      expect(st.pts.length).toBeGreaterThanOrEqual(4);
      for (const v of st.pts) expect(Number.isFinite(v)).toBe(true);
    }
    // A line is a road: its points step along the road's own geometry, never one straight jump across the map.
    const longest = Math.max(...f.strokes.flatMap((st) => [...st.len].map((v, i) => (i ? v - st.len[i - 1]! : 0))));
    expect(longest).toBeLessThan(200);

    // Another device replays the same log and draws the same film.
    const r = await TestGame.restore(JSON.parse(JSON.stringify(g.log)) as TestLog);
    const again = filmOf(r.w, r.player!, weekSpec(r.w, r.player!));
    expect(shape(again)).toEqual(shape(f));
  }, 240_000);

  it("says where an idle truck stood when nothing rolled", async () => {
    const g = await TestGame.create(undefined, undefined, 777);
    const c = g.join("Quiet Road Co", "oo", "DAL")!;
    for (let h = 0; h < 12; h++) g.stepHour();
    const f = filmOf(g.w, c, weekSpec(g.w, c));
    expect(f.strokes).toEqual([]);
    expect(f.drops).toEqual([]);
    expect(f.quiet).toEqual([{ no: 1, place: expect.stringMatching(/\S/) }]);
    expect(f.trucks[0]!.at.length).toBeGreaterThan(0);
    expect(KEEP_MIN).toBe(35 * 1440);
  }, 240_000);
});

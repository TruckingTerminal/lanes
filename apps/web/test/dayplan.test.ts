import "./seed.js";
import { describe, expect, it } from "vitest";
import { usualFreeOf } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { blockLine, gapLine, planMidnights, planX, truckPlan } from "../src/dayplan.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { pageAddress } from "../src/ui/Postcard.js";

describe("the Trucks tab's plan", () => {
  it("ends each truck's plan where the engine's own clock says it comes free, and its lines read plainly", async () => {
    const g = await TestGame.create(undefined, undefined, 4_212);
    const c = g.join("Plan Freight", "oo", "DAL")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id });
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    let checked = 0;
    for (let h = 0; h < 24 * 14; h++) {
      g.stepHour();
      const p = truckPlan(g.w, c, truck);
      const lines = [...p.blocks.map((b) => blockLine(g.w, b)), gapLine(g.w, p)];
      for (const s of lines) expect(s).not.toMatch(/undefined|NaN|null/);
      // The blocks follow one another from now on, and each has a length.
      let at = g.w.t;
      for (const b of p.blocks) {
        expect(b.a).toBeGreaterThanOrEqual(at - 1e-6);
        expect(b.b).toBeGreaterThanOrEqual(b.a);
        at = b.b;
      }
      expect(p.free.t).toBeGreaterThanOrEqual(at - 1e-6);
      if (truck.status !== "idle" && truck.nextLoadId === undefined) {
        expect(p.free.t).toBeCloseTo(usualFreeOf(g.w, truck).run.t, 3);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
    const mids = planMidnights(g.w);
    expect(mids).toHaveLength(3);
    expect(mids.every((m) => planX(g.w, m) > 0 && planX(g.w, m) <= 1)).toBe(true);
  });
});

describe("the postcard's address", () => {
  it("gives the page as somebody types it, and nothing inside another page's frame", () => {
    expect(pageAddress({ host: "example.github.io", pathname: "/lanes-play/" }, false)).toBe("example.github.io/lanes-play");
    expect(pageAddress({ host: "example.github.io", pathname: "/lanes-play/index.html" }, false)).toBe("example.github.io/lanes-play");
    expect(pageAddress({ host: "lanes.example", pathname: "/" }, false)).toBe("lanes.example");
    expect(pageAddress({ host: "lanes.example", pathname: "/" }, true)).toBe("");
  });
});

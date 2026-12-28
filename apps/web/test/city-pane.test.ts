import "./seed.js";
import { describe, expect, it } from "vitest";
import type { ComponentChildren, VNode } from "preact";
import { boardRows } from "../src/board.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { cityRec, companyLog } from "../src/records.js";
import { S } from "../src/state.js";
import { CityStampCard, LoadsHere, RunHere, WhoIsHere, YearPicture } from "../src/ui/CityPane.js";

/** A VNode's text, its children's strings in order, without rendering (a component's own children are read as given). */
function textOf(x: ComponentChildren): string {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(textOf).join(" ");
  const v = x as VNode<{ children?: ComponentChildren }>;
  return textOf(v.props?.children);
}

describe("the city pane", () => {
  it("stamps each delivery out of one market and into one, and every city's lines read plainly", async () => {
    const g = await TestGame.create(undefined, undefined, 4_211);
    const c = g.join("City Freight", "oo", "DAL")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id });
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 24 * 20; h++) g.stepHour();
    const L = companyLog(g.w, c)!;
    expect(L.n).toBeGreaterThan(0);
    const recs = [...L.cities.values()];
    expect(recs.reduce((s, r) => s + r.out, 0)).toBe(L.n);
    expect(recs.reduce((s, r) => s + r.in, 0)).toBe(L.n);
    const first = Math.min(...recs.map((r) => r.first));
    expect(first).toBeGreaterThanOrEqual(L.since);
    const g0 = globalThis as { window?: unknown };
    const hadWindow = "window" in g0;
    if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
    S.game = g as never;
    try {
      for (let i = 0; i < g.w.net.hubs.length; i++) {
        const stamp = textOf(CityStampCard({ hub: i }));
        expect(stamp).toContain(`${L.cities.size} of ${g.w.net.hubs.length} cities stamped`);
        expect(stamp).toContain(cityRec(g.w, c, i) ? "First load" : "No loads in or out yet.");
        const all = [stamp, textOf(WhoIsHere({ hub: i })), textOf(YearPicture({ hub: i })), textOf(LoadsHere({ hub: i })), textOf(RunHere({ hub: i }))].join(" | ");
        expect(all, g.w.net.hubs[i]!.name).not.toMatch(/undefined|NaN|null|\b1 trucks\b|\bat ,|within 0 mi/);
      }
    } finally {
      S.game = null;
      if (!hadWindow) delete g0.window;
    }
  });
});

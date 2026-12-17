import "./seed.js";
import { describe, expect, it } from "vitest";
import { boardRows } from "../src/board.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame, type TestLog } from "../src/game.js";
import { coastsIn, companyLog, regionsIn } from "../src/records.js";
import { TROPHIES, trophiesOf, withinReach } from "../src/trophies.js";

describe("trophy definitions", () => {
  it("are sixteen, each with a name, a line and an 11x11 mark", () => {
    expect(TROPHIES).toHaveLength(16);
    expect(new Set(TROPHIES.map((t) => t.key)).size).toBe(16);
    for (const t of TROPHIES) {
      expect(t.name.length, t.key).toBeGreaterThan(0);
      expect(t.line.length, t.key).toBeGreaterThan(0);
      expect(t.mark, t.key).toHaveLength(11);
      for (const row of t.mark) expect(row, t.key).toMatch(/^[#.]{11}$/);
    }
  });

  it("the coasts and the regions read states", () => {
    expect(coastsIn(new Set(["CA", "NV", "NY"]))).toBe(2);
    expect(coastsIn(new Set(["FL", "GA", "TX"]))).toBe(1);
    expect(coastsIn(new Set(["TX", "IL"]))).toBe(0);
    expect(regionsIn(new Set(["TX", "IL", "NY", "CA"])).size).toBe(4);
    expect(regionsIn(new Set(["TX", "OK"])).size).toBe(1);
  });
});

describe("a new company's records and trophies", () => {
  it("start empty with a few within reach, then follow its deliveries, the same after a restore", async () => {
    const g = await TestGame.create(undefined, undefined, 12345);
    const c = g.join("Trophy Freight", "oo", "DAL")!;
    const fresh = trophiesOf(g.w, c);
    expect(fresh.filter((t) => t.day !== null)).toHaveLength(0);
    expect(withinReach(fresh).map((t) => t.reach)).toContain("week");

    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id });
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 24 * 20; h++) g.stepHour();

    const L = companyLog(g.w, c)!;
    // Every delivery the world counted is one the records saw, with its lane and its miles.
    expect(L.total).toBeGreaterThan(0);
    expect(L.n).toBe(L.total);
    expect(L.best.pay!.payFd).toBeGreaterThan(0);
    expect(L.best.long!.mi).toBeGreaterThanOrEqual(L.best.pay!.mi);
    expect(L.towns.size).toBeGreaterThan(0);

    const won = trophiesOf(g.w, c);
    const first = won.find((t) => t.key === "firstLoad")!;
    expect(first.day).not.toBeNull();
    expect(first.share).toBe(1);
    // Kept for the game hour: the same list until the clock moves.
    expect(trophiesOf(g.w, c)).toBe(won);
    for (const t of won) {
      expect(t.share).toBeGreaterThanOrEqual(0);
      expect(t.share).toBeLessThanOrEqual(1);
    }

    // Another device replays the same log and gets the same wall.
    const r = await TestGame.restore(JSON.parse(JSON.stringify(g.log)) as TestLog);
    const again = trophiesOf(r.w, r.player!);
    expect(again.map((t) => [t.key, t.day])).toEqual(won.map((t) => [t.key, t.day]));
    expect(companyLog(r.w, r.player!)!.n).toBe(L.n);
  }, 240_000);
});

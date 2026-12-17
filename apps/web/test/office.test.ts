import "./seed.js";
import { describe, expect, it } from "vitest";
import { companyAccount, type Company, type World } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { OFFICE } from "../src/copy-office.js";
import { firstTruckLine } from "../src/figures.js";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import type { Need } from "../src/logic.js";
import { OFFICE_SMALL, OFFICE_TABS, officeLines, tileLine, TILE_WINDOW } from "../src/office.js";
import { spotOf } from "../src/ranks.js";
import { lessonNow, stripNeed } from "../src/stripnow.js";
import { TABS, type Tab } from "../src/tabs.js";
import { walkSteps } from "../src/walkthrough.js";
import { yardStep } from "../src/yardstep.js";

const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
const setCash = (w: World, c: Company, fd: number): void => {
  const d = cash(w, c) - fd;
  if (d > 0) w.ledger.post(w.t, companyAccount(c.id), "sink:test", d, "test");
  else if (d < 0) w.ledger.post(w.t, "faucet:test", companyAccount(c.id), -d, "test");
};
const step = (id: string) => walkSteps(GAME_CONFIG).find((s) => s.id === id)!;

describe("More as the office", () => {
  it("has a tile or a small teaser for every screen under More, each tile with a painting, in one order", () => {
    const under = TABS.filter((t) => !["fleet", "loads", "money", "more", "book", "carriers"].includes(t.id)).map((t) => t.id);
    expect([...OFFICE_TABS, ...OFFICE_SMALL].sort()).toEqual([...under].sort());
    for (const id of [...OFFICE_TABS, ...OFFICE_SMALL]) expect(TILE_WINDOW[id as Tab], id).toBeDefined();
  });

  it("says on each tile the screen's own figure, worked out once a game hour", async () => {
    const g = await TestGame.create(undefined, undefined, 7101);
    const c = g.join("Office Freight", "oo", "DAL")!;
    const w = g.w;
    const truck = w.trucksByCompany.get(c.id)![0]!;
    const row = boardRows(w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block)!;
    expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
    expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    for (let h = 0; h < 24 * 21; h++) g.stepHour();
    const x = { carrier: c, brokerage: null, truck, eq: truck.trailer };
    const lines = officeLines(w, x, OFFICE_TABS);
    // The Dealer's tile is the first-truck card's own share of the way.
    const f = firstTruckLine(w, c)!;
    if (!f.ordered && !f.met && f.progress !== null) expect(lines.get("market")).toBe(OFFICE.toTruck(`${Math.floor(f.progress * 100)}%`, true));
    // Ranks: the place in Miles the Ranks screen shows.
    if (c.delivered > 0) expect(lines.get("ranks")).toMatch(new RegExp(`^#${spotOf(w, c, "miles")!.rank.toLocaleString("en-US")}\\b`));
    // Business: the yard's next step and how far the cash is toward it.
    const s = yardStep(w, c)!;
    expect(lines.get("business")).toBe(s.shortFd <= 0 ? OFFICE.placeInReach("A small yard") : OFFICE.toPlace(`${Math.floor((Math.max(0, s.cashFd) / s.totalFd) * 100)}%`, "a small yard"));
    // Rates names only a market that pays.
    expect(lines.get("rates") ?? "").not.toMatch(/[-−]\d/);
    expect(lines.get("iuliia")).toMatch(/^\d+ of \d+ lessons done$/);
    expect(lines.get("guide")).toBeNull();
    // Kept for the hour: the same answer without working it again; a new hour works it afresh.
    expect(officeLines(w, x, OFFICE_TABS)).toBe(lines);
    g.stepHour();
    expect(officeLines(w, x, OFFICE_TABS)).not.toBe(lines);
    // No tile line is long or empty.
    for (const id of OFFICE_TABS) {
      const l = tileLine(w, x, id);
      if (l !== null) expect(l.length, id).toBeGreaterThan(2);
      if (l !== null) expect(l.length, `${id}: ${l}`).toBeLessThanOrEqual(56);
    }
  }, 120_000);
});

describe("Julia's strip is about now", () => {
  it("names the first of Needs you, and nothing of it on the screen where its card is", () => {
    const n = (key: string, tab: Tab): Need => ({ key, text: key, tab, target: "", button: "Go", icon: "fleet" });
    expect(stripNeed([], "more")).toBeNull();
    expect(stripNeed([n("notice:4", "staff"), n("idle:1", "fleet")], "more")).toEqual({ need: n("notice:4", "staff"), here: false });
    expect(stripNeed([n("notice:4", "staff")], "staff")?.here).toBe(true);
  });

  it("keeps the yard's lesson off a two-truck company's strip until it can act on it", async () => {
    const g = await TestGame.create(undefined, undefined, 7102);
    const c = g.join("Two Truck Freight", "fleet", "DAL")!;
    const w = g.w;
    const yard = yardStep(w, c)!;
    expect(cash(w, c)).toBeLessThan(yard.totalFd);
    expect(lessonNow(step("yard"), w, c)).toBe(false);
    setCash(w, c, yard.totalFd + 1_000);
    expect(lessonNow(step("yard"), w, c)).toBe(true);
    // Lessons about now always stand.
    expect(lessonNow(step("board"), w, c)).toBe(true);
  }, 60_000);

  it("keeps the first truck's lesson off the strip while it's out of reach", async () => {
    const g = await TestGame.create(undefined, undefined, 7103);
    const c = g.join("Leased Freight", "oo", "DAL")!;
    const w = g.w;
    const f = firstTruckLine(w, c)!;
    expect(f.met).toBe(false);
    expect(lessonNow(step("own"), w, c)).toBe(false);
    setCash(w, c, 2_000_000);
    expect(firstTruckLine(w, c)!.met).toBe(true);
    expect(lessonNow(step("own"), w, c)).toBe(true);
  }, 60_000);
});

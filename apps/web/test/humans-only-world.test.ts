import "./seed.js";
import { describe, expect, it } from "vitest";
import type { ComponentChildren, VNode } from "preact";
import { applyLevers } from "@lanes/config";
import { countedTrucks, hubOpen, stepHour } from "@lanes/engine";
import { ruleBotHook } from "@lanes/agents";
import { boardRows } from "../src/board.js";
import { GAME_CONFIG, joinCompany, newWorld, openingPopulation, POPULATION, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { hubFacts, rankStarters, seasonLine, starterHubs } from "../src/hubcard.js";
import { S } from "../src/state.js";
import { CityStampCard, LoadsHere, RunHere, WhoIsHere, YearPicture } from "../src/ui/CityPane.js";

/**
 * The world a game opens with (population.humansOnly) and a page over a map that opens city by city (freight.openMap):
 * the shared world opens with no company run by the game, a test world with its stand-ins, and a closed city reads
 * plainly in every pane and list.
 */
const ON = applyLevers(GAME_CONFIG, {
  "population.humansOnly.enabled": true,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  "freight.openMap.enabled": true,
});
/** The game's rules with these four off. */
const OFF = applyLevers(GAME_CONFIG, {
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  "freight.openMap.enabled": false,
});
const START = ON.freight.openMap.start;

/** A VNode's text, its children's strings in order, without rendering (a component's own children are read as given). */
function textOf(x: ComponentChildren): string {
  if (x === null || x === undefined || typeof x === "boolean") return "";
  if (typeof x === "string" || typeof x === "number") return String(x);
  if (Array.isArray(x)) return x.map(textOf).join(" ");
  const v = x as VNode<{ children?: ComponentChildren }>;
  return textOf(v.props?.children);
}

describe("the companies a world opens with", () => {
  it("off: every world opens with the rule bots' population", () => {
    const w = newWorld(5, OFF, "test");
    expect(openingPopulation(w, "shared")).toBe(POPULATION);
    expect(openingPopulation(w, "test")).toBe(POPULATION);
  });

  it("on: the shared world opens with no company; a test world with its one-truck stand-ins spread over the open starter hubs", () => {
    const shared = newWorld(5, ON, "shared");
    expect(shared.companies).toEqual([]);
    expect(shared.trucks.filter((t) => t.companyId !== 0)).toEqual([]);
    const test = newWorld(5, ON, "test");
    const k = ON.population.humansOnly;
    expect(test.companies.length).toBe(k.standIns);
    for (const c of test.companies) {
      expect(c.role).toBe("carrier");
      expect(c.human).toBe(false);
      expect(test.trucksByCompany.get(c.id)!.length).toBe(1);
    }
    const homes = new Map<string, number>();
    for (const c of test.companies) {
      const id = test.net.hubs[c.homeHub]!.id;
      homes.set(id, (homes.get(id) ?? 0) + 1);
    }
    expect([...homes.keys()].sort()).toEqual([...START].sort());
    expect([...homes.values()]).toEqual(START.map(() => k.standIns / START.length));
    // The stand-ins count as trucks for the freight and the map.
    expect(countedTrucks(test)).toBe(k.standIns);
    // With the map off, they spread over every starter hub.
    const flat = newWorld(5, applyLevers(ON, { "freight.openMap.enabled": false }), "test");
    expect(new Set(flat.companies.map((c) => c.homeHub)).size).toBe(flat.net.starterIdx.length);
  });

  it("on: no company run by the game joins after the token's launch", () => {
    const cfg = applyLevers(ON, { "token.betaYears": 0.02, "token.newCompanies.perWeek": 20 });
    const w = newWorld(5, cfg, "shared");
    for (let h = 0; h < 30 * 24; h++) stepHour(w, ruleBotHook);
    expect(w.token.launchDay).not.toBeNull();
    expect(w.companies).toEqual([]);
  }, 120_000);
});

describe("no company run by the game joins a world of people's companies", () => {
  it("not by the newcomers, the join wave, the population dial's entrants or the sybil clusters, each of them on", () => {
    const cfg = applyLevers(ON, {
      "population.dial.enabled": true,
      "population.wave.enabled": true,
      "population.wave.startDay": 7,
      "adversaries.enabled": true,
      "token.betaYears": 0.02,
      "token.newCompanies.perWeek": 20,
    });
    const shared = newWorld(12, cfg, "shared");
    const test = newWorld(12, cfg, "test");
    const opening = test.companies.map((c) => c.id);
    expect(opening.length).toBe(cfg.population.humansOnly.standIns);
    for (let h = 0; h < 150 * 24; h++) {
      stepHour(shared, ruleBotHook);
      stepHour(test, ruleBotHook);
    }
    expect(shared.population?.entered ?? 0).toBe(0);
    expect(shared.companies).toEqual([]);
    expect(test.companies.map((c) => c.id)).toEqual(opening);
    for (const c of test.companies) expect(c.strategy).toMatch(/^oo:/);
  }, 240_000);
});

describe("a start at a closed city", () => {
  it("is refused, and the open starter hubs are the ones offered", () => {
    const w = newWorld(5, ON, "shared");
    expect(joinCompany(w, "a", "Closed Freight", "LAX")).toBeNull();
    expect(w.companies).toEqual([]);
    expect(joinCompany(w, "b", "Open Freight", "DAL")).not.toBeNull();
    expect(starterHubs(w).map((i) => w.net.hubs[i]!.id).sort()).toEqual([...START].sort());
    expect(rankStarters(w).every((i) => hubOpen(w, i))).toBe(true);
    const off = newWorld(5, OFF, "shared");
    expect(starterHubs(off).length).toBe(off.net.starterIdx.length);
  });
});

describe("a closed city on the page", () => {
  it("every city's card, pane and lines read plainly, open or closed", async () => {
    const g = await TestGame.create(undefined, undefined, 4_211, ON);
    expect(g.w.companies.length).toBe(ON.population.humansOnly.standIns);
    const c = g.join("Open Freight", "oo", "DAL")!;
    expect(c).not.toBeNull();
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).find((r) => !r.block);
    if (row) g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id });
    g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS });
    for (let h = 0; h < 24 * 10; h++) g.stepHour();
    const closed = g.w.net.hubs.map((_, i) => i).filter((i) => !hubOpen(g.w, i));
    expect(closed.length).toBeGreaterThan(0);
    for (const l of g.w.loads.values()) expect(hubOpen(g.w, l.origin) && hubOpen(g.w, l.dest)).toBe(true);
    const g0 = globalThis as { window?: unknown };
    const hadWindow = "window" in g0;
    if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
    S.game = g as never;
    try {
      for (let i = 0; i < g.w.net.hubs.length; i++) {
        const f = hubFacts(g.w, i);
        const all = [
          textOf(CityStampCard({ hub: i })),
          textOf(WhoIsHere({ hub: i })),
          textOf(YearPicture({ hub: i })),
          textOf(LoadsHere({ hub: i })),
          textOf(RunHere({ hub: i })),
          seasonLine(g.w, i),
          f.name,
          f.season,
          ...f.freight,
          ...f.whosHere,
          ...f.costs,
          f.outbound,
        ].join(" | ");
        expect(all, g.w.net.hubs[i]!.name).not.toMatch(/undefined|NaN|null|Infinity/);
      }
      expect(boardRows(g.w, c, truck, { dest: "any", maxDh: 3000, query: "" }).every((r) => hubOpen(g.w, r.l.dest))).toBe(true);
    } finally {
      S.game = null;
      if (!hadWindow) delete g0.window;
    }
  }, 120_000);
});

import "./seed.js";
import { MAP_OPENS, NEITHER_WAY } from "../../../packages/engine/test/freight-ways.js";
import { describe, expect, it } from "vitest";
import { h, type ComponentChildren, type VNode } from "preact";
import { applyLevers } from "@lanes/config";
import { companyAccount, countedTrucks, dayOf, decodeWorld, encodeWorld, hubOpen, stepHour, type World } from "@lanes/engine";
import { botConduct, botState, ruleBotHook } from "@lanes/agents";
import { boardRows } from "../src/board.js";
import { POLICY, policyOthers } from "../src/copy.js";
import { cutExtras, restoreCutExtras, type CutExtras } from "../src/cuts.js";
import { joinCompany, newWorld, openingPopulation, POPULATION, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { hubFacts, rankStarters, seasonLine, starterHubs } from "../src/hubcard.js";
import { S } from "../src/state.js";
import { CityStampCard, LoadsHere, RunHere, WhoIsHere, YearPicture } from "../src/ui/CityPane.js";
import { Company } from "../src/ui/panels/Company.js";
import { draw, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The world a game opens with (population.humansOnly) and a page over a map that opens city by city (freight.openMap):
 * the shared world opens with no company run by the game, a test world with its stand-ins, and a closed city reads
 * plainly in every pane and list.
 */
// On GAME_RUN (gamerun.ts), the live config before 2026-12-23, so each switch here is as these tests set it; the live
// config's own world of people's companies is held in people-world.test.ts.
const ON = applyLevers(GAME_RUN, {
  "population.humansOnly.enabled": true,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  ...MAP_OPENS,
});
/** The game's rules with these four off. */
const OFF = applyLevers(GAME_RUN, {
  "population.humansOnly.enabled": false,
  "freight.workingTrucks.enabled": false,
  "freight.followTrucks.enabled": false,
  ...NEITHER_WAY,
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
      "adversaries.sybil.clusters": 2,
      "token.betaYears": 0.02,
      "token.newCompanies.perWeek": 20,
    });
    // The same rules with the switch off: the sybil clusters' wallets join at the opening.
    const sybils = (w: World) => w.companies.filter((c) => c.strategy.startsWith("sybil:")).length;
    expect(sybils(newWorld(12, applyLevers(cfg, { "population.humansOnly.enabled": false }), "test"))).toBe(2 * cfg.adversaries.sybil.wallets);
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
    expect(sybils(test)).toBe(0);
    for (const c of test.companies) expect(c.strategy).toMatch(/^oo:/);
  }, 240_000);
});

describe("a test world's stand-ins keep every rule", () => {
  /** Steps a world to game day `days`, counting each day's companies of the game on a policy that breaks the law, and the loads re-posted and stolen. */
  function watch(w: World, days: number): { illegal: number; reposted: number; stolen: number } {
    let illegal = 0;
    while (dayOf(w.t, w.cfg) < days) {
      const d = dayOf(w.t, w.cfg);
      stepHour(w, ruleBotHook);
      if (dayOf(w.t, w.cfg) === d) continue;
      for (const c of w.companies) if (!c.human && c.role === "carrier" && (c.policy.hos !== "legal" || c.policy.speed !== "legal" || c.policy.maintenance !== "full")) illegal++;
    }
    const sum = (k: "doubleBrokers" | "thefts") => w.metrics.days.reduce((s, m) => s + m[k], 0);
    return { illegal, reposted: sum("doubleBrokers"), stolen: sum("thefts") };
  }
  // Re-posting open from the first day (the unlock ladder off), so a re-post could happen at any time in the run; and a
  // carrier may steal the load it hauls (the 0.18 rules; the live levers turn it off for every company), so a theft could
  // too. The engine's stand-ins test has the control where thefts happen (stand-ins.test.ts).
  const OPEN = { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, "fraud.theft.byCarrier": true };

  it("over 150 days of 60 stand-ins and 10 more a month: none re-posts a load, none steals, none runs an illegal policy", () => {
    const cfg = applyLevers(ON, { ...OPEN, "population.humansOnly.standIns": 60, "population.humansOnly.standInsPerMonth": 10, "population.humansOnly.standInsCap": 400 });
    const w = newWorld(25, cfg, "test");
    const seen = watch(w, 150);
    const standIns = w.companies.filter((c) => !c.human);
    expect(w.standIns!.arrived).toBeGreaterThanOrEqual(40);
    expect(standIns.length).toBe(60 + w.standIns!.arrived);
    for (const c of standIns) expect(botConduct(c), c.name).toBe("clean");
    expect(seen).toEqual({ illegal: 0, reposted: 0, stolen: 0 });
    for (const l of w.loads.values()) expect(l.doubleBroker ?? null).toBeNull();
  }, 600_000);

  it("the game's own bots in a world without the switch, the same days: corner-cutters and outlaws at work", () => {
    const w = newWorld(25, applyLevers(OFF, OPEN), "test");
    const seen = watch(w, 60);
    const kinds = new Set(w.companies.map((c) => botConduct(c)));
    expect(kinds.has("cutter") && kinds.has("outlaw")).toBe(true);
    expect(seen.illegal).toBeGreaterThan(0);
    expect(seen.reposted).toBeGreaterThan(0);
  }, 600_000);
});

describe("the page's words on who else is in the world", () => {
  it("the safety card's line under the choices reads true in each world", () => {
    expect(policyOthers(newWorld(31, ON, "shared"))).toBe(POLICY.others.people);
    expect(policyOthers(newWorld(31, ON, "test"))).toBe(POLICY.others.standIns);
    expect(policyOthers(newWorld(31, OFF, "shared"))).toBe(POLICY.others.game);
    expect(policyOthers(newWorld(31, OFF, "test"))).toBe(POLICY.others.game);
    expect(POLICY.others.game).toBe("The game's own companies choose from the same options.");
    expect(POLICY.others.standIns).toBe("The stand-in companies choose from the same options, and all of them keep to the law.");
  }, 120_000);

  /** The Company page as a test world's page draws it: its words, the safety card's line among them. */
  async function companyPage(g: TestGame): Promise<string> {
    const was = S.game;
    S.game = g as never;
    try {
      return await withMiniDom(async (root) => {
        draw(root, h(Company, null));
        await settle();
        return (root.textContent ?? "").replace(/\s+/g, " ");
      });
    } finally {
      S.game = was;
    }
  }

  it("the safety card says it as the Company page draws it: the stand-in companies in a test world, people's in a world without stand-ins", async () => {
    const g = await TestGame.create(undefined, undefined, 4_212, ON);
    expect(g.join("Record Card Freight", "oo", "DAL")).not.toBeNull();
    const text = await companyPage(g);
    expect(text).toContain(`${POLICY.record} ${POLICY.others.standIns}`);
    expect(text).not.toContain(POLICY.others.people);
    expect(text).not.toContain(POLICY.others.game);
    // World.standIns is made only in a test world (game.ts openingPopulation); without it the card reads a world of
    // people's companies, as the shared world's does.
    const standIns = g.w.standIns;
    try {
      delete g.w.standIns;
      expect(await companyPage(g)).toContain(`${POLICY.record} ${POLICY.others.people}`);
    } finally {
      g.w.standIns = standIns;
    }
  }, 120_000);

  it("a test world opened with no stand-ins shows the stand-ins' line, and its stand-ins arrive as the month begins", async () => {
    const cfg = applyLevers(ON, { "population.humansOnly.standIns": 0, "population.humansOnly.standInsPerMonth": 10, "population.humansOnly.standInsCap": 400 });
    const g = await TestGame.create(undefined, undefined, 4_213, cfg);
    expect(g.w.companies).toEqual([]);
    expect(g.w.standIns).toEqual({ arrived: 0, days: [] });
    expect(g.join("Alone Freight", "oo", "DAL")).not.toBeNull();
    expect(await companyPage(g)).toContain(`${POLICY.record} ${POLICY.others.standIns}`);
    while (dayOf(g.w.t, g.w.cfg) < 30) g.stepHour();
    expect(g.w.standIns!.arrived).toBe(10);
    expect(g.w.companies.filter((c) => !c.human).length).toBe(10);
    expect(await companyPage(g)).toContain(`${POLICY.record} ${POLICY.others.standIns}`);
  }, 180_000);
});

describe("nor by a brokerage, a speculator's wallet or broker entry", () => {
  /** Each case twice from the same seed: with the switch on, and switched off once the world has opened (the control). */
  const flip = (w: World) => (w.cfg = applyLevers(w.cfg, { "population.humansOnly.enabled": false }));

  it("a stand-in forms no brokerage, with the cash to and every bot chosen to", () => {
    const cfg = applyLevers(ON, { "brokerage.bots.share": 1, "brokerage.bots.fromDay": 0, "unlockLadder.enabled": false });
    const formed = (on: boolean): number => {
      const w = newWorld(21, cfg, "test");
      if (!on) flip(w);
      for (const c of w.companies) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 2_000_000, "test");
      const n = w.companies.length;
      for (let h = 0; h < 2 * 24; h++) stepHour(w, ruleBotHook);
      return w.companies.slice(n).filter((c) => c.role === "broker").length;
    };
    expect(formed(false)).toBeGreaterThan(0);
    expect(formed(true)).toBe(0);
  }, 120_000);

  it("no speculator's wallet comes with the token's launch", () => {
    const cfg = applyLevers(ON, { "adversaries.enabled": true, "adversaries.momentum.wallets": 3, "adversaries.crowd.wallets": 4, "adversaries.whale.usd": 50_000, "token.betaYears": 0.02 });
    const wallets = (on: boolean): number => {
      const w = newWorld(22, cfg, "shared");
      if (!on) flip(w);
      for (let h = 0; h < 14 * 24; h++) stepHour(w, ruleBotHook);
      expect(w.token.launchDay).not.toBeNull();
      return w.companies.filter((c) => c.role === "holder").length;
    };
    expect(wallets(false)).toBe(3 + 4 + 1);
    expect(wallets(true)).toBe(0);
  }, 120_000);

  it("no brokerage founded by broker entry opens", () => {
    const opened = (on: boolean): number => {
      const w = newWorld(23, ON, "test");
      for (let h = 0; h < 8 * 24; h++) stepHour(w, ruleBotHook);
      expect(w.brokerEntry).toBeDefined();
      if (!on) flip(w);
      const day = dayOf(w.t, w.cfg);
      w.brokerEntry!.entrants.push({ founded: day - 30, opens: day });
      const n = w.companies.length;
      for (let h = 0; h < 24; h++) stepHour(w, ruleBotHook);
      return w.companies.slice(n).filter((c) => c.role === "broker").length;
    };
    expect(opened(false)).toBe(1);
    expect(opened(true)).toBe(0);
  }, 120_000);
});

describe("a test world's stand-ins arriving", () => {
  const ARRIVE = applyLevers(ON, { "population.humansOnly.standIns": 6, "population.humansOnly.standInsPerMonth": 4, "population.humansOnly.standInsCap": 12 });
  /** Steps a world until game day `days` begins, with the companies' count after each day (a month's arrivals come as day 30, 60, ... begins). */
  function run(w: World, days: number): number[] {
    const count: number[] = [];
    while (dayOf(w.t, w.cfg) < days) {
      const d = dayOf(w.t, w.cfg);
      stepHour(w, ruleBotHook);
      if (dayOf(w.t, w.cfg) !== d) count[d] = w.companies.length;
    }
    return count;
  }
  const based = (w: World) => START.map((id) => w.trucks.filter((t) => t.status !== "retired" && w.net.hubs[w.companies[t.companyId - 1]!.homeHub]!.id === id).length);
  const withTruck = (w: World) => w.companies.filter((c) => !c.human && w.trucksByCompany.get(c.id)!.some((t) => t.status !== "retired")).length;

  it("standInsPerMonth arrive at the start of each game month while fewer than standInsCap have a truck, each where the fewest trucks are based", () => {
    const w = newWorld(8, ARRIVE, "test");
    expect(w.standIns).toEqual({ arrived: 0, days: [] });
    const before = run(w, 29);
    expect(before.every((n) => n === 6)).toBe(true);
    const once = run(w, 30);
    expect(once[29]).toBe(10);
    expect(w.standIns!.days).toEqual([30, 30, 30, 30]);
    const b = based(w);
    expect(Math.max(...b) - Math.min(...b)).toBeLessThanOrEqual(1);
    for (const c of w.companies) expect(START).toContain(w.net.hubs[c.homeHub]!.id);
    const working = withTruck(w);
    const later = run(w, 60);
    expect(later.slice(30, 59).every((n) => n === 10)).toBe(true);
    expect(w.standIns!.arrived).toBe(4 + Math.min(4, 12 - working));
    expect(withTruck(w)).toBeLessThanOrEqual(12);
    for (const c of w.companies) expect(w.trucksByCompany.get(c.id)!.filter((t) => t.status !== "retired").length).toBeLessThanOrEqual(1);
  }, 120_000);

  it("are the same from the same seed", () => {
    const a = newWorld(9, ARRIVE, "test");
    const b = newWorld(9, ARRIVE, "test");
    run(a, 31);
    run(b, 31);
    const who = (w: World) => w.companies.map((c) => `${c.name}@${w.net.hubs[c.homeHub]!.id}:${c.strategy}`);
    expect(who(a)).toEqual(who(b));
    expect(who(a).length).toBe(10);
  }, 120_000);

  it("a world saved mid-month comes back with its stand-ins and their profiles, and the same arrive after as from the seed", () => {
    const cfg = applyLevers(ARRIVE, { "population.humansOnly.standInsCap": 30 });
    const whole = (w: World) => encodeWorld(w, botState(w));
    const straight = newWorld(10, cfg, "test");
    run(straight, 95);
    const saved = newWorld(10, cfg, "test");
    run(saved, 45);
    expect(saved.standIns!.days).toEqual([30, 30, 30, 30]);
    // The page's copy of a world (cuts.ts): the world and the bots' state beside it, read back onto the seed's network.
    const fresh = newWorld(10, cfg, "test");
    const { w: back, extras } = decodeWorld(encodeWorld(saved, cutExtras(saved)), { cfg: fresh.cfg, net: fresh.net, feeds: fresh.feeds });
    restoreCutExtras(back, extras as CutExtras);
    expect(back.standIns).toEqual(saved.standIns);
    expect(botState(back).profiles.map(([id]) => id)).toEqual(back.companies.map((c) => c.id));
    expect(botState(back)).toEqual(botState(saved));
    run(back, 95);
    const after = back.standIns!.days.filter((d) => d > 45);
    expect(after.length).toBeGreaterThan(0);
    expect(back.standIns).toEqual(straight.standIns);
    const who = (w: World) => w.companies.map((c) => `${c.name}@${w.net.hubs[c.homeHub]!.id}:${c.strategy}`);
    expect(who(back)).toEqual(who(straight));
    expect(whole(back)).toBe(whole(straight));
  }, 180_000);

  it("a world saved as a month begins comes back with that day's arrivals, the same arrive after, and none twice", () => {
    const cfg = applyLevers(ARRIVE, { "population.humansOnly.standInsCap": 30 });
    const whole = (w: World) => encodeWorld(w, botState(w));
    const straight = newWorld(10, cfg, "test");
    run(straight, 65);
    const saved = newWorld(10, cfg, "test");
    run(saved, 30);
    // Day 30's first minute: the month's arrivals came with the midnight step, so the copy holds them.
    expect(saved.t).toBe(30 * cfg.time.gameMinutesPerDay);
    expect(saved.standIns!.days).toEqual([30, 30, 30, 30]);
    const fresh = newWorld(10, cfg, "test");
    const { w: back, extras } = decodeWorld(encodeWorld(saved, cutExtras(saved)), { cfg: fresh.cfg, net: fresh.net, feeds: fresh.feeds });
    restoreCutExtras(back, extras as CutExtras);
    expect(back.standIns).toEqual(saved.standIns);
    // Every stand-in's one-truck mark comes back with the bots' state.
    expect(botState(back).profiles.map(([, p]) => (p as { standIn?: boolean }).standIn)).toEqual(back.companies.map(() => true));
    run(back, 65);
    expect(back.standIns!.days.filter((d) => d === 30).length).toBe(4);
    expect(back.standIns!.days.filter((d) => d === 60).length).toBeGreaterThan(0);
    expect(back.standIns).toEqual(straight.standIns);
    expect(whole(back)).toBe(whole(straight));
  }, 180_000);

  it("never in the shared world, nor with the switch off", () => {
    const shared = newWorld(8, ARRIVE, "shared");
    expect(shared.standIns).toBeUndefined();
    run(shared, 31);
    expect(shared.companies.length).toBe(0);
    expect(newWorld(8, OFF, "test").standIns).toBeUndefined();
  }, 120_000);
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

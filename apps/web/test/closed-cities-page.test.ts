import "./seed.js";
import { MAP_OPENS } from "../../../packages/engine/test/freight-ways.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { companyAccount, dailyOpenMap, emptyMiles, facilityOutlook, hubMiles, hubOpen, payingMoves, placeOfHub, siteHub, type Company, type Load, type Truck } from "@lanes/engine";
import { CLOSED } from "../src/copy.js";
import { exitsFor, orderMissAt, otherMarket, paysFrom } from "../src/exits.js";
import { GAME_CONFIG, joinCompany, newWorld, TestGame } from "../src/game.js";
import { runWhyWords } from "../src/limitsui.js";
import { idleWhy, openLoadsAt } from "../src/logic.js";
import { bestMarkets, sendWhy } from "../src/marketlens.js";
import { S } from "../src/state.js";
import { RunHere } from "../src/ui/CityPane.js";
import { Business } from "../src/ui/panels/Business.js";
import { Dealer } from "../src/ui/panels/Dealer.js";
import { Fleet } from "../src/ui/panels/Fleet.js";
import { faults } from "./helpguard.js";
import { all, draw, type MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * A city the map hasn't opened yet (freight.openMap) on the page: never offered for what the engine refuses there. The
 * city pane says so in place of Send to, with what opens a city; the business picker keeps it, marked, its Open buttons
 * shut and saying why; the Truck card's Send to, the ways out, the best markets and the dealer's facility sites leave it
 * out. The page's copy of the dispatcher's targets (exits.ts) reads the open starters and names a closed hub's miss as
 * the engine does. With the map off, every list is as before.
 */
const ON = applyLevers(GAME_CONFIG, {
  "population.humansOnly.enabled": true,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  ...MAP_OPENS,
});

let g: TestGame;
let c: Company;
let t: Truck;
const hub = (id: string) => g.w.net.hubs.findIndex((x) => x.id === id);
const name = (i: number) => g.w.net.hubs[i]!.name;
const closed = () => g.w.net.hubs.map((_, i) => i).filter((i) => !hubOpen(g.w, i));
/** Runs `body` with the world's rules moved by these levers, then puts them back. */
function withRules<T>(levers: Record<string, unknown>, body: () => T): T {
  const was: EconomyConfig = g.w.cfg;
  g.w.cfg = applyLevers(was, levers);
  try {
    return body();
  } finally {
    g.w.cfg = was;
  }
}
const keyed = (root: MiniEl, key: string) => all(root).filter((e) => e.getAttribute("data-help") === key);

const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const was = { game: S.game, selTruck: S.selTruck };

beforeAll(async () => {
  g = await TestGame.create(undefined, undefined, 7_007, ON);
  c = g.join("Shut Door Freight", "oo", "DAL")!;
  g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 2_000_000, "test");
  t = g.w.trucksByCompany.get(c.id)![0]!;
  const gl = globalThis as Record<string, unknown>;
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in gl)) gl[k] = class {};
}, 120_000);
afterEach(() => {
  S.game = g as never;
  S.selTruck = t.id;
});
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = was.game;
  S.selTruck = was.selTruck;
});

describe("a closed city is never offered for what the engine refuses", () => {
  it("the city pane: no Send to a closed city, its line says why and what opens one; an open city keeps it", async () => {
    S.game = g as never;
    S.selTruck = t.id;
    expect(t.status).toBe("idle");
    expect(closed().length).toBeGreaterThan(0);
    await withMiniDom(async (root) => {
      for (const i of closed()) {
        expect(sendWhy(g.w, t, i)).toBe("closed");
        draw(root, h(RunHere, { hub: i }));
        await settle();
        expect(keyed(root, "city.sendTo"), name(i)).toEqual([]);
        expect(root.textContent).toBe(`${CLOSED.noRun(name(i))} ${CLOSED.opens}`);
      }
      draw(root, h(RunHere, { hub: hub("HOU") }));
      await settle();
      expect(keyed(root, "city.sendTo").length).toBe(1);
      expect(faults(root)).toEqual([]);
    });
  });

  it("the Truck card's Send to lists open cities only, of the nearest that would list closed ones", async () => {
    S.game = g as never;
    const near = g.w.net.hubs.map((_, i) => i).filter((i) => i !== t.hub).sort((a, b) => hubMiles(g.w, t.hub, a) - hubMiles(g.w, t.hub, b)).slice(0, 14);
    expect(near.some((i) => !hubOpen(g.w, i))).toBe(true);
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(Fleet, null));
      await settle();
      const select = keyed(root, "truck.sendSelect")[0]!;
      expect(select).toBeTruthy();
      const options = all(select).filter((e) => e.localName === "option").map((e) => Number(e.getAttribute("value")));
      expect(options.length).toBeGreaterThan(0);
      for (const i of options) expect(hubOpen(g.w, i), name(i)).toBe(true);
      for (const b of keyed(root, "truck.sendTo")) expect(closed().map(name)).not.toContain(b.getAttribute("data-help-arg"));
    });
  });

  it("the ways out and the best markets leave closed cities out, where the loads near one would count for it", () => {
    S.game = g as never;
    for (const e of exitsFor(g.w, c, t)) expect(hubOpen(g.w, e.hub), name(e.hub)).toBe(true);
    for (const p of bestMarkets(g.w, c, t, t.trailer, 10)) expect(hubOpen(g.w, p.m.i), name(p.m.i)).toBe(true);
    // With the dispatcher's limits off a hub's count is the board's within 300 miles of it: a closed city beside an open
    // one counts the open one's loads, and still isn't a way out.
    withRules({ "dispatcher.limits.enabled": false }, () => {
      const counted = closed().filter((i) => hubMiles(g.w, t.hub, i) <= 600 && (paysFrom(g.w, c, t, i) ?? 0) > 0);
      expect(counted.length).toBeGreaterThan(0);
      for (const e of exitsFor(g.w, c, t)) expect(hubOpen(g.w, e.hub), name(e.hub)).toBe(true);
    });
  });

  it("the dealer's facility sites are open cities, and the list says so; with the map off the best sites would be closed ones", async () => {
    S.game = g as never;
    const types = ["warehouse", "coldStorage", "factory"] as const;
    const top = () => types.flatMap((ty) => g.w.net.hubs.map((_, i) => ({ i, n: facilityOutlook(g.w, ty, i, 0).loadsPerRound })).sort((a, b) => b.n - a.n).slice(0, 3).map((x) => x.i));
    const shut = closed();
    expect(withRules({ "freight.openMap.enabled": false }, top).some((i) => shut.includes(i))).toBe(true);
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(Dealer, null));
      await settle();
      const sites = keyed(root, "dealer.facility").map((b) => b.getAttribute("data-help-arg"));
      expect(sites.length).toBe(9);
      for (const s of sites) expect(shut.map(name)).not.toContain(s);
      expect(root.textContent).toContain(`${CLOSED.openOnly} ${CLOSED.opens}`);
      expect(faults(root)).toEqual([]);
    });
  });

  it("the business picker marks a closed city; picked, its Open and Build buttons are shut and say why", async () => {
    S.game = g as never;
    const lax = hub("LAX");
    // The sites near Los Angeles and Dallas for sale, so each has its Build.
    const forSale = g.w.sites.filter((s) => [lax, c.homeHub].includes(siteHub(g.w, s)) && s.businessId === 0);
    const was = forSale.map((s) => s.open);
    for (const s of forSale) s.open = true;
    const builds = (root: MiniEl) => keyed(root, "business.build");
    try {
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(Business, null));
      await settle();
      const select = keyed(root, "business.city")[0]!;
      const options = all(select).filter((e) => e.localName === "option");
      expect(options.length).toBe(g.w.net.hubs.length);
      for (const o of options) {
        const i = Number(o.getAttribute("value"));
        expect(o.textContent).toBe(hubOpen(g.w, i) ? name(i) : CLOSED.option(name(i)));
      }
      // Home first: open, so no Open or Build button says the city is closed.
      const opens = () => [...keyed(root, "business.open"), ...keyed(root, "business.openNow")];
      expect(opens().length).toBeGreaterThan(0);
      expect(builds(root).length).toBeGreaterThan(0);
      for (const b of [...opens(), ...builds(root)]) expect(b.getAttribute("data-help-shut")).not.toBe(CLOSED.shutWhy(name(c.homeHub)));
      expect(root.textContent).not.toContain(CLOSED.noBusiness(name(c.homeHub)));
      // Los Angeles, closed.
      (select as unknown as { value: string }).value = String(lax);
      press(select, "change");
      await settle();
      expect(opens().length).toBeGreaterThan(0);
      for (const b of opens()) {
        // Shut, and in the keyboard's reach so its reason shows at focus (ui/bits.tsx Btn): aria-disabled, not disabled.
        expect(b.getAttribute("aria-disabled")).toBe("true");
        expect(b.getAttribute("data-help-shut")).toBe(CLOSED.shutWhy("Los Angeles"));
        expect(b.textContent).toBe(CLOSED.shut);
      }
      expect(builds(root).length).toBeGreaterThan(0);
      for (const b of builds(root)) {
        // Shut, and in the keyboard's reach so its reason shows at focus (ui/bits.tsx Btn): aria-disabled, not disabled.
        expect(b.getAttribute("aria-disabled")).toBe("true");
        expect(b.getAttribute("data-help-shut")).toBe(CLOSED.shutWhy("Los Angeles"));
        expect(b.textContent).toBe(CLOSED.shut);
      }
      expect(keyed(root, "business.openUsd")).toEqual([]);
      expect(keyed(root, "business.buildUsd")).toEqual([]);
      expect(root.textContent).toContain(`${CLOSED.noBusiness("Los Angeles")} ${CLOSED.opens}`);
      expect(faults(root)).toEqual([]);
    });
    } finally {
      forSale.forEach((s, i) => (s.open = was[i]!));
    }
  });

  it("the reason a truck sits names the nearest freight at an open city only, where the board would name a closed one", () => {
    S.game = g as never;
    const orders = c.orders;
    const hand = c.firstHandBidDay;
    // The ranking the reason uses (logic.tsx idleWhy): loads of the truck's trailer at a hub within 800 miles, less the run.
    const rank = (open: boolean) =>
      g.w.net.hubs
        .map((_, i) => ({ i, mi: hubMiles(g.w, t.hub, i), n: openLoadsAt(i).filter((l) => l.equipment === t.trailer).length }))
        .filter((x) => x.i !== t.hub && x.n > 0 && x.mi <= 800 && (!open || hubOpen(g.w, x.i)))
        .sort((a, b) => b.n - b.mi / 200 - (a.n - a.mi / 200))[0]?.i;
    // Nothing in the dispatcher's reach: an order that runs no miles empty, and the loads at the truck's own place set aside.
    const aside: Load[] = [...g.w.loads.values()].filter((l) => l.status === "open" && l.equipment === t.trailer && emptyMiles(g.w, c, t.place, l.originPlace) <= 0);
    const best = rank(true);
    try {
      c.orders = [{ kind: "bid", maxDeadheadMi: 0, price: { mode: "breakEvenPlus", pct: 0.1 } }];
      c.firstHandBidDay = 0;
      for (const l of aside) l.status = "assigned";
      expect(best).toBeDefined();
      expect(idleWhy(t).why).toContain(` in ${name(best!)}, `);
      // That city closed with its loads still on the board, as a city closed in a world switched on with freight there: the
      // board alone would still name it, and the reason names an open city in its place, or none.
      g.w.openMap!.open[best!] = false;
      expect(rank(false)).toBe(best);
      const why = idleWhy(t).why;
      expect(why).not.toContain(name(best!));
      const next = rank(true);
      if (next !== undefined) expect(why).toContain(` in ${name(next)}, `);
    } finally {
      g.w.openMap!.open[best!] = true;
      for (const l of aside) l.status = "open";
      c.orders = orders;
      c.firstHandBidDay = hand;
    }
  });

  it("the page's copy of the dispatcher's targets: a named closed hub is missed as closed, the nearest-starter order reads open starters", () => {
    S.game = g as never;
    const orders = c.orders;
    try {
      c.orders = [{ kind: "reposition", afterIdleRounds: 0, to: { hubId: "LAX" } }];
      const m = payingMoves(g.w, c, t);
      expect(otherMarket(g.w, c, t, m)).toBeNull();
      const x = orderMissAt(g.w, c, t, m);
      expect(x).toEqual({ why: "closed", hub: hub("LAX") });
      expect(runWhyWords(g.w, x, false)).toMatch(/^Los Angeles.* isn't open yet: the map opens the next city once the trucks fill the open ones$/);
    } finally {
      c.orders = orders;
    }
    // A company standing at an open city that isn't a starter, whose nearest starter is closed.
    const w = newWorld(7_008, ON, "shared");
    dailyOpenMap(w, 0);
    const near = (from: number, pool: readonly number[]) => pool.reduce((a, b) => (hubMiles(w, from, b) < hubMiles(w, from, a) ? b : a));
    const from = w.net.hubs.map((_, i) => i).find((i) => !w.net.starterIdx.includes(i) && !hubOpen(w, near(i, w.net.starterIdx)))!;
    w.openMap!.open[from] = true;
    const co = joinCompany(w, "u-near", "Starter Run Freight", "DAL")!;
    const tr = w.trucksByCompany.get(co.id)![0]!;
    tr.hub = tr.targetHub = from;
    tr.place = tr.targetPlace = placeOfHub(from);
    co.orders = [{ kind: "reposition", afterIdleRounds: 0, to: "nearestStarterHub" }];
    const open = w.net.starterIdx.filter((i) => hubOpen(w, i));
    const m = payingMoves(w, co, tr);
    expect(orderMissAt(w, co, tr, m).hub).toBe(near(from, open));
    expect([null, near(from, open)]).toContain(otherMarket(w, co, tr, m));
  });
});

describe("with the map off, every list is as before", () => {
  it("no city is closed: Send to is offered, the picker is plain, the facility sites carry no note", async () => {
    S.game = g as never;
    S.selTruck = t.id;
    const rules = g.w.cfg;
    g.w.cfg = applyLevers(rules, { "freight.openMap.enabled": false });
    try {
      expect(sendWhy(g.w, t, hub("LAX"))).toBeNull();
      await withMiniDom(async (root) => {
        paperCanvas();
        draw(root, h(RunHere, { hub: hub("LAX") }));
        await settle();
        expect(keyed(root, "city.sendTo").length).toBe(1);
        draw(root, h(Business, null));
        await settle();
        for (const o of all(keyed(root, "business.city")[0]!).filter((e) => e.localName === "option")) expect(o.textContent).not.toMatch(/(not|n't) open yet/);
        draw(root, h(Dealer, null));
        await settle();
        expect(root.textContent).not.toContain(CLOSED.openOnly);
      });
    } finally {
      g.w.cfg = rules;
    }
  });
});

import "./seed.js";
import { MAP_OPENS } from "../../../packages/engine/test/freight-ways.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { closedHubRefusal, companyAccount, followFactor, hubOpen, type Company, type Load, type World } from "@lanes/engine";
import { hubs as HUBS } from "@lanes/data";
import { starterBreakEven } from "../src/breakeven.js";
import { vetPoster } from "../src/board.js";
import { ANSWER, CLOSED, FIRST_ENTRY, homeLine, NAMING, standInsArrive, standInsSaid, WALL } from "../src/copy.js";
import { GOALS } from "../src/copy-goals.js";
import { PENDING } from "../src/copy-pending.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { helpLine } from "../src/helplines.js";
import { allFine, allThin, seasonMeasure, shippersPost } from "../src/hubcard.js";
import { bandQuarter, hotShown, markets, quarterOf, rankMarkets, type Market } from "../src/marketlens.js";
import { hubWithState } from "../src/limitsui.js";
import { nextDoor } from "../src/neargoals.js";
import { S } from "../src/state.js";
import { TABS } from "../src/tabs.js";
import { glossary } from "../src/wiki/glossary.js";
import { wikiArticles } from "../src/wiki/site.js";
import { ChooseHub, ringedHubs } from "../src/ui/ChooseHub.js";
import { marketEq, viewMarkets } from "../src/marketlens.js";
import { CityPane } from "../src/ui/CityPane.js";
import { LENS_KEY, LensKey } from "../src/ui/LensKey.js";
import { CityList } from "../src/ui/More.js";
import { lessonById } from "../src/school/catalog.js";
import { OPEN_CONFIG } from "./gamerun.js";
import { faults } from "./helpguard.js";
import { all, draw, type MiniEl, paperCanvas, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P86, part A: a new world of people's companies on the page. The season measure reads the hub's freight against
 * what its shippers post now (freight.followTrucks), as before with the switch off; Julia's three are open cities and her
 * line says so where all three are thin. All hubs and More's city list put the open cities first and mark the closed ones
 * without a loads count or season line; a closed city's card leads with the engine's words on what opens it and shows no
 * market facts. The lens's key names the closed cities' mark. Every count of a test world's stand-ins says how many arrive
 * each game month while some do. The vetting lines name a load's shipper where it has no broker, and the next door's line
 * names who vets in a world with no game brokers. The Logbook's teaser names no date. Each switch both ways.
 */
const ON = applyLevers(GAME_CONFIG, {
  "population.humansOnly.enabled": true,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  ...MAP_OPENS,
});

let pre: TestGame;
let co: TestGame;
let c: Company;
const keyed = (root: MiniEl, key: string) => all(root).filter((e) => e.getAttribute("data-help") === key);
/** Runs `body` with this world's rules moved by these levers, then puts them back. */
function withRules<T>(w: World, levers: Record<string, unknown>, body: () => T): T {
  const was: EconomyConfig = w.cfg;
  w.cfg = applyLevers(was, levers);
  try {
    return body();
  } finally {
    w.cfg = was;
  }
}
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const KEEP = ["game", "entry", "tab", "sheet", "selHub", "cityView", "townView"] as const;
const bag = S as unknown as Record<string, unknown>;
const saved = Object.fromEntries(KEEP.map((k) => [k, structuredClone(bag[k] ?? null)]));
const savedGame = S.game;

beforeAll(async () => {
  pre = await TestGame.create(undefined, undefined, 8_686, ON);
  co = await TestGame.create(undefined, undefined, 8_687, ON);
  c = co.join("Open Door Freight", "oo", "DAL")!;
  co.w.ledger.post(co.w.t, "faucet:test", companyAccount(c.id), 2_000_000, "test");
  const gl = globalThis as Record<string, unknown>;
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in gl)) gl[k] = class {};
}, 180_000);
afterEach(() => {
  for (const k of KEEP) if (k !== "game") bag[k] = structuredClone(saved[k]);
});
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = savedGame;
});
function choosing(stage: "home" | "all" | "card", hub: number | null = null): World {
  S.game = pre as never;
  S.entry = { ...S.entry, stage, hub, rings: null };
  return pre.w;
}

/** The season measure as the page read it before freight.followTrucks: good loads per round of the hub's base van freight. */
function baseMeasure(w: World, hub: number): number {
  let good = 0;
  for (const l of w.loads.values()) if (l.status === "open" && l.equipment === "van" && l.origin === hub && l.ceiling / starterBreakEven(w, hub, l) - 1 >= w.cfg.ui.season.margin) good++;
  const f = w.cfg.freight;
  const total = w.net.hubs.reduce((a, x) => a + x.weight, 0);
  const x = w.net.hubs[hub]!;
  const base = ((f.baseLoadsPerRound * x.weight) / total) * f.equipmentShare.van * x.imbalance.van;
  return base > 0 ? good / base : 0;
}

describe("A1: the season measure and Julia's three", () => {
  it("reads a hub's van freight against the vans' loads its shippers post now; with freight.followTrucks off, exactly as before", async () => {
    const off = await TestGame.create(undefined, undefined, 8_686, applyLevers(ON, { "freight.followTrucks.enabled": false }));
    for (let i = 0; i < off.w.net.hubs.length; i++) {
      expect(shippersPost(off.w, i, "van")).toBe(1);
      expect(seasonMeasure(off.w, i)).toBe(baseMeasure(off.w, i));
    }
    const w = pre.w;
    let scaled = 0;
    for (let i = 0; i < w.net.hubs.length; i++) {
      expect(shippersPost(w, i, "van")).toBe(followFactor(w, i, "van"));
      if (!hubOpen(w, i)) {
        expect(shippersPost(w, i, "van")).toBe(0);
        expect(seasonMeasure(w, i)).toBe(0);
        continue;
      }
      const k = followFactor(w, i, "van");
      expect(k).toBeGreaterThan(0);
      if (k !== 1) scaled++;
      expect(seasonMeasure(w, i)).toBeCloseTo(baseMeasure(w, i) / k, 9);
    }
    expect(scaled).toBeGreaterThan(0);
  }, 120_000);

  it("the three are open starters; where all three are thin she says so, where all are good that they have freight, else that they are the best there is", async () => {
    const w = choosing("home");
    const three = ringedHubs();
    expect(three.length).toBe(3);
    for (const i of three) {
      expect(hubOpen(w, i)).toBe(true);
      expect(HUBS.find((x) => x.id === w.net.hubs[i]!.id)!.isStarter).toBe(true);
    }
    await withMiniDom(async (root) => {
      paperCanvas();
      withRules(w, { "ui.season.thinUnder": 1e9 }, () => {
        expect(allThin(w, three)).toBe(true);
        draw(root, h(ChooseHub, null));
      });
      await settle();
      expect(root.textContent).toContain(FIRST_ENTRY.pickThin);
      expect(root.textContent).not.toContain(FIRST_ENTRY.pick);
      withRules(w, { "ui.season.thinUnder": -1, "ui.season.fineFrom": -1 }, () => {
        expect(allThin(w, three)).toBe(false);
        expect(allFine(w, three)).toBe(true);
        draw(root, h(ChooseHub, null));
      });
      await settle();
      expect(root.textContent).toContain(FIRST_ENTRY.pick);
      expect(root.textContent).not.toContain(FIRST_ENTRY.pickThin);
      expect(root.textContent).not.toContain(FIRST_ENTRY.pickMixed);
      // Mixed: some under good and not all thin. She names them the best there is, and doesn't say she checked.
      withRules(w, { "ui.season.thinUnder": -1, "ui.season.fineFrom": 1e9 }, () => {
        expect(allThin(w, three)).toBe(false);
        expect(allFine(w, three)).toBe(false);
        draw(root, h(ChooseHub, null));
      });
      await settle();
      expect(root.textContent).toContain(FIRST_ENTRY.pickMixed);
      expect(root.textContent).not.toContain(FIRST_ENTRY.pick);
      expect(root.textContent).not.toContain("I checked");
      expect(faults(root)).toEqual([]);
    });
    expect(allThin(w, [])).toBe(false);
    expect(allFine(w, [])).toBe(false);
  });

  it("her thin line is calm, has no figure in it and promises no wait: the paying loads are few and go fast", () => {
    expect(FIRST_ENTRY.pickThin).not.toMatch(/\d/);
    expect(FIRST_ENTRY.homeThin).not.toMatch(/\d/);
    expect(FIRST_ENTRY.pickThin).toContain("There aren't many loads that pay well, and they go fast");
    expect(FIRST_ENTRY.pickThin).not.toMatch(/wait/i);
    expect(homeLine(ON, true)).toContain("any starter city that's open today");
    // With every city open she has the same calm line, and every starter is a home.
    expect(homeLine(OPEN_CONFIG, true)).not.toMatch(/\d|open today|wait/i);
    expect(homeLine(OPEN_CONFIG, true)).toContain("You can start in any starter city, and every city shows you its freight.");
  });
});

describe("A2: All hubs and More's city list, open cities first", () => {
  it("All hubs: the open cities, then the closed ones by name, each marked, with no season line", async () => {
    const w = choosing("all");
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(ChooseHub, null));
      await settle();
      const rows = all(root).filter((e) => ["hub.row", "hub.rowClosed"].includes(e.getAttribute("data-help") ?? ""));
      expect(rows.length).toBe(w.net.hubs.length);
      const idx = rows.map((r) => w.net.hubs.findIndex((x) => x.name === r.getAttribute("data-help-arg")));
      const firstShut = idx.findIndex((i) => !hubOpen(w, i));
      expect(firstShut).toBeGreaterThan(0);
      for (const i of idx.slice(0, firstShut)) expect(hubOpen(w, i)).toBe(true);
      const shut = idx.slice(firstShut);
      for (const i of shut) expect(hubOpen(w, i)).toBe(false);
      const names = shut.map((i) => w.net.hubs[i]!.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      rows.slice(firstShut).forEach((r, n) => {
        expect(r.textContent).toBe(CLOSED.option(names[n]!));
        // Its own help line: what a closed card shows, not the market's facts.
        expect(r.getAttribute("data-help")).toBe("hub.rowClosed");
      });
      for (const r of rows.slice(0, firstShut)) expect(r.getAttribute("data-help")).toBe("hub.row");
      const said = helpLine("hub.rowClosed", names[0]!);
      expect(said).toBe(`Opens ${names[0]}'s card: what it takes to open this city, and the closest open cities by road.`);
      expect(said!.length).toBeLessThanOrEqual(140);
      expect(faults(root)).toEqual([]);
    });
  });

  it("with the map off, no row is marked closed", async () => {
    const w = choosing("all");
    await withMiniDom(async (root) => {
      paperCanvas();
      withRules(w, { "freight.openMap.enabled": false }, () => draw(root, h(ChooseHub, null)));
      await settle();
      expect(keyed(root, "hub.row").length).toBe(w.net.hubs.length);
      expect(keyed(root, "hub.rowClosed")).toEqual([]);
      expect(root.textContent).not.toContain(CLOSED.option(""));
    });
  });

  it("More's city list: home, the open cities by name, then the closed ones by name with no loads count", async () => {
    S.game = co as never;
    const w = co.w;
    await withMiniDom(async (root) => {
      draw(root, h(CityList, null));
      await settle();
      const rows = keyed(root, "more.cityRow");
      expect(rows.length).toBe(w.net.hubs.length);
      const idx = rows.map((r) => w.net.hubs.findIndex((_, i) => hubWithState(w, i) === r.getAttribute("data-help-arg")));
      expect(idx[0]).toBe(c.homeHub);
      const rest = idx.slice(1);
      const firstShut = rest.findIndex((i) => !hubOpen(w, i));
      expect(firstShut).toBeGreaterThanOrEqual(0);
      const open = rest.slice(0, firstShut);
      const shut = rest.slice(firstShut);
      for (const i of open) expect(hubOpen(w, i)).toBe(true);
      for (const i of shut) expect(hubOpen(w, i)).toBe(false);
      for (const part of [open, shut]) {
        const names = part.map((i) => hubWithState(w, i));
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      }
      rows.slice(1 + firstShut).forEach((r, n) => {
        expect(r.textContent).toBe(CLOSED.option(hubWithState(w, shut[n]!)));
        expect(all(r).some((e) => e.getAttribute("class") === "cblistsign")).toBe(false);
      });
      for (const r of rows.slice(0, 1 + firstShut)) expect(all(r).some((e) => e.getAttribute("class") === "cblistsign")).toBe(true);
    });
  });

  it("with the map off, every city has its count and the list is by name after home", async () => {
    S.game = co as never;
    const w = co.w;
    await withMiniDom(async (root) => {
      withRules(w, { "freight.openMap.enabled": false }, () => draw(root, h(CityList, null)));
      await settle();
      const rows = keyed(root, "more.cityRow");
      const names = rows.slice(1).map((r) => r.getAttribute("data-help-arg")!);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
      for (const r of rows) {
        expect(all(r).some((e) => e.getAttribute("class") === "cblistsign")).toBe(true);
        expect(r.textContent).not.toContain(CLOSED.option(""));
      }
    });
  });
});

describe("A3: a closed city's card", () => {
  const closedStarter = (w: World) => w.net.hubs.findIndex((x, i) => !hubOpen(w, i) && HUBS.some((y) => y.id === x.id && y.isStarter));
  const closedOther = (w: World) => w.net.hubs.findIndex((x, i) => !hubOpen(w, i) && !HUBS.some((y) => y.id === x.id && y.isStarter));

  it("leads with the engine's words on what opens it; no market facts, board, start or young-market line", async () => {
    for (const pick of [closedStarter, closedOther]) {
      const w = choosing("card");
      const hub = pick(w);
      expect(hub).toBeGreaterThan(-1);
      S.entry = { ...S.entry, stage: "card", hub };
      await withMiniDom(async (root) => {
        paperCanvas();
        draw(root, h(ChooseHub, null));
        await settle();
        const id = w.net.hubs[hub]!.id;
        const said = closedHubRefusal(w, id)!;
        expect(said).toContain(w.net.hubs[hub]!.name);
        const lead = all(root).find((e) => e.getAttribute("class") === "hubclosedline")!;
        expect(lead.textContent).toBe(said);
        expect(keyed(root, "hub.seeBoard")).toEqual([]);
        expect(keyed(root, "hub.startHere")).toEqual([]);
        expect(all(root).some((e) => e.getAttribute("class") === "card")).toBe(false);
        expect(root.textContent).not.toContain(NAMING.notStarter(w.net.hubs[hub]!.name));
        const open = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.name);
        if (pick === closedStarter) expect(root.textContent).toContain(NAMING.startOpen(open));
        else expect(root.textContent).not.toContain(NAMING.startOpen(open));
        expect(faults(root)).toEqual([]);
      });
    }
  });

  it("an open city's card is as before: its board, and Start here at a starter", async () => {
    const w = choosing("card");
    const hub = ringedHubs()[0]!;
    S.entry = { ...S.entry, stage: "card", hub };
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, h(ChooseHub, null));
      await settle();
      expect(keyed(root, "hub.seeBoard").length).toBe(1);
      expect(keyed(root, "hub.startHere").length).toBe(1);
      expect(all(root).some((e) => e.getAttribute("class") === "hubclosedline")).toBe(false);
      expect(closedHubRefusal(w, w.net.hubs[hub]!.id)).toBeNull();
    });
  });

  it("start words name the open starters, or the ringed ones when none is open", () => {
    expect(NAMING.startOpen(["Dallas", "Houston", "Memphis"])).toBe("You can start in Dallas, Houston or Memphis today.");
    expect(NAMING.startOpen(["Dallas"])).toBe("You can start in Dallas today.");
    expect(NAMING.startOpen([])).toBe("Start in one of the circled cities for now.");
  });
});

describe("A4: the lens's key names the closed cities' mark", () => {
  it("while a city is closed, the key has the closed word; with the map off, not", async () => {
    S.game = co as never;
    const w = co.w;
    expect(w.net.hubs.some((_, i) => !hubOpen(w, i))).toBe(true);
    await withMiniDom(async (root) => {
      draw(root, h(LensKey, null));
      await settle();
      expect(root.textContent).toContain(CLOSED.shut);
      expect(all(root).some((e) => (e.getAttribute("class") ?? "").includes("closedmark"))).toBe(true);
      withRules(w, { "freight.openMap.enabled": false }, () => draw(root, h(LensKey, null)));
      await settle();
      expect(root.textContent).not.toContain(CLOSED.shut);
      expect(all(root).some((e) => (e.getAttribute("class") ?? "").includes("closedmark"))).toBe(false);
    });
  });
});

describe("A5: a test world's stand-ins, counted once", () => {
  const grow = applyLevers(ON, { "population.humansOnly.standIns": 60, "population.humansOnly.standInsPerMonth": 10, "population.humansOnly.standInsCap": 400 });
  const flat = applyLevers(ON, { "population.humansOnly.standIns": 60, "population.humansOnly.standInsPerMonth": 0, "population.humansOnly.standInsCap": 60 });

  it("says the opening count, the monthly arrivals and the cap from the config while some arrive; the count alone while none do", () => {
    expect(standInsSaid(grow, "stand-ins")).toBe("60 stand-ins at first (10 more each game month, up to 400)");
    expect(standInsArrive(grow)).toBe(" 10 more arrive each game month, up to 400.");
    expect(standInsSaid(flat, "stand-ins")).toBe("60 stand-ins");
    expect(standInsArrive(flat)).toBe("");
  });

  it("the wiki, the glossary and the Guide carry the arrivals while some arrive, and none of it while none do", () => {
    const text = (cfg: EconomyConfig) => JSON.stringify([wikiArticles(cfg), glossary(cfg), guidePages(cfg)]);
    const on = text(grow);
    const off = text(flat);
    const growth = /10 more (arrive )?each game month, up to 400/g;
    expect((on.match(growth) ?? []).length).toBeGreaterThanOrEqual(10);
    expect(off).not.toMatch(/more (arrive )?each game month, up to/);
    expect(off).toContain("but no new ones join");
    expect(on).not.toContain("but no new ones join");
  });
});

describe("A6: who vets, in a world with no game brokers", () => {
  it("a load with no broker is vetted by its shipper; the lines say so, and a broker's as before", () => {
    const load = (brokerId: number | null) => ({ brokerId }) as unknown as Load;
    expect(vetPoster(load(null))).toBe("shipper");
    expect(vetPoster(load(7))).toBe("broker");
    expect(ANSWER.bookVettingStd(30, 4, "shipper")).toBe("This load's shipper wants 30 days in business. You have 4.");
    expect(ANSWER.bookVettingStd(30, 4)).toBe("This load's broker wants 30 days in business. You have 4.");
    expect(WALL.vettingStandard(30, "Feb 10", "shipper")).toBe("Its shipper wants 30 days in business. You'll have them on Feb 10.");
    expect(WALL.vettingStrict(90, 25, 4, 2)).toMatch(/^Its broker vets strictly/);
  });

  it("the next door names hot loads and players in a world of people's companies, and brokers elsewhere", () => {
    const w = co.w;
    const people = nextDoor(w, c)!;
    expect(people.line).toMatch(/^Hot loads, and players who vet their freight, open to you after three deliveries \(you have \d\)\. If you release or miss a load, you'll have to wait until .+, when you reach 30 days in business\.$/);
    // Without the loads that pass a carrier sooner (the live levers before 2026-12-30), the days alone.
    const days = withRules(w, { "fraud.vetting.standard.orCleanLoads": 0 }, () => nextDoor(w, c)!);
    expect(days.line).toMatch(/^Hot loads, and players who vet their freight, open to you on .+, when you reach 30 days in business\.$/);
    const game = withRules(w, { "population.humansOnly.enabled": false }, () => nextDoor(w, c)!);
    expect(game.line).toMatch(/^Brokers that vet open to you after three deliveries /);
    expect(GOALS.doorStrict(25, 3, 90, "Apr 1", true)).toMatch(/^Players who vet their freight strictly want /);
    expect(GOALS.doorStrict(25, 3, 90, "Apr 1")).toMatch(/^Brokers that vet strictly want /);
    expect(GOALS.doorOpenPeople).not.toContain("Broker");
  });

  it("the idle truck's vetting line says the loads vet, with no broker, in a world of people's companies", () => {
    expect(PENDING.stuckVet(1, "Dallas", 2, "standard", 30, 25, 3, 0, "Feb 10", true)).toBe("Truck 1 is idle at Dallas. 2 loads near here vet their carriers. You need 30 days in business, and you reach that on Feb 10.");
    expect(PENDING.stuckVet(1, "Dallas", 1, "standard", 30, 25, 3, 0, "Feb 10")).toBe("Truck 1 is idle at Dallas. 1 load near here is from a broker that vets. You need 30 days in business, and you reach that on Feb 10.");
  });
});

describe("B4: the Logbook's teaser", () => {
  it("names no date, with the token on or off", () => {
    const logbook = TABS.find((t) => t.id === "logbook")!;
    const opens = logbook.teaser!.opens!;
    const w = co.w;
    for (const on of [true, false]) {
      const said = withRules(w, { "token.enabled": on }, () => opens(w));
      expect(said).not.toMatch(/\d|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec/);
      expect(said).toContain("token");
    }
  });
});

describe("round 2, R1: a closed city's pane", () => {
  it("under its closed band, the engine's closed words and nothing a market has; an open city's pane as before", async () => {
    S.game = co as never;
    const w = co.w;
    const shut = w.net.hubs.findIndex((_, i) => !hubOpen(w, i));
    await withMiniDom(async (root) => {
      paperCanvas();
      S.cityView = shut;
      S.townView = null;
      draw(root, h(CityPane, null));
      await settle();
      const lead = all(root).filter((e) => e.getAttribute("class") === "hubclosedline");
      expect(lead.length).toBe(1);
      expect(lead[0]!.textContent).toBe(closedHubRefusal(w, w.net.hubs[shut]!.id));
      expect(root.textContent).toContain(CLOSED.shut);
      for (const k of ["city.board", "city.figures", "city.every", "city.sendTo"]) expect(keyed(root, k), k).toEqual([]);
      for (const c of ["citycols", "cityfolds", "cityact"]) expect(all(root).some((e) => (e.getAttribute("class") ?? "").split(" ").includes(c)), c).toBe(false);
      expect(faults(root)).toEqual([]);
      S.cityView = w.net.hubs.findIndex((x) => x.id === "HOU");
      draw(root, h(CityPane, null));
      await settle();
      expect(keyed(root, "city.board").length).toBe(1);
      expect(all(root).some((e) => e.getAttribute("class") === "hubclosedline")).toBe(false);
    });
  });

  it("with the map off, the same city's pane is a market's", async () => {
    S.game = co as never;
    const w = co.w;
    const shut = w.net.hubs.findIndex((_, i) => !hubOpen(w, i));
    await withMiniDom(async (root) => {
      paperCanvas();
      S.cityView = shut;
      withRules(w, { "freight.openMap.enabled": false }, () => draw(root, h(CityPane, null)));
      await settle();
      expect(keyed(root, "city.board").length).toBe(1);
      expect(all(root).some((e) => e.getAttribute("class") === "hubclosedline")).toBe(false);
    });
  });
});

describe("round 2, R2: the markets lens with few cities open", () => {
  /** The lens keeps its markets for the game hour and one world: a list for another world starts it afresh. */
  const fresh = () => void markets(pre.w, "van");

  it("ranks the open cities among themselves, a quarter of them hot (at least one); a closed city is slow, after them", () => {
    const w = co.w;
    fresh();
    const open = w.net.hubs.filter((_, i) => hubOpen(w, i)).length;
    expect(open).toBeLessThan(w.net.hubs.length);
    expect(bandQuarter(w)).toBe(Math.max(1, Math.round(open / 4)));
    for (const eq of ["van", "reefer", "flatbed"] as const) {
      const m = markets(w, eq, c);
      const op = m.filter((x) => hubOpen(w, x.i));
      expect(op.map((x) => x.rank).sort((a, b) => a - b)).toEqual(op.map((_, k) => k + 1));
      const withLoads = op.filter((x) => x.day !== null).length;
      expect(op.filter((x) => x.band === "hot").length, eq).toBe(Math.min(bandQuarter(w), withLoads));
      for (const x of m.filter((y) => !hubOpen(w, y.i))) {
        expect(x.band).toBe("slow");
        expect(x.rank).toBeGreaterThan(open);
      }
    }
  });

  it("the key says how many are drawn hot; with the map off, the lens and its key are as before", async () => {
    S.game = co as never;
    const w = co.w;
    const eq = marketEq();
    fresh();
    await withMiniDom(async (root) => {
      const hot = viewMarkets(w, eq).filter((x) => x.band === "hot").length;
      expect(hotShown(w, eq)).toBe(hot);
      draw(root, h(LensKey, null));
      await settle();
      expect(root.textContent).toContain(LENS_KEY.hot(hot));
      withRules(w, { "freight.openMap.enabled": false }, () => {
        fresh();
        const m = markets(w, "van", c);
        const again: Market[] = m.map((x) => ({ ...x, band: "slow", rank: 0 }));
        rankMarkets(again, quarterOf(w));
        expect(m.map((x) => [x.band, x.rank])).toEqual(again.map((x) => [x.band, x.rank]));
        expect(bandQuarter(w)).toBe(quarterOf(w));
        expect(hotShown(w, eq)).toBe(quarterOf(w));
        draw(root, h(LensKey, null));
        expect(root.textContent).toContain(LENS_KEY.hot(quarterOf(w)));
      });
      fresh();
    });
  });
});

describe("round 2, R2: the wiki's words on the lens", () => {
  it("rank among open markets with the map on, and the best quarter of every market with it off", () => {
    const read = (cfg: EconomyConfig) => JSON.stringify(wikiArticles(cfg).find((a) => a.id === "reading-the-market"));
    const on = read(ON);
    expect(on).toContain("ranked against every open market. The best quarter of the open cities (at least one) are Hot.");
    const off = read(applyLevers(ON, { "freight.openMap.enabled": false }));
    expect(off).toContain("ranked against every market. The best 15 are Hot. The last 15, and any with no loads, are Slow.");
    expect(off).not.toContain("every open market");
  });
});

describe("round 2, R3: the School's home lesson", () => {
  it("names her three as picks among the starter cities open today (every starter, with every city open), with no claim about freight", () => {
    const steps = lessonById("home")!.steps;
    const said = (cfg: EconomyConfig): string => steps.map((s) => (s.kind === "show" ? (typeof s.say === "function" ? s.say({ cfg, w: null, c: null, live: false }) : s.say) : "")).join(" ");
    expect(said(ON)).toContain("These are my three picks among the starter cities open today.");
    expect(said(OPEN_CONFIG)).toContain("These are my three picks among the starter cities. ");
    for (const cfg of [ON, OPEN_CONFIG]) expect(said(cfg)).not.toContain("starter cities with freight right now");
  });
});

import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { addTruck, createWorld, dailyOpenMap, formCompany } from "@lanes/engine";
import { CLOSED, mapTrucksPerHub } from "../src/copy.js";
import { GAME_CONFIG } from "../src/game.js";
import { buildWiki } from "../src/wiki/site.js";
import { openingOrder } from "../src/wiki/openorder.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Docs batch W92: G6 "A world of players" and G7 "The map opens city by city", written, on the live config (a world of
 * people's companies) and on GAME_RUN (the world of the game's companies, every switch they read off). The opening order
 * the map article tabulates is held to the engine's own daily step (openMap.ts dailyOpenMap).
 */

const LIVE = GAME_CONFIG;
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig) => wikis.get(cfg) ?? (wikis.set(cfg, buildWiki(cfg)), wikis.get(cfg)!);
const page = (cfg: EconomyConfig, id: string) => {
  const p = wiki(cfg).pages.find((x) => x.article.id === id);
  if (!p) throw new Error(`no article ${id}`);
  return p;
};
/** An article's own text, its tags dropped (the body, so the glossary's boxes on the page don't break a sentence). */
const text = (cfg: EconomyConfig, id: string): string => page(cfg, id).article.body.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const name = (id: string) => hubs.find((h) => h.id === id)!.name;
const IDS = ["the-map-opens-city-by-city", "a-world-of-players"] as const;

describe("W92: the two articles are written", () => {
  it("on both configs, in the start section, written (not a stand-in), with nothing broken", () => {
    for (const cfg of [LIVE, GAME_RUN]) {
      expect(wiki(cfg).problems).toEqual([]);
      for (const id of IDS) {
        const p = page(cfg, id);
        expect(p.standIn, id).toBe(false);
        expect(p.article.section, id).toBe("start");
        expect(p.future, id).toBe(false);
      }
      // No link in the wiki to either is left pending.
      expect(wiki(cfg).pending.filter((x) => IDS.some((id) => x.includes(id)))).toEqual([]);
    }
  });

  it("never calls the stand-ins AI players", () => {
    for (const cfg of [LIVE, GAME_RUN]) for (const id of IDS) expect(text(cfg, id)).not.toMatch(/AI players?/i);
  });
});

describe("W92: the map opens city by city", () => {
  it("live: the first day's cities, every one a starter, the line in each kind of world, the window", () => {
    const t = text(LIVE, "the-map-opens-city-by-city");
    const om = LIVE.freight.openMap;
    expect(om.enabled).toBe(true);
    expect(om.start.every((id) => hubs.find((h) => h.id === id)!.isStarter)).toBe(true);
    expect(t).toContain(`A world opens with ${om.start.length} cities: ${om.start.slice(0, -1).map(name).join(", ")} and ${name(om.start.at(-1)!)}.`);
    expect(t).toContain("Every one of them is a starter city");
    const fig = mapTrucksPerHub(LIVE);
    expect(fig.test).not.toBeNull();
    expect(t).toContain(`The line: ${fig.shared} trucks a city in the shared world, and ${fig.test} in a private test world.`);
    expect(t).toContain(`It keeps the last ${om.windowDays} days of those daily figures.`);
    expect(t).toContain(`more than ${(om.start.length * fig.shared).toLocaleString("en-US")}`);
    expect(t).toContain(`more than ${(om.start.length * fig.test!).toLocaleString("en-US")}`);
    expect(t).toContain(CLOSED.shut);
    expect(t).toContain(CLOSED.option(openingOrder(LIVE)[0]!.name));
  });

  it("live: the order table is every closed city once, in the order the engine opens them", () => {
    const order = openingOrder(LIVE);
    const om = LIVE.freight.openMap;
    expect(order.length).toBe(hubs.length - om.start.length);
    expect(new Set(order.map((o) => o.id)).size).toBe(order.length);
    expect(order.some((o) => om.start.includes(o.id))).toBe(false);
    // The engine's own daily step on a world with trucks enough to open a city at each full window.
    const cfg = applyLevers(LIVE, { "freight.openMap.trucksPerHub": 1, "token.staking.enabled": false, "token.catalogue.enabled": false, "company.maxTrucks": 10_000 });
    const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: 7 });
    const c = formCompany(w, { name: "Test Haulers", role: "carrier", homeHubId: om.start[0]!, strategy: "test", orders: [], freePath: false, human: true });
    for (let i = 0; i < 2 * hubs.length; i++) addTruck(w, c, "owned", "workhorse", "van");
    const DAY = cfg.time.gameMinutesPerDay;
    for (let d = 0; d < (order.length + 1) * om.windowDays && (w.openMap?.opened.length ?? 0) < order.length; d++) {
      w.t = (d + 1) * DAY - 1;
      dailyOpenMap(w, d);
    }
    expect(w.openMap!.opened.map((o) => o.hub)).toEqual(order.map((o) => o.id));
    // The table's rows, in that order.
    const html = page(LIVE, "the-map-opens-city-by-city").html;
    let at = 0;
    for (const o of order) {
      const k = html.indexOf(`<td>${o.name}</td>`, at);
      expect(k, o.name).toBeGreaterThan(at);
      at = k;
    }
  });

  it("before the switch: every city open, the rule said to be off, no order table", () => {
    expect(GAME_RUN.freight.openMap.enabled).toBe(false);
    const t = text(GAME_RUN, "the-map-opens-city-by-city");
    expect(t).toContain(`Every one of the map's ${hubs.length} cities is open from the first day.`);
    expect(t).toContain("this world has it switched off");
    expect(t).not.toContain("Nearest open city then");
    expect(t).not.toContain("in a test world");
  });
});

describe("W92: a world of players", () => {
  it("live: the shared world of people's companies and a test world's stand-ins, as the config has them", () => {
    const ho = LIVE.population.humansOnly;
    expect(ho.enabled).toBe(true);
    const t = text(LIVE, "a-world-of-players");
    expect(t).toContain("The shared world holds only people's companies.");
    const homes = LIVE.freight.openMap.start.filter((id) => hubs.find((h) => h.id === id)!.isStarter).length;
    expect(t).toContain(`At the opening: ${ho.standIns}, their homes taken in turn among the ${homes} starter cities open on the first day, ${ho.standIns / homes} to each.`);
    expect(t).toContain(`${ho.standInsPerMonth} more arrive as the month begins, every ${LIVE.time.daysPerMonth} days, while fewer than ${ho.standInsCap} of them have a truck.`);
    expect(t).toContain(`a starting grant of ${LIVE.company.startingGrantFd.toLocaleString("en-US")} FD`);
    expect(ho.standInTrailers).toBe("mix");
    expect(t).toContain("takes the one furthest behind");
    expect(t).toContain("On the cash floor.");
    expect(t).toContain("The way out of a slow town.");
    expect(t).toContain(`at least ${LIVE.insolvency.restartAfterDays} days have passed since the wind-up began`);
    expect(t).toContain("takes the lessor's lease again");
  });

  it("live: the freight follows the trucks, with the dial off", () => {
    const ft = LIVE.freight.followTrucks;
    const t = text(LIVE, "a-world-of-players");
    expect(LIVE.population.dial.enabled).toBe(false);
    expect(t).toContain("The population dial is switched off in this world");
    expect(t).toContain(`The aim: ${ft.perTruckDay} loads a day for each truck counted`);
    expect(t).toContain(`never under ${ft.band[0]} or over ${ft.band[1]} loads a truck a day`);
    expect(t).toContain(`over ${ft.cycleDays} days`);
    expect(t).toContain(`for a world's first ${ft.opening!.days} days, every truck counts as one`);
    expect(t).toContain(`no fewer than ${ft.minLoadsDay} loads a day`);
    expect(t).toContain(`over the last ${LIVE.freight.workingTrucks.days} days divided by ${LIVE.freight.workingTrucks.barMiles.toLocaleString("en-US")} mi`);
  });

  it("before the switch: the game's own companies, the world of people's companies said to be off, no stand-in figures", () => {
    expect(GAME_RUN.population.humansOnly.enabled).toBe(false);
    expect(GAME_RUN.freight.followTrucks.enabled).toBe(false);
    const t = text(GAME_RUN, "a-world-of-players");
    expect(t).toContain("The game runs companies of its own in this world");
    expect(t).toContain("A world of people's companies is written into the game's rules and switched off here.");
    expect(t).toContain("The rules hold a switch for freight that follows the trucks, off here");
    expect(t).not.toContain("At the opening:");
    expect(t).not.toContain("The aim:");
  });
});

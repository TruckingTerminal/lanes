import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { addTruck, applyAction, companyAccount, createWorld, dailyOpenMap, formCompany } from "@lanes/engine";
import { CLOSED, mapTrucksPerHub, NAMING } from "../src/copy.js";
import { glossary } from "../src/wiki/glossary.js";
import { buildWiki } from "../src/wiki/site.js";
import { openingOrder } from "../src/wiki/openorder.js";
import { STARTER_MARK } from "../src/wiki/articles/start/the-map-opens-city-by-city.js";
import { GAME_RUN, MAP_CONFIG, OPEN_CONFIG } from "./gamerun.js";

/**
 * Docs batch W92: G6 "A world of players" and G7 "The map opens city by city", written, on the live config (a world of
 * people's companies, its map opening city by city; every city open is in map1d-local.test.ts) and on GAME_RUN (the world of the game's companies, every switch they read off). The opening order
 * the map article tabulates is held to the engine's own daily step (openMap.ts dailyOpenMap).
 */

const LIVE = MAP_CONFIG;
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
    for (const cfg of [LIVE, OPEN_CONFIG, GAME_RUN]) {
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
    for (const cfg of [LIVE, OPEN_CONFIG, GAME_RUN]) for (const id of IDS) expect(text(cfg, id)).not.toMatch(/AI players?/i);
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
    expect(t).toContain("the average over those days is over the line");
    expect(t).toContain("A truck that's new to its company doesn't count until it has its first load in hand.");
    expect(t).toContain("an interstate site nearer to it than to any other city");
  });

  it("live: a closed starter's card is quoted as the screen builds it (the network's starter list, open ones)", () => {
    const net = buildNetwork(hubs, LIVE);
    // ui/ChooseHub.tsx openStarterNames: w.net.starterIdx, the open ones, by name.
    const names = net.starterIdx.filter((i) => LIVE.freight.openMap.start.includes(net.hubs[i]!.id)).map((i) => net.hubs[i]!.name);
    const line = NAMING.startOpen(names);
    expect(text(LIVE, "the-map-opens-city-by-city")).toContain(`on the first day it reads "${line}"`);
    expect(text(LIVE, "the-map-opens-city-by-city")).toContain("Choose your home hub");
  });

  it("live: a new test world's first city and the stand-ins' pace, from the config", () => {
    const ho = LIVE.population.humansOnly;
    const om = LIVE.freight.openMap;
    const t = text(LIVE, "the-map-opens-city-by-city");
    const test = mapTrucksPerHub(LIVE).test!;
    expect(ho.standIns / om.start.length).toBe(test); // at the line, not over it
    expect(t).toContain(`The test world's line is ${test} a city, and the average over the last ${om.windowDays} days has to be over it, not just at it.`);
    expect(t).toContain("In practice, the first city doesn't open until the first month's new stand-ins arrive.");
    expect(t).not.toContain("against more than");
    const months = Math.max(test / ho.standInsPerMonth, om.windowDays / LIVE.time.daysPerMonth);
    expect(months).toBe(1.5);
    expect(t).toContain(`With only the stand-ins, the map can open about one city every ${months} game months at best, until they reach their cap of ${ho.standInsCap}`);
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
    // It files its authority, so its fleet may pass the trucks an unfiled company runs.
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 10_000, "test");
    expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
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
      const k = html.indexOf(`<td>${o.name}${o.starter ? `&nbsp;${STARTER_MARK}` : ""}</td>`, at);
      expect(k, o.name).toBeGreaterThan(at);
      at = k;
    }
  });

  it("live: the order table fits a phone's column: four columns, starters marked in their cell, bare miles", () => {
    const body = page(LIVE, "the-map-opens-city-by-city").article.body;
    const table = body.split("<table>").find((x) => x.includes("Nearest open city then"))!;
    expect(table.match(/<th /g)!.length).toBe(4);
    const order = openingOrder(LIVE);
    expect(table.split(`&nbsp;${STARTER_MARK}</td>`).length - 1).toBe(order.filter((o) => o.starter).length);
    for (const o of order) expect(table).toContain(`<td>${o.from}</td><td>${o.miles.toLocaleString("en-US")}</td>`);
    expect(table).toContain(`${STARTER_MARK} marks a starter city.`);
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
    expect(t).toContain("The shared world has only players' companies in it.");
    const homes = LIVE.freight.openMap.start.filter((id) => hubs.find((h) => h.id === id)!.isStarter).length;
    expect(t).toContain(`At the opening: ${ho.standIns} stand-ins. Their homes are spread across the ${homes} starter cities that are open on the first day, ${ho.standIns / homes} in each.`);
    expect(t).toContain(`up to ${ho.standInsPerMonth} more arrive at the start of the month, every ${LIVE.time.daysPerMonth} days, but never more than it takes to bring the total to ${ho.standInsCap} with a truck.`);
    expect(t).toContain(`a starting grant of ${LIVE.company.startingGrantFd.toLocaleString("en-US")} FD`);
    expect(ho.standInTrailers).toBe("mix");
    expect(t).toContain("takes the one with the biggest shortage of trucks");
    expect(t).toContain("Two things are different:");
    const ow = LIVE.labor.owner;
    expect(t).toContain(`starts with a dispatching skill of ${Math.round(ow.humanSkill * 100)}%. A stand-in's owner starts anywhere from ${Math.round(ow.botSkill[0] * 100)}% to ${Math.round(ow.botSkill[1] * 100)}%, so on average it starts out better than a new player.`);
    expect(t).toContain(`you both top out at ${Math.round(ow.potential * 100)}%`);
    expect(page(LIVE, "a-world-of-players").article.body).toContain("you-vs-your-dispatcher");
    expect(t).toContain("Its dispatcher doesn't have to follow the owner's limits that yours does");
    expect(t).toContain("only the cash floor and the backhaul rule apply to it, and they're explained below");
    expect(t).toContain("On the cash floor.");
    expect(t).toContain("The way out of a slow town.");
    expect(t).toContain(`at least ${LIVE.insolvency.restartAfterDays} days have passed since the liquidation began`);
    expect(t).toContain("leases from the lessor again");
  });

  it("live: the freight follows the trucks, with the dial off", () => {
    const ft = LIVE.freight.followTrucks;
    const t = text(LIVE, "a-world-of-players");
    expect(LIVE.population.dial.enabled).toBe(false);
    // The article prints the band to four decimals at most.
    const upTo4 = (x: number) => String(Number(x.toFixed(4)));
    expect([ft.perTruckDay, ft.minLoadsDay, ...ft.band.map(upTo4)]).toEqual([0.8, 20, "0.3667", "0.8333"]);
    expect(t).toContain("The population dial is switched off in this world");
    expect(t).toContain(`The aim: ${ft.perTruckDay} loads a day for each truck counted`);
    expect(t).toContain(`the aim always stays between ${upTo4(ft.band[0])} and ${upTo4(ft.band[1])} loads a day for each truck`);
    expect(t).toContain(`Once the world is past the floor of ${ft.minLoadsDay} loads a day, its truck also adds about ${ft.perTruckDay} loads a day`);
    expect(t).toContain("Under the floor, the new truck adds competition but no freight.");
    // The bars' figures, short enough for a phone: "N a day", the floor's marked.
    const svg = page(LIVE, "a-world-of-players").article.body;
    expect(svg).toContain(`${ft.minLoadsDay} a day, the floor`);
    expect(svg).toContain(`${Math.round(ft.perTruckDay * (LIVE.population.humansOnly.standIns + 1) * 10) / 10} a day`);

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
    expect(t).toContain("The game's rules also allow a world with only players' companies, but that's switched off here.");
    expect(t).toContain("The rules also have a switch that makes freight follow the trucks, but it's off here.");
    expect(t).not.toContain("At the opening:");
    expect(t).not.toContain("The aim:");
  });
});

describe("W92b: the two joins", () => {
  it("the stand-in term leads to A world of players; the numbers' world size names both articles", () => {
    for (const cfg of [LIVE, OPEN_CONFIG, GAME_RUN]) expect(glossary(cfg).find((x) => x.id === "stand-in")!.article).toBe("a-world-of-players");
    for (const cfg of [LIVE, OPEN_CONFIG]) expect(page(cfg, "numbers").article.body).toMatch(/the-map-opens-city-by-city[\s\S]*a-world-of-players/);
  });
});

import "./seed.js";
import { describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { createWorld, EQUIPMENT, hubDemandPerRound } from "@lanes/engine";
import { FIRST_ENTRY, mapTrucksPerHub, mapTrucksSaid, POLICY, policyOthers } from "../src/copy.js";
import { HAUL } from "../src/copy-haul.js";
import { PENDING } from "../src/copy-pending.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { HELP_WORLD } from "../src/help/world.js";
import { SCREEN_NOTES } from "../src/help/screens.js";
import { helpTopics } from "../src/helptopics.js";
import { lessonById } from "../src/school/catalog.js";
import type { Ctx, Lesson, Words } from "../src/school/kit.js";
import { COVERAGE } from "../src/wiki/coverage.js";
import { glossary } from "../src/wiki/glossary.js";
import { planned } from "../src/wiki/outline.js";
import { sectionFuture } from "../src/wiki/sections.js";
import { floorRelaxesLimitsLine } from "../src/ui/panels/Dispatcher.js";
import { buildWiki } from "../src/wiki/site.js";
import { opensCityByCity } from "../src/localfreight.js";
import { GAME_RUN, MAP_CONFIG, OPEN_CONFIG } from "./gamerun.js";

/**
 * Docs batch W91: the wiki, the Guide, the help and the School follow the world of people's companies (the live config,
 * GAME_CONFIG) and keep saying the world of the game's companies (GAME_RUN) as before: the population dial, who pays and
 * whose price walks, the open starters and the figure the map opens its next city at in each kind of world, the two
 * articles filed with today's rules, and the dispatcher's floor with the cash floor and the cheap way out.
 */

/** The live config with the map opening city by city, and with every city open: what the two share is held on both. */
const LIVE = MAP_CONFIG;
const BOTH = [["the map opens city by city", MAP_CONFIG], ["every city open", OPEN_CONFIG]] as const;
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig) => wikis.get(cfg) ?? (wikis.set(cfg, buildWiki(cfg)), wikis.get(cfg)!);
/** An article's text, its tags dropped. */
function articleText(cfg: EconomyConfig, id: string): string {
  const page = wiki(cfg).pages.find((p) => p.article.id === id);
  if (!page) throw new Error(`no article ${id}`);
  return page.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}
const summary = (cfg: EconomyConfig, id: string): string => wiki(cfg).pages.find((p) => p.article.id === id)!.article.summary;
const guideText = (cfg: EconomyConfig, id: string): string => guidePages(cfg).find((g) => g.id === id)!.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
/** A lesson's words, every step's text and answers, read in a context. */
function lessonText(l: Lesson, x: Ctx): string {
  const w = (v: Words | undefined): string => (v === undefined ? "" : typeof v === "string" ? v : v(x));
  return l.steps
    .map((s) => {
      if (s.kind === "check") return [w(s.ask), ...s.answers.map((a) => `${w(a.text)} ${w(a.reply)}`)].join(" ");
      return w(s.say);
    })
    .join(" ");
}
const ctx = (cfg: EconomyConfig): Ctx => ({ cfg, w: null, c: null, live: false });
/** Of `among`, the hub whose shippers post the most freight over a year, by the engine's own figure (demand.ts hubDemandPerRound). */
function busiestByEngine<T extends { id: string }>(cfg: EconomyConfig, among: readonly T[]): T {
  const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: 1 });
  const year = (id: string): number => {
    const i = w.net.hubs.findIndex((h) => h.id === id);
    let sum = 0;
    for (let day = 0; day < 365; day++) for (const eq of EQUIPMENT) sum += hubDemandPerRound(w, i, eq, day);
    return sum;
  };
  return among.reduce((a, b) => (year(b.id) > year(a.id) ? b : a));
}

describe("the switch as the live config has it", () => {
  it("is the world of people's companies, and GAME_RUN the world before it", () => {
    expect([GAME_CONFIG.population.dial.enabled, GAME_CONFIG.population.humansOnly.enabled, GAME_CONFIG.freight.openMap.enabled, GAME_CONFIG.freight.localFreight?.enabled, GAME_CONFIG.dispatcher.backhaul?.enabled, GAME_CONFIG.dispatcher.limits.cashFloor?.enabled]).toEqual([false, true, false, true, true, true]);
    expect([GAME_RUN.population.dial.enabled, GAME_RUN.population.humansOnly.enabled, GAME_RUN.freight.openMap.enabled, GAME_RUN.freight.localFreight?.enabled, GAME_RUN.dispatcher.backhaul?.enabled, GAME_RUN.dispatcher.limits.cashFloor?.enabled]).toEqual([true, false, false, false, false, false]);
  });
});

describe.each(BOTH)("the population dial, %s", (_, LIVE) => {
  it("Booms and busts says the dial is off with the live config, and as before with it on", () => {
    expect(summary(LIVE, "booms-and-busts")).toContain("and the freight that follows the trucks at work.");
    const live = articleText(LIVE, "booms-and-busts");
    expect(live).toContain("is switched off in this world");
    expect(live).not.toContain("can wind down in a long glut");
    expect(live).toContain("keep their own books, just like you do, and no dial retires them.");
    expect(live).toContain("What moves instead is the freight");
    expect(summary(GAME_RUN, "booms-and-busts")).toContain("the dial that keeps trucks and freight in proportion");
    const run = articleText(GAME_RUN, "booms-and-busts");
    expect(run).toContain(`From day ${GAME_RUN.population.dial.startDay}`);
    expect(run).not.toContain("is switched off in this world");
  });

  it("the glossary's Population dial says it is switched off where it is", () => {
    const def = (cfg: EconomyConfig) => glossary(cfg).find((t) => t.id === "population-dial")!.def;
    expect(def(LIVE)).toContain("switched off in this world");
    expect(def(GAME_RUN)).not.toContain("switched off");
    expect(def(GAME_RUN)).toContain("keeps the number of carriers the game runs in proportion");
  });
});

describe.each(BOTH)("who pays, and whose price walks, %s", (_, LIVE) => {
  it("How carriers get paid names the game's shippers and the players' brokerages with the live config", () => {
    const live = articleText(LIVE, "how-carriers-get-paid");
    expect(live).not.toContain("computer-run shippers and brokers");
    expect(live).toContain("the game's shippers always pay it on the day it's due. Every broker here is a brokerage run by a player. It pays from its own cash first, then from its bond.");
    expect(live).toContain("Simplified: the game's shippers pay in full on the due day, and nobody disputes an invoice.");
    const run = articleText(GAME_RUN, "how-carriers-get-paid");
    expect(run).toContain("computer-run shippers and brokers");
    expect(run).toContain(" always pay it on the day it's due.");
    expect(run).not.toContain("Every broker here is a brokerage run by a player");
  });

  it("Book now says how a load from a player's brokerage climbs with the live config, and that only the game's own shippers' loads do with brokerage.tenderWalk off", () => {
    const live = articleText(LIVE, "book-now");
    expect(live).toContain("Not every load climbs the same way. When a shipper gave the load to a player's brokerage, Book now climbs toward the brokerage's ceiling. That ceiling only goes up if the shipper raises what it pays the brokerage");
    expect(live).toContain("Any other load a player posted keeps the price its owner set.");
    expect(live).not.toContain("only the game's own shippers raise their prices");
    expect(articleText(applyLevers(LIVE, { "brokerage.tenderWalk.enabled": false }), "book-now")).toContain("There's one limit on the climb. A load posted by a player or a player's brokerage keeps the price its owner set. Every broker here is a player's, so only the game's own shippers raise their prices.");
    expect(live).not.toContain("computer-run posters");
    expect(articleText(GAME_RUN, "book-now")).toContain("Only computer-run posters raise theirs.");
  });
});

describe("the map that opens city by city", () => {
  it("the figure: the shared world's, and a test world's where it has its own", () => {
    expect(mapTrucksPerHub(LIVE)).toEqual({ shared: LIVE.freight.openMap.trucksPerHub, test: LIVE.population.humansOnly.testTrucksPerHub });
    expect(mapTrucksPerHub(LIVE).test).not.toBeNull();
    expect(mapTrucksPerHub(GAME_RUN).test).toBeNull();
    expect(mapTrucksSaid(LIVE, "trucks")).toBe(`${LIVE.freight.openMap.trucksPerHub} trucks (${LIVE.population.humansOnly.testTrucksPerHub} in a test world)`);
    expect(mapTrucksSaid(GAME_RUN, "trucks")).toBe(`${GAME_RUN.freight.openMap.trucksPerHub} trucks`);
  });

  it("every article that says the figure says both with the live config", () => {
    const both = `(${LIVE.population.humansOnly.testTrucksPerHub} in a test world)`;
    for (const id of ["who-else-is-out-there", "how-rates-are-set", "the-unlock-ladder", "facilities", "businesses", "read-a-market"]) expect(articleText(LIVE, id), id).toContain(both);
    expect(articleText(LIVE, "numbers")).toContain(`The same, in a test world ${LIVE.population.humansOnly.testTrucksPerHub}`);
    expect(guideText(LIVE, "roadmap")).toContain(`more than ${mapTrucksSaid(LIVE, "trucks")} for`);
    // With every city open none of them says a figure that opens one.
    for (const id of ["who-else-is-out-there", "how-rates-are-set", "the-unlock-ladder", "facilities", "businesses", "read-a-market"]) expect(articleText(OPEN_CONFIG, id), id).not.toContain(both);
    expect(articleText(OPEN_CONFIG, "numbers")).not.toContain("before the next one opens");
    expect(guideText(OPEN_CONFIG, "roadmap")).not.toContain("more than");
  });

  it("home is an open starter, or any starter with every city open: the wiki, the Guide, the help and Julia's line say so", () => {
    const home = articleText(LIVE, "home-hub");
    expect(home).toContain("Only a starter city the map has opened can be home.");
    expect(home).toContain("and the cities not open yet last");
    expect(articleText(GAME_RUN, "home-hub")).toContain("Only starter cities can be home.");
    expect(articleText(LIVE, "first-week")).toContain("One of the starter cities the map has opened.");
    const starters = hubs.filter((h) => h.isStarter);
    // The opening cities in the config's order, as the wiki names them; the busiest by the engine's own freight over a year.
    const open = LIVE.freight.openMap.start.flatMap((id) => starters.filter((h) => h.id === id));
    expect(open.length).toBe(LIVE.freight.openMap.start.length);
    const busiest = busiestByEngine(LIVE, open);
    expect(articleText(LIVE, "the-unlock-ladder")).toContain(`starting with ${open.slice(0, -1).map((h) => h.name).join(", ")} and ${open.at(-1)!.name}`);
    const growth = guideText(LIVE, "home");
    expect(growth).toContain(`one of the starter hubs the map has opened (${open.slice(0, -1).map((h) => h.name).join(", ")} and ${open.at(-1)!.name} on the world's first day`);
    expect(growth).toContain(`${busiest.name} has the most freight of the starters open on the world's first day`);
    expect(LIVE.freight.openMap.start).not.toContain("CHI");
    const run = guideText(GAME_RUN, "home");
    expect(run).toContain(`one of the ${starters.length} starter hubs`);
    const top = busiestByEngine(GAME_RUN, starters);
    expect(top.id).toBe("LAX");
    expect(run).toContain(`${top.name} has the most freight`);
    expect(run).toContain(", and it can also have the most competition.");
    expect(run).not.toContain("of the starters open on the world's first day");
    expect(articleText(OPEN_CONFIG, "home-hub")).toContain("Only starter cities can be home.");
    expect(articleText(OPEN_CONFIG, "first-week")).toContain("One of the starter cities.");
    const every = guideText(OPEN_CONFIG, "home");
    expect(every).toContain(`one of the ${starters.length} starter hubs`);
    expect(every).toContain(`${busiestByEngine(OPEN_CONFIG, starters).name} has the most freight`);
    // The help and Julia's line are written once, from the live config: whichever way it stands, they say that way.
    const said = [SCREEN_NOTES["hub.all"].first, SCREEN_NOTES["hub.all"].what, HELP_WORLD["hub.all"], FIRST_ENTRY.home];
    const want = opensCityByCity(GAME_CONFIG)
      ? ["Stay with the starter cities open today.", "my starter cities open today first", "the starter cities open today first", "any starter city that's open today, and every open city shows you its freight."]
      : ["Stay with the starter cities. Only those can be your home", "my starter cities first, then the rest, busiest first", "the starter cities first, then the rest, busiest first", "any starter city, and every city shows you its freight."];
    want.forEach((x, i) => expect(said[i]).toContain(x));
    if (!opensCityByCity(GAME_CONFIG)) for (const x of said) expect(x).not.toMatch(/open today|open later|open city/);
  });

  it("the two articles are filed with today's rules, not under Later, and the coverage names them", () => {
    for (const id of ["the-map-opens-city-by-city", "a-world-of-players"]) {
      const o = planned(id)!;
      expect(o, id).toBeDefined();
      expect(o.section, id).not.toBe("later");
      expect(sectionFuture(o.section), id).toBe(false);
    }
    const named = new Set(COVERAGE.flatMap((c) => c.articles));
    expect(named.has("the-map-opens-city-by-city")).toBe(true);
    expect(named.has("a-world-of-players")).toBe(true);
  });
});

describe.each(BOTH)("the dispatcher's floor, %s", (_, LIVE) => {
  it("the wiki says the cash floor and the cheap way out with the live config, and as before with GAME_RUN", () => {
    const at = articleText(LIVE, "the-dispatcher-at-work");
    expect(at).toContain("moves to a floor on the load's cash cost");
    expect(at).toContain("a truck with no load, nothing booked ahead and nothing within reach that pays its floor can bid under that floor on a load to a market where it won't wait as long");
    const atRun = articleText(GAME_RUN, "the-dispatcher-at-work");
    expect(atRun).not.toContain("cash cost");
    expect(atRun).not.toContain("can bid under that floor");
    expect(articleText(LIVE, "price-a-bid")).toContain("Your dispatcher never goes below your floor, except by the cheap way out, if you turn it on");
    expect(articleText(LIVE, "price-a-bid")).toContain("the same margin is figured on the load's cash cost instead, when that's lower");
    expect(articleText(GAME_RUN, "price-a-bid")).toContain("Your dispatcher never goes below your floor");
    expect(articleText(GAME_RUN, "price-a-bid")).not.toContain("except by the cheap way out");
    const out = articleText(LIVE, "out-dispatch-your-dispatcher");
    expect(out).toContain("If you've checked the cheap way out box, the dispatcher can take a load like that when the truck is free (no load in hand and none booked ahead), nothing in reach pays the floor, and the load ends where the truck shouldn't have to wait as long for the next one.");
    expect(out).toContain("It never bids under your floor (except on the cheap way out, if you check that box)");
    expect(out).toContain("on the load's cash cost");
    expect(articleText(GAME_RUN, "out-dispatch-your-dispatcher")).not.toContain("cheap way out, if you check that box");
    expect(articleText(LIVE, "you-vs-your-dispatcher")).toContain("it prices from the load's cash cost instead");
    expect(articleText(GAME_RUN, "you-vs-your-dispatcher")).not.toContain("cash cost");
    expect(articleText(LIVE, "the-owners-limits")).toContain("The cheap way out, if you check its box, is the only way under the floor");
    expect(articleText(LIVE, "standing-orders")).toContain("It never bids under your floor (except by the cheap way out, below).");
  });

  it("the help topic never tells a player never to go under break-even; diesel follows the page's dial, not real prices", () => {
    const steps = (cfg: EconomyConfig) => helpTopics(cfg).flatMap((t) => t.steps.map((s) => s.text));
    for (const cfg of [LIVE, GAME_RUN]) {
      expect(steps(cfg)).toContain("Break-even is the rate per mile that covers the trip and nothing more. Below it, you lose money on paper.");
      expect(steps(cfg).join(" ")).not.toContain(["Never go", "under it"].join(" "));
      expect(steps(cfg).join(" ")).not.toContain("real prices");
      expect(steps(cfg)).toContain(`The price of diesel moves slowly here, ${Math.round(cfg.stabilizers.rackStepPerMonth * 100)}% a month at most. Each load's fuel surcharge covers most of a rise.`);
    }
  });

  it("the School's lessons say the cash floor with the live config, and as before with GAME_RUN", () => {
    const say = (id: string, cfg: EconomyConfig) => lessonText(lessonById(id)!, ctx(cfg));
    expect(say("when-a-truck-sits", LIVE)).toContain("down to break-even, or a load's cash cost for a truck you drive.");
    expect(say("when-a-truck-sits", GAME_RUN)).toContain("the less it asks for, down to break-even");
    expect(say("when-a-truck-sits", GAME_RUN)).not.toContain("cash cost");
    expect(say("book-between-rounds", LIVE)).toContain(`to break-even after ${LIVE.bookNow.desperation.idleHours} hours, or a load's cash cost for a truck you drive.`);
    expect(say("book-between-rounds", GAME_RUN)).toContain(`to break-even after ${GAME_RUN.bookNow.desperation.idleHours} hours. So`);
    expect(say("beat-it", LIVE)).toContain(`Its math is exact: the card's break-even, or the cash cost once a truck you drive has sat for ${LIVE.bookNow.desperation.idleHours} hours.`);
    expect(say("beat-it", GAME_RUN)).toContain("Its math is exact. It prices on the load card's own break-even.");
    expect(say("floor-and-bid", LIVE)).toContain("Your dispatcher won't take a load under it unless you allow the cheap way out.");
    expect(say("floor-and-bid", GAME_RUN)).not.toContain("won't take a load under it unless");
    expect(say("floor-and-bid", LIVE)).toContain("It stops at break-even, or a load's cash cost for a truck you drive, unless you allow the cheap way out.");
    expect(say("the-way-out", LIVE)).toContain(`There's one more rule. If a truck you drive yourself has had no load for ${LIVE.bookNow.desperation.idleHours} hours, your dispatcher only looks at a load's cash cost`);
  });
});

describe("docs batch W91b: the tail", () => {
  it("the safety card's line names the stand-in companies in a test world, the game's companies with the switch off", () => {
    expect(POLICY.others.standIns).toBe("The stand-in companies choose from the same options, and all of them keep to the law.");
    const cfg = (on: boolean) => ({ population: { humansOnly: { enabled: on, standIns: 60, standInsPerMonth: 10, standInsCap: 400 } } });
    expect(policyOthers({ cfg: cfg(true), standIns: {}, companies: [{ human: true }, { human: false }] })).toBe(POLICY.others.standIns);
    expect(policyOthers({ cfg: cfg(true), companies: [{ human: true }] })).toBe(POLICY.others.people);
    expect(policyOthers({ cfg: cfg(false), standIns: {}, companies: [{ human: true }, { human: false }] })).toBe(POLICY.others.game);
  });

  it("the desk's floor line says the cash floor in the basis line's words where it is on, and as before where it is off", () => {
    const k = LIVE.bookNow.desperation;
    const live = floorRelaxesLimitsLine(LIVE);
    expect(live).toContain(`A truck you drive yourself goes further: after ${k.idleHours} hours with no load, it takes any load that adds cash. That means fuel, tolls and wear are covered, and your own pay isn't counted. Otherwise, it never goes under break-even unless you turn on Cheap way out.`);
    expect(HAUL.basisSat(null, "1 day")).toContain("takes any load that adds cash. The load has to cover fuel, tolls and wear, but not your own pay.");
    const run = floorRelaxesLimitsLine(GAME_RUN);
    expect(run).not.toContain("adds cash");
    expect(run.endsWith(["At home, it only eases halfway.", "It never goes under break-even unless you turn on Cheap way out."].join(" "))).toBe(true);
    expect(run).toBe(PENDING.floorRelaxesLimits(k.idleHours, k.awayAfterDays, k.awayAfterDays + k.awayDays));
  });

  it("the lessons and the wiki say the cheap way out where the backhaul rule is on, and as before where it is off", () => {
    const say = (id: string, cfg: EconomyConfig) => lessonText(lessonById(id)!, ctx(cfg));
    expect(say("beat-it", LIVE)).toContain("It goes under your floor only by the cheap way out, if you allow it. You can take those by hand.");
    expect(say("beat-it", LIVE)).not.toContain("or a little under your floor");
    expect(say("beat-it", GAME_RUN)).toContain("or a little under your floor, even when that load leaves the truck exactly where you want it.");
    expect(say("floor-and-bid", LIVE)).toContain("The dispatcher still goes under the floor only by the cheap way out. The floor is what's holding your trucks back.");
    const runReply = say("floor-and-bid", GAME_RUN);
    expect(runReply).toContain(`The dispatcher still ${"never bids under the floor"}. The floor is what's holding your trucks back.`);
    expect(runReply).not.toContain("only by the cheap way out");
    expect(articleText(LIVE, "you-vs-your-dispatcher")).toContain("never books a load below your floor just because it's feeling hopeful. The one exception is the cheap way out, and only if you check its box.");
    expect(articleText(GAME_RUN, "you-vs-your-dispatcher")).toContain(`never books a load below your floor just because it's feeling hopeful${"."}`);
  });

  it("Book now's Julia line names the shippers where every broker is a player's, the brokers where the game runs them", () => {
    expect(articleText(LIVE, "book-now")).toContain("Shippers fish, the way brokers always have. They open low where they can and pay up when nobody bites. Nothing personal; I fished too, in my day.");
    expect(articleText(LIVE, "book-now")).not.toContain("Brokers fish");
    expect(articleText(LIVE, "book-now")).toContain("The game's shippers are fishing for a deal: they open low where they can, then pay up");
    expect(articleText(GAME_RUN, "book-now")).toContain("Brokers are fishing for a deal: they open low where they can, then pay up");
    expect(articleText(GAME_RUN, "book-now")).toContain("Brokers fish. They open low where they can and pay up when nobody bites.");
  });
});

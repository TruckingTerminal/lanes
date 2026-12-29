import "./seed.js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { cityFloorDay, cityLoadsAtOne, cityMult, closedHubRefusal, createTruck, createWorld, dailyFollowTrucks, formCompany, hubOpen, localFreightOn, openMapOn, openPlaceCount, type World } from "@lanes/engine";
import { WAYS } from "../../../packages/engine/test/freight-ways.js";
import { homeLine } from "../src/copy.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { brokeredSaid, localFigures, localFreightRuns, opensCityByCity, ratioLeans, tenderMost } from "../src/localfreight.js";
import { COURSES } from "../src/school/catalog.js";
import { MAX_WORDS, type Ctx, type Lesson, type Words } from "../src/school/kit.js";
import { glossary } from "../src/wiki/glossary.js";
import { buildWiki } from "../src/wiki/site.js";
import { GAME_RUN, MAP_CONFIG, OPEN_CONFIG } from "./gamerun.js";

/**
 * How a world's freight is spread over its cities, in the page's words: the map opening one city at a time
 * (freight.openMap), or every city open and each city's freight by the trucks that work there (freight.localFreight). The
 * figures a sentence says for the second (src/localfreight.ts) are the engine's own; the words follow the setting in the
 * wiki, the Guide, the School, the help and Julia's lines, each within its length; and a world runs one of the two.
 */

/** The new way with nothing moving but the trucks: the slow wave flat, and every truck in service counting 1. */
const STILL = applyLevers(OPEN_CONFIG, { "freight.followTrucks.cycleAmp": 0, "freight.workingTrucks.enabled": false, "company.maxTrucks": 10_000 });
const net = buildNetwork(hubs, STILL);
const hub = (id: string): number => net.hubs.findIndex((h) => h.id === id);
const world = (cfg: EconomyConfig = STILL): World => createWorld({ cfg, net, feeds: neutralFeeds, seed: 7 });
const loads = (w: World, i: number): number => cityMult(w, i) * cityLoadsAtOne(w, i);
const text = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig) => wikis.get(cfg) ?? wikis.set(cfg, buildWiki(cfg)).get(cfg)!;
const page = (cfg: EconomyConfig, id: string) => wiki(cfg).pages.find((p) => p.article.id === id)!;
const guide = (cfg: EconomyConfig, id: string): string => text(guidePages(cfg).find((g) => g.id === id)!.html);

describe("one way at a time", () => {
  it("the live config runs one of the two, and the page reads each as the engine does", () => {
    expect([opensCityByCity(GAME_CONFIG), localFreightRuns(GAME_CONFIG)].filter(Boolean)).toHaveLength(1);
    for (const cfg of [GAME_CONFIG, MAP_CONFIG, OPEN_CONFIG, GAME_RUN]) {
      const w = world(cfg);
      expect(localFreightRuns(cfg)).toBe(localFreightOn(w));
      expect(opensCityByCity(cfg)).toBe(openMapOn(w));
    }
    expect([opensCityByCity(MAP_CONFIG), localFreightRuns(MAP_CONFIG)]).toEqual([true, false]);
    expect([opensCityByCity(OPEN_CONFIG), localFreightRuns(OPEN_CONFIG)]).toEqual([false, true]);
    expect([opensCityByCity(GAME_RUN), localFreightRuns(GAME_RUN)]).toEqual([false, false]);
  });

  it("with every city open none refuses a company, and the starters are the homes a player may pick, as before", () => {
    const w = world();
    net.hubs.forEach((h, i) => {
      expect(hubOpen(w, i), h.id).toBe(true);
      expect(closedHubRefusal(w, h.id), h.id).toBeNull();
    });
    expect(text(page(OPEN_CONFIG, "home-hub").html)).toContain("Only starter cities can be home.");
  });
});

describe("the figures are the engine's", () => {
  const f = localFigures(STILL)!;

  it("each city's floor and the most it aims for", () => {
    const w = world();
    net.hubs.forEach((h, i) => {
      expect(f.mostOf(h), h.id).toBeCloseTo(cityLoadsAtOne(w, i) * STILL.freight.localFreight!.fullWorld, 9);
      expect(f.floorOf(h), h.id).toBeCloseTo(Math.min(cityFloorDay(w, i), cityLoadsAtOne(w, i)), 9);
    });
    dailyFollowTrucks(w, 0); // nobody has a truck yet: every city is at its floor
    net.hubs.forEach((h, i) => expect(loads(w, i), h.id).toBeCloseTo(f.aimOf(h, 0), 9));
    // The page says the places as "at least".
    net.hubs.forEach((h, i) => expect(openPlaceCount(w, i), h.id).toBeGreaterThanOrEqual(Math.min(f.leastPlaces, net.economy.byMarket[i]!.length)));
  });

  it("what a city aims for with trucks there, up to its most", () => {
    for (const [id, n] of [["MEM", 1], ["MEM", 5], ["FAR", 2], ["FAR", 40]] as const) {
      const w = world();
      const c = formCompany(w, { name: `Fleet ${id}`, role: "carrier", homeHubId: id, strategy: "test", orders: [], freePath: false, human: true });
      for (let k = 0; k < n; k++) createTruck(w, c, "owned", "workhorse", "van");
      dailyFollowTrucks(w, 0);
      expect(loads(w, hub(id)), `${id} ${n}`).toBeCloseTo(f.aimOf(net.hubs[hub(id)]!, n), 6);
    }
    expect(f.aimOf(net.hubs[hub("FAR")]!, 40)).toBe(f.mostOf(net.hubs[hub("FAR")]!));
  });

  it("are none where the freight follows the country's trucks", () => {
    expect(localFigures(MAP_CONFIG)).toBeNull();
    expect(localFigures(GAME_RUN)).toBeNull();
  });
});

describe("the words with every city open", () => {
  const ART = "the-map-opens-city-by-city";

  it("the wiki builds with nothing broken, and the article keeps its address with its own title and words", () => {
    expect(wiki(OPEN_CONFIG).problems).toEqual([]);
    const art = page(OPEN_CONFIG, ART);
    expect(art.article.section).toBe("start");
    expect(art.article.title).toBe("Every city is open, and freight follows the trucks");
    const said = text(art.html);
    const f = localFigures(OPEN_CONFIG)!;
    expect(said).toContain(`Every one of the map's ${hubs.length} cities is open from a world's first day.`);
    for (const h of [f.floorOf(hubs.find((x) => x.id === "MEM")!), f.mostOf(hubs.find((x) => x.id === "MEM")!)]) expect(said).toContain((Math.round(h * 10) / 10).toFixed(1).replace(/\.0$/, ""));
    expect(page(MAP_CONFIG, ART).article.title).toBe("The map opens city by city");
  });

  it("no page of the wiki, the Guide or the glossary says a city is closed or opens later, and both say so with the map's rule", () => {
    const later = /opens? city by city|cities that aren't open|closed cit(y|ies)|next city opens|before the next one opens|open starters?\b|starter cities open today/i;
    const all = (cfg: EconomyConfig): string[] => [
      ...wiki(cfg).pages.filter((p) => p.article.id !== "glossary").map((p) => `${p.article.id}: ${text(p.article.body)}`),
      ...guidePages(cfg).map((g) => `guide ${g.id}: ${text(g.html)}`),
      // The term "Closed city" stays: with every city open it says so.
      ...glossary(cfg).filter((g) => g.id !== "closed-city").map((g) => `glossary ${g.id}: ${text(JSON.stringify(g))}`),
    ];
    const hits = (cfg: EconomyConfig) => all(cfg).flatMap((s) => (later.test(s) ? [`${s.slice(0, 40)} ... ${later.exec(s)![0]}`] : []));
    expect(glossary(OPEN_CONFIG).find((g) => g.id === "closed-city")!.def).toContain("In this world, every city is open.");
    expect(hits(OPEN_CONFIG)).toEqual([]);
    expect(hits(MAP_CONFIG).length).toBeGreaterThan(3);
  });

  it("the shippers' first offers to brokers are the most any city makes, and the same share everywhere with the map's rule", () => {
    const pct = `${Math.round(OPEN_CONFIG.freight.npcBrokerOnlyShare * 100)}%`;
    expect([brokeredSaid(OPEN_CONFIG), brokeredSaid(MAP_CONFIG)]).toEqual([`Up to ${pct}`, `About ${pct}`]);
    expect(tenderMost(OPEN_CONFIG)).toContain("the most any city offers");
    expect([tenderMost(MAP_CONFIG), ratioLeans(MAP_CONFIG)]).toEqual(["", ""]);
    const market = guide(OPEN_CONFIG, "brokers");
    expect(market).toContain(`Up to ${pct} of NPC freight`);
    expect(market).not.toContain(`About ${pct} of NPC freight`);
    expect(guide(MAP_CONFIG, "brokers")).toContain(`About ${pct} of NPC freight`);
  });
});

/** Every line the lessons say in a context, with its lesson. */
function schoolLines(cfg: EconomyConfig): string[] {
  const x: Ctx = { cfg, w: null, c: null, live: false };
  const w = (v: Words | undefined): string => (v === undefined ? "" : typeof v === "string" ? v : v(x));
  const steps = (l: Lesson): string[] =>
    l.steps.flatMap((s) => (s.kind === "check" ? [w(s.ask), ...s.answers.flatMap((a) => [w(a.text), w(a.reply)])] : s.kind === "show" ? [w(s.say), w(s.notHere)] : [w(s.say)]));
  return COURSES.flatMap((c) => c.lessons.flatMap((l) => steps(l).map((t) => `${l.id}: ${t}`)));
}

describe.each([
  ["the map opens city by city", MAP_CONFIG],
  ["every city open", OPEN_CONFIG],
] as const)("the School and Julia's line, %s", (_, cfg) => {
  it("every step keeps to its length, and says this way", () => {
    const lines = schoolLines(cfg);
    for (const s of lines) expect(s.split(/\s+/).filter(Boolean).length - 1, s).toBeLessThanOrEqual(MAX_WORDS);
    const all = lines.join("\n");
    const local = localFreightRuns(cfg);
    expect(all.includes("my three picks among the starter cities open today.")).toBe(!local);
    expect(all.includes("my three picks among the starter cities.")).toBe(local);
    expect(all.includes("far less where few trucks work")).toBe(local);
    for (const thin of [false, true]) expect(homeLine(cfg, thin).includes("open today")).toBe(!local);
  });
});

/** The help lines and the screens' notes are written once, from the live config: read here with the live levers set each way. */
describe.each(WAYS)("the help, %s", (_, way) => {
  let lines: { help: Record<string, string | ((a: string) => string)>; max: number; notes: [string, number][]; notesMax: number; hubAll: string };
  beforeAll(async () => {
    vi.resetModules();
    const { LIVE_LEVERS } = await import("@lanes/config");
    Object.assign(LIVE_LEVERS, way);
    const h = await import("../src/helplines.js");
    const n = await import("../src/help/screens.js");
    const hubAll = n.noteText(n.SCREEN_NOTES["hub.all"]);
    lines = { help: h.HELP as never, max: h.HELP_MAX, notes: Object.entries(n.SCREEN_NOTES).map(([k, v]) => [k, n.noteText(v).length]), notesMax: n.NOTE_MAX, hubAll };
  });
  afterAll(() => vi.resetModules());

  it("every line and note keeps to its length, and says this way", () => {
    for (const [k, v] of Object.entries(lines.help)) if (typeof v === "string") expect(v.length, k).toBeLessThanOrEqual(lines.max);
    for (const [k, n] of lines.notes) expect(n, k).toBeLessThanOrEqual(lines.notesMax);
    const later = way["freight.openMap.enabled"];
    expect((lines.help["hub.all"] as string).includes("aren't open yet")).toBe(later);
    expect(lines.hubAll.includes("open later")).toBe(later);
    expect((lines.help["company.fold.market"] as string).includes("stays near normal")).toBe(!later);
  });
});

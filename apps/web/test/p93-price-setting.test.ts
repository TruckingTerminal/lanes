import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { memoryLift, tally, npcKey } from "@lanes/engine";
import { WINDOWS } from "../src/copy-windows.js";
import { TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { baselineFollows, lostFreightLifts, ratioEnd } from "../src/rateset.js";
import { COURSES } from "../src/school/catalog.js";
import type { Ctx, Words } from "../src/school/kit.js";
import { S } from "../src/state.js";
import { Intel } from "../src/ui/panels/Intel.js";
import { hubLosses } from "../src/windowsui.js";
import { buildWiki } from "../src/wiki/site.js";
import { GAME_RUN, MAP_CONFIG, OPEN_CONFIG } from "./gamerun.js";
import { byKey } from "./helpguard.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * Page batch P93, item 1: what the page says sets a market's rate, read from the config (rateset.ts). With
 * windows.lostMemoryWeight over 0 a lost load lifts the loads posted there next, at 0 it stops counting once it is gone;
 * with freight.followTrucks.capacityFollows the baseline of trucks moves with the freight posted; and the ratio's ends are
 * printed from the config. Each line is read with the switches as the game has them, and with them moved. All of it is read
 * both ways the freight can be placed (freight-ways.ts): with the map opening city by city, and with every city open, where
 * each market's baseline always moves with its own freight.
 */
const sets = (base: EconomyConfig) => {
  const OFF = applyLevers(base, { "windows.lostMemoryWeight": 1, "windows.ratioClampTop": 6, "freight.followTrucks.capacityFollows": false });
  return {
    OFF,
    LOST: applyLevers(OFF, { "windows.lostMemoryWeight": 0 }),
    FOLLOWS: applyLevers(OFF, { "freight.followTrucks.capacityFollows": true }),
    ON: applyLevers(OFF, { "windows.lostMemoryWeight": 0, "windows.ratioClampTop": 2.5, "freight.followTrucks.capacityFollows": true }),
  };
};
const { OFF, LOST, FOLLOWS, ON } = sets(MAP_CONFIG);
const OPEN = sets(OPEN_CONFIG);

const plain = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,;:)])/g, "$1");
const wikis = new Map<EconomyConfig, Map<string, string>>();
function wiki(cfg: EconomyConfig, id: string): string {
  if (!wikis.has(cfg)) wikis.set(cfg, new Map(buildWiki(cfg).pages.map((p) => [p.article.id, plain(p.html)])));
  return wikis.get(cfg)!.get(id)!;
}
const guide = (cfg: EconomyConfig): string => plain(guidePages(cfg).map((p) => p.html).join("\n"));
function lesson(cfg: EconomyConfig, id: string): string {
  const x: Ctx = { cfg, w: null, c: null, live: false };
  const say = (v: Words): string => (typeof v === "string" ? v : v(x));
  const l = COURSES.flatMap((c) => c.lessons).find((q) => q.id === id)!;
  return l.steps.map((s) => ("say" in s ? say(s.say) : "")).join("\n");
}

describe("the terms the words read", () => {
  it("lost freight lifts with a weight over 0 and windows on; the baseline follows with both switches on", () => {
    expect([OFF, LOST, FOLLOWS, ON].map(lostFreightLifts)).toEqual([true, false, true, false]);
    expect(lostFreightLifts(applyLevers(OFF, { "windows.lostMemoryWeight": 0.5 }))).toBe(true);
    expect(lostFreightLifts(applyLevers(OFF, { "windows.enabled": false }))).toBe(false);
    expect([OFF, LOST, FOLLOWS, ON].map(baselineFollows)).toEqual([false, false, true, true]);
    expect(baselineFollows(applyLevers(FOLLOWS, { "freight.followTrucks.enabled": false }))).toBe(false);
    // With every city open the lost freight's weight reads the same, and the baseline moves whatever capacityFollows says.
    const open = [OPEN.OFF, OPEN.LOST, OPEN.FOLLOWS, OPEN.ON];
    expect(open.map(lostFreightLifts)).toEqual([true, false, true, false]);
    expect(open.map(baselineFollows)).toEqual([true, true, true, true]);
    expect(baselineFollows(applyLevers(OPEN.ON, { "freight.followTrucks.enabled": false }))).toBe(false);
  });

  it("an end of the ratio to one decimal, a whole number as it is", () => {
    expect([6, 3, 2.5, 0.5, 2.25].map(ratioEnd)).toEqual(["6", "3", "2.5", "0.5", "2.3"]);
  });
});

/** Where each line stands, what it says while lost freight lifts the next loads, and what it says where it doesn't. */
const LOST_LINES: [string, (cfg: EconomyConfig) => string, string, string][] = [
  ["How rates are set: the count", (c) => wiki(c, "how-rates-are-set"), "Freight that went unhauled lately counts too.", "One that's lost when its pickup closes stops counting once it's gone. Pay follows the loads waiting and the trucks free near the city right now."],
  ["How rates are set: what it means for you", (c) => wiki(c, "how-rates-are-set"), "A market that loses freight posts higher next time. Rates respond to unhauled loads within days.", "A market that has lost freight doesn't post higher for it."],
  ["Read a market", (c) => wiki(c, "read-a-market"), "and the freight lost there lately because no truck came, so a market that's short on trucks still shows up as short.", "the freight posted this round and the open loads ready today. Once a load is lost because no truck came, it stops counting."],
  ["Reading the market", (c) => wiki(c, "reading-the-market"), "So the next loads posted there are priced higher.", "Once a load is lost, it leaves the loads-per-truck reading."],
  ["Book now", (c) => wiki(c, "book-now"), "When a shipper's freight goes unhauled in a market, the next rates posted there go up.", "The next rates posted there depend on the loads waiting and the trucks free near the city, not the load that's gone."],
  ["How freight is priced", (c) => wiki(c, "how-freight-is-priced"), "and freight that went unhauled lately counts as extra demand.", "and a load nobody hauled stops counting as demand once it's gone."],
  ["Life of a load", (c) => wiki(c, "life-of-a-load"), "and the market where it was posted pays a little more next time, because it was short on trucks.", "and it stops counting. What the market pays next depends on the loads still waiting and the trucks free near the city."],
  ["Intel: lost loads", (c) => wiki(c, "intel"), "Next to each city, you'll see how much that has lifted the rates the shippers there post next.", "Losing one doesn't lift what gets posted there next, because a lost load stops counting once it's gone"],
  ["Intel: how to use it", (c) => wiki(c, "intel"), "a city where carriers are short, and rates are on the way up.", "a city where carriers are short. The loads already gone don't lift its rates"],
  ["the screens' table", (c) => wiki(c, "screens-more"), "city by city, and how that nudged the rates there.", "city by city. Lost loads stop counting"],
  ["the Guide", guide, "When NPC freight is lost in a market, the next rates posted there go up.", "Once it's gone, it stops counting. The next rates posted there follow the loads waiting and the trucks free nearby."],
  ["the School", (c) => lesson(c, "intel-and-your-page"), "It also shows how much that raised the rates posted there next.", "But it pays by what's waiting there now. Loads that are already gone don't count anymore."],
];

/** The lines that say it in other words with every city open, where a city's leftover loads count by its trucks. */
const OPEN_LINES = new Map<string, readonly [string, string]>([
  ["How rates are set: the count", ["Freight that went unhauled lately counts too.", "One that's lost when its pickup closes stops counting once it's gone. Pay follows the new loads and the trucks free near the city right now."]],
  ["Read a market", ["The freight lost there lately because no truck came counts too, so a market that's short on trucks still shows up as short.", "so leftover loads in a quiet city barely count. Once a load is lost because no truck came, it stops counting."]],
]);

describe("lost freight", () => {
  for (const [way, s] of [["the map opens city by city", { OFF, LOST, ON }], ["every city open", OPEN]] as const)
    for (const [name, read, first, then] of LOST_LINES)
      it(`${name}: as windows.lostMemoryWeight has it, ${way}`, () => {
        const [lifts, gone] = (s === OPEN ? OPEN_LINES.get(name) : undefined) ?? [first, then];
        expect(read(s.OFF)).toContain(lifts);
        expect(read(s.OFF)).not.toContain(gone);
        for (const cfg of [s.LOST, s.ON]) {
          expect(read(cfg)).toContain(gone);
          expect(read(cfg)).not.toContain(lifts);
        }
      }, 60_000);

  it("the lost loads' help line, both ways, inside the limit", () => {
    expect(helpLine("intel.lost", WINDOWS.hubLostHelp(true))).toBe("Shows where loads were lost because nobody took them, city by city, and how that nudged the rates there.");
    expect(helpLine("intel.lost", WINDOWS.hubLostHelp(false))).toBe("Shows where loads were lost because nobody took them, city by city. Lost loads stop counting. Pay follows the loads and trucks there now.");
    for (const lifts of [true, false]) expect(helpLine("intel.lost", WINDOWS.hubLostHelp(lifts))!.length).toBeLessThanOrEqual(HELP_MAX);
  });
});

describe("the baseline of trucks", () => {
  it("How rates are set: fixed with the switch off, moving with the freight posted with it on", () => {
    const off = wiki(OFF, "how-rates-are-set");
    expect(off).toContain("The truck count starts with a baseline that every market has, sized to the market. The companies' trucks sitting idle there are added to it.");
    expect(off).toContain("The baseline doesn't change with who's playing");
    expect(off).not.toContain("doesn't lift rates by itself");
    for (const cfg of [FOLLOWS, ON]) {
      const on = wiki(cfg, "how-rates-are-set");
      expect(on).toContain("sized to the market and scaled with the freight the trucks at work bring. The companies' trucks sitting idle there are added to it.");
      expect(on).toContain("It grows and shrinks with the freight posted for all the trucks at work, wherever they are");
      expect(on).toContain("freight that grows because more trucks are working doesn't lift rates by itself. The cycle still moves them.");
      expect(on).not.toContain("The baseline doesn't change");
    }
  }, 60_000);

  it("Read a market: the background count", () => {
    expect(wiki(OFF, "read-a-market")).toContain("a steady background count based on the city's size, plus");
    const on = wiki(FOLLOWS, "read-a-market");
    expect(on).toContain("a background count based on the city's size, which moves with the freight that working trucks bring, plus");
    expect(on).toContain("freight that grows this way doesn't raise a city's rates by itself. The swing of the cycle still does.");
    expect(on).not.toContain("steady background count");
  }, 60_000);

  it("with every city open both articles say it moves with each market's own freight, whatever capacityFollows says", () => {
    for (const cfg of [OPEN.OFF, OPEN.ON]) {
      const rates = wiki(cfg, "how-rates-are-set");
      expect(rates).toContain("sized to the market and scaled with the freight it posts. The companies' trucks sitting idle there are added to it.");
      expect(rates).toContain("It grows and shrinks with the freight that market posts.");
      expect(rates).toContain("so a city doesn't pay more just because more trucks work there. The cycle still moves rates.");
      expect(rates).not.toContain("The baseline doesn't change");
      const read = wiki(cfg, "read-a-market");
      expect(read).toContain("a background count that moves with the freight the city posts, plus");
      expect(read).not.toContain("steady background count");
    }
  }, 60_000);
});

describe("the ratio's ends", () => {
  it("printed from the config where they are shown", () => {
    for (const cfg of [OFF, ON, OPEN.OFF, OPEN.ON]) {
      const lo = ratioEnd(cfg.rates.ratioClamp[0]);
      const hi = ratioEnd(cfg.windows!.ratioClampTop);
      expect(wiki(cfg, "how-rates-are-set")).toContain(`The reading is held between ${lo} and ${hi} loads per truck.`);
      expect(wiki(cfg, "read-a-market")).toContain(`held between ${lo} and ${hi}.`);
      expect(wiki(cfg, "reading-the-market")).toContain(`"${hi}+" means the reading is at its highest.`);
    }
    expect(wiki(ON, "how-rates-are-set")).toContain("and 2.5 loads per truck.");
  }, 60_000);
});

describe("Intel's lost loads", () => {
  let g: TestGame;
  const savedGame = S.game;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 9_311, GAME_RUN);
    g.join("Lost Load Freight", "oo", "DAL");
    for (let i = 0; i < 4_000; i++) tally(g.w, npcKey(7), "lost");
    // The ratio with the lost freight in it over the ratio without, as a round leaves them (freight.ts).
    g.w.lastRatioEq = g.w.lastRatioEq.map(() => 2);
    g.w.lastRatioEqBase = g.w.lastRatioEq.map(() => 1);
  }, 180_000);
  afterAll(() => void (S.game = savedGame));

  /** The fold as drawn: its help line's argument and its rows. */
  const fold = (cfg: EconomyConfig): Promise<{ arg: string | null; rows: string[] }> => {
    const was = g.w.cfg;
    g.w.cfg = cfg;
    S.game = g as never;
    return withMiniDom((root) => {
      draw(root, h(Intel, null));
      const s = byKey(root, "intel.lost");
      return { arg: s.getAttribute("data-help-arg"), rows: all(s.parentNode as never).filter((e) => e.localName === "p").map((e) => e.textContent) };
    }).finally(() => void (g.w.cfg = was));
  };

  it("shows the lift while the memory lifts the rates, and none at a weight of 0", async () => {
    expect(memoryLift(g.w, 7, "van")).toBeGreaterThan(1);
    const name = g.w.net.hubs[7]!.name;
    const lost = hubLosses(g.w).find((x) => x.hub === 7)!;
    expect(lost.liftPct).toMatch(/^[1-9]\d*%$/);
    const on = await fold(g.w.cfg);
    expect(on.arg).toBe(WINDOWS.hubLostHelp(true));
    expect(on.rows).toContain(WINDOWS.hubLost(name, lost.lost, lost.liftPct));
    const off = await fold(applyLevers(g.w.cfg, { "windows.lostMemoryWeight": 0 }));
    expect(off.arg).toBe(WINDOWS.hubLostHelp(false));
    expect(off.rows).toContain(WINDOWS.hubLost(name, lost.lost, null));
  });
});

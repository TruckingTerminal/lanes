import "./seed.js";
import { MAP_OPENS } from "../../../packages/engine/test/freight-ways.js";
import { h } from "preact";
import { afterEach, describe, expect } from "vitest";
import { applyLevers } from "@lanes/config";
import { hubOpen } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { stepScope } from "../src/walkthrough.js";
import { ChooseHub, ringedHubs } from "../src/ui/ChooseHub.js";
import { CityPane } from "../src/ui/CityPane.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { ExplainSheet } from "../src/ui/Explain.js";
import { closeHero, HeroMoment, showHero } from "../src/ui/HeroMoment.js";
import { MapView } from "../src/ui/MapRegion.js";
import { Nav, RackBody, WatchPanel } from "../src/ui/Rack.js";
import { ReturnCard } from "../src/ui/ReturnCard.js";
import { LadderSheet } from "../src/ui/Standing.js";
import { TopBar } from "../src/ui/TopBar.js";
import { Caption } from "../src/ui/Walkthrough.js";
import { WhatNowAnswer, WhatNowChip } from "../src/ui/WhatNow.js";
import { backs, byKey, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, MiniEl, press, settle } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The help-line guard for the shell, the map, the city, the overlays, Julia's screens and the world screens (helpguard.ts). A screen stands in TODO by name until
 * every control on it has its line and the screen has its way back; then it moves to SCREENS with a way to render it,
 * and from then on a new control on it with no line fails this test.
 */

const KEEP = ["tab", "sheet", "entry", "cityView", "explain", "confirm", "ladder", "guidePage", "intel", "returnCard", "lastReturn", "whatNow", "speed"] as const;
const bag = S as unknown as Record<string, unknown>;
const saved = Object.fromEntries(KEEP.map((k) => [k, structuredClone(bag[k])]));
const savedGame = S.game;
afterEach(() => {
  closeHero();
  for (const k of KEEP) bag[k] = structuredClone(saved[k]);
  S.game = savedGame;
});

// The icons and pictures paint on a canvas: here a canvas takes the paint and keeps none of it. The settle hook asks
// whether a text box has the focus; none has.
const ctx2d: unknown = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : () => undefined), set: () => true });
const proto = MiniEl.prototype as unknown as Record<string, unknown>;
proto.getContext = () => ctx2d;
proto.toDataURL ??= () => "data:,";
const glob = globalThis as Record<string, unknown>;
for (const k of ["HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement"]) glob[k] ??= class {};

const LAX = (g: TestGame): number => g.w.net.hubs.findIndex((x) => x.id === "LAX");

// One world before a company and one company, made once: the screens read them and change only the page's state.
let before: Promise<TestGame> | null = null;
let after: Promise<TestGame> | null = null;
/** A test world before its company: the hub choice. */
async function choosing(): Promise<TestGame> {
  const g = await (before ??= TestGame.create(undefined, undefined, 5_151, GAME_RUN));
  S.game = g as never;
  S.entry = { ...S.entry, stage: "home", hub: null, rings: null };
  return g;
}
/** A world with the map opening one city at a time (freight.openMap), before its company and with one: closed cities in both. */
const OPEN_MAP = applyLevers(GAME_RUN, { "population.humansOnly.enabled": true, "population.dial.enabled": false, "freight.workingTrucks.enabled": true, "freight.followTrucks.enabled": true, ...MAP_OPENS });
let openBefore: Promise<TestGame> | null = null;
let openAfter: Promise<TestGame> | null = null;
async function openMapChoosing(): Promise<TestGame> {
  const g = await (openBefore ??= TestGame.create(undefined, undefined, 5_152, OPEN_MAP));
  S.game = g as never;
  S.entry = { ...S.entry, stage: "home", hub: null, rings: null };
  return g;
}
async function openMapPlaying(): Promise<TestGame> {
  const g = await (openAfter ??= TestGame.create(undefined, undefined, 5_152, OPEN_MAP).then((x) => (x.join("Shut Gate Freight", "oo", "DAL"), x)));
  g.player!.firstHandBidDay = 0;
  S.game = g as never;
  S.tab = "fleet";
  return g;
}
/** A company at Los Angeles; unless `locked`, its first load's lock lifted so every tab opens. */
async function playing(locked = false): Promise<TestGame> {
  const g = await (after ??= TestGame.create(undefined, undefined, 5_151, GAME_RUN).then((x) => (x.join("Mesa Lantern Freight", "oo", "LAX"), x)));
  g.player!.firstHandBidDay = locked ? null : 0;
  S.game = g as never;
  S.tab = "fleet";
  return g;
}
/** A sheet stands at the page's top (a portal into the body): here the root is the body too. */
function sheet(root: MiniEl, tree: Parameters<typeof draw>[1]): void {
  (document as unknown as { body: MiniEl }).body = root;
  draw(root, tree);
}
const under = (tab: typeof S.tab) => async (root: MiniEl) => {
  await playing();
  S.tab = tab;
  draw(root, h(RackBody, null));
};

const SCREENS: Screen[] = [
  // --- The first minutes: the hub choice, step by step --------------------------------------------------------------
  {
    name: "Choose a home: Julia's three",
    show: async (root) => {
      await choosing();
      draw(root, h(ChooseHub, null));
      expect(all(root).filter((e) => e.getAttribute("data-help") === "hub.pick").length).toBe(3);
    },
    back: null,
    note: "hub.three",
  },
  {
    name: "Choose a home: all hubs, its Back to the three",
    show: async (root) => {
      await choosing();
      draw(root, h(ChooseHub, null));
      press(byKey(root, "hub.all"));
      await settle();
      expect(backs(root)[0]!.getAttribute("data-help-arg")).toBe("Julia's three picks");
    },
    back: "back",
    note: "hub.all",
  },
  {
    name: "Choose a home: all hubs with cities not open yet, its Back to the three",
    show: async (root) => {
      await openMapChoosing();
      draw(root, h(ChooseHub, null));
      press(byKey(root, "hub.all"));
      await settle();
      expect(all(root).filter((e) => e.getAttribute("data-help") === "hub.rowClosed").length).toBeGreaterThan(0);
    },
    back: "back",
    note: "hub.all",
  },
  {
    name: "Choose a home: a closed city's card, its Back to the three",
    show: async (root) => {
      const g = await openMapChoosing();
      const hub = g.w.net.hubs.findIndex((_, i) => !hubOpen(g.w, i));
      S.entry = { ...S.entry, stage: "card", hub };
      draw(root, h(ChooseHub, null));
      expect(all(root).filter((e) => e.getAttribute("data-help") === "hub.startHere").length).toBe(0);
    },
    back: "back",
    note: "hub.card",
  },
  {
    name: "Choose a home: a hub's card, its Back to the three",
    show: async (root) => {
      const g = await choosing();
      S.entry = { ...S.entry, stage: "card", hub: ringedHubs()[0]! };
      draw(root, h(ChooseHub, null));
      expect(byKey(root, "hub.startHere").getAttribute("data-help-arg")).toBe(g.w.net.hubs[ringedHubs()[0]!]!.name);
    },
    back: "back",
    note: "hub.card",
  },
  {
    name: "Choose a home: a hub's board, its Back to the hub's card",
    show: async (root) => {
      const g = await choosing();
      const hub = ringedHubs()[0]!;
      S.entry = { ...S.entry, stage: "card", hub };
      draw(root, h(ChooseHub, null));
      press(byKey(root, "hub.seeBoard"));
      await settle();
      expect(backs(root)[0]!.getAttribute("data-help-arg")).toBe(g.w.net.hubs[hub]!.name);
    },
    back: "back",
    note: "hub.board",
  },
  {
    name: "Choose a home: naming the company, its Back to the three",
    show: async (root) => {
      await choosing();
      S.entry = { ...S.entry, stage: "name", hub: ringedHubs()[0]! };
      draw(root, h(ChooseHub, null));
      expect(byKey(root, "field.name")).toBeTruthy();
      expect(byKey(root, "hub.about")).toBeTruthy();
    },
    back: "back",
    note: "hub.name",
  },

  // --- The shell ----------------------------------------------------------------------------------------------------
  {
    name: "Top bar: the company and the speeds",
    show: async (root) => {
      await playing();
      draw(root, h(TopBar, null));
      expect(byKey(root, "top.company").getAttribute("data-help-arg")).toBe("Mesa Lantern Freight");
      expect(byKey(root, "menu.open").getAttribute("aria-expanded")).toBe("false");
    },
    back: null,
  },
  {
    name: "Top bar: the phone's speeds, open, with their Close",
    show: async (root) => {
      await playing();
      draw(root, h(TopBar, null));
      press(byKey(root, "top.speedPick"));
      await settle();
      expect(byKey(root, "top.listClose").getAttribute("aria-expanded")).toBe("true");
      expect(all(root).filter((e) => (e.getAttribute("class") ?? "").includes("speedrow")).length).toBe(5);
    },
    back: "close",
    // A list over the bar, not a screen: no note.
    note: null,
  },
  {
    name: "Nav tabs before the first load (the locked ones say why)",
    show: async (root) => {
      await playing(true);
      draw(root, h(Nav, null));
      expect(byKey(root, "nav.locked")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Nav tabs",
    show: async (root) => {
      await playing();
      draw(root, h(Nav, null));
      expect(byKey(root, "nav.loads")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Map controls",
    show: async (root) => {
      await playing();
      draw(root, h(MapView, null));
      // At the fit the readout says Fit, so its button shows only once zoomed in.
      expect(byKey(root, "map.zoomOut").getAttribute("data-help-shut")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Watch panel (another tab plays)",
    show: async (root) => {
      await choosing();
      const live = S.live;
      S.live = { pending: () => [], lease: "busy" } as never;
      try {
        draw(root, h(WatchPanel, null));
        expect(byKey(root, "watch.takeover")).toBeTruthy();
      } finally {
        S.live = live;
      }
    },
    back: null,
    note: "watch",
  },

  // --- A city's page ------------------------------------------------------------------------------------------------
  {
    name: "City pane: its Close (a city out of the truck's reach, so no load tickets: those are the Loads board's cards)",
    show: async (root) => {
      const g = await playing();
      S.cityView = g.w.net.hubs.findIndex((x) => x.id === "MIA");
      expect(S.cityView).toBeGreaterThan(-1);
      draw(root, h(CityPane, null));
      expect(byKey(root, "city.board")).toBeTruthy();
    },
    back: "close",
    note: "city",
  },
  {
    name: "City pane: a city not open yet, its Close",
    show: async (root) => {
      const g = await openMapPlaying();
      S.cityView = g.w.net.hubs.findIndex((_, i) => !hubOpen(g.w, i));
      expect(S.cityView).toBeGreaterThan(-1);
      draw(root, h(CityPane, null));
      expect(all(root).filter((e) => e.getAttribute("data-help") === "city.board").length).toBe(0);
    },
    back: "close",
    note: "city",
  },

  // --- The overlays -------------------------------------------------------------------------------------------------
  {
    name: "Explain sheet: one Close at its head",
    show: async (root) => {
      await playing();
      S.explain = { key: "truck.eta", ctx: {}, label: "ETA", value: "Fri 09:00", tab: "fleet" };
      sheet(root, h(ExplainSheet, null));
      expect(byKey(root, "explain.ask")).toBeTruthy();
    },
    back: "close",
    note: null,
  },
  {
    name: "Confirm sheet (its answers are the way out)",
    show: async (root) => {
      await playing();
      S.confirm = { verb: "Buy", item: "this truck", costFd: 1_000, does: "A truck of your own.", risk: null, run: () => undefined, openedAt: 0, swap: false, tab: "fleet" };
      sheet(root, h(ConfirmSheet, null));
      expect(byKey(root, "confirm.cancel")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Hero moment (Back to work is the way out)",
    show: async (root) => {
      await playing();
      showHero({ name: "truck", title: "A truck of your own" });
      draw(root, h(HeroMoment, null));
      expect(byKey(root, "hero.ok")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "A market's ladder: its Close",
    show: async (root) => {
      const g = await playing();
      S.ladder = LAX(g);
      draw(root, h(LadderSheet, null));
    },
    back: "close",
    note: "standing.ladder",
  },

  // --- Julia --------------------------------------------------------------------------------------------------------
  {
    name: "Julia's caption",
    show: async (root) => {
      await playing(true);
      draw(root, h(Caption, null));
    },
    back: null,
  },
  {
    name: "What now? and its answer",
    show: async (root) => {
      await playing(true);
      draw(root, h("div", null, h(WhatNowChip, null), h(WhatNowAnswer, null)));
      press(byKey(root, "now.chip"));
      await settle();
      draw(root, h("div", null, h(WhatNowChip, null), h(WhatNowAnswer, null)));
      expect(byKey(root, "now.notNow")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "The return card",
    show: async (root) => {
      const g = await playing();
      S.returnCard = { scope: stepScope(g.w, g.player!), live: false, delivered: 1, inFd: 1_800, outFd: 400, late: 0, tickets: 0, month: null, breakdowns: 0, backT: g.w.t };
      draw(root, h(ReturnCard, null));
      expect(byKey(root, "ret.ok")).toBeTruthy();
    },
    back: null,
  },
  { name: "Julia's page under More: its Back to More", show: under("iuliia"), back: "back", note: "iuliia" },

  // --- More and the world screens -----------------------------------------------------------------------------------
  {
    name: "More: the tiles, the find doors open",
    show: async (root) => {
      await under("more")(root);
      press(byKey(root, "more.cities"));
      await settle();
      expect(byKey(root, "more.cityRow")).toBeTruthy();
      expect(byKey(root, "more.citiesShut").getAttribute("aria-expanded")).toBe("true");
    },
    back: null,
    note: "more",
  },
  {
    name: "A screen not open yet (the Back Lot): its card, Tell us what you'd want here, its Back to More",
    show: async (root) => {
      await under("backlot")(root);
      expect(byKey(root, "more.askIdea")).toBeTruthy();
    },
    back: "back",
    note: "teaser",
  },
  { name: "Help's front: its Back to More", show: under("guide"), back: "back", note: "guide" },
  {
    name: "A Help topic: its Back to All help, and only that one",
    show: async (root) => {
      await under("guide")(root);
      press(byKey(root, "guide.topic"));
      await settle();
      expect(backs(root)[0]!.getAttribute("data-help-arg")).toBe("All help");
    },
    back: "back",
    note: "guide",
  },
  { name: "Intel: its Back to More", show: under("intel"), back: "back", note: "intel" },
  {
    name: "A company's page on Intel: its Back to Intel, and only that one",
    show: async (root) => {
      await under("intel")(root);
      press(byKey(root, "intel.every"), "toggle");
      await settle();
      press(byKey(root, "intel.open"));
      await settle();
      expect(S.intel.card).not.toBeNull();
      expect(backs(root)[0]!.getAttribute("data-help-arg")).toBe("Intel");
    },
    back: "back",
    note: "intel.card",
  },
  { name: "Standing, with its Contracts card: its Back to More", show: under("standing"), back: "back", note: "standing" },
  { name: "Ranks: its Back to More", show: under("ranks"), back: "back", note: "ranks" },
  // Rates opens at the first delivery: before it, its card says when (help-screens.test.ts names its note).
  { name: "Rates: its Back to More", show: under("rates"), back: "back", note: "teaser" },
];

const TODO: string[] = [];

describe("help lines: the shell, the map, the city, the overlays, Julia's screens and the world screens", () => guardScreens(SCREENS, TODO));

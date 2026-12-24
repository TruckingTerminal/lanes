import "./seed.js";
import { h } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig, type Equipment } from "@lanes/config";
import { followByTrailerOn, followFactor, type Company, type World } from "@lanes/engine";
import { starterBreakEven } from "../src/breakeven.js";
import { HUB_TRAILER } from "../src/copy-cockpit.js";
import { TRAILER_NAME } from "../src/format.js";
import { TestGame } from "../src/game.js";
import { cardTrailers, hubFacts, seasonLine, seasonMeasure, shippersPost } from "../src/hubcard.js";
import { S } from "../src/state.js";
import { ChooseHub } from "../src/ui/ChooseHub.js";
import { GAME_RUN } from "./gamerun.js";
import { all, draw, paperCanvas, settle, withMiniDom } from "./minidom.js";

/**
 * Page batch P92, item 3: with freight.followTrucks.byTrailer on, the hub card's season line reads each trailer the company
 * runs (hubcard.ts cardTrailers: its trucks' trailers, van first; with no truck, the trailer it would start with; with no
 * company, the van), each labelled with the trailer's name, and each trailer's measure reads its own loads, a starter with
 * that trailer and its own shippersPost. A company that runs only vans, no company, and the switch off read the card as the
 * van alone, the same facts as with no company given.
 */

const BY = applyLevers(GAME_RUN, { "freight.followTrucks.enabled": true, "freight.followTrucks.byTrailer.enabled": true });

const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const KEEP = ["entry", "tab", "sheet", "selHub"] as const;
const bag = S as unknown as Record<string, unknown>;
const saved = Object.fromEntries(KEEP.map((k) => [k, structuredClone(bag[k] ?? null)]));
const savedGame = S.game;

let vans: TestGame;
let mixed: TestGame;
let vanCo: Company;
let mixCo: Company;
let hub: number;

beforeAll(async () => {
  vans = await TestGame.create(undefined, undefined, 9_294, BY);
  vanCo = vans.join("Van Only Freight", "oo", "DAL")!;
  mixed = await TestGame.create(undefined, undefined, 9_295, BY);
  mixCo = mixed.join("Two Trailer Freight", "fleet", "DAL")!;
  hub = vans.w.net.hubs.findIndex((x) => x.id === "DAL");
  const gl = globalThis as Record<string, unknown>;
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in gl)) gl[k] = class {};
}, 180_000);
afterEach(() => {
  for (const k of KEEP) bag[k] = structuredClone(saved[k]);
});
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = savedGame;
});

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

/** The season measure for a trailer, worked out here: its good loads per round of its base freight at the hub. */
function measureOf(w: World, i: number, eq: Equipment): number {
  let good = 0;
  for (const l of w.loads.values()) if (l.status === "open" && l.equipment === eq && l.origin === i && l.ceiling / starterBreakEven(w, i, l, eq) - 1 >= w.cfg.ui.season.margin) good++;
  const f = w.cfg.freight;
  const total = w.net.hubs.reduce((a, x) => a + x.weight, 0);
  const x = w.net.hubs[i]!;
  const base = ((f.baseLoadsPerRound * x.weight) / total) * f.equipmentShare[eq] * x.imbalance[eq] * followFactor(w, i, eq);
  return base > 0 ? good / base : 0;
}

/** The hub card's season lines as drawn for the company in view. */
async function cardLines(g: TestGame): Promise<string[]> {
  S.game = g as never;
  S.entry = { ...S.entry, stage: "card", hub, rings: null };
  return withMiniDom(async (root) => {
    paperCanvas();
    draw(root, h(ChooseHub, null));
    await settle();
    const card = all(root).find((e) => (e.getAttribute("class") ?? "").split(" ").includes("hubcard-full"))!;
    return card.children.filter((e) => e.localName === "p" && e.getAttribute("class") === "muted").map((e) => e.textContent);
  });
}

describe("the trailers the card reads", () => {
  it("the switch is on in these worlds, and each trailer's measure reads its own freight", () => {
    for (const g of [vans, mixed]) {
      expect(followByTrailerOn(g.w)).toBe(true);
      for (const eq of ["van", "reefer", "flatbed"] as const) {
        expect(shippersPost(g.w, hub, eq)).toBe(followFactor(g.w, hub, eq));
        expect(seasonMeasure(g.w, hub, eq)).toBeCloseTo(measureOf(g.w, hub, eq), 12);
      }
      expect(seasonMeasure(g.w, hub)).toBe(seasonMeasure(g.w, hub, "van"));
      expect(seasonLine(g.w, hub)).toBe(seasonLine(g.w, hub, "van"));
    }
  });

  it("each trailer the company runs, van first; with no truck the trailer it would start with; with no company the van", () => {
    expect(cardTrailers(vans.w, null)).toEqual(["van"]);
    expect(cardTrailers(vans.w, vanCo)).toEqual(["van"]);
    expect(cardTrailers(mixed.w, mixCo)).toEqual(["van", "reefer"]);
    const fleet = vans.w.trucksByCompany.get(vanCo.id)!;
    vans.w.trucksByCompany.set(vanCo.id, []);
    try {
      expect(cardTrailers(vans.w, vanCo)).toEqual(["van"]);
      vanCo.leaseTrailer = "reefer";
      expect(cardTrailers(vans.w, vanCo)).toEqual(["reefer"]);
    } finally {
      delete vanCo.leaseTrailer;
      vans.w.trucksByCompany.set(vanCo.id, fleet);
    }
  });

  it("with the switch off, the van alone whatever the company runs", () => {
    withRules(mixed.w, { "freight.followTrucks.byTrailer.enabled": false }, () => {
      expect(cardTrailers(mixed.w, mixCo)).toEqual(["van"]);
      expect(hubFacts(mixed.w, hub, mixCo)).toEqual(hubFacts(mixed.w, hub));
      expect(hubFacts(mixed.w, hub, mixCo).seasons).toBeUndefined();
    });
  });
});

describe("the card", () => {
  it("a company that runs vans only reads the van's line, the same facts as with no company", async () => {
    const f = hubFacts(vans.w, hub, vanCo);
    expect(f).toEqual(hubFacts(vans.w, hub));
    expect(f.seasons).toBeUndefined();
    expect(f.season).toBe(seasonLine(vans.w, hub));
    expect(await cardLines(vans)).toEqual([f.season]);
  });

  it("a company with a van and a reefer reads a line for each, labelled with the trailer's name, van first", async () => {
    const f = hubFacts(mixed.w, hub, mixCo);
    const lines = [HUB_TRAILER.season(TRAILER_NAME.van, seasonLine(mixed.w, hub, "van")), HUB_TRAILER.season(TRAILER_NAME.reefer, seasonLine(mixed.w, hub, "reefer"))];
    expect(f.seasons).toEqual(lines);
    expect(f.season).toBe(lines.join(" "));
    // The rest of the card is the van's, as before.
    const { season: _a, seasons: _b, ...rest } = f;
    const { season: _c, ...before } = hubFacts(mixed.w, hub);
    expect(rest).toEqual(before);
    expect(await cardLines(mixed)).toEqual(lines);
  });
});

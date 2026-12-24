import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { createWorld, encodeWorld, endsBetter, gradeOdds, loadHaul, reloadGrade, reloadOdds, RELOAD_FAIR_AT, RELOAD_GOOD_AT, type World } from "../src/index.js";

/**
 * The market's words for the page: a hub's reload grade (reloadGrade, from gradeOdds) and a load's haul (loadHaul). Readers
 * only: nothing in a world's steps calls them.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const OKC = hubIdx("OKC");
const ATL = hubIdx("ATL");

/** The van reload index at a hub, the national mean held at 1 (reloadOdds is then the hub's imbalance times it). */
function setIndex(w: World, hub: number, v: number): void {
  w.reloadIndex[hub * 3] = v;
  w.reloadMean[0] = 1;
}

/** A world with every van index at 1 but Dallas (0.3) and Houston (0.6). */
function world(more: Record<string, unknown> = {}): World {
  const w = createWorld({ cfg: applyLevers(LIVE, more), net, feeds: neutralFeeds, seed: 11 });
  for (let i = 0; i < net.hubs.length; i++) setIndex(w, i, 1);
  setIndex(w, DAL, 0.3);
  setIndex(w, HOU, 0.6);
  return w;
}

describe("the reload's word (reloadGrade)", () => {
  it("is poor under RELOAD_FAIR_AT of the odds, fair under RELOAD_GOOD_AT, good from there", () => {
    expect([RELOAD_FAIR_AT, RELOAD_GOOD_AT]).toEqual([0.8, 1.25]);
    const w = world();
    const imb = net.hubs[DAL]!.imbalance.van;
    expect(reloadOdds(w, DAL, "van")).toBeCloseTo(imb * 0.3, 9);
    expect(reloadGrade(w, DAL, "van")).toBe("poor");
    setIndex(w, DAL, 0.8 / imb);
    expect(reloadGrade(w, DAL, "van")).toBe("fair");
    setIndex(w, DAL, 1.25 / imb);
    expect(reloadGrade(w, DAL, "van")).toBe("good");
  });

  it("with freight.openMap on, measures a hub against the open hubs only; off, the odds over every hub", () => {
    const off = world();
    const w = world({ "freight.openMap.enabled": true });
    const open = new Set([DAL, HOU, ATL]);
    w.openMap = { open: net.hubs.map((_, i) => open.has(i)), hist: [], opened: [] };
    // The closed hubs at the ratio clamp's floor, the national mean with them; Dallas the open markets' slow one.
    for (let i = 0; i < net.hubs.length; i++) if (!open.has(i)) setIndex(w, i, 0.5);
    for (const i of open) setIndex(w, i, 1.5);
    setIndex(w, DAL, 0.9);
    let sum = 0;
    for (let i = 0; i < net.hubs.length; i++) sum += w.reloadIndex[i * 3]!;
    w.reloadMean[0] = sum / net.hubs.length;
    expect(reloadOdds(w, DAL, "van")).toBeGreaterThanOrEqual(0.8); // the mean over every hub calls it fair or better
    expect(gradeOdds(w, DAL, "van")).toBeCloseTo(net.hubs[DAL]!.imbalance.van * (0.9 / ((0.9 + 1.5 + 1.5) / 3)), 9);
    expect(reloadGrade(w, DAL, "van")).toBe("poor");
    expect(reloadGrade(w, HOU, "van")).not.toBe("poor");
    expect(gradeOdds(off, DAL, "van")).toBe(reloadOdds(off, DAL, "van"));
    expect(gradeOdds(off, HOU, "van")).toBe(reloadOdds(off, HOU, "van"));
  });
});

describe("a load's haul (loadHaul)", () => {
  it("a backhaul ends at a better reload word than it starts at, a headhaul at a worse one, else neither", () => {
    const w = world();
    const rank = { poor: 0, fair: 1, good: 2 } as const;
    const word = (hub: number, eq: "van" | "reefer" = "van") => rank[reloadGrade(w, hub, eq)];
    setIndex(w, HOU, 4);
    expect(word(DAL)).toBeLessThan(word(HOU));
    expect(loadHaul(w, { origin: DAL, dest: HOU, equipment: "van" })).toBe("backhaul");
    expect(loadHaul(w, { origin: HOU, dest: DAL, equipment: "van" })).toBe("headhaul");
    // Two markets of the same word: neither, though the destination's index is over betterBy times the origin's
    // (endsBetter, the test floorRate reads, still says so).
    setIndex(w, OKC, w.reloadIndex[DAL * 3]! * 1.2);
    expect(word(OKC)).toBe(word(DAL));
    expect(w.cfg.bookNow.desperation.betterBy).toBe(1.1);
    expect(endsBetter(w, { origin: DAL, dest: OKC, equipment: "van" })).toBe(true);
    expect(loadHaul(w, { origin: DAL, dest: OKC, equipment: "van" })).toBe("neither");
    expect(loadHaul(w, { origin: OKC, dest: DAL, equipment: "van" })).toBe("neither");
    // Every load's mark agrees with its destination's word: no backhaul ends at poor, no headhaul at good.
    for (let i = 0; i < net.hubs.length; i++) {
      for (let j = 0; j < net.hubs.length; j++) {
        const haul = loadHaul(w, { origin: i, dest: j, equipment: "van" });
        expect(haul).toBe(word(j) > word(i) ? "backhaul" : word(j) < word(i) ? "headhaul" : "neither");
        if (haul === "backhaul") expect(reloadGrade(w, j, "van")).not.toBe("poor");
        if (haul === "headhaul") expect(reloadGrade(w, j, "van")).not.toBe("good");
      }
    }
    // Another trailer reads its own words.
    const e = 1;
    w.reloadMean[e] = 1;
    w.reloadIndex[DAL * 3 + e] = 4;
    w.reloadIndex[HOU * 3 + e] = 0.2;
    expect(word(DAL, "reefer")).toBeGreaterThan(word(HOU, "reefer"));
    expect(loadHaul(w, { origin: DAL, dest: HOU, equipment: "reefer" })).toBe("headhaul");
    expect(loadHaul(w, { origin: DAL, dest: HOU, equipment: "van" })).toBe("backhaul");
  });

  it("reads only: a world encodes the same after every reading", () => {
    const w = world({ "freight.openMap.enabled": true });
    const before = encodeWorld(w);
    for (let i = 0; i < net.hubs.length; i++) {
      for (const eq of ["van", "reefer", "flatbed"] as const) {
        reloadGrade(w, i, eq);
        loadHaul(w, { origin: i, dest: DAL, equipment: eq });
      }
    }
    expect(encodeWorld(w)).toBe(before);
  });
});

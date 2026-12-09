import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { World } from "@lanes/engine";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { regionChoices, regionWords } from "../src/limitsui.js";

/**
 * Page batch P4c of the dispatcher's set: the home region's choices follow the config's default
 * (dispatcher.limits.defaultRegionMi), set in the test, never read from the live levers.
 */
const src = (...p: string[]): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", ...p), "utf8");
/** A world for regionChoices, which reads only the config's default region. */
const at = (def: number | null, base: EconomyConfig = economyConfig): World =>
  ({ cfg: { ...base, dispatcher: { ...base.dispatcher, limits: { ...base.dispatcher.limits, defaultRegionMi: def } } } }) as unknown as World;

describe("P4c: the region choices are 300, the config's default and 1,000, then anywhere", () => {
  it("on the base (600) and at a default of 700, in rising order with no repeat", () => {
    expect(economyConfig.dispatcher.limits.defaultRegionMi).toBe(600);
    expect(regionChoices({ cfg: economyConfig } as unknown as World)).toEqual([300, 600, 1_000, null]);
    expect(regionChoices(at(700))).toEqual([300, 700, 1_000, null]);
    expect(regionChoices(at(700)).map(regionWords)).toEqual(["300 mi", "700 mi", "1,000 mi", "Anywhere"]);
  });

  it("a default of 300, 1,000 or none leaves the fixed figures and anywhere; past 1,000 it sorts last before anywhere", () => {
    expect(regionChoices(at(300))).toEqual([300, 1_000, null]);
    expect(regionChoices(at(1_000))).toEqual([300, 1_000, null]);
    expect(regionChoices(at(null))).toEqual([300, 1_000, null]);
    expect(regionChoices(at(1_200))).toEqual([300, 1_000, 1_200, null]);
  });

  it("an owner's own radius that is none of the choices shows in its place by size; one of them, or anywhere, adds nothing", () => {
    expect(regionChoices(at(700), 450)).toEqual([300, 450, 700, 1_000, null]);
    expect(regionChoices(at(700), 600)).toEqual([300, 600, 700, 1_000, null]);
    expect(regionChoices(at(700), 1_500)).toEqual([300, 700, 1_000, 1_500, null]);
    expect(regionChoices(at(700), 700)).toEqual([300, 700, 1_000, null]);
    expect(regionChoices(at(700), null)).toEqual([300, 700, 1_000, null]);
    expect(regionChoices(at(700), undefined)).toEqual([300, 700, 1_000, null]);
  });

  it("every reader takes the choices from regionChoices: the switch-on sheet, the form and the idle card's widen choice", () => {
    const sheet = src("ui", "LimitsUI.tsx");
    expect(sheet).toContain("const regions = regionChoices(w, x.regionMi);");
    expect(sheet).toContain("const regions = regionChoices(w, shown);");
    expect(src("sitsui.ts")).toContain("regionChoices(w).find((x) => (x === null || x > r0) && placeEndsInRegionAt(w, c, t.place, l.destPlace, x))");
    for (const f of [sheet, src("sitsui.ts"), src("limitsui.ts")]) expect(f).not.toContain("REGION_CHOICES");
  });
});

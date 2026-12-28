import "./seed.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { companyAccount, contractAccount, itemPriceFd, salesTaxOn } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { item, itemSaving } from "../src/confirmspecs.js";
import { afterTrucks } from "../src/nexttruck.js";
import { modRows, yardOptions, yardStep } from "../src/yardstep.js";
import { PLACE } from "../src/copy-place.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The Business screen as the company's place (ui/panels/Business.tsx): the yard's next step reads the engine's own charge,
 * so the card, its Confirm and Money's goal show one figure; the upgrades read the Confirm's own saving and payback; and
 * every way into the screen still lands on something to press.
 */
const src = (...p: string[]) => readFileSync(join(__dirname, "..", "src", ...p), "utf8");

describe("the yard's next step", () => {
  it("costs what the engine takes from cash: the small yard, then the large one with the small one's bond counted", async () => {
    const g = await TestGame.create(undefined, undefined, 7, GAME_RUN);
    const c = g.join("Place Freight", "oo", "CHI")!;
    const w = g.w;
    const acct = companyAccount(c.id);
    // Cash enough for both yards.
    w.ledger.post(w.t, "faucet:npc_market", acct, 2_000_000, "test:cash");
    const small = yardStep(w, c)!;
    expect(small.item).toBe("yardSmall");
    expect(small.priceFd).toBeCloseTo(itemPriceFd(w, "yardSmall"), 6);
    expect(small.taxFd).toBeCloseTo(salesTaxOn(w, small.priceFd), 6);
    expect(small.bondFd).toBe(w.cfg.token.catalogue.items.yardSmall.bondFd);
    expect(small.trucks).toEqual([w.cfg.token.catalogue.trucksWithoutYard, w.cfg.token.catalogue.items.yardSmall.trucks]);
    expect(small.shortFd).toBe(0);
    const before = w.ledger.balance(acct);
    expect(g.act({ type: "buy_item", item: "yardSmall", pay: "fd" }).ok).toBe(true);
    expect(before - w.ledger.balance(acct)).toBeCloseTo(small.totalFd, 1);
    expect(w.ledger.balance(contractAccount(c.id))).toBeGreaterThanOrEqual(small.bondFd - 0.01);

    const large = yardStep(w, c)!;
    expect(large.item).toBe("yardLarge");
    expect(large.bondFd).toBe(w.cfg.token.catalogue.items.yardLarge.bondFd - small.bondFd);
    expect(large.bondHeldFd).toBe(w.cfg.token.catalogue.items.yardLarge.bondFd);
    const mid = w.ledger.balance(acct);
    expect(g.act({ type: "buy_item", item: "yardLarge", pay: "fd" }).ok).toBe(true);
    expect(mid - w.ledger.balance(acct)).toBeCloseTo(large.totalFd, 1);
    // Then more trailer space, and the small yard is no longer on offer.
    expect(yardStep(w, c)?.item).toBe(w.cfg.assets.enabled ? "trailerSpace" : undefined);
    expect(yardOptions(w, c).map((x) => x.item)).not.toContain("yardSmall");
  }, 120_000);

  it("says only what is missing, and Money's goal reads the same figure", async () => {
    const g = await TestGame.create(undefined, undefined, 8, GAME_RUN);
    const c = g.join("Short Freight", "oo", "CHI")!;
    const w = g.w;
    const s = yardStep(w, c)!;
    const cash = w.ledger.balance(companyAccount(c.id));
    expect(s.shortFd).toBeCloseTo(Math.max(0, s.totalFd - cash), 6);
    expect(PLACE.short("1,234")).toBe("1,234 FD short");
    // Money's yard goal, where the company runs all the trucks it may: the yard's total, its parts summing to it.
    const goal = afterTrucks(w, c)!;
    expect(goal.kind).toBe("yard");
    expect(goal.ofFd).toBeCloseTo(s.totalFd, 6);
    expect(goal.parts.reduce((a, p) => a + p[1], 0)).toBeCloseTo(s.totalFd, 6);
  }, 120_000);
});

describe("the upgrades", () => {
  it("pay back in the same weeks the Confirm says, at the price with its tax", async () => {
    const g = await TestGame.create(undefined, undefined, 9, GAME_RUN);
    const c = g.join("Mod Freight", "oo", "CHI")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    const rows = modRows(w, c, t);
    expect(rows.map((r) => r.mod).sort()).toEqual(["aero", "apu", "sleeper", "tires"]);
    for (const r of rows) {
      const list = itemPriceFd(w, r.mod);
      expect(r.priceFd).toBeCloseTo(list + salesTaxOn(w, list), 6);
      const lines = item(w, c, r.mod, t, 1, r.priceFd);
      if (r.weeks === null) expect(lines.risk).toBe("We'll know the payback once it's run a few weeks.");
      else expect(lines.risk).toContain(r.weeks.toLocaleString("en-US"));
    }
    // Quickest first.
    const weeks = rows.map((r) => r.weeks ?? Infinity);
    expect(weeks).toEqual([...weeks].sort((a, b) => a - b));
    expect(PLACE.paybackLong(73)).toBe("73 weeks to pay for itself");
  }, 120_000);
});

describe("the miles an upgrade is judged on", () => {
  it("are the truck's own off its odometer once it has run two weeks, not the run under way", async () => {
    const g = await TestGame.create(undefined, undefined, 11, GAME_RUN);
    const c = g.join("Miles Freight", "oo", "DAL")!;
    const w = g.w;
    const t = w.trucksByCompany.get(c.id)![0]!;
    const from = t.odometer;
    expect(itemSaving(w, c, "aero", t).ownRecord).toBe(false);
    // Three weeks at 10 mi an hour on the odometer (the truck itself stands: no load is booked).
    for (let h = 0; h < 24 * 21; h++) {
      t.odometer += 10;
      g.stepHour();
    }
    const ran = t.odometer - from;
    expect(t.loadedMi + t.emptyMi).toBe(0);
    const s = itemSaving(w, c, "aero", t);
    expect(s.ownRecord).toBe(true);
    expect(s.perWeekMi).toBeGreaterThan((ran / 3) * 0.9);
    expect(s.perWeekMi).toBeLessThan((ran / 3) * 1.1);
  }, 240_000);
});

describe("the ways into the screen", () => {
  it("the map's site, the yard fold's button, Money's goal and the walkthrough still land on Business, and the site opens there", () => {
    expect(src("mapview.ts")).toContain('S.selSite = site;\n    setTab("business");');
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).toContain('<Btn ghost help="yard.more" onClick={() => (yardsOpen ? setTab("business") : setDoor(!door))}>');
    expect(yard).toContain("<PlaceStage c={c} compact />");
    expect(src("nexttruck.ts")).toContain('tab: "business" };');
    expect(src("walkthrough.ts")).toContain('tab: "business",');
    const biz = src("ui", "panels", "Business.tsx");
    // A site tapped on the map: its city picked, its fold open, the card scrolled to it.
    expect(biz).toContain('id={focus ? "site-sel" : undefined}');
    expect(biz).toContain('open={!!sel}');
    expect(biz).toContain('document.getElementById("site-sel")?.scrollIntoView');
    // The truck stop's Show on map still selects the site.
    expect(biz).toContain("S.selSite = site.id;");
  });
});

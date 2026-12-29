import "./seed.js";
import { MAP_OPENS } from "../../../packages/engine/test/freight-ways.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { companyAccount, hubOpen, lossRatio, type Company, type Truck } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { CLOSED, CONFIRM, LOAD } from "../src/copy.js";
import { FIXES } from "../src/copy-fixes.js";
import { PEOPLE } from "../src/copy-people.js";
import { PENDING } from "../src/copy-pending.js";
import { STAFF } from "../src/copy-staff.js";
import { CONTRACT_UX } from "../src/copy-standing.js";
import { driverWeekMiles, MILES_PER_MONTH } from "../src/finance.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { HELP_DESK } from "../src/help/desk.js";
import { HELP_OFFICE } from "../src/help/office.js";
import { offerMinWeeks } from "../src/leaseui.js";
import { S } from "../src/state.js";
import { tabDef } from "../src/tabs.js";
import { CityList } from "../src/ui/More.js";
import { LoadCard } from "../src/ui/panels/Board.js";
import { ContractsCard } from "../src/ui/panels/Contracts.js";
import { LoadsTable } from "../src/ui/panels/Loads.js";
import { glossary } from "../src/wiki/glossary.js";
import { wikiArticles } from "../src/wiki/site.js";
import whoMovesFreight from "../src/wiki/articles/from-zero/who-moves-freight.js";
import whatALoadIs from "../src/wiki/articles/from-zero/what-a-load-is.js";
import theScreen from "../src/wiki/articles/start/the-screen.js";
import loadBoard from "../src/wiki/articles/market/load-board.js";
import oneFairWorld from "../src/wiki/articles/reference/one-fair-world.js";
import placesAndCommodities from "../src/wiki/articles/market/places-and-commodities.js";
import { hubWithState } from "../src/limitsui.js";
import { faults } from "./helpguard.js";
import { all, draw, type MiniEl, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P85a: words that sent a player the wrong way, figures typed or worked from the wrong window, the hot load on
 * the phone, and the pages right in a world of people's companies and on a map that opens city by city.
 */
const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const src = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");
const words = (root: MiniEl): string => all(root).map((e) => e.childNodes.filter((n) => !("localName" in n)).map((n) => String((n as { data: unknown }).data)).join("")).join(" ");
const keyed = (root: MiniEl, key: string) => all(root).filter((e) => e.getAttribute("data-help") === key);
const html = (cfg: EconomyConfig) => guidePages(cfg).map((p) => p.html).join("\n");
const on = (cfg: EconomyConfig, levers: Record<string, unknown>) => applyLevers(cfg, levers);

const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
const was = { game: S.game, selTruck: S.selTruck };
let g: TestGame;
let c: Company;
let t: Truck;

beforeAll(async () => {
  g = await TestGame.create(undefined, undefined, 8_585, GAME_RUN);
  c = g.join("Mesa Lantern Freight", "oo", "LAX")!;
  t = g.w.trucksByCompany.get(c.id)![0]!;
  const gl = globalThis as Record<string, unknown>;
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in gl)) gl[k] = class {};
  S.game = g as never;
  S.selTruck = t.id;
}, 120_000);
afterAll(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = was.game;
  S.selTruck = was.selTruck;
});

describe("A: words that send a player the wrong way", () => {
  it("1. a one-truck company with no sales rep: the line says when Staff opens, and Staff's button is shut with that reason", async () => {
    expect(g.w.cfg.contracts.direct.enabled).toBe(true);
    expect(tabDef("staff").teaser!.open(g.w, c)).toBe(false);
    expect(tabDef("staff").teaser!.opens(g.w)).toBe(PENDING.staffOpens);
    await withMiniDom(async (root) => {
      S.game = g as never;
      draw(root, h(ContractsCard, { c }));
      await settle();
      const btn = keyed(root, "contract.staff");
      expect(btn.length).toBe(1);
      expect(btn[0]!.getAttribute("data-help-shut")).toBe(PENDING.staffShut);
      expect(words(root)).toContain(`Staff opens ${PENDING.staffOpens}`);
      expect(faults(root)).toEqual([]);
    });
    // Open, the line and the button are as before.
    expect(CONTRACT_UX.needRep(3, "1,200")).toContain("Hire one on Staff, under Managers");
    expect(CONTRACT_UX.needRep(3, "1,200", PENDING.staffOpens)).toContain(`Staff opens ${PENDING.staffOpens}`);
    // The Guide's contracts page says when Staff opens.
    expect(html(GAME_CONFIG)).toContain(`(Staff opens ${PENDING.staffOpens})`);
  });

  it("2. Contracts says whether the dispatcher signs offers, as the company's own order has it", async () => {
    const takes = c.orders.some((o) => o.kind === "contracts" && o.acceptOffers);
    expect(takes).toBe(false);
    await withMiniDom(async (root) => {
      S.game = g as never;
      draw(root, h(ContractsCard, { c }));
      await settle();
      expect(words(root)).toContain(CONTRACT_UX.dispatcherTakes(false));
      expect(words(root)).not.toContain("unless you turn that off");
    });
    // The Guide: with the dispatcher off at the join, the offers wait for the player.
    expect(GAME_CONFIG.guard.dispatcherDefaultOn).toBe(false);
    expect(html(GAME_CONFIG)).toContain("each offer waits for you");
    expect(html(on(GAME_CONFIG, { "guard.dispatcherDefaultOn": true }))).toContain("The dispatcher takes offers and honors tenders");
  });

  it("3. the auto-staff tick and its help line name the managers it keeps to the fleet, and the wiki quotes the tick", () => {
    expect(GAME_CONFIG.labor.managers.enabled).toBe(true);
    expect(src("ui", "panels", "Staff.tsx")).toContain("{STAFF.autoStaffTick(w.cfg.labor.managers.enabled)}");
    expect(STAFF.autoStaffTick(true)).toContain("managers");
    expect(STAFF.autoStaffTick(false)).not.toContain("managers");
    expect(HELP_OFFICE["staff.autoStaff"]).toContain("managers");
    const screens = wikiArticles(GAME_CONFIG).find((a) => a.id === "screens-more")!;
    expect(screens.body).toContain(STAFF.autoStaffTick(true));
  });

  it("4. a bid's result stands on its own sheet when the load is still on the board, and Julia doesn't say nobody bid", () => {
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("{resultFor(l.id) ? <ResultCard /> : null}");
    expect(board).toContain("const said = S.openLoad !== sheetLeftOpen && !(S.openLoad !== null && resultFor(S.openLoad));");
    expect(src("copy.ts")).not.toContain('"Nobody bid.');
  });
});

describe("B: figures", () => {
  it("5. the lease offer's minimum term is the order's own, in the order and both its words", () => {
    const yard = src("ui", "panels", "Yard.tsx");
    expect(yard).not.toMatch(/minWeeks: 4\b/);
    expect(yard).not.toContain("4 weeks minimum");
    expect(yard).toContain("minWeeks: offerMinWeeks(w)");
    expect(offerMinWeeks(g.w)).toBeGreaterThanOrEqual(1);
    expect(offerMinWeeks(g.w)).toBeLessThanOrEqual(g.w.cfg.assets.playerLeases.maxMinWeeks);
    expect(PENDING.leaseOffered(offerMinWeeks(g.w))).toContain(`${offerMinWeeks(g.w)} weeks minimum`);
  });

  it("6. a driver with no truck draws no pay; away from home, the per diem the engine charges", () => {
    expect(PENDING.paidNoTruck(null)).toContain("no pay");
    expect(PENDING.paidNoTruck(String(g.w.cfg.labor.driver.perDiemFd))).toContain(`${g.w.cfg.labor.driver.perDiemFd} FD a day in per diem`);
    expect(src("ui", "panels", "Staff.tsx")).not.toContain("PENDING.paidNoTruck(fd(weeklyWage(");
  });

  it("7. each driver's weekly figure says the miles it is worked from", () => {
    const cfg = g.w.cfg;
    expect(driverWeekMiles(cfg)).toBe(Math.round((MILES_PER_MONTH * 7) / cfg.time.daysPerMonth));
    expect(STAFF.perWeek("1,400", "2,800")).toBe("~1,400 FD/wk at 2,800 mi");
    expect(CONFIRM.hire("Ana", "1,400", "2,800")).toContain("at 2,800 miles");
    expect(PEOPLE.raiseCost("140", "2,800")).toContain("at 2,800 miles");
    const mi = cfg.labor.hiring.milesPerWeek.toLocaleString("en-US");
    expect(FIXES.letGoSeverance("2,000", cfg.labor.hiring.severanceWeeks, cfg.labor.hiring.severanceWithinDays, mi)).toContain(`at ${mi} miles a week`);
    expect(PENDING.letGoSeverancePeak("2,000", 2, 30, mi)).toContain(`at ${mi} miles a week`);
    expect(PENDING.poachBonus("Ana", "2,000", null, "9,000", PENDING.bonusBasis(cfg.labor.hiring.signOnWeeks, mi))).toContain(`${cfg.labor.hiring.signOnWeeks} weeks' pay at ${mi} miles a week`);
    // Not a driver: as before.
    expect(FIXES.letGoSeverance("2,000", 2, 30)).not.toContain("miles");
  });

  it("8. the insurers' loss ratio names the window the engine keeps", () => {
    const m = g.w.insuranceMarket;
    expect(m.premiums.length).toBeLessThan(12);
    expect(PENDING.lossRatioLine("10%", m.premiums.length)).toContain("since the world began");
    expect(PENDING.lossRatioLine("10%", 12)).toContain("over about the last year");
    expect(lossRatio(g.w)).toBeGreaterThanOrEqual(0);
    expect(src("ui", "panels", "Company.tsx")).not.toContain("of premiums this year");
  });

  it("9. the Guide's used-truck value follows assets", () => {
    const k = GAME_CONFIG;
    const onHtml = html(on(k, { "assets.enabled": true }));
    expect(onHtml).toContain(`its miles out of ${k.assets.tractor.lifeMi.toLocaleString("en-US")}`);
    expect(onHtml).not.toContain(`of new at ${k.depreciation.lifetimeMiles.toLocaleString("en-US")} miles`);
    const offHtml = html(on(k, { "assets.enabled": false }));
    expect(offHtml).toContain(`of new at ${k.depreciation.lifetimeMiles.toLocaleString("en-US")} miles`);
  });

  it("10. the fleet's limits line has its help line", () => {
    expect(HELP_OFFICE["caps.line"]).toBeTruthy();
    expect(src("ui", "Caps.tsx")).toContain('{...help("caps.line")}');
  });
});

describe("C: the phone", () => {
  it("11. a hot load is marked on a board card, the sheet and the table, with one help line", async () => {
    expect(HELP_DESK["board.hot"]).toBeTruthy();
    const rows = boardRows(g.w, c, t, { dest: "any", maxDh: Infinity, query: "" });
    expect(rows.length).toBeGreaterThan(0);
    const r = rows[0]!;
    await withMiniDom(async (root) => {
      S.game = g as never;
      draw(root, h(LoadCard, { r: { ...r, l: { ...r.l, hot: 1.25 } }, truck: t, name: (i: number) => g.w.net.hubs[i]!.name }));
      await settle();
      const mark = keyed(root, "board.hot");
      expect(mark.length).toBe(1);
      expect(words(root)).toContain(LOAD.hot);
      draw(root, h(LoadCard, { r: { ...r, l: { ...r.l, hot: 0 } }, truck: t, name: (i: number) => g.w.net.hubs[i]!.name }));
      await settle();
      expect(keyed(root, "board.hot").length).toBe(0);
    });
    const board = src("ui", "panels", "Board.tsx");
    expect(board.split("<HotMark />").length - 1).toBeGreaterThanOrEqual(2);
    const loads = src("ui", "panels", "Loads.tsx");
    expect(loads).not.toContain('" · hot"');
    expect(src("copy.ts")).toContain('hot: "Hot markets"');
  });
});

describe("D: a world of people's companies, and a map that opens city by city", () => {
  // A world of the game's companies with population.humansOnly switched on alone (gamerun.ts): the live config since
  // 2026-12-23 is a world of people's companies.
  const HO = on(GAME_RUN, { "population.humansOnly.enabled": true });
  it("12. with population.humansOnly the Guide, the wiki and the glossary name no AI company or broker of the game's", () => {
    // Round story1 (2026-12-29): the page says the game's own companies where it said AI companies; both are looked for.
    const AI = /\bAI (compan|broker|carrier|fleet)|AI brokerage|the AI\b|\bthe game's own (compan|broker|carrier)/i;
    const guide = html(HO);
    expect(guide).not.toMatch(AI);
    expect(html(GAME_CONFIG)).not.toMatch(AI);
    expect(html(GAME_RUN)).toMatch(/the game's own compan/);
    const made = [whoMovesFreight, whatALoadIs, theScreen, loadBoard, oneFairWorld, placesAndCommodities];
    for (const make of made) {
      const a = make(HO);
      expect(a.body, a.id).not.toMatch(AI);
    }
    for (const make of made.slice(0, 5)) {
      const live = make(GAME_CONFIG);
      expect(live.body, live.id).not.toMatch(AI);
      const a = make(GAME_RUN);
      expect(a.body, a.id).toMatch(a.id === "one-fair-world" ? /\bAI\b|the game's own/ : /the game's own/i);
    }
    expect(glossary(HO).find((x) => x.id === "test-world")!.def).toContain(`${HO.population.humansOnly.standIns} one-truck carriers`);
    expect(glossary(GAME_CONFIG).find((x) => x.id === "test-world")!.def).toContain(`${GAME_CONFIG.population.humansOnly.standIns} one-truck carriers`);
    expect(glossary(GAME_RUN).find((x) => x.id === "test-world")!.def).toContain("the game's own companies");
  });

  it("13. a closed city: marked in More's city list, left out of the Loads table's destinations and Intel's cities and the contract's map", async () => {
    const OPEN = on(HO, { ...MAP_OPENS, "population.dial.enabled": false, "freight.workingTrucks.enabled": true, "freight.followTrucks.enabled": true });
    const og = await TestGame.create(undefined, undefined, 7_007, OPEN);
    const oc = og.join("Shut Door Freight", "oo", "DAL")!;
    og.w.ledger.post(og.w.t, "faucet:test", companyAccount(oc.id), 100_000, "test");
    const shut = og.w.net.hubs.map((_, i) => i).filter((i) => !hubOpen(og.w, i));
    expect(shut.length).toBeGreaterThan(0);
    const name = og.w.net.hubs[shut[0]!]!.name;
    const shown = hubWithState(og.w, shut[0]!);
    await withMiniDom(async (root) => {
      S.game = og as never;
      S.selTruck = og.w.trucksByCompany.get(oc.id)![0]!.id;
      draw(root, h(CityList, null));
      await settle();
      expect(words(root)).toContain(CLOSED.option(shown));
      draw(root, h(LoadsTable, null));
      await settle();
      const opts = all(root).filter((e) => e.localName === "option").map((e) => words(e));
      expect(opts.some((x) => x.includes(`${name} (`))).toBe(false);
      expect(opts.length).toBeGreaterThan(1);
    });
    S.game = g as never;
    S.selTruck = t.id;
    expect(src("ui", "panels", "Intel.tsx")).toContain("hubOpen(w, i) || w.companies.some((x) => x.homeHub === i)");
    expect(src("ui", "panels", "Contracts.tsx")).toContain("if (!hubOpen(w, i)) return null;");
  }, 120_000);
});

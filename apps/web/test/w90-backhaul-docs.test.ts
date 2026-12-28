import "./seed.js";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  companyAccount,
  createWorld,
  formCompany,
  fuelPrice,
  generateRoundFreight,
  highValueMult,
  hubOpen,
  placeOfHub,
  RELOAD_FAIR_AT,
  RELOAD_GOOD_AT,
  settleFuelTax,
  stepHour,
} from "@lanes/engine";
import { GAME_CONFIG } from "../src/game.js";
import { referencePages, glossaryHaul } from "../src/guide/reference.js";
import { marketPages, underTheFloor, wayOutWords } from "../src/guide/market.js";
import { lessonById } from "../src/school/catalog.js";
import type { Ctx, Lesson, Words } from "../src/school/kit.js";
import { COVERAGE } from "../src/wiki/coverage.js";
import { glossary } from "../src/wiki/glossary.js";
import { planned } from "../src/wiki/outline.js";
import { buildWiki } from "../src/wiki/site.js";
import { exitCharge, slowTown, waitDayCosts } from "../src/wiki/slowtown.js";
import { GAME_RUN, LIVE_BEFORE } from "./gamerun.js";

/**
 * Docs batch W90: the way out of a slow town. The worked example (wiki/slowtown.ts) and the Reload word's thresholds are
 * the engine's; the article, the lesson, the glossary and the Guide say each switch both ways (dispatcher.backhaul,
 * dispatcher.limits.cashFloor); the coverage manifest names the article and the lesson.
 */

/** The game's config (or `base`) with values set by their paths, on a copy. */
function withCfg(set: Record<string, unknown>, base: EconomyConfig = GAME_CONFIG): EconomyConfig {
  const c = structuredClone(base) as unknown as Record<string, unknown>;
  for (const [path, v] of Object.entries(set)) {
    const keys = path.split(".");
    let at = c;
    for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
    at[keys.at(-1)!] = v;
  }
  return c as unknown as EconomyConfig;
}
const BH_ON = withCfg({ "dispatcher.backhaul.enabled": true });
const BH_OFF = withCfg({ "dispatcher.backhaul.enabled": false });
const CASH_ON = withCfg({ "dispatcher.limits.enabled": true, "dispatcher.limits.cashFloor.enabled": true, "labor.owner.drawStays": true });
const CASH_OFF = withCfg({ "dispatcher.limits.cashFloor.enabled": false });
const BOTH_OFF = withCfg({ "dispatcher.backhaul.enabled": false, "dispatcher.limits.cashFloor.enabled": false });

/** An article's text, its tags dropped. */
function articleText(cfg: EconomyConfig, id: string): string {
  const page = buildWiki(cfg).pages.find((p) => p.article.id === id);
  if (!page) throw new Error(`no article ${id}`);
  return page.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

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

describe("the way out of a slow town", () => {
  it("the Reload word reads the engine's thresholds, and the mark compares the two towns' words", () => {
    const T = slowTown(GAME_CONFIG);
    expect(T.slowWord).toBe(T.slowOdds >= RELOAD_GOOD_AT ? "good" : T.slowOdds >= RELOAD_FAIR_AT ? "fair" : "poor");
    expect(T.busyWord).toBe(T.busyOdds >= RELOAD_GOOD_AT ? "good" : T.busyOdds >= RELOAD_FAIR_AT ? "fair" : "poor");
    expect([T.slowWord, T.busyWord, T.outHaul, T.inHaul]).toEqual(["poor", "good", "backhaul", "headhaul"]);
    const text = articleText(GAME_CONFIG, "reload-odds");
    expect(text).toContain(`good at ${RELOAD_GOOD_AT.toFixed(2)} or more`);
    expect(text).toContain(`fair at ${RELOAD_FAIR_AT.toFixed(2)} or more`);
    for (const id of ["headhauls-and-backhauls", "reload-odds", "lanes-and-empty-miles"]) expect(articleText(GAME_CONFIG, id), id).not.toMatch(/ends where loads per truck lately run at least|figure is at least|one end is clearly busier/);
    expect(glossaryHaul(GAME_CONFIG).backhaul).toContain("Reload word is better");
  });

  it("the worked example is the engine's: the load out carries its exit charge, its ceiling clears the card's floor on the live set and is under it on the live set as it ran before 2026-12-25, and the three ways add up", () => {
    for (const cfg of [GAME_CONFIG, BH_ON, CASH_ON]) {
      const T = slowTown(cfg);
      expect(T.into.bookNow).toBeGreaterThan(T.out.bookNow);
      expect(T.out.exit).toBeGreaterThan(0);
      expect(T.waitHere).toBeGreaterThan(T.waitThere);
      const opp = cfg.bookNow.desperation.opportunityFdPerDay;
      for (const way of Object.values(T.ways)) expect(way.totalFd).toBeCloseTo(way.cashFd - way.idleDays * opp, 6);
      expect(T.cashBe).toBeLessThan(T.cardBe);
      expect(T.ways.empty.cashFd).toBeCloseTo(-T.emptyRunFd, 9);
    }
    const T = slowTown(GAME_CONFIG);
    expect(T.out.ceiling).toBeGreaterThan(T.floors.card);
    expect(T.addsFd).toBeGreaterThan(0);
    const was = slowTown(LIVE_BEFORE);
    expect(was.out.ceiling).toBeLessThan(was.floors.card);
    expect(was.addsFd).toBeGreaterThan(0);
    // What the article says of the two: a truck that has sat a day bids at the round, or it sits.
    const bids = "clears it, so a truck that has sat a day bids on it at the board round";
    const sits = "is under it. On that floor alone, the truck sits.";
    const plain = (cfg: EconomyConfig) => articleText(cfg, "headhauls-and-backhauls").replace(/ ([.,])/g, "$1");
    expect(plain(GAME_CONFIG)).toContain(`${T.out.ceiling.toFixed(2)} FD/mi, ${bids}`);
    expect(plain(GAME_CONFIG)).not.toContain(sits);
    expect(plain(LIVE_BEFORE)).toContain(`${was.out.ceiling.toFixed(2)} FD/mi, ${sits}`);
    expect(plain(LIVE_BEFORE)).not.toContain(bids);
  });

  it("the example's two copied engine lines agree with what the engine posts: the exit charge on a load, a waiting day's costs", () => {
    // The exit charge: the same world with and without it posts the same loads, and on a load picked up at its market's
    // hub, with no high-value or same-day premium, the reference differs by the exit charge alone (freight.ts refRate). On a
    // world of the game's companies (gamerun.ts), every hub posting freight, as these ran before 2026-12-23.
    const net = buildNetwork(hubs, GAME_RUN);
    const noExit = withCfg({ "rates.exitDeadheadShare": 0 }, GAME_RUN);
    const wa = createWorld({ cfg: GAME_RUN, net, feeds: neutralFeeds, seed: 9 });
    const wb = createWorld({ cfg: noExit, net, feeds: neutralFeeds, seed: 9 });
    const a = generateRoundFreight(wa).loads;
    const b = new Map(generateRoundFreight(wb).loads.map((l) => [l.id, l]));
    let held = 0;
    for (const l of a) {
      const m = b.get(l.id);
      if (!m || m.laneId !== l.laneId || m.equipment !== l.equipment || m.originPlace !== l.originPlace || m.commodity !== l.commodity) continue;
      if (l.originPlace !== placeOfHub(l.origin) || highValueMult(GAME_RUN, l.commodity) !== 1 || l.sameDay) continue;
      const lane = net.lanes[l.laneId]!;
      const { exit } = exitCharge(wa, lane.dest, l.equipment, lane.miles);
      expect(l.refRate - m.refRate, `load ${l.id}`).toBeCloseTo(exit, 9);
      if (exit > 0) held++;
    }
    expect(held).toBeGreaterThan(10);

    // A waiting day: a truck standing idle away from home, its owner at the wheel, no orders.
    const w = createWorld({ cfg: GAME_RUN, net, feeds: neutralFeeds, seed: 11, keepLedgerEntries: true });
    const home = net.hubs.findIndex((_, i) => hubOpen(w, i));
    const away = net.hubs.findIndex((_, i) => i !== home && hubOpen(w, i));
    const c = formCompany(w, { name: "Waiting", role: "carrier", homeHubId: net.hubs[home]!.id, strategy: "test", orders: [], freePath: true, human: true });
    const truck = w.trucksByCompany.get(c.id)![0]!;
    truck.hub = truck.targetHub = away;
    truck.place = truck.targetPlace = placeOfHub(away);
    const fuel = fuelPrice(w);
    for (let h = 0; h < 24 * 3; h++) stepHour(w);
    const posts = (sink: string) => w.ledger.entries.filter((e) => e.to === sink && e.from === companyAccount(c.id));
    const day = waitDayCosts(GAME_RUN, fuel);
    const idle = posts("sink:idle_fuel");
    const perDiem = posts("sink:per_diem");
    expect(truck.status).toBe("idle");
    expect(idle.length).toBe(3);
    const cent = (v: number, want: number) => expect(Math.abs(v - want)).toBeLessThanOrEqual(0.006); // the ledger keeps cents
    for (const e of idle) cent(e.amount, day.fuelFd);
    settleFuelTax(w, c);
    const tax = posts("sink:fuel_tax").reduce((s, e) => s + e.amount, 0);
    cent(tax, day.taxFd * idle.length);
    expect(perDiem.length).toBe(3); // a day's end after a full day standing, each day
    for (const e of perDiem) cent(e.amount, day.perDiemFd);
  });

  it("the backhaul rule's least, read with the switch on, is never over the ordinary floor and is what the article prints", () => {
    for (const cfg of [BH_ON, BH_OFF]) {
      const T = slowTown(cfg);
      expect(T.rule).toBeTruthy();
      expect(T.rule!.least).toBeGreaterThan(0);
      expect(T.rule!.least).toBeLessThanOrEqual(T.floors.card);
    }
    const T = slowTown(BH_ON);
    expect(articleText(BH_ON, "headhauls-and-backhauls")).toContain(`the least is ${T.rule!.least.toFixed(2)} FD/mi`);
  });

  it("the article says the backhaul rule with the switch on and the older cheap way out with it off", () => {
    const on = articleText(BH_ON, "headhauls-and-backhauls");
    const off = articleText(BH_OFF, "headhauls-and-backhauls");
    expect(on).toContain("switches on the backhaul rule");
    expect(on).toContain("never goes back to a market it has already been to on the run");
    expect(off).not.toContain("switches on the backhaul rule");
    expect(off).toContain(`at most ${Math.round(BH_OFF.dispatcher.limits.cheapOutShare * 100)}% under`);
    expect(off).not.toContain("never returns to a market it left");
    expect(on).toContain("never returns to a market it left");
    for (const id of ["headhauls-and-backhauls", "the-owners-limits", "standing-orders", "when-a-truck-sits"]) {
      expect(articleText(BH_ON, id), id).toMatch(/(bids|bidding) the load's ceiling/);
      expect(articleText(BH_ON, id), id).not.toContain("posted price");
      expect(articleText(BH_OFF, id), id).not.toMatch(/(bids|bidding) the load's ceiling/);
    }
  });

  it("the article says the cash floor with the switch on and off", () => {
    const on = articleText(CASH_ON, "headhauls-and-backhauls");
    const off = articleText(CASH_OFF, "headhauls-and-backhauls");
    expect(on).toContain("This is on in this world");
    expect(on).toContain("It leaves out your own pay, the week's insurance bill and the empty run after delivery");
    expect(on).toContain("The cash cost covers fuel, the fuel tax, upkeep, expected repairs and tolls.");
    for (const cfg of [CASH_ON, CASH_OFF]) for (const id of ["headhauls-and-backhauls", "the-owners-limits", "standing-orders", "when-a-truck-sits"]) {
      expect(articleText(cfg, id), id).not.toMatch(/floor (drops to|is|on) what a load adds|pay that leaves the company|hired driver's\)/);
    }
    expect(off).toContain("This is off in this world");
    expect(articleText(CASH_ON, "the-owners-limits")).toContain("Booking a load stops the clock");
    expect(articleText(CASH_OFF, "the-owners-limits")).toContain("The cash floor is switched off in this world");
  });

  it("the glossary and the Guide say the cheap way out with the switch, and their trucking words agree", () => {
    const def = (cfg: EconomyConfig, id: string) => glossary(cfg).find((t) => t.id === id)?.def ?? "";
    expect(def(BH_ON, "cheap-way-out")).toContain("won't wait as long");
    expect(def(BH_OFF, "cheap-way-out")).toContain("under break-even");
    expect(def(CASH_ON, "cash-floor")).not.toContain("switched off");
    expect(def(CASH_OFF, "cash-floor")).toContain("switched off");
    const haul = glossaryHaul(GAME_CONFIG);
    for (const id of ["headhaul", "backhaul", "deadhead"] as const) expect(def(GAME_CONFIG, id)).toBe(haul[id]);
    const guideGlossary = referencePages(GAME_CONFIG).find((p) => p.id === "glossary")!.html;
    expect(guideGlossary).toContain(haul.backhaul.replace(/\.$/, ""));
    expect(guideGlossary).toContain(haul.reload.replace(/\.$/, ""));
    expect(underTheFloor(BOTH_OFF)).toBe("");
    expect(underTheFloor(BH_ON)).toContain("Cheap way out to a busier market");
    expect(wayOutWords(BH_ON)).toContain("never loses more than an empty run");
    expect(wayOutWords(BH_OFF)).toContain("under break-even");
    const reload = marketPages(GAME_CONFIG).find((p) => p.id === "reload")!.html;
    expect(reload).toContain(`≥ ${RELOAD_GOOD_AT}`);
    expect(reload).toContain(`< ${RELOAD_FAIR_AT}`);
  });

  it("the lesson teaches it with each switch both ways, and the coverage manifest names it", () => {
    const l = lessonById("the-way-out");
    expect(l?.wiki).toBe("headhauls-and-backhauls");
    expect(planned("headhauls-and-backhauls")?.section).toBe("market");
    const on = lessonText(l!, ctx(BH_ON));
    const off = lessonText(l!, ctx(BH_OFF));
    expect(on).toContain("It asks the most that load will pay, and never loses more than an empty run there.");
    expect(off).not.toContain("the most that load will pay");
    expect(on).not.toContain("posted price");
    expect(on).toContain("never goes back to a town already on its run");
    expect(off).not.toContain("never goes back to a town already on its run");
    expect(off).toContain(`${Math.round(BH_OFF.dispatcher.limits.cheapOutShare * 100)}% under break-even`);
    expect(lessonText(l!, ctx(CASH_ON))).toContain("Your own pay and the week's insurance are left out");
    expect(lessonText(l!, ctx(CASH_OFF))).not.toContain("Your own pay and the week's insurance are left out");
    const named = COVERAGE.filter((c) => c.lessons?.includes("the-way-out"));
    expect(named.map((c) => c.name)).toEqual(expect.arrayContaining(["dispatcher.backhaul", "dispatcher.limits.cashFloor"]));
    for (const c of COVERAGE) for (const id of c.lessons ?? []) expect(lessonById(id), `${c.name} → ${id}`).not.toBeNull();
    expect(COVERAGE.some((c) => c.articles.includes("headhauls-and-backhauls"))).toBe(true);
  });
});

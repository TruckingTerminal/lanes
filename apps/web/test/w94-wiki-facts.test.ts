import "./seed.js";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { DISPATCH_RETAINER } from "@lanes/engine";
import { GAME_CONFIG } from "../src/game.js";
import { enginePay } from "../src/wiki/kit.js";
import { buildWiki } from "../src/wiki/site.js";
import { GAME_RUN, MAP_CONFIG, OPEN_CONFIG } from "./gamerun.js";

/** Sentences of the wiki's articles that follow the config's figures whichever way they fall, and figures read from it. */

const LIVE = GAME_CONFIG;
type Deep = { -readonly [K in keyof EconomyConfig]: any };
/** The page's config with some of its values changed. */
const changed = (set: (c: Deep) => void): EconomyConfig => {
  const c = structuredClone(LIVE) as Deep;
  set(c);
  return c as EconomyConfig;
};
const wikis = new Map<EconomyConfig, ReturnType<typeof buildWiki>>();
const wiki = (cfg: EconomyConfig) => wikis.get(cfg) ?? (wikis.set(cfg, buildWiki(cfg)), wikis.get(cfg)!);
/** An article's own text, its tags dropped. */
const text = (cfg: EconomyConfig, id: string): string => {
  const p = wiki(cfg).pages.find((x) => x.article.id === id);
  if (!p) throw new Error(`no article ${id}`);
  return p.article.body.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");
};
const pct = (x: number, digits = 0) => `${(x * 100).toFixed(digits)}%`;

const LOW = changed((c) => (c.contracts.rateVsIndex *= 0.5));
const HIGH = changed((c) => (c.contracts.rateVsIndex *= 2));

describe("wiki articles: contracts against the board, whichever pays more", () => {
  it("the stake's example shows an amount over the contract rate only where the board pays more", () => {
    let over = 0;
    let not = 0;
    for (const cfg of [LIVE, GAME_RUN, LOW, HIGH]) {
      const pay = enginePay(cfg);
      const busy = cfg.bookNow.openAtRatio.at(-1)!;
      const more = pay.board({ miles: 450, ratio: busy[0] }).bookNow > pay.contract({ miles: 450 });
      const t = text(cfg, "contracts-and-tenders");
      if (more) over++;
      else not++;
      expect(/FD\/mi over \+/.test(t), "over").toBe(more);
      expect(t.includes("no higher than the contract rate"), "no higher").toBe(!more);
      expect(t).not.toMatch(/−[\d.,]+ FD\/mi over/);
    }
    expect(over).toBeGreaterThan(0);
    expect(not).toBeGreaterThan(0);
  });

  it("the stake's loss on a refused tender is given for the whole load, not a mile", () => {
    for (const cfg of [LIVE, GAME_RUN, LOW, HIGH]) {
      const pay = enginePay(cfg);
      const miles = cfg.hos.drivingHoursPerDay * cfg.hos.avgMph;
      const rate = pay.contract({ miles });
      const spot = pay.board({ miles, ratio: cfg.bookNow.openAtRatio.at(-1)![0] }).bookNow;
      const perMile = Math.max(0, spot - rate) + cfg.contracts.direct.failFee * rate;
      const said = /What the stake loses(.*? of the contract rate)\s*([\d,]+) FD(?!\/mi)/.exec(text(cfg, "contracts-or-spot"));
      expect(said, "the line and its figure").not.toBeNull();
      // The figure is the load's: the loss a mile times its miles.
      expect(Number(said![2]!.replace(/,/g, ""))).toBe(Math.round(perMile * miles));
      expect(said![1]).toMatch(/^ on that one load: for every mile, /);
      expect(said![1]).not.toMatch(/loses on every mile|on every mile:/);
    }
  });

  it("the brokers' article leaves which ceiling is higher to the loads", () => {
    for (const cfg of [LIVE, GAME_RUN, LOW, HIGH]) expect(text(cfg, "brokers")).toContain("Either one can be higher, so compare them.");
  });
});

describe("wiki articles: figures and switches", () => {
  it("a shop priced over list is spoken of only where a shop may charge that much", () => {
    const may = changed((c) => (c.businesses.kinds.shop.markupRange = [0.85, 1.25]));
    expect(LIVE.businesses.kinds.shop.markupRange[1]).toBeLessThanOrEqual(1);
    expect(text(LIVE, "businesses")).not.toMatch(/over list\. Other|more than list only/);
    expect(text(may, "businesses")).toContain("Pricing a shop over list.");
    expect(text(may, "businesses")).toContain("A shop that charges more than list only gets its owner's work.");
  });

  it("the truck limit before the authority is filed is given only with the company fees on", () => {
    expect(LIVE.token.fees.enabled).toBe(true);
    expect(text(LIVE, "questions")).toContain(`Until you file your authority, the most you can have is ${LIVE.token.fees.includedTrucks} (`);
    expect(text(changed((c) => (c.token.fees.enabled = false)), "questions")).not.toContain("Until you file your authority");
  });

  it("a month of the freight's daily steps, up and down; with every city open, a city's step in a day", () => {
    const ft = MAP_CONFIG.freight.followTrucks;
    const n = MAP_CONFIG.time.daysPerMonth;
    let up = 1;
    let down = 1;
    for (let i = 0; i < n; i++) {
      up *= 1 + ft.growthCapPerMonth / n;
      down *= 1 - ft.fallCapPerMonth / n;
    }
    expect(text(MAP_CONFIG, "read-a-market")).toContain(`by at most about ${pct(up - 1)} up or ${pct(1 - down)} down over a game month.`);
    const open = text(OPEN_CONFIG, "read-a-market");
    expect(OPEN_CONFIG.freight.localFreight!.stepLoadsDay).toBe(1);
    expect(open).toContain(`A city's freight moves toward its aim by about one load a day at most, except in the first ${OPEN_CONFIG.freight.localFreight!.openingDays} days after its first truck`);
    expect(open).not.toContain("down over a game month");
  });

  it("Cash now on an invoice that standing pays sooner, and the least a dispatcher's bill can be", () => {
    const pay = LIVE.token.payment;
    const net = LIVE.standing.perks.netDays;
    const fee = pct(pay.cashNow.spotPct + Math.min(pay.cashNow.agingCap, pay.cashNow.agingPerDay * (pay.termsDays - net)), 1);
    expect(text(LIVE, "getting-paid")).toContain(`If a shipper pays you in ${net} days because of your standing, its invoice costs more to sell. That fee starts at ${fee}.`);
    expect(text(LIVE, "numbers")).toContain(`If your standing gets you paid in ${net} days, it starts at ${fee}`);
    expect(text(LIVE, "out-dispatch-your-dispatcher")).toContain(`never less than ${pct(DISPATCH_RETAINER)} of their pay`);
  });
});

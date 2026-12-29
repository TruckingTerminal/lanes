import "./seed.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import {
  bidAuction,
  budgetFd,
  bridgeDelayDays,
  cancelWithdrawal,
  chargeSettlement,
  CIRCULAR_BURNS,
  companyAccount,
  dailyBridge,
  dailyBuyback,
  depositReserve,
  EXCHANGE_ACCOUNT,
  genesisShares,
  launchToken,
  leverSplit,
  lockedFd,
  logbookCatalogue,
  reputationFactor,
  sellableFd,
  sellFd,
  sellLimitShare,
  settleReceivable,
  settlementShare,
  stakeAccount,
  unstakeFd,
  weeklyToken,
  workingCapital,
  type Company,
  type Receivable,
  type World,
} from "@lanes/engine";
import { GAME_CONFIG, newWorld, RULESET, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { flow, stack, bars } from "../src/wiki/diagrams.js";
import { glossary } from "../src/wiki/glossary.js";
import { terms } from "../src/wiki/glossary-tok1.js";
import { OUTLINE } from "../src/wiki/outline.js";
import { buildWiki, renderWiki } from "../src/wiki/site.js";
import { airdropShare, buyLaunchFee, dayLimitShare, genesis, keptAtLaunch, levelFactor, loadMiles, milestones, normalSaleRate, saleWait } from "../src/wiki/tokenfacts.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Round tok1: FD as the game's crypto token in the wiki and the Guide. Each figure the five articles give is held to the
 * config or to the engine: the getters of wiki/tokenfacts.ts to a real world's, a load's Miles to a real delivery, and the
 * launch, a sale, the bridge and a buyback to the engine's own functions run on a test world. Every link, heading and
 * address resolves, on the page's config, on a world of the game's companies, and with the token's switches turned.
 */

const LIVE = GAME_CONFIG;
type Deep = { -readonly [K in keyof EconomyConfig]: any };
const changed = (set: (c: Deep) => void): EconomyConfig => {
  const c = structuredClone(LIVE) as Deep;
  set(c);
  return c as EconomyConfig;
};
const NO_TOKEN = changed((c) => (c.token.enabled = false));
const OPEN = changed((c) => (c.token.circular.enabled = false));
const BARE = changed((c) => {
  c.token.launch.auction.enabled = false;
  c.token.bridge.enabled = false;
  c.token.exchange.allowance.enabled = false;
  c.token.exchange.frequency.enabled = false;
  c.token.exchange.fallingLimit.enabled = false;
  c.token.fees.enabled = false;
  c.token.airdrop.logbook.enabled = false;
  c.token.settlementFee.enabled = false;
  c.cashReserve.enabled = false;
  c.token.airdrop.laterSeasons = [];
});
const BAND = changed((c) => (c.token.exchange.priceBand.enabled = true));
const ALL: [string, EconomyConfig][] = [["live", LIVE], ["run", GAME_RUN], ["no token", NO_TOKEN], ["open", OPEN], ["bare", BARE], ["band", BAND]];

const IDS = ["where-fd-goes", "miles", "the-token", "buying-and-selling-fd", "burned-fd-and-buybacks"];
const [FD, MILES, TOKEN, TRADE, BURN] = IDS as [string, string, string, string, string];
const THEMES = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");
const make = (cfg: EconomyConfig) => ({ ...buildWiki(cfg), files: renderWiki({ themes: THEMES, cfg }).files });
const wikis = new Map<EconomyConfig, ReturnType<typeof make>>();
const wiki = (cfg: EconomyConfig) => wikis.get(cfg) ?? (wikis.set(cfg, make(cfg)), wikis.get(cfg)!);
const page = (cfg: EconomyConfig, id: string) => {
  const p = wiki(cfg).pages.find((x) => x.article.id === id);
  if (!p) throw new Error(`no article ${id}`);
  return p;
};
const strip = (html: string): string =>
  html
    .replace(/<\/(td|th|li|p|h2|h3|text|tspan)>/g, "$& ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .replace(/ ([.,:;])/g, "$1");
/** An article's own text, its links and terms filled in, without the terms' definition boxes. */
const text = (cfg: EconomyConfig, id: string): string => strip(page(cfg, id).html.replace(/<span class="def"[\s\S]*?<\/span>/g, ""));
const n0 = (x: number, d = 0) => x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (x: number, d = 0) => `${n0(x * 100, d)}%`;

/** A test world on `cfg` some hours in, and a person's company in it. */
function world(seed = 5_353, cfg = LIVE): { w: World; c: Company; step: () => void } {
  const w = newWorld(seed, cfg, "test");
  const make = TestGame as unknown as new (log: unknown, w: World) => TestGame;
  const g = Reflect.construct(make, [{ v: 1, ruleset: RULESET, seed, name: "", start: "oo", hub: "", t: w.t, acts: [] }, w]) as TestGame;
  for (let h = 0; h < 6; h++) g.stepHour();
  const c = g.join("Copper Lantern Freight", "oo", cfg.freight.openMap.start[0]!)!;
  return { w, c, step: () => g.stepHour() };
}
const cash = (w: World, c: Company) => w.ledger.balance(companyAccount(c.id));
function setCash(w: World, c: Company, fd: number): void {
  const d = Math.round((fd - cash(w, c)) * 100) / 100;
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fuel", -d, "test");
}

describe("tok1: the articles and their addresses", () => {
  it("are written, in Money, with nothing broken, whatever the token's switches", () => {
    for (const [name, cfg] of ALL) {
      expect(wiki(cfg).problems, name).toEqual([]);
      for (const id of IDS) {
        expect(OUTLINE.some((o) => o.id === id && o.section === "money"), id).toBe(true);
        expect(page(cfg, id).standIn, `${name} ${id}`).toBe(false);
        expect(page(cfg, id).article.section, id).toBe("money");
        expect(wiki(cfg).files[`${id}.html`], `${name} ${id}.html`).toBeDefined();
      }
      expect(wiki(cfg).pending.filter((x) => IDS.some((id) => x.startsWith(`${id} `) || x.endsWith(`→ ${id}`))), name).toEqual([]);
      for (const id of IDS) {
        expect(text(cfg, id), `${name} ${id}`).not.toMatch(/undefined|NaN|Infinity|\[object|\$\{/);
        // A term's or a link's own article beside the sentence's, or a word said twice.
        expect(/.{0,30}\b(?:(?:the|an?|your) (?:the|an?|your)|([a-z]+) \1)\b.{0,20}/i.exec(strip(page(cfg, id).html.replace(/<span class="def"[\s\S]*?<\/span>|<figure[\s\S]*?<\/figure>/g, "").replace(/<\/(?:td|th|li|p|h2|h3|b)>/g, " · ")))?.[0], `${name} ${id}`).toBeUndefined();
      }
    }
  });

  it("every link of theirs goes to a page that is there, and to a heading on it", () => {
    for (const [name, cfg] of ALL) {
      const files = wiki(cfg).files;
      for (const id of IDS) {
        const hrefs = [...page(cfg, id).html.matchAll(/<a[^>]*href="([^"]+)"/g)].map((m) => m[1]!);
        expect(hrefs.length, `${name} ${id}`).toBeGreaterThan(0);
        for (const h of hrefs) {
          const [file, hash] = h.split("#") as [string, string | undefined];
          const target = files[file || `${id}.html`];
          expect(target, `${name} ${id} → ${h}`).toBeDefined();
          if (hash) expect(target!.includes(`id="${hash}"`), `${name} ${id} → ${h}`).toBe(true);
        }
      }
    }
  });

  it("the Guide's old addresses for the three pages they take over still lead to them", () => {
    expect(wiki(LIVE).moved.get("fd")).toBe(FD);
    expect(wiki(LIVE).moved.get("token")).toBe(TOKEN);
    expect(wiki(LIVE).files["fd.html"]).toContain(`${FD}.html`);
    expect(wiki(LIVE).files["token.html"]).toContain(`${TOKEN}.html`);
  });

  it("the front page says LANES is a crypto game and FD is its token, with the way to the article", () => {
    for (const [, cfg] of ALL) {
      const lede = /<p class="lede">(.*?)<\/p>/.exec(wiki(cfg).files["index.html"]!)![1]!;
      expect(strip(lede)).toContain("LANES is a crypto game: FD, the money every load pays, is its crypto token");
      expect(lede).toContain('<a href="the-token.html">');
    }
  });

  it("the Guide says it on its first page and first thing in the token section", () => {
    const g = guidePages(LIVE);
    const first = g.find((x) => x.id === "start")!.html;
    expect(strip(first)).toContain("LANES is also a crypto game. FD, the money every load pays, is its crypto token");
    expect(first).toMatch(/crypto token, and <[^>]*token[^>]*>The token</);
    expect(strip(g.find((x) => x.id === "token")!.html)).toMatch(/^Beta ?FD, the money every load pays, is the game's crypto token/);
  });

  it("the glossary has the words, each to a heading that is there", () => {
    for (const [name, cfg] of ALL) {
      const all = glossary(cfg);
      for (const id of ["crypto-token", "fd", "miles", "airdrop", "launch", "game-reserve", "the-reserve", "burn", "buyback", "selling-allowance", "exchange", "bridge", "spend-only", "logbook", "opening-auction"]) expect(all.some((t) => t.id === id), `${name} ${id}`).toBe(true);
      for (const t of terms(cfg)) if (t.heading) expect(page(cfg, t.article).article.body, `${name} ${t.id}`).toContain(`id="${t.heading}"`);
    }
    expect(all("fd", LIVE)).toContain("crypto token");
  });
  const all = (id: string, cfg: EconomyConfig) => glossary(cfg).find((t) => t.id === id)!.def;
});

describe("tok1: what the words may not do", () => {
  const banned = /\bworth\b|will rise|passive|guarantee|\bincome\b|\binvest|\breturns\b|exploiter|farmer|USDC|blockchain|wallet brand|wound up|—/i;
  it("no promise, no forecast, no outside name, in the articles and the terms", () => {
    for (const [name, cfg] of ALL) {
      for (const id of IDS) {
        expect(text(cfg, id).match(banned)?.[0], `${name} ${id}`).toBeUndefined();
        expect(text(cfg, id).replace(/operating profit|profit tax/gi, ""), `${name} ${id}`).not.toMatch(/profit/i);
      }
      for (const t of terms(cfg)) expect(t.def.replace(/operating profit/g, ""), t.id).not.toMatch(new RegExp(`${banned.source}|profit`, "i"));
    }
  });

  it("each article on the price says once that it can fall, and to zero, and that nothing is a promise", () => {
    for (const id of [FD, TOKEN, TRADE, BURN]) {
      const t = text(LIVE, id);
      expect(t.match(/The price can go down as well as up, and it can go to zero\./g)?.length, id).toBe(1);
      expect(t, id).toContain("is a promise about what FD's price will be");
    }
    expect(text(LIVE, MILES)).toContain("They aren't a promise of money.");
  });

  it("dollars are given only for the rules in dollars: the fees and the auction's limit", () => {
    const au = `$${n0(LIVE.token.launch.auction.capUsd)}`;
    const fee = `$${n0(LIVE.token.fees.weekUsd, 2)}`;
    for (const id of IDS) for (const m of text(LIVE, id).match(/\$\d[\d,.]*\d/g) ?? []) expect([au, fee], `${id} ${m}`).toContain(m);
  });

  it("every label of their drawings stands whole on a phone", () => {
    for (const [name, cfg] of ALL)
      for (const id of IDS)
        for (const m of page(cfg, id).article.body.matchAll(/<svg[^>]*class="([^"]*dg-tall[^"]*)"[^>]*>([\s\S]*?)<\/svg>/g)) {
          const shown = strip(m[2]!);
          const alt = /aria-label="([^"]*)"/.exec(m[0])?.[1] ?? "";
          expect(alt, `${name} ${id}`).not.toBe("");
          for (const part of alt.split(/, then |; /)) for (const word of part.replace(/:.*$/, "").split(" ")) expect(shown, `${name} ${id}: ${part}`).toContain(word.replace(/&amp;/g, "&"));
        }
    // The guard sees a label that doesn't fit.
    expect(strip(stack([{ label: "A label far too long for a phone", value: 1 }]).match(/dg-tall[\s\S]*/)![0])).not.toContain("a phone 1");
    expect(flow(["One", "Two"]) + bars([{ label: "x", value: 1 }])).toContain("dg-tall");
  });
});

describe("tok1: where FD comes from", () => {
  it("the cap, its parts and the reserve that refills are the ledger's", () => {
    for (const cfg of [LIVE, GAME_RUN]) {
      const k = cfg.token.circular;
      const { w } = world(5_353, cfg);
      expect(w.ledger.reserve() + w.ledger.allocated() + w.ledger.burned()).toBeLessThanOrEqual(k.capFd);
      const parts = genesis(cfg);
      expect(parts.reduce((s, x) => s + x.fd, 0)).toBeCloseTo(k.capFd, 0);
      expect(parts[0]).toEqual({ label: "The game's reserve", fd: k.capFd * genesisShares(k).reserve });
      expect(parts.some((x) => x.label === "The team")).toBe(genesisShares(k).dev > 0);
      expect(text(cfg, FD)).toContain(`This world started with ${n0(k.capFd)} FD.`);
      expect(text(cfg, FD).includes("The team is the developers' share")).toBe(genesisShares(k).dev > 0);
    }
  });

  it("what goes back to the game's reserve goes back, and what burns burns", () => {
    const { w, c } = world();
    setCash(w, c, 50_000);
    const acct = companyAccount(c.id);
    for (const tag of ["fuel", "driver_wages", "repairs", "insurance", "tolls", "sales_tax", "npc_lease", "equipment_dealer", "holding_cost", "launch_reset"]) {
      const [r, b] = [w.ledger.reserve(), w.ledger.burned()];
      w.ledger.post(w.t, acct, `sink:${tag}`, 100, "test");
      expect([w.ledger.reserve() - r, w.ledger.burned() - b].map((x) => Math.round(x)), tag).toEqual([100, 0]);
    }
    for (const tag of ["trade_burn", "expedite", "buyback", "exchange_fee", "asset_burn", "unstake_haircut", "profit_tax_burn", "airdrop_forfeit"]) {
      expect(CIRCULAR_BURNS.has(`sink:${tag}`), tag).toBe(true);
      const [r, b] = [w.ledger.reserve(), w.ledger.burned()];
      w.ledger.post(w.t, acct, `sink:${tag}`, 100, "test");
      expect([w.ledger.reserve() - r, w.ledger.burned() - b].map((x) => Math.round(x)), tag).toEqual([0, 100]);
    }
  });

  it("the freight budget and its order: fewer loads first, then less pay", () => {
    const e = LIVE.token.emission;
    const t = text(LIVE, FD);
    expect(budgetFd(e, 0)).toBe(e.firstMonthFd);
    expect(budgetFd(e, 1, 1_000, 300)).toBeCloseTo(700 + e.subsidy.firstMonthFd, 6);
    expect(t).toContain(`The first month's budget is ${n0(e.firstMonthFd)} FD.`);
    expect(t).toContain(`over the last ${e.refillWindowDays} days`);
    // Flat: the same every month, with no month where it stops (subsidyFd), so the article gives no total.
    expect(e.subsidy.flat).toBe(true);
    expect(budgetFd(e, 200, 1_000, 300)).toBeCloseTo(700 + e.subsidy.firstMonthFd, 6);
    expect(t).not.toContain(n0(e.subsidy.totalFd));
    expect(t).toContain(`adds ${n0(e.subsidy.firstMonthFd)} FD to it every month, out of its reserve`);
    expect(leverSplit(e, e.volRange[0])).toEqual({ volMult: e.volRange[0], rateMult: 1 });
    expect(leverSplit(e, 0)).toEqual({ volMult: e.volRange[0], rateMult: e.multRange[0] });
    expect(t).toContain(`down to ${pct(e.volRange[0])} of the usual number`);
    expect(t).toContain(`down to ${pct(e.multRange[0])} of the usual base rate`);
    const [lo, hi] = LIVE.token.circular.reserveFactor.clamp;
    expect(t).toContain(`the base rate down to ${pct(lo)} of what it would be without it, and even a full reserve keeps it at ${pct(hi)}. The fuel surcharge and tolls don't change with it. Contract rates don't follow the reserve either.`);
  });
});

describe("tok1: Miles", () => {
  it("a load's Miles are a real delivery's", () => {
    const { w, step } = world(4_242);
    const had = new Map<number, number>(w.companies.map((c) => [c.id, c.milesTotal]));
    const prev = w.listener;
    let seen = 0;
    w.listener = (e) => {
      if (e.kind === "delivered") {
        const l = w.loads.get(e.loadId)!;
        const c = w.companies[e.companyId - 1]!;
        const got = c.milesTotal - (had.get(c.id) ?? 0);
        const ref = l.refRate * (l.hot || 1);
        const off = Math.abs(l.clearedRate - ref) / ref > w.cfg.miles.rateOutlierPct;
        const capped = c.milesByDay.amount >= w.cfg.miles.dailyCapPerCompany - 1e-6 || (c.lanePairToday.get(l.laneId) ?? 0) > w.cfg.miles.maxLoadsPerLanePairPerDay;
        if (!capped && l.shipperId !== c.id && e.grossFd > 0) {
          const said = off ? 0 : loadMiles(w.cfg, { miles: l.miles, margin: (e.grossFd - e.costFd) / e.grossFd, late: !e.onTime, delivered: c.delivered }).miles;
          expect(got).toBeCloseTo(said, 4);
          seen++;
        }
      }
      for (const c of w.companies) had.set(c.id, c.milesTotal);
      prev?.(e);
    };
    for (let h = 0; h < 24 * 6; h++) {
      step();
      for (const c of w.companies) had.set(c.id, c.milesTotal);
    }
    expect(seen).toBeGreaterThan(20);
  });

  it("the level's factor is the engine's, and the limits are the config's", () => {
    const { w, c } = world();
    for (const n of [0, 5, 125, 500, 2_000, 9_000]) {
      c.delivered = n;
      expect(levelFactor(LIVE, n)).toBe(reputationFactor(w, c));
    }
    const m = LIVE.miles;
    const t = text(LIVE, MILES);
    expect(levelFactor(LIVE, LIVE.reputation.maxLevel ** 2 * LIVE.reputation.loadsPerLevelSq)).toBe(m.reputationRange[1]);
    expect(t).toContain(`more than ${pct(m.rateOutlierPct)} above or below`);
    expect(t).toContain(`your first ${m.maxLoadsPerLanePairPerDay} loads a day on one lane`);
    expect(t).toContain(`up to ${n0(m.dailyCapPerCompany)} Miles a day`);
    expect(t).toContain(`it earns ${m.brokerPerMile} Miles for each mile`);
    expect(t).toContain(`earns ${LIVE.facilities.shipperMilesPerMile} Miles for each mile`);
    expect(t).toContain(`Past ${pct(m.marginTarget * m.marginClamp[1])}, more margin`);
    expect(t).toContain(`${n0(loadMiles(LIVE, { miles: 500, margin: 0.2, delivered: 125 }).miles)} If the same load came in late with only 5% left after costs, it would earn ${n0(loadMiles(LIVE, { miles: 500, margin: 0.05, late: true, delivered: 125 }).miles)} Miles.`);
  });
});

describe("tok1: the launch", () => {
  it("cash, stakes, the airdrop and the auction go as the article says", () => {
    const { w, c } = world();
    const a = LIVE.token.airdrop;
    const au = LIVE.token.launch.auction;
    setCash(w, c, 70_000);
    expect(depositReserve(w, c, 10_000)).toBeNull();
    c.weeklySpend = [4_000, 5_000, 4_000, 5_000];
    expect(keptAtLaunch(LIVE, [18_000])).toBe(workingCapital(w, c));
    w.ledger.post(w.t, "faucet:starting_grant", stakeAccount(c.id), 7_000, "test");
    c.stakedFd = 7_000;
    c.usd.wallet = 2_000;
    expect(bidAuction(w, c, au.capUsd + 1)).toContain("limit");
    expect(bidAuction(w, c, 100)).toBeNull();
    expect(c.usd.wallet).toBe(1_900);
    const other = w.companies.find((x) => x.id !== c.id && x.role === "carrier")!;
    for (const x of w.companies) {
      x.milesTotal = 0;
      x.milesHistory = [];
      x.operating.revenueFd = x.operating.costFd = 0;
    }
    c.milesTotal = 20;
    other.milesTotal = 9_980;
    c.operating.revenueFd = 50;
    other.operating.revenueFd = 39_950;
    const [trucks, crew, level, reserve, burned] = [w.trucksByCompany.get(c.id)!.length, w.staffByCompany.get(c.id)!.length, c.delivered, w.ledger.reserve(), w.ledger.burned()];
    launchToken(w);
    const said = airdropShare(LIVE, { miles: 20, allMiles: 10_000, profit: 50, allProfit: 40_000 });
    expect(c.airdrop!.totalFd).toBeCloseTo(said.fd, 4);
    // The other company's share is over the cap, and what is over isn't paid to anyone.
    expect(other.airdrop!.totalFd).toBe(a.fd * a.capShare);
    expect(w.token.airdrop.mintedFd).toBeCloseTo(said.fd + a.fd * a.capShare, 1);
    const kept = keptAtLaunch(LIVE, [18_000]);
    const bought = au.trancheFd; // the only bidder
    expect(w.token.auction!.priceUsd).toBeCloseTo(100 / au.trancheFd, 12);
    expect(w.token.poolUsd).toBeGreaterThanOrEqual(100 * au.poolShare - 1e-6);
    expect(cash(w, c)).toBeCloseTo(kept + said.fd + bought, 0);
    expect(sellableFd(w, c)).toBeCloseTo(said.fd * a.logbook.atLaunch + bought, 0);
    expect(lockedFd(w, c)).toBeCloseTo(kept + said.fd * (1 - a.logbook.atLaunch), 0);
    // The reset goes back to the game's reserve, and none of it burns.
    expect(w.ledger.balance(stakeAccount(c.id))).toBe(0);
    expect(w.ledger.reserve()).toBeGreaterThan(reserve + 70_000 - kept);
    expect(w.ledger.burned()).toBeCloseTo(burned, 2);
    expect([w.trucksByCompany.get(c.id)!.length, w.staffByCompany.get(c.id)!.length, c.delivered]).toEqual([trucks, crew, level]);
    const t = text(LIVE, TOKEN);
    expect(t).toContain(`Goes back to the game's reserve ${n0(70_000 - kept)} FD`);
    expect(t).toContain(`On launch day, it gives out up to ${n0(a.fd)} FD.`);
    expect(t).toContain(`${pct(a.capShare)}, or ${n0(said.cap)} FD`);
    expect(t).toContain(`You can sell ${pct(a.logbook.atLaunch)} of it from the start.`);
    expect(t).toContain(`${n0(a.logbook.deadlineDays)} days on the game's calendar`);
    expect(LIVE.token.staking.lockDiscounts.enabled).toBe(false);
    expect(t).toContain(`you have ${LIVE.token.staking.graceDays} days to post a new one before the extra trucks park. A brokerage can't take new loads until its stake is back.`);
    expect(t).toContain(a.laterSeasons.map((x) => `${n0(x)} FD`).join(", then "));
    expect(t).toContain(`The most one person can bid is $${n0(au.capUsd)}.`);
    for (const m of milestones(LIVE, ["haul25", "haul100", "onTime", "truck1", "year1"])) {
      expect(logbookCatalogue(w, "carrier").find((x) => x.text === m.text)!.share).toBe(m.share);
      expect(t).toContain(`${m.text.slice(1)} ${pct(m.share, 1)}`);
    }
    expect(logbookCatalogue(w, "carrier").filter((x) => x.path === "honest").reduce((s, x) => s + x.share, 0)).toBeCloseTo(1 - a.logbook.atLaunch, 9);
  });

  it("what counts toward working capital is what is paid to the game to run, not a truck, a business or another company", () => {
    const { w, c } = world();
    const other = w.companies.find((x) => x.id !== c.id)!;
    setCash(w, c, 500_000);
    const acct = companyAccount(c.id);
    const spent = () => w.ledger.outflowCents(acct) / 100;
    const at = spent();
    for (const ref of ["buy:1", "facility:1", "business:1"]) w.ledger.post(w.t, acct, "sink:equipment_dealer", 40_000, ref);
    w.ledger.post(w.t, acct, companyAccount(other.id), 30_000, "receivable:1");
    expect(spent() - at).toBeCloseTo(0, 6);
    w.ledger.post(w.t, acct, "sink:fuel", 900, "trip:1");
    expect(spent() - at).toBeCloseTo(900, 6);
    expect(text(LIVE, TOKEN)).toContain(`what you paid the game to run your company in the last ${LIVE.seasonClose.workingCapitalWeeks} weeks, whichever is more. Trucks, facilities and businesses you bought don't count, and neither does FD you paid to other companies.`);
  });

  it("the launch's spare cash and stakes go back to the reserve, in the articles and in the Guide", () => {
    const guide = strip(guidePages(LIVE).find((x) => x.id === "token")!.html);
    expect(CIRCULAR_BURNS.has("sink:launch_reset")).toBe(false);
    expect(guide).toContain("FD above each company's working capital goes back to the game's reserve.");
    expect(guide).toContain(`you have ${LIVE.token.staking.graceDays} days to post it again. A brokerage gets no new loads until its stake is back.`);
    expect(guide).toContain("It can go down as well as up, and it can go to zero.");
    expect(guide).not.toContain("license gets its grace");
    // With the FD the game takes in not kept (token.circular off), both say it's gone.
    expect(strip(guidePages(OPEN).find((x) => x.id === "token")!.html)).toContain("FD above each company's working capital is gone for good.");
    const flows = strip(guidePages(LIVE).find((x) => x.id === "fd")!.html);
    expect(flows).toContain("Back to the game's reserve: fuel, wages,");
    expect(flows).toContain("Burned, gone for good: the settlement fee and the profit tax after launch, among other things.");
    expect(strip(guidePages(LIVE).find((x) => x.id === "holding")!.html)).toContain("and it goes back to the game's reserve.");
    expect(text(LIVE, "authority-insurance-tax")).toContain("When you pay any of these, the FD goes back to the game's reserve");
  });

  it("the day is the end of the beta's last year, and the parts follow their switches", () => {
    expect(text(LIVE, TOKEN)).toContain(`At the end of year ${LIVE.token.betaYears}, the token launches.`);
    expect(text(LIVE, TOKEN)).toContain("The opening auction closes.");
    expect(text(BARE, TOKEN)).not.toContain("uction");
    expect(text(BARE, TOKEN)).not.toContain("Logbook");
    expect(text(BARE, TOKEN)).not.toContain("the Reserve on your Money tab");
    expect(text(LIVE, TOKEN)).toContain("Fees you paid ahead in FD end.");
    expect(text(GAME_RUN, TOKEN)).not.toContain("Fees you paid ahead");
    expect(text(NO_TOKEN, TOKEN)).toContain("This world doesn't have a launch");
  });
});

describe("tok1: buying and selling, burning and buybacks", () => {
  it("a sale waits, clears at the engine's fee and burns it, and one taken back burns its share", () => {
    const { w, c } = world();
    const ex = LIVE.token.exchange;
    const br = LIVE.token.bridge;
    c.usd.wallet = 2_000;
    expect(bidAuction(w, c, 1_000)).toBeNull();
    launchToken(w);
    const day = LIVE.time.gameMinutesPerDay;
    const start = w.token.launchDay!;
    expect(sellFd(w, c, 1_000)).toContain("authority");
    w.fees!.co[c.id]!.auth = true;
    w.allowance = { odo: {}, cleared: { [c.id]: 1_000_000 }, period: { start: start, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } };
    const before = sellableFd(w, c);
    expect(sellFd(w, c, 1_000)).toBeNull();
    expect(sellableFd(w, c)).toBeCloseTo(before - 1_000, 0);
    expect(cancelWithdrawal(w, c)).toBeNull();
    expect(sellableFd(w, c)).toBeCloseTo(before - 1_000 * br.cancelBurn, 0);
    expect(sellFd(w, c, 1_000)).toBeNull();
    const wait = bridgeDelayDays(w, start);
    expect(saleWait(LIVE, 0)).toBe(br.delayDays.start);
    expect(saleWait(LIVE, br.delayDays.overDays)).toBe(br.delayDays.end);
    w.t = (start + wait - 1) * day;
    dailyBridge(w);
    expect(c.withdrawals.length).toBe(1);
    w.t = (start + wait) * day;
    const pool = w.ledger.balance(EXCHANGE_ACCOUNT);
    const burned = w.ledger.burned();
    dailyBridge(w);
    expect(c.withdrawals.length).toBe(0);
    expect(w.ledger.burned() - burned).toBeCloseTo(1_000 * normalSaleRate(LIVE, 1_000, pool), 1);
    // The next days it sells in: free for the first ones, then more for each.
    const free = ex.frequency.freeSellDays;
    expect(normalSaleRate(LIVE, 1, 1e9, free)).toBeCloseTo(ex.sellFeePct, 6);
    expect(normalSaleRate(LIVE, 1, 1e9, free + 1)).toBeCloseTo(ex.sellFeePct + ex.frequency.perSellDay, 6);
    expect(normalSaleRate(LIVE, 1e9, 1)).toBe(ex.sellFeeMax);
    expect(buyLaunchFee(LIVE, 0)).toBeCloseTo(ex.launchFee.startPct, 9);
    expect(buyLaunchFee(LIVE, ex.launchFee.days)).toBe(0);
    // The day's limits.
    expect(dayLimitShare(LIVE)).toBe(ex.dailySellShareOfPool);
    expect(dayLimitShare(LIVE, 0.01)).toBeCloseTo(ex.dailySellShareOfPool * ex.fallingLimit.minShare, 9);
    w.token.priceHistory = Array.from({ length: 7 }, () => w.token.poolUsd / w.ledger.balance(EXCHANGE_ACCOUNT) / 0.8);
    expect(dayLimitShare(LIVE, 0.8)).toBeCloseTo(sellLimitShare(w), 6);
    const t = text(LIVE, TRADE);
    expect(t).toContain(`You wait ${br.delayDays.start} days if you ask on launch day. Over the ${br.delayDays.overDays} days after that, the wait gets shorter, down to ${br.delayDays.end} days.`);
    expect(t).toContain(`${pct(br.cancelBurn)} of that FD is burned`);
    expect(t).toContain(`starts at ${pct(ex.sellFeePct)}`);
    expect(t).toContain(`${pct(ex.sellFeeMax)}, and all of it is burned`);
    expect(t).toContain(`${ex.frequency.freeSellDays} days out of any ${ex.frequency.windowDays}`);
    expect(t).toContain(`For one company: ${pct(ex.dailySellShareOfPool)} of the FD`);
    expect(t).toContain(`For the whole game: ${pct(br.dailyOutflowShareOfPool)} of the pool a day`);
    expect(t).toContain(`It starts at ${pct(ex.launchFee.startPct)} and drops each day.`);
    expect(t).toContain(`Anything past it is charged ${pct(ex.allowance.penaltyPct)}.`);
  });

  it("the parts of a sale are taught only where the world has them", () => {
    expect(text(LIVE, TRADE)).not.toContain("early-sale tax");
    expect(text(GAME_RUN, TRADE)).toContain(`The early-sale tax takes the place of the normal fee`);
    expect(text(GAME_RUN, TRADE)).not.toContain("allowance");
    expect(text(GAME_RUN, TRADE)).not.toContain("File your authority");
    expect(text(LIVE, TRADE)).not.toContain("trades can't move it more than");
    expect(text(BAND, TRADE)).toContain(`trades can't move it more than ${pct(BAND.token.exchange.priceBand.pct)} up or down`);
    expect(text(BARE, TRADE)).not.toContain("the bridge");
    expect(text(NO_TOKEN, TRADE)).toContain("its token never launches");
  });

  it("the table of what burns has the ledger's own burn tags, each in a row of its own, and no row besides", () => {
    // Every tag the ledger burns, and the words of the rows that speak of it. Two are off in the page's worlds.
    const said: Record<string, RegExp[]> = {
      "sink:trade_burn": [/^A carrier is paid for a load/],
      "sink:buyback": [/^A company pays the weekly fee/, /^A company is closed for unpaid fees/],
      "sink:asset_burn": [/^A company buys a yard, .* or its dealership stocks/],
      "sink:expedite": [/^A company pays the Dealer extra/],
      "sink:unstake_haircut": [/^A company takes FD out of its stake/],
      "sink:exchange_fee": [/sells FD on the exchange/, /^A company takes back a sale/],
      "sink:profit_tax_burn": [/operating profit for a week/],
      "sink:airdrop_forfeit": [/^Part of an airdrop is still locked .* or when the company is liquidated/],
    };
    const off = { "sink:season_close": LIVE.seasonClose.enabled, "sink:lock_slash": LIVE.token.staking.lockDiscounts.enabled };
    expect(Object.values(off)).toEqual([false, false]);
    expect([...Object.keys(said), ...Object.keys(off)].sort()).toEqual([...CIRCULAR_BURNS].sort());
    const body = page(LIVE, BURN).html.replace(/<span class="def"[\s\S]*?<\/span>/g, "");
    const table = body.slice(body.indexOf('id="what-burns-fd"')).match(/<table[\s\S]*?<\/table>/)![0];
    const rows = [...table.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => strip(m[1]!).trim());
    const all = Object.values(said).flat();
    expect(rows.length).toBe(all.length);
    for (const x of all) expect(rows.filter((r) => x.test(r)).length, String(x)).toBe(1);
  });

  it("the settlement fee burns, and comes back only when the company that owes is liquidated and doesn't pay", () => {
    const { w, c } = world();
    const other = w.companies.find((x) => x.id !== c.id && x.role === "carrier")!;
    const paper: Receivable = { id: w.nextReceivableId++, payer: other.id, payeeId: c.id, amountFd: 10_000, dueDay: 0, holder: c.id, shipperPaper: true };
    w.receivables.push(paper);
    setCash(w, c, 20_000);
    const [had, burned] = [cash(w, c), w.ledger.burned()];
    const fee = 10_000 * settlementShare(LIVE);
    chargeSettlement(w, c.id, other.id, 10_000, "load:test", paper);
    expect(cash(w, c)).toBeCloseTo(had - fee, 2);
    expect(w.ledger.burned()).toBeCloseTo(burned + fee, 2);
    other.liquidatingSince = 0;
    settleReceivable(w, paper);
    expect(cash(w, c)).toBeCloseTo(had, 2);
    expect(w.ledger.burned()).toBeCloseTo(burned, 2);
    expect(text(LIVE, BURN)).toContain("If the company that owes you is liquidated and never pays, the fee on what you lost comes back to you.");
    expect(text(LIVE, FD)).toContain("The game never makes FD past it, and the amount that's left goes down as FD gets burned.");
  });

  it("a stake taken out at once burns its share", () => {
    const { w, c } = world();
    w.ledger.post(w.t, "faucet:starting_grant", stakeAccount(c.id), 8_000, "test");
    c.stakedFd = 8_000;
    const [had, burned] = [cash(w, c), w.ledger.burned()];
    expect(unstakeFd(w, c, 8_000, true)).toBeNull();
    const cut = 8_000 * LIVE.token.staking.instantHaircut;
    expect(w.ledger.burned() - burned).toBeCloseTo(cut, 2);
    expect(cash(w, c) - had).toBeCloseTo(8_000 - cut, 2);
  });

  it("what burns, and the week's buyback in sevenths", () => {
    const k = LIVE.token;
    const t = text(LIVE, BURN);
    expect(settlementShare(LIVE)).toBe(k.settlementFee.share);
    expect(t).toContain(`${pct(k.settlementFee.share)} of the pay or the price`);
    expect(t).toContain(`in FD ${pct(k.fees.burnShare)} of it`);
    expect(t).toContain(`new trucks and trailers ${pct(k.catalogue.split.burn)} of the price`);
    expect(t).toContain(`instead of waiting ${pct(k.staking.instantHaircut)} of it`);
    expect(t).toContain(`loses what it has left ${pct(k.fees.forfeitBurnShare)} of it`);
    expect(t).toContain(`for a week is more than ${n0(k.profitTaxAllowanceFd)} FD`);
    expect(t).toContain(`${pct(k.profitTaxRate)} of what's over that at first, and between ${pct(k.taxStabilizer.range[0])} and ${pct(k.taxStabilizer.range[1])}`);
    expect(t).toContain(`${pct(k.treasury.buybackShare)} of it goes to buybacks`);
    expect(text(GAME_RUN, BURN)).not.toContain("weekly fee");
    const { w, c } = world();
    c.usd.wallet = 2_000;
    bidAuction(w, c, 1_000);
    launchToken(w);
    w.token.profitTaxRate = 0;
    w.token.treasury.weekRevenueUsd = w.token.treasury.usd = 700;
    w.token.treasury.buybackQueueUsd = 0;
    weeklyToken(w);
    expect(w.token.treasury.dailyBuybackUsd).toBeCloseTo((700 * k.treasury.buybackShare) / 7, 9);
    const burned = w.ledger.burned();
    dailyBuyback(w);
    expect(w.ledger.burned()).toBeGreaterThan(burned);
    expect(w.token.treasury.buybackUsd).toBeCloseTo((700 * k.treasury.buybackShare) / 7, 9);
  });
});

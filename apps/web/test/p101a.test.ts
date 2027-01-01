import "./seed.js";
import { readdirSync, readFileSync } from "node:fs";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { companyAccount, raiseCeiling, urgencyStep, type Company, type Load } from "@lanes/engine";
import { fallOffOf, ticketOf } from "../src/brokerdesk.js";
import { fallOffVaries } from "../src/brokerrules.js";
import { DESK } from "../src/copy-broker.js";
import { OFFICE } from "../src/copy-office.js";
import { PENDING } from "../src/copy-pending.js";
import { CONTRACT_UX } from "../src/copy-standing.js";
import { fd } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { SCREEN_NOTES } from "../src/help/screens.js";
import { S } from "../src/state.js";
import { Book } from "../src/ui/panels/Brokerage.js";
import { Money, MONEY_NOW } from "../src/ui/panels/Money.js";
import { RANKS } from "../src/ui/panels/Ranks.js";
import { walkSteps } from "../src/walkthrough.js";
import { buildWiki } from "../src/wiki/site.js";
import { BROKERAGE_BOTH, GAME_RUN } from "./gamerun.js";
import { all, draw, withMiniDom, type MiniEl } from "./minidom.js";

/**
 * Page round P101a: what the page says of a brokerage's posted load (its pay stays as posted: engine windows.ts
 * urgencyStep), of what earns Miles (trips.ts deliver and awardMiles: a rate check, a count a lane a day, a daily limit),
 * of the days to the launch, and of a count of one.
 */
const strip = (html: string): string => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");

/** Every source file of the page and the wiki, its path and its text. */
function sources(dir = new URL("../src/", import.meta.url)): [string, string][] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((f): [string, string][] => {
    if (f.isDirectory()) return sources(new URL(`${f.name}/`, dir));
    return /\.(tsx?|html)$/.test(f.name) ? [[f.name, readFileSync(new URL(f.name, dir), "utf8")]] : [];
  });
}

describe("a brokerage's posted load", () => {
  let g: TestGame;
  let b: Company;
  let load: Load;
  const wasOn = BROKERAGE_BOTH.enabled;
  const savedGame = S.game;

  beforeAll(async () => {
    BROKERAGE_BOTH.enabled = true;
    g = await TestGame.create(undefined, undefined, 10_101, GAME_RUN);
    const c = g.join("Posted Pay Freight", "fleet", "DAL")!;
    if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
    g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 200_000, "test");
    const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 15_000;
    expect(g.act({ type: "form_brokerage", name: "Posted Pay Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    b = g.brokerage!;
    load = [...g.w.loads.values()].find((l) => l.status === "open" && l.shipperId === null && !l.contractId && l.latestPickupT !== undefined && l.latestPickupT > g.w.t)!;
    Object.assign(load, { brokerId: b.id, hot: 0, hold: undefined });
    S.game = g as never;
    g.inView = "brokerage";
  }, 240_000);
  afterAll(() => {
    BROKERAGE_BOTH.enabled = wasOn;
    S.game = savedGame;
  });

  const book = (body: (at: MiniEl) => void): Promise<void> =>
    withMiniDom((root) => {
      draw(root, h(Book, null));
      body(all(root).find((e) => e.getAttribute("data-load") === String(load.id))!);
    });

  it("its price doesn't move in the last rounds before the pickup closes, where a shipper's own load's does", () => {
    const own = structuredClone(load);
    Object.assign(own, { brokerId: null, urgentSteps: 0 });
    const at = own.ceiling;
    expect(urgencyStep(g.w, own, raiseCeiling)).toBe(true);
    expect(own.ceiling).toBeGreaterThan(at);
    const posted = structuredClone(load);
    posted.urgentSteps = 0;
    for (let i = 0; i < g.w.cfg.windows.urgencyRounds + 1; i++) expect(urgencyStep(g.w, posted, raiseCeiling)).toBe(false);
    expect([posted.ceiling, posted.bookNow]).toEqual([load.ceiling, load.bookNow]);
  });

  it("posted under what trucks ask: the ticket says the pay stays put and what a lost load costs", async () => {
    const ask = ticketOf(g.w, load).askPerMi;
    Object.assign(load, { shipperRate: ask * 0.8, spotShipperRate: ask * 0.8, ceiling: ask * 0.7, bookNow: ask * 0.7 });
    await book((at) => {
      expect(at.textContent).toContain(DESK.stays(fd(fallOffOf(g.w, load)), fallOffVaries(g.w.cfg)));
      expect(at.textContent).toContain("The pay won't go up.");
      expect(at.textContent).not.toMatch(/goes up|raise/);
    });
  });

  it("moving with a margin no wider than the board's fee: the card says the pay and the fee took it, and with a wider one says nothing", async () => {
    const fee = g.w.cfg.board.posterFeePct;
    const carrier = g.w.companies.find((c) => c.role === "carrier" && c.id !== g.carrier!.id)!;
    Object.assign(load, { status: "assigned", carrierId: carrier.id, shipperRate: 3, clearedRate: 3 * (1 - fee / 2) });
    await book((at) => expect(at.textContent).toContain(PENDING.marginGone));
    load.clearedRate = 3 * (1 - fee - 0.05);
    await book((at) => expect(at.textContent).not.toContain(PENDING.marginGone));
  });

  it("none of the three lines says the pay goes up", () => {
    for (const s of [DESK.under, DESK.stays("123"), PENDING.marginGone]) expect(s).not.toMatch(/raise|round|goes up|10%/i);
    expect(DESK.under).toContain("the pay won't go up after you post it");
    expect(DESK.stays("123")).toBe("The pay won't go up. If no truck takes it in time, it costs you 123 FD.");
  });
});

describe("what earns Miles", () => {
  const UNTRUE = [/(every|each|any|all)( \w+){0,2} (loaded )?miles? earns?/i, /every delivered load/i, /(for|on) every load you deliver/i, /each load (you deliver )?earns/i, /each delivery earns/i, /for every mile shipped/i];

  it("no line of the page or the wiki says that every load or every mile does", () => {
    for (const [name, text] of sources()) {
      const lines = text.split("\n").filter((l) => /\bMiles\b|loaded miles|delivered load/.test(l));
      for (const line of lines) for (const bad of UNTRUE) expect(line, name).not.toMatch(bad);
    }
  });

  it("the lines that did say what the engine does", () => {
    expect(RANKS.help.miles).toBe("Miles earned this season from loads, up to a daily limit.");
    expect(SCREEN_NOTES.logbook.what).toContain("You earn them by hauling loads well.");
    const step = walkSteps(GAME_CONFIG).find((s) => s.id === "miles")!;
    expect(step.brief).toMatch(/^Hauling well earns you Miles\. /);
    expect(step.say[0]).toMatch(/^Hauling well earns you Miles\. /);
    const guide = guidePages(GAME_CONFIG).map((x) => strip(x.html)).join(" ");
    expect(guide).toContain("A load earns its loaded miles, multiplied by each of these, within limits:");
    expect(guide).toContain(`plus up to ${GAME_CONFIG.facilities.shipperMilesPerMile} Miles per mile shipped.`);
  });

  it("and the wiki's", () => {
    const pages = new Map(buildWiki(GAME_CONFIG).pages.map((x) => [x.article.id, `${x.article.summary} ${strip(x.html)}`]));
    expect(pages.get("miles")).toContain("How your loads earn Miles, what limits them,");
    expect(pages.get("rivals-and-ranks")).toContain("which you earn by hauling loads well.");
    expect(pages.get("facilities")).toContain(`you earn up to ${GAME_CONFIG.facilities.shipperMilesPerMile} Miles per mile.`);
    expect(pages.get("your-brokerage")).toContain(`You earn up to ${GAME_CONFIG.miles.brokerPerMile} Miles per mile others haul for you.`);
    expect(pages.get("the-unlock-ladder")).toMatch(/When the token launches, \d+ game days into the world\./);
  });
});

describe("the days to the launch", () => {
  it("are game days on the FD exchange card, at 1 and at more", async () => {
    expect(MONEY_NOW.opensIn(232)).toBe("FD exchange · opens in 232 game days");
    expect(MONEY_NOW.opensIn(2)).toBe("FD exchange · opens in 2 game days");
    expect(MONEY_NOW.opensIn(1)).toBe("FD exchange · opens in 1 game day");
    const was = S.game;
    const g = await TestGame.create(undefined, undefined, 10_102);
    g.join("Launch Day Freight", "oo", "DAL");
    S.game = g as never;
    try {
      await withMiniDom((root) => {
        draw(root, h(Money, null));
        expect(root.textContent).toMatch(/FD exchange · opens in \d+ game days/);
        expect(root.textContent).toContain("Cash in detail");
        expect(root.textContent).not.toContain("last 1 day");
      });
    } finally {
      S.game = was;
    }
  }, 120_000);
});

describe("a count of one", () => {
  it("the cash fold: today, then the last days", () => {
    expect(MONEY_NOW.cashDaysShort(1)).toBe("today");
    expect(MONEY_NOW.cashDaysShort(2)).toBe("last 2 days");
  });

  it("a contract's truck-days: 1 truck-day, and more or a part of one in the plural", () => {
    for (const k of ["ok", "tight", "over"] as const) {
      expect(CONTRACT_UX.fit[k]("1", 1, "dry vans")).toContain("About 1 truck-day per week");
      for (const n of ["0.5", "1.5", "2"]) expect(CONTRACT_UX.fit[k](n, 1, "dry vans")).toContain(`About ${n} truck-days per week`);
    }
  });

  it("the week's race against one rival, and against more", () => {
    expect([OFFICE.race(0, 0, 1), OFFICE.race(1, 0, 1), OFFICE.race(0, 1, 1)]).toEqual(["Tied with your rival this week", "Ahead of your rival this week", "Behind your rival this week"]);
    expect([OFFICE.race(0, 0, 2), OFFICE.race(2, 0, 2), OFFICE.race(1, 1, 2), OFFICE.race(0, 1, 2)]).toEqual(["Tied with all 2 this week", "Ahead of all 2 this week", "Ahead of 1 of 2 this week", "Behind 1 of 2 this week"]);
  });
});

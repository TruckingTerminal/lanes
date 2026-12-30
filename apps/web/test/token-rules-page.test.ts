import "./seed.js";
import { h } from "preact";
import { afterAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { bidAuction, companyAccount, feeFdFor, type Company } from "@lanes/engine";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { usdCents } from "../src/copy-sale.js";
import { SELLING_FD } from "../src/school/lessons/token/selling-fd.js";
import { feeToday } from "../src/school/lessons/money/feewords.js";
import type { Ctx, Words } from "../src/school/kit.js";
import { S } from "../src/state.js";
import { Money } from "../src/ui/panels/Money.js";
import { buildWiki } from "../src/wiki/site.js";
import { BROKERAGE_BOTH, GAME_RUN } from "./gamerun.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * What the page says of four rules of the token as each key of the config stands: Money's row and button for the opening
 * auction (token.launch.auction.capPer), the words on the day's sell limit (token.exchange.sellLimitPer), and the FD a fee
 * takes before the launch (token.fees.betaPriceUsd).
 */
const saved = { game: S.game, on: BROKERAGE_BOTH.enabled };
afterAll(() => {
  S.game = saved.game;
  BROKERAGE_BOTH.enabled = saved.on;
});

describe("the opening auction on Money, for a carrier and its owner's brokerage", () => {
  const CAP = GAME_CONFIG.token.launch.auction.capUsd;
  const usd = (x: number): string => `$${x.toLocaleString("en-US")}`;

  /** A person's two companies, the carrier's bid of `c` dollars and the brokerage's of `b` placed. */
  async function bidders(cfg: EconomyConfig, c: number, b: number): Promise<TestGame> {
    const g = await TestGame.create(undefined, undefined, 10_301, cfg);
    const carrier = g.join("Two Bids Freight", "fleet", "DAL")!;
    if (g.w.ladder) g.w.ladder.brokerage = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
    g.w.ledger.post(g.w.t, "faucet:test", companyAccount(carrier.id), 200_000, "test");
    const capital = g.w.cfg.token.staking.roles.broker + g.w.cfg.permits.brokerLicenseRenewalFd + 15_000;
    expect(g.act({ type: "form_brokerage", name: "Two Bids Logistics", capitalFd: capital }, "carrier")).toEqual({ ok: true });
    for (const [x, bid] of [[carrier, c], [g.brokerage!, b]] as [Company, number][]) {
      x.usd.wallet = CAP * 2;
      expect(bidAuction(g.w, x, bid)).toBeNull();
    }
    return g;
  }
  /** Money as drawn with one of the two in view: the auction's row, and whether its button is off. */
  async function drawn(g: TestGame, view: "carrier" | "brokerage"): Promise<{ row: string; off: boolean }> {
    S.game = g as never;
    g.inView = view;
    return withMiniDom((root) => {
      draw(root, h(Money, null));
      const btn = all(root).find((e) => e.getAttribute("data-act") === "bid_auction" || e.textContent === "Bid in the opening auction")!;
      return { row: /bid so far · yours \$[\d,.]+ of \$[\d,.]+/.exec(root.textContent)?.[0] ?? "", off: btn.getAttribute("disabled") !== null || (btn as unknown as { disabled?: boolean }).disabled === true };
    });
  }

  it("company: each reads its own bids and the room left under its own limit", async () => {
    BROKERAGE_BOTH.enabled = true;
    const g = await bidders(GAME_RUN, CAP, 250);
    expect(g.w.cfg.token.launch.auction.capPer).toBe("company");
    expect(await drawn(g, "carrier")).toEqual({ row: `bid so far · yours ${usd(CAP)} of ${usd(CAP)}`, off: true });
    expect(await drawn(g, "brokerage")).toEqual({ row: `bid so far · yours ${usd(250)} of ${usd(CAP)}`, off: false });
  }, 240_000);

  it("person: both read the two companies' bids together, and the button is off for both once the sum is at the limit", async () => {
    BROKERAGE_BOTH.enabled = true;
    const g = await bidders(applyLevers(GAME_RUN, { "token.launch.auction.capPer": "person" }), CAP - 400, 250);
    for (const view of ["carrier", "brokerage"] as const) expect(await drawn(g, view)).toEqual({ row: `bid so far · yours ${usd(CAP - 150)} of ${usd(CAP)}`, off: false });
    expect(bidAuction(g.w, g.brokerage!, 151)).toBe(`the auction's limit is ${usd(CAP)} per person`);
    expect(bidAuction(g.w, g.brokerage!, 150)).toBeNull();
    for (const view of ["carrier", "brokerage"] as const) expect(await drawn(g, view)).toEqual({ row: `bid so far · yours ${usd(CAP)} of ${usd(CAP)}`, off: true });
  }, 240_000);
});

describe("the words on the day's sell limit", () => {
  const strip = (html: string): string => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
  const wiki = (cfg: EconomyConfig): string => strip(buildWiki(cfg).pages.find((x) => x.article.id === "buying-and-selling-fd")!.html);
  const lesson = (cfg: EconomyConfig): string => {
    const x: Ctx = { cfg, w: null, c: null, live: false };
    const said = (v: Words): string => (typeof v === "string" ? v : v(x));
    return SELLING_FD.steps.map((s) => (s.kind === "say" ? `${said(s.say)} ${s.picture?.kind === "worked" ? s.picture.rows.map((r) => `${said(r.label)}: ${said(r.value)}`).join(" | ") : ""}` : "")).join(" ");
  };
  const PERSON = applyLevers(GAME_CONFIG, { "token.exchange.sellLimitPer": "person" });

  it("company: one company's limit, in the wiki and the School", () => {
    expect(wiki(GAME_CONFIG)).toMatch(/For one company: [\d.]+% of the FD in the exchange's pool a day\./);
    expect(wiki(GAME_CONFIG)).toContain("The most one company can sell that day");
    expect(lesson(GAME_CONFIG)).toContain("One company's limit gets tighter while FD's price is below its recent average.");
    expect(lesson(GAME_CONFIG)).toMatch(/One company: [\d.]+%/);
    for (const t of [wiki(GAME_CONFIG), lesson(GAME_CONFIG)]) expect(t).not.toMatch(/one person: |share (that|one) limit/i);
  });

  it("person: one person's limit, which a carrier and a brokerage share", () => {
    expect(wiki(PERSON)).toMatch(/For one person: [\d.]+% of the FD in the exchange's pool a day\. If you have a carrier and a brokerage, the two share that limit\./);
    expect(wiki(PERSON)).toContain("The most one person can sell that day");
    expect(lesson(PERSON)).toContain("If you have a carrier and a brokerage, the two share one limit. The limit gets tighter while FD's price is below its recent average.");
    expect(lesson(applyLevers(PERSON, { "token.exchange.fallingLimit.enabled": false }))).toContain("If you have a carrier and a brokerage, the two share one limit. The whole game");
    expect(lesson(PERSON)).toMatch(/One person: [\d.]+%/);
    for (const t of [wiki(PERSON), lesson(PERSON)]) expect(t).not.toMatch(/one company('s limit|: )/i);
  });
});

describe("the FD a fee takes before the launch", () => {
  it("is the engine's at the price the config sets, in the wiki and the School, and as it was with none set", () => {
    const page = (cfg: EconomyConfig): string => buildWiki(cfg).pages.find((x) => x.article.id === "the-weekly-fee-and-authority-fee")!.html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    const at = (cfg: EconomyConfig): string => feeToday({ cfg, w: null, c: null, live: false }, cfg.token.fees.weekUsd);
    const week = GAME_CONFIG.token.fees.weekUsd;
    const K = "token.fees.betaPriceUsd";
    const PRICED = applyLevers(GAME_CONFIG, { [K]: 0.02, "token.launch.auction.reservePriceUsd": 0.005 });
    expect([GAME_CONFIG.token.fees.enabled, GAME_CONFIG.token.fees.betaPriceUsd]).toEqual([true, 0]);
    for (const [cfg, price, fd] of [[GAME_CONFIG, "$0.01", 100], [PRICED, "$0.02", 50]] as const) {
      expect(page(cfg)).toContain(`the game counts one FD at ${price} for a fee, so each dollar of a fee is ${fd} FD.`);
      expect(page(cfg)).toContain(`The bill is ${usdCents(week)} (${week * fd} FD) a week`);
      expect(at(cfg)).toBe(`${usdCents(week)} (${week * fd} FD)`);
    }
  });

  it("is the same figure in a world on screen", async () => {
    const g = await TestGame.create(undefined, undefined, 10_302, applyLevers(GAME_CONFIG, { "token.fees.betaPriceUsd": 0.02 }));
    const c = g.join("Priced Freight", "oo", "DAL");
    expect(feeFdFor(g.w, 5)).toBe(250);
    expect(feeToday({ cfg: g.w.cfg, w: g.w, c: c!, live: false }, 5)).toBe(`${usdCents(5)} (250 FD)`);
  }, 120_000);
});

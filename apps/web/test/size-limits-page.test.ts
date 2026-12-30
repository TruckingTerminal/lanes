import "./seed.js";
import { h } from "preact";
import { afterAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { airdropMostFd, formCompany, launchToken, type Company } from "@lanes/engine";
import { fd, pct } from "../src/format.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { S } from "../src/state.js";
import { Money } from "../src/ui/panels/Money.js";
import { draw, withMiniDom } from "./minidom.js";

/**
 * The page's figures of the limits that can grow with a company (miles.dailyCapPerTruck, token.profitTaxAllowancePerTruckFd,
 * token.exchange.sellLimitTrucks, token.airdrop.capOverEqual; each 0 by default). One is shown for the player's own
 * company: the most the airdrop can give it, on Money before the launch, in the estimate by its Miles and in the line under
 * it. Both read the engine's limit (token.ts airdropMostFd).
 */
const saved = S.game;
afterAll(() => {
  S.game = saved;
});

const DROP = "token.airdrop.capOverEqual";
const KEYS = ["miles.dailyCapPerTruck", "token.profitTaxAllowancePerTruckFd", "token.exchange.sellLimitTrucks", "token.exchange.sellLimitMaxShareOfPool", DROP];
const a = GAME_CONFIG.token.airdrop;

/** The page's config as one written before the keys: none of them in it. */
function without(cfg: EconomyConfig): EconomyConfig {
  const out = structuredClone(cfg);
  for (const path of KEYS) {
    const keys = path.split(".");
    const last = keys.pop()!;
    const node = keys.reduce((x, k) => x[k] as Record<string, unknown>, out as unknown as Record<string, unknown>);
    expect(last in node).toBe(true);
    delete node[last];
  }
  return out;
}

/** A game whose player's company has `mine` Miles and `others` companies 1,000 each, nobody any operating profit. */
async function game(cfg: EconomyConfig, mine: number, others: number): Promise<{ g: TestGame; c: Company }> {
  const g = await TestGame.create(undefined, undefined, 10_401, cfg);
  const c = g.join("Size Freight", "oo", "DAL")!;
  while (g.w.companies.length < others + 1) formCompany(g.w, { name: `Other ${g.w.companies.length}`, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  let n = 0;
  for (const x of g.w.companies) {
    Object.assign(x, { milesHistory: [], milesTotal: x.id === c.id ? mine : n++ < others ? 1_000 : 0 });
    Object.assign(x.operating, { revenueFd: 0, costFd: 0 });
  }
  return { g, c };
}
/** Money as drawn: the airdrop's estimate, the share the line under it names, and all of its text. */
async function drawn(g: TestGame): Promise<{ row: string; most: string; text: string }> {
  S.game = g as never;
  return withMiniDom((root) => {
    draw(root, h(Money, null));
    const text = root.textContent;
    return { row: /Airdrop by your Miles alone(≈ [\d.,kM]+ FD)/.exec(text)?.[1] ?? "", most: /No company gets more than ([\d.]+%) of the airdrop\./.exec(text)?.[1] ?? "", text };
  });
}

describe("the most the airdrop can give, on Money", () => {
  it("with the key at 0 or absent, is 1% of it whoever has a part, and Money reads the same word for word", async () => {
    for (const [mine, others] of [[1_000, 5], [100_000, 5], [1, 40]] as const) {
      const text: string[] = [];
      for (const cfg of [GAME_CONFIG, without(GAME_CONFIG)]) {
        const { g } = await game(cfg, mine, others);
        const share = Math.min(a.capShare, (a.weights.miles * mine) / (mine + others * 1_000));
        const m = await drawn(g);
        expect([m.row, m.most]).toEqual([`≈ ${fd(share * a.fd)} FD`, pct(a.capShare)]);
        text.push(m.text);
      }
      expect(text[1]).toBe(text[0]);
    }
  }, 240_000);

  it("with the key at 3, is three equal shares of it among the companies with a part, in the estimate and in the line under it, and what a launch then pays", async () => {
    const cfg = applyLevers(GAME_CONFIG, { [DROP]: 3 });
    for (const [mine, others, most] of [[100_000, 39, 3 / 40], [1_000, 39, 3 / 40], [100_000, 90, 3 / 91], [100_000, 1, 1]] as const) {
      const { g, c } = await game(cfg, mine, others);
      const share = Math.min(most, (a.weights.miles * mine) / (mine + others * 1_000));
      expect(airdropMostFd(g.w)).toBeCloseTo(most * a.fd, 4);
      const m = await drawn(g);
      expect([m.row, m.most]).toEqual([`≈ ${fd(share * a.fd)} FD`, `${Math.round(most * 1_000) / 10}%`]);
      launchToken(g.w);
      expect(c.airdrop!.totalFd).toBeCloseTo(share * a.fd, 0);
    }
  }, 240_000);

  it("the other three keys change nothing Money shows", async () => {
    const set = applyLevers(GAME_CONFIG, { "miles.dailyCapPerTruck": 300, "token.profitTaxAllowancePerTruckFd": 1_700, "token.exchange.sellLimitTrucks": 3 });
    const text = await Promise.all([GAME_CONFIG, set].map(async (cfg) => (await game(cfg, 5_000, 20)).g));
    expect((await drawn(text[1]!)).text).toBe((await drawn(text[0]!)).text);
  }, 240_000);
});

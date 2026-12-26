import "./seed.js";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { balanceDialHeld } from "../src/rateset.js";
import { S } from "../src/state.js";
import { fd } from "../src/format.js";
import { Economy } from "../src/ui/panels/Economy.js";
import { buildWiki } from "../src/wiki/site.js";
import { GAME_RUN, LIVE_BEFORE } from "./gamerun.js";
import { draw, withMiniDom } from "./minidom.js";

/**
 * What the page says of the balance dial, read from the config (rateset.ts balanceDialHeld): held where it stands with the
 * emission cap on and token.emission.dialOneWay off, moving down only with it on.
 */
const HELD = GAME_CONFIG;
const ONE_WAY = applyLevers(GAME_CONFIG, { "token.emission.dialOneWay": true });

const plain = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/ ([.,;:)])/g, "$1");
const wikis = new Map<EconomyConfig, Map<string, string>>();
function wiki(cfg: EconomyConfig, id: string): string {
  if (!wikis.has(cfg)) wikis.set(cfg, new Map(buildWiki(cfg).pages.map((p) => [p.article.id, plain(p.html)])));
  return wikis.get(cfg)!.get(id)!;
}
const guide = (cfg: EconomyConfig): string => plain(guidePages(cfg).map((p) => p.html).join("\n"));

/** Where each line stands, what it says with the dial held, and what it says with the dial one way. */
const LINES: [string, (cfg: EconomyConfig) => string, string, string][] = [
  ["Booms and busts", (c) => wiki(c, "booms-and-busts"), "It could move what shippers pay each month, but it's held level, so it changes nothing. The freight budget below does that job instead.", "NPC rates move down by up to 5% a month toward balance, read over the last 90 days; while the freight budget below is in force it never raises them. From the token's launch it holds where it stands."],
  ["How rates are set: the dials", (c) => wiki(c, "how-rates-are-set"), "together they never read above ×0.80. One of them, the balance dial, is held level, so it doesn't move pay. The open economy", "together they never read above ×0.80. The open economy"],
  ["How rates are set: the example", (c) => wiki(c, "how-rates-are-set"), "stand where a new world opens them. The balance dial is held there; the others move as the world runs, and together they never read above ×0.80.", "stand where a new world opens them; they move as the world runs, and never read above ×0.80."],
  ["How freight is priced", (c) => wiki(c, "how-freight-is-priced"), "three dials the whole market shares. One follows the game's reserve of FD and one paces new FD; those two move slowly as the world runs. The third, the balance dial, is held level, so it doesn't move pay. A new world opens", "three dials the whole market shares, which move slowly as the world runs: one follows the game's reserve of FD, one weighs what the game pays out against what it takes back, one paces new FD. A new world opens"],
  ["the Guide", guide, "The game's freight budget can trim them too, by 20% at most, when shippers spend ahead of it.", "The economy's own dials move rates a little each month too"],
];

describe("the balance dial's words", () => {
  it("the dial is held on the page's config, and one way on the live set before 2026-12-25 and in a world of the game's companies", () => {
    expect([HELD, ONE_WAY, LIVE_BEFORE, GAME_RUN].map(balanceDialHeld)).toEqual([true, false, false, false]);
    expect(balanceDialHeld(applyLevers(HELD, { "token.emission.enabled": false }))).toBe(false);
    expect(balanceDialHeld(applyLevers(HELD, { "token.circular.rateStabilizer.enabled": false }))).toBe(false);
  });

  for (const [name, read, held, oneWay] of LINES)
    it(`${name}: as token.emission.dialOneWay has it`, () => {
      expect(read(HELD)).toContain(held);
      expect(read(HELD)).not.toContain(oneWay);
      expect(read(ONE_WAY)).toContain(oneWay);
      expect(read(ONE_WAY)).not.toContain(held);
    }, 60_000);
});

describe("the Economy screen's balance dial", () => {
  let g: TestGame;
  const savedGame = S.game;
  beforeAll(async () => {
    g = await TestGame.create(undefined, undefined, 2_513);
    g.join("Level Dial Freight", "oo", "DAL");
  }, 180_000);
  afterAll(() => void (S.game = savedGame));

  const text = (cfg: EconomyConfig): Promise<string> => {
    const was = g.w.cfg;
    g.w.cfg = cfg;
    S.game = g as never;
    return withMiniDom((root) => {
      draw(root, h(Economy, null));
      return root.textContent ?? "";
    }).finally(() => void (g.w.cfg = was));
  };

  it("reads as held on the world's config, and as moving with the dial one way", async () => {
    expect(await text(g.w.cfg)).toContain("NPC rates at 1.000× (held level: it doesn't move pay)");
    expect(await text(applyLevers(g.w.cfg, { "token.emission.dialOneWay": true }))).toContain("NPC rates at 1.000× (it moves toward sinks matching faucets)");
  });

  it("Supply names what the game holds while the fees or the allowance are on: the ledger's held(), the part that completes the cap", async () => {
    const row = `Held by the game${fd(g.w.ledger.held())} FD (the studio's part of fees paid in FD, never sold, and the haulers' pot)`;
    expect(g.w.cfg.token.fees.enabled).toBe(true);
    expect(await text(g.w.cfg)).toContain(row);
    expect(await text(applyLevers(g.w.cfg, { "token.fees.enabled": false }))).toContain(row);
    expect(await text(applyLevers(g.w.cfg, { "token.fees.enabled": false, "token.exchange.allowance.enabled": false }))).not.toContain("Held by the game");
    // The five parts the screen and the ledger name add up to the cap, to the cent.
    const l = g.w.ledger;
    expect(Math.round((l.supply() + l.reserve() + l.allocated() + l.burned() + l.held()) * 100)).toBe(Math.round(l.minted() * 100));
  });
});

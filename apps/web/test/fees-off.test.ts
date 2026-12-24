import "./seed.js";
import { Fragment, h, type ComponentChild } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { companyAccount, launchToken, type Company } from "@lanes/engine";
import { newWorld, TestGame } from "../src/game.js";
import { noteLot } from "../src/lotview.js";
import { feed, S } from "../src/state.js";
import { BackRow } from "../src/ui/Back.js";
import { FdSale, FeeFileLine, FileAuthority, PotLine } from "../src/ui/FdSale.js";
import { FeeCard } from "../src/ui/FeeCard.js";
import { closeFees, closeFeeSheet, FeeNotice, FeeSheet, feesPageOpen, MoneyFrom, openFees, openFeeSheet, watchFees } from "../src/ui/FeeNotice.js";
import { Dealer } from "../src/ui/panels/Dealer.js";
import { RackBody } from "../src/ui/Rack.js";
import { TopBar } from "../src/ui/TopBar.js";
import { all, draw, MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * With the fees off (token.fees and token.exchange.allowance), nothing of the fees is drawn on any main screen: no band,
 * no Fees page or card, no filing, no sale quote or pot, no lot bar or limit, and no feed line. Every screen is drawn with
 * a test world whose company has trucks, cash, a cash-out waiting and FD on the market, and fails on any element of the
 * fee screens (their classes, their section ids, their help lines).
 */

const OFF = applyLevers(GAME_RUN, { "token.fees.enabled": false, "token.exchange.allowance.enabled": false, "token.bridge.enabled": true });

/** The marks of the fee screens: a class of theirs, a section id, or a help line of theirs. */
function feeBits(root: MiniEl): string[] {
  const out: string[] = [];
  for (const e of all(root)) {
    const cls = (e.getAttribute("class") ?? "").split(" ").filter((k) => /^(fee|lot|sale|pot)/.test(k));
    const id = e.getAttribute("id") ?? "";
    const key = e.getAttribute("data-help") ?? "";
    if (cls.length) out.push(`class ${cls.join(" ")}`);
    if (/^fee-/.test(id)) out.push(`id ${id}`);
    if (/^(fees|sale|lot)\./.test(key)) out.push(`help ${key}`);
  }
  return out;
}

// The icons paint on a canvas: here one takes the paint and keeps none of it.
const ctx2d: unknown = new Proxy({}, { get: (_t, k) => (k === "measureText" ? () => ({ width: 0 }) : k === "getImageData" || k === "createImageData" ? () => ({ data: new Uint8ClampedArray(4), width: 1, height: 1 }) : () => undefined), set: () => true });
const proto = MiniEl.prototype as unknown as Record<string, unknown>;
proto.getContext = () => ctx2d;
proto.toDataURL ??= () => "data:,";
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));

let g: TestGame;
let c: Company;
const was = { game: S.game, tab: S.tab };

beforeAll(async () => {
  g = await TestGame.create(undefined, undefined, 6_161, OFF);
  c = g.join("Mesa Lantern Freight", "oo", "LAX")!;
  c.firstHandBidDay = 0;
  c.delivered = 1;
  launchToken(g.w);
  g.w.ledger.post(g.w.t, "faucet:test", companyAccount(c.id), 50_000, "test");
  c.withdrawals.push({ fd: 100, day: Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay) });
  S.game = g as never;
  const gl = globalThis as { localStorage?: unknown };
  if (!gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  for (const k of HTML_CLASSES) if (!(k in globalThis)) (globalThis as Record<string, unknown>)[k] = class {};
}, 180_000);
afterAll(() => {
  closeFees();
  closeFeeSheet();
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  S.game = was.game;
  S.tab = was.tab;
});

const underMore = (screen: ComponentChild): ComponentChild => h(Fragment, null, h(BackRow, { to: "More", onBack: () => undefined }), screen);

describe("the fees off: nothing of them on any main screen", () => {
  it("the top bar, the band and its sheet", async () => {
    await withMiniDom(async (root) => {
      draw(root, h(TopBar, null));
      await settle();
      expect(feeBits(root)).toEqual([]);
      for (const part of [FeeNotice, FeeCard, FeeSheet]) {
        openFeeSheet("stopped");
        draw(root, h(part, null));
        await settle();
        expect(root.childNodes.length, part.name).toBe(0);
        closeFeeSheet();
      }
      draw(root, h(MoneyFrom, { id: "fee-money" }));
      await settle();
      expect(root.childNodes.length, "MoneyFrom").toBe(0);
    });
  });

  for (const tab of ["fleet", "loads", "money"] as const) {
    it(`the ${tab} tab`, async () => {
      await withMiniDom(async (root) => {
        paperCanvas();
        S.game = g as never;
        S.tab = tab;
        draw(root, h(RackBody, null));
        await settle();
        expect(feeBits(root), tab).toEqual([]);
      });
    });
  }

  it("Money with the Fees page asked for: Money as before, never the page", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      S.tab = "fleet";
      openFees("file");
      expect(S.tab).toBe("money");
      draw(root, h(RackBody, null));
      await settle();
      expect(feeBits(root)).toEqual([]);
      expect(all(root).some((e) => (e.getAttribute("class") ?? "").includes("backrow") && e.textContent.includes("Fleet"))).toBe(false);
      closeFees();
      expect(feesPageOpen()).toBe(false);
    });
  });

  it("the FD sale block, filing and the pot", async () => {
    await withMiniDom(async (root) => {
      draw(root, h("div", null, h(FeeFileLine, { c }), h(FileAuthority, { c }), h(FdSale, { c }), h(PotLine, { c })));
      await settle();
      expect(feeBits(root)).toEqual([]);
      expect(root.textContent).not.toContain("authority");
    });
  });

  it("the Dealer, each floor", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      draw(root, underMore(h(Dealer, null)));
      await settle();
      const floors = all(root)
        .map((e) => e.getAttribute("data-help") ?? "")
        .filter((k) => k.startsWith("dealer.floor."));
      expect(floors.length).toBeGreaterThan(1);
      for (const f of floors) {
        press(all(root).find((e) => e.getAttribute("data-help") === f)!);
        await settle();
        expect(feeBits(root), f).toEqual([]);
      }
    });
  });

  it("the feed: a day of play adds no line of the fees or the lot", () => {
    const before = feed(g).ticker.length;
    const keys = () => feed(g).ticker.filter((l) => /^(fees:|lotfee:)/.test(l.key ?? ""));
    for (let i = 0; i < 24; i++) {
      g.stepHour();
      watchFees(g);
      noteLot(g);
    }
    expect(keys()).toEqual([]);
    expect(feed(g).ticker.length).toBeGreaterThanOrEqual(before);
  }, 120_000);
});

describe("the page's newWorld marks a private test world (World.test, which set_pro needs)", () => {
  it("only a test world, and only with Pro on", () => {
    const pro = applyLevers(GAME_RUN, { "token.pro.enabled": true });
    expect(newWorld(7, pro, "test").test).toBe(true);
    expect(newWorld(7, pro, "shared").test).toBeUndefined();
    expect(newWorld(7, applyLevers(GAME_RUN, { "token.pro.enabled": false }), "test").test).toBeUndefined();
  }, 120_000);
});

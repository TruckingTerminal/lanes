import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { applyLevers, type EconomyConfig } from "@lanes/config";
import { applyAction, companyAccount, EXCHANGE_ACCOUNT, launchToken, type Company, type World } from "@lanes/engine";
import { joinCompany, newWorld, TestGame } from "../src/game.js";
import { HELP_DESK } from "../src/help/desk.js";
import { HELP_OFFICE } from "../src/help/office.js";
import { HELP_SALE } from "../src/help/sale.js";
import { HELP_WORLD } from "../src/help/world.js";
import { S } from "../src/state.js";
import { Money } from "../src/ui/panels/Money.js";
import { FdSale, FileAuthority, PotLine } from "../src/ui/FdSale.js";
import { byKey, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, type MiniEl, press, settle } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The help-line guard for selling FD under the fees (part B, ui/FdSale.tsx): the Money tab with the fees on, and the sale
 * block in each state of the fees. None of these is a screen of its own: they sit inside Money's cards, so none has a way
 * back of its own (Money has none either).
 */

const ON = applyLevers(GAME_RUN, { "token.fees.enabled": true, "token.exchange.allowance.enabled": true, "token.circular.teamToReserve": true, "token.bridge.enabled": true });

const saved = { game: S.game };
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
afterEach(() => {
  S.game = saved.game;
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
});

/** A test world with the player's company at LAX and a stand-in game that applies the orders sent. */
function world(cfg: EconomyConfig = ON): { w: World; c: Company } {
  const w = newWorld(23, cfg, "test");
  const c = joinCompany(w, "test", "Mesa Lantern Freight", "LAX")!;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 20_000, `grant:${c.id}:test`);
  S.game = { kind: "test", w, player: c, carrier: c, broken: null, act: (a: never) => applyAction(w, c.id, a) } as never;
  return { w, c };
}
const allowanceOf = (w: World) => (w.allowance ??= { odo: {}, cleared: {}, period: { start: -1, miles: 0, rate: 0 }, totals: { grantedFd: 0, usedFd: 0, penaltyFd: 0, paidFd: 0 } });
/** Launched, filed after it, with dollars on the pool's buying side and `allow` FD of allowance. */
function filedWorld(allow: number): { w: World; c: Company } {
  const x = world();
  launchToken(x.w);
  x.w.ledger.post(x.w.t, "faucet:starting_grant", companyAccount(x.c.id), 20_000, `grant:${x.c.id}:after`);
  x.w.token.poolUsd = x.w.ledger.balance(EXCHANGE_ACCOUNT) * 0.01;
  expect(applyAction(x.w, x.c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
  allowanceOf(x.w).cleared[x.c.id] = allow;
  return x;
}
const typeIn = async (root: MiniEl, fd: number) => {
  const field = byKey(root, "sale.field");
  (field as unknown as { value: string }).value = String(fd);
  press(field, "input");
  await settle();
};

let money: TestGame | null = null;

const SCREENS: Screen[] = [
  {
    name: "Money tab with the fees on, before launch: the line and door to filing, the haulers' pot",
    show: async (root) => {
      if (!money) {
        money = await TestGame.create(undefined, undefined, 5_353, ON);
        money.join("Mesa Lantern Freight", "oo", "LAX");
      }
      const gl = globalThis as { localStorage?: unknown };
      if (!gl.localStorage) {
        const m = new Map<string, string>();
        gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
      }
      S.game = money as never;
      // The page asks `x instanceof HTMLElement` and its like: here no element is one.
      for (const k of HTML_CLASSES) if (!(k in gl)) (gl as Record<string, unknown>)[k] = class {};
      draw(root, h(Money, null));
      await settle();
      expect(byKey(root, "sale.fileDoor")).toBeTruthy();
      expect(byKey(root, "sale.file")).toBeFalsy();
      expect(byKey(root, "sale.potFold")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "The FD sale block before filing, with allowance waiting and a cash-out held",
    show: async (root) => {
      const { w, c } = world();
      launchToken(w);
      w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 5_000, `grant:${c.id}:after`);
      allowanceOf(w).held = { [c.id]: 250 };
      c.withdrawals.push({ fd: 120, day: Math.floor(w.t / w.cfg.time.gameMinutesPerDay) });
      draw(root, h(FdSale, { c }));
      await settle();
      press(byKey(root, "sale.sellUnfiled"));
      await settle();
      expect(byKey(root, "sale.howFold")).toBeTruthy();
      expect(byKey(root, "money.cancelWithdraw")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "The FD sale block after the launch ended a filing paid in FD",
    show: async (root) => {
      const { w, c } = world();
      expect(applyAction(w, c.id, { type: "pay_fee", in: "fd", file: true })).toEqual({ ok: true });
      w.t += w.cfg.time.gameMinutesPerDay;
      launchToken(w);
      draw(root, h("div", null, h(FdSale, { c }), h(FileAuthority, { c })));
      await settle();
      expect(byKey(root, "sale.fileDoor")).toBeTruthy();
      expect(byKey(root, "sale.file")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Filing authority: the question before it is filed",
    show: async (root) => {
      const { c } = world();
      draw(root, h(FileAuthority, { c }));
      await settle();
      press(byKey(root, "sale.file"));
      await settle();
      expect(byKey(root, "twotap.go")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Filing authority, in FD or in dollars",
    show: async (root) => {
      const { c } = world(applyLevers(ON, { "token.fees.payIn": "either" }));
      draw(root, h(FileAuthority, { c }));
      await settle();
      expect(byKey(root, "sale.fileUsd")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "The FD sale block, filed: a sale beyond the allowance and the press that fits it",
    show: async (root) => {
      const { c } = filedWorld(300);
      draw(root, h(FdSale, { c }));
      await settle();
      await typeIn(root, 900);
      expect(byKey(root, "sale.fit")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "The FD sale block, stopped: the sale shut and the cash-outs held",
    show: async (root) => {
      const { w, c } = filedWorld(300);
      w.fees!.co[c.id]!.dueUsd = w.cfg.token.fees.weekUsd;
      c.withdrawals.push({ fd: 120, day: Math.floor(w.t / w.cfg.time.gameMinutesPerDay) });
      draw(root, h(FdSale, { c }));
      await settle();
      expect(byKey(root, "money.sellFd").getAttribute("data-help-shut")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "The haulers' pot, opened",
    show: async (root) => {
      const { w, c } = filedWorld(0);
      allowanceOf(w).period = { start: 0, miles: 0, rate: 0.03 };
      draw(root, h(PotLine, { c }));
      await settle();
      const s = all(root).find((e) => e.localName === "summary")!;
      press(s);
      await settle();
    },
    back: null,
  },
];

describe("help lines: selling FD under the fees", () => guardScreens(SCREENS, []));

/** The files of this part, under src/. */
const FILES = ["ui/FdSale.tsx"];
const here = dirname(fileURLToPath(import.meta.url));

/** Each opening tag of a pressable control in a source file, whole (help-lines-desk.test.ts reads them the same way). */
function pressableTags(src: string): string[] {
  const out: string[] = [];
  const at = /<(Btn|button|summary|input|select|textarea)\b/g;
  for (let m = at.exec(src); m; m = at.exec(src)) {
    let depth = 0;
    let i = m.index + m[0].length;
    for (; i < src.length; i++) {
      const ch = src[i];
      if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0 && src[i - 1] !== "=") break;
    }
    out.push(src.slice(m.index, i + 1));
  }
  return out;
}

describe("help lines: every control written in this part's files names its line", () => {
  for (const f of FILES) {
    it(f, () => {
      const src = readFileSync(join(here, "..", "src", f), "utf8");
      expect(pressableTags(src).length).toBeGreaterThan(3);
      expect(pressableTags(src).filter((t) => !/\bhelp(Attrs)?\b/.test(t))).toEqual([]);
    });
  }
  it("no key here is also a key of another screen's lines", () => {
    const others = new Set([...Object.keys(HELP_DESK), ...Object.keys(HELP_OFFICE), ...Object.keys(HELP_WORLD)]);
    expect(Object.keys(HELP_SALE).filter((k) => others.has(k))).toEqual([]);
  });
});

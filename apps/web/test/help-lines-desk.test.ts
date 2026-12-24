import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import type { Company, Truck } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { HELP_DESK } from "../src/help/desk.js";
import { HELP_OFFICE } from "../src/help/office.js";
import { HELP_WORLD } from "../src/help/world.js";
import { S } from "../src/state.js";
import { LimitsSheet, openLimitsSheet } from "../src/ui/LimitsUI.js";
import { Loads } from "../src/ui/panels/Board.js";
import { ContractsCard } from "../src/ui/panels/Contracts.js";
import { DispatcherCard } from "../src/ui/panels/Dispatcher.js";
import { Fleet } from "../src/ui/panels/Fleet.js";
import { LoadsTable } from "../src/ui/panels/Loads.js";
import { Money } from "../src/ui/panels/Money.js";
import { DayPlan } from "../src/ui/panels/Plan.js";
import { DeliveredCard } from "../src/ui/panels/Rolling.js";
import { YardCard } from "../src/ui/panels/Yard.js";
import { openReserveSheet, ReserveSheet } from "../src/ui/ReserveCard.js";
import { ConfirmRow } from "../src/ui/SitsUI.js";
import { WaysOutCard } from "../src/ui/WaysOut.js";
import { byKey, checkNote, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, type MiniEl, press, settle } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The help-line guard for the Truck, Loads and Money screens and their sheets (helpguard.ts). A screen stands in TODO by name until
 * every control on it has its line and the screen has its way back; then it moves to SCREENS with a way to render it,
 * and from then on a new control on it with no line fails this test.
 *
 * Each screen is drawn with a test world: one company with one idle truck at LAX. The screens a new company doesn't see
 * yet (a call, an offer, a tender, a closed month, an invoice) are held by the source scan below: every control written
 * in these files names its line.
 */

let world: { g: TestGame; c: Company; t: Truck } | null = null;
async function game(): Promise<{ g: TestGame; c: Company; t: Truck }> {
  if (!world) {
    const g = await TestGame.create(undefined, undefined, 5_353, GAME_RUN);
    const c = g.join("Mesa Lantern Freight", "oo", "LAX")!;
    world = { g, c, t: g.w.trucksByCompany.get(c.id)![0]! };
  }
  const gl = globalThis as { localStorage?: unknown };
  if (!("localStorage" in gl) || !gl.localStorage) {
    const m = new Map<string, string>();
    gl.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = world.g as never;
  // The page asks `x instanceof HTMLElement` and its like: here no element is one.
  for (const k of HTML_CLASSES) if (!(k in gl)) (gl as Record<string, unknown>)[k] = class {};
  return world;
}
const HTML_CLASSES = ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"];
const hadHtml = new Set(HTML_CLASSES.filter((k) => k in globalThis));
afterEach(() => {
  for (const k of HTML_CLASSES) if (!hadHtml.has(k)) delete (globalThis as Record<string, unknown>)[k];
  Object.assign(S, { game: null, openLoad: null, delivered: null, limitsSheet: null, tapConfirm: null, confirm: null });
  S.paidQueue = [];
  openReserveSheet(null);
});

/** Draws a part of the page with the test world in place. */
const shows =
  (part: unknown, props: (x: { c: Company; t: Truck }) => Record<string, unknown> = () => ({})) =>
  async (root: MiniEl): Promise<void> => {
    const x = await game();
    draw(root, h(part as never, props(x)));
  };

const SCREENS: Screen[] = [
  { name: "Truck tab (Your fleet) and its folds", show: shows(Fleet), back: null, note: ["fleet", "desk"] },
  { name: "The yard card", show: shows(YardCard), back: null },
  { name: "Your dispatcher card and its rules", show: shows(DispatcherCard), back: null, note: "desk" },
  { name: "The next three days (day plan)", show: shows(DayPlan, ({ t }) => ({ trucks: [t] })), back: null, note: "plan" },
  { name: "Contracts card", show: shows(ContractsCard, ({ c }) => ({ c })), back: null },
  { name: "Ways out", show: shows(WaysOutCard, ({ t }) => ({ t })), back: null },
  {
    name: "Two-tap confirm rows",
    show: (root) => draw(root, h(ConfirmRow, { ask: "Send it?", go: "Send", onGo: () => undefined, onCancel: () => undefined })),
    back: null,
  },
  { name: "Loads tab (board, filters, results, bids out)", show: shows(Loads), back: null, note: "loads" },
  {
    name: "The load sheet and its bid rail",
    show: async (root) => {
      await shows(Loads)(root);
      await settle();
      const card = all(root).find((e) => e.getAttribute("data-help") === "board.card");
      expect(card, "a load on the board").toBeTruthy();
      press(card!);
      await settle();
      expect(S.openLoad).not.toBeNull();
      expect(byKey(root, "sheet.book")).toBeTruthy();
    },
    back: "back",
    note: "load",
  },
  {
    name: "The load table",
    show: async (root) => {
      await shows(LoadsTable)(root);
      await settle();
      const row = all(root).find((e) => e.getAttribute("data-help") === "table.row");
      expect(row, "a row in the table").toBeTruthy();
      press(row!);
      await settle();
      expect(byKey(root, "table.bid")).toBeTruthy();
    },
    back: null,
    note: "loads",
  },
  { name: "Money tab and its folds", show: shows(Money), back: null, note: "money" },
  {
    name: "The Reserve sheet",
    show: async (root) => {
      const { g } = await game();
      const cfg = g.w.cfg;
      g.w.cfg = { ...cfg, cashReserve: { ...cfg.cashReserve, enabled: true } };
      try {
        openReserveSheet("deposit");
        draw(root, h(ReserveSheet, null));
        await settle();
        expect(byKey(root, "reserve.depositGo")).toBeTruthy();
      } finally {
        g.w.cfg = cfg;
      }
    },
    back: "close",
    note: "reserve",
  },
  {
    name: "The pay card (delivered)",
    show: async (root) => {
      const { t } = await game();
      const line = { load: 2_000, settlement: 0, fuel: 400, tolls: 20, driver: 0, upkeep: 60, lessor: 0, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: 1_520 };
      S.delivered = { from: "Fresno", to: "Reno", lateH: 0, line, paid: "Paid on delivery.", hiredDriver: null, truckId: t.id, key: "guard" };
      draw(root, h(DeliveredCard, null));
      await settle();
      expect(byKey(root, "pay.ok")).toBeTruthy();
    },
    back: "close",
    note: null,
  },
  {
    // Page batch P85b, item 3: the summary that stands in for four pay cards or more has the pay card's Close.
    name: "The pay summary (four cards or more)",
    show: async (root) => {
      const { t } = await game();
      const line = { load: 2_000, settlement: 0, fuel: 400, tolls: 20, driver: 0, upkeep: 60, lessor: 0, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: 1_520 };
      const card = (key: string) => ({ from: "Fresno", to: "Reno", lateH: 0, line, paid: "Paid on delivery.", hiredDriver: null, truckId: t.id, key });
      S.delivered = card("a");
      S.paidQueue = [card("b"), card("c"), card("d")];
      S.payEach = false;
      draw(root, h(DeliveredCard, null));
      await settle();
      expect(byKey(root, "pay.each")).toBeTruthy();
    },
    back: "close",
    note: null,
  },
  {
    name: "Let the dispatcher bid (limits sheet)",
    show: async (root) => {
      const { g } = await game();
      const cfg = g.w.cfg;
      g.w.cfg = { ...cfg, dispatcher: { ...cfg.dispatcher, limits: { ...cfg.dispatcher.limits, enabled: true } } };
      // The sheet is drawn over the page (a portal to the body): here the body is the root.
      const doc = document as unknown as { body: MiniEl };
      const body = doc.body;
      doc.body = root;
      try {
        openLimitsSheet();
        draw(root, h(LimitsSheet, null));
        await settle();
        expect(byKey(root, "limits.go")).toBeTruthy();
        // Julia's note on it, while the sheet stands in the root (its portal goes to the body).
        await checkNote(root, "limits");
      } finally {
        doc.body = body;
        g.w.cfg = cfg;
      }
    },
    back: "close",
    // Checked inside its show, where the sheet's portal reaches the root.
    note: null,
  },
];

const TODO: string[] = [];

describe("help lines: the Truck, Loads and Money screens and their sheets", () => guardScreens(SCREENS, TODO));

/** The files of this part, under src/. */
const FILES = [
  "ui/panels/Fleet.tsx",
  "ui/panels/Board.tsx",
  "ui/panels/Dispatcher.tsx",
  "ui/panels/Money.tsx",
  "ui/panels/Yard.tsx",
  "ui/panels/Loads.tsx",
  "ui/panels/Rolling.tsx",
  "ui/panels/Contracts.tsx",
  "ui/panels/Plan.tsx",
  "ui/panels/CashNow.tsx",
  "ui/LimitsUI.tsx",
  "ui/SitsUI.tsx",
  "ui/ReserveCard.tsx",
  "ui/YourCall.tsx",
  "ui/OrderOffers.tsx",
  "ui/NoTrucks.tsx",
  "ui/MonthReport.tsx",
  "ui/NearGoals.tsx",
  "ui/WaysOut.tsx",
  "ui/BidRail.tsx",
  "logic.tsx",
];
const here = dirname(fileURLToPath(import.meta.url));

/** Each opening tag of a pressable control in a source file, whole (its attributes may hold braces and arrows). */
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
      expect(pressableTags(src).filter((t) => !/\bhelp(Attrs)?\b/.test(t))).toEqual([]);
    });
  }
  it("reads a tag whole, past an arrow and braces", () => {
    expect(pressableTags(`<Btn onClick={() => go({ a: 1 })} help="x">Go</Btn><button type="button">`)).toEqual([`<Btn onClick={() => go({ a: 1 })} help="x">`, `<button type="button">`]);
  });
  it("no key here is also a key of the office's or the world's lines", () => {
    const others = new Set([...Object.keys(HELP_OFFICE), ...Object.keys(HELP_WORLD)]);
    expect(Object.keys(HELP_DESK).filter((k) => others.has(k))).toEqual([]);
  });
});

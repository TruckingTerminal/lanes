import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { HELP_DESK } from "../src/help/desk.js";
import { HELP_FEES } from "../src/help/fees.js";
import { HELP_OFFICE } from "../src/help/office.js";
import { HELP_WORLD } from "../src/help/world.js";
import { S } from "../src/state.js";
import { closeFees, closeFeeSheet, FeeNotice, FeeSheet, openFees, openFeeSheet } from "../src/ui/FeeNotice.js";
import { FeeCard } from "../src/ui/FeeCard.js";
import { FeesPage } from "../src/ui/panels/Fees.js";
import { at, feesConfig, feesWorld, type FeesWorld, type HandState } from "./fees-a-world.js";
import { guardScreens, type Screen } from "./helpguard.js";
import { draw, type MiniEl, settle } from "./minidom.js";

/**
 * The help-line guard for the fee screens of part A (helpguard.ts): the notice in each state it draws, its sheet, the
 * card on Money and the Fees page in the states that change its controls. Each is drawn with a test world with the fees
 * on (fees-a-world.ts), its fee account put in the state by hand.
 */

let world: FeesWorld | null = null;
const game = (): FeesWorld => (world ??= feesWorld(feesConfig(true)));
beforeAll(() => void game(), 300_000);
afterEach(() => {
  closeFeeSheet();
  closeFees();
});

const inState =
  (s: HandState, part: unknown, before?: () => void) =>
  async (root: MiniEl): Promise<void> => {
    const x = game();
    S.game = x.g as never;
    at(x, s);
    before?.();
    draw(root, h(part as never, null));
    await settle();
  };

const SCREENS: Screen[] = [
  ...(["coming", "dueSoon", "stopped", "closed"] as const).map((s) => ({ name: `The fee notice: ${s}`, show: inState(s, FeeNotice), back: null })),
  { name: "The fee sheet: stopped, with where the money can come from", show: inState("stopped", FeeSheet, () => openFeeSheet("stopped")), back: "close", note: "fees.sheet" },
  { name: "The fee sheet: being liquidated", show: inState("winding", FeeSheet, () => openFeeSheet("closed")), back: "close", note: "fees.sheet" },
  { name: "The fee sheet: closed", show: inState("closed", FeeSheet, () => openFeeSheet("closed")), back: "close", note: "fees.sheet" },
  { name: "The Fees card on Money", show: inState("calm", FeeCard), back: null },
  ...(["calm", "coming", "stopped", "winding", "closed"] as const).map((s) => ({
    name: `The Fees page: ${s}`,
    show: inState(s, FeesPage, () => {
      S.tab = "fleet";
      openFees();
    }),
    back: "back" as const,
    note: "fees" as const,
  })),
];

describe("help lines: the fee notice, its sheet, the Fees card and the Fees page", () => guardScreens(SCREENS, []));

/** The files of this part, under src/. */
const FILES = ["ui/FeeNotice.tsx", "ui/FeeCard.tsx", "ui/panels/Fees.tsx"];
const here = dirname(fileURLToPath(import.meta.url));

describe("help lines: every control written in this part's files names its line", () => {
  for (const f of FILES) {
    it(f, () => {
      const src = readFileSync(join(here, "..", "src", f), "utf8");
      const tags: string[] = [];
      const open = /<(Btn|button|summary|input|select|textarea)\b/g;
      for (let m = open.exec(src); m; m = open.exec(src)) {
        let depth = 0;
        let i = m.index + m[0].length;
        for (; i < src.length; i++) {
          const ch = src[i];
          if (ch === "{") depth++;
          else if (ch === "}") depth--;
          else if (ch === ">" && depth === 0 && src[i - 1] !== "=") break;
        }
        tags.push(src.slice(m.index, i + 1));
      }
      expect(tags.length).toBeGreaterThan(0);
      expect(tags.filter((t) => !/\bhelp(Attrs)?\b/.test(t))).toEqual([]);
    });
  }
  it("no key here is also a key of another screen's lines", () => {
    const others = new Set([...Object.keys(HELP_DESK), ...Object.keys(HELP_OFFICE), ...Object.keys(HELP_WORLD)]);
    expect(Object.keys(HELP_FEES).filter((k) => others.has(k))).toEqual([]);
  });
});

import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HELP, helpLine } from "../src/helplines.js";
import { HELP_PRO } from "../src/help/pro.js";
import { S } from "../src/state.js";
import { ConfirmSheet } from "../src/ui/Confirm.js";
import { LockedRow } from "../src/ui/pro/LockedRow.js";
import { ProFold } from "../src/ui/pro/ProFold.js";
import { RackBody } from "../src/ui/Rack.js";
import { menuRows, TopBar } from "../src/ui/TopBar.js";
import { openPro } from "../src/ui/pro/route.js";
import { at, browserBits, proWorld, putAway, stand, type FeesWorld, type ProStand } from "./pro-world.js";
import { byKey, guardScreens, type Screen } from "./helpguard.js";
import { all, draw, MiniEl, paperCanvas, press, settle } from "./minidom.js";

/**
 * The help-line guard for LANES Pro (helpguard.ts): its doors in the menu and on More, the Pro page in each state with its
 * question before a week is paid for, and the fold and the locked row later screens use.
 */
let x: FeesWorld;
const was = { game: S.game, tab: S.tab };
beforeAll(() => {
  browserBits();
  x = proWorld(6_464);
  x.c.firstHandBidDay = 0;
}, 240_000);
afterAll(() => {
  putAway();
  Object.assign(S, was);
});

const page = (s: ProStand, then?: (root: MiniEl) => void, due = false) => async (root: MiniEl) => {
  putAway();
  paperCanvas();
  S.game = x.g as never;
  at(x, due ? "stopped" : "calm");
  stand(x, s);
  (document as unknown as { body: MiniEl }).body = root;
  S.tab = "more";
  openPro();
  draw(root, h("div", null, h(RackBody, null), h(ConfirmSheet, null)));
  await settle();
  then?.(root);
  await settle();
};

const SCREENS: Screen[] = [
  { name: "The Pro page, on the included week", show: page("trial"), back: "back", note: "pro" },
  { name: "The Pro page, a week paid for", show: page("paid"), back: "back", note: "pro" },
  { name: "The Pro page, lapsed", show: page("lapsed"), back: "back", note: "pro" },
  { name: "The Pro page, switched on by hand", show: page("handOn"), back: "back", note: "pro" },
  {
    name: "The Pro page, its button shut while a fee is due",
    show: page("lapsed", (root) => expect(byKey(root, "pro.pay").getAttribute("data-help-shut")).toBeTruthy(), true),
    back: "back",
    note: "pro",
  },
  {
    name: "The Pro page, the question before a week is paid for",
    show: async (root) => {
      await page("lapsed", (r) => press(byKey(r, "pro.pay")))(root);
      expect(byKey(root, "confirm.go")).toBeTruthy();
      expect(byKey(root, "confirm.cancel")).toBeTruthy();
    },
    back: "back",
    note: null,
  },
  {
    name: "LANES Pro's doors, in the menu and on More",
    show: async (root) => {
      await page("trial")(root);
      S.tab = "more";
      draw(root, h("div", null, h(TopBar, null), h(RackBody, null)));
      await settle();
      expect(all(root).filter((e) => e.getAttribute("data-help") === "pro.door").length).toBe(2);
    },
    back: null,
  },
  {
    name: "A Pro fold and a locked row",
    show: async (root) => {
      await page("trial")(root);
      draw(root, h("div", null, h(ProFold, { k: "bids", title: "Your bids, round by round", locked: "", body: () => null }), h(LockedRow, { k: "months", line: "Older months are in Pro." })));
      await settle();
      expect([byKey(root, "pro.fold"), byKey(root, "pro.see")].every(Boolean)).toBe(true);
    },
    back: null,
  },
];

describe("help lines: LANES Pro", () => guardScreens(SCREENS, []));

describe("help lines: every control written in Pro's files names its line", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const f of ["ProPage.tsx", "LockedRow.tsx", "ProFold.tsx"]) {
    it(f, () => {
      const src = readFileSync(join(here, "..", "src", "ui", "pro", f), "utf8");
      const tags = [...src.matchAll(/<(?:Btn|Switch|button|summary|input|select|textarea)\b(?:[^>{]|\{(?:[^{}]|\{[^{}]*\})*\})*>/g)].map((m) => m[0]);
      expect(tags.length).toBeGreaterThan(0);
      expect(tags.filter((t) => !/\bhelp\b/.test(t))).toEqual([]);
    });
  }
  it("the lines are in the registry, and the menu's row sits before the report form with its own mark", () => {
    for (const k of Object.keys(HELP_PRO)) {
      expect(k in HELP, k).toBe(true);
      expect(helpLine(k, "1,250.55")!.length, k).toBeLessThanOrEqual(140);
    }
    const rows = (pro: boolean) => menuRows({ fs: false, fsOn: false, backToLive: true, pro }).map((r) => r.label);
    expect(rows(true)).toEqual(["Title screen", "School", "Wiki", "LANES Pro", "Report a bug or an idea", "Back to the live world"]);
    expect(rows(false)).toEqual(["Title screen", "School", "Wiki", "Report a bug or an idea", "Back to the live world"]);
  });
});

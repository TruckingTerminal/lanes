import "./seed.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { HELP, HELP_MAX, helpLine, isHelpKey } from "../src/helplines.js";
import { placeTip } from "../src/helptip.js";
import { S, type TitleMenu } from "../src/state.js";
import { App } from "../src/ui/App.js";
import { BackRow } from "../src/ui/Back.js";
import { Menu } from "../src/ui/TopBar.js";
import { ReportCard } from "../src/ui/Walkthrough.js";
import { backs, byKey, faults, guardScreens, PRESSABLE, type Screen } from "./helpguard.js";
import { all, draw, MiniEl, press, settle, withMiniDom } from "./minidom.js";

/**
 * The guard: every pressable control on a finished screen carries a help line (helplines.ts), and every finished screen
 * that was gone into has its way back (ui/Back.tsx). Each screen is rendered whole (minidom.ts; the shared parts are in
 * helpguard.ts). Here: the registry, the title, the menu under the three bars, the report form and the bubble's place.
 * The other screens stand in help-lines-desk, -office and -world.test.ts.
 */

type Fake = Record<string, unknown>;
const fakeTest = (name: string): Fake => ({ kind: "test", player: { name }, w: { t: 3 * 1440 + 9 * 60 } });
const saved = { screen: S.screen, game: S.game, test: S.test, live: S.live, owner: S.platform.owner, reporting: S.reporting, savedTest: S.savedTest };
afterEach(() => {
  Object.assign(S, { screen: saved.screen, game: saved.game, test: saved.test, live: saved.live, reporting: saved.reporting, savedTest: saved.savedTest });
  S.platform.owner = saved.owner;
});

const title = (menu: TitleMenu): void => void (S.screen = { kind: "title", menu });

const SCREENS: Screen[] = [
  ...(["connecting", "signin", "unreachable", "notopen", "starting"] as const).map((k) => ({
    name: `Title: ${k}`,
    show: (root: MiniEl) => {
      title({ kind: k });
      draw(root, h(App, null));
    },
    back: null,
  })),
  {
    name: "Title: update in progress (shut, says why)",
    show: (root) => {
      title({ kind: "update", theirs: "0.0.1" });
      draw(root, h(App, null));
      const main = all(root).find((e) => e.getAttribute("data-help") === "title.update")!;
      expect(main.getAttribute("data-help-shut")).toContain("0.0.1");
    },
    back: null,
  },
  {
    name: "Title: open the live world (the owner, with the test world's door)",
    show: (root) => {
      S.platform.owner = true;
      title({ kind: "openworld" });
      draw(root, h(App, null));
      expect(byKey(root, "title.testWorld")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Title: enter the live world",
    show: (root) => {
      title({ kind: "ready" });
      draw(root, h(App, null));
    },
    back: null,
    note: "title",
  },
  {
    name: "Title: a new test world",
    show: (root) => {
      Object.assign(S, { test: null, savedTest: null, game: null });
      title({ kind: "test" });
      draw(root, h(App, null));
      expect(byKey(root, "title.newTest")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Title from the game: Continue, a new test world, Back into the game",
    show: (root) => {
      const t = fakeTest("Mesa Lantern Freight");
      Object.assign(S, { test: t, game: t });
      title({ kind: "test" });
      draw(root, h(App, null));
      expect(backs(root)[0]!.getAttribute("data-help-arg")).toBe("Mesa Lantern Freight");
    },
    back: "back",
    note: "title",
  },
  {
    name: "Title: This replaces … ? (Replace it, Keep it, Close)",
    show: async (root) => {
      const t = fakeTest("Mesa Lantern Freight");
      Object.assign(S, { test: t, game: t });
      title({ kind: "test" });
      draw(root, h(App, null));
      press(byKey(root, "title.newTestAsk"));
      await settle();
      expect(byKey(root, "title.replace").getAttribute("data-help-arg")).toBe("Mesa Lantern Freight");
      // Close puts the question away, as Keep it does.
      press(backs(root)[0]!);
      await settle();
      expect(byKey(root, "title.replace")).toBeUndefined();
      press(byKey(root, "title.newTestAsk"));
      await settle();
    },
    back: "close",
    note: "title",
  },
  {
    name: "The menu under the three bars, shut and open",
    show: (root) => {
      const t = fakeTest("Mesa Lantern Freight");
      Object.assign(S, { test: t, game: t, live: {} });
      draw(root, h(Menu, null));
      expect(byKey(root, "menu.open")).toBeTruthy();
      expect(byKey(root, "menu.live")).toBeTruthy();
      expect(byKey(root, "menu.motion.still")).toBeTruthy();
    },
    back: null,
  },
  {
    name: "Report a bug or an idea",
    show: (root) => {
      Object.assign(S, { game: fakeTest("Mesa Lantern Freight"), reporting: true });
      draw(root, h(ReportCard, null));
      expect(byKey(root, "report.sendTest")).toBeTruthy();
    },
    back: "close",
    note: null,
  },
  {
    name: "A screen under More: its Back",
    show: (root) => draw(root, h(BackRow, { to: "More", onBack: () => undefined })),
    back: "back",
    note: null,
  },
];

/**
 * Not finished yet: every other screen, sheet, pane and overlay (the inventory in the hand-back). A builder who finishes
 * one gives it a renderer in SCREENS and takes its name out of here.
 */

describe("help lines: the registry", () => {
  it("every line says something, within the limit, its word put in", () => {
    const word = "Mesa Lantern Freight Co";
    for (const k of Object.keys(HELP)) {
      const line = helpLine(k, word)!;
      expect(line.length, k).toBeGreaterThan(10);
      expect(line.length, `${k}: ${line}`).toBeLessThanOrEqual(HELP_MAX);
      expect(line, k).not.toMatch(/\s{2}|\s$|^\s/);
    }
  });

  it("every key the page names in its source has a line", () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const dir = join(here, "..", "src");
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f)) files.push(p);
      }
    };
    walk(dir);
    const named = new Set<string>();
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      for (const m of s.matchAll(/\b(?:help|helpKey)=\{?"([a-zA-Z.]+)"/g)) named.add(m[1]!);
      for (const m of s.matchAll(/\bhelp\("([a-zA-Z.]+)"/g)) named.add(m[1]!);
    }
    expect(named.size).toBeGreaterThan(5);
    for (const k of named) expect(isHelpKey(k), k).toBe(true);
  });
});

describe("help lines: the finished screens", () => {
  guardScreens(SCREENS, []);

  it("the guard fails for a control with no line, and for a key with no line", async () => {
    await withMiniDom((root) => {
      draw(root, h("div", null, h("button", { type: "button" }, "Go"), h("summary", null, "More"), h("a", { href: "#x" }, "x"), h("input", { "data-help": "no.such.line" })));
      const f = faults(root);
      expect(f.filter((x) => x.includes("has no help line")).length).toBe(3);
      expect(f.some((x) => x.includes('"no.such.line", which has no line'))).toBe(true);
    });
  });
});

describe("the help bubble's place", () => {
  it("above when there is room, inside a 320 px screen, beside the control on touch when above is full, never off screen", () => {
    const vw = 320;
    const vh = 568;
    const w = 280;
    const hgt = 60;
    const low = placeTip({ left: 250, top: 400, right: 310, bottom: 444 }, w, hgt, vw, vh, false);
    expect(low.side).toBe("above");
    expect(low.left).toBeGreaterThanOrEqual(8);
    expect(low.left + w).toBeLessThanOrEqual(vw - 8);
    expect(low.top + hgt).toBeLessThanOrEqual(400);
    const top = placeTip({ left: 8, top: 8, right: 60, bottom: 52 }, w, hgt, vw, vh, false);
    expect(top.side).toBe("below");
    expect(top.top).toBeGreaterThanOrEqual(52);
    const touch = placeTip({ left: 8, top: 8, right: 80, bottom: 52 }, 200, hgt, vw, vh, true);
    expect(touch.side).toBe("beside");
    expect(touch.left).toBeGreaterThanOrEqual(80);
    expect(touch.left + 200).toBeLessThanOrEqual(vw - 8);
  });
});

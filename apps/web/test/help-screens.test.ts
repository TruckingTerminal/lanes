import "./seed.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { helpTopics } from "../src/helptopics.js";
import { isScreenKey, NEW_HERE, NOTE_MAX, noteText, SCREEN_NOTES, TAB_NOTE, type ScreenKey, type ScreenNote } from "../src/help/screens.js";
import { S } from "../src/state.js";
import { TAB_IDS } from "../src/tabs.js";
import { BackRow, escTop } from "../src/ui/Back.js";
import { NoteHead, noteOnTop } from "../src/ui/HelpDoor.js";
import { helpQ, noteCards } from "./helpguard.js";
import { draw, type MiniEl, paperCanvas, press, settle, withMiniDom } from "./minidom.js";

/**
 * The guard for Julia's word on each screen (help/screens.ts, ui/HelpDoor.tsx): every note within the limit and in three
 * parts, no sentence said twice, every guide page it names there, every note drawn by some screen, and Esc closing the
 * note before the screen under it. The round trip on each finished screen (the "?" stands, opens, closes) runs with the
 * help-line guard (helpguard.ts checkNote), from the screens it lists with their `note`.
 */

const here = dirname(fileURLToPath(import.meta.url));
const NOTES = Object.entries(SCREEN_NOTES) as [ScreenKey, ScreenNote][];
/** A note's sentences, its three parts (not "New here?"), as they're written. */
const sentences = (n: ScreenNote): string[] => [n.what, n.does, n.first].flatMap((p) => p.split(/(?<=[.!?])\s+/)).map((x) => x.trim());

afterEach(() => {
  S.note = null;
});

describe("Julia's notes: the registry", () => {
  it("each note has its three parts, its name, and fits the limit with New here? put in", () => {
    for (const [k, n] of NOTES) {
      for (const part of [n.name, n.what, n.does, n.first]) {
        expect(part.length, k).toBeGreaterThan(3);
        expect(part, k).not.toMatch(/\s{2}|\s$|^\s/);
      }
      for (const part of [n.what, n.does, n.first]) expect(part, `${k}: ${part}`).toMatch(/[.!?]$/);
      expect(noteText(n).length, `${k} runs ${noteText(n).length}`).toBeLessThanOrEqual(NOTE_MAX);
      expect(noteText(n)).toContain(`${NEW_HERE} ${n.first}`);
    }
  });

  it("no two notes share a sentence", () => {
    const seen = new Map<string, ScreenKey>();
    const twice: string[] = [];
    for (const [k, n] of NOTES) {
      for (const s of new Set(sentences(n))) {
        const was = seen.get(s);
        if (was !== undefined && was !== k) twice.push(`${was} and ${k}: "${s}"`);
        seen.set(s, k);
      }
    }
    expect(twice).toEqual([]);
  });

  it("she talks to you, never says simply or just, and leaves out the dashes", () => {
    for (const [k, n] of NOTES) {
      const t = noteText(n);
      expect(t, k).toMatch(/\byou(r|'re|'ll|'d)?\b/i);
      expect(t, k).not.toMatch(/\b(simply|just)\b/i);
      expect(t, k).not.toContain("—");
    }
  });

  it("every guide page a note names is in the guide", () => {
    const pages = new Set(guidePages(GAME_CONFIG).map((p) => p.id));
    const topics = new Set(helpTopics(GAME_CONFIG).map((t) => `topic:${t.id}`));
    for (const [k, n] of NOTES) if (n.guide) expect(n.guide.startsWith("topic:") ? topics.has(n.guide) : pages.has(n.guide), `${k}: ${n.guide}`).toBe(true);
    // Help's own note leads nowhere further: it is the guide.
    expect(SCREEN_NOTES.guide).not.toHaveProperty("guide");
  });

  it("every tab has a note, and the figures in the safety notes are the config's", () => {
    for (const tab of TAB_IDS) expect(isScreenKey(TAB_NOTE[tab]), tab).toBe(true);
    const ins = GAME_CONFIG.insurance.rating;
    expect(SCREEN_NOTES["company.safety"].does).toContain(`${ins.conditional}× at Conditional`);
    expect(SCREEN_NOTES["company.safety"].does).toContain(`${ins.unsatisfactory}× at Unsatisfactory`);
    expect(SCREEN_NOTES["company.safety"].what).toContain(`${GAME_CONFIG.safety.review.newEntrantDay} days`);
    expect(SCREEN_NOTES["company.policy"].does).toContain(`${GAME_CONFIG.hos.drivingHoursPerDay} hours of driving a day`);
  });
});

/** The page's source files, under src/, and the guard's test files. */
function files(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...files(p, ext));
    else if (ext.test(f)) out.push(p);
  }
  return out;
}

/** Notes drawn on screens the guard can't reach from a fresh world, and the file that draws each. */
const DRAWN_IN: Partial<Record<ScreenKey, string>> = {
  // A month's report needs a closed month.
  month: "ui/MonthReport.tsx",
  // Finance's sheets, by their kind (Finance.tsx SHEET_NOTE, a record over every kind): a loan and taking a stake back at once.
  "finance.borrow": "ui/panels/Finance.tsx",
  "finance.unstake": "ui/panels/Finance.tsx",
  "finance.stake": "ui/panels/Finance.tsx",
  // Rates opens at the first delivery; the guard's world has none.
  rates: "ui/panels/Rates.tsx",
};

describe("Julia's notes: every one is drawn", () => {
  const src = files(join(here, "..", "src"), /\.tsx?$/).map((f) => readFileSync(f, "utf8"));
  const guards = files(here, /^help-lines.*\.test\.ts$/).map((f) => readFileSync(f, "utf8"));

  it("every key the page names for a note has one", () => {
    const named = new Set<string>();
    for (const s of src) {
      for (const m of s.matchAll(/<(?:HelpQ|HelpNote|NoteHead)\b[^>]*?\bid="([a-z.]+)"/g)) named.add(m[1]!);
      for (const m of s.matchAll(/<(?:Panel|Card)\b[^>]*?\bscreen="([a-z.]+)"/g)) named.add(m[1]!);
    }
    expect(named.size).toBeGreaterThan(30);
    for (const k of named) expect(isScreenKey(k), k).toBe(true);
  });

  it("every note is opened on a screen the guard draws, or named in the file that draws it", () => {
    const guarded = new Set<string>();
    for (const s of guards) for (const m of s.matchAll(/note: (\[[^\]]*\]|"[a-z.]+")/g)) for (const k of m[1]!.matchAll(/"([a-z.]+)"/g)) guarded.add(k[1]!);
    for (const s of guards) for (const m of s.matchAll(/checkNote\(root, "([a-z.]+)"\)/g)) guarded.add(m[1]!);
    for (const k of guarded) expect(isScreenKey(k), k).toBe(true);
    const missing: string[] = [];
    for (const [k] of NOTES) {
      if (guarded.has(k)) continue;
      const file = DRAWN_IN[k];
      if (!file) {
        missing.push(k);
        continue;
      }
      const s = readFileSync(join(here, "..", "src", file), "utf8");
      expect(s.includes(`"${k}"`), `${file} names ${k}`).toBe(true);
    }
    expect(missing, "notes no screen is checked to draw").toEqual([]);
  });

  it("the Panel draws the ? beside every screen's title, and the note under its head", () => {
    const bits = readFileSync(join(here, "..", "src", "ui", "bits.tsx"), "utf8");
    expect(bits).toContain("<HelpQ id={screen} />");
    expect(bits).toContain("<HelpNote id={screen} />");
  });
});

describe("Julia's notes: in place", () => {
  /** A screen gone into: its Back, its title with the "?", and its note. */
  const screen = (root: MiniEl, extra?: () => unknown) => draw(root, h("div", null, h(BackRow, { to: "More", onBack: () => undefined }), h(NoteHead, { id: "ranks", title: "Ranks" }), extra ? (extra() as never) : null));

  it("the ? opens the card and closes it again; a second press puts it away", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      screen(root);
      expect(noteCards(root)).toEqual([]);
      press(helpQ(root, "ranks")!);
      await settle();
      screen(root);
      expect(noteCards(root).length).toBe(1);
      expect(helpQ(root, "ranks")!.getAttribute("aria-expanded")).toBe("true");
      expect(helpQ(root, "ranks")!.getAttribute("data-help")).toBe("helpq.close");
      press(helpQ(root, "ranks")!);
      await settle();
      screen(root);
      expect(noteCards(root)).toEqual([]);
      expect(S.note).toBeNull();
    });
  });

  it("Esc closes the note first, then the screen; a sheet opened over the note goes before it", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      let backed = 0;
      const draws = (sheet: boolean) =>
        draw(
          root,
          h(
            "div",
            null,
            h(BackRow, { to: "More", onBack: () => void backed++ }),
            h(NoteHead, { id: "ranks", title: "Ranks" }),
            sheet ? h(BackRow, { kind: "close", onBack: () => void backed++ }) : null,
          ),
        );
      draws(false);
      press(helpQ(root, "ranks")!);
      await settle();
      // Effects run at a redraw here: the card's Close takes its place on the stack of ways back.
      draws(false);
      draws(false);
      expect(noteOnTop()).toBe(true);
      expect(escTop()).toBe(true);
      expect(S.note).toBeNull();
      expect(backed).toBe(0);
      draws(false);
      // Opened again, then a sheet with its own Close over it: Esc is the sheet's.
      press(helpQ(root, "ranks")!);
      await settle();
      draws(false);
      draws(true);
      draws(true);
      expect(S.note).not.toBeNull();
      expect(noteOnTop()).toBe(false);
    });
  });

  it("a screen that goes away takes its note with it", async () => {
    await withMiniDom(async (root) => {
      paperCanvas();
      screen(root);
      press(helpQ(root, "ranks")!);
      await settle();
      screen(root);
      screen(root);
      expect(noteCards(root).length).toBe(1);
      draw(root, h("div", null));
      draw(root, h("div", null));
      expect(S.note).toBeNull();
    });
  });
});

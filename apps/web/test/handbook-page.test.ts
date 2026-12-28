import "./seed.js";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Company } from "@lanes/engine";
import { GAME_CONFIG, PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { doorOf, helpSearch, helpTopics, SCREEN_HELP, sentencesOf, stem } from "../src/helptopics.js";
import { bestLoad, freeTrucks } from "../src/figures.js";
import { S } from "../src/state.js";
import { firstLoadLocked } from "../src/tutorial.js";
import { walkSteps } from "../src/walkthrough.js";
import { herLine, LINE_WORDS } from "../src/ui/Walkthrough.js";
import { h } from "preact";
import { HelpNote, HelpQ } from "../src/ui/HelpDoor.js";
import { SCREEN_NOTES, TAB_NOTE } from "../src/help/screens.js";
import type { Tab } from "../src/tabs.js";
import { all, draw, paperCanvas, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

const src = (...p: string[]) => readFileSync(new URL(`../src/${p.join("/")}`, import.meta.url), "utf8");
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

async function withGame<T>(g: TestGame, run: () => T | Promise<T>): Promise<T> {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.tab = "fleet";
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
}

/** Every figure and door of every topic for this company now, as the screen would say them. */
function saidNow(g: TestGame, c: Company): string[] {
  const out: string[] = [];
  for (const t of helpTopics(g.w.cfg))
    for (const s of t.steps) {
      if (s.fig) out.push(s.fig(g.w, c) ?? "");
      if (s.go) out.push(doorOf(g.w, c, s.go).label);
    }
  return out.filter(Boolean);
}

describe("the handbook: eight topics, each a phone screen", () => {
  const topics = helpTopics(GAME_CONFIG);
  const pages = new Set(guidePages(GAME_CONFIG).map((p) => p.id));

  it("eight topics, each a sentence and three to five one-line steps, over the guide's own pages", () => {
    expect(topics.map((t) => t.title)).toEqual(["Win a load", "Get paid sooner", "Keep the trucks moving", "Buy a truck", "Hire and keep people", "Work for shippers", "Run a brokerage", "Read the market"]);
    for (const t of topics) {
      expect(t.steps.length).toBeGreaterThanOrEqual(3);
      expect(t.steps.length).toBeLessThanOrEqual(5);
      expect(words(t.line)).toBeLessThanOrEqual(30);
      // A step is one line: short enough to read at a glance on a phone.
      for (const s of t.steps) expect(s.text.length, s.text).toBeLessThanOrEqual(110);
      for (const id of t.pages) expect(pages.has(id), id).toBe(true);
      for (const x of [t.line, ...t.steps.map((s) => s.text)]) expect(x).not.toContain("—");
    }
  });

  it("every screen's ? opens a topic or a page that exists", () => {
    for (const [tab, to] of Object.entries(SCREEN_HELP)) {
      if (to.startsWith("topic:")) expect(topics.some((t) => `topic:${t.id}` === to), tab).toBe(true);
      else expect(pages.has(to), tab).toBe(true);
    }
    // The Panel draws the "?" beside every title, and the board's header line has its own.
    expect(src("ui", "bits.tsx")).toContain("<HelpQ id={screen} />");
    expect(src("ui", "panels", "Board.tsx")).toContain('<HelpQ id="loads" />');
    // The tab's note leads to the same page of the guide the "?" opened before it opened Julia's word in place.
    for (const [tab, to] of Object.entries(SCREEN_HELP)) expect((SCREEN_NOTES[TAB_NOTE[tab as Tab]] as { guide?: string }).guide, tab).toBe(to);
  });

  it("every figure in a line comes from the config, never typed in", () => {
    const cfg = { ...GAME_CONFIG, windows: { ...GAME_CONFIG.windows, lateClaimShare: 0.33 }, hos: { ...GAME_CONFIG.hos, drivingHoursPerDay: 9 } } as typeof GAME_CONFIG;
    const text = helpTopics(cfg)
      .flatMap((t) => t.steps.map((s) => s.text))
      .join("\n");
    expect(text).toContain("Late costs 33% of the pay");
    expect(text).toContain("A driver drives 9 hours a day");
  });
});

describe("search, on this device", () => {
  const top = (q: string) => helpSearch(GAME_CONFIG, q)[0]!;
  it("finds the right page for a newcomer's words, with the sentence it found", () => {
    expect(top("why did I lose")).toMatchObject({ kind: "page", id: "faq" });
    expect(top("why did I lose").sentence).toContain("Why did I lose a bid");
    expect(top("fuel")).toMatchObject({ kind: "page", id: "fuel" });
    expect(top("going broke")).toMatchObject({ kind: "page", id: "broke" });
    expect(top("how do I buy a truck")).toMatchObject({ kind: "topic", id: "buy" });
    const late = helpSearch(GAME_CONFIG, "late").slice(0, 3);
    expect(late.some((h) => h.id === "moving")).toBe(true);
    for (const h of late) expect(h.marks.map((m) => m.toLowerCase())).toContain("late");
  });
  it("a newcomer's word finds the guide's: diesel finds fuel, quit finds people", () => {
    expect(helpSearch(GAME_CONFIG, "diesel").some((h) => h.id === "fuel")).toBe(true);
    expect(top("my driver quit")).toMatchObject({ id: "people" });
  });
  it("the word being typed matches as a start; nothing found says so", () => {
    expect(helpSearch(GAME_CONFIG, "breakd")[0]!.marks.map((m) => m.toLowerCase())).toContain("breakdown");
    expect(helpSearch(GAME_CONFIG, "the")).toEqual([]);
    expect(helpSearch(GAME_CONFIG, "zzqx")).toEqual([]);
  });
  it("a short stem never meets a city: lose is not Los Angeles", () => {
    expect(stem("losing")).not.toBe(stem("Los"));
    expect(stem("lose")).not.toBe(stem("Los"));
    expect(stem("loads")).toBe(stem("load"));
    expect(stem("booked")).toBe(stem("book"));
    for (const h of helpSearch(GAME_CONFIG, "lose")) expect(h.sentence).not.toMatch(/^Los Angeles/);
  });
  it("a page's sentences: a table's head left out, a heading run into what follows", () => {
    const s = sentencesOf("<h4>Tolls</h4><p>Toll roads charge by the mile. They pay.</p><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>");
    expect(s[0]).toBe("Tolls: Toll roads charge by the mile.");
    expect(s.some((x) => x.includes("A · B"))).toBe(false);
  });
});

describe("Julia's lessons in the same shape", () => {
  it("her line is at most 60 words, cut at a sentence; nothing she says is lost", () => {
    expect(LINE_WORDS).toBe(60);
    for (const step of walkSteps(GAME_CONFIG, "Newark")) {
      const { line, rest } = herLine(step.say);
      expect(words(line), step.id).toBeLessThanOrEqual(LINE_WORDS);
      expect(line.length).toBeGreaterThan(0);
      expect(line).toMatch(/[.!?]$/);
      expect([line, ...rest].join(" ").replace(/\s+/g, " ")).toBe(step.say.join(" ").replace(/\s+/g, " "));
    }
  });
  it("the steps, their order and what finishes them stay walkthrough.ts's", () => {
    expect(walkSteps(GAME_CONFIG).map((s) => s.id)).toEqual(["welcome", "board", "orders", "haul", "paid", "reload", "costs", "miles", "law", "own", "maintenance", "yard", "driver"]);
    const ui = src("ui", "Walkthrough.tsx");
    expect(ui).toContain("const isDone = step.done(g.w, c);");
    expect(ui).toContain('class="beads"');
  });
});

/** The "?" and its open note, drawn: Julia's words in it, and the guide's link or none. */
async function noteDrawn(id: "fleet" | "guide", link: boolean): Promise<void> {
  await withMiniDom(async (root) => {
    paperCanvas();
    S.note = id;
    draw(root, h("div", null, h(HelpQ, { id }), h(HelpNote, { id })));
    const els = all(root);
    expect(els.some((e) => e.getAttribute("data-screen") === id)).toBe(true);
    expect(root.textContent).toContain(SCREEN_NOTES[id].first);
    expect(els.some((e) => e.getAttribute("data-help") === "note.guide")).toBe(link);
    S.note = null;
  });
}

// A world of the game's companies (gamerun.ts), as these ran before the world of people's companies.
describe("from a test world: the lock, the doors and a month of figures", () => {
  it("before the first load: the ? and Julia's word with no way into the guide, and a shut door says when it opens; after, the guide's page and the doors open", async () => {
    const g = await TestGame.create(undefined, undefined, 7_313, GAME_RUN);
    const c = g.join("Handbook Freight", "oo", "EWR")!;
    await withGame(g, async () => {
      expect(firstLoadLocked(g.w, c)).toBe(true);
      S.tab = "fleet";
      await noteDrawn("fleet", false);
      expect(doorOf(g.w, c, "money")).toEqual({ open: false, label: "Money opens with your first load" });
      expect(doorOf(g.w, c, "loads").open).toBe(true);
    });
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    await withGame(g, () => {
      const r = bestLoad(g.w, c, truck)!;
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: r.l.id }).ok).toBe(true);
    });
    await withGame(g, async () => {
      expect(firstLoadLocked(g.w, c)).toBe(false);
      S.tab = "fleet";
      await noteDrawn("fleet", true);
      // Help's own note has no way into the guide: it is the guide.
      await noteDrawn("guide", false);
      expect(doorOf(g.w, c, "money")).toEqual({ open: true, label: "Open Money" });
      const staff = doorOf(g.w, c, "staff");
      expect(staff.open).toBe(false);
      expect(staff.label).toMatch(/^Staff opens with a second truck or no driver/);
    });
  });

  it("over a simulated month every figure reads: no NaN, no undefined, no Infinity, no throw", async () => {
    const g = await TestGame.create(undefined, undefined, 7_317, GAME_RUN);
    const c = g.join("Handbook Month", "oo", "LAX")!;
    const truck = g.w.trucksByCompany.get(c.id)![0]!;
    await withGame(g, () => {
      const r = bestLoad(g.w, c, truck)!;
      expect(g.act({ type: "book_load", truckId: truck.id, loadId: r.l.id }).ok).toBe(true);
      expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
    });
    const seen = new Set<string>();
    for (let day = 0; day < 30; day++) {
      for (let h = 0; h < 24; h++) g.stepHour();
      if (day % 3 !== 0) continue;
      await withGame(g, () => {
        for (const x of saidNow(g, c)) {
          expect(x).not.toMatch(/NaN|undefined|Infinity|null/);
          seen.add(x);
        }
        expect(freeTrucks(g.w, c).length).toBeGreaterThanOrEqual(0);
      });
    }
    expect([...seen].some((x) => x.startsWith("Your reputation: "))).toBe(true);
    expect([...seen].some((x) => x.startsWith("Diesel now: "))).toBe(true);
  }, 120_000);
});

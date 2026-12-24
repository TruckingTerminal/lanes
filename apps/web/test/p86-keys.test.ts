import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { TestGame } from "../src/game.js";
import { closeSchool, openSchool, schoolFocusBack } from "../src/school/run.js";
import { S } from "../src/state.js";
import { focusOpenedScreen } from "../src/ui/More.js";
import { DeliveredCard } from "../src/ui/panels/Rolling.js";
import { draw, type MiniEl, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P86, part B: where focus lands. The school's Back puts focus on what opened the school if it still stands,
 * else on the school's door on More, else on the screen's heading; a More tile pressed from the keyboard puts focus on the
 * opened screen's Back (its heading where there is none), and a mouse or touch press leaves focus alone; a Confirm card
 * open over a pay card takes the Esc first. Each only when focus has nowhere else to be.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

type Fake = { tag: string; rects: number; focused: number; tabIndex: number; isConnected: boolean; disabled: boolean; back: boolean; closest: (s: string) => unknown; getClientRects: () => unknown[]; focus: () => void; scrollIntoView: () => void };
const g = globalThis as Record<string, unknown>;
const had = "document" in g;
const saved = g.document;
afterEach(() => {
  if (had) g.document = saved;
  else delete g.document;
});

/** A page of fakes: `lists` answers querySelectorAll by the selector's first match, focus moves activeElement. */
function page(lists: Record<string, Fake[]>): { d: { activeElement: unknown; body: unknown; querySelectorAll: (s: string) => Fake[] }; el: (tag: string) => Fake } {
  const body = { tag: "body" };
  const d = { activeElement: body as unknown, body, querySelectorAll: (s: string) => lists[s] ?? [] };
  const el = (tag: string): Fake => {
    const e: Fake = {
      tag,
      rects: 1,
      focused: 0,
      tabIndex: 0,
      isConnected: true,
      disabled: false,
      back: false,
      closest: (s: string) => (s === ".backbtn" && e.back ? e : null),
      getClientRects: () => (e.rects ? [{}] : []),
      focus: () => {
        e.focused++;
        d.activeElement = e;
      },
      scrollIntoView: () => undefined,
    };
    return e;
  };
  g.document = d;
  return { d, el };
}

describe("B1: the school's Back", () => {
  const DOOR = '[data-help="more.school"]';
  const HEAD = ".panelbox .panel-head h2, .panelbox h2";

  it("focus on what opened the school; else its door on More; else the heading; never pulled from where it is", () => {
    const lists: Record<string, Fake[]> = {};
    const { d, el } = page(lists);
    const row = el("menu row");
    const door = el("door");
    const head = el("h2");
    lists[DOOR] = [door];
    lists[HEAD] = [head];
    // Opened from a menu row, closed by Back: the row again.
    d.activeElement = row;
    openSchool();
    d.activeElement = d.body;
    closeSchool();
    schoolFocusBack();
    expect(d.activeElement).toBe(row);
    // The row gone (a lesson in between closed the menu): the school's door on More.
    row.rects = 0;
    d.activeElement = d.body;
    schoolFocusBack();
    expect(d.activeElement).toBe(door);
    // No door drawn: the screen's heading, made focusable for it.
    door.rects = 0;
    d.activeElement = d.body;
    schoolFocusBack();
    expect(d.activeElement).toBe(head);
    expect(head.tabIndex).toBe(-1);
    // Focus already somewhere on the page: it stays.
    const other = el("other");
    d.activeElement = other;
    schoolFocusBack();
    expect(d.activeElement).toBe(other);
  });

  it("a Back button is never what opened it: focus goes to the door", () => {
    const lists: Record<string, Fake[]> = {};
    const { d, el } = page(lists);
    const back = el("back");
    back.back = true;
    const door = el("door");
    lists[DOOR] = [door];
    d.activeElement = back;
    openSchool();
    closeSchool();
    // The Back that was pressed still holds focus: it is no place to stay.
    schoolFocusBack();
    expect(d.activeElement).toBe(door);
  });

  it("the school's Back asks for it once the screen under it is drawn", () => {
    expect(src("school", "School.tsx")).toMatch(/onBack=\{\(\) => \{\n\s+closeSchool\(\);\n\s+setTimeout\(schoolFocusBack, 90\);/);
  });
});

describe("B2: a More tile pressed from the keyboard", () => {
  const BACK = ".panelbox .backrow .backbtn";
  const HEAD = ".panelbox .panel-head h2, .panelbox h2";

  it("focus on the opened screen's Back, else its heading; never pulled from where it is", () => {
    const lists: Record<string, Fake[]> = {};
    const { d, el } = page(lists);
    const back = el("back");
    const head = el("h2");
    lists[BACK] = [back];
    lists[HEAD] = [head];
    focusOpenedScreen();
    expect(d.activeElement).toBe(back);
    lists[BACK] = [];
    d.activeElement = d.body;
    focusOpenedScreen();
    expect(d.activeElement).toBe(head);
    expect(head.tabIndex).toBe(-1);
    const other = el("other");
    d.activeElement = other;
    focusOpenedScreen();
    expect(d.activeElement).toBe(other);
  });

  it("only a press with no pointer (detail 0) moves focus; both kinds of tile press the same way", () => {
    const more = src("ui", "More.tsx");
    expect(more).toMatch(/if \(ev\.detail === 0\) setTimeout\(focusOpenedScreen, 30\);/);
    expect(more.match(/onClick=\{\(ev\) => openFromTile\(id, ev\)\}/g)?.length).toBe(2);
  });
});

describe("B3: a Confirm card over a pay card", () => {
  const keep = { add: g.addEventListener, remove: g.removeEventListener };
  afterEach(() => {
    g.addEventListener = keep.add;
    g.removeEventListener = keep.remove;
    Object.assign(S, { game: null, delivered: null, payEach: false, confirm: null });
    S.paidQueue = [];
  });

  it("takes the Esc first: the pay card stays; with no Confirm, Esc closes the pay card", async () => {
    const game = await TestGame.create(undefined, undefined, 8_688, GAME_RUN);
    const c = game.join("Esc First Freight", "oo", "LAX")!;
    const t = game.w.trucksByCompany.get(c.id)![0]!;
    const mem = new Map<string, string>();
    const gl = globalThis as { localStorage?: unknown };
    gl.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
    S.game = game as never;
    const line = { load: 2_000, settlement: 0, fuel: 400, tolls: 20, driver: 0, upkeep: 60, lessor: 0, held: 0, draw: 0, detention: 0, detentionAt: { pickupH: 0, deliveryH: 0 }, yours: 1_520 };
    S.delivered = { from: "Fresno", to: "Reno", lateH: 0, line, paid: "Paid on delivery.", hiredDriver: null, truckId: t.id, key: "a" } as never;
    S.paidQueue = [];
    const keys: ((ev: unknown) => void)[] = [];
    g.addEventListener = (type: string, f: (ev: unknown) => void) => void (type === "keydown" && keys.push(f));
    g.removeEventListener = (type: string, f: (ev: unknown) => void) => void (type === "keydown" && keys.splice(keys.indexOf(f), 1));
    await withMiniDom(async (root: MiniEl) => {
      for (const k of ["HTMLElement", "HTMLInputElement", "HTMLSelectElement", "HTMLTextAreaElement", "HTMLButtonElement"]) g[k] ??= class {};
      draw(root, h(DeliveredCard, null));
      await settle();
      draw(root, h(DeliveredCard, null));
      await settle();
      expect(keys.length).toBeGreaterThan(0);
      (document as unknown as { querySelector: (s: string) => unknown }).querySelector = () => null;
      S.confirm = { openedAt: 0, swap: false, tab: "fleet" } as never;
      for (const f of [...keys]) f({ key: "Escape", target: null, defaultPrevented: false });
      expect(S.delivered).not.toBeNull();
      S.confirm = null;
      for (const f of [...keys]) f({ key: "Escape", target: null, defaultPrevented: false });
      expect(S.delivered).toBeNull();
    });
  }, 120_000);

  it("the page's Esc closes the Confirm before it leaves a pay card's Esc to the card", () => {
    expect(src("main.tsx")).toMatch(/if \(S\.explain\) return false;\n(\s+\/\/.*\n)*\s+if \(S\.confirm\) closeConfirm\(\);\n\s+else if \(document\.querySelector\("\.delivered"\)\) return false;/);
  });
});

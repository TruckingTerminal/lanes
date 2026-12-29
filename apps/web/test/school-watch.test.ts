import "./seed.js";
import { readFileSync } from "node:fs";
import { h } from "preact";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Company } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { HELP_MAX, helpLine } from "../src/helplines.js";
import { COURSES } from "../src/school/catalog.js";
import { closeSchool, openSchool, startLesson, leaveLesson, running } from "../src/school/run.js";
import { School } from "../src/school/School.js";
import { askVideos, openWatch, readManifest, resetVideosForTests, VIDEO_LESSONS, watchedNow } from "../src/school/watch.js";
import { WatchSheet } from "../src/school/WatchSheet.js";
import { SCHOOL } from "../src/school/words.js";
import { S } from "../src/state.js";
import { installBack } from "../src/ui/Back.js";
import { backs, byKey, faults } from "./helpguard.js";
import { all, draw, MiniEl, press, settle, withMiniDom } from "./minidom.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * The School's video lessons (school/watch.ts, school/WatchSheet.tsx): the table of the fourteen, the manifest beside the
 * page, a Watch button on each course that has a video, and the sheet a video plays in, with its ways back, its failed load
 * and its size.
 */

const nn = (n: number): string => String(n).padStart(2, "0");
const manifest = (ns: readonly number[] = VIDEO_LESSONS.map((l) => l.n)) => ({ version: 1, lessons: ns.map((n) => ({ n, file: `lanes-school-${nn(n)}.mp4`, poster: `lanes-school-${nn(n)}.jpg`, seconds: 121 })) });

const glob = globalThis as Record<string, unknown>;
const mem = new Map<string, string>();
let g: TestGame;
let mine: Company;
/** The page's own press listeners (ui/Back.tsx notes what each press was; it listens once a page). */
const pagePresses: ((ev: unknown) => void)[] = [];
beforeAll(async () => {
  vi.stubGlobal("document", { addEventListener: (type: string, f: (ev: unknown) => void) => void (type === "click" && pagePresses.push(f)) });
  installBack();
  vi.unstubAllGlobals();
  glob.localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  g = await TestGame.create(undefined, undefined, 7_141, GAME_RUN);
  mine = g.join("Mesa Lantern Freight", "oo", "LAX")!;
}, 120_000);

const asked: string[] = [];
/** Answers the page's request for the manifest: with this as JSON, or as a site without the folder. */
function serve(m: unknown): void {
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(url);
    return Promise.resolve(m === null ? { ok: false, status: 404, json: () => Promise.reject(new Error("no JSON")) } : { ok: true, json: () => Promise.resolve(m) });
  });
}

const saved = { game: S.game, tab: S.tab, sheet: S.sheet, speed: S.speed };
beforeEach(() => {
  asked.length = 0;
  resetVideosForTests();
  g.player = mine;
  S.game = g as never;
  openSchool();
});
afterEach(() => {
  if (running()) leaveLesson();
  closeSchool();
  resetVideosForTests();
  vi.unstubAllGlobals();
  Object.assign(S, saved);
});

const tree = () => h("div", null, h(School, null), h(WatchSheet, null));
const withKey = (root: MiniEl, key: string): MiniEl[] => all(root).filter((e) => e.getAttribute("data-help") === key);
const byClass = (root: MiniEl, c: string): MiniEl[] => all(root).filter((e) => (e.getAttribute("class") ?? "").split(" ").includes(c));
const sheets = (root: MiniEl): MiniEl[] => byClass(root, "watchsheet");
const videos = (root: MiniEl): MiniEl[] => all(root).filter((e) => e.localName === "video");
const cardOf = (root: MiniEl, id: string): MiniEl => byClass(root, "course").find((e) => e.getAttribute("aria-label") === COURSES.find((c) => c.id === id)!.title)!;

/** What a browser gives the sheet beyond the small DOM: a query by class, focus, presses heard by the page, a video's own calls. */
interface Browser {
  root: MiniEl;
  calls: string[];
  key: (k: string) => { prevented: number; stopped: number };
  click: (el: MiniEl) => void;
  /** Presses a Watch button; the redraw after it runs what the sheet does once it stands. */
  open: (watch: MiniEl) => Promise<void>;
  focused: () => MiniEl | null;
}
async function inBrowser(body: (b: Browser) => Promise<void>, width = 1280): Promise<void> {
  const keys: ((ev: unknown) => void)[] = [];
  vi.stubGlobal("addEventListener", (type: string, f: (ev: unknown) => void) => void (type === "keydown" && keys.push(f)));
  vi.stubGlobal("removeEventListener", (type: string, f: (ev: unknown) => void) => void (type === "keydown" && keys.includes(f) && keys.splice(keys.indexOf(f), 1)));
  vi.stubGlobal("Node", MiniEl);
  const calls: string[] = [];
  const proto = MiniEl.prototype as unknown as Record<string, unknown>;
  const was = new Map(["querySelector", "querySelectorAll", "closest", "focus", "getClientRects", "pause", "load", "click"].map((k) => [k, Object.getOwnPropertyDescriptor(proto, k)]));
  try {
    await withMiniDom(
      async (root) => {
        const doc = document as unknown as Record<string, unknown> & { activeElement: unknown; body: MiniEl };
        doc.body = root;
        doc.activeElement = root;
        const isBack = (e: MiniEl): boolean => (e.getAttribute("class") ?? "").split(" ").includes("backbtn");
        const up = (e: MiniEl, f: (x: MiniEl) => boolean): MiniEl | null => {
          for (let x: MiniEl | null = e; x; x = x.parentNode) if (f(x)) return x;
          return null;
        };
        const click = (el: MiniEl): void => {
          for (const f of pagePresses) f({ target: el });
          el.focus();
          press(el);
        };
        proto.querySelector = function (this: MiniEl, s: string) {
          return s === ".backbtn" ? (all(this).find(isBack) ?? null) : null;
        };
        proto.closest = function (this: MiniEl, s: string) {
          return s === ".backbtn" ? up(this, isBack) : s === "details" ? null : up(this, (e) => e.localName === "button");
        };
        proto.focus = function (this: MiniEl) {
          doc.activeElement = this;
        };
        proto.getClientRects = () => [{}];
        proto.pause = function (this: MiniEl) {
          calls.push(`pause ${this.getAttribute("src")}`);
        };
        proto.load = function (this: MiniEl) {
          calls.push(`load ${this.getAttribute("src")}`);
        };
        proto.click = function (this: MiniEl) {
          click(this);
        };
        Object.defineProperty(proto, "isConnected", {
          configurable: true,
          get(this: MiniEl) {
            return up(this, (e) => e === root) !== null;
          },
        });
        await body({
          root,
          calls,
          key: (k) => {
            const said = { prevented: 0, stopped: 0 };
            for (const f of [...keys]) f({ key: k, target: null, defaultPrevented: false, preventDefault: () => void said.prevented++, stopPropagation: () => void said.stopped++ });
            return said;
          },
          click,
          open: async (watch) => {
            click(watch);
            await settle();
            draw(root, tree());
            await settle();
          },
          focused: () => {
            const e = doc.activeElement as MiniEl;
            // An element taken off the page gives its focus to the page.
            return e === root || !(e as unknown as { isConnected: boolean }).isConnected ? null : e;
          },
        });
      },
      { width },
    );
  } finally {
    delete proto.isConnected;
    for (const [k, d] of was) {
      if (d) Object.defineProperty(proto, k, d);
      else delete proto[k];
    }
  }
}
/** Draws the School twice over, so what each screen does once it stands has run. */
async function drawn(root: MiniEl): Promise<void> {
  draw(root, tree());
  await settle();
  draw(root, tree());
  await settle();
}

describe("the table of the fourteen", () => {
  it("every one is there once, in order, with a title, on at least one course the School holds", () => {
    expect(VIDEO_LESSONS.map((l) => l.n)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(new Set(VIDEO_LESSONS.map((l) => l.title)).size).toBe(14);
    const ids = COURSES.map((c) => c.id);
    for (const l of VIDEO_LESSONS) {
      expect(l.title.trim(), String(l.n)).not.toBe("");
      expect(l.courses.length, l.title).toBeGreaterThan(0);
      expect(new Set(l.courses).size, l.title).toBe(l.courses.length);
      for (const c of l.courses) expect(ids, l.title).toContain(c);
    }
    // And every course has one, but the token's, whose video isn't made yet.
    expect(ids.filter((id) => !VIDEO_LESSONS.some((l) => l.courses.includes(id)))).toEqual(["token"]);
  });
});

describe("the manifest beside the page", () => {
  it("each whole row gives its lesson's video, by addresses beside the page", () => {
    const v = readManifest(manifest());
    expect(v.map((x) => x.n)).toEqual(VIDEO_LESSONS.map((l) => l.n));
    expect(v[0]).toMatchObject({ title: "Start from zero", src: "videos/lanes-school-01.mp4", poster: "videos/lanes-school-01.jpg", seconds: 121 });
  });

  it("a lesson it doesn't name, a row that isn't whole and a file outside the folder are left out; another version gives none", () => {
    const row = manifest([1]).lessons[0]!;
    expect(readManifest(manifest([2, 5])).map((x) => x.n)).toEqual([2, 5]);
    for (const bad of [{ ...row, file: "../other.mp4" }, { ...row, file: "https://example.com/a.mp4" }, { ...row, poster: undefined }, { ...row, seconds: 0 }, { ...row, n: 15 }, null]) expect(readManifest({ version: 1, lessons: [bad] })).toEqual([]);
    for (const bad of [null, 3, "x", {}, [], { version: 2, lessons: [row] }, { version: 1, lessons: {} }]) expect(readManifest(bad)).toEqual([]);
  });

  it("is asked for once a page, when the School is drawn, by a relative address", async () => {
    serve(manifest());
    await withMiniDom(async (root) => {
      await drawn(root);
      expect(asked).toEqual(["videos/manifest.json"]);
      draw(root, h("div", null));
      await drawn(root);
      expect(asked).toEqual(["videos/manifest.json"]);
    });
  });
});

describe("the Watch buttons", () => {
  it("none on a page opened as a file, which asks for nothing", async () => {
    serve(manifest());
    vi.stubGlobal("location", { protocol: "file:" });
    await askVideos();
    await withMiniDom(async (root) => {
      await drawn(root);
      expect(asked).toEqual([]);
      expect(withKey(root, "school.watch")).toEqual([]);
      expect(byClass(root, "course").length).toBe(COURSES.length);
    });
  });

  for (const [name, answer] of [
    ["no folder beside the page", () => serve(null)],
    ["a page that isn't JSON in its place", () => vi.stubGlobal("fetch", () => Promise.resolve({ ok: true, json: () => Promise.reject(new SyntaxError("<!doctype")) }))],
    ["no connection", () => vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")))],
  ] as const)
    it(`none with ${name}: the School is as it was, and nothing is said`, async () => {
      answer();
      const said = (["error", "warn", "info", "log"] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
      try {
        await askVideos();
        await withMiniDom(async (root) => {
          await drawn(root);
          expect(byClass(root, "course").length).toBe(COURSES.length);
          expect(withKey(root, "school.watch")).toEqual([]);
          expect(byClass(root, "watchrow")).toEqual([]);
          expect(sheets(root)).toEqual([]);
        });
        for (const s of said) expect(s).not.toHaveBeenCalled();
      } finally {
        for (const s of said) s.mockRestore();
      }
    });

  it("with the manifest, each course has its own: named Watch alone, and by their lessons where there is more than one", async () => {
    serve(manifest());
    await askVideos();
    await withMiniDom(async (root) => {
      await drawn(root);
      for (const c of COURSES) {
        const want = VIDEO_LESSONS.filter((l) => l.courses.includes(c.id));
        const got = withKey(cardOf(root, c.id), "school.watch");
        expect(got.map((b) => b.getAttribute("data-help-arg")), c.id).toEqual(want.map((l) => l.title));
        expect(got.map((b) => b.textContent), c.id).toEqual(want.length > 1 ? want.map((l) => `Watch: ${l.title}`) : want.map(() => "Watch"));
        expect(got.map((b) => b.getAttribute("aria-label")), c.id).toEqual(want.map((l) => `Watch: ${l.title}`));
      }
      expect(faults(root)).toEqual([]);
      expect(backs(root).length, "the School's own way back").toBe(1);
      expect(sheets(root), "nothing opens by itself").toEqual([]);
    });
  });

  it("a lesson the manifest doesn't name has no button, and one left alone on its course is Watch", async () => {
    serve(manifest([2, 5]));
    await askVideos();
    await withMiniDom(async (root) => {
      await drawn(root);
      const at = COURSES.filter((c) => withKey(cardOf(root, c.id), "school.watch").length).map((c) => c.id);
      expect(at).toEqual(["basics", "market", "road"]);
      expect(withKey(root, "school.watch").map((b) => b.textContent)).toEqual(["Watch", "Watch", "Watch"]);
    });
  });

  it("the help line fits its box for every title", () => {
    for (const l of VIDEO_LESSONS) {
      const line = helpLine("school.watch", l.title)!;
      expect(line).toContain(`"${l.title}"`);
      expect(line.length, l.title).toBeLessThanOrEqual(HELP_MAX);
    }
  });
});

describe("the sheet a video plays in", () => {
  beforeEach(async () => {
    serve(manifest());
    await askVideos();
  });

  for (const width of [375, 1280])
    it(`holds the lesson's video, its poster and its controls, and plays nothing by itself, at ${width} px`, async () => {
      await inBrowser(async ({ root, open, click, calls }) => {
        await drawn(root);
        for (const l of VIDEO_LESSONS) {
          await open(withKey(cardOf(root, l.courses[0]!), "school.watch").find((b) => b.getAttribute("data-help-arg") === l.title)!);
          expect(sheets(root).length, l.title).toBe(1);
          expect(byClass(root, "watchscrim")[0]!.getAttribute("role")).toBe("dialog");
          expect(byClass(root, "watchscrim")[0]!.getAttribute("aria-label")).toBe(`Watch: ${l.title}`);
          expect(byClass(root, "watchtitle")[0]!.textContent).toBe(l.title);
          expect(sheets(root)[0]!.textContent).toContain(SCHOOL.minutes(2));
          expect(sheets(root)[0]!.textContent).toContain(SCHOOL.watchNote);
          const v = videos(root);
          expect(v.length, "one video at a time").toBe(1);
          expect(v[0]!.getAttribute("src")).toBe(`videos/lanes-school-${nn(l.n)}.mp4`);
          expect(v[0]!.getAttribute("poster")).toBe(`videos/lanes-school-${nn(l.n)}.jpg`);
          expect(v[0]!.getAttribute("preload")).toBe("none");
          for (const k of ["controls", "playsinline"]) expect(v[0]!.hasAttribute(k), k).toBe(true);
          expect(v[0]!.hasAttribute("autoplay")).toBe(false);
          expect(faults(root)).toEqual([]);
          click(byKey(sheets(root)[0]!, "back.close"));
          await settle();
          expect(sheets(root)).toEqual([]);
        }
        expect(calls.some((c) => c.startsWith("play"))).toBe(false);
      }, width);
    });

  for (const way of ["its Close", "Escape", "a press outside it"] as const)
    it(`${way} shuts it, stops the video and its download, and gives focus back to its Watch button`, async () => {
      await inBrowser(async ({ root, open, click, calls, key, focused }) => {
        await drawn(root);
        const watch = withKey(cardOf(root, "market"), "school.watch")[1]!;
        await open(watch);
        const close = byKey(sheets(root)[0]!, "back.close");
        expect(focused(), "focus on the sheet's Close").toBe(close);
        if (way === "its Close") click(close);
        else if (way === "Escape") expect(key("Escape")).toEqual({ prevented: 1, stopped: 1 });
        else press(byClass(root, "watchscrim")[0]!);
        await settle();
        expect(sheets(root)).toEqual([]);
        expect(watchedNow()).toBeNull();
        expect(calls).toEqual(["pause videos/lanes-school-03.mp4", "load null"]);
        expect(byClass(root, "school").length, "the School is still open").toBe(1);
        if (way !== "a press outside it") {
          await new Promise((r) => setTimeout(r, 90));
          expect(focused()).toBe(watch);
        }
        // Its key listener is gone with it.
        expect(key("Escape")).toEqual({ prevented: 0, stopped: 0 });
      });
    });

  it("any other key is left to the video, and none of the game's own keys is heard while it is open", async () => {
    await inBrowser(async ({ root, open, key }) => {
      await drawn(root);
      await open(withKey(cardOf(root, "road"), "school.watch")[0]!);
      for (const k of [" ", "1", "f", "t", "Tab"]) expect(key(k), k).toEqual({ prevented: 0, stopped: 0 });
      expect(sheets(root).length).toBe(1);
    });
    const main = readFileSync(new URL("../src/main.tsx", import.meta.url), "utf8");
    const keys = main.slice(main.indexOf('document.addEventListener("keydown"'));
    expect(keys.indexOf("if (watchedNow()) return;")).toBeGreaterThan(0);
    expect(keys.indexOf("if (watchedNow()) return;")).toBeLessThan(keys.indexOf("S.speed ="));
    // It stands right after the question every key is asked first (a field's own keys), and before the first key that acts.
    expect(keys.indexOf("if (watchedNow()) return;")).toBeGreaterThan(keys.indexOf("keyOwnedByField("));
    expect(keys.indexOf("if (watchedNow()) return;")).toBeLessThan(keys.indexOf('ev.key === "Escape"'));
  });

  it("opening, watching and closing leave the game's speed and its clock alone", async () => {
    await inBrowser(async ({ root, open, click }) => {
      await drawn(root);
      for (const speed of [0, 2, 4]) {
        S.speed = speed;
        const t = g.w.t;
        await open(withKey(cardOf(root, "road"), "school.watch")[0]!);
        expect([S.speed, g.w.t]).toEqual([speed, t]);
        click(byKey(sheets(root)[0]!, "back.close"));
        await settle();
        expect([S.speed, g.w.t]).toEqual([speed, t]);
      }
    });
  });

  it("a video that won't load: Julia's line in its place, and the way back works", async () => {
    await inBrowser(async ({ root, open, click, focused }) => {
      await drawn(root);
      const watch = withKey(cardOf(root, "road"), "school.watch")[0]!;
      await open(watch);
      expect(sheets(root)[0]!.textContent).not.toContain(SCHOOL.watchFailed);
      const v = videos(root)[0]!;
      press(v, v.listeners.has("error") ? "error" : "Error");
      await settle();
      expect(videos(root)).toEqual([]);
      expect(sheets(root)[0]!.textContent).toContain(SCHOOL.watchFailed);
      expect(faults(root)).toEqual([]);
      click(byKey(sheets(root)[0]!, "back.close"));
      await settle();
      expect(sheets(root)).toEqual([]);
      await new Promise((r) => setTimeout(r, 90));
      expect(focused()).toBe(watch);
      // Opened again, it tries the video again.
      await open(watch);
      expect(videos(root).length).toBe(1);
    });
  });

  it("the School's end is the video's: a lesson started or the School closed leaves none open, then or later", async () => {
    await inBrowser(async ({ root }) => {
      for (const end of [() => void startLesson("what-a-load-is"), closeSchool]) {
        openSchool();
        await drawn(root);
        openWatch(5);
        await settle();
        expect(sheets(root).length).toBe(1);
        end();
        await settle();
        expect(sheets(root)).toEqual([]);
        if (running()) leaveLesson();
        openSchool();
        await settle();
        expect(watchedNow()).toBeNull();
      }
    });
  });

  it("nothing in it is wider than a phone 375 wide: the sheet keeps to its scrim, the video to the sheet, the buttons wrap", () => {
    const page = readFileSync(new URL("../src/page.html", import.meta.url), "utf8");
    const rule = (sel: string): string => new RegExp(`^\\s*${sel.replace(/[.]/g, "\\.")} \\{([^}]*)\\}`, "m").exec(page)![1]!;
    expect(rule(".watchsheet")).toMatch(/width: min\(100%,/);
    expect(rule(".watchsheet")).toContain("box-sizing: border-box");
    expect(rule(".watchvideo")).toContain("width: 100%");
    expect(rule(".watchvideo")).toContain("aspect-ratio: 16 / 9");
    expect(rule(".watchtitle")).toContain("overflow-wrap: anywhere");
    expect(rule(".watchrow")).toContain("flex-wrap: wrap");
    for (const s of [".watchsheet", ".watchvideo", ".watchrow", ".watchscrim"]) expect(rule(s), s).not.toMatch(/min-width: [1-9]|white-space: nowrap/);
  });
});

describe("the new lines", () => {
  it("are whole sentences with no long dash, and none promises anything about money", () => {
    for (const s of [SCHOOL.watchNote, SCHOOL.watchFailed, helpLine("school.watch", "The road")!]) {
      expect(s).toMatch(/^[A-Z].*\.$/);
      expect(s).not.toMatch(/[–—]/);
      expect(s).not.toMatch(/\b(earn|profit|price|token|FD)\b/i);
    }
  });
});

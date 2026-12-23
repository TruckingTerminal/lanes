import "./seed.js";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import { afterEach, describe, expect, it } from "vitest";
import { helpLine } from "../src/helplines.js";
import { S } from "../src/state.js";
import { Guide } from "../src/ui/panels/Guide.js";
import { menuRows } from "../src/ui/TopBar.js";
import { openWiki, setWikiBase, WIKI_WINDOW, wikiBase, wikiLinkProps, wikiUrl } from "../src/wikilink.js";
import { faults } from "./helpguard.js";
import { all, draw, press, settle, withMiniDom } from "./minidom.js";

/**
 * The game's ways into the wiki (wikilink.ts): the menu's Wiki, the door at the head of Help and each Guide page's "Read
 * the full article", each opening the wiki in its one named window; and, in a build that doesn't know where the wiki is,
 * the menu's Wiki opening Help and the others not shown.
 */
const savedBase = wikiBase();
const savedPage = S.guidePage;
afterEach(() => {
  setWikiBase(savedBase);
  S.guidePage = savedPage;
});

describe("the wiki's address", () => {
  it("is the folder the build gives, an article's page in it, or none", () => {
    setWikiBase("wiki/");
    expect(wikiUrl()).toBe("wiki/index.html");
    expect(wikiUrl("fuel")).toBe("wiki/fuel.html");
    expect(wikiUrl("board", "how-a-round-clears")).toBe("wiki/board.html#how-a-round-clears");
    setWikiBase("");
    expect(wikiUrl("fuel")).toBeNull();
    expect(wikiLinkProps("fuel")).toBeNull();
  });

  it("opens in one named window, the same one each time, and brings it forward", () => {
    setWikiBase("wiki/");
    const calls: [string, string][] = [];
    let focused = 0;
    const g = globalThis as Record<string, unknown>;
    const had = "window" in g;
    const was = g.window;
    g.window = { open: (url: string, name: string) => (calls.push([url, name]), { focus: () => void focused++ }) };
    try {
      expect(openWiki()).toBe(true);
      expect(openWiki("fuel")).toBe(true);
    } finally {
      if (had) g.window = was;
      else delete g.window;
    }
    expect(calls).toEqual([
      ["wiki/index.html", WIKI_WINDOW],
      ["wiki/fuel.html", WIKI_WINDOW],
    ]);
    expect(WIKI_WINDOW).toBe("lanes-wiki");
    expect(focused).toBe(2);
  });

  it("a link to it is a real link into the named window, opened by script on a plain press only", () => {
    setWikiBase("wiki/");
    const link = wikiLinkProps("fuel")!;
    expect([link.href, link.target]).toEqual(["wiki/fuel.html", "lanes-wiki"]);
    let prevented = false;
    link.onClick({ button: 0, metaKey: true, preventDefault: () => (prevented = true) } as unknown as MouseEvent);
    expect(prevented).toBe(false);
  });
});

describe("the menu's Wiki", () => {
  it("opens the wiki where the build knows it, else Help; each with its line", () => {
    setWikiBase("wiki/");
    const on = menuRows({ fs: false, fsOn: false, backToLive: false }).find((r) => r.key === "wiki")!;
    expect([on.label, on.icon, on.help]).toEqual(["Wiki", "wiki", "menu.wiki"]);
    setWikiBase("");
    const off = menuRows({ fs: false, fsOn: false, backToLive: false }).find((r) => r.key === "wiki")!;
    expect(off.help).toBe("menu.wikiGuide");
    expect(helpLine("menu.wiki", "")).toContain("own window");
    expect(helpLine("menu.wikiGuide", "")).toContain("Help");
  });
});

describe("Help and the wiki", () => {
  it("Help's front: the Wiki door at its head, every control with its line", async () => {
    setWikiBase("wiki/");
    S.guidePage = "home";
    await withMiniDom(async (root) => {
      draw(root, h(Guide, null));
      await settle();
      const door = all(root).find((e) => e.getAttribute("data-help") === "guide.wiki")!;
      expect(door.localName).toBe("a");
      expect([door.getAttribute("href"), door.getAttribute("target")]).toEqual(["wiki/index.html", "lanes-wiki"]);
      expect(all(root).some((e) => e.getAttribute("data-help") === "guide.docs")).toBe(false);
      expect(faults(root)).toEqual([]);
    });
  });

  it("a Guide page: Read the full article, at the article of the same id, with its line", async () => {
    setWikiBase("wiki/");
    S.guidePage = "fuel";
    await withMiniDom(async (root) => {
      draw(root, h(Guide, null));
      await settle();
      const a = all(root).find((e) => e.getAttribute("data-help") === "guide.article")!;
      expect(a.textContent.trim()).toBe("Read the full article");
      expect([a.getAttribute("href"), a.getAttribute("target"), a.getAttribute("data-help-arg")]).toEqual(["wiki/fuel.html", "lanes-wiki", "Fuel"]);
      expect(faults(root)).toEqual([]);
    });
  });

  it("a build that doesn't know the wiki: no door, no full article, the docs link as before", async () => {
    setWikiBase("");
    await withMiniDom(async (root) => {
      S.guidePage = "fuel";
      draw(root, h(Guide, null));
      await settle();
      expect(all(root).some((e) => e.getAttribute("data-help") === "guide.article" || e.getAttribute("data-help") === "guide.wiki")).toBe(false);
      S.guidePage = "home";
      draw(root, h(Guide, null));
      await settle();
      press(all(root).find((e) => e.getAttribute("data-help") === "guide.every")!, "toggle");
      expect(all(root).some((e) => e.getAttribute("data-help") === "guide.docs")).toBe(true);
      expect(faults(root)).toEqual([]);
    });
  });
});

/**
 * Pack W6B's control tables (w6b-shared.ts controls): each control is named the way its screen names it. A row's first
 * cell is ui(an imported value), said(words, the file that types them) with what varies in plain words after, or a
 * lower-case description with no quotes. ui() never takes a typed string; said()'s words are found verbatim in its file.
 */
const SRC = fileURLToPath(new URL("../src/", import.meta.url));
function w6bLabelFaults(): string[] {
  const out: string[] = [];
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}${e.name}/`) : e.name.endsWith(".ts") ? [`${dir}${e.name}`] : []));
  const files = walk(`${SRC}wiki/`).filter((f) => !f.endsWith("w6b-shared.ts") && readFileSync(f, "utf8").includes("w6b-shared.js"));
  if (!files.length) out.push("no file uses w6b-shared.ts");
  for (const f of files) {
    const s = readFileSync(f, "utf8");
    const at = f.slice(SRC.length);
    for (const m of s.matchAll(/\bui\(\s*["'`]/g)) out.push(`${at}: ui() given a typed string at ${m.index}`);
    for (const m of s.matchAll(/\bsaid\(([^)]*)\)/g)) {
      const x = /^\s*"((?:[^"\\]|\\.)*)"\s*,\s*"([^"]+)"\s*$/.exec(m[1]!);
      if (!x) {
        out.push(`${at}: said(${m[1]}) is not said("words", "file")`);
        continue;
      }
      const words = JSON.parse(`"${x[1]}"`) as string;
      let file = "";
      try {
        file = readFileSync(`${SRC}${x[2]}`, "utf8");
      } catch {
        out.push(`${at}: said("${words}") names ${x[2]}, which isn't there`);
        continue;
      }
      if (!file.includes(words)) out.push(`${at}: "${words}" is not in ${x[2]}`);
    }
    for (const m of s.matchAll(/^[ \t]*\[[ \t]*(.+?),[ \t]*"[a-z][\w.]*"(?:,[ \t]*"[^"]*")?[ \t]*\],?$/gm)) {
      const cell = m[1]!;
      if (/^(ui|said)\(/.test(cell) || /^`\$\{(ui|said)\(/.test(cell)) continue;
      if (/^["`][a-z]/.test(cell) && !/["“”]/.test(cell.slice(1, -1).replace(/\$\{[^}]*\}/g, ""))) continue;
      out.push(`${at}: a control typed by hand: ${cell}`);
    }
  }
  return out;
}

describe("pack W6B's control tables", () => {
  it("name each control from the game's own words, or describe it in lower case", () => {
    expect(w6bLabelFaults()).toEqual([]);
  });
});

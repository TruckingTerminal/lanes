import "./seed.js";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { h } from "preact";
import ts from "typescript";
import { afterEach, describe, expect, it } from "vitest";
import { hubs } from "@lanes/data";
import { FIRST_ENTRY, INTEL, LOGIN } from "../src/copy.js";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { helpLine, isHelpKey } from "../src/helplines.js";
import { COURSES, lessonById } from "../src/school/catalog.js";
import { S } from "../src/state.js";
import { Guide } from "../src/ui/panels/Guide.js";
import { logoFoot, TitleLine } from "../src/ui/TitleLine.js";
import { herLine, LINE_WORDS } from "../src/ui/Walkthrough.js";
import { walkSteps } from "../src/walkthrough.js";
import { COVERAGE } from "../src/wiki/coverage.js";
import { glossary } from "../src/wiki/glossary.js";
import { OUTLINE } from "../src/wiki/outline.js";
import { renderWiki, buildWiki } from "../src/wiki/site.js";
import { setWikiBase, WIKI_WINDOW, wikiBase } from "../src/wikilink.js";
import { GAME_RUN } from "./gamerun.js";
import { faults } from "./helpguard.js";
import { all, draw, settle, withMiniDom } from "./minidom.js";

/**
 * Round story1: the story behind the world, a sentence or two in a handful of places and the whole of it in one wiki
 * article. Each place holds its line and its limit; none names a year, a culprit, a city, the token or money, or
 * frightens; and the page no longer calls the game's own companies AI fleets.
 */

const ID = "the-story-so-far";
const words = (s: string): number => s.split(/\s+/).filter(Boolean).length;
const strip = (html: string): string => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").replace(/ ([.,?])/g, "$1").trim();
const src = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

const welcome = (cfg = GAME_CONFIG): string => walkSteps(cfg, "Dallas").find((s) => s.id === "welcome")!.say[0]!;
const schoolStep = (): string => {
  const st = lessonById("what-a-load-is")!.steps[0]! as { kind: string; say: unknown };
  expect(st.kind).toBe("say");
  expect(typeof st.say).toBe("string");
  return st.say as string;
};
const introBeat = (): string => FIRST_ENTRY.intro.find((b) => /Machines/.test(b))!;
const guideStart = (cfg = GAME_CONFIG): string => guidePages(cfg).find((g) => g.id === "start")!.html;
const guideStory = (cfg = GAME_CONFIG): string => strip(/<p>(There's a story behind.*?)<\/p>/.exec(guideStart(cfg))![1]!);
const built = buildWiki(GAME_CONFIG);
const article = (cfg = GAME_CONFIG) => (cfg === GAME_CONFIG ? built : buildWiki(cfg)).pages.find((p) => p.article.id === ID)!;
const term = () => glossary(GAME_CONFIG).find((t) => t.id === "the-wipe")!;

const savedBase = wikiBase();
const savedPage = S.guidePage;
afterEach(() => {
  setWikiBase(savedBase);
  S.guidePage = savedPage;
});

describe("the title screen's line", () => {
  it("is the owner's, word for word", () => {
    expect(LOGIN.line).toBe("The fleets went dark. The freight didn't.");
  });

  it("is on the title once, under the logo, and takes no press", async () => {
    const app = src("ui/App.tsx");
    expect(app.match(/<TitleLine \/>/g)?.length).toBe(1);
    expect(app.indexOf("<TitleScene />\n      <TitleLine />")).toBeGreaterThan(0);
    expect(/\.titleline \{[^}]*pointer-events: none/.test(src("page.html"))).toBe(true);
    await withMiniDom(async (root) => {
      draw(root, h(TitleLine, null));
      await settle();
      const line = all(root).find((e) => e.getAttribute("class") === "titleline")!;
      expect(line.localName).toBe("p");
      expect(line.textContent.trim()).toBe(LOGIN.line);
    });
  });

  it("stands at the logo's foot at a phone's width and a laptop's, above the buttons", () => {
    // App.tsx draws the logo 10 of the painting's pixels down, 176/4 of them high, at the scale that covers the width.
    expect(logoFoot(1280, 1)).toBe(270);
    expect(logoFoot(375, 3)).toBe(90);
    expect(logoFoot(375, 2)).toBe(81);
    expect(src("ui/App.tsx")).toContain("const scale = Math.max(1, Math.ceil(W / TITLE_FRAME_W));");
    expect(src("ui/App.tsx")).toContain("Math.round((cw - w) / 2), 10 * scale, w, h)");
    // The buttons begin 96 px from the foot, and as many as 190 with a second row.
    expect(logoFoot(375, 3) + 40).toBeLessThan(812 - 190);
    expect(logoFoot(1280, 1) + 45).toBeLessThan(800 - 190);
  });
});

describe("Julia's introduction, her welcome and the School's first step", () => {
  it("the introduction gives the story one beat, second, in its 28 words, and goes on to choosing a home", () => {
    expect(FIRST_ENTRY.intro.indexOf(introBeat())).toBe(1);
    expect(FIRST_ENTRY.intro.filter((b) => /machines|hack/i.test(b)).length).toBe(1);
    expect(words(introBeat())).toBeLessThanOrEqual(28);
    expect(FIRST_ENTRY.intro.at(-1)).toMatch(/pick a home city\.$/);
  });

  it("the welcome says where she has been since, inside what shows before the fold", () => {
    for (const cfg of [GAME_CONFIG, GAME_RUN]) {
      const { line } = herLine(walkSteps(cfg, "Dallas").find((s) => s.id === "welcome")!.say);
      expect(words(line)).toBeLessThanOrEqual(LINE_WORDS);
      expect(line).toContain("until a machine took over my desk");
      expect(line).toContain("the machines forgot everything, and it turned out I hadn't");
      expect(line).toContain("now I run operations for you");
    }
  });

  it("the first lesson of the first course opens with why there's freight and hardly anyone to haul it, in 60 words", () => {
    expect(COURSES[0]!.lessons[0]!.id).toBe("what-a-load-is");
    const s = schoolStep();
    expect(words(s)).toBeLessThanOrEqual(60);
    expect(s).toContain("People call it the Wipe.");
    expect(s).toMatch(/still need loads moved, but hardly anyone is left who knows how to do it/);
    // Once in the lesson: the next step is what a load is.
    const next = lessonById("what-a-load-is")!.steps[1]! as { say: string };
    expect(next.say).toMatch(/^A load is one job/);
  });
});

describe("the wiki's article", () => {
  it("is planned first in Getting started, in the coverage list, and written", () => {
    expect(OUTLINE.filter((o) => o.section === "start")[0]!.id).toBe(ID);
    expect(COVERAGE.filter((c) => c.articles.includes(ID)).map((c) => c.name)).toContain("The title's line under the logo");
    for (const cfg of [GAME_CONFIG, GAME_RUN]) {
      const b = cfg === GAME_CONFIG ? built : buildWiki(cfg);
      expect(b.problems).toEqual([]);
      const first = b.pages.filter((p) => p.section.id === "start")[0]!;
      expect([first.article.id, first.article.title, first.standIn, first.future]).toEqual([ID, "The story so far", false, false]);
    }
  });

  it("tells the story in 250 to 350 words, in its order", () => {
    for (const cfg of [GAME_CONFIG, GAME_RUN]) {
      const a = article(cfg);
      expect(a.heads.map((x) => x.text)).toEqual(["Before", "The night", "The ruling", "Now", "What it means for you", "Read next"]);
      const text = strip(a.html.replace(/<span class="def"[^>]*>.*?<\/span>/gs, ""));
      expect(words(text)).toBeGreaterThanOrEqual(250);
      expect(words(text)).toBeLessThanOrEqual(350);
      for (const s of ["For years, machines ran trucking.", "backups and all", "People call it the Wipe.", "New authority goes only to companies run by a person.", "Every truck now answers to a human.", "The freight never stopped.", "You're one of the first."]) expect(text).toContain(s);
    }
  });

  it("says who runs the other companies in each kind of world", () => {
    const live = strip(article().html);
    expect(GAME_CONFIG.population.humansOnly?.enabled).toBe(true);
    expect(live).toContain("In the shared world, every trucking company belongs to a player");
    expect(live).toContain("A test world is your own private place to practice. The other companies in it are the game's own");
    const run = strip(article(GAME_RUN).html);
    expect(run).not.toContain("belongs to a player");
    expect(run).toContain("The game also runs some companies of its own in this world.");
  });

  it("the glossary has the Wipe, and the front page and the article on a world of players link to it", () => {
    expect([term().word, term().article, term().heading]).toEqual(["The Wipe", ID, "the-night"]);
    expect(article().heads.some((x) => x.id === "the-night")).toBe(true);
    const files = renderWiki({ themes: src("themes.css"), cfg: GAME_CONFIG }).files;
    expect(/<p class="lede">(.*?)<\/p>/.exec(files["index.html"]!)![1]).toContain(`<a href="${ID}.html">The story so far</a>`);
    expect(files["a-world-of-players.html"]).toMatch(new RegExp(`<article class="body">[\\s\\S]*href="${ID}\\.html"[\\s\\S]*</article>`));
    expect(files["glossary.html"]).toContain('id="t-the-wipe"');
  });
});

describe("the Guide's first page", () => {
  it("has the story in a paragraph, with a link to the article in the wiki's window, and its help line", async () => {
    setWikiBase("wiki/");
    expect(guideStory()).toMatch(/The story so far tells the rest\.$/);
    expect(words(guideStory())).toBeLessThanOrEqual(80);
    expect(guideStory()).toContain("In a test world, the other companies are the game's own, there for you to practice against.");
    S.guidePage = "start";
    await withMiniDom(async (root) => {
      draw(root, h(Guide, null));
      await settle();
      expect(faults(root)).toEqual([]);
    });
    expect(guideStart()).toContain(`<a href="wiki/${ID}.html" target="${WIKI_WINDOW}" data-help="guide.story">`);
    expect(isHelpKey("guide.story")).toBe(true);
    expect(helpLine("guide.story", "")!.length).toBeLessThanOrEqual(140);
  });

  it("leaves the link and its sentence out where the build has no wiki, or the wiki has no such page", () => {
    for (const set of [() => setWikiBase(""), () => setWikiBase("wiki/", ["fuel"])]) {
      set();
      expect(guideStart()).not.toContain("The story so far");
      expect(guideStory()).toMatch(/there for you to practice against\.$/);
    }
  });
});

describe("what the story never says", () => {
  const lines = (): Record<string, string> => ({
    title: LOGIN.line,
    introduction: introBeat(),
    // Her welcome up to where the lease begins.
    welcome: welcome().slice(0, welcome().indexOf("My clipboard")),
    School: schoolStep(),
    Guide: guideStory(),
    term: term().def,
    article: strip(article().html.replace(/<span class="def"[^>]*>.*?<\/span>/gs, "")),
    "article, a world of the game's companies": strip(article(GAME_RUN).html.replace(/<span class="def"[^>]*>.*?<\/span>/gs, "")),
    summary: article().article.summary,
    help: helpLine("guide.story", "")!,
  });

  it("no year and no date", () => {
    for (const [where, s] of Object.entries(lines())) {
      expect(s.length, where).toBeGreaterThan(20);
      expect(s, where).not.toMatch(/\d/);
      expect(s, where).not.toMatch(/\b(nineties|twenties|thirties|forties|century|decade|January|February|April|June|July|August|September|October|November|December)\b/i);
    }
  });

  it("no culprit, no city, no token or money, nothing frightening, and no long dash", () => {
    const never = /\bEMP\b|driverless|robot|uprising|apocalypse|terroris|foreign|\bcountry\b|government|enemy|\bkill|\bdied\b|\bdead\b|injur|\bcrash|\bwar\b|\bFD\b|\btoken\b|crypto|\bmoney\b|\bprices?\b|\bprofit|dollar|\bcit(y|ies)\b|—|–/i;
    for (const [where, s] of Object.entries(lines())) {
      expect(s.match(never)?.[0], where).toBeUndefined();
      for (const hub of hubs) expect(s.includes(hub.name), `${where}: ${hub.name}`).toBe(false);
    }
  });
});

describe("the game's own companies", () => {
  /** Every string a source file holds, comments left out: literals, the parts of templates, and text in JSX. */
  const strings = (file: string, text: string): string[] => {
    const out: string[] = [];
    const walk = (n: ts.Node): void => {
      if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n) || ts.isJsxText(n)) out.push(n.text);
      ts.forEachChild(n, walk);
    };
    walk(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS));
    return out;
  };
  const root = fileURLToPath(new URL("../src/", import.meta.url));
  const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
  const all = files.map((f) => ({ f, said: strings(f, readFileSync(root + f, "utf8")) }));

  it("no text a player reads says AI fleet, in the page, the Guide or the wiki", () => {
    expect(files.length).toBeGreaterThan(300);
    expect(all.flatMap((x) => x.said.filter((s) => /\bAI[- ](run )?fleets?\b/i.test(s)).map((s) => `${x.f}: ${s.slice(0, 80)}`))).toEqual([]);
    expect(src("page.html")).not.toMatch(/\bAI fleet/i);
  });

  it("nor AI company, carrier or broker, but in the three files another round is changing", () => {
    // These say it only in a world the page doesn't run (population.humansOnly off); worded by the producer at the join.
    const later = ["wiki/articles/start/worlds.ts", "wiki/articles/reference/one-fair-world.ts", "guide/start.ts"];
    const old = /\bAI (compan|carrier|broker|ones\b|column)|\b(the|an) AI\b/;
    expect(all.filter((x) => !later.includes(x.f)).flatMap((x) => x.said.filter((s) => old.test(s)).map((s) => `${x.f}: ${s.slice(0, 80)}`))).toEqual([]);
  });

  it("Intel and the city's trucks mark them Game-run, and the wiki names the mark", () => {
    expect(INTEL.ai).toBe("Game-run");
    expect(src("ui/CityPane.tsx")).toContain("<th>Game-run</th>");
    const page = (id: string) => strip(built.pages.find((p) => p.article.id === id)!.html);
    expect(page("intel")).toContain("which are marked Game-run");
    expect(page("reading-the-market")).toContain("the Game-run column");
    expect(page("who-else-is-out-there")).toContain("Player or Game-run");
  });
});

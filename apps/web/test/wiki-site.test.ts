import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { renderDocs } from "../src/docs.js";
import { GAME_CONFIG, RULESET } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { search, type SearchIndex } from "../src/wiki/search.js";
import { buildWiki, pageFiles, renderWiki, searchIndex } from "../src/wiki/site.js";
// @ts-expect-error: a plain script, no types
import { writeWiki } from "../wiki-build.mjs";

/** The wiki as built: every page written, each in its place in the reading order, its search and its glossary boxes. */
const themes = readFileSync(new URL("../src/themes.css", import.meta.url), "utf8");
let out = "";
let written: { files: string[]; problems: string[]; pending: string[]; notes: string[] };
const read = (f: string) => readFileSync(join(out, f), "utf8");

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "lanes-wiki-"));
  written = await writeWiki(out);
}, 60_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("the wiki's build", () => {
  it("writes every page, the stylesheet, the script and the search index", () => {
    const { pages, moved } = buildWiki(GAME_CONFIG);
    const want = [...pageFiles(pages, moved), "wiki.css", "wiki.js", "search-index.js"].sort();
    expect([...written.files].sort()).toEqual(want);
    expect(written.problems).toEqual([]);
    for (const f of want) expect(read(f).length, f).toBeGreaterThan(100);
  });

  it("an article page: breadcrumbs, its section open at the side, contents, previous and next, the ruleset stamp", () => {
    const html = read("fuel.html");
    expect(html).toContain('<p class="crumbs"><a href="index.html">Wiki</a>');
    expect(html).toContain('<a href="section-market.html">Loads and the market</a>');
    expect(html).toContain('<a href="fuel.html" aria-current="page">Fuel</a>');
    expect(html).toMatch(/rel="prev"[^>]*>|href="[a-z-]+\.html" rel="prev"/);
    expect(html).toContain('rel="next"');
    expect(html).toContain(RULESET);
    expect(html).toContain('<link rel="stylesheet" href="wiki.css">');
    expect(html).toContain('<script src="wiki.js" defer></script>');
    const ex = read("what-a-load-is.html");
    expect(ex).toContain('class="toc toc-side"');
    expect(ex).toContain('<a href="#who-is-who">Who is who</a>');
    expect(ex).not.toContain('rel="prev"');
  });

  it("links resolve to pages and headings that exist, with the article's title when none is given", () => {
    const ex = read("what-a-load-is.html");
    expect(ex).toContain('<a href="load-board.html">how a round clears</a>');
    expect(read("load-board.html")).toContain('id="how-a-round-clears"');
    expect(read("questions.html")).toContain('<a href="worlds.html">The live world and test worlds</a>');
    for (const f of written.files.filter((x) => x.endsWith(".html")))
      for (const m of read(f).matchAll(/href="([a-z0-9-]+)\.html(?:#([^"]+))?"/g)) {
        expect(written.files, `${f} → ${m[1]}`).toContain(`${m[1]}.html`);
        if (m[2]) expect(read(`${m[1]}.html`), `${f} → ${m[1]}#${m[2]}`).toContain(`id="${m[2]}"`);
      }
  });

  it("a glossary term's first use in a part shows its definition; later ones are plain", () => {
    const { pages, terms } = buildWiki(GAME_CONFIG);
    const ex = pages.find((p) => p.article.id === "what-a-load-is")!.html;
    const carrier = terms.find((t) => t.id === "carrier")!;
    const opening = ex.split(/(?=<h2[\s>])/)[0]!;
    expect(opening.match(/<button type="button" class="term"[^>]*>carrier<\/button>/g)?.length).toBe(1);
    // Its article (who-moves-freight) isn't written yet; the example stands in for it.
    expect(opening).toContain(`${carrier.def.replace(/'/g, "'")} <a href="what-a-load-is.html">More</a>`);
    const who = ex.split(/(?=<h2[\s>])/).find((x) => x.includes('id="who-is-who"'))!;
    expect(who.match(/class="term"[^>]*>Carrier</g)?.length).toBe(1);
    expect(who).toContain('<span class="termlater">carrier</span>');
  });

  it("search finds titles, headings and text, and opens at the heading", () => {
    const ix = new Function(`const window = {}; ${read("search-index.js")}; return window.__WIKI_INDEX__;`)() as SearchIndex;
    expect(ix.articles.length).toBe(buildWiki(GAME_CONFIG).pages.length);
    const fuel = search(ix, "fuel");
    expect(fuel[0]!.article).toBe("fuel");
    const round = search(ix, "how a round clears");
    expect(round[0]).toMatchObject({ article: "load-board", heading: "how-a-round-clears" });
    const who = search(ix, "who is who");
    expect(who[0]).toMatchObject({ article: "what-a-load-is", heading: "who-is-who" });
    expect(search(ix, "deadhead").some((h) => h.article === "glossary")).toBe(true);
    expect(search(ix, "zzzqqq")).toEqual([]);
    // The glossary's boxes are not searched as the article's own words.
    expect(searchIndex(buildWiki(GAME_CONFIG).pages).parts.some(([, , , t]) => t.includes("More Read more"))).toBe(false);
  });

  it("the stylesheet is the game's house theme and fonts, reads on a phone and prints", () => {
    const css = read("wiki.css");
    expect(css).toContain(':root, [data-theme="sunset"]{--bg-primary:#1a1220');
    expect(css).toContain("@media (max-width: 860px)");
    expect(css).toContain("@media print");
    expect(read("index.html")).toContain("family=Pixelify+Sans");
  });

  it("the script names its window so the game reuses it", () => {
    expect(read("wiki.js")).toContain('"lanes-wiki"');
  });

  it("the home page lists every section with articles; the docs page sends the reader to the wiki", () => {
    const home = read("index.html");
    expect(home).toContain('<a href="section-from-zero.html">Trucking from zero</a>');
    expect(home).toContain('href="glossary.html"');
    expect(home).not.toContain("A future season");
    const docs = renderDocs();
    expect(docs).toContain('location.replace("wiki/"');
    for (const g of guidePages(GAME_CONFIG)) expect(docs).toContain(`href="wiki/${g.id}.html"`);
  });
});

describe("a future season", () => {
  it("an article marked future: a banner on it, a badge at the side and in search, a line on the home page", async () => {
    vi.resetModules();
    vi.doMock("../src/wiki/articles/index.js", async () => {
      const real = await vi.importActual<typeof import("../src/wiki/articles/index.js")>("../src/wiki/articles/index.js");
      const kit = await vi.importActual<typeof import("../src/wiki/kit.js")>("../src/wiki/kit.js");
      const extra = () => kit.article({ id: "next-thing", section: "reference", title: "The next thing", summary: "What the next thing will be.", level: "game", future: true, body: [kit.h2("What it is"), kit.p("Soon.")] });
      return { ...real, writtenSources: () => [...real.writtenSources(), extra] };
    });
    const site = await import("../src/wiki/site.js");
    const { files, problems } = site.renderWiki({ themes });
    expect(problems).toEqual([]);
    const page = files["next-thing.html"]!;
    expect(page).toContain('<p class="future" role="note">Coming in a future season. Not in the game yet; details may change before it ships.</p>');
    expect(page).toContain('The next thing <span class="badge">Future season</span></a>');
    expect(files["index.html"]).toContain('<h2>A future season</h2><p class="muted">Designed and written up, not in the game yet: <a href="next-thing.html">The next thing</a>.');
    expect(files["fuel.html"]).not.toContain('class="future"');
    const ix = new Function(`const window = {}; ${files["search-index.js"]}; return window.__WIKI_INDEX__;`)() as SearchIndex;
    expect(search(ix, "next thing")[0]).toMatchObject({ article: "next-thing", future: true });
    vi.doUnmock("../src/wiki/articles/index.js");
  });

  it("a section marked future marks every article in it, and the home page lists it apart", async () => {
    vi.resetModules();
    vi.doMock("../src/wiki/sections.js", async () => {
      const real = await vi.importActual<typeof import("../src/wiki/sections.js")>("../src/wiki/sections.js");
      const SECTIONS: import("../src/wiki/sections.js").SectionDef[] = [...real.SECTIONS, { id: "someday", title: "Someday", blurb: "Not yet.", future: true }];
      const sectionOf = (id: string) => SECTIONS.find((s) => s.id === id);
      return { ...real, SECTIONS, sectionOf, sectionFuture: (id: string) => sectionOf(id)?.future === true };
    });
    vi.doMock("../src/wiki/articles/index.js", async () => {
      const real = await vi.importActual<typeof import("../src/wiki/articles/index.js")>("../src/wiki/articles/index.js");
      const kit = await vi.importActual<typeof import("../src/wiki/kit.js")>("../src/wiki/kit.js");
      const extra = () => kit.article({ id: "later-one", section: "someday" as never, title: "Later one", summary: "Later.", level: "game", body: kit.p("Soon.") });
      return { ...real, writtenSources: () => [...real.writtenSources(), extra] };
    });
    const site = await import("../src/wiki/site.js");
    const { files, problems } = site.renderWiki({ themes });
    expect(problems).toEqual([]);
    expect(files["later-one.html"]).toContain('<p class="future" role="note">');
    expect(files["later-one.html"]).toContain('<a href="section-someday.html">Someday</a> <span class="badge">Future season</span></summary>');
    expect(files["index.html"]).toContain('not in the game yet: <a href="section-someday.html">Someday</a>.');
    expect(files["index.html"]).toContain('<section class="card future">');
    expect(files["section-someday.html"]).toContain('<p class="future" role="note">');
    vi.doUnmock("../src/wiki/sections.js");
    vi.doUnmock("../src/wiki/articles/index.js");
  });
});

describe("the writers' packs", () => {
  it("a pack's article takes its stand-in's place; the old address leads there; a link to an article not written yet is listed", async () => {
    vi.resetModules();
    vi.doMock("../src/wiki/articles/index.js", async () => {
      const real = await vi.importActual<typeof import("../src/wiki/articles/index.js")>("../src/wiki/articles/index.js");
      const kit = await vi.importActual<typeof import("../src/wiki/kit.js")>("../src/wiki/kit.js");
      const board = () =>
        kit.article({ id: "load-board", section: "market", title: "The load board", summary: "Where loads are posted.", level: "game", body: [kit.p(`See ${kit.link("price-a-bid")} and ${kit.link("fuel", "fuel")}.`)] });
      const pack = { default: [board] };
      return { ...real, PACKS: [pack], writtenSources: () => [...real.ARTICLES, ...real.packArticles(pack)] };
    });
    const site = await import("../src/wiki/site.js");
    const built = site.buildWiki();
    expect(built.problems).toEqual([]);
    const page = built.pages.find((p) => p.article.id === "load-board")!;
    expect(page.standIn).toBe(false);
    expect(page.html).toContain('<span class="soon" title="Still to be written">Price a bid</span>');
    expect(page.html).toContain('<a href="fuel.html">fuel</a>');
    expect(built.pending).toContain("load-board → price-a-bid");
    expect(built.moved.get("board")).toBe("load-board");
    const { files } = site.renderWiki({ themes });
    expect(files["board.html"]).toContain('location.replace("load-board.html"+location.hash)');
    vi.doUnmock("../src/wiki/articles/index.js");
  });

  it("once the wiki is marked complete, a link to an article not written yet fails", async () => {
    vi.resetModules();
    vi.doMock("../src/wiki/outline.js", async () => ({ ...(await vi.importActual<typeof import("../src/wiki/outline.js")>("../src/wiki/outline.js")), WIKI_COMPLETE: true }));
    const site = await import("../src/wiki/site.js");
    const built = site.buildWiki();
    expect(built.pending).toEqual([]);
    expect(built.problems.some((p) => p.includes("planned and not written"))).toBe(true);
    vi.doUnmock("../src/wiki/outline.js");
  });

  it("a glossary pack's term joins the glossary, and one of the same id replaces the first entry", async () => {
    vi.resetModules();
    const g = await import("../src/wiki/glossary.js");
    const before = g.glossary(GAME_CONFIG).length;
    g.GLOSSARY_PACKS.push({ terms: (): import("../src/wiki/glossary.js").Term[] => [
      { id: "bill-of-lading", word: "Bill of lading", def: "The paper that says what is in the trailer.", article: "life-of-a-load" },
      { id: "deadhead", word: "Deadhead", def: "Miles driven empty.", article: "lanes-and-empty-miles" },
    ] });
    const of = g.glossaryOf(GAME_CONFIG);
    expect(of.terms.length).toBe(before + 1);
    expect(of.terms.find((t) => t.id === "deadhead")!.def).toBe("Miles driven empty.");
    expect(of.replaced).toEqual(["deadhead"]);
    g.GLOSSARY_PACKS.push({ more: [{ id: "deadhead", word: "Deadhead", def: "Again.", article: "lanes-and-empty-miles" }] });
    expect(g.glossaryOf(GAME_CONFIG).problems).toEqual(['Two glossary packs give the term "deadhead"']);
    g.GLOSSARY_PACKS.length = 0;
    vi.resetModules();
  });
});

describe("the site's figures", () => {
  it("are the game's: the stamp names the ruleset the game runs", () => {
    const { files } = renderWiki({ themes, build: "abc1234" });
    expect(files["index.html"]).toContain(`<span class="stamp">${RULESET}</span>, build <span class="stamp">abc1234</span>`);
  });
});

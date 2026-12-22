import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../src/game.js";
import { COVERAGE } from "../src/wiki/coverage.js";
import { OUTLINE, planned, WIKI_COMPLETE } from "../src/wiki/outline.js";
import { buildWiki } from "../src/wiki/site.js";

/**
 * What the wiki covers (wiki/coverage.ts): every screen the help-line guard tests walk, every engine system, the data
 * package and every config section, each naming planned articles; a future-season entry's articles carry the mark. The
 * writers' list is printed: what a Guide page stands in for so far, and what is still to be written.
 */
const built = buildWiki(GAME_CONFIG);
const byId = new Map(built.pages.map((p) => [p.article.id, p]));

/** The screens the help-line guard tests walk, by the names they give them. */
function guardedScreens(): string[] {
  const dir = new URL("./", import.meta.url);
  return readdirSync(dir)
    .filter((f) => /^help-lines.*\.test\.ts$/.test(f))
    .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/^\s*(?:\{\s*)?name: "([^"]+)",/gm)].map((m) => m[1]!));
}

/** The config's sections, by name (the keys of the economy config's top level). */
const configSections = (): string[] => Object.keys(GAME_CONFIG);

describe("the wiki's coverage", () => {
  it("every entry names articles that are planned or written, or says why it isn't for players", () => {
    for (const c of COVERAGE) {
      if (c.nfp) {
        expect(c.articles, c.name).toEqual([]);
        continue;
      }
      expect(c.articles.length, c.name).toBeGreaterThan(0);
      for (const id of c.articles) expect(byId.has(id) || planned(id) !== undefined, `${c.kind} ${c.name} → ${id}`).toBe(true);
    }
  });

  it("every screen the help-line guard walks has an entry", () => {
    const screens = guardedScreens();
    expect(screens.length).toBeGreaterThan(60);
    const names = COVERAGE.filter((c) => c.kind === "screen").map((c) => c.name);
    expect(screens.filter((s) => !names.some((n) => s === n || s.startsWith(n)))).toEqual([]);
  });

  it("every section of the config has an entry", () => {
    const names = new Set(COVERAGE.filter((c) => c.kind === "config").map((c) => c.name));
    expect(configSections().filter((k) => !names.has(k))).toEqual([]);
  });

  it("names are unique", () => {
    const names = COVERAGE.map((c) => `${c.kind}:${c.name}`);
    expect(new Set(names).size).toBe(names.length);
  });

  it("a future-season entry's articles carry the mark, and the Back Lot is one", () => {
    for (const c of COVERAGE.filter((x) => x.state === "future")) {
      for (const id of c.articles) {
        const page = byId.get(id);
        if (page) expect(page.future, `${c.name} → ${id}`).toBe(true);
        else expect(planned(id)?.section, `${c.name} → ${id}`).toBe("back-lot");
      }
    }
    expect(COVERAGE.filter((c) => c.state === "future").map((c) => c.name)).toContain("backlot");
  });

  it("every planned article some entry needs is written, once the wiki is complete; until then the writers' list", () => {
    const needed = COVERAGE.filter((c) => !c.nfp);
    const unwritten = (c: (typeof needed)[number]) => c.articles.filter((id) => !byId.has(id));
    const standing = (c: (typeof needed)[number]) => c.articles.filter((id) => byId.get(id)?.standIn);
    const todo = needed.filter((c) => unwritten(c).length > 0);
    const standIn = needed.filter((c) => unwritten(c).length === 0 && standing(c).length > 0);
    const written = new Set(built.pages.filter((p) => !p.standIn).map((p) => p.article.id));
    console.info(
      `Wiki coverage: ${needed.length} entries for players, ${COVERAGE.length - needed.length} not for players. ` +
        `Planned articles: ${OUTLINE.length}, written ${OUTLINE.filter((o) => written.has(o.id)).length}, a Guide page standing in for ${built.pages.filter((p) => p.standIn).length}.\n` +
        `A Guide page stands in for ${standIn.length} entries; ${todo.length} wait for an article still to be written:\n` +
        todo.map((c) => `  ${c.kind} "${c.name}" → ${unwritten(c).join(", ")}${c.state === "future" ? " (future season)" : ""}`).join("\n") +
        (built.pending.length ? `\nLinks and glossary entries to articles still to be written: ${built.pending.length}` : ""),
    );
    if (WIKI_COMPLETE) expect(todo.map((c) => c.name)).toEqual([]);
  });
});

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { economyConfig } from "@lanes/config";
import { describe, expect, it } from "vitest";
import { GAME_CONFIG } from "../src/game.js";
import { guidePages } from "../src/guide.js";
import { packArticles, PACKS, writtenSources } from "../src/wiki/articles/index.js";
import { standIns } from "../src/wiki/articles/standins.js";
import { glossary, GLOSSARY_PACKS, packTerms } from "../src/wiki/glossary.js";
import { fromGuide } from "../src/wiki/kit.js";
import { guideHome, OUTLINE, WIKI_COMPLETE } from "../src/wiki/outline.js";
import { SECTIONS } from "../src/wiki/sections.js";
import { buildWiki, wikiArticles } from "../src/wiki/site.js";

/**
 * The wiki's guards: every article file and every pack is taken in, an article sits in its section's folder under its
 * own id, and every link, heading link and glossary term resolves (a link to a planned article not written yet is
 * listed until the wiki is complete); every Guide page has its place; no figure the config has is typed by hand.
 */
const WIKI = fileURLToPath(new URL("../src/wiki/", import.meta.url));
const DIR = join(WIKI, "articles");
const files = SECTIONS.flatMap((s) => {
  try {
    return readdirSync(join(DIR, s.id))
      .filter((f) => f.endsWith(".ts"))
      .map((f) => ({ section: s.id, id: f.replace(/\.ts$/, ""), path: join(DIR, s.id, f) }));
  } catch {
    return [];
  }
});
const packFiles = readdirSync(DIR).filter((f) => /^pack-[a-z0-9-]+\.ts$/.test(f));
const glossaryFiles = readdirSync(WIKI).filter((f) => /^glossary-[a-z0-9-]+\.ts$/.test(f));
const src = (path: string) => readFileSync(path, "utf8");

describe("the wiki's articles", () => {
  const built = buildWiki(GAME_CONFIG);
  const articles = wikiArticles(GAME_CONFIG);

  it("builds with nothing broken: ids, links, heading links, glossary terms", () => {
    expect(built.problems).toEqual([]);
    if (built.pending.length) console.info(`Links and glossary entries to planned articles not written yet (${built.pending.length}):\n  ${built.pending.join("\n  ")}`);
    if (built.notes.length) console.info(`For the writers:\n  ${built.notes.join("\n  ")}`);
    if (WIKI_COMPLETE) expect(built.pending).toEqual([]);
  });

  it("every article id is unique and its section is in the list", () => {
    const ids = articles.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of articles) expect(SECTIONS.map((s) => s.id), a.id).toContain(a.section);
  });

  it("the outline's ids are unique, well formed, and each in a section of the list", () => {
    const ids = OUTLINE.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const o of OUTLINE) {
      expect(o.id, o.code).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(SECTIONS.map((s) => s.id), o.code).toContain(o.section);
    }
  });

  it("every pack file is taken in with its line, in articles/index.ts or glossary.ts", () => {
    const index = src(join(DIR, "index.ts"));
    for (const f of packFiles) expect(index, `articles/${f}`).toMatch(new RegExp(`import \\* as (\\w+) from "\\./${f.replace(/\.ts$/, "")}\\.js";\\s*PACKS\\.push\\(\\1\\);`));
    expect(PACKS.length).toBe(packFiles.length);
    for (const p of PACKS) expect(packArticles(p).length, "a pack lists its articles").toBeGreaterThan(0);
    const gloss = src(join(WIKI, "glossary.ts"));
    for (const f of glossaryFiles) expect(gloss, f).toMatch(new RegExp(`import \\* as (\\w+) from "\\./${f.replace(/\.ts$/, "")}\\.js";\\s*GLOSSARY_PACKS\\.push\\(\\1\\);`));
    expect(GLOSSARY_PACKS.length).toBe(glossaryFiles.length);
    for (const g of GLOSSARY_PACKS) expect(packTerms(g, GAME_CONFIG).length, "a glossary pack gives its terms").toBeGreaterThan(0);
  });

  it("every article file is taken in (by a pack, the index or the stand-ins), under its own id and its section's folder", async () => {
    expect(readdirSync(DIR).filter((f) => !f.endsWith(".ts")).every((d) => SECTIONS.some((s) => s.id === d)), "every folder is a section").toBe(true);
    const taken = new Set([...writtenSources(), ...standIns(GAME_CONFIG).map((s) => s.source)]);
    for (const f of files) {
      const mod = (await import(f.path)) as Record<string, unknown>;
      const fns = Object.values(mod).filter((v): v is (typeof writtenSources extends () => (infer T)[] ? T : never) => typeof v === "function");
      expect(fns.length, `${f.section}/${f.id}.ts exports its article`).toBeGreaterThan(0);
      for (const fn of fns) {
        expect(taken.has(fn), `${f.section}/${f.id}.ts is in a pack (or articles/index.ts)`).toBe(true);
        const a = fn(GAME_CONFIG);
        expect([a.section, a.id], `${f.section}/${f.id}.ts`).toEqual([f.section, f.id]);
      }
    }
  });

  it("every article has a title, a one-sentence summary and a level", () => {
    for (const a of articles) {
      expect(a.title.trim(), a.id).not.toBe("");
      expect(a.summary.trim().split(/(?<=[.!?])\s+(?=[A-Z])/).length, `${a.id}: one sentence`).toBe(1);
      expect(a.summary, a.id).toMatch(/[.!?]$/);
      expect(["basics", "game", "strategy", "reference"]).toContain(a.level);
    }
  });

  it("every Guide page has its planned article; until it is written, the Guide page stands in for it there", () => {
    for (const g of guidePages(GAME_CONFIG)) {
      const home = guideHome(g.id);
      expect(home, `${g.id} has a planned article`).toBeDefined();
      const page = built.pages.find((p) => p.article.id === home!.id);
      expect(page, `${g.id} → ${home!.id}`).toBeDefined();
      if (!page!.standIn || g.id === "glossary") continue;
      expect(page!.article.body, g.id).toContain(fromGuide(GAME_CONFIG, g.id).html);
      expect(page!.article.title).toBe(g.title);
      expect(page!.section.id).toBe(home!.section);
      if (home!.id !== g.id) expect(built.moved.get(g.id), `${g.id}'s old address`).toBe(home!.id);
    }
  });

  it("the glossary holds every term of the Guide's glossary, once each, and each term's article is written or planned", () => {
    const guideTerms = [...guidePages(GAME_CONFIG).find((g) => g.id === "glossary")!.html.matchAll(/<tr><td>([^<]+)<\/td>/g)].map((m) => m[1]!);
    expect(guideTerms.length).toBeGreaterThan(15);
    const words = glossary(GAME_CONFIG).map((t) => t.word.toLowerCase());
    expect(guideTerms.filter((t) => !words.includes(t.toLowerCase()))).toEqual([]);
    const ids = new Set([...articles.map((a) => a.id), ...built.moved.keys(), ...OUTLINE.map((o) => o.id)]);
    for (const t of glossary(GAME_CONFIG)) expect(ids.has(t.article), `${t.id} → ${t.article}`).toBe(true);
    const tids = glossary(GAME_CONFIG).map((t) => t.id);
    expect(new Set(tids).size).toBe(tids.length);
  });

  it("every term an article uses is in the glossary", () => {
    const ids = new Set(glossary(GAME_CONFIG).map((t) => t.id));
    for (const a of articles) for (const m of a.body.matchAll(/data-term="([^"]*)"/g)) expect(ids.has(m[1]!), `${a.id}: ${m[1]}`).toBe(true);
  });

  it("no figure the config has is typed by hand in an article, a pack or a glossary", () => {
    const out: string[] = [];
    const sources = [
      ...files.map((f) => f.path),
      ...packFiles.map((f) => join(DIR, f)),
      join(DIR, "standins.ts"),
      join(WIKI, "glossary.ts"),
      join(WIKI, "glossarypage.ts"),
      ...glossaryFiles.map((f) => join(WIKI, f)),
    ];
    for (const cfg of [GAME_CONFIG, economyConfig]) {
      const figures = forbidden(cfg);
      for (const path of sources) {
        // Comments may name a figure; the code may not.
        const code = src(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
        for (const [what, re] of figures) if (re.test(code)) out.push(`${path.slice(WIKI.length)}: ${what}`);
      }
    }
    expect([...new Set(out)]).toEqual([]);
  });

  it("the guard catches a figure typed by hand", () => {
    const figures = forbidden(GAME_CONFIG);
    const rate = figures.find(([w]) => w.startsWith("rates.baseRatePerMile"))!;
    expect(rate[1].test(`p("It pays ${GAME_CONFIG.rates.baseRatePerMile} a mile")`)).toBe(true);
    expect(rate[1].test(`p("It pays \${perMile(cfg.rates.baseRatePerMile)} a mile")`)).toBe(false);
  });
});

/** The figures an article must take from the config, each with the ways it could be typed by hand. */
function forbidden(cfg: typeof GAME_CONFIG): [string, RegExp][] {
  const num = (what: string, x: number): [string, RegExp] => {
    const plain = String(x);
    const grouped = Math.abs(x) >= 1000 && Number.isInteger(x) ? [x.toLocaleString("en-US"), plain.replace(/\B(?=(\d{3})+(?!\d))/g, "_")] : [];
    const forms = [plain, ...grouped].map((s) => s.replace(/[.,]/g, "\\$&"));
    return [`${what} (${plain})`, new RegExp(`(?<![\\d.,_$])(?:${forms.join("|")})(?![\\d_]|[.,]\\d)`)];
  };
  const unit = (what: string, x: number, units: string): [string, RegExp] => [`${what} (${x} ${units})`, new RegExp(`(?<![\\d.])${String(x).replace(".", "\\.")} ?(?:${units})\\b`)];
  const share = (what: string, x: number): [string, RegExp] => [`${what} (${Math.round(x * 100)}%)`, new RegExp(`(?<![\\d.])${Math.round(x * 100)} ?%`)];
  return [
    num("rates.baseRatePerMile", cfg.rates.baseRatePerMile),
    num("company.startingGrantFd", cfg.company.startingGrantFd),
    num("insurance.baseAnnualPerTruck", cfg.insurance.baseAnnualPerTruck),
    num("dealerFd.tractor.workhorse", cfg.dealerFd.tractor.workhorse),
    num("dealerFd.tractor.highwayPro", cfg.dealerFd.tractor.highwayPro),
    num("dealerFd.tractor.flagship", cfg.dealerFd.tractor.flagship),
    num("dealerFd.trailer.van", cfg.dealerFd.trailer.van),
    num("insolvency.debtLimitFd", cfg.insolvency.debtLimitFd),
    num("tractors.workhorse.mpg", cfg.tractors.workhorse.mpg),
    num("tractors.highwayPro.mpg", cfg.tractors.highwayPro.mpg),
    num("tractors.flagship.mpg", cfg.tractors.flagship.mpg),
    num("labor.owner.driverPayPerMile", cfg.labor.owner.driverPayPerMile),
    num("costs.npcLeaseShareOfGross", cfg.costs.npcLeaseShareOfGross),
    share("costs.npcLeaseShareOfGross", cfg.costs.npcLeaseShareOfGross),
    unit("hos.avgMph", cfg.hos.avgMph, "mph"),
    unit("hos.drivingHoursPerDay", cfg.hos.drivingHoursPerDay, "h|hours|driving hours"),
    unit("token.payment.termsDays", cfg.token.payment.termsDays, "days"),
    [`token.payment.termsDays (Net ${cfg.token.payment.termsDays})`, new RegExp(`Net ${cfg.token.payment.termsDays}\\b`)],
    unit("fuel.baseFd", cfg.fuel.baseFd, "FD a gallon|FD per gallon|FD/gal"),
  ];
}

import type { EconomyConfig } from "@lanes/config";
import { GAME_CONFIG, RULESET } from "../game.js";
import { writtenSources } from "./articles/index.js";
import { standIns } from "./articles/standins.js";
import { glossaryOf, type Term } from "./glossary.js";
import { FUTURE_BADGE, FUTURE_BANNER, LEVELS, slug, type Article } from "./kit.js";
import { idWords, OUTLINE, planned, WIKI_COMPLETE } from "./outline.js";
import { plain, type SearchIndex } from "./search.js";
import { SECTIONS, sectionOf, type Section } from "./sections.js";
import { FONTS_HREF, wikiCss } from "./style.js";

/**
 * The wiki, built: every written article (articles/index.ts and its packs) and, where a planned article isn't written
 * yet, its stand-in (articles/standins.ts), run on the config the game's world runs on; headings given ids, links and
 * glossary terms resolved, and the site's pages written as static files under dist/site/wiki/ (build.mjs --site, through
 * wiki-build.mjs). Nothing here runs in the reader's browser but what client.ts does.
 */

/** Ids the site's own pages use. */
export const RESERVED = ["index", "search"];
export const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface Head {
  level: 2 | 3 | 4;
  id: string;
  text: string;
}

/** One article, ready to write: its section, whether it's a future season, its body with everything resolved. */
export interface WikiPage {
  article: Article;
  section: Section;
  future: boolean;
  /** A stand-in (a Guide page, the glossary page, the kit's example) rather than a written article. */
  standIn: boolean;
  html: string;
  heads: Head[];
}

export interface Built {
  pages: WikiPage[];
  terms: Term[];
  /** What the guard tests fail on: a broken link or heading link, an unknown term, a bad or duplicate id. */
  problems: string[];
  /** Links, glossary entries and the like that name a planned article not written yet: listed until WIKI_COMPLETE. */
  pending: string[];
  /** Worth a writer's look, never a failure: a written article in another section than the outline's, a term replaced. */
  notes: string[];
  /** Old addresses (a Guide page's id, a replaced stand-in's) and the article each now leads to. */
  moved: Map<string, string>;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Where an article sits in reading order: its section's place, then its place in the outline, then the order given. */
function orderOf(a: Article, i: number, as = a.id): [number, number, number] {
  const s = SECTIONS.findIndex((x) => x.id === a.section);
  const o = OUTLINE.findIndex((x) => x.id === as);
  return [s < 0 ? 99 : s, o < 0 ? 1e6 : o, i];
}

interface Gathered {
  articles: { a: Article; standIn: boolean }[];
  moved: Map<string, string>;
  problems: string[];
  notes: string[];
}

/** The written articles and the stand-ins still needed, in reading order, and the old addresses that moved. */
function gather(cfg: EconomyConfig): Gathered {
  const problems: string[] = [];
  const notes: string[] = [];
  const written = writtenSources().map((f) => f(cfg));
  const writtenIds = new Set<string>();
  for (const a of written) {
    if (writtenIds.has(a.id)) problems.push(`Two articles have the id "${a.id}"`);
    writtenIds.add(a.id);
    const plan = planned(a.id);
    if (plan && plan.section !== a.section) notes.push(`${a.id} is in "${a.section}"; the outline puts it in "${plan.section}"`);
  }
  const moved = new Map<string, string>();
  const kept: Article[] = [];
  /** A stand-in under an id of its own reads where the article it stands in for will. */
  const readsAs = new Map<string, string>();
  for (const s of standIns(cfg)) {
    const a = s.source(cfg);
    const by = s.replacedBy && writtenIds.has(s.replacedBy) ? s.replacedBy : undefined;
    if (by) moved.set(a.id, by);
    else if (!writtenIds.has(a.id)) {
      kept.push(a);
      // Until the article it stands in for is written, that article's address leads here.
      if (s.replacedBy) {
        moved.set(s.replacedBy, a.id);
        readsAs.set(a.id, s.replacedBy);
      }
    }
    if (s.guide && s.guide !== a.id) moved.set(s.guide, by ?? a.id);
  }
  const all = [...written.map((a) => ({ a, standIn: false })), ...kept.map((a) => ({ a, standIn: true }))];
  const ordered = all
    .map((x, i) => ({ x, k: orderOf(x.a, i, readsAs.get(x.a.id)) }))
    .sort((p, q) => p.k[0] - q.k[0] || p.k[1] - q.k[1] || p.k[2] - q.k[2])
    .map((p) => p.x);
  const ids = new Set(ordered.map((x) => x.a.id));
  for (const [from] of moved) if (ids.has(from)) moved.delete(from);
  return { articles: ordered, moved, problems, notes };
}

/** Every article in reading order: written ones and the stand-ins still needed. */
export function wikiArticles(cfg: EconomyConfig = GAME_CONFIG): Article[] {
  return gather(cfg).articles.map((x) => x.a);
}

/** Gives every h2, h3 and h4 an id (its own, or slug(its text), made unique on the page) and lists them. */
export function withHeadingIds(html: string): { html: string; heads: Head[] } {
  const heads: Head[] = [];
  const used = new Set<string>();
  const out = html.replace(/<h([234])((?:\s[^>]*)?)>([\s\S]*?)<\/h\1>/g, (_m, lv: string, attrs: string, inner: string) => {
    const own = /\sid="([^"]*)"/.exec(attrs)?.[1];
    let id = own ?? (slug(inner) || "part");
    if (!own) {
      const base = id;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    }
    used.add(id);
    heads.push({ level: Number(lv) as 2 | 3 | 4, id, text: plain(inner) });
    return `<h${lv}${own ? attrs : `${attrs} id="${id}"`}>${inner}</h${lv}>`;
  });
  return { html: out, heads };
}

/** The word a term reads as when the article gives none: lower case, unless it's an abbreviation like FD. */
const termText = (t: Term): string => (/^[A-Z][A-Z]/.test(t.word) ? t.word : t.word.charAt(0).toLowerCase() + t.word.slice(1));

/** Whether an article is a future season's: marked so itself, or in a section marked so. */
export const isFuture = (a: Article): boolean => a.future === true || sectionOf(a.section)?.future === true;

export function buildWiki(cfg: EconomyConfig = GAME_CONFIG): Built {
  const { articles: list, moved, problems, notes } = gather(cfg);
  const pending: string[] = [];
  const g = glossaryOf(cfg);
  problems.push(...g.problems);
  for (const id of g.replaced) notes.push(`The glossary's term "${id}" is a pack's now`);
  const terms = g.terms;
  const termById = new Map(terms.map((t) => [t.id, t]));
  for (const { a } of list) {
    if (!ID_RE.test(a.id)) problems.push(`"${a.id}" is not a good id: lower case, words joined by "-"`);
    if (RESERVED.includes(a.id) || a.id.startsWith("section-")) problems.push(`"${a.id}" is an id the site's own pages use`);
    if (!sectionOf(a.section)) problems.push(`${a.id}: no section "${a.section}"`);
    if (!a.title.trim() || !a.summary.trim()) problems.push(`${a.id}: a title and a summary, please`);
  }
  const pre = list.map(({ a, standIn }) => ({ a, standIn, ...withHeadingIds(a.body) }));
  const headsOf = new Map(pre.map((x) => [x.a.id, x.heads]));
  const titleOf = new Map(list.map(({ a }) => [a.id, a.title]));
  /**
   * Where a link to `id` goes: the article, or where its old address moved; "pending" for a planned article not written
   * yet (a failure once the wiki is complete); null for nothing at all.
   */
  const resolve = (id: string, from: string): string | "pending" | null => {
    if (titleOf.has(id)) return id;
    const to = moved.get(id);
    if (to && titleOf.has(to)) return to;
    if (planned(id)) {
      if (WIKI_COMPLETE) problems.push(`${from}: "${id}" is planned and not written, and the wiki is marked complete`);
      else pending.push(`${from} → ${id}`);
      return "pending";
    }
    return null;
  };
  for (const t of terms) {
    const r = resolve(t.article, `Glossary "${t.id}"`);
    if (r === null) problems.push(`Glossary "${t.id}": no article "${t.article}"`);
    else if (r !== "pending" && t.heading && !headsOf.get(r)?.some((h) => h.id === t.heading)) problems.push(`Glossary "${t.id}": no heading "${t.heading}" in "${t.article}"`);
  }
  let defN = 0;
  const pages: WikiPage[] = pre.map(({ a, standIn, html, heads }) => {
    // Links.
    let body = html.replace(/<a class="wl" data-wiki="([^"]*)"(?: data-wiki-h="([^"]*)")?>([\s\S]*?)<\/a>/g, (_m, id: string, h: string | undefined, text: string) => {
      const to = resolve(id, a.id);
      if (to === "pending") return `<span class="soon" title="Still to be written">${text || esc(idWords(id))}</span>`;
      const head = to && h ? headsOf.get(to)?.find((x) => x.id === h) : undefined;
      if (to === null) problems.push(`${a.id}: a link to "${id}", which isn't an article`);
      else if (h && !head) problems.push(`${a.id}: a link to "${id}#${h}", which has no such heading`);
      if (to === null || (h && !head)) return `<a class="broken">${text || esc(id)}</a>`;
      return `<a href="${to}.html${h ? `#${h}` : ""}">${text || esc(head ? head.text : titleOf.get(to)!)}</a>`;
    });
    // Terms: the first use in each part (the opening, then each h2's part) shows its definition.
    const parts = body.split(/(?=<h2[\s>])/);
    body = parts
      .map((part) => {
        const seen = new Set<string>();
        return part.replace(/<span class="term" data-term="([^"]*)">([\s\S]*?)<\/span>/g, (_m, id: string, text: string) => {
          const t = termById.get(id);
          if (!t) {
            problems.push(`${a.id}: the term "${id}" isn't in the glossary`);
            return text;
          }
          const words = text || esc(termText(t));
          if (seen.has(id)) return `<span class="termlater">${words}</span>`;
          seen.add(id);
          const n = ++defN;
          const to = titleOf.has(t.article) ? t.article : moved.get(t.article);
          // "More" goes to the article that explains it, or, while that's still to be written, to the glossary's entry.
          const more = to && titleOf.has(to) ? ` <a href="${to}.html${t.heading ? `#${t.heading}` : ""}">More</a>` : titleOf.has("glossary") && a.id !== "glossary" ? ` <a href="glossary.html#t-${t.id}">More</a>` : "";
          return `<span class="tw"><button type="button" class="term" aria-expanded="false" aria-describedby="d${n}">${words}</button><span class="def" id="d${n}">${esc(t.def)}${t.seeAlso && termById.has(t.seeAlso) ? ` See also: ${esc(termById.get(t.seeAlso)!.word)}.` : ""}${more}</span></span>`;
        });
      })
      .join("");
    return { article: a, section: sectionOf(a.section) ?? (SECTIONS[0] as Section), future: isFuture(a), standIn, html: body, heads };
  });
  return { pages, terms, problems, pending: [...new Set(pending)], notes, moved };
}

/** The search index: each article's opening and each heading's part, as plain text. */
export function searchIndex(pages: WikiPage[]): SearchIndex {
  const index: SearchIndex = { articles: [], parts: [] };
  pages.forEach((pg, i) => {
    index.articles.push({ id: pg.article.id, title: pg.article.title, summary: pg.article.summary, section: pg.section.title, future: pg.future });
    const clean = pg.html.replace(/<span class="def"[^>]*>[\s\S]*?<\/span>/g, "");
    const cut = clean.split(/(?=<h[234][\s>])/);
    for (const chunk of cut) {
      const m = /^<h[234][^>]*\sid="([^"]*)"[^>]*>([\s\S]*?)<\/h[234]>/.exec(chunk);
      const text = plain(m ? chunk.slice(m[0].length) : chunk);
      if (!m && !text) continue;
      index.parts.push([i, m ? m[1]! : "", m ? plain(m[2]!) : "", text]);
    }
  });
  return index;
}

// --- The pages ----------------------------------------------------------------------------------------------------------

const badge = (on: boolean) => (on ? ` <span class="badge">${FUTURE_BADGE}</span>` : "");

function sideNav(pages: WikiPage[], current?: { section?: string; article?: string }): string {
  return `<nav class="side" id="side" aria-label="Sections">
<a class="home" href="index.html"${!current ? ' aria-current="page"' : ""}>Wiki home</a>
${SECTIONS.map((s) => {
  const list = pages.filter((p) => p.section.id === s.id);
  if (list.length === 0) return "";
  const open = current?.section === s.id ? " open" : "";
  return `<details${open}><summary><a href="section-${s.id}.html"${current?.section === s.id && !current.article ? ' aria-current="page"' : ""}>${esc(s.title)}</a>${badge((s as Section).future === true)}</summary><ul>${list
    .map((p) => `<li><a href="${p.article.id}.html"${current?.article === p.article.id ? ' aria-current="page"' : ""}>${esc(p.article.title)}${badge(p.future && (s as Section).future !== true)}</a></li>`)
    .join("")}</ul></details>`;
}).join("\n")}
<a class="home" href="glossary.html">Glossary, A to Z</a>
</nav>`;
}

function stamp(build: string): string {
  return `<p class="foot">Every figure here comes from the rules the game runs on: <span class="stamp">${esc(RULESET)}</span>${build !== "local" ? `, build <span class="stamp">${esc(build)}</span>` : ""}. When the rules change, the wiki changes with them.</p>`;
}

function shell(o: { title: string; description: string; nav: string; main: string; toc?: string; build: string }): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
<meta name="color-scheme" content="dark">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS_HREF}">
<link rel="stylesheet" href="wiki.css">
<script>document.documentElement.classList.add("js");try{if(window.opener&&window.opener!==window)document.documentElement.classList.add("from-game")}catch(e){}</script>
</head>
<body>
<header class="top">
<button type="button" class="navbtn" aria-controls="side" aria-expanded="false">Sections</button>
<a class="brand" href="index.html"><b>LANES</b> <span>Wiki</span></a>
<form class="search" role="search" action="search.html" method="get"><label class="sr" for="q">Search the wiki</label><input id="q" name="q" type="search" placeholder="Search: deadhead, fuel, a lost bid" autocomplete="off" enterkeyhint="search"><div class="drop" id="drop" hidden></div></form>
<a class="play" href="../">Play<span class="long">&nbsp;the test build</span></a>
</header>
<div class="layout${o.toc ? " withtoc" : ""}">
${o.nav}
<main id="main">
${o.main}
${stamp(o.build)}
</main>
${o.toc ? `<aside class="toc toc-side" aria-label="On this page"><span class="label">On this page</span>${o.toc}</aside>` : ""}
</div>
<script src="wiki.js" defer></script>
</body></html>
`;
}

const tocOf = (heads: Head[]): string =>
  heads.length < 2 ? "" : `<ol>${heads.filter((h) => h.level <= 3 || !heads.some((x) => x.level < 4)).map((h) => `<li class="l${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`).join("")}</ol>`;

function articlePage(pages: WikiPage[], i: number, build: string): string {
  const pg = pages[i]!;
  const a = pg.article;
  const prev = pages[i - 1];
  const next = pages[i + 1];
  const toc = tocOf(pg.heads);
  const main = `<p class="crumbs"><a href="index.html">Wiki</a><span aria-hidden="true">›</span><a href="section-${pg.section.id}.html">${esc(pg.section.title)}</a><span aria-hidden="true">›</span><span>${esc(a.title)}</span></p>
${pg.future ? `<p class="future" role="note">${FUTURE_BANNER}</p>` : ""}
<h1>${esc(a.title)}</h1>
<p class="summary">${esc(a.summary)}</p>
<div class="meta"><span class="label">${LEVELS[a.level]}</span>${badge(pg.future)}</div>
${toc ? `<details class="toc toc-inline"><summary>On this page</summary>${toc}</details>` : ""}
<article class="body">
${pg.html}
</article>
<nav class="pager" aria-label="Previous and next">${prev ? `<a class="prev" href="${prev.article.id}.html" rel="prev"><small>Previous</small>${esc(prev.article.title)}</a>` : ""}${next ? `<a class="next" href="${next.article.id}.html" rel="next"><small>Next</small>${esc(next.article.title)}</a>` : ""}</nav>`;
  return shell({ title: `${a.title} · LANES Wiki`, description: a.summary, nav: sideNav(pages, { section: pg.section.id, article: a.id }), main, toc: toc || undefined, build });
}

function homePage(pages: WikiPage[], build: string): string {
  const now = SECTIONS.filter((s) => !(s as Section).future);
  const later = pages.filter((p) => p.future);
  // A future section shows once it has an article; until then the home page leaves it out.
  const laterSections = SECTIONS.filter((s) => (s as Section).future === true && pages.some((p) => p.section.id === s.id));
  const loose = later.filter((p) => p.section.future !== true);
  const card = (s: Section, cls = "") => {
    const list = pages.filter((p) => p.section.id === s.id);
    if (list.length === 0) return "";
    return `<section class="card${cls}"><h2><a href="section-${s.id}.html">${esc(s.title)}</a>${badge(s.future === true)}</h2><p>${esc(s.blurb)}</p><ul>${list
      .slice(0, 6)
      .map((p) => `<li><a href="${p.article.id}.html">${esc(p.article.title)}</a>${badge(p.future && s.future !== true)}</li>`)
      .join("")}${list.length > 6 ? `<li><a href="section-${s.id}.html">All ${list.length} articles</a></li>` : ""}</ul></section>`;
  };
  const main = `<h1>The LANES Wiki</h1>
<p class="lede">This is how LANES works, and how the real trucking behind it works, from the basics to the fine print. LANES is a crypto game: FD, the money every load pays, is its crypto token, and <a href="the-token.html">The token</a> explains what that means. Want to know why the freight needs people again? Read <a href="the-story-so-far.html">The story so far</a>. New to trucking? Start with <a href="section-from-zero.html">Trucking from zero</a>. Looking for one word? Try the search above or the <a href="glossary.html">glossary</a>.</p>
<div class="cards">${now.map((s, i) => card(s as Section, i === 0 ? " start" : "")).join("")}</div>
${
  later.length
    ? `<h2>A future season</h2><p class="muted">Designed and written up, but not in the game yet: ${[...laterSections.map((s) => `<a href="section-${s.id}.html">${esc(s.title)}</a>`), ...loose.map((p) => `<a href="${p.article.id}.html">${esc(p.article.title)}</a>`)].join(", ")}. The details may still change.</p><div class="cards">${laterSections.map((s) => card(s as Section, " future")).join("")}</div>`
    : ""
}`;
  return shell({ title: "LANES Wiki", description: "How LANES works, and how trucking works: the freight market, running trucks, staff, money and safety.", nav: sideNav(pages), main, build });
}

function sectionPage(pages: WikiPage[], s: Section, build: string): string {
  const list = pages.filter((p) => p.section.id === s.id);
  const main = `<p class="crumbs"><a href="index.html">Wiki</a><span aria-hidden="true">›</span><span>${esc(s.title)}</span></p>
${s.future ? `<p class="future" role="note">${FUTURE_BANNER}</p>` : ""}
<h1>${esc(s.title)}${badge(s.future === true)}</h1>
<p class="summary">${esc(s.blurb)}</p>
<ol class="alist">${list.map((p) => `<li><a href="${p.article.id}.html">${esc(p.article.title)}</a>${badge(p.future && s.future !== true)} <span class="label">${LEVELS[p.article.level]}</span><p>${esc(p.article.summary)}</p></li>`).join("")}</ol>`;
  return shell({ title: `${s.title} · LANES Wiki`, description: s.blurb, nav: sideNav(pages, { section: s.id }), main, build });
}

function searchPage(pages: WikiPage[], build: string): string {
  const main = `<p class="crumbs"><a href="index.html">Wiki</a><span aria-hidden="true">›</span><span>Search</span></p>
<h1>Search</h1>
<p class="muted" id="said">Type something in the box above: a trucking word, the name of a screen or a number.</p>
<ol class="results" id="results" aria-live="polite"></ol>
<noscript><p>Search needs JavaScript. Every article is in the list on the side.</p></noscript>`;
  return shell({ title: "Search · LANES Wiki", description: "Search the LANES Wiki.", nav: sideNav(pages), main, build });
}

/** The file names the site writes for these pages, beside the stylesheet, the script and the index. */
export const pageFiles = (pages: WikiPage[], moved: Map<string, string> = new Map()): string[] => [
  "index.html",
  "search.html",
  ...SECTIONS.filter((s) => pages.some((p) => p.section.id === s.id)).map((s) => `section-${s.id}.html`),
  ...pages.map((p) => `${p.article.id}.html`),
  ...[...moved.keys()].map((id) => `${id}.html`),
];

/** An old address (a Guide page's id, a replaced stand-in's): it sends the reader on to the article, keeping the heading. */
function movedPage(to: string, title: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · LANES Wiki</title>
<meta http-equiv="refresh" content="0;url=${to}.html">
<link rel="canonical" href="${to}.html">
<script>location.replace(${JSON.stringify(`${to}.html`)}+location.hash);</script>
</head><body><p>This page is now <a href="${to}.html">${esc(title)}</a>.</p></body></html>
`;
}

export interface Rendered {
  files: Record<string, string>;
  problems: string[];
  pending: string[];
  notes: string[];
}

/** Every file of the site but the script (client.ts, bundled by wiki-build.mjs): name → contents. */
export function renderWiki(o: { themes: string; build?: string; cfg?: EconomyConfig }): Rendered {
  const build = o.build ?? "local";
  const { pages, problems, pending, notes, moved } = buildWiki(o.cfg ?? GAME_CONFIG);
  const files: Record<string, string> = {};
  files["wiki.css"] = wikiCss(o.themes);
  files["index.html"] = homePage(pages, build);
  files["search.html"] = searchPage(pages, build);
  for (const s of SECTIONS) if (pages.some((p) => p.section.id === s.id)) files[`section-${s.id}.html`] = sectionPage(pages, s as Section, build);
  pages.forEach((_p, i) => (files[`${pages[i]!.article.id}.html`] = articlePage(pages, i, build)));
  for (const [from, to] of moved) {
    if (files[`${from}.html`] !== undefined) problems.push(`The old address "${from}" is also a page`);
    else files[`${from}.html`] = movedPage(to, pages.find((p) => p.article.id === to)?.article.title ?? to);
  }
  files["search-index.js"] = `window.__WIKI_INDEX__=${JSON.stringify(searchIndex(pages)).replace(/</g, "\\u003c")};`;
  return { files, problems, pending, notes };
}

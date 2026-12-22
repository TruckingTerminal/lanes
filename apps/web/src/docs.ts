import { GAME_CONFIG } from "./game.js";
import { guidePages } from "./guide.js";

/**
 * The docs page for the test site (dist/site/docs.html): the Guide's pages now live in the wiki (wiki/, one article a
 * page, each Guide page an article of the same id), so this page sends the reader there: docs.html#fuel to
 * wiki/fuel.html, anything else to the wiki's home. Without JavaScript it shows the links.
 */
export function renderDocs(): string {
  const pages = guidePages(GAME_CONFIG);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>LANES docs: now the LANES Wiki</title>
<meta name="description" content="The LANES docs are now the LANES Wiki.">
<script>(function(){var ids=${JSON.stringify(pages.map((p) => p.id))};var h=location.hash.slice(1);location.replace("wiki/"+(ids.indexOf(h)>=0?h+".html":"index.html"));})();</script>
<style>body{margin:0;padding:40px 20px;background:#1a1220;color:#f7ebde;font:17px/1.6 Inter,system-ui,sans-serif}a{color:#3fd9c4}main{max-width:640px;margin:0 auto}</style>
</head><body><main>
<h1>The LANES docs are now the LANES Wiki</h1>
<p>Every page that was here is an article there, with search, a glossary and more on how trucking works. <a href="wiki/index.html">Open the LANES Wiki</a>.</p>
<ul>${pages.map((p) => `<li><a href="wiki/${p.id}.html">${esc(p.title)}</a></li>`).join("")}</ul>
</main></body></html>`;
}

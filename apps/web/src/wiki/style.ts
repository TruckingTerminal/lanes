/**
 * The wiki's stylesheet (wiki/wiki.css): the game's house theme (themes.css, its first rule, Sunset), its fonts (Inter for
 * text, Pixelify Sans for headings, JetBrains Mono for figures, as page.html), its cards with a 4 px radius and a 1 px
 * border, laid out for reading: one column on a phone, the sections at the side on a laptop, the contents at the right on
 * a wide screen, and plain black on white when printed.
 */
export function houseTheme(themesCss: string): string {
  const m = /:root,\s*\[data-theme="sunset"\]\s*\{[^}]*\}/.exec(themesCss);
  if (!m) throw new Error("themes.css has no Sunset rule");
  return m[0];
}

export const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Pixelify+Sans:wght@500;600&display=swap";

export function wikiCss(themesCss: string): string {
  return `:root { --font-jetbrains-mono: "JetBrains Mono"; --font-fira-code: "JetBrains Mono"; --font-inter: "Inter"; --radius: 4px; }
${houseTheme(themesCss)}
:root { color-scheme: dark; }
* { box-sizing: border-box; }
html { scroll-padding-top: 72px; -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg-primary); color: var(--text-primary); font-family: var(--font-body); font-size: 16px; line-height: 1.6; -webkit-font-smoothing: antialiased; }
a { color: var(--accent); text-underline-offset: 2px; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
img.px { image-rendering: pixelated; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
h1, h2, h3, h4 { font-family: var(--font-display); font-weight: 600; letter-spacing: 0.02em; line-height: 1.25; }
h1 { font-size: 30px; margin: 4px 0 6px; }
h2 { font-size: 22px; margin: 36px 0 10px; padding-top: 6px; border-top: 1px solid var(--border); }
h3 { font-size: 18px; margin: 24px 0 8px; }
h4 { font-size: 16px; margin: 20px 0 6px; color: var(--accent-warn); }
:target { animation: lit 1.6s ease-out 1; }
@keyframes lit { from { background: color-mix(in srgb, var(--accent) 22%, transparent); } to { background: transparent; } }
@media (prefers-reduced-motion: reduce) { :target { animation: none; } }
p { margin: 0 0 12px; }
ul, ol { margin: 0 0 12px; padding-left: 24px; }
li { margin: 4px 0; }
.num, .fig, .stamp { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
.label { font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-dim); }
.muted { color: var(--text-secondary); }
.small { font-size: 14px; }

/* The head: the name, the search, the way to the game. */
.top { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 10px; padding: 8px 14px; background: var(--bg-secondary); border-bottom: 1px solid var(--border); }
.brand { display: flex; align-items: baseline; gap: 8px; color: var(--text-primary); text-decoration: none; font-family: var(--font-display); font-size: 20px; white-space: nowrap; }
.brand b { color: var(--sun); letter-spacing: 0.08em; }
.brand span { color: var(--text-secondary); font-size: 16px; }
.search { position: relative; flex: 1; max-width: 460px; margin-left: auto; }
.search input { width: 100%; min-height: 40px; padding: 6px 12px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-input); color: var(--text-primary); font: inherit; font-size: 16px; }
.drop { position: absolute; left: 0; right: 0; top: calc(100% + 4px); max-height: min(70vh, 520px); overflow: auto; background: var(--bg-panel); border: 1px solid var(--border); border-radius: var(--radius); box-shadow: 0 10px 30px rgba(0,0,0,0.5); padding: 4px; }
.drop[hidden] { display: none; }
.hit { display: block; padding: 8px 10px; border-radius: var(--radius); color: var(--text-primary); text-decoration: none; }
.hit:hover, .hit:focus-visible { background: var(--bg-secondary); }
.hit b { display: block; }
.hit .where { font-size: 13px; color: var(--text-dim); }
.hit .snip { display: block; font-size: 14px; color: var(--text-secondary); }
.hit mark, .results mark { background: color-mix(in srgb, var(--accent-warn) 35%, transparent); color: inherit; border-radius: 2px; }
.play, .navbtn { white-space: nowrap; min-height: 40px; display: inline-flex; align-items: center; padding: 4px 12px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); color: var(--text-primary); font: inherit; font-size: 15px; text-decoration: none; cursor: pointer; }
.navbtn { display: none; }
html.from-game .play { display: none; }

/* The page: sections at the side, the article, its contents. */
.layout { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 28px; max-width: 1320px; margin: 0 auto; padding: 20px 18px 60px; }
.layout.withtoc { grid-template-columns: 250px minmax(0, 1fr) 220px; }
.side { position: sticky; top: 72px; align-self: start; max-height: calc(100vh - 88px); overflow: auto; font-size: 15px; padding-right: 4px; }
.side details { margin: 0 0 6px; }
.side summary { cursor: pointer; padding: 4px 0; font-weight: 600; list-style-position: outside; }
.side summary a { color: var(--text-primary); text-decoration: none; }
.side ul { list-style: none; margin: 2px 0 8px; padding: 0 0 0 12px; border-left: 1px solid var(--border); }
.side li { margin: 2px 0; }
.side li a { display: block; padding: 3px 6px; color: var(--text-secondary); text-decoration: none; border-radius: var(--radius); }
.side li a:hover { color: var(--text-primary); background: var(--bg-secondary); }
.side li a[aria-current="page"] { color: var(--text-on-accent); background: var(--accent); }
.side .home { display: block; margin-bottom: 10px; }
.badge { display: inline-block; margin-left: 6px; padding: 0 6px; border: 1px solid var(--accent-warn); border-radius: var(--radius); color: var(--accent-warn); font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; vertical-align: middle; line-height: 16px; font-weight: 500; }
main { min-width: 0; }
.crumbs { font-size: 14px; color: var(--text-dim); margin-bottom: 4px; }
.crumbs a { color: var(--text-secondary); }
.crumbs span[aria-hidden] { margin: 0 6px; }
.summary { font-size: 18px; color: var(--text-secondary); margin-bottom: 8px; }
.meta { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; margin-bottom: 18px; }
.future { margin: 8px 0 16px; padding: 10px 14px; border: 1px solid var(--accent-warn); border-radius: var(--radius); background: color-mix(in srgb, var(--accent-warn) 10%, var(--bg-panel)); }
.toc { font-size: 14px; }
.toc ol { list-style: none; padding: 0; margin: 6px 0 0; }
.toc li { margin: 3px 0; }
.toc li.l3 { padding-left: 12px; } .toc li.l4 { padding-left: 12px; }
.toc a { color: var(--text-secondary); text-decoration: none; }
.toc a:hover { color: var(--text-primary); text-decoration: underline; }
.toc-side { position: sticky; top: 72px; align-self: start; max-height: calc(100vh - 88px); overflow: auto; }
.toc-inline { display: none; margin: 0 0 16px; padding: 8px 12px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-secondary); }
.toc-inline summary { cursor: pointer; font-weight: 600; min-height: 32px; display: flex; align-items: center; }
.body { max-width: 760px; }
.body > h2:first-child { border-top: 0; margin-top: 0; }
.pager { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; max-width: 760px; margin-top: 40px; }
.pager a { display: block; padding: 10px 14px; border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-panel); text-decoration: none; color: var(--text-primary); }
.pager a:hover { border-color: var(--accent); }
.pager .next { text-align: right; grid-column: 2; }
.pager small { display: block; color: var(--text-dim); font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; font-family: var(--font-mono); }
.foot { max-width: 760px; margin-top: 36px; padding-top: 12px; border-top: 1px solid var(--border); font-size: 13px; color: var(--text-dim); }

/* A link to an article still to be written: its words, marked, going nowhere yet. */
.soon { border-bottom: 1px dashed var(--text-dim); color: var(--text-secondary); cursor: default; }
.broken { color: var(--accent-danger); }

/* Tables and the article's boxes, in the game's card style. */
.tablewrap { overflow-x: auto; margin: 0 0 14px; border: 1px solid var(--border); border-radius: var(--radius); }
table { border-collapse: collapse; width: 100%; font-size: 15px; }
caption { caption-side: bottom; text-align: left; padding: 6px 10px; color: var(--text-dim); font-size: 13px; }
th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
th { font-family: var(--font-mono); font-size: 12px; font-weight: 500; color: var(--text-dim); text-transform: uppercase; letter-spacing: 0.04em; background: var(--bg-secondary); }
.fromguide > table { display: block; overflow-x: auto; margin: 0 0 14px; }
.box { margin: 18px 0; padding: 12px 16px; background: var(--bg-panel); border: 1px solid var(--border); border-radius: var(--radius); }
.box > :last-child { margin-bottom: 0; }
.boxlabel { display: block; font-family: var(--font-mono); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-dim); margin-bottom: 4px; }
.boxtitle { display: block; font-family: var(--font-display); font-size: 17px; margin-bottom: 6px; }
.box.zero { border-left: 4px solid var(--sun); }
.box.zero .boxlabel { color: var(--sun); }
.box.lanes { border-left: 4px solid var(--accent); }
.box.lanes .boxlabel { color: var(--accent); }
.box .where { font-size: 15px; }
.box.example { border-left: 4px solid var(--accent-warn); }
.box.example .boxlabel { color: var(--accent-warn); }
.sum { width: auto; min-width: min(100%, 420px); margin-bottom: 8px; }
.sum td { border: 0; padding: 3px 8px; }
.sum .op { width: 1.5em; color: var(--text-dim); font-family: var(--font-mono); text-align: center; }
.sum .fig { text-align: right; white-space: nowrap; }
.sum tr.result td { border-top: 1px solid var(--border); font-weight: 600; padding-top: 6px; }
.box.julia { display: flex; gap: 12px; align-items: flex-start; border-left: 4px solid var(--accent-success); }
.box.julia img { flex: none; border-radius: var(--radius); background: var(--bg-secondary); }
.box.julia .boxlabel { color: var(--accent-success); }
.box.julia p { font-style: italic; margin: 0; }
dl.glossary { margin: 0; }
.gterm { padding: 10px 0; border-bottom: 1px solid var(--border); }
.gterm dt { font-weight: 600; font-family: var(--font-display); font-size: 17px; }
.gterm dd { margin: 2px 0 0; color: var(--text-secondary); }

/* A glossary term: its first use in a part shows the definition on hover, focus and tap. */
.tw { position: relative; display: inline; }
.term { all: unset; cursor: help; border-bottom: 1px dotted var(--accent); color: inherit; }
.term:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.def { display: none; position: absolute; z-index: 30; left: 0; top: calc(100% + 6px); width: max-content; max-width: min(300px, 80vw); padding: 8px 12px; border: 1px solid var(--sun); border-radius: var(--radius); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; font-style: normal; font-weight: 400; line-height: 1.45; box-shadow: 0 8px 24px rgba(0,0,0,0.5); }
.def a { white-space: nowrap; }
/* A box is drawn only while shown: one that waits takes no room, so a term near the edge never widens the page. */
.tw:hover .def, .tw:focus-within .def, .tw.open .def { display: block; }
.tw.left .def { left: auto; right: 0; }
/* On a narrow screen a box opens along the bottom, always whole and on the screen. */
@media (max-width: 860px) {
  .def, .tw.left .def { position: fixed; z-index: 60; left: 12px; right: 12px; top: auto; bottom: calc(12px + env(safe-area-inset-bottom, 0px)); width: auto; max-width: none; }
}

/* Diagrams: the wide drawing on a wide screen, the tall one on a phone. */
.diagram { margin: 18px 0; padding: 12px; background: var(--bg-secondary); border: 1px solid var(--border); border-radius: var(--radius); text-align: center; }
.diagram figcaption { margin-top: 6px; font-size: 14px; color: var(--text-dim); }
.dg { max-width: 100%; height: auto; font-family: var(--font-body); }
.dg-tall { display: none; }
.dg-box { stroke-width: 2; }
.dg-label { fill: var(--text-primary); font-size: 15px; font-weight: 600; }
.dg-sub { fill: var(--text-secondary); font-size: 13px; }
.dg-when { fill: var(--text-primary); font-size: 13px; font-family: var(--font-mono); }
.dg-via { fill: var(--accent-warn); font-size: 12px; font-family: var(--font-mono); }
.dg-line, .dg-axis, .dg-tick { stroke: var(--text-dim); stroke-width: 2; }
.dg-head { fill: var(--text-dim); }
rect.dg-box.tn-plain { fill: var(--bg-panel); stroke: var(--border); }
rect.dg-box.tn-accent { fill: color-mix(in srgb, var(--accent) 18%, var(--bg-panel)); stroke: var(--accent); }
rect.dg-box.tn-good { fill: color-mix(in srgb, var(--accent-success) 18%, var(--bg-panel)); stroke: var(--accent-success); }
rect.dg-box.tn-warn { fill: color-mix(in srgb, var(--accent-warn) 18%, var(--bg-panel)); stroke: var(--accent-warn); }
rect.dg-box.tn-bad { fill: color-mix(in srgb, var(--accent-danger) 18%, var(--bg-panel)); stroke: var(--accent-danger); }
rect.dg-box.tn-sun { fill: color-mix(in srgb, var(--sun) 18%, var(--bg-panel)); stroke: var(--sun); }
.dg-bar.tn-plain, .dg-dot.tn-plain { fill: var(--text-dim); }
.dg-bar.tn-accent, .dg-dot.tn-accent { fill: var(--accent); }
.dg-bar.tn-good, .dg-dot.tn-good { fill: var(--accent-success); }
.dg-bar.tn-warn, .dg-dot.tn-warn { fill: var(--accent-warn); }
.dg-bar.tn-bad, .dg-dot.tn-bad { fill: var(--accent-danger); }
.dg-bar.tn-sun, .dg-dot.tn-sun { fill: var(--sun); }

/* The home page and a section's page. */
.lede { font-size: 18px; color: var(--text-secondary); max-width: 720px; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 14px; margin: 18px 0; }
.card { padding: 14px 16px; background: var(--bg-panel); border: 1px solid var(--border); border-radius: var(--radius); }
.card h2 { border: 0; margin: 0 0 4px; padding: 0; font-size: 19px; }
.card h2 a { color: var(--text-primary); text-decoration: none; }
.card p { color: var(--text-secondary); font-size: 15px; }
.card ul { padding-left: 18px; font-size: 15px; margin: 0; }
.card.start { border-color: var(--sun); }
.card.future { border-style: dashed; }
.alist { list-style: none; padding: 0; max-width: 760px; }
.alist li { margin: 0 0 12px; padding: 10px 14px; background: var(--bg-panel); border: 1px solid var(--border); border-radius: var(--radius); }
.alist a { font-weight: 600; }
.alist p { margin: 2px 0 0; color: var(--text-secondary); font-size: 15px; }
.results { list-style: none; padding: 0; max-width: 760px; }
.results li { margin: 0 0 10px; }
.results .hit { border: 1px solid var(--border); background: var(--bg-panel); }

/* A phone: one column, the sections behind a button, the contents folded above the article. */
@media (max-width: 1180px) {
  .layout.withtoc { grid-template-columns: 250px minmax(0, 1fr); }
  .toc-side { display: none; }
  .toc-inline { display: block; }
}
@media (max-width: 860px) {
  html { scroll-padding-top: 128px; }
  .layout, .layout.withtoc { grid-template-columns: minmax(0, 1fr); padding: 14px 14px 48px; gap: 0; }
  html.js .side { display: none; }
  html.js .side.open { display: block; position: fixed; z-index: 25; top: 57px; left: 0; right: 0; bottom: 0; max-height: none; padding: 14px 18px 40px; background: var(--bg-primary); border-top: 1px solid var(--border); }
  html:not(.js) .side { position: static; max-height: none; order: 2; margin-top: 30px; }
  .navbtn { display: inline-flex; }
  .brand span, .play .long { display: none; }
  .top { flex-wrap: wrap; }
  .search { order: 3; flex-basis: 100%; max-width: none; }
  h1 { font-size: 25px; }
  .dg-wide { display: none; }
  .dg-tall { display: inline; }
  .pager { grid-template-columns: 1fr; }
  .pager .next { grid-column: 1; }
  .box.julia img { width: 44px; height: 44px; }
}

/* Print: the article alone, black on white. */
@media print {
  :root { color-scheme: light; }
  body { background: #fff; color: #000; font-size: 11pt; }
  .top, .side, .toc, .pager, .navbtn, .play, .drop { display: none !important; }
  .layout, .layout.withtoc { display: block; padding: 0; max-width: none; }
  a { color: #000; }
  h2 { border-top-color: #999; break-after: avoid; }
  h3, h4 { break-after: avoid; }
  .box, .diagram, .tablewrap, .future { background: #fff; border-color: #999; break-inside: avoid; }
  .def { display: none; }
  .term { border-bottom: 0; }
  .dg-wide { display: inline; } .dg-tall { display: none; }
  .dg-label, .dg-when { fill: #000; } .dg-sub { fill: #333; }
  .summary, .muted, .crumbs, .foot, .gterm dd { color: #333; }
  th { background: #eee; color: #333; }
}
`;
}

// Builds the game into one self-contained HTML page (for publishing) plus a local
// preview page with the document skeleton around it.
//   node apps/web/build.mjs [entry]      (entry defaults to main)
//   node apps/web/build.mjs --site       the test build for GitHub Pages → dist/site/index.html, plus docs.html
//   node apps/web/build.mjs --server     the page apps/server serves → dist/server-site; with --if-old, only when a file it is made of has changed since
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { notesBuild, replayBuild } from "./replay-build.mjs";
import { worldBuild } from "./server-build.mjs";
import { pageNames, renderWikiFiles, writeWiki } from "./wiki-build.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const site = process.argv.includes("--site");
const served = process.argv.includes("--server");
if (site && served) throw new Error("build.mjs: --site and --server are two builds; run it once for each");
/** The folder the build writes under dist/ besides the local page's own files. */
const folder = site ? "site" : served ? "server-site" : ".";
// The server's page, made of what it was made of: a list of its files with their sizes and times, kept beside the folder.
const stampFile = join(here, "dist", "server-site.stamp");
const stamp = served ? madeOf() : null;
if (served && process.argv.includes("--if-old") && existsSync(stampFile) && readFileSync(stampFile, "utf8") === stamp && ["index.html", "version.json"].every((f) => existsSync(join(here, "dist", folder, f)))) {
  console.log("dist/server-site is up to date");
  process.exit(0);
}
if (served) {
  rmSync(stampFile, { force: true });
  // The wiki is rendered in this process (wiki-build.mjs): its articles read the build's flag here (copy-server.ts).
  globalThis.__LANES_SERVER__ = true;
}
/** Stands in the server's page where its build id goes, until that is known: a hash of the page itself. */
const ID_LATER = "lanes-build-id-goes-here";
// The site build's id (version.ts): CI's commit, or LANES_BUILD; "local" never checks for a newer deploy.
const buildId = site ? (process.env.LANES_BUILD ?? process.env.GITHUB_SHA?.slice(0, 7) ?? "local") : served ? ID_LATER : "local";
// Where the game finds the wiki (wikilink.ts): beside the page on the test site; for any other build only an address
// its builder gives in LANES_WIKI_URL (the folder, ending in "/"), else none, and the game's Wiki entry opens the Guide.
const wikiBase = site || served ? "wiki/" : (process.env.LANES_WIKI_URL ?? "").replace(/([^/])$/, "$1/");
// The wiki as this build renders it, and the pages it holds: the game links only a page that is there.
const wikiRendered = wikiBase ? await renderWikiFiles({ buildId }) : null;
const wikiPages = wikiRendered ? pageNames(wikiRendered.files) : [];
const entry = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "main";
// The replay build (apps/web/src/cuts.ts REPLAY_BUILD): replay-build.mjs, shared with the node replay.
const replay = replayBuild();
// The notes build (apps/web/src/cuts.ts NOTES_BUILD): what a browser's own copy of a world holds the work of, beyond the replay's.
const notes = await notesBuild();
const result = await build({
  entryPoints: [join(here, "src", existsSync(join(here, "src", `${entry}.tsx`)) ? `${entry}.tsx` : `${entry}.ts`)],
  jsx: "automatic",
  jsxImportSource: "preact",
  // Pixel-art assets (apps/web/assets, from PixelLab) ride inside the single page as data URIs.
  loader: { ".png": "dataurl" },
  bundle: true,
  format: "iife",
  minify: true,
  platform: "browser",
  target: "es2020",
  write: false,
  legalComments: "none",
  define: { __LANES_TEST__: site ? "true" : "false", "globalThis.__LANES_SERVER__": served ? "true" : "false", ...(served ? { __LANES_WORLD__: JSON.stringify(worldBuild()) } : {}), __LANES_BUILD__: JSON.stringify(buildId), __LANES_REPLAY__: JSON.stringify(replay), __LANES_NOTES__: JSON.stringify(notes), __LANES_WIKI__: JSON.stringify(wikiBase), __LANES_WIKI_PAGES__: JSON.stringify(wikiPages) },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
// A replacer function, so `$&`, `$'` and `$$` in the bundle are kept as written.
const themes = readFileSync(join(here, "src", "themes.css"), "utf8");
const page = readFileSync(join(here, "src", "page.html"), "utf8")
  .replace("/*THEMES*/", () => themes)
  .replace("<!--APP-->", () => `<script>${js}</script>`);
// The big paintings and the city sprites ride next to the page, not inside it (mapart.ts loads
// them from assets/): dist/site/assets for the test site, dist/assets for the local page, and the
// artifact's published files on claude.ai.
const assetsOut = join(here, "dist", folder, "assets");
rmSync(assetsOut, { recursive: true, force: true });
let copied = 0;
// The map layers and the sprites ride outside the page whole; the scenes, people and the loading
// strip keep their stills inside it and only their loops outside. Julia's stills and the welcome strip
// ride outside too: the walkthrough finds them through the manifest (Walkthrough.tsx, hasAsset); so do the
// title's head-on shot, its painting and the truck's sizes (title.ts).
// The menu system (studio/specs/menu-system.md §5.2): the kit and fx atlases (ui/) and the windows (windows/) ride
// outside the page whole, each atlas with its JSON.
const WITH_JSON = new Set(["ui", "windows"]);
const RULES = { ui: () => true, windows: () => true, map: (f) => f !== "l0-summer.png", cities: () => true, towns: () => true, cityviews: () => true, vfx: (f) => f.endsWith(".loop.png") || !f.includes("-"), scenes: (f) => f.endsWith(".loop.png") || f === "welcome.png", people: (f) => f.endsWith(".loop.png") || f.startsWith("iuliia") || /^[a-z-]+-[mf]\d*\.png$/.test(f), loading: (f) => f.endsWith(".loop.png"), title: (f) => f.endsWith(".loop.png") || f.startsWith("approach"), rigs: (f) => f.endsWith(".loop.png") };
for (const [sub, keep] of Object.entries(RULES)) {
  const src = join(here, "assets", sub);
  if (!existsSync(src)) continue;
  mkdirSync(join(assetsOut, sub), { recursive: true });
  for (const f of readdirSync(src)) {
    if (!(f.endsWith(".png") || (WITH_JSON.has(sub) && f.endsWith(".json"))) || !keep(f)) continue;
    copyFileSync(join(src, f), join(assetsOut, sub, f));
    copied++;
  }
}
// The manifest tells the page which files exist, so it never asks for a sprite that was not painted yet.
const manifest = {};
for (const sub of Object.keys(RULES)) manifest[sub] = existsSync(join(assetsOut, sub)) ? readdirSync(join(assetsOut, sub)).filter((f) => f.endsWith(".png") || (WITH_JSON.has(sub) && f.endsWith(".json"))) : [];
mkdirSync(assetsOut, { recursive: true });
writeFileSync(join(assetsOut, "manifest.json"), JSON.stringify(manifest));
console.log(`${assetsOut.replace(here + "/", "")}: ${copied} files`);
const skeleton = `<!doctype html><html lang="en"><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${page}</body></html>`;
if (site) {
  mkdirSync(join(here, "dist", "site"), { recursive: true });
  writeFileSync(join(here, "dist", "site", "index.html"), skeleton);
  // What the deployed build is, for a page from an older one to find (version.ts checkVersion).
  writeFileSync(join(here, "dist", "site", "version.json"), JSON.stringify({ build: buildId }));
  // The same test build without the document skeleton, for publishing as a preview artifact.
  writeFileSync(join(here, "dist", "site", "test-page.html"), page);
  console.log(`dist/site/index.html: ${(skeleton.length / 1024).toFixed(0)} KB`);
  // The wiki (apps/web/src/wiki): its own static site under dist/site/wiki, built from the same config as the game.
  const wiki = await writeWiki(join(here, "dist", "site", "wiki"), { buildId }, wikiRendered ?? undefined);
  console.log(`dist/site/wiki: ${wiki.files.length} files`);
  for (const p of wiki.problems) console.warn(`wiki: ${p}`);
  if (wiki.pending.length) console.log(`wiki: ${wiki.pending.length} links to planned articles not written yet`);
  // The docs page: it sends the reader to the wiki, at the article of the same id when the address names one.
  const docs = await build({ entryPoints: [join(here, "src", "docs.ts")], bundle: true, format: "esm", platform: "node", write: false, legalComments: "none" });
  const { renderDocs } = await import(`data:text/javascript;base64,${Buffer.from(docs.outputFiles[0].text).toString("base64")}`);
  const html = renderDocs();
  writeFileSync(join(here, "dist", "site", "docs.html"), html);
  console.log(`dist/site/docs.html: ${(html.length / 1024).toFixed(0)} KB`);
} else if (served) {
  const out = join(here, "dist", folder);
  // Its build id: a hash of everything in the folder, so the same files are the same build, and any other is another.
  const h = createHash("sha256").update(skeleton);
  for (const [name, text] of Object.entries(wikiRendered.files)) h.update(`\0${name}\0`).update(text);
  for (const f of filesUnder(assetsOut)) h.update(`\0${f}\0`).update(readFileSync(join(assetsOut, f)));
  const id = h.digest("hex").slice(0, 16);
  const named = (text) => text.replaceAll(ID_LATER, id);
  for (const [name, text] of Object.entries(wikiRendered.files)) wikiRendered.files[name] = named(text);
  const wiki = await writeWiki(join(out, "wiki"), { buildId: id }, wikiRendered);
  for (const p of wiki.problems) console.warn(`wiki: ${p}`);
  writeFileSync(join(out, "index.html"), named(skeleton));
  // The server gives this as its page's build, and the page compares the two (src/version.ts, src/server/world.ts).
  writeFileSync(join(out, "version.json"), JSON.stringify({ build: id }));
  writeFileSync(stampFile, stamp);
  console.log(`dist/server-site/index.html: ${(skeleton.length / 1024).toFixed(0)} KB, build ${id}; wiki: ${wiki.files.length} files`);
} else {
  const out = entry === "main" ? "lanes.html" : `${entry}.html`;
  writeFileSync(join(here, "dist", out), page);
  writeFileSync(join(here, "dist", `local-${out}`), skeleton);
  console.log(`dist/${out}: ${(page.length / 1024).toFixed(0)} KB`);
}

/** Every file under a folder, by its path from there, in order. */
function filesUnder(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && f.name !== ".DS_Store")
    .map((f) => join(f.parentPath, f.name).slice(dir.length + 1))
    .sort();
}
/** What the server's page is made of: the page's source and pictures, the packages, the builders and the libraries' versions. */
function madeOf() {
  const root = join(here, "..", "..");
  const dirs = ["apps/web/src", "apps/web/assets", ...readdirSync(join(root, "packages")).map((p) => `packages/${p}/src`)].filter((d) => existsSync(join(root, d)));
  const files = [...dirs.flatMap((d) => filesUnder(join(root, d)).map((f) => `${d}/${f}`)), "package-lock.json", ...readdirSync(here).filter((f) => f.endsWith(".mjs")).map((f) => `apps/web/${f}`)];
  const h = createHash("sha256");
  for (const f of files) {
    const s = statSync(join(root, f));
    h.update(`${f}\0${s.size}\0${s.mtimeMs}\n`);
  }
  return h.digest("hex");
}

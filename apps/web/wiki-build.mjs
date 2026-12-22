// Writes the wiki (apps/web/src/wiki) as static files into a folder: one page an article, the home page, a page a
// section, the search page and its index, the stylesheet and the one script. build.mjs --site calls it for
// dist/site/wiki; the wiki's guard tests call it for a folder of their own.
import { build } from "esbuild";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The wiki, rendered and not yet written: its files by name, what the guard tests would fail on, the links to planned
 * articles not written yet, and notes for the writers.
 */
export async function renderWikiFiles({ buildId = "local" } = {}) {
  const site = await build({ entryPoints: [join(here, "src", "wiki", "site.ts")], bundle: true, format: "esm", platform: "node", write: false, legalComments: "none" });
  const { renderWiki } = await import(`data:text/javascript;base64,${Buffer.from(site.outputFiles[0].text).toString("base64")}`);
  const themes = readFileSync(join(here, "src", "themes.css"), "utf8");
  const { files, problems, pending, notes } = renderWiki({ themes, build: buildId });
  const client = await build({ entryPoints: [join(here, "src", "wiki", "client.ts")], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2020", write: false, legalComments: "none" });
  files["wiki.js"] = client.outputFiles[0].text;
  return { files, problems, pending, notes };
}

/** The pages a rendered wiki holds, by name without ".html": the only ones the game's page may link (wikilink.ts). */
export const pageNames = (files) =>
  Object.keys(files)
    .filter((n) => n.endsWith(".html"))
    .map((n) => n.slice(0, -5))
    .sort();

/**
 * Writes the wiki into `out` (emptied first): `rendered` if the caller has it, else rendered here. Returns the files
 * written, what the guard tests would fail on, the links to planned articles not written yet, and notes for the writers.
 */
export async function writeWiki(out, { buildId = "local" } = {}, rendered) {
  const { files, problems, pending, notes } = rendered ?? (await renderWikiFiles({ buildId }));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [name, text] of Object.entries(files)) writeFileSync(join(out, name), text);
  return { files: Object.keys(files), problems, pending, notes };
}

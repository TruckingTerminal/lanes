// The replay build (apps/web/src/cuts.ts REPLAY_BUILD; the red team's checkpoint review, finding 10): a content hash of every
// source module the live replay runs, so a page never starts from a cut another replay wrote, even after a page-only
// republish that changed the replay. keeper.ts stays out on purpose: it only writes the store's documents (a page's day
// hashes, the owner's checkpoint), and nothing in it changes the world a page computes from them.
// Shared by the page's build (build.mjs) and the node replay (apps/sim/src/live-days.ts), which must name the same build
// as the page whose hashes it is compared with.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export function replayBuild() {
  const root = join(here, "..", "..");
  const files = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir).sort()) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".ts")) files.push(p);
    }
  };
  for (const pkg of ["engine", "agents", "config", "data"]) walk(join(root, "packages", pkg, "src"));
  for (const f of ["game.ts", "live.ts", "books.ts", "trucknos.ts", "cuts.ts"]) files.push(join(here, "src", f));
  const h = createHash("sha256");
  for (const f of files) h.update(f.slice(root.length)).update("\0").update(readFileSync(f)).update("\0");
  return h.digest("hex").slice(0, 16);
}

/**
 * The notes build (apps/web/src/cuts.ts NOTES_BUILD): a content hash of the page code a browser's own copy of a world holds
 * the work of, beyond the replay build's. That is every file that keeps page notes (a `keepNote("name", MAP)` line, books.ts
 * keepNote) or adds an hour hook (books.ts afterHour) whole, the copies' own code (cuts.ts, testcuts.ts), and the code
 * anywhere in the page that those files' hooks, the books' reader on the ledger and the records' listener (hear.ts) reach,
 * bundled and shaken down to what they call (esbuild, every other page module taken as free of side effects). An update that
 * changes none of it keeps the copies; one that changes any of it sends each device once to the first day.
 */
export async function notesBuild() {
  const { build } = await import("esbuild");
  const src = join(here, "src");
  const root = join(here, "..", "..");
  const keepers = notesFiles();
  const roots = new Set(keepers);
  const r = await build({
    stdin: { contents: `${keepers.map((f) => `import ${JSON.stringify(`./${f.slice(src.length + 1)}`)};`).join("\n")}\nexport { booksAfterHour, watchBooks } from "./books.js";\nexport { hearRecords } from "./hear.js";\n`, resolveDir: src, loader: "ts" },
    absWorkingDir: root,
    bundle: true,
    format: "esm",
    write: false,
    treeShaking: true,
    minify: false,
    platform: "browser",
    target: "es2020",
    jsx: "automatic",
    jsxImportSource: "preact",
    loader: { ".png": "empty", ".json": "json" },
    external: ["@lanes/*", "preact", "preact/*"],
    define: { __LANES_TEST__: "false", __LANES_BUILD__: '"notes"', __LANES_REPLAY__: '"notes"', __LANES_NOTES__: '"notes"' },
    logLevel: "silent",
    plugins: [
      {
        name: "notes-reach",
        setup(b) {
          b.onResolve({ filter: /^\.\.?\// }, async (a) => {
            if (a.pluginData === "inner") return undefined;
            const res = await b.resolve(a.path, { resolveDir: a.resolveDir, kind: a.kind, importer: a.importer, pluginData: "inner" });
            if (res.errors.length) return { errors: res.errors };
            return { path: res.path, sideEffects: roots.has(res.path) };
          });
        },
      },
    ],
  });
  const h = createHash("sha256");
  for (const f of [...keepers, join(src, "cuts.ts"), join(src, "testcuts.ts")]) if (existsSync(f)) h.update(f.slice(root.length)).update("\0").update(readFileSync(f)).update("\0");
  h.update(r.outputFiles[0].text);
  return h.digest("hex").slice(0, 16);
}

/** The files that keep page notes (a keepNote line) or add an hour hook (an afterHour line), and books.ts, sorted. */
export function notesFiles() {
  const src = join(here, "src");
  const all = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir).sort()) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f)) all.push(p);
    }
  };
  walk(src);
  return all.filter((p) => p === join(src, "books.ts") || /\b(?:keepNote\(\s*["'`]|afterHour\(\s*(?:\(|function|[A-Za-z_$]))/.test(readFileSync(p, "utf8"))).sort();
}

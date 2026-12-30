// Makes one file of the server, for a machine that has only Node (22.15 or later):
//
//     node apps/server/tools/bundle.mjs [folder]     (by default lanes-server-app, beside the repo's folder)
//
// It builds the page when that is out of date, and writes into the folder, which has to be empty or not there yet:
//
//     server.mjs     the start command and the owner's commands: node server.mjs help
//     page/          the page's files
//
// The data isn't in it: LANES_DATA says where that is, and by default it is a folder lanes-server-data beside this one.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { worldBuild } from "../../web/server-build.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");
const args = process.argv.slice(2);
if (args.length > 1 || args[0]?.startsWith("-")) {
  console.error("usage: node apps/server/tools/bundle.mjs [folder]");
  process.exit(2);
}
const out = resolve(args[0] ?? join(root, "..", "lanes-server-app"));
if (existsSync(out) && (!statSync(out).isDirectory() || readdirSync(out).length > 0)) {
  console.error(`${out} has something in it. A bundle goes into a new or empty folder, so the one before it is still there to go back to.`);
  process.exit(1);
}

// The page and the server come from the same files: the page's build is skipped only when none of its files changed.
execFileSync(process.execPath, [join(root, "apps", "web", "build.mjs"), "--server", "--if-old"], { stdio: "inherit" });
const page = join(root, "apps", "web", "dist", "server-site");
const { build: pageBuild } = JSON.parse(readFileSync(join(page, "version.json"), "utf8"));
const world = worldBuild();

// Which of the two programs it is: the start command has no words, only flags, and every command of the owner's has a word first.
const entry = `const [word] = process.argv.slice(2);
if (word === undefined || (word.startsWith("--") && word !== "--help")) await import("./src/main.ts");
else await import("./src/admin/cli.ts");
`;
const result = await build({
  stdin: { contents: entry, resolveDir: join(here, ".."), sourcefile: "server.ts", loader: "ts" },
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  jsx: "automatic",
  jsxImportSource: "preact",
  // The page's records reach its pictures, and the server shows none: each loads as an empty address, as from the source (src/boot.ts).
  plugins: [{ name: "no-pictures", setup: (b) => b.onLoad({ filter: /\.png$/ }, () => ({ contents: 'export default "";', loader: "js" })) }],
  define: { __LANES_WORLD__: JSON.stringify(world), __LANES_BUNDLE__: "true" },
  legalComments: "none",
  write: false,
});
// What the programs tell the owner to run is run from this file here.
const js = result.outputFiles[0].text
  .replaceAll("npm run server:admin -- ", "node server.mjs ")
  .replaceAll("npm run server [-- --accept-gap]", "node server.mjs [--accept-gap]")
  .replaceAll("npm run server -- ", "node server.mjs ")
  .replaceAll("npm run server", "node server.mjs");

// Whole or not at all: under a passing name, then in its place.
const making = join(dirname(out), `.${basename(out)}.${process.pid}.tmp`);
try {
  mkdirSync(making, { recursive: true });
  writeFileSync(join(making, "server.mjs"), `// LANES server. World build ${world}, page build ${pageBuild}. Made by apps/server/tools/bundle.mjs.\n${js}`);
  cpSync(page, join(making, "page"), { recursive: true });
  renameSync(making, out); // takes the place of an empty folder, and of nothing else
} catch (err) {
  rmSync(making, { recursive: true, force: true });
  throw err;
}
console.log(`${out}: server.mjs (${(js.length / 1024 / 1024).toFixed(1)} MB) and page/. World build ${world}, page build ${pageBuild}.`);

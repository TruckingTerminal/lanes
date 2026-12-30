import { existsSync, readdirSync, readFileSync, statSync, type Stats } from "node:fs";
import { join } from "node:path";
import { fileSum, shaOf } from "../store/files.js";

/**
 * The page's files, from a list made once at the start: a request's path is looked up in it as it stands, and never becomes a
 * path on the disk.
 *
 * What a browser keeps of them. A file with its own hash in its name (`truck.<hash>.png`) can't be another one under that
 * address, so a browser keeps it for good and doesn't ask again. Every other file a browser keeps too, but asks about at
 * each use, with the validator it came with: it gets a short "not changed", or the file as it is now. The first page is one
 * of these whatever it is called, so a new release reaches every player at the next visit.
 */

export interface PageFile {
  type: string;
  bytes: number;
  /** Its content, or where on the disk it is. */
  from: Buffer | string;
  /** Which file on the disk it was when the list was made (stampOf); null for one in memory. */
  stamp: string | null;
  /** Its validator, and whether a browser may keep it for good. Read from its content the first time it is asked for. */
  kept(): Kept;
}
export interface Kept {
  etag: string;
  forGood: boolean;
}
export interface Pages {
  /** The name of this release of the page: what its build wrote in version.json, or a hash of its first page. */
  build: string;
  files: ReadonlyMap<string, PageFile>;
}

const TYPES: Readonly<Record<string, string>> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  ico: "image/x-icon",
  woff2: "font/woff2",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
};

/** What is served until the page has been built. */
const STAND_IN = '<!doctype html><html lang="en"><meta charset="utf-8"><title>LANES</title><p>LANES</p></html>\n';

/** A file on the disk as it stands: another content, or another file in its place, has another stamp. */
export const stampOf = (s: Stats): string => `${s.ino} ${s.size} ${s.mtimeMs} ${s.ctimeMs}`;

/** The hash in a name: 16 of its hex digits or more, between a dot or a dash and the ending. */
const NAMED = /[.-]([0-9a-f]{16,64})\.[a-z0-9]+$/;
/** A name counts only when the hash in it is the content's own (the start of its SHA-256). */
const keptAs = (name: string, sha: string): Kept => {
  const named = NAMED.exec(name)?.[1];
  return { etag: `"${sha.slice(0, 32)}"`, forGood: named !== undefined && sha.startsWith(named) };
};

function onDisk(path: string, name: string): PageFile {
  const s = statSync(path);
  let kept: Kept | null = null;
  return { type: TYPES[name.split(".").at(-1)!.toLowerCase()] ?? "application/octet-stream", bytes: s.size, from: path, stamp: stampOf(s), kept: () => (kept ??= keptAs(name, fileSum(path).sha256)) };
}

/** What a request that names the validators it has (If-None-Match) is told: whether one of them is this file's. */
export const hasIt = (header: string | undefined, etag: string): boolean => header !== undefined && header.split(",").some((x) => x.trim().replace(/^W\//, "") === etag);

/** Lists the files in the page's folder, or gives the one-line page when the folder has no index.html. */
export function openPages(dir: string): Pages {
  const files = new Map<string, PageFile>();
  const index = join(dir, "index.html");
  const html = existsSync(index) ? readFileSync(index) : Buffer.from(STAND_IN);
  if (existsSync(index)) {
    const walk = (at: string, url: string): void => {
      for (const f of readdirSync(at, { withFileTypes: true })) {
        const path = join(at, f.name);
        const name = `${url}/${encodeURIComponent(f.name)}`;
        if (f.name.startsWith(".")) continue;
        if (f.isDirectory()) walk(path, name);
        // Only the folder's own files are listed, and no links.
        else if (f.isFile()) files.set(name, onDisk(path, f.name));
      }
    };
    walk(dir, "");
  }
  const sha = shaOf(html);
  const first: PageFile = { type: TYPES.html!, bytes: html.length, from: html, stamp: null, kept: () => keptAs("index.html", sha) };
  files.set("/", first);
  files.set("/index.html", first);
  return { build: buildIn(dir) ?? sha.slice(0, 16), files };
}

function buildIn(dir: string): string | null {
  try {
    const { build } = JSON.parse(readFileSync(join(dir, "version.json"), "utf8")) as { build?: unknown };
    return typeof build === "string" && build !== "" ? build : null;
  } catch {
    return null;
  }
}

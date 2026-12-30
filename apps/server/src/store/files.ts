import { createHash, randomBytes } from "node:crypto";
import { closeSync, copyFileSync, existsSync, fsyncSync, mkdirSync, openSync, readdirSync, readSync, realpathSync, renameSync, rmSync, writeSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

/**
 * The server's files: where each one is in a data folder, and writing them so that a machine that stops at any moment
 * leaves a file whole or not there at all. Folders are made for their owner alone.
 *
 *     accounts.sqlite
 *     worlds/<world>/world.sqlite
 *     worlds/<world>/world.held
 *     worlds/<world>/cuts/<day>-<the start of its SHA-256>.gz
 */

export const ACCOUNTS_FILE = "accounts.sqlite";
export const WORLDS_DIR = "worlds";
export const WORLD_FILE = "world.sqlite";
export const CUTS_DIR = "cuts";
/** Held by the program that writes to the world, for as long as it runs (sqlite.ts). It is empty, and no part of a backup. */
export const HELD_FILE = "world.held";
export const BACKUPS_DIR = "backups";

/** A world's name, which is its folder's: small letters, digits and dashes, 64 at most. */
const WORLD_NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** A cut's file (wire.ts cutName). */
const CUT_FILE = /^\d{1,9}-[0-9a-f]{16}\.gz$/;
export const isWorldName = (name: string): boolean => WORLD_NAME.test(name);
export const isCutFile = (name: string): boolean => CUT_FILE.test(name);

/** A world's own folder in a data folder. Throws for a name that isn't one. */
export function worldDir(data: string, world: string): string {
  if (!isWorldName(world)) throw new Error(`"${world}" can't be a world's name: it takes small letters, digits and dashes, 64 at most`);
  return join(data, WORLDS_DIR, world);
}
export const accountsPath = (data: string): string => join(data, ACCOUNTS_FILE);

/** The worlds a data folder holds, by name. */
export function worldsIn(data: string): string[] {
  const dir = join(data, WORLDS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => isWorldName(f) && existsSync(join(dir, f, WORLD_FILE)))
    .sort();
}

/** The git working tree a path is in, whether or not the path is there yet, or null. No data goes into one. */
export function gitTreeOf(path: string): string | null {
  let at = resolve(path);
  while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
  for (at = realpathSync(at); ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}

/** Has the drive keep what was written to a file, or a folder's list of names. */
export function syncPath(path: string): void {
  const fd = openSync(path, "r");
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

/** Makes a folder and the ones above it that aren't there, on disk when it returns. */
export function makeDir(path: string): void {
  const dir = resolve(path);
  if (existsSync(dir)) return;
  makeDir(dirname(dir));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  syncPath(dirname(dir));
}

/** What a file is called until it is whole. */
const unfinished = (name: string): string => `.${name}.${randomBytes(6).toString("hex")}.tmp`;
export const isUnfinished = (name: string): boolean => name.startsWith(".") && name.endsWith(".tmp");

/** Writes a file: under a passing name, on disk, then in its place. */
export function writeWhole(path: string, bytes: Uint8Array): void {
  put(path, (tmp) => {
    const fd = openSync(tmp, "wx", 0o600);
    try {
      for (let at = 0; at < bytes.length; ) at += writeSync(fd, bytes, at);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  });
}

/** Copies a file in the same way. */
export function copyWhole(from: string, to: string): void {
  put(to, (tmp) => {
    copyFileSync(from, tmp);
    syncPath(tmp);
  });
}

function put(path: string, write: (tmp: string) => void): void {
  const dir = dirname(path);
  const tmp = join(dir, unfinished(basename(path)));
  try {
    write(tmp);
    renameSync(tmp, path);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw e;
  }
  syncPath(dir);
}

export const shaOf = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

/** A file's length and SHA-256, read a piece at a time. */
export function fileSum(path: string): { bytes: number; sha256: string } {
  const fd = openSync(path, "r");
  try {
    const h = createHash("sha256");
    const piece = Buffer.allocUnsafe(1 << 20);
    let bytes = 0;
    for (let got; (got = readSync(fd, piece, 0, piece.length, null)) > 0; bytes += got) h.update(piece.subarray(0, got));
    return { bytes, sha256: h.digest("hex") };
  } finally {
    closeSync(fd);
  }
}

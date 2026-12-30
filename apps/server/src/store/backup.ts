import { closeSync, existsSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { rollHash, RH0 } from "../../../web/src/cuts.js";
import { markOf, Replica, WORLD_BUILD } from "../../../web/src/shared/replica.js";
import { cutName, entryLine, type CutRef, type DayMark } from "../../../web/src/shared/wire.js";
import { openDb } from "../db.js";
import { ACCOUNTS_FILE, accountsPath, copyWhole, CUTS_DIR, fileSum, gitTreeOf, isCutFile, isUnfinished, isWorldName, makeDir, syncPath, WORLD_FILE, worldDir, WORLDS_DIR, worldsIn, writeWhole } from "./files.js";
import { sqliteStore } from "./sqlite.js";
import type { WorldStore } from "./types.js";

/**
 * Backups of a data folder. A backup is a folder of its own, laid out as the data folder is (files.ts), with a list of its
 * files beside them: each world's database and the newest cut of it, and the accounts. It is taken while the server runs.
 * A folder with no list isn't a backup.
 */

export const LIST_FILE = "backup.json";
/** How many of the newest the server keeps. */
export const KEEP_BACKUPS = 14;
/** And for how many weeks, wherever older ones are dropped, the first of each week stays. */
export const KEEP_WEEKS = 8;

export interface BackupWorld {
  world: string;
  /** The last entry's number, and the last day with a mark. */
  head: number;
  day: number | null;
  /** The cut it holds (wire.ts cutName), the newest whole one; null when the world has none yet. */
  cut: string | null;
}
export interface BackupList {
  v: 1;
  /** When it was begun (real ms). */
  madeMs: number;
  worlds: BackupWorld[];
  accounts: boolean;
  /** Every file but this one, by its place in the folder. */
  files: { path: string; bytes: number; sha256: string }[];
}

export interface BackupOptions {
  /** The data folder. */
  data: string;
  /** The folder the backups are in: this one gets a folder there named for its time. */
  to: string;
  /** The worlds to take, each of which has to be there; by default every one the data folder holds. */
  worlds?: readonly string[];
  /**
   * Then drop the older backups in `to`, all but the newest `keep` (this one among them) and the first of each week for
   * KEEP_WEEKS weeks. Without it none is dropped.
   */
  keep?: number;
  now?: () => number;
}
export interface BackupMade {
  dir: string;
  list: BackupList;
  /** Cuts it passed over because their files aren't whole, as "<world> <cut>". */
  damaged: string[];
  /** Worlds it left out because they hold nothing yet: one that is being made, or was given up on. */
  empty: string[];
  /** The older backups it dropped. */
  dropped: string[];
}

const NAME = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/;
const nameOf = (ms: number): string => new Date(ms).toISOString().replace(/[:.]/g, "-");
const msOf = (name: string): number => Date.parse(name.replace(/T(..)-(..)-(..)-/, "T$1:$2:$3."));
const DAY_MS = 86_400_000;
/** The week a time falls in, from Monday 00:00 UTC on. (1970 began on a Thursday.) */
const weekOf = (ms: number): number => Math.floor((ms / DAY_MS + 3) / 7);

/**
 * Takes a backup. Each database is copied as it stood at one moment, while others go on writing to it. It runs in one go and
 * holds its thread until it is done, so a server has it run in a process of its own. Throws, with nothing left behind, when
 * a file can't be read or written.
 */
export function backup(o: BackupOptions): BackupMade {
  const madeMs = (o.now ?? Date.now)();
  const names = [...(o.worlds ?? worldsIn(o.data))];
  const accounts = existsSync(accountsPath(o.data));
  if (!names.length && !accounts) throw new Error(`there is nothing to back up in ${o.data}`);
  outsideGit(o.to);
  makeDir(o.to);
  const name = nameOf(madeMs);
  const dir = join(o.to, name);
  const making = join(o.to, `.${name}.${process.pid}.tmp`);
  const damaged: string[] = [];
  const none: string[] = [];
  try {
    makeDir(making);
    // The accounts last: a player whose order is in a world's copy is in theirs.
    const worlds: BackupWorld[] = [];
    for (const w of names) {
      const got = copyWorld(o.data, making, w, damaged);
      if (got) worlds.push(got);
      else if (o.worlds) throw new Error(`the world ${w} hasn't been made yet`);
      else none.push(w);
    }
    if (!worlds.length && !accounts) throw new Error(`there is nothing to back up in ${o.data}`);
    if (accounts) copyDb(accountsPath(o.data), accountsPath(making));
    const files = filesIn(making).map((path) => ({ path, ...fileSum(join(making, path)) }));
    const list: BackupList = { v: 1, madeMs, worlds, accounts, files };
    writeWhole(join(making, LIST_FILE), Buffer.from(`${JSON.stringify(list, null, 2)}\n`));
    renameSync(making, dir);
    syncPath(o.to);
    return { dir, list, damaged, empty: none, dropped: o.keep === undefined ? [] : thinBackups(o.to, name, Math.max(1, o.keep), madeMs) };
  } catch (e) {
    rmSync(making, { recursive: true, force: true });
    throw e;
  }
}

/** A database's copy at one moment, in one file that only its owner can read, on disk when it returns. */
function copyDb(from: string, to: string): void {
  closeSync(openSync(to, "wx", 0o600)); // SQLite fills an empty file, and leaves its mode as it is
  const db = openDb(from, { readOnly: true });
  try {
    db.prepare("VACUUM INTO ?").run(to);
  } finally {
    db.close();
  }
  syncPath(to);
  syncPath(dirname(to));
}

/** One world's database and its newest whole cut; null, with nothing copied, for a store that holds no world yet. */
function copyWorld(data: string, making: string, world: string, damaged: string[]): BackupWorld | null {
  const from = worldDir(data, world);
  const to = worldDir(making, world);
  makeDir(join(to, CUTS_DIR));
  copyDb(join(from, WORLD_FILE), join(to, WORLD_FILE));
  const copy = sqliteStore(to, { readOnly: true });
  let got: Omit<BackupWorld, "world" | "cut"> | null = null;
  let cut: CutRef | null = null;
  try {
    if (copy.info() !== null) got = { head: copy.head(), day: copy.days(1)[0]?.day ?? null };
    for (const c of copy.cuts()) {
      const file = `${cutName(c)}.gz`;
      if (whole(join(from, CUTS_DIR, file), c)) {
        copyWhole(join(from, CUTS_DIR, file), join(to, CUTS_DIR, file));
        cut = c;
        break;
      }
      damaged.push(`${world} ${cutName(c)}`);
    }
  } finally {
    copy.close();
  }
  if (!got) {
    rmSync(to, { recursive: true, force: true });
    return null;
  }
  // The copy names the one cut it has, and is one plain file again.
  const db = openDb(join(to, WORLD_FILE));
  try {
    db.prepare("DELETE FROM cuts WHERE sha IS NOT ?").run(cut?.sha ?? null);
    db.exec("PRAGMA journal_mode = DELETE");
  } finally {
    db.close();
  }
  syncPath(join(to, WORLD_FILE));
  return { world, ...got, cut: cut && cutName(cut) };
}

function whole(path: string, c: CutRef): boolean {
  if (!existsSync(path)) return false;
  const sum = fileSum(path);
  return sum.bytes === c.bytes && sum.sha256 === c.sha;
}

const filesIn = (dir: string): string[] =>
  (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => statSync(join(dir, f)).isFile())
    .map((f) => f.split("\\").join("/"))
    .sort();

/** The backups in a folder, the oldest first. */
export function backupsIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => NAME.test(f) && existsSync(join(dir, f, LIST_FILE)))
    .sort();
}

/**
 * Of the backups named, the oldest first, the ones to drop: all but the newest `keep`, and the first of each week until it is
 * KEEP_WEEKS weeks old.
 */
export function pastKeeping(names: readonly string[], keep: number, nowMs: number): string[] {
  const firsts = names.filter((f, i) => i === 0 || weekOf(msOf(f)) !== weekOf(msOf(names[i - 1]!)));
  const weekly = new Set(firsts.filter((f) => nowMs - msOf(f) <= KEEP_WEEKS * 7 * DAY_MS));
  return names.slice(0, -keep).filter((f) => !weekly.has(f));
}

/** Drops the backups past keeping but never the one just made, and what one that was cut off left a day ago or more. It touches nothing else there. */
function thinBackups(dir: string, made: string, keep: number, nowMs: number): string[] {
  const old = pastKeeping(backupsIn(dir), keep, nowMs).filter((f) => f !== made);
  for (const f of old) rmSync(join(dir, f), { recursive: true, force: true });
  for (const f of readdirSync(dir)) {
    const begun = isUnfinished(f) ? /^\.(.{24})\.\d+\.tmp$/.exec(f)?.[1] : undefined;
    if (begun !== undefined && NAME.test(begun) && begun < nameOf(nowMs - DAY_MS)) rmSync(join(dir, f), { recursive: true, force: true });
  }
  return old;
}

function outsideGit(path: string): void {
  const tree = gitTreeOf(path);
  if (tree !== null) throw new Error(`${path} is inside the git working tree ${tree}: the world's data stays out of one`);
}

/** What a check of a world found: nothing wrong, or it throws. */
export interface WorldChecked {
  world: string;
  head: number;
  /** The day of the cut it was replayed from, and that cut's build; null when it was replayed from its first entry. */
  cutDay: number | null;
  cutBuild: string | null;
  /** The days whose world was worked out again and has the hash that was kept, and the days whose entries do. */
  worldDays: number;
  listDays: number;
}

/** Entries read at once. */
const PAGE = 2_000;

/**
 * Checks a world against what its store kept of it. Every day's running hash is worked out again from the first entry on;
 * then the world is replayed from its newest cut to its last entry, and each day it passes has to have the hash that was
 * kept, the cut's own day with it. A cut another build wrote is taken too: `cutBuild` says whose it was. Throws at the first
 * thing that differs.
 */
export async function checkWorld(store: WorldStore, o: { build?: string } = {}): Promise<WorldChecked> {
  const info = store.info();
  if (!info) throw new Error("there is no world in it");
  const no = (why: string): Error => new Error(`the world ${info.world} isn't as it was kept: ${why}`);
  const head = store.head();
  const marks = store.days(Infinity);

  const cut = store.newestCut();
  if (cut && cut.n > head) throw no(`the cut of day ${cut.day} is of a longer list`);

  let rh = RH0;
  let next = 0;
  for (let n = 0; n < head; ) {
    const page = store.read(n, PAGE);
    if (!page.length) throw no(`its list ends at entry ${n}, and has ${head}`);
    for (const e of page) {
      rh = rollHash(rh, [entryLine(e)]);
      n = e.n;
      if (cut?.n === n && cut.rh !== rh) throw no(`the cut of day ${cut.day} is of another list`);
      const m = marks[next];
      if (m?.n !== n) continue;
      if (e.k !== "hour" || e.t !== m.t || m.t !== m.day * 1440) throw no(`day ${m.day} doesn't end at entry ${n}`);
      if (m.rh !== rh) throw no(`its entries up to day ${m.day} aren't the ones the day was kept with`);
      next++;
    }
  }
  if (next < marks.length) throw no(`day ${marks[next]!.day} ends at entry ${marks[next]!.n}, which its list doesn't have in its place`);

  const build = o.build ?? WORLD_BUILD;
  const kept = new Map(marks.map((m) => [m.day, m]));
  const differs = (a: DayMark, b: DayMark): boolean => a.day !== b.day || a.t !== b.t || a.n !== b.n || a.hash !== b.hash || a.rh !== b.rh;
  let worldDays = 0;
  let r: Replica;
  if (cut) {
    const m = kept.get(cut.day);
    if (m && differs(m, cut)) throw no(`the cut of day ${cut.day} isn't that day's`);
    r = await Replica.fromCut(info, cut, gunzipSync(store.cutBody(cut)).toString("utf8"), { build, accept: [cut.worldBuild] });
    if (m) worldDays++;
  } else r = Replica.fresh(info, build);
  while (r.n < head) {
    for (const e of store.read(r.n, PAGE)) {
      const done = r.apply(e);
      const m = done.k === "hour" && done.day !== null ? kept.get(done.day) : undefined;
      if (!m) continue;
      if (differs(m, await markOf(r.cutText()))) throw no(`replayed, day ${m.day} ends in another world`);
      worldDays++;
    }
  }
  return { world: info.world, head, cutDay: cut?.day ?? null, cutBuild: cut?.worldBuild ?? null, worldDays, listDays: marks.length };
}

export interface RestoreOptions {
  /** A backup's own folder. */
  from: string;
  /** The folder it becomes: one that isn't there, or an empty one. */
  into: string;
  /** The world build that replays it (replica.ts WORLD_BUILD). */
  build?: string;
}
export interface Restored {
  dir: string;
  list: BackupList;
  worlds: WorldChecked[];
}

/**
 * Makes a data folder from a backup. Every file has to be the one the backup's list names, each database has to pass
 * SQLite's own check, and each world has to pass checkWorld; only then is the folder put in its place. When anything
 * is wrong it throws, and `into` is as it was.
 */
export async function restore(o: RestoreOptions): Promise<Restored> {
  const into = existsSync(o.into) ? realpathSync(o.into) : resolve(o.into);
  empty(into);
  outsideGit(into);
  const list = readList(o.from);
  makeDir(dirname(into));
  const making = join(dirname(into), `.${basename(into)}.restoring.${process.pid}.tmp`);
  try {
    makeDir(making);
    for (const f of list.files) {
      const to = join(making, f.path);
      makeDir(dirname(to));
      copyWhole(join(o.from, f.path), to);
      const got = fileSum(to);
      if (got.bytes !== f.bytes || got.sha256 !== f.sha256) throw new Error(`the backup is damaged: ${f.path} isn't the file it was made with`);
    }
    if (list.accounts) sound(accountsPath(making));
    const worlds: WorldChecked[] = [];
    for (const w of list.worlds) {
      const dir = worldDir(making, w.world);
      sound(join(dir, WORLD_FILE));
      const store = sqliteStore(dir, { readOnly: true });
      try {
        worlds.push(await checkWorld(store, { build: o.build }));
      } finally {
        store.close();
      }
    }
    empty(into);
    renameSync(making, into); // takes the place of an empty folder, and of nothing else
    syncPath(dirname(into));
    return { dir: into, list, worlds };
  } catch (e) {
    rmSync(making, { recursive: true, force: true });
    throw e;
  }
}

function empty(into: string): void {
  if (!existsSync(into)) return;
  if (!statSync(into).isDirectory()) throw new Error(`${into} is a file, not a folder`);
  if (readdirSync(into).length) throw new Error(`${into} has something in it: a backup is restored into a new or empty folder`);
}

/** SQLite's own check of a database, all of it. */
function sound(path: string): void {
  const bad = (why: string, cause?: unknown): Error => new Error(`the database ${basename(path)} is damaged: ${why}`, { cause });
  let said: string[];
  let astray: number;
  try {
    const db = openDb(path, { readOnly: true });
    try {
      said = db.prepare("PRAGMA integrity_check").all().map((r) => String(r.integrity_check));
      astray = db.prepare("PRAGMA foreign_key_check").all().length;
    } finally {
      db.close();
    }
  } catch (e) {
    throw bad((e as Error).message, e);
  }
  if (said.length !== 1 || said[0] !== "ok") throw bad(said.slice(0, 3).join("; "));
  if (astray) throw bad("a row names one that isn't there");
}

/** A backup's list, checked: whole, with no file outside the places a data folder has. */
export function readList(dir: string): BackupList {
  const path = join(dir, LIST_FILE);
  if (!existsSync(path)) throw new Error(`${dir} isn't a backup: it has no ${LIST_FILE}`);
  let list: Partial<BackupList> | null = null;
  try {
    list = JSON.parse(readFileSync(path, "utf8")) as Partial<BackupList> | null;
  } catch {
    /* said below */
  }
  const isWhole = (l: Partial<BackupList> | null): l is BackupList =>
    l?.v === 1 &&
    typeof l.madeMs === "number" &&
    typeof l.accounts === "boolean" &&
    Array.isArray(l.worlds) &&
    l.worlds.every((w) => typeof w?.world === "string" && isWorldName(w.world)) &&
    Array.isArray(l.files) &&
    l.files.every((f) => typeof f?.path === "string" && hasPlace(f.path) && typeof f.bytes === "number" && typeof f.sha256 === "string");
  if (!isWhole(list)) throw new Error(`the backup is damaged: its ${LIST_FILE} doesn't read as one`);
  const files = new Set(list.files.map((f) => f.path));
  for (const w of list.worlds) if (!files.has(`${WORLDS_DIR}/${w.world}/${WORLD_FILE}`)) throw new Error(`the backup is damaged: it doesn't list the world ${w.world}'s database`);
  if (list.accounts && !files.has(ACCOUNTS_FILE)) throw new Error("the backup is damaged: it doesn't list the accounts");
  return list;
}

/** Whether a listed file is one of a data folder's. */
function hasPlace(path: string): boolean {
  if (path === ACCOUNTS_FILE) return true;
  const [worlds, world, ...rest] = path.split("/");
  if (worlds !== WORLDS_DIR || world === undefined || !isWorldName(world)) return false;
  return rest.length === 1 ? rest[0] === WORLD_FILE : rest.length === 2 && rest[0] === CUTS_DIR && isCutFile(rest[1]!);
}

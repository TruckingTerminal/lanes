import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { RULESET } from "../../../web/src/game.js";
import { markOf, Replica, WORLD_BUILD } from "../../../web/src/shared/replica.js";
import type { CutRef, DayMark } from "../../../web/src/shared/wire.js";
import { checkWorld } from "../store/backup.js";
import { worldDir, writeWhole } from "../store/files.js";
import { sqliteStore } from "../store/sqlite.js";
import type { WorldStore } from "../store/types.js";
import { pickWorld } from "./world.js";

/**
 * The `verify` command. It checks the world against what its store kept of it (store/backup.ts checkWorld), and, when another
 * build of the program runs the world, it first answers the question of a release: does this build make the same world? Then
 * this build replays the last game days and has to come to each day's hash as it was kept.
 *
 * A build that passes is written down in the world's folder, in PASSED_FILE, and the server started from it goes on from the
 * other build's cut. A build that doesn't pass changes nothing of the world, and the server takes no cut of the other's from
 * it: a pass it had from an earlier day is taken back.
 */

export const VERIFY_USAGE = "verify                               checks the world against what was kept of it; from a new release, also that the release makes the same world";

/** A release check replays this many of the last game days, or more. */
export const RELEASE_DAYS = 4;
export const PASSED_FILE = "passed.json";

/** A build that passed on a world: it made the same days as the build `from`, and may start from its cuts. */
export interface Pass {
  from: string;
  to: string;
  /** When it passed (real ms), and the first and the last of the days that came out the same. */
  atMs: number;
  days: [number, number];
}

const isPass = (x: Partial<Pass> | null): x is Pass => typeof x?.from === "string" && typeof x.to === "string" && typeof x.atMs === "number" && Array.isArray(x.days);

/** The builds that passed on the world in this folder. A file that doesn't read as one holds none. */
function passesIn(dir: string): Pass[] {
  const path = join(dir, PASSED_FILE);
  if (!existsSync(path)) return [];
  try {
    const got = JSON.parse(readFileSync(path, "utf8")) as { v?: unknown; passed?: unknown } | null;
    return got?.v === 1 && Array.isArray(got.passed) ? (got.passed as (Partial<Pass> | null)[]).filter(isPass) : [];
  } catch {
    return [];
  }
}

/** The builds whose cuts `build` may start the world in this folder from (world/types.ts HostOptions.accept). */
export const passedBuilds = (dir: string, build: string): string[] => passesIn(dir).flatMap((p) => (p.to === build ? [p.from] : []));

/** What a release check found. `builds`: the ones whose days came out the same, whose cuts this one may start from. */
export type ReleaseChecked = { ok: true; builds: string[]; fromDay: number | null; days: [number, number] } | { ok: false; why: string };

const messageOf = (err: unknown): string => String((err as { message?: string } | null)?.message ?? err);
const sameList = (a: DayMark, b: DayMark): boolean => a.day === b.day && a.t === b.t && a.n === b.n && a.rh === b.rh;
/** Entries read at once. */
const PAGE = 2_000;

/**
 * Replays the world's last RELEASE_DAYS game days or more with this build, from another build's cut, or all of them when no
 * cut that old can be used, and compares each day's hash with the one that was kept. Null when there is nothing to ask: the
 * newest cut is this build's own, or there is none. It only reads. Throws when the store's list isn't the one its days were
 * kept with: that says nothing about the build.
 */
export async function checkRelease(store: WorldStore, build: string): Promise<ReleaseChecked | null> {
  const info = store.info();
  if (!info) throw new Error("there is no world in it");
  if (info.ruleset !== RULESET) return { ok: false, why: `it plays by the rules ${RULESET}, and the world by the rules ${info.ruleset}` };
  const cuts = store.cuts();
  const newest = cuts[0];
  if (!newest || newest.worldBuild === build) return null;
  // The days before the list's end: the server may be adding to both.
  const marks = store.days(Infinity);
  const head = store.head();
  const last = marks.at(-1);
  const kept = new Map(marks.map((m) => [m.day, m]));
  const its = kept.get(newest.day);
  if (!last || !its || !sameList(its, newest)) throw new Error(`the world ${info.world} isn't as it was kept: the cut of day ${newest.day} isn't that day's`);

  let r: Replica | null = null;
  let from: CutRef | null = null;
  for (const cut of cuts) {
    const mark = kept.get(cut.day);
    if (!mark || cut.day > last.day - RELEASE_DAYS || !sameList(mark, cut)) continue;
    try {
      r = await Replica.fromCut(info, mark, gunzipSync(store.cutBody(cut)).toString("utf8"), { build, accept: [cut.worldBuild] });
      from = cut;
      break;
    } catch {
      /* it can't be read: an older one, or the first entry */
    }
  }
  r ??= Replica.fresh(info, build);
  const after = r.n;
  const same: number[] = [];
  for (let page = store.read(r.n, PAGE); page.length && r.n < head; page = store.read(r.n, PAGE)) {
    for (const e of page) {
      let done;
      try {
        done = r.apply(e);
      } catch (err) {
        return { ok: false, why: `it can't play the world past entry ${r.n} (${messageOf(err)})` };
      }
      const mark = done.k === "hour" && done.day !== null ? kept.get(done.day) : undefined;
      if (!mark) continue;
      const mine = await markOf(r.cutText());
      if (!sameList(mark, mine)) throw new Error(`the world ${info.world} isn't as it was kept: its entries up to day ${mark.day} aren't the ones the day was kept with`);
      if (mine.hash !== mark.hash) return { ok: false, why: `day ${mark.day} comes out as another world` };
      same.push(mark.day);
    }
  }
  const want = marks.filter((m) => m.n > after).length;
  if (same.length !== want || same.length === 0) throw new Error(`the world ${info.world} isn't as it was kept: ${want} days were kept since entry ${after}, and its list has ${same.length}`);
  // The newest cut is the one the server starts from; the one this began at was as good a start.
  const builds = [...new Set([newest.worldBuild, ...(from ? [from.worldBuild] : [])])].filter((b) => b !== build);
  return { ok: true, builds, fromDay: from?.day ?? null, days: [same[0]!, same.at(-1)!] };
}

function keepPasses(dir: string, passed: readonly Pass[]): void {
  writeWhole(join(dir, PASSED_FILE), Buffer.from(`${JSON.stringify({ v: 1, passed }, null, 2)}\n`));
}

/** Takes back every pass `build` had on the world in this folder, and says what became of the folder. */
function takeBack(dir: string, build: string): string {
  const had = passesIn(dir);
  const left = had.filter((p) => p.to !== build);
  if (left.length === had.length) return "Nothing was changed.";
  keepPasses(dir, left);
  return "It had passed here before, and that is taken back. Nothing else was changed.";
}

export interface VerifyOptions {
  /** The data folder, and the world; null for the only one there is. */
  data: string;
  world: string | null;
  /** The world build this program runs. */
  build?: string;
  say?: (line: string) => void;
  now?: () => number;
}

/** Runs `verify`, beside a running server or not, and gives the program's exit code: 0 all is well, 1 this build doesn't pass. Throws what is wrong with the world. */
export async function verifyCommand(o: VerifyOptions): Promise<number> {
  const say = o.say ?? ((line: string): void => console.log(line));
  const build = o.build ?? WORLD_BUILD;
  const world = pickWorld(o.data, o.world);
  const dir = worldDir(o.data, world);
  const store = sqliteStore(dir, { readOnly: true });
  try {
    const release = await checkRelease(store, build);
    if (release && !release.ok) {
      say(`World ${world}: this build, ${build}, does NOT pass: ${release.why}.`);
      say(`${takeBack(dir, build)} Don't start this build on this world. Go on with the build that runs it now.`);
      return 1;
    }
    const got = await checkWorld(store, { build }).catch((err: unknown) => {
      if (!release) throw err;
      throw new Error(`This build, ${build}, does NOT pass: ${messageOf(err)}. ${takeBack(dir, build)}`, { cause: err });
    });
    say(`World ${got.world}: ${got.head} entries. The entries of ${got.listDays} days match; replayed from ${got.cutDay === null ? "its first entry" : `day ${got.cutDay}'s cut`}, the world of ${got.worldDays} matches.`);
    if (!release) {
      say(got.cutBuild === null ? "It has no cut yet, so there was no release to check." : `Its newest cut is this build's own, ${build}, so there was no release to check.`);
      return 0;
    }
    const { builds, fromDay, days } = release;
    const passes: Pass[] = builds.map((from) => ({ from, to: build, atMs: (o.now ?? Date.now)(), days }));
    const others = passesIn(dir).filter((p) => !passes.some((x) => x.from === p.from && x.to === p.to));
    keepPasses(dir, [...others, ...passes]);
    say(`This build, ${build}, PASSES: replayed from ${fromDay === null ? "the first entry" : `day ${fromDay}'s cut`}, days ${days[0]} to ${days[1]} come out just as they did under ${builds.join(" and ")}.`);
    say("That is written down with the world, and the server can be started from this build.");
    return 0;
  } finally {
    store.close();
  }
}

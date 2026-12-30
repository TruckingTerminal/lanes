import { spawn } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { dataCommand } from "../src/admin/data.js";
import { openDb } from "../src/db.js";
import { backup, backupsIn, checkWorld, KEEP_BACKUPS, pastKeeping, restore, type BackupList } from "../src/store/backup.js";
import { shaOf, worldDir } from "../src/store/files.js";
import { memoryStore } from "../src/store/memory.js";
import { sqliteStore } from "../src/store/sqlite.js";
import type { WorldStore } from "../src/store/types.js";
import { markOf, Replica } from "../../web/src/shared/replica.js";
import { cutName, type CutRef, type DayMark, type Entry } from "../../web/src/shared/wire.js";
import { play, PLAYERS, smallWorld, tempDir } from "./kit.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const INFO = smallWorld({ world: "beta-1" });
const DAYS = 4;

/** One world played for four days and six hours: its entries, its days' marks and its cuts. */
let list: Entry[] = [];
const cuts: { ref: CutRef; gz: Uint8Array }[] = [];
const marks: DayMark[] = [];
let kept: { dir: string; remove: () => void };
/** A data folder with that world in it, and an accounts file; each test has its own copy. */
let made = "";
beforeAll(async () => {
  const texts: string[] = [];
  const r = Replica.fresh(INFO);
  list = play(r, { hours: DAYS * 24 + 6, each: (_, done) => void (done.k === "hour" && done.day !== null && texts.push(r.cutText())) });
  for (const text of texts) {
    const m = await markOf(text);
    marks.push(m);
    cuts.push(packed(m, text));
  }
  kept = tempDir();
  made = join(kept.dir, "data");
  const s = sqliteStore(worldDir(made, INFO.world));
  fill(s);
  s.close();
  accountsIn(made, 3);
});
afterAll(() => kept.remove());

const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).reverse().forEach((f) => f()));
const folder = (): string => {
  const t = tempDir();
  undo.push(t.remove);
  return t.dir;
};
/** A folder with a copy of the data folder in it. */
const withData = (): { dir: string; data: string } => {
  const dir = folder();
  const data = join(dir, "data");
  cpSync(made, data, { recursive: true });
  return { dir, data };
};

function packed(m: DayMark, text: string, worldBuild = "dev"): { ref: CutRef; gz: Uint8Array } {
  const gz = new Uint8Array(gzipSync(text));
  const sha = shaOf(gz);
  return { ref: { ...m, sha, bytes: gz.length, url: `/api/cut/${cutName({ day: m.day, sha })}`, worldBuild }, gz };
}
/** An entry's sender. */
const sender = (e: Entry) => (e.k === "order" ? { account: PLAYERS.indexOf(e.p) + 1, cid: `cid-of-${e.n}`, wallMs: e.n } : undefined);
function fill(s: WorldStore, o: { days?: DayMark[]; cuts?: typeof cuts; list?: Entry[] } = {}): void {
  s.create(INFO);
  for (const e of o.list ?? list) s.append(e, sender(e));
  for (const d of o.days ?? marks) s.addDay(d);
  for (const c of o.cuts ?? cuts) s.addCut(c.ref, c.gz);
}
function accountsIn(data: string, n: number): void {
  const db = openDb(join(data, "accounts.sqlite"));
  db.exec("CREATE TABLE accounts (id INTEGER PRIMARY KEY, label TEXT NOT NULL) STRICT");
  for (let i = 1; i <= n; i++) db.prepare("INSERT INTO accounts VALUES (?, ?)").run(i, `Player ${i}`);
  db.close();
}
const labels = (data: string): unknown[] => {
  const db = openDb(join(data, "accounts.sqlite"), { readOnly: true });
  try {
    return db.prepare("SELECT label FROM accounts ORDER BY id").all().map((r) => r.label);
  } finally {
    db.close();
  }
};
const open = (data: string, readOnly = false) => {
  const s = sqliteStore(worldDir(data, INFO.world), { readOnly });
  undo.push(() => s.close());
  return s;
};
const worldFile = (dir: string): string => join(worldDir(dir, INFO.world), "world.sqlite");
const cutFile = (dir: string, c: CutRef): string => join(worldDir(dir, INFO.world), "cuts", `${cutName(c)}.gz`);
const newest = (): CutRef => cuts[DAYS - 1]!.ref;

describe("a backup", () => {
  it("holds each world, its newest cut and the accounts, with every file's size and hash; restored, the world goes on as the first one does", async () => {
    const { dir, data } = withData();
    const got = backup({ data, to: join(dir, "kept"), now: () => Date.UTC(2030, 0, 2, 3, 4, 5, 6) });
    expect(got.dir).toBe(join(dir, "kept", "2030-01-02T03-04-05-006Z"));
    expect(readdirSync(join(dir, "kept"))).toEqual(["2030-01-02T03-04-05-006Z"]);
    expect([got.damaged, got.empty, got.dropped]).toEqual([[], [], []]);
    const cut = cutName(newest());
    const listed = JSON.parse(readFileSync(join(got.dir, "backup.json"), "utf8")) as BackupList;
    expect(listed).toEqual(got.list);
    expect(listed).toMatchObject({ v: 1, madeMs: Date.UTC(2030, 0, 2, 3, 4, 5, 6), accounts: true, worlds: [{ world: "beta-1", head: list.length, day: DAYS, cut }] });
    expect(listed.files.map((f) => f.path)).toEqual(["accounts.sqlite", `worlds/beta-1/cuts/${cut}.gz`, "worlds/beta-1/world.sqlite"]);
    for (const f of listed.files) {
      const bytes = readFileSync(join(got.dir, f.path));
      expect([bytes.length, shaOf(bytes)]).toEqual([f.bytes, f.sha256]);
    }

    const into = join(dir, "back");
    mkdirSync(into);
    const back = await restore({ from: got.dir, into });
    expect(back.worlds).toEqual([{ world: "beta-1", head: list.length, cutDay: DAYS, cutBuild: "dev", worldDays: 1, listDays: DAYS }]);
    expect(readdirSync(dir).sort()).toEqual(["back", "data", "kept"]);
    expect(labels(into)).toEqual(["Player 1", "Player 2", "Player 3"]);
    const [a, b] = [open(data), open(into)];
    expect(b.info()).toEqual(INFO);
    expect(b.read(0, 1e6)).toEqual(list);
    expect(b.days(99)).toEqual(marks);
    expect(b.cuts()).toEqual([newest()]);
    expect(b.byCid(1, sender(list[0]!)!.cid)).toEqual({ n: 1, r: null });
    // It takes the next entry, its cuts and its days from here.
    for (const s of [a, b]) s.append({ n: list.length + 1, k: "hour", t: (DAYS * 24 + 7) * 60 });
    expect(b.head()).toBe(a.head());
    expect(await checkWorld(b)).toEqual(await checkWorld(a));
    b.addCut(cuts[0]!.ref, cuts[0]!.gz);
    expect(b.cuts()).toHaveLength(2);
  });

  it("holds databases only their owner can read, from their first byte on, and so does the folder a restore makes of it", async () => {
    const { dir, data } = withData();
    chmodSync(join(data, "accounts.sqlite"), 0o644);
    const was = process.umask(0);
    try {
      const got = backup({ data, to: join(dir, "kept") });
      const into = join(dir, "back");
      await restore({ from: got.dir, into });
      for (const at of [got.dir, into]) for (const f of ["accounts.sqlite", `worlds/${INFO.world}/world.sqlite`]) expect([at, f, statSync(join(at, f)).mode & 0o777]).toEqual([at, f, 0o600]);
      expect(labels(got.dir)).toEqual(labels(data));
    } finally {
      process.umask(was);
    }
  });

  it("taken by another program while entries are added, holds the list up to one of them, and the same days", async () => {
    const dir = folder();
    const data = join(dir, "data");
    const s = open(data);
    // The first two days are there, with their marks and cuts; the rest goes in while the other program works.
    const until = marks[1]!.n;
    fill(s, { list: list.slice(0, until), days: marks.slice(0, 2), cuts: cuts.slice(0, 2) });
    const code = `
      const { backup } = await import("./apps/server/src/store/backup.ts");
      process.stdout.write("ready\\n");
      for (let i = 0; i < 5; i++) process.stdout.write(backup({ data: ${JSON.stringify(data)}, to: ${JSON.stringify(join(dir, "kept"))} }).dir + "\\n");`;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], { cwd: ROOT, stdio: ["ignore", "pipe", "inherit"] });
    let said = "";
    let ended: number | null | undefined;
    child.stdout.on("data", (d: Buffer) => (said += d.toString()));
    child.on("close", (exit) => (ended = exit));
    /** How far the list may go: a part further with each backup that is done, so the last one still finds it growing. */
    const room = (): number => (said ? until + Math.floor(((list.length - until) * Math.min(6, said.split("\n").length - 1)) / 6) : until);
    while (ended === undefined) {
      if (s.head() < room()) {
        const e = list[s.head()]!;
        s.append(e, sender(e));
        const day = marks.findIndex((m) => m.n === e.n);
        if (day >= 0) (s.addDay(marks[day]!), s.addCut(cuts[day]!.ref, cuts[day]!.gz));
      }
      await new Promise((go) => setTimeout(go, 1));
    }
    expect(ended).toBe(0);
    const dirs = said.trim().split("\n").slice(1);
    expect(dirs).toHaveLength(5);
    const heads: number[] = [];
    for (const [i, from] of dirs.entries()) {
      const into = join(dir, `back${i}`);
      const [w] = (await restore({ from, into })).worlds;
      const b = open(into, true);
      heads.push(b.head());
      expect(b.read(0, 1e6)).toEqual(list.slice(0, b.head()));
      expect(b.days(99)).toEqual(marks.filter((m) => m.n <= b.head()).slice(0, b.days(99).length));
      // An hour step and its day's mark are two writes, so the last mark may be one behind.
      expect(marks.filter((m) => m.n <= b.head()).length - w!.listDays).toBeLessThanOrEqual(1);
      expect(w!.listDays).toBeGreaterThanOrEqual(2);
    }
    // They were taken while the list grew.
    expect(heads).toEqual([...heads].sort((x, y) => x - y));
    expect(heads.some((h) => h > until && h < list.length)).toBe(true);
    expect(new Set(heads).size).toBeGreaterThan(1);
  });

  it("isn't held up by a write that is under way, and doesn't have it", async () => {
    const { dir, data } = withData();
    const db = openDb(worldFile(data));
    undo.push(() => db.close());
    db.exec("BEGIN IMMEDIATE");
    db.prepare("INSERT INTO log (n, kind, body) VALUES (?, 'hour', ?)").run(list.length + 1, "{}");
    const got = backup({ data, to: join(dir, "kept") });
    db.exec("COMMIT");
    expect(got.list.worlds[0]!.head).toBe(list.length);
    await expect(restore({ from: got.dir, into: join(dir, "back") })).resolves.toMatchObject({ worlds: [{ head: list.length }] });
  });

  it("passes over a cut whose file isn't whole for an older one, and says so; with none whole, the world is replayed from its start", async () => {
    const { dir, data } = withData();
    truncateSync(cutFile(data, newest()), 100);
    const got = backup({ data, to: join(dir, "kept") });
    expect(got.damaged).toEqual([`beta-1 ${cutName(newest())}`]);
    expect(got.list.worlds[0]!.cut).toBe(cutName(cuts[DAYS - 2]!.ref));
    expect((await restore({ from: got.dir, into: join(dir, "a") })).worlds[0]).toMatchObject({ cutDay: DAYS - 1, worldDays: 2 });
    for (const c of cuts) rmSync(cutFile(data, c.ref), { force: true });
    const bare = backup({ data, to: join(dir, "kept") });
    expect(bare.list.worlds[0]!.cut).toBeNull();
    expect(bare.damaged).toHaveLength(DAYS);
    expect((await restore({ from: bare.dir, into: join(dir, "b") })).worlds[0]).toEqual({ world: "beta-1", head: list.length, cutDay: null, cutBuild: null, worldDays: DAYS, listDays: DAYS });
  });

  it("takes what there is: no accounts, a world with nothing in it left out, only the worlds asked for", async () => {
    const { dir, data } = withData();
    const to = join(dir, "kept");
    rmSync(join(data, "accounts.sqlite"));
    sqliteStore(worldDir(data, "half-made")).close();
    const got = backup({ data, to });
    expect(got.empty).toEqual(["half-made"]);
    expect([got.list.accounts, got.list.worlds.map((w) => w.world)]).toEqual([false, ["beta-1"]]);
    expect(existsSync(join(got.dir, "worlds", "half-made"))).toBe(false);
    await restore({ from: got.dir, into: join(dir, "back") });
    expect(readdirSync(join(dir, "back"))).toEqual(["worlds"]);
    expect(() => backup({ data, to, worlds: ["half-made"] })).toThrow("hasn't been made yet");
    expect(() => backup({ data, to, worlds: ["none"] })).toThrow();
    expect(() => backup({ data, to, worlds: ["../data"] })).toThrow("can't be a world's name");
    expect(() => backup({ data: join(dir, "nowhere"), to })).toThrow("nothing to back up");
    expect(() => backup({ data, to: join(ROOT, "apps", "kept") })).toThrow("git working tree");
    expect(existsSync(join(ROOT, "apps", "kept"))).toBe(false);
    // What failed left nothing.
    expect(readdirSync(to)).toHaveLength(1);
  });

  it("drops the oldest past the number to keep, but not the week's first, and nothing that isn't a backup", () => {
    const { dir, data } = withData();
    const to = join(dir, "kept");
    const at = (h: number) => Date.UTC(2030, 0, 1, h);
    mkdirSync(join(to, "2029-01-01T00-00-00-000Z"), { recursive: true }); // named as one, with no list
    mkdirSync(join(to, ".2029-12-30T00-00-00-000Z.77.tmp")); // cut off long ago
    mkdirSync(join(to, ".2030-01-01T01-00-00-000Z.78.tmp")); // may be under way
    writeFileSync(join(to, "notes.txt"), "");
    for (let h = 1; h <= 3; h++) expect(backup({ data, to, now: () => at(h) }).dropped).toEqual([]);
    expect(backupsIn(to)).toHaveLength(3);
    expect(backup({ data, to, keep: 2, now: () => at(4) }).dropped).toEqual(["2030-01-01T02-00-00-000Z"]);
    // A clock set back: the one just made stays, and is the week's first now.
    expect(backup({ data, to, keep: 2, now: () => at(0) }).dropped).toEqual(["2030-01-01T01-00-00-000Z"]);
    expect(readdirSync(to).sort()).toEqual([".2030-01-01T01-00-00-000Z.78.tmp", "2029-01-01T00-00-00-000Z", "2030-01-01T00-00-00-000Z", "2030-01-01T03-00-00-000Z", "2030-01-01T04-00-00-000Z", "notes.txt"]);
  });
});

describe("the backups that stay", () => {
  const HOUR = 3_600_000;
  const name = (ms: number): string => new Date(ms).toISOString().replace(/[:.]/g, "-");
  /** One every six hours, from a Wednesday on. */
  const from = Date.UTC(2030, 0, 2, 5);
  const at = (i: number): number => from + i * 6 * HOUR;

  it("are the newest fourteen and the first of each week for eight weeks, at every one that is added", () => {
    let there: string[] = [];
    for (let i = 0; i < 120 * 4; i++) {
      there.push(name(at(i)));
      const drop = pastKeeping(there, KEEP_BACKUPS, at(i));
      there = there.filter((f) => !drop.includes(f));
      const made = Array.from({ length: i + 1 }, (_, k) => at(k));
      // A week's first is the first at all, or a Monday's before 06:00.
      const firsts = made.filter((ms, k) => (k === 0 || (new Date(ms).getUTCDay() === 1 && new Date(ms).getUTCHours() < 6)) && at(i) - ms <= 56 * 24 * HOUR);
      expect(there).toEqual([...new Set([...firsts, ...made.slice(-14)])].sort((a, b) => a - b).map(name));
    }
    // It ends on Wednesday, May 1, at 23:00: the Mondays from March 11 on, the last of them among the newest fourteen.
    expect(there).toHaveLength(7 + 14);
    expect(there.slice(0, 9)).toEqual(["03-11", "03-18", "03-25", "04-01", "04-08", "04-15", "04-22"].map((d) => `2030-${d}T05-00-00-000Z`).concat("2030-04-28T17-00-00-000Z", "2030-04-28T23-00-00-000Z"));
  });

  it("with days that have none: a week's first is the first there is, and a week without one is passed by", () => {
    const days = ["2030-01-10", "2030-01-13", "2030-01-14", "2030-02-05", "2030-02-06", "2030-02-10"].map((d) => `${d}T12-00-00-000Z`);
    expect(pastKeeping(days, 1, Date.UTC(2030, 1, 10, 12))).toEqual([days[1], days[4]]);
    expect(pastKeeping(days, 1, Date.UTC(2030, 2, 7, 12))).toEqual([days[1], days[4]]);
    expect(pastKeeping(days, 1, Date.UTC(2030, 2, 7, 12, 0, 1))).toEqual([days[0], days[1], days[4]]);
    expect(pastKeeping(days, 9, Date.UTC(2031, 0, 1))).toEqual([]);
    expect(pastKeeping([], 14, 0)).toEqual([]);
  });

  it("on the disk, too", () => {
    const { dir, data } = withData();
    const to = join(dir, "kept");
    const names = Array.from({ length: 70 * 4 }, (_, i) => name(at(i)));
    for (const f of names) {
      mkdirSync(join(to, f), { recursive: true });
      writeFileSync(join(to, f, "backup.json"), "{}");
    }
    const { dropped } = backup({ data, to, keep: KEEP_BACKUPS, now: () => at(70 * 4) });
    const all = [...names, name(at(70 * 4))];
    expect(dropped).toEqual(pastKeeping(all, 14, at(70 * 4)));
    expect(backupsIn(to)).toEqual(all.filter((f) => !dropped.includes(f)));
    expect(backupsIn(to)).toHaveLength(7 + 14);
  });
});

describe("a restore", () => {
  it("refuses a backup with a file cut short, changed, missing or out of place, and leaves nothing", async () => {
    const { dir, data } = withData();
    const from = backup({ data, to: join(dir, "kept") }).dir;
    const listPath = join(from, "backup.json");
    const text = readFileSync(listPath, "utf8");
    const into = join(dir, "back");
    const fails = async (why: string, harm: (bad: string) => void): Promise<void> => {
      const bad = join(dir, "bad");
      cpSync(from, bad, { recursive: true });
      harm(bad);
      await expect(restore({ from: bad, into })).rejects.toThrow(why);
      rmSync(bad, { recursive: true });
      expect(readdirSync(dir).sort()).toEqual(["data", "kept"]);
    };
    await fails("isn't the file it was made with", (b) => truncateSync(cutFile(b, newest()), newest().bytes - 1));
    await fails("isn't the file it was made with", (b) => {
      const bytes = readFileSync(worldFile(b));
      bytes[bytes.length >> 1]! ^= 1;
      writeFileSync(worldFile(b), bytes);
    });
    await fails("ENOENT", (b) => rmSync(join(b, "accounts.sqlite")));
    await fails("it has no backup.json", (b) => rmSync(join(b, "backup.json")));
    await fails("doesn't read as one", (b) => writeFileSync(join(b, "backup.json"), text.slice(0, 200)));
    await fails("doesn't read as one", (b) => writeFileSync(join(b, "backup.json"), text.replace('"accounts.sqlite"', '"../accounts.sqlite"')));
    await fails("doesn't list the accounts", (b) => {
      const l = JSON.parse(text) as BackupList;
      writeFileSync(join(b, "backup.json"), JSON.stringify({ ...l, files: l.files.filter((f) => f.path !== "accounts.sqlite") }));
    });
    // A database that is damaged and yet the file the list names.
    await fails("the database world.sqlite is damaged", (b) => {
      const bytes = readFileSync(worldFile(b));
      bytes.fill(0x5a, 8 * 4096, 12 * 4096);
      writeFileSync(worldFile(b), bytes);
      const l = JSON.parse(text) as BackupList;
      for (const f of l.files) if (f.path.endsWith("world.sqlite")) f.sha256 = shaOf(bytes);
      writeFileSync(join(b, "backup.json"), JSON.stringify(l));
    });
    await expect(restore({ from, into })).resolves.toMatchObject({ dir: expect.stringContaining("back") });
  });

  it("never writes where there is something already", async () => {
    const { dir, data } = withData();
    const from = backup({ data, to: join(dir, "kept") }).dir;
    const before = readFileSync(worldFile(data));
    await expect(restore({ from, into: data })).rejects.toThrow("has something in it");
    expect(readFileSync(worldFile(data)).equals(before)).toBe(true);
    const one = join(dir, "one");
    mkdirSync(one);
    writeFileSync(join(one, ".hidden"), "");
    await expect(restore({ from, into: one })).rejects.toThrow("has something in it");
    await expect(restore({ from, into: join(one, ".hidden") })).rejects.toThrow("is a file");
    await expect(restore({ from, into: join(ROOT, "apps", "back") })).rejects.toThrow("git working tree");
    expect(readdirSync(one)).toEqual([".hidden"]);
  });
});

describe("a world's check", () => {
  const store = (o: Parameters<typeof fill>[1]) => {
    const s = memoryStore();
    fill(s, o);
    return s;
  };
  const zeros = "0".repeat(64);
  const but = (day: number, x: Partial<DayMark>): DayMark[] => marks.map((m) => (m.day === day ? { ...m, ...x } : m));

  it("works each day out again, from the newest cut on or from the first entry, on either store", async () => {
    expect(await checkWorld(store({ cuts: cuts.slice(0, 2) }))).toEqual({ world: "beta-1", head: list.length, cutDay: 2, cutBuild: "dev", worldDays: 3, listDays: DAYS });
    expect(await checkWorld(store({ cuts: [] }))).toMatchObject({ cutDay: null, worldDays: DAYS });
    // Days with no mark are passed by, as at a world's opening.
    expect(await checkWorld(store({ cuts: [], days: marks.slice(2) }))).toMatchObject({ worldDays: 2, listDays: 2 });
    await expect(checkWorld(memoryStore())).rejects.toThrow("there is no world in it");
  });

  it("names the first day that differs: another world, another list, or a day where none ends", async () => {
    const early = cuts.slice(0, 1);
    await expect(checkWorld(store({ cuts: early, days: but(3, { hash: zeros }) }))).rejects.toThrow("replayed, day 3 ends in another world");
    // Before the cut, the running hash is what tells.
    await expect(checkWorld(store({ days: but(2, { rh: zeros }) }))).rejects.toThrow("its entries up to day 2");
    await expect(checkWorld(store({ days: but(DAYS, { hash: zeros }) }))).rejects.toThrow(`the cut of day ${DAYS} isn't that day's`);
    await expect(checkWorld(store({ days: but(2, { n: marks[1]!.n + 1 }) }))).rejects.toThrow("day 2 doesn't end at entry");
    await expect(checkWorld(store({ list: list.slice(0, marks[2]!.n), cuts: early }))).rejects.toThrow(`day ${DAYS} ends at entry`);
    await expect(checkWorld(store({ list: list.slice(0, marks[2]!.n), days: marks.slice(0, 3) }))).rejects.toThrow("is of a longer list");
    // An order that was another one: the same number of entries, and another list.
    const at = list.findIndex((e, i) => i > marks[1]!.n && e.k === "order" && e.a.type !== "set_night_stop");
    const other = list.map((e, i) => (i === at && e.k === "order" ? { ...e, a: { type: "set_night_stop", choice: "town" } as const } : e));
    await expect(checkWorld(store({ list: other, cuts: early }))).rejects.toThrow("its entries up to day 3");
    await expect(checkWorld(store({ list: other, days: [], cuts }))).rejects.toThrow(`the cut of day ${DAYS} is of another list`);
  });

  it("takes a cut another build wrote, and says whose it was", async () => {
    const r = Replica.fresh(INFO, "b-old");
    for (const e of list.slice(0, marks[0]!.n)) r.apply(e);
    const text = r.cutText();
    const old = packed(await markOf(text), text, "b-old");
    expect(await checkWorld(store({ cuts: [old] }), { build: "b-new" })).toMatchObject({ cutDay: 1, cutBuild: "b-old", worldDays: DAYS });
  });
});

describe("the commands", () => {
  it("back up and restore, and say what they did", async () => {
    const { dir, data } = withData();
    const said: string[] = [];
    const run = (...args: string[]) => dataCommand(args, { data, build: "dev", say: (l) => void said.push(l), now: () => Date.UTC(2030, 0, 1) });
    await run("backup");
    const from = join(data, "backups", "2030-01-01T00-00-00-000Z");
    expect(said.splice(0)).toEqual([`World beta-1: ${list.length} entries, up to day ${DAYS}, cut ${cutName(newest())}`, "The accounts are in it.", `Backed up to ${from}`]);
    const into = join(dir, "back");
    await run("restore", "--from", from, "--into", into);
    expect(said.splice(0)).toEqual([
      `World beta-1: ${list.length} entries. The entries of ${DAYS} days match; replayed from day ${DAYS}'s cut, the world of 1 matches.`,
      expect.stringMatching(/^Restored into .*back$/),
    ]);
    expect(statSync(worldFile(into)).isFile()).toBe(true);
    truncateSync(cutFile(data, newest()), 1);
    await run("backup", "--to", join(dir, "other"), "--keep", "1");
    expect(said[0]).toContain("WARNING");
    expect(readdirSync(join(dir, "other"))).toHaveLength(1);
  });

  it("refuse what they don't know, and do nothing", async () => {
    const { dir, data } = withData();
    const run = (...args: string[]) => dataCommand(args, { data, say: () => undefined });
    await expect(run()).rejects.toThrow("usage");
    await expect(run("delete")).rejects.toThrow("usage");
    await expect(run("backup", "--into", "x")).rejects.toThrow("isn't one of its options");
    await expect(run("backup", "x")).rejects.toThrow("isn't one of its options");
    await expect(run("backup", "--to")).rejects.toThrow("needs a value");
    await expect(run("backup", "--keep", "0")).rejects.toThrow("whole number");
    await expect(run("restore", "--from", "x")).rejects.toThrow("usage");
    await expect(run("restore", "--from", "x", "--from", "y")).rejects.toThrow("twice");
    expect(readdirSync(dir)).toEqual(["data"]);
    expect(existsSync(join(data, "backups"))).toBe(false);
  });
});

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { openDb } from "../src/db.js";
import { copyWhole, fileSum, gitTreeOf, makeDir, shaOf, worldDir, worldsIn, writeWhole } from "../src/store/files.js";
import { memoryStore } from "../src/store/memory.js";
import { sqliteStore } from "../src/store/sqlite.js";
import { StoreError, type WorldStore } from "../src/store/types.js";
import { Replica } from "../../web/src/shared/replica.js";
import { cutName, type Entry, type OrderReply } from "../../web/src/shared/wire.js";
import { madeCut, play, PLAYERS, smallWorld, STORE_CASES, tempDir } from "./kit.js";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).reverse().forEach((f) => f()));
const folder = (): string => {
  const t = tempDir();
  undo.push(t.remove);
  return t.dir;
};
const faultOf = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return e instanceof StoreError ? e.fault : `not a StoreError: ${String(e)}`;
  }
  return "none";
};

const joined: Entry = { n: 1, k: "order", at: 0, p: "pl-a", a: { type: "join", name: "A", hub: "DAL", look: "m" } };
const hour = (n: number): Entry => ({ n, k: "hour", t: n * 60 });
const by = (cid: string, account = 1) => ({ account, cid, wallMs: 5.5 });
const yes: OrderReply = { ok: true, n: 1, at: 0 };

describe("the store on disk", () => {
  for (const c of STORE_CASES) it(c.name, () => c.run(() => sqliteStore(join(folder(), "w"))));
});

describe("both stores", () => {
  it("say the same of a world played for two days, and the one on disk says it again when it is opened again", () => {
    const dir = folder();
    const disk = sqliteStore(dir);
    const memory = memoryStore();
    const both: WorldStore[] = [disk, memory];
    const info = smallWorld();
    const r = Replica.fresh(info);
    both.forEach((s) => s.create(info));
    const cids: [number, string][] = [];
    play(r, {
      hours: 48,
      each: (e, done) => {
        const meta = e.k === "order" ? by(`cid-${e.n}-of-it`, PLAYERS.indexOf(e.p) + 1) : undefined;
        both.forEach((s) => s.append(e, meta));
        if (!meta) return;
        cids.push([meta.account, meta.cid]);
        if (done.k !== "order") throw new Error("an order answers as one");
        both.forEach((s) => s.answer(e.n, done.ok ? { ok: true, n: e.n, at: 0 } : { ok: false, code: "engine", reason: done.reason!, n: e.n }));
      },
    });
    for (const day of [1, 2]) {
      const { ref, gz } = madeCut(day);
      both.forEach((s) => (s.addDay({ day, t: ref.t, n: ref.n, hash: ref.hash, rh: ref.rh }), s.addCut(ref, gz)));
    }
    const said = (s: WorldStore): unknown => ({
      info: s.info(),
      head: s.head(),
      all: s.read(0, 100_000),
      some: s.read(30, 17),
      answers: cids.map(([account, cid]) => s.byCid(account, cid)),
      counts: PLAYERS.flatMap((_, i) => [0, 40, s.head()].map((n) => s.countSince(i + 1, n))),
      days: s.days(9),
      cut: s.newestCut(),
    });
    expect(cids.length).toBeGreaterThan(100);
    expect(said(disk)).toEqual(said(memory));
    const before = said(disk);
    disk.close();
    const again = sqliteStore(dir);
    expect(said(again)).toEqual(before);
    again.close();
  });
});

describe("what is on disk", () => {
  it("an entry is there as soon as append returns, and an answer with the entry after it or at the close", () => {
    const dir = folder();
    const s = sqliteStore(dir);
    s.create(smallWorld());
    s.append(joined, by("cid-0001"));
    s.answer(1, yes);
    // What a program finds that opens the files as they are now.
    const now = <T>(fn: (o: WorldStore) => T): T => {
      const o = sqliteStore(dir, { readOnly: true });
      try {
        return fn(o);
      } finally {
        o.close();
      }
    };
    expect(now((o) => [o.head(), o.byCid(1, "cid-0001")])).toEqual([1, { n: 1, r: null }]);
    s.append(hour(2));
    expect(now((o) => o.byCid(1, "cid-0001"))).toEqual({ n: 1, r: yes });
    s.append({ ...joined, n: 3 }, by("cid-0003"));
    s.answer(3, { ok: false, code: "engine", reason: "no", n: 3 });
    s.close();
    s.close();
    expect(now((o) => o.byCid(1, "cid-0003")!.r)).toEqual({ ok: false, code: "engine", reason: "no", n: 3 });
    for (const f of [() => s.head(), () => s.append(hour(4)), () => s.info(), () => s.read(0, 1)]) expect(faultOf(f)).toBe("disk");
  });

  it("a program killed while it adds entries leaves every one that append returned from", async () => {
    const dir = folder();
    const code = `
      const { sqliteStore } = await import("./apps/server/src/store/sqlite.ts");
      const s = sqliteStore(${JSON.stringify(dir)});
      s.create({ v: 1, world: "test", seed: 1, epochMs: 0, msPerGameHour: 900000, ruleset: "x" });
      for (let n = 1; ; n++) { s.append({ n, k: "hour", t: n * 60 }); (await import("node:fs")).writeSync(1, n + "\\n"); }`;
    const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], { cwd: ROOT, stdio: ["ignore", "pipe", "inherit"] });
    undo.push(() => void child.kill("SIGKILL"));
    let said = "";
    child.stdout.on("data", (d: Buffer) => {
      said += d.toString();
      if (said.split("\n").length > 40) child.kill("SIGKILL");
    });
    await new Promise((done) => child.on("close", done));
    const last = Number(said.trim().split("\n").at(-1));
    expect(last).toBeGreaterThanOrEqual(40);
    const s = sqliteStore(dir);
    // The one it was in the middle of may be there too.
    expect([last, last + 1]).toContain(s.head());
    expect(s.read(0, 10_000)).toEqual(Array.from({ length: s.head() }, (_, i) => hour(i + 1)));
    s.append(hour(s.head() + 1));
    s.close();
  });

  it("a world that one program runs is refused to another, and is there for it once that one has ended or was killed; reading goes on", async () => {
    const dir = join(folder(), "w");
    const code = `
      const { sqliteStore } = await import("./apps/server/src/store/sqlite.ts");
      const s = sqliteStore(${JSON.stringify(dir)});
      if (s.info() === null) s.create({ v: 1, world: "test", seed: 1, epochMs: 0, msPerGameHour: 900000, ruleset: "x" });
      s.append({ n: s.head() + 1, k: "hour", t: (s.head() + 1) * 60 });
      console.log("open");
      process.stdin.once("data", () => (s.close(), process.exit(0)));`;
    /** Another program with the world open, and its end. */
    const other = async () => {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", code], { cwd: ROOT, stdio: ["pipe", "pipe", "inherit"] });
      undo.push(() => void child.kill("SIGKILL"));
      const ended = new Promise((done) => child.on("close", (_, signal) => done(signal ?? "ended")));
      await new Promise((said) => child.stdout.once("data", said));
      return { child, ended };
    };
    for (const [i, end] of ["ended", "SIGKILL"].entries()) {
      const { child, ended } = await other();
      for (let n = 0; n < 2; n++) {
        expect(faultOf(() => sqliteStore(dir))).toBe("held");
        expect(() => sqliteStore(dir)).toThrow("is open already: one program may run it at a time");
      }
      const reader = sqliteStore(dir, { readOnly: true });
      expect(reader.head()).toBe(2 * i + 1);
      reader.close();
      if (end === "ended") child.stdin.write("stop\n");
      else child.kill("SIGKILL");
      expect(await ended).toBe(end);
      const s = sqliteStore(dir);
      s.append(hour(2 * i + 2));
      // In one program, too, it is open once; and closed, it is let go of.
      expect(faultOf(() => sqliteStore(dir))).toBe("held");
      s.close();
    }
    const last = sqliteStore(dir);
    expect(last.read(0, 9)).toEqual([1, 2, 3, 4].map(hour));
    last.close();
    // A file that isn't opened after all is let go of as well.
    const later = openDb(join(dir, "world.sqlite"));
    later.exec("PRAGMA user_version = 9");
    for (let n = 0; n < 2; n++) expect(faultOf(() => sqliteStore(dir))).toBe("damaged");
    later.close();
  }, 60_000);

  it("the database refuses to change, drop or replace an entry, an answer, a day or the world's row, whoever asks", () => {
    const dir = folder();
    const s = sqliteStore(dir);
    s.create(smallWorld());
    s.append(joined, by("cid-0001"));
    s.answer(1, yes);
    s.append(hour(2));
    s.addDay({ day: 1, t: 1440, n: 2, hash: "h", rh: "r" });
    s.addDay({ day: 2, t: 2880, n: 2, hash: "h", rh: "r" });
    const other = openDb(join(dir, "world.sqlite"));
    undo.push(() => other.close());
    const rows = () => ["info", "log", "answers", "days"].map((t) => other.prepare(`SELECT * FROM ${t}`).all().map((r) => ({ ...r })));
    const before = rows();
    for (const t of ["info", "log", "answers", "days"]) {
      expect(() => other.exec(`DELETE FROM ${t}`), t).toThrow("never changed");
      expect(() => other.exec(`INSERT OR REPLACE INTO ${t} SELECT * FROM ${t} LIMIT 1`), t).toThrow(/never changed|follows the last|given once/);
    }
    for (const [t, col] of [["info", "body"], ["log", "body"], ["log", "n"], ["answers", "body"], ["days", "hash"]]) expect(() => other.exec(`UPDATE ${t} SET ${col} = ${col}`), t).toThrow("never changed");
    const add = (n: number, cid: string) => other.prepare("INSERT INTO log VALUES (?, 'order', '{}', 1, ?, 0)").run(n, cid);
    expect(() => add(3, "cid-0001")).toThrow("UNIQUE");
    expect(() => add(4, "cid-0004")).toThrow("follows the last one");
    expect(() => other.exec("INSERT INTO days VALUES (1, 0, 0, '', '')")).toThrow("follows the last one");
    expect(rows()).toEqual(before);
    // An entry another program did add is seen: the next one here has to follow it.
    add(3, "cid-0003");
    expect(faultOf(() => s.append(hour(3)))).toBe("order");
    s.append(hour(4));
    expect(s.head()).toBe(4);
    s.close();
  });

  it("an append that can't write all of it writes none of it, and goes in once it can", () => {
    const dir = folder();
    const s = sqliteStore(dir);
    s.create(smallWorld());
    s.append(joined, by("cid-0001"));
    s.answer(1, yes);
    // The answers' table is out of the way: the entry goes in, and then its answer can't.
    const other = openDb(join(dir, "world.sqlite"));
    undo.push(() => other.close());
    other.exec("ALTER TABLE answers RENAME TO away");
    expect(faultOf(() => s.append(hour(2)))).toBe("disk");
    expect(s.head()).toBe(1);
    other.exec("ALTER TABLE away RENAME TO answers");
    s.append(hour(2));
    s.close();
    const again = sqliteStore(dir);
    expect([again.head(), again.byCid(1, "cid-0001")]).toEqual([2, { n: 1, r: yes }]);
    again.close();
  });

  it("several entries go in at once, all or none, and never an order", () => {
    const s = sqliteStore(folder());
    expect(faultOf(() => s.appendAll([hour(1)]))).toBe("empty");
    s.create(smallWorld());
    s.appendAll(Array.from({ length: 1_086 }, (_, i) => hour(i + 1)));
    expect(s.head()).toBe(1_086);
    expect(faultOf(() => s.appendAll([hour(1_087), hour(1_089)]))).toBe("order");
    expect(faultOf(() => s.appendAll([hour(1_087), { ...joined, n: 1_088 }]))).toBe("order");
    expect(s.head()).toBe(1_086);
    s.appendAll([]);
    s.append({ ...joined, n: 1_087 }, by("cid-0001"));
    expect(s.read(1_085, 9)).toEqual([hour(1_086), { ...joined, n: 1_087 }]);
    s.close();
  });

  it("a cut's file cut short, changed or gone is refused, and the same cut kept again mends it", () => {
    const dir = folder();
    const s = sqliteStore(dir);
    s.create(smallWorld());
    const { ref, gz } = madeCut(3);
    s.addCut(ref, gz);
    const path = join(dir, "cuts", `${cutName(ref)}.gz`);
    expect(new Uint8Array(readFileSync(path))).toEqual(gz);
    const flipped = gz.slice();
    flipped[12]! ^= 1;
    for (const harm of [() => truncateSync(path, gz.length - 1), () => writeFileSync(path, flipped), () => writeFileSync(path, ""), () => rmSync(path)]) {
      harm();
      expect(faultOf(() => s.cutBody(ref))).toBe("damaged");
      s.addCut(ref, gz);
      expect(s.cutBody(ref)).toEqual(gz);
      expect(s.cuts()).toEqual([ref]);
    }
    s.close();
  });

  it("keeps a file for each cut it names, clears what a stopped program left, and touches nothing else", () => {
    const dir = folder();
    const cutsDir = join(dir, "cuts");
    const s = sqliteStore(dir);
    s.create(smallWorld());
    writeFileSync(join(cutsDir, "2-0123456789abcdef.gz"), "a cut with no row");
    writeFileSync(join(cutsDir, ".2-0123456789abcdef.gz.0011aabb.tmp"), "half a cut");
    writeFileSync(join(cutsDir, "notes.txt"), "the owner's own");
    const cuts = Array.from({ length: 30 }, (_, i) => madeCut(i + 1));
    for (const c of cuts) s.addCut(c.ref, c.gz);
    const kept = cuts.filter((c) => c.ref.day > 22);
    expect(s.cuts()).toEqual(kept.map((c) => c.ref).reverse());
    expect(readdirSync(cutsDir).sort()).toEqual([...kept.map((c) => `${cutName(c.ref)}.gz`), "notes.txt"].sort());
    s.close();
  });

  it("opens no file but one of its own, and reading only makes and changes nothing", () => {
    const dir = folder();
    expect(faultOf(() => sqliteStore(join(dir, "none"), { readOnly: true }))).toBe("disk");
    expect(existsSync(join(dir, "none"))).toBe(false);
    const path = (w: string): string => {
      mkdirSync(join(dir, w));
      return join(dir, w, "world.sqlite");
    };
    writeFileSync(path("text"), "this is no database at all, only words that go on for a while".repeat(20));
    expect(faultOf(() => sqliteStore(join(dir, "text")))).toBe("damaged");
    const db = openDb(path("other"));
    db.exec("CREATE TABLE a (x)");
    db.close();
    expect(faultOf(() => sqliteStore(join(dir, "other")))).toBe("damaged");
    const s = sqliteStore(join(dir, "own"));
    s.create(smallWorld());
    s.close();
    const reader = sqliteStore(join(dir, "own"), { readOnly: true });
    expect(reader.info()).toEqual(smallWorld());
    expect(faultOf(() => reader.append(hour(1)))).toBe("disk");
    expect(reader.head()).toBe(0);
    reader.close();
    // A later version's file.
    const later = openDb(join(dir, "own", "world.sqlite"));
    later.exec("PRAGMA user_version = 2");
    later.close();
    expect(faultOf(() => sqliteStore(join(dir, "own")))).toBe("damaged");
  });
});

describe("the files", () => {
  it("writes and copies a file whole or not at all, in folders for their owner alone", () => {
    const dir = join(folder(), "a", "b");
    makeDir(dir);
    makeDir(dir);
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    const bytes = new Uint8Array(3_000_000).map((_, i) => i * 7);
    writeWhole(join(dir, "one"), new Uint8Array([1]));
    writeWhole(join(dir, "one"), bytes);
    copyWhole(join(dir, "one"), join(dir, "two"));
    expect(fileSum(join(dir, "two"))).toEqual({ bytes: bytes.length, sha256: shaOf(bytes) });
    // Its place is taken by a folder with something in it: the writing fails, and leaves nothing behind.
    mkdirSync(join(dir, "full", "in"), { recursive: true });
    expect(() => writeWhole(join(dir, "full"), bytes)).toThrow();
    expect(() => copyWhole(join(dir, "none"), join(dir, "three"))).toThrow();
    expect(readdirSync(dir).sort()).toEqual(["full", "one", "two"]);
  });

  it("a world's name is small letters, digits and dashes, and a git working tree is known from inside it", () => {
    const dir = folder();
    expect(worldDir(dir, "beta-1")).toBe(join(dir, "worlds", "beta-1"));
    for (const bad of ["", ".", "..", "../x", "a/b", "A", "-a", "a b", "a".repeat(65)]) expect(() => worldDir(dir, bad), bad).toThrow("can't be a world's name");
    expect(worldsIn(dir)).toEqual([]);
    for (const w of ["two", "one"]) sqliteStore(worldDir(dir, w)).close();
    mkdirSync(join(dir, "worlds", "three"));
    expect(worldsIn(dir)).toEqual(["one", "two"]);
    expect(gitTreeOf(join(dir, "not", "there"))).toBeNull();
    writeFileSync(join(dir, ".git"), "gitdir: elsewhere\n");
    expect(gitTreeOf(join(dir, "not", "there"))).not.toBeNull();
    expect(gitTreeOf(join(ROOT, "apps", "server-data"))).not.toBeNull();
  });
});

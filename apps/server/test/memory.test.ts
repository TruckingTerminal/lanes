import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { inTx, openDb } from "../src/db.js";
import { LOG_DAYS, openLog } from "../src/log.js";
import { memoryStore } from "../src/store/memory.js";
import { StoreError } from "../src/store/types.js";
import type { Entry, OrderReply } from "../../web/src/shared/wire.js";
import { fakeClock, smallWorld, STORE_CASES, tempDir } from "./kit.js";

const DAY_MS = 86_400_000;
const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).forEach((f) => f()));
const folder = (): string => {
  const t = tempDir();
  undo.push(t.remove);
  return t.dir;
};

describe("the store in memory", () => {
  for (const c of STORE_CASES) it(c.name, () => c.run(() => memoryStore()));

  const joined: Entry = { n: 1, k: "order", at: 0, p: "pl-a", a: { type: "join", name: "A", hub: "DAL", look: "m" } };
  const hour: Entry = { n: 2, k: "hour", t: 60 };
  const yes: OrderReply = { ok: true, n: 1, at: 0 };

  it("an answer is written with the next entry: a program stopped before that finds the order with none", () => {
    const s = memoryStore();
    s.create(smallWorld());
    s.append(joined, { account: 1, cid: "cid-0001", wallMs: 0 });
    s.answer(1, yes);
    const early = s.crashed();
    expect(early.byCid(1, "cid-0001")).toEqual({ n: 1, r: null });
    // It can be given again there, and one id is still one order.
    early.answer(1, yes);
    expect(early.byCid(1, "cid-0001")).toEqual({ n: 1, r: yes });
    expect(() => early.append({ ...joined, n: 2 }, { account: 1, cid: "cid-0001", wallMs: 0 })).toThrow(StoreError);
    s.append(hour);
    expect(s.crashed().byCid(1, "cid-0001")).toEqual({ n: 1, r: yes });
    // What the first one does after the other was opened isn't seen there.
    expect(early.head()).toBe(1);
  });

  it("a disk that fails adds nothing, and the same entry goes in once it works", () => {
    const s = memoryStore();
    s.create(smallWorld());
    s.append(joined, { account: 1, cid: "cid-0001", wallMs: 0 });
    s.answer(1, yes);
    s.failing = "no space left";
    expect(() => s.append(hour)).toThrow("no space left");
    expect(s.head()).toBe(1);
    expect(s.crashed().byCid(1, "cid-0001")!.r).toBeNull();
    s.failing = null;
    s.append(hour);
    expect(s.read(0, 9)).toEqual([joined, hour]);
    expect(s.crashed().byCid(1, "cid-0001")!.r).toEqual(yes);
  });

  it("closed, it takes no more", () => {
    const s = memoryStore();
    s.create(smallWorld());
    s.close();
    s.close();
    expect(() => s.append({ n: 1, k: "hour", t: 60 })).toThrow("closed");
  });
});

describe("the database file", () => {
  it("opens at the settings its commits count on, and a second one at the file reads what the first wrote", () => {
    const path = join(folder(), "a.sqlite");
    const db = openDb(path);
    const read = (what: string): unknown => Object.values(db.prepare(`PRAGMA ${what}`).get() as object)[0];
    expect([read("journal_mode"), read("synchronous"), read("fullfsync"), read("foreign_keys"), read("busy_timeout")]).toEqual(["wal", 2, 1, 1, 5000]);
    db.exec("CREATE TABLE a (n INTEGER PRIMARY KEY, x TEXT NOT NULL) STRICT");
    expect(inTx(db, () => db.prepare("INSERT INTO a VALUES (?, ?)").run(1, "one").changes)).toBe(1);
    const other = openDb(path, { readOnly: true });
    expect(other.prepare("SELECT x FROM a").all().map((r) => r.x)).toEqual(["one"]);
    expect(() => other.exec("DELETE FROM a")).toThrow();
    other.close();
    db.close();
  });

  it("a new one opens in every program that makes it at the same moment", async () => {
    const dir = folder();
    const FILES = 25;
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    // Each says it is ready, reads the moment to begin at, then opens the files in turn, a new one every 40 ms.
    const script = `
      const { openDb } = await import("./apps/server/src/db.ts");
      console.log("ready");
      const start = await new Promise((go) => process.stdin.once("data", (d) => go(Number(d))));
      const out = [];
      for (let i = 0; i < ${FILES}; i++) {
        while (Date.now() < start + i * 40);
        try {
          const db = openDb(${JSON.stringify(dir)} + "/" + i + ".sqlite");
          out.push(db.prepare("PRAGMA journal_mode").get().journal_mode);
          db.exec("CREATE TABLE IF NOT EXISTS a (n INTEGER PRIMARY KEY) STRICT; INSERT INTO a DEFAULT VALUES");
          db.close();
        } catch (e) {
          out.push(e.message);
        }
      }
      console.log(JSON.stringify(out));
      process.stdin.destroy();`;
    const programs = [0, 1, 2, 3].map(() => {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { cwd: root, stdio: ["pipe", "pipe", "inherit"] });
      undo.push(() => void child.kill());
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      return { child, next: async (): Promise<string> => String((await lines.next()).value) };
    });
    expect(await Promise.all(programs.map((p) => p.next()))).toEqual(programs.map(() => "ready"));
    const start = Date.now() + 100;
    for (const p of programs) p.child.stdin.write(String(start));
    const said = await Promise.all(programs.map(async (p) => JSON.parse(await p.next()) as string[]));
    expect(said).toEqual(programs.map(() => Array.from({ length: FILES }, () => "wal")));
    for (let i = 0; i < FILES; i++) {
      const db = openDb(join(dir, `${i}.sqlite`));
      expect(db.prepare("SELECT count(*) AS n FROM a").get()!.n).toBe(programs.length);
      db.close();
    }
  }, 60_000);

  it("waits a bounded time for one that stays busy, and then says so", () => {
    const path = join(folder(), "a.sqlite");
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
    const other = new DatabaseSync(path);
    other.exec("CREATE TABLE a (n); BEGIN IMMEDIATE; INSERT INTO a VALUES (1)");
    const from = performance.now();
    expect(() => openDb(path)).toThrow("locked");
    expect(performance.now() - from).toBeLessThan(15_000);
    other.exec("COMMIT");
    other.close();
    const db = openDb(path);
    expect(db.prepare("SELECT n FROM a").all().map((r) => r.n)).toEqual([1]);
    db.close();
  }, 30_000);

  it("a transaction that throws leaves nothing, and the next one goes in", () => {
    const db = openDb(join(folder(), "a.sqlite"));
    db.exec("CREATE TABLE a (n INTEGER PRIMARY KEY) STRICT");
    const add = (n: number) => db.prepare("INSERT INTO a VALUES (?)").run(n);
    expect(() => inTx(db, () => (add(1), add(2), add(1)))).toThrow("UNIQUE");
    expect(db.prepare("SELECT count(*) AS n FROM a").get()!.n).toBe(0);
    inTx(db, () => add(3));
    expect(db.prepare("SELECT n FROM a").all().map((r) => r.n)).toEqual([3]);
    db.close();
  });
});

describe("the log", () => {
  it("prints each event and adds it to the day's file, and drops the files past their days", () => {
    const dir = join(folder(), "logs");
    const clock = fakeClock(Date.UTC(2030, 0, 31, 23, 59));
    const said: string[] = [];
    mkdirSync(dir);
    for (const f of ["2030-01-01.log", "2030-01-02.log", "2030-01-03.log", "notes.txt"]) writeFileSync(join(dir, f), "old\n");
    const log = openLog({ dir, echo: (l) => void said.push(l), now: clock.now });
    log.write("start", { port: 5190, build: "dev", none: undefined });
    clock.add(2 * 60_000);
    log.write("day", { day: 3 });
    log.error("a step", new TypeError("no truck"));
    log.error("a step", "only words");
    const lines = (f: string) => readFileSync(join(dir, f), "utf8").trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);
    expect(lines("2030-01-31.log")).toEqual([{ at: "2030-01-31T23:59:00.000Z", event: "start", port: 5190, build: "dev" }]);
    expect(lines("2030-02-01.log")).toEqual([
      { at: "2030-02-01T00:01:00.000Z", event: "day", day: 3 },
      { at: "2030-02-01T00:01:00.000Z", event: "error", where: "a step", message: "no truck", stack: expect.stringContaining("TypeError") },
      { at: "2030-02-01T00:01:00.000Z", event: "error", where: "a step", message: "only words" },
    ]);
    expect(said).toHaveLength(4);
    // February 1 and the days before it, LOG_DAYS in all: the first two of January have gone, and what is no log stays.
    expect(LOG_DAYS).toBe(30);
    expect(readdirSync(dir).sort()).toEqual(["2030-01-03.log", "2030-01-31.log", "2030-02-01.log", "notes.txt"]);
  });

  it("goes on when its file can't be written, and says so on the screen", () => {
    const dir = join(folder(), "logs");
    const said: string[] = [];
    const log = openLog({ dir, echo: (l) => void said.push(l), now: () => 40 * DAY_MS });
    rmSync(dir, { recursive: true });
    expect(() => log.write("day", { day: 1 })).not.toThrow();
    expect(said.map((l) => (JSON.parse(l) as { event: string }).event)).toEqual(["day", "log-unwritten"]);
    // With no folder it only prints; with neither, it does nothing.
    const quiet = openLog({ echo: null });
    expect(() => quiet.write("day")).not.toThrow();
  });
});

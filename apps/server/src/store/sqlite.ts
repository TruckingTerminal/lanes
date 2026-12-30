import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { cutName, entryLine, type CutRef, type DayMark, type Entry, type OrderReply, type WorldInfo } from "../../../web/src/shared/wire.js";
import { holdFile, inTx, openDb, type Db } from "../db.js";
import { CUTS_DIR, HELD_FILE, isCutFile, isUnfinished, makeDir, shaOf, WORLD_FILE, writeWhole } from "./files.js";
import { keepsCut, StoreError, type NewReport, type OrderMeta, type StoredReport, type WorldStore } from "./types.js";

/**
 * A world's store on disk, in the world's own folder: `world.sqlite`, and the packed cuts as files in `cuts/`. The database
 * itself refuses to change or drop what is in the list, the answers and the days, and an entry that doesn't come next,
 * whichever program asks.
 */
export interface SqliteStore extends WorldStore {
  /**
   * Adds several entries at once, all of them or none, on disk when it returns. Only for making a world: its opening is a
   * thousand hour steps with nobody in it. An order goes by `append`, and is refused here ("order").
   */
  appendAll(es: readonly Entry[]): void;
}

/** The layout of the tables. A file with another number is of another version of this program, and isn't opened. */
const LAYOUT = 1;
const forGood = (table: string): string => `
  CREATE TRIGGER ${table}_no_update BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, '${table} is never changed'); END;
  CREATE TRIGGER ${table}_no_delete BEFORE DELETE ON ${table} BEGIN SELECT RAISE(ABORT, '${table} is never changed'); END;`;
// Each of these tables has a trigger on insert as well: a row that is there is never replaced.
const SCHEMA = `
  CREATE TABLE info (one INTEGER PRIMARY KEY CHECK (one = 1), body TEXT NOT NULL) STRICT;
  CREATE TABLE log (
    n INTEGER PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('hour', 'clock', 'order', 'list', 'join')),
    body TEXT NOT NULL,
    account INTEGER,
    cid TEXT,
    wall_ms REAL,
    CHECK ((account IS NULL) = (cid IS NULL) AND (account IS NULL) = (wall_ms IS NULL)),
    CHECK (account IS NULL OR kind NOT IN ('hour', 'clock'))
  ) STRICT;
  CREATE UNIQUE INDEX log_cid ON log (account, cid) WHERE account IS NOT NULL;
  CREATE INDEX log_sender ON log (account, n, kind) WHERE account IS NOT NULL;
  CREATE TABLE answers (n INTEGER PRIMARY KEY REFERENCES log (n), body TEXT NOT NULL) STRICT;
  CREATE TABLE days (day INTEGER PRIMARY KEY, t INTEGER NOT NULL, n INTEGER NOT NULL, hash TEXT NOT NULL, rh TEXT NOT NULL) STRICT;
  CREATE TABLE cuts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day INTEGER NOT NULL,
    t INTEGER NOT NULL,
    n INTEGER NOT NULL,
    hash TEXT NOT NULL,
    rh TEXT NOT NULL,
    sha TEXT NOT NULL UNIQUE,
    bytes INTEGER NOT NULL,
    url TEXT NOT NULL,
    build TEXT NOT NULL
  ) STRICT;
  CREATE TABLE reports (id INTEGER PRIMARY KEY AUTOINCREMENT, account INTEGER NOT NULL, kind TEXT NOT NULL, body TEXT NOT NULL, wall_ms REAL NOT NULL) STRICT;
  ${["info", "log", "answers", "days"].map(forGood).join("")}
  CREATE TRIGGER info_once BEFORE INSERT ON info WHEN EXISTS (SELECT 1 FROM info) BEGIN SELECT RAISE(ABORT, 'info is never changed'); END;
  CREATE TRIGGER log_next BEFORE INSERT ON log WHEN NEW.n IS NOT (SELECT coalesce(max(n), 0) + 1 FROM log) BEGIN SELECT RAISE(ABORT, 'an entry follows the last one'); END;
  CREATE TRIGGER answers_once BEFORE INSERT ON answers WHEN EXISTS (SELECT 1 FROM answers WHERE n = NEW.n) BEGIN SELECT RAISE(ABORT, 'an answer is given once'); END;
  CREATE TRIGGER days_next BEFORE INSERT ON days WHEN NEW.day <= (SELECT max(day) FROM days) BEGIN SELECT RAISE(ABORT, 'a day follows the last one'); END;
  PRAGMA user_version = ${LAYOUT};
`;

/** SQLite's own numbers: a constraint, a file that isn't what it should be. */
const CONSTRAINT = 19;
const DAMAGED = [11, 26];
const codeOf = (e: unknown): number => Number((e as { errcode?: unknown } | null)?.errcode ?? 0) & 0xff;
const messageOf = (e: unknown): string => String((e as { message?: string } | null)?.message ?? e);

/** Runs `fn`, and gives whatever it throws as a StoreError. */
function asStore<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof StoreError) throw e;
    const code = codeOf(e);
    throw new StoreError(DAMAGED.includes(code) ? "damaged" : code === CONSTRAINT ? "order" : "disk", messageOf(e), e);
  }
}

type Row = Record<string, unknown>;
const cutOf = (r: Row): CutRef => ({ day: r.day, t: r.t, n: r.n, hash: r.hash, rh: r.rh, sha: r.sha, bytes: r.bytes, url: r.url, worldBuild: r.build }) as CutRef;
const kindOf = (e: Entry): string => (e.k !== "order" ? e.k : e.a.type === "set_standing_orders" ? "list" : e.a.type === "join" ? "join" : "order");
/** How many rows to ask for: SQLite takes a whole number. */
const rows = (limit: number): number => (limit >= 1 ? Math.min(Math.floor(limit), Number.MAX_SAFE_INTEGER) : 0);

export interface SqliteStoreOptions {
  /** Only reads: nothing is made or written, and a folder with no world in it is an error. */
  readOnly?: boolean;
}

/**
 * Opens the store in a world's folder, making the folder and an empty store when they aren't there. One store at a time may
 * write there: while another has the world open, in this program or in any other, it throws "held". The system itself lets go
 * of what a program held when that program ends, however it ends. One that only reads holds nothing and isn't held up.
 */
export function sqliteStore(dir: string, o: SqliteStoreOptions = {}): SqliteStore {
  const readOnly = o.readOnly === true;
  const cutsDir = join(dir, CUTS_DIR);
  const letGo = readOnly ? () => undefined : hold(dir, cutsDir);
  let db: Db | null = null;
  try {
    const opened = (db = asStore(() => openDb(join(dir, WORLD_FILE), { readOnly })));
    asStore(() => layOut(opened, readOnly));
    return storeOver(opened, cutsDir, letGo);
  } catch (e) {
    db?.close();
    letGo();
    throw e;
  }
}

/** Makes the world's folder and holds it; gives what lets go of it. */
function hold(dir: string, cutsDir: string): () => void {
  const letGo = asStore(() => {
    makeDir(cutsDir);
    return holdFile(join(dir, HELD_FILE));
  });
  if (!letGo) throw new StoreError("held", `the world in ${dir} is open already: one program may run it at a time, so stop the other one first`);
  return letGo;
}

/** Makes the tables in a new file; throws for a file that is none of this version's. */
function layOut(db: Db, readOnly: boolean): void {
  const version = (): number => Number(db.prepare("PRAGMA user_version").get()!.user_version);
  const bare = (): boolean => version() === 0 && Number(db.prepare("SELECT count(*) AS c FROM sqlite_schema").get()!.c) === 0;
  // Asked again with the file held: another program may be making them.
  if (!readOnly && bare()) inTx(db, () => bare() && db.exec(SCHEMA));
  if (version() !== LAYOUT) throw new StoreError("damaged", `not a world's file of this version (its layout is ${version()}, and this program's is ${LAYOUT})`);
}

function storeOver(db: Db, cutsDir: string, letGo: () => void): SqliteStore {
  const q = {
    info: db.prepare("SELECT body FROM info"),
    create: db.prepare("INSERT INTO info (one, body) VALUES (1, ?)"),
    head: db.prepare("SELECT coalesce(max(n), 0) AS n FROM log"),
    append: db.prepare("INSERT INTO log (n, kind, body, account, cid, wall_ms) VALUES (?, ?, ?, ?, ?, ?)"),
    read: db.prepare("SELECT n, body FROM log WHERE n > ? ORDER BY n LIMIT ?"),
    kind: db.prepare("SELECT kind FROM log WHERE n = ?"),
    byCid: db.prepare("SELECT n FROM log WHERE account = ? AND cid = ?"),
    since: db.prepare("SELECT kind, count(*) AS c FROM log WHERE account = ? AND n > ? GROUP BY kind"),
    answer: db.prepare("INSERT INTO answers (n, body) VALUES (?, ?)"),
    answerTo: db.prepare("SELECT body FROM answers WHERE n = ?"),
    addDay: db.prepare("INSERT INTO days (day, t, n, hash, rh) VALUES (?, ?, ?, ?, ?)"),
    lastDay: db.prepare("SELECT max(day) AS day FROM days"),
    days: db.prepare("SELECT day, t, n, hash, rh FROM days ORDER BY day DESC LIMIT ?"),
    cuts: db.prepare("SELECT * FROM cuts ORDER BY day DESC, id DESC"),
    addCut: db.prepare("INSERT INTO cuts (day, t, n, hash, rh, sha, bytes, url, build) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"),
    dropCut: db.prepare("DELETE FROM cuts WHERE sha = ?"),
    addReport: db.prepare("INSERT INTO reports (account, kind, body, wall_ms) VALUES (?, ?, ?, ?)"),
    reports: db.prepare("SELECT * FROM reports ORDER BY id DESC LIMIT ?"),
  };
  /** The answers given since the last append. */
  const waiting = new Map<number, string>();
  let closed = false;

  /** Every call goes through here: the store is open, and what goes wrong is a StoreError. */
  const use = <T>(fn: () => T): T => {
    if (closed) throw new StoreError("disk", "the store is closed");
    return asStore(fn);
  };
  const infoText = (): string | null => (q.info.get()?.body as string | undefined) ?? null;
  const write = <T>(fn: () => T): T =>
    use(() => {
      if (infoText() === null) throw new StoreError("empty", "the store holds no world yet");
      return fn();
    });
  /** What was kept as JSON, read back. */
  const back = <T>(text: unknown, what: string): T => {
    try {
      return JSON.parse(text as string) as T;
    } catch {
      throw new StoreError("damaged", `${what} doesn't read back`);
    }
  };
  const head = (): number => q.head.get()!.n as number;
  const answers = (): void => {
    for (const [n, r] of waiting) q.answer.run(n, r);
  };
  const add = (e: Entry, meta: OrderMeta | undefined): void => {
    const last = head();
    if (e.n !== last + 1) throw new StoreError("order", `entry ${e.n} doesn't follow entry ${last}`);
    if (meta && e.k !== "order") throw new StoreError("order", `entry ${e.n} is no order, and has no sender`);
    if (meta && q.byCid.get(meta.account, meta.cid)) throw new StoreError("cid", `account ${meta.account} sent that order before`);
    q.append.run(e.n, kindOf(e), entryLine(e), meta?.account ?? null, meta?.cid ?? null, meta?.wallMs ?? null);
  };
  const pathOf = (ref: { day: number; sha: string }): string => join(cutsDir, `${cutName(ref)}.gz`);
  const cuts = (): CutRef[] => q.cuts.all().map(cutOf);
  /** A cut's bytes, or null when its file is gone or isn't the one it names. */
  const bodyOf = (ref: CutRef): Uint8Array | null => {
    const path = pathOf(ref);
    if (!existsSync(path)) return null;
    const gz = new Uint8Array(readFileSync(path));
    return gz.length === ref.bytes && shaOf(gz) === ref.sha ? gz : null;
  };
  /** Drops the files no row names: a cut past its days, and what a program that stopped left behind. */
  const sweep = (): void => {
    const named = new Set(cuts().map((c) => `${cutName(c)}.gz`));
    for (const f of readdirSync(cutsDir)) {
      if (named.has(f) || !(isCutFile(f) || isUnfinished(f))) continue;
      try {
        rmSync(join(cutsDir, f), { force: true });
      } catch {
        /* the next cut tries again */
      }
    }
  };

  return {
    create: (info: WorldInfo) =>
      use(() => {
        inTx(db, () => {
          if (infoText() !== null) throw new StoreError("exists", "the store holds a world already");
          q.create.run(JSON.stringify(info));
        });
      }),
    info: () =>
      use(() => {
        const text = infoText();
        return text === null ? null : back<WorldInfo>(text, "the world's row");
      }),
    head: () => use(head),

    append: (e: Entry, meta?: OrderMeta) => {
      write(() =>
        inTx(db, () => {
          add(e, meta);
          answers();
        }),
      );
      waiting.clear();
    },
    appendAll: (es: readonly Entry[]) =>
      write(() =>
        inTx(db, () => {
          for (const e of es) {
            if (e.k === "order") throw new StoreError("order", `entry ${e.n} is an order, and goes in by itself`);
            add(e, undefined);
          }
        }),
      ),
    read: (after: number, limit: number) =>
      use(() => {
        const from = Math.max(0, Math.floor(after));
        return q.read.all(from, rows(limit)).map((r, i) => {
          const e = back<Entry>(r.body, `entry ${r.n}`);
          if (e.n !== from + 1 + i || r.n !== e.n) throw new StoreError("damaged", `entry ${from + 1 + i} isn't where it belongs`);
          return e;
        });
      }),
    answer: (n: number, r: OrderReply) =>
      use(() => {
        const kind = q.kind.get(n)?.kind;
        if (kind === undefined || kind === "hour" || kind === "clock") throw new StoreError("order", `entry ${n} is no order`);
        if (waiting.has(n) || q.answerTo.get(n)) throw new StoreError("order", `entry ${n} has its answer`);
        waiting.set(n, JSON.stringify(r));
      }),
    byCid: (account: number, cid: string) =>
      use(() => {
        const n = q.byCid.get(account, cid)?.n as number | undefined;
        if (n === undefined) return null;
        const r = waiting.get(n) ?? q.answerTo.get(n)?.body;
        return { n, r: r === undefined ? null : back<OrderReply>(r, `the answer to entry ${n}`) };
      }),
    countSince: (account: number, n: number) =>
      use(() => {
        const out = { all: 0, lists: 0, joins: 0 };
        for (const r of q.since.all(account, n)) {
          const c = r.c as number;
          out.all += c;
          if (r.kind === "list") out.lists = c;
          if (r.kind === "join") out.joins = c;
        }
        return out;
      }),

    addDay: (d: DayMark) =>
      write(() => {
        inTx(db, () => {
          const last = q.lastDay.get()!.day as number | null;
          if (last !== null && d.day <= last) throw new StoreError("order", `day ${d.day} doesn't follow day ${last}`);
          q.addDay.run(d.day, d.t, d.n, d.hash, d.rh);
        });
      }),
    days: (last: number) => use(() => q.days.all(rows(last)).reverse().map((r) => ({ ...r }) as unknown as DayMark)),

    addCut: (ref: CutRef, gz: Uint8Array) =>
      write(() => {
        if (gz.length !== ref.bytes || shaOf(gz) !== ref.sha) throw new StoreError("damaged", `the bytes of day ${ref.day}'s cut aren't the ones it names`);
        // The file first, whole: a row never names one that isn't there. A row whose file was lost gets it back.
        if (!bodyOf(ref)) writeWhole(pathOf(ref), gz);
        inTx(db, () => {
          const all = cuts();
          if (!all.some((c) => c.sha === ref.sha)) {
            q.addCut.run(ref.day, ref.t, ref.n, ref.hash, ref.rh, ref.sha, ref.bytes, ref.url, ref.worldBuild);
            all.push(ref);
          }
          const newest = Math.max(...all.map((c) => c.day));
          for (const c of all) if (!keepsCut(c.day, newest)) q.dropCut.run(c.sha);
        });
        sweep();
      }),
    newestCut: (worldBuild?: string) => use(() => cuts().find((c) => worldBuild === undefined || c.worldBuild === worldBuild) ?? null),
    cuts: () => use(cuts),
    cutBody: (ref: CutRef) =>
      use(() => {
        const gz = bodyOf(ref);
        if (!gz) throw new StoreError("damaged", `day ${ref.day}'s cut isn't there whole`);
        return gz;
      }),

    addReport: (r: NewReport) =>
      write(() => {
        q.addReport.run(r.account, r.kind, JSON.stringify(r.body ?? null) ?? "null", r.wallMs);
      }),
    reports: (last: number) =>
      use(() =>
        q.reports.all(rows(last)).map((r) => ({ id: r.id, account: r.account, kind: r.kind, body: back(r.body, `report ${r.id}`), wallMs: r.wall_ms }) as StoredReport),
      ),

    close: () => {
      if (closed) return;
      closed = true;
      try {
        if (waiting.size) inTx(db, answers);
      } catch {
        /* the orders are left with no answer, as after a sudden stop: the replay works them out again */
      } finally {
        db.close();
        letGo();
      }
    },
  };
}

import type { DatabaseSync } from "node:sqlite";

/**
 * The one place that opens Node's built-in SQLite. It is asked for by name at run time: the module has no name without its
 * `node:` prefix, which some bundlers and test runners take off an import.
 */
const sqlite = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite") | undefined;

export type Db = DatabaseSync;

/** How long a program waits for another one's turn at a file to end. */
const TURN_MS = 5_000;
/** SQLite's number for a file that another program is at. */
const BUSY = 5;
const isBusy = (e: unknown): boolean => (Number((e as { errcode?: unknown } | null)?.errcode ?? 0) & 0xff) === BUSY;

function builtIn(): typeof import("node:sqlite") {
  if (!sqlite) throw new Error(`this Node (${process.version}) has no built-in SQLite: version 22.15 or later has it`);
  return sqlite;
}

/** Puts a file on the write-ahead log. SQLite doesn't wait its turn for this one step, so a file that is busy is asked again. */
function useLog(db: Db): void {
  const until = performance.now() + TURN_MS;
  for (;;) {
    try {
      return db.exec("PRAGMA journal_mode = WAL");
    } catch (e) {
      if (!isBusy(e) || performance.now() >= until) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5 + Math.random() * 15); // sleeps
    }
  }
}

/**
 * Opens the database file, made when it isn't there. What a commit wrote is on disk when it returns: a write-ahead log,
 * synced at every commit, with the drive's own cache flushed on a Mac. Foreign keys are held. A second program at the same
 * file (a command, while the server runs) waits up to five seconds for its turn, also when both make the file.
 */
export function openDb(path: string, o: { readOnly?: boolean } = {}): Db {
  const db = new (builtIn().DatabaseSync)(path, { readOnly: o.readOnly === true });
  try {
    db.exec(`PRAGMA busy_timeout = ${TURN_MS}; PRAGMA foreign_keys = ON;`);
    if (!o.readOnly) {
      useLog(db);
      db.exec("PRAGMA synchronous = FULL; PRAGMA fullfsync = ON;");
    }
  } catch (e) {
    db.close();
    throw e;
  }
  return db;
}

/**
 * Holds a file, made empty when it isn't there: what is given back lets go of it, and null means another program holds it, or
 * this one does already. It is a lock of the system's own on the open file, so it goes with the program, even one that is
 * killed; the file itself stays and says nothing. No other code may open the file: closing it would let go of the lock.
 */
export function holdFile(path: string): (() => void) | null {
  const db = new (builtIn().DatabaseSync)(path);
  try {
    db.exec("BEGIN EXCLUSIVE");
  } catch (e) {
    db.close();
    if (isBusy(e)) return null;
    throw e;
  }
  let held = true;
  return () => {
    if (held) db.close();
    held = false;
  };
}

/** Runs `fn` as one transaction: all of it is kept, or, when it throws, none. */
export function inTx<T>(db: Db, fn: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (e) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* SQLite rolled it back itself (a full disk) */
    }
    throw e;
  }
}

import { createHash, randomBytes } from "node:crypto";
import { closeSync, openSync } from "node:fs";
import { inTx, openDb, type Db } from "../db.js";
import type { Accounts, AccountRow, AccountStatus, SessionNow } from "./types.js";

/** The accounts' file in the data folder. */
export const ACCOUNTS_FILE = "accounts.sqlite";

const MINUTE = 60_000;
const DAY = 86_400_000;
/** How long an invite is good for, unless it says otherwise, and the longest it may say. */
export const INVITE_DAYS = 14;
export const INVITE_DAYS_MAX = 90;
/** How long a session lasts from its last use. */
export const SESSION_DAYS = 90;
/** A session's use is written once in this long, so a request seldom waits for the disk. Its last use is known to within it. */
export const SEEN_STEP_MS = 10 * MINUTE;
/** The most characters in an account's label, and in the reason for a suspension. */
export const LABEL_MAX = 120;
export const WHY_MAX = 500;
/** And in the name of a version of the terms. */
export const TERMS_MAX = 40;

/** Something asked of the accounts that can't be done, in words for the person at the command line. */
export class AccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountError";
  }
}

/** The tables' version, kept in the file as its user_version. */
const VERSION = 2;
const TABLES = `
  CREATE TABLE accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('active', 'suspended')),
    why TEXT,
    made INTEGER NOT NULL,
    terms TEXT
  ) STRICT;
  CREATE TABLE invites (
    hash TEXT PRIMARY KEY,
    account INTEGER NOT NULL REFERENCES accounts (id),
    made INTEGER NOT NULL,
    expires INTEGER NOT NULL,
    used INTEGER
  ) STRICT;
  CREATE TABLE sessions (
    hash TEXT PRIMARY KEY,
    account INTEGER NOT NULL REFERENCES accounts (id),
    made INTEGER NOT NULL,
    seen INTEGER NOT NULL,
    ended INTEGER,
    -- 1 for one that ended because its account was suspended, until the account is restored
    suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended = 0 OR ended IS NOT NULL)
  ) STRICT;
  CREATE INDEX sessions_account ON sessions (account);
  CREATE TABLE players (
    world TEXT NOT NULL,
    account INTEGER NOT NULL REFERENCES accounts (id),
    player TEXT NOT NULL UNIQUE,
    PRIMARY KEY (world, account)
  ) STRICT;
  CREATE TABLE acts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at INTEGER NOT NULL,
    act TEXT NOT NULL,
    account INTEGER NOT NULL REFERENCES accounts (id),
    detail TEXT
  ) STRICT;
  CREATE TRIGGER acts_kept BEFORE UPDATE ON acts BEGIN SELECT RAISE(ABORT, 'an act is never changed'); END;
  CREATE TRIGGER acts_all BEFORE DELETE ON acts BEGIN SELECT RAISE(ABORT, 'an act is never removed'); END;
  PRAGMA user_version = ${VERSION};
`;

/** A code and a token are 32 random bytes in base64url. */
const SECRET = /^[A-Za-z0-9_-]{43}$/;
const newSecret = (): string => randomBytes(32).toString("base64url");
/** What is kept of one. It is as random as it is long, so a plain hash gives nothing away. */
const hashOf = (secret: string): string => createHash("sha256").update(secret).digest("hex");

/** One line of plain text, or an error that names it. */
function oneLine(what: string, text: string, max: number): string {
  const s = text.trim();
  if (s === "") throw new AccountError(`The ${what} is empty.`);
  if (s.length > max) throw new AccountError(`The ${what} is ${s.length} characters long. It can have up to ${max}.`);
  if (/\p{Cc}/u.test(s)) throw new AccountError(`The ${what} has to be one line of plain text.`);
  return s;
}

function makeTables(db: Db): void {
  const version = (): number => db.prepare("PRAGMA user_version").get()!.user_version as number;
  if (version() === VERSION) return;
  // Looked at again inside: another program may have made them meanwhile.
  inTx(db, () => {
    const v = version();
    if (v === 0) db.exec(TABLES);
    else if (v !== VERSION) throw new Error(`the accounts' file is at version ${v}, and this program knows version ${VERSION}`);
  });
}

/**
 * The accounts in the database file at `path`, made when it isn't there and readable by its owner only. The server and a
 * command may have it open at the same time: each reads what the other wrote at its next call.
 */
export function openAccounts(path: string, o: { now?: () => number } = {}): Accounts {
  const now = o.now ?? Date.now;
  closeSync(openSync(path, "a", 0o600));
  const db = openDb(path);
  try {
    makeTables(db);
  } catch (e) {
    db.close();
    throw e;
  }
  let open = true;

  const accountOf = db.prepare("SELECT status FROM accounts WHERE id = ?");
  const addAccount = db.prepare("INSERT INTO accounts (label, status, made) VALUES (?, 'active', ?)");
  const setStatus = db.prepare("UPDATE accounts SET status = ?, why = ? WHERE id = ?");
  const addInvite = db.prepare("INSERT INTO invites (hash, account, made, expires) VALUES (?, ?, ?, ?)");
  const inviteOf = db.prepare("SELECT i.account, i.expires, i.used, a.status, a.terms FROM invites i JOIN accounts a ON a.id = i.account WHERE i.hash = ?");
  const useInvite = db.prepare("UPDATE invites SET used = ? WHERE hash = ?");
  const endInvites = db.prepare("UPDATE invites SET expires = ? WHERE account = ? AND used IS NULL AND expires > ?");
  const setTerms = db.prepare("UPDATE accounts SET terms = ? WHERE id = ?");
  const addSession = db.prepare("INSERT INTO sessions (hash, account, made, seen) VALUES (?, ?, ?, ?)");
  const sessionOf = db.prepare("SELECT s.account, s.seen, s.ended, s.suspended, a.status FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.hash = ?");
  const touch = db.prepare("UPDATE sessions SET seen = ? WHERE hash = ? AND ended IS NULL");
  const endOne = db.prepare("UPDATE sessions SET ended = ? WHERE hash = ? AND ended IS NULL");
  const endAll = db.prepare("UPDATE sessions SET ended = ? WHERE account = ? AND ended IS NULL");
  const endSuspended = db.prepare("UPDATE sessions SET ended = ?, suspended = 1 WHERE account = ? AND ended IS NULL");
  const clearSuspended = db.prepare("UPDATE sessions SET suspended = 0 WHERE account = ? AND suspended = 1");
  const playerOf = db.prepare("SELECT player FROM players WHERE world = ? AND account = ?");
  const addPlayer = db.prepare("INSERT INTO players (world, account, player) VALUES (?, ?, ?)");
  const addAct = db.prepare("INSERT INTO acts (at, act, account, detail) VALUES (?, ?, ?, ?)");
  const rows = db.prepare(`
    SELECT a.id, a.label, a.status, a.why, a.made, a.terms, max(s.seen) AS seen,
      count(CASE WHEN s.ended IS NULL AND s.seen > ? THEN 1 END) AS live
    FROM accounts a LEFT JOIN sessions s ON s.account = a.id GROUP BY a.id ORDER BY a.id`);

  const statusOf = (account: number): AccountStatus => {
    const row = accountOf.get(account);
    if (!row) throw new AccountError(`There is no account ${account}.`);
    return row.status as AccountStatus;
  };
  /** A session last used at this time or before has run out. */
  const ranOut = (ms: number): number => ms - SESSION_DAYS * DAY;

  /** Who each token is for, by one reading of the clock. The uses that are due to be written go in one transaction. */
  const look = (tokens: readonly string[]): SessionNow[] => {
    const ms = now();
    const due: string[] = [];
    const found = tokens.map((token): SessionNow => {
      if (typeof token !== "string" || !SECRET.test(token)) return null;
      const hash = hashOf(token);
      const s = sessionOf.get(hash);
      if (!s) return null;
      const ended = s.ended as number | null;
      if ((s.seen as number) <= ranOut(ended ?? ms)) return null; // a session that had run out before its account was suspended
      if (ended !== null) return s.suspended === 1 ? { status: "suspended" } : null;
      if (s.status !== "active") return { status: "suspended" };
      if (ms - (s.seen as number) >= SEEN_STEP_MS) due.push(hash);
      return { status: "active", account: s.account as number };
    });
    if (due.length) {
      try {
        inTx(db, () => {
          for (const hash of due) touch.run(ms, hash);
        });
      } catch {
        /* A disk that takes no write doesn't sign anyone out: the sessions were read, and their next use tries again. */
      }
    }
    return found;
  };

  return {
    invite({ label, days = INVITE_DAYS, account }) {
      if (!Number.isInteger(days) || days < 1 || days > INVITE_DAYS_MAX) throw new AccountError(`An invite is good for a whole number of days, from 1 to ${INVITE_DAYS_MAX}.`);
      const code = newSecret();
      const ms = now();
      const expiresMs = ms + days * DAY;
      inTx(db, () => {
        let id: number;
        if (account === undefined) {
          id = Number(addAccount.run(oneLine("label", label, LABEL_MAX), ms).lastInsertRowid);
        } else {
          id = account;
          if (statusOf(id) === "suspended") throw new AccountError(`Account ${id} is suspended. Restore it first.`);
        }
        addInvite.run(hashOf(code), id, ms, expiresMs);
        addAct.run(ms, "invite", id, `${account === undefined ? "a new account" : "another way in"}, good for ${days} ${days === 1 ? "day" : "days"}`);
      });
      return { code, expiresMs };
    },

    redeem(code, terms) {
      const accepted = terms === undefined ? null : oneLine("terms' version", terms, TERMS_MAX);
      if (typeof code !== "string" || !SECRET.test(code)) return { refused: "unknown" };
      const hash = hashOf(code);
      // One transaction from the look to the session: of two at once, the second finds the invite used.
      return inTx(db, () => {
        const ms = now();
        const i = inviteOf.get(hash);
        if (!i) return { refused: "unknown" as const };
        if (i.used !== null) return { refused: "used" as const };
        if (ms >= (i.expires as number)) return { refused: "expired" as const };
        if (i.status !== "active") return { refused: "suspended" as const };
        const token = newSecret();
        const account = i.account as number;
        useInvite.run(ms, hash);
        if (accepted !== null && accepted !== i.terms) {
          setTerms.run(accepted, account);
          addAct.run(ms, "terms", account, accepted);
        }
        addSession.run(hashOf(token), account, ms, ms);
        return { token, caller: { account } };
      });
    },

    cancelInvites(account) {
      return inTx(db, () => {
        statusOf(account);
        const ms = now();
        const n = Number(endInvites.run(ms, account, ms).changes);
        if (n > 0) addAct.run(ms, "cancel", account, `${n} unused ${n === 1 ? "invite" : "invites"}`);
        return n;
      });
    },

    session: (token) => look([token])[0]!,
    sessions: look,

    signOut(token) {
      if (typeof token === "string" && SECRET.test(token)) endOne.run(now(), hashOf(token));
    },

    signOutAll(account) {
      inTx(db, () => {
        statusOf(account);
        const ms = now();
        endAll.run(ms, account);
        addAct.run(ms, "signout", account, null);
      });
    },

    suspend(account, why) {
      const reason = oneLine("reason", why, WHY_MAX);
      inTx(db, () => {
        statusOf(account);
        const ms = now();
        setStatus.run("suspended", reason, account);
        endSuspended.run(ms, account);
        addAct.run(ms, "suspend", account, reason);
      });
    },

    restore(account) {
      inTx(db, () => {
        if (statusOf(account) === "active") return;
        setStatus.run("active", null, account);
        clearSuspended.run(account);
        addAct.run(now(), "restore", account, null);
      });
    },

    playerIn(world, account) {
      const made = playerOf.get(world, account);
      if (made) return made.player as string;
      return inTx(db, () => {
        const row = playerOf.get(world, account);
        if (row) return row.player as string;
        statusOf(account);
        const player = `pl-${randomBytes(12).toString("hex")}`;
        addPlayer.run(world, account, player);
        return player;
      });
    },

    list() {
      return rows.all(ranOut(now())).map(
        (r): AccountRow => ({
          account: r.id as number,
          label: r.label as string,
          status: r.status as AccountStatus,
          why: r.why as string | null,
          madeMs: r.made as number,
          seenMs: r.seen as number | null,
          sessions: r.live as number,
          terms: r.terms as string | null,
        }),
      );
    },

    close() {
      if (!open) return;
      open = false;
      db.close();
    },
  };
}

/** The link an invite's code goes out in. What follows the # is no part of the request a browser makes for the page. */
export const inviteLink = (origin: string, code: string): string => `${origin.replace(/\/+$/, "")}/#join=${code}`;

/** How often one address may try to sign in. */
export const TRIES_A_MINUTE = 10;

/** Counts sign-in tries by address: `allow` says whether this one may go on, and counts it if so. */
export function signInTries(o: { now?: () => number } = {}): { allow(address: string): boolean } {
  const now = o.now ?? Date.now;
  /** Each address's tries within the last minute, the oldest first. */
  const tries = new Map<string, number[]>();
  let swept = now();
  return {
    allow(address) {
      const ms = now();
      const recent = (at: number): boolean => ms - at < MINUTE;
      if (!recent(swept)) {
        swept = ms;
        for (const [a, at] of tries) if (!at.some(recent)) tries.delete(a);
      }
      const at = (tries.get(address) ?? []).filter(recent);
      const ok = at.length < TRIES_A_MINUTE;
      if (ok) at.push(ms);
      tries.set(address, at);
      return ok;
    },
  };
}

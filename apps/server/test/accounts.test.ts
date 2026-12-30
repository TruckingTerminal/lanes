import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { ACCOUNTS_FILE, INVITE_DAYS, INVITE_DAYS_MAX, inviteLink, LABEL_MAX, openAccounts, SEEN_STEP_MS, SESSION_DAYS, signInTries, TERMS_MAX, TRIES_A_MINUTE, WHY_MAX } from "../src/accounts/accounts.js";
import type { Accounts } from "../src/accounts/types.js";
import { ACCOUNT_USAGE, isAccountCommand, runAccountCommand } from "../src/admin/accounts.js";
import { openDb } from "../src/db.js";
import { commits, fakeClock, tempDir, type FakeClock } from "./kit.js";
import { upTo } from "./web.js";

const DAY = 86_400_000;
const T0 = Date.UTC(2030, 0, 1, 12);
const undo: (() => void)[] = [];
afterEach(() => undo.splice(0).reverse().forEach((f) => f()));

interface Open {
  a: Accounts;
  clock: FakeClock;
  dir: string;
  path: string;
  /** The same file opened again, as a command does beside the server. */
  again: () => Accounts;
}
function accounts(): Open {
  const t = tempDir();
  undo.push(t.remove);
  const clock = fakeClock(T0);
  const path = join(t.dir, ACCOUNTS_FILE);
  const again = (): Accounts => {
    const a = openAccounts(path, { now: clock.now });
    undo.push(() => a.close());
    return a;
  };
  return { a: again(), clock, dir: t.dir, path, again };
}
/** A session for a code that has to work. */
function signIn(a: Accounts, code: string): { token: string; account: number } {
  const r = a.redeem(code);
  if ("refused" in r) throw new Error(r.refused);
  return { token: r.token, account: r.caller.account };
}
const unused = (kind: string): string => createHash("sha256").update(kind).digest("base64url");

describe("invites", () => {
  it("one makes an account and signs it in once", () => {
    const { a } = accounts();
    const i = a.invite({ label: " Ada " });
    expect(i.code).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(i.expiresMs).toBe(T0 + INVITE_DAYS * DAY);
    expect(a.list()).toEqual([{ account: 1, label: "Ada", status: "active", why: null, madeMs: T0, seenMs: null, sessions: 0, terms: null }]);
    const s = signIn(a, i.code);
    expect(s.account).toBe(1);
    expect(s.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(s.token).not.toBe(i.code);
    expect(a.session(s.token)).toEqual({ account: 1, status: "active" });
    expect(a.redeem(i.code)).toEqual({ refused: "used" });
    expect(a.list()[0]).toMatchObject({ seenMs: T0, sessions: 1 });
  });

  it("a code that is none, or no text at all, is unknown, and so is a token", () => {
    const { a } = accounts();
    const { code } = a.invite({ label: "Ada" });
    for (const x of ["", "x", unused("a code"), `${code} `, code.slice(1), code.toLowerCase() === code ? code.toUpperCase() : code.toLowerCase(), "'; --", "a".repeat(100_000), null, undefined, 7, {}, [code]]) {
      expect(a.redeem(x as string)).toEqual({ refused: "unknown" });
      expect(a.session(x as string)).toBeNull();
      expect(() => a.signOut(x as string)).not.toThrow();
    }
    // An invite's code is no token, and a token is no code.
    expect(a.session(code)).toBeNull();
    expect(a.redeem(signIn(a, code).token)).toEqual({ refused: "unknown" });
  });

  it("lasts its days and no longer", () => {
    const { a, clock } = accounts();
    const [last, late, week] = [a.invite({ label: "Ada" }), a.invite({ label: "Ben" }), a.invite({ label: "Cyd", days: 7 })];
    clock.set(T0 + 7 * DAY);
    expect(week.expiresMs).toBe(clock.now());
    expect(a.redeem(week.code)).toEqual({ refused: "expired" });
    clock.set(last.expiresMs - 1);
    expect(signIn(a, last.code).account).toBe(1);
    clock.add(1);
    expect(a.redeem(late.code)).toEqual({ refused: "expired" });
    // One that was used says so, however old it is.
    expect(a.redeem(last.code)).toEqual({ refused: "used" });
  });

  it("another one lets the same account in from another place, beside the first", () => {
    const { a } = accounts();
    const first = signIn(a, a.invite({ label: "Ada" }).code);
    const second = signIn(a, a.invite({ label: "", account: 1 }).code);
    expect(second.account).toBe(1);
    expect(a.session(first.token)).toEqual(a.session(second.token));
    expect(a.list()).toHaveLength(1);
    expect(a.list()[0]!.sessions).toBe(2);
  });

  it("isn't made for what can't be, and then nothing is written", () => {
    const { a, path } = accounts();
    for (const label of ["", "  ", "two\nlines", "\u001b[2J", "x".repeat(LABEL_MAX + 1)]) expect(() => a.invite({ label })).toThrow("label");
    for (const days of [0, -1, 1.5, NaN, Infinity, INVITE_DAYS_MAX + 1]) expect(() => a.invite({ label: "Ada", days })).toThrow("days");
    expect(() => a.invite({ label: "Ada", account: 1 })).toThrow("no account 1");
    const db = openDb(path, { readOnly: true });
    for (const t of ["accounts", "invites", "acts"]) expect(db.prepare(`SELECT count(*) AS n FROM ${t}`).get()!.n).toBe(0);
    db.close();
    a.invite({ label: "x".repeat(LABEL_MAX), days: INVITE_DAYS_MAX });
    expect(a.list()).toHaveLength(1);
  });

  it("records the terms accepted with it, and each version once; a refused one records none", () => {
    const { a, clock, path } = accounts();
    const terms = (): string | null => a.list()[0]!.terms;
    const more = (days?: number): string => a.invite({ label: "", account: 1, days }).code;
    const first = a.invite({ label: "Ada" }).code;
    for (const bad of ["", "a\nb", "x".repeat(TERMS_MAX + 1)]) expect(() => a.redeem(first, bad)).toThrow("terms");
    // The code wasn't used up by that.
    expect(a.redeem(first, "2030-01")).toHaveProperty("token");
    expect(terms()).toBe("2030-01");
    clock.add(1);
    const late = more(1);
    expect(a.redeem(first, "2030-02")).toEqual({ refused: "used" });
    signIn(a, more());
    expect(a.redeem(more(), "2030-01")).toHaveProperty("token");
    expect(terms()).toBe("2030-01");
    clock.add(DAY);
    expect(a.redeem(late, "2030-02")).toEqual({ refused: "expired" });
    expect(terms()).toBe("2030-01");
    expect(a.redeem(more(), "2030-02")).toHaveProperty("token");
    expect(terms()).toBe("2030-02");
    const db = openDb(path, { readOnly: true });
    expect(db.prepare("SELECT at, account, detail FROM acts WHERE act = 'terms' ORDER BY id").all().map((r) => Object.values(r))).toEqual([
      [T0, 1, "2030-01"],
      [T0 + 1 + DAY, 1, "2030-02"],
    ]);
    db.close();
  });

  it("cancelled before it is used, it signs nobody in; the account, its sessions and other accounts' invites are as they were", () => {
    const { a, path } = accounts();
    const s = signIn(a, a.invite({ label: "Ada" }).code);
    const codes = [a.invite({ label: "", account: 1 }).code, a.invite({ label: "", account: 1 }).code];
    const ben = a.invite({ label: "Ben" }).code;
    expect(a.cancelInvites(1)).toBe(2);
    expect(codes.map((c) => a.redeem(c))).toEqual([{ refused: "expired" }, { refused: "expired" }]);
    expect(a.cancelInvites(1)).toBe(0);
    expect(a.session(s.token)).toEqual({ account: 1, status: "active" });
    expect(signIn(a, ben).account).toBe(2);
    expect(signIn(a, a.invite({ label: "", account: 1 }).code).account).toBe(1);
    // One from before a suspension, too: it stays cancelled when the account is restored.
    const spare = a.invite({ label: "", account: 1 }).code;
    a.suspend(1, "a test");
    expect(a.cancelInvites(1)).toBe(1);
    a.restore(1);
    expect(a.redeem(spare)).toEqual({ refused: "expired" });
    expect(() => a.cancelInvites(3)).toThrow("no account 3");
    const db = openDb(path, { readOnly: true });
    expect(db.prepare("SELECT account, detail FROM acts WHERE act = 'cancel' ORDER BY id").all().map((r) => Object.values(r))).toEqual([
      [1, "2 unused invites"],
      [1, "1 unused invite"],
    ]);
    db.close();
  });

  it("used from several programs at the same moment, it signs in one of them", async () => {
    const { a, clock, path } = accounts();
    const codes = Array.from({ length: 12 }, (_, i) => a.invite({ label: `Player ${i}` }).code);
    const root = fileURLToPath(new URL("../../../", import.meta.url));
    const src = pathToFileURL(join(root, "apps/server/src/accounts/accounts.ts")).href;
    // Each opens the file, says so, reads the moment to begin at, then takes the codes in turn, one every 20 ms.
    const script = `
      const { openAccounts } = await import(${JSON.stringify(src)});
      const a = openAccounts(${JSON.stringify(path)});
      console.log("ready");
      const start = await new Promise((go) => process.stdin.once("data", (d) => go(Number(d))));
      const out = [];
      for (const [i, code] of ${JSON.stringify(codes)}.entries()) {
        while (Date.now() < start + i * 20);
        const r = a.redeem(code);
        out.push("refused" in r ? r.refused : "in");
      }
      a.close();
      console.log(JSON.stringify(out));
      process.stdin.destroy();`;
    const programs = [0, 1, 2].map(() => {
      const child = spawn(process.execPath, ["--import", "tsx", "--input-type=module", "-e", script], { cwd: root, stdio: ["pipe", "pipe", "inherit"] });
      undo.push(() => child.kill());
      const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
      return { child, next: async (): Promise<string> => String((await lines.next()).value) };
    });
    expect(await Promise.all(programs.map((p) => p.next()))).toEqual(["ready", "ready", "ready"]);
    const start = Date.now() + 100;
    for (const p of programs) p.child.stdin.write(String(start));
    const all = await Promise.all(programs.map(async (p) => JSON.parse(await p.next()) as string[]));
    codes.forEach((_, i) => expect(all.map((out) => out[i]).sort()).toEqual(["in", "used", "used"]));
    clock.set(Date.now());
    expect(a.list().map((r) => r.sessions)).toEqual(codes.map(() => 1));
  });
});

describe("sessions", () => {
  it("one lasts its days from its last use", () => {
    const { a, clock } = accounts();
    const { token } = signIn(a, a.invite({ label: "Ada" }).code);
    clock.add(SESSION_DAYS * DAY - 1);
    expect(a.session(token)).not.toBeNull();
    clock.add(SESSION_DAYS * DAY - 1);
    expect(a.session(token)).not.toBeNull();
    expect(a.list()[0]).toMatchObject({ seenMs: clock.now(), sessions: 1 });
    clock.add(SESSION_DAYS * DAY);
    expect(a.list()[0]!.sessions).toBe(0);
    expect(a.session(token)).toBeNull();
  });

  it("writes its use once in a while, not at every look", () => {
    const { a, clock } = accounts();
    const { token } = signIn(a, a.invite({ label: "Ada" }).code);
    clock.add(SEEN_STEP_MS - 1);
    a.session(token);
    expect(a.list()[0]!.seenMs).toBe(T0);
    clock.add(1);
    a.session(token);
    expect(a.list()[0]!.seenMs).toBe(T0 + SEEN_STEP_MS);
  });

  it("many at once are looked up in their order, and their uses are one write", () => {
    const { a, clock, path } = accounts();
    const tokens = Array.from({ length: 40 }, () => signIn(a, a.invite({ label: "One of many" }).code).token);
    a.signOut(tokens[3]!);
    a.suspend(6, "A test");
    clock.add(SEEN_STEP_MS);
    const from = commits(path);
    const got = a.sessions(["no token", ...tokens]);
    expect(commits(path) - from).toBe(1);
    expect(got).toEqual([null, ...upTo(40).map((account) => (account === 4 ? null : account === 6 ? { status: "suspended" } : { status: "active", account }))]);
    expect(a.list().filter((x) => x.seenMs === clock.now())).toHaveLength(38);
    a.sessions(tokens);
    expect(commits(path) - from).toBe(1); // none is due
  });

  it("goes on when its use can't be written", () => {
    const { a, clock, path } = accounts();
    const { token } = signIn(a, a.invite({ label: "Ada" }).code);
    const db = openDb(path);
    db.exec("CREATE TRIGGER full BEFORE UPDATE ON sessions BEGIN SELECT RAISE(ABORT, 'no space left'); END");
    clock.add(DAY);
    expect(a.session(token)).toEqual({ account: 1, status: "active" });
    expect(a.list()[0]!.seenMs).toBe(T0);
    db.exec("DROP TRIGGER full");
    db.close();
    a.session(token);
    expect(a.list()[0]!.seenMs).toBe(T0 + DAY);
  });

  it("signing out ends that one; signing an account out ends all of its own and no other's", () => {
    const { a } = accounts();
    const [one, two, three] = [1, 1, 1].map((account, i) => signIn(a, a.invite(i === 0 ? { label: "Ada" } : { label: "", account }).code));
    const ben = signIn(a, a.invite({ label: "Ben" }).code);
    a.signOut(one!.token);
    a.signOut(one!.token);
    expect([one, two, three, ben].map((s) => a.session(s!.token)?.account ?? null)).toEqual([null, 1, 1, 2]);
    a.signOutAll(1);
    expect([one, two, three, ben].map((s) => a.session(s!.token)?.account ?? null)).toEqual([null, null, null, 2]);
    expect(a.list().map((r) => [r.status, r.sessions])).toEqual([
      ["active", 0],
      ["active", 1],
    ]);
    expect(() => a.signOutAll(3)).toThrow("no account 3");
  });
});

describe("suspending an account", () => {
  it("ends its sessions and refuses its invites until it is restored", () => {
    const { a } = accounts();
    const s = signIn(a, a.invite({ label: "Ada" }).code);
    const ben = signIn(a, a.invite({ label: "Ben" }).code);
    const spare = a.invite({ label: "", account: 1 }).code;
    a.suspend(1, "two companies");
    expect(a.session(s.token)).toEqual({ status: "suspended" });
    expect(a.redeem(spare)).toEqual({ refused: "suspended" });
    expect(() => a.invite({ label: "", account: 1 })).toThrow("Restore it first");
    expect(a.list()[0]).toMatchObject({ status: "suspended", why: "two companies", sessions: 0 });
    expect(a.session(ben.token)).toEqual({ account: 2, status: "active" });
    a.restore(1);
    expect(a.list()[0]).toMatchObject({ status: "active", why: null, sessions: 0 });
    // The ended session stays ended. The refusal didn't use the invite up.
    expect(a.session(s.token)).toBeNull();
    expect(signIn(a, spare).account).toBe(1);
  });

  it("a session it ended says so until the account is restored, and names nobody; one that had ended before says nothing", () => {
    const { a, clock } = accounts();
    const link = (): string => signIn(a, a.invite({ label: "", account: 1 }).code).token;
    const old = signIn(a, a.invite({ label: "Ada" }).code).token;
    clock.add(SESSION_DAYS * DAY);
    const [out, live] = [link(), link()];
    a.signOut(out);
    a.suspend(1, "a test");
    const all = () => [old, out, live].map((t) => a.session(t));
    expect(all()).toEqual([null, null, { status: "suspended" }]);
    // A caller that asks only whether there is a session has no account to go on with, and no player.
    const careless = a.session(live) as { account: number };
    expect(careless.account).toBeUndefined();
    expect(() => a.playerIn("one", careless.account)).toThrow();
    expect(a.list()[0]!.sessions).toBe(0);
    // However long it lasts, whatever else is done to the account, and with another reason.
    clock.add(2 * SESSION_DAYS * DAY);
    a.signOut(live);
    a.signOutAll(1);
    a.suspend(1, "another reason");
    expect(all()).toEqual([null, null, { status: "suspended" }]);
    a.restore(1);
    expect(all()).toEqual([null, null, null]);
    // A later suspension is about the sessions it ends itself.
    const next = link();
    a.suspend(1, "again");
    expect([...all(), a.session(next)]).toEqual([null, null, null, { status: "suspended" }]);
  });

  it("needs a reason and an account there is", () => {
    const { a } = accounts();
    a.invite({ label: "Ada" });
    for (const why of ["", " ", "a\nb", "x".repeat(WHY_MAX + 1)]) expect(() => a.suspend(1, why)).toThrow("reason");
    expect(() => a.suspend(2, "why not")).toThrow("no account 2");
    expect(() => a.restore(2)).toThrow("no account 2");
    expect(a.list()[0]!.status).toBe("active");
  });

  it("a command's change counts at once for the program that has the accounts open", () => {
    const { a, again } = accounts();
    const s = signIn(a, a.invite({ label: "Ada" }).code);
    const command = again();
    command.suspend(1, "a test");
    expect(a.session(s.token)).toEqual({ status: "suspended" });
    command.restore(1);
    expect(a.session(s.token)).toBeNull();
    const { code } = command.invite({ label: "", account: 1 });
    command.close();
    command.close();
    expect(signIn(a, code).account).toBe(1);
  });
});

describe("an account's player in a world", () => {
  it("is random, the same at every asking, and another in every world", () => {
    const { a, again } = accounts();
    a.invite({ label: "Ada" });
    a.invite({ label: "Ben" });
    const ids = [a.playerIn("one", 1), a.playerIn("two", 1), a.playerIn("one", 2), a.playerIn("two", 2)];
    expect(new Set(ids).size).toBe(4);
    for (const id of ids) expect(id).toMatch(/^pl-[0-9a-f]{24}$/);
    expect(a.playerIn("one", 1)).toBe(ids[0]);
    a.suspend(1, "a test");
    expect(again().playerIn("two", 1)).toBe(ids[1]);
    expect(() => a.playerIn("one", 3)).toThrow("no account 3");
  });
});

describe("the accounts' file", () => {
  it("holds no code and no token, open or closed", () => {
    const { a, dir } = accounts();
    const code = a.invite({ label: "Ada" }).code;
    const open = a.invite({ label: "Ben" }).code;
    const { token } = signIn(a, code);
    a.session(token);
    const check = (): void => {
      const all = Buffer.concat(readdirSync(dir).map((f) => readFileSync(join(dir, f))));
      // What is looked for would be found: the label and a code's hash are there.
      expect(all.includes("Ada")).toBe(true);
      expect(all.includes(createHash("sha256").update(code).digest("hex"))).toBe(true);
      for (const secret of [code, open, token]) {
        const raw = Buffer.from(secret, "base64url");
        for (const form of [Buffer.from(secret), raw, Buffer.from(raw.toString("hex")), Buffer.from(raw.toString("base64"))]) expect(all.includes(form)).toBe(false);
      }
    };
    expect(readdirSync(dir).length).toBeGreaterThan(1);
    check();
    a.close();
    expect(readdirSync(dir)).toEqual([ACCOUNTS_FILE]);
    check();
  });

  it("is its owner's to read, and keeps what it holds when it is opened again", () => {
    const { a, dir, again } = accounts();
    const { token } = signIn(a, a.invite({ label: "Ada" }).code);
    for (const f of readdirSync(dir)) expect(statSync(join(dir, f)).mode & 0o077).toBe(0);
    a.close();
    const b = again();
    expect(b.session(token)).toEqual({ account: 1, status: "active" });
    expect(b.list()).toHaveLength(1);
  });

  it("isn't opened when a later program wrote it", () => {
    const { a, path } = accounts();
    a.close();
    const db = openDb(path);
    db.exec("PRAGMA user_version = 3");
    db.close();
    expect(() => openAccounts(path)).toThrow("version 3");
  });

  it("keeps every act, with its time, and lets none be changed or removed", () => {
    const { a, clock, path } = accounts();
    const { token } = signIn(a, a.invite({ label: "Ada" }).code);
    a.signOut(token);
    clock.add(1);
    a.invite({ label: "", account: 1, days: 1 });
    a.suspend(1, "a test");
    a.restore(1);
    a.restore(1);
    a.signOutAll(1);
    const db = openDb(path);
    expect(db.prepare("SELECT at, act, account, detail FROM acts ORDER BY id").all().map((r) => Object.values(r))).toEqual([
      [T0, "invite", 1, "a new account, good for 14 days"],
      [T0 + 1, "invite", 1, "another way in, good for 1 day"],
      [T0 + 1, "suspend", 1, "a test"],
      [T0 + 1, "restore", 1, null],
      [T0 + 1, "signout", 1, null],
    ]);
    expect(() => db.exec("UPDATE acts SET detail = 'x' WHERE id = 3")).toThrow("never changed");
    expect(() => db.exec("DELETE FROM acts")).toThrow("never removed");
    db.close();
  });
});

describe("sign-in tries", () => {
  it("an address has so many a minute, and another address its own", () => {
    const clock = fakeClock(T0);
    const tries = signInTries({ now: clock.now });
    expect(TRIES_A_MINUTE).toBe(10);
    for (let i = 0; i < TRIES_A_MINUTE; i++) {
      expect(tries.allow("a")).toBe(true);
      clock.add(1000);
    }
    expect(tries.allow("a")).toBe(false);
    expect(tries.allow("b")).toBe(true);
    // The first try leaves the minute, and makes room for one. A refused try took none.
    clock.set(T0 + 60_000);
    expect([tries.allow("a"), tries.allow("a")]).toEqual([true, false]);
    clock.add(10 * 60_000);
    expect(tries.allow("a")).toBe(true);
  });
});

describe("the commands", () => {
  const ORIGIN = "http://127.0.0.1:5190";
  function commands() {
    const o = accounts();
    let opened = 0;
    const run = (...args: string[]) => {
      const out: string[] = [];
      const err: string[] = [];
      const code = runAccountCommand(args, { open: () => (opened++, o.again()), origin: ORIGIN, out: (l) => void out.push(l), err: (l) => void err.push(l) });
      return { code, out, err };
    };
    return { ...o, run, opened: () => opened };
  }
  const codeIn = (line: string): string => {
    expect(line.startsWith(`${ORIGIN}/#join=`)).toBe(true);
    return line.slice(`${ORIGIN}/#join=`.length);
  };

  it("invite, list, suspend, restore and sign out, while the accounts are open elsewhere", () => {
    const { a, run } = commands();
    expect(run("account", "list")).toEqual({ code: 0, out: ["There are no accounts yet."], err: [] });
    const made = run("invite", "new", "--label", "Ada, from work");
    expect(made).toMatchObject({ code: 0, err: [] });
    expect(made.out[1]).toBe("It works once, until 2030-01-15 12:00 UTC. It isn't shown again.");
    const first = signIn(a, codeIn(made.out[0]!));
    const more = run("invite", "new", "--account", "1", "--days", "2");
    expect(more.out[1]).toContain("2030-01-03 12:00 UTC");
    const second = signIn(a, codeIn(more.out[0]!));
    run("invite", "new", "--label", "Ben");
    expect(run("account", "suspend", "2", "--why", "a test")).toEqual({ code: 0, out: ["Account 2 is suspended and signed out."], err: [] });
    expect(run("account", "list").out).toEqual([
      "account  status     sessions  last used             made                  terms  label",
      "1        active     2         2030-01-01 12:00 UTC  2030-01-01 12:00 UTC  none   Ada, from work",
      "2        suspended  0         never                 2030-01-01 12:00 UTC  none   Ben (suspended: a test)",
    ]);
    expect(run("account", "restore", "2").code).toBe(0);
    expect(a.list()[1]!.status).toBe("active");
    expect(run("account", "signout", "1").code).toBe(0);
    expect([first, second].map((s) => a.session(s.token))).toEqual([null, null]);
    const spare = codeIn(run("invite", "new", "--account", "1").out[0]!);
    expect(run("invite", "cancel", "--account", "1")).toEqual({ code: 0, out: ["The unused invite of account 1 no longer works. Its sessions go on."], err: [] });
    expect(a.redeem(spare)).toEqual({ refused: "expired" });
    expect(run("invite", "cancel", "--account", "1").out).toEqual(["Account 1 has no unused invite."]);
    for (let i = 0; i < 2; i++) run("invite", "new", "--account", "2");
    expect(run("invite", "cancel", "--account", "2").out).toEqual(["All 3 unused invites of account 2 no longer work. Its sessions go on."]);
  });

  it("one that can't be read opens nothing, and says how they go", () => {
    const { run, opened } = commands();
    const bad = [
      [],
      ["invite"],
      ["account", "delete", "1"],
      ["invite", "new"],
      ["invite", "new", "--label", "Ada", "--account", "1"],
      ["invite", "new", "--label", "Ada", "from", "work"],
      ["invite", "new", "--label", "Ada", "--days", "soon"],
      ["invite", "new", "--label", "Ada", "--why", "x"],
      ["invite", "new", "--labl", "Ada"],
      ["invite", "new", "--account", "0"],
      ["invite", "cancel"],
      ["invite", "cancel", "1"],
      ["invite", "cancel", "--account", "1", "--days", "2"],
      ["account", "list", "1"],
      ["account", "suspend", "1"],
      ["account", "suspend", "--why", "x"],
      ["account", "suspend", "Ada", "--why", "x"],
      ["account", "restore", "1", "2"],
      ["account", "signout", "1.5"],
    ];
    for (const args of bad) {
      const r = run(...args);
      expect(r, args.join(" ")).toMatchObject({ code: 2, out: [] });
      expect(r.err).toHaveLength(2);
      expect(r.err[1]).toBe(ACCOUNT_USAGE);
    }
    expect(opened()).toBe(0);
  });

  it("one that can't be done says why, and a fault of the file is thrown", () => {
    const { run } = commands();
    expect(run("invite", "cancel", "--account", "7")).toEqual({ code: 1, out: [], err: ["There is no account 7."] });
    expect(run("account", "suspend", "7", "--why", "x")).toEqual({ code: 1, out: [], err: ["There is no account 7."] });
    expect(run("invite", "new", "--label", "Ada", "--days", "91")).toMatchObject({ code: 1, out: [] });
    const o = { open: (): Accounts => openAccounts("/nowhere/at/all.sqlite"), origin: ORIGIN, out: () => {}, err: () => {} };
    expect(() => runAccountCommand(["account", "list"], o)).toThrow("ENOENT");
  });

  it("knows its own, and makes a link from an address with or without its last slash", () => {
    expect([["invite", "new"], ["account"], ["backup"], []].map(isAccountCommand)).toEqual([true, true, false, false]);
    expect(inviteLink("https://a.test/", "c")).toBe("https://a.test/#join=c");
    expect(inviteLink("https://a.test", "c")).toBe("https://a.test/#join=c");
  });
});

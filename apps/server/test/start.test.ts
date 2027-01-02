import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { worldBuild } from "../../web/server-build.mjs";
import { MS_PER_GAME_HOUR } from "../../web/src/live.js";
import { RULESET } from "../../web/src/game.js";
import { openAccounts } from "../src/accounts/accounts.js";
import { reportLines, reportsWanted } from "../src/admin/reports.js";
import { newWorld, opensAtOf, pickWorld, worldCommand } from "../src/admin/world.js";
import { originOf, originsOf, readSettings, settingLines } from "../src/config.js";
import { backupsIn } from "../src/store/backup.js";
import { accountsPath, worldDir } from "../src/store/files.js";
import { sqliteStore } from "../src/store/sqlite.js";
import { ask, cookieOf, folder, later, pause, raw, takeDown, upTo, type Site } from "./web.js";

/** The settings, the owner's commands and the start command, as a person at the command line meets them: each a program of its own. */

afterEach(takeDown);

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const MAIN = "apps/server/src/main.ts";
const CLI = "apps/server/src/admin/cli.ts";
/** A world takes a moment to be made at a start. */
const SOON = { timeout: 30_000 };

interface Program {
  child: ChildProcess;
  out: () => string;
  err: () => string;
  /** Its exit code, or the signal it ended by. */
  ended: Promise<number | string | null>;
  until: (ok: RegExp) => Promise<RegExpExecArray>;
}
/** What a program wrote to stderr itself: without the lines Node adds where it still marks its built-in SQLite as experimental. */
const own = (text: string): string => text.replace(/^\(node:\d+\) ExperimentalWarning: SQLite .*\n(?:\(Use `node --trace-warnings \.\.\.` to show where the warning was created\)\n)?/gm, "");
function run(file: string, args: string[], env: Record<string, string>): Program {
  const child = spawn(process.execPath, ["--import", "tsx", file, ...args], { cwd: ROOT, env: { PATH: process.env.PATH, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  let err = "";
  const hear: (() => void)[] = [];
  child.stdout.setEncoding("utf8").on("data", (d: string) => ((out += d), hear.forEach((f) => f())));
  child.stderr.setEncoding("utf8").on("data", (d: string) => (err += d));
  const ended = new Promise<number | string | null>((r) => child.on("close", (code, signal) => r(code ?? signal)));
  later(async () => {
    child.kill("SIGKILL");
    await ended;
  });
  const until = (ok: RegExp): Promise<RegExpExecArray> =>
    new Promise((done, no) => {
      const look = (): void => {
        const got = ok.exec(out);
        if (got) done(got);
      };
      hear.push(look);
      look();
      void ended.then((code) => no(new Error(`it ended with ${code} before it said ${ok}:\n${out}\n${err}`)));
    });
  return { child, out: () => out, err: () => own(err), ended, until };
}
async function command(env: Record<string, string>, ...args: string[]): Promise<{ code: number | string | null; out: string; err: string }> {
  const p = run(CLI, args, env);
  return { code: await p.ended, out: p.out(), err: p.err() };
}
/** The server, once it says where it is; and a site as the requests of web.ts take one. */
async function server(env: Record<string, string>, ...args: string[]): Promise<Program & { x: Site; port: number }> {
  const p = run(MAIN, args, { LANES_PORT: "0", ...env });
  const base = (await p.until(/LANES is at (\S+)/))[1]!;
  return { ...p, x: { base, s: { origin: base } } as unknown as Site, port: Number(new URL(base).port) };
}
const health = async (x: Site): Promise<Record<string, unknown>> => (await (await ask(x, "/health")).json()) as Record<string, unknown>;

describe("the settings", () => {
  const dir = "/nowhere/lanes-data";
  it("keep the server on this machine unless they say otherwise, and are printed as they are", () => {
    const s = readSettings({ LANES_DATA: dir });
    expect(s).toEqual({ data: dir, world: null, host: "127.0.0.1", port: 5190, origin: null, secure: false, backups: `${dir}/backups`, videos: null });
    expect(originOf(s)).toBe("http://127.0.0.1:5190");
    expect(originsOf(s, 81)).toEqual(["http://127.0.0.1:81", "http://localhost:81", "http://[::1]:81"]);
    expect(settingLines(s).map((l) => l.split(/\s+/)[0])).toEqual(["LANES_DATA", "LANES_BACKUP", "LANES_WORLD", "LANES_HOST", "LANES_PORT", "LANES_ORIGIN", "LANES_VIDEOS"]);
    expect(readSettings({ LANES_DATA: dir, LANES_PORT: "", LANES_HOST: " ", LANES_ORIGIN: "" })).toEqual(s);
    // With nothing set, the data is in a folder beside the repo's.
    expect(readSettings({}).data).toBe(join(ROOT, "..", "lanes-server-data"));
    expect(originOf(readSettings({ LANES_DATA: dir, LANES_HOST: "::1", LANES_PORT: "80" }))).toBe("http://[::1]");
  });

  it("take another host only with a secure address, and an address only as one", () => {
    const at = (env: Record<string, string>) => (): unknown => readSettings({ LANES_DATA: dir, ...env });
    for (const LANES_HOST of ["0.0.0.0", "::", "192.168.1.4", "lanes.example"]) {
      expect(at({ LANES_HOST })).toThrow("LANES_ORIGIN");
      expect(at({ LANES_HOST, LANES_ORIGIN: "http://localhost:5190" })).toThrow("LANES_ORIGIN");
      expect(at({ LANES_HOST, LANES_ORIGIN: "https://lanes.example" })()).toMatchObject({ host: LANES_HOST, origin: "https://lanes.example", secure: true });
    }
    for (const LANES_ORIGIN of ["http://lanes.example", "lanes.example", "https://lanes.example/play", "https://lanes.example/?a", "https://me:you@lanes.example", "ftp://localhost", "http://127.0.0.1.elsewhere.example"]) expect(at({ LANES_ORIGIN })).toThrow("LANES_ORIGIN is the address");
    expect(originsOf(at({ LANES_ORIGIN: "https://Lanes.example:443/" })() as ReturnType<typeof readSettings>)).toEqual(["https://lanes.example"]);
    expect(at({ LANES_ORIGIN: "http://localhost:5190" })()).toMatchObject({ secure: false });
    for (const [LANES_VIDEOS, videos] of [["https://films.example/lanes/videos", "https://films.example/lanes/videos/"], ["https://films.example", "https://films.example/"], ["http://localhost:5191/v/", "http://localhost:5191/v/"]]) expect(at({ LANES_VIDEOS: LANES_VIDEOS! })()).toMatchObject({ videos });
    for (const LANES_VIDEOS of ["videos", "http://films.example/v", "https://films.example/v?a", "https://films.example/v#a", "https://me:you@films.example/v", "file:///v"]) expect(at({ LANES_VIDEOS })).toThrow("LANES_VIDEOS is the address");
    for (const LANES_PORT of ["-1", "65536", "80a", "8e1", "1.5"]) expect(at({ LANES_PORT })).toThrow("LANES_PORT");
  });

  it("take no folder in a git working tree, for the data or the backups", () => {
    const git = folder();
    mkdirSync(join(git, ".git"));
    expect(() => readSettings({ LANES_DATA: join(git, "a", "b") })).toThrow("inside the git working tree");
    expect(() => readSettings({ LANES_DATA: dir, LANES_BACKUP: join(git, "b") })).toThrow("LANES_BACKUP is");
  });
});

describe("`world new`", () => {
  const make = (data: string, ...args: string[]): string[] => {
    const said: string[] = [];
    worldCommand(["world", "new", ...args], { data, say: (l) => void said.push(l), now: () => 5e12 });
    return said;
  };
  it("makes a world whose clock stands at its opening now, with the hours before it in the list and the minute kept with it", () => {
    const data = folder();
    expect(make(data, "--name", "beta-1", "--day", "45", "--hour", "6").join("\n")).toMatch(/beta-1 is made.* 06:00 of its day 45 /);
    const s = sqliteStore(worldDir(data, "beta-1"), { readOnly: true });
    later(() => s.close());
    const info = s.info()!;
    expect(info).toEqual({ v: 1, world: "beta-1", seed: expect.any(Number), epochMs: 5e12 - 1_086 * MS_PER_GAME_HOUR, msPerGameHour: MS_PER_GAME_HOUR, ruleset: RULESET, opensAt: 65_160 });
    expect(opensAtOf(info)).toBe(65_160);
    expect(s.read(0, 9_999)).toEqual(upTo(1_086).map((n) => ({ n, k: "hour", t: n * 60 })));
    expect(newWorld({ data, name: "beta-2", day: 0, hour: 0 }).seed).not.toBe(info.seed);
    expect(make(data, "--name", "beta-3", "--day", "0", "--hour", "0")[1]).toContain("beta-1, beta-2, beta-3");
  });

  it("has no opening of its own, and never touches a world there is", () => {
    const data = folder();
    const all = ["--name", "a", "--day", "1", "--hour", "0"];
    for (let i = 0; i < all.length; i += 2) expect(() => make(data, ...all.slice(0, i), ...all.slice(i + 2))).toThrow("Give --name, --day and --hour");
    for (const [day, hour] of [["-1", "0"], ["1.5", "0"], ["x", "0"], ["99999", "0"]]) expect(() => make(data, "--name", "a", `--day=${day}`, `--hour=${hour}`)).toThrow("--day is");
    for (const hour of ["24", "-1", "x"]) expect(() => make(data, "--name", "a", "--day", "1", `--hour=${hour}`)).toThrow("--hour is");
    expect(() => make(data, ...all, "--seed", "5")).toThrow("world new --name");
    expect(() => make(data, "--name", "../a", "--day", "1", "--hour", "0")).toThrow("can't be a world's name");
    expect(existsSync(join(data, "worlds"))).toBe(false);
    make(data, ...all);
    const before = sqliteStore(worldDir(data, "a"));
    const info = before.info();
    expect(() => make(data, ...all)).toThrow("open already");
    before.close();
    expect(() => make(data, "--name", "a", "--day", "2", "--hour", "0")).toThrow("There is a world a already");
    const after = sqliteStore(worldDir(data, "a"), { readOnly: true });
    expect([after.info(), after.head()]).toEqual([info, 24]);
    after.close();
  });

  it("the world to open is the only one, or the one named", () => {
    const data = folder();
    expect(() => pickWorld(data, null)).toThrow("no world in");
    newWorld({ data, name: "a", day: 0, hour: 0 });
    expect(pickWorld(data, null)).toBe("a");
    newWorld({ data, name: "b", day: 0, hour: 0 });
    expect(() => pickWorld(data, null)).toThrow("There are 2 worlds");
    expect(pickWorld(data, "b")).toBe("b");
    expect(() => pickWorld(data, "../b")).toThrow("no world by that name");
    expect(() => opensAtOf({ ...newWorld({ data, name: "c", day: 0, hour: 0 }), opensAt: undefined } as never)).toThrow("doesn't say when it opened");
  });
});

describe("`reports`", () => {
  it("shows each with its account, its time and what the page sent, with every character that isn't one to print spelled out", () => {
    const wallMs = Date.UTC(2030, 0, 2, 3, 4);
    const text = "a\u001b[2Jb\u009bc\u202ed\ne";
    expect(reportLines([{ id: 2, account: 7, kind: "player", body: { kind: "bug", text }, wallMs }, { id: 1, account: 8, kind: "diverged", body: { day: 4 }, wallMs }])).toEqual([
      "2  2030-01-02 03:04 UTC  account 7  report",
      '    {"kind":"bug","text":"a\\u001b[2Jb\\u009bc\\u202ed\\ne"}',
      "1  2030-01-02 03:04 UTC  account 8  another world than the server's",
      '    {"day":4}',
    ]);
    expect(reportLines([])).toEqual(["There are no reports."]);
    expect([reportsWanted([]), reportsWanted(["--last", "3"])]).toEqual([50, 3]);
    for (const args of [["--last"], ["--last", "0"], ["3"], ["--last", "3", "4"]]) expect(() => reportsWanted(args)).toThrow("usage");
  });
});

describe("the programs", () => {
  it("a world is made, served, played in, looked at by the commands, and stopped; it goes on at the next start", async () => {
    const data = join(folder(), "data");
    const env = { LANES_DATA: data };
    const first = run(MAIN, [], env);
    expect(await first.ended).toBe(1);
    expect(first.err()).toContain("There is no world in");
    expect((await command(env, "world", "new", "--name", "beta-1", "--day", "1")).code).toBe(1);
    const made = await command(env, "world", "new", "--name", "beta-1", "--day", "1", "--hour", "0");
    expect([made.code, made.err]).toEqual([0, ""]);

    const s = await server(env);
    expect(s.out()).toContain(`LANES_DATA    ${data}\n`);
    await expect.poll(() => health(s.x), SOON).toMatchObject({ ok: true, state: "open", minute: 1_440, cutDay: 1 });
    // The day's cut has its backup, made by another program.
    await s.until(/"event":"backup"/);
    expect(backupsIn(join(data, "backups"))).toHaveLength(1);

    // While it runs: an invite, and no second server, nor another command at its world.
    const invite = await command({ ...env, LANES_PORT: String(s.port) }, "invite", "new", "--label", "Ada Lovelace");
    const code = new RegExp(`^${s.x.base}/#join=([\\w-]{43})$`, "m").exec(invite.out)![1]!;
    const second = run(MAIN, [], { ...env, LANES_PORT: "0" });
    expect(await second.ended).toBe(1);
    expect(second.err().trim()).toBe(`the world in ${worldDir(data, "beta-1")} is open already: one program may run it at a time, so stop the other one first`);
    expect(await command(env, "world", "new", "--name", "beta-1", "--day", "1", "--hour", "0")).toMatchObject({ code: 1, err: expect.stringContaining("open already") });

    const cookie = cookieOf(await ask(s.x, "/api/signin", { code }));
    const join1 = { cid: "cid-00001", a: { type: "join", name: "Lantern Freight", hub: "DAL", look: "f" } };
    expect(await (await ask(s.x, "/api/order", join1, { cookie })).json()).toEqual({ ok: true, n: 25, at: 1_440 });
    const start = (await (await ask(s.x, "/api/start", undefined, { cookie })).json()) as { worldBuild: string };
    expect(start.worldBuild).toBe(worldBuild());
    await ask(s.x, "/api/report", { kind: "bug", text: "It rained" }, { cookie });
    expect((await command(env, "reports")).out).toContain('{"kind":"bug","text":"It rained"}');
    expect((await command(env, "account", "list")).out).toContain("Ada Lovelace");
    expect(await command(env, "verify")).toMatchObject({ code: 0, out: expect.stringContaining("The entries of 1 days match") });
    const kept = join(data, "..", "kept");
    expect((await command(env, "backup", "--to", kept)).code).toBe(0);

    s.child.kill("SIGTERM");
    expect(await s.ended).toBe(0);
    await expect(fetch(s.x.base)).rejects.toThrow();
    const log = readdirSync(join(data, "logs")).map((f) => readFileSync(join(data, "logs", f), "utf8")).join("");
    expect(log).toContain('"event":"stopped"');
    for (const no of [code, cookie.split("=")[1]!, "Ada", "Lantern", "rained", "127.0.0.1"]) expect(log + s.out().replace(s.x.base, "").replace(/^LANES_.*$/gm, "")).not.toContain(no);

    // A backup put back is a world that starts, with its opening and its accounts.
    const back = join(data, "..", "back");
    expect((await command(env, "restore", "--from", join(kept, readdirSync(kept)[0]!), "--into", back)).code).toBe(0);
    expect(statSync(join(back, "accounts.sqlite")).mode & 0o777).toBe(0o600);
    const again = await server({ LANES_DATA: back });
    await expect.poll(() => health(again.x), SOON).toMatchObject({ ok: true, state: "open", head: 25 });
    expect((await ask(again.x, "/api/me", undefined, { cookie })).status).toBe(200);
    again.child.kill("SIGINT");
    expect(await again.ended).toBe(0);
  }, 120_000);

  it("a page that asks in the server's first moment is in the world as soon as it opens, though its stream comes after that", async () => {
    const data = join(folder(), "data");
    // Hours to play at the start, so that the world is still catching up when the pages ask.
    newWorld({ data, name: "beta-1", day: 2, hour: 12, now: () => Date.now() - 10 * MS_PER_GAME_HOUR });
    const accounts = openAccounts(accountsPath(data));
    const cookies = ["Ada", "Ben", "Cal"].map((label) => {
      const got = accounts.redeem(accounts.invite({ label }).code);
      return "token" in got ? `lanes=${got.token}` : "";
    });
    accounts.close();
    const free = createServer().listen(0, "127.0.0.1");
    await new Promise((r) => free.once("listening", r));
    const { port } = free.address() as AddressInfo;
    await new Promise((r) => free.close(r));
    const pages = run("apps/server/test/firstpages.ts", [], { BASE: `http://127.0.0.1:${port}`, COOKIES: cookies.join(" ") });
    await pages.until(/ASKING\n/);
    const p = run(MAIN, [], { LANES_DATA: data, LANES_PORT: String(port) });
    const got = JSON.parse((await pages.until(/PAGES (.+)\n/))[1]!) as { state: string; ms: number; trouble: unknown }[];
    expect(got.map((g) => g.trouble)).toEqual(cookies.map(() => null));
    // Which of them ask before the world is open is the machine's to say; one at least does.
    expect(got.map((g) => g.state)).toContain("catching-up");
    // A loaded CI runner has taken 10,523 ms, so the bound says only that no page hangs.
    expect(Math.max(...got.map((g) => g.ms))).toBeLessThan(30_000);
    p.child.kill("SIGTERM");
    expect(await p.ended).toBe(0);
  }, 90_000);

  it("a start refuses a host others can reach, a port that is taken and words it doesn't know, and takes a long gap only when it is told to", async () => {
    const data = join(folder(), "data");
    const env = { LANES_DATA: data };
    newWorld({ data, name: "beta-1", day: 0, hour: 0, now: () => Date.now() - 10 * 86_400_000 });
    const open = run(MAIN, [], { ...env, LANES_HOST: "0.0.0.0" });
    expect([await open.ended, open.err()]).toEqual([1, expect.stringContaining("LANES_ORIGIN")]);
    const odd = run(MAIN, ["--accept"], env);
    expect([await odd.ended, odd.err()]).toEqual([2, expect.stringContaining("--accept-gap")]);
    const taken = createServer().listen(0, "127.0.0.1");
    later(() => new Promise((r) => taken.close(r)));
    await new Promise((r) => taken.once("listening", r));
    const { port } = taken.address() as AddressInfo;
    const other = run(MAIN, ["--accept-gap"], { ...env, LANES_PORT: String(port) });
    expect([await other.ended, other.err().trim()]).toEqual([1, `Port ${port} is in use already. Set LANES_PORT to another one.`]);

    const shy = await server(env);
    await expect.poll(() => health(shy.x), SOON).toMatchObject({ ok: false, state: "stopped", head: 0 });
    // It stays up, and is still stopped by its own signal while a connection is open.
    void raw(shy.port, "GET /health HTTP/1.1\r\n");
    shy.child.kill("SIGINT");
    expect(await shy.ended).toBe(0);
    const told = await server(env, "--accept-gap");
    await expect.poll(() => health(told.x), SOON).toMatchObject({ ok: true, state: "open", minute: 1_440 });
  }, 120_000);

  it("a command that can't be read, or can't be done, says so and leaves a code for it", async () => {
    const env = { LANES_DATA: join(folder(), "data") };
    const all = await Promise.all([command(env), command(env, "help"), command(env, "fly"), command(env, "invite", "new"), command(env, "verify", "now"), command(env, "reports"), command(env, "account", "suspend", "9", "--why", "x"), command({ LANES_DATA: ROOT }, "account", "list")]);
    expect(all.map((r) => r.code)).toEqual([2, 0, 2, 2, 2, 1, 1, 1]);
    for (const usage of [all[0]!.err, all[1]!.out, all[2]!.err]) for (const word of ["world new", "invite new", "invite cancel", "account suspend", "backup", "restore", "verify", "reports"]) expect(usage).toContain(word);
    expect(all[7]!.err).toContain("inside the git working tree");
    for (const r of all) expect(r.err).not.toMatch(/^\s+at /m);
  }, 60_000);
});

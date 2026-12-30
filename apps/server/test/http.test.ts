import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, statSync, symlinkSync, truncateSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { connect, type AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NodeEventSource } from "../../web/test/fakelink.js";
import type { LiveAction } from "../../web/src/live.js";
import { httpLink, type LinkMsg } from "../../web/src/server/link.js";
import { Replica } from "../../web/src/shared/replica.js";
import { cutName, type CutRef, type Entry, type OrderReply, type ServerMsg, type StartReply } from "../../web/src/shared/wire.js";
import { SEEN_STEP_MS, SESSION_DAYS } from "../src/accounts/accounts.js";
import { openApp, ORDER_MAX, REPORT_MAX, TERMS } from "../src/http/app.js";
import { openPages } from "../src/http/files.js";
import { BACK_MS, openStreams, WAITING_MAX, type Streams } from "../src/http/stream.js";
import { openLog } from "../src/log.js";
import { accountsPath, worldDir } from "../src/store/files.js";
import { sqliteStore } from "../src/store/sqlite.js";
import type { StoredReport } from "../src/store/types.js";
import type { WorldHost } from "../src/world/types.js";
import { commits } from "./kit.js";
import { ask, BUILD, cookieOf, folder, later, pause, player, raw, Reader, site, stream, takeDown, upTo, type Said, type Site } from "./web.js";

/** The server's requests and its stream, over a real port: a whole server with a small world, its accounts and its store on disk. */

afterEach(async () => {
  vi.unstubAllGlobals();
  await takeDown();
});

const JOIN: LiveAction = { type: "join", name: "Lantern Freight", hub: "DAL", look: "f" };
const WAIT: LiveAction = { type: "wait" };
const DAY_MS = 24 * 900_000;
const stored = (x: Site): StoredReport[] => {
  const s = sqliteStore(worldDir(x.data, "beta-1"), { readOnly: true });
  try {
    return s.reports(100);
  } finally {
    s.close();
  }
};
const start = async (x: Site, cookie: string): Promise<StartReply> => (await (await ask(x, "/api/start", undefined, { cookie })).json()) as StartReply;

describe("a request", () => {
  const GETS = ["/api/me", "/api/start", "/api/stream?after=0", "/api/cut/1-0123456789abcdef"];
  const POSTS = ["/api/order", "/api/report", "/api/diverged"];

  it("from nobody gets a word and no data, and so does one with a session that is none", async () => {
    const x = await site();
    for (const cookie of [null, "lanes=", "lanes=nonsense", `lanes=${"A".repeat(43)}`, `other=1; lanes=${"B".repeat(43)}`]) {
      for (const path of GETS) {
        const r = await ask(x, path, undefined, { cookie });
        expect([path, r.status, await r.json()]).toEqual([path, 401, { error: "signed-out" }]);
      }
      for (const path of POSTS) {
        const r = await ask(x, path, { cid: "cid-00001", a: WAIT }, { cookie });
        expect([path, r.status, await r.json()]).toEqual([path, 401, path === "/api/order" ? { ok: false, code: "signed-out", reason: "" } : { error: "signed-out" }]);
      }
    }
    expect(x.said.filter((l) => l.event === "error")).toEqual([]);
  });

  it("by another method or to another path is refused, and nothing of it comes back", async () => {
    const x = await site();
    const { cookie } = await player(x);
    for (const path of ["/", "/health", ...GETS]) {
      for (const method of ["POST", "PUT", "DELETE"]) {
        const r = await ask(x, path, "{}", { method, cookie });
        expect([path, r.status, r.headers.get("allow"), await r.json()]).toEqual([path, 405, "GET", { error: "method" }]);
      }
    }
    for (const path of ["/api/signin", "/api/signout", ...POSTS]) {
      const r = await ask(x, path, undefined, { cookie });
      expect([path, r.status, r.headers.get("allow"), await r.json()]).toEqual([path, 405, "POST", { error: "method" }]);
    }
    for (const path of ["/mark-me", "/api", "/api/", "/api/mark-me", "/api/cut", "/api/cut/", "/API/me", "/health/", "/__proto__", "/constructor", "//", "/index.html/"]) {
      const r = await ask(x, path, undefined, { cookie });
      expect([path, r.status, await r.text()]).toEqual([path, 404, '{"error":"unknown"}']);
    }
  });

  it("for a film is sent on to the folder that has them, by a plain file name only, and only where one is set", async () => {
    const [x, none] = [await site({ env: { LANES_VIDEOS: "https://films.example/lanes" } }), await site()];
    const got = async (at: Site, path: string): Promise<unknown[]> => {
      const r = await fetch(at.base + path, { redirect: "manual" });
      return [r.status, r.headers.get("location"), r.headers.get("referrer-policy")];
    };
    for (const file of ["manifest.json", "03-bid-or-book.mp4", "03-bid-or-book.jpg"]) {
      expect(await got(x, `/videos/${file}`)).toEqual([302, `https://films.example/lanes/${file}`, "same-origin"]);
      expect((await got(none, `/videos/${file}`)).slice(0, 2)).toEqual([404, null]);
    }
    for (const path of ["/videos", "/videos/", "/videos/.hidden", "/videos/a/b", "/videos//films.example/a", "/videos/%2e%2e%2fa", "/videos/..%2fa", "/videos/a%0d%0ab", "/videos/a@b"]) expect([path, ...(await got(x, path))].slice(0, 3)).toEqual([path, 404, null]);
    expect((await ask(x, "/videos/manifest.json", {})).status).toBe(405);
  });

  it("is answered with what the content is, never to be guessed, and not to be kept but for a cut and the page", async () => {
    const x = await site({ day: 1 });
    const { cookie } = await player(x);
    const { cut } = await start(x, cookie);
    const js = "application/json; charset=utf-8";
    const kinds: [string, string, unknown?][] = [["/", "text/html; charset=utf-8"], ["/health", js], ["/api/me", js], ["/api/start", js], ["/nothing", js], ["/api/signin", js, { code: "x" }], ["/api/order", js, "{"], [cut!.url, "application/octet-stream"], ["/api/stream?after=0", "text/event-stream; charset=utf-8"]];
    for (const [path, type, body] of kinds) {
      const r = await ask(x, path, body, { cookie });
      expect([path, r.headers.get("content-type"), r.headers.get("x-content-type-options")]).toEqual([path, type, "nosniff"]);
      const kept = r.headers.get("cache-control")!;
      if (path === cut!.url) expect(kept).toBe("private, max-age=31536000, immutable");
      else if (path === "/") expect(kept).toBe("no-cache"); // kept, and asked about at each use
      else expect(kept).toMatch(/^no-store/);
      expect(r.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
      await r.body?.cancel();
    }
  });

  it("that changes something is taken only from the server's own page, and only as JSON", async () => {
    const x = await site();
    const { cookie, account } = await player(x);
    const { code } = x.accounts.invite({ label: "Ben" });
    const report = { kind: "bug", text: "a dent" };
    const bodies: [string, unknown][] = [["/api/signin", { code }], ["/api/order", { cid: "cid-00001", a: JOIN }], ["/api/report", report], ["/api/diverged", { day: 1, mine: {}, engine: "e" }], ["/api/signout", {}]];
    const port = new URL(x.base).port;
    for (const [path, body] of bodies) {
      for (const origin of [null, "null", "https://elsewhere.example", `http://127.0.0.1:${Number(port) + 1}`, `https://127.0.0.1:${port}`, `http://127.0.0.1:${port}.elsewhere.example`]) {
        const r = await ask(x, path, body, { cookie, origin });
        expect([path, origin, r.status, await r.json()]).toEqual([path, origin, 403, { error: "origin" }]);
      }
      const r = await ask(x, path, body, { cookie, headers: { "content-type": "text/plain" } });
      expect(r.status).toBe(400);
    }
    // Nothing of it went through.
    expect(x.s.host.status().head).toBe(0);
    expect(stored(x)).toEqual([]);
    expect(x.accounts.list().find((a) => a.account === account)!.sessions).toBe(1);
    // This machine's other names are the server's too.
    for (const name of ["localhost", "[::1]"]) expect((await ask(x, "/api/report", report, { cookie, origin: `http://${name}:${port}` })).status).toBe(200);
    expect(await (await ask(x, "/api/signin", { code })).json()).toEqual({ ok: true });
  });

  it("with a body too long, or one that isn't an object of JSON, is refused with nothing of it", async () => {
    const x = await site();
    const { cookie } = await player(x);
    const of = (bytes: number): string => `{"cid":"cid-00001","text":"${"m".repeat(bytes - 28 - 1)}"}`;
    expect(of(100)).toHaveLength(100);
    for (const [path, most] of [["/api/order", ORDER_MAX], ["/api/signin", ORDER_MAX], ["/api/signout", ORDER_MAX], ["/api/report", REPORT_MAX], ["/api/diverged", REPORT_MAX]] as const) {
      x.clock.add(60_000); // the tries of the last minute are counted
      for (const bytes of [most + 1, 60_000]) {
        const r = await ask(x, path, of(bytes), { cookie });
        expect([path, r.status, await r.text()]).toEqual([path, 413, '{"error":"too-large"}']);
      }
      if (path === "/api/signout") continue;
      const fits = await ask(x, path, of(most), { cookie });
      expect(fits.status).not.toBe(413);
      await fits.text();
      x.clock.add(60_000);
      for (const bad of ["", "mark me", '{"mark":', "[1]", "null", '"mark"', "7"]) {
        const r = await ask(x, path, bad, { cookie });
        const text = await r.text();
        expect([path, bad, r.status]).toEqual([path, bad, 400]);
        expect(text).toBe(path === "/api/order" ? '{"ok":false,"code":"shape","reason":""}' : '{"error":"shape"}');
      }
    }
    // Text that isn't UTF-8.
    const bytes = Buffer.concat([Buffer.from('{"cid":"'), Buffer.from([0xff, 0xfe]), Buffer.from('"}')]);
    const r = await fetch(`${x.base}/api/order`, { method: "POST", headers: { cookie, origin: x.s.origin, "content-type": "application/json" }, body: bytes });
    expect(r.status).toBe(400);
    expect(JSON.stringify(x.said)).not.toMatch(/mark|mmmm/);
  });

  it("that says it is huge is dropped before it is read, and one that goes on and on as it does", async () => {
    const x = await site();
    const { cookie } = await player(x);
    const head = (more: string): string => `POST /api/order HTTP/1.1\r\nHost: a\r\nCookie: ${cookie}\r\nOrigin: ${x.s.origin}\r\nContent-Type: application/json\r\n${more}\r\n\r\n`;
    const said = await raw(x.s.port, head("Content-Length: 900000000"));
    expect(said).toMatch(/^HTTP\/1\.1 413 [^]*connection: close[^]*\{"error":"too-large"\}$/i);
    let sent = 0;
    await raw(x.s.port, head("Transfer-Encoding: chunked"), (write) => {
      const t = setInterval(() => (write(`4000\r\n${"x".repeat(0x4000)}\r\n`), (sent += 0x4000)), 1);
      later(() => clearInterval(t));
    });
    expect(sent).toBeLessThan(20_000_000);
  });

  it("that comes too slowly, has too long a head or isn't one is answered shortly, and its connection ends", async () => {
    const x = await site({ requestMs: 400 });
    const { cookie } = await player(x);
    const from = performance.now();
    const drip = (write: (s: string) => void): void => {
      const t = setInterval(() => write("a"), 50);
      later(() => clearInterval(t));
    };
    const slow = await Promise.all([raw(x.s.port, "GET /health HTTP/1.1\r\nHost: a\r\nX-A: ", drip), raw(x.s.port, `POST /api/order HTTP/1.1\r\nHost: a\r\nCookie: ${cookie}\r\nOrigin: ${x.s.origin}\r\nContent-Type: application/json\r\nContent-Length: 5000\r\n\r\n`, drip)]);
    expect(performance.now() - from).toBeLessThan(5_000);
    for (const said of slow) expect(said).toMatch(/^HTTP\/1\.1 408 [^]*x-content-type-options: nosniff[^]*\{"error":"shape"\}$/);
    const long = await raw(x.s.port, `GET /health HTTP/1.1\r\nHost: a\r\nX-A: ${"mark".repeat(6_000)}\r\n\r\n`);
    expect(long).toMatch(/^HTTP\/1\.1 431 [^]*\{"error":"too-large"\}$/);
    const none = await raw(x.s.port, "mark me\r\n\r\n");
    expect(none).toMatch(/^HTTP\/1\.1 400 [^]*\{"error":"shape"\}$/);
    expect(long + none).not.toContain("mark");
    expect((await ask(x, "/health")).status).toBe(200);
  });

  it("that the server can't answer gets one word, and the log has the error with no request in it", async () => {
    const x = await site();
    const { cookie } = await player(x);
    const broken = vi.spyOn(x.s.host, "start").mockRejectedValue(new Error("a hole in the road"));
    const r = await ask(x, "/api/start?mark=1", undefined, { cookie });
    expect([r.status, await r.text()]).toEqual([500, '{"error":"failed"}']);
    broken.mockRestore();
    expect(x.said.filter((l) => l.event === "error")).toMatchObject([{ where: "GET /api/start", message: "a hole in the road" }]);
  });
});

describe("signing in", () => {
  it("takes an invite's code once, and gives a session in a cookie the page's scripts can't read", async () => {
    const x = await site();
    const { code } = x.accounts.invite({ label: "Ada" });
    // A name for the terms in the request is not what is kept.
    const r = await ask(x, "/api/signin", { code, terms: "my own terms" });
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    const [pair, ...rest] = r.headers.get("set-cookie")!.split("; ");
    expect(pair).toMatch(/^lanes=[A-Za-z0-9_-]{43}$/);
    expect(rest.sort()).toEqual(["HttpOnly", `Max-Age=${SESSION_DAYS * 86_400}`, "Path=/", "SameSite=Strict"]);
    expect(x.accounts.list()).toMatchObject([{ account: 1, terms: TERMS, sessions: 1 }]);
    const me = await ask(x, "/api/me", undefined, { cookie: pair });
    expect([me.status, await me.json()]).toEqual([200, { player: x.accounts.playerIn("beta-1", 1) }]);
    expect(cookieOf(me)).toBe(pair); // its days begin again

    const no = async (c: unknown): Promise<unknown> => {
      const a = await ask(x, "/api/signin", { code: c });
      expect(a.headers.get("set-cookie")).toBeNull();
      return a.json();
    };
    expect(await no(code)).toEqual({ ok: false, why: "used" });
    expect(await no("mark me")).toEqual({ ok: false, why: "unknown" });
    expect(await no(7)).toEqual({ error: "shape" });
    const old = x.accounts.invite({ label: "Ben", days: 1 }).code;
    x.clock.add(86_400_000);
    expect(await no(old)).toEqual({ ok: false, why: "expired" });
    const cyd = x.accounts.invite({ label: "Cyd" }).code;
    x.accounts.suspend(3, "a test");
    expect(await no(cyd)).toEqual({ ok: false, why: "suspended" });

    expect(x.said.filter((l) => l.event === "signin")).toMatchObject([{ account: 1 }]);
    expect(x.said.filter((l) => l.event === "signin-refused").map((l) => l.why)).toEqual(["used", "unknown", "expired", "suspended"]);
    const log = JSON.stringify(x.said);
    for (const secret of [code, old, cyd, pair!.slice(6), "mark me", "my own terms"]) expect(log).not.toContain(secret);
  });

  it("on a browser that had a session ends that one", async () => {
    const x = await site();
    const ada = await player(x);
    const s = await stream(x, ada.cookie, 0);
    const { code } = x.accounts.invite({ label: "Ben" });
    const r = await ask(x, "/api/signin", { code }, { cookie: ada.cookie });
    expect(cookieOf(r)).not.toBe(ada.cookie);
    expect((await ask(x, "/api/me", undefined, { cookie: ada.cookie })).status).toBe(401);
    expect((await ask(x, "/api/me", undefined, { cookie: cookieOf(r) })).status).toBe(200);
    expect((await s.until((q) => q.over)).events.at(-1)!.m).toEqual({ m: "restart", why: "signed-out" });
    // A code that is refused leaves the session as it is.
    await ask(x, "/api/signin", { code }, { cookie: cookieOf(r) });
    expect((await ask(x, "/api/me", undefined, { cookie: cookieOf(r) })).status).toBe(200);
  });

  it("is tried ten times a minute from one address", async () => {
    const x = await site();
    for (let i = 0; i < 10; i++) expect(await (await ask(x, "/api/signin", { code: "x" })).json()).toEqual({ ok: false, why: "unknown" });
    const { code } = x.accounts.invite({ label: "Ada" });
    const r = await ask(x, "/api/signin", { code });
    expect([r.status, await r.json()]).toEqual([429, { ok: false, why: "rate" }]);
    // The tries are counted by the connection's own address.
    expect((await ask(x, "/api/signin", { code }, { headers: { "x-forwarded-for": "203.0.113.9" } })).status).toBe(429);
    x.clock.add(60_000);
    expect(await (await ask(x, "/api/signin", { code })).json()).toEqual({ ok: true });
  });

  it("at a secure address the cookie goes over nothing else, and the tries are counted by the address in front", async () => {
    const x = await site({ env: { LANES_ORIGIN: "https://lanes.example" } });
    expect(x.s.origin).toBe("https://lanes.example");
    const { code } = x.accounts.invite({ label: "Ada" });
    for (const origin of [x.base, "http://lanes.example"]) expect((await ask(x, "/api/signin", { code }, { origin })).status).toBe(403);
    const r = await ask(x, "/api/signin", { code });
    const set = r.headers.get("set-cookie")!;
    expect(set).toMatch(/^__Host-lanes=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=\d+; HttpOnly; SameSite=Strict; Secure$/);
    expect((await ask(x, "/api/me", undefined, { cookie: cookieOf(r) })).status).toBe(200);
    expect((await ask(x, "/api/me", undefined, { cookie: cookieOf(r).replace("__Host-", "") })).status).toBe(401);
    const from = (far: string): Promise<number> => ask(x, "/api/signin", { code: "x" }, { headers: { "x-forwarded-for": far } }).then((a) => a.status);
    // The tries are counted by the last address in the line, the one that was added in front.
    for (let i = 0; i < 10; i++) expect(await from(`10.0.0.${i}, 203.0.113.9`)).toBe(200);
    expect(await from("10.0.0.99, 203.0.113.9")).toBe(429);
    expect(await from("203.0.113.8")).toBe(200);
    // Anyone may read this address: it says how the server is, and nothing more.
    expect(await (await ask(x, "/health")).json()).toEqual({ ok: true, state: "open" });
    expect(await (await fetch(`${x.base}/health`, { headers: { host: "127.0.0.1" } })).json()).toEqual({ ok: true, state: "open" });
  });

  it("out: the session is over here and in its streams, and the cookie goes", async () => {
    const x = await site();
    const [ada, ben] = [await player(x), await player(x, "Ben")];
    const [a, b] = [await stream(x, ada.cookie, 0), await stream(x, ben.cookie, 0)];
    const r = await ask(x, "/api/signout", {}, { cookie: ada.cookie });
    expect([r.status, await r.json()]).toEqual([200, { ok: true }]);
    expect(r.headers.get("set-cookie")).toMatch(/^lanes=; Path=\/; Max-Age=0; /);
    expect((await ask(x, "/api/me", undefined, { cookie: ada.cookie })).status).toBe(401);
    expect((await a.until((s) => s.over)).events.map((e) => e.m)).toEqual([{ m: "restart", why: "signed-out" }]);
    expect(b.over).toBe(false);
    expect((await ask(x, "/api/me", undefined, { cookie: ben.cookie })).status).toBe(200);
    // Signed out already, it is no error.
    expect((await ask(x, "/api/signout", {}, { cookie: ada.cookie })).status).toBe(200);
    expect((await ask(x, "/api/signout", {})).status).toBe(200);
  });
});

describe("a player who is suspended by a command in another program", () => {
  it("is told so by every request, and isn't told of being signed out; the stream ends within seconds", async () => {
    const x = await site({ day: 1, checkMs: 50 });
    const [ada, ben] = [await player(x), await player(x, "Ben")];
    const [a, b] = [await stream(x, ada.cookie, 24), await stream(x, ben.cookie, 24)];
    const { cut } = await start(x, ada.cookie);
    x.accounts.suspend(ada.account, "a test");
    await a.until((s) => s.over);
    expect(a.events).toEqual([]);
    for (const path of ["/api/me", "/api/start", "/api/stream?after=0", cut!.url]) {
      const r = await ask(x, path, undefined, { cookie: ada.cookie });
      expect([path, r.status, await r.json()]).toEqual([path, 403, { error: "suspended" }]);
    }
    const r = await ask(x, "/api/order", { cid: "cid-00001", a: JOIN }, { cookie: ada.cookie });
    expect([r.status, await r.json()]).toEqual([403, { ok: false, code: "suspended", reason: "" }]);
    expect(await (await ask(x, "/api/report", { kind: "bug", text: "x" }, { cookie: ada.cookie })).json()).toEqual({ error: "suspended" });
    expect(x.s.host.status().head).toBe(24);
    // The other player's stream goes on until its session is ended everywhere.
    expect(b.over).toBe(false);
    x.accounts.signOutAll(ben.account);
    expect((await b.until((s) => s.over)).events.at(-1)!.m).toEqual({ m: "restart", why: "signed-out" });
    x.accounts.restore(ada.account);
    expect((await ask(x, "/api/me", undefined, { cookie: ada.cookie })).status).toBe(401);
  });
});

describe("an order", () => {
  it("goes to the world as its own player's, and what the world answers comes back as it is", async () => {
    const x = await site();
    const [ada, ben] = [await player(x), await player(x, "Ben")];
    const heard = vi.spyOn(x.s.host, "order");
    const give = async (cookie: string, body: unknown): Promise<unknown> => {
      const r = await ask(x, "/api/order", body, { cookie });
      expect(r.status).toBe(200);
      const got = (await r.json()) as OrderReply;
      expect(got).toEqual(await heard.mock.results.at(-1)!.value);
      return got;
    };
    expect(await give(ada.cookie, { cid: "cid-00001", a: WAIT })).toMatchObject({ ok: false, code: "no-company", reason: expect.stringMatching(/^you don't have a company/) });
    // Who it is from is the session's to say, whatever the request says.
    expect(await give(ada.cookie, { cid: "cid-00002", a: JOIN, p: "pl-other", account: 2 })).toEqual({ ok: true, n: 1, at: 0 });
    expect(heard.mock.calls.at(-1)![0]).toEqual({ account: 1, player: x.accounts.playerIn("beta-1", 1) });
    expect(await give(ada.cookie, { cid: "cid-00002", a: JOIN })).toEqual({ ok: true, n: 1, at: 0 });
    expect(await give(ada.cookie, { cid: "cid-00003", a: JOIN })).toMatchObject({ code: "one-company" });
    expect(await give(ada.cookie, { cid: "cid-00004", a: { type: "cancel_bid", truckId: 999 } })).toMatchObject({ ok: false, code: "engine", n: 2 });
    expect(await give(ada.cookie, { cid: "no", a: WAIT })).toMatchObject({ code: "shape", reason: "The server couldn't read that order." });
    expect(await give(ben.cookie, { cid: "cid-00002", a: { ...JOIN, name: "Second Lantern Freight" } })).toEqual({ ok: true, n: 3, at: 0 });
    for (let i = 0; i < 58; i++) await give(ada.cookie, { cid: `cid-1${String(i).padStart(4, "0")}`, a: WAIT });
    expect(await give(ada.cookie, { cid: "cid-20000", a: WAIT })).toMatchObject({ code: "rate", reason: expect.stringContaining("60 orders in the last minute") });
    expect(JSON.stringify(x.said)).not.toMatch(/Lantern|cid-|pl-/);
  });
});

describe("a cut", () => {
  it("is sent as the store holds it, to be kept for good; the page can start from it", async () => {
    const x = await site({ day: 2, hour: 3 });
    const { cookie } = await player(x);
    const s = await start(x, cookie);
    const cut = s.cut as CutRef;
    expect(cut).toMatchObject({ day: 2, n: 48, worldBuild: BUILD });
    for (let i = 0; i < 2; i++) {
      const r = await ask(x, cut.url, undefined, { cookie, headers: { "accept-encoding": "gzip" } });
      expect([r.status, r.headers.get("content-encoding"), r.headers.get("content-length")]).toEqual([200, null, String(cut.bytes)]);
      const gz = new Uint8Array(await r.arrayBuffer());
      expect(createHash("sha256").update(gz).digest("hex")).toBe(cut.sha);
      const page = await Replica.fromCut(s.info, cut, gunzipSync(gz).toString("utf8"), { build: BUILD });
      expect(page.n).toBe(48);
    }
  });

  it("is found by its name alone: no other file is, and one that is damaged isn't sent", async () => {
    const x = await site({ day: 1 });
    const { cookie } = await player(x);
    const cut = (await start(x, cookie)).cut!;
    const name = cutName(cut);
    for (const other of ["9-0123456789abcdef", `${name}.gz`, `./${name}`, `${name}/`, "../world.sqlite", "..%2fworld.sqlite", "%2e%2e/world.sqlite", "../../../accounts.sqlite", "/etc/passwd"]) {
      const said = await raw(x.s.port, `GET /api/cut/${other} HTTP/1.1\r\nHost: a\r\nCookie: ${cookie}\r\nConnection: close\r\n\r\n`);
      expect([other, said.slice(9, 12), said.split("\r\n\r\n")[1]]).toEqual([other, "404", '{"error":"unknown"}']);
    }
    truncateSync(join(worldDir(x.data, "beta-1"), "cuts", `${name}.gz`), cut.bytes - 5);
    const r = await ask(x, cut.url, undefined, { cookie });
    expect([r.status, await r.json(), r.headers.get("cache-control")]).toEqual([404, { error: "unknown" }, "no-store"]);
  });
});

describe("the start of a page", () => {
  it("has what the host says and the page's own release, and names the world as the wire does", async () => {
    const x = await site({ day: 1, hour: 6 });
    const { cookie, account } = await player(x);
    const got = await start(x, cookie);
    const { opensAt, ...info } = x.info;
    expect(opensAt).toBe(1_800);
    expect(got).toEqual({ ...(await x.s.host.start({ account, player: x.accounts.playerIn("beta-1", account) })), info, pageBuild: openPages(join(x.data, "none")).build });
    expect(got).toMatchObject({ head: 30, state: "open", nowMs: x.clock.now(), days: [{ day: 1 }], me: { player: expect.stringMatching(/^pl-/) } });
  });
});

describe("the stream", () => {
  it("brings the entries it lacks and then each new one, in order, each with its number as the event's id", async () => {
    const x = await site({ hour: 6 });
    const { cookie } = await player(x);
    const s = await stream(x, cookie, 0);
    expect([s.status, s.type]).toEqual([200, "text/event-stream; charset=utf-8"]);
    await s.until((r) => r.entries.length === 6);
    await ask(x, "/api/order", { cid: "cid-00001", a: JOIN }, { cookie });
    x.clock.addHours(2);
    x.s.host.beat();
    await s.until((r) => r.entries.length === 9);
    expect(s.entries).toEqual(upTo(9));
    expect(s.events.filter((e) => e.m.m === "entry").map((e) => e.id)).toEqual(upTo(9).map(String));
    expect(s.events[6]!.m).toMatchObject({ m: "entry", e: { k: "order", a: JOIN } });
    // From the last entry on there is nothing to send until something happens.
    const at = await stream(x, cookie, 9);
    x.clock.addHours(1);
    x.s.host.beat();
    expect((await at.until((r) => r.events.length > 0)).entries).toEqual([10]);
  });

  it("begins with the world's state and its last entry, before the entries it lacks, and at each return", async () => {
    const x = await site({ hour: 6 });
    const { cookie } = await player(x);
    const first = { m: "state", state: "open", n: 6 };
    const s = await (await stream(x, cookie, 2)).until((r) => r.entries.length === 4);
    expect([s.began, s.events.length]).toEqual([first, 4]);
    expect((await (await stream(x, cookie, 0, "6")).until((r) => r.began !== null)).began).toEqual(first);
  });

  it("names each one a wait of its own for its return, so the pages that a stop cuts off don't all come back at once", async () => {
    const x = await site();
    const { cookie } = await player(x);
    const waits: number[] = [];
    for (let i = 0; i < 24; i++) {
      waits.push((await (await stream(x, cookie, 0)).until((r) => r.began !== null)).back!);
    }
    for (const ms of waits) expect(Number.isInteger(ms) && ms >= BACK_MS[0] && ms < BACK_MS[1]).toBe(true);
    expect(new Set(waits).size).toBeGreaterThan(12);
  });

  it("the sessions of all of them are looked up together, with one write for every use that is due", async () => {
    const x = await site({ checkMs: 20 });
    const all = [];
    for (const label of ["Ada", "Ben", "Cal"]) all.push(await player(x, label));
    for (const p of all) await stream(x, p.cookie, 0);
    const path = accountsPath(x.data);
    await pause(60);
    const from = commits(path);
    x.clock.add(SEEN_STEP_MS);
    await expect.poll(() => x.accounts.list().map((a) => a.seenMs)).toEqual(all.map(() => x.clock.now()));
    await pause(60);
    expect(commits(path) - from).toBe(1);
  });

  it("goes on after a dropped connection from the last entry the browser names, not from the address it repeats", async () => {
    const x = await site({ hour: 4 });
    const { cookie } = await player(x);
    const s = await stream(x, cookie, 0);
    await s.until((r) => r.entries.length === 4);
    s.close();
    x.clock.addHours(3);
    x.s.host.beat();
    const again = await stream(x, cookie, 0, "4");
    await again.until((r) => r.entries.length === 3);
    x.clock.addHours(1);
    x.s.host.beat();
    await again.until((r) => r.entries.length === 4);
    expect([...s.entries, ...again.entries]).toEqual(upTo(8));
    // An empty one is none.
    expect((await (await stream(x, cookie, 6, "")).until((r) => r.entries.length === 2)).entries).toEqual([7, 8]);
    for (const [after, last] of [["", undefined], ["-1", undefined], ["1e3", undefined], ["mark", undefined], ["3", "mark"], ["9".repeat(20), undefined]] as const) {
      const r = await ask(x, `/api/stream?after=${after}`, undefined, { cookie, headers: last === undefined ? {} : { "last-event-id": last } });
      expect([r.status, await r.json()]).toEqual([400, { error: "shape" }]);
    }
  });

  it("tells a reader more than two game days behind to start again from the newest cut, and ends", async () => {
    const x = await site({ day: 3, hour: 5 });
    const { cookie } = await player(x);
    const away = [{ id: null, m: { m: "restart", why: "away" } }];
    for (const after of [0, 23, 78]) expect((await (await stream(x, cookie, after)).until((s) => s.over)).events).toEqual(away);
    // Two whole days, and what came since.
    const s = await stream(x, cookie, 24);
    expect((await s.until((r) => r.entries.length === 53)).entries).toEqual(upTo(77, 25));
    expect((await start(x, cookie)).cut).toMatchObject({ day: 3, n: 72 });
  });

  it("brings the day's mark after the entry that ended it, and the server's ticks are the host's", async () => {
    const x = await site({ hour: 23 });
    const { cookie } = await player(x);
    const s = await stream(x, cookie, 23);
    await pause(50);
    x.clock.addHours(1);
    x.s.host.beat();
    await s.until((r) => r.events.length === 2);
    expect(s.events.map((e) => [e.id, e.m.m])).toEqual([["24", "entry"], [null, "day"]]);
    expect(s.events[1]!.m).toMatchObject({ d: { day: 1, n: 24 }, cut: { url: expect.stringMatching(/^\/api\/cut\/1-[0-9a-f]{16}$/) } });
  });

  it("three for each account: a fourth closes the oldest, and no one else's", async () => {
    const x = await site();
    const [ada, ben] = [await player(x), await player(x, "Ben")];
    const other = await stream(x, ben.cookie, 0);
    const mine: Reader[] = [];
    for (let i = 0; i < 3; i++) mine.push(await stream(x, ada.cookie, 0));
    await pause(50);
    expect(mine.map((s) => s.over)).toEqual([false, false, false]);
    mine.push(await stream(x, ada.cookie, 0));
    await mine[0]!.until((s) => s.over);
    expect(mine[0]!.events.map((e) => e.m)).toEqual([{ m: "restart", why: "elsewhere" }]);
    expect([other, ...mine].map((s) => s.over)).toEqual([false, true, false, false, false]);
    // One that has gone counts no more.
    mine[1]!.close();
    await pause(50);
    mine.push(await stream(x, ada.cookie, 0));
    await pause(50);
    expect(mine.map((s) => s.over)).toEqual([true, true, false, false, false]);
    expect(((await (await ask(x, "/health")).json()) as { streams: number }).streams).toBe(4);
  });
});

describe("the streams, over a host of the test's own", () => {
  interface Rig {
    streams: Streams;
    list: Entry[];
    tell: (m: ServerMsg) => void;
    /** Adds the next entry, and tells it. */
    add: (size?: number) => void;
    url: string;
    said: Said[];
    after: ReturnType<typeof vi.fn<WorldHost["after"]>>;
    answers: ServerResponse[];
  }
  const entry = (n: number, size = 0): Entry => ({ n, k: "order", at: n, p: "p".repeat(size), a: WAIT });
  async function rig(had = 0, size = 0): Promise<Rig> {
    const list = upTo(had).map((n) => entry(n, size));
    const pages = new Set<(m: ServerMsg) => void>();
    const said: Said[] = [];
    const after = vi.fn<WorldHost["after"]>(async (n, limit) => list.slice(n, n + limit));
    const host = { after, stands: () => ({ m: "state", state: "open", n: list.length }), subscribe: (fn: (m: ServerMsg) => void) => (pages.add(fn), () => void pages.delete(fn)) } as unknown as WorldHost;
    const streams = openStreams({ host, accounts: { sessions: (all) => all.map(() => ({ status: "active", account: 1 })) }, log: openLog({ echo: (l) => void said.push(JSON.parse(l) as Said) }) });
    const answers: ServerResponse[] = [];
    const web = createServer((req, res) => {
      answers.push(res);
      streams.open(res, { account: 1, token: "t" }, Number(new URL(req.url!, "http://a").searchParams.get("after")), {});
    });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    later(() => (streams.close(), web.closeAllConnections(), new Promise((r) => web.close(r))));
    const tell = (m: ServerMsg): void => pages.forEach((fn) => fn(m));
    return {
      streams, list, tell, said, after, answers,
      add: (s = 0) => {
        list.push(entry(list.length + 1, s));
        tell({ m: "entry", e: list.at(-1)! });
      },
      url: `http://127.0.0.1:${(web.address() as AddressInfo).port}/?after=`,
    };
  }
  /** A reader that asks for a stream and then reads nothing until it is told to. */
  const idle = (url: string): Promise<{ resume: () => void; got: () => string; over: () => boolean }> =>
    new Promise((done) => {
      let got = "";
      let over = false;
      const u = new URL(url);
      const c = connect(Number(u.port), "127.0.0.1", () => {
        c.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: a\r\n\r\n`);
        c.pause();
        done({ resume: () => void c.resume(), got: () => got, over: () => over });
      });
      c.setEncoding("latin1").on("data", (d: string) => (got += d));
      c.on("error", () => undefined).on("close", () => (over = true));
      later(() => c.destroy());
    });

  it("an entry that comes while the list is read, or comes twice, goes out once and in its place", async () => {
    const x = await rig(1_200);
    // Three come as each part of the list is read: before it, and after it has been taken.
    let more = 3;
    x.after.mockImplementation(async (n, limit) => {
      if (more-- > 0) x.add();
      const got = x.list.slice(n, n + limit);
      if (more >= 0) x.add();
      await pause(5);
      return got;
    });
    const s = await Reader.open(`${x.url}0`, {});
    await s.until((r) => r.entries.length >= 1_206);
    await pause(50); // the stream has caught up, and hears each as it comes
    x.tell({ m: "entry", e: x.list[1_100]! });
    x.tell({ m: "entry", e: x.list.at(-1)! });
    x.add();
    await s.until((r) => r.entries.length >= 1_207);
    expect(s.entries).toEqual(upTo(1_207));
  });

  it("what else is said meanwhile comes after, and an entry that skips one is read from the list", async () => {
    const x = await rig(700);
    let go = (): void => undefined;
    x.after.mockImplementationOnce(async (n, limit) => {
      await new Promise<void>((r) => (go = r));
      return x.list.slice(n, n + limit);
    });
    const s = await Reader.open(`${x.url}0`, {});
    x.tell({ m: "state", state: "catching-up" });
    x.add();
    x.tell({ m: "state", state: "open" });
    x.tell({ m: "tick", n: 701, nowMs: 0 });
    go();
    await s.until((r) => r.events.length === 703);
    expect(s.entries).toEqual(upTo(701));
    expect(s.events.slice(-2).map((e) => e.m)).toEqual([{ m: "state", state: "catching-up" }, { m: "state", state: "open" }]);
    x.list.push(entry(702));
    x.add();
    x.add();
    await s.until((r) => r.entries.length === 704);
    expect(s.entries).toEqual(upTo(704));
  });

  it("an entry that was taken back isn't waited for, and comes once it is there again", async () => {
    const x = await rig(5);
    x.after.mockImplementation(async (n) => {
      if (n === 0) x.tell({ m: "entry", e: entry(9) });
      return x.list.slice(n);
    });
    const s = await Reader.open(`${x.url}0`, {});
    await s.until((r) => r.entries.length === 5);
    await pause(30);
    expect(x.after.mock.calls.length).toBeLessThan(5);
    x.add();
    expect((await s.until((r) => r.entries.length === 6)).entries).toEqual(upTo(6));
  });

  it("a reader that doesn't read is cut off when a megabyte waits for it; the others go on", async () => {
    const x = await rig();
    const slow = await idle(`${x.url}0`);
    const s = await Reader.open(`${x.url}0`, {});
    await pause(50);
    let most = 0;
    for (let i = 0; i < 1_000 && x.streams.count() === 2; i++) {
      x.add(20_000);
      most = Math.max(most, x.answers[0]!.writableLength);
      if (i % 10 === 0) await pause(1);
    }
    expect(x.streams.count()).toBe(1);
    expect(most).toBeGreaterThan(WAITING_MAX * 0.9);
    expect(most).toBeLessThan(WAITING_MAX * 1.2);
    expect(x.answers[0]!.destroyed).toBe(true);
    expect(x.said).toMatchObject([{ event: "slow-reader", account: 1 }]);
    slow.resume();
    await vi.waitFor(() => expect(slow.over()).toBe(true));
    x.add();
    expect((await s.until((r) => r.entries.length === x.list.length)).entries).toEqual(upTo(x.list.length));
  });

  it("a reader that catches up gets the list as fast as it reads, however long it is", async () => {
    const x = await rig(400, 20_000); // eight megabytes
    const slow = await idle(`${x.url}0`);
    await vi.waitFor(() => expect(x.answers).toHaveLength(1));
    await pause(100);
    expect(x.answers[0]!.writableLength).toBeLessThan(200_000);
    x.add();
    slow.resume();
    await vi.waitFor(() => expect(slow.got().match(/^id: \d+$/gm)?.map((l) => Number(l.slice(4)))).toEqual(upTo(401)), 10_000);
    expect([x.streams.count(), x.said]).toEqual([1, []]);
  });

  it("a list that can't be read ends the stream, and the log says why", async () => {
    const x = await rig(3);
    x.after.mockRejectedValue(new Error("the disk is gone"));
    const s = await Reader.open(`${x.url}0`, {});
    await s.until((r) => r.over);
    expect([s.events, x.streams.count()]).toEqual([[], 0]);
    expect(x.said).toMatchObject([{ event: "error", where: "a stream", message: "the disk is gone" }]);
  });
});

describe("a report", () => {
  it("is kept with the account, the time and what the page sent, and nothing else", async () => {
    const x = await site();
    const [ada, ben] = [await player(x), await player(x, "Ben")];
    const bug = { kind: "bug", text: "It rained on my truck", day: 3, company: null, acts: [{ type: "wait", at: 1 }] };
    const differs = { day: 4, mine: { day: 4, hash: "ff" }, engine: "A browser" };
    expect(await (await ask(x, "/api/report", bug, { cookie: ada.cookie, headers: { "user-agent": "mark me" } })).json()).toEqual({ ok: true });
    x.clock.add(5);
    expect((await ask(x, "/api/diverged", differs, { cookie: ben.cookie })).status).toBe(200);
    const now = x.clock.now();
    expect(stored(x)).toEqual([
      { id: 2, account: ben.account, kind: "diverged", body: differs, wallMs: now },
      { id: 1, account: ada.account, kind: "player", body: bug, wallMs: now - 5 },
    ]);
    expect(x.said.filter((l) => l.event === "report" || l.event === "diverged").map(({ at: _, ...l }) => l)).toEqual([{ event: "report", account: 1 }, { event: "diverged", account: 2 }]);
    expect(JSON.stringify(x.said)).not.toMatch(/rained|browser|mark/i);
  });

  it("of another shape isn't, and one account sends ten in a minute", async () => {
    const x = await site();
    const { cookie } = await player(x);
    for (const [path, body] of [["/api/report", { kind: "bug" }], ["/api/report", { kind: "praise", text: "x" }], ["/api/report", { kind: "idea", text: " " }], ["/api/diverged", { day: 1.5, mine: {}, engine: "e" }], ["/api/diverged", { day: 1, mine: [], engine: "e" }], ["/api/diverged", { day: 1, mine: {} }]] as const) {
      const r = await ask(x, path, body, { cookie });
      expect([r.status, await r.json()]).toEqual([400, { error: "shape" }]);
    }
    for (let i = 0; i < 4; i++) expect((await ask(x, "/api/report", { kind: "idea", text: "x" }, { cookie })).status).toBe(200);
    expect((await ask(x, "/api/report", { kind: "idea", text: "x" }, { cookie })).status).toBe(429);
    expect(stored(x)).toHaveLength(4);
    x.clock.add(60_000);
    expect((await ask(x, "/api/report", { kind: "idea", text: "x" }, { cookie })).status).toBe(200);
  });
});

describe("/health", () => {
  it("says the world is open, how it stands and what it takes, and names no account, code or token", async () => {
    const x = await site({ day: 1, hour: 2 });
    const { cookie, code, token } = await player(x, "Ada Lovelace");
    await stream(x, cookie, 26);
    await ask(x, "/api/order", { cid: "cid-00001", a: JOIN }, { cookie });
    x.clock.add(30_000);
    const r = await ask(x, "/health");
    const text = await r.text();
    expect(r.status).toBe(200);
    const body = JSON.parse(text) as Record<string, number>;
    expect(body).toEqual({ ok: true, state: "open", why: null, minute: 1_560, lagMs: 0, head: 27, entryAgeMs: 30_000, cutDay: 1, streams: 1, dbBytes: expect.any(Number), freeBytes: expect.any(Number), memoryBytes: expect.any(Number) });
    for (const k of ["dbBytes", "freeBytes", "memoryBytes"]) expect(body[k]).toBeGreaterThan(10_000);
    for (const no of [code, token, "Ada", "Lantern", x.accounts.playerIn("beta-1", 1), x.data]) expect(text).not.toContain(no);
    // Asked for by another name than this machine's own, it says the least.
    const far = await raw(x.s.port, "GET /health HTTP/1.1\r\nHost: elsewhere.example\r\nConnection: close\r\n\r\n");
    expect(far.split("\r\n\r\n")[1]).toBe('{"ok":true,"state":"open"}');
  });

  it("isn't well when the world is more than two minutes behind, or has stopped", async () => {
    const x = await site();
    const status = vi.spyOn(x.s.host, "status");
    const real = x.s.host.status();
    for (const [over, code] of [[{ lagMs: 120_000 }, 200], [{ lagMs: 120_001 }, 503], [{ state: "catching-up", lagMs: 9e6 }, 200], [{ state: "stopped" }, 503]] as const) {
      status.mockReturnValue({ ...real, ...over });
      const r = await ask(x, "/health");
      expect([over, r.status, ((await r.json()) as { ok: boolean }).ok]).toEqual([over, code, code === 200]);
    }
  });
});

describe("/health while the world catches up", () => {
  it("is well for as long as the world gets on, and says it is stuck after two minutes in which it didn't", async () => {
    const x = await site();
    const status = vi.spyOn(x.s.host, "status");
    const at = { ...x.s.host.status(), state: "catching-up" as const, lagMs: 9e6 };
    const says = async (over: { minute?: number; head?: number; state?: "open" | "catching-up" | "stopped"; lagMs?: number }): Promise<unknown[]> => {
      status.mockReturnValue({ ...at, ...over });
      const r = await ask(x, "/health");
      const { ok, state, why } = (await r.json()) as { ok: boolean; state: string; why: string | null };
      return [r.status, ok, state, why];
    };
    const well = [200, true, "catching-up", null];
    const stuck = (m: number): unknown[] => [503, false, "stuck", `it is catching up, and has got no further for ${m} minutes`];
    expect(await says({})).toEqual(well);
    // An hour of it, a step now and then.
    for (let i = 1; i <= 40; i++) {
      x.clock.add(90_000);
      expect(await says({ minute: i * 60 })).toEqual(well);
    }
    x.clock.add(120_000);
    expect(await says({ minute: 2_400 })).toEqual(well);
    x.clock.add(1);
    expect(await says({ minute: 2_400 })).toEqual(stuck(2));
    x.clock.add(180_000);
    expect(await says({ minute: 2_400 })).toEqual(stuck(5));
    // It gets on: an entry is enough. Then it stands again.
    expect(await says({ minute: 2_400, head: 9 })).toEqual(well);
    x.clock.add(120_001);
    expect(await says({ minute: 2_400, head: 9 })).toEqual(stuck(2));
    // Open or stopped, the other rules hold, however long it has stood.
    expect(await says({ state: "open", lagMs: 0 })).toEqual([200, true, "open", null]);
    x.clock.add(600_000);
    expect(await says({ state: "open", lagMs: 0 })).toEqual([200, true, "open", null]);
    expect((await says({ state: "stopped" }))[2]).toBe("stopped");
    // To others than this machine it says no more than that.
    status.mockReturnValue(at);
    await ask(x, "/health");
    x.clock.add(120_001);
    const far = await raw(x.s.port, "GET /health HTTP/1.1\r\nHost: elsewhere.example\r\nConnection: close\r\n\r\n");
    expect([far.slice(9, 12), far.split("\r\n\r\n")[1]]).toEqual(["503", '{"ok":false,"state":"stuck"}']);
  });

  it("counts from the start of the server, also when nobody asked before", async () => {
    const x = await site();
    await x.s.stop();
    // A step that never ends: the program is up, and its world stands.
    const store = sqliteStore(worldDir(x.data, "beta-1"));
    const host = { status: () => ({ state: "catching-up", why: null, minute: 0, lagMs: 0, head: 0, headMs: null, cutDay: null, companies: 0, stepMs: null }), subscribe: () => () => undefined } as unknown as WorldHost;
    later(() => store.close());
    const app = openApp({ host, store, accounts: x.accounts, pages: openPages(folder()), log: openLog({ echo: null }), world: "beta-1", origins: [], secure: false, disk: () => ({ dbBytes: 0, freeBytes: 0 }), now: x.clock.now });
    const web = createServer((req, res) => app.handle(req, res)).listen(0, "127.0.0.1");
    later(() => (app.close(), web.closeAllConnections(), new Promise((r) => web.close(r))));
    await new Promise((r) => web.once("listening", r));
    x.clock.add(125_000);
    const r = await fetch(`http://127.0.0.1:${(web.address() as AddressInfo).port}/health`);
    expect([r.status, await r.json()]).toMatchObject([503, { ok: false, state: "stuck" }]);
  });
});

describe("the page's files", () => {
  it("come from the list made at the start: a path is looked up as it stands, and what isn't in the list isn't there", async () => {
    const dir = join(folder(), "site");
    mkdirSync(join(dir, "assets", "ui"), { recursive: true });
    const files: [string, string, string][] = [["index.html", "<p>the page</p>", "text/html; charset=utf-8"], ["assets/ui/kit.json", "{}", "application/json; charset=utf-8"], ["assets/truck.png", "x".repeat(200_000), "image/png"], ["assets/a b.txt", "", "text/plain; charset=utf-8"], ["assets/odd", "?", "application/octet-stream"]];
    for (const [name, body] of files) writeFileSync(join(dir, name), body);
    writeFileSync(join(dir, "version.json"), '{"build":"page-7"}');
    writeFileSync(join(dir, ".secret"), "mark");
    writeFileSync(join(dir, "..", "outside.txt"), "mark");
    symlinkSync(join(dir, "..", "outside.txt"), join(dir, "link.txt"));
    const pages = openPages(dir);
    const x = await site({ pages });
    writeFileSync(join(dir, "late.txt"), "mark");
    expect(pages.build).toBe("page-7");
    expect([...pages.files.keys()].sort()).toEqual(["/", "/assets/a%20b.txt", "/assets/odd", "/assets/truck.png", "/assets/ui/kit.json", "/index.html", "/version.json"]);
    for (const [name, body, type] of [["", files[0]![1], files[0]![2]] as const, ...files]) {
      const r = await ask(x, `/${name.replace(" ", "%20")}?v=1`);
      expect([name, r.status, r.headers.get("content-type"), await r.text()]).toEqual([name, 200, type, body]);
    }
    for (const path of ["/.secret", "/link.txt", "/late.txt", "/../outside.txt", "/assets/../index.html", "/%2e%2e/outside.txt", "/assets/..%2f.secret", "/assets", "/assets/", "//index.html", "/assets/truck.png%00"]) {
      const said = await raw(x.s.port, `GET ${path} HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n`);
      expect([path, said.slice(9, 12), said.split("\r\n\r\n")[1]]).toEqual([path, "404", '{"error":"unknown"}']);
    }
  });

  /** A page's folder with one file of each kind, and what else is given. */
  const TRUCK = Buffer.from("a painted truck");
  const HASH = createHash("sha256").update(TRUCK).digest("hex");
  const pageIn = (files: Record<string, string | Buffer>): string => {
    const dir = join(folder(), "site");
    for (const [name, body] of Object.entries({ "index.html": "<p>one</p>", "version.json": '{"build":"one"}', ...files })) {
      mkdirSync(dirname(join(dir, name)), { recursive: true });
      writeFileSync(join(dir, name), body);
    }
    return dir;
  };
  const ASKED = "no-cache";
  const FOR_GOOD = "public, max-age=31536000, immutable";
  const kept = (r: Response): unknown[] => [r.status, r.headers.get("cache-control")];
  /** A request for a file from a browser that has one, by the validator it came with. */
  const again = (x: Site, path: string, etag: string): Promise<Response> => ask(x, path, undefined, { headers: { "if-none-match": etag } });

  it("are kept by a browser and asked about at each use: the same one gets a short answer, with nothing of it", async () => {
    const dir = pageIn({ "assets/truck.png": TRUCK, "assets/empty.txt": "", "wiki/wiki.css": "a{}" });
    const x = await site({ pages: openPages(dir) });
    for (const path of ["/", "/index.html", "/?v=2", "/version.json", "/assets/truck.png", "/assets/empty.txt", "/wiki/wiki.css"]) {
      const first = await ask(x, path);
      const body = await first.text();
      const etag = first.headers.get("etag")!;
      expect([path, ...kept(first)]).toEqual([path, 200, ASKED]);
      expect(etag).toMatch(/^"[0-9a-f]{32}"$/);
      for (const has of [etag, `W/${etag}`, `"other", ${etag}`]) {
        const r = await again(x, path, has);
        expect([path, has, ...kept(r), r.headers.get("etag"), r.headers.get("x-content-type-options"), await r.text()]).toEqual([path, has, 304, ASKED, etag, "nosniff", ""]);
      }
      const r = await again(x, path, '"other"');
      expect([path, r.status, await r.text()]).toEqual([path, 200, body]);
    }
  });

  it("with their own hash in their name are kept for good, and with any other they aren't; nor is the first page, whatever it is called", async () => {
    const other = "0123456789abcdef";
    const names = { [`assets/truck.${HASH.slice(0, 16)}.png`]: FOR_GOOD, [`assets/truck-${HASH}.png`]: FOR_GOOD, [`assets/truck.${other}.png`]: ASKED, [`assets/truck.${HASH.slice(0, 15)}.png`]: ASKED, [`assets/${HASH.slice(0, 16)}/truck.png`]: ASKED, [`assets/truck${HASH.slice(0, 16)}.png`]: ASKED };
    const dir = pageIn(Object.fromEntries(Object.keys(names).map((n) => [n, TRUCK])));
    const x = await site({ pages: openPages(dir) });
    for (const [name, says] of Object.entries(names)) expect([name, ...kept(await ask(x, `/${name}`))]).toEqual([name, 200, says]);
    for (const path of ["/", "/index.html"]) expect(kept(await ask(x, path))).toEqual([200, ASKED]);
  });

  it("change with a release: the first page and what else is new come at the next visit, and what stayed the same isn't sent again", async () => {
    const files = { "assets/truck.png": TRUCK, "assets/yard.png": "the yard", "wiki/wiki.css": "a{}" };
    const paths = ["/", "/index.html", "/version.json", "/assets/truck.png", "/assets/yard.png", "/wiki/wiki.css"];
    const x = await site({ pages: openPages(pageIn(files)) });
    const had = new Map<string, string>();
    for (const path of paths) had.set(path, (await ask(x, path)).headers.get("etag")!);
    await x.s.stop();
    // The same names in another folder, all written anew; the yard has been painted again, at the same size.
    const next = { "index.html": "<p>two</p>", "version.json": '{"build":"two"}', ...files, "assets/yard.png": "THE YARD" };
    const y = await site({ data: x.data, clock: x.clock, make: false, pages: openPages(pageIn(next)) });
    const got = await Promise.all(paths.map(async (path) => {
      const r = await again(y, path, had.get(path)!);
      return [path, r.status, await r.text()];
    }));
    expect(got).toEqual([["/", 200, "<p>two</p>"], ["/index.html", 200, "<p>two</p>"], ["/version.json", 200, '{"build":"two"}'], ["/assets/truck.png", 304, ""], ["/assets/yard.png", 200, "THE YARD"], ["/wiki/wiki.css", 304, ""]]);
  });

  it("changed on the disk while the server runs go out as they are now, with no validator, and aren't kept", async () => {
    const name = `assets/truck.${HASH.slice(0, 16)}.png`;
    const dir = pageIn({ [name]: TRUCK, "assets/long.png": "x".repeat(200_000), "assets/gone.png": "x" });
    const x = await site({ pages: openPages(dir) });
    const etag = (await ask(x, `/${name}`)).headers.get("etag")!;
    // The same length, and the same time on it.
    const { atime, mtime } = statSync(join(dir, name));
    writeFileSync(join(dir, name), Buffer.from("another truck!!"));
    utimesSync(join(dir, name), atime, mtime);
    const r = await again(x, `/${name}`, etag);
    expect([...kept(r), r.headers.get("etag"), await r.text()]).toEqual([200, "no-store", null, "another truck!!"]);
    truncateSync(join(dir, "assets/long.png"), 10);
    expect(await (await ask(x, "/assets/long.png")).text()).toBe("x".repeat(10));
    rmSync(join(dir, "assets/gone.png"));
    const gone = await ask(x, "/assets/gone.png");
    expect([...kept(gone), await gone.json()]).toEqual([500, "no-store", { error: "failed" }]);
  });

  it("that change while they are being sent break off, and no file is left open by any answer", async () => {
    const dir = pageIn({ "assets/big.png": Buffer.alloc(40_000_000, "x"), "assets/truck.png": TRUCK });
    const x = await site({ pages: openPages(dir) });
    const open = (): number => readdirSync("/dev/fd").length;
    await (await ask(x, "/assets/truck.png")).text();
    const before = open();
    const r = await ask(x, "/assets/big.png");
    expect(r.status).toBe(200);
    truncateSync(join(dir, "assets/big.png"), 30_000_000);
    await expect(r.arrayBuffer()).rejects.toThrow();
    const etag = (await ask(x, "/assets/truck.png")).headers.get("etag")!;
    for (let i = 0; i < 20; i++) {
      await (await again(x, "/assets/truck.png", etag)).text();
      const left = await ask(x, "/assets/big.png");
      await left.body!.cancel(); // its reader goes
    }
    await vi.waitFor(() => expect(open()).toBeLessThan(before + 10));
    expect((await ask(x, "/health")).status).toBe(200);
  });

  it("without a page that has been built, there is one line, and its release is its own", async () => {
    const x = await site();
    const r = await ask(x, "/");
    expect([r.status, (await r.text()).trim().split("\n")]).toEqual([200, [expect.stringContaining("<title>LANES</title>")]]);
    expect(openPages(join(x.data, "none")).build).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe("the page's own link (web/src/server/link.ts)", () => {
  it("signs in, starts from the cut, follows the stream, gives an order, reports and signs out", async () => {
    const x = await site({ day: 1, hour: 1 });
    // A browser of the test's: it keeps the cookie, and says where its requests come from.
    let cookie = "";
    const real = fetch;
    const browser: typeof fetch = async (url, init = {}) => {
      const r = await real(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...(cookie ? { cookie } : {}), ...(init.method === "POST" ? { origin: x.s.origin } : {}) } });
      const set = r.headers.get("set-cookie");
      if (set !== null) cookie = set.includes("Max-Age=0") ? "" : set.split(";")[0]!;
      return r;
    };
    vi.stubGlobal("fetch", browser);
    const link = httpLink(x.base, { EventSource: NodeEventSource as unknown as new (url: string) => EventSource });
    expect(await link.me()).toBeNull();
    await expect(link.start()).rejects.toMatchObject({ why: "signed-out" });
    expect(await link.signIn("nonsense")).toEqual({ ok: false, why: "unknown" });
    const { code } = x.accounts.invite({ label: "Ada" });
    expect(await link.signIn(code)).toEqual({ ok: true });
    expect(await link.signIn(code)).toEqual({ ok: false, why: "used" });
    const me = await link.me();
    const s = await link.start();
    expect(s.me).toEqual(me);
    const page = await Replica.fromCut(s.info, s.cut!, await link.cut(s.cut!), { build: BUILD });
    let ended: LinkMsg | null = null;
    const close = link.open(page.n, (m) => {
      if (m.m === "entry") page.apply(m.e);
      if (m.m === "restart") ended = m;
    }, () => undefined);
    later(close);
    expect(await link.order({ cid: "cid-00001", a: JOIN })).toEqual({ ok: true, n: 26, at: 1_500 });
    await vi.waitFor(() => expect(page.companies.has(me!.player)).toBe(true));
    await link.report({ kind: "idea", text: "More trucks", atMs: 1, day: 1, t: 1_500, ruleset: s.info.ruleset, tab: "map", company: null } as unknown as Parameters<typeof link.report>[0]);
    await link.diverged({ day: 1, mine: s.days[0]!, engine: "Node" });
    expect(stored(x).map((r) => r.kind)).toEqual(["diverged", "player"]);
    expect(await link.order({ cid: "cid-00002", a: { type: "offer_staff", pad: "x".repeat(9_000) } as unknown as LiveAction })).toMatchObject({ ok: false, code: "shape" });
    await link.signOut();
    await vi.waitFor(() => expect(ended).toEqual({ m: "restart", why: "signed-out" }));
    expect(await link.me()).toBeNull();
    expect(await link.order({ cid: "cid-00003", a: WAIT })).toMatchObject({ ok: false, code: "signed-out" });
  });
});

describe("the whole server", () => {
  it("stops by its port first: the streams end, nothing more is taken, and the world is free with all of it written", async () => {
    const x = await site({ day: 1 });
    const { cookie } = await player(x);
    const s = await stream(x, cookie, 24);
    await ask(x, "/api/order", { cid: "cid-00001", a: JOIN }, { cookie });
    const host = vi.spyOn(x.s.host, "stop");
    let open: boolean | null = null;
    host.mockImplementationOnce(async () => {
      open = await fetch(`${x.base}/health`).then(() => true, () => false);
      host.mockRestore();
      return x.s.host.stop();
    });
    await Promise.all([x.s.stop(), x.s.stop()]);
    expect(open).toBe(false);
    expect(s.over).toBe(true);
    expect(s.entries).toEqual([25]);
    const store = sqliteStore(worldDir(x.data, "beta-1"));
    expect([store.head(), store.byCid(1, "cid-00001")]).toEqual([25, { n: 25, r: { ok: true, n: 25, at: 1_440 } }]);
    store.close();
    expect(x.said.map((l) => l.event).slice(-3)).toEqual(["stopping", "closed", "stopped"]);
  });

  it("asks for a backup after each day's cut, one at a time, and waits for it when it stops", async () => {
    let going = 0;
    let most = 0;
    let made = 0;
    let finish: (() => void)[] = [];
    const backup = async (): Promise<void> => {
      most = Math.max(most, ++going);
      await new Promise<void>((r) => finish.push(r));
      going--;
      if (++made === 2) throw new Error("no room");
    };
    const x = await site({ backup });
    const day = (): void => (x.clock.addHours(24), x.s.host.beat());
    expect(finish).toHaveLength(0);
    day();
    expect(finish).toHaveLength(1);
    day();
    day();
    expect(finish).toHaveLength(1); // the two days ended while the first was being made, and share one
    finish.shift()!();
    await vi.waitFor(() => expect(finish).toHaveLength(1));
    finish.shift()!();
    await vi.waitFor(() => expect(x.said.some((l) => l.event === "error")).toBe(true));
    expect(x.said.filter((l) => l.event === "backup" || l.event === "error")).toMatchObject([{ event: "backup" }, { where: "the backup", message: "no room" }]);
    day();
    expect(finish).toHaveLength(1);
    let stopped = false;
    const stop = x.s.stop().then(() => (stopped = true));
    await pause(100);
    expect(stopped).toBe(false);
    finish.shift()!();
    await stop;
    expect([made, most]).toEqual([3, 1]);
    finish = [];
  });

  it("a world that ran far behind its clock stays stopped until a start takes the gap, for that start alone", async () => {
    const x = await site();
    await x.s.stop();
    x.clock.add(20 * DAY_MS);
    const again = await site({ data: x.data, clock: x.clock, make: false });
    expect(again.s.host.status()).toMatchObject({ state: "stopped", why: expect.stringContaining("ahead") });
    const r = await ask(again, "/health");
    expect([r.status, await r.json()]).toMatchObject([503, { ok: false, state: "stopped" }]);
    await again.s.stop();
    const third = await site({ data: x.data, clock: x.clock, make: false, acceptGap: true });
    expect(third.s.host.status()).toMatchObject({ state: "open", minute: 1_440 });
    x.clock.add(20 * DAY_MS);
    third.s.host.beat();
    expect(third.s.host.status().state).toBe("stopped");
  });

  it("gives the host the minute the world opened at: a start within three days of a late opening is no jump", async () => {
    // Made for its day 40, with the hours before it lost from the list: they are its making, and all of them are played.
    const x = await site({ day: 0 });
    await x.s.stop();
    const store = sqliteStore(worldDir(x.data, "late-1"));
    store.create({ ...x.info, world: "late-1", epochMs: x.clock.now() - 40 * DAY_MS, opensAt: 40 * 1_440 } as typeof x.info);
    store.close();
    const late = await site({ data: x.data, clock: x.clock, make: false, env: { LANES_WORLD: "late-1" } });
    expect(late.s.host.status()).toMatchObject({ state: "open", minute: 40 * 1_440, head: 960 });
  });
});

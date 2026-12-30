import { closeSync, createReadStream, fstatSync, openSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { isIP } from "node:net";
import { cutName, type CutRef, type OrderAsk, type OrderReply, type RefusalCode, type StartReply } from "../../../web/src/shared/wire.js";
import { signInTries } from "../accounts/accounts.js";
import type { Accounts } from "../accounts/types.js";
import { isLocalName } from "../config.js";
import type { Log } from "../log.js";
import { StoreError, type WorldStore } from "../store/types.js";
import { inWords } from "../world/clock.js";
import type { HostStatus, WorldHost } from "../world/types.js";
import { dropToken, keepToken, tokenIn } from "./cookies.js";
import { hasIt, stampOf, type Kept, type PageFile, type Pages } from "./files.js";
import { openStreams } from "./stream.js";

/**
 * The server's requests: a fixed table of them, the cuts by their names, the page's files from their list, and the films by their names, which are on another host. Whatever goes
 * wrong is answered with a short word and nothing of the request; the page has the words for the player.
 *
 *     GET  /health
 *     GET  /api/me          GET  /api/start      GET /api/stream?after=<n>    GET /api/cut/<day>-<hash>
 *     POST /api/signin      POST /api/signout    POST /api/order
 *     POST /api/report      POST /api/diverged
 *     GET  /videos/<file>   (with LANES_VIDEOS set: where the file is)
 */

/** The terms a player accepts by signing in: the ones the page shows beside its button go by this name. */
export const TERMS = "invited-test-1";

/** The longest body (bytes) of an order, a sign-in and a sign-out, and of a report. */
export const ORDER_MAX = 8 * 1024;
export const REPORT_MAX = 16 * 1024;
/** A body past its limit is still read to its end when it is no longer than this, so that its sender hears the answer. */
const READ_OUT = 64 * 1024;
/** A world this far (real ms) behind its clock isn't well. */
export const LAG_MAX = 2 * 60_000;
/** Nor is one that is catching up and has got no further for this long. */
export const STUCK_MS = 2 * 60_000;

/** What an answer says is wrong, besides the codes of an order's refusal. */
export type Fault = RefusalCode | "unknown" | "method" | "origin" | "too-large" | "failed";

export interface AppOptions {
  host: WorldHost;
  store: WorldStore;
  accounts: Accounts;
  pages: Pages;
  log: Log;
  /** The world's name. */
  world: string;
  /** The addresses the server's own pages come from: a request that changes something is taken from no other. */
  origins: readonly string[];
  /** The players' address is a secure one, in front of this server; otherwise it is this machine's own. */
  secure: boolean;
  /** The size of the server's databases, and the room left on their disk (bytes). */
  disk: () => { dbBytes: number; freeBytes: number };
  /** The folder the School's films are in, on another host (config.ts); none unless given. */
  videos?: string | null;
  now?: () => number;
  /** How often the streams' sessions are looked up (ms). */
  checkMs?: number;
}
export interface App {
  handle(req: IncomingMessage, res: ServerResponse): void;
  /** Ends the streams, and has every connection close with its next answer. */
  close(): void;
}

interface Who {
  account: number;
  player: string;
  token: string;
}
interface Call {
  req: IncomingMessage;
  res: ServerResponse;
  /** What follows the "?" of its address. */
  query: string;
}
interface Route {
  /** Where an error of it is logged. */
  name: string;
  /** The longest body it takes; a route without one takes a GET. */
  body?: number;
  run(c: Call): void | Promise<void>;
}

/** What an answer says of itself unless it says otherwise: its kind isn't to be guessed, it isn't kept, and no other site may frame it or read it. */
export const HEADERS: Readonly<Record<string, string>> = {
  "x-content-type-options": "nosniff",
  "cache-control": "no-store",
  "referrer-policy": "same-origin",
  "content-security-policy": "frame-ancestors 'none'",
  "cross-origin-resource-policy": "same-origin",
};
/** What a browser may do with a page's file (files.ts): keep it and never ask again, or keep it and ask at each use. */
const FOR_GOOD = "public, max-age=31536000, immutable";
const ASKED = "no-cache";
const JSON_TYPE = "application/json; charset=utf-8";
const STATUS: Record<Fault, number> = {
  "signed-out": 401,
  suspended: 403,
  origin: 403,
  unknown: 404,
  method: 405,
  "too-large": 413,
  shape: 400,
  rate: 429,
  failed: 500,
  closed: 503,
  engine: 400,
  "no-company": 400,
  "one-company": 400,
};

/** A request that is answered with a word. */
class Refused extends Error {
  constructor(readonly why: Fault) {
    super(why);
  }
}
/** The request's sender is gone. */
class Gone extends Error {}

function send(c: { req: IncomingMessage; res: ServerResponse }, status: number, body: unknown, headers: Record<string, string> = {}): void {
  const { req, res } = c;
  const bytes = Buffer.from(JSON.stringify(body));
  // What is left of a long body isn't waited for.
  if (!req.complete && !(Number(req.headers["content-length"] ?? Infinity) <= READ_OUT) && hasBody(req)) res.setHeader("connection", "close");
  res.writeHead(status, { ...HEADERS, "content-type": JSON_TYPE, "content-length": String(bytes.length), ...headers });
  res.end(bytes);
}
const hasBody = (req: IncomingMessage): boolean => req.headers["content-length"] !== undefined || req.headers["transfer-encoding"] !== undefined;
/** The answer to a request that goes no further. */
export function refuse(c: { req: IncomingMessage; res: ServerResponse }, why: Fault, headers: Record<string, string> = {}): void {
  send(c, STATUS[why], { error: why }, headers);
}

/** A request's body as an object, no longer than `most`. */
async function read(req: IncomingMessage, most: number): Promise<Record<string, unknown>> {
  if (Number(req.headers["content-length"] ?? 0) > READ_OUT) throw new Refused("too-large");
  const parts: Buffer[] = [];
  let bytes = 0;
  await new Promise<void>((done, no) => {
    req.on("data", (part: Buffer) => {
      bytes += part.length;
      if (bytes <= most) parts.push(part);
      else parts.length = 0;
      if (bytes > READ_OUT) no(new Refused("too-large"));
    });
    req.on("end", done);
    req.on("error", () => no(new Gone()));
    req.on("close", () => no(new Gone()));
  });
  if (bytes > most) throw new Refused("too-large");
  let got: unknown;
  try {
    got = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts)));
  } catch {
    throw new Refused("shape"); // answered with that word, and nothing of the parser's message
  }
  if (got === null || typeof got !== "object" || Array.isArray(got)) throw new Refused("shape");
  return got as Record<string, unknown>;
}

export function openApp(o: AppOptions): App {
  const { host, store, accounts, pages, log, world, secure } = o;
  const now = o.now ?? Date.now;
  const streams = openStreams({ host, accounts, log, checkMs: o.checkMs });
  const signIns = signInTries({ now });
  const reports = signInTries({ now });
  let closing = false;
  /** The last cut that was asked for: a day's is asked for by every page that starts. */
  let lastCut: { sha: string; gz: Uint8Array } | null = null;

  /** Who is asking. Throws for nobody, and for a player who is suspended. */
  const signedIn = (req: IncomingMessage): Who => {
    const token = tokenIn(req.headers.cookie, secure);
    const s = token === null ? null : accounts.session(token);
    if (token === null || s === null) throw new Refused("signed-out");
    if (s.status !== "active") throw new Refused("suspended");
    return { account: s.account, player: accounts.playerIn(world, s.account), token };
  };
  /**
   * Where a sign-in comes from, for the count of its tries. At a secure address the connection is the one of what stands in
   * front of the server on this machine, which adds the address it was asked from to the end of a header.
   */
  const addressOf = (req: IncomingMessage): string => {
    const near = req.socket.remoteAddress ?? "";
    if (!secure || !isLocalName(near.replace(/^::ffff:/, ""))) return near;
    const far = String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)!.trim();
    return isIP(far) ? far : near;
  };

  /** How far the world is, and when that was first seen: whoever asks for its health looks. */
  const placeOf = (s: HostStatus): string => `${s.state} ${s.minute} ${s.head}`;
  let seen = { place: placeOf(host.status()), ms: now() };
  const health: Route = {
    name: "GET /health",
    run: (c) => {
      const s = host.status();
      const place = placeOf(s);
      if (place !== seen.place) seen = { place, ms: now() };
      const still = now() - seen.ms;
      const stuck = s.state === "catching-up" && still > STUCK_MS;
      const ok = !stuck && (s.state === "catching-up" || (s.state === "open" && s.lagMs <= LAG_MAX));
      const body: Record<string, unknown> = { ok, state: stuck ? "stuck" : s.state };
      if (!secure && isLocalName((c.req.headers.host ?? "").replace(/:\d+$/, ""))) {
        Object.assign(body, {
          why: stuck ? `it is catching up, and has got no further for ${inWords(still)}` : s.why,
          minute: s.minute,
          lagMs: Math.round(s.lagMs),
          head: s.head,
          entryAgeMs: s.headMs === null ? null : Math.max(0, now() - s.headMs),
          cutDay: s.cutDay,
          streams: streams.count(),
          ...o.disk(),
          memoryBytes: process.memoryUsage.rss(),
        });
      }
      send(c, ok ? 200 : 503, body);
    },
  };

  const me: Route = {
    name: "GET /api/me",
    run: (c) => {
      const who = signedIn(c.req);
      send(c, 200, { player: who.player }, { "set-cookie": keepToken(who.token, secure) });
    },
  };

  const start: Route = {
    name: "GET /api/start",
    run: async (c) => {
      const who = signedIn(c.req);
      const s = await host.start({ account: who.account, player: who.player });
      const { v, world: name, seed, epochMs, msPerGameHour, ruleset } = s.info;
      const body: StartReply = { ...s, info: { v, world: name, seed, epochMs, msPerGameHour, ruleset }, pageBuild: pages.build };
      send(c, 200, body, { "set-cookie": keepToken(who.token, secure) });
    },
  };

  const stream: Route = {
    name: "GET /api/stream",
    run: (c) => {
      const who = signedIn(c.req);
      // A browser that comes back asks for the address it had, and names the last entry it got.
      const last = String(c.req.headers["last-event-id"] ?? "") || new URLSearchParams(c.query).get("after") || "";
      if (!/^\d{1,15}$/.test(last)) throw new Refused("shape");
      if (closing) throw new Refused("closed");
      streams.open(c.res, who, Number(last), HEADERS);
    },
  };

  const cut = (name: string): Route => ({
    name: "GET /api/cut",
    run: (c) => {
      signedIn(c.req);
      const ref = store.cuts().find((x) => cutName(x) === name);
      const gz = ref ? bytesOf(ref) : null;
      if (!gz) throw new Refused("unknown");
      // Packed as it is, and not said to be: the page checks these very bytes, and unpacks them.
      c.res.writeHead(200, { ...HEADERS, "content-type": "application/octet-stream", "content-length": String(gz.length), "cache-control": "private, max-age=31536000, immutable" });
      c.res.end(gz);
    },
  });
  const bytesOf = (ref: CutRef): Uint8Array | null => {
    if (lastCut?.sha === ref.sha) return lastCut.gz;
    try {
      lastCut = { sha: ref.sha, gz: store.cutBody(ref) };
      return lastCut.gz;
    } catch (err) {
      if (!(err instanceof StoreError && err.fault === "damaged")) throw err;
      log.error(`the cut of day ${ref.day}`, err);
      return null;
    }
  };

  const signIn: Route = {
    name: "POST /api/signin",
    body: ORDER_MAX,
    run: async (c) => {
      if (!signIns.allow(addressOf(c.req))) return send(c, STATUS.rate, { ok: false, why: "rate" });
      const { code } = await read(c.req, ORDER_MAX);
      if (typeof code !== "string") throw new Refused("shape");
      const got = accounts.redeem(code, TERMS);
      if ("refused" in got) {
        log.write("signin-refused", { why: got.refused });
        return send(c, 200, { ok: false, why: got.refused });
      }
      // The browser has one session: the one it had before is over.
      const before = tokenIn(c.req.headers.cookie, secure);
      if (before !== null) signOutToken(before);
      log.write("signin", { account: got.caller.account });
      send(c, 200, { ok: true }, { "set-cookie": keepToken(got.token, secure) });
    },
  };
  const signOutToken = (token: string): void => {
    accounts.signOut(token);
    streams.signedOut(token);
  };
  const signOut: Route = {
    name: "POST /api/signout",
    body: ORDER_MAX,
    run: async (c) => {
      await read(c.req, ORDER_MAX);
      const token = tokenIn(c.req.headers.cookie, secure);
      if (token !== null) signOutToken(token);
      send(c, 200, { ok: true }, { "set-cookie": dropToken(secure) });
    },
  };

  const order: Route = {
    name: "POST /api/order",
    body: ORDER_MAX,
    run: async (c) => {
      const no = (code: "signed-out" | "suspended" | "shape"): void => send(c, STATUS[code], { ok: false, code, reason: "" } satisfies OrderReply);
      try {
        const { account, player } = signedIn(c.req);
        const ask = await read(c.req, ORDER_MAX);
        send(c, 200, await host.order({ account, player }, ask as unknown as OrderAsk)); // the host checks what it is asked
      } catch (err) {
        if (err instanceof Refused && (err.why === "signed-out" || err.why === "suspended" || err.why === "shape")) return no(err.why);
        throw err;
      }
    },
  };

  /** A page's report: kept with the account and the time, and what the page sent, as it is. */
  const report = (kind: "player" | "diverged", fits: (b: Record<string, unknown>) => boolean): Route => ({
    name: kind === "player" ? "POST /api/report" : "POST /api/diverged",
    body: REPORT_MAX,
    run: async (c) => {
      const { account } = signedIn(c.req);
      if (!reports.allow(String(account))) throw new Refused("rate");
      const body = await read(c.req, REPORT_MAX);
      if (!fits(body)) throw new Refused("shape");
      store.addReport({ account, kind, body, wallMs: now() });
      log.write(kind === "player" ? "report" : "diverged", { account });
      send(c, 200, { ok: true });
    },
  });

  const file = (f: PageFile, name: string): Route => ({
    name: `GET ${name}`,
    run: ({ req, res }) => {
      const has = req.headers["if-none-match"];
      const keeping = (k: Kept): Record<string, string> => ({ ...HEADERS, etag: k.etag, "cache-control": k.forGood ? FOR_GOOD : ASKED });
      if (typeof f.from !== "string") {
        const headers = keeping(f.kept());
        if (hasIt(has, f.kept().etag)) return void res.writeHead(304, headers).end();
        res.writeHead(200, { ...headers, "content-type": f.type, "content-length": String(f.bytes) });
        return void res.end(f.from);
      }
      const fd = openSync(f.from, "r");
      let size: number;
      let stamp: string;
      let same: boolean;
      try {
        const now = fstatSync(fd);
        [size, stamp] = [now.size, stampOf(now)];
        // One that was changed on the disk since the list was made goes out as it is now, and no browser keeps it.
        const kept = stamp === f.stamp ? f.kept() : null;
        same = kept !== null && hasIt(has, kept.etag);
        res.writeHead(same ? 304 : 200, { ...(kept ? keeping(kept) : HEADERS), ...(same ? {} : { "content-type": f.type, "content-length": String(size) }) });
      } catch (err) {
        closeSync(fd);
        throw err;
      }
      if (same || size === 0) {
        closeSync(fd);
        return void res.end();
      }
      const read = createReadStream("", { fd, autoClose: false, start: 0, end: size - 1 });
      res.on("close", () => read.destroy()); // closes the file, too
      read.on("error", (err) => (log.error(`GET ${name}`, err), res.destroy()));
      // One that changes while it is read breaks off: it isn't sent as if it were whole.
      read.on("end", () => (read.bytesRead === size && stampOf(fstatSync(fd)) === stamp ? res.end() : res.destroy()));
      read.pipe(res, { end: false });
    },
  });

  const table = new Map<string, Route>([
    ["/health", health],
    ["/api/me", me],
    ["/api/start", start],
    ["/api/stream", stream],
    ["/api/signin", signIn],
    ["/api/signout", signOut],
    ["/api/order", order],
    ["/api/report", report("player", (b) => (b.kind === "bug" || b.kind === "idea") && typeof b.text === "string" && b.text.trim() !== "")],
    ["/api/diverged", report("diverged", (b) => Number.isInteger(b.day) && isObject(b.mine) && typeof b.engine === "string")],
  ]);
  for (const [path, f] of pages.files) if (!table.has(path)) table.set(path, file(f, path));
  const CUTS = "/api/cut/";
  const VIDEOS = "/videos/";
  /** A film, its picture or their manifest: the browser is sent on to the folder that has them, for a plain file name only. */
  const film = (name: string): Route | undefined =>
    o.videos && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) ? { name: "GET /videos", run: ({ res }) => void res.writeHead(302, { ...HEADERS, location: o.videos + name, "content-length": "0" }).end() } : undefined;

  const answer = async (c: Call, route: Route): Promise<void> => {
    const { req } = c;
    if (req.method !== (route.body === undefined ? "GET" : "POST")) return refuse(c, "method", { allow: route.body === undefined ? "GET" : "POST" });
    if (route.body !== undefined) {
      if (!o.origins.includes(req.headers.origin ?? "")) throw new Refused("origin");
      if (!/^application\/json\s*(;|$)/i.test(req.headers["content-type"] ?? "")) throw new Refused("shape");
    }
    await route.run(c);
  };

  return {
    handle: (req, res) => {
      const url = req.url ?? "";
      const mark = url.indexOf("?");
      const path = mark < 0 ? url : url.slice(0, mark);
      const c: Call = { req, res, query: mark < 0 ? "" : url.slice(mark + 1) };
      res.on("error", () => undefined); // its reader is gone
      if (closing) res.setHeader("connection", "close");
      const route = path.startsWith(CUTS) ? cut(path.slice(CUTS.length)) : (table.get(path) ?? (path.startsWith(VIDEOS) ? film(path.slice(VIDEOS.length)) : undefined));
      if (!route) return refuse(c, "unknown");
      answer(c, route).catch((err: unknown) => {
        if (err instanceof Gone) return void res.destroy();
        if (!(err instanceof Refused)) log.error(route.name, err);
        if (res.headersSent) return void res.destroy();
        refuse(c, err instanceof Refused ? err.why : "failed");
      });
    },
    close: () => {
      closing = true;
      streams.close();
    },
  };
}

const isObject = (x: unknown): boolean => x !== null && typeof x === "object" && !Array.isArray(x);

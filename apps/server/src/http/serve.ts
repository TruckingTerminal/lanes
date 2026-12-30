import { existsSync, statfsSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo, Socket } from "node:net";
import { join } from "node:path";
import { passedBuilds } from "../admin/verify.js";
import { opensAtOf, pickWorld } from "../admin/world.js";
import { openAccounts } from "../accounts/accounts.js";
import { originOf, originsOf, type Settings } from "../config.js";
import type { Log } from "../log.js";
import { accountsPath, WORLD_FILE, worldDir } from "../store/files.js";
import { sqliteStore } from "../store/sqlite.js";
import { openHost, type Host } from "../world/host.js";
import { HEADERS, openApp, refuse, type App } from "./app.js";
import type { Pages } from "./files.js";

/** The whole server: a world and its accounts, open, behind a port. */

export interface ServeOptions {
  settings: Settings;
  /** The world build it runs (web/src/shared/replica.ts WORLD_BUILD). */
  build: string;
  pages: Pages;
  log: Log;
  now?: () => number;
  /** Takes the time the clock is ahead at this start as time away, however long it is (world/types.ts HostOptions). */
  acceptGap?: boolean;
  /** Makes a backup, outside this program's own thread. It is asked for after each day's cut; one runs at a time. */
  backup?: () => Promise<void>;
  /** The longest a request may take to arrive (ms), and how often the streams' sessions are looked up. */
  requestMs?: number;
  checkMs?: number;
}
export interface Serving {
  port: number;
  /** The address its page is at. */
  origin: string;
  host: Host;
  /** Closes the port, then the world, then the accounts. Everything is written when it settles. */
  stop(): Promise<void>;
}

/** A request has this long to arrive whole (ms), and a connection that nothing goes through is closed after IDLE_MS. */
const REQUEST_MS = 15_000;
const IDLE_MS = 60_000;
const HEADER_MAX = 16 * 1024;
/** What is still being answered when the server stops has this long (ms). */
const LAST_MS = 3_000;

export async function serve(o: ServeOptions): Promise<Serving> {
  const { settings, log, build } = o;
  const world = pickWorld(settings.data, settings.world);
  const dir = worldDir(settings.data, world);
  /** What has been opened, to be closed again when the next thing fails. */
  const undo: (() => unknown)[] = [];
  try {
    const store = sqliteStore(dir); // throws when another program runs this world
    undo.push(() => store.close());
    const info = store.info();
    if (!info) throw new Error(`The world ${world} hasn't been made yet.`);
    const opensAt = opensAtOf(info);
    const accounts = openAccounts(accountsPath(settings.data), { now: o.now });
    undo.push(() => accounts.close());

    // The port before the world: when it is taken, nothing has been played.
    let app: App | null = null;
    const web = webServer((req, res) => (app ? app.handle(req, res) : refuse({ req, res }, "closed")), o.requestMs ?? REQUEST_MS);
    await listen(web, settings.port, settings.host);
    undo.push(() => shut(web, 0));
    const { port } = web.address() as AddressInfo;

    const host = await openHost(store, { now: o.now, build, log, opensAt, accept: passedBuilds(dir, build), acceptGap: o.acceptGap });
    undo.push(() => host.stop());
    const backups = o.backup ? backupsOf(host, o.backup, log) : null;
    const db = join(dir, WORLD_FILE);
    const files = [db, `${db}-wal`, accountsPath(settings.data)];
    const disk = (): { dbBytes: number; freeBytes: number } => {
      const at = statfsSync(settings.data);
      return { dbBytes: files.reduce((sum, f) => sum + (existsSync(f) ? statSync(f).size : 0), 0), freeBytes: at.bavail * at.bsize };
    };
    app = openApp({ host, store, accounts, pages: o.pages, log, world, origins: originsOf(settings, port), secure: settings.secure, disk, videos: settings.videos, now: o.now, checkMs: o.checkMs });
    log.write("listening", { world, build, page: o.pages.build, port });

    const opened = app;
    let stopped: Promise<void> | null = null;
    return {
      port,
      origin: originOf(settings, port),
      host,
      stop: () =>
        (stopped ??= (async () => {
          log.write("stopping");
          opened.close();
          await shut(web, LAST_MS);
          await host.stop();
          await backups?.done();
          accounts.close();
          log.write("stopped");
        })()),
    };
  } catch (err) {
    for (const f of undo.reverse()) await f();
    throw err;
  }
}

/** Asks for a backup after each day's cut. A day that ends while one is being made gets its own when that one is done. */
function backupsOf(host: Host, make: () => Promise<void>, log: Log): { done(): Promise<void> } {
  let running: Promise<void> | null = null;
  let again = false;
  const run = async (): Promise<void> => {
    do {
      again = false;
      const from = performance.now();
      try {
        await make();
        log.write("backup", { ms: Math.round(performance.now() - from) });
      } catch (err) {
        log.error("the backup", err);
      }
    } while (again);
    running = null;
  };
  host.subscribe((m) => {
    if (m.m !== "day" || m.cut === null) return;
    if (running) again = true;
    else running = run();
  });
  return {
    done: async () => {
      again = false;
      await running;
    },
  };
}

function webServer(handle: (req: IncomingMessage, res: ServerResponse) => void, requestMs: number): Server {
  const web = createServer({ maxHeaderSize: HEADER_MAX, requestTimeout: requestMs, headersTimeout: requestMs, connectionsCheckingInterval: Math.min(1_000, requestMs) });
  web.timeout = IDLE_MS;
  /** The last answer begun on each connection. */
  const answers = new WeakMap<Socket, ServerResponse>();
  const take = (req: IncomingMessage, res: ServerResponse): void => {
    answers.set(req.socket, res);
    handle(req, res);
  };
  web.on("request", take);
  web.on("checkExpectation", take);
  // What isn't HTTP, has too long a head, or comes too slowly: one short answer, if none was begun, and the end.
  web.on("clientError", (err: NodeJS.ErrnoException, raw) => {
    const socket = raw as Socket;
    const begun = answers.get(socket);
    if (!socket.writable || (begun?.headersSent && !begun.writableFinished)) return void socket.destroy();
    const [status, word] = err.code === "ERR_HTTP_REQUEST_TIMEOUT" ? ["408 Request Timeout", "shape"] : err.code === "HPE_HEADER_OVERFLOW" ? ["431 Request Header Fields Too Large", "too-large"] : ["400 Bad Request", "shape"];
    const body = JSON.stringify({ error: word });
    const head = Object.entries({ ...HEADERS, "content-type": "application/json; charset=utf-8", "content-length": String(body.length), connection: "close" });
    socket.end(`HTTP/1.1 ${status}\r\n${head.map(([k, v]) => `${k}: ${v}\r\n`).join("")}\r\n${body}`, () => socket.destroy());
  });
  return web;
}

const listen = (web: Server, port: number, host: string): Promise<void> =>
  new Promise((done, no) => {
    web.once("error", (err: NodeJS.ErrnoException) => no(err.code === "EADDRINUSE" ? new Error(`Port ${port} is in use already. Set LANES_PORT to another one.`) : err));
    web.listen(port, host, done);
  });

/** Closes the port: nothing new comes in, and what is being answered has `ms` to end. */
async function shut(web: Server, ms: number): Promise<void> {
  const closed = new Promise<void>((done) => web.close(() => done()));
  const late = setTimeout(() => web.closeAllConnections(), ms);
  await closed;
  clearTimeout(late);
}

import { connect } from "node:net";
import { join } from "node:path";
import { openAccounts } from "../src/accounts/accounts.js";
import type { Accounts } from "../src/accounts/types.js";
import { newWorld, type StoredInfo } from "../src/admin/world.js";
import { readSettings } from "../src/config.js";
import { openPages } from "../src/http/files.js";
import { serve, type ServeOptions, type Serving } from "../src/http/serve.js";
import { openLog } from "../src/log.js";
import { accountsPath, makeDir } from "../src/store/files.js";
import type { ServerMsg } from "../../web/src/shared/wire.js";
import { fakeClock, tempDir, type FakeClock } from "./kit.js";

/** What the tests of the server's web side share: a whole server on a free local port, its requests, and a reader of its stream. */

export const BUILD = "b1";
export const START = Date.UTC(2030, 0, 2, 3, 4, 5);

const undo: (() => unknown)[] = [];
/** Takes down what the test put up, the last first. */
export async function takeDown(): Promise<void> {
  for (const f of undo.splice(0).reverse()) await f();
}
export const later = (f: () => unknown): void => void undo.push(f);
export const folder = (): string => {
  const t = tempDir();
  later(t.remove);
  return t.dir;
};

export type Said = { event: string; [k: string]: unknown };
export interface Site {
  s: Serving;
  base: string;
  data: string;
  info: StoredInfo;
  clock: FakeClock;
  /** The accounts as a command in another program has them. */
  accounts: Accounts;
  said: Said[];
}
export interface SiteOptions extends Partial<Omit<ServeOptions, "settings">> {
  data?: string;
  /** The world's opening. */
  day?: number;
  hour?: number;
  env?: Record<string, string>;
  clock?: FakeClock;
  /** false: the data folder has its world already. */
  make?: boolean;
}

/** A server with a world that opened at `day` and `hour`, just now, caught up. */
export async function site(o: SiteOptions = {}): Promise<Site> {
  const { day = 0, hour = 0, env = {}, make = true, ...over } = o;
  const data = o.data ?? join(folder(), "data");
  const clock = o.clock ?? fakeClock(START);
  makeDir(data);
  const info = make ? newWorld({ data, name: "beta-1", day, hour, now: clock.now }) : (undefined as unknown as StoredInfo);
  const said: Said[] = [];
  const settings = readSettings({ LANES_DATA: data, LANES_PORT: "0", ...env });
  const s = await serve({ settings, build: BUILD, pages: openPages(join(data, "no page")), log: openLog({ echo: (l) => void said.push(JSON.parse(l) as Said) }), now: clock.now, ...over });
  later(() => s.stop());
  await s.host.ready();
  const accounts = openAccounts(accountsPath(data), { now: clock.now });
  later(() => accounts.close());
  return { s, base: `http://127.0.0.1:${s.port}`, data, info, clock, accounts, said };
}

export interface Ask {
  cookie?: string | null;
  method?: string;
  headers?: Record<string, string>;
  /** What it says it comes from; null for nothing. The server's own address by default. */
  origin?: string | null;
}
/** A POST of JSON (or of the text as it is), or a GET when there is no body. */
export function ask(x: Site, path: string, body?: unknown, o: Ask = {}): Promise<Response> {
  const headers: Record<string, string> = { ...(o.cookie ? { cookie: o.cookie } : {}) };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (body !== undefined && o.origin !== null) headers.origin = o.origin ?? x.s.origin;
  return fetch(x.base + path, { method: o.method ?? (body === undefined ? "GET" : "POST"), headers: { ...headers, ...o.headers }, ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }) });
}
export const cookieOf = (r: Response): string => r.headers.get("set-cookie")?.split(";")[0] ?? "";

/** A new account, signed in: its number, its cookie, and the code and the token it was let in with. */
export async function player(x: Site, label = "Ada"): Promise<{ account: number; cookie: string; code: string; token: string }> {
  const { code } = x.accounts.invite({ label });
  const r = await ask(x, "/api/signin", { code });
  if (r.status !== 200) throw new Error(`the sign-in was answered ${r.status}`);
  const cookie = cookieOf(r);
  return { account: x.accounts.list().at(-1)!.account, cookie, code, token: cookie.split("=")[1]! };
}

export interface Event {
  id: string | null;
  m: ServerMsg;
}
/** A page's stream: the state it begins with, and then every event as it comes. */
export class Reader {
  began: ServerMsg | null = null;
  readonly events: Event[] = [];
  status = 0;
  type = "";
  /** The answer has ended, or broke off. */
  over = false;
  /** The wait it was told for its return (ms), or null. */
  back: number | null = null;
  private readonly stop = new AbortController();
  private wake: (() => void)[] = [];

  static async open(url: string, headers: Record<string, string>): Promise<Reader> {
    const r = new Reader();
    later(() => r.close());
    const got = await fetch(url, { headers, signal: r.stop.signal });
    r.status = got.status;
    r.type = got.headers.get("content-type") ?? "";
    void r.read(got.body!);
    return r;
  }
  close(): void {
    this.stop.abort();
  }
  private say(): void {
    for (const f of this.wake.splice(0)) f();
  }
  private async read(body: ReadableStream<Uint8Array>): Promise<void> {
    const text = new TextDecoder();
    let rest = "";
    try {
      for await (const part of body as unknown as AsyncIterable<Uint8Array>) {
        rest += text.decode(part, { stream: true });
        const all = rest.split("\n\n");
        rest = all.pop()!;
        for (const e of all) {
          const field = (k: string): string | null => e.split("\n").find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2) ?? null;
          if (field("retry") !== null) this.back = Number(field("retry"));
          const data = field("data");
          if (data === null) continue;
          const m = JSON.parse(data) as ServerMsg;
          if (this.began === null && this.events.length === 0 && m.m === "state") this.began = m;
          else this.events.push({ id: field("id"), m });
        }
        this.say();
      }
    } catch {
      /* it broke off */
    }
    this.over = true;
    this.say();
  }
  /** Waits until `ok`, and fails after `ms`. */
  async until(ok: (r: Reader) => boolean, ms = 10_000): Promise<this> {
    const end = performance.now() + ms;
    while (!ok(this)) {
      const left = end - performance.now();
      if (left <= 0) throw new Error(`it didn't come; ${this.events.length} events did, the last ${JSON.stringify(this.events.at(-1))?.slice(0, 200)}${this.over ? ", and it is over" : ""}`);
      await new Promise<void>((go) => {
        const t = setTimeout(go, left);
        this.wake.push(() => (clearTimeout(t), go()));
      });
    }
    return this;
  }
  get entries(): number[] {
    return this.events.flatMap((e) => (e.m.m === "entry" ? [e.m.e.n] : []));
  }
}
export const stream = (x: Site, cookie: string, after: number | string, lastId?: string): Promise<Reader> =>
  Reader.open(`${x.base}/api/stream?after=${after}`, { cookie, ...(lastId === undefined ? {} : { "last-event-id": lastId }) });

/** Sends bytes as they are, and gives all that comes back until the connection ends. */
export function raw(port: number, text: string, more?: (write: (s: string) => void) => void): Promise<string> {
  return new Promise((done) => {
    const c = connect(port, "127.0.0.1", () => {
      c.write(text);
      more?.((s) => c.writable && c.write(s));
    });
    let got = "";
    c.setEncoding("latin1").on("data", (d: string) => (got += d));
    c.on("error", () => undefined);
    c.on("close", () => done(got));
    later(() => c.destroy());
  });
}
/** 1 to n. */
export const upTo = (n: number, from = 1): number[] => Array.from({ length: n - from + 1 }, (_, i) => from + i);
export const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

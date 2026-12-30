import { request, type ClientRequest, type IncomingMessage } from "node:http";
import type { ActionResult, Company, World } from "@lanes/engine";
import { memoryCuts, type CutStore } from "../../web/src/cuts.js";
import type { LiveAction } from "../../web/src/live.js";
import { httpLink, type HttpLinkOptions, type ServerLink } from "../../web/src/server/link.js";
import { ServerWorld, type Trouble } from "../../web/src/server/world.js";
import type { DayMark, Entry, OrderReply } from "../../web/src/shared/wire.js";
import { cookieOf } from "./web.js";

/**
 * Players' pages without a screen, for the test of the whole server and for the tool that loads it: a browser as far as the
 * page's link needs one (a cookie, its own address on what it sends, a stream that comes back by itself, and a connection a
 * test can take away), and a page, which is the real session over the real link with the page's own loop. It doesn't import
 * the test runner.
 */

/** One stream a browser opened: the entry it said it had, and the first and the last that came. */
export interface Heard {
  after: number;
  /** The answer's status; 0 when no answer came. */
  status: number;
  first: number | null;
  last: number | null;
  /** Entries that didn't follow the one before them. */
  gaps: number;
}
export interface Asked {
  method: string;
  path: string;
}
export interface BrowserOptions {
  /** The wait before a lost stream is opened again (ms). "told": a browser's own, 3 s (Chrome's) until the stream names one. */
  backMs?: number | "told";
  /** Hears each message of the stream before the page does, with the text it came as. */
  onData?: (text: string) => void;
}

const FIRST = /^\{"m":"entry","e":\{[^{}]*?"n":(\d+)/;
/** The number of the entry a stream's message is, or null for a message of another kind. */
export function entryIn(text: string): number | null {
  const quick = FIRST.exec(text);
  if (quick) return Number(quick[1]);
  const m = JSON.parse(text) as { m: string; e?: Entry };
  return m.m === "entry" ? m.e!.n : null;
}

/** An error's code, its cause's before its own; its name when it has none. */
const whyOf = (e: unknown): string => {
  const x = e as { code?: unknown; name?: string; cause?: { code?: unknown } } | null;
  return String(x?.cause?.code ?? (typeof x?.code === "string" ? x.code : x?.name ?? e));
};

export class Browser {
  cookie = "";
  /** What it asked for, the streams apart, and the streams. */
  readonly asked: Asked[] = [];
  readonly streams: Heard[] = [];
  /** What brought no answer: the path, when (ms, this program's clock), and the system's word for why. */
  readonly failed: { path: string; at: number; why: string }[] = [];
  private up = true;
  private readonly open = new Set<ClientRequest>();
  private readonly calls = new Set<AbortController>();

  constructor(
    readonly base: string,
    private readonly o: BrowserOptions = {},
  ) {}

  /** Its connection goes: what is open breaks off, and nothing gets through until `back`. */
  drop(): void {
    this.up = false;
    for (const c of [...this.calls]) c.abort();
    for (const r of [...this.open]) r.destroy();
  }
  back(): void {
    this.up = true;
  }
  get isUp(): boolean {
    return this.up;
  }
  /** How often it asked for an address that starts so. */
  count(path: string): number {
    return this.asked.filter((a) => a.path.startsWith(path)).length;
  }

  readonly fetch: typeof fetch = async (url, init = {}) => {
    const { pathname } = new URL(String(url));
    this.asked.push({ method: init.method ?? "GET", path: pathname });
    if (!this.up) throw new TypeError("the test's: there is no connection");
    const call = new AbortController();
    this.calls.add(call);
    try {
      const headers = { ...(init.headers as Record<string, string>), ...(this.cookie ? { cookie: this.cookie } : {}), ...(init.method === "POST" ? { origin: this.base } : {}) };
      const r = await fetch(url, { ...init, headers, signal: init.signal ? AbortSignal.any([init.signal, call.signal]) : call.signal });
      if (r.headers.has("set-cookie")) this.cookie = r.headers.get("set-cookie")!.includes("Max-Age=0") ? "" : cookieOf(r);
      // Whole before it is given on, so a connection that goes takes a half-read answer with it.
      const body = await r.arrayBuffer();
      return new Response(r.status === 204 ? null : body, { status: r.status, headers: r.headers });
    } catch (e) {
      this.failed.push({ path: pathname, at: performance.now(), why: whyOf(e) });
      throw e;
    } finally {
      this.calls.delete(call);
    }
  };

  /** The browser's EventSource, as far as the link uses it. */
  get EventSource(): new (url: string) => EventSource {
    const browser = this;
    class Source {
      readyState = 0;
      onopen: (() => void) | null = null;
      onmessage: ((e: { data: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      private lastId = "";
      private backMs = browser.o.backMs === "told" ? 3_000 : (browser.o.backMs ?? 20);
      private req: ClientRequest | null = null;
      private again: NodeJS.Timeout | undefined;
      constructor(readonly url: string) {
        this.again = setTimeout(() => this.connect(), 0);
      }
      close(): void {
        this.readyState = 2;
        clearTimeout(this.again);
        this.req?.destroy();
      }
      /** The connection is lost: it is opened again after a while. */
      private lost(req: ClientRequest): void {
        browser.open.delete(req);
        if (this.readyState === 2 || this.req !== req) return;
        this.req = null;
        this.readyState = 0;
        this.again = setTimeout(() => this.connect(), this.backMs);
        this.onerror?.();
      }
      private connect(): void {
        const url = new URL(this.url);
        const heard: Heard = { after: Number(this.lastId || url.searchParams.get("after")), status: 0, first: null, last: null, gaps: 0 };
        const headers = { accept: "text/event-stream", cookie: browser.cookie, ...(this.lastId ? { "last-event-id": this.lastId } : {}) };
        const req = (this.req = request(url, { headers, agent: false }));
        browser.open.add(req);
        req.on("error", (e) => void browser.failed.push({ path: url.pathname, at: performance.now(), why: whyOf(e) }));
        req.on("close", () => this.lost(req));
        req.on("response", (res) => this.read(req, res, heard));
        if (browser.up) req.end();
        else req.destroy();
      }
      private read(req: ClientRequest, res: IncomingMessage, heard: Heard): void {
        heard.status = res.statusCode ?? 0;
        browser.streams.push(heard);
        res.on("error", () => undefined);
        if (heard.status !== 200) {
          this.readyState = 2;
          browser.open.delete(req);
          req.destroy();
          this.onerror?.();
          return;
        }
        this.readyState = 1;
        this.onopen?.();
        let rest = "";
        res.setEncoding("utf8").on("data", (part: string) => {
          rest += part;
          let end: number;
          while ((end = rest.indexOf("\n\n")) >= 0) {
            const event = rest.slice(0, end);
            rest = rest.slice(end + 2);
            if (this.readyState === 2) return;
            let data: string | null = null;
            for (const line of event.split("\n")) {
              if (line.startsWith("id: ")) this.lastId = line.slice(4);
              else if (line.startsWith("data: ")) data = line.slice(6);
              else if (browser.o.backMs === "told" && /^retry: \d+$/.test(line)) this.backMs = Number(line.slice(7));
            }
            if (data === null) continue;
            const n = entryIn(data);
            if (n !== null) {
              if (n !== (heard.last ?? heard.after) + 1) heard.gaps++;
              heard.first ??= n;
              heard.last = n;
            }
            browser.o.onData?.(data);
            this.onmessage?.({ data });
          }
        });
      }
    }
    return Source as unknown as new (url: string) => EventSource;
  }

  /** The page's own link, over this browser. */
  link(o: HttpLinkOptions = {}): ServerLink {
    return httpLink(this.base, { fetch: this.fetch, EventSource: this.EventSource, ...o });
  }
}

export interface PageOptions {
  /** The browser's own cuts: a new empty store unless given; null for none. */
  cuts?: CutStore | null;
  /** The clock its page runs on between the server's messages. */
  mono?: () => number;
  /** How long the page rests between two turns of its loop (ms). */
  restMs?: number;
  link?: HttpLinkOptions;
}

/** An open page: the session, its loop, and what it was told. */
export class Page {
  /** Each day's end it compared with the server's. */
  readonly days: { mine: DayMark; same: boolean }[] = [];
  /** The answers the page showed its player, by the order's entry; a join that went through is one too. */
  readonly results = new Map<number, ActionResult>();
  readonly troubles: (Trouble | null)[] = [];
  /** Each word that the world was set back: when it was found (false), and with the earlier world on the page (true). */
  readonly backs: boolean[] = [];
  /** How often it made its world, the first time included, and how long that first time took from the ask to the world (ms). */
  rebuilds = 0;
  startMs = 0;
  onHour: ((w: World) => void) | null = null;
  private timer: NodeJS.Timeout | undefined;
  private over = false;

  private constructor(
    readonly browser: Browser,
    readonly world: ServerWorld,
    private readonly restMs: number,
  ) {
    world.onDay = (mine, same) => void this.days.push({ mine, same });
    world.onTrouble = (t) => void this.troubles.push(t);
    world.onSetBack = (up) => void this.backs.push(up);
    world.onOwnResult = (r, res) => void this.results.set(r.s, res);
    world.onHour = (w) => this.onHour?.(w);
  }
  /** Opens the page of whoever its browser is signed in as, and gives it once its world is up. */
  static async open(browser: Browser, o: PageOptions = {}): Promise<Page> {
    const from = performance.now();
    const world = await ServerWorld.open(browser.link(o.link), { cuts: o.cuts === undefined ? memoryCuts() : o.cuts, engine: "a test's page", ...(o.mono ? { mono: o.mono } : {}) });
    const p = new Page(browser, world, o.restMs ?? 4);
    p.rebuilds++;
    await world.rebuild();
    p.startMs = performance.now() - from;
    p.turn();
    return p;
  }

  /** The page's loop (main.tsx): a rebuild when one is due, and else the entries that came. */
  private turn(): void {
    if (this.over) return;
    const { world } = this;
    if (world.needRebuild) {
      this.rebuilds++;
      void world.rebuild().then(() => this.turn());
      return;
    }
    world.advance(8);
    this.timer = setTimeout(() => this.turn(), this.restMs);
  }
  get w(): World {
    return this.world.w;
  }
  get company(): Company | null {
    return this.world.carrier;
  }
  submit(a: LiveAction, as?: "brokerage"): Promise<number> {
    return this.world.submit(a, as ?? "carrier").then((r) => r.s);
  }
  close(): void {
    this.over = true;
    clearTimeout(this.timer);
    this.world.close();
  }
}

/** A player with no page open: orders sent by hand over the link. Gives the server's answer. */
export class Phone {
  private sent = 0;
  private readonly link: ServerLink;
  constructor(
    readonly browser: Browser,
    private readonly name: string,
    o: HttpLinkOptions = {},
  ) {
    this.link = browser.link(o);
  }
  order(a: LiveAction, as?: "brokerage"): Promise<OrderReply> {
    return this.link.order({ cid: `${this.name}-${String(++this.sent).padStart(6, "0")}`, a, ...(as ? { as } : {}) });
  }
}

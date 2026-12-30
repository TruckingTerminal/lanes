import { createHash } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import type { Report } from "../src/live.js";
import { LinkError, unpackCut, type LinkFault, type ServerLink, type SignInAnswer } from "../src/server/link.js";
import { markOf, Replica, WORLD_BUILD, type Applied } from "../src/shared/replica.js";
import { checkOrder, cutName, entryLine, WIRE_V, type CutRef, type DayMark, type Entry, type HostState, type OrderAsk, type OrderReply, type PlayerId, type ServerMsg, type StartReply, type WorldInfo } from "../src/shared/wire.js";
import { fakeClock, play, smallWorld, type FakeClock } from "../../server/test/kit.js";

/**
 * A server in memory for the page's tests: it keeps the list, runs the world and tells the pages, each over a FakeLink that a
 * test can cut, hold up or silence. `serveHttp` puts the same server behind a real port, and NodeEventSource is the browser's
 * EventSource for a page that runs in Node.
 */

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const DAY = 24 * 60;
/** A page whose last entry is further back than this starts again from a cut (game minutes). */
const REACH = 2 * DAY;

/** A world some players have played: its entries, and every day's mark and cut. */
export interface Played {
  info: WorldInfo;
  entries: Entry[];
  cuts: { mark: DayMark; text: string }[];
}
export async function played(hours: number, info: WorldInfo = smallWorld()): Promise<Played> {
  const r = Replica.fresh(info);
  const texts: string[] = [];
  const entries = play(r, {
    hours,
    each: (_e, done) => {
      if (done.k === "hour" && done.day !== null) texts.push(r.cutText());
    },
  });
  return { info, entries, cuts: await Promise.all(texts.map(async (text) => ({ mark: await markOf(text), text }))) };
}

export function packedCut(mark: DayMark, text: string, worldBuild = WORLD_BUILD): { ref: CutRef; gz: Uint8Array<ArrayBuffer> } {
  const gz = new Uint8Array(gzipSync(text));
  const sha = createHash("sha256").update(gz).digest("hex");
  return { ref: { ...mark, sha, bytes: gz.length, url: `/api/cut/${cutName({ day: mark.day, sha })}`, worldBuild }, gz };
}

export class FakeServer {
  state: HostState = "open";
  worldBuild = WORLD_BUILD;
  pageBuild = "page-1";
  readonly clock: FakeClock;
  readonly entries: Entry[] = [];
  readonly days: DayMark[] = [];
  readonly cuts: { ref: CutRef; gz: Uint8Array<ArrayBuffer> }[] = [];
  /** false: a day that ends gets its mark and no cut. */
  makesCuts = true;
  /** The minute the world stood at after each entry. */
  private readonly at: number[] = [];
  private readonly byCid = new Map<string, OrderReply>();
  private readonly subs = new Set<(m: ServerMsg) => void>();

  private constructor(readonly r: Replica) {
    this.clock = fakeClock((r.w.t + 30) * (r.info.msPerGameHour / 60), r.info.msPerGameHour);
  }
  /** A server that has a played world, half an hour past its last step. */
  static async of(p: Played): Promise<FakeServer> {
    const last = p.cuts.at(-1);
    const s = new FakeServer(last ? await Replica.fromCut(p.info, last.mark, last.text) : Replica.fresh(p.info));
    let t = 0;
    for (const e of p.entries) {
      if (e.k === "hour") t = e.t;
      s.entries.push(copy(e));
      s.at.push(t);
      if (e.n > s.r.n) s.r.apply(e);
    }
    for (const c of p.cuts) {
      s.days.push(c.mark);
      s.cuts.push(packedCut(c.mark, c.text));
    }
    s.clock.set((s.r.w.t + 30) * (p.info.msPerGameHour / 60));
    return s;
  }

  get head(): number {
    return this.entries.length;
  }
  subscribe(fn: (m: ServerMsg) => void): () => void {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  }
  tell(m: ServerMsg): void {
    for (const fn of [...this.subs]) fn(copy(m));
  }
  tick(): void {
    this.tell({ m: "tick", n: this.head, nowMs: this.clock.now() });
  }
  /** A stream's first message. */
  stands(): ServerMsg {
    return { m: "state", state: this.state, n: this.head };
  }
  setState(state: HostState): void {
    this.state = state;
    this.tell({ m: "state", state });
  }

  private add(e: Entry): Applied {
    const done = this.r.apply(e);
    this.entries.push(copy(e));
    this.at.push(this.r.w.t);
    this.tell({ m: "entry", e });
    return done;
  }
  /** The clock and the world move on by whole hours; a day that ends gets its mark and its cut. */
  async hours(k: number): Promise<void> {
    for (let i = 0; i < k; i++) {
      this.clock.addHours(1);
      const done = this.add({ n: this.head + 1, k: "hour", t: this.r.w.t + 60 });
      if (done.k !== "hour" || done.day === null) continue;
      const text = this.r.cutText();
      const mark = await markOf(text);
      const cut = this.makesCuts ? packedCut(mark, text) : null;
      this.days.push(mark);
      if (cut) this.cuts.push(cut);
      this.tell({ m: "day", d: mark, cut: cut?.ref ?? null });
    }
  }
  /** The hour steps until the next game day ends. */
  toMidnight(): Promise<void> {
    return this.hours((DAY - (this.r.w.t % DAY)) / 60);
  }
  /** The server's clock is moved: game minutes pass at the same rate from another start. */
  moveClock(epochMs: number): void {
    this.add({ n: this.head + 1, k: "clock", epochMs });
  }

  order(p: PlayerId, raw: unknown): OrderReply {
    const got = checkOrder(raw);
    if (!got.ok) return { ok: false, code: "shape", reason: got.reason };
    const { cid, a, as } = got.ask;
    const before = this.byCid.get(`${p} ${cid}`);
    if (before) return before;
    if (this.state !== "open") return { ok: false, code: "closed", reason: "The world takes no orders right now." };
    const has = this.r.companies.has(p);
    if (a.type === "join" && has) return { ok: false, code: "one-company", reason: "You already have a company." };
    if (a.type !== "join" && !has) return { ok: false, code: "no-company", reason: "You don't have a company yet." };
    const n = this.head + 1;
    const at = Math.floor(this.clock.now() / (this.r.info.msPerGameHour / 60));
    const done = this.add({ n, k: "order", at, p, ...(as ? { as } : {}), a });
    const reply: OrderReply = done.k === "order" && done.ok ? { ok: true, n, at } : { ok: false, code: "engine", reason: (done as { reason?: string }).reason ?? "", n, at };
    this.byCid.set(`${p} ${cid}`, reply);
    return reply;
  }
  start(p: PlayerId): StartReply {
    return copy({
      v: WIRE_V,
      info: this.r.info,
      worldBuild: this.worldBuild,
      pageBuild: this.pageBuild,
      me: { player: p },
      nowMs: this.clock.now(),
      head: this.head,
      cut: this.cuts.at(-1)?.ref ?? null,
      days: this.days.slice(-8),
      state: this.state,
    });
  }
  /** The entries after `n`, or "too-far". */
  after(n: number): Entry[] | "too-far" {
    if (n > this.head) return "too-far"; // the list was put back
    const t = n > 0 ? this.at[n - 1]! : 0;
    // From the first entry is never too far while there is no cut to start from.
    if (this.cuts.length && this.r.w.t - t > REACH) return "too-far";
    return this.entries.slice(n).map(copy);
  }
}

/** One page's link to a FakeServer. */
export class FakeLink implements ServerLink {
  readonly asked: OrderAsk[] = [];
  readonly reports: Report[] = [];
  readonly differed: { day: number; mine: DayMark; engine: string }[] = [];
  starts = 0;
  /** The days of the cuts it was asked for, and where each stream began. */
  readonly cutDays: number[] = [];
  readonly streams: number[] = [];
  /** What the next requests meet: nothing, or this fault. */
  fault: LinkFault | null = null;
  /** "held": an order's answer waits for `answer()`. "lost": the server takes the order, and its answer never comes. "late": it takes the order, and stops before it can answer. */
  answers: "now" | "held" | "lost" | "late" = "now";
  /** While true the stream's messages wait for `letGo()`. */
  hold = false;
  /** Changes a message on its way, or drops it (null). */
  change: ((m: ServerMsg) => ServerMsg | null) | null = null;

  private readonly waiting: (() => void)[] = [];
  private readonly held: ServerMsg[] = [];
  private live: { on: (m: ServerMsg) => void; down: (d: boolean) => void; last: number; off: (() => void) | null } | null = null;

  constructor(
    public server: FakeServer,
    readonly player: PlayerId,
  ) {}

  /** The stream is there and open. */
  get isOpen(): boolean {
    return this.live?.off != null;
  }

  private async meet(): Promise<void> {
    await null;
    if (this.fault) throw new LinkError(this.fault, `the test's: ${this.fault}`);
  }
  signIn(): Promise<SignInAnswer> {
    return Promise.resolve({ ok: true });
  }
  async me(): Promise<{ player: PlayerId } | null> {
    await this.meet();
    return { player: this.player };
  }
  signOut(): Promise<void> {
    return this.meet();
  }
  async start(): Promise<StartReply> {
    await this.meet();
    this.starts++;
    return this.server.start(this.player);
  }
  async cut(ref: CutRef): Promise<string> {
    await this.meet();
    this.cutDays.push(ref.day);
    return unpackCut(ref, this.server.cuts.find((c) => c.ref.sha === ref.sha)!.gz);
  }
  async order(ask: OrderAsk): Promise<OrderReply> {
    this.asked.push(copy(ask));
    await this.meet();
    const reply = this.server.order(this.player, ask);
    if (this.answers === "lost") throw new LinkError("offline", "the test's: no answer");
    if (this.answers === "late" && reply.n !== undefined) return { ok: false, code: "closed", reason: "the server stopped before it could answer", n: reply.n };
    if (this.answers === "held") await new Promise<void>((r) => this.waiting.push(r));
    return reply;
  }
  answer(): void {
    for (const go of this.waiting.splice(0)) go();
  }
  async report(r: Report): Promise<void> {
    await this.meet();
    this.reports.push(copy(r));
  }
  async diverged(d: { day: number; mine: DayMark; engine: string }): Promise<void> {
    await this.meet();
    this.differed.push(copy(d));
  }

  open(after: number, on: (m: ServerMsg) => void, down: (isDown: boolean) => void): () => void {
    this.streams.push(after);
    const mine = (this.live = { on, down, last: after, off: null as (() => void) | null });
    this.held.length = 0;
    // As over a network, the first word comes after the call has returned.
    setTimeout(() => this.live === mine && this.connect(), 0);
    return () => {
      mine.off?.();
      mine.off = null;
      if (this.live === mine) this.live = null;
    };
  }
  private connect(): void {
    const s = this.live;
    if (!s) return;
    if (this.fault) return s.down(true);
    const list = this.server.after(s.last);
    s.down(false);
    this.pass(this.server.stands());
    if (this.live !== s) return;
    if (list === "too-far") return this.pass({ m: "restart", why: "away" });
    s.off = this.server.subscribe((m) => this.pass(m));
    for (const e of list) this.pass({ m: "entry", e });
  }
  private pass(m0: ServerMsg): void {
    const m = this.change ? this.change(m0) : m0;
    if (!m) return;
    if (this.hold) return void this.held.push(m);
    if (this.live && m.m === "entry") this.live.last = Math.max(this.live.last, m.e.n);
    this.live?.on(m);
  }
  letGo(): void {
    this.hold = false;
    for (const m of this.held.splice(0)) this.pass(m);
  }
  /** The connection goes, and comes back from the last entry it brought. */
  drop(): void {
    this.fault = "offline";
    this.live?.off?.();
    if (this.live) this.live.off = null;
    this.live?.down(true);
  }
  restore(): void {
    this.fault = null;
    this.connect();
  }
  /** One message to this page alone. */
  send(m: ServerMsg): void {
    this.pass(m);
  }
}

// --- The same server behind a port ----------------------------------------------------------------------------------------

export interface HttpServer {
  base: string;
  /** Every request: its method and address, and the last id a stream named. */
  readonly calls: { method: string; url: string; lastId: string | null; body: string }[];
  /** The orders' answers still to lose on their way back, after the server has taken them. */
  loseAnswers: number;
  /** Set: each request is answered so, in place of the server's answer. */
  refuse: { status: number; body: string } | null;
  /** Closes every stream, as a network does. */
  cutStreams(): void;
  close(): Promise<void>;
}

/** The requests of the page's link over HTTP, for one player, on a free local port. */
export async function serveHttp(s: FakeServer, player: PlayerId): Promise<HttpServer> {
  const open = new Set<ServerResponse>();
  const json = (res: ServerResponse, body: unknown, status = 200): void => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const read = async (req: IncomingMessage): Promise<string> => {
    const parts: Buffer[] = [];
    for await (const p of req) parts.push(p as Buffer);
    return Buffer.concat(parts).toString("utf8");
  };
  const http = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", "http://local");
      const body = await read(req);
      const lastId = (req.headers["last-event-id"] as string | undefined) ?? null;
      out.calls.push({ method: req.method ?? "", url: req.url ?? "", lastId, body });
      if (out.refuse) {
        res.writeHead(out.refuse.status, { "content-type": "application/json" });
        return void res.end(out.refuse.body);
      }
      if (url.pathname === "/api/me") return json(res, { player });
      if (url.pathname === "/api/start") return json(res, s.start(player));
      if (url.pathname === "/api/signin") return json(res, (JSON.parse(body) as { code: string }).code === "good" ? { ok: true } : { ok: false, why: "used" });
      if (url.pathname.startsWith("/api/cut/")) {
        const c = s.cuts.find((x) => x.ref.url === url.pathname);
        if (!c) return json(res, {}, 404);
        res.writeHead(200, { "content-type": "application/octet-stream" });
        return void res.end(c.gz);
      }
      if (url.pathname === "/api/order") {
        const reply = s.order(player, JSON.parse(body));
        if (out.loseAnswers > 0) {
          out.loseAnswers--;
          return void res.destroy();
        }
        return json(res, reply);
      }
      if (url.pathname === "/api/stream") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
        const send = (m: ServerMsg): void => void res.write(`${m.m === "entry" ? `id: ${m.e.n}\n` : ""}data: ${JSON.stringify(m)}\n\n`);
        const list = s.after(Number(lastId ?? url.searchParams.get("after")));
        res.write(": here\n\n");
        send(s.stands());
        if (list === "too-far") return void send({ m: "restart", why: "away" });
        for (const e of list) send({ m: "entry", e: JSON.parse(entryLine(e)) as Entry });
        const off = s.subscribe(send);
        open.add(res);
        return void res.on("close", () => {
          off();
          open.delete(res);
        });
      }
      return json(res, {});
    })();
  });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  const out: HttpServer = {
    base: `http://127.0.0.1:${(http.address() as AddressInfo).port}`,
    calls: [],
    loseAnswers: 0,
    refuse: null,
    cutStreams: () => {
      for (const r of [...open]) r.destroy();
    },
    close: () => {
      out.cutStreams();
      http.closeAllConnections();
      return new Promise((r) => http.close(() => r()));
    },
  };
  return out;
}

/** As much of the browser's EventSource as the link uses, over fetch: messages with their ids, and its own way back. */
export class NodeEventSource {
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  private lastId = "";
  private readonly stop = new AbortController();
  constructor(readonly url: string) {
    void this.run();
  }
  close(): void {
    this.readyState = 2;
    this.stop.abort();
  }
  private async run(): Promise<void> {
    while (this.readyState !== 2) {
      this.readyState = 0;
      try {
        const r = await fetch(this.url, { signal: this.stop.signal, headers: { accept: "text/event-stream", ...(this.lastId ? { "last-event-id": this.lastId } : {}) } });
        if (r.status !== 200 || !r.headers.get("content-type")?.startsWith("text/event-stream")) {
          this.readyState = 2;
          this.onerror?.();
          return;
        }
        this.readyState = 1;
        this.onopen?.();
        await this.read(r.body!);
      } catch {
        /* the connection went, or was closed */
      }
      if (this.stop.signal.aborted) return;
      this.readyState = 0;
      this.onerror?.();
      await new Promise((done) => setTimeout(done, 20));
    }
  }
  private async read(body: ReadableStream<Uint8Array>): Promise<void> {
    const text = new TextDecoder();
    let rest = "";
    for await (const part of body as unknown as AsyncIterable<Uint8Array>) {
      rest += text.decode(part, { stream: true });
      const events = rest.split("\n\n");
      rest = events.pop()!;
      for (const e of events) {
        const data: string[] = [];
        for (const line of e.split("\n")) {
          if (line.startsWith("id: ")) this.lastId = line.slice(4);
          else if (line.startsWith("data: ")) data.push(line.slice(6));
        }
        if (data.length && !this.stop.signal.aborted) this.onmessage?.({ data: data.join("\n") });
      }
    }
  }
}

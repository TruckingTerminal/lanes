import { CANT_SEND } from "../copy-server.js";
import type { Report } from "../live.js";
import type { CutRef, DayMark, OrderAsk, OrderReply, PlayerId, RefusalCode, ServerMsg, StartReply } from "../shared/wire.js";

/**
 * The page's link to the shared world's server: every request the page makes, and the stream of what the server sends. It is
 * the only page file that knows there is a network. world.ts ServerWorld works on the interface, so its tests bring their own.
 */

/** `rate`: too many tries in the last minute, from this player's address. `offline`: no answer came. */
export type SignInAnswer = { ok: true } | { ok: false; why: "unknown" | "used" | "expired" | "suspended" | "rate" | "offline" };
const REFUSALS = ["unknown", "used", "expired", "suspended", "rate"] as const;

/** What the stream brings: the server's messages, and the link's own word that the account is suspended, its last one. */
export type LinkMsg = ServerMsg | { m: "restart"; why: "suspended" };

export interface ServerLink {
  /** Spends an invite's code. */
  signIn(code: string): Promise<SignInAnswer>;
  /** The player who is signed in, or null for nobody. */
  me(): Promise<{ player: PlayerId } | null>;
  signOut(): Promise<void>;
  start(): Promise<StartReply>;
  /** A cut's text: its packed bytes checked against the reference, then unpacked. */
  cut(ref: CutRef): Promise<string>;
  /**
   * The stream, from the entry after `after`: `on` hears each message in the order it was sent, and `down` whether the
   * stream is lost, when that changes (false once it is there at first). It comes back by itself, from the last entry it
   * brought, until the server says to start again (a restart message is the last one) or the caller ends it with what this
   * returns.
   */
  open(after: number, on: (m: LinkMsg) => void, down: (isDown: boolean) => void): () => void;
  /**
   * Sends an order, again with the same id when no answer comes, and settles with the server's answer. Rejects when nothing
   * that came says whether the server has the order.
   */
  order(ask: OrderAsk): Promise<OrderReply>;
  report(r: Report): Promise<void>;
  /** Tells the server that this page's world has another day mark than the server's. `engine`: the browser it runs in. */
  diverged(d: { day: number; mine: DayMark; engine: string }): Promise<void>;
}

/**
 * Why a call came to nothing: the server couldn't be reached or didn't answer as itself; nobody is signed in; the account may
 * not play; or a cut's bytes aren't the ones its reference names.
 */
export type LinkFault = "offline" | "signed-out" | "suspended" | "damaged";
export class LinkError extends Error {
  constructor(
    readonly why: LinkFault,
    message: string,
  ) {
    super(message);
    this.name = "LinkError";
  }
}

/** The stream is taken for lost, and opened again, after this long without a message: three of the server's ticks. */
const SILENCE_MS = 45_000;

/** What httpLink uses in place of the browser's own: tests, and a page that runs outside a browser. */
export interface HttpLinkOptions {
  fetch?: typeof fetch;
  EventSource?: new (url: string) => EventSource;
  /** How long one request may take (ms); of a cut, how long its next bytes may take. */
  requestMs?: number;
  /** The waits between the tries of an order (ms): one more try than there are waits. */
  orderWaitsMs?: readonly number[];
  /** The waits before a refused stream is opened again (ms); the last one repeats. */
  streamWaitsMs?: readonly number[];
  silenceMs?: number;
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The link over HTTP. `base` is the server's address, or empty for the one the page came from. */
export function httpLink(base = "", o: HttpLinkOptions = {}): ServerLink {
  const requestMs = o.requestMs ?? 10_000;
  const orderWaits = o.orderWaitsMs ?? [500, 1500, 4000];
  const streamWaits = o.streamWaitsMs ?? [1000, 2000, 5000, 15_000];
  const silenceMs = o.silenceMs ?? SILENCE_MS;

  /** One request. Rejects only with a LinkError, "offline", when no answer came. `signal`: what ends it, in place of the time one may take. */
  async function ask(path: string, body?: unknown, signal = AbortSignal.timeout(requestMs)): Promise<Response> {
    const init: RequestInit = { credentials: "same-origin", signal };
    if (body === undefined) init.headers = { accept: "application/json" };
    else {
      init.method = "POST";
      init.headers = { accept: "application/json", "content-type": "application/json" };
      init.body = JSON.stringify(body);
    }
    try {
      return await (o.fetch ?? fetch)(base + path, init);
    } catch {
      throw new LinkError("offline", "the server didn't answer");
    }
  }
  /** An answer's body as JSON, or undefined. (Nothing of a parse error is passed on.) */
  async function json(r: Response): Promise<unknown> {
    try {
      return (await r.json()) as unknown;
    } catch {
      return undefined;
    }
  }
  /** Why an answer isn't the one asked for. `body`: what was read of it already. */
  async function refused(r: Response, body?: unknown): Promise<LinkError> {
    if (r.status === 401) return new LinkError("signed-out", "nobody is signed in");
    const b = r.status === 403 ? (body ?? (await json(r))) : null;
    if ((b as { error?: unknown } | null | undefined)?.error === "suspended") return new LinkError("suspended", "the account is suspended");
    return new LinkError("offline", `the server answered ${r.status}`);
  }
  /** A POST whose answer has nothing in it to read. */
  async function tell(path: string, body: unknown): Promise<void> {
    const r = await ask(path, body);
    if (!r.ok) throw await refused(r);
  }

  /** A cut's packed bytes, for as long as more of them keep coming. */
  async function download(ref: CutRef): Promise<Uint8Array<ArrayBuffer>> {
    const quit = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const waitOn = (): void => {
      clearTimeout(timer);
      timer = setTimeout(() => quit.abort(), requestMs);
    };
    waitOn();
    try {
      const r = await ask(ref.url, undefined, quit.signal);
      if (!r.ok) throw await refused(r);
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let bytes = 0;
      const body = r.body?.getReader();
      while (body) {
        const part = await body.read().catch(() => {
          throw new LinkError("offline", "the cut stopped partway");
        });
        if (part.done) break;
        waitOn();
        parts.push(part.value);
        bytes += part.value.length;
        if (bytes > ref.bytes) {
          quit.abort();
          throw new LinkError("damaged", `day ${ref.day}'s cut is longer than it should be`);
        }
      }
      return new Uint8Array(await new Blob(parts).arrayBuffer());
    } finally {
      clearTimeout(timer);
    }
  }

  async function me(): Promise<{ player: PlayerId } | null> {
    const r = await ask("/api/me");
    if (r.status === 401) return null;
    if (!r.ok) throw await refused(r);
    const b = await json(r);
    if (b === null) return null;
    const player = (b as { player?: unknown } | undefined)?.player;
    if (typeof player !== "string") throw new LinkError("offline", "the answer doesn't read as a player");
    return { player };
  }

  function open(after: number, on: (m: LinkMsg) => void, down: (isDown: boolean) => void): () => void {
    const Source = o.EventSource ?? EventSource;
    let last = after;
    let es: EventSource | null = null;
    let ended = false;
    let isDown: boolean | null = null;
    let tries = 0;
    let heardAt = Date.now();
    let again: ReturnType<typeof setTimeout> | undefined;

    const say = (d: boolean): void => {
      if (ended || d === isDown) return;
      isDown = d;
      down(d);
    };
    const stop = (): void => {
      ended = true;
      clearTimeout(again);
      clearInterval(watch);
      es?.close();
      es = null;
    };
    const connect = (): void => {
      es?.close();
      heardAt = Date.now();
      const mine = (es = new Source(`${base}/api/stream?after=${last}`));
      mine.onopen = () => {
        if (mine !== es) return;
        heardAt = Date.now();
        say(false);
      };
      mine.onmessage = (ev: MessageEvent) => {
        if (mine !== es) return;
        heardAt = Date.now();
        tries = 0;
        let m: ServerMsg;
        try {
          m = JSON.parse(String(ev.data)) as ServerMsg;
        } catch {
          console.error("[link] the server sent a message that doesn't read");
          return;
        }
        say(false);
        if (m.m === "entry" && m.e.n > last) last = m.e.n;
        if (m.m === "restart") stop();
        on(m);
      };
      mine.onerror = () => {
        if (mine !== es) return;
        say(true);
        // The browser opens it again itself unless the server refused it, and then doesn't say why.
        if (mine.readyState === 2) void refusedStream(mine);
      };
    };
    const refusedStream = async (mine: EventSource): Promise<void> => {
      let over: "signed-out" | "suspended" | null = null;
      try {
        if ((await me()) === null) over = "signed-out";
      } catch (e) {
        // Otherwise the server isn't there: it is tried again below.
        if (e instanceof LinkError && e.why === "suspended") over = "suspended";
      }
      if (ended || mine !== es) return;
      if (over) {
        stop();
        on({ m: "restart", why: over });
        return;
      }
      // Up to half as long again, so the pages a restart cut off don't all come back at once.
      const ms = streamWaits[Math.min(tries++, streamWaits.length - 1)]! * (1 + Math.random() / 2);
      again = setTimeout(connect, ms);
    };
    // A connection can be gone with no word of it: a device that slept, a network that changed.
    const watch = setInterval(() => {
      if (es && es.readyState !== 2 && Date.now() - heardAt > silenceMs) {
        say(true);
        connect();
      }
    }, silenceMs / 9);
    connect();
    return stop;
  }

  /** The answer in what one try of an order brought, or null when that is none of the server's. */
  function orderReply(status: number, b: unknown): OrderReply | null {
    if (isOrderReply(b)) return b;
    if (status === 401) return { ok: false, code: "signed-out", reason: CANT_SEND["signed-out"] };
    if (status === 403 && (b as { error?: unknown } | null | undefined)?.error === "suspended") return { ok: false, code: "suspended", reason: CANT_SEND.suspended };
    if (status === 413) return { ok: false, code: "shape", reason: CANT_SEND.tooLong };
    return null;
  }
  async function order(ask1: OrderAsk): Promise<OrderReply> {
    for (let i = 0; ; i++) {
      let why: LinkError;
      try {
        const r = await ask("/api/order", ask1);
        const b = await json(r);
        const reply = orderReply(r.status, b);
        if (reply) {
          // A refusal the server gives before it looks for the order says nothing of an earlier try, which may have brought it.
          const { code } = reply as { code?: RefusalCode };
          if (i === 0 || reply.n !== undefined || !(code === "closed" || code === "signed-out" || code === "suspended")) return reply;
          why = new LinkError(code === "closed" ? "offline" : code, "the server doesn't say whether it has the order");
          i = orderWaits.length;
        } else why = await refused(r, b);
      } catch (e) {
        if (!(e instanceof LinkError)) throw e;
        why = e;
      }
      if (i >= orderWaits.length) throw why;
      await wait(orderWaits[i]!);
    }
  }

  return {
    me,
    open,
    order,
    signIn: async (code) => {
      try {
        const b = (await json(await ask("/api/signin", { code }))) as SignInAnswer | undefined;
        if (b?.ok === true) return { ok: true };
        if (b?.ok === false && (REFUSALS as readonly string[]).includes(b.why)) return { ok: false, why: b.why };
      } catch {
        /* said below */
      }
      return { ok: false, why: "offline" };
    },
    signOut: () => tell("/api/signout", {}),
    start: async () => {
      const r = await ask("/api/start");
      if (!r.ok) throw await refused(r);
      const b = (await json(r)) as Partial<StartReply> | null | undefined;
      if (!b || typeof b !== "object" || typeof b.v !== "number" || !b.info || typeof b.me?.player !== "string" || typeof b.head !== "number" || typeof b.nowMs !== "number" || !Array.isArray(b.days))
        throw new LinkError("offline", "the answer doesn't read as a start");
      return b as StartReply;
    },
    cut: async (ref) => {
      if (!/^\/api\/cut\/[\w-]+$/.test(ref.url)) throw new LinkError("damaged", "the cut's address isn't one of the server's");
      return unpackCut(ref, await download(ref));
    },
    report: (r) => tell("/api/report", r),
    diverged: (d) => tell("/api/diverged", d),
  };
}

/** A packed cut's text. Throws LinkError "damaged" for bytes the reference doesn't name. */
export async function unpackCut(ref: Pick<CutRef, "day" | "sha" | "bytes">, gz: Uint8Array<ArrayBuffer>): Promise<string> {
  const sha = Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", gz)), (b) => b.toString(16).padStart(2, "0")).join("");
  if (gz.length !== ref.bytes || sha !== ref.sha) throw new LinkError("damaged", `day ${ref.day}'s cut didn't come whole`);
  return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

function isOrderReply(x: unknown): x is OrderReply {
  if (!x || typeof x !== "object") return false;
  const r = x as { ok?: unknown; n?: unknown; at?: unknown; code?: unknown; reason?: unknown };
  if (r.ok === true) return typeof r.n === "number" && typeof r.at === "number";
  return r.ok === false && typeof r.code === "string" && typeof r.reason === "string";
}

import type { ServerResponse } from "node:http";
import type { Entry, ServerMsg } from "../../../web/src/shared/wire.js";
import type { Accounts } from "../accounts/types.js";
import type { Log } from "../log.js";
import type { WorldHost } from "../world/types.js";

/**
 * The streams: what the server sends the pages as it happens, as server-sent events. An event's data is one ServerMsg, and an
 * entry's event has the entry's number as its id, which the browser names when it comes back. A stream first gets the world's
 * state, then the entries it lacks, from the list, and then hears the host; each entry goes out once, right after the one
 * before it.
 */

/** The streams one account may have open: one more closes the oldest. */
export const STREAMS_EACH = 3;
/** A reader with more than this waiting for it (bytes) is cut off, and so is one that is still catching up when this many messages wait. */
export const WAITING_MAX = 1 << 20;
const QUEUE_MAX = 10_000;
/** How often each stream's session is looked up: it may have ended, and its account may be suspended, by another program. */
export const CHECK_MS = 5_000;
/**
 * How long a browser waits before it opens a lost stream again (ms): each stream is told a wait of its own between these two,
 * as it opens, so the browsers' returns after a stop are spread over that time.
 */
export const BACK_MS = [1_000, 4_000] as const;
/** The entries read from the list at once. */
const BATCH = 500;

export interface Streams {
  /** Answers a request with a stream that begins with the entry after `after`. */
  open(res: ServerResponse, who: { account: number; token: string }, after: number, headers: Record<string, string>): void;
  /** Ends the streams of one session that has signed out. */
  signedOut(token: string): void;
  count(): number;
  /** Ends every stream. */
  close(): void;
}

interface Stream {
  account: number;
  token: string;
  res: ServerResponse;
  /** The last entry it was sent. */
  sent: number;
  /** false while it is sent what it lacks from the list; what the host says meanwhile waits in the queue. */
  live: boolean;
  queue: ServerMsg[];
  over: boolean;
  off: () => void;
  /** Goes on with a catch-up that waits for the reader. */
  wake: (() => void) | null;
}

export function openStreams(o: { host: WorldHost; accounts: Pick<Accounts, "sessions">; log: Log; checkMs?: number }): Streams {
  const { host, accounts, log } = o;
  /** The oldest first. */
  let all: Stream[] = [];
  /** An entry goes to every stream: its text is made once. */
  const texts = new WeakMap<Entry, string>();
  const textOf = (m: ServerMsg): string => {
    if (m.m !== "entry") return `data: ${JSON.stringify(m)}\n\n`;
    let text = texts.get(m.e);
    if (text === undefined) texts.set(m.e, (text = `id: ${m.e.n}\ndata: ${JSON.stringify(m)}\n\n`));
    return text;
  };

  const drop = (s: Stream): void => {
    if (s.over) return;
    s.over = true;
    s.off();
    s.queue = [];
    s.wake?.();
    all = all.filter((x) => x !== s);
  };
  /** Its last word, when it has one, and the end of the answer. */
  const end = (s: Stream, why?: Extract<ServerMsg, { m: "restart" }>["why"]): void => {
    if (s.over) return;
    drop(s);
    s.res.end(why === undefined ? undefined : textOf({ m: "restart", why }));
  };
  /** Cuts off a reader that doesn't keep up. It comes back by itself, from the last entry it got. */
  const cut = (s: Stream): void => {
    if (s.over) return;
    drop(s);
    s.res.destroy();
    log.write("slow-reader", { account: s.account });
  };

  /** One message to a stream that is up to date. */
  const pass = (s: Stream, m: ServerMsg): void => {
    if (m.m === "entry") {
      if (m.e.n <= s.sent) return; // it has it
      if (m.e.n > s.sent + 1) {
        s.live = false;
        s.queue.push(m);
        void catchUp(s);
        return;
      }
      s.sent = m.e.n;
    }
    s.res.write(textOf(m));
    if (s.res.writableLength > WAITING_MAX) cut(s);
  };
  const hear = (s: Stream, m: ServerMsg): void => {
    if (s.over) return;
    if (s.live) return pass(s, m);
    if (m.m === "tick") return; // it is being sent entries, which say as much
    s.queue.push(m);
    if (s.queue.length > QUEUE_MAX) cut(s);
  };

  /** Sends a stream the entries it lacks, as fast as it reads them, and has it hear the host from there. */
  const catchUp = async (s: Stream): Promise<void> => {
    try {
      for (;;) {
        const got = await host.after(s.sent, BATCH);
        if (s.over) return;
        if (got === "too-far") return end(s, "away");
        for (const e of got) {
          s.sent = e.n;
          if (!s.res.write(textOf({ m: "entry", e }))) await new Promise<void>((go) => (s.wake = go));
          s.wake = null;
          if (s.over) return;
        }
        s.queue = s.queue.filter((m) => m.m !== "entry" || m.e.n > s.sent);
        if (got.length === 0) break;
      }
      const waiting = s.queue;
      s.queue = [];
      s.live = true;
      // The list has nothing past the last one sent. One that waits and doesn't follow it was taken back, and comes again.
      for (const m of waiting) if (m.m !== "entry" || m.e.n === s.sent + 1) hear(s, m);
    } catch (err) {
      if (s.over) return;
      log.error("a stream", err);
      drop(s);
      s.res.destroy();
    }
  };

  const check = (): void => {
    const asked = all;
    try {
      accounts.sessions(asked.map((s) => s.token)).forEach((now, i) => {
        // A suspended player isn't signed out. The stream ends without a word, and the next request says why.
        if (now?.status !== "active") end(asked[i]!, now === null ? "signed-out" : undefined);
      });
    } catch (err) {
      log.error("looking up the streams' sessions", err);
    }
  };
  const checks = setInterval(check, o.checkMs ?? CHECK_MS);
  checks.unref();

  return {
    open: (res, { account, token }, after, headers) => {
      const own = all.filter((s) => s.account === account);
      for (const s of own.slice(0, Math.max(0, own.length + 1 - STREAMS_EACH))) end(s, "elsewhere");
      const s: Stream = { account, token, res, sent: after, live: false, queue: [], over: false, off: () => undefined, wake: null };
      all.push(s);
      res.on("close", () => drop(s));
      res.on("drain", () => s.wake?.());
      res.writeHead(200, { ...headers, "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" });
      const back = BACK_MS[0] + Math.floor(Math.random() * (BACK_MS[1] - BACK_MS[0]));
      res.write(`: here\nretry: ${back}\n\n`); // the page knows at once that the stream is there
      res.write(textOf(host.stands())); // any change after this one is heard
      s.off = host.subscribe((m) => hear(s, m));
      void catchUp(s);
    },
    signedOut: (token) => {
      for (const s of all.filter((x) => x.token === token)) end(s, "signed-out");
    },
    count: () => all.length,
    close: () => {
      clearInterval(checks);
      for (const s of all) end(s);
    },
  };
}

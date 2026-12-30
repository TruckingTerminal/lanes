import "../src/boot.js";
import { fork, spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { availableParallelism, cpus, tmpdir, totalmem } from "node:os";
import { dirname, join } from "node:path";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { Load, World } from "@lanes/engine";
import type { LiveAction } from "../../web/src/live.js";
import type { LinkMsg } from "../../web/src/server/link.js";
import type { Replica } from "../../web/src/shared/replica.js";
import type { HostState } from "../../web/src/shared/wire.js";
import type { StoredInfo } from "../src/admin/world.js";

/**
 * Loads a whole server, and prints what it did: a table, and all of it as one line of JSON.
 *
 *     npx tsx apps/server/tools/load.ts --companies 10
 *
 * The server runs in a program of its own, on a free local port, with a new world and its accounts on disk. Every company has
 * a player with a light page: a stream, the page's own link, and orders, but no world. Beside them `--pages` full pages, each
 * in a program of its own, run the world and compare its hash with the server's at every day's end; the first of them reads
 * the players' orders off its world (kit.ts scriptedOrder). The companies join over the first game day, which isn't counted;
 * then `--days` days are. At the end each page starts afresh, the server is stopped and started again, and every page comes back.
 *
 *     --companies 10     how many
 *     --orders 20        orders of each in a game day
 *     --days 3           game days that are counted
 *     --hour-ms 2000     what a game hour takes here; in the game it is 900000
 *     --bunch            a third of the orders are sent in the last four game minutes before a board round, which then take a
 *                        real minute, as they do in the game
 *     --pages 4          full pages, from 1 up
 *     --open 0           the hours a world is old when the first player joins
 *     --clients 250      light pages in one program
 *     --away 0           how long the server is gone at the restart (ms), beside what its stop and its start take
 *     --no-backup        without the backup that follows each day's cut
 *     --data <folder>    where the world is put, in a new folder there; the system's own place for such files by default
 *     --keep             leaves it there
 *
 * The times of orders are the senders' own. A faster clock asks more of the server than the game does: the same orders and
 * steps come in less time. Run it with nothing else running.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const WORLD = "load";
const DAY = 1_440;
/** The minutes of the day whose step runs a board round. (The first page looks: a round at another minute ends the run.) */
const ROUNDS = [360, 1_080];
/** A real minute, in game minutes at the game's own pace. */
const BEFORE = 4;
const REAL_HOUR_MS = 900_000;
/** An entry's arrival is noted at no more pages than this. */
const HEARERS = 50;

const realNow = (): number => performance.timeOrigin + performance.now();
/** What a browser asked for in vain since the real time `from`. */
const failedSince = (b: { failed: { path: string; at: number; why: string }[] }, from: number): Way["failed"] =>
  b.failed.map((f) => ({ ...f, at: performance.timeOrigin + f.at - from })).filter((f) => f.at >= 0);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The server's clock: it stood at `world` at the real time `real`, and runs `rate` times as fast: 1, but for the hold before the first hour and the rush before a round. */
interface Clock {
  world: number;
  real: number;
  rate: number;
}
const read = (c: Clock, ms = realNow()): number => c.world + (ms - c.real) * c.rate;

interface Ask {
  /** Which player, and how long after this message (ms); "round": in the minute before the next round, when that comes. */
  i: number;
  wait: number | "round";
  a: LiveAction;
  as?: "brokerage";
}
/** One order: when it was sent and answered (real ms), its minute, what came of it, and its arrivals at other pages (ms after it was sent). */
interface Took {
  from: number;
  to: number;
  at: number;
  code: string;
  others: number[];
}
/** One page's way back from the server's stop: real ms after it began to watch, null for what hasn't come. */
interface Way {
  /** Its player's number, and whether it is a full page. */
  i: number;
  full: boolean;
  /**
   * It noticed that its stream was gone; its stream was there again; its question where the world stands was answered; and it
   * was back as a page is: the stream up, the world open by the stream's word, and every entry there up to where that stands.
   */
  lost: number | null;
  there: number | null;
  told: number | null;
  back: number | null;
  /** What brought no answer meanwhile: when, the path and why. */
  failed: { at: number; path: string; why: string }[];
}
interface PageDays {
  day: number;
  same: boolean;
}

/** What the programs say to each other. */
type ToServer = { m: "go" } | { m: "clear" } | { m: "stop" };
type FromServer =
  | { m: "up"; port: number; listenMs: number }
  /** The world is open: how long after the start, and the longest the thread was held by then (ms). */
  | { m: "open"; ms: number; held: number }
  | { m: "hour"; t: number }
  | { m: "round-soon"; ms: number }
  | { m: "stopped"; clock: Clock; stopMs: number; figures: ServerFigures };
type ToClients = { m: "asks"; asks: Ask[] } | { m: "round-soon"; ms: number } | { m: "quiet" } | { m: "watch" } | { m: "ways" } | { m: "report" };
type FromClients = { m: "ready" } | { m: "idle" } | { m: "back" } | { m: "ways"; ways: Way[] } | { m: "report"; took: Took[]; lost: number };
type ToPage = { m: "afresh" } | { m: "watch" } | { m: "ways" } | { m: "report" };
type FromPage =
  | { m: "ready"; startMs: number }
  | { m: "asks"; asks: Ask[] }
  | { m: "wrong"; why: string }
  | { m: "afresh"; startMs: number }
  | { m: "back" }
  | { m: "ways"; ways: Way[] }
  | { m: "report"; days: PageDays[]; rebuilds: number; memory: number };

interface ServerFigures {
  /** Each hour step: its minute, what it took (ms), and when it ended (real ms). A day's end has its cut in it. */
  steps: { t: number; ms: number; end: number }[];
  /** Steps whose time wasn't seen, because another came right after. */
  unseen: number;
  cuts: { day: number; ms: number; bytes: number; chars: number }[];
  /** How long the thread was held: the longest, and the 99th in 100 looks (ms). */
  block: { max: number; p99: number };
  /** Memory (bytes): what the program held at most, and at the end; and what of it was live or not yet collected. */
  memory: { peak: number; end: number; heap: number };
  /** Lines of its log, by their event; and the first errors. */
  said: Record<string, number>;
  errors: string[];
  backupMs: number[];
  head: number;
}

// --- The server's program ---------------------------------------------------------------------------------------------------

async function server(o: { data: string; port: number; epochMs: number; hourMs: number; clock: Clock; bunch: boolean; backup: boolean; held: boolean }): Promise<void> {
  const { serve } = await import("../src/http/serve.js");
  const { openPages } = await import("../src/http/files.js");
  const { openLog } = await import("../src/log.js");
  const { readSettings } = await import("../src/config.js");
  const { WORLD_BUILD } = await import("../../web/src/shared/replica.js");
  const say = (m: FromServer): void => void process.send!(m);
  const from = realNow();
  let clock = o.clock;
  const now = (): number => read(clock);
  const pace = (rate: number): void => void (clock = { world: now(), real: realNow(), rate });

  const f: ServerFigures = { steps: [], unseen: 0, cuts: [], block: { max: 0, p99: 0 }, memory: { peak: 0, end: 0, heap: 0 }, said: {}, errors: [], backupMs: [], head: 0 };
  const log = openLog({
    dir: join(o.data, "logs"),
    echo: (line) => {
      const l = JSON.parse(line) as { event: string; where?: string; message?: string; bytes?: number; chars?: number; ms?: number };
      f.said[l.event] = (f.said[l.event] ?? 0) + 1;
      if (l.event === "error" && f.errors.length < 5) f.errors.push(`${l.where}: ${l.message}`);
      if (l.event === "cut") cut = { bytes: l.bytes!, chars: l.chars! };
      if (l.event === "backup") f.backupMs.push(l.ms!);
    },
  });
  let cut = { bytes: 0, chars: 0 };
  const main = join(HERE, "..", "src", "main.ts");
  const backup = (): Promise<void> =>
    new Promise((done, no) => {
      const child = spawn(process.execPath, [...process.execArgv, main, "--make-backup"], { env: { ...process.env, LANES_DATA: o.data, LANES_WORLD: WORLD }, stdio: "ignore" });
      child.on("error", no);
      child.on("close", (code) => (code === 0 ? done() : no(new Error(`it ended with ${code}`))));
    });
  const looks = monitorEventLoopDelay({ resolution: 5 });
  looks.enable();
  const settings = readSettings({ LANES_DATA: o.data, LANES_PORT: String(o.port), LANES_WORLD: WORLD });
  const s = await serve({ settings, build: WORLD_BUILD, pages: openPages(join(o.data, "no page")), log, now, ...(o.backup ? { backup } : {}) });
  say({ m: "up", port: s.port, listenMs: realNow() - from });

  let waiting: number | null = null;
  let hourAt = 0;
  s.host.subscribe((m) => {
    if (m.m === "entry" && m.e.k === "hour") {
      const { t } = m.e;
      if (waiting !== null) f.unseen++;
      waiting = t;
      hourAt = realNow();
      setImmediate(() => {
        if (waiting !== t) return;
        waiting = null;
        f.steps.push({ t, ms: s.host.status().stepMs ?? 0, end: realNow() });
        say({ m: "hour", t });
      });
    }
    // From the midnight step's end to the day's message: the cut's text, its hash, its packing and its file.
    if (m.m === "day" && m.cut) f.cuts.push({ day: m.d.day, ms: realNow() - hourAt, ...cut });
  });
  const state = await s.host.ready();
  if (state !== "open") throw new Error(`the world is ${state}: ${s.host.status().why}`);
  await sleep(20); // the last hold is seen at the next look
  say({ m: "open", ms: realNow() - from - 20, held: looks.max / 1e6 });
  looks.reset();

  /** The rush: from BEFORE game minutes before a round on, the clock goes as slowly as the game's own. */
  const rush = (BEFORE * o.hourMs) / 60;
  const beats = setInterval(() => {
    if (!o.bunch || clock.rate === 0) return;
    const { minute } = s.host.status();
    const next = minute - (minute % DAY) + (ROUNDS.find((r) => r > minute % DAY) ?? ROUNDS[0]! + DAY);
    const left = (next * o.hourMs) / 60 + o.epochMs - now();
    if (clock.rate === 1 && left <= rush) {
      pace(o.hourMs / REAL_HOUR_MS);
      say({ m: "round-soon", ms: left / clock.rate });
    } else if (clock.rate !== 1 && left > rush) pace(1);
  }, 5);
  const memory = setInterval(() => void (f.memory.peak = Math.max(f.memory.peak, process.memoryUsage.rss())), 250);
  if (!o.held) pace(1);

  process.on("message", (m: ToServer) => {
    if (m.m === "go") pace(1);
    if (m.m === "clear") {
      looks.reset();
      f.steps = [];
      f.cuts = [];
      f.unseen = 0;
    }
    if (m.m === "stop") {
      clearInterval(beats);
      clearInterval(memory);
      looks.disable();
      const { heapUsed, rss } = process.memoryUsage();
      f.block = { max: looks.max / 1e6, p99: looks.percentile(99) / 1e6 };
      f.memory = { peak: Math.max(f.memory.peak, rss), end: rss, heap: heapUsed };
      f.head = s.host.status().head;
      const at = realNow();
      void s.stop().then(() => {
        process.send!({ m: "stopped", clock, stopMs: realNow() - at, figures: f } satisfies FromServer, () => process.exit(0));
      });
    }
  });
}

// --- The light pages' program -----------------------------------------------------------------------------------------------

async function clients(o: { base: string; first: number; tokens: string[] }): Promise<void> {
  const { Browser, entryIn, Phone } = await import("../test/pages.js");
  const say = (m: FromClients): void => void process.send!(m);
  /** The last entries' arrivals: page and time. */
  const came = new Map<number, [number, number][]>();
  const step = Math.max(1, Math.floor(o.tokens.length / HEARERS));
  let head = 0;
  let took: (Took & { n: number; by: number })[] = [];
  let lost = 0;
  let going = 0;
  let quiet = false;
  let watch: { from: number; ways: Way[] } | null = null;

  const all = o.tokens.map((token, k) => {
    const heard = { last: 0, head: 0, state: null as HostState | null };
    const browser = new Browser(o.base, {
      backMs: "told",
      onData: (text) => {
        const n = entryIn(text);
        if (n === null) return;
        heard.last = n;
        if (n > head) {
          head = n;
          came.delete(n - 20_000);
        }
        if (k % step) return;
        const at = came.get(n);
        if (at) at.push([k, realNow()]);
        else came.set(n, [[k, realNow()]]);
      },
    });
    browser.cookie = `lanes=${token}`;
    return { browser, heard, link: browser.link(), phone: new Phone(browser, `load-${o.first + k}`), late: [] as (() => void)[] };
  });
  const open = async (c: (typeof all)[number], k: number): Promise<void> => {
    const s = await c.link.start();
    c.heard.last = s.head;
    await new Promise<void>((there) => {
      let was = false;
      const settle = (): void => {
        const w = watch?.ways[k];
        if (!w || w.there === null || w.back !== null || c.heard.state !== "open" || c.heard.last < c.heard.head) return;
        w.back = realNow() - watch!.from;
        if (watch!.ways.every((x) => x.back !== null)) say({ m: "back" });
      };
      const hear = (m: LinkMsg): void => {
        if (m.m === "state") [c.heard.state, c.heard.head] = [m.state, m.n ?? c.heard.head];
        if (m.m === "restart") watch?.ways[k]!.failed.push({ at: realNow() - watch.from, path: "the stream", why: `told to start again: ${m.why}` });
        settle();
      };
      c.link.open(s.head, hear, (isDown) => {
        const w = watch?.ways[k];
        const at = (): number => realNow() - watch!.from;
        if (isDown) {
          if (w) w.lost ??= at();
          c.heard.state = null;
          return void (was = true);
        }
        there();
        if (w && was) w.there ??= at();
        // A page that is back asks once where the world stands, and does without when no answer comes: the stream says it, too.
        if (was) void c.link.start().then(() => void (w && (w.told ??= at())), () => undefined);
        was = false;
      });
    });
  };
  for (let k = 0; k < all.length; k += 20) await Promise.all(all.slice(k, k + 20).map((c, j) => open(c, k + j)));

  const order = async (c: (typeof all)[number], by: number, a: LiveAction, as?: "brokerage"): Promise<void> => {
    if (quiet) return;
    going++;
    const from = realNow();
    try {
      const r = await c.phone.order(a, as);
      took.push({ from, to: realNow(), at: r.at ?? -1, n: r.n ?? 0, by, code: r.ok ? "ok" : r.code, others: [] });
    } catch {
      lost++;
    }
    if (--going === 0 && quiet) say({ m: "idle" });
  };
  process.on("message", (m: ToClients) => {
    if (m.m === "asks") {
      for (const { i, wait, a, as } of m.asks) {
        const c = all[i - o.first];
        if (!c) continue;
        if (wait === "round") c.late.push(() => void order(c, i - o.first, a, as));
        else setTimeout(() => void order(c, i - o.first, a, as), wait);
      }
    }
    if (m.m === "round-soon") {
      const late = all.flatMap((c) => c.late.splice(0));
      late.forEach((go, k) => setTimeout(go, (m.ms * (k * 7_919 % late.length)) / late.length));
    }
    if (m.m === "quiet") {
      quiet = true;
      if (going === 0) say({ m: "idle" });
    }
    if (m.m === "watch") watch = { from: realNow(), ways: all.map((_, k) => ({ i: o.first + k, full: false, lost: null, there: null, told: null, back: null, failed: [] })) };
    if (m.m === "ways") say({ m: "ways", ways: watch!.ways.map((w, k) => ({ ...w, failed: [...w.failed, ...failedSince(all[k]!.browser, watch!.from)] })) });
    if (m.m === "report") {
      const out = took.map(({ n, by, ...t }) => ({ ...t, others: n ? (came.get(n) ?? []).filter(([k]) => k !== by).map(([, at]) => at - t.from) : [] }));
      took = [];
      say({ m: "report", took: out, lost });
    }
  });
  say({ m: "ready" });
}

// --- A full page's program --------------------------------------------------------------------------------------------------

async function page(o: { base: string; i: number; token: string; scout: boolean; players: string[]; orders: number; hourMs: number; bunch: boolean; opensAt: number; until: number }): Promise<void> {
  const { Browser, Page } = await import("../test/pages.js");
  const { chance, openLoads, scriptedOrder } = await import("../test/kit.js");
  const { hubOpen } = await import("@lanes/engine");
  const say = (m: FromPage): void => void process.send!(m);
  const browser = (): InstanceType<typeof Browser> => {
    const b = new Browser(o.base, { backMs: "told" });
    b.cookie = `lanes=${o.token}`;
    return b;
  };

  /** The orders of the hour that begins, read off this page's world. */
  const plan = (w: World): Ask[] => {
    const asks: Ask[] = [];
    const [day, hour] = [Math.floor(w.t / DAY), (w.t / 60) % 24];
    const board: Map<number, Load[]> = openLoads(w);
    const starters = w.net.starterIdx.filter((h) => hubOpen(w, h)).map((h) => w.net.hubs[h]!.id);
    const mine = new Map(w.companies.map((c) => [c.strategy, c]));
    const since = (w.t - o.opensAt) / 60;
    // Two rounds a day: each has half of a third.
    const late = o.bunch && ROUNDS.includes(hour * 60 + 60);
    o.players.forEach((p, i) => {
      const c = mine.get(`player:${p}`);
      if (!c) {
        if (since === Math.floor((i * 20) / o.players.length)) asks.push({ i, wait: Math.random() * o.hourMs, a: { type: "join", name: `Company ${i + 1}`, hub: starters[i % starters.length]!, look: i % 2 ? "f" : "m" } });
        return;
      }
      const reader = { w, carrier: () => c } as unknown as Replica;
      const add = (j: number, wait: Ask["wait"]): void => {
        // What the script has past 0.94 is refused by design.
        const { a, as } = scriptedOrder(reader, p, i, chance(p, day, j, "what") * 0.94, board);
        asks.push({ i, wait, a, ...(as ? { as } : {}) });
      };
      for (let j = 0; j < o.orders; j++) {
        if (o.bunch && j % 3 === 0) {
          if (late && (j % 2 === 0) === (hour * 60 + 60 === ROUNDS[0])) add(j, "round");
        } else if (Math.floor(chance(p, day, j) * 24) === hour) add(j, chance(p, day, j, "when") * o.hourMs);
      }
    });
    return asks;
  };

  const it = await Page.open(browser(), { mono: () => performance.now() });
  if (o.scout) {
    let round = it.w.round;
    const turn = (w: World): void => {
      if (w.round !== round && !ROUNDS.includes(w.t % DAY)) say({ m: "wrong", why: `a board round at minute ${w.t % DAY} of the day` });
      round = w.round;
      if (!it.world.replaying && w.t < o.until) say({ m: "asks", asks: plan(w) });
    };
    it.onHour = turn;
    setTimeout(() => turn(it.w), 200);
  }
  let way: Way | null = null;
  let since = 0;
  process.on("message", (m: ToPage) => {
    if (m.m === "afresh")
      void Page.open(browser(), { cuts: null }).then((p) => {
        p.close();
        say({ m: "afresh", startMs: p.startMs });
      }, (e: Error) => say({ m: "wrong", why: e.message }));
    if (m.m === "watch") {
      const from = realNow();
      way = { i: o.i, full: true, lost: null, there: null, told: null, back: null, failed: [] };
      const mine = way;
      since = from;
      const went = setInterval(() => {
        if (it.world.trouble !== "offline") return;
        mine.lost = realNow() - from;
        clearInterval(went);
        const back = setInterval(() => {
          if (it.world.trouble !== "offline") mine.there ??= realNow() - from;
          if (!it.world.writer || it.world.trouble !== null) return;
          clearInterval(back);
          mine.back = realNow() - from;
          say({ m: "back" });
        }, 5);
      }, 5);
    }
    if (m.m === "ways") say({ m: "ways", ways: [{ ...way!, failed: failedSince(it.browser, since) }] });
    if (m.m === "report") say({ m: "report", days: it.days.map((d) => ({ day: d.mine.day, same: d.same })), rebuilds: it.rebuilds, memory: process.memoryUsage.rss() });
  });
  say({ m: "ready", startMs: it.startMs });
}

// --- The run ----------------------------------------------------------------------------------------------------------------

/** A child program: its messages in order, each waited for by its kind. */
class Child<In extends { m: string }, Out extends { m: string }> {
  private readonly got: Out[] = [];
  private wake: (() => void)[] = [];
  private over = false;
  readonly child: ChildProcess;
  constructor(role: string, o: unknown, private readonly also?: (m: Out) => boolean) {
    this.child = fork(process.argv[1]!, ["--role", role, "--with", JSON.stringify(o)], { execArgv: process.execArgv });
    children.add(this.child);
    this.child.on("message", (m) => {
      if (this.also?.(m as Out)) return;
      this.got.push(m as Out);
      for (const f of this.wake.splice(0)) f();
    });
    this.child.on("exit", (code) => {
      children.delete(this.child);
      this.over = true;
      if (code) failed(new Error(`the program "${role}" ended with ${code}`));
      for (const f of this.wake.splice(0)) f();
    });
  }
  say(m: In): void {
    if (!this.over) this.child.send(m);
  }
  async next<K extends Out["m"]>(kind: K, ms = 120_000): Promise<Extract<Out, { m: K }>> {
    const end = realNow() + ms;
    for (;;) {
      const i = this.got.findIndex((m) => m.m === kind);
      if (i >= 0) return this.got.splice(i, 1)[0] as Extract<Out, { m: K }>;
      if (this.over || realNow() > end) throw new Error(`"${kind}" didn't come`);
      await new Promise<void>((r) => {
        const t = setTimeout(r, end - realNow() + 1);
        this.wake.push(() => (clearTimeout(t), r()));
      });
    }
  }
}
const children = new Set<ChildProcess>();
let failed: (e: Error) => void = () => undefined;

/** What is said of a list of times. */
interface Spread {
  middle: number;
  p95: number;
  p99: number;
  longest: number;
  count: number;
}
function spread(xs: number[]): Spread | null {
  if (!xs.length) return null;
  const s = Float64Array.from(xs).sort();
  const at = (q: number): number => round(s[Math.min(s.length - 1, Math.floor(q * s.length))]!);
  return { middle: at(0.5), p95: at(0.95), p99: at(0.99), longest: round(s[s.length - 1]!), count: s.length };
}
/** How the pages came back, the light ones and the full ones apart: how many by when, in ms after the stop at `stop`, and what got no answer. */
function backOf(ways: Way[], stop: number): Record<"light" | "full", unknown> {
  const of = (full: boolean): unknown => {
    const own = ways.filter((w) => w.full === full);
    const all = (k: "there" | "told" | "back"): number[] => own.flatMap((w) => (w[k] === null ? [] : [w[k] - stop]));
    const failed: Record<string, number> = {};
    for (const { path, why } of own.flatMap((w) => w.failed)) failed[`${path} ${why}`] = (failed[`${path} ${why}`] ?? 0) + 1;
    const never = own.filter((w) => w.back === null).map((w) => w.i);
    return {
      pages: own.length,
      by: Object.fromEntries([5, 10, 30, 60, 120].map((s) => [`${s}s`, all("back").filter((ms) => ms <= s * 1_000).length])),
      never: never.length,
      ...(never.length ? { neverOf: never.slice(0, 20) } : {}),
      streamMs: spread(all("there")),
      ...(full ? {} : { startMs: spread(all("told")) }),
      backMs: spread(all("back")),
      failed,
    };
  };
  return { light: of(false), full: of(true) };
}
const round = (x: number, k = 2): number => Math.round(x * 10 ** k) / 10 ** k;
const mb = (x: number): number => round(x / 1024 / 1024);

async function main(): Promise<void> {
  const { values: v } = parseArgs({
    options: {
      companies: { type: "string", default: "10" },
      orders: { type: "string", default: "20" },
      days: { type: "string", default: "3" },
      "hour-ms": { type: "string", default: "2000" },
      pages: { type: "string", default: "4" },
      open: { type: "string", default: "0" },
      clients: { type: "string", default: "250" },
      away: { type: "string", default: "0" },
      bunch: { type: "boolean", default: false },
      "no-backup": { type: "boolean", default: false },
      data: { type: "string" },
      keep: { type: "boolean", default: false },
    },
  });
  const whole = (name: "companies" | "orders" | "days" | "hour-ms" | "pages" | "open" | "clients" | "away", least: number): number => {
    const x = Number(v[name]);
    if (!Number.isInteger(x) || x < least) throw new Error(`--${name} takes a whole number from ${least}`);
    return x;
  };
  const [companies, orders, days, hourMs, pages, open, each, away] = [whole("companies", 1), whole("orders", 1), whole("days", 1), whole("hour-ms", 100), whole("pages", 1), whole("open", 0), whole("clients", 1), whole("away", 0)];
  if (pages > companies) throw new Error("--pages takes no more than there are companies: a page is a player's second one");
  // The server takes 60 orders of a player in a real minute, and the script's come unevenly.
  if (orders * 60_000 > 30 * 24 * hourMs) throw new Error(`${orders} orders a game day at ${hourMs} ms an hour come to more in a minute than the server takes of one player: slow the clock with --hour-ms`);
  const { openAccounts } = await import("../src/accounts/accounts.js");
  const { accountsPath, makeDir, worldDir } = await import("../src/store/files.js");
  const { sqliteStore } = await import("../src/store/sqlite.js");
  const { smallWorld } = await import("../test/kit.js");

  if (v.data) makeDir(v.data);
  const data = mkdtempSync(join(v.data ?? tmpdir(), "lanes-load-"));
  let done = false;
  try {
    // The world, open for `open` hours, and an account signed in for each company.
    const start = Date.now();
    const epochMs = start - open * hourMs;
    const store = sqliteStore(worldDir(data, WORLD));
    const info: StoredInfo = { ...smallWorld({ world: WORLD, seed: 4_242, epochMs, msPerGameHour: hourMs }), opensAt: open * 60 };
    store.create(info);
    for (let n = 0; n < open; n += 1_000) store.appendAll(Array.from({ length: Math.min(1_000, open - n) }, (_, i) => ({ n: n + i + 1, k: "hour" as const, t: (n + i + 1) * 60 })));
    store.close();
    const accounts = openAccounts(accountsPath(data));
    const people = Array.from({ length: companies }, (_, i) => {
      const got = accounts.redeem(accounts.invite({ label: `Player ${i + 1}` }).code);
      if ("refused" in got) throw new Error(got.refused);
      return { token: got.token, player: accounts.playerIn(WORLD, got.caller.account) };
    });
    accounts.close();
    console.error(`${companies} companies, ${orders} orders each a game day, ${days} days after the first, a game hour in ${hourMs} ms${v.bunch ? ", a third of the orders before a round" : ""}`);

    const fail = new Promise<never>((_, no) => (failed = no));
    fail.catch(() => undefined);
    const run = <T>(p: Promise<T>): Promise<T> => Promise.race([p, fail]);

    const opensAt = open * 60;
    const counted = (Math.floor(opensAt / DAY) + 1) * DAY + (opensAt % DAY ? DAY : 0);
    const end = counted + days * DAY;
    const lights: Child<ToClients, FromClients>[] = [];
    let onHour: (t: number) => void = () => undefined;
    const serverAt = (port: number, clock: Clock, held: boolean): Child<ToServer, FromServer> =>
      new Child("server", { data, port, epochMs, hourMs, clock, bunch: v.bunch, backup: !v["no-backup"], held }, (m) => {
        if (m.m === "hour") onHour(m.t);
        if (m.m === "round-soon") for (const l of lights) l.say(m);
        return m.m === "hour" || m.m === "round-soon";
      });
    let srv = serverAt(0, { world: start, real: realNow(), rate: 0 }, true);
    const { port } = await run(srv.next("up"));
    await run(srv.next("open"));
    const base = `http://127.0.0.1:${port}`;
    for (let k = 0; k < companies; k += each) lights.push(new Child("clients", { base, first: k, tokens: people.slice(k, k + each).map((p) => p.token) }));
    await run(Promise.all(lights.map((l) => l.next("ready"))));
    const wrong: string[] = [];
    const full = Array.from({ length: pages }, (_, i) => new Child<ToPage, FromPage>("page", { base, i, token: people[i]!.token, scout: i === 0, players: i === 0 ? people.map((p) => p.player) : [], orders, hourMs, bunch: v.bunch, opensAt, until: end }, (m) => {
      if (m.m === "asks") for (const [k, l] of lights.entries()) l.say({ m: "asks", asks: m.asks.filter((a) => Math.floor(a.i / each) === k) });
      if (m.m === "wrong") wrong.push(m.why);
      return m.m === "asks" || m.m === "wrong";
    }));
    const emptyStarts = (await run(Promise.all(full.map((p) => p.next("ready"))))).map((r) => r.startMs);

    // The day in which they join, then the days that count.
    srv.say({ m: "go" });
    const longest = ((end - opensAt) / 60) * hourMs * 3 + (v.bunch ? (days + 1) * 200_000 : 0) + 60_000;
    await run(new Promise<void>((ok, no) => {
      const late = setTimeout(() => no(new Error("the world didn't get through its days")), longest);
      onHour = (t) => {
        if (t === counted) srv.say({ m: "clear" });
        if (t % DAY === 0) console.error(`day ${t / DAY} of ${end / DAY}`);
        if (t >= end) (clearTimeout(late), ok());
      };
    }));
    for (const l of lights) l.say({ m: "quiet" });
    await run(Promise.all(lights.map((l) => l.next("idle"))));
    await sleep(1_000); // the last arrivals, and the pages' comparisons
    for (const l of lights) l.say({ m: "report" });
    const told = await run(Promise.all(lights.map((l) => l.next("report"))));

    // A new page in the world as it is now: three times on each page's program, one after another.
    const starts: number[] = [];
    for (let k = 0; k < 3; k++)
      for (const p of full) {
        p.say({ m: "afresh" });
        starts.push((await run(p.next("afresh"))).startMs);
      }

    // The server goes, and comes back, at once unless it is to stay away; so does every page.
    const watchAt = realNow();
    for (const x of [...lights, ...full]) x.say({ m: "watch" });
    await sleep(200);
    const stopAt = realNow();
    srv.say({ m: "stop" });
    const first = await run(srv.next("stopped"));
    await sleep(away);
    srv = serverAt(port, first.clock, false);
    const up = await run(srv.next("up"));
    const upAt = realNow();
    const opened = await run(srv.next("open"));
    const openAt = realNow();
    const late = await run(Promise.all([...lights.map((l) => l.next("back")), ...full.map((p) => p.next("back"))])).then(() => null, (e: Error) => e);
    const allBack = realNow();
    await sleep(1_000); // the last answers to where the world stands
    for (const x of [...lights, ...full]) x.say({ m: "ways" });
    const ways = (await run(Promise.all([...lights.map((l) => l.next("ways")), ...full.map((p) => p.next("ways"))]))).flatMap((m) => m.ways);
    const back = backOf(ways, stopAt - watchAt);
    if (late) {
      console.error(`after the stop: port up in ${round(upAt - stopAt)} ms, open in ${round(openAt - stopAt)}; the pages back: ${JSON.stringify(back)}`);
      throw late;
    }
    for (const p of full) p.say({ m: "report" });
    const seen = await run(Promise.all(full.map((p) => p.next("report"))));
    srv.say({ m: "stop" });
    const second = await run(srv.next("stopped"));

    const kept = sqliteStore(worldDir(data, WORLD), { readOnly: true });
    const differed = kept.reports(1_000).filter((r) => r.kind === "diverged").length;
    kept.close();

    const f = first.figures;
    // The world ran on with no orders while the new pages were timed.
    f.steps = f.steps.filter((s) => s.t <= end);
    f.cuts = f.cuts.filter((c) => c.day * DAY <= end);
    const took = told.flatMap((m) => m.took);
    const inDays = took.filter((t) => t.at >= counted);
    const ofRound = (t: number): boolean => ROUNDS.includes(t % DAY);
    /** An order meets a round when the round's step ran between its sending and its answer. */
    const rounds = f.steps.filter((s) => ofRound(s.t)).map((s) => [s.end - s.ms, s.end] as const);
    const meets = (t: Took): boolean => rounds.some(([a, b]) => t.from <= b && t.to >= a);
    const codes: Record<string, number> = {};
    for (const t of took) codes[t.code] = (codes[t.code] ?? 0) + 1;
    const result = {
      tool: "load",
      at: new Date().toISOString(),
      machine: `${cpus()[0]?.model ?? "?"}, ${availableParallelism()} cores, ${Math.round(totalmem() / 1024 ** 3)} GB, Node ${process.version}`,
      options: { companies, orders, days, hourMs, bunch: v.bunch, pages, open, away, backup: !v["no-backup"] },
      orders: { sent: took.length, counted: inDays.length, aMinute: round((inDays.length * 60_000) / (inDays.length ? Math.max(...inDays.map((t) => t.to)) - Math.min(...inDays.map((t) => t.from)) : 1), 1), codes, noAnswer: told.reduce((n, m) => n + m.lost, 0) },
      orderToAnswerMs: spread(inDays.map((t) => t.to - t.from)),
      outsideRoundsMs: spread(inDays.filter((t) => !meets(t)).map((t) => t.to - t.from)),
      orderToOtherPagesMs: spread(inDays.flatMap((t) => t.others)),
      hourStepMs: spread(f.steps.filter((s) => s.t % DAY !== 0 && !ofRound(s.t)).map((s) => s.ms)),
      roundStepMs: spread(f.steps.filter((s) => ofRound(s.t)).map((s) => s.ms)),
      dayEndMs: spread(f.steps.filter((s) => s.t % DAY === 0).map((s) => s.ms)),
      stepsUnseen: f.unseen,
      cutMs: spread(f.cuts.map((c) => c.ms)),
      cutMB: { text: mb(Math.max(0, ...f.cuts.map((c) => c.chars))), packed: mb(Math.max(0, ...f.cuts.map((c) => c.bytes))) },
      backupMs: spread(f.backupMs),
      threadHeldMs: { longest: round(f.block.max), p99: round(f.block.p99) },
      memoryMB: { peak: mb(f.memory.peak), end: mb(f.memory.end), heap: mb(f.memory.heap), aPage: mb(Math.max(...seen.map((p) => p.memory))) },
      newPageMs: spread(starts),
      newPageEmptyWorldMs: spread(emptyStarts),
      restart: {
        stopMs: round(first.stopMs),
        listeningMs: round(up.listenMs),
        openMs: round(opened.ms),
        /** From the stop to the last page back; and from the moment the port was there again. */
        allBackMs: round(allBack - stopAt),
        allBackAfterPortMs: round(allBack - upAt),
        allBackAfterOpenMs: round(allBack - openAt),
        pages: ways.length,
        back,
        threadHeldMs: round(opened.held),
      },
      pages: seen.map((p) => ({ days: p.days.length, differed: p.days.filter((d) => !d.same).length, rebuilds: p.rebuilds })),
      differencesReported: differed,
      entries: second.figures.head,
      log: { ...Object.fromEntries(Object.entries(f.said).filter(([k]) => ["error", "slow-step", "slow-reader", "diverged", "refused", "away"].includes(k))), afterRestart: Object.fromEntries(Object.entries(second.figures.said).filter(([k]) => ["error", "slow-step", "slow-reader", "diverged", "away"].includes(k))) },
      errors: [...f.errors, ...second.figures.errors],
      wrong,
    };
    console.log(JSON.stringify(result));
    table(result);
    const bad = result.differencesReported + result.pages.reduce((n, p) => n + p.differed, 0) + result.errors.length + wrong.length;
    if (bad) process.exitCode = 1;
    done = true;
  } finally {
    for (const c of children) c.kill();
    if (v.keep || !done) console.error(`its data: ${data}`);
    else rmSync(data, { recursive: true, force: true });
  }

  function table(r: Record<string, unknown> & { orders: { sent: number; aMinute: number; noAnswer: number }; [k: string]: any }): void {
    const line = (what: string, x: string): void => console.log(`  ${what.padEnd(40)}${x}`);
    const ms = (s: Spread | null): string => (s ? `middle ${s.middle}, 95th ${s.p95}, 99th ${s.p99}, longest ${s.longest} ms (${s.count})` : "none");
    console.log(`${companies} companies, ${orders} orders each a game day, ${days} game days counted, a game hour in ${hourMs} ms`);
    line("orders", `${r.orders.sent} sent, ${r.orders.aMinute} a real minute, ${r.orders.noAnswer} with no answer`);
    line("order to answer", ms(r.orderToAnswerMs));
    line("  away from a round's step", ms(r.outsideRoundsMs));
    line("order to another page's stream", ms(r.orderToOtherPagesMs));
    line("an ordinary hour step", ms(r.hourStepMs));
    line("a round's hour step", ms(r.roundStepMs));
    line("a day's end, step and cut", ms(r.dayEndMs));
    line("  the cut in it", ms(r.cutMs));
    line("  its size", `${r.cutMB.text} MB, packed ${r.cutMB.packed} MB`);
    line("the thread held", `longest ${r.threadHeldMs.longest}, 99th ${r.threadHeldMs.p99} ms`);
    line("the server's memory", `at most ${r.memoryMB.peak} MB; at the end ${r.memoryMB.end}, ${r.memoryMB.heap} in use`);
    line("a new page, from the ask to its world", ms(r.newPageMs));
    line("after a stop and a start", `port in ${r.restart.listeningMs}, open in ${r.restart.openMs} (the thread held ${r.restart.threadHeldMs}), all ${r.restart.pages} pages back ${r.restart.allBackAfterPortMs} ms after the port`);
    line("the full pages", `${r.pages.map((p: PageDays & { days: number; differed: number }) => `${p.days} days, ${p.differed} differed`).join("; ")}`);
    if (r.errors.length || r.wrong.length) line("WRONG", [...r.errors, ...r.wrong].join("; "));
  }
}

const role = process.argv.indexOf("--role");
if (role < 0) await main();
else {
  process.on("disconnect", () => process.exit(1)); // whoever started it is gone
  const o = JSON.parse(process.argv[process.argv.indexOf("--with") + 1]!) as never;
  const what = process.argv[role + 1];
  await (what === "server" ? server(o) : what === "clients" ? clients(o) : page(o));
}

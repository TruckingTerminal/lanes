import { fork } from "node:child_process";
import { registerHooks } from "node:module";
import { availableParallelism, cpus, totalmem } from "node:os";
import { gunzipSync, gzipSync } from "node:zlib";
import { dayHash, markOf, Replica } from "../../web/src/shared/replica.js";
import { PLAYERS, play, smallWorld } from "../test/kit.js";

/**
 * What the shared world costs one thread, with so many players' companies in it:
 *
 *     npx tsx apps/server/tools/measure.ts --companies 300,1000,5000
 *
 * For each size, in a process of its own: a world is opened (`--open` hours with no company), the companies join over a
 * game day, and the players give `--orders` orders each a game day for `--days` more, by the tests' script (kit.ts play).
 * It prints how long an order, an ordinary hour step and a step that ran a board round took, the day's cut (its text, its
 * hash, and packed), a start from that cut, and the most memory the process held. Each step is timed as the server runs it:
 * with the page's records listening. Nothing is sent or written to disk. Run it with nothing else running.
 *
 * The freight a world posts depends on how old it is when the companies come (followTrucks.ts, its opening): with
 * `--open 6` they come in its first days. The line on the world says how many loads were posted and how many trucks wait.
 */

const arg = (name: string, or: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? or : (process.argv[i + 1] ?? "");
};
const count = (name: string, or: number): number => {
  const x = Number(arg(name, String(or)));
  if (!Number.isInteger(x) || x < 1) throw new Error(`--${name} takes a whole number from 1`);
  return x;
};
const sizes = arg("companies", "300").split(",").map(Number);
if (!sizes.length || sizes.some((n) => !Number.isInteger(n) || n < 1)) throw new Error("--companies takes whole numbers from 1, with commas between them");
const days = count("days", 5);
const orders = count("orders", 20);
/** 06:00 of day 45: the hour a world opens at. */
const open = count("open", 1_086);

/** Times in milliseconds, and what is printed of them. */
class Times {
  readonly all: number[] = [];
  add(ms: number): void {
    this.all.push(ms);
  }
  get max(): number {
    return this.all.reduce((a, b) => Math.max(a, b), 0);
  }
  toString(): string {
    const xs = [...this.all].sort((a, b) => a - b);
    if (xs.length < 2) return xs.length ? ms(xs[0]!) : "none";
    const at = (q: number): string => ms(xs[Math.min(xs.length - 1, Math.floor(q * xs.length))]!);
    return `middle ${at(0.5)}, 95 in 100 under ${at(0.95)}, longest ${ms(this.max)} (${xs.length} timed)`;
  }
}
function ms(x: number): string {
  return `${x < 1 ? x.toFixed(3) : x < 100 ? x.toFixed(1) : Math.round(x)} ms`;
}
function mb(x: number): string {
  return `${(x / 1024 / 1024).toFixed(2)} MB`;
}
function say(what: string, x: unknown): void {
  console.log(`  ${what.padEnd(34)}${x}`);
}

async function measure(companies: number): Promise<void> {
  // The page's records reach its pictures, which a bundler turns into addresses: here a picture is an empty one.
  registerHooks({ load: (url, ctx, next) => (url.endsWith(".png") ? { format: "module", source: "export default '';", shortCircuit: true } : next(url, ctx)) });
  const { hearRecords } = await import("../../web/src/hear.js");
  const timed = <T>(to: Times, fn: () => T): T => {
    const t = performance.now();
    const out = fn();
    to.add(performance.now() - t);
    return out;
  };

  console.log(`${companies} companies, ${days} game days of ${orders} orders a player (${cpus()[0]?.model ?? "?"}, ${availableParallelism()} cores, ${Math.round(totalmem() / 1024 ** 3)} GB, Node ${process.version})`);
  const opening = new Times();
  const info = smallWorld();
  const r = timed(opening, () => {
    const r = Replica.fresh(info);
    r.listen(hearRecords);
    for (let h = 1; h <= open; h++) r.apply({ n: r.n + 1, k: "hour", t: h * 60 });
    return r;
  });
  say("a new world, opened", opening);

  const order = new Times();
  const ordinary = new Times();
  const round = new Times();
  const encode = new Times();
  const hash = new Times();
  const pack = new Times();
  const block = new Times();
  let settled = false;
  let accepted = 0;
  const posted = new Set<number>();
  let last = { text: "", gz: new Uint8Array() };
  // The replica's own apply, timed: what the script works out before an order isn't counted.
  const apply = r.apply.bind(r);
  let took = 0;
  r.apply = (e) => {
    const was = r.w.round;
    const t = performance.now();
    const done = apply(e);
    took = performance.now() - t;
    if (settled) (e.k === "order" ? order : r.w.round !== was ? round : ordinary).add(took);
    if (done.k === "order" && done.ok) accepted++;
    if (done.k === "hour" && settled) for (const id of r.w.loads.keys()) posted.add(id);
    return done;
  };
  const players = Array.from({ length: companies }, (_, i) => PLAYERS[i] ?? `pl-more-${String(i).padStart(5, "0")}`);
  /** A day's end: the step just taken, the cut's text and its packing hold the one thread; the hash is worked out beside it. */
  const dayEnd = async (): Promise<void> => {
    const step = took;
    const from = performance.now();
    const text = timed(encode, () => r.cutText());
    const gz = timed(pack, () => new Uint8Array(gzipSync(text)));
    block.add(step + performance.now() - from);
    last = { text, gz };
    const t = performance.now();
    await dayHash(text);
    hash.add(performance.now() - t);
  };
  // Every company in, and to the next midnight.
  const toMidnight = 24 - ((r.w.t / 60) % 24);
  const warm = play(r, { hours: 24 + toMidnight, players, joinOver: 20, perDay: orders });
  settled = true;
  accepted = 0;
  const old = r.w.loads.size;
  let sent = 0;
  for (let d = 0; d < days; d++) {
    for (const e of play(r, { hours: 24, players, joinOver: 1, perDay: orders })) if (e.k === "order") sent++;
    await dayEnd();
  }

  const { w } = r;
  say("the world", `day ${w.t / 1440}, ${r.companies.size} players in, ${w.companies.length} companies, ${w.trucks.length} trucks (${w.trucks.filter((t) => t.status === "idle").length} waiting), ${w.loads.size} loads, ${((posted.size - old) / days).toFixed(0)} posted a day, ${w.companies.reduce((s, c) => s + c.delivered, 0)} delivered`);
  say("orders", `${sent} in ${days} days, ${accepted} of them accepted; ${warm.length} entries before them`);
  say("an order", order);
  say("an ordinary hour step", ordinary);
  say("a step with a board round", round);
  say("the cut's text", encode);
  say("  its size", `${mb(Buffer.byteLength(last.text))}, packed ${mb(last.gz.length)}`);
  say("  packing it", pack);
  say("  its hash", hash);
  say("a day's end: step, text, packing", block);
  const mark = await markOf(last.text);
  const start = new Times();
  const t = performance.now();
  const from = await Replica.fromCut(info, mark, gunzipSync(last.gz).toString("utf8"));
  start.add(performance.now() - t);
  if (from.cutText() !== last.text) throw new Error("the world made from the cut isn't the one that wrote it");
  say("a start from the packed cut", start);
  const { heapUsed, rss } = process.memoryUsage();
  say("memory", `at most ${mb(process.resourceUsage().maxRSS * 1024)}; now ${mb(rss)}, ${mb(heapUsed)} of it live or not yet collected (two worlds)`);
  console.log("");
}

if (sizes.length > 1) {
  // One process a size: the memory it reports is that size's own.
  for (const n of sizes) {
    const code = await new Promise<number | null>((done, fail) => {
      const child = fork(process.argv[1]!, ["--companies", String(n), "--days", String(days), "--orders", String(orders), "--open", String(open)], { execArgv: process.execArgv });
      child.on("error", fail);
      child.on("exit", done);
    });
    if (code !== 0) {
      console.log(`${n} companies: the run ended with code ${code}`);
      process.exitCode = 1;
    }
  }
} else await measure(sizes[0]!);

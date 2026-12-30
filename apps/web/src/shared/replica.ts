import { botState, ruleBotHook } from "@lanes/agents";
import { applyAction, closedHubRefusal, creditCacheState, decodeWorld, encodeWorld, restoreCreditCache, stepHour, type ActionResult, type Company, type GameEvent, type World } from "@lanes/engine";
import { noteActApplied } from "../actsapplied.js";
import { booksAfterHour } from "../books.js";
import { cutExtras, localExtras, restoreCutExtras, RH0, rollHash, sha256, type CutExtras, type LocalExtras } from "../cuts.js";
import { joinCompany, newWorld, RULESET } from "../game.js";
import { entryLine, type DayMark, type Entry, type PlayerId, type WorldInfo } from "./wire.js";

/**
 * The shared world as a fold over its list of entries (wire.ts): the server, every page and the tests run this class, so the
 * same entries give the same world. An entry is applied whole or, when it doesn't follow the last one, not at all. It keeps
 * no list: who feeds it does.
 *
 * A cut is the world at a game day's end as one text: a line that names what it is of, then the engine's encoding
 * (checkpoint.ts encodeWorld) with the bots' state, the month books and the trucks' numbers beside it (cuts.ts). A replica
 * made from a cut goes on as the one that wrote it.
 */

declare const __LANES_WORLD__: string | undefined;
/**
 * The world build: a content hash of the source a replica runs (server-build.mjs worldBuild), set by the build. A cut names
 * the build that wrote it. "dev" outside a build.
 */
export const WORLD_BUILD: string = typeof __LANES_WORLD__ !== "undefined" ? __LANES_WORLD__ : "dev";

/** Game minutes in a game day. */
const DAY = 24 * 60;

/** What an entry did. */
export type Applied =
  /** The engine's own answer. `joined`: the new company's id, when the order was a join that went through. */
  | { k: "order"; ok: boolean; reason?: string; joined?: number }
  /** `day`: set when this step ended a game day. */
  | { k: "hour"; t: number; day: number | null }
  | { k: "clock" };

/** An entry that doesn't follow the last one applied. Nothing was changed. */
export class GapError extends Error {
  constructor(
    /** The number that comes next, and the one that came. */
    readonly want: number,
    readonly got: number,
  ) {
    super(`entry ${got} doesn't follow entry ${want - 1}`);
    this.name = "GapError";
  }
}

/**
 * The engine threw in an hour step, so the world stands partway through that hour. The entry doesn't count as applied, and
 * the replica takes no other: a new one, from a cut or from the start, is the only way on.
 */
export class EngineError extends Error {
  constructor(
    /** The hour step's entry, and the minute the world stood at when it began. */
    readonly n: number,
    readonly t: number,
    cause: unknown,
  ) {
    super(`the world stopped at minute ${t}, in entry ${n}: ${(cause as { message?: string } | null)?.message ?? String(cause)}`, { cause });
    this.name = "EngineError";
  }
}

/** The first line of a cut's text. */
interface CutLine {
  v: 1;
  /** The world: its name, seed and ruleset (worldKey). */
  world: string;
  build: string;
  day: number;
  t: number;
  n: number;
  rh: string;
  /** The clock in force: the world's own, or the last clock entry's. */
  epochMs: number;
  /** The players' companies: player and carrier id, in the order they joined. */
  companies: [PlayerId, number][];
}

const worldKey = (info: WorldInfo): string => JSON.stringify([info.world, info.seed, info.ruleset]);

const isInt = (x: unknown): x is number => typeof x === "number" && Number.isInteger(x) && x >= 0;
const isHash = (x: unknown): x is string => typeof x === "string" && /^[0-9a-f]{64}$/.test(x);

/** A cut's text taken apart: its first line, and the encoding. Throws when it isn't a cut. */
function readCutText(text: string): { line: CutLine; encoding: string } {
  const nl = text.indexOf("\n");
  let line: Partial<CutLine> | null = null;
  try {
    if (nl > 0) line = JSON.parse(text.slice(0, nl)) as Partial<CutLine>;
  } catch {
    /* said below */
  }
  const whole = (x: Partial<CutLine> | null): x is CutLine =>
    x !== null &&
    typeof x === "object" &&
    x.v === 1 &&
    typeof x.world === "string" &&
    typeof x.build === "string" &&
    isInt(x.day) &&
    x.t === x.day * DAY &&
    isInt(x.n) &&
    isHash(x.rh) &&
    typeof x.epochMs === "number" &&
    Array.isArray(x.companies) &&
    x.companies.every((c) => Array.isArray(c) && typeof c[0] === "string" && isInt(c[1]));
  if (!whole(line)) throw new Error("not a cut: its first line doesn't read as one");
  return { line, encoding: text.slice(nl + 1) };
}

const EXTRAS = ',"extras":';

/**
 * The part of a cut that every replica of one list agrees on: the world and the round's credit scores as the engine encodes
 * them, then the bots' state. What else a cut carries (the month books, the trucks' numbers, a page's notes) depends on what
 * was listening and on screen, and is left out. Throws unless the encoding has its extras once, at its end, with the bots'
 * state first in them.
 */
export function worldText(cutText: string): string {
  const { encoding } = readCutText(cutText);
  // Only the encoding's outermost value is an object, its other nodes are arrays, and a quote inside a string is written with
  // a backslash before it: so these characters are a key of the outermost object wherever they stand. The value after them
  // must then be whole, up to the encoding's last brace.
  const at = encoding.indexOf(EXTRAS);
  const bad = (what: string): Error => new Error(`not a world's encoding: ${what}`);
  if (at < 0 || encoding.indexOf(EXTRAS, at + 1) >= 0 || !encoding.endsWith("}")) throw bad("it doesn't have its extras exactly once, at its end");
  let node: unknown;
  try {
    node = JSON.parse(encoding.slice(at + EXTRAS.length, -1));
  } catch {
    throw bad("its extras aren't one whole value");
  }
  // checkpoint.ts: a plain object is ["o", id, [key, value, key, value, …]].
  const fields = Array.isArray(node) && node[0] === "o" && Array.isArray(node[2]) ? (node[2] as unknown[]) : null;
  if (!fields || fields[0] !== "bots" || fields.some((k, i) => i > 0 && i % 2 === 0 && k === "bots")) throw bad("its extras don't begin with the bots' state");
  return `${encoding.slice(0, at)}\n${JSON.stringify(fields[1])}`;
}

/** The world's hash at a day's end, from a cut's text: SHA-256 of worldText, as 64 hex. */
export const dayHash = (cutText: string): Promise<string> => sha256(worldText(cutText));

/** A cut's day mark, read from its own first line, with the hash of its world. */
export async function markOf(cutText: string): Promise<DayMark> {
  const { day, t, n, rh } = readCutText(cutText).line;
  return { day, t, n, hash: await dayHash(cutText), rh };
}

export interface FromCut {
  /** The build this replica runs, which its own cuts name (WORLD_BUILD). */
  build?: string;
  /** Other builds whose cuts it may start from. */
  accept?: readonly string[];
}

type Scores = ReturnType<typeof creditCacheState>;
const copyScores = (s: Scores): Scores => (s ? { ...s, scores: new Map(s.scores), owed: new Map(s.owed) } : null);

export class Replica {
  /** The number of the last entry applied (0 before any). */
  n: number;
  /** The running hash of the entries up to it: cuts.ts rollHash over each one's line. */
  rh: string;
  /** The clock in force: the real time of game minute 0, the world's own until a clock entry moves it. */
  epochMs: number;
  /** Set once the engine threw in an hour step: this replica takes no more entries. */
  broken: EngineError | null = null;

  private readonly joined: Map<PlayerId, number>;
  /** The last entry applied ended a game day: the world stands where a cut is taken. */
  private atDayEnd: boolean;
  private heard: ((w: World, e: GameEvent) => void) | null = null;
  /**
   * The engine keeps each company's credit score for a board round, from its first reading (credit.ts), and a reading by a
   * screen would count as that first one. So the engine's own are held here and put in place while it runs; between entries,
   * and while a listener runs, the world has a copy for whoever reads.
   */
  private own: Scores;
  private shown: Scores;
  private copied: { of: Scores; size: number } = { of: null, size: 0 };

  private constructor(
    readonly info: WorldInfo,
    /** The build its cuts name. */
    readonly build: string,
    readonly w: World,
    at: { n: number; rh: string; epochMs: number; companies: Iterable<[PlayerId, number]>; dayEnd: boolean },
  ) {
    this.n = at.n;
    this.rh = at.rh;
    this.epochMs = at.epochMs;
    this.joined = new Map(at.companies);
    this.atDayEnd = at.dayEnd;
    this.own = creditCacheState(w);
    this.shown = null;
    this.lend();
  }

  /** The world before its first entry. Throws for another ruleset than this build's. */
  static fresh(info: WorldInfo, build: string = WORLD_BUILD): Replica {
    ours(info);
    return new Replica(info, build, newWorld(info.seed), { n: 0, rh: RH0, epochMs: info.epochMs, companies: [], dayEnd: false });
  }

  /**
   * The world as a cut holds it. Throws when the cut is of another world, ruleset or build, isn't the day the mark names, or
   * its world doesn't hash to the mark's hash.
   */
  static async fromCut(info: WorldInfo, mark: DayMark, cutText: string, o: FromCut = {}): Promise<Replica> {
    ours(info);
    const build = o.build ?? WORLD_BUILD;
    const { line, encoding } = readCutText(cutText);
    const no = (why: string): Error => new Error(`the cut of day ${mark.day} can't be used: ${why}`);
    if (line.world !== worldKey(info)) throw no("it is of another world");
    if (line.build !== build && !o.accept?.includes(line.build)) throw no(`build ${line.build} wrote it, and this is build ${build}`);
    if (line.day !== mark.day || line.t !== mark.t || line.n !== mark.n || line.rh !== mark.rh) throw no("its first line is of another day or another list");
    if ((await dayHash(cutText)) !== mark.hash) throw no("its world doesn't have the day's hash");
    const like = newWorld(info.seed);
    const { w, extras } = decodeWorld(encoding, { cfg: like.cfg, net: like.net, feeds: like.feeds });
    if (w.t !== line.t) throw no("its world stands at another minute");
    for (const [p, id] of line.companies) if (w.companies[id - 1]?.strategy !== `player:${p}`) throw no("its players aren't its world's");
    restoreCutExtras(w, extras as CutExtras | LocalExtras);
    return new Replica(info, build, w, { n: line.n, rh: line.rh, epochMs: line.epochMs, companies: line.companies, dayEnd: true });
  }

  /** Each player's carrier, by its company id, in the order they joined. */
  get companies(): ReadonlyMap<PlayerId, number> {
    return this.joined;
  }

  /** A player's carrier, or null before it joins. */
  carrier(p: PlayerId): Company | null {
    const id = this.joined.get(p);
    return id === undefined ? null : (this.w.companies[id - 1] ?? null);
  }

  /** One listener hears the engine's events as they happen; null for none. It only reads. What it throws is logged. */
  listen(fn: ((w: World, e: GameEvent) => void) | null): void {
    this.heard = fn;
    this.w.listener = fn ? (e) => this.hear(e) : null;
  }

  /**
   * Applies the next entry. Throws, with nothing changed, for an entry that doesn't follow the last one: a GapError for its
   * number, an Error for an hour step to another minute than the next hour's. Throws an EngineError when the engine throws in
   * an hour step, and then takes no more.
   */
  apply(e: Entry): Applied {
    if (this.broken) throw this.broken;
    if (e.n !== this.n + 1) throw new GapError(this.n + 1, e.n);
    // The world takes what the line says, never the caller's object: the engine keeps parts of some orders.
    const line = entryLine(e);
    const done = this.run(JSON.parse(line) as Entry);
    this.n = e.n;
    this.rh = rollHash(this.rh, [line]);
    this.atDayEnd = done.k === "hour" && done.day !== null;
    if (done.k === "hour") booksAfterHour(this.w); // the month books and the trucks' numbers; a hook of its that throws is logged
    return done;
  }

  /**
   * The world as a cut, when the last entry ended a game day; otherwise throws. "server": with the month books and the
   * trucks' numbers. "local": a page's own copy, with its notes too (cuts.ts localExtras). Both have one hash.
   */
  cutText(extras: "server" | "local" = "server"): string {
    if (this.broken) throw this.broken;
    if (!this.atDayEnd) throw new Error(`no cut at entry ${this.n}: a cut is taken right after the hour step that ends a game day`);
    const { w } = this;
    const line: CutLine = { v: 1, world: worldKey(this.info), build: this.build, day: w.t / DAY, t: w.t, n: this.n, rh: this.rh, epochMs: this.epochMs, companies: [...this.joined] };
    restoreCreditCache(w, this.own);
    try {
      return `${JSON.stringify(line)}\n${encodeWorld(w, extras === "local" ? localExtras(w) : cutExtras(w))}`;
    } finally {
      restoreCreditCache(w, this.shown);
    }
  }

  // --- internals --------------------------------------------------------------------

  private run(e: Entry): Applied {
    switch (e.k) {
      case "order":
        return this.asEngine(() => this.order(e));
      case "hour": {
        const t = this.w.t;
        if (e.t !== t + 60) throw new Error(`entry ${e.n} steps the world to minute ${e.t}, and it stands at minute ${t}`);
        try {
          this.asEngine(() => stepHour(this.w, ruleBotHook));
        } catch (err) {
          throw (this.broken = new EngineError(e.n, t, err));
        }
        return { k: "hour", t: e.t, day: e.t % DAY === 0 ? e.t / DAY : null };
      }
      case "clock":
        if (!Number.isFinite(e.epochMs)) throw new Error(`entry ${e.n} moves the clock to no time`);
        this.epochMs = e.epochMs;
        return { k: "clock" };
      default:
        throw new Error(`entry ${(e as Entry).n} is of a kind this build doesn't know`);
    }
  }

  /** An order, as live.ts applies one. A refusal is an answer; no order throws. */
  private order(e: Extract<Entry, { k: "order" }>): Applied {
    const { w } = this;
    const carrier = this.joined.get(e.p);
    let res: ActionResult;
    let joined: number | undefined;
    if (e.a.type === "join") {
      if (carrier !== undefined) return { k: "order", ok: false, reason: "you already have a company" };
      const hub = String(e.a.hub ?? "");
      try {
        const c = joinCompany(w, e.p, String(e.a.name ?? ""), hub, "oo", e.a.look === "f" ? "f" : "m");
        if (!c) return { k: "order", ok: false, reason: closedHubRefusal(w, hub) ?? "a company can't start in that city" };
        this.joined.set(e.p, (joined = c.id));
        res = { ok: true };
      } catch {
        res = { ok: false, reason: THREW };
      }
    } else {
      if (carrier === undefined) return { k: "order", ok: false, reason: "you don't have a company yet" };
      // An order the brokerage gave acts for the carrier's partner.
      const id = e.as === "brokerage" ? w.companies[carrier - 1]?.partnerId : carrier;
      try {
        res = id === undefined ? { ok: false, reason: "you don't have a brokerage" } : applyAction(w, id, e.a);
      } catch {
        res = { ok: false, reason: THREW };
      }
    }
    noteActApplied(); // the readings a screen keeps for the game minute are read again (actsapplied.ts)
    return res.ok ? { k: "order", ok: true, ...(joined !== undefined ? { joined } : {}) } : { k: "order", ok: false, reason: res.reason };
  }

  /** Runs the engine with its own credit scores in place, then gives the world the readers' copy. */
  private asEngine<T>(fn: () => T): T {
    this.shown = creditCacheState(this.w);
    restoreCreditCache(this.w, this.own);
    try {
      return fn();
    } finally {
      this.own = creditCacheState(this.w);
      this.lend();
    }
  }

  /**
   * The readers' copy in place: a new one only when the engine's scores moved since the last (a round's are added to, never
   * changed, so their number says it).
   */
  private lend(): void {
    const size = this.own?.scores.size ?? 0;
    if (this.copied.of !== this.own || this.copied.size !== size) {
      this.shown = copyScores(this.own);
      this.copied = { of: this.own, size };
    }
    restoreCreditCache(this.w, this.shown);
  }

  private hear(e: GameEvent): void {
    const engines = creditCacheState(this.w);
    restoreCreditCache(this.w, this.shown);
    try {
      this.heard?.(this.w, e);
    } catch (err) {
      console.error(err);
    } finally {
      this.shown = creditCacheState(this.w);
      restoreCreditCache(this.w, engines);
    }
  }
}

const THREW = "that order couldn't be carried out";

/** Throws for a world of another ruleset than this build's: it would work the list out differently. */
function ours(info: WorldInfo): void {
  if (info.v !== 1 || info.ruleset !== RULESET) throw new Error(`the world ${info.world} runs on the rules ${info.ruleset}, and this build has ${RULESET}`);
}

import { BUDGET, parseActs, type LiveAction } from "../live.js";

/**
 * The messages between the shared world's server, its pages and the tests: types, and the checks on what arrives. There is
 * no world in this file.
 *
 * The world is one numbered list of entries, and it is what applying them in number order gives (replica.ts). There are
 * three kinds: what a player ordered, the hour's step, and the clock set to another time.
 */

/** The version of these messages. */
export const WIRE_V = 1;

/** A player in one world: a random id made for that world. */
export type PlayerId = string;

/** One entry of the world's list. `n` counts from 1, with no gap. */
export type Entry =
  /** An order. `at` is the game minute it came in, to show; the world takes it at the minute its last hour step left. */
  | { n: number; k: "order"; at: number; p: PlayerId; as?: "brokerage"; a: LiveAction }
  /** One hour step (engine stepHour), to minute `t`. */
  | { n: number; k: "hour"; t: number }
  /** The clock moved: from here on, game minute 0 is at the real time `epochMs`. The world itself doesn't change. */
  | { n: number; k: "clock"; epochMs: number };

/** What a world is. It never changes: `epochMs` is the clock it opened with (Replica.epochMs is the one in force). */
export interface WorldInfo {
  v: 1;
  world: string;
  seed: number;
  epochMs: number;
  msPerGameHour: number;
  ruleset: string;
}

/**
 * The end of a game day: day `day` ended at minute `t` = `day` × 1440, with entry `n` the hour step that ended it. `hash` is
 * the world's (replica.ts dayHash) and `rh` the running hash of the entries up to `n`. Two marks with one `rh` and two
 * hashes are one list worked out differently; two values of `rh` are two lists.
 */
export interface DayMark {
  day: number;
  t: number;
  n: number;
  hash: string;
  rh: string;
}

/** Where a packed cut of a day is: the SHA-256 of its packed bytes (64 hex), their number, and the build that wrote it. */
export interface CutRef extends DayMark {
  sha: string;
  bytes: number;
  url: string;
  worldBuild: string;
}

/**
 * A cut's name, in its address and as a file: its day and the start of its packed bytes' own hash. One name is always the
 * same bytes: a day's cut written again by another build has the world's hash and another name.
 */
export const cutName = (c: { day: number; sha: string }): string => `${c.day}-${c.sha.slice(0, 16)}`;

/** An order as a page sends it. `cid` is the page's own random id for it: sending it twice is asking once. */
export interface OrderAsk {
  cid: string;
  a: LiveAction;
  as?: "brokerage";
}

/**
 * Why an order was refused: by the engine, for its shape, for too many in a while, from a player with no company, for a
 * second company, while the world takes none, from a suspended account, or with no one signed in.
 */
export type RefusalCode = "engine" | "shape" | "rate" | "no-company" | "one-company" | "closed" | "suspended" | "signed-out";

/** The answer to an order. A refusal has its entry's number only when the order went into the list (the engine's own). */
export type OrderReply = { ok: true; n: number; at: number } | { ok: false; code: RefusalCode; reason: string; n?: number; at?: number };

/** Whether the world takes orders: yes, not until it has caught up with its clock, or not at all. */
export type HostState = "open" | "catching-up" | "stopped";

/** What a page starts from. `days` are the last few, the oldest first; `head` is the last entry's number. */
export interface StartReply {
  v: number;
  info: WorldInfo;
  worldBuild: string;
  pageBuild: string;
  me: { player: PlayerId };
  nowMs: number;
  head: number;
  cut: CutRef | null;
  days: DayMark[];
  state: HostState;
}

/** What the server sends a page as it happens. */
export type ServerMsg =
  | { m: "entry"; e: Entry }
  /** Still here, and `n` is the last entry. */
  | { m: "tick"; n: number; nowMs: number }
  | { m: "day"; d: DayMark; cut: CutRef | null }
  /** The world's state: when it changes, and as each stream's first message, which names the last entry, `n`. */
  | { m: "state"; state: HostState; n?: number }
  /** The page starts again: it was away too long, there is a new release, its player signed out, or it is open elsewhere. */
  | { m: "restart"; why: "away" | "release" | "signed-out" | "elsewhere" };

const CID = /^[A-Za-z0-9_-]{8,64}$/;
const UNREADABLE = "The server couldn't read that order.";
const TOO_LONG = "That order is too long to send.";

/**
 * An order as it arrived, checked for its shape: its id, the company it is for, and the action by live.ts parseActs, within
 * BUDGET's sizes. The action it gives is a copy, exactly as its text in the list reads back (`entryLine`), so the world that
 * takes it now and one that reads it later take the same thing. Never throws.
 */
export function checkOrder(raw: unknown): { ok: true; ask: OrderAsk } | { ok: false; reason: string } {
  const no = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });
  if (!raw || typeof raw !== "object") return no(UNREADABLE);
  const { cid, a, as } = raw as { cid?: unknown; a?: unknown; as?: unknown };
  if (typeof cid !== "string" || !CID.test(cid)) return no(UNREADABLE);
  if (as !== undefined && as !== "brokerage") return no(UNREADABLE);
  try {
    const rec = [{ s: 0, at: 0, a }];
    const got = parseActs(rec, BUDGET)[0];
    if (!got) return no(parseActs(rec).length ? TOO_LONG : UNREADABLE);
    const act = JSON.parse(spell(got.a)) as LiveAction;
    return { ok: true, ask: as === "brokerage" ? { cid, a: act, as } : { cid, a: act } };
  } catch {
    return no(UNREADABLE); // nested too deep to walk
  }
}

/** A value as JSON with every object's keys in sorted order, at every depth; what JSON leaves out is left out. */
function spell(x: unknown): string {
  if (Array.isArray(x)) return `[${x.map((v) => (v === undefined ? "null" : spell(v))).join(",")}]`;
  if (x === null || typeof x !== "object") return JSON.stringify(x) ?? "null";
  const o = x as Record<string, unknown>;
  const parts: string[] = [];
  for (const k of Object.keys(o).sort()) if (o[k] !== undefined) parts.push(`${JSON.stringify(k)}:${spell(o[k])}`);
  return `{${parts.join(",")}}`;
}

/**
 * An entry as one line of text, the same for the same entry whatever the order of its keys: what the running hash is taken
 * over, and what a store keeps. `JSON.parse` of it is the entry.
 */
export const entryLine = (e: Entry): string => spell(e);

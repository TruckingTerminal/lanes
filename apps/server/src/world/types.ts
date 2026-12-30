import type { Entry, HostState, OrderAsk, OrderReply, PlayerId, ServerMsg, StartReply, WorldInfo } from "../../../web/src/shared/wire.js";
import type { Log } from "../log.js";
import type { WorldStore } from "../store/types.js";

/** The world as the server runs it: it takes the players' orders, steps the hours, and tells whoever listens. */

/** Who is asking: an account that is signed in and may play, and its player in this world. */
export interface Caller {
  account: number;
  player: PlayerId;
}

export interface HostStatus {
  state: HostState;
  /** Why it stopped; null while it runs. */
  why: string | null;
  /** The minute the world stands at, and how long ago (real ms) the hour step it is waiting for was due: 0 when it is in step. */
  minute: number;
  lagMs: number;
  /** The last entry's number, and the real time it was added (null when it was there before this program started). */
  head: number;
  headMs: number | null;
  /** The day of the last cut, or null. */
  cutDay: number | null;
  /** The players with a company. */
  companies: number;
  /** What the last hour step took (real ms), or null. */
  stepMs: number | null;
}

export interface WorldHost {
  /** Takes an order: its place in the list and the engine's own answer, or why it went no further. One order at a time. */
  order(who: Caller, ask: OrderAsk): Promise<OrderReply>;
  /** What a page starts from (the caller adds the page's own build). */
  start(who: Caller): Promise<Omit<StartReply, "pageBuild">>;
  /** The entries after `n`, at most `limit`; "too-far" when a page that far behind starts again from a cut. */
  after(n: number, limit: number): Promise<Entry[] | "too-far">;
  /** The state now, and the last entry a page may have: what a page that begins to listen is told first. */
  stands(): Required<Extract<ServerMsg, { m: "state" }>>;
  /** Hears every message for every page. What it returns ends it. */
  subscribe(fn: (m: ServerMsg) => void): () => void;
  status(): HostStatus;
  /** Finishes what is in hand, takes no more, and leaves everything written. */
  stop(): Promise<void>;
}

export interface HostOptions {
  /** The real time (ms); the machine's own by default. */
  now?: () => number;
  /** The world build it runs (replica.ts WORLD_BUILD): its cuts name it. */
  build: string;
  log: Log;
  /**
   * The game minute the world opens at, a whole hour: its opening day × 1440 and the hour of that day × 60. The hours before
   * it are the world's making, not time away: however many the list still lacks, all of them are played. For a world whose
   * list holds them already, it changes nothing.
   */
  opensAt: number;
  /** Other builds whose cuts the world may start from (replica.ts FromCut); none by default. */
  accept?: readonly string[];
  /**
   * The most real time (ms) the clock may be ahead of where the host last stood; clock.ts LONGEST_AWAY_MS by default. Past it
   * the world stops, with nothing skipped or played: a clock that far ahead may be a wrong one, and the list can't be undone.
   */
  longestAwayMs?: number;
  /** Takes the time the clock is ahead at this start as time away, however long it is. A jump later on stops the world again. */
  acceptGap?: boolean;
}
/** host.ts openHost: opens the store's world, replays its list, catches up with the clock, and takes orders from there. */
export type OpenHost = (store: WorldStore, o: HostOptions) => Promise<WorldHost>;

/** clock.ts: the game minute at a real time, and the hour steps due by then for a world that stands at minute `worldT`. */
export interface WorldClock {
  minute(nowMs: number): number;
  hoursDue(worldT: number, nowMs: number): number;
}

/** clock.ts resume: what a world does after time away. */
export interface Resumed {
  /** The clock from here on: the one it had, or a later one when whole game days are skipped. */
  epochMs: number;
  /** Game days skipped, and the hours to play then. */
  blocksSkipped: number;
  hoursToPlay: number;
}
/** `epochMs`: the clock in force (Replica.epochMs), which a clock entry may have moved from the one in `info`. */
export type Resume = (info: WorldInfo, epochMs: number, worldT: number, nowMs: number) => Resumed;

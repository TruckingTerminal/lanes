import type { CutRef, DayMark, Entry, OrderReply, WorldInfo } from "../../../web/src/shared/wire.js";

/**
 * Where a world's list, its days and its cuts are kept. One store holds one world, and one program writes to it at a time.
 * What a store gives back is the caller's own copy: changing it changes nothing in the store.
 */

/** Who sent an order: the account, the page's own id for it (one id is one order), and the real time it came. */
export interface OrderMeta {
  account: number;
  cid: string;
  wallMs: number;
}

/**
 * Why a store refused:
 *  - "exists": it holds a world already;
 *  - "empty": it holds none yet;
 *  - "order": the entry, the day or the answer doesn't come next, or is there already;
 *  - "cid": the account sent an order with this id before;
 *  - "damaged": what it read back isn't what was written;
 *  - "held": another program has the world open;
 *  - "disk": it couldn't write or read. What it was asked to add isn't there.
 */
export type StoreFault = "exists" | "empty" | "order" | "cid" | "damaged" | "held" | "disk";

export class StoreError extends Error {
  constructor(
    readonly fault: StoreFault,
    message: string,
    cause?: unknown,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "StoreError";
  }
}

/** A player's report, or a page's word that its world differed from the server's at a day's end. */
export interface NewReport {
  account: number;
  kind: "player" | "diverged";
  body: unknown;
  wallMs: number;
}
export interface StoredReport extends NewReport {
  id: number;
}

export interface WorldStore {
  /** Writes the world's one row. Throws "exists" when there is one. */
  create(info: WorldInfo): void;
  info(): WorldInfo | null;
  /** The last entry's number, 0 before the first. */
  head(): number;

  /**
   * Adds the next entry, on disk when it returns, and with it the answers given since the last. Throws "order" unless it is
   * entry head + 1, and "cid" for an account's second order with one id; then nothing was added. `meta`: an order's sender,
   * which no other kind of entry has ("order").
   */
  append(e: Entry, meta?: OrderMeta): void;
  /** The entries after `after`, in order, at most `limit` of them. */
  read(after: number, limit: number): Entry[];
  /**
   * Keeps the answer to the order that is entry `n`. It is written with the next append, or at close, so a program that
   * stops in between leaves the order with no answer; `byCid` gives it at once. Throws "order" when `n` isn't an order's
   * entry or has its answer.
   */
  answer(n: number, r: OrderReply): void;
  /** The entry an account's order with this id became, and its answer: null when it has none. Null when there is no such order. */
  byCid(account: number, cid: string): { n: number; r: OrderReply | null } | null;
  /** An account's orders in the entries after `n`: all of them, and among them the lists of standing orders and the joins. */
  countSince(account: number, n: number): { all: number; lists: number; joins: number };

  /** Adds a day's mark. Throws "order" unless it is later than the last one. */
  addDay(d: DayMark): void;
  /** The last few days' marks, the oldest first. */
  days(last: number): DayMark[];

  /**
   * Keeps a packed cut, then drops the cuts it no longer needs (keepsCut). Throws "damaged" when the bytes aren't `ref`'s
   * (their number and SHA-256). A cut kept already is kept once.
   */
  addCut(ref: CutRef, gz: Uint8Array): void;
  /** Every cut it keeps, the newest first; of two for one day, the one added last first. */
  cuts(): CutRef[];
  /** The latest day's cut, or that build's latest; of two for one day, the one added last. */
  newestCut(worldBuild?: string): CutRef | null;
  /** A cut's packed bytes. Throws "damaged" when they are gone or aren't `ref`'s. */
  cutBody(ref: CutRef): Uint8Array;

  addReport(r: NewReport): void;
  /** The last few reports, the newest first. */
  reports(last: number): StoredReport[];

  close(): void;
}

/** The cuts a store keeps: the last few days', and one every four weeks for good. */
export const CUT_DAYS = 8;
export const CUT_EVERY = 28;
/** Whether the cut of `day` is kept once the newest is `newest`'s. */
export const keepsCut = (day: number, newest: number): boolean => day > newest - CUT_DAYS || day % CUT_EVERY === 0;

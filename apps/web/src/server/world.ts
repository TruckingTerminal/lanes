import type { ActionResult, Company, GameEvent, World } from "@lanes/engine";
import { CANT_REPORT, CANT_SEND, PLAY, SERVER_WORDS } from "../copy-server.js";
import { CUTS_KEPT, idbCuts, NOTES_BUILD, rollHash, type Cut, type CutHead, type CutStore } from "../cuts.js";
import { RULESET } from "../game.js";
import type { ActRecord, LiveAction, Report } from "../live.js";
import { NAME_TAKEN } from "../names.js";
import { markOf, Replica, WORLD_BUILD, type Applied } from "../shared/replica.js";
import type { LiveSession } from "../shared/session.js";
import { checkOrder, entryLine, WIRE_V, type DayMark, type Entry, type HostState, type PlayerId, type ServerMsg, type StartReply, type WorldInfo } from "../shared/wire.js";
import { LinkError, type LinkMsg, type ServerLink } from "./link.js";
import { moneyBegins } from "./money.js";
import { notesBegin, notesFrom } from "./notes.js";
import { asReason } from "./reasons.js";

/**
 * The shared world of a page whose world a server keeps (LiveSession over a ServerLink). The server decides what happens and
 * when: this page starts from a cut, its own or the server's, applies the entries as they are sent, and never steps an hour
 * by itself. At every game day's end it compares its world with the server's by their hashes, and starts again from the
 * server's cut when they differ.
 */

/**
 * What stands between the player and the world, for the page to say:
 *  - offline: the connection is lost, and the page is trying to get it back;
 *  - catching-up, stopped: the server's own state (HostState), in which it takes no orders;
 *  - browser: this page's world has differed from the server's at the end of two game days in a row;
 *  - signed-out, suspended, release (the page is of another version than the server), elsewhere (open in too many places):
 *    the session has ended. Only "elsewhere" can be taken up again (retakeLease).
 */
export type Trouble = "offline" | "catching-up" | "stopped" | "browser" | Ending;
export type Ending = "signed-out" | "suspended" | "release" | "elsewhere";

/** Another browser than the one the page runs in, by what that one calls itself. */
export const otherBrowser = (engine: string): string => (/Chrome\//.test(engine) ? "Safari or Firefox" : "Chrome or Edge");

/** The store of the page's own cuts, apart from the other pages' (cuts.ts, testcuts.ts). */
export const serverCuts = (): CutStore => idbCuts("lanes.srv.cuts.v1");
/** Every cut in it has this for its world, so one list finds them all; `digest` says which world a cut is of. */
const CUT_WORLD = "server";

/** Game minutes in a game day. */
const DAY = 24 * 60;
/** How far this page's reading of the server's clock may be ahead of what a message says before it is set back (ms). */
const AHEAD_MS = 2_000;
/** An order with no answer is given up once the server has said, this long (ms) after it was asked again, that its list goes no further. */
const SURE_MS = 10_000;
/** The player's last orders a report carries. */
const ACTS_IN_REPORT = 10;
/** The server's day marks a page keeps. */
const MARKS_KEPT = 16;

export interface ServerWorldOptions {
  /** This browser's own cuts (serverCuts unless given); null for none. */
  cuts?: CutStore | null;
  /** A clock that only moves on (ms), to run on between the times the server sends: performance.now unless given. */
  mono?: () => number;
  /** The build of this page's files. With one given, a server that serves another page's ends the session as "release". */
  pageBuild?: string;
  /** What the browser calls itself, for a report of a difference. */
  engine?: string;
  /** The waits before a start that failed is tried again (ms); the last one repeats. */
  retryMs?: readonly number[];
}

/** An order this page sent: `n` once its place in the list is known, by the server's answer or by its entry. */
interface Sent {
  r: SentRecord;
  n: number | null;
  /** The order as its entry reads (lineOf). */
  line: string;
  /** While it has no place: the last entry compared with it, and the ones since it was sent that read as it does. */
  seenTo: number;
  like: number[];
  /** Entries went by that this page never saw: one of them may be the order's. */
  missed: boolean;
  /** No answer came. `asked`: the server's time when it was next asked where the world stands, or null before that. */
  lost: { asked: number | null } | null;
}
/**
 * An order's record as `submit` settles with it. `late`: the server has the order and stopped before it could answer, so the
 * order counts, and the engine's answer comes with its entry, once the world is back. `unsure`: no answer came, and the page
 * goes by what the stream brings: the engine's answer comes when the order's entry does, and `onLost` hears of one that has none.
 */
export interface SentRecord extends ActRecord {
  late?: true;
  unsure?: true;
}
/** Why an order came to nothing, in whole sentences for the player: nothing is put before them. */
export class Whole extends Error {
  readonly whole = true;
}
/** No answer came to an order, and the page can't find out what became of it. */
export class NoAnswer extends Whole {
  constructor() {
    super(PLAY.noAnswer);
    this.name = "NoAnswer";
  }
}
/** An order as text, the same for the one a page sent and its entry in the list. */
const lineOf = (x: { a: LiveAction; as?: "brokerage" }): string => entryLine({ n: 0, k: "order", at: 0, p: "", ...(x.as ? { as: x.as } : {}), a: x.a });
interface Told {
  r: ActRecord;
  res: ActionResult;
}
/** A cut of this browser's own, with the game minute its notes begin at (notes.ts notesFrom). */
type OwnCut = Cut & { from: number | null };
/** A day's end this page came to: its cut's text, and its mark once that is hashed. */
interface OwnDay {
  of: Replica;
  text: string;
  mark: DayMark | null;
  /** Where the notes in it begin. */
  from: number | null;
}

const identity = (info: WorldInfo): string => JSON.stringify([info.world, info.seed, info.ruleset]);

export class ServerWorld implements LiveSession {
  readonly kind = "live";
  readonly lease = "held";
  readonly earlyStamps = [] as const;
  /** Nothing is ever said of a rebuild: no player's order caused it. */
  readonly quietRebuild = true;

  inView: "carrier" | "brokerage" = "carrier";
  replaying = true;
  needRebuild = false;
  broken: { at: number; reason: string; reload?: boolean } | null = null;

  onReplayed: ((w: World, e: GameEvent) => void) | null = null;
  onHour: ((w: World) => void) | null = null;
  onOwnResult: ((r: ActRecord, res: ActionResult) => void) | null = null;
  onJoin: ((player: string, c: Company) => void) | null = null;
  /** What became of an order `submit` was unsure of: `gone` when it isn't in the world's list, or false when the page can't find out. */
  onLost: ((r: ActRecord, gone: boolean) => void) | null = null;
  /** The server's list isn't the one this page went by, or ends before it: said when that is found, and again (`up`) with the server's world on the page. */
  onSetBack: ((up: boolean) => void) | null = null;
  /** `trouble` changed. */
  onTrouble: ((t: Trouble | null) => void) | null = null;
  /** This page's mark of a day was compared with the server's. */
  onDay: ((mine: DayMark, same: boolean) => void) | null = null;

  readonly info: WorldInfo;
  /** The player this page is signed in as. */
  readonly me: PlayerId;

  private readonly link: ServerLink;
  private readonly cuts: CutStore | null;
  private readonly mono: () => number;
  private readonly pageBuild: string | null;
  private readonly engine: string;
  private readonly retryMs: readonly number[];
  private readonly events: ((e: GameEvent) => void)[] = [];

  /** The world on the page (null until the first one is up), and the one a rebuild is making, which takes its place once it has caught up. */
  private made: Replica | null = null;
  /** The server's list is known not to go on from where the world on the page stands. It stays so until another world takes that one's place. */
  private otherList = false;
  /** The days' ends each world of this page came by, and the cut it began with: the entry that ended the day, and the running hash there. */
  private readonly ends = new WeakMap<Replica, Map<number, { n: number; rh: string }>>();
  /** For each world of this page, the last entry it came by that isn't an hour's step, or the entry it began at: every entry of it after that one is an hour. */
  private readonly others = new WeakMap<Replica, number>();
  /** The server stood before the world on the page while it played the time it was away, and what it has played since isn't known yet to be this page's own hours. */
  private unsure = false;
  /** The wait before the stream is asked for again of a server that wasn't as far as this page. */
  private again: ReturnType<typeof setTimeout> | null = null;
  private next: Replica | null = null;
  /** The first world is up. */
  private shown = false;
  /** The rebuild that runs. */
  private job: Promise<void> | null = null;
  /** The start's answer that `open` read, for the first rebuild. */
  private begun: StartReply | null;

  private unlisten: (() => void) | null = null;
  /** Which stream is being heard: a message of an earlier one is nothing. */
  private stream = 0;
  private up = false;
  private down = false;
  private state: HostState;
  /** How often the stream has said it, and the last entry it named then. */
  private stateSaid = 0;
  private stateN = Infinity;
  private ended: Ending | null = null;
  private closed = false;
  private unfit = false;
  private said: Trouble | null = null;

  /** The entries that came and aren't applied, in order, and the number of the last one that came. */
  private queue: Entry[] = [];
  private lastIn = 0;
  /** The server's last entry, as the start's answer or a tick named it. */
  private head = 0;
  /** Ticks in a row that named an entry this page doesn't have, and the entry a gap was last found after. */
  private behind = 0;
  private gapAt = -1;
  /** The entry the world stopped at, and whether nothing more may be applied until a rebuild. */
  private faultAt = -1;
  private stuck = false;
  /** The next rebuild starts from the server's cut, not this browser's own. */
  private notOwn = false;

  /** The server's clock (ms) when this page's own stood at `mono`. */
  private clock: { server: number; mono: number };

  /** The days' marks: the server's, and this page's own that wait for one. */
  private readonly marks = new Map<number, DayMark>();
  private readonly own = new Map<number, OwnDay>();
  /** The last day that differed. */
  private badDay = -1;
  /** Ticks a mark has waited, or the server has been in another state than open. */
  private waited = 0;
  private asking = false;

  private sent: Sent[] = [];
  private temp = 0;
  /** The server's answers to this page's orders, and the player's orders seen in play whose sender isn't known yet: by entry. */
  private readonly answers = new Map<number, Told>();
  private readonly seen = new Map<number, Told>();
  /** onJoin heard of the player's own company. */
  private joinTold = false;
  private acts: { n: number; type: string; at: number }[] = [];

  private wake: (() => void) | null = null;

  private constructor(link: ServerLink, s: StartReply, o: ServerWorldOptions) {
    this.link = link;
    this.info = s.info;
    this.me = s.me.player;
    this.cuts = o.cuts === undefined ? serverCuts() : o.cuts;
    this.mono = o.mono ?? (() => performance.now());
    this.pageBuild = o.pageBuild ?? null;
    this.engine = o.engine ?? (typeof navigator !== "undefined" ? navigator.userAgent : "none");
    this.retryMs = o.retryMs ?? [1000, 2000, 5000, 15_000];
    this.state = s.state;
    this.clock = { server: s.nowMs, mono: this.mono() };
    this.begun = s;
  }

  /**
   * Asks the server where the world stands. The world itself comes with the first `rebuild`, once the page's hooks are set.
   * Rejects with a LinkError when the server can't be reached or nobody is signed in, and with an OtherVersion when this page
   * is of another version than the server.
   */
  static async open(link: ServerLink, o: ServerWorldOptions = {}): Promise<ServerWorld> {
    const s = await link.start();
    if (!fits(s, o.pageBuild ?? null)) throw new OtherVersion();
    return new ServerWorld(link, s, o);
  }

  // --- What the screens read ----------------------------------------------------------------------------------------------

  /** Before the first world is up it is an empty one, made for whoever asks for it by then. */
  get w(): World {
    return this.r.w;
  }
  private get r(): Replica {
    return (this.made ??= Replica.fresh(this.info));
  }
  /** The last entry of the world on the page; 0 before the first one is up. */
  private get stands(): number {
    return this.shown ? this.r.n : 0;
  }
  get carrier(): Company | null {
    return this.shown ? this.r.carrier(this.me) : null;
  }
  get brokerage(): Company | null {
    const id = this.carrier?.partnerId;
    return id ? (this.r.w.companies[id - 1] ?? null) : null;
  }
  get player(): Company | null {
    return (this.inView === "brokerage" ? this.brokerage : null) ?? this.carrier;
  }

  /** The player is signed in, the stream is up and the world is on the page. */
  get writer(): boolean {
    return this.up && this.shown && !this.ended && !this.closed && !this.broken;
  }

  get trouble(): Trouble | null {
    if (this.ended) return this.ended;
    if (this.down) return "offline";
    if (this.state !== "open") return this.state;
    return this.unfit ? "browser" : null;
  }
  /** What to say of the trouble, in whole sentences; null when there is none. */
  troubleWords(): string | null {
    const t = this.trouble;
    return t === null ? null : t === "browser" ? SERVER_WORDS.browser(otherBrowser(this.engine)) : SERVER_WORDS[t];
  }

  /**
   * The game minute now, by the server's clock. It doesn't run past the hour the world stands in: at the hour's end it waits
   * for the server's step.
   */
  gameMinute(): number {
    const minute = (epochMs: number): number => (this.serverNow() - epochMs) / this.minuteMs();
    if (!this.shown) return minute((this.next ?? this.info).epochMs);
    const { r } = this;
    let t = r.w.t;
    if (!this.job) for (const e of this.queue) if (e.k === "hour") t = e.t;
    return Math.max(r.w.t, Math.min(minute(r.epochMs), t + 60));
  }
  msUntil(gameMin: number): number {
    return (gameMin - this.gameMinute()) * this.minuteMs();
  }

  onEvent(fn: (e: GameEvent) => void): void {
    this.events.push(fn);
  }

  /** The orders this page sent that its world doesn't have. One with no answer yet has a number below 0 for its `s`. */
  pending(): ActRecord[] {
    return this.sent.filter((x) => this.awaited(x)).map((x) => x.r);
  }

  // --- What the page does -------------------------------------------------------------------------------------------------

  /** Applies the entries that came, for at most `budgetMs`, and tells the player's orders their answers. */
  advance(budgetMs: number): boolean {
    if (this.job) return false;
    if (this.closed || this.broken) return true;
    if (!this.shown) return false;
    const done = this.run(this.r, budgetMs);
    this.tell();
    return done;
  }

  /**
   * Makes the world again: from this browser's own cut when it is of a day the server's list has with the same hash, else
   * from the server's, else from the first entry; then the entries since. The world on the page stays as it was until the new
   * one has caught up. It tries for as long as it takes, and settles once the world is up, or the session has ended or can't
   * go on (`ended`, `broken`). One runs at a time, and a call during it waits for the same end.
   */
  rebuild(onProgress?: (share: number) => void): Promise<void> {
    return (this.job ??= this.make(onProgress).finally(() => {
      this.job = null;
    }));
  }

  /**
   * Sends an order. Settles once the server has answered: with the order's record when the order is in the world's list
   * (`s` is its entry's number; the engine's own answer comes by onOwnResult once this page's world has it, and may be a
   * refusal), and rejects, in words for the player, when it isn't. An order that is in the list and has no answer yet is
   * `late`. When no answer came, the order is `unsure` for as long as the stream can still tell, and `s` is below 0.
   */
  async submit(a: LiveAction, as: "brokerage" | "carrier" | undefined = this.inView === "brokerage" && this.brokerage ? "brokerage" : "carrier"): Promise<SentRecord> {
    if (this.closed || this.broken) throw new Error(CANT_SEND.broken);
    if (this.ended) throw new Error(CANT_SEND[this.ended]);
    if (!this.shown) throw new Error(CANT_SEND.opening);
    // An order is never kept for later: with the connection lost it is refused here and now.
    if (!this.up) throw new Error(this.down ? CANT_SEND.offline : CANT_SEND.opening);
    if (this.state !== "open") throw new Error(CANT_SEND[this.state]);
    const waits = (type: string): boolean => {
      const same = this.pending().filter((r) => r.a.type === type) as SentRecord[];
      if (same.some((r) => r.unsure)) throw new Error(CANT_SEND.unsure);
      return same.length > 0;
    };
    if (a.type === "join") {
      if (this.carrier || waits("join")) throw new Error(CANT_SEND.hasCompany);
    } else if (!this.carrier) throw new Error(CANT_SEND.noCompany);
    if (a.type === "form_brokerage" && (this.brokerage || waits("form_brokerage"))) throw new Error(CANT_SEND.hasBrokerage);
    const got = checkOrder({ cid: newId(), a, ...(as === "brokerage" && a.type !== "join" ? { as } : {}) });
    if (!got.ok) throw new Error(asReason(got.reason));
    const { ask } = got;
    const mine: Sent = { r: { s: --this.temp, at: Math.floor(this.gameMinute()), a: ask.a, ...(ask.as ? { as: ask.as } : {}) }, n: null, line: lineOf(ask), seenTo: this.lastIn, like: [], missed: false, lost: null };
    this.sent.push(mine);
    const drop = (): void => {
      this.sent = this.sent.filter((x) => x !== mine);
      this.claim(); // an entry that may have been this one's is another's
    };
    try {
      const reply = await this.link.order(ask);
      const { n } = reply;
      if (n === undefined) {
        drop();
        const code = reply.ok ? null : reply.code;
        if (code === "signed-out" || code === "suspended") {
          this.end(code);
          throw new Error(CANT_SEND[code]);
        }
        if (!reply.ok && reply.reason === NAME_TAKEN) throw new Whole(NAME_TAKEN);
        const reason = reply.ok ? "" : asReason(reply.reason);
        throw reason ? new Error(reason) : new Whole(CANT_SEND.noReason);
      }
      const late = !reply.ok && reply.code !== "engine";
      const r: SentRecord = { ...mine.r, s: n, at: reply.at ?? mine.r.at, ...(late ? { late } : {}) };
      mine.r = r;
      this.place(mine, n);
      this.claim();
      // A late one's answer is what its entry comes to here (applied).
      if (!late) this.answers.set(n, { r, res: reply.ok ? { ok: true } : { ok: false, reason: reply.reason } });
      return r;
    } catch (e) {
      if (!(e instanceof LinkError)) throw e;
      if (e.why === "signed-out" || e.why === "suspended") this.end(e.why);
      return this.unanswered(mine);
    }
  }

  // --- An order with no answer --------------------------------------------------------------------------------------------

  /** An order's place in the list is known: it is no other's. */
  private place(x: Sent, n: number): void {
    x.n = n;
    x.like = [];
    for (const y of this.sent) y.like = y.like.filter((k) => k !== n);
  }
  /** Compares an entry of the stream with the orders that have no place yet. */
  private match(e: Entry): void {
    const line = e.k === "order" && e.p === this.me ? lineOf(e) : null;
    for (const x of this.sent) {
      if (x.n !== null || x.missed || e.n !== x.seenTo + 1) continue;
      x.seenTo = e.n;
      if (line === x.line && !this.sent.some((y) => y.n === e.n)) x.like.push(e.n);
    }
    if (line !== null) this.claim();
  }
  /** Gives the orders without an answer the entries that read as they do, the first sent the first, but none that one still waiting for its answer may have. */
  private claim(): void {
    for (const x of this.sent) {
      const n = x.like[0];
      if (!x.lost || x.n !== null || n === undefined) continue;
      if (!this.sent.some((y) => y.n === null && !y.lost && y.like.includes(n))) this.place(x, n);
    }
  }
  /** What `submit` settles with when no answer came. */
  private unanswered(x: Sent): SentRecord {
    x.lost = { asked: null };
    this.claim();
    if (x.n !== null) return (x.r = { ...x.r, s: x.n });
    if (!x.like.length && (x.missed || this.closed || this.broken || (this.ended && this.ended !== "elsewhere"))) {
      this.sent = this.sent.filter((y) => y !== x);
      throw new NoAnswer();
    }
    x.r = { ...x.r, unsure: true };
    void this.askAgain();
    return x.r;
  }
  /** The orders no answer came to, and no entry yet that could be theirs. */
  private get unknown(): Sent[] {
    return this.sent.filter((x) => x.lost && x.n === null && !x.like.length);
  }
  /** These orders have no entry (`gone`), or this page can't find out whether they have. */
  private giveUp(which: Sent[], gone: boolean): void {
    if (!which.length) return;
    this.sent = this.sent.filter((x) => !which.includes(x));
    for (const x of which) guard(() => this.onLost?.(x.r, gone));
  }

  /** Takes the session up again after "elsewhere": the page rebuilds its world. False when it has ended for another reason. */
  async retakeLease(): Promise<boolean> {
    await this.job; // one that was running as the session ended
    if (this.closed || this.broken) return false;
    if (this.ended === "elsewhere") {
      this.ended = null;
      this.say();
      await this.rebuild();
    }
    return !this.ended && !this.broken;
  }

  async report(r: Omit<Report, "acts" | "ruleset">): Promise<void> {
    try {
      await this.link.report({ ...r, ruleset: this.info.ruleset, acts: this.acts.map(({ type, at }) => ({ type, at })), ...(this.broken ? { stopped: this.broken } : {}) });
    } catch (e) {
      if (!(e instanceof LinkError)) throw e;
      throw new Error(e.why === "signed-out" || e.why === "suspended" ? CANT_REPORT[e.why] : CANT_REPORT.lost);
    }
  }

  close(): void {
    this.closed = true;
    this.hush();
    this.wake?.();
  }

  // --- The clock ----------------------------------------------------------------------------------------------------------

  private minuteMs(): number {
    return this.info.msPerGameHour / 60;
  }
  private serverNow(): number {
    return this.clock.server + (this.mono() - this.clock.mono);
  }
  /**
   * The server's time, as a message brought it. A message takes a while to come and never comes early, so the furthest
   * reading is the nearest one; it is set back only when this page's own clock has run ahead.
   */
  private setClock(nowMs: number): void {
    if (!Number.isFinite(nowMs)) return;
    const at = this.serverNow();
    if (nowMs > at || nowMs < at - AHEAD_MS) this.clock = { server: nowMs, mono: this.mono() };
  }

  // --- What the server says -----------------------------------------------------------------------------------------------

  /** Hears the stream from the entry after `after`, in place of the one before. */
  private listen(after: number): void {
    this.hush();
    const id = this.stream;
    this.lastIn = after;
    this.behind = 0;
    const stop = this.link.open(
      after,
      (m) => {
        if (id === this.stream) this.hear(m);
      },
      (d) => {
        if (id === this.stream) this.lost(d);
      },
    );
    if (id === this.stream) this.unlisten = stop;
    else stop(); // it ended while it was opened
  }
  private hush(): void {
    this.stream++;
    this.up = false;
    this.unlisten?.();
    this.unlisten = null;
    if (this.again !== null) clearTimeout(this.again);
    this.again = null;
  }

  private lost(isDown: boolean): void {
    const back = !isDown && this.down;
    this.up = !isDown;
    this.down = isDown;
    this.wake?.();
    this.say();
    // What is no entry, a day's mark or the server's state, may have been said meanwhile.
    if (back) void this.askAgain();
  }

  private hear(m: LinkMsg): void {
    switch (m.m) {
      case "entry":
        if (m.e.n <= this.lastIn) return; // one it has
        if (m.e.n !== this.lastIn + 1) return this.gap();
        this.queue.push(m.e);
        this.lastIn = m.e.n;
        this.stateN = Math.max(this.stateN, m.e.n);
        this.behind = 0;
        this.goesOn();
        this.match(m.e);
        break;
      case "tick":
        this.setClock(m.nowMs);
        this.head = Math.max(this.head, m.n);
        this.goesOn();
        if (m.n <= this.lastIn) this.behind = 0;
        else if (++this.behind > 2) return this.gap();
        // An order that isn't in the list a good while after the last try of it won't come any more.
        if (this.state === "open") this.giveUp(this.unknown.filter((x) => x.lost!.asked !== null && m.nowMs >= x.lost!.asked + SURE_MS && x.seenTo >= m.n), true);
        if (this.unknown.some((x) => x.lost!.asked === null)) void this.askAgain();
        // A mark or a state that should have come by now is asked for.
        if (this.state === "open" && !this.markDue()) this.waited = 0;
        else if (++this.waited > 2) {
          this.waited = 0;
          void this.askAgain();
        }
        break;
      case "day":
        this.mark(m.d);
        break;
      case "state":
        this.state = m.state;
        this.stateSaid++;
        this.stateN = m.n ?? this.stateN;
        if (m.n !== undefined) this.head = Math.max(this.head, m.n);
        this.say();
        break;
      case "restart":
        if (m.why === "away") {
          const before = this.stateN < this.stands;
          // A server that is still playing the time it was away may yet come by this page's own hours: it is asked again.
          if (before && !this.job && this.mayFollow(this.stateN)) {
            this.unsure = true;
            this.listenLater();
            break;
          }
          // Its list ends before this page's world; or it was waited for, and what it has played since can't be told from here.
          if (before || this.unsure) this.foundOther();
          this.unsure = false;
          // The stream doesn't go back as far as this page's world: only the server's cut is near enough.
          this.hush();
          this.notOwn = true;
          this.needRebuild = true;
        } else this.end(m.why);
        break;
    }
    this.wake?.();
  }

  /** Entries are missing from the stream: it is opened again from the last one that came, and at a second gap there the world is made again. */
  private gap(): void {
    if (this.gapAt === this.lastIn) {
      this.gapAt = -1;
      this.hush();
      this.needRebuild = true;
      this.wake?.();
      return;
    }
    this.gapAt = this.lastIn;
    this.listen(this.lastIn);
  }

  /**
   * Whether a server with `n` entries, fewer than the world on the page came by, may yet come by the same list: it is still
   * playing the time it was away, and this page's entries after its last one are hours and nothing else, which it plays the
   * same unless it leaves days out.
   */
  private mayFollow(n: number): boolean {
    if (!this.shown || this.state !== "catching-up") return false;
    const other = this.others.get(this.r);
    return other !== undefined && other <= n && !this.queue.some((e) => e.k !== "hour");
  }
  /** The stream is asked for again in a while, from the last entry that came. */
  private listenLater(): void {
    this.hush();
    // Up to as long again, so the pages of one server don't all ask at once.
    this.again = setTimeout(
      () => {
        this.again = null;
        if (!this.closed && !this.ended && !this.job) this.listen(this.lastIn);
      },
      this.retryMs[0]! * (1 + Math.random()),
    );
  }
  /** The stream goes on from this page's own last entry: each hour it brings is held against the world's own, and each day's end against its mark. */
  private goesOn(): void {
    if (!this.job) this.unsure = false;
  }

  /** Asks the server again where the world stands, for its state and its last days' marks. */
  private async askAgain(): Promise<void> {
    if (this.asking || this.ended || this.closed) return;
    this.asking = true;
    const said = this.stateSaid;
    const lost = this.unknown;
    const had = this.stands;
    try {
      const s = await this.link.start();
      // What the stream said of the state meanwhile is the later word.
      if (!this.closed && !this.ended) this.take(said === this.stateSaid ? s : { ...s, state: this.state }, had);
      for (const x of lost) x.lost!.asked ??= s.nowMs;
    } catch (e) {
      if (e instanceof LinkError && (e.why === "signed-out" || e.why === "suspended")) this.end(e.why);
      // Otherwise the next tick, or the stream's next return, asks again.
    } finally {
      this.asking = false;
    }
  }

  /** What a start's answer says beside where to start. `had`: the last entry of the world on the page when it was asked; `making`: it is the start of a world being made. */
  private take(s: StartReply, had: number, early = false, making = false): void {
    if (!fits(s, this.pageBuild) || identity(s.info) !== identity(this.info) || s.me.player !== this.me) return this.end("release");
    if (!early) this.setClock(s.nowMs); // (`open` read an early one's when it came)
    this.state = s.state;
    this.head = Math.max(this.head, s.head);
    // A server still playing the time it was away may yet come as far: the stream shows it, or the world being made does.
    if (s.head < had) {
      if (!this.mayFollow(s.head)) this.foundOther();
      else if (making) this.unsure = true;
    }
    for (const d of s.days) this.mark(d);
    // A day the server's list has left behind has nothing to be compared with.
    const first = s.days[0]?.day ?? 0;
    for (const day of [...this.own.keys()]) if (day < first) this.own.delete(day);
    this.say();
  }

  private end(why: Ending): void {
    if (this.ended || this.closed) return;
    this.ended = why;
    this.needRebuild = false;
    this.hush();
    if (why !== "elsewhere") this.giveUp(this.unknown, false);
    this.wake?.();
    this.say();
  }

  private say(): void {
    const t = this.trouble;
    if (t === this.said) return;
    this.said = t;
    guard(() => this.onTrouble?.(t));
  }

  // --- Applying the entries -----------------------------------------------------------------------------------------------

  /** Applies the queue to a world for at most `budgetMs`. True once it is empty, or nothing more can be applied. */
  private run(r: Replica, budgetMs: number): boolean {
    const end = performance.now() + budgetMs;
    while (this.queue.length && !this.stuck) {
      if (performance.now() >= end) return false;
      const e = this.queue[0]!;
      // One list has one hour in one place: this one's entries up to here aren't the server's.
      if (e.k === "hour" && !r.broken && e.t !== r.w.t + 60) this.foundOther();
      let done: Applied;
      try {
        done = r.apply(e);
      } catch (err) {
        this.fault(r, e, err);
        return true;
      }
      this.queue.shift();
      this.follows(r);
      this.applied(r, e, done);
    }
    return true;
  }

  /** Whether a world being made comes by the same list as the one on the page, once it stands at the same entry. */
  private follows(r: Replica): void {
    if (!this.shown || r === this.made || r.n !== this.made!.n) return;
    if (r.rh !== this.made!.rh) this.foundOther();
    else this.unsure = false;
  }
  /** A day's mark of the server's against the list the world on the page went by. */
  private markFollows(d: DayMark): void {
    if (this.shown && !this.otherList && parted(this.made!, this.ends.get(this.made!)?.get(d.day), d)) this.foundOther();
  }
  /** The server's list isn't the one the world on the page went by, or ends before it: that world is made again. */
  private foundOther(): void {
    if (!this.shown || this.otherList) return;
    this.otherList = true;
    if (!this.job) this.needRebuild = true;
    guard(() => this.onSetBack?.(false));
  }
  /** A world stands at a day's end. */
  private noteEnd(r: Replica): void {
    const ends = this.ends.get(r) ?? new Map<number, { n: number; rh: string }>();
    this.ends.set(r, ends.set(r.w.t / DAY, { n: r.n, rh: r.rh }));
    if (ends.size > MARKS_KEPT) ends.delete(Math.min(...ends.keys()));
  }

  private applied(r: Replica, e: Entry, done: Applied): void {
    if (e.k !== "hour") this.others.set(r, e.n);
    const play = !this.replaying;
    if (done.k === "hour") {
      if (done.day !== null) {
        this.noteEnd(r);
        this.dayEnd(r, done.day);
      }
      guard(() => this.onHour?.(r.w));
    } else if (done.k === "order" && e.k === "order") {
      const mine = e.p === this.me;
      if (mine) this.acts = [...this.acts, { n: e.n, type: e.a.type, at: e.at }].slice(-ACTS_IN_REPORT);
      if (done.joined !== undefined && play) {
        if (mine) this.joinTold = true;
        const c = r.w.companies[done.joined - 1]!;
        guard(() => this.onJoin?.(e.p, c));
      } else if (mine && (play || this.sent.some((x) => (x.n === e.n && (x.r.late || x.lost)) || x.like.includes(e.n)))) this.seen.set(e.n, { r: { s: e.n, at: e.at, a: e.a, ...(e.as ? { as: e.as } : {}) }, res: done.ok ? { ok: true } : { ok: false, reason: done.reason ?? "" } });
    }
  }

  /**
   * An entry this page's world couldn't take. The first time, the world is made again from the server's cut; when the same
   * entry fails once more, the page can't go on.
   */
  private fault(r: Replica, e: Entry, err: unknown): void {
    console.error(err);
    this.stuck = true;
    if (this.faultAt === e.n) {
      this.broken = { at: r.w.t, reason: (err as { message?: string } | null)?.message ?? String(err), reload: true };
      this.needRebuild = false;
      this.giveUp(this.unknown, false);
      return;
    }
    this.faultAt = e.n;
    this.notOwn = true;
    this.needRebuild = true;
  }

  /** The world here doesn't have it yet. */
  private awaited(x: Sent): boolean {
    return x.n === null || x.n > this.r.n;
  }

  /**
   * The answers to the player's orders that this page's world has by now. Called from the page's own loop, so whoever waits
   * for `submit` has gone on before its order's answer comes, whichever of the two arrived first. An order of the player's
   * that no answer names came from another page, once none of this page's waits for one.
   */
  private tell(): void {
    const out: [number, Told][] = [];
    for (const [n, x] of this.answers) {
      if (n > this.r.n) continue;
      out.push([n, x]);
      this.answers.delete(n);
      this.seen.delete(n);
    }
    if (this.sent.every((x) => x.n !== null || (x.lost && !x.like.length))) {
      for (const [n, x] of this.seen) {
        if (n > this.r.n) continue; // passed in a rebuild that isn't up
        const mine = this.sent.find((y) => y.lost && y.n === n);
        if (!this.answers.has(n)) out.push([n, mine ? { ...x, r: mine.r } : x]);
        this.seen.delete(n);
      }
    }
    this.sent = this.sent.filter((x) => this.awaited(x) || this.seen.has(x.n!));
    for (const [, x] of out.sort((a, b) => a[0] - b[0])) {
      // A join that went through is told by onJoin, here when it passed in a rebuild.
      if (x.r.a.type === "join" && x.res.ok) {
        const c = this.carrier;
        if (c && !this.joinTold) guard(() => this.onJoin?.(this.me, c));
        this.joinTold = true;
      } else guard(() => this.onOwnResult?.(x.r, x.res));
    }
  }

  // --- The days' marks ----------------------------------------------------------------------------------------------------

  /** A game day ended in this page's world: its text is taken here and now, before the next entry, and hashed after. */
  private dayEnd(r: Replica, day: number): void {
    // A day before the server's list begins is compared with nothing.
    if (this.marks.size && day < Math.min(...this.marks.keys())) return;
    let text: string;
    try {
      text = r.cutText("local");
    } catch (e) {
      console.error(e);
      return;
    }
    const own: OwnDay = { of: r, text, mark: null, from: notesFrom(r.w) };
    this.own.set(day, own);
    // Two texts of a few megabytes at most.
    for (const d of [...this.own.keys()].sort((a, b) => b - a).slice(2)) this.own.delete(d);
    setTimeout(() => {
      markOf(text).then((m) => {
        own.mark = m;
        this.compare(day);
      }, console.error);
    }, 0);
  }
  /** One of this page's marks has none of the server's to compare it with. */
  private markDue(): boolean {
    for (const [day, x] of this.own) if (x.mark && !this.marks.has(day)) return true;
    return false;
  }
  private mark(d: DayMark): void {
    const { day, t, n, hash, rh } = d;
    this.markFollows(d);
    this.marks.set(day, { day, t, n, hash, rh });
    if (this.marks.size > MARKS_KEPT) this.marks.delete(Math.min(...this.marks.keys()));
    this.compare(day);
  }

  private compare(day: number): void {
    const own = this.own.get(day);
    const mine = own?.mark;
    const theirs = this.marks.get(day);
    if (!own || !mine || !theirs || this.closed) return;
    this.own.delete(day);
    const same = mine.hash === theirs.hash && mine.rh === theirs.rh && mine.n === theirs.n;
    if (!same && own.of !== (this.next ?? this.made)) return; // of a world this page is letting go
    if (same) {
      this.unfit = false;
      void this.keep(mine, own.text, own.from).catch((e) => console.error(e));
    } else if (day > this.badDay) {
      // Once for a game day: a world made again that differs at the same day's end is left as it is until the next one.
      this.unfit = this.badDay === day - 1;
      this.badDay = day;
      this.link.diverged({ day, mine, engine: this.engine }).catch(() => undefined);
      this.notOwn = true;
      this.needRebuild = true;
      this.wake?.();
    }
    guard(() => this.onDay?.(mine, same));
    this.say();
  }

  /** Keeps a day's cut in this browser, with the page's notes, and the newest few of them: only ever a day the server agrees on. */
  private async keep(mark: DayMark, text: string, from: number | null): Promise<void> {
    if (!this.cuts) return;
    const world = identity(this.info);
    const build = WORLD_BUILD;
    const key = `${CUT_WORLD}|${world}|${build}|${NOTES_BUILD}|${this.me}|${mark.day}`;
    await this.cuts.put({ key, world: CUT_WORLD, build, notes: NOTES_BUILD, uid: this.me, t: mark.t, digest: world, hash: mark.hash, rh: mark.rh, companies: [], text, from } as OwnCut);
    const heads = await this.cuts.list(CUT_WORLD);
    const ours = heads.filter((h) => this.isOurs(h)).sort((a, b) => b.t - a.t);
    for (const h of heads) if (!ours.slice(0, CUTS_KEPT).includes(h)) await this.cuts.delete(h.key);
  }
  private isOurs(h: CutHead): boolean {
    return h.digest === identity(this.info) && h.build === WORLD_BUILD && h.notes === NOTES_BUILD && h.uid === this.me;
  }

  // --- Making the world ---------------------------------------------------------------------------------------------------

  private async make(onProgress?: (share: number) => void): Promise<void> {
    this.replaying = true;
    let tries = 0;
    let starts = 0;
    /** Cuts of the server's that couldn't be used, by their name. */
    const bad = new Map<string, number>();
    while (!this.closed && !this.ended && !this.broken) {
      try {
        if (await this.once(bad, onProgress)) break;
        // It starts again: at once the first time, and then after a wait.
        tries = 0;
        if (starts++ === 0) await pause();
        else await this.idle(this.retryMs[Math.min(starts - 2, this.retryMs.length - 1)]!, false);
      } catch (e) {
        if (e instanceof LinkError) {
          if (e.why === "signed-out" || e.why === "suspended") {
            this.end(e.why);
            break;
          }
        } else console.error(e);
        if (this.broken) break;
        if (e instanceof LinkError && e.why === "offline") this.down = true;
        this.say();
        await this.idle(this.retryMs[Math.min(tries++, this.retryMs.length - 1)]!, false);
      }
    }
    this.next = null;
    this.replaying = false;
    this.say();
  }

  /** One try: true once the new world is on the page, false when it has to start again. */
  private async once(bad: Map<string, number>, onProgress?: (share: number) => void): Promise<boolean> {
    this.needRebuild = false;
    this.next = null;
    const early = this.begun;
    this.begun = null;
    const lost = this.unknown;
    const s = early ?? (await this.link.start());
    if (this.closed) return true;
    for (const x of lost) x.lost!.asked ??= s.nowMs;
    this.down = false;
    this.head = s.head;
    this.take(s, this.stands, early !== null, true);
    if (this.ended) return true;
    const r = await this.base(s, bad);
    if (this.closed || this.ended) return true;
    this.others.set(r, r.n);
    r.listen((w, e) => this.heard(w, e));
    this.next = r;
    if (r.n > 0) this.noteEnd(r); // a cut's
    this.follows(r);
    // What was found meanwhile was of the world this one replaces.
    this.needRebuild = false;
    this.queue = [];
    this.stuck = false;
    this.acts = this.acts.filter((a) => a.n <= r.n);
    const from = r.n;
    this.listen(from);
    // An order without a place is looked for in the entries from here on, unless some went by, or the list is another one.
    for (const x of this.sent) if (x.n === null && (x.seenTo < from || x.seenTo > s.head)) x.missed = true;
    this.giveUp(this.unknown.filter((x) => x.missed), false);
    for (;;) {
      this.run(r, 30);
      if (this.broken && !this.shown) this.show(r); // the world as far as it went
      if (this.closed || this.ended || this.broken) return true;
      if (this.needRebuild) return false;
      // As far as the server's list goes by its last word, or, with the stream known to be lost, went when it was asked; and
      // on for as long as the server is catching up itself.
      const caughtUp = !this.queue.length && r.n >= (this.down ? s.head : this.head) && this.state !== "catching-up" && (this.up || this.down);
      onProgress?.(caughtUp ? 1 : Math.min(0.99, (r.n - from) / Math.max(1, this.head - from)));
      if (caughtUp) break;
      if (this.queue.length) await pause();
      else await this.idle(1000, true);
    }
    // The server's list ends before the world on the page, or this one began past where that one stands while the two weren't known to be one list.
    if (this.shown && (r.n < this.stands || this.unsure)) this.foundOther();
    this.show(r);
    this.notOwn = false;
    return true;
  }
  /** Puts a world on the page. */
  private show(r: Replica): void {
    const back = this.shown && (this.otherList || r.n < this.r.n);
    this.made?.listen(null);
    this.made = r;
    this.next = null;
    this.otherList = false;
    this.unsure = false;
    this.shown = true;
    if (back) guard(() => this.onSetBack?.(true));
  }

  /** The world a rebuild starts from. */
  private async base(s: StartReply, bad: Map<string, number>): Promise<Replica> {
    if (!this.notOwn) {
      const own = await this.fromOwn(s);
      if (own) return own;
    }
    if (!s.cut) return Replica.fresh(this.info); // with every hour, its notes are whole
    let text: string;
    try {
      text = await this.link.cut(s.cut);
      const r = await Replica.fromCut(this.info, s.cut, text);
      notesBegin(r.w, s.cut.t);
      moneyBegins(r.w);
      return r;
    } catch (e) {
      if (e instanceof LinkError && e.why !== "damaged") throw e;
      // Bytes that didn't come whole, or a cut this page can't read: twice more, and then it can't go on.
      const n = (bad.get(s.cut.sha) ?? 0) + 1;
      bad.set(s.cut.sha, n);
      if (n >= 3) {
        this.broken = { at: s.cut.t, reason: (e as { message?: string } | null)?.message ?? String(e), reload: true };
        this.giveUp(this.unknown, false);
      }
      throw e;
    }
  }

  /** This browser's newest cut of a day the server has the same hash for; one that turns out to be spoiled is dropped. */
  private async fromOwn(s: StartReply): Promise<Replica | null> {
    if (!this.cuts) return null;
    let heads: CutHead[] = [];
    try {
      heads = (await this.cuts.list(CUT_WORLD)).filter((h) => this.isOurs(h)).sort((a, b) => b.t - a.t);
    } catch {
      /* no storage: none */
    }
    for (const h of heads) {
      const day = s.days.find((d) => d.t === h.t);
      if (!day || day.hash !== h.hash || day.rh !== h.rh) continue;
      // The stream goes back two game days, so with the server's cut more than a day newer this one may be out of its reach.
      if (s.cut && h.t < s.cut.t - DAY) continue;
      try {
        const cut = await this.cuts.get(h.key);
        const from = (cut as OwnCut | null)?.from;
        if (cut && from !== undefined) {
          const r = await Replica.fromCut(this.info, day, cut.text);
          notesBegin(r.w, from);
          return r;
        }
      } catch (e) {
        console.error(e);
      }
      await this.cuts.delete(h.key).catch(() => undefined);
    }
    return null;
  }

  private heard(w: World, e: GameEvent): void {
    if (this.replaying) {
      guard(() => this.onReplayed?.(w, e));
      return;
    }
    // One listener's error is its own: the others hear the event all the same.
    for (const l of this.events) guard(() => l(e));
  }

  /** Waits for at most `ms`; `early`: only until the stream brings something. The end of the session ends it either way. */
  private idle(ms: number, early: boolean): Promise<void> {
    return new Promise((done) => {
      const over = (): void => {
        clearTimeout(timer);
        this.wake = null;
        done();
      };
      const timer = setTimeout(over, ms);
      this.wake = () => {
        if (early || this.closed || this.ended) over();
      };
    });
  }
}

/** The server runs another version than this page: the page has to be loaded again. */
export class OtherVersion extends Error {
  constructor() {
    super("the server runs another version than this page");
    this.name = "OtherVersion";
  }
}

const fits = (s: StartReply, pageBuild: string | null): boolean =>
  s.v === WIRE_V && s.info.v === 1 && s.info.ruleset === RULESET && s.worldBuild === WORLD_BUILD && (pageBuild === null || s.pageBuild === pageBuild);

/**
 * Whether the list a day's mark is of can't be the one a world went by. `mine`: where that world ended the same day. Of a day
 * it hasn't come to, the entries between say it: the hours are among them, so fewer than those can't be, and exactly as many
 * are the hours alone, whose running hash is known. With more, the answer is no.
 */
function parted(r: Replica, mine: { n: number; rh: string } | undefined, d: DayMark): boolean {
  if (mine) return mine.n !== d.n || mine.rh !== d.rh;
  const hours = (d.t - r.w.t) / 60;
  if (hours <= 0 || r.broken) return false;
  if (d.n - r.n !== hours) return d.n - r.n < hours;
  let { rh } = r;
  for (let i = 1; i <= hours; i++) rh = rollHash(rh, [entryLine({ n: r.n + i, k: "hour", t: r.w.t + 60 * i })]);
  return rh !== d.rh;
}

/** The rest of the page gets a turn. */
const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** The page's own code, run beside the world's: what it throws is logged, and the world goes on. */
function guard(fn: () => void): void {
  try {
    fn();
  } catch (e) {
    console.error(e);
  }
}

/** An order's own id: 128 random bits. */
const newId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

import { createHash } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { RULESET } from "../../../web/src/game.js";
import { NAME_TAKEN, nameTaken } from "../../../web/src/names.js";
import { EngineError, Replica, worldText, type Applied } from "../../../web/src/shared/replica.js";
import { checkOrder, cutName, WIRE_V, type CutRef, type DayMark, type Entry, type HostState, type OrderAsk, type OrderReply, type RefusalCode, type ServerMsg } from "../../../web/src/shared/wire.js";
import { StoreError, type WorldStore } from "../store/types.js";
import { inWords, LONGEST_AWAY_MS, PLAYED_HOURS, resume, worldClock, type HourClock } from "./clock.js";
import { limits } from "./limits.js";
import type { Caller, HostOptions, WorldHost } from "./types.js";

/**
 * The server's own world. It keeps the list (the store's) and a replica of it: an order is added to the list, applied, and
 * answered with what the engine said, one at a time and in the order they came; an hour step is added when the clock has
 * passed the hour, before any order that came after it. Everything between an order's arrival and its answer runs without a
 * break, so nothing comes in between.
 *
 * What isn't in the list never happened, and what is in it always counts: whatever goes wrong, the world is made again from
 * the last cut and the entries since. That is how it starts, too. If it can't get past an entry in two tries it stops there,
 * and says so; it never ends the program. It stops, too, before a clock that has run far ahead of it: what it would skip and
 * play then can't be taken back.
 */

export interface Host extends WorldHost {
  /** Its state once it is no longer catching up: at once when it isn't. */
  ready(): Promise<HostState>;
  /** Looks at the clock and takes the hour steps that are due. The host does it by itself, at least every BEAT_MS. */
  beat(): void;
}

/** The longest the host goes without a look at the clock, so one that jumped (a machine that slept) is noticed. */
const BEAT_MS = 1_000;
/** How often every page hears that the server is still there. */
const TICK_MS = 15_000;
/** While it catches up, the world holds the program no longer than this at a time (and one step). */
const SLICE_MS = 50;
/** A step that took longer is logged. */
const SLOW_MS = 250;
/** How often the world is made at one entry before it stops there. */
const TRIES = 2;
/** The entries kept in memory for pages that lost their connection for a while, and how many are read from the store at once. */
const TAIL = 4_096;
const BATCH = 1_000;
/** The days' marks a page starts with. */
const DAYS_SHOWN = 8;
/** One kind of refusal of one account is logged once in this long. */
const REFUSED_MS = 60_000;

/** The refusals' words, in the engine's form: the page puts them after its own ("Couldn't send that order: "), so a small first letter, and no period at the end of a single sentence. */
const CATCHING_UP = "the world is catching up after a break. Try again in a moment.";
const STOPPED = "the world has stopped for repairs and isn't taking orders right now. Your company is saved just as it is.";
const CLOSING = "the game's server is shutting down, so it can't take orders right now. Try again in a few minutes.";
const UNANSWERED = "the server stopped before it could answer. Your order is saved, so don't send it again. It counts as soon as the world is back.";
const NO_COMPANY = "you don't have a company yet. Start one first, and then you can give it orders.";
const ONE_COMPANY = "you already have a company, and each player runs just one";
const NO_REASON = "the game couldn't carry out that order";

const sha256 = (x: string | Uint8Array): string => createHash("sha256").update(x).digest("hex");
const cutWords = (c: CutRef): string => `the cut of day ${c.day} by build ${c.worldBuild}`;
const words = (err: unknown): string => String((err as { message?: string } | null)?.message ?? err);
/** The clock is further ahead of the world than the host takes for time away. */
class ClockJump extends Error {}
const sameMark = (a: DayMark, b: DayMark): boolean => a.day === b.day && a.t === b.t && a.n === b.n && a.hash === b.hash && a.rh === b.rh;

/**
 * Opens the store's world and starts it: the host is there at once, catching up, and takes orders when its state is "open"
 * (`ready` waits for that). Throws when the store holds no world, or one of other rules than this build's.
 */
export async function openHost(store: WorldStore, o: HostOptions): Promise<Host> {
  const info = store.info();
  if (!info) throw new Error("there is no world here to open");
  if (info.ruleset !== RULESET) throw new Error(`the world ${info.world} runs on the rules ${info.ruleset}, and this build has ${RULESET}`);
  if (!Number.isInteger(o.opensAt) || o.opensAt < 0 || o.opensAt % 60 !== 0) throw new Error(`a world opens at a whole hour from minute 0 on, not at ${o.opensAt}`);
  if (o.longestAwayMs !== undefined && !(o.longestAwayMs >= 0)) throw new Error(`the longest time away is a number of milliseconds, not ${o.longestAwayMs}`);
  // The page's records, so a cut holds the month books. Loaded here: they reach the page's pictures, which a program that
  // isn't bundled has to be told how to load first.
  const { hearRecords } = await import("../../../web/src/hear.js");
  const { build, log, opensAt, accept = [], longestAwayMs = LONGEST_AWAY_MS } = o;
  const now = o.now ?? Date.now;

  let state: HostState = "catching-up";
  let why: string | null = null;
  /** What is catching up, while something is. */
  let job: Promise<void> | null = null;
  let closing = false;
  let closed: Promise<void> | null = null;
  const pages = new Set<(m: ServerMsg) => void>();

  /** The world, from the first load on; none while it is made again. */
  let r: Replica | null = null;
  /** The minute it stands at, and its clock. */
  let minute = store.days(1)[0]?.t ?? 0;
  let clock: HourClock = worldClock(info.epochMs, info.msPerGameHour);
  /** The last entries applied, and the last one the pages were told of. */
  let tail: Entry[] = [];
  let told = store.head();
  /** The entry that ended the last game day: this day's are the ones after it. */
  let dayFrom = 0;
  /** The last day's end that has no cut yet. */
  let ended: { mark: DayMark; text: string } | null = null;
  /** The cuts that couldn't be used, and those whose bytes were read back whole: a page is given only one of these. */
  const spoiled = new Set<string>();
  const sound = new Set<string>();
  /** While the list is replayed, the marks its days have already. */
  let known = new Map<number, DayMark>();
  /** The furthest entry the world couldn't get past, and how often. */
  let stuck = { n: -1, tries: 0 };
  /** An hour step in the list that the engine threw on: the pages aren't given it until the world has taken it. */
  let held: number | null = null;
  /** The latest real time the host stood at: the world's own, at a start, and then each look at the clock. */
  let stood = -Infinity;
  /** The time ahead is taken as it is, at the first look only. */
  let acceptGap = o.acceptGap === true;
  let headMs: number | null = null;
  let stepMs: number | null = null;

  const rules = limits((account) => store.countSince(account, dayFrom));
  const refusedAt = new Map<string, number>();

  // --- What the pages are told ----------------------------------------------------------------------------------------------

  const tell = (m: ServerMsg): void => {
    for (const fn of [...pages]) {
      try {
        fn(m);
      } catch (err) {
        log.error("telling a page", err);
      }
    }
  };
  const setState = (to: HostState, because: string | null = null): void => {
    why = because;
    if (state === to) return;
    state = to;
    log.write("state", { state, why, n: r?.n, minute });
    tell({ m: "state", state });
  };
  /** The last entry a page may have. */
  const last = (): number => (held === null ? store.head() : held - 1);
  /** Whether a cut's bytes are there whole. They are read once. */
  const reads = (c: CutRef): boolean => {
    if (sound.has(c.sha)) return true;
    try {
      store.cutBody(c);
      sound.add(c.sha);
      return true;
    } catch (err) {
      if (err instanceof StoreError && err.fault === "damaged") spoiled.add(c.sha);
      log.error(cutWords(c), err);
      return false;
    }
  };
  /** This build's newest cut that can be read, for a page to start from. */
  const newestCut = (): CutRef | null => store.cuts().find((c) => c.worldBuild === build && c.n <= last() && !spoiled.has(c.sha) && reads(c)) ?? null;

  // --- The world, entry by entry --------------------------------------------------------------------------------------------

  const world = (): Replica => {
    if (!r) throw new Error("the world isn't there yet");
    return r;
  };

  /** Applies an entry of the list, and tells the pages when it is new to them. */
  const take = (e: Entry): Applied => {
    const done = world().apply(e);
    if (held === e.n) held = null;
    tail.push(e);
    if (tail.length > 2 * TAIL) tail = tail.slice(-TAIL);
    if (done.k === "hour") minute = done.t;
    if (done.k === "clock") clock = worldClock(world().epochMs, info.msPerGameHour);
    if (e.n > told) {
      told = e.n;
      tell({ m: "entry", e });
    }
    return done;
  };

  /** Marks the game day that just ended. When the day has its mark already, this world has to have come to the same one. */
  const markDay = (day: number): void => {
    const at = world();
    const text = at.cutText();
    const mark: DayMark = { day, t: at.w.t, n: at.n, hash: sha256(worldText(text)), rh: at.rh };
    const was = known.get(day);
    if (!was) store.addDay(mark);
    else if (!sameMark(was, mark)) throw new Error(`day ${day} doesn't come out as it did: ${was.rh === mark.rh ? "this build makes another world of the same list" : "the list isn't the one it was"}`);
    ended = { mark, text };
    dayFrom = at.n;
    rules.newDay();
    if (!was) log.write("day", { day, n: mark.n, hash: mark.hash });
  };

  /** Keeps the last day's end as this build's cut, when it has none that late, and tells the pages. */
  const keepCut = (): void => {
    if (!ended) return;
    const { mark, text } = ended;
    ended = null;
    if (store.cuts().some((c) => c.worldBuild === build && c.day >= mark.day && !spoiled.has(c.sha))) return;
    // One name is always the same bytes, so a cut that takes a spoiled one's place is packed another way.
    const pack = (level: number): { gz: Uint8Array; sha: string } => {
      const gz = new Uint8Array(gzipSync(text, { level }));
      return { gz, sha: sha256(gz) };
    };
    let { gz, sha } = pack(6);
    for (const level of [9, 1]) if (spoiled.has(sha)) ({ gz, sha } = pack(level));
    const cut: CutRef = { ...mark, sha, bytes: gz.length, url: `/api/cut/${cutName({ day: mark.day, sha })}`, worldBuild: build };
    store.addCut(cut, gz);
    log.write("cut", { day: mark.day, bytes: cut.bytes, chars: text.length });
    tell({ m: "day", d: mark, cut });
  };

  /** Adds an entry of the server's own to the list, and applies it. */
  const add = (e: Entry): Applied => {
    store.append(e);
    headMs = now();
    return take(e);
  };

  /** One hour step, and the day's end when it is one. */
  const step = (): void => {
    const from = performance.now();
    const done = add({ n: world().n + 1, k: "hour", t: minute + 60 });
    if (done.k === "hour" && done.day !== null) {
      markDay(done.day);
      keepCut();
    }
    stepMs = performance.now() - from;
    if (stepMs > SLOW_MS) log.write("slow-step", { minute, ms: Math.round(stepMs) });
  };

  // --- Starting, catching up, and starting again ----------------------------------------------------------------------------

  let sliceEnd = 0;
  /** Lets the program's other work in when a slice's time is up. Ends the job when the host is closing. */
  const breathe = async (): Promise<void> => {
    if (performance.now() >= sliceEnd) {
      await new Promise<void>((go) => setImmediate(go));
      sliceEnd = performance.now() + SLICE_MS;
    }
    if (closing) throw new Error("the host is closing");
  };

  /** The world as the newest cut that can be used holds it, this build's own first of one day's; null when there is none. */
  const fromCut = async (): Promise<Replica | null> => {
    const cuts = store.cuts().filter((c) => c.worldBuild === build || accept.includes(c.worldBuild));
    cuts.sort((a, b) => b.day - a.day || Number(b.worldBuild === build) - Number(a.worldBuild === build));
    for (const cut of cuts) {
      if (spoiled.has(cut.sha)) continue;
      const mark = known.get(cut.day);
      try {
        if (!mark || !sameMark(mark, cut) || cut.n > store.head()) throw new Error("it isn't of a day in this list");
        const at = await Replica.fromCut(info, mark, gunzipSync(store.cutBody(cut)).toString("utf8"), { build, accept });
        if (cut.worldBuild !== build) ended = { mark, text: at.cutText() }; // kept as this build's own when the list is through
        return at;
      } catch (err) {
        spoiled.add(cut.sha);
        log.error(cutWords(cut), err);
      }
    }
    return null;
  };

  /** The world from its last cut and the entries since, or from the first entry. */
  const load = async (): Promise<void> => {
    const from = performance.now();
    r = null;
    tail = [];
    ended = null;
    await breathe();
    // At least 24 entries a day: this asks for every mark there is.
    known = new Map(store.days(Math.ceil(store.head() / 24) + 1).map((d) => [d.day, d]));
    r = (await fromCut()) ?? Replica.fresh(info, build);
    r.listen(hearRecords);
    minute = r.w.t;
    clock = worldClock(r.epochMs, info.msPerGameHour);
    dayFrom = r.n;
    rules.newDay();
    const start = r.n;
    const head = store.head();
    for (let batch = store.read(r.n, BATCH); batch.length; batch = store.read(r.n, BATCH)) {
      for (const e of batch) {
        const done = take(e);
        if (done.k === "hour" && done.day !== null) markDay(done.day);
        if (e.k === "order" && e.n === head) answerLast(e, done);
        await breathe();
      }
    }
    known = new Map();
    keepCut();
    stood = Math.max(stood, standsAt(minute));
    log.write("loaded", { world: info.world, build, from: start, n: r.n, minute, ms: Math.round(performance.now() - from) });
  };

  /** The last order's answer isn't written until another entry is: a program that stopped before that left it with none. */
  const answerLast = (e: Extract<Entry, { k: "order" }>, done: Applied): void => {
    try {
      store.answer(e.n, replyTo(e, done));
    } catch (err) {
      if (!(err instanceof StoreError && err.fault === "order")) throw err; // it has its answer
    }
  };

  /** The real time at which it is the game minute `t`. */
  const standsAt = (t: number): number => clock.dueAt(t) - info.msPerGameHour;
  /** The real time, `ms`, as the host goes by it: throws when it is too far ahead of where the host last stood. */
  const look = (ms = now()): number => {
    const ahead = ms - Math.max(stood, standsAt(opensAt)); // up to the opening the world is being made, and isn't away
    if (ahead > longestAwayMs && !acceptGap) {
      throw new ClockJump(`the clock is ${inWords(ahead)} ahead of where the world last stood. More than ${inWords(longestAwayMs)} is neither skipped nor played until someone says so: set the clock right, or start the world again and accept the gap`);
    }
    acceptGap = false;
    stood = Math.max(stood, ms);
    return ms;
  };

  /** The hours the world missed: the ones that make it, all of them; then clock.ts resume's. */
  const catchUp = async (): Promise<void> => {
    while (clock.hoursDue(minute, look()) > 0 && minute < opensAt) {
      step();
      await breathe();
    }
    // Asked again before each step: the machine may sleep while the hours are played, and that is time away too.
    for (let first = true; ; first = false) {
      const { epochMs, blocksSkipped, hoursToPlay } = resume(info, world().epochMs, minute, look());
      if (blocksSkipped > 0 || (first && hoursToPlay > 1)) log.write("away", { minute, daysSkipped: blocksSkipped, hoursToPlay });
      if (blocksSkipped > 0) add({ n: world().n + 1, k: "clock", epochMs });
      if (hoursToPlay === 0) return;
      step();
      await breathe();
    }
  };

  /** Catches up, the world made again first when `again`; the state is "open" at the end, or "stopped". */
  const begin = (again: boolean): void => {
    setState("catching-up");
    const run = async (): Promise<void> => {
      for (let reload = again; ; reload = true) {
        try {
          if (reload) await load();
          await catchUp();
          return setState("open");
        } catch (err) {
          if (closing || !anotherTry(err)) return;
        }
      }
    };
    const mine: Promise<void> = run().finally(() => {
      if (job === mine) job = null;
    });
    job = mine;
  };

  /** What threw is logged, and whether the world is made again. If not, it has stopped: the disk failed, or it got no further than the last time. */
  const anotherTry = (err: unknown): boolean => {
    if (err instanceof ClockJump) {
      setState("stopped", err.message);
      return false;
    }
    log.error("the world", err);
    const n = err instanceof EngineError ? err.n : (r?.n ?? -1) + 1;
    if (err instanceof EngineError) {
      held = err.n;
      told = Math.min(told, held - 1);
    }
    if (n > stuck.n) stuck = { n, tries: 1 };
    else stuck.tries++;
    const disk = err instanceof StoreError && err.fault === "disk";
    if (!disk && stuck.tries < TRIES) return true;
    setState("stopped", disk ? `the disk failed: ${words(err)}` : words(err));
    return false;
  };

  /** Something threw while the world was open: it is made again, or it has stopped. */
  const trouble = (err: unknown): void => {
    if (anotherTry(err)) begin(true);
  };

  /** The hour steps due by `ms`, taken. False when the world takes no orders. */
  const inStep = (ms: number): boolean => {
    if (closing || state !== "open") return false;
    try {
      const due = clock.hoursDue(minute, look(ms));
      if (due > PLAYED_HOURS) {
        begin(false); // the program was held for a long while: that is time away
        return false;
      }
      for (let i = 0; i < due; i++) step();
      return true;
    } catch (err) {
      trouble(err);
      return false;
    }
  };

  // --- Orders ---------------------------------------------------------------------------------------------------------------

  const replyTo = (e: Extract<Entry, { k: "order" }>, done: Applied): OrderReply =>
    done.k === "order" && done.ok ? { ok: true, n: e.n, at: e.at } : { ok: false, code: "engine", reason: (done.k === "order" && done.reason) || NO_REASON, n: e.n, at: e.at };

  const noteRefusal = (who: Caller, code: RefusalCode): void => {
    const key = `${who.account} ${code}`;
    const ms = now();
    if (Math.abs(ms - (refusedAt.get(key) ?? -Infinity)) < REFUSED_MS) return;
    refusedAt.set(key, ms);
    log.write("refused", { account: who.account, code });
  };
  const refuse = (who: Caller, code: RefusalCode, reason: string): OrderReply => {
    noteRefusal(who, code);
    return { ok: false, code, reason };
  };
  const refuseClosed = (who: Caller): OrderReply => refuse(who, "closed", closing ? CLOSING : state === "stopped" ? STOPPED : CATCHING_UP);

  /**
   * The answer to the order that is entry `n` and has none: the world is being made again, and its answer with it. When the
   * world stops short of that, the refusal has the entry's number, since the order counts.
   */
  const lateAnswer = async (who: Caller, cid: string, n: number): Promise<OrderReply> => {
    while (job) await job;
    const r = closing ? null : store.byCid(who.account, cid)?.r;
    return r ?? { ...refuse(who, "closed", UNANSWERED), n };
  };

  /** An order from its arrival to its answer, without a break; a promise only when its answer has to wait for the world. */
  const place = (who: Caller, raw: OrderAsk): OrderReply | Promise<OrderReply> => {
    if (closing) return refuseClosed(who);
    const got = checkOrder(raw);
    if (!got.ok) return refuse(who, "shape", got.reason);
    const { cid, a, as } = got.ask;
    // An order sent again has the answer it had, whatever state the world is in now.
    const seen = store.byCid(who.account, cid);
    if (seen) return seen.r ?? lateAnswer(who, cid, seen.n);
    // One reading of the clock: the hour the order falls in is the one the world stands at once the steps due by then are taken.
    const ms = now();
    if (!inStep(ms)) return refuseClosed(who);
    const over = rules.over(who.account, a, ms);
    if (over !== null) return refuse(who, "rate", over);
    const has = world().companies.has(who.player);
    if (a.type === "join" ? has : !has) return a.type === "join" ? refuse(who, "one-company", ONE_COMPANY) : refuse(who, "no-company", NO_COMPANY);
    // A company's name is checked against the world as it stands now, before the join has an entry.
    if (a.type === "join" && nameTaken(world().w, a.name)) return refuse(who, "shape", NAME_TAKEN);
    const e: Entry = { n: world().n + 1, k: "order", at: Math.max(minute, Math.floor(clock.minute(ms))), p: who.player, ...(as ? { as } : {}), a };
    try {
      store.append(e, { account: who.account, cid, wallMs: ms });
    } catch (err) {
      trouble(err);
      return refuseClosed(who);
    }
    // From here on the order counts, whatever happens.
    headMs = ms;
    rules.took(who.account, a, ms);
    try {
      const reply = replyTo(e, take(e));
      store.answer(e.n, reply);
      if (!reply.ok) noteRefusal(who, reply.code);
      return reply;
    } catch (err) {
      trouble(err);
      return lateAnswer(who, cid, e.n);
    }
  };
  const order: WorldHost["order"] = async (who, raw) => {
    try {
      return await place(who, raw);
    } catch (err) {
      // The store couldn't be read. (While the world is being made, that is for the one who makes it to find.)
      if (state === "open") trouble(err);
      else log.error("an order", err);
      return refuseClosed(who);
    }
  };

  // --- The clock's own look -------------------------------------------------------------------------------------------------

  const beat = (): void => void inStep(now());
  let timer: NodeJS.Timeout;
  const wait = (): void => {
    if (closing) return;
    const next = state === "open" ? clock.dueAt(minute) - now() : BEAT_MS;
    timer = setTimeout(() => (beat(), wait()), Math.max(1, Math.min(BEAT_MS, Math.ceil(next))));
  };
  const ticks = setInterval(() => tell({ m: "tick", n: last(), nowMs: now() }), TICK_MS);

  begin(true);
  wait();

  return {
    order,
    start: async (who) => ({
      v: WIRE_V,
      info,
      worldBuild: build,
      me: { player: who.player },
      nowMs: now(),
      head: last(),
      cut: newestCut(),
      days: store.days(DAYS_SHOWN),
      state,
    }),
    after: async (n, limit) => {
      const to = last();
      // Ahead of the list: it was put back from a copy, and the page's entries aren't its own.
      if (n > to) return "too-far";
      // Before the last two whole game days, a page has less to do from a cut, when there is one further on.
      const days = store.days(3);
      if (days.length === 3 && n < days[0]!.n && (newestCut()?.n ?? 0) > n) return "too-far";
      const most = Math.max(0, Math.min(limit, to - n));
      const first = tail[0]?.n;
      if (first !== undefined && first <= n + 1 && tail[tail.length - 1]!.n === to) return tail.slice(n + 1 - first, n + 1 - first + most);
      return store.read(n, most);
    },
    stands: () => ({ m: "state", state, n: last() }),
    subscribe: (fn) => {
      const page = (m: ServerMsg): void => fn(m); // one listener subscribed twice is two
      pages.add(page);
      return () => void pages.delete(page);
    },
    status: () => ({
      state,
      why,
      minute,
      lagMs: Math.max(0, now() - clock.dueAt(minute)),
      head: store.head(),
      headMs,
      cutDay: store.newestCut(build)?.day ?? null,
      companies: r?.companies.size ?? 0,
      stepMs,
    }),
    ready: async () => {
      while (job) await job;
      return state;
    },
    beat,
    stop: () => {
      closing = true;
      return (closed ??= (async () => {
        await new Promise<void>((go) => setImmediate(go)); // a listener may ask for it in the middle of a step
        clearTimeout(timer);
        clearInterval(ticks);
        while (job) await job; // it ends at its next breath
        pages.clear();
        state = "stopped";
        why = "the server closed it";
        log.write("closed", { world: info.world, n: store.head(), minute });
        store.close(); // the last order's answer is written with it
      })());
    },
  };
}

import { gunzipSync, gzipSync } from "node:zlib";
import { GAME_RUN_LEVERS } from "@lanes/config";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { markOf, Replica } from "../../web/src/shared/replica.js";
import { cutName, type CutRef, type DayMark, type Entry, type ServerMsg } from "../../web/src/shared/wire.js";
import { setPageLevers } from "../../web/test/gamerun.js";
import { openLog } from "../src/log.js";
import { shaOf } from "../src/store/files.js";
import { memoryStore, type MemoryStore } from "../src/store/memory.js";
import { openHost, type Host } from "../src/world/host.js";
import type { HostOptions } from "../src/world/types.js";
import { fakeClock, play, PLAYERS, smallWorld, type FakeClock } from "./kit.js";

/**
 * The outage rule, from the player's side: how much of an outage a busy world plays, how much it skips, and that nothing is
 * charged, late or missed in what it skips. The clock stands still until a test moves it.
 *
 * The world is one of the game's companies and six players, with trucks that break down often, so loads come late, and
 * contracts whose players never answer, so each board round has missed ones.
 */

const LEVERS = {
  ...GAME_RUN_LEVERS,
  "contracts.direct.enabled": false,
  "contracts.offerShareOfLocals": 4,
  "contracts.loadsPerWeek": [14, 14],
  "contracts.newcomerBoost": 100,
  "breakdowns.per1000MiNew": 0.3,
  "breakdowns.delayHours": [24, 60],
};
const INFO = smallWorld({ world: "outage" });
/** Real milliseconds in a game minute, and in a real hour; game minutes in a game day. */
const MIN = INFO.msPerGameHour / 60;
const REAL_HOUR = 3_600_000;
const DAY = 1_440;
/** The hours of the board rounds. */
const ROUNDS = [6, 18];

let back: () => void;
/** Eight busy days and most of a ninth: the entries, each day's mark, and each day's cut. */
let list: Entry[];
let marks: DayMark[];
let cuts: { ref: CutRef; gz: Uint8Array }[];

beforeAll(async () => {
  back = setPageLevers(LEVERS);
  const r = Replica.fresh(INFO, "b1");
  const texts: string[] = [];
  const each = (e: Entry): void => void (e.k === "hour" && e.t % DAY === 0 && texts.push(r.cutText()));
  list = play(r, { hours: 7 * 24, perDay: 8, each });
  // The week's contract offers: the players sign theirs, and never answer a tender.
  for (const p of PLAYERS) {
    for (const c of r.w.contracts.filter((k) => k.carrierId === r.companies.get(p) && k.status === "offered")) {
      const e: Entry = { n: r.n + 1, k: "order", at: r.w.t, p, a: { type: "accept_contract", contractId: c.id } };
      r.apply(e);
      list.push(e);
    }
  }
  list.push(...play(r, { hours: 24 + 18, perDay: 8, each }));
  marks = await Promise.all(texts.map(markOf));
  cuts = texts.map((text, i) => {
    const gz = new Uint8Array(gzipSync(text, { level: 1 }));
    const sha = shaOf(gz);
    return { ref: { ...marks[i]!, sha, bytes: gz.length, url: `/api/cut/${cutName({ day: marks[i]!.day, sha })}`, worldBuild: "b1" }, gz };
  });
}, 120_000);
afterAll(() => back());

const hosts: Host[] = [];
afterEach(async () => void (await Promise.all(hosts.splice(0).map((h) => h.stop()))));
type Said = { event: string; [k: string]: unknown };
async function open(store: MemoryStore, clock: FakeClock, over: Partial<HostOptions> & { said?: Said[] } = {}): Promise<Host> {
  const { said, ...o } = over;
  const h = await openHost(store, { now: clock.now, build: "b1", opensAt: 0, log: openLog({ echo: (l) => void said?.push(JSON.parse(l) as Said) }), ...o });
  hosts.push(h);
  return h;
}

/** The world as a server that stopped at the game minute `at` left it. */
function stoppedAt(at: number): MemoryStore {
  const s = memoryStore();
  s.create(INFO);
  for (const e of list) {
    if ((e.k === "hour" ? e.t : e.k === "order" ? e.at : 0) > at) break;
    s.append(e, e.k === "order" ? { account: PLAYERS.indexOf(e.p) + 1, cid: `cid-of-${e.n}`, wallMs: e.at * MIN } : undefined);
  }
  for (const m of marks) if (m.t <= at) s.addDay(m);
  for (const c of cuts) if (c.ref.t <= at) s.addCut(c.ref, c.gz);
  return s;
}
const all = (s: MemoryStore): Entry[] => s.read(0, 1e6);

type Kind = "bill" | "late" | "missed";
interface Event {
  kind: Kind;
  /** The end of the game hour it was charged, late or missed in, and the real time from which it was that hour. */
  t: number;
  realMs: number;
  what: string;
}
/**
 * A plain replay of a list, from its first entry on or from a cut: each day's mark, and every bill a company was charged,
 * load that came late and contract that was missed. A clock entry has to leave the world as it is, to the last figure.
 */
async function replay(entries: readonly Entry[], r = Replica.fresh(INFO, "b1")): Promise<{ marks: DayMark[]; events: Event[] }> {
  const { w } = r;
  const events: Event[] = [];
  let hour = w.t;
  const add = (kind: Kind, what: string): void => void events.push({ kind, t: hour, realMs: r.epochMs + (hour - 60) * MIN, what });
  const post = w.ledger.post.bind(w.ledger);
  w.ledger.post = (t, from, to, fd, ref, mode) => {
    if (from.startsWith("co:") && to.startsWith("sink:")) add("bill", `${from} ${to} ${fd} ${ref}`);
    return post(t, from, to, fd, ref, mode);
  };
  const late = (): number => w.companies.reduce((sum, c) => sum + c.late + (c.failed ?? 0), 0);
  const missed = (): number => w.contracts.reduce((sum, c) => sum + c.tendered - c.accepted, 0);
  const whole = (): string => JSON.stringify([w.t, w.round, w.companies, w.contracts, [...w.loads], w.trucks, events.length]);
  let was = [late(), missed()];
  const texts: string[] = [];
  for (const e of entries) {
    if (e.k === "hour") hour = e.t;
    const before = e.k === "clock" ? whole() : "";
    const done = r.apply(e);
    if (e.k === "clock") expect(whole() === before).toBe(true);
    const now = [late(), missed()];
    for (let i = was[0]!; i < now[0]!; i++) add("late", "");
    for (let i = was[1]!; i < now[1]!; i++) add("missed", "");
    was = now;
    if (done.k === "hour" && done.day !== null) texts.push(r.cutText());
  }
  return { marks: await Promise.all(texts.map(markOf)), events };
}

/** The list as it would be had the server never stopped, and nobody given an order meanwhile: the same, with no clock entry. */
const unbroken = (entries: readonly Entry[]): Entry[] => entries.filter((e) => e.k !== "clock").map((e, i) => ({ ...e, n: i + 1 }));

/** What a world did when it came back: the hours it played and the days it skipped, and its entries from the stop on. */
const after = (s: MemoryStore, from: number): { hours: number; days: number; entries: Entry[] } => {
  const entries = all(s).slice(from);
  let epochMs = INFO.epochMs;
  let days = 0;
  for (const e of entries) if (e.k === "clock") [days, epochMs] = [days + (e.epochMs - epochMs) / (DAY * MIN), e.epochMs];
  return { hours: entries.filter((e) => e.k === "hour").length, days, entries };
};

/** Plays a world that is open on, live, to the end of its game day, so the day has its mark. */
function toMidnight(h: Host, clock: FakeClock): void {
  clock.addMinutes(DAY - (h.status().minute % DAY));
  h.beat();
  expect(h.status().minute % DAY).toBe(0);
}

/**
 * Holds what came of an outage: the list is the one it was, then only clock entries and hour steps; the days come out the
 * same in a plain replay; the world is the one it would have been with no outage; and nothing is charged, late or missed at
 * a real time that was skipped. Gives the events of the hours after the stop.
 */
async function check(s: MemoryStore, before: Entry[], ends: DayMark[], from: "first entry" | "last cut" = "first entry"): Promise<Event[]> {
  const got = all(s);
  expect(got.slice(0, before.length)).toEqual(before);
  expect(new Set(got.slice(before.length).map((e) => e.k))).not.toContain("order");
  const stop = before.filter((e) => e.k === "hour").at(-1)!.t;
  // The last cut before the stop, if there is one: where the world with no outage is played from, and some of the plain replays.
  const cut = cuts.filter((c) => ends.some((d) => d.day === c.ref.day && d.hash === c.ref.hash)).at(-1);
  const start = async (): Promise<Replica> => (cut ? Replica.fromCut(INFO, cut.ref, gunzipSync(cut.gz).toString("utf8"), { build: "b1" }) : Replica.fresh(INFO, "b1"));
  const n = cut?.ref.n ?? 0;
  const plain = from === "first entry" ? await replay(got) : await replay(got.slice(n), await start());
  expect(s.days(99).slice(from === "first entry" ? 0 : ends.length)).toEqual(plain.marks);
  expect(s.days(99).length).toBeGreaterThan(ends.length);
  const never = await replay(unbroken(got).slice(n), await start());
  const days = (all: DayMark[]): unknown[] => all.filter((m) => m.t > stop).map((m) => [m.day, m.t, m.hash]);
  expect(days(plain.marks)).toEqual(days(never.marks));
  const what = (all: Event[]): unknown[] => all.filter((x) => x.t > stop).map((x) => [x.kind, x.t, x.what]);
  expect(what(plain.events)).toEqual(what(never.events));

  // Each clock entry skips the real time from where the world stood to where it stands now.
  const skipped: [number, number][] = [];
  let epochMs = INFO.epochMs;
  let t = 0;
  for (const e of got) {
    if (e.k === "hour") t = e.t;
    if (e.k !== "clock") continue;
    expect((e.epochMs - epochMs) % (DAY * MIN)).toBe(0); // whole days: the board rounds keep their real times
    skipped.push([epochMs + t * MIN, e.epochMs + t * MIN]);
    epochMs = e.epochMs;
  }
  expect(plain.events.filter((x) => skipped.some(([from, to]) => x.realMs >= from && x.realMs < to))).toEqual([]);
  return plain.events.filter((x) => x.t > stop);
}
const count = (events: Event[], kind: Kind, to = Infinity): number => events.filter((x) => x.kind === kind && x.t <= to).length;

/** 13:20 of the world's day 8, in the middle of a day, and 17:59 of it, the minute before a board round. */
const MIDDAY = 8 * DAY + 13 * 60 + 20;
const BEFORE_ROUND = 8 * DAY + 17 * 60 + 59;

describe("an outage", () => {
  const CASES: [name: string, at: number, realHours: number, hours: number, days: number][] = [
    ["3 real hours: 12 game hours are played", MIDDAY, 3, 12, 0],
    ["7.5 real hours: one day is skipped and 6 hours are played", MIDDAY, 7.5, 6, 1],
    ["12 real hours: one day is skipped and 24 hours are played", MIDDAY, 12, 24, 1],
    ["6 real hours, exactly 24 game hours: all are played", MIDDAY, 6, 24, 0],
    ["6 real hours and a quarter, one game hour more: a day is skipped and one hour is played", MIDDAY, 6.25, 1, 1],
    ["3 real hours from the minute before a board round", BEFORE_ROUND, 3, 12, 0],
    ["7.5 real hours from the minute before a board round", BEFORE_ROUND, 7.5, 6, 1],
    ["exactly 24 game hours from the minute before a board round", BEFORE_ROUND, 6, 24, 0],
    ["that and the one minute to the round", BEFORE_ROUND, 6 + 1 / 240, 1, 1],
    ["3 real days, the longest it takes without a word, counted from the hour the world stood at", MIDDAY - 20, 72, 24, 11],
  ];
  it.each(CASES)("of %s", async (_name, at, realHours, hours, days) => {
    const store = stoppedAt(at);
    const before = all(store);
    const ends = store.days(99);
    const stood = Math.floor(at / 60) * 60;
    const clock = fakeClock(at * MIN + realHours * REAL_HOUR);
    const h = await open(store, clock);
    expect(await h.ready()).toBe("open");
    const got = after(store, before.length);
    expect([got.hours, got.days]).toEqual([hours, days]);
    // The days first, in one entry, and then the hours, each in its turn.
    expect(got.entries.map((e) => (e.k === "hour" ? e.t : e.k))).toEqual([...(days ? ["clock"] : []), ...Array.from({ length: hours }, (_, i) => stood + (i + 1) * 60)]);
    expect(h.status()).toMatchObject({ state: "open", minute: stood + hours * 60, lagMs: 0 });

    const caughtUp = stood + hours * 60;
    toMidnight(h, clock);
    // The three plain cases from the first entry on, the edges from the day before the stop.
    const events = await check(store, before, ends, at === MIDDAY && [3, 7.5, 12].includes(realHours) ? "first entry" : "last cut");
    // What is due in the hours it plays falls due in them, and so the check above has something to look at.
    expect(count(events, "bill", caughtUp)).toBeGreaterThan(0);
    const rounds = Array.from({ length: hours }, (_, i) => stood + (i + 1) * 60).filter((t) => ROUNDS.includes((t % DAY) / 60)).length;
    expect(events.filter((x) => x.kind === "missed" && x.t <= caughtUp).every((x) => ROUNDS.includes((x.t % DAY) / 60))).toBe(true);
    if (hours >= 12) expect(rounds).toBeGreaterThan(0);
    if (rounds > 0) expect(count(events, "missed", caughtUp)).toBeGreaterThan(0);
    if (hours === 24) expect(count(events, "late", caughtUp)).toBeGreaterThan(0);
  }, 60_000);

  it("over the week's last midnight: the week's bills come once, at their own game time, and not in the day that is skipped", async () => {
    const at = 6 * DAY + 13 * 60 + 20;
    const store = stoppedAt(at);
    const before = all(store);
    const clock = fakeClock(at * MIN + 12 * REAL_HOUR);
    const h = await open(store, clock);
    await h.ready();
    expect(after(store, before.length)).toMatchObject({ hours: 24, days: 1 });
    toMidnight(h, clock);
    const events = await check(store, before, marks.slice(0, 6));
    const weekly = events.filter((x) => /sink:(insurance|yard) /.test(x.what));
    expect(weekly.length).toBeGreaterThan(50);
    expect(new Set(weekly.map((x) => x.t))).toEqual(new Set([7 * DAY]));
    expect(new Set(weekly.map((x) => x.what)).size).toBe(weekly.length);
    // One game day of real time later than they would have been.
    expect(weekly[0]!.realMs).toBe((8 * DAY - 60) * MIN);
  }, 60_000);

  it("and a second one while the world catches up: the rule is applied again to what is missed then", async () => {
    const at = MIDDAY;
    // Five real hours down: 20 hours to play. After the fifth, the machine sleeps.
    for (const [sleep, hours, days] of [[2, 5 + 23, 0], [2.5, 5 + 1, 1], [10, 5 + 7, 2]] as const) {
      const store = stoppedAt(at);
      const before = all(store);
      const clock = fakeClock(at * MIN + 5 * REAL_HOUR);
      const h = await open(store, clock);
      h.subscribe((m) => void (m.m === "entry" && m.e.n === before.length + 5 && clock.add(sleep * REAL_HOUR)));
      expect(await h.ready()).toBe("open");
      const got = after(store, before.length);
      expect([sleep, got.hours, got.days]).toEqual([sleep, hours, days]);
      expect(got.entries.findIndex((e) => e.k === "clock")).toBe(days ? 5 : -1);
      expect(h.status().lagMs).toBe(0);
      toMidnight(h, clock);
      await check(store, before, store.days(99).slice(0, 8), "last cut");
    }
  }, 120_000);

  it("of more than three real days: the world stays stopped and nothing is written, until one start is told to take the gap", async () => {
    for (const [realHours, hours, days] of [[72 + 1 / 60, 24, 11], [30 * 24 + 0.25, 1, 120]] as const) {
      const store = stoppedAt(MIDDAY);
      const before = all(store);
      const had = [before, store.days(99), store.cuts()];
      // The gap is counted from the hour the world stood at, 20 minutes of the game before it stopped.
      const clock = fakeClock((MIDDAY - 20) * MIN + realHours * REAL_HOUR);
      for (let i = 0; i < 2; i++) {
        const said: Said[] = [];
        const h = await open(store.crashed(), clock, { said });
        const heard: ServerMsg[] = [];
        h.subscribe((m) => void heard.push(m));
        expect(await h.ready()).toBe("stopped");
        clock.add(REAL_HOUR);
        h.beat();
        clock.add(-REAL_HOUR);
        expect(h.status()).toMatchObject({ state: "stopped", why: expect.stringContaining("ahead of where the world last stood"), minute: MIDDAY - 20, head: before.length });
        expect(heard).toEqual([{ m: "state", state: "stopped" }]);
        expect(said.map((l) => l.event)).not.toContain("away");
      }
      const refused = store.crashed();
      const no = await open(refused, clock);
      await no.ready();
      await no.stop();
      expect([all(refused), refused.days(99), refused.cuts()]).toEqual(had);

      const taken = refused.crashed();
      const h = await open(taken, clock, { acceptGap: true });
      expect(await h.ready()).toBe("open");
      const got = after(taken, before.length);
      expect([realHours, got.hours, got.days]).toEqual([realHours, hours, days]);
      toMidnight(h, clock);
      await check(taken, before, store.days(99), "last cut");
      // It was one start's word: the next jump stops the world again.
      const head = taken.head();
      clock.add(80 * REAL_HOUR);
      h.beat();
      expect([h.status().state, taken.head()]).toEqual(["stopped", head]);
    }
  }, 120_000);
});

describe("a first start long after the world was made", () => {
  /** A world as `world new` leaves it: the hours before its opening, at 06:00 of its day 2, and no day marked yet. */
  const opensAt = 2 * DAY + 360;
  const fresh = (made = opensAt / 60): MemoryStore => {
    const s = memoryStore();
    s.create(INFO);
    for (let n = 1; n <= made; n++) s.append({ n, k: "hour", t: n * 60 });
    return s;
  };

  it("within three real days, the rule counts from the opening: the hours before it are never time away", async () => {
    for (const [realHours, hours, days] of [[0, 0, 0], [6.25, 1, 1], [72, 24, 11]] as const) {
      const store = fresh();
      const before = all(store);
      const clock = fakeClock(opensAt * MIN + realHours * REAL_HOUR);
      const h = await open(store, clock, { opensAt });
      expect(await h.ready()).toBe("open");
      const got = after(store, before.length);
      expect([realHours, got.hours, got.days]).toEqual([realHours, hours, days]);
      toMidnight(h, clock);
      const events = await check(store, before, []);
      if (hours === 24) expect(count(events, "bill")).toBeGreaterThan(0);
    }
  }, 60_000);

  it("also when its list was only half made: every hour up to the opening is played, and none is skipped", async () => {
    for (const made of [0, 10]) {
      const store = fresh(made);
      const before = all(store);
      const clock = fakeClock(opensAt * MIN + 72 * REAL_HOUR);
      const h = await open(store, clock, { opensAt });
      expect(await h.ready()).toBe("open");
      expect([made, after(store, before.length)]).toMatchObject([made, { hours: opensAt / 60 - made + 24, days: 11 }]);
      expect(all(store).findIndex((e) => e.k === "clock")).toBe(opensAt / 60);
      toMidnight(h, clock);
      const plain = await replay(all(store));
      expect(store.days(99)).toEqual(plain.marks);
    }
  }, 60_000);

  it("past that, it stays stopped with its list as it was made, until the gap is taken", async () => {
    const store = fresh();
    const before = all(store);
    const clock = fakeClock(opensAt * MIN + 100 * REAL_HOUR);
    const h = await open(store, clock, { opensAt });
    expect(await h.ready()).toBe("stopped");
    await h.stop();
    expect(all(store)).toEqual(before);
    const taken = store.crashed();
    const g = await open(taken, clock, { opensAt, acceptGap: true });
    expect(await g.ready()).toBe("open");
    expect(after(taken, before.length)).toMatchObject({ hours: 16, days: 16 });
    toMidnight(g, clock);
    await check(taken, before, []);
  }, 60_000);
});

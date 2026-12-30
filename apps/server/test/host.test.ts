import { gunzipSync } from "node:zlib";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { hearRecords } from "../../web/src/hear.js";
import type { LiveAction } from "../../web/src/live.js";
import { markOf, Replica } from "../../web/src/shared/replica.js";
import type { DayMark, Entry, OrderAsk, OrderReply, ServerMsg } from "../../web/src/shared/wire.js";
import { setPageLevers } from "../../web/test/gamerun.js";
import { openLog } from "../src/log.js";
import { memoryStore, type MemoryStore } from "../src/store/memory.js";
import type { WorldStore } from "../src/store/types.js";
import { LONGEST_AWAY_MS } from "../src/world/clock.js";
import { openHost, type Host } from "../src/world/host.js";
import type { Caller, HostOptions } from "../src/world/types.js";
import { fakeClock, play, PLAYERS, smallWorld, type FakeClock } from "./kit.js";

/**
 * The server's loop, on the store in memory and a clock that stands still until a test moves it. The orders come from the
 * scripted players of kit.ts, with brokerages open from the first day at a price a new company can pay.
 */

/** A minute at which the engine throws, once its hour is half done, so many times. */
const trap = vi.hoisted(() => ({ at: -1, times: 0, hit: 0 }));
vi.mock("@lanes/engine", async (load) => {
  const real = await load<typeof import("@lanes/engine")>();
  const stepHour: typeof real.stepHour = (w, hook) => {
    const at = w.t;
    real.stepHour(w, hook);
    if (at !== trap.at || trap.times === 0) return;
    trap.times--;
    trap.hit++;
    throw new Error("a hole in the road");
  };
  return { ...real, stepHour };
});

const INFO = smallWorld();
/** Real milliseconds in a game minute, and game minutes in a game day. */
const MIN = INFO.msPerGameHour / 60;
const DAY = 1_440;
const DAYS = 4;
type Order = Extract<Entry, { k: "order" }>;

let back: () => void;
/** Four busy days worked out by a replica on its own: the entries, what each order was answered, and each day's mark. */
let list: Entry[];
let marks: DayMark[];
const answers = new Map<number, OrderReply>();
const orders = (from = 0, to = DAYS * DAY): Order[] => list.filter((e): e is Order => e.k === "order" && e.at >= from && e.at < to);

beforeAll(async () => {
  back = setPageLevers({ "unlockLadder.layers.brokerage.afterDays": 0, "token.staking.roles.broker": 500, "permits.brokerLicenseRenewalFd": 100 });
  const r = Replica.fresh(INFO, "b1");
  r.listen(hearRecords);
  const texts: string[] = [];
  list = play(r, {
    hours: DAYS * 24,
    each: (e, done) => {
      if (e.k === "order" && done.k === "order") answers.set(e.n, done.ok ? { ok: true, n: e.n, at: e.at } : { ok: false, code: "engine", reason: done.reason!, n: e.n, at: e.at });
      if (done.k === "hour" && done.day !== null) texts.push(r.cutText());
    },
  });
  marks = await Promise.all(texts.map(markOf));
}, 120_000);
afterAll(() => back());

const hosts: Host[] = [];
afterEach(async () => {
  Object.assign(trap, { at: -1, times: 0, hit: 0 });
  await Promise.all(hosts.splice(0).map((h) => h.stop()));
});

const made = (info = INFO): MemoryStore => {
  const s = memoryStore();
  s.create(info);
  return s;
};
/** The log's lines, of every host a test opened with it. */
type Said = { event: string; [k: string]: unknown };
async function open(store: WorldStore, clock: FakeClock, over: Partial<HostOptions> & { said?: Said[] } = {}): Promise<Host> {
  const { said, ...o } = over;
  const h = await openHost(store, { now: clock.now, build: "b1", opensAt: 0, log: openLog({ echo: (l) => void said?.push(JSON.parse(l) as Said) }), ...o });
  hosts.push(h);
  return h;
}
const caller = (p: string): Caller => ({ account: PLAYERS.indexOf(p) + 1, player: p });
const cidOf = (e: Order): string => `cid-${String(e.n).padStart(6, "0")}`;
/** One of the list's orders, sent at its minute. */
const send = (h: Host, clock: FakeClock, e: Order): Promise<OrderReply> => {
  clock.set(Math.max(clock.now(), e.at * MIN));
  return h.order(caller(e.p), { cid: cidOf(e), a: e.a, ...(e.as ? { as: e.as } : {}) });
};
const all = (s: WorldStore): Entry[] => s.read(0, 1e6);
const ada = caller(PLAYERS[0]!);
const JOIN: LiveAction = { type: "join", name: "Lantern Freight", hub: "DAL", look: "f" };
const WAIT: LiveAction = { type: "wait" };
const ask = (cid: string, a: LiveAction): OrderAsk => ({ cid: `cid-${cid}`, a });
/** Every entry of a store, applied by a replica that never saw the host: the marks of its days. */
async function fromScratch(s: WorldStore): Promise<DayMark[]> {
  const r = Replica.fresh(s.info()!, "b1");
  const texts: string[] = [];
  for (const e of all(s)) {
    const done = r.apply(e);
    if (done.k === "hour" && done.day !== null) texts.push(r.cutText());
  }
  return Promise.all(texts.map(markOf));
}

describe("the server's world", () => {
  it("makes the list and the world a replica makes of the same orders, answers each with the engine's words, and a page that follows comes to the same", async () => {
    const clock = fakeClock();
    const store = made();
    const said: Said[] = [];
    const h = await open(store, clock, { said });
    const page = Replica.fresh(INFO, "b1");
    const heard: ServerMsg[] = [];
    const pageMarks: Promise<DayMark>[] = [];
    h.subscribe((m) => {
      heard.push(m);
      if (m.m === "entry") page.apply(m.e);
      if (m.m === "day") pageMarks.push(markOf(page.cutText()));
    });
    expect(h.status()).toMatchObject({ state: "catching-up", why: null, head: 0, headMs: null, companies: 0, cutDay: null, stepMs: null });
    expect(await h.ready()).toBe("open");
    for (const e of orders()) expect(await send(h, clock, e)).toEqual(answers.get(e.n));
    clock.set(DAYS * DAY * MIN);
    h.beat();
    expect(all(store)).toEqual(list);
    expect(store.days(99)).toEqual(marks);
    expect(await Promise.all(pageMarks)).toEqual(marks);

    // The pages hear the entries in order, and each day after the entry that ended it, with its cut.
    expect(heard[0]).toEqual({ m: "state", state: "open" });
    expect(heard.flatMap((m) => (m.m === "entry" ? [m.e] : []))).toEqual(list);
    const days = heard.flatMap((m, i) => (m.m === "day" ? [{ d: m.d, cut: m.cut!, after: heard[i - 1] }] : []));
    expect(days.map((x) => x.d)).toEqual(marks);
    for (const { d, cut, after } of days) {
      expect(after).toMatchObject({ m: "entry", e: { n: d.n } });
      expect(cut).toMatchObject({ ...d, worldBuild: "b1", url: `/api/cut/${d.day}-${cut.sha.slice(0, 16)}`, bytes: store.cutBody(cut).length });
    }
    expect(h.status()).toMatchObject({ state: "open", minute: DAYS * DAY, lagMs: 0, head: list.length, headMs: clock.now(), cutDay: DAYS, companies: PLAYERS.length });
    expect(h.status().stepMs).toBeGreaterThan(0);

    // The log has each day and the refusals' codes, and nothing an order says.
    expect(said.filter((l) => l.event === "day").map((l) => [l.day, l.n, l.hash])).toEqual(marks.map((d) => [d.day, d.n, d.hash]));
    expect(said.filter((l) => l.event === "refused").every((l) => l.code === "engine" && typeof l.account === "number")).toBe(true);
    expect(said.some((l) => l.event === "refused")).toBe(true);
    expect(JSON.stringify(said)).not.toMatch(/Company \d|Desk \d|cid-|pl-/);
  }, 120_000);

  it("a cut holds the month books as a page that heard every event has them", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    for (const e of orders()) await send(h, clock, e);
    clock.set(DAYS * DAY * MIN);
    h.beat();
    const text = gunzipSync(store.cutBody(store.newestCut("b1")!)).toString("utf8");
    const same = [true, false].map((hears) => {
      const r = Replica.fresh(INFO, "b1");
      if (hears) r.listen(hearRecords);
      for (const e of list) r.apply(e);
      return r.cutText() === text;
    });
    expect(same).toEqual([true, false]);
  }, 120_000);

  it("an order just before the hour falls in that hour, and one at the hour in the next; hours that passed come first", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    clock.set(60 * MIN - 1);
    expect(await h.order(ada, ask("0001", JOIN))).toEqual({ ok: true, n: 1, at: 59 });
    clock.set(60 * MIN);
    expect(await h.order(ada, ask("0002", WAIT))).toEqual({ ok: true, n: 3, at: 60 });
    clock.addHours(4);
    expect(await h.order(ada, ask("0003", WAIT))).toEqual({ ok: true, n: 8, at: 300 });
    expect(all(store).map((e) => (e.k === "hour" ? e.t : e.k))).toEqual(["order", 60, "order", 120, 180, 240, 300, "order"]);
    // A clock set back a little: the order counts where the world stands.
    clock.addMinutes(-30);
    expect(await h.order(ada, ask("0004", WAIT))).toEqual({ ok: true, n: 9, at: 300 });
    h.beat();
    expect(store.head()).toBe(9);
    expect(h.status()).toMatchObject({ minute: 300, lagMs: 0 });
  });

  it("takes the hours by itself, and tells the pages every fifteen seconds that it is there", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
    try {
      const clock = fakeClock();
      const store = made();
      const h = await open(store, clock);
      const ticks: ServerMsg[] = [];
      h.subscribe((m) => void (m.m === "tick" && ticks.push(m)));
      await h.ready();
      vi.advanceTimersByTime(5_000);
      expect(store.head()).toBe(0);
      clock.addHours(1);
      vi.advanceTimersByTime(1_000);
      expect(store.head()).toBe(1);
      clock.addHours(2);
      vi.advanceTimersByTime(1_000);
      expect(store.head()).toBe(3);
      vi.advanceTimersByTime(8_000);
      expect(ticks).toEqual([{ m: "tick", n: 3, nowMs: clock.now() }]);
      // An hour that is nearer than the next look is taken on time.
      clock.set(4 * 60 * MIN - 200);
      vi.advanceTimersByTime(1_000);
      clock.add(200);
      vi.advanceTimersByTime(200);
      expect(store.head()).toBe(4);
      await h.stop();
      clock.addHours(5);
      vi.advanceTimersByTime(60_000);
      expect(store.head()).toBe(4);
      expect(ticks).toHaveLength(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a page's listener that throws stops nothing, and one that left hears no more", async () => {
    const clock = fakeClock();
    const said: Said[] = [];
    const h = await open(made(), clock, { said });
    await h.ready();
    const heard: number[] = [];
    const off = h.subscribe(() => {
      throw new Error("a broken pipe");
    });
    const leave = h.subscribe((m) => void (m.m === "entry" && heard.push(m.e.n)));
    expect(await h.order(ada, ask("0001", JOIN))).toMatchObject({ ok: true });
    leave();
    off();
    expect(await h.order(ada, ask("0002", WAIT))).toMatchObject({ ok: true });
    expect(heard).toEqual([1]);
    expect(said.filter((l) => l.event === "error").map((l) => l.message)).toEqual(["a broken pipe"]);
    expect(h.status().state).toBe("open");
  });
});

describe("an order", () => {
  it("sent twice counts once and has the same answer: after it, at the same moment, and with other words in it", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    const [a, b] = await Promise.all([h.order(ada, ask("0001", JOIN)), h.order(ada, ask("0001", JOIN))]);
    expect(a).toEqual({ ok: true, n: 1, at: 0 });
    expect(b).toEqual(a);
    const no = await h.order(ada, ask("0002", { type: "reserve_withdraw", fd: -1 }));
    expect(no).toMatchObject({ ok: false, code: "engine", n: 2 });
    clock.addHours(1);
    expect(await h.order(ada, ask("0002", WAIT))).toEqual(no);
    expect(await h.order(ada, ask("0001", JOIN))).toEqual(a);
    expect(store.head()).toBe(2);
    // The same id from another account is another order.
    expect(await h.order(caller(PLAYERS[1]!), ask("0001", { ...JOIN, name: "Second Lantern Freight" }))).toMatchObject({ ok: true, n: 4 });
  });

  it("many at once are taken in the order they came", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    clock.set(61 * MIN);
    const got = await Promise.all(PLAYERS.flatMap((p, i) => [h.order(caller(p), ask(`join${i}`, { ...JOIN, name: `Lantern Freight ${i}` })), h.order(caller(p), ask(`wait${i}`, WAIT))]));
    expect(got).toEqual(got.map((_, i) => ({ ok: true, n: i + 2, at: 61 })));
    expect(all(store).flatMap((e) => (e.k === "order" ? [e.p] : []))).toEqual(PLAYERS.flatMap((p) => [p, p]));
  });

  it("is refused with a code: by the engine in the list, and for anything else with no entry at all", async () => {
    const clock = fakeClock();
    const store = made();
    const said: Said[] = [];
    const h = await open(store, clock, { said });
    expect(await h.order(ada, ask("0000", JOIN))).toEqual({ ok: false, code: "closed", reason: expect.stringContaining("catching up") });
    await h.ready();
    expect(await h.order(ada, ask("0001", WAIT))).toEqual({ ok: false, code: "no-company", reason: expect.stringContaining("don't have a company yet") });
    for (const bad of [null, "order", {}, { cid: "short", a: WAIT }, { cid: "cid-0001" }, { cid: "cid-0001", a: { type: "join", name: 7 } }, { cid: "cid-0001", a: WAIT, as: "bank" }]) {
      expect(await h.order(ada, bad as unknown as OrderAsk)).toEqual({ ok: false, code: "shape", reason: expect.any(String) });
    }
    expect(await h.order(ada, ask("0001", { type: "wait", note: "x".repeat(600) } as unknown as LiveAction))).toMatchObject({ code: "shape", reason: expect.stringContaining("too long") });
    expect(store.head()).toBe(0);
    expect(await h.order(ada, ask("0001", JOIN))).toMatchObject({ ok: true, n: 1 });
    expect(await h.order(ada, ask("0002", JOIN))).toEqual({ ok: false, code: "one-company", reason: expect.stringContaining("already have a company") });
    expect(store.head()).toBe(1);
    expect(await h.order(ada, ask("0003", { type: "no_such_order" } as unknown as LiveAction))).toMatchObject({ ok: false, code: "engine", n: 2, at: 0 });
    expect(await h.order(ada, { ...ask("0004", WAIT), as: "brokerage" })).toMatchObject({ ok: false, code: "engine", reason: "you don't have a brokerage", n: 3 });
    expect(all(store).at(-1)).toMatchObject({ as: "brokerage" });
    for (let i = 0; i < 57; i++) await h.order(ada, ask(`wait${i}`, WAIT));
    expect(await h.order(ada, ask("0005", WAIT))).toMatchObject({ ok: false, code: "rate" });
    expect(store.head()).toBe(60);
    await h.stop();
    expect(await h.order(ada, ask("0006", WAIT))).toEqual({ ok: false, code: "closed", reason: expect.stringContaining("shutting down") });
    // One line for each kind, however often.
    expect(said.filter((l) => l.event === "refused").map((l) => l.code)).toEqual(["closed", "no-company", "shape", "one-company", "engine", "rate"]);
  });
});

describe("the hours a world missed", () => {
  it("are played when they are a game day or fewer, and orders wait until they are", async () => {
    const clock = fakeClock(12 * 60 * MIN + 5 * MIN);
    const store = made();
    const h = await open(store, clock);
    expect((await h.start(ada)).state).toBe("catching-up");
    expect(await h.order(ada, ask("0001", JOIN))).toMatchObject({ code: "closed" });
    expect(await h.ready()).toBe("open");
    expect(all(store)).toEqual(Array.from({ length: 12 }, (_, i) => ({ n: i + 1, k: "hour", t: (i + 1) * 60 })));
    expect(await h.order(ada, ask("0001", JOIN))).toEqual({ ok: true, n: 13, at: 725 });
  });

  it("are skipped by whole days beyond that, in one clock entry, and a later start goes by the clock in force", async () => {
    const clock = fakeClock();
    const store = made();
    let h = await open(store, clock);
    await h.ready();
    await h.order(ada, ask("0001", JOIN));
    clock.addHours(2);
    h.beat();
    await h.stop();

    // Down for thirty hours: a day is skipped, and six hours are played.
    const left = store.crashed();
    clock.addHours(30);
    const said: Said[] = [];
    h = await open(left, clock, { said });
    const heard: ServerMsg[] = [];
    h.subscribe((m) => void heard.push(m));
    await h.ready();
    const day = 24 * INFO.msPerGameHour;
    expect(all(left).slice(3)).toEqual([{ n: 4, k: "clock", epochMs: day }, ...[180, 240, 300, 360, 420, 480].map((t, i) => ({ n: 5 + i, k: "hour", t }))]);
    expect(heard.flatMap((m) => (m.m === "entry" ? [m.e.n] : []))).toEqual([4, 5, 6, 7, 8, 9, 10]);
    expect(said.find((l) => l.event === "away")).toMatchObject({ minute: 120, daysSkipped: 1, hoursToPlay: 6 });
    expect(h.status()).toMatchObject({ minute: 480, lagMs: 0 });
    expect(await h.order(ada, ask("0002", WAIT))).toMatchObject({ ok: true, at: 480 });

    // The program itself was held for two days: the same rule, with nothing started again.
    clock.addHours(48);
    expect(await h.order(ada, ask("0003", WAIT))).toMatchObject({ code: "closed", reason: expect.stringContaining("catching up") });
    await h.ready();
    expect(await h.order(ada, ask("0003", WAIT))).toMatchObject({ ok: true, at: 480 + DAY });
    expect(all(left).filter((e) => e.k === "clock")).toEqual([{ n: 4, k: "clock", epochMs: day }, { n: 12, k: "clock", epochMs: 2 * day }]);

    // And once more from what is on disk: nothing is due, since the clock it goes by is the last one.
    const again = left.crashed();
    h = await open(again, clock);
    await h.ready();
    expect(again.head()).toBe(left.head());
    expect(await fromScratch(again)).toEqual(again.days(9));
    const page = await h.start(ada);
    const at = await Replica.fromCut(INFO, page.cut!, gunzipSync(again.cutBody(page.cut!)).toString("utf8"), { build: "b1" });
    expect(at.epochMs).toBe(2 * day);
  }, 60_000);

  it("that pass while the world is catching up are away time too: past a day of them, whole days are skipped again", async () => {
    const day = 24 * INFO.msPerGameHour;
    // Twenty hours missed. The machine sleeps once five of them are played: for forty hours, and then for nine.
    for (const [slept, clocks, minute] of [[40, [2 * day], (20 + 40 - 48) * 60], [9, [], 29 * 60]] as const) {
      const clock = fakeClock(20 * INFO.msPerGameHour);
      const store = made();
      const said: Said[] = [];
      const h = await open(store, clock, { said });
      const heard: number[] = [];
      h.subscribe((m) => {
        if (m.m === "entry") heard.push(m.e.n);
        if (m.m === "entry" && m.e.n === 5) clock.addHours(slept);
      });
      expect(await h.ready()).toBe("open");
      const got = all(store);
      expect(got.slice(0, 5).map((e) => e.k)).toEqual(Array.from({ length: 5 }, () => "hour"));
      expect(got.flatMap((e) => (e.k === "clock" ? [[e.n, e.epochMs]] : []))).toEqual(clocks.map((at) => [6, at]));
      expect(heard).toEqual(got.map((e) => e.n));
      expect(h.status()).toMatchObject({ minute, lagMs: 0 });
      expect(got.filter((e) => e.k === "hour")).toHaveLength(minute / 60);
      expect(said.filter((l) => l.event === "away").map((l) => [l.minute, l.daysSkipped, l.hoursToPlay])).toEqual([[0, 0, 20], ...(clocks.length ? [[300, 2, 7]] : [])]);
      expect(await h.order(ada, ask("0001", JOIN))).toMatchObject({ ok: true, at: minute });
    }
  });

  it("are played or skipped for up to three real days, and past that the world stops with nothing written until the gap is accepted", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    await h.order(ada, ask("0001", JOIN));
    for (let i = 0; i < 2; i++) {
      clock.addHours(13);
      h.beat();
    }
    await h.stop();
    const left = clock.now();
    const before = all(store);
    const cuts = store.cuts();
    const real = 86_400_000;
    expect(LONGEST_AWAY_MS).toBe(3 * real);

    // Two days, and three to the millisecond: whole game days are skipped, and one is played.
    for (const days of [2, 3]) {
      const s = store.crashed();
      const g = await open(s, fakeClock(left + days * real));
      expect(await g.ready()).toBe("open");
      const got = all(s).slice(before.length);
      expect(got[0]).toEqual({ n: before.length + 1, k: "clock", epochMs: (days * 4 - 1) * DAY * MIN });
      expect(got.slice(1).map((e) => e.k)).toEqual(Array.from({ length: 24 }, () => "hour"));
      expect(g.status()).toMatchObject({ minute: 50 * 60, lagMs: 0 });
    }

    // Ten: it stops before the clock, and takes no order. Started again it does the same.
    const ten = fakeClock(left + 10 * real);
    let s = store;
    for (let i = 0; i < 2; i++) {
      s = s.crashed();
      const g = await open(s, ten);
      const heard: ServerMsg[] = [];
      g.subscribe((m) => void heard.push(m));
      expect(await g.ready()).toBe("stopped");
      expect(g.status()).toMatchObject({ state: "stopped", why: expect.stringMatching(/^the clock is 10 days ahead of where the world last stood\. More than 3 days is neither skipped nor played/), minute: 26 * 60 });
      ten.addHours(1);
      g.beat();
      expect(await g.order(ada, ask("0002", WAIT))).toMatchObject({ code: "closed", reason: expect.stringContaining("has stopped") });
      expect(heard).toEqual([{ m: "state", state: "stopped" }]);
      ten.addHours(-1);
      await g.stop();
      expect([all(s), s.days(9), s.cuts()]).toEqual([before, store.days(9), cuts]);
    }

    // The gap accepted, the same rule holds as for a shorter one. It was accepted for that start: a jump after it stops the world.
    s = s.crashed();
    const g = await open(s, ten, { acceptGap: true });
    expect(await g.ready()).toBe("open");
    expect(all(s).slice(before.length).map((e) => e.k)).toEqual(["clock", ...Array.from({ length: 24 }, () => "hour")]);
    expect(await g.order(ada, ask("0002", WAIT))).toMatchObject({ ok: true, at: 50 * 60 });
    const head = s.head();
    ten.add(4 * real + 2 * 3_600_000);
    g.beat();
    expect(g.status()).toMatchObject({ state: "stopped", why: expect.stringContaining("4 days and 2 hours ahead") });
    expect(s.head()).toBe(head);
  }, 60_000);

  it("a clock that jumps while the world runs stops it, whoever looks first; put right again, the world goes on where it was", async () => {
    const real = 86_400_000;
    for (const first of ["beat", "order"]) {
      const clock = fakeClock();
      const store = made();
      const said: Said[] = [];
      const h = await open(store, clock, { said });
      await h.ready();
      await h.order(ada, ask("0001", JOIN));
      clock.addHours(2);
      h.beat();
      clock.add(10 * real);
      if (first === "beat") h.beat();
      expect(await h.order(ada, ask("0002", WAIT))).toMatchObject({ ok: false, code: "closed", reason: expect.stringContaining("has stopped") });
      expect(h.status()).toMatchObject({ state: "stopped", why: expect.stringContaining("10 days ahead"), minute: 120, head: 3 });
      expect(said.filter((l) => l.event === "state").map((l) => l.state)).toEqual(["open", "stopped"]);
      clock.add(-10 * real);
      h.beat();
      expect(h.status().state).toBe("stopped");
      await h.stop();
      const g = await open(store.crashed(), clock);
      expect(await g.ready()).toBe("open");
      expect(await g.order(ada, ask("0002", WAIT))).toEqual({ ok: true, n: 4, at: 120 });
    }

    // Set back, however far, the world waits; put right, nothing was missed.
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock, { longestAwayMs: 5 * INFO.msPerGameHour });
    await h.ready();
    for (let i = 0; i < 2; i++) {
      clock.addHours(5);
      h.beat();
    }
    clock.add(-20 * real);
    h.beat();
    clock.add(20 * real);
    clock.addHours(1);
    h.beat();
    expect(h.status()).toMatchObject({ state: "open", minute: 660, head: 11 });

    // While it catches up, too: no more than a step is taken before it is seen.
    const late = store.crashed();
    clock.addHours(20);
    const g = await open(late, clock);
    g.subscribe((m) => void (m.m === "entry" && m.e.n === 15 && clock.add(10 * real)));
    expect(await g.ready()).toBe("stopped");
    expect(late.head()).toBe(15);
  });

  it("the most time away is the caller's to set, and a world's making isn't time away", async () => {
    const hour = INFO.msPerGameHour;
    const store = made();
    const h = await open(store, fakeClock(5 * hour), { longestAwayMs: 5 * hour });
    expect(await h.ready()).toBe("open");
    const g = await open(store.crashed(), fakeClock(10 * hour + 1), { longestAwayMs: 5 * hour });
    expect(await g.ready()).toBe("stopped");
    expect(g.status()).toMatchObject({ minute: 300, why: expect.stringContaining("1 hour and 15 minutes ahead") });
    for (const longestAwayMs of [-1, Number.NaN]) await expect(open(made(), fakeClock(), { longestAwayMs })).rejects.toThrow("longest time away");

    // Two real weeks of hours before the opening: all of them are played, and the count begins there.
    const opensAt = 56 * DAY;
    for (const [days, state, minute] of [[0, "open", opensAt], [4, "stopped", 0]] as const) {
      const f = await open(made(), fakeClock(opensAt * MIN + days * 86_400_000), { opensAt });
      expect(await f.ready()).toBe(state);
      expect(f.status().minute).toBe(minute);
    }
  }, 60_000);

  it("before the opening are the world's making: all are played, however many, and time away counts from there", async () => {
    // Opens at 06:00 of its day 2, and is first started ten hours after that; then thirty.
    const opensAt = 2 * DAY + 360;
    for (const [late, clockEntries, minute] of [[10, 0, opensAt + 600], [30, 1, opensAt + 360]] as const) {
      const clock = fakeClock((opensAt + late * 60) * MIN);
      const store = made();
      const h = await open(store, clock, { opensAt });
      await h.ready();
      expect(h.status().minute).toBe(minute);
      const got = all(store);
      expect(got.slice(0, opensAt / 60)).toEqual(Array.from({ length: opensAt / 60 }, (_, i) => ({ n: i + 1, k: "hour", t: (i + 1) * 60 })));
      expect(got.filter((e) => e.k === "clock")).toHaveLength(clockEntries);
      if (clockEntries) expect(got[opensAt / 60]).toEqual({ n: opensAt / 60 + 1, k: "clock", epochMs: DAY * MIN });
      expect(store.days(9).map((d) => d.day)).toEqual([1, 2]);
    }
  });

  it("a making cut short goes on where it was, and a list that holds the opening already takes no more of it", async () => {
    const opensAt = 2 * DAY;
    const clock = fakeClock(opensAt * MIN);
    const store = made();
    const h = await open(store, clock, { opensAt });
    let steps = 0;
    await new Promise<void>((done) => h.subscribe((m) => void (m.m === "entry" && ++steps === 30 && done(h.stop()))));
    expect(store.head()).toBe(30);
    const again = store.crashed();
    const g = await open(again, clock, { opensAt });
    await g.ready();
    expect(all(again)).toEqual(Array.from({ length: 48 }, (_, i) => ({ n: i + 1, k: "hour", t: (i + 1) * 60 })));
    const third = again.crashed();
    const f = await open(third, clock, { opensAt });
    await f.ready();
    expect(third.head()).toBe(48);
    expect(third.days(9)).toEqual(await fromScratch(third));
  });

  it("opens no store without a world, no world of other rules, and none at part of an hour", async () => {
    const clock = fakeClock();
    await expect(open(memoryStore(), clock)).rejects.toThrow("no world");
    await expect(open(made(smallWorld({ ruleset: "lanes-live-1/0" })), clock)).rejects.toThrow("runs on the rules");
    for (const opensAt of [90, -60, 0.5, Number.NaN]) await expect(open(made(), clock, { opensAt })).rejects.toThrow("whole hour");
  });
});

describe("a program that stops, and one that starts from what it left", () => {
  it("comes to the same list and the same world, wherever it stopped between an hour, a day's end, an order and its answer", async () => {
    // The hours around the first midnight, with the orders that come then, and what the disk held after every write.
    const until = DAY + 180;
    const script = orders(0, until);
    const from = script.findIndex((e) => e.at >= DAY - 60);
    const clock = fakeClock();
    const inner = made();
    let next = 0;
    const left: { store: MemoryStore; next: number; after: string }[] = [];
    const seen = <K extends "append" | "answer" | "addDay" | "addCut">(k: K): WorldStore[K] =>
      ((...a: unknown[]) => {
        (inner[k] as (...a: unknown[]) => void)(...a);
        if (next >= from) left.push({ store: inner.crashed(), next, after: k === "append" ? `append ${(a[0] as Entry).k}` : k });
      }) as WorldStore[K];
    const h = await open({ ...inner, append: seen("append"), answer: seen("answer"), addDay: seen("addDay"), addCut: seen("addCut") }, clock);
    await h.ready();
    for (; next < script.length; next++) await send(h, clock, script[next]!);
    clock.set(2 * DAY * MIN);
    h.beat();
    const want = all(inner);
    const days = inner.days(9);
    expect(days.map((d) => d.day)).toEqual([1, 2]);
    expect(new Set(left.map((x) => x.after))).toEqual(new Set(["append hour", "append order", "answer", "addDay", "addCut"]));
    // Every stop at the day's end, and one of each other kind on either side of it.
    const cut = left.findIndex((x) => x.after === "addDay");
    const picked = left.filter((x, i) => (i >= cut - 1 && i <= cut + 1) || (x.next < script.length && [cut - 6, cut - 5, cut - 4, cut + 2, cut + 3, cut + 4].includes(i)));
    expect(picked).toHaveLength(9);
    for (const { store, next, after } of picked) {
      const at = fakeClock(Math.min(script[next]!.at, until) * MIN);
      const g = await open(store, at);
      await g.ready();
      // The order whose answer was lost with the program is sent again, and the rest follow.
      for (const e of script.slice(next)) expect(await send(g, at, e), `${after}, order ${e.n}`).toEqual(answers.get(e.n));
      at.set(2 * DAY * MIN);
      g.beat();
      expect(all(store)).toEqual(want);
      expect(store.days(9)).toEqual(days);
      expect(store.newestCut("b1")!.day).toBe(2);
      await g.stop();
    }
  }, 120_000);

  it("an order whose answer was lost gets it from the next program, also while that one is still starting", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    await h.order(ada, ask("0001", JOIN));
    const no = await h.order(ada, ask("0002", { type: "reserve_withdraw", fd: -1 }));
    expect(no).toMatchObject({ ok: false, code: "engine", n: 2 });
    const left = store.crashed();
    expect(left.byCid(1, "cid-0002")).toEqual({ n: 2, r: null });
    const g = await open(left, clock);
    expect(g.status().state).toBe("catching-up");
    expect(await g.order(ada, ask("0002", WAIT))).toEqual(no);
    expect(await g.order(ada, ask("0001", WAIT))).toEqual({ ok: true, n: 1, at: 0 });
    expect(left.head()).toBe(2);
  });

  it("stopped in the proper way, it finishes what is in hand, writes the last answer and takes no more", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    await h.ready();
    // Asked for while an order is being taken, by a page's listener.
    h.subscribe(() => void h.stop());
    const got = h.order(ada, ask("0001", JOIN));
    const stop = h.stop();
    expect(h.stop()).toBe(stop);
    await stop;
    expect(await got).toEqual({ ok: true, n: 1, at: 0 });
    expect(store.crashed().byCid(1, "cid-0001")).toEqual({ n: 1, r: { ok: true, n: 1, at: 0 } });
    expect(await h.ready()).toBe("stopped");
    expect(h.status()).toMatchObject({ state: "stopped", why: "the server closed it" });
    clock.addHours(3);
    h.beat();
    expect(store.head()).toBe(1);
  });
});

describe("when something breaks", () => {
  it("a disk that fails: the order is refused, nothing is added, the world stops, and one started again goes on", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    const states: ServerMsg[] = [];
    h.subscribe((m) => void (m.m === "state" && states.push(m)));
    await h.ready();
    await h.order(ada, ask("0001", JOIN));
    store.failing = "no space left";
    expect(await h.order(ada, ask("0002", WAIT))).toEqual({ ok: false, code: "closed", reason: expect.stringContaining("has stopped") });
    expect(h.status()).toMatchObject({ state: "stopped", why: "the disk failed: no space left", head: 1, companies: 1 });
    expect(states).toEqual([{ m: "state", state: "open" }, { m: "state", state: "stopped" }]);
    // It stays stopped, still answers what it has, and says how far behind it is.
    store.failing = null;
    clock.addHours(3);
    h.beat();
    expect(await h.order(ada, ask("0002", WAIT))).toMatchObject({ code: "closed" });
    expect(await h.order(ada, ask("0001", JOIN))).toEqual({ ok: true, n: 1, at: 0 });
    expect(await h.start(ada)).toMatchObject({ state: "stopped", head: 1 });
    expect(h.status().lagMs).toBe(2 * INFO.msPerGameHour);
    expect(store.head()).toBe(1);
    const g = await open(store.crashed(), clock);
    await g.ready();
    expect(await g.order(ada, ask("0002", WAIT))).toMatchObject({ ok: true, n: 5 });
  });

  it("a disk that fails at a day's end, after the step was added: the next start marks the day and keeps its cut", async () => {
    const clock = fakeClock();
    const inner = made();
    const h = await open({ ...inner, addDay: (d) => ((inner.failing = "no space left"), inner.addDay(d)) }, clock);
    await h.ready();
    clock.addHours(24);
    h.beat();
    expect(h.status()).toMatchObject({ state: "stopped", why: "the disk failed: no space left", head: 24 });
    expect(inner.days(9)).toEqual([]);
    const left = inner.crashed();
    const g = await open(left, clock);
    const heard: ServerMsg[] = [];
    g.subscribe((m) => void (m.m !== "state" && heard.push(m)));
    await g.ready();
    expect(left.days(9)).toEqual(await fromScratch(left));
    expect(heard).toEqual([{ m: "day", d: left.days(1)[0], cut: left.newestCut("b1") }]);
  });

  it("an hour step the engine always throws on: the world is made again once, then stops there, and doesn't try for ever", async () => {
    const clock = fakeClock();
    const store = made();
    const said: Said[] = [];
    const h = await open(store, clock, { said });
    const heard: ServerMsg[] = [];
    h.subscribe((m) => void heard.push(m));
    await h.ready();
    await h.order(ada, ask("0001", JOIN));
    Object.assign(trap, { at: 300, times: Infinity });
    clock.addHours(7);
    const refused = await h.order(ada, ask("0002", WAIT));
    expect(refused).toMatchObject({ ok: false, code: "closed" });
    expect(await h.ready()).toBe("stopped");
    expect(trap.hit).toBe(2);
    h.beat();
    expect(await h.order(ada, ask("0002", WAIT))).toMatchObject({ code: "closed", reason: expect.stringContaining("has stopped") });
    expect(trap.hit).toBe(2);
    // The step is in the list; the pages are given what comes before it, and nothing they can't take.
    expect(store.head()).toBe(7);
    expect(h.status()).toMatchObject({ state: "stopped", why: expect.stringContaining("a hole in the road"), head: 7, minute: 300 });
    expect(heard.flatMap((m) => (m.m === "entry" ? [m.e.n] : []))).toEqual([1, 2, 3, 4, 5, 6]);
    expect(heard.flatMap((m) => (m.m === "state" ? [m.state] : []))).toEqual(["open", "catching-up", "stopped"]);
    expect(await h.start(ada)).toMatchObject({ state: "stopped", head: 6 });
    expect(await h.after(0, 100)).toHaveLength(6);
    expect(await h.after(6, 100)).toEqual([]);
    expect(said.filter((l) => l.event === "error")).toHaveLength(2);

    // Started again it tries as often, and stays up; a build that can take the step goes on with the same list.
    const left = store.crashed();
    const g = await open(left, clock);
    expect(await g.ready()).toBe("stopped");
    expect(trap.hit).toBe(4);
    expect((await g.start(ada)).head).toBe(6);
    trap.times = 0;
    const f = await open(left.crashed(), clock);
    expect(await f.ready()).toBe("open");
    expect(await f.order(ada, ask("0002", WAIT))).toMatchObject({ ok: true, at: 420 });
  });

  it("an hour step the engine throws on once: the world is made again, no order is lost, and the pages miss no entry", async () => {
    const clock = fakeClock();
    const store = made();
    const h = await open(store, clock);
    const heard: Entry[] = [];
    h.subscribe((m) => void (m.m === "entry" && heard.push(m.e)));
    await h.ready();
    for (const e of orders(0, DAY)) await send(h, clock, e);
    clock.set(DAY * MIN);
    h.beat();
    Object.assign(trap, { at: DAY + 120, times: 1 });
    for (const e of orders(DAY, 2 * DAY)) {
      let got = await send(h, clock, e);
      if (!got.ok && got.code === "closed") {
        await h.ready();
        got = await send(h, clock, e);
      }
      expect(got).toEqual(answers.get(e.n));
    }
    expect(trap.hit).toBe(1);
    clock.set(2 * DAY * MIN);
    h.beat();
    expect(store.days(9)).toEqual(marks.slice(0, 2));
    expect(heard).toEqual(all(store));
  }, 60_000);

  it("an order that went into the list just before a fault gets its answer from the world made again", async () => {
    const clock = fakeClock();
    const inner = made();
    let broken = 0;
    const answer: WorldStore["answer"] = (n, r) => {
      if (broken-- > 0) throw new Error("no paper");
      inner.answer(n, r);
    };
    const h = await open({ ...inner, answer }, clock);
    const heard: number[] = [];
    h.subscribe((m) => void (m.m === "entry" && heard.push(m.e.n)));
    await h.ready();
    await h.order(ada, ask("0001", JOIN));
    broken = 1;
    const got = h.order(ada, ask("0002", WAIT));
    expect(await h.order(ada, ask("0003", WAIT))).toMatchObject({ code: "closed" });
    expect(await got).toEqual({ ok: true, n: 2, at: 0 });
    expect(await h.order(ada, ask("0003", WAIT))).toMatchObject({ ok: true, n: 3 });
    expect(heard).toEqual([1, 2, 3]);
    // The same fault again there: the world stops, and the refusal says which entry the order is.
    broken = 2;
    expect(await h.order(ada, ask("0004", WAIT))).toEqual({ ok: false, code: "closed", reason: expect.stringContaining("Your order is saved"), n: 4 });
    expect(h.status()).toMatchObject({ state: "stopped", why: "no paper", head: 4 });
    expect(await h.order(ada, ask("0004", WAIT))).toMatchObject({ code: "closed", n: 4 });
    const g = await open(inner.crashed(), clock);
    expect(await g.order(ada, ask("0004", WAIT))).toEqual({ ok: true, n: 4, at: 0 });
  });

  it("a store that can't be asked about an order refuses it, and the world is made again", async () => {
    const clock = fakeClock();
    const inner = made();
    let gone = false;
    const h = await open({ ...inner, byCid: (a, c) => (gone ? inner.cutBody(null as never) : inner.byCid(a, c)) as ReturnType<WorldStore["byCid"]> }, clock);
    await h.ready();
    gone = true;
    // Whatever it threw, the caller has an answer; the world was sound, and is made again.
    expect(await h.order(ada, ask("0001", JOIN))).toMatchObject({ ok: false, code: "closed" });
    gone = false;
    expect(await h.ready()).toBe("open");
    expect(await h.order(ada, ask("0001", JOIN))).toMatchObject({ ok: true });
  });
});

describe("the days and the cuts it starts from", () => {
  let store: MemoryStore;
  let clock: FakeClock;
  /** Three busy days and a little of the fourth, as a program left them. */
  beforeAll(async () => {
    clock = fakeClock();
    const s = made();
    const h = await openHost(s, { now: clock.now, build: "b1", opensAt: 0, log: openLog({ echo: null }) });
    await h.ready();
    for (const e of orders(0, 3 * DAY + 300)) await send(h, clock, e);
    store = s.crashed();
    await h.stop();
  }, 60_000);
  const loaded = (said: Said[]) => said.find((l) => l.event === "loaded")!;

  it("starts from its newest cut, or from the one before when that one can't be read; the world is the same", async () => {
    let said: Said[] = [];
    const a = store.crashed();
    await (await open(a, clock, { said })).ready();
    expect(loaded(said)).toMatchObject({ from: marks[2]!.n, n: a.head() });
    expect(said.filter((l) => l.event === "day" || l.event === "error")).toEqual([]);

    // The file is short: it is made from the cut of the day before, and the day has to come out as it did. No page is given
    // that cut, and the day has another in its place.
    said = [];
    const b = store.crashed();
    const short = b.newestCut("b1")!;
    const cutBody: WorldStore["cutBody"] = (ref) => (ref.sha === short.sha ? b.cutBody(ref).slice(0, -9) : b.cutBody(ref));
    const h = await open({ ...b, cutBody }, clock, { said });
    expect(await h.ready()).toBe("open");
    const { cut } = await h.start(ada);
    expect(cut).toMatchObject({ ...marks[2]!, worldBuild: "b1" });
    expect(cut!.url).not.toBe(short.url);
    expect((await Replica.fromCut(INFO, cut!, gunzipSync(b.cutBody(cut!)).toString("utf8"), { build: "b1" })).n).toBe(cut!.n);
    expect(loaded(said)).toMatchObject({ from: marks[1]!.n, n: b.head() });
    expect(said.filter((l) => l.event === "error").map((l) => l.where)).toEqual(["the cut of day 3 by build b1"]);
    for (const e of orders(3 * DAY + 300)) await send(h, clock, e);
    clock.set(4 * DAY * MIN);
    h.beat();
    expect(b.days(9)).toEqual(marks);
  }, 60_000);

  it("a new build starts from the first entry, or from a cut of a build it is told it may use, and writes the cut again as its own", async () => {
    const at = fakeClock((3 * DAY + 300) * MIN);
    for (const accept of [undefined, ["b0", "b1"]]) {
      const said: Said[] = [];
      const s = store.crashed();
      const h = await open(s, at, { build: "b2", accept, said });
      const heard: ServerMsg[] = [];
      h.subscribe((m) => void (m.m === "day" && heard.push(m)));
      expect((await h.start(ada)).cut).toBeNull();
      expect(await h.ready()).toBe("open");
      expect(loaded(said)).toMatchObject({ build: "b2", from: accept ? marks[2]!.n : 0 });
      const { cut, worldBuild } = await h.start(ada);
      expect(worldBuild).toBe("b2");
      expect(cut).toMatchObject({ ...marks[2]!, worldBuild: "b2" });
      expect(heard).toEqual([{ m: "day", d: marks[2], cut }]);
      const page = await Replica.fromCut(INFO, cut!, gunzipSync(s.cutBody(cut!)).toString("utf8"), { build: "b2" });
      expect(page.n).toBe(marks[2]!.n);
      expect(s.days(9)).toEqual(marks.slice(0, 3));
    }
  }, 60_000);

  it("a day that doesn't come out as it did stops the world: it takes no order, and nothing in the store changes", async () => {
    const at = fakeClock((3 * DAY + 300) * MIN);
    const s = store.crashed();
    const days: WorldStore["days"] = (last) => s.days(last).map((d) => (d.day === 2 ? { ...d, hash: "0".repeat(64) } : d));
    const h = await open({ ...s, days }, at, { build: "b2" });
    expect(await h.ready()).toBe("stopped");
    expect(h.status().why).toBe("day 2 doesn't come out as it did: this build makes another world of the same list");
    expect(await h.order(ada, ask("0001", WAIT))).toMatchObject({ code: "closed" });
    expect([s.head(), s.newestCut()!.worldBuild]).toEqual([store.head(), "b1"]);
  }, 60_000);

  it("gives a page what it starts from, and then the entries it lacks: from memory or the store, up to two game days back", async () => {
    const at = fakeClock((3 * DAY + 300) * MIN);
    const s = store.crashed();
    const h = await open(s, at);
    await h.ready();
    const page = await h.start(ada);
    expect(page).toEqual({ v: 1, info: INFO, worldBuild: "b1", me: { player: ada.player }, nowMs: at.now(), head: s.head(), cut: s.newestCut("b1"), days: marks.slice(0, 3), state: "open" });

    // From the cut, a few at a time, to the head: the world the server has.
    const r = await Replica.fromCut(page.info, page.cut!, gunzipSync(s.cutBody(page.cut!)).toString("utf8"), { build: "b1" });
    while (r.n < page.head) {
      const some = await h.after(r.n, 7);
      expect(some).not.toBe("too-far");
      expect(some.length).toBe(Math.min(7, page.head - r.n));
      for (const e of some as Entry[]) r.apply(e);
    }
    expect(r.n).toBe(s.head());
    expect(await h.after(page.head, 100)).toEqual([]);
    // Before the last cut the entries come from the store; and where both have them, they are the same.
    for (const n of [marks[0]!.n, marks[1]!.n + 3, marks[2]!.n - 1, marks[2]!.n, marks[2]!.n + 1]) {
      expect(await h.after(n, 40)).toEqual(s.read(n, 40));
      expect(await h.after(n, 1e6)).toEqual(s.read(n, 1e6));
    }
    expect(await h.after(marks[0]!.n - 1, 40)).toBe("too-far");
    expect(await h.after(0, 40)).toBe("too-far");
    expect(await h.after(page.head + 1, 40)).toBe("too-far");
  }, 60_000);

  it("a world with no cut to start from gives its entries from the first one, however far back", async () => {
    const at = fakeClock((3 * DAY + 300) * MIN);
    const s = store.crashed();
    const h = await open({ ...s, cuts: () => [], addCut: () => undefined }, at);
    await h.ready();
    expect(await h.after(0, 40)).toEqual(s.read(0, 40));
  }, 60_000);
});

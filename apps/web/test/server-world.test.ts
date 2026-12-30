import "./seed.js";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { isDeepStrictEqual } from "node:util";
import { gzipSync } from "node:zlib";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { creditCacheState, encodeWorld, restoreCreditCache, type ActionResult, type GameEvent } from "@lanes/engine";
import { CUTS_KEPT, memoryCuts } from "../src/cuts.js";
import { hearRecords } from "../src/hear.js";
import type { ActRecord, LiveAction } from "../src/live.js";
import { httpLink, LinkError, type LinkMsg } from "../src/server/link.js";
import { CANT_REPORT, CANT_SEND, PLAY, SERVER_WORDS } from "../src/copy-server.js";
import { NoAnswer, OtherVersion, otherBrowser, ServerWorld, type ServerWorldOptions, type Trouble } from "../src/server/world.js";
import type { LiveSession } from "../src/shared/session.js";
import type { DayMark, ServerMsg } from "../src/shared/wire.js";
import { PLAYERS } from "../../server/test/kit.js";
import { FakeLink, FakeServer, NodeEventSource, played, serveHttp, type HttpServer, type Played } from "./fakelink.js";
import { setPageLevers } from "./gamerun.js";

/**
 * A page of the shared world a server keeps (server/world.ts), over a link in memory: where it starts, what it does with the
 * entries, the answers, the hours and the days' ends as they come, early, late or not at all, and how a session ends. Then the
 * link over HTTP (server/link.ts) against a real port. Six players have played two days and seven hours before each test.
 */
const DAY = 24 * 60;
const ADA = PLAYERS[0]!;
const NEW = "pl-new-0007";
const JOIN: LiveAction = { type: "join", name: "Seventh Freight", hub: "DAL", look: "m" };
const NIGHT: LiveAction = { type: "set_night_stop", choice: "town" };
const REFUSED: LiveAction = { type: "reserve_withdraw", fd: -1 } as LiveAction;

let back: () => void;
let base: Played;
const open: ServerWorld[] = [];

beforeAll(async () => {
  back = setPageLevers({ "unlockLadder.layers.brokerage.afterDays": 0, "token.staking.roles.broker": 500, "permits.brokerLicenseRenewalFd": 100 });
  base = await played(2 * 24 + 7);
}, 120_000);
afterAll(() => back());
afterEach(() => {
  for (const p of open.splice(0)) p.close();
  vi.restoreAllMocks();
});

const beat = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** The page's loop, until something holds. */
async function until(lw: ServerWorld, what: () => boolean, of = "it"): Promise<void> {
  for (let i = 0; i < 2000; i++) {
    lw.advance(1e9);
    if (what()) return;
    await beat(i > 50 ? 2 : 0);
  }
  throw new Error(`${of} didn't come`);
}
/** A few turns of the page's loop. */
async function turns(lw: ServerWorld, n = 12): Promise<void> {
  for (let i = 0; i < n; i++) {
    await beat(1);
    lw.advance(1e9);
  }
}

/** A page, its link and what its hooks heard. */
interface Page {
  lw: ServerWorld;
  link: FakeLink;
  results: [ActRecord, ActionResult][];
  lost: [ActRecord, boolean][];
  joins: string[];
  events: GameEvent["kind"][];
  replayed: GameEvent["kind"][];
  hours: number[];
  troubles: (Trouble | null)[];
  days: [number, boolean][];
}
async function page(server: FakeServer, o: ServerWorldOptions & { player?: string; link?: FakeLink; ready?: boolean } = {}): Promise<Page> {
  const { player, link: given, ready, ...rest } = o;
  const link = given ?? new FakeLink(server, player ?? ADA);
  const lw = await ServerWorld.open(link, { cuts: null, mono: server.clock.now, retryMs: [2, 5], engine: "Chrome/140", ...rest });
  open.push(lw);
  const p: Page = { lw, link, results: [], lost: [], joins: [], events: [], replayed: [], hours: [], troubles: [], days: [] };
  lw.onOwnResult = (r, res) => void p.results.push([r, res]);
  lw.onLost = (r, gone) => void p.lost.push([r, gone]);
  lw.onJoin = (who, c) => void p.joins.push(`${who} ${c.name}`);
  lw.onEvent((e) => void p.events.push(e.kind));
  lw.onReplayed = (w, e) => {
    p.replayed.push(e.kind);
    hearRecords(w, e);
  };
  lw.onHour = (w) => void p.hours.push(w.t);
  lw.onTrouble = (t) => void p.troubles.push(t);
  lw.onDay = (m, same) => void p.days.push([m.day, same]);
  if (ready !== false) await lw.rebuild();
  return p;
}
/** A world's text without the credit scores the page's own code has read (Replica.lend): who read them says nothing of the world. */
function world({ w }: { w: ServerWorld["w"] }): string {
  const read = creditCacheState(w);
  restoreCreditCache(w, null);
  try {
    return encodeWorld(w);
  } finally {
    restoreCreditCache(w, read);
  }
}
/** The scores the engine itself goes by. */
const scores = (r: unknown): unknown => (r as { own: ReturnType<typeof creditCacheState> }).own;
/** The page's world is the server's (compared here: a failed `toBe` would print them both). */
const together = (p: Page, s: FakeServer): boolean => world(p.lw) === world(s.r) && isDeepStrictEqual(scores((p.lw as unknown as { made: unknown }).made), scores(s.r));
/** What a call that has to fail says. */
const says = (p: Promise<unknown>): Promise<string> => p.then(() => "it went through", (e: unknown) => (e as Error).message);
/** The page is of a day the server has marked, and agrees. */
const agreed = (p: Page, day: number): Promise<void> => until(p.lw, () => p.days.some(([d, same]) => d === day && same), `day ${day}'s agreement`);

describe("where a page starts", () => {
  it("from the server's newest cut, and then the entries since: a catching-up, heard as one", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s, { ready: false });
    expect([p.lw.replaying, p.lw.writer, p.lw.player]).toEqual([true, false, null]);
    const shares: number[] = [];
    await p.lw.rebuild((x) => shares.push(x));
    expect(p.link.cutDays).toEqual([2]);
    expect(p.link.streams).toEqual([base.cuts[1]!.mark.n]);
    expect(p.link.starts).toBe(1);
    expect(together(p, s)).toBe(true);
    expect([p.lw.replaying, p.lw.writer, p.lw.lease, p.lw.needRebuild, p.lw.broken, p.lw.trouble]).toEqual([false, true, "held", false, null, null]);
    expect(p.lw.carrier!.name).toBe(s.r.carrier(ADA)!.name);
    expect(shares.at(-1)).toBe(1);
    expect([...shares].sort((a, b) => a - b)).toEqual(shares);
    expect(p.hours).toEqual([1, 2, 3, 4, 5, 6, 7].map((h) => 2 * DAY + h * 60));
    expect(p.replayed.length).toBeGreaterThan(0);
    expect([p.events, p.results, p.joins, p.troubles]).toEqual([[], [], [], []]);
    // From then on it is in play.
    await s.hours(8);
    await until(p.lw, () => p.lw.w.t === s.r.w.t);
    expect(together(p, s)).toBe(true);
    expect(p.events.length).toBeGreaterThan(0);
  });

  it("from the first entry when the server has no cut, and with no company before the player joins", async () => {
    const s = await FakeServer.of({ ...base, cuts: [], entries: base.entries });
    const p = await page(s, { player: NEW });
    expect([p.link.cutDays, p.link.streams]).toEqual([[], [0]]);
    expect(together(p, s)).toBe(true);
    expect(p.lw.player).toBeNull();
    expect(await says(p.lw.submit(NIGHT))).toBe("your company isn't registered yet");
  });

  it("from its own cut of a day the server agrees on, with the page's notes, and asks for none of the server's", async () => {
    const s = await FakeServer.of(base);
    const cuts = memoryCuts();
    const p = await page(s, { cuts });
    await s.toMidnight();
    await agreed(p, 3);
    await until(p.lw, () => cuts.cuts.size === 1, "the cut");
    p.lw.close();
    await s.hours(4);
    const again = await page(s, { cuts });
    expect(again.link.cutDays).toEqual([]);
    expect(again.link.streams).toEqual([s.days.at(-1)!.n]);
    expect(together(again, s)).toBe(true);
    const text = [...cuts.cuts.values()][0]!.text;
    expect(text).toContain('"notes"');
    expect(text.length).toBeGreaterThan(base.cuts[1]!.text.length);
  });

  it("from the server's when its own cut is of another player, build or hash, spoiled, or too old", async () => {
    const s = await FakeServer.of(base);
    const cuts = memoryCuts();
    const p = await page(s, { cuts });
    await s.toMidnight();
    await agreed(p, 3);
    await until(p.lw, () => cuts.cuts.size === 1, "the cut");
    const [key, cut] = [...cuts.cuts][0]!;
    const other = await page(s, { cuts, player: PLAYERS[1]! });
    expect(other.link.cutDays).toEqual([3]);
    for (const change of [{ build: "b0" }, { notes: "n0" }, { hash: "0".repeat(64) }, { rh: "0".repeat(64) }, { digest: "another world" }]) {
      cuts.cuts.clear();
      cuts.cuts.set(key, { ...cut, ...change });
      const q = await page(s, { cuts });
      expect(q.link.cutDays, JSON.stringify(change).slice(0, 20)).toEqual([3]);
      q.lw.close();
    }
    // Its head is right and its text isn't: found out by the hash, and dropped.
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    cuts.cuts.clear();
    cuts.cuts.set(key, { ...cut, text: cut.text.replace('"t",4320,', '"t",4321,') });
    const q = await page(s, { cuts });
    expect(q.link.cutDays).toEqual([3]);
    expect(errors).toHaveBeenCalled();
    expect(cuts.cuts.has(key)).toBe(false);
    expect(together(q, s)).toBe(true);
    // Two days on, the stream may not reach back to it.
    cuts.cuts.set(key, cut);
    await s.hours(48);
    const late = await page(s, { cuts });
    expect(late.link.cutDays).toEqual([5]);
    expect(together(late, s)).toBe(true);
  });

  it("keeps its newest few cuts and drops the rest", async () => {
    const s = await FakeServer.of(base);
    const cuts = memoryCuts();
    const p = await page(s, { cuts });
    for (let day = 3; day <= 6; day++) {
      await s.toMidnight();
      await agreed(p, day);
    }
    await until(p.lw, () => cuts.cuts.size === CUTS_KEPT && [...cuts.cuts.values()].some((c) => c.t === 6 * DAY), "the last cut");
    expect([...cuts.cuts.values()].map((c) => c.t / DAY).sort()).toEqual([4, 5, 6]);
  });

  it("waits for a server that isn't there, and reads a cut again that didn't come whole; a cut it can never use ends it", async () => {
    const s = await FakeServer.of(base);
    const link = new FakeLink(s, ADA);
    link.fault = "offline";
    await expect(page(s, { link })).rejects.toBeInstanceOf(LinkError);
    link.fault = null;
    const p = await page(s, { link, ready: false });
    link.fault = "offline";
    const up = p.lw.rebuild();
    await beat(20);
    expect([p.lw.trouble, p.lw.writer, p.lw.replaying]).toEqual(["offline", false, true]);
    link.fault = "damaged";
    await beat(1);
    link.fault = null;
    await up;
    expect(together(p, s)).toBe(true);
    expect(p.troubles).toEqual(["offline", null]);

    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bad = new FakeLink(s, ADA);
    bad.cut = () => Promise.resolve("not a cut");
    const q = await page(s, { link: bad });
    expect(q.lw.broken).toMatchObject({ reason: expect.stringContaining("not a cut"), reload: true });
    expect(q.lw.writer).toBe(false);
  });

  it("shows no world of another version than its own", async () => {
    const s = await FakeServer.of(base);
    expect((await page(s, { pageBuild: "page-1" })).lw.trouble).toBeNull();
    await expect(page(s, { pageBuild: "page-0" })).rejects.toBeInstanceOf(OtherVersion);
    s.worldBuild = "b2";
    await expect(page(s)).rejects.toBeInstanceOf(OtherVersion);
  });
});

describe("the clock", () => {
  it("is the server's, whatever the device's says, and moves with an entry that moves it", async () => {
    const s = await FakeServer.of(base);
    let device = 9e12;
    const p = await page(s, { mono: () => device });
    const minute = (ms: number): number => ms / (s.r.info.msPerGameHour / 60);
    expect(p.lw.gameMinute()).toBeCloseTo(s.r.w.t + 30, 6);
    expect(p.lw.msUntil(s.r.w.t + 60)).toBeCloseTo(30 * 15_000, 3);
    device += 60_000;
    s.clock.add(60_000);
    expect(p.lw.gameMinute()).toBeCloseTo(s.r.w.t + 34, 6);
    // The device slept and its clock stood still: the next tick says what time it is.
    s.clock.add(120_000);
    s.tick();
    await until(p.lw, () => p.lw.gameMinute() > s.r.w.t + 41);
    expect(p.lw.gameMinute()).toBeCloseTo(s.r.w.t + 42, 6);
    // A message that was a second on its way doesn't set it back; a clock far ahead is.
    p.link.send({ m: "tick", n: s.head, nowMs: s.clock.now() - 1000 });
    expect(p.lw.gameMinute()).toBeCloseTo(s.r.w.t + 42, 6);
    p.link.send({ m: "tick", n: s.head, nowMs: s.clock.now() - 60_000 });
    expect(p.lw.gameMinute()).toBeCloseTo(s.r.w.t + 38, 6);
    // A day of the clock left out: the game minute is what it was before the outage.
    s.moveClock(24 * s.r.info.msPerGameHour);
    s.clock.add(24 * s.r.info.msPerGameHour);
    s.tick();
    await turns(p.lw);
    expect(p.lw.gameMinute()).toBeCloseTo(minute(s.clock.now()) - DAY, 6);
    const q = await page(s);
    expect(q.lw.gameMinute()).toBeCloseTo(p.lw.gameMinute(), 6);
  });

  it("waits at the hour's end for an hour step that is late, and steps none itself", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    const t = s.r.w.t;
    s.clock.addMinutes(45);
    await turns(p.lw);
    expect([p.lw.w.t, p.lw.gameMinute(), p.lw.msUntil(t + 60)]).toEqual([t, t + 60, 0]);
    // An order in that wait goes through: the server decides which side of the step it lands on.
    const r = await p.lw.submit(NIGHT);
    await until(p.lw, () => p.results.length === 1);
    expect(r.s).toBe(s.head);
    s.clock.addMinutes(-60);
    await s.hours(1);
    await until(p.lw, () => p.lw.w.t === t + 60);
    expect(p.lw.gameMinute()).toBeCloseTo(t + 75, 6);
    expect(together(p, s)).toBe(true);
  });
});

describe("an order", () => {
  it("goes out with an id of its own, for the company in view, and its answer comes after submit has settled", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    const order: string[] = [];
    p.lw.onOwnResult = (r, res) => void order.push(`result ${r.s} ${res.ok}`);
    const sent = p.lw.submit(NIGHT).then((r) => {
      order.push(`sent ${r.s}`);
      return r;
    });
    expect(p.lw.pending()).toMatchObject([{ s: -1, at: s.r.w.t + 30, a: NIGHT }]);
    const r = await sent;
    expect(r).toEqual({ s: s.head, at: s.r.w.t + 30, a: NIGHT });
    await until(p.lw, () => order.length === 2);
    expect(order).toEqual([`sent ${s.head}`, `result ${s.head} true`]);
    expect(p.lw.pending()).toEqual([]);
    expect(p.link.asked[0]!.cid).toMatch(/^[0-9a-f]{32}$/);
    await p.lw.submit(NIGHT);
    expect(p.link.asked[1]!.cid).not.toBe(p.link.asked[0]!.cid);
    expect(p.link.asked[1]!.as).toBeUndefined();
    await p.lw.submit({ type: "wait" }, "brokerage");
    expect(p.link.asked[2]!.as).toBe("brokerage");
  });

  it("answered before its entry comes stays pending until the world here has it", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.hold = true;
    const r = await p.lw.submit(NIGHT);
    await turns(p.lw);
    expect(p.results).toEqual([]);
    expect(p.lw.pending()).toEqual([r]);
    p.link.letGo();
    await until(p.lw, () => p.results.length > 0);
    expect(p.results).toEqual([[r, { ok: true }]]);
    expect(p.lw.pending()).toEqual([]);
  });

  it("whose entry comes before its answer is told once, after the answer", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.answers = "held";
    const sent = p.lw.submit(REFUSED);
    await until(p.lw, () => together(p, s) && s.entries.at(-1)!.k === "order");
    await turns(p.lw);
    expect(p.results).toEqual([]);
    expect(p.lw.pending()).toHaveLength(1);
    p.link.answer();
    const r = await sent;
    await until(p.lw, () => p.results.length > 0);
    await turns(p.lw);
    // The engine refused it: it is in the list all the same, and the engine's words are the answer.
    expect(p.results).toEqual([[r, { ok: false, reason: expect.any(String) }]]);
    expect(r.s).toBe(s.head);
  });

  it("that doesn't go into the list rejects in words for the player, and nothing waits for it", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    expect(await says(p.lw.submit(JOIN))).toBe("you already have a company");
    expect(await says(p.lw.submit({ ...NIGHT, note: "x".repeat(600) } as unknown as LiveAction))).toBe("that order is too long to send");
    expect(p.link.asked).toEqual([]);
    p.link.order = () => Promise.resolve({ ok: false, code: "rate", reason: "That's a lot of orders in a minute. Try again shortly." });
    expect(await says(p.lw.submit(NIGHT))).toBe("that's a lot of orders in a minute. Try again shortly.");
    for (const state of ["catching-up", "stopped"] as const) {
      s.setState(state);
      expect(p.lw.trouble).toBe(state);
      expect(p.lw.troubleWords()).toBe(SERVER_WORDS[state]);
      expect(await says(p.lw.submit(NIGHT))).toBe(CANT_SEND[state]);
    }
    s.setState("open");
    expect(p.troubles).toEqual(["catching-up", "stopped", null]);
    expect([p.lw.pending(), p.results, s.head]).toEqual([[], [], base.entries.length]);
  });

  it("with no answer has the place of its entry when that has come: the engine's answer follows as for any order", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.answers = "lost";
    for (const [k, a, ok] of [[1, NIGHT, true], [2, REFUSED, false]] as const) {
      const r = await p.lw.submit(a);
      expect(r).toMatchObject({ s: s.head, a });
      expect([r.unsure, r.late]).toEqual([undefined, undefined]);
      await until(p.lw, () => p.results.length === k);
      expect(p.results[k - 1]).toMatchObject([{ s: r.s, a }, { ok }]);
    }
    await turns(p.lw);
    expect([p.results.length, p.lost, p.lw.pending()]).toEqual([2, [], []]);
  });

  it("with no answer waits for its entry, and gives the engine's answer to the order it settled with", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.answers = "lost";
    p.link.hold = true; // the entry is late, too
    const r = await p.lw.submit(REFUSED);
    expect(r).toMatchObject({ a: REFUSED, unsure: true });
    expect(r.s).toBeLessThan(0);
    expect(p.lw.pending()).toEqual([r]);
    p.link.letGo();
    await until(p.lw, () => p.results.length === 1);
    expect(p.results[0]).toMatchObject([{ s: r.s, a: REFUSED }, { ok: false }]);
    expect(p.results[0]![1].ok === false && p.results[0]![1].reason).toBeTruthy();
    await turns(p.lw);
    expect([p.results.length, p.lost, p.lw.pending()]).toEqual([1, [], []]);
  });

  it("with no answer still gets its entry when the same order, sent again meanwhile, is refused without a place", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.answers = "lost";
    p.link.hold = true;
    const r = await p.lw.submit(REFUSED);
    let refuse = (): void => undefined;
    p.link.order = () => new Promise((done) => (refuse = () => done({ ok: false, code: "closed", reason: "the server is shutting down" })));
    const second = says(p.lw.submit(REFUSED));
    p.link.letGo(); // either of the two may be the one in the list
    await turns(p.lw);
    expect(p.results).toEqual([]);
    refuse();
    expect(await second).toMatch(/shutting down/);
    await turns(p.lw);
    expect(p.results).toMatchObject([[{ s: r.s, a: REFUSED }, { ok: false }]]);
    expect([p.lost, p.lw.pending()]).toEqual([[], []]);
  });

  it("with no answer and no entry is given up once the server's list has been seen to its end a while after the last try", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.order = () => Promise.reject(new LinkError("offline", "the test's: it never got there"));
    const starts = p.link.starts;
    const r = await p.lw.submit(NIGHT);
    expect(r.unsure).toBe(true);
    await turns(p.lw);
    expect(p.link.starts).toBe(starts + 1); // asked where the world stands
    s.clock.add(5_000);
    s.tick();
    await turns(p.lw);
    // An order of the same kind for something else, and the same one of another player, are not it.
    s.order(ADA, { cid: "another-page-1", a: { ...NIGHT, choice: "truck" } });
    s.order(PLAYERS[1]!, { cid: "another-page-2", a: NIGHT });
    await turns(p.lw);
    expect([p.lost, p.lw.pending()]).toEqual([[], [r]]);
    s.clock.add(10_000);
    s.tick();
    await turns(p.lw);
    expect([p.lost, p.lw.pending()]).toEqual([[[r, true]], []]);
    expect(p.results.filter(([x]) => x.s === r.s)).toEqual([]);
  });

  it("with no answer isn't given up while the world is closed or the connection is gone", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.order = () => Promise.reject(new LinkError("offline", "the test's: no answer"));
    p.link.drop();
    p.link.restore();
    await turns(p.lw);
    const r = await p.lw.submit(NIGHT);
    s.setState("catching-up");
    for (let i = 0; i < 3; i++) {
      s.clock.add(20_000);
      s.tick();
      await turns(p.lw);
    }
    p.link.drop();
    s.clock.add(20_000);
    await turns(p.lw);
    expect([p.lost, p.lw.pending()]).toEqual([[], [r]]);
    // It was in the list after all.
    s.state = "open";
    s.order(ADA, { cid: "the-order-itself", a: NIGHT });
    p.link.restore();
    await until(p.lw, () => p.results.length === 1);
    expect(p.results).toMatchObject([[{ s: r.s }, { ok: true }]]);
    expect(p.lost).toEqual([]);
  });

  it("with no answer is told when it passes in a rebuild, and what became of it can't be found when the entries went by unseen", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.answers = "lost";
    p.link.hold = true;
    const r = await p.lw.submit(NIGHT);
    p.link.hold = false;
    await p.lw.rebuild();
    await until(p.lw, () => p.results.length === 1);
    expect(p.results).toMatchObject([[{ s: r.s }, { ok: true }]]);
    // The next one's entry is behind the cut the page starts from.
    p.link.hold = true;
    const q = await p.lw.submit(REFUSED);
    await s.toMidnight();
    p.link.hold = false;
    await p.lw.rebuild();
    await turns(p.lw);
    expect(p.lost).toEqual([[q, false]]);
    expect([p.results.length, p.lw.pending()]).toEqual([1, []]);
  });

  it("with no answer rejects in whole sentences once the session has ended", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.order = () => Promise.reject(new LinkError("signed-out", "the test's: no word of the order"));
    const e = await p.lw.submit(NIGHT).then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(NoAnswer);
    expect(e).toMatchObject({ message: PLAY.noAnswer, whole: true });
    expect([p.lw.trouble, p.lw.pending()]).toEqual(["signed-out", []]);
  });

  it("of two alike, only one of which the server has, each gets what is its own", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    const give = p.link.order.bind(p.link);
    p.link.answers = "held";
    const first = p.lw.submit(NIGHT); // the server has it, and its answer takes a while
    await turns(p.lw);
    p.link.order = () => Promise.reject(new LinkError("offline", "the test's: it never got there"));
    const second = await p.lw.submit(NIGHT);
    expect(second.unsure).toBe(true);
    p.link.answer();
    const r = await first;
    await until(p.lw, () => p.results.length === 1);
    expect(p.results).toMatchObject([[{ s: r.s }, { ok: true }]]);
    // A form of a second brokerage or company waits for word of the first.
    p.link.order = give;
    s.clock.add(1);
    s.tick();
    await turns(p.lw);
    s.clock.add(20_000);
    s.tick();
    await turns(p.lw);
    expect([p.lost, p.results.length]).toEqual([[[second, true]], 1]);
  });

  it("the server has, and stopped before it could answer: it is sent, waits, and the engine's own answer comes with its entry", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.answers = "late";
    for (const [a, ok] of [[NIGHT, true], [REFUSED, false]] as const) {
      p.link.hold = true;
      const r = await p.lw.submit(a);
      expect(r).toMatchObject({ s: s.head, a, late: true });
      await turns(p.lw);
      expect([p.lw.pending().map((x) => x.s), p.results]).toEqual([[s.head], []]);
      p.link.letGo();
      await until(p.lw, () => p.results.length > 0);
      expect(p.results).toMatchObject([[{ s: s.head, a }, { ok }]]);
      expect(p.lw.pending()).toEqual([]);
      p.results.length = 0;
    }
    // One that is answered isn't late.
    p.link.answers = "now";
    expect((await p.lw.submit(NIGHT)).late).toBeUndefined();
    await until(p.lw, () => p.results.length === 1);
  });

  it("the same with the world made again meanwhile: answered once, when the new world is up; a join by onJoin", async () => {
    const s = await FakeServer.of(base);
    for (const [player, a] of [[ADA, REFUSED], [NEW, JOIN]] as const) {
      const p = await page(s, { player });
      p.link.answers = "late";
      p.link.hold = true;
      const r = await p.lw.submit(a);
      p.link.hold = false;
      p.link.send({ m: "restart", why: "away" });
      await p.lw.rebuild();
      await turns(p.lw);
      expect(p.lw.pending()).toEqual([]);
      if (a === JOIN) expect([p.joins, p.results]).toEqual([[`${NEW} Seventh Freight`], []]);
      else expect(p.results).toMatchObject([[{ s: r.s, a }, { ok: false }]]);
      p.lw.close();
    }
  });

  it("from the player's other page is heard here too, and another player's isn't", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    s.order(PLAYERS[1]!, { cid: "other-0001", a: NIGHT });
    s.order(ADA, { cid: "mine-00001", a: REFUSED });
    await until(p.lw, () => p.results.length > 0);
    expect(p.results).toMatchObject([[{ s: s.head, a: REFUSED }, { ok: false }]]);
  });

  it("a join: pending, then the company, heard by onJoin alone; a second one isn't sent", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s, { player: NEW });
    const watcher = await page(s);
    p.link.hold = true;
    await p.lw.submit(JOIN);
    expect(p.lw.pending().map((r) => r.a.type)).toEqual(["join"]);
    expect(await says(p.lw.submit(JOIN))).toBe("you already have a company");
    p.link.letGo();
    await until(p.lw, () => p.lw.carrier !== null);
    await turns(p.lw);
    expect([p.joins, p.results]).toEqual([[`${NEW} Seventh Freight`], []]);
    expect([p.lw.player, p.lw.brokerage]).toEqual([p.lw.carrier, null]);
    await until(watcher.lw, () => watcher.joins.length > 0);
    expect(watcher.joins).toEqual([`${NEW} Seventh Freight`]);
  });

  it("sent before a rebuild and passed in it gets its answer when the new world is up", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s, { player: NEW });
    p.link.hold = true;
    await p.lw.submit(JOIN);
    p.link.hold = false;
    p.link.send({ m: "restart", why: "away" });
    expect(p.lw.needRebuild).toBe(true);
    await p.lw.rebuild();
    await until(p.lw, () => p.joins.length > 0);
    expect(p.joins).toEqual([`${NEW} Seventh Freight`]);
    expect(p.lw.pending()).toEqual([]);
  });

  it("a report from a page that can't go on says where its world stopped, and why", async () => {
    const p = await page(await FakeServer.of(base));
    const r = { kind: "bug", text: "It stopped", atMs: 1, day: 2, t: 1, tab: "fleet", company: null, truckId: null, ua: "test" } as const;
    await p.lw.report(r);
    p.lw.broken = { at: 7, reason: "x is not a function", reload: true };
    await p.lw.report(r);
    expect(p.link.reports.map((x) => (x as { stopped?: unknown }).stopped)).toEqual([undefined, { at: 7, reason: "x is not a function", reload: true }]);
  });

  it("the brokerage in view gives its own orders, and a report carries the player's last ones", async () => {
    const s = await FakeServer.of(base);
    const has = PLAYERS.find((x) => s.r.carrier(x)!.partnerId);
    expect(has).toBeDefined();
    const p = await page(s, { player: has! });
    p.lw.inView = "brokerage";
    expect(p.lw.player).toBe(p.lw.brokerage);
    expect(p.lw.brokerage!.role).toBe("broker");
    expect(await says(p.lw.submit({ type: "form_brokerage", name: "Two", capitalFd: 5 } as LiveAction))).toBe("you already have a brokerage");
    await p.lw.submit({ type: "wait" });
    expect(p.link.asked.at(-1)!.as).toBe("brokerage");
    await p.lw.submit(NIGHT, "carrier");
    expect(p.link.asked.at(-1)!.as).toBeUndefined();
    await turns(p.lw);
    await p.lw.report({ kind: "bug", text: "It rained on my truck", atMs: 1, day: 2, t: 1, tab: "fleet", company: null, truckId: null, ua: "test" });
    expect(p.link.reports[0]).toMatchObject({ text: "It rained on my truck", ruleset: s.r.info.ruleset });
    expect(p.link.reports[0]!.acts.slice(-2)).toEqual([{ type: "wait", at: s.r.w.t + 30 }, { type: "set_night_stop", at: s.r.w.t + 30 }]);
  });
});

describe("a stream that is cut", () => {
  it("leaves the picture and stops the clock at the hour's end; orders are refused at once; then it goes on where it was", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    const t = s.r.w.t;
    p.link.drop();
    expect([p.lw.trouble, p.lw.writer]).toEqual(["offline", false]);
    expect(await says(p.lw.submit(NIGHT))).toBe(CANT_SEND.offline);
    expect(p.link.asked).toEqual([]);
    await s.hours(30);
    s.order(PLAYERS[1]!, { cid: "other-0001", a: NIGHT });
    await turns(p.lw);
    expect([p.lw.w.t, p.lw.gameMinute()]).toEqual([t, t + 60]);
    p.link.restore();
    await until(p.lw, () => p.lw.w.t === s.r.w.t);
    expect(together(p, s)).toBe(true);
    expect([p.lw.trouble, p.lw.writer, p.lw.needRebuild]).toEqual([null, true, false]);
    // The day that ended meanwhile is compared all the same: its mark is asked for.
    await agreed(p, 3);
    expect(p.link.cutDays).toEqual([2]);
    expect(p.link.differed).toEqual([]);
  });

  it("for more than two days: it starts again from the server's cut, with the old picture until then", async () => {
    const s = await FakeServer.of(base);
    const cuts = memoryCuts();
    const p = await page(s, { cuts });
    const t = s.r.w.t;
    p.link.drop();
    await s.hours(60);
    p.link.restore();
    await until(p.lw, () => p.lw.needRebuild);
    expect(p.lw.quietRebuild).toBe(true);
    p.link.hold = true;
    const job = p.lw.rebuild();
    await turns(p.lw);
    expect([p.lw.w.t, p.lw.replaying, p.lw.advance(1)]).toEqual([t, true, false]);
    p.link.letGo();
    await job;
    expect(p.link.cutDays).toEqual([2, 4]);
    expect(together(p, s)).toBe(true);
    expect(p.lw.replaying).toBe(false);
  });

  it("with an entry lost on the way: opened again from the last one, and made again if that doesn't help", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    let lost = 1;
    p.link.change = (m) => (m.m === "entry" && lost-- > 0 ? null : m);
    const n = s.head;
    await s.hours(2);
    await until(p.lw, () => p.lw.w.t === s.r.w.t);
    expect(p.link.streams.slice(1)).toEqual([n]);
    expect(together(p, s)).toBe(true);
    // One that never comes this way.
    const gone = s.head + 1;
    p.link.change = (m) => (m.m === "entry" && m.e.n === gone ? null : m);
    await s.hours(2);
    await until(p.lw, () => p.lw.needRebuild);
    p.link.change = null;
    await p.lw.rebuild();
    expect(together(p, s)).toBe(true);
    // The last entry lost, with none after it to show the gap: the ticks do.
    lost = 1;
    p.link.change = (m) => (m.m === "entry" && lost-- > 0 ? null : m);
    await s.hours(1);
    for (let i = 0; i < 3; i++) s.tick();
    await until(p.lw, () => p.lw.w.t === s.r.w.t);
    expect(together(p, s)).toBe(true);
  });

  it("a state said meanwhile is asked for", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    s.setState("catching-up");
    p.link.drop();
    s.setState("open");
    p.link.restore();
    await until(p.lw, () => p.lw.trouble === null, "the open state");
    await turns(p.lw);
    // And one whose message was lost on a stream that held.
    p.link.change = (m) => (m.m === "state" && m.state === "open" ? null : m);
    s.setState("catching-up");
    s.setState("open");
    for (let i = 0; i < 3; i++) s.tick();
    await until(p.lw, () => p.lw.trouble === null, "the open state");
  });
});

describe("the world's state", () => {
  it("is the stream's, when it said one while the start's answer was on its way", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.drop();
    s.state = "catching-up";
    // The answer is made now, and read once the stream has said that the world is open.
    const start = p.link.start.bind(p.link);
    let go = (): void => undefined;
    p.link.start = async () => {
      const x = await start();
      await new Promise<void>((r) => (go = r));
      return x;
    };
    p.link.restore();
    await turns(p.lw);
    s.setState("open");
    go();
    await turns(p.lw);
    expect(p.lw.trouble).toBeNull();
    expect(p.troubles.at(-1)).toBeNull();
    p.link.start = start;
    expect(await p.lw.submit(NIGHT)).toMatchObject({ s: s.head });
  });

  it("is each stream's first word: a page told that the world catches up goes in as soon as its stream says it is open", async () => {
    const s = await FakeServer.of(base);
    const link = new FakeLink(s, ADA);
    // The entries it lacks come a while after the stream's first word.
    const stream = link.open.bind(link);
    link.open = (after, on, down) => stream(after, (m) => void (m.m === "entry" ? setTimeout(() => on(m), 15) : on(m)), down);
    s.state = "catching-up";
    const lw = await ServerWorld.open(link, { cuts: null, mono: s.clock.now });
    open.push(lw);
    s.state = "open"; // before the page's stream is there: nobody tells it of the change
    await s.hours(3);
    const hours: number[] = [];
    lw.onHour = (w) => void (lw.replaying || hours.push(w.t));
    await lw.rebuild();
    expect([lw.trouble, lw.writer, lw.w.t, link.starts]).toEqual([null, true, s.r.w.t, 1]);
    // What came with it was no play: it was there before the page.
    expect(hours).toEqual([]);
  });
});

describe("a day's end", () => {
  /** A change to the page's world that the server's doesn't have. */
  const spoil = (p: Page): void => void (p.lw.w.companies[0]!.name += " x");

  it("that agrees says so and changes nothing", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    for (const day of [3, 4]) {
      await s.toMidnight();
      await agreed(p, day);
    }
    expect(p.days).toEqual([[3, true], [4, true]]);
    expect([p.lw.needRebuild, p.link.differed, p.link.cutDays]).toEqual([false, [], [2]]);
  });

  it("that differs is told to the server, and the page starts again from the server's cut; two days in a row, it says so", async () => {
    const s = await FakeServer.of(base);
    const cuts = memoryCuts();
    const p = await page(s, { cuts });
    await s.toMidnight();
    await agreed(p, 3);
    spoil(p);
    await s.toMidnight();
    await until(p.lw, () => p.lw.needRebuild);
    expect(p.lw.quietRebuild).toBe(true);
    expect(p.link.differed).toMatchObject([{ day: 4, engine: "Chrome/140", mine: { day: 4, n: s.days.at(-1)!.n, rh: s.days.at(-1)!.rh } }]);
    expect(p.link.differed[0]!.mine.hash).not.toBe(s.days.at(-1)!.hash);
    expect(p.lw.trouble).toBeNull();
    await s.hours(2);
    await p.lw.rebuild();
    // From the server's cut of that day, not from this browser's own of the day before.
    expect(p.link.cutDays).toEqual([2, 4]);
    expect(together(p, s)).toBe(true);

    spoil(p);
    await s.toMidnight();
    await until(p.lw, () => p.lw.needRebuild);
    expect(p.lw.trouble).toBe("browser");
    expect(p.lw.troubleWords()).toBe(SERVER_WORDS.browser("Safari or Firefox"));
    await p.lw.rebuild();
    expect(p.lw.writer).toBe(true);
    // A day that agrees clears it.
    await s.toMidnight();
    await agreed(p, 6);
    expect(p.lw.trouble).toBeNull();
    expect(p.link.differed.map((d) => d.day)).toEqual([4, 5]);
    // Only the days the two agreed on were kept.
    await until(p.lw, () => cuts.cuts.size === 2, "the cuts");
    expect([...cuts.cuts.values()].map((c) => c.t / DAY).sort()).toEqual([3, 6]);
  });

  it("that differs again in the world made again isn't told or tried again that day", async () => {
    const s = await FakeServer.of(base);
    s.makesCuts = false;
    const p = await page(s);
    // Whatever the page works out for day three, the server's mark says another hash.
    const wrong = (d: DayMark): DayMark => (d.day === 3 ? { ...d, hash: "f".repeat(64) } : d);
    p.link.change = (m: ServerMsg) => (m.m === "day" ? { ...m, d: wrong(m.d) } : m);
    const { start } = p.link;
    p.link.start = async () => {
      const x = await start.call(p.link);
      return { ...x, days: x.days.map(wrong) };
    };
    await s.toMidnight();
    await until(p.lw, () => p.lw.needRebuild);
    await p.lw.rebuild();
    await until(p.lw, () => p.days.length === 2);
    await turns(p.lw);
    expect(p.days).toEqual([[3, false], [3, false]]);
    expect([p.lw.needRebuild, p.link.differed.length, p.link.cutDays]).toEqual([false, 1, [2, 2]]);
  });

  it("whose hour the page's engine can't step: made again from the server's cut, and at a second time it stops there", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = await FakeServer.of(base);
    const p = await page(s);
    const hole = (w: ServerWorld["w"]): void => void ((w as unknown as { trucks: unknown }).trucks = null);
    hole(p.lw.w);
    const n = s.head + 1;
    await s.hours(1);
    await until(p.lw, () => p.lw.needRebuild);
    expect(p.lw.broken).toBeNull();
    await p.lw.rebuild();
    expect(together(p, s)).toBe(true);
    // The same entry once more, in the world made again.
    const q = await page(s);
    hole(q.lw.w);
    await s.hours(1);
    await until(q.lw, () => q.lw.needRebuild);
    q.lw.onHour = (w) => {
      if (w.t === s.r.w.t - 60) hole(w);
    };
    await q.lw.rebuild();
    expect(q.lw.broken).toMatchObject({ at: s.r.w.t - 60, reload: true, reason: expect.stringContaining(`in entry ${n + 1}`) });
    expect([q.lw.needRebuild, q.lw.writer, q.lw.advance(5)]).toEqual([false, false, true]);
    expect(await says(q.lw.submit(NIGHT))).toBe(CANT_SEND.broken);
  });
});

describe("the end of a session", () => {
  it("signed out while playing: nothing more is heard or sent, and nothing starts again", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.send({ m: "restart", why: "signed-out" });
    expect([p.lw.trouble, p.lw.writer, p.lw.needRebuild, p.link.isOpen]).toEqual(["signed-out", false, false, false]);
    const t = p.lw.w.t;
    await s.hours(1);
    await turns(p.lw);
    expect(p.lw.w.t).toBe(t);
    expect(await says(p.lw.submit(NIGHT))).toBe(CANT_SEND["signed-out"]);
    expect(await p.lw.retakeLease()).toBe(false);
    await p.lw.rebuild();
    expect(p.link.starts).toBe(1);
  });

  it("found out by an order's answer: signed out, or suspended", async () => {
    const s = await FakeServer.of(base);
    for (const code of ["signed-out", "suspended"] as const) {
      const p = await page(s);
      p.link.order = () => Promise.resolve({ ok: false, code, reason: "the server's own" });
      expect(await says(p.lw.submit(NIGHT))).toBe(CANT_SEND[code]);
      expect([p.lw.trouble, p.lw.writer, p.lw.pending()]).toEqual([code, false, []]);
    }
  });

  it("a new release: said by the server, or found when the stream comes back", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.send({ m: "restart", why: "release" });
    expect(p.troubles).toEqual(["release"]);
    const q = await page(s, { pageBuild: "page-1" });
    q.link.drop();
    s.pageBuild = "page-2";
    q.link.restore();
    await until(q.lw, () => q.lw.trouble === "release");
  });

  it("open elsewhere: it can be taken up again here", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s);
    p.link.send({ m: "restart", why: "elsewhere" });
    expect([p.lw.trouble, p.lw.writer]).toEqual(["elsewhere", false]);
    await s.hours(3);
    expect(await p.lw.retakeLease()).toBe(true);
    expect([p.lw.trouble, p.lw.writer]).toEqual([null, true]);
    expect(together(p, s)).toBe(true);
    expect(await p.lw.retakeLease()).toBe(true);
  });

  it("a page that closes while it starts lets go of everything", async () => {
    const s = await FakeServer.of(base);
    const p = await page(s, { ready: false });
    p.link.hold = true;
    const job = p.lw.rebuild();
    await beat(5);
    p.lw.close();
    await job;
    expect([p.link.isOpen, p.lw.writer]).toEqual([false, false]);
  });

  it("names another browser than the one it runs in, and speaks in whole sentences", () => {
    expect(otherBrowser("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36")).toBe("Safari or Firefox");
    expect(otherBrowser("Mozilla/5.0 Gecko/20100101 Firefox/140.0")).toBe("Chrome or Edge");
    for (const x of Object.values(SERVER_WORDS)) expect(typeof x === "string" ? x : x("Safari")).toMatch(/^[A-Z].*\.$/);
  });

  it("gives its reasons in the engine's form, and a report's like them", async () => {
    const { noReason, ...reasons } = CANT_SEND;
    // One sentence has no period at its end; one of two has.
    for (const x of [...Object.values(reasons), ...Object.values(CANT_REPORT)]) expect(x).toMatch(/\. /.test(x) ? /^[a-z].*\.$/ : /^[a-z][^.]*$/);
    expect(noReason).toMatch(/^[A-Z].*\.$/);
    const p = await page(await FakeServer.of(base));
    const report = { kind: "bug", text: "It rained on my truck", atMs: 1, day: 2, t: 1, tab: "fleet", company: null, truckId: null, ua: "test" } as const;
    for (const [fault, words] of [["offline", CANT_REPORT.lost], ["signed-out", CANT_REPORT["signed-out"]], ["suspended", CANT_REPORT.suspended]] as const) {
      p.link.fault = fault;
      expect(await says(p.lw.report(report))).toBe(words);
    }
  });

  it("is a session as the screens know one", async () => {
    const s: LiveSession = (await page(await FakeServer.of(base))).lw;
    expect([s.kind, s.earlyStamps]).toEqual(["live", []]);
  });
});

describe("the link over HTTP", () => {
  let http: HttpServer | null = null;
  afterEach(async () => {
    for (const p of open.splice(0)) p.close();
    await http?.close();
    http = null;
  });
  const quick = { EventSource: NodeEventSource as unknown as new (url: string) => EventSource, orderWaitsMs: [5, 5], streamWaitsMs: [10], requestMs: 5000 };

  it("a whole session: the start, the cut, the stream, orders, a stream cut and back, and a day's end", async () => {
    const s = await FakeServer.of(base);
    http = await serveHttp(s, ADA);
    const link = httpLink(http.base, quick);
    expect(await link.me()).toEqual({ player: ADA });
    const lw = await ServerWorld.open(link, { cuts: null, mono: s.clock.now, retryMs: [5] });
    open.push(lw);
    const results: number[] = [];
    lw.onOwnResult = (r) => void results.push(r.s);
    const days: [number, boolean][] = [];
    lw.onDay = (m, same) => void days.push([m.day, same]);
    await lw.rebuild();
    expect(world(lw) === world(s.r)).toBe(true);
    const r = await lw.submit(NIGHT);
    await until(lw, () => results.length === 1);
    expect(results).toEqual([r.s]);
    http.cutStreams();
    await until(lw, () => lw.trouble === "offline");
    await s.toMidnight();
    await until(lw, () => days.length === 1);
    expect(days).toEqual([[3, true]]);
    expect([lw.trouble, lw.writer]).toEqual([null, true]);
    expect(world(lw) === world(s.r)).toBe(true);
    // The browser named the last entry it had, and the server went on from there.
    const back = http.calls.filter((c) => c.url.startsWith("/api/stream")).map((c) => c.lastId);
    expect(back[0]).toBeNull();
    expect(back.at(-1)).toBe(String(r.s));
  });

  it("an order whose answer is lost is sent again with one id, and counts once", async () => {
    const s = await FakeServer.of(base);
    http = await serveHttp(s, ADA);
    const link = httpLink(http.base, quick);
    http.loseAnswers = 2;
    const n = s.head;
    expect(await link.order({ cid: "one-order-1", a: NIGHT })).toMatchObject({ ok: true, n: n + 1 });
    expect(http.calls.map((c) => (JSON.parse(c.body) as { cid: string }).cid)).toEqual(["one-order-1", "one-order-1", "one-order-1"]);
    expect(s.head).toBe(n + 1);
    http.loseAnswers = 3;
    await expect(link.order({ cid: "one-order-2", a: NIGHT })).rejects.toMatchObject({ why: "offline" });
  });

  it("answers for nobody signed in, an order too long, and a server that isn't itself; a body that doesn't read is never quoted", async () => {
    const s = await FakeServer.of(base);
    http = await serveHttp(s, ADA);
    const link = httpLink(http.base, quick);
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await link.signIn("good")).toEqual({ ok: true });
    expect(await link.signIn("spent")).toEqual({ ok: false, why: "used" });
    http.refuse = { status: 401, body: "{}" };
    expect(await link.me()).toBeNull();
    await expect(link.start()).rejects.toMatchObject({ why: "signed-out" });
    expect(await link.order({ cid: "one-order-1", a: NIGHT })).toMatchObject({ ok: false, code: "signed-out" });
    http.refuse = { status: 413, body: "" };
    expect(await link.order({ cid: "one-order-1", a: NIGHT })).toMatchObject({ ok: false, code: "shape" });
    // A suspended account, in every request; and a 403 for another reason is a server that can't be asked.
    http.refuse = { status: 403, body: JSON.stringify({ error: "suspended" }) };
    for (const call of [link.me, link.start, () => link.report({} as never), () => link.cut(s.cuts[0]!.ref)]) await expect(call()).rejects.toMatchObject({ why: "suspended" });
    http.refuse = { status: 403, body: JSON.stringify({ error: "origin" }) };
    await expect(link.me()).rejects.toMatchObject({ why: "offline" });
    for (const why of ["unknown", "used", "expired", "suspended", "rate"] as const) {
      http.refuse = { status: 403, body: JSON.stringify({ ok: false, why }) };
      expect(await link.signIn("good")).toEqual({ ok: false, why });
    }
    http.refuse = { status: 200, body: JSON.stringify({ ok: false, why: "something else" }) };
    expect(await link.signIn("good")).toEqual({ ok: false, why: "offline" });
    http.refuse = { status: 429, body: JSON.stringify({ ok: false, code: "rate", reason: "Slow down a little." }) };
    expect(await link.order({ cid: "one-order-1", a: NIGHT })).toEqual({ ok: false, code: "rate", reason: "Slow down a little." });
    http.refuse = { status: 200, body: "<html>quoteme</html>" };
    for (const call of [link.start(), link.me(), link.order({ cid: "one-order-1", a: NIGHT })]) {
      const e = await call.then(() => null, (x: unknown) => x as LinkError);
      expect(e).toMatchObject({ why: "offline" });
      expect(e!.message).not.toContain("quoteme");
    }
    expect(await link.signIn("good")).toEqual({ ok: false, why: "offline" });
    expect(said).not.toHaveBeenCalled();
    await http.close();
    http = null;
    await expect(link.me()).rejects.toMatchObject({ why: "offline" });
  });

  it("a cut's bytes are checked against its name before anything reads them", async () => {
    const s = await FakeServer.of(base);
    http = await serveHttp(s, ADA);
    const link = httpLink(http.base, quick);
    const { ref } = s.cuts[1]!;
    expect((await link.cut(ref)) === base.cuts[1]!.text).toBe(true);
    await expect(link.cut({ ...ref, sha: s.cuts[0]!.ref.sha })).rejects.toMatchObject({ why: "damaged" });
    await expect(link.cut({ ...ref, bytes: ref.bytes + 1 })).rejects.toMatchObject({ why: "damaged" });
    await expect(link.cut({ ...ref, url: "https://example.com/api/cut/2-0" })).rejects.toMatchObject({ why: "damaged" });
    expect(http.calls.every((c) => c.url.startsWith("/api/cut/"))).toBe(true);
  });

  it("a cut may take as long as it needs while its bytes keep coming, and one that stops coming is given up and asked for again", async () => {
    const s = await FakeServer.of(base);
    // A tenth of the page's own wait, and of the time of a cut of 940 KB at 75 KB a second: longer than one wait.
    const gz = new Uint8Array(gzipSync(randomBytes(940_000)));
    const ref = { ...s.cuts[1]!.ref, bytes: gz.length, sha: createHash("sha256").update(gz).digest("hex") };
    let slow = true;
    const web = createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(gz.length) });
      let sent = 0;
      const t = setInterval(() => {
        if (res.destroyed || sent >= gz.length || (!slow && sent >= gz.length / 2)) return clearInterval(t), void (sent >= gz.length && res.end());
        res.write(gz.subarray(sent, (sent += 37_500)));
      }, 50);
    });
    await new Promise<void>((r) => web.listen(0, "127.0.0.1", r));
    try {
      const link = httpLink(`http://127.0.0.1:${(web.address() as AddressInfo).port}`, { requestMs: 1_000 });
      let from = performance.now();
      expect((await link.cut(ref)).length).toBeGreaterThan(800_000);
      expect(performance.now() - from).toBeGreaterThan(1_100);
      slow = false;
      from = performance.now();
      await expect(link.cut(ref)).rejects.toMatchObject({ why: "offline" });
      expect(performance.now() - from).toBeGreaterThan(1_400); // the half that came, and the wait after it
      await expect(link.cut({ ...ref, bytes: 100_000 })).rejects.toMatchObject({ why: "damaged" }); // longer than its name says
    } finally {
      web.closeAllConnections();
      await new Promise((r) => web.close(r));
    }
    // A page whose first download stops partway gets its world from the next one.
    http = await serveHttp(s, ADA);
    let cuts = 0;
    const link = httpLink(http.base, {
      ...quick,
      requestMs: 200,
      fetch: async (url, init) => {
        const r = await fetch(url, init);
        if (!String(url).includes("/api/cut/") || cuts++ > 0) return r;
        const half = new Uint8Array(await r.arrayBuffer()).slice(0, 1_000);
        return new Response(new ReadableStream({ start: (c) => (c.enqueue(half), init!.signal!.addEventListener("abort", () => c.error(new Error("the test's: aborted")))) }));
      },
    });
    const lw = await ServerWorld.open(link, { cuts: null, mono: s.clock.now, retryMs: [2, 5] });
    open.push(lw);
    await lw.rebuild();
    expect(cuts).toBe(2);
    expect(world(lw) === world(s.r)).toBe(true);
  });

  it("an order is refused only when the answer says so of every try of it", async () => {
    const ask = { cid: "0123456789", a: NIGHT };
    const say = (status: number, body: unknown) => () => new Response(JSON.stringify(body), { status });
    const none = (): Response => {
      throw new TypeError("the test's: no answer");
    };
    const shut = say(200, { ok: false, code: "closed", reason: "the server is shutting down" });
    const link = (...tries: (() => Response)[]) => {
      let i = 0;
      const l = httpLink("http://test", { ...quick, orderWaitsMs: [1, 1], fetch: async () => tries[Math.min(i++, tries.length - 1)]!() });
      return { order: () => l.order(ask), tries: () => i };
    };
    for (const [r, code] of [[shut, "closed"], [say(401, { ok: false, code: "signed-out", reason: "" }), "signed-out"], [say(403, { error: "suspended" }), "suspended"]] as const) {
      expect(await link(r).order()).toMatchObject({ ok: false, code });
      const x = link(none, r, none);
      await expect(x.order()).rejects.toMatchObject({ name: "LinkError", why: code === "closed" ? "offline" : code });
      expect(x.tries()).toBe(2);
    }
    // The server looks for the order before it refuses for these, and with a number the order is in the list.
    expect(await link(none, say(200, { ok: false, code: "rate", reason: "too many" })).order()).toMatchObject({ code: "rate" });
    expect(await link(none, say(200, { ok: false, code: "closed", reason: "saved", n: 7 })).order()).toMatchObject({ code: "closed", n: 7 });
  });

  it("a stream the server refuses to a suspended account is the end of the session", async () => {
    const s = await FakeServer.of(base);
    http = await serveHttp(s, ADA);
    const got: LinkMsg[] = [];
    http.refuse = { status: 403, body: JSON.stringify({ error: "suspended" }) };
    const stop = httpLink(http.base, quick).open(s.head, (m) => got.push(m), () => undefined);
    for (let i = 0; i < 1000 && !got.length; i++) await beat(2);
    expect(got).toEqual([{ m: "restart", why: "suspended" }]);
    const { length } = http.calls;
    await beat(60);
    expect(http.calls).toHaveLength(length);
    stop();
  });

  it("a stream the server refuses: opened again after a wait, or the end of the session when nobody is signed in", async () => {
    const s = await FakeServer.of(base);
    http = await serveHttp(s, ADA);
    const link = httpLink(http.base, quick);
    const got: LinkMsg[] = [];
    const downs: boolean[] = [];
    http.refuse = { status: 503, body: "" };
    let stop = link.open(s.head - 1, (m) => got.push(m), (d) => downs.push(d));
    const wait = async (what: () => boolean): Promise<void> => {
      for (let i = 0; i < 1000 && !what(); i++) await beat(2);
      expect(what()).toBe(true);
    };
    await wait(() => http!.calls.filter((c) => c.url.startsWith("/api/stream")).length >= 3);
    expect(downs).toEqual([true]);
    http.refuse = null;
    await wait(() => got.length === 2);
    expect(got).toMatchObject([{ m: "state", state: "open", n: s.head }, { m: "entry", e: { n: s.head } }]);
    expect(downs).toEqual([true, false]);
    http.refuse = { status: 401, body: "{}" };
    http.cutStreams();
    await wait(() => got.length === 3);
    expect(got[2]).toEqual({ m: "restart", why: "signed-out" });
    const { length } = http.calls;
    await beat(60);
    expect(http.calls).toHaveLength(length);
    stop();

    // One that falls silent without a word is taken for lost.
    http.refuse = null;
    const before = http.calls.length;
    stop = httpLink(http.base, { ...quick, silenceMs: 60 }).open(s.head, () => undefined, () => undefined);
    await wait(() => http!.calls.length >= before + 2);
    stop();
  });
});

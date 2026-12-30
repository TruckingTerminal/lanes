import "./seed.js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { memoryCuts } from "../src/cuts.js";
import type { LiveAction } from "../src/live.js";
import { ServerWorld } from "../src/server/world.js";
import { PLAYERS } from "../../server/test/kit.js";
import { FakeLink, FakeServer, played, type Played } from "./fakelink.js";

/**
 * A page whose world was set back while it was away: the server has a backup's list, which lacks what came after it, and has
 * played on from there. The page finds that out from its own list (server/world.ts foundOther) wherever the server's newest
 * cut stands, says so once with the server's world on the page, and never says it of a list that only went on.
 */
const DAY = 24 * 60;
const [ADA, BEN] = PLAYERS as [string, string];
const NIGHT: LiveAction = { type: "set_night_stop", choice: "town" };
let base: Played;
beforeAll(async () => {
  base = await played(2 * 24 + 7);
}, 120_000);
const open: ServerWorld[] = [];
afterEach(() => {
  for (const p of open.splice(0)) p.close();
  vi.restoreAllMocks();
});

const beat = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms));
let cid = 0;
/** One that counts, whoever gives it. */
const orders = (s: FakeServer, n: number, who = ADA): void => {
  for (let i = 0; i < n; i++) expect(s.order(who, { cid: `cid-order-${++cid}`, a: NIGHT }).n).toBeGreaterThan(0);
};
interface Page {
  lw: ServerWorld;
  link: FakeLink;
  /** onSetBack's calls, in order, and the days whose ends differed. */
  backs: boolean[];
  differed: number[];
}
async function page(s: FakeServer, cuts: ReturnType<typeof memoryCuts> | null = null): Promise<Page> {
  const link = new FakeLink(s, ADA);
  const lw = await ServerWorld.open(link, { cuts, mono: s.clock.now, retryMs: [2, 5], engine: "Chrome/140" });
  open.push(lw);
  const p: Page = { lw, link, backs: [], differed: [] };
  lw.onSetBack = (up) => void p.backs.push(up);
  lw.onDay = (m, same) => void (same || p.differed.push(m.day));
  await lw.rebuild();
  return p;
}
/** The page's own loop (main.tsx), until its world stands where the server's does and nothing waits. */
async function settled(p: Page): Promise<void> {
  const there = (): boolean => p.lw.w.t === p.link.server.r.w.t && p.lw.trouble === null && !p.lw.needRebuild && !p.lw.replaying;
  for (let i = 0, still = 0; i < 4000 && still < 25; i++) {
    p.lw.advance(1e9);
    if (p.lw.needRebuild) await p.lw.rebuild();
    still = there() ? still + 1 : 0;
    await beat(1);
  }
  expect(there()).toBe(true);
}
/** The base's world, `hours` on: the same list each time. */
async function at(hours: number): Promise<FakeServer> {
  const s = await FakeServer.of(base);
  await s.hours(hours);
  return s;
}
const quiet = (): void => void vi.spyOn(console, "error").mockImplementation(() => undefined);

describe("a world set back while the page was away", () => {
  /** The hours the page plays, with its orders, after the backup; then the outage's, and the orders given meanwhile on the restored world. */
  const cases: { it: string; before: number; lost: number; since: number; out: number; anew?: number; hourLater?: true; on?: true }[] = [
    { it: "orders lost on the same game day", before: 2, lost: 2, since: 1, out: 3 },
    { it: "an order lost, over midnight, the lists equally long", before: 16, lost: 1, since: 0, out: 1 },
    // Nothing the server says differs until the hour after.
    { it: "an order lost, no midnight between, the lists equally long", before: 2, lost: 1, since: 0, out: 1, hourLater: true },
    { it: "an order lost, four hours out over midnight, the server's cut past where the page stood", before: 15, lost: 1, since: 0, out: 4, on: true },
    { it: "the same with the page some hours on", before: 13, lost: 1, since: 2, out: 6 },
    { it: "with others' orders on the restored world before midnight", before: 14, lost: 1, since: 1, out: 5, anew: 3 },
    { it: "lost over a midnight the page had seen", before: 16, lost: 2, since: 4, out: 3 },
  ];
  for (const c of cases) {
    it(`says so once: ${c.it}`, async () => {
      quiet();
      const s = await at(c.before);
      const p = await page(s);
      orders(s, c.lost);
      await s.hours(c.since);
      await settled(p);
      p.link.drop();
      const again = await at(c.before);
      if (c.anew) orders(again, c.anew, BEN);
      await again.hours(c.since + c.out);
      p.link.server = again;
      p.link.restore();
      if (c.hourLater) {
        for (let i = 0; i < 40; i++) await beat(1).then(() => p.lw.advance(1e9));
        expect([p.backs, p.lw.needRebuild]).toEqual([[], false]);
        await again.hours(1);
      }
      await settled(p);
      expect(p.backs).toEqual([false, true]);
      expect(p.lw.w.t).toBe(again.r.w.t);
      if (!c.on) return;
      // And it goes on from there without another word, over the next day's end.
      await again.toMidnight();
      await again.hours(2);
      await settled(p);
      expect(p.backs).toEqual([false, true]);
      expect(p.differed).toEqual([]);
    });
  }

  it("says so when the server was behind the page as the stream came back, and past it by the time the page asked", async () => {
    const s = await at(15);
    const p = await page(s);
    orders(s, 1);
    await settled(p);
    p.link.drop();
    const again = await at(15);
    again.setState("catching-up");
    p.link.server = again;
    p.link.restore();
    expect([p.backs, p.lw.needRebuild]).toEqual([[false], true]);
    await again.hours(6);
    again.setState("open");
    expect(again.days.at(-1)!.n).toBeGreaterThan(s.head);
    await settled(p);
    expect(p.backs).toEqual([false, true]);
  });

  /** The page some hours past a backup with no order since, and the backup's server back, still playing the time it was away. */
  async function behindByHours(hours: number): Promise<{ p: Page; again: FakeServer }> {
    const s = await at(15);
    const p = await page(s);
    await s.hours(hours);
    await settled(p);
    p.link.drop();
    const again = await at(15);
    again.setState("catching-up");
    p.link.server = again;
    p.link.restore();
    // Nothing is said of it yet, and the world on the page stays.
    expect([p.backs, p.lw.needRebuild, p.lw.trouble]).toEqual([[], false, "catching-up"]);
    return { p, again };
  }

  it("waits for a server that is behind it by hours alone and still catching up, and says nothing when the same hours come", async () => {
    const { p, again } = await behindByHours(2);
    // Still behind the page when it is asked again, and then past it.
    await again.hours(1);
    for (let i = 0; i < 20; i++) await beat(1).then(() => p.lw.advance(1e9));
    expect([p.backs, p.lw.needRebuild]).toEqual([[], false]);
    await again.hours(6);
    again.setState("open");
    await settled(p);
    expect(p.backs).toEqual([]);
    expect(p.lw.w.t).toBe(again.r.w.t);
    // And on over the next day's end, where the two lists' marks are held against each other.
    await again.toMidnight();
    await again.hours(2);
    await settled(p);
    expect([p.backs, p.differed]).toEqual([[], []]);
  });

  it("says so when that server then leaves a day out, though no order is missing", async () => {
    quiet();
    const { p, again } = await behindByHours(1);
    again.moveClock(24 * again.r.info.msPerGameHour);
    await again.hours(3);
    again.setState("open");
    await settled(p);
    expect(p.backs).toEqual([false, true]);
    expect(p.lw.w.t).toBe(again.r.w.t);
  });

  it("says so when that server ends its catching up before the page's own hours", async () => {
    quiet();
    const { p, again } = await behindByHours(3);
    await again.hours(1);
    again.setState("open");
    await settled(p);
    expect(p.backs).toEqual([false, true]);
    expect(p.lw.w.t).toBe(again.r.w.t);
  });

  it("finds the same from a world it begins to make while that server is still behind", async () => {
    for (const skip of [false, true]) {
      quiet();
      const { p, again } = await behindByHours(2);
      const made = p.lw.rebuild();
      if (skip) again.moveClock(24 * again.r.info.msPerGameHour);
      await again.hours(5);
      again.setState("open");
      await made;
      await settled(p);
      expect(p.backs).toEqual(skip ? [false, true] : []);
      expect(p.lw.w.t).toBe(again.r.w.t);
    }
  });

  it("says so when it can't tell any more: the server it waited for is days on when the page reaches it again", async () => {
    quiet();
    const { p, again } = await behindByHours(1);
    p.link.drop();
    await again.hours(80);
    again.setState("open");
    p.link.restore();
    await settled(p);
    expect(p.backs).toEqual([false, true]);
    expect(p.lw.w.t).toBe(again.r.w.t);
  });

  it("says so after days away, too: by an earlier day's end, or by a list with too few entries, or another hash", async () => {
    for (const c of [
      // The day the page saw end came out as another list.
      { before: 15, lost: 1, since: 4, out: 70, anew: 2 },
      // Nobody ordered anything: one order fewer than the hours need, and as many on the restored world before the others.
      { before: 9, lost: 1, since: 1, out: 70, anew: 0 },
      { before: 9, lost: 1, since: 1, out: 70, anew: 1 },
    ]) {
      const s = await at(c.before);
      const p = await page(s);
      orders(s, c.lost);
      await s.hours(c.since);
      await settled(p);
      p.link.drop();
      const again = await at(c.before + (c.anew === 1 ? 1 : 0));
      orders(again, c.anew, BEN);
      await again.hours(c.since + c.out);
      p.link.server = again;
      p.link.restore();
      await settled(p);
      expect(p.backs).toEqual([false, true]);
    }
  });

  it("says nothing after days away when others gave orders on the restored world before the page's day ended there", async () => {
    const s = await at(9);
    const p = await page(s);
    orders(s, 1);
    await settled(p);
    p.link.drop();
    const again = await at(9);
    orders(again, 2, BEN);
    await again.hours(70);
    p.link.server = again;
    p.link.restore();
    await settled(p);
    expect(p.backs).toEqual([]);
    expect(p.lw.w.t).toBe(again.r.w.t);
  });

  it("finds it when the page starts again by itself, as after a night open elsewhere", async () => {
    const s = await at(15);
    const p = await page(s);
    orders(s, 1);
    await settled(p);
    p.link.send({ m: "restart", why: "elsewhere" });
    const again = await at(15 + 8);
    p.link.server = again;
    expect(await p.lw.retakeLease()).toBe(true);
    await settled(p);
    expect(p.backs).toEqual([false, true]);
  });
});

describe("a list that only went on", () => {
  it("is never called set back: a restore that lost nothing, twice", async () => {
    let s = await at(14);
    const p = await page(s);
    orders(s, 2);
    for (const out of [3, 12]) {
      await settled(p);
      p.link.drop();
      // The backup had everything: the same list on another server.
      const text = await Promise.all(s.cuts.map(async (c) => ({ mark: s.days.find((d) => d.day === c.ref.day)!, text: await new FakeLink(s, ADA).cut(c.ref) })));
      s = await FakeServer.of({ info: base.info, entries: s.entries, cuts: text });
      await s.hours(out);
      p.link.server = s;
      p.link.restore();
      await settled(p);
    }
    expect(p.backs).toEqual([]);
  });

  it("nor after a drop, a day out with a day skipped, a rebuild, days away, or a night open elsewhere, from its own cuts or the server's", async () => {
    for (const cuts of [null, memoryCuts()]) {
      const s = await at(3);
      const p = await page(s, cuts);
      const go = async (hours: number, skip = false): Promise<void> => {
        orders(s, 1);
        await settled(p);
        p.link.drop();
        orders(s, 2, BEN);
        if (skip) s.moveClock(24 * s.r.info.msPerGameHour);
        await s.hours(hours);
        orders(s, 1, BEN);
        p.link.restore();
        await settled(p);
      };
      await go(1);
      await go(15); // over midnight
      await go(24, true);
      await p.lw.rebuild();
      await settled(p);
      await go(75); // three days and more
      await go(200);
      p.link.send({ m: "restart", why: "elsewhere" });
      await s.hours(30);
      expect(await p.lw.retakeLease()).toBe(true);
      await settled(p);
      await go(49);
      expect(p.backs).toEqual([]);
      expect(p.differed).toEqual([]);
      expect(p.lw.w.t % DAY).toBe(s.r.w.t % DAY);
      p.lw.close();
    }
  });

  it("nor in 300 turns of anything at all", async () => {
    const s = await at(1);
    const p = await page(s, memoryCuts());
    let x = 20261229;
    const roll = (n: number): number => (x = (x * 1103515245 + 12345) % 2147483648) % n;
    for (let i = 0; i < 300; i++) {
      const k = roll(20);
      if (k < 8) orders(s, 1 + roll(3), PLAYERS[roll(6)]!);
      else if (k < 14) await s.hours(1 + roll(5));
      else if (k < 16) p.link.drop();
      else if (k < 18) p.link.restore();
      else if (k === 18) s.tick();
      else if (p.link.fault === null) p.lw.needRebuild = true;
      p.lw.advance(roll(3) ? 1e9 : 0);
      if (p.lw.needRebuild && p.link.fault === null) await p.lw.rebuild();
      if (roll(4) === 0) await beat(1);
    }
    p.link.restore();
    await settled(p);
    expect(p.backs).toEqual([]);
    expect(p.differed).toEqual([]);
  });
});

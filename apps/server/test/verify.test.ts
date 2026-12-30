import { cpSync, existsSync, readFileSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { LiveAction } from "../../web/src/live.js";
import { cutName, type DayMark, type Entry, type StartReply } from "../../web/src/shared/wire.js";
import { checkRelease, PASSED_FILE, passedBuilds, RELEASE_DAYS, verifyCommand } from "../src/admin/verify.js";
import type { StoredInfo } from "../src/admin/world.js";
import { worldDir } from "../src/store/files.js";
import { sqliteStore } from "../src/store/sqlite.js";
import type { WorldStore } from "../src/store/types.js";
import { fakeClock, tempDir } from "./kit.js";
import { ask, folder, later, player, site, takeDown, type Said, type Site, type SiteOptions } from "./web.js";

/**
 * The `verify` command, and the start of a server from a new build. A build here is a name, and what it does is the engine's:
 * `other` has the engine do one hour another way, as a build with a changed rule would.
 */

const other = vi.hoisted(() => ({ at: -1, throws: false }));
vi.mock("@lanes/engine", async (load) => {
  const real = await load<typeof import("@lanes/engine")>();
  const stepHour: typeof real.stepHour = (w, hook) => {
    const at = w.t;
    real.stepHour(w, hook);
    if (at !== other.at) return;
    if (other.throws) throw new Error("a hole in the road");
    w.round += 1;
  };
  return { ...real, stepHour };
});

const DAY = 1_440;
/** The world opened at the start of its day 5, and stopped two hours into its day 13: it has a cut of each day from 5 on, but the oldest is dropped. */
const [OPENED, LAST] = [5, 13];
const JOIN: LiveAction = { type: "join", name: "Lantern Freight", hub: "DAL", look: "f" };

let kept: ReturnType<typeof tempDir>;
let made: { data: string; stoppedMs: number; info: StoredInfo };
beforeAll(async () => {
  const x = await site({ day: OPENED });
  const { cookie } = await player(x);
  const order = async (cid: string, a: LiveAction): Promise<void> => {
    expect(await (await ask(x, "/api/order", { cid, a }, { cookie })).json()).toMatchObject({ ok: true });
  };
  await order("cid-00001", JOIN);
  for (let d = OPENED; d < LAST; d++) {
    x.clock.addHours(5);
    await order(`cid-day-${d}`, { type: "set_night_stop", choice: d % 2 ? "town" : "shoulder" });
    x.clock.addHours(19);
    x.s.host.beat();
  }
  x.clock.addHours(2);
  x.s.host.beat();
  await x.s.stop();
  kept = tempDir();
  made = { data: join(kept.dir, "data"), stoppedMs: x.clock.now(), info: x.info };
  cpSync(x.data, made.data, { recursive: true });
  await takeDown();
}, 60_000);
afterAll(() => kept.remove());
afterEach(async () => {
  Object.assign(other, { at: -1, throws: false });
  await takeDown();
});

/** The test's own copy of the data folder. */
const copied = (): string => {
  const data = join(folder(), "data");
  cpSync(made.data, data, { recursive: true });
  return data;
};
const dirOf = (data: string): string => worldDir(data, "beta-1");
const passed = (data: string): string => join(dirOf(data), PASSED_FILE);
const reading = (data: string) => {
  const s = sqliteStore(dirOf(data), { readOnly: true });
  later(() => s.close());
  return s;
};
async function verify(data: string, build: string): Promise<{ code: number; said: string }> {
  const said: string[] = [];
  const code = await verifyCommand({ data, world: null, build, say: (l) => void said.push(l), now: () => 7e12 });
  return { code, said: said.join("\n") };
}
/** A server on a data folder there is, an hour after the last one stopped. */
const start = (data: string, build: string, o: SiteOptions = {}): Promise<Site> => {
  const clock = fakeClock(made.stoppedMs);
  clock.addHours(1);
  return site({ data, make: false, clock, build, ...o });
};
const loaded = (x: Site): Said => x.said.find((l) => l.event === "loaded")!;
/** What a page that starts is given. */
const page = async (x: Site): Promise<StartReply> => {
  const { cookie } = await player(x, "Ben");
  return (await (await ask(x, "/api/start", undefined, { cookie })).json()) as StartReply;
};
const spoil = (data: string, day: number): void => {
  const cut = reading(data).cuts().find((c) => c.day === day)!;
  truncateSync(join(dirOf(data), "cuts", `${cutName(cut)}.gz`), 100);
};

describe("verify, from a new build", () => {
  it("that makes the same world: writes down that the two builds passed, and the server goes on from the other's cut and makes it again as its own", async () => {
    const data = copied();
    const before = readFileSync(join(dirOf(data), "world.sqlite"));
    const { code, said } = await verify(data, "b2");
    expect(code).toBe(0);
    expect(said).toContain("This build, b2, PASSES: replayed from day 9's cut, days 10 to 13 come out just as they did under b1.");
    expect(said).toContain("The entries of 13 days match");
    expect(JSON.parse(readFileSync(passed(data), "utf8"))).toEqual({ v: 1, passed: [{ from: "b1", to: "b2", atMs: 7e12, days: [10, 13] }] });
    expect(readFileSync(join(dirOf(data), "world.sqlite"))).toEqual(before);

    const old = reading(data).cuts();
    expect(old.map((c) => [c.day, c.worldBuild])).toEqual([13, 12, 11, 10, 9, 8, 7, 6].map((d) => [d, "b1"]));
    const x = await start(data, "b2");
    expect(x.s.host.status()).toMatchObject({ state: "open", cutDay: LAST });
    expect(loaded(x)).toMatchObject({ build: "b2", from: old[0]!.n });
    const { cut, worldBuild } = await page(x);
    expect([worldBuild, cut]).toMatchObject(["b2", { day: LAST, hash: old[0]!.hash, worldBuild: "b2" }]);
    expect(x.said.filter((l) => l.event === "error")).toEqual([]);
    await x.s.stop();
    // From here on the world is this build's: there is nothing more to ask.
    expect(await verify(data, "b2")).toEqual({ code: 0, said: expect.stringContaining("is this build's own, b2, so there was no release to check") });
  });

  it("that makes another world of the last days: says so plainly, changes nothing, and the server takes no cut of the other's", async () => {
    for (const day of [10, 13]) {
      const data = copied();
      other.at = day * DAY - 600; // within the day that ends as day `day`
      const { code, said } = await verify(data, "b3");
      expect(code).toBe(1);
      expect(said).toContain(`World beta-1: this build, b3, does NOT pass: day ${day} comes out as another world.`);
      expect(said).toContain("Nothing was changed.");
      expect(said).not.toContain("PASSES");
      expect(existsSync(passed(data))).toBe(false);
      const x = await start(data, "b3");
      expect(x.s.host.status()).toMatchObject({ state: "stopped", why: expect.stringContaining(`day ${day} doesn't come out as it did`) });
      await x.s.stop();
      // The build that ran it goes on as if nothing had been.
      other.at = -1;
      const y = await start(data, "b1");
      expect(y.s.host.status().state).toBe("open");
      expect(loaded(y).from).toBe(reading(data).cuts()[0]!.n);
    }
  });

  it("that breaks down on the way, or has other rules, doesn't pass either", async () => {
    const data = copied();
    Object.assign(other, { at: 12 * DAY + 60, throws: true });
    expect(await verify(data, "b3")).toEqual({ code: 1, said: expect.stringMatching(/does NOT pass: it can't play the world past entry \d+ \(.*a hole in the road\)/) });
    expect(existsSync(passed(data))).toBe(false);

    const rules = join(folder(), "data");
    const s = sqliteStore(dirOf(rules));
    s.create({ ...made.info, ruleset: "lanes-live-1/0" });
    s.close();
    const got = await verify(rules, "b3");
    expect(got.code).toBe(1);
    expect(got.said).toMatch(/does NOT pass: it plays by the rules lanes-.*, and the world by the rules lanes-live-1\/0/);
    expect(existsSync(passed(rules))).toBe(false);
  });

  it("without it, or with a pass of other builds, the server replays the whole list; a pass that doesn't read is none", async () => {
    const data = copied();
    const files = [null, "{", "null", '{"v":2,"passed":[{"from":"b1","to":"b2","atMs":1,"days":[1,2]}]}', '{"v":1,"passed":[null,{"from":"b1"},{"from":"b1","to":"b4","atMs":1,"days":[1,2]},{"from":"b0","to":"b2","atMs":1,"days":[1,2]}]}'];
    for (const [i, text] of files.entries()) {
      if (text !== null) writeFileSync(passed(data), text);
      expect(passedBuilds(dirOf(data), "b2")).toEqual(i === 4 ? ["b0"] : []);
    }
    const x = await start(data, "b2");
    expect(loaded(x)).toMatchObject({ from: 0 });
    expect(x.s.host.status().state).toBe("open");
  });

  it("is only ever a word about two builds: it lets no third one in, and keeps the ones there were", async () => {
    const data = copied();
    await verify(data, "b2");
    await verify(data, "b3");
    await verify(data, "b2");
    const dir = dirOf(data);
    expect([passedBuilds(dir, "b2"), passedBuilds(dir, "b3"), passedBuilds(dir, "b4"), passedBuilds(dir, "b1")]).toEqual([["b1"], ["b1"], [], []]);
    expect((JSON.parse(readFileSync(passed(data), "utf8")) as { passed: unknown[] }).passed).toHaveLength(2);
  });

  it("that passed on an earlier day and doesn't now loses its pass, and the other builds keep theirs", async () => {
    const data = copied();
    await verify(data, "b2");
    await verify(data, "b3");
    other.at = 13 * DAY - 600;
    expect(await verify(data, "b3")).toEqual({ code: 1, said: expect.stringContaining("It had passed here before, and that is taken back. Nothing else was changed.") });
    expect([passedBuilds(dirOf(data), "b2"), passedBuilds(dirOf(data), "b3")]).toEqual([["b1"], []]);
    other.at = -1;
    await verify(data, "b3");
    spoil(data, LAST);
    await expect(verify(data, "b3")).rejects.toThrow("that is taken back");
    expect([passedBuilds(dirOf(data), "b2"), passedBuilds(dirOf(data), "b3")]).toEqual([["b1"], []]);
  });

  it("two releases within a few days: the cut it replays from may be an older build's still, and both are let in", async () => {
    const data = copied();
    await verify(data, "b2");
    const x = await start(data, "b2");
    x.clock.addHours(24);
    x.s.host.beat();
    await x.s.stop();
    expect(reading(data).cuts().slice(0, 3).map((c) => [c.day, c.worldBuild])).toEqual([[14, "b2"], [13, "b2"], [13, "b1"]]);
    const { code, said } = await verify(data, "b3");
    expect([code, said]).toEqual([0, expect.stringContaining("replayed from day 10's cut, days 11 to 14 come out just as they did under b2 and b1.")]);
    expect(passedBuilds(dirOf(data), "b3")).toEqual(["b2", "b1"]);
  });

  it("works beside a server that runs, and what that one does meanwhile changes nothing of the answer", async () => {
    const data = copied();
    const x = await start(data, "b1");
    const { cookie } = await player(x, "Ben");
    const going = verify(data, "b2");
    expect(await (await ask(x, "/api/order", { cid: "cid-00002", a: { ...JOIN, name: "Second Lantern Freight" } }, { cookie })).json()).toMatchObject({ ok: true });
    x.clock.addHours(24);
    x.s.host.beat();
    expect(await going).toMatchObject({ code: 0 });
    expect(x.s.host.status()).toMatchObject({ state: "open", cutDay: LAST + 1 });
    await x.s.stop();
    const y = await start(data, "b2", { clock: x.clock });
    expect(loaded(y).from).toBe(reading(data).days(1)[0]!.n);
  });
});

describe("a release check", () => {
  /** The store with something in it changed, as a reader sees it. */
  const but = (over: Partial<WorldStore>): WorldStore => ({ ...reading(made.data), ...over });
  const days = (day: number, x: Partial<DayMark>): WorldStore["days"] => (last) => reading(made.data).days(last).map((d) => (d.day === day ? { ...d, ...x } : d));

  it("replays four days or more: from the newest cut that is old enough and whole, or from the first entry", async () => {
    expect(RELEASE_DAYS).toBe(4);
    const data = copied();
    const check = () => checkRelease(reading(data), "b2");
    expect(await check()).toEqual({ ok: true, builds: ["b1"], fromDay: 9, days: [10, 13] });
    spoil(data, 9);
    expect(await check()).toEqual({ ok: true, builds: ["b1"], fromDay: 8, days: [9, 13] });
    for (const d of [8, 7, 6]) spoil(data, d);
    expect(await check()).toEqual({ ok: true, builds: ["b1"], fromDay: null, days: [1, 13] });
  });

  it("speaks for the days that have ended, up to the last of them", async () => {
    other.at = LAST * DAY;
    expect(await checkRelease(reading(made.data), "b2")).toMatchObject({ ok: true, days: [10, 13] });
  });

  it("asks nothing of a world with no cut, or whose newest is this build's own", async () => {
    expect(await checkRelease(reading(made.data), "b1")).toBeNull();
    expect(await checkRelease(but({ cuts: () => [] }), "b2")).toBeNull();
  });

  it("compares each day with that day's own hash, every one of them", async () => {
    const zeros = "0".repeat(64);
    for (const day of [10, 11, 12, 13]) {
      const got = await checkRelease(but({ days: days(day, { hash: zeros }) }), "b2");
      expect(got).toEqual({ ok: false, why: `day ${day} comes out as another world` });
    }
  });

  it("doesn't blame the build for a list that isn't the one the days were kept with", async () => {
    const all = reading(made.data);
    const at = all.days(99).find((d) => d.day === 11)!.n;
    const read: WorldStore["read"] = (n, limit) => all.read(n, limit).map((e): Entry => (e.k === "order" && e.n > at ? { ...e, a: { type: "wait" } } : e));
    await expect(checkRelease(but({ read }), "b2")).rejects.toThrow("its entries up to day 12 aren't the ones the day was kept with");
    await expect(checkRelease(but({ days: days(13, { rh: "0".repeat(64) }) }), "b2")).rejects.toThrow("the cut of day 13 isn't that day's");
    await expect(checkRelease(but({ read: (n, limit) => all.read(n, limit).filter((e) => e.n <= at) }), "b2")).rejects.toThrow("4 days were kept since");
  });
});

describe("nothing is written down before all of it is checked", () => {
  it("a newest cut that can't be read: this build could not start from it", async () => {
    const data = copied();
    spoil(data, LAST);
    await expect(verify(data, "b2")).rejects.toThrow(/This build, b2, does NOT pass: .*Nothing was changed\./);
    expect(existsSync(passed(data))).toBe(false);
  });

  it("the file isn't there while the days are replayed", async () => {
    const data = copied();
    const seen: boolean[] = [];
    const said: string[] = [];
    await verifyCommand({ data, world: null, build: "b2", say: (l) => (said.push(l), void seen.push(existsSync(passed(data)))) });
    expect([seen[0], seen.at(-1)]).toEqual([false, true]);
    expect(said[0]).toContain("days match");
  });

  it("from the build that runs the world, it checks the world as before", async () => {
    const data = copied();
    const got = await verify(data, "b1");
    expect(got).toEqual({ code: 0, said: expect.stringMatching(/^World beta-1: \d+ entries\. The entries of 13 days match; replayed from day 13's cut, the world of 1 matches\.\nIts newest cut is this build's own/) });
    expect(existsSync(passed(data))).toBe(false);
  });
});

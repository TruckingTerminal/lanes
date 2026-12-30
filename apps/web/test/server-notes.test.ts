import { vi } from "vitest";
// The build's flag (build.mjs), before any module of the page reads it: this file is the server's page.
vi.hoisted(() => void (globalThis.__LANES_SERVER__ = true));
import "./seed.js";
import { h, type ComponentType } from "preact";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Company as CompanyT, World } from "@lanes/engine";
import { PLAYERS } from "../../server/test/kit.js";
import { DEVICE } from "../src/copy-server.js";
import { RIVALS } from "../src/copy-rivals.js";
import { memoryCuts } from "../src/cuts.js";
import { shortDate } from "../src/format.js";
import { tileLine } from "../src/office.js";
import { companyLog } from "../src/records.js";
import { watchNotes } from "../src/server/boot.js";
import { countedFrom, notesBegin, notesFrom, olderThanNotes, partlyCounted, weekCountedFrom } from "../src/server/notes.js";
import { ServerWorld } from "../src/server/world.js";
import { feed, S, toastGone, toastsShown } from "../src/state.js";
import { trophiesOf, withinReach } from "../src/trophies.js";
import { watchTrophies } from "../src/trophymoment.js";
import { CityStampCard } from "../src/ui/CityPane.js";
import { Company } from "../src/ui/panels/Company.js";
import { Intel } from "../src/ui/panels/Intel.js";
import { FakeLink, FakeServer, played, type Played } from "./fakelink.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * A page whose own notes of the world begin after the player's company did (server/notes.ts): a second device, or one that
 * was away for long. What it counts from its notes is told from the day they begin, and a trophy won before is no news.
 */
const ADA = PLAYERS[0]!;
const DAY = 1440;

let base: Played;
let whole: ServerWorld;
let late: ServerWorld;
const open = async (s: FakeServer, cuts: ReturnType<typeof memoryCuts> | null = null): Promise<ServerWorld> => {
  const lw = await ServerWorld.open(new FakeLink(s, ADA), { cuts, mono: s.clock.now, retryMs: [2, 5], engine: "Chrome/140" });
  await lw.rebuild();
  return lw;
};
beforeAll(async () => {
  base = await played(24 * 9 + 8);
  // The one read the world from its first entry, the other from the server's newest cut.
  whole = await open(await FakeServer.of({ ...base, cuts: [] }));
  late = await open(await FakeServer.of(base));
}, 300_000);
afterAll(() => {
  whole?.close();
  late?.close();
  delete (globalThis as Record<string, unknown>).__LANES_SERVER__;
});

const g = globalThis as Record<string, unknown>;
const hadWindow = g.window;
beforeEach(() => {
  g.window = { setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t), matchMedia: () => ({ matches: false }) };
  S.onboard = { ...S.onboard, seen: [] };
  toastGone();
});
afterEach(() => {
  S.game = null;
  toastGone();
  g.window = hadWindow;
});
const show = (lw: ServerWorld): void => {
  S.game = lw;
  S.live = lw;
  S.screen = { kind: "game" };
  feed(lw).lastT = lw.w.t;
};
const text = (part: unknown, props: object | null = null): Promise<string> =>
  withMiniDom((root) => {
    draw(root, h("div", null, h(part as ComponentType<object>, props as object)));
    return all(root)
      .filter((e) => !e.children?.length)
      .map((e) => e.textContent)
      .join(" | ")
      .replace(/\s+/g, " ");
  });

describe("where the notes begin", () => {
  it("is the cut of the server's a page started from, and nowhere for one that read every hour", () => {
    expect(notesFrom(whole.w)).toBeNull();
    expect(notesFrom(late.w)).toBe(base.cuts.at(-1)!.mark.t);
    const c = late.player!;
    const day = base.cuts.at(-1)!.mark.t / DAY;
    expect([olderThanNotes(whole.w, whole.player!), olderThanNotes(late.w, c)]).toEqual([null, day]);
    expect([partlyCounted(late.w, c, day - 1), partlyCounted(late.w, c, day), countedFrom(late.w, day)]).toEqual([day, null, null]);
    expect(partlyCounted(late.w, { ...c, createdDay: day } as CompanyT, 0)).toBeNull();
  });

  it("is kept with this browser's own cuts, however many days later it starts from one", async () => {
    const s = await FakeServer.of(base);
    const cuts = memoryCuts();
    const first = await open(s, cuts);
    const from = notesFrom(first.w);
    await s.toMidnight();
    await vi.waitFor(() => {
      first.advance(1e9);
      expect(cuts.cuts.size).toBe(1);
    });
    first.close();
    const again = await open(s, cuts);
    expect(again.w.t).toBeGreaterThan(from!);
    expect(notesFrom(again.w)).toBe(from);
    again.close();
  });

  it("makes a week one that was partly seen from the hour it began with", () => {
    const w = { t: 10 * DAY, companies: [{ createdDay: 0 }] } as unknown as World;
    expect(weekCountedFrom(w)).toBeNull();
    notesBegin(w, 9 * DAY);
    expect([weekCountedFrom(w), weekCountedFrom(w, 2), weekCountedFrom(w, 0)]).toEqual([9, null, 9]);
    notesBegin(w, 7 * DAY);
    expect([weekCountedFrom(w), weekCountedFrom(w, 0)]).toEqual([7, 7]);
    // With no company older than the notes, nothing of the week is missing.
    expect(weekCountedFrom(Object.assign(w, { companies: [{ createdDay: 7 }, { createdDay: 8 }] }))).toBeNull();
    w.companies[0]!.createdDay = 0;
    globalThis.__LANES_SERVER__ = false;
    expect([notesFrom(w), weekCountedFrom(w)]).toEqual([null, null]);
    globalThis.__LANES_SERVER__ = true;
  });
});

describe("the trophies on a page that joined later", () => {
  it("won before it joined, or perhaps so, are won with no day of their own, never new and never celebrated", () => {
    const c = late.player!;
    const from = olderThanNotes(late.w, c)!;
    const [was, is] = [trophiesOf(whole.w, whole.player!), trophiesOf(late.w, c)];
    const won = was.filter((t) => t.day !== null);
    expect(won.length).toBeGreaterThan(0);
    for (const t of is) {
      if (t.day !== null && !t.before) expect(t.day).toBeGreaterThan(from);
      if (t.undated) expect([t.day, t.before]).toEqual([c.createdDay, true]);
      // The month's profit is the world's own; the rest is counted.
      if (t.key !== "inTheBlack") expect(`${t.key}: ${t.left}`).not.toMatch(/No load yet|so far|Not yet/);
    }
    expect(is.find((t) => t.key === "firstLoad")).toMatchObject({ undated: true, before: true });
    expect(withinReach(is).map((t) => t.key)).not.toContain("firstLoad");
    // What the whole one says is as ever.
    expect(was.some((t) => t.undated || t.before)).toBe(false);
    show(late);
    for (let i = 0; i < 20; i++) watchTrophies(true);
    expect(toastsShown().list).toEqual([]);
  });

  it("are dated as ever when nothing had been delivered before", () => {
    const c = late.player!;
    const L = companyLog(late.w, c)!;
    const total = L.total;
    try {
      L.total = L.n;
      late.w.t += 60; // the wall is worked out once a game hour
      const t = trophiesOf(late.w, c).find((x) => x.key === "firstLoad")!;
      expect([t.undated, t.before]).toEqual([undefined, undefined]);
    } finally {
      L.total = total;
      late.w.t -= 60;
    }
  });
});

describe("what a page that joined later says", () => {
  it("tells once from when it counts, and a page that read every hour has nothing to tell", async () => {
    show(whole);
    watchNotes(true);
    expect(toastsShown().list).toEqual([]);
    show(late);
    watchNotes(false);
    expect(toastsShown().list).toEqual([]);
    watchNotes(true);
    const from = olderThanNotes(late.w, late.player!)!;
    const said = DEVICE.joined(shortDate(from), weekCountedFrom(late.w) !== null);
    expect(toastsShown().list.map((t) => t.text)).toEqual([said]);
    await Promise.resolve();
    toastGone();
    watchNotes(true);
    expect(toastsShown().list).toEqual([]);
  });

  it("states nothing of the time before its notes on Company, Intel, a city's stamp or the office's tiles", async () => {
    const from = shortDate(olderThanNotes(late.w, late.player!)!);
    show(late);
    const company = await text(Company);
    const intel = await text(Intel);
    for (const wrong of ["Your records start with your first delivery", "Your first day", "Your first 1", "No load yet", RIVALS.nobodyYet, RIVALS.line.idle]) expect([wrong, company.includes(wrong) || intel.includes(wrong)]).toEqual([wrong, false]);
    expect(company).toContain(DEVICE.trophies(from));
    expect(company).toContain(DEVICE.recordsNone(from));
    expect(intel).toContain(DEVICE.race(from));
    const hub = [...late.w.net.hubs.keys()].find((i) => !companyLog(late.w, late.player!)?.cities.has(i))!;
    expect(await text(CityStampCard, { hub })).toContain(DEVICE.cityNone(from));
    const tile = tileLine(late.w, { carrier: late.player!, brokerage: null, truck: undefined, eq: "van" } as never, "intel");
    expect(tile === DEVICE.raceNoneTile(from) || tile!.endsWith(`since ${from}`)).toBe(true);
    // The page that read every hour says what it always did.
    show(whole);
    const [c0, i0] = [await text(Company), await text(Intel)];
    expect(c0 + i0).not.toContain("on this device");
    expect(c0 + i0).not.toContain("This device");
  });
});

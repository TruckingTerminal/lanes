import { vi } from "vitest";
// The build's flag (build.mjs), before any module of the page reads it: this file is the server's page.
vi.hoisted(() => void (globalThis.__LANES_SERVER__ = true));
// Whole weeks are played here, and on a slow machine one test takes over a minute.
vi.setConfig({ testTimeout: 240_000 });
import "./seed.js";
import { h, type ComponentType } from "preact";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { Company, World } from "@lanes/engine";
import { PLAYERS } from "../../server/test/kit.js";
import { notesState } from "../src/books.js";
import { PEOPLE } from "../src/copy-people.js";
import { DEVICE } from "../src/copy-server.js";
import { fdFull, shortDate } from "../src/format.js";
import { hearRecords } from "../src/hear.js";
import { flowsBetween, pace, weekSoFar } from "../src/nexttruck.js";
import { personLog, workBetween } from "../src/people.js";
import { memoryCuts } from "../src/cuts.js";
import { paceHere, weekMoneyFrom } from "../src/server/money.js";
import { ServerWorld } from "../src/server/world.js";
import { feed, S } from "../src/state.js";
import { NearGoals } from "../src/ui/NearGoals.js";
import { LeaveCard } from "../src/ui/Person.js";
import { Money, MONEY_NOW, NextTruck } from "../src/ui/panels/Money.js";
import { FakeLink, FakeServer, played, type Played } from "./fakelink.js";
import { all, draw, withMiniDom } from "./minidom.js";

/**
 * Money's figures over a week and over four on a page whose notes begin with the server's cut (server/money.ts), against
 * those of a page that read every hour of the same world: the week's bar, the next truck's pace, and what a driver brings in.
 */
const DAY = 1440;
const ADA = PLAYERS[0]!;
/** The late page's first day: in the middle of the week that begins on day 28, in a world begun on day 0. */
const FROM = 33;

let base: Played;
const open: ServerWorld[] = [];
/** A page as the world stood `hours` into a day: from its first entry, or from the server's cut of day `from`. */
async function page(day: number, hours: number, from: number | null, cuts: ReturnType<typeof memoryCuts> | null = null): Promise<ServerWorld> {
  const end = base.entries.findIndex((e) => e.k === "hour" && e.t === day * DAY + hours * 60);
  const s = await FakeServer.of({ info: base.info, entries: base.entries.slice(0, end + 1), cuts: base.cuts.filter((c) => c.mark.day === from) });
  s.after = (n) => s.entries.slice(n); // however far back: there is no later cut
  const lw = await ServerWorld.open(new FakeLink(s, ADA), { cuts, mono: s.clock.now, retryMs: [2, 5], engine: "Chrome/140" });
  lw.onReplayed = hearRecords;
  open.push(lw);
  await lw.rebuild();
  return lw;
}
beforeAll(async () => {
  base = await played(24 * 63);
}, 120_000);
afterEach(() => {
  for (const lw of open.splice(0)) lw.close();
  S.game = null;
});
afterAll(() => delete (globalThis as Record<string, unknown>).__LANES_SERVER__);

const people = (w: World): Company[] => w.companies.filter((c) => c.human);
const near = (a: { inFd: number; outFd: number } | null, b: { inFd: number; outFd: number } | null): void => {
  expect(a).not.toBeNull();
  expect(a!.inFd).toBeCloseTo(b!.inFd, 4);
  expect(a!.outFd).toBeCloseTo(b!.outFd, 4);
};
const text = (lw: ServerWorld, part: unknown, props: object | null = null): Promise<string> => {
  S.game = lw;
  S.live = lw;
  S.screen = { kind: "game" };
  feed(lw).lastT = lw.w.t;
  return withMiniDom((root) => {
    draw(root, h("div", null, h(part as ComponentType<object>, props as object)));
    return all(root)
      .filter((e) => !e.children?.length)
      .map((e) => e.textContent)
      .join(" | ")
      .replace(/\s+/g, " ")
      .replace(/(\| )+/g, "| ");
  });
};

describe("the week's money", () => {
  it("on a page that joined inside the week is what came in and went out since then, and says so", async () => {
    const [whole, late] = [await page(FROM, 20, null), await page(FROM, 20, FROM)];
    let apart = 0;
    for (const c of people(late.w)) {
      const mine = weekSoFar(late.w, c)!;
      near(mine, flowsBetween(whole.w, whole.w.companies[c.id - 1]!, FROM, 999));
      expect(weekMoneyFrom(late.w, c)).toBe(FROM);
      expect(weekMoneyFrom(whole.w, c)).toBeNull();
      if (Math.abs(weekSoFar(whole.w, whole.w.companies[c.id - 1]!)!.outFd - mine.outFd) > 1) apart++;
    }
    expect(apart).toBeGreaterThan(0);
    const f = weekSoFar(late.w, late.player!)!;
    const bar = f.inFd + f.outFd >= 0.5 ? [MONEY_NOW.weekIn(fdFull(f.inFd)), MONEY_NOW.weekOut(fdFull(f.outFd)), DEVICE.counted(shortDate(FROM))].join(" | ") : DEVICE.weekNone(shortDate(FROM));
    expect(await text(late, Money)).toContain(`${MONEY_NOW.week} | ${bar}`);
  });

  it("with nothing in or out since then says that, and not that the week had nothing", async () => {
    const late = await page(FROM, 0, FROM);
    for (const c of people(late.w)) near(weekSoFar(late.w, c), { inFd: 0, outFd: 0 });
    const said = await text(late, Money);
    expect(said).toContain(DEVICE.weekNone(shortDate(FROM)));
    expect(said).not.toContain(MONEY_NOW.weekNone);
  });

  it("is the whole week's again from the next one on, and in a week the page's notes begin with", async () => {
    for (const [day, hours, from] of [[35, 5, FROM], [41, 13, FROM], [35, 5, 35], [38, 9, 35]] as const) {
      const [whole, late] = [await page(day, hours, null), await page(day, hours, from)];
      for (const c of people(late.w)) {
        near(weekSoFar(late.w, c), weekSoFar(whole.w, whole.w.companies[c.id - 1]!));
        expect(weekMoneyFrom(late.w, c)).toBeNull();
      }
    }
  });

  it("is whole in a company's first week, wherever its page joined", async () => {
    const [whole, late] = [await page(4, 7, null), await page(4, 7, 3)];
    for (const c of people(late.w)) {
      near(weekSoFar(late.w, c), weekSoFar(whole.w, whole.w.companies[c.id - 1]!));
      expect(weekMoneyFrom(late.w, c)).toBeNull();
    }
  });

  it("starts from the mark a page that was there has, and keeps it with this browser's own copies", async () => {
    const marks = (lw: ServerWorld): Map<number, { day: number; inFd: number; outFd: number }[]> => (notesState(lw.w).find(([k]) => k === "nexttruck")![1] as { by: Map<number, { day: number; inFd: number; outFd: number }[]> }).by;
    const whole = await page(FROM, 20, null);
    const cuts = memoryCuts();
    const late = await page(FROM, 20, FROM, cuts);
    for (const c of people(late.w)) expect(marks(late).get(c.id)!.at(-1)).toEqual(marks(whole).get(c.id)!.at(-1));
    await (late as unknown as { link: FakeLink }).link.server.toMidnight();
    await vi.waitFor(() => {
      late.advance(1e9);
      expect(cuts.cuts.size).toBe(1);
    });
    const link = (late as unknown as { link: FakeLink }).link;
    const again = await ServerWorld.open(link, { cuts, mono: link.server.clock.now, retryMs: [2, 5], engine: "Chrome/140" });
    open.push(again);
    await again.rebuild();
    expect(link.cutDays).toEqual([FROM]);
    for (const c of people(again.w)) {
      expect(weekMoneyFrom(again.w, c)).toBe(FROM);
      near(weekSoFar(again.w, c), weekSoFar(late.w, late.w.companies[c.id - 1]!));
    }
  });

  it("is what the week's goals on the same tab go by", async () => {
    // Late in day 36 the company's goals are the week's that began on day 35; a page that joined that day counts from it.
    const late = await page(36, 20, 36);
    const f = weekSoFar(late.w, late.player!)!;
    const said = await text(late, NearGoals);
    const k = f.inFd - f.outFd;
    if (said.includes("so far")) expect(said).toContain(fdFull(k));
    expect(weekMoneyFrom(late.w, late.player!)).toBe(36);
  });
});

describe("the next truck's pace", () => {
  it("counts from the page's first day once that is a week ago, and until then says when it will show", async () => {
    let drawn = 0;
    for (const [day, hours] of [[FROM, 9], [FROM + 6, 23], [FROM + 7, 0], [FROM + 12, 7], [FROM + 27, 9]] as const) {
      const [whole, late] = [await page(day, hours, null), await page(day, hours, FROM)];
      const now = day + hours / 24;
      for (const c of people(late.w)) {
        const own = whole.w.companies[c.id - 1]!;
        expect(paceHere(whole.w, own)).toEqual({ pace: pace(whole.w, own), since: null });
        const got = paceHere(late.w, c);
        expect(got.since).toBe(FROM);
        if (now - FROM < 7) {
          expect(got.pace).toBeNull();
          continue;
        }
        const f = flowsBetween(whole.w, own, FROM, 999)!;
        expect(got.pace!.perWeekFd).toBeCloseTo(((f.inFd - f.outFd) / (now - FROM)) * 7, 3);
        expect(got.pace!.weeks).toBe(Math.round((now - FROM) / 7));
      }
      const said = await text(late, NextTruck);
      if (now - FROM < 7) {
        expect(said).toContain(DEVICE.paceYoung(shortDate(FROM)));
        expect(said).not.toContain(MONEY_NOW.goalYoung);
      } else if (!said.includes("on order")) {
        drawn++;
        expect(said).toMatch(/\((last week|last \d weeks)\)|Over the last/);
        expect(said).toContain(DEVICE.counted(shortDate(FROM)));
      }
    }
    expect(drawn).toBeGreaterThan(0);
  });

  it("is the four weeks' own again after four weeks, and from a company's start while it is younger", async () => {
    for (const [day, hours, from] of [[FROM + 28, 6, FROM], [20, 5, 9]] as const) {
      const [whole, late] = [await page(day, hours, null), await page(day, hours, from)];
      for (const c of people(late.w)) {
        const [a, b] = [paceHere(late.w, c), pace(whole.w, whole.w.companies[c.id - 1]!)!];
        expect([a.since, a.pace!.weeks]).toEqual([null, b.weeks]);
        expect(a.pace!.perWeekFd).toBeCloseTo(b.perWeekFd, 3);
      }
    }
  });
});

describe("what a driver brings in", () => {
  it("is said from the page's first day once it has a week, and not before; over four weeks where it saw them", async () => {
    let said = 0;
    for (const [day, hours] of [[FROM + 1, 9], [FROM + 9, 9]] as const) {
      const [whole, late] = [await page(day, hours, null), await page(day, hours, FROM)];
      for (const c of people(late.w)) {
        for (const s of late.w.staffByCompany.get(c.id) ?? []) {
          if (s.kind !== "driver" || !s.truckId || s.hiredDay >= FROM) continue;
          const l = await text(late, LeaveCard, { s, c });
          const was = await text(whole, LeaveCard, { s: whole.w.staff.find((x) => x.id === s.id)!, c: whole.w.companies[c.id - 1]! });
          expect(l).not.toContain("over the last four weeks");
          expect(was).not.toMatch(/on this device|FD a day since/);
          const fd = workBetween(personLog(late.w, s)!, FROM, day + 1).profitFd / (day + 1 - FROM);
          const want = DEVICE.lostProfit(fdFull(fd), shortDate(FROM));
          if (day - FROM >= 7 && fd >= 0.5) {
            expect(l).toContain(want);
            said++;
          } else expect(l).not.toContain("You'd lose what they bring in");
          if (was.includes("bring in")) expect(was).toMatch(/You'd lose what they bring in: about [\d,]+ FD a day over the last four weeks\./);
        }
      }
    }
    expect(said).toBeGreaterThan(0);
  });
  it("reads as one line of its kind", () => {
    expect(DEVICE.lostProfit("368", "Feb 17")).toBe("You'd lose what they bring in: about 368 FD a day since Feb 17.");
    expect(PEOPLE.lostProfit("368")).toBe("You'd lose what they bring in: about 368 FD a day over the last four weeks.");
  });
});

describe("a page that read every hour, and the build with no server", () => {
  it("say what they always did, word for word", async () => {
    for (const [day, hours] of [[FROM, 20], [FROM + 12, 7]] as const) {
      const whole = await page(day, hours, null);
      const c = whole.player!;
      const f = weekSoFar(whole.w, c)!;
      const said = await text(whole, Money);
      expect(said).toContain(`${MONEY_NOW.week} | ${MONEY_NOW.weekIn(fdFull(f.inFd))} | ${MONEY_NOW.weekOut(fdFull(f.outFd))}`);
      expect(said).toMatch(/last 4 weeks|last week|You have what it takes/);
      expect(said).not.toContain("on this device");
      // The static page's flag: nothing of it reads the notes' first day.
      const late = await page(day, hours, FROM);
      const next = await text(whole, NextTruck);
      globalThis.__LANES_SERVER__ = false;
      try {
        expect([weekMoneyFrom(late.w, late.player!), paceHere(late.w, late.player!)]).toEqual([null, { pace: pace(late.w, late.player!), since: null }]);
        expect(await text(whole, NextTruck)).toBe(next);
        expect(await text(late, Money)).not.toContain("on this device");
      } finally {
        globalThis.__LANES_SERVER__ = true;
      }
    }
  });
});

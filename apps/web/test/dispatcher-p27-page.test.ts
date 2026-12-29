import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cycleLimitMin, dutyResetAt, freeTimesOf, nextLookT, type Company, type StandingOrder, type Truck } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { PENDING, fitsSix } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { jobNoCardLine, nextLookBefore, nextThree, wouldBidOf } from "../src/limitsui.js";
import { cycleMinAt, drivingLeftMin, restingUntil, weekHeldUntil } from "../src/rolling.js";
import { hourAhead, hourAt } from "../src/rig3d/roadplace.js";
import { S } from "../src/state.js";
import { whenAt } from "../src/windowsui.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P27 (2026-12-12): the truck's hours as the engine gives them at this minute (the week back at the restart's
 * minute); the no-load Leave-it line names the next look for Book now; and a truck on a job with no card keeps its
 * Leave-it line.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  const g0 = globalThis as { window?: unknown; localStorage?: unknown };
  const hadWindow = "window" in g0;
  const hadStore = "localStorage" in g0;
  if (!hadWindow) g0.window = { setTimeout: () => 0, clearTimeout: () => undefined, matchMedia: () => ({ matches: false }) };
  if (!hadStore) {
    const m = new Map<string, string>();
    g0.localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  }
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
    S.toast = null;
    S.confirm = null;
    S.tapConfirm = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};

/** A person's owner-operator company at LAX, its first load booked by hand: the longest the board offers, or one near `mi`. */
async function onTheRoad(seed: number, mi?: number): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P27 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" }).filter((r) => !r.block);
  const row = mi === undefined ? rows.sort((a, b) => b.l.miles - a.l.miles)[0]! : rows.sort((a, b) => Math.abs(a.l.miles - mi) - Math.abs(b.l.miles - mi))[0]!;
  expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
  return { g, c, truck };
}

/** Steps the world an hour at a time until `until` holds, at most `max` hours. */
function stepUntil(g: TestGame, until: () => boolean, max = 24 * 6): void {
  for (let h = 0; h < max && !until(); h++) g.stepHour();
  expect(until()).toBe(true);
}

/** The week spent with the truck's last drive, as the engine leaves it (Truck.cycleMin full, cycleLastT that drive's end). */
function spendWeek(g: TestGame, truck: Truck): void {
  truck.cycleMin = cycleLimitMin(g.w, truck);
  truck.cycleLastT = truck.offDutySinceT ?? g.w.t;
}

// --- Item 1: the hours at the minute the week comes back ------------------------------------------------------------------

describe("P27 item 1: the truck's hours read as the engine gives them at this minute", () => {
  it("at the restart's minute, before the engine has asked: the week reads 0, the truck can drive, and no Resting until", async () => {
    const { g, c, truck } = await onTheRoad(26_202);
    const w = g.w;
    await withGame(g, () => {
      stepUntil(g, () => truck.status === "loaded" && restingUntil(w, truck, c) !== null && truck.remainingMi > 200);
      spendWeek(g, truck);
      const at = weekHeldUntil(w, truck, c)!;
      const restartAt = truck.cycleLastT! + w.cfg.hos.restartHours * 60;
      // Held until then: the week spent, no driving left.
      expect(cycleMinAt(w, truck)).toBe(cycleLimitMin(w, truck));
      expect(drivingLeftMin(w, truck, c)).toBe(0);
      // And the map draws it standing the whole hour.
      expect(hourAt(hourAhead(w, truck), 60)).toEqual({ mi: 0, mph: 0 });
      stepUntil(g, () => w.t >= restartAt, 24 * 3);
      // The clock on the minute the truck rolls (the restart's hour): the engine has not asked yet, so the truck's own field
      // still holds the spent week.
      expect(w.t).toBe(at);
      expect(truck.cycleMin).toBe(cycleLimitMin(w, truck));
      // The duty day's reset still ahead (the QA's "Resting until 14:05" at 09:00): read on the truck's own field, the week
      // read spent and the card said it rested until then.
      expect(dutyResetAt(w, truck)!).toBeGreaterThan(w.t);
      expect(cycleMinAt(w, truck)).toBe(0);
      expect(drivingLeftMin(w, truck, c)).toBeGreaterThan(0);
      expect(weekHeldUntil(w, truck, c)).toBeNull();
      expect(restingUntil(w, truck, c)).toBeNull();
      // And the truck does roll in this hour.
      const mi = truck.remainingMi;
      const drawn = hourAt(hourAhead(w, truck), 60).mi;
      g.stepHour();
      expect(truck.remainingMi).toBeLessThan(mi);
      // The map had it rolling through this hour, to the mile the engine put it at.
      expect(drawn).toBeCloseTo(mi - truck.remainingMi, 6);
    });
  }, 120_000);

  it("every reader of the week's or the day's hours reads them at this minute", () => {
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain("HOURS.week(h(cycleMinAt(w, t)), k.hos.cycleHours)");
    expect(fleet).toContain("HOURS.day(h(dayDrivenMin(w, t)), k.hos.drivingHoursPerDay)");
    const r = src("rolling.ts");
    expect(r).toContain("cycleMinAt(w, t) >= cycleLimitMin(w, t) - 1e-6;");
    expect(r).toContain("return Math.max(0, Math.min(day, cycleLimitMin(w, t) - cycleMinAt(w, t)));");
    // The map's rolling trucks: the coming hour as the engine will run it (rig3d/roadplace.ts, held to the engine above).
    expect(src("mapview.ts")).toContain("hour: hourAhead(w, t) }");
  });
});

// --- Items 2 and 3: a truck on a job in its week's stand, inside the plan-ahead window, with no card -------------------------

describe("P27 items 2 and 3: the stand's Leave-it line, with no card, names the next look and the round", () => {
  it("the no-load words with the next look first, inside six lines; without it, as before", () => {
    const look = PENDING.insteadNoBid("Fri 18:00", "loads that end anywhere", "job", true, { at: "Fri 08:00", every: 2 });
    expect(look.startsWith("Leave it and your dispatcher checks every 2 h from Fri 08:00 for a load to book at Book now. As things stand, it has no load to bid on at Fri 18:00; then it checks again once new loads post.")).toBe(true);
    expect(fitsSix(look)).toBe(true);
    expect(PENDING.insteadNoBid("Fri 18:00", "x", "job", true)).toBe("If you leave it, your dispatcher has no load to bid on at Fri 18:00 as things stand; then it checks again once new loads post. It bids on x.");
    expect(look).not.toContain("\u2014");
  });

  it("a person's truck on a loaded leg, its week spent, in a town, the first rules on, its usual free time inside the window: the line stands with no card and names the next look", async () => {
    const { g, c, truck } = await onTheRoad(27_302, 900);
    const w = g.w;
    await withGame(g, () => {
      // The first rules and the order to book at Book now.
      c.firstHandBidDay = 0;
      const orders: StandingOrder[] = [...PLAYER_DISPATCHER_ORDERS.filter((o) => o.kind !== "bookNow"), { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: 180 }];
      expect(g.act({ type: "set_standing_orders", orders }).ok).toBe(true);
      expect(c.nightStop).toBe("town");
      // No room at any site, so each night is in a town (businesses.parking.stopInTown).
      for (const site of w.sites) site.spaces = 0;
      // Resting for the night in a town on a loaded leg with a short way left, so the usual free time comes inside the
      // planning window while the week's restart still holds the truck.
      stepUntil(g, () => truck.status === "loaded" && restingUntil(w, truck, c) !== null && truck.townStay !== undefined && truck.remainingMi < 400, 24 * 8);
      spendWeek(g, truck);
      const hours = w.cfg.windows!.planAheadHoursHuman;
      stepUntil(g, () => freeTimesOf(w, truck)!.usualT - w.t <= hours * 60, 24 * 3);
      expect(weekHeldUntil(w, truck, c)).not.toBeNull();
      expect(truck.townStay).toBeDefined();
      // The board as it stands overnight before a round posts: nothing the truck can take.
      for (const [id, l] of w.loads) if (l.status === "open") w.loads.delete(id);
      const cards = nextThree(w, c, truck);
      expect(cards).toHaveLength(0);
      const ans = wouldBidOf(w, c, truck)!;
      expect(ans.skip).toBeNull();
      expect(ans.bids).toHaveLength(0);
      // Before P27 the block drew nothing for a truck on a job with no card; now its Leave-it line.
      const line = jobNoCardLine(w, c, truck, cards)!;
      expect(line).not.toBeNull();
      const look = nextLookT(w, c);
      expect(look).toBeLessThan(ans.roundT);
      expect(nextLookBefore(w, c, ans)).toEqual({ at: whenAt(w, look), every: w.cfg.bookNow.autoEveryHours });
      expect(line).toContain(`your dispatcher checks every ${w.cfg.bookNow.autoEveryHours} h from ${whenAt(w, look)} for a load to book at Book now`);
      expect(line).toContain(`no load to bid on at ${whenAt(w, ans.roundT)}`);
      expect(fitsSix(line)).toBe(true);
      // A truck with a card keeps the block's cards and their line.
      expect(jobNoCardLine(w, c, truck, [{} as never])).toBeNull();
    });
    expect(src("ui", "LimitsUI.tsx")).toContain("const job = jobNoCardLine(w, c, t, cards);");
  }, 120_000);
});

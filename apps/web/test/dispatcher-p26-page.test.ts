import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { cycleLimitMin, dutyResetAt, ticketsOf, type Company, type Truck } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { PENDING, fitsSix } from "../src/copy-pending.js";
import { PLAYER_DISPATCHER_ORDERS, TestGame } from "../src/game.js";
import { attentionItems, needs } from "../src/logic.js";
import { deliveryEtaMin, etaMin, restingUntil, rollFrom, shoulderNeedOf, weekHeldUntil } from "../src/rolling.js";
import { S } from "../src/state.js";
import { walkSteps } from "../src/walkthrough.js";
import { whenAt } from "../src/windowsui.js";
import { cardShift, topUnder } from "../src/ui/Walkthrough.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Page batch P26 (2026-12-12): Julia's card taller than its view keeps its button in view; the strip's ETA through a rest
 * and a spent week stands still and starts when the truck can roll; the resting line says when the week's hours hold the
 * truck; and the shoulder ticket's Needs you card, built as QA's world had it.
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
    S.delivered = null;
    if (!hadWindow) delete g0.window;
    if (!hadStore) delete g0.localStorage;
  }
};

/** A person's owner-operator company at LAX, its first load booked by hand: the longest the board offers it. */
async function onTheRoad(seed: number): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed, GAME_RUN);
  const c = g.join("Page P26 Freight", "oo", "LAX")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  const row = boardRows(g.w, c, truck, { dest: "any", maxDh: 300, query: "" })
    .filter((r) => !r.block)
    .sort((a, b) => b.l.miles - a.l.miles)[0]!;
  expect(g.act({ type: "book_load", truckId: truck.id, loadId: row.l.id }).ok).toBe(true);
  return { g, c, truck };
}

/** Steps the world an hour at a time until `until` holds, at most `max` hours. */
function stepUntil(g: TestGame, until: () => boolean, max = 24 * 6): void {
  for (let h = 0; h < max && !until(); h++) g.stepHour();
  expect(until()).toBe(true);
}

// --- Item 1: a step taller than its view keeps its button in view ---------------------------------------------------------

describe("P26 item 1: a card taller than its view opens with its foot and button in view", () => {
  it("K2's Your truck 1 of 3: the card 447 to 781 under a half sheet at 439 over a tab bar at 757: its foot comes to 749", () => {
    const shift = cardShift(447, 781, 439, 757);
    expect(shift).toBe(32);
    // The sheet's scroll 136 goes to 168; the card stands at 415 to 749, and its Next (730 to 770 before) at 698 to 738.
    expect(136 + shift).toBe(168);
    expect(781 - shift).toBe(749);
    expect(770 - shift).toBeLessThan(757);
  });

  it("the board's step, which fits a full sheet: its top comes 8 px under the sheet's top, as topUnder put it", () => {
    // Board 1 of 5 before P25: the card -41 to 293, the sheet's top 83, its scroll 268; the tab bar at 757.
    const shift = cardShift(-41, 293, 83, 757);
    expect(268 + shift).toBe(topUnder(268, -41, 83));
    expect(-41 - shift).toBe(91);
    // The edge: a card exactly as tall as the room still opens at its top; a pixel taller, at its foot.
    expect(cardShift(100, 100 + (757 - 83 - 16), 83, 757)).toBe(100 - 83 - 8);
    expect(cardShift(100, 101 + (757 - 83 - 16), 83, 757)).toBe(101 + (757 - 83 - 16) - 749);
  });

  it("walkTop reads the room from the screen: the box's view down to the tab bar over it, and the window", () => {
    const ui = src("ui", "Walkthrough.tsx");
    expect(ui).toContain("box.scrollTop = Math.max(0, box.scrollTop + cardShift(c.top, c.bottom, r.top, viewFoot(r), gap));");
    expect(ui).toContain("window.scrollBy({ top: cardShift(c.top, c.bottom, bar, window.innerHeight, gap) });");
    expect(ui).toContain('[...document.querySelectorAll<HTMLElement>(".tabs")].map((b) => b.getBoundingClientRect().top).filter((top) => top > box.top && top < box.bottom);');
    expect(ui).toContain("return Math.min(box.bottom, window.innerHeight, ...bars);");
  });
});

// --- Item 2: the strip's ETA through a rest and a spent week --------------------------------------------------------------

describe("P26 item 2: the ETA stands still through a rest and starts when the truck can roll", () => {
  it("through a night's rest: the same ETA each hour, never before the reset, and the truck rolls at the reset", async () => {
    const { g, c, truck } = await onTheRoad(26_201);
    const w = g.w;
    await withGame(g, () => {
      stepUntil(g, () => truck.status === "loaded" && restingUntil(w, truck, c) !== null && dutyResetAt(w, truck)! - w.t >= 4 * 60);
      const reset = dutyResetAt(w, truck)!;
      expect(rollFrom(w, truck, c, w.t).at).toBe(reset);
      const eta = etaMin(w, truck, c);
      const load = w.loads.get(truck.loadId!)!;
      expect(deliveryEtaMin(w, truck, c, load)).toBe(eta);
      expect(eta).toBeGreaterThan(reset);
      const mi = truck.remainingMi;
      // Each hour of the rest: the same ETA, within a minute.
      while (w.t + 60 <= reset) {
        g.stepHour();
        expect(truck.remainingMi).toBe(mi);
        expect(Math.abs(etaMin(w, truck, c) - eta)).toBeLessThanOrEqual(1);
      }
      // The hour the reset falls in: the truck rolls, its new duty day opened at the reset's minute.
      g.stepHour();
      expect(truck.remainingMi).toBeLessThan(mi);
      expect(truck.shiftStartT).toBe(reset);
    });
  }, 120_000);

  it("with the week's hours spent: the ETA stands still, starts no sooner than the restart, and the truck rolls when it says", async () => {
    const { g, c, truck } = await onTheRoad(26_202);
    const w = g.w;
    await withGame(g, () => {
      stepUntil(g, () => truck.status === "loaded" && restingUntil(w, truck, c) !== null && truck.remainingMi > 200);
      // The week spent with this day's last drive.
      truck.cycleMin = cycleLimitMin(w, truck);
      truck.cycleLastT = truck.offDutySinceT ?? w.t;
      const restartAt = truck.cycleLastT + w.cfg.hos.restartHours * 60;
      const at = weekHeldUntil(w, truck, c)!;
      expect(at).not.toBeNull();
      expect(at).toBeGreaterThanOrEqual(restartAt);
      expect(at - restartAt).toBeLessThan(60);
      expect(restingUntil(w, truck, c)).toBe(at);
      const eta = etaMin(w, truck, c);
      expect(eta).toBeGreaterThan(at);
      const mi = truck.remainingMi;
      // Each hour up to the one the minute falls in: not moved, the same ETA, and held until that minute.
      const rollHour = Math.floor(at / 60) * 60;
      while (w.t < rollHour) {
        g.stepHour();
        expect(truck.remainingMi).toBe(mi);
        expect(Math.abs(etaMin(w, truck, c) - eta)).toBeLessThanOrEqual(1);
        expect(weekHeldUntil(w, truck, c)).toBe(w.t < at ? at : null);
      }
      // It rolls in the hour the minute falls in, and not before.
      g.stepHour();
      expect(truck.remainingMi).toBeLessThan(mi);
      expect(weekHeldUntil(w, truck, c)).toBeNull();
    });
  }, 120_000);

  it("every caller of etaMin and deliveryEtaMin reads the same start", () => {
    // The callers: the strip's card (Rolling.tsx), the return card (ReturnCard.tsx), the board's busy line (Board.tsx), the
    // load's now line and the plan's arrival (windowsui.ts), and the release card's arrival (limitsui.ts).
    expect(src("ui", "panels", "Rolling.tsx")).toContain("const eta = etaMin(w, t, c);");
    expect(src("ui", "ReturnCard.tsx")).toContain("when(etaMin(w, t, c))");
    expect(src("ui", "panels", "Board.tsx")).toContain("deliveryEtaMin(w, t, me(), l)");
    expect(src("limitsui.ts")).toContain("const eta = deliveryEtaMin(w, t, c, cur);");
    const r = src("rolling.ts");
    expect(r).toContain("const s = rollFrom(w, t, c, w.t + (t.pauseMin ?? 0));");
    expect(r).toContain('const s = rollFrom(w, t, c, w.t + (t.status === "loading" ? t.dwellMin : dwell));');
  });
});

// --- Item 3: the resting line with the week spent -------------------------------------------------------------------------

describe("P26 item 3: where the week's hours hold the truck, the resting line says so and gives when they come back", () => {
  it("the words, within the card's line and the return card's six lines; the places they are built", async () => {
    const { g, c, truck } = await onTheRoad(26_301);
    const w = g.w;
    await withGame(g, () => {
      stepUntil(g, () => truck.status === "loaded" && restingUntil(w, truck, c) !== null);
      expect(weekHeldUntil(w, truck, c)).toBeNull();
      truck.cycleMin = cycleLimitMin(w, truck);
      truck.cycleLastT = truck.offDutySinceT ?? w.t;
      const at = weekHeldUntil(w, truck, c)!;
      const line = PENDING.weekRests(whenAt(w, at));
      expect(line).toMatch(/^Week's hours used up: rolls again [A-Z][a-z]{2} \d\d:\d\d$/);
      expect(line.length).toBeLessThanOrEqual(44);
      const back = PENDING.doingWeekRest("Rancho Cucamonga, CA", "Fri Jan 12 16:09");
      expect(back).toBe("It's resting near Rancho Cucamonga, CA with the week's hours used up, and rolls again Fri Jan 12 16:09.");
      expect(fitsSix(back)).toBe(true);
      expect(back).not.toContain("\u2014");
    });
    const fleet = src("ui", "panels", "Fleet.tsx");
    expect(fleet).toContain("const weekHeld = weekHeldUntil(w, t, ownerOf(t));");
    expect(fleet).toContain("? PENDING.weekRests(whenAt(w, weekHeld))");
    expect(src("ui", "ReturnCard.tsx")).toContain("if (week !== null) lines.push(PENDING.doingWeekRest(placeName(w, t.place), when(week)));");
  }, 120_000);
});

// --- Item 4: the shoulder ticket's Needs you card -------------------------------------------------------------------------

describe("P26 item 4: the shoulder ticket's card, built as QA's world had it", () => {
  it("an owner-operator with the dispatcher on, the town stop unticked, the walk under way and a pay card open: the ticket reaches Needs you with Tick it", async () => {
    const { g, c, truck } = await onTheRoad(26_401);
    const w = g.w;
    await withGame(g, () => {
      expect(g.act({ type: "set_standing_orders", orders: PLAYER_DISPATCHER_ORDERS }).ok).toBe(true);
      // businesses.parking.townByDefault: the company starts with the town; the owner unticks it.
      expect(c.nightStop).toBe("town");
      expect(g.act({ type: "set_night_stop", choice: "shoulder" }).ok).toBe(true);
      expect(c.nightStop).toBeUndefined();
      // No room at any site and a patrol every night on the shoulder, so the engine's own night (sites.ts) tickets the truck.
      for (const site of w.sites) site.spaces = 0;
      w.cfg = applyLevers(w.cfg, { "businesses.parking.patrolOdds": 1 });
      // Julia's walk under way as the truck sets out.
      expect(walkSteps(GAME_RUN).some((s) => !s.done(w, c))).toBe(true);
      stepUntil(g, () => ticketsOf(w, c.id).length > 0, 24 * 10);
      // A pay card open.
      S.delivered = { truckId: truck.id } as never;
      const ticket = shoulderNeedOf(w, c)!;
      expect(ticket).toMatchObject({ truckId: truck.id, fd: w.cfg.businesses.parking.shoulderFineFd, count: 1 });
      const row = needs().find((n) => n.key === "shoulder")!;
      expect(row.button).toBe(PENDING.shoulderTick);
      expect(row.second?.button).toBe(PENDING.shoulderLeaveOff);
      expect(row.text).toContain(`was ticketed ${w.cfg.businesses.parking.shoulderFineFd} FD`);
      // The Truck tab's own "Needs you" card (logic.tsx AttentionCard) is another list, which has never held the ticket.
      expect(attentionItems().some((a) => a.key === "shoulder")).toBe(false);
    });
  }, 120_000);
});

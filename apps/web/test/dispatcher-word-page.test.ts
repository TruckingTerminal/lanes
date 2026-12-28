import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { boardRows } from "../src/board.js";
import { COCKPIT } from "../src/copy-cockpit.js";
import { PENDING } from "../src/copy-pending.js";
import { TestGame } from "../src/game.js";
import { bookedNextLine, eyeingLine, placeWithState, type NextCard } from "../src/limitsui.js";
import { S } from "../src/state.js";

/**
 * The writer's pass of 2026-12-21: what the dispatcher's cards say is so. A look ahead is not "Next:"; a reason shows its sum first;
 * an arrival that waits on a rest, and a trip that waits on a dock, say so; the run home says a load can still come first; a
 * load sheet left behind another screen goes quietly.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");

describe("a reason shows its sum first", () => {
  it("with a wait, the floor and the wait add up before the parts; without, as before", () => {
    expect(PENDING.wontFloorMost("3.01", "2.94", null, "0.62")).toBe("it pays at most 3.01 a mile; it needs 3.56: your floor of 2.94 and 0.62 for the wait at the pickup");
    expect(PENDING.nextWontFloor("4.03", "2.66", null, "1.46")).toBe("Your dispatcher won't book it at 4.03 a mile; it needs 4.12: your floor of 2.66 and 1.46 for the wait at the pickup.");
    expect(PENDING.nextWontBook("2.80", "2.94", null)).toBe("Your dispatcher won't book it at 2.80 a mile, under your floor of 2.94 for this load.");
    expect(PENDING.nextWontBook("2.80", "2.94", "0.62")).toContain("it needs 3.56: your floor of 2.94 and 0.62");
    const first = PENDING.nextBidsFirst("3.40", "Tue 18:00", "+400", { rate: "3.01", floor: "2.94", wait: "0.62" }, false, false);
    expect(first.startsWith("Book now pays 3.01 a mile; it needs 3.56: your floor of 2.94 and 0.62 for the wait at the pickup. Your dispatcher won't book it.")).toBe(true);
    expect(PENDING.wontClosesFirst("Tue 14:00", "18:00", "2.94", false, "0.62")).toContain("Book now is under the 3.56 it needs: your floor of 2.94 and 0.62");
    // No line built from these says a rate under a smaller floor.
    for (const s of [PENDING.wontFloorMost("3.01", "2.94", "eased", "0.62"), PENDING.nextWontFloor("3.01", "2.94", null, "0.62"), PENDING.didBidBookNow("3.01", "2.94", true, false, false, "0.62")]) expect(s).not.toMatch(/under your floor of 2\.94/);
    expect(PENDING.didBidBookNow("3.01", "2.94", true, false, false, "0.62")).toContain("under the 3.56 it needed");
  });

  it("a load that clears says the sum it clears; Closest to your floor says which side", () => {
    expect(PENDING.didBookAtBookNow("Mon 06:00", 1, "A → B", "4.08", "+657", "2.90", "1.17")).toContain("clearing the 4.07 it needs (your floor of 2.90 and 1.17 for the wait at the pickup)");
    expect(PENDING.didNoBidFloorAt("A → B", "5.93", "4.08", true)).toBe("Closest to your floor: A → B pays at most 5.93/mi. That's over your floor of 4.08/mi, but not once the wait at the pickup is added");
    expect(PENDING.didNoBidFloorAt("A → B", "3.01", "3.20")).toBe("Closest to your floor: A → B pays at most 3.01/mi, under your floor of 3.20/mi");
  });
});

describe("arrivals, docks and hours say why", () => {
  it("a run's arrival names the rest inside it; a trip names the dock's wait; a dock stop names its end", () => {
    expect(PENDING.runArrives("8 h", "Wed 06:00")).toBe("8 h driving, arrives Wed 06:00");
    expect(PENDING.runArrives("2 h", "Thu 05:31", { h: "10 h", first: true })).toBe("2 h driving after 10 h of rest: arrives Thu 05:31");
    expect(PENDING.runArrives("9 h", "Sun 06:28", { h: "11 h", first: false })).toBe("9 h driving and 11 h of rest on the way: arrives Sun 06:28");
    expect(src("rolling.ts")).toContain("restOnRun(w, t, arriveT, r.hours)");
    expect(PENDING.nextCardNet("+288", "2 d 2 h", "Wed 07:00")).toBe("Profit +288 · takes about 2 d 2 h, then waits for the dock: unloads Wed 07:00");
    expect(PENDING.nextCardNet("+288", "2 d 2 h")).toBe("Profit +288 · takes about 2 d 2 h");
    expect(src("ui", "LimitsUI.tsx")).toContain("x.unloadT !== undefined ? whenAt(w, x.unloadT) : null");
    expect(COCKPIT.hoursAtDock("Sat 06:00", "6.3", 11)).toBe("At the dock until Sat 06:00, then 6.3 of 11 h");
    expect(src("ui", "panels", "Fleet.tsx")).toContain("COCKPIT.hoursAtDock(");
    expect(COCKPIT.perLoadedMi("2.75")).toBe("2.75/mi loaded");
  });

  it("the run home says a load can still come first, and a booking that ends it says why", () => {
    const post = PENDING.didHomeRunPost("Sun 06:00", 1, "Columbus, OH", "Sun 18:00", "412", "380");
    expect(post).toContain("heads home to Columbus, OH for days off. Until Sun 18:00, your dispatcher still takes a load that ends closer to home");
    expect(post).not.toContain("plans to run home");
    expect(PENDING.noticeHome("Columbus, OH", "Sun 18:00", 3, "412", "380")).toMatch(/^This truck heads home to Columbus, OH for 3 days off\. Until Sun 18:00,/);
    expect(PENDING.didHomeRunOff("Sun 16:00", 1, "Columbus, OH", PENDING.homeRunBooked)).toBe("Sun 16:00 · Truck 1 won't run home empty to Columbus, OH: your dispatcher booked it a load that ends closer to home, so the days off come after it.");
  });
});

describe("a look ahead is not a plan", () => {
  it("the fold and the pay card name a look as a look, and a booked load as Next", async () => {
    const g = await TestGame.create(undefined, undefined, 8_821);
    const c = g.join("Word Freight", "oo", "ATL")!;
    const t = g.w.trucksByCompany.get(c.id)![0]!;
    S.game = g as never;
    try {
      const rows = boardRows(g.w, c, t, { dest: "any", maxDh: 400, query: "" }).filter((r) => !r.block);
      const row = rows[0]!;
      const lane = `${placeWithState(g.w, row.l.originPlace)} → ${placeWithState(g.w, row.l.destPlace)}`;
      const card = (x: Partial<NextCard>): NextCard => ({ row, netFd: 847, bid: null, mark: null, ...x }) as unknown as NextCard;
      expect(eyeingLine(g.w, c, t, card({}))).toBe(`Best in reach: ${lane} · +847`);
      expect(eyeingLine(g.w, c, t, card({ mark: { kind: "region", mi: 900, radiusMi: 300 } }))).toBe(`Best in reach: ${lane} · +847, yours to book`);
      const bid = eyeingLine(g.w, c, t, card({ bid: { rate: 3, roundT: g.w.t + 60 * 6, profitFd: 700, floor: 2.5 } }));
      expect(bid).toMatch(new RegExp(`^Eyeing: .* · \\+700, if its bid wins at `));
      for (const s of [eyeingLine(g.w, c, t, card({})), bid]) expect(s.startsWith("Next:")).toBe(false);
      expect(bookedNextLine(g.w, t)).toBeNull();
      let ok = false;
      for (const r of rows) if ((ok = g.act({ type: "book_load", truckId: t.id, loadId: r.l.id }).ok)) break;
      expect(ok).toBe(true);
      const l = g.w.loads.get(t.loadId!)!;
      expect(bookedNextLine(g.w, t)).toBe(`Next: ${placeWithState(g.w, l.originPlace)} → ${placeWithState(g.w, l.destPlace)} · booked`);
    } finally {
      S.game = null;
    }
    expect(src("ui", "panels", "Fleet.tsx")).toContain("eyeingLine(w, c, t, first)");
    expect(src("ui", "panels", "Rolling.tsx")).toContain("bookedNextLine(w, live)");
    expect(src("ui", "panels", "Rolling.tsx")).not.toContain("COCKPIT.nextLane(");
  });
});

describe("the toast nobody asked for", () => {
  it("a sheet left open behind another screen goes quietly; one on screen says so without a booking", () => {
    expect(PENDING.loadGone("A → B", false)).toBe("A → B is gone from the board: another carrier took it, or it closed.");
    expect(PENDING.loadGone(null)).toBe("That load is gone from the board: another carrier took it, or it closed. Nothing was booked.");
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain("loadGoneLine(w, S.openLoad, null, c.id, false)");
    expect(board).toContain("const said = S.openLoad !== sheetLeftOpen && !(S.openLoad !== null && resultFor(S.openLoad));");
    expect(board).toContain("sheetLeftOpen = S.openLoad;");
  });
});

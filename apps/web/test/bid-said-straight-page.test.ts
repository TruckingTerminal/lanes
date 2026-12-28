import "./seed.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Company, Load, Truck } from "@lanes/engine";
import { boardRows } from "../src/board.js";
import { BIDRAIL } from "../src/copy-bid.js";
import { STANDING_UX } from "../src/copy-standing.js";
import { GAME_CONFIG, TestGame } from "../src/game.js";
import { helpTopics } from "../src/helptopics.js";
import { BEST_SHARE_MIN, boardPicks, nextThree, placeWithState } from "../src/limitsui.js";
import { bookedUnderLine, handBidTap, jobOf, nextBookTap, type SitConfirm } from "../src/sitsui.js";
import { S } from "../src/state.js";

/**
 * The bid said straight: the trade in one line on the sheet and in Help, a Book now or bid row that closes because the
 * truck was booked meanwhile (or the round cleared first) saying so in its place, the board's best mark with its figure
 * and none on pocket change, the won card's standing line before delivery, and the laptop's Table with the room it needs.
 */
const src = (...p: string[]): string => readFileSync(new URL(`../src/${p.join("/")}`, import.meta.url), "utf8");

async function game(seed = 7_117): Promise<{ g: TestGame; c: Company; truck: Truck }> {
  const g = await TestGame.create(undefined, undefined, seed);
  const c = g.join("Straight Bid Freight", "oo", "ATL")!;
  const truck = g.w.trucksByCompany.get(c.id)![0]!;
  return { g, c, truck };
}
const withGame = async <T,>(g: TestGame, run: () => T | Promise<T>): Promise<T> => {
  S.game = g as never;
  try {
    return await run();
  } finally {
    S.game = null;
  }
};
const lane = (g: TestGame, l: Load) => `${placeWithState(g.w, l.originPlace)} → ${placeWithState(g.w, l.destPlace)}`;

describe("the trade", () => {
  it("is one line under the sheet's buttons, and Help's Win a load says it in the same words", () => {
    expect(BIDRAIL.tradeBook("4.73")).toBe("Book now locks in 4.73.");
    expect(BIDRAIL.tradeBid("18:00")).toBe("Bid for more and you wait until 18:00. Higher bids win less often.");
    expect(BIDRAIL.tradeTop("4.73", "18:00")).toBe("Book now locks in 4.73. A bid can't ask for more, and it waits until 18:00.");
    const win = helpTopics(GAME_CONFIG).find((t) => t.id === "win")!;
    const steps = win.steps.map((s) => s.text);
    expect(steps).toContain(BIDRAIL.tradeBook(null));
    expect(steps).toContain(BIDRAIL.tradeBid("the round at 06:00 or 18:00"));
    expect(steps.join(" ")).not.toMatch(/bid higher and wait/i);
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain('<p class="small muted bidtrade">{tradeLine}</p>');
    // The odds are of the sheet's opening: one book per load and truck.
    expect(board).toContain("const oddsNow = useMemo(() => oddsBook(w, l), [l.id, truck.id]);");
  });
});

describe("a row closed under the player", () => {
  it("says the dispatcher booked another load, names both, and says the bid was not placed", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      const [a, b] = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" }).map((r) => r.l);
      const x = handBidTap(g.w, a!, truck, a!.bookNow + 0.1, "sheet");
      const open: SitConfirm = { truckId: truck.id, key: x.key, sig: x.sig, ...jobOf(g.w, truck.id) };
      expect(bookedUnderLine(g.w, open, x.load, () => false)).toBeNull();
      // The truck takes another load meanwhile (as the dispatcher's booking leaves it).
      const was = truck.loadId;
      truck.loadId = b!.id;
      try {
        // The row's own sig moves with the truck's loads, so it closes.
        expect(handBidTap(g.w, a!, truck, a!.bookNow + 0.1, "sheet").sig).not.toBe(x.sig);
        expect(bookedUnderLine(g.w, open, x.load, () => false)).toBe(BIDRAIL.bookedUnder(lane(g, b!), null, lane(g, a!), true));
        expect(BIDRAIL.bookedUnder("Newton, KS → Detroit, MI", "06:00", "Newburgh, NY → Durham, NC", true)).toBe(
          "Your dispatcher booked Newton, KS → Detroit, MI at the 06:00 round while this was open. Your bid on Newburgh, NY → Durham, NC was not placed.",
        );
        // The player's own booking, or the row's own load: nothing to say.
        expect(bookedUnderLine(g.w, open, x.load, (id) => id === b!.id)).toBeNull();
        expect(bookedUnderLine(g.w, open, { id: b!.id, lane: lane(g, b!) }, () => false)).toBeNull();
        // A Book now row says the load was not booked.
        const y = nextBookTap(g.w, boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "", id: a!.id })[0]!, truck, "sheet");
        expect(bookedUnderLine(g.w, { ...open, key: y.key }, y.load, () => false)).toBe(`Your dispatcher booked ${lane(g, b!)} while this was open. ${lane(g, a!)} was not booked.`);
      } finally {
        truck.loadId = was;
      }
    });
  }, 120_000);

  it("says a bid's round cleared before it was placed, and the truck's status moving alone keeps the row", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      const a = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" })[0]!.l;
      const x = handBidTap(g.w, a, truck, a.bookNow, "sheet");
      const open: SitConfirm = { truckId: truck.id, key: x.key, sig: x.sig, ...jobOf(g.w, truck.id) };
      const status = truck.status;
      truck.status = "repositioning";
      expect(handBidTap(g.w, a, truck, a.bookNow, "sheet").sig).toBe(x.sig);
      truck.status = status;
      g.w.round++;
      try {
        expect(bookedUnderLine(g.w, open, x.load, () => false)).toMatch(/^The \d\d:00 round cleared while this was open, so your bid on .+ was not placed\. Bid again for the next round\.$/);
      } finally {
        g.w.round--;
      }
    });
  }, 120_000);

  it("is drawn in place of the row, and the sheet's two buttons keep their place when the main one changes sides", () => {
    const ui = src("ui", "SitsUI.tsx");
    expect(ui).toContain("<TapNote truckId={t.id} k={x.key} />");
    const board = src("ui", "panels", "Board.tsx");
    expect(board).toContain('<TwoTap key="book" ');
    expect(board).toContain('<TwoTap key="bid" ');
    expect(src("state.ts")).toContain('"tapConfirm", "tapNote",');
  });
});

describe("the board's best mark", () => {
  it("carries its profit a day, and never goes on a load whose profit is pocket change beside the board's biggest", async () => {
    const { g, c, truck } = await game();
    await withGame(g, () => {
      expect(BIDRAIL.bestPick("+1,390")).toBe("Most profit per day: +1,390");
      let marked = 0;
      for (let d = 0; d < 6; d++) {
        for (let h = 0; h < 24; h++) g.stepHour();
        if (truck.status !== "idle") continue;
        const rows = boardRows(g.w, c, truck, { dest: "any", maxDh: Infinity, query: "" });
        const top = Math.max(0, ...rows.filter((r) => !r.block).map((r) => r.profitBook));
        const { picks, bestDayFd } = boardPicks(g.w, c, truck, rows);
        const best = nextThree(g.w, c, truck).find((x) => x.pick === "best");
        const id = [...picks].find(([, p]) => p === "best")?.[0];
        if (id === undefined) {
          expect(bestDayFd).toBeNull();
          if (best) expect(best.netFd).toBeLessThan(top * BEST_SHARE_MIN);
          continue;
        }
        marked++;
        expect(id).toBe(best!.row.l.id);
        expect(best!.netFd).toBeGreaterThanOrEqual(top * BEST_SHARE_MIN);
        expect(bestDayFd).toBeCloseTo(best!.perDayFd, 6);
      }
      expect(marked).toBeGreaterThan(0);
    });
  }, 120_000);
});

describe("the won card's standing line", () => {
  it("is said before delivery, as a thing to do", () => {
    expect(STANDING_UX.won("Knoxville", "3", 7, 2)).toBe("Deliver it on time and it counts toward your Knoxville standing. You have 3 of the 7 counted loads tier 2 needs.");
    expect(STANDING_UX.wonPast("Knoxville", "9", 7, 2)).toMatch(/^Deliver it on time and it counts toward/);
    expect(src("standingui.ts")).toContain('l.status === "delivered" || l.status === "expired") return null;');
  });
});

describe("the laptop's Table", () => {
  it("widens the console while it shows, keeps every lane whole, and lets the columns the opened row repeats go first", () => {
    const css = src("page.html");
    expect(css).toContain(":root:has(.deck .boardtable) { --console-w: clamp(440px, calc(80vw - 2 * var(--console-gap)), 1080px);");
    expect(css).toContain(".boardtable .loads-table .lane { white-space: nowrap; }");
    expect(css).toContain(".boardtable .loads-table :is(.c-eq, .c-score, .c-co) { display: none; }");
    expect(src("ui", "panels", "Board.tsx")).toContain('<div class="stack boardtable">');
    const t = src("ui", "panels", "Loads.tsx");
    for (const col of ["c-age", "c-trip", "c-ready", "c-eq", "c-load", "c-co", "c-score"]) expect(t).toContain(col);
  });
});

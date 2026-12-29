import "./seed.js";
import { describe, expect, it } from "vitest";
import type { DayMetrics, World } from "@lanes/engine";
import * as config from "@lanes/config";
import { frontPage } from "../src/news.js";

/** The news front page (news.ts) over a day with no load booked: every figure on it is one the day had. */

const day = (n: number, o: Partial<DayMetrics> = {}): DayMetrics => ({ day: n, cleared: 60, delivered: 50, avgClearedRate: 2.4, fuelPrice: 4, activeCarriers: 12, bankruptcies: 0, ...o }) as DayMetrics;
const NONE = { cleared: 0, avgClearedRate: 0 };
const cfg = config.economyConfig;
/** As much of a world as the page reads. */
const worldOf = (...days: DayMetrics[]): World => ({ cfg, t: days.length * cfg.time.gameMinutesPerDay, metrics: { days }, companies: [] }) as unknown as World;
const said = (w: World): string => {
  const f = frontPage(w)!;
  return [f.headline, f.deck, ...f.stories.flatMap((s) => [s.title, ...s.lines])].join("\n");
};

describe("the front page after a day with no load booked", () => {
  it("has no rate for the day, and no rate that fell to nothing", () => {
    const w = worldOf(day(0), day(1), day(2, { ...NONE, delivered: 0 }));
    const f = frontPage(w)!;
    expect(f.headline).toBe("Freight down 100%: 0 loads delivered");
    expect(f.deck).toBe("That's compared with 50 the day before. Nobody booked a load.");
    expect(said(w)).not.toMatch(/slip|0\.00/);
    const rates = f.stories.find((s) => s.beat === "rates")!;
    expect(rates).toMatchObject({ title: "No loads booked", lines: ["Nobody booked a load, so there's no average rate for the day."], values: [], weight: 0 });
  });

  it("says a second such day is a quiet one", () => {
    const none = { ...NONE, delivered: 0 };
    const w = worldOf(day(0), day(1, none), day(2, none));
    expect(frontPage(w)).toMatchObject({ headline: "A quiet day: no loads booked, and none delivered", lead: null });
    expect(frontPage(worldOf(day(0, { ...NONE, delivered: 1 })))!.headline).toBe("A quiet day: 1 load delivered, and none booked");
    expect(said(w)).not.toMatch(/0\.00/);
  });

  it("compares no rate with the day's, and draws the chart level over it", () => {
    const w = worldOf(day(0, NONE), day(1, { avgClearedRate: 2.2 }), day(2, NONE), day(3, { avgClearedRate: 2.5 }));
    const f = frontPage(w)!;
    expect(f.headline).toBe("A steady day: 50 loads at 2.50 FD a mile");
    const rates = f.stories.find((s) => s.beat === "rates")!;
    expect(rates.lines).toEqual(["That's the average rate loads were booked at."]);
    expect(rates.values).toEqual([2.2, 2.2, 2.5]);
  });

  it("reads as it did where every day had loads booked", () => {
    const f = frontPage(worldOf(day(0), day(1, { avgClearedRate: 2.1 })))!;
    expect([f.headline, f.deck]).toEqual(["Rates slip 12% to 2.10 FD a mile", "They were 2.40 the day before. 50 loads were delivered."]);
  });
});

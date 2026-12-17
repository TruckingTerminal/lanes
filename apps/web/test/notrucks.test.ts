import { describe, expect, it } from "vitest";
import type { Company, World } from "@lanes/engine";
import { NOTRUCKS } from "../src/copy-notrucks.js";
import { noTrucksOf } from "../src/notrucks.js";

/** What Truck and Loads say while a company has no truck: being wound up, its first truck on its way, or none. */
const DAY = 1440;
const world = (day: number, orders: { companyId: number; kind: string; dueDay: number }[] = []): World => ({ t: day * DAY, orders, cfg: { time: { gameMinutesPerDay: DAY }, insolvency: { restartAfterDays: 14 } } }) as unknown as World;
const company = (liquidatingSince: number | null): Company => ({ id: 3, liquidatingSince }) as unknown as Company;

describe("a company with no truck", () => {
  it("says nothing while it has one", () => {
    expect(noTrucksOf(world(100), company(95), 1)).toBeNull();
  });
  it("being wound up: the day it starts again, counted down", () => {
    expect(noTrucksOf(world(100), company(95), 0)).toEqual({ kind: "wind", backDay: 109, days: 9, share: 5 / 14 });
    expect(noTrucksOf(world(112), company(95), 0)).toEqual({ kind: "wind", backDay: 109, days: 0, share: 1 });
    expect(NOTRUCKS.back("Oct 1", 9)).toBe("You start again on a lease on Oct 1, in 9 days.");
    expect(NOTRUCKS.back("Oct 1", 1)).toBe("You start again on a lease on Oct 1, in 1 day.");
    expect(NOTRUCKS.back("Oct 1", 0)).toBe("You start again on a lease on Oct 1.");
  });
  it("a truck ordered: the first to arrive; a trailer alone, or another company's order, isn't one", () => {
    const orders = [
      { companyId: 3, kind: "rig", dueDay: 130 },
      { companyId: 3, kind: "tractor", dueDay: 121 },
      { companyId: 3, kind: "trailer", dueDay: 104 },
      { companyId: 4, kind: "rig", dueDay: 101 },
    ];
    expect(noTrucksOf(world(100, orders), company(null), 0)).toEqual({ kind: "coming", day: 121 });
    expect(noTrucksOf(world(100, orders.slice(2)), company(null), 0)).toEqual({ kind: "none" });
  });
});

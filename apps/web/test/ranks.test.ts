import "./seed.js";
import { describe, expect, it } from "vitest";
import { dayOf, type Company, type World } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { gapLine, nearHome, perLoad, pickRival, rankIf, rivalNow, sinceYesterday, spotOf, stretch, table, type Kept } from "../src/ranks.js";
import { GAME_RUN } from "./gamerun.js";

/** The tables are kept for the game hour: a test that sets figures by hand moves the page's clock on an hour to read them afresh. */
const nextHour = (w: World) => (w.t += 60);
const carriers = (w: World, me: Company) => w.companies.filter((x) => x.role === "carrier" && x !== me && x.liquidatingSince === null && x.retiredDay === undefined);

describe("Ranks", () => {
  it("places carriers only, leaves closed companies out, shares a place on a tie, and says yesterday's place from the day's Miles", async () => {
    const g = await TestGame.create(undefined, undefined, 71_234, GAME_RUN);
    const c = g.join("Rank Freight", "fleet", "DAL")!;
    const w = g.w;
    const others = carriers(w, c);
    // A clean table: every carrier at a known figure, two of them tied with the player.
    others.forEach((x, i) => (x.milesTotal = 10_000 - i * 10));
    c.milesTotal = others[5]!.milesTotal;
    nextHour(w);
    const t = table(w, "miles");
    expect(t.spots.every((s) => s.row.c.role === "carrier")).toBe(true);
    expect(t.spots).toHaveLength(others.length + 1);
    const mine = spotOf(w, c, "miles")!;
    expect(mine.rank).toBe(6);
    expect(spotOf(w, others[5]!, "miles")!.rank).toBe(6);
    expect(spotOf(w, others[6]!, "miles")!.rank).toBe(8);
    // A company winding up leaves the table, and the places behind it move up.
    others[0]!.liquidatingSince = dayOf(w.t, w.cfg) - 3;
    nextHour(w);
    expect(table(w, "miles").spots).toHaveLength(others.length);
    expect(spotOf(w, others[0]!, "miles")).toBeNull();
    expect(spotOf(w, c, "miles")!.rank).toBe(5);
    others[0]!.liquidatingSince = null;

    // Yesterday: today's Miles taken off each company's figure (Company.milesByDay). The player made 40 today: from 9,925
    // (eight companies above, #9) to 9,965 (four above, #5).
    const d = dayOf(w.t, w.cfg);
    for (const x of w.companies) x.milesByDay = { day: d - 1, amount: 0 };
    c.createdDay = d - 2;
    c.milesTotal = 9_965;
    c.milesByDay = { day: d, amount: 40 };
    nextHour(w);
    expect(spotOf(w, c, "miles")!.rank).toBe(5);
    expect(sinceYesterday(w, c, "miles")).toBe(4);
    // No arrow where yesterday can't be known: the fleet race, a company founded today, a season's first day.
    expect(sinceYesterday(w, c, "trucks")).toBeNull();
    c.createdDay = d;
    nextHour(w);
    expect(sinceYesterday(w, c, "miles")).toBeNull();
    c.createdDay = d - 2;
    w.seasonCloses.push({ season: 1, day: d - 1, supplyBeforeFd: 0, burnedFd: 0, supplyAfterFd: 0, companiesAtCap: 0 });
    nextHour(w);
    expect(sinceYesterday(w, c, "miles")).toBeNull();
    w.seasonCloses.pop();
  }, 120_000);

  it("says the gap to the next one up in the player's own loads, and a company with nothing yet what one load would do", async () => {
    const g = await TestGame.create(undefined, undefined, 71_235, GAME_RUN);
    const c = g.join("Gap Freight", "fleet", "DAL")!;
    const w = g.w;
    const others = carriers(w, c);
    others.forEach((x, i) => (x.milesTotal = i < 10 ? 5_000 + i * 100 : 1_000 - i));
    // Four loads for 2,000 Miles: 500 a load. 1,240 behind the next one up is three good loads.
    c.delivered = 4;
    c.milesTotal = 2_000;
    const up = others[0]!;
    up.milesTotal = 3_240;
    nextHour(w);
    expect(perLoad(w, c, "miles")).toEqual({ fig: 500, own: true });
    expect(gapLine(w, c, "miles")).toBe(`${up.name} is 1,240 Miles ahead of you. That's about three good loads.`);
    // The fleet race in trucks to buy: passing takes one more than the gap.
    expect(gapLine(w, c, "trucks")).toMatch(/more and you pass it\.$|^You're in the lead/);

    // A young company: no Miles, no loads. The board's middle load at its record's factor, and the place it would give.
    c.delivered = 0;
    c.milesTotal = 0;
    nextHour(w);
    const per = perLoad(w, c, "miles")!;
    expect(per.own).toBe(false);
    expect(per.fig).toBeGreaterThan(0);
    const line = gapLine(w, c, "miles")!;
    expect(line).toMatch(/^One good load, about [\d,]+ Miles, puts you at #\d+\.$/);
    expect(line).toContain(`#${rankIf(w, c, "miles", per.fig)}.`);
    expect(rankIf(w, c, "miles", per.fig)).toBeLessThan(spotOf(w, c, "miles")!.rank);
  }, 120_000);

  it("picks the same rival for the same table, near home first, and keeps it until passed or far ahead", async () => {
    const g = await TestGame.create(undefined, undefined, 71_236, GAME_RUN);
    const c = g.join("Rival Freight", "fleet", "DAL")!;
    const w = g.w;
    const others = carriers(w, c);
    others.forEach((x, i) => (x.milesTotal = 20_000 - i * 10));
    c.milesTotal = others[40]!.milesTotal - 5;
    nextHour(w);
    const a = pickRival(w, c, "miles")!;
    const b = pickRival(w, c, "miles")!;
    expect(a.spot.row.c.id).toBe(b.spot.row.c.id);
    expect(a.ahead).toBe(true);
    expect(a.spot.fig).toBeGreaterThan(c.milesTotal);
    // Of the twelve just ahead, a company based near the player's home is chosen over a nearer place elsewhere.
    const ahead = others.slice(29, 41).reverse();
    const near = ahead.find((x) => nearHome(w, c, x));
    expect(a.spot.row.c.id).toBe((near ?? ahead[0]!).id);

    // Kept while it stands ahead.
    const kept: Kept = { id: a.spot.row.c.id, ahead: true, day: 0 };
    expect(rivalNow(w, c, "miles", kept).spot!.row.c.id).toBe(kept.id);
    // Passed: the event names it, and a new rival ahead is picked.
    c.milesTotal = a.spot.row.c.milesTotal + 1;
    nextHour(w);
    const passed = rivalNow(w, c, "miles", kept);
    expect(passed.passed!.row.c.id).toBe(kept.id);
    expect(passed.spot!.row.c.id).not.toBe(kept.id);
    expect(passed.spot!.fig).toBeGreaterThan(c.milesTotal);
    // Far ahead: more than 25 places up, it is let go without an event.
    c.milesTotal = others[90]!.milesTotal - 5;
    nextHour(w);
    const away = rivalNow(w, c, "miles", kept);
    expect(away.away!.row.c.id).toBe(kept.id);
    expect(away.passed).toBeNull();
    // Memory gone: the rival is picked afresh from the table, the same as pickRival.
    expect(rivalNow(w, c, "miles", null).spot!.row.c.id).toBe(pickRival(w, c, "miles")!.spot.row.c.id);
    // A long tie counts as one place: with forty companies level with the player, the rival two places up stays, and
    // the road shows the ones strictly ahead above the player and the tied ones below.
    others.forEach((x, i) => (x.milesTotal = i < 50 ? 20_000 - i * 10 : 0));
    c.milesTotal = 0;
    nextHour(w);
    expect(spotOf(w, c, "miles")!.rank).toBe(51);
    const k3: Kept = { id: others[48]!.id, ahead: true, day: 0 };
    const held = rivalNow(w, c, "miles", k3);
    expect(held.spot!.row.c.id).toBe(k3.id);
    expect(held.away).toBeNull();
    const road = stretch(w, c, "miles");
    expect(road.map((s) => s.rank)).toEqual([48, 49, 50, 51, 51, 51]);
    expect(road[3]!.row.c).toBe(c);
    expect(new Set(road.map((s) => s.row.c.id)).size).toBe(6);
    // The nearest ahead stands past a long tie of its own: it isn't let go for itself.
    others.forEach((x, i) => (x.milesTotal = i < 50 ? 500 : 0));
    nextHour(w);
    const level = pickRival(w, c, "miles")!.spot;
    expect(spotOf(w, c, "miles")!.rank - level.rank).toBeGreaterThan(25);
    const same = rivalNow(w, c, "miles", { id: level.row.c.id, ahead: true, day: 0 });
    expect(same.spot!.row.c.id).toBe(level.row.c.id);
    expect(same.away).toBeNull();
    // A closed rival is replaced.
    const k2: Kept = { id: pickRival(w, c, "miles")!.spot.row.c.id, ahead: true, day: 0 };
    w.companies[k2.id - 1]!.liquidatingSince = dayOf(w.t, w.cfg);
    nextHour(w);
    expect(rivalNow(w, c, "miles", k2).spot!.row.c.id).not.toBe(k2.id);
    // The leader's rival is the nearest one behind.
    c.milesTotal = 1e9;
    nextHour(w);
    const lead = pickRival(w, c, "miles")!;
    expect(lead.ahead).toBe(false);
    expect(gapLine(w, c, "miles")).toMatch(/^You're in the lead\. /);
  }, 120_000);
});

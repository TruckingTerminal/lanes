import { describe, expect, it } from "vitest";
import { PLAYED_HOURS, resume, worldClock } from "../src/world/clock.js";
import { fakeClock, smallWorld } from "./kit.js";

const INFO = smallWorld();
const HOUR = INFO.msPerGameHour;
const REAL_HOUR = 3_600_000;

describe("the world's clock", () => {
  it("runs a game hour in fifteen real minutes, from its own minute 0", () => {
    const at = 1_900_000_000_000;
    const c = worldClock(at, HOUR);
    const t = fakeClock(at);
    expect(HOUR).toBe(REAL_HOUR / 4);
    expect(c.minute(t.now())).toBe(0);
    t.addMinutes(61);
    expect(c.minute(t.now())).toBe(61);
    t.add(1);
    expect(Math.floor(c.minute(t.now()))).toBe(61);
    t.set(at - 1);
    expect(c.minute(t.now())).toBeLessThan(0);
  });

  it("an hour step is due at the hour, to the millisecond, and each one counts once", () => {
    const c = worldClock(1_000, HOUR);
    expect(c.hoursDue(0, 1_000 + HOUR - 1)).toBe(0);
    expect(c.hoursDue(0, 1_000 + HOUR)).toBe(1);
    expect(c.hoursDue(60, 1_000 + HOUR)).toBe(0);
    expect(c.hoursDue(60, 1_000 + 5 * HOUR + 1)).toBe(4);
    expect(c.dueAt(0)).toBe(1_000 + HOUR);
    expect(c.dueAt(1_440)).toBe(1_000 + 25 * HOUR);
    for (const n of [1, 7, 24, 9_999]) {
      expect(c.hoursDue((n - 1) * 60, c.dueAt((n - 1) * 60))).toBe(1);
      expect(c.hoursDue((n - 1) * 60, c.dueAt((n - 1) * 60) - 1)).toBe(0);
    }
  });

  it("asks for nothing while the world is ahead of it: a clock that was set back, or a world not begun", () => {
    const c = worldClock(0, HOUR);
    expect(c.hoursDue(600, 3 * HOUR)).toBe(0);
    expect(c.hoursDue(0, -5 * HOUR)).toBe(0);
  });

  it("keeps whole hours whole at any rate and any epoch", () => {
    for (const ms of [40, 1_000, 900_000, 3_600_000]) {
      for (const epoch of [0, 7, 1_893_456_000_123]) {
        const c = worldClock(epoch, ms);
        for (let h = 0; h < 3_000; h += 37) {
          expect(c.hoursDue(0, epoch + h * ms)).toBe(h);
          expect(c.minute(epoch + h * ms)).toBe(h * 60);
        }
      }
    }
  });
});

describe("after time away", () => {
  /** A world that stood at a whole hour when the server stopped, and what it does so many missed hours later. */
  const away = (missed: number, worldT = 50 * 60) => resume(INFO, 0, worldT, (worldT / 60 + missed) * HOUR);
  const real = (hours: number) => away((hours * REAL_HOUR) / HOUR);

  it("three real hours: twelve game hours are played", () => {
    expect(real(3)).toEqual({ epochMs: 0, blocksSkipped: 0, hoursToPlay: 12 });
  });

  it("seven and a half real hours: thirty were missed, one game day is skipped and six hours are played", () => {
    expect(real(7.5)).toEqual({ epochMs: 24 * HOUR, blocksSkipped: 1, hoursToPlay: 6 });
  });

  it("twelve real hours: forty-eight were missed, one game day is skipped and twenty-four hours are played", () => {
    expect(real(12)).toEqual({ epochMs: 24 * HOUR, blocksSkipped: 1, hoursToPlay: 24 });
  });

  it("plays up to a game day and skips no more days than it has to", () => {
    expect(PLAYED_HOURS).toBe(24);
    for (let missed = 0; missed <= 200; missed++) {
      const { epochMs, blocksSkipped, hoursToPlay } = away(missed);
      expect(hoursToPlay + 24 * blocksSkipped).toBe(missed);
      expect(hoursToPlay).toBeLessThanOrEqual(24);
      expect(epochMs).toBe(blocksSkipped * 24 * HOUR);
      expect(blocksSkipped).toBe(missed <= 24 ? 0 : Math.ceil(missed / 24) - 1);
      // The clock it goes on with asks for just the hours to play, and a game hour is at the real time of day it had.
      const at = (50 + missed) * HOUR;
      expect(worldClock(epochMs, HOUR).hoursDue(50 * 60, at)).toBe(hoursToPlay);
      expect(Math.abs(epochMs % (24 * HOUR))).toBe(0);
    }
  });

  it("part of an hour doesn't count, and a world ahead of its clock plays nothing", () => {
    expect(resume(INFO, 0, 0, 25 * HOUR - 1)).toEqual({ epochMs: 0, blocksSkipped: 0, hoursToPlay: 24 });
    expect(resume(INFO, 0, 0, 25 * HOUR)).toEqual({ epochMs: 24 * HOUR, blocksSkipped: 1, hoursToPlay: 1 });
    expect(resume(INFO, 0, 600, HOUR)).toEqual({ epochMs: 0, blocksSkipped: 0, hoursToPlay: 0 });
  });

  it("goes by the clock in force, not the one the world opened with", () => {
    const moved = 3 * 24 * HOUR;
    expect(resume(INFO, moved, 600, moved + 40 * HOUR)).toEqual({ epochMs: moved + 24 * HOUR, blocksSkipped: 1, hoursToPlay: 6 });
  });
});

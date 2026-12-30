import type { Resume, WorldClock } from "./types.js";

/** The world's clock: which game minute it is at a real time, and what a world plays after time away. Arithmetic only. */

/** The most hours a world plays to make up for time away: one game day. */
export const PLAYED_HOURS = 24;
/** The longest a world takes the clock's word that it was away, in real time: three days. Further ahead, it asks (HostOptions). */
export const LONGEST_AWAY_MS = 3 * 86_400_000;

export interface HourClock extends WorldClock {
  /** The real time at which the next hour step of a world that stands at minute `worldT` is due. */
  dueAt(worldT: number): number;
}

/** A clock on which game minute 0 is at the real time `epochMs`. Between steps a world stands at a whole hour, and so does `worldT`. */
export function worldClock(epochMs: number, msPerGameHour: number): HourClock {
  return {
    minute: (nowMs) => ((nowMs - epochMs) * 60) / msPerGameHour,
    hoursDue: (worldT, nowMs) => Math.max(0, Math.floor((nowMs - epochMs) / msPerGameHour) - worldT / 60),
    dueAt: (worldT) => epochMs + (worldT / 60 + 1) * msPerGameHour,
  };
}

/**
 * After time away a world plays up to PLAYED_HOURS of the hours it missed. When it missed more, whole game days are skipped
 * until no more than that are left: the clock moves on by those days, and no game time passes in them. Whole days, so the
 * hours of the game's day stay at the real times they had.
 */
export const resume: Resume = (info, epochMs, worldT, nowMs) => {
  const missed = worldClock(epochMs, info.msPerGameHour).hoursDue(worldT, nowMs);
  const blocksSkipped = Math.max(0, Math.ceil((missed - PLAYED_HOURS) / 24));
  return { epochMs: epochMs + blocksSkipped * 24 * info.msPerGameHour, blocksSkipped, hoursToPlay: missed - blocksSkipped * 24 };
};

/** A length of real time in words, to the hour from a day on and to the minute below that. */
export function inWords(ms: number): string {
  const count = (n: number, unit: string): string[] => (n === 0 ? [] : [`${n} ${unit}${n === 1 ? "" : "s"}`]);
  const minutes = Math.floor(ms / 60_000);
  const [days, hours] = [Math.floor(minutes / 1_440), Math.floor(minutes / 60) % 24];
  return [...count(days, "day"), ...count(hours, "hour"), ...(days ? [] : count(minutes % 60, "minute"))].join(" and ") || "less than a minute";
}

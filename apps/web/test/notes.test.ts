import "./seed.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { notesFiles } from "../replay-build.mjs";

/**
 * The page's notes and a browser's own copy of a world (books.ts keepNote, cuts.ts localExtras, testcuts.ts). Every
 * WeakMap<World> in the page is one of two kinds, and this test makes the choice explicit for each:
 *
 * - a note: filled hour by hour (or by the page's own events) with what the world was, and read later; a page opened from
 *   a copy can't make it again, so it is kept with the copy. Register it beside the map: `keepNote("file.name", MAP)`.
 * - not a note: anything that comes back by itself on a page opened from a copy as on one opened from the first day,
 *   or that a page opened from the first day doesn't have either. List it below, with why.
 *
 * A new WeakMap<World> fails here until it is one or the other.
 */
const NOT_NOTES: Record<string, string> = {
  // Kept by other means: in cutExtras, with every cut (cuts.ts).
  "books.ts BOOKS": "the month books, in cutExtras",
  "trucknos.ts NOS": "the truck numbers, in cutExtras",
  "trucknos.ts BY_ID": "the truck numbers, in cutExtras",
  "server/notes.ts FROM": "the minute the notes begin at, in each of the browser's own cuts of a server's world",
  // Caches: worked out again from the world when asked.
  "books.ts FALL_OFFS": "the hour's fall-off charges, emptied once the hour's hooks have read them",
  "hubcard.ts measured": "a hub's reading for the minute",
  "brokerdesk.ts nearTrucks": "the trucks near each pickup for the minute",
  "intel.ts cache": "the intel rows for the hour",
  "ranks.ts cache": "the races for the hour",
  "office.ts KEPT": "the Business tiles' lines for the hour",
  "milestones.ts moodScans": "a scan of the world's metrics",
  "trophies.ts slumpEnds": "a scan of the world's metrics",
  "trophies.ts KEPT": "the trophies for the hour",
  "postcard.ts byName": "the places by name, from the network",
  "replay.ts POLYS": "the roads' shapes, from the network",
  // What this page saw or said this sitting: a page opened from the first day starts without it too.
  "figures.ts heldByWorld": "listings seen held this sitting",
  "limitsui.ts SHOWN": "bids shown on screen this sitting",
  "limitsui.ts FATES": "the fates of bids shown this sitting",
  "logic.tsx pausedFor": "the trucks the test clock has seen sitting this sitting",
  "logic.tsx pausedHour": "the hour the test clock last looked, this sitting",
  "radio.ts RADIOS": "what the radio said this sitting (silent in a replay)",
  "rivals.ts WATCH": "what the rival watch told this sitting (silent in a replay)",
  "rolling.ts TICKETS_SEEN": "tickets the screen has shown this sitting",
  "lotview.ts SEEN": "the lot's listings the feed has named this sitting",
  "roundresult.ts SAID": "the last board round this page said or passed over",
  "yourcall.ts SHOWN_CALLS": "the calls this page showed this sitting, and its pauses for them",
};

const SRC = join(__dirname, "..", "src");
const files = (dir: string): string[] =>
  readdirSync(dir)
    .sort()
    .flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [];
    });
const rel = (p: string) => p.slice(SRC.length + 1);

describe("the page's notes (books.ts keepNote)", () => {
  it("every WeakMap<World> is a note kept with a copy, or listed here as one that isn't", () => {
    const found: string[] = [];
    const kept: string[] = [];
    const names: string[] = [];
    for (const p of files(SRC)) {
      const text = readFileSync(p, "utf8");
      for (const m of text.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*new WeakMap<World\b/g)) found.push(`${rel(p)} ${m[1]}`);
      for (const m of text.matchAll(/^keepNote\(\s*"([^"]+)",\s*([A-Za-z_$][\w$]*)\s*\);/gm)) {
        names.push(m[1]!);
        kept.push(`${rel(p)} ${m[2]}`);
      }
    }
    expect(found.length).toBeGreaterThan(20);
    const undecided = found.filter((k) => !kept.includes(k) && !(k in NOT_NOTES));
    expect(undecided, "a WeakMap<World> neither kept with a copy (books.ts keepNote) nor listed in notes.test.ts as one that isn't").toEqual([]);
    // Nothing both ways, nothing listed that is gone, and one name for one note.
    expect(kept.filter((k) => k in NOT_NOTES)).toEqual([]);
    expect(Object.keys(NOT_NOTES).filter((k) => !found.includes(k))).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
    expect(kept.every((k) => found.includes(k))).toBe(true);
    expect(kept.sort()).toEqual(["bidrail.ts STORES", "books.ts SEIZED", "brokerdesk.ts MEMO", "hubcard.ts history", "neargoals.ts WEEKS", "nexttruck.ts MARKS", "payday.ts BEFORE", "payday.ts LOADS", "payday.ts SETTLED", "people.ts LOGS", "pro/recorder.ts REC", "records.ts LOGS", "replay.ts TRACKS", "rivals.ts STORES", "school/progress.ts BOOK", "sitlog.ts SPELLS", "truckmiles.ts READ"]);
  });

  it("the notes build covers every file that keeps a note or adds an hour hook", () => {
    const covered = new Set(notesFiles().map(rel));
    for (const p of files(SRC)) {
      const text = readFileSync(p, "utf8");
      if (/^(?:keepNote|afterHour)\(/m.test(text)) expect(covered.has(rel(p)), rel(p)).toBe(true);
    }
    expect(covered.has("books.ts")).toBe(true);
  });
});

import type { EconomyConfig } from "@lanes/config";
import { helpLine } from "../helplines.js";
import { SCREEN_NOTES, type ScreenNote } from "../help/screens.js";
import { p, table, type Html } from "./kit.js";

/**
 * Pack W6B's shared helpers for the reference articles: the screens' own words. A control's line is the one the game
 * shows when the control is hovered, focused or long-pressed (helplines.ts), and a screen's note is the one Julia gives
 * under its "?" (help/screens.ts), so the wiki and the game can never say two things about the same button.
 */

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A control's line in the game's words. Throws on a key the game doesn't have, so a renamed key fails the build. */
export function lineOf(key: string, arg = ""): string {
  const s = helpLine(key, arg);
  if (s === null) throw new Error(`wiki w6b: no help line "${key}"`);
  return esc(s);
}

/**
 * A control's words as the screen shows them, read from the game's copy: pass the imported value, never a typed string
 * (the wiki's link test fails on a string written into a `ui(...)` call).
 */
export const ui = (text: string): Html => `<b>${esc(text)}</b>`;

/**
 * Words a screen types into its own code, with no export to import, or the fixed part of a label the game builds at run
 * time: the wiki's link test fails unless `file` (under apps/web/src) holds the text verbatim.
 */
export const said = (text: string, file: string): Html => (void file, `<b>${esc(text)}</b>`);

/**
 * One row of a controls table: the control, its help key, and the help line's argument if it takes one. The control is
 * its words through ui() or said(), with what varies in plain words after them, or, for a control with no words of its
 * own, a lower-case description with no quotes or bold (the wiki's link test holds every row to one of these).
 */
export type ControlRow = [label: Html, key: string, arg?: string];

/** A table of controls: the label as the player sees it, and what a press does in the game's own words. */
export const controls = (rows: ControlRow[], caption?: string): Html =>
  table(
    ["Control", "What a press does"],
    rows.map(([label, key, arg]) => [label, lineOf(key, arg)]),
    caption,
  );

type NoteKey = keyof typeof SCREEN_NOTES;

/** A screen's note (help/screens.ts). */
export const noteOf = (key: NoteKey): ScreenNote => SCREEN_NOTES[key] as ScreenNote;

/** A screen's name as its card's head says it. */
export const screenName = (key: NoteKey): string => esc(noteOf(key).name);

/** A screen's opening: what it is and what it does, as Julia says it under the screen's "?". */
export const screenIntro = (key: NoteKey): Html => {
  const n = noteOf(key);
  return p(`<i>${esc(n.what)} ${esc(n.does)}</i>`);
};

/** The screen's "New here?" line. */
export const screenFirst = (key: NoteKey): string => esc(noteOf(key).first);

/** The worlds' switches, read the same way in every W6B article. */
export const worldSwitches = (cfg: EconomyConfig) => ({
  humansOnly: !!cfg.population.humansOnly?.enabled,
  openMap: !!cfg.freight.openMap?.enabled,
  followTrucks: !!cfg.freight.followTrucks?.enabled,
  workingTrucks: !!cfg.freight.workingTrucks?.enabled,
});

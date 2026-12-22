import type { Company, World } from "@lanes/engine";
import { LEAVES } from "./copy-leaves.js";
import { hoursLabel, shortDate } from "./format.js";
import { sitsAt, type SitRecord } from "./sitlog.js";

/**
 * Where a load leaves you, as the board, the load sheet and the city pane say it: a destination few loads leave (the
 * board row's own BoardRow.heat), and the places the company's trucks sat a day or more (sitlog.ts).
 */

/**
 * A destination market with fewer loads a truck than this last round is one few loads leave: the figure beside it, to one
 * decimal, then reads 0.6 or less on every cold row and 0.7 or more on every other.
 */
export const COLD_BELOW = 0.65;
/** The page names spells from this many game hours. */
export const SAT_SHOWN_H = 24;

/** A destination few loads leave: under COLD_BELOW, so never with "market hot" or "market tight" (those start at 1.1). */
export const isCold = (heat: number): boolean => heat < COLD_BELOW;

/** The spells the page names: a day or more each, in the last 60 days, never at the company's home hub. */
export const satShown = (w: World, c: Company, hub: number): SitRecord | null => (hub === c.homeHub ? null : sitsAt(w, c, hub, SAT_SHOWN_H));

const dayWord = (w: World, t: number): string => shortDate(Math.floor(t / w.cfg.time.gameMinutesPerDay));
/** A length kept on one line where the line wraps: "11 d 13 h". */
const durWord = (h: number): string => hoursLabel(Math.round(h)).replace(/ /g, "\u00a0");

/** The board's and the sheet's sat words. */
export const satWords = (w: World, r: SitRecord): string => (r.n === 1 ? LEAVES.satOnce(durWord(r.longestH), dayWord(w, r.firstT)) : LEAVES.satMany(r.n, dayWord(w, r.firstT), durWord(r.longestH)));
/** The city pane's line. */
export const citySatWords = (w: World, r: SitRecord): string => (r.n === 1 ? LEAVES.cityOnce(durWord(r.longestH), dayWord(w, r.firstT)) : LEAVES.cityMany(r.n, dayWord(w, r.firstT), durWord(r.longestH)));

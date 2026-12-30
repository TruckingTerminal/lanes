import type { Company, World } from "@lanes/engine";
import { iuliiaMuted } from "./iuliia.js";
import { S, setOnboard, setTab, toastRich } from "./state.js";
import { trophiesOf } from "./trophies.js";

/**
 * A trophy won is a moment once: a toast with its name, its line and Julia's word, that opens the Company screen. Said
 * once per company on this device (the browser's seen record, scoped as the milestones' are), so a reload never says it
 * again. Only one just won (in the last game day) is said, one at a time with a pause between: at a test world's fast
 * speeds the rest wait on the wall, marked New, and are never said late.
 */

/** The company a trophy key belongs to: its world (by seed), its id, and the day it began (as ui/Milestones.tsx milestoneScope). */
export const trophyScope = (w: World, c: Company): string => `${w.seed}:${c.id}:${c.createdDay}`;
const keyOf = (scope: string, key: string): string => `${scope}|tr:${key}`;
export const trophySeen = (scope: string, key: string): boolean => S.onboard.seen.includes(keyOf(scope, key));

/** Marks trophies seen on this device (the wall has shown them), so their moment is not played after. */
export function markTrophiesSeen(scope: string, keys: string[]): void {
  const add = keys.map((k) => keyOf(scope, k)).filter((k) => !S.onboard.seen.includes(k));
  if (add.length) queueMicrotask(() => setOnboard({ seen: [...S.onboard.seen, ...add.filter((k) => !S.onboard.seen.includes(k))] }));
}

/** Real milliseconds between two trophy moments. */
const GAP_MS = 9000;
let lastAt = -Infinity;

/** Called on each redraw (ui/HeroMoment.tsx) with whether the screen is free for a moment (no hero, sheet or confirm up). */
export function watchTrophies(free: boolean): void {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || c.role !== "carrier" || !free || S.toast) return;
  const now = performance.now();
  if (now - lastAt < GAP_MS) return;
  const today = Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay);
  const scope = trophyScope(g.w, c);
  const due = trophiesOf(g.w, c)
    .filter((t) => t.day !== null && !t.before && today - t.day <= 1 && !trophySeen(scope, t.key))
    .sort((a, b) => a.day! - b.day!)[0];
  if (!due) return;
  lastAt = now;
  markTrophiesSeen(scope, [due.key]);
  toastRich({ text: `Trophy: ${due.name}`, sub: due.line, ...(iuliiaMuted() ? {} : { say: due.say }), go: () => setTab("company") });
}

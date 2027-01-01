import type { JSX } from "preact";
import type { Company, World } from "@lanes/engine";
import { MONEY } from "../../copy.js";
import { PRO } from "../../copy-pro.js";
import { weekdayDate } from "../../format.js";
import { proNow, proShown } from "../../pro/gate.js";
import { cashSpan, type CashSpan } from "../../pro/readers.js";
import { recorderOf } from "../../pro/recorder.js";
import { Fig } from "../Explain.js";
import { LockedRow } from "./LockedRow.js";

/**
 * The cash line of Money's Cash in detail where LANES Pro shows: the days the recorder kept (pro/recorder.ts R6), so a page
 * opened again has the same line. Without Pro the last FREE_DAYS game days, and the locked row once the record goes back
 * further; with it every day. A day with no row breaks the line, and the words under it say so.
 */

/** The game days of the line every company has, today with them. */
export const FREE_DAYS = 30;

/** The line's days for the company in view; null where Pro doesn't show, and Money draws its own line. */
export function cashKept(w: World, c: Company): CashSpan | null {
  if (!proShown(w)) return null;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  return cashSpan(recorderOf(w)?.own.get(c.id) ?? null, today, c.createdDay, proNow(w, c) ? null : FREE_DAYS);
}

export function CashKept({ v, bal }: { v: CashSpan; bal: number }): JSX.Element {
  return (
    <>
      {v.days > 1 ? <span class="label">{MONEY.cashDays(v.days)}</span> : null}
      <Fig k="money.trend" label={MONEY.cash} helpKey="pro.cash">
        <Line v={v} bal={bal} />
      </Fig>
      {v.missing.length ? <p class="small muted">{PRO.cashMissing(v.missing.length, weekdayDate(v.missing[0]!))}</p> : null}
      {v.older ? <LockedRow k="cash" line={PRO.lockedCash(FREE_DAYS)} /> : null}
    </>
  );
}

/** The days and the cash now, each at its own place in time, as bits.tsx Sparkline draws them; one line for each run of days on record. */
function Line({ v, bal }: { v: CashSpan; bal: number }): JSX.Element {
  const today = v.from + v.days - 1;
  const runs = v.runs.map((r) => r.map((d) => ({ day: d.day, cash: d.cash })));
  const now = { day: today, cash: bal };
  const last = runs.at(-1);
  if (last && last.at(-1)!.day === today - 1) last.push(now);
  else runs.push([now]);
  const all = runs.flat().map((p) => p.cash);
  const lo = Math.min(...all);
  const span = Math.max(...all) - lo || 1;
  const at = (p: { day: number; cash: number }, dx = 0): string => `${((v.days > 1 ? (p.day - v.from) / (v.days - 1) : 0) * 200 + dx).toFixed(1)},${(44 - ((p.cash - lo) / span) * 40).toFixed(1)}`;
  return (
    <svg class="spark" viewBox="0 0 200 48" preserveAspectRatio="none" aria-hidden="true">
      {runs.map((r) => (
        // A day alone between two gaps (or the company's first) is a short flat stroke, so it is seen.
        <polyline key={r[0]!.day} fill="none" stroke="var(--accent)" stroke-width="2" points={r.length > 1 ? r.map((p) => at(p)).join(" ") : v.days > 1 ? `${at(r[0]!, -1)} ${at(r[0]!, 1)}` : `${at(r[0]!)} ${at(r[0]!, 200)}`} />
      ))}
    </svg>
  );
}

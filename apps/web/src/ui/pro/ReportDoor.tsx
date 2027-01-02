import type { JSX } from "preact";
import { PRO } from "../../copy-pro.js";
import { hhmm, weekdayDate } from "../../format.js";
import { help } from "../../helplines.js";
import { letterDay, letterWaits, newestLetter, REPORT } from "../../pro/report.js";
import { S } from "../../state.js";
import { LockedRow } from "./LockedRow.js";
import { openReport, proCompany, proHere, reportHere } from "./route.js";

/** When letters come, as the game's clock says it. */
export const letterTime = (): string => hhmm(REPORT.hour * 60);

/**
 * More's door to Julia's letter, under the Pro page's: the newest one's day, or the day and hour the first one comes, with a
 * dot while the newest hasn't been opened. Both go by the clock and the company's first day alone, so nothing here reads the
 * record. Without Pro it is one locked row; nothing where Pro doesn't show.
 */
export function ReportDoor(): JSX.Element | null {
  if (!proHere()) return null;
  if (!reportHere()) return <LockedRow k="report" line={PRO.lockedReport} />;
  const w = S.game!.w;
  const c = proCompany()!;
  const n = newestLetter(w, c);
  return (
    <button type="button" class="finddoor pro-door" {...help("pro.reportDoor")} onClick={openReport}>
      <span>{PRO.reportTitle}</span>
      <span class="pro-doorline">{n ? PRO.reportDoor(weekdayDate(letterDay(c, n))) : PRO.reportDoorFirst(weekdayDate(letterDay(c, 1)), letterTime())}</span>
      {letterWaits(w, c) ? <span class="otdot pro-dot" aria-label={PRO.reportDot} /> : null}
    </button>
  );
}

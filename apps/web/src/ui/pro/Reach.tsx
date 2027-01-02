import type { JSX } from "preact";
import { PRO } from "../../copy-pro.js";
import { weekdayDate } from "../../format.js";
import type { RecordReach } from "../../pro/readers.js";

/** How far back a fold's figures go, under them: where the record starts while it is shorter than `span` days, and the days it missed. */
export function Reach({ r, span }: { r: RecordReach; span: number }): JSX.Element {
  return (
    <>
      {r.days === 0 ? <p class="small muted">{PRO.reachNone}</p> : r.days < span ? <p class="small muted">{PRO.reach(weekdayDate(r.from), r.days)}</p> : null}
      {r.missing.length ? <p class="small muted">{PRO.daysMissing(r.missing.length, weekdayDate(r.missing[0]!))}</p> : null}
    </>
  );
}

import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Company, World } from "@lanes/engine";
import { limitsShown } from "../limitsui.js";
import { lastRound, roundLine, wonSplit } from "../roundresult.js";
import { CountUp } from "./CountUp.js";

/**
 * The dispatcher's one line under its name: in the window after a board round it bid in, what that round did (roundresult.ts
 * roundLine), which opens with the round's own hour and stands alone; else `lead` (when it next bids) and `last`, its newest
 * log line. The round line fades in over the old and its won count counts up. A round line that runs past two lines gives
 * its lanes by place name alone; it is never cut.
 */
export function RoundLast({ w, c, lead, last }: { w: World; c: Company; lead: string; last: string }): JSX.Element {
  const r = limitsShown(w) ? lastRound(w, c) : null;
  const ref = useRef<HTMLSpanElement>(null);
  const [shortFor, setShortFor] = useState<number | null>(null);
  const short = r !== null && shortFor === r.round;
  const line = r ? roundLine(w, r, short) : null;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!r || short || !el || typeof getComputedStyle !== "function") return;
    const lh = parseFloat(getComputedStyle(el).lineHeight);
    if (Number.isFinite(lh) && lh > 0 && el.getBoundingClientRect().height > lh * 2.5) setShortFor(r.round);
  });
  const parts = line ? wonSplit(line) : null;
  return (
    <span ref={ref} class="small displast">
      {r && line ? null : <>{lead} ·{" "}</>}
      {r && line ? (
        <span key={`round:${r.round}`} class="dispround">
          {parts ? (
            <>
              {parts.before}
              <CountUp value={parts.won} id={`round:${c.id}:${r.round}:${r.t}`} format={(x) => String(Math.round(x))} ms={250} />
              {parts.after}
            </>
          ) : (
            line
          )}
        </span>
      ) : (
        <span key="did" class="dispdid">
          {last}
        </span>
      )}
    </span>
  );
}

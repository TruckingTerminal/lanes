import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { Company, World } from "@lanes/engine";
import { PRO } from "../../copy-pro.js";
import { worldMark } from "../../onboard.js";
import { trialLastDay } from "../../pro/gate.js";
import { S, useData } from "../../state.js";
import { Btn, Card } from "../bits.js";
import { Julia } from "../Walkthrough.js";
import { openPro, phoneNow, proCompany, proRowId, proTripFrom, proTripOver } from "./route.js";

/**
 * On the last game day of a company's included first week of Pro, Julia's word on Money: what goes quiet at midnight, what
 * stays free, and the way to the Pro page. A card of hers among the others, which waits on nothing. It is said once for a
 * company: it stands while Money does, a look at the Pro page and back included, and isn't there the next time. On a phone
 * it counts as said once the sheet is up, since Money is drawn behind the folded sheet too. The browser
 * remembers it (localStorage, as ranks.ts keeps its rivals); the world never holds it.
 */
const ROW = "last";
const KEY = "lanes.prolast.v1";
/** The companies it was said to on this page, for a browser that keeps nothing. */
const said = new Set<string>();

const scopeOf = (w: World, c: Company): string => worldMark(w, c, "pro.last");
function wasSaid(scope: string): boolean {
  if (said.has(scope)) return true;
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>)[scope] === true;
  } catch {
    return false;
  }
}
function keepSaid(scope: string): void {
  said.add(scope);
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>), [scope]: true }));
  } catch {
    /* storage blocked: this page remembers */
  }
}

export function TrialLast(): JSX.Element | null {
  useData();
  const [on, setOn] = useState(false);
  const c = proCompany();
  const w = S.game!.w;
  const show = !!c && trialLastDay(w, c) && (on || proTripFrom(ROW) || !wasSaid(scopeOf(w, c)));
  const seen = show && !(phoneNow() && S.sheet === "strip");
  useEffect(() => {
    if (!seen || on) return;
    keepSaid(scopeOf(w, c));
    proTripOver();
    setOn(true);
  }, [seen, on]);
  if (!show) return null;
  return (
    <Card class="pro-last" id={proRowId(ROW)}>
      <div class="caption">
        <Julia mood="idle" size={64} />
        <div class="stack">
          {PRO.last.map((l) => (
            <p key={l} class="small">
              {l}
            </p>
          ))}
          <div class="row">
            <Btn sm class="tap40" help="pro.see" onClick={() => openPro(ROW)}>
              {PRO.see}
            </Btn>
          </div>
        </div>
      </div>
    </Card>
  );
}

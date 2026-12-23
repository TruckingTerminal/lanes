import type { JSX } from "preact";
import { NOTRUCKS } from "../copy-notrucks.js";
import { shortDate } from "../format.js";
import { noTrucksOf } from "../notrucks.js";
import { me, myTrucks, S, setTab } from "../state.js";
import { Btn, Card } from "./bits.js";
import { openFees } from "./FeeNotice.js";
import { ProgressBar } from "./panels/Rolling.js";

/** What Truck and Loads say while the company has no truck (notrucks.ts): the reason, the day it changes, and the way on. */
export function NoTrucks(): JSX.Element | null {
  const g = S.game!;
  const why = noTrucksOf(g.w, me(), myTrucks().length);
  if (!why) return null;
  if (why.kind === "fees") {
    return (
      <Card class="notrucks wind" title={NOTRUCKS.feesTitle}>
        <p>{NOTRUCKS.fees}</p>
        <Btn help="fees.see" onClick={() => openFees("back")}>
          {NOTRUCKS.feesGo}
        </Btn>
      </Card>
    );
  }
  if (why.kind === "wind") {
    return (
      <Card class="notrucks wind" title={NOTRUCKS.windTitle}>
        <p>{NOTRUCKS.wind}</p>
        <ProgressBar share={why.share} label={NOTRUCKS.back(shortDate(why.backDay), why.days)} />
        <p class="small">
          <b>{NOTRUCKS.back(shortDate(why.backDay), why.days)}</b> {NOTRUCKS.keep}
        </p>
        {/* Help's own page on it (guide.ts "broke"), where What now? goes too. */}
        <Btn
          help="notrucks.guide"
          onClick={() => {
            S.guidePage = "broke";
            setTab("guide");
          }}
        >
          {NOTRUCKS.next}
        </Btn>
      </Card>
    );
  }
  return (
    <Card class="notrucks" title={why.kind === "coming" ? NOTRUCKS.comingTitle : NOTRUCKS.noneTitle}>
      <p>{why.kind === "coming" ? NOTRUCKS.coming(shortDate(why.day)) : NOTRUCKS.none}</p>
      {why.kind === "none" ? (
        <Btn primary onClick={() => setTab("market")} help="notrucks.dealer">
          {NOTRUCKS.dealer}
        </Btn>
      ) : null}
    </Card>
  );
}

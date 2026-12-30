import type { JSX } from "preact";
import { FEES } from "../copy-fees.js";
import { PLAY } from "../copy-server.js";
import { cls, weekdayDate } from "../format.js";
import { billCovered, creditReach, fdLater, fdPay, feeView, usdc } from "../feeview.js";
import { S, useData } from "../state.js";
import { Btn, Card } from "./bits.js";
import { creditHeld, feeCompany, feeLook, leftTo, openFees, partFor, payWords, takesLine, windUpLine } from "./FeeNotice.js";

/**
 * The Fees card on Money (copy-fees.ts): where the company stands with its fees, the next bill and the time left, and the
 * way to the Fees page; once the bill is close, whether the company's cash covers it. From a company's first day it says
 * when the first bill comes and what it will be, so nobody meets the fee as a surprise. With the fees off it draws nothing.
 */
export function FeeCard(): JSX.Element | null {
  useData();
  const g = S.game;
  const c = feeCompany();
  const v = g && c ? feeView(g.w, c) : null;
  if (!g || !v) return null;
  const n = v.next;
  let line: string | null = null;
  const takes = takesLine(v);
  const how = payWords(v);
  if (v.state === "stopped" && n) {
    const tonight = v.draw?.tonight ?? null;
    line = v.windUp ? null : `${FEES.cardStopped(usdc(n.usd))}${tonight ? ` ${tonight.covered ? FEES.cardStoppedTonight : FEES.cardStoppedShort(fdPay(v.lacksFd))}` : ""}`;
  } else if (v.state === "closed") line = FEES.cardClosed;
  else if (n && n.usd > 0.005 && takes && v.draw && v.state !== "calm") line = FEES.cardNextCash(usdc(v.draw.usd), weekdayDate(n.day), leftTo(n.dueT), `${takes} ${billCovered(v) ? FEES.coveredFar : FEES.cardStoppedShort(fdPay(v.lacksFd))}${v.launch && creditHeld(v) ? ` ${FEES.dueCreditEnds}` : ""}`);
  else if (n && n.usd > 0.005) line = v.first && v.state === "calm" ? FEES.cardFirst(usdc(n.usd), fdPay(n.fd), weekdayDate(n.day), leftTo(n.dueT), how) : FEES.cardNext(usdc(n.usd), fdLater(v, n.fd), weekdayDate(n.day), leftTo(n.dueT), how);
  else {
    const x = creditReach(g.w, v);
    line = x ? FEES.cardCovered(weekdayDate(x.day)) : null;
  }
  if (v.windUp) line = windUpLine(v);
  return (
    <Card class={cls("feecard", feeLook(v))} title={FEES.cardTitle} right={<span class={cls("badge", "feebadge", feeLook(v))}>{FEES.cardState[v.windUp && v.state === "calm" ? "windUp" : v.state] ?? ""}</span>}>
      {line ? <p class="small">{line}</p> : null}
      {globalThis.__LANES_SERVER__ && line && n && n.usd > 0.005 && v.state !== "closed" ? <p class="small muted">{PLAY.fees}</p> : null}
      <div class="row">
        <Btn sm help="fees.card" onClick={() => openFees(partFor(v))}>
          {FEES.seeFees}
        </Btn>
      </div>
    </Card>
  );
}

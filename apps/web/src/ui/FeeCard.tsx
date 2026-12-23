import type { JSX } from "preact";
import { FEES } from "../copy-fees.js";
import { cls, weekdayDate } from "../format.js";
import { fdc, feeView, selfPayDay, usdc } from "../feeview.js";
import { S, useData } from "../state.js";
import { Btn, Card } from "./bits.js";
import { feeCompany, leftTo, openFees, partFor } from "./FeeNotice.js";

/**
 * The Fees card on Money (copy-fees.ts): where the company stands with its fees, the next bill and the time left, and the
 * way to the Fees page. From a company's first day it says when the first bill comes and what it will be, so nobody meets
 * the fee as a surprise. With the fees off it draws nothing.
 */
export function FeeCard(): JSX.Element | null {
  useData();
  const g = S.game;
  const c = feeCompany();
  const v = g && c ? feeView(g.w, c) : null;
  if (!g || !v) return null;
  const n = v.next;
  let line: string | null = null;
  if (v.state === "stopped" && n) line = FEES.cardStopped(usdc(n.usd));
  else if (v.state === "closed") line = FEES.cardClosed;
  else if (n && n.usd > 0.005) line = (v.first ? FEES.cardFirst : FEES.cardNext)(usdc(n.usd), fdc(n.fd), weekdayDate(n.day), leftTo(n.dueT));
  else {
    const day = selfPayDay(g.w, v);
    line = day !== null ? FEES.cardCovered(weekdayDate(day)) : null;
  }
  return (
    <Card class={cls("feecard", `fee-${v.state}`)} title={FEES.cardTitle} right={<span class={cls("badge", "feebadge", `fee-${v.state}`)}>{FEES.cardState[v.state] ?? ""}</span>}>
      {line ? <p class="small">{line}</p> : null}
      <div class="row">
        <Btn sm help="fees.card" onClick={() => openFees(partFor(v.state))}>
          {FEES.seeFees}
        </Btn>
      </div>
    </Card>
  );
}

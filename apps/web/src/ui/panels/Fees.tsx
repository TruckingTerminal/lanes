import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { FEES } from "../../copy-fees.js";
import { weekdayDate } from "../../format.js";
import { SALE } from "../../copy-sale.js";
import { backPay, backWait, cantPay, fdc, fdSigned, feeRules, feeView, pctOf, PAY, payWays, aheadOff, prepayPrice, selfPayDay, usdc, type FeeView } from "../../feeview.js";
import { help } from "../../helplines.js";
import { S, useData } from "../../state.js";
import { tabLabel } from "../../tabs.js";
import { BackRow } from "../Back.js";
import { Btn, Card, Kv, Panel } from "../bits.js";
import { FileAuthority } from "../FdSale.js";
import { backWithLines, closedForfeitLine, closeFees, feeCompany, feesOpenedFrom, feesPageLeft, leftTo, moneyAt, MoneyFrom, payFees, sheetMore, stopForfeitLine, takeBackAsk } from "../FeeNotice.js";
import { TwoTapSlot } from "../SitsUI.js";

/**
 * The Fees page, an inner page of Money (Rack.tsx PANELS.money), the one home of the fees: this week's bill and how it is
 * made up, where the money can come from while a fee is unpaid, when it is due, the credit held, paying ahead, filing the
 * authority (`#fee-file`, the filing box of ui/FdSale.tsx, drawn here only), a closed company's weeks left unpaid and its
 * way back, where a fee goes, and what happens if one goes unpaid. Opened from the notice, its sheet, the card on Money,
 * Money's sale lines and the Dealer's truck limit, each at the part that matters (FeeNotice.tsx openFees); its Back goes
 * where it was opened from. Every figure is the engine's or the config's (feeview.ts).
 */

/** The way fees are paid on this page, where the world takes both (payIn "either"). */
let payPick: "fd" | "usd" = "fd";

export function FeesPage(): JSX.Element {
  useData();
  useEffect(() => () => feesPageLeft(), []);
  const g = S.game!;
  const c = feeCompany();
  const v = c ? feeView(g.w, c) : null;
  const back = <BackRow key="fees" to={tabLabel(feesOpenedFrom(), g.w, g.player)} onBack={closeFees} />;
  if (!v) return back;
  const w = g.w;
  const ways = payWays(w);
  const pay = ways.includes(payPick) ? payPick : ways[0]!;
  return (
    <>
      {back}
      <div class="feepage">
      <Panel title={FEES.title} screen="fees">
        <Lead />
        {ways.length > 1 ? <PayIn pay={pay} /> : null}
        {v.state === "closed" ? <Unpaid v={v} pay={pay} /> : <Bill v={v} pay={pay} />}
        {v.state === "stopped" ? (
          <Card class="feemoney">
            <MoneyFrom id="fee-money" />
          </Card>
        ) : null}
        {v.state !== "closed" ? <Due v={v} /> : null}
        {v.state !== "closed" ? <Credit v={v} /> : null}
        {v.state !== "closed" ? <Ahead v={v} pay={pay} /> : null}
        <Authority v={v} />
        <Where />
        <Steps v={v} />
      </Panel>
      </div>
    </>
  );
}

function Lead(): JSX.Element {
  const k = feeRules(S.game!.w);
  return (
    <p class="feelead">
      {FEES.lead(usdc(k.weekUsd), k.includedTrucks, usdc(k.extraTruckUsd), k.weekDays)} <span class="muted">{FEES.aside}</span>
    </p>
  );
}

function PayIn({ pay }: { pay: "fd" | "usd" }): JSX.Element {
  const [, redraw] = useState(0);
  const pick = (p: "fd" | "usd") => {
    payPick = p;
    redraw((n) => n + 1);
  };
  return (
    <div class="row feepayin">
      <span class="label">{FEES.payInHead}</span>
      <div class="seg" role="group" aria-label={FEES.payInHead}>
        <Btn sm on={pay === "fd"} help="fees.payIn.fd" onClick={() => pick("fd")}>
          {FEES.payInFd}
        </Btn>
        <Btn sm on={pay === "usd"} help="fees.payIn.usd" onClick={() => pick("usd")}>
          {FEES.payInUsd}
        </Btn>
      </div>
    </div>
  );
}

/** A sum and what pays it: "$5.00 · 52.63 FD", or the dollars alone when paying in dollars. */
const sum = (usd: number, fd: number, pay: "fd" | "usd"): string => (pay === "usd" ? usdc(usd) : `${usdc(usd)} · ${fdc(fd)} FD`);

/** This week's bill, as it stands now (stopped: the bill that is due). */
function Bill({ v, pay }: { v: FeeView; pay: "fd" | "usd" }): JSX.Element {
  const w = S.game!.w;
  const k = feeRules(w);
  const o = v.owed;
  const due = v.state === "stopped" && o && o.dueUsd > 0.005;
  // A bill due: its parts as the engine kept them (feeOwed). Else this week's so far, on its peak trucks (feeWeekBill).
  const peak = v.bill?.peak;
  const base = due ? o.weekUsd : (peak?.baseUsd ?? k.weekUsd);
  const over = due ? o.trucksOver : (peak?.extraTrucks ?? 0);
  const overUsd = due ? o.trucksUsd : (peak?.extraUsd ?? 0);
  const credit = due ? o.creditUsedUsd : Math.min(v.credit?.usd ?? 0, peak?.usd ?? 0);
  const total = v.next?.usd ?? 0;
  const peakMore = !due && v.bill !== null && v.bill.peak.trucks > v.bill.today.trucks;
  const shut = v.next ? cantPay(v, total, pay, v.next.fd) : null;
  return (
    <Card title={FEES.billHead} class="feebill" id="fee-bill">
      <Kv
        rows={[
          [FEES.billBase(k.includedTrucks), usdc(base)],
          ...(over > 0 ? ([[FEES.billOver(over, usdc(k.extraTruckUsd)), usdc(overUsd)]] as [string, string][]) : []),
          ...(credit > 0.005 ? ([[FEES.billCredit, `−${usdc(credit)}`]] as [string, string][]) : []),
          [<b>{FEES.billTotal}</b>, <b>{usdc(total)}</b>],
          ["", <span class="small muted">{FEES.billTotalFd(fdc(v.next?.fd ?? 0), usdc(v.priceUsd))}</span>, true],
        ]}
      />
      {peakMore && v.bill ? <p class="small">{FEES.billPeak(v.bill.peak.trucks, v.bill.today.trucks)}</p> : null}
      <p class="small muted">{FEES.billCounts}</p>
      {due && v.closeDay !== null ? (
        <div class="feeclose">
          {[FEES.stoppedCloses(FEES.at(weekdayDate(v.closeDay)), leftTo(v.closeDay * w.cfg.time.gameMinutesPerDay)), stopForfeitLine(v)].map((l) => (
            <p key={l} class="small">
              {l}
            </p>
          ))}
        </div>
      ) : null}
      {due && v.next ? (
        <div class="row">
          <Btn primary help={pay === "usd" ? "fees.payNowUsd" : "fees.payNow"} helpArg={usdc(total)} disabled={shut !== null} shut={shut} onClick={() => void payFees(PAY.due(pay), FEES.paid)}>
            {pay === "usd" ? FEES.payNowUsd(usdc(total)) : FEES.payNow(usdc(total), fdc(v.next.fd))}
          </Btn>
        </div>
      ) : null}
    </Card>
  );
}

function Due({ v }: { v: FeeView }): JSX.Element | null {
  const n = v.next;
  if (!n) return null;
  return (
    <Card title={FEES.dueHead} class="feedue">
      <p>
        {n.overdue
          ? FEES.dueOverdue(weekdayDate(v.owed?.dueDay ?? n.day))
          : n.usd <= 0.005 && (v.credit?.usd ?? 0) > 0.005
            ? FEES.dueCredit(FEES.at(weekdayDate(n.day)), leftTo(n.dueT))
            : FEES.dueNext(FEES.at(weekdayDate(n.day)), leftTo(n.dueT))}
      </p>
    </Card>
  );
}

function Credit({ v }: { v: FeeView }): JSX.Element {
  const cr = v.credit;
  const has = cr && cr.usd > 0.005;
  return (
    <Card title={FEES.creditHead} class="feecredit">
      <p class="small">{!has ? FEES.creditNone : cr.weeks >= 1 ? FEES.creditHas(usdc(cr.usd), cr.weeks, weekdayDate(cr.runsOutDay)) : FEES.creditShort(usdc(cr.usd))}</p>
    </Card>
  );
}

/** Paying ahead: whole weeks, the price with any discount and the FD that pays it, asked once before it is paid. */
function Ahead({ v, pay }: { v: FeeView; pay: "fd" | "usd" }): JSX.Element {
  const w = S.game!.w;
  const k = feeRules(w).prepay;
  const [n0, setN] = useState(1);
  const [asking, setAsking] = useState(false);
  if (!k.enabled) {
    return (
      <Card title={FEES.aheadHead} class="feeahead" id="fee-ahead">
        <p class="small muted">{FEES.aheadOff}</p>
      </Card>
    );
  }
  const lead = (
    <>
      <p class="small">{FEES.aheadLead(k.maxWeeks)}</p>
      {k.discountPct > 0 ? <p class="small aheadfrom">{FEES.aheadFrom(pctOf(k.discountPct), k.fromWeeks)}</p> : null}
    </>
  );
  if (v.state === "stopped" || v.room < 1) {
    return (
      <Card title={FEES.aheadHead} class="feeahead" id="fee-ahead">
        {lead}
        <p class="small muted">{v.state === "stopped" ? FEES.aheadDue : FEES.aheadFull(k.maxWeeks)}</p>
      </Card>
    );
  }
  const n = Math.min(Math.max(1, n0), v.room);
  const x = prepayPrice(w, v.carrier, n);
  const shut = cantPay(v, x.usd, pay, x.fd);
  const until = selfPayDay(w, v, x.faceUsd);
  const untilWords = until === null ? "" : weekdayDate(until);
  const weeks = Array.from({ length: v.room }, (_, i) => i + 1);
  return (
    <Card title={FEES.aheadHead} class="feeahead" id="fee-ahead">
      {lead}
      <label class="row feeweeks">
        <span class="label">{FEES.aheadWeeks}</span>
        <select
          value={String(n)}
          aria-label={FEES.aheadWeeks}
          {...help("fees.weeks", { arg: n === 1 ? "1 week" : `${n} weeks` })}
          onChange={(ev) => {
            setN(Number((ev.currentTarget as HTMLSelectElement).value));
            setAsking(false);
          }}
        >
          {weeks.map((i) => (
            <option key={i} value={String(i)}>
              {FEES.aheadOption(i, pctOf(k.discountPct), aheadOff(w, i))}
            </option>
          ))}
        </select>
      </label>
      <p class="small">{FEES.aheadPrice(usdc(x.faceUsd), usdc(x.usd), fdc(x.fd), x.off)}</p>
      <TwoTapSlot
        k="fees-ahead"
        live={asking ? { ask: x.off ? FEES.aheadAskOff(n, usdc(x.usd), fdc(x.fd), usdc(x.faceUsd), pctOf(k.discountPct), untilWords) : FEES.aheadAsk(n, usdc(x.usd), fdc(x.fd), untilWords), go: FEES.aheadGo } : null}
        onGo={() => {
          setAsking(false);
          void payFees(PAY.ahead(pay, n), FEES.paidAhead(n, untilWords));
        }}
        onCancel={() => setAsking(false)}
      >
        <div class="row">
          <Btn primary help="fees.ahead" helpArg={usdc(x.usd)} disabled={shut !== null} shut={shut} onClick={() => setAsking(true)}>
            {pay === "usd" ? FEES.aheadButtonUsd(n, usdc(x.usd)) : FEES.aheadButton(n, usdc(x.usd), fdc(x.fd))}
          </Btn>
        </div>
      </TwoTapSlot>
    </Card>
  );
}

/**
 * The authority (`#fee-file`): before it is filed, the filing box (ui/FdSale.tsx FileAuthority: what it costs today, what
 * it changes, the button that files it); once filed, a line saying so. Nothing for a closed company.
 */
function Authority({ v }: { v: FeeView }): JSX.Element | null {
  if (v.state === "closed") return null;
  return (
    <Card title={SALE.fileTitle} class="feeauth" id="fee-file">
      {v.authority ? <FileAuthority c={v.carrier} /> : <p class="small">{FEES.authFiled}</p>}
    </Card>
  );
}

/**
 * A closed company: the weeks left unpaid with their interest, the comeback fee, what it all costs today, and the way back:
 * when it opens (feeview.ts backWait: a date at the soonest, or once its last truck is sold), how it is paid (backPay:
 * from the company's FD, the rest from the wallet before the token launches; FD bought on Money first after it), asked
 * once with the whole price; then what the company comes back with and still owes, and its brokerage's part.
 */
function Unpaid({ v, pay }: { v: FeeView; pay: "fd" | "usd" }): JSX.Element {
  const w = S.game!.w;
  const o = v.owed;
  const fee = feeRules(w).comebackUsd;
  const b = v.comeback;
  const wait = backWait(w, v);
  const how = backPay(w, v, pay);
  const [asking, setAsking] = useState(() => takeBackAsk() && !!b?.now && how?.why === null);
  const howLine = !how
    ? null
    : pay === "usd"
      ? FEES.backFromUsd(usdc(how.usd))
      : how.live
        ? how.why
          ? FEES.backBuy(fdSigned(v.cashFd), v.cashFd < -0.005)
          : FEES.backFromFd(fdc(how.fromFd))
        : how.fromUsd > 0
          ? how.fromFd >= 0.005
            ? FEES.backFromBoth(fdc(how.fromFd), usdc(how.fromUsd), usdc(v.priceUsd))
            : v.cashFd < -0.005
              ? FEES.backFromWalletDebt(usdc(how.fromUsd), usdc(v.priceUsd))
              : FEES.backFromWallet(usdc(how.fromUsd), usdc(v.priceUsd))
          : FEES.backFromFd(fdc(how.fromFd));
  const walletOnly = !!how && pay === "fd" && !how.live && how.fromUsd > 0 && how.fromFd < 0.005;
  const forfeit = closedForfeitLine(v);
  return (
    <Card title={FEES.unpaidHead} class="feeunpaid" id="fee-back">
      <Kv
        rows={[
          ...(o?.unpaidWeeks ?? []).map((u) => [FEES.unpaidRow(weekdayDate(u.dueDay), usdc(u.interestUsd)), usdc(u.usd)] as [string, string]),
          ...(fee > 0 ? ([[FEES.backFee, usdc(fee)]] as [string, string][]) : []),
          ...(b ? ([[<b>{FEES.backTotal}</b>, <b>{sum(b.usd, b.fd, pay)}</b>]] as [JSX.Element, JSX.Element][]) : []),
        ]}
      />
      {o && o.unpaidWeeks.length ? <p class="small muted">{FEES.unpaidRate(pctOf(feeRules(w).interestPctMonth))}</p> : null}
      {forfeit ? <p class="small feeforfeit">{forfeit}</p> : null}
      {!b || !wait ? (
        <p class="small">{FEES.closedBarred}</p>
      ) : wait.kind === "trucks" ? (
        <p class="small">{FEES.backTrucks(wait.listed)}</p>
      ) : wait.kind === "date" ? (
        <p class="small">{FEES.backWhen(FEES.at(weekdayDate(wait.day)), leftTo(wait.day * w.cfg.time.gameMinutesPerDay), !wait.holds)}</p>
      ) : (
        <>
          <p class="small">{FEES.backNow(feeRules(w).includedTrucks)}</p>
          {/* The ask names how it is paid itself, so the line stands only while the ask is shut. */}
          {howLine && !asking ? <p class="small feebackhow">{howLine}</p> : null}
          {how?.live && pay === "fd" ? (
            <div class="row feebackbuy">
              <span class="grow small muted">{FEES.backBuyLost}</span>
              {how.why ? (
                <Btn sm help="fees.buyBack" onClick={() => moneyAt("details.tokenfold", "#buy-usd")}>
                  {FEES.backBuyGo}
                </Btn>
              ) : null}
            </div>
          ) : null}
          <TwoTapSlot
            k="fees-back"
            live={asking && how && how.why === null ? { ask: FEES.backAsk(v.carrier.name, usdc(b.usd), howLine ?? ""), go: FEES.backGo } : null}
            onGo={() => {
              setAsking(false);
              void payFees(PAY.due(pay), FEES.cameBack(feeRules(w).includedTrucks));
            }}
            onCancel={() => setAsking(false)}
          >
            <div class="row">
              <Btn primary help="fees.comeBack" helpArg={usdc(b.usd)} disabled={how?.why != null} shut={how?.why ?? null} onClick={() => setAsking(true)}>
                {pay === "usd" || walletOnly ? FEES.comeBackUsd(usdc(b.usd)) : FEES.comeBack(usdc(b.usd), fdc(b.fd))}
              </Btn>
            </div>
          </TwoTapSlot>
        </>
      )}
      {sheetMore(v)
        .filter((l) => !backWithLines(v).includes(l))
        .map((l) => (
          <p key={l} class="small muted">
            {l}
          </p>
        ))}
      {b
        ? backWithLines(v).map((l) => (
            <p key={l} class="small">
              {l}
            </p>
          ))
        : null}
    </Card>
  );
}

function Where(): JSX.Element {
  const k = feeRules(S.game!.w);
  const ways = payWays(S.game!.w);
  const burn = pctOf(k.burnShare * 100);
  const rest = pctOf((1 - k.burnShare) * 100);
  return (
    <Card title={FEES.whereHead} class="feewhere">
      {ways.includes("fd") ? <p class="small">{FEES.whereFd(burn, rest)}</p> : null}
      {ways.includes("usd") ? <p class="small">{FEES.whereUsd(burn, rest)}</p> : null}
    </Card>
  );
}

/** What happens if a fee goes unpaid, step by step, with the company's own days where they are known. */
function Steps({ v }: { v: FeeView }): JSX.Element {
  const w = S.game!.w;
  const k = feeRules(w);
  const now =
    v.state === "stopped" && v.closeDay !== null
      ? FEES.stepNowStopped(FEES.at(weekdayDate(v.closeDay)))
      : v.next && !v.next.overdue && v.state !== "closed"
        ? FEES.stepNow(FEES.at(weekdayDate(v.next.day)), leftTo(v.next.dueT))
        : null;
  return (
    <Card title={FEES.stepsHead} class="feesteps">
      <ol class="small feesteplist">
        <li>{FEES.stepDue(k.weekDays)}</li>
        <li>{FEES.stepStop}</li>
        <li>{FEES.stepClose(k.weekDays, k.liquidateAfterWeeks)}</li>
        <li>{FEES.stepBack(w.cfg.insolvency.restartAfterDays, k.includedTrucks)}</li>
      </ol>
      {now ? <p class="small feestepnow">{now}</p> : null}
    </Card>
  );
}

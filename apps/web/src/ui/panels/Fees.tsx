import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { tokenLive } from "@lanes/engine";
import { FEES } from "../../copy-fees.js";
import { weekdayDate } from "../../format.js";
import { perFd, SALE } from "../../copy-sale.js";
import { PLAY } from "../../copy-server.js";
import { aheadOff, airdropSpendOnly, backPay, backWait, billCovered, cantPay, closeVetDays, coverWords, creditReach, fdc, fdLater, fdPay, feeRules, feeView, filingEnds, fromCash, launchEnds, needsMoney, oldSafetyDays, PAY, payWays, pctOf, prepayPrice, usdc, type FeeView } from "../../feeview.js";
import { help } from "../../helplines.js";
import { S, useData } from "../../state.js";
import { tabLabel } from "../../tabs.js";
import { BackRow } from "../Back.js";
import { Btn, Card, Kv, Panel } from "../bits.js";
import { FileAuthority, fileShort } from "../FdSale.js";
import { Switch } from "../fields.js";
import { backHow, backOwesWords, backStaysLine, backWithLines, closedForfeitLine, closedLines, closeFees, closeLines, creditHeld, feeCompany, feesOpenedFrom, feesPageLeft, forfeitShares, fromWalletOnly, launchLine, leftTo, MoneyFrom, moneyShown, PayDue, payFees, PayShort, shortLine, takeBackAsk, takesLine, tonightLine, windUpLine } from "../FeeNotice.js";
import { TwoTapSlot } from "../SitsUI.js";

/**
 * The Fees page, an inner page of Money (Rack.tsx PANELS.money), the one home of the fees: this week's bill and how it is
 * made up, where the money can come from while a fee is unpaid or the next one is short, when it is due and what it takes,
 * the owner's switch for bills taken from the company's cash, the credit held, paying ahead, filing the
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
  const [weeks, setWeeks] = useState(1);
  const g = S.game!;
  const c = feeCompany();
  const v = c ? feeView(g.w, c) : null;
  const back = <BackRow key="fees" to={tabLabel(feesOpenedFrom(), g.w, g.player)} onBack={closeFees} />;
  if (!v) return back;
  const w = g.w;
  const ways = payWays(w);
  const pay = ways.includes(payPick) ? payPick : ways[0]!;
  // An aside stands only while nothing is wrong and no button of the page is shut for want of money.
  const n = Math.min(Math.max(1, weeks), Math.max(1, v.room));
  const ahead = v.room >= 1 ? prepayPrice(w, v.carrier, n) : null;
  const light = !v.windUp && v.state !== "stopped" && v.state !== "closed" && !needsMoney(v) && (ahead === null || cantPay(v, ahead.usd, pay, ahead.fd) === null) && ways.every((x) => fileShort(w, v.carrier, x) === null);
  return (
    <>
      {back}
      <div class="feepage">
      <Panel title={FEES.title} screen="fees">
        <Lead aside={light} />
        {ways.length > 1 ? <PayIn pay={pay} /> : null}
        {v.state === "closed" ? <Unpaid v={v} pay={pay} /> : v.windUp && v.state !== "stopped" ? <NoBill v={v} /> : <Bill v={v} pay={pay} />}
        {moneyShown(v) ? (
          <Card class="feemoney">
            <MoneyFrom id="fee-money" />
          </Card>
        ) : null}
        {v.state !== "closed" ? <Due v={v} /> : null}
        {v.state !== "closed" ? <FromCash v={v} light={light} /> : null}
        {v.state !== "closed" ? <Credit v={v} /> : null}
        {v.state !== "closed" && !v.barred ? <Ahead v={v} pay={pay} n={n} setN={setWeeks} light={light} /> : null}
        <Authority v={v} />
        <Where />
        {v.windUp ? null : <Steps v={v} />}
      </Panel>
      </div>
    </>
  );
}

/** What a week costs, and an aside while nothing is wrong; on the server's page, what fees are paid with there, in the aside's place. */
function Lead({ aside }: { aside: boolean }): JSX.Element {
  const k = feeRules(S.game!.w);
  return (
    <p class="feelead">
      {FEES.lead(usdc(k.weekUsd), k.includedTrucks, usdc(k.extraTruckUsd), k.weekDays)} {globalThis.__LANES_SERVER__ ? PLAY.fees : aside ? <span class="muted">{FEES.aside}</span> : null}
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
const sum = (usd: number, fd: number, pay: "fd" | "usd"): string => (pay === "usd" ? usdc(usd) : `${usdc(usd)} · ${fdPay(fd)} FD`);

/** Wound up with nothing due: what still falls due, if anything, and the restart or that there is none. */
function NoBill({ v }: { v: FeeView }): JSX.Element {
  return (
    <Card title={FEES.billHead} class="feebill" id="fee-bill">
      <p class="small">{windUpLine(v)}</p>
    </Card>
  );
}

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
  // What credit pays of it: none of what the token's launch ends first (feeNextDue, feeNextDraw).
  const credit = due ? o.creditUsedUsd : (v.draw?.fromCreditUsd ?? Math.max(0, (peak?.usd ?? 0) - (v.next?.usd ?? 0)));
  const total = v.next?.usd ?? 0;
  const tonight = due ? tonightLine(v) : null;
  const peakMore = !due && v.bill !== null && v.bill.peak.trucks > v.bill.today.trucks;
  return (
    <Card title={FEES.billHead} class="feebill" id="fee-bill">
      <Kv
        rows={[
          [FEES.billBase(k.includedTrucks), usdc(base)],
          ...(over > 0 ? ([[FEES.billOver(over, usdc(k.extraTruckUsd)), usdc(overUsd)]] as [string, string][]) : []),
          ...(credit > 0.005 ? ([[FEES.billCredit, `−${usdc(credit)}`]] as [string, string][]) : []),
          [<b>{FEES.billTotal}</b>, <b>{usdc(total)}</b>],
          ["", <span class="small muted">{FEES.billTotalFd(due ? fdPay(v.next?.fd ?? 0) : fdLater(v, v.next?.fd ?? 0), perFd(v.priceUsd))}</span>, true],
        ]}
      />
      {peakMore && v.bill ? <p class="small">{FEES.billPeak(v.bill.peak.trucks, v.bill.today.trucks)}</p> : null}
      <p class="small muted">{FEES.billCounts}</p>
      {due && v.windUp ? <p class="small">{windUpLine(v)}</p> : null}
      {due ? (
        <>
          <div class="row">
            <PayDue v={v} pay={pay} />
          </div>
          <PayShort v={v} pay={pay} />
          {tonight ? <p class="small">{tonight}</p> : null}
        </>
      ) : null}
      {due && v.closeDay !== null ? (
        <div class="feeclose">
          {[FEES.stoppedCloses(FEES.at(weekdayDate(v.closeDay)), leftTo(v.closeDay * w.cfg.time.gameMinutesPerDay)), ...closeLines(v)].map((l) => (
            <p key={l} class="small">
              {l}
            </p>
          ))}
        </div>
      ) : null}
    </Card>
  );
}

/** When the next bill falls due, what it takes and from where, and whether that is covered as things stand. */
function Due({ v }: { v: FeeView }): JSX.Element | null {
  const n = v.next;
  if (!n) return null;
  const takes = n.overdue ? null : takesLine(v);
  const near = v.state !== "calm";
  // The token launches first: what that ends, and how the bill is paid then.
  const launch = n.overdue ? null : launchLine(v);
  return (
    <Card title={FEES.dueHead} class="feedue">
      <p>
        {n.overdue
          ? FEES.dueOverdue(weekdayDate(v.owed?.dueDay ?? n.day))
          : n.usd <= 0.005 && (v.credit?.usd ?? 0) > 0.005
            ? FEES.dueCredit(FEES.at(weekdayDate(n.day)), leftTo(n.dueT))
            : FEES.dueNext(FEES.at(weekdayDate(n.day)), leftTo(n.dueT))}
      </p>
      {takes ? (
        <p class="small feetakes">
          {takes} {billCovered(v) ? (near ? (launch ? FEES.coveredLaunch : FEES.coveredNow) : FEES.coveredFar) : near ? shortLine(v) : FEES.shortFar(fdPay(v.lacksFd))}
        </p>
      ) : null}
      {launch && !takes ? <p class="small feelaunch">{launch}</p> : takes && v.launch && creditHeld(v) ? <p class="small feelaunch">{FEES.dueCreditEnds}</p> : null}
    </Card>
  );
}

/**
 * The owner's switch (set_fee_from_cash): whether bills are taken from the company's cash, what that does and why someone
 * would switch it off; off, what switching it on would do now. It moves no money, so it stays open while stopped. Nothing
 * where no bill is taken from cash, and while the company is being wound up.
 */
function FromCash({ v, light }: { v: FeeView; light: boolean }): JSX.Element | null {
  const d = v.draw;
  if (!d) return null;
  const lines = d.on ? [light ? `${FEES.cashOn} ${FEES.cashOnAside}` : FEES.cashOn, FEES.cashWhyOff, FEES.cashFd] : [FEES.cashOff, v.state === "stopped" ? FEES.cashOffStopped : FEES.cashOffNext, FEES.cashFd];
  return (
    <Card title={FEES.cashHead} class="feecash" id="fee-cash">
      {/* The key on the row too, so a lesson's ring and the resting pointer's help take the label with the box; the box keeps its own for the keyboard. */}
      <div class="row" {...help(d.on ? "fees.cashOff" : "fees.cashOn")}>
        <Switch on={d.on} name={FEES.cashSwitch} describedBy="fee-cash-what" help={d.on ? "fees.cashOff" : "fees.cashOn"} act="set_fee_from_cash" onFlip={(on) => void payFees(PAY.fromCash(on), on ? FEES.cashNowOn : FEES.cashNowOff)} />
        <span class="grow">{FEES.cashSwitch}</span>
      </div>
      <div id="fee-cash-what">
        {lines.map((l) => (
          <p key={l} class="small">
            {l}
          </p>
        ))}
      </div>
    </Card>
  );
}

function Credit({ v }: { v: FeeView }): JSX.Element | null {
  const w = S.game!.w;
  const cr = v.credit;
  const has = cr && cr.usd > 0.005;
  if (!has && v.barred) return null; // none held, and no weeks to pay ahead
  const x = creditReach(w, v);
  const usd = usdc(cr?.usd ?? 0);
  const words = !has
    ? FEES.creditNone
    : v.barred
      ? FEES.creditBarred(usd)
      : v.windUp
        ? FEES.creditWind(usd, coverWords(w, v, 0, "fd"))
        : !x || v.launch
          ? FEES.creditHeld(usd)
          : x.comingLeftUsd > 0.005
            ? FEES.creditShort(usd, usdc(v.bill!.peak.usd), fromCash(v))
            : FEES.creditHas(usd, cr.weeks, weekdayDate(x.day));
  return (
    <Card title={FEES.creditHead} class="feecredit">
      <p class="small">{words}</p>
      {has && launchEnds(w) ? <p class="small muted">{FEES.creditLaunch(w.cfg.token.betaYears)}</p> : null}
    </Card>
  );
}

/** Paying ahead: whole weeks, the price with any discount and the FD that pays it, asked once before it is paid. */
function Ahead({ v, pay, n, setN, light }: { v: FeeView; pay: "fd" | "usd"; n: number; setN: (n: number) => void; light: boolean }): JSX.Element {
  const w = S.game!.w;
  const k = feeRules(w).prepay;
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
      {pay === "fd" && launchEnds(w) ? <p class="small aheadlaunch">{FEES.aheadLaunch(w.cfg.token.betaYears)}</p> : null}
    </>
  );
  if (v.state === "stopped" || v.room < 1) {
    return (
      <Card title={FEES.aheadHead} class="feeahead" id="fee-ahead">
        {lead}
        <p class="small muted">{v.state === "stopped" ? FEES.aheadDue : `${FEES.aheadFull(k.maxWeeks)}${light ? ` ${FEES.aheadFullAside}` : ""}`}</p>
      </Card>
    );
  }
  const x = prepayPrice(w, v.carrier, n);
  const shut = cantPay(v, x.usd, pay, x.fd);
  const reach = coverWords(w, v, x.faceUsd, pay);
  // In a wind-up the FD comes whole from the brokerage: the ask says so.
  const cover = v.funds && pay === "fd" ? `${FEES.aheadFromBro(v.funds.name)} ${reach}` : reach;
  const ends = launchEnds(w) ? FEES.aheadEnds : "";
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
      <p class="small">{FEES.aheadPrice(usdc(x.faceUsd), usdc(x.usd), fdPay(x.fd), x.off)}</p>
      <TwoTapSlot
        k="fees-ahead"
        live={asking && shut === null ? { ask: pay === "usd" ? FEES.aheadAskUsd(n, usdc(x.usd), cover) : x.off ? FEES.aheadAskOff(n, usdc(x.usd), fdPay(x.fd), usdc(x.faceUsd), pctOf(k.discountPct), cover, ends) : FEES.aheadAsk(n, usdc(x.usd), fdPay(x.fd), cover, ends), go: FEES.aheadGo } : null}
        onGo={() => {
          setAsking(false);
          void payFees(PAY.ahead(pay, n), FEES.paidAhead(n, reach));
        }}
        onCancel={() => setAsking(false)}
      >
        <div class="row">
          <Btn primary help="fees.ahead" helpArg={usdc(x.usd)} disabled={shut !== null} shut={shut} say onClick={() => setAsking(true)}>
            {pay === "usd" ? FEES.aheadButtonUsd(n, usdc(x.usd)) : FEES.aheadButton(n, usdc(x.usd), fdPay(x.fd))}
          </Btn>
        </div>
      </TwoTapSlot>
      {v.windUp && shut ? <p class="small muted">{shut}</p> : null}
    </Card>
  );
}

/**
 * The authority (`#fee-file`): before it is filed, the filing box (ui/FdSale.tsx FileAuthority: what it costs today, what
 * it changes, the button that files it); once filed, a line saying so. Nothing for a closed company.
 */
function Authority({ v }: { v: FeeView }): JSX.Element | null {
  if (v.state === "closed") return null;
  const w = S.game!.w;
  return (
    <Card title={SALE.fileTitle} class="feeauth" id="fee-file">
      {v.authority ? (
        <FileAuthority c={v.carrier} />
      ) : (
        <p class="small">
          {FEES.authFiled}
          {filingEnds(w, v.carrier) ? ` ${FEES.authLaunch(w.cfg.token.betaYears)}` : ""}
        </p>
      )}
    </Card>
  );
}

/**
 * A closed company: the weeks left unpaid with their interest, the comeback fee, what it all costs today, and the way back:
 * when it opens (feeview.ts backWait: a date at the soonest, or once its last truck is sold), how it is paid (backPay:
 * from the company's FD first, the rest from the wallet), asked once with the whole price and what the company still owes
 * through it; then what it comes back with and still owes, and its brokerage's part.
 */
function Unpaid({ v, pay }: { v: FeeView; pay: "fd" | "usd" }): JSX.Element {
  const w = S.game!.w;
  const o = v.owed;
  const fee = feeRules(w).comebackUsd;
  const b = v.comeback;
  const wait = backWait(w, v);
  const how = backPay(w, v, pay);
  const [asking, setAsking] = useState(() => takeBackAsk() && !!b?.now && how?.why === null);
  // The band's Come back pressed while this page is open already.
  useEffect(() => {
    if (takeBackAsk() && b?.now && how?.why === null) setAsking(true);
  });
  const howLine = backHow(v, pay);
  const walletOnly = pay === "fd" && fromWalletOnly(w, v);
  const forfeit = closedForfeitLine(v);
  return (
    <Card title={FEES.unpaidHead} class="feeunpaid" id="fee-back">
      <Kv
        rows={[
          ...(o?.unpaidWeeks ?? []).map((u) => [FEES.unpaidRow(weekdayDate(u.dueDay), usdc(u.interestUsd)), usdc(u.usd)] as [string, string]),
          ...(fee > 0 ? ([[FEES.backFee, usdc(fee)]] as [string, string][]) : []),
          ...(b ? ([[<b>{FEES.backTotal}</b>, <b>{sum(b.usd, b.fd, walletOnly ? "usd" : pay)}</b>]] as [JSX.Element, JSX.Element][]) : []),
        ]}
      />
      {o && o.unpaidWeeks.length ? <p class="small muted">{FEES.unpaidRate(pctOf(feeRules(w).interestPctMonth))}</p> : null}
      {forfeit ? <p class="small feeforfeit">{forfeit}</p> : null}
      {!b || !wait ? (
        <p class="small">{FEES.closedBarred}</p>
      ) : wait.kind === "trucks" ? (
        <p class="small">{FEES.backTrucks(wait.listed, wait.trucks, wait.loads)}</p>
      ) : wait.kind === "date" ? (
        <p class="small">{FEES.backWhen(FEES.at(weekdayDate(wait.day)), leftTo(wait.day * w.cfg.time.gameMinutesPerDay), wait.trucks, wait.loads, wait.leased)}</p>
      ) : (
        <>
          <p class="small">{FEES.backNow(feeRules(w).includedTrucks, v.live)}</p>
          {/* The ask names how it is paid itself, so the line stands only while the ask is shut. */}
          {howLine && !asking ? <p class="small feebackhow">{howLine}</p> : null}
          <TwoTapSlot
            k="fees-back"
            live={asking && how && how.why === null ? { ask: FEES.backAsk(v.carrier.name, usdc(b.usd), howLine ?? "", backOwesWords(v)), go: FEES.backGo } : null}
            onGo={() => {
              setAsking(false);
              void payFees(PAY.due(pay), FEES.cameBack(feeRules(w).includedTrucks));
            }}
            onCancel={() => setAsking(false)}
          >
            <div class="row">
              <Btn primary help="fees.comeBack" helpArg={usdc(b.usd)} disabled={how?.why != null} shut={how?.why ?? null} say onClick={() => setAsking(true)}>
                {pay === "usd" || walletOnly ? FEES.comeBackUsd(usdc(b.usd)) : FEES.comeBack(usdc(b.usd), fdPay(b.fd))}
              </Btn>
            </div>
          </TwoTapSlot>
          {how?.why ? (
            <p class="small">
              {how.why} {backStaysLine(v)}
            </p>
          ) : null}
        </>
      )}
      {closedLines(v).map((l) => (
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
      {/* A bill due and the way back take the wallet's dollars for what FD doesn't cover, whichever way fees are paid. */}
      <p class="small">{FEES.whereUsd(burn, rest, tokenLive(S.game!.w))}</p>
    </Card>
  );
}

/** What happens if a fee goes unpaid, step by step, with the company's own days where they are known. */
function Steps({ v }: { v: FeeView }): JSX.Element {
  const w = S.game!.w;
  const k = feeRules(w);
  const cash = fromCash(v);
  const now =
    v.state === "stopped" && v.closeDay !== null
      ? FEES.stepNowStopped(FEES.at(weekdayDate(v.closeDay)))
      : v.next && !v.next.overdue && v.state !== "closed"
        ? FEES.stepNow(FEES.at(weekdayDate(v.next.day)), leftTo(v.next.dueT))
        : null;
  return (
    <Card title={FEES.stepsHead} class="feesteps">
      <ol class="small feesteplist">
        <li>{FEES.stepDue(k.weekDays, cash)}</li>
        <li>{FEES.stepStop(cash)}</li>
        <li>{FEES.stepClose(k.weekDays, k.liquidateAfterWeeks, ...forfeitShares(), airdropSpendOnly(w))}</li>
        <li>{FEES.stepBack(w.cfg.insolvency.restartAfterDays + 1, k.includedTrucks, oldSafetyDays(w), closeVetDays(w))}</li>
      </ol>
      {now ? <p class="small feestepnow">{now}</p> : null}
    </Card>
  );
}

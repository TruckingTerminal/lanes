import type { JSX } from "preact";
import { cashNowOn, CashSeveral, InvoiceRows } from "./CashNow.js";
import { CASHNOW } from "../../copy.js";
import { useState } from "preact/hooks";
import { Fragment } from "preact";
import { activeLoanOn, brokerBooks, cashNowRate, companyAccount, creditBand, creditScore, nextTruckTier, operatingTrucks, purchaseTerms, reserveHeldFd, stakeDiscount, truckCap, type Action, type Company, type World } from "@lanes/engine";
import { ANSWER, FINANCE, STAKE } from "../../copy.js";
import { borrowable, contractOn, contractSoFar, equipmentWeekly, hasLeasedTrucks, leaseDeposit, loanRows, monthOfCosts, ownsATruck, playerPaperWaiting, rateLadder, rateToday } from "../../finance.js";
import { cls, dateLabel, fdFull, hhmm, pct, shortDate, weekday, weekdayDate } from "../../format.js";
import { cashDipAhead, cashPath, nextWeeklyCheckDay, type CashFlow } from "../../figures.js";
import { cashPlan } from "../../cashout.js";
import { reserveCard } from "../../reserveui.js";
import { openReserveSheet, ReserveSheet } from "../ReserveCard.js";
import { ProgressBar } from "./Rolling.js";
import { invoices, leaseMinFor } from "../../ledger.js";
import { isPhone, markKey, me, myTrucks, order, S, setTab, truckNo, useData } from "../../state.js";
import { lastLoads, loadsBetween } from "../../payday.js";
import { Bar, Btn, Card, feeShutFor, Kv, Panel, shutPress } from "../bits.js";
import { Fig } from "../Explain.js";
import { CapsLine } from "../Caps.js";
import { fleetCaps } from "../../figures.js";
import { youngRatesLine } from "../../hubcard.js";
import { PENDING } from "../../copy-pending.js";
import { cureBinds, cureWords, defaultedLoans, loanCure, loanCures, loanTakeLine, stakeOutcome, type LoanCure } from "../../ruleslines.js";
import { TwoTap } from "../SitsUI.js";
import { help, type HelpKey } from "../../helplines.js";
import { SHUT } from "../../help/office.js";
import { BackButton } from "../Back.js";
import type { ScreenKey } from "../../help/screens.js";
import type { TapAsk } from "../../sitsui.js";
import { loanRowId, payOffOf, payOffRefusal, payOffWords, type PayOff } from "../../loanholdui.js";
import { partlyCounted } from "../../server/notes.js";
import { AheadPro } from "../pro/AheadPro.js";

/** A rate per load, one decimal: "5.9%". */
const rate1 = (x: number): string => `${(x * 100).toFixed(1)}%`;
const today = (w: World): number => Math.floor(w.t / 1440);

/** The confirm sheet open over the panel, if any: full on a phone, a card in the panel on a laptop. */
type Sheet = { kind: "factor" } | { kind: "borrow"; truckId: number; fd: number } | { kind: "unstake"; fd: number } | { kind: "stake"; fd: number } | null;

/**
 * Orders sent from Finance: a refusal shows its reason in red under the button that sent it, never a toast; in the
 * live world the button reads "Sent · in effect hh:mm" until the world applies it (specs/finance.md, States).
 */
/** A press's answer (R20): its result line, and the writer's words for a refusal where they differ from the engine's. */
type Answer = { done: string; refuse?: (reason: string) => string };

/** UNSTAKE's refusals in the writer's words (copy-player4.md R19); the bond's reason stays the engine's. */
const unstakeRefusal = (reason: string): string => (/haven't staked that much|nothing left to unstake/.test(reason) ? ANSWER.unstakeNone : reason);

function useOrders() {
  const [sent, setSent] = useState<Record<string, string>>({});
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Record<string, string>>({});
  // R20: every press answers under its control: the result line (in the test world at once), the engine's reason in red,
  // or "Sent · in effect" on the live world until it applies. `answer` names the result and maps a refusal's words.
  const go = async (key: string, a: Action, ok: string, answer?: Answer): Promise<boolean> => {
    const r = await order(a, ok);
    setRefused((x) => ({ ...x, [key]: r.ok ? "" : (answer?.refuse?.(r.reason) ?? r.reason).replace(/([^.])$/, "$1.") }));
    setResult((x) => ({ ...x, [key]: r.ok && r.at === null && answer ? answer.done : "" }));
    if (r.ok && r.at !== null) setSent((x) => ({ ...x, [key]: hhmm(r.at!) }));
    return r.ok;
  };
  const label = (key: string, text: string) => (sent[key] ? FINANCE.sent(sent[key]!) : text);
  const note = (key: string) => (refused[key] ? <p class="bad small">{refused[key]}</p> : result[key] ? <p class="small">{result[key]}</p> : null);
  return { go, label, note };
}

/**
 * The average load (the mean gross of the last ten deliveries the page has kept, payday.ts; before any, the company's own
 * record in the world: its freight revenue over its loads delivered) and deliveries in the last 28 days.
 */
function loadsSeen(w: World): { avg: number | null; perMonth: number } {
  const c = me();
  const last = lastLoads(w, c.id, 10);
  const avg = last.length ? last.reduce((s, x) => s + x.grossFd, 0) / last.length : c.delivered > 0 ? c.operating.revenueFd / c.delivered : null;
  // A page that saw only a part of the 28 days has no count of them.
  return { avg, perMonth: partlyCounted(w, c, today(w) - 27) !== null ? 0 : loadsBetween(w, c.id, today(w) - 27, today(w) + 1).length };
}

/**
 * Finance (specs/finance.md): three cards in a fixed order set by one fact, whether the company owns a truck yet, then
 * staking. On the lessor's truck: Before your first truck, Getting paid (read-only), Credit, Staking. On its own:
 * Getting paid, Credit, Staking. A broker: Getting paid (broker), Credit, Staking.
 */
export function Finance(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const [sheet, setSheetState] = useState<Sheet>(null);
  const orders = useOrders();
  const setSheet = (s: Sheet) => {
    if (s && isPhone()) S.sheet = "full";
    setSheetState(s);
  };
  const owns = ownsATruck(w, c);
  const broker = c.role === "broker";
  const stateA = !owns && !broker;
  // A sheet closed, by its answer or its Close: the card it was opened from comes back into view, with what changed on it.
  const close = () => {
    const at = sheet?.kind === "factor" ? "fin-paid" : sheet?.kind === "borrow" ? "fin-loans" : "fin-stake";
    setSheetState(null);
    requestAnimationFrame(() => document.getElementById(at)?.scrollIntoView({ block: "nearest" }));
  };
  if (sheet) return <Panel title={FINANCE.title} screen={SHEET_NOTE[sheet.kind]}>{<ConfirmSheet sheet={sheet} close={close} orders={orders} />}</Panel>;
  return (
    <Panel title={FINANCE.title} screen="finance">
      {stateA ? <BeforeFirstTruck /> : null}
      {/* On the lessor's truck the lessor pays on delivery: nothing waits, and the first card does the month's sum. */}
      {stateA ? null : <CashAhead />}
      <AheadPro above={!stateA} />
      <CashMoves stateA={stateA} open={setSheet} />
      <GettingPaid stateA={stateA} open={setSheet} orders={orders} />
      <Credit />
      <Loans stateA={stateA} open={setSheet} orders={orders} />
      <Staking open={setSheet} orders={orders} />
      <ReserveSheet />
    </Panel>
  );
}

/**
 * Julia's one line on Finance (specs/finance-strings.md): a contract's last week, a contract just signed, else the first
 * visit by state. It speaks in the caption strip (Walkthrough.tsx Caption), in place of the walkthrough's step, until seen.
 */
export function financeLine(): { key: string; line: string } | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c) return null;
  const w = g.w;
  const f = c.factoring;
  const seen = (k: string) => S.onboard.seen.includes(markKey(k)); // marked scoped by the caption (Walkthrough.tsx)
  const pick = (key: string, line: string) => (seen(key) ? null : { key, line });
  if (contractOn(w) && f && f.until - today(w) <= 7 && !f.renew) {
    const p = pick(`fin:ending:${f.until}`, FINANCE.iuliiaEnding(shortDate(f.until)));
    if (p) return p;
  }
  if (contractOn(w) && f) {
    const p = pick(`fin:signed:${f.until}`, FINANCE.iuliiaSigned(shortDate(f.until)));
    if (p) return p;
  }
  if (c.role === "broker") return pick("fin:broker", FINANCE.iuliiaBroker);
  return ownsATruck(w, c) ? pick("fin:b", FINANCE.iuliiaB) : pick("fin:a", FINANCE.iuliiaA);
}

/** Card 1, state A only: the arithmetic step 9 asks for, done for the player. */
function BeforeFirstTruck(): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const month = monthOfCosts(w, c);
  const cash = w.ledger.balance(companyAccount(c.id));
  const short = month - cash;
  return (
    <Card title={FINANCE.firstTitle} class="firstmonth">
      <p class="small">{FINANCE.firstLead}</p>
      {/* The one big thing: cash against a month of one truck's costs, as a bar that fills. */}
      <div class="wktrack firstmonthbar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(Math.max(0, Math.min(1, cash / Math.max(1, month))) * 100)} aria-label={FINANCE.firstCash}>
        <i class="wkin" style={{ flexGrow: Math.max(0, Math.min(cash, month)) }} />
        <i class="wkrest" style={{ flexGrow: Math.max(0, month - cash) }} />
      </div>
      <p class="small wklegend">
        <span>{`${FINANCE.firstCash} ${fdFull(cash)} FD`}</span>
        <span class="muted">{`A month: ${FINANCE.firstMonthValue(fdFull(month))}`}</span>
      </p>
      <p class={short <= 0 ? "good" : "warn"}>{short <= 0 ? FINANCE.firstEnough : FINANCE.firstShort(fdFull(short))}</p>
      <details class="fold">
        <summary {...help("finance.firstMonth")}>{FINANCE.firstMonth}</summary>
        <Kv
          rows={[
            [FINANCE.firstMonth, FINANCE.firstMonthValue(fdFull(month))],
            [FINANCE.firstPays, FINANCE.firstPaysValue(w.cfg.token.payment.termsDays)],
            [FINANCE.firstDeposit, <Fig k="truck.leaseDeposit" label={FINANCE.firstDeposit}>{FINANCE.firstDepositValue(fdFull(leaseDeposit(w, c)))}</Fig>],
            [FINANCE.firstCash, `${fdFull(cash)} FD`],
          ]}
        />
      </details>
      <div class="row">
        <Btn primary help="finance.toDealer" onClick={() => setTab("market")}>
          {FINANCE.firstDealer}
        </Btn>
      </div>
    </Card>
  );
}

type Orders = ReturnType<typeof useOrders>;

/** Card 2: how the company is paid, as cards to choose between with what each brings on its own loads, or the contract running. */
function GettingPaid({ stateA, open, orders }: { stateA: boolean; open: (s: Sheet) => void; orders: Orders }): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const k = w.cfg.token.payment;
  if (!k.enabled) return null;
  const f = c.factoring;
  const contract = contractOn(w);
  const fk = k.factoring.contract;
  const r = rateToday(w, c);
  const { avg, perMonth } = loadsSeen(w);
  const owed = invoices(w, c);
  const next = owed[0];
  const broker = c.role === "broker";
  const header = stateA
    ? FINANCE.headLeased
    : broker && contract
      ? FINANCE.brokerHead(rate1(fk.brokerRate))
      : f && contract
        ? FINANCE.headContract(rate1(f.rate ?? r), shortDate(f.until))
        : c.payTerms === "quick"
          ? FINANCE.headQuick(pct(k.quickPayPct))
          : FINANCE.headNet(k.termsDays);
  const pick = (terms: "net" | "quick") => void orders.go(`terms-${terms}`, { type: "set_pay_terms", terms }, terms === "net" ? FINANCE.stateNet(k.termsDays) : FINANCE.stateQuick);
  // One card per way of being paid: its name, what the company's average load brings that way (a share of a load before
  // there is one), when, and the fee; the one in force is lit and says so.
  const figs = avg !== null && !stateA;
  // token.fees: the terms are a setting the stop refuses (set_pay_terms); the cards stay readable, shut with its words.
  const feeTerms = feeShutFor("set_pay_terms");
  const row = (id: "net" | "quick" | "factor", name: string, fee: number, when: string, terms: string, onClick: () => void, on = !stateA && c.payTerms === id) => (
    <button type="button" key={id} class={cls("paycard", id === "factor" && "wide", on && "on")} aria-pressed={!stateA && c.payTerms === id} disabled={stateA} aria-disabled={!stateA && feeTerms ? "true" : undefined} {...help(on && id === "factor" ? "finance.pay.inForce" : `finance.pay.${id}` as const, { shut: stateA ? FINANCE.leasedNote : feeTerms })} onClick={feeTerms ? shutPress : onClick}>
      <span class="paycardhead">
        <b>{name}</b>
        {on ? <span class="chip good">{FINANCE.inForce}</span> : stateA ? null : <span class="chip paychoose" aria-hidden="true">{FINANCE.payChoose}</span>}
      </span>
      <span class="paycardfig num">{figs ? `+${fdFull(avg * (1 - fee))} FD` : FINANCE.payShare(pct(1 - fee))}</span>
      <span class="muted small">{figs ? FINANCE.payPerLoad : when}</span>
      <span class="small">{figs ? `${when} · ${fee > 0 ? FINANCE.payFee(fdFull(avg * fee)) : FINANCE.payAll}` : fee > 0 ? terms : FINANCE.payAll}</span>
      {figs && fee > 0 ? <span class="muted small">{terms}</span> : null}
    </button>
  );
  const book = broker ? brokerBooks(w).get(c.id) : undefined;
  return (
    <div id="fin-paid">
      <Card title={FINANCE.paidTitle}>
        {f && contract ? (
          <>
            <div class="paycards">{row("factor", FINANCE.payFactor, f.rate ?? r, FINANCE.rowQuick2, FINANCE.rowFactor3(rate1(f.rate ?? r), fk.months), () => undefined, true)}</div>
            <UnderContract />
          </>
        ) : (
          <>
            <div class={cls("paycards", stateA && "dim")}>
              {row("net", FINANCE.payWait(k.termsDays), 0, FINANCE.rowNet2(k.termsDays), FINANCE.rowNet3, () => pick("net"))}
              {broker ? null : row("quick", FINANCE.payQuick, k.quickPayPct, FINANCE.rowQuick2, FINANCE.rowQuick3(pct(k.quickPayPct)), () => pick("quick"))}
              {contract ? row("factor", FINANCE.payFactor, r, FINANCE.rowQuick2, FINANCE.rowFactor3(rate1(r), fk.months), () => open({ kind: "factor" })) : null}
            </div>
            {stateA ? <p class="muted small">{FINANCE.leasedNote}</p> : null}
            {orders.note("terms-net")}
            {orders.note("terms-quick")}
          </>
        )}
        {broker && book ? (
          <>
            <p class="small">{FINANCE.brokerBond(fdFull(book.apFd), fdFull(c.stakedFd))}</p>
            <Bar share={c.stakedFd > 0 ? Math.min(1, book.apFd / c.stakedFd) : 0} />
            <p class="muted small">{FINANCE.brokerNote}</p>
          </>
        ) : null}
        {/* "Open invoices", under the options (finance.md draft 2): the same rows as Money's, each with Cash it now; open when What now? chose some. */}
        {!stateA && cashNowOn(w) && owed.length ? (
          <details class="fold cockfold" id="fin-invoices" open={S.cashPlan.length > 0}>
            <summary {...help("finance.invoices")}>{CASHNOW.openHeader(owed.length, fdFull(owed.reduce((s, x) => s + x.amountFd, 0)))}</summary>
            {next ? <p class="small">{FINANCE.rowNet4(fdFull(next.amountFd), shortDate(next.dueDay))}</p> : null}
            <InvoiceRows c={c} />
          </details>
        ) : null}
        <details class="fold cockfold">
          <summary {...help("finance.terms")}>{FINANCE.termsFold}</summary>
          <p class="small">{header}</p>
          <p class="muted small">
            <Fig k="finance.quickPayFee" label={FINANCE.rowQuick}>{FINANCE.whatQuick(pct(k.quickPayPct))}</Fig>
          </p>
          {contract ? <p class="muted small">{FINANCE.whatFactor(fk.months)}</p> : null}
          {contract && figs && !f && perMonth > 0 ? <p class="muted small">{FINANCE.rowFactor4(fdFull(avg * r), fdFull(avg * r * perMonth))}</p> : null}
          <p class="small">{FINANCE.risk}</p>
          {contract && !broker ? <RateFold c={c} /> : null}
        </details>
      </Card>
    </div>
  );
}

/** Under a contract: the days left, what it has cost so far, what happens at its end, and the exceptions that apply. */
function UnderContract(): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const f = c.factoring!;
  const k = w.cfg.token.payment;
  const orders = useOrders();
  const months = k.factoring.contract.months;
  const start = f.until - months * w.cfg.time.daysPerMonth;
  const left = Math.max(0, f.until - today(w));
  const so = contractSoFar(w, c);
  const end: "factor" | "net" | "quick" = f.renew ? "factor" : (f.thenTerms ?? "net");
  const trucks = operatingTrucks(w, c.id);
  const paper = playerPaperWaiting(w, c);
  const seg = (terms: "factor" | "net" | "quick", label: string) => (
    <Btn act="set_pay_terms" sm key={terms} on={end === terms} help={`finance.end.${terms}` as const} onClick={() => void orders.go(`end-${terms}`, { type: "set_pay_terms", terms }, label)}>
      {orders.label(`end-${terms}`, label)}
    </Btn>
  );
  return (
    <>
      <ProgressBar share={(today(w) - start) / Math.max(1, f.until - start)} label={FINANCE.daysLeft(left)} />
      <p class="small">{FINANCE.daysLeft(left)}</p>
      {so ? <p class="small">{FINANCE.soFar(fdFull(so.feesFd), fdFull(so.invoicesFd))}</p> : null}
      <p class="label">{FINANCE.whenEnds}</p>
      <div class="row">
        {seg("factor", FINANCE.segRenew)}
        {seg("net", FINANCE.segNet(k.termsDays))}
        {seg("quick", FINANCE.segQuick)}
      </div>
      <p class="muted small">
        {end === "factor" ? FINANCE.underRenew(rate1(rateToday(w, c)), trucks) : end === "net" ? FINANCE.underNet(k.termsDays, shortDate(f.until)) : FINANCE.underQuick(shortDate(f.until))}
      </p>
      {orders.note("end-factor")}
      {orders.note("end-net")}
      {orders.note("end-quick")}
      {hasLeasedTrucks(w, c) ? <p class="muted small">{FINANCE.exLeased}</p> : null}
      {paper.n ? <p class="muted small">{FINANCE.exPlayers(k.termsDays, paper.n, fdFull(paper.fd))}</p> : null}
    </>
  );
}

/** "Your rate by fleet size", a fold, closed. */
function RateFold({ c }: { c: Company }): JSX.Element {
  const w = S.game!.w;
  return (
    <details class="fold">
      <summary {...help("finance.rates")}>{FINANCE.foldRates}</summary>
      {rateLadder(w, operatingTrucks(w, c.id)).map((x) => (
        <p key={x.n} class={cls("small", x.you && "good")}>
          {FINANCE.foldRow(x.n, rate1(x.rate))}
          {x.you ? ` · ${FINANCE.you}` : ""}
        </p>
      ))}
    </details>
  );
}

/** The credit bands, worst to best, with the score each starts at (engine credit.ts creditBand). */
const BANDS: [string, number][] = [["E", 0], ["D", 35], ["C", 50], ["B", 65], ["A", 80]];

/**
 * The one thing that would lift the score soonest, by the engine's own points (credit.ts creditScore): a claim coming off,
 * the coverage of what the company owes, the record of paying on time, else time itself.
 */
export function creditNextLine(w: World, c: Company): string {
  const k = w.cfg.token.credit;
  const d = today(w);
  const claim = c.claims.filter((x) => x.until > d).sort((a, b) => a.until - b.until)[0];
  const owed = w.receivables.filter((r) => r.payer === c.id).reduce((s, r) => s + r.amountFd, 0);
  const cash = w.ledger.balance(companyAccount(c.id));
  const reserve = w.cfg.cashReserve.enabled ? reserveHeldFd(w, c.id) : 0;
  const capital = k.coverageNetsReserve === true ? Math.max(0, cash + reserve) : Math.max(0, cash) + reserve;
  const coverShort = owed > 0 && (c.stakedFd + capital) / owed < k.coverageMin ? k.coverageMin * owed - c.stakedFd - capital : 0;
  const paid = c.credit.onTimeFd + c.credit.lateFd;
  const recordPts = paid > 0 ? Math.floor(k.recordPoints * (1 - c.credit.onTimeFd / paid)) : 0;
  const options: [number, string][] = [];
  if (claim) options.push([k.claimPoints, FINANCE.nextClaim(k.claimPoints, shortDate(claim.until))]);
  if (coverShort > 0) options.push([k.coveragePoints, FINANCE.nextCover(k.coveragePoints, fdFull(Math.ceil(coverShort)))]);
  if (recordPts >= 1) options.push([recordPts, FINANCE.nextRecord(recordPts)]);
  const best = options.sort((a, b) => b[0] - a[0])[0];
  return best ? best[1] : FINANCE.nextAge((k.agePoints / k.ageYears).toFixed(1).replace(/\.0$/, ""));
}

/** Card 3: the score as a gauge from E to A, where the company stands, what it opens and the one thing that moves it up next. */
function Credit(): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const score = Math.round(creditScore(w, c));
  const band = creditBand(score);
  const terms = purchaseTerms(w, c);
  const up = BANDS.find(([, at]) => at > score);
  const paid = c.credit.onTimeFd + c.credit.lateFd;
  const age = today(w) - c.authority.since;
  const claims = c.claims.filter((x) => x.until > today(w)).length;
  return (
    <div id="fin-credit">
      <Card title={FINANCE.creditTitle}>
        <div class="credhead">
          <p class="bigcash">{FINANCE.creditBig(score, band)}</p>
          <p class="muted small">{up ? FINANCE.creditToNext(up[1] - score, up[0]) : FINANCE.creditTop}</p>
        </div>
        <div class="credgauge" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={score} aria-label={FINANCE.creditScore(score, band)}>
          {BANDS.map(([b, at], i) => (
            <i key={b} class={cls(`cg${b}`, b === band && "on")} style={{ flexGrow: (BANDS[i + 1]?.[1] ?? 100) - at }}>
              {b}
            </i>
          ))}
          <b class="credpin" style={{ left: `${Math.max(0, Math.min(100, score))}%` }} />
        </div>
        <Kv
          rows={[
            [FINANCE.creditOpens, FINANCE.creditGets(pct(terms.downShare), `${(terms.weeklyRate * 100).toFixed(2)}%`, terms.maxLoans)],
            [FINANCE.creditNext, creditNextLine(w, c)],
          ]}
        />
        <details class="fold cockfold">
          <summary {...help("finance.creditMoves")}>{FINANCE.creditMoves}</summary>
          <p class="small">{FINANCE.creditScore(score, band)}</p>
          <Kv
            rows={[
              [FINANCE.creditOnTime, paid > 0 ? pct(c.credit.onTimeFd / paid) : "—"],
              [FINANCE.creditAge, FINANCE.creditAgeValue(age, w.cfg.token.credit.ageYears)],
              [FINANCE.creditClaims, String(claims)],
            ]}
          />
        </details>
      </Card>
    </div>
  );
}

/** A loan's first size, for its bar: the engine's own record of it. */
function loanOriginal(w: World, kind: "purchase" | "equipment", id: number): number | null {
  const l = kind === "purchase" ? w.purchaseLoans.find((x) => x.id === id) : w.finance.loans.find((x) => x.id === id);
  return l ? l.originalFd : null;
}

/**
 * Card 4: each loan as a card (how much is paid off, the next payment and its day, what a miss does, paying it off), the
 * loans in default, borrowing against a truck, and the leases in a fold.
 */
function Loans({ stateA, open, orders }: { stateA: boolean; open: (s: Sheet) => void; orders: Orders }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const ef = w.cfg.equipmentFinance;
  const cash = w.ledger.balance(companyAccount(c.id));
  // On the lessor's truck, the short card, unless a loan is already running (a first truck bought on a loan, on order).
  if (stateA && !loanRows(w, c).length && !defaultedLoans(w, c).length) {
    return (
      <div id="fin-loans">
        <Card title={FINANCE.loansTitle}>
          <p class="small">{FINANCE.stateADeposit(fdFull(leaseDeposit(w, c)))}</p>
        </Card>
      </div>
    );
  }
  const loans = loanRows(w, c);
  // The player round of 2026-11-24 (item 1): a loan in default stays listed, with when the lender takes its truck.
  const defaulted = defaultedLoans(w, c);
  const room = borrowable(w, myTrucks());
  const leases = myTrucks().filter((t) => t.lease !== "owned" && t.status !== "retired");
  const payDay = weekdayDate(nextWeeklyCheckDay(w));
  return (
    <div id="fin-loans">
      <Card title={FINANCE.loansTitle}>
        {loans.length ? (
          loans.map((l) => {
            const of = loanOriginal(w, l.kind, l.id) ?? l.owedFd;
            const kind = l.kind === "purchase" ? FINANCE.loanPurchase : FINANCE.loanEquipment;
            const paidLine = FINANCE.loanPaid(fdFull(of - l.owedFd), fdFull(of), l.weeksLeft);
            return (
              <div key={`${l.kind}-${l.id}`} id={loanRowId(l.kind, l.id)} class="stack">
                <div class={cls("loancard", l.missed > 0 && "missed")}>
                  <p class="loanhead">
                    <b>{FINANCE.loanHead(l.truckId === 0 ? null : truckNo(l.truckId), kind)}</b>
                    <span class="num">{FINANCE.loanOwed(fdFull(l.owedFd))}</span>
                  </p>
                  <ProgressBar share={of > 0 ? (of - l.owedFd) / of : 0} label={paidLine} />
                  <p class="muted small">{paidLine}</p>
                  <p class="small">{FINANCE.loanNext(fdFull(l.weeklyFd), payDay)}</p>
                  {l.missed ? (
                    <p class="bad small">{l.kind === "purchase" && cureBinds(w, c) ? PENDING.financeMissedCure(l.missed, ef.purchase.missedToDefault) : FINANCE.missed(l.missed, l.kind === "purchase" ? ef.purchase.missedToDefault : ef.missedPaymentsToRepossess)}</p>
                  ) : (
                    <p class="muted small">{`${FINANCE.borrowRepo(l.kind === "purchase" ? ef.purchase.missedToDefault : ef.missedPaymentsToRepossess)}.`}</p>
                  )}
                  {/* The engine pays off an equipment loan early (repay_loan); a purchase loan runs its term. */}
                  {l.kind === "equipment" ? (
                    <div class="row">
                      <Btn act="repay_loan" disabled={cash < l.owedFd} help="finance.repay" shut={FINANCE.youHave(fdFull(cash))} onClick={() => void orders.go(`repay-${l.id}`, { type: "repay_loan", loanId: l.id }, FINANCE.payOff(fdFull(l.owedFd)))}>
                        {orders.label(`repay-${l.id}`, FINANCE.payOff(fdFull(l.owedFd)))}
                      </Btn>
                      {cash < l.owedFd ? <span class="muted small">{FINANCE.youHave(fdFull(cash))}</span> : null}
                    </div>
                  ) : null}
                  {orders.note(`repay-${l.id}`)}
                  {/* Page batch P31, item A: a loan just restored is in this list again: the answer to its button. */}
                  {l.kind === "purchase" ? orders.note(`cure-${l.id}`) : null}
                  {/* Page batch P32, item A: a purchase loan paid off early (equipmentFinance.lenderHoldsTruck). */}
                  {l.kind === "purchase" ? <PayOffRow loanId={l.id} orders={orders} /> : null}
                </div>
              </div>
            );
          })
        ) : defaulted.length ? null : (
          <p class="muted small">{FINANCE.noLoans}</p>
        )}
        {/* Page batch P32, item A: a loan just paid off has left the list: the answer to its button stands here. */}
        {w.purchaseLoans.filter((l) => l.borrowerId === c.id && l.status === "repaid").map((l) => (
          <Fragment key={`paidoff-${l.id}`}>{orders.note(`payoff-${l.id}`)}</Fragment>
        ))}
        {defaulted.map((l, i) => {
          // Page batch P31, item A: inside the week to restore it, the figures, the cash held and the button that pays it.
          const cure = l.kind === "purchase" ? loanCure(w, l.id) : null;
          return (
            <div key={`default-${l.kind}-${l.id}`} id={i === 0 ? "fin-default" : undefined} class="stack loancard missed">
              <p class="bad small" id={loanRowId(l.kind, l.id)}>{PENDING.loanDefaulted(l.truckId ? truckNo(l.truckId) : null, l.kind === "purchase" ? FINANCE.loanPurchase : FINANCE.loanEquipment, fdFull(l.owedFd), cure !== null)}</p>
              {cure ? <CureRow cure={cure} orders={orders} /> : <p class="small">{loanTakeLine(w, l, truckNo)}</p>}
            </div>
          );
        })}
        {myTrucks()
          .filter((t) => t.lease === "owned" && t.status !== "retired" && activeLoanOn(w, t.id))
          .map((t) => (
            <p class="muted small" key={`pledged-${t.id}`}>
              {FINANCE.borrowNone(truckNo(t.id))}
            </p>
          ))}
        {room.map(({ t, cap }) => (
          <div class="row" key={t.id}>
            <span class="small">{FINANCE.borrowRow(truckNo(t.id), fdFull(cap), pct(ef.weeklyRate), ef.termWeeks)}</span>
            <Btn sm help="finance.borrow" act="borrow" onClick={() => open({ kind: "borrow", truckId: t.id, fd: cap })}>
              {FINANCE.borrow}
            </Btn>
          </div>
        ))}
        <details class="fold cockfold">
          <summary {...help("finance.leases")}>{FINANCE.leasesFold(leases.length)}</summary>
          {leases.length ? (
            leases.map((t) => (
              <p key={t.id} class="small">
                {FINANCE.leaseRow(truckNo(t.id), pct(w.cfg.costs.npcLeaseShareOfGross), fdFull(leaseMinFor(w, t)), fdFull(t.depositFd ?? 0))}
              </p>
            ))
          ) : (
            <p class="muted small">{FINANCE.noLeases}</p>
          )}
          <p class="muted small">{FINANCE.leasesAt}</p>
        </details>
      </Card>
    </div>
  );
}

/** The cash chart's drawing box: the picture scales to the card's width. */
const AHEAD_W = 340;
const AHEAD_H = 140;
const AHEAD_PAD = 7;

/**
 * Cash ahead: the next 30 days as one picture, drawn from the net-30 warning's own walk (figures.ts cashPath), so the
 * picture and Money's sentence never disagree. Today at the left, the line of cash, each invoice a step up (green), each
 * dated bill a step down (amber), the road's daily costs the slope between; zero as its own line, under it red; the lowest
 * point ringed, with its day and sum above. A tap or a drag on the chart picks a day and says what lands and goes out.
 */
function CashAhead(): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const [pick, setPick] = useState<number | null>(null);
  const path = cashPath(w, c);
  const dip = cashDipAhead(w, c);
  const t0 = today(w);
  const n = path.days.length;
  const ends = [path.startFd, ...path.days.map((d) => d.endFd)];
  let lowI = 0;
  ends.forEach((v, i) => {
    if (v < ends[lowI]!) lowI = i;
  });
  const lowFd = ends[lowI]!;
  // The scale holds every point the line reaches: each day's ins land before its outs go.
  let peak = Math.max(0, path.startFd);
  let prev = path.startFd;
  for (const d of path.days) {
    const ins = d.flows.filter((f) => f.fd > 0 && f.kind !== "delivered").reduce((s, f) => s + f.fd, 0);
    const run = d.flows.filter((f) => f.kind === "running" || f.kind === "delivered").reduce((s, f) => s + f.fd, 0);
    peak = Math.max(peak, prev, prev + run, prev + run + ins);
    prev = d.endFd;
  }
  const floor = Math.min(0, lowFd);
  const pad = Math.max(1, peak - floor) * 0.08;
  const hi = peak + pad;
  const lo = floor - (floor < 0 ? pad : 0);
  const top = 6;
  const x = (i: number) => AHEAD_PAD + (i / Math.max(1, n)) * (AHEAD_W - 2 * AHEAD_PAD);
  const y = (v: number) => top + ((hi - v) / Math.max(1, hi - lo)) * (AHEAD_H - top - 4);
  const y0 = y(0);
  const f1 = (v: number) => v.toFixed(1);
  // The line: the road's cost as a slope through each day, then the day's ins as a step up and its outs as a step down.
  let line = `M${AHEAD_PAD},${f1(y(path.startFd))}`;
  const ups: string[] = [];
  const downs: string[] = [];
  prev = path.startFd;
  path.days.forEach((d, k) => {
    const i = k + 1;
    // The road's costs and the pay that lands on delivery are the slope; the dated ins and outs its steps.
    const run = d.flows.filter((f) => f.kind === "running" || f.kind === "delivered").reduce((s, f) => s + f.fd, 0);
    const ins = d.flows.filter((f) => f.fd > 0 && f.kind !== "delivered").reduce((s, f) => s + f.fd, 0);
    const a = prev + run;
    const b = a + ins;
    line += ` L${f1(x(i))},${f1(y(a))} V${f1(y(b))} V${f1(y(d.endFd))}`;
    if (ins > 0.5) ups.push(`M${f1(x(i))},${f1(y(a))} V${f1(y(b))}`);
    if (b - d.endFd > 0.5) downs.push(`M${f1(x(i))},${f1(y(b))} V${f1(y(d.endFd))}`);
    prev = d.endFd;
  });
  const area = `${line} V${f1(y0)} H${AHEAD_PAD} Z`;
  const sel = pick ?? lowI;
  const selDay = sel === 0 ? null : path.days[sel - 1]!;
  const pickAt = (ev: PointerEvent) => {
    const r = (ev.currentTarget as SVGElement).getBoundingClientRect();
    const at = ((ev.clientX - r.left) / Math.max(1, r.width)) * AHEAD_W;
    setPick(Math.max(0, Math.min(n, Math.round(((at - AHEAD_PAD) / (AHEAD_W - 2 * AHEAD_PAD)) * n))));
  };
  const key = (ev: KeyboardEvent) => {
    if (ev.key !== "ArrowLeft" && ev.key !== "ArrowRight") return;
    ev.preventDefault();
    setPick(Math.max(0, Math.min(n, sel + (ev.key === "ArrowRight" ? 1 : -1))));
  };
  // The picked day's flows, the largest first.
  const rows = (selDay?.flows ?? []).slice().sort((a, b) => Math.abs(b.fd) - Math.abs(a.fd));
  const label = (f: CashFlow) => {
    const lane = f.kind === "invoice" && f.id !== undefined ? S.invoiceLanes.get(f.id) : undefined;
    return lane ? `${FINANCE.flow.invoice} · ${lane}` : FINANCE.flow[f.kind]!;
  };
  const assume = path.broker ? FINANCE.aheadAssumeBroker : path.deliveredFd >= 0.5 ? FINANCE.aheadAssumePaid(fdFull(path.runningFd), fdFull(path.deliveredFd)) : path.runningFd >= 0.5 ? FINANCE.aheadAssume(fdFull(path.runningFd)) : FINANCE.aheadAssumeBills;
  const checks = path.days.filter((d) => d.flows.some((f) => f.kind === "check" || f.kind === "loans")).map((d) => d.day - t0);
  const when = (i: number) => (i === 0 ? FINANCE.aheadToday : weekdayDate(t0 + i));
  return (
    <div id="fin-ahead">
      <Card class="aheadcard">
        <header class="aheadhead">
          <div>
            <p class="label">{FINANCE.aheadLow(n)}</p>
            <p class={cls("bigcash", lowFd < 0 && "bad")}>{fdFull(lowFd)} FD</p>
          </div>
          <div class="aheadwhen">
            <p class="small">{when(lowI)}</p>
            <p class="muted small">{FINANCE.aheadNow(fdFull(path.startFd))}</p>
          </div>
        </header>
        <svg
          class="aheadchart"
          viewBox={`0 0 ${AHEAD_W} ${AHEAD_H}`}
          role="img"
          tabIndex={0}
          aria-label={FINANCE.aheadChart(fdFull(lowFd), when(lowI))}
          onPointerDown={(ev) => {
            (ev.currentTarget as SVGElement).setPointerCapture?.(ev.pointerId);
            pickAt(ev);
          }}
          onPointerMove={(ev) => (ev.buttons ? pickAt(ev) : undefined)}
          onKeyDown={key}
        >
          <defs>
            <clipPath id="ahead-over">
              <rect x="0" y="0" width={AHEAD_W} height={Math.max(0, y0)} />
            </clipPath>
            <clipPath id="ahead-under">
              <rect x="0" y={y0} width={AHEAD_W} height={Math.max(0, AHEAD_H - y0)} />
            </clipPath>
          </defs>
          {checks.map((i) => (
            <line key={i} class="aheadweek" x1={x(i)} x2={x(i)} y1={top} y2={AHEAD_H} />
          ))}
          <path class="aheadfill" d={area} clip-path="url(#ahead-over)" />
          <path class="aheadfill under" d={area} clip-path="url(#ahead-under)" />
          <line class="aheadzero" x1="0" x2={AHEAD_W} y1={y0} y2={y0} />
          <text class="aheadzerolabel" x={AHEAD_W - 4} y={y0 - 3} text-anchor="end">
            0
          </text>
          <line class="aheadsel" x1={x(sel)} x2={x(sel)} y1={top} y2={AHEAD_H} />
          <path class="aheadline" d={line} pathLength={1} />
          <path class="aheadline under" d={line} clip-path="url(#ahead-under)" />
          {ups.length ? <path class="aheadup" d={ups.join(" ")} /> : null}
          {downs.length ? <path class="aheaddown" d={downs.join(" ")} /> : null}
          <circle class={cls("aheadlow", lowFd < 0 && "under")} cx={x(lowI)} cy={y(lowFd)} r="5" />
          <circle class="aheaddot" cx={x(sel)} cy={y(ends[sel]!)} r="3" />
        </svg>
        <p class="aheadaxis muted small">
          <span>{FINANCE.aheadToday}</span>
          <span>{shortDate(t0 + Math.round(n / 2))}</span>
          <span>{shortDate(t0 + n)}</span>
        </p>
        <div class="aheadday" aria-live="polite">
          <p class="row">
            <b>{when(sel)}</b>
            <span class="grow" />
            <span class={cls("num", ends[sel]! < 0 && "bad")}>{FINANCE.aheadEnds(fdFull(ends[sel]!))}</span>
          </p>
          {selDay && rows.some((f) => f.kind !== "running" && f.kind !== "delivered") ? (
            <ul class="aheadflows">
              {rows.map((f, i) => (
                <li key={i} class={f.kind === "running" || f.kind === "delivered" ? "muted" : f.fd > 0 ? "good" : "warn"}>
                  <span class="num">{`${f.fd > 0 ? "+" : ""}${fdFull(f.fd)}`}</span> {label(f)}
                </li>
              ))}
            </ul>
          ) : selDay ? (
            <p class="muted small">{FINANCE.aheadQuiet}</p>
          ) : null}
        </div>
        {dip ? <p class="small warn net30">{PENDING.net30Warn(dateLabel(dip.day), fdFull(dip.lowFd), dateLabel(dip.landsDay))}</p> : null}
        <p class="muted small">{assume}</p>
      </Card>
    </div>
  );
}

/**
 * What can be done about it, as buttons with today's figures: cash invoices now (the way out's own choice under the
 * wind-up line, cashout.ts cashPlan, cashed at once; else every open invoice, opened in its fold to cash one by one), the
 * bank's loan on the truck that carries the most, and a withdrawal from the Reserve.
 */
function CashMoves({ stateA, open }: { stateA: boolean; open: (s: Sheet) => void }): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const ef = w.cfg.equipmentFinance;
  const plan = cashPlan(w, c);
  const inv = !stateA && cashNowOn(w) ? invoices(w, c) : [];
  let lands = 0;
  let fee = 0;
  let can = 0;
  for (const i of inv) {
    const r = w.receivables.find((x) => x.id === i.id);
    const rate = r ? cashNowRate(w, c, r) : null;
    if (typeof rate !== "number") continue;
    can++;
    lands += i.amountFd * (1 - rate);
    fee += i.amountFd * rate;
  }
  const best = borrowable(w, myTrucks()).sort((a, b) => b.cap - a.cap)[0];
  const rv = reserveCard(w, c);
  const move = (key: string, head: string, sub: string, go: () => void) => (
    <button type="button" key={key} class={cls("finmove", key === "cure" && "danger")} {...help(`finance.move.${key}` as HelpKey)} onClick={go}>
      <b>{head}</b>
      <span class="muted small">{sub}</span>
    </button>
  );
  // A truck loan in default inside its week comes first: the sum that keeps the truck, by when; the button opens its row.
  const cure = loanCures(w, c)[0];
  const cv = cure ? cureWords(w, cure, truckNo) : null;
  const items = [
    cure && cv ? move("cure", PENDING.cureButton(cv.due, cv.truck), FINANCE.moveCureSub(cv.day), () => openFinanceAt("fin-default")) : null,
    plan ? (
      <div class="finmove plan" key="plan">
        <CashSeveral c={c} ids={plan.invoiceIds} />
        <span class="muted small">{FINANCE.moveCashFees(fdFull(plan.feeFd))}</span>
      </div>
    ) : can ? (
      move("cash", FINANCE.moveCash(can, fdFull(lands)), FINANCE.moveCashSub(fdFull(fee)), () => openFinanceAt("fin-invoices"))
    ) : null,
    best ? move("borrow", FINANCE.moveBorrow(fdFull(best.cap), truckNo(best.t.id)), FINANCE.moveBorrowSub(fdFull(equipmentWeekly(w, best.cap)), ef.termWeeks), () => open({ kind: "borrow", truckId: best.t.id, fd: best.cap })) : null,
    rv && rv.balance >= 0.5 ? move("reserve", FINANCE.moveReserve(fdFull(rv.balance)), FINANCE.moveReserveSub(weekday(today(w) + w.cfg.cashReserve.settleDays)), () => openReserveSheet("withdraw")) : null,
  ].filter(Boolean);
  if (stateA && !items.length) return null;
  return (
    <div id="fin-act">
      <Card title={FINANCE.movesTitle}>{items.length ? <div class="finmoves">{items}</div> : <p class="muted small">{FINANCE.moveNone}</p>}</Card>
    </div>
  );
}

/**
 * Page batch P31, item A: a purchase loan in default inside its week (ruleslines.ts loanCure): what the missed payments
 * left unpaid, the late fee, the sum, the day, the cash held and what happens otherwise; the button pays the sum (cure_loan)
 * after the second tap the page asks before an order that spends cash (ui/SitsUI.tsx TwoTap, cureTap below). With too
 * little cash it is shut, and the line says how much more is needed.
 */
function CureRow({ cure, orders }: { cure: LoanCure; orders: Orders }): JSX.Element {
  const w = S.game!.w;
  const v = cureWords(w, cure, truckNo);
  const key = `cure-${cure.loanId}`;
  return (
    <>
      <p class="small">
        {PENDING.cureCard(v.truck, v.owed, v.fee, v.due, v.day, v.cash)}
        {v.more ? ` ${PENDING.cureShort(v.more)}` : ""}
      </p>
      <p class="small">{v.otherwise}</p>
      <div class="row">
        <TwoTap t={{ id: cure.truckId }} x={cureTap(cure, v)} go={() => void orders.go(key, { type: "cure_loan", loanId: cure.loanId }, PENDING.cureDone(v.truck), { done: PENDING.cureDone(v.truck) })}>
          {(tap) => (
            <Btn act="cure_loan" primary disabled={v.more !== null} help="finance.cure" shut={v.more ? PENDING.cureShort(v.more) : null} onClick={tap}>
              {orders.label(key, PENDING.cureButton(v.due, v.truck))}
            </Btn>
          )}
        </TwoTap>
      </div>
      {orders.note(key)}
    </>
  );
}

/**
 * Page batch P32, item A: an active purchase loan on a delivered truck, paid off early (loanholdui.ts payOffOf; the engine's
 * payOffCost and payOffLoan): the sum, the stake back and what it frees; the button carries the sum and takes the second
 * tap the page asks before an order that spends cash. With too little cash it is shut, and the line says how much more is
 * needed. Nothing where the engine takes no such order.
 */
function PayOffRow({ loanId, orders }: { loanId: number; orders: Orders }): JSX.Element | null {
  const w = S.game!.w;
  const x = payOffOf(w, loanId);
  if (!x) return null;
  const v = payOffWords(x);
  const truck = truckNo(x.truckId);
  const key = `payoff-${loanId}`;
  // The button and how much more it needs stand on the loan's card; what paying off does, in a fold under it.
  return (
    <>
      <div class="row">
        <TwoTap t={{ id: x.truckId }} x={payOffTap(x, v, truck)} go={() => void orders.go(key, { type: "pay_off_loan", loanId }, PENDING.payOffDone(truck, x.frees), { done: PENDING.payOffDone(truck, x.frees), refuse: payOffRefusal })}>
          {(tap) => (
            <Btn act="pay_off_loan" disabled={v.more !== null} help="finance.payOff" shut={v.more ? PENDING.cureShort(v.more) : null} onClick={tap}>
              {orders.label(key, FINANCE.payOff(v.sum))}
            </Btn>
          )}
        </TwoTap>
        {v.more ? <span class="muted small">{PENDING.cureShort(v.more)}</span> : null}
      </div>
      {orders.note(key)}
      <details class="fold cockfold">
        <summary {...help("finance.payOffFold")}>{FINANCE.payOffFold}</summary>
        <p class="small">{PENDING.payOffLine(v.sum, v.stake, truck, x.frees)}</p>
      </details>
    </>
  );
}

/** The second tap's question before paying a loan off (pay_off_loan): the sum from cash, the stake back. It stands while the sum does and cash covers it. */
export function payOffTap(x: PayOff, v: { sum: string; stake: string | null; more: string | null }, truck: number): TapAsk {
  return { key: `payoff:${x.loanId}`, sig: [x.loanId, v.sum, v.stake ?? "", v.more ?? ""].join("|"), ask: PENDING.payOffAsk(v.sum, truck, v.stake), go: PENDING.cureGo(v.sum) };
}

/** The second tap's question before paying (cure_loan): the sum from cash, the loan going on, the late mark. It stands while the sum does and cash covers it. */
export function cureTap(cure: LoanCure, v: { due: string; truck: string; more: string | null }): TapAsk {
  return { key: `cure:${cure.loanId}`, sig: [cure.loanId, v.due, v.more ?? "", cure.byDay].join("|"), ask: PENDING.cureAsk(v.due, v.truck), go: PENDING.cureGo(v.due) };
}

/**
 * Finance, scrolled to one of its cards ("fin-ahead", "fin-act", "fin-paid", "fin-invoices", "fin-credit", "fin-loans",
 * "fin-stake"): Money's links; to a loan's own row (loanholdui.ts loanAnchor): the Yard's; or to a loan in default
 * ("fin-default", its card where none is left): What now?'s, the return card's and Needs you's.
 */
export function openFinanceAt(id: string): void {
  if (isPhone() && S.sheet === "strip") S.sheet = "half";
  setTab("finance");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.getElementById(id) ?? document.getElementById("fin-loans");
      // A target inside a closed fold opens it, and every fold round it, before it is brought into view.
      for (let d = el?.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
      el?.scrollIntoView({ block: "start" });
    }),
  );
}

/**
 * Card 4: staking. The stake tiers are the live rule, so their rows come first; they go with the lever when the lock
 * discounts switch on (token.staking.lockDiscounts), and the Later line under them says what comes then.
 */
function Staking({ open, orders }: { open: (s: Sheet) => void; orders: Orders }): JSX.Element | null {
  const w = S.game!.w;
  const c = me();
  const k = w.cfg.token.staking;
  if (!k.enabled) return null;
  const cap = truckCap(w, c);
  const running = operatingTrucks(w, c.id);
  const next = nextTruckTier(w, c);
  // The yard's own cap (figures.ts fleetCaps), which a stake can't lift.
  const caps = fleetCaps(w, c);
  const yard = [caps.binding, ...caps.others].find((r) => r.kind === "yard")?.n ?? Infinity;
  const cash = w.ledger.balance(companyAccount(c.id));
  const field = () => Number((document.getElementById("stake-fd") as HTMLInputElement | null)?.value) || 0;
  const quiet = running < cap - 1 && c.stakedFd < 1;
  // Far from the cap with nothing staked, the card is one fold: its line and the Later line inside.
  if (quiet)
    return (
      <div id="fin-stake">
        <Card>
          <details class="fold cockfold">
            <summary {...help("finance.stakeQuiet")}>{FINANCE.stakeQuiet(cap, running)}</summary>
            <p class="small">{next ? (yard < next.trucks ? FINANCE.stakeBelowYard(cap, fdFull(next.stake), yard) : FINANCE.stakeBelow(cap, fdFull(next.stake), next.trucks)) : FINANCE.stakeMay(cap, running)}</p>
            <p class="small">
              <span class="chip muted">{FINANCE.later}</span> {FINANCE.laterLine}
            </p>
          </details>
        </Card>
      </div>
    );
  return (
    <div id="fin-stake">
      <Card title={FINANCE.stakeTitle}>
        {quiet ? (
          <p class="small">{next ? (yard < next.trucks ? FINANCE.stakeBelowYard(cap, fdFull(next.stake), yard) : FINANCE.stakeBelow(cap, fdFull(next.stake), next.trucks)) : FINANCE.stakeMay(cap, running)}</p>
        ) : (
          <>
            {/* R19: what's staked, its discount, its term, and what it allows (the caps line), so it moves when money does. */}
            <Kv
              rows={[
                ["", STAKE.total(fdFull(c.stakedFd))],
                ["", STAKE.discount(pct(stakeDiscount(w, c)))],
                ["", STAKE.termFree(k.exitDays)],
                ...(next ? ([["", FINANCE.stakeTo(next.trucks, fdFull(next.stake))]] as [string, string][]) : []),
              ]}
            />
            <CapsLine />
            <div class="row">
              <input type="number" id="stake-fd" min="1" step="100" defaultValue="1000" aria-label={FINANCE.stakeField} {...help("finance.stakeFd")} />
              {/* The player round of 2026-11-24 (item 8): a stake asks first, with what it opens and how it comes back. */}
              <Btn primary disabled={cash < 1} help="finance.stake" shut={SHUT.cash} act="stake_fd" onClick={() => open({ kind: "stake", fd: Math.min(field(), Math.max(0, cash)) })}>
                {orders.label("stake", FINANCE.stake)}
              </Btn>
              <Btn act="unstake_fd" disabled={c.stakedFd < 1} help="finance.unstake" shut={SHUT.noStake} onClick={() => void orders.go("unstake", { type: "unstake_fd", fd: field(), instant: false }, FINANCE.unstake(k.exitDays), { done: ANSWER.unstakeDone(fdFull(Math.min(c.stakedFd, field())), shortDate(today(w) + k.exitDays)), refuse: unstakeRefusal })}>
                {orders.label("unstake", FINANCE.unstake(k.exitDays))}
              </Btn>
              <Btn danger disabled={c.stakedFd < 1} help="finance.unstakeNow" shut={SHUT.noStake} act="unstake_fd" onClick={() => open({ kind: "unstake", fd: Math.min(c.stakedFd, field()) })}>
                {FINANCE.unstakeNow(pct(1 - k.instantHaircut))}
              </Btn>
            </div>
            {orders.note("stake")}
            {orders.note("unstake")}
            {orders.note("unstake-now")}
          </>
        )}
        <p class="small">
          <span class="chip muted">{FINANCE.later}</span> {FINANCE.laterLine}
        </p>
      </Card>
    </div>
  );
}

/** The confirm sheets: signing a factoring contract, borrowing against a truck, unstaking at once. */
function ConfirmSheet({ sheet, close, orders }: { sheet: NonNullable<Sheet>; close: () => void; orders: Orders }): JSX.Element {
  const w = S.game!.w;
  const c = me();
  const k = w.cfg.token.payment;
  const done = async (key: string, a: Action, ok: string, answer?: Answer) => {
    if (await orders.go(key, a, ok, answer)) close();
  };
  const actions = (key: string, primary: string, a: Action, danger = false, answer?: Answer, go: HelpKey = "finance.sign") => (
    <>
      <div class="row">
        <Btn primary={!danger} danger={danger} help={go} act={a.type} onClick={() => void done(key, a, primary, answer)}>
          {orders.label(key, primary)}
        </Btn>
        <Btn ghost help={sheet.kind === "unstake" ? "finance.keepIt" : "finance.notNow"} onClick={close}>
          {sheet.kind === "unstake" ? FINANCE.keepIt : FINANCE.notNow}
        </Btn>
      </div>
      {orders.note(key)}
    </>
  );
  if (sheet.kind === "factor") {
    const months = k.factoring.contract.months;
    const r = rateToday(w, c);
    const end = today(w) + months * w.cfg.time.daysPerMonth;
    const { avg } = loadsSeen(w);
    return (
      <Card>
        <SheetHead title={FINANCE.sheetTitle} close={close} />
        <Kv
          rows={[
            [FINANCE.sheetRate, <Fig k="finance.factoringRate" label={FINANCE.sheetRate}>{FINANCE.sheetRateValue(rate1(r), shortDate(end))}</Fig>],
            [FINANCE.sheetSetBy, FINANCE.sheetSetByValue(operatingTrucks(w, c.id))],
            [FINANCE.sheetCovers, FINANCE.sheetCoversValue],
            [FINANCE.sheetRuns, FINANCE.sheetRunsValue(shortDate(today(w)), shortDate(end), months)],
            [FINANCE.sheetLeaving, FINANCE.sheetLeavingValue],
            [FINANCE.sheetQuick, FINANCE.sheetQuickValue],
            ...(avg !== null ? ([[FINANCE.sheetAvg, `${fdFull(avg * r)} FD`]] as [string, string][]) : []),
          ]}
        />
        {actions("sign", FINANCE.sheetSign(months), { type: "set_pay_terms", terms: "factor" }, false, undefined, "finance.sign")}
      </Card>
    );
  }
  if (sheet.kind === "borrow") {
    const ef = w.cfg.equipmentFinance;
    return (
      <Card>
        <SheetHead title={FINANCE.borrowTitle(truckNo(sheet.truckId))} close={close} />
        <Kv
          rows={[
            [FINANCE.borrowGet, `${fdFull(sheet.fd)} FD`],
            [FINANCE.borrowWeekly, FINANCE.borrowWeeklyValue(fdFull(equipmentWeekly(w, sheet.fd)), ef.termWeeks)],
          ]}
        />
        {/* The director's ruling 22: Julia, under the weekly payment, while the market is young. */}
        {youngRatesLine(w) ? <p class="small">{youngRatesLine(w)}</p> : null}
        <p class="warn small">{FINANCE.borrowRepo(ef.missedPaymentsToRepossess)}</p>
        {actions("borrow", FINANCE.borrowGo(fdFull(sheet.fd)), { type: "borrow", truckId: sheet.truckId, amountFd: sheet.fd }, false, undefined, "finance.borrowGo")}
      </Card>
    );
  }
  if (sheet.kind === "stake") {
    const out = stakeOutcome(w, c, sheet.fd);
    return (
      <Card>
        <SheetHead title={PENDING.stakeSheetTitle} close={close} />
        <p class="small">{PENDING.stakeSheetAmount(fdFull(sheet.fd), fdFull(c.stakedFd + sheet.fd))}</p>
        {out.lines.map((x) => (
          <p class="small" key={x}>
            {x}
          </p>
        ))}
        {actions("stake", PENDING.stakeGo(fdFull(sheet.fd)), { type: "stake_fd", fd: sheet.fd }, false, undefined, "finance.stakeGo")}
      </Card>
    );
  }
  const haircut = w.cfg.token.staking.instantHaircut;
  return (
    <Card>
      <SheetHead title={FINANCE.unstakeTitle} close={close} />
      <Kv
        rows={[
          [FINANCE.unstakeBack, `${fdFull(sheet.fd * (1 - haircut))} FD`],
          [FINANCE.unstakeBurned, `${fdFull(sheet.fd * haircut)} FD`],
        ]}
      />
      {actions("unstake-now", FINANCE.unstakeGo, { type: "unstake_fd", fd: sheet.fd, instant: true }, true, { done: ANSWER.unstakeNowDone(fdFull(sheet.fd * (1 - haircut)), fdFull(sheet.fd * haircut)), refuse: unstakeRefusal }, "finance.unstakeGo")}
    </Card>
  );
}

/** Julia's word on each sheet (help/screens.ts), the "?" on Finance's head while one is open. */
const SHEET_NOTE = { factor: "finance.factor", borrow: "finance.borrow", stake: "finance.stake", unstake: "finance.unstake" } as const satisfies Record<NonNullable<Sheet>["kind"], ScreenKey>;

/** A sheet's head: its Close at the top left (Esc does the same; ui/Back.tsx), then its title. */
function SheetHead({ title, close }: { title: string; close: () => void }): JSX.Element {
  return (
    <header class="card-head backhead">
      <BackButton kind="close" onBack={close} />
      <h3>{title}</h3>
    </header>
  );
}

/** Money's two link rows into Finance (specs/finance.md): how the company is paid, and its loans. */
export function FinanceLinks(): JSX.Element | null {
  useData();
  const w = S.game!.w;
  const c = me();
  const k = w.cfg.token.payment;
  const f = c.factoring;
  // The same state the Getting paid card shows: on the lessor's truck, the lessor pays on delivery.
  const leasedOnly = c.role !== "broker" && !ownsATruck(w, c) && k.lessorPaysOnDelivery;
  const state = leasedOnly ? FINANCE.stateLessor : f && contractOn(w) ? FINANCE.stateContract(shortDate(f.until)) : c.payTerms === "quick" ? FINANCE.stateQuick : FINANCE.stateNet(k.termsDays);
  const loans = loanRows(w, c);
  const owed = loans.reduce((s, l) => s + l.owedFd, 0);
  const weekly = loans.reduce((s, l) => s + l.weeklyFd, 0);
  const onOrder = loans.filter((l) => l.kind === "purchase" && l.truckId === 0).length;
  const defaulted = defaultedLoans(w, c).length;
  const go = openFinanceAt;
  return (
    <nav class="morelist" aria-label={FINANCE.title}>
      {k.enabled ? (
        <button type="button" class="morerow" {...help("finance.link.paid")} onClick={() => go("fin-paid")}>
          <span>{FINANCE.linkPaid(state)}</span>
        </button>
      ) : null}
      <button type="button" class="morerow" {...help("finance.link.loans")} onClick={() => go("fin-loans")}>
        {/* R7: a purchase loan on a truck still on order says so (diary 2: "loans owed" for trucks not yet delivered). */}
        <span>{defaulted ? PENDING.linkLoansDefaulted(defaulted) : !loans.length ? FINANCE.linkNoLoans : onOrder ? FINANCE.linkLoansOnOrder(fdFull(owed), onOrder, fdFull(weekly)) : FINANCE.linkLoans(fdFull(owed), fdFull(weekly))}</span>
      </button>
    </nav>
  );
}

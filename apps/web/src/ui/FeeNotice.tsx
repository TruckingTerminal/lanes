import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { Action, Company, World } from "@lanes/engine";
import { FEES } from "../copy-fees.js";
import { cls, hhmm, pct, weekdayDate } from "../format.js";
import { backPay, backWait, backWith, brokerageAt, fdc, feeIsShut, feeShutWords, feeView, leaseDepositOn, leftWords, moneySources, noticeState, ownsPlaces, PAY, payWays, cantPay, selfPayDay, setFeeRefusedHook, stakingOn, usdc, prepayPrice, windingHolds, type BrokerageAt, type FeeView, type NoticeState, type Source, type SourceKey } from "../feeview.js";
import type { HelpKey } from "../helplines.js";
import { bumpData, isPhone, onWorldReset, order, pushKeyed, S, setTab, toast, useData, type Session } from "../state.js";
import type { Tab } from "../tabs.js";
import { BackButton } from "./Back.js";
import { Btn } from "./bits.js";
import { setFeeShutHook } from "./feeshut.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { openReserveSheet } from "./ReserveCard.js";
import { openFinanceAt } from "./panels/Finance.js";

/**
 * The fees on every screen (copy-fees.ts, feeview.ts): the notice, a band under the top bar that pushes the screen down;
 * the sheet that says a stop or a closing once, with Pay now; the feed's one line for each change of state; the mark in
 * the browser tab's title while a fee is due soon or the company is stopped; and the way into the Fees page (Fees.tsx).
 * With the fees off nothing here draws or writes anything.
 */

// --- The Fees page's route: an inner page of Money (Rack.tsx PANELS.money) ---------------------------------------------

let feesFrom: Tab | null = null;
/** Whether Money shows the Fees page now. */
export const feesPageOpen = (): boolean => feesFrom !== null && S.tab === "money";
/** Whether the fees show at all for the company in view: never with the fees off, nor for a company that pays none. */
export function feesShown(): boolean {
  const g = S.game;
  const c = feeCompany();
  return !!g && !!c && noticeState(g.w, c) !== "none";
}
/** The tab the Fees page was opened from (its Back goes there). */
export const feesOpenedFrom = (): Tab => feesFrom ?? "money";

/** A part of the Fees page a door opens it at: its section's id is `fee-<part>`. */
export type FeePart = "bill" | "money" | "ahead" | "file" | "back";
/** The part that matters in each state: the money to raise when stopped, the way back when closed, paying ahead when one is near. */
export const partFor = (s: NoticeState): FeePart | undefined => (s === "stopped" ? "money" : s === "closed" ? "back" : s === "coming" || s === "dueSoon" ? "ahead" : undefined);

/** Brings a part of the page into view once it is drawn, opening any fold round it; `focus` its first button. */
function toPart(id: string | null, focus = false): void {
  if (typeof requestAnimationFrame !== "function" || typeof document === "undefined") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = id ? document.getElementById(id) : null;
      if (!el) {
        document.querySelector(".panelbox")?.scrollTo?.(0, 0);
        return;
      }
      for (let d = el.closest("details"); d; d = d.parentElement?.closest("details") ?? null) (d as HTMLDetailsElement).open = true;
      el.scrollIntoView?.({ block: "start" });
      if (focus) el.querySelector<HTMLElement>("button:not([disabled])")?.focus({ preventScroll: true });
    }),
  );
}

/** Opens the Fees page from the screen in view, at `part` when given (else at its top); its Back returns there. */
export function openFees(part?: FeePart, focus = false): void {
  if (!feesPageOpen()) feesFrom = S.tab === "money" ? "money" : S.tab;
  if (isPhoneNow() && S.sheet === "strip") S.sheet = "half";
  setTab("money");
  bumpData();
  toPart(part ? `fee-${part}` : null, focus);
}
const isPhoneNow = (): boolean => typeof window !== "undefined" && typeof window.matchMedia === "function" && isPhone();
/** Closes the Fees page and goes back where it was opened from. */
export function closeFees(): void {
  const to = feesOpenedFrom();
  feesFrom = null;
  if (to !== "money") setTab(to);
  bumpData();
}
/** The page is left by any other way (a tab): it is closed, so Money opens on its front next time. */
export function feesPageLeft(): void {
  feesFrom = null;
}

// --- Paying ------------------------------------------------------------------------------------------------------------

/** Sends a pay_fee for the carrier and says how it went; the reason on a refusal, else null. */
export async function payFees(a: Action, ok: string): Promise<string | null> {
  const r = await order(a, ok, "carrier");
  if (r.ok) {
    toast(r.at === null ? ok : `Sent · in effect ${hhmm(r.at)}`);
    return null;
  }
  toast(r.reason, true);
  return r.reason;
}

/** The carrier whose fees are on screen (a brokerage in view goes by its carrier). */
export function feeCompany(): Company | null {
  const g = S.game;
  return g ? (g.carrier ?? g.player ?? null) : null;
}

/** Time left to a game minute, with the real time beside it in the live world. */
export function leftTo(t: number): string {
  const g = S.game!;
  const mins = t - g.w.t;
  return leftWords(mins, g.kind === "live" ? g.msUntil(t) : null, g.w.cfg.time.gameMinutesPerDay);
}

/** A sum as the pay buttons say it: dollars and the FD that pays them, or dollars alone where fees are paid only in dollars. */
function payLabel(w: World, usd: number, fd: number, f: (usd: string, fd: string) => string, fUsd?: (usd: string) => string): string {
  const ways = payWays(w);
  return ways.length === 1 && ways[0] === "usd" && fUsd ? fUsd(usdc(usd)) : f(usdc(usd), fdc(fd));
}

/** The pay buttons a state offers, the main one first. */
function PayButtons({ v, sheet = false }: { v: FeeView; sheet?: boolean }): JSX.Element {
  const w = S.game!.w;
  const ways = payWays(w);
  const pay = ways[0]!;
  const out: JSX.Element[] = [];
  if (v.state === "stopped" && v.next) {
    const usd = v.next.usd;
    const fd = v.next.fd;
    for (const p of ways) {
      const shut = cantPay(v, usd, p, fd);
      out.push(
        <Btn key={`now-${p}`} primary={p === pay} sm={!sheet} help={p === "usd" ? "fees.payNowUsd" : "fees.payNow"} helpArg={usdc(usd)} disabled={shut !== null} shut={shut} onClick={() => void payFees(PAY.due(p), FEES.paid).then(() => sheet && closeFeeSheet())}>
          {p === "usd" ? FEES.payNowUsd(usdc(usd)) : payLabel(w, usd, fd, FEES.payNow, FEES.payNowUsd)}
        </Btn>,
      );
    }
  } else if ((v.state === "coming" || v.state === "dueSoon") && v.room >= 1) {
    const x = prepayPrice(w, v.carrier, 1);
    const shut = cantPay(v, x.usd, pay, x.fd);
    const until = selfPayDay(w, v, x.faceUsd);
    out.push(
      <Btn key="week" primary sm help="fees.payWeek" helpArg={usdc(x.usd)} disabled={shut !== null} shut={shut} onClick={() => void payFees(PAY.ahead(pay, 1), FEES.paidAhead(1, until === null ? "" : weekdayDate(until)))}>
        {payLabel(w, x.usd, x.fd, FEES.payWeek, FEES.payWeekUsd)}
      </Btn>,
    );
  } else if (v.state === "closed" && v.comeback?.now) {
    // The way back asks once, on the Fees page, with the whole price and how it is paid (Fees.tsx Unpaid).
    const b = v.comeback;
    const shut = backPay(w, v, pay)?.why ?? null;
    out.push(
      <Btn
        key="back"
        primary
        sm={!sheet}
        help="fees.comeBack"
        helpArg={usdc(b.usd)}
        disabled={shut !== null}
        shut={shut}
        onClick={() => {
          if (sheet) closeFeeSheet();
          askBack();
        }}
      >
        {fromWalletOnly(w, v) ? FEES.comeBackUsd(usdc(b.usd)) : payLabel(w, b.usd, b.fd, FEES.comeBack, FEES.comeBackUsd)}
      </Btn>,
    );
  }
  out.push(
    <Btn
      key="see"
      sm={!sheet}
      ghost={!sheet}
      help="fees.see"
      onClick={() => {
        if (sheet) closeFeeSheet();
        openFees(partFor(v.state));
      }}
    >
      {FEES.seeFees}
    </Btn>,
  );
  return <div class="row feeacts">{out}</div>;
}

/** The way back is paid from the wallet alone (before the token's launch, the company holding no FD): feeview.ts backPay. */
function fromWalletOnly(w: World, v: FeeView): boolean {
  const how = backPay(w, v, payWays(w)[0]!);
  return !!how && !how.live && how.fromUsd > 0 && how.fromFd < 0.005;
}

/** The company's cash today, said where it is something (the part of what a closure forfeits the page can name). */
const cashSaid = (v: FeeView): string | null => (v.cashFd >= 0.5 ? fdc(v.cashFd) : null);

/** What a stopped company's close would take, all of it (the sheet and the Fees page): closeTakes, closeForfeit, the cash today. */
export function closeLines(v: FeeView): string[] {
  const cash = cashSaid(v);
  return [FEES.closeTakes, FEES.closeForfeit, ...(cash ? [FEES.holdsToday(cash)] : [])];
}

/** The band's one line on what a stop's close would take, with the cash today (the Fees page's bill says it too). */
export const stopForfeitLine = (v: FeeView): string => FEES.stoppedForfeit(cashSaid(v));

/** A closed company still being wound up: what it holds is forfeited at the shut (feeShut); null once shut. */
export function closedForfeitLine(v: FeeView): string | null {
  const w = S.game!.w;
  if (feeIsShut(w, v)) return null;
  // Its trucks are named only while the wind-up still holds something to sell (liquidationHolds).
  return FEES.closedForfeit(cashSaid(v), windingHolds(w, v.carrier).holds, v.comeback === null);
}

/**
 * What the notice says in each state: its head and its lines. `full`: the sheet's words, where a stop's close is said in
 * full (closeLines) in place of the band's one line.
 */
export function noticeWords(v: FeeView, name: string, broker: boolean, full = false): { head: string; lines: string[] } {
  const g = S.game!;
  const w = g.w;
  const n = v.next;
  // A week ahead is priced on today's trucks; where the week's most is more, the band says what that leaves due.
  const peakMore = !!v.bill && v.bill.peak.usd > v.bill.today.usd + 0.005;
  if (v.state === "coming" && n) return { head: FEES.comingHead, lines: [FEES.coming(usdc(n.usd), fdc(n.fd), weekdayDate(n.day), leftTo(n.dueT)), ...(peakMore ? [FEES.aheadOnToday] : [])] };
  if (v.state === "dueSoon" && n) return { head: FEES.dueSoonHead(leftTo(n.dueT)), lines: [FEES.dueSoon(usdc(n.usd), fdc(n.fd), FEES.at(weekdayDate(n.day))), ...(peakMore ? [FEES.aheadOnToday] : [])] };
  if (v.state === "stopped" && n) {
    const lines = [FEES.stoppedWhat(broker), FEES.stoppedRuns, FEES.stoppedCost(usdc(n.usd), fdc(n.fd))];
    if (v.closeDay !== null) lines.push(FEES.stoppedCloses(FEES.at(weekdayDate(v.closeDay)), leftTo(v.closeDay * w.cfg.time.gameMinutesPerDay)));
    lines.push(...(full ? closeLines(v) : [stopForfeitLine(v)]));
    return { head: FEES.stoppedHead, lines };
  }
  if (v.state === "closed") {
    const f = closedForfeitLine(v);
    return { head: FEES.closedHead(name), lines: [closedLine(v), ...(f ? [f] : [])] };
  }
  return { head: "", lines: [] };
}

/** A closed company's one line: the way back's price and when it opens (backWait), or that it can't come back. */
export function closedLine(v: FeeView): string {
  const w = S.game!.w;
  const fee = w.cfg.token.fees.comebackUsd;
  const b = v.comeback;
  const wait = backWait(w, v);
  if (!b || !wait) return FEES.closedBarred;
  if (wait.kind === "trucks") return FEES.closedWindingTrucks(usdc(b.usd), fdc(b.fd));
  if (wait.kind === "date") return FEES.closedWindingBack(usdc(b.usd), fdc(b.fd), weekdayDate(wait.day), leftTo(wait.day * w.cfg.time.gameMinutesPerDay), !wait.holds);
  if (fromWalletOnly(w, v)) return fee > 0 ? FEES.closedBackWalletFee(usdc(b.usd), usdc(fee)) : FEES.closedBackWallet(usdc(b.usd));
  return fee > 0 ? FEES.closedBackFee(usdc(b.usd), fdc(b.fd), usdc(fee)) : FEES.closedBack(usdc(b.usd), fdc(b.fd));
}

/**
 * What the sheet says besides the band's lines: while stopped, what its own places do and the brokerage's part; while
 * closed, that nothing but the way back can be done, the brokerage wound up with it, and what it comes back with and
 * still owes (backWith).
 */
export function sheetMore(v: FeeView): string[] {
  const w = S.game!.w;
  const out: string[] = [];
  const bro = brokerageAt(w, v.carrier);
  if (v.state === "stopped") {
    if (ownsPlaces(w, v.carrier)) out.push(FEES.stoppedPlaces);
    if (bro) out.push(brokerLine(v, bro));
    return out;
  }
  if (v.state !== "closed") return out;
  out.push(FEES.closedWhat);
  if (feeIsShut(w, v)) out.push(FEES.closedForfeited);
  if (bro) out.push(brokerLine(v, bro));
  if (v.comeback) out.push(...backWithLines(v));
  return out;
}

/** The owner's brokerage as a stop or a closing touches it: stopped with its carrier, wound up with it, shut, or barred. */
export function brokerLine(v: FeeView, bro: BrokerageAt): string {
  const staked = stakingOn(S.game!.w);
  if (v.state === "stopped") return FEES.brokerStopped(bro.name, bro.canMove);
  if (!v.comeback) return FEES.brokerBarred(bro.name);
  return v.comeback.now ? FEES.brokerShut(bro.name, staked) : FEES.brokerClosed(bro.name, bro.cashFd >= 0.5 ? fdc(bro.cashFd) : null, bro.openLoads, staked);
}

/** What a closed company comes back with, and what it still owes (feeview.ts backWith). */
export function backWithLines(v: FeeView): string[] {
  const x = backWith(S.game!.w, v);
  const out = [FEES.backWith(leaseDepositOn(S.game!.w)), x.cashFd < -0.5 ? FEES.backOwes(fdc(-x.cashFd)) : FEES.backOwesNone];
  if (x.judgmentFd >= 0.5) out.push(FEES.backJudgment(fdc(x.judgmentFd)));
  return out;
}

/** The way back is asked on the Fees page: the band's and the sheet's Come back open it there, its ask open. */
let backAsked = false;
export function askBack(): void {
  backAsked = true;
  openFees("back", true);
}
/** Whether a press asked for the way back's ask (read once by the Fees page). */
export function takeBackAsk(): boolean {
  const x = backAsked;
  backAsked = false;
  return x;
}

/** Whether the person has a brokerage, which a stop stops too. */
const hasBrokerage = (): boolean => Boolean(S.game?.brokerage);

// --- The notice ----------------------------------------------------------------------------------------------------------

/** The states the band shows; calm and none show nothing. */
const SHOWN: NoticeState[] = ["coming", "dueSoon", "stopped", "closed"];

/** The band's state while it stands, else "": the laptop's deck measures again when it changes (Shell.tsx). */
export function feeBandState(): string {
  const g = S.game;
  const c = feeCompany();
  if (!g || !c) return "";
  const s = noticeState(g.w, c);
  return SHOWN.includes(s) ? s : "";
}

/** A refused press for a fee: the band pulses once (feeview.ts feeRefusal), its Pay now in plain view. */
let pulseAt = 0;
const PULSE_MS = 1400;

/**
 * The band under the top bar. Its height is the page's `--feeband-h` while it stands (page.html: the phone's map and sheet
 * start under it; the laptop's deck is measured under it, Shell.tsx).
 */
export function FeeNotice(): JSX.Element | null {
  useData();
  const g = S.game;
  const c = feeCompany();
  const v = g && c ? feeView(g.w, c) : null;
  const shown = v !== null && SHOWN.includes(v.state);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = typeof document !== "undefined" ? document.documentElement : null;
    const el = box.current;
    if (!root?.style || !el) return;
    const set = () => root.style.setProperty("--feeband-h", `${Math.round(el.getBoundingClientRect?.().height ?? 0)}px`);
    set();
    const RO = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    const ro = RO ? new RO(set) : null;
    ro?.observe(el as Element);
    return () => {
      ro?.disconnect();
      root.style.removeProperty("--feeband-h");
    };
  }, [shown]);
  if (!v || !shown) return <FeeSheet />;
  const words = noticeWords(v, v.carrier.name, hasBrokerage());
  const loud = v.state === "stopped" || v.state === "closed";
  const pulse = typeof performance !== "undefined" && performance.now() - pulseAt < PULSE_MS;
  return (
    <>
      <div ref={box} class={cls("feeband", `fee-${v.state}`, pulse && "feepulse")} role={loud ? "alert" : "status"} aria-live={loud ? "assertive" : "polite"}>
        <div class="feetext">
          <b class="feehead">{words.head}</b>
          {words.lines.map((l) => (
            <span key={l} class="feeline">
              {l}
            </span>
          ))}
        </div>
        <PayButtons v={v} />
      </div>
      <FeeSheet />
    </>
  );
}

// --- The sheet, once a stop or a closing -----------------------------------------------------------------------------

let sheet: "stopped" | "closed" | null = null;
export function openFeeSheet(kind: "stopped" | "closed"): void {
  sheet = kind;
  bumpData();
}
export function closeFeeSheet(): void {
  sheet = null;
  bumpData();
}
export const feeSheetOpen = (): "stopped" | "closed" | null => sheet;

export function FeeSheet(): JSX.Element | null {
  useData();
  const g = S.game;
  const c = feeCompany();
  if (!sheet || !g || !c) return null;
  const v = feeView(g.w, c);
  // The sheet goes once what it said no longer stands (a fee paid elsewhere, the company back).
  if (!v || (v.state !== "stopped" && v.state !== "closed")) return null;
  const words = noticeWords(v, v.carrier.name, hasBrokerage(), true);
  return (
    <div class="heroscrim feescrim" role="dialog" aria-label={v.state === "stopped" ? FEES.sheetStopped : FEES.sheetClosed} onClick={closeFeeSheet}>
      <div class={cls("herocard feesheet", `fee-${v.state}`)} onClick={(ev) => ev.stopPropagation()}>
        <div class="row backhead">
          <BackButton kind="close" onBack={closeFeeSheet} />
          <strong class="grow feehead">{words.head}</strong>
          <HelpQ id="fees.sheet" />
        </div>
        <HelpNote id="fees.sheet" />
        {[...words.lines, ...sheetMore(v)].map((l) => (
          <p key={l} class="small">
            {l}
          </p>
        ))}
        <PayButtons v={v} sheet />
        {v.state === "stopped" ? <MoneyFrom onGo={closeFeeSheet} /> : null}
      </div>
    </div>
  );
}

// --- Where the money can come from, while stopped ------------------------------------------------------------------------

/** Money, at a fold of it (`fold`: a details' selector), with `focus` brought into view inside it. Leaves the Fees page. */
export function moneyAt(fold: string, focus?: string): void {
  feesFrom = null;
  if (isPhoneNow() && S.sheet === "strip") S.sheet = "half";
  setTab("money");
  bumpData();
  if (typeof requestAnimationFrame !== "function" || typeof document === "undefined") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const d = document.querySelector<HTMLDetailsElement>(fold);
      if (d) d.open = true;
      requestAnimationFrame(() => {
        const el = (focus ? d?.querySelector<HTMLElement>(focus) : null) ?? d;
        el?.scrollIntoView?.({ block: "center" });
        if (el && el !== d) el.focus?.({ preventScroll: true });
      });
    }),
  );
}

/** Each place's door: the screen where its order is given (Money's Reserve sheet, its invoices, its FD exchange). */
const GO: Partial<Record<SourceKey, () => void>> = {
  reserve: () => {
    moneyAt("details.reservefold");
    openReserveSheet("withdraw");
  },
  invoices: () => moneyAt("details.owedfold", "button"),
  cashouts: () => moneyAt("details.tokenfold", ".withdrawrow button"),
  buy: () => moneyAt("details.tokenfold", "#buy-usd"),
  brokerage: () => moneyAt("details.owedfold", ".morerow"),
  stake: () => {
    feesFrom = null;
    openFinanceAt("fin-stake");
  },
  airdrop: () => moneyAt("details.tokenfold", ".airdroprow button"),
};
const GO_HELP: Partial<Record<SourceKey, HelpKey>> = { reserve: "fees.fromReserve", invoices: "fees.fromInvoices", cashouts: "fees.fromCashouts", buy: "fees.fromBuy", brokerage: "fees.fromBrokerage", stake: "fees.fromStake", airdrop: "fees.fromAirdrop" };

/** The day a place's money lands, as said: "Fri Mar 3". */
const landsOn = (day: number | null): string => (day === null ? "" : weekdayDate(day));

/**
 * What a place would bring, in words; every FD figure by the fees' one rule (feeview.ts fdc). `closeDay`: the day the
 * company closes as it begins, if the fee is still unpaid. A Reserve withdrawal lands at a day's end, before the fees'
 * turn, so one landing on the close's eve or later is too late; the stake's usual way lands as its day begins.
 */
function sourceWords(s: Source, closeDay: number | null): string {
  const w = S.game!.w;
  if (s.key === "reserve") return closeDay !== null && s.day !== null && s.day >= closeDay - 1 ? FEES.fromReserveLate(fdc(s.fd), landsOn(s.day)) : FEES.fromReserve(fdc(s.fd), landsOn(s.day));
  if (s.key === "reserveComing") return FEES.fromComing(fdc(s.fd), landsOn(s.day));
  if (s.key === "invoices") return FEES.fromInvoices(fdc(s.fd), s.count);
  if (s.key === "cashouts") return FEES.fromCashouts(fdc(s.fd), pct(w.cfg.token.bridge.cancelBurn));
  if (s.key === "buy") return FEES.fromBuy(usdc(s.usd));
  if (s.key === "stake") return FEES.fromStake(fdc(s.fd), FEES.at(landsOn(s.day)), closeDay !== null && s.day !== null && s.day >= closeDay, pct(w.cfg.token.staking.instantHaircut));
  if (s.key === "airdrop") return FEES.fromAirdrop(pct(1 - S.game!.w.cfg.token.airdrop.instantClaimHaircut));
  return FEES.fromBrokerage(fdc(s.fd));
}

/**
 * Where a stopped company's money can come from (feeview.ts moneySources): one row a place, with what it would bring and
 * a button to the screen that does it; a place that would bring nothing is left out. On the stopped sheet and the Fees
 * page. `onGo`: what the sheet does first (it closes).
 */
export function MoneyFrom({ onGo, id }: { onGo?: () => void; id?: string }): JSX.Element | null {
  useData();
  const g = S.game;
  const c = feeCompany();
  if (!g || !c || noticeState(g.w, c) !== "stopped") return null;
  const rows = moneySources(g.w, c);
  // Cash enough already (in FD, or dollars where they pay): the fee needs nothing raised first.
  const v = feeView(g.w, c);
  const ways = payWays(g.w);
  const covered = !!v?.next && ((ways.includes("fd") && v.cashFd >= v.next.fd) || (ways.includes("usd") && v.walletUsd >= v.next.usd));
  return (
    <div class="feefrom" id={id}>
      <p class="label">{FEES.fromHead}</p>
      <p class="small">{covered ? FEES.fromCovered : rows.length ? FEES.fromLead : FEES.fromNone}</p>
      {rows.length ? (
        <ul class="feefromlist">
          {rows.map((s) => (
            <li key={s.key} class="row feefromrow">
              <span class="grow small">
                <b>{FEES.from[s.key]}</b> <span class="muted">{sourceWords(s, v?.closeDay ?? null)}</span>
              </span>
              {GO[s.key] && GO_HELP[s.key] ? (
                <Btn
                  sm
                  help={GO_HELP[s.key]}
                  helpArg={s.key === "stake" ? pct(g.w.cfg.token.staking.instantHaircut) : undefined}
                  onClick={() => {
                    onGo?.();
                    GO[s.key]!();
                  }}
                >
                  {FEES.fromGo[s.key]}
                </Btn>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// --- The watch: one line per change, the sheet once, the tab's mark ----------------------------------------------------

const MARK = "(!) ";
let baseTitle: string | null = null;
function titleMark(on: boolean): void {
  if (typeof document === "undefined" || typeof document.title !== "string") return;
  const now = document.title;
  const bare = now.startsWith(MARK) ? now.slice(MARK.length) : now;
  baseTitle = bare;
  const want = on ? MARK + baseTitle : baseTitle;
  if (now !== want) document.title = want;
}

let seen: { w: World; co: number; state: NoticeState; t: number; at: number } | null = null;
onWorldReset(() => {
  seen = null;
  sheet = null;
  feesFrom = null;
});

/** The feed's line for a change into `now` from `was` (null at a world's first look); null: nothing to say. */
function feedLine(v: FeeView | null, was: NoticeState | null, now: NoticeState): { text: string; cls: string } | null {
  if (!v) return null;
  const n = v.next;
  if (now === "calm") {
    if (was === "stopped") return { text: FEES.feedPaid, cls: "good" };
    if (was === "closed") return { text: FEES.feedBack, cls: "good" };
    if (was === null && v.first && n && n.usd > 0.005) return { text: FEES.feedFirst(usdc(n.usd), weekdayDate(n.day)), cls: "" };
    return null;
  }
  if (now === "coming" && n) return { text: FEES.feedComing(usdc(n.usd), weekdayDate(n.day)), cls: "" };
  if (now === "dueSoon" && n) return { text: FEES.feedDueSoon(usdc(n.usd), leftTo(n.dueT)), cls: "warn" };
  if (now === "stopped" && n) return { text: FEES.feedStopped(usdc(n.usd)), cls: "bad" };
  if (now === "closed") return { text: FEES.feedClosed(v.carrier.name), cls: "bad" };
  return null;
}

/**
 * Each frame (main.tsx observe), at most a few times a second while the game minute stands: the notice's state read; on a change, one line in the feed, and
 * the sheet once when it turns to stopped or closed. A world's first look says where things stand, once.
 */
export function watchFees(s: Session): void {
  if (s !== S.game) return;
  const c = feeCompany();
  if (!c) {
    if (seen) titleMark(false);
    return;
  }
  // Read again when the game minute moves, and a few times a second while it stands (an order can change the state).
  const now0 = typeof performance !== "undefined" ? performance.now() : 0;
  if (seen && seen.w === s.w && seen.co === c.id && seen.t === s.w.t && now0 - seen.at < 250) return;
  const now = noticeState(s.w, c);
  const first = !seen || seen.w !== s.w || seen.co !== c.id;
  const was = first ? null : seen!.state;
  seen = { w: s.w, co: c.id, state: now, t: s.w.t, at: now0 };
  titleMark(now === "dueSoon" || now === "stopped");
  if (now === was || now === "none") return;
  const line = feedLine(feeView(s.w, c), was, now);
  if (line) pushKeyed(s, "fees:state", line.text, line.cls);
  if (now === "stopped" || now === "closed") openFeeSheet(now);
  else if (sheet) closeFeeSheet();
}

setFeeRefusedHook(
  () => {
    pulseAt = typeof performance !== "undefined" ? performance.now() : 0;
    bumpData();
    if (typeof setTimeout !== "undefined") setTimeout(bumpData, PULSE_MS + 50);
  },
  () => {
    const g = S.game;
    const c = feeCompany();
    return Boolean(g && c && noticeState(g.w, c) === "closed");
  },
);

// --- A screen while the fees stop it ----------------------------------------------------------------------------------

/** The company an order of a screen is given for: `as` where the press says, else the one in view (state.ts actsFor). */
function actingCompany(as?: "carrier" | "brokerage"): Company | null {
  const g = S.game;
  if (!g) return null;
  return as === "carrier" ? g.carrier : as === "brokerage" ? g.brokerage : g.player;
}

setFeeShutHook((type, as) => {
  const g = S.game;
  const c = actingCompany(as);
  if (!g || !c) return null;
  const s = noticeState(g.w, c);
  return s === "stopped" || s === "closed" ? feeShutWords(g.w, c, type) : null;
});

/**
 * At the head of a screen while the fees stop the company in view (Rack.tsx): one line saying its presses that start work
 * or spend money are shut, each with the reason a press would get, and the door to the Fees page at the part that
 * matters. On the brokerage's screens (`broker`) it says where the brokerage stands too: stopped with its carrier, or
 * wound up with it (sheetMore's brokerage line). Nothing while it runs, or with the fees off.
 */
export function FeeShutLine({ broker = false }: { broker?: boolean }): JSX.Element | null {
  useData();
  const g = S.game;
  const c = g?.player ?? null;
  if (!g || !c) return null;
  const s = noticeState(g.w, c);
  if (s !== "stopped" && s !== "closed") return null;
  const v = feeView(g.w, c);
  const bro = broker && v ? brokerageAt(g.w, v.carrier) : null;
  const broLine = !bro || !v ? null : brokerLine(v, bro);
  return (
    <div class={cls("feeshut", `fee-${s}`)} role="note">
      <p class="small grow">
        {v && broker ? <b class="feehead">{noticeWords(v, v.carrier.name, true).head} </b> : null}
        {s === "closed" ? FEES.shutClosed : c.role === "broker" ? FEES.shutBroker : FEES.shutStopped}
        {broLine ? ` ${broLine}` : ""}
      </p>
      <Btn sm help="fees.see" onClick={() => openFees(partFor(s))}>
        {FEES.seeFees}
      </Btn>
    </div>
  );
}

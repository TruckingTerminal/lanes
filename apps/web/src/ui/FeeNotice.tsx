import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { dayOf, type Action, type Company, type GameEvent, type World } from "@lanes/engine";
import { FEES } from "../copy-fees.js";
import { perFd } from "../copy-sale.js";
import { PLAY } from "../copy-server.js";
import { cls, hhmm, pct, weekdayDate } from "../format.js";
import { airdropSpendOnly, backPay, backWait, backWith, billCovered, billPay, brokerageAt, brokerHold, cantPay, closureTakes, coverWords, fdc, fdLater, fdPay, feeIsShut, feeRules, feeShutWords, feeView, fromCash, heldForBack, launchEnds, leaseDepositOn, leftWords, moneySources, needsMoney, noticeState, oldSafetyDays, ownsPlaces, PAY, payWays, pctOf, prepayPrice, setFeeRefusedHook, stakingOn, usdc, waitWords, windingHolds, windWords, type BrokerageAt, type FeeView, type NoticeState, type PayPlan, type Source, type SourceKey } from "../feeview.js";
import { help, type HelpKey } from "../helplines.js";
import { paidOnDelivery } from "../figures.js";
import { bumpData, isPhone, onWorldReset, order, pushKeyed, S, setTab, toast, useData, type Session } from "../state.js";
import type { Tab } from "../tabs.js";
import { BackButton } from "./Back.js";
import { Btn } from "./bits.js";
import { setFeeShutHook } from "./feeshut.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { openReserveSheet } from "./ReserveCard.js";
import { openFinanceAt } from "./panels/Finance.js";
import { TwoTapSlot } from "./SitsUI.js";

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
export type FeePart = "bill" | "money" | "cash" | "ahead" | "file" | "back";
/**
 * The part that matters in each state: the money to raise when stopped or short of a bill close ahead, the way back when
 * closed, paying ahead when a bill is near and covered or waits for a press; where no week paid ahead can cover it (the
 * token launches first, FeeView.launch), the owner's switch.
 */
export const partFor = (v: FeeView): FeePart | undefined =>
  needsMoney(v) ? "money" : v.state === "closed" ? "back" : v.state === "coming" || v.state === "dueSoon" ? (!v.launch ? "ahead" : v.draw ? "cash" : undefined) : undefined;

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
  if (r.reason) toast(r.reason, true);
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
  return ways.length === 1 && ways[0] === "usd" && fUsd ? fUsd(usdc(usd)) : f(usdc(usd), fdPay(fd));
}

/** The brokerage whose cash pays a bill in a wind-up before the wallet does; null where it may pay none, or has none to pay with. */
const broPays = (v: FeeView): string | null => (v.funds && v.funds.fd >= 0.005 && payWays(S.game!.w).includes("fd") ? v.funds.name : null);

/** The brokerage whose stop for the fee ends once a wind-up's bill is paid: none with no brokerage, or with that one wound up too. */
const startsAgain = (v: FeeView): string | null => (v.funds && v.funds.brokerageId !== null && brokerageAt(S.game!.w, v.carrier)?.hold !== "windUp" ? v.funds.name : null);

/**
 * How a pay_fee is paid, for its ask and What now?: from the company's FD, the FD and the wallet's dollars, or the wallet
 * alone; in a wind-up from the brokerage's FD, that and the wallet's dollars, or the wallet, and nothing of the company's.
 */
export function payHow(v: FeeView, p: PayPlan, pay: "fd" | "usd"): string {
  if (v.funds) {
    const fd = p.fromBroFd >= 0.005 ? fdPay(p.fromBroFd) : null;
    if (fd === null) return FEES.windFromWallet(usdc(p.fromUsd));
    return p.fromUsd > 0 ? FEES.windFromBoth(fd, v.funds.name, usdc(p.fromUsd), perFd(v.priceUsd)) : FEES.windFromBro(fd, v.funds.name);
  }
  if (pay === "usd") return FEES.payFromUsd(usdc(p.fromUsd));
  if (p.fromUsd <= 0) return FEES.payFromFd(fdPay(p.fromFd));
  return p.fromFd >= 0.005 ? FEES.payFromBoth(fdPay(p.fromFd), usdc(p.fromUsd), perFd(v.priceUsd)) : FEES.payFromWallet(usdc(p.fromUsd));
}

/**
 * The button that pays the bill due now (feeview.ts billPay): it names what it takes, asks once with both parts, then sends
 * pay_fee; shut with the engine's reason where the order would be refused. On the band, its sheet, the Fees page and after
 * a move of money that covers it. Nothing with no bill due.
 */
export function PayDue({ v, pay, primary = true, sm = false, onPaid }: { v: FeeView; pay: "fd" | "usd"; primary?: boolean; sm?: boolean; onPaid?: () => void }): JSX.Element | null {
  const [asking, setAsking] = useState(false);
  const p = billPay(S.game!.w, v, pay);
  if (!p) return null;
  const usd = usdc(p.usd);
  const both = pay === "fd" && p.why === null && p.fromUsd > 0;
  const inFd = v.funds ? p.fromBroFd : p.fromFd;
  const label = pay === "usd" || (both && inFd < 0.005) ? FEES.payNowUsd(usd) : both ? FEES.payNowBoth(usd, fdPay(inFd), usdc(p.fromUsd)) : FEES.payNow(usd, fdPay(p.fd));
  const bro = startsAgain(v);
  return (
    <TwoTapSlot
      k={`fees-pay-${pay}`}
      live={asking && p.why === null ? { ask: v.funds ? FEES.windPayAsk(usd, payHow(v, p, pay), bro) : FEES.payAsk(usd, payHow(v, p, pay)), go: FEES.payGo } : null}
      onGo={() => {
        setAsking(false);
        void payFees(PAY.due(pay), v.funds ? FEES.windPaid(bro) : FEES.paid).then((why) => why === null && onPaid?.());
      }}
      onCancel={() => setAsking(false)}
    >
      <Btn primary={primary} sm={sm} help={v.funds ? "fees.payWind" : pay === "usd" ? "fees.payNowUsd" : "fees.payNow"} helpArg={usd} disabled={p.why !== null} shut={p.why} say onClick={() => setAsking(true)}>
        {label}
      </Btn>
    </TwoTapSlot>
  );
}

/** The band's a week ahead: what it costs, and one ask that says how far the credit goes and, before the token's launch, that what is left of it ends then. */
function PayWeek({ v, pay, primary }: { v: FeeView; pay: "fd" | "usd"; primary: boolean }): JSX.Element {
  const [asking, setAsking] = useState(false);
  const w = S.game!.w;
  const x = prepayPrice(w, v.carrier, 1);
  const shut = cantPay(v, x.usd, pay, x.fd);
  const cover = coverWords(w, v, x.faceUsd, pay);
  return (
    <TwoTapSlot
      k="fees-week"
      live={asking && shut === null ? { ask: pay === "usd" ? FEES.aheadAskUsd(1, usdc(x.usd), cover) : FEES.aheadAsk(1, usdc(x.usd), fdPay(x.fd), cover, launchEnds(w) ? FEES.aheadEnds : ""), go: FEES.aheadGo } : null}
      onGo={() => {
        setAsking(false);
        void payFees(PAY.ahead(pay, 1), FEES.paidAhead(1, cover));
      }}
      onCancel={() => setAsking(false)}
    >
      <Btn primary={primary} sm help="fees.payWeek" helpArg={usdc(x.usd)} disabled={shut !== null} shut={shut} say onClick={() => setAsking(true)}>
        {payLabel(w, x.usd, x.fd, FEES.payWeek, FEES.payWeekUsd)}
      </Btn>
    </TwoTapSlot>
  );
}

/** A week ahead can be paid now, as the band's button would pay it. */
function weekOpen(v: FeeView, pay: "fd" | "usd"): boolean {
  const x = prepayPrice(S.game!.w, v.carrier, 1);
  return cantPay(v, x.usd, pay, x.fd) === null;
}

/**
 * The buttons a state offers, the main one first. A bill close ahead with the cash short of it: the places money can come
 * from, while there is one, and a week ahead only where it can be paid, or with no such place the door to Loads (on a phone in the Fees page's place); none ahead where the token's launch ends it before
 * the bill (FeeView.launch). The band of a stop or a closing opens its sheet for the rest ("More"); the sheet and the other
 * bands open the Fees page.
 */
function PayButtons({ v, sheet = false }: { v: FeeView; sheet?: boolean }): JSX.Element {
  const w = S.game!.w;
  const ways = payWays(w);
  const pay = ways[0]!;
  const out: JSX.Element[] = [];
  if (v.state === "stopped") {
    for (const p of ways) out.push(<PayDue key={`now-${p}`} v={v} pay={p} primary={p === pay} sm={!sheet} onPaid={() => sheet && closeFeeSheet()} />);
  } else if (v.state === "coming" || v.state === "dueSoon") {
    const raise = needsMoney(v) && moneySources(w, v.carrier).length > 0;
    if (raise)
      out.push(
        <Btn key="raise" primary sm={!sheet} help="fees.raise" onClick={() => openFees("money", true)}>
          {FEES.bringMoney}
        </Btn>,
      );
    if (!v.launch && v.room >= 1 && (!raise || weekOpen(v, pay))) out.push(<PayWeek key="week" v={v} pay={pay} primary={!raise && !mustHaul(v)} />);
    if (mustHaul(v))
      out.push(
        <Btn key="load" primary sm={!sheet} help="fees.load" onClick={openLoads}>
          {FEES.findLoad}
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
        say
        onClick={() => {
          if (sheet) closeFeeSheet();
          askBack();
        }}
      >
        {fromWalletOnly(w, v) ? FEES.comeBackUsd(usdc(b.usd)) : payLabel(w, b.usd, b.fd, FEES.comeBack, FEES.comeBackUsd)}
      </Btn>,
    );
  }
  if (!sheet && (v.state === "stopped" || v.state === "closed"))
    out.push(
      <Btn key="more" sm ghost help={v.windUp ? "fees.moreWind" : "fees.more"} onClick={() => openFeeSheet(v.state === "closed" ? "closed" : "stopped")}>
        {FEES.more}
      </Btn>,
    );
  // Beside a bill with nothing to bring in, a phone's band holds two presses: the Fees page's is left out there.
  else if (!(mustHaul(v) && out.length > 1 && isPhoneNow()))
    out.push(
      <Btn
        key="see"
        sm={!sheet}
        ghost={!sheet}
        help="fees.see"
        onClick={() => {
          if (sheet) closeFeeSheet();
          openFees(partFor(v));
        }}
      >
        {FEES.seeFees}
      </Btn>,
    );
  return <div class="row feeacts">{out}</div>;
}

/** The way back is paid from the wallet alone, the company holding no FD (feeview.ts backPay). */
export function fromWalletOnly(w: World, v: FeeView): boolean {
  const how = backPay(w, v, payWays(w)[0]!);
  return !!how && how.fromUsd > 0 && how.fromFd < 0.005;
}

/** The company's cash today, said where it is something (what a closed company's wind-up still holds). */
const cashSaid = (v: FeeView): string | null => (v.cashFd >= 0.5 ? fdc(v.cashFd) : null);

/** A closure's forfeit as the config splits it: the share burned and the share the haulers' pot gets. */
export function forfeitShares(): [string, string] {
  const b = feeRules(S.game!.w).forfeitBurnShare;
  return [pctOf(b * 100), pctOf((1 - b) * 100)];
}

/**
 * What a stopped company's close would take, all of it (the sheet and the Fees page): closeTakes, closeForfeit, and what it
 * would come to if it began today (feeview.ts closureTakes): the range over what its trucks bring, what is kept back for
 * the paper it owes, its brokerage's part, and the airdrop burned or never paid.
 */
export function closeLines(v: FeeView): string[] {
  const out = [FEES.closeTakes, FEES.closeForfeit(...forfeitShares(), airdropSpendOnly(S.game!.w))];
  const f = closureTakes(S.game!.w, v);
  if (!f) return out;
  out.push(FEES.closeWould(fdc(f.withFleetFd.scrapFd), fdc(f.withFleetFd.firstPriceFd), f.hasFleet));
  if (f.keptFd >= 0.5) out.push(FEES.closeKept(fdc(f.keptFd)));
  if (f.brokerage && f.brokerName && f.brokerage.forfeitFd >= 0.5) out.push(FEES.closeBroker(f.brokerName, fdc(f.brokerage.forfeitFd)));
  if (f.airdropBurnFd >= 0.5) out.push(FEES.closeAirdropBurn(fdc(f.airdropBurnFd)));
  if (f.airdropFd >= 0.5) out.push(FEES.closeAirdrop(fdc(f.airdropFd)));
  return out;
}

/** Stopped, with bills taken from cash: that paying ends it at once, and what midnight takes if the cash covers it after the day's costs, or how much is missing; null with the switch off. */
export function tonightLine(v: FeeView): string | null {
  const n = v.draw?.tonight;
  if (!n) return null;
  return n.covered ? FEES.tonightCovered(fdLater(v, n.fd)) : FEES.tonightShort(fdLater(v, n.fd), fdPay(v.lacksFd));
}

/** What the next bill takes, and from where, while it is taken from the company's cash; null with the switch off. */
export function takesLine(v: FeeView): string | null {
  const d = v.draw;
  if (!d || !d.on || d.fromCashUsd <= 0.005) return null;
  return d.fromCreditUsd > 0.005 ? FEES.takesBoth(usdc(d.fromCreditUsd), usdc(d.fromCashUsd), fdLater(v, d.fromCashFd)) : FEES.takesCash(fdLater(v, d.fromCashFd));
}

/** Where the token launches before the next bill is paid (FeeView.launch): that credit paid in FD ends first, and how the bill is paid; null otherwise. */
export const launchLine = (v: FeeView): string | null => (v.launch ? `${FEES.dueCreditEnds} ${FEES.launchPays(fromCash(v), v.draw !== null)}` : null);

/** A closed company still being wound up: what it holds is forfeited at the shut (feeShut); null once shut. */
export function closedForfeitLine(v: FeeView): string | null {
  const w = S.game!.w;
  if (feeIsShut(w, v)) return null;
  // Its trucks are named only while the wind-up still holds something to sell (liquidationHolds).
  return FEES.closedForfeit(cashSaid(v), windingHolds(w, v.carrier).trucks, v.comeback === null, ...forfeitShares());
}

/** A bill close ahead that the cash is short of, with no place to bring money in from: it comes from hauling. */
const mustHaul = (v: FeeView): boolean => needsMoney(v) && moneySources(S.game!.w, v.carrier).length === 0;
/** How much the cash is short of a bill close ahead, what that stops, and where the money comes from: a place to bring it in from, or a delivered load. */
export function shortLine(v: FeeView): string {
  const w = S.game!.w;
  const pay = w.cfg.token.payment;
  return FEES.shortNow(fdPay(v.lacksFd), mustHaul(v) ? FEES.haulPays(pay.enabled ? (paidOnDelivery(w, v.carrier)?.share ?? 0) : 1, pay.cashNow.enabled) : null);
}

/** Loads, from the notice: leaves the Fees page. */
function openLoads(): void {
  feesFrom = null;
  if (isPhoneNow()) S.sheet = "full";
  setTab("loads");
  bumpData();
}

/** Some credit is held, less than the bill that is coming. */
export const creditHeld = (v: FeeView): boolean => (v.credit?.usd ?? 0) > 0.005;

/**
 * Wound up with a bill due: what is due and what pays it, that paying ends the fee's stop on the brokerage, what waits if it is left
 * (nothing, barred for good: it never restarts), and whether a bill still comes.
 */
export function windUpLines(v: FeeView): { due: string; starts: string | null; left: string; next: string } {
  const bro = startsAgain(v);
  const pays = broPays(v);
  return { due: FEES.windUpDue(usdc(v.next?.usd ?? 0), pays), starts: bro ? FEES.windUpStarts(bro) : null, left: v.barred ? FEES.windUpBarred : FEES.windUpLeft, next: windNextLine(v) };
}
/** Whether a weekly bill still falls due in the wind-up. */
const windNextLine = (v: FeeView): string => (v.barred ? FEES.windUpNextBarred : FEES.windUpNext)(v.windTonight);
/** The same in one line, or that nothing is due. */
export function windUpLine(v: FeeView): string {
  if (v.state !== "stopped") return `${v.barred ? `${FEES.windUpBarred} ` : `${FEES.windUpClear} `}${windNextLine(v)}`;
  const x = windUpLines(v);
  return [x.due, x.starts, x.left, x.next].filter((l) => l !== null).join(" ");
}

/** Under the way back's shut button: that it has no last day, what still goes on, and until when the opening auction's FD is kept. */
export function backStaysLine(v: FeeView): string {
  const h = heldForBack(S.game!.w, v.carrier);
  return FEES.backStays(h && h.until !== null ? { fd: fdc(h.fd), until: weekdayDate(h.until) } : null);
}

/** How the way back is paid (feeview.ts backPay), as the Fees page and the closed sheet say it; null for a company that can't come back. */
export function backHow(v: FeeView, pay: "fd" | "usd"): string | null {
  const how = backPay(S.game!.w, v, pay);
  if (!how) return null;
  if (pay === "usd") return FEES.backFromUsd(usdc(how.usd));
  if (how.fromUsd <= 0) return FEES.backFromFd(fdPay(how.fromFd));
  if (how.fromFd >= 0.005) return FEES.backFromBoth(fdPay(how.fromFd), usdc(how.fromUsd), perFd(v.priceUsd));
  return v.cashFd < -0.005 ? FEES.backFromWalletDebt(usdc(how.fromUsd)) : FEES.backFromWallet(usdc(how.fromUsd));
}

/** When a stopped company closes if the next bill goes unpaid too; null while it can't (wound up, or bills that close nothing). */
const closesLine = (v: FeeView): string | null => (v.closeDay === null ? null : FEES.stoppedCloses(FEES.at(weekdayDate(v.closeDay)), leftTo(v.closeDay * S.game!.w.cfg.time.gameMinutesPerDay)));

/**
 * What the notice's band says in each state: its head and its lines. Stopped, it holds to the price of starting again and
 * the closing day, and closed to the way back; the sheet it opens says the rest (sheetWords).
 */
export function noticeWords(v: FeeView, name: string): { head: string; lines: string[] } {
  const n = v.next;
  const near = v.state === "coming" || v.state === "dueSoon";
  if (near && n) {
    const head = v.state === "coming" ? FEES.comingHead : FEES.dueSoonHead(leftTo(n.dueT));
    const when = v.state === "coming" ? weekdayDate(n.day) : FEES.at(weekdayDate(n.day));
    const left = leftTo(n.dueT);
    const takes = takesLine(v);
    const launch = launchLine(v);
    if (takes && v.draw) {
      // Credit held in FD ends first: the bill's figures leave it out.
      const ends = v.launch && creditHeld(v) ? ` ${FEES.dueCreditEnds}` : "";
      return { head, lines: [`${FEES.comingCash(usdc(v.draw.usd), when, left)}${ends} ${takes} ${!billCovered(v) ? shortLine(v) : launch ? FEES.coveredLaunch : FEES.coveredNow}`, ...more(v)] };
    }
    if (launch) {
      return { head, lines: [`${FEES.comingLaunch(usdc(n.usd), fdLater(v, n.fd), when, left, launch)} ${FEES.launchStop}`] };
    }
    return { head, lines: [v.state === "coming" ? FEES.coming(usdc(n.usd), fdLater(v, n.fd), when, left, creditHeld(v)) : FEES.dueSoon(usdc(n.usd), fdLater(v, n.fd), when), ...more(v)] };
  }
  if (v.state === "stopped" && n && v.windUp) return { head: v.barred ? FEES.windUpHeadBarred : FEES.windUpHead, lines: [windUpLines(v).due, ...(windUpLines(v).starts ? [windUpLines(v).starts!] : [])] };
  if (v.state === "stopped" && n) {
    const closes = closesLine(v);
    return { head: FEES.stoppedHead, lines: [FEES.stoppedCost(usdc(n.usd), fdPay(n.fd)), ...(closes ? [closes] : [])] };
  }
  if (v.state === "closed") return { head: FEES.closedHead(name), lines: [closedLine(v)] };
  return { head: "", lines: [] };
}
/** A week ahead is priced on today's trucks; where the week's most is more, the band says what that leaves due (not where no week ahead can cover the bill). */
const more = (v: FeeView): string[] => (!v.launch && v.bill && v.bill.peak.usd > v.bill.today.usd + 0.005 ? [FEES.aheadOnToday] : []);

/** The sheet's words, in the order it draws them: `first` above its buttons, `then` under them, and `folds`, the long parts, each under its head. */
export interface SheetWords {
  head: string;
  first: string[];
  then: string[];
  folds: { title: string; lines: string[] }[];
}

/**
 * The sheet of a stop or a closing: the price of starting again and what the press takes come first, then the buttons, then
 * what midnight does and the closing day; what is stopped, what still runs and what a close takes are its folds. Closed:
 * the way back and its price first, then what the wind-up takes, the brokerage's part and what the company comes back with.
 */
export function sheetWords(v: FeeView, name: string, broker: boolean): SheetWords {
  const w = S.game!.w;
  const { head, lines } = noticeWords(v, name);
  const bro = brokerageAt(w, v.carrier);
  const broLine = bro ? [brokerLine(v, bro)] : [];
  const some = (x: (string | null)[]): string[] => x.filter((l): l is string => l !== null);
  if (v.state === "stopped") {
    const pay = payWays(w)[0]!;
    const plan = billPay(w, v, pay);
    if (v.windUp) return { head, first: some([...lines, plan && plan.why === null ? payHow(v, plan, pay) : null]), then: [windUpLines(v).left, windUpLines(v).next], folds: [] };
    if (!v.next) return { head, first: lines, then: [], folds: [] };
    return {
      head,
      first: some([lines[0]!, plan && plan.why === null ? payHow(v, plan, pay) : null]),
      then: some([tonightLine(v), closesLine(v)]),
      folds: [
        { title: FEES.foldStopped, lines: [FEES.stoppedWhat(broker), ...(ownsPlaces(w, v.carrier) ? [FEES.stoppedPlaces] : []), ...broLine] },
        { title: FEES.foldRuns, lines: [FEES.stoppedRuns] },
        { title: FEES.foldClose, lines: closeLines(v) },
      ],
    };
  }
  const pay = payWays(w)[0]!;
  const plan = v.comeback?.now ? backPay(w, v, pay) : null;
  const both = plan !== null && plan.why === null && plan.fromUsd > 0 && plan.fromFd >= 0.005;
  const shut = feeIsShut(w, v);
  return {
    head,
    first: [...lines, ...(both ? [backHow(v, pay)!] : [])],
    then: some([plan?.why ? `${plan.why} ${backStaysLine(v)}` : null, FEES.closedWhat]),
    folds: [
      { title: shut ? FEES.foldLost : FEES.foldTakes, lines: [...some([shut ? FEES.closedForfeited(...forfeitShares()) : closedForfeitLine(v)]), ...broLine] },
      ...(v.comeback ? [{ title: FEES.foldBack, lines: [...heldLines(v), ...backWithLines(v)] }] : []),
    ],
  };
}

/** The opening auction's FD kept for the way back, with the day it is kept until; none where nothing is held or it can't come back. */
function heldLines(v: FeeView): string[] {
  const kept = v.comeback ? heldForBack(S.game!.w, v.carrier) : null;
  return kept ? [FEES.closedHeld(fdc(kept.fd), kept.until === null ? null : weekdayDate(kept.until))] : [];
}

/** A closed company's one line: the way back's price and when it opens (backWait), or that it can't come back. */
export function closedLine(v: FeeView): string {
  const w = S.game!.w;
  const fee = w.cfg.token.fees.comebackUsd;
  const b = v.comeback;
  const wait = backWait(w, v);
  if (!b || !wait) return FEES.closedBarred;
  if (wait.kind === "trucks") return FEES.closedWindingTrucks(usdc(b.usd), fdPay(b.fd), wait.trucks, wait.loads, wait.leased);
  if (wait.kind === "date") return FEES.closedWindingBack(usdc(b.usd), fdPay(b.fd), weekdayDate(wait.day), leftTo(wait.day * w.cfg.time.gameMinutesPerDay), wait.trucks, wait.loads, wait.leased);
  if (fromWalletOnly(w, v)) return fee > 0 ? FEES.closedBackWalletFee(usdc(b.usd), usdc(fee)) : FEES.closedBackWallet(usdc(b.usd));
  return fee > 0 ? FEES.closedBackFee(usdc(b.usd), fdPay(b.fd), usdc(fee)) : FEES.closedBack(usdc(b.usd), fdPay(b.fd));
}

/**
 * What the Fees page says of a closed company under its way back: that nothing but the way back can be done, what was
 * forfeited once it is shut, what is kept for it, and the brokerage wound up with it.
 */
export function closedLines(v: FeeView): string[] {
  const w = S.game!.w;
  const bro = brokerageAt(w, v.carrier);
  return [FEES.closedWhat, ...(feeIsShut(w, v) ? [FEES.closedForfeited(...forfeitShares())] : []), ...heldLines(v), ...(bro ? [brokerLine(v, bro)] : [])];
}

/** The owner's brokerage as a stop or a closing touches it: stopped with its carrier, wound up with it, shut, or barred. */
export function brokerLine(v: FeeView, bro: BrokerageAt): string {
  const staked = stakingOn(S.game!.w);
  if (v.state === "stopped") return FEES.brokerStopped(bro.name, bro.hold, bro.hasCash);
  if (!v.comeback) return FEES.brokerBarred(bro.name);
  // A bar that is over by the earliest day the carrier can come back holds nothing.
  const bar = typeof bro.bar !== "number" ? bro.bar : bro.bar > v.comeback.day ? weekdayDate(bro.bar) : null;
  return v.comeback.now ? FEES.brokerShut(bro.name, staked, bar) : FEES.brokerClosed(bro.name, bro.cashFd >= 0.5 ? fdc(bro.cashFd) : null, bro.openLoads, staked, bar);
}

/** What a closed company comes back with, and what it still owes (feeview.ts backWith). */
export function backWithLines(v: FeeView): string[] {
  const x = backWith(S.game!.w, v);
  const out = [FEES.backWith(leaseDepositOn(S.game!.w), oldSafetyDays(S.game!.w)), x.cashFd < -0.5 ? FEES.backOwes(fdc(-x.cashFd)) : FEES.backOwesNone];
  if (x.judgmentFd >= 0.5) out.push(FEES.backJudgment(fdc(x.judgmentFd)));
  if (x.paperFd >= 0.5) out.push(FEES.backPaper(fdc(x.paperFd)));
  if (x.heldBackFd >= 0.5) out.push(FEES.backHeldBack(fdc(x.heldBackFd)));
  return out;
}

/** The same said in the way back's ask, before it is paid: each debt that stays, with its figure. */
export function backOwesWords(v: FeeView): string {
  const x = backWith(S.game!.w, v);
  return FEES.backAskOwes([
    ...(x.cashFd <= -0.5 ? [FEES.backAskDebt(fdc(-x.cashFd))] : []),
    ...(x.judgmentFd >= 0.5 ? [FEES.backAskJudgment(fdc(x.judgmentFd))] : []),
    ...(x.paperFd >= 0.5 ? [FEES.backAskPaper(fdc(x.paperFd))] : []),
    ...(x.heldBackFd >= 0.5 ? [FEES.backAskHeld(fdc(x.heldBackFd))] : []),
  ]);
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

/** The band's state while it stands, with whether the bill is covered, else "": the laptop's deck measures again when it changes (Shell.tsx). */
export function feeBandState(): string {
  const g = S.game;
  const c = feeCompany();
  if (!g || !c || !SHOWN.includes(noticeState(g.w, c))) return "";
  const v = feeView(g.w, c);
  return v ? `${v.state}${billCovered(v) ? ":covered" : ""}` : "";
}

/** The look a state is drawn in: a bill close ahead that is covered stays calm; one that isn't stands out. */
export const feeLook = (v: FeeView): string => `fee-${v.state === "dueSoon" && billCovered(v) ? "coming" : v.state}`;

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
  const words = noticeWords(v, v.carrier.name);
  const loud = v.state === "stopped" || v.state === "closed";
  const pulse = typeof performance !== "undefined" && performance.now() - pulseAt < PULSE_MS;
  return (
    <>
      <div ref={box} class={cls("feeband", feeLook(v), pulse && "feepulse")} role={loud ? "alert" : "status"} aria-live={loud ? "assertive" : "polite"}>
        <div class="feetext">
          <b class="feehead">{words.head}</b>
          {words.lines.map((l) => (
            <span key={l} class="feeline">
              {l}
            </span>
          ))}
          {globalThis.__LANES_SERVER__ ? <span class="feeline">{PLAY.fees}</span> : null}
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
  const words = sheetWords(v, v.carrier.name, hasBrokerage());
  return (
    <div class="heroscrim feescrim" role="dialog" aria-label={v.state === "stopped" ? FEES.sheetStopped : FEES.sheetClosed} onClick={closeFeeSheet}>
      <div class={cls("herocard feesheet", `fee-${v.state}`)} onClick={(ev) => ev.stopPropagation()}>
        <div class="row backhead">
          <BackButton kind="close" onBack={closeFeeSheet} />
          <strong class="grow feehead">{words.head}</strong>
          <HelpQ id="fees.sheet" />
        </div>
        <HelpNote id="fees.sheet" />
        {words.first.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {globalThis.__LANES_SERVER__ && (v.state === "stopped" || v.comeback) ? <p>{PLAY.fees}</p> : null}
        <PayButtons v={v} sheet />
        <PayShort v={v} pay={payWays(g.w)[0]!} />
        {words.then.map((l) => (
          <p key={l} class="small">
            {l}
          </p>
        ))}
        <MoneyFrom onGo={closeFeeSheet} />
        {words.folds.map((f) => (
          <details key={f.title} class="fold feefold" open={!isPhoneNow()}>
            <summary class="tap40" {...help("fees.fold")}>
              {f.title}
            </summary>
            {f.lines.map((l) => (
              <p key={l} class="small">
                {l}
              </p>
            ))}
          </details>
        ))}
      </div>
    </div>
  );
}

/** Under a shut pay button: why it can't be paid now, and that money can still come. Nothing where it can be paid. */
export function PayShort({ v, pay }: { v: FeeView; pay: "fd" | "usd" }): JSX.Element | null {
  const why = billPay(S.game!.w, v, pay)?.why ?? null;
  return why ? (
    <p class="small">
      {why}
      {v.windUp ? "" : ` ${FEES.payShort}`}
    </p>
  ) : null;
}

// --- Where the money can come from ------------------------------------------------------------------------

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

/** The day a place's money lands, as said: "as Fri Mar 3 begins". */
const landsOn = (day: number | null): string => (day === null ? "" : FEES.fromDay(weekdayDate(day)));

/**
 * Whether money landing as `day` begins comes too late, in words: after the bill it is for, or after the midnight the
 * company closes. What lands as a day begins is there before that midnight's fees, so with bills taken from cash the day
 * itself is in time; paid by a press, it has to land a day sooner.
 */
function lateWords(v: FeeView, day: number | null): string | null {
  const by = v.state === "stopped" ? v.closeDay : (v.next?.day ?? null);
  if (by === null || day === null || (fromCash(v) ? day <= by : day < by)) return null;
  return FEES.tooLate[v.state === "stopped" ? "close" : "bill"]!;
}

/** What a place would bring, in words; every FD figure by the fees' one rule (feeview.ts fdc). */
function sourceWords(s: Source, v: FeeView): string {
  const w = S.game!.w;
  const late = lateWords(v, s.day);
  const timed = (words: string) => (late ? FEES.fromLate(words, late) : words);
  switch (s.key) {
    case "reserve":
      return timed(FEES.fromReserve(fdc(s.fd), landsOn(s.day)));
    case "reserveComing":
      return timed(FEES.fromComing(fdc(s.fd), landsOn(s.day)));
    case "stakeComing":
    case "poolsComing":
      return timed(FEES.fromSoonest(fdc(s.fd), landsOn(s.day)));
    case "invoices":
      return FEES.fromInvoices(fdc(s.fd), s.count);
    case "cashouts":
      return FEES.fromCashouts(fdc(s.fd), pct(w.cfg.token.bridge.cancelBurn));
    case "buy":
      return FEES.fromBuy(usdc(s.usd));
    case "stake":
      return FEES.fromStake(fdc(s.fd), landsOn(s.day), late, fdc(s.nowFd), pct(w.cfg.token.staking.instantHaircut));
    case "finance":
      return FEES.fromFinance(fdc(s.fd));
    case "pool":
      return timed(FEES.fromPool(fdc(s.fd), landsOn(s.day)));
    case "airdrop":
      return (s.queued ? FEES.fromAirdropQueued : FEES.fromAirdrop)(fdc(s.fd), pct(1 - w.cfg.token.airdrop.instantClaimHaircut));
    case "brokerage":
      return FEES.fromBrokerage(fdc(s.fd));
  }
}

/**
 * Where the money for a fee can come from (feeview.ts moneySources), while the company is stopped or short of a bill close
 * ahead: one row a place, with what it would bring and a button to the screen that does it where the page has one; a place
 * that would bring nothing is left out. On the stopped sheet and the Fees page. `onGo`: what the sheet does first (it
 * closes).
 */
export function MoneyFrom({ onGo, id }: { onGo?: () => void; id?: string }): JSX.Element | null {
  useData();
  const g = S.game;
  const c = feeCompany();
  const v = g && c ? feeView(g.w, c) : null;
  if (v?.funds && moneyShown(v)) return <WindFrom u={v.funds} usd={v.walletUsd} id={id} />;
  if (!g || !c || !v || !needsMoney(v)) return null;
  const rows = moneySources(g.w, c);
  // Enough already, in FD or with the wallet's dollars: the fee needs nothing raised first.
  const stopped = v.state === "stopped";
  const covered = stopped && payWays(g.w).some((p) => billPay(g.w, v, p)?.why === null);
  const lead = covered ? FEES.fromCovered(rows.length > 0) : rows.length ? (stopped ? FEES.fromLead : FEES.fromLeadNext) : FEES.fromNone(g.w.cfg.token.payment.enabled, g.w.cfg.token.payment.cashNow.enabled, hasBrokerage());
  return (
    <div class="feefrom" id={id}>
      <p class="label">{FEES.fromHead}</p>
      <p class="small">{lead}</p>
      {rows.length ? (
        <ul class="feefromlist">
          {rows.map((s) => (
            <li key={`${s.key}${s.line ?? ""}`} class="row feefromrow">
              <span class="grow small">
                <b>{(s.line && FEES.pool[s.line]) || FEES.from[s.key]}</b> <span class="muted">{sourceWords(s, v)}</span>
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

/** Whether the page and the sheet list where a fee's money comes from: while the cash is short (needsMoney), and all through a wind-up that still has a fee to pay. */
export const moneyShown = (v: FeeView): boolean => needsMoney(v) || (v.windUp && (v.state === "stopped" || !v.barred));

/** The same in a wind-up (the engine's feeWindUpFunds): what the brokerage may pay, what is kept back from that, or why it can't pay; and the wallet's dollars. Nothing here is moved, so no buttons. */
function WindFrom({ u, usd, id }: { u: NonNullable<FeeView["funds"]>; usd: number; id?: string }): JSX.Element {
  const bro = u.brokerageId !== null;
  const hold = brokerHold(u.held);
  return (
    <div class="feefrom" id={id}>
      <p class="label">{FEES.fromHead}</p>
      <p class="small">{FEES.windFromLead(bro)}</p>
      <ul class="feefromlist">
        {bro ? (
          <li class="row feefromrow">
            <span class="grow small">
              <b>{u.name}</b> <span class="muted">{hold ? FEES.windFromHeld(hold) : FEES.windFromBroCash(fdPay(u.fd))}</span>
            </span>
          </li>
        ) : null}
        {bro && u.keptFd >= 0.5 ? (
          <li class="small muted">{FEES.windFromKept(fdc(u.keptFd))}</li>
        ) : null}
        <li class="row feefromrow">
          <span class="grow small">
            <b>{FEES.from.buy}</b> <span class="muted">{usdc(usd)}</span>
          </span>
        </li>
      </ul>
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

let seen: { w: World; co: number; state: NoticeState; short: boolean; wind: boolean; t: number; at: number } | null = null;
onWorldReset(() => {
  seen = null;
  sheet = null;
  feesFrom = null;
});

/** How a bill is paid, beside one still to come: with the token's launch first, what that ends; else by credit and cash, or by a press. */
export const payWords = (v: FeeView): string => launchLine(v) ?? (fromCash(v) ? FEES.paidCash : FEES.paidHow);

const feedWindUp = (v: FeeView): string => FEES.feedWindUp(usdc(v.next?.usd ?? 0), broPays(v));

/** The feed's line for a change into `now` from `was` (null at a world's first look); null: nothing to say. */
function feedLine(v: FeeView | null, was: NoticeState | null, now: NoticeState): { text: string; cls: string } | null {
  if (!v) return null;
  const n = v.next;
  if (now === "calm") {
    // Paid in a wind-up: the payment's own event has said it (feeInWindUpLine), and the company isn't running.
    if (v.windUp) return null;
    if (was === "stopped") return { text: FEES.feedPaid, cls: "good" };
    if (was === "closed") return { text: FEES.feedBack(feeRules(S.game!.w).includedTrucks, v.live), cls: "good" };
    if (was === null && v.first && n && n.usd > 0.005) return { text: FEES.feedFirst(usdc(n.usd), weekdayDate(n.day), globalThis.__LANES_SERVER__ ? `${PLAY.fees} ${payWords(v)}` : payWords(v)), cls: "" };
    return null;
  }
  // A stop that ends with the next bill already close: that it runs again comes first.
  const paid = was === "stopped" ? `${FEES.feedPaid} ` : "";
  const takes = takesLine(v);
  const covered = billCovered(v);
  const launch = takes ? null : launchLine(v);
  if (launch && n && (now === "coming" || now === "dueSoon")) return { text: `${paid}${FEES.feedLaunch(usdc(n.usd), weekdayDate(n.day), launch)} ${FEES.launchStop}`, cls: now === "dueSoon" ? "warn" : paid ? "good" : "" };
  if (now === "coming" && n) return { text: paid + (takes && v.draw ? FEES.feedComingCash(usdc(v.draw.usd), weekdayDate(n.day), takes, covered) : FEES.feedComing(usdc(n.usd), weekdayDate(n.day), creditHeld(v))), cls: paid ? "good" : "" };
  if (now === "dueSoon" && n)
    return { text: paid + (takes && v.draw ? FEES.feedDueSoonCash(usdc(v.draw.usd), leftTo(n.dueT), takes, covered ? null : fdPay(v.lacksFd)) : FEES.feedDueSoon(usdc(n.usd), leftTo(n.dueT))), cls: covered ? (paid ? "good" : "") : "warn" };
  if (now === "stopped" && n) return v.windUp ? { text: feedWindUp(v), cls: "warn" } : { text: FEES.feedStopped(usdc(n.usd)), cls: "bad" };
  if (now === "closed") return { text: FEES.feedClosed(v.carrier.name), cls: "bad" };
  return null;
}

/**
 * Each frame (main.tsx observe), at most a few times a second while the game minute stands: the notice's state read; on a
 * change, one line in the feed, and the sheet once when it turns to stopped or closed. While a bill is close and taken from
 * cash, a cash that no longer covers it is said too, in the same line's place. A world's first look says where things
 * stand, once.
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
  const near = now === "coming" || now === "dueSoon";
  const v = near || now === "stopped" || now !== was ? feeView(s.w, c) : null;
  const short = near && v !== null && needsMoney(v);
  const wind = v?.windUp === true;
  const turned = !first && now === was && ((short && !seen!.short) || (wind && !seen!.wind));
  seen = { w: s.w, co: c.id, state: now, short, wind, t: s.w.t, at: now0 };
  titleMark((now === "dueSoon" && v !== null && !billCovered(v)) || (now === "stopped" && !wind));
  if (turned && v) {
    pushKeyed(s, "fees:state", wind ? feedWindUp(v) : FEES.feedShort(fdPay(v.lacksFd)), "warn");
    return;
  }
  if (now === was || now === "none") return;
  const line = feedLine(v, was, now);
  if (line) pushKeyed(s, "fees:state", line.text, line.cls);
  if (now === "stopped" || now === "closed") openFeeSheet(now);
  else if (sheet) closeFeeSheet();
}

/**
 * The feed's line for a bill taken from the company's cash at midnight (the feePaidFromCash event), kept in the carrier's
 * own lines: on the bill's day, what credit and cash paid; at a later midnight, the day the first of them fell due and how
 * many they were.
 */
export function feeFromCashLine(w: World, e: Extract<GameEvent, { kind: "feePaidFromCash" }>): string {
  if (e.dueDay >= dayOf(w.t, w.cfg)) return FEES.feedFromCash(usdc(e.usd), fdPay(e.fd), e.creditUsd > 0.005 ? usdc(e.creditUsd) : null);
  return FEES.feedFromCashLate(e.weeks, weekdayDate(e.dueDay), usdc(e.usd), fdPay(e.fd));
}

/** The feed's line for a fee paid by order in a wind-up (the feePaidInWindUp event): the bills due, or weeks ahead, and what paid it. */
export function feeInWindUpLine(w: World, e: Extract<GameEvent, { kind: "feePaidInWindUp" }>): string {
  const bro = e.brokerageId === null ? "" : (w.companies[e.brokerageId - 1]?.name ?? "");
  const how = FEES.windHow(e.fromBrokerageFd >= 0.005 ? fdPay(e.fromBrokerageFd) : null, bro, e.fromWalletUsd > 0.005 ? usdc(e.fromWalletUsd) : null);
  return (e.ahead ? FEES.feedAheadWind : FEES.feedPaidWind)(e.weeks, usdc(e.usd), how);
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
  (type) => {
    const g = S.game;
    const c = feeCompany();
    return g && c ? waitWords(g.w, c, type) : null;
  },
  (reason) => {
    const g = S.game;
    const c = feeCompany();
    const v = g && c ? feeView(g.w, c) : null;
    return v ? windWords(v, reason, null) : null;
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
  return s === "stopped" || s === "closed" || (s === "calm" && c.liquidatingSince !== null) ? feeShutWords(g.w, c, type) : null;
});

/**
 * At the head of a screen while the fees stop the company in view (Rack.tsx): one line saying its presses that start work
 * or spend money are shut, each with the reason a press would get, and the door to the Fees page at the part that
 * matters. On the brokerage's screens (`broker`) it says where the brokerage stands too: stopped with its carrier, or
 * wound up with it (sheetMore's brokerage line). While the company is wound up, not for unpaid fees, it stands on the
 * carrier's screens with nothing due too. Nothing while it runs, or with the fees off.
 */
export function FeeShutLine({ broker = false }: { broker?: boolean }): JSX.Element | null {
  useData();
  const g = S.game;
  const c = g?.player ?? null;
  if (!g || !c) return null;
  const s = noticeState(g.w, c);
  const v = s === "none" ? null : feeView(g.w, c);
  // Wound up with nothing due: the carrier's own presses still wait for its restart; the brokerage's don't.
  const wind = v?.windUp === true && s !== "stopped" && c.role !== "broker" && !broker;
  if (s !== "stopped" && s !== "closed" && !wind) return null;
  const bro = broker && v ? brokerageAt(g.w, v.carrier) : null;
  const broLine = !bro || !v || v.windUp ? null : brokerLine(v, bro);
  return (
    <div class={cls("feeshut", wind ? "fee-stopped" : `fee-${s}`)} role="note">
      <p class="small grow">
        {v && broker ? <b class="feehead">{noticeWords(v, v.carrier.name).head} </b> : null}
        {s === "closed" ? FEES.shutClosed : c.role === "broker" ? FEES.shutBroker : v?.windUp ? (v.barred ? FEES.windUpBarred : wind ? FEES.shutWindUpPaid : FEES.shutWindUp) : FEES.shutStopped}
        {broLine ? ` ${broLine}` : ""}
      </p>
      <Btn sm help="fees.see" onClick={() => openFees(v ? partFor(v) : undefined)}>
        {FEES.seeFees}
      </Btn>
    </div>
  );
}

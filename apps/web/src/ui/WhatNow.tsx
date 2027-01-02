import { answerTab, screenWindow } from "../screenwindows.js";
import { Window } from "./Window.js";
import type { JSX } from "preact";
import { emptyMiles, ownerDrawFd, type Company, type Truck, type World } from "@lanes/engine";
import { FEES } from "../copy-fees.js";
import { backPay, billPay, feeView, payWays, usdc } from "../feeview.js";
import { backStaysLine, closedLine, openFees, partFor, payHow } from "./FeeNotice.js";
import { NEEDS, NOW } from "../copy.js";
import { PENDING } from "../copy-pending.js";
import { cureBinds, cureWords, debtStop, loanCure } from "../ruleslines.js";
import { openFinanceAt } from "./panels/Finance.js";
import { loanRows } from "../finance.js";
import { seatBack, sendHomePriced, waysOut } from "../logic.js";
import { exitButton, exitLine, takeExit } from "./WaysOut.js";
import { fdFull, hhmm, pct, shortDate, plural } from "../format.js";
import { GAME_CONFIG } from "../game.js";
import { freeDriverFor, nextAction, type NextAction } from "../nextstep.js";
import { act, bumpData, isPhone, me, S, selectTruck, setTab, truckNo } from "../state.js";
import { TAB_NAME, tabOpen, type Tab } from "../tabs.js";
import { moving } from "../motion.js";
import { skippedSteps, stepDo, stepText, walkSteps } from "../walkthrough.js";
import { Btn } from "./bits.js";
import { chipPair, loadFor } from "../board.js";
import { Julia } from "./Walkthrough.js";
import { kindInView } from "../companies.js";
import { leaseMinFor } from "../ledger.js";
import { leasedNo, orderedFirstTruck } from "../figures.js";
import { WINDOWS } from "../copy-windows.js";
import { FIXES } from "../copy-fixes.js";
import { aboutFd } from "../brokersignal.js";
import { emptyRun } from "../rolling.js";
import { askFigures, askLines, homeNoDrive, spanLabel, whenAt } from "../windowsui.js";
import { exitHomeTap, homeDaysOf, homeTap, returnLeaseOpens, returnLeaseTap, runTap, type TapAsk } from "../sitsui.js";
import { TwoTap } from "./SitsUI.js";
import { liquidatingCallBackLine } from "../owedui.js";

/**
 * What now? (specs/guidance.md section 1, guidance-ux.md section 1): a chip in Julia's caption, in its own button row, on
 * every screen; a tap answers with one action, one reason in this company's figures and one button, in the caption's
 * place (one caption, one portrait), until the player acts, taps Not now or changes tabs. An amber dot on the chip says a
 * rule above the walkthrough's step (danger, something waiting, an idle truck that could earn) outranks it; a state, not
 * a line, so it survives Quiet. Asked, so it skips quiet time.
 */

/** The answer now, fed the last hand bid that lost (rule 2's "a better load beside it"), while its result is up. */
function currentAction(w: World, c: Company): NextAction {
  const r = S.result;
  return nextAction(GAME_CONFIG, w, c, r && !r.won ? (r.lost ?? null) : null, skippedSteps(S.onboard.seen, w, c), (tab) => tabOpen(tab, w, c), S.hintsSeen);
}

/** Ask What now? (the chip, the "?" key, the explain sheet's foot, the debt milestone). */
export function askWhatNow(): void {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || kindInView(g) === "brokerage") return;
  S.whatNow = { a: currentAction(g.w, c), tab: S.tab };
  if (isPhone() && S.sheet === "strip") S.sheet = "half";
  bumpData();
}

/** The chip, for the caption's button row. */
export function WhatNowChip(): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c) return null;
  const now = currentAction(g.w, c);
  // The dot: an answer in a tier above the walkthrough's step (client batch 8a item 59: tiers 1 to 5 outrank step 6).
  const dot = now.rule >= 1 && now.rule <= 5 && walkSteps(GAME_CONFIG).some((s) => !s.done(g.w, c));
  return (
    <Btn sm class="whatnowchip tap40" onClick={askWhatNow} help="now.chip" label={NOW.chip}>
      {NOW.chip}
      {dot ? <span class="amberdot" aria-hidden="true" /> : null}
    </Btn>
  );
}

/** The answer, in the caption's place, while one is asked on this tab; null otherwise. */
export function WhatNowAnswer(): JSX.Element | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c) return null;
  // The answer belongs to the tab it was asked on.
  if (S.whatNow && S.whatNow.tab !== S.tab) S.whatNow = null;
  if (!S.whatNow) return null;
  const now = currentAction(g.w, c);
  const close = () => {
    S.whatNow = null;
    bumpData();
  };
  // If the world moved and the action is no longer the one to take, say so; never a stale action.
  const shown = answerShown(S.whatNow.a, now);
  if (!shown) {
    return (
      <div class="caption whatnow">
        <Julia mood="idle" size={64} />
        <span class="small">{NOW.stale}</span>
        <Btn sm help="now.again" onClick={askWhatNow}>
          {NOW.chip}
        </Btn>
      </div>
    );
  }
  const view = words(shown);
  // The menu system §3: the answer carries a 64 × 36 crop of the window of the screen it leads to.
  const to = answerTab(shown.kind);
  const crop = to ? screenWindow(to, g.w, null, false) : null;
  return (
    <div class="caption whatnow">
      <Julia mood="point" size={64} />
      <div class="stack">
        {crop ? <Window key={crop.name} name={crop.name} night={crop.night} fallback={crop.fallback} class="crop" /> : null}
        <b class={view.red ? "bad" : ""}>{view.action}</b>
        <span class="small">{view.reason}</span>
        <div class="row">
          <AnswerButton view={view} done={close} />
          {view.button !== NOW.calmButton ? (
            <Btn sm ghost help="now.notNow" onClick={close}>
              {NOW.notNow}
            </Btn>
          ) : null}
        </div>
      </div>
    </div>
  );
}

/**
 * An answer's words and its one button. Page batch P10, item 1: `tap`, for a button that sends a truck home empty on one tap
 * (the home-due "Send home"; a stranded truck's run home), the truck and its confirm: the first tap opens P9's row in the
 * button's place (ui/SitsUI.tsx TwoTap), and the row's action does `go`.
 */
// Page batch P14, item 9: `noButton`, an answer that offers no button now (a lease inside its minimum term).
export type Words = { action: string; reason: string; button: string; go: () => void; red?: boolean; tap?: { t: Truck; x: TapAsk }; noButton?: boolean };

/** What now?'s top answer now, for the return card's last row (R21). */
export function whatNowWords(): Words | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || kindInView(g) === "brokerage") return null;
  return words(currentAction(g.w, c));
}

/** The words of any of its answers, for the company in view. */
export const answerWords = (a: NextAction): Words => words(a);

/**
 * The answer to show for one asked earlier: today's, while it's still the same answer; null once it isn't. Client batch
 * 8a item 3 (QA): the words were the asked answer's, so an "ordered" answer kept its old day count; they follow the day.
 */
export function answerShown(asked: NextAction, now: NextAction): NextAction | null {
  return same(asked, now) ? now : null;
}

/** The same answer, still the one to give: the same rule and kind, about the same truck or load. */
function same(a: NextAction, b: NextAction): boolean {
  if (a.kind !== b.kind) return false;
  if ("loadId" in a && "loadId" in b && a.loadId !== b.loadId) return false;
  if ("truckId" in a && "truckId" in b && a.truckId !== b.truckId) return false;
  return true;
}

const fd = (x: number): string => fdFull(x);
const when = (min: number): string => {
  const h = Math.max(0, (min - S.game!.w.t) / 60);
  return h < 24 ? `${Math.max(1, Math.round(h))} h` : plural(Math.round(h / 24), "day");
};
/** A truck's card on the Truck tab (client batch W: a load booked or under way isn't on the board). */
const showTruck = (truckId: number) => {
  selectTruck(truckId);
  setTab("fleet");
};

export const openLoadOf = (truckId: number, loadId: number) => {
  selectTruck(truckId);
  S.openLoad = loadId;
  if (isPhone()) S.sheet = "full";
  setTab("loads");
};

/** The writer's strings for an answer, and what its button does. */
function words(a: NextAction): Words {
  const g = S.game!;
  const w = g.w;
  const c = me();
  const place = (i: number) => w.net.places[i]!.name;
  const load = (id: number) => w.loads.get(id);
  switch (a.kind) {
    case "liquidating": {
      // Page batch P32, item D: and, where the reader gives a figure, the capital its restart can call back (insolvency.capitalCallBack).
      const back = liquidatingCallBackLine(w, c);
      // Barred for good: no restart, so no day and nothing for one to call back.
      return { action: NOW.liquidatingAction, reason: a.restartDay === null ? NOW.liquidatingBarred : `${NOW.liquidatingReason(shortDate(a.restartDay))}${back ? ` ${back}` : ""}`, button: NOW.liquidatingButton, go: () => ((S.guidePage = "broke"), setTab("guide")) };
    }
    // token.fees: a bill unpaid, paid on the Fees page; where nothing it holds covers it, the places money can come from.
    case "feeDue": {
      const v = feeView(w, c)!;
      const plans = payWays(w).map((way) => ({ way, p: billPay(w, v, way)! }));
      const ok = plans.find((x) => x.p.why === null);
      const { way, p } = ok ?? plans[0]!;
      // In debt too: the weekly checks run on while the company is stopped.
      const debt = a.debt.n > 0 ? ` ${NOW.dangerReason(a.debt.n, a.debt.of, shortDate(a.debt.nextDay))}` : a.debt.under ? ` ${NOW.dangerWarn(shortDate(a.debt.nextDay), fd(a.debt.shortFd))}` : "";
      return { red: true, action: (ok ? FEES.nowPay : FEES.nowRaise)(usdc(p.usd)), reason: `${ok ? FEES.nowPayWhy(payHow(v, p, way)) : FEES.nowRaiseWhy(p.why!)}${debt}`, button: FEES.seeFees, go: () => openFees(ok ? "bill" : partFor(v)) };
    }
    // A company closed for unpaid fees comes back only by its comeback, on the Fees page.
    case "feeClosed": {
      const v = feeView(w, c)!;
      const why = v.comeback?.now ? (backPay(w, v, payWays(w)[0]!)?.why ?? null) : null;
      return { action: v.comeback?.now ? FEES.nowBack(c.name) : NOW.feesClosedAction, reason: `${closedLine(v)}${why ? ` ${why} ${backStaysLine(v)}` : ""}`, button: FEES.seeFees, go: () => openFees("back") };
    }
    case "danger": {
      // The player round of 2026-11-24 (item 9): what the next check needs for the count to stop, in figures that add up.
      const stop = debtStop(w, c);
      const reason = `${a.debt.n > 0 ? NOW.dangerReason(a.debt.n, a.debt.of, shortDate(a.debt.nextDay)) : NOW.dangerWarn(shortDate(a.debt.nextDay), fd(a.debt.shortFd))}${stop ? ` ${stop.lines.join(" ")}` : ""}`;
      const l = a.lever;
      if (l?.kind === "book") return { red: true, action: NOW.bookAction(truckNo(l.truckId)), reason, button: NOW.bookButton, go: () => openLoadOf(l.truckId, l.loadId) };
      if (l?.kind === "hold") return { red: true, action: NOW.holdAction(fd(-w.cfg.insolvency.debtLimitFd), shortDate(l.day)), reason, button: NOW.holdButton, go: () => setTab("money") };
      if (l?.kind === "cash")
        return {
          red: true,
          action: NOW.cashAction(shortDate(l.byDay)),
          reason: `${reason} ${l.contract ? NOW.cashReason2(fd(l.landsFd), fd(l.feeFd)) : NOW.cashReason2Spot(fd(l.landsFd), fd(l.feeFd))}`,
          button: NOW.cashButton,
          go: () => {
            S.cashPlan = l.invoiceIds;
            setTab("money");
          },
        };
      if (l?.kind === "collect")
        return {
          red: true,
          action: NOW.collectAction,
          reason: `${reason} ${NOW.collectReason2(fd(l.owedFd), shortDate(l.byDay))}${l.quickPayOpen ? ` ${NOW.collectQuick(pct(w.cfg.token.payment.quickPayPct))}` : ""}`,
          button: NOW.collectButton,
          go: () => setTab("finance"),
        };
      // Page batch P11, item 1: returning the lease can't be undone: P9's second tap, the row with the engine's effects.
      if (l?.kind === "lease") {
        const lt = w.trucks[l.truckId - 1]!;
        // Page batch P14, item 9: inside the lease's minimum term the engine refuses the return (capacity.ts returnLease):
        // the answer gives the day it opens (returnLeaseOpens) and no button.
        const opens = returnLeaseOpens(w, lt);
        if (opens) return { red: true, action: NOW.leaseAction(truckNo(l.truckId)), reason: `${reason} ${NOW.leaseReason2(fd(leaseMinFor(w, lt)))} ${opens}`, button: NOW.leaseButton, go: () => {}, noButton: true };
        return { red: true, action: NOW.leaseAction(truckNo(l.truckId)), reason: `${reason} ${NOW.leaseReason2(fd(leaseMinFor(w, lt)))}`, button: NOW.leaseButton, go: () => act({ type: "return_lease", truckId: l.truckId }, NOW.leaseButton), tap: { t: lt, x: { ...returnLeaseTap(w, lt), key: "now:lease:return" } } };
      }
      if (l?.kind === "sell") return { red: true, action: NOW.sellAction(truckNo(l.truckId)), reason: `${reason} ${NOW.sellReason2(fd(l.valueFd), fd(a.debt.shortFd))}`, button: NOW.sellButton, go: () => setTab("fleet") };
      return { red: true, action: NOW.noneAction, reason, button: NOW.noneButton, go: () => setTab("guide") };
    }
    case "tender": {
      const shipper = a.shipperId ? (w.companies[a.shipperId - 1]?.name ?? "") : "";
      return { action: NOW.tenderAction(shipper || "A shipper"), reason: NOW.tenderReason(hhmm(a.untilMin)), button: NOW.tenderButton, go: () => setTab("fleet") };
    }
    case "driver": {
      // QA's 0.24.1 replay, fail 3: a parked truck with no driver; with a free driver standing by it, back in it goes.
      const n = truckNo(a.truckId);
      const tk = w.trucks[a.truckId - 1]!;
      const at = w.net.places[tk.place]!.name;
      if (a.freeId) {
        // Its own driver first, as off sale does (the page's record of the crew it listed with).
        const s = freeDriverFor(w, w.companies[tk.companyId - 1]!, tk, S.listedCrew.get(a.truckId), S.lastDriver.get(a.truckId)) ?? w.staff[a.freeId - 1]!;
        const reason = s.owner ? PENDING.seatBackOwnerReason(n, at) : PENDING.seatBackReason(s.name, n, at, w.cfg.labor.morale.unseatedWeeks);
        return { action: PENDING.seatBackAction(s.owner ? "yourself" : s.name, n), reason, button: PENDING.seatBackButton, go: () => seatBack(a.truckId, s.id, PENDING.offSaleBack(n, s.owner ? "you" : s.name)) };
      }
      if (a.parked) return { action: NOW.driverAction(n), reason: PENDING.parkedNoDriver(n, at), button: NOW.driverButton, go: () => setTab("staff") };
      // "Has gone" only for a driver this page saw drive the truck; a truck nobody has driven reads differently (QA).
      const gone = S.lastDriver.get(a.truckId);
      return { action: NOW.driverAction(truckNo(a.truckId)), reason: gone ? NOW.driverReason(gone) : NOW.driverReasonNone(truckNo(a.truckId)), button: NOW.driverButton, go: () => setTab("staff") };
    }
    case "parkedCrew": {
      const s = w.staff[a.staffId - 1]!;
      return { action: PENDING.parkedCrewAction(truckNo(a.truckId)), reason: PENDING.parkedCrewReason(s.name, w.cfg.labor.morale.unseatedWeeks), button: PENDING.seatBackButton, go: () => act({ type: "unpark_truck", truckId: a.truckId }, PENDING.offSaleBack(truckNo(a.truckId), s.name)) };
    }
    case "loanCure": {
      // Page batch P31, item A: the sum, the day and what happens otherwise; the button opens the loan's card on Finance.
      const cure = loanCure(w, a.loanId);
      if (!cure) return { action: NOW.stale, reason: "", button: PENDING.cureNowButton, go: () => openFinanceAt("fin-default") };
      const v = cureWords(w, cure, truckNo);
      return { red: true, action: PENDING.cureNowAction(v.due, v.day, v.truck), reason: PENDING.cureNowReason(v.owed, v.fee, v.otherwise), button: PENDING.cureNowButton, go: () => openFinanceAt("fin-default") };
    }
    case "loanDefault": {
      const n = a.truckId ? truckNo(a.truckId) : null;
      // Item 9: with other loans due the same day, the payment in the day's whole; in debt, what the check needs.
      const others = loanRows(w, c).filter((l) => !(l.kind === "purchase" && l.id === a.loanId));
      const all = a.paymentFd + others.reduce((s, l) => s + l.weeklyFd, 0);
      const stop = debtStop(w, c);
      const reason = [others.length ? PENDING.loanDefaultAll(fd(a.paymentFd), others.length, fd(all)) : PENDING.loanDefaultReason(fd(a.paymentFd), shortDate(a.day)), ...(stop ? stop.lines.slice(0, 1) : [])].join(" ");
      return { red: true, action: (cureBinds(w, c) ? PENDING.loanDefaultActionCure : PENDING.loanDefaultAction)(a.missed, n, shortDate(a.day)), reason, button: PENDING.loanDefaultButton, go: () => setTab("money") };
    }
    case "homeDue": {
      const l = a.loadId !== null ? load(a.loadId) : undefined;
      const home = w.net.hubs[c.homeHub]!.name;
      const t = w.trucks[a.truckId - 1]!;
      return {
        action: `${PENDING.lostForTruck(truckNo(a.truckId), PENDING.homeDueAction(shortDate(a.day), a.days))}`,
        // labor.homeNeedsDispatcher (the director's ruling 3): with no load toward home, nobody drives it home but the player.
        reason: !l && homeNoDrive(w, c) ? WINDOWS.homeDueNoDrive(home, !!t.driverId && w.staff[t.driverId - 1]!.owner) : PENDING.homeDueReason(home, l ? `${place(l.originPlace)} to ${place(l.destPlace)}, ${fd(a.profitFd)} FD over break-even` : null),
        button: PENDING.homeDueButton(!!l),
        go: () => (l ? openLoadOf(a.truckId, l.id) : t.status === "idle" ? sendHomePriced(t) : setTab("fleet")),
        // Page batch P10, item 1: "Send home" on an idle truck runs it home empty for days off (send_home): a second tap.
        ...(!l && t.status === "idle" ? { tap: { t, x: homeTap(w, c, t, "days", homeDaysOf(w, c)) } } : {}),
      };
    }
    // Client batch W (the director's §3 and §4): the breakdown's ask in her figures, once windows are on.
    case "atRisk": {
      const l = load(a.loadId);
      const ask = l ? askFigures(w, l) : null;
      if (ask) {
        const lines = askLines(w, ask, truckNo(a.truckId));
        return { red: true, action: lines[0]!, reason: lines.slice(1).join(" "), button: PENDING.atRiskButton, go: () => showTruck(a.truckId) };
      }
      return { red: true, action: PENDING.atRiskAction(truckNo(a.truckId)), reason: PENDING.atRiskReason(fd(a.claimFd), `${shortDate(Math.floor(a.byMin / 1440))} ${hhmm(a.byMin)}`), button: PENDING.atRiskButton, go: () => setTab("fleet") };
    }
    case "loadRisk":
      return { red: true, action: (a.end === "pickup" ? WINDOWS.riskPickup : WINDOWS.riskDelivery)(truckNo(a.truckId), whenAt(w, a.atMin), place(a.place), fd(Math.round(a.claimFd))), reason: "", button: WINDOWS.riskButton, go: () => showTruck(a.truckId) };
    case "waitLong":
      return { action: WINDOWS.waitingLong(truckNo(a.truckId), place(a.place), whenAt(w, a.readyMin), fd(Math.round(a.costPerDayFd))), reason: "", button: WINDOWS.riskButton, go: () => showTruck(a.truckId) };
    case "lateNote":
      return { action: WINDOWS.lateStatement(truckNo(a.truckId), spanLabel(a.lateMin), place(a.place), fd(Math.round(a.claimFd))), reason: "", button: WINDOWS.riskButton, go: () => showTruck(a.truckId) };
    case "waitNote":
      return { action: WINDOWS.waitingReady(truckNo(a.truckId), place(a.place), whenAt(w, a.readyMin)), reason: "", button: WINDOWS.riskButton, go: () => showTruck(a.truckId) };
    case "nextNote":
      return { action: WINDOWS.nextBooked(truckNo(a.truckId), whenAt(w, a.deliversMin), place(a.place), hhmm(a.pickupByMin)), reason: "", button: WINDOWS.riskButton, go: () => showTruck(a.truckId) };
    case "lost": {
      const l = load(a.loadId);
      // The sheet's own call (board.ts suggestBid): "Bid on" only where it suggests a bid, else "Book" (client batch 5).
      // Client batch 8a item 59: the follow-up names its truck.
      return { action: PENDING.lostForTruck(truckNo(a.truckId), (a.suggest !== null ? NOW.lostAction : PENDING.lostBookAction)(l ? place(l.originPlace) : "", l ? place(l.destPlace) : "")), reason: a.suggest !== null ? NOW.lostReason(a.clearsNear.toFixed(2), fd(a.profitFd)) : PENDING.lostBookReason(a.bookNow.toFixed(2), fd(a.profitBookFd)), button: NOW.lostButton, go: () => openLoadOf(a.truckId, a.loadId) };
    }
    case "idle": {
      const l = load(a.loadId);
      const t = w.trucks[a.truckId - 1]!;
      return {
        // The sheet's own call (board.ts suggestBid): "Bid on" only where it suggests a bid, else "Book" (client batch 4).
        action: (a.suggest !== null ? NOW.idleAction : PENDING.idleBookAction)(l ? place(l.originPlace) : "", l ? place(l.destPlace) : ""),
        reason: idleReason(w, a.truckId, a.profitFd, l ? loadFor(w, c, l).bookNow * l.miles : 0, l ? ownerDrawFd(w, t, l.miles + emptyMiles(w, c, t.place, l.originPlace)) : 0),
        button: NOW.idleButton,
        go: () => openLoadOf(a.truckId, a.loadId),
      };
    }
    case "handOver": {
      // §6: the run to the hand-over, priced as the engine drives it (rolling.ts emptyRun).
      const t = w.trucks[a.truckId - 1]!;
      const run = emptyRun(w, t, t.hub, a.hub);
      // Page batch P11, item 1: the run to the hand-over is an empty run: P9's second tap, the run's own figures (runTap).
      return { action: FIXES.handOverReady(w.net.hubs[a.hub]!.name, run.mi), reason: FIXES.handOverWhy(truckNo(t.id)), button: run.cash ? PENDING.handOverGoCash(run.fd, run.time) : FIXES.handOverGo(run.fd, run.time), go: () => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[a.hub]!.id }, FIXES.handOverSent), tap: { t, x: runTap(w, { hub: a.hub, mi: run.mi, fd: run.fd, cash: run.cash }, "now") } };
    }
    case "stranded": {
      const t = w.trucks[a.truckId - 1]!;
      const [first, next] = a.exits;
      const action = PENDING.strandedAction(truckNo(a.truckId), w.net.places[t.place]!.name);
      if (!first) return { action, reason: PENDING.strandedNone, button: NEEDS.waysOut, go: () => waysOut(t) };
      return {
        action,
        reason: `${PENDING.strandedReason(exitLine(w, first))}${next ? ` ${PENDING.strandedNext(exitLine(w, next))}` : ""}`,
        button: exitButton(w, first),
        go: () => takeExit(t, first),
        // Page batch P10, item 1: the run home ("Run home now, then keep working") takes a second tap, as on the Truck tab. Page batch
        // P11, item 1: a run to another town too (runTap).
        tap: { t, x: first.home ? exitHomeTap(w, first) : runTap(w, first, "now") },
      };
    }
    case "step": {
      const step = walkSteps(GAME_CONFIG, w.net.hubs[c.homeHub]?.name)[a.index]!;
      return { action: `${NOW.stepPrefix(a.index + 1, a.total)}${stepDo(step, w, c)}`, reason: stepText(step, w, c).why, button: NOW.stepButton(TAB_NAME[step.tab]), go: () => goStep(step.tab, step.id) };
    }
    case "factoringEnds":
      return { action: NOW.factoringEndsAction(shortDate(a.untilDay)), reason: NOW.factoringEndsReason(a.days), button: NOW.factoringEndsButton, go: () => openFinanceAt("fin-paid") };
    case "cushion":
      return { action: NOW.cushionAction, reason: NOW.cushionReason(a.weeks.toFixed(1)), button: NOW.cushionButton, go: () => setTab("money") };
    case "brokerOpening":
      // The director's players-first §2: once; See how opens the brokerage screen, and the hint isn't offered again.
      return {
        action: FIXES.hintBrokerAction(fd(aboutFd(a.costFd)), fd(w.cfg.brokerage.startCashFd)),
        reason: FIXES.hintBrokerReason,
        button: FIXES.hintBrokerButton,
        go: () => {
          S.hintsSeen.add("brokerOpening");
          setTab("brokerage");
        },
      };
    case "gap":
      return { action: (w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "owned") ? PENDING.gapActionNext : NOW.gapAction, reason: PENDING.gapReason(fdFull(a.gapFd)), button: NOW.gapButton, go: () => setTab("market") };
    case "ordered":
    {
      // Client batch 8b item 17: past its day, "ready since", with the leased truck's number and how the hand-over comes.
      const o = orderedFirstTruck(w, c);
      const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
      const swap = w.cfg.assets.swapAtNextIdle;
      return { action: PENDING.whatNowOrderedAction(a.days, o && o.dueDay < today ? shortDate(o.dueDay) : null, leasedNo(w, c), swap), reason: PENDING.whatNowOrderedReason(swap), button: NOW.gapButton, go: () => setTab("market") };
    }
    case "calm": {
      const e = a.event;
      const event = e.kind === "round" ? NOW.eventRound : e.kind === "monthClose" ? NOW.eventMonthClose : e.kind === "layer" ? NOW.eventLayer(e.layer === "businesses" ? "Businesses" : "Brokerage") : NOW.eventFactoring;
      return { action: NOW.calmAction, reason: NOW.calmReason(event, when(e.atMin)), button: NOW.calmButton, go: () => {} };
    }
    default:
      return { action: NOW.noneAction, reason: NOW.noneReason, button: NOW.noneButton, go: () => setTab("guide") };
  }
}

/**
 * Julia's next step while nothing else is said (What now?'s answer when it is a walkthrough step): its id, its words and its
 * button, so the strip says the step rather than shrinking to What now?. Null for any other answer.
 */
export function stepAnswer(): (Words & { id: string; tab: Tab }) | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || kindInView(g) === "brokerage") return null;
  const a = currentAction(g.w, c);
  if (a.kind !== "step") return null;
  const step = walkSteps(GAME_CONFIG, g.w.net.hubs[c.homeHub]?.name)[a.index];
  return step ? { ...words(a), id: step.id, tab: step.tab } : null;
}

/** What each step's "Go to" means on its own tab: the card it is about, scrolled to and marked when the player is already there. */
export const STEP_TARGET: Partial<Record<string, string>> = {
  orders: ".card.dispatcher",
  haul: ".card.cockpit, [data-need^='truck:']",
  reload: ".card.cockpit, [data-need^='truck:']",
  maintenance: ".card.cockpit, [data-need^='truck:']",
  paid: ".delivered",
};
/** How long the card a step points at stays marked, in ms (page.html .stepmark). */
export const MARK_MS = 1600;

/**
 * A step's "Go to {tab}": opens its tab; already there (or once there), the card the step means comes into view, the sheet up
 * on a phone, and is marked for a moment. A step with no card of its own opens its tab at the top, as before.
 */
export function goStep(tab: Tab, id: string): void {
  const here = S.tab === tab;
  if (!here) setTab(tab);
  const sel = STEP_TARGET[id];
  if (!sel || typeof requestAnimationFrame === "undefined") return;
  if (isPhone()) S.sheet = "full";
  bumpData();
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(sel);
      if (!card) return;
      // The dispatcher's card folds its rules under one line: the step is about them, so the fold opens.
      const fold = card.querySelector<HTMLDetailsElement>("details.dispfold");
      if (fold && id === "orders") fold.open = true;
      card.scrollIntoView({ block: "start", behavior: moving() ? "smooth" : "auto" });
      card.classList.remove("stepmark");
      void card.offsetWidth;
      card.classList.add("stepmark");
      setTimeout(() => card.classList.remove("stepmark"), MARK_MS);
    }),
  );
}

/** Rule 3's reason (R14): the chip's pair whenever the lease holds part of the load, else the plain line; the owner's draw in its cash, as the chip's. */
function idleReason(w: World, truckId: number, profitFd: number, grossFd: number, drawFd: number): string {
  const t = w.trucks[truckId - 1]!;
  const p = chipPair(w, t, profitFd, grossFd, drawFd);
  if (p.held < 0.5) return NOW.idleReason(truckNo(truckId), w.net.places[t.place]!.name, fdFull(profitFd)); // the truck's town, as the strip says it (logic.ts truckWhere)
  // The owner's draw in the cash, said as the load page says it, so the sentence adds up (QA's replay: 2,109 over
  // break-even, 1,510 to cash now and 1,396 toward the truck, with the 797 draw unsaid).
  if ((p.draw ?? 0) >= 0.5) return PENDING.idleReasonHeldDraw(fdFull(p.profit), fdFull(Math.abs(p.cash)), p.cash < 0, fdFull(p.draw!), fdFull(p.held));
  return (p.cash < 0 ? NOW.idleReasonHeld : NOW.idleReasonHeldPlus)(fdFull(p.profit), fdFull(Math.abs(p.cash)), fdFull(p.held));
}

/**
 * The answer's button (What now?, the return card's last row): one tap does it, or, for an answer with a `tap` (page batch
 * P10, item 1), the first opens the confirm row in its place and the row's action does it. `done` closes the answer after.
 */
export function AnswerButton({ view, done }: { view: Words; done: () => void }): JSX.Element | null {
  const go = () => {
    view.go();
    done();
  };
  if (view.noButton) return null;
  if (!view.tap) {
    return (
      <Btn sm primary help="now.go" helpArg={view.button} onClick={go}>
        {view.button}
      </Btn>
    );
  }
  return (
    <TwoTap t={view.tap.t} x={view.tap.x} go={go}>
      {(tap) => (
        <Btn sm primary help="now.goAsk" helpArg={view.button} onClick={tap}>
          {view.button}
        </Btn>
      )}
    </TwoTap>
  );
}

import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { CashSeveral, InvoiceRows } from "./CashNow.js";
import { cashPlan, owedInAll } from "../../cashout.js";
import { MoveMoneyLink } from "./Brokerage.js";
import { airdropMostFd, auctionBidUsd, averagePriceUsd, companyAccount, depositCredit, fdPriceUsd, itemPriceUsd, lockedFd, sellableFd, tokenLive, type Company, type World } from "@lanes/engine";
import { cls, dateLabel, fd, fdDown, fdFull, fdUp, pct, shortDate, usd, weekdayDate } from "../../format.js";
import { CASHNOW, DEBT, FINANCE, MONEY, MONTH } from "../../copy.js";
import { fuelTaxSoFar, invoices, milesOf, perDiemRule, weekBills, weekCosts } from "../../ledger.js";
import { cureLine, loanArrearsLine, loanCures } from "../../ruleslines.js";
import { creditNextLine, FinanceLinks, openFinanceAt } from "./Finance.js";
import { Fig } from "../Explain.js";
import { cashDipAhead, cashPath, cushion, debtCountdown, paidOnDelivery } from "../../figures.js";
import { PENDING } from "../../copy-pending.js";
import { GUIDE_LABEL } from "../../copy.js";
import { iuliiaFirst } from "../../iuliia.js";
import { GAME_CONFIG } from "../../game.js";
import { act, bumpData, feed, markKey, me, S, setTab, truckNo, useData } from "../../state.js";
import { heldHow, heldTowardTruck, loanRows } from "../../finance.js";
import { PAYDAY } from "../../copy-payday.js";
import { FIXES } from "../../copy-fixes.js";
import { Btn, Card, Kv, Num, Panel, Sparkline } from "../bits.js";
import { help } from "../../helplines.js";
import { SHUT } from "../../help/office.js";
import { itemUsdShut } from "../../usdroom.js";
import { RankLine } from "./Ranks.js";
import { FeeCard } from "../FeeCard.js";
import { MONTH_TOP_DAYS, monthBridge, MonthReports, ThisWeekCard } from "../MonthReport.js";
import { closedMonths, idleFuelWeek, monthReport, shownReport } from "../../books.js";
import { depositWhole } from "../../board.js";
import { RESERVE } from "../../copy-reserve.js";
import { reserveCard, reserveDebtLine, reserveNeed } from "../../reserveui.js";
import { ReserveCardView, ReserveSheet, withdrawShort } from "../ReserveCard.js";
import { whenAt } from "../../windowsui.js";
import { leaseWeekPaid, weekClosesAt } from "../../sitsui.js";
import { heldBackFor, heldRowLine, type HeldRow } from "../../owedui.js";
import { biggestCost, goalDrift, goalMove, goalMoveLine, leftOf, ofGoal, toGoOf, nearerGoal, nextGoal, storeChoice, storedChoice, weekSoFar, type Goal } from "../../nexttruck.js";
import { Rig } from "../Loop.js";
import { DEVICE } from "../../copy-server.js";
import { owedHere, owedPart, paceHere, weekMoneyFrom } from "../../server/money.js";
import { sinceDate } from "../../server/notes.js";
import { CountedSince } from "../CountedSince.js";
import { openTruckRow } from "../FirstTruckCard.js";
import { NearGoals } from "../NearGoals.js";
import { exchangeWords, FdSale, FeeFileLine, PotLine } from "../FdSale.js";
import { CashKept, cashKept } from "../pro/CashKept.js";
import { TrialLast } from "../pro/TrialLast.js";

/** On a lease with no truck of its own, the lessor pays on delivery: nothing is ever owed (R25). */
const myTruckLeased = (w: World, c: Company): boolean => {
  const ts = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  return ts.length > 0 && ts.every((t) => t.lease === "npc");
};

const num = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value);

/**
 * Money as a ledger (specs/first-ten-minutes.md, S8): cash with its sparkline, what's owed and when, getting paid,
 * this week's costs and the company's standing; loans and the token under folds, closed until opened. The deposit
 * side of Equipment Finance is gone (the bible).
 */
/** The net-30 warning (the diaries, 2026-11-09): cash under zero ahead, before the invoices due land (figures.ts cashDipAhead). */
function Net30Line(): JSX.Element | null {
  const w = S.game!.w;
  const dip = cashDipAhead(w, me());
  if (!dip) return null;
  // With factoring or quick pay signed, the warning reads it and says so (figures.ts paidOnDelivery).
  const pod = paidOnDelivery(w, me());
  const paid = pod && pod.why !== "lease" ? pod : null;
  return (
    <p class="small warn net30">
      {PENDING.net30Warn(dateLabel(dip.day), fdFull(dip.lowFd), dateLabel(dip.landsDay))} <span class="muted">{paid ? PENDING.net30ExplainPaid(paid.why, fdFull(cashPath(w, me()).deliveredFd), paid.share >= 1 - 1e-9) : PENDING.net30Explain}</span>{" "}
      <Btn sm ghost onClick={() => openFinanceAt("fin-ahead")} help="money.ahead">
        {FINANCE.aheadSee}
      </Btn>
    </p>
  );
}

/**
 * Page batch P30, item 2: bills held back (insolvency.paysFromHoldings): what this company holds back for others, and what
 * others hold back for it, each a short list with its total; shown only when there is something to show (owedui.ts).
 */
export function HeldBackCard({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  const h = heldBackFor(w, c);
  if (!h.owe.length && !h.owed.length) return null;
  const part = (title: string, rows: HeldRow[], total: number, note: string, cls: string) => (
    <div class={cls}>
      <h4>{title}</h4>
      <ul class="small">
        {rows.map((r) => (
          <li key={r.companyId}>{heldRowLine(r)}</li>
        ))}
      </ul>
      <p class="small">
        <b>{PENDING.heldTotal(fdFull(total))}</b>
      </p>
      <p class="muted small">{note}</p>
    </div>
  );
  return (
    <Card title={PENDING.heldTitle} class="heldback">
      {h.owe.length ? part(PENDING.heldYouOwe, h.owe, h.oweFd, PENDING.heldYouOweNote, "heldowe") : null}
      {h.owed.length ? part(PENDING.heldOwedYou, h.owed, h.owedFd, PENDING.heldOwedYouNote, "heldowed") : null}
    </Card>
  );
}

/** Money's own short lines: the cash card, the goal card and the folds' one-line answers. */
export const MONEY_NOW = {
  /** After why the small yard can't be bought with dollars. */
  yardWithFd: "You can still buy the yard with FD on the Business screen.",
  weekly: "weekly check",
  fuelTax: "fuel tax",
  due: (fd: string, what: string, day: string) => `Due next: ${fd} FD · ${what}, ${day}`,
  nothingDue: (day: string) => `Nothing due at the weekly check, ${day}`,
  week: "This week so far",
  weekIn: (fd: string) => `+${fd} in`,
  weekOut: (fd: string) => `−${fd} out`,
  weekNone: "Nothing in or out yet this week",
  cashFold: "Cash in detail",
  cushionShort: (weeks: number) => `${weeks.toFixed(1)} weeks' cushion`,
  // `n`: the days of cash on record with today; on a company's first day, today alone.
  cashDaysShort: (n: number) => (n === 1 ? "today" : `last ${n} days`),
  /** The FD exchange card's title before the launch: the game days left. */
  opensIn: (n: number) => `FD exchange · opens in ${n} game ${n === 1 ? "day" : "days"}`,
  owedShort: (n: number, fd: string) => `${n === 1 ? "1 invoice" : `${n} invoices`} · ${fd} FD`,
  owedLease: "the lessor pays on delivery",
  owedNone: "nothing yet",
  weekShort: (fd: string, day: string) => `${fd} FD on ${day}`,
  milesShort: (n: string) => `${n} Miles`,
  goalTitle: "Your next truck",
  goalYard: "Room to grow",
  goalOf: (have: string, of: string) => `${have} of ${of} FD`,
  goalReady: "You have what it takes. Buy it now.",
  goalWeeks: (n: number, fd: string, weeks: number) => `About ${n === 1 ? "a week" : `${n} weeks`} away at +${fd} FD a week (last ${weeks === 1 ? "week" : `${weeks} weeks`}).`,
  // The test players of 2026-12-21 ("About 16 weeks at +4,813 FD a week", the goal still moving away): the weeks count the
  // goal's own move over the same weeks, and when it moved away as fast as the company kept, that is said instead.
  goalWeeksDrift: (n: number, fd: string, drift: string, weeks: number) =>
    `About ${n === 1 ? "a week" : `${n} weeks`} away. You kept +${fd} FD a week, but the cash you need went up ${drift} FD a week (last ${weeks === 1 ? "week" : `${weeks} weeks`}).`,
  goalAway: (drift: string, fd: string, weeks: number) =>
    `You're not getting closer. Over the last ${weeks === 1 ? "week" : `${weeks} weeks`}, the cash you need went up ${drift} FD a week, which is as much as you kept or more (+${fd} FD a week).`,
  goalNearer: (name: string, of: string, left: string) => `A closer goal: ${name}, ${of} FD at signing, ${left} FD to go.`,
  goalCredit: (share: string, how: string) => `Better credit lowers your down payment. The credit part is now ${share} of the price. ${how}`,
  goalStuck: (fd: string, weeks: number) => `You're not getting closer at ${fd} FD a week (last ${weeks === 1 ? "week" : `${weeks} weeks`}).`,
  // A company on terms in its first weeks (P102): its loads' costs go out weeks before their pay comes in. `cost` is the pace
  // (nexttruck.ts flowOf), which is not the change in cash: the tax on a truck and loan principal are in it; truck prices,
  // deposits, the Reserve and the weekly fee are not. `owes`: it owes others something itself.
  goalOwed: (cost: string, up: string, weeks: number, owes: boolean) =>
    `You're not getting closer yet. Your costs came to ${cost} FD a week more than you were paid (last ${weeks === 1 ? "week" : `${weeks} weeks`}), but what you're owed${owes ? ", less what you owe," : ""} went up ${up} FD a week. Invoices take a few weeks to get paid, so the cash follows.`,
  // The same where what it is owed covers at least half of that, and not all of it: the biggest cost stands after it.
  goalOwedMost: (cost: string, up: string, weeks: number, owes: boolean) =>
    `You're not getting closer yet. Your costs came to ${cost} FD a week more than you were paid (last ${weeks === 1 ? "week" : `${weeks} weeks`}), and most of that is money you're owed,${owes ? " less what you owe," : ""} which went up ${up} FD a week. Invoices take a few weeks to get paid.`,
  goalBiggest: (name: string, fd: string) => `Your biggest cost: ${name}, ${fd} FD a week.`,
  goalYoung: "Your pace shows up after your first week.",
  goalSee: "See it",
  goalOpenYard: "Buy it on Business",
  goalOpenStake: "Stake on Finance",
  goalTakes: "What it takes",
  goalAll: "Total",
  goalCash: "Your cash",
  goalCounts: "Held toward your truck",
  goalPick: "Aim for another truck",
  goalAiming: "aiming",
  goalDefault: "Back to the cheapest that fits",
  goalOrdered: (day: string) => `Your truck is on order. It's due ${day}.`,
  goalOrderedDue: "Your truck is ready. It takes over the next time the leased truck is idle.",
  goalNone: "No trucks for sale today.",
};

/** This week so far as one bar: what came in against what went out, with both figures under it. */
function WeekBar({ inFd, outFd, since }: { inFd: number; outFd: number; since: number | null }): JSX.Element {
  const all = inFd + outFd;
  return (
    <div class="wkbar">
      <p class="label">{MONEY_NOW.week}</p>
      {all >= 0.5 ? (
        <>
          <div class="wktrack" role="img" aria-label={`${MONEY_NOW.weekIn(fdFull(inFd))}, ${MONEY_NOW.weekOut(fdFull(outFd))}`}>
            <i class="wkin" style={{ flexGrow: inFd }} />
            <i class="wkout" style={{ flexGrow: outFd }} />
          </div>
          <p class="small wklegend">
            <span class="good">{MONEY_NOW.weekIn(fdFull(inFd))}</span>
            <span class="warn">{MONEY_NOW.weekOut(fdFull(outFd))}</span>
          </p>
        </>
      ) : (
        <p class="small muted">{since !== null ? DEVICE.weekNone(sinceDate(since)) : MONEY_NOW.weekNone}</p>
      )}
      {all >= 0.5 ? <CountedSince day={since} /> : null}
    </div>
  );
}

/** Opens the Reserve's fold and brings it into view. */
function openReserveFold(): void {
  const d = document.querySelector<HTMLDetailsElement>("details.reservefold");
  if (!d) return;
  d.open = true;
  d.scrollIntoView({ block: "start", behavior: "smooth" });
}

/** Where a goal is bought: the Dealer's row for a truck, Business for a yard, Finance's staking for the stake. */
function openGoal(g: Goal): void {
  if (g.kind === "truck" && g.open) return openTruckRow(g.open, false);
  if (g.kind === "stake") return openFinanceAt("fin-stake");
  setTab(g.tab);
}

/** The weeks of costs to keep beside a truck goal's figure, in FD: advice, never inside it (figures.ts truckNeed). */
const holdFor = (w: World, c: Company, g: Goal): number => (g.kind === "truck" ? w.cfg.guide.gapCushionWeeks * cushion(w, c).avgWeeklyFd : 0);
/** The goal card's line for a truck the company can buy now that would leave it under that; null where it would not. */
export function goalThin(w: World, c: Company, g: Goal): string | null {
  const hold = holdFor(w, c, g);
  const after = Math.max(0, w.ledger.balance(companyAccount(c.id))) - (g.ofFd - (g.need?.depositFd ?? 0));
  return hold >= 0.5 && after < hold - 0.5 ? PENDING.soundBuyThin(fdFull(after), fdFull(hold), w.cfg.guide.gapCushionWeeks, null) : null;
}

/**
 * The goal card: the truck to aim for (the player's pick, kept on this device, or the cheapest sound one the company could
 * buy and run), its picture and price, what the company has toward it as a road with a truck on it, and the weeks left at
 * the last four weeks' pace; once the yard is full, the yard or the stake that comes next.
 */
export function NextTruck({ compact = false }: { compact?: boolean }): JSX.Element | null {
  useData();
  const [, redraw] = useState(0);
  const w = S.game!.w;
  const c = me();
  const scope = markKey("nexttruck");
  const n = nextGoal(w, c, storedChoice(scope));
  if (n.ordered) {
    return (
      <Card class="goalcard" title={MONEY_NOW.goalTitle}>
        <Road share={1} eq={(w.trucksByCompany.get(c.id) ?? [])[0]?.trailer ?? "van"} used={false} />
        <p class="small">{n.ordered.due ? MONEY_NOW.goalOrderedDue : MONEY_NOW.goalOrdered(shortDate(n.ordered.dueDay))}</p>
      </Card>
    );
  }
  const g = n.goal;
  if (!g) return n.choices.length || compact ? null : <Card class="goalcard" title={MONEY_NOW.goalTitle}><p class="small muted">{MONEY_NOW.goalNone}</p></Card>;
  const share = g.ofFd > 0 ? Math.min(1, g.haveFd / g.ofFd) : 1;
  const left = leftOf(g);
  const ready = g.need ? left <= 0 : left <= 0.5;
  const { pace: p, since } = paceHere(w, c);
  // What moved the goal since about a month ago, and how fast over the pace's own weeks (nexttruck.ts goalMove, goalDrift).
  const moved = g.kind === "truck" ? goalMove(w, c, g) : null;
  const drift = p && g.kind === "truck" ? goalDrift(w, c, g, p.weeks * 7) : null;
  const rising = drift !== null && drift > 0.5 ? drift : 0;
  const net = p ? p.perWeekFd - rising : 0;
  const away = !!p && !ready && rising > 0 && net <= 0.5 && p.perWeekFd > 0.5;
  // It paid out more than it took in, and over the same weeks what it is owed went up: by as much or more, the card says so
  // and names no cost; by half of it or more, it says so and names the biggest cost too. From half an FD a week, so the first figure never reads 0.
  const owed = p && !ready && p.perWeekFd <= -0.5 ? owedHere(w, c) : null;
  const part = owed && owedPart(-p!.perWeekFd, owed.perWeekFd);
  const big = p && part !== "all" && p.perWeekFd <= 0.5 ? biggestCost(w, c) : null;
  // When it isn't getting closer, the nearest thing that would bring it closer, where the page knows one.
  const stuck = !ready && (away || (!!p && p.perWeekFd <= 0.5));
  const nearer = stuck ? nearerGoal(w, c, g) : null;
  const creditShare = g.need?.downParts?.credit ?? 0;
  const credit = stuck && !nearer && g.need?.downShare !== null && g.need?.downShare !== undefined && creditShare > w.cfg.equipmentFinance.purchase.downShare[0] + 0.005 ? creditNextLine(w, c) : null;
  const hold = holdFor(w, c, g);
  const choose = (key: string | null, ev: Event) => {
    (ev.currentTarget as HTMLElement).closest("details")?.removeAttribute("open");
    storeChoice(scope, key);
    redraw((x) => x + 1);
    bumpData();
  };
  const deposit = g.kind === "truck" ? g.haveFd - Math.max(0, w.ledger.balance(companyAccount(c.id))) : 0;
  return (
    <Card class="goalcard" title={g.kind === "truck" ? MONEY_NOW.goalTitle : MONEY_NOW.goalYard}>
      <button type="button" class="goalhead" onClick={() => openGoal(g)} aria-label={`${g.name}, ${fdFull(g.priceFd)} FD`} {...help("money.goal")}>
        {g.eq ? <Rig eq={g.eq} paint={g.used ? "grey" : undefined} scale={0.5} alt="" /> : null}
        <span class="goalname">
          <b>{g.name}</b>
          <span class="muted small">{g.sub}</span>
          <span class="goalprice">{fdFull(g.priceFd)} FD</span>
        </span>
      </button>
      <Road share={share} eq={g.eq ?? "van"} used={g.used} onClick={() => openGoal(g)} />
      <p class="goalof">
        <b>{MONEY_NOW.goalOf(...ofGoal(g, !ready))}</b>
      </p>
      {moved ? <p class="small goalmove">{goalMoveLine(moved)}</p> : null}
      <p class="small">
        {ready
          ? (goalThin(w, c, g) ?? MONEY_NOW.goalReady)
          : !p
            ? since !== null
              ? DEVICE.paceYoung(sinceDate(since))
              : MONEY_NOW.goalYoung
            : away
              ? MONEY_NOW.goalAway(fdFull(rising), fdFull(p.perWeekFd), p.weeks)
              : net > 0.5
                ? rising > 0
                  ? MONEY_NOW.goalWeeksDrift(Math.max(1, Math.ceil(left / net)), fdFull(p.perWeekFd), fdFull(rising), p.weeks)
                  : MONEY_NOW.goalWeeks(Math.max(1, Math.ceil(left / net)), fdFull(p.perWeekFd), p.weeks)
                : owed && part
                  ? MONEY_NOW[part === "all" ? "goalOwed" : "goalOwedMost"](fdFull(-p.perWeekFd), fdFull(owed.perWeekFd), p.weeks, owed.owes)
                  : MONEY_NOW.goalStuck(fdFull(p.perWeekFd), p.weeks)}
        {big ? ` ${MONEY_NOW.goalBiggest(big.name, fdFull(big.perWeekFd))}` : ""}
      </p>
      {p && !ready ? <CountedSince day={since} /> : null}
      {nearer ? <p class="small">{MONEY_NOW.goalNearer(`${nearer.name} (${nearer.sub})`, fdUp(nearer.ofFd), fdFull(toGoOf(nearer)))}</p> : null}
      {credit ? <p class="small">{MONEY_NOW.goalCredit(pct(creditShare), credit)}</p> : null}
      <details class="fold">
        <summary {...help("money.goalTakes")}>{MONEY_NOW.goalTakes}</summary>
        <Kv
          rows={[
            ...g.parts.map(([k, v]) => [k, `${fdFull(v)} FD`] as [string, string]),
            [<b>{MONEY_NOW.goalAll}</b>, <b>{`${ready ? fdFull(g.ofFd) : fdUp(g.ofFd)} FD`}</b>],
            [MONEY_NOW.goalCash, `${ready ? fdFull(g.haveFd - deposit) : fdDown(g.haveFd - deposit)} FD`],
            ...(deposit >= 0.5 ? ([[MONEY_NOW.goalCounts, `${fdFull(deposit)} FD`]] as [string, string][]) : []),
          ]}
        />
        {g.need?.downLine ? <p class="muted small">{g.need.downLine}</p> : null}
        {hold >= 0.5 ? <p class="muted small">{PENDING.whyHold(fdFull(hold), w.cfg.guide.gapCushionWeeks)}</p> : null}
      </details>
      {n.choices.length > 1 && !compact ? (
        <details class="fold goalpick">
          <summary {...help("money.goalPick")}>{MONEY_NOW.goalPick}</summary>
          <div class="morelist">
            {n.choices.map((x) => (
              <button type="button" key={x.key} class={cls("morerow", x.key === g.key && "on")} aria-pressed={x.key === g.key} onClick={(ev) => choose(x.key, ev)} {...help("money.goalChoice", { arg: x.name })}>
                <span>
                  {x.name} · {fdFull(x.priceFd)} FD
                  <span class="muted small"> {x.sub}</span>
                </span>
                {x.key === g.key ? <span class="muted small">{MONEY_NOW.goalAiming}</span> : null}
              </button>
            ))}
            {n.chosen ? (
              <button type="button" class="morerow" onClick={(ev) => choose(null, ev)} {...help("money.goalDefault")}>
                <span>{MONEY_NOW.goalDefault}</span>
              </button>
            ) : null}
          </div>
        </details>
      ) : null}
      <div class="row">
        <Btn sm onClick={() => openGoal(g)} help="money.goal">
          {g.kind === "truck" ? MONEY_NOW.goalSee : g.kind === "yard" ? MONEY_NOW.goalOpenYard : MONEY_NOW.goalOpenStake}
        </Btn>
      </div>
    </Card>
  );
}

/** The road to the goal: it fills to the share held, with the truck driving to the end of the fill. */
function Road({ share, eq, used, onClick }: { share: number; eq: Goal["eq"] & string; used: boolean; onClick?: () => void }): JSX.Element {
  const s = Math.max(0, Math.min(1, share));
  return (
    <div class={cls("goalroad", onClick && "tap")} style={{ "--p": String(s) }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(s * 100)} onClick={onClick} {...(onClick ? help("money.goal") : {})}>
      <i class="goalfill" />
      <i class="goalflag" />
      <span class="goalcar">
        <Rig eq={eq} paint={used ? "grey" : undefined} scale={0.25} alt="" />
      </span>
    </div>
  );
}

export function Money(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const bal = w.ledger.balance(companyAccount(c.id));
  const live = tokenLive(w);
  const owed = invoices(w, c);
  const week = weekCosts(w, c);
  const leaseWeek = week.leaseMinimum >= 0.5 ? leaseWeekPaid(w, c) : null;
  const leaseNote: [string, JSX.Element, boolean] | null = leaseWeek ? ["", <span class="small muted leasemin">{PENDING.moneyLeaseMinNote(pct(w.cfg.costs.npcLeaseShareOfGross), fdFull(leaseWeek.paidFd), fdFull(leaseWeek.minFd), leaseWeek.all, weekClosesAt(w))}</span>, true] : null;
  const idleFuel = idleFuelWeek(w, c);
  // Page batch P14, items 4 and 5: the fuel tax so far this month, and per diem's rule and whether it charges now.
  const tax = fuelTaxSoFar(w, c);
  const perDiem = perDiemRule(w, c);
  const loans = loanRows(w, c);
  const loanWeek = loans.reduce((s, l) => s + l.weeklyFd, 0);
  const ef = w.cfg.equipmentFinance;
  const arrears = loans
    .filter((l) => l.missed > 0)
    .map((l) => {
      const left = Math.max(1, (l.kind === "purchase" ? ef.purchase.missedToDefault : ef.missedPaymentsToRepossess) - l.missed);
      // Page batch P31, item A: a purchase loan where the week to restore it binds says so (ruleslines.ts loanArrearsLine).
      return l.kind === "purchase" ? loanArrearsLine(w, c, l.truckId, l.missed, left, truckNo) : l.truckId ? FIXES.loanArrears(truckNo(l.truckId), l.missed, left) : FIXES.loanArrearsOnOrder(l.missed, left);
    });
  // Page batch P31, item A: a loan in default inside its week: the sum, the day and what happens otherwise.
  const cures = loanCures(w, c).map((x) => cureLine(w, x, truckNo));
  // Page batch P31, item C: the bills the next weekly check will charge, row by row, and their sum (ledger.ts weekBills).
  const bills = weekBills(w, c);
  const day = Math.floor(w.t / 1440);
  const cashHist = feed().history.map((h) => h.cash);
  // Where LANES Pro shows, the cash line is the recorder's days, which a reload keeps (ui/pro/CashKept.tsx); null elsewhere.
  const kept = cashKept(w, c);
  // The hold toward the player's own truck (row 2): its total under Cash, with a note on the first visit that shows it.
  const held = depositCredit(w, c);
  // Page batch P92, item 2: what is held toward the leased truck so far, under the cash while any is held (finance.ts
  // heldTowardTruck); the cash figure itself is unchanged.
  const beside = heldTowardTruck(w, c);
  // The Reserve (UX next-screens §3.8): open as a card when it holds FD, something is settling or cash is over the free
  // line; otherwise a fold at the foot. The director's §15: the debt line reads what the engine's check reads.
  const rv = reserveCard(w, c);
  const rvNeed = reserveNeed(w, c);
  const together = reserveDebtLine(w, c);
  let token: JSX.Element;
  if (!live) {
    const daysLeft = GAME_CONFIG.token.betaYears * 365 - day;
    const miles = c.milesHistory.reduce((a, b) => a + b, 0) + c.milesTotal;
    const total = w.companies.reduce((s, x) => s + x.milesHistory.reduce((a, b) => a + b, 0) + x.milesTotal, 0) || 1;
    // What Miles alone decide of a share (token.ts launchToken): their weight's part of the airdrop; the rest goes by operating profit.
    const drop = w.cfg.token.airdrop;
    const most = airdropMostFd(w); // the most one company gets, as things stand (token.airdrop.capShare, capOverEqual)
    const mostShare = drop.fd > 0 ? most / drop.fd : drop.capShare;
    const byMiles = Math.min(most, ((drop.weights.miles * miles) / total) * drop.fd);
    const au = w.cfg.token.launch.auction;
    const myBids = auctionBidUsd(w, c); // what counts toward the limit: with auction.capPer "person", both of the owner's companies' bids
    const allBids = w.token.auctionBids.reduce((s, b) => s + b.usd, 0);
    const uw = w.cfg.token.catalogue.usdWindow;
    // The small yard's dollar price: over what is left of the season's dollars, its button is shut and says so.
    const yardOver = itemUsdShut(w, c, "yardSmall");
    const yardShut = yardOver !== null ? `${yardOver} ${MONEY_NOW.yardWithFd}` : c.usd.wallet < itemPriceUsd(w, "yardSmall") ? SHUT.dollars : null;
    token = (
      <Card title={MONEY_NOW.opensIn(daysLeft)}>
        <p class="muted small">
          At the end of Year 2, FD launches on the exchange, where it's bought and sold for dollars. Any FD you have above your working capital goes back to the game's reserve. The FD you keep is locked, so you can only spend it on running your company. Your Miles help decide your share of the airdrop. It's paid into your account right away, and the Logbook's milestones unlock it for withdrawal.
          {uw.enabled && uw.assets.enabled ? " Until then, you can buy rigs, trailers, facilities and businesses with dollars. Every dollar goes into the exchange's pool for opening day." : ""}
        </p>
        <Kv
          rows={[
            ["Your Miles so far", <Num>{fd(miles)} ({((100 * miles) / total).toFixed(2)}% of all)</Num>],
            ["Airdrop by your Miles alone", <Num>≈ {fd(byMiles)} FD</Num>],
            ...(au.enabled ? ([["Opening auction", <Num>{fd(au.trancheFd)} FD at one clearing price · ${allBids.toLocaleString("en-US")} bid so far · yours ${myBids.toLocaleString("en-US")} of ${au.capUsd.toLocaleString("en-US")}</Num>]] as [string, JSX.Element][]) : []),
          ]}
        />
        <p class="muted small">
          That airdrop figure counts only your Miles, which decide {pct(drop.weights.miles)} of the airdrop. The other {pct(drop.weights.profit)} goes by operating profit. No company gets more than {`${Math.round(mostShare * 1000) / 10}%`} of the airdrop.
        </p>
        {/* Before launch, a line and a door to filing authority on the Fees page (ui/FdSale.tsx): the truck limit lifts with it. */}
        <FeeFileLine c={c} />
        {/* R4: the small yard's dollar price, moved off Business (the first month's path) into this fold. */}
        {uw.enabled && c.yard === "none" ? (
          <div class="row">
            <Btn act="buy_item" disabled={yardShut !== null} shut={yardShut} help="money.yardUsd" onClick={() => act({ type: "buy_item", item: "yardSmall", pay: "usd" }, "Yard bought with dollars")}>
              Small yard · {usd(itemPriceUsd(w, "yardSmall"))}
            </Btn>
            {yardShut !== null ? <span class="muted small">{yardShut}</span> : null}
          </div>
        ) : null}
        {au.enabled ? (
          <div class="row">
            <input type="number" id="bid-usd" min="1" step="10" defaultValue="100" aria-label="Dollars to bid" {...help("money.auctionField")} />
            <Btn act="bid_auction" disabled={c.usd.wallet < 1 || myBids >= au.capUsd} help="money.auctionBid" onClick={() => act({ type: "bid_auction", usd: num("bid-usd") }, "Bid placed")}>
              Bid in the opening auction
            </Btn>
            <span class="muted small">Every dollar you bid goes into the pool. When the pool opens, every bid buys FD at the same price.</span>
          </div>
        ) : null}
      </Card>
    );
  } else {
    const price = fdPriceUsd(w);
    const hist = w.token.priceHistory.slice(-90);
    const a = c.airdrop;
    const bridge = w.cfg.token.bridge;
    token = (
      <Card title="FD exchange">
        <Sparkline values={hist} color="var(--accent-warn)" />
        <Kv
          rows={[
            ["Price", <Num>${price.toFixed(5)} / FD (8-week avg ${averagePriceUsd(w, 56).toFixed(5)})</Num>],
            ["Your dollars", <Num>{usd(c.usd.wallet)} play $ · taken out {usd(c.usd.out)}</Num>],
            ["Sellable FD", <Num>{fd(sellableFd(w, c))} (locked {fd(lockedFd(w, c))})</Num>],
            ...(a ? ([["Airdrop", <Num>{fd(a.unlockedFd)} of {fd(a.totalFd)} unlocked{a.weeksLeft > 0 ? ` · ${a.weeksLeft} weeks left (3+ loads per week)` : a.lockedFd !== undefined ? ` · ${fd(a.lockedFd)} spend-only until the Logbook unlocks it` : ""}</Num>]] as [JSX.Element | string, JSX.Element][]) : []),
          ]}
        />
        <div class="row">
          <input type="number" id="buy-usd" min="1" step="1" defaultValue="10" aria-label="Dollars to spend" {...help("money.buyField")} />
          <Btn act="buy_fd" disabled={c.usd.wallet < 1} help="money.buyFd" onClick={() => act({ type: "buy_fd", usd: num("buy-usd") }, "FD bought")}>
            Buy FD with $ {bridge.enabled ? "(deposited)" : ""}
          </Btn>
        </div>
        {/* The FD sale under the fees and the allowance (ui/FdSale.tsx): the filing box, the quote, cash-outs held. */}
        <FdSale c={c} />
        {a && a.weeksLeft > 0 && !a.claimedEarly ? (
          <div class="row airdroprow">
            <Btn act="claim_airdrop_now" help="money.claimAirdrop" onClick={() => act({ type: "claim_airdrop_now" }, "Airdrop claimed at half")}>Claim the rest now at half</Btn>
          </div>
        ) : null}
        <p class="muted small">{exchangeWords(w)}</p>
      </Card>
    );
  }
  // The next bill: the weekly check's bills and the loans' payments on its day, or the month's fuel tax where it comes first.
  const dueWeekFd = bills.fd + loanWeek;
  const taxDay = tax ? Math.floor(tax.closesT / w.cfg.time.gameMinutesPerDay) : null;
  const due = tax && taxDay !== null && tax.fd >= 0.5 && (dueWeekFd < 0.5 || taxDay < bills.day) ? { fd: tax.fd, day: taxDay, what: MONEY_NOW.fuelTax } : { fd: dueWeekFd, day: bills.day, what: MONEY_NOW.weekly };
  const wk = weekSoFar(w, c);
  const owedFd = owed.reduce((s, r) => s + r.amountFd, 0);
  const cush = cushion(w, c).weeks;
  const wayOut = cashPlan(w, c);
  const newest = closedMonths(w, c)[0];
  const lastMonth = newest && day - newest.closedDay <= MONTH_TOP_DAYS ? newest : null;
  return (
    <Panel title={MONEY.title} screen="money">
      <Card class="cashcard moneyhero">
        <p class="label">{MONEY.cash}</p>
        <p class={cls("bigcash", bal < 0 && "bad")}>
          <Fig k="money.cash" label={MONEY.cash}>{fdFull(bal)} FD</Fig>
        </p>
        {beside ? (
          <p class="small cashheldline">
            <Fig k="truck.leaseDeposit" label={MONEY.held} helpKey="money.heldBeside" helpArg={heldHow(w, beside)}>
              {PAYDAY.held(`${fdFull(beside.heldFd)} FD`)}
            </Fig>
          </p>
        ) : null}
        <p class="small duenext">{due.fd >= 0.5 ? MONEY_NOW.due(fdFull(due.fd), due.what, weekdayDate(due.day)) : MONEY_NOW.nothingDue(weekdayDate(bills.day))}</p>
        {wk ? <WeekBar inFd={wk.inFd} outFd={wk.outFd} since={weekMoneyFrom(w, c)} /> : null}
        <PotLine c={c} />
        <RankLine />
        {c.liquidatingSince === null && (debtCountdown(w, c).under || c.weeksInDebt > 0) ? (
          <p class="small bad">
            <Fig k="guide.debtCountdown" label={GUIDE_LABEL.debt}>{GUIDE_LABEL.debtValue(c.weeksInDebt, w.cfg.insolvency.weeksInDebt)}</Fig>
          </p>
        ) : null}
        {bal < 0 && together ? <p class="bad">{together}</p> : null}
        {bal < 0 && !together && rvNeed && !rvNeed.first ? <p class="warn">{rvNeed.text}</p> : null}
        {bal < 0 && c.liquidatingSince === null && !together && !(rvNeed && !rvNeed.first) ? (
          <p class="bad">
            {MONEY.red(w.cfg.insolvency.weeksInDebt, fdFull(w.cfg.insolvency.debtLimitFd))} {DEBT.count(debtCountdown(w, c).n, w.cfg.insolvency.weeksInDebt, dateLabel(debtCountdown(w, c).nextDay))}
          </p>
        ) : null}
        {/* The way out when the company is owed enough (cashout.ts): what lands today, and the button, where the warning is. */}
        {wayOut ? (
          <>
            <p>{CASHNOW.wayOut(fdFull(owedInAll(w, c)), wayOut.invoiceIds.length, fdFull(wayOut.landsFd), fdFull(wayOut.feeFd))}</p>
            <div class="row">
              <CashSeveral c={c} ids={wayOut.invoiceIds} />
            </div>
          </>
        ) : null}
        {rvNeed ? (
          <div class="row">
            <Btn sm onClick={() => withdrawShort(rvNeed.shortFd, rvNeed.after)} help="money.reserveShort">
              {rvNeed.button}
            </Btn>
          </div>
        ) : null}
        <Net30Line />
        {arrears.map((x) => (
          <p key={x} class="warn small">
            {x}
          </p>
        ))}
        {cures.map((x) => (
          <p key={x} class="bad small">
            {x}
          </p>
        ))}
      </Card>
      <FeeCard />
      <TrialLast />
      <NearGoals />
      <NextTruck />
      {/* R10: the last month's report, for a week after its close: a fold whose line is the month's own heading. */}
      {lastMonth ? (
        <details class="fold mfold monthtop">
          <summary {...help("money.lastMonth")}>
            <b>{MONTH.lastMonth}</b>
            <span class="muted">{monthBridge(shownReport(monthReport(lastMonth))).heading.replace(/^[^·]*· /, "")}</span>
          </summary>
          <MonthReports part="top" />
        </details>
      ) : null}
      <HeldBackCard c={c} />
      {/* R9: the week's breakdowns, fines and claims over guard.newsFd, in the money style. */}
      <ThisWeekCard />
      <details class="fold mfold">
        <summary {...help("money.cashFold")}>
          <b>{MONEY_NOW.cashFold}</b>
          <span class="muted">{cush !== null ? MONEY_NOW.cushionShort(cush) : MONEY_NOW.cashDaysShort(kept ? kept.days : cashHist.length + 1)}</span>
        </summary>
        {/* From day one (S22): the days so far and now; one day alone is a flat line, not nothing. */}
        {kept ? (
          <CashKept v={kept} bal={bal} />
        ) : (
          <>
            {cashHist.length ? <span class="label">{MONEY.cashDays(cashHist.length + 1)}</span> : null}
            <Fig k="money.trend" label={MONEY.cash}>
              <Sparkline values={cashHist.length ? [...cashHist, bal] : [bal, bal]} color="var(--accent)" />
            </Fig>
          </>
        )}
        {held >= 0.5 ? (
          <p class="small">
            <Fig k="truck.leaseDeposit" label={MONEY.held}>{MONEY.heldValue(fdFull(held))}</Fig>
          </p>
        ) : null}
        {/* Client batch 8b item 40: a whole deposit is said to be full, and what happens to it. */}
        {held >= 0.5 && (w.trucksByCompany.get(c.id) ?? []).some(depositWhole) ? <p class="muted small">{PENDING.heldFull(fdFull(held))}</p> : null}
        {held >= 0.5 ? <p class="muted small">{MONEY.heldNote(`${Math.round(w.cfg.freeEntry.leases.byValue.escrowShareOfPay * 100)}%`)}</p> : null}
        {rv && rv.balance >= 0.5 ? (
          <p class="small">
            <button type="button" class="linkish" onClick={openReserveFold} {...help("money.reserveLink")}>
              {RESERVE.cashLine(fdFull(rv.balance))}
            </button>
          </p>
        ) : null}
        {/* Julia's figures (figures.ts): the cushion. */}
        <p class="small">
          <Fig k="guide.cushion" label={GUIDE_LABEL.cushion}>{GUIDE_LABEL.cushionValue(cushion(w, c).weeks)}</Fig>
        </p>
      </details>
      <details class="fold mfold owedfold">
        <summary {...help("money.owedFold")}>
          <b>{MONEY.owed}</b>
          <span class="muted">{owed.length ? MONEY_NOW.owedShort(owed.length, fdFull(owedFd)) : myTruckLeased(w, c) ? MONEY_NOW.owedLease : MONEY_NOW.owedNone}</span>
        </summary>
        <Card title={<Fig k="money.owed" label={MONEY.owed}>{MONEY.owed}</Fig>}>
          {/* One row per invoice: line 2 is Cash it now while its switch is on (finance.md draft 2). */}
          {owed.length || S.cashed.some((x) => x.companyId === c.id) ? <InvoiceRows c={c} /> : <p class="muted">{myTruckLeased(w, c) ? MONEY.nothingOwedLease : MONEY.nothingOwed}</p>}
          {/* How the company is paid and its loans live on Finance (specs/finance.md); Money links there. */}
          <FinanceLinks />
          <MoveMoneyLink />
        </Card>
      </details>
      <details class="fold mfold">
        <summary {...help("money.weekFold")}>
          <b>{MONEY.week}</b>
          <span class="muted">{MONEY_NOW.weekShort(fdFull(bills.fd + loanWeek), shortDate(bills.day))}</span>
        </summary>
        <Card>
          <Kv
            rows={[
              ...bills.rows.flatMap((r) => [
                [PENDING.weekBill[r.kind], r.kind === "insurance" ? <Fig k="pay.insurance" label={MONEY.insurance}>{`${fdFull(r.fd)} FD`}</Fig> : `${fdFull(r.fd)} FD`] as [string, string | JSX.Element],
                // Page batch P16, item 5: how the lease minimum is paid, the truck cards' own figures (sitsui.ts leaseWeekPaid).
                ...(r.kind === "leaseMinimum" && leaseNote ? [leaseNote] : []),
              ]),
              ...(leaseNote && !bills.rows.some((r) => r.kind === "leaseMinimum") ? [leaseNote] : []),
              [PENDING.weekBillsAll, PENDING.weekBillsSum(fdFull(bills.fd), weekdayDate(bills.day))],
              // Page batch P14, item 5: the rule's rate and when it applies, with a sleeper's half, and whether it charges now.
              [MONEY.perDiem, PENDING.moneyPerDiem(fdFull(perDiem.perDay), perDiem.sleepers === 0 ? null : perDiem.sleepers === perDiem.trucks ? "all" : fdFull(perDiem.perDay / 2), perDiem.nowFd >= 0.5 ? fdFull(perDiem.nowFd) : null), "stack"],
              // Page batch P13, item 4: the idle fuel this week so far, once any truck has burned some, and when it is charged.
              ...(idleFuel >= 0.5
                ? ([
                    [PENDING.moneyIdleFuel, PENDING.moneyIdleFuelValue(fdFull(idleFuel))],
                    ["", <span class="small muted">{PENDING.moneyIdleFuelNote}</span>, true],
                  ] as ([string, string] | [string, JSX.Element, boolean])[])
                : []),
              // Page batch P14, item 4: the fuel tax the month's gallons so far bear, charged at the month's close (not this week's).
              ...(tax
                ? ([
                    [PENDING.moneyFuelTax, `${fdFull(tax.fd)} FD`],
                    ["", <span class="small muted">{PENDING.moneyFuelTaxNote(tax.perGal.toFixed(2), whenAt(w, tax.closesT, true), w.cfg.time.daysPerMonth)}</span>, true],
                  ] as ([string, string] | [string, JSX.Element, boolean])[])
                : []),
              // The player's long runs, item 1: the loans' payments are a week's cost too, and missed ones say what follows.
              ...(loanWeek > 0.5 ? ([[FIXES.loanPayments, `${fdFull(loanWeek)} FD`]] as [string, string][]) : []),
            ]}
          />
        </Card>
      </details>
      {rv ? (
        <details class="fold mfold reservefold">
          <summary {...help("money.reserveFold")}>
            <b>{RESERVE.fold}</b>
            <span class="muted">{`${fdFull(rv.balance)} FD`}</span>
          </summary>
          <ReserveCardView c={c} titled={false} />
        </details>
      ) : null}
      <details class="fold mfold">
        <summary {...help("money.standingFold")}>
          <b>{MONEY.standing}</b>
          <span class="muted">{MONEY_NOW.milesShort(fdFull(milesOf(c)))}</span>
        </summary>
        <p>{MONEY.miles(fdFull(milesOf(c)))}</p>
      </details>
      <MonthReports part="past" />
      <details class="fold mfold tokenfold">
        <summary {...help("money.tokenFold")} onClick={() => iuliiaFirst("money:token")}>
          <b>{MONEY.token}</b>
        </summary>
        {token}
      </details>
      <ReserveSheet />
    </Panel>
  );
}

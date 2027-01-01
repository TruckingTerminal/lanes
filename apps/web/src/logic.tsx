import { actsApplied } from "./actsapplied.js";
import { seatHeld } from "./busui.js";
import { cardsUx, firstCallsFor, standingShown } from "./standingui.js";
import { passFirstCall } from "./ui/Standing.js";
import { STANDING_UX } from "./copy-standing.js";
import { hhmm as hhmmOf } from "./format.js";
import { cityName, placeName } from "./placewords.js";
import type { ComponentChildren } from "preact";
import type { Equipment } from "@lanes/config";
import {
  canMakeHot,
  companyAccount,
  condition,
  crewed,
  dayOf,
  handReachMi,
  offeredContracts,
  rebuildable,
  rebuildCost,
  dispatchProfile,
  yardPerTruck,
  driverFatigue,
  hubMiles,
  hubOpen,
  marketPay,
  needsHome,
  operatingTrucks,
  ordersWaitForHand,
  emptyMiles,
  placeToll,
  reloadGrade,
  type ReloadGrade,
  repositionNotice,
  resting,
  roundT,
  placeOfHub,
  reachLimit,
  seasonality,
  stars,
  truckValue,
  vettingBlock,
  windUpFd,
  type Action,
  type Company,
  type Load,
  type Staff,
  type StandingOrder,
  type Truck,
  type World,
} from "@lanes/engine";
import { windUpRefuses } from "./feeview.js";
import { DISPATCHER_ORDERS, GAME_CONFIG, PLAYER_DISPATCHER_ORDERS } from "./game.js";
import { trueBreakEven } from "./breakeven.js";
import { boardRows, loadFor, profitOver, vetWall } from "./board.js";
import { fallOffVaries, newCarrier, ownReason } from "./brokerrules.js";
import { PENDING } from "./copy-pending.js";
import { FIXES } from "./copy-fixes.js";
import { ARRIVAL, BROKERAGE, CASHNOW, DEBT, DISPATCHER, FEED, FIRST_ENTRY, MOVE, NEEDS, SAFETY_NEWS, TRUCK } from "./copy.js";
import { FIRST_LOAD } from "./copy-cockpit.js";
import { cashDipAhead, debtCountdown } from "./figures.js";
import { RESERVE } from "./copy-reserve.js";
import { reserveCloseNeed, reserveDebtLine, reserveNeed } from "./reserveui.js";
import { openReserveSheet, withdrawShort } from "./ui/ReserveCard.js";
import { hasTwo, kindInView, switchCompany, type CompanyKind } from "./companies.js";
import { act, bumpData, carrierCo, clockMin, dropKeyed, feed, rewriteKeyed, isPhone, markKey, me, myTrucks, onWorldReset, ownerOf, push, pushKeyed, S, setOnboard, setTab, selectTruck, toast, truckNo, visited, type Session } from "./state.js";
import { iuliiaOnce, iuliiaSay, iuliiaSayText } from "./iuliia.js";
import { PENDING_RULES } from "./copy-pending-rules.js";
import { cureNeed, heldHireLines, loanCures } from "./ruleslines.js";
import { tabOpen, teaserTabs, type Tab } from "./tabs.js";
import { leaseMinFor, weekBills } from "./ledger.js";
import { cashPlan, owedInAll } from "./cashout.js";
import { CashSeveral } from "./ui/panels/CashNow.js";
import { rebuild as rebuildLines } from "./confirmspecs.js";
import { confirmAct, confirmSpend } from "./ui/Confirm.js";
import { emptyRun, holdNeeds, holdOf, holdWhy, holdWords, letShoulderPass, shoulderNeedOf } from "./rolling.js";
import { firstLoadLocked } from "./tutorial.js";
import { askWhatNow } from "./ui/WhatNow.js";
import { walkTop } from "./ui/Walkthrough.js";
import { myTenders } from "./ui/panels/Contracts.js";
import { openFinanceAt } from "./ui/panels/Finance.js";
import { dateLabel, fd, fdFull, hhmm, hoursLabel, pct, plural, profitSigned, realUntil, shortDate, signedPct, TRAILER_NAME, weekday, weekdayDate } from "./format.js";
import { Btn } from "./ui/bits.js";
import { economyConfig } from "@lanes/config";
import { askFigures, atHomeMarket, brokerageClosing, claimCause, daysOffClockWords, homeMarketLine, homeNoDrive, lostBidLine, nobodyKey, shutDockOpens, shutPickupOpens, whenAt } from "./windowsui.js";
import { moneyEvents } from "./books.js";
import { WINDOWS } from "./copy-windows.js";
import { play } from "./sound.js";
import { firstOrders, limitsShown, nextLookHH, nextThree, noticeFate, placeWithState, roundHH, wouldBidOf, wouldBookOf } from "./limitsui.js";
import { askStopRuns, canStopRuns, openLimitsSheet, stopRunsTap } from "./ui/LimitsUI.js";
import { afterHomeTap, bookableNow, firstLoadHold, fixTap, homeDaysOf, homeTap, noLoadHours, runTap, satDue, SIT_FIGURE_HOURS, sitFigure, tenderTap, wallReachMi, type TapAsk } from "./sitsui.js";
import { SitWays, TwoTap } from "./ui/SitsUI.js";
import { pushResult } from "./bidresults.js";

/** Game reasoning the panels share: idle diagnoses, status lines, crew lines, reload and season reads. */

export function openLoadsAt(hub: number): Load[] {
  const out: Load[] = [];
  for (const l of S.game!.w.loads.values()) if (l.status === "open" && l.origin === hub) out.push(l);
  return out;
}

/** A truck counts as stuck after this many hours idle: the dispatcher has had two rounds at it. */
export const IDLE_ALERT_HOURS = 24;
/**
 * Hours idle, counted from the later of the engine's idle start and the end of the truck's last home time (S.idleFrom).
 * With the limits on (the director's ruling 5 of 2026-12-08), the one clock the dispatcher reads too: no load for
 * (sitsui.ts noLoadHours, dispatcherLimits.ts noLoadFor), across every empty move.
 */
export const idleHours = (t: Truck): number => {
  const clock = S.game ? noLoadHours(S.game.w, t) : null;
  if (clock !== null) return clock;
  return Math.max(0, (clockMin() - Math.max(t.idleSinceT, S.idleFrom.get(t.id) ?? -Infinity)) / 60);
};
export const idleDays = (t: Truck): number => Math.floor(idleHours(t) / 24);
export const idleLabel = (t: Truck): string => hoursLabel(idleHours(t));

/**
 * R22 (player5-ux.md section 4): where a truck stands with nothing in reach it may take, or nothing that pays. The one
 * reason is the board's own chip (board.ts blockReason, the engine's order), the one most of the loads in reach share.
 * Read the moment the truck is idle, not a day later; memoized for the game minute, since the badge reads it each draw.
 */
export interface Wall {
  /** Every load in reach is closed to the truck, for this reason; null when some are open. */
  reason: string | null;
  /** Whether every load in reach shares that one reason (the board's line under its header). */
  same: boolean;
  /** Loads in reach the truck may take that clear break-even. */
  pays: number;
  rows: number;
  /**
   * Page batch P16, item 4: where the one reason is a vetting wall (board.ts vetWall), which, and how many of the loads in
   * reach it holds back (the rows carrying that reason); null otherwise.
   */
  vet: { kind: "standard" | "strictDate" | "strict"; n: number } | null;
}
let wallMemo: { t: number; acts: number; at: Map<string, Wall> } = { t: -1, acts: -1, at: new Map() };
onWorldReset(() => {
  wallMemo = { t: -1, acts: -1, at: new Map() };
  idleAlerted.clear();
});
export function wallAt(t: Truck): Wall {
  const w = S.game!.w;
  const c = ownerOf(t);
  // Page batch P23, item 2: dropped too when an action has been applied since (actsapplied.ts): a load booked by hand.
  const acts = actsApplied();
  if (wallMemo.t !== w.t || wallMemo.acts !== acts) wallMemo = { t: w.t, acts, at: new Map() };
  // dispatcher.limits (the director's ruling 3): the dispatcher's current empty-mile limit for the truck; else the board's 300.
  const reachMi = wallReachMi(w, c, t);
  const key = `${c.id}:${t.id}:${t.place}:${reachMi}`;
  const hit = wallMemo.at.get(key);
  if (hit) return hit;
  const rows = boardRows(w, c, t, { dest: "any", maxDh: reachMi, query: "" });
  const pays = rows.filter((r) => !r.block && r.profitBook > 0).length;
  let reason: string | null = null;
  let same = false;
  let vet: Wall["vet"] = null;
  if (rows.length && rows.every((r) => r.block)) {
    const n = new Map<string, number>();
    for (const r of rows) n.set(r.block!, (n.get(r.block!) ?? 0) + 1);
    const top = [...n.entries()].sort((a, b) => b[1] - a[1])[0]!;
    reason = top[0];
    same = n.size === 1;
    const kind = vetWall(w, c, rows.find((r) => r.block === reason)!.l);
    if (kind) vet = { kind, n: top[1] };
  }
  const out = { reason, same, pays, rows: rows.length, vet };
  wallMemo.at.set(key, out);
  return out;
}
/** R22: the player's idle trucks with nothing in reach they may take that pays, from the moment they're idle. */
export const wallTrucks = (): Truck[] => {
  const w = S.game!.w;
  if (carrierCo().authority.status !== "active") return [];
  return myTrucks().filter((t) => t.status === "idle" && crewed(t) && !resting(w, t) && t.breakdownMin <= 0 && !w.manualBids.has(t.id) && wallAt(t).pays === 0);
};
/**
 * R22's line for a stuck truck: the wall's reason, or that nothing in reach pays. Page batch P6, B1: with the limits on and
 * the engine's answer bidding for the truck at the next round (limitsui.ts wouldBidOf), nothing pays at Book now and the
 * dispatcher bids then, so the heading never says nothing pays over a card that says it bids.
 */
/*
 * Page batch P11, item 2: with the limits on and a reach for the truck (dispatcherLimits.ts reachLimit), the line names the
 * miles wallAt counted (sitsui.ts wallReachMi, the reach line's own figure), so "nothing pays" never stands bare over a Next
 * load card past it that pays; the wall card adds wallFarther under it. With the limits off, the lines as before.
 */
export function wallLine(t: Truck): string {
  const w = S.game!.w;
  const wall = wallAt(t);
  const place = w.net.places[t.place]!.name;
  // Page batch P16, item 4: a vetting wall says whose rule it is, how many loads in reach it holds back and what it needs.
  if (wall.vet) {
    const k = w.cfg.fraud.vetting;
    const c = ownerOf(t);
    const age = dayOf(w.t, w.cfg) - c.authority.since;
    const days = wall.vet.kind === "standard" ? k.standard.minAuthorityDays : k.strict.minAuthorityDays;
    return PENDING.stuckVet(truckNo(t.id), place, wall.vet.n, wall.vet.kind, days, k.strict.minDelivered, age, c.delivered, shortDate(c.authority.since + days), w.cfg.population.humansOnly?.enabled === true, newCarrier(w.cfg, c));
  }
  if (wall.reason) return NEEDS.stuck(truckNo(t.id), place, wall.reason);
  const c = ownerOf(t);
  // Page batch P28, item 3: where the engine's answer for the next look for Book now books a load for the truck
  // (limitsui.ts wouldBookOf, as the truck card's look line reads it), the heading says that load and the look's hour, so
  // "nothing pays at Book now" stands only where the look books nothing.
  const booked = limitsShown(w) ? wouldBookOf(w, c, t) : null;
  const bl = booked ? w.loads.get(booked.loadId) : undefined;
  if (booked && bl) return PENDING.stuckLookBooks(truckNo(t.id), place, whenAt(w, booked.lookT), booked.lookT === roundT(w, w.round + 1), `${placeWithState(w, bl.originPlace)} → ${placeWithState(w, bl.destPlace)}`);
  const ans = limitsShown(w) ? wouldBidOf(w, c, t) : null;
  const bids = ans !== null && ans.skip === null && ans.bids.length > 0;
  const reach = limitsShown(w) ? reachLimit(w, c, t) : null;
  if (reach) {
    const mi = fdFull(wallReachMi(w, c, t));
    // Page batch P15, item 1: with the answer read and no bid in it, the round's hour and that it holds nothing as the board
    // stands, as the Next load card's line says it.
    const none = ans !== null && ans.skip === null && ans.bids.length === 0;
    // Page batch P22, item 5: with Book now first and an order to book, the hour of the next look for Book now.
    const look = nextLookHH(w, c, ans);
    return bids ? PENDING.stuckBidsReach(truckNo(t.id), place, mi, roundHH(w, ans!.roundT), look) : PENDING.stuckPaysReach(truckNo(t.id), place, mi, none ? roundHH(w, ans!.roundT) : null, look);
  }
  if (bids) return PENDING.stuckBids(truckNo(t.id), place, roundHH(w, ans!.roundT));
  return NEEDS.stuckPays(truckNo(t.id), place);
}

/**
 * Page batch P11, item 2: on the wall card under its heading (ui/panels/Fleet.tsx IdleAlerts), when the truck's first Next
 * load card (limitsui.ts nextThree, the one pick the card shows) is past the reach the heading names (wallReachMi), pays
 * over 0 at Book now, and the owner may book it now (sitsui.ts bookableNow): its lane, empty miles and profit, the card's
 * own figures. Null otherwise, and with the limits off.
 */
export function wallFarther(t: Truck): string | null {
  const w = S.game!.w;
  if (!limitsShown(w)) return null;
  const c = ownerOf(t);
  if (!reachLimit(w, c, t)) return null;
  const first = nextThree(w, c, t)[0];
  if (!first) return null;
  const row = first.row;
  if (row.dh <= wallReachMi(w, c, t) || !(row.profitBook > 0.5) || !bookableNow(w, c, t, row)) return null;
  return PENDING.stuckFarther(placeWithState(w, row.l.originPlace), placeWithState(w, row.l.destPlace), fdFull(row.dh), profitSigned(row.profitBook));
}
/**
 * "See the ways out" (the director, 2026-11-09): the ways-out sheet, the truck's exits first (ui/WaysOut.tsx), then the
 * board for this truck sorted by pay below them, never an empty board alone. It holds while the truck stands idle.
 */
export function waysOut(t: Truck): void {
  S.waysOut = t.id;
  S.boardSortOnce = "pay";
  goLoads(t.id);
}

/**
 * Where a truck is, named as the strip, the wall line, the map and the return card name it: its town (QA item 8: the
 * strip said "Idle at Saint Johns" while What now? said Albuquerque, the hub the town belongs to).
 */
export const truckWhere = (t: Truck): string => S.game!.w.net.places[t.place]!.name;

/**
 * dispatcher.limits (the director's rulings 3 and 5): a truck at a wall or stuck idle with no load for SAT_HOURS (two days)
 * on the one clock, once it has also sat a bidding round where it stands (sitsui.ts satDue): its one card goes first in
 * Needs you and on the Truck tab (ui/SitsUI.tsx SatCards). Never with the limits off for the world.
 */
export const satTruck = (t: Truck): boolean => limitsShown(S.game!.w) && t.status === "idle" && satDue(idleHours(t), t);
/**
 * The sat card's title: "Truck 1: no load for 2 d 22 h, now at Arlington, TX". Page batch P6, A7: the one clock's figure, as
 * its body and the idle card give it (the player saw "2 days" over "2 d 22 h").
 */
export const satTitle = (t: Truck): string => PENDING.satTitle(truckNo(t.id), idleLabel(t), placeWithState(S.game!.w, t.place));
/** Page batch P6, A7: Today's one line for an idle truck with the limits on: "Truck 1 idle at Brandon, FL: no load for 2 d 22 h". */
export const todayIdleLine = (t: Truck): string => PENDING.todayIdle(truckName(t), placeWithState(S.game!.w, t.place), idleLabel(t));
/**
 * The idle card's title and Needs you's line: with the limits on, the one clock's words ("Truck 1 at Dallas, TX: no load
 * for 2 d 8 h"); off, as before.
 */
export const idleTitle = (t: Truck): string =>
  limitsShown(S.game!.w) ? PENDING.idleNoLoad(truckName(t), placeWithState(S.game!.w, t.place), idleLabel(t)) : `${truckName(t)} has been idle ${idleLabel(t)} at ${truckWhere(t)}`;
/** The player's trucks that have sat two days, at a wall or stuck idle: each one card, first. */
export const satTrucks = (): Truck[] => [...wallTrucks(), ...stuckTrucks()].filter(satTruck);

/** The player's trucks idle a day or more. */
/** R1: with the dispatcher off, the idle card offers it after one idle round, not two. */
const roundHours = (): number => 24 / S.game!.w.cfg.time.boardRoundHours.length;
export const stuckTrucks = (): Truck[] => {
  const off = !carrierCo().orders.some((o) => o.kind === "bid");
  const walls = new Set(wallTrucks().map((t) => t.id));
  // A truck with no driver isn't stuck for want of bids: its item is the empty seat (QA item 8: "Let the dispatcher bid"
  // sat beside "Truck 2 has no driver").
  return myTrucks().filter((t) => t.status === "idle" && crewed(t) && idleHours(t) >= (off ? roundHours() : IDLE_ALERT_HOURS) && !resting(S.game!.w, t) && !walls.has(t.id));
};

/**
 * R1's one button ("Let the dispatcher bid"): the dispatcher's default rules on, the company's other orders kept. For the
 * carrier, whose trucks it bids for, whichever company is in view (client batch 8a item 29: in the brokerage's view it
 * set the brokerage's orders).
 */
export function letDispatcherBid(): void {
  // dispatcher.limits: the switch-on sheet asks the region and the least a load must leave first (ui/LimitsUI.tsx).
  if (limitsShown(S.game!.w)) return openLimitsSheet();
  const c = carrierCo();
  const keep = c.orders.filter((o) => !DISPATCHER_ORDERS.has(o.kind));
  act({ type: "set_standing_orders", orders: [...firstOrders(S.game!.w), ...keep] }, DISPATCHER.saved, "dispatcher:on", "carrier");
}

/** Page batch P7, item 9: whether the feed's line under `key` is missing or was written before `since`. */
const keyedBefore = (g: Session, key: string, since: number): boolean => {
  const x = feed(g).ticker.find((l) => l.key === key);
  return !x || (x.t !== undefined && x.t < since);
};
/**
 * Page batch P9, item 6: whether a truck has its own card on the Truck tab saying it has no load: a wall card or the idle
 * card (wallTrucks, stuckTrucks), or the sat card that stands in for either (satTrucks reads the same two lists).
 */
const hasOwnCard = (t: Truck): boolean => wallTrucks().some((x) => x.id === t.id) || stuckTrucks().some((x) => x.id === t.id);
/** Shouts once per idle day per truck, in the ticker and as a toast. */
const idleAlerted = new Map<string, number>();
/** The reason each truck's idle line gave (client batch 8e item 77: the line follows the latest state). */
const idleWhySaid = new Map<string, string>();
export function checkIdleAlerts(): void {
  const g = S.game;
  if (!g?.player) return;
  for (const t of myTrucks()) {
    const key = `${g.kind}:${t.id}`;
    // Client batch 8e item 77: no longer idle (or home), the line goes; still idle with another reason (a driver hired,
    // the dispatcher on), it's rewritten now, not tomorrow.
    if (t.status !== "idle" || resting(g.w, t)) {
      idleAlerted.delete(key);
      if (idleWhySaid.delete(key)) dropKeyed(g, `idle:${t.id}`);
      continue;
    }
    const days = idleDays(t);
    // P8 (dispatcher preview, the UX pass): under a day on the idle clock there is no idle line, so one said earlier goes
    // (the clock restarted, or the dispatcher was switched on and its "The dispatcher is off" no longer stands); the line
    // stayed before, with nothing to rewrite it until the clock read a day again.
    if (idleHours(t) < IDLE_ALERT_HOURS) {
      idleAlerted.delete(key);
      idleWhySaid.delete(key);
      dropKeyed(g, `idle:${t.id}`);
      continue;
    }
    // Page batch P6, A7: with the limits on, Today's line is one line, the truck, where and the one clock (todayLine); the
    // idle card above it carries the reason, so the line no longer repeats it.
    const limits = limitsShown(g.w);
    // Page batch P9, item 6: Today said "Truck 1 idle at Denver, CO: no load for 1 d 1 h" right over the truck's own card,
    // titled "Truck 1 at Denver, CO: no load for 1 d 1 h" (idleTitle), the line Needs you gives and opens that card with.
    // With the limits on, a truck whose own card is on the Truck tab (a wall card, the idle card or the sat card in their
    // place: wallTrucks, stuckTrucks) has that one line, so Today's goes.
    if (limits && hasOwnCard(t)) {
      idleAlerted.delete(key);
      idleWhySaid.delete(key);
      dropKeyed(g, `idle:${t.id}`);
      continue;
    }
    const why = limits ? "" : idleWhy(t).why;
    // Page batch P7, item 9: Today shows only lines written since midnight (state.ts todaysTicker), and the line was written
    // only when the idle clock passed a whole day, so from midnight until then (Thu 04:00 and 07:00 at 1 d 19 h and 1 d 22 h)
    // Today had no line for the truck, and with no other line no Today at all. With the limits on, a line written before
    // today's midnight, or gone from the feed (it keeps 30 lines), is written afresh.
    const stale = limits && keyedBefore(g, `idle:${t.id}`, Math.floor(g.w.t / g.w.cfg.time.gameMinutesPerDay) * g.w.cfg.time.gameMinutesPerDay);
    if (idleAlerted.get(key) === days && idleWhySaid.get(key) === why && !stale) {
      // Page batch P2, G10 (with the limits on): the line's "no load for" kept to the idle card's clock (noLoadFor) as it
      // runs, in place; before, it kept the hours of the moment it was written, up to a day behind.
      if (limits) rewriteKeyed(g, `idle:${t.id}`, todayIdleLine(t));
      continue;
    }
    idleAlerted.set(key, days);
    idleWhySaid.set(key, why);
    const text = limits ? todayIdleLine(t) : `Truck ${truckNo(t.id)} has been idle ${idleLabel(t)} at ${truckWhere(t)}: ${why}`;
    // R22: the idle card and the badge carry it from the moment the truck is idle; it no longer arrives as a toast.
    // Client batch 8a item 48: one line per idle truck, kept current, never one more each day.
    pushKeyed(g, `idle:${t.id}`, text, "bad", t.companyId);
    bumpData();
  }
}

/**
 * The test clock at a day in six seconds or faster drops to Paused, once, when a truck comes to sit with nothing planned
 * and needs the player (wave 8: days went by before the player saw it): stuck (stuckTrucks), or nothing in reach pays for a
 * whole round (wallTrucks). A truck already sitting when the clock was sped up, or sitting while it ran slower, pauses
 * nothing; one that moves and comes to sit again can pause it again. True when it paused.
 */
const pausedFor = new WeakMap<World, Set<number>>();
const pausedHour = new WeakMap<World, number>();
export function pauseForIdle(): boolean {
  const g = S.game;
  if (!g?.player || g.kind !== "test") return false;
  // Once a game hour: the walls read the board.
  const hour = Math.floor(g.w.t / 60);
  if (pausedHour.get(g.w) === hour) return false;
  pausedHour.set(g.w, hour);
  const rh = roundHours();
  const needy = [...wallTrucks().filter((t) => idleHours(t) >= rh), ...stuckTrucks()];
  const was = pausedFor.get(g.w);
  pausedFor.set(g.w, new Set(needy.map((t) => t.id)));
  const fresh = needy.find((t) => !was?.has(t.id));
  // The first look sets what already sits.
  if (!was || !fresh || S.speed < 3) return false;
  S.speed = 0;
  toast(FEED.pausedIdle(idleTitle(fresh)));
  bumpData();
  return true;
}

/**
 * Things that cost money while nobody looks: a truck with no driver, cash running out, weeks in
 * the red, a stretched dispatcher, defects piling up (Jeff, 2026-10-29: alerts for whatever is
 * missing, so time doesn't just pass).
 */
export interface Attention {
  key: string;
  text: string;
  tone: "bad" | "warn";
  fix: ComponentChildren;
  /** The kind of order its fix gives or leads to (Need.order's rule). */
  order?: Action["type"];
}

export function attentionItems(): Attention[] {
  const g = S.game;
  if (!g?.player) return [];
  const w = g.w;
  const c = g.player;
  const out: Attention[] = [];
  const trucks = myTrucks();
  // R9: before the first load, Staff is locked (tutorial.ts), so the empty seat waits; the first load is the next step.
  const locked = firstLoadLocked(w, c);
  // Page batch P31, item A: a truck loan in default inside its week, ahead of the rest: the sum, the day and its button.
  for (const x of loanCures(w, c)) out.push({ ...cureNeed(w, x, truckNo), order: "cure_loan", tone: "bad", fix: <Btn primary help="needs.loan" onClick={() => openFinanceAt("fin-default")}>{PENDING.cureNowButton}</Btn> });
  for (const t of trucks) {
    // QA's 0.25.5 replay (item 2): a seat held for a rider on the bus to it needs nobody; the truck's card says who's coming.
    if (crewed(t) || t.status === "listed" || locked || seatHeld(w, t)) continue;
    out.push({ key: `driver:${t.id}`, order: "offer_staff", text: `Truck ${truckNo(t.id)} has no driver, so it can't make money.`, tone: "bad", fix: <Btn primary help="truck.hireDriver" onClick={goStaff}>Hire a driver</Btn> });
  }
  const bal = w.ledger.balance(companyAccount(c.id));
  const running = trucks.filter((t) => t.status !== "parked" && t.status !== "listed");
  // Page batch P31, item C: what the next weekly check will charge, every bill of it (ledger.ts weekBills).
  const bills = weekBills(w, c);
  const money = <Btn help="needs.money" onClick={() => setTab("money")}>Money</Btn>;
  const debt = windUpFd(w, c) < -w.cfg.insolvency.debtLimitFd;
  if (debt && c.liquidatingSince === null) {
    // The figures the engine's weekly check reads (solvency.ts checkSolvency: windUpFd against the line, at the week's
    // close; cash, or with the director's §15 cash and the Reserve together), from figures.ts debtCountdown, the same as
    // What now? and Money. The key carries the count, so the toast and the ticker say it again when a check moves it
    // rather than keeping the first line's figure.
    const d = debtCountdown(w, c);
    const together = reserveDebtLine(w, c);
    // Owed enough to come back over the line today: the invoices to cash, and the button that cashes them (cashout.ts).
    const plan = cashPlan(w, c);
    // A brokerage has no truck to sell or park: its own moves.
    const broker = c.role === "broker";
    const moves = together ? (broker ? PENDING.debtMovesBrokerReserve : RESERVE.debtMoves) : undefined;
    if (plan) out.push({ key: `debt:${d.n}`, text: `${together ?? DEBT.badge(fdFull(-bal), d.n, d.of, dateLabel(d.nextDay))} ${CASHNOW.wayOut(fdFull(owedInAll(w, c)), plan.invoiceIds.length, fdFull(plan.landsFd), fdFull(plan.feeFd))}`, tone: "bad", fix: <CashSeveral c={c} ids={plan.invoiceIds} /> });
    else out.push({ key: `debt:${d.n}`, text: together ? `${together} ${moves}` : DEBT.line(fdFull(-bal), fdFull(w.cfg.insolvency.debtLimitFd), d.n, d.of, dateLabel(d.nextDay), ...(broker ? [PENDING.debtMovesBroker] : [])), tone: "bad", fix: money });
  } else if (!debt && bills.fd > 0 && bal < 2 * bills.fd) {
    out.push({ key: "cash", text: PENDING.cashLowBills(fd(bal), fd(bills.fd), weekdayDate(bills.day)), tone: "warn", fix: money });
  }
  const prof = dispatchProfile(w, c, running.length);
  if (prof.coverage < 0.8) out.push({ key: "dispatch", order: "offer_staff", text: `You run ${running.length} trucks, but you and any dispatchers you've hired can only cover ${prof.span}. About ${Math.round((1 - prof.coverage) * 100)}% of your idle trucks sit out each round.`, tone: "warn", fix: <Btn primary help="needs.hireDispatcher" onClick={goStaff}>Hire a dispatcher</Btn> });
  for (const t of trucks) {
    if (t.defects >= 3 && (t.status === "idle" || t.status === "parked"))
      // Page batch P11, item 1: the bill comes from cash: P9's second tap (sitsui.ts fixTap), keyed apart from the truck card's.
      out.push({
        key: `defects:${t.id}`,
        order: "fix_defects",
        text: NEEDS.defects(truckNo(t.id), t.defects),
        tone: "warn",
        fix: (
          <TwoTap t={t} x={{ ...fixTap(w, t), key: "attn:fix" }} go={() => act({ type: "fix_defects", truckId: t.id }, "Defects fixed")}>
            {(tap) => <Btn onClick={tap} help="truck.fixDefects">{NEEDS.fix(fd(t.defects * w.cfg.safety.maintenance.fixFdPerDefect))}</Btn>}
          </TwoTap>
        ),
      });
  }
  return out.filter((a) => !a.order || !windUpRefuses(w, c, a.order));
}

export function AttentionCard(): ComponentChildren {
  const items = worstFirst(attentionItems());
  if (!items.length) return null;
  return (
    <section class="card alert">
      <h3>{TRUCK.needsYou}</h3>
      {items.map((a) => (
        <div class="row" key={a.key} data-need={a.key}>
          <span class={a.tone}>{a.text}</span>
          {a.fix}
        </div>
      ))}
    </section>
  );
}

/** Needs you's order on the Trucks tab: the company itself first (a loan in default, the debt line), then what has gone wrong, then the warnings; ties keep their order. */
export function worstFirst(items: Attention[]): Attention[] {
  const rank = (a: Attention): number => (a.key.startsWith("debt:") || a.key.startsWith("cure") ? 0 : a.tone === "bad" ? 1 : 2);
  return items.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map((x) => x.a);
}

/**
 * Everything waiting on the player (the top strip's red count): where its card is, so a tap on the count opens that tab
 * and brings the card, with its fix, into view (Jeff, 2026-11-02). The money alarms open Money, a bid's result Loads;
 * the rest are cards on their tabs.
 *
 * R9 (player2-ux.md section 3): the count is only what the player can act on now, each row with its action button, and
 * ranked by what's at stake: the authority and the company itself first, then FD at risk a day where the engine's
 * figures give it, then the deadline. A tab just opened is the dot on More, never the count; an item engineering can't
 * give a button isn't an item.
 */
export interface Need {
  key: string;
  text: string;
  tab: Tab;
  /** A CSS selector for the card to scroll to. */
  target: string;
  /** With two companies, whose it is (the list names it and switches to it before opening). */
  company?: CompanyKind;
  /** The row's action, in the writer's words (R9: every badge item has one). */
  button: string;
  /** What the button does; without it, the button opens the item's card, where its fix is. */
  run?: (ev?: MouseEvent) => void;
  /** The row's icon (assets/icons). */
  icon: string;
  /** The authority or the company's survival is at stake: these rank first. */
  first?: boolean;
  /** FD a day this costs while it waits, where the engine's figures give it. */
  riskFdPerDay?: number;
  /** When it lapses or lands, as a game minute. */
  dueMin?: number;
  /** A second action beside the first (UX §1.5: a first call's Open and Pass). */
  second?: { button: string; run: (ev?: MouseEvent) => void };
  /**
   * Page batch P11, item 1: a row whose action commits a truck or spends cash (Fix, a tender's Accept, a tired driver's Send
   * home): its truck and confirm; the first tap opens P9's row in the button's place (ui/TopBar.tsx), and its action does `run`.
   */
  tap?: { t: Truck; x: TapAsk };
  /** The kind of order its press gives or leads to: while the company is wound up and the engine refuses it, the row is left out (feeview.ts windUpRefuses). */
  order?: Action["type"];
}

/** Page batch P11, item 1: a Needs you row's confirm, keyed apart from the same button's on the truck's own card. */
const needTap = (t: Truck, x: TapAsk): { t: Truck; x: TapAsk } => ({ t, x: { ...x, key: `need:${x.key}` } });

/** R9's order: what's at stake first, then FD at risk a day, then the soonest deadline; ties keep the list's order. */
export function rankNeeds(list: Need[]): Need[] {
  return list
    .map((n, i) => ({ n, i }))
    .sort((a, b) => Number(!!b.n.first) - Number(!!a.n.first) || (b.n.riskFdPerDay ?? 0) - (a.n.riskFdPerDay ?? 0) || (a.n.dueMin ?? Infinity) - (b.n.dueMin ?? Infinity) || a.i - b.i)
    .map((x) => x.n);
}

/**
 * What a truck costs a day while it earns nothing: its insurance, a lease's weekly minimum and its yard space, by the
 * week as the engine bills them, and the idle fee once an owned truck has sat past costs.idleFeeAfterDays.
 */
export function truckDayCostFd(w: World, c: Company, t: Truck): number {
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((x) => x.status !== "retired");
  const insured = t.lease !== "npc" && t.status !== "parked" && t.status !== "listed";
  const week = (insured ? c.insurance.annualPerTruck / 52 : 0) + leaseMinFor(w, t) + (fleet.length > 1 ? yardPerTruck(w, c) : 0);
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const idleFee = t.lease === "owned" && t.status === "idle" && today - t.idleSinceDay >= w.cfg.costs.idleFeeAfterDays ? w.cfg.costs.idleFeePerDay : 0;
  return week / 7 + idleFee;
}

/**
 * What needs the player. With two companies (brokerage-ux.md section 1) it counts both: each is read in view in turn,
 * and every row says whose it is.
 */
export function needs(): Need[] {
  const g = S.game;
  if (!g?.player) return [];
  if (!hasTwo(g)) return rankNeeds(needsInView(true));
  const here = kindInView(g);
  const there: CompanyKind = here === "carrier" ? "brokerage" : "carrier";
  const mine = needsInView(here === "carrier").map((n) => ({ ...n, company: here }));
  g.inView = there;
  try {
    return rankNeeds([...mine, ...needsInView(there === "carrier").map((n) => ({ ...n, key: `${there}:${n.key}`, company: there }))]);
  } finally {
    g.inView = here;
  }
}

/** The tabs just opened and not yet visited: More's dot (R9), never the red count. */
export function newTabs(): Tab[] {
  const g = S.game;
  if (!g?.player) return [];
  return teaserTabs()
    .filter((t) => tabOpen(t.id, g.w, g.player) && !visited(t.id))
    .map((t) => t.id);
}

/**
 * The company in view's needs. The carrier's (`fleet`) are everything, with the page's own (a bid's result); a brokerage
 * runs no trucks, so it has only its own money's (the trucks' needs read the carrier's trucks).
 */
function needsInView(fleet: boolean): Need[] {
  const page = fleet;
  const g = S.game!;
  const c = g.player!;
  const w = g.w;
  const out: Need[] = fleet ? safetyNeeds(w, c) : [];
  const here = (place: number) => w.net.places[place]!.name;
  // Standing (UX next-screens §1.5, §1.3): a first call to answer by its round; a market a week from a decay.
  if (fleet && standingShown(w, c)) {
    for (const l of firstCallsFor(w, c))
      out.push({ key: `firstcall:${l.id}`, order: "accept_tender", text: STANDING_UX.needCall(w.net.hubs[l.origin]!.name, hhmmOf(l.tenderUntil)), tab: "loads", target: `[data-firstcall="${l.id}"]`, button: STANDING_UX.callOpen, icon: "standing", second: { button: STANDING_UX.callPass, run: (ev) => passFirstCall(c, l, ev) } });
    for (const x of cardsUx(w, c)) if (x.decay) out.push({ key: `standing:decay:${x.hub}`, text: x.decay, tab: "standing", target: ".standingcard", button: STANDING_UX.tab, icon: "standing" });
    // The director's sprint §13: on notice, as the decay warning, only when the step down would lose a perk.
    for (const x of cardsUx(w, c)) if (x.noticeNeed && x.notice) out.push({ key: `standing:notice:${x.hub}`, text: x.notice, tab: "standing", target: ".standingcard", button: STANDING_UX.tab, icon: "standing" });
  }
  const trucks = fleet ? myTrucks() : [];
  const bal = w.ledger.balance(companyAccount(c.id));
  // Client batch W (the director's §3): a breakdown's ask on a load booked ahead, tier 3, its card on the Truck tab
  // with both answers; and (§5) a brokerage's posted load with no carrier and its pickup closing within the day.
  if (fleet)
    for (const l of w.loads.values()) {
      if (l.carrierId !== c.id || !l.releaseAsk) continue;
      const a = askFigures(w, l);
      if (!a) continue;
      out.push({ key: `ask:${l.id}`, order: "keep_load", text: WINDOWS.askTitle(truckNo(a.truck.id), here(l.originPlace), here(l.destPlace)), tab: "fleet", target: `[data-need="ask:${l.id}"]`, button: WINDOWS.riskButton, icon: "truck", dueMin: a.closesT });
    }
  if (!fleet)
    for (const x of brokerageClosing(w, c)) {
      const l = x.load;
      out.push({ key: `closing:${l.id}`, order: "rebroker_load", text: WINDOWS.brokerageClosing(here(l.originPlace), here(l.destPlace), hhmm(l.latestPickupT!), fdFull(Math.round(x.fallOffFd)), fallOffVaries(w.cfg)), tab: "book", target: `[data-need="closing:${l.id}"]`, button: WINDOWS.riskButton, icon: "money", dueMin: l.latestPickupT });
    }
  // Page batch P31, item A: a truck loan in default inside its week to restore it, ranked by what waiting puts at stake: the
  // truck's worth over the days left (for a truck still on order, the sum that keeps it).
  if (fleet)
    for (const x of loanCures(w, c)) {
      const rig = w.trucks[x.truckId - 1];
      const dueMin = (x.byDay + 1) * w.cfg.time.gameMinutesPerDay;
      const days = Math.max(1, (dueMin - w.t) / w.cfg.time.gameMinutesPerDay);
      out.push({ ...cureNeed(w, x, truckNo), tab: "finance", order: "cure_loan", target: "#fin-default", button: PENDING.cureNowButton, run: () => openFinanceAt("fin-default"), icon: "money", first: true, riskFdPerDay: (rig ? truckValue(w, rig) : x.dueFd) / days, dueMin });
    }
  // The money alarms: the debt countdown (the engine's weekly check, figures.ts debtCountdown) and low cash. What now?
  // is their button: it names the one move that helps most (nextstep.ts). None for a company being wound up already.
  if (c.liquidatingSince === null && windUpFd(w, c) < -w.cfg.insolvency.debtLimitFd) {
    const d = debtCountdown(w, c);
    const together = reserveDebtLine(w, c);
    const text = together ?? DEBT.badge(fdFull(-bal), d.n, d.of, dateLabel(d.nextDay));
    // A brokerage: its own moves, and its button opens Money (What now? answers for the carrier only).
    if (c.role === "broker") out.push({ key: `debt:${d.n}`, text: `${text} ${together ? PENDING.debtMovesBrokerReserve : PENDING.debtMovesBroker}`, tab: "money", target: ".cashcard", button: PENDING.debtBrokerButton, icon: "money", first: true, dueMin: d.nextDay * w.cfg.time.gameMinutesPerDay });
    else out.push({ key: `debt:${d.n}`, text, tab: "money", target: ".cashcard", button: NEEDS.whatNow, run: askWhatNow, icon: "money", first: true, dueMin: d.nextDay * w.cfg.time.gameMinutesPerDay });
  }
  // The Reserve (UX next-screens §3.8): cash under zero while it holds FD, its button withdrawing what cash is short (with
  // the count running, ranked with it; the Reserve covering it, the director's §15 tier-2 line); and the close window.
  const rn = reserveNeed(w, c);
  if (rn) out.push({ key: rn.key, text: rn.text, tab: "money", target: ".cashcard", button: rn.button, run: () => withdrawShort(rn.shortFd, rn.after), icon: "money", ...(rn.first ? { first: true } : {}) });
  const rc = reserveCloseNeed(w, c);
  if (rc)
    out.push({
      key: rc.key, order: "reserve_deposit",
      text: rc.text,
      tab: "money",
      target: ".reservecard",
      button: RESERVE.deposit,
      run: () => {
        setTab("money");
        openReserveSheet("deposit");
      },
      icon: "money",
    });
  // The net-30 warning, before it happens (the diaries, 2026-11-09): cash under zero ahead of the invoices due.
  const dip = bal >= 0 ? cashDipAhead(w, c) : null;
  if (dip) out.push({ key: `net30:${dip.day}`, text: PENDING.net30Warn(dateLabel(dip.day), fdFull(dip.lowFd), dateLabel(dip.landsDay)), tab: "money", target: ".net30", button: PENDING.net30WarnButton, run: () => setTab("money"), icon: "money", dueMin: dip.day * w.cfg.time.gameMinutesPerDay });
  for (const a of attentionItems()) {
    if (a.key === "cash") out.push(c.role === "broker" ? { key: a.key, text: a.text, tab: "money", target: ".cashcard", button: PENDING.debtBrokerButton, icon: "money" } : { key: a.key, text: a.text, tab: "money", target: ".cashcard", button: NEEDS.whatNow, run: askWhatNow, icon: "money" });
    if (!fleet) continue;
    if (a.key === "dispatch") out.push({ key: a.key, order: "offer_staff", text: a.text, tab: "fleet", target: `[data-need="${a.key}"]`, button: NEEDS.hireDispatcher, run: goStaff, icon: "staff" });
  }
  const locked = firstLoadLocked(w, c);
  // The player round of 2026-11-24 (item 3): a hire auto-staff held, once: a driver's on its truck's seat row below, a
  // dispatcher's (or a manager's) as its own row.
  const held = fleet && !locked ? heldHireLines(w, c, truckNo) : null;
  if (held && held.truckId === null) out.push({ key: held.key, order: "offer_staff", text: `${held.text} ${held.way}`, tab: "staff", target: `[data-need="${held.key}"]`, button: PENDING.hireHeldButton, run: goStaff, icon: "staff" });
  // Rebuilds come after everything else the player can do (QA item 8: two rebuilds ranked above a tired driver's Send
  // home while the company was in debt), and only when one is due and affordable now.
  const rebuilds: Need[] = [];
  for (const t of trucks) {
    const n = truckNo(t.id);
    const at = { tab: "fleet" as const, icon: "fleet" };
    // R9: before the first load Staff is locked (tutorial.ts), so the empty seat isn't something to act on yet.
    if (!crewed(t) && t.status !== "listed" && locked) {
      /* the first load is the next step; the seat's item comes with it */
    } else if (!crewed(t) && t.status !== "listed" && seatHeld(w, t)) {
      /* QA's 0.25.5 replay (item 2): the seat is held for a rider on the bus to it; the truck's card says who and when */
    } else if (!crewed(t) && t.status !== "listed")
      out.push({ key: `driver:${t.id}`, order: "offer_staff", text: held && held.truckId === t.id ? `${held.text} ${held.way}` : NEEDS.noDriver(n, fd(truckDayCostFd(w, c, t))), ...at, target: `[data-need="driver:${t.id}"]`, button: NEEDS.hire, run: goStaff, icon: "staff", riskFdPerDay: truckDayCostFd(w, c, t) });
    // Page batch P18, item 5: only a stop the player's own buttons may answer (rolling.ts holdNeeds); not weather.
    // Page batch P19, item 4: its expected end is the engine's (rolling.ts holdOf, Truck.stop's endT), else the minutes left.
    else if (t.breakdownMin > 0 && holdNeeds(w, t)) {
      const endT = holdOf(w, t)?.endT ?? w.t + t.breakdownMin;
      out.push({ key: `down:${t.id}`, text: NEEDS.truckDown(n, here(t.place), `${weekday(Math.floor(endT / w.cfg.time.gameMinutesPerDay))} ${hhmm(endT)}`), ...at, target: `[data-need="truck:${t.id}"]`, button: NEEDS.seeTruck, run: () => seeTruck(t.id), riskFdPerDay: truckDayCostFd(w, c, t), dueMin: endT });
    }
    if (t.defects >= 3 && (t.status === "idle" || t.status === "parked")) {
      const cost = t.defects * w.cfg.safety.maintenance.fixFdPerDefect;
      out.push({ key: `defects:${t.id}`, order: "fix_defects", text: NEEDS.defects(n, t.defects), ...at, target: `[data-need="defects:${t.id}"]`, button: NEEDS.fix(fd(cost)), run: () => act({ type: "fix_defects", truckId: t.id }, "Defects fixed"), tap: needTap(t, fixTap(w, t)) });
    }
    // A rebuild due: an owned truck worn to REBUILD_DUE or under (the shop takes it from rebuildMaxCondition, but that's when
    // it may, not when it's due), idle so the shop can take it, and one the cash covers now (R9: what the player can act
    // on; R6's card would only say "you have …"). R6's card first.
    const cond = condition(w.cfg, t);
    if (t.lease === "owned" && t.status === "idle" && cond <= REBUILD_DUE && rebuildable(w.cfg, t) && rebuildCost(w.cfg, t) <= bal) {
      const cost = rebuildCost(w.cfg, t);
      rebuilds.push({ key: `rebuild:${t.id}`, order: "rebuild_truck", text: NEEDS.rebuildDue(n, pct(cond)), ...at, target: `[data-need="truck:${t.id}"]`, button: NEEDS.rebuild(fd(cost)), run: (ev) => confirmAct({ verb: "Rebuild", item: `truck ${n}`, costFd: cost, ...rebuildLines(w, t), run: () => act({ type: "rebuild_truck", truckId: t.id }, "Your truck is in the shop for two days", "truck:rebuild") }, ev) });
    }
  }
  // R16: a driver on notice for pay (Staff.unhappyNotice; labor.ts dailyLabor lets them go at offer.day + noticeDays).
  for (const s of fleet ? w.staffByCompany.get(c.id) ?? [] : [])
    if (s.unhappyNotice && s.status === "employed" && s.offer?.companyId === 0) {
      const leaves = s.offer.day + w.cfg.labor.morale.noticeDays;
      const truck = trucks.find((t) => t.driverId === s.id || t.coDriverId === s.id);
      out.push({ key: `notice:${s.id}`, order: "set_staff_pay", text: NEEDS.notice(s.name, dateLabel(leaves)), tab: "staff", target: `[data-need="notice:${s.id}"]`, button: NEEDS.noticeButton, icon: "staff", riskFdPerDay: truck ? truckDayCostFd(w, c, truck) : undefined, dueMin: leaves * w.cfg.time.gameMinutesPerDay });
    }
  // A contract tender: Accept puts the nearest idle truck that can take it on it; with none, the button opens the card.
  for (const l of myTenders(c)) {
    const truck = trucks
      .filter((t) => t.status === "idle" && crewed(t) && t.trailer === l.equipment && emptyMiles(w, c, t.place, l.originPlace) <= handReachMi(w, c, t))
      .sort((a, b) => emptyMiles(w, c, a.place, l.originPlace) - emptyMiles(w, c, b.place, l.originPlace))[0];
    const rate = l.ownTenderRate ?? w.contracts.find((x) => x.id === l.contractId)?.ratePerMile ?? 0;
    out.push({
      key: `tender:${l.id}`,
      order: "accept_tender",
      text: NEEDS.tender(here(l.originPlace), here(l.destPlace), hhmm(l.tenderUntil)),
      tab: "fleet",
      target: `[data-need="tender:${l.id}"]`,
      icon: "loads",
      // Page batch P11, item 1: Accept books the load for the truck: P9's second tap (sitsui.ts tenderTap).
      ...(truck ? { button: NEEDS.accept, run: () => act({ type: "accept_tender", loadId: l.id, truckId: truck.id }, "Tender accepted at your contract rate"), tap: needTap(truck, tenderTap(w, truck, l)) } : { button: NEEDS.seeTender }),
      riskFdPerDay: rate * l.miles,
      dueMin: l.tenderUntil,
    });
  }
  for (const k of fleet ? offeredContracts(w, c.id) : [])
    out.push({ key: `offer:${k.id}`, order: "accept_contract", text: NEEDS.offer(here(k.originPlace), here(k.destPlace), k.loadsPerWeek), tab: "company", target: `[data-need="offer:${k.id}"]`, button: NEEDS.seeOffer, icon: "company", dueMin: (k.offerExpiresDay + 1) * w.cfg.time.gameMinutesPerDay });
  // A tired driver: Send home (idle), or Send home when idle (moving, labor.sendHomeWhileMoving); once asked, it's done.
  for (const t of fleet ? tiredTrucks() : []) {
    const d = w.staff[t.driverId - 1]!;
    if (d.wantsHome) continue;
    const idle = t.status === "idle";
    if (!idle && !sendHomeWhileMoving(w)) continue;
    // labor.homeAtOnce (the director's ruling 2): no Send home inside the home radius; standing there is home.
    if (idle && w.cfg.labor.homeAtOnce && atHomeMarket(w, c, t)) continue;
    // Send home on an idle truck is an empty run: priced, and R6's card past guard.confirmShareOfCash, as on the Truck card (QA item 8).
    // Page batch P11, item 1: either runs the truck home for days off (now, empty; or after the job, not to be called off):
    // P9's second tap, the truck card's rows (sitsui.ts homeTap, afterHomeTap).
    const days = homeDaysOf(w, c);
    out.push({ key: `tired:${t.id}`, order: "send_home", text: NEEDS.tired(d.owner ? "You" : d.name, d.awayDays), tab: "fleet", target: `[data-need="tired:${t.id}"]`, button: idle ? NEEDS.sendHome : NEEDS.sendHomeWhenIdle, run: (ev) => (idle ? sendHomePriced(t, ev) : act({ type: "send_home", truckId: t.id }, TRUCK.goingHomeToast, "truck:sendHome")), icon: "staff", tap: needTap(t, idle ? homeTap(w, c, t, "days", days) : afterHomeTap(w, c, t, "days", days)) });
  }
  // dispatcher.limits (ruling 3): a truck that has sat two days goes first, its line the sat card's title.
  // Page batch P92, item 1: while the dispatcher waits for the owner's first load by hand (firstLoadNeed), the row says so
  // and its button opens the load board for the truck.
  for (const t of fleet ? wallTrucks() : []) {
    const hold = firstLoadNeed(w, t);
    out.push({ key: `wall:${t.id}`, order: "book_load", text: hold?.text ?? (satTruck(t) ? satTitle(t) : wallLine(t)), tab: "fleet", target: `[data-need="wall:${t.id}"]`, button: hold?.button ?? NEEDS.waysOut, run: hold?.run ?? (() => waysOut(t)), icon: "fleet", riskFdPerDay: truckDayCostFd(w, c, t), ...(satTruck(t) ? { first: true } : {}) });
  }
  const stuck = fleet ? stuckTrucks() : [];
  for (const t of trucks.filter((x) => stuck.includes(x))) {
    const hold = firstLoadNeed(w, t);
    const fix = hold ?? idleFix(t);
    out.push({ key: `idle:${t.id}`, order: fix.order, text: satTruck(t) ? satTitle(t) : limitsShown(w) ? idleTitle(t) : NEEDS.idle(truckName(t), truckWhere(t), idleLabel(t)), tab: "fleet", target: `[data-need="idle:${t.id}"]`, button: fix.button, run: fix.run, icon: "fleet", riskFdPerDay: truckDayCostFd(w, c, t), ...(satTruck(t) ? { first: true } : {}), ...(hold ? { text: hold.text } : {}) });
  }
  // Page batch P1, C2: a truck with a notice posted gets "Stop empty runs" beside its line's own button; a truck with a
  // notice and no line of its own here gets one, naming where and when it runs.
  if (fleet && canStopRuns(w, c)) {
    for (const t of trucks) {
      const n = repositionNotice(w, t);
      // Page batch P19, item 3: the home rule's run home (via "home") is not the empty-run order's: no row and no button here.
      if (!n || n.via === "home") continue;
      // Page batch P17, item 12: Needs you's button opens the truck card's confirm row (stopRunsTap) instead of acting at once.
      // Page batch P18, item 11: the row of the card Needs you lands on, and only that one: the sat, wall or idle card at the top
      // of the tab where the truck has one, else the truck card's (NoticeLine's place).
      const own = out.find((x) => (x.key === `wall:${t.id}` || x.key === `idle:${t.id}`) && !x.second);
      const ask = stopRunsTap(w, c, !own ? "card" : satTruck(t) ? "sat" : own.key.startsWith("wall:") ? "wall" : "idle");
      const second = { button: PENDING.stopRuns, run: () => askStopRuns(t, ask.key, ask.sig) };
      if (own) own.second = second;
      // Page batch P2, G2: the run's figure as the notice posted it, what it takes from cash (else its cost; none before either was kept).
      else {
        // Page batch P16, item 2: where the engine's test fails as things stand (limitsui.ts noticeFate), the row says the
        // planned run won't go; it never says "runs".
        const fate = noticeFate(w, c, t);
        const hub = placeWithState(w, placeOfHub(n.hub));
        const when = whenAt(w, n.dueT ?? roundT(w, n.round));
        const text = fate && fate.cause !== null ? PENDING.needNoticeWont(truckName(t), hub, when, fate.cause) : PENDING.needNotice(truckName(t), hub, when, (n.cashFd ?? n.costFd) === undefined ? null : fdFull(Math.round((n.cashFd ?? n.costFd)!)), n.cashFd !== undefined);
        out.push({ key: `notice:${t.id}`, order: "book_load", text, tab: "fleet", target: ".noticeline", button: NEEDS.waysOut, run: () => waysOut(t), icon: "fleet", second });
      }
    }
  }
  // Page batch P18, item 4: a shoulder ticket with the night-stop tick off stays here until the owner ticks it or lets it pass.
  const ticket = fleet ? shoulderNeedOf(w, c) : null;
  const ticketed = ticket ? w.trucks[ticket.truckId - 1] : undefined;
  if (ticket && ticketed) {
    const k = w.cfg.businesses.parking;
    out.push({
      key: "shoulder",
      order: "set_night_stop",
      text: PENDING.needShoulder(truckNo(ticketed.id), fdFull(ticket.fd), whenAt(w, ticket.t), ticket.count, fdFull(ticket.sumFd), PENDING.nightStopSwitchName, w.net.places[ticket.place]?.name ?? null),
      tab: "fleet",
      target: ".nightstopname",
      button: PENDING.shoulderTick,
      run: () => act({ type: "set_night_stop", choice: "town" }, PENDING_RULES.nightStopSaved),
      icon: "fleet",
      tap: needTap(ticketed, { key: "shoulder", sig: String(ticket.t), ask: PENDING.shoulderAsk(k.stopInTownMidLeg === true, k.stopInTownMaxMi ?? null), go: PENDING.shoulderTick }),
      second: {
        button: PENDING.shoulderLeaveOff,
        run: () => {
          letShoulderPass(w, c);
          bumpData();
        },
      },
    });
  }
  if (page && S.result && !S.result.seen) out.push({ key: "result", text: NEEDS.result(S.result.won), tab: "loads", target: ".resultcard", button: NEEDS.seeResult, icon: "loads" });
  return [...out, ...rebuilds].filter((n) => !n.order || !windUpRefuses(w, c, n.order));
}

/**
 * When a rebuild is due, as against allowed (wear.rebuildMaxCondition, 85%): the config's own cheapest point to rebuild,
 * "near condition 0.6" (economy.config.ts wear's comment on the cost curves). QA item 8: "due a rebuild" fired at 81%
 * with both rebuilds left. A client figure until the key joins the config's guide block.
 */
// Client batch 8b (the writer's flag 2a): the rebuild-due line at the economy's sound condition, one figure for all three.
export const REBUILD_DUE = economyConfig.guide.soundCondition;

/**
 * Send home, priced as the Truck card prices it (R24's empty run) and through R6's card past guard.confirmShareOfCash
 * (QA item 8: the badge's Send home sent a truck 356 miles empty with no card, at −13,525 FD).
 */
export function sendHomePriced(t: Truck, ev?: MouseEvent): void {
  const w = S.game!.w;
  const r = emptyRun(w, t, t.hub, ownerOf(t).homeHub);
  confirmSpend({ verb: MOVE.sendHome, item: `truck ${truckNo(t.id)}`, costFd: r.runFd, does: MOVE.confirmHome, risk: MOVE.confirmRisk, run: () => act({ type: "send_home", truckId: t.id }, PENDING.homeTimeToast, "truck:sendHome") }, ev);
}

/** labor.sendHomeWhileMoving: send_home on a moving truck sets the standing intent (off until the bump). */
const sendHomeWhileMoving = (w: World): boolean => w.cfg.labor.sendHomeWhileMoving;

/**
 * Page batch P92, item 1: Needs you's row for a truck whose company's dispatcher waits for the owner's first load by hand
 * (sitsui.ts firstLoadHold, read only where the company's own test, ordersWaitForHand, holds): the truck, where it waits and
 * the desk's words (FIRST_LOAD.need), and the idle card's button to the load board for the truck (idleFix's). Null otherwise.
 */
function firstLoadNeed(w: World, t: Truck): { text: string; button: string; run: () => void; order: Action["type"] } | null {
  if (!ordersWaitForHand(w, ownerOf(t)) || !firstLoadHold(w, t)) return null;
  return { text: FIRST_LOAD.need(truckName(t), placeWithState(w, t.place)), button: ARRIVAL.showBoard, run: () => goLoads(t.id), order: "book_load" };
}

/** The one move for a truck stuck idle, as a button: the first fix its idle diagnosis gives. */
function idleFix(t: Truck): { button: string; run: () => void; order: Action["type"] } {
  const w = S.game!.w;
  const c = ownerOf(t);
  if (ordersWaitForHand(w, c)) return { button: ARRIVAL.showBoard, run: () => goLoads(t.id), order: "book_load" };
  if (!c.orders.some((o) => o.kind === "bid")) return { button: DISPATCHER.letBid, run: letDispatcherBid, order: "set_standing_orders" };
  return { button: TRUCK.bidByHand, run: () => goLoads(t.id), order: "place_bid" };
}

/** Opens the Truck tab on this truck's card. */
function seeTruck(id: number): void {
  selectTruck(id);
  openNeed({ key: `truck:${id}`, text: "", tab: "fleet", target: `[data-need="truck:${id}"]`, button: "", icon: "fleet" });
}

const BASIC_NAME: Record<string, string> = { hos: "hours of service", unsafe: "unsafe driving", maintenance: "vehicle maintenance", crash: "crashes" };
/**
 * R18 (the director's ruling: the road to revocation is shown at every step): the rating an audit set, while its
 * probation or a revocation date stands; the audit's date once set; an alert before its audit has a date. First in the
 * list, since the authority is what's at stake. Each opens Company's safety card, where the record and the policy are.
 */
export function safetyNeeds(w: World, c: Company): Need[] {
  const s = c.safety;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  const out: Need[] = [];
  const at = { tab: "company" as const, target: '[data-need="safety"]', button: SAFETY_NEWS.button, icon: "company", first: true };
  const bad = s.rating === "conditional" || s.rating === "unsatisfactory";
  if (bad && (s.revokeDay !== null || (s.probationUntil ?? -1) >= today || (s.ratingDay !== null && today - s.ratingDay <= 7))) {
    const name = s.rating === "conditional" ? "Conditional" : "Unsatisfactory";
    const revoke = s.rating === "unsatisfactory" && s.revokeDay !== null ? ` ${SAFETY_NEWS.revokes(dateLabel(s.revokeDay))}` : "";
    out.push({ key: `safety:rating:${s.ratingDay}`, text: `${SAFETY_NEWS.auditResult(name)} ${SAFETY_NEWS.consequence[s.rating as "conditional" | "unsatisfactory"]}${revoke}`, ...at });
  }
  if (s.reviewDay !== null && s.reviewDay >= today) out.push({ key: `safety:audit:${s.reviewDay}`, text: `${SAFETY_NEWS.auditDue(dateLabel(s.reviewDay))}${s.alerts.length ? ` ${SAFETY_NEWS.auditWhy(s.alerts.length)}` : ""}`, ...at });
  else if (s.alerts.length) out.push({ key: `safety:alert:${s.alerts.join(",")}`, text: SAFETY_NEWS.alert(s.alerts.map((a) => BASIC_NAME[a] ?? a).join(", "), w.cfg.safety.review.auditDays), ...at });
  return out;
}

/**
 * A hand bid whose load left the board before the round (booked outright by another carrier) is dropped by the engine
 * without an event, and the dispatcher bids for the truck as usual (QA's Intel replay; the trucker's lost bid): the
 * result card says so, and the Loads item lights (needs' "result").
 */
export function settleHandBids(s: Session): void {
  if (!s.player) return;
  const w = s.w;
  for (const [loadId, hb] of S.handBids) {
    const load = w.loads.get(loadId);
    if (load && load.status === "open") continue;
    S.handBids.delete(loadId);
    if (load && load.carrierId === s.player.id) continue; // ours after all: the won event has said so
    // A bid filed for a locals-first load's opening, booked first by a local carrier in the hold (leverage.localHoldHandBids).
    if (hb.filed && load && load.carrierId !== null) iuliiaSayText(PENDING_RULES.localTook);
    else iuliiaSay(load ? "result:lost" : nobodyKey(w, s.player, undefined));
    // Client batch 8b item 63: a load taken between rounds is the moment to offer "book between rounds", once.
    if (load && load.carrierId !== null && !hb.filed) {
      const key = markKey("lostBetween");
      if (!S.onboard.seen.includes(key)) setOnboard({ seen: [...S.onboard.seen, key] });
    }
    // Client batch W (the director's §5): a load nobody took by its pickup's close is gone, said so, and its follow-up
    // expires at once (nothing reposts it).
    // The engine deletes a load given up (board.ts giveUp), so the bid keeps its pickup's close (handBids.closes).
    const gone = !load && hb.closes !== undefined && w.t >= hb.closes ? WINDOWS.lostBid(hb.from ?? "", hb.to ?? "", hhmm(hb.closes)) : load && load.status === "expired" && load.carrierId === null ? lostBidLine(w, load) : null;
    pushResult({ at: S.game!.w.round, truckId: hb.truckId, won: false, from: hb.from ?? "", to: hb.to ?? "", rate: hb.rate, winning: load ? load.clearedRate : null, be: hb.be, total: 0, seen: false, winnerId: load?.carrierId ?? undefined, why: load && load.carrierId !== null ? (hb.filed ? "local" : "outright") : null, ...(gone ? { gone } : {}), lost: !gone && load && hb.truckId !== undefined ? { loadId, truckId: hb.truckId, profitAtWinningFd: profitOver(S.game!.w, S.game!.w.trucks[hb.truckId - 1], load.clearedRate, hb.be, load.miles, load), round: S.game!.w.round } : undefined });
    bumpData();
  }
}

/** Opens a waiting thing's tab (the sheet at half on a phone) and scrolls its card into view, flashing it once. */
export function openNeed(n: Need, missing?: () => void): void {
  if (n.company && S.game && kindInView(S.game) !== n.company) switchCompany(n.company);
  if (isPhone() && S.sheet === "strip") S.sheet = "half";
  setTab(n.tab);
  // Two frames: the tab renders, then the sheet has its height.
  // Page batch P16, item 7: the need's own card (needCardOf) comes top under the bar by Julia's rule (Walkthrough.tsx
  // walkTop: the nearest box that scrolls, then the window under the sticky bar), on a phone and a laptop. It had scrolled
  // its target into view by the browser's own rule, smoothly while the clock ran: that puts the target's top at the top of
  // the window, under the sticky top bar, and a small line near a card's foot (the notice's .noticeline on the truck card,
  // just above the dispatcher card) left the dispatcher card filling the screen. With no card of its own on the screen,
  // `missing` (the Needs button opens its list with the one row).
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(n.target);
      const card = needCardOf(el);
      if (!el || !card) return missing?.();
      walkTop(card);
      el.classList.remove("flash");
      void el.offsetWidth;
      el.classList.add("flash");
    }),
  );
}

/**
 * Page batch P16, item 7: the card a need's target stands for, or null when it has none of its own on the screen: the target
 * itself when it is a card; the card around a target that carries its own data-need (a row of Needs you's card) or a first
 * call's data-firstcall (the target itself when no card is around it); the card around a plain line only when that card is
 * no other thing's (it carries no data-need: the truck card's .noticeline is not the need's own card).
 */
export function needCardOf(el: Element | null): Element | null {
  if (!el) return null;
  if (el.classList.contains("card")) return el;
  const card = el.closest(".card");
  if (el.hasAttribute("data-need") || el.hasAttribute("data-firstcall")) return card ?? el;
  return card && !card.hasAttribute("data-need") ? card : null;
}

/** Says each new item once, as a toast, the moment it appears. */
const attentionSeen = new Set<string>();
export function checkAttention(): void {
  const g = S.game;
  if (!g?.player) return;
  const items = attentionItems();
  const keys = new Set(items.map((a) => `${g.kind}:${a.key}`));
  // Client batch 8e item 77 (QA: Today kept "Truck 2 has no driver and earns nothing" after the hire): an item's line is
  // keyed, and goes from the feed once the item does.
  for (const k of [...attentionSeen])
    if (!keys.has(k)) {
      attentionSeen.delete(k);
      if (k.startsWith(`${g.kind}:`)) dropKeyed(g, `need:${k.slice(g.kind.length + 1)}`);
    }
  for (const a of items) {
    const k = `${g.kind}:${a.key}`;
    if (attentionSeen.has(k)) continue;
    attentionSeen.add(k);
    toast(a.text, a.tone === "bad");
    if (a.tone === "bad") play("alert");
    // Page batch P31, item A: the feed has the loan's own line, with what happens otherwise (main.tsx, loanDefaulted).
    if (a.key.startsWith("cure:")) continue;
    pushKeyed(g, `need:${a.key}`, a.text, a.tone === "bad" ? "bad" : "warn");
  }
  // Client batch W (the director's §7): Julia on the first claim paid, the cause in figures.
  if (g.w.cfg.windows?.enabled) {
    const ev = moneyEvents(g.w, g.player, g.w.t - g.w.cfg.time.gameMinutesPerDay, 0).find((e) => e.kind === "claim" && e.ref.startsWith("claim:"));
    const line = ev ? claimCause(g.w, ev.ref, ev.fd) : null;
    if (line) iuliiaOnce("win:claim", line);
  }
}
/** The player's trucks whose driver has been out past the fatigue line or is already tired. */
export const tiredTrucks = (): Truck[] => {
  const f = GAME_CONFIG.fatigue;
  const w = S.game!.w;
  return myTrucks().filter((t) => crewed(t) && !resting(w, t) && (driverFatigue(w, t) >= f.tiredAt || w.staff[t.driverId - 1]!.awayDays >= f.roadDays));
};

export interface IdleWhy {
  why: string;
  fixes: ComponentChildren[];
}

export const goStaff = (): void => setTab("staff");
export const goLoads = (truck: number): void => {
  selectTruck(truck);
  setTab("loads");
};

/** Why one of the player's idle trucks isn't moving, and what would move it. */
export function idleWhy(t: Truck): IdleWhy {
  const w = S.game!.w;
  // Client batch 8a item 29: the truck's own company, not the company in view (engineering's dispatcher triage).
  const c = ownerOf(t);
  const hubName = w.net.hubs[t.hub]!.name;
  const trailer = TRAILER_NAME[t.trailer].toLowerCase();
  const board = <Btn help="truck.bidByHand" onClick={() => goLoads(t.id)}>{TRUCK.bidByHand}</Btn>;
  if (!crewed(t)) return { why: "It has no driver, so it can't run.", fixes: [<Btn primary help="truck.hireDriver" onClick={goStaff}>Hire a driver</Btn>] };
  if (c.authority.status !== "active") return { why: c.authority.status === "revoked" ? "Your authority is revoked. You can't haul." : "Your authority is suspended. You can't haul until it's back.", fixes: [] };
  if (t.breakdownMin > 0) return { why: holdWhy(w, t)!, fixes: [] };
  // Home time is rest, not a losing dispatcher (the director's gate, sprint 1).
  if (resting(w, t)) {
    const d = w.staff[t.driverId - 1]!;
    return { why: TRUCK.homeTime(d.owner ? "you're" : `${d.name} is`, dateLabel(d.homeUntilDay!)), fixes: [] };
  }
  // labor.homeNeedsDispatcher (the director's ruling 3): due home, away, the dispatcher off: it waits for the player.
  if (homeNoDrive(w, c) && needsHome(w, c, t) && !atHomeMarket(w, c, t) && !w.staff[t.driverId - 1]!.wantsHome) return { why: WINDOWS.homeWaitsForYou, fixes: [] };
  const bid = w.manualBids.get(t.id);
  if (bid) return { why: `Your bid of ${bid.rate.toFixed(2)}/mi is in for the next round.`, fixes: [] };
  // The first bid by hand (S9): the dispatcher waits for the owner's first call, so the fix is the board, not the orders.
  if (ordersWaitForHand(w, c)) return { why: DISPATCHER.waitingCard(hubName), fixes: [<Btn primary help="needs.showBoard" onClick={() => goLoads(t.id)}>{ARRIVAL.showBoard}</Btn>] };
  const order = c.orders.find((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid");
  if (!order) return { why: DISPATCHER.offIdle, fixes: [<Btn primary help="needs.letBid" act="set_standing_orders" onClick={letDispatcherBid}>{DISPATCHER.letBid}</Btn>, board] };
  // dispatcher.limits (the director's rulings 3, 6 and 7): from a day with no load the reason is one figure by the engine's
  // order (sitsui.ts sitFigure: nothing in reach, the region, the floor, its bids losing), with the ways out for that
  // reason (ui/SitsUI.tsx SitWays), the sat card's own; in place of the under-floor and bids-losing lines.
  const sit = idleHours(t) >= SIT_FIGURE_HOURS ? sitFigure(w, t) : null;
  if (sit) return { why: sit, fixes: [<SitWays t={t} />] };
  const floor = c.orders.find((o): o is Extract<StandingOrder, { kind: "floor" }> => o.kind === "floor");
  const maxDh = order.maxDeadheadMi;
  const loads = [...w.loads.values()].filter((l) => l.status === "open" && l.equipment === t.trailer && l.brokerId !== c.id && emptyMiles(w, c, t.place, l.originPlace) <= maxDh);
  if (loads.length === 0) {
    const best = w.net.hubs
      .map((h, i) => ({ h, i, mi: hubMiles(w, t.hub, i), n: openLoadsAt(i).filter((l) => l.equipment === t.trailer).length }))
      .filter((x) => x.i !== t.hub && x.n > 0 && x.mi <= 800 && hubOpen(w, x.i)) // freight.openMap: never a closed city
      .sort((a, b) => b.n - b.mi / 200 - (a.n - a.mi / 200))[0];
    return {
      why: `${TRUCK.noLoadsInRange(trailer, maxDh, hubName)}${best ? ` The nearest freight worth the drive is ${plural(best.n, "load")} in ${best.h.name}, ${best.mi} mi away.` : ""}`,
      fixes: [
        // Page batch P11, item 1: an empty run, paid from cash: P9's second tap with the run's own figures (sitsui.ts runTap).
        ...(best
          ? [
              (() => {
                const r = emptyRun(w, t, t.hub, best.i);
                return (
                  <TwoTap t={t} x={runTap(w, { hub: best.i, mi: r.mi, fd: r.fd, cash: r.cash }, "why")} go={() => act({ type: "reposition_truck", truckId: t.id, hubId: best.h.id }, TRUCK.sentEmpty, "truck:sendEmpty")}>
                    {(tap) => <Btn primary onClick={tap} help="truck.sendTo" helpArg={best.h.name}>{TRUCK.sendEmpty(best.h.name, best.mi)}</Btn>}
                  </TwoTap>
                );
              })(),
            ]
          : []),
        <Btn help="truck.bidByHand" onClick={() => goLoads(t.id)}>{TRUCK.bidByHand}</Btn>,
      ],
    };
  }
  if (loads.every((l) => l.hot > 0) && !canMakeHot(c, t)) return { why: `The only ${trailer} loads in range are hot, and one driver alone can't legally make a hot load's deadline.`, fixes: [<Btn primary help="needs.coDriver" onClick={goStaff}>Seat a co-driver</Btn>] };
  const blocked = loads.map((l) => vettingBlock(w, c, l)).filter((x): x is string => x !== null);
  if (blocked.length === loads.length) return { why: `You don't pass the vetting on any load in range. The reason: ${ownReason(blocked[0]!)}.`, fixes: [] };
  const floorPct = floor?.breakEvenPlusPct ?? 0;
  const running = operatingTrucks(w, c.id);
  const prof = dispatchProfile(w, c, running);
  // Only what this truck may take now, as the board reads it (its block: locals first, a tender, vetting, the authority's
  // age): the diaries' Today line counted Palm Coast's locals-first loads as "pay enough" against an empty board.
  const mayTakeNow = new Set(boardRows(w, c, t, { dest: "any", maxDh, query: "" }).filter((r) => !r.block).map((r) => r.l.id));
  if (!loads.some((l) => mayTakeNow.has(l.id))) return { why: PENDING.idleStranded(trailer), fixes: [<Btn primary help="needs.waysOut" onClick={() => waysOut(t)}>{NEEDS.waysOut}</Btn>] };
  // The board's own break-even (breakeven.ts), so the alert and the cards never disagree about what pays.
  const payable = loads.filter((l) => mayTakeNow.has(l.id) && loadFor(w, c, l).ceiling >= trueBreakEven(w, t, l, emptyMiles(w, c, t.place, l.originPlace), placeToll(w, t.place, l.originPlace), prof.foresightDays, prof.reloadWeight) * (1 + floorPct));
  if (payable.length === 0) return { why: PENDING.idleUnderFloor(loads.length, trailer, Math.round(floorPct * 100)), fixes: [board] };
  if (prof.coverage < 1) return { why: `Your dispatcher is stretched thin. You run ${running} trucks and dispatch only covers ${prof.span}, so this truck sits out about ${Math.round((1 - prof.coverage) * 100)}% of rounds.`, fixes: [<Btn primary help="needs.hireDispatcher" onClick={goStaff}>Hire a dispatcher</Btn>, board] };
  return { why: PENDING.idleBidsLosing(payable.length, trailer), fixes: [<Btn primary help="truck.bidByHand" onClick={() => goLoads(t.id)}>Bid by hand</Btn>] };
}

/**
 * QA's 0.24.1 replay, fail 3: a free driver back in a parked truck (engine assign_driver), and the truck back on the road
 * (unpark_truck), in that order.
 */
export function seatBack(truckId: number, staffId: number, ok: string, coDriverId?: number): void {
  act({ type: "assign_driver", staffId, truckId }, ok);
  if (coDriverId) act({ type: "assign_driver", staffId: coDriverId, truckId, team: true }, ok);
  act({ type: "unpark_truck", truckId }, ok);
}

/**
 * QA's 0.24.1 replay, item 9: home time is taken anywhere within the home radius (labor.ts standingAtHome,
 * map.nearbyRadiusMi); away from the home hub the line says it's near home.
 */
function homeTimeWhere(t: Truck, short = false): string {
  const w = S.game!.w;
  const home = w.companies[t.companyId - 1]!.homeHub;
  const at = placeSaid(w, t.place, short);
  return t.hub === home ? `Home time at ${at}` : PENDING.homeTimeNear(w.net.hubs[home]!.name, at);
}

/** A place's name in a status line; `short`, for a line cut at its end: a section of a city by its city alone. */
const placeSaid = (w: World, p: number, short: boolean): string => (short ? cityName(w.net, p) : placeName(w.net, p));

/** Plain-text status, for tooltips and the ticker; `short`, for a line cut at its end (placeSaid). */
export function statusText(t: Truck, short = false): string {
  const w = S.game!.w;
  const name = (i: number) => placeSaid(w, i, short);
  switch (t.status) {
    case "idle":
      return resting(w, t) ? homeTimeWhere(t, short) : `Idle at ${name(t.place)} for ${idleLabel(t)}`;
    case "toPickup":
      return `Heading empty to ${name(t.targetPlace)} for a pickup · ${Math.round(t.remainingMi)} mi`;
    case "loading": {
      // Page batch P2, G6 (with the limits on): the wait for a load not yet ready is folded into the loading (trips.ts
      // startLoading), so a truck whose load's ready time is still to come is waiting for it, not loading.
      const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
      if (limitsShown(w) && l?.readyT !== undefined && l.readyT > w.t) return PENDING.waitingForLoad(name(t.place), whenAt(w, l.readyT));
      // Page batch P4, Q2: a shipper shut when it came, as the receiver's (any company, limits on or off), after the ready wait.
      const opens = shutPickupOpens(w, t);
      return opens !== null ? FIXES.waitingForDock(name(t.place), whenAt(w, opens)) : `Loading at ${name(t.place)}`;
    }
    case "loaded":
      return `Loaded ${name(t.place)} → ${name(t.targetPlace)} · ${Math.round(t.remainingMi)} mi to go`;
    case "unloading": {
      // QA's 0.25.6 pass: at a receiver shut when it arrived, the truck waits for the opening before it unloads.
      const opens = shutDockOpens(w, t);
      return opens !== null ? FIXES.waitingForDock(name(t.targetPlace), whenAt(w, opens)) : `Unloading at ${name(t.targetPlace)}`;
    }
    case "repositioning":
      return `Running empty to ${name(t.targetPlace)} · ${Math.round(t.remainingMi)} mi`;
    case "repair":
      return "In the shop";
    case "parked":
      return `Parked at ${name(t.place)}`;
    case "listed":
      return "Listed for sale";
    default:
      return t.status;
  }
}

/** The status line on a fleet card, with the idle clock coloured as it ages; `short` in a row cut at its end (placeSaid). */
export function StatusLine({ t, short = false }: { t: Truck; short?: boolean }): ComponentChildren {
  const w = S.game!.w;
  const name = (i: number) => placeSaid(w, i, short);
  switch (t.status) {
    case "idle": {
      const bid = w.manualBids.get(t.id);
      if (!bid && ordersWaitForHand(w, ownerOf(t))) return <>{DISPATCHER.waitingCard(name(t.place))}</>;
      if (resting(w, t)) {
        // labor.homeAtOnce (the director's ruling 2): home is the home market; the line names where and which market.
        const market = homeMarketLine(w, ownerOf(t), t);
        if (market) return <>{market}</>;
        const d = w.staff[t.driverId - 1]!;
        const left = d.homeUntilDay! - Math.floor(clockMin() / 1440) - (d.drivenMinToday > 0 ? 1 : 0);
        // Page batch P18, item 8: the days off by the engine's clock (windowsui.ts daysOffClockWords).
        const clock = daysOffClockWords(w, ownerOf(t), t);
        if (clock) return <>{homeTimeWhere(t, short)}: {clock}</>;
        return (
          <>
            {homeTimeWhere(t, short)}: {plural(Math.max(1, left), "day")} off{d.drivenMinToday > 0 ? ", starting tomorrow" : " left"}
          </>
        );
      }
      // The audit: not "sat out a round" thirty seconds in; the idle clock turns amber, then red, as it ages.
      const h = idleHours(t);
      return (
        <>
          <span class={h >= IDLE_ALERT_HOURS ? "bad" : h >= 12 ? "warn" : ""}>{TRUCK.idle(name(t.place), nextRoundHour())}</span>
          {bid ? <span class="good"> · your bid {bid.rate.toFixed(2)}/mi is in</span> : null}
        </>
      );
    }
    case "loaded": {
      const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
      return (
        <>
          Loaded {name(t.place)} → {name(t.targetPlace)} · {Math.round(t.remainingMi)} mi to go{l ? ` · ${l.clearedRate.toFixed(2)}/mi` : ""}
          {/* Page batch P18, item 5: what stopped it, with the hours left (rolling.ts holdWords); red only for a breakdown or an out-of-service order. */}
          {t.breakdownMin > 0 ? <span class={holdNeeds(w, t) ? "bad" : "warn"}> · {holdWords(w, t)}</span> : null}
        </>
      );
    }
    case "parked":
      return <>Parked at {name(t.place)} (off the road; an owned truck unused for {w.cfg.costs.idleFeeAfterDays}+ days costs you {w.cfg.costs.idleFeePerDay} FD/day)</>;
    default:
      return <>{statusText(t, short)}</>;
  }
}

/** The next bidding round's hour of the day (6 or 18) and its game minute. */
function nextRound(): { hour: number; at: number } {
  const minute = clockMin();
  const hour = (minute / 60) % 24;
  const next = hour < 6 ? 6 : hour < 18 ? 18 : 30;
  return { hour: next % 24, at: minute + (next - hour) * 60 };
}
/** "18:00": the next round, for short lines. */
export const nextRoundHour = (): string => `${String(nextRound().hour).padStart(2, "0")}:00`;
/** How long until the next round: real time live, game hours in a test world. */
export function nextRoundWait(): string {
  const g = S.game!;
  const { at } = nextRound();
  return g.kind === "live" ? realUntil(g.msUntil(at)) : `${Math.ceil((at - clockMin()) / 60)}h`;
}
/** How far through the current round the clock is, 0 to 1: the pinned bid's ring (S4). */
export function roundProgress(): number {
  const { at } = nextRound();
  return Math.max(0, Math.min(1, 1 - (at - clockMin()) / (12 * 60)));
}
export function nextRoundLabel(): string {
  return `${nextRoundHour()} (in ${nextRoundWait()})`;
}

/** A brokerage's loads posted to the board: open, not held as an offer, not tendered to its own carrier (QA's S1: offers aren't posts). */
function postedCount(w: World, id: number): number {
  let n = 0;
  for (const l of w.loads.values()) if (l.brokerId === id && l.status === "open" && !l.hold && !(l.ownTenderRate !== undefined && l.tenderedTo !== 0)) n++;
  return n;
}

/**
 * The sheet's state line on a phone (copy-first-ten-minutes.md): the bids waiting on the round when there are any,
 * else the selected truck (or the first) in a few words.
 */
export function sheetLine(): string {
  const g = S.game!;
  const c = g.player;
  if (!c) return g.kind === "test" || g.writer ? (S.entry.stage === "welcome" ? FIRST_ENTRY.welcomeTitle : "Choose your home hub") : "Watching the live world";
  // With two companies the line opens with the one in view (brokerage-ux.md section 1).
  if (hasTwo(g)) return kindInView(g) === "brokerage" ? BROKERAGE.stateLine(c.name, postedCount(g.w, c.id)) : `${c.name} · ${carrierLine(g, c)}`;
  return carrierLine(g, c);
}

/** The carrier's own state line: the bids waiting on the round, else the selected truck in a few words. */
function carrierLine(g: NonNullable<typeof S.game>, c: Company): string {
  const trucks = myTrucks();
  const bids = trucks.filter((t) => g.w.manualBids.has(t.id)).length;
  if (bids) return `${bids === 1 ? "1 bid in" : `${bids} bids in`} · clears ${nextRoundHour()}`;
  const t = trucks.find((x) => x.id === S.selTruck) ?? trucks[0];
  if (!t) return "No trucks on the road";
  const name = `Truck ${truckNo(t.id)}`;
  // Under the first-bid rule the dispatcher waits for your first bid, and the truck waits at home (copy spec, S6).
  if (t.status === "idle" && ordersWaitForHand(g.w, c)) return `${name} · Waiting at ${cityName(g.w.net, t.place)} · round ${nextRoundHour()}`;
  if (t.status === "idle" && !resting(g.w, t)) return `${name} · Idle at ${cityName(g.w.net, t.place)} · round ${nextRoundHour()}`;
  return `${name} · ${statusText(t, true)}`;
}

/** The carrier's state line whichever company is in view (the company switch's row): read in its view, as needs() reads each. */
export function carrierNow(): string {
  const g = S.game!;
  const was = g.inView;
  g.inView = "carrier";
  try {
    return carrierLine(g, g.carrier!);
  } finally {
    g.inView = was;
  }
}

/**
 * How easily a truck of this type reloads after delivering at a hub: the engine's word (freight.ts reloadGrade, page batch
 * P90), which with freight.openMap measures a hub against the open hubs only.
 */
export function reloadLabel(hub: number, eq: Equipment): ReloadGrade {
  return reloadGrade(S.game!.w, hub, eq);
}
export function reloadClass(hub: number, eq: Equipment): string {
  const g = reloadGrade(S.game!.w, hub, eq);
  return g === "good" ? "good" : g === "fair" ? "" : "bad";
}
/** The origin's season for this trailer, when it's moving rates noticeably. */
export function seasonSwing(hub: number, eq: Equipment): number {
  return seasonality(S.game!.w, hub, eq, Math.floor(clockMin() / 1440)).rate - 1;
}
export function SeasonNote({ hub, eq }: { hub: number; eq: Equipment }): ComponentChildren {
  const swing = seasonSwing(hub, eq);
  if (Math.abs(swing) < 0.05) return null;
  return (
    <span class={swing > 0 ? "good" : "bad"}>
      {swing > 0 ? "in season" : "off season"} {signedPct(swing)}
    </span>
  );
}

// --- People ------------------------------------------------------------------------

export function Stars({ skill }: { skill: number }): ComponentChildren {
  const n = stars(skill);
  return (
    <span class="stars" title={`${Math.round(skill * 100)}% skill`}>
      {"★".repeat(n)}
      {"☆".repeat(5 - n)}
    </span>
  );
}
export const moraleWord = (m: number): string => (m >= 0.65 ? "happy" : m >= 0.45 ? "settled" : m >= 0.3 ? "restless" : "unhappy");
export const moraleClass = (m: number): string => (m >= 0.45 ? "good" : m >= 0.3 ? "warn" : "bad");
export const staffPay = (s: Staff, x: number): string => (s.kind === "driver" ? `${x.toFixed(2)} FD/mi` : `${fd(x)} FD/wk`);
/** At a hub (or in the shop), where a crew can change. */
export const atHub = (t: Truck): boolean => t.status === "idle" || t.status === "parked" || t.status === "repair";

/** Days out and fatigue, for a driver. */
export function FatigueTag({ s }: { s: Staff }): ComponentChildren {
  const f = GAME_CONFIG.fatigue;
  const out = s.awayDays > 0 ? ` · ${s.awayDays} d out` : "";
  if (s.fatigue >= f.tiredAt)
    return (
      <>
        {out} · <span class="bad">tired {pct(s.fatigue)}</span>
      </>
    );
  if (s.fatigue >= f.tiredAt / 2)
    return (
      <>
        {out} · <span class="warn">getting tired {pct(s.fatigue)}</span>
      </>
    );
  return <>{out}</>;
}

/** Who drives a truck, for its fleet card. */
export function CrewLine({ t }: { t: Truck }): ComponentChildren {
  const w = S.game!.w;
  if (!crewed(t)) return <span class="bad">It has no driver, so it can't run.</span>;
  const d = w.staff[t.driverId - 1]!;
  const co = t.coDriverId ? w.staff[t.coDriverId - 1]! : null;
  const who = (s: Staff) => (
    <>
      {s.owner ? "You" : s.name} <Stars skill={s.skill} />
      <FatigueTag s={s} />
    </>
  );
  return (
    <>
      Driver: {who(d)}
      {co ? <> · team with {who(co)}</> : null} · {t.wagePerMile.toFixed(2)} FD/mi
      {t.defects > 0 ? <span class="warn"> · {plural(t.defects, "defect")}</span> : null}
    </>
  );
}

export const marketPayOf = (s: Staff): number => marketPay(S.game!.w, s.kind, s.skill);
export const truckName = (t: Truck): string => `Truck ${truckNo(t.id)}`;

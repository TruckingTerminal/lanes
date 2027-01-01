import { MENUS } from "./copy-menus.js";
import { clearsAt, clocksAt, raiseCeiling, roundT, urgencyStep, tenderReleaseCost, dockHoursAt, lastOpenEnd, nextOpen, AHEAD_STATUSES, canMake, claimFd, clearsWhen, companyAccount, crewed, homeCallOffOn, hubMiles, offAtHomeTrucks, dayOf, fallOffFdNow, freeOf, lostShare, memoryLift, npcKey, pickupReachT, releaseStopOf, resting, urgent, waitingAtDock, weekdayName, whenLabel, windowsOn, type Company, type Free, type Load, type Reach, type Truck, type World } from "@lanes/engine";
import { COMMODITIES } from "@lanes/data";
import { BIDRAIL } from "./copy-bid.js";
import { WINDOWS } from "./copy-windows.js";
import { FIXES } from "./copy-fixes.js";
import { PENDING } from "./copy-pending.js";
import { fdFull, hhmm, pct, shortDate, weekday } from "./format.js";
import { deliveryEtaMin, etaMin } from "./rolling.js";
import { lostFreightLifts } from "./rateset.js";
import { cityName, placeLabel, placeName } from "./placewords.js";
import { claimCosts, releaseStanding } from "./standingui.js";

/**
 * Delivery windows on the page (client batch W; the director's design, director-windows-screens-2026-11-13.md): every
 * deadline as a clock time before the player commits, every claim in FD. The figures only, from the engine (windows.ts:
 * canMake, freeOf, the claim shares); the screens word them with copy-windows.ts. Everything here is null or empty with
 * windows.enabled off, so today's screens are unchanged.
 */

const place = (w: World, i: number): string => placeName(w.net, i);
/** Page batch P17, item 9: a place with its state, as the board gives it (limitsui.ts placeWithState, which imports this file). */
const placeSt = (w: World, i: number): string => placeLabel(w.net, i);
/** Hours and minutes as the sheet says a margin: "16 h", "3 h 20 min", "40 min". */
export function spanLabel(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h === 0 ? `${r} min` : r === 0 || h >= 10 ? `${h} h` : `${h} h ${r} min`;
}
/**
 * Client batch X (QA's 0.25.0 replay, fail 1): a weekday alone is ambiguous once windows run a week out ("Ready Tue 07:00"
 * was last Tuesday on one card and next Tuesday two rows down). A time 6 or more calendar days from today carries its date
 * ("Fri Jan 19 15:38"), and the load sheet dates every time (`dated`). Nearer, the weekday names one day only.
 */
export function whenAt(w: World, t: number, dated = false): string {
  const day = dayOf(t, w.cfg);
  if (!dated && Math.abs(day - dayOf(w.t, w.cfg)) < 6) return whenLabel(w, t);
  const [wd, hm] = whenLabel(w, t).split(" ");
  return `${wd} ${shortDate(day)} ${hm}`;
}
/**
 * QA's 0.25.6 pass: a truck at a first-come receiver that was shut when it arrived waits as `unloading` until the dock
 * opens (trips.ts startUnloading; docks.ts deliveryWait). The opening it waits for, while it waits; else null. It reads
 * only the engine's own figures, the arrival (load.arrivedT) and the dock's hours, never deliveryWait itself, which draws
 * a missed slot's wait.
 */
export function shutDockOpens(w: World, t: Truck): number | null {
  if (t.status !== "unloading" || t.loadId === null || !w.cfg.docks.enabled) return null;
  const l = w.loads.get(t.loadId);
  if (!l || l.arrivedT === undefined) return null;
  const h = dockHoursAt(w, l, "delivery");
  if (!h) return null;
  const opens = nextOpen(w, l.arrivedT, h);
  return opens > l.arrivedT && w.t < opens ? opens : null;
}
/**
 * Page batch P4, Q2: at a first-come shipper shut when the truck came (docks.ts pickupWait, folded into the loading by
 * trips.ts startLoading), the opening it waits for; null while it waits for the load's ready time, once the dock is open,
 * or with docks off. The engine keeps no arrival at the pickup: a dock shut now with the truck's dwell running past the
 * opening is one it waits at (a loading begun before the close ends within the dock's shut hours).
 */
export function shutPickupOpens(w: World, t: Truck): number | null {
  if (t.status !== "loading" || t.loadId === null || !w.cfg.docks.enabled) return null;
  const l = w.loads.get(t.loadId);
  if (!l || (l.readyT !== undefined && l.readyT > w.t)) return null;
  const h = dockHoursAt(w, l, "pickup");
  if (!h) return null;
  const opens = nextOpen(w, w.t, h);
  return opens > w.t && t.dwellMin >= opens - w.t ? opens : null;
}
/** A ready time: one already past reads as past ("since Tue 07:00"), never as a bare weekday that could be next week's. */
export const readyAt = (w: World, ready: number, dated = false): string => (ready < w.t ? WINDOWS.readySince(whenAt(w, ready, dated)) : whenAt(w, ready, dated));

const roundMinutes = (w: World): number => w.cfg.time.gameMinutesPerDay / w.cfg.time.boardRoundHours.length;

/** The load card's line (§1): ready, pick up by, deliver by; the same-day mark and premium; the last rounds' line. */
export interface WindowLine {
  ready: string;
  /** Ready today: the card's small "Today" mark. */
  today: boolean;
  pickupBy: string;
  deliverBy: string;
  /** In its last rounds (windows.urgencyRounds): when the pickup closes. */
  closing: string | null;
  /** The same-day premium as the pay says it ("10%"), or null. */
  sameDay: string | null;
}
export function windowLine(w: World, l: Load, dated = false): WindowLine | null {
  if (!windowsOn(w) || l.latestPickupT === undefined || l.latestDeliveryT === undefined) return null;
  const ready = l.readyT ?? w.t;
  return {
    ready: readyAt(w, ready, dated),
    today: dayOf(ready, w.cfg) <= dayOf(w.t, w.cfg),
    pickupBy: whenAt(w, l.latestPickupT, dated),
    deliverBy: whenAt(w, l.latestDeliveryT, dated),
    closing: urgent(w, l) && l.latestPickupT > w.t ? whenAt(w, l.latestPickupT, dated) : null,
    sameDay: l.sameDay ? `${Math.round((w.cfg.windows!.sameDayPremium - 1) * 100)}%` : null,
  };
}

/**
 * Where an open load's price for carrier `c` goes from the next round on, if nobody takes it: "rising" from that round;
 * "later", once it is in its last rounds; "holds", not before it is taken or lost (a player's own freight, a brokerage's
 * load its shipper's raise doesn't reach, a contract's tender, a price at its top, a pickup that closes by the round). The
 * engine's own step (windows.ts urgencyStep), run on a copy of the load.
 */
export type RatePath = "rising" | "later" | "holds";
export function ratePath(w: World, c: Company | null, shown: Load): RatePath {
  const l = w.loads.get(shown.id) ?? shown;
  if (!windowsOn(w) || l.latestPickupT === undefined) return "rising"; // a load with no window goes up at every round (board.ts rollover)
  const next = roundT(w, w.round + 1);
  if (l.latestPickupT <= next || (l.contractId !== 0 && l.tenderedTo !== 0)) return "holds";
  const on = { ...l };
  const priceOf = (x: Load): number => (c ? clearsAt(w, x, c.id, x.bookNow) : x.bookNow);
  if (!urgencyStep(w, on, raiseCeiling) || !(priceOf(on) > priceOf(l) + 0.005)) return "holds";
  return l.latestPickupT - next <= w.cfg.windows!.urgencyRounds * roundMinutes(w) ? "rising" : "later";
}

/** Julia's key when a bid by hand didn't win and nobody else took the load (copy.ts IULIIA_SAY): by where its price goes now, or that it has left the board. */
export function nobodyKey(w: World, c: Company | null, l: Load | undefined): string {
  if (!l) return "result:nobodyGone";
  return { rising: "result:nobody", later: "result:nobodyLater", holds: "result:nobodyHolds" }[ratePath(w, c, l)];
}

/**
 * Why a bid placed now for this truck can't win the load at the next round: its pickup closes by then ("closes"), or the
 * round's own check (engine board.ts manualRoundBids: canMake from the round's minute) finds the truck can't make the pickup
 * or the delivery setting out then. `at`, when it would be there; `needT`, when it has to be, windows.planMarginMinutes
 * before `closeT`.
 */
export interface BidMiss {
  why: "closes" | "pickup" | "delivery" | "other";
  roundT: number;
  at: number;
  needT: number;
  closeT: number;
}
/**
 * bidMiss for one truck's loads, the truck read once. An idle truck is asked as the engine will read it at the round's minute
 * (standingOrders.ts clocksAt). One on a job may end it sooner than planned and have its hours back sooner, so nothing is
 * said of it but what holds whenever it ends: with its job planned to end before the round, no truck that waits for the
 * round is at a pickup windows.planMarginMinutes before one that closes sooner than that after it. One still on its job at
 * the round: nothing, unless the pickup closes by then.
 */
export function bidMissFor(w: World, c: Company, t: Truck): (l: Load) => BidMiss | null {
  const at = roundT(w, w.round + 1);
  let read: { w: World; t: Truck; free: Free; idle: boolean } | null | undefined;
  const truckThen = () => {
    if (read !== undefined) return read;
    const v = clocksAt(w, c, t, at);
    if (v) return (read = { w: v.w, t: v.truck, free: freeOf(v.w, v.truck), idle: true });
    const free = freeOf(w, t);
    if (free.why !== null || free.run.t >= at) return (read = null);
    const run = free.run.copy();
    run.until(at);
    return (read = { w, t, free: { ...free, run }, idle: false });
  };
  return (l) => {
    if (!windowsOn(w) || l.latestPickupT === undefined) return null;
    const margin = w.cfg.windows.planMarginMinutes ?? 0;
    if (l.latestPickupT <= at) return { why: "closes", roundT: at, at, needT: l.latestPickupT - margin, closeT: l.latestPickupT };
    const then = truckThen();
    if (!then || (!then.idle && l.latestPickupT - margin >= at)) return null;
    const r = canMake(then.w, then.t, l, then.free);
    if (r.ok) return null;
    const closeT = r.why === "delivery" ? l.latestDeliveryT! : l.latestPickupT;
    return { why: r.why === "pickup" || r.why === "delivery" ? r.why : "other", roundT: at, at: r.why === "delivery" ? r.deliverT : r.pickupT, needT: closeT - margin, closeT };
  };
}
export const bidMiss = (w: World, c: Company, t: Truck, l: Load): BidMiss | null => bidMissFor(w, c, t)(l);

/** bidMiss in words, with where the truck has to be; `book`: Book now can still get the load. */
export function bidMissLine(w: World, l: Load, m: BidMiss, truckNo: number, book: boolean): string {
  if (m.why === "closes") return BIDRAIL.shutsFirst(hhmm(m.closeT), book);
  const margin = m.closeT - m.needT;
  const line =
    m.why === "pickup"
      ? BIDRAIL.roundLate(whenAt(w, m.roundT), truckNo, place(w, l.originPlace), whenAt(w, m.at), whenAt(w, m.needT), margin > 0 ? spanLabel(margin) : null)
      : m.why === "delivery"
        ? BIDRAIL.roundLateDelivery(whenAt(w, m.roundT), truckNo, place(w, l.destPlace), whenAt(w, m.at), whenAt(w, m.needT), margin > 0 ? spanLabel(margin) : null)
        : BIDRAIL.roundMisses(whenAt(w, m.roundT), truckNo);
  return book ? `${line} ${BIDRAIL.onlyBook}` : line;
}

/** A truck that may book its next load now (§2): on a job, crewed, nothing booked ahead yet (engine AHEAD_STATUSES). */
export const aheadable = (w: World, t: Truck): boolean => windowsOn(w) && t.status !== "idle" && AHEAD_STATUSES.has(t.status) && t.nextLoadId === undefined && crewed(t);
/**
 * A truck the board may book for: idle, or one that may book ahead; never one that already holds its next load (client
 * batch X, fail 3: rule H's hold on an idle truck at home looked bookable until Book now refused it).
 */
export const boardable = (w: World, t: Truck): boolean => t.nextLoadId === undefined && (t.status === "idle" || aheadable(w, t));

/**
 * Why this truck can't take a booking now (fail 3), said up front: `line` on the board's chips, `short` in the truck
 * picker beside its disabled option. The engine's own refusals (actions.ts place_bid, board.ts bookLoad): a next load
 * already held (rule H's hold while its driver is home, or one booked ahead), no driver, or a job that can't book ahead.
 * Null when it can book.
 */
export function bookBar(w: World, t: Truck, truckNo: number): { line: string; short: string } | null {
  if (t.nextLoadId !== undefined) {
    if (t.status === "idle" && resting(w, t)) {
      const d = w.staff[t.driverId - 1]!;
      const back = whenAt(w, d.homeUntilDay! * w.cfg.time.gameMinutesPerDay);
      return { line: WINDOWS.heldDaysOff(truckNo, d.name, back), short: WINDOWS.whyHeld(back) };
    }
    return { line: WINDOWS.twoDeep(truckNo), short: WINDOWS.whyHasNext };
  }
  if (!crewed(t)) return { line: WINDOWS.whyNoDriver, short: WINDOWS.whyNoDriver };
  if (t.status !== "idle" && !aheadable(w, t)) return { line: WINDOWS.whyBusy, short: WINDOWS.whyBusy };
  return null;
}

/** When and where a busy truck is free of its job in hand (freeOf), for the picker and the board's head. */
export function freeAt(w: World, t: Truck): { t: number; place: number; label: string; placeName: string } {
  const f = freeOf(w, t);
  return { t: f.run.t, place: f.place, label: whenAt(w, f.run.t), placeName: place(w, f.place) };
}

/** canMake's refusal as the card's single chip (R22), in the director's words; null when it makes it. */
export function reachChip(w: World, l: Load, r: Reach, truckNo: number): string | null {
  if (r.ok) return null;
  if (r.why === "ahead") return WINDOWS.twoDeep(truckNo);
  // Client batch X2 (QA's batch X re-check, item 1): the close carries its day too, by fail 1's rule ("after the Fri 18:00
  // pickup"; dated 6 or more days out).
  // Page batch P2, G10 (with the limits on): canMake refuses an arrival with less than windows.planMarginMinutes to spare,
  // so one at or before the close says it is too tight to plan on; one after the close keeps its line.
  if (r.why === "pickup" && r.pickupT <= l.latestPickupT! && w.cfg.dispatcher.limits.enabled) return PENDING.cantPickupTight(truckNo, place(w, l.originPlace), whenAt(w, r.pickupT), spanLabel(w.cfg.windows?.planMarginMinutes ?? 0), whenAt(w, l.latestPickupT!));
  // Page batch P18, item 10: the load by its lane, since the chip can stand where no card shows it (logic.tsx wallAt).
  if (r.why === "pickup") return PENDING.cantPickupLoad(truckNo, place(w, l.originPlace), place(w, l.destPlace), whenAt(w, r.pickupT), whenAt(w, l.latestPickupT!));
  if (r.why === "delivery") return WINDOWS.cantDeliver(truckNo, place(w, l.destPlace), whenAt(w, r.deliverT), whenAt(w, l.latestDeliveryT!));
  if (r.why === "daysOff") return FIXES.cantDaysOff(truckNo, whenAt(w, r.freeT), whenAt(w, l.latestPickupT!)); // the director's ruling 17
  return null;
}

/**
 * Client batch X2 (QA's batch X re-check, item 3): a one-truck company's board while its truck is on a job and already holds
 * its next load: which load, and its pickup's close.
 */
export function busyNextLine(w: World, t: Truck, truckNo: number): string {
  const l = w.loads.get(t.nextLoadId!)!;
  return WINDOWS.busyNextBooked(truckNo, place(w, l.originPlace), place(w, l.destPlace), whenAt(w, l.latestPickupT ?? l.appointmentT));
}

/** canMake for the board: only while windows are on, and only where it applies (a busy truck, or a windowed load). */
export function reachFor(w: World, t: Truck, l: Load, free?: Free | null): Reach | null {
  if (!windowsOn(w) || (t.status === "idle" && l.latestPickupT === undefined)) return null;
  return canMake(w, t, l, free ?? freeOf(w, t));
}

/**
 * The claims a booking at `rate` carries (the economy's shares of the pay as booked, windows.ts claimOn), each the engine's
 * own figure (windows.ts claimFd). Page batch P30, item 6: with no rate, the load's own claim rate as the engine charges it,
 * its claimRate where it has one (a hand bid won under Book now: windows.claimsOnBookNow), else the rate won.
 */
export function claimsAt(w: World, l: Load, rate?: number): { noShowFd: number; lateFd: number; releaseEarlyFd: number; releaseUrgentFd: number } {
  const k = w.cfg.windows!;
  const on: Load = rate === undefined ? l : { ...l, clearedRate: rate, claimRate: rate };
  return { noShowFd: claimFd(on, k.noShowClaimShare), lateFd: claimFd(on, k.lateClaimShare), releaseEarlyFd: claimFd(on, k.cancelClaimShare.early), releaseUrgentFd: claimFd(on, k.cancelClaimShare.urgent) };
}

/** Page batch P30, item 6: a load whose claims are priced on Book now, not the rate won (Load.claimRate), says so; else null. */
export function claimRateLine(l: Load): string | null {
  return l.claimRate !== undefined && Math.abs(l.claimRate - l.clearedRate) >= 0.005 ? PENDING.claimOnBookNow(l.claimRate.toFixed(2)) : null;
}

/** When a load enters its last rounds: from then a release pays the urgent share. */
export const urgentFrom = (w: World, l: Load): number => (l.latestPickupT ?? w.t) - w.cfg.windows!.urgencyRounds * roundMinutes(w);

/**
 * The sheet's "What you're agreeing to" (§1), at the rate the button books: the no-show and late claims, the release's
 * two prices (only for a booking ahead: the engine releases only those), and the truck's own projection (canMake) with its
 * slack; under four hours of slack, the tight line.
 */
/** When a perishable spoils under windows.spoilAfterDeadline: its spoil hours past Deliver by; null for freight that keeps, or with the rule off. */
export function spoilAt(w: World, l: Load): number | null {
  const h = COMMODITIES[l.commodity]?.spoilHours ?? null;
  return h !== null && windowsOn(w) && w.cfg.windows.spoilAfterDeadline && l.latestDeliveryT !== undefined ? l.latestDeliveryT + h * 60 : null;
}

/** What each agreement line is, so its standing cost and explain key follow it wherever it sits (agreeShown). */
export type AgreeKind = "noShow" | "late" | "spoil" | "release" | "truck" | "due";

/**
 * The truck's own plan for a load as the sheet's truck line gives it ("delivers about Sat Jan 13 23:28"), or null when the
 * engine's plan says it can't make it. QA's 0.25.6 pass, item 2: the figures as the truck runs them. The plan's margin at
 * the shipper's dock counts from the arrival (windows.marginFromArrival), so a load ready Fri 18:00 at a dock that shuts at
 * 19:00 delivers as trips.ts loads it, at 18:00, not days later from a Monday loading. The booking's yes or no stays the
 * engine's own (r.ok): with the switch off this plan only ever delivers earlier, so it never shows a truck line the booking
 * would refuse. Page batch P7, item 7: the dock warning's receiver line reads its arrival too.
 */
export function truckPlan(w: World, t: Truck, l: Load, r0?: Reach): Reach | null {
  if (!windowsOn(w)) return null;
  const r = r0 ?? canMake(w, t, l);
  if (!r.ok) return null;
  const run = w.cfg.windows!.marginFromArrival ? r : canMake(w, t, l, freeOf(w, t, true));
  return run.ok ? run : r;
}

export function agreement(w: World, t: Truck, l: Load, rate: number, truckNo: number): { lines: string[]; kinds: AgreeKind[]; tight: string | null; spareMin: number | null } | null {
  if (!windowsOn(w) || l.latestPickupT === undefined || l.latestDeliveryT === undefined) return null;
  const cl = claimsAt(w, l, rate);
  const fd = (x: number) => fdFull(Math.round(x));
  // The sheet's lines date every time (fail 1), the projection's arrival too: "at Salem by 16:48" sat beside "Dock opens Fri
  // Jan 12 07:00" with no day of its own.
  const at = (x: number) => whenAt(w, x, true);
  const lines = [WINDOWS.agreeNoShow(at(l.latestPickupT), fd(cl.noShowFd)), WINDOWS.agreeLate(at(l.latestDeliveryT), fd(cl.lateFd))];
  const kinds: AgreeKind[] = ["noShow", "late"];
  // windows.spoilAfterDeadline (the director's sprint ruling §10): a perishable spoils its hours past Deliver by, read at the
  // arrival, and the cargo claim is the commodity's share of its value (trips.ts deliver).
  const spoil = spoilAt(w, l);
  if (spoil !== null) {
    lines.push(WINDOWS.agreeSpoil(at(spoil), fd(w.cfg.commodities.spoilClaimShare * l.cargoValue)));
    kinds.push("spoil");
  }
  if (aheadable(w, t)) {
    const from = urgentFrom(w, l);
    lines.push(w.t < from ? WINDOWS.agreeRelease(at(from), fd(cl.releaseEarlyFd), fd(cl.releaseUrgentFd)) : WINDOWS.agreeReleaseLate(fd(cl.releaseUrgentFd)));
    kinds.push("release");
  }
  const r = canMake(w, t, l);
  let spareMin: number | null = null;
  const shown = r.ok ? truckPlan(w, t, l, r) : null;
  if (shown) {
    spareMin = l.latestDeliveryT - shown.deliverT;
    const free = shown.freeT > w.t ? at(shown.freeT) : "";
    // Page batch P2, G5 (with the limits on): when loading starts later than the arrival (canMake's loadT: the load not
    // ready yet, or the dock shut), the line says the truck waits and when it loads.
    const loadT = shown.loadT ?? shown.pickupT;
    lines.push(
      w.cfg.dispatcher.limits.enabled && loadT > shown.pickupT + 0.5
        ? PENDING.agreeTruckWaits(truckNo, free, place(w, shown.freePlace), place(w, l.originPlace), at(shown.pickupT), at(loadT), at(shown.deliverT), spanLabel(spareMin))
        : WINDOWS.agreeTruck(truckNo, free, place(w, shown.freePlace), place(w, l.originPlace), at(shown.pickupT), at(shown.deliverT), spanLabel(spareMin)),
    );
    kinds.push("truck");
  }
  const due = dueFirstLine(w, t, r.ok ? r.pickupT : l.latestPickupT);
  if (due) {
    lines.push(due);
    kinds.push("due");
  }
  return { lines, kinds, tight: spareMin !== null && spareMin < 4 * 60 ? WINDOWS.tight(spanLabel(spareMin)) : null, spareMin };
}

/**
 * The agreement's lines as the load sheet shows them (UX next-screens §1.4): the no-show, late and release lines gain the
 * standing each costs, for a load that builds it (as the release Confirms say it), and their explain keys, found by kind.
 * QA's 0.25.4 re-check: by place, a perishable's spoil line in third took the release's cost and key, and the release
 * line, fourth, lost both.
 */
export function agreeShown(w: World, c: Company, l: Load, a: NonNullable<ReturnType<typeof agreement>>): { text: string; key: string | null }[] {
  const costs = claimCosts(w, c, l);
  const KEY: Partial<Record<AgreeKind, string>> = { noShow: "claim.noShow", late: "claim.late", release: "claim.lost" };
  return a.lines.map((line, i) => {
    const kind = a.kinds[i]!;
    const cost = costs && (kind === "noShow" || kind === "late" || kind === "release") ? costs[kind] : undefined;
    return { text: cost ? line.replace(/\.\s*$/, `${cost}.`) : line, key: KEY[kind] ?? null };
  });
}

/**
 * labor.dueHomePlan (the director's ruling 17): the sheet's line when the truck's driver comes due home by the pickup's day.
 * The load goes first, and the days off wait until they're home with nothing booked. Null when the driver is on days off.
 */
export function dueFirstLine(w: World, t: Truck, pickupT: number): string | null {
  if (w.cfg.labor.dueHomePlan?.enabled !== true || !t.driverId || !t.companyId) return null;
  const d = w.staff[t.driverId - 1]!;
  const today = dayOf(w.t, w.cfg);
  if (d.homeUntilDay !== null && d.homeUntilDay > today) return null;
  const hm = w.companies[t.companyId - 1]!.orders.find((o) => o.kind === "homeTime");
  if (!hm || hm.kind !== "homeTime") return null;
  const dueDay = today + Math.max(0, hm.afterDays - d.awayDays);
  if (dueDay > dayOf(pickupT, w.cfg)) return null;
  const day = dueDay <= today ? FIXES.dueToday : weekdayName(dueDay * w.cfg.time.gameMinutesPerDay, w.cfg);
  return FIXES.dueFirst(d.owner ? null : d.name, day);
}

/** The truck card's two lines (§2): the job in hand and the load booked after it. */
export function nowNext(w: World, c: Company, t: Truck): { now: string | null; next: string | null } {
  if (!windowsOn(w)) return { now: null, next: null };
  const cur = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  const nxt = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  if (!nxt) return { now: null, next: null };
  // Page batch P17, item 9: the lanes with states, as the board gave them.
  const now = cur ? WINDOWS.nowLine(placeSt(w, cur.originPlace), placeSt(w, cur.destPlace), whenAt(w, deliveryEtaMin(w, t, c, cur))) : null;
  return { now, next: WINDOWS.nextLine(placeSt(w, nxt.originPlace), placeSt(w, nxt.destPlace), whenAt(w, nxt.latestPickupT ?? nxt.appointmentT)) };
}

/**
 * Client batch X (QA's 0.25.0 replay, fail 2): Release asks first, on the confirm card letting a driver go uses. Its
 * figures: the claim in FD as the engine takes it (windows.ts claimOn), what it does, and the mark on the record.
 * Fleet.tsx adds the run. QA's 0.25.2 replay (the producer's call): under windows.claimsInFull the engine takes the claim
 * in full, into the red like any bill, so the card names it in full and the release stays on past the cash, saying it
 * puts the company into debt; off, the claim is held to the cash as before.
 */
export function releaseCard(w: World, c: Company, l: Load, claimFd: number, truckNo: number): { verb: string; item: string; costFd: number; does: string; risk: string; destructive: true; intoDebt?: (fd: string) => string } {
  return { verb: "Release", item: WINDOWS.releaseItem(l.id), costFd: releaseCostFd(w, c, claimFd), does: WINDOWS.releaseDoes(place(w, l.originPlace), place(w, l.destPlace), truckNo), risk: withTender(w, c, l, claimFd, withStanding(w, c, l, WINDOWS.releaseRisk)), destructive: true, ...(w.cfg.windows?.claimsInFull === true ? { intoDebt: FIXES.releaseIntoDebt } : {}) };
}
/** QA's 0.25.4 replay: a release's risk with the standing it costs (windows.ts releaseLoad's standingHit), as the booking sheet says it. */
const withStanding = (w: World, c: Company, l: Load, risk: string): string => {
  const s = releaseStanding(w, c, l);
  return s ? `${risk} ${s}` : risk;
};
/**
 * Page batch P32, item B (contracts.releaseCountsRefused): a load the company accepted as its contract's tender, released,
 * counts as that tender refused (contracts.ts tenderReleaseCost, on the claim as the engine charges it): the contract's
 * acceptance after it, what the stake loses (left out at 0), and whether the contract ends; then that missing
 * its pickup counts as refused too. Null where the engine counts nothing: not such a tender, a breakdown's ask on it, a
 * bot, the switch off.
 */
export function tenderReleaseLines(w: World, c: Company, l: Load, claimFd: number): string | null {
  const x = tenderReleaseCost(w, c, l, claimChargedFd(w, c, claimFd));
  if (!x) return null;
  return `${PENDING.tenderRelease(pct(x.acceptance), x.slashFd >= 0.5 ? fdFull(Math.round(x.slashFd)) : null, x.ends)} ${PENDING.tenderNoShow}`;
}
const withTender = (w: World, c: Company, l: Load, claimFd: number, risk: string): string => {
  const t = tenderReleaseLines(w, c, l, claimFd);
  return t ? `${risk} ${t}` : risk;
};
/** The claim as windows.ts claimOn charges it, to the cent: in full under windows.claimsInFull, else never more than the cash. */
const claimChargedFd = (w: World, c: Company, claimFd: number): number => (w.cfg.windows?.claimsInFull === true ? claimFd : Math.min(claimFd, Math.max(0, w.ledger.balance(companyAccount(c.id)))));
/** The claim as the engine takes it (windows.ts claimOn): in full under windows.claimsInFull, else never more than the cash. */
export function releaseCostFd(w: World, c: Company, claimFd: number): number {
  return Math.round(w.cfg.windows?.claimsInFull === true ? claimFd : Math.min(claimFd, Math.max(0, w.ledger.balance(companyAccount(c.id)))));
}

/**
 * windows.releaseCurrent (the director's sprint §1): the load a truck is heading to, or waits for at the dock before it's
 * ready (the red team's 0.25.3 pass, finding 3), while it can still be released: the claim at today's share, the town the
 * truck would stop at and the empty miles it would sink, and a breakdown's ask on it.
 */
export function currentRelease(w: World, t: Truck): { load: Load; priceFd: number; town: string; sunkMi: number; ask: AskFigures | null } | null {
  if (!windowsOn(w) || w.cfg.windows?.releaseCurrent !== true || t.loadId === null || (t.status !== "toPickup" && t.status !== "loading")) return null;
  const l = w.loads.get(t.loadId);
  if (!l || (t.status === "toPickup" ? l.status !== "assigned" : !waitingAtDock(w, t, l))) return null;
  const cl = claimsAt(w, l);
  const stop = releaseStopOf(w, t);
  return { load: l, priceFd: w.t < urgentFrom(w, l) ? cl.releaseEarlyFd : cl.releaseUrgentFd, town: place(w, stop.place), sunkMi: stop.sunkMi, ask: l.releaseAsk ? askFigures(w, l) : null };
}
/** The current load's release Confirm: the claim, the mark, where the truck stops, that it can't be booked again; into debt as releaseCard's. */
export function releaseCurrentCard(w: World, c: Company, x: NonNullable<ReturnType<typeof currentRelease>>, claimFd: number, truckNo: number): { verb: string; item: string; costFd: number; does: string; risk: string; destructive: true; intoDebt?: (fd: string) => string } {
  const l = x.load;
  return { ...releaseCard(w, c, l, claimFd, truckNo), does: FIXES.releaseCurrentDoes(place(w, l.originPlace), place(w, l.destPlace), truckNo, x.town, x.sunkMi >= 0.5 ? Math.round(x.sunkMi).toLocaleString("en-US") : null), risk: withTender(w, c, l, claimFd, withStanding(w, c, l, FIXES.releaseCurrentRisk)) };
}

/** A breakdown's ask on a load booked ahead (§3): the repair, the projected arrival, the two prices, the close. */
export interface AskFigures {
  load: Load;
  truck: Truck;
  repairedT: number;
  reachT: number;
  /** Minutes after the pickup's close it would arrive (≤ 0: it makes it, with that much to spare). */
  lateMin: number;
  releaseFd: number;
  noShowFd: number;
  closesT: number;
}
export function askFigures(w: World, l: Load): AskFigures | null {
  if (!windowsOn(w) || !l.releaseAsk || l.latestPickupT === undefined) return null;
  const t = w.trucks[l.releaseAsk.truckId - 1];
  if (!t) return null;
  // windows.releaseCurrent: the load the truck is heading to reads the rest of its leg; a load ahead, canMake.
  const reachT = t.loadId === l.id ? pickupReachT(w, t) : canMake(w, t, l).pickupT;
  const repairedT = t.status === "repair" && t.repairUntilT !== null ? t.repairUntilT : w.t + t.breakdownMin;
  return { load: l, truck: t, repairedT, reachT, lateMin: reachT - l.latestPickupT, releaseFd: l.releaseAsk.fd, noShowFd: claimsAt(w, l).noShowFd, closesT: l.latestPickupT };
}
/** The ask's words, in order: the title, the figures, the two choices, the close (or "likely to make it"). */
export function askLines(w: World, a: AskFigures, truckNo: number): string[] {
  const l = a.load;
  const fd = (x: number) => fdFull(Math.round(x));
  const out = [WINDOWS.askTitle(truckNo, place(w, l.originPlace), place(w, l.destPlace))];
  if (a.lateMin > 0) out.push(WINDOWS.askFigures(whenAt(w, a.repairedT), place(w, l.originPlace), whenAt(w, a.reachT), spanLabel(a.lateMin), whenAt(w, a.closesT)));
  out.push(WINDOWS.askRelease(fd(a.releaseFd)));
  out.push(a.lateMin > 0 ? WINDOWS.askKeep(fd(a.noShowFd)) : WINDOWS.askKeepLikely(spanLabel(-a.lateMin)));
  out.push(WINDOWS.askNoAnswer(whenAt(w, a.closesT)));
  return out;
}

/**
 * What now?'s windows states (§4), per truck: a pickup or a delivery at risk (the claim at stake), a late delivery that
 * nothing changes now (a statement), a next load booked (nothing to do), waiting at a shipper before ready.
 */
export type WindowState =
  | { kind: "risk"; end: "pickup" | "delivery"; truckId: number; loadId: number; atT: number; place: number; claimFd: number }
  | { kind: "late"; truckId: number; loadId: number; lateMin: number; place: number; claimFd: number }
  | { kind: "next"; truckId: number; loadId: number; deliversT: number; place: number; pickupByT: number }
  | { kind: "waiting"; truckId: number; loadId: number; place: number; readyT: number };
export function windowStates(w: World, c: Company): WindowState[] {
  if (!windowsOn(w)) return [];
  const out: WindowState[] = [];
  const margin = w.cfg.windows!.planMarginMinutes;
  for (const t of w.trucksByCompany.get(c.id) ?? []) {
    const cur = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
    if (cur && cur.latestPickupT !== undefined && cur.latestDeliveryT !== undefined) {
      if (t.status === "toPickup") {
        const at = etaMin(w, t, c);
        if (at + margin > cur.latestPickupT) out.push({ kind: "risk", end: "pickup", truckId: t.id, loadId: cur.id, atT: cur.latestPickupT, place: cur.originPlace, claimFd: claimsAt(w, cur).noShowFd });
      } else if (t.status === "loading" && cur.readyT !== undefined && cur.readyT > w.t) {
        out.push({ kind: "waiting", truckId: t.id, loadId: cur.id, place: cur.originPlace, readyT: cur.readyT });
      }
      if (t.status === "loading" || t.status === "loaded" || t.status === "toPickup") {
        const arrive = deliveryEtaMin(w, t, c, cur);
        const late = arrive - cur.latestDeliveryT;
        // Loaded and running late: nothing changes it now. Before the load is aboard it's still a risk to act on.
        if (late > 0 && t.status === "loaded") out.push({ kind: "late", truckId: t.id, loadId: cur.id, lateMin: late, place: cur.destPlace, claimFd: claimsAt(w, cur).lateFd });
        else if (late + margin > 0 && t.status !== "loaded" && !out.some((x) => x.kind === "risk" && x.truckId === t.id)) out.push({ kind: "risk", end: "delivery", truckId: t.id, loadId: cur.id, atT: cur.latestDeliveryT, place: cur.destPlace, claimFd: claimsAt(w, cur).lateFd });
      }
    }
    const nxt = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
    if (nxt && nxt.latestPickupT !== undefined && !nxt.releaseAsk) {
      const r = canMake(w, t, nxt);
      if (!r.ok && (r.why === "pickup" || r.why === "daysOff")) out.push({ kind: "risk", end: "pickup", truckId: t.id, loadId: nxt.id, atT: nxt.latestPickupT, place: nxt.originPlace, claimFd: claimsAt(w, nxt).noShowFd });
      else if (!r.ok && r.why === "delivery") out.push({ kind: "risk", end: "delivery", truckId: t.id, loadId: nxt.id, atT: nxt.latestDeliveryT!, place: nxt.destPlace, claimFd: claimsAt(w, nxt).lateFd });
      else if (r.ok) out.push({ kind: "next", truckId: t.id, loadId: nxt.id, deliversT: r.freeT, place: nxt.originPlace, pickupByT: nxt.latestPickupT });
    }
  }
  return out;
}

/** A lost load's line (§5): one the player bid on, gone at its pickup's close. */
export const lostBidLine = (w: World, l: Load): string | null =>
  windowsOn(w) && l.latestPickupT !== undefined ? WINDOWS.lostBid(place(w, l.originPlace), place(w, l.destPlace), hhmm(l.latestPickupT)) : null;

/**
 * A player's brokerage's posted loads with no carrier and their pickup closing within the day (§5's Needs you line), with
 * the fall-off losing one costs as things stand (engine tenderCover.ts fallOffFdNow). (The director's line also names a raise; no action raises a posted load's pay yet.)
 */
export function brokerageClosing(w: World, c: Company): { load: Load; fallOffFd: number }[] {
  if (!windowsOn(w)) return [];
  const out: { load: Load; fallOffFd: number }[] = [];
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.brokerId !== c.id || l.latestPickupT === undefined) continue;
    if (l.latestPickupT - w.t > w.cfg.time.gameMinutesPerDay || l.latestPickupT <= w.t) continue;
    out.push({ load: l, fallOffFd: fallOffFdNow(w, l) });
  }
  return out.sort((a, b) => a.load.latestPickupT! - b.load.latestPickupT!);
}

/**
 * Julia's line on the first claim paid (§7): the cause in figures, never a scold. From the claim's ledger ref
 * (windows.ts claimOn: claim:{kind}:{load id}) and the load as the engine kept it.
 */
export function claimCause(w: World, ref: string, fd: number): string | null {
  const m = /^claim:(cancel|noshow|late):(\d+)$/.exec(ref);
  if (!m) return null;
  const l = w.loads.get(Number(m[2]));
  const amount = fdFull(Math.round(fd));
  if (m[1] === "cancel") return WINDOWS.claimCauseCancel(amount);
  if (!l) return null;
  if (m[1] === "noshow") return WINDOWS.claimCauseNoShow(place(w, l.originPlace), amount);
  const late = l.arrivedT !== undefined && l.latestDeliveryT !== undefined ? l.arrivedT - l.latestDeliveryT : null;
  const dock = (l.detention?.pickupH ?? 0) > 0 ? WINDOWS.claimCauseDock(place(w, l.originPlace)) : "";
  return WINDOWS.claimCauseLate(place(w, l.destPlace), late !== null && late > 0 ? spanLabel(late) : "", amount) + dock;
}

/**
 * The market's lost loads by hub over the trailing week (§5, the 11-09 line on Intel): the NPC shippers' loads lost at
 * their close (windows.ts lostShare, the hub's tally), with how far the lost-load memory lifts its rates (memoryLift,
 * the mean over the three trailers), none where lost freight doesn't count (rateset.ts lostFreightLifts). The most lost
 * first.
 */
export function hubLosses(w: World, top = 5): { hub: number; lost: number; liftPct: string | null }[] {
  if (!windowsOn(w)) return [];
  const lifts = lostFreightLifts(w.cfg);
  const out = w.net.hubs.map((_, hub) => {
    const lift = !lifts ? 0 : (["van", "reefer", "flatbed"] as const).reduce((s, eq) => s + memoryLift(w, hub, eq), 0) / 3 - 1;
    return { hub, lost: lostShare(w, npcKey(hub)).lost, liftPct: lift >= 0.005 ? `${Math.round(lift * 100)}%` : null };
  });
  return out.filter((x) => x.lost > 0).sort((a, b) => b.lost - a.lost || a.hub - b.hub).slice(0, top);
}

/**
 * When loads like this one clear (the economy's spec, economy-windows-clearsnear-2026-11-13.md): the walk clause when half
 * or more of the recent clears came in the urgency walk, else the round clause when half or more came within a round of
 * posting, else none. With the share behind it, for the figure's explanation. Null with windows off or too few clears.
 */
export function clearsTiming(w: World, l: Load): { clause: string; share: string } | null {
  const c = clearsWhen(w, l);
  if (!c) return null;
  const hub = w.net.hubs[l.origin]!.name;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  if (c.walk >= 0.5) return { clause: WINDOWS.clearsWalk, share: WINDOWS.clearsShareWalk(pct(c.walk), c.from, hub) };
  if (c.quick >= 0.5) return { clause: WINDOWS.clearsQuick, share: WINDOWS.clearsShareQuick(pct(c.quick), c.from, hub) };
  return null;
}

/**
 * labor.homeAtOnce (the director's ruling 2): home is the home market, at the radius that counts a night at home
 * (map.nearbyRadiusMi). Inside it, a driver due home starts the days off as the truck goes idle, and Send home isn't
 * offered (it would mean nothing there). Off: home is the home hub itself, as the page had it.
 */
export function atHomeMarket(w: World, c: Company, t: Truck): boolean {
  return w.cfg.labor.homeAtOnce ? hubMiles(w, t.hub, c.homeHub) <= w.cfg.map.nearbyRadiusMi : t.hub === c.homeHub;
}
/** Ruling 2's card line for a crew on days off inside the home radius: "Ana is home (Springfield, Columbus market): …". */
export function homeMarketLine(w: World, c: Company, t: Truck): string | null {
  if (!w.cfg.labor.homeAtOnce || !t.driverId || !atHomeMarket(w, c, t)) return null;
  const d = w.staff[t.driverId - 1]!;
  const today = dayOf(w.t, w.cfg);
  if (d.homeUntilDay === null || d.homeUntilDay <= today) return null;
  const who = d.owner ? "You're" : `${d.name} is`;
  // Page batch P20, item 8 (ruling 3's Home, with labor.homeRun.callOff for the company): since when the truck has stood
  // there, the days out (labor.ts dailyDrivers sets them to 0 at the end of a day it stands within the home radius), the
  // days off, and "No idle fuel while off" only with labor.homeRun.noIdleFuelOnDaysOff for the company (step.ts endOfDay).
  // Page batch P24, item 3: only where the engine's own rule waives today's idle fuel for the truck as things stand
  // (labor.ts offAtHomeTrucks for today: a whole day off, begun with the driver already off and undriven), said so.
  if (homeCallOffOn(w, c)) {
    const since = t.status === "idle" ? whenAt(w, t.idleSinceT) : null;
    return PENDING.homeSince(who, place(w, t.place), w.net.hubs[c.homeHub]!.name, since, d.awayDays === 0, daysOffClockWords(w, c, t)!, offAtHomeTrucks(w, today)?.has(t.id) === true);
  }
  // Page batch P18, item 8: the days off by the engine's clock (daysOffClock), in place of "starting tomorrow" and "starting now".
  return PENDING.homeInMarketClock(who, place(w, t.place), w.net.hubs[c.homeHub]!.name, daysOffClockWords(w, c, t)!);
}

/**
 * Page batch P18, item 8: a driver's days off by the engine's clock (labor.ts startHomeTime): they end at 00:00 on
 * homeUntilDay, and start at 00:00 that many days before, the ordered days off (homeTime.restDays, else fatigue.resetDays);
 * a day driven on is not one of them, so the first is tomorrow then. `left`, the days off from today to the end, today
 * counted, as the truck's card counts them (board.ts daysOffLeft), or null before they start. Null with no end set.
 */
export function daysOffClock(w: World, c: Company, t: Truck): { days: number; startT: number; endT: number; left: number | null } | null {
  const d = t.driverId ? w.staff[t.driverId - 1] : undefined;
  const today = dayOf(w.t, w.cfg);
  if (!d || d.homeUntilDay === null || d.homeUntilDay === undefined || d.homeUntilDay <= today) return null;
  const ordered = c.orders.find((o): o is Extract<typeof o, { kind: "homeTime" }> => o.kind === "homeTime")?.restDays ?? w.cfg.fatigue.resetDays;
  const start = d.drivenMinToday > 0 ? Math.max(today + 1, d.homeUntilDay - ordered) : Math.min(today, d.homeUntilDay - ordered);
  const D = w.cfg.time.gameMinutesPerDay;
  return { days: d.homeUntilDay - start, startT: start * D, endT: d.homeUntilDay * D, left: start <= today ? d.homeUntilDay - today : null };
}
/** daysOffClock in words: "5 days off, from Sat 00:00 to Thu 00:00", and ", 4 days left" once they have started. */
export function daysOffClockWords(w: World, c: Company, t: Truck): string | null {
  const k = daysOffClock(w, c, t);
  return k ? PENDING.daysOffClock(k.days, whenAt(w, k.startT), whenAt(w, k.endT), k.left) : null;
}
/**
 * labor.homeNeedsDispatcher (the director's ruling 3): with the dispatcher off (no bidding order), the home rule never
 * drives the truck home, so What now?'s due-home answer says so (the words of the old rule said it heads home empty).
 */
export const homeNoDrive = (w: World, c: Company): boolean => w.cfg.labor.homeNeedsDispatcher && !c.orders.some((o) => o.kind === "bid");

/**
 * The director's ruling 21 as amended by §24 (windows.fullOpenDay): the sheet's one line when the window met the dock's
 * shut hours. Clipped (the dock shuts inside the 24 or 48 hours): when it shuts and when it opens again, "Xenia's dock
 * shuts Fri 19:00 until Mon 07:00". Moved (no loading's hours left): the whole days it's shut before the loading day and
 * that day's hours, "Xenia's dock is shut Sat–Sun: loading Mon 07:00–19:00". Null otherwise, or with the rule off.
 */
/**
 * The player round of 2026-11-24 (item 7): a deadline that falls while the receiver is shut ("Deliver by Sun Jan 14 16:28"
 * against "Receiver opens Mon Jan 15 07:00"), said once under Deliver by: when the receiver opens, and, where lateness is
 * counted from the arrival (docks.lateFromArrival), that arriving by the deadline and waiting at the gate is on time, with
 * no claim. Null when the receiver is open at the deadline or keeps no hours.
 */
export function deadlineShutLine(w: World, l: Load): string | null {
  const due = l.latestDeliveryT ?? l.appointmentT;
  if (due === undefined) return null;
  const h = dockHoursAt(w, l, "delivery");
  if (!h) return null;
  const open = nextOpen(w, due, h);
  if (open <= due) return null;
  const D = w.cfg.time.gameMinutesPerDay;
  const opens = `${weekday(Math.floor(open / D))} ${hhmm(open)}`;
  return w.cfg.docks.lateFromArrival ? PENDING.deadlineShutOnTime(opens) : PENDING.deadlineShut(opens);
}

export function dockShutLine(w: World, l: Load): string | null {
  if (w.cfg.windows?.fullOpenDay === "move") return dockShutLineMove(w, l);
  if (!l.windowShift || l.readyT === undefined || l.latestPickupT === undefined) return null;
  const h = dockHoursAt(w, l, "pickup");
  if (!h) return null;
  const D = w.cfg.time.gameMinutesPerDay;
  const town = cityName(w.net, l.originPlace); // "Chicago's dock": a section by its city alone, its own name being on the line above
  const when = (t: number) => `${weekday(Math.floor(t / D))} ${hhmm(t)}`;
  if (l.windowShift === "clip") return FIXES.dockShuts(town, when(l.latestPickupT), when(nextOpen(w, l.latestPickupT + 1, h)));
  const loading = Math.floor(l.readyT / D);
  const shut: number[] = [];
  for (let d = loading - 1; d > loading - 8 && !h.days.includes((d + w.cfg.time.weekdayOfDay0) % 7); d--) shut.unshift(d);
  if (!shut.length) return null; // a weekday evening's move: the card's own times say it
  const days = shut.length === 1 ? weekday(shut[0]!) : `${weekday(shut[0]!)}–${weekday(shut.at(-1)!)}`;
  return FIXES.dockShut(town, days, weekday(loading), hhmm(l.readyT), hhmm(l.latestPickupT));
}

/**
 * The director's §28 (windows.fullOpenDay "move"): a moved load says when the dock shut and that it's ready at the opening,
 * "Xenia's dock shuts Fri 19:00 until Mon 07:00: ready Mon 07:00." A window whose pickup close falls while the dock is shut
 * says the shut stretch it ends in, "Xenia's dock shuts Fri 19:00 until Mon 07:00", since a truck that arrives in it waits
 * unpaid (§26). A close inside open hours has no line.
 */
function dockShutLineMove(w: World, l: Load): string | null {
  if (l.readyT === undefined || l.latestPickupT === undefined || !w.cfg.docks.enabled) return null;
  const h = dockHoursAt(w, l, "pickup");
  if (!h) return null;
  const D = w.cfg.time.gameMinutesPerDay;
  const town = cityName(w.net, l.originPlace);
  const when = (t: number) => `${weekday(Math.floor(t / D))} ${hhmm(t)}`;
  if (l.windowShift === "move") return FIXES.dockShutsReady(town, when(lastOpenEnd(w, h, l.readyT - 1)), when(l.readyT));
  const opens = nextOpen(w, l.latestPickupT, h);
  if (opens === l.latestPickupT) return null; // the close falls while the dock is open
  return FIXES.dockShuts(town, when(lastOpenEnd(w, h, l.latestPickupT)), when(opens));
}

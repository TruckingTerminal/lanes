import { CrewChips } from "../Person.js";
import { NoTrucks } from "../NoTrucks.js";
import { recentStamp, Stamp } from "../Stamp.js";
import { MENUS } from "../../copy-menus.js";
import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { condition, crewed, dutyResetAt, homeOrderOf, hubMiles, hubOpen, ordersOf, rebuildable, rebuildCost, resting, truckValue, type Company, type Load, type Staff, type StandingOrder, type Truck, type World } from "@lanes/engine";
import { cls, dateLabel, fd, fdFull, pct, plural, shortDate, TIER_NAME, TRAILER_NAME, hhmm, realUntil } from "../../format.js";
import { DISPATCHER, HOURS, MOVE, NEEDS, TRUCK } from "../../copy.js";
import { GAME_CONFIG } from "../../game.js";
import { attentionItems, AttentionCard, CrewLine, goLoads, goStaff, idleHours, idleTitle, idleWhy, satTruck, seatBack, StatusLine, stuckTrucks, tiredTrucks, wallAt, wallFarther, wallLine, wallTrucks, waysOut } from "../../logic.js";
import { freeDriverFor, isFreeDriver } from "../../nextstep.js";
import { focusTruck } from "../../mapview.js";
import { saying } from "../../server/saying.js";
import { act, describe, isPhone, isUnsure, me, myTrucks, ownerOf, S, selectTruck, truckNo, useData, todaysTicker } from "../../state.js";
import { Bar, Btn, Card, Num, Panel, Pixel } from "../bits.js";
import { Rig } from "../Loop.js";
import { Window } from "../Window.js";
import { truckWindow } from "../../screenwindows.js";
import { Fig } from "../Explain.js";
import { TendersCard } from "./Contracts.js";
import { MoneyEventRows } from "../MonthReport.js";
import { DispatcherCard } from "./Dispatcher.js";
import { DeliveredCard, ProgressBar, RouteLines, TonightLine } from "./Rolling.js";
import { cycleMinAt, dayDrivenMin, emptyRun, restingUntil, weekHeldUntil } from "../../rolling.js";
import { TrailerLines, TruckAssetActions, YardCard } from "./Yard.js";
import { WaysOutRows } from "../WaysOut.js";
import { NextLoads, NoticeLine } from "../LimitsUI.js";
import { DayPlan } from "./Plan.js";
import { YourCall } from "../YourCall.js";
import { homeCallStands } from "../../yourcall.js";
import { COCKPIT } from "../../copy-cockpit.js";
import { help as helpAttrs, type HelpKey } from "../../helplines.js";
import { homePress, ReachLine, SatCards, SitWays, TwoTap } from "../SitsUI.js";
import { emptyRunWhyLine, eyeingLine, homeRunCardLine, hubWithState, jobNoCardLine, limitsShown, nextThree, noticeLine, placeWithState, slotOpen, wonFarLine } from "../../limitsui.js";
import { afterHomeTap, fixTap, homeDaysOf, homeTap, queuedJob, returnLeaseOpens, returnLeaseTap, riderTap, runTap, leasePaidLines, SIT_FIGURE_HOURS, sitCostLine, sitFigure, sitWays } from "../../sitsui.js";
import { leaseLine } from "../../sitsui.js";
import { PENDING } from "../../copy-pending.js";
import { PENDING_RULES } from "../../copy-pending-rules.js";
import { exitsFor, paysFrom } from "../../exits.js";
import { confirmAct, confirmSpend } from "../Confirm.js";
import { rebuild as rebuildLines, sell as sellLines, sellsFor } from "../../confirmspecs.js";
import { pricePath, sellPlan } from "../../loanholdui.js";
import { CapsLine } from "../Caps.js";
import { leaseMinFor } from "../../ledger.js";
import { OrderOffers } from "../OrderOffers.js";
import { expediteOn, expediteQuote, expediteWaitParts } from "@lanes/engine";
import { expediteLines, waitSentence } from "../../expediteui.js";
import { WINDOWS } from "../../copy-windows.js";
import { FIXES } from "../../copy-fixes.js";
import { PLAY } from "../../copy-server.js";
import { nearestRider, rideWords, riderLine, seatHeld } from "../../busui.js";
import { heldHireLines, loanTakeLine, truckDefault } from "../../ruleslines.js";
import { busToTruckOn } from "@lanes/engine";
import { askFigures, askLines, atHomeMarket, claimRateLine, claimsAt, currentRelease, nowNext, releaseCard, releaseCurrentCard, urgentFrom, whenAt } from "../../windowsui.js";



/** Send home's price before the tap (R24). */
/** A send-empty destination with its price (R24). */
function emptyLine(t: Truck, hub: number): string {
  const w = S.game!.w;
  const r = emptyRun(w, t, t.hub, hub);
  return PENDING.moveEmpty(w.net.hubs[hub]!.name, r.mi, r.fd, r.time, r.cash);
}

/**
 * R24 (player5-ux.md section 3): a move's button with its price before the tap. On a phone the label sits on the
 * button and the price on one line under it, an explain key (move.cost); on a laptop the whole line is the button.
 * Above guard.confirmShareOfCash of cash, R6's card follows the press; below it, the price is the guardrail.
 */
/**
 * Page batch P10, item 1: `onPress`, when given, is the button's tap in place of the press (a home button's first tap opens
 * its confirm row, ui/SitsUI.tsx TwoTap, whose action is homePress, this press for a home run). `order`: the order it gives.
 */
function MoveBtn({ t, toHub, label, full, does, primary, run, onPress, help, helpArg, order = "reposition_truck" }: { t: Truck; toHub: number; label: string; full: string; does: string; primary?: boolean; run: () => void; onPress?: (ev: MouseEvent) => void; help: HelpKey; helpArg?: string; order?: "reposition_truck" | "send_home" }): JSX.Element {
  const w = S.game!.w;
  const r = emptyRun(w, t, t.hub, toHub);
  const press = onPress ?? ((ev: MouseEvent) => confirmSpend({ verb: label, item: `truck ${truckNo(t.id)}`, costFd: r.runFd, does, risk: MOVE.confirmRisk, run }, ev));
  // QA's sprint pass (M4.2): on a laptop the whole line is the button, and a long one wraps rather than clip both ends.
  if (!isPhone())
    return (
      <Btn primary={primary} onClick={press} class="wrapbtn" help={help} helpArg={helpArg} act={order}>
        {full}
      </Btn>
    );
  return (
    <span class="movebtn">
      <Btn primary={primary} onClick={press} help={help} helpArg={helpArg} act={order}>
        {label}
      </Btn>
      <Fig k="move.cost" label={label} ctx={{ truckId: t.id, toHub }}>
        <span class="price">{fitPrice(PENDING.movePrice(r.mi, r.fd, r.time, r.cash))}</span>
      </Fig>
    </span>
  );
}

/** The phone's price line, one line at a 343 px button's width: "empty" goes first, then "about"; the FD and the days stay. */
const PRICE_CHARS = 40;
function fitPrice(line: string): string {
  let out = line;
  if (out.length > PRICE_CHARS) out = out.replace(" mi empty", " mi");
  if (out.length > PRICE_CHARS) out = out.replace("about ", "");
  return out;
}

/**
 * The days off a driver's home time gives (labor.ts startHomeTime: the home-time order's, else fatigue.resetDays). Page
 * batch P10, item 1: sitsui.ts homeDaysOf, the world's own figure, so the button and its confirm row read one.
 */
const homeDays = (c: Company): number => homeDaysOf(S.game!.w, c);

/** The days a home-due truck waits for a homeward load before it runs home empty (fatigue.homeward, in board rounds). */
const homeWaitDays = (w: World): number => w.cfg.fatigue.homeward.deadheadAfterRounds / w.cfg.time.boardRoundHours.length;

/**
 * A crew due home, said as the engine does it (client batch 4; QA's truck sat at Albuquerque Saturday to Monday): heading
 * home only while running empty toward home; idle, home at the next round when near (fatigue.homeward.deadheadWithinMi),
 * else waiting for a homeward load or the idle rounds; on a run, home after it the same way (board.ts maybeReposition).
 */
function homeTimeLine(w: World, c: Company, t: Truck): string {
  const hw = w.cfg.fatigue.homeward;
  if (t.status === "repositioning" && t.targetHub === c.homeHub) return PENDING.homeTimeHeading;
  if (t.status === "idle") return hubMiles(w, t.hub, c.homeHub) <= hw.deadheadWithinMi ? PENDING.homeTimeNextRound : PENDING.homeTimeWaiting(homeWaitDays(w));
  // Page batch P11, item 3: the line names the job the trip home follows, and that a load booked ahead goes first.
  return PENDING.homeTimeQueuedJob(queuedJob(w, c, t).lane, hw.deadheadWithinMi.toLocaleString("en-US"), homeWaitDays(w));
}

/**
 * Send home (the director, 2026-11-09), on any truck, whenever the player asks; the home-time rule's 24 days stays the
 * rule for a driver's own demand (TiredAlerts). Never time off nobody asked for, and the days on the button:
 * - idle away from home, an owner-operator gets two: "Run home now, then keep working" (an empty run home, no days off) and
 *   "Run home now for n days off" (send_home); a hired driver's Send home is home time, as its rule stands;
 * - working (loaded, heading to a pickup, loading or unloading, or running empty elsewhere), it's queued: home time after
 *   this delivery, so the load is never abandoned (labor.sendHomeWhileMoving). Once asked it says so, and the button goes.
 * An owner-operator's "back to work" after a delivery, and turning a truck that's running empty now, need the engine (the
 * batch's report); until then the queued one is home time, said so on the button.
 */
/**
 * Page batch P17, item 5: on the truck card, under its lease line, the order to go home while it stands and the driver is not
 * home yet (ordered: every driver wantsHome; or Truck.homeAfter "work"). Null otherwise.
 */
export function orderedLine(w: World, c: Company, t: Truck): string | null {
  if (!crewed(t) || resting(w, t)) return null;
  const crew = [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
  const home = hubWithState(w, c.homeHub);
  if (crew.length > 0 && crew.every((d) => d.wantsHome)) {
    const hw = w.cfg.fatigue.homeward;
    const heading = t.status === "repositioning" && t.targetHub === c.homeHub;
    return PENDING.daysOffOrdered(home, hw.deadheadWithinMi.toLocaleString("en-US"), homeWaitDays(w), homeDaysOf(w, c), heading);
  }
  if (t.homeAfter === "work" && queuedJob(w, c, t).end !== null) return PENDING.runHomeOrdered(home);
  return null;
}

/**
 * Page batch P20, item 8 (the director's ruling 3, rule 1): with days off ordered and labor.homeRun.callOff binding the
 * company (labor.ts homeOrderOf canCallOff), a "Call off" button whose confirm row (callOffTap) sends call_off_home: it
 * clears the seated drivers' order for days off and nothing else (labor.ts callOffHome); a posted run home is withdrawn.
 */
export function callOffTap(w: World, t: Truck): { key: string; sig: string; ask: string; go: string } | null {
  const o = homeOrderOf(w, t);
  if (!o?.canCallOff) return null;
  const c = ownerOf(t);
  const running = t.status === "repositioning" && t.targetHub === c.homeHub;
  return { key: "calloffhome", sig: `${w.round}:${t.status}:${o.due ? 1 : 0}`, ask: PENDING.callOffHomeAsk(o.due, running), go: PENDING.callOffHome };
}
function CallOffHome({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const x = callOffTap(w, t);
  if (!x) return null;
  return (
    <TwoTap t={t} x={x} go={() => act({ type: "call_off_home", truckId: t.id }, PENDING.callOffHomeDone)}>
      {(tap) => (
        <Btn act="call_off_home" sm class="callofhome" onClick={tap} help="truck.callOffHome">
          {PENDING.callOffHome}
        </Btn>
      )}
    </TwoTap>
  );
}

export function SendHomeActions({ t, primary, card }: { t: Truck; primary?: boolean; card?: boolean }): JSX.Element | null {
  const w = S.game!.w;
  // Client batch 8a item 29: the truck's own company, whichever company is in view.
  const c = ownerOf(t);
  if (!crewed(t) || resting(w, t) || t.status === "parked" || t.status === "listed" || t.status === "retired") return null;
  const crew = [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!);
  const owner = crew.some((d) => d.owner);
  const days = homeDays(c);
  // Page batch P17, item 5: on the truck card the order's own line under the lease line says it (orderedLine), so not twice.
  // Page batch P20, item 8 (the player's change 5): an idle truck outside the home market keeps its run-home buttons with days
  // off ordered (the home rule orders them once the driver is due): send_home runs it home now (actions.ts).
  if (crew.every((d) => d.wantsHome) && !(card && t.status === "idle" && !atHomeMarket(w, c, t))) return card ? null : <p class="muted small">{homeTimeLine(w, c, t)}</p>;
  // Page batch P11, item 3: the queued line names the job the run home follows, the miles home from its end when the page
  // names one, and that a load booked ahead goes first (trips.ts setIdle).
  if (t.homeAfter === "work") {
    if (card && orderedLine(w, c, t) !== null) return null;
    const job = queuedJob(w, c, t);
    return <p class="muted small">{PENDING_RULES.homeAfterWorkQueuedJob(job.lane, job.end, job.mi)}</p>;
  }
  // labor.turnWhileEmpty: a truck running empty turns for home now, from where it is. An owner-operator gets the two the
  // director ruled, as on a truck at work: back to work (labor.sendHomeToWork) and home time; a hired driver, home time.
  // Page batch P10, item 1: each button here that turns the truck for home now (an empty run from the town it turns at) takes
  // a second tap, P9's row with the run's figures (ui/SitsUI.tsx TwoTap; sitsui.ts homeTap); its action does what the one
  // tap did (homePress).
  if (t.status === "repositioning" && w.cfg.labor.turnWhileEmpty && t.targetHub !== c.homeHub) {
    const toWork = owner && w.cfg.labor.sendHomeToWork;
    return (
      <>
        {toWork ? (
          <TwoTap t={t} x={homeTap(w, c, t, "nowWork", days)} go={(ev) => homePress(t, "nowWork", ev)}>
            {(tap) => (
              <Btn primary={primary} onClick={tap} help="truck.turnHomeWork" act="send_home">
                {PENDING_RULES.sendHomeNowWork}
              </Btn>
            )}
          </TwoTap>
        ) : null}
        <TwoTap t={t} x={homeTap(w, c, t, "nowDays", days)} go={(ev) => homePress(t, "nowDays", ev)}>
          {(tap) => (
            <Btn primary={primary && !toWork} onClick={tap} help="truck.turnHomeDays" act="send_home">
              {PENDING_RULES.sendHomeNowDays(days)}
            </Btn>
          )}
        </TwoTap>
      </>
    );
  }
  if (t.status === "idle") {
    // labor.homeAtOnce (the director's ruling 2): Send home only outside the home radius, where it means something.
    if (atHomeMarket(w, c, t)) return null;
    const r = emptyRun(w, t, t.hub, c.homeHub);
    const price = PENDING.movePrice(r.mi, r.fd, r.time, r.cash);
    const home = () => act({ type: "send_home", truckId: t.id }, PENDING.homeTimeToast, "truck:sendHome");
    // Page batch P10, item 1: both take the second tap; the run's figures are the ones the button's price line shows.
    return (
      <>
        {owner ? (
          <TwoTap t={t} x={homeTap(w, c, t, "work", days)} go={(ev) => homePress(t, "work", ev)}>
            {(tap) => <MoveBtn t={t} toHub={c.homeHub} label={PENDING.sendHomeWork} full={`${PENDING.sendHomeWork} · ${price}`} does={PENDING.sendHomeWorkDoes} primary={primary} run={() => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[c.homeHub]!.id }, PENDING.sendHomeWorkToast, "truck:sendEmpty")} onPress={tap} help="truck.runHomeWork" />}
          </TwoTap>
        ) : null}
        <TwoTap t={t} x={homeTap(w, c, t, "days", days)} go={(ev) => homePress(t, "days", ev)}>
          {(tap) => <MoveBtn t={t} toHub={c.homeHub} label={PENDING.homeTimeDays(days)} full={`${PENDING.homeTimeDays(days)} · ${price}`} does={PENDING.homeTimeDoes(days)} primary={primary && !owner} run={home} onPress={tap} help="truck.runHomeDays" order="send_home" />}
        </TwoTap>
      </>
    );
  }
  // labor.sendHomeToWork: an owner-operator's home to work after the job in hand, no days off. Page batch P11, item 1: the
  // two after-this-load buttons ("Run home after this load, then keep working", "Head home after this load for N days off") queue a trip that can't be called off, so each takes P9's second tap, its row
  // saying what the order does (sitsui.ts afterHomeTap); the row's action is the one tap's send_home.
  const work = owner && w.cfg.labor.sendHomeToWork ? (
    <TwoTap t={t} x={afterHomeTap(w, c, t, "work", days)} go={() => act({ type: "send_home", truckId: t.id, work: true }, PENDING_RULES.homeAfterWorkToast, "truck:sendHome")}>
      {(tap) => (
        <Btn act="send_home" primary={primary} class="wrapbtn" onClick={tap} help="truck.afterHomeWork">
          {PENDING_RULES.homeAfterWork(t.loadId !== null)}
        </Btn>
      )}
    </TwoTap>
  ) : null;
  if (!w.cfg.labor.sendHomeWhileMoving) return work;
  return (
    <>
      {work}
      {/* P9 (dispatcher preview, the UX pass): the long label wraps inside the button at 375, never clipped at both ends. */}
      <TwoTap t={t} x={afterHomeTap(w, c, t, "days", days)} go={() => act({ type: "send_home", truckId: t.id }, PENDING.homeTimeQueuedToast(w.cfg.fatigue.homeward.deadheadWithinMi.toLocaleString("en-US"), homeWaitDays(w)), "truck:sendHome")}>
        {(tap) => (
          <Btn act="send_home" primary={primary && !work} class="wrapbtn" onClick={tap} help="truck.afterHomeDays">
            {PENDING.headHomeAfterDays(days, t.loadId !== null)}
          </Btn>
        )}
      </TwoTap>
    </>
  );
}

/**
 * Send empty: the hub list with each run's price and the loads that pay there (exits.ts paysFrom, the ways-out sheet's
 * count), and the button priced for the hub picked, before the press (R24). It opens on the cheapest run to a hub where a
 * load pays (QA, client pass 2: it opened on Tampa, where nothing paid), else the nearest.
 */
/**
 * QA's 0.24.1 replay, fail 3: off sale undoes the listing when it can. Listing took the crew off the truck (market.ts
 * listTruck); a driver of the company with no truck, standing by it (the one who drove it first), goes back in, and the
 * truck back on the road (withdraw_listing leaves it parked). With none, it stays parked and What now? asks for a driver.
 */
function offSale(w: World, t: Truck, listingId: number): void {
  const c = ownerOf(t);
  const own = S.listedCrew.get(t.id) ?? [];
  const s = freeDriverFor(w, c, t, own, S.lastDriver.get(t.id));
  if (!s) return act({ type: "withdraw_listing", listingId }, PENDING.offSaleTruck);
  // Its own co-driver too, when the driver going back is its own and the co-driver is still free.
  const co = own[0] === s.id && own[1] ? w.staff[own[1] - 1] : undefined;
  const ok = PENDING.offSaleBack(truckNo(t.id), s.owner ? "you" : s.name);
  act({ type: "withdraw_listing", listingId }, ok);
  seatBack(t.id, s.id, ok, co && isFreeDriver(c, co) ? co.id : undefined);
  S.listedCrew.delete(t.id);
}

/**
 * A truck with no driver: Hire a driver; with labor.busToTruck (the director's sprint §19) the nearest driver of the
 * company who can ride here goes first ("Send Jake from Chicago · about a day · 60 FD"), and Hire names the town; while
 * one is on the way, the card says who and when, and the seat is held.
 */
function NoDriverActions({ t }: { t: Truck }): JSX.Element {
  const w = S.game!.w;
  const onWay = riderLine(w, t);
  if (onWay) return <span class="small">{onWay}</span>;
  const rider = nearestRider(w, ownerOf(t), t);
  const town = w.net.places[t.place]!.name;
  return (
    <>
      {/* Page batch P11, item 1: the fare is spent and the driver rides once sent, so it takes P9's second tap, with the
          ride's own figures (sitsui.ts riderTap). */}
      {rider ? (
        <TwoTap t={t} x={riderTap(w, rider.s, rideWords(w, rider.s, t))} go={() => act({ type: "send_driver", staffId: rider.s.id, truckId: t.id }, FIXES.sentToast(rider.s.owner ? null : rider.s.name, town))}>
          {(tap) => <Btn act="send_driver" onClick={tap} help="truck.sendRider">{rider.label}</Btn>}
        </TwoTap>
      ) : null}
      <Btn primary onClick={goStaff} help="truck.hireDriver">
        {busToTruckOn(w) ? FIXES.hireAt(town) : TRUCK.hireDriver}
      </Btn>
    </>
  );
}

/** Send to …'s old press (R24): the run priced, and R6's card over guard.confirmShareOfCash of cash (MoveBtn's own press). */
function sendEmptyPress(t: Truck, hub: number, ev?: MouseEvent): void {
  const w = S.game!.w;
  const r = emptyRun(w, t, t.hub, hub);
  const name = hubWithState(w, hub);
  confirmSpend({ verb: MOVE.sendTo(name), item: `truck ${truckNo(t.id)}`, costFd: r.runFd, does: MOVE.confirmEmpty(name), risk: MOVE.confirmRisk, run: () => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[hub]!.id }, TRUCK.sentEmpty, "truck:sendEmpty") }, ev);
}

function SendEmpty({ t, nearby }: { t: Truck; nearby: { i: number }[] }): JSX.Element | null {
  const w = S.game!.w;
  // Client batch 8a item 29: the truck's own company, whichever company is in view.
  const c = ownerOf(t);
  const [pick, setPick] = useState<number | null>(null);
  if (!nearby.length) return null;
  // Client batch 8d item 6: running empty, the hub it already runs to isn't a turn.
  const runs = nearby.filter((x) => !(t.status === "repositioning" && x.i === t.targetHub)).map((x) => ({ i: x.i, run: emptyRun(w, t, t.hub, x.i), pays: paysFrom(w, c, t, x.i) }));
  if (!runs.length) return null;
  const paying = runs.filter((x) => x.pays !== null && x.pays > 0).sort((a, b) => a.run.runFd - b.run.runFd || a.i - b.i)[0];
  const hub = pick !== null && nearby.some((x) => x.i === pick) ? pick : (paying ?? runs[0]!).i;
  // Page batch P4, Q5: the town with its state, as the list's rows and the idle card's run button give it.
  const name = hubWithState(w, hub);
  const r = emptyRun(w, t, t.hub, hub);
  return (
    <>
      {/* Page batch P12, item 2: the select never wider than its card (page.html .sendselect; it stood 897 px wide on a phone,
          from its longest option), and each option short: the town, miles, FD and count (exitToShort); the rest of the run's
          figures are in the line under the button (MoveBtn's movePrice). */}
      <select id={`send-${t.id}`} class="sendselect" aria-label="Destination hub" {...helpAttrs("truck.sendSelect")} value={String(hub)} onChange={(ev) => setPick(Number((ev.currentTarget as HTMLSelectElement).value))}>
        {runs.map((x) => (
          <option value={String(x.i)} key={x.i}>
            {/* Page batch P4, Q5: the town with its state (limitsui.ts placeWithState). */}
            {PENDING.exitToShort(hubWithState(w, x.i), x.run.mi, x.run.fd, x.pays)}
          </option>
        ))}
      </select>
      {/* Page batch P11, item 1: Send to … takes P9's second tap, the row with the run's own figures and the town (sitsui.ts
          runTap); the row's action is the button's old press, R6's card still following over a share of cash. */}
      {/* Page batch P13, item 9: with the list's own count for the town, so the row says when nothing there pays the truck. */}
      <TwoTap t={t} x={runTap(w, { hub, mi: r.mi, fd: r.fd, cash: r.cash, pays: runs.find((x) => x.i === hub)?.pays ?? null })} go={(ev) => sendEmptyPress(t, hub, ev)}>
        {(tap) => <MoveBtn t={t} toHub={hub} label={MOVE.sendTo(name)} full={`${MOVE.sendTo(name)} · ${PENDING.movePrice(r.mi, r.fd, r.time, r.cash)}`} does={MOVE.confirmEmpty(name)} run={() => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[hub]!.id }, TRUCK.sentEmpty, "truck:sendEmpty")} onPress={tap} help="truck.sendTo" helpArg={name} />}
      </TwoTap>
    </>
  );
}

export function Fleet(): JSX.Element {
  useData();
  const w = S.game!.w;
  const trucks = myTrucks();
  const pending = ordersOf(w, me().id);
  const phone = isPhone();
  return (
    <Panel title="Your fleet" screen="fleet">
      {/* No truck to run: why, and the way on (ui/NoTrucks.tsx). */}
      <NoTrucks />
      {/* dispatcher.limits (the director's ruling 3): a truck that has sat two days, its one card first. */}
      <SatCards />
      <DeliveredCard />
      <YourCall />
      {/* A loaded truck's lane, progress and ETA (the rolling card) are in its cockpit below (Rolling.tsx RouteLines). */}
      {/* Client batch 8b item 63: a further standing order, offered once at its moment. */}
      <OrderOffers />
      {/* What needs the player, worst first, each with its button: the one place on the tab that says it. */}
      <AttentionCard />
      {/* From two trucks on, every truck's next three days at the top; each truck below is a short row that opens. */}
      {trucks.length > 1 ? <DayPlan trucks={trucks} /> : null}
      <TodayCard />
      <TendersCard c={me()} />
      <TiredAlerts />
      <IdleAlerts />
      <PendingCard />
      {/* Client batch 8b section D: an order row each, with "Expedite" while an early slot comes before its ready day. */}
      {pending.map((o) => {
        const what = o.kind === "trailer" ? `${TRAILER_NAME[o.trailer]} trailer` : o.kind === "tractor" ? `${TIER_NAME[o.tier]} tractor` : `${TIER_NAME[o.tier]} + ${TRAILER_NAME[o.trailer]}`;
        const q = expediteOn(w) ? expediteQuote(w, me(), o.id) : null;
        const parts = q && !("why" in q) ? expediteWaitParts(w, me(), o.id) : null;
        return (
          <div class="row" key={o.id}>
            <span class="muted small">{PENDING.orderOnRow(what, dateLabel(o.dueDay))}</span>
            {q && !("why" in q) ? (
              <Btn act="expedite_order"
                sm
                help="truck.expedite"
                onClick={(ev) =>
                  confirmAct(
                    {
                      verb: PENDING.expediteVerb,
                      item: what,
                      costFd: q.feeFd,
                      does: expediteLines(q, o.dueDay).join(" "),
                      risk: parts && !("why" in parts) ? waitSentence(w, me(), parts) : null,
                      go: PENDING.expediteCardButton(shortDate(q.readyDay), fdFull(q.feeFd)),
                      run: () => act({ type: "expedite_order", orderId: o.id }, PENDING.expediteDone(shortDate(q.readyDay))),
                    },
                    ev,
                  )
                }
              >
                {PENDING.expediteCardButton(shortDate(q.readyDay), fdFull(q.feeFd))}
              </Btn>
            ) : null}
          </div>
        );
      })}
      {/* Wave 8: on a phone the dispatcher's card stands above the trucks, on the tab's first screen; its one line says what
          it does next. On a laptop the console has the room, and it stays under them. */}
      {phone ? <DispatcherCard /> : null}
      {/* One truck: its cockpit. Several: a compact row each, the selected one open to its cockpit. */}
      {trucks.map((t) => (
        <TruckCard key={t.id} t={t} many={trucks.length > 1} />
      ))}
      {phone ? null : <DispatcherCard />}
      <details class="fold cockfold yardfold">
        <summary class="tap40" {...helpAttrs("truck.yardFold")}>{COCKPIT.yard}</summary>
        <CapsLine />
        <YardCard />
      </details>
    </Panel>
  );
}

/** Today (S6): the last eight lines of the feed, which a phone has no ticker for. */
function TodayCard(): JSX.Element | null {
  // R9: the day's breakdowns, fines and claims over guard.newsFd come first, in the money style; their ticker lines give way.
  const w = S.game!.w;
  // Client batch X (QA's 0.25.0 replay, fail 12): today's lines only, from midnight; Thursday's sat under Today on Monday.
  const midnight = Math.floor(w.t / w.cfg.time.gameMinutesPerDay) * w.cfg.time.gameMinutesPerDay;
  const money = <MoneyEventRows sinceT={midnight} />;
  // Client batch 8b item 37: the company in view's lines.
  // A line Needs you already holds (with its button) is not said again here.
  const needs = new Set(attentionItems().map((a) => a.text));
  const lines = todaysTicker()
    .filter((l) => !l.cls.split(" ").includes("money") && !needs.has(l.text))
    .slice(0, 8);
  // Page batch P16, item 5: the day a lease week closes, each truck whose minimum the loads' shares met (sitsui.ts leasePaidLines).
  const paid = leasePaidLines(w, me());
  if (!lines.length && !paid.length && !MoneyEventRows({ sinceT: midnight })) return null;
  // The money rows stay in view; the day's other lines fold under one line that shows the newest.
  const told = [...paid, ...lines.map((l) => l.text)];
  return (
    <Card class="todaycard" title={told.length ? undefined : TRUCK.today}>
      {money}
      {told.length ? (
        <details class="fold cockfold todayfold">
          <summary class="tap40" {...helpAttrs("truck.todayFold")}>
            <span class="label">{TRUCK.today}</span> <span class="small todaylast">{told[0]}</span>
          </summary>
          {paid.map((x) => (
            <p key={x} class="small leasepaid">
              {x}
            </p>
          ))}
          {lines.map((l, i) => (
            <p key={i} class={cls("small", l.cls)}>
              {l.text}
            </p>
          ))}
        </details>
      ) : null}
    </Card>
  );
}

const capped = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** Live orders on their way, with when each takes effect. */
export function PendingCard(): JSX.Element | null {
  const g = S.game;
  if (g?.kind !== "live") return null;
  const p = g.pending();
  if (!p.length) return null;
  return (
    <Card title="Orders on the way">
      {p.map((r) => (
        <p key={r.s}>
          {globalThis.__LANES_SERVER__ ? capped(saying(g.w, r.a)) : describe(r.a)} · {globalThis.__LANES_SERVER__ ? <span class="muted">{isUnsure(r) ? PLAY.findingOut : PLAY.onItsWay}</span> : <span class="muted">at {hhmm(r.at)}, in {realUntil(g.msUntil(r.at))}</span>}
        </p>
      ))}
    </Card>
  );
}

function TiredAlerts(): JSX.Element {
  const w = S.game!.w;
  const f = GAME_CONFIG.fatigue;
  return (
    <>
      {tiredTrucks().filter((t) => !homeCallStands(t.id)).map((t) => {
        const d = w.staff[t.driverId - 1]!;
        return (
          <Card key={t.id} alert need={`tired:${t.id}`} title={`${d.owner ? "You have" : `${d.name} has`} been out ${plural(d.awayDays, "day")}${d.fatigue >= f.tiredAt ? ` and ${d.owner ? "are" : "is"} tired (${pct(d.fatigue)})` : ""}`}>
            <p>
              {TRUCK.tired} {f.resetDays} days off at home will take care of it. Every day spent idle away from home costs you {GAME_CONFIG.labor.driver.perDiemFd} FD in per diem, the daily allowance for being on the road.
            </p>
            {d.wantsHome ? (
              <p class="muted">{homeTimeLine(w, ownerOf(t), t)}</p>
            ) : t.status === "idle" || w.cfg.labor.sendHomeWhileMoving ? (
              <div class="row">
                <SendHomeActions t={t} primary />
              </div>
            ) : (
              <p class="muted">{homeRuleLine(ownerOf(t), d)}</p>
            )}
          </Card>
        );
      })}
    </>
  );
}

/**
 * PLACEHOLDER copy (QA item 8): engineering's facts, for the writer to word as TRUCK.homeRuleSoon, TRUCK.homeRuleOn and
 * TRUCK.homeRuleNone in copy.ts, which then replace these. The home-time rule doesn't bring a driver home at n days: from
 * then the truck takes only loads that head home, and runs home empty once it's near or none come (standingOrders.ts
 * needsHome, board.ts maybeReposition).
 */
const RULE_HOME = `${DISPATCHER.homeAfter} … days`;
const HOME_RULE = {
  // Page batch P10, item 5: the rule by the name the dispatcher's form gives it (DISPATCHER.homeAfter), as the guide does.
  soon: (days: number) => `Send it home the next time it's idle. After ${days} days out, the "${RULE_HOME}" rule only lets it take loads headed home. Once it's close or none come up, it runs home empty.`,
  on: (days: number) => `It's past the ${days} days in the "${RULE_HOME}" rule, so it takes only loads headed home. Once it's close or none come up, it runs home empty.`,
  none: `There's no "${RULE_HOME}" rule set. Send it home the next time it's idle.`,
};

/** What the home-time rule does for a driver out on a moving truck (QA item 8: the card promised it brought them home at n days). */
function homeRuleLine(c: Company, d: Staff): string {
  const hm = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime");
  if (!hm) return HOME_RULE.none;
  return d.awayDays >= hm.afterDays ? HOME_RULE.on(hm.afterDays) : HOME_RULE.soon(hm.afterDays);
}

/**
 * Page batch P16, item 4: the wall card's line under a vetting wall, from the ways the card itself draws: a load farther out
 * to Book now (`farther`, its wallFarther line; with the figure, a Book now way among its ways), and the run buttons
 * (with the figure, a run way among SitWays; else WaysOutRows' exits, the "Ways out" rows).
 */
function vetOpenLine(t: Truck, figure: boolean, farther: boolean): string | null {
  const w = S.game!.w;
  const ways = figure ? sitWays(w, ownerOf(t), t) : [];
  const book = farther || ways.some((x) => x.kind === "book");
  const move = figure ? (ways.some((x) => x.kind === "run") ? "Run empty" : null) : exitsFor(w, me(), t).length > 0 ? PENDING.waysOutTitle : null;
  return PENDING.vetOpen(book, move);
}

function IdleAlerts(): JSX.Element {
  const w = S.game!.w;
  // dispatcher.limits (the director's rulings 5 to 7 of 2026-12-08): one clock in the title, the reason in one figure from
  // a day with no load, any notice, and the ways out for that reason; "It has sat out N bidding rounds" goes.
  const limits = limitsShown(w);
  return (
    <>
      {/* R22: a truck at a wall, from the moment it's idle: the one reason, and its ways out. */}
      {wallTrucks().filter((t) => !satTruck(t)).map((t) => {
        const figure = limits && idleHours(t) >= SIT_FIGURE_HOURS ? sitFigure(w, t) : null;
        // Page batch P11, item 2: a Next load past the reach the heading names that pays, said under it.
        const farther = wallFarther(t);
        return (
          <Card key={`wall-${t.id}`} alert need={`wall:${t.id}`} title={wallLine(t)}>
            {/* Page batch P28, item 4: days off ordered, from the hour they are: when the run home is posted and goes. */}
            {homeRunCardLine(w, ownerOf(t), t) ? <p class="small homerun">{homeRunCardLine(w, ownerOf(t), t)}</p> : null}
            {/* Page batch P16, item 4: under a vetting wall, the ways this card shows. */}
            {wallAt(t).vet && vetOpenLine(t, figure !== null, farther !== null) ? <p class="small vetopen">{vetOpenLine(t, figure !== null, farther !== null)}</p> : null}
            {farther ? <p class="small wallfarther">{farther}</p> : null}
            {/* Page batch P15, item 8(a): what sitting costs a day. */}
            {limits && sitCostLine(w, t) ? <p class="small sitcost">{sitCostLine(w, t)}</p> : null}
            {figure ? (
              <>
                <p>{figure}</p>
                <NoticeLine t={t} place="wall" />
                <SitWays t={t} />
              </>
            ) : (
              <>
                {/* The ways out first, labelled, cheapest first (the director, 2026-11-09); the board after them. */}
                <WaysOutRows t={t} label place="wall" />
                <div class="row">
                  <Btn onClick={() => waysOut(t)} help="truck.waysBoard">{PENDING.waysOutBoard}</Btn>
                </div>
              </>
            )}
          </Card>
        );
      })}
      {stuckTrucks().filter((t) => !satTruck(t)).map((t) => {
        const d = idleWhy(t);
        return (
          <Card key={t.id} alert need={`idle:${t.id}`} title={idleTitle(t)}>
            {limits ? (
              <p>
                {d.why}
                {t.lease === "owned" ? ` ${PENDING.idleFeeAfter(w.cfg.costs.idleFeePerDay, w.cfg.costs.idleFeeAfterDays)}` : ""}
              </p>
            ) : null}
            {/* The producer's amendment (page batch P15, item 8(a)): the idle card gives what sitting costs a day too. */}
            {limits && sitCostLine(w, t) ? <p class="small sitcost">{sitCostLine(w, t)}</p> : null}
            {limits ? null : (
              <p>
                {d.why} It has sat out {plural(t.idleRounds, "bidding round")}
                {t.lease === "owned" ? `, and it costs you ${w.cfg.costs.idleFeePerDay} FD a day once it has been idle for ${w.cfg.costs.idleFeeAfterDays} days` : ""}.
              </p>
            )}
            {limits ? <NoticeLine t={t} place="idle" /> : null}
            {/* Page batch P28, item 4: days off ordered, from the hour they are: when the run home is posted and goes. */}
            {homeRunCardLine(w, ownerOf(t), t) ? <p class="small homerun">{homeRunCardLine(w, ownerOf(t), t)}</p> : null}
            {/* Page batch P18, item 9: with the empty-run order ticked and no run posted, why it plans none. */}
            {limits && emptyRunWhyLine(w, ownerOf(t), t) ? <p class="small runwhy">{emptyRunWhyLine(w, ownerOf(t), t)}</p> : null}
            {d.fixes.length ? <div class="row">{d.fixes}</div> : null}
          </Card>
        );
      })}
    </>
  );
}

/**
 * R12's clocks on a truck on the road (the trucker: fuel stops, breaks and the 70-hour week happened unseen): today's
 * driving against the day's hours and the week's against the cycle, then what it's doing now: resting until its hours
 * return, on a break or at a fuel stop with the minutes left, or the miles to the next fuel stop. All from the engine's
 * own fields (trips.ts); nothing shows for a clock whose key is off.
 */
function HoursLines({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const k = w.cfg;
  if (t.status === "idle" || t.status === "parked" || t.status === "listed" || t.status === "retired" || !crewed(t)) return null;
  const h = (min: number) => (Math.round((min / 60) * 10) / 10).toFixed(1);
  // Off duty for the night, until the hours come back (rolling.ts restingUntil). Client batch X (fail 8): resting, the
  // day's figure goes (a town night or an early stop books the day's hours as spent, so it read "11.0 h of 11 today" above
  // a smaller week); the week's stands alone.
  const reset = restingUntil(w, t, ownerOf(t));
  // Page batch P26, item 3: where the week's hours hold the truck, the line says so, with the day and minute they come back.
  const weekHeld = weekHeldUntil(w, t, ownerOf(t));
  const weekOn = k.hos.cycleHours > 0 && t.cycleMin !== undefined;
  // Page batch P17, item 13(b): the day's hours as the planner reads them (windows.ts Run.start): once the duty day's reset
  // has passed (trips.ts dutyResetAt) it is a fresh day, 0 h, though the engine clears shiftDrivenMin only when the truck
  // next drives; an empty run leaving at a round read the last shift's 5.1 h, then 3.8 h four hours on.
  const day = reset !== null ? "" : HOURS.day(h(dayDrivenMin(w, t)), k.hos.drivingHoursPerDay);
  // Page batch P27, item 1: the week's hours as the engine gives them at this minute: back once the restart has passed.
  const week = weekOn ? `${day ? " · " : ""}${HOURS.week(h(cycleMinAt(w, t)), k.hos.cycleHours)}` : "";
  const pause = t.pauseMin ?? 0;
  const now =
    weekHeld !== null
      ? PENDING.weekRests(whenAt(w, weekHeld))
      : reset !== null
        ? HOURS.resting(hhmm(reset))
        : pause > 0.5
          ? k.fuel.stopEveryMi > 0 && (t.fuelMi ?? 0) < 1 && pause <= k.fuel.stopMinutes + 1e-6
            ? HOURS.fueling(Math.ceil(pause))
            : HOURS.onBreak(k.hos.breakMinutes, Math.ceil(pause))
          : k.fuel.stopEveryMi > 0
            ? HOURS.fuelIn(Math.max(0, Math.round((k.fuel.stopEveryMi - (t.fuelMi ?? 0)) / 10) * 10))
            : null;
  return (
    <p class="muted small">
      {day}
      {week}
      {now ? (
        <>
          <br />
          {now}
        </>
      ) : null}
    </p>
  );
}

/**
 * Client batch W (the director's §2 and §3): a truck with a load booked ahead shows now and next, with the release at
 * today's price; a breakdown's ask on that load shows its figures and both answers.
 */
function WindowsLines({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const c = ownerOf(t);
  const nn = nowNext(w, c, t);
  const next = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  if (!nn.next || !next) return null;
  const ask = next.releaseAsk ? askFigures(w, next) : null;
  const stop = (ev: MouseEvent) => ev.stopPropagation();
  // Client batch X (QA's 0.25.0 replay, fail 2): a release asks first, on the confirm card letting a driver go uses: the
  // claim in FD (what the engine takes: never more than the cash, windows.ts claimOn) and the mark on the record.
  const release = (fdAsked: number, ev: MouseEvent) => confirmAct({ ...releaseCard(w, c, next, fdAsked, truckNo(t.id)), run: () => act({ type: "release_load", loadId: next.id }, WINDOWS.released) }, ev);
  if (ask) {
    const lines = askLines(w, ask, truckNo(t.id));
    return (
      <div class="stack small" onClick={stop} data-need={`ask:${next.id}`}>
        <p class="bad">
          <b>{lines[0]}</b>
        </p>
        {lines.slice(1).map((x, i) => (
          <p key={i}>{x}</p>
        ))}
        <div class="row">
          <Btn class="tap40" onClick={(ev) => release(ask.releaseFd, ev)} help="truck.release" act="release_load">{WINDOWS.release(fdFull(Math.round(ask.releaseFd)))}</Btn>
          <Btn act="keep_load" onClick={() => act({ type: "keep_load", loadId: next.id }, WINDOWS.kept)} help="truck.keepLoad">{WINDOWS.askKeepButton}</Btn>
        </div>
      </div>
    );
  }
  const cl = claimsAt(w, next);
  const price = w.t < urgentFrom(w, next) ? cl.releaseEarlyFd : cl.releaseUrgentFd;
  return (
    <div class="stack small" onClick={stop}>
      {nn.now ? <p>{nn.now}</p> : null}
      <p>{nn.next}</p>
      <div class="row">
        <Btn sm class="tap40" onClick={(ev) => release(price, ev)} help="truck.release" act="release_load">{WINDOWS.release(fdFull(Math.round(price)))}</Btn>
      </div>
      {/* Page batch P11, item 9: why the price moves, the rule's own terms. */}
      <p class="muted small releaserule">{releaseRuleLine(w, next)}</p>
    </div>
  );
}

/** Page batch P11, item 9: the release's rule under its button (windows.ts releaseLoad), with when the larger share starts. */
function releaseRuleLine(w: World, l: Load): string {
  const k = w.cfg.windows.cancelClaimShare;
  const from = urgentFrom(w, l);
  // Page batch P30, item 6: and, where claims on it are priced on Book now, that (windowsui.ts claimRateLine).
  const on = claimRateLine(l);
  return `${PENDING.releaseRule(pct(k.early), pct(k.urgent), w.t < from ? whenAt(w, from) : null)}${on ? ` ${on}` : ""}`;
}

/**
 * windows.releaseCurrent (the director's sprint §1): on the way to a pickup, the Now line with the release at today's
 * price; a breakdown's ask on the load shows its figures and both answers, as for a load booked ahead.
 */
function CurrentLines({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const c = ownerOf(t);
  const x = currentRelease(w, t);
  if (!x) return null;
  const l = x.load;
  const stop = (ev: MouseEvent) => ev.stopPropagation();
  const release = (fdAsked: number, ev: MouseEvent) => confirmAct({ ...releaseCurrentCard(w, c, x, fdAsked, truckNo(t.id)), run: () => act({ type: "release_load", loadId: l.id }, WINDOWS.released) }, ev);
  if (x.ask) {
    const lines = askLines(w, x.ask, truckNo(t.id));
    return (
      <div class="stack small" onClick={stop} data-need={`ask:${l.id}`}>
        <p class="bad">
          <b>{lines[0]}</b>
        </p>
        {lines.slice(1).map((s, i) => (
          <p key={i}>{s}</p>
        ))}
        <div class="row">
          <Btn class="tap40" onClick={(ev) => release(x.ask!.releaseFd, ev)} help="truck.release" act="release_load">{WINDOWS.release(fdFull(Math.round(x.ask!.releaseFd)))}</Btn>
          <Btn act="keep_load" onClick={() => act({ type: "keep_load", loadId: l.id }, WINDOWS.kept)} help="truck.keepLoad">{WINDOWS.askKeepButton}</Btn>
        </div>
      </div>
    );
  }
  return (
    <div class="row small" onClick={stop}>
      <span>{t.status === "loading" && l.readyT !== undefined ? FIXES.waitingAtDock(w.net.places[l.originPlace]!.name, whenAt(w, l.readyT)) : FIXES.headingTo(w.net.places[l.originPlace]!.name, whenAt(w, l.latestPickupT ?? l.appointmentT))}</span>
      <Btn sm class="tap40" onClick={(ev) => release(x.priceFd, ev)} help="truck.release" act="release_load">{WINDOWS.release(fdFull(Math.round(x.priceFd)))}</Btn>
      {/* Page batch P11, item 9: why the price moves, the rule's own terms. */}
      <span class="muted small releaserule">{releaseRuleLine(w, l)}</span>
    </div>
  );
}

function TruckStage({ t, c }: { t: Truck; c: Company }): JSX.Element {
  const w = S.game!.w;
  const win = truckWindow(w, c, t);
  const rolling = (t.status === "loaded" || t.status === "toPickup" || t.status === "repositioning") && win.name === "road-golden";
  return (
    <div class={cls("rigstage", !rolling && "parked")}>
      <Window name={win.name} fallback="yard" />
      {win.rig ? <Rig eq={t.trailer} alt={`${TIER_NAME[t.tier]} with ${TRAILER_NAME[t.trailer]}`} /> : null}
    </div>
  );
}

function TruckCard({ t, many }: { t: Truck; many: boolean }): JSX.Element {
  const w = S.game!.w;
  // Client batch 8a item 29: the truck's own company, whichever company is in view.
  const c = ownerOf(t);
  const leased = t.lease !== "owned";
  // Assets: a tractor leased from another carrier runs here, but its owner sells, rebuilds and parks it.
  const leasedIn = t.lessorId !== 0 && t.lessorId !== c.id;
  const mine = t.lease === "owned" && !leasedIn;
  const cond = condition(w.cfg, t);
  const share = pct(w.cfg.costs.npcLeaseShareOfGross);
  // The player round of 2026-11-24 (item 1): a truck whose loan is in default isn't simply "owned": the lender takes it.
  const inDefault = truckDefault(w, t);
  const held = !crewed(t) ? heldHireLines(w, c, truckNo) : null;
  const ordered = orderedLine(w, c, t);
  // dispatcher.limits with the week's minimum credit (the director's ruling 1 of 2026-12-08): one line for the lessor and the minimum.
  const kind = leaseLine(w, t) ?? (t.lease === "npc" ? TRUCK.leased(share) : t.lease === "lessor" ? TRUCK.secondLease(share, fdFull(leaseMinFor(w, t))) : leasedIn ? `Leased from another carrier` : inDefault ? (
        <>
          <span class="bad">{PENDING.truckInDefault(fdFull(truckValue(w, t)))}</span>
          <span class="small"> {loanTakeLine(w, inDefault, truckNo)}</span>
        </>
      ) : (
        // Client batch 8b item 18 (the director): book value, named, and what trucks like it really sell for.
        <>
          <Fig k="truck.value" label={PENDING.bookValueLabel} ctx={{ truckId: t.id }}>{PENDING.ownedBook(fdFull(truckValue(w, t)))}</Fig>
          <span class="muted small"> {sellsFor(truckValue(w, t))}</span>
        </>
      ));
  // Send to's list: the nearest cities the map has opened (freight.openMap: no truck runs empty to a closed one).
  const nearby = w.net.hubs
    .map((h, i) => ({ h, i, mi: hubMiles(w, t.hub, i) }))
    .filter((x) => x.i !== t.hub && hubOpen(w, x.i))
    .sort((a, b) => a.mi - b.mi)
    .slice(0, 14);
  const stop = (ev: MouseEvent) => ev.stopPropagation();
  // Everything past the two main actions: inline on a laptop, under ⋯ on a phone.
  const more = (
    <>
          {/* Home time is the drivers' days off: no move is offered until they're over (QA item 8: Send to did nothing). */}
          {/* labor.turnWhileEmpty: Send to also turns a truck running empty, from where it is. */}
          {(t.status === "idle" && !resting(w, t)) || (t.status === "repositioning" && w.cfg.labor.turnWhileEmpty) ? <SendEmpty t={t} nearby={nearby} /> : null}
          {mine && t.status === "idle" && cond <= w.cfg.wear.rebuildMaxCondition && rebuildable(w.cfg, t) ? (
            <Btn act="rebuild_truck" help="truck.rebuild" onClick={(ev) => confirmAct({ verb: "Rebuild", item: `truck ${truckNo(t.id)}`, costFd: rebuildCost(w.cfg, t), ...rebuildLines(w, t), run: () => act({ type: "rebuild_truck", truckId: t.id }, "Your truck is in the shop for two days", "truck:rebuild") }, ev)}>Rebuild · {fd(rebuildCost(w.cfg, t))} FD</Btn>
          ) : null}
          {mine && t.status === "idle" ? <Btn act="park_truck" help="truck.park" onClick={() => act({ type: "park_truck", truckId: t.id }, "Truck parked", "truck:park")}>Park</Btn> : null}
          {t.status === "parked" ? <Btn act="unpark_truck" help="truck.unpark" onClick={() => act({ type: "unpark_truck", truckId: t.id }, "Truck back on the road")}>Back on the road</Btn> : null}
          {mine && (t.status === "idle" || t.status === "parked") && myTrucks().length > 1 ? (
            (() => {
              // Page batch P32, item A: the floor covers the truck's loans where the engine asks it to (loanholdui.ts sellPlan);
              // shut, with why, when even the asking price doesn't.
              const value = truckValue(w, t);
              const plan = sellPlan(w, t, value, truckNo(t.id));
              const path = pricePath(value, plan.floorFd, value * 0.05);
              return (
                <>
                  <Btn act="list_truck"
                    disabled={plan.shut !== null}
                    help="truck.sell"
                    shut={plan.shut}
                    onClick={(ev) => {
                      confirmAct({ verb: "Sell", item: `truck ${truckNo(t.id)}`, costFd: null, costLine: "", ...sellLines(w, t, truckNo(t.id), value, 0.6, 0.05, plan.loanFloorFd), go: `Sell · ${fdFull(value)} FD`, run: () => {
                          // The crew it had, for off sale to seat back (QA fail 3).
                          S.listedCrew.set(t.id, [t.driverId, t.coDriverId].filter((id) => id > 0));
                          act({ type: "list_truck", truckId: t.id, askFd: value, floorFd: plan.floorFd, stepFd: value * 0.05 }, plan.loanFloorFd > 0 ? PENDING.sellListed(fd(value), path.weeks > 0 ? fd(path.lowFd) : null) : `Listed at ${fd(value)} FD. The price drops 5% a week until it sells.`);
                        } }, ev);
                    }}
                  >
                    Sell
                  </Btn>
                  {plan.shut ? <span class="small muted sellshut">{plan.shut}</span> : null}
                </>
              );
            })()
          ) : null}
          {/* Page batch P11, item 1: Return lease can't be undone, so it takes P9's second tap, the row saying what the engine
              does with its figures (sitsui.ts returnLeaseTap). */}
          {/* Page batch P13, item 11: inside the lease's minimum term the engine refuses the return (capacity.ts returnLease), so
              no button: one muted line in its place says when it opens (sitsui.ts returnLeaseOpens). */}
          {/* Page batch P16, item 10(c): on a phone the line stands under the action row (below), not inside the closed ⋯. */}
          {t.lease === "lessor" && returnLeaseOpens(w, t) !== null ? (
            isPhone() ? null : <span class="muted small returnopens">{returnLeaseOpens(w, t)}</span>
          ) : t.lease === "lessor" && t.status === "idle" ? (
            <TwoTap t={t} x={returnLeaseTap(w, t)} go={() => act({ type: "return_lease", truckId: t.id }, "Lease returned")}>
              {(tap) => <Btn act="return_lease" onClick={tap} help="truck.returnLease">Return lease</Btn>}
            </TwoTap>
          ) : null}
          {/* Client batch 8a item 6: a listed truck can come off sale (engine withdraw_listing). */}
          {(() => {
            const sale = mine ? w.listings.find((x) => x.status === "open" && x.truckId === t.id && x.sellerId === t.companyId) : undefined;
            return sale ? (
              <>
                <span class="small">{PENDING.forSaleAt(fd(sale.askFd))}</span>
                <Btn onClick={() => offSale(w, t, sale.id)} help="truck.offSale" act="withdraw_listing">{PENDING.takeOffSale}</Btn>
              </>
            ) : null;
          })()}
          <TruckAssetActions t={t} />
          {t.defects > 0 && (t.status === "idle" || t.status === "parked") ? (
            // Page batch P11, item 1: the bill comes from cash, so it takes P9's second tap (sitsui.ts fixTap).
            <TwoTap t={t} x={fixTap(w, t)} go={() => act({ type: "fix_defects", truckId: t.id }, "Defects fixed")}>
              {(tap) => (
                <Btn act="fix_defects" onClick={tap} help="truck.fixDefects">
                  Fix {plural(t.defects, "defect")} · {fd(t.defects * w.cfg.safety.maintenance.fixFdPerDefect)} FD
                </Btn>
              )}
            </TwoTap>
          ) : null}
  </>
  );
  // The send-home buttons as drawn (no hooks of its own): on a truck at work they fold under "Home time"; idle, they stay out.
  const home = tiredTrucks().includes(t) ? null : SendHomeActions({ t, card: true });
  const homeFolded = home !== null && t.status !== "idle";
  // A truck in default keeps its lease line in view: it has gone wrong. Otherwise the terms fold.
  const termsShut = !inDefault;
  const booked = recentStamp(`booked:${t.id}`);
  const hasCrew = t.driverId > 0 || t.coDriverId > 0;
  const cockpit = (
    <>
      <div class="cockstage">
        {/* The menu system §3: the truck alive where it is, its window by what it's doing (screenwindows.ts truckWindow);
            the rig lies over the road and the yard, and rolls only while the truck rolls. */}
        <TruckStage t={t} c={c} />
        {/* Laid on the painting's top: the truck's name, then a loaded truck's lane, a bar that fills as it goes and the
            ETA, or what any other truck is doing now. */}
        <div class="cockover">
          <h3 class="cockname">
            {/* QA's sprint pass (M4.3) and the player's long runs: the truck's own number (trucknos.ts), as the heroes, What
                now?, Staff and the log say it, never its place in the list. With several, the row it opens from says it. */}
            {many ? null : `Truck ${truckNo(t.id)} · `}
            {TIER_NAME[t.tier]} · {TRAILER_NAME[t.trailer]}
          </h3>
          <RouteLines t={t} />
          {t.status !== "loaded" || t.breakdownMin > 0 ? (
            <p class="cocknow">
              <StatusLine t={t} />
              {t.breakdownMin > 0 && t.status !== "loaded" ? <span class="bad"> · stopped</span> : null}
            </p>
          ) : null}
        </div>
      </div>
      {termsShut ? null : <p class="muted">{kind}</p>}
      {/* Who drives it, and BOOKED landing beside them after Book now: the picture above carries the lane, the miles and the
          ETA, so the stamp lands here, where it covers no word. */}
      {hasCrew || booked ? (
        <div class="row crewrow">
          <CrewChips t={t} />
          {booked ? <Stamp word={MENUS.stampBooked} id={booked} size={56} inline /> : null}
        </div>
      ) : null}
      <div class="cockfigs">
        <LoadPays t={t} />
        <HoursGauge t={t} />
      </div>
      {/* One truck: its next three days as a strip in its own card (several: the plan at the top of the tab). */}
      {many ? null : <DayPlan trucks={[t]} strip />}
      <TonightLine t={t} />
      {/* Page batch P17, item 5: an order to go home, while it stands. */}
      {ordered ? <p class="muted small ordered">{ordered}</p> : null}
      {/* Page batch P20, item 8: days off ordered can be called off until they start (labor.homeRun.callOff). */}
      <CallOffHome t={t} />
      {/* Page batch P16, item 9: on the driver's days off the truck stands idle with its driver on it, so the day's-end fuel
          is charged; the idle card's line says what sitting costs a day. */}
      {limitsShown(w) && t.status === "idle" && resting(w, t) && sitCostLine(w, t) ? <p class="small sitcost">{sitCostLine(w, t)}</p> : null}
      {/* Page batch P5, B3: heading empty to a pickup the dispatcher won past your own empty miles, said once. */}
      {wonFarLine(w, c, t) ? <p class="small muted">{wonFarLine(w, c, t)}</p> : null}
      {/* dispatcher.limits.reach (ruling 2): how far the dispatcher looks for this idle truck now, and your own figure. */}
      <ReachLine t={t} />
      <CurrentLines t={t} />
      <WindowsLines t={t} />
      {/* dispatcher.limits (Q1's rule 8): the three next loads with the slot open; who holds it when taken. On a truck at
          work they fold under one line naming the first. */}
      <NextFold t={t} />
      {/* R6: on a phone the row keeps at most its two main actions; the rest, scrap last, go under ⋯ (player2-ux.md section 1). */}
      <div class="row cockacts" onClick={stop}>
        {t.status === "idle" ? <Btn onClick={() => goLoads(t.id)} help="truck.bidByHand">{TRUCK.bidByHand}</Btn> : null}
        {!crewed(t) ? (
          <>
            {/* QA's 0.25.5 replay (item 2): with the seat held for a rider, the rider's line says it all. */}
            {seatHeld(w, t) ? null : <span class="bad small">{TRUCK.noDriver(truckNo(t.id))}</span>}
            {/* Item 3: the hire auto-staff held for this seat, why in figures, and the way. */}
            {held && held.truckId === t.id ? <span class="warn small">{held.text} {held.way}</span> : null}
            <NoDriverActions t={t} />
          </>
        ) : null}
        {/* Send home on any truck, whenever the player asks (the director, 2026-11-09); the tired card has its own. */}
        {homeFolded ? null : home}
        {/* Page batch P16, item 10(c): ⋯ is not drawn when its row holds nothing (page.html: .overflow with an empty row). */}
        {isPhone() ? (t.status === "idle" || t.status === "parked" || t.defects > 0 || (t.status === "repositioning" && w.cfg.labor.turnWhileEmpty) ? (
          <details class="overflow">
            <summary aria-label="More actions" {...helpAttrs("truck.moreActions")}>⋯</summary>
            <div class="row">{more}</div>
          </details>
        ) : null) : (
          more
        )}
      </div>
      {homeFolded ? (
        <details class="fold cockfold homefold" onClick={stop}>
          <summary class="tap40" {...helpAttrs("truck.homeFold")}>{COCKPIT.home}</summary>
          <div class="row">{home}</div>
        </details>
      ) : null}
      {/* Page batch P16, item 10(c): on a phone, Return lease's opening day on the card itself, inside the lease's term. */}
      {isPhone() && t.lease === "lessor" && returnLeaseOpens(w, t) !== null ? <p class="muted small returnopens">{returnLeaseOpens(w, t)}</p> : null}
      {/* The lease, the hours in full, the crew, wear and the trailer, under one line with the lease, condition and odometer. */}
      <details class="fold cockfold termsfold" onClick={stop}>
        <summary class="tap40" {...helpAttrs("truck.termsFold")}>{COCKPIT.terms(mine ? COCKPIT.owned : COCKPIT.leased, pct(cond), Math.round(t.odometer).toLocaleString("en-US"))}</summary>
        {termsShut ? <p class="muted">{kind}</p> : null}
        <HoursLines t={t} />
        <p>
          <CrewLine t={t} />
        </p>
        <div class="row">
          <span class="label">Condition</span>
          <Bar share={cond} tone={cond > 0.6 ? "var(--accent-success)" : cond > 0.35 ? "var(--accent-warn)" : "var(--accent-danger)"} />
          <Num>{pct(cond)}</Num>
          <span class="label">Odometer</span>
          <Num>{Math.round(t.odometer).toLocaleString("en-US")} mi</Num>
        </div>
        <TrailerLines t={t} />
        {/* Item 13: Scrap in a row of its own at the card's foot, apart from Sell and the rest; it asks first. */}
        <div class="row scraprow" onClick={stop}>
          <TruckAssetActions t={t} only="scrap" />
        </div>
      </details>
    </>
  );
  // Several trucks: a compact row (number, what it is doing, a bar while it rolls) that opens to the cockpit; only the truck
  // in focus stands open, so the plan above and the rows read at a glance.
  const opened = t.id === S.selTruck;
  return (
    <Card
      class={cls("cockpit", many && "cockmany")}
      sel={t.id === S.selTruck}
      need={`truck:${t.id}`}
      onClick={() => {
        selectTruck(t.id);
        focusTruck(t);
      }}
    >
      {many ? (
        <details class="cockrowfold" open={opened}>
          <summary class="cockrow" {...helpAttrs("truck.row", { arg: String(truckNo(t.id)) })}>
            <b class="cockrowno">Truck {truckNo(t.id)}</b>
            <span class="cockrowline small">
              <StatusLine t={t} short />
            </span>
            {t.legMiles > 0 && (t.status === "loaded" || t.status === "toPickup" || t.status === "repositioning") ? <ProgressBar share={1 - t.remainingMi / t.legMiles} /> : null}
          </summary>
          {cockpit}
        </details>
      ) : (
        cockpit
      )}
    </Card>
  );
}

/** What the load on the truck pays, booked: its rate times its miles, the figure the feed's Booked line gives. */
function LoadPays({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  if (!l || !(l.clearedRate > 0)) return null;
  return (
    <div class="cockpay">
      <span class="label">{COCKPIT.pays}</span>
      <span class="cockfig">
        <b class="num">{fdFull(l.clearedRate * l.miles)}</b> <span class="small muted">FD · {COCKPIT.perLoadedMi(l.clearedRate.toFixed(2))}</span>
      </span>
    </div>
  );
}

/**
 * The driver's hours left today as a bar (HoursLines' day and week, the lesser of the two), or, off duty, when they come
 * back. The full lines stay under the truck's terms.
 */
/** A dwell at a dock long enough for the hours line to say the truck stands there (HoursGauge), in game minutes. */
const DOCK_SAID_MIN = 120;
export function HoursGauge({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const k = w.cfg.hos;
  if (t.status === "idle" || t.status === "parked" || t.status === "listed" || t.status === "retired" || !crewed(t) || !(k.drivingHoursPerDay > 0)) return null;
  const c = ownerOf(t);
  const reset = restingUntil(w, t, c);
  const weekHeld = weekHeldUntil(w, t, c);
  const dayMin = k.drivingHoursPerDay * 60;
  const weekLeft = k.cycleHours > 0 && t.cycleMin !== undefined ? k.cycleHours * 60 - cycleMinAt(w, t) : Infinity;
  const left = reset !== null ? 0 : Math.max(0, Math.min(dayMin - dayDrivenMin(w, t), weekLeft));
  const h = (min: number) => (Math.round((min / 60) * 10) / 10).toFixed(1);
  // The writer's pass of 2026-12-21: a truck standing at a dock for hours (waiting for the load or the dock's hours, then the
  // dwell: Truck.dwellMin) says so, with the hours it has when it rolls (a full day where the duty reset falls first), in
  // place of "6.3 of 11 h today" standing still all night.
  const dockEnd = (t.status === "loading" || t.status === "unloading") && t.dwellMin >= DOCK_SAID_MIN ? w.t + t.dwellMin : null;
  const resetAt = dutyResetAt(w, t);
  const after = dockEnd !== null && resetAt !== null && resetAt <= dockEnd ? Math.min(dayMin, weekLeft) : left;
  const words =
    weekHeld !== null
      ? PENDING.weekRests(whenAt(w, weekHeld))
      : reset !== null
        ? HOURS.resting(hhmm(reset))
        : dockEnd !== null
          ? COCKPIT.hoursAtDock(whenAt(w, dockEnd), h(after), k.drivingHoursPerDay)
          : COCKPIT.hoursLeft(h(left), k.drivingHoursPerDay);
  return (
    <div class="cockhours">
      <span class="label">{COCKPIT.hoursLabel}</span>
      <ProgressBar share={left / dayMin} tone={left < 120 ? "var(--accent-warn)" : undefined} label={COCKPIT.hoursLabel} />
      <span class="small">{words}</span>
    </div>
  );
}

/**
 * The truck's next loads (LimitsUI.tsx NextLoads). Idle, or with a posted empty move to answer, they stand open; on a
 * truck at work with the slot open they fold under one line, the first card's lane and profit.
 */
function NextFold({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const c = ownerOf(t);
  if (!limitsShown(w) || t.status === "idle" || !slotOpen(w, t) || noticeLine(w, c, t)) return <NextLoads t={t} />;
  const cards = nextThree(w, c, t);
  if (!cards.length && jobNoCardLine(w, c, t, cards) === null) return <NextLoads t={t} />;
  const first = cards[0];
  return (
    <details class="fold cockfold nextfold" onClick={(ev) => ev.stopPropagation()}>
      <summary class="tap40" {...helpAttrs("truck.nextFold")}>{first ? eyeingLine(w, c, t, first) : COCKPIT.nextPlan}</summary>
      <NextLoads t={t} />
    </details>
  );
}

void truckNo;

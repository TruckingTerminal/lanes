import type { JSX } from "preact";
import { PENDING } from "../copy-pending.js";
import { ROUND } from "../copy.js";
import { fdFull } from "../format.js";
import { satTitle, satTrucks, wallTrucks, waysOut, withDaysOffWarning } from "../logic.js";
import { reachIdleLine, runYoursLine, satLooksLine, satRentLine, signedFd, sitFigure, sitWays, bookedSitOf } from "../sitsui.js";
import { placeWithState } from "../limitsui.js";
import { boardRows, type BoardRow } from "../board.js";
import { openLoadOf } from "./WhatNow.js";
import { recordSent } from "./panels/Dispatcher.js";
import { act, ownerOf, S, toast, useData } from "../state.js";
import { Btn, Card } from "./bits.js";
import { NoticeLine } from "./LimitsUI.js";
import { takeExit } from "./WaysOut.js";
import { dispatchLogOf, reachLimit, resting, type StandingOrder, type Truck, type World } from "@lanes/engine";

/**
 * A truck that sits, on the Truck tab (the page batch C2, the director's rulings of 2026-12-07; the figures are sitsui.ts's).
 * Each draws nothing while its switch is off for the world.
 */

/** The truck card's line under an idle truck's status, with reach on: how far the dispatcher looks now and your own figure. */
export function ReachLine({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  if (t.status !== "idle" || resting(w, t)) return null;
  const line = reachIdleLine(w, ownerOf(t), t);
  return line ? <p class="small muted reachline">{line}</p> : null;
}

/** The sat cards, first on the Truck tab: each truck that has sat two days, its one card in place of its wall or idle card. */
export function SatCards(): JSX.Element | null {
  useData();
  const trucks = satTrucks();
  if (!trucks.length) return null;
  return (
    <>
      {trucks.map((t) => (
        <SatCard key={t.id} t={t} />
      ))}
    </>
  );
}

/**
 * The ways out for the reason a truck sits (the director's ruling 7 of 2026-12-08; sitsui.ts sitWays), on the idle card from
 * 24 h and the sat card at 48 h: at most three, stacked, one tap each, each saying what it does and costs. Each takes the
 * path the page already has: Book now with its days-off warning; the bid sheet for the load; an order change saved as the
 * dispatcher's form saves it (recorded as sent, an owner's act that clears a notice), with a toast naming the change; the
 * run by takeExit, with its spend check. With none, the board from here.
 */
export function SitWays({ t }: { t: Truck }): JSX.Element {
  const w = S.game!.w;
  const c = ownerOf(t);
  const ways = sitWays(w, c, t);
  const book = (row: BoardRow, ev: MouseEvent) => {
    const l = row.l;
    const place = (p: number) => w.net.places[p]!.name;
    withDaysOffWarning(
      t,
      "Book",
      PENDING.cutDaysOffItem,
      () => {
        S.bookedLoads.add(l.id);
        S.handLoads.add(l.id);
        S.bookedBe.set(l.id, row.be);
        S.bookedSit.set(l.id, bookedSitOf(w, t, row));
        act({ type: "book_load", truckId: t.id, loadId: l.id }, ROUND.booked(place(l.originPlace), place(l.destPlace), fdFull(row.total)));
      },
      ev,
    );
  };
  const save = (orders: StandingOrder[], done: string) => {
    recordSent(c.id, orders);
    act({ type: "set_standing_orders", orders }, done, undefined, "carrier");
  };
  // Page batch P6, A6: whose move an empty run is, said over the ways out.
  const yours = runYoursLine(w, c, t);
  return (
    <div class="stack satways">
      {yours ? <p class="small runyours">{yours}</p> : null}
      {ways.map((x, i) =>
        x.kind === "book" ? (
          // Page batch P7, item 4: Book now books on one tap, so its empty miles and cash are on a second line first.
          <Btn key="book" primary={i === 0} class={x.facts ? "twoline" : undefined} onClick={(ev) => book(x.row, ev)}>
            <span>{PENDING.satBook(placeWithState(w, x.row.l.originPlace), placeWithState(w, x.row.l.destPlace), signedFd(x.profitFd), x.payFd === null ? null : fdFull(x.payFd))}</span>
            {x.facts ? <small class="btnnote">{x.facts}</small> : null}
          </Btn>
        ) : x.kind === "bid" ? (
          // Page batch P7, item 6: where bids clear and the break-even on a second line, when the board has the load.
          <Btn key="bid" primary={i === 0} class={x.note ? "twoline" : undefined} onClick={() => bidByHand(t, x.loadId, x.rate)}>
            <span>{x.label}</span>
            {x.note ? <small class="btnnote">{x.note}</small> : null}
          </Btn>
        ) : x.kind === "order" ? (
          <Btn key="order" primary={i === 0} class="twoline" onClick={() => save(x.orders, x.done)}>
            <span>{x.label}</span>
            <small class="btnnote">{x.note}</small>
          </Btn>
        ) : (
          // Page batch P6, A6: the name, then its facts on a second line set apart (and the notice's note under them).
          <Btn key="run" primary={i === 0} class="twoline" onClick={(ev) => takeExit(t, x.exit, ev)}>
            <span>{x.label}</span>
            <small class="btnnote">{x.facts}</small>
            {x.note ? <small class="btnnote">{x.note}</small> : null}
          </Btn>
        ),
      )}
      {!ways.length ? <Btn onClick={() => waysOut(t)}>{PENDING.waysOutBoard}</Btn> : null}
    </div>
  );
}

/**
 * "Bid by hand on X" (page batch P1, B1): the load's own sheet by its id, the truck chosen, whatever the board's filter
 * (Board.tsx opens a load by id when its list doesn't hold it), and the board under it listing to the truck's empty miles
 * now (dispatcherLimits.ts reachLimit, the widened figure) with a line saying so. A load gone by the press: a toast, and
 * the card stays.
 */
export function bidByHand(t: Truck, loadId: number, rate: number | null = null): void {
  const w = S.game!.w;
  const l = w.loads.get(loadId);
  if (!l || l.status !== "open") {
    const lane = lastLane(w, t, loadId);
    toast(lane ? PENDING.sitBidGone(lane[0], lane[1]) : PENDING.sitBidGoneAny, true);
    return;
  }
  const c = ownerOf(t);
  const lim = reachLimit(w, c, t);
  // Page batch P4, Q3: the board under the sheet lists this load too (its empty miles as the board reads them).
  const dh = boardRows(w, c, t, { dest: "any", maxDh: Infinity, query: "", id: loadId })[0]?.dh ?? 0;
  S.boardReachOnce = lim ? { truckId: t.id, mi: Math.ceil(Math.max(lim.currentMi, dh)) } : null;
  // Page batch P4, U3: the sheet puts the bid first at this rate when Book now is red (Board.tsx LoadSheet).
  S.bidFirstOnce = rate !== null ? { loadId, rate } : null;
  openLoadOf(t.id, loadId);
}

/**
 * A load's two towns with their states, from the load if the world still holds it, else from the newest log entry naming
 * it; null when neither does.
 */
function lastLane(w: World, t: Truck, loadId: number): [string, string] | null {
  const l = w.loads.get(loadId);
  if (l) return [placeWithState(w, l.originPlace), placeWithState(w, l.destPlace)];
  const log = dispatchLogOf(w, t.companyId);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if ("loadId" in e && e.loadId === loadId && "fromPlace" in e && e.fromPlace !== undefined && e.toPlace !== undefined) return [placeWithState(w, e.fromPlace), placeWithState(w, e.toPlace)];
  }
  return null;
}

/**
 * A truck that has sat (ruling 3; the director's rulings 5 and 7 of 2026-12-08): how long it has had no load and where;
 * the reason in one figure; how much of the week's rent is unpaid; how far the dispatcher looks and any move it has
 * posted; and the ways out for the reason (SitWays). Its need key is the wall or idle card's, so Needs you opens it. It goes
 * when the truck loads.
 */
function SatCard({ t }: { t: Truck }): JSX.Element {
  const w = S.game!.w;
  const c = ownerOf(t);
  const figure = sitFigure(w, t);
  const rent = satRentLine(w, t);
  const looks = satLooksLine(w, c, t);
  // The wall card's need key or the idle card's, whichever the truck's one card stands in for.
  const wall = wallTrucks().some((x) => x.id === t.id);
  return (
    <Card class="satcard" alert need={`${wall ? "wall" : "idle"}:${t.id}`} title={satTitle(t)}>
      {figure ? <p>{figure}</p> : null}
      {rent ? <p class="small">{rent}</p> : null}
      {looks ? <p class="small">{looks}</p> : null}
      <NoticeLine t={t} />
      <SitWays t={t} />
    </Card>
  );
}

import type { ComponentChildren, JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { BIDRAIL } from "../copy-bid.js";
import { PENDING } from "../copy-pending.js";
import { PENDING_RULES } from "../copy-pending-rules.js";
import { ARRIVAL, MOVE, ROUND } from "../copy.js";
import { fdFull, profitSigned } from "../format.js";
import { goLoads, satTitle, satTrucks, wallTrucks, waysOut } from "../logic.js";
import { askStands, bookedUnderLine, confirmOf, firstLoadHold, homeDaysOf, jobOf, isWayKey, loadGoneLine, reachIdleLine, runYoursLine, satLooksLine, satRentLine, sitCostLine, sitFigure, sitWays, bookedSitOf, tapAsk, tapWay, wayKey, type HomeWhich, type SitConfirm, type SitWay, type TapAsk } from "../sitsui.js";
import { homeRunCardLine, placeWithState } from "../limitsui.js";
import { boardRows } from "../board.js";
import { emptyRun } from "../rolling.js";
import { openLoadOf } from "./WhatNow.js";
import { recordSent } from "./panels/Dispatcher.js";
import { act, bumpData, ownerOf, S, toast, truckNo, useData } from "../state.js";
import { Btn, Card } from "./bits.js";
import { help } from "../helplines.js";
import { confirmSpend } from "./Confirm.js";
import { NoticeLine } from "./LimitsUI.js";
import { takeExit } from "./WaysOut.js";
import { dispatchLogOf, reachLimit, resting, type Truck, type World } from "@lanes/engine";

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
 * 24 h and the sat card at 48 h: at most three, stacked, each saying what it does and costs. Each takes the path the page
 * already has: Book now (its row says what it does to days off); the bid sheet for the load; an order change saved as the dispatcher's
 * form saves it (recorded as sent, an owner's act that clears a notice), with a toast naming the change; the run by
 * takeExit, with its spend check. With none, the board from here.
 *
 * Page batch P9, item 2: a way that books a load or runs the truck empty (to another town or home) takes two taps: the first
 * turns its place into a confirm row with the button's own figures (sitsui.ts confirmOf), Cancel and the action, and only
 * the action does it (wayGo, what the one tap did before). One confirm at a time; Cancel, a tap on another way, the card
 * showing another truck or a figure under it moving (a round passing, the cost, the profit) closes it. Bid by hand and the
 * order changes stay one tap. Keyboard: Enter or Space opens the row and moves focus to its action; Escape cancels and
 * puts focus back on the way's button.
 *
 * Page batch P10, item 1: the row is TwoTapSlot's, shared with the truck card's home buttons and What now?'s, and the
 * confirm open is the page's one (S.tapConfirm), so one confirm stands at a time anywhere on the page.
 */
export function SitWays({ t }: { t: Truck }): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = ownerOf(t);
  const ways = sitWays(w, c, t);
  const open = S.tapConfirm;
  const live = confirmOf(w, t, ways, open);
  // A confirm of this card's whose way or figures have moved goes back to the first step for good.
  const mine = (x: SitConfirm | null): boolean => x !== null && x.truckId === t.id && isWayKey(x.key);
  // A Book now whose truck was booked meanwhile says so (sitsui.ts bookedUnderLine): this card goes with the truck's idling,
  // so in a toast.
  const wayLoad = (x: SitConfirm): TapAsk["load"] => {
    const m = /^book:(\d+)$/.exec(x.key);
    const l = m ? w.loads.get(Number(m[1])) : undefined;
    return l ? { id: l.id, lane: `${placeWithState(w, l.originPlace)} → ${placeWithState(w, l.destPlace)}` } : undefined;
  };
  useEffect(() => {
    if (mine(open) && !live) {
      // Page batch P28, item 1: a Book now whose load left the board while its row stood says so.
      if (!sayBookedUnder(open!, wayLoad(open!), false)) sayGoneWay(open, c.id);
      setTapConfirm(null);
    }
  });
  // The card gone, or showing another truck: its confirm goes too (and says so where its load left the board).
  useEffect(
    () => () => {
      if (mine(S.tapConfirm) && !sayBookedUnder(S.tapConfirm!, wayLoad(S.tapConfirm!), false)) sayGoneWay(S.tapConfirm, c.id);
      dropTapConfirm(mine);
    },
    [t.id],
  );
  const liveKey = live ? wayKey(live.way) : null;
  const tap = (x: SitWay, ev: MouseEvent) => {
    const r = tapWay(w, t, x);
    setTapConfirm(r.open);
    if (r.go) wayGo(t, x, ev);
  };
  // Page batch P6, A6: whose move an empty run is, said over the ways out.
  const yours = runYoursLine(w, c, t);
  // Page batch P92, item 1: while the dispatcher waits for the owner's first load by hand (sitsui.ts firstLoadHold), the load
  // board for this truck comes first, the idle card's own button (logic.tsx idleWhy), and the ways after it are not primary.
  const hold = firstLoadHold(w, t);
  return (
    <div class="stack satways">
      {yours ? <p class="small runyours">{yours}</p> : null}
      {hold ? (
        <Btn primary class="firstload" help="needs.showBoard" onClick={() => goLoads(t.id)}>
          {ARRIVAL.showBoard}
        </Btn>
      ) : null}
      {ways.map((x, i) => {
        const key = wayKey(x);
        return (
          <TwoTapSlot
            key={key}
            k={key}
            live={live && liveKey === key ? live : null}
            onGo={(ev) => {
              setTapConfirm(null);
              wayGo(t, live!.way, ev);
            }}
            onCancel={() => setTapConfirm(null)}
          >
            {x.kind === "book" ? (
              // Page batch P7, item 4: Book now's empty miles and cash on a second line. Page batch P9, item 1: the name the
              // line above gives it, when that line names the load (`label`).
              <Btn primary={!hold && i === 0} class={x.facts ? "twoline" : undefined} onClick={(ev) => tap(x, ev)} help="ways.book" act="book_load">
                <span>{x.label ?? PENDING.satBook(placeWithState(w, x.row.l.originPlace), placeWithState(w, x.row.l.destPlace), profitSigned(x.profitFd), x.payFd === null ? null : fdFull(x.payFd))}</span>
                {x.facts ? <small class="btnnote">{x.facts}</small> : null}
              </Btn>
            ) : x.kind === "bid" ? (
              // Page batch P7, item 6: where bids clear and the break-even on a second line, when the board has the load.
              <Btn primary={!hold && i === 0} class={x.note ? "twoline" : undefined} onClick={(ev) => tap(x, ev)} help="ways.bid" act="place_bid">
                <span>{x.label}</span>
                {x.note ? <small class="btnnote">{x.note}</small> : null}
              </Btn>
            ) : x.kind === "order" ? (
              <Btn primary={!hold && i === 0} class="twoline" onClick={(ev) => tap(x, ev)} help="ways.order" act="set_standing_orders">
                <span>{x.label}</span>
                <small class="btnnote">{x.note}</small>
              </Btn>
            ) : (
              // Page batch P6, A6: the name, then its facts on a second line set apart (and the notice's note under them).
              <Btn primary={!hold && i === 0} class="twoline" onClick={(ev) => tap(x, ev)} help={x.exit.home ? "ways.runHome" : "ways.run"} act="reposition_truck">
                <span>{x.label}</span>
                <small class="btnnote">{x.facts}</small>
                {x.note ? <small class="btnnote">{x.note}</small> : null}
              </Btn>
            )}
          </TwoTapSlot>
        );
      })}
      {!ways.length && !hold ? <Btn onClick={() => waysOut(t)} help="truck.waysBoard">{PENDING.waysOutBoard}</Btn> : null}
    </div>
  );
}

/** Page batch P28, item 1: a way's Book now row (key book:<load id>) whose load is no longer open: a toast saying so. */
function sayGoneWay(open: SitConfirm | null, companyId: number): void {
  const m = open ? /^book:(\d+)$/.exec(open.key) : null;
  const line = m && S.game ? loadGoneLine(S.game.w, Number(m[1]), null, companyId) : null;
  if (line) toast(line, true);
}

/**
 * The producer's amendment to page batch P28: the truck's own company's id (state.ts ownerOf's rule: what is said about a
 * truck reads its own company, never the company in view), or null with no world; a load that company holds is not gone.
 */
const ownerIdOf = (truckId: number): number | null => S.game?.w.trucks[truckId - 1]?.companyId ?? null;

/** Page batch P28, item 1: a TwoTap row for a load (TapAsk.load) whose load is no longer open: a toast saying so. */
function sayGoneTap(x: TapAsk, companyId: number | null): void {
  const line = x.load && S.game && companyId !== null ? loadGoneLine(S.game.w, x.load.id, x.load.lane, companyId) : null;
  if (line) toast(line, true);
}

/**
 * Page batch P9, item 2: what a way out does, as its one tap did before: Book now (page batch P28, item 1: the row says what
 * it does to days off, so no second sheet); the bid sheet
 * for the load; an order change saved as the dispatcher's form saves it; the run by takeExit, with its spend check.
 */
export function wayGo(t: Truck, x: SitWay, ev?: MouseEvent): void {
  const w = S.game!.w;
  const c = ownerOf(t);
  if (x.kind === "book") {
    const row = x.row;
    const l = row.l;
    const place = (p: number) => w.net.places[p]!.name;
    S.bookedLoads.add(l.id);
    S.handLoads.add(l.id);
    S.bookedBe.set(l.id, row.be);
    S.bookedSit.set(l.id, bookedSitOf(w, t, row));
    act({ type: "book_load", truckId: t.id, loadId: l.id }, ROUND.booked(place(l.originPlace), place(l.destPlace), fdFull(row.total)));
  } else if (x.kind === "bid") bidByHand(t, x.loadId, x.rate);
  else if (x.kind === "order") {
    recordSent(c.id, x.orders);
    act({ type: "set_standing_orders", orders: x.orders }, x.done, undefined, "carrier");
  } else takeExit(t, x.exit, ev);
}

// --- Page batch P10, item 1: P9's confirm row, shared ---------------------------------------------------------------------

/** Opens a confirm in place of any other (null: none open), and redraws. */
export function setTapConfirm(x: SitConfirm | null): void {
  S.tapConfirm = x;
  if (x) S.tapNote = null;
  bumpData();
}

/**
 * A row that closed because its truck was booked meanwhile, or a bid's round cleared first (sitsui.ts bookedUnderLine):
 * said in its place, under the button, while the button stands (`here`), else as a toast. True when it said so.
 */
function sayBookedUnder(open: SitConfirm, load: TapAsk["load"], here: boolean): boolean {
  const w = S.game?.w;
  const line = w ? bookedUnderLine(w, open, load, (id) => S.handLoads.has(id)) : null;
  if (!line) return false;
  if (here) S.tapNote = { truckId: open.truckId, key: open.key, text: line };
  else toast(line, true);
  return true;
}

/** The words a closed row left in its place (S.tapNote), for this truck's button `k`, and an OK that clears them. */
function TapNote({ truckId, k }: { truckId: number; k: string }): JSX.Element | null {
  const n = S.tapNote;
  if (!n || n.truckId !== truckId || n.key !== k) return null;
  return (
    <p class="small tapnote" role="status">
      {n.text}{" "}
      <Btn
        sm
        ghost
        help="twotap.noteOk"
        onClick={() => {
          S.tapNote = null;
          bumpData();
        }}
      >
        {BIDRAIL.noteOk}
      </Btn>
    </p>
  );
}
/** Drops the confirm open when `whose` says it is a card's own that has gone (no redraw: nothing on screen holds it). */
export function dropTapConfirm(whose: (x: SitConfirm | null) => boolean): void {
  if (whose(S.tapConfirm)) S.tapConfirm = null;
}

/**
 * The confirm row (page batch P9, item 2): the question with the button's figures, then Cancel and the action side by side.
 * Escape cancels; only the action does it.
 */
export function ConfirmRow({ ask, go, onGo, onCancel }: { ask: string; go: string; onGo: (ev: MouseEvent) => void; onCancel: () => void }): JSX.Element {
  return (
    <div
      class="stack sitconfirm"
      role="group"
      aria-label={ask}
      onKeyDown={(ev) => {
        if (ev.key !== "Escape") return;
        ev.preventDefault();
        onCancel();
      }}
    >
      <p class="small">{ask}</p>
      <div class="row">
        <button type="button" class="btn" onClick={onCancel} {...help("twotap.cancel")}>
          {PENDING.sitConfirmCancel}
        </button>
        <button type="button" class="btn primary sitconfirmgo" onClick={onGo} {...help("twotap.go")}>
          {go}
        </button>
      </div>
    </div>
  );
}

/**
 * A button's place that turns into the confirm row while its confirm stands (`live`), keeping the place in its row or stack
 * (its box adds none). Focus moves onto the row's action as it opens, and back onto the button after Cancel or Escape. While
 * it stands, a tap on any other button or field on the page closes it (page batch P10, item 1, as P9's rule says).
 */
export function TwoTapSlot({ k, live, onGo, onCancel, children }: { k: string; live: { ask: string; go: string } | null; onGo: (ev: MouseEvent) => void; onCancel: () => void; children: ComponentChildren }): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(false);
  const back = useRef(false);
  const on = live !== null;
  useEffect(() => {
    const el = box.current;
    // Page batch P12, item 1: the whole row comes into view as it opens (the question and both buttons, at the foot of a phone's
    // load sheet), not only its action, which focus alone would scroll to.
    if (on && !was.current) {
      el?.querySelector<HTMLElement>(".sitconfirmgo")?.focus({ preventScroll: true });
      const row = el?.querySelector<HTMLElement>(".sitconfirm");
      if (row && typeof row.scrollIntoView === "function") row.scrollIntoView({ block: "nearest" });
    }
    if (!on && back.current) {
      back.current = false;
      el?.querySelector<HTMLElement>("button, summary")?.focus();
    }
    was.current = on;
  });
  useEffect(() => {
    if (!on || typeof document === "undefined") return;
    const other = (ev: Event) => {
      const at = ev.target as Element | null;
      if (!at || box.current?.contains(at) || !at.closest("button, summary, a, input, select, label")) return;
      onCancel();
    };
    document.addEventListener("click", other, true);
    return () => document.removeEventListener("click", other, true);
  }, [on]);
  const cancel = () => {
    back.current = true;
    onCancel();
  };
  return (
    <div class="sitway" data-way={k} ref={box}>
      {live ? <ConfirmRow ask={live.ask} go={live.go} onGo={onGo} onCancel={cancel} /> : children}
    </div>
  );
}

/**
 * A button outside the idle card's ways that takes the second tap (page batch P10, item 1): `x` its key, figures and words
 * (sitsui.ts homeTap, exitHomeTap), `go` what its one tap did before, `children` the button, given the first tap. The first
 * tap opens the row in its place (closing any other) and does nothing else; the row's action does `go`. A figure moving, the
 * button leaving the page or another truck's card in its place closes it for good.
 */
// Page batch P11, item 1: `t` is whose button it is, by id: a truck, or a yard trailer's stand-in ({ id: -trailerId }), so a
// button with no truck takes the same row.
export function TwoTap({ t, x, go, children }: { t: { id: number }; x: TapAsk; go: (ev: MouseEvent) => void; children: (tap: (ev: MouseEvent) => void) => ComponentChildren }): JSX.Element {
  useData();
  const open = S.tapConfirm;
  const live = askStands(open, t, x) ? x : null;
  const same = (o: SitConfirm | null): boolean => o !== null && o.truckId === t.id && o.key === x.key;
  // Page batch P28, item 1: a row for a load that left the board while it stood says so, as it closes or as its button goes.
  // A row whose truck was booked meanwhile (the dispatcher, at a round or between) says what happened, in its place.
  useEffect(() => {
    if (same(open) && !live) {
      if (!sayBookedUnder(open!, x.load, true)) sayGoneTap(x, ownerIdOf(t.id));
      setTapConfirm(null);
    }
  });
  useEffect(
    () => () => {
      if (same(S.tapConfirm) && !sayBookedUnder(S.tapConfirm!, x.load, false)) sayGoneTap(x, ownerIdOf(t.id));
      dropTapConfirm(same);
      // Its words in place go with the button.
      if (S.tapNote?.truckId === t.id && S.tapNote.key === x.key) S.tapNote = null;
    },
    [t.id, x.key],
  );
  return (
    <TwoTapSlot
      k={x.key}
      live={live}
      onGo={(ev) => {
        setTapConfirm(null);
        go(ev);
      }}
      onCancel={() => setTapConfirm(null)}
    >
      <TapNote truckId={t.id} k={x.key} />
      {children(() => setTapConfirm({ ...tapAsk(t, x), ...(S.game ? jobOf(S.game.w, t.id) : {}) }))}
    </TwoTapSlot>
  );
}

/**
 * What the truck card's home buttons did on one tap before page batch P10 (ui/panels/Fleet.tsx SendHomeActions), now their
 * confirm's action: on an idle truck, the run home priced and past R6's card over guard.confirmShareOfCash of cash
 * (confirmSpend, as the button's MoveBtn did), to work ("Run home now, then keep working": reposition_truck) or for days off
 * ("Run home now for N days off": send_home); on a truck running empty, the turn for home (send_home, with `work` to work).
 */
export function homePress(t: Truck, which: HomeWhich, ev?: MouseEvent): void {
  const w = S.game!.w;
  const c = ownerOf(t);
  if (which === "nowWork") return act({ type: "send_home", truckId: t.id, work: true }, PENDING_RULES.turnedWorkToast, "truck:sendHome");
  if (which === "nowDays") return act({ type: "send_home", truckId: t.id }, PENDING_RULES.turnedDaysToast, "truck:sendHome");
  const days = homeDaysOf(w, c);
  const r = emptyRun(w, t, t.hub, c.homeHub);
  const work = which === "work";
  const run = work ? () => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[c.homeHub]!.id }, PENDING.sendHomeWorkToast, "truck:sendEmpty") : () => act({ type: "send_home", truckId: t.id }, PENDING.homeTimeToast, "truck:sendHome");
  confirmSpend({ verb: work ? PENDING.sendHomeWork : PENDING.homeTimeDays(days), item: `truck ${truckNo(t.id)}`, costFd: r.runFd, does: work ? PENDING.sendHomeWorkDoes : PENDING.homeTimeDoes(days), risk: MOVE.confirmRisk, run }, ev);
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
  const cost = sitCostLine(w, t);
  const looks = satLooksLine(w, c, t);
  // The wall card's need key or the idle card's, whichever the truck's one card stands in for.
  const wall = wallTrucks().some((x) => x.id === t.id);
  return (
    <Card class="satcard" alert need={`${wall ? "wall" : "idle"}:${t.id}`} title={satTitle(t)}>
      {figure ? <p>{figure}</p> : null}
      {/* Page batch P15, item 8(a): what sitting costs a day. */}
      {cost ? <p class="small sitcost">{cost}</p> : null}
      {rent ? <p class="small">{rent}</p> : null}
      {looks ? <p class="small">{looks}</p> : null}
      <NoticeLine t={t} place="sat" />
      {/* Page batch P28, item 4: days off ordered and the run not yet posted: when it is posted and goes. */}
      {homeRunCardLine(w, c, t) ? <p class="small homerun">{homeRunCardLine(w, c, t)}</p> : null}
      <SitWays t={t} />
    </Card>
  );
}

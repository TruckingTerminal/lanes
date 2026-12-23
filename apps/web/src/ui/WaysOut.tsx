import type { JSX } from "preact";
import type { Truck, World } from "@lanes/engine";
import { PENDING } from "../copy-pending.js";
import { MOVE, TRUCK } from "../copy.js";
import { exitsFor, type Exit } from "../exits.js";
import { act, me, S, truckNo } from "../state.js";
import { Btn, Card } from "./bits.js";
import { confirmSpend } from "./Confirm.js";
import { NoticeLine } from "./LimitsUI.js";
import { hubWithState } from "../limitsui.js";
import { exitHomeTap, runTap } from "../sitsui.js";
import { TwoTap } from "./SitsUI.js";

/** An exit's line: where, how far, what it costs, how long, and the loads that pay there. */
export function exitLine(w: World, e: Exit): string {
  // Page batch P4, Q5: the town with its state, as the idle card's run button gives it (limitsui.ts placeWithState).
  return e.home ? PENDING.exitHome(e.mi, e.fd, e.time, e.pays, e.cash) : PENDING.exitTo(hubWithState(w, e.hub), e.mi, e.fd, e.time, e.pays, e.cash);
}
/** An exit's button: home is a run home to work, never days off (the director, 2026-11-09). */
export function exitButton(w: World, e: Exit): string {
  return e.home ? PENDING.sendHomeWork : MOVE.sendTo(hubWithState(w, e.hub));
}

/** Takes a way out: an empty run, priced and past R6's card when it's a large share of cash, as the Truck card's moves. */
export function takeExit(t: Truck, e: Exit, ev?: MouseEvent): void {
  const w = S.game!.w;
  const name = w.net.hubs[e.hub]!.name;
  const run = () => act({ type: "reposition_truck", truckId: t.id, hubId: w.net.hubs[e.hub]!.id }, e.home ? PENDING.sendHomeWorkToast : TRUCK.sentEmpty, "truck:sendEmpty");
  confirmSpend({ verb: exitButton(w, e), item: `truck ${truckNo(t.id)}`, costFd: e.runFd, does: e.home ? PENDING.sendHomeWorkDoes : MOVE.confirmEmpty(name), risk: MOVE.confirmRisk, run }, ev);
}

/**
 * The ways-out sheet (the director, 2026-11-09): a stranded truck's exits first, cheapest first, each with its price and
 * the loads that pay where it ends; the board follows below it (Board.tsx), never an empty board alone.
 */
export function WaysOutCard({ t }: { t: Truck }): JSX.Element {
  return (
    <Card class="waysout" title={PENDING.waysOutTitle}>
      <WaysOutRows t={t} />
    </Card>
  );
}

/** The exits' rows alone, labelled, for a card that has its own title (the Truck tab's stranded card). */
// Page batch P18, item 11: `place`, the card the rows stand in, for the notice's confirm row (NoticeLine).
export function WaysOutRows({ t, label, place = "ways" }: { t: Truck; label?: boolean; place?: string }): JSX.Element {
  const w = S.game!.w;
  const exits = exitsFor(w, me(), t).slice(0, 4);
  return (
    <>
      {label ? <h4 class="label">{PENDING.waysOutTitle}</h4> : null}
      {/* dispatcher.limits, rule 5: the move the dispatcher has posted for this truck, on top of its ways out. */}
      <NoticeLine t={t} place={place} />
      {exits.length ? (
        exits.map((e, i) => (
          <div class="row" key={e.hub}>
            <span class="small grow">{exitLine(w, e)}</span>
            {/* Page batch P10, item 1: the run home ("Run home now, then keep working") takes P9's second tap, with the row's own
                figures (sitsui.ts exitHomeTap). Page batch P11, item 1: a run to another town takes it too, the row naming the
                town (sitsui.ts runTap); the row's action is the old press, R6's card still following over a share of cash. */}
            <TwoTap t={t} x={e.home ? exitHomeTap(w, e) : runTap(w, e, "exit")} go={(ev) => takeExit(t, e, ev)}>
              {(tap) => (
                <Btn sm primary={i === 0} onClick={tap} help={e.home ? "ways.runHome" : "ways.run"} act="reposition_truck">
                  {exitButton(w, e)}
                </Btn>
              )}
            </TwoTap>
          </div>
        ))
      ) : (
        <p class="small muted">{PENDING.strandedNone}</p>
      )}
    </>
  );
}

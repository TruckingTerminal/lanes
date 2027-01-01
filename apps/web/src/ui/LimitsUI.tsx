import type { JSX } from "preact";
import { createPortal } from "preact/compat";
import { useEffect, useState } from "preact/hooks";
import { bookNowFirstOn, handReachMi, homeMiles, hubMiles, placeOfHub, readyAheadDaysOf, repositionNotice, resting, type Company, type Truck, type World } from "@lanes/engine";
import { rateShown } from "../board.js";
import { PENDING } from "../copy-pending.js";
import { BOARD, CHIP, ROUND } from "../copy.js";
import { cls, fdFull, profitNotRed, profitSigned } from "../format.js";
import { iuliiaOnce } from "../iuliia.js";
import { bidsNow, bookFirstShown, nextLookLine, wouldBookOf, CHEAP_OUT_MILES, cheapOutLossFd, defaultEmptyMi, didEarlierLines, didLines, emptyRunShown, freeCountsLine, insteadLine, jobNoCardLine, limitsShown, MARGIN_CHOICES, marginWords, nextMarkLine, nextTakes, nextThree, nextBidLine, noticeLine, ownEmptyMi, placeWithState, regionChoices, regionWords, sheetChoice, slotOpen, slotTakenLine, switchOnOrders, type LimitsChoice, type NextCard } from "../limitsui.js";
import { nextRoundHour, stuckTrucks, wallTrucks } from "../logic.js";
import { act, bumpData, carrierCo, isPhone, ownerOf, S, setTab, useData } from "../state.js";
import { whenAt } from "../windowsui.js";
import { NEXT_THREE_ONCE, nextThreeLine } from "../walkthrough.js";
import { bookedSitOf, handBidTap, nextBookTap, nextHeldLine, reachShown, reachStepMi, reachWidest, sitCostLine } from "../sitsui.js";
import { setTapConfirm, TwoTap } from "./SitsUI.js";
import { truckNumber } from "../trucknos.js";
import { Btn } from "./bits.js";
import { BackButton } from "./Back.js";
import { HelpNote, HelpQ } from "./HelpDoor.js";
import { help, type HelpKey } from "../helplines.js";
import { HAUL } from "../copy-haul.js";
import { backhaulShown, takeLine } from "../haulwords.js";
import { recordSent } from "./panels/Dispatcher.js";
import { WaysOutRows } from "./WaysOut.js";
import { proShown } from "../pro/gate.js";
import { DidLog } from "./pro/DidLog.js";

/**
 * The dispatcher inside the owner's limits (dispatcher.limits.enabled; the director's Q1, the page batch C1): the
 * switch-on sheet, the truck card's three next loads, what the dispatcher did, and the notice before an empty move. Each
 * draws nothing while the switch is off for the world; the figures are limitsui.ts's.
 */

/** Opens the switch-on sheet ("Let the dispatcher bid" with the limits on: logic.tsx letDispatcherBid, the panel's switch). */
export function openLimitsSheet(): void {
  S.limitsSheet = performance.now();
  bumpData();
}
const closeSheet = (): void => {
  S.limitsSheet = null;
  bumpData();
};

/** The truck the sheet's most-to-lose figure is worked on: the one in focus, else the carrier's first. */
function sheetTruck(c: Company): Truck | undefined {
  const w = S.game!.w;
  const list = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  return list.find((t) => t.id === S.selTruck) ?? list[0];
}

/**
 * The sheet, at the page's top level beside the confirm card: two questions and one tick, then the orders are saved. The
 * choices sit in a `.seg` group, as the board's sort chips do: outside one, the pixel kit's secondary-button plate
 * (page.html, html[data-kit] .btn) overrode `.btn.on`'s accent fill and left its dark text on the dark plate, so the
 * picked button read as disabled (QA and the first-time player, 2026-12-08).
 */
export function LimitsSheet(): JSX.Element | null {
  useData();
  const g = S.game;
  if (S.limitsSheet === null || !g?.player || !limitsShown(g.w)) return null;
  return <SheetBody key={S.limitsSheet} />;
}

/** Page batch P20, item 2: the owner's own Book now margin the sheet keeps (switchOnOrders), "5%", or null at 0 or none. */
function ownBookNowPlus(c: { orders: readonly { kind: string }[] }): string | null {
  const o = c.orders.find((x): x is { kind: "bookNow"; breakEvenPlusPct: number } => x.kind === "bookNow");
  return o && o.breakEvenPlusPct > 0 ? `${Math.round(o.breakEvenPlusPct * 100)}%` : null;
}

function SheetBody(): JSX.Element {
  const w = S.game!.w;
  const c = carrierCo();
  const [x, setX] = useState<LimitsChoice>(() => sheetChoice(w, c));
  const truck = sheetTruck(c);
  // Page batch P4c: 300, the config's default and 1,000 by size, an owner's own radius in its place, then anywhere.
  const regions = regionChoices(w, x.regionMi);
  // dispatcher.limits.repositionPays: the producer's decision of 2026-12-08 (page batch P1, C1), no empty run by default.
  // The sheet has no tick; an owner's own reposition order is kept (sheetChoice), and the order lives under More rules.
  const run = emptyRunShown(w);
  // Without the order: one line for what a truck with nothing in reach does instead (the reach line's rule). Only with the
  // rule on: off, the dispatcher's stuck run still moves a truck that has sat (board.ts repositionTarget).
  const noRun = run && x.emptyRun !== true ? noRunLine(w, c, x) : null;
  // Page batch P5, S2: the truck farther from home than the region picked (region.ts homeMiles, the region's own measure).
  const homeMi = truck ? homeMiles(w, c, truck.place) : 0;
  const outside = truck && x.regionMi !== null && homeMi > x.regionMi ? PENDING.limitsTruckOutside(truckNumber(w, truck), fdFull(Math.round(homeMi)), placeWithState(w, placeOfHub(c.homeHub))) : null;
  const go = () => {
    closeSheet();
    act({ type: "set_standing_orders", orders: switchOnOrders(c.orders, x, run ? w.cfg.dispatcher.limits.emptyRun.maxMi : null, defaultEmptyMi(w), bookFirstShown(w)) }, PENDING.limitsSaved, "dispatcher:on", "carrier");
  };
  return createPortal(
    <>
      <div class="explainscrim" aria-hidden="true" onClick={closeSheet} />
      <section class="explainsheet right confirmsheet limitssheet" role="dialog" aria-label={PENDING.limitsSheetTitle}>
        <header class="explainhead">
          <span class="grab" aria-hidden="true" />
          {/* Its way back at the top left (ui/Back.tsx), in place of the foot's old "Not now": the sheet closes, nothing saved. */}
          <div class="row backhead limitshead">
            <BackButton kind="close" onBack={closeSheet} />
            <b class="bighead">{PENDING.limitsSheetTitle}</b>
            <HelpQ id="limits" />
          </div>
        </header>
        <div class="explainbody">
          <HelpNote id="limits" />
          {/* Page batch P10, item 2: what the dispatcher does with an empty truck comes first, so at 375 x 812 both lines are in
              view with the sticky "Let it bid" when the sheet opens; the region and the floor, choices with defaults, follow. */}
          <p class="muted small limitsempty">{emptyLine(w, c)}</p>
          {noRun ? <p class="small limitsnorun">{noRun}</p> : null}
          <p class="small">{PENDING.limitsSheetLead}</p>
          <p class="label">{PENDING.limitsRegionAsk}</p>
          <div class="seg limitschoice" role="group" aria-label={PENDING.limitsRegionAsk}>
            {regions.map((mi) => (
              <Btn key={String(mi)} sm on={x.regionMi === mi} onClick={() => setX({ ...x, regionMi: mi })} help="limits.region">
                {regionWords(mi)}
              </Btn>
            ))}
          </div>
          {outside ? <p class="small limitsoutside">{outside}</p> : null}
          <p class="muted small">{PENDING.limitsRegionNote}</p>
          <p class="label">{PENDING.limitsMarginAsk}</p>
          <div class="seg limitschoice" role="group" aria-label={PENDING.limitsMarginAsk}>
            {MARGIN_CHOICES.map((m) => (
              <Btn key={String(m)} sm on={Math.abs(x.margin - m) < 1e-9} onClick={() => setX({ ...x, margin: m })} help="limits.margin">
                {marginWords(m)}
              </Btn>
            ))}
          </div>
          {/* Page batch P4, U2: a pick over break-even eases as a truck sits (bookNow.desperation), said where it's picked. */}
          {x.margin > 0 ? <p class="muted small limitseases">{PENDING.limitsFloorEases(w.cfg.bookNow.desperation.idleHours)}</p> : null}
          {/* Page batch P20, item 2: the first rules carry the order to book at Book now over this floor (switchOnOrders). */}
          {bookFirstShown(w) ? <p class="muted small limitsbookfirst">{PENDING.limitsBookFirst(w.cfg.bookNow.autoEveryHours, ownBookNowPlus(c), w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true)}</p> : null}
          <label class="row limitstick">
            <input type="checkbox" id="limits-cheapout" {...help(cheapOutHelp(w))} checked={x.cheapOut} onChange={(e) => setX({ ...x, cheapOut: (e.currentTarget as HTMLInputElement).checked })} />
            <span>{PENDING.limitsCheapOut}</span>
          </label>
          <CheapOutNote w={w} truck={truck} />
        </div>
        <div class="row explainfoot">
          <span class="grow" />
          <Btn sm primary onClick={go} help="limits.go" act="set_standing_orders">
            {PENDING.limitsGo}
          </Btn>
        </div>
      </section>
    </>,
    document.body,
  );
}

/**
 * The sheet's line for a truck with nothing in reach (page batch P1, C1): with the reach rule, how far the dispatcher looks
 * at the widest for the empty miles the sheet saves (page batch P2, G4: sitsui.ts reachWidest, never past reach.capMi), or
 * that it keeps to them when the cap holds them; without, the truck waits.
 */
export function noRunLine(w: World, c: Company, x: LimitsChoice): string {
  if (!reachShown(w)) return PENDING.limitsNoRun(null, null);
  let owner = -1;
  for (const o of switchOnOrders(c.orders, x, null, defaultEmptyMi(w), bookFirstShown(w))) if ((o.kind === "bid" || o.kind === "bookNow") && o.maxDeadheadMi > owner) owner = o.maxDeadheadMi;
  if (owner < 0) return PENDING.limitsNoRun(null, null);
  const widest = reachWidest(w, owner);
  // Page batch P5, B3: the widening is said where the reach is given (emptyLine); this line keeps only that the truck stays.
  return widest.never ? PENDING.limitsNoRun(null, fdFull(owner)) : PENDING.limitsNoRunStays;
}

/**
 * The sheet's reach line (page batch P3, H4: the empty miles it saves); page batch P5, B3: with the reach rule widening them,
 * the widening and how far, in the same sentence (sitsui.ts reachWidest, never past reach.capMi).
 */
export function emptyLine(w: World, c: Company): string {
  const mi = sheetEmptyMi(w, c);
  const widest = reachShown(w) ? reachWidest(w, mi) : null;
  // Page batch P9, item 5: the rate, the miles it adds a day after bookNow.desperation.idleHours (sitsui.ts reachStepMi).
  return widest && !widest.never ? PENDING.limitsEmptyMiWidens(fdFull(mi), fdFull(widest.mi), fdFull(reachStepMi(w, mi)), w.cfg.bookNow.desperation.idleHours) : PENDING.limitsEmptyMi(fdFull(mi));
}

/** The empty miles the sheet saves (page batch P3, H4): the owner's own figure if they have one, else defaultEmptyMi. */
export const sheetEmptyMi = (w: World, c: Company): number => ownEmptyMi(c.orders) ?? defaultEmptyMi(w);

/**
 * Page batch P90: the line under the cheap way out's tick. With dispatcher.backhaul on, what the backhaul rule does (its
 * tick is the rule's for a person's company: standingOrders.ts backhaulOn); off, the most one load may lose, as before.
 */
function CheapOutNote({ w, truck }: { w: World; truck: Truck | undefined }): JSX.Element | null {
  if (backhaulShown(w)) return <p class="muted small cheapoutrule">{HAUL.cheapOutRule}</p>;
  return truck ? <p class="muted small">{PENDING.limitsCheapOutLoss(fdFull(cheapOutLossFd(w, truck)), fdFull(CHEAP_OUT_MILES))}</p> : null;
}
/** The tick's help line: the backhaul rule's with dispatcher.backhaul on, else the cheap way out's. */
export const cheapOutHelp = (w: World): HelpKey => (backhaulShown(w) ? "desk.cheapOutRule" : "desk.cheapOut");

/** The dispatcher form's region choice and tick under More rules (Dispatcher.tsx), with the switch on for the world. */
export function LimitsFields({ region, cheapOut, onRegion, only }: { region: number | null | undefined; cheapOut: boolean; onRegion?: () => void; only?: "region" | "cheapOut" }): JSX.Element {
  const w = S.game!.w;
  const c = carrierCo();
  const shown = region === undefined ? w.cfg.dispatcher.limits.defaultRegionMi : region;
  const regions = regionChoices(w, shown);
  const truck = sheetTruck(c);
  // Page batch P6, A4: the switch-on sheet's note (P5, S2) here too, for each truck standing outside the region the form
  // holds (as picked, else as saved), as the sheet opens only once.
  // The select's value as last changed here (the form's draft redraws only on its first change); undefined: as shown.
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const outside = only === "cheapOut" ? [] : outsideLines(w, c, picked !== undefined ? picked : (shown ?? null));
  const pick = (e: Event) => {
    const v = (e.currentTarget as HTMLSelectElement).value;
    setPicked(v === "any" ? null : Number(v));
    onRegion?.();
  };
  // Page batch P4, L5: the dispatcher's form draws the region in its first rows and the cheap way out under More rules.
  return (
    <>
      {only === "cheapOut" ? null : <div class="row">
        <label class="label" for="o-region">
          {PENDING.limitsRegionLabel}
        </label>
        <select id="o-region" {...help("desk.region")} defaultValue={shown === null ? "any" : String(shown)} onChange={pick}>
          {regions.map((mi) => (
            <option key={String(mi)} value={mi === null ? "any" : String(mi)}>
              {regionWords(mi)}
            </option>
          ))}
        </select>
      </div>}
      {outside.map((s, i) => (
        <p key={i} class="small limitsoutside">
          {s}
        </p>
      ))}
      {only === "region" ? null : (
        <>
          <div class="row">
            <label class="label tap40">
              <input type="checkbox" id="o-cheapout" defaultChecked={cheapOut} {...help(cheapOutHelp(w))} /> {PENDING.limitsCheapOut}
            </label>
          </div>
          <CheapOutNote w={w} truck={truck} />
        </>
      )}
    </>
  );
}
/**
 * Page batch P6, A4: the note for each of the company's trucks standing outside a region of `regionMi` (region.ts
 * homeMiles, the region's own measure, as the switch-on sheet's S2 note reads it); none for anywhere.
 */
export function outsideLines(w: World, c: Company, regionMi: number | null): string[] {
  if (regionMi === null) return [];
  const home = placeWithState(w, placeOfHub(c.homeHub));
  return (w.trucksByCompany.get(c.id) ?? [])
    .filter((t) => t.status !== "retired")
    .flatMap((t) => {
      const mi = homeMiles(w, c, t.place);
      return mi > regionMi ? [PENDING.limitsTruckOutside(truckNumber(w, t), fdFull(Math.round(mi)), home)] : [];
    });
}

/** The region the form's select holds: its miles, or null for anywhere; undefined when the select isn't drawn. */
export function regionField(): number | null | undefined {
  const el = document.getElementById("o-region") as HTMLSelectElement | null;
  if (!el) return undefined;
  return el.value === "any" ? null : Number(el.value);
}

/** "What the dispatcher did": the last five lines of its log, newest first (rule 6). Where LANES Pro shows, ui/pro/DidLog.tsx draws it. */
export function DispatcherDid({ c }: { c: Company }): JSX.Element | null {
  const w = S.game!.w;
  if (!limitsShown(w)) return null;
  if (proShown(w)) return <DidLog c={c} />;
  // Page batch P6, B2: a round with no bid is the engine's own entry among the lines (limitsui.ts didLines, noBidLine), in
  // place of the page's guess at draw time (P5, S4).
  const lines = didLines(w, c);
  // Page batch P15, item 5: the next ten, newest first, under a closed fold (the one new control). The producer's amendment:
  // the fold's own summary rule and a 40 px target at a phone's width (page.html details.fold, tap40).
  const earlier = lines.length ? didEarlierLines(w, c) : [];
  return (
    <div class="stack dispatcherdid">
      <h4 class="label">{PENDING.didTitle}</h4>
      {lines.length ? (
        lines.map((s, i) => (
          <p class="small" key={i}>
            {s}
          </p>
        ))
      ) : (
        <p class="small muted">{PENDING.didNone}</p>
      )}
      {earlier.length ? (
        <details class="fold didearlier">
          <summary class="small tap40" {...help("desk.didEarlier")}>{PENDING.didEarlier}</summary>
          {earlier.map((s, i) => (
            <p class="small" key={i}>
              {s}
            </p>
          ))}
        </details>
      ) : null}
    </div>
  );
}

/**
 * The notice before an empty move, on top of the Ways out card and the idle card (rule 5). With the empty-run rule
 * (dispatcher.limits.repositionPays) and the order that posted it, a button beside it that stops empty runs (page batch
 * P1, C2: stopEmptyRuns).
 */
// Page batch P18, item 11: `place`, which card the line stands in ("card", the truck card's Next load; "wall", "idle", "sat",
// the cards at the top of the tab; "ways", the Ways out card), so a tap opens the confirm row in that card only.
export function NoticeLine({ t, place = "card" }: { t: Truck; place?: string }): JSX.Element | null {
  const w = S.game!.w;
  const c = ownerOf(t);
  const line = noticeLine(w, c, t);
  if (!line) return null;
  return (
    <>
      <p class="small warn noticeline">{line}</p>
      {/* Page batch P17, item 12: the second tap, saying what the button switches off (stopRunsTap). Page batch P19, item 3:
          none for the home rule's run home (via "home"), which the empty-run order did not post. */}
      {canStopRuns(w, c) && repositionNotice(w, t)?.via !== "home" ? (
        <TwoTap t={t} x={stopRunsTap(w, c, place)} go={() => stopEmptyRuns(c)}>
          {(tap) => (
            <Btn class="stopruns" onClick={tap} help="ways.stopRuns" act="set_standing_orders">
              {PENDING.stopRuns}
            </Btn>
          )}
        </TwoTap>
      ) : null}
    </>
  );
}

/**
 * Whether "Stop empty runs" is offered: the empty-run rule on for the world (with it, the reposition order is the only
 * empty run the dispatcher makes to another market, board.ts repositionPaid) and the company holds the order.
 */
/** Page batch P17, item 12: the confirm row's key, figures and words for "Stop empty runs" (TwoTap). */
export const STOP_RUNS_KEY = "stopruns";
export function stopRunsTap(w: World, c: Company, place = "card"): { key: string; sig: string; ask: string; go: string } {
  const notices = (w.trucksByCompany.get(c.id) ?? []).flatMap((x) => {
    const n = repositionNotice(w, x);
    // Page batch P19, item 3: the empty-run order's notices only; the home rule's run home (via "home") is not stopped here.
    return n && n.via !== "home" ? [n] : [];
  });
  const due = notices.length === 1 && notices[0]!.dueT !== undefined ? whenAt(w, notices[0]!.dueT) : null;
  return { key: place === "card" ? STOP_RUNS_KEY : `${STOP_RUNS_KEY}:${place}`, sig: `${w.round}:${notices.map((n) => `${n.hub}@${n.round}`).join(",")}`, ask: PENDING.stopRunsConfirm(notices.length, due), go: PENDING.stopRuns };
}

export const canStopRuns = (w: World, c: Company): boolean => emptyRunShown(w) && c.orders.some((o) => o.kind === "reposition");

/**
 * Takes the reposition order out of the company's standing orders, as the form's Save would (recorded as sent, so the
 * form shows it unticked at once); saving the orders withdraws every posted notice (dispatcherLimits.ts ownerActed). The
 * toast says the dispatcher runs no truck empty to another market on its own now, and where to turn it back on.
 */
/** Page batch P17, item 12: Needs you's "Stop empty runs": the Truck tab, with the truck card's confirm row open. */
export function askStopRuns(t: Truck, key: string, sig: string): void {
  setTapConfirm({ truckId: t.id, key, sig });
  setTab("fleet");
}

export function stopEmptyRuns(c: Company): void {
  const orders = c.orders.filter((o) => o.kind !== "reposition");
  recordSent(c.id, orders);
  act({ type: "set_standing_orders", orders }, PENDING.stopRunsDone, undefined, "carrier");
}

/**
 * The truck card's "Next load" (Q1's rule 8; the director's ruling 4 of 2026-12-08): with the slot open, one card, the
 * best the dispatcher would also take, and the other two under "2 more", opened in place and closed again on the next
 * visit; each card outside the dispatcher's limits names the first limit that stops it. Under them, what the dispatcher
 * does instead. With none, the Ways out card is the truck's (the wall card above). With the slot taken by a load booked
 * ahead: who booked it and what a release costs. The list never books by itself.
 */
export function NextLoads({ t }: { t: Truck }): JSX.Element | null {
  const w = S.game!.w;
  const on = limitsShown(w);
  const c = ownerOf(t);
  const open = on && slotOpen(w, t);
  const cards = open ? nextThree(w, c, t) : [];
  useEffect(() => {
    if (cards.length) iuliiaOnce(NEXT_THREE_ONCE, nextThreeLine());
  }, [cards.length > 0]);
  if (!on) return null;
  const stop = (ev: MouseEvent) => ev.stopPropagation();
  // The producer's amendment (page batch P15, item 8(a)): what sitting costs a day, under the Leave-it line of an idle truck
  // with no card of its own at the top of the tab (the wall, idle and sat cards give it there: logic.tsx wallTrucks, stuckTrucks).
  // Page batch P16: nor on home time, where the truck's card gives it (Fleet.tsx); it stood twice on that card.
  const sit = t.status === "idle" && !resting(w, t) && !wallTrucks().some((x) => x.id === t.id) && !stuckTrucks().some((x) => x.id === t.id) ? sitCostLine(w, t) : null;
  if (!open) {
    const taken = slotTakenLine(w, c, t);
    return taken ? <p class="small" onClick={stop}>{taken}</p> : null;
  }
  // With none: the Ways out card (the wall card at the top of the tab already holds it for a truck at a wall).
  if (!cards.length) {
    // Page batch P27, item 3: a truck on a job with no card (nothing on the board it can make pays it, as overnight before a
    // round posts) still has the Leave-it line: what the dispatcher does at its next look and round (limitsui.ts jobNoCardLine).
    const job = jobNoCardLine(w, c, t, cards);
    if (job !== null)
      return (
        <div class="stack nextloads" onClick={stop}>
          <NoticeLine t={t} />
          <p class="muted small">{job}</p>
          {freeCountsLine(w, c, t) ? <p class="muted small freecounts">{freeCountsLine(w, c, t)}</p> : null}
        </div>
      );
    if (t.status !== "idle" || wallTrucks().some((x) => x.id === t.id)) return null;
    return (
      <div class="stack nextloads" onClick={stop}>
        <WaysOutRows t={t} label place="card" />
        <p class="muted small">{insteadLine(w, c, t)}</p>
        {sit ? <p class="small sitcost">{sit}</p> : null}
      </div>
    );
  }
  return (
    <div class="stack nextloads" onClick={stop}>
      <h4 class="label">{PENDING.nextLoadsTitle}</h4>
      {/* Rule 5: a move the dispatcher has posted for this truck, above the loads that would call it off. */}
      <NoticeLine t={t} />
      {/* The cards as tickets side by side, the engine's first pick first; the next one peeks in at the edge, a flick away. */}
      <div class={cls("nltickets", cards.length > 1 && "many")}>
        {cards.map((x) => (
          <NextLoadCard key={x.row.l.id} t={t} x={x} />
        ))}
      </div>
      {/* Page batch P14, item 3: under a first card the round places no bid on, the line says the round is for other loads. */}
      <p class="muted small">{insteadLine(w, c, t, cards[0]!)}</p>
      {/* Page batch P18, item 10: a free time well past the strip's ETA says what it counts. */}
      {freeCountsLine(w, c, t) ? <p class="muted small freecounts">{freeCountsLine(w, c, t)}</p> : null}
      {sit ? <p class="small sitcost">{sit}</p> : null}
    </div>
  );
}

/**
 * One card (ruling 4, rule 4): the pick; the lane with states; its empty and loaded miles; pickup and Deliver by; the
 * profit and a day; your pay, for a truck the owner drives; where it leaves the truck; the mark; Book now, and Bid only
 * where the load sheet has a suggested bid (board.ts suggestBid; none past the hand bid's reach or with a bid in).
 */
export function NextLoadCard({ t, x }: { t: Truck; x: NextCard }): JSX.Element {
  const w = S.game!.w;
  const c = ownerOf(t);
  const { l } = x.row;
  const from = placeWithState(w, l.originPlace);
  const to = placeWithState(w, l.destPlace);
  // Page batch P28, item 1: the confirm row says what the booking does to days off (sitsui.ts bookAsk), so no second sheet.
  const book = () => {
    S.bookedLoads.add(l.id);
    S.handLoads.add(l.id);
    S.bookedBe.set(l.id, x.row.be);
    S.bookedSit.set(l.id, bookedSitOf(w, t, x.row));
    act({ type: "book_load", truckId: t.id, loadId: l.id }, ROUND.booked(w.net.places[l.originPlace]!.name, w.net.places[l.destPlace]!.name, fdFull(x.row.total)));
  };
  const bidOut = !w.cfg.board.bidReachFromTown && hubMiles(w, t.hub, l.origin) > handReachMi(w, c, t);
  const bidIn = w.manualBids.get(t.id)?.loadId === l.id;
  const suggest = x.row.suggest;
  const held = nextHeldLine(w, x.row);
  const look = nextLookLine(w, c, t, x);
  const lookThis = look !== null && wouldBookOf(w, c, t)?.loadId === l.id;
  // Page batch P90: a load the dispatcher takes by the backhaul rule (the look's or the bid's mark) or on the cash basis
  // (dispatcher.limits.cashFloor): the one line on what it costs and gains (haulwords.ts takeLine).
  const lookBook = lookThis ? wouldBookOf(w, c, t) : null;
  const take = lookBook ? takeLine(w, c, t, l, lookBook.bookNow, lookBook.backhaul, lookBook.dhMi) : x.bid && !look ? takeLine(w, c, t, l, x.bid.rate, x.bid.backhaul) : null;
  const bid = () => {
    if (suggest === null) return;
    S.handBids.set(l.id, { rate: suggest, be: x.row.be, truckId: t.id, from: w.net.places[l.originPlace]!.name, to: w.net.places[l.destPlace]!.name });
    S.handLoads.add(l.id);
    S.bookedBe.set(l.id, x.row.be);
    S.bookedSit.set(l.id, bookedSitOf(w, t, x.row));
    act({ type: "place_bid", truckId: t.id, loadId: l.id, rate: suggest }, PENDING.nextCardBidIn(suggest.toFixed(2), nextRoundHour()));
  };
  return (
    <div class={cls("card nextload", x.pick === "best" && "best")} data-pick={x.pick}>
      {/* The ticket's one big figure: the profit at Book now, as the card's Book now and its Profit line give it. */}
      <div class="nltop">
        <span class={cls("lcfig", profitNotRed(x.netFd) ? "good" : "bad")}>
          <span class="lcbig num">{profitSigned(x.netFd)}</span>
          <span class="lcunit">{BOARD.profitLabel}</span>
        </span>
        <span class="nlroute">
          <span class="small muted">{PENDING.nextPick[x.pick]}</span>
          <b>{PENDING.nextCardLane(from, to)}</b>
        </span>
      </div>
      <p class="small">{PENDING.nextCardMiles(fdFull(x.row.dh), fdFull(l.miles))}</p>
      {/* Page batch P2, G5: when loading starts later than the arrival, the card says the truck waits for it. */}
      <p class="small">{x.loadT > x.pickupT + 0.5 ? PENDING.nextCardWhenWaits(whenAt(w, x.pickupT), whenAt(w, x.loadT), whenAt(w, x.deliverByT)) : PENDING.nextCardWhen(whenAt(w, x.pickupT), whenAt(w, x.deliverByT))}</p>
      {/* Page batch P4, L4: a load the dispatcher won't take (its mark) says only when it's ready. */}
      {x.readyT !== null ? <p class="small warn nextready">{PENDING.nextCardNotReady(whenAt(w, x.readyT), bidsNow(w, ownerOf(t)) && x.mark === null, readyAheadDaysOf(w, ownerOf(t)), bookNowFirstOn(w, ownerOf(t)))}</p> : null}
      {/* Page batch P9, item 4: the time the job takes, the span its rank a day is worked out over (nextTakes), in place of
          the rate; item 7: a profit that rounds to 0 reads "0" (profitSigned). */}
      <p class="small">{PENDING.nextCardNet(profitSigned(x.netFd), nextTakes(x), x.unloadT !== undefined ? whenAt(w, x.unloadT) : null)}</p>
      {x.payFd !== null ? <p class="small muted">{PENDING.nextCardYourPay(fdFull(x.payFd))}</p> : null}
      {/* Page batch P9, item 3: what the lease holds of it toward the owner's own truck, the load sheet's figure. */}
      {held ? <p class="small muted nextheld">{held}</p> : null}
      <p class="muted small">{PENDING.nextCardLeaves(to, x.outRatio.toFixed(2))}</p>
      {/* Page batch P20, item 3: the next look for Book now, where it books this load or another before the round. */}
      {x.mark && !lookThis ? <p class="small warn nextmark">{nextMarkLine(w, ownerOf(t), x.mark, t, x)}</p> : null}
      {look ? <p class="small nextbidline nextlook">{look}</p> : null}
      {/* Page batch P14, item 3: a load the dispatcher bids on at the next round: its rate, the round and the profit if it wins. */}
      {x.bid && !look ? <p class="small nextbidline">{nextBidLine(w, x)}</p> : null}
      {take ? <p class="small nexttake">{take}</p> : null}
      <div class={isPhone() ? "stack" : "row"}>
        {/* Page batch P11, item 1: Book now takes P9's second tap, the row with the card's own lane, empty miles and profit
            (sitsui.ts nextBookTap); the row's action is the one tap's book (page batch P28, item 1: the row itself says what it does to days off). Bid was one tap
            (a bid can be withdrawn: cancel_bid); page batch P20, item 10: it asks first too (handBidTap). Page batch P12, items 1 and 3: with the truck, the row says its wait for a load
            ready later, and a red Book now's one sentence (sitsui.ts bookAsk). */}
        <TwoTap t={t} x={nextBookTap(w, x.row, t)} go={book}>
          {(tap) => (
            <Btn primary onClick={tap} help="next.book" act="book_load">
              {/* Page batch P13, item 5: the load sheet's own words, rate then profit (copy.ts CHIP.book), the profit this card shows. */}
              {CHIP.book(rateShown(l, l.bookNow), profitSigned(x.netFd))}
            </Btn>
          )}
        </TwoTap>
        {/* Page batch P20, item 10 (the player's change 9): Bid asks first, in the confirm row (sitsui.ts handBidTap). */}
        {suggest !== null && !bidOut && !bidIn ? (
          <TwoTap t={t} x={handBidTap(w, l, t, suggest, "card")} go={bid}>
            {(tap) => (
              <Btn sm class="nextbid" onClick={tap} help="next.bid" act="place_bid">
                {PENDING.nextCardBid(suggest.toFixed(2))}
              </Btn>
            )}
          </TwoTap>
        ) : null}
      </div>
    </div>
  );
}

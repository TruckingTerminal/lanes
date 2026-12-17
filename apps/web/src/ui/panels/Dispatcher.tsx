import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { ordersWaitForHand, type Company, type StandingOrder, type World } from "@lanes/engine";
import { DISPATCHER } from "../../copy.js";
import { DISPATCHER_ORDERS, PLAYER_DISPATCHER_ORDERS } from "../../game.js";
import { act, isPhone, me, onWorldReset, S, setSheet, useData } from "../../state.js";
import { PENDING_RULES } from "../../copy-pending-rules.js";
import { PENDING } from "../../copy-pending.js";
import type { EconomyConfig } from "@lanes/config";
import { Btn, Card, Label } from "../bits.js";
import { Julia } from "../Walkthrough.js";
import { iuliiaFirst } from "../../iuliia.js";
import { DH_CAP, DH_CAP_LIMITS, dhCapLimits, FLOOR_MAX_PCT, formOf, formOrders, keepAside, ordersFrom, readAside, REPO_MI } from "../../dispatcherform.js";
import { worldScope } from "../../onboard.js";
import { selectOnFocus, Switch } from "../fields.js";
import { bookFirstShown, cashShareWords, didLines, defaultEmptyMi, defaultsOrders, defaultsTap, emptyRunShown, firstOrders, homeAfterLine, limitsShown, roundHoursWords, runCounted } from "../../limitsui.js";
import { DispatcherDid, LimitsFields, openLimitsSheet, regionField } from "../LimitsUI.js";
import { reachSheetLine, reachShown } from "../../sitsui.js";
import { TwoTap } from "../SitsUI.js";
import { cls, fdFull } from "../../format.js";
import { COCKPIT } from "../../copy-cockpit.js";
import { nextRoundHour } from "../../logic.js";
import { oddsWords } from "../../rolling.js";

const num = (id: string): number => Number((document.getElementById(id) as HTMLInputElement | null)?.value);
/**
 * Page batch P12, item 4: a number field as typed, an empty field NaN (Number("") is 0, so an emptied field read as a typed
 * 0). ordersFrom takes NaN as "the default" and a typed 0 as 0.
 */
export const typedNum = (value: string | undefined | null): number => (value === undefined || value === null || value.trim() === "" ? NaN : Number(value));
const numOrEmpty = (id: string): number => typedNum((document.getElementById(id) as HTMLInputElement | null)?.value);
const checked = (id: string): boolean => Boolean((document.getElementById(id) as HTMLInputElement | null)?.checked);

/**
 * Page batch P12, item 4: Save's toast. "Dispatcher saved.", and when the empty miles typed (`typed`, NaN for an empty field)
 * are not the miles written (the bid order's in `rules`, held to the field's 0 and its top, `cap`), what was saved and why.
 */
export function savedToast(typed: number, rules: readonly StandingOrder[], cap: number, floorTyped = Number.NaN): string {
  const bid = rules.find((o): o is Extract<StandingOrder, { kind: "bid" }> => o.kind === "bid");
  // Page batch P17, item 13(a): a floor typed over the engine's bound is saved at it, and the toast says so.
  const floorCut = Number.isFinite(floorTyped) && floorTyped > FLOOR_MAX_PCT ? ` ${PENDING.savedFloorCut(FLOOR_MAX_PCT)}` : "";
  if (!bid || !Number.isFinite(typed) || Math.abs(typed - bid.maxDeadheadMi) < 1e-9) return DISPATCHER.saved + floorCut;
  return PENDING.savedEmptyMi(DISPATCHER.saved, fdFull(bid.maxDeadheadMi), bid.maxDeadheadMi >= cap) + floorCut;
}

/**
 * The bidding rules a switch-off set aside, per company, so switching back on restores them (diary 1, row 11). They are
 * kept in this browser too, per world and company (dispatcherform.ts keepAside), so a reload keeps them (QA's players-a
 * pass, 3b: saved with the switch off, they read 0 / 150 after a reload).
 */
const setAside = new Map<number, StandingOrder[]>();
type Owner = { id: number; createdDay: number };
const scopeOf = (c: Owner): string => worldScope(S.game!.w, c);
/** The rules set aside for this company: this sitting's, else the ones this browser kept for this world. */
export function asideOf(c: Owner): StandingOrder[] | undefined {
  const here = setAside.get(c.id);
  if (here) return here;
  const kept = readAside(scopeOf(c));
  if (kept) setAside.set(c.id, kept);
  return kept;
}
/** Sets this company's bidding rules aside, for this sitting and in this browser. */
export function putAside(c: Owner, orders: readonly StandingOrder[]): void {
  const list = orders.filter((o) => DISPATCHER_ORDERS.has(o.kind));
  setAside.set(c.id, list);
  keepAside(scopeOf(c), list);
}
/**
 * What the player has typed in the form and not saved, per company and field id (the player round of 2026-11-24: the switch
 * and a change of tab dropped it). The form is shown from it, over the saved orders, until Save, the switch or Defaults.
 */
const drafts = new Map<number, Record<string, string | boolean>>();
/**
 * The orders the form was last written from (Save, Defaults, or the switch carrying a draft), per company. Live, an order
 * takes effect at a later game minute, so until the saved orders read the same the form is shown from these, under the draft.
 */
const sent = new Map<number, readonly StandingOrder[]>();
onWorldReset(() => {
  setAside.clear();
  drafts.clear();
  sent.clear();
});

/** Records a field's change into the company's draft; true when the draft is new (the form then says it isn't saved). */
export function recordDraft(companyId: number, target: { id?: string; type?: string; value?: string; checked?: boolean } | null): boolean {
  if (!target?.id || !target.id.startsWith("o-")) return false;
  const fresh = !drafts.has(companyId);
  const d = drafts.get(companyId) ?? {};
  d[target.id] = target.type === "checkbox" ? Boolean(target.checked) : String(target.value ?? "");
  drafts.set(companyId, d);
  return fresh;
}
export const draftOf = (companyId: number): Readonly<Record<string, string | boolean>> | undefined => drafts.get(companyId);
export const clearDraft = (companyId: number): void => void drafts.delete(companyId);
/** Records the orders the form was written from; the draft goes, and the form is shown from these until they're the rules. */
export const recordSent = (companyId: number, orders: readonly StandingOrder[]): void => {
  drafts.delete(companyId);
  sent.set(companyId, orders);
};
export const sentOf = (companyId: number): readonly StandingOrder[] | undefined => sent.get(companyId);
/** What a field shows: the draft's value for it, else `shown` (the form of what was sent, else of the saved orders). */
export const fieldOf = (draft: Readonly<Record<string, string | boolean>> | undefined, id: string, shown: number | string | boolean): string | boolean => {
  const d = draft?.[id];
  if (typeof shown === "boolean") return typeof d === "boolean" ? d : shown;
  return typeof d === "string" ? d : String(shown);
};
/**
 * Page batch P7, item 11: whether a draft differs from what its fields show without it (`base`, each field's value from
 * what was sent or saved). The unsaved line stayed after a field was put back (empty miles 180 → 200 → 180; the region 300
 * → Anywhere); it shows only while the form differs from what is saved. Figures compare as numbers ("180" and "180.0").
 */
export function draftDiffers(draft: Readonly<Record<string, string | boolean>> | undefined, base: Readonly<Record<string, string | boolean>>): boolean {
  if (!draft) return false;
  return Object.entries(draft).some(([id, v]) => {
    const b = base[id];
    if (b === undefined) return true;
    if (typeof v === "boolean" || typeof b === "boolean") return v !== b;
    const nv = v.trim() === "" ? NaN : Number(v);
    const nb = b.trim() === "" ? NaN : Number(b);
    return Number.isFinite(nv) && Number.isFinite(nb) ? nv !== nb : v.trim() !== b.trim();
  });
}

/** The orders the form is shown from for these saved ones (formOrders); what was sent is let go once the saved read the same. */
export function shownOrders(companyId: number, saved: readonly StandingOrder[]): readonly StandingOrder[] {
  const view = formOrders(saved, sent.get(companyId));
  if (view === saved) sent.delete(companyId);
  return view;
}

/**
 * Item 12 (the player round of 2026-11-24: on a phone the settings "sit in a panel that shrinks to a strip"): the phone's
 * sheet stood at half the room, and a field's keyboard takes most of that half, leaving a strip of form. A field focused in
 * the form raises the sheet to full and brings the field into view, so the whole form scrolls above the keyboard.
 */
export function raiseForField(target: EventTarget | null, phone: boolean = isPhone()): boolean {
  const el = target as HTMLElement | null;
  if (!phone || !el || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName ?? "")) return false;
  setSheet("full");
  requestAnimationFrame(() => el.scrollIntoView?.({ block: "center" }));
  return true;
}

/**
 * The dispatcher (specs/first-ten-minutes.md, S9): before a one-truck company's first bid by hand, the switch shows the
 * saved orders and works (R1: the player's choice is never overridden; an "off" before the first load stays off, where a
 * disabled switch let the defaults take over at the first load), and Julia's line (freeEntry.firstBidByHand: the orders wait for the owner's first call). After
 * it, the switch, three rows and Save, with "More rules" folding the rest. No re-post rule: what the engine runs as
 * re-brokering is fraud, and no player screen offers it (the director's brokerage brief); saving drops one held from before.
 */
export function DispatcherCard(): JSX.Element {
  useData();
  const w = S.game!.w;
  const c = me();
  const waiting = ordersWaitForHand(w, c);
  const find = <K extends StandingOrder["kind"]>(k: K) => c.orders.find((o): o is Extract<StandingOrder, { kind: K }> => o.kind === k);
  const bid = find("bid");
  const floor = find("floor");
  const repo = find("reposition");
  const bn = find("bookNow");
  const ct = find("contracts");
  const on = !waiting && Boolean(bid);
  // dispatcher.limits: the form's region and cheap way out, and the switch-on sheet, only with the switch on for the world.
  const limits = limitsShown(w);
  // dispatcher.limits.repositionPays (the director's ruling 3 of 2026-12-08): the empty-run order in its own words, with its miles.
  const run = emptyRunShown(w);
  // Switched off, the form shows the rules the switch set aside (what on brings back), not the defaults.
  // Page batch P3, H4: the first rules at the world's default empty miles (limitsui.ts firstOrders; off, as before).
  const shown = on || waiting ? c.orders : [...(asideOf(c) ?? firstOrders(w)), ...c.orders.filter((o) => !DISPATCHER_ORDERS.has(o.kind))];
  // A field shows the draft, then what was last written from the form, then the saved orders.
  const view = shownOrders(c.id, shown);
  // Page batch P20, items 1 and 2: with Book now first, the order to book between rounds is over the owner's floor.
  const bookFirst = bookFirstShown(w);
  const f0 = formOf(view, limits ? defaultEmptyMi(w) : 150, bookFirst ? 0 : 0.2);
  const draft = draftOf(c.id);
  // Page batch P7, item 11: each field's value without the draft, as the fields are drawn, for the unsaved line.
  const base: Record<string, string | boolean> = {};
  const text = (id: string, shownAs: number | string): string => ((base[id] = String(shownAs)), fieldOf(draft, id, shownAs) as string);
  const tick = (id: string, shownAs: boolean): boolean => ((base[id] = shownAs), fieldOf(draft, id, shownAs) as boolean);
  // The region select's draft ("any" or its miles), else the form's.
  const regionDraft = draft?.["o-region"];
  const regionShown = typeof regionDraft === "string" ? (regionDraft === "any" ? null : Number(regionDraft)) : f0.region;
  base["o-region"] = f0.region === null ? "any" : String(f0.region);
  // A Save remounts the form, so its fields show what was written (a −5 saved as 0 reads 0, not −5), before it takes effect.
  const [saves, setSaves] = useState(0);
  const [, redraw] = useState(0);
  // The empty-run tick as last changed in the form (null: as shown), so its off line follows the box.
  const [runTicked, setRunTicked] = useState<boolean | null>(null);
  // Page batch P20, item 2: the Book now order's hint follows its tick as it is drawn.
  const [bnTicked, setBnTicked] = useState<boolean | null>(null);
  const record = (e: Event) => {
    const was = draftDiffers(draftOf(c.id), base);
    const fresh = recordDraft(c.id, e.target as HTMLInputElement | null);
    if (fresh || was !== draftDiffers(draftOf(c.id), base)) redraw((n) => n + 1);
  };
  // Client batch 8d, fail 2 (QA's 8b replay): the form is data (dispatcherform.ts), so Save with nothing changed writes the
  // orders it was shown; the contracts box is the offers (acceptOffers), never just "a contracts order".
  const orders = (bidding: boolean): StandingOrder[] =>
    ordersFrom(
      {
        dh: numOrEmpty("o-dh"),
        pct: numOrEmpty("o-pct"),
        floor: numOrEmpty("o-floor"),
        repo: checked("o-repo"),
        repoRounds: numOrEmpty("o-repo-r"),
        repoMi: run ? numOrEmpty("o-repo-mi") : f0.repoMi,
        bn: checked("o-bn"),
        bnPct: numOrEmpty("o-bn-pct"),
        ct: checked("o-ct"),
        ctSpot: (document.getElementById("o-ct-spot") as HTMLSelectElement | null)?.value ?? f0.ctSpot,
        homeAfter: numOrEmpty("o-home-after"),
        region: limits ? regionField() : f0.region,
        cheapOut: limits ? checked("o-cheapout") : f0.cheapOut,
      },
      bidding,
      view,
      limits,
      run,
      defaultEmptyMi(w),
      dhCapLimits(w),
    );
  const save = (bidding: boolean, said?: string) => {
    const list = orders(bidding);
    // Saved while switched off, the form's bidding rules are the ones the switch brings back.
    const rules = orders(true);
    if (!bidding) putAside(c, rules);
    recordSent(c.id, rules);
    setSaves((n) => n + 1);
    // Page batch P12, item 4: a typed figure the field's limits change is said in the toast, with what was saved.
    const typed = numOrEmpty("o-dh");
    return act({ type: "set_standing_orders", orders: list }, savedToast(typed, rules, limits ? dhCapLimits(w) : DH_CAP, numOrEmpty("o-floor")), said);
  };
  // The switch keeps the rules: off sets the bidding rules aside, on brings them back (or the defaults, the first time).
  // The player round of 2026-11-24: what's typed and not saved goes with the switch, never dropped: on, the form's rules
  // are the ones switched on; off, they are the ones set aside, and the form's home rule is saved. So are rules written and
  // not yet in effect, which the form shows.
  const flip = (to: boolean) => {
    const rest = c.orders.filter((o) => !DISPATCHER_ORDERS.has(o.kind));
    if (!waiting && (draftOf(c.id) || sentOf(c.id))) {
      const typed = orders(true);
      const bidding = typed.filter((o) => DISPATCHER_ORDERS.has(o.kind));
      // The home rule, and with the limits the home region, are the form's whichever way the switch goes.
      const home = typed.filter((o) => o.kind === "homeTime" || o.kind === "region");
      const others = rest.filter((o) => o.kind !== "homeTime" && o.kind !== "region");
      if (!to) putAside(c, bidding);
      recordSent(c.id, typed);
      // Page batch P22, item 5: off, the toast says it is off and the rules are kept (putAside), not "Dispatcher saved.".
      act({ type: "set_standing_orders", orders: to ? [...bidding, ...home, ...others] : [...home, ...others] }, to ? DISPATCHER.saved : PENDING.dispatcherOffToast, to ? "dispatcher:on" : "dispatcher:off");
      return;
    }
    // dispatcher.limits: switched on the first time, the sheet asks the region and the least a load must leave first.
    if (to && limits && !asideOf(c)) return openLimitsSheet();
    if (!to) putAside(c, c.orders);
    const back = asideOf(c) ?? firstOrders(w);
    act({ type: "set_standing_orders", orders: to ? [...back, ...rest] : rest }, to ? DISPATCHER.saved : PENDING.dispatcherOffToast, to ? "dispatcher:on" : "dispatcher:off");
  };
  const switchOn = waiting ? Boolean(bid) : on;
  // Page batch P20, item 10 (the player's change 9): turning the dispatcher off asks first, in the page's confirm row; on
  // goes at once (the first time through the switch-on sheet, as before).
  const offTap = { key: "dispatcher:off", sig: `${c.orders.length}:${switchOn ? 1 : 0}`, ask: PENDING.dispatcherOffAsk, go: PENDING.dispatcherOffGo };
  const switchRow = (
    <TwoTap t={{ id: 0 }} x={offTap} go={() => flip(false)}>
      {(tap) => (
        <label class="row switchrow">
          {/* The switch's state in the markup too (aria-checked), for readers that don't take a checkbox's own state. */}
          {/* Named by its own short name (QA: both switches read "on", the box's value, not their words, even labelled by an id). */}
          <Switch on={switchOn} name={DISPATCHER.switchLabel} onFlip={(to) => (to || !switchOn ? flip(to) : tap(undefined as unknown as MouseEvent))} />
          <span id="dispatcher-switch-label">{DISPATCHER.switchLabel}</span>
        </label>
      )}
    </TwoTap>
  );
  if (waiting) {
    return (
      <Card class="dispatcher" title={DISPATCHER.title}>
        {switchRow}
        <div class="caption">
          <Julia mood="idle" size={64} />
          <span class="small">{DISPATCHER.waiting}</span>
        </div>
      </Card>
    );
  }
  // Page batch P1, D5: while the switch-on sheet is open over it, the form waits under the switch (its bid price and empty
  // miles read as other figures for the sheet's limits); it comes back with the sheet's choices saved, or as it was.
  if (limits && S.limitsSheet !== null) {
    return (
      <Card class="dispatcher" title={DISPATCHER.title}>
        {switchRow}
      </Card>
    );
  }
  // The floor's field and how it eases: in the first rows with the limits on (page batch P4, L5), else under More rules.
  const floorRows = (
    <>
      <div class="row">
        <Label for="o-floor">{PENDING.floorLabel}</Label>
        <input type="number" id="o-floor" min="0" max={FLOOR_MAX_PCT} defaultValue={text("o-floor", f0.floor)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
        <span class="muted">%</span>
      </div>
      {/* The floor relaxes as the truck needs to move (standingOrders.ts floorRate, desperation): said, not "never below" (QA, client batch 4). */}
      <p class="muted small">{limits ? floorRelaxesLimitsLine(w.cfg) : floorRelaxesLine(w.cfg)}</p>
    </>
  );
  return (
    <Card class="dispatcher" key={`${c.orders.length}:${on}:${saves}`}>
      {/* One line, on or off, what it did last and when it next bids, over the switch, its form and its log. */}
      <details class="fold cockfold dispfold" open={draftDiffers(draft, base) || undefined}>
      <summary class="tap40 displine">
        <span class="label">{COCKPIT.dispatcher}</span> <span class={cls("chip", on ? "good" : "muted")}>{on ? COCKPIT.on : COCKPIT.off}</span>{" "}
        <span class="small displast">{on ? `${COCKPIT.nextRound(nextRoundHour())} · ${lastDid(w, c) ?? COCKPIT.nothingYet}` : COCKPIT.offLine}</span>
      </summary>
      {switchRow}
      {/* dispatcher.limits, rule 6: the last five lines of its log, newest first; under the switch, above its rules. */}
      {limits ? <DispatcherDid c={c} /> : null}
      {/* Each change lands in the draft as it's typed, so leaving the tab or flipping the switch keeps it. */}
      <div class="stack dispatcherform" onInput={record} onChange={record} onFocusIn={(e) => void raiseForField(e.target)}>
      <div class="row">
        <Label for="o-pct">{bid?.price.mode === "ceilingPct" ? "Bid at" : (bid?.price.mode ?? "clearsNear") === "clearsNear" ? DISPATCHER.bidAtClears : DISPATCHER.bidAt}</Label>
        <input type="number" id="o-pct" step="1" min="0" max="120" defaultValue={text("o-pct", f0.pct)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
        <span class="muted">{bid?.price.mode === "ceilingPct" ? DISPATCHER.ceilingSuffix : "%"}</span>
      </div>
      {/* Page batch P14, item 2: what sets a bid when loads clear under the floor (standingOrders.ts priceLoad, floorRate). */}
      {(bid?.price.mode ?? "clearsNear") === "clearsNear" ? <p class="muted small bidfloorline">{PENDING.bidFloorLine}</p> : null}
      <div class="row">
        {/* Page batch P4, L5: the pickup's empty miles, not an empty run (the run order is under More rules). */}
        <Label for="o-dh">{PENDING.emptyUpToPickup}</Label>
        <input type="number" id="o-dh" min="0" max={limits ? dhCapLimits(w) : DH_CAP} defaultValue={text("o-dh", limits ? Math.min(f0.dh, dhCapLimits(w)) : f0.dh)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
        <span class="muted">mi</span>
      </div>
      {/* dispatcher.limits.reach (ruling 2): the limit grows once a truck has sat a day. */}
      {/* Page batch P12, item 4: at 0 the line says what 0 does (the figure shown in the field, as drawn). */}
      {reachShown(w) ? <p class="muted small">{reachSheetLine(w, typedNum(text("o-dh", limits ? Math.min(f0.dh, dhCapLimits(w)) : f0.dh)))}</p> : null}
      {/* Page batch P4, L5: with the limits on, the region and the floor the switch-on sheet set sit here, not under More rules. */}
      {limits ? <LimitsFields only="region" region={regionShown} cheapOut={tick("o-cheapout", f0.cheapOut)} /> : null}
      {limits ? floorRows : null}
      <div class="row">
        <Label for="o-home-after">{DISPATCHER.homeAfter}</Label>
        <input type="number" id="o-home-after" min="1" max="365" defaultValue={text("o-home-after", f0.homeAfter)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
        <span class="muted">days</span>
      </div>
      {/* Page batch P15, item 10: what the field does, and when the count starts again. */}
      <p class="muted small homeafterrule">{homeAfterLine(w, c)}</p>
      <details class="fold">
        <summary class="tap40" onClick={() => iuliiaFirst("dispatcher:rules")}>{DISPATCHER.moreRules}</summary>
        {limits ? null : floorRows}
        {limits ? <LimitsFields only="cheapOut" region={regionShown} cheapOut={tick("o-cheapout", f0.cheapOut)} /> : null}
        <div class="row">
          <label class="label tap40">
            <input type="checkbox" id="o-bn" defaultChecked={tick("o-bn", f0.bn)} onChange={(e) => setBnTicked((e.currentTarget as HTMLInputElement).checked)} /> {bookFirst ? PENDING.bookFirstLabel : DISPATCHER.bookNow}
          </label>
          <input type="number" id="o-bn-pct" min="0" max="100" defaultValue={text("o-bn-pct", f0.bnPct)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
          <span class="muted">%</span>
        </div>
        {/* Page batch P20, item 2: with Book now first, what the order does, with the look's hours and the rounds' from the config. */}
        {bookFirst ? <p class="muted small bookfirst">{(bnTicked ?? tick("o-bn", f0.bn)) ? PENDING.bookFirstOn(w.cfg.bookNow.autoEveryHours, roundHoursWords(w), w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true) : PENDING.bookFirstOff(roundHoursWords(w))}</p> : null}
        {run ? (
          <>
            {/* The empty-run order (ruling 3): after [rounds] with nothing, up to [miles]; unticked, the truck waits for you. */}
            <div class="row runorder">
              <label class="label tap40">
                <input type="checkbox" id="o-repo" defaultChecked={tick("o-repo", f0.repo)} onChange={(e) => setRunTicked((e.currentTarget as HTMLInputElement).checked)} /> {PENDING.runFormLead}
              </label>
              <input type="number" id="o-repo-r" min="1" max="20" defaultValue={text("o-repo-r", f0.repoRounds)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <span class="muted">{PENDING.runFormRounds}</span>
              <input type="number" id="o-repo-mi" min="0" max={DH_CAP_LIMITS} defaultValue={text("o-repo-mi", f0.repo ? (f0.repoMi ?? REPO_MI) : w.cfg.dispatcher.limits.emptyRun.maxMi)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <span class="muted">mi</span>
            </div>
            {/* Page batch P1, C1: the order's hint, as the switch-on sheet's tick had it (limitsRunHint, runCounted). */}
            <p class="muted small runhint">{PENDING.limitsRunHint(cashShareWords(w), runCounted(w))}</p>
            {(runTicked ?? tick("o-repo", f0.repo)) ? null : <p class="muted small runoff">{PENDING.runFormOff}</p>}
          </>
        ) : (
          <div class="row">
            <label class="label tap40">
              <input type="checkbox" id="o-repo" defaultChecked={tick("o-repo", f0.repo)} /> {DISPATCHER.moveIdle}
            </label>
            <input type="number" id="o-repo-r" min="1" max="20" defaultValue={text("o-repo-r", f0.repoRounds)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
            <span class="muted">{DISPATCHER.idleRounds}</span>
          </div>
        )}
        <div class="row">
          <label class="label tap40">
            <input type="checkbox" id="o-ct" defaultChecked={tick("o-ct", f0.ct)} /> {PENDING.contractsFormLabel}
          </label>
          <select id="o-ct-spot" defaultValue={text("o-ct-spot", f0.ctSpot)}>
            <option value="always">honor every tender</option>
            <option value="0.1">let a tender lapse when spot is 10% above the contract</option>
            <option value="0.15">let it lapse at 15% above</option>
            <option value="0.25">let it lapse at 25% above</option>
          </select>
        </div>
      </details>
      {/* businesses.parking.stopInTown: where a truck sleeps when no site is in reach (the company's choice, kept by the engine). */}
      {w.cfg.businesses.parking.stopInTown ? (
        <label class="row switchrow">
          <Switch on={c.nightStop === "town"} name={PENDING.nightStopSwitchName} describedBy="nightstop-switch-label" onFlip={(on) => act({ type: "set_night_stop", choice: on ? "town" : "shoulder" }, PENDING_RULES.nightStopSaved)} />
          {/* Page batch P11, item 4: the tick leads with its name, the one string the guide's row and the truck card's shoulder
              line use (nightStopSwitchName), its sentence under it. */}
          <span class="stack nightstoptext">
            <span class="nightstopname">{PENDING.nightStopSwitchName}</span>
            <span class="small" id="nightstop-switch-label">{w.cfg.businesses.parking.stopInTownMidLeg ? PENDING.nightStopLabelMidLeg(w.cfg.businesses.parking.stopInTownMaxMi ?? null) : PENDING_RULES.nightStopLabel}</span>
            {/* Page batch P20, item 7: off, what the shoulder costs, the ticket and the patrol's odds from the config (sites.ts). */}
            {c.nightStop !== "town" && w.cfg.businesses.enabled ? <span class="small muted nightstopoff">{PENDING.nightStopOffHint(fdFull(w.cfg.businesses.parking.shoulderFineFd), oddsWords(w.cfg.businesses.parking.patrolOdds))}</span> : null}
          </span>
        </label>
      ) : null}
      </div>
      {draftDiffers(draft, base) ? <p class="small warn dispatcherunsaved">{PENDING.dispatcherUnsaved}</p> : null}
      <div class="row">
        <Btn primary onClick={() => save(on)}>
          {DISPATCHER.save}
        </Btn>
        {/* Page batch P18, item 2: Defaults puts back the rules a new game's switch-on gives (limitsui.ts defaultsOrders), the
            company's other orders kept, and asks first in the confirm row (defaultsTap). */}
        <TwoTap
          t={{ id: 0 }}
          x={defaultsTap(w, c)}
          go={() => {
            const orders = defaultsOrders(w, c);
            recordSent(c.id, orders);
            setSaves((n) => n + 1);
            act({ type: "set_standing_orders", orders }, DISPATCHER.defaults);
          }}
        >
          {(tap) => <Btn onClick={tap}>Defaults</Btn>}
        </TwoTap>
      </div>
      </details>
    </Card>
  );
}

/** The dispatcher's newest log line, its reasons in brackets left out, for its one line (limitsui.ts didLines). */
function lastDid(w: World, c: Company): string | null {
  if (!limitsShown(w)) return null;
  const line = didLines(w, c)[0];
  return line ? line.replace(/\s*\([^)]*\)/g, "") : null;
}

/** dispatcher.limits: the floor eases to break-even and no further, unless the cheap way out is ticked (rules 1 and 2). */
function floorRelaxesLimitsLine(cfg: EconomyConfig): string {
  const k = cfg.bookNow.desperation;
  return PENDING.floorRelaxesLimits(k.idleHours, k.awayAfterDays, k.awayAfterDays + k.awayDays);
}

/** The dispatcher's floor as the engine applies it (bookNow.desperation): how it eases, from the config's own figures. */
function floorRelaxesLine(cfg: EconomyConfig): string {
  const k = cfg.bookNow.desperation;
  return PENDING.floorRelaxes(k.idleHours, k.awayAfterDays, k.awayAfterDays + k.awayDays, Math.round(k.belowBreakEven * 100));
}

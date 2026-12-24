import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { ordersWaitForHand, type Company, type StandingOrder, type World } from "@lanes/engine";
import { DISPATCHER } from "../../copy.js";
import { DISPATCHER_ORDERS, PLAYER_DISPATCHER_ORDERS } from "../../game.js";
import { act, isPhone, me, myTrucks, onWorldReset, S, setSheet, truckNo, useData } from "../../state.js";
import { PENDING_RULES } from "../../copy-pending-rules.js";
import { PENDING } from "../../copy-pending.js";
import type { EconomyConfig } from "@lanes/config";
import { Btn, Card, Label } from "../bits.js";
import { HelpNote, HelpQ } from "../HelpDoor.js";
import { help, type HelpKey } from "../../helplines.js";
import { Julia } from "../Walkthrough.js";
import { iuliiaFirst } from "../../iuliia.js";
import { DH_CAP, DH_CAP_LIMITS, dhCapLimits, FLOOR_MAX_PCT, formOf, formOrders, keepAside, ordersFrom, readAside, REPO_MI } from "../../dispatcherform.js";
import { worldScope } from "../../onboard.js";
import { selectOnFocus, Switch } from "../fields.js";
import { bookFirstShown, cashShareWords, deskNowLine, deskReach, deskStyles, didLines, defaultEmptyMi, defaultsOrders, defaultsTap, emptyRunShown, firstOrders, homeAfterLine, limitsShown, marginWords, roundHoursWords, runCounted, type DeskStyle } from "../../limitsui.js";
import { DispatcherDid, LimitsFields, openLimitsSheet, regionField } from "../LimitsUI.js";
import { reachSheetLine, reachShown } from "../../sitsui.js";
import { TwoTap } from "../SitsUI.js";
import { cls, fdFull } from "../../format.js";
import { COCKPIT, DESK } from "../../copy-cockpit.js";
import { staffFace } from "../../assets.js";
import { ASSETS } from "../../mapart.js";
import { Loop } from "../Loop.js";
import { nextRoundHour } from "../../logic.js";
import { oddsWords } from "../../rolling.js";
import { RoundLast } from "../RoundLine.js";
import { basisLine, bidFloorRule } from "../../haulwords.js";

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
  const kept = readAside(scopeOf(c), undefined, limitsShown(S.game!.w));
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
/** The companies whose desk the player has open this sitting, so a Save or the switch, which redraw the card, keep it open. */
const deskOpen = new Set<number>();
onWorldReset(() => {
  setAside.clear();
  drafts.clear();
  sent.clear();
  deskOpen.clear();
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
          <Switch on={switchOn} name={DISPATCHER.switchLabel} onFlip={(to) => (to || !switchOn ? flip(to) : tap(undefined as unknown as MouseEvent))} help="desk.bidForMe" act="set_standing_orders" />
          <span id="dispatcher-switch-label">{DISPATCHER.switchLabel}</span>
        </label>
      )}
    </TwoTap>
  );
  if (waiting) {
    return (
      <Card class="dispatcher" title={DISPATCHER.title} screen="desk">
        <div class="deskswitch">{switchRow}</div>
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
      <Card class="dispatcher" title={DISPATCHER.title} screen="desk">
        <div class="deskswitch">{switchRow}</div>
      </Card>
    );
  }
  // The desk's figures as the form holds them now: the draft's, else what the fields were drawn from.
  const capMi = limits ? dhCapLimits(w) : DH_CAP;
  const dhShown = limits ? Math.min(f0.dh, dhCapLimits(w)) : f0.dh;
  const held = (id: string, shownAs: number): number => typedNum(String(fieldOf(draft, id, shownAs)));
  const floorNow = held("o-floor", f0.floor);
  const dhNow = held("o-dh", dhShown);
  const bnPctNow = held("o-bn-pct", f0.bnPct);
  const homeNow = held("o-home-after", f0.homeAfter);
  const spotOn = fieldOf(draft, "o-bn", f0.bn) as boolean;
  const styles = deskStyles(w, c, capMi);
  const styleOn = styles.find((x) => x.floor === floorNow && x.dh === dhNow && x.bn === spotOn && (!x.bn || x.bnPct === bnPctNow))?.id ?? null;
  // Sets a field as typed (its draft too, through the form's own input handler), for the sliders, steppers and styles.
  const put = (id: string, v: number | boolean) => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    if (!el) return;
    if (typeof v === "boolean") el.checked = v;
    else el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const pickStyle = (x: DeskStyle) => {
    put("o-floor", x.floor);
    put("o-dh", x.dh);
    put("o-bn", x.bn);
    put("o-bn-pct", x.bnPct);
  };
  // The truck the reach figures are read for: the one in focus, else an idle one, else one with no next load booked.
  const trucks = myTrucks();
  const deskTruck = [trucks.find((t) => t.id === S.selTruck), trucks.find((t) => t.status === "idle"), trucks.find(() => true)].find((t) => t !== undefined && t.nextLoadId === undefined);
  const reach = deskTruck && Number.isFinite(dhNow) ? deskReach(w, c, deskTruck, Math.max(0, Math.min(capMi, dhNow)), Number.isFinite(floorNow) ? floorNow : 0, capMi) : null;
  const restDays = c.orders.find((o): o is Extract<StandingOrder, { kind: "homeTime" }> => o.kind === "homeTime")?.restDays ?? w.cfg.fatigue.resetDays;
  const homeDays = Number.isFinite(homeNow) ? Math.min(365, Math.max(1, Math.round(homeNow))) : f0.homeAfter;
  const spotLine = !spotOn ? DESK.spotOff(roundHoursWords(w)) : bookFirst ? DESK.spotFirst(w.cfg.bookNow.autoEveryHours, Number.isFinite(bnPctNow) ? bnPctNow : 0) : DESK.spotPlain(w.cfg.bookNow.autoEveryHours, Number.isFinite(bnPctNow) ? bnPctNow : 0);
  const floorBig = marginWords(Number.isFinite(floorNow) ? floorNow / 100 : 0);
  const basisTruck = deskTruck ?? trucks[0];
  const basis = basisTruck ? basisLine(w, c, basisTruck) : null;
  // Who sits at the desk: the first hired dispatcher, else the owner.
  const team = w.staffByCompany.get(c.id) ?? [];
  const hired = team.filter((s) => s.kind === "dispatcher" && !s.owner);
  const owner = team.find((s) => s.owner);
  const who = hired[0];
  const face = who ? staffFace(who) : owner ? staffFace(owner) : "driver-m1";
  const name = who ? who.name : DESK.you;
  const last = on ? lastDid(w, c) : null;
  const shownTrucks = trucks.slice(0, DESK_TRUCKS);
  const live = () => redraw((n) => n + 1);
  // The floor's field and how it eases: the first of the desk's controls; how it eases under How these work.
  const floorRows = (
    <>
      {/* The field is the big figure; its full name is read out with it. */}
      <div class="deskctlhead">
        <span class="deskname" aria-hidden="true">{DESK.picky}</span>
        <span class="sr"><Label for="o-floor">{PENDING.floorLabel}</Label></span>
        <span class="deskfig" title={floorBig}>
          <span aria-hidden="true">+</span>
          <input type="number" id="o-floor" min="0" max={FLOOR_MAX_PCT} defaultValue={text("o-floor", f0.floor)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} {...help("desk.floor")} />
          <span aria-hidden="true">%</span>
        </span>
      </div>
      <input type="range" class="deskslide" {...help("desk.floorSlide")} min="0" max={FLOOR_SLIDE} step="1" value={Math.max(0, Math.min(FLOOR_SLIDE, Number.isFinite(floorNow) ? floorNow : 0))} aria-label={DESK.picky} style={{ "--p": `${(Math.max(0, Math.min(FLOOR_SLIDE, Number.isFinite(floorNow) ? floorNow : 0)) / FLOOR_SLIDE) * 100}%` }} onInput={(e) => put("o-floor", Number((e.currentTarget as HTMLInputElement).value))} />
      {reach ? <p class="small deskfx" key={`f${reach.pays}:${reach.inReach}`}>{DESK.paysIt(reach.pays, reach.inReach, reach.floorRate === null ? null : reach.floorRate.toFixed(2))}</p> : null}
      {/* Page batch P90 (dispatcher.limits.cashFloor): which break-even the truck's dispatcher prices on, and why. */}
      {basis ? <p class="small muted deskbasis">{basis}</p> : null}
    </>
  );
  return (
    <Card class="dispatcher" key={`${c.orders.length}:${on}:${saves}`}>
      {/* One line, on or off, who dispatches, what it did last and when it next bids, over the desk, its form and its log. */}
      <details class="fold cockfold dispfold" open={draftDiffers(draft, base) || deskOpen.has(c.id) || undefined} onToggle={(e) => void ((e.currentTarget as HTMLDetailsElement).open ? deskOpen.add(c.id) : deskOpen.delete(c.id))}>
      <summary class="tap40 displine" {...help("desk.fold")}>
        <DeskFace file={face} size={40} />
        <span class="deskwho">
          <span class="label">{COCKPIT.dispatcher}</span> <b>{name}</b> <span class={cls("chip", on ? "good" : "muted")}>{on ? COCKPIT.on : COCKPIT.off}</span>
          {on ? <RoundLast w={w} c={c} lead={COCKPIT.nextRound(nextRoundHour())} last={lastDid(w, c) ?? COCKPIT.nothingYet} /> : <span class="small displast">{COCKPIT.offLine}</span>}
        </span>
      </summary>
      {/* The desk: the dispatcher's face and name, the switch, and what each truck gets from it next. */}
      <div class="deskhead">
        <DeskFace file={face} size={64} />
        <div class="stack deskid">
          <b class="deskbig">{name}</b>
          <span class="small muted">{who ? DESK.hiredRole(hired.length - 1) : DESK.youRole(w.cfg.labor.owner.span)}</span>
        </div>
        <HelpQ id="desk" />
      </div>
      <HelpNote id="desk" />
      <div class="deskswitch">{switchRow}</div>
      <ul class="desknow">
        {on ? (
          shownTrucks.map((t) => {
            const line = deskNowLine(w, c, t, on);
            return (
              <li key={t.id}>
                <b>{TRUCK_WORD(truckNo(t.id))}</b> <span key={line} class="desknowline">{line}</span>
              </li>
            );
          })
        ) : (
          <li class="muted">{COCKPIT.offRow}</li>
        )}
        {on && trucks.length > shownTrucks.length ? <li class="muted">{DESK.more(trucks.length - shownTrucks.length)}</li> : null}
      </ul>
      {last ? <p class="small muted desklast">{DESK.last(last)}</p> : null}
      {/* Each change lands in the draft as it's typed, so leaving the tab or flipping the switch keeps it. */}
      <div class="stack dispatcherform" onInput={record} onChange={record} onFocusIn={(e) => void raiseForField(e.target)}>
      {/* The desk's controls: three styles, then the floor, the empty miles, Book now between rounds and home time. */}
      <div class="stack deskctls" onInput={live} onChange={live}>
        <div class="seg deskstyles" role="group" aria-label={DESK.styleTitle}>
          {styles.map((x) => (
            <Btn key={x.id} sm on={styleOn === x.id} onClick={() => pickStyle(x)} help={STYLE_HELP[x.id]} act="set_standing_orders">
              <span class="deskstylename">{DESK.style[x.id]}</span>
              <span class="deskstylefig">{DESK.styleFigs(`+${x.floor}%`, fdFull(x.dh))}</span>
            </Btn>
          ))}
        </div>
        <div class="deskctl">{floorRows}</div>
        <div class="deskctl">
          <div class="deskctlhead">
            <span class="deskname" aria-hidden="true">{DESK.empty}</span>
            {/* Page batch P4, L5: the pickup's empty miles, not an empty run (the run order is under More rules). */}
            <span class="sr"><Label for="o-dh">{PENDING.emptyUpToPickup}</Label></span>
            <span class="deskfig">
              <input type="number" id="o-dh" {...help("desk.empty")} min="0" max={limits ? dhCapLimits(w) : DH_CAP} defaultValue={text("o-dh", limits ? Math.min(f0.dh, dhCapLimits(w)) : f0.dh)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <span aria-hidden="true">mi</span>
            </span>
          </div>
          <input type="range" class="deskslide" {...help("desk.emptySlide")} min="0" max={capMi} step="10" value={Math.max(0, Math.min(capMi, Number.isFinite(dhNow) ? dhNow : 0))} aria-label={DESK.empty} style={{ "--p": `${(Math.max(0, Math.min(capMi, Number.isFinite(dhNow) ? dhNow : 0)) / Math.max(1, capMi)) * 100}%` }} onInput={(e) => put("o-dh", Number((e.currentTarget as HTMLInputElement).value))} />
          {reach && deskTruck ? <p class="small deskfx" key={`r${reach.inReach}`}>{DESK.inReach(reach.inReach, fdFull(Math.max(0, Math.min(capMi, dhNow))), trucks.length > 1 ? TRUCK_WORD(truckNo(deskTruck.id)) : null)}</p> : null}
        </div>
        <div class="deskctl deskspot">
          <div class="deskctlhead">
            <label class="label tap40">
              <input type="checkbox" id="o-bn" {...help("desk.spot")} defaultChecked={tick("o-bn", f0.bn)} /> <span class="deskname">{DESK.spot}</span>
            </label>
            {/* Its margin over the floor (break-even with Book now first off), the figure the line under it says. */}
            <span class="deskfig desksmallfig">
              <span aria-hidden="true">+</span>
              <input type="number" id="o-bn-pct" {...help("desk.spotPct")} min="0" max="100" aria-label={bookFirst ? PENDING.bookFirstLabel : DISPATCHER.bookNow} defaultValue={text("o-bn-pct", f0.bnPct)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <span aria-hidden="true">%</span>
            </span>
          </div>
          <p class="small deskfx" key={spotLine}>{spotLine}</p>
        </div>
        <div class="deskctl">
          <div class="deskctlhead">
            <span class="deskname">{DESK.home}</span>
            <span class="row deskstep">
              <Btn label={DESK.less(DESK.home)} help="desk.homeLess" act="set_standing_orders" onClick={() => put("o-home-after", Math.max(1, homeDays - 1))}>−</Btn>
              <input type="number" id="o-home-after" {...help("desk.homeAfter")} min="1" max="365" aria-label={DISPATCHER.homeAfter} defaultValue={text("o-home-after", f0.homeAfter)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <Btn label={DESK.moreOf(DESK.home)} help="desk.homeMore" act="set_standing_orders" onClick={() => put("o-home-after", Math.min(365, homeDays + 1))}>+</Btn>
            </span>
          </div>
          <p class="small deskfx" key={`h${homeDays}`}>{DESK.homeFx(homeDays, restDays)}</p>
        </div>
      </div>
      {/* What each control does in full, from the engine's rules and the config's figures. */}
      <details class="fold deskhow">
        <summary class="tap40" {...help("desk.how")}>{DESK.howTheseWork}</summary>
        <p class="muted small"><b>{DESK.picky}.</b> {limits ? floorRelaxesLimitsLine(w.cfg) : floorRelaxesLine(w.cfg)}</p>
        {/* dispatcher.limits.reach (ruling 2): the limit grows once a truck has sat a day. */}
        {/* Page batch P12, item 4: at 0 the line says what 0 does (the figure shown in the field, as drawn). */}
        {reachShown(w) ? <p class="muted small"><b>{DESK.empty}.</b> {reachSheetLine(w, typedNum(text("o-dh", limits ? Math.min(f0.dh, dhCapLimits(w)) : f0.dh)))}</p> : null}
        {/* Page batch P20, item 2: with Book now first, what the order does, with the look's hours and the rounds' from the config. */}
        {bookFirst ? <p class="muted small bookfirst">{spotOn ? PENDING.bookFirstOn(w.cfg.bookNow.autoEveryHours, roundHoursWords(w), w.cfg.bookNow.desperation.idleHours, w.cfg.dispatcher.limits.lookAfterRound?.enabled === true) : PENDING.bookFirstOff(roundHoursWords(w))}</p> : null}
        {/* Page batch P15, item 10: what the field does, and when the count starts again. */}
        <p class="muted small homeafterrule">{homeAfterLine(w, c)}</p>
      </details>
      <details class="fold">
        <summary class="tap40" {...help("desk.moreRules")} onClick={() => iuliiaFirst("dispatcher:rules")}>{DISPATCHER.moreRules}</summary>
        <div class="row">
          <Label for="o-pct">{bid?.price.mode === "ceilingPct" ? "Bid at" : (bid?.price.mode ?? "clearsNear") === "clearsNear" ? DISPATCHER.bidAtClears : DISPATCHER.bidAt}</Label>
          <input type="number" id="o-pct" {...help("desk.bidPct")} step="1" min="0" max="120" defaultValue={text("o-pct", f0.pct)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
          <span class="muted">{bid?.price.mode === "ceilingPct" ? DISPATCHER.ceilingSuffix : "%"}</span>
        </div>
        {/* Page batch P14, item 2: what sets a bid when loads clear under the floor (standingOrders.ts priceLoad, floorRate). */}
        {(bid?.price.mode ?? "clearsNear") === "clearsNear" ? <p class="muted small bidfloorline">{PENDING.bidFloorLine}</p> : null}
        {/* Page batch P91: with dispatcher.backhaul on and the cheap way out ticked, its one exception, right under it (haulwords.ts bidFloorRule). */}
        {(bid?.price.mode ?? "clearsNear") === "clearsNear" && bidFloorRule(w, limits && tick("o-cheapout", f0.cheapOut)) ? <p class="muted small bidfloorrule">{bidFloorRule(w, true)}</p> : null}
        {/* Page batch P4, L5: with the limits on, the region the switch-on sheet set. */}
        {limits ? <LimitsFields only="region" region={regionShown} cheapOut={tick("o-cheapout", f0.cheapOut)} /> : null}
        {limits ? <LimitsFields only="cheapOut" region={regionShown} cheapOut={tick("o-cheapout", f0.cheapOut)} /> : null}
        {run ? (
          <>
            {/* The empty-run order (ruling 3): after [rounds] with nothing, up to [miles]; unticked, the truck waits for you. */}
            <div class="row runorder">
              <label class="label tap40">
                <input type="checkbox" id="o-repo" {...help("desk.runOrder")} defaultChecked={tick("o-repo", f0.repo)} onChange={(e) => setRunTicked((e.currentTarget as HTMLInputElement).checked)} /> {PENDING.runFormLead}
              </label>
              <input type="number" id="o-repo-r" {...help("desk.runRounds")} min="1" max="20" defaultValue={text("o-repo-r", f0.repoRounds)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <span class="muted">{PENDING.runFormRounds}</span>
              <input type="number" id="o-repo-mi" {...help("desk.runMiles")} min="0" max={DH_CAP_LIMITS} defaultValue={text("o-repo-mi", f0.repo ? (f0.repoMi ?? REPO_MI) : w.cfg.dispatcher.limits.emptyRun.maxMi)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
              <span class="muted">mi</span>
            </div>
            {/* Page batch P1, C1: the order's hint, as the switch-on sheet's tick had it (limitsRunHint, runCounted). */}
            <p class="muted small runhint">{PENDING.limitsRunHint(cashShareWords(w), runCounted(w))}</p>
            {(runTicked ?? tick("o-repo", f0.repo)) ? null : <p class="muted small runoff">{PENDING.runFormOff}</p>}
          </>
        ) : (
          <div class="row">
            <label class="label tap40">
              <input type="checkbox" id="o-repo" {...help("desk.runOrder")} defaultChecked={tick("o-repo", f0.repo)} /> {DISPATCHER.moveIdle}
            </label>
            <input type="number" id="o-repo-r" {...help("desk.runRounds")} min="1" max="20" defaultValue={text("o-repo-r", f0.repoRounds)} onFocus={selectOnFocus.onFocus} onMouseUp={selectOnFocus.onMouseUp} onBlur={selectOnFocus.onBlur} />
            <span class="muted">{DISPATCHER.idleRounds}</span>
          </div>
        )}
        <div class="row">
          <label class="label tap40">
            <input type="checkbox" id="o-ct" {...help("desk.tenders")} defaultChecked={tick("o-ct", f0.ct)} /> {PENDING.contractsFormLabel}
          </label>
          <select id="o-ct-spot" {...help("desk.tenderLapse")} defaultValue={text("o-ct-spot", f0.ctSpot)}>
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
          <Switch on={c.nightStop === "town"} name={PENDING.nightStopSwitchName} describedBy="nightstop-switch-label" help="desk.nightStop" act="set_night_stop" onFlip={(on) => act({ type: "set_night_stop", choice: on ? "town" : "shoulder" }, PENDING_RULES.nightStopSaved)} />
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
      {/* dispatcher.limits, rule 6: the last five lines of its log, newest first, in a fold under the rules. */}
      {limits ? (
        <details class="fold deskdid">
          <summary class="tap40" {...help("desk.didFold")}>{DESK.didTitle}</summary>
          <DispatcherDid c={c} />
        </details>
      ) : null}
      {/* Unsaved, the line and Save stand at the foot of the screen until saved. */}
      <div class={cls("stack desksave", draftDiffers(draft, base) && "dirty")}>
      {draftDiffers(draft, base) ? <p class="small warn dispatcherunsaved">{PENDING.dispatcherUnsaved}</p> : null}
      <div class="row">
        <Btn primary onClick={() => save(on)} help="desk.save" act="set_standing_orders">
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
          {(tap) => <Btn act="set_standing_orders" onClick={tap} help="desk.defaults">Defaults</Btn>}
        </TwoTap>
      </div>
      </div>
      </details>
    </Card>
  );
}

/** Each style button's help line (help/desk.ts). */
const STYLE_HELP = { rolling: "desk.styleRolling", balanced: "desk.styleBalanced", picky: "desk.stylePicky" } as const satisfies Record<DeskStyle["id"], HelpKey>;

/** How many trucks the desk names a line for; the rest are counted. */
const DESK_TRUCKS = 5;
/** The floor's slider runs to this many percent over break-even; the field beside it takes up to FLOOR_MAX_PCT. */
const FLOOR_SLIDE = 30;
const TRUCK_WORD = (no: number): string => `Truck ${no}`;

/** A painted face (assets/people) at `size` px: its idle loop where the art has one. */
function DeskFace({ file, size }: { file: string; size: number }): JSX.Element {
  return <Loop name={`people/${file}`} still={`${ASSETS}people/${file}.png`} w={128} h={128} scale={size / 128} smooth class={cls("face", "deskface")} alt="" />;
}

/** The dispatcher's newest log line, its reasons in brackets left out, for its one line (limitsui.ts didLines). */
function lastDid(w: World, c: Company): string | null {
  if (!limitsShown(w)) return null;
  const line = didLines(w, c)[0];
  return line ? line.replace(/\s*\([^)]*\)/g, "") : null;
}

/**
 * dispatcher.limits: the floor eases to break-even and no further, unless the cheap way out is ticked (rules 1 and 2);
 * with dispatcher.limits.cashFloor on and the owner's pay kept by the company (labor.owner.drawStays), a truck its owner
 * drives moves to the load's cash cost after the same hours (engine standingOrders.ts dispatcherFloorBasis).
 */
export function floorRelaxesLimitsLine(cfg: EconomyConfig): string {
  const k = cfg.bookNow.desperation;
  const cash = cfg.dispatcher.limits.cashFloor?.enabled === true && cfg.labor.owner.drawStays;
  return PENDING.floorRelaxesLimits(k.idleHours, k.awayAfterDays, k.awayAfterDays + k.awayDays, cash);
}

/** The dispatcher's floor as the engine applies it (bookNow.desperation): how it eases, from the config's own figures. */
function floorRelaxesLine(cfg: EconomyConfig): string {
  const k = cfg.bookNow.desperation;
  return PENDING.floorRelaxes(k.idleHours, k.awayAfterDays, k.awayAfterDays + k.awayDays, Math.round(k.belowBreakEven * 100));
}

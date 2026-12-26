import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { PENDING } from "../copy-pending.js";
import type { Action } from "@lanes/engine";
import { help as helpAttrs, type HelpKey } from "../helplines.js";
import { feeShutFor } from "./feeshut.js";

/**
 * Small field behaviours the page shares (the 2026-11-24 player round): a name box whose suggestion is a placeholder, so
 * the first key starts the name instead of adding to the suggestion, and which counts its characters instead of dropping
 * the ones past the limit; a figure box that selects what it holds on focus, so typing replaces it; and a list that holds
 * its rows still while the pointer or the focus is in it.
 */

/** The longest company or brokerage name (game.ts formCompany cuts there too). */
export const NAME_MAX = 32;

/**
 * The name a name box gives: what's typed, trimmed, else the suggestion; over the limit it's refused, never cut. The count
 * is of what the box holds, spaces and all, so the count and the box agree (QA's players-a pass: four spaces read "0/32");
 * `blank` is a box holding only spaces, which is an empty name.
 */
export function nameOf(typed: string, suggestion: string, max = NAME_MAX): { name: string; over: boolean; length: number; blank: boolean } {
  const t = typed.trim();
  return { name: t || suggestion, over: typed.length > max, length: typed.length, blank: typed.length > 0 && t === "" };
}

/**
 * A name box: empty, with the suggestion as its placeholder (nothing typed, the suggestion is the name), and its count of
 * characters under it, red past the limit. No maxLength: a key past the limit is kept and the count says so, where the
 * browser's limit dropped keys without a word.
 */
export function NameField(p: { id: string; typed: string; suggestion: string; max?: number; help?: HelpKey; onTyped: (text: string) => void }): JSX.Element {
  const max = p.max ?? NAME_MAX;
  const { over, length, blank } = nameOf(p.typed, p.suggestion, max);
  return (
    <>
      <input
        key={p.id}
        type="text"
        id={p.id}
        placeholder={p.suggestion}
        value={p.typed}
        autoComplete="off"
        aria-invalid={over}
        aria-describedby={`${p.id}-count`}
        {...helpAttrs(p.help ?? "field.name")}
        onInput={(e) => p.onTyped((e.currentTarget as HTMLInputElement).value)}
      />
      <span id={`${p.id}-count`} class={over ? "bad small namecount" : "muted small namecount"}>{`${length}/${max}`}</span>
      {blank ? <p class="muted small namespaces">{PENDING.nameSpacesOnly}</p> : null}
    </>
  );
}

/**
 * A switch (a checkbox with role="switch"): named by its own few words (aria-label), never by the box's value ("on") or a
 * paragraph; a longer text beside it is its description (aria-describedby); its state is aria-checked. QA's players-bc
 * pass: both dispatcher switches read "on" though each was labelled by an id.
 */
export function Switch(p: { on: boolean; name: string; describedBy?: string; help?: HelpKey; helpArg?: string; onFlip: (on: boolean) => void; act?: Action["type"] }): JSX.Element {
  // Its help line: the screen's own, else the plain word on any switch (helplines.ts). `act`: the order its flip gives;
  // while the fees refuse it the switch stays where it is, shut with their words, which a press says (ui/feeshut.ts, helptip.ts).
  const shut = p.act ? feeShutFor(p.act) : null;
  if (shut)
    return <input type="checkbox" role="switch" checked={p.on} aria-checked={p.on} aria-label={p.name} aria-describedby={p.describedBy} aria-disabled="true" data-help-say="" {...helpAttrs(p.help ?? "field.switch", { arg: p.helpArg, shut })} onClick={(e) => e.preventDefault()} />;
  return <input type="checkbox" role="switch" checked={p.on} aria-checked={p.on} aria-label={p.name} aria-describedby={p.describedBy} {...helpAttrs(p.help ?? "field.switch", { arg: p.helpArg })} onChange={(e) => p.onFlip((e.currentTarget as HTMLInputElement).checked)} />;
}

/**
 * Whether a key pressed with focus on `target` belongs to that field or control rather than to the game's keys (main.tsx:
 * Space and 1–4 for the clock, F, + - 0, ?, Esc). Any key, in a text or number box, a select, a text area or editable
 * text. Space (and Enter) on a button, link, switch, checkbox or a fold's summary too, since they press it themselves,
 * unless the control was `leftByClick`: in the game a button left focused by a click or a tap leaves Space to the clock
 * (main.tsx keeps count of how focus last moved; the browser's own :focus-visible turns true on any key press).
 * QA's players-bc pass: Space presses meant for the name box reached the clock.
 */
export function keyOwnedByField(target: EventTarget | null, key: string, leftByClick = false): boolean {
  const el = target as (Element & { isContentEditable?: boolean }) | null;
  if (!el || typeof el.closest !== "function") return false;
  if (el.closest("input,select,textarea,[contenteditable]:not([contenteditable=false])") || el.isContentEditable) return true;
  if (leftByClick || (key !== " " && key !== "Enter")) return false;
  return el.closest("button,a[href],summary,[role=button],[role=switch],[role=checkbox],[role=tab],[role=menuitem]") !== null;
}

/** Inputs focused by this press: their mouseup is the one that would undo the selection. */
const focusedByPress = new WeakSet<EventTarget>();

/**
 * Select-on-focus for a figure box: focused by a tap, a click or the keyboard, the box selects what it holds, so the first
 * key replaces it (the player's "5.5.3030": typing added to the figure). The mouseup of the press that focused it would
 * put the caret back, so that one mouseup is held.
 */
export const selectOnFocus = {
  onFocus: (e: FocusEvent): void => {
    const el = e.currentTarget as HTMLInputElement | null;
    if (!el) return;
    el.select();
    focusedByPress.add(el);
  },
  onMouseUp: (e: MouseEvent): void => {
    if (e.currentTarget && focusedByPress.delete(e.currentTarget)) e.preventDefault();
  },
  onBlur: (e: FocusEvent): void => {
    if (e.currentTarget) focusedByPress.delete(e.currentTarget);
  },
};

/** The rows a held list shows: the ones held while the pointer or the focus is in it, else the fresh ones. */
export const heldRows = (held: readonly number[] | null, fresh: readonly number[]): readonly number[] => held ?? fresh;

/** A held list's state: where the pointer and the focus are, the rows it holds, and what it last drew. */
export interface Hold {
  pointer: boolean;
  focus: boolean;
  held: readonly number[] | null;
  last: readonly number[];
  /** What the list last drew, whole: shown again, as it was, while the list is held. */
  drawn: { v: unknown } | null;
}
export const freshHold = (): Hold => ({ pointer: false, focus: false, held: null, last: [], drawn: null });

/**
 * What a held list draws: while held, exactly what it drew when the hold began (QA's players-a pass, row 4: the held rows
 * kept their order, but their words kept updating, "Clean record" became "Clean record · 1 d out · fatigue 0%", and the row
 * under the pointer moved 23 px); otherwise it draws afresh. Nothing in a held list changes words or height.
 */
export function heldView<T>(st: Hold, draw: () => T): T {
  if (st.held !== null && st.drawn) return st.drawn.v as T;
  const v = draw();
  st.drawn = { v };
  return v;
}

/**
 * A list whose rows hold still under the pointer (the hire tables: rows moved under the pointer as the pool changed). While
 * the pointer is over the list, or a field in it has the focus (a finger's tap focuses the select or the Hire button), the
 * rows, their order and their words stay as they were when it came in (`view`); they catch up when both leave. A row whose
 * person has gone stays in place, and Hire on it gets the engine's own refusal.
 */
export function useHeldRows(): { rows: (fresh: readonly number[]) => readonly number[]; view: <T>(draw: () => T) => T; on: Record<string, (e: Event) => void> } {
  const st = useRef<Hold>(freshHold());
  const [, redraw] = useState(0);
  const hold = () => {
    if (st.current.held === null) st.current.held = st.current.last;
  };
  const release = () => {
    if (st.current.pointer || st.current.focus || st.current.held === null) return;
    st.current.held = null;
    redraw((n) => n + 1);
  };
  return {
    rows: (fresh) => {
      const shown = heldRows(st.current.held, fresh);
      st.current.last = shown;
      return shown;
    },
    view: (draw) => heldView(st.current, draw),
    on: {
      onPointerEnter: () => {
        st.current.pointer = true;
        hold();
      },
      onPointerLeave: () => {
        st.current.pointer = false;
        release();
      },
      onFocusIn: () => {
        st.current.focus = true;
        hold();
      },
      onFocusOut: (e: Event) => {
        const next = (e as FocusEvent).relatedTarget as Node | null;
        if (next && (e.currentTarget as Node | null)?.contains(next)) return;
        st.current.focus = false;
        release();
      },
    },
  };
}

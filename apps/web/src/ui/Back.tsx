import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { cls } from "../format.js";
import { help } from "../helplines.js";
import { PixelMark } from "./PixelMark.js";

/**
 * The way back, one piece for every screen: Back for a screen the player went into, Close for a sheet or an overlay over
 * a screen. It stands at the screen's top left on the shared small plate (44 px tall on a phone), Esc does what it does,
 * and once it has gone back, focus returns to the control that opened the screen.
 *
 * Esc: each Back on screen is on a stack while it is mounted; Esc (main.tsx, after the menus, the city and the sheets that
 * close themselves) runs the newest Close, else the newest Back (escBack).
 */
export type BackKind = "back" | "close";

/** What a Back was opened by: the element, and what finds its like again once the screen it stood on is drawn anew. */
type Opener = { el: HTMLElement; key: string | null; arg: string | null; text: string };
type Entry = { kind: BackKind; run: () => void; opener: Opener | null; tag?: string };

const stack: Entry[] = [];
/** The last control pressed (a click, a tap, Enter or Space): what a screen that opens now was opened by. */
let lastPressed: Opener | null = null;

const PRESSABLE = "button,[role=button],a[href],summary,input,select";

function openerOf(el: HTMLElement): Opener {
  return { el, key: el.getAttribute("data-help"), arg: el.getAttribute("data-help-arg"), text: (el.textContent ?? "").trim() };
}

let listening = false;
/** Starts noting what each press was, once a page (main.tsx). */
export function installBack(): void {
  listen();
}
function listen(): void {
  if (listening || typeof document === "undefined") return;
  listening = true;
  document.addEventListener(
    "click",
    (ev) => {
      const el = (ev.target as Element | null)?.closest?.<HTMLElement>(PRESSABLE);
      if (el && !el.closest(".backbtn")) lastPressed = openerOf(el);
    },
    true,
  );
}

/** Whether an element can take focus now: on the page, shown, not shut. */
function focusable(el: HTMLElement): boolean {
  if (!el.isConnected || (el as HTMLButtonElement).disabled || el.getClientRects().length === 0) return false;
  // Inside a shut menu only its own button can take focus (a browser may still give the rest a box).
  const menu = el.closest("details");
  return !menu || menu.open || el === menu.querySelector(":scope > summary");
}

/**
 * Focus back on what opened the screen: the element itself if it still stands, else the control drawn in its place (the
 * same help key and word, else the same words); inside a shut menu, the menu's own button. Only when focus has nowhere
 * else to be (the closed screen took it), so it never pulls focus from where the player put it.
 */
export function returnFocus(o: Opener | null): void {
  if (!o || typeof document === "undefined") return;
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && now.isConnected && !now.closest(".backbtn")) return;
  const tries: (HTMLElement | null | undefined)[] = [o.el];
  if (o.key) {
    const same = [...document.querySelectorAll<HTMLElement>(`[data-help="${o.key}"]`)].filter((e) => (e.getAttribute("data-help-arg") ?? null) === o.arg);
    tries.push(same.find((e) => (e.textContent ?? "").trim() === o.text), ...same);
  }
  if (o.text) tries.push(...[...document.querySelectorAll<HTMLElement>(PRESSABLE)].filter((e) => (e.textContent ?? "").trim() === o.text));
  tries.push(o.el.closest("details")?.querySelector<HTMLElement>(":scope > summary"));
  for (const to of tries) {
    if (!to || !focusable(to)) continue;
    to.focus({ preventScroll: true });
    if (document.activeElement === to) return;
  }
}

/** Esc's way back: the newest Close on screen, else the newest Back. True when it went back. */
export function escBack(): boolean {
  const e = [...stack].reverse().find((x) => x.kind === "close") ?? stack.at(-1);
  if (!e) return false;
  e.run();
  return true;
}

/** The tag of the newest way back on screen (a screen's note from Julia is tagged "note"; HelpDoor.tsx), or null. */
export const topTag = (): string | null => stack.at(-1)?.tag ?? null;

/** Runs the newest way back on screen, whatever its kind. True when there was one. */
export function escTop(): boolean {
  const e = stack.at(-1);
  if (!e) return false;
  e.run();
  return true;
}

/** How many ways back stand on screen (the guard test reads it). */
export const backsOnScreen = (): number => stack.length;

/**
 * A Back or a Close: `to` names the screen Back goes to (its help line, "Go back to More."); `onBack` goes there. The
 * accessible name says where. `word`: the button's own word in place of Back or Close (a lesson's Leave).
 */
export function BackButton({ kind = "back", to, onBack, class: extra, tag, word: own }: { kind?: BackKind; to?: string; onBack: () => void; class?: string; tag?: string; word?: string }): JSX.Element {
  const run = useRef(onBack);
  run.current = onBack;
  const entry = useRef<Entry | null>(null);
  useEffect(() => {
    listen();
    const e: Entry = {
      kind,
      tag,
      opener: lastPressed,
      run: () => {
        const opener = e.opener;
        run.current();
        // Focus finds its control once the screen under has been drawn.
        setTimeout(() => returnFocus(opener), 60);
      },
    };
    entry.current = e;
    stack.push(e);
    return () => {
      const i = stack.indexOf(e);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [kind]);
  const word = own ?? (kind === "back" ? "Back" : "Close");
  return (
    <button
      type="button"
      class={cls("btn sm backbtn", `back-${kind}`, extra)}
      aria-label={kind === "back" && to ? `Back to ${to}` : word}
      {...help(kind === "back" ? "back.back" : "back.close", { arg: to })}
      onClick={() => entry.current?.run()}
    >
      <PixelMark name={kind === "back" ? "back" : "close"} />
      <span>{word}</span>
    </button>
  );
}

/** The row a Back stands in, at the top left of its screen. */
export function BackRow({ kind = "back", to, onBack }: { kind?: BackKind; to?: string; onBack: () => void }): JSX.Element {
  return (
    <div class="backrow">
      <BackButton kind={kind} to={to} onBack={onBack} />
    </div>
  );
}

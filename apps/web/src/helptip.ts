import { helpLine } from "./helplines.js";

/**
 * The help bubble: the line a control names with `data-help` (helplines.ts), shown beside it
 *   - on a mouse, once the pointer has rested on the control for HOVER_MS;
 *   - on a keyboard, at focus (a focus the keyboard brought, :focus-visible);
 *   - on touch, at a press held for PRESS_MS: that press then does not press the control. A tap is never delayed.
 *   - at a press of a shut control marked data-help-say (bits.tsx Btn `say`): why it is shut, for SAY_MS.
 * One bubble at a time, above the control when there is room, else below (beside it on touch, never under the finger),
 * always wholly on screen. While it shows, the control's aria-describedby names it. It goes on leave, blur, release,
 * scroll and Esc. Its fade keys on <html data-motion> (page.html .helptip).
 */
export const HOVER_MS = 400;
export const PRESS_MS = 500;
export const SAY_MS = 6000;
/** How far a resting pointer may drift, and a held finger may move, in CSS px, before it counts as moving. */
const DRIFT_PX = 6;
const SLOP_PX = 10;
/** The gap between the bubble and its control, and the bubble and the screen's edge. */
const GAP = 8;
const EDGE = 8;
const ID = "helptip";

type Mode = "hover" | "focus" | "touch" | "say";

let tip: HTMLDivElement | null = null;
let shownFor: HTMLElement | null = null;
let shownMode: Mode | null = null;
let priorDescribed: string | null = null;
let timer = 0;
let watch = 0;
let saying = 0;
/** The control a resting pointer or a held finger is on, and where the wait started. */
let pending: { el: HTMLElement; x: number; y: number; mode: "hover" | "touch" } | null = null;
/** A long press showed help: the click its release makes is swallowed (it comes at once after the release). */
let heldForHelp = false;
let swallowUntil = 0;
const SWALLOW_MS = 700;

/** The control under an event: its target's nearest [data-help], or (for a shut control, which some browsers send no pointer events to) the one under the point. */
function controlAt(target: EventTarget | null, x?: number, y?: number): HTMLElement | null {
  const t = target as Element | null;
  const hit = t && typeof t.closest === "function" ? t.closest<HTMLElement>("[data-help]") : null;
  if (hit) return hit;
  if (x === undefined || y === undefined || typeof document.elementFromPoint !== "function") return null;
  return document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-help]") ?? null;
}

/** The words for a control: why it is shut while it is, else its line. */
export function helpTextOf(el: Element): string | null {
  const shut = el.getAttribute("data-help-shut");
  const off = (el as HTMLButtonElement).disabled === true || el.getAttribute("aria-disabled") === "true";
  if (shut && off) return shut;
  return helpLine(el.getAttribute("data-help") ?? "", el.getAttribute("data-help-arg") ?? "");
}

/** Whether a press on a control says why it is shut: it is shut with a reason, and marked to say it. */
export function saysWhy(el: Element): boolean {
  return el.getAttribute("data-help-say") !== null && el.getAttribute("aria-disabled") === "true" && !!el.getAttribute("data-help-shut");
}

function bubble(): HTMLDivElement {
  if (tip && tip.isConnected) return tip;
  tip = document.createElement("div");
  tip.id = ID;
  tip.className = "helptip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  return tip;
}

/**
 * Where the bubble stands, given the control's box, the bubble's size and the screen's: above when it fits, else below;
 * on touch, when it doesn't fit above, beside the control on the side with more room (the finger is on the control and
 * the hand below it). Always wholly inside the screen.
 */
export function placeTip(r: { left: number; top: number; right: number; bottom: number }, w: number, h: number, vw: number, vh: number, touch: boolean): { left: number; top: number; side: "above" | "below" | "beside" } {
  const clampX = (x: number) => Math.max(EDGE, Math.min(vw - w - EDGE, x));
  const clampY = (y: number) => Math.max(EDGE, Math.min(vh - h - EDGE, y));
  const midX = (r.left + r.right) / 2;
  if (r.top - GAP - h >= EDGE) return { left: clampX(midX - w / 2), top: r.top - GAP - h, side: "above" };
  if (touch) {
    const leftRoom = r.left - GAP - EDGE;
    const rightRoom = vw - r.right - GAP - EDGE;
    if (Math.max(leftRoom, rightRoom) >= Math.min(w, 120)) {
      const x = rightRoom >= leftRoom ? r.right + GAP : r.left - GAP - w;
      return { left: clampX(x), top: clampY((r.top + r.bottom) / 2 - h / 2), side: "beside" };
    }
  }
  return { left: clampX(midX - w / 2), top: clampY(r.bottom + GAP), side: "below" };
}

function show(el: HTMLElement, mode: Mode): void {
  const text = helpTextOf(el);
  if (!text) return;
  if (shownFor && shownFor !== el) hide();
  const b = bubble();
  b.textContent = text;
  b.classList.remove("on");
  b.style.left = "0px";
  b.style.top = "0px";
  b.style.visibility = "hidden";
  b.hidden = false;
  const r = el.getBoundingClientRect();
  const at = placeTip(r, b.offsetWidth, b.offsetHeight, window.innerWidth, window.innerHeight, mode === "touch");
  b.style.left = `${Math.round(at.left)}px`;
  b.style.top = `${Math.round(at.top)}px`;
  b.dataset.side = at.side;
  b.style.visibility = "";
  void b.offsetWidth;
  b.classList.add("on");
  if (shownFor !== el) {
    priorDescribed = el.getAttribute("aria-describedby");
    el.setAttribute("aria-describedby", priorDescribed ? `${priorDescribed} ${ID}` : ID);
  }
  shownFor = el;
  shownMode = mode;
  // A control taken off the screen while its bubble shows takes the bubble with it.
  clearInterval(watch);
  watch = window.setInterval(() => {
    if (!shownFor || !shownFor.isConnected) hide();
  }, 250);
}

/** Takes the bubble away, and the wait for one. */
export function hideHelp(): void {
  clearTimeout(timer);
  pending = null;
  hide();
}

function hide(): void {
  clearInterval(watch);
  clearTimeout(saying);
  if (shownFor) {
    if (priorDescribed) shownFor.setAttribute("aria-describedby", priorDescribed);
    else shownFor.removeAttribute("aria-describedby");
  }
  shownFor = null;
  shownMode = null;
  priorDescribed = null;
  if (tip) {
    tip.classList.remove("on");
    tip.hidden = true;
  }
}

function wait(el: HTMLElement, x: number, y: number, mode: "hover" | "touch"): void {
  clearTimeout(timer);
  pending = { el, x, y, mode };
  timer = window.setTimeout(
    () => {
      const p = pending;
      pending = null;
      if (!p || !p.el.isConnected) return;
      show(p.el, p.mode);
      if (p.mode === "touch") heldForHelp = true;
    },
    mode === "hover" ? HOVER_MS : PRESS_MS,
  );
}

let installed = false;

/** Starts the bubble's listeners, once a page. */
export function installHelpTips(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  const opts = { capture: true, passive: true } as const;
  document.addEventListener(
    "pointermove",
    (ev) => {
      if (ev.pointerType === "touch") {
        const p = pending;
        if (p && p.mode === "touch" && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > SLOP_PX) hideHelp();
        return;
      }
      const el = controlAt(ev.target, ev.clientX, ev.clientY);
      if (!el) {
        if (pending?.mode === "hover") hideHelp();
        if (shownMode === "hover") hide();
        return;
      }
      if (shownFor === el) return;
      if (shownMode === "hover") hide();
      const p = pending;
      if (p && p.el === el && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) <= DRIFT_PX) return;
      wait(el, ev.clientX, ev.clientY, "hover");
    },
    opts,
  );
  document.addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.pointerType !== "touch") {
        // A press of the mouse is the player acting, not reading: the bubble and its wait go.
        hideHelp();
        return;
      }
      hideHelp();
      heldForHelp = false;
      if (ev.isPrimary === false) return;
      const el = controlAt(ev.target, ev.clientX, ev.clientY);
      if (el) wait(el, ev.clientX, ev.clientY, "touch");
    },
    opts,
  );
  const release = (ev: PointerEvent) => {
    if (ev.pointerType !== "touch") return;
    clearTimeout(timer);
    pending = null;
    if (heldForHelp) swallowUntil = Date.now() + SWALLOW_MS;
    heldForHelp = false;
    if (shownMode === "touch") hide();
  };
  document.addEventListener("pointerup", release, opts);
  document.addEventListener("pointercancel", release, opts);
  document.addEventListener("pointerleave", () => shownMode === "hover" && hideHelp(), opts);
  // The click a long press's release makes, and the menu a held finger opens, are the bubble's, not the control's.
  document.addEventListener(
    "click",
    (ev) => {
      if (Date.now() < swallowUntil) {
        swallowUntil = 0;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        return;
      }
      const el = (ev.target as Element | null)?.closest?.<HTMLElement>("[data-help]") ?? null;
      if (el && saysWhy(el)) {
        show(el, "say");
        clearTimeout(saying);
        saying = window.setTimeout(hide, SAY_MS);
        return;
      }
      if (shownMode === "hover") hide();
    },
    true,
  );
  document.addEventListener(
    "contextmenu",
    (ev) => {
      if (pending?.mode === "touch" || shownMode === "touch") ev.preventDefault();
    },
    true,
  );
  document.addEventListener(
    "focusin",
    (ev) => {
      const el = (ev.target as Element | null)?.closest?.<HTMLElement>("[data-help]");
      if (!el || el !== ev.target) return;
      let keyboard = false;
      try {
        keyboard = el.matches(":focus-visible");
      } catch {
        keyboard = false;
      }
      if (keyboard) show(el, "focus");
    },
    true,
  );
  document.addEventListener("focusout", () => shownMode === "focus" && hide(), true);
  addEventListener("scroll", () => (shownFor || pending) && hideHelp(), opts);
  addEventListener("resize", () => hideHelp());
  // Esc takes the bubble away. Over a hover it is the bubble's alone; at a keyboard's focus it also goes on to close
  // the screen, as it would with no bubble.
  addEventListener(
    "keydown",
    (ev) => {
      if (ev.key !== "Escape" || !shownFor) return;
      const mode = shownMode;
      hideHelp();
      if (mode !== "focus") {
        ev.preventDefault();
        ev.stopImmediatePropagation();
      }
    },
    true,
  );
}

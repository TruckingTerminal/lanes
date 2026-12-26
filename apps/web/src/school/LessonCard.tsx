import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { cls } from "../format.js";
import { isPhone, S, useData } from "../state.js";
import { BackButton } from "../ui/Back.js";
import { Btn } from "../ui/bits.js";
import { feeSheetOpen } from "../ui/FeeNotice.js";
import { Julia } from "../ui/Walkthrough.js";
import { openWiki, wikiHas } from "../wikilink.js";
import { argOf, keyOf, type Ctx, type Step, type Target } from "./kit.js";
import { Picture, wordsOf } from "./Picture.js";
import { ctxNow, leaveLesson, nextOpen, nextStep, pickAnswer, prevStep, running, setAbsent, setShowMe, showingMe, startAsked, stepMet, unfoldStep, type Running } from "./run.js";
import { SCHOOL } from "./words.js";

/**
 * A lesson under way: Julia's card standing over the game, and on a show or do step a spotlight on the real control. The
 * spotlight dims the rest of the screen but takes no press, so everything under it still scrolls and works; the card is
 * the only thing the layer can be pressed on. A control not on screen gets no spotlight: the step says what it would show
 * and why it isn't there instead. Leave (the card's way back at its top left, and Esc) goes back where the player was.
 */

/** The control a step points at now: a show step's, or a do step's, or its "Just show me" target. */
export function targetOf(st: Step, showMe: boolean): Target | null {
  if (st.kind === "show") return st.target;
  if (st.kind === "do") return showMe ? st.showMe.target : (st.target ?? null);
  return null;
}
const keysOf = (t: Target): readonly string[] => (typeof t === "string" ? [t] : t);

/** The first control on screen that carries one of the keys (a `key@word` entry: the one whose word matches), outside the card. */
function findTarget(t: Target): HTMLElement | null {
  for (const k of keysOf(t)) {
    const key = keyOf(k);
    const arg = argOf(k);
    for (const el of document.querySelectorAll<HTMLElement>(`[data-help="${key}"]`)) {
      if (el.closest(".lessoncard")) continue;
      if (arg !== null && el.getAttribute("data-help-arg") !== arg) continue;
      if (el.getClientRects().length) return el;
    }
  }
  return null;
}

type Box = { left: number; top: number; width: number; height: number };
/** How long a step looks for its control after it opens before it says the control isn't there. */
const LOOK_MS = 700;
/** How long a step keeps opening its opener's folds as the screen draws (a fold drawn late, under a fold just opened). */
const UNFOLD_MS = 1500;
/** How long a step keeps its control clear while the screen settles (a fold opening, a sheet growing), unless the player scrolls. */
const SETTLE_MS = 2500;
/** How often the layer looks again without frames (a background pane, a phone under load, draws none). */
const LOOK_EVERY_MS = 100;
const PAD = 6;

/** A sheet over the screen (a Confirm card, an explanation, the dispatcher's switch-on sheet, the fee sheet), where one is open. */
const sheetOver = (): HTMLElement | null => document.querySelector<HTMLElement>(".explainsheet, .feesheet");

/**
 * The band of the screen where a ringed control reads clear: under the bar pinned at the top, and clear of the lesson
 * card where the card stands over the control's column (below it with the card at the foot, under it with the card at the
 * top). Read from the page as drawn: no frame is waited for.
 */
function clearBand(el: HTMLElement): { top: number; bottom: number } {
  const vh = window.innerHeight;
  let top = 0;
  let bottom = vh;
  const bar = document.querySelector(".topbar")?.getBoundingClientRect();
  if (bar && bar.height && bar.bottom > 0 && bar.bottom < vh / 2) top = bar.bottom;
  const nav = document.querySelector(".phone > nav, nav.tabs")?.getBoundingClientRect();
  if (nav && nav.height && nav.top > vh / 2) bottom = Math.min(bottom, nav.top);
  const r = el.getBoundingClientRect();
  const card = document.querySelector(".lessoncard")?.getBoundingClientRect();
  if (card && card.width && card.right > r.left && card.left < r.right) {
    if (card.top + card.height / 2 > vh / 2) bottom = Math.min(bottom, card.top);
    else top = Math.max(top, card.bottom);
  }
  return { top: top + PAD * 2, bottom: bottom - PAD * 2 };
}

/** How far a box must scroll so [a, b] reads inside [lo, hi]: nothing if it does already; centred where it fits, else its top at lo. */
function shift(a: number, b: number, lo: number, hi: number): number {
  if (hi - lo <= 4) return 0;
  if (a >= lo && b <= hi) return 0;
  if (b - a > hi - lo) return a - lo;
  return (a + b) / 2 - (lo + hi) / 2;
}
/** Whether a box scrolls on its own along an axis. */
function scrollsY(p: HTMLElement): boolean {
  return p.scrollHeight > p.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(p).overflowY);
}
function scrollsX(p: HTMLElement): boolean {
  return p.scrollWidth > p.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(p).overflowX);
}
/** Scrolls a box at once, whatever its own scroll behaviour (a smooth scroll needs frames to finish). */
function scrollBy(p: Element, dy: number, dx = 0): void {
  if (!dy && !dx) return;
  p.scrollTo({ top: p.scrollTop + dy, left: p.scrollLeft + dx, behavior: "instant" as ScrollBehavior });
}

/**
 * Brings a control into the clear band inside every box that scrolls it, the innermost first (a sheet's body, the panel,
 * then the page), twice over so a box moved by an outer one is set again; then, where a block pinned in its box (a sticky
 * head or foot) still covers it, moves it out from under. Every scroll is instant, so nothing waits for a frame.
 */
export function reveal(el: HTMLElement): void {
  const band = clearBand(el);
  let inner: HTMLElement | null = null;
  for (let pass = 0; pass < 2; pass++) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const y = scrollsY(p);
      const x = scrollsX(p);
      if (!y && !x) continue;
      const r = el.getBoundingClientRect();
      const pr = p.getBoundingClientRect();
      let dy = 0;
      let dx = 0;
      if (y) {
        inner ??= p;
        const lo = Math.max(pr.top + p.clientTop, band.top);
        const hi = Math.min(pr.top + p.clientTop + p.clientHeight, band.bottom);
        dy = shift(r.top, r.bottom, lo, hi);
      }
      if (x) {
        const lo = pr.left + p.clientLeft + PAD;
        const hi = pr.left + p.clientLeft + p.clientWidth - PAD;
        dx = r.left < lo ? r.left - lo : r.right > hi ? Math.min(r.right - hi, r.left - lo) : 0;
      }
      scrollBy(p, dy, dx);
    }
    const page = document.scrollingElement;
    if (page) {
      const r = el.getBoundingClientRect();
      scrollBy(page, shift(r.top, r.bottom, band.top, band.bottom));
    }
  }
  // A block pinned in the control's own box drawn over it: move the control out from under, away from the block.
  const box = inner;
  if (!box) return;
  for (let i = 0; i < 3; i++) {
    const r = el.getBoundingClientRect();
    const cx = r.left + Math.min(r.width / 2, 24);
    const cy = r.top + Math.min(r.height / 2, 12);
    if (cy < 0 || cy > window.innerHeight) return;
    const hit = document.elementFromPoint(cx, cy);
    if (!hit || el.contains(hit) || hit.contains(el) || hit.closest(".lessoncard")) return;
    const h = hit.getBoundingClientRect();
    const dy = h.top + h.height / 2 < cy ? -(h.bottom - r.top + PAD) : r.bottom - h.top + PAD;
    const before = box.scrollTop;
    scrollBy(box, dy);
    if (box.scrollTop === before) return;
  }
}

/**
 * The part of a control the boxes that scroll it show: a box cuts off what is scrolled past its edge, so a control can
 * stand inside the screen and still be out of sight. `cut` says a box hides some of it; a control none of whose height
 * shows has top at or under bottom.
 */
function shown(el: HTMLElement): { top: number; bottom: number; cut: boolean } {
  const r = el.getBoundingClientRect();
  let top = r.top;
  let bottom = r.bottom;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (!scrollsY(p)) continue;
    const lo = p.getBoundingClientRect().top + p.clientTop;
    top = Math.max(top, lo);
    bottom = Math.min(bottom, lo + p.clientHeight);
  }
  return { top, bottom, cut: top > r.top + 1 || bottom < r.bottom - 1 };
}

/** Whether the control reads in the clear band now, with all of it showing in every box that scrolls it. */
function clear(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  const band = clearBand(el);
  return r.top >= band.top - 1 && r.bottom <= band.bottom + 1 && !shown(el).cut;
}

/** The lesson layer (ui/Shell.tsx): nothing while no lesson is under way; starts a lesson the address named. */
export function LessonLayer(): JSX.Element | null {
  useData();
  startAsked();
  const r = running();
  const st = r ? r.lesson.steps[r.step]! : null;
  const showMe = !!r && showingMe(r, r.step);
  const target = st ? targetOf(st, showMe) : null;
  const [spot, setSpot] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  // A two-tap row the player opened (Book it, and its question): kept clear of the card with the control.
  const [row, setRow] = useState<Box | null>(null);
  const last = useRef<string>("");
  const stepKey = r ? `${r.lesson.id}:${r.step}:${showMe}:${r.opened}` : "";
  useEffect(() => {
    setSpot(null);
    setMissing(false);
    setRow(null);
    last.current = "";
    if (!r || !target) return;
    const step = r.step;
    const doing = st?.kind === "do" && !showMe;
    // An opener that couldn't open its screen: the control can't be there; say so at once.
    if (r.opened === false) {
      setMissing(true);
      if (doing) setAbsent(r, step, true);
      return;
    }
    // The folds its opener names (kit.ts go.fold, go.desk...): opened as they are drawn; Leave shuts them (run.ts restore).
    const folds = st && (st.kind === "show" || st.kind === "do") ? st.open?.unfold : undefined;
    let raf = 0;
    let gone = false;
    // The player moved the page themselves: from then on the layer follows the control and never scrolls.
    let theirs = false;
    const t0 = performance.now();
    let rowEl: HTMLElement | null = null;
    let rowKey = "";
    const tick = () => {
      // A Leave or another step between looks: this step's look is over, and opens nothing more.
      if (gone || running() !== r || r.step !== step) return;
      const now = performance.now();
      // The two-tap row a press opens (ui/SitsUI.tsx ConfirmRow: its question and both buttons), brought clear of the card
      // as it opens, and the card kept off it while it stands.
      const open = [...document.querySelectorAll<HTMLElement>(".sitconfirm")].find((e) => !e.closest(".lessoncard") && e.getClientRects().length) ?? null;
      if (open !== rowEl) {
        rowEl = open;
        if (open) reveal(open);
      }
      const rb = open?.getBoundingClientRect();
      const rk = rb ? `${Math.round(rb.left)},${Math.round(rb.top)},${Math.round(rb.width)},${Math.round(rb.height)}` : "";
      if (rk !== rowKey) {
        rowKey = rk;
        setRow(rb ? { left: rb.left - PAD, top: rb.top - PAD, width: rb.width + PAD * 2, height: rb.height + PAD * 2 } : null);
      }
      if (folds?.length && now - t0 < UNFOLD_MS) unfoldStep(r, step, folds, document.querySelectorAll<HTMLElement>("summary[data-help]"));
      const el = findTarget(target);
      if (el) {
        if (!theirs && now - t0 < SETTLE_MS && !clear(el)) reveal(el);
        const b = el.getBoundingClientRect();
        // The ring stands on what shows of the control: where a box has scrolled part of it out of sight the ring keeps to
        // the rest, and with none of it showing there is no ring (the control is on the page, so nothing says it isn't).
        const part = shown(el);
        const none = part.cut && part.bottom - part.top < 4;
        const box = { left: b.left - PAD, top: part.top - PAD, width: b.width + PAD * 2, height: part.bottom - part.top + PAD * 2 };
        const k = none ? "unseen" : `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)},${Math.round(box.height)}`;
        if (k !== last.current) {
          last.current = k;
          setSpot(none ? null : box);
          setMissing(false);
          if (doing) setAbsent(r, step, false);
        }
      } else if (last.current !== "none") {
        if (last.current || now - t0 > LOOK_MS) {
          last.current = "none";
          setSpot(null);
          setMissing(true);
          if (doing) setAbsent(r, step, true);
        }
      }
    };
    const loop = () => {
      tick();
      raf = requestAnimationFrame(loop);
    };
    // Looks: each frame where frames are drawn, on a timer where they aren't, as the page changes, and as anything scrolls.
    const timer = setInterval(tick, LOOK_EVERY_MS);
    const watch = typeof MutationObserver === "function" ? new MutationObserver(tick) : null;
    watch?.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["open", "class"] });
    const mine = (ev: Event) => {
      const t = ev.target as Element | null;
      if (!t || typeof t.closest !== "function" || !t.closest(".lessoncard")) theirs = true;
    };
    const keys = (ev: KeyboardEvent) => {
      if (/^(Arrow|Page|Home|End| )/.test(ev.key)) mine(ev);
    };
    window.addEventListener("wheel", mine, { passive: true, capture: true });
    window.addEventListener("touchmove", mine, { passive: true, capture: true });
    window.addEventListener("keydown", keys, true);
    document.addEventListener("scroll", tick, { passive: true, capture: true });
    document.addEventListener("transitionend", tick, true);
    loop();
    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      clearInterval(timer);
      watch?.disconnect();
      window.removeEventListener("wheel", mine, { capture: true });
      window.removeEventListener("touchmove", mine, { capture: true });
      window.removeEventListener("keydown", keys, true);
      document.removeEventListener("scroll", tick, { capture: true });
      document.removeEventListener("transitionend", tick, true);
    };
  }, [stepKey]);
  if (!r) return null;
  // A confirm card, an explanation, the dispatcher's sheet or the fee sheet opened over the screen stands in the light: no dim over it,
  // and the card stands over it too (its Back, Next and Leave in reach), clear of the sheet where there is room.
  const over = !!S.confirm || !!S.explain || S.limitsSheet !== null || feeSheetOpen() !== null;
  const room = over ? roomOver() : null;
  return (
    <div class={cls("lessonlayer", over && "over")}>
      {spot && !over ? <div class="schoolspot" aria-hidden="true" style={{ left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px` }} /> : null}
      <LessonCard r={r} x={ctxNow()} missing={missing} place={room ? "top" : placeFor(join(spot, row))} room={room?.height ?? null} />
    </div>
  );
}

/** The box round two boxes (either may be missing). */
function join(a: Box | null, b: Box | null): Box | null {
  if (!a || !b) return a ?? b;
  const left = Math.min(a.left, b.left);
  const top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(a.left + a.width, b.left + b.width) - left, height: Math.max(a.top + a.height, b.top + b.height) - top };
}

/** Where the card stands with a sheet over the screen: at the top, as tall as the room above the sheet, where the two meet. */
function roomOver(): { height: number } | null {
  if (typeof window === "undefined") return null;
  const sh = sheetOver()?.getBoundingClientRect();
  if (!sh || !sh.height) return null;
  const card = document.querySelector(".lessoncard")?.getBoundingClientRect();
  // A laptop's sheet at the right, away from the card at the left: the card stays where it is.
  if (card && card.width && !(card.right > sh.left && card.left < sh.right)) return null;
  const top = isPhone() ? 48 : 56;
  return { height: Math.max(140, sh.top - top - 8) };
}

/**
 * Where the card stands: away from the spotlight. On a phone at the foot unless the control reaches where the card would
 * stand there (its height read from the card as drawn), then at the top; on a laptop at the map's left, or its top left
 * when the control stands under it.
 */
function placeFor(spot: Box | null): "top" | "bottom" {
  if (!spot || typeof window === "undefined") return "bottom";
  const vh = window.innerHeight;
  const h = document.querySelector<HTMLElement>(".lessoncard")?.offsetHeight ?? 0;
  if (isPhone()) {
    const foot = vh - 64 - Math.max(h, 120);
    return spot.top + spot.height > foot ? "top" : "bottom";
  }
  // The laptop's card stands at the bottom left, about 420 by 360: over it, the card goes to the top left.
  return spot.left < 440 && spot.top + spot.height > vh - Math.max(h, 200) - 24 ? "top" : "bottom";
}

/**
 * Julia's lesson card: where the lesson stands, her words for the step (or why its control isn't on screen), its picture,
 * a question's answers, a do step's state, and Back, Next and Leave. Drawn from the running lesson; the guard tests draw it
 * for every step of every lesson.
 */
export function LessonCard({ r, x, missing = false, place = "bottom", room = null }: { r: Running; x: Ctx; missing?: boolean; place?: "top" | "bottom"; room?: number | null }): JSX.Element {
  const l = r.lesson;
  const st = l.steps[r.step]!;
  const n = l.steps.length;
  const last = r.step === n - 1;
  const showMe = showingMe(r, r.step);
  const met = st.kind === "do" && stepMet(r, r.step);
  // A do step whose control can't be on screen now: it says why at once, as Just show me would, and Next goes on.
  const absent = st.kind === "do" && !showMe && !met && (!!r.absent || missing);
  const open = nextOpen(r);
  const words = (() => {
    if (st.kind === "say") return wordsOf(st.say, x);
    if (st.kind === "check") return wordsOf(st.ask, x);
    if (st.kind === "show") return wordsOf(missing ? st.notHere : st.say, x);
    if (showMe) return wordsOf(missing ? st.showMe.notHere : st.showMe.say, x);
    if (absent) return wordsOf(st.showMe.notHere, x);
    return wordsOf(st.say, x);
  })();
  const picked = st.kind === "check" ? r.answers.get(r.step) : undefined;
  // The lesson's article in the wiki, where the wiki has it (wikilink.ts): no button leads to a page that isn't there.
  const wiki = wikiHas(l.wiki);
  return (
    <div class={cls("lessoncard", `at-${place}`, `step-${st.kind}`, room !== null && "oversheet")} style={room !== null ? { maxHeight: `${Math.round(room)}px` } : undefined} role="region" aria-label={SCHOOL.lessonLabel(l.title)}>
      <div class="lessontop">
        <BackButton kind="close" word={SCHOOL.leave} onBack={leaveLesson} />
        <span class="label">{SCHOOL.stepOf(r.step + 1, n)}</span>
        {wiki ? (
          <Btn sm ghost class="lessonwiki" help="school.wiki" onClick={() => void openWiki(l.wiki)}>
            {SCHOOL.wiki}
          </Btn>
        ) : null}
      </div>
      <h3 class="lessoncardtitle">{l.title}</h3>
      <div class="walkbody" key={`${l.id}:${r.step}`}>
        <Julia mood={st.mood ?? (st.kind === "show" || st.kind === "do" ? "point" : "idle")} size={64} />
        <p class="said" aria-live="polite">
          {words}
        </p>
      </div>
      {st.kind === "say" && st.picture ? <Picture pic={st.picture} x={x} /> : null}
      {st.kind === "check" ? (
        <div class="answers" role="group" aria-label={words}>
          {st.answers.map((a, i) => (
            <Btn key={i} sm class={cls("answer", picked === i && (a.right ? "right" : "notright"))} on={picked === i} help="school.answer" onClick={() => pickAnswer(i)}>
              {wordsOf(a.text, x)}
            </Btn>
          ))}
          {picked !== undefined && st.answers[picked] ? <p class={cls("small reply", st.answers[picked]!.right ? "good" : "muted")}>{wordsOf(st.answers[picked]!.reply, x)}</p> : null}
        </div>
      ) : null}
      {st.kind === "do" && !absent ? (
        <div class="dostate">
          {showMe ? <p class="small muted">{SCHOOL.showing}</p> : met ? <p class="small good">{wordsOf(st.doneSay, x)}</p> : <p class="small">{SCHOOL.waiting}</p>}
          {!showMe && !met ? <p class={cls("small", x.live ? "warn" : "muted")}>{x.live ? SCHOOL.live : SCHOOL.test}</p> : null}
        </div>
      ) : null}
      <div class="row lessonsteps">
        <Btn sm disabled={r.step === 0} help="school.prev" shut={r.step === 0 ? SCHOOL.firstShut : null} onClick={prevStep}>
          {SCHOOL.back}
        </Btn>
        {st.kind === "do" && !met && !absent ? (
          showMe ? (
            <Btn sm ghost help="school.doIt" onClick={() => setShowMe(false)}>
              {SCHOOL.doIt}
            </Btn>
          ) : (
            <Btn sm ghost help="school.showMe" onClick={() => setShowMe(true)}>
              {SCHOOL.showMe}
            </Btn>
          )
        ) : null}
        <Btn sm primary={open} disabled={!open} help={last ? "school.finish" : "school.next"} shut={open ? null : SCHOOL.nextShut} onClick={nextStep}>
          {last ? SCHOOL.finish : SCHOOL.nextBtn}
        </Btn>
      </div>
    </div>
  );
}

import { moving } from "../motion.js";
import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { dayOf, type Company, type World } from "@lanes/engine";

/** How long Julia's "your dispatcher bids when you don't" line stands after the first bid by hand, in game days (QA's 0.24.1 replay, item 12). */
const DISPATCHER_LINE_DAYS = 2;
import { SETTLE_MS, settleShown, useSettled } from "../settle.js";
import { GAME_CONFIG } from "../game.js";
import { haulSubject, ordersWait, reloadAhead, skippedSteps, stepDo, stepKey, stepText, walkProgress, walkSteps, type Mood, type WalkStep } from "../walkthrough.js";
import { iuliiaFace, iuliiaMuted, iuliiaNow, setIuliiaMuted } from "../iuliia.js";
import { ASSETS, hasAsset } from "../mapart.js";
import { drawPortrait, type PortraitMood } from "../portrait.js";
import { bumpData, isPhone, myTrucks, S, setOnboard, setSheet, setTab, toast, useData } from "../state.js";
import { limitsShown } from "../limitsui.js";
import { ARRIVAL, CAPTION, DISPATCHER, FIRST_ENTRY, INTEL, NOW, TUTORIAL } from "../copy.js";
import { firstLoadLocked, unlockedBy } from "../tutorial.js";
import { PENDING } from "../copy-pending.js";
import { cls, pct, TRAILER_NAME } from "../format.js";
import { TAB_NAME, type Tab, tabOpen } from "../tabs.js";
import { doorOf } from "../helptopics.js";
import { Btn, Card } from "./bits.js";
import { BackButton, escBack } from "./Back.js";
import { NoteHead } from "./HelpDoor.js";
import { help } from "../helplines.js";
import { financeLine } from "./panels/Finance.js";
import { letDispatcherBid, needs, nextRoundHour, openNeed } from "../logic.js";
import { lessonNow, stripNeed } from "../stripnow.js";
import { Loop } from "./Loop.js";
import { CompanySoFar, milestoneHeld, MilestoneLine, milestoneScope } from "./Milestones.js";
import { Switch } from "./fields.js";
import { stepAnswer, WhatNowAnswer, WhatNowChip } from "./WhatNow.js";
import { ReturnCard } from "./ReturnCard.js";
import { kindInView } from "../companies.js";
import { boardBeats, boardShown } from "../sitsui.js";

let poster: HTMLImageElement | null = null;

/**
 * Julia, drawn live (portrait.ts, Graphics 2026-11-02): one canvas that draws her every animation frame on the page
 * clock, so she blinks and glances on no cycle; the poster (people/iuliia.png, which is her rest frame) until her sheet
 * decodes, so there is no flash between them. 96 px in the sheet, 64 in a caption, 128 on her tab.
 */
export function Julia({ mood, size = 128 }: { mood: Mood | PortraitMood; size?: 64 | 96 | 128 }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext("2d");
    // No context to draw with (a canvas the browser won't paint): she stays the canvas's own blank.
    if (!ctx) return;
    const reduced = !moving();
    if (!poster) {
      poster = new Image();
      poster.src = `${ASSETS}people/iuliia.png`;
    }
    let raf = 0;
    let drawn = false;
    const frame = (t: number) => {
      const px = Math.round(size * (window.devicePixelRatio || 1));
      if (cv.width !== px) cv.width = cv.height = px;
      const live = drawPortrait(ctx, 0, 0, px, mood, reduced ? 0 : t);
      if (!live && poster!.complete && poster!.naturalWidth) {
        ctx.imageSmoothingEnabled = px % poster!.naturalWidth !== 0;
        ctx.drawImage(poster!, 0, 0, px, px);
      }
      drawn = live;
      // Under reduced motion she rests once drawn; otherwise she lives.
      if (!reduced || !drawn) raf = requestAnimationFrame(frame);
    };
    // The first frame now, not on the next animation frame, so she is never an empty box; the poster stands in when the
    // sheet isn't decoded yet, and repaints itself the moment it is.
    frame(performance.now());
    poster.addEventListener("load", () => frame(performance.now()), { once: true });
    return () => cancelAnimationFrame(raf);
  }, [mood, size]);
  return <canvas ref={ref} class={size === 64 ? "portrait md" : size === 96 ? "portrait lg" : "portrait xl"} role="img" aria-label="Julia" />;
}

/** The most of Julia's lesson said before its fold, in words (the handbook): her first paragraph, cut at a sentence. */
export const LINE_WORDS = 60;
/** Her line for a lesson: her first paragraph's whole sentences up to LINE_WORDS words; the rest goes under the fold. */
export function herLine(say: readonly string[]): { line: string; rest: string[] } {
  const first = say[0] ?? "";
  const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
  if (words(first) <= LINE_WORDS) return { line: first, rest: say.slice(1) };
  const sentences = first.split(/(?<=[.!?])\s+(?=[A-Z])/);
  let n = 0;
  let k = 0;
  while (k < sentences.length && (k === 0 || n + words(sentences[k]!) <= LINE_WORDS)) n += words(sentences[k++]!);
  const left = sentences.slice(k).join(" ");
  return { line: sentences.slice(0, k).join(" "), rest: [...(left ? [left] : []), ...say.slice(1)] };
}

/** The thirteen as a row of beads to walk along: done, skipped, the one she's on, the one in view. */
function Beads({ steps, view, current, total, browse }: { steps: readonly WalkStep[]; view: number; current: number; total: number; browse: (i: number) => void }): JSX.Element {
  const g = S.game!;
  const c = g.player!;
  const skipped = skippedSteps(S.onboard.seen, g.w, c);
  return (
    <div class="beads">
      <button type="button" class="beadstep" aria-label="The lesson before" disabled={view <= 0} {...help("walk.prev", { shut: view <= 0 ? WALK_SHUT.first : null })} onClick={() => browse(view - 1)}>
        ‹
      </button>
      <div class="beadrow" role="group" aria-label="Julia's lessons">
        {steps.map((s, i) => {
          const done = s.done(g.w, c);
          const skip = !done && skipped.includes(s.id);
          return (
            <button
              type="button"
              key={s.id}
              class={cls("bead", done && "done", skip && "skip", i === current && "now", i === view && "view")}
              aria-label={`${i + 1}. ${s.title}${done ? ", done" : skip ? `, ${CAPTION.skipped}` : ""}`}
              aria-current={i === view ? "step" : undefined}
              {...help("walk.bead", { arg: s.title })}
              onClick={() => browse(i)}
            >
              <i />
            </button>
          );
        })}
      </div>
      <button type="button" class="beadstep" aria-label="The next lesson" disabled={view >= total} {...help("walk.next", { shut: view >= total ? WALK_SHUT.last : null })} onClick={() => browse(view + 1)}>
        ›
      </button>
    </div>
  );
}

/** Why a bead arrow is shut, in its help bubble. */
const WALK_SHUT = { first: "This is the first lesson. There's nothing before it but the coffee.", last: "This is the end of my clipboard. Every lesson is behind you." };

/**
 * The walkthrough card (walkthrough.ts), on the Julia tab: one lesson at a time in the handbook's shape. Her line, at
 * most LINE_WORDS words, then what to do with the button that goes there, a tick when it's done, the rest of what she
 * says folded, and the thirteen as beads to walk along. Read from the world; the steps, their order and what finishes
 * them are walkthrough.ts's.
 */
export function Walkthrough(): JSX.Element | null {
  useData();
  const g = S.game;
  const c = g?.player;
  if (!g || !c) return null;
  const steps = walkSteps(GAME_CONFIG, g.w.net.hubs[c.homeHub]?.name);
  const skipped = skippedSteps(S.onboard.seen, g.w, c);
  const { index, done, total } = walkProgress(GAME_CONFIG, g.w, c, skipped, (tab) => tabOpen(tab, g.w, c));
  // "The truck rolls" waits for the load itself, as the caption does (QA's Julia replay): until then the board step stays current.
  const loaded = (g.w.trucksByCompany.get(c.id) ?? []).some((t) => t.loadId !== null) || c.delivered > 0;
  const current = index < 0 ? total : steps[index]!.id === "haul" && !loaded && index > 0 ? index - 1 : index;
  const view = S.walkView ?? current;
  const browse = (i: number) => {
    S.walkView = i === current ? null : Math.max(0, Math.min(total, i));
    bumpData();
  };
  const beads = <Beads steps={steps} view={view} current={current} total={total} browse={browse} />;
  const size = isPhone() ? 64 : 96;
  if (view >= total) {
    return (
      <Card class="walk lesson">
        {beads}
        <header class="lessonhead">
          <span class="label">{done} of {total} done</span>
          <h3>You're running a fleet</h3>
        </header>
        <div class="walkbody">
          <Julia mood="laugh" size={size} />
          <p class="said">Every step on my clipboard is checked off, in ink. Standing orders run your trucks while you sleep. The Guide covers every system and every number, and the locked tabs are what's coming next. I'll still be here when something breaks. Something always breaks. That's not pessimism, that's maintenance.</p>
        </div>
      </Card>
    );
  }
  const step = steps[view]!;
  const isDone = step.done(g.w, c);
  const isSkipped = !isDone && skipped.includes(step.id);
  const text = stepText(step, g.w, c);
  const { line, rest } = herLine(text.say);
  const door = doorOf(g.w, c, step.tab);
  // The welcome strip (scenes/welcome, from the Graphics session): her office, on the first step, when it's drawn.
  const strip = step.id === "welcome" && hasAsset("scenes/welcome.png");
  return (
    <Card class="walk lesson">
      {beads}
      <header class="lessonhead" key={`h${step.id}`}>
        <span class="label">
          Lesson {view + 1} of {total}
          {isSkipped ? ` · ${CAPTION.skipped}` : ""}
        </span>
        <h3>
          {step.title}
          {isDone ? (
            <span class="lessontick" role="img" aria-label="done">
              ✓
            </span>
          ) : null}
        </h3>
      </header>
      {strip ? <Loop name="scenes/welcome" still={`${ASSETS}scenes/welcome.png`} w={256} h={128} scale={Math.max(1, Math.min(2, Math.floor(((window.innerWidth - 64) / 256) * 10) / 10))} class="welcome" alt="Julia's office" /> : null}
      <div class="walkbody" key={`b${step.id}`}>
        <Julia mood={step.mood} size={size} />
        <p class="said">{line}</p>
      </div>
      <div class="lessondo">
        <p class="small">
          <b>{isDone ? "Done:" : "Do:"}</b> {stepDo(step, g.w, c)}
        </p>
        {S.tab !== step.tab ? (
          door.open ? (
            <Btn sm primary={!isDone} help="walk.go" helpArg={TAB_NAME[step.tab]} onClick={() => setTab(step.tab)}>
              Go to {TAB_NAME[step.tab]}
            </Btn>
          ) : (
            <span class="helpshut">{door.label}</span>
          )
        ) : null}
      </div>
      <details class="lessonmore" key={`m${step.id}`}>
        <summary {...help("walk.more")}>More from Julia</summary>
        {rest.map((p, i) => (
          <p class="small" key={i}>
            {p}
          </p>
        ))}
        <p class="muted small">
          <b>Why:</b> {text.why}
        </p>
      </details>
      <div class="row lessonnav">
        {S.walkView !== null ? <Btn sm ghost help="walk.now" onClick={() => browse(current)}>Back to now</Btn> : null}
        {!isDone && !isSkipped ? <Btn sm ghost help="walk.skip" onClick={() => skipStep(step.id)}>{CAPTION.skip}</Btn> : null}
        <span class="muted small">{done} of {total} done</span>
      </div>
    </Card>
  );
}

/**
 * The first load's tutorial beat on this screen now (tutorial.ts, Jeff 2026-11-04): on Truck, then on Loads, while the
 * lock holds and a beat there is unseen. Marked per beat in this company's onboard scope, like the steps' lines.
 */
function tutorialBeat(): { screen: "truck" | "loads"; beats: string[]; more: string[]; i: number; fleet: boolean } | null {
  const g = S.game;
  const c = g?.player;
  if (!g || !c || !firstLoadLocked(g.w, c)) return null;
  const screen = S.tab === "fleet" ? "truck" : S.tab === "loads" ? "loads" : null;
  if (!screen) return null;
  // Page batch P12, item 9: her board beats are about the board's list ("every open dry van load", the chips), so they wait
  // while a load's sheet is open over it, and come back with the list.
  if (screen === "loads" && S.openLoad !== null) return null;
  const fleet = !(g.w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  const [r1, r2] = g.w.cfg.time.boardRoundHours.map((h) => `${String(h).padStart(2, "0")}:00`);
  const hub = g.w.net.hubs[c.homeHub]!.name;
  const share = pct(GAME_CONFIG.costs.npcLeaseShareOfGross);
  const trailer = TRAILER_NAME[myTrucks()[0]?.trailer ?? "van"].toLowerCase();
  // Her one line a screen; what she says in depth stays behind her chevron (`more`).
  const more = screen === "truck" ? TUTORIAL.truckMore(hub, share, fleet, !!S.game && limitsShown(S.game.w)) : loadBeats(TUTORIAL.loadsMore(trailer, r1!, r2!));
  const red = screen === "loads" && !!boardBeats(g.w, myTrucks()[0], boardShown.allRed)?.first;
  const beats = screen === "truck" ? TUTORIAL.truck(hub, share, fleet) : red ? [TUTORIAL.loadsRed] : TUTORIAL.loads(trailer, r1!, r2!);
  const i = beats.findIndex((_, j) => !S.onboard.seen.includes(stepKey(g.w, c, `tut:${screen}:${j}`)));
  return i < 0 ? null : { screen, beats, more, i, fleet };
}

/**
 * Her Loads beats with the limits on (the director's ruling 1 of 2026-12-08; sitsui.ts boardBeats): the chip beat (the
 * second) in his words, with "All red? Breathe." when nothing on the board is green, and the first-load beat (the last)
 * promising no green chip then. Beats, not a line in the caption: QA's two passes never saw the once-line of batch C2,
 * which was marked said the moment it was queued while the walkthrough's own line held the caption, and was replaced by
 * the next line before the caption was free. With the limits off, her beats as they are.
 */
function loadBeats(beats: string[]): string[] {
  const g = S.game!;
  const b = boardBeats(g.w, myTrucks()[0], boardShown.allRed);
  if (!b) return beats;
  return beats.map((x, i) => (i === 1 ? b.chip : i === beats.length - 1 && b.first ? b.first : x));
}

/**
 * Page batch P14, item 8: after her Next, her card's top comes back under the bar, so the new beat is read from its first
 * word: in the phone sheet's scroller (.sheetbody), in a laptop's panel scroller (.panelbox), and in the window under the
 * sticky top bar (and a laptop's sticky rack bar) when the card's top has gone above it or below the screen. Read once the
 * new beat has drawn (two frames); the card stays the same element across beats (settleShown).
 */
/**
 * Page batch P15, item 6: the ancestors of `el` that scroll, nearest first, by walkTop's test (content taller than the box and
 * an overflow-y of auto or scroll). `overflowY` reads an element's computed overflow-y (getComputedStyle in the page; a test
 * passes its own). On a phone the .panelbox does not scroll and the .sheetbody around it does.
 */
export interface ScrollNode {
  parentElement: ScrollNode | null;
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
}
export function scrollBoxesOf<T extends ScrollNode>(el: T | null, overflowY: (el: T) => string): T[] {
  const out: T[] = [];
  for (let box = (el?.parentElement ?? null) as T | null; box; box = box.parentElement as T | null) if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(overflowY(box))) out.push(box);
  return out;
}

export function walkTop(card: Element | null): void {
  if (!card || typeof window === "undefined") return;
  const gap = 8;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!card.isConnected) return;
      // The producer's amendment: the nearest ancestor that scrolls. On a phone the card sits in a .panelbox that does not
      // scroll, inside the .sheetbody that does; taking the nearest of the two by name left the sheet where it was.
      const box = scrollBoxesOf(card, (el) => getComputedStyle(el).overflowY)[0] ?? null;
      if (box) {
        // Page batch P26, item 1: the room is the box's view down to what covers its foot (viewFoot: the phone's tab bar).
        const r = box.getBoundingClientRect();
        const c = card.getBoundingClientRect();
        box.scrollTop = Math.max(0, box.scrollTop + cardShift(c.top, c.bottom, r.top, viewFoot(r), gap));
      }
      const bar = [...document.querySelectorAll<HTMLElement>(".topbar, .side > .rackbar")]
        .filter((b) => getComputedStyle(b).position === "sticky")
        .reduce((m, b) => Math.max(m, b.getBoundingClientRect().bottom), 0);
      const c = card.getBoundingClientRect();
      if (c.top < bar + gap || c.top > window.innerHeight - 4 * gap) window.scrollBy({ top: cardShift(c.top, c.bottom, bar, window.innerHeight, gap) });
    }),
  );
}

/**
 * Page batch P25, item 1: the scroll that brings a card's top `gap` px under its scroll box's top, from the box's scroll now,
 * the card's top and the box's top on screen; never under 0, as a browser holds it.
 */
export const topUnder = (scrollTop: number, cardTop: number, boxTop: number, gap = 8): number => Math.max(0, scrollTop + cardTop - boxTop - gap);

/**
 * Page batch P26, item 1: how far to scroll so a card opens in its view (`viewTop` to `viewFoot`, on screen): where the whole
 * card fits between `gap` px under the view's top and `gap` px above its foot, its top comes `gap` px under the view's top
 * (topUnder's rule); where it does not, its foot, with the button at the card's foot, comes `gap` px above the view's foot and
 * the top gives way. Positive scrolls down.
 */
export function cardShift(cardTop: number, cardBottom: number, viewTop: number, viewFoot: number, gap = 8): number {
  if (cardBottom - cardTop <= viewFoot - viewTop - 2 * gap) return cardTop - viewTop - gap;
  return cardBottom - (viewFoot - gap);
}

/**
 * Page batch P26, item 1: the foot of a scroll box's view on screen: the box's bottom, the window's, and the top of the tab bar
 * (.tabs, fixed at the foot on a phone) where it stands over the box; a laptop's tab bar sits above its panel and is passed over.
 */
export function viewFoot(box: { top: number; bottom: number }): number {
  const bars = [...document.querySelectorAll<HTMLElement>(".tabs")].map((b) => b.getBoundingClientRect().top).filter((top) => top > box.top && top < box.bottom);
  return Math.min(box.bottom, window.innerHeight, ...bars);
}

/**
 * Page batch P16, item 3: Julia's step card for the open tab, drawn at the top of its panel (Rack.tsx RackBody: StepMoment,
 * FirstLoad), not one inside another card (the pay card's "Getting paid").
 */
export const STEP_CARD = ".panelbox > .walk.moment";

/**
 * Page batch P16, item 3: a tab opened by a tap on the tab bar (Rack.tsx Nav) opens at its top: with Julia's step for that
 * tab showing (`step`), her card's top comes under the bar by walkTop's rule; else every box that scrolls the tab (`boxes`:
 * the phone's .sheetbody, which every tab shares, and the laptop's .panelbox) goes back to 0, so one tab's scroll never
 * carries over to the next. Returns which it did. Pure over its nodes, so a test passes its own.
 */
export function tabOpenScroll<T extends { scrollTop: number }>(step: Element | null, boxes: readonly T[], top: (card: Element) => void = walkTop): "step" | "top" {
  if (step) {
    top(step);
    return "step";
  }
  for (const b of boxes) b.scrollTop = 0;
  return "top";
}
export function tabTop(): void {
  if (typeof window === "undefined" || typeof requestAnimationFrame === "undefined") return;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const step = document.querySelector(STEP_CARD);
      // The producer's amendment: on a phone a tab that opens at Julia's step opens the sheet at full height. Her cards are
      // taller than the half sheet, so with her card's top under the bar her Next stood under the tab bar.
      if (step && isPhone()) setSheet("full");
      tabOpenScroll(step, [...document.querySelectorAll<HTMLElement>(".sheetbody, .panelbox")]);
    }),
  );
}

/**
 * Page batch P16, item 3: whether a card stands out of its scroll box's view: its top above the view's top (under the
 * sticky bar), or lower than the view's foot less `foot` px (so a card whose head only peeps in counts as out).
 */
export const outOfView = (cardTop: number, viewTop: number, viewBottom: number, foot = 48): boolean => cardTop < viewTop || cardTop > viewBottom - foot;

/**
 * Page batch P16, item 3: after the player's OK on a pay card (Rolling.tsx), Julia's step card on the open tab, when it
 * stands out of view, comes top under the bar (walkTop). A step card new to the screen shows only once the page has had
 * no input for settle.ts SETTLE_MS, so where none stands two frames after the tap it is looked for once more just after
 * that. Only from the tap: nothing here runs on the clock's own tick.
 */
export function stepIntoView(): void {
  if (typeof window === "undefined" || typeof requestAnimationFrame === "undefined") return;
  const look = (): boolean => {
    const card = document.querySelector(STEP_CARD);
    if (!card) return false;
    const box = scrollBoxesOf(card, (el) => getComputedStyle(el).overflowY)[0] ?? null;
    const view = box ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const bar = [...document.querySelectorAll<HTMLElement>(".topbar, .side > .rackbar")]
      .filter((b) => getComputedStyle(b).position === "sticky")
      .reduce((m, b) => Math.max(m, b.getBoundingClientRect().bottom), 0);
    // Page batch P17, item 3: on a phone the sheet rises to full and her card's top comes under the bar, as tabTop does.
    if (isPhone()) {
      setSheet("full");
      walkTop(card);
    } else if (outOfView(card.getBoundingClientRect().top, Math.max(view.top, bar), Math.min(view.bottom, window.innerHeight))) walkTop(card);
    return true;
  };
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!look()) setTimeout(look, SETTLE_MS + 100);
    }),
  );
}

/**
 * Page batch P25, item 1: whether a beat of hers that comes onto the screen brings her card's top under the bar: a beat new
 * since the last one that arrived (the first board beat after "Show me the board" opened in the sheet at the Truck tab's
 * scroll, her title and portrait above the screen); never the same beat again (the clock ticking, a re-render, the board's
 * list back after a load's sheet), so the player's own scroll stays.
 */
export const beatArrives = (last: string | null, id: string): boolean => id !== last;
let lastBeat: string | null = null;
/** Inside her beat card: runs once as a beat mounts, by beatArrives; walkTop places the card, at every width. */
function BeatArrive({ id }: { id: string }): null {
  useEffect(() => {
    if (!beatArrives(lastBeat, id)) return;
    lastBeat = id;
    const cards = document.querySelectorAll(STEP_CARD);
    walkTop(cards[cards.length - 1] ?? null);
  }, [id]);
  return null;
}

/** Her beats over the Truck and Loads screens until the first load (TUTORIAL): one card, Next, the last one's way on. */
export function FirstLoad(): JSX.Element | null {
  useData();
  useTutPointer();
  const b = tutorialBeat();
  const ready = useSettled(b ? `tut:${b.screen}:${b.i}` : null);
  if (!b || !ready) return null;
  const g = S.game!;
  const c = g.player!;
  const last = b.i === b.beats.length - 1;
  const mark = (more: string[] = []) => setOnboard({ seen: [...S.onboard.seen, stepKey(g.w, c, `tut:${b.screen}:${b.i}`), ...more.map((k) => stepKey(g.w, c, k))] });
  // Her Truck beats carry the arrival line's matter, and her last Loads beat the board step's, so neither speaks again.
  // Page batch P25, item 1: the board opens at its top, as a tab tap opens it (tabTop), not at the Truck tab's scroll.
  const toBoard = () => {
    mark(["arrival"]);
    S.sheet = "full";
    setTab("loads");
    tabTop();
  };
  const moods: Mood[] = b.screen === "truck" ? ["wave", "point", "idle"] : ["point", "point", "idle", "point", "wave"];
  return (
    <Card class="walk moment slim">
      <BeatArrive id={`${b.screen}:${b.i}`} />
      <div class="walkbody">
        <Julia mood={moods[b.i] ?? "point"} size={64} />
        <div class="walktext">
          <SaidLine line={b.beats[b.i]!} more={b.more} title={b.screen === "truck" ? TUTORIAL.truckTitle : TUTORIAL.loadsTitle} />
          <div class="row">
            {!last ? (
              <Btn sm primary help="cap.beat" onClick={(ev: MouseEvent) => (settleShown(`tut:${b.screen}:${b.i + 1}`), mark(), walkTop((ev.currentTarget as Element | null)?.closest(".walk.moment") ?? null))}>
                {CAPTION.next}
              </Btn>
            ) : b.screen === "truck" ? (
              <Btn sm primary help="walk.showBoard" onClick={toBoard}>
                {TUTORIAL.showBoard}
              </Btn>
            ) : (
              <Btn sm primary help="walk.gotIt" onClick={() => mark(["arrival", "say:board"])}>
                {TUTORIAL.gotIt}
              </Btn>
            )}
            {last && b.screen === "truck" && b.fleet ? (
              <Btn sm help="walk.letBid" onClick={() => (mark(["arrival"]), letDispatcherBid())}>
                {DISPATCHER.letBid}
              </Btn>
            ) : null}
            {b.beats.length > 1 ? (
              <span class="muted small">
                {b.i + 1} of {b.beats.length}
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  );
}

/**
 * Her line and her chevron: the one line she says now, and a chevron that opens the rest of what she has to say on it
 * (`more`, under a small heading `title`), shut again with a new line. The chevron is a 44 px target.
 */
export function SaidLine({ line, more, title }: { line: string; more: readonly string[]; title?: string }): JSX.Element {
  const [open, setOpen] = useState<string | null>(null);
  const shown = open === line;
  return (
    <div class="saidline">
      <div class="saidrow">
        <p class="small said">{line}</p>
        {more.length ? (
          <button type="button" class="capmore" aria-expanded={shown} aria-label={shown ? FIRST_ENTRY.moreShut : FIRST_ENTRY.moreOpen} {...help(shown ? "said.less" : "said.more")} onClick={() => setOpen(shown ? null : line)}>
            <span aria-hidden="true">{shown ? "▴" : "▾"}</span>
          </button>
        ) : null}
      </div>
      {shown ? (
        <div class="saidmore">
          {title ? <span class="label">{title}</span> : null}
          {more.map((p, i) => (
            <p class="small" key={i}>
              {p}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The first load's pointer: while the lock holds, the real control the player needs next is lit (page.html, html[data-tut]):
 * on Truck the Loads tab, on the board its first load that can be taken, on a load's sheet Book now. Nothing once a load is
 * the company's.
 */
export function tutPointer(locked: boolean, tab: string, openLoad: number | null): "loads-tab" | "ticket" | "book" | null {
  if (!locked) return null;
  if (tab === "fleet") return "loads-tab";
  if (tab === "loads") return openLoad === null ? "ticket" : "book";
  return null;
}
function useTutPointer(): void {
  const g = S.game;
  const c = g?.player;
  const at = g && c && kindInView(g) !== "brokerage" ? tutPointer(firstLoadLocked(g.w, c), S.tab, S.openLoad) : null;
  useEffect(() => {
    const html = document.documentElement;
    if (at) html.dataset.tut = at;
    else delete html.dataset.tut;
    return () => void delete html.dataset.tut;
  }, [at]);
}

/** Skips a step (R2): it stays in the list as skipped, not done, and What now? passes over it. */
function skipStep(id: string): void {
  const g = S.game!;
  const k = stepKey(g.w, g.player!, `skip:${id}`);
  if (!S.onboard.seen.includes(k)) setOnboard({ seen: [...S.onboard.seen, k] });
  S.walkView = null;
  bumpData();
}

/** The current step for the caption and the screens: the first neither done nor skipped, "the truck rolls" waiting for its load. */
function currentStep(): WalkStep | null {
  const g = S.game!;
  const c = g.player!;
  const steps = walkSteps(GAME_CONFIG, g.w.net.hubs[c.homeHub]?.name);
  const p = walkProgress(GAME_CONFIG, g.w, c, skippedSteps(S.onboard.seen, g.w, c), (tab) => tabOpen(tab, g.w, c), stepWaits);
  return p.index >= 0 && !p.skipped ? steps[p.index]! : null;
}

/** Page batch P11, item 7: the page's reasons a step waits (walkthrough.ts ordersWait): the pay card open, no truck idle. */
function stepWaits(step: WalkStep): boolean {
  const g = S.game!;
  if (step.id !== "orders") return false;
  const c = g.player!;
  // Page batch P14, item 10: with the dispatcher off, orders also waits for "The reload" to play once (reloadAhead).
  const said = S.onboard.seen.includes(stepKey(g.w, c, "say:reload")) || skippedSteps(S.onboard.seen, g.w, c).includes("reload");
  return ordersWait(g.w, c, S.delivered !== null) || reloadAhead(g.w, c, said);
}

/**
 * Page batch P11, item 7: whether a step's subject is in front of the player now, for the caption's queue (a step that ticked
 * while another held the caption is shown after it only while its subject is still there): "The truck rolls" needs a truck
 * on a job (haulSubject), "Getting paid" an open pay card, and a step that waits (stepWaits) has none.
 */
function subjectHere(step: WalkStep): boolean {
  const g = S.game!;
  if (stepWaits(step)) return false;
  if (step.id === "haul") return haulSubject(g.w, g.player!);
  if (step.id === "paid") return S.delivered !== null;
  return true;
}

/**
 * A step's full line on the screen where its event happens (the director's R5): "Getting paid" on the first settlement
 * card, "The law" on the Truck tab where the inspection shows, the rest on their own screens. It plays once, at the
 * moment the step becomes current, with Next and Skip; the caption keeps quiet about it meanwhile, and the list under
 * More › Julia stays for rereading. `only` places one step's moment inside its card (the settlement card).
 */
/**
 * Page batch P17, item 3: what a step card that comes onto the open tab on its own does (StepArrive): on a phone, a step new
 * since the last one that arrived ("raise": the sheet to full, never lower, and her card's top under the bar, tabTop's rule);
 * with a pay card open and not yet acknowledged, nothing yet ("wait": the pay card keeps the view, and stepIntoView brings
 * her card in after its OK); on a laptop, or the same step again (the clock ticking, a re-render), nothing ("none").
 */
export function stepArrives(last: string | null, id: string, phone: boolean, payOpen: boolean): "raise" | "wait" | "none" {
  if (!phone || id === last) return "none";
  return payOpen ? "wait" : "raise";
}
/** The step the map tells (the first load rolling): her line is short and the sheet stays where booking put it, so the truck is in view above it. */
export const mapTells = (id: string): boolean => id === "haul";
let lastArrived: string | null = null;
/** Inside her step card: runs once as a step mounts, by stepArrives. */
function StepArrive({ id }: { id: string }): null {
  useEffect(() => {
    const what = stepArrives(lastArrived, id, isPhone(), S.delivered !== null);
    if (what === "none") return;
    lastArrived = id;
    if (what === "wait" || mapTells(id)) return;
    setSheet("full");
    walkTop(document.querySelector(STEP_CARD));
  }, [id]);
  return null;
}

export function StepMoment({ only }: { only?: string }): JSX.Element | null {
  useData();
  const g = S.game;
  const c = g?.player;
  const pending = g && c ? currentStep() : null;
  const ready = useSettled(pending ? `say:${pending.id}` : null);
  // Page batch P20, item 10 (the player's change 7): on a phone the sheet rises as her step is due here, before her card is
  // placed, so it never sits behind the half sheet while the settle runs; stepIntoView then brings it under the bar.
  const due = pending && g && c && !(only ? pending.id !== only : pending.id === "paid") && momentHere(pending) ? pending.id : null;
  useEffect(() => {
    if (due !== null && !mapTells(due) && isPhone() && S.sheet !== "full") setSheet("full");
  }, [due]);
  if (!ready) return null;
  if (!g || !c || kindInView(g) === "brokerage" || c.liquidatingSince !== null) return null;
  const step = currentStep();
  if (!step || !momentHere(step) || (only ? step.id !== only : step.id === "paid")) return null;
  // A milestone holding the caption (Caption's precedence, QA item 8) is her voice now; the moment waits, unmarked, and
  // plays again once the line is answered or dismissed. Page batch P12, item 9: but not "Getting paid", whose subject is the
  // pay card open now: it plays on the card ahead of any other line (the caption stands back for it, Caption).
  if (milestoneHeld() && step.id !== "paid") return null;
  const mark = () => {
    setOnboard({ seen: [...S.onboard.seen, stepKey(g.w, c, `say:${step.id}`)] });
    bumpData();
  };
  const t = stepText(step, g.w, c);
  // Her one line is the step's brief; the paragraphs she used to say here stay behind her chevron, and on her tab.
  return (
    <Card class="walk moment slim">
      {only ? null : <StepArrive id={step.id} />}
      <div class="walkbody">
        <Julia mood={step.mood} size={64} />
        <div class="walktext">
          <SaidLine line={step.doNow?.(g.w, c) ?? t.brief} more={t.say} title={step.title} />
          <div class="row">
            {/* Page batch P14, item 8: a next step's moment in the same card is read from its top. */}
            {/* Page batch P20, item 10 (the player's change 7): inside another card (the pay card's "Getting paid", `only`) her
                Next is not filled as the card's own OK is, so the two read apart by class as well as by the frame's outline. */}
            <Btn sm primary={!only} help="cap.beat" onClick={(ev: MouseEvent) => (mark(), walkTop((ev.currentTarget as Element | null)?.closest(".walk.moment") ?? null))}>
              {CAPTION.next}
            </Btn>
            {step.id === "law" && S.tab !== "company" ? (
              <Btn sm help="walk.seeRecord" onClick={() => (mark(), setTab("company"))}>
                {CAPTION.seeRecord}
              </Btn>
            ) : null}
            <Btn sm ghost help="walk.skip" onClick={() => skipStep(step.id)}>
              {CAPTION.skip}
            </Btn>
          </div>
        </div>
      </div>
    </Card>
  );
}

/**
 * The screen where the step's moment would play now, if the player went there; null when it has none yet (the board's
 * steps, a settlement card already closed, a truck not yet rolling). QA's R5 replay: the caption's brief with Next spent
 * the moment while the player was elsewhere, so it never played where its event happened.
 */
function momentScreen(step: WalkStep): Tab | null {
  const g = S.game!;
  const c = g.player!;
  if (step.id === "board" || step.id === "welcome") return null;
  if (step.id === "law") return "company";
  // Page batch P11, item 7: a truck on a job, never a delivery alone.
  if (step.id === "haul") return haulSubject(g.w, c) ? "fleet" : null;
  if (step.id === "paid") return S.delivered !== null ? "fleet" : null;
  return (step.at ?? step.tab) as Tab;
}

/** Whether the step's moment plays here, now: on its event's screen, not yet said, its event come ("you won one" needs the load). */
function momentHere(step: WalkStep): boolean {
  const g = S.game!;
  const c = g.player!;
  if (S.onboard.seen.includes(stepKey(g.w, c, `say:${step.id}`)) || currentStep()?.id !== step.id) return false;
  // The law (guidance-ux.md section 1's table): at the company's first inspection, on Truck, or on the first visit to
  // Company, whichever comes first; never on Truck merely because the step is current.
  // Wave 8 (a weigh-station lesson stood on Truck ten days): on Truck only while the inspection is fresh (lawFresh); after
  // that its moment has passed there, and it waits on Company and on her tab.
  if (step.id === "law") return S.tab === "company" || (S.tab === "fleet" && lawFresh(c.safety.inspections, dayOf(g.w.t, g.w.cfg)));
  if (S.tab !== ((step.at ?? step.tab) as Tab)) return false;
  if (step.id === "board" || step.id === "welcome") return false; // the arrival line and the board's own first visit say these
  if (step.id === "haul") return haulSubject(g.w, c);
  if (step.id === "paid") return S.delivered !== null;
  return true;
}

/** How many game days after an inspection "The law" may play on the Truck tab, the inspection still in mind. */
export const LAW_MOMENT_DAYS = 1;
/** Whether the company's last inspection (its day, safety.inspections) is fresh enough for "The law" to play on Truck. */
export const lawFresh = (inspections: readonly number[], today: number): boolean => inspections.length > 0 && today - inspections[inspections.length - 1]! <= LAW_MOMENT_DAYS;

/** When each unasked line first showed in this sitting, by key. */
const lineSince = new Map<string, number>();
/**
 * R2: an unasked line without a button retires after `ui.iuliia.captionMinutes` real minutes, or once the player acts on another
 * screen than its own. A line with a button holds until it's answered, or until it's false (R10). Returns whether it stands.
 */
function lineStands(key: string, screen: string, retire: () => void): boolean {
  const now = performance.now();
  const since = lineSince.get(key) ?? (lineSince.set(key, now), now);
  const acted = S.lastAct !== null && S.lastAct.at > since && S.lastAct.tab !== screen;
  const left = GAME_CONFIG.ui.iuliia.captionMinutes * 60_000 - (now - since);
  if (acted || left <= 0) {
    queueMicrotask(() => {
      retire();
      bumpData();
    });
    return false;
  }
  setTimeout(bumpData, left + 50);
  return true;
}

/**
 * Julia's caption (specs/first-ten-minutes.md): her portrait at 32 px, the current step's Do line, and More, which
 * opens her tab. It sits under the nav on every tab, so the full card never stands between a tab and its contents.
 */
export function Caption(): JSX.Element | null {
  useData();
  const g = S.game;
  const c = g?.player;
  if (!g || !c) return null;
  // Her walkthrough, milestones and What now? are the carrier's; the brokerage's lines come with its build.
  if (kindInView(g) === "brokerage") return null;
  // A What now? answer takes the caption's place: one caption, one portrait (guidance-ux.md section 1).
  const answer = WhatNowAnswer();
  if (answer) return answer;
  // R21: after a long absence the return card is the caption's first line, below an asked answer.
  const back = ReturnCard();
  if (back) return back;
  // Only her face and the chip, when she has nothing to say: being wound up (U3), or no line now.
  const bare = (mood: Mood = "idle") => (
    <div class="caption">
      <Julia mood={mood} size={64} />
      <span class="grow" />
      <WhatNowChip />
    </div>
  );
  if (c.liquidatingSince !== null) return bare();
  const showMs = GAME_CONFIG.ui.iuliia.showSeconds * 1000;
  const now = performance.now();
  const scope = milestoneScope(g.w, c);
  // Precedence (QA item 8; the director: the player is never without the next step). A standing line, one that waits on
  // the player's Next (the lock's lifting, the dispatcher's line, a screen's first line, the arrival, a step's moment),
  // has the caption for ui.iuliia.showSeconds; then a milestone that is due takes its turn and holds as R10 says, and the
  // standing line comes back after it, unmarked, so neither is lost. Before, an unanswered Next held every milestone off:
  // the first month's close never showed for a player who didn't tap through.
  const standing = (key: string, el: JSX.Element): JSX.Element => standingLine(scope, key, el);
  // Page batch P12, item 9: while a pay card is open, her "Getting paid" plays on it (StepMoment) ahead of any other line,
  // a milestone's included: the caption is her face and the chip.
  const paying = currentStep();
  if (paying?.id === "paid" && momentHere(paying)) return bare(paying.mood);
  // A milestone line once shown keeps the caption for its full seconds, even when a new step begins meanwhile (QA), and
  // while its button waits (R10); a step's moment waits behind it (StepMoment).
  if (milestoneHeld()) {
    const ms = MilestoneLine();
    if (ms) return ms;
  }
  // A step's moment playing on this screen (R5) is her voice here; the caption stands back to her face and the chip.
  const playing = currentStep();
  if (playing && momentHere(playing)) return standing(`moment:${playing.id}`, bare(playing.mood));
  // A first-load beat on this screen (FirstLoad) is her voice here too.
  if (tutorialBeat()) return bare("point");
  const steps = walkSteps(GAME_CONFIG, g.w.net.hubs[c.homeHub]?.name);
  const progress = walkProgress(GAME_CONFIG, g.w, c, skippedSteps(S.onboard.seen, g.w, c), (tab) => tabOpen(tab, g.w, c), stepWaits);
  const index = progress.index;
  // A skipped step is silent (R2): her other lines and milestones may speak, it doesn't.
  const step = index >= 0 && !progress.skipped ? steps[index]! : null;
  // This company's marks (stepKey): a new world in the same browser starts its walkthrough fresh.
  const seen = (k: string) => S.onboard.seen.includes(stepKey(g.w, c, k));
  const mark = (k: string) => setOnboard({ seen: [...S.onboard.seen, stepKey(g.w, c, k)] });
  // Every line has its seconds (QA's guidance replays). Steps queue: each step's line holds ui.iuliia.showSeconds, and
  // steps that tick within moments of each other are shown in order, each for its seconds, until the caption catches up
  // with the current one. Once a standing step's line has had its seconds, a milestone line that is due takes its turn,
  // then the step's line returns. Nothing starves.
  if (stepShown && stepShown.scope !== scope) stepShown = null;
  const shownIdx = stepShown ? steps.findIndex((x) => x.id === stepShown!.id) : -1;
  // The queue is for steps that tick within moments of each other. One whose line last showed over a game day ago is
  // stale: the caption goes to the current step, as it does after a reload (QA item 8: a line held for weeks, then five
  // old steps replayed one by one, and the caption's step differed before and after a reload).
  const stale = stepShown !== null && g.w.t - stepShown.wt > g.w.cfg.time.gameMinutesPerDay;
  const behind = !stale && shownIdx >= 0 && shownIdx < (index >= 0 ? index : steps.length);
  const holding = behind && now - stepShown!.at < showMs;
  // Skipped steps never take a turn in the queue (R2).
  const skips = skippedSteps(S.onboard.seen, g.w, c);
  const end = index >= 0 ? index : steps.length;
  // Page batch P11, item 7: nor a step whose subject has gone since it ticked ("The truck rolls" after the delivery).
  const nextInQueue = steps.slice(shownIdx + 1, end).find((x) => !skips.includes(x.id) && subjectHere(x)) ?? (index >= 0 && !progress.skipped ? steps[index] : undefined);
  const queued = behind ? (holding ? steps[shownIdx] : nextInQueue) : undefined;
  if (!behind && step && stepShown?.id === step.id && now - stepShown.at >= showMs) {
    const ms = MilestoneLine();
    if (ms) return ms;
  }
  const say = (line: string, action: JSX.Element | null, mood: Mood = "point") => (
    <div class="caption iuliia">
      <Julia mood={mood} size={96} />
      <span class="small">{line}</span>
      {action}
      <WhatNowChip />
    </div>
  );
  // On Finance and Intel, the screen's own line first (one line at most, in the caption strip), once each.
  const fin = S.tab === "finance" ? financeLine() : S.tab === "intel" && !seen("intel:first") ? { key: "intel:first", line: INTEL.iuliia } : null;
  if (fin) return standing(fin.key, say(fin.line, <Btn sm help="cap.next" onClick={() => mark(fin.key)}>{CAPTION.next}</Btn>));
  // The arrival (S1): once, after the company is created, her line about the lease and one button to the board. It
  // retires once a load is the truck's, by the player's bid or booking or the dispatcher's (Jeff, 2026-11-02: it
  // still said "Let's find one" with the truck loaded and rolling).
  const hasLoad = c.firstHandBidDay !== null || (g.w.trucksByCompany.get(c.id) ?? []).some((t) => t.loadId !== null) || c.delivered > 0;
  // R1: with the dispatcher off, a fleet start's first line offers the choice, with its one button.
  const dispatcherOff = !c.orders.some((o) => o.kind === "bid");
  const fleetStart = !(g.w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc");
  if (step?.id === "board" && !seen("arrival") && !hasLoad && dispatcherOff && fleetStart) {
    return standing(
      "arrival",
      say(
        DISPATCHER.offerFleet,
        <Btn sm primary help="walk.letBid" onClick={() => (mark("arrival"), letDispatcherBid())}>
          {DISPATCHER.letBid}
        </Btn>,
        "wave",
      ),
    );
  }
  // R1: the first time the player runs faster than Day a minute with the dispatcher off, she offers it (a line with a
  // button: it holds until answered, or until the dispatcher is on and it's false).
  if (dispatcherOff && S.speed > 2 && !seen("offer:speed") && hasLoad) {
    return standing(
      "offer:speed",
      say(
        DISPATCHER.offerSpeed,
        <Btn sm primary help="walk.letBid" onClick={() => (mark("offer:speed"), letDispatcherBid())}>
          {DISPATCHER.letBid}
        </Btn>,
      ),
    );
  }
  if (step?.id === "board" && !seen("arrival") && !hasLoad) {
    const showBoard = () => {
      mark("arrival");
      S.sheet = "full";
      setTab("loads");
    };
    return standing(
      "arrival",
      say(
        // A small fleet starts on its own two trucks, not the lessor's (QA, carry-over row 3).
        `${(g.w.trucksByCompany.get(c.id) ?? []).some((t) => t.lease === "npc") ? ARRIVAL.line(g.w.net.hubs[c.homeHub]!.name, pct(GAME_CONFIG.costs.npcLeaseShareOfGross)) : ARRIVAL.lineFleet(g.w.net.hubs[c.homeHub]!.name)} ${ARRIVAL.fd}`,
        <Btn sm primary help="walk.showBoard" onClick={showBoard}>
          {ARRIVAL.showBoard}
        </Btn>,
        "wave",
      ),
    );
  }
  // The lock's lifting (tutorial.ts): once, for a player who was in her beats, before the dispatcher's line. QA's players-bc
  // pass (row 9): a bid by hand placed before Next on her first Truck beat said nothing of the bid; a bid still waiting
  // for its round says so here whatever beat she was on (liftLine).
  if (liftLine(g.w, c, seen)) {
    // "I'll say when it's paid": the promise is kept when the pay lands, so the line retires itself then and the paid
    // step says it (QA item 8: it stood four weeks after the pay, holding every milestone off).
    if (c.delivered > 0) queueMicrotask(() => mark("tut:open"));
    else
      return standing(
        "tut:open",
        say(
          // A bid still waiting for its round is said as one, with when it clears; "Yours." once a load is booked or won.
          { load: TUTORIAL.unlocked, bid: PENDING.unlockedBid(nextRoundHour()), none: PENDING.unlockedOpen }[unlockedBy(g.w, c)],
          <Btn sm primary help="cap.next" onClick={() => mark("tut:open")}>
            {CAPTION.next}
          </Btn>,
          "wave",
        ),
      );
  }
  // After the first bid by hand (S9): once, the dispatcher is now on, and where its rules are.
  // Re-checked against the world (R2): with the dispatcher switched off the line is false, and it retires for good.
  // QA's 0.24.1 replay, item 12: it's for the days after the first bid; past DISPATCHER_LINE_DAYS it retires too.
  const dispatcherStale = c.firstHandBidDay !== null && dayOf(g.w.t, g.w.cfg) - c.firstHandBidDay >= DISPATCHER_LINE_DAYS;
  if (c.firstHandBidDay !== null && g.w.cfg.freeEntry.firstBidByHand && !seen("dispatcher") && (dispatcherStale || !c.orders.some((o) => o.kind === "bid"))) queueMicrotask(() => (mark("dispatcher"), bumpData()));
  else if (c.firstHandBidDay !== null && g.w.cfg.freeEntry.firstBidByHand && !seen("dispatcher")) {
    return standing("dispatcher", say(
      DISPATCHER.afterFirst,
      <Btn
        sm
        primary
        help="cap.seeDispatcher"
        onClick={() => {
          mark("dispatcher");
          S.sheet = "full";
          setTab("fleet");
          requestAnimationFrame(() => {
            // The dispatcher card folds under one line: open it, then bring it up.
            const fold = document.querySelector<HTMLDetailsElement>(".dispatcher details.dispfold");
            if (fold) fold.open = true;
            document.querySelector(".dispatcher")?.scrollIntoView({ block: "start" });
          });
        }}
      >
        {DISPATCHER.seeDispatcher}
      </Btn>,
    ));
  }
  // The strip is about now: what needs the player first (Needs you's first, with the way to its card), and on the screen
  // where that card stands, nothing (the card says it); else a lesson the company can act on today; else her face alone.
  const top = firstLoadLocked(g.w, c) ? null : stripNeed(needs(), S.tab);
  if (top?.here) return MilestoneLine() ?? bare();
  if (top) return standing(`need:${top.need.key}`, say(top.need.text, <Btn sm help="cap.needGo" helpArg={TAB_NAME[top.need.tab]} onClick={() => openNeed(top.need)}>{NOW.stepButton(TAB_NAME[top.need.tab])}</Btn>));
  // Her tab-and-card line (iuliia.ts) takes the Do line's place for a few seconds, only where the walkthrough's own line
  // isn't speaking; called only when it would show, so its seconds start when it does.
  const her = (mood: Mood = "point") => {
    // Caption rule 3: a milestone's line comes before her tab-and-card lines.
    const ms = MilestoneLine();
    if (ms) return ms;
    const text = iuliiaNow();
    return text ? (
      <div class="caption">
        <Julia mood={iuliiaFace() ?? mood} size={64} />
        <span class="small">{text}</span>
        <WhatNowChip />
      </div>
    ) : null;
  };
  // Wave 8 (the first-timer: after "Yours... Next" she shrank to What now?, and only a tap on it said there was a step 3):
  // with nothing else to say, her next step as What now? would give it, with its way there; never a step she is already on
  // or one the player hid.
  const stepNext = (not: string | null, mood: Mood = "point"): JSX.Element | null => {
    if (firstLoadLocked(g.w, c)) return null;
    const a = stepAnswer();
    if (!a || a.id === not || seen(`hide:${a.id}`) || skips.includes(a.id)) return null;
    return (
      <div class="caption iuliia">
        <Julia mood={mood} size={96} />
        <span class="small">{a.action}</span>
        <Btn sm class="stepgo" help="cap.stepGo" helpArg={a.button} onClick={a.go}>
          {a.button}
        </Btn>
        <WhatNowChip />
      </div>
    );
  };
  if (!step && !queued) return her() ?? stepNext(null) ?? bare();
  // "You won one" waits for the win: the board step ticks on the bid itself, twelve hours before the round clears.
  // (A bid alone retires the arrival line, but this line needs the load itself.)
  // Page batch P11, item 7: a truck on a job (haulSubject), not a delivery alone. "Getting paid" unsaid waits for a pay card
  // open (its moment plays in the card, StepMoment); with the card closed it says nothing in the caption, and its Do line
  // comes once it has been said.
  if (!queued && step!.id === "haul" && !haulSubject(g.w, c)) return her() ?? stepNext(step!.id) ?? bare(step!.mood);
  if (!queued && step!.id === "paid" && !seen("say:paid") && S.delivered === null) return her() ?? stepNext(step!.id) ?? bare(step!.mood);
  // The line on show: the next step in the queue, else the current one; its seconds start when it shows.
  const st = (queued ?? step)!;
  // A lesson the company can't act on today (stripnow.ts) stays on her tab and its own screen; the strip folds.
  if (!lessonNow(st, g.w, c)) return her(st.mood) ?? stepNext(st.id) ?? bare(st.mood);
  if (stepShown?.id !== st.id || stale) {
    stepShown = { id: st.id, at: now, scope, wt: g.w.t };
    setTimeout(bumpData, showMs + 50);
  } else if (holding) setTimeout(bumpData, showMs - (now - stepShown.at) + 50);
  // A step speaks once (its Say, then Next), then shows its Do until hidden; More opens her tab for the rest.
  const stepLine = (step: WalkStep): JSX.Element => {
  // On the screen where its event happens the step's moment plays in the panel (R5), so the caption keeps quiet about it.
  if (!seen(`say:${step.id}`) && momentHere(step)) return her(step.mood) ?? bare(step.mood);
  // Elsewhere, the brief points to the screen where the moment plays instead of spending it with Next.
  const screen = !seen(`say:${step.id}`) && currentStep()?.id === step.id ? momentScreen(step) : null;
  if (screen && S.tab !== screen) return say(step.doNow?.(g.w, c) ?? stepText(step, g.w, c).brief, <Btn sm help="cap.goScreen" helpArg={TAB_NAME[screen]} onClick={() => setTab(screen)}>{NOW.stepButton(TAB_NAME[screen])}</Btn>, step.mood);
  if (!seen(`say:${step.id}`)) {
    // A step that reads the company's state (step 9) speaks that state, not its fixed brief (QA's step-9 replay).
    return say(
      step.doNow?.(g.w, c) ?? stepText(step, g.w, c).brief,
      <Btn sm help="cap.next" onClick={() => mark(`say:${step.id}`)}>
        {CAPTION.next}
      </Btn>,
      step.mood,
    );
  }
  if (seen(`hide:${step.id}`)) return her(step.mood) ?? bare(step.mood);
  const hers = her(step.mood);
  if (hers) return hers;
  // The Do line is unasked and has no answer to wait for: it retires as R2 says, as if hidden.
  if (!lineStands(`do:${step.id}`, step.tab, () => mark(`hide:${step.id}`))) return bare(step.mood);
  return (
    <div class="caption">
      <Julia mood={step.mood} size={64} />
      <span class="small">{stepDo(step, g.w, c)}</span>
      <Btn sm ghost help="cap.hide" onClick={() => mark(`hide:${step.id}`)}>
        {CAPTION.hide}
      </Btn>
      {S.tab !== "iuliia" && !firstLoadLocked(g.w, c) ? (
        <Btn sm ghost help="cap.more" onClick={() => setTab("iuliia")}>
          {CAPTION.more}
        </Btn>
      ) : null}
      <WhatNowChip />
    </div>
  );
  };
  return stepLine(st);
}

/** The step whose line last reached the caption, when (its seconds run from then, and the game minute), and whose company it was. */
let stepShown: { id: string; at: number; scope: string; wt: number } | null = null;
/** When each standing line first took the caption in this sitting, by `{scope}|{key}` (Caption's precedence). */
const standSince = new Map<string, number>();

/**
 * Caption's precedence for one standing line (a line that waits on the player's Next): it has the caption for
 * ui.iuliia.showSeconds from when it first showed; after that a milestone that is due takes the caption (MilestoneLine,
 * which then holds as R10 says), and the line comes back once none is. `scope` is the company's (milestoneScope).
 */
export function standingLine(scope: string, key: string, el: JSX.Element): JSX.Element {
  const showMs = GAME_CONFIG.ui.iuliia.showSeconds * 1000;
  const now = performance.now();
  const k = `${scope}|${key}`;
  const since = standSince.get(k) ?? (standSince.set(k, now), now);
  if (now - since >= showMs) {
    const ms = MilestoneLine();
    if (ms) return ms;
  } else setTimeout(bumpData, showMs - (now - since) + 50);
  return el;
}

/** Her tab-and-card line where the caption strip isn't (the hub screens, before a company exists). */
export function IuliiaLine(): JSX.Element | null {
  useData();
  const text = iuliiaNow();
  return text ? (
    <div class="caption iuliia">
      <Julia mood={iuliiaFace() ?? "point"} size={64} />
      <span class="small">{text}</span>
    </div>
  ) : null;
}

/** The Julia tab: her current step in full, and the road ahead. */
export function IuliiaPanel(): JSX.Element {
  useData();
  return (
    <div class="stack">
      <NoteHead id="iuliia" title="Julia" level={2} />
      <Walkthrough />
      <CompanySoFar />
      <label class="row switchrow">
        <Switch on={iuliiaMuted()} name={CAPTION.quiet} help="julia.quiet" onFlip={setIuliiaMuted} />
        <span>{CAPTION.quiet}</span>
      </label>
      <p class="muted small">{CAPTION.quietNote}</p>
      <div class="row">
        <Btn sm ghost help="julia.road" onClick={() => { S.guidePage = "roadmap"; setTab("guide"); }}>The road ahead</Btn>
      </div>
    </div>
  );
}

/**
 * Opens the report form where it can be seen: on a phone the sheet rises full (the form stands in its panel, under a
 * strip-height sheet it would open out of sight), and the form is brought into view; on a laptop its box takes focus.
 */
export function openReport(kind: "bug" | "idea"): void {
  S.reportKind = kind;
  S.reporting = true;
  bumpData();
  if (typeof window === "undefined" || typeof requestAnimationFrame === "undefined") return;
  if (isPhone()) setSheet("full");
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(".card.report");
      if (!card) return;
      card.scrollIntoView({ block: "start" });
      if (!isPhone()) card.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: true });
    }),
  );
}

/** The report form (live.ts Report): a bug or an idea, with the day, the tab and the last orders attached. */
export function ReportCard(): JSX.Element | null {
  useData();
  const [kind, setKind] = useState<"bug" | "idea">(S.reportKind);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  if (!S.reporting || !S.game) return null;
  const g = S.game;
  const close = () => {
    S.reporting = false;
    bumpData();
  };
  const send = async () => {
    const body = text.trim();
    if (body.length < 3) return toast("Say a little more than that.", true);
    const r = { kind, text: body.slice(0, 2000), atMs: Date.now(), day: dayOf(g.w.t, g.w.cfg), t: g.w.t, tab: S.tab, company: g.player?.name ?? null, truckId: S.selTruck, ua: navigator.userAgent.slice(0, 120) };
    if (g.kind !== "live") {
      try {
        await navigator.clipboard.writeText(JSON.stringify(r));
        toast("Test worlds don't send reports, so yours was copied to your clipboard instead.");
      } catch {
        // Not copied, so the words stay in the box and the form stays open.
        return toast("Couldn't copy your report, so it's still here. Select the text and copy it yourself.", true);
      }
      setText("");
      return close();
    }
    setBusy(true);
    try {
      await g.report(r);
      toast(kind === "bug" ? "Thanks. We got your bug report, with the day and your last orders." : "Thanks. We got your idea.");
      setText("");
      close();
    } catch (e) {
      toast(`Couldn't send it: ${e instanceof Error ? e.message : "the database didn't accept it"}. Try again in a moment.`, true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card class="report">
      {/* Its way back at the top left (ui/Back.tsx), then its title. */}
      <header class="card-head backhead">
        <BackButton kind="close" onBack={close} />
        <h3>Report a bug or an idea</h3>
      </header>
      <div class="row">
        <Btn sm on={kind === "bug"} onClick={() => setKind("bug")} help="report.bug">A bug</Btn>
        <Btn sm on={kind === "idea"} onClick={() => setKind("idea")} help="report.idea">An idea</Btn>
      </div>
      <textarea
        rows={4}
        value={text}
        {...help("report.text")}
        onKeyDown={(e) => {
          // Esc in the box: an empty form closes; with words in it, the box lets go first, so a stray Esc loses nothing.
          if (e.key !== "Escape") return;
          if (!text.trim()) escBack();
          else (e.currentTarget as HTMLTextAreaElement).blur();
        }} placeholder={kind === "bug" ? "What did you do, what did you see, and what did you expect? Add the truck's number, if any." : "What would you like to see, and why? If you've dispatched or brokered loads, we want to hear it."} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} aria-label="Your report" />
      <p class="muted small">
        {g.kind === "live"
          ? "This also sends your player ID, your company, the day and time, the tab you're on, the truck you've selected, your last few orders, the game's rules version, and what browser and device you use. It doesn't send your email or wallet."
          : "Test worlds don't send reports. Send copies yours to your clipboard, along with your company, the day and time, the tab you're on, the truck you've selected, and what browser and device you use. It doesn't include your email or wallet."}
      </p>
      <div class="row">
        <Btn primary disabled={busy} onClick={() => void send()} help={g.kind === "live" ? "report.send" : "report.sendTest"}>
          {busy ? "Sending…" : "Send"}
        </Btn>
      </div>
    </Card>
  );
}

/**
 * Whether Julia's strip says the first load's lock has lifted (TUTORIAL.unlocked, PENDING.unlockedBid or unlockedOpen):
 * once, for a player who passed her first Truck beat, or for any player whose bid by hand still waits for its round, so
 * a bid placed with the guide on any step is said with when it clears.
 */
export function liftLine(w: World, c: Company, seen: (key: string) => boolean): boolean {
  if (firstLoadLocked(w, c) || seen("tut:open")) return false;
  return seen("tut:truck:0") || unlockedBy(w, c) === "bid";
}

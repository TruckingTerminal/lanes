import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { cls } from "../format.js";
import { moving } from "../motion.js";
import { isPhone, S, useData } from "../state.js";
import { BackButton } from "../ui/Back.js";
import { Btn } from "../ui/bits.js";
import { Julia } from "../ui/Walkthrough.js";
import { openWiki, wikiHas } from "../wikilink.js";
import { unfoldIn, type Ctx, type Step, type Target } from "./kit.js";
import { Picture, wordsOf } from "./Picture.js";
import { ctxNow, leaveLesson, nextOpen, nextStep, pickAnswer, prevStep, running, setShowMe, showingMe, startAsked, stepMet, type Running } from "./run.js";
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

/** The first control on screen that carries one of the keys, outside the lesson card itself. */
function findTarget(t: Target): HTMLElement | null {
  for (const k of keysOf(t)) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-help="${k}"]`)) {
      if (el.closest(".lessoncard")) continue;
      if (el.getClientRects().length) return el;
    }
  }
  return null;
}

/** True when something else is drawn over the middle of the control (a block pinned in its scroller, say). */
function covered(el: HTMLElement): boolean {
  const b = el.getBoundingClientRect();
  const top = document.elementFromPoint(b.left + b.width / 2, b.top + Math.min(b.height / 2, 12));
  return !!top && !el.contains(top) && !top.contains(el);
}

type Box = { left: number; top: number; width: number; height: number };
/** How long a step looks for its control after it opens before it says the control isn't there. */
const LOOK_MS = 700;
/** How long a step keeps opening its opener's folds as the screen draws (a fold drawn late, under a fold just opened). */
const UNFOLD_MS = 1500;
const PAD = 6;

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
  const last = useRef<string>("");
  const stepKey = r ? `${r.lesson.id}:${r.step}:${showMe}:${r.opened}` : "";
  useEffect(() => {
    setSpot(null);
    setMissing(false);
    last.current = "";
    if (!r || !target) return;
    // An opener that couldn't open its screen: the control can't be there; say so at once.
    if (r.opened === false) {
      setMissing(true);
      return;
    }
    // The folds its opener names (kit.ts go.fold, go.desk...): opened as they are drawn; Leave shuts them (run.ts restore).
    const folds = st && (st.kind === "show" || st.kind === "do") ? st.open?.unfold : undefined;
    let raf = 0;
    let scrolled = false;
    // Frames the box has held still since the scroll; once it settles, a control a pinned block covers goes to the top.
    let still = 0;
    let unhid = false;
    const t0 = performance.now();
    const loop = () => {
      if (folds?.length && performance.now() - t0 < UNFOLD_MS) unfoldIn(folds, document.querySelectorAll<HTMLElement>("summary[data-help]"));
      const el = findTarget(target);
      if (el) {
        if (!scrolled) {
          el.scrollIntoView({ block: "center", inline: "nearest", behavior: moving() ? "smooth" : "auto" });
          scrolled = true;
        }
        const b = el.getBoundingClientRect();
        const box = { left: b.left - PAD, top: b.top - PAD, width: b.width + PAD * 2, height: b.height + PAD * 2 };
        const k = `${Math.round(box.left)},${Math.round(box.top)},${Math.round(box.width)},${Math.round(box.height)}`;
        if (k !== last.current) {
          last.current = k;
          still = 0;
          setSpot(box);
          setMissing(false);
        } else if (!unhid && ++still > 8) {
          unhid = true;
          if (covered(el)) el.scrollIntoView({ block: "start", inline: "nearest" });
        }
      } else if (last.current !== "none") {
        if (last.current || performance.now() - t0 > LOOK_MS) {
          last.current = "none";
          setSpot(null);
          setMissing(true);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [stepKey]);
  if (!r) return null;
  // A confirm card, an explanation or the dispatcher's sheet opened over the screen stands in the light: no dim over it.
  const over = !!S.confirm || !!S.explain || S.limitsSheet !== null;
  return (
    <div class="lessonlayer">
      {spot && !over ? <div class="schoolspot" aria-hidden="true" style={{ left: `${spot.left}px`, top: `${spot.top}px`, width: `${spot.width}px`, height: `${spot.height}px` }} /> : null}
      <LessonCard r={r} x={ctxNow()} missing={missing} place={placeFor(spot)} />
    </div>
  );
}

/** Where the card stands: away from the spotlight. On a phone at the top or the foot; on a laptop at the map's left. */
function placeFor(spot: Box | null): "top" | "bottom" {
  if (!spot || typeof window === "undefined") return "bottom";
  const vh = window.innerHeight;
  if (isPhone()) return spot.top + spot.height / 2 > vh * 0.5 ? "top" : "bottom";
  // The laptop's card stands at the bottom left, about 420 by 360: over it, the card goes to the top left.
  return spot.left < 440 && spot.top + spot.height > vh - 380 ? "top" : "bottom";
}

/**
 * Julia's lesson card: where the lesson stands, her words for the step (or why its control isn't on screen), its picture,
 * a question's answers, a do step's state, and Back, Next and Leave. Drawn from the running lesson; the guard tests draw it
 * for every step of every lesson.
 */
export function LessonCard({ r, x, missing = false, place = "bottom" }: { r: Running; x: Ctx; missing?: boolean; place?: "top" | "bottom" }): JSX.Element {
  const l = r.lesson;
  const st = l.steps[r.step]!;
  const n = l.steps.length;
  const last = r.step === n - 1;
  const showMe = showingMe(r, r.step);
  const met = st.kind === "do" && stepMet(r, r.step);
  const open = nextOpen(r);
  const words = (() => {
    if (st.kind === "say") return wordsOf(st.say, x);
    if (st.kind === "check") return wordsOf(st.ask, x);
    if (st.kind === "show") return wordsOf(missing ? st.notHere : st.say, x);
    if (showMe) return wordsOf(missing ? st.showMe.notHere : st.showMe.say, x);
    return wordsOf(st.say, x);
  })();
  const picked = st.kind === "check" ? r.answers.get(r.step) : undefined;
  // The lesson's article in the wiki, where the wiki has it (wikilink.ts): no button leads to a page that isn't there.
  const wiki = wikiHas(l.wiki);
  return (
    <div class={cls("lessoncard", `at-${place}`, `step-${st.kind}`)} role="region" aria-label={SCHOOL.lessonLabel(l.title)}>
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
      {st.kind === "do" ? (
        <div class="dostate">
          {showMe ? <p class="small muted">{SCHOOL.showing}</p> : met ? <p class="small good">{wordsOf(st.doneSay, x)}</p> : <p class="small">{SCHOOL.waiting}</p>}
          {!showMe && !met ? <p class={cls("small", x.live ? "warn" : "muted")}>{x.live ? SCHOOL.live : SCHOOL.test}</p> : null}
        </div>
      ) : null}
      <div class="row lessonsteps">
        <Btn sm disabled={r.step === 0} help="school.prev" shut={r.step === 0 ? SCHOOL.firstShut : null} onClick={prevStep}>
          {SCHOOL.back}
        </Btn>
        {st.kind === "do" && !met ? (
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

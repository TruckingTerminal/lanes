import { GAME_CONFIG } from "../game.js";
import { bumpData, isPhone, onWorldReset, S, toast, type SheetStop } from "../state.js";
import type { Tab } from "../tabs.js";
import { COURSES, lessonById } from "./catalog.js";
import { refold, unfoldIn, type Ctx, type FoldEl, type Lesson, type Step } from "./kit.js";
import type { HelpKey } from "../helplines.js";
import { markOf, writeMark } from "./progress.js";
import { SCHOOL } from "./words.js";

/** The phone layout now; false where there is no window (a test). */
const phone = (): boolean => typeof window !== "undefined" && isPhone();

/**
 * The school's running state: whether its list is open, and the lesson under way with its step. Page state only, one
 * world's: a new world (state.ts resetWorldState) closes both. Progress is progress.ts's.
 *
 * A lesson never presses anything for the player. A show or do step opens its screen by setting the page's own state
 * (kit.ts go), as a tab tap would; Leave puts that state back as it was when the lesson began; the game's speed is never
 * touched.
 */

/** Where the player was when a lesson began: what Leave puts back. */
interface Origin {
  tab: Tab;
  openLoad: number | null;
  selTruck: number | null;
  sheet: SheetStop;
  guidePage: string;
  person: { id: number | null; back: Tab | null };
  cityView: number | null;
  /** The page state the kit's openers set (kit.ts go): each put back at Leave. */
  limitsSheet?: number | null;
  waysOut?: number | null;
  ladder?: number | null;
  intel?: typeof S.intel;
  entry?: typeof S.entry;
  selHub?: number | null;
  ratesEq?: typeof S.ratesEq;
  /** The company in view (the carrier, or the brokerage once there is one). */
  inView?: "carrier" | "brokerage";
  /** Begun from the school's list: Leave goes back to it. */
  school: boolean;
}
export interface Running {
  lesson: Lesson;
  step: number;
  origin: Origin;
  /** Do steps turned into show steps by "Just show me". */
  showMe: Set<number>;
  /** The answer picked on each check step. */
  answers: Map<number, number>;
  /** Do steps whose check has been met (it stays met, whatever the game does after). */
  met: Set<number>;
  /** What each do step's check read when the step began. */
  starts: Map<number, unknown>;
  /** Whether this step's opener opened its screen (null: the step has none). */
  opened: boolean | null;
  /**
   * A do step whose control can't be on screen now (its opener said no, or its look found nothing): the card says the
   * step's not-here words and Next goes on (the lesson layer sets it, school/LessonCard.tsx).
   */
  absent?: boolean;
}

const R = { list: false, lesson: null as Running | null };

onWorldReset(() => {
  R.list = false;
  R.lesson = null;
});

/** What a lesson's words and checks read now. */
export function ctxNow(): Ctx {
  const g = S.game;
  return { cfg: GAME_CONFIG, w: g?.w ?? null, c: g ? (g.carrier ?? g.player ?? null) : null, live: !!g && g.kind !== "test" };
}

/** The school's list is open over the panel. */
export const schoolOpen = (): boolean => R.list && !R.lesson;
/** The lesson under way, if any. */
export const running = (): Running | null => R.lesson;

/** What had focus when the school was opened (its door on More, a menu row), for its Back (schoolFocusBack). */
let openedBy: HTMLElement | null = null;

/** Opens the school's list over the panel, from the menu, More or a door. */
export function openSchool(): void {
  const at = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
  openedBy = at && at !== document.body && !at.closest(".backbtn") ? at : null;
  R.list = true;
  if (phone()) S.sheet = "full";
  bumpData();
}
export function closeSchool(): void {
  R.list = false;
  bumpData();
}

/** Whether an element stands on the page now and can take focus. */
const shown = (el: Element | null | undefined): el is HTMLElement => !!el && el.isConnected && el.getClientRects().length > 0 && !(el as HTMLButtonElement).disabled;

/**
 * After the school's Back, once the screen under it is drawn: focus on what opened the school if it still stands, else on
 * the school's door on More, else on the screen's heading. Only when focus has nowhere else to be (a lesson in between
 * takes what opened the school with it), as Back.tsx returnFocus.
 */
export function schoolFocusBack(): void {
  if (typeof document === "undefined") return;
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && now.isConnected && !now.closest(".backbtn")) return;
  const door = [...document.querySelectorAll<HTMLElement>('[data-help="more.school"]')].find(shown);
  const head = [...document.querySelectorAll<HTMLElement>(".panelbox .panel-head h2, .panelbox h2")].find(shown);
  const to = shown(openedBy) ? openedBy : (door ?? head);
  if (!to) return;
  if (to === head) to.tabIndex = -1;
  to.focus({ preventScroll: true });
  to.scrollIntoView?.({ block: "nearest" });
}

/** The step a lesson opens at: where it was left, or the top for one finished or not started. */
export function resumeStep(l: Lesson): number {
  const m = markOf(S.game?.w ?? null, l.id);
  return m && !m.done ? Math.min(Math.max(0, m.step), l.steps.length - 1) : 0;
}

/** Starts a lesson by id; false for an id the school doesn't hold. From the list, Leave goes back to the list. */
export function startLesson(id: string, fromSchool = R.list): boolean {
  const l = lessonById(id);
  if (!l || !l.steps.length) return false;
  const origin: Origin = R.lesson?.origin ?? {
    tab: S.tab,
    openLoad: S.openLoad,
    selTruck: S.selTruck,
    sheet: S.sheet,
    guidePage: S.guidePage,
    person: { ...S.person },
    cityView: S.cityView,
    limitsSheet: S.limitsSheet,
    waysOut: S.waysOut,
    ladder: S.ladder,
    intel: { ...S.intel },
    entry: { ...S.entry },
    selHub: S.selHub,
    ratesEq: S.ratesEq,
    ...(S.game ? { inView: S.game.inView } : {}),
    school: fromSchool,
  };
  R.list = false;
  R.lesson = { lesson: l, step: resumeStep(l), origin, showMe: new Set(), answers: new Map(), met: new Set(), starts: new Map(), opened: null };
  enterStep();
  return true;
}
/** For any screen: starts a lesson from where the player is; Leave comes back here. */
export const takeLesson = (id: string): boolean => startLesson(id, false);

/** Whether a do step is to be shown rather than done. */
export const showingMe = (r: Running, i: number): boolean => r.showMe.has(i);

/** Opens the step's screen, notes what its check reads now, and writes the place. */
function enterStep(): void {
  const r = R.lesson;
  if (!r) return;
  const st = r.lesson.steps[r.step]!;
  const x = ctxNow();
  r.opened = null;
  r.absent = false;
  if (st.kind === "show" || st.kind === "do") {
    if (st.open) {
      try {
        r.opened = st.open.open(x);
      } catch {
        r.opened = false;
      }
    }
    if (st.kind === "do" && !r.starts.has(r.step)) r.starts.set(r.step, st.done.start(x));
    if (st.kind === "do" && r.opened === false) r.absent = true;
  }
  writeMark(x.w, r.lesson.id, r.step, false);
  bumpData();
}

/** Whether the do step at i is done: its check met once, it stays met. */
export function stepMet(r: Running, i: number): boolean {
  if (r.met.has(i)) return true;
  const st = r.lesson.steps[i];
  if (!st || st.kind !== "do" || !r.starts.has(i)) return false;
  let ok = false;
  try {
    ok = st.done.done(ctxNow(), r.starts.get(i));
  } catch {
    ok = false;
  }
  if (ok) r.met.add(i);
  return ok;
}

/** Whether Next is open on the step: a do step waits for its check, or for "Just show me". */
export function nextOpen(r: Running): boolean {
  const st: Step = r.lesson.steps[r.step]!;
  return st.kind !== "do" || showingMe(r, r.step) || stepMet(r, r.step) || !!r.absent;
}

/** The lesson layer's word on a do step's control: not on screen now (true), or there (false). Read by the card and Next. */
export function setAbsent(r: Running, step: number, absent: boolean): void {
  if (R.lesson !== r || r.step !== step || !!r.absent === absent) return;
  r.absent = absent;
  bumpData();
}

/**
 * Opens a step's folds among the page's summaries, only while that step of that lesson is still under way: a Leave (or
 * Next) that lands between the layer's looks shuts the folds once, and no late look opens them again.
 */
export function unfoldStep(r: Running, step: number, keys: readonly HelpKey[] | undefined, els: Iterable<FoldEl>): number {
  if (R.lesson !== r || r.step !== step) return 0;
  return unfoldIn(keys, els);
}

export function nextStep(): void {
  const r = R.lesson;
  if (!r || !nextOpen(r)) return;
  if (r.step >= r.lesson.steps.length - 1) return finishLesson();
  r.step++;
  enterStep();
}
export function prevStep(): void {
  const r = R.lesson;
  if (!r || r.step === 0) return;
  r.step--;
  enterStep();
}
/** "Just show me" on a do step, or back to doing it. */
export function setShowMe(on: boolean): void {
  const r = R.lesson;
  if (!r) return;
  if (on) r.showMe.add(r.step);
  else r.showMe.delete(r.step);
  bumpData();
}
export function pickAnswer(i: number): void {
  const r = R.lesson;
  if (!r) return;
  r.answers.set(r.step, i);
  bumpData();
}

/** Puts the page back where the lesson found it: what was open and selected, and the folds the lesson opened shut again. */
function restore(o: Origin): void {
  Object.assign(S, { tab: o.tab, openLoad: o.openLoad, selTruck: o.selTruck, sheet: o.sheet, guidePage: o.guidePage, person: o.person, cityView: o.cityView });
  // The kit's openers' state, where the lesson began with it read (a running lesson's origin from before has none).
  if ("limitsSheet" in o) S.limitsSheet = o.limitsSheet ?? null;
  if ("waysOut" in o) S.waysOut = o.waysOut ?? null;
  if ("ladder" in o) S.ladder = o.ladder ?? null;
  if (o.intel) S.intel = o.intel;
  if (o.entry) S.entry = o.entry;
  if ("selHub" in o) S.selHub = o.selHub ?? null;
  if (o.ratesEq) S.ratesEq = o.ratesEq;
  if (o.inView && S.game) S.game.inView = o.inView;
  // A way to pay or a hall's role asked for and not yet drawn (kit.ts go.dealerLoan, go.hall) is dropped.
  S.buyMode = null;
  S.hallRole = null;
  refold();
  R.list = o.school;
}

/** Leaves the lesson where it stands: its place is kept, and the player goes back where they were. */
export function leaveLesson(): void {
  const r = R.lesson;
  if (!r) return;
  writeMark(S.game?.w ?? null, r.lesson.id, r.step, false);
  R.lesson = null;
  restore(r.origin);
  bumpData();
}

/** The last step's Finish: the lesson is ticked, and the player goes back where they were. */
export function finishLesson(): void {
  const r = R.lesson;
  if (!r) return;
  writeMark(S.game?.w ?? null, r.lesson.id, 0, true);
  R.lesson = null;
  restore(r.origin);
  toast(SCHOOL.finished(r.lesson.title));
  bumpData();
}

// --- The address door ------------------------------------------------------------------------------------------------

/** The address text that starts a lesson: the game's address with this on its end, as the wiki links "Take this lesson". */
export const lessonAddress = (id: string): string => `#lesson=${encodeURIComponent(id)}`;
/** The lesson an address names, or null. */
export function lessonInAddress(hash: string): string | null {
  const m = /(?:^#|&)lesson=([^&]+)/.exec(hash);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]!);
  } catch {
    return null;
  }
}

let asked: string | null = null;
/** Reads `#lesson=<id>` now and whenever the address changes (main.tsx, once a page). */
export function installSchoolAddress(): void {
  if (typeof window === "undefined") return;
  const read = () => {
    const id = lessonInAddress(window.location.hash);
    if (id) {
      asked = id;
      bumpData();
    }
  };
  read();
  window.addEventListener("hashchange", read);
}
/**
 * The address's lesson, started once a world is on screen (the lesson layer calls it on each draw); the address is then
 * cleared, so a reload doesn't start it again. An id the school doesn't hold opens the school's list with a word.
 */
export function startAsked(): void {
  if (!asked || S.screen.kind !== "game" || !S.game) return;
  const id = asked;
  asked = null;
  try {
    history.replaceState(history.state, "", window.location.pathname + window.location.search);
  } catch {
    // A frame that may not change its address keeps it; the lesson starts once either way.
  }
  queueMicrotask(() => {
    if (!startLesson(id, false)) {
      openSchool();
      toast(SCHOOL.noSuchLesson, true);
    }
  });
}

/** Every lesson, for the list's counts. */
export const allLessons = (): Lesson[] => COURSES.flatMap((c) => c.lessons);

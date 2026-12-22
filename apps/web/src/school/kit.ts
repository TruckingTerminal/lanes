import type { EconomyConfig } from "@lanes/config";
import { handReachMi, MANUAL_BID_MAX_DEADHEAD_MI, type Company, type World } from "@lanes/engine";
import { boardRows } from "../board.js";
import { fdFull, hhmm, pct as pctOf } from "../format.js";
import type { HelpKey } from "../helplines.js";
import { bumpData, isPhone, myTrucks, S, setTab } from "../state.js";
import { tabOpen, type Tab } from "../tabs.js";
import { tabLocked } from "../tutorial.js";
import { boardable } from "../windowsui.js";

/** The phone layout now; false where there is no window (a test). */
const phone = (): boolean => typeof window !== "undefined" && isPhone();

/**
 * The school's kit: everything a writer needs to write a lesson, and nothing else to learn. A lesson is data: a file in
 * `school/lessons/<course>/<id>.ts` that exports `lesson({...})`, its steps made with the builders below. Its course lists
 * it in `school/lessons/<course>/index.ts`. The school (school/School.tsx) and the lesson card (school/LessonCard.tsx) do
 * the rest: the screens, the spotlight, Back, Next and Leave, the progress, the help lines.
 *
 * Four kinds of step:
 * - say:   Julia explains, at most 60 words, with an optional picture (flow, timeline, bar, worked).
 * - show:  the lesson opens a screen itself and spotlights one real control by its `data-help` key.
 * - doIt:  Julia asks the player to do one thing; the lesson waits for a check on the game's state. The card adds the
 *          "real and permanent" line in the shared world by itself, and offers "Just show me" there and in a test world.
 * - ask:   one question, two or three answers, a kind word either way. Never a score.
 *
 * Words are a string, or a function of the context (Ctx) when they carry a figure: a figure comes from the config through
 * code (`x.cfg`), never typed by hand. Words that read the world (`x.w`, `x.c`) must still read well with both null.
 */

// --- What words and checks read -------------------------------------------------------------------------------------

/** What a lesson's words and checks read. */
export interface Ctx {
  /** The config the player meets (game.ts GAME_CONFIG). */
  cfg: EconomyConfig;
  /** The world on screen, or null (no game yet, or a guard test). */
  w: World | null;
  /** The player's company in view (the carrier first), or null before one is chosen. */
  c: Company | null;
  /** The shared live world, where every order is real and permanent; false in a private test world. */
  live: boolean;
}

/** Julia's words: plain, or worked out from the context for a figure. */
export type Words = string | ((x: Ctx) => string);
/** Julia's face for a step (her portrait's moods). */
export type Mood = "idle" | "wave" | "point" | "laugh";
/** The control a step points at, by its help key; with several, the first one on screen wins (a card or a table row). */
export type Target = HelpKey | readonly HelpKey[];

// --- Pictures: drawn as inline SVG in the game's palette (school/Picture.tsx) ---------------------------------------

/** The tone of a part: plain, money in (good), money out (bad), or the accent. */
export type Tone = "plain" | "good" | "bad" | "accent";
/** Boxes left to right with an arrow between each pair, each arrow with its own words. */
export interface FlowPic {
  kind: "flow";
  boxes: readonly Words[];
  /** One fewer than the boxes: the words on each arrow ("" for none). */
  arrows: readonly Words[];
  caption?: Words;
}
/** Marks along a line: a day, an hour, a step. `at` is where on the line, in the unit's own numbers. */
export interface TimelinePic {
  kind: "timeline";
  marks: readonly { at: number | ((x: Ctx) => number); label: Words }[];
  caption?: Words;
}
/** One bar split in parts by their values: where a load's money goes, say. */
export interface BarPic {
  kind: "bar";
  parts: readonly { label: Words; value: number | ((x: Ctx) => number); tone?: Tone }[];
  caption?: Words;
}
/** A worked figure: rows of a label and a value, and a total under a line. */
export interface WorkedPic {
  kind: "worked";
  rows: readonly { label: Words; value: Words; tone?: Tone }[];
  total?: { label: Words; value: Words; tone?: Tone };
  caption?: Words;
}
export type Picture = FlowPic | TimelinePic | BarPic | WorkedPic;

// --- Openers: a step opens a screen by itself (never by pressing a control) -----------------------------------------

/** Opens a screen; true when it is open now (false: shut for now, the step says why with its `notHere`). */
export interface Opener {
  id: string;
  open: (x: Ctx) => boolean;
}

// --- Checks: what proves a do step happened ------------------------------------------------------------------------

/** `start` reads the game when the step begins; `done` is true once what the player was asked has happened since. */
export interface Check<T = unknown> {
  id: string;
  start(x: Ctx): T;
  // A method, so a Check<string[]> stands where a Check<unknown> is asked for.
  done(x: Ctx, start: T): boolean;
}

// --- Steps ---------------------------------------------------------------------------------------------------------

export interface SayStep {
  kind: "say";
  say: Words;
  mood?: Mood;
  picture?: Picture;
}
export interface ShowStep {
  kind: "show";
  say: Words;
  target: Target;
  /** Opens the screen the control stands on; without one, the step points at what is on screen now. */
  open?: Opener;
  /** What the step would show and why it isn't there now: said in place of an empty spotlight. */
  notHere: Words;
  mood?: Mood;
}
export interface DoStep {
  kind: "do";
  /** What to do, in Julia's words. The card adds the shared world's "this is real" line by itself. */
  say: Words;
  done: Check;
  /** Said once the check is met. */
  doneSay: Words;
  /** The control to press, spotlighted while the step waits. */
  target?: Target;
  open?: Opener;
  /** "Just show me": the step as a show step, for a player who'd rather watch. */
  showMe: { say: Words; target: Target; notHere: Words };
  mood?: Mood;
}
export interface Answer {
  text: Words;
  right: boolean;
  /** Julia's word on this answer: kind either way. */
  reply: Words;
}
export interface CheckStep {
  kind: "check";
  ask: Words;
  answers: readonly Answer[];
  mood?: Mood;
}
export type Step = SayStep | ShowStep | DoStep | CheckStep;

// --- Lessons and courses -------------------------------------------------------------------------------------------

export interface Lesson {
  /** Unique across the school, lowercase words joined by hyphens; the address door (#lesson=<id>) uses it. */
  id: string;
  /** The course it is listed in (its folder under lessons/). */
  course: string;
  title: string;
  /** What the player can do after it, in one sentence. */
  aim: string;
  /** About how long it takes, in real minutes. */
  minutes: number;
  /** The wiki article it links (its id in the wiki). */
  wiki: string;
  /** At most 12. */
  steps: readonly Step[];
}
export interface Course {
  id: string;
  title: string;
  /** One line under its title. */
  blurb: string;
  lessons: readonly Lesson[];
  /**
   * A system designed and taught but not in the game yet (the Back Lot): listed last under its own heading with a badge
   * and FUTURE_LINE. Its lessons use say and ask steps only (no show, no doIt: there is nothing on screen to point at),
   * still count toward progress and still link their wiki articles. The guard test holds it.
   */
  future?: boolean;
}

/** What the school says under a future season's heading. */
export const FUTURE_LINE = "Coming in a future season. Not in the game yet; details may change before it ships.";
/** The kinds of step a future season's lesson may use. */
export const FUTURE_KINDS: readonly Step["kind"][] = ["say", "check"];

/** The most steps a lesson has, and the most words a step says (each reply of a question counted on its own). */
export const MAX_STEPS = 12;
export const MAX_WORDS = 60;

// --- Builders ------------------------------------------------------------------------------------------------------

/** A lesson. Typed, so a missing part fails to compile; the guard test checks the rest. */
export const lesson = (l: Lesson): Lesson => l;
/** A course: its lessons in the order a player takes them. `future: true` marks a future season's course. */
export const course = (c: Course): Course => c;

/** Julia explains. */
export const say = (words: Words, o: { mood?: Mood; picture?: Picture } = {}): SayStep => ({ kind: "say", say: words, ...o });
/** The lesson opens a screen and spotlights one control on it. */
export const show = (target: Target, words: Words, o: { notHere: Words; open?: Opener; mood?: Mood }): ShowStep => ({ kind: "show", say: words, target, ...o });
/** Julia asks the player to do one thing, and waits until `done` says it happened. */
export const doIt = (words: Words, o: { done: Check; doneSay: Words; showMe: DoStep["showMe"]; target?: Target; open?: Opener; mood?: Mood }): DoStep => ({ kind: "do", say: words, ...o });
/** One question with two or three answers. */
export const ask = (question: Words, answers: readonly Answer[], o: { mood?: Mood } = {}): CheckStep => ({ kind: "check", ask: question, answers, ...o });
/** An answer that is right, and Julia's word on it. */
export const right = (text: Words, reply: Words): Answer => ({ text, right: true, reply });
/** An answer that isn't, and Julia's kind word on it. */
export const wrong = (text: Words, reply: Words): Answer => ({ text, right: false, reply });

/** Pictures. */
export const flow = (boxes: readonly Words[], arrows: readonly Words[], caption?: Words): FlowPic => ({ kind: "flow", boxes, arrows, ...(caption ? { caption } : {}) });
export const timeline = (marks: TimelinePic["marks"], caption?: Words): TimelinePic => ({ kind: "timeline", marks, ...(caption ? { caption } : {}) });
export const bar = (parts: BarPic["parts"], caption?: Words): BarPic => ({ kind: "bar", parts, ...(caption ? { caption } : {}) });
export const worked = (rows: WorkedPic["rows"], total?: WorkedPic["total"], caption?: Words): WorkedPic => ({ kind: "worked", rows, ...(total ? { total } : {}), ...(caption ? { caption } : {}) });

/** Figures as the game writes them: `fig.pct(0.03)` "3%", `fig.fd(1234.5)` "1,235", `fig.hour(6)` "06:00". */
export const fig = {
  pct: (x: number): string => pctOf(x),
  fd: (x: number): string => fdFull(x),
  hour: (h: number): string => hhmm(h * 60),
  /** A plain whole number with separators. */
  n: (x: number): string => fdFull(x),
};

// --- Openers -------------------------------------------------------------------------------------------------------

/** Whether a tab is open to this company now (the first load's lock, a teaser not opened yet). */
function tabFree(x: Ctx, tab: Tab): boolean {
  return !!x.w && !tabLocked(x.w, x.c, tab) && tabOpen(tab, x.w, x.c);
}

export const go = {
  /** Opens a tab, as a tap on it would, with no load sheet over it. */
  tab: (tab: Tab): Opener => ({
    id: `tab:${tab}`,
    open: (x) => {
      if (!tabFree(x, tab)) return false;
      if (tab === "loads") S.openLoad = null;
      setTab(tab);
      if (phone()) S.sheet = "full";
      return true;
    },
  }),
  /** The load board, its list in view. */
  board: (): Opener => ({ ...go.tab("loads"), id: "board" }),
  /** One load's sheet: the first load on the board the company's first free truck can take. */
  loadSheet: (): Opener => ({
    id: "loadSheet",
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "loads")) return false;
      const w = x.w;
      const c = x.c;
      for (const t of myTrucks().filter((t) => boardable(w, t))) {
        const maxDh = Math.max(Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI), Math.ceil(handReachMi(w, c, t)));
        const row = boardRows(w, c, t, { dest: "any", maxDh, query: "" }).find((r) => !r.block);
        if (!row) continue;
        S.selTruck = t.id;
        S.openLoad = row.l.id;
        setTab("loads");
        if (phone()) S.sheet = "full";
        bumpData();
        return true;
      }
      return false;
    },
  }),
  /** A page of Help (the in-game guide), by its id. */
  help: (page: string): Opener => ({
    id: `help:${page}`,
    open: (x) => {
      if (!tabFree(x, "guide")) return false;
      S.guidePage = page;
      setTab("guide");
      return true;
    },
  }),
};

// --- Checks --------------------------------------------------------------------------------------------------------

/** The ids of the loads bid on by hand, and the trucks' standing bids in the world: a new one is a bid placed. */
const bidsNow = (x: Ctx): string[] => {
  const mine = new Set(myTrucks().map((t) => t.id));
  const world = x.w ? [...x.w.manualBids].filter(([t]) => mine.has(t)).map(([t, b]) => `w${t}:${b.loadId}:${b.rate}`) : [];
  return [...[...S.handBids].map(([id, b]) => `h${id}:${b.rate}`), ...world];
};

export const did = {
  /** The player opened a tab. */
  openTab: (tab: Tab): Check<null> => ({ id: `openTab:${tab}`, start: () => null, done: () => S.tab === tab }),
  /** The player opened a load's sheet on the board (another one than at the step's start). */
  openLoadSheet: (): Check<number | null> => ({ id: "openLoadSheet", start: () => (S.tab === "loads" ? S.openLoad : null), done: (_x, was) => S.tab === "loads" && S.openLoad !== null && S.openLoad !== was }),
  /** The player placed a bid by hand, or changed one, since the step began. */
  bid: (): Check<string[]> => ({ id: "bid", start: bidsNow, done: (x, was) => bidsNow(x).some((k) => !was.includes(k)) }),
  /** The player booked a load by hand since the step began. */
  book: (): Check<number[]> => ({ id: "book", start: () => [...S.bookedLoads], done: (_x, was) => [...S.bookedLoads].some((id) => !was.includes(id)) }),
  /** Anything the player can change: done once `read` gives another value than at the start (compared as JSON). */
  change: (id: string, read: (x: Ctx) => unknown): Check<string> => ({ id, start: (x) => JSON.stringify(read(x) ?? null), done: (x, was) => JSON.stringify(read(x) ?? null) !== was }),
  /** Done once `test` holds (it may hold already: then the step is done at once). */
  reach: (id: string, test: (x: Ctx) => boolean): Check<null> => ({ id, start: () => null, done: (x) => test(x) }),
};

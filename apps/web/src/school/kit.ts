import type { EconomyConfig, Equipment } from "@lanes/config";
import { crewed, handReachMi, NEW_TRUCK, MANUAL_BID_MAX_DEADHEAD_MI, ordersWaitForHand, windowsOn, type Company, type Staff, type Truck, type World } from "@lanes/engine";
import { shutsBeforeRound } from "../bidrail.js";
import { bidRange, boardRows, type BoardRow } from "../board.js";
import { exitsFor } from "../exits.js";
import { fdFull, hhmm, pct as pctOf } from "../format.js";
import { GAME_CONFIG } from "../game.js";
import { isHelpKey, type HelpKey } from "../helplines.js";
import { intelRows } from "../intel.js";
import { limitsShown } from "../limitsui.js";
import { lensOn } from "../marketlens.js";
import { worldMark } from "../onboard.js";
import { reserveCard } from "../reserveui.js";
import { canRival, readKept, rivalsOf } from "../rivals.js";
import { bumpData, isPhone, myTrucks, S, setTab, SPEEDS } from "../state.js";
import { navOf, tabDef, tabOpen, type Tab } from "../tabs.js";
import { tabLocked } from "../tutorial.js";
import { choosing, ringedHubs } from "../ui/ChooseHub.js";
import { feesPageLeft, feesPageOpen, feesShown, openFees, type FeePart } from "../ui/FeeNotice.js";
import { buyRoom, floorItems, payWay, type Floor, type FloorItem } from "../ui/panels/Showroom.js";
import { buyingNew } from "../figures.js";
import { boardable } from "../windowsui.js";
import { placeOf } from "./places.js";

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
/**
 * One control among several that share a help key, told apart by the word the screen gives it (its `data-help-arg`): More's
 * tiles carry their screen's name, `"more.soon@Business"`. Made with `keyAt(key, arg)`; the guard test holds its key to the
 * help registry.
 */
export type KeyAt = `${string}@${string}`;
/** The control a step points at, by its help key; with several, the first one on screen wins (a card or a table row). */
export type Target = HelpKey | KeyAt | readonly (HelpKey | KeyAt)[];

/** A key and the word that picks one control among those sharing it: `keyAt("more.soon", "Business")`. */
export const keyAt = (key: HelpKey, arg: string): KeyAt => `${key}@${arg}`;
/** The help key of a target's entry (`"more.soon@Business"` gives `"more.soon"`). */
export const keyOf = (k: string): HelpKey => k.split("@")[0] as HelpKey;
/** The word an entry picks its control by, or null for a plain key. */
export const argOf = (k: string): string | null => (k.includes("@") ? k.slice(k.indexOf("@") + 1) : null);
/**
 * One screen's tile on More, whichever way it is drawn now: open (`more.tile.<tab>`), not open yet (`more.soon`) or shut
 * until the first load (`more.tileShut`), each for that screen's tile alone. `show(moreTile("business"), ...)`.
 */
export function moreTile(tab: Tab): readonly (HelpKey | KeyAt)[] {
  const label = tabDef(tab)?.label ?? tab;
  const own = `more.tile.${tab}`;
  return [...(isHelpKey(own) ? [own] : []), keyAt("more.soon", label), keyAt("more.tileShut", label)];
}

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
/**
 * One bar split in parts by their values: where a load's money goes, say. The parts' shares add to 100%; a part marked
 * `extra` comes on top of them, drawn past the whole and said as what it adds ("+4%").
 */
export interface BarPic {
  kind: "bar";
  parts: readonly { label: Words; value: number | ((x: Ctx) => number); tone?: Tone; extra?: true }[];
  caption?: Words;
}
/**
 * Figures side by side, each a share of its own (0 to 1): the odds with each fitting, say. Each has a bar of its own on a
 * track that is the whole, and is said as it is. For parts that make up one whole, BarPic.
 */
export interface BarsPic {
  kind: "bars";
  rows: readonly { label: Words; value: number | ((x: Ctx) => number); tone?: Tone }[];
  caption?: Words;
}
/** A worked figure: rows of a label and a value, and a total under a line. */
export interface WorkedPic {
  kind: "worked";
  rows: readonly { label: Words; value: Words; tone?: Tone }[];
  total?: { label: Words; value: Words; tone?: Tone };
  caption?: Words;
}
export type Picture = FlowPic | TimelinePic | BarPic | BarsPic | WorkedPic;

// --- Openers: a step opens a screen by itself (never by pressing a control) -----------------------------------------

/** Opens a screen; true when it is open now (false: shut for now, the step says why with its `notHere`). */
export interface Opener {
  id: string;
  open: (x: Ctx) => boolean;
  /**
   * Folds to open once the screen is drawn, by their summary's help key, outer first (a `<details>` the page keeps no state
   * for, as the menu's ≡ and Money's folds). The lesson layer opens them; Leave shuts the ones it opened.
   */
  unfold?: readonly HelpKey[];
  /** The screen it brings up, by its note's key (help/screens.ts), where it has one: the guard test finds its "?" there. */
  screen?: string;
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
export const FUTURE_LINE = "Coming in a future season. It's not in the game yet, and details may change.";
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
export const bars = (rows: BarsPic["rows"], caption?: Words): BarsPic => ({ kind: "bars", rows, ...(caption ? { caption } : {}) });
export const worked = (rows: WorkedPic["rows"], total?: WorkedPic["total"], caption?: Words): WorkedPic => ({ kind: "worked", rows, ...(total ? { total } : {}), ...(caption ? { caption } : {}) });

/** Figures as the game writes them: `fig.pct(0.03)` "3%", `fig.fd(1234.5)` "1,235", `fig.hour(6)` "06:00". */
export const fig = {
  pct: (x: number): string => pctOf(x),
  /** A share as a percent to one decimal where it has one: `fig.pct1(0.015)` "1.5%", `fig.pct1(0.03)` "3%". */
  pct1: (x: number): string => `${Math.round(x * 1000) / 10}%`,
  fd: (x: number): string => fdFull(x),
  hour: (h: number): string => hhmm(h * 60),
  /** A plain whole number with separators. */
  n: (x: number): string => fdFull(x),
};

// --- The clock: read, never set -----------------------------------------------------------------------------------

/** The game's clock as the player sees it now, for a lesson's words. Read only: nothing here can change its speed. */
export interface ClockView {
  /** "live": the shared world, whose clock never stops; "test": a test world with its own speeds; "none": no world yet. */
  world: "live" | "test" | "none";
  /** The clock is moving now (the live world always; a test world unless paused or stopped). */
  running: boolean;
  /** The speed's name as the top bar gives it ("Paused", "Live pace", "Day a minute", "Day in 6 s", "Day in 2 s"). */
  pace: string;
  /** Real seconds a game day takes at this speed; null while it stands still. */
  secondsPerDay: number | null;
  /**
   * A test world at Live pace whose first load by hand is still to come: that load (booked or bid on) sets the clock to
   * Day a minute, so the player can watch it roll.
   */
  firstLoadSpeedsUp: boolean;
  /** The speed the first load by hand sets, by name ("Day a minute"). */
  firstLoadPace: string;
}
const FIRST_LOAD_SPEED = 2;
/** The clock now: `clock(x).running`, `clock(x).pace`. */
export function clock(x: Ctx): ClockView {
  const firstLoadPace = SPEEDS[FIRST_LOAD_SPEED]!.label;
  const perDay = (hps: number): number | null => (hps > 0 ? 24 / hps : null);
  if (!x.w) return { world: "none", running: false, pace: SPEEDS[0]!.label, secondsPerDay: null, firstLoadSpeedsUp: false, firstLoadPace };
  if (x.live) return { world: "live", running: true, pace: SPEEDS[1]!.label, secondsPerDay: perDay(SPEEDS[1]!.hoursPerSec), firstLoadSpeedsUp: false, firstLoadPace };
  const sp = SPEEDS[S.speed] ?? SPEEDS[0]!;
  const broken = !!(S.game as { broken?: unknown } | null)?.broken;
  const running = sp.hoursPerSec > 0 && !broken;
  return { world: "test", running, pace: running ? sp.label : SPEEDS[0]!.label, secondsPerDay: running ? perDay(sp.hoursPerSec) : null, firstLoadSpeedsUp: S.firstLoadPace && S.speed === 1, firstLoadPace };
}

// --- Openers -------------------------------------------------------------------------------------------------------

/**
 * An opener only moves the page: which tab is open, what is selected, which sheet or fold stands open. It never sends an
 * order, never spends, never changes a setting of the company and never touches the game's speed. Whatever page state an
 * opener sets, the runner (school/run.ts) saves when the lesson begins and puts back at Leave.
 */

/** Whether a tab is open to this company now (the first load's lock, a teaser not opened yet). */
function tabFree(x: Ctx, tab: Tab): boolean {
  return !!x.w && !!x.c && !tabLocked(x.w, x.c, tab) && tabOpen(tab, x.w, x.c);
}

/** Opens a tab as a tap on it would: a load sheet over the board shut, a person's or a company's page closed, Help at its front. */
function openTab(tab: Tab): void {
  if (tab === "loads") S.openLoad = null;
  if (tab === "intel") S.intel = { ...S.intel, card: null, back: null };
  if (tab === "guide") S.guidePage = HELP_FRONT;
  setTab(tab);
  if (phone()) S.sheet = "full";
}
/** Help's front page id (ui/panels/Guide.tsx HELP_HOME). */
const HELP_FRONT = "home";

/** The tabs under More (everything but the nav's four): go.more opens them. */
const UNDER_MORE = (tab: Tab): boolean => navOf(tab) === "more" && tab !== "more";

/** A truck of the player's that a pick holds for: the first in the Truck tab's order. */
export type TruckPick = (x: Ctx & { w: World; c: Company }, t: Truck) => boolean;
/** A person of the player's company that a pick holds for. */
export type PersonPick = (x: Ctx & { w: World; c: Company }, s: Staff) => boolean;

/** The context with a world and a company, or null. */
const withCo = (x: Ctx): (Ctx & { w: World; c: Company }) | null => (x.w && x.c ? (x as Ctx & { w: World; c: Company }) : null);

/** Picks for go.truck: the first truck the pick holds for is opened. */
export const truckIs = {
  any: (() => true) as TruckPick,
  idle: ((_x, t) => t.status === "idle") as TruckPick,
  /** On the road with a load in hand, or heading to its pickup. */
  working: ((_x, t) => t.loadId !== null) as TruckPick,
  /** Without a driver in its seat. */
  noDriver: ((_x, t) => !crewed(t)) as TruckPick,
  /** One the board may book for now (idle, or able to book ahead). */
  free: ((x, t) => boardable(x.w, t)) as TruckPick,
};

/** A load on the board that a pick holds for. */
export type LoadPick = (x: Ctx & { w: World; c: Company }, r: BoardRow) => boolean;
/** Picks for go.sheetWhere. */
export const loadIs = {
  any: (() => true) as LoadPick,
  /** Open to a bid: its pickup doesn't close before the next round, and a bid range above break-even. */
  biddable: ((x, r) => {
    if (windowsOn(x.w) && shutsBeforeRound(x.w, r.l)) return false;
    const [lo, hi] = bidRange(x.w, r.l, r.be, x.c);
    return hi - lo >= 0.005;
  }) as LoadPick,
  /** Posted by a company (a shipper's or a broker's own page to open). */
  posted: ((_x, r) => r.l.brokerId !== null || r.l.shipperId !== null) as LoadPick,
};

/** A load's sheet for go.loadSheet and go.sheetWhere: the first load the pick holds for; with `fallback`, else any it can take. */
function sheetOpener(pick: LoadPick, fallback: boolean, folds: readonly HelpKey[]): Opener {
  return {
    id: `sheet:${folds.join(",")}`,
    screen: "loads",
    unfold: folds,
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "loads")) return false;
      const xc = { ...x, w: x.w, c: x.c };
      let best: { t: Truck; id: number } | null = null;
      let any: { t: Truck; id: number } | null = null;
      for (const t of myTrucks().filter((t) => boardable(xc.w, t))) {
        const maxDh = Math.max(Math.min(300, MANUAL_BID_MAX_DEADHEAD_MI), Math.ceil(handReachMi(xc.w, xc.c, t)));
        const rows = boardRows(xc.w, xc.c, t, { dest: "any", maxDh, query: "" }).filter((r) => !r.block);
        any ??= rows[0] ? { t, id: rows[0].l.id } : null;
        const hit = rows.find((r) => pick(xc, r));
        if (hit) {
          best = { t, id: hit.l.id };
          break;
        }
      }
      const at = best ?? (fallback ? any : null);
      if (!at) return false;
      S.selTruck = at.t.id;
      S.openLoad = at.id;
      setTab("loads");
      if (phone()) S.sheet = "full";
      bumpData();
      return true;
    },
  };
}

export const go = {
  /** Opens a tab, as a tap on it would, with no load sheet over it. */
  tab: (tab: Tab): Opener => ({
    id: `tab:${tab}`,
    screen: TAB_SCREEN[tab],
    open: (x) => {
      if (!tabFree(x, tab)) return false;
      openTab(tab);
      return true;
    },
  }),
  /** The load board, its list in view. */
  board: (): Opener => ({ ...go.tab("loads"), id: "board" }),
  /**
   * One load's sheet: the first load on the board the company's first free truck can take, one still open to a bid before its
   * pickup closes where there is one; `folds` opened on it ("sheet.shipper").
   */
  loadSheet: (...folds: HelpKey[]): Opener => ({ ...sheetOpener(loadIs.biddable, true, folds), id: folds.length ? `loadSheet:${folds.join(",")}` : "loadSheet" }),
  /** A load's sheet: the first load a free truck can take that the pick holds for (`loadIs.posted`, or your own). False with none. */
  sheetWhere: (pick: LoadPick, ...folds: HelpKey[]): Opener => sheetOpener(pick, false, folds),
  /** A page of Help (the in-game guide), by its id. */
  help: (page: string): Opener => ({
    id: `help:${page}`,
    screen: "guide",
    open: (x) => {
      if (!tabFree(x, "guide")) return false;
      S.guidePage = page;
      setTab("guide");
      return true;
    },
  }),
  /**
   * More, or one of the screens under it by its tab (`go.more("staff")`, `go.more("rates")`), at its front: no person's or
   * company's page open, Help at its front. False while that screen is shut (the first load's lock, a teaser not open yet).
   */
  more: (page?: Tab): Opener => {
    const tab = page ?? "more";
    return {
      id: page ? `more:${page}` : "more",
      screen: TAB_SCREEN[tab],
      open: (x) => {
        if (page !== undefined && !UNDER_MORE(page)) return false;
        if (!tabFree(x, tab)) return false;
        openTab(tab);
        return true;
      },
    };
  },
  /** A tab with folds opened on it, by their summary's key, outer first: `go.fold("money", "money.reserveFold")`. */
  fold: (tab: Tab, ...folds: HelpKey[]): Opener => ({ ...go.tab(tab), id: `fold:${tab}:${folds.join(",")}`, unfold: folds }),
  /**
   * The Fees page, an inner page of Money (ui/panels/Fees.tsx), at one of its parts: `"cash"` (the bill switch), `"ahead"`
   * (paying ahead), `"file"` (filing authority), `"bill"`, `"back"` (a closed company's way back). `"front"` is Money's own
   * front, with the Fees page shut and `folds` opened on it. False while Money is locked, and, but for the front, where the
   * company in view pays no fees. Leave shuts the page where a lesson opened it. Nothing is paid or switched.
   */
  fees: (part?: FeePart | "front", ...folds: HelpKey[]): Opener => ({
    id: `fees:${part ?? ""}${folds.length ? `:${folds.join(",")}` : ""}`,
    screen: part === "front" ? "money" : "fees",
    unfold: folds,
    open: (x) => {
      if (!tabFree(x, "money")) return false;
      if (part === "front") {
        feesPageLeft();
        openTab("money");
        return true;
      }
      if (!feesShown()) return false;
      if (!feesPageOpen()) unfolded.push(feesFold);
      openFees(part);
      if (phone()) S.sheet = "full";
      return true;
    },
  }),
  /**
   * The map and the bar over it, whatever screen is open (on a phone the sheet goes down to half, so the map shows): the
   * nav, the zoom, the company's name, Julia's What now?.
   */
  map: (): Opener => ({
    id: "map",
    open: (x) => {
      if (!x.w) return false;
      if (phone() && S.sheet === "full") S.sheet = "half";
      bumpData();
      return true;
    },
  }),
  /** The ≡ menu, open over the screen (the school, Help, the radio, sound, a note to the team). */
  menu: (): Opener => ({ id: "menu", unfold: ["menu.open"], open: (x) => !!x.w }),
  /**
   * A truck's card on the Truck tab: the first truck the pick holds for (`truckIs.idle`, or your own), selected and open, the
   * map following it; `folds` opened on its card (on a phone "truck.moreActions" opens the ⋯ row). False with no such truck.
   */
  truck: (pick: TruckPick = truckIs.any, ...folds: HelpKey[]): Opener => ({
    id: `truck:${folds.join(",")}`,
    screen: "fleet",
    unfold: folds,
    open: (x) => {
      const xc = withCo(x);
      if (!xc || !tabFree(x, "fleet")) return false;
      const t = myTrucks().find((t) => pick(xc, t));
      if (!t) return false;
      openTab("fleet");
      S.selTruck = t.id;
      bumpData();
      return true;
    },
  }),
  /**
   * The dispatcher's desk on the Truck tab, its fold open, with `folds` inside it opened too ("desk.moreRules", "desk.how",
   * "desk.didFold"). False while the dispatcher waits for the first bid by hand (the desk shows its switch alone then).
   */
  desk: (...folds: HelpKey[]): Opener => ({
    id: `desk:${folds.join(",")}`,
    screen: "desk",
    unfold: ["desk.fold", ...folds],
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "fleet") || ordersWaitForHand(x.w, x.c)) return false;
      S.limitsSheet = null;
      openTab("fleet");
      return true;
    },
  }),
  /**
   * The dispatcher's switch-on sheet (the region and the least a load must leave), as Let the dispatcher bid opens it. Opening
   * it changes nothing; only its own Switch on does. False where the world has no such sheet, or the dispatcher bids already.
   */
  limits: (): Opener => ({
    id: "limits",
    open: (x) => {
      if (!x.w || !x.c || !limitsShown(x.w) || !tabFree(x, "fleet")) return false;
      if (x.c.orders.some((o) => o.kind === "bid")) return false;
      openTab("fleet");
      S.limitsSheet = performance.now();
      bumpData();
      return true;
    },
  }),
  /**
   * A person's page on Staff: the first person the pick holds for, hired staff before the owner (by default the first hire,
   * else the owner). False while Staff is shut.
   */
  person: (pick: PersonPick = () => true): Opener => ({
    id: "person",
    screen: "person",
    open: (x) => {
      const xc = withCo(x);
      if (!xc || !tabFree(x, "staff")) return false;
      const team = xc.w.staffByCompany.get(xc.c.id) ?? [];
      const s = [...team.filter((s) => !s.owner), ...team.filter((s) => s.owner)].find((s) => pick(xc, s));
      if (!s) return false;
      openTab("staff");
      S.person = { id: s.id, back: "staff" };
      bumpData();
      return true;
    },
  }),
  /**
   * The pay card of the last delivery on the Truck tab (or the summary of several), with `folds` opened on it ("pay.adds",
   * or the summary's "pay.list"). False when no pay card is waiting: one comes with each delivery, until its OK.
   */
  pay: (...folds: HelpKey[]): Opener => ({
    id: `pay:${folds.join(",")}`,
    screen: "fleet",
    unfold: folds,
    open: (x) => {
      if (!S.delivered || !tabFree(x, "fleet")) return false;
      openTab("fleet");
      return true;
    },
  }),
  /** The board with the round's result on top (a bid won or lost). False when no result is waiting. */
  result: (): Opener => ({
    id: "result",
    screen: "loads",
    open: (x) => {
      if (!S.result || !tabFree(x, "loads")) return false;
      openTab("loads");
      return true;
    },
  }),
  /** The board with the bids out on top: a bid by hand waiting for its round. False with none out. */
  bidsOut: (): Opener => ({
    id: "bidsOut",
    screen: "loads",
    open: (x) => {
      if (!x.w || !tabFree(x, "loads")) return false;
      const w = x.w;
      const t = myTrucks().find((t) => {
        const b = w.manualBids.get(t.id);
        return !!b && w.loads.has(b.loadId);
      });
      if (!t) return false;
      openTab("loads");
      return true;
    },
  }),
  /**
   * The ways out of a town for an idle truck (the runs to where loads pay, and home), at the head of its board, as See the
   * ways out opens them. False with no idle truck that has a way out.
   */
  waysOut: (): Opener => ({
    id: "waysOut",
    screen: "loads",
    open: (x) => {
      const xc = withCo(x);
      if (!xc || !tabFree(x, "loads")) return false;
      const t = myTrucks().find((t) => t.status === "idle" && boardable(xc.w, t) && exitsFor(xc.w, xc.c, t).length > 0);
      if (!t) return false;
      openTab("loads");
      S.selTruck = t.id;
      S.waysOut = t.id;
      bumpData();
      return true;
    },
  }),
  /** Rates, with its market lens on the map (Rates turns it on by itself), for a trailer type when one is named. */
  rates: (eq?: Equipment): Opener => ({
    id: `rates:${eq ?? ""}`,
    screen: "rates",
    open: (x) => {
      if (!tabFree(x, "rates")) return false;
      openTab("rates");
      if (eq) S.ratesEq = eq;
      return true;
    },
  }),
  /**
   * Intel: its front, or a company's page. `"other"`: the first company Make it a rival stands for (rivalToMake), false with
   * none; `"own"`: your own.
   * `folds` opened on the front ("intel.every" lists every company, "intel.econ" the monthly report).
   */
  intel: (card?: "other" | "own", ...folds: HelpKey[]): Opener => ({
    id: `intel:${card ?? ""}:${folds.join(",")}`,
    screen: card ? "intel.card" : "intel",
    unfold: folds,
    open: (x) => {
      const xc = withCo(x);
      if (!x.w || !tabFree(x, "intel")) return false;
      let id: number | null = null;
      if (card === "own") id = xc?.c.id ?? null;
      if (card === "other") id = rivalToMake(x)?.id ?? null;
      if (card && id === null) return false;
      openTab("intel");
      if (id !== null) S.intel = { ...S.intel, card: id, back: "intel" };
      bumpData();
      return true;
    },
  }),
  /** A market's ladder (its steps with shippers), over Standing: your home market's by default. */
  ladder: (hub?: number): Opener => ({
    id: `ladder:${hub ?? ""}`,
    screen: "standing.ladder",
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "standing")) return false;
      openTab("standing");
      S.ladder = hub ?? x.c.homeHub;
      bumpData();
      return true;
    },
  }),
  /**
   * The Dealer on a floor ("lot", "listing", "new", "lease"), its first truck in view. False while the Dealer is shut or the
   * floor holds nothing now. The floor stays picked when the lesson is left (the Dealer keeps it to itself).
   */
  dealer: (floor?: Floor, ...folds: HelpKey[]): Opener => ({
    id: `dealer:${floor ?? ""}:${folds.join(",")}`,
    screen: "market",
    unfold: folds,
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "market")) return false;
      if (floor) {
        const it = floorItems(x.w, x.c)[floor]?.[0];
        if (!it) return false;
        S.dealerFocus = it.id;
      }
      openTab("market");
      return true;
    },
  }),
  /**
   * The player's brokerage: `"start"` the screen that starts one (under More), else its own places with the brokerage in
   * view: `"desk"` (Book), `"carriers"`, `"money"`. False without a brokerage (or, for start, while its layer is shut).
   */
  brokerage: (page: "start" | "desk" | "carriers" | "money" = "start"): Opener => ({
    id: `brokerage:${page}`,
    screen: page === "start" ? "brokerage" : page === "desk" ? "book" : page === "carriers" ? "carriers" : "broker.money",
    open: (x) => {
      const g = S.game;
      if (!g || !x.w) return false;
      if (page === "start") {
        if (!tabFree(x, "brokerage") || g.brokerage) return false;
        openTab("brokerage");
        return true;
      }
      if (!g.brokerage || !GAME_CONFIG.brokerage.enabled) return false;
      g.inView = "brokerage";
      openTab(page === "desk" ? "book" : page === "carriers" ? "carriers" : "money");
      return true;
    },
  }),
  /**
   * The first minutes, before a company: Julia's three cities (`"home"`), a city's card (`"card"`) or naming the company
   * (`"name"`), for the first of her three. False once the company exists.
   */
  hub: (stage: "home" | "card" | "name" = "home"): Opener => ({
    id: `hub:${stage}`,
    open: (x) => {
      const g = S.game;
      if (!x.w || !g || g.player || !choosing()) return false;
      const hub = stage === "home" ? null : (ringedHubs()[0] ?? null);
      if (stage !== "home" && hub === null) return false;
      S.entry = { ...S.entry, stage, hub };
      if (hub !== null) S.selHub = hub;
      bumpData();
      return true;
    },
  }),
  /**
   * The hiring hall on Staff with one role's list shown ("driver", "dispatcher", "manager", "poach": Hire away), as a press
   * on its filter shows it. False while Staff is shut. The role isn't put back at Leave (Staff starts on drivers each time
   * it opens).
   */
  hall: (role: "driver" | "dispatcher" | "manager" | "poach"): Opener => ({
    id: `hall:${role}`,
    screen: "staff",
    open: (x) => {
      if (!tabFree(x, "staff")) return false;
      openTab("staff");
      S.hallRole = role;
      bumpData();
      return true;
    },
  }),
  /**
   * The Dealer on the first truck a purchase loan is offered for (the lot, the listings, then new rigs; or the floor named),
   * shown with the loan picked as a press on Loan shows it: the loan's buy button (shop.buyLoan) and its terms
   * (shop.loanTerms), `folds` opened. Nothing is bought or ordered. False with no truck a loan is offered for.
   */
  dealerLoan: (floor?: Floor, ...folds: HelpKey[]): Opener => ({
    id: `dealerLoan:${floor ?? ""}:${folds.join(",")}`,
    screen: "market",
    unfold: folds,
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "market")) return false;
      const it = loanItem(x.w, x.c, floor);
      if (!it) return false;
      S.dealerFocus = it.id;
      S.buyMode = "loan";
      openTab("market");
      bumpData();
      return true;
    },
  }),
  /** The Dealer's lease floor on another carrier's lease offer (its Take the lease, shop.leaseTake). False with none on offer. */
  leaseOffer: (...folds: HelpKey[]): Opener => ({
    id: `leaseOffer:${folds.join(",")}`,
    screen: "market",
    unfold: folds,
    open: (x) => {
      if (!x.w || !x.c || !tabFree(x, "market")) return false;
      const it = floorItems(x.w, x.c).lease.find((i) => i.kind === "offer");
      if (!it) return false;
      S.dealerFocus = it.id;
      openTab("market");
      bumpData();
      return true;
    },
  }),
  /** The key's own place, as the kit's table says (school/places.ts): the opener and the condition its control shows on. */
  to: (key: HelpKey): Opener => ({
    id: `to:${key}`,
    get screen() {
      return placeOf(key)?.open?.screen;
    },
    get unfold() {
      return placeOf(key)?.open?.unfold;
    },
    open: (x) => {
      const p = placeOf(key);
      if (!p?.open) return false;
      if (p.shows && !p.shows(x)) return false;
      return p.open.open(x);
    },
  }),
};

/**
 * The first truck on the Dealer's floors a purchase loan is offered for, as the Dealer reads its way to pay (Dealer.tsx): a
 * used lot rig, another company's listing or a new rig (new rigs only with assets on: else one order in cash).
 */
export function loanItem(w: World, c: Company, floor?: Floor): FloorItem | null {
  const items = floorItems(w, c);
  const { onLease } = buyRoom(w, c);
  const floors: Floor[] = floor ? [floor] : ["lot", "listing", "new"];
  for (const f of floors)
    for (const it of items[f]) {
      if (!(it.kind === "lot" || it.kind === "listing" || (it.kind === "new" && w.cfg.assets.enabled))) continue;
      const way = payWay(w, c, it.price, onLease, it.shown?.col ?? NEW_TRUCK, it.block, "loan", it.shown ? buyingNew(w, c, it.shown.route, it.shown.spec, it.price, it.shown.sale) : undefined, it.shown?.sale);
      if (way.loanOn && way.mode === "loan") return it;
    }
  return null;
}

/**
 * The first company on Intel whose page draws Make it a rival (ui/panels/Intel.tsx MakeRival): one the player's carrier could
 * race and doesn't keep as a rival yet. Null with none, for a player with no carrier, and while Intel is locked.
 */
export function rivalToMake(x: Ctx): Company | null {
  const me = S.game?.carrier;
  if (!x.w || !me || me.role !== "carrier" || !tabFree(x, "intel")) return null;
  const kept = rivalsOf(x.w, me, worldMark(x.w, me, "rivals"));
  return intelRows(x.w).find((r) => canRival(me, r.c) && !kept.includes(r.c.id))?.c ?? null;
}

/** Each tab's screen, by its note's key (help/screens.ts), where the screen draws its "?". */
const TAB_SCREEN: Partial<Record<Tab, string>> = {
  fleet: "fleet",
  loads: "loads",
  money: "money",
  more: "more",
  iuliia: "iuliia",
  guide: "guide",
  company: "company",
  ranks: "ranks",
  intel: "intel",
  standing: "standing",
  staff: "staff",
  market: "market",
  finance: "finance",
  economy: "economy",
  business: "business",
  logbook: "logbook",
};

// --- Folds the lesson opens (the lesson layer, school/LessonCard.tsx) ---------------------------------------------------

/** What a fold opener needs of an element: the page's own, or the guard test's small DOM. */
export interface FoldEl {
  localName: string;
  parentNode: unknown;
  getAttribute(k: string): string | null;
}
type Openable = { open: boolean; localName: string };
/** The folds a lesson opened, in order: Leave (and a new lesson) shuts them again. */
const unfolded: Openable[] = [];
/** The Fees page a lesson opened (go.fees), kept among its folds so that Leave shuts it too. */
const feesFold: Openable = {
  localName: "details",
  get open() {
    return true;
  },
  set open(_on: boolean) {
    feesPageLeft();
  },
};

/**
 * Opens the folds whose summary carries one of the keys, outer first, among the elements given (the page's summaries);
 * each one opened is kept, for refold. Returns how many it opened. A fold already open is left alone and not kept.
 */
export function unfoldIn(keys: readonly HelpKey[] | undefined, els: Iterable<FoldEl>): number {
  if (!keys?.length) return 0;
  let n = 0;
  const list = [...els];
  for (const k of keys)
    for (const el of list) {
      if (el.localName !== "summary" || el.getAttribute("data-help") !== k) continue;
      const d = el.parentNode as Openable | null;
      if (!d || d.localName !== "details" || d.open) continue;
      d.open = true;
      unfolded.push(d);
      n++;
    }
  return n;
}
/** Shuts the folds the lesson opened, the last first (Leave). One the player has shut already stays shut. */
export function refold(): void {
  for (const d of unfolded.splice(0).reverse()) if (d.open) d.open = false;
}

// --- Places: where the player is, for the checks ------------------------------------------------------------------------

/** A place on the page: a tab, a card, a sheet or a fold, and whether the player is there now (read from the page). */
export interface Place {
  id: string;
  here: (x: Ctx) => boolean;
}
/** The open folds' summaries' keys on the page now (none where there is no page). */
const foldsOpen = (): Set<string> => {
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return new Set();
  return new Set([...document.querySelectorAll<HTMLElement>("details[open] > summary[data-help]")].map((e) => e.getAttribute("data-help") ?? ""));
};
export const place = {
  /** A tab, its panel in view. */
  tab: (tab: Tab): Place => ({ id: `tab:${tab}`, here: () => S.tab === tab }),
  /** The Truck tab with a truck selected (its card open). */
  truck: (): Place => ({ id: "truck", here: () => S.tab === "fleet" && (S.selTruck !== null || myTrucks().length === 1) }),
  /** A person's page on Staff. */
  person: (): Place => ({ id: "person", here: () => S.tab === "staff" && S.person.id !== null }),
  /** A load's sheet on the board. */
  sheet: (): Place => ({ id: "sheet", here: () => S.tab === "loads" && S.openLoad !== null }),
  /** A pay card on the Truck tab. */
  payCard: (): Place => ({ id: "payCard", here: () => S.tab === "fleet" && S.delivered !== null }),
  /** The plan: the Truck tab, where every truck's next three days stand (one truck: its strip, in its card). */
  plan: (): Place => ({ id: "plan", here: () => S.tab === "fleet" && myTrucks().length > 0 }),
  /** A fold open on the page, by its summary's key (a page read; never true where there is no page). */
  fold: (key: HelpKey): Place => ({ id: `fold:${key}`, here: () => foldsOpen().has(key) }),
  /** The ≡ menu open. */
  menu: (): Place => ({ id: "menu", here: () => foldsOpen().has("menu.close") }),
};

// --- Checks --------------------------------------------------------------------------------------------------------

/** The ids of the loads bid on by hand, and the trucks' standing bids in the world: a new one is a bid placed. */
const bidsNow = (x: Ctx): string[] => {
  const mine = new Set(myTrucks().map((t) => t.id));
  const world = x.w ? [...x.w.manualBids].filter(([t]) => mine.has(t)).map(([t, b]) => `w${t}:${b.loadId}:${b.rate}`) : [];
  return [...[...S.handBids].map(([id, b]) => `h${id}:${b.rate}`), ...world];
};
/** Each truck's load in hand and the one booked after it: a new one is a load a truck holds. */
const heldNow = (): string[] => myTrucks().flatMap((t) => [...(t.loadId !== null ? [`${t.id}:${t.loadId}`] : []), ...(t.nextLoadId !== undefined ? [`${t.id}:${t.nextLoadId}`] : [])]);
/** The carrier's standing orders of a kind, as saved in the world. */
const ordersOf = (x: Ctx, kind: string): unknown[] => (x.c ? x.c.orders.filter((o) => o.kind === kind) : []);
/** A place seen since the step began: `was` it there at the start, and has the player left it since. */
type Seen = { was: boolean; left: boolean };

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
  /** Done once either check is (each read from the step's start): "bid or book", say. */
  any: (...checks: Check[]): Check<unknown[]> => ({ id: `any(${checks.map((c) => c.id).join(",")})`, start: (x) => checks.map((c) => c.start(x)), done: (x, was) => checks.some((c, i) => c.done(x, was[i])) }),
  /** Done once every check is. */
  all: (...checks: Check[]): Check<unknown[]> => ({ id: `all(${checks.map((c) => c.id).join(",")})`, start: (x) => checks.map((c) => c.start(x)), done: (x, was) => checks.every((c, i) => c.done(x, was[i])) }),
  /**
   * The player opened a place since the step began (`place.tab("money")`, `place.person()`, `place.fold("desk.how")`). A
   * place already open at the start counts once the player has left it and come back.
   */
  opened: (p: Place): Check<Seen> => ({
    id: `opened:${p.id}`,
    start: (x) => ({ was: p.here(x), left: false }),
    done: (x, s) => {
      const here = p.here(x);
      if (!here) s.left = true;
      return here && (!s.was || s.left);
    },
  }),
  /** The player is at a place (it may hold already). */
  at: (p: Place): Check<null> => ({ id: `at:${p.id}`, start: () => null, done: (x) => p.here(x) }),
  /** A truck of the player's holds a load it didn't hold when the step began (in hand, or booked after the one in hand). */
  truckHolds: (): Check<string[]> => ({ id: "truckHolds", start: heldNow, done: (_x, was) => heldNow().some((k) => !was.includes(k)) }),
  /** The player has a bid in for a load, or a truck holds a new one: the next load, taken either way. */
  bidOrLoad: (): Check<unknown[]> => did.any(did.bid(), did.truckHolds()),
  /** A pay card was opened on the Truck tab since the step began (a delivery's, or one from the summary). */
  payCard: (): Check<Seen> => ({ ...did.opened(place.payCard()), id: "payCard" }),
  /** The market lens on the map is on (Rates turns it on by itself). */
  lensOn: (): Check<null> => did.reach("lensOn", () => lensOn()),
  /** The dispatcher bids: a bid order stands for the carrier, and it no longer waits for the first bid by hand. */
  dispatcherOn: (): Check<null> => did.reach("dispatcherOn", (x) => !!x.w && !!x.c && x.c.orders.some((o) => o.kind === "bid") && !ordersWaitForHand(x.w, x.c)),
  /** The carrier's standing orders of a kind ("floor", "bid", "bookNow", "homeTime", "region"...) changed and saved. */
  orders: (kind: string): Check<string> => did.change(`orders:${kind}`, (x) => ordersOf(x, kind)),
  /** The dispatcher's least margin (its floor) saved at a new figure. */
  floor: (): Check<string> => did.change("floor", (x) => ordersOf(x, "floor")),
  /** The dispatcher's empty miles to a pickup (its bid order's reach) saved at a new figure. */
  emptyMiles: (): Check<string> => did.change("emptyMiles", (x) => ordersOf(x, "bid").map((o) => (o as { maxDeadheadMi?: number }).maxDeadheadMi ?? null)),
  /** A truck that had no driver when the step began has one now. */
  seated: (): Check<number[]> => ({
    id: "seated",
    start: () => myTrucks().filter((t) => !crewed(t)).map((t) => t.id),
    done: (_x, was) => myTrucks().some((t) => was.includes(t.id) && crewed(t)),
  }),
  /** The Reserve holds money: its balance above zero. */
  reserve: (): Check<null> => did.reach("reserve", (x) => !!x.w && !!x.c && (reserveCard(x.w, x.c)?.balance ?? 0) >= 0.5),
  /** The player picked a rival, or swapped one, since the step began (Intel's rivals, kept in this browser). */
  rival: (): Check<string> => did.change("rival", (x) => (x.w && x.c ? readKept(worldMark(x.w, x.c, "rivals")) : null)),
  /** A search typed in Help's search box (a page read: the box keeps its words to itself). */
  search: (): Check<null> =>
    did.reach("search", () => {
      if (typeof document === "undefined" || typeof document.querySelector !== "function") return false;
      const box = document.querySelector<HTMLInputElement>('input[data-help="guide.search"]');
      return !!box && box.value.trim().length > 0;
    }),
};

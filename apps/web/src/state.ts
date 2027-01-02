import type { Equipment } from "@lanes/config";
import { useLayoutEffect, useState } from "preact/hooks";
import { dayOf, type Action, type ActionResult, type Company, type Truck } from "@lanes/engine";
import { LEVERS, RULESET, TestGame, type TestLog } from "./game.js";
import type { DbLike } from "./live.js";
import type { LiveSession } from "./shared/session.js";
import type { SignInAnswer } from "./server/link.js";
import { PLAY as SERVER_PLAY } from "./copy-server.js";
import { reasonEnd } from "./server/reasons.js";
import { saying } from "./server/saying.js";
import type { SentRecord } from "./server/world.js";
import type { AssetsLike } from "./keeper.js";
import { fd, grammar, hhmm, realUntil, TIER_NAME, TRAILER_NAME, FAC_NAME, usd } from "./format.js";
import type { LiveAction } from "./live.js";
import { VETTING_NAMES } from "@lanes/engine";
import type { Tab } from "./tabs.js";
import { freshOnboard, ONBOARD_KEY, parseOnboard, worldMark, type Onboard } from "./onboard.js";
import type { PayLine } from "./rolling.js";
import { TAB_OWNER } from "./tabowner.js";
import { tabLocked } from "./tutorial.js";
import { TUTORIAL } from "./copy.js";
import { PENDING } from "./copy-pending.js";
import { truckNumber, truckWordsIn } from "./trucknos.js";
import { datedReason } from "./leaseui.js";
import { feeRefusal, readAheadOrders } from "./feeview.js";
import { actionCue, play } from "./sound.js";

/**
 * The screen's shared state: which world is on screen, what is selected, and the
 * two change channels components subscribe to — `tick` every animation frame (the
 * clock), `data` when something the panels show has changed (at most a few times a
 * second). Mutable on purpose: the game loop writes it, components read it.
 */

declare const __LANES_TEST__: boolean | undefined;
/** The test build (the GitHub Pages site) has no shared store: it opens straight into a private test world. */
export const TEST_BUILD = typeof __LANES_TEST__ !== "undefined" && __LANES_TEST__;

export type Session = LiveSession | TestGame;
export type { Tab } from "./tabs.js";
/** The phone's sheet over the map (specs/first-ten-minutes.md, Layout): a strip with the state line, half, or full. */
export type SheetStop = "strip" | "half" | "full";
/** The first entry, before a company (specs/first-ten-minutes.md, S1): where the hub-choosing sheet stands; `beat` is how far through Julia's intro the welcome stage is. */
export type EntryStage = "welcome" | "home" | "all" | "card" | "board" | "name";
/** `assets`: the artifact's assets capability, asked for only with the shared checkpoint on (keeper.ts), and null for every viewer but the owner and editors. */
export type Platform = { db: DbLike | null; uid: string | null; owner: boolean; local: boolean; assets?: AssetsLike | null };
export type TitleMenu =
  | { kind: "connecting" }
  | { kind: "signin" }
  | { kind: "unreachable" }
  | { kind: "notopen" }
  | { kind: "openworld" }
  | { kind: "update"; theirs: string }
  | { kind: "ready" }
  | { kind: "starting" }
  | { kind: "test" }
  | { kind: "menu" }
  // The server's page (server/boot.ts): an invite's code is in the address, and what came of it last; an account that is suspended; a browser that can't open the world.
  | { kind: "join"; busy: boolean; why: SignInRefusal | null }
  | { kind: "suspended" }
  | { kind: "old" };
/** Why a sign-in didn't go through (server/link.ts). */
export type SignInRefusal = Extract<SignInAnswer, { ok: false }>["why"];
export type Screen = { kind: "title"; menu: TitleMenu } | { kind: "loading"; title: string; note: string } | { kind: "game" };

/**
 * A delivery's pay card (ui/panels/Rolling.tsx): the lane, the hours late, the pay line and how it was paid; `truckId`, the
 * truck that delivered it, for its next load; `key`, the card's own id, for its stamp and count-up.
 */
export type PaidCard = import("./placewords.js").LaneEnds & { from: string; to: string; lateH: number; line: PayLine; paid: string; hiredDriver: string | null; estimate?: { fd: number; repairs: boolean } | null; limits?: { minimum: boolean; said: import("./sitsui.js").BoardSaid | null; fee: { kind: "quick" | "factor"; fd: number } | null; when: string | null }; truckId?: number; key?: string };

export const S = {
  platform: { db: null, uid: null, owner: false, local: false } as Platform,
  live: null as LiveSession | null,
  test: null as TestGame | null,
  game: null as Session | null,
  screen: { kind: "title", menu: { kind: "connecting" } } as Screen,
  loadShare: 0,
  tab: "fleet" as Tab,
  /** The screen whose word from Julia is open under its head (ui/HelpDoor.tsx): its key, and "@" and the place for a card drawn more than once. */
  note: null as string | null,
  sheet: "half" as SheetStop,
  /** The first entry's sheet, and the three ringed hubs, ranked once when it opens so they never shuffle under a thumb. */
  entry: { stage: "welcome" as EntryStage, beat: 0, hub: null as number | null, rings: null as number[] | null },
  selTruck: null as number | null,
  selHub: null as number | null,
  /** The hub whose city pane is open over the map (opened by clicking the city or a town of its market), if any. */
  cityView: null as number | null,
  /** The town (an index into net.places) the pane was opened from, if it was a town. */
  townView: null as number | null,
  /** Load board: the load whose sheet is open (S3), or the expanded table row. */
  openLoad: null as number | null,
  /** Bids placed by hand from the board, by load: their rate and break-even, so the round's result can say how they did (S5). */
  // `filed`: a bid filed for a locals-first load's opening round (leverage.localHoldHandBids).
  handBids: new Map<number, { rate: number; be: number; truckId?: number; from?: string; to?: string; filed?: boolean; closes?: number }>(),
  /** Loads booked by hand from the board, so the feed says "Booked" for them, not "Won" (S4). */
  bookedLoads: new Set<number>(),
  /**
   * When each of your trucks last came off home time (game minute), as this page saw it: the idle clock restarts there,
   * so home time never counts as idling (QA, carry-over row 3). The engine's own idle clock is a rule (per diem, idle
   * fees) and stays as it is.
   */
  idleFrom: new Map<number, number>(),
  /** Loads the player bid on or booked by hand, so the Truck card can tell the dispatcher's loads from the player's own. */
  handLoads: new Set<number>(),
  /**
   * The break-even the board priced a load booked or bid on by hand at, by load (board.ts boardRows' `be`), so the pay card
   * can give the chip's estimate beside what the load made (QA's players-bc pass: +2,396 at booking, +2,653 paid). Lost
   * with a reload: the card then gives the load's own profit alone.
   */
  bookedBe: new Map<number, number>(),
  /**
   * What the board's chip counted at booking beside its break-even, by load (sitsui.ts BookedSit: the rent credit and the
   * owner's draw), so the pay card's "what the board said" gives the figure as the board said it. Lost with a reload.
   */
  bookedSit: new Map<number, import("./sitsui.js").BookedSit>(),
  /** Standing: first calls the player turned down by hand, so the feed says so rather than that the call lapsed. */
  declinedCalls: new Set<number>(),
  /** Staff the player hired or offered a job by hand, so a hire the page announces is auto-staff's alone (the long runs, 6). */
  handHires: new Set<number>(),
  /** Standing (UX next-screens §1.2): the market whose ladder sheet is open. */
  ladder: null as number | null,
  /** Intel (specs/intel-ux.md): the open card, where it was opened from, and the list's filters and sort. */
  /** The board filtered to one poster's loads (Intel's "Their loads on the board"), until cleared. */
  boardPoster: null as number | null,
  /** The explain sheet while open: the figure's key, what it was computed from, its label and value (ui/Explain.tsx). */
  /** The milestone line on the caption now (caption rule 3), kept until its button or a change of tab. */
  /** The milestone line in the caption; `held` when it carries a button (R10: it stays until answered, dismissed or left). */
  /** R22's "See the ways out" until R23: the board opens once on this sort. */
  boardSortOnce: null as null | import("./board.js").BoardSort,
  /**
   * Page batch P1, B1: the board opened from an idle or sat card's "Bid by hand" lists to the truck's empty miles now (the
   * dispatcher's widened reach) once, with a line saying so.
   */
  boardReachOnce: null as null | { truckId: number; mi: number },
  /**
   * Page batch P4, U3: the load sheet opened from an idle or sat card's "Bid by hand on …" puts the bid first, filled at the
   * least rate that pays the truck (`rate`), when Book now is red and a bid at or under the ceiling pays; read once.
   */
  bidFirstOnce: null as null | { loadId: number; rate: number },
  /** The ways-out sheet (the director, 2026-11-09): the stranded truck whose exits head the board, until it moves. */
  waysOut: null as number | null,
  milestone: null as null | { key: string; phase: "before" | "at"; tab: string; at: number; held?: boolean },
  /** The confirm card open now (R6, ui/Confirm.tsx), and when it opened (its confirm is inert for ui.tapSettleMs). */
  /** The Dealer's row to bring into view when it next draws (the first-truck card's "See it", client batch 8a item 57). */
  dealerFocus: null as string | null,
  /** The Dealer's way to pay to show when it next draws ("loan": the loan's button and its terms), taken once (school/kit.ts go.dealerLoan). */
  buyMode: null as null | "cash" | "loan",
  /** The hiring hall's role to show when Staff next draws, taken once (school/kit.ts go.hall). */
  hallRole: null as null | "driver" | "dispatcher" | "manager" | "poach",
  /** A test world's clock goes to Day a minute at the player's first load by hand (main.tsx): true until that has happened. */
  firstLoadPace: false,
  confirm: null as null | import("./ui/Confirm.js").ConfirmSpec & { openedAt: number; swap: boolean; tab: string; anchor?: { top: number; left: number } },
  /** dispatcher.limits: the switch-on sheet open now (ui/LimitsUI.tsx), by the real time it opened (its form's key). */
  limitsSheet: null as number | null,
  /**
   * Page batch P10, item 1: the one confirm row open on the page (P9's second tap, ui/SitsUI.tsx TwoTapSlot), on the idle
   * card's ways out, the truck card's home buttons or What now?'s: its truck, its button's key and the figures it showed.
   */
  tapConfirm: null as null | import("./sitsui.js").SitConfirm,
  /** A Book now or bid row that closed because the truck was booked meanwhile, said in its place (sitsui.ts bookedUnderLine). */
  tapNote: null as null | { truckId: number; key: string; text: string },
  /** The player's last order: on which tab, at which real time (R2: a caption line retires when the player acts on another screen). */
  lastAct: null as null | { tab: string; at: number },
  /** R21: what changed while the player was away, shown as the return card until answered (returncard.ts). */
  returnCard: null as null | import("./returncard.js").Away,
  /** The last return card shown in this sitting: the timeline's "Back {date}" reopens it (R21). */
  lastReturn: null as null | import("./returncard.js").Away,
  /** Our hire-away offers answered, newest first, in the writer's words: from the engine's own notice at the deadline (QA's R7 replay). */
  poachResults: [] as { staffId: number; text: string }[],
  /** The next-truck gap as last shown, and what moved it since the player last opened its explanation (row 4). */
  gapSeen: null as null | { scope: string; route: string; weeks: number; why: ("cheapest" | "cushion")[] },
  /** What now?'s once-only hints taken (the director's players-first §2: "brokerOpening"), this world in this sitting. */
  hintsSeen: new Set<string>(),
  /** The invoices What now? chose to cash (rule 1's cash lever): Money opens on them. */
  cashPlan: [] as number[],
  /** Invoices cashed early in this page (Cash it now): shown greyed on their rows until the due day. */
  cashed: [] as import("./ui/panels/CashNow.js").Cashed[],
  /** A brokerage started in the live world: switch to it once the world applies the start. */
  brokerSwitch: false,
  /** Who last drove each of the player's trucks, as this page saw it (What now?'s "has gone" needs one who did). */
  lastDriver: new Map<number, string>(),
  /** A truck's crew when this page listed it (staff ids, the driver first), so taking it off sale seats them back (QA fail 3). */
  listedCrew: new Map<number, number[]>(),
  explain: null as null | { key: string; ctx: import("./explain.js").FigureCtx; label: string; value: string; side?: "left" | "right"; tab?: string },
  /** What now?'s answer while it shows, and the tab it was asked on (ui/WhatNow.tsx). */
  whatNow: null as null | { a: import("./nextstep.js").NextAction; tab: Tab },
  /** Julia's tab-and-card line waiting for, or in, the caption strip (iuliia.ts). */
  iuliiaLine: null as null | { text: string; shownAt: number | null; key?: string },
  intel: { card: null as number | null, back: null as Tab | null, q: "", myHub: false, hub: null as string | null, players: false, brokers: false, sort: "miles" as "miles" | "trucks" | "month", shown: 50, list: false, jump: false },
  /** A person's own page on Staff (ui/Person.tsx): whose, and the tab it was opened from, for its back arrow. */
  person: { id: null as number | null, back: null as Tab | null },
  homeNow: new Set<number>(),
  /** The last delivery, shown on the Truck tab until OK (S7); Money keeps a dot until it's opened. */
  /**
   * `limits` (dispatcher.limits, the director's ruling 1 of 2026-12-08): the pay card's form that ends on Profit, then the
   * cash line and the board-said line: whether the lessor's row is past the week's minimum, what the board said and set
   * aside (sitsui.ts BoardSaid), and the fee and the day the pay lands (rolling.ts payTermsAt).
   */
  delivered: null as null | PaidCard,
  /** Pay cards that landed while one was open, oldest first: each opens in turn as the one before it is closed. */
  paidQueue: [] as PaidCard[],
  /** Past PAY_SUMMARY_FROM cards one summary stands in their place (ui/panels/Rolling.tsx PaySummary); true once the player asks to see each. */
  payEach: false,
  /** Money's dot: what's new there since the last visit, a delivery's invoice or pay that landed (QA item 8: a lease has no invoices). */
  moneyDot: false as false | "invoice" | "paid",
  /** The lane each invoice was for, by receivable id, as this page saw the deliveries (Money's "Load" column). */
  invoiceLanes: new Map<number, string>(),
  /** The map follows your moving truck until you pan it (S6); "Follow" turns it back on. */
  following: true,
  /** The last round's result for a hand bid, shown on the board until OK or the next bid (S5); `seen` clears the Loads dot. */
  result: null as null | { won: boolean; from: string; to: string; rate: number; winning: number | null; be: number; total: number; seen: boolean; winnerId?: number; loadId?: number; lost?: import("./nextstep.js").LostBid; why?: import("./board.js").LostWhy | null; gone?: string; truckId?: number; vsBook?: number; at?: number },
  /** The truck-stop site selected on the map (an id into w.sites), shown on the Business tab. */
  selSite: null as number | null,
  /** The market view's trailer type. */
  ratesEq: "van" as Equipment,
  guidePage: "home",
  /** The test build: the world saved in this browser, for the title's Continue button (name and the day it reached). */
  savedTest: null as { name: string; day: number } | null,
  /** The test build: why the saved world was set aside (QA client 5: a toast never shows on the title), said on the title until a new world starts. */
  titleNote: null as null | "stale" | "unreadable",
  /**
   * The test build (the red team's persistence §4): another tab holds this browser's world (a Web Lock, or without locks
   * another tab's write seen in the key). This tab only watches: it never saves and takes no orders.
   */
  testWatching: false,
  /** The walkthrough card (walkthrough.ts): the step being read ahead, or null for the current one. */
  walkView: null as number | null,
  /** What this browser has already been shown in the first ten minutes (onboard.ts). */
  onboard: freshOnboard(),
  /** The report form is open, and which kind it opens on. */
  reporting: false,
  reportKind: "bug" as "bug" | "idea",
  /** Test-world speeds only: the live clock can't be changed. */
  speed: 1,
  toast: null as {
    text: string;
    err: boolean;
    at: number;
    /** A richer toast (UX next-screens §1.6's stamp): a tier badge at 32, a second line, Julia's line in her strip, a tap that goes. */
    badge?: { tier: number; band: "approved" | "preferred" | "core" };
    sub?: string;
    say?: string;
    go?: () => void;
    /** Not pushed out by a later toast while it shows (toastHeld). */
    held?: boolean;
    /** More than two lines, all of them shown (toastLong). */
    long?: boolean;
  } | null,
  theme: "sunset",
  /** Success messages for this player's live orders, shown when each takes effect. */
  okText: new Map<number, string>(),
};

/**
 * What on the screen belongs to one world: its cards, results, badges, selections and the page's own records of it.
 * A replaced world (≡ → Title screen → New test world → Replace it) starts from these as a reload would (the diaries of
 * 2026-11-09: the last world's pay card, lost bid, cashed invoice and badges showed in the new one; QA item 8's #16 did
 * the return card alone). Everything else in S is the page's or the browser's and stays: KEPT_ACROSS_WORLDS.
 */
export const PER_WORLD = [
  "entry", "selTruck", "selHub", "cityView", "townView", "openLoad", "handBids", "bookedLoads", "idleFrom", "handLoads", "bookedBe",
  "bookedSit", "boardPoster", "boardSortOnce", "boardReachOnce", "bidFirstOnce", "waysOut", "milestone", "confirm", "lastAct", "returnCard", "lastReturn", "poachResults",
  "gapSeen", "cashPlan", "cashed", "brokerSwitch", "lastDriver", "listedCrew", "explain", "whatNow", "iuliiaLine", "intel", "person", "homeNow",
  "delivered", "paidQueue", "payEach", "moneyDot", "invoiceLanes", "following", "result", "selSite", "walkView", "okText", "dealerFocus",
  "buyMode", "hallRole", "firstLoadPace",
  "declinedCalls", "handHires", "ladder", "hintsSeen", "limitsSheet", "tapConfirm", "tapNote", "note",
] as const satisfies readonly (keyof typeof S)[];
export const KEPT_ACROSS_WORLDS = [
  "platform", "live", "test", "game", "screen", "loadShare", "tab", "sheet", "ratesEq", "guidePage", "savedTest",
  "titleNote", "testWatching", "onboard", "reporting", "reportKind", "speed", "toast", "theme",
] as const satisfies readonly (keyof typeof S)[];
const blank = (v: unknown): unknown => (v instanceof Map ? new Map() : v instanceof Set ? new Set() : Array.isArray(v) ? [] : v !== null && typeof v === "object" ? structuredClone(v) : v);
const WORLD_START = Object.fromEntries(PER_WORLD.map((k) => [k, blank(S[k])])) as Record<string, unknown>;
/** Hooks for module state that is one world's (main.tsx's trucks as last seen, the dispatcher's set-aside orders). */
const worldResets: (() => void)[] = [];
export const onWorldReset = (f: () => void): void => void worldResets.push(f);
/** Clears everything that belongs to the world on screen; showGame calls it when the world changes. */
export function resetWorldState(): void {
  for (const k of PER_WORLD) (S as Record<string, unknown>)[k] = blank(WORLD_START[k]);
  for (const f of worldResets) f();
}

/**
 * The test world's speeds, named by what they are (Jeff, 2026-11-02: "1×" read as the game's real pace). "Live pace" is
 * the live world's own clock (live.ts: a game day every six real hours), so a tester can feel the real rhythm.
 */
export const SPEEDS: { label: string; title: string; hoursPerSec: number; icon: string }[] = [
  { label: "Paused", title: "Paused", hoursPerSec: 0, icon: "pause" },
  { label: "Live pace", title: "Test speed: the same pace as the live world, a game day every 6 real hours", hoursPerSec: 24 / 21600, icon: "play" },
  { label: "Day a minute", title: "Test speed: a game day every real minute", hoursPerSec: 24 / 60, icon: "ff" },
  { label: "Day in 6 s", title: "Test speed: a game day every 6 real seconds", hoursPerSec: 4, icon: "fff" },
  { label: "Day in 2 s", title: "Test speed: a game day every 2 real seconds", hoursPerSec: 12, icon: "ffff" },
];
// --- Change channels ---------------------------------------------------------------

type Channel = { v: number; subs: Set<() => void> };
const tick: Channel = { v: 0, subs: new Set() };
const data: Channel = { v: 0, subs: new Set() };
/**
 * When the panels' redraw now being made was first asked for: this task's first data bump. Cleared in a later task, not
 * after the redraw, so a second redraw in the same task (a line of Julia's bumps the data again) still counts from the
 * first.
 */
let bumpedAt = 0;
function emit(ch: Channel): void {
  ch.v++;
  if (ch === data && !bumpedAt) {
    bumpedAt = performance.now();
    setTimeout(() => (bumpedAt = 0), 0);
  }
  for (const s of ch.subs) s();
}
/**
 * When the work behind the redraw under way began (performance.now()): the data bump that asked for it, or now for a
 * redraw a component's own state asked for. The board's late cards count the task's age from it (latecards.ts).
 */
export const redrawBegan = (): number => bumpedAt || performance.now();
/**
 * A finger or the mouse held on the panel (main.tsx): the screen holds still under it, its changes waiting until it
 * lifts, so a visible button stays where it is and pressable until the player acts (the diaries, 2026-11-09: at Day in
 * 2 s, Send home and the ⋯ menu moved or went before the press landed). A press is short; a long one lets go at a cap.
 */
let held = false;
let heldMissed = { tick: false, data: false };
export function holdStill(on: boolean): void {
  held = on;
  if (on) return;
  const missed = heldMissed;
  heldMissed = { tick: false, data: false };
  if (missed.data) emit(data);
  if (missed.tick) emit(tick);
}
/** The clock moved: cheap components that show the time re-render. */
export const bumpTick = (): void => (held ? void (heldMissed.tick = true) : emit(tick));
/** Something the panels show changed. */
export const bumpData = (): void => (held ? void (heldMissed.data = true) : emit(data));
function useChannel(ch: Channel): number {
  const [v, setV] = useState(ch.v);
  useLayoutEffect(() => {
    const f = () => setV(ch.v);
    ch.subs.add(f);
    // A bump between the first render and this subscription would be missed; catch up.
    if (ch.v !== v) setV(ch.v);
    return () => {
      ch.subs.delete(f);
    };
  }, []);
  return v;
}
export const useTick = (): number => useChannel(tick);
export const useData = (): number => useChannel(data);

// --- The feed: ticker and the cash history, per session ------------------------------

export interface Feed {
  /**
   * `key`: a line kept current in place (pushKeyed), not one more line each time. `co`: the company the line is about
   * (client batch 8b item 37: each company's lines in its own view); absent, a line for both.
   */
  ticker: { text: string; cls: string; key?: string; co?: number; t?: number }[];
  history: { day: number; cash: number }[];
  band: string;
  lastT: number;
}
const feeds = new Map<Session, Feed>();
export function feed(s: Session | null = S.game): Feed {
  if (!s) return { ticker: [], history: [], band: "", lastT: 0 };
  let f = feeds.get(s);
  if (!f) feeds.set(s, (f = { ticker: [], history: [], band: "", lastT: s.w.t }));
  return f;
}
export function push(s: Session, text: string, cls = "", co?: number): void {
  const f = feed(s);
  // Client batch X: each line its game minute, so Today holds today's (fail 12); and its grammar (fail 7: the engine's
  // notices say "a 804 FD claim").
  text = grammar(text);
  f.ticker.unshift(co === undefined ? { text, cls, t: s.w.t } : { text, cls, co, t: s.w.t });
  if (f.ticker.length > 30) f.ticker.pop();
  if (s === S.game) bumpData();
}
/**
 * The feed's lines for the company in view (client batch 8b item 37): its own, and those for both. Client batch X (fail
 * 12): a load's "Booked" line (keyed booked:{load id}) goes once the company has released that load.
 */
export function tickerInView(s: Session | null = S.game): Feed["ticker"] {
  const id = s?.player?.id;
  return feed(s).ticker.filter((l) => (l.co === undefined || l.co === id) && !(l.key?.startsWith("booked:") && id !== undefined && s!.w.loads.get(Number(l.key.slice(7)))?.releasedBy?.includes(id)));
}
/**
 * Client batch X2 (QA's batch X re-check, item 9): today's lines, from midnight, for the Today card and the bottom ticker
 * alike; the ticker scrolled Thursday's lines on Saturday. A line from before lines carried their minute stays.
 */
export function todaysTicker(s: Session | null = S.game): Feed["ticker"] {
  if (!s) return [];
  const day = s.w.cfg.time.gameMinutesPerDay;
  const midnight = Math.floor(s.w.t / day) * day;
  return tickerInView(s).filter((l) => l.t === undefined || l.t >= midnight);
}

/**
 * One line per key, kept current (client batch 8a item 48, the stubborn specialist: a truck standing idle wrote a new
 * "idle N d" line into Today every day and buried everything else): the key's earlier line goes, and the new one leads.
 */
export function pushKeyed(s: Session, key: string, text: string, cls = "", co?: number): void {
  const f = feed(s);
  const i = f.ticker.findIndex((x) => x.key === key);
  if (i >= 0) f.ticker.splice(i, 1);
  text = grammar(text);
  f.ticker.unshift(co === undefined ? { text, cls, key, t: s.w.t } : { text, cls, key, co, t: s.w.t });
  if (f.ticker.length > 30) f.ticker.pop();
  if (s === S.game) bumpData();
}

/**
 * A keyed line's words brought up to date where it stands, without moving it to the top (page batch P2, G10: the idle
 * line's "no load for" was written once a day and then ran behind the idle card's clock). No line under the key: nothing.
 */
export function rewriteKeyed(s: Session, key: string, text: string): void {
  const f = feed(s);
  const x = f.ticker.find((l) => l.key === key);
  text = grammar(text);
  if (!x || x.text === text) return;
  x.text = text;
  if (s === S.game) bumpData();
}

/** Drops a keyed line once what it said no longer stands (client batch 8e item 77). */
export function dropKeyed(s: Session, key: string): void {
  const f = feed(s);
  const i = f.ticker.findIndex((x) => x.key === key);
  if (i < 0) return;
  f.ticker.splice(i, 1);
  if (s === S.game) bumpData();
}

// --- Reading the world -------------------------------------------------------------------

/** The player's company on screen; panels only call this once they've checked there is one. */
export const me = (): Company => S.game!.player!;
/**
 * The company a truck belongs to (client batch 8a item 29, engineering's dispatcher triage): what's said and done about a
 * truck reads its own company, never the company in view, so the brokerage's view doesn't explain the carrier's trucks
 * from the brokerage's orders.
 */
export const ownerOf = (t: Truck): Company => S.game!.w.companies[t.companyId - 1]!;
/** The carrier: the company whose trucks the screens show, whichever company is in view. */
export const carrierCo = (): Company => S.game!.carrier ?? S.game!.player!;
/** Game time on screen: the live world shows the clock's minute, a test world its own hour. */
export const clockMin = (s: Session | null = S.game): number => (!s ? 0 : s.kind === "live" ? Math.max(s.w.t, s.gameMinute()) : s.w.t);
/** The player's trucks: the carrier's, whichever company is in view (a brokerage runs none; the map shows them both ways). */
export function myTrucks(): Truck[] {
  const g = S.game;
  const c = g?.carrier ?? g?.player;
  return g && c ? (g.w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired") : [];
}
// The weeks of the fee the player paid ahead, from the world's own orders (feeview.ts feeSpent). A shared world's page keeps none.
readAheadOrders((w, c) => {
  const g = S.game;
  if (!g || g.w !== w || g.carrier !== c || !("log" in g)) return [];
  return g.log.acts.flatMap(([t, a]) => (a.type === "pay_fee" && a.prepayWeeks ? [{ day: dayOf(t, w.cfg), weeks: a.prepayWeeks, inFd: a.in === "fd" }] : []));
});
/** An engine line with each "Truck {id}" named by the player's number (trucknos.ts truckWordsIn), in the world in play. */
export const truckWords = (text: string): string => (S.game ? truckWordsIn(S.game.w, text) : text);
/**
 * An order's refusal as the page says it: a sentence, each truck by the player's number (page batch P32), a game day as a
 * date (page batch P30, item 4). `type`: the order's kind, where known.
 */
export const refusalWords = (reason: string, type?: Action["type"]): string => {
  const said = feeRefusal(reason, type) ?? datedReason(truckWords(reason.charAt(0).toUpperCase() + reason.slice(1)));
  return globalThis.__LANES_SERVER__ ? reasonEnd(said) : said;
};
/** The number the player knows a truck by: given once and never changed (trucknos.ts, client batch 8a items 1 and 19). */
export function truckNo(id: number): number {
  const g = S.game;
  const t = g?.w.trucks[id - 1];
  return g && t ? truckNumber(g.w, t) : 0;
}

/**
 * The toasts on screen (wave 8: at a day in six seconds they came one over another and lay over the top bar): two at
 * most, the newest in S.toast and the one before it here, each until its own time is up. A third pushes the older of
 * the two out (a held one stays and the other goes), and each one pushed out is counted in one line under them until
 * none shows. Nothing waits: the toast a tap raised always shows at once.
 */
type ToastNow = NonNullable<(typeof S)["toast"]>;
const TOAST_MS = 4200;
let toastTimer = 0;
let older: { t: ToastNow; until: number } | null = null;
let newestUntil = 0;
let toastsOver = 0;
/** The toasts showing now, the newest first, and how many more came and went in the meantime. */
export function toastsShown(now = Date.now()): { list: ToastNow[]; more: number } {
  if (!S.toast) return { list: [], more: 0 };
  const list = [S.toast];
  if (older && older.until > now && older.t !== S.toast) list.push(older.t);
  return { list, more: toastsOver };
}
/** One toast put away by a tap on its own button, or every one (`all`): a reset, a replaced world. */
export function toastGone(t: ToastNow | null = null): void {
  if (t === null || t === S.toast) {
    const keep = t !== null && older && older.until > Date.now() ? older : null;
    S.toast = keep ? keep.t : null;
    newestUntil = keep ? keep.until : 0;
  }
  older = null;
  if (!S.toast) toastsOver = 0;
  bumpData();
}
function toastTick(): void {
  clearTimeout(toastTimer);
  const now = Date.now();
  if (older && older.until <= now) older = null;
  if (S.toast && newestUntil <= now) {
    S.toast = older ? older.t : null;
    newestUntil = older ? older.until : 0;
    older = null;
  }
  if (!S.toast) toastsOver = 0;
  const next = Math.min(older ? older.until : Infinity, S.toast ? newestUntil : Infinity);
  if (next < Infinity) toastTimer = window.setTimeout(toastTick, Math.max(0, next - now));
}
function raiseToast(t: ToastNow, ms: number): void {
  const now = Date.now();
  // A toast cleared from outside (S.toast = null) takes what stood with it.
  if (!S.toast) {
    older = null;
    toastsOver = 0;
  }
  if (S.toast && newestUntil > now) {
    const olderLive = older && older.until > now ? older : null;
    if (olderLive && olderLive.t.held && !S.toast.held) {
      // The held one stays where it is; the newest so far goes.
      toastsOver++;
    } else {
      if (olderLive) toastsOver++;
      older = { t: S.toast, until: newestUntil };
    }
  } else if (older && older.until <= now) older = null;
  S.toast = t;
  newestUntil = now + ms;
  toastTick();
  bumpData();
}
/**
 * A toast a later one doesn't push out while it shows (UX next-screens §1.5: a first call's arrival is said once in the toast
 * lane; QA's 0.25.3 replay: on a fast clock a delivery's toast in the same frame took its place before it was ever seen).
 */
export function toastHeld(text: string, go?: () => void): void {
  raiseToast({ text, err: false, at: Date.now(), held: true, ...(go ? { go } : {}) }, TOAST_MS);
}
/** A toast with a badge, a second line, Julia's line or a tap (UX §1.6's stamps and toasts); a little longer with more to read. */
export function toastRich(t: { text: string; badge?: { tier: number; band: "approved" | "preferred" | "core" }; sub?: string; say?: string; go?: () => void }): void {
  raiseToast({ ...t, err: false, at: Date.now() }, t.sub || t.say ? 6500 : TOAST_MS);
}
export function toast(text: string, err = false): void {
  raiseToast({ text, err, at: Date.now() }, TOAST_MS);
}
/** A toast of more than one line that has to be read: it stands about twice as long, and a later one doesn't push it out. */
export function toastLong(text: string): void {
  raiseToast({ text, err: false, at: Date.now(), held: true, long: true }, 2 * TOAST_MS + 1000);
}

/** Updates this browser's onboarding record (onboard.ts) and keeps it. */
export function setOnboard(change: Partial<Omit<Onboard, "v">>): void {
  S.onboard = { ...S.onboard, ...change };
  try {
    localStorage.setItem(ONBOARD_KEY, JSON.stringify(S.onboard));
  } catch {
    /* a private window: the first visit just plays again next time */
  }
  bumpData();
}
/** This company's mark in this world (onboard.ts worldMark); before a company is chosen, the browser's own. */
export const markKey = (k: string): string => (S.game?.player ? worldMark(S.game.w, S.game.player, k) : k);
/** Whether this company has opened a tab (or `board`) in this world. */
export const visited = (tab: string): boolean => S.onboard.visited.includes(markKey(tab));
/** Marks a tab (or `board`) opened for this company in this world. */
export function markVisited(tab: string): void {
  if (S.game?.player && !visited(tab)) setOnboard({ visited: [...S.onboard.visited, markKey(tab)] });
}
export function loadOnboard(): void {
  try {
    S.onboard = parseOnboard(localStorage.getItem(ONBOARD_KEY));
  } catch {
    S.onboard = freshOnboard();
  }
}

/**
 * Brings one of the player's two companies into view (companies.ts switchCompany; setTab, for a screen that is one company's
 * alone); false with one company, or when it's in view already. Asked answers and open sheets belong to the other.
 */
export function takeView(kind: "carrier" | "brokerage"): boolean {
  const g = S.game;
  if (!g?.carrier || !g.brokerage || g.inView === kind) return false;
  g.inView = kind;
  S.whatNow = null;
  S.explain = null;
  S.milestone = null;
  S.openLoad = null;
  return true;
}

/**
 * Opens Intel at a company's card, or at the list filtered (a hub, the brokers, a sort), with the list unfolded and in
 * view; with nothing, at the rivals. Its back arrow returns to where it came from.
 */
export function openIntel(at: { card?: number; hub?: string; brokers?: boolean; sort?: "miles" | "trucks" | "month" }): void {
  const back = S.tab === "intel" ? S.intel.back : S.tab;
  const listed = at.hub !== undefined || at.brokers !== undefined || at.sort !== undefined;
  S.intel = { ...S.intel, card: at.card ?? null, back: at.card !== undefined ? back : null, hub: at.hub ?? (at.card !== undefined ? S.intel.hub : null), brokers: at.brokers ?? (at.card !== undefined ? S.intel.brokers : false), sort: at.sort ?? S.intel.sort, shown: 50, list: listed || (at.card !== undefined && S.intel.list), jump: listed };
  if (isPhone()) S.sheet = at.card !== undefined ? "full" : "half";
  setTab("intel");
}
/** Opens a person's own page on Staff; its back arrow returns to where it came from. */
export function openPerson(id: number): void {
  const back = S.tab === "staff" && S.person.id !== null ? S.person.back : S.tab;
  if (S.tab !== "staff") setTab("staff");
  if (S.tab !== "staff") return;
  S.person = { id, back };
  if (isPhone()) S.sheet = "full";
  bumpData();
}
export function setTab(tab: Tab): void {
  // The first load's lock (tutorial.ts; Jeff, 2026-11-04): until it, only Truck and Loads open; a locked tab says so and stays put.
  const g = S.game;
  if (g?.player && tabLocked(g.w, g.player, tab)) return toast(TUTORIAL.locked);
  // A screen that is one company's alone brings that company into view; a load opened for its board or its book stays open.
  const own = TAB_OWNER[tab];
  const openLoad = S.openLoad;
  if (own && takeView(own) && (tab === "loads" || tab === "book")) S.openLoad = openLoad;
  S.tab = tab;
  // A person's page is opened by openPerson; any other way to a tab starts at its top.
  if (S.person.id !== null) S.person = { id: null, back: null };
  if (tab === "money") S.moneyDot = false;
  // The first visit clears an opened teaser's "New" under More.
  markVisited(tab);
  bumpData();
}
/** The phone layout's breakpoint: under 900 px the map fills the screen and the panel rides in a sheet. */
export const PHONE_QUERY = "(max-width: 899px)";
export const isPhone = (): boolean => window.matchMedia(PHONE_QUERY).matches;
/**
 * The phone's map strip: on the Truck tab the full sheet stops this many CSS px under the top bar, so the map folds to a
 * strip that keeps the truck in view (the map follows it there) rather than going away.
 */
export const MAP_STRIP_PX = 112;
/** Whether the full sheet keeps the map strip now: the Truck tab of a company (before one, the sheet is the hub choice). */
export const mapStripShown = (): boolean => S.tab === "fleet" && !!S.game?.player;
export function setSheet(stop: SheetStop): void {
  if (S.sheet === stop) return;
  S.sheet = stop;
  bumpData();
}
export function selectTruck(id: number | null): void {
  S.selTruck = id;
  bumpData();
}

// --- The test build's world, kept in this browser -------------------------------------

const TEST_KEY = "lanes.testworld.v1";
/**
 * The test page's guard against two tabs on one saved world (the red team, persistence §4): a Web Lock on the world's
 * key, taken at Continue and at New world and held for the tab's life. A tab that can't take it only watches.
 */
let lockHeld = false;
/** Whether this browser's Web Locks work here (every current browser has them; a refused request clears it). */
let locksWork = typeof navigator !== "undefined" && typeof navigator.locks?.request === "function";
/** Takes the world's lock for this tab if it's free; true when this tab may save (also where there are no locks). */
export function claimTestLock(): Promise<boolean> {
  if (lockHeld || !locksWork) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    navigator.locks
      .request(TEST_KEY, { ifAvailable: true }, (lock) => {
        if (!lock) return void resolve(false);
        lockHeld = true;
        resolve(true);
        // Never settles: the lock is this tab's until it closes.
        return new Promise<never>(() => {});
      })
      .catch(() => {
        // No usable locks after all: the fallback in persistTest guards instead.
        locksWork = false;
        resolve(true);
      });
  });
}
/** This tab only watches the world (persistence §4): no saves, no orders, and the player told so. */
export function startWatching(): void {
  if (S.testWatching) return;
  S.testWatching = true;
  toast(PENDING.testWatching, true);
  bumpData();
}
let persistedAt = 0;
let persistedT = -1;
let persistedActs = -1;
/** What this tab last wrote or restored, for the fallback without locks; null for a new world not yet saved. */
let keyWas: { t: number; n: number } | null = null;

/** Writes the test world's log when it has changed, at most every few seconds unless forced. */
export function persistTest(force = false): void {
  if (!TEST_BUILD || !S.test?.player || S.testWatching || S.test.broken) return;
  const log = S.test.log;
  if (log.t === persistedT && log.acts.length === persistedActs) return;
  if (!force && performance.now() - persistedAt < 5000) return;
  // Without Web Locks (§4's fallback): the key should still hold what this tab last wrote or restored. Anything else is
  // another tab's write: this one stops saving and says so, rather than overwrite that tab's world.
  if (!locksWork && keyWas) {
    const other = ((): { t?: unknown; acts?: unknown } | null => {
      try {
        return JSON.parse(localStorage.getItem(TEST_KEY) ?? "null") as { t?: unknown; acts?: unknown } | null;
      } catch {
        return null; // unreadable: treated as changed
      }
    })();
    if (!other || other.t !== keyWas.t || !Array.isArray(other.acts) || other.acts.length !== keyWas.n) return startWatching();
  }
  try {
    localStorage.setItem(TEST_KEY, JSON.stringify(log));
    keyWas = { t: log.t, n: log.acts.length };
  } catch {
    /* storage blocked or full: the world still runs, it just won't be here next visit */
  }
  persistedAt = performance.now();
  persistedT = log.t;
  persistedActs = log.acts.length;
}
/**
 * After a restore, with the log it read: saved as it stands. With none, a new world: its first save (the hub choice)
 * replaces the key whole.
 */
export function markPersisted(t: TestGame, saved?: TestLog): void {
  persistedT = saved ? t.log.t : -1;
  persistedActs = saved ? t.log.acts.length : -1;
  keyWas = saved ? { t: saved.t, n: saved.acts.length } : null;
}
/** The stored test world, or "stale" when it was played under rules (the ruleset or the live levers) this build no longer runs. */
export function readTest(): TestLog | "stale" | null {
  try {
    const raw = localStorage.getItem(TEST_KEY);
    const log = raw ? (JSON.parse(raw) as TestLog) : null;
    if (!log || log.v !== 1 || !Number.isInteger(log.seed) || !Array.isArray(log.acts)) return null;
    return log.ruleset === RULESET && log.levers === LEVERS ? log : "stale";
  } catch {
    return null;
  }
}

// --- Orders --------------------------------------------------------------------------

/** What a pending live order is, in a few words. */
export function describe(a: LiveAction): string {
  const w = S.game!.w;
  const hub = (i: number) => w.net.hubs[i]?.id ?? "?";
  switch (a.type) {
    case "join":
      return `Registering ${a.name}`;
    case "place_bid": {
      const l = w.loads.get(a.loadId);
      return `Counter ${a.rate.toFixed(2)}/mi on ${l ? `${hub(l.origin)}→${hub(l.dest)}` : "a load"} (truck ${truckNo(a.truckId)})`;
    }
    case "cancel_bid":
      return `Withdraw truck ${truckNo(a.truckId)}'s bid`;
    case "reposition_truck":
      return `Send truck ${truckNo(a.truckId)} empty to ${a.hubId}`;
    case "buy_asset":
      return a.tractorOnly ? `Order a ${TIER_NAME[a.tier]} tractor` : `Order a ${TIER_NAME[a.tier]} + ${TRAILER_NAME[a.trailer]}`;
    case "buy_trailer":
      return `Order a ${TRAILER_NAME[a.trailer].toLowerCase()} trailer`;
    case "swap_trailer":
      return `Swap truck ${truckNo(a.truckId)}'s trailer at the yard`;
    case "rent_trailer":
      return `Rent a ${TRAILER_NAME[a.trailer].toLowerCase()} for truck ${truckNo(a.truckId)}`;
    case "refurbish_trailer":
      return "Refurbish a trailer";
    case "scrap_truck":
      return `Scrap truck ${truckNo(a.truckId)}`;
    case "scrap_trailer":
      return "Scrap a trailer";
    case "list_trailer":
      return "List a trailer for sale";
    case "trade_in":
      return `Trade in truck ${truckNo(a.truckId)}`;
    case "offer_lease":
      return `Offer truck ${truckNo(a.truckId)} for lease at ${fd(a.weeklyFd)} FD a week`;
    case "withdraw_lease_offer":
      return "Take a lease offer down";
    case "take_lease":
      return "Lease a tractor from another carrier";
    case "list_asset_sale":
      return `Put your ${a.kind} up for sale at ${fd(a.askFd)} FD`;
    case "withdraw_asset_sale":
      return "Take a sale down";
    case "buy_asset_sale":
      return "Buy from another player";
    case "buy_listing":
      return "Buy a used truck";
    case "set_standing_orders":
      return "Update the dispatcher";
    case "rebuild_truck":
      return `Rebuild truck ${truckNo(a.truckId)}`;
    case "park_truck":
      return `Park truck ${truckNo(a.truckId)}`;
    case "unpark_truck":
      return `Put truck ${truckNo(a.truckId)} back on the road`;
    case "list_truck":
      return `List truck ${truckNo(a.truckId)} for sale`;
    case "lease_truck":
      return `Lease a ${TRAILER_NAME[a.trailer].toLowerCase()}`;
    case "return_lease":
      return `Return truck ${truckNo(a.truckId)}'s lease`;
    case "buy_facility":
      return `Open a ${FAC_NAME[a.facility].toLowerCase()} at ${a.hubId}`;
    case "borrow":
      return `Borrow against truck ${truckNo(a.truckId)}`;
    case "repay_loan":
      return "Repay a loan";
    case "cure_loan": {
      // Page batch P31, item A: restoring a purchase loan in default inside its week.
      const l = w.purchaseLoans.find((x) => x.id === a.loanId);
      return l && l.truckId ? `Restore truck ${truckNo(l.truckId)}'s loan` : "Restore a loan in default";
    }
    case "pay_off_loan": {
      // Page batch P32, item A: a purchase loan paid off before its term ends.
      const l = w.purchaseLoans.find((x) => x.id === a.loanId);
      return l && l.truckId ? `Pay off truck ${truckNo(l.truckId)}'s loan` : "Pay off a loan";
    }
    case "buy_fd":
      return `Buy FD with ${usd(a.usd)}`;
    case "bid_auction":
      return `Bid ${usd(a.usd)} in the opening auction`;
    case "cancel_withdrawal":
      return "Take back the withdrawals waiting at the bridge";
    case "sell_fd":
      return `Sell ${fd(a.fd)} FD`;
    case "claim_airdrop_now":
      return "Claim the airdrop at half";
    case "offer_staff":
      return `Offer ${w.staff[a.staffId - 1]?.name ?? "someone"} a job`;
    case "release_staff":
      return `Let ${w.staff[a.staffId - 1]?.name ?? "someone"} go`;
    case "set_staff_pay":
      return `Change ${w.staff[a.staffId - 1]?.name ?? "someone"}'s pay`;
    case "assign_driver":
      return `Seat ${w.staff[a.staffId - 1]?.name ?? "a driver"}${a.truckId ? ` on truck ${truckNo(a.truckId)}` : ""}`;
    case "set_auto_staff":
      return a.on ? "Turn auto-staff on" : "Turn auto-staff off";
    case "set_compliance":
      return "Change the company's safety policy";
    case "fix_defects":
      return `Fix truck ${truckNo(a.truckId)}'s defects`;
    case "set_vetting":
      return `Require ${VETTING_NAMES[a.tier].toLowerCase()} vetting on your freight`;
    case "refile_authority":
      return "File for new authority";
    case "book_load":
      return `Book load #${a.loadId} now (truck ${truckNo(a.truckId)})`;
    case "send_home":
      return `Send truck ${truckNo(a.truckId)} home`;
    case "accept_contract":
      return `Take contract offer #${a.contractId}`;
    case "decline_contract":
      return `Decline contract offer #${a.contractId}`;
    case "accept_tender":
      return `Take contract tender #${a.loadId} (truck ${truckNo(a.truckId)})`;
    case "decline_tender":
      return `Leave tender #${a.loadId} for the board`;
    case "steal_load":
      return `Steal truck ${truckNo(a.truckId)}'s load`;
    case "stake_fd":
      return `Stake ${fd(a.fd)} FD`;
    case "unstake_fd":
      return a.instant ? `Unstake ${fd(a.fd)} FD now` : `Unstake ${fd(a.fd)} FD`;
    case "set_pay_terms":
      return a.terms === "net" ? "Get paid net 30" : a.terms === "quick" ? "Take quick pay" : "Sign a factoring contract";
    case "buy_item":
      return `Buy ${a.item}${a.truckId ? ` for truck ${truckNo(a.truckId)}` : ""}${a.pay === "usd" ? " with dollars" : ""}`;
    case "buy_business":
      return a.kind === "truckStop" ? "Build a truck stop" : `Open a ${a.kind === "shop" ? "shop" : a.kind === "dealership" ? "dealership" : "fuel station"} at ${a.hubId}`;
    case "set_shop_markup":
      return `Price work at ${a.markup.toFixed(2)}× list`;
    case "set_parking_price":
      return `Charge ${fd(a.fd)} a night for parking`;
    case "add_parking":
      return "Add parking spaces";
    case "pay_fee": {
      // token.fees: the weekly fee, weeks ahead, filing the authority, or a closed company's comeback; Pro beside it.
      const pay = a.in === "usd" ? "in dollars" : "in FD";
      const what = a.file ? "File your authority" : a.prepayWeeks ? `Pay ${a.prepayWeeks === 1 ? "a week" : `${a.prepayWeeks} weeks`} of fees ahead` : "Pay the fee that's due";
      return `${what} ${pay}${a.pro ? ", with Pro" : ""}`;
    }
    case "set_fee_from_cash":
      return a.on ? "Take fees from the company's cash" : "Stop taking fees from the company's cash";
    case "set_pro":
      return a.on ? "Switch Pro on in this test world" : "Switch Pro off in this test world";
    default:
      return a.type.replace(/_/g, " ");
  }
}

/**
 * Gives an order. In a test world it happens at once; in the live world it's sent
 * to everyone and takes effect half a minute later, at the same moment on every page.
 */
/** Julia's line for an order that went through (iuliia.ts sets it; a hook, so state.ts needn't import her). */
let saidHook: (key: string) => void = () => {};
export function setSaidHook(f: (key: string) => void): void {
  saidHook = f;
}

/** Gives an order with a toast; `said` is Julia's line for it, spoken only when it goes through (never on a refusal). */
/**
 * Who an order acts for when the caller didn't say (client batch 8a item 29): an order about one of the carrier's trucks
 * is the carrier's, whichever company is in view; anything else, the company in view.
 */
function actsFor(a: Action, as: "brokerage" | "carrier" | undefined): "brokerage" | "carrier" | undefined {
  if (as !== undefined) return as;
  const g = S.game;
  const id = (a as { truckId?: unknown }).truckId;
  if (!g?.carrier || typeof id !== "number") return undefined;
  return g.w.trucks[id - 1]?.companyId === g.carrier.id ? "carrier" : undefined;
}

/** An order that went through: its sound, if it has one (sound.ts actionCue: a booking, a truck bought, a hire). */
function cueFor(a: Action): void {
  const cue = actionCue(a.type);
  if (cue) play(cue);
}

/**
 * On a server's page an order counts as soon as the server has it, so whoever gave it waits for the engine's own answer: by
 * the order's record (`s`). A waiter returns true when it says the answer itself.
 */
const answerWaits = new Map<number, (res: ActionResult) => boolean>();
onWorldReset(() => answerWaits.clear());
/** The engine's answer to one of this page's orders, before anything is said of it (main.tsx). True when that is done. */
export function answered(s: number, res: ActionResult): boolean {
  newsOf(s);
  const f = answerWaits.get(s);
  answerWaits.delete(s);
  return f?.(res) ?? false;
}
/** An answer this late (real ms) has a word first that the order is on its way; a screen that waits for one gives up after the second. */
const ANSWER_SLOW_MS = 1200;
const ANSWER_WAIT_MS = 8000;

/** Whether the server has the order and couldn't answer it: it is in, and its result comes once the world is back. */
export const isLate = (r: SentRecord): boolean => r.late === true;
/** Whether no answer came to it, and the page is finding out what became of it. */
export const isUnsure = (r: SentRecord): boolean => r.unsure === true;

/** The orders whose answer is being looked for, and the one notice that says so: it stands until each of them has its news. */
const looking = new Map<number, LiveAction["type"]>();
let lookNote: ToastNow | null = null;
const LOOK_MS = 120_000;
onWorldReset(() => {
  looking.clear();
  lookNote = null;
});
/** No answer came to this order: said until `newsOf` it. */
export function lookingFor(r: SentRecord): void {
  looking.set(r.s, r.a.type);
  if (lookNote && toastsShown().list.includes(lookNote)) return;
  raiseToast((lookNote = { text: SERVER_PLAY.unsure, err: false, at: Date.now(), held: true }), LOOK_MS);
}
/** What became of an order is known. The notice goes before the news is said, or with it. */
export function newsOf(s: number): void {
  if (!looking.delete(s) || looking.size > 0) return;
  if (lookNote && toastsShown().list.includes(lookNote)) toastGone(lookNote);
  lookNote = null;
}
/** The player's company is in the world: that is a join's news. */
export function joinedNow(): void {
  for (const [s, type] of [...looking]) if (type === "join") newsOf(s);
}
/** The order as a sentence names it (server/saying.ts). */
const sayingOf = (a: LiveAction): string => saying(S.game!.w, a);

/** What became of an order no answer came to (server/world.ts onLost). When it did go through, the engine's answer says so. */
export function orderLost(r: SentRecord, gone: boolean): void {
  newsOf(r.s);
  const own = S.okText.get(r.s) === ""; // one the page sent by itself, which was never spoken of
  S.okText.delete(r.s);
  answerWaits.delete(r.s);
  if (!own) toast(gone ? SERVER_PLAY.gone(sayingOf(r.a)) : SERVER_PLAY.noAnswer, true);
  bumpData();
}

function sendFrom(g: LiveSession, a: Action, as: "brokerage" | "carrier" | undefined, ok: string, said: string | undefined): void {
  g.submit(a, as).then(
    (r) => {
      S.okText.set(r.s, ok);
      const late = isLate(r) || isUnsure(r);
      if (isUnsure(r)) lookingFor(r);
      else if (late) toast(SERVER_PLAY.saved);
      const slow = late ? undefined : setTimeout(() => toast(SERVER_PLAY.sent(sayingOf(a))), ANSWER_SLOW_MS);
      answerWaits.set(r.s, (res) => {
        clearTimeout(slow);
        if (res.ok) {
          cueFor(a);
          if (said) saidHook(said);
        }
        return false; // the answer is a toast, as every order's
      });
      bumpData();
    },
    (e: unknown) => toast(notSent(e), true),
  );
}
async function orderFrom(g: LiveSession, a: Action, as: "brokerage" | "carrier" | undefined, ok: string): Promise<OrderResult> {
  try {
    const r = await g.submit(a, as);
    if (isLate(r) || isUnsure(r)) {
      S.okText.set(r.s, ok);
      answerWaits.set(r.s, (x) => {
        if (x.ok) cueFor(a);
        return x.ok && !ok; // one the page sent by itself
      });
      if (isUnsure(r)) {
        // The notice says it, and goes when the news comes; the screen that asked stays as it is.
        if (ok) lookingFor(r);
        bumpData();
        return { ok: false, reason: "", unsent: true };
      }
      // After whatever the screen that asked says of it.
      if (ok) setTimeout(() => toast(SERVER_PLAY.saved), 0);
      bumpData();
      return { ok: true, at: r.at };
    }
    const res = await new Promise<ActionResult | null>((done) => {
      const late = setTimeout(() => {
        answerWaits.delete(r.s);
        done(null);
      }, ANSWER_WAIT_MS);
      answerWaits.set(r.s, (x) => {
        clearTimeout(late);
        done(x);
        return true;
      });
    });
    // Nothing for that long: the screen says it was sent, and the answer is a toast when it comes.
    if (!res) S.okText.set(r.s, ok);
    if (!res || res.ok) cueFor(a);
    bumpData();
    if (!res) return { ok: true, at: r.at };
    return res.ok ? { ok: true, at: null } : { ok: false, reason: refusalWords(res.reason, a.type) };
  } catch (e) {
    return { ok: false, reason: notSent(e), unsent: true };
  }
}
/** An order that isn't in the world: why, in the words of whoever refused it. One nobody can say that of has whole sentences of its own (server/world.ts NoAnswer). */
const notSent = (e: unknown): string => (globalThis.__LANES_SERVER__ && (e as { whole?: boolean } | null)?.whole ? (e as Error).message : `Couldn't send that order: ${(e as { message?: string })?.message ?? "the store refused it"}`);

export function act(a: Action, ok: string, said?: string, as0?: "brokerage" | "carrier"): void {
  const g = S.game!;
  const as = actsFor(a, as0);
  S.lastAct = { tab: S.tab, at: performance.now() };
  if (g.kind === "test") {
    if (S.testWatching || g.broken) return void toast(S.testWatching ? PENDING.testWatching : PENDING.testBroken, true);
    const r = g.act(a, as);
    persistTest(true);
    if (r.ok) {
      toast(ok);
      cueFor(a);
      if (said) saidHook(said);
    } else toast(refusalWords(r.reason, a.type), true);
    bumpData();
    return;
  }
  if (globalThis.__LANES_SERVER__) return sendFrom(g, a, as, ok, said);
  if (!g.writer) {
    toast(PENDING.liveWatching, true);
    return;
  }
  g.submit(a, as).then(
    (r) => {
      S.okText.set(r.s, ok);
      cueFor(a);
      toast(`Sent: ${describe(a)}. It takes effect at ${hhmm(r.at)} (${realUntil(g.msUntil(r.at))}).`);
      if (said) saidHook(said);
      bumpData();
    },
    (e: unknown) => toast(notSent(e), true),
  );
}

/** An order's outcome for a screen that shows it in place (S3: "Refused → the reason in red under it; no toast"). */
/** `unsent`: the engine never had it, or nobody can say yet, so the reason is the page's own words; empty when a notice says it. */
export type OrderResult = { ok: true; at: number | null } | { ok: false; reason: string; unsent?: true };

/**
 * Gives an order and answers in place: in a test world, at once; live, once it's in the store (it takes effect at
 * `at`, and its own result arrives later through onOwnResult). No toast: the screen that asked says what happened.
 */
/** An order for the company in view, or for `as` (the brokerage's first orders, sent as it's formed). */
export async function order(a: Action, ok: string, as0?: "brokerage" | "carrier"): Promise<OrderResult> {
  const g = S.game!;
  const as = actsFor(a, as0);
  S.lastAct = { tab: S.tab, at: performance.now() };
  if (g.kind === "test") {
    if (S.testWatching || g.broken) return { ok: false, reason: S.testWatching ? PENDING.testWatching : PENDING.testBroken };
    const r = g.act(a, as);
    persistTest(true);
    if (r.ok) cueFor(a);
    bumpData();
    return r.ok ? { ok: true, at: null } : { ok: false, reason: refusalWords(r.reason, a.type) };
  }
  if (globalThis.__LANES_SERVER__) return orderFrom(g, a, as, ok);
  if (!g.writer) return { ok: false, reason: PENDING.liveWatching };
  try {
    const r = await g.submit(a, as);
    S.okText.set(r.s, ok);
    cueFor(a);
    bumpData();
    return { ok: true, at: r.at };
  } catch (e) {
    return { ok: false, reason: notSent(e) };
  }
}

// Full screen, where the browser lets the page ask for it (Safari still uses the webkit names).
export const fsEnabled = (): boolean => Boolean(document.fullscreenEnabled || (document as any).webkitFullscreenEnabled);
export const fsActive = (): boolean => Boolean(document.fullscreenElement || (document as any).webkitFullscreenElement);
export function toggleFullscreen(): void {
  const d = document as any;
  const el = document.documentElement as any;
  const p = fsActive() ? (document.exitFullscreen?.() ?? d.webkitExitFullscreen?.()) : (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
  Promise.resolve(p).catch(() => toast("Your browser didn't allow full screen here. Use the browser's own full-screen view instead.", true));
}

// --- Theme ---------------------------------------------------------------------------

/**
 * One theme (Jeff, 2026-11-02: the picker goes); a theme stored by the old picker is ignored. The menu system (§1.1):
 * Sunset, from the title painting's colours.
 */
export function loadTheme(): void {
  S.theme = "sunset";
  document.documentElement.setAttribute("data-theme", S.theme);
}

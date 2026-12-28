import { crewed, dayOf, layerBlock, tokenLive, type Company, type World } from "@lanes/engine";
import { dayDate } from "./format.js";
import { GAME_CONFIG } from "./game.js";
import { PENDING } from "./copy-pending.js";
import { gapToTruck } from "./figures.js";
import { S, setOnboard } from "./state.js";
import { skippedSteps, stepScope, walkSteps } from "./walkthrough.js";

/**
 * The tab registry: every panel the rack can show, with its label and icon. The nav, the More list, the teaser row,
 * the panel switch (ui/Rack.tsx PANELS, a Record over these ids so a tab can't be left without a panel) and the
 * walkthrough's "Go to" buttons all read it, so a tab is added, renamed, moved or opened here only.
 *
 * The first ten minutes (specs/first-ten-minutes.md, copy-first-ten-minutes.md): four in the nav, Truck · Loads ·
 * Money · More. More lists Julia, Help and Company, then the teasers: each a tab that opens on its trigger and
 * until then shows a card saying what it is and when it opens.
 */
export const TAB_IDS = ["fleet", "loads", "money", "more", "iuliia", "guide", "company", "ranks", "intel", "standing", "staff", "market", "rates", "logbook", "finance", "economy", "business", "backlot", "brokerage", "book", "carriers"] as const;
export type Tab = (typeof TAB_IDS)[number];

export interface Teaser {
  /** What it is, in one line. */
  what: string;
  /** Julia's line about it. */
  iuliia: string;
  /** When it opens, as the card says it: "at your second truck", "on Jan 29, Year 1". */
  opens: (w: World) => string;
  /** Whether it has opened for this company. */
  open: (w: World, c: Company | null) => boolean;
  /** Not offered at all (its rule's switch is off): no card, no row. */
  hidden?: () => boolean;
  /**
   * Opens on the company's progress, which can fall back (cash, a truck sold, a seat filled), so once open for a company
   * it stays open (the director, 2026-11-09: no tab ever vanishes from More). Kept in the browser's onboarding record.
   */
  sticky?: boolean;
}

export interface TabDef {
  id: Tab;
  label: string;
  /** The code-drawn icon's name (art.ts), used until the menu atlases (ui/kit.png, ui/icons.png) are in. */
  icon: string;
  /** A tab that opens on a trigger; until then it is a card in More (and on the laptop's teaser row). */
  teaser?: Teaser;
}

const trucksOf = (w: World, c: Company) => (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
/** The day a layer opens, as a date: its published day of the beta, or after launch. */
export const layerDay = (w: World, layer: "businesses" | "brokerage"): string => dayDate((w.token.launchDay ?? 0) + w.cfg.unlockLadder.layers[layer].afterDays);
/** The walkthrough step the Dealer and Finance wait for ("when Julia says so": buying your first truck). */
const OWN_STEP = walkSteps(GAME_CONFIG).findIndex((s) => s.id === "own");
/**
 * The first truck within reach (the director, 2026-11-09, ruled again after QA's replay): the one first-truck figure met
 * (figures.ts gapToTruck: the cheapest truck's cash on the day, less the player's cash), the same figure the teaser,
 * Julia's page and the Dealer's card show, so the opening and the number never disagree. The hold toward the lessor's
 * truck counts inside it, not as a rule of its own. Kept for the game minute, since the nav and More read it every draw.
 */
let affordMemo: { w: World | null; t: number; c: number; v: boolean } = { w: null, t: -1, c: -1, v: false };
export function firstTruckAffordable(w: World, c: Company): boolean {
  if (affordMemo.w === w && affordMemo.t === w.t && affordMemo.c === c.id) return affordMemo.v;
  const gap = gapToTruck(w, c);
  const v = gap.gapFd <= 0 && Number.isFinite(gap.needNowFd);
  affordMemo = { w, t: w.t, c: c.id, v };
  return v;
}

/**
 * When the Dealer and Finance open (the director, 2026-11-02, QA item 8 and 2026-11-09), whichever comes first:
 * - the first truck is within reach (firstTruckAffordable), whatever the walkthrough's step, so Julia's "you can afford
 *   your next truck now" never points at a closed tab;
 * - the walkthrough reaches the first-truck step, a skipped step counting as passed (a skipped step never keeps a tab
 *   closed: the gamer's diary skipped "The law" and the Dealer stayed shut);
 * - day 28, when her line ("most need a second truck · See the Dealer") reaches this company; a company that began after
 *   the line's window (milestones.ts) never hears it. The line before day 28 carries its button only once the Dealer is
 *   open (ui/Milestones.tsx).
 * Once open, tabOpen keeps them open (sticky).
 */
export function firstTruckOpen(w: World, c: Company, skipped: readonly string[] = skippedSteps(S.onboard.seen, w, c)): boolean {
  if (trucksOf(w, c).length >= 2) return true;
  const index = walkSteps(GAME_CONFIG).findIndex((s) => !s.done(w, c) && !skipped.includes(s.id));
  if (index < 0 || index >= OWN_STEP) return true;
  if (firstTruckAffordable(w, c)) return true;
  const ladder = w.cfg.unlockLadder;
  if (!ladder.enabled && !ladder.beta.enabled) return false;
  const d28 = ladder.layers.businesses.afterDays;
  const win = w.cfg.guide.milestoneWindowDays;
  return c.createdDay <= d28 + win && Math.floor(w.t / w.cfg.time.gameMinutesPerDay) >= d28;
}

export const TABS: readonly TabDef[] = [
  { id: "fleet", label: "Truck", icon: "truck" },
  { id: "loads", label: "Loads", icon: "board" },
  { id: "money", label: "Money", icon: "money" },
  { id: "more", label: "More", icon: "star" },
  { id: "iuliia", label: "Julia", icon: "people" },
  { id: "guide", label: "Help", icon: "book" },
  { id: "company", label: "Company", icon: "building" },
  // Ranks (ui/panels/Ranks.tsx): the player's place among the carriers, the companies around it and a rival.
  { id: "ranks", label: "Ranks", icon: "standing" },
  { id: "intel", label: "Intel", icon: "people" },
  // Standing with shippers (UX next-screens §1.3): under More, shown from the first on-time direct delivery (§1.0).
  { id: "standing", label: "Standing", icon: "standing" },
  {
    id: "staff",
    label: "Staff",
    icon: "people",
    teaser: {
      what: "Drivers and dispatchers: who you hire, what you pay them and who stays.",
      iuliia: "You'll need a driver when you get a second truck, or sooner if you have an empty seat.",
      opens: () => PENDING.staffOpens,
      open: (w, c) => !!c && (trucksOf(w, c).length >= 2 || trucksOf(w, c).some((t) => !crewed(t))),
      sticky: true,
    },
  },
  {
    id: "market",
    label: "Dealer",
    icon: "tag",
    teaser: {
      what: "New, used and leased trucks, plus trailers of your own.",
      iuliia: "I'll tell you when it's time to buy. The first one is just math.",
      opens: () => PENDING.dealerOpens,
      open: (w, c) => !!c && firstTruckOpen(w, c),
      sticky: true,
    },
  },
  {
    id: "rates",
    label: "Rates",
    icon: "pin",
    teaser: {
      what: "What each hub pays for each trailer, and which way freight is moving.",
      iuliia: "This gets useful once you've been paid and you know what a rate is.",
      opens: () => "at your first delivery",
      open: (_w, c) => !c || c.delivered > 0,
    },
  },
  {
    id: "logbook",
    label: "Logbook",
    icon: "star",
    teaser: {
      what: "What your Miles become, and when.",
      iuliia: "This one opens when the token launches, and not a day sooner.",
      // In plain words, as the Back Lot's: the beta's end is the launch the config holds (token.betaYears, with the token
      // on); with the token off no launch is held, so no time is named.
      opens: (w) => (w.cfg.token.enabled ? "when the token launches, at the end of the beta" : "when the token launches"),
      open: (w) => tokenLive(w),
    },
  },
  {
    id: "finance",
    label: "Finance",
    icon: "fd",
    teaser: {
      what: "How you get paid on your own truck: quick pay, one load at a time, or a factoring contract.",
      iuliia: "Read this before you buy, not after. On your own truck, the wait for your money starts with the first load.",
      // The director, 2026-11-02 (2b32a9d): Finance opens with the first-truck step, beside the Dealer, so Julia never
      // points at a locked tab.
      opens: () => PENDING.financeOpens,
      open: (w, c) => !!c && firstTruckOpen(w, c),
      sticky: true,
    },
  },
  {
    id: "economy",
    label: "Economy",
    icon: "star",
    teaser: {
      what: "The books for the whole market: what comes in and what goes out.",
      iuliia: "Once you're a month in, you'll want this.",
      // The first monthly report: the end of the world's first month (time.daysPerMonth; page batch P84, part 2).
      opens: (w) => `at the first monthly report, ${dayDate(w.cfg.time.daysPerMonth)}`,
      open: (w) => dayOf(w.t, w.cfg) >= w.cfg.time.daysPerMonth,
    },
  },
  {
    id: "business",
    label: "Business",
    icon: "wrench",
    teaser: {
      what: "Yards, shops, truck stops and warehouses.",
      iuliia: "Nobody needs a warehouse in week one.",
      opens: (w) => `on ${layerDay(w, "businesses")}`,
      open: (w) => !layerBlock(w, "businesses"),
    },
  },
  {
    id: "backlot",
    label: "Back Lot",
    icon: "wrench",
    teaser: {
      what: "Player against player, coming in a later beta, with a gate and cameras for your yard.",
      iuliia: "Someone will want your cargo one day. Lock the gate.",
      opens: () => "in a later beta",
      open: (w) => w.cfg.robbery.enabled && w.cfg.robbery.lot.enabled && !layerBlock(w, "robbery"),
    },
  },
  {
    // A player's brokerage (brokerage-rule.md section 7): the teaser before its layer opens, then "Start a brokerage".
    id: "brokerage",
    label: "Brokerage",
    icon: "book",
    teaser: {
      what: "Your own brokerage: a second company that posts freight for other carriers to haul.",
      iuliia: `You'll need an active carrier and ${GAME_CONFIG.token.staking.roles.broker.toLocaleString("en-US")} FD for the bond.`,
      opens: (w) => `on ${layerDay(w, "brokerage")}`,
      open: (w) => w.cfg.brokerage.enabled && !layerBlock(w, "brokerage"),
      hidden: () => !GAME_CONFIG.brokerage.enabled,
    },
  },
  // A player's brokerage (specs/brokerage-ux.md section 2): its own bar's two places past Money and More.
  { id: "book", label: "Book", icon: "book" },
  { id: "carriers", label: "Carriers", icon: "people" },
];

const BY_ID = new Map(TABS.map((t) => [t.id, t]));
export const tabDef = (id: Tab): TabDef => BY_ID.get(id)!;

/** The nav's four, in order. */
export const NAV: readonly Tab[] = ["fleet", "loads", "money", "more"];
/** The brokerage's four (specs/brokerage-ux.md section 2): the same places as the carrier's, so the thumb learns one bar. */
export const BROKER_NAV: readonly Tab[] = ["book", "carriers", "money", "more"];
/** Under More, before the teasers. */
export const MORE: readonly Tab[] = ["iuliia", "guide", "company", "ranks", "intel", "standing"];

/** A tab's label for this company: "Truck" reads "Trucks" from the second truck. */
export function tabLabel(id: Tab, w: World | null, c: Company | null): string {
  if (id === "fleet" && w && c && trucksOf(w, c).length >= 2) return "Trucks";
  return tabDef(id).label;
}
export const TAB_NAME = Object.fromEntries(TABS.map((t) => [t.id, t.label])) as Record<Tab, string>;

/** The onboarding record's mark for a sticky tab that has opened for this company. */
const openKey = (id: Tab, w: World, c: Company): string => `${stepScope(w, c)}|open:${id}`;
/** Whether a tab shows its panel (not its teaser card) for this company; a sticky one, once open, stays open. */
export const tabOpen = (id: Tab, w: World, c: Company | null): boolean => {
  const t = tabDef(id).teaser;
  if (!t) return true;
  if (!t.sticky || !c) return t.open(w, c);
  const key = openKey(id, w, c);
  if (S.onboard.seen.includes(key)) return true;
  if (!t.open(w, c)) return false;
  // Marked after the draw that found it open, never during it.
  queueMicrotask(() => {
    if (!S.onboard.seen.includes(key)) setOnboard({ seen: [...S.onboard.seen, key] });
  });
  return true;
};
/** The teaser tabs, open or not, in order. */
export const teaserTabs = (): TabDef[] => TABS.filter((t) => t.teaser && !t.teaser.hidden?.());
/** Which nav item a tab sits under: its own, or More for everything else. */
export const navOf = (id: Tab): Tab => (NAV.includes(id) || BROKER_NAV.includes(id) ? id : "more");

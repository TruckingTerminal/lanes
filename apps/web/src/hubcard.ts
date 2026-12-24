import { dayOf, EQUIPMENT, followByTrailerOn, followFactor, followTrucksOn, marketMood, garagingOf, homeCrowding, hubOpen, hubTheftRisk, localShare, planIndex, reloadGrade, type Company, type World } from "@lanes/engine";
import type { Equipment } from "@lanes/config";
import { hubs as HUBS } from "@lanes/data";
import { starterBreakEven } from "./breakeven.js";
import { keepNote } from "./books.js";
import { FIRST_HUBS } from "./game.js";
import { HUB_CARD, SEASON, STARTERS, SECURITY } from "./copy.js";
import { PENDING } from "./copy-pending.js";
import { FIXES } from "./copy-fixes.js";
import { fd, pct, TRAILER_NAME } from "./format.js";
import { HUB_TRAILER } from "./copy-cockpit.js";

/**
 * A hub as the first entry shows it (specs/first-ten-minutes.md, S1, "The hub card"): every figure is one the engine
 * already reports, read for a dry van, and none of them needs a company. The world is enough, so the card reads the
 * same before the player's company exists as after.
 */
export interface HubFacts {
  name: string;
  character: string | null;
  /** The director's ruling 22: the young market's sentence under the country line (youngMarketLine), null from day 42. */
  young: string | null;
  /** The hub's own season line (seasonLine): its freight against its trucks. It leads, in a list's row and on the hub's page. */
  season: string;
  /**
   * Page batch P92, item 3: with freight.followTrucks.byTrailer on and a trailer other than the van read (cardTrailers), the
   * season line for each trailer, labelled with its name (HUB_TRAILER.season), van first; `season` is then these joined.
   * Absent where the card reads the van alone.
   */
  seasons?: string[];
  /**
   * The country's reading on its own line (moodLine), null while steady. Client batch 6 (QA): it sat in one paragraph with
   * the hub's line and read as a contradiction ("booming across the country" over "a little thin"); it reads rates, not freight.
   */
  country: string | null;
  freight: string[];
  whosHere: string[];
  costs: string[];
  outbound: string;
  /** Open dry-van loads leaving the hub: what "busiest first" sorts by. */
  posted: number;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The game calendar's month, spelled out (30-day months, as format.ts dates them). */
export const monthName = (day: number): string => MONTHS[Math.min(11, Math.floor((day % 365) / 30))]!;

/**
 * What NPC shippers post at a hub for a trailer against its base freight (freight.followTrucks): the engine's follow
 * multiplier (followFactor; 0 at a closed hub), and 1 with the switch off. The one place the page reads it.
 */
export const shippersPost = (w: World, hub: number, eq: Equipment): number => (followTrucksOn(w) ? followFactor(w, hub, eq) : 1);

/**
 * The season line (studio/reviews/economy-first-board.md, "the measure"): the hub's open dry-van loads a starter would
 * clear by `ui.season.margin` over its break-even, per round of the van freight the hub posts now: its base van freight
 * times what its shippers post for the trucks at work (shippersPost; 1 with freight.followTrucks off, so the reading is
 * as it always was). It reads the board as it stands this round (the engine keeps no past boards to average over), so
 * near a cut point it can move round to round.
 */
// Page batch P92, item 3: `eq`, the trailer read (the van by default): its open loads, a starter with that trailer
// (breakeven.ts starterBreakEven) and its own base freight and shippersPost. The van's is kept under the hub alone.
const measured = new WeakMap<World, { t: number; byHub: Map<number | string, number> }>();
const measureKey = (hub: number, eq: Equipment): number | string => (eq === "van" ? hub : `${hub}:${eq}`);
export function seasonMeasure(w: World, hub: number, eq: Equipment = "van"): number {
  // Once per hub per game minute: the All hubs list reads every hub on every redraw.
  let memo = measured.get(w);
  if (!memo || memo.t !== w.t) measured.set(w, (memo = { t: w.t, byHub: new Map() }));
  const hit = memo.byHub.get(measureKey(hub, eq));
  if (hit !== undefined) return hit;
  const x = measure(w, hub, eq);
  memo.byHub.set(measureKey(hub, eq), x);
  return x;
}
function measure(w: World, hub: number, eq: Equipment): number {
  const m = w.cfg.ui.season.margin;
  let good = 0;
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.equipment !== eq || l.origin !== hub) continue;
    if (l.ceiling / starterBreakEven(w, hub, l, eq) - 1 >= m) good++;
  }
  const f = w.cfg.freight;
  const totalWeight = w.net.hubs.reduce((a, h) => a + h.weight, 0);
  const h = w.net.hubs[hub]!;
  const base = (f.baseLoadsPerRound * h.weight) / totalWeight * f.equipmentShare[eq] * h.imbalance[eq] * shippersPost(w, hub, eq);
  return base > 0 ? good / base : 0;
}
/**
 * The reading the card shows: the mean of the last four rounds' readings for the hub, so the line doesn't flip from
 * round to round near a cut point. Kept in memory as the page sees rounds pass; it starts again on a reload.
 */
const ROUNDS_KEPT = 4;
const history = new WeakMap<World, Map<number | string, { round: number; value: number }[]>>();
keepNote("hubcard", history);
// Page batch P92, item 3: `eq` as seasonMeasure's; each trailer's readings are kept apart, the van's under the hub alone.
export function seasonReading(w: World, hub: number, eq: Equipment = "van"): number {
  let byHub = history.get(w);
  if (!byHub) history.set(w, (byHub = new Map()));
  const key = measureKey(hub, eq);
  const list = byHub.get(key) ?? [];
  const round = Math.floor(w.t / (12 * 60));
  const value = seasonMeasure(w, hub, eq);
  if (list.length && list[list.length - 1]!.round === round) list[list.length - 1]!.value = value;
  else list.push({ round, value });
  while (list.length > ROUNDS_KEPT) list.shift();
  byHub.set(key, list);
  return list.reduce((a, x) => a + x.value, 0) / list.length;
}
/** How many rounds' readings the rolling mean has for a hub so far. */
export const seasonRounds = (w: World, hub: number): number => history.get(w)?.get(hub)?.length ?? 0;

/** The starter hubs open now (the only ones a company may call home; every starter with freight.openMap off), as world hub indices. */
export const starterHubs = (w: World): number[] => w.net.hubs.map((h, i) => (HUBS.some((x) => x.id === h.id && x.isStarter) && hubOpen(w, i) ? i : -1)).filter((i) => i >= 0);

/** Takes a reading of every starter hub for the rolling mean (the test world's warm-up calls it after each round). */
export function sampleStarters(w: World): void {
  for (const i of starterHubs(w)) seasonReading(w, i);
}

/**
 * The starter hubs, best freight right now first (Jeff, 2026-11-02): by the four-round mean of the season measure.
 * Until every starter has its four rounds, and between equal readings, the fallback order (game.ts FIRST_HUBS) decides.
 */
export function rankStarters(w: World): number[] {
  const starters = starterHubs(w);
  const fall = (i: number) => {
    const k = FIRST_HUBS.indexOf(w.net.hubs[i]!.id);
    return k < 0 ? FIRST_HUBS.length : k;
  };
  const ready = starters.every((i) => seasonRounds(w, i) >= ROUNDS_KEPT);
  const score = new Map(starters.map((i) => [i, ready ? seasonReading(w, i) : 0]));
  return [...starters].sort((a, b) => score.get(b)! - score.get(a)! || fall(a) - fall(b) || a - b);
}

/** Whether every one of these hubs reads thin (under ui.season.thinUnder): Julia's three, when none has freight to speak of. */
export const allThin = (w: World, hubs: readonly number[]): boolean => hubs.length > 0 && hubs.every((i) => seasonReading(w, i) < w.cfg.ui.season.thinUnder);
/** Whether every one of these hubs reads good or better (from ui.season.fineFrom): Julia's three, when each has freight to speak of. */
export const allFine = (w: World, hubs: readonly number[]): boolean => hubs.length > 0 && hubs.every((i) => seasonReading(w, i) >= w.cfg.ui.season.fineFrom);

// Page batch P92, item 3: `eq` as seasonMeasure's.
export function seasonLine(w: World, hub: number, eq: Equipment = "van"): string {
  const k = w.cfg.ui.season;
  const x = seasonReading(w, hub, eq);
  const month = monthName(dayOf(w.t, w.cfg));
  if (x < k.thinUnder) return SEASON.thin(month);
  if (x < k.fineFrom) return SEASON.littleThin(month);
  if (x >= k.busyFrom) return SEASON.busy(w.net.hubs[hub]!.name, month);
  return SEASON.fine(month);
}

/**
 * The country's reading while the market is booming or slumping (freight.ts marketMood: the last week's cleared rate
 * across the country against the four weeks before), null while steady: once under a list of hubs, and on its own line
 * under a hub's own on its page. It reads rates, so it says rates and says whose (client batch 6).
 */
export function moodLine(w: World): string | null {
  const m = marketMood(w);
  return m.state === "steady" ? null : m.state === "booming" ? PENDING.countryRatesUp(pct(m.change)) : PENDING.countryRatesDown(pct(-m.change));
}

/**
 * The director's ruling 22: a world under this many days old, counted from its day 0 (the same on every page), says it's
 * young. The trigger is the age alone: the live world until its day 42, a test world for its first 32 days (it opens at
 * day 10), and never a world that opens past day 42.
 */
export const YOUNG_MARKET_DAYS = 42;
export const youngMarket = (w: World): boolean => dayOf(w.t, w.cfg) < YOUNG_MARKET_DAYS;

/** Ruling 22: the second sentence under the country line, on the hub list and a hub's page; null from day 42. */
export const youngMarketLine = (w: World): string | null => (youngMarket(w) ? FIXES.youngMarket(dayOf(w.t, w.cfg)) : null);

/** Ruling 22: Julia's line on a loan or lease sheet, under "Weekly payment", once a sheet; null from day 42. */
export const youngRatesLine = (w: World): string | null => (youngMarket(w) ? FIXES.iuliiaYoungRates : null);

const timesWord = (x: number): string => (Math.abs(x - 2) < 0.25 ? "twice" : Math.abs(x - 3) < 0.25 ? "three times" : `${x.toFixed(1)} times`);
const outWord = (x: number): string => (x >= 1.15 ? "strong" : x <= 0.75 ? "thin" : "even");

/**
 * Page batch P10, item 6: the Rates table's words for loads per truck (Rates.tsx tag), as the board's chip says them; the
 * thresholds as they were. Page batch P11, item 5: one function, read by the hub card and the load sheet's market line.
 */
export const marketWord = (ratio: number): string => (ratio >= 1.5 ? "hot" : ratio >= 1.1 ? "tight" : ratio <= 0.7 ? "loose" : "balanced");

/**
 * Page batch P11, item 5: the load sheet's market line beside its reload line (ui/panels/Board.tsx, ui/panels/Loads.tsx), the
 * hub card's figure and words (marketWord; HUB_CARD.perTruck's "1.2 loads per truck") for the delivery's town, read from
 * the source the board's market note reads (w.lastRatioEq, for the load's own trailer: board.ts marketHeat; the hub card
 * reads the van's), so the market and the reload each show with their own number.
 */
export function marketLine(w: World, l: { dest: number; equipment: (typeof EQUIPMENT)[number] }): [string, string] {
  const ratio = w.lastRatioEq[planIndex(l.dest, EQUIPMENT.indexOf(l.equipment))] ?? 1;
  return [PENDING.marketAt(w.net.hubs[l.dest]!.name), PENDING.marketValue(marketWord(ratio), ratio.toFixed(1))];
}

/**
 * Page batch P92, item 3: the trailers the hub card reads its season line for. With freight.followTrucks.byTrailer on, each
 * trailer the company `c` runs (its trucks' trailers, retired trucks aside), in EQUIPMENT's order, van first; for a company
 * with no truck, the trailer it would start with (Company.leaseTrailer, else the van); with no company, the van. With the
 * switch off, the van.
 */
export function cardTrailers(w: World, c: Company | null): Equipment[] {
  if (!followByTrailerOn(w) || !c) return ["van"];
  const fleet = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired");
  const runs = new Set<Equipment>(fleet.length ? fleet.map((t) => t.trailer) : [c.leaseTrailer ?? "van"]);
  return EQUIPMENT.filter((e) => runs.has(e));
}

/** Page batch P92, item 3: the season line for each trailer read (cardTrailers), labelled; null where that is the van alone. */
function seasonsFor(w: World, hub: number, c: Company | null): string[] | null {
  const eqs = cardTrailers(w, c);
  if (eqs.every((e) => e === "van")) return null;
  return eqs.map((e) => HUB_TRAILER.season(TRAILER_NAME[e], seasonLine(w, hub, e)));
}

// Page batch P92, item 3: `c`, the company whose trailers the season line reads (cardTrailers); none by default.
export function hubFacts(w: World, hub: number, c: Company | null = null): HubFacts {
  const h = w.net.hubs[hub]!;
  const seasons = seasonsFor(w, hub, c);
  const van = EQUIPMENT.indexOf("van");
  let posted = 0;
  let rateSum = 0;
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.equipment !== "van" || l.origin !== hub) continue;
    posted++;
    rateSum += l.bookNow;
  }
  const ratio = w.lastRatioEq[planIndex(hub, van)] ?? 1;
  // Page batch P10, item 6: the Rates table's words for loads per truck (Rates.tsx tag), as the board's chip says them; the
  // thresholds as they were.
  const ratioWord = marketWord(ratio);
  const imb = h.imbalance.van;
  // Page batch P90: the engine's word for the reload (freight.ts reloadGrade), the load sheet's and the map's.
  const reload = reloadGrade(w, hub, "van");
  const crowd = homeCrowding(w)[hub] ?? 1;
  const k = w.cfg.homeBase;
  const metro = k.yardTier[0] + k.yardTier[1] * h.weight;
  const yard = k.yardPerTruckWeek * metro * Math.min(k.yardCrowdClamp[1], Math.max(k.yardCrowdClamp[0], crowd));
  const ins = garagingOf(h.id) - 1;
  const theft = hubTheftRisk(w, hub);
  return {
    name: h.name,
    character: STARTERS[h.id]?.character ?? null,
    season: seasons ? seasons.join(" ") : seasonLine(w, hub),
    ...(seasons ? { seasons } : {}),
    country: moodLine(w),
    young: youngMarketLine(w),
    freight: [
      HUB_CARD.posted(posted, posted ? (rateSum / posted).toFixed(2) : "–"),
      HUB_CARD.perTruck(ratio.toFixed(1), ratioWord),
      HUB_CARD.ships(imb >= 1.1 ? "more than" : imb <= 0.9 ? "less than" : "about what"),
      HUB_CARD.reload(reload),
    ],
    whosHere: [HUB_CARD.carriers(crowd >= 1.25 ? "many" : crowd <= 0.8 ? "few" : "a fair share"), HUB_CARD.locals(pct(localShare(w, hub, "van")))],
    costs: [HUB_CARD.insurance(pct(Math.abs(ins)), Math.abs(ins) < 0.02 ? null : ins > 0 ? "above" : "below"), HUB_CARD.yard(fd(yard)), HUB_CARD.security(SECURITY.band(theft))],
    outbound: `Van ${outWord(h.imbalance.van)} · Reefer ${outWord(h.imbalance.reefer)} · Flatbed ${outWord(h.imbalance.flatbed)}`,
    posted,
  };
}

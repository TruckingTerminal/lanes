import { newEntrant, canMakeHot, filesForOpening, freeOf, homeBlock, windowsOn, type Reach, homeEdge, resting, profitAt, clearsNear as engineClearsNear, clearsNearParts, dayOf, dockHoursAt, dutyResetAt, nextOpen, dispatchProfile, EQUIPMENT, emptyMiles, expectedReloadDeadheadMi, mayTakeWhy, operatingTrucks, ownerDrawFd, placeMiles, placeToll, planIndex, vettingBlock, handBidFloorBlock, handBidFloorFd, ownLoadBlock, ownFloor, centUp, clearsAt, ownMost, samePerson, tenderedRate, pickupClosed, roundT, type Company, type Load, type Truck, type World } from "@lanes/engine";
import { COMMODITIES } from "@lanes/data";
import { trueBreakEven } from "./breakeven.js";
import { newCarrier } from "./brokerrules.js";
import { ANSWER, LOAD, WALL, type VetPoster } from "./copy.js";
import { grammar, grouped, shortDate } from "./format.js";
import { DESK } from "./copy-broker.js";
import { PENDING } from "./copy-pending.js";
import { FIXES } from "./copy-fixes.js";
import { truckNumber } from "./trucknos.js";
import { searchNames } from "./placewords.js";
import { bidMissFor, bookBar, reachChip, reachFor, whenAt } from "./windowsui.js";

/**
 * The board's arithmetic (specs/first-ten-minutes.md, S2–S5), apart from the screen so it can be tested: each open load
 * a truck could take, with its profit at book-now and at the suggested bid on the one break-even (breakeven.ts), the
 * reason it's blocked if it is, and the sorts and filters the cards use.
 */
export interface BoardRow {
  l: Load;
  /** Empty miles to the pickup. */
  dh: number;
  /** The break-even per mile: the same number the chip, S3's row and S7's pay line show. */
  be: number;
  /** The expected empty run out of the destination, which the break-even prices in (S3 names it as an expectation). */
  reloadMi: number;
  tolls: number;
  total: number;
  profitBook: number;
  /** What the lease would hold back toward the player's own truck from the load at book-now (leaseHold). */
  heldBook: number;
  /** What it usually clears near (clearsNear), per mile. */
  clears: number;
  /** The suggested bid (suggestBid), or null when nothing above book-now is worth betting on, or no bid can win (bidMissFor). */
  suggest: number | null;
  profitSuggest: number | null;
  /** The destination market's loads per truck for this trailer last round (the Rates table's figure): hot at 1.5, tight at 1.1. */
  heat: number;
  /** The owner's draw over the loaded and empty miles when it stays with the company (ownerDrawFd): the cash segment counts it. */
  draw: number;
  /** Why this company can't take it now, as the chip says it; null when it can. */
  block: string | null;
  /** leverage.localHoldHandBids: the only block is a locals-first hold in its last round, so a bid by hand is filed for the opening. */
  files: boolean;
  /** Delivery windows (client batch W): canMake's answer for this truck, from where it will be free; null with windows off. */
  reach: Reach | null;
}

/**
 * "hot" (Jeff, 2026-11-04, in place of "deliver"): loads bound for the hottest markets first. "pickup" (client batch W, the
 * director): the pickup's close first, the default once windows are on.
 */
export type BoardSort = "nearest" | "pay" | "hot" | "clears" | "pickup";

/** A market's loads per truck for a trailer last round, as the Rates table reads it. */
export const marketHeat = (w: World, hub: number, eq: Load["equipment"]): number => w.lastRatioEq[planIndex(hub, EQUIPMENT.indexOf(eq))] ?? 1;
export interface BoardFilter {
  /** Where it delivers (destMatch): a city, a state, a market or a DAT zone; "" or "any" for anywhere. */
  dest: string;
  /** The loaded rate per mile at least, and the trip at most this long (0: no limit). */
  minRpm?: number;
  maxMiles?: number;
  maxDh: number;
  query: string;
  /** Only the loads this company posted, as broker or shipper (Intel's "Their loads on the board"). */
  poster?: number | null;
  /** Only this load (page batch P1, B1: a load opened by its id, whatever the board's own filter). */
  id?: number;
}

/** The rate over the loaded and empty miles together (Jeff, 2026-11-04: the empty miles cost what loaded ones do); null with no empty miles. */
export const allInRate = (total: number, loadedMi: number, dh: number): string | null => (dh >= 1 ? (total / (loadedMi + dh)).toFixed(2) : null);

const STATE_NAMES: Record<string, string> = { AL: "alabama", AK: "alaska", AZ: "arizona", AR: "arkansas", CA: "california", CO: "colorado", CT: "connecticut", DE: "delaware", DC: "district of columbia", FL: "florida", GA: "georgia", HI: "hawaii", ID: "idaho", IL: "illinois", IN: "indiana", IA: "iowa", KS: "kansas", KY: "kentucky", LA: "louisiana", ME: "maine", MD: "maryland", MA: "massachusetts", MI: "michigan", MN: "minnesota", MS: "mississippi", MO: "missouri", MT: "montana", NE: "nebraska", NV: "nevada", NH: "new hampshire", NJ: "new jersey", NM: "new mexico", NY: "new york", NC: "north carolina", ND: "north dakota", OH: "ohio", OK: "oklahoma", OR: "oregon", PA: "pennsylvania", RI: "rhode island", SC: "south carolina", SD: "south dakota", TN: "tennessee", TX: "texas", UT: "utah", VT: "vermont", VA: "virginia", WA: "washington", WV: "west virginia", WI: "wisconsin", WY: "wyoming" };
/** DAT's zones, the ZIP code's first digit: Z0 New England to Z9 the Pacific. */
export const ZONES: Record<string, readonly string[]> = { Z0: ["CT", "MA", "ME", "NH", "NJ", "RI", "VT"], Z1: ["DE", "NY", "PA"], Z2: ["DC", "MD", "NC", "SC", "VA", "WV"], Z3: ["AL", "FL", "GA", "MS", "TN"], Z4: ["IN", "KY", "MI", "OH"], Z5: ["IA", "MN", "MT", "ND", "SD", "WI"], Z6: ["IL", "KS", "MO", "NE"], Z7: ["AR", "LA", "OK", "TX"], Z8: ["AZ", "CO", "ID", "NM", "NV", "UT", "WY"], Z9: ["AK", "CA", "HI", "OR", "WA"] };

/**
 * Whether a load delivers where the destination filter says (Jeff, 2026-11-04, as on DAT): a city ("Tampa", "Tampa, FL",
 * "Dallas TX"), a state ("FL", "Florida"), a market ("DAL") or a zone ("Z3"); several, separated by commas or spaces,
 * match any; empty matches every load.
 */
export function destMatch(w: World, l: Load, text: string): boolean {
  const q = text.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q || q === "any" || q === "anywhere") return true;
  const p = w.net.places[l.destPlace]!;
  const h = w.net.hubs[l.dest]!;
  const st = p.state.toUpperCase();
  const stateOf = (term: string): boolean => term === st.toLowerCase() || STATE_NAMES[st] === term || (/^z\d$/.test(term) && (ZONES[term.toUpperCase()] ?? []).includes(st));
  // A section of a city is found by its own name and by each city above it (placewords.ts searchNames), any other place by its name.
  const cityOf = (term: string, word = false): boolean => term.length >= 3 && (searchNames(w.net, l.destPlace, word).some((x) => x.toLowerCase().startsWith(term)) || h.name.toLowerCase().startsWith(term) || h.id.toLowerCase() === term);
  if (stateOf(q)) return true;
  const m = /^(.+?)[,\s]+([a-z]{2}|z\d)$/.exec(q);
  // "Tampa, FL" needs both; a city that merely ends in two letters ("Santa Fe") falls through to the terms below.
  if (m && stateOf(m[2]!)) return cityOf(m[1]!);
  const terms = q.split(/[,\s]+/);
  return terms.some((t) => stateOf(t) || cityOf(t, terms.length > 1));
}

/** The company that posted a load: its broker, else its shipper (null for an NPC shipper's load). */
export const posterOf = (l: Load): number | null => l.brokerId ?? l.shipperId ?? null;

/** brokerRisk.entry: "New broker · since <date>" for an AI brokerage that entered by conditions, while it's new (engine newEntrant); else null. */
export const newBrokerLine = (w: World, c: Company | null | undefined): string | null => (c && newEntrant(w, c) ? FIXES.newBroker(shortDate(c.authority.since)) : null);

/**
 * What a load "usually clears near" on the board: the engine's figure (freight.ts clearsNear), the lane's trailing clears
 * for this trailer, else its origin market's, else the load's own reference; never above this load's ceiling.
 */
export const clearsNear = (w: World, l: Load): number => engineClearsNear(w, l);

/**
 * Where clearsNear's figure came from, for its explanation. freight.ts reads a table once it has CLEARS_MIN clears (5); the
 * recorder (pro/recorder.ts) keeps a day's taken rate only over as many clears.
 */
export const CLEARS_MIN = 5;
export function clearsNearSource(w: World, l: Load): { from: "lane" | "market" | "load"; n: number; rate: number; capped: boolean; shares?: { lane: number; market: number; load: number } } {
  // The economy's ratio rule (freight.clearsNear.ratio): the figure's share from the lane, its market and the load's own
  // reference, by the weights the engine blends them with (freight.ts clearsNearParts); the largest names the source.
  if (w.cfg.freight.clearsNear.ratio) {
    const p = clearsNearParts(w, l);
    const lane = p.laneW / (p.laneW + p.prior);
    const market = (1 - lane) * (p.hubW / (p.hubW + p.prior));
    const load = Math.max(0, 1 - lane - market);
    const rate = p.laneRatio * l.refRate * (l.hot || 1);
    const from = lane >= market && lane >= load ? "lane" : market >= load ? "market" : "load";
    return { from, n: Math.round(from === "lane" ? p.laneW : p.hubW), rate, capped: rate > l.ceiling, shares: { lane, market, load } };
  }
  const lane = w.clears?.lane[`${l.laneId}:${l.equipment}`];
  const hub = w.clears?.hub[`${l.origin}:${l.equipment}`];
  const [from, rate, n] = lane && lane[1] >= CLEARS_MIN ? (["lane", lane[0], lane[1]] as const) : hub && hub[1] >= CLEARS_MIN ? (["market", hub[0], hub[1]] as const) : (["load", l.refRate * (l.hot || 1), 0] as const);
  return { from, n, rate, capped: rate > l.ceiling };
}

/**
 * The suggested bid (the director, 2026-11-09, pass 2b): what the load usually clears near, never over the ceiling. Null
 * when there is nothing above Book now worth betting on: the figure at or under book-now, or under break-even. Then the
 * sheet shows Book now and an empty bid field. A suggestion is only ever a default the player presses; nothing places it.
 * (A bid pays the bidder's rate and a booking at book-now takes the load first, so a bid is a bet on nobody booking.)
 */
export function suggestBid(w: World, l: Load, be: number): number | null {
  // Client batch 8a item 61 (the director's G): a default only where the lane has enough clears of its own (the market's
  // or the load's own figure is not a lane's usual clear), and so "Bid on…" is recommended only then.
  if (clearsNearSource(w, l).from !== "lane") return null;
  const s = Math.min(l.ceiling, clearsNear(w, l));
  return s > l.bookNow + 0.005 && s >= be ? s : null;
}

/**
 * The bid range the stepper allows: a little over break-even, up to the ceiling. The engine still takes a bid over the
 * ceiling (it wins only if nobody bids within it), but the board doesn't offer one (market truth, row 15).
 */
/**
 * The highest bid a player can place, to the cent: the ceiling rounded down (client batch 7, QA: "Ceiling 4.06/mi" showed
 * a ceiling of 4.0573 rounded up, and a bid of 4.06 was refused as above it). Shown wherever the ceiling is a bid's top.
 */
export const bidCeiling = (l: Load): number => ceilingCents(l.ceiling);
/** A ceiling a mile to the cent as the sheet shows it, rounded down, so a bid at it is never over it. */
export const ceilingCents = (x: number): number => Math.floor(x * 100 + 1e-6) / 100;
/**
 * Page batch P7, item 3(c): a ceiling a mile in words, the sheet's way everywhere (the log said "paying at most 4.09/mi"
 * beside the sheet's "Ceiling 4.08/mi" for one load: toFixed rounds, the sheet rounds down).
 */
export const ceilingShown = (x: number): string => ceilingCents(x).toFixed(2);
/**
 * A rate as shown beside the ceiling (client batch 8a item 4, QA): never over the shown ceiling. "Book now 4.68/mi" and
 * "Usually clears near 4.68/mi" beside "Ceiling 4.67/mi" read as a contradiction; a figure that would show over it shows
 * the ceiling's.
 */
export const rateShown = (l: Load, rate: number): string => Math.min(Math.round(rate * 100) / 100, bidCeiling(l)).toFixed(2);
/** The over-ceiling test for a typed bid: more than a cent above the shown ceiling is refused, never lowered in silence. */
export const overCeiling = (l: Load, rate: number): boolean => rate > bidCeiling(l) + 0.01 + 1e-9;
/**
 * What a typed bid field holds (client batch 8b item 10): empty, a rate a mile (above 0), or something that isn't one
 * ("abc", −5, 0). A comma counts as the decimal point.
 */
export function typedRate(text: string): { kind: "empty" } | { kind: "rate"; rate: number } | { kind: "bad" } {
  const t = text.trim().replace(",", ".");
  if (t === "") return { kind: "empty" };
  const n = /^\d*\.?\d+$/.test(t) ? Number(t) : NaN;
  return Number.isFinite(n) && n > 0 ? { kind: "rate", rate: n } : { kind: "bad" };
}
/** A typed bid within a cent above the shown ceiling is the shown ceiling (the cent the display rounded away). */
export const clampToCeiling = (l: Load, rate: number): number => (rate > bidCeiling(l) && rate <= bidCeiling(l) + 0.01 + 1e-9 ? bidCeiling(l) : rate);

/**
 * Why the sheet's BID is shut by its field (the player round of 2026-11-24: BID greyed with no reason), or null when the
 * field doesn't shut it. BID places what the box holds, nothing else: the typed text while there is some, else the bid the
 * box shows. It is shut whenever that isn't a rate it would place: "bad" (not a rate), "ceiling" (over it) or "empty"
 * (nothing in the box). QA's players-a pass: after − / + had put a figure in, "abc" said it wasn't a rate while BID stayed
 * live and placed the last figure.
 */
export function bidFieldWhy(l: Load, text: string | null, bid: number | null): "bad" | "ceiling" | "empty" | null {
  const read = text !== null ? typedRate(text) : bid !== null ? ({ kind: "rate", rate: bid } as const) : ({ kind: "empty" } as const);
  if (read.kind === "rate") return overCeiling(l, read.rate) ? "ceiling" : null;
  return read.kind;
}

/** The bid BID would place: the box's rate held to the range and the ceiling's cent, or null when the box shuts BID. */
export function bidOfField(l: Load, text: string | null, bid: number | null, hi: number): number | null {
  if (bidFieldWhy(l, text, bid) !== null) return null;
  if (text === null) return bid;
  const read = typedRate(text);
  return read.kind === "rate" ? Math.round(Math.min(hi, clampToCeiling(l, read.rate)) * 100) / 100 : null;
}

/**
 * Client batch 8a item 61 (the director's G; the stubborn specialist's 2.32 floor above the 2.28 that won): the stepper's
 * floor is break-even itself, to the cent; a bid typed under it is allowed, with the loss said.
 */
export function bidRange(w: World, l: Load, be: number, c?: Company): [number, number] {
  // Standing's first call (QA's 0.25.3 replay; the red team's 0.25.3 pass, finding 1): while the call is open, its holder's
  // bid clears at no more than Book now (engine board.ts manualRoundBids), so the range stops there.
  const held = c !== undefined && l.firstCall?.state === "open" && l.firstCall.companyId === c.id;
  const top = held ? Math.min(bidCeiling(l), Math.floor(l.bookNow * 100 + 1e-6) / 100) : bidCeiling(l);
  // Page batch P30, item 5: never under the least bid the engine takes (bidFloorOf).
  const floor = w && c ? bidFloorOf(w, c, l) : 0;
  return [Math.min(top, Math.max(0.01, floor, Math.ceil(be * 100 - 1e-6) / 100)), top];
}

/**
 * Page batch P30, item 5: the least whole-cent rate a hand bid by `c` on `l` may be, or 0 with no floor: the hand-bid floor
 * (actions.ts handBidFloorBlock, board.handBidFloor: its share of Book now for a person's company) and, on a load a player's
 * brokerage posted, the lane's floor it pays its carrier (brokerage.ts ownLoadBlock: ownCarrierFloor, playerCarrierFloor).
 * Each applies only where the engine's own check refuses a bid of nothing; the figure is the one its words give.
 */
export function bidFloorOf(w: World, c: Company, l: Load): number {
  const at = w.loads.get(l.id) ?? l; // its share of the load's own Book now, whatever `c` clears at (loadFor)
  const hand = handBidFloorBlock(w, c, at, 0) !== null ? centUp(handBidFloorFd(w, c, at)) : 0;
  const lane = l.passedBy !== c.id && ownLoadBlock(w, c, l, 0) !== null ? centUp(ownFloor(w, l)) : 0;
  return Math.max(hand, lane);
}

/** Page batch P30, item 5: the engine's own words for a hand bid at `rate` under a floor (handBidFloorBlock, ownLoadBlock), else null. */
export function bidFloorWhy(w: World, c: Company, l: Load, rate: number): string | null {
  const hand = handBidFloorBlock(w, c, w.loads.get(l.id) ?? l, rate);
  if (hand) return hand;
  if (l.passedBy === c.id) return null; // a block of its own, said where blocks are
  return sentenceOf(ownLoadBlock(w, c, l, rate));
}

/** An engine reason as a sentence: capital first, a full stop last. */
const sentenceOf = (why: string | null): string | null => (why ? `${why.charAt(0).toUpperCase()}${why.slice(1)}${/[.!?]$/.test(why) ? "" : "."}` : null);

/**
 * Page batch P30, item 5: before the tap, the floor a load posted by a player's brokerage pays its carrier, in the engine's
 * own words (brokerage.ts ownLoadBlock at no rate: its own brokerage's, or another player's), else null.
 */
export function laneFloorLine(w: World, c: Company, l: Load): string | null {
  if (l.passedBy === c.id) return null;
  return sentenceOf(ownLoadBlock(w, c, l, 0));
}

/** The next board round's hour, "18:00": when a round's local-first window opens to everyone. */
export function nextRoundHH(w: World): string {
  const hour = (w.t % w.cfg.time.gameMinutesPerDay) / 60;
  const h = w.cfg.time.boardRoundHours.find((x) => x > hour) ?? w.cfg.time.boardRoundHours[0]!;
  return `${String(h).padStart(2, "0")}:00`;
}

/** The load sheet's line for a block: "Not yet: …", except a released load's (QA's 0.25.4 replay) and ownCantTake's, each a sentence of its own. */
export const blockLine = (block: string): string => (block === FIXES.releasedByYou || block === DESK.ownBlocked ? block : LOAD.blocked(block.replace(/\.\s*$/, "")));

/**
 * Page batch P16, item 4: which of the vetting walls blockReason gives a load (fraud.ts vettingBlock on the poster's vet
 * level, fraud.vetting): "standard" (days in business short of standard.minAuthorityDays, and not passed on its loads), "strictDate" (strict, the loads
 * there and only the days short), "strict" (strict, the days or the loads short); null for any other block or none. Mirrors
 * blockReason's own order: a load this company released says that first.
 */
export function vetWall(w: World, c: Company, l: Load): "standard" | "strictDate" | "strict" | null {
  if (l.releasedBy?.includes(c.id)) return null;
  const v = vettingBlock(w, c, l);
  if (!v) return null;
  const k = w.cfg.fraud.vetting;
  if (v.startsWith("authority under") && l.vet === 1) return "standard";
  if (v.startsWith("authority under") && c.delivered >= k.strict.minDelivered) return "strictDate";
  if (v.startsWith("authority under") || v.startsWith("fewer than")) return "strict";
  return null;
}

/**
 * Who set a load's vetting (engine freight.ts finish): its broker; with none, the shipper posting it itself (it vets a hot
 * load; a facility's owner is its shipper).
 */
export const vetPoster = (l: Load): VetPoster => (l.brokerId !== null ? "broker" : "shipper");

/** The chip's words for a load this company can't take (copy-first-ten-minutes.md, S2 "Blocked chips"). */
export function blockReason(w: World, c: Company, truck: Truck, l: Load, reachLine: string | null = null): string | null {
  // QA's 0.25.3 replay: a load this company released comes back to the board, never to it (the red team's finding 1). Said
  // first, so the locals-first line doesn't read as the reason.
  if (l.releasedBy?.includes(c.id)) return FIXES.releasedByYou;
  const v = vettingBlock(w, c, l);
  if (v) {
    const k = w.cfg.fraud.vetting;
    const age = dayOf(w.t, w.cfg) - c.authority.since;
    const who = vetPoster(l);
    if (v.startsWith("authority under") && l.vet === 1) return grammar(WALL.vettingStandard(k.standard.minAuthorityDays, shortDate(c.authority.since + k.standard.minAuthorityDays), who, newCarrier(w.cfg, c)));
    // Strict: only the date is short once the loads are there; else both counts, theirs and yours.
    if (v.startsWith("authority under") && c.delivered >= k.strict.minDelivered) return WALL.vettingStrictDate(k.strict.minAuthorityDays, shortDate(c.authority.since + k.strict.minAuthorityDays), who);
    if (v.startsWith("authority under") || v.startsWith("fewer than")) return grammar(WALL.vettingStrict(k.strict.minAuthorityDays, k.strict.minDelivered, age, c.delivered, who)); // "1 loads" (fail 7)
    return v.charAt(0).toUpperCase() + v.slice(1);
  }
  if (l.hot > 0 && !canMakeHot(c, truck)) return WALL.hot;
  // Client batch X (fail 13): canMake's "reaches … after the pickup" outranks the H or C line: no driver's choice books it.
  if (reachLine) return reachLine;
  // The director's rules H and C (engine standingOrders.ts homeBlock, each behind its switch), in her words.
  if (homeBlock(w, c, truck, l)) {
    const d = w.staff[truck.driverId - 1]!;
    if (!resting(w, truck)) return PENDING.pastDueHome(d.name);
    const back = d.homeUntilDay! * w.cfg.time.gameMinutesPerDay;
    const pickup = Math.max(w.t, l.readyT ?? w.t);
    const when = (t: number) => whenAt(w, t);
    return PENDING.homeUntil(d.name, when(back), when(pickup));
  }
  // Page batch P6, C3: the engine's own reason (contracts.ts mayTakeWhy), so the local-carriers wall is said only for a load
  // held for local carriers. A load tendered to another carrier or held for a brokerage's answer never reaches here (the
  // board skips both); a released load is said above.
  const why = mayTakeWhy(w, c, l);
  // Page batch P30, item 9: the hour the hold lets a visitor's bid clear (localOpensT), and a load whose pickup closes first
  // said so (localClosesFirst).
  if (why === "local") return localClosesFirst(w, l) ? PENDING.wallLocalCloses(whenAt(w, l.latestPickupT!)) : WALL.localFirst(opensWords(w, localOpensT(w, l)));
  if (why === "released") return FIXES.releasedByYou;
  if (why !== null) return PENDING.wallNotOffered;
  return ownCantTake(w, c, w.loads.get(l.id) ?? l) ? DESK.ownBlocked : null;
}

/**
 * The director's rule H, the owner's half: an owner-operator on home time may cut their own days off, warned first (on
 * the page, under labor.homeTimeHolds). The days at home so far, or null when no warning is due.
 */
/**
 * The days off a driver at home still has, as the truck's card counts them (windowsui.ts homeMarketLine: to the day they
 * end, today not counted once driven), or null when no end is set. The player round of 2026-11-24 (10e): the warning said
 * "4 days at home", the days had, where the card said "1 day off left".
 */
export function daysOffLeft(w: World, truck: Truck): number | null {
  const d = truck.driverId ? w.staff[truck.driverId - 1] : undefined;
  const today = Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
  if (!d || d.homeUntilDay === null || d.homeUntilDay === undefined || d.homeUntilDay <= today) return null;
  return Math.max(1, d.homeUntilDay - today - (d.drivenMinToday > 0 ? 1 : 0));
}
export function cutsDaysOff(w: World, truck: Truck): number | null {
  if (!w.cfg.labor.homeTimeHolds || !truck.driverId || !resting(w, truck)) return null;
  const d = w.staff[truck.driverId - 1]!;
  return d.owner ? d.restDays : null;
}

/**
 * leverage.localHoldHandBids (the economy's locals-first look): the load's one wall is the locals-first hold, in its last
 * round, so Book now stays shut but a bid by hand is filed for the opening clearing (engine contracts.ts filesForOpening).
 */
export function bidFiles(w: World, c: Company, truck: Truck, l: Load): boolean {
  // QA's 0.25.3 replay: a load this company released is never its again, so no bid files for it either.
  if (l.releasedBy?.includes(c.id)) return false;
  // Page batch P30, item 9: no bid offered on a load lost before the round it opens at (localClosesFirst).
  return vettingBlock(w, c, l) === null && !(l.hot > 0 && !canMakeHot(c, truck)) && filesForOpening(w, c, l) && !localClosesFirst(w, l);
}

/**
 * Page batch P30, item 9: the game minute a load held for local carriers opens to a visitor: the clearing after the last
 * round of its hold (Load.localUntilRound, as contracts.ts mayTakeWhy and filesForOpening read it), at the minute the engine
 * runs that round (standing.ts roundT). A visitor's bid filed in the hold's last round clears there.
 */
export const localOpensT = (w: World, l: Load): number => roundT(w, l.localUntilRound + 1);

/**
 * Page batch P30, item 9: whether the load's pickup closes before that round, so the round gives it up before it clears
 * (board.ts runBoardRound: windows.ts pickupClosed, read at that round's minute) and no visitor's bid can win it.
 */
export const localClosesFirst = (w: World, l: Load): boolean => l.localUntilRound > 0 && pickupClosed({ ...w, t: localOpensT(w, l) } as World, l);

/** Page batch P30, item 9: when the load opens to a visitor, as the walls say it (localOpensT). */
export const localOpensWords = (w: World, l: Load): string => opensWords(w, localOpensT(w, l));

/** A round's minute as the walls give it: its hour today ("18:00"), else its day and hour. */
const opensWords = (w: World, t: number): string => (dayOf(t, w.cfg) === dayOf(w.t, w.cfg) ? `${String(Math.floor((t % w.cfg.time.gameMinutesPerDay) / 60)).padStart(2, "0")}:00` : whenAt(w, t));

/**
 * What the lessor holds back toward the player's own truck from a load paying `grossFd`, as trips.ts settles it: a share
 * of each leased load (freeEntry.leases.byValue.escrowShareOfPay) until the deposit is whole. It is the player's money,
 * held, so the profit chip says it apart from what lands (the director's row 2).
 */
export function leaseHold(w: World, t: Truck, grossFd: number): number {
  const owed = t.depositDueFd - t.depositFd;
  if (t.lease === "owned" || owed <= 0.005 || grossFd <= 0) return 0;
  return Math.min(owed, grossFd * w.cfg.freeEntry.leases.byValue.escrowShareOfPay);
}

/**
 * R14's one arithmetic: what a load leaves (profit), what of it reaches cash now, and what the lease holds toward the
 * player's truck. The chip, Book now, Bid and What now? all read it.
 */
export interface ChipPair {
  profit: number;
  cash: number;
  held: number;
  /** The owner's draw inside `cash` (it stays with the company), said beside the figure as the pay card says it. */
  draw?: number;
}
/**
 * `profitFd`: what the load leaves at the rate (profitOver). `drawFd`: the owner's draw the company keeps on this load
 * (ownerDrawFd), which lands as cash though break-even counts it as the driver's pay.
 */
export function chipPair(w: World, t: Truck, profitFd: number, grossFd: number, drawFd = 0): ChipPair {
  // dispatcher.limits (the director's ruling 1 of 2026-12-08): one money figure, the profit; no cash figure before delivery.
  if (w.cfg.dispatcher.limits.enabled) return { profit: profitFd, cash: profitFd, held: 0 };
  const held = leaseHold(w, t, grossFd);
  return drawFd ? { profit: profitFd, cash: profitFd - held + drawFd, held, draw: drawFd } : { profit: profitFd, cash: profitFd - held, held };
}

/** What beat a hand bid (client batch 8c item 69); PENDING.lostWhy words each. */
export type LostWhy = "record" | "nearer" | "home" | "local" | "outright";

/**
 * Client batch 8c item 69 (the director, director-qa-0241-2026-11-12.md §2): what beat a hand bid in the round, read off the
 * clearing's own score (engine standingOrders.ts scoreBid: the price against the ceiling, the carrier's reputation, the
 * empty miles to the pickup, the home edge of a carrier based near it). When a higher bid won, the term that gave the
 * winner the most over the player's: its record, its truck nearer the pickup, or its home there. Null when the winner bid
 * the same or lower. A higher bid with none of these behind it is an engine bug (the director): logged, and said as nothing.
 */
export function lostWhy(w: World, load: Load, mine: { truckId: number; rate: number }): LostWhy | null {
  if (load.carrierId === null || load.truckId === null || load.clearedRate <= mine.rate + 1e-9) return null;
  const myTruck = w.trucks[mine.truckId - 1];
  const theirTruck = w.trucks[load.truckId - 1];
  if (!myTruck || !theirTruck) return null;
  const me = w.companies[myTruck.companyId - 1]!;
  const them = w.companies[load.carrierId - 1]!;
  const k = w.cfg.board;
  const dh = (t: Truck) => placeMiles(w, t.place, load.originPlace);
  const terms: [LostWhy, number][] = [
    ["record", k.scoreWeights.reputation * (them.reputation - me.reputation)],
    ["nearer", (k.scoreWeights.deadhead * (dh(myTruck) - dh(theirTruck))) / k.deadheadScaleMi],
    ["home", homeEdge(w, them, load.origin) - homeEdge(w, me, load.origin)],
  ];
  const best = terms.sort((a, b) => b[1] - a[1])[0]!;
  if (best[1] > 1e-9) return best[0];
  console.warn(`[engine] load ${load.id}: a higher bid (${load.clearedRate.toFixed(2)}) beat a hand bid (${mine.rate.toFixed(2)}) with no reason in the score`);
  return null;
}

/**
 * What a load leaves the company at `rate`, over break-even `be` (client batch 8b item 52, the producer's call of
 * 2026-11-12). Break-even prices the lessor's share at break-even revenue only (economics.ts breakEvenPerMile divides the
 * costs by what the lessor leaves), so on a leased truck the lessor still takes its share of every FD over it, as the
 * pay line settles it (rolling.ts payLine). Before, the margin was shown whole, and What now?'s "to cash now" ran about
 * 15% of the profit over the pay. Every profit a screen shows comes through here (the board's and the Loads table's
 * rows, a bid's profit, What now?'s and a lost bid's, the profit chip's sheet), so they agree; chipPair reads it.
 */
export function profitOver(w: World, t: { lease: Truck["lease"] } | undefined, rate: number, be: number, miles: number, load?: Load): number {
  // token.settlementFee: a share of gross like the lessor's (0 off), as break-even counts it (economics.ts). The engine's
  // own arithmetic (standingOrders.ts profitAt), beside its break-even: with dispatcher.limits.rentCredit, the lessor's
  // share counts only above the load's rent credit, so the chip, the card and the dispatcher's floor agree.
  return profitAt(w, t, rate, be, miles, load);
}
/**
 * Page batch P7, item 8: what a bid under break-even loses, the bid button's own figure (profitOver at the rate), so the
 * note under the bid box and the button agree. It was the shortfall a mile times the miles, which leaves out that the
 * lessor's share and the settlement fee fall with the rate (376 beside the button's −278 on a leased truck).
 */
export const bidLossFd = (w: World, t: { lease: Truck["lease"] } | undefined, rate: number, be: number, load: Load): number => Math.max(0, -profitOver(w, t, rate, be, load.miles, load));
/**
 * The board's chip for a load at the rate it cleared, from the break-even it was priced at when booked or bid on
 * (profitOver, the chip's own arithmetic). It differs from the pay card's profit (rolling.ts payProfit) by what
 * break-even sets aside that the settlement doesn't charge the load: the insurance's share per loaded mile, expected
 * repairs on an owned truck, and the empty run expected after delivery (its fuel, the driver's pay and upkeep), all at
 * that day's fuel price and empty miles.
 * `repairs`: break-even counted repairs (an owned truck).
 */
export function boardEstimate(w: World, t: Truck, load: Load, be: number): { fd: number; repairs: boolean } {
  return { fd: profitOver(w, t, load.clearedRate, be, load.miles, load), repairs: t.lease === "owned" };
}
/** A chip figure: whole FD up to 9,999, then thousands to one place ("12.4k"); no sign. */
export function chipFd(x: number): string {
  const a = Math.abs(x);
  return a < 9_999.5 ? grouped(Math.round(a)) : `${(Math.round(a / 100) / 10).toFixed(1)}k`;
}
/** The cash segment's figure: its sign kept ("−103", "504"). */
export const chipCash = (x: number): string => `${x < -0.5 ? "−" : ""}${chipFd(x)}`;

/**
 * The dock warning at booking (the trucker booked Friday night and sat all weekend): when this truck would reach the
 * pickup and the receiver, at the nominal pace with a rest when the day's hours run out, and how long each closed dock
 * would hold it (docks.ts dockHoursAt and nextOpen, which draw nothing). An appointment dock sets its own slot, so it
 * has none.
 */
export function dockWaits(w: World, t: Truck, l: Load, dhMi: number, planDeliverT?: number): { pickup: { openT: number; waitMin: number } | null; delivery: { openT: number; waitMin: number; arriveT: number } | null } {
  const k = w.cfg.hos;
  const rest = (k.restHours > 0 ? k.restHours : 24 - k.drivingHoursPerDay) * 60;
  const drive = (mi: number, leftMin: number) => {
    const min = (mi / k.avgMph) * 60;
    return min <= leftMin ? min : min + Math.ceil((min - leftMin) / (k.drivingHoursPerDay * 60)) * rest;
  };
  const at = (end: "pickup" | "delivery", arrive: number) => {
    const h = dockHoursAt(w, l, end);
    if (!h) return null;
    const open = nextOpen(w, arrive, h);
    return open - arrive >= 30 ? { openT: open, waitMin: open - arrive } : null;
  };
  // The day's hours left, read without opening a new duty day (trips.ts drivingMinutesLeft writes to the truck).
  const reset = dutyResetAt(w, t);
  const left = reset === null || w.t >= reset ? k.drivingHoursPerDay * 60 : Math.max(0, k.drivingHoursPerDay * 60 - t.shiftDrivenMin);
  // Batch M1 (the player's pass: "Ready Mon Jan 22" over "Dock opens Thu Jan 18"): a windowed load is loaded once it's
  // ready, the truck waiting for it there (trips.ts startLoading), so the dock is read at the later of the two.
  const toPickup = Math.max(w.t + drive(dhMi, left), l.readyT ?? -Infinity);
  const pickup = at("pickup", toPickup);
  const rolling = (pickup ? pickup.openT : toPickup) + ((w.cfg.dwell.loadMinutes[0] + w.cfg.dwell.loadMinutes[1]) / 2);
  // Page batch P7, item 7: with the truck's own plan (windowsui.ts truckPlan, the sheet's truck line), its arrival at the
  // receiver, so the two lines give one arrival (the nominal pace here ran 10 h ahead of the plan's legal hours and rest).
  const arriveT = planDeliverT ?? rolling + drive(l.miles, k.drivingHoursPerDay * 60);
  const delivery = at("delivery", arriveT);
  return { pickup, delivery: delivery ? { ...delivery, arriveT } : null };
}

/** A leased truck whose deposit is whole: nothing more is held, so the chip says all of the profit lands. */
export const depositWhole = (t: Truck): boolean => t.lease !== "owned" && t.depositDueFd > 0.005 && t.depositDueFd - t.depositFd <= 0.005;

/**
 * Where a truck's empty miles to a pickup start, as the board reads them: for a truck on a job with windows on, where it
 * will be free (engine actions.ts book_load); else where it stands. The break-even sheet reads the same (page batch P3, H6).
 */
export function pickupFromPlace(w: World, truck: Truck): number {
  const free = windowsOn(w) && truck.status !== "idle" ? freeOf(w, truck) : null;
  return free ? free.place : truck.place;
}

/**
 * A load as `c` can take it. On one its own brokerage posted whose shipper has raised its pay (brokerage.tenderWalk), the
 * carrier clears at no more than the ceiling the load was tendered at (engine brokerage.ts clearsAt, ownMost), so a copy
 * with Book now, the ceiling and the shipper's pay as they are for it. Any other load is the world's own.
 */
export function loadFor(w: World, c: Company | null | undefined, l: Load): Load {
  if (!c || l.brokerId === null || l.brokerId === c.id || !(ownMost(l) < l.ceiling - 1e-9) || !samePerson(w, l.brokerId, c.id)) return l;
  return { ...l, shipperRate: tenderedRate(l), ceiling: ownMost(l), bookNow: clearsAt(w, l, c.id, l.bookNow) };
}

/**
 * What a bid over the ceiling is told: the shipper's most, or on the owner's own brokerage's raised load (loadFor) the most
 * that load pays its carrier, as the engine's refusal says it (actions.ts place_bid), or the lane's floor where that most is under it.
 */
export function overCeilingWords(w: World, c: Company, l: Load): string {
  const x = w.loads.get(l.id) ?? l;
  const mine = loadFor(w, c, x);
  if (ownCantTake(w, c, x)) return laneFloorLine(w, c, x)!;
  return mine === x ? ANSWER.ceiling(bidCeiling(l).toFixed(2)) : DESK.ownAtMost(bidCeiling(mine).toFixed(2));
}

/**
 * Whether the owner's carrier can take its own brokerage's raised load at no rate: the most it clears at (ownMost) is under
 * the lane's floor its brokerage has to pay it (ownLoadBlock). `l` as the world has it.
 */
export const ownCantTake = (w: World, c: Company, l: Load): boolean => loadFor(w, c, l) !== l && l.passedBy !== c.id && ownLoadBlock(w, c, l, l.ceiling) !== null;

/** Every open load this truck could haul within the filter, with its numbers. */
export function boardRows(w: World, c: Company, truck: Truck, f: BoardFilter): BoardRow[] {
  const prof = dispatchProfile(w, c, operatingTrucks(w, c.id));
  const q = f.query.trim().toLowerCase();
  const rows: BoardRow[] = [];
  // Client batch W: a truck on a job books its next load from where it will be free (engine actions.ts book_load); once
  // per truck, canMake's first half.
  const free = windowsOn(w) ? freeOf(w, truck) : null;
  const from = pickupFromPlace(w, truck);
  const no = truckNumber(w, truck);
  const missOf = bidMissFor(w, c, truck);
  const bar = truck.nextLoadId !== undefined ? bookBar(w, truck, no)?.line ?? null : null;
  for (const x of w.loads.values()) {
    if (f.id !== undefined && x.id !== f.id) continue;
    const l = loadFor(w, c, x);
    if (l.status !== "open" || l.equipment !== truck.trailer || l.brokerId === c.id) continue;
    if (l.tenderedTo !== 0 && l.tenderedTo !== c.id) continue; // someone else's contract tender
    if (l.hold) continue; // page batch P6, C3: held for a brokerage's answer, not on the board yet
    // Page batch P2, G7: the empty miles to the pickup as the company prices them (world.ts emptyMiles: the road's for a
    // human company with board.roadMilesHuman on, else the quick estimate), so the row, its break-even and the filter agree
    // with the engine's.
    const dh = emptyMiles(w, c, from, l.originPlace);
    if (dh > f.maxDh) continue;
    if (!destMatch(w, l, f.dest)) continue;
    if (f.minRpm && l.bookNow < f.minRpm - 1e-9) continue;
    if (f.maxMiles && l.miles > f.maxMiles) continue;
    if (f.poster && posterOf(l) !== f.poster) continue;
    if (q) {
      const op = w.net.places[l.originPlace]!;
      const dp = w.net.places[l.destPlace]!;
      if (![COMMODITIES[l.commodity]!.name, ...searchNames(w.net, l.originPlace), op.state, ...searchNames(w.net, l.destPlace), dp.state].some((s) => s.toLowerCase().includes(q))) continue;
    }
    const tolls = placeToll(w, from, l.originPlace);
    const be = trueBreakEven(w, truck, l, dh, tolls, prof.foresightDays, prof.reloadWeight);
    const reach = reachFor(w, truck, l, free);
    const bid = suggestBid(w, l, be);
    const suggest = bid !== null && missOf(l) ? null : bid;
    rows.push({
      l,
      dh,
      be,
      reloadMi: expectedReloadDeadheadMi(w, l.dest, l.equipment, prof.foresightDays),
      tolls: tolls + l.routeTollFd,
      total: l.bookNow * l.miles,
      profitBook: profitOver(w, truck, l.bookNow, be, l.miles, l),
      heldBook: leaseHold(w, truck, l.bookNow * l.miles),
      clears: clearsNear(w, l),
      suggest,
      profitSuggest: suggest === null ? null : profitOver(w, truck, suggest, be, l.miles, l),
      heat: marketHeat(w, l.dest, l.equipment),
      draw: ownerDrawFd(w, truck, l.miles + dh),
      // Client batch W: a load this truck can't make is closed with canMake's reason as its chip (R22).
      // Client batch X (fail 3): a truck that already holds its next load can take none: every chip says why.
      block: bar ?? blockReason(w, c, truck, l, reach ? reachChip(w, l, reach, no) : null),
      files: bidFiles(w, c, truck, l) && (!reach || reach.ok),
      reach,
    });
  }
  return rows;
}

/**
 * The cards' order: blocked loads always last; on the first visit, loads that pay at book-now first; then the chosen
 * sort ("clears" is Bid again's: profit at the usual clearing rate).
 */
export function sortRows(rows: BoardRow[], sort: BoardSort, firstVisit: boolean): BoardRow[] {
  const key = (r: BoardRow): number =>
    sort === "nearest" ? r.dh : sort === "pay" ? -r.total : sort === "hot" ? -r.heat : sort === "pickup" ? (r.l.latestPickupT ?? r.l.appointmentT) : -(r.clears - r.be) * r.l.miles;
  return [...rows].sort((a, b) => {
    if (!!a.block !== !!b.block) return a.block ? 1 : -1;
    if (firstVisit && a.profitBook >= 0 !== b.profitBook >= 0) return a.profitBook >= 0 ? -1 : 1;
    return key(a) - key(b) || (sort === "hot" ? b.profitBook - a.profitBook : 0) || a.l.id - b.l.id;
  });
}

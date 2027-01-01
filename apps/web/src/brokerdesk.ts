import { brokerBooks, centUp, comesFreeAt, companyAccount, crewed, dayOf, fallOffFdNow, feeCeased, openWindow, ownFloor, ownMost, placeMiles, postedBondFd, postFloor, samePerson, tenderedRate, vettingBlock, type Company, type Load, type VettingTier, type World } from "@lanes/engine";
import type { Equipment } from "@lanes/config";
import { afterHour, fallOffPaid, keepNote } from "./books.js";
import { ceilingShown, clearsNearSource, loadFor, ownCantTake } from "./board.js";
import { DESK } from "./copy-broker.js";
import { LEAST_FOR_RAISE, ownPayAfter, tenderReach, tenderWalk, walkFrom, type TenderWalk, type WalkPay } from "./brokerrules.js";

/**
 * The broker's desk (ui/panels/Brokerage.tsx Book): what a player's brokerage has covered and lost, read from the world
 * once an hour. Every world on the page is rebuilt by replaying its log, and this hook runs in that replay as in play
 * (books.ts afterHour), so a reload and another device read the same desk. It only reads: nothing here is written to the
 * world.
 *
 * A load counts as covered the hour a carrier is first seen on it, at the spread the engine booked it at: what the
 * shipper pays less the carrier's pay and the board's fee on the shipper's pay. A load seen open and then gone from the
 * board was lost, at the engine's fall-off charge (board.ts giveUp); one seen covered and gone before it was ever loaded
 * was lost after its carrier failed to show.
 */

export interface DeskResult {
  loadId: number;
  /** The game minute it was seen covered or lost. */
  t: number;
  kind: "covered" | "lost";
  /** The spread booked (covered), or the fall-off charge as a negative (lost). */
  fd: number;
  originPlace: number;
  destPlace: number;
  carrierId: number | null;
  /**
   * A covered load its carrier gave up: released before its pickup (covered again, its own result follows), or never picked
   * up (its "lost" result follows). Its spread counts in no sum.
   */
  undone?: true;
}

interface Seen {
  status: Load["status"];
  carrierId: number | null;
  fallOffFd: number;
  originPlace: number;
  destPlace: number;
}

interface Memo {
  seen: Map<number, Seen>;
  results: DeskResult[];
  /** Each carrier that has hauled for this brokerage: loads covered, and the last time. */
  haulers: Map<number, { n: number; lastT: number }>;
}

const MEMO = new WeakMap<World, Map<number, Memo>>();
keepNote("brokerdesk", MEMO);
/** The results kept: the last 30 game days, at most this many. */
const KEEP = 200;

function memoOf(w: World, id: number): Memo {
  let byCo = MEMO.get(w);
  if (!byCo) MEMO.set(w, (byCo = new Map()));
  let m = byCo.get(id);
  if (!m) byCo.set(id, (m = { seen: new Map(), results: [], haulers: new Map() }));
  return m;
}

/**
 * What the shipper pays the brokerage a mile on a load, as the engine bills it (trips.ts collectUpstream): on one the
 * owner's own carrier hauls, what it was tendered at, before any raise of brokerage.tenderWalk.
 */
export function shipperPays(w: World, l: Load): number {
  const hauler = l.doubleBroker?.companyId ?? l.carrierId;
  return l.brokerId !== null && hauler && samePerson(w, l.brokerId, hauler) ? tenderedRate(l) : l.shipperRate;
}

/** What a covered load leaves the broker: the shipper's pay, less the carrier's and the board's fee (trips.ts collectUpstream). */
export function spreadOf(w: World, l: Load): { shipFd: number; carrierFd: number; feeFd: number; fd: number } {
  const shipFd = shipperPays(w, l) * l.miles;
  const carrierFd = (l.doubleBroker ? l.doubleBroker.upstreamRate : l.clearedRate) * l.miles;
  const feeFd = w.cfg.board.posterFeePct * shipFd;
  return { shipFd, carrierFd, feeFd, fd: shipFd - carrierFd - feeFd };
}

/**
 * The fall-off charge if this load is lost, as things stand now: the engine's own figure (tenderCover.ts fallOffFdNow,
 * what board.ts giveUp charges), an open load as lost at its pickup's close, a covered one as its carrier not showing up.
 */
export const fallOffOf = (w: World, l: Load): number => fallOffFdNow(w, l);

/** The load's last covered result no longer stands: its carrier released it or never picked it up. */
function undo(m: Memo, loadId: number): void {
  const r = [...m.results].reverse().find((x) => x.loadId === loadId && x.kind === "covered");
  if (r) r.undone = true;
}

function readDesk(w: World, c: Company): void {
  const m = memoOf(w, c.id);
  const now = new Set<number>();
  for (const l of w.loads.values()) {
    if (l.brokerId !== c.id) continue;
    now.add(l.id);
    const prev = m.seen.get(l.id);
    const covered = l.status !== "open";
    // Released by the carrier that had it: back on the board, or with another carrier within the hour. That carrier's spread
    // is never earned, and the load counts once, for the carrier that hauls it.
    const released = prev !== undefined && prev.status !== "open" && !l.doubleBroker && (!covered || l.carrierId !== prev.carrierId);
    if (released) {
      undo(m, l.id);
      const h = prev.carrierId !== null ? m.haulers.get(prev.carrierId) : undefined;
      if (h && h.n > 1) m.haulers.set(prev.carrierId!, { n: h.n - 1, lastT: h.lastT });
      else if (h) m.haulers.delete(prev.carrierId!);
    }
    if (covered && (!prev || prev.status === "open" || released)) {
      m.results.push({ loadId: l.id, t: w.t, kind: "covered", fd: spreadOf(w, l).fd, originPlace: l.originPlace, destPlace: l.destPlace, carrierId: l.carrierId });
      if (l.carrierId) {
        const h = m.haulers.get(l.carrierId) ?? { n: 0, lastT: 0 };
        m.haulers.set(l.carrierId, { n: h.n + 1, lastT: w.t });
      }
    }
    m.seen.set(l.id, { status: l.status, carrierId: l.carrierId, fallOffFd: fallOffOf(w, l), originPlace: l.originPlace, destPlace: l.destPlace });
  }
  for (const [id, s] of m.seen) {
    if (now.has(id)) continue;
    m.seen.delete(id);
    // Still in the world under another poster: declined, not a result.
    if (w.loads.has(id)) continue;
    // Gone while open, or while its carrier was still to load it: lost, with the fall-off charge.
    if (s.status === "open" || s.status === "assigned") {
      if (s.status === "assigned") undo(m, id);
      // What the ledger took for it (books.ts fallOffPaid); the figure read an hour before where the books don't run.
      m.results.push({ loadId: id, t: w.t, kind: "lost", fd: -(fallOffPaid(w, id) ?? s.fallOffFd), originPlace: s.originPlace, destPlace: s.destPlace, carrierId: null });
    }
  }
  const keep = w.t - 30 * w.cfg.time.gameMinutesPerDay;
  if (m.results.length && (m.results[0]!.t < keep || m.results.length > KEEP)) m.results = m.results.filter((r) => r.t >= keep).slice(-KEEP);
}

afterHour((w) => {
  for (const c of w.companies) if (c.human && c.role === "broker" && c.retiredDay === undefined) readDesk(w, c);
});

/** The desk's results, newest last (an empty list before the hook has seen the brokerage). */
export const deskResults = (w: World, c: Company): readonly DeskResult[] => MEMO.get(w)?.get(c.id)?.results ?? [];

/** The carriers that have hauled for the brokerage, most loads first, then the latest. */
export function deskHaulers(w: World, c: Company): { id: number; n: number; lastT: number }[] {
  const m = MEMO.get(w)?.get(c.id);
  const out = new Map<number, { n: number; lastT: number }>(m?.haulers ?? []);
  // Loads moving now count even before the hook has seen them (a brokerage the page met mid-flight).
  for (const l of w.loads.values()) if (l.brokerId === c.id && l.carrierId && l.status !== "open" && !out.has(l.carrierId)) out.set(l.carrierId, { n: 1, lastT: w.t });
  return [...out].map(([id, x]) => ({ id, ...x })).sort((a, b) => b.n - a.n || b.lastT - a.lastT);
}

/** Today's results: the spreads covered today less the fall-off charges, and how many of each. */
export function deskToday(w: World, c: Company, days = 1): { fd: number; covered: number; lost: number } {
  const from = (dayOf(w.t, w.cfg) - days + 1) * w.cfg.time.gameMinutesPerDay;
  let fd = 0;
  let covered = 0;
  let lost = 0;
  for (const r of deskResults(w, c)) {
    if (r.t < from) continue;
    fd += r.undone ? 0 : r.fd;
    if (r.kind === "covered" && !r.undone) covered++;
    if (r.kind === "lost") lost++;
  }
  return { fd, covered, lost };
}

/**
 * The money on the desk: what the brokerage owes carriers (receivables.ts brokerBooks: loads moving at their pay and
 * invoices delivered and unpaid), what shippers owe it (its invoices, and the shipper's pay on loads still moving), and the
 * bond's room: what the bond still covers past what is owed and posted (apCapBlock's test).
 */
export function deskMoney(w: World, c: Company): { cashFd: number; toCarriersFd: number; fromShippersFd: number; bondFd: number; postedFd: number; roomFd: number } {
  const book = brokerBooks(w).get(c.id);
  const ap = book?.apFd ?? 0;
  const posted = book?.postedFd ?? 0;
  let fromShippers = 0;
  for (const r of w.receivables) if (r.payeeId === c.id && r.holder === c.id && r.amountFd > 0.005) fromShippers += r.amountFd;
  for (const l of w.loads.values()) if (l.brokerId === c.id && (l.status === "assigned" || l.status === "inTransit")) fromShippers += shipperPays(w, l) * l.miles;
  const bond = postedBondFd(c);
  return { cashFd: w.ledger.balance(companyAccount(c.id)), toCarriersFd: ap, fromShippersFd: fromShippers, bondFd: bond, postedFd: posted, roomFd: bond - ap - posted };
}

/** How near the pickup the free trucks are counted with brokerage.tenderReach off: about a short morning's run. */
export const NEAR_MI = 150;

/**
 * Trucks free now near a load's pickup: idle, crewed, of the load's trailer, within NEAR_MI by the map's quick miles
 * (world.ts placeMiles). A count only, every company's: nothing of any company's prices or books.
 */
export function freeNear(w: World, l: Load): number {
  let n = 0;
  for (const t of w.trucks) {
    if (t.status !== "idle" || t.trailer !== l.equipment || !crewed(t)) continue;
    if (placeMiles(w, t.place, l.originPlace) <= NEAR_MI) n++;
  }
  return n;
}

/** The trucks near a load's pickup: free there now, and due there, with how many of the due have a load to deliver first. */
export interface NearTrucks {
  free: number;
  due: number;
  hauling: number;
}
interface Spot {
  place: number;
  trucks: { of: Company; free: boolean; hauling: boolean }[];
}
/** The trucks by trailer and place, and the counts asked for, for the game minute: every ticket on every draw asks. */
const nearTrucks = new WeakMap<World, { t: number; spots: Map<Equipment, Map<number, Spot>> | null; counts: Map<string, NearTrucks> }>();

/** One pass over the trucks: each crewed one of a carrier in business, at the place it stands or comes free (tenderCover.ts near's own filter). */
function spotsOf(w: World): Map<Equipment, Map<number, Spot>> {
  const by = new Map<Equipment, Map<number, Spot>>();
  for (const t of w.trucks) {
    if (t.status === "parked" || t.status === "listed" || t.status === "retired" || !crewed(t)) continue;
    const of = w.companies[t.companyId - 1];
    if (!of || of.role !== "carrier" || of.authority.status !== "active" || of.liquidatingSince !== null) continue;
    const place = comesFreeAt(w, t);
    let places = by.get(t.trailer);
    if (!places) by.set(t.trailer, (places = new Map()));
    let spot = places.get(place);
    if (!spot) places.set(place, (spot = { place, trucks: [] }));
    const hauling = t.loadId !== null || t.nextLoadId !== undefined;
    spot.trucks.push({ of, free: t.status === "idle" && !hauling, hauling });
  }
  return by;
}

/**
 * The trucks near a load's pickup. With brokerage.tenderReach on, those the shippers' rule counts (engine tenderCover.ts
 * trucksInReach): the load's trailer, a crew, a carrier in business that `vet` accepts (the load's own vetting, which the
 * desk's set as the load came), within the rule's miles where it stands or comes free. With it off, the free ones alone
 * (freeNear). A count of every company's trucks: nothing of any company's prices or books.
 *
 * The count is the page's own, from the engine's plain reads. Never the engine's trucksInReach or mayTender: they keep
 * what they read for the game minute, so a screen that asked first would fix what the board's round then reads, and two
 * pages of one shared world would part (test/desk-near.test.ts).
 */
export function trucksNear(w: World, l: Load, vet: VettingTier = l.vet): NearTrucks {
  let memo = nearTrucks.get(w);
  if (!memo || memo.t !== w.t) nearTrucks.set(w, (memo = { t: w.t, spots: null, counts: new Map() }));
  const key = `${l.originPlace}:${l.equipment}:${vet}`;
  const known = memo.counts.get(key);
  if (known) return known;
  const out: NearTrucks = { free: 0, due: 0, hauling: 0 };
  const reach = tenderReach(w.cfg);
  if (!reach) out.free = freeNear(w, l);
  else {
    memo.spots ??= spotsOf(w);
    for (const { place, trucks } of memo.spots.get(l.equipment)?.values() ?? []) {
      if (placeMiles(w, place, l.originPlace) > reach.miles) continue;
      for (const t of trucks) {
        if (vettingBlock(w, t.of, { vet } as Load) !== null) continue;
        if (t.free) out.free++;
        else out.due++;
        if (t.hauling) out.hauling++;
      }
    }
  }
  memo.counts.set(key, out);
  return out;
}

/**
 * The margin a new brokerage's sheet starts on. Of 3 to 30% on the standing order alone (six worlds, the first twelve weeks),
 * 15% kept the most: under 8% the board's fee and the lost loads take it all, over 20% too few loads come. A tender is never
 * posted above the margin it was drawn at (brokerage.ts postHeld), so it is also the top of the desk's slider.
 */
export const START_MARGIN = 0.15;

/**
 * A load on the desk as a ticket: the shipper's pay, the rate loads like it clear near (the board's own figure, not held to
 * this load's posting as a carrier's board holds it: a broker has to see when trucks ask more than it pays), the posting now (the ceiling, which is the most it can clear at: board.refuseOverCeiling) and
 * the spread at that posting.
 */
export function ticketOf(w: World, l: Load, marginPct?: number): { shipFd: number; shipPerMi: number; askPerMi: number; postPerMi: number; feeFd: number; fd: number } {
  const shipFd = l.shipperRate * l.miles;
  const postPerMi = marginPct !== undefined ? l.shipperRate * (1 - marginPct) : l.ceiling;
  const feeFd = w.cfg.board.posterFeePct * shipFd;
  return { shipFd, shipPerMi: l.shipperRate, askPerMi: clearsNearSource(w, l).rate, postPerMi, feeFd, fd: shipFd - postPerMi * l.miles - feeFd };
}

// --- How a load's pay moves as its pickup nears (brokerage.tenderWalk) ---------------------------

/**
 * The rule for this load, or null where it stays as posted: with the rule off, and for a load a carrier passed to its
 * brokerage, one a carrier re-posted and any that no shipper tendered to a person's brokerage (windows.ts walkTender), and
 * while the brokerage is being wound up or stopped for a fee unpaid.
 */
export function walkOf(w: World, l: Load): TenderWalk | null {
  if (l.shipperId !== null || l.brokerId === null || l.passedBy !== undefined || l.doubleBroker) return null;
  const b = w.companies[l.brokerId - 1];
  return b?.human && b.role === "broker" && b.liquidatingSince === null && !feeCeased(w, b) ? tenderWalk(w.cfg) : null;
}

/**
 * The rounds of the walk a load has ahead of it: the board's rounds before its pickup closes, of the last ones it walks in,
 * less those behind it. A held tender's pickup window opens as it's posted (brokerage.ts endHold), so it's read here on a
 * copy, as for a post now.
 */
export function walkRounds(w: World, l: Load, k: TenderWalk): number {
  let at = l;
  if (l.hold?.lead !== undefined) openWindow(w, (at = { ...l }), l.hold.lead);
  const close = at.latestPickupT;
  if (close === undefined) return 0;
  const day = w.cfg.time.gameMinutesPerDay;
  const hours = w.cfg.time.boardRoundHours;
  const from = close - (k.rounds * day) / hours.length;
  let n = 0;
  for (let d = Math.floor(Math.max(w.t, from) / day); d * day < close; d++) for (const h of hours) if (d * day + h * 60 > w.t && d * day + h * 60 >= from && d * day + h * 60 < close) n++;
  return Math.min(n, k.rounds - (l.urgentSteps ?? 0));
}

/** Where an open load's pay goes from here if nobody takes it: the figures at its last round before the pickup closes. */
export interface DeskWalk extends WalkPay {
  /** The shipper raises its pay in at least one of the rounds ahead. */
  raises: boolean;
  /** Book now goes up in the rounds ahead. */
  climbs: boolean;
}

/** An open load's walk from its posting now, or for a held tender from a post at `marginPct`. Null where nothing moves: no walk, or no round of it ahead. */
export function deskWalk(w: World, l: Load, marginPct?: number): DeskWalk | null {
  const k = walkOf(w, l);
  if (!k) return null;
  const n = walkRounds(w, l, k);
  if (n <= 0) return null;
  const ceiling = marginPct !== undefined ? l.shipperRate * (1 - marginPct) : l.ceiling;
  const now: WalkPay = { ship: l.shipperRate, ceiling, bookNow: Math.min(l.bookNow, ceiling) };
  const end = walkFrom(k, now, l.spotShipperRate, l.bookNowOpen ?? now.bookNow, l.urgentSteps ?? 0, n).at(-1)!;
  return { ...end, raises: end.ship > now.ship + 1e-9, climbs: end.bookNow > now.bookNow + 0.005 };
}

/** The most a margin may take from a tender (brokerage.ts postHeld). */
const MOST_MARGIN = 0.9;

/** A held tender against the shipper's test for a raise (brokerage.tenderWalk.minPassOn). */
export interface RaiseLine {
  /** The least the brokerage has to pay trucks a mile for the raise, up to the cent. */
  perMi: number;
  /** The widest whole-percent margin that gets it, as a share; null where even no margin does. */
  widest: number | null;
  /** The margin given gets it. */
  passes: boolean;
}

/**
 * The line a held tender's post has to reach for the shipper to raise its pay. `null` where there is no line to show: the
 * load doesn't walk, the rule has no test, or it never raises the shipper's pay. "never": the test aside, the shipper raises nothing on this load (it pays as
 * much as its limit lets it, tenderWalk.overOwn, or no round is ahead). The test is judged each round on what the
 * shipper's own load would pay by then, so the line is the one at the first round the limit leaves room for a raise.
 */
export function raiseLine(w: World, l: Load, marginPct: number): RaiseLine | "never" | null {
  const k = walkOf(w, l);
  if (!k || !k.raises || !(k.minPassOn > 0)) return null;
  const n = walkRounds(w, l, k);
  let step = 1;
  while (step <= n && k.overOwn !== null && !(k.overOwn * ownPayAfter(k, l.spotShipperRate, step) > l.shipperRate)) step++;
  if (step > n) return "never";
  const line = k.minPassOn * ownPayAfter(k, l.spotShipperRate, step - 1);
  const at = (m: number) => l.shipperRate * (1 - m) >= line * (1 - 1e-9);
  let widest: number | null = null;
  for (let p = Math.round(MOST_MARGIN * 100); widest === null && p >= 0; p--) if (at(p / 100)) widest = p / 100;
  return { perMi: centUp(line), widest, passes: at(marginPct) };
}

/**
 * The margin the desk offers to post a held tender at: the standing order's, no wider than the one the tender was drawn at.
 * Where the shipper raises its pay only for a brokerage that pays trucks enough (raiseLine), it's the widest that gets the
 * raise, if that leaves LEAST_FOR_RAISE or more.
 */
export function deskMargin(w: World, b: Company, l: Load): number {
  const o = b.orders.find((x) => x.kind === "broker");
  const most = Math.min(MOST_MARGIN, l.hold?.marginPct ?? MOST_MARGIN);
  const margin = Math.min(most, o && o.kind === "broker" ? o.marginPct : w.cfg.brokerage.defaultMarginPct);
  const line = raiseLine(w, l, margin);
  if (line === null || line === "never" || line.passes || line.widest === null || line.widest < LEAST_FOR_RAISE) return margin;
  return line.widest;
}

/** The shipper has raised its pay on this load since it was tendered (Load.tenderedAt). */
export const raisedOn = (l: Load): boolean => l.shipperRate > tenderedRate(l) + 1e-9;

/** On the load's sheet, for the owner's carrier: its own brokerage's load, raised, pays it no more than ownMost, and why it can't take it where that is under the lane's floor. Else null. */
export function ownRaiseLine(w: World, c: Company, l: Load): string | null {
  const x = w.loads.get(l.id) ?? l; // the board's rows hold it as `c` can take it (board.ts loadFor)
  if (x.status !== "open" || loadFor(w, c, x) === x) return null;
  const most = ceilingShown(ownMost(x));
  return ownCantTake(w, c, x) ? DESK.ownCant(most, centUp(ownFloor(w, x)).toFixed(2)) : DESK.ownRaised(w.companies[x.brokerId! - 1]!.name, most);
}

/** A tender on the desk against the lane's floor (deskFloor). */
export interface DeskFloor {
  /** The lane's floor a mile, to the cent. */
  floor: number;
  /** The post at this margin pays under it. */
  under: boolean;
  /** Even the shipper's whole rate is under it, so no margin clears it. */
  whole: boolean;
  /** Where only the margin is too wide: the widest whole percent that clears it, as a share; else null. */
  clears: number | null;
  /** The engine refuses a post by hand under it (brokerage.refusePostUnderFloor). */
  refused: boolean;
}

/**
 * The lane's floor on a tender the brokerage is offered or holds, for a post at `marginPct` (the engine's own reader,
 * brokerage.ts postFloor): the least another player's carrier may be paid on it. Null with brokerage.playerCarrierFloor off.
 */
export function deskFloor(w: World, b: Company, l: Load, marginPct: number): DeskFloor | null {
  const at = (m: number) => postFloor(w, b, l, l.shipperRate * (1 - m));
  const now = at(marginPct);
  if (!now) return null;
  const whole = at(0)!.under;
  let clears: number | null = null;
  if (now.under && !whole) for (let p = Math.floor(marginPct * 100 + 1e-9); clears === null && p >= 0; p--) if (!at(p / 100)!.under) clears = p / 100;
  return { floor: now.floor, under: now.under, whole, clears, refused: w.cfg.brokerage.refusePostUnderFloor === true };
}

/**
 * Whether the standing order would decline this tender at the end of its hold, its shipper's whole rate being under the
 * lane's floor as it stands (brokerage.ts holdsAtEnd, brokerage.refusePostUnderFloor). A load the carrier passed posts.
 */
export function orderDeclines(w: World, b: Company, l: Load): boolean {
  if (l.hold?.declinable !== true || !b.orders.some((o) => o.kind === "broker")) return false;
  const f = deskFloor(w, b, l, 0);
  return f !== null && f.refused && f.whole;
}

/**
 * Whether vetting at `vet` turns away every carrier trading now (the engine's vettingBlock, each carrier asked as the load
 * would ask it): in a world that has just opened, every authority is new, so a vetted load has no carrier that may take it.
 * False at Open, or while one carrier may.
 */
export function vetShutsAll(w: World, vet: number): boolean {
  if (vet <= 0) return false;
  const probe = { vet } as Load;
  let any = false;
  for (const c of w.companies) {
    if (c.role !== "carrier" || c.retiredDay !== undefined || c.liquidatingSince !== null || c.authority.status !== "active") continue;
    any = true;
    if (vettingBlock(w, c, probe) === null) return false;
  }
  return any;
}

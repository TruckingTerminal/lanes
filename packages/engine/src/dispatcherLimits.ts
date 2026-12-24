import type { Action, BackhaulMark, Company, Load, StandingOrder, Truck } from "./types.js";
import type { NotDispatchers } from "./standingOrders.js";
import type { World } from "./world.js";
import { tapRule } from "./ruleTap.js";

/**
 * The dispatcher's limits (config dispatcher.limits; the dispatcher's ruleset, the director's Q1). With the switch on, the
 * standing orders of every human company work inside the owner's limits; the AI companies' are untouched, and a world
 * with no human company steps exactly as with the switch off. "The dispatcher" is every path by which standing orders
 * bid at, book or take a load, or move a truck: sealed bids (standingOrders.ts bidsFromStandingOrders), book-now and
 * contract tenders (board.ts autoBook, contracts.ts autoTenders), the reposition order and the stuck run (board.ts
 * maybeReposition), and the plan ahead (windows.ts dispatchPlan). The owner's own bookings and hand bids pass through
 * none of these limits.
 *
 * 1. Floor: the dispatcher prices on the load card's break-even (standingOrders.ts trueBreakEven, the page's figure, no
 *    noise) plus the floor order's margin, which desperation relaxes toward break-even and never below it, except by 2.
 * 2. Cheap way out: with the floor order's cheapOut, a desperate truck may go under break-even by at most cheapOutShare,
 *    on the old terms (bookNow.desperation: idle time, the destination's ratio betterBy where it sits).
 * 3. Home region, on towns (region.ts): only to end with the delivery town within the region's radius of the home town (the
 *    home hub's own place), or nearer the home town than the town the truck stands in or will be free in, by the
 *    company's own empty-mile measure (world.ts emptyMiles: road miles for a human company with board.roadMilesHuman).
 * 4. Owner first: no bid, booking or move for a truck with a hand bid pending; a truck on a job is planned only once free
 *    within windows.planAheadHoursHuman.
 * 5. Notice: the reposition order's move is posted on the truck repositionNoticeRounds rounds ahead (Truck.moveNotice),
 *    and comes then only if it would still be made; an act of the owner on the truck or its orders clears it (ownerActed).
 *    With repositionPays the notice names one hub and its figures never change: it runs there or is withdrawn (board.ts
 *    repositionPaid).
 * 6. The log (dispatchLogOf), read by no rule. Each entry keeps what its line needs, so it reads the same later.
 */

/**
 * How far a truck may run empty to a load bid or booked by hand (actions.ts exports it under this name; handReachMi
 * widens it with the limits on), and the reach the run test's count holds a load to for a truck with no bid or bookNow
 * order (truckSits.ts payingMoves).
 */
export const MANUAL_BID_MAX_DEADHEAD_MI = 300;

/** Whether the limits bind this company's standing orders: the switch on, and a human company. */
export const limitsOn = (w: World, c: Company): boolean => w.cfg.dispatcher.limits.enabled && c.human;

/**
 * population.humansOnly.standInCashFloor: a test world's stand-in (Company.standIn) is a company the cash floor
 * (dispatcher.limits.cashFloor) binds, as a person's company is (its hours read on its idle clock, standingOrders.ts
 * idleHoursOf); false with the setting off or absent, and for every other company.
 */
export const standInCashOn = (w: World, c: Company): boolean => w.cfg.population.humansOnly?.standInCashFloor === true && c.standIn === true && !c.human;

/** The companies dispatcher.limits.cashFloor may put on the cash basis: those the limits bind (limitsOn), and standInCashOn's. */
export const cashLimitsOn = (w: World, c: Company): boolean => limitsOn(w, c) || standInCashOn(w, c);

/**
 * dispatcher.limits.bookNowFirst (the director's ruling 1 of 2026-12-11): the switch on, for a company the limits bind
 * (limitsOn). Never true for an AI company.
 */
export const bookNowFirstOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.dispatcher.limits.bookNowFirst?.enabled === true;

/**
 * dispatcher.limits.readyAheadDays (ruling 1 rule 5): the game days past the day read for which an idle truck of a company
 * the limits bind also reads the loads ready by their end, a whole number of at least 0; 0 for any other company, or with
 * the setting at 0 or absent.
 */
export function readyAheadDaysOf(w: World, c: Company): number {
  if (!limitsOn(w, c)) return 0;
  const days = w.cfg.dispatcher.limits.readyAheadDays ?? 0;
  return days > 0 ? Math.floor(days) : 0;
}

/**
 * labor.homeRun (the director's ruling 3 of 2026-12-11), each part for a company the limits bind (limitsOn) and never
 * for an AI company: callOff (rule 1, the call_off_home action), leadNoFarther (rule 2, standingOrders.ts homePlan) and
 * noIdleFuelOnDaysOff (rule 5, labor.ts offAtHomeTrucks).
 */
export const homeCallOffOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.labor.homeRun?.callOff === true;
export const leadNoFartherOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.labor.homeRun?.leadNoFarther === true;
export const noIdleFuelOnDaysOffOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.labor.homeRun?.noIdleFuelOnDaysOff === true;
export const ownerOutEndsDaysOffOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.labor.homeRun?.ownerOutEndsDaysOff === true;

/**
 * labor.homeRun.noticeRounds (ruling 3 rule 3): the rounds ahead the home rule's run home is posted for a company the
 * limits bind, a whole number of at least 0; 0 for any other company, or with the setting at 0 or absent (the run goes
 * at once, as before).
 */
export function homeRunNoticeRounds(w: World, c: Company): number {
  if (!limitsOn(w, c)) return 0;
  const n = w.cfg.labor.homeRun?.noticeRounds ?? 0;
  return n > 0 ? Math.floor(n) : 0;
}

/**
 * dispatcher.limits.record (the director's ruling 5 of 2026-12-11): the switch on, for a company the limits bind
 * (limitsOn). Never true for an AI company.
 */
export const recordOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.dispatcher.limits.record?.enabled === true;

/**
 * dispatcher.limits.readersFloor: the switch on, for a company the limits bind (limitsOn): the readers for a sitting truck
 * (truckSits.ts truckFloor) take the dispatcher's cheap way out (cheapOutBelow). Never true for an AI company.
 */
export const readersFloorOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.dispatcher.limits.readersFloor?.enabled === true;

/**
 * dispatcher.limits.readyWaitFloor: the switch on, for a company the limits bind (limitsOn): the wait for a load ready on a
 * later day counts in the floor's test (standingOrders.ts readyWaitPerMile). Never true for an AI company.
 */
export const readyWaitFloorOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.dispatcher.limits.readyWaitFloor?.enabled === true;

/**
 * dispatcher.limits.lookAfterRound: the switch on, for a company dispatcher.limits.bookNowFirst binds (bookNowFirstOn): at a
 * round's hour its look for Book now also runs after the round (board.ts autoBook). Never true for an AI company.
 */
export const lookAfterRoundOn = (w: World, c: Company): boolean => bookNowFirstOn(w, c) && w.cfg.dispatcher.limits.lookAfterRound?.enabled === true;

/** dispatcher.limits.fairTurn: the switch on, with the limits on (lookLine). */
export const fairTurnOn = (w: World): boolean => w.cfg.dispatcher.limits.fairTurn?.enabled === true && w.cfg.dispatcher.limits.enabled;

/** murmur3's finish: every bit of the input moves every bit of the output. */
function fmix32(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * dispatcher.limits.fairTurn's order between trucks with equal waits at the look at minute `t`: a hash of the world's seed,
 * the minute and the truck's id, a whole number from 0 to 2^32 - 1. Takes no number from the world's random streams.
 */
export function turnDraw(w: World, t: number, truckId: number): number {
  let h = fmix32((w.seed >>> 0) ^ 0x9e3779b9);
  h = fmix32(h ^ (Math.floor(w.seed / 0x1_0000_0000) >>> 0));
  h = fmix32(h ^ (t >>> 0));
  h = fmix32(h ^ (Math.floor(t / 0x1_0000_0000) >>> 0));
  return fmix32(h ^ Math.imul(truckId, 0x165667b1));
}

/**
 * The minute from which the truck has waited for a load as the look at minute `t` reads it: noLoadFor's sinceT, or null for
 * a truck the clock does not run for, one holding a load or booked ahead, and one whose clock starts after `t`.
 */
export function waitSinceAt(w: World, truck: Truck, t: number): number | null {
  const no = noLoadFor(w, truck);
  return no !== null && no.sinceT <= t ? no.sinceT : null;
}

/**
 * dispatcher.limits.fairTurn: the trucks given, in the order the look at minute `t` takes them: those waiting for a load
 * (waitSinceAt) first, the longest wait first, equal waits by turnDraw, then by id; after them every other truck in the
 * order given. Read by the look (lookLine) and by board.ts fleetWouldBook, so the two take a company's trucks alike.
 */
export function waitLine(w: World, trucks: readonly Truck[], t: number): Truck[] {
  const waiting: { truck: Truck; since: number; draw: number }[] = [];
  const rest: Truck[] = [];
  for (const truck of trucks) {
    const since = waitSinceAt(w, truck, t);
    if (since === null) rest.push(truck);
    else waiting.push({ truck, since, draw: turnDraw(w, t, truck.id) });
  }
  waiting.sort((a, b) => a.since - b.since || a.draw - b.draw || a.truck.id - b.truck.id);
  return [...waiting.map((x) => x.truck), ...rest];
}

/** One turn of a look for Book now: a company and one of its trucks. */
export interface LookTurn {
  c: Company;
  truck: Truck;
}

/**
 * The turns of a look for Book now (board.ts autoBook, lookBeforeRound) with dispatcher.limits.fairTurn on: every company in
 * the order it was formed, each with its trucks in their own order; then the human companies' turns, as many as their
 * trucks, are dealt out again in their places, the human companies' trucks in one line (waitLine at now). Every AI
 * company's turns keep their places. Null with the switch off or fewer than two human companies' trucks: the look then
 * takes the companies in turn, each its trucks in their own order, as the turns would.
 */
export function lookLine(w: World): LookTurn[] | null {
  if (!fairTurnOn(w)) return null;
  let people = 0;
  for (const c of w.companies) if (c.human) people += w.trucksByCompany.get(c.id)?.length ?? 0;
  if (people < 2) return null;
  const turns: LookTurn[] = [];
  const slots: number[] = [];
  const theirs: Truck[] = [];
  for (const c of w.companies) {
    for (const truck of w.trucksByCompany.get(c.id) ?? []) {
      if (c.human) {
        slots.push(turns.length);
        theirs.push(truck);
      }
      turns.push({ c, truck });
    }
  }
  const line = waitLine(w, theirs, w.t);
  slots.forEach((s, i) => {
    const truck = line[i]!;
    turns[s] = { c: w.companies[truck.companyId - 1]!, truck };
  });
  return turns;
}

/** Rule 3's radius for a company: its region order's, or the default; null is anywhere. */
export function regionRadiusMi(w: World, c: Company): number | null {
  const o = c.orders.find((x): x is Extract<StandingOrder, { kind: "region" }> => x.kind === "region");
  return o ? o.radiusMi : w.cfg.dispatcher.limits.defaultRegionMi;
}

/** Rule 2: how far under break-even a desperate truck of this company may go (×desperation): cheapOutShare with the flag, else 0. */
export function cheapOutBelow(w: World, floor: Extract<StandingOrder, { kind: "floor" }> | undefined): number {
  return floor?.cheapOut === true ? w.cfg.dispatcher.limits.cheapOutShare : 0;
}

// --- A truck that sits (dispatcher.limits.rentCredit, reach, repositionPays) ----------------------------------------

/** The company of a truck given as a spec: a human company's own truck (by its id), or null. */
export function humanOwner(w: World, truck: Partial<Pick<Truck, "id" | "companyId">>): Company | null {
  const id = truck.id;
  const t = id !== undefined && id > 0 ? w.trucks[id - 1] : undefined;
  if (!t || t.companyId !== truck.companyId || t.companyId === 0) return null;
  const c = w.companies[t.companyId - 1];
  return c && c.human ? c : null;
}

/** rentCredit: the switch on, a human company. */
export const rentCreditOn = (w: World, c: Company): boolean => w.cfg.dispatcher.limits.rentCredit.enabled && c.human;

/** repositionPays: the switch on with the limits, a human company. */
export const repositionPaysOn = (w: World, c: Company): boolean => limitsOn(w, c) && w.cfg.dispatcher.limits.repositionPays;

/**
 * The idle clock ("no load for") runs for this company's trucks: a human company, with the limits or the reach on; and
 * with population.humansOnly.standInNoLoadClock, a test world's stand-in (Company.standIn) as well.
 */
export const noLoadClockOn = (w: World, c: Company): boolean =>
  (c.human || (w.cfg.population.humansOnly?.standInNoLoadClock === true && c.standIn === true)) && (w.cfg.dispatcher.limits.enabled || w.cfg.dispatcher.limits.reach.enabled);

/**
 * The idle clock's start, the game minute from which a truck has had no load: the latest of its last delivery, the end of
 * its last home time and its first day in the fleet. Truck.idleSinceT, unless Truck.sitSinceT holds the clock over an
 * empty move (which restarts idleSinceT on arrival) or the end of the days off (later than now while they last).
 */
export function sitSince(truck: Truck, _c?: Company): number {
  return truck.sitSinceT ?? truck.idleSinceT;
}

/**
 * dispatcher.limits.noLoadClockStopsAtTake: the idle clock stops whenever the truck takes a load as its job (trips.ts
 * startJob), is not carried while a load is booked ahead for the truck (carryNoLoadClock; board.ts moveEmpty holds the
 * same test, though maybeReposition holds a truck with a load booked ahead before any move), and starts again where a
 * load is lost after the take (noLoadClockAtLoss).
 */
export const clockStopsAtTakeOn = (w: World): boolean => w.cfg.dispatcher.limits.noLoadClockStopsAtTake === true;

/**
 * dispatcher.limits.noLoadClockStopsAtTake: a truck that loses the load it took (cargo stolen on the way, risk.ts
 * stealCargo and fraud.ts; a crash, safety.ts, the load lost or put back on the board) has no load from that minute: the
 * idle clock starts there, as at a release or a no-show, for a truck whose company the clock runs for. Off: nothing.
 */
export function noLoadClockAtLoss(w: World, truck: Truck): void {
  if (!clockStopsAtTakeOn(w) || truck.companyId === 0) return;
  const c = w.companies[truck.companyId - 1];
  if (c && noLoadClockOn(w, c)) truck.sitSinceT = w.t;
}

/**
 * The idle clock carried over an empty move, for a truck whose company the clock runs for: kept from the move's start
 * until the truck next gets a load. Called as the owner's empty move starts or turns (actions.ts reposition_truck), as a
 * repair ends (trips.ts, `over` "repair"), and as every empty move ends (trips.ts arriveEmpty); board.ts moveEmpty
 * carries the clock the same way inline as the dispatcher's move starts. It reads the truck's current load (`loadId`);
 * with dispatcher.limits.noLoadClockStopsAtTake it also leaves alone a truck with a load booked ahead (`nextLoadId`),
 * whose clock stopped at the booking (board.ts assign), and otherwise holds the clock for it as well. The world's tap
 * (ruleTap.ts) is told a stand-in's clock carried over an empty move, not over a repair.
 */
export function carryNoLoadClock(w: World, truck: Truck, over: "move" | "repair" = "move"): void {
  if (truck.sitSinceT !== undefined || truck.loadId !== null || truck.companyId === 0) return;
  if (truck.nextLoadId !== undefined && clockStopsAtTakeOn(w)) return;
  const c = w.companies[truck.companyId - 1];
  if (c && noLoadClockOn(w, c)) {
    truck.sitSinceT = truck.idleSinceT;
    if (!c.human && over === "move") tapRule(w, { rule: "standInClock", t: w.t, companyId: c.id, truckId: truck.id });
  }
}

/**
 * For the page's idle card, Needs you and the sat card, and read by the reach: how long a truck has had no load (the
 * idle clock, sitSince). `sinceT` can be later than now while the days off last; `hours` is then 0. Null for a truck
 * holding a load or one booked ahead, one out of service (parked, listed, retired), and a truck whose company the clock
 * does not run for (an AI company's, or the switches off).
 */
export function noLoadFor(w: World, truck: Truck): { sinceT: number; hours: number } | null {
  if (truck.companyId === 0 || truck.loadId !== null || truck.nextLoadId !== undefined) return null;
  if (truck.status === "parked" || truck.status === "listed" || truck.status === "retired") return null;
  const c = w.companies[truck.companyId - 1];
  if (!c || !noLoadClockOn(w, c)) return null;
  const sinceT = sitSince(truck);
  return { sinceT, hours: Math.max(0, (w.t - sinceT) / 60) }; // game minutes per hour (clock.ts MINUTES_PER_HOUR)
}

/**
 * reach: the multiple on the owner's empty-mile limit of the bid and bookNow orders, read at each round: 1 until a human
 * company's idle truck has sat bookNow.desperation.idleHours, then min(capMult, 1 + perDay × the idle days past them).
 * Exactly 1 with the switch off, for an AI company, and for a truck that is not idle.
 */
export function reachMult(w: World, c: Company, truck: Truck): number {
  const k = w.cfg.dispatcher.limits.reach;
  if (!k.enabled || !c.human || truck.status !== "idle") return 1;
  const hours = (w.t - sitSince(truck)) / 60; // game minutes per hour (clock.ts MINUTES_PER_HOUR), read here so this module imports nothing at run time
  const over = hours - w.cfg.bookNow.desperation.idleHours;
  return over > 0 ? Math.min(k.capMult, 1 + (k.perDay * over) / 24) : 1;
}

/** reach.capMi: the cap in miles on the widened limit, or null (none; also a config written before the key). */
export const reachCapMi = (w: World): number | null => w.cfg.dispatcher.limits.reach.capMi ?? null;

/**
 * An order's empty-mile figure as the dispatcher and the hand reach read it: for a company the limits bind (limitsOn), with
 * the reach on and reach.capMi set, at most capMi; otherwise the figure as the owner set it. Read wherever a bid, bookNow or
 * contracts order's figure bounds a pickup for such a company: reachLimit (and through it the hand reach and the sitting
 * truck's count), the bid loop's scan and its orders (standingOrders.ts bidsFromStandingOrders, priceLoad), Book now
 * (board.ts autoBook) and the tenders (contracts.ts autoTenders).
 */
export function orderEmptyMi(w: World, c: Company, figure: number): number {
  const k = w.cfg.dispatcher.limits.reach;
  const cap = reachCapMi(w);
  return cap !== null && k.enabled && limitsOn(w, c) ? Math.min(figure, cap) : figure;
}

/**
 * An owner's empty-mile figure as the reach widens it at `mult` (reachMult): figure × mult, and with reach.capMi set never
 * past max(figure, capMi), so the widened limit stops at capMi. The figure itself at a multiple of 1, and figure × mult
 * with capMi null. Every place the multiple widens a limit reads this, with the figure as orderEmptyMi reads it, so for a
 * company the limits bind a figure over capMi reads capMi.
 */
export function reachMi(w: World, ownerMi: number, mult: number): number {
  const wide = ownerMi * mult;
  const cap = reachCapMi(w);
  return cap === null ? wide : Math.min(wide, Math.max(ownerMi, cap));
}

/**
 * For the page: a truck's empty-mile limit now and the owner's figure (the largest of its bid and bookNow orders', each read
 * at most reach.capMi for a company the limits bind: orderEmptyMi), and the multiple between them (reachMult); the limit
 * is reachMi's, so with the limits, the reach and a cap in miles it is never past the cap. `capMi`: reach.capMi (null:
 * no cap in miles). `atCap`: with the reach on for the company, the limit has stopped growing, at capMult or at capMi
 * (an owner's figure at or over capMi is never widened, so it is at the cap from the start). Null for a company with
 * neither order.
 */
export function reachLimit(w: World, c: Company, truck: Truck): { ownerMi: number; currentMi: number; mult: number; capMi: number | null; atCap: boolean } | null {
  let ownerMi = -1;
  for (const o of c.orders) if ((o.kind === "bid" || o.kind === "bookNow") && o.maxDeadheadMi > ownerMi) ownerMi = o.maxDeadheadMi;
  if (ownerMi < 0) return null;
  ownerMi = orderEmptyMi(w, c, ownerMi);
  const mult = reachMult(w, c, truck);
  const k = w.cfg.dispatcher.limits.reach;
  const capMi = reachCapMi(w);
  const atCap = k.enabled && c.human && (mult >= k.capMult || (capMi !== null && ownerMi * mult >= Math.max(ownerMi, capMi)));
  return { ownerMi, currentMi: reachMi(w, ownerMi, mult), mult, capMi, atCap };
}

// --- Rule 5: the notice before a reposition -----------------------------------------------------------------------

/**
 * The move posted on an idle truck, for the page: the round it comes at the earliest and the hub (with repositionPays, the
 * empty miles and the loads there that pay the truck). Null without one.
 */
export function repositionNotice(_w: World, truck: Truck): NonNullable<Truck["moveNotice"]> | null {
  return truck.status === "idle" && truck.moveNotice ? truck.moveNotice : null;
}

/** Drops a truck's notice (absent with the switch off, so a no-op there). */
export function dropNotice(truck: Truck): void {
  if (truck.moveNotice !== undefined) delete truck.moveNotice;
}

/**
 * Why a posted notice was withdrawn, or why the hub it named no longer passed (repositionPays): no load there pays the
 * truck with the run counted ("loads"), the run costs more than its share of cash ("cash"), the hub is outside the home
 * region ("region"), a load in reach pays the truck where it stands ("paysHere"), the dispatcher booked or won a load
 * for the truck ("booked"), the owner acted on the truck or the standing orders ("owner"), or the truck is not the
 * order's to move now: no driver, days off, a load it holds, the first bid by hand, the home rule or a hand-over ("held").
 */
export type NoticeCause = "loads" | "cash" | "region" | "paysHere" | "booked" | "owner" | "held";

/**
 * Takes a truck's notice away. With repositionPays on for the company the withdrawal is logged, with its cause and the
 * notice's own figures; otherwise it is dropped unlogged.
 */
export function withdrawNotice(w: World, c: Company, truck: Truck, cause: NoticeCause): void {
  const n = truck.moveNotice;
  if (n === undefined) return;
  delete truck.moveNotice;
  logWithdrawn(w, c, truck, n, cause);
}

/**
 * With repositionPays on for the company, or for the home rule's run home (via "home", posted only with
 * labor.homeRun.noticeRounds over 0), logs a notice's withdrawal with its cause and the notice's own figures.
 */
function logWithdrawn(w: World, c: Company, truck: Truck, n: NonNullable<Truck["moveNotice"]>, cause: NoticeCause): void {
  if (!repositionPaysOn(w, c) && n.via !== "home") return;
  logDispatch(w, c, { kind: "notice", step: "withdraw", cause, t: w.t, truckId: truck.id, hub: n.hub, round: n.round, via: n.via ?? "order", ...noticeFigures(n), fromPlace: truck.place });
}

/** A notice's frozen figures, as its log entries carry them. */
export function noticeFigures(n: NonNullable<Truck["moveNotice"]>): Pick<Extract<DispatchLogEntry, { kind: "notice" }>, "dueT" | "emptyMi" | "costFd" | "cashFd" | "payingLoads"> {
  const out: Pick<Extract<DispatchLogEntry, { kind: "notice" }>, "dueT" | "emptyMi" | "costFd" | "cashFd" | "payingLoads"> = {};
  if (n.dueT !== undefined) out.dueT = n.dueT;
  if (n.emptyMi !== undefined) out.emptyMi = n.emptyMi;
  if (n.costFd !== undefined) out.costFd = n.costFd;
  if (n.cashFd !== undefined) out.cashFd = n.cashFd;
  if (n.payingLoads !== undefined) out.payingLoads = n.payingLoads;
  return out;
}

/**
 * The trucks an action names, under any field: its `truckId`; the truck holding the load it names (`loadId`); the
 * truck of the lease offer (`offerId`) or the listing (`listingId`) it names; the truck of the driver it names
 * (`staffId`: hiring, releasing, assigning or sending a driver changes that truck's crew; a pay change does not, and
 * names none); and the tractor the trailer it names (`trailerId`) is hooked to.
 */
export function trucksNamed(w: World, action: Action): Truck[] {
  const a = action as { truckId?: unknown; loadId?: unknown; offerId?: unknown; listingId?: unknown; staffId?: unknown; trailerId?: unknown };
  const ids: number[] = [];
  const add = (id: unknown) => {
    if (typeof id === "number" && id > 0 && !ids.includes(id)) ids.push(id);
  };
  const at = <T>(list: readonly T[], id: unknown): T | undefined => (typeof id === "number" && id > 0 ? list[id - 1] : undefined);
  add(a.truckId);
  if (typeof a.loadId === "number") add(w.loads.get(a.loadId)?.truckId);
  add(at(w.leaseOffers, a.offerId)?.truckId);
  add(at(w.listings, a.listingId)?.truckId);
  if (action.type !== "set_staff_pay") add(at(w.staff, a.staffId)?.truckId); // a pay change leaves the crew as it is
  add(at(w.trailers, a.trailerId)?.truckId);
  const out: Truck[] = [];
  for (const id of ids) {
    const t = w.trucks[id - 1];
    if (t) out.push(t);
  }
  return out;
}

/**
 * Rule 5: what an action of a human company does to the notices it touches, read BEFORE the action is applied; the
 * returned step is run once the action is accepted (actions.ts applyAction). set_standing_orders clears every truck's
 * notice of the company; any other action clears the notice of each of the company's trucks it names (trucksNamed),
 * as the trucks stood before it, so an act that moves a truck to another company (return_lease, list, sell, trade-in,
 * scrap) still clears it and logs the withdrawal in the acting company's log. Null when it touches none. The idle
 * clock is not restarted.
 */
export function ownerActs(w: World, c: Company, action: Action): (() => void) | null {
  if (!limitsOn(w, c)) return null;
  if (action.type === "set_standing_orders") {
    return () => {
      for (const t of w.trucksByCompany.get(c.id) ?? []) withdrawNotice(w, c, t, "owner");
    };
  }
  const held: { t: Truck; n: NonNullable<Truck["moveNotice"]> }[] = [];
  for (const t of trucksNamed(w, action)) if (t.companyId === c.id && t.moveNotice !== undefined) held.push({ t, n: t.moveNotice });
  if (held.length === 0) return null;
  return () => {
    for (const { t, n } of held) {
      if (t.moveNotice === n) withdrawNotice(w, c, t, "owner");
      // The act took the truck out of the fleet, and the change of fleet dropped the notice unlogged.
      else if (t.moveNotice === undefined && t.companyId !== c.id) logWithdrawn(w, c, t, n, "owner");
    }
  };
}

/** ownerActs read and run at once, for a caller with no action still to apply. */
export function ownerActed(w: World, c: Company, action: Action): void {
  ownerActs(w, c, action)?.();
}

// --- Rule 6: the log ------------------------------------------------------------------------------------------------

/**
 * A dispatcher's priced figures: the rate per mile, the card's break-even per mile, and the estimated net, (rate −
 * break-even) × loaded miles. `profitFd`: the load's profit at that rate for the truck the entry names, as the board's chip
 * and the load's sheet give it (standingOrders.ts profitAt: the lessor's share, and the lease-minimum credit when it
 * applies), read when the entry is written and never rewritten. An entry written before it was kept has no `profitFd`;
 * `netFd` stays on every entry. `creditFd`: the lease-minimum credit `profitFd` was counted with (standingOrders.ts
 * pricedAt: rentCreditFd as it stood when the entry was written; null, no credit applied), kept beside it; an entry
 * written before it was kept has none.
 */
interface Priced {
  rate: number;
  breakEven: number;
  netFd: number;
  profitFd?: number;
  creditFd?: number | null;
}

/**
 * A load's lane as an entry keeps it: the places of its pickup and its delivery (indexes into the network's places), so
 * the line reads the same once the load has left the board. Written on every entry that names a load.
 */
interface Lane {
  fromPlace?: number;
  toPlace?: number;
}

/** A price rule as an entry keeps it (Judged): a bid order's price, or ("bookNow") the bookNow order's own margin. */
export type JudgedPrice = { mode: "ceilingPct" | "breakEvenPlus" | "clearsNear" | "bookNow"; pct: number };

/**
 * dispatcher.limits.record (ruling 5 rule 2): what a dispatcher's entry was judged against when it was written, kept on a
 * bid, a booking at book-now, a pass and a no-bid entry written with the switch on (absent with it off, on any other
 * entry, and on an entry written before they were kept):
 * - `reachMi`: the empty-mile limit the dispatcher read the truck's loads within, the owner's figure as the reach widened
 *   it then; `ownerMi`: the owner's own figure (the bid orders' largest for a bid, a pass or a no-bid entry; the bookNow
 *   order's for a booking), read at most reach.capMi (orderEmptyMi);
 * - `noLoadHours`: the truck's hours with no load then (noLoadFor; 0 for a truck holding a load);
 * - `floorPct`: the floor order's margin over break-even as desperation left it then (margin × (1 − desperation); 0
 *   with no floor order), before the cheap way out;
 * - `price`: the price rule: the bid order that priced a bid or a pass, the company's first bid order for a no-bid entry,
 *   or for a booking the bookNow order's own margin (`mode` "bookNow");
 * - `ahead` and `freeT`: the truck was planned ahead, on a job, from the minute it is free at the latest (windows.ts
 *   dispatchPlan's start).
 */
export interface Judged {
  reachMi?: number;
  ownerMi?: number;
  noLoadHours?: number;
  floorPct?: number;
  price?: JudgedPrice;
  ahead?: true;
  freeT?: number;
}

/**
 * dispatcher.limits.record (ruling 5 rule 2): the load a no-bid entry names when its cause is not the floor (the floor's
 * entry names its own): of the loads held at the cause's stage, the one whose pickup is nearest the truck (the scan's
 * estimate; the lowest id on a tie), with its lane; for a load held for local carriers ("notDispatchers", "local"), the
 * one that opens soonest, and `opensT`, the game minute of the round at which it opens to the company.
 */
export interface NamedLoad {
  loadId: number;
  fromPlace: number;
  toPlace: number;
  opensT?: number;
}

/** What beat a bid the clearing gave to a higher one (board.ts lostBidWhy): the winner's record, its truck nearer the pickup, or its home there. */
export type LostBidWhy = "record" | "nearer" | "home";

export type DispatchLogEntry =
  /**
   * A sealed bid: the bid order that priced it (its index in the orders), whether the floor set the rate, the result once
   * the round clears, and the empty miles to its pickup (`dhMi`). A lost bid's `lostTo` names the carrier that took the
   * load, at what rate, with its name as it stood then and, when it bid more, what beat this bid (`why`).
   * dispatcher.limits.bookNowFirst (ruling 1 rule 8), on every bid written with the switch on: the load's Book now as the
   * bid was priced (`bookNow`), the floor it was priced against (`floorRate`, the least the dispatcher may bid, as
   * desperation leaves it; a Book now under it is why the dispatcher bid and did not book), and `raisedToBookNow` when the
   * ask was raised to the Book now (the rate is then the Book now, or the floor where that is higher). Absent with the
   * switch off, and on an entry written before they were kept.
   * dispatcher.limits.readyWaitFloor: `readyWaitPerMile`, over 0 for a load ready on a later day, the wait added to the
   * floor (standingOrders.ts readyWaitPerMile, FD per loaded mile): `floorRate` is the floor without it, and the least the
   * dispatcher may bid is `floorRate` plus it. Absent where nothing is added.
   * dispatcher.backhaul: `backhaul` on a bid on a load under the truck's ordinary floor that the backhaul rule let it take
   * (types.ts BackhaulMark: the ordinary floor, the rule's least and the bound that set it, the days saved, the empty run
   * to the destination it was measured against, the load's cash result at the rate); won, the load was taken by the rule.
   * `floorRate` is then the rule's least. Absent otherwise.
   * brokerage.bidAtLaneFloor: `laneFloor` where the ask fell under the lane's floor on a brokerage's load the floor holds
   * the carrier to and the bid is that floor rounded up to the cent (standingOrders.ts laneFloorBid). Absent otherwise.
   */
  | ({ kind: "bid"; t: number; round: number; truckId: number; loadId: number; order: number; atFloor: boolean; result: "pending" | "won" | "lost"; lostTo?: { companyId: number; rate: number; name?: string; why?: LostBidWhy | null }; dhMi?: number; bookNow?: number; floorRate?: number; raisedToBookNow?: true; readyWaitPerMile?: number; backhaul?: BackhaulMark; laneFloor?: true } & Priced & Lane & Judged)
  /**
   * A booking at book-now, or a contract or own-brokerage tender taken under the contracts order. With
   * dispatcher.limits.bookNowFirst (ruling 1 rule 8), a booking at book-now also gives the Book now it booked at
   * (`bookNow`, the same as `rate`) and the truck's floor it cleared (`floorRate`, the floor as desperation leaves it,
   * before the order's own margin). dispatcher.limits.readyWaitFloor: `readyWaitPerMile`, over 0 for a load ready on a
   * later day, the wait the Book now cleared over the floor times one plus the order's margin (standingOrders.ts
   * readyWaitPerMile); `floorRate` is the floor without it. Absent where nothing is added.
   * dispatcher.backhaul: `backhaul` on a load the backhaul rule took under the truck's ordinary floor (types.ts
   * BackhaulMark), as on a bid. Absent otherwise.
   */
  | ({ kind: "book"; t: number; truckId: number; loadId: number; via: "bookNow" | "tender"; bookNow?: number; floorRate?: number; readyWaitPerMile?: number; backhaul?: BackhaulMark } & Priced & Lane & Judged)
  /**
   * A reposition posted ahead (rule 5): by the reposition order, or the stuck run; `round` the round it is due at.
   * `updated`: the posted notice's hub brought up to date (its round stands; repositionPays off).
   * repositionPays: `step` is "post" (a notice), "repost" (a new notice after the hub the last one named stopped passing,
   * which and why in `was`) or "withdraw" (taken away, why in `cause`); each carries the notice's own figures as posted:
   * the game minute it is due (`dueT`), the empty miles, the run's cost and what it takes from the company's cash
   * (trips.ts emptyRunCost costFd and cashFd; an entry written before cashFd was kept has none), and the loads at the hub
   * that pay the truck with the run counted; and the place the truck stood at when the entry was written (`fromPlace`, an
   * index into the network's places, where the run would start), kept as written.
   * labor.homeRun.noticeRounds (ruling 3 rule 3): `via: "home"` is the home rule's run home empty for days off, the hub
   * the company's home hub, written with `step` "post" (with the run's figures, no `payingLoads`) or "withdraw" (why in
   * `cause`: "booked", a load booked or won for the truck by the dispatcher; "owner", the owner booked a load, sent the
   * truck, called off the order or otherwise acted on it; "held", the truck is no longer the home rule's to run now).
   */
  | { kind: "notice"; t: number; truckId: number; hub: number; round: number; via: "order" | "stuck" | "home"; updated?: true; emptyMi?: number; payingLoads?: number; step?: "post" | "repost" | "withdraw"; dueT?: number; costFd?: number; cashFd?: number; cause?: NoticeCause; was?: { hub: number; cause: NoticeCause }; fromPlace?: number }
  /**
   * The move made, and its empty miles (the truck's town to the hub's). repositionPays: also the run's cost and what it
   * takes from the company's cash (trips.ts emptyRunCost costFd and cashFd, as the truck sets out); an entry written
   * before they were kept has only `emptyMi`. `via: "home"` (labor.homeRun.noticeRounds over 0): the home rule's run home
   * empty for days off, as it sets out, with its empty miles, cost and cash.
   */
  | { kind: "reposition"; t: number; truckId: number; hub: number; via: "order" | "stuck" | "home"; emptyMi?: number; costFd?: number; cashFd?: number }
  /**
   * Once a round per truck: the best load passed over for a limit, and which, at the rate the dispatcher would have bid
   * (`rate`); for the floor, the least the limits allow (`floorRate`). `via: "tender"`: a contract or own-brokerage tender
   * the contracts order refused, at the tender's rate. A pass for the region keeps what rule 3 measured (`region`,
   * region.ts regionMeasure): the radius as the orders stood and the delivery town's miles from the home town, by the
   * company's own empty-mile measure (an entry written when the rule read markets holds the hub miles between them, and keeps them);
   * an entry written before it was kept has none.
   */
  | ({ kind: "passed"; t: number; round: number; truckId: number; loadId: number; limit: "floor" | "region"; floorRate?: number; via?: "tender"; region?: { radiusMi: number | null; destMi: number } } & Priced & Lane & Judged)
  /** The owner's own booking or won hand bid, priced on the card's break-even, so the page can set the dispatcher's beside it. */
  | ({ kind: "hand"; t: number; truckId: number; loadId: number } & Priced & Lane);

/**
 * Rule 6, Job C: an idle truck the dispatcher placed no bid for in the round, and why (NoBidCause), over the loads in its
 * reach. One entry a round; a truck's run of them keeps only the newest (logNoBid), so they never push its other entries
 * out. Kept in the company's list beside the others, but apart from DispatchLogEntry: dispatchLogOf leaves them out,
 * and dispatchLogWithNoBids gives the list with them.
 * dispatcher.limits.record (ruling 5 rules 1 and 2): every such round keeps its own entry, none dropped for a newer one,
 * for a truck idle or planned ahead on a job (`ahead`), with what it was judged against (Judged) and, for a cause other
 * than the floor, the load it names (`named`).
 */
export type NoBidEntry = { kind: "noBid"; t: number; round: number; truckId: number } & NoBidCause & Judged & { named?: NamedLoad };

/** An entry as the company's list keeps it: DispatchLogEntry, or a round's no-bid entry. */
export type StoredLogEntry = DispatchLogEntry | NoBidEntry;

/**
 * Why an idle truck got no bid in a round (standingOrders.ts noBidCause), over the loads in its reach (`loads`, how
 * many), by the stage the nearest load reached, deepest first; `n`, the loads held there:
 * - "floor": the floor over the most it could bid; the load that came nearest (`loadId` and its lane), the most it could
 *   bid per mile (`mostRate`, its ceiling) and the floor (`floorRate`);
 * - "order": no bid order covers the loads; "overCeiling": an order's ask over the ceiling (never with
 *   board.overCeilingMax at 1); "ownFloor": the own-carrier floor;
 * - "region": they end outside the home region and no nearer home;
 * - "cantMake": the truck can't make their pickup or their delivery;
 * - "home": the home rules (only loads toward home); `none`: the driver is due home and the truck is home, so nothing
 *   leaves and no load is read (`loads` 0);
 * - "notDispatchers": none is the dispatcher's to take that round; `which`, why, the commonest first (NotDispatchers:
 *   "local" for loads held for local carriers that round);
 * - "closes": their pickups close before the round (only in an answer read ahead of the round);
 * - "nothing": no load in reach; "skipped": the dispatch team covers under all its trucks and the round's draw passed the
 *   truck over.
 */
export type NoBidCause =
  | { cause: "nothing" | "skipped"; loads: number }
  | { cause: "floor"; loads: number; n: number; loadId: number; mostRate: number; floorRate: number; fromPlace?: number; toPlace?: number }
  | { cause: "order" | "overCeiling" | "ownFloor" | "region" | "cantMake" | "closes"; loads: number; n: number }
  | { cause: "home"; loads: number; n: number; none?: true }
  | { cause: "notDispatchers"; loads: number; n: number; which: { why: NotDispatchers; n: number }[] };

/**
 * What put a truck's stop minutes (Truck.breakdownMin) on it (dispatcher.limits.record, ruling 5 rule 4): a breakdown
 * (trips.ts breakDown, the tow and road service included), a pass closed by weather (trips.ts beginLeg), an inspection
 * that put the driver out of service for driving past the hours ("inspection", safety.ts inspect), an inspection that put
 * the truck out of service until its defects are repaired ("outOfService", safety.ts inspect; it wins over "inspection"
 * when one inspection does both), or the police report after a cargo theft ("police", risk.ts stealCargo).
 */
export type StopCause = "breakdown" | "weather" | "inspection" | "outOfService" | "police";

/**
 * Why the empty-run order (the reposition order with repositionPays), due this round, plans no run (dispatcher.limits.record,
 * ruling 5 rule 3), for the first of the company's reposition orders whose idle rounds are up: a load in the truck's reach
 * pays it where it stands ("paysHere"); the order's hub is the one the truck stands at ("atHub"; "atStarter" for the
 * nearest starter hub's order at a starter hub), or names no hub of the network ("noHub"); the hub it names is not open
 * yet ("closed", freight.openMap); no hub within the order's miles (`withinMi`) other than its own ("nothing"); or the hub
 * it names (`hub`: its named hub, the nearest starter hub, or for the open-loads order the nearest hub within its miles)
 * failed the run test (truckSits.ts payingMoves.fails: "region", "loads", "cash").
 */
export type NoRunWhy = "paysHere" | "atStarter" | "atHub" | "noHub" | "closed" | "nothing" | "region" | "loads" | "cash";

/**
 * dispatcher.limits.record: entries of the record kept beside the dispatcher's log, read by no rule (dispatchRecordOf):
 * - "stop" (ruling 5 rule 4): a stop put on a truck, as it began: its cause, the minute it is expected to end and the town
 *   the truck stood nearest;
 * - "noRun" (rule 3): a round the empty-run order was due and planned no run, the order (its index in the orders) and why.
 */
export type RecordEntry =
  | { kind: "stop"; t: number; truckId: number; cause: StopCause; endT: number; place: number }
  | { kind: "noRun"; t: number; round: number; truckId: number; order: number; why: NoRunWhy; hub?: number; withinMi?: number };

/** A night's ticket on the shoulder (dispatcher.limits.record, ruling 5 rule 6): when, the truck, the town it stood nearest, the sum in FD. */
export interface ShoulderTicket {
  t: number;
  truckId: number;
  place: number;
  fd: number;
}

/**
 * The log, by company id; made on the first entry. With dispatcher.limits.record, `record` (RecordEntry, held to logDays
 * and logCapOf as the log is) and `tickets` (ShoulderTicket, kept TICKET_KEEP_DAYS game days), by company id, each made on
 * its first entry.
 */
export interface DispatchLog {
  byCompany: Record<number, StoredLogEntry[]>;
  record?: Record<number, RecordEntry[]>;
  tickets?: Record<number, ShoulderTicket[]>;
}

/** The game days a shoulder ticket is kept: the longest calendar month and the days a month's count reaches back past it. */
export const TICKET_KEEP_DAYS = 40;

/**
 * The most entries a company's log keeps: min(logCap, logPerTruck × max(1, its trucks)); logCap alone without
 * logPerTruck. A booking's entry whose load is still on a truck of the company (logKeeps) is never dropped for it, so the
 * list can run past this only while those kept entries alone do.
 */
export function logCapOf(w: World, c: Company): number {
  const k = w.cfg.dispatcher.limits;
  return k.logPerTruck === undefined ? k.logCap : Math.min(k.logCap, k.logPerTruck * Math.max(1, w.trucksByCompany.get(c.id)?.length ?? 0));
}

/**
 * Whether a log entry is kept past the cap and the age rule: a `book` entry, a `hand` entry or a won `bid` entry whose
 * load is still on a truck of the company (that truck's `loadId` or `nextLoadId`), which the pay card reads at delivery.
 */
function logKeeps(w: World, c: Company, e: StoredLogEntry): boolean {
  if (e.kind !== "book" && e.kind !== "hand" && !(e.kind === "bid" && e.result === "won")) return false;
  const load = w.loads.get(e.loadId);
  const t = load && load.truckId !== null ? w.trucks[load.truckId - 1] : undefined;
  return t !== undefined && t.companyId === c.id && (t.loadId === e.loadId || t.nextLoadId === e.loadId);
}

/**
 * Rule 6, Job C: the round's no-bid entry for a truck. A truck's run of no-bid entries keeps only the newest: the truck's
 * last no-bid entry is dropped first when no entry of that truck other than a pass or a notice was written after it (a
 * bid, a booking, a hand booking or a move ends the run), so the cap never drops a truck's won, booked or lost entries
 * for a run of rounds with no bid. `judged` (dispatcher.limits.record, given only with the switch on for the company):
 * the entry keeps it, and no earlier entry is dropped.
 */
export function logNoBid(w: World, c: Company, truck: Truck, cause: NoBidCause, judged?: Judged & { named?: NamedLoad }): void {
  const list = w.dispatchLog?.byCompany[c.id];
  // dispatcher.limits.record (ruling 5 rule 1): each round keeps its own entry, with what it was judged against.
  if (list && judged === undefined) {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i]!;
      if (e.truckId !== truck.id) continue;
      if (e.kind === "noBid") {
        list.splice(i, 1);
        break;
      }
      if (e.kind !== "passed" && e.kind !== "notice") break;
    }
  }
  logDispatch(w, c, judged === undefined ? { kind: "noBid", t: w.t, round: w.round, truckId: truck.id, ...cause } : { kind: "noBid", t: w.t, round: w.round, truckId: truck.id, ...cause, ...judged });
}

/**
 * Holds a company's list to logDays game days and logCapOf entries, the oldest dropped first, never an entry logKeeps
 * keeps: every entry older than logDays that is not kept goes, and then the oldest of the rest that are not kept until
 * the list is down to the cap (or only kept entries are left over it). logDispatch and pruneDispatchLog both use it.
 */
function trimLog(w: World, c: Company, list: StoredLogEntry[]): void {
  const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
  const cap = logCapOf(w, c);
  if (list.length <= cap && (list.length === 0 || list[0]!.t >= oldest)) return;
  let aged = 0;
  const free: number[] = []; // indexes of the entries that may go, oldest first
  for (let i = 0; i < list.length; i++) {
    if (logKeeps(w, c, list[i]!)) continue;
    free.push(i);
    if (list[i]!.t < oldest) aged++;
  }
  const drop = Math.min(free.length, Math.max(aged, list.length - cap));
  if (drop === 0) return;
  const gone = new Set(free.slice(0, drop));
  let j = 0;
  for (let i = 0; i < list.length; i++) if (!gone.has(i)) list[j++] = list[i]!;
  list.length = j;
}

/** Adds an entry to a human company's log, then holds the list to logDays and logCapOf (trimLog). */
export function logDispatch(w: World, c: Company, e: StoredLogEntry): void {
  const log = (w.dispatchLog ??= { byCompany: {} });
  const list = (log.byCompany[c.id] ??= []);
  list.push(e);
  trimLog(w, c, list);
}

/**
 * Once a game day (step.ts endOfDay): every company's list is held to logDays and logCapOf (trimLog; a fleet that shrank
 * too), and the log of a company that has left the market (retired, or no company) is deleted, as is an emptied one.
 * No-op without a log.
 */
export function pruneDispatchLog(w: World): void {
  const log = w.dispatchLog;
  if (!log) return;
  for (const key of Object.keys(log.byCompany)) {
    const id = Number(key);
    const c = w.companies[id - 1];
    const list = log.byCompany[id]!;
    if (!c || c.retiredDay !== undefined) {
      delete log.byCompany[id];
      continue;
    }
    trimLog(w, c, list);
    if (list.length === 0) delete log.byCompany[id];
  }
  // dispatcher.limits.record: the record and the tickets the same way (absent with the switch off).
  if (log.record) {
    for (const key of Object.keys(log.record)) {
      const id = Number(key);
      const c = w.companies[id - 1];
      const list = log.record[id]!;
      if (!c || c.retiredDay !== undefined) {
        delete log.record[id];
        continue;
      }
      trimRecord(w, c, list);
      if (list.length === 0) delete log.record[id];
    }
  }
  if (log.tickets) {
    const oldest = w.t - TICKET_KEEP_DAYS * w.cfg.time.gameMinutesPerDay;
    for (const key of Object.keys(log.tickets)) {
      const id = Number(key);
      const c = w.companies[id - 1];
      const list = log.tickets[id]!;
      const kept = !c || c.retiredDay !== undefined ? [] : list.filter((x) => x.t >= oldest);
      if (kept.length === 0) delete log.tickets[id];
      else if (kept.length < list.length) log.tickets[id] = kept;
    }
  }
}

// --- dispatcher.limits.record (the director's ruling 5 of 2026-12-11) ------------------------------------------------

/** Holds a company's record to logDays game days and logCapOf entries, the oldest dropped first. */
function trimRecord(w: World, c: Company, list: RecordEntry[]): void {
  const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
  let drop = 0;
  while (drop < list.length && list[drop]!.t < oldest) drop++;
  drop = Math.max(drop, list.length - logCapOf(w, c));
  if (drop > 0) list.splice(0, drop);
}

/** Adds an entry to a company's record (RecordEntry), then holds it to logDays and logCapOf. */
export function logRecord(w: World, c: Company, e: RecordEntry): void {
  const log = (w.dispatchLog ??= { byCompany: {} });
  const by = (log.record ??= {});
  const list = (by[c.id] ??= []);
  list.push(e);
  trimRecord(w, c, list);
}

/** For the page: a company's record (stops and rounds the empty-run order planned no run), oldest first, within logDays. */
export function dispatchRecordOf(w: World, companyId: number): readonly RecordEntry[] {
  const list = w.dispatchLog?.record?.[companyId];
  if (!list) return [];
  const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
  return list[0] !== undefined && list[0].t >= oldest ? list : list.filter((e) => e.t >= oldest);
}

/**
 * Rule 4: a stop just put on a truck (its stop minutes, Truck.breakdownMin, already added), for a company the switch binds:
 * the truck keeps its cause, the minute `at` it began, the minute it is expected to end (`at` plus the stop minutes
 * now) and the town it stands nearest (`near`, risk.ts townNear), and the record keeps the stop as it began. A stop added
 * to one under way takes the newest cause, the end counted over both. Does nothing for any other company, and reads
 * nothing past the company.
 */
export function noteStop(w: World, truck: Truck, cause: StopCause, near: (w: World, truck: Truck) => number, at: number = w.t): void {
  if (truck.companyId === 0 || !(truck.breakdownMin > 0)) return;
  const c = w.companies[truck.companyId - 1];
  if (!c || !recordOn(w, c)) return;
  const place = near(w, truck);
  const endT = at + truck.breakdownMin;
  truck.stop = { cause, sinceT: at, endT, place };
  logRecord(w, c, { kind: "stop", t: at, truckId: truck.id, cause, endT, place });
}

/** For the page: a truck's stop while it lasts (Truck.stop while its stop minutes run), or null. */
export function stopOf(_w: World, truck: Truck): NonNullable<Truck["stop"]> | null {
  return truck.stop !== undefined && truck.breakdownMin > 0 ? truck.stop : null;
}

/** Takes a truck's stop record away (its stop minutes ran out or were cleared). A no-op without one. */
export function clearStop(truck: Truck): void {
  if (truck.stop !== undefined) delete truck.stop;
}

/**
 * Rule 6: a shoulder ticket just charged to a truck, for a company the switch binds: the minute, the truck, the town it
 * stands nearest (`near`, risk.ts townNear) and the sum, kept TICKET_KEEP_DAYS game days. Whether the owner has opened
 * it is the page's. Does nothing for any other company.
 */
export function noteTicket(w: World, c: Company, truck: Truck, fd: number, near: (w: World, truck: Truck) => number): void {
  if (!recordOn(w, c)) return;
  const log = (w.dispatchLog ??= { byCompany: {} });
  const by = (log.tickets ??= {});
  (by[c.id] ??= []).push({ t: w.t, truckId: truck.id, place: near(w, truck), fd });
}

/** For the page: a company's shoulder tickets (rule 6), oldest first, within TICKET_KEEP_DAYS game days. */
export function ticketsOf(w: World, companyId: number): readonly ShoulderTicket[] {
  const list = w.dispatchLog?.tickets?.[companyId];
  if (!list) return [];
  const oldest = w.t - TICKET_KEEP_DAYS * w.cfg.time.gameMinutesPerDay;
  return list[0] !== undefined && list[0].t >= oldest ? list : list.filter((x) => x.t >= oldest);
}

/**
 * Priced figures for the log; `profitFd` and `creditFd` (standingOrders.ts pricedAt for the entry's truck) when the caller
 * gives them.
 */
export const figures = (rate: number, breakEven: number, miles: number, at?: { profitFd: number; creditFd: number | null }): Priced =>
  at === undefined ? { rate, breakEven, netFd: (rate - breakEven) * miles } : { rate, breakEven, netFd: (rate - breakEven) * miles, profitFd: at.profitFd, creditFd: at.creditFd };

/** A load's lane for a log entry. */
export const laneOf = (l: Pick<Load, "originPlace" | "destPlace">): { fromPlace: number; toPlace: number } => ({ fromPlace: l.originPlace, toPlace: l.destPlace });

/**
 * board.ts runBoardRound, after the clearing: this round's pending bids of a company take their result. A lost bid names
 * the carrier that took the load, its name now, its rate, and what beat the bid (`why`, board.ts lostBidWhy).
 */
export function settleLoggedBids(w: World, c: Company, why?: (load: Load, truckId: number, rate: number) => LostBidWhy | null): void {
  const list = w.dispatchLog?.byCompany[c.id];
  if (!list) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i]!;
    if (e.kind !== "bid") continue;
    if (e.round !== w.round || e.result !== "pending") break;
    const load = w.loads.get(e.loadId);
    if (load && load.status !== "open" && load.carrierId === c.id && load.truckId === e.truckId) e.result = "won";
    else {
      e.result = "lost";
      if (load && load.status !== "open" && load.carrierId !== null) {
        e.lostTo = { companyId: load.carrierId, rate: load.clearedRate, name: w.companies[load.carrierId - 1]?.name ?? "", why: why ? why(load, e.truckId, e.rate) : null };
      }
    }
  }
}

/**
 * A company's dispatcher log for the page, oldest first, within logDays, without the rounds' no-bid entries (NoBidEntry;
 * dispatchLogWithNoBids gives them). Empty for an AI company or with the switch off.
 */
export function dispatchLogOf(w: World, companyId: number): readonly DispatchLogEntry[] {
  return dispatchLogWithNoBids(w, companyId).filter((e): e is DispatchLogEntry => e.kind !== "noBid");
}

/** dispatchLogOf with the rounds' no-bid entries (NoBidEntry) in their places, oldest first, within logDays. */
export function dispatchLogWithNoBids(w: World, companyId: number): readonly StoredLogEntry[] {
  const list = w.dispatchLog?.byCompany[companyId];
  if (!list) return [];
  const oldest = w.t - w.cfg.dispatcher.limits.logDays * w.cfg.time.gameMinutesPerDay;
  return list[0] !== undefined && list[0].t >= oldest ? list : list.filter((e) => e.t >= oldest);
}

/** Whether a company's log already holds a pass this round for this truck and load (read over the round's own entries). */
export function passedThisRound(w: World, c: Company, truckId: number, loadId: number): boolean {
  const list = w.dispatchLog?.byCompany[c.id];
  if (!list) return false;
  const since = w.t - w.cfg.time.gameMinutesPerDay / w.cfg.time.boardRoundHours.length;
  for (let i = list.length - 1; i >= 0 && list[i]!.t >= since; i--) {
    const e = list[i]!;
    if (e.kind === "passed" && e.round === w.round && e.truckId === truckId && e.loadId === loadId) return true;
  }
  return false;
}

/** A truck's lost bid as the page names it: when, the load and its lane, the bid's rate, and who took the load at what and why. */
export interface LostBid {
  t: number;
  loadId: number;
  fromPlace: number | null;
  toPlace: number | null;
  rate: number;
  /** The carrier that took the load, its name when the round cleared, its rate, and what beat the bid when it bid more (null otherwise). Null when nobody took it. */
  winner: { companyId: number; name: string; rate: number; why: LostBidWhy | null } | null;
}

/**
 * For the page: the truck's newest lost bid since it last had a load (the idle clock, sitSince), from the company's log;
 * null with none.
 */
export function lastLostBid(w: World, truck: Truck): LostBid | null {
  const log = dispatchLogOf(w, truck.companyId);
  const since = sitSince(truck);
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i]!;
    if (e.t < since) break;
    if (e.kind !== "bid" || e.truckId !== truck.id || e.result !== "lost") continue;
    const winner = e.lostTo ? { companyId: e.lostTo.companyId, name: e.lostTo.name ?? w.companies[e.lostTo.companyId - 1]?.name ?? "", rate: e.lostTo.rate, why: e.lostTo.why ?? null } : null;
    return { t: e.t, loadId: e.loadId, fromPlace: e.fromPlace ?? null, toPlace: e.toPlace ?? null, rate: e.rate, winner };
  }
  return null;
}

import { cycleLimitMin, drivingLimitMin, dutyResetAt, ordersWaitForHand, emptyRunArrival, emptyRunCost, fuelPrice, legRoute, legMile, mphFor, planNight, settlementShare, tripCost, type Company, type GameEvent, type Load, type Receivable, type Truck, type World, ownerDrawFd } from "@lanes/engine";
import { DELIVERED, DISPATCHER, MOVE } from "./copy.js";
import { PENDING } from "./copy-pending.js";
import { whenAt } from "./windowsui.js";
import { calendarDate, shortDate } from "./format.js";

/**
 * A truck on the road, as the Truck tab shows it (specs/first-ten-minutes.md, S6–S7), read without touching the
 * world: the client must never change what it reads, or the live world forks between pages.
 */

const MIN_PER_HOUR = 60;

/**
 * Driving minutes left in the truck's duty day. The engine's drivingMinutesLeft (trips.ts) also opens the next duty
 * day when the last one has run out, which writes to the truck, so the screen reads this copy of its arithmetic.
 */
export function drivingLeftMin(w: World, t: Truck, c: Company): number {
  const limit = drivingLimitMin(w, t, c);
  const reset = dutyResetAt(w, t);
  const expired = reset === null || w.t >= reset;
  return Math.max(0, expired ? limit : limit - t.shiftDrivenMin);
}

/** The road's pace for this truck on its leg (the route's miles over its hours, then the driver and the speed policy). */
function legMph(w: World, t: Truck, c: Company): number {
  const r = legRoute(w, t);
  return mphFor(w, t, c, r && r.hours > 0 ? r.miles / r.hours : w.cfg.hos.avgMph);
}

/**
 * When the truck should reach the end of its leg: the miles left at its pace, with a night off for every day of
 * driving the hours don't cover. A forecast: the grades, the docks and the weather can move it.
 */
export function etaMin(w: World, t: Truck, c: Company): number {
  const mph = legMph(w, t, c);
  if (mph <= 0) return w.t;
  return drive(w, t, c, w.t + (t.pauseMin ?? 0), drivingLeftMin(w, t, c), (t.remainingMi / mph) * MIN_PER_HOUR, mph)[0];
}

/**
 * From `at`, with `today` driving minutes left in the duty day, `left` minutes of driving at `mph`: when it ends, and
 * what's left of that day. R12's stops count, as the engine runs them: the rest between days (hos.restHours, or the rest
 * of the 24 hours), a break in each long day, and a fuel stop every fuel.stopEveryMi.
 */
function drive(w: World, t: Truck, c: Company, at: number, today: number, left: number, mph = w.cfg.hos.avgMph): [number, number] {
  const { hos, fuel } = w.cfg;
  const full = drivingLimitMin(w, t, c);
  const off = hos.restHours > 0 ? hos.restHours * MIN_PER_HOUR : (24 - hos.drivingHoursPerDay) * MIN_PER_HOUR;
  const breakAfter = hos.breakAfterHours * MIN_PER_HOUR;
  const pauses = (drivenToday: number, driven: number) =>
    (hos.breakMinutes > 0 && drivenToday > breakAfter ? hos.breakMinutes : 0) + (fuel.stopEveryMi > 0 ? Math.floor(((driven / MIN_PER_HOUR) * mph) / fuel.stopEveryMi) * fuel.stopMinutes : 0);
  while (left > today + 1e-6) {
    at += today + pauses(today, today) + off;
    left -= today;
    today = full;
  }
  return [at + left + pauses(full - today + left, left), today - left];
}

/**
 * When the load should reach its delivery, whatever the truck is doing now (QA row 18: one ETA, the board's busy line
 * and the Truck card alike): rolling, the leg's ETA; on its way to the pickup, that ETA, the dock's average loading time,
 * then the loaded miles at the same pace and nights; loading, the dock time left, then the same; unloading, now.
 */
export function deliveryEtaMin(w: World, t: Truck, c: Company, l: Load): number {
  if (t.status === "loaded") return etaMin(w, t, c);
  if (t.status === "unloading") return w.t;
  const [lo, hi] = w.cfg.dwell.loadMinutes;
  const dwell = (lo + hi) / 2;
  const mph = mphFor(w, t, c, w.cfg.hos.avgMph);
  const loadedMin = mph > 0 ? (l.miles / mph) * MIN_PER_HOUR : 0;
  if (t.status === "toPickup") {
    const legMphNow = legMph(w, t, c);
    const [atPickup, todayLeft] = legMphNow > 0 ? drive(w, t, c, w.t, drivingLeftMin(w, t, c), (t.remainingMi / legMphNow) * MIN_PER_HOUR) : [w.t, drivingLeftMin(w, t, c)];
    return drive(w, t, c, atPickup + dwell, todayLeft, loadedMin)[0];
  }
  return drive(w, t, c, w.t + (t.status === "loading" ? t.dwellMin : dwell), drivingLeftMin(w, t, c), loadedMin)[0];
}

/** Where tonight's stop is planned, or null when the leg ends within today's hours. */
export type NightStop = { kind: "site"; siteId: number; lat: number; lon: number } | { kind: "town"; place: number } | { kind: "townNear"; maxMi: number | null } | { kind: "shoulder" } | null;

/**
 * Tonight's planned stop (engineering's answer to the spec's question, read-only): the engine's own planNight
 * (sites.ts), asked with the whole of today's reach, names the last site with room the hours still reach. None in
 * reach means the shoulder. It is "planned": sites fill and the pace changes.
 */
export function nightStop(w: World, t: Truck, c: Company): NightStop {
  if (t.status !== "loaded" && t.status !== "toPickup" && t.status !== "repositioning") return null;
  const route = legRoute(w, t);
  if (!route) return null;
  const reach = (drivingLeftMin(w, t, c) / MIN_PER_HOUR) * legMph(w, t, c);
  if (t.remainingMi <= reach + 1e-9) return null;
  const mile = planNight(w, t, route, legMile(t), reach, reach);
  if (mile === null) {
    // businesses.parking.stopInTown with "town" chosen (trips.ts moveTrucks): at a leg's start with less than a full day's
    // hours and no site with room in reach, the truck sleeps in the town it stands in (client batch 4: else the shoulder
    // line is false while the switch is on). Midway along a leg it can only reach the shoulder, as before.
    const k = w.cfg.businesses;
    const inTown = k.enabled && k.parking.stopInTown && c.nightStop === "town" && (t.townNight === true || (legMile(t) <= 1e-6 && drivingLeftMin(w, t, c) < drivingLimitMin(w, t, c) - 1e-6));
    if (inTown) return { kind: "town", place: t.place };
    // Client batch X (QA's 0.25.0 replay, fail 5): businesses.parking.stopInTownMidLeg. Midway the engine picks the town at
    // the night itself, from where the hours run out (trips.ts nightInTown, the nearest town within parking.stopInTownMaxMi,
    // else the shoulder); it plans none ahead. So the line says that rule, not a town the engine hasn't chosen.
    if (k.enabled && k.parking.stopInTown && k.parking.stopInTownMidLeg && c.nightStop === "town") return { kind: "townNear", maxMi: k.parking.stopInTownMaxMi ?? null };
    return k.enabled ? { kind: "shoulder" } : null;
  }
  let best: { id: number; lat: number; lon: number; d: number } | null = null;
  for (const s of w.sites) {
    // The site at that mile of the route: the one the planner chose, found by its place along the leg.
    const d = Math.abs(siteMile(w, route, s.id) - mile);
    if (d < (best?.d ?? 2)) best = { id: s.id, lat: s.lat, lon: s.lon, d };
  }
  return best ? { kind: "site", siteId: best.id, lat: best.lat, lon: best.lon } : { kind: "shoulder" };
}
/**
 * Page batch P11, item 4: whether the truck card's shoulder line points to the night-stop tick: the choice offered
 * (businesses.parking.stopInTown), not chosen, and the page's own reading (nightStop, with "town" chosen) not the shoulder
 * again tonight. Without stopInTownMidLeg a truck midway along its leg can only reach the shoulder whatever is ticked, so
 * the pointer is left out then; with it, the engine picks the town at the night itself, which the page can't tell, so the
 * pointer stands (its words promise only "when one is in reach").
 */
export function shoulderPointerShown(w: World, t: Truck, c: Company): boolean {
  const k = w.cfg.businesses;
  if (!k.enabled || !k.parking.stopInTown || c.nightStop === "town") return false;
  const ticked = nightStop(w, t, { ...c, nightStop: "town" });
  return ticked !== null && ticked.kind !== "shoulder";
}

/**
 * Page batch P17, item 4: the engine's shoulder ticket (sites.ts, a notice whose words are the engine's and stay as they
 * are), with the page's pointer to the night-stop tick after it (shoulderPointer) where the choice is offered
 * (businesses.parking.stopInTown), not already ticked, and the form that holds the tick is on screen (ui/panels/Dispatcher.tsx
 * shows it, outside More rules, whenever the orders do not wait for the first bid by hand: standingOrders.ts
 * ordersWaitForHand). The tick is read by the night's stop (trips.ts, Company.nightStop) with the dispatcher on or off.
 */
/**
 * Page batch P17, item 13(b) (ui/panels/Fleet.tsx HoursLines, "Driving N h of 11 today"): the day's driving minutes as the
 * planner reads them (windows.ts Run.start): once the duty day's reset has passed (trips.ts dutyResetAt) a fresh day, 0,
 * though the engine clears Truck.shiftDrivenMin only when the truck next drives.
 */
export function dayDrivenMin(w: World, t: Truck): number {
  const reset = dutyResetAt(w, t);
  return reset === null || w.t >= reset ? 0 : t.shiftDrivenMin;
}

export function ticketWithPointer(w: World, c: Company | null | undefined, text: string): string {
  if (!c || !/^Truck \d+: ticketed \d+ FD for shutting down on the shoulder/.test(text)) return text;
  const k = w.cfg.businesses;
  if (!k.enabled || !k.parking.stopInTown || c.nightStop === "town" || ordersWaitForHand(w, c)) return text;
  return `${text} ${PENDING.shoulderPointer(PENDING.nightStopSwitchName, DISPATCHER.title, DISPATCHER.moreRules)}`;
}

function siteMile(w: World, route: NonNullable<ReturnType<typeof legRoute>>, siteId: number): number {
  const s = w.sites[siteId - 1]!;
  for (let i = 0; i < route.edges.length; i++) {
    const signed = route.edges[i]!;
    if ((signed >= 0 ? signed : -signed - 1) !== s.edge) continue;
    const { e, forward } = w.net.roads.edgeOf(signed);
    return route.cum[i]! + (forward ? s.frac : 1 - s.frac) * e.miles;
  }
  return Infinity;
}

/** The nearest named place to a point, for "near Amarillo". */
export function nearestPlace(w: World, lat: number, lon: number): string {
  let best = "";
  let bd = Infinity;
  for (const p of w.net.places) {
    const d = (p.lat - lat) ** 2 + ((p.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    if (d < bd) {
      bd = d;
      best = p.name;
    }
  }
  return best;
}

/** What the truck looked like on the screen's last look before a delivery: its empty miles on the trip and its deposit. */
export interface TruckBefore {
  emptyMi: number;
  depositFd: number;
}

export interface PayLine {
  load: number;
  /** token.settlementFee on what the load paid (0 off). */
  settlement: number;
  fuel: number;
  tolls: number;
  driver: number;
  upkeep: number;
  lessor: number;
  held: number;
  /** The owner's draw the company kept on this load (Jeff, 2026-11-04), inside `yours`. */
  draw: number;
  /** Detention the poster paid with the load (cfg.detention), and its hours at each stop; inside `yours`. */
  detention: number;
  detentionAt: { pickupH: number; deliveryH: number };
  yours: number;
  /**
   * dispatcher.limits.rentCredit: the part of the lessor's share the week's minimum rent would have billed anyway (the
   * delivered event's rentOwedFd), present only above 0. The pay card adds it back above the profit and takes it off again
   * below the draw, so it moves no total.
   */
  rent?: number;
}

/**
 * S7's pay line, one row each, summing to what reached the company. The paid amount, the lessor's share and the
 * deposit held are exact; the trip's cost is the engine's total, split into fuel, tolls, the driver's pay and upkeep
 * in the proportions of the same trip arithmetic the break-even uses (economics.ts tripCost), so the card and the chip
 * tell one story.
 */
export function payLine(w: World, t: Truck, load: Load, grossFd: number, costFd: number, before: TruckBefore, rentOwedFd?: number): PayLine {
  const leased = t.lease !== "owned";
  const lessor = leased ? grossFd * w.cfg.costs.npcLeaseShareOfGross : 0;
  const held = Math.max(0, (t.depositFd ?? 0) - before.depositFd);
  // token.settlementFee: charged on what the load paid (engine settlement.ts), inside the engine's cost; its own line.
  const settlement = Math.min(Math.max(0, costFd - lessor), grossFd * settlementShare(w.cfg));
  const trip = Math.max(0, costFd - lessor - settlement);
  const fuel = fuelPrice(w);
  const c = tripCost(w.cfg, t, fuel, before.emptyMi + load.miles, load.miles);
  const tr = w.cfg.roads.terrain;
  const lane = w.net.lanes[load.laneId];
  const climb = tr.enabled && lane ? tr.fuelGalPerClimbM * lane.climbM * fuel : 0;
  // The owner's draw stays with the company (ownerDrawFd): the engine's cost leaves it out, so the split does too, and "yours" carries it.
  const draw = Math.min(c.wages, ownerDrawFd(w, t, before.emptyMi + load.miles));
  const parts = { fuel: c.fuel + climb, tolls: load.routeTollFd, driver: c.wages - draw, upkeep: c.maintenance };
  const sum = parts.fuel + parts.tolls + parts.driver + parts.upkeep;
  const k = sum > 0 ? trip / sum : 0;
  return {
    load: grossFd,
    fuel: parts.fuel * k,
    tolls: parts.tolls * k,
    driver: parts.driver * k,
    upkeep: parts.upkeep * k,
    lessor,
    settlement,
    held,
    draw,
    detention: load.detention?.fd ?? 0,
    detentionAt: { pickupH: load.detention?.pickupH ?? 0, deliveryH: load.detention?.deliveryH ?? 0 },
    yours: grossFd - costFd - held + (load.detention?.fd ?? 0),
    // The rent the load paid that was owed anyway (the settlement's own figure), never more than the lessor's share.
    ...(rentOwedFd !== undefined && rentOwedFd > 0 ? { rent: Math.min(rentOwedFd, lessor) } : {}),
  };
}

/** A company's last delivered load as its pay card read it: where from and to, the day, and the card's line. */
export interface LastSettled {
  from: string;
  to: string;
  day: number;
  line: PayLine;
  /** Page batch P15, item 2: the quick-pay or factor fee on the load (payTermsAt), which the pay card's cash takes off. */
  fee?: { kind: "quick" | "factor"; fd: number } | null;
}
const LAST = new Map<string, LastSettled>();
/**
 * Keeps the last delivered load's pay line per world and company (onboard.ts worldScope), for the guide's costs step in the
 * first month (the director's ruling on the player round of 2026-11-24, item 8). The page notes it as each delivery comes,
 * a replay's included, so a reload finds it again.
 */
export const noteSettled = (scope: string, x: LastSettled): void => void LAST.set(scope, x);
export const lastSettled = (scope: string): LastSettled | null => LAST.get(scope) ?? null;

/**
 * The load's profit as the board's chip counts it (board.ts chipPair: the first figure, the profit; "cash" is that less the
 * hold toward a truck of your own, plus the owner's draw, which is "Yours" here). The player round of 2026-11-24 (10a):
 * "+1,285" on the board read as the "Yours 937" of the pay card; the card now gives the profit too, labelled as the chip's.
 */
export const payProfit = (l: Pick<PayLine, "yours" | "held" | "draw" | "rent">): number => l.yours + l.held - l.draw + (l.rent ?? 0);
/**
 * A pay line in whole FD whose rows add to the FD: each figure rounded on its own, and the rounding's remainder (a few
 * FD at most) put on the largest cost, so the load and detention less the costs and the hold is what reached the
 * company. The lessor's share and the settlement fee are named on the card as shares of the load, so each reads that
 * share of the load's whole figure (822 at 25% is 206) and never carries the remainder: it goes on the largest of the
 * other costs (QA's replay of 0.26.0: a row of 207 beside its own "822 × 25% = 206"). The pay card and the guide's costs
 * step both read it, so they give one set of figures.
 */
export function wholeLine(l: PayLine): PayLine {
  const r = (x: number) => Math.round(x || 0);
  const load = r(l.load);
  const share = (x: number) => (l.load > 0 ? r(load * (x / l.load)) : r(x));
  const out: PayLine = { ...l, load, detention: r(l.detention), fuel: r(l.fuel), lessor: share(l.lessor), upkeep: r(l.upkeep), driver: r(l.driver), tolls: r(l.tolls), settlement: share(l.settlement), held: r(l.held), draw: r(l.draw), yours: r(l.yours) };
  const costs = ["fuel", "lessor", "upkeep", "driver", "tolls", "settlement"] as const;
  const off = out.load + out.detention - out.held - out.yours - costs.reduce((a, k) => a + out[k], 0);
  // A line with none of the other costs (no real haul has one) keeps the old rule, so the rows still add.
  const plain = (["fuel", "upkeep", "driver", "tolls"] as const).filter((k) => out[k] > 0);
  const pool: readonly (typeof costs)[number][] = plain.length ? plain : costs;
  const big = pool.reduce((a, k) => (out[k] > out[a] ? k : a));
  out[big] += off;
  // dispatcher.limits.rentCredit's rows (added back above the profit, taken off below the draw) move no total, so they
  // take no remainder: the whole share's figure when the rent is the whole share, else its own, never over the lessor's row.
  if (l.rent !== undefined) out.rent = Math.abs(l.rent - l.lessor) < 1e-6 ? out.lessor : Math.min(out.lessor, r(l.rent));
  return out;
}

/**
 * The limits' pay card's lessor row from a whole line (page batch P7, item 1; P8, item 1). `share`, the lessor's whole share,
 * as wholeLine reads it (its share of the load's whole figure, never the rounding remainder), named in the row's words;
 * `minimum`, the part of it that paid the week's lease minimum (with the credit counted, `minimum` true), or null when no
 * part did (under 0.5 FD); `counted`, the row's figure, the share past that part (the whole share when none), which is
 * what Profit counts, so the card's rows add to Profit as before. A row with a plus is money that came in: the minimum's
 * part is a note under the row, with no figure.
 */
export function lessorRowsOf(l: PayLine, minimum: boolean): { share: number; minimum: number | null; counted: number } {
  const rent = minimum ? l.rent ?? 0 : 0;
  const part = l.lessor >= 0.5 && rent >= 0.5 ? rent : null;
  return { share: l.lessor, minimum: part, counted: l.lessor - (part ?? 0) };
}

/**
 * What a delivery put in cash, as the limits' pay card's cash line gives it (ui/panels/Rolling.tsx ProfitCard: Profit,
 * plus your pay, less the hold, the minimum's part and any fee, whose sum is the whole line's Yours less the fee), and the
 * hold toward the owner's own truck, in whole FD (page batch P1, D3: the toast and the Today line).
 */
export function deliveredCash(line: PayLine, fee: { fd: number } | null): { cash: number; held: number } {
  const l = wholeLine(line);
  return { cash: l.yours - Math.round(fee?.fd ?? 0), held: l.held };
}

/**
 * How a delivered load is paid, from the settlement's true terms (diary 2, row 7): the lessor on delivery; quick pay today
 * less its fee; the factor today less its rate; else the invoice's due day. `fresh` is the invoice this delivery raised.
 */
export function paidLine(w: World, c: Company, truck: Truck, fresh: Receivable | undefined): string {
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  if (truck.lease === "npc" || (!fresh && c.payTerms !== "quick")) return DELIVERED.paidToday;
  if (!fresh) return DELIVERED.paidQuick(pct(w.cfg.token.payment.quickPayPct));
  if (fresh.holder !== c.id) return DELIVERED.paidFactor(pct(c.factoring?.rate ?? w.cfg.token.payment.factoring.discountNpc));
  return DELIVERED.due(shortDate(fresh.dueDay));
}

/**
 * The pay card's cash line terms with the limits on (the director's ruling 1 of 2026-12-08, rule 4), on paidLine's terms:
 * the fee taken from the pay as it lands (quick pay's, or the factor's rate as paidLine names it) and the day it lands
 * when not today (null: today).
 */
export function payTermsAt(w: World, c: Company, truck: Truck, fresh: Receivable | undefined, grossFd: number): { fee: { kind: "quick" | "factor"; fd: number } | null; when: string | null } {
  if (truck.lease === "npc" || (!fresh && c.payTerms !== "quick")) return { fee: null, when: null };
  if (!fresh) return { fee: { kind: "quick", fd: grossFd * w.cfg.token.payment.quickPayPct }, when: null };
  if (fresh.holder !== c.id) return { fee: { kind: "factor", fd: grossFd * (c.factoring?.rate ?? w.cfg.token.payment.factoring.discountNpc) }, when: null };
  return { fee: null, when: shortDate(fresh.dueDay) };
}

/** An empty run's figures as the page shows them (emptyRun). */
export interface EmptyRun {
  mi: string;
  /** The figure the page shows for the run, whole FD: `runFd`'s. */
  fd: string;
  /** The driving time ("8 h"), and with the limits on and the arrival known, when it arrives ("8 h driving, arrives Wed 06:00"). */
  time: string;
  /**
   * The run's figure: with the limits on (dispatcher.limits.enabled; page batch P2, G2) what it takes from cash (trips.ts
   * emptyRunCost cashFd), said "from cash"; off, the run's cost as before (costFd). Every caller reads this one.
   */
  runFd: number;
  /** Whether `runFd` is the cash figure (the lines then say "from cash"). */
  cash: boolean;
  costFd: number;
  cashFd: number;
  /** The engine's parts of costFd (fuel, the driver's pay in full, tolls), and the owner's own pay for the miles inside it. */
  parts: { fuel: number; wages: number; tolls: number };
  drawFd: number;
  /** With the limits on, the game minute it arrives (truckSits.ts emptyRunArrival's plan: the legal hours and rest); else null. */
  arriveT: number | null;
}

/**
 * An empty run's price before the tap (R24): the engine's own figures (trips.ts emptyRunCost: from where the truck stands,
 * the run the engine drives, a truck running empty turned from the town nearest its point on the leg), so a card, a
 * notice and the dispatcher's run never disagree; and its time at the nominal pace and the day's driving hours. With the
 * limits on (page batch P2, G2 and G8): the figure is what the run takes from cash (cashFd: fuel, maintenance, the
 * driver's pay less the owner's own, tolls), and the time gives the arrival by the driver's legal hours and rest
 * (truckSits.ts emptyRunArrival), for an idle truck's run from where it stands.
 */
export function emptyRun(w: World, t: Truck, fromHub: number, toHub: number): EmptyRun {
  const r = emptyRunCost(w, t, fromHub, toHub);
  const days = r.hours / w.cfg.hos.drivingHoursPerDay;
  const cash = w.cfg.dispatcher.limits.enabled;
  const runFd = cash ? r.cashFd : r.costFd;
  // The arrival only for an idle truck: emptyRunArrival plans any other truck from where it is free, not from a turn now.
  const arriveT = cash && fromHub === t.hub && t.status === "idle" ? emptyRunArrival(w, t, toHub) : null;
  // Beside the arrival the driving hours are rounded, not rounded up, so "7 h driving" never sits over a 6 h 22 m run.
  const hours = arriveT === null ? Math.ceil(r.hours) : Math.round(r.hours);
  const driving = MOVE.time(days < 1 ? 0 : Math.ceil(days), Math.max(1, hours));
  return {
    runFd,
    cash,
    costFd: r.costFd,
    cashFd: r.cashFd,
    parts: r.parts,
    drawFd: Math.min(r.parts.wages, ownerDrawFd(w, t, r.mi)),
    arriveT,
    mi: Math.round(r.mi).toLocaleString("en-US"),
    fd: Math.round(runFd).toLocaleString("en-US"),
    time: arriveT === null ? driving : PENDING.runArrives(driving, whenAt(w, arriveT)),
  };
}

/**
 * When a truck on the road is off duty until (R12's clocks on the card), or null while it can drive. Client batch X (QA's
 * 0.25.0 replay, fail 8): only while the day's hours are spent (the truck's own limit: a team's, a town night's or an early
 * stop's, trips.ts), or the week's. The rest site alone isn't enough: a night that ends inside an hour keeps its space
 * until the next hour's start (trips.ts moveTrucks), so for that hour the truck drove on under "Resting until" the next
 * night's reset.
 */
export function restingUntil(w: World, t: Truck, c: Company): number | null {
  const resetAt = dutyResetAt(w, t);
  if (resetAt === null || resetAt <= w.t) return null;
  const daySpent = t.shiftDrivenMin >= drivingLimitMin(w, t, c) - 1e-6;
  const weekSpent = w.cfg.hos.cycleHours > 0 && t.cycleMin !== undefined && t.cycleMin >= cycleLimitMin(w, t) - 1e-6;
  return daySpent || weekSpent ? resetAt : null;
}

// --- Page batch P18, item 5: why a truck stands stopped on the road ---------------------------------------------------------

/**
 * What set a truck's stop minutes (Truck.breakdownMin, which the engine keeps with no cause): a breakdown (trips.ts breakDown,
 * the "breakdown" event), a pass closed by weather (trips.ts beginLeg's notice), an inspection's out-of-service order
 * (safety.ts, its notice), or the police report after a theft (risk.ts, its notice). The newest event's cause for the truck,
 * read from the engine's own events as they come (main.tsx onEvent). Page memory by world, never on it: a reload loses it,
 * and the card then says only that the truck is stopped, with the hours left.
 */
export type HoldCause = "breakdown" | "weather" | "oos" | "police";
const HOLDS = new WeakMap<World, Map<number, HoldCause>>();
export function noteHold(w: World, e: GameEvent): void {
  let truckId = 0;
  let cause: HoldCause | null = null;
  if (e.kind === "breakdown") {
    truckId = e.truckId;
    cause = "breakdown";
  } else if (e.kind === "notice" && e.truckId) {
    truckId = e.truckId;
    // The engine's own notice words for each (trips.ts beginLeg, safety.ts, risk.ts).
    cause = e.text.includes("the pass is closed by weather") ? "weather" : e.text.includes("out of service until repaired") ? "oos" : e.text.includes("the load was stolen overnight") ? "police" : null;
  }
  if (!cause || !truckId) return;
  let m = HOLDS.get(w);
  if (!m) HOLDS.set(w, (m = new Map()));
  m.set(truckId, cause);
}
/** The cause of a truck's stop now (noteHold), or null when it has none or the page did not see it set. */
export function holdOf(w: World, t: Truck): HoldCause | null {
  if (!(t.breakdownMin > 0)) return null;
  return HOLDS.get(w)?.get(t.id) ?? null;
}
/** Tests: the page's memory of the causes goes, as on a reload. */
export const forgetHolds = (w: World): void => void HOLDS.delete(w);
/** The truck card's words for a stop: its cause where the page saw it set, and the hours left the engine holds. */
export function holdWords(w: World, t: Truck): string | null {
  if (!(t.breakdownMin > 0)) return null;
  return PENDING.holdWords(holdOf(w, t), Math.max(1, Math.ceil(t.breakdownMin / 60)));
}
/**
 * Whether Needs you counts the stop: not a pass closed by weather nor a police report, which nothing the player does moves;
 * a breakdown or an out-of-service order, and a stop whose cause the page did not see (after a reload), as before.
 */
export const holdNeeds = (w: World, t: Truck): boolean => {
  const h = holdOf(w, t);
  return h !== "weather" && h !== "police";
};

// --- Page batch P18, item 4: a night on the shoulder, held in Needs you ----------------------------------------------------

/**
 * The shoulder tickets the page saw come in (the engine's notice, sites.ts: "Truck N: ticketed F FD for shutting down on the
 * shoulder"), per company, and the minute of the newest one the owner let pass (Leave it off). The engine keeps no flag for
 * a ticket seen, so this is page memory by world, never on it: a reload loses the list and the minute, and the card comes
 * back only with the next ticket.
 */
type Ticket = { t: number; truckId: number; fd: number };
const TICKETS = new WeakMap<World, Map<number, { list: Ticket[]; seenT: number }>>();
const TICKET_TEXT = /^Truck \d+: ticketed (\d+) FD for shutting down on the shoulder/;
export function noteShoulder(w: World, e: GameEvent): void {
  if (e.kind !== "notice" || !e.truckId || e.companyId === undefined) return;
  const m = TICKET_TEXT.exec(e.text);
  if (!m) return;
  let by = TICKETS.get(w);
  if (!by) TICKETS.set(w, (by = new Map()));
  const rec = by.get(e.companyId) ?? { list: [], seenT: -1 };
  rec.list.push({ t: w.t, truckId: e.truckId, fd: Number(m[1]) });
  // Kept for the month the card counts: 40 days.
  rec.list = rec.list.filter((x) => x.t >= w.t - 40 * w.cfg.time.gameMinutesPerDay);
  by.set(e.companyId, rec);
}
/**
 * Needs you's ticket card: the newest ticket after the last one let pass, with the count and sum of the tickets in its
 * calendar month, while the night-stop choice is offered (businesses.parking.stopInTown) and not ticked. Null otherwise.
 */
export function shoulderNeedOf(w: World, c: Company): { t: number; truckId: number; fd: number; count: number; sumFd: number } | null {
  const k = w.cfg.businesses;
  if (!k.enabled || !k.parking.stopInTown || c.nightStop === "town") return null;
  const rec = TICKETS.get(w)?.get(c.id);
  const last = rec?.list[rec.list.length - 1];
  if (!rec || !last || last.t <= rec.seenT) return null;
  const D = w.cfg.time.gameMinutesPerDay;
  const month = calendarDate(Math.floor(last.t / D)).month;
  const same = rec.list.filter((x) => calendarDate(Math.floor(x.t / D)).month === month && last.t - x.t < 32 * D);
  return { ...last, count: same.length, sumFd: same.reduce((a, x) => a + x.fd, 0) };
}
/** "Leave it off": the card goes until the next ticket. */
export function letShoulderPass(w: World, c: Company): void {
  const rec = TICKETS.get(w)?.get(c.id);
  if (rec) rec.seenT = rec.list[rec.list.length - 1]?.t ?? w.t;
}
/** Tests: the page's memory of tickets goes, as on a reload. */
export const forgetTickets = (w: World): void => void TICKETS.delete(w);

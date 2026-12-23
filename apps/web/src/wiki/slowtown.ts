import type { EconomyConfig, Equipment } from "@lanes/config";
import {
  backhaulFloorOf,
  basisFloor,
  cashBreakEven,
  cashCostsFd,
  emptyRunCost,
  EQUIPMENT,
  expectedReloadDeadheadMi,
  expectedWaitDays,
  floorRate,
  grossKept,
  loadCash,
  loadHaul,
  placeOfHub,
  reloadFactor,
  reloadGrade,
  reloadOdds,
  trueBreakEven,
  type Company,
  type Load,
  type Truck,
  type World,
} from "@lanes/engine";
import { newOwnerDispatch } from "../breakeven.js";
import { enginePay } from "./kit.js";

/**
 * Docs batch W90: the worked example of a slow town, shared by the wiki's "Headhauls, backhauls and the way out of a slow
 * town" (articles/market/headhauls-and-backhauls.ts) and the School's lesson "The way out of a slow town"
 * (school/lessons/market/the-way-out.ts), so the two never disagree. Every figure is the engine's own, read at `cfg` by
 * calling the engine's functions on a small world of three markets (the slow town, the busy town 300 mi away, and the
 * company's home far from both, so the truck is a visitor in each):
 *
 * - the reload odds, words and mark: freight.ts reloadOdds, reloadGrade; standingOrders.ts loadHaul;
 * - the waits: freight.ts expectedWaitDays for the company (a visitor: the share held for local carriers taken off);
 * - the prices: kit.ts enginePay (the board's reference rate at a new world's dials, the ceiling and openBookNow) with the
 *   destination's reload factor (freight.ts reloadFactor) and the exit charge every load carries: freight.ts
 *   generateRoundFreight's exitPerMile (a closure there, so its one line is mirrored here) over the engine's expected
 *   empty run out of the destination (freight.ts expectedReloadDeadheadMi, with bestExitHub on this world's map);
 * - the costs: standingOrders.ts trueBreakEven (the load card's break-even, at a new owner's dispatch: breakeven.ts
 *   newOwnerDispatch, no season looked ahead), cashCostsFd, cashBreakEven and loadCash; the empty run: trips.ts
 *   emptyRunCost's cashFd, as the backhaul rule reads it; a Workhorse and dry van the company owns and its owner drives,
 *   new, at base fuel, on a road with no tolls or hills;
 * - the floors, fully eased: standingOrders.ts floorRate (the card's, and the older cheap way out's), basisFloor (the cash
 *   floor) and backhaulFloorOf (the backhaul rule's least, with dispatcher.backhaul switched on for the reading, for a
 *   truck away from home holding the company's starting cash less its authority fee).
 *
 * The three markets' readings are an illustration (each market's balance even, the country's average 1, so a market's
 * reload odds equal its loads per truck); every other figure comes from the config through the engine.
 */

/** The slow town's loads per truck lately, and the busy town's (an illustration). */
export const SLOW = 0.6;
export const BUSY = 2;
/** The loaded miles between them, each way, and the empty miles to the pickup in the slow town (an illustration). */
export const MILES = 300;
export const PICKUP = 30;
/** The company's home, far from both towns (an illustration). */
const FAR = 2000;

export type Word = "good" | "fair" | "poor";
export type Haul = "headhaul" | "backhaul" | "neither";

/** One load's prices, FD a mile: reference, ceiling, Book now as it opens; its destination's factor and exit charge. */
export interface Priced {
  ref: number;
  ceiling: number;
  bookNow: number;
  factor: number;
  exit: number;
  /** The empty run the engine expects out of the destination, mi (before the exit charge's cap). */
  runMi: number;
  /** The miles the exit charge counts (the run, capped at rates.exitDeadheadMaxShareOfMiles of the load's). */
  exitMi: number;
}

export interface SlowTown {
  /** The reload odds and words of the two towns, and each load's mark. */
  slowOdds: number;
  busyOdds: number;
  slowWord: Word;
  busyWord: Word;
  inHaul: Haul;
  outHaul: Haul;
  /** Expected waits for a load, days: in the slow town and in the busy one, and what the load out saves. */
  waitHere: number;
  waitThere: number;
  savedDays: number;
  /** A visitor's wait in a market at one load per truck (a local's is none there). */
  waitAtBalance: number;
  into: Priced;
  out: Priced;
  /** The load out: its cash cost, its cash cost a mile (the cash floor), the card's break-even a mile and the empty run the card counts after it. */
  loadCashFd: number;
  cashBe: number;
  cardBe: number;
  afterMi: number;
  /** The card's weight on that run: the share of it a new owner's dispatch prices in. */
  afterWeight: number;
  /** The empty run to the busy town: what it takes from cash (trips.ts emptyRunCost). */
  emptyRunFd: number;
  /** The share of the pay the company keeps (the settlement fee off). */
  kept: number;
  /** The load out at its Book now: the pay kept, what it adds to cash, and where it stands against the card's break-even. */
  keptFd: number;
  addsFd: number;
  cardFd: number;
  /** The rate at which the load out leaves the company exactly as well off in cash as the empty run. */
  matchesEmptyRun: number;
  /** A driving day's miles (bestExitHub's measure), what a day's end costs a truck waiting away from home, and the three ways out. */
  dayMi: number;
  idleFuelDay: number;
  waitDay: WaitDay;
  /** The wait's per diem: the full days in the wait (labor.ts charges it at a day's end once the truck has sat a day). */
  perDiemDays: number;
  ways: { wait: Way; empty: Way; take: Way };
  /** The fully eased floors on the load out: the card's, the older cheap way out's, the cash floor's. */
  floors: { card: number; cheap: number; cash: number };
  /** The backhaul rule's least (with the switch on), which bound set it, and the company cash it read; null with no rule in the config. */
  rule: { least: number; bound: "wait" | "emptyRun" | "cash" | "share" | "brokered"; cashFd: number; worthFd: number } | null;
}

/**
 * What a crewed truck standing idle away from home costs at a day's end, FD (fuel at `fuel` a gallon): the idle fuel
 * (step.ts: costs.idleFuelGalPerDay at the pump, no APU), the fuel tax on those gallons (step.ts adds them to the month's
 * gallons, fuelTax.ts taxes them at costs.fuelTax.perGal) and the per diem (labor.ts: labor.driver.perDiemFd, no sleeper,
 * once it has sat a full day). The two step.ts lines are mirrored; w90-backhaul-docs.test.ts holds them to a day the engine
 * runs.
 */
export interface WaitDay {
  fuelFd: number;
  taxFd: number;
  perDiemFd: number;
}
export function waitDayCosts(cfg: EconomyConfig, fuel: number): WaitDay {
  const gal = cfg.costs.idleFuelGalPerDay;
  return { fuelFd: gal * fuel, taxFd: cfg.costs.fuelTax.enabled ? gal * cfg.costs.fuelTax.perGal : 0, perDiemFd: cfg.labor.driver.perDiemFd };
}

/**
 * The exit charge a load into `dest` carries, FD a mile of a lane `laneMiles` long: freight.ts generateRoundFreight's
 * exitPerMile, a closure there, so its one line is mirrored here (exitDeadheadShare × deadheadFdPerMile × the empty run the
 * engine expects out of the destination, capped at exitDeadheadMaxShareOfMiles of the lane, over the lane's miles).
 * w90-backhaul-docs.test.ts holds it to the reference rates the engine posts.
 */
export function exitCharge(w: World, dest: number, eq: Equipment, laneMiles: number): { exit: number; runMi: number; exitMi: number } {
  const r = w.cfg.rates;
  const runMi = expectedReloadDeadheadMi(w, dest, eq);
  const exitMi = r.exitDeadheadMaxShareOfMiles === null ? runMi : Math.min(runMi, r.exitDeadheadMaxShareOfMiles * laneMiles);
  return { exit: (r.exitDeadheadShare * r.deadheadFdPerMile * exitMi) / laneMiles, runMi, exitMi };
}

/** One way out: what it does to cash, the days the truck earns nothing, and the two together at opportunityFdPerDay. */
export interface Way {
  cashFd: number;
  idleDays: number;
  totalFd: number;
}

/** The small world the example reads, for `cfg`: three markets, one company, one truck at the slow town. */
function exampleWorld(cfg: EconomyConfig, cashFd: number, slow = SLOW): { w: World; c: Company; truck: Truck } {
  const E = EQUIPMENT.length;
  const reloadIndex = new Float64Array(3 * E);
  for (let e = 0; e < E; e++) {
    reloadIndex[e] = slow;
    reloadIndex[E + e] = BUSY;
    reloadIndex[2 * E + e] = 1;
  }
  const imbalance = Object.fromEntries(EQUIPMENT.map((e) => [e, 1]));
  const hubs = ["slow", "busy", "home"].map((id) => ({ id: `example-${id}`, imbalance }));
  const miles = Float64Array.from([0, MILES, FAR, MILES, 0, FAR, FAR, FAR, 0]);
  // The road between the two towns: no tolls, no hills (no edges to climb).
  const road = { miles: MILES, hours: MILES / cfg.hos.avgMph, tollFd: 0, highwayMi: MILES, edges: [], cum: [] };
  const placeRoutes = new Map([[placeOfHub(0) * 1_000_000 + placeOfHub(1), road]]);
  const net = { hubs, miles, lanes: [], routes: [], placeRoutes, placeRoutesMax: 4 };
  const c = { id: 1, role: "carrier", human: true, homeHub: 2, localBanUntilDay: 0, orders: [{ kind: "floor", breakEvenPlusPct: 0, cheapOut: true }] } as unknown as Company;
  // The truck is no company's in the world's books (companyId 0): no rent credit, no fleet or stake discounts, the shop's
  // list price, as a new owner's own truck pays them.
  const truck = { id: 1, companyId: 0, tier: "workhorse", trailer: "van", lease: "owned", odometer: 0, milesSinceRebuild: 0, driverId: 1, hub: 0, place: placeOfHub(0), status: "idle", loadId: null, mods: {} } as unknown as Truck;
  const w = {
    cfg,
    t: 0,
    round: 0,
    reloadIndex,
    reloadMean: new Float64Array(E).fill(1),
    net,
    staff: [{ owner: true }],
    trucks: [truck],
    companies: [c],
    feeds: { dieselRatio: () => 1 },
    stab: { rackSpread: 1, rateMult: 1 },
    ledger: { balance: () => cashFd },
    openMap: { open: [true, true, true] },
  } as unknown as World;
  return { w, c, truck };
}

const known = new WeakMap<EconomyConfig, SlowTown>();

export function slowTown(cfg: EconomyConfig): SlowTown {
  const had = known.get(cfg);
  if (had) return had;
  const k = cfg.bookNow.desperation;
  const fuel = cfg.fuel.baseFd;
  const startCash = cfg.company.startingGrantFd - cfg.permits.carrierAuthorityFd;
  const { w, c, truck } = exampleWorld(cfg, startCash);
  const loadOf = (origin: number, dest: number, miles = MILES) => ({ id: 1, origin, dest, miles, equipment: "van", laneId: -1, routeTollFd: 0, originPlace: placeOfHub(origin), destPlace: placeOfHub(dest) }) as unknown as Load;
  const inLoad = loadOf(1, 0);
  const outLoad = loadOf(0, 1);

  const waitHere = expectedWaitDays(w, 0, "van", c);
  const waitThere = expectedWaitDays(w, 1, "van", c);
  const savedDays = Math.max(0, waitHere - waitThere);

  // The prices, as freight.ts refRate puts them together: the origin's ratio, the destination's reload factor, the exit
  // charge (exitPerMile: exitDeadheadShare × deadheadFdPerMile × the expected empty run, capped, over the load's miles).
  const pay = enginePay(cfg);
  const price = (load: Load, ratio: number): Priced => {
    const { exit, runMi, exitMi } = exitCharge(w, load.dest, "van", load.miles);
    const factor = reloadFactor(w, load.dest, "van");
    const p = pay.board({ miles: load.miles, ratio, reload: factor, exit });
    return { ref: p.ref, ceiling: p.ceiling, bookNow: p.bookNow, factor, exit, runMi, exitMi };
  };
  const into = price(inLoad, BUSY);
  const out = price(outLoad, SLOW);

  // The costs of the load out, from the slow town's pickup PICKUP mi away.
  const team = newOwnerDispatch(w);
  const cardBe = trueBreakEven(w, truck, outLoad, PICKUP, 0, 0, team.reloadWeight, fuel);
  const loadCashFd = cashCostsFd(w, truck, outLoad, PICKUP, 0, fuel);
  const cashBe = cashBreakEven(w, truck, outLoad, PICKUP, 0, fuel);
  const kept = grossKept(cfg, truck);
  const addsAt = (rate: number) => loadCash(w, truck, outLoad, rate, PICKUP, 0).addsFd;
  const addsFd = addsAt(out.bookNow);
  const cardFd = (out.bookNow - cardBe) * MILES * kept;
  const emptyRunFd = emptyRunCost(w, truck, 0, 1).cashFd;
  const perRate = addsAt(1) - addsAt(0);
  const matchesEmptyRun = Math.max(0, (-emptyRunFd - addsAt(0)) / perRate);

  // The three ways, each counted as bestExitHub counts an empty run: a day the truck stands or drives empty at
  // opportunityFdPerDay, a driving day at hos.avgMph × hos.drivingHoursPerDay. The wait's cash: each day's idle fuel and
  // its fuel tax, and the per diem for each full day (waitDayCosts).
  const dayMi = cfg.hos.avgMph * cfg.hos.drivingHoursPerDay;
  const waitDay = waitDayCosts(cfg, fuel);
  const idleFuelDay = waitDay.fuelFd;
  const perDiemDays = Math.floor(waitHere);
  const waitCash = (waitDay.fuelFd + waitDay.taxFd) * waitHere + waitDay.perDiemFd * perDiemDays;
  const way = (cashFd: number, idleDays: number): Way => ({ cashFd, idleDays, totalFd: cashFd - idleDays * k.opportunityFdPerDay });
  const ways = {
    wait: way(-waitCash, waitHere),
    empty: way(-emptyRunFd, MILES / dayMi + waitThere),
    take: way(addsFd, PICKUP / dayMi + waitThere),
  };

  // The fully eased floors (desperation 1), with a floor order of break-even and the cheap way out ticked.
  const order = c.orders[0] as Extract<Company["orders"][number], { kind: "floor" }>;
  const floors = {
    card: floorRate(w, outLoad, cardBe, order, 1, 0),
    cheap: floorRate(w, outLoad, cardBe, order, 1, cfg.dispatcher.limits.cheapOutShare),
    cash: basisFloor(w, outLoad, cardBe, cashBe, order, 1, 0),
  };

  // The backhaul rule's least, read with the switch on (backhaulFloorOf answers only where the rule binds).
  let rule: SlowTown["rule"] = null;
  const bh = cfg.dispatcher.backhaul;
  if (bh) {
    const on = { ...cfg, dispatcher: { ...cfg.dispatcher, backhaul: { ...bh, enabled: true } } } as EconomyConfig;
    const x = exampleWorld(on, startCash);
    const f = backhaulFloorOf(x.w, x.c, x.truck, outLoad, PICKUP, 0, fuel);
    if (f) rule = { least: Math.min(floors.card, f.floorRate), bound: f.bound, cashFd: startCash, worthFd: f.worthFd };
  }

  const odds = (hub: number) => reloadOdds(w, hub, "van");
  const result: SlowTown = {
    slowOdds: odds(0),
    busyOdds: odds(1),
    slowWord: reloadGrade(w, 0, "van"),
    busyWord: reloadGrade(w, 1, "van"),
    inHaul: loadHaul(w, inLoad),
    outHaul: loadHaul(w, outLoad),
    waitHere,
    waitThere,
    savedDays,
    waitAtBalance: expectedWaitDays(exampleWorld(cfg, startCash, 1).w, 0, "van", c),
    into,
    out,
    loadCashFd,
    cashBe,
    cardBe,
    afterMi: expectedReloadDeadheadMi(w, 1, "van"),
    afterWeight: team.reloadWeight,
    emptyRunFd,
    kept,
    keptFd: out.bookNow * MILES * kept,
    addsFd,
    cardFd,
    matchesEmptyRun,
    dayMi,
    idleFuelDay,
    waitDay,
    perDiemDays,
    ways,
    floors,
    rule,
  };
  known.set(cfg, result);
  return result;
}

/** The Reload word for reload odds, by the engine's thresholds (freight.ts reloadGrade). */
export { RELOAD_FAIR_AT, RELOAD_GOOD_AT } from "@lanes/engine";

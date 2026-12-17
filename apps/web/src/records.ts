import { onTimeBy, operatingTrucks, type Company, type World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";

/**
 * The company's own history, for the Company screen's records and trophies (trophies.ts): read from the world once a game
 * hour (books.ts afterHour), so a reload's replay and another device rebuild the same history from the same world. Page
 * state only: nothing here is written to the world.
 *
 * The world keeps no delivered load (trips.ts drops it at delivery), so each hour the store notes the load on each of a
 * human carrier's trucks; a noted load gone from its truck and from the world is delivered, as many as the company's own
 * count of loads delivered (Company.delivered) went up, and on time as its on-time count did. A load released back to the
 * board stays in the world and is not counted. What a load paid is its cleared rate times its miles (the Truck card's
 * "pays"); the world keeps no load's profit after costs.
 */

/** A load as last seen on a truck. */
interface Seen {
  id: number;
  mi: number;
  payFd: number;
  rate: number;
  from: number;
  to: number;
  /** The game minute it had to be delivered by (windows.ts onTimeBy). */
  due: number;
  /** How far along it was: 0 booked, 1 loading, 2 rolling loaded, 3 unloading. */
  stage: number;
  /** The truck it was on. */
  truck: number;
}

/** A load delivered, as a record holds it. */
export interface LoadRec {
  day: number;
  from: number;
  to: number;
  mi: number;
  payFd: number;
  rate: number;
}

/** A city's history with the company: loads delivered out of its market and into it, the first day one was, the best by pay. */
export interface CityRec {
  out: number;
  in: number;
  first: number;
  best: LoadRec | null;
}

export interface CompanyLog {
  /** The game day the store first read this company (its records cover from here). */
  since: number;
  /** The company's delivered and on-time counts at the last reading, as the engine keeps them (they shrink at a season's close). */
  delivered: number;
  onTime: number;
  seen: Map<number, Seen>;
  /** Loads delivered in all, from the engine's counts, which a season's close does not take back here. */
  total: number;
  /** Loads noted delivered, each with its lane and miles (the records below). */
  n: number;
  loadedMi: number;
  best: { pay: LoadRec | null; long: LoadRec | null; rate: LoadRec | null };
  /** Pay delivered on the day in progress, and the best whole day. */
  today: { day: number; payFd: number; loads: number };
  bestDay: { day: number; payFd: number; loads: number } | null;
  /** Loads on time in a row now (from `streakFrom`), and the longest run, with the day it was last added to. */
  streak: number;
  bestStreak: { n: number; day: number } | null;
  /** The day of the last load delivered late, or null. */
  lastLate: number | null;
  /** Towns loaded at, and the regions (trophies.ts REGION_OF) loaded at or delivered to. */
  towns: Set<number>;
  states: Set<string>;
  /** The day each count was first reached: [loads delivered], [towns], [trucks running], [regions], [on-time run]. */
  firstAt: { loads: Map<number, number>; towns: Map<number, number>; trucks: Map<number, number>; regions: Map<number, number>; streak: Map<number, number> };
  /** The first day of each one-off: a load over a length, over a rate, both coasts worked, a truck owned, a new truck, a hire. */
  firstDay: Partial<Record<"haul" | "rate" | "coast" | "owned" | "factory" | "hire" | "miles", number>>;
  /** By hub: each market a delivered load left from or went to (a town's load counts for the market it trades on). */
  cities: Map<number, CityRec>;
}

/** A company's history with a city (hub), or null before any load went out of it or into it. */
export const cityRec = (w: World, c: Company, hub: number): CityRec | null => companyLog(w, c)?.cities.get(hub) ?? null;

/** The marks a count is noted at (the trophies' and the records' thresholds). */
export const LOAD_MARKS = [1, 10, 25, 50, 100, 250, 500, 1000] as const;
export const TOWN_MARKS = [5, 10, 25, 50] as const;
/**
 * One-off thresholds, kept here so a test can read them: a long haul, a dear mile, a long run in all. Set from the freight
 * itself: about one load in 60 runs over 1,500 miles, and one in 50 pays 10 FD a mile.
 */
export const HAUL_MI = 1500;
export const DEAR_RATE = 10;
export const MILES_MARK = 100_000;
export const STREAK_MARK = 10;

/** The ocean states: a company that has worked in one of each is coast to coast (a single load never runs that far). */
const PACIFIC = new Set(["WA", "OR", "CA"]);
const ATLANTIC = new Set(["ME", "NH", "MA", "RI", "CT", "NY", "NJ", "DE", "MD", "VA", "NC", "SC", "GA", "FL"]);
export const coastsIn = (states: Set<string>): number => Number([...states].some((s) => PACIFIC.has(s))) + Number([...states].some((s) => ATLANTIC.has(s)));

/** The four census regions, by state. */
export const REGION_OF: Record<string, "Northeast" | "Midwest" | "South" | "West"> = {};
for (const s of ["CT", "ME", "MA", "NH", "RI", "VT", "NJ", "NY", "PA"]) REGION_OF[s] = "Northeast";
for (const s of ["IL", "IN", "MI", "OH", "WI", "IA", "KS", "MN", "MO", "NE", "ND", "SD"]) REGION_OF[s] = "Midwest";
for (const s of ["DE", "FL", "GA", "MD", "NC", "SC", "VA", "DC", "WV", "AL", "KY", "MS", "TN", "AR", "LA", "OK", "TX"]) REGION_OF[s] = "South";
for (const s of ["AZ", "CO", "ID", "MT", "NV", "NM", "UT", "WY", "AK", "CA", "HI", "OR", "WA"]) REGION_OF[s] = "West";
export const regionsIn = (states: Set<string>): Set<string> => new Set([...states].map((s) => REGION_OF[s]).filter((r): r is NonNullable<typeof r> => !!r));

const LOGS = new WeakMap<World, Map<number, CompanyLog>>();
keepNote("records", LOGS);
const dayOf = (w: World): number => Math.floor(w.t / w.cfg.time.gameMinutesPerDay);
const stateOf = (w: World, place: number): string | undefined => w.net.places[place]?.state;

function fresh(w: World, c: Company): CompanyLog {
  return {
    since: dayOf(w),
    delivered: c.delivered,
    onTime: c.onTime,
    total: Math.round(c.delivered),
    seen: new Map(),
    n: 0,
    loadedMi: 0,
    best: { pay: null, long: null, rate: null },
    today: { day: dayOf(w), payFd: 0, loads: 0 },
    bestDay: null,
    streak: 0,
    bestStreak: null,
    lastLate: null,
    towns: new Set(),
    states: new Set(),
    firstAt: { loads: new Map(), towns: new Map(), trucks: new Map(), regions: new Map(), streak: new Map() },
    firstDay: {},
    cities: new Map(),
  };
}

/** The store for a company, or null before the first hour it was read. */
export const companyLog = (w: World, c: Company): CompanyLog | null => LOGS.get(w)?.get(c.id) ?? null;

/** Notes a count's marks reached, each on the first day it was. */
function mark(m: Map<number, number>, marks: readonly number[], n: number, day: number): void {
  for (const k of marks) if (n >= k && !m.has(k)) m.set(k, day);
}

/** Told of each load the records count delivered, with the truck it was on and whether it was on time (replay.ts). */
type DeliveredHook = (w: World, c: Company, rec: LoadRec, truck: number, onTime: boolean) => void;
const DELIVERED: DeliveredHook[] = [];
export const onDelivered = (f: DeliveredHook): void => {
  if (!DELIVERED.includes(f)) DELIVERED.push(f);
};

/** A load delivered, into the records. */
function deliveredOne(w: World, c: Company, L: CompanyLog, s: Seen, onTime: boolean, day: number): void {
  const rec: LoadRec = { day, from: s.from, to: s.to, mi: s.mi, payFd: s.payFd, rate: s.rate };
  for (const f of DELIVERED) f(w, c, rec, s.truck, onTime);
  L.n++;
  L.loadedMi += s.mi;
  if (!L.best.pay || rec.payFd > L.best.pay.payFd) L.best.pay = rec;
  if (!L.best.long || rec.mi > L.best.long.mi) L.best.long = rec;
  if (!L.best.rate || rec.rate > L.best.rate.rate) L.best.rate = rec;
  if (L.today.day !== day) L.today = { day, payFd: 0, loads: 0 };
  L.today.payFd += s.payFd;
  L.today.loads++;
  if (!L.bestDay || L.today.payFd > L.bestDay.payFd) L.bestDay = { ...L.today };
  L.streak = onTime ? L.streak + 1 : 0;
  if (!onTime) L.lastLate = day;
  if (L.streak > 0 && (!L.bestStreak || L.streak >= L.bestStreak.n)) L.bestStreak = { n: L.streak, day };
  mark(L.firstAt.streak, [STREAK_MARK], L.streak, day);
  L.towns.add(s.from);
  mark(L.firstAt.towns, TOWN_MARKS, L.towns.size, day);
  const a = stateOf(w, s.from);
  const b = stateOf(w, s.to);
  if (a) L.states.add(a);
  if (b) L.states.add(b);
  mark(L.firstAt.regions, [1, 2, 3, 4], regionsIn(L.states).size, day);
  const hubOut = w.net.places[s.from]?.market;
  const hubIn = w.net.places[s.to]?.market;
  for (const [hub, way] of [[hubOut, "out"], [hubIn, "in"]] as const) {
    if (hub === undefined) continue;
    let r = L.cities.get(hub);
    if (!r) L.cities.set(hub, (r = { out: 0, in: 0, first: day, best: null }));
    r[way]++;
    if (!r.best || rec.payFd > r.best.payFd) r.best = rec;
  }
  if (s.mi > HAUL_MI) L.firstDay.haul ??= day;
  if (s.rate >= DEAR_RATE) L.firstDay.rate ??= day;
  if (coastsIn(L.states) === 2) L.firstDay.coast ??= day;
  if (L.loadedMi >= MILES_MARK) L.firstDay.miles ??= day;
}

const STAGE: Partial<Record<string, number>> = { toPickup: 0, loading: 1, loaded: 2, unloading: 3 };

/** One hour's reading of a company. */
export function readCompany(w: World, c: Company): void {
  let per = LOGS.get(w);
  if (!per) LOGS.set(w, (per = new Map()));
  let L = per.get(c.id);
  if (!L) per.set(c.id, (L = fresh(w, c)));
  const day = dayOf(w);
  const trucks = w.trucksByCompany.get(c.id) ?? [];
  // The loads on the trucks now; a noted one no longer on its truck and gone from the world was delivered.
  const onTrucks = new Set<number>();
  for (const t of trucks) if (t.loadId !== null) onTrucks.add(t.loadId);
  const gone: Seen[] = [];
  for (const [id, s] of L.seen) {
    if (onTrucks.has(id)) continue;
    L.seen.delete(id);
    if (!w.loads.has(id)) gone.push(s);
  }
  // The engine's counts go up by one a load, and shrink by a share at a season's close (season.ts keepRecord): taken
  // from what was left after that, so a close is not read as loads.
  const decay = w.cfg.seasonClose.enabled ? w.cfg.seasonClose.reputationDecay : 0;
  const rise = (now: number, was: number): number => Math.max(0, Math.round(now - (now < was - 1e-6 ? was * (1 - decay) : was)));
  const dDel = rise(c.delivered, L.delivered);
  const dOn = rise(c.onTime, L.onTime);
  L.delivered = c.delivered;
  L.onTime = c.onTime;
  // As many as the count went up, the furthest along first; as many late as the on-time count says, those past their
  // time first.
  gone.sort((a, b) => b.stage - a.stage || a.due - b.due);
  const done = gone.slice(0, dDel).sort((a, b) => a.due - b.due);
  const lateCount = done.length - Math.min(dOn, done.length);
  const late = new Set([...done.filter((s) => w.t > s.due), ...done.filter((s) => w.t <= s.due).reverse()].slice(0, lateCount).map((s) => s.id));
  for (const s of done) deliveredOne(w, c, L, s, !late.has(s.id), day);
  L.total += dDel;
  mark(L.firstAt.loads, LOAD_MARKS, L.total, day);
  // The loads on the trucks, as they stand.
  for (const t of trucks) {
    if (t.loadId === null) continue;
    const l = w.loads.get(t.loadId);
    if (!l) continue;
    L.seen.set(l.id, { id: l.id, mi: l.miles, payFd: (l.clearedRate || 0) * l.miles, rate: l.clearedRate || 0, from: l.originPlace, to: l.destPlace, due: onTimeBy(w, l), stage: STAGE[t.status] ?? 0, truck: t.id });
  }
  // The fleet and the people.
  mark(L.firstAt.trucks, [1, 2, 3, 5, 10], operatingTrucks(w, c.id), day);
  if (L.firstDay.owned === undefined && trucks.some((t) => t.status !== "retired" && t.lease === "owned" && (t.lessorId === 0 || t.lessorId === c.id))) L.firstDay.owned = day;
  if (L.firstDay.factory === undefined) {
    // New means it came the day it was built: a used truck keeps the day its first owner took it.
    if (trucks.some((t) => t.status !== "retired" && t.lease === "owned" && day - t.builtDay <= 1)) L.firstDay.factory = day;
  }
  if (L.firstDay.hire === undefined) {
    const hired = (w.staffByCompany.get(c.id) ?? []).filter((s) => !s.owner && s.status === "employed");
    if (hired.length) L.firstDay.hire = Math.min(...hired.map((s) => s.hiredDay));
  }
}

// Every hour, for each company a person runs as a carrier: its few trucks, read once.
afterHour((w) => {
  for (const c of w.companies) if (c.human && c.role === "carrier") readCompany(w, c);
});

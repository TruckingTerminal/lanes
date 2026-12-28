import { condition, DISPATCH_RETAINER, dispatchersOf, lerpLoyalty, marketPay, operatingCount, opsPushedMult, pushesRules, spanOf, stars, type Company, type Staff, type World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";
import { filmOf, type Stroke } from "./replay.js";

/**
 * The people who work for a company, each as a person: a CB handle, a hometown and a line about them made from their id
 * (colour only: nothing in them reads skill, age or family), and their record with the company, noted as it happens. The
 * world keeps no person's loads, so the page notes each delivery with whoever sat in the truck (hear.ts calls
 * notePersonLoad at the engine's delivered event, a replay's included), each breakdown, each offer another company made
 * them, and once a game hour (books.ts afterHour) which truck each driver sat in, for their road on the replay's tracks.
 * Page state only: nothing here is written to the world.
 */

// --- Colour from an id ----------------------------------------------------------------------------------------------

const HANDLE_A = ["Night", "Prairie", "Gravel", "Copper", "Blue", "Lucky", "Quiet", "Rolling", "Silver", "Cactus", "Kettle", "Lantern", "Mile", "Polar", "Rusty", "Thunder", "Velvet", "Wild", "Zephyr", "Juniper", "Harbor", "Cinder", "Maple", "Comet"] as const;
const HANDLE_B = ["Owl", "Wind", "Road", "Kettle", "Moon", "Penny", "Storm", "Rider", "Fox", "Jack", "Biscuit", "Lantern", "Marker", "Bear", "Spoke", "Drum", "Hammer", "Goose", "Sparrow", "Pine", "Wolf", "Ember", "Leaf", "Tail"] as const;
const LINES = [
  "Keeps a cactus on the dashboard and talks to it.",
  "Rates every truck stop pie out of ten.",
  "Plays the same three songs from coast to coast.",
  "Waves at every truck with a clean windshield.",
  "Sends a postcard from every state line.",
  "Collects keychains from diners.",
  "Can name every bridge on the interstate.",
  "Brings their own hot sauce everywhere.",
  "Washes the mirrors at every fuel stop.",
  "Counts the water towers out loud.",
  "Keeps a notebook of sunrises.",
  "Never passes up weigh station coffee.",
  "Hums along to the engine.",
  "Knows a shortcut to every dock and never takes it.",
  "Feeds the crows at the rest areas.",
  "Has a playlist for every kind of weather.",
  "Sketches the clouds at every stop.",
  "Tells the same joke on the radio every morning.",
  "Keeps the cab tidier than most kitchens.",
  "Picks up a new word from every accent on the radio.",
  "Swears the night shift beats the day shift.",
  "Brings back a rock from every state.",
  "Names every truck they drive.",
  "Reads paperbacks at every dock.",
] as const;

/** A stable mix of an id: the same for everyone, every time. */
function mix(id: number, salt: number): number {
  let h = (Math.imul(id ^ salt, 0x9e3779b1) ^ 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}

export interface Colour {
  handle: string;
  hometown: string;
  line: string;
}

/** A person's handle, hometown (one of the world's own towns) and a line about them, from their id alone. */
export function colourOf(w: World, s: Pick<Staff, "id">): Colour {
  const a = HANDLE_A[mix(s.id, 11) % HANDLE_A.length]!;
  let b = HANDLE_B[mix(s.id, 29) % HANDLE_B.length]!;
  if (b === a) b = HANDLE_B[(mix(s.id, 29) + 1) % HANDLE_B.length]!;
  const places = w.net.places;
  const p = places.length ? places[mix(s.id, 47) % places.length]! : null;
  return { handle: `${a} ${b}`, hometown: p ? (p.state ? `${p.name}, ${p.state}` : p.name) : "", line: LINES[mix(s.id, 83) % LINES.length]! };
}

// --- The record, noted as it happens ---------------------------------------------------------------------------------

/** A day's work for one person: loads delivered, of them late, loaded miles and the pay cards' profit (a team's halved). */
export interface DayWork {
  loads: number;
  late: number;
  mi: number;
  profitFd: number;
}
export interface PersonLog {
  /** The game day they were hired, as the engine keeps it: a new hire under the same id starts a new log. */
  hiredDay: number;
  /** Miles driven (experience and pending) when first seen with the company, and the minute. */
  milesFrom: number;
  seenT: number;
  loads: number;
  late: number;
  mi: number;
  profitFd: number;
  best: { from: string; to: string; profitFd: number; day: number } | null;
  breakdowns: number;
  days: Map<number, DayWork>;
  /** The trucks they sat in, from each minute (0: none), five weeks back and the one before. */
  seats: { t: number; truck: number }[];
  /** Offers another company made them, as the company was told. */
  offers: { day: number; from: string; pay: string }[];
}
interface CompanyPeople {
  people: Map<number, PersonLog>;
  /** By day, the loads delivered and their profit, by who booked them. */
  booked: Map<number, { disp: DayWork; you: DayWork }>;
}
const LOGS = new WeakMap<World, Map<number, CompanyPeople>>();
keepNote("people", LOGS);
const KEEP_DAYS = 70;
const dayOf = (w: World, t = w.t): number => Math.floor(t / w.cfg.time.gameMinutesPerDay);
const blankDay = (): DayWork => ({ loads: 0, late: 0, mi: 0, profitFd: 0 });

function companyPeople(w: World, companyId: number): CompanyPeople {
  let per = LOGS.get(w);
  if (!per) LOGS.set(w, (per = new Map()));
  let cp = per.get(companyId);
  if (!cp) per.set(companyId, (cp = { people: new Map(), booked: new Map() }));
  return cp;
}

function logFor(w: World, s: Staff): PersonLog {
  const cp = companyPeople(w, s.companyId);
  let L = cp.people.get(s.id);
  if (!L || L.hiredDay !== s.hiredDay) {
    L = { hiredDay: s.hiredDay, milesFrom: s.experience + s.pending, seenT: w.t, loads: 0, late: 0, mi: 0, profitFd: 0, best: null, breakdowns: 0, days: new Map(), seats: [], offers: [] };
    cp.people.set(s.id, L);
  }
  return L;
}

/** A person's log, or null before the page has seen them with the company. */
export const personLog = (w: World, s: Staff): PersonLog | null => {
  const L = LOGS.get(w)?.get(s.companyId)?.people.get(s.id);
  return L && L.hiredDay === s.hiredDay ? L : null;
};

function trim<T>(m: Map<number, T>, today: number): void {
  for (const d of m.keys()) if (d < today - KEEP_DAYS) m.delete(d);
}

/** The people seated in a truck now. */
const crewOf = (w: World, truckId: number): Staff[] => {
  const t = w.trucks[truckId - 1];
  return t ? [t.driverId, t.coDriverId].filter((id) => id > 0).map((id) => w.staff[id - 1]!).filter(Boolean) : [];
};

/**
 * A load delivered (hear.ts, at the engine's delivered event): credited to whoever sits in the truck, a team's profit
 * shared, and to the day's bookings by who booked it.
 */
export function notePersonLoad(w: World, c: Company, truckId: number, x: { from: string; to: string; mi: number; profitFd: number; onTime: boolean; by: "you" | "dispatcher" }): void {
  const day = dayOf(w);
  const crew = crewOf(w, truckId);
  for (const s of crew) {
    const L = logFor(w, s);
    const share = x.profitFd / crew.length;
    L.loads++;
    L.mi += x.mi;
    L.profitFd += share;
    if (!x.onTime) L.late++;
    if (!L.best || share > L.best.profitFd) L.best = { from: x.from, to: x.to, profitFd: share, day };
    const d = L.days.get(day) ?? blankDay();
    d.loads++;
    d.mi += x.mi;
    d.profitFd += share;
    if (!x.onTime) d.late++;
    L.days.set(day, d);
    trim(L.days, day);
  }
  const cp = companyPeople(w, c.id);
  const b = cp.booked.get(day) ?? { disp: blankDay(), you: blankDay() };
  const k = x.by === "dispatcher" ? b.disp : b.you;
  k.loads++;
  k.mi += x.mi;
  k.profitFd += x.profitFd;
  if (!x.onTime) k.late++;
  cp.booked.set(day, b);
  trim(cp.booked, day);
}

/** A breakdown (hear.ts): against whoever was driving. */
export function notePersonBreakdown(w: World, truckId: number): void {
  for (const s of crewOf(w, truckId)) logFor(w, s).breakdowns++;
}

/** A staff notice to the company (hear.ts): an offer from another company for one of its people is noted against them. */
export function notePersonNotice(w: World, c: Company, text: string): void {
  const m = / has an offer from (.+) at (.+?)\. Match it/.exec(text);
  if (!m) return;
  const s = (w.staffByCompany.get(c.id) ?? []).find((x) => text.includes(` ${x.name} (`));
  if (!s) return;
  const L = logFor(w, s);
  L.offers.push({ day: dayOf(w), from: m[1]!, pay: m[2]! });
  if (L.offers.length > 6) L.offers.shift();
}

/** Once an hour: which truck each driver of a person's carrier sits in, kept five weeks back. */
export function notePeopleHour(w: World): void {
  for (const c of w.companies) {
    if (!c.human || c.role !== "carrier") continue;
    for (const s of w.staffByCompany.get(c.id) ?? []) {
      if (s.kind !== "driver" || s.status !== "employed") continue;
      const L = logFor(w, s);
      const last = L.seats[L.seats.length - 1];
      if (!last || last.truck !== s.truckId) L.seats.push({ t: w.t, truck: s.truckId });
      const old = w.t - 35 * 1440;
      while (L.seats.length > 1 && L.seats[1]!.t <= old) L.seats.shift();
    }
  }
}
afterHour(notePeopleHour);

// --- What the record says --------------------------------------------------------------------------------------------

/** The work between two game days, [from, to). */
export function workBetween(L: PersonLog, from: number, to: number): DayWork {
  const out = blankDay();
  for (const [d, x] of L.days) {
    if (d < from || d >= to) continue;
    out.loads += x.loads;
    out.late += x.late;
    out.mi += x.mi;
    out.profitFd += x.profitFd;
  }
  return out;
}

/** The company's loads by who booked them over [from, to). */
export function bookedBetween(w: World, c: Company, from: number, to: number): { disp: DayWork; you: DayWork } {
  const out = { disp: blankDay(), you: blankDay() };
  for (const [d, b] of companyPeople(w, c.id).booked) {
    if (d < from || d >= to) continue;
    for (const k of ["disp", "you"] as const) {
      out[k].loads += b[k].loads;
      out[k].late += b[k].late;
      out[k].mi += b[k].mi;
      out[k].profitFd += b[k].profitFd;
    }
  }
  return out;
}

/** Miles driven for the company since the page first saw them with it. */
export const milesWith = (s: Staff, L: PersonLog | null): number => (L ? Math.max(0, s.experience + s.pending - L.milesFrom) : 0);

/** Whole weeks since they were hired. */
export const weeksWith = (w: World, s: Staff): number => Math.max(0, Math.floor((dayOf(w) - s.hiredDay) / 7));

/**
 * The next star (labor.ts stars, weeklyLabor's skill step: skill moves toward potential by the miles driven over
 * labor.driver.learnMiles each week): the star, and the miles it takes from here, null when the next star is past what they
 * will reach. Null at five stars. Read over weeks, the steps add up to an exponential approach, so the miles are worked out
 * that way.
 */
export function nextStar(w: World, s: Staff): { star: number; miles: number | null } | null {
  const n = stars(s.skill);
  if (n >= 5) return null;
  const L = w.cfg.labor.driver.learnMiles;
  const now = s.skill + (s.potential - s.skill) * Math.min(1, s.pending / L);
  const target = n / 5;
  if (now >= target) return { star: n + 1, miles: 0 };
  if (s.potential <= target + 1e-6) return { star: n + 1, miles: null };
  return { star: n + 1, miles: Math.ceil(L * Math.log((s.potential - now) / (s.potential - target))) };
}

// --- Mood, in the engine's own terms ---------------------------------------------------------------------------------

/** One term of the weekly morale target (labor.ts weeklyLabor), or the daily cost of running tired (dailyDrivers). */
export interface MoodTerm {
  key: "pay" | "pushed" | "worn" | "rating" | "tenure" | "tired";
  /** Its pull on the target, in morale points (0 to 1): + lifts, − drags. */
  pull: number;
}

/**
 * The terms the engine's weekly morale step reads, each with its pull, and the target they make: morale moves
 * labor.morale.adjust of the way to it each week. Running tired costs morale every day past half fatigue.
 */
export function moodTerms(w: World, c: Company, s: Staff): { terms: MoodTerm[]; target: number; payRatio: number } {
  const k = w.cfg.labor.morale;
  const payRatio = s.pay / Math.max(1e-9, marketPay(w, s.kind, s.skill));
  const terms: MoodTerm[] = [{ key: "pay", pull: k.payWeight * (payRatio - 1) }];
  if (pushesRules(c)) terms.push({ key: "pushed", pull: -k.pushedPenalty * s.integrity * opsPushedMult(w, c) });
  const truck = s.truckId ? w.trucks[s.truckId - 1] : undefined;
  if (truck && truck.lease === "owned" && condition(w.cfg, truck) < 0.35) terms.push({ key: "worn", pull: -k.wornTruckPenalty });
  if (c.safety.rating === "conditional" || c.safety.rating === "unsatisfactory") terms.push({ key: "rating", pull: -k.badRatingPenalty });
  // labor.ts tenureYears: the days since hiring over a season's days.
  const years = (dayOf(w) - s.hiredDay) / w.cfg.time.daysPerSeason;
  terms.push({ key: "tenure", pull: Math.min(k.tenureCap, k.tenurePerYear * Math.max(0, years)) });
  if (s.kind === "driver" && s.fatigue > 0.5) terms.push({ key: "tired", pull: -w.cfg.fatigue.moralePerDay * (s.fatigue - 0.5) * 2 * 7 });
  const target = Math.max(0, Math.min(1, 0.6 + terms.filter((t) => t.key !== "tired").reduce((a, t) => a + t.pull, 0)));
  return { terms, target, payRatio };
}
/** The pay that brings the morale target to `target` with the rest of the terms as they are. */
export function payForTarget(w: World, c: Company, s: Staff, target: number): number {
  const { terms } = moodTerms(w, c, s);
  const rest = terms.filter((t) => t.key !== "pay" && t.key !== "tired").reduce((a, t) => a + t.pull, 0);
  const ratio = 1 + (target - 0.6 - rest) / w.cfg.labor.morale.payWeight;
  return ratio * marketPay(w, s.kind, s.skill);
}

/** The weekly quit odds (labor.ts weeklyLabor), before notice and offers. */
export const quitOdds = (w: World, s: Staff): number => w.cfg.labor.morale.quitBase + w.cfg.labor.morale.quitSlope * Math.max(0, 0.5 - s.morale);

/** The raise over their pay another company must offer to take them (labor.ts offerStaff, the loyalty at their morale). */
export const poachRaise = (w: World, s: Staff): number => lerpLoyalty(w, s.morale);

// --- A dispatcher's week ---------------------------------------------------------------------------------------------

/** A dispatcher's weekly bill as labor.ts payDispatchers draws it: the trucks they run past the owner's own, a quarter at least. */
export function dispatcherBill(w: World, c: Company, d: Staff): { fd: number; trucks: number } {
  const team = dispatchersOf(w, c.id).sort((a, b) => b.skill - a.skill || a.id - b.id);
  let left = Math.max(0, operatingCount(w, c.id) - w.cfg.labor.owner.span);
  for (const x of team) {
    const span = spanOf(w, x);
    const run = Math.min(span, left);
    left -= run;
    if (x.id === d.id) return { fd: x.pay * Math.max(DISPATCH_RETAINER, run / span), trucks: run };
  }
  return { fd: 0, trucks: 0 };
}

// --- Their road ------------------------------------------------------------------------------------------------------

/**
 * The pieces of road a driver drove for the company these five weeks: the replay's strokes (replay.ts filmOf) of the
 * trucks they sat in, while they sat in them.
 */
export function roadOf(w: World, c: Company, s: Staff): Stroke[] {
  const L = personLog(w, s);
  if (!L || !L.seats.length) return [];
  const fromT = Math.max(w.t - 35 * 1440, L.seenT);
  const film = filmOf(w, c, { kind: "week", fromT, toT: w.t, title: "", unit: "", totalFd: 0, cash: null, loads: null, late: null });
  const spans = L.seats.map((x, i) => ({ truck: x.truck, t0: x.t, t1: L.seats[i + 1]?.t ?? Infinity })).filter((x) => x.truck > 0);
  return film.strokes.filter((k) => spans.some((x) => x.truck === k.truck && k.te > x.t0 && k.ts < x.t1));
}

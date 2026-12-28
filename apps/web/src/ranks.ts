import type { Equipment } from "@lanes/config";
import { dayOf, reputationFactor, type Company, type World } from "@lanes/engine";
import { intelRows, monthKept, ranked, type IntelRow, type IntelSort } from "./intel.js";
import { fdFull, grouped, plural, shortDate } from "./format.js";
import { ROUNDLINE } from "./copy-round.js";
import { takers } from "./roundresult.js";

/**
 * Ranks (ui/panels/Ranks.tsx): the player's place among the carriers in one of Intel's three races, the stretch of the
 * table around it, a rival and the top ten. Every figure about another company is one intel.ts reads (Miles this season,
 * trucks, what it kept in its last closed month); nothing here reads cash, worth or loans. Places count carriers that are
 * trading (not winding up, not retired), ranked as intel.ts ranks them: descending, ties sharing a place.
 */

export type Race = IntelSort;
export const RACES: readonly Race[] = ["miles", "trucks", "month"];

/** One company's place in a race: its Intel row, its place (ties share it) and the figure it is ranked by. */
export interface Spot {
  row: IntelRow;
  rank: number;
  fig: number;
}
export interface Table {
  race: Race;
  spots: Spot[];
  /** A company's index in `spots` by id. */
  at: Map<number, number>;
}

/** A company that has stopped trading: winding up after a bankruptcy, or retired by the population dial. */
export const closedCo = (c: Company): boolean => c.liquidatingSince !== null || c.retiredDay !== undefined;
/** In the races: a carrier still trading. */
export const racing = (c: Company): boolean => c.role === "carrier" && !closedCo(c);

export const figOf = (race: Race, r: IntelRow): number => (race === "miles" ? r.miles : race === "trucks" ? r.trucks : monthKept(r.c));

/** The tables, built at most once a game hour (and when a company joins), as intelRows is. */
const cache = new WeakMap<World, { hour: number; n: number; by: Partial<Record<Race, Table>>; prev: Map<string, number>; per: number | null | undefined }>();
function slot(w: World) {
  const hour = Math.floor(w.t / 60);
  let hit = cache.get(w);
  if (!hit || hit.hour !== hour || hit.n !== w.companies.length) cache.set(w, (hit = { hour, n: w.companies.length, by: {}, prev: new Map(), per: undefined }));
  return hit;
}

export function table(w: World, race: Race): Table {
  const s = slot(w);
  const had = s.by[race];
  if (had) return had;
  const spots = ranked(
    intelRows(w).filter((r) => racing(r.c)),
    race,
  ).map(({ r, rank }) => ({ row: r, rank, fig: figOf(race, r) }));
  const at = new Map(spots.map((x, i) => [x.row.c.id, i]));
  return (s.by[race] = { race, spots, at });
}

/** A company's spot in a race, or null when it isn't in it (a broker, or a company that has stopped trading). */
export function spotOf(w: World, c: Company, race: Race): Spot | null {
  const t = table(w, race);
  const i = t.at.get(c.id);
  return i === undefined ? null : t.spots[i]!;
}

const today = (w: World): number => dayOf(w.t, w.cfg);

/** The last season close, when today is within `days` of it (the new season's first days). */
export function newSeason(w: World, days = 3): { day: number } | null {
  const last = w.seasonCloses.at(-1);
  if (!last) return null;
  // closeSeason runs at the end of its day: the new season's first day is the day after.
  const first = last.day + 1;
  return today(w) - first < days && today(w) >= first ? { day: first } : null;
}

/** A company in the races at yesterday's close: a carrier founded before today that hadn't stopped trading before today. */
function racedYesterday(c: Company, d: number): boolean {
  return c.role === "carrier" && c.createdDay < d && (c.liquidatingSince === null || c.liquidatingSince >= d) && (c.retiredDay === undefined || c.retiredDay >= d);
}

/**
 * Yesterday's figure, where the world holds it: Miles this season less what was earned today (Company.milesByDay, the
 * engine's own count for the daily cap); last month's record unchanged unless a month closed since. Null for the fleet
 * race (no truck count by day is kept) and on the day a season or a month turned over.
 */
function yesterdayFig(w: World, race: Race, c: Company, d: number): number | null {
  if (race === "trucks") return null;
  if (race === "miles") return Math.max(0, c.milesTotal - (c.milesByDay.day === d ? c.milesByDay.amount : 0));
  return monthKept(c);
}

/**
 * Places gained (positive) or lost since yesterday in a race, or null when yesterday's place can't be known: the fleet
 * race, a company founded today, the first day of a season (Miles start again at zero), a month that closed today or
 * yesterday. Ties share a place, as today's table does.
 */
export function sinceYesterday(w: World, c: Company, race: Race): number | null {
  const now = spotOf(w, c, race);
  const d = today(w);
  if (!now || race === "trucks" || !racedYesterday(c, d)) return null;
  if (race === "miles" && newSeason(w, 1)) return null;
  if (race === "month" && c.lastMonth && c.lastMonth.closedDay >= d - 1) return null;
  const s = slot(w);
  const key = `${race}:${c.id}`;
  let prev = s.prev.get(key);
  if (prev === undefined) {
    const mine = yesterdayFig(w, race, c, d)!;
    let above = 0;
    for (const x of w.companies) {
      if (x === c || !racedYesterday(x, d)) continue;
      if (yesterdayFig(w, race, x, d)! > mine) above++;
    }
    prev = 1 + above;
    s.prev.set(key, prev);
  }
  return prev - now.rank;
}

/** Whether two companies are based in the same part of the country: home hubs within this many miles, as the crow flies. */
export const NEAR_MI = 300;
export function crowMiles(w: World, a: number, b: number): number {
  const h1 = w.net.hubs[a];
  const h2 = w.net.hubs[b];
  if (!h1 || !h2) return Infinity;
  const r = Math.PI / 180;
  const dLat = (h2.lat - h1.lat) * r;
  const dLon = (h2.lon - h1.lon) * r;
  const q = Math.sin(dLat / 2) ** 2 + Math.cos(h1.lat * r) * Math.cos(h2.lat * r) * Math.sin(dLon / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.min(1, Math.sqrt(q)));
}
export const nearHome = (w: World, a: Company, b: Company): boolean => crowMiles(w, a.homeHub, b.homeHub) <= NEAR_MI;

/**
 * The stretch of road around a company: up to `up` spots above it and `down` below, itself included, in table order but
 * for a tie: those above are the ones strictly ahead, the next to pass, and any that share its place stand below it.
 */
export function stretch(w: World, c: Company, race: Race, up = 3, down = 2): Spot[] {
  const t = table(w, race);
  const i = t.at.get(c.id);
  if (i === undefined) return [];
  const me = t.spots[i]!;
  const ahead = me.rank - 1; // how many stand strictly ahead: the spots before the tie's first
  const rest = t.spots.slice(ahead, ahead + down + (i - ahead) + 1).filter((s) => s !== me);
  return [...t.spots.slice(Math.max(0, ahead - up), ahead), me, ...rest.slice(0, down)];
}

/** The nearest company strictly ahead (a higher figure), or null for the leader. */
export function nextUp(w: World, c: Company, race: Race): Spot | null {
  const t = table(w, race);
  const i = t.at.get(c.id);
  if (i === undefined) return null;
  const mine = t.spots[i]!.fig;
  for (let j = i - 1; j >= 0; j--) if (t.spots[j]!.fig > mine) return t.spots[j]!;
  return null;
}
/** The nearest company strictly behind, or null for the last. */
export function nextDown(w: World, c: Company, race: Race): Spot | null {
  const t = table(w, race);
  const i = t.at.get(c.id);
  if (i === undefined) return null;
  const mine = t.spots[i]!.fig;
  for (let j = i + 1; j < t.spots.length; j++) if (t.spots[j]!.fig < mine) return t.spots[j]!;
  return null;
}

/**
 * What one good load is worth in a race, from the player's own record: Miles this season over the loads delivered (while
 * no season has closed for the company, so both count the same loads); for last month, what it kept over the loads it
 * delivered. A company with no Miles yet reads the board: the middle of the open loads' loaded miles in the trailers it
 * runs, times its own Miles factor for its record (trips.ts reputationFactor), on time. Null where neither is known.
 */
export function perLoad(w: World, c: Company, race: Race): { fig: number; own: boolean } | null {
  if (race === "trucks") return null;
  if (race === "month") {
    const m = c.lastMonth;
    const kept = monthKept(c);
    return m && m.loads >= 1 && kept > 0 ? { fig: kept / m.loads, own: true } : null;
  }
  if (c.milesHistory.length === 0 && c.delivered >= 1 && c.milesTotal > 0) return { fig: c.milesTotal / c.delivered, own: true };
  const s = slot(w);
  if (s.per === undefined) s.per = boardMiles(w, c);
  return s.per === null ? null : { fig: s.per * reputationFactor(w, c), own: false };
}
function boardMiles(w: World, c: Company): number | null {
  const eqs = new Set<Equipment>((w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").map((t) => t.trailer));
  const xs: number[] = [];
  for (const l of w.loads.values()) if (l.status === "open" && (!eqs.size || eqs.has(l.equipment))) xs.push(l.miles);
  if (!xs.length) return null;
  xs.sort((a, b) => a - b);
  return xs[Math.floor(xs.length / 2)]!;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** "one good load", "two good loads", … "14 good loads". */
export const goodLoads = (n: number): string => `${WORDS[n] ?? grouped(n)} good load${n === 1 ? "" : "s"}`;
/** Good loads to make up a gap (rounded up, at least one). */
export const loadsFor = (gap: number, per: number): number => Math.max(1, Math.ceil(gap / per));

/** A race's figure as a row shows it. */
export function figText(race: Race, fig: number): string {
  if (race === "miles") return `${grouped(Math.round(fig))} Miles`;
  if (race === "trucks") return plural(fig, "truck");
  return `${fig >= 0 ? "+" : ""}${fdFull(fig)} FD`;
}

/** The same figure without its unit, for the road's rows: the race's control above them names it, and the names need the room. */
export const figShort = (race: Race, fig: number): string => (race === "month" ? `${fig >= 0 ? "+" : ""}${fdFull(fig)}` : grouped(Math.round(fig)));

/** The place a figure would hold today among the others (the company itself left out). */
export function rankIf(w: World, c: Company, race: Race, fig: number): number {
  let above = 0;
  for (const s of table(w, race).spots) if (s.row.c !== c && s.fig > fig) above++;
  return 1 + above;
}

/**
 * The gap to the next company up, said as something to do; for the leader, the lead over the next one down; for a company
 * with nothing yet in Miles, what one good load would do for its place, from the table as it stands.
 */
export function gapLine(w: World, c: Company, race: Race): string | null {
  const me = spotOf(w, c, race);
  if (!me) return null;
  const up = nextUp(w, c, race);
  const per = perLoad(w, c, race);
  if (race === "miles" && me.fig <= 0) {
    if (!per) return null;
    return `One good load, about ${grouped(Math.round(per.fig))} Miles, puts you at #${rankIf(w, c, race, per.fig)}.`;
  }
  if (!up) {
    const down = nextDown(w, c, race);
    return down ? `You're in the lead. ${down.row.c.name} is ${gapText(race, me.fig - down.fig)} behind.` : "You're in the lead.";
  }
  const gap = up.fig - me.fig;
  const name = up.row.c.name;
  if (race === "trucks") return `${name} runs ${gap === 1 ? "one more truck" : `${grouped(gap)} more trucks`} than you. Add ${gap + 1 === 1 ? "one" : WORDS[gap + 1] ?? grouped(gap + 1)} more and you pass it.`;
  if (race === "month") return `${name} kept ${fdFull(gap)} FD more than you last month${per ? `. You'd need about ${goodLoads(loadsFor(gap + 1, per.fig))} on top of your usual this month to make that up` : ""}.`;
  return `${name} is ${grouped(Math.round(gap))} Miles ahead of you${per ? `. That's about ${goodLoads(loadsFor(gap + 1, per.fig))}` : ""}.`;
}
/** Under the rival's bars: what it takes to pass it, in good loads; for a rival behind, its distance. */
export function rivalGapLine(w: World, c: Company, race: Race, rival: Spot): string | null {
  const me = spotOf(w, c, race);
  if (!me) return null;
  const gap = rival.fig - me.fig;
  if (gap <= 0) return `${gapText(race, -gap)} behind you.`;
  if (race === "trucks") return `${plural(gap + 1, "more truck")} to pass it.`;
  const per = perLoad(w, c, race);
  return `${gapText(race, gap)} to pass it${per ? `, or about ${goodLoads(loadsFor(gap + 1, per.fig))}` : ""}.`;
}
const gapText = (race: Race, gap: number): string => (race === "miles" ? `${grouped(Math.round(gap))} Miles` : race === "trucks" ? plural(gap, "truck") : `${fdFull(gap)} FD`);

/** The rival kept for a race: the company, whether it was ahead when chosen, and the day it was chosen. */
export interface Kept {
  id: number;
  ahead: boolean;
  day: number;
}
/** How far ahead (in places, a tie sharing one) a rival may pull before another is chosen. */
export const FAR_PLACES = 25;
/** How many companies ahead are looked at for a rival. */
const LOOK = 12;

/**
 * The rival a company would be given now, the same for the same table: of the nearest companies strictly ahead in the race
 * (up to LOOK of them), the nearest one based in the same part of the country (nearHome), else the nearest one ahead; for
 * the leader, the nearest one behind, from the same part of the country if one is close.
 */
export function pickRival(w: World, c: Company, race: Race): { spot: Spot; ahead: boolean } | null {
  const t = table(w, race);
  const i = t.at.get(c.id);
  if (i === undefined) return null;
  const mine = t.spots[i]!.fig;
  const pick = (dir: -1 | 1): Spot | null => {
    const seen: Spot[] = [];
    for (let j = i + dir; j >= 0 && j < t.spots.length && seen.length < LOOK; j += dir) {
      const s = t.spots[j]!;
      if (dir < 0 ? s.fig > mine : s.fig < mine) seen.push(s);
    }
    return seen.find((s) => nearHome(w, c, s.row.c)) ?? seen[0] ?? null;
  };
  const up = pick(-1);
  if (up) return { spot: up, ahead: true };
  const down = pick(1);
  return down ? { spot: down, ahead: false } : null;
}

/**
 * The rival now, from the one kept (or none): kept while it is still trading and in the race, until the company passes
 * it (a rival chosen ahead now has a lower figure) or falls more than FAR_PLACES places behind it; then a new one is
 * picked. `passed` names the rival just passed, `away` the one that pulled away. A rival chosen behind (the leader's)
 * that passes the company is kept, now ahead.
 */
export function rivalNow(w: World, c: Company, race: Race, kept: Kept | null): { spot: Spot | null; kept: Kept | null; passed: Spot | null; away: Spot | null } {
  const t = table(w, race);
  const i = t.at.get(c.id);
  const fresh = (passed: Spot | null, away: Spot | null) => {
    const p = pickRival(w, c, race);
    return { spot: p?.spot ?? null, kept: p ? { id: p.spot.row.c.id, ahead: p.ahead, day: today(w) } : null, passed, away };
  };
  if (i === undefined) return { spot: null, kept: null, passed: null, away: null };
  const j = kept && kept.id !== c.id ? t.at.get(kept.id) : undefined;
  if (j === undefined) return fresh(null, null);
  const me = t.spots[i]!;
  const k = t.spots[j]!;
  const stays = { spot: k, kept: kept!, passed: null, away: null };
  // Let go only for another: the nearest ahead can itself stand more than FAR_PLACES up, past a long tie.
  const another = () => pickRival(w, c, race)?.spot !== k;
  if (kept!.ahead) {
    if (me.fig > k.fig) return fresh(k, null);
    return me.rank - k.rank > FAR_PLACES && another() ? fresh(null, k) : stays;
  }
  if (k.fig > me.fig) return { ...stays, kept: { ...kept!, ahead: true } };
  return k.rank - me.rank > FAR_PLACES && another() ? fresh(null, null) : stays;
}

/**
 * One line on what the rival did lately, where the world holds it: the loads the player's dispatcher bid on that it took
 * (roundresult.ts takers, over the dispatcher's log), how many since when and the newest's lane, else a load it is hauling
 * out of the player's home city now. Null when there is neither.
 */
export function rivalLately(w: World, c: Company, rival: Company): string | null {
  const took = takers(w, c).find((x) => x.companyId === rival.id);
  if (took) {
    const e = took.last;
    const from = (e.fromPlace !== undefined ? w.net.places[e.fromPlace]?.name : undefined) ?? null;
    const to = (e.toPlace !== undefined ? w.net.places[e.toPlace]?.name : undefined) ?? null;
    return took.n >= 2 ? ROUNDLINE.ranksMany(took.n, shortDate(dayOf(took.firstT, w.cfg)), from, to) : ROUNDLINE.ranksOne(shortDate(dayOf(e.t, w.cfg)), from, to);
  }
  let n = 0;
  for (const l of w.loads.values()) if (l.carrierId === rival.id && l.origin === c.homeHub && (l.status === "assigned" || l.status === "inTransit")) n++;
  const home = w.net.hubs[c.homeHub]?.name ?? "";
  return n ? `Hauling ${n === 1 ? "a load" : `${WORDS[n] ?? n} loads`} out of ${home} now.` : null;
}

/** The trailer a company's first truck pulls, for its small truck on the road. */
export const firstTrailer = (w: World, c: Company): Equipment => (w.trucksByCompany.get(c.id) ?? []).find((t) => t.status !== "retired")?.trailer ?? "van";

/** The device's memory, per company in its world (scope: state.ts markKey): the rival kept for each race, and a pass not yet seen. */
export interface RankMemory {
  kept: Partial<Record<Race, Kept>>;
  passed?: { race: Race; id: number; name: string; next: number | null; day: number };
  /** A rival that pulled more than FAR_PLACES ahead and was let go: said for the day it happened. */
  away?: { race: Race; name: string; day: number };
}
const KEY = "lanes.ranks.v1";
export function readMemory(scope: string): RankMemory {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, RankMemory>;
    const m = all[scope];
    return m && typeof m === "object" && m.kept && typeof m.kept === "object" ? m : { kept: {} };
  } catch {
    return { kept: {} };
  }
}
export function writeMemory(scope: string, m: RankMemory): void {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, RankMemory>;
    all[scope] = m;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: the rival is picked afresh from the table */
  }
}

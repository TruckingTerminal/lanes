import { dayOf, type Company, type World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";
import { worldMark } from "./onboard.js";
import { hearRival, radioPlayer } from "./radio.js";
import { intelRows } from "./intel.js";
import { crowMiles, perLoad, racing } from "./ranks.js";

/**
 * Rivals (ui/panels/Intel.tsx): every carrier's week, read from the world once a game hour (books.ts afterHour), so a
 * reload's replay and another device rebuild the same weeks. Only what Intel and Ranks already show of a company is read:
 * Miles, loads delivered and on time (the engine's own counts), trucks, and the loads its trucks carry, which the map and
 * the board show. Never cash, bids, loans or plans. Page state only: nothing here is written to the world.
 *
 * A week runs Monday to Sunday (the engine's weekly close comes at the end of every seventh day). The race against a
 * rival is three figures of the week: loads delivered, Miles and loads on time. Each is won by the higher; the week by
 * whoever wins more of the three.
 */

/** One company's week: the three figures, and its trucks when the week closed (or now, for the week in progress). */
export interface Week {
  wk: number;
  loads: number;
  miles: number;
  onTime: number;
  trucks: number;
}

/** One company as the store keeps it. */
interface CoLog {
  cur: Week;
  /** Closed weeks, oldest first, at most KEEP_WEEKS. */
  past: Week[];
  /** The engine's counts at the last reading. */
  miles: number;
  delivered: number;
  onTime: number;
  trucks: number;
  /** The last change in trucks: the day, and the count before and after. */
  move: { day: number; from: number; to: number } | null;
  /** The trucks when the store first read it, and that day. */
  first: { day: number; trucks: number };
  /** Loads delivered this week and last, by lane ("from>to", markets). */
  lanes: Map<string, number>;
  lastLanes: Map<string, number>;
  /** The last load seen delivered: its lane and the day. */
  lastLoad: { a: number; b: number; day: number } | null;
}

interface Store {
  hour: number;
  /** The game day of the first reading: weeks before it were not seen. */
  since: number;
  cos: Map<number, CoLog>;
  /** The loads on carriers' trucks at the last reading: the company and the lane. */
  seen: Map<number, { co: number; a: number; b: number }>;
}

/** Closed weeks kept for each company. */
export const KEEP_WEEKS = 12;
const STORES = new WeakMap<World, Store>();
keepNote("rivals", STORES);

export const weekOf = (day: number): number => Math.floor(day / 7);
const today = (w: World): number => dayOf(w.t, w.cfg);
const truckCount = (w: World, c: Company): number => (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").length;
const blank = (wk: number, trucks: number): Week => ({ wk, loads: 0, miles: 0, onTime: 0, trucks });

function freshLog(w: World, c: Company, wk: number, day: number): CoLog {
  const n = truckCount(w, c);
  return { cur: blank(wk, n), past: [], miles: c.milesTotal, delivered: c.delivered, onTime: c.onTime, trucks: n, move: null, first: { day, trucks: n }, lanes: new Map(), lastLanes: new Map(), lastLoad: null };
}

/** One hour's reading of every carrier. */
export function readRivals(w: World): void {
  const hour = Math.floor(w.t / 60);
  let s = STORES.get(w);
  // The hour just ended belongs to the week its last minute was in: midnight on Monday closes Sunday's.
  const day = dayOf(Math.max(0, w.t - 1), w.cfg);
  const wk = weekOf(day);
  if (!s) STORES.set(w, (s = { hour: -1, since: day, cos: new Map(), seen: new Map() }));
  if (s.hour === hour) return;
  s.hour = hour;
  const decay = w.cfg.seasonClose.enabled ? w.cfg.seasonClose.reputationDecay : 0;
  // The engine's counts go up by one a load, and shrink by a share at a season's close (season.ts keepRecord).
  const rise = (now: number, was: number): number => Math.max(0, Math.round(now - (now < was - 1e-6 ? was * (1 - decay) : was)));
  for (const c of w.companies) {
    if (c.role !== "carrier") continue;
    let L = s.cos.get(c.id);
    if (!L) {
      s.cos.set(c.id, freshLog(w, c, wk, day));
      continue;
    }
    const n = truckCount(w, c);
    if (L.cur.wk !== wk) {
      L.past.push({ ...L.cur, trucks: L.trucks });
      if (L.past.length > KEEP_WEEKS) L.past.splice(0, L.past.length - KEEP_WEEKS);
      L.cur = blank(wk, n);
      L.lastLanes = L.lanes;
      L.lanes = new Map();
    }
    // Miles start again at zero at a season's close: what stands now was earned since.
    L.cur.miles += c.milesTotal >= L.miles ? c.milesTotal - L.miles : c.milesTotal;
    L.cur.loads += rise(c.delivered, L.delivered);
    L.cur.onTime += rise(c.onTime, L.onTime);
    L.miles = c.milesTotal;
    L.delivered = c.delivered;
    L.onTime = c.onTime;
    if (n !== L.trucks) L.move = { day, from: L.trucks, to: n };
    L.trucks = n;
    L.cur.trucks = n;
  }
  // The lanes: a load seen on a carrier's truck, gone from its truck and from the world, was delivered.
  const now = new Map<number, { co: number; a: number; b: number }>();
  for (const t of w.trucks) {
    if (t.loadId === null || !t.companyId) continue;
    const l = w.loads.get(t.loadId);
    if (l) now.set(l.id, { co: t.companyId, a: l.origin, b: l.dest });
  }
  for (const [id, x] of s.seen) {
    if (now.has(id) || w.loads.has(id)) continue;
    const L = s.cos.get(x.co);
    if (!L) continue;
    const k = `${x.a}>${x.b}`;
    L.lanes.set(k, (L.lanes.get(k) ?? 0) + 1);
    L.lastLoad = { a: x.a, b: x.b, day };
  }
  s.seen = now;
}

/** Days between two rival lines on the radio: a rival passing is news, the same race see-sawing is not. */
export const RADIO_GAP_DAYS = 2;

/**
 * The player's rivals as last read, for the radio: whether each stood ahead in the week, and its trucks. A rival is heard
 * passing the player once a week at most, and no rival line comes within RADIO_GAP_DAYS of the last. Only while a world
 * is on screen with its player (a replay has none), so nothing is heard for hours read in a reload.
 */
const WATCH = new WeakMap<World, { last: number; told: Set<string>; by: Map<number, { ahead: boolean; trucks: number }> }>();
export function watchRivals(w: World): void {
  const me = radioPlayer(w);
  if (!me || me.role !== "carrier") return;
  const ids = readKept(worldMark(w, me, "rivals")) ?? pageKept.get(worldMark(w, me, "rivals")) ?? [];
  let s = WATCH.get(w);
  if (!s) WATCH.set(w, (s = { last: -Infinity, told: new Set(), by: new Map() }));
  const day = today(w);
  const week = weekOf(day);
  const mine = thisWeek(w, me);
  for (const id of ids) {
    const c = w.companies[id - 1];
    if (!c || !racing(c)) continue;
    const theirs = thisWeek(w, c);
    const ahead = resultOf(mine, theirs) === "lost" && theirs.loads > 0;
    const trucks = truckCount(w, c);
    const was = s.by.get(id);
    s.by.set(id, { ahead, trucks });
    if (!was || day - s.last < RADIO_GAP_DAYS) continue;
    const key = ahead && !was.ahead ? `rivalahead:${id}:${week}` : trucks < was.trucks && trucks > 0 ? `rivalshrank:${id}:${day}` : null;
    if (!key || s.told.has(key)) continue;
    if (hearRival(w, me, c, key.startsWith("rivalahead") ? "rivalahead" : "rivalshrank", trucks, key)) {
      s.told.add(key);
      s.last = day;
    }
  }
}

afterHour((w) => {
  readRivals(w);
  watchRivals(w);
});

const storeOf = (w: World): Store | null => STORES.get(w) ?? null;

/** A company's week in progress (zeros before the store has read it). */
export function thisWeek(w: World, c: Company): Week {
  const L = storeOf(w)?.cos.get(c.id);
  const wk = weekOf(today(w));
  return L && L.cur.wk === wk ? L.cur : blank(wk, truckCount(w, c));
}

/** A company's closed weeks, oldest first: the last one too in the hour after midnight on Monday, before the reading closes it. */
export function pastWeeks(w: World, c: Company): readonly Week[] {
  const L = storeOf(w)?.cos.get(c.id);
  if (!L) return [];
  return L.cur.wk < weekOf(today(w)) ? [...L.past, L.cur] : L.past;
}

/** The first day the store read the world: the weeks before it are not known. */
export const readSince = (w: World): number | null => storeOf(w)?.since ?? null;

/** The three figures of a race, in the order they are shown. */
export const FIGS = ["loads", "miles", "onTime"] as const;
export type Fig = (typeof FIGS)[number];

/** A week's score from the first company's side: figures won, figures lost. */
export function score(a: Week, b: Week): { won: number; lost: number } {
  let won = 0;
  let lost = 0;
  for (const f of FIGS) {
    if (a[f] > b[f] + 1e-9) won++;
    else if (b[f] > a[f] + 1e-9) lost++;
  }
  return { won, lost };
}
export type Result = "won" | "lost" | "level";
export const resultOf = (a: Week, b: Week): Result => {
  const s = score(a, b);
  return s.won > s.lost ? "won" : s.lost > s.won ? "lost" : "level";
};

/** The closed weeks both companies were read through, newest last, each with its result from `me`'s side. */
export function pastResults(w: World, me: Company, them: Company, n = 6): { wk: number; result: Result }[] {
  const mine = new Map(pastWeeks(w, me).map((x) => [x.wk, x]));
  const out: { wk: number; result: Result }[] = [];
  for (const t of pastWeeks(w, them)) {
    const m = mine.get(t.wk);
    if (m) out.push({ wk: t.wk, result: resultOf(m, t) });
  }
  return out.slice(-n);
}

/** Weeks in a row ending last week with the same result, and that result; null before any closed week. */
export function runOf(results: readonly { result: Result }[]): { result: Result; n: number } | null {
  const last = results.at(-1);
  if (!last) return null;
  let n = 0;
  for (let i = results.length - 1; i >= 0 && results[i]!.result === last.result; i--) n++;
  return { result: last.result, n };
}

/** Miles one load brings a company: its own weeks read so far, else its season's record, else what the board says for it. */
export function milesPerLoad(w: World, c: Company): number {
  const L = storeOf(w)?.cos.get(c.id);
  if (L) {
    let mi = L.cur.miles;
    let n = L.cur.loads;
    for (const x of L.past) (mi += x.miles), (n += x.loads);
    if (n >= 2 && mi > 0) return mi / n;
  }
  const p = perLoad(w, c, "miles");
  return p && p.fig > 0 ? p.fig : 400;
}

/**
 * The fewest loads `a` must add to its week to win it against `b` as `b` stands (each load counting one delivered, its
 * Miles as `a`'s own loads bring, and on time), or null past `cap`.
 */
export function loadsToWin(a: Week, b: Week, per: number, cap = 12): number | null {
  for (let k = 0; k <= cap; k++) {
    const x = { ...a, loads: a.loads + k, miles: a.miles + k * per, onTime: a.onTime + k };
    if (resultOf(x, b) === "won") return k;
  }
  return null;
}

/** The lane a company ran most this week (last week's on a Monday with none yet), with how many times. */
export function topLane(w: World, c: Company): { a: number; b: number; n: number; last: boolean } | null {
  const L = storeOf(w)?.cos.get(c.id);
  if (!L) return null;
  const pick = (m: Map<string, number>) => {
    let best: [string, number] | null = null;
    for (const e of m) if (!best || e[1] > best[1]) best = e;
    return best;
  };
  const now = pick(L.lanes);
  const last = !now && today(w) % 7 === 0 ? pick(L.lastLanes) : null;
  const x = now ?? last;
  if (!x) return null;
  const [a, b] = x[0].split(">").map(Number) as [number, number];
  return { a, b, n: x[1], last: !now };
}

/** The last load the store saw a company deliver: its lane (markets) and the day. */
export const lastLoad = (w: World, c: Company): { a: number; b: number; day: number } | null => storeOf(w)?.cos.get(c.id)?.lastLoad ?? null;
/** The last change in a company's trucks the store saw. */
export const truckMove = (w: World, c: Company): { day: number; from: number; to: number } | null => storeOf(w)?.cos.get(c.id)?.move ?? null;
/** The trucks a company had when the store first read it, and that day. */
export const firstSeen = (w: World, c: Company): { day: number; trucks: number } | null => storeOf(w)?.cos.get(c.id)?.first ?? null;

// --- Choosing ------------------------------------------------------------------------------

/** How far apart two carriers are in size: trucks first, then Miles this season, on a log scale. */
export function sizeGap(w: World, a: Company, b: Company): number {
  const ta = truckCount(w, a);
  const tb = truckCount(w, b);
  return 1.5 * Math.abs(Math.log((ta + 1) / (tb + 1))) + Math.abs(Math.log((a.milesTotal + 500) / (b.milesTotal + 500)));
}

/** Companies another person runs count as this much nearer, so a person comes before a computer of about the same size. */
const PERSON = 0.8;

/** Who can be a rival: a carrier still trading, not the player's own (nor its brokerage's partner). */
export const canRival = (me: Company, c: Company): boolean => racing(c) && c.id !== me.id && c.id !== me.partnerId;

/**
 * The rivals chosen for a company: one based in its own city (else the nearest city), then the nearest in size; a company
 * another person runs before a computer's of about the same size. The same for the same world.
 */
export function pickRivals(w: World, me: Company, n = 3, not: readonly number[] = []): number[] {
  const cands = intelRows(w)
    .map((r) => r.c)
    .filter((c) => canRival(me, c) && !not.includes(c.id));
  const cost = (c: Company) => sizeGap(w, me, c) - (c.human ? PERSON : 0);
  const bySize = [...cands].sort((a, b) => cost(a) - cost(b) || a.id - b.id);
  const out: number[] = [];
  const home = bySize.find((c) => c.homeHub === me.homeHub) ?? [...cands].sort((a, b) => crowMiles(w, me.homeHub, a.homeHub) - crowMiles(w, me.homeHub, b.homeHub) || cost(a) - cost(b))[0];
  if (home) out.push(home.id);
  for (const c of bySize) {
    if (out.length >= n) break;
    if (!out.includes(c.id)) out.push(c.id);
  }
  return out;
}

/** Suggestions to swap a rival for: the nearest in size not already kept. */
export const swapChoices = (w: World, me: Company, kept: readonly number[], n = 4): number[] => pickRivals(w, me, n, kept).slice(0, n);

// --- The device's choice -----------------------------------------------------------------

const KEY = "lanes.rivals.v1";
/** The rivals kept on this device for a company in its world (scope: onboard.ts worldMark), or null before any. */
export function readKept(scope: string): number[] | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    const v = all[scope];
    return Array.isArray(v) && v.every((x) => typeof x === "number") ? (v as number[]) : null;
  } catch {
    return null;
  }
}
let pageKept = new Map<string, number[]>();
export function writeKept(scope: string, ids: number[]): void {
  pageKept.set(scope, ids);
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    all[scope] = ids;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked: pageKept holds them for this page */
  }
}

/** The player's rivals: those kept on this device, else three chosen now and kept. */
export function rivalsOf(w: World, me: Company, scope: string): number[] {
  const kept = readKept(scope) ?? pageKept.get(scope);
  if (kept && kept.length) return kept.filter((id) => !!w.companies[id - 1]);
  const ids = pickRivals(w, me);
  if (ids.length) writeKept(scope, ids);
  return ids;
}
/** Puts `id` in place of the rival at `slot` (a company already kept elsewhere changes place with it). */
export function swapRival(scope: string, ids: readonly number[], slot: number, id: number): number[] {
  const next = [...ids];
  const at = next.indexOf(id);
  if (at >= 0) next[at] = next[slot]!;
  next[slot] = id;
  writeKept(scope, next);
  return next;
}
/** Resets the page's own copy (tests). */
export const resetKeptForTests = (): void => {
  pageKept = new Map();
};

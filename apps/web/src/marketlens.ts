import type { Equipment } from "@lanes/config";
import { crewed, dispatchProfile, hubHours, hubMiles, hubOpen, legalDrivingMin, openMapOn, operatingTrucks, planIndex, profitAt, resting, transitMinutes, trueBreakEven, EQUIPMENT, type Company, type Load, type Truck, type TruckSpec, type World } from "@lanes/engine";
import { motion } from "./motion.js";
import { bumpData, isPhone, myTrucks, S } from "./state.js";
import { emptyRun, type EmptyRun } from "./rolling.js";
import { newOwnerDispatch, STARTER_TRUCK } from "./breakeven.js";

/**
 * The market view (Rates and the map's market lens): what a day's work pays out of each market for a trailer, from the open
 * loads posted there, ranked among all the markets with the chance those loads are still there (worthOf); loads per truck as Rates always read it (w.lastRatioEq, last round's;
 * w.reloadIndex, the same smoothed over rates.reloadSmoothingRounds, about the week before) for the share of trucks that
 * get a load and for the moves; and the three markets a truck does best to head for from where it stands.
 */

/** A market's band, by its rank among the markets for the trailer: the best quarter hot, the last quarter and any with no load slow. */
export type Band = "hot" | "fair" | "slow";
export const BAND_WORD: Record<Band, string> = { hot: "Hot", fair: "Fair", slow: "Slow" };
/** The lens's colours: warm for hot, the map's gold for fair, cool for slow. Each band has its own mark too. */
export const BAND_COLOR: Record<Band, string> = { hot: "#ff7b45", fair: "#ffd96a", slow: "#62b6ff" };
/** How many markets each end band holds: a quarter of them (15 of 60). */
export const quarterOf = (w: World): number => Math.round(w.net.hubs.length / 4);
/**
 * The end bands' size the lens ranks by: with freight.openMap on, a quarter of the open cities, at least one, since a
 * closed city is no market; with it off, quarterOf.
 */
export function bandQuarter(w: World): number {
  if (!openMapOn(w)) return quarterOf(w);
  const open = w.net.hubs.reduce((n, _, i) => n + Number(hubOpen(w, i)), 0);
  return Math.max(1, Math.round(open / 4));
}

/**
 * Which way a market moves: last round's loads per truck against its smoothed figure, up or down by at least 15% and
 * 0.15 loads a truck; 0 until the smoothing has had its rounds (a world's first week has no week before).
 */
export function trendOf(ratio: number, reload: number): -1 | 0 | 1 {
  if (ratio >= reload * 1.15 && ratio - reload >= 0.15) return 1;
  if (ratio * 1.15 <= reload && reload - ratio >= 0.15) return -1;
  return 0;
}
export const trendReady = (w: World): boolean => w.round >= w.cfg.rates.reloadSmoothingRounds;

export interface Market {
  i: number;
  ratio: number;
  reload: number;
  band: Band;
  trend: -1 | 0 | 1;
  /** Open loads posted there for the trailer, their average book-now rate a mile and pay a load (null with none). */
  n: number;
  rate: number | null;
  pay: number | null;
  /** The share of trucks that get a load there: loads a truck, at most 1. */
  share: number;
  /** Of its best three loads by profit a day: the mean profit at Book now (FD) and the mean days loaded; null with none. */
  profit: number | null;
  days: number | null;
  /** What a day's work pays there: the best three loads' mean profit a day, times the share; null with no load posted. */
  day: number | null;
  /** Its place among the markets for the trailer by worthOf, 1 the best; the markets with no load last. */
  rank: number;
}

const mid = (r: readonly [number, number]): number => (r[0] + r[1]) / 2;
/** A load's time loaded, as the truck's usual plan runs it (windows.ts Run.haul, usualFreeOf's dwells): the loading, the legal drive and the unloading. */
function loadedDays(w: World, l: Load, hoursPerDay: number): number {
  const ops = w.cfg.equipmentOps;
  const flat = ops.enabled && l.equipment === "flatbed";
  const dwell = mid(w.cfg.dwell.loadMinutes) + mid(w.cfg.dwell.unloadMinutes) + (flat ? mid(ops.flatbedSecureMinutes) + mid(ops.flatbedUntarpMinutes) : 0);
  return Math.max(60, dwell + transitMinutes(w.cfg, l.routeHours, hoursPerDay)) / w.cfg.time.gameMinutesPerDay;
}
/** The legal driving hours a day for a truck (safety.ts legalDrivingMin); a plain truck's with none. */
const hoursPerDayOf = (w: World, t: Truck | undefined): number => (t ? legalDrivingMin(w, t) / 60 : w.cfg.hos.drivingHoursPerDay);

/**
 * The truck a trailer's market is priced for: the truck in view when it pulls that trailer, else the starter's truck with
 * that trailer (breakeven.ts STARTER_TRUCK, the board's plain truck).
 */
const specFor = (t: Truck | undefined, eq: Equipment): { spec: TruckSpec; truck: Truck | undefined } => (t && t.trailer === eq ? { spec: t, truck: t } : { spec: { ...STARTER_TRUCK, trailer: eq }, truck: undefined });

let memo: { w: World | null; hour: number; at: Map<string, Market[]> } = { w: null, hour: -1, at: new Map() };
/**
 * Every market for a trailer, in hub order, priced for the company's truck `t` (or a plain one): each open load posted
 * there, at Book now, with no empty miles to it, through the board's own arithmetic (trueBreakEven at the company's dispatch
 * profile, profitAt) over its days loaded; the best three by profit a day make the market's figure. One pass over the open
 * loads, kept for the game hour.
 */
export function markets(w: World, eq: Equipment, c?: Company, t?: Truck): Market[] {
  const hour = Math.floor(w.t / 60);
  if (memo.w !== w || memo.hour !== hour) memo = { w, hour, at: new Map() };
  const { spec, truck } = specFor(t, eq);
  const key = `${eq}:${c?.id ?? 0}:${truck?.id ?? 0}`;
  const hit = memo.at.get(key);
  if (hit) return hit;
  const e = EQUIPMENT.indexOf(eq);
  const H = w.net.hubs.length;
  const prof = c ? dispatchProfile(w, c, operatingTrucks(w, c.id)) : newOwnerDispatch(w);
  const perDayH = hoursPerDayOf(w, truck);
  const cnt = new Array<number>(H).fill(0);
  const perMi = new Array<number>(H).fill(0);
  const fd = new Array<number>(H).fill(0);
  // Each market's best three loads by profit a day: [profit, days, profit a day], kept sorted, best first.
  const best: [number, number, number][][] = Array.from({ length: H }, () => []);
  for (const l of w.loads.values()) {
    if (l.status !== "open" || l.equipment !== eq) continue;
    cnt[l.origin]!++;
    perMi[l.origin]! += l.bookNow;
    fd[l.origin]! += l.bookNow * l.miles;
    // As the board offers them (board.ts boardRows): not the company's own, not another's tender, not held.
    if (c && l.brokerId === c.id) continue;
    if (l.tenderedTo !== 0 && l.tenderedTo !== c?.id) continue;
    if (l.hold) continue;
    const be = trueBreakEven(w, spec, l, 0, 0, prof.foresightDays, prof.reloadWeight);
    const profit = profitAt(w, spec, l.bookNow, be, l.miles, l);
    const days = loadedDays(w, l, perDayH);
    const b = best[l.origin]!;
    const x: [number, number, number] = [profit, days, profit / days];
    if (b.length < 3 || x[2] > b[b.length - 1]![2]) {
      b.push(x);
      b.sort((p, q) => q[2] - p[2]);
      if (b.length > 3) b.pop();
    }
  }
  const ready = trendReady(w);
  const out = w.net.hubs.map((_, i): Market => {
    const ratio = w.lastRatioEq[planIndex(i, e)] ?? 1;
    const reload = w.reloadIndex[planIndex(i, e)] ?? 1;
    const k = cnt[i]!;
    const b = best[i]!;
    const share = Math.min(1, Math.max(0, ratio));
    const mean = (j: number) => b.reduce((s, x) => s + x[j]!, 0) / b.length;
    const has = b.length > 0;
    return { i, ratio, reload, band: "slow", trend: ready ? trendOf(ratio, reload) : 0, n: k, rate: k ? perMi[i]! / k : null, pay: k ? fd[i]! / k : null, share, profit: has ? mean(0) : null, days: has ? mean(1) : null, day: has ? mean(2) * share : null, rank: 0 };
  });
  // With freight.openMap on, the open cities are ranked among themselves and a closed one, no market, is slow after them.
  if (openMapOn(w)) {
    const open = out.filter((m) => hubOpen(w, m.i));
    rankMarkets(open, bandQuarter(w));
    out.filter((m) => !hubOpen(w, m.i)).forEach((m, k) => ((m.band = "slow"), (m.rank = open.length + k + 1)));
  } else rankMarkets(out, quarterOf(w));
  memo.at.set(key, out);
  return out;
}

/** How likely a market's good loads are still there for a truck that has yet to reach it: a half with one posted, near one with many. */
export const stillThere = (n: number): number => n / (n + 1);
/** What a market ranks by: its day's pay times that chance, so one rich load alone doesn't make a city hot; -Infinity with no load. */
export const worthOf = (m: { day: number | null; n: number }): number => (m.day === null ? -Infinity : m.day > 0 ? m.day * stillThere(m.n) : m.day);

/**
 * The ranks and bands: by what a day's work pays there (worthOf), ties by loads a truck, then posted loads, then hub order;
 * the markets with no load posted last. The best `q` hot; the last `q` and any with no load slow; the rest fair.
 */
export function rankMarkets(all: Market[], q: number): void {
  const order = [...all].sort((a, b) => (a.day === null ? 1 : 0) - (b.day === null ? 1 : 0) || (a.day === null ? 0 : worthOf(b) - worthOf(a)) || b.ratio - a.ratio || b.n - a.n || a.i - b.i);
  order.forEach((m, k) => {
    m.rank = k + 1;
    m.band = m.day === null || k >= all.length - q ? "slow" : k < q ? "hot" : "fair";
  });
}

/** How many markets the view draws hot for the trailer (the key's and Rates' "best N"): quarterOf with freight.openMap off. */
export const hotShown = (w: World, eq: Equipment): number => (openMapOn(w) ? viewMarkets(w, eq).filter((m) => m.band === "hot").length : quarterOf(w));

/** The markets for the trailer as the player's view prices them: for the player's company and its truck in view. */
export function viewMarkets(w: World, eq: Equipment): Market[] {
  const c = S.game?.carrier ?? S.game?.player ?? undefined;
  return markets(w, eq, c, c ? truckInView() : undefined);
}

/** The markets moving most, up and down, three each: the largest change in loads a truck against the week before first. */
export function movers(w: World, eq: Equipment, many = 3): { up: Market[]; down: Market[] } {
  const all = viewMarkets(w, eq);
  const by = (m: Market) => m.ratio / Math.max(0.01, m.reload);
  return {
    up: all.filter((m) => m.trend > 0).sort((a, b) => by(b) - by(a) || a.i - b.i).slice(0, many),
    down: all.filter((m) => m.trend < 0).sort((a, b) => by(a) - by(b) || a.i - b.i).slice(0, many),
  };
}

// --- The truck in view ------------------------------------------------------------------

/** The truck the market is read for: the one selected, else the first idle one, else the first. */
export function truckInView(): Truck | undefined {
  const ts = myTrucks();
  return ts.find((t) => t.id === S.selTruck) ?? ts.find((t) => t.status === "idle") ?? ts[0];
}

/**
 * Why a truck can't be sent empty now, or null when it can: as the Truck card offers Send to (idle and not resting, or
 * turned while running empty), with a driver in the seat (actions.ts reposition_truck). With `hub`, the city it would be
 * sent to: "closed" first while the map hasn't opened it (freight.openMap), since no truck runs empty there.
 */
export function sendWhy(w: World, t: Truck): "noDriver" | "resting" | "busy" | null;
export function sendWhy(w: World, t: Truck, hub: number): "closed" | "noDriver" | "resting" | "busy" | null;
export function sendWhy(w: World, t: Truck, hub?: number): "closed" | "noDriver" | "resting" | "busy" | null {
  if (hub !== undefined && !hubOpen(w, hub)) return "closed";
  const moves = t.status === "idle" || (t.status === "repositioning" && w.cfg.labor.turnWhileEmpty);
  if (!moves) return "busy";
  if (!crewed(t)) return "noDriver";
  if (t.status === "idle" && resting(w, t)) return "resting";
  return null;
}
export const canSend = (w: World, t: Truck): boolean => sendWhy(w, t) === null;

/** Where a truck is next free: where it stands when it can be sent; else the end of its booked work. */
export function freeHub(w: World, t: Truck): number {
  if (sendWhy(w, t) !== "busy") return t.hub;
  const next = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
  if (next) return next.dest;
  const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
  if (l) return l.dest;
  return t.status === "repositioning" ? t.targetHub : t.hub;
}

let synced: number | null | undefined;
/**
 * The trailer the market is read for: Rates' pick (S.ratesEq), taken from the truck in view's trailer whenever that truck
 * changes, so the lens and Rates open on the truck's own market and a pick holds until another truck is in view.
 */
export function marketEq(): Equipment {
  const t = truckInView();
  const id = t?.id ?? null;
  if (id !== synced) {
    synced = id;
    if (t && S.ratesEq !== t.trailer) {
      S.ratesEq = t.trailer;
      setTimeout(bumpData, 0);
    }
  }
  return S.ratesEq;
}

// --- The three best markets for a truck -----------------------------------------------------

/** How far a pick may be from where the truck is free: about a day's drive. */
export const REACH_MI = 700;
export interface Pick {
  m: Market;
  /** The truck is there (or will be free there). */
  here: boolean;
  /** Road miles from where the truck is free. */
  mi: number;
  /** The empty run there (rolling.ts emptyRun, the Truck card's own price); null where it is, or with no truck. */
  run: EmptyRun | null;
  /** Profit a day with the run in it: the market's day's pay less the run, over the days loaded and empty. */
  perDay: number;
}

/**
 * A pick's profit a day: (the best three's mean profit times the share, less the run) over (their days loaded plus the run's
 * days); for a truck that has a run to make first, with the chance those loads are still there (stillThere).
 */
export const pickPerDay = (m: Market, runFd: number, runDays: number): number => (m.profit! * m.share * (runDays > 0 && m.profit! > 0 ? stillThere(m.n) : 1) - runFd) / (m.days! + runDays);

let pickMemo: { w: World | null; hour: number; at: Map<string, Pick[]> } = { w: null, hour: -1, at: new Map() };
/**
 * The three markets best for a truck from where it is free, for its own trailer: of the open markets (freight.openMap)
 * within REACH_MI with a load it may book, the most profit a day with the empty run in it (pickPerDay). Where the truck stands counts with no run. With
 * no truck, read from home with the run left out. Kept for the game hour and the truck's state.
 */
export function bestMarkets(w: World, c: Company, t: Truck | undefined, eq: Equipment, many = 3): Pick[] {
  const hour = Math.floor(w.t / 60);
  if (pickMemo.w !== w || pickMemo.hour !== hour) pickMemo = { w, hour, at: new Map() };
  const from = t ? freeHub(w, t) : c.homeHub;
  const key = `${c.id}:${eq}:${many}:${from}:${t ? `${t.id}:${t.status}:${t.hub}:${t.targetHub}:${t.driverId}` : "-"}`;
  const hit = pickMemo.at.get(key);
  if (hit) return hit;
  const all = markets(w, eq, c, t);
  const perDayH = hoursPerDayOf(w, t);
  const dayMin = w.cfg.time.gameMinutesPerDay;
  const scored = all
    .filter((m) => m.day !== null && hubOpen(w, m.i) && (m.i === from || hubMiles(w, from, m.i) <= REACH_MI))
    .map((m): Pick => {
      const here = m.i === from;
      const run = t && !here ? emptyRun(w, t, from, m.i) : null;
      const runDays = here ? 0 : transitMinutes(w.cfg, hubHours(w, from, m.i), perDayH) / dayMin;
      return { m, here, mi: here ? 0 : hubMiles(w, from, m.i), run, perDay: pickPerDay(m, run?.runFd ?? 0, runDays) };
    });
  scored.sort((a, b) => b.perDay - a.perDay || a.mi - b.mi || a.m.i - b.m.i);
  const out = scored.slice(0, many);
  pickMemo.at.set(key, out);
  return out;
}

/** The truck in view's picks while the lens shows its own trailer (the map's 1, 2, 3); none otherwise. */
export function viewPicks(w: World, eq: Equipment): Pick[] {
  const c = S.game?.carrier ?? S.game?.player;
  if (!c) return [];
  const t = truckInView();
  if ((t?.trailer ?? eq) !== eq) return [];
  return bestMarkets(w, c, t, eq);
}

// --- The lens on the map ----------------------------------------------------------------------

let pinned = false;
let offOnRates = false;
let wasRates = false;
/** Whether the map shows the market lens: while Rates is open (unless turned off there), else when its button pinned it. */
export function lensOn(): boolean {
  const rates = S.tab === "rates";
  if (rates && !wasRates) offOnRates = false;
  wasRates = rates;
  return rates ? !offOnRates : pinned;
}
export function toggleLens(): void {
  if (S.tab === "rates") offOnRates = !offOnRates;
  else pinned = !pinned;
  bumpData();
}

const glows = new Map<Band, HTMLCanvasElement>();
/** A soft round glow in a band's colour, 64 px, drawn scaled. */
function glow(b: Band): HTMLCanvasElement {
  let g = glows.get(b);
  if (g) return g;
  g = document.createElement("canvas");
  g.width = g.height = 64;
  const x = g.getContext("2d")!;
  const grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  const [r, gg, bb] = [1, 3, 5].map((o) => parseInt(BAND_COLOR[b].slice(o, o + 2), 16));
  const a = b === "fair" ? 0.55 : 0.72;
  grad.addColorStop(0, `rgba(${r},${gg},${bb},${a})`);
  grad.addColorStop(0.45, `rgba(${r},${gg},${bb},${(a * 0.6).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${r},${gg},${bb},0)`);
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 64);
  glows.set(b, g);
  return g;
}

const INK = "#090c17";
/**
 * A band's mark at (X, Y), `m` device pixels across its core: hot a ringed disc, fair a ring, slow a short bar. `simple`: the
 * plain small form (a phone's whole-country view), a thin ring for fair and a short bar for slow.
 */
function mark(ctx: CanvasRenderingContext2D, b: Band, X: number, Y: number, m: number, edge: number, simple = false): void {
  const col = BAND_COLOR[b];
  if (b === "slow") {
    const w = Math.round(m * (simple ? 1.4 : 2.4));
    const h = Math.max(2 * edge, Math.round(m * (simple ? 0.5 : 0.8)));
    ctx.fillStyle = INK;
    ctx.fillRect(Math.round(X - w / 2) - edge, Math.round(Y - h / 2) - edge, w + 2 * edge, h + 2 * edge);
    ctx.fillStyle = col;
    ctx.fillRect(Math.round(X - w / 2), Math.round(Y - h / 2), w, h);
    return;
  }
  const ring = b === "hot" ? m * 1.9 : m * (simple ? 0.8 : 1.35);
  ctx.lineWidth = (simple ? 2.5 : 3) * edge;
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(X, Y, ring, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = (simple ? 1 : 1.5) * edge;
  ctx.strokeStyle = col;
  ctx.stroke();
  if (b === "hot") {
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(X, Y, m + edge, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(X, Y, m, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A city the map hasn't opened yet (freight.openMap): a quiet grey dot, no glow, so it never reads as a slow market. */
export const CLOSED_COLOR = "#8a90a3";
function closedMark(ctx: CanvasRenderingContext2D, X: number, Y: number, m: number, edge: number): void {
  const r = Math.max(1.5 * edge, m * 0.55);
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(X, Y, r + edge, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CLOSED_COLOR;
  ctx.beginPath();
  ctx.arc(X, Y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** The pick numbers' gold, on ink. */
export const PICK_GOLD = "#ffc93c";
const badges = new Map<string, HTMLCanvasElement>();
/** A pick's number (1, 2, 3) as a gold-ringed ink square, `px` device pixels a side, drawn once per size. */
function badge(n: number, px: number, edge: number): HTMLCanvasElement {
  const k = `${n}:${px}`;
  let g = badges.get(k);
  if (g) return g;
  g = document.createElement("canvas");
  g.width = g.height = px;
  const x = g.getContext("2d")!;
  x.fillStyle = INK;
  x.fillRect(0, 0, px, px);
  x.fillStyle = PICK_GOLD;
  x.fillRect(edge, edge, px - 2 * edge, px - 2 * edge);
  x.fillStyle = INK;
  x.font = `700 ${Math.round(px * 0.72)}px "SF Mono", ui-monospace, Menlo, monospace`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(String(n), px / 2, px / 2 + edge * 0.5);
  badges.set(k, g);
  return g;
}

/** A small arrow up or down beside a market's mark, for a market moving against the week before. */
function arrow(ctx: CanvasRenderingContext2D, up: boolean, X: number, Y: number, s: number, edge: number): void {
  const path = () => {
    ctx.beginPath();
    if (up) {
      ctx.moveTo(X, Y - s);
      ctx.lineTo(X + s, Y + s * 0.6);
      ctx.lineTo(X - s, Y + s * 0.6);
    } else {
      ctx.moveTo(X, Y + s);
      ctx.lineTo(X + s, Y - s * 0.6);
      ctx.lineTo(X - s, Y - s * 0.6);
    }
    ctx.closePath();
  };
  path();
  ctx.lineWidth = 2 * edge;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = up ? BAND_COLOR.hot : BAND_COLOR.slow;
  ctx.fill();
}

/** Each market as drawn: its band and the one it is leaving, when the change began, and the glow's size and strength easing to its own. */
const drawn = new Map<number, { band: Band; prev: Band | null; t0: number; r: number; a: number }>();
let fade = 0;
let lastAt = 0;

/**
 * The market lens over the painted map: for every market in view, a soft glow in its band's colour, larger and stronger the
 * more a day's work pays there (the best market the strongest), with the band's mark at its centre, an arrow for a market on
 * the move, and the truck in view's three picks numbered in gold. When a market's band changes the new glow grows in and the
 * old fades (Full), fades across (Calm) or swaps (Still); the lens fades in and out with its button. On a phone's
 * whole-country view, fair and slow keep small plain marks and slow no glow. A city the map hasn't opened yet
 * (freight.openMap) has a quiet grey dot of its own, no glow and no arrow. `at(i)` is a market's point on the canvas;
 * `zoomRel` the zoom against the fit.
 */
export function drawLens(ctx: CanvasRenderingContext2D, w: World, at: (i: number) => [number, number], visible: (X: number, Y: number) => boolean, now: number, zoomRel: number): void {
  const on = lensOn();
  const mo = motion();
  const dt = Math.min(100, lastAt ? now - lastAt : 16);
  lastAt = now;
  const fadeMs = mo === "still" ? 0 : 220;
  fade = fadeMs === 0 ? (on ? 1 : 0) : Math.max(0, Math.min(1, fade + (on ? dt : -dt) / fadeMs));
  if (fade <= 0) {
    drawn.clear();
    return;
  }
  // A switch of trailer changes every figure at once, and each market crosses over as it would for a change of its own.
  const eq = marketEq();
  const dpr = window.devicePixelRatio || 1;
  const edge = Math.max(1, Math.round(dpr));
  const grow = 1 + 0.35 * Math.log2(Math.max(1, Math.min(4, zoomRel)));
  const base = 21 * dpr * grow;
  const m = Math.max(3 * edge, Math.round(4.5 * dpr * Math.min(1.5, grow)));
  const simple = zoomRel < 1.6 && isPhone();
  const crossMs = mo === "full" ? 700 : mo === "calm" ? 260 : 0;
  const ease = mo === "full" ? 1 - Math.exp(-dt / 260) : 1;
  const ready = trendReady(w);
  const all = viewMarkets(w, eq);
  // The hot markets' spread, best to the last hot one, sets each one's size and strength.
  let topDay = -Infinity;
  let floorDay = Infinity;
  for (const mk of all) {
    if (mk.band !== "hot") continue;
    topDay = Math.max(topDay, worthOf(mk));
    floorDay = Math.min(floorDay, worthOf(mk));
  }
  const lift = (mk: Market): number => (mk.band !== "hot" ? 0 : topDay > floorDay ? (worthOf(mk) - floorDay) / (topDay - floorDay) : 1);
  ctx.save();
  for (const mk of all) {
    // A closed city (freight.openMap) has no glow: its own mark only, below.
    if (!hubOpen(w, mk.i)) {
      drawn.delete(mk.i);
      continue;
    }
    const [X, Y] = at(mk.i);
    const f = lift(mk);
    const target = mk.band === "hot" ? base * (0.95 + 0.7 * f) : mk.band === "fair" ? base * (simple ? 0.45 : 0.7) : simple ? 0 : base * 0.5;
    const strength = mk.band === "hot" ? 0.55 + 0.45 * f : mk.band === "fair" ? (simple ? 0.5 : 0.7) : 0.6;
    let st = drawn.get(mk.i);
    if (!st) drawn.set(mk.i, (st = { band: mk.band, prev: null, t0: now - crossMs, r: target, a: strength }));
    if (st.band !== mk.band) {
      st.prev = st.band;
      st.band = mk.band;
      st.t0 = now;
    }
    st.r += (target - st.r) * ease;
    st.a += (strength - st.a) * ease;
    if (!visible(X, Y)) continue;
    const p = crossMs === 0 ? 1 : Math.min(1, (now - st.t0) / crossMs);
    if (p >= 1) st.prev = null;
    const R = st.r;
    if (R < 1) continue;
    if (st.prev) {
      ctx.globalAlpha = fade * st.a * (1 - p);
      ctx.drawImage(glow(st.prev), X - R, Y - R, 2 * R, 2 * R);
    }
    ctx.globalAlpha = fade * st.a * p;
    ctx.drawImage(glow(st.band), X - R, Y - R, 2 * R, 2 * R);
    // The best market's glow once more at its heart, so the eye goes there first.
    if (mk.rank === 1 && mk.band === "hot") ctx.drawImage(glow("hot"), X - R * 0.6, Y - R * 0.6, 1.2 * R, 1.2 * R);
  }
  // The marks over every glow, so a neighbour's glow never dims one.
  for (const mk of all) {
    const [X, Y] = at(mk.i);
    if (!visible(X, Y)) continue;
    if (!hubOpen(w, mk.i)) {
      ctx.globalAlpha = fade;
      closedMark(ctx, X, Y, m, edge);
      continue;
    }
    const st = drawn.get(mk.i)!;
    const p = crossMs === 0 || !st.prev ? 1 : Math.min(1, (now - st.t0) / crossMs);
    const mm = mk.band === "hot" ? Math.round(m * (0.9 + 0.35 * lift(mk))) : m;
    if (st.prev) {
      ctx.globalAlpha = fade * (1 - p);
      mark(ctx, st.prev, X, Y, mm, edge, simple);
    }
    ctx.globalAlpha = fade * p;
    mark(ctx, st.band, X, Y, mm, edge, simple);
    if (ready && mk.trend !== 0 && !(simple && mk.band !== "hot")) {
      ctx.globalAlpha = fade;
      arrow(ctx, mk.trend > 0, X + mm * 2.6, Y - mm * 1.6, Math.max(3 * edge, Math.round(m * 0.9)), edge);
    }
  }
  // The truck in view's three picks, numbered as on Rates, below and left of the mark.
  const px = Math.round(13 * dpr * Math.min(1.3, grow));
  ctx.globalAlpha = fade;
  viewPicks(w, eq).forEach((pk, n) => {
    const [X, Y] = at(pk.m.i);
    if (!visible(X, Y)) return;
    ctx.drawImage(badge(n + 1, px, edge), Math.round(X - m * 2.2 - px), Math.round(Y + m * 0.8));
  });
  ctx.restore();
}

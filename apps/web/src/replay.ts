import { companyAccount, hubMiles, hubRoute, type Company, type World } from "@lanes/engine";
import { afterHour, keepNote, moneyEvents, owedTo } from "./books.js";
import { onDelivered } from "./records.js";
import { fitProjection, type Projection } from "./map.js";
import { MAP_H, MAP_W, mapLevel, mapSurround, seasonOf } from "./mapart.js";
import { fdFull, hhmm, weekdayDate } from "./format.js";
import { truckNumber } from "./trucknos.js";
import { LOGO } from "./assets.js";
import { PAYDAY } from "./copy-payday.js";

/**
 * The replay: a short film of the company's own trucks over a span of game time (while the player was away, the last
 * week, a closed month), drawn from what the trucks really did. The world keeps no delivered load and no truck's past, so
 * once a game hour (books.ts afterHour, a reload's replay and the test world's restore included) this notes, for each
 * company a person runs as a carrier, where each truck stood or how far along its leg it was, and the cash and the
 * operating figures the return card reads; records.ts tells it each load delivered, with its truck and whether it was on
 * time. Five weeks are kept and no more. Page state only: nothing here is written to the world.
 *
 * The film draws a truck's road between two hours along the road network's own route for its leg (as the map draws a
 * truck's road), so every line is a piece of a leg that was driven.
 */

/** How long the notes go back: five weeks of game minutes. */
export const KEEP_MIN = 35 * 1440;

/** A truck in an hour: its leg's origin and target hubs (the same hub when standing), how far along (0 to 1000), and loaded. */
const STRIDE = 5;
interface HourNote {
  t: number;
  cash: number;
  /** The company's operating revenue and costs (with the fines kept outside them), as the return card reads them. */
  rev: number;
  cost: number;
  /** Per truck: id, origin hub, target hub, share along ×1000 (standing: the place it stands at), 0 standing · 1 empty · 2 loaded. */
  s: number[];
}
/** A load delivered: the hour it was counted, its truck, its places, what it paid (rate × miles) and whether on time. */
export interface Drop {
  t: number;
  truck: number;
  from: number;
  to: number;
  payFd: number;
  onTime: boolean;
}
interface Track {
  hours: HourNote[];
  drops: Drop[];
}
const TRACKS = new WeakMap<World, Map<number, Track>>();
keepNote("replay", TRACKS);

function trackOf(w: World, id: number): Track {
  let per = TRACKS.get(w);
  if (!per) TRACKS.set(w, (per = new Map()));
  let tr = per.get(id);
  if (!tr) per.set(id, (tr = { hours: [], drops: [] }));
  return tr;
}

/** The time spent noting, for the catch-up's measure (replay.test.ts). */
export const noteCost = { ms: 0, hours: 0 };

/** One hour's note of a company's trucks and figures. */
export function noteHour(w: World, c: Company): void {
  const tr = trackOf(w, c.id);
  const s: number[] = [];
  for (const t of w.trucksByCompany.get(c.id) ?? []) {
    if (t.status === "retired" || t.status === "listed" || t.status === "parked") continue;
    const moving = (t.status === "toPickup" || t.status === "loaded" || t.status === "repositioning") && t.targetHub !== t.hub;
    if (moving) {
      const route = hubRoute(w, t.hub, t.targetHub);
      const total = t.legMiles > 0 ? t.legMiles : route ? route.miles : hubMiles(w, t.hub, t.targetHub);
      const f = total > 0 ? Math.max(0, Math.min(1, 1 - t.remainingMi / total)) : 1;
      s.push(t.id, t.hub, t.targetHub, Math.round(f * 1000), t.status === "loaded" ? 2 : 1);
    } else {
      const at = t.status === "unloading" ? t.targetHub : t.hub;
      // Standing: the town it stands in, in place of the share along.
      s.push(t.id, at, at, t.status === "unloading" ? t.targetPlace : t.place, 0);
    }
  }
  tr.hours.push({ t: w.t, cash: w.ledger.balance(companyAccount(c.id)), rev: c.operating.revenueFd, cost: c.operating.costFd + (c.finesOffCostsFd ?? 0), s });
  // Five weeks and no more, cut a day at a time.
  const old = w.t - KEEP_MIN;
  if (tr.hours.length > 24 && tr.hours[24]!.t < old) tr.hours.splice(0, tr.hours.findIndex((h) => h.t >= old));
  if (tr.drops.length && tr.drops[0]!.t < old - 1440) tr.drops.splice(0, tr.drops.findIndex((d) => d.t >= old));
}

onDelivered((w, c, rec, truck, onTime) => {
  trackOf(w, c.id).drops.push({ t: w.t, truck, from: rec.from, to: rec.to, payFd: rec.payFd, onTime });
});
afterHour((w) => {
  const t0 = performance.now();
  for (const c of w.companies) if (c.human && c.role === "carrier") noteHour(w, c);
  noteCost.ms += performance.now() - t0;
  noteCost.hours++;
});

/** The first game minute the notes cover for a company, or null before any. */
export const notedFrom = (w: World, c: Company): number | null => TRACKS.get(w)?.get(c.id)?.hours[0]?.t ?? null;

// --- The film's data ---------------------------------------------------------------------------------------------

/** What a film is of, and the books' own figures for its end. */
export interface FilmSpec {
  kind: "away" | "week" | "month";
  /** The span, in game minutes. */
  fromT: number;
  toT: number;
  /** Its heading, and the word under the total ("kept while away"). */
  title: string;
  unit: string;
  totalFd: number;
  cash: { then: number; now: number } | null;
  /** Invoices owed to the company at the end (books.ts owedTo), where the span ends now: why the cash moved less than the kept. */
  owedFd?: number;
  /** Loads delivered and late in the span, as the card it comes from counts them; null to count the film's own. */
  loads: number | null;
  late: number | null;
}

type XY = [number, number];
/** A piece of a leg driven between two minutes: its points in map pixels (level 0) and the length to each. */
export interface Stroke {
  truck: number;
  ts: number;
  te: number;
  loaded: boolean;
  pts: Float32Array;
  len: Float32Array;
}
export interface Film {
  spec: FilmSpec;
  company: string;
  /** The minutes the film runs over: the span, from the first hour noted when the notes begin inside it. */
  t0: number;
  t1: number;
  /** The minute the notes begin, when it is after the span's start (a page that started later saw less). */
  seenFrom: number | null;
  strokes: Stroke[];
  /** Each truck's number and where it stood at each hour noted. */
  trucks: { id: number; no: number; at: { t: number; xy: XY }[] }[];
  drops: { t: number; xy: XY; payFd: number; onTime: boolean }[];
  breaks: { t: number; xy: XY; truck: number }[];
  cash: { t: number; fd: number }[];
  /** The best paid load delivered, with its truck, its delivery's minute and the minute that truck was free before it (its road starts there). */
  best: { from: string; to: string; payFd: number; truck: number; t: number; since: number } | null;
  loads: number;
  late: number;
  /** The box the trucks drove in, in map pixels. */
  box: { x0: number; y0: number; x1: number; y1: number };
  /** Nothing moved and nothing was delivered: where each truck stood, by name, and for how long. */
  quiet: { no: number; place: string }[] | null;
}

let proj: Projection | null = null;
const mapProj = (): Projection => (proj ??= fitProjection(MAP_W, MAP_H));

interface Poly {
  pts: XY[];
  mi: number[];
  total: number;
}
const POLYS = new WeakMap<World, Map<number, Poly>>();
const hubXY = (w: World, h: number): XY => {
  const hub = w.net.hubs[h]!;
  return mapProj().project(hub.lon, hub.lat) as XY;
};

/** A leg's road as map points, each with its miles from the leg's start (the road network's own route). */
function legPoly(w: World, a: number, b: number): Poly {
  let per = POLYS.get(w);
  if (!per) POLYS.set(w, (per = new Map()));
  const key = a * w.net.hubs.length + b;
  const hit = per.get(key);
  if (hit) return hit;
  const route = a === b ? null : hubRoute(w, a, b);
  const roads = w.net.roads;
  const pts: XY[] = [hubXY(w, a)];
  const mi: number[] = [0];
  if (route && roads) {
    const P = mapProj();
    for (let i = 0; i < route.edges.length; i++) {
      const signed = route.edges[i]!;
      const e = roads.edges[signed >= 0 ? signed : -signed - 1]!;
      for (let n = 0; n < e.gn; n++) {
        const k = signed >= 0 ? e.g0 + n : e.g0 + e.gn - 1 - n;
        const m = route.cum[i]! + (signed >= 0 ? roads.along[k]! : e.miles - roads.along[k]!);
        pts.push(P.project(roads.lon[k]!, roads.lat[k]!) as XY);
        mi.push(Math.max(mi[mi.length - 1]!, m));
      }
    }
  }
  const total = route ? route.miles : a === b ? 0 : hubMiles(w, a, b);
  pts.push(hubXY(w, b));
  mi.push(Math.max(mi[mi.length - 1]!, total));
  const p = { pts, mi, total: Math.max(total, mi[mi.length - 1]!) };
  per.set(key, p);
  return p;
}

function pointOn(p: Poly, m: number): XY {
  const { pts, mi } = p;
  if (m <= 0) return pts[0]!;
  if (m >= mi[mi.length - 1]!) return pts[pts.length - 1]!;
  let lo = 0;
  let hi = mi.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (mi[mid]! <= m) lo = mid;
    else hi = mid;
  }
  const span = mi[hi]! - mi[lo]!;
  const k = span > 0 ? (m - mi[lo]!) / span : 0;
  const a = pts[lo]!;
  const b = pts[hi]!;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

/** The road between two shares of a leg, as points. */
function piece(p: Poly, f0: number, f1: number): XY[] {
  const m0 = f0 * p.total;
  const m1 = f1 * p.total;
  const out: XY[] = [pointOn(p, m0)];
  for (let i = 0; i < p.mi.length; i++) if (p.mi[i]! > m0 && p.mi[i]! < m1) out.push(p.pts[i]!);
  out.push(pointOn(p, m1));
  return out;
}

function stroke(truck: number, ts: number, te: number, loaded: boolean, pts: XY[]): Stroke {
  const xy = new Float32Array(pts.length * 2);
  const len = new Float32Array(pts.length);
  let L = 0;
  pts.forEach((q, i) => {
    xy[2 * i] = q[0];
    xy[2 * i + 1] = q[1];
    if (i) L += Math.hypot(q[0] - pts[i - 1]![0], q[1] - pts[i - 1]![1]);
    len[i] = L;
  });
  return { truck, ts, te, loaded, pts: xy, len };
}

/** The film's data for a span: the hours noted inside it, read into roads driven, loads delivered and breakdowns. */
export function filmOf(w: World, c: Company, spec: FilmSpec): Film {
  const tr = TRACKS.get(w)?.get(c.id);
  const all = tr?.hours ?? [];
  // The hour at or before the span's start, then every hour inside it.
  let i0 = all.findIndex((h) => h.t > spec.fromT);
  if (i0 < 0) i0 = all.length;
  i0 = Math.max(0, i0 - 1);
  const hours = all.slice(i0).filter((h) => h.t <= spec.toT);
  const t0 = hours.length ? Math.max(spec.fromT, Math.min(hours[0]!.t, spec.toT)) : spec.fromT;
  const seenFrom = hours.length && hours[0]!.t > spec.fromT + 60 ? hours[0]!.t : null;
  const t1 = Math.max(t0 + 60, spec.toT);
  const strokes: Stroke[] = [];
  const at = new Map<number, { t: number; xy: XY }[]>();
  const spotXY = (a: number, b: number, f: number): XY => (a === b ? hubXY(w, a) : pointOn(legPoly(w, a, b), (f / 1000) * legPoly(w, a, b).total));
  const prev = new Map<number, number[]>();
  for (const h of hours) {
    for (let k = 0; k < h.s.length; k += STRIDE) {
      const [id, a, b, f, kind] = h.s.slice(k, k + STRIDE) as [number, number, number, number, number];
      const xs = at.get(id) ?? [];
      xs.push({ t: Math.max(t0, h.t), xy: spotXY(a, b, f) });
      at.set(id, xs);
      const p = prev.get(id);
      prev.set(id, [h.t, a, b, f, kind]);
      if (!p || h.t <= t0) continue;
      const [pt, pa, pb, pf, pk] = p as [number, number, number, number, number];
      const ts = Math.max(t0, pt);
      const te = h.t;
      const sameLeg = pa === a && pb === b && pa !== pb;
      if (sameLeg) {
        if (f > pf) strokes.push(stroke(id, ts, te, kind === 2 || pk === 2, piece(legPoly(w, a, b), pf / 1000, f / 1000)));
        continue;
      }
      // The leg ended and, perhaps, another began: the rest of the old one to its end, then the new one so far, the hour
      // shared between them by their miles.
      const parts: { poly: Poly; f0: number; f1: number; loaded: boolean }[] = [];
      if (pa !== pb && a === pb && pf < 1000) parts.push({ poly: legPoly(w, pa, pb), f0: pf / 1000, f1: 1, loaded: pk === 2 });
      // A short leg begun and ended inside the hour: from one standing hub to the next.
      if (pa === pb && a !== pa) parts.push({ poly: legPoly(w, pa, a), f0: 0, f1: 1, loaded: false });
      if (a !== b && f > 0) parts.push({ poly: legPoly(w, a, b), f0: 0, f1: f / 1000, loaded: kind === 2 });
      const miles = parts.map((x) => (x.f1 - x.f0) * x.poly.total);
      const sum = miles.reduce((s, m) => s + m, 0);
      let t = ts;
      parts.forEach((x, j) => {
        const te2 = j === parts.length - 1 ? te : t + ((te - ts) * miles[j]!) / Math.max(1e-6, sum);
        strokes.push(stroke(id, t, te2, x.loaded, piece(x.poly, x.f0, x.f1)));
        t = te2;
      });
    }
  }
  strokes.sort((a, b) => a.te - b.te);
  const placeXY = (p: number): XY => {
    const pl = w.net.places[p]!;
    return hubXY(w, pl.market);
  };
  const drops = (tr?.drops ?? []).filter((d) => d.t > t0 && d.t <= spec.toT);
  const breaks = moneyEvents(w, c, t0, 0)
    .filter((e) => (e.kind === "breakdown" || e.kind === "crash") && e.truckId !== null && e.t <= spec.toT)
    .reverse()
    .map((e) => {
      const xs = at.get(e.truckId!) ?? [];
      const near = xs.reduce<{ t: number; xy: XY } | null>((best, x) => (x.t <= e.t + 60 && (!best || x.t > best.t) ? x : best), null) ?? xs[0];
      return near ? { t: e.t, xy: near.xy, truck: e.truckId! } : null;
    })
    .filter((x): x is { t: number; xy: XY; truck: number } => !!x);
  const bestDrop = drops.reduce<Drop | null>((b, d) => (!b || d.payFd > b.payFd ? d : b), null);
  // Loads run back to back leave no empty road between them: the best one's road starts at the truck's delivery before it.
  const before = bestDrop ? drops.reduce((t, d) => (d.truck === bestDrop.truck && d.t < bestDrop.t && d.t > t ? d.t : t), t0) : t0;
  const name = (p: number) => w.net.places[p]?.name ?? "";
  const trucks = [...at.entries()].map(([id, xs]) => ({ id, no: truckNumber(w, w.trucks[id - 1] ?? { id, companyId: c.id }), at: xs })).sort((a, b) => a.no - b.no);
  // Nothing moved and nothing was delivered: each truck where it stood at the end, at its own town.
  let quiet: { no: number; place: string }[] | null = null;
  if (strokes.length === 0 && drops.length === 0 && hours.length) {
    const last = hours[hours.length - 1]!;
    quiet = [];
    for (const t of trucks) {
      const k = last.s.findIndex((v, j) => j % STRIDE === 0 && v === t.id);
      const pl = k >= 0 ? w.net.places[last.s[k + 3]!] : undefined;
      quiet.push({ no: t.no, place: pl?.name ?? "" });
      if (pl) t.at = [{ t: t0, xy: mapProj().project(pl.lon, pl.lat) as XY }];
    }
  }
  // The box: every road and every place a truck stood.
  const xs: number[] = [];
  const ys: number[] = [];
  for (const s of strokes)
    for (let k = 0; k < s.pts.length; k += 2) {
      xs.push(s.pts[k]!);
      ys.push(s.pts[k + 1]!);
    }
  for (const t of trucks)
    for (const a of t.at) {
      xs.push(a.xy[0]);
      ys.push(a.xy[1]);
    }
  if (!xs.length) {
    const home = hubXY(w, c.homeHub);
    xs.push(home[0]);
    ys.push(home[1]);
  }
  const box = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  return {
    spec,
    company: c.name,
    t0,
    t1,
    seenFrom,
    strokes,
    trucks,
    drops: drops.map((d) => ({ t: d.t, xy: placeXY(d.to), payFd: d.payFd, onTime: d.onTime })),
    breaks,
    cash: hours.map((h) => ({ t: Math.max(t0, h.t), fd: h.cash })),
    best: bestDrop ? { from: name(bestDrop.from), to: name(bestDrop.to), payFd: bestDrop.payFd, truck: bestDrop.truck, t: bestDrop.t, since: before } : null,
    loads: spec.loads ?? drops.length,
    late: spec.late ?? drops.filter((d) => !d.onTime).length,
    box,
    quiet,
  };
}

/** The last seven days (from the company's first day, if younger), with what it kept over them by the return card's arithmetic. */
export function weekSpec(w: World, c: Company): FilmSpec {
  const fromT = Math.max(w.t - 7 * 1440, c.createdDay * 1440);
  const tr = TRACKS.get(w)?.get(c.id);
  const first = tr?.hours.find((h) => h.t >= fromT) ?? null;
  const rev = c.operating.revenueFd;
  const cost = c.operating.costFd + (c.finesOffCostsFd ?? 0);
  const cashNow = w.ledger.balance(companyAccount(c.id));
  return {
    kind: "week",
    fromT: first ? Math.max(fromT, first.t) : fromT,
    toT: w.t,
    title: REPLAY.week,
    unit: REPLAY.weekUnit,
    totalFd: first ? rev - first.rev - (cost - first.cost) : 0,
    cash: first ? { then: first.cash, now: cashNow } : null,
    owedFd: owedTo(w, c),
    loads: null,
    late: null,
  };
}

/** The time away, with the return card's own figures (returncard.ts): what was kept, the cash then and now, the loads and the late. */
export function awaySpec(a: { backT: number; delivered: number; late: number; e?: { awayMin: number; keptFd: number; cashThen: number; cashNow: number } }, owedFd?: number): FilmSpec | null {
  if (!a.e) return null;
  return { kind: "away", fromT: a.backT - a.e.awayMin, toT: a.backT, title: REPLAY.away, unit: a.e.keptFd < -0.5 ? PAYDAY.awayLost : PAYDAY.awayMade, totalFd: a.e.keptFd, cash: { then: a.e.cashThen, now: a.e.cashNow }, owedFd, loads: a.delivered, late: a.late };
}

/** A closed month, with its report's own figures: the profit (or kept) it shows, the cash at its start and close, its loads. */
export function monthFilmSpec(r: { fromDay: number; closedDay: number; cashStart: number; cashEnd: number; loads: number; onTimePct: number | null }, month: string, p: { fd: number; kept: boolean }): FilmSpec {
  return {
    kind: "month",
    fromT: r.fromDay * 1440,
    toT: r.closedDay * 1440,
    title: REPLAY.month(month),
    unit: p.kept ? `FD kept in ${month}` : `FD profit in ${month}`,
    totalFd: p.fd,
    cash: { then: r.cashStart, now: r.cashEnd },
    loads: r.loads,
    late: r.onTimePct === null ? null : r.loads - Math.round(r.onTimePct * r.loads),
  };
}

// --- The words ---------------------------------------------------------------------------------------------------

export const REPLAY = {
  away: "While you were away",
  week: "Your week",
  weekUnit: "FD kept this week",
  month: (m: string) => m,
  cash: "Cash",
  loads: "Loads",
  late: (n: number) => (n ? `${n} late` : "all on time"),
  loadsLine: (n: number, late: number) => (n === 0 ? "No loads delivered" : `${n === 1 ? "1 load" : `${n.toLocaleString("en-US")} loads`} · ${late === 0 ? "all on time" : `${late} late`}`),
  best: (from: string, to: string, fd: string) => `Best haul: ${from} → ${to}, ${fd} FD`,
  cashLine: (a: string, b: string) => `Cash ${a} → ${b} FD`,
  owed: (fd: string) => ` · ${fd} owed to you`,
  day: (n: number, of: number) => `Day ${n} of ${of}`,
  keyLoaded: "loaded",
  keyEmpty: "empty",
  keyBreak: "breakdown",
  lateTag: "late",
  seenFrom: (d: string) => `Seen from ${d}`,
  quietHead: "Nothing rolled",
  quietTruck: (no: number, place: string, days: string) => `Truck ${no} stood in ${place} ${days}.`,
  quietDays: (min: number) => (min >= 1440 * 2 ? `for ${Math.floor(min / 1440)} days` : min >= 1440 ? "for a day" : `for ${Math.max(1, Math.round(min / 60))} hours`),
};

// --- Drawing -----------------------------------------------------------------------------------------------------

/** The frame: upright, for a phone, in units of 360 × 640; drawn at 2× for the film and the clip, 3× for the picture. */
export const FRAME_W = 360;
export const FRAME_H = 640;
const MAP_Y = 132;
const MAP_SIZE = 344;

const INK = "#120c18";
const PAPER = "#f3e6d2";
const SOFT = "#bfa9c0";
const DIM = "#8a7a90";
const GOOD = "#86e09a";
const BAD = "#ff8a8a";
const LATE = "#ffb070";
const GOLD = "#f8c860";
const ROAD = "#3fd9c4";
const EMPTY = "#8d84a8";
const ROAD_CORE = "#6ff5e0";
const DISPLAY = `"Pixelify Sans", "Inter", system-ui, sans-serif`;
const BODY = `"Inter", system-ui, sans-serif`;
const MONO = `"JetBrains Mono", "SF Mono", ui-monospace, monospace`;

/** The film's clock, in real milliseconds: the title, the span, the end coming in. Calm runs it slower. */
export function timing(calm: boolean): { intro: number; span: number; end: number; total: number } {
  const k = calm ? 1.6 : 1;
  const intro = 900 * k;
  const span = 9500 * k;
  const end = 1200 * k;
  return { intro, span, end, total: intro + span + end };
}

const signedFd = (x: number): string => `${x < -0.5 ? "−" : "+"}${fdFull(Math.abs(x))}`;
const easeOut = (x: number): number => 1 - (1 - x) ** 3;
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

let logoImg: HTMLImageElement | null = null;
let logoAsked = false;
function logo(): HTMLImageElement | null {
  if (!logoAsked && typeof Image === "function") {
    logoAsked = true;
    const img = new Image();
    img.onload = () => (logoImg = img);
    img.src = LOGO;
  }
  return logoImg;
}

/**
 * Paints a film onto a canvas, frame by frame: `frame(ms)` draws the film as it stands `ms` after it began, `still()` the
 * last picture with every road on it. The map under it is drawn once; the roads finished so far are kept on their own
 * canvases and only added to.
 */
export class FilmPainter {
  readonly k: number;
  private readonly ctx: CanvasRenderingContext2D;
  private base: HTMLCanvasElement | null = null;
  private baseMap = false;
  private baseAround = false;
  private layers: { glow: HTMLCanvasElement; core: HTMLCanvasElement } | null = null;
  private drawn = 0;
  private view: { cx: number; cy: number; s: number } = { cx: 0, cy: 0, s: 1 };
  readonly time: ReturnType<typeof timing>;

  constructor(
    private readonly cv: HTMLCanvasElement,
    private readonly film: Film,
    private readonly address: string,
    calm: boolean,
    k = 2,
  ) {
    this.k = k;
    cv.width = FRAME_W * k;
    cv.height = FRAME_H * k;
    this.ctx = cv.getContext("2d")!;
    this.time = timing(calm);
    logo();
  }

  /** The film minute at a real millisecond. */
  minuteAt(ms: number): number {
    const f = this.film;
    return f.t0 + (f.t1 - f.t0) * clamp01((ms - this.time.intro) / this.time.span);
  }

  private mapBox(): { x: number; y: number; w: number; h: number } {
    const k = this.k;
    return { x: 0, y: MAP_Y * k, w: FRAME_W * k, h: MAP_SIZE * k };
  }

  /** The painted map under the roads, darkened, at a whole scale (or a whole fraction) that holds every road. */
  private ensureBase(): void {
    if (this.base && this.baseMap && this.baseAround) return;
    const f = this.film;
    const season = seasonOf(Math.min(11, Math.floor((Math.floor(f.t1 / 1440) % 365) / 30)) + 1);
    // Drawn again once the painted map and its surround have decoded, if they hadn't when the film began.
    if (this.base && (this.baseMap || !mapLevel(season, 1)) && (this.baseAround || !mapSurround(season))) return;
    const b = this.mapBox();
    // Room round the roads for a figure rising at the edge; a short run still stands in its region.
    const room = 44 * this.k;
    const fit = Math.min((b.w - 2 * room) / Math.max(1, f.box.x1 - f.box.x0), (b.h - 2 * room) / Math.max(1, f.box.y1 - f.box.y0), b.w / 170);
    // Whole scales up close; over a region or the country the scale that fills the frame, drawn smooth under the night.
    const s = fit >= 1 ? ([8, 6, 4, 3, 2, 1].find((x) => x <= fit) ?? 1) : fit;
    const srcW = b.w / s;
    const srcH = b.h / s;
    let cx = (f.box.x0 + f.box.x1) / 2 - srcW / 2;
    let cy = (f.box.y0 + f.box.y1) / 2 - srcH / 2;
    cx = srcW >= MAP_W ? (MAP_W - srcW) / 2 : Math.max(0, Math.min(MAP_W - srcW, cx));
    cy = srcH >= MAP_H ? (MAP_H - srcH) / 2 : Math.max(0, Math.min(MAP_H - srcH, cy));
    cx = Math.round(cx);
    cy = Math.round(cy);
    this.view = { cx, cy, s };
    const cv = document.createElement("canvas");
    cv.width = b.w;
    cv.height = b.h;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#1c2236";
    ctx.fillRect(0, 0, b.w, b.h);
    // The world past the map's edge first, where the frame reaches past it.
    const around = mapSurround(season);
    this.baseAround = !!around;
    if (around) {
      const mx = (around.width - MAP_W) / 2;
      const my = (around.height - MAP_H) / 2;
      ctx.imageSmoothingEnabled = s < 1;
      ctx.drawImage(around, cx + mx, cy + my, srcW, srcH, 0, 0, b.w, b.h);
    }
    const fine = s >= 2 ? mapLevel(season, Math.min(4, s)) : null;
    const lvl = fine ?? mapLevel(season, 1);
    if (lvl) {
      const q = lvl.scale;
      ctx.imageSmoothingEnabled = s < 1;
      ctx.drawImage(lvl.img, cx * q, cy * q, srcW * q, srcH * q, 0, 0, b.w, b.h);
    }
    this.baseMap = !!lvl;
    // Night over the land: dark and cool, a touch lighter in the middle.
    ctx.fillStyle = "rgba(14, 10, 26, 0.66)";
    ctx.fillRect(0, 0, b.w, b.h);
    const g = ctx.createRadialGradient(b.w / 2, b.h / 2, b.w * 0.2, b.w / 2, b.h / 2, b.w * 0.75);
    g.addColorStop(0, "rgba(18, 12, 24, 0)");
    g.addColorStop(1, "rgba(18, 12, 24, 0.7)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, b.w, b.h);
    // Fade into the frame above and below.
    for (const [y0, y1, a0, a1] of [
      [0, 40 * this.k, 1, 0],
      [b.h - 40 * this.k, b.h, 0, 1],
    ] as const) {
      const lg = ctx.createLinearGradient(0, y0, 0, y1);
      lg.addColorStop(0, `rgba(18,12,24,${a0})`);
      lg.addColorStop(1, `rgba(18,12,24,${a1})`);
      ctx.fillStyle = lg;
      ctx.fillRect(0, y0, b.w, y1 - y0);
    }
    this.base = cv;
  }

  private toFrame(x: number, y: number): XY {
    const b = this.mapBox();
    return [b.x + (x - this.view.cx) * this.view.s, b.y + (y - this.view.cy) * this.view.s];
  }

  /** A stroke's road as a path on the frame, to the share `upTo` of its length. */
  private path(ctx: CanvasRenderingContext2D, s: Stroke, upTo = 1): void {
    const total = s.len[s.len.length - 1]!;
    const stop = total * upTo;
    ctx.beginPath();
    const [x0, y0] = this.toFrame(s.pts[0]!, s.pts[1]!);
    ctx.moveTo(x0, y0);
    for (let i = 1; i < s.len.length; i++) {
      if (s.len[i]! <= stop) {
        const [x, y] = this.toFrame(s.pts[2 * i]!, s.pts[2 * i + 1]!);
        ctx.lineTo(x, y);
        continue;
      }
      const span = s.len[i]! - s.len[i - 1]!;
      const k = span > 0 ? (stop - s.len[i - 1]!) / span : 0;
      const [x, y] = this.toFrame(s.pts[2 * i - 2]! + (s.pts[2 * i]! - s.pts[2 * i - 2]!) * k, s.pts[2 * i - 1]! + (s.pts[2 * i + 1]! - s.pts[2 * i - 1]!) * k);
      ctx.lineTo(x, y);
      break;
    }
  }

  private strokeOn(ctx: CanvasRenderingContext2D, s: Stroke, layer: "glow" | "core", upTo = 1): void {
    const k = this.k;
    this.path(ctx, s, upTo);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    if (layer === "glow") {
      if (!s.loaded) return;
      ctx.strokeStyle = ROAD;
      ctx.lineWidth = 9 * k;
    } else {
      ctx.strokeStyle = s.loaded ? ROAD_CORE : EMPTY;
      ctx.lineWidth = (s.loaded ? 2.4 : 1.4) * k;
    }
    ctx.stroke();
  }

  private ensureLayers(): { glow: HTMLCanvasElement; core: HTMLCanvasElement } {
    if (!this.layers) {
      const make = () => {
        const c = document.createElement("canvas");
        c.width = this.cv.width;
        c.height = this.cv.height;
        return c;
      };
      this.layers = { glow: make(), core: make() };
      this.drawn = 0;
    }
    return this.layers;
  }

  /** The roads finished by minute `T` onto their canvases (only the new ones), then onto the frame. */
  private roads(T: number): void {
    const L = this.ensureLayers();
    const strokes = this.film.strokes;
    if (this.drawn > 0 && strokes[this.drawn - 1]!.te > T) {
      // Watched again from the start: the roads begin anew.
      for (const c of [L.glow, L.core]) c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
      this.drawn = 0;
    }
    const g = L.glow.getContext("2d")!;
    const c = L.core.getContext("2d")!;
    while (this.drawn < strokes.length && strokes[this.drawn]!.te <= T) {
      const s = strokes[this.drawn++]!;
      this.strokeOn(g, s, "glow");
      this.strokeOn(c, s, "core");
    }
    const ctx = this.ctx;
    const b = this.mapBox();
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.w, b.h);
    ctx.clip();
    // The glow, soft, then the roads sharp; the ones being driven now on top.
    ctx.globalAlpha = 0.3;
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(L.glow, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(L.core, 0, 0);
    for (let i = this.drawn; i < strokes.length; i++) {
      const s = strokes[i]!;
      if (s.ts >= T) continue;
      const share = clamp01((T - s.ts) / Math.max(1e-6, s.te - s.ts));
      ctx.globalAlpha = 0.3;
      ctx.globalCompositeOperation = "lighter";
      this.strokeOn(ctx, s, "glow", share);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      this.strokeOn(ctx, s, "core", share);
    }
    ctx.restore();
  }

  /** Where a truck is at minute `T`: on the stroke being driven, else where it last stood. */
  private truckAt(id: number, T: number): XY | null {
    for (const s of this.film.strokes) {
      if (s.truck !== id || s.ts > T || s.te <= T) continue;
      const share = clamp01((T - s.ts) / Math.max(1e-6, s.te - s.ts));
      const total = s.len[s.len.length - 1]!;
      const stop = total * share;
      let i = 1;
      while (i < s.len.length - 1 && s.len[i]! < stop) i++;
      const span = s.len[i]! - s.len[i - 1]!;
      const k = span > 0 ? clamp01((stop - s.len[i - 1]!) / span) : 0;
      return [s.pts[2 * i - 2]! + (s.pts[2 * i]! - s.pts[2 * i - 2]!) * k, s.pts[2 * i - 1]! + (s.pts[2 * i + 1]! - s.pts[2 * i - 1]!) * k];
    }
    const t = this.film.trucks.find((x) => x.id === id);
    if (!t || !t.at.length) return null;
    let p = t.at[0]!;
    for (const a of t.at) if (a.t <= T) p = a;
    return p.xy;
  }

  private heads(T: number, ms: number, broken: Set<number>): void {
    const ctx = this.ctx;
    const k = this.k;
    const pulse = 0.5 + 0.5 * Math.sin(ms / 260);
    const label = this.film.trucks.length > 1 && this.film.trucks.length <= 8;
    for (const t of this.film.trucks) {
      const p = this.truckAt(t.id, T);
      if (!p) continue;
      const [x, y] = this.toFrame(p[0], p[1]);
      const red = broken.has(t.id);
      const g = ctx.createRadialGradient(x, y, 0, x, y, (10 + 3 * pulse) * k);
      g.addColorStop(0, red ? "rgba(255,90,90,0.9)" : "rgba(160,255,240,0.85)");
      g.addColorStop(1, "rgba(160,255,240,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, (10 + 3 * pulse) * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = red ? "#ffd0d0" : "#ffffff";
      ctx.beginPath();
      ctx.arc(x, y, 2.6 * k, 0, Math.PI * 2);
      ctx.fill();
      if (label) {
        ctx.font = `700 ${9 * k}px ${MONO}`;
        ctx.textBaseline = "middle";
        const text = String(t.no);
        const tw = ctx.measureText(text).width;
        ctx.fillStyle = "rgba(18,12,24,0.85)";
        ctx.fillRect(x + 5 * k, y - 11 * k, tw + 5 * k, 11 * k);
        ctx.fillStyle = PAPER;
        ctx.fillText(text, x + 7.5 * k, y - 5.5 * k);
        ctx.textBaseline = "alphabetic";
      }
    }
  }

  /** The real millisecond a film minute comes up at. */
  private msOf(t: number): number {
    const f = this.film;
    return this.time.intro + (this.time.span * (t - f.t0)) / Math.max(1, f.t1 - f.t0);
  }

  /** Each load's pay rising where it was delivered; a late one in amber, marked; a breakdown a red flash. */
  private moments(ms: number): Set<number> {
    const ctx = this.ctx;
    const k = this.k;
    const POP = 1500;
    const FLASH = 1100;
    const broken = new Set<number>();
    for (const b of this.film.breaks) {
      const a = (ms - this.msOf(b.t)) / FLASH;
      if (a < 0 || a > 1) continue;
      const [x, y] = this.toFrame(b.xy[0], b.xy[1]);
      ctx.save();
      ctx.globalAlpha = 1 - a;
      ctx.strokeStyle = "#ff4d4d";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      ctx.arc(x, y, (6 + 30 * easeOut(a)) * k, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "rgba(255,60,60,0.35)";
      ctx.beginPath();
      ctx.arc(x, y, (8 + 10 * (1 - a)) * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const b of this.film.breaks) if (Math.abs(ms - this.msOf(b.t)) < FLASH) broken.add(b.truck);
    // At most the six largest pays carry their figure at once; the rest only ring.
    const live = this.film.drops.map((d) => ({ d, a: (ms - this.msOf(d.t)) / POP })).filter((x) => x.a >= 0 && x.a <= 1);
    const named = new Set([...live].sort((p, q) => q.d.payFd - p.d.payFd).slice(0, 6).map((x) => x.d));
    for (const { d, a } of live) {
      const [x, y] = this.toFrame(d.xy[0], d.xy[1]);
      const colour = d.onTime ? GOLD : LATE;
      ctx.save();
      ctx.globalAlpha = 1 - a;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2 * k;
      ctx.beginPath();
      ctx.arc(x, y, (4 + 18 * easeOut(Math.min(1, a * 2))) * k, 0, Math.PI * 2);
      ctx.stroke();
      if (named.has(d)) {
        const rise = 26 * easeOut(Math.min(1, a * 1.6)) * k;
        ctx.globalAlpha = a < 0.75 ? 1 : 1 - (a - 0.75) / 0.25;
        ctx.font = `700 ${13 * k}px ${MONO}`;
        ctx.textAlign = "center";
        const text = `+${fdFull(d.payFd)}`;
        const tw = ctx.measureText(text).width;
        const tag = d.onTime ? "" : REPLAY.lateTag;
        ctx.font = `700 ${9 * k}px ${BODY}`;
        const gw = tag ? ctx.measureText(tag).width + 6 * k : 0;
        const bx = Math.max(4 * k, Math.min(FRAME_W * k - tw - gw - 12 * k, x - (tw + gw) / 2 - 4 * k));
        const by = y - 14 * k - rise;
        ctx.fillStyle = "rgba(18,12,24,0.82)";
        ctx.fillRect(bx, by - 13 * k, tw + gw + 8 * k, 17 * k);
        ctx.textAlign = "left";
        ctx.font = `700 ${13 * k}px ${MONO}`;
        ctx.fillStyle = colour;
        ctx.fillText(text, bx + 4 * k, by);
        if (tag) {
          ctx.font = `700 ${9 * k}px ${BODY}`;
          ctx.fillStyle = INK;
          ctx.fillRect(bx + tw + 6 * k, by - 9.5 * k, gw, 11 * k);
          ctx.fillStyle = LATE;
          ctx.fillRect(bx + tw + 6 * k, by - 9.5 * k, gw, 11 * k);
          ctx.fillStyle = INK;
          ctx.fillText(tag, bx + tw + 9 * k, by - 1 * k);
        }
      }
      ctx.restore();
    }
    return broken;
  }

  /** The cash at minute `T`, along the hours noted. */
  private cashAt(T: number): number {
    const c = this.film.cash;
    if (!c.length) return this.film.spec.cash?.then ?? 0;
    if (T <= c[0]!.t) return c[0]!.fd;
    for (let i = 1; i < c.length; i++) if (c[i]!.t >= T) return c[i - 1]!.fd + ((c[i]!.fd - c[i - 1]!.fd) * (T - c[i - 1]!.t)) / Math.max(1, c[i]!.t - c[i - 1]!.t);
    return c[c.length - 1]!.fd;
  }

  private text(s: string, x: number, y: number, font: string, colour: string, align: CanvasTextAlign = "left", maxW?: number): number {
    const ctx = this.ctx;
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.textAlign = align;
    let t = s;
    if (maxW !== undefined && ctx.measureText(t).width > maxW) {
      while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
      t = `${t.trimEnd()}…`;
    }
    ctx.fillText(t, x, y);
    const w = ctx.measureText(t).width;
    ctx.textAlign = "left";
    return w;
  }

  private header(T: number, fade: number): void {
    const k = this.k;
    const f = this.film;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = fade;
    const L = 20 * k;
    this.text(f.company.toUpperCase(), L, 30 * k, `600 ${11 * k}px ${BODY}`, SOFT, "left", (FRAME_W - 40) * k);
    this.text(f.spec.title, L, 60 * k, `600 ${26 * k}px ${DISPLAY}`, PAPER, "left", (FRAME_W - 40) * k);
    const d0 = Math.floor(f.t0 / 1440);
    const d1 = Math.floor((f.t1 - 1) / 1440);
    this.text(d0 === d1 ? weekdayDate(d0) : `${weekdayDate(d0)} – ${weekdayDate(d1)}`, L, 82 * k, `500 ${12.5 * k}px ${BODY}`, SOFT, "left", (FRAME_W - 40) * k);
    // The clock: the day and the hour ticking by, and how far through the days.
    const day = Math.floor(T / 1440);
    this.text(`${weekdayDate(day)}  ${hhmm(T)}`, L, 112 * k, `700 ${17 * k}px ${MONO}`, GOLD);
    const days = Math.max(1, Math.round((f.t1 - f.t0) / 1440));
    if (days > 1) this.text(REPLAY.day(Math.min(days, Math.floor((T - f.t0) / 1440) + 1), days), (FRAME_W - 20) * k, 112 * k, `500 ${12 * k}px ${BODY}`, SOFT, "right");
    const share = clamp01((T - f.t0) / Math.max(1, f.t1 - f.t0));
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(L, 122 * k, (FRAME_W - 40) * k, 2 * k);
    ctx.fillStyle = GOLD;
    ctx.fillRect(L, 122 * k, (FRAME_W - 40) * k * share, 2 * k);
    ctx.restore();
  }

  /** The key to the roads' colours, in one line over the map's foot. */
  private key(): void {
    const k = this.k;
    const ctx = this.ctx;
    const y = (MAP_Y + MAP_SIZE - 12) * k;
    let x = 20 * k;
    const item = (draw: () => void, word: string) => {
      draw();
      x += 18 * k;
      x += this.text(word, x, y + 3.5 * k, `500 ${10.5 * k}px ${BODY}`, SOFT) + 14 * k;
    };
    item(() => {
      ctx.fillStyle = ROAD;
      ctx.fillRect(x, y - 1.5 * k, 14 * k, 3 * k);
    }, REPLAY.keyLoaded);
    item(() => {
      ctx.fillStyle = EMPTY;
      ctx.fillRect(x, y - 0.75 * k, 14 * k, 1.5 * k);
    }, REPLAY.keyEmpty);
    if (this.film.breaks.length)
      item(() => {
        ctx.strokeStyle = "#ff4d4d";
        ctx.lineWidth = 2 * k;
        ctx.beginPath();
        ctx.arc(x + 7 * k, y, 4.5 * k, 0, Math.PI * 2);
        ctx.stroke();
      }, REPLAY.keyBreak);
  }

  /** The running figures under the map: the cash counting, its line so far, and the loads. */
  private gauges(T: number): void {
    const k = this.k;
    const f = this.film;
    const ctx = this.ctx;
    const L = 20 * k;
    const R = (FRAME_W - 20) * k;
    const top = (MAP_Y + MAP_SIZE) * k;
    const cash = this.cashAt(T);
    // The change counts from the books' own opening cash, the figure the end card names.
    const then = f.spec.cash?.then ?? f.cash[0]?.fd ?? cash;
    this.text(REPLAY.cash.toUpperCase(), L, top + 22 * k, `600 ${10.5 * k}px ${BODY}`, DIM);
    const cw = this.text(fdFull(cash), L, top + 54 * k, `700 ${30 * k}px ${MONO}`, cash < -0.5 ? BAD : PAPER);
    this.text("FD", L + cw + 6 * k, top + 54 * k, `600 ${13 * k}px ${BODY}`, SOFT);
    const diff = cash - then;
    this.text(signedFd(diff), L, top + 74 * k, `700 ${13 * k}px ${MONO}`, diff < -0.5 ? BAD : GOOD);
    const done = f.drops.filter((d) => d.t <= T);
    const late = done.filter((d) => !d.onTime).length;
    this.text(REPLAY.loads.toUpperCase(), R, top + 22 * k, `600 ${10.5 * k}px ${BODY}`, DIM, "right");
    this.text(String(done.length), R, top + 54 * k, `700 ${30 * k}px ${MONO}`, PAPER, "right");
    if (late) this.text(REPLAY.late(late), R, top + 74 * k, `600 ${12 * k}px ${BODY}`, LATE, "right");
    // The cash's line so far.
    const sx = L;
    const sw = R - L;
    const sy = top + 86 * k;
    const sh = 26 * k;
    const pts = f.cash.filter((c) => c.t <= T);
    if (f.cash.length > 1) {
      const lo = Math.min(...f.cash.map((c) => c.fd));
      const hi = Math.max(...f.cash.map((c) => c.fd));
      const yOf = (v: number) => sy + sh - (hi > lo ? ((v - lo) / (hi - lo)) * sh : sh / 2);
      const xOf = (t: number) => sx + (sw * (t - f.t0)) / Math.max(1, f.t1 - f.t0);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1 * k;
      ctx.beginPath();
      ctx.moveTo(sx, sy + sh);
      ctx.lineTo(sx + sw, sy + sh);
      ctx.stroke();
      ctx.strokeStyle = diff < -0.5 ? BAD : GOOD;
      ctx.lineWidth = 1.6 * k;
      ctx.lineJoin = "round";
      ctx.beginPath();
      pts.forEach((c, i) => (i ? ctx.lineTo(xOf(c.t), yOf(c.fd)) : ctx.moveTo(xOf(c.t), yOf(c.fd))));
      if (pts.length) ctx.lineTo(xOf(T), yOf(cash));
      ctx.stroke();
    }
  }

  /** LANES and the page's address at the foot. */
  private foot(): void {
    const k = this.k;
    const ctx = this.ctx;
    const y = (FRAME_H - 26) * k;
    const img = logo();
    if (img) ctx.drawImage(img, 18 * k, y - 4 * k, 96 * k, 24 * k);
    else this.text("LANES", 20 * k, y + 14 * k, `700 ${16 * k}px ${DISPLAY}`, GOLD);
    if (this.address) this.text(this.address, (FRAME_W - 20) * k, y + 13 * k, `500 ${11 * k}px ${BODY}`, SOFT, "right", 210 * k);
  }

  /** At the end, the best haul's road again in gold: its truck's loaded run up to the hour it was delivered. */
  private bestRoad(a: number): void {
    const best = this.film.best;
    if (!best) return;
    const run: Stroke[] = [];
    const mine = this.film.strokes.filter((s) => s.truck === best.truck && s.te > best.since && s.te <= best.t + 1);
    for (let i = mine.length - 1; i >= 0; i--) {
      const s = mine[i]!;
      if (!s.loaded) {
        if (run.length) break;
        continue;
      }
      run.push(s);
    }
    if (!run.length) return;
    const ctx = this.ctx;
    const k = this.k;
    const b = this.mapBox();
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.w, b.h);
    ctx.clip();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const [width, alpha, colour] of [
      [12, 0.25, GOLD],
      [3, 1, "#ffe6a0"],
    ] as const) {
      ctx.globalAlpha = alpha * a;
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * k;
      for (const s of run) {
        this.path(ctx, s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** The end: the books' total large, the loads, the best haul, the cash then and now. */
  private ending(a: number): void {
    const k = this.k;
    const f = this.film;
    const ctx = this.ctx;
    const L = 20 * k;
    const top = (MAP_Y + MAP_SIZE) * k;
    ctx.save();
    ctx.fillStyle = INK;
    ctx.globalAlpha = Math.min(1, a * 1.4);
    ctx.fillRect(0, top, FRAME_W * k, (FRAME_H - 30) * k - top);
    ctx.globalAlpha = a;
    const lift = (1 - easeOut(a)) * 14 * k;
    ctx.translate(0, lift);
    const total = f.spec.totalFd;
    if (f.quiet) {
      // Nothing moved: say where the trucks stood and what the days cost, not an empty film.
      this.text(REPLAY.quietHead, L, top + 34 * k, `600 ${26 * k}px ${DISPLAY}`, PAPER, "left", (FRAME_W - 40) * k);
      let y = top + 58 * k;
      const shown = f.quiet.slice(0, 3);
      for (const q of shown) {
        this.text(REPLAY.quietTruck(q.no, q.place, REPLAY.quietDays(f.t1 - f.t0)), L, y, `500 ${13 * k}px ${BODY}`, SOFT, "left", (FRAME_W - 40) * k);
        y += 18 * k;
      }
      const tw = this.text(signedFd(total), L, y + 8 * k, `700 ${20 * k}px ${MONO}`, total < -0.5 ? BAD : GOOD);
      this.text(f.spec.unit, L + tw + 8 * k, y + 8 * k, `500 ${12 * k}px ${BODY}`, SOFT, "left", (FRAME_W - 40) * k - tw - 8 * k);
      ctx.restore();
      return;
    }
    this.text(f.spec.unit.replace(/^FD /, "").toUpperCase(), L, top + 18 * k, `600 ${10.5 * k}px ${BODY}`, DIM, "left", (FRAME_W - 40) * k);
    const shown = total * easeOut(clamp01(a * 1.25));
    const tw = this.text(signedFd(shown), L, top + 58 * k, `700 ${40 * k}px ${MONO}`, total < -0.5 ? BAD : GOOD);
    this.text("FD", L + tw + 8 * k, top + 58 * k, `600 ${15 * k}px ${BODY}`, SOFT);
    this.text(REPLAY.loadsLine(f.loads, f.late), L, top + 82 * k, `600 ${13 * k}px ${BODY}`, f.late ? LATE : PAPER, "left", (FRAME_W - 40) * k);
    let y = top + 102 * k;
    if (f.best) {
      this.text(REPLAY.best(f.best.from, f.best.to, fdFull(f.best.payFd)), L, y, `500 ${12 * k}px ${BODY}`, GOLD, "left", (FRAME_W - 40) * k);
      y += 18 * k;
    }
    if (f.spec.cash) this.text(REPLAY.cashLine(fdFull(f.spec.cash.then), fdFull(f.spec.cash.now)) + ((f.spec.owedFd ?? 0) >= 0.5 ? REPLAY.owed(fdFull(f.spec.owedFd!)) : ""), L, y, `500 ${12 * k}px ${BODY}`, SOFT, "left", (FRAME_W - 40) * k);
    ctx.restore();
  }

  /** The film as it stands `ms` after it began. */
  frame(ms: number): void {
    const ctx = this.ctx;
    const k = this.k;
    const t = this.time;
    const T = this.minuteAt(ms);
    this.ensureBase();
    ctx.globalAlpha = 1;
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    const fadeIn = clamp01(ms / (t.intro * 0.8));
    ctx.globalAlpha = fadeIn;
    const b = this.mapBox();
    ctx.drawImage(this.base!, b.x, b.y);
    ctx.globalAlpha = 1;
    this.roads(T);
    // Pops and flashes play out while the days run; the end and the picture are without them.
    const broken = ms < t.intro + t.span + t.end * 0.6 ? this.moments(ms) : new Set<number>();
    this.heads(T, ms, broken);
    this.key();
    this.header(T, clamp01(ms / (t.intro * 0.5)));
    const endA = clamp01((ms - t.intro - t.span) / t.end);
    if (endA < 1) {
      ctx.save();
      ctx.globalAlpha = fadeIn;
      this.gauges(T);
      ctx.restore();
    }
    if (endA > 0) {
      this.bestRoad(endA);
      this.ending(endA);
    }
    this.foot();
    void k;
  }

  /** The last picture: every road, the total, the best haul. */
  still(): void {
    this.frame(this.time.total + 1);
  }
}

/** Where this browser can record a canvas as a clip: its type, or null. */
export function clipType(): string | null {
  if (typeof MediaRecorder !== "function" || typeof HTMLCanvasElement === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  for (const t of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    try {
      if (MediaRecorder.isTypeSupported(t)) return t;
    } catch {
      /* try the next */
    }
  }
  return null;
}

/**
 * The film as a clip: played again on a canvas of its own at full speed and recorded as it plays, with a short hold on
 * the end. `onShare` follows the recording (0 to 1). Null where the browser refuses.
 */
export async function recordClip(film: Film, address: string, onShare?: (x: number) => void, signal?: { stop: boolean }): Promise<Blob | null> {
  const type = clipType();
  if (!type) return null;
  const cv = document.createElement("canvas");
  const painter = new FilmPainter(cv, film, address, false, 2);
  // It opens on the finished picture, held a moment: a clip's first frame is the picture a chat shows for it.
  const lead = 900;
  painter.still();
  const stream = cv.captureStream(30);
  let rec: MediaRecorder;
  try {
    rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 });
  } catch {
    return null;
  }
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(500);
  const total = lead + painter.time.total + 2200;
  const start = performance.now();
  await new Promise<void>((r) => {
    const tick = () => {
      const ms = performance.now() - start;
      if (ms < lead) painter.still();
      else painter.frame(Math.min(ms - lead, painter.time.total + 1));
      onShare?.(Math.min(1, ms / total));
      if (ms >= total || signal?.stop) return r();
      setTimeout(tick, 1000 / 30);
    };
    tick();
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((t) => t.stop());
  cv.width = cv.height = 0;
  if (signal?.stop) return null;
  return new Blob(chunks, { type: type.split(";")[0] });
}

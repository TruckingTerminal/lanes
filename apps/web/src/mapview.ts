import { motion, moving } from "./motion.js";
import type { Equipment } from "@lanes/config";
import { hubRoute, legKeyOf, type Load, type Truck, type World } from "@lanes/engine";
import { icon, PAL } from "./art.js";
import { drawText, textWidth } from "./font.js";
import { isHuman } from "./game.js";
import { buildLights, buildMap, hash, headingDir, localHour, skyAt, sunTimes, truckMarkers, type MapArt } from "./map.js";
import { TRUCK_SCALE, truckFrame } from "./assets.js";
import { companyPaint, drawRig, rigFrame, type Paint } from "./rig3d/bake.js";
import { poseAlong, type Pose } from "./rig3d/heading.js";
import { RIG } from "./rig3d/models.js";
import { drawOn, hourAhead, hourAt, runOf, type Drawn, type HourAhead } from "./rig3d/roadplace.js";
import { alone, aside, facing, lanes, type Car, type Side } from "./rig3d/traffic.js";
import { axes, bayAngle, park, rank, type Bay, type Standing } from "./rig3d/parking.js";
import { CITY_SCALE, citySprite, drawRain, drawSnow, hasPaintedMap, MAP_H, MAP_W, mapLevel, mapSurround, seasonOf, spriteFrame, TOWN_SCALE, townKindAt, townSprite, vfxSprite, type Season } from "./mapart.js";
import { weatherAt, weatherLabel, type Weather } from "./weather.js";
import { bumpData, clockMin, isPhone, mapStripShown, myTrucks, S, selectTruck, setTab, SPEEDS } from "./state.js";
import { hasTwo, kindInView, switchCompany } from "./companies.js";
import { rankStarters } from "./hubcard.js";
import { openLoadsAt, reloadLabel, seasonSwing } from "./logic.js";
import { signedPct, TRAILER_NAME } from "./format.js";
import { mapSpots, mapTowns, nearestDot, nearestSpot, townFloor, underCity } from "./mapplaces.js";
import { cityName, hasSections, placeLabel } from "./placewords.js";
import { SECURITY } from "./copy.js";
import { INTERSTATES, pickRoads, RoadLayer, shieldFade, shieldPicture, Shields, SHIELDS, type RoadView } from "./interstates.js";
import { BAND_WORD, drawLens, lensOn, marketEq, viewMarkets } from "./marketlens.js";

/**
 * The map window: the pixel base layer sized to the window, zoom and pan in device
 * pixels, trucks and labels drawn every frame, and the pointer handling. Imperative
 * on purpose: it draws to a canvas the MapView component owns.
 */

let art: MapArt | null = null;
/** The long Interstates (interstates.ts), picked and painted for the art in use. */
let interstates: RoadLayer | null = null;
let roadsAsked: MapArt | null = null;
let shields: Shields | null = null;
/** What the last frame put over the roads (names, tags, your trucks, pins), and the zoom and pan it did it at: the shields keep clear of it. */
let covered: { boxes: Box[]; k: number; panX: number; panY: number } = { boxes: [], k: 1, panX: 0, panY: 0 };
/** The roads the last frame's lanes ran along, by the pairs of cities they join, and the lanes' lines as segments in map pixels. */
let laneRoads: { key: string; edges: Set<number>; segs: number[] } = { key: "", edges: new Set(), segs: [] };
let cv: HTMLCanvasElement | null = null;
let wrap: HTMLElement | null = null;
let tip: HTMLElement | null = null;

/**
 * The zoom levels are device pixels per level-0 art pixel: the fit (whatever fills the window, drawn
 * smoothed) and then the whole numbers above it, where the painted levels draw pixel for pixel.
 */
const STEPS = [1, 2, 3, 4, 6, 8];
function levels(): number[] {
  const f = fitK();
  const L = [f];
  for (const n of STEPS) if (n > f * 1.08) L.push(n);
  return L;
}
/** Device pixels per map pixel at 1×: the whole part of the device pixel ratio, so a map pixel is one CSS pixel. */
let sDev = 1;
/** The nearest level to where the zoom is heading: what the labels, markers and hit radii size by. */
let zoomIdx = 0;
/** The zoom in motion: `zf` is what is drawn, `zt` where it is heading; eased every frame, and the levels are where it settles. */
let zf = 1;
let zt = 1;
/** Where a wheel or pinch gesture started, so a short flick still moves one level. */
let gestureFrom = 1;
/** The map point (world x, y) held under canvas point (x, y) while the zoom moves. */
let anchor: [number, number, number, number] | null = null;
/** Pan inertia after a drag, in canvas pixels per millisecond. */
let vel: [number, number] = [0, 0];
let dragging = false;
let lastFrame = 0;
let snapTimer = 0;
let panX = 0;
let panY = 0;
let buildTimer = 0;
/** The zoom relative to the fit: 1 with the whole country in view. */
export const zoom = (): number => levels()[zoomIdx]! / fitK();
export const zoomIndex = (): number => zoomIdx;
/** What the zoom readout shows: Fit, or the whole-number scale the map rests at. */
export const zoomLabel = (): string => (zoomIdx === 0 ? "Fit" : `${levels()[zoomIdx]}×`);
export const maxZoom = (): boolean => zoomIdx === levels().length - 1;
/**
 * Device pixels per art pixel at the fit: the whole map in the window, except in a portrait window (a phone), where
 * the country at full width is a thin band; there the map fills at least the room above the half sheet, and pans.
 */
const fitK = () => {
  if (!cv || !art) return 1;
  // On a laptop the fit is the part of the window the console and the news strip leave uncovered.
  const contain = side ? Math.min(viewW() / art.W, viewH() / art.H) : Math.min(cv.width / art.W, cv.height / art.H);
  // Before a company (S1) the whole country fits, so every ringed city is in view (QA: cut at Kansas City on a phone).
  // On a phone, a margin, so a coast city's label isn't cut at the screen's edge (Seattle, Los Angeles).
  if (cv.height > cv.width) return S.game?.player ? Math.max(contain, (0.5 * cv.height) / art.H) : 0.9 * contain;
  return contain;
};
/** Device pixels at the canvas's foot hidden by the phone's sheet: centring and panning keep the map above them. */
let insetB = 0;
export function setMapInset(cssPx: number): void {
  insetB = Math.round(cssPx * (window.devicePixelRatio || 1));
  // The sheet measured just after a flight landed (a reload's first view): the flight's point goes to the middle of what
  // the sheet leaves in view, not the canvas's.
  if (landed && performance.now() - landed.at < LANDED_MS) centerOn(landed.x, landed.y);
  else clampPan();
}
/** Where the last flight ended and when, until the map is touched. */
let landed: { x: number; y: number; at: number } | null = null;
const LANDED_MS = 2000;
const viewH = (): number => Math.max(1, (cv?.height ?? 1) - insetB);
/**
 * The laptop's console stands over the map's right side and the news strip over its foot: device pixels covered at the
 * right (`insetR`) and the foot (`insetB`). The fit, the centre and the names keep to what is left; `side` marks that
 * they apply (a phone's sheet sets only the foot, and its fit stays the whole canvas).
 */
let insetR = 0;
let side = false;
const viewW = (): number => Math.max(1, (cv?.width ?? 1) - insetR);
/** The point the view centres on: the middle of the uncovered part on a laptop; on a phone the middle across, above the sheet. */
const midX = (): number => viewW() / 2;
export function setMapSide(rightCss: number, footCss: number, console: DOMRect | null = null, canvasLeft = 0, canvasTop = 0): void {
  const dpr = window.devicePixelRatio || 1;
  cover = console ? [Math.ceil((console.left - canvasLeft) * dpr), Math.ceil((console.top - canvasTop) * dpr), Math.floor(console.width * dpr), Math.floor(console.height * dpr)] : null;
  const r = Math.round(rightCss * dpr);
  const b = Math.round(footCss * dpr);
  const on = rightCss > 0 || footCss > 0;
  if (r === insetR && b === insetB && on === side) return;
  const center = cv && art ? toWorld(midX(), viewH() / 2) : null;
  insetR = r;
  insetB = b;
  side = on;
  if (!cv || !art) return;
  if (zoomIdx === 0) {
    zf = zt = fitK();
    anchor = null;
  }
  if (center) centerOn(center[0], center[1]);
}
const kScale = () => zf;
const nearestLevel = (z: number): number => {
  const L = levels();
  let best = 0;
  for (let i = 1; i < L.length; i++) if (Math.abs(Math.log(L[i]! / z)) < Math.abs(Math.log(L[best]! / z))) best = i;
  return best;
};

/**
 * The minute the map draws: the clock, and in a test world, where the clock moves an hour at a time, the part of the next
 * hour already run at the chosen speed, so the trucks roll and the sun moves smoothly between the hours.
 */
let seenT = -1;
let seenAt = 0;
function mapMin(): number {
  const g = S.game;
  const base = clockMin();
  if (!g || g.kind === "live") return base;
  const now = performance.now();
  if (g.w.t !== seenT) {
    seenT = g.w.t;
    seenAt = now;
  }
  const rate = SPEEDS[S.speed]?.hoursPerSec ?? 0;
  return base + Math.min(59, ((now - seenAt) / 1000) * rate * 60);
}

/** Last heading per truck, so a parked truck keeps facing the way it arrived. */
const headings = new Map<number, number>();
/** The leg the last truck asked for (truckXY) is on: its road's point at each mile, on the map, how far along it is, the way it runs (radians) and its pace now. */
interface Leg {
  at: (mi: number) => [number, number];
  done: number;
  total: number;
  /** Miles of its road's line on the map: a leg between places can be longer than the line between their cities. */
  line: number;
  way: number;
  mph: number;
}
let leg: Leg | null = null;
/** Each truck's coming hour (rig3d/roadplace.ts), worked out once for each state the world has it in. */
const hours = new Map<number, { w: World; t: number; left: number; run: string; wait: number; hour: HourAhead }>();
/** Each truck on the road as last drawn: how far along, and its lane. */
const rolling = new Map<number, Drawn>();
let sides = new Map<number, Side>();
/** Where the trucks on the road stand in the frame being painted, so each is worked out once; empty between frames. */
const spots = new Map<number, { leg: Leg | null; p: [number, number] }>();
let sidesAt = 0;
let sidesOf: typeof S.game = null;
/** Each truck's last pose on its road (rig3d), kept while it has moved less than a tenth of a pixel, and once it has parked. */
const poses = new Map<number, { pose: Pose; done: number; total: number; to: number; metre: number }>();
const standing = (b: Bay): Pose => ({ cab: b.angle, box: b.angle });
/** The 3D trucks' lengths, in pixels of the painted sheets they stand in for (whose trucks are about 60 of a cell's 68): yours, and the others'. */
const RIG_PX = { mine: 72, other: 80 };
/** Map units to a road mile, the same all over the map near enough. */
let perMile = 0;
function milesOnMap(): number {
  if (!perMile) {
    const [a, b] = [art!.project(-96, 36), art!.project(-96, 40)];
    perMile = Math.hypot(b[0] - a[0], b[1] - a[1]) / (4 * 69.05);
  }
  return perMile;
}
/** The pose of the truck truckPoint was just asked for, drawn at `metre` map units to its metre. */
function poseOf(t: Truck, metre: number): Pose | null {
  const had = poses.get(t.id);
  if (!leg) return had?.pose ?? null;
  if (had && had.metre === metre && had.total === leg.total && had.to === t.targetHub && Math.abs(had.done - leg.done) * perMile * zf < 0.1) return had.pose;
  const pose = poseAlong(leg.at, leg.done, leg.total, milesOnMap(), metre);
  poses.set(t.id, { pose, done: leg.done, total: leg.total, to: t.targetHub, metre });
  return pose;
}
/** Where each standing truck of the others is drawn, by its city: its bay (rig3d/parking.ts), kept while it stands there. */
const bays = new Map<number, { hub: number; bay: Bay }>();
/** The ways each city's own roads run. */
const cityRoads = new Map<number, number[]>();
/** The city a truck that isn't on the road stands in. */
const standsAt = (t: Truck): number => (t.status === "unloading" ? t.targetHub : t.hub);
/** The way a standing truck came in: as the page last saw it on the road, or by the road it is unloading at the end of. */
function arrival(t: Truck, metre: number): number | null {
  const had = poses.get(t.id);
  if (had && had.to === standsAt(t)) return had.pose.box;
  const w = S.game!.w;
  const route = t.status === "unloading" && t.hub !== t.targetHub ? hubRoute(w, t.hub, t.targetHub) : null;
  if (route) {
    const at = (mi: number): [number, number] => {
      const [lat, lon] = w.net.roads.pointAlong(route, mi, w.net.hubs[t.hub]!, w.net.hubs[t.targetHub]!);
      return art!.project(lon, lat);
    };
    return poseAlong(at, route.miles, route.miles, milesOnMap(), metre).box;
  }
  const dir = headings.get(t.id);
  return dir === undefined ? null : (dir * Math.PI) / 4;
}
function roadsOf(hub: number): number[] {
  let ways = cityRoads.get(hub);
  if (!ways) {
    const { hubs, roads } = S.game!.w.net;
    const h = hubs[hub]!;
    // Highways before the rest, then the nearest.
    const near = roads.nearestPoints(h.lat, h.lon, 12).sort((a, b) => roads.edges[a.edge]!.cls - roads.edges[b.edge]!.cls || a.mi - b.mi);
    ways = axes(
      near.map((n) => {
        const [x0, y0] = art!.project(roads.lon[n.point]!, roads.lat[n.point]!);
        const [x1, y1] = art!.project(roads.lon[n.point + 1]!, roads.lat[n.point + 1]!);
        return Math.atan2(y1 - y0, x1 - x0);
      }),
    );
    cityRoads.set(hub, ways);
  }
  return ways;
}
/** The bay of another company's standing truck. A truck without one brings its whole city's up to date; the rest stay put. */
function bayOf(t: Truck, metre: number): Bay {
  const hub = standsAt(t);
  const had = bays.get(t.id);
  if (had && had.hub === hub) return had.bay;
  const me = (S.game!.carrier ?? S.game!.player)?.id;
  const here: Standing[] = [];
  const kept = new Map<number, Bay>();
  for (const o of S.game!.w.trucks) {
    if (o.companyId === me || o.companyId === 0 || o.status === "retired" || o.status === "listed" || isMoving(o) || standsAt(o) !== hub) continue;
    const b = bays.get(o.id);
    if (b && b.hub === hub) kept.set(o.id, b.bay);
    here.push({ id: o.id, angle: b ? null : arrival(o, metre) });
  }
  const mine = myTrucks().filter((o) => !isMoving(o) && o.status !== "listed" && standsAt(o) === hub);
  const myMetre = RIG_PX.mine / (TRUCK_SCALE * RIG.length);
  const [hx, hy] = art!.hubXY[hub]!;
  const taken = [...ranked(mine, myMetre).values()].map((b) => ({ bay: { ...b, x: b.x - hx, y: b.y - hy }, metre: myMetre }));
  for (const [id, bay] of park(here, kept, roadsOf(hub), metre, taken)) bays.set(id, { hub, bay });
  return bays.get(t.id)!.bay;
}
/** The last row of your trucks worked out for each city. */
const rows = new Map<number, { key: string; bays: Map<number, Bay> }>();
/** Your trucks standing in one city, drawn side by side within their discs: the angle the first with a known way in came at. */
function ranked(list: readonly Truck[], metre: number): Map<number, Bay> {
  if (!list.length) return new Map();
  const key = `${metre}|${list.map((t) => t.id).join()}`;
  const hub = standsAt(list[0]!);
  const had = rows.get(hub);
  if (had && had.key === key) return had.bays;
  let known: number | null = null;
  for (const t of list) known ??= arrival(t, metre);
  const spots = list.map((t) => truckPoint(t)!);
  const [x, y] = [0, 1].map((i) => spots.reduce((s, p) => s + p[i as 0 | 1], 0) / spots.length) as [number, number];
  const out = rank(list.map((t) => t.id), known ?? bayAngle(Math.min(...list.map((t) => t.id)), roadsOf(standsAt(list[0]!))), metre, 0.3 * RIG.length * metre);
  for (const [id, b] of out) out.set(id, { ...b, x: x + b.x, y: y + b.y });
  rows.set(hub, { key, bays: out });
  return out;
}
const DIR_VEC: [number, number][] = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
/** Tallest tower of each city class, in art pixels, for placing pins and labels above the skyline. */
const CITY_TOP = [4, 6, 10, 13];
/** Dot colour by equipment for the other carriers' trucks: white van, blue reefer, amber flatbed. */
const EQUIP_DOT: Record<Equipment, string> = { van: PAL.white, reefer: PAL.blueL, flatbed: PAL.amber };
const diamonds = new Map<string, HTMLCanvasElement>();
/** The reefer's mark: a blue diamond `r` device pixels from centre to tip, outlined in ink (inside a lime one for a player). */
function reeferDiamond(r: number, edge: number, player: boolean): HTMLCanvasElement {
  const key = `${r}|${edge}|${player}`;
  let cv = diamonds.get(key);
  if (cv) return cv;
  cv = document.createElement("canvas");
  cv.width = cv.height = 2 * r + 1;
  const g = cv.getContext("2d")!;
  const fill = (rr: number, c: string) => {
    g.fillStyle = c;
    for (let dy = -rr; dy <= rr; dy++) g.fillRect(r - (rr - Math.abs(dy)), r + dy, 2 * (rr - Math.abs(dy)) + 1, 1);
  };
  fill(r, PAL.ink0);
  if (player) fill(r - edge, PAL.lime);
  fill(r - (player ? 2 : 1) * edge, EQUIP_DOT.reefer);
  diamonds.set(key, cv);
  return cv;
}

export function resetArt(): void {
  art = null;
  lightsCv = null;
  interstates?.dispose();
  interstates = null;
  shields = null;
  laneRoads = { key: "", edges: new Set(), segs: [] };
  routeSites = null;
  headings.clear();
  poses.clear();
  bays.clear();
  rows.clear();
  cityRoads.clear();
  perMile = 0;
}

function buildArt(W: number, H: number, devW: number, devH: number): void {
  const g = S.game;
  if (!g || !cv) return;
  const old = art;
  const center = old ? toWorld(midX(), side ? viewH() / 2 : cv.height / 2) : null;
  const t0 = performance.now();
  art = buildMap(g.w.net.hubs, g.w.net.roads, W, H, mapTowns(g.w.net));
  lightsCv = null;
  interstates?.dispose();
  interstates = null;
  shields = null;
  laneRoads = { key: "", edges: new Set(), segs: [] };
  routeSites = null;
  headings.clear();
  console.info(`map ${W}×${H} painted in ${Math.round(performance.now() - t0)} ms`);
  cv.width = devW;
  cv.height = devH;
  const f = fitK();
  if (zoomIdx === 0 || zf < f) {
    zoomIdx = 0;
    zf = zt = f;
    anchor = null;
  }
  if (center && old) centerOn((center[0] / old.W) * W, (center[1] / old.H) * H);
  else clampPan();
}

/**
 * Sizes the canvas to the map window in device pixels and (re)builds the base to match: the painted
 * map keeps its own size and the fit level scales it to the window; the code-drawn fallback is
 * built at the window size, one art pixel per device pixel.
 */
export function fitMap(): void {
  if (!S.game || !wrap || !cv) return;
  const cssW = wrap.clientWidth;
  const cssH = wrap.clientHeight;
  if (cssW < 40 || cssH < 40) return;
  const dpr = window.devicePixelRatio || 1;
  sDev = Math.max(1, Math.floor(dpr));
  const devW = Math.floor(cssW * dpr);
  const devH = Math.floor(cssH * dpr);
  const painted = hasPaintedMap();
  const W = painted ? MAP_W : Math.min(1600, Math.max(320, Math.floor(devW / sDev)));
  const H = painted ? MAP_H : Math.min(1000, Math.max(200, Math.floor(devH / sDev)));
  if (!art) buildArt(W, H, devW, devH);
  else if (art.W !== W || art.H !== H) {
    clearTimeout(buildTimer);
    buildTimer = window.setTimeout(() => buildArt(W, H, devW, devH), 200);
  } else if (cv.width !== devW || cv.height !== devH) {
    const center = toWorld(midX(), side ? viewH() / 2 : cv.height / 2);
    cv.width = devW;
    cv.height = devH;
    if (zoomIdx === 0) {
      zf = zt = fitK();
      anchor = null;
    }
    centerOn(center[0], center[1]);
  }
  bumpData();
}

function toScreen(x: number, y: number): [number, number] {
  const k = kScale();
  return [Math.round(x * k - panX), Math.round(y * k - panY)];
}
function toWorld(cx: number, cy: number): [number, number] {
  const k = kScale();
  return [(cx + panX) / k, (cy + panY) / k];
}
/** Whether the map is larger than the window in either direction, so there is somewhere to pan. */
function canPan(): boolean {
  if (!cv || !art) return false;
  const k = kScale();
  return art.W * k > cv.width + 1 || art.H * k > cv.height + 1;
}
const shades = new WeakMap<HTMLImageElement, string>();
/** The painting's deep-sea colour at its corner, darkened: what the window shows around the map. */
function edgeShade(img: HTMLImageElement): string {
  let s = shades.get(img);
  if (!s) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    // The sea itself, as painted: the darkest of a few points along the painting's foot (the Gulf and the Pacific). Its
    // top corner is land (snow in winter) and its outer margin a pale slate, which both read as a grey band (Jeff).
    let best = [0, 0, 0, Infinity];
    for (const fx of [0.35, 0.45, 0.5, 0.55, 0.6]) {
      g.drawImage(img, Math.floor(img.width * fx), img.height - 3, 1, 1, 0, 0, 1, 1);
      const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
      const lum = r! + gg! + b!;
      if (lum < best[3]!) best = [r!, gg!, b!, lum];
    }
    s = `rgb(${best[0]},${best[1]},${best[2]})`;
    shades.set(img, s);
  }
  return s;
}
/**
 * On a phone the zoom buttons stand over the canvas's top: the view may pan this many device pixels past the map's top
 * edge, so a truck or a town in the far north comes to rest below them, not under them.
 */
const topRoom = (): number => (side ? 0 : Math.round(TOP_ROOM_CSS * (window.devicePixelRatio || 1)));
const TOP_ROOM_CSS = 64;
/** Keeps the map on the canvas: panned within its edges when larger than the window, centred when smaller. */
function clampPan(): void {
  if (!cv) return;
  const k = kScale();
  const mw = (art?.W ?? 0) * k;
  const mh = (art?.H ?? 0) * k;
  const vh = viewH();
  const vw = viewW();
  panX = mw <= vw ? -Math.round((vw - mw) / 2) : Math.round(Math.max(0, Math.min(mw - vw, panX)));
  panY = mh <= vh ? -Math.round((vh - mh) / 2) : Math.round(Math.max(-topRoom(), Math.min(mh - vh, panY)));
}
export function centerOn(wx: number, wy: number): void {
  if (!cv) return;
  anchor = null;
  vel = [0, 0];
  panX = wx * kScale() - midX();
  panY = wy * kScale() - viewH() / 2;
  clampPan();
}

/**
 * The arrival (specs/first-ten-minutes.md, S1): the view flies from where it is to a hub, at a zoom where the hub, its
 * roads and your truck read, in 1.5 s (at once under reduced motion). Asked for before the map is painted, it waits.
 */
let fly: { hub: number; t0: number; z0: number; c0: [number, number]; truck: number | null } | null = null;
let flyPending: number | null = null;
const FLY_MS = 1500;
let flyInstant = false;
let flyTruck: number | null = null;
/** `truck`: the view ends on that truck where it stands or rolls (a reload's first view), not on its hub. */
export function flyTo(hub: number, instant = false, truck: number | null = null): void {
  flyPending = hub;
  flyInstant = instant;
  flyTruck = truck;
}
function startFly(now: number): void {
  if (flyPending === null || !cv || !art) return;
  const reduced = !moving();
  fly = { hub: flyPending, t0: reduced || flyInstant ? now - FLY_MS : now, z0: zf, c0: toWorld(midX(), viewH() / 2), truck: flyTruck };
  flyPending = null;
  flyTruck = null;
  anchor = null;
  vel = [0, 0];
}
/** The fly's end: about two CSS pixels per art pixel, the level nearest that. */
const flyZoom = (): number => levels()[nearestLevel(2 * sDev)]!;
function stepFly(now: number): void {
  if (!fly || !cv || !art) return;
  const p = Math.min(1, (now - fly.t0) / FLY_MS);
  const e = p * p * (3 - 2 * p);
  const z1 = flyZoom();
  const ft = fly.truck !== null ? S.game?.w.trucks[fly.truck - 1] : undefined;
  const [hx, hy] = (ft ? truckPoint(ft) : null) ?? art.hubXY[fly.hub]!;
  zf = zt = Math.exp(Math.log(fly.z0) + (Math.log(z1) - Math.log(fly.z0)) * e);
  const cx = fly.c0[0] + (hx - fly.c0[0]) * e;
  const cy = fly.c0[1] + (hy - fly.c0[1]) * e;
  panX = cx * zf - midX();
  panY = cy * zf - viewH() / 2;
  clampPan();
  if (p >= 1) {
    zoomIdx = nearestLevel(z1);
    fly = null;
    landed = { x: hx, y: hy, at: now };
    bumpData();
  }
}
/** The truck the map follows (S6): the selected one if it's on the road, else your first truck on the road. */
export function followed(): Truck | undefined {
  const moving = myTrucks().filter((t) => isMoving(t));
  return moving.find((t) => t.id === S.selTruck) ?? moving[0];
}
/** Eases the view toward the followed truck, at the zoom the player chose, while following is on. */
function followTruck(): void {
  if (!S.following || dragging || !cv) return;
  const t = followed();
  const p = t ? truckPoint(t) : null;
  if (!p) return;
  const k = kScale();
  const tx = p[0] * k - midX();
  const ty = p[1] * k - viewH() / 2;
  panX += (tx - panX) * 0.15;
  panY += (ty - panY) * 0.15;
  clampPan();
}

/** Whether the map has its painting up (or has given up waiting for it): until then the map shows the hub's picture. */
let mountedAt = 0;
export const mapPainted = (): boolean => !!art && (hasPaintedMap() || performance.now() - mountedAt > 4000);
/** Heads for a zoom level, keeping the map point under canvas pixel (ax, ay) where it is; the frame loop eases the view there. */
export function setZoom(idx: number, ax?: number, ay?: number): void {
  const L = levels();
  const next = Math.max(0, Math.min(L.length - 1, idx));
  if (next === zoomIdx && zt === L[next]) return;
  zoomTo(L[next]!, ax, ay);
}
/** Heads for any zoom factor between the first and last level (wheel and pinch move freely; `snapZoom` settles them). */
function zoomTo(target: number, ax?: number, ay?: number): void {
  if (!cv) return;
  const L = levels();
  zt = Math.max(L[0]!, Math.min(L[L.length - 1]!, target));
  zoomIdx = nearestLevel(zt);
  const x = ax ?? midX();
  const y = ay ?? (side ? viewH() / 2 : cv.height / 2);
  const [wx, wy] = toWorld(x, y);
  anchor = [wx, wy, x, y];
  vel = [0, 0];
  if (tip) tip.hidden = true;
  cv.style.cursor = canPan() ? "grab" : "crosshair";
  bumpData();
}
/** Settles a free zoom on a level, so the map rests at a whole-number scale: the nearest one, or the next one along for a short flick. */
function snapZoom(): void {
  const L = levels();
  let idx = nearestLevel(zt);
  const moved = Math.log(zt / gestureFrom);
  if (L[idx] === gestureFrom && Math.abs(moved) > 0.1) idx = Math.max(0, Math.min(L.length - 1, idx + Math.sign(moved)));
  gestureFrom = L[idx]!;
  zoomTo(L[idx]!, anchor?.[2], anchor?.[3]);
}
/** A wheel or pinch step: remembers where the gesture started the first time, then moves the target. */
function freeZoom(target: number, x: number, y: number): void {
  if (!snapTimer) gestureFrom = zt;
  zoomTo(target, x, y);
}
/** Moves the zoom and the pan toward where they are heading; called once per frame before drawing. */
function stepView(now: number): void {
  const dt = Math.min(50, lastFrame ? now - lastFrame : 16);
  lastFrame = now;
  if (zf !== zt) {
    zf = Math.abs(zt - zf) < 0.003 * zt ? zt : zf + (zt - zf) * (1 - Math.exp(-dt / 70));
    if (anchor) {
      const k = kScale();
      panX = anchor[0] * k - anchor[2];
      panY = anchor[1] * k - anchor[3];
    }
    clampPan();
    if (zf === zt) anchor = null;
  }
  if (!dragging && (vel[0] !== 0 || vel[1] !== 0)) {
    panX += vel[0] * dt;
    panY += vel[1] * dt;
    const d = Math.exp(-dt / 240);
    vel = [vel[0] * d, vel[1] * d];
    if (Math.hypot(vel[0], vel[1]) < 0.02) vel = [0, 0];
    clampPan();
  }
}
/** Centres the view on one of the player's trucks when zoomed in. */
export function focusTruck(t: Truck): void {
  const p = zoomIdx > 0 ? truckPoint(t) : null;
  if (p) centerOn(p[0], p[1]);
}

// --- Trucks on the map ----------------------------------------------------------------

/** Where the world has a truck in the minute the map draws: miles along its leg, the leg's length, and its pace. */
function realPlace(w: World, t: Truck, minute: number): { done: number; total: number; mph: number; run: string } {
  const run = runOf(t);
  const wait = t.breakdownMin + (t.pauseMin ?? 0);
  let had = hours.get(t.id);
  if (!had || had.w !== w || had.t !== w.t || had.left !== t.remainingMi || had.wait !== wait || had.run !== run) hours.set(t.id, (had = { w, t: w.t, left: t.remainingMi, run, wait, hour: hourAhead(w, t) }));
  const { mi, mph } = hourAt(had.hour, minute - w.t);
  // A leg the engine hasn't begun yet still carries the last one's length.
  const total = t.legMiles > 0 && t.legKey === legKeyOf(w, t) ? t.legMiles : t.remainingMi;
  return { done: Math.max(0, Math.min(total, total - t.remainingMi + mi)), total, mph, run };
}
/** A truck's point: on its road's line where it's on the road, else its city's. */
function truckXY(t: Truck): [number, number] | null {
  leg = null;
  const w = S.game!.w;
  const xy = art!.hubXY;
  if (t.status === "retired" || t.status === "listed" || t.companyId === 0) return null;
  const a = xy[t.hub]!;
  if (!isMoving(t)) {
    rolling.delete(t.id);
    return t.status === "unloading" ? xy[t.targetHub]! : a;
  }
  const spot = spots.get(t.id);
  if (spot) {
    leg = spot.leg;
    return [spot.p[0], spot.p[1]];
  }
  const b = xy[t.targetHub]!;
  const minute = mapMin();
  const real = realPlace(w, t, minute);
  const { total } = real;
  const now = drawOn(rolling.get(t.id), real.run, real.done, minute, real.mph);
  rolling.set(t.id, now);
  const done = Math.min(total, now.done);
  // Waiting for its real place to come up to it, it stands.
  const mph = now.done > real.done + 0.01 ? 0 : real.mph;
  const route = hubRoute(w, t.hub, t.targetHub);
  if (route) {
    const from = w.net.hubs[t.hub]!;
    const to = w.net.hubs[t.targetHub]!;
    const at = (mi: number): [number, number] => {
      const [lat, lon] = w.net.roads.pointAlong(route, mi, from, to);
      return art!.project(lon, lat);
    };
    const p = at(done);
    const q = done + 12 < total ? at(done + 12) : at(Math.max(0, done - 12));
    const sign = done + 12 < total ? 1 : -1;
    const [dx, dy] = [(q[0] - p[0]) * sign, (q[1] - p[1]) * sign];
    if (dx !== 0 || dy !== 0) headings.set(t.id, headingDir(dx, dy));
    leg = { at, done, total, line: Math.min(total, route.miles), way: Math.atan2(dy, dx), mph };
    return p;
  }
  headings.set(t.id, headingDir(b[0] - a[0], b[1] - a[1]));
  const k = total > 0 ? Math.max(0, Math.min(1, done / total)) : 1;
  if (total > 0) leg = { at: (mi) => [a[0] + ((b[0] - a[0]) * mi) / total, a[1] + ((b[1] - a[1]) * mi) / total], done: k * total, total, line: total, way: Math.atan2(b[1] - a[1], b[0] - a[0]), mph };
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}
/** Whether its load is on the trailer: a flatbed's deck is bare on the way to a pickup. */
const carrying = (t: Truck): boolean => t.status === "loaded" || t.status === "unloading";
const isMoving = (t: Truck) => (t.status === "toPickup" || t.status === "loaded" || t.status === "repositioning") && t.targetHub !== t.hub;

/** Map units to a metre of the others' trucks, and of yours at this zoom. */
const otherMetre = RIG_PX.other / (2 * TRUCK_SCALE * RIG.length);
const mineScale = (k: number): number => Math.max(k / TRUCK_SCALE, Math.max(0.5, Math.round(((50 * (window.devicePixelRatio || 1)) / 68) * 4) / 4));
const mineMetre = (k: number): number => (mineScale(k) * RIG_PX.mine) / (RIG.length * k);
/** Yours at the zoom the view is heading for, which is what its pose is worked out at. */
const restMetre = (): number => mineMetre(levels()[zoomIdx]!);
/** Closer than this a truck is drawn as one, and stands clear of the others going its way; further out it's a dot, on its own side of the road. */
const NEAR = 4;

/**
 * Every truck on the road for the frame about to be painted: how far along it is, and how far right of its road's line. Done
 * before the view moves, so the view that follows a truck follows it where it's drawn.
 */
function settle(now: number): void {
  spots.clear();
  const g = S.game!;
  if (sidesOf !== g) {
    sidesOf = g;
    sides = new Map();
    rolling.clear();
    hours.clear();
  }
  const ms = Math.min(100, Math.max(0, now - sidesAt));
  sidesAt = now;
  const k = kScale();
  const me = (g.carrier ?? g.player)?.id;
  const edge = 60 * Math.max(1, k);
  const cars: Car[] = [];
  const next = new Map<number, Side>();
  for (const t of g.w.trucks) {
    if (!isMoving(t)) continue;
    const p = truckXY(t);
    if (!p) continue;
    spots.set(t.id, { leg, p: [p[0], p[1]] });
    if (!leg) continue;
    const [X, Y] = [p[0] * k - panX, p[1] * k - panY];
    const mine = t.companyId === me;
    if (!mine && (X < -edge || Y < -edge || X > cv!.width + edge || Y > cv!.height + edge)) continue;
    const metre = mine ? mineMetre(k) : otherMetre;
    const end = Math.max(0, Math.min(leg.done, leg.line - leg.done)) * milesOnMap();
    // Zoomed out the others are dots: each on its own side of the road, and no lanes among them.
    if (k < NEAR && !mine) next.set(t.id, { lane: 0, off: alone({ end, metre }) });
    else {
      const pose = poseOf(t, mine ? restMetre() : metre) ?? { cab: leg.way, box: leg.way };
      cars.push({ id: t.id, x: p[0], y: p[1], heading: facing(pose), pose, metre, mph: leg.mph, end });
    }
  }
  if (k < NEAR) for (const c of cars) next.set(c.id, { lane: 0, off: alone(c) });
  else for (const [id, s] of lanes(cars, sides, ms)) next.set(id, s);
  sides = next;
}

/** Where a truck is drawn: on the road, at its place in its lane; else in its city. */
function truckPoint(t: Truck): [number, number] | null {
  const p = truckXY(t);
  if (!p) return p;
  if (isMoving(t)) {
    const s = sides.get(t.id);
    if (!s || !leg) return p;
    const mine = t.companyId === (S.game?.carrier ?? S.game?.player)?.id;
    const k = kScale();
    const pose = mine || k >= NEAR ? poseOf(t, mine ? restMetre() : otherMetre) : null;
    const [dx, dy] = aside(pose ? facing(pose) : leg.way, s.off, mine ? mineMetre(k) : otherMetre);
    return [p[0] + dx, p[1] + dy];
  }
  const i = t.id % 64;
  // Your own trucks stay at their hub: the crowd's scatter (up to ~26 map pixels) put a Columbus truck near Cincinnati at 4×.
  const r = t.companyId === (S.game?.carrier ?? S.game?.player)?.id ? 3 : 5 + 2.6 * Math.sqrt(i);
  const a = i * 2.39996;
  return [p[0] + Math.cos(a) * r, p[1] + 3 + Math.abs(Math.sin(a)) * r * 0.7];
}

/** A road route between two hubs as map points (the board's lanes, S3–S4). */
function routePoints(a: number, b: number): [number, number][] | null {
  const w = S.game!.w;
  if (a === b) return null;
  const route = hubRoute(w, a, b);
  if (!route) return null;
  const roads = w.net.roads;
  const pts: [number, number][] = [art!.hubXY[a]!];
  for (const signed of route.edges) {
    const e = roads.edges[signed >= 0 ? signed : -signed - 1]!;
    for (let n = 0; n < e.gn; n++) {
      const k = signed >= 0 ? e.g0 + n : e.g0 + e.gn - 1 - n;
      pts.push(art!.project(roads.lon[k]!, roads.lat[k]!));
    }
  }
  pts.push(art!.hubXY[b]!);
  return pts;
}

/** The leg of a truck on the road as map points: the part driven (from its origin to the truck) and the part to go. */
function routeSplit(t: Truck): { done: [number, number][]; ahead: [number, number][] } | null {
  const w = S.game!.w;
  const route = hubRoute(w, t.hub, t.targetHub);
  const p = truckPoint(t);
  if (!route || !p || !leg) return null;
  const roads = w.net.roads;
  // The line leaves the road for the truck's own lane within its length, so it runs under the truck and not along its side.
  const { at, done: here, total } = leg;
  const reach = (0.8 * RIG.length * mineMetre(kScale())) / milesOnMap();
  const behind: [number, number][] = [art!.hubXY[t.hub]!];
  const ahead: [number, number][] = [p];
  const back = here - reach;
  const front = here + reach;
  if (front < total) ahead.push(at(front));
  route.edges.forEach((signed, i) => {
    const fwd = signed >= 0;
    const e = roads.edges[fwd ? signed : -signed - 1]!;
    for (let n = 0; n < e.gn; n++) {
      const k = fwd ? e.g0 + n : e.g0 + e.gn - 1 - n;
      const mile = route.cum[i]! + (fwd ? roads.along[k]! : e.miles - roads.along[k]!);
      if (mile > back && mile < front) continue;
      (mile <= back ? behind : ahead).push(art!.project(roads.lon[k]!, roads.lat[k]!));
    }
  });
  if (back > 0) behind.push(at(back));
  behind.push(p);
  ahead.push(art!.hubXY[t.targetHub]!);
  return { done: behind, ahead };
}

/** The truck whose road the map lights: the selected one if it's on the road, else your first one on the road. */
const routeTruck = (): Truck | undefined => followed();

/** Where a place (a town under a market) sits on the map. */
function placeXY(i: number): [number, number] | null {
  const p = S.game!.w.net.places[i];
  return p ? art!.project(p.lon, p.lat) : null;
}

/** Where a posting's pin stands: its market's city; with freight.districts on, the place itself, as its other marks do. */
const pinXY = (l: Load): [number, number] => (hasSections(S.game!.w.net) ? placeXY(l.originPlace) : null) ?? art!.hubXY[l.origin]!;

/** Distance from (x, y) to the segment a–b, in map pixels. */
function segDist(x: number, y: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}

/** The rest areas and truck stops along the leg your truck is driving, worked out once per leg. */
let routeSites: { key: string; ids: Set<number> } | null = null;
const NO_SITES = new Set<number>();
function sitesOnRoute(t: Truck | undefined): Set<number> {
  if (!t || !isMoving(t)) return NO_SITES;
  const key = `${t.id}|${t.hub}|${t.targetHub}`;
  if (routeSites?.key === key) return routeSites.ids;
  const pts = routePoints(t.hub, t.targetHub) ?? [];
  const ids = new Set<number>();
  for (const s of S.game!.w.sites) {
    const [x, y] = art!.project(s.lon, s.lat);
    for (let i = 0; i + 1 < pts.length; i++) {
      if (segDist(x, y, pts[i]!, pts[i + 1]!) < 3) {
        ids.add(s.id);
        break;
      }
    }
  }
  routeSites = { key, ids };
  return ids;
}
/** Rest areas and other carriers' truck stops show from this many device pixels per level-0 art pixel, or along your
 * road. */
const SITE_K = 6;
/** Whether a truck-stop site is drawn (and so can be tapped): from 2×, yours always, the rest along your road or from
 * SITE_K. */
function siteShown(s: { id: number; open: boolean; businessId?: number | null }, k: number, onRoute: Set<number>): boolean {
  const w = S.game!.w;
  if (zoom() < 2 || !w.cfg.businesses.enabled) return false;
  if (s.id === S.selSite) return true;
  const b = s.businessId ? w.businesses[s.businessId - 1] : undefined;
  const built = b !== undefined && b.ownerId > 0;
  if (!built && !s.open) return false;
  if (built && b.ownerId === (S.game!.carrier?.id ?? S.game!.player?.id)) return true;
  return k >= SITE_K || onRoute.has(s.id);
}

// --- Day and night over the map -----------------------------------------------------

/** The sky across the window: darkness and dusk glow at SKY_N columns from the left edge to the right. */
interface Sky {
  dark: Float32Array;
  glow: Float32Array;
  maxDark: number;
  any: boolean;
  W: number;
}
const SKY_N = 24;
function skyNow(W: number): Sky {
  const minute = mapMin();
  const hour = (minute / 60) % 24;
  const [rise, set] = sunTimes(Math.floor(minute / 1440) % 365);
  const k = kScale();
  const wy = (viewH() / 2 + panY) / k;
  const dark = new Float32Array(SKY_N);
  const glow = new Float32Array(SKY_N);
  let maxDark = 0;
  let any = false;
  for (let i = 0; i < SKY_N; i++) {
    const X = (i / (SKY_N - 1)) * W;
    const lon = Math.max(-128, Math.min(-62, art!.unproject((X + panX) / k, wy)[0]));
    const s = skyAt(localHour(hour, lon), rise, set);
    dark[i] = s.dark;
    glow[i] = s.glow;
    maxDark = Math.max(maxDark, s.dark);
    if (s.dark > 0.005 || s.glow > 0.005) any = true;
  }
  return { dark, glow, maxDark, any, W };
}
/** Darkness at canvas column X. */
function darkAt(sky: Sky, X: number): number {
  const f = Math.max(0, Math.min(SKY_N - 1, (X / sky.W) * (SKY_N - 1)));
  const i = Math.min(SKY_N - 2, Math.floor(f));
  return sky.dark[i]! + (sky.dark[i + 1]! - sky.dark[i]!) * (f - i);
}
/** Night: the land multiplied toward deep blue (it keeps its shapes) with a little blue lifted into the shadows. */
const NIGHT = [54, 84, 166];
const LIFT = [16, 26, 60];
/** Dusk and dawn: a warm rose over the land where the sun is low, brightest at the line between day and night. */
const DUSK = [255, 150, 110];
const DUSK_ADD = [120, 46, 26];
function drawSky(ctx: CanvasRenderingContext2D, sky: Sky, W: number, H: number): void {
  if (!sky.any) return;
  const mul = ctx.createLinearGradient(0, 0, W, 0);
  const add = ctx.createLinearGradient(0, 0, W, 0);
  for (let i = 0; i < SKY_N; i++) {
    const d = sky.dark[i]!;
    const g = sky.glow[i]! * (1 - 0.45 * d);
    const m = [0, 1, 2].map((c) => Math.round((255 + (NIGHT[c]! - 255) * d) * (1 + (DUSK[c]! / 255 - 1) * g * 0.8)));
    const a = [0, 1, 2].map((c) => Math.round(LIFT[c]! * d + DUSK_ADD[c]! * g));
    mul.addColorStop(i / (SKY_N - 1), `rgb(${m[0]},${m[1]},${m[2]})`);
    add.addColorStop(i / (SKY_N - 1), `rgb(${a[0]},${a[1]},${a[2]})`);
  }
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = mul;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = add;
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over";
}
/** The country's lights (map.ts buildLights), made the first evening it's needed and kept with the map. */
let lightsCv: HTMLCanvasElement | null = null;
const LIGHT_STRIPS = 16;
function drawLights(ctx: CanvasRenderingContext2D, sky: Sky, W: number, H: number, k: number): void {
  if (!art || !S.game || sky.maxDark < 0.03) return;
  if (!lightsCv) {
    const t0 = performance.now();
    lightsCv = buildLights(art.W, art.H, art.project, art.hubXY, art.cityClass, S.game.w.net.roads, mapTowns(S.game.w.net));
    console.info(`map lights painted in ${Math.round(performance.now() - t0)} ms`);
  }
  // Close in, the soft glow spreads over the painted streets: it thins as the zoom comes in.
  const fade = k >= 6 ? 0.55 : k >= 4 ? 0.75 : 1;
  const wy0 = Math.max(0, panY / k);
  const wy1 = Math.min(art.H, (H + panY) / k);
  if (wy1 <= wy0) return;
  ctx.globalCompositeOperation = "lighter";
  ctx.imageSmoothingEnabled = true;
  const sw = W / LIGHT_STRIPS;
  for (let s = 0; s < LIGHT_STRIPS; s++) {
    const a = darkAt(sky, (s + 0.5) * sw);
    if (a < 0.03) continue;
    const wx0 = Math.max(0, (s * sw + panX) / k);
    const wx1 = Math.min(art.W, ((s + 1) * sw + panX) / k);
    if (wx1 <= wx0) continue;
    ctx.globalAlpha = Math.min(1, a * 1.1) * fade;
    ctx.drawImage(lightsCv, wx0, wy0, wx1 - wx0, wy1 - wy0, wx0 * k - panX, wy0 * k - panY, (wx1 - wx0) * k, (wy1 - wy0) * k);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.imageSmoothingEnabled = false;
}
/** The roads picked for a world's network, kept: a map painted again for a new window takes them as they are. */
const pickedRoads = new WeakMap<object, ReturnType<typeof pickRoads>>();
function roadsPicked(roads: Parameters<typeof pickRoads>[0]): ReturnType<typeof pickRoads> {
  let lines = pickedRoads.get(roads);
  if (!lines) pickedRoads.set(roads, (lines = pickRoads(roads)));
  return lines;
}
/** Picks the Interstates for the map in use, once and between frames: no frame waits for it. */
function askInterstates(): void {
  const mine = art;
  if (!mine || !S.game || roadsAsked === mine) return;
  roadsAsked = mine;
  const { roads } = S.game.w.net;
  setTimeout(() => {
    if (art === mine) interstates = new RoadLayer(roadsPicked(roads), mine.project, mine.hubXY, mine.cityClass);
    if (SHIELDS) setTimeout(() => {
      if (art === mine && interstates) shields = new Shields(interstates);
    }, 0);
  }, 0);
}
/** The cities joined by the lines drawn over the roads: the lit truck's road and its load's, your other trucks', the open load's and the bids'. */
function lanesDrawn(): [number, number][] {
  const w = S.game!.w;
  const out: [number, number][] = [];
  const lane = (id: number | null | undefined) => {
    const l = id !== null && id !== undefined ? w.loads.get(id) : undefined;
    if (l) out.push([l.origin, l.dest]);
  };
  lane(S.openLoad);
  for (const t of myTrucks()) {
    if (isMoving(t)) out.push([t.hub, t.targetHub]);
    lane(t.loadId);
    lane(t.nextLoadId);
    lane(w.manualBids.get(t.id)?.loadId);
  }
  return out;
}
/** The roads' numbers on small shields, `strength` from 0 to 1 (shieldFade): over the night, under the lens, the trucks, the lanes and the names. */
function drawShields(ctx: CanvasRenderingContext2D, sky: Sky, v: RoadView, marks: readonly Box[], edge: number, now: number, strength: number): void {
  if (!shields) return;
  const { w } = S.game!;
  const lanes = lanesDrawn().filter(([a, b]) => a !== b);
  const key = lanes.join("|");
  if (laneRoads.key !== key) {
    const segs: number[] = [];
    for (const [a, b] of lanes) (routePoints(a, b) ?? []).forEach((p, i, l) => i && segs.push(...l[i - 1]!, ...p));
    laneRoads = { key, edges: new Set(lanes.flatMap(([a, b]) => [...(hubRoute(w, a, b)?.edges ?? [])].map((e) => (e >= 0 ? e : -e - 1)))), segs };
  }
  // The last frame's boxes where this frame's zoom and pan put their middles, each at its own size.
  const f = v.k / covered.k;
  const moved = (b: Box): Box => {
    const [x, y] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const [dx, dy] = [(x + covered.panX) * f - v.panX - x, (y + covered.panY) * f - v.panY - y];
    return [b[0] + dx, b[1] + dy, b[2] + dx, b[3] + dy];
  };
  const clear = [...overlayBoxes(), ...marks, ...covered.boxes.map(moved)];
  for (const { num, box, a } of shields.place({ ...v, VW: viewW(), VH: viewH(), clear, routes: laneRoads.edges, lanes: laneRoads.segs }, now, motion() === "still")) {
    const pic = shieldPicture(num, 2 * edge);
    const [x, y] = [Math.round((box[0] + box[2] - pic.width) / 2), Math.round((box[1] + box[3] - pic.height) / 2)];
    ctx.globalAlpha = (0.85 - 0.3 * darkAt(sky, x)) * a * strength;
    ctx.drawImage(pic, x, y);
  }
  ctx.globalAlpha = 1;
}
/** The window's strips by how dark each is, neighbours alike taken together: the night's roads come up strip by strip as the lights do. */
function darkBands(sky: Sky, W: number): { x: number; w: number; a: number }[] {
  const out: { x: number; w: number; a: number }[] = [];
  for (let s = 0; s < LIGHT_STRIPS; s++) {
    const x = Math.round((s * W) / LIGHT_STRIPS);
    const w = Math.round(((s + 1) * W) / LIGHT_STRIPS) - x;
    const a = Math.round(darkAt(sky, x + w / 2) * 32) / 32;
    const last = out[out.length - 1];
    if (last && last.a === a) last.w += w;
    else out.push({ x, w, a });
  }
  return out;
}
/** A truck's headlights after dark: a warm cone from its nose along its heading. */
function headlights(ctx: CanvasRenderingContext2D, X: number, Y: number, dir: number, nose: number, reach: number, a: number): void {
  const [dx, dy] = DIR_VEC[dir]!;
  const fx = X + dx * nose;
  const fy = Y + dy * nose;
  const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, reach);
  g.addColorStop(0, `rgba(255,240,190,${(0.75 * a).toFixed(3)})`);
  g.addColorStop(0.45, `rgba(255,214,140,${(0.3 * a).toFixed(3)})`);
  g.addColorStop(1, "rgba(255,200,120,0)");
  const spread = 0.42;
  const ang = Math.atan2(dy, dx);
  ctx.globalCompositeOperation = "lighter";
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.arc(fx, fy, reach, ang - spread, ang + spread);
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
}

type Box = [number, number, number, number];
const hits = (a: Box, list: Box[]): boolean => list.some((b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]);
/** A label's backing: a dark plate with its corners cut a pixel, so a name reads over any land. */
function plate(ctx: CanvasRenderingContext2D, b: Box, fill: string, p: number): void {
  ctx.fillStyle = fill;
  ctx.fillRect(b[0] + p, b[1], b[2] - b[0] - 2 * p, b[3] - b[1]);
  ctx.fillRect(b[0], b[1] + p, b[2] - b[0], b[3] - b[1] - 2 * p);
}
const PLATE = "rgba(16,14,28,0.74)";

let drawnOnce = false;
/** The laptop's console on the canvas, in device pixels (x, y, w, h): nothing is painted under it. */
let cover: [number, number, number, number] | null = null;
export function drawMap(now: number): void {
  const c = cover && cv ? cv.getContext("2d") : null;
  if (c && cover) {
    c.save();
    c.beginPath();
    c.rect(0, 0, cv!.width, cv!.height);
    c.rect(...cover);
    c.clip("evenodd");
  }
  try {
    paintMap(now);
  } finally {
    spots.clear();
    c?.restore();
  }
}
function paintMap(now: number): void {
  // A world just shown (showGame resets the art) paints at once, not at the next resize: continuing a saved world with the
  // clock paused left the map on "Finding…" until the ticker's first reflow (QA, client batch 5). One build; fitMap is a
  // no-op while the window has no size yet.
  if (!art && cv && S.game) fitMap();
  // A canvas briefly zero-sized (a layout change mid-resize) can't be drawn on or drawn from (QA's console, 2026-11-02).
  if (!cv || !art || !S.game || !cv.width || !cv.height) return;
  // A phone's full sheet covers the map: no frames are drawn under it, once there is one (menu-system.md §5.4).
  if (drawnOnce && S.sheet === "full" && isPhone() && !mapStripShown()) return;
  drawnOnce = true;
  settle(now);
  startFly(now);
  if (fly) stepFly(now);
  else {
    stepView(now);
    followTruck();
  }
  let ctx = cv.getContext("2d")!;
  const w = S.game.w;
  const W = cv.width;
  const H = cv.height;
  const f = fitK();
  // Device pixels per level-0 art pixel: the zoom is already absolute (the fit is its first level).
  const k = zf;
  const u = Math.max(1, Math.round(f * Math.min(zoom(), 4)));
  const visible = (X: number, Y: number) => X > -40 * u && Y > -40 * u && X < W + 40 * u && Y < H + 40 * u;
  // The Motion setting: under Full the decorative clock runs (sprite loops, weather, the route's march, the pulses);
  // under Calm and Still it stands at its first frame. The trucks move with the world either way.
  const live = moving();
  const anim = live ? now : 0;
  const dpr = window.devicePixelRatio || 1;
  const edge = Math.max(1, Math.round(dpr));
  ctx.imageSmoothingEnabled = false;
  // The painted level for this zoom, pixel for pixel at a whole-number scale and smoothed while the
  // zoom is moving or at the fit; the code-drawn base until it has decoded. Around it, where the
  // map does not reach the window's edge, the painting's own deep sea, darkened.
  const season = seasonOf(Math.min(11, Math.floor((Math.floor(clockMin() / 1440) % 365) / 30)) + 1);
  const lvl = mapLevel(season, k);
  /** The small marks on the land (places' dots, truck stops), for the shields to keep clear of. */
  const marks: Box[] = [];
  const roadView: RoadView = { k, rest: levels()[zoomIdx]!, panX, panY, W, H, cell: edge };
  ctx.fillStyle = lvl ? edgeShade(lvl.img) : PAL.seaD;
  ctx.fillRect(0, 0, W, H);
  // The world past the map's edge (Graphics' surround, per season), wherever the map doesn't reach the window's edge;
  // the painting's last 48 px fade into it (tools/map-surround.py), so it's under them too, even at the panning limits.
  const sur = mapSurround(season);
  const fade = 48 * k;
  if (sur && (panX < fade || panY < fade || art.W * k - panX < W + fade || art.H * k - panY < H + fade)) {
    ctx.imageSmoothingEnabled = !Number.isInteger(k);
    ctx.setTransform(k, 0, 0, k, -panX, -panY);
    ctx.drawImage(sur, -(sur.width - MAP_W) / 2, -(sur.height - MAP_H) / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  if (lvl) {
    const s = k / lvl.scale;
    ctx.imageSmoothingEnabled = !Number.isInteger(s);
    ctx.imageSmoothingQuality = "high";
    ctx.setTransform(s, 0, 0, s, -panX, -panY);
    ctx.drawImage(lvl.img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (lvl.season !== season) washSeason(ctx, season, W, H);
    // The long Interstates, straight on the painted land: the towns and cities stand on them, and all that follows is over them.
    if (INTERSTATES) {
      if (interstates) interstates.draw(ctx, season === "winter" ? "snow" : "day", roadView);
      else askInterstates();
    }
    // The towns as generic sprites by region (the bigger ones first as the zoom comes in), then the hub cities as their own,
    // on their own layer so a season can tint them to match the painting beneath.
    const sprites = k >= 4 ? spriteLayer(W, H) : null;
    const base = ctx;
    if (sprites) ctx = sprites.getContext("2d")!;
    if (k >= 4) {
      const ts = k / TOWN_SCALE;
      const minPop = townFloor(k);
      ctx.imageSmoothingEnabled = !Number.isInteger(ts);
      for (const p of mapTowns(w.net)) {
        if (p.pop < minPop) continue;
        const [px, py] = art!.project(p.lon, p.lat);
        const [X, Y] = toScreen(px, py);
        if (X < -80 * ts || Y < -80 * ts || X > W + 80 * ts || Y > H + 80 * ts) continue;
        // The hub's own sprite stands for its metro: no town sprites under it.
        if (underCity(art!.hubXY, px, py)) continue;
        const rx = Math.round(px);
        const ry = Math.round(py);
        const nearWater = [-4, 0, 4].some((dx) => [-4, 0, 4].some((dy) => art!.kindAt(rx + dx, ry + dy) === 0 || art!.kindAt(rx + dx, ry + dy) === 3));
        const img = townSprite(townKindAt(p.lon, p.lat, nearWater));
        if (!img) continue;
        const tw = img.width * ts;
        const th = img.height * ts;
        ctx.drawImage(img, Math.round(X - tw / 2), Math.round(Y - th * 0.6), Math.round(tw), Math.round(th));
      }
      ctx.imageSmoothingEnabled = false;
    }
    // Level 1 already paints each city with its landmarks; the sprites take over from 4×, where its pixels would double.
    if (sprites && k >= CITY_SCALE) {
      const cs = k / CITY_SCALE;
      ctx.imageSmoothingEnabled = !Number.isInteger(cs);
      w.net.hubs.forEach((h, i) => {
        const sp = citySprite(h.id);
        if (!sp) return;
        const [X, Y] = toScreen(...art!.hubXY[i]!);
        const cw = sp.fw * cs;
        const ch = sp.fh * cs;
        if (X + cw / 2 < 0 || Y + ch / 2 < 0 || X - cw / 2 > W || Y - ch / 2 > H) return;
        const [sx, sy] = spriteFrame(sp, anim, i * 3);
        ctx.drawImage(sp.img, sx, sy, sp.fw, sp.fh, Math.round(X - cw / 2), Math.round(Y - ch * 0.6), Math.round(cw), Math.round(ch));
      });
      ctx.imageSmoothingEnabled = false;
    }
    // freight.districts: the places no picture stands for, each a small dot with room around it, and a big city's sections and
    // districts where they stand, over its picture (mapplaces.ts mapSpots).
    // A part of a city is a larger mark, a ring in the gold of the city's own label around a dark middle, so it shows over the
    // city's picture and reads apart from a lit window and a truck's dot; any other place keeps the small pale dot.
    if (k >= 4) {
      for (const s of mapSpots(w.net, art!.hubXY, art!.project, k, dpr)?.dots ?? []) {
        const [X, Y] = toScreen(s.x, s.y);
        if (!visible(X, Y)) continue;
        const part = w.net.places[s.i]?.city !== undefined;
        const dot = (part ? 8 : 4) * edge;
        const x0 = Math.round(X - dot / 2);
        const y0 = Math.round(Y - dot / 2);
        ctx.fillStyle = PAL.ink0;
        ctx.fillRect(x0 - edge, y0 - edge, dot + 2 * edge, dot + 2 * edge);
        marks.push([x0 - edge, y0 - edge, x0 + dot + edge, y0 + dot + edge]);
        ctx.fillStyle = part ? PAL.gold : PAL.mist;
        ctx.fillRect(x0, y0, dot, dot);
        if (part) {
          ctx.fillStyle = PAL.ink0;
          ctx.fillRect(x0 + 2 * edge, y0 + 2 * edge, dot - 4 * edge, dot - 4 * edge);
        }
      }
    }
    if (sprites) {
      if (season !== "summer") tintSprites(ctx, season, W, H);
      ctx = base;
      ctx.drawImage(sprites, 0, 0);
    }
  } else {
    ctx.setTransform(k, 0, 0, k, -panX, -panY);
    ctx.drawImage(art.base, 0, 0);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = PAL.foam;
  // The code-drawn base's glints and window lights belong to its own skylines; the painting has its own.
  for (let i = 0; i < (lvl ? 0 : art.glints.length); i++) {
    if ((Math.floor(anim / 450) + i * 7) % 11 === 0) {
      const [X, Y] = toScreen(...art.glints[i]!);
      if (visible(X, Y)) ctx.fillRect(X, Y, 2 * u, u);
    }
  }
  // The player's own: the carrier's trucks and sites, whichever company is in view (brokerage-ux.md section 1).
  const mine = S.game.carrier?.id ?? S.game.player?.id ?? -1;
  const humans = new Set(w.companies.filter(isHuman).map((c) => c.id));
  const rt = routeTruck();
  // Truck-stop sites on the interstates (0.18.0): yours from 2×; the rest along your truck's road from 2×, and everywhere
  // only from SITE_K, where they're big enough to matter. An open rest area is a blue-grey cross, a truck stop the fuel
  // pump (yours underlined in lime); the selected site is ringed. Sites not yet for sale aren't drawn.
  if (zoom() >= 2 && w.cfg.businesses.enabled) {
    const onRoute = sitesOnRoute(rt);
    const pump = icon("fuel", u);
    for (const s of w.sites) {
      if (!siteShown(s, k, onRoute)) continue;
      const b = s.businessId ? w.businesses[s.businessId - 1] : undefined;
      const built = b !== undefined && b.ownerId > 0;
      const [X, Y] = toScreen(...art.project(s.lon, s.lat));
      if (!visible(X, Y)) continue;
      marks.push([X - 7 * u, Y - 7 * u, X + 7 * u, Y + 7 * u]);
      if (built) {
        ctx.drawImage(pump, Math.round(X - pump.width / 2), Math.round(Y - pump.height / 2));
        if (b!.ownerId === mine) {
          ctx.fillStyle = PAL.lime;
          ctx.fillRect(Math.round(X - pump.width / 2), Math.round(Y + pump.height / 2), pump.width, u);
        }
      } else {
        ctx.fillStyle = PAL.ink0;
        ctx.fillRect(X - 3 * u, Y - u, 7 * u, 3 * u);
        ctx.fillRect(X - u, Y - 3 * u, 3 * u, 7 * u);
        ctx.fillStyle = PAL.foam;
        ctx.fillRect(X - 2 * u, Y, 5 * u, u);
        ctx.fillRect(X, Y - 2 * u, u, 5 * u);
      }
      if (s.id === S.selSite) {
        const r = 7 * u;
        ctx.fillStyle = PAL.white;
        ctx.fillRect(X - r, Y - r, 2 * r, u);
        ctx.fillRect(X - r, Y + r - u, 2 * r, u);
        ctx.fillRect(X - r, Y - r, u, 2 * r);
        ctx.fillRect(X + r - u, Y - r, u, 2 * r);
      }
    }
  }
  // The weather: a hint over the roads, never a blanket over what moves on them.
  drawWeather(ctx, anim, k, u, live);
  // Day and night: the line between them sweeps the country east to west, rose at dusk and dawn; after dark the land is
  // deep blue and the roads and towns light up. Everything from here on (trucks, roads, names) is drawn over it.
  const sky = skyNow(W);
  drawSky(ctx, sky, W, H);
  drawLights(ctx, sky, W, H, k);
  if (interstates && lvl) {
    const dark = sky.maxDark >= 0.03;
    if (dark) interstates.draw(ctx, "night", roadView, darkBands(sky, W));
    interstates.step(dark ? [season === "winter" ? "snow" : "day", "night"] : [season === "winter" ? "snow" : "day"], roadView);
    const strength = SHIELDS ? shieldFade(k, levels(), motion() === "still") : 0;
    if (strength > 0) drawShields(ctx, sky, roadView, marks, edge, now, strength);
    else shields?.clear();
  }
  ctx.fillStyle = PAL.gold;
  for (let i = 0; i < (lvl || sky.maxDark < 0.3 ? 0 : art.lights.length); i++) {
    if ((i * 13 + Math.floor(anim / 900)) % 17 === 0) continue;
    const [X, Y] = toScreen(...art.lights[i]!);
    if (visible(X, Y)) ctx.fillRect(X, Y, u, u);
  }
  // The market lens (marketlens.ts): over the day and the night, under the trucks, the names and the pin.
  drawLens(ctx, w, (i) => toScreen(...art!.hubXY[i]!), visible, now, zoom());
  if (S.selHub !== null) {
    const [X, Y] = toScreen(...art.hubXY[S.selHub]!);
    const pin = icon("pin", u);
    const bob = live ? (Math.floor(now / 400) % 2) * u : 0;
    ctx.drawImage(pin, X - 6 * u, Math.round(Y - CITY_TOP[art.cityClass[S.selHub]!]! * k - 12 * u - bob));
  }
  // Other carriers: small and moving. Zoomed out a dot whose shape says the trailer (a van a square, a reefer a diamond,
  // a flatbed a low bar: the director's gate, colour alone at 3–4 px) and a lime ring a player; once you have a company,
  // parked ones are left out until 3×, then faint. From 4× each is a painted semi seen from above, half the size of
  // yours. After dark the moving ones carry a headlight.
  const minDot = Math.max(3 * u, Math.round(2 * dpr) + 2 * edge);
  const semis = k >= NEAR;
  const otherM = k / (2 * TRUCK_SCALE);
  const lamps: [number, number, number][] = [];
  /** Other companies' standing trucks and your brokerage's pins, for the next frame's shields to keep clear of. */
  const stood: Box[] = [];
  // Where the page has WebGL they are the 3D trucks (rig3d), facing just the way the road runs and bending at the coupling;
  // otherwise the painted ones, or the markers. They're baked for the size the zoom rests at, and drawn once the lit roads are
  // down, so no line runs over a roof: players over the game's own, and from the top of the screen down, so a nearer truck
  // stands over one behind it.
  const solid = rigFrame();
  const restK = Math.max(4, levels()[zoomIdx]!);
  const otherRest = (restK * RIG_PX.other) / (2 * TRUCK_SCALE * RIG.length);
  const rigs: { t: Truck; X: number; Y: number; pose: Pose; dk: number; alpha: number; owner: Paint; go: boolean; draw: () => void }[] = [];
  const drawRigs = () => {
    rigs.sort((a, b) => (Number(b.owner === "ai") - Number(a.owner === "ai") || a.Y - b.Y || a.t.id - b.t.id));
    for (const r of rigs) {
      ctx.globalAlpha = r.alpha;
      if (!drawRig(ctx, r.X, r.Y, r.pose, { owner: r.owner, trailer: r.t.trailer, loaded: carrying(r.t), scale: (otherRest * k) / restK, rest: otherRest, dark: r.dk, lamps: r.go })) r.draw();
    }
    ctx.globalAlpha = 1;
  };
  const dot = (t: Truck, player: boolean) => {
    const p = truckPoint(t);
    if (!p) return;
    const go = isMoving(t);
    if (!player && !go && k < 3 && S.game!.player) return;
    // A standing 3D truck has a bay of its own in the city's lot.
    const bay = solid && semis && !go ? bayOf(t, otherMetre) : null;
    if (bay) {
      const [hx, hy] = truckXY(t)!;
      p[0] = hx + bay.x;
      p[1] = hy + bay.y;
    }
    const [X, Y] = toScreen(p[0], p[1]);
    if (!visible(X, Y)) return;
    if (semis && !go) stood.push([X - 40 * otherM, Y - 40 * otherM, X + 40 * otherM, Y + 40 * otherM]);
    const pose = bay ? standing(bay) : solid && semis ? poseOf(t, otherMetre) : null;
    const dk = sky.any ? darkAt(sky, X) : 0;
    // Before a company the whole market at full; after it, the AI below your own (Jeff, 2026-11-02), quieter zoomed out.
    const base = player || !S.game!.player ? 1 : go ? (k < 2 ? 0.55 : 0.75) : 0.45;
    const mark = () => {
      ctx.globalAlpha = base * (1 - 0.35 * dk);
      const dir = bay ? headingDir(Math.cos(bay.angle), Math.sin(bay.angle)) : (headings.get(t.id) ?? 0);
      const painted = semis ? truckFrame(dir, 1, player ? "other" : "ai", t.trailer) : null;
      let reach = minDot * 0.8;
      if (painted) {
        const dw = painted.width * otherM;
        const dh = painted.height * otherM;
        ctx.imageSmoothingEnabled = !Number.isInteger(otherM);
        ctx.drawImage(painted, Math.round(X - dw / 2), Math.round(Y - dh / 2), Math.round(dw), Math.round(dh));
        ctx.imageSmoothingEnabled = false;
        reach = dw * 0.4;
      } else {
        // A hollow square for the reefer read as a dark dot (QA, 2026-11-03): it's a filled diamond.
        const outer = player ? minDot + 2 * edge : minDot;
        if (t.trailer === "reefer") {
          const r = Math.round(outer * 0.62);
          ctx.drawImage(reeferDiamond(r, edge, player), Math.round(X) - r, Math.round(Y) - r);
        } else {
          const ow = t.trailer === "flatbed" ? Math.round(outer * 1.6) : outer;
          const oh = t.trailer === "flatbed" ? Math.max(3 * edge, Math.round(outer * 0.6)) : outer;
          const x0 = X - Math.floor(ow / 2);
          const y0 = Y - Math.floor(oh / 2);
          ctx.fillStyle = PAL.ink0;
          ctx.fillRect(x0, y0, ow, oh);
          let e = edge;
          if (player) {
            ctx.fillStyle = PAL.lime;
            ctx.fillRect(x0 + edge, y0 + edge, ow - 2 * edge, oh - 2 * edge);
            e = 2 * edge;
          }
          ctx.fillStyle = EQUIP_DOT[t.trailer];
          ctx.fillRect(x0 + e, y0 + e, ow - 2 * e, oh - 2 * e);
        }
      }
      if (go && dk > 0.2) {
        const [dx, dy] = DIR_VEC[dir]!;
        lamps.push([Math.round(X + dx * reach), Math.round(Y + dy * reach), dk]);
      }
    };
    // The night's own picture is dark already.
    if (pose) rigs.push({ t, X: p[0] * k - panX, Y: p[1] * k - panY, pose, dk, alpha: base, owner: player ? companyPaint(t.companyId) : "ai", go, draw: mark });
    else mark();
  };
  for (const t of w.trucks) if (t.companyId !== mine && !humans.has(t.companyId)) dot(t, false);
  for (const t of w.trucks) if (t.companyId !== mine && humans.has(t.companyId)) dot(t, true);
  ctx.globalAlpha = 1;
  if (lamps.length) {
    ctx.globalCompositeOperation = "lighter";
    const s = Math.max(2, edge * (semis ? 2 : 1));
    for (const [X, Y, a] of lamps) {
      ctx.fillStyle = `rgba(255,224,150,${a.toFixed(2)})`;
      ctx.fillRect(X - s / 2, Y - s / 2, s, s);
    }
    ctx.globalCompositeOperation = "source-over";
  }
  // The board's lanes (S3–S4): the open load's empty leg dotted and its lane solid; a bid in, its lane dashed.
  const stroke = (pts: [number, number][] | null, dash: number[], color: string, alpha = 1, width = 2 * u) => {
    if (!pts) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash(dash.map((d) => d * u));
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [X, Y] = toScreen(p[0], p[1]);
      if (i) ctx.lineTo(X, Y);
      else ctx.moveTo(X, Y);
    });
    ctx.stroke();
    ctx.restore();
  };
  if (S.game.player) {
    const idleTruck = myTrucks().find((t) => t.id === S.selTruck && t.status === "idle") ?? myTrucks().find((t) => t.status === "idle");
    const openL = S.openLoad !== null ? w.loads.get(S.openLoad) : undefined;
    // The brokerage's posting opened from its pin is its lane in amber, with no truck's empty miles to it.
    const brokered = openL && hasTwo(S.game) && kindInView(S.game) === "brokerage";
    if (openL && openL.status === "open") {
      if (idleTruck && !brokered) stroke(routePoints(idleTruck.hub, openL.origin), [1, 3], PAL.white);
      stroke(routePoints(openL.origin, openL.dest), [], brokered ? PAL.amber : PAL.cyan);
    }
    for (const t of myTrucks()) {
      const bid = w.manualBids.get(t.id);
      const bl = bid ? w.loads.get(bid.loadId) : undefined;
      if (bl && bl.id !== openL?.id) stroke(routePoints(bl.origin, bl.dest), [6, 4], PAL.cyan);
      // Client batch W (the director's §2): a load booked ahead, faint, after the current leg: the empty run from this
      // job's receiver, then its lane.
      const nx = t.nextLoadId !== undefined ? w.loads.get(t.nextLoadId) : undefined;
      if (nx) {
        stroke(routePoints(t.targetHub, nx.origin), [1, 3], PAL.white, 0.35);
        stroke(routePoints(nx.origin, nx.dest), [], PAL.cyan, 0.35);
      }
    }
  }
  // The player's brokerage (brokerage-ux.md section 1): a brokered load in motion is an amber dashed lane under its
  // hauler; its open postings are amber pins at their origins (drawn after the trucks).
  const brokerage = hasTwo(S.game) ? S.game.brokerage : null;
  if (brokerage) for (const t of w.trucks) {
    const l = t.loadId !== null ? w.loads.get(t.loadId) : undefined;
    if (l && l.brokerId === brokerage.id) stroke(routePoints(l.origin, l.dest), [6, 4], PAL.amber);
  }
  // Your trucks: the painted semi at least about 50 CSS pixels across whatever the zoom, so it's the first thing the eye
  // finds; the name labels keep clear of it.
  const placed: Box[] = [...overlayBoxes()];
  const overlays = placed.length;
  const mineM = mineScale(k);
  const restM = mineScale(levels()[zoomIdx]!);
  const mineRest = (restM * RIG_PX.mine) / RIG.length;
  const mySpots: { t: Truck; X: number; Y: number; dir: number; pose: Pose | null; at: [number, number] }[] = [];
  // Those standing in one city are drawn side by side, each within its disc; the disc, the tag and the tap stay at its point.
  const parked = new Map<number, Truck[]>();
  if (solid) for (const t of myTrucks()) if (!isMoving(t) && t.status !== "listed") parked.set(standsAt(t), [...(parked.get(standsAt(t)) ?? []), t]);
  const myBays = new Map<number, Bay>();
  for (const list of parked.values()) for (const [id, b] of ranked(list, restMetre())) myBays.set(id, b);
  for (const t of myTrucks()) {
    const p = truckPoint(t);
    if (!p) continue;
    const [X, Y] = toScreen(p[0], p[1]);
    if (!visible(X, Y)) continue;
    const bay = myBays.get(t.id);
    const pose = bay ? standing(bay) : solid ? poseOf(t, restMetre()) : null;
    const at = bay ? [bay.x, bay.y] : p;
    mySpots.push({ t, X, Y, dir: headings.get(t.id) ?? 0, pose, at: [at[0]! * k - panX, at[1]! * k - panY] });
    const r = 26 * mineM;
    placed.push([X - r, Y - r, X + r, Y + r + 12 * edge]);
  }
  // The road your truck is on, lit: the part driven faint, the part to go a gold line (its light marching on under Full
  // Motion) to the place it's going, marked and named; on the way to a pickup, the loaded run after it, dashed.
  const L = Math.max(2, Math.round(1.4 * dpr)) + (k >= 8 ? 1 : 0);
  const lw = Math.max(2, Math.round(1.5 * dpr));
  const marker = (P: [number, number], big: boolean) => {
    const [X, Y] = toScreen(P[0], P[1]);
    const r = (big ? 6 : 4) * edge;
    if (live && big) {
      const ph = (now % 1800) / 1800;
      ctx.strokeStyle = `rgba(255,210,110,${(0.8 * (1 - ph)).toFixed(3)})`;
      ctx.lineWidth = edge;
      ctx.beginPath();
      ctx.arc(X, Y, r * (1 + 1.8 * ph), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = PAL.ink0;
    ctx.beginPath();
    ctx.arc(X, Y, r + edge, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAL.gold;
    ctx.beginPath();
    ctx.arc(X, Y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PAL.ink0;
    ctx.beginPath();
    ctx.arc(X, Y, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
    return [X, Y, r] as const;
  };
  // A destination's name on its plate: above the mark, else below, right or left of it, wherever nothing is yet.
  const footY = viewH();
  const VW = viewW();
  const tag = (name: string, X: number, Y: number, r: number, color: string) => {
    // A destination off the window is named at the edge nearest it, with an arrow its way.
    const off = X < 0 || X > VW || Y < 0 || Y > footY;
    const text = off ? (X < VW / 2 ? `← ${name}` : `${name} →`) : name;
    const tw = textWidth(text) * L;
    const gap = r + 4 * edge;
    if (off) {
      const x = Math.round(Math.max(4 * L, Math.min(VW - tw - 4 * L, X - tw / 2)));
      const y = Math.round(Math.max(4 * L, Math.min(footY - 30 * L, Y)));
      const box: Box = [x - 3 * L, y - 2 * L, x + tw + 3 * L, y + 9 * L];
      plate(ctx, box, PLATE, edge);
      drawText(ctx, text, x, y, L, color);
      placed.push(box);
      return;
    }
    // Near the mark first, then further out (a truck about to arrive stands on it).
    const spots: [number, number][] = [];
    for (const g of [gap, gap + 24 * edge, gap + 48 * edge]) {
      spots.push([X - tw / 2, Y - g - 7 * L], [X - tw / 2, Y + g], [X + g + 3 * L, Y - 3.5 * L], [X - g - 3 * L - tw, Y - 3.5 * L]);
    }
    const boxes = spots.map(([sx, sy]): Box => {
      const x = Math.round(Math.max(4 * L, Math.min(VW - tw - 4 * L, sx)));
      const y = Math.round(sy);
      return [x - 3 * L, y - 2 * L, x + tw + 3 * L, y + 9 * L];
    });
    const box = boxes.find((b) => !hits(b, placed)) ?? boxes[0]!;
    plate(ctx, box, PLATE, edge);
    drawText(ctx, text, box[0] + 3 * L, box[1] + 2 * L, L, color);
    placed.push(box);
  };
  const tags: (() => void)[] = [];
  if (rt) {
    const split = routeSplit(rt);
    if (split) {
      const dest = placeXY(rt.targetPlace);
      const ahead = dest ? [...split.ahead, dest] : split.ahead;
      const ld = rt.loadId !== null ? w.loads.get(rt.loadId) : undefined;
      if (rt.status === "toPickup" && ld) {
        const o = placeXY(ld.originPlace);
        const d = placeXY(ld.destPlace);
        const lane = routePoints(ld.origin, ld.dest);
        if (lane && o && d) {
          stroke([o, ...lane, d], [2, 3], PAL.gold, 0.6, lw);
          const [X, Y, r] = marker(d, false);
          tags.push(() => tag(`DELIVER · ${cityName(w.net, ld.destPlace).toUpperCase()}`, X, Y, r, PAL.gold));
        }
      }
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const line = (pts: [number, number][], width: number, color: string) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        pts.forEach((p, i) => {
          const [X, Y] = toScreen(p[0], p[1]);
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        });
        ctx.stroke();
      };
      line(split.done, lw, "rgba(150,205,235,0.55)");
      line(ahead, lw * 4, "rgba(255,196,90,0.28)");
      line(ahead, Math.round(lw * 1.5), PAL.gold);
      if (live) {
        ctx.setLineDash([lw * 1.5, lw * 7]);
        ctx.lineDashOffset = -(now / 25) % (lw * 8.5);
        line(ahead, lw, "rgba(255,250,225,0.95)");
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
      if (dest) {
        const [X, Y, r] = marker(dest, true);
        const verb = rt.status === "toPickup" ? "PICK UP · " : rt.status === "loaded" ? "DELIVER · " : "→ ";
        tags.unshift(() => tag(verb + cityName(w.net, rt.targetPlace).toUpperCase(), X, Y, r, PAL.gold));
      }
    }
  }
  // Your other trucks on the road (a handful at most): the road to go, faint.
  const others = myTrucks().filter((t) => t !== rt && isMoving(t));
  if (others.length <= 6) for (const t of others) stroke(routeSplit(t)?.ahead ?? null, [], PAL.gold, 0.4, lw);
  drawRigs();
  if (brokerage) {
    for (const l of w.loads.values()) {
      if (l.status !== "open" || l.brokerId !== brokerage.id) continue;
      const [X, Y] = toScreen(...pinXY(l));
      if (!visible(X, Y)) continue;
      // A pin: an amber head on an ink stem, standing on the origin, so it reads apart from the trucks' dots.
      const x = Math.round(X), y = Math.round(Y);
      stood.push([x - 5 * u, y - 15 * u, x + 5 * u, y]);
      ctx.fillStyle = PAL.ink0;
      ctx.fillRect(x - u, y - 6 * u, 2 * u, 6 * u);
      ctx.fillRect(x - 5 * u, y - 15 * u, 10 * u, 10 * u);
      ctx.fillStyle = PAL.amber;
      ctx.fillRect(x - 4 * u, y - 14 * u, 8 * u, 8 * u);
      ctx.fillStyle = PAL.white;
      ctx.fillRect(x - 2 * u, y - 12 * u, 2 * u, 2 * u);
    }
  }
  for (const t of tags) t();
  drawHubLabels(ctx, k, u, visible, placed, L, edge);
  if (INTERSTATES && SHIELDS) covered = { boxes: [...placed.slice(overlays), ...stood], k, panX, panY };
  // Your trucks over everything: a soft cyan halo (a slow ping under Full Motion), headlights after dark, the rig, and
  // "YOU" under it.
  const YL = Math.max(1, Math.round(f * 2));
  truckBoxes = [];
  const youTags: Box[] = [];
  for (const { t, X, Y, dir, pose, at } of mySpots) {
    const painted = truckFrame(dir, 1, "mine", t.trailer);
    const dw = painted ? painted.width * mineM : 34 * mineM;
    const dh = painted ? painted.height * mineM : 34 * mineM;
    // A dark disc with a cyan rim under the rig reads on snow, sand and the night alike; a soft glow around it.
    const R = Math.round(dw * 0.4);
    const halo = ctx.createRadialGradient(X, Y, R * 0.8, X, Y, R * 1.7);
    halo.addColorStop(0, "rgba(110,225,255,0.35)");
    halo.addColorStop(1, "rgba(110,225,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(X - R * 1.7, Y - R * 1.7, R * 3.4, R * 3.4);
    ctx.fillStyle = "rgba(10,20,42,0.55)";
    ctx.beginPath();
    ctx.arc(X, Y, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAL.cyan;
    ctx.lineWidth = Math.max(2, 1.5 * edge);
    ctx.stroke();
    if (live && t === rt) {
      const ph = (now % 2400) / 2400;
      ctx.strokeStyle = `rgba(120,230,255,${(0.75 * (1 - ph)).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(X, Y, R * (1 + 0.9 * ph), 0, Math.PI * 2);
      ctx.stroke();
    }
    const dk = sky.any ? darkAt(sky, X) : 0;
    const drawn = pose !== null && drawRig(ctx, at[0], at[1], pose, { owner: "mine", trailer: t.trailer, loaded: carrying(t), scale: (mineRest * mineM) / restM, rest: mineRest, dark: dk, lamps: isMoving(t) });
    if (!drawn && dk > 0.05 && isMoving(t)) headlights(ctx, X, Y, dir, dw * 0.36, dw * 0.9, dk);
    if (drawn) {
      // The 3D truck, with its own shadow and lamps.
    } else if (painted) {
      ctx.imageSmoothingEnabled = !Number.isInteger(mineM);
      ctx.shadowColor = "rgba(0,0,0,0.7)";
      ctx.shadowBlur = 3 * edge;
      ctx.drawImage(painted, Math.round(X - dw / 2), Math.round(Y - dh / 2), Math.round(dw), Math.round(dh));
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.imageSmoothingEnabled = false;
    } else {
      const sprite = truckMarkers("mine", t.trailer, Math.max(u, Math.round(2 * mineM)))[dir]!;
      ctx.drawImage(sprite, X - Math.floor(sprite.width / 2), Y - Math.floor(sprite.height / 2));
    }
    if (t.id === S.selTruck && myTrucks().length > 1) {
      ctx.fillStyle = PAL.white;
      const r0 = Math.round(dw * 0.46);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        const cx = X + sx * r0;
        const cy = Y + sy * r0;
        ctx.fillRect(sx < 0 ? cx : cx - 3 * u + u, cy, 3 * u, u);
        ctx.fillRect(cx, sy < 0 ? cy : cy - 3 * u + u, u, 3 * u);
      }
    }
    if (t.status === "repair" || t.breakdownMin > 0) ctx.drawImage(icon("wrench", u), X - 6 * u, Math.round(Y - dh * 0.4 - 12 * u));
    const yw = Math.round((textWidth("YOU") * YL) / 2) + 2 * edge;
    const tag: Box = [X - yw, Y + R + 2 * edge, X + yw, Y + R + 2 * edge + 9 * YL];
    // Two of your trucks in one place share a tag: one printed over the other reads as neither.
    if (!youTags.some((b) => tag[0] < b[2] && b[0] < tag[2] && tag[1] < b[3] && b[1] < tag[3])) {
      drawText(ctx, "YOU", X - Math.round((textWidth("YOU") * YL) / 2), Math.round(Y + R + 2 * edge), YL, PAL.cyan, PAL.ink0);
      youTags.push(tag);
    }
    // The rig, its disc and its YOU tag take a tap first (selectOnMap).
    truckBoxes.push({ t, box: [X - Math.max(R, yw), Y - R, X + Math.max(R, yw), Y + R + 2 * edge + 9 * YL] });
  }
}
/** Your trucks as last drawn, each with the box (canvas pixels) its rig and YOU tag cover. */
let truckBoxes: { t: Truck; box: Box }[] = [];
/** The cities' name plates as last drawn: a tap on one opens the city as a tap on its mark does. */
let plateBoxes: { i: number; box: Box }[] = [];
const inBox = (b: Box, x: number, y: number): boolean => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];


let spriteCanvas: HTMLCanvasElement | null = null;
/** The transparent layer the sprites draw on, cleared, the size of the map canvas. */
function spriteLayer(W: number, H: number): HTMLCanvasElement {
  spriteCanvas ??= document.createElement("canvas");
  if (spriteCanvas.width !== W || spriteCanvas.height !== H) {
    spriteCanvas.width = W;
    spriteCanvas.height = H;
  }
  spriteCanvas.getContext("2d")!.clearRect(0, 0, W, H);
  return spriteCanvas;
}
/** Tints the sprites (only where they are drawn) toward the season: cold and pale in winter, warm in autumn, fresh in spring. */
function tintSprites(ctx: CanvasRenderingContext2D, season: Season, W: number, H: number): void {
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = season === "winter" ? "rgba(214,228,255,0.28)" : season === "autumn" ? "rgba(255,170,90,0.22)" : "rgba(190,240,160,0.16)";
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over";
}

/** A seasonal wash over the summer painting while a season's own fine level is missing: snow screening the north, autumn warmth, spring green. */
function washSeason(ctx: CanvasRenderingContext2D, season: Season, W: number, H: number): void {
  if (season === "winter") {
    const yTop = toScreen(0, art!.project(-96, 49)[1])[1];
    const yMid = toScreen(0, art!.project(-96, 35)[1])[1];
    const g = ctx.createLinearGradient(0, yTop, 0, yMid);
    g.addColorStop(0, "rgba(222,234,255,0.34)");
    g.addColorStop(1, "rgba(222,234,255,0)");
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = g;
  } else if (season === "autumn") {
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "rgba(255,196,130,0.22)";
  } else {
    ctx.globalCompositeOperation = "overlay";
    ctx.fillStyle = "rgba(170,230,140,0.16)";
  }
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "source-over";
}

/**
 * The sky over the map: the weather sampled on a grid of the visible map and drawn as moving
 * rain streaks, drifting snow, fog banks, cloud shade and lightning, all deterministic from the
 * world seed and the in-game day so every player sees the same storm.
 */
function drawWeather(ctx: CanvasRenderingContext2D, now: number, k: number, u: number, live: boolean): void {
  if (!cv || !art || !S.game) return;
  const w = S.game.w;
  const minute = clockMin();
  const day = Math.floor(minute / 1440);
  const hour = (minute / 60) % 24;
  const seed = w.seed;
  const W = cv.width;
  const H = cv.height;
  const cell = Math.max(48, Math.round(64 * Math.min(k, 2)));
  const [wx0, wy0] = toWorld(0, 0);
  const [wx1, wy1] = toWorld(W, H);
  const cx0 = Math.floor((wx0 * k) / cell) * cell;
  const cy0 = Math.floor((wy0 * k) / cell) * cell;
  const lights: [number, number, Weather][] = [];
  // The painted effects (assets/vfx): the code's strokes stand in until they decode. Rain and snow
  // tile at the painting's own scale (a quarter of the zoom, never under half nor over twice), the
  // clouds drift over every cloudy cell at their own sizes and paces.
  const rainFx = vfxSprite("rain");
  const snowFx = vfxSprite("snow");
  const fogFx = vfxSprite("fog");
  const cloudFx = vfxSprite("cloud");
  const fxScale = Math.max(0.5, Math.min(2, k / 4));
  // Only over the map itself: nothing falls on the band around it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-panX, -panY, art.W * k, art.H * k);
  ctx.clip();
  for (let gy = Math.max(cy0, 0); gy < Math.min(wy1, art.H) * k; gy += cell) {
    for (let gx = Math.max(cx0, 0); gx < Math.min(wx1, art.W) * k; gx += cell) {
      const [lon, lat] = art.unproject((gx + cell / 2) / k, (gy + cell / 2) / k);
      const wx = weatherAt(lon, lat, day, hour, seed);
      if (wx.kind === "clear" || wx.kind === "heat") continue;
      const X = gx - panX;
      const Y = gy - panY;
      const cs = Math.floor(gx / cell) * 73 + Math.floor(gy / cell) * 151;
      // A painted cloud over a quarter of the cloudy cells, never wider than its cell and faint, so the
      // weather reads as weather without hiding the roads and the trucks (Jeff, 2026-11-02).
      if (cloudFx && wx.kind !== "fog" && hash(cs, 9, 73) < 0.25) {
        const cw = cell * (0.5 + hash(cs, 10, 74) * 0.5);
        const chh = (cw * cloudFx.fh) / cloudFx.fw;
        const drift = ((now / (160 + hash(cs, 11, 75) * 160) + cs * 3) % (cell * 3)) - cell * 1.2;
        const cx = X + drift + (hash(cs, 14, 78) - 0.5) * cell;
        const cy = Y + (hash(cs, 12, 76) - 0.5) * cell * 0.8;
        const flip = hash(cs, 15, 79) < 0.5;
        ctx.globalAlpha = 0.25 * (0.7 + 0.3 * hash(cs, 16, 80)) * (0.8 + 0.2 * wx.intensity);
        ctx.imageSmoothingEnabled = true;
        ctx.save();
        ctx.translate(Math.round(cx + cw / 2), Math.round(cy + chh / 2));
        if (flip) ctx.scale(-1, 1);
        ctx.drawImage(cloudFx.img, 0, 0, cloudFx.fw, cloudFx.fh, Math.round(-cw / 2), Math.round(-chh / 2), Math.round(cw), Math.round(chh));
        ctx.restore();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = 1;
      }
      // Fog banks: faint soft-edged patches no wider than their cell (the storm shade is gone: it blanketed the map).
      const blob = (r: number, g: number, b: number, alpha: number, speed: number) => {
        const rad = cell * (0.4 + hash(cs, 7, 71) * 0.1);
        const drift = ((now / speed + cs * 3) % (cell * 2)) - cell;
        const cx = X + cell / 2 + drift;
        const cy = Y + cell / 2 + (hash(cs, 8, 72) - 0.5) * cell * 0.6;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
        grad.addColorStop(0, `rgba(${r},${g},${b},${alpha.toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${r},${g},${b},${(alpha * 0.55).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
        ctx.globalAlpha = 1;
        ctx.fillStyle = grad;
        ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      };
      if (wx.kind === "rain" || wx.kind === "storm") {
        if (rainFx) drawRain(ctx, rainFx, now, X, Y, cell, cell, fxScale, (wx.kind === "storm" ? 0.45 : 0.3) * (0.6 + 0.4 * wx.intensity));
        else {
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = PAL.blueL;
          const n = 3 + Math.round(wx.intensity * 6);
          for (let i = 0; i < n; i++) {
            const ox = hash(cs, i, 51) * cell;
            const fall = ((now / 4 + hash(cs, i, 52) * cell * 3) % (cell * 1.2)) - cell * 0.1;
            ctx.fillRect(Math.round(X + ox - fall * 0.25), Math.round(Y + fall), u, 4 * u);
          }
        }
        if (live && wx.kind === "storm" && (Math.floor(now / 90) + cs) % 97 === 0) lights.push([X, Y, wx]);
      } else if (wx.kind === "snow") {
        if (snowFx) drawSnow(ctx, snowFx, now, X, Y, cell, cell, fxScale, 0.35 + 0.25 * wx.intensity);
        else {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = PAL.white;
          const n = 3 + Math.round(wx.intensity * 6);
          for (let i = 0; i < n; i++) {
            const ox = hash(cs, i, 53) * cell;
            const fall = (now / 22 + hash(cs, i, 54) * cell * 3) % cell;
            const sway = Math.sin((now / 700) + i) * 3 * u;
            ctx.fillRect(Math.round(X + ox + sway), Math.round(Y + fall), u, u);
          }
        }
      } else if (wx.kind === "fog") {
        blob(182, 196, 220, 0.06 + 0.08 * wx.intensity, 220);
        if (fogFx) {
          const [sx, sy] = spriteFrame(fogFx, now, cs);
          const fw = cell;
          const fh = (fw * fogFx.fh) / fogFx.fw;
          const drift = ((now / (200 + hash(cs, 13, 77) * 100) + cs * 5) % (cell * 2)) - cell;
          ctx.globalAlpha = 0.15 + 0.15 * wx.intensity;
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(fogFx.img, sx, sy, fogFx.fw, fogFx.fh, Math.round(X + drift * 0.5), Math.round(Y + cell * 0.2), Math.round(fw), Math.round(fh));
          ctx.imageSmoothingEnabled = false;
          ctx.globalAlpha = 1;
        }
      }
    }
  }
  // Lightning: a flash over the cell and a bolt for one frame, the painted one when it is there.
  ctx.restore();
  const boltFx = vfxSprite("bolt");
  for (const [X, Y] of lights) {
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = PAL.white;
    ctx.fillRect(X, Y, cell, cell);
    ctx.globalAlpha = 1;
    if (boltFx) {
      const bh = cell * 1.4;
      const bw = (bh * boltFx.fw) / boltFx.fh;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(boltFx.img, 0, 0, boltFx.fw, boltFx.fh, Math.round(X + cell / 2 - bw / 2), Math.round(Y - cell * 0.4), Math.round(bw), Math.round(bh));
      ctx.imageSmoothingEnabled = false;
      continue;
    }
    let bx = X + cell / 2;
    for (let by = Y; by < Y + cell; by += 4 * u) {
      bx += (hash(Math.round(bx), Math.round(by), 55) - 0.5) * 6 * u;
      ctx.fillRect(Math.round(bx), Math.round(by), u, 4 * u);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * The cities' names, each on a dark plate, the count of open loads to pick up there on a gold badge after it, and a key
 * at the window's foot saying what the badge is. Zoomed out it's the map, not text (Jeff, 2026-11-02): none at the fit,
 * the ten biggest cities from 2×, two dozen from 3×, all from 4×; the biggest first, and a name that would touch one
 * already placed, your truck or its destination waits for the next zoom in, so no two ever overlap.
 */
function drawHubLabels(ctx: CanvasRenderingContext2D, k: number, u: number, visible: (X: number, Y: number) => boolean, placed: Box[], L: number, p: number): void {
  const w = S.game!.w;
  const dprL = window.devicePixelRatio || 1;
  const budget = k >= LABEL_K ? Infinity : k >= 3 ? 24 : k >= 2 ? 10 : 0;
  plateBoxes = [];
  if (budget === 0) {
    // The one exception, before a company: the three ringed starters, small under the ring, since one must be picked.
    if (!S.game!.player) starterRings(ctx, u, visible, Math.max(1, Math.round(dprL)));
    return;
  }
  const open = new Map<number, number>();
  for (const l of w.loads.values()) if (l.status === "open") open.set(l.origin, (open.get(l.origin) ?? 0) + 1);
  const order = w.net.hubs.map((_, i) => i).sort((a, b) => (a === S.selHub ? -1 : b === S.selHub ? 1 : w.net.hubs[b]!.weight - w.net.hubs[a]!.weight));
  const badgeW = (count: string) => (textWidth(count) + 2) * L;
  const W = viewW();
  const footY = viewH() - 6 * p;
  // Where each city's name would go, the biggest first; only cities on screen are named (a name pushed in from the edge
  // would point at nothing).
  type Lab = { i: number; text: string; count: string; x: number; y: number; tw: number; box: Box };
  const labs: Lab[] = [];
  for (const i of order) {
    const h = w.net.hubs[i]!;
    const [X, Y] = toScreen(...art!.hubXY[i]!);
    if (X < 0 || X > W || Y < 0 || Y > footY) continue;
    const text = h.name.toUpperCase();
    const n = open.get(i) ?? 0;
    const count = n > 0 ? String(n) : "";
    const tw = textWidth(text) * L;
    const full = tw + (count ? 2 * L + badgeW(count) : 0);
    const x = Math.max(4 * L, Math.min(W - full - 4 * L, X - Math.round(full / 2)));
    const top = k >= CITY_SCALE && citySprite(h.id) ? ((128 * k) / CITY_SCALE) * 1.2 : CITY_TOP[art!.cityClass[i]!]! * k;
    const y = Math.max(2 * L, Math.round(Y - top - 7 * L - 2 * u));
    labs.push({ i, text, count, x, y, tw, box: [x - 3 * L, y - 2 * L, x + full + 3 * L, y + 9 * L] });
  }
  const pick = (taken: Box[]): Lab[] => {
    const out: Lab[] = [];
    const boxes = [...taken];
    for (const l of labs) {
      if (out.length >= budget) break;
      if (hits(l.box, boxes)) continue;
      boxes.push(l.box);
      out.push(l);
    }
    return out;
  };
  // The key, by example: the first named city with a badge, its count and name, at the window's foot; the names are then
  // placed again around it.
  let shown = pick(placed);
  let key: { box: Box; count: string; name: string } | null = null;
  const ex = shown.find((l) => l.count);
  if (ex) {
    const name = `OPEN LOADS AT ${w.net.hubs[ex.i]!.name.toUpperCase()}`;
    const kw = badgeW(ex.count) + 3 * L + textWidth(name) * L;
    if (kw + 12 * L < W) {
      const x = 6 * p + 3 * L;
      const y = footY - 9 * L;
      key = { box: [x - 3 * L, y - 2 * L, x + kw + 3 * L, y + 9 * L], count: ex.count, name };
      shown = pick([...placed, key.box]);
    }
  }
  for (const l of shown) {
    placed.push(l.box);
    plateBoxes.push({ i: l.i, box: l.box });
    plate(ctx, l.box, PLATE, p);
    drawText(ctx, l.text, l.x, l.y, L, l.i === S.selHub ? PAL.gold : PAL.white);
    if (l.count) badge(ctx, l.count, l.x + l.tw + 2 * L, l.y, L, p);
  }
  if (key && shown.length > 0) {
    placed.push(key.box);
    plate(ctx, key.box, PLATE, p);
    const x = key.box[0] + 3 * L;
    const y = key.box[1] + 2 * L;
    badge(ctx, key.count, x, y, L, p);
    drawText(ctx, key.name, x + badgeW(key.count) + 3 * L, y, L, PAL.white);
  }
  if (!S.game!.player) starterRings(ctx, u, visible, 0);
}
/** The map's own buttons over the canvas (zoom, Follow), in canvas pixels, read at most twice a second: names keep
 * clear of them. */
let overlayCache: { at: number; boxes: Box[] } = { at: -1e9, boxes: [] };
function overlayBoxes(): Box[] {
  const now = performance.now();
  if (now - overlayCache.at < 500 || !cv || !wrap) return overlayCache.boxes;
  const c = cv.getBoundingClientRect();
  const sx = c.width ? cv.width / c.width : 1;
  const sy = c.height ? cv.height / c.height : 1;
  const boxes: Box[] = [];
  for (const el of wrap.querySelectorAll(".mapzoom, .mapfollow, .lenskey")) {
    const r = el.getBoundingClientRect();
    if (r.width && r.height) boxes.push([(r.left - c.left - 4) * sx, (r.top - c.top - 4) * sy, (r.right - c.left + 4) * sx, (r.bottom - c.top + 4) * sy]);
  }
  overlayCache = { at: now, boxes };
  return boxes;
}
/** A count on a gold badge, its text's top-left at (x, y). */
function badge(ctx: CanvasRenderingContext2D, count: string, x: number, y: number, L: number, p: number): void {
  plate(ctx, [x, y - L, x + (textWidth(count) + 2) * L, y + 8 * L], PAL.gold, p);
  drawText(ctx, count, x + L, y, L, PAL.ink0);
}
/** All the city names show from this many device pixels per level-0 art pixel (the 4× level). */
const LABEL_K = 4;

/** Before a company (S1): the three starter hubs carry a cyan ring, so the first look finds a home; `L` > 0 names them under it. */
function starterRings(ctx: CanvasRenderingContext2D, u: number, visible: (X: number, Y: number) => boolean, L: number): void {
  const w = S.game!.w;
  const dprR = window.devicePixelRatio || 1;
  const r = Math.max(12 * u, Math.round(14 * dprR));
  ctx.strokeStyle = PAL.cyan;
  ctx.lineWidth = Math.max(2 * u, Math.round(2 * dprR));
  const placed: [number, number, number, number][] = [];
  // The same three the hub list names (ChooseHub ringedHubs): from the first look, not only once the list has shown.
  S.entry.rings ??= rankStarters(w).slice(0, 3);
  for (const i of S.entry.rings) {
    const [X, Y] = toScreen(...art!.hubXY[i]!);
    if (!visible(X, Y)) continue;
    ctx.beginPath();
    ctx.arc(X, Y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (!L) continue;
    // Under the ring, or above it when that would run into a name already placed (Los Angeles and Phoenix).
    const text = w.net.hubs[i]!.name.toUpperCase();
    const tw = textWidth(text) * L;
    const x = X - Math.round(tw / 2);
    const hit = (y: number) => placed.some((b) => b[0] < x + tw && x < b[2] && b[1] < y + 8 * L && y < b[3]);
    const below = Y + r + 2 * u;
    const y = hit(below) ? Y - r - 2 * u - 8 * L : below;
    placed.push([x - L, y - L, x + tw + L, y + 8 * L]);
    drawText(ctx, text, x, y, L, i === S.selHub ? PAL.gold : PAL.cyan, PAL.ink0);
  }
}

// --- Pointer -------------------------------------------------------------------------

function canvasPoint(ev: { clientX: number; clientY: number }): [number, number] {
  const r = cv!.getBoundingClientRect();
  return [((ev.clientX - r.left) / r.width) * cv!.width, ((ev.clientY - r.top) / r.height) * cv!.height];
}
// A hub is hit within 14 screen pixels, or anywhere on its city sprite (32 art pixels wide) when zoomed in.
// A hub is hit within about 22 screen pixels at any zoom (QA, 2026-11-02: at the whole map a near miss fell through to
// the double-click zoom), and anywhere on its city sprite when zoomed in.
function nearestHub(x: number, y: number, max = Math.max(14 / zoom(), 12, (22 * (window.devicePixelRatio || 1)) / kScale())): number | null {
  let best: number | null = null;
  let bd = max;
  art!.hubXY.forEach(([hx, hy], i) => {
    const d = Math.hypot(hx - x, hy - y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}
/** The dot of a place under the pointer, if any (mapplaces.ts nearestDot); none without freight.districts. */
function dotAt(x: number, y: number): number | null {
  const dpr = window.devicePixelRatio || 1;
  const at = mapSpots(S.game!.w.net, art!.hubXY, art!.project, zf, dpr);
  return at && nearestDot(at, art!.hubXY, x, y, zf, dpr);
}
/** The truck-stop site under the pointer, if any: only one the map draws (siteShown). */
function nearestSite(x: number, y: number): number | null {
  const w = S.game!.w;
  if (zoom() < 2 || !w.cfg.businesses.enabled) return null;
  const onRoute = sitesOnRoute(routeTruck());
  let best: number | null = null;
  let bd = Math.max(8 / zoom(), 3);
  for (const s of w.sites) {
    if (!siteShown(s, zf, onRoute)) continue;
    const [px, py] = art!.project(s.lon, s.lat);
    const d = Math.hypot(px - x, py - y);
    if (d < bd) {
      bd = d;
      best = s.id;
    }
  }
  return best;
}
/**
 * The brokerage's open posting whose pin is under the pointer, if any. A pin stands above its origin (its head about ten
 * units up), so the tap is measured against where the head is drawn, in canvas pixels.
 */
function pinAt(ev: { clientX: number; clientY: number }): number | null {
  const g = S.game;
  if (!g || !hasTwo(g) || !g.brokerage) return null;
  const [cx, cy] = canvasPoint(ev);
  const u = Math.max(1, Math.round(fitK() * Math.min(zoom(), 4)));
  let best: number | null = null;
  let bd = 9 * u;
  for (const l of g.w.loads.values()) {
    if (l.status !== "open" || l.brokerId !== g.brokerage.id) continue;
    const [X, Y] = toScreen(...pinXY(l));
    const d = Math.hypot(X - cx, Y - 10 * u - cy);
    if (d < bd) {
      bd = d;
      best = l.id;
    }
  }
  return best;
}

/** Selects your truck under the pointer, else a brokerage pin, else a truck-stop site, else the nearest hub. */
function selectOnMap(ev: { clientX: number; clientY: number }): void {
  const cp = canvasPoint(ev);
  const [x, y] = toWorld(...cp);
  let best: Truck | null = null;
  // Your truck is drawn at least about 34 CSS pixels across: anywhere on it selects it.
  let bd = Math.max(9 / zoom(), (17 * (window.devicePixelRatio || 1)) / zf);
  for (const t of myTrucks()) {
    const p = truckPoint(t);
    if (!p) continue;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  // Then the rig or its YOU tag as drawn; then a city's name plate, drawn over the pins and the sites.
  best ??= truckBoxes.find((b) => inBox(b.box, cp[0], cp[1]))?.t ?? null;
  const plate = best ? null : (plateBoxes.find((b) => inBox(b.box, cp[0], cp[1]))?.i ?? null);
  const pin = best || plate !== null ? null : pinAt(ev);
  const site = best || pin !== null || plate !== null ? null : nearestSite(x, y);
  if (best) {
    // A truck is the carrier's: with the brokerage in view, the tap switches back first (brokerage-ux.md section 1).
    if (S.game && kindInView(S.game) === "brokerage") switchCompany("carrier");
    S.selTruck = best.id;
    setTab(best.status === "idle" ? "loads" : "fleet");
  } else if (pin !== null) {
    // A pin is the brokerage's posting: switch to it and open that load in its Book.
    switchCompany("brokerage");
    S.openLoad = pin;
    setTab("book");
  } else if (site !== null) {
    S.selSite = site;
    setTab("business");
  } else {
    // A hub or a town opens the board, which is the carrier's: with the brokerage in view, switch back first.
    const toCarrier = () => S.game && kindInView(S.game) === "brokerage" && switchCompany("carrier");
    const h = plate ?? nearestHub(x, y);
    // freight.districts: a dot drawn over a city's picture is the place it marks, before the city.
    const dot = plate === null ? dotAt(x, y) : null;
    S.selHub = h;
    if (h !== null && dot === null) {
      toCarrier();
      setTab("loads");
      S.cityView = h;
      S.townView = null;
    } else if (zf >= 4) {
      // The towns are drawn from 4×: a tap on one opens the market it trades on, as that town.
      const pl = S.game!.w.net.places;
      const minPop = townFloor(zf);
      let bt: number | null = dot;
      let bd = Math.max(10 / zoom(), 7);
      // freight.districts: the nearest of the places drawn, a town's picture or a dot.
      const at = mapSpots(S.game!.w.net, art!.hubXY, art!.project, zf, window.devicePixelRatio || 1);
      if (at) bt ??= nearestSpot(at, x, y, bd);
      else for (let i = 0; i < pl.length; i++) {
        const p = pl[i]!;
        if (p.pop < minPop) continue;
        const [px, py] = art!.project(p.lon, p.lat);
        const d = Math.hypot(px - x, py - y);
        if (d < bd) {
          bd = d;
          bt = i;
        }
      }
      if (bt !== null) {
        toCarrier();
        S.townView = bt;
        S.cityView = pl[bt]!.market;
        S.selHub = pl[bt]!.market;
        setTab("loads");
      }
    }
  }
  // On a phone a tap on the map drops the sheet to its strip, so the map is what you see (specs/first-ten-minutes.md);
  // before there is a company a hub tap opens that hub's card in the sheet instead, never the city pane; one of the three
  // ringed cities lands there and asks for the company's name, the sheet at half so the city stays in view.
  // A pin opens its load, so the sheet rises to show it.
  if (S.game?.player) S.sheet = pin !== null ? "half" : "strip";
  else if (S.selHub !== null) {
    S.cityView = null;
    S.townView = null;
    const ringed = S.entry.rings?.includes(S.selHub) ?? false;
    if (ringed) flyTo(S.selHub);
    S.entry = { ...S.entry, stage: ringed ? "name" : "card", hub: S.selHub };
    S.sheet = ringed ? "half" : "full";
  }
  bumpData();
}
function showHubTip(ev: { clientX: number; clientY: number }): void {
  if (!tip || !wrap || !art) return;
  const [x, y] = toWorld(...canvasPoint(ev));
  const siteId = nearestSite(x, y);
  if (siteId !== null) {
    const w = S.game!.w;
    const s = w.sites[siteId - 1]!;
    const b = s.businessId ? w.businesses[s.businessId - 1] : undefined;
    const road = w.net.roads.edges[s.edge]?.label ?? "Interstate";
    tip.textContent = `${road} · rest area, ${s.spaces} spaces (${s.parked} taken)${b && b.ownerId > 0 ? ` · truck stop, parking ${Math.round(b.parkingFd)} FD per night` : s.open ? " · for sale" : ""}${s.theftRisk > 1.05 ? ` · ${SECURITY.tip(SECURITY.band(s.theftRisk))}` : ""}`;
    tip.hidden = false;
    const r = wrap.getBoundingClientRect();
    tip.style.left = `${Math.min(r.width - 260, Math.max(4, ev.clientX - r.left + 12))}px`;
    tip.style.top = `${Math.max(4, ev.clientY - r.top - 34)}px`;
    return;
  }
  // freight.districts: a dot's name, as its page heads it.
  const dot = dotAt(x, y);
  if (dot !== null) {
    tip.textContent = placeLabel(S.game!.w.net, dot);
    tip.hidden = false;
    const r = wrap.getBoundingClientRect();
    tip.style.left = `${Math.min(r.width - 260, Math.max(4, ev.clientX - r.left + 12))}px`;
    tip.style.top = `${Math.max(4, ev.clientY - r.top - 34)}px`;
    return;
  }
  const h = nearestHub(x, y);
  if (h === null) {
    tip.hidden = true;
    return;
  }
  const hub = S.game!.w.net.hubs[h]!;
  const season = (["reefer", "van", "flatbed"] as Equipment[]).map((eq) => `${TRAILER_NAME[eq].toLowerCase()} ${signedPct(seasonSwing(h, eq))}`).join(", ");
  const eq: Equipment = myTrucks().find((t) => t.id === S.selTruck)?.trailer ?? "van";
  const minute = clockMin();
  const sky = weatherLabel(weatherAt(hub.lon, hub.lat, Math.floor(minute / 1440), (minute / 60) % 24, S.game!.w.seed));
  const lens = lensOn() ? viewMarkets(S.game!.w, marketEq())[h] : undefined;
  const heat = lens ? `${TRAILER_NAME[marketEq()].toLowerCase()} market ${BAND_WORD[lens.band].toLowerCase()}${lens.trend > 0 ? " ▲" : lens.trend < 0 ? " ▼" : ""} · ` : "";
  tip.textContent = `${hub.name} (${hub.id}) · ${heat}${sky} · ${openLoadsAt(h).length} open loads · ${TRAILER_NAME[eq].toLowerCase()} reload ${reloadLabel(h, eq)} · season: ${season}`;
  tip.hidden = false;
  const r = wrap.getBoundingClientRect();
  tip.style.left = `${Math.min(r.width - 260, Math.max(4, ev.clientX - r.left + 12))}px`;
  tip.style.top = `${Math.max(4, ev.clientY - r.top - 34)}px`;
}

/** Attaches the map to its canvas; returns a detach function. */
export function mountMap(canvas: HTMLCanvasElement, wrapEl: HTMLElement, tipEl: HTMLElement): () => void {
  cv = canvas;
  wrap = wrapEl;
  tip = tipEl;
  mountedAt = performance.now();
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; panX: number; panY: number; moved: boolean; lx: number; ly: number; lt: number; vx: number; vy: number } | null = null;
  let pinch: { dist: number; z0: number } | null = null;
  const spread = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1;
  };
  const down = (ev: PointerEvent) => {
    if (!S.game) return;
    canvas.setPointerCapture(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    vel = [0, 0];
    // A touch takes the map back from the arrival's flight.
    landed = null;
    if (fly) {
      zoomIdx = nearestLevel(zf);
      fly = null;
    }
    if (pointers.size === 1) {
      drag = { x: ev.clientX, y: ev.clientY, panX, panY, moved: false, lx: ev.clientX, ly: ev.clientY, lt: performance.now(), vx: 0, vy: 0 };
      dragging = true;
    }
    if (pointers.size === 2) {
      pinch = { dist: spread(), z0: zt };
      gestureFrom = zt;
      drag = null;
    }
  };
  const move = (ev: PointerEvent) => {
    if (!S.game) return;
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const [cx, cy] = canvasPoint({ clientX: (a!.x + b!.x) / 2, clientY: (a!.y + b!.y) / 2 });
      zoomTo(pinch.z0 * (spread() / pinch.dist), cx, cy);
      return;
    }
    if (drag) {
      const r = canvas.getBoundingClientRect();
      const dx = ev.clientX - drag.x;
      const dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) > 4) {
        drag.moved = true;
        // A pan takes the map from following the truck; "Follow" gives it back (S6).
        if (S.following) {
          S.following = false;
          bumpData();
        }
      }
      if (drag.moved && canPan()) {
        const sx = canvas.width / r.width;
        const sy = canvas.height / r.height;
        panX = drag.panX - dx * sx;
        panY = drag.panY - dy * sy;
        clampPan();
        // The drag's speed, smoothed over the last few moves, carries the map on after release.
        const t = performance.now();
        const dtm = Math.max(1, t - drag.lt);
        drag.vx = drag.vx * 0.5 - ((ev.clientX - drag.lx) * sx) / dtm / 2;
        drag.vy = drag.vy * 0.5 - ((ev.clientY - drag.ly) * sy) / dtm / 2;
        drag.lx = ev.clientX;
        drag.ly = ev.clientY;
        drag.lt = t;
        canvas.style.cursor = "grabbing";
        tipEl.hidden = true;
      }
      return;
    }
    if (ev.pointerType === "mouse") showHubTip(ev);
  };
  const release = (ev: PointerEvent) => {
    const tap = drag && !drag.moved && ev.type === "pointerup";
    pointers.delete(ev.pointerId);
    if (pointers.size < 2 && pinch) {
      pinch = null;
      snapZoom();
    }
    if (pointers.size === 0) {
      if (drag?.moved && canPan() && performance.now() - drag.lt < 80 && Math.hypot(drag.vx, drag.vy) > 0.05) vel = [drag.vx, drag.vy];
      drag = null;
      dragging = false;
    }
    if (tap) selectOnMap(ev);
    canvas.style.cursor = canPan() ? "grab" : "crosshair";
  };
  const leave = () => (tipEl.hidden = true);
  // The wheel zooms freely (a trackpad glides, a mouse notch is a bigger step) and settles on a level once it stops.
  const wheel = (ev: WheelEvent) => {
    if (!S.game) return;
    ev.preventDefault();
    const dy = Math.max(-160, Math.min(160, ev.deltaY * (ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1)));
    freeZoom(zt * Math.exp(-dy * 0.0035), ...canvasPoint(ev));
    clearTimeout(snapTimer);
    snapTimer = window.setTimeout(() => {
      snapTimer = 0;
      snapZoom();
    }, 150);
  };
  const dbl = (ev: MouseEvent) => S.game && setZoom(zoomIdx + 1, ...canvasPoint(ev));
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("mouseleave", leave);
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.addEventListener("dblclick", dbl);
  const ro = new ResizeObserver(() => S.game && fitMap());
  ro.observe(wrapEl);
  fitMap();
  return () => {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", release);
    canvas.removeEventListener("pointercancel", release);
    canvas.removeEventListener("mouseleave", leave);
    canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("dblclick", dbl);
    ro.disconnect();
    cv = null;
    wrap = null;
    tip = null;
  };
}

void selectTruck;
void setTab;

/**
 * Where a hub or a truck stands on the screen as the map last drew it: CSS pixels from the canvas's top-left corner, and
 * whether that point is on the canvas. Null before the map has its art, or for a truck the map doesn't draw.
 */
export function screenAt(at: { hub: number } | { truck: number }): { x: number; y: number; on: boolean } | null {
  if (!cv || !art || !S.game || !cv.width || !cv.height) return null;
  const t = "truck" in at ? S.game.w.trucks[at.truck - 1] : undefined;
  const p = "hub" in at ? (art.hubXY[at.hub] ?? null) : t ? truckPoint(t) : null;
  if (!p) return null;
  const [X, Y] = toScreen(p[0], p[1]);
  const r = cv.getBoundingClientRect();
  const x = (X * r.width) / cv.width;
  const y = (Y * r.height) / cv.height;
  return { x, y, on: x >= 0 && y >= 0 && x <= r.width && y <= r.height };
}

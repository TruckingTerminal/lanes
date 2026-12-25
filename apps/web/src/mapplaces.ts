import { greatCircleMiles, type Place } from "@lanes/data";
import { freightOf } from "./network.js";
import { hasSections, type PlaceNet } from "./placewords.js";

/**
 * The places the map draws and a tap finds. A network of towns alone draws each by its people, as it always has. With
 * freight.districts on, a network also has the sections and districts of big cities, the suburbs beside bigger towns and
 * small freight towns, thousands of them around the big cities, so the map draws a town's picture for the town with what
 * stands beside it (mapTowns), and a small dot for a place no picture stands for where there is room for one (mapSpots),
 * the places with the most freight first; at the closest zooms the parts of a big city are dots where they stand, over the
 * city's own picture too. All of it is worked out from the network and the zoom alone, once for each.
 */

/** What the map reads of a network. */
export type MapNet = PlaceNet & { economy: Parameters<typeof freightOf>[0] };

/** From this zoom (device pixels an art pixel) towns draw as pictures. */
export const TOWNS_FROM = 4;
/** From this zoom a city's sections and districts are dots where they stand, whatever their people. */
export const PARTS_FROM = 6;
/** The fewest people of a place drawn at a zoom: the bigger ones first as it comes in. */
export const townFloor = (k: number): number => (k >= 8 ? 10_000 : k >= 6 ? 30_000 : 80_000);
/** Whether a point stands in a city's box, art pixels either side of it: the city's own picture stands for its metro there, so no town's is drawn. */
export const underCity = (hubXY: readonly (readonly [number, number])[], x: number, y: number): boolean => hubXY.some(([hx, hy]) => Math.abs(hx - x) < 34 && Math.abs(hy - y) < 30);

/** A place this near a bigger town counts with it, as the towns' own data folds a suburb in (data tools/build-places.mjs FOLD_MI). */
const BESIDE_MI = 5;
/** Half the width of a city's picture, in art pixels: only its own sections and districts are drawn over it. */
const CITY_HALF = 16;
/** The least room between two dots, and between a dot and a town, in CSS pixels: a finger or a pointer can tell them apart. */
const DOT_ROOM = 24;
/** A part of a city stands this clear of the middle of a picture, a city's or a town's, in CSS pixels: the districts of a big city are 5 to 15 miles from it. */
const PART_ROOM = 10;
/** A tap this near a dot, in CSS pixels, is the dot's (nearestDot): half the room between two. */
const DOT_TAP = DOT_ROOM / 2;
/** The most dots around any one, in a window of a laptop's size, in CSS pixels, centred on it: the ones with less freight give way. */
const WINDOW = [1280, 800] as const;
const WINDOW_DOTS = 50;

type XY = readonly [number, number];
export interface MapTown {
  lat: number;
  lon: number;
  /** Its people; with sections and suburbs in the network, theirs with its own. */
  pop: number;
}
interface Town extends MapTown {
  i: number;
}
/** A place on the map, by its index and its point in art pixels. */
export interface Spot {
  i: number;
  x: number;
  y: number;
}

const folded = new WeakMap<object, Town[]>();
/** A network with sections: the towns that stand for the places beside them, their people counted with their own. */
function townsOf(net: PlaceNet): Town[] {
  let out = folded.get(net.places);
  if (out) return out;
  const pop = net.places.map((p) => p.pop);
  const top = (i: number): number => {
    const c = net.places[i]!.city;
    return c === undefined ? i : top(c);
  };
  net.places.forEach((p, i) => {
    if (p.city !== undefined) pop[top(i)]! += p.pop;
  });
  out = [];
  // A fifth of a degree of latitude is 14 miles and of longitude, here, 9 or more: a town within BESIDE_MI is in the next cell at most.
  const cells = new Map<string, Town[]>();
  const cell = (p: Place, a = 0, b = 0): string => `${Math.floor(p.lat * 5) + a},${Math.floor(p.lon * 5) + b}`;
  const order = net.places.map((_, i) => i).filter((i) => net.places[i]!.city === undefined);
  order.sort((a, b) => pop[b]! - pop[a]! || a - b);
  for (const i of order) {
    const p = net.places[i]!;
    let near: Town | null = null;
    let nearMi = BESIDE_MI;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const t of cells.get(cell(p, a, b)) ?? []) {
          const mi = greatCircleMiles(t, p);
          if (mi < nearMi) {
            nearMi = mi;
            near = t;
          }
        }
    if (near) near.pop += pop[i]!;
    else {
      const t: Town = { i, lat: p.lat, lon: p.lon, pop: pop[i]! };
      out.push(t);
      const k = cell(p);
      cells.set(k, [...(cells.get(k) ?? []), t]);
    }
  }
  folded.set(net.places, out);
  return out;
}

/** The towns the map draws, as pictures and on the base map and its night lights: the network's places; with sections in it, the towns that stand for them. */
export const mapTowns = (net: PlaceNet): readonly MapTown[] => (hasSections(net) ? townsOf(net) : net.places);

/** Kept for the art's own projection (its cities' points), of the network it was painted from. */
const spots = new WeakMap<object, { places: object; m: Map<string, { towns: Spot[]; dots: Spot[] }> }>();
/**
 * What a network with sections draws at a zoom of `k` device pixels an art pixel, `dpr` of them a CSS pixel: `towns`, the
 * ones with a picture, and `dots`, the most freight first (network.ts freightOf), each a place that has no picture of its
 * own, with DOT_ROOM to the next: one with the zoom's people, clear of the cities' pictures, or from PARTS_FROM any section
 * or district of a city, over the pictures too, PART_ROOM or more from their middles. No window of a laptop's size holds many
 * more than WINDOW_DOTS. Null for a network without sections, which draws no dots.
 */
export function mapSpots(net: MapNet, hubXY: readonly XY[], project: (lon: number, lat: number) => XY, k: number, dpr: number): { towns: Spot[]; dots: Spot[] } | null {
  if (!hasSections(net)) return null;
  if (k < TOWNS_FROM) return { towns: [], dots: [] };
  const floor = townFloor(k);
  let kept = spots.get(hubXY);
  if (kept?.places !== net.places) spots.set(hubXY, (kept = { places: net.places, m: new Map() }));
  const m = kept!.m;
  // One set between two of the zoom's steps, so nothing comes and goes while it moves.
  const step = k >= 8 ? 8 : k >= 6 ? 6 : TOWNS_FROM;
  const key = `${step}|${dpr}`;
  let out = m.get(key);
  if (out) return out;
  const spot = (i: number): Spot => {
    const [x, y] = project(net.places[i]!.lon, net.places[i]!.lat);
    return { i, x, y };
  };
  const towns = townsOf(net).filter((t) => t.pop >= floor).map((t) => spot(t.i)).filter((s) => !underCity(hubXY, s.x, s.y));
  const room = (DOT_ROOM * dpr) / step;
  const cells = new Map<string, Spot[]>();
  const put = (s: Spot): void => {
    const c = `${Math.floor(s.x / room)},${Math.floor(s.y / room)}`;
    cells.set(c, [...(cells.get(c) ?? []), s]);
  };
  const partRoom = (PART_ROOM * dpr) / step;
  /** Whether a dot has its room: from another dot, and from a town's middle, where a part of a city needs less. */
  const clear = (s: Spot, part: boolean): boolean => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const o of cells.get(`${Math.floor(s.x / room) + a},${Math.floor(s.y / room) + b}`) ?? []) if (Math.hypot(o.x - s.x, o.y - s.y) < (part && drawn.has(o.i) ? partRoom : room)) return false;
    return true;
  };
  const [halfW, halfH] = WINDOW.map((x) => (x * dpr) / step / 2) as [number, number];
  const full = (s: Spot): boolean => dots.filter((o) => Math.abs(o.x - s.x) < halfW && Math.abs(o.y - s.y) < halfH).length >= WINDOW_DOTS;
  const part = (i: number): boolean => step >= PARTS_FROM && net.places[i]!.city !== undefined;
  towns.forEach(put);
  const drawn = new Set(towns.map((s) => s.i));
  const dots: Spot[] = [];
  const freight = freightOf(net.economy);
  const rest = net.places.map((_, i) => i).filter((i) => (part(i) || net.places[i]!.pop >= floor) && !drawn.has(i));
  rest.sort((a, b) => freight[b]! - freight[a]! || a - b);
  for (const i of rest) {
    const s = spot(i);
    const off = part(i) ? partRoom : CITY_HALF;
    if (hubXY.some(([hx, hy]) => Math.hypot(hx - s.x, hy - s.y) < off) || !clear(s, part(i)) || full(s)) continue;
    put(s);
    dots.push(s);
  }
  m.set(key, (out = { towns, dots }));
  return out;
}

/** The nearest drawn place to a point, within `max` art pixels: the place a tap opens. */
export function nearestSpot(at: { towns: Spot[]; dots: Spot[] }, x: number, y: number, max: number): number | null {
  let best: number | null = null;
  let bd = max;
  for (const s of [...at.towns, ...at.dots]) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bd) {
      bd = d;
      best = s.i;
    }
  }
  return best;
}

/** The dot under a point, within DOT_TAP of it at a zoom of `k` and `dpr`, unless a city's or a town's middle is nearer: tried before the city, whose picture may stand under it. */
export function nearestDot(at: { towns: Spot[]; dots: Spot[] }, hubXY: readonly XY[], x: number, y: number, k: number, dpr: number): number | null {
  if (k < PARTS_FROM) return null;
  const i = nearestSpot({ towns: [], dots: at.dots }, x, y, (DOT_TAP * dpr) / k);
  if (i === null) return null;
  const dot = at.dots.find((s) => s.i === i)!;
  const d = Math.hypot(dot.x - x, dot.y - y);
  return hubXY.some(([hx, hy]) => Math.hypot(hx - x, hy - y) < d) || at.towns.some((t) => Math.hypot(t.x - x, t.y - y) < d) ? null : i;
}

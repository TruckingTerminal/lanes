import { hubs as HUBS, type RoadNetwork } from "@lanes/data";
import { CITY_SCALE } from "./mapart.js";

/**
 * The long Interstates over the painted land, drawn quietly: a thin line a little lighter than the ground by day, a dim warm
 * one by night, under everything else on the map. The painting has the country's roads in it, but dark on dark, the Interstates
 * no different from the highways and lost in the woods, so no corridor could be followed by eye. This file picks the roads out of
 * the world's own road network, paints them a tile at a time into canvases that are kept, and finds the places for the shields.
 */

/** The whole layer, shields and all. Off, the map draws what it drew without it. */
export const INTERSTATES: boolean = true;
/** The shields with the roads' numbers, shown past the middle of the zoom's range (shieldFade). */
export const SHIELDS: boolean = true;

// --- Which roads ------------------------------------------------------------------------

/** An Interstate with fewer miles than this under its number in the data stays off the map: a stub, not a corridor. */
export const MIN_MILES = 100;
/** A gap in a road is closed when the way round it, by the roads there are, costs no more than this many miles (weighed as in `closeGaps`). */
const GAP_MAX = 60;
/** Where the way round is this many times the gap or more, and the gap itself is short, the line goes straight across. */
const DETOUR = 2.5;
const STRAIGHT_MAX = 10;
/** A piece of a road that nothing joins to the rest of it is left out below this many miles. */
const SCRAP = 10;
/** A city further than this from every road picked gets the highway that runs through it. */
const REACH = 20;

/** The number of a one- or two-digit Interstate from its label ("I-40", "I-35E"), else 0: loops, spurs (three digits) and business routes have none. */
export function corridorOf(label: string): number {
  const m = /^I-(\d{1,2})[EW]?$/.exec(label);
  return m ? Number(m[1]) : 0;
}

/** A piece of a road picked: the number it is drawn for, and its points, [longitude, latitude]. */
export interface RoadLine {
  num: number;
  /** "own": the number's own road. "gap": what closes a gap in it. "city": the highway to a city no Interstate comes near. */
  why: "own" | "gap" | "city";
  /** Its edge in the network, or -1 for a line straight across a gap. */
  edge: number;
  miles: number;
  pts: [number, number][];
}

const flatMi = (lat0: number, lon0: number, lat1: number, lon1: number): number => Math.hypot((lat1 - lat0) * 69, (lon1 - lon0) * 69 * Math.cos((lat0 * Math.PI) / 180));

/**
 * The roads the map draws, by rule: every Interstate of one or two digits with MIN_MILES or more under its number, whole. The data
 * gives a stretch two roads share to one of them, and breaks a road where a highway crosses it, so each number's loose ends are
 * then joined to the rest of it by the shortest way over the roads there are.
 */
export function pickRoads(roads: RoadNetwork, cities: readonly { lat: number; lon: number }[] = HUBS): RoadLine[] {
  const { edges } = roads;
  const byNum = new Map<number, number[]>();
  const at = new Map<number, number[]>();
  const put = <K>(m: Map<K, number[]>, k: K, v: number) => {
    const l = m.get(k);
    if (l) l.push(v);
    else m.set(k, [v]);
  };
  edges.forEach((e, i) => {
    put(at, e.a, i);
    put(at, e.b, i);
    const n = e.cls === 0 ? corridorOf(e.label) : 0;
    if (n) put(byNum, n, i);
  });
  for (const [n, list] of byNum) if (list.reduce((s, i) => s + edges[i]!.miles, 0) < MIN_MILES) byNum.delete(n);
  const out: RoadLine[] = [];
  const taken = new Set<number>();
  const take = (i: number, num: number, why: RoadLine["why"]) => {
    if (taken.has(i)) return;
    taken.add(i);
    const e = edges[i]!;
    const pts: [number, number][] = [];
    for (let k = e.g0; k < e.g0 + e.gn; k++) pts.push([roads.lon[k]!, roads.lat[k]!]);
    out.push({ num, why, edge: i, miles: e.miles, pts });
  };
  const nums = [...byNum.keys()].sort((a, b) => a - b);
  const queue: number[][] = Array.from({ length: GAP_MAX * 20 }, () => []);
  for (const n of nums) for (const i of byNum.get(n)!) take(i, n, "own");
  const scraps = new Set(nums.flatMap((n) => closeGaps(n, byNum.get(n)!)));
  for (let i = out.length - 1; i >= 0; i--) if (scraps.has(out[i]!.edge)) out.splice(i, 1);

  // A city no Interstate comes near: the longest of the roads that run by it, both ways as far as the first Interstate.
  const dy = REACH / 69;
  for (const c of cities) {
    if (out.some((l) => l.pts.some(([lon, lat]) => Math.abs(lat - c.lat) < dy && flatMi(c.lat, c.lon, lat, lon) < REACH))) continue;
    const miles = new Map<string, number>();
    const near = roads.nearestPoints(c.lat, c.lon, 5).filter((s) => !taken.has(s.edge));
    for (const s of near) miles.set(edges[s.edge]!.label, 0);
    for (const e of edges) if (miles.has(e.label)) miles.set(e.label, miles.get(e.label)! + e.miles);
    near.sort((p, q) => miles.get(edges[q.edge]!.label)! - miles.get(edges[p.edge]!.label)! || p.mi - q.mi);
    if (!near[0]) continue;
    const { label } = edges[near[0].edge]!;
    const met = new Set(out.flatMap((l) => (l.edge < 0 ? [] : [edges[l.edge]!.a, edges[l.edge]!.b])));
    const go = [near[0].edge];
    const seen = new Set(go);
    while (go.length) {
      const i = go.pop()!;
      take(i, 0, "city");
      for (const v of [edges[i]!.a, edges[i]!.b]) {
        if (met.has(v)) continue;
        for (const j of at.get(v)!) if (edges[j]!.label === label && !seen.has(j)) (seen.add(j), go.push(j));
      }
    }
  }
  return out;

  /** Joins a road's parts, and returns the edges of those too small to stand alone. */
  function closeGaps(num: number, own: readonly number[]): number[] {
    const mine = new Set(own);
    const root = new Map<number, number>();
    const find = (v: number): number => {
      let r = v;
      while (root.get(r) !== r) r = root.get(r)!;
      root.set(v, r);
      return r;
    };
    const ways = new Map<number, number>();
    for (const i of own) {
      for (const v of [edges[i]!.a, edges[i]!.b]) {
        ways.set(v, (ways.get(v) ?? 0) + 1);
        if (!root.has(v)) root.set(v, v);
      }
      root.set(find(edges[i]!.a), find(edges[i]!.b));
    }
    let parts = [...root.keys()].filter((v) => find(v) === v).length;
    for (const [end, k] of ways) {
      if (parts === 1) break;
      if (k !== 1) continue;
      // The nearest other part of the road: a road already on the map at half its miles, a highway at half as much again. The
      // data's miles are in tenths, so a cost is a whole number of twentieths, and the queue is a list for each.
      const cost = new Map([[end, 0]]);
      const by = new Map<number, number>();
      queue[0]!.push(end);
      let top = 0;
      let hit = -1;
      search: for (let c = 0; c <= top; c++) {
        const list = queue[c]!;
        for (let n = 0; n < list.length; n++) {
          const v = list[n]!;
          if (cost.get(v) !== c) continue;
          if (root.has(v) && find(v) !== find(end)) {
            hit = v;
            break search;
          }
          for (const i of at.get(v)!) {
            if (mine.has(i)) continue;
            const e = edges[i]!;
            const to = e.a === v ? e.b : e.a;
            const d = c + Math.round(e.miles * (taken.has(i) ? 10 : e.cls === 0 ? 20 : 30));
            if (d >= queue.length || d >= (cost.get(to) ?? Infinity)) continue;
            cost.set(to, d);
            by.set(to, i);
            queue[d]!.push(to);
            if (d > top) top = d;
          }
        }
      }
      for (let c = 0; c <= top; c++) if (queue[c]!.length) queue[c]!.length = 0;
      if (hit < 0) {
        // No way round: straight to the nearest other loose end, if it's close by.
        let near = STRAIGHT_MAX;
        for (const [v, n] of ways) {
          if (n !== 1 || find(v) === find(end)) continue;
          const d = flatMi(roads.nodeLat[end]!, roads.nodeLon[end]!, roads.nodeLat[v]!, roads.nodeLon[v]!);
          if (d < near) [near, hit] = [d, v];
        }
        if (hit < 0) continue;
        out.push({ num, why: "gap", edge: -1, miles: near, pts: [[roads.nodeLon[end]!, roads.nodeLat[end]!], [roads.nodeLon[hit]!, roads.nodeLat[hit]!]] });
        root.set(find(end), find(hit));
        parts--;
        continue;
      }
      const path: number[] = [];
      let round = 0;
      for (let v = hit; v !== end; ) {
        const i = by.get(v)!;
        path.push(i);
        round += edges[i]!.miles;
        v = edges[i]!.a === v ? edges[i]!.b : edges[i]!.a;
      }
      const [la0, lo0, la1, lo1] = [roads.nodeLat[end]!, roads.nodeLon[end]!, roads.nodeLat[hit]!, roads.nodeLon[hit]!];
      const across = flatMi(la0, lo0, la1, lo1);
      if (across <= STRAIGHT_MAX && round > 1 && round >= DETOUR * across) out.push({ num, why: "gap", edge: -1, miles: across, pts: [[lo0, la0], [lo1, la1]] });
      else for (const i of path) take(i, num, "gap");
      root.set(find(end), find(hit));
      parts--;
    }
    const size = new Map<number, number>();
    for (const i of own) size.set(find(edges[i]!.a), (size.get(find(edges[i]!.a)) ?? 0) + edges[i]!.miles);
    return own.filter((i) => size.get(find(edges[i]!.a))! < SCRAP);
  }
}

// --- The kept layer ---------------------------------------------------------------------

/** What a tile is painted for: the ground by day, the ground under snow, and the dark. */
export type When = "day" | "snow" | "night";
type Ink = readonly [r: number, g: number, b: number, a: number];
/** The line, and the thin shade along both its sides that parts it from a light field or the snow. */
const INK: Record<When, { line: Ink; shade: Ink | null }> = {
  day: { line: [241, 220, 171, 150], shade: [16, 23, 42, 60] },
  snow: { line: [251, 247, 234, 150], shade: [16, 23, 42, 80] },
  night: { line: [244, 168, 60, 64], shade: null },
};
/** Below this many CSS pixels to a map pixel the whole country is in view and the roads crowd: the lines are fainter there. */
const FAR = 0.6;
const FAR_LINE = 0.6;
const FAR_SHADE = 0.25;
/** In the middle of a city, where the roads meet and the painting has its towers, the lines keep this much of themselves, within this many map pixels of its point by its size. */
const CITY_LINE = 0.35;
const CITY_R = [5, 6, 8, 10];
/** From the zoom where each city stands as its own picture (mapart.ts CITY_SCALE), the night's lines, which are drawn over it, stop at its edge. */
const PICTURE_R = 13;
/** Tiles are this many cells square; a cell is one CSS pixel's worth of the canvas's pixels, the pixel the lines are made of. */
export const TILE = 512;
/** Tiles kept at the least; more where a window holds more. */
const KEEP = 64;
/** The line's width in cells at `z` CSS pixels to a map pixel. */
export const lineCells = (z: number): number => (z >= 3 ? 2 : 1);

/** What the frame shows: `k` canvas pixels to a map pixel now, `rest` where the zoom is heading, the pan, the window, and canvas pixels to a cell. */
export interface RoadView {
  k: number;
  rest: number;
  panX: number;
  panY: number;
  W: number;
  H: number;
  cell: number;
}

interface Tile {
  /** Null where no road runs. */
  cv: HTMLCanvasElement | null;
  used: number;
}
/** A canvas that is let go keeps its memory until the browser collects it, and a phone's browser counts that against the page, so it is emptied first. */
const empty = (t: Tile | undefined): void => {
  if (t?.cv) t.cv.width = t.cv.height = 0;
};

/**
 * The roads painted once for each zoom the map rests at and each time of day, in tiles that are kept. A frame only copies tiles;
 * it paints at most one, after it has drawn, and never waits for one: while the zoom moves it stretches the tiles of the zoom it left.
 */
export class RoadLayer {
  /** Segments, four numbers each: x0, y0, x1, y1 in map pixels. */
  readonly segs: Float32Array;
  readonly tiles = new Map<string, Tile>();
  /** Tiles painted so far, for the tests and the timings. */
  painted = 0;
  private clock = 0;
  private readonly last = new Map<When, { rest: number; cell: number }>();

  constructor(
    readonly lines: readonly RoadLine[],
    readonly project: (lon: number, lat: number) => [number, number],
    /** The cities, in map pixels, and each one's size class (map.ts cityClassOf). */
    readonly cities: readonly (readonly [number, number])[] = [],
    readonly sizes: readonly number[] = [],
  ) {
    const segs: number[] = [];
    for (const l of lines) {
      const pts = l.pts.map(([lon, lat]) => project(lon, lat));
      for (let i = 0; i + 1 < pts.length; i++) segs.push(pts[i]![0], pts[i]![1], pts[i + 1]![0], pts[i + 1]![1]);
    }
    this.segs = Float32Array.from(segs);
  }

  private key = (when: When, rest: number, cell: number, tx: number, ty: number): string => `${when}|${rest}|${cell}|${tx}|${ty}`;

  /** The tiles the window looks at, of the ones painted for `rest`, with `more` rows and columns around them. */
  private inView(v: RoadView, rest: number, more = 0): [number, number][] {
    const s = (TILE * v.cell * v.k) / rest;
    const out: [number, number][] = [];
    for (let ty = Math.floor(v.panY / s) - more; ty * s < v.panY + v.H + more * s; ty++) for (let tx = Math.floor(v.panX / s) - more; tx * s < v.panX + v.W + more * s; tx++) if (tx >= 0 && ty >= 0) out.push([tx, ty]);
    return out;
  }

  /** Copies the roads onto the canvas. `alphas`: bands of the window from left to right, each with how strongly it takes the tiles. */
  draw(ctx: CanvasRenderingContext2D, when: When, v: RoadView, alphas: readonly { x: number; w: number; a: number }[] = [{ x: 0, w: v.W, a: 1 }]): void {
    this.clock++;
    let { rest, cell } = v;
    const before = this.last.get(when);
    // On the way to a zoom whose tiles aren't all there yet, the ones of the zoom left behind, stretched.
    const whole = this.inView(v, rest).every(([tx, ty]) => this.tiles.has(this.key(when, rest, cell, tx, ty)));
    if (whole) this.last.set(when, { rest, cell });
    else if (before && before.rest !== rest && before.cell === cell) ({ rest } = before);
    const s = (TILE * cell * v.k) / rest;
    const view = this.inView({ ...v, cell }, rest);
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = v.k !== rest;
    for (const band of alphas) {
      if (band.a <= 0) continue;
      const part = band.x > 0 || band.w < v.W;
      if (part) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(band.x, 0, band.w, v.H);
        ctx.clip();
      }
      ctx.globalAlpha = band.a;
      for (const [tx, ty] of view) {
        const t = this.tiles.get(this.key(when, rest, cell, tx, ty));
        if (!t) continue;
        t.used = this.clock;
        const x = Math.round(tx * s - v.panX);
        const y = Math.round(ty * s - v.panY);
        if (t.cv && x < band.x + band.w && x + s > band.x) ctx.drawImage(t.cv, x, y, Math.round((tx + 1) * s - v.panX) - x, Math.round((ty + 1) * s - v.panY) - y);
      }
      ctx.globalAlpha = 1;
      if (part) ctx.restore();
    }
    ctx.imageSmoothingEnabled = smooth;
  }

  /** Paints one missing tile, if any: one the window looks at first, then one just outside it. Returns whether it painted. */
  step(whens: readonly When[], v: RoadView): boolean {
    for (const more of [0, 1])
      for (const when of whens)
        for (const [tx, ty] of this.inView({ ...v, k: more ? v.rest : v.k }, v.rest, more)) {
          const key = this.key(when, v.rest, v.cell, tx, ty);
          if (this.tiles.has(key)) continue;
          const keep = Math.max(KEEP, 2 * whens.length * this.inView(v, v.rest, 1).length);
          this.tiles.set(key, { cv: this.paint(when, v.rest, v.cell, tx, ty), used: this.clock });
          this.painted++;
          while (this.tiles.size > keep) this.drop();
          return true;
        }
    return false;
  }
  private drop(): void {
    let [old, at] = ["", Infinity];
    for (const [k, t] of this.tiles) if (t.used < at) [old, at] = [k, t.used];
    empty(this.tiles.get(old));
    this.tiles.delete(old);
  }
  /** Lets every tile go, for a layer that won't be drawn again. */
  dispose(): void {
    for (const t of this.tiles.values()) empty(t);
    this.tiles.clear();
    this.last.clear();
  }

  /** One tile's pixels: each segment stepped a cell at a time from its rounded ends, so two tiles agree where they meet. */
  private paint(when: When, rest: number, cell: number, tx: number, ty: number): HTMLCanvasElement | null {
    const z = rest / cell;
    const w = lineCells(z);
    const { line, shade } = INK[when];
    const [ox, oy] = [tx * TILE, ty * TILE];
    const cells: number[] = [];
    const { segs } = this;
    for (let i = 0; i < segs.length; i += 4) {
      let x = Math.round(segs[i]! * z) - ox;
      let y = Math.round(segs[i + 1]! * z) - oy;
      const x1 = Math.round(segs[i + 2]! * z) - ox;
      const y1 = Math.round(segs[i + 3]! * z) - oy;
      if (Math.max(x, x1) < -3 || Math.max(y, y1) < -3 || Math.min(x, x1) > TILE + 3 || Math.min(y, y1) > TILE + 3) continue;
      const [dx, dy] = [Math.abs(x1 - x), -Math.abs(y1 - y)];
      const [sx, sy] = [x < x1 ? 1 : -1, y < y1 ? 1 : -1];
      let err = dx + dy;
      for (;;) {
        if (x >= -3 && y >= -3 && x <= TILE + 3 && y <= TILE + 3) cells.push(x, y);
        if (x === x1 && y === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) (err += dy), (x += sx);
        if (e2 <= dx) (err += dx), (y += sy);
      }
    }
    if (!cells.length) return null;
    const cv = document.createElement("canvas");
    cv.width = cv.height = TILE;
    const g = cv.getContext("2d")!;
    const img = g.createImageData(TILE, TILE);
    const pictures = when === "night" && rest >= CITY_SCALE;
    const inCity = pictures ? 0 : CITY_LINE;
    const towns = this.cities.map(([x, y], i) => [x * z - ox, y * z - oy, ((pictures ? PICTURE_R : (CITY_R[this.sizes[i] ?? 0] ?? 6)) * z) ** 2] as const).filter(([x, y, r2]) => x * x < (2 * TILE) ** 2 + r2 && y * y < (2 * TILE) ** 2 + r2);
    const stamp = (from: number, to: number, [r, gr, b, a]: Ink, far: number) => {
      const full = Math.round(a * (z < FAR ? far : 1));
      for (let i = 0; i < cells.length; i += 2) {
        const [cx, cy] = [cells[i]!, cells[i + 1]!];
        const alpha = towns.some(([x, y, r2]) => (cx - x) ** 2 + (cy - y) ** 2 < r2) ? Math.round(full * inCity) : full;
        for (let y = cy + from; y < cy + to; y++)
          for (let x = cx + from; x < cx + to; x++) {
            if (x < 0 || y < 0 || x >= TILE || y >= TILE) continue;
            const o = (y * TILE + x) * 4;
            img.data[o] = r;
            img.data[o + 1] = gr;
            img.data[o + 2] = b;
            img.data[o + 3] = alpha;
          }
      }
    };
    if (shade) stamp(-1, w + 1, shade, FAR_SHADE);
    stamp(0, w, line, FAR_LINE);
    g.putImageData(img, 0, 0);
    return cv;
  }
}

// --- The shields ------------------------------------------------------------------------

/** The fade at the middle of the zoom's range: shields are at full strength from this many times its middle. */
const BAND = 1.08;
/** The middle of the zoom's range: as many times the first level as the last level is of it, since a wheel or a pinch multiplies. */
export const shieldMid = (levels: readonly number[]): number => Math.sqrt(levels[0]! * levels[levels.length - 1]!);
/**
 * How strongly the shields show at `k`, from 0 to 1: nothing at the middle of the range or wider, and up over a narrow band past
 * it. The band ends at the first level past the middle at the latest, so no level the map rests at shows them half faded.
 * `still` has no band.
 */
export function shieldFade(k: number, levels: readonly number[], still = false): number {
  const mid = shieldMid(levels);
  if (k <= mid) return 0;
  const full = Math.min(mid * BAND, levels.find((l) => l > mid) ?? Infinity);
  return still || k >= full ? 1 : Math.log(k / mid) / Math.log(full / mid);
}
/** Miles between the places on a road where its shield may stand. */
const SPOT_MI = 6;
/** All in CSS pixels: a road shorter than RUN on the screen has no shield; two shields of one road stand at least SAME apart, of two roads APART, and a shield at least OTHER from another road; a road gets its second and further shields only while there are fewer than one to each square ROOM wide. */
const RUN = 100;
export const SAME = 360;
export const APART = 64;
const OTHER = 26;
const ROOM = 240;
/** A shield that stands keeps its place, as the zoom goes out, down to this much of those distances. */
export const HOLD = 0.7;
/** How often a road without a shield looks for a place, and how long one takes to fade in or out, in milliseconds. */
const LOOK_MS = 300;
export const SHIELD_FADE_MS = 200;

/** A place a shield may stand: on a road, clear of the cities. */
export interface ShieldSpot {
  num: number;
  x: number;
  y: number;
  edge: number;
  /** Map pixels to the nearest such place on another road, NEAR at the most. */
  other: number;
  /** Map pixels to the nearest city's point. */
  city: number;
}
const NEAR = 32;
export type ShieldBox = readonly [number, number, number, number];

/** Every place a shield may stand, by number, in the order the road runs: the even numbers west to east, the odd north to south. */
export function shieldSpots(layer: RoadLayer): Map<number, ShieldSpot[]> {
  const out = new Map<number, ShieldSpot[]>();
  for (const l of layer.lines) {
    if (l.why !== "own" || l.miles < 1) continue;
    const pts = l.pts.map(([lon, lat]) => layer.project(lon, lat));
    const len = pts.map((p, i) => (i ? Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0));
    const total = len.reduce((a, b) => a + b, 0);
    const n = Math.max(1, Math.round(l.miles / SPOT_MI));
    for (let j = 0; j < n; j++) {
      let left = ((j + 0.5) / n) * total;
      let i = 1;
      while (i < pts.length - 1 && left > len[i]!) left -= len[i++]!;
      const f = len[i]! > 0 ? left / len[i]! : 0;
      const [x, y] = [pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * f, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * f];
      if (layer.cities.some(([cx, cy], c) => Math.hypot(cx - x, cy - y) < 1.5 * (CITY_R[layer.sizes[c] ?? 0] ?? 6))) continue;
      const list = out.get(l.num) ?? [];
      list.push({ num: l.num, x, y, edge: l.edge, other: NEAR, city: Math.min(...layer.cities.map(([cx, cy]) => Math.hypot(cx - x, cy - y))) });
      out.set(l.num, list);
    }
  }
  for (const [num, list] of out) list.sort(num % 2 ? (a, b) => a.y - b.y || a.x - b.x : (a, b) => a.x - b.x || a.y - b.y);
  const cells = new Map<string, ShieldSpot[]>();
  const all = [...out.values()].flat();
  for (const p of all) {
    const key = `${Math.floor(p.x / NEAR)}|${Math.floor(p.y / NEAR)}`;
    cells.set(key, [...(cells.get(key) ?? []), p]);
  }
  for (const p of all)
    for (const dx of [-1, 0, 1])
      for (const dy of [-1, 0, 1]) for (const o of cells.get(`${Math.floor(p.x / NEAR) + dx}|${Math.floor(p.y / NEAR) + dy}`) ?? []) if (o.num !== p.num) p.other = Math.min(p.other, Math.hypot(o.x - p.x, o.y - p.y));
  return out;
}

/** A digit three cells wide and five high, a row to a number. */
const DIGIT: readonly (readonly number[])[] = [
  [7, 5, 5, 5, 7],
  [2, 6, 2, 2, 7],
  [7, 1, 7, 4, 7],
  [7, 1, 3, 1, 7],
  [5, 5, 7, 1, 1],
  [7, 4, 7, 1, 7],
  [7, 4, 7, 5, 7],
  [7, 1, 1, 2, 2],
  [7, 5, 7, 5, 7],
  [7, 5, 7, 1, 7],
];
/** The shield's outline, a row at a time: how many cells each row is drawn in from both sides. */
const INSET = [0, 0, 0, 0, 0, 0, 0, 1, 2, 4];
const SHIELD_INK = { rim: "#7b8db0", top: "#6b3f49", body: "#283659", text: "#dfe8f2" };
const drawn = new Map<string, HTMLCanvasElement>();
/** A road's shield at `u` canvas pixels to a cell: the Interstate's own shape, dulled to the map's night-and-steel. */
export function shieldPicture(num: number, u: number): HTMLCanvasElement {
  const key = `${num}|${u}`;
  let cv = drawn.get(key);
  if (cv) return cv;
  const text = String(num);
  const w = Math.max(11, text.length * 4 - 1 + 4);
  const h = INSET.length;
  cv = document.createElement("canvas");
  cv.width = w * u;
  cv.height = h * u;
  const g = cv.getContext("2d")!;
  const row = (y: number, inset: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(inset * u, y * u, (w - 2 * inset) * u, u);
  };
  INSET.forEach((inset, y) => {
    row(y, inset, SHIELD_INK.rim);
    if (y > 0 && y < h - 1) row(y, Math.max(inset, INSET[y + 1]!) + 1 - (INSET[y + 1]! > inset ? 1 : 0), y < 2 ? SHIELD_INK.top : SHIELD_INK.body);
  });
  g.fillStyle = SHIELD_INK.text;
  let x = Math.round((w - (text.length * 4 - 1)) / 2);
  for (const ch of text) {
    DIGIT[Number(ch)]!.forEach((bits, y) => {
      for (let b = 0; b < 3; b++) if (bits & (4 >> b)) g.fillRect((x + b) * u, (y + 3) * u, u, u);
    });
    x += 4;
  }
  drawn.set(key, cv);
  return cv;
}

/** Where the frame may put shields: the window less what covers it, and the boxes to keep clear of (names, trucks, buttons, marks). */
export interface ShieldView extends RoadView {
  VW: number;
  VH: number;
  clear: readonly ShieldBox[];
  /** The roads a truck's line or a lane is drawn along: no shield stands on one. */
  routes: ReadonlySet<number>;
  /** Those lines, four numbers to a segment (x0, y0, x1, y1 in map pixels): no shield touches one. */
  lanes: ArrayLike<number>;
}

/** Whether the segment comes into the box. */
function crosses(x0: number, y0: number, x1: number, y1: number, b: ShieldBox): boolean {
  let [from, to] = [0, 1];
  for (const [p, d, lo, hi] of [[x0, x1 - x0, b[0], b[2]], [y0, y1 - y0, b[1], b[3]]] as const) {
    if (d === 0) {
      if (p < lo || p > hi) return false;
      continue;
    }
    const [m, n] = [(lo - p) / d, (hi - p) / d];
    from = Math.max(from, Math.min(m, n));
    to = Math.min(to, Math.max(m, n));
  }
  return from <= to;
}

/** A shield that stands: when it came, and when it began to go. */
interface Standing {
  s: ShieldSpot;
  since: number;
  gone: number | null;
}

/** The shields on the screen: one for each road, near the middle of what shows of it, and more along a long one. Each stays on its spot while that is in view and clear, through a pan and a zoom. */
export class Shields {
  private readonly spots: Map<number, ShieldSpot[]>;
  private up: Standing[] = [];
  private k = 0;
  private looked = -Infinity;
  constructor(layer: RoadLayer) {
    this.spots = shieldSpots(layer);
  }

  /** Takes them all down. */
  clear(): void {
    this.up = [];
    this.k = 0;
    this.looked = -Infinity;
  }

  /** The shields to draw now, each with its box on the canvas and how far it has faded in or out. None is added while the zoom moves; `still` has no fades. */
  place(v: ShieldView, now: number, still = false): { num: number; box: ShieldBox; a: number }[] {
    const css = v.cell;
    const [hw, hh] = [12 * css, 11 * css];
    const box = (s: ShieldSpot): ShieldBox => {
      const [X, Y] = [Math.round(s.x * v.k - v.panX), Math.round(s.y * v.k - v.panY)];
      return [X - hw, Y - hh, X + hw, Y + hh];
    };
    const inside = (b: ShieldBox): boolean => b[0] >= 4 * css && b[1] >= 4 * css && b[2] <= v.VW - 4 * css && b[3] <= v.VH - 4 * css;
    const over = (a: ShieldBox, b: ShieldBox, by: number): boolean => a[0] < b[2] + by && b[0] < a[2] + by && a[1] < b[3] + by && b[1] < a[3] + by;
    /** Clear of everything by `by` pixels. */
    const free = (s: ShieldSpot, b: ShieldBox, by: number): boolean => {
      // Where each city stands as its own picture, off that too.
      if (v.k >= CITY_SCALE && s.city * v.k < PICTURE_R * v.k + 12 * css) return false;
      if (v.routes.has(s.edge) || v.clear.some((c) => over(b, c, by))) return false;
      const r = [(b[0] - by + v.panX) / v.k, (b[1] - by + v.panY) / v.k, (b[2] + by + v.panX) / v.k, (b[3] + by + v.panY) / v.k] as const;
      for (let i = 0; i < v.lanes.length; i += 4) if (crosses(v.lanes[i]!, v.lanes[i + 1]!, v.lanes[i + 2]!, v.lanes[i + 3]!, r)) return false;
      return true;
    };
    /** Far enough from the shields in `list` and from other roads, at `much` of the distances. */
    const roomy = (s: ShieldSpot, list: readonly Standing[], much: number): boolean =>
      s.other * v.k >= Math.min(OTHER * css, NEAR * v.k) * much && list.every(({ s: o }) => Math.hypot(o.x - s.x, o.y - s.y) * v.k >= (o.num === s.num ? SAME : APART) * css * much);

    // One that has left the window is forgotten; one in the way of something, or too near another since the zoom went out, goes.
    this.up = this.up.filter((o) => {
      const b = box(o.s);
      return b[2] > 0 && b[3] > 0 && b[0] < v.VW && b[1] < v.VH;
    });
    const stay: Standing[] = [];
    for (const o of this.up) {
      if (o.gone !== null) continue;
      if (free(o.s, box(o.s), 2 * css) && roomy(o.s, stay, HOLD)) stay.push(o);
      else o.gone = now;
    }

    const resting = this.k === v.k;
    if (!resting) this.looked = -Infinity;
    this.k = v.k;
    if (resting && now - this.looked >= LOOK_MS) {
      this.looked = now;
      const seen: { num: number; run: number; list: ShieldSpot[] }[] = [];
      for (const [num, all] of this.spots) {
        const list = all.filter((s) => inside(box(s)));
        if (!list.length) continue;
        const run = Math.hypot(Math.max(...list.map((s) => s.x)) - Math.min(...list.map((s) => s.x)), Math.max(...list.map((s) => s.y)) - Math.min(...list.map((s) => s.y))) * v.k;
        if (run < RUN * css) continue;
        const mid = (list.length - 1) / 2;
        seen.push({ num, run, list: [...list.keys()].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid) || a - b).map((i) => list[i]!) });
      }
      seen.sort((a, b) => b.run - a.run || a.num - b.num);
      const most = Math.floor((v.VW * v.VH) / (ROOM * css) ** 2);
      // Every road its first, the longest on the screen before the rest; then the further ones along the long roads.
      for (const more of [false, true])
        for (const { num, list } of seen) {
          if (!more && stay.some((o) => o.s.num === num)) continue;
          for (const s of list) {
            if (more && stay.length >= most) break;
            if (!roomy(s, stay, 1) || !free(s, box(s), 6 * css)) continue;
            const o: Standing = { s, since: now, gone: null };
            stay.push(o);
            this.up.push(o);
            if (!more) break;
          }
        }
    }

    const part = (from: number): number => (still ? 1 : Math.max(0, Math.min(1, (now - from) / SHIELD_FADE_MS)));
    this.up = this.up.filter((o) => o.gone === null || part(o.gone) < 1);
    return this.up.map((o) => ({ num: o.s.num, box: box(o.s), a: Math.min(part(o.since), o.gone === null ? 1 : 1 - part(o.gone)) }));
  }
}

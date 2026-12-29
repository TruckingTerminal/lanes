import { TAU, wrap } from "./heading.js";
import { RIG } from "./models.js";

/**
 * Where a city's standing trucks are drawn: each at a bay of its own, at an angle that is its own, worked out from its id and
 * the city's roads alone (nothing drawn by lot, no clock), so it is the same every time it's looked at. A truck keeps its bay
 * while it stands; one that comes in later takes a bay that is free. Distances are the map's own units.
 */
export interface Bay {
  /** The rig's middle, off the city's point. */
  x: number;
  y: number;
  angle: number;
}
export interface Standing {
  id: number;
  /** The way it came in, where the page knows it. */
  angle: number | null;
}

/** The scatter the map has always given a city's standing trucks, by a number from 0 to 63: a half-moon under the city's point. */
export const SPOTS = 64;
export function spotAt(i: number): [number, number] {
  const r = 5 + 2.6 * Math.sqrt(i);
  const a = i * 2.39996;
  return [Math.cos(a) * r, 3 + Math.abs(Math.sin(a)) * r * 0.7];
}

/** A mix of a truck's id, so that trucks bought together don't stand alike. */
const mix = (id: number): number => (Math.imul(id ^ (id >>> 7), 0x9e3779b1) >>> 0) / 2 ** 32;

/** The ways the trucks of a city with no known roads stand: slantwise, like the bays of a truck stop. */
const SLANTS = [0.45, -0.7, 1.15];

/** The angle a truck with no known heading stands at: along one of its city's roads, nose in or out. */
export function bayAngle(id: number, roads: readonly number[]): number {
  const m = mix(id);
  const list = roads.length ? roads : SLANTS;
  const i = Math.floor(m * list.length * 2);
  return wrap(list[i >> 1]! + (i & 1 ? Math.PI : 0));
}

/** The ground a standing rig takes on the screen, with a little room: a box about its middle, the lean's side strip taken in. */
interface Box {
  x: number;
  y: number;
  c: number;
  s: number;
  l: number;
  w: number;
}
const TALL = 1.75;
const ROOM = 0.7;
function boxOf(b: Bay, metre: number): Box {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return { x: b.x, y: b.y - (TALL / 2) * metre, c, s, l: ((RIG.length + TALL * Math.abs(s) + ROOM) / 2) * metre, w: ((RIG.width * 1.13 + TALL * Math.abs(c) + ROOM) / 2) * metre };
}
/** How far two boxes run into each other, in map units; nothing where they stand clear. */
function into(a: Box, b: Box): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const cc = Math.abs(a.c * b.c + a.s * b.s);
  const ss = Math.abs(a.c * b.s - a.s * b.c);
  const gaps = [
    a.l + b.l * cc + b.w * ss - Math.abs(dx * a.c + dy * a.s),
    a.w + b.l * ss + b.w * cc - Math.abs(dy * a.c - dx * a.s),
    b.l + a.l * cc + a.w * ss - Math.abs(dx * b.c + dy * b.s),
    b.w + a.l * ss + a.w * cc - Math.abs(dy * b.c - dx * b.s),
  ];
  return Math.max(0, Math.min(...gaps));
}
export const overlap = (a: Bay, b: Bay, metre: number): number => into(boxOf(a, metre), boxOf(b, metre));

/** Whether a rig's middle at (x, y) is in the half-moon the scatter covers. */
const inLot = (x: number, y: number): boolean => y >= 3 && Math.hypot(x / 25.8, (y - 3) / 18) <= 1;

/** The three parts of a city's lot, left, middle and right, by their middles. */
const PARTS: readonly [number, number][] = [[-16, 10], [0, 12.5], [16, 10]];
/**
 * A city's lot: rows of bays side by side, as at a truck stop, each part of it along one of the city's roads. The bays of a
 * part come in the order they fill: the middle row from its middle out, then the rows ahead of it and behind.
 */
export function lotOf(roads: readonly number[], metre: number): Bay[][] {
  const lanes = roads.length ? roads : SLANTS;
  const taken: Box[] = [];
  return PARTS.map(([cx, cy], p) => {
    const angle = lanes[p % lanes.length]!;
    const { l, w } = boxOf({ x: 0, y: 0, angle }, metre);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const bays: Bay[] = [];
    for (const row of [0, 1, -1])
      for (let n = 0; n < 15; n++) {
        const along = row * 2.02 * l;
        const side = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 2.02 * w;
        const bay = { x: cx + along * c - side * s, y: cy + along * s + side * c, angle };
        const box = boxOf(bay, metre);
        if (!inLot(bay.x, bay.y) || Math.abs(bay.x - cx) > 9 || taken.some((t) => into(t, box) > 0)) continue;
        taken.push(box);
        bays.push(bay);
      }
    return bays;
  });
}

/**
 * Bays for the trucks standing in a city, those that have one (`kept`) keeping it. One whose way in is known stands at that
 * angle, at the first free place of the scatter from its own on. The rest fill the lot's rows, each starting at the part its
 * id gives it, one in four of them backed in. Where the lot is full: any free place at any road's angle, and then the place
 * that runs least into the others. `taken` are bays drawn at another size: your own trucks'.
 */
export function park(trucks: readonly Standing[], kept: ReadonlyMap<number, Bay>, roads: readonly number[], metre: number, taken: readonly { bay: Bay; metre: number }[] = []): Map<number, Bay> {
  const bays = new Map<number, Bay>();
  const boxes = taken.map((t) => boxOf(t.bay, t.metre));
  for (const t of trucks) {
    const b = kept.get(t.id);
    if (!b) continue;
    bays.set(t.id, b);
    boxes.push(boxOf(b, metre));
  }
  const lanes = roads.length ? roads : SLANTS;
  const lot = lotOf(roads, metre);
  const free = (box: Box): boolean => boxes.every((o) => into(box, o) === 0);
  for (const t of [...trucks].sort((a, b) => a.id - b.id)) {
    if (bays.has(t.id)) continue;
    const m = mix(t.id);
    let best: Bay | null = null;
    if (t.angle === null) {
      const p = Math.floor(m * PARTS.length);
      best = [0, 1, 2].flatMap((k) => lot[(p + k) % PARTS.length]!).find((b) => free(boxOf(b, metre))) ?? null;
      // The rows of a part face one way, but for one truck in four.
      if (best) best = { ...best, angle: wrap(best.angle + (Math.floor(m * 64) % 4 ? 0 : Math.PI)) };
    }
    let least = Infinity;
    search: for (const angle of best ? [] : [t.angle ?? bayAngle(t.id, roads), ...lanes]) {
      // The scatter's places, and those halfway between them.
      for (let k = 0; k < 2 * SPOTS; k++) {
        const [x, y] = spotAt(((t.id % SPOTS) + k / 2) % SPOTS);
        const bay = { x, y, angle };
        const box = boxOf(bay, metre);
        let sum = 0;
        for (const o of boxes) if ((sum += into(box, o)) >= least) break;
        if (sum < least) {
          least = sum;
          best = bay;
          if (sum === 0) break search;
        }
      }
    }
    bays.set(t.id, best!);
    boxes.push(boxOf(best!, metre));
  }
  return bays;
}

/** Your own trucks standing in one city: side by side about its point, as wide apart as they need to be clear, in the order of their ids. */
export function rank(ids: readonly number[], angle: number, metre: number, reach: number): Map<number, Bay> {
  const n = ids.length;
  const bays = new Map<number, Bay>();
  const wide = (RIG.width * 1.13 + TALL * Math.abs(Math.cos(angle)) + ROOM) * metre;
  const step = n > 1 ? Math.min(wide, (2 * reach) / (n - 1)) : 0;
  [...ids].sort((a, b) => a - b).forEach((id, i) => {
    const d = (i - (n - 1) / 2) * step;
    bays.set(id, { x: -Math.sin(angle) * d, y: Math.cos(angle) * d, angle });
  });
  return bays;
}

/** The ways a city's roads run, the main ones first, each more than some twenty degrees from the rest: angles in half a turn. */
export function axes(ways: readonly number[], most = 3): number[] {
  const out: number[] = [];
  for (const w of ways) {
    const a = wrap(w) % (TAU / 2);
    if (out.every((o) => Math.min(Math.abs(o - a), TAU / 2 - Math.abs(o - a)) > 0.35)) out.push(a);
    if (out.length === most) break;
  }
  return out;
}

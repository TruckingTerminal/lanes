import { RIG } from "./models.js";

/**
 * A truck's pose on its road, worked out from the road alone, so it is the same whatever frame it's asked in: the way the
 * tractor faces and the way the trailer behind it faces, as continuous angles in radians, clockwise on the screen from east.
 */
export interface Pose {
  cab: number;
  box: number;
  /**
   * In a curve, how far the rig's middle stands off the truck's point, in metres right and down the screen: half of what it
   * would take to set the axles and the coupling right on the road, so no part of the rig strays far from it. Nothing on a
   * straight road.
   */
  off?: readonly [number, number];
}

export const TAU = 2 * Math.PI;
/** An angle brought into 0 to a full turn. */
export const wrap = (a: number): number => ((a % TAU) + TAU) % TAU;
/** The turn from a to b the short way, between minus and plus half a turn. */
export const turn = (a: number, b: number): number => {
  const d = wrap(b - a);
  return d > Math.PI ? d - TAU : d;
};
/** The most the trailer may stand out of line with its tractor: a real rig's jackknife stops it about here. */
export const MAX_BEND = (70 * Math.PI) / 180;

/** The most the rig's middle may stand off the truck's point, in metres: under half its width. */
export const MAX_OFF = 1.4;

/** Points of the road about the truck are taken this many to the rig's length. */
const PER_RIG = 12;
/** Each point the rig hangs on is the mean of the road over this much of the rig's length, so a corner drawn sharp is taken round. */
const SOFT = 0.5;

/**
 * The road as a line of points by its length on the map, from `back` before the truck to `fwd` past it (map units). `at` gives
 * the road's point at a mile; the points are walked out from the truck until the line is long enough. Past an end of the road
 * the line runs straight on.
 */
export function roadAbout(at: (mi: number) => readonly [number, number], done: number, total: number, unitsPerMile: number, back: number, fwd: number, step: number): (s: number) => [number, number] {
  const walk = (sign: 1 | -1, need: number): { s: number[]; p: (readonly [number, number])[] } => {
    const p = [at(done)];
    const s = [0];
    const dm = step / unitsPerMile;
    let mi = done;
    // A road's miles can run longer than its line on the map: up to three times the steps, then what there is.
    for (let i = 0; i < (3 * need) / step + 2 && s[s.length - 1]! < need; i++) {
      const next = Math.max(0, Math.min(total, mi + sign * dm));
      if (next === mi) break;
      mi = next;
      const q = at(mi);
      const last = p[p.length - 1]!;
      const d = Math.hypot(q[0] - last[0], q[1] - last[1]);
      if (d < 1e-6) continue;
      p.push(q);
      s.push(s[s.length - 1]! + d);
    }
    return { s, p };
  };
  const F = walk(1, fwd);
  const B = walk(-1, back);
  /**
   * Past an end of the road: straight on, the way the road ran over the whole stretch asked for before it. It's a fact of the
   * road alone, so a truck coming in doesn't swing as the last yards of street come under it.
   */
  const past = (end: number, inward: 1 | -1): [number, number] => {
    const e = at(end);
    const q = at(Math.max(0, Math.min(total, end + (inward * Math.max(back, fwd)) / unitsPerMile)));
    const d = Math.hypot(e[0] - q[0], e[1] - q[1]);
    return d > 0 ? [(e[0] - q[0]) / d, (e[1] - q[1]) / d] : [-inward, 0];
  };
  const eF = F.s[F.s.length - 1]! < fwd ? past(total, -1) : [0, 0];
  const eB = B.s[B.s.length - 1]! < back ? past(0, 1) : [0, 0];
  return (s) => {
    const l = s >= 0 ? F : B;
    const d = Math.abs(s);
    const n = l.s.length;
    if (d >= l.s[n - 1]!) {
      const e = s >= 0 ? eF : eB;
      const over = d - l.s[n - 1]!;
      return [l.p[n - 1]![0] + e[0]! * over, l.p[n - 1]![1] + e[1]! * over];
    }
    let i = 1;
    while (l.s[i]! < d) i++;
    const t = (d - l.s[i - 1]!) / (l.s[i]! - l.s[i - 1]!);
    return [l.p[i - 1]![0] + t * (l.p[i]![0] - l.p[i - 1]![0]), l.p[i - 1]![1] + t * (l.p[i]![1] - l.p[i - 1]![1])];
  };
}

/**
 * The rig hung on its road: the trailer's axles, the coupling and the steer axle each on the road at their own places along
 * it, so the tractor faces the way the road runs under it and the trailer still faces the way it ran a trailer's length back.
 * `metre` is a metre of the drawn truck in the road's own units.
 */
export function poseOn(road: (s: number) => readonly [number, number], metre: number): Pose {
  const w = (SOFT * RIG.length * metre) / 2;
  const mean = (x: number): [number, number] => {
    const s = (x - RIG.middle) * metre;
    let X = 0;
    let Y = 0;
    for (const [o, k] of [[-1, 0.2], [-0.5, 0.2], [0, 0.2], [0.5, 0.2], [1, 0.2]] as const) {
      const p = road(s + o * w);
      X += p[0] * k;
      Y += p[1] * k;
    }
    return [X, Y];
  };
  const axles = mean(RIG.axles);
  const pin = mean(0);
  const steer = mean(RIG.steer);
  const cab = Math.atan2(steer[1] - pin[1], steer[0] - pin[0]);
  const box = Math.atan2(pin[1] - axles[1], pin[0] - axles[0]);
  const bend = Math.max(-MAX_BEND, Math.min(MAX_BEND, turn(box, cab)));
  const heading = wrap(cab - bend);
  const here = road(0);
  const off = [(pin[0] - here[0]) / metre + RIG.middle * Math.cos(heading), (pin[1] - here[1]) / metre + RIG.middle * Math.sin(heading)];
  const k = Math.min(0.5, MAX_OFF / (Math.hypot(off[0]!, off[1]!) || 1));
  return { cab: wrap(cab), box: heading, off: [off[0]! * k, off[1]! * k] };
}

/** The pose of a truck `done` miles along a road of `total`, on a map of `unitsPerMile`, drawn at `metre` map units to its metre. */
export function poseAlong(at: (mi: number) => readonly [number, number], done: number, total: number, unitsPerMile: number, metre: number): Pose {
  const len = RIG.length * metre;
  return poseOn(roadAbout(at, done, total, unitsPerMile, 0.75 * len, 0.75 * len, len / PER_RIG), metre);
}

/** How many headings each part is baked at. The nearest is drawn turned by what is left, at most half a step. */
export const HEADINGS = 96;
/** The cell for an angle, and the turn left over (radians, clockwise). */
export function cellOf(angle: number, n = HEADINGS): { i: number; rest: number } {
  const step = TAU / n;
  const i = Math.round(wrap(angle) / step) % n;
  return { i, rest: turn(i * step, angle) };
}

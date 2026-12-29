import type { Equipment } from "@lanes/config";
import { Builder, roundRing, widen, type Material, type Mesh, type V3 } from "./mesh.js";

/**
 * The map's trucks as solids: a long-hood sleeper tractor in two parts (what the trailer rides over, and the cab that may stand
 * before or behind it), a dry van, a reefer and a flatbed, bare or loaded. In metres from the coupling's pin, x forward, y to the
 * right, z up (mesh.ts). The proportions are a real rig's, drawn in by eye for a truck some fifty pixels long: about a
 * tenth wider than life and the trailer shorter by a quarter, so the cab is large enough to read.
 */

const mat = (color: V3, gloss: number, more: Partial<Material> = {}): Material => ({ color, gloss, paint: 0, glow: 0, ...more });
const PAINT = mat([1, 1, 1], 0.55, { paint: 1 });
/** The paint's darker tone, low on the body. */
const PAINT_LOW = mat([0.68, 0.68, 0.74], 0.45, { paint: 1 });
const GLASS = mat([0.06, 0.09, 0.14], 0.9);
const CHROME = mat([0.78, 0.82, 0.88], 1);
const ALU = mat([0.64, 0.68, 0.74], 0.6);
const STEEL = mat([0.17, 0.19, 0.24], 0.25);
const PLATE = mat([0.33, 0.36, 0.42], 0.35);
const RUBBER = mat([0.075, 0.08, 0.1], 0.08);
const DARK = mat([0.07, 0.08, 0.11], 0.2);
const WHITE = mat([0.86, 0.88, 0.91], 0.25);
const ROOF = mat([0.97, 0.98, 0.98], 0.2);
const SEAM = mat([0.72, 0.75, 0.8], 0.25);
const BLUE = mat([0.14, 0.47, 0.86], 0.35);
const ICE = mat([0.45, 0.82, 0.95], 0.35);
const WOOD = mat([0.62, 0.45, 0.28], 0.08);
const WOOD_D = mat([0.42, 0.3, 0.19], 0.05);
const LUMBER = [mat([0.88, 0.69, 0.42], 0.08), mat([0.8, 0.6, 0.35], 0.08), mat([0.92, 0.75, 0.5], 0.08)];
const PIPE = mat([0.66, 0.36, 0.27], 0.3);
const STRAP = mat([0.95, 0.72, 0.12], 0.1);
const HEAD = mat([1, 0.97, 0.86], 0.8, { glow: 1 });
const TAIL = mat([0.8, 0.09, 0.07], 0.5, { glow: 1 });
const AMBER = mat([1, 0.6, 0.14], 0.5, { glow: 0.9 });

/** Where things stand along the rig, metres from the pin. */
export const RIG = {
  /** The front bumper's face. */
  front: 7.3,
  /** The steer axle. */
  steer: 5.95,
  /** The back of the sleeper. */
  sleeper: 1.75,
  /** The trailer's nose and its doors. */
  nose: 0.95,
  tail: -11.4,
  /** The middle of the trailer's tandem. */
  axles: -9.55,
  /** The middle of the whole rig when it's straight: this stands on the truck's point on the map. */
  middle: (7.3 - 11.4) / 2,
  length: 7.3 + 11.4,
  width: 2.9,
} as const;

/** A wheel (or a pair of them) at x, its outer face at |y| = `out`, on both sides of the truck. */
function wheels(b: Builder, x: number, out: number, r: number, dual: boolean, segs: number): void {
  for (const s of [-1, 1]) {
    const w = 0.29;
    b.cylinder(x, s * (out - w / 2), r, "y", r, w, segs, 0.07, RUBBER, RUBBER);
    // The rim, dished a little proud of the tyre's face, with its hub.
    b.cylinder(x, s * (out - 0.02), r, "y", 0.3, 0.09, segs, 0.03, ALU);
    b.cylinder(x, s * (out + 0.02), r, "y", 0.11, 0.14, 8, 0.03, CHROME);
    if (dual) b.cylinder(x, s * (out - 1.5 * w - 0.06), r, "y", r, w, segs, 0.07, RUBBER, RUBBER);
  }
}

/** Frame, axles, tanks, bumper and the fifth wheel: all of the tractor that lies lower than the trailer's floor. */
export function tractorFrame(): Mesh {
  const b = new Builder();
  for (const s of [-1, 1]) b.box(2.7, s * 0.43, 0.86, 8.4, 0.14, 0.28, 0.03, STEEL);
  for (const x of [-1.4, 1.35, 4.2]) b.box(x, 0, 0.84, 0.16, 0.8, 0.2, 0.03, STEEL);
  // The deck behind the sleeper, and the coupling's plate.
  b.box(1.3, 0, 1.02, 0.7, 1.5, 0.06, 0.02, PLATE);
  b.box(-0.15, 0, 1.02, 1.0, 0.8, 0.08, 0.03, DARK);
  b.cylinder(0, 0, 1.08, "z", 0.46, 0.1, 18, 0.03, PLATE);
  for (const x of [-0.68, 0.68]) {
    wheels(b, x, 1.42, 0.52, true, 18);
    b.box(x, 0, 0.52, 0.2, 2.2, 0.2, 0.05, STEEL);
  }
  // Guards over the drive wheels, the flaps and the lamps behind them.
  for (const s of [-1, 1]) {
    b.box(-1.5, s * 1.1, 0.62, 0.05, 0.62, 0.66, 0.015, DARK);
    b.box(-1.5, s * 0.62, 0.92, 0.08, 0.3, 0.12, 0.02, TAIL);
    b.cylinder(2.75, s * 1.06, 0.72, "x", 0.36, 1.75, 18, 0.08, CHROME, ALU);
    for (const x of [2.2, 3.3]) b.cylinder(x, s * 1.06, 0.72, "x", 0.375, 0.07, 18, 0, STEEL);
    b.box(4.15, s * 1.08, 0.62, 0.8, 0.5, 0.3, 0.05, PLATE);
    b.box(4.15, s * 1.12, 0.88, 0.7, 0.42, 0.08, 0.02, ALU);
  }
  wheels(b, RIG.steer, 1.4, 0.52, false, 18);
  b.box(RIG.steer, 0, 0.5, 0.18, 2.1, 0.18, 0.05, STEEL);
  b.box(7.17, 0, 0.72, 0.26, 2.62, 0.5, 0.1, CHROME);
  for (const s of [-1, 1]) b.box(7.29, s * 0.98, 0.72, 0.06, 0.26, 0.16, 0.02, AMBER);
  return b.mesh();
}

/** The hood, cab, sleeper and all that stands on them: what wears the company's paint. */
export function tractorCab(): Mesh {
  const b = new Builder();
  const low = (_i: number, _k: number, mid: V3): Material | null => (mid[2] < 1.55 ? PAINT_LOW : null);
  // The sleeper, its roof rising to the trailer's height.
  const sl = (x: number, w: number, top: number, r: number) => ({ x, ring: roundRing(w, 1.02, top, r, 0.06, w - 0.12) });
  b.loft([sl(1.75, 2.44, 3.72, 0.26), sl(1.83, 2.56, 3.86, 0.3), sl(2.55, 2.56, 3.8, 0.32), sl(3.2, 2.54, 3.45, 0.32), sl(3.75, 2.46, 3.02, 0.26)], PAINT, { matAt: low });
  // A dark window either side of the sleeper, and a vent on its roof.
  for (const s of [-1, 1]) b.box(2.55, s * 1.26, 2.35, 0.62, 0.06, 0.42, 0.02, GLASS);
  b.box(2.35, 0, 3.86, 0.5, 0.62, 0.08, 0.03, PAINT_LOW);
  // The cab: its roof, then the raked windshield down to the cowl.
  const cb = (x: number, w: number, top: number, r: number, t: number) => ({ x, ring: roundRing(w, 1.02, top, r, 0.06, t) });
  const glassTop = (i: number, k: number, mid: V3): Material | null => (i === 1 && mid[2] > 1.95 && Math.abs(mid[1]) < 1.12 ? GLASS : low(i, k, mid));
  b.loft([cb(3.4, 2.4, 2.92, 0.2, 2.2), cb(4.08, 2.4, 2.88, 0.2, 2.16), cb(4.95, 2.34, 1.98, 0.14, 2.2), cb(5.02, 2.3, 1.9, 0.14, 2.16)], PAINT, { matAt: glassTop, crease: 30 });
  // The windshield's post and frame, the side windows, the visor over the glass.
  for (const s of [-1, 1]) b.box(3.98, s * 1.17, 2.32, 0.84, 0.07, 0.56, 0.02, GLASS);
  b.box(4.12, 0, 2.92, 0.26, 2.06, 0.07, 0.025, PAINT);
  for (const y of [-0.8, -0.4, 0, 0.4, 0.8]) b.box(3.86, y, 2.95, 0.14, 0.12, 0.08, 0.02, AMBER);
  // The hood: narrower than the cab and falling to the grille, with a bright strip down its middle.
  const hd = (x: number, w: number, top: number) => ({ x, ring: roundRing(w, 0.95, top, 0.34, 0.05, w - 0.1, 6) });
  b.loft([hd(4.95, 1.92, 1.95), hd(5.6, 1.8, 1.9), hd(6.5, 1.62, 1.8), hd(6.98, 1.5, 1.68), hd(7.08, 1.42, 1.56)], PAINT, { crease: 40, matAt: low });
  b.box(6.0, 0, 1.87, 1.7, 0.05, 0.06, 0.015, CHROME);
  // The fenders, arched over the steer wheels.
  for (const s of [-1, 1]) {
    const f = (x: number, w: number, z0: number, z1: number) => ({ x, ring: roundRing(w, z0, z1, 0.16, 0.04, w - 0.06).map(([y, z]): [number, number] => [y + s * 1.02, z]) });
    b.loft([f(5.0, 0.66, 0.72, 0.98), f(5.3, 0.76, 0.98, 1.24), f(5.65, 0.8, 1.08, 1.4), f(6.2, 0.8, 1.08, 1.42), f(6.65, 0.76, 0.98, 1.3), f(6.98, 0.66, 0.72, 1.12)], PAINT, { crease: 42 });
    b.box(6.99, s * 1.02, 0.98, 0.14, 0.42, 0.24, 0.05, HEAD);
    // The air cleaners by the cowl, the mirrors on their arms, the stacks behind the cab's doors.
    b.cylinder(4.98, s * 1.17, 1.6, "z", 0.17, 0.75, 14, 0.05, CHROME);
    b.box(4.72, s * 1.34, 2.05, 0.05, 0.36, 0.05, 0.01, CHROME);
    b.box(4.72, s * 1.53, 2.05, 0.13, 0.24, 0.62, 0.04, CHROME, { back: GLASS });
    b.cylinder(3.3, s * 1.38, 1.7, "z", 0.13, 1.5, 14, 0.03, ALU);
    b.cylinder(3.3, s * 1.38, 3.2, "z", 0.1, 1.9, 14, 0.02, CHROME, DARK);
  }
  // The grille: a chrome surround with dark slats.
  b.box(7.09, 0, 1.24, 0.14, 1.4, 0.84, 0.05, CHROME);
  for (let i = -3; i <= 3; i++) b.box(7.16, i * 0.17, 1.24, 0.03, 0.1, 0.66, 0.01, DARK);
  return b.mesh();
}

/** What every trailer rides on: its tandem, legs, guard and lamps under a floor at `z`. */
function trailerGear(b: Builder, z: number, skirts: boolean): void {
  for (const dx of [-0.63, 0.63]) {
    wheels(b, RIG.axles + dx, 1.42, 0.5, true, 18);
    b.box(RIG.axles + dx, 0, 0.5, 0.18, 2.2, 0.18, 0.05, STEEL);
  }
  for (const s of [-1, 1]) {
    b.box(RIG.axles, s * 0.6, z - 0.18, 3.1, 0.14, 0.3, 0.03, STEEL);
    b.box(-1.75, s * 0.86, 0.62, 0.18, 0.18, 1.06, 0.03, PLATE);
    b.box(-1.75, s * 0.86, 0.08, 0.34, 0.34, 0.08, 0.02, STEEL);
    b.box(-8.15, s * 1.1, 0.66, 0.05, 0.6, 0.6, 0.015, DARK);
    b.box(RIG.tail + 0.12, s * 1.1, 0.62, 0.05, 0.6, 0.6, 0.015, DARK);
    if (skirts) b.box(-5.1, s * 1.3, 0.82, 5.4, 0.05, 0.66, 0.02, ALU);
    b.box(RIG.tail + 0.06, s * 0.5, 0.72, 0.1, 0.1, 0.72, 0.02, STEEL);
  }
  b.box(-1.75, 0, 0.7, 0.1, 1.6, 0.1, 0.02, STEEL);
  b.box(RIG.tail + 0.06, 0, 0.5, 0.12, 2.3, 0.14, 0.03, ALU);
  for (const s of [-1, 1]) {
    b.box(RIG.tail - 0.02, s * 1.12, z + 0.02, 0.08, 0.5, 0.16, 0.02, TAIL);
    for (const x of [0.6, -5.2, -10.9]) b.box(x, s * 1.45, z + 0.06, 0.18, 0.06, 0.09, 0.015, x < -10 ? TAIL : AMBER);
  }
}

const FLOOR = 1.15;
const TOP = 4.08;
const LEN = RIG.nose - RIG.tail;
const MID = (RIG.nose + RIG.tail) / 2;

/** The box the van and the reefer share. */
function boxTrailer(b: Builder): void {
  trailerGear(b, FLOOR, true);
  b.box(MID, 0, (FLOOR + TOP) / 2, LEN, RIG.width, TOP - FLOOR, 0.09, WHITE, { top: ROOF });
  for (const s of [-1, 1]) {
    // The rails along the roof's edges and the floor's, and the posts between the side's panels.
    b.box(MID, s * 1.42, TOP - 0.01, LEN - 0.1, 0.12, 0.08, 0.03, ALU);
    b.box(MID, s * 1.44, FLOOR + 0.06, LEN - 0.06, 0.08, 0.16, 0.03, ALU);
    for (let i = 1; i < 10; i++) b.box(RIG.nose - (i * LEN) / 10, s * 1.45, (FLOOR + TOP) / 2, 0.05, 0.03, TOP - FLOOR - 0.4, 0.01, SEAM);
  }
  for (const x of [RIG.nose - 0.06, RIG.tail + 0.06]) b.box(x, 0, TOP - 0.01, 0.12, RIG.width - 0.1, 0.08, 0.03, ALU);
  for (let i = 1; i < 10; i++) b.box(RIG.nose - (i * LEN) / 10, 0, TOP, 0.06, RIG.width - 0.4, 0.03, 0.01, SEAM);
  // The doors: two leaves with their lock rods, and the bright strip low across them.
  const X = RIG.tail - 0.02;
  for (const s of [-1, 1]) {
    b.box(X, s * 0.68, (FLOOR + TOP) / 2 + 0.06, 0.06, 1.28, TOP - FLOOR - 0.42, 0.02, ROOF);
    for (const y of [0.3, 0.95]) b.cylinder(X - 0.05, s * y, (FLOOR + TOP) / 2 + 0.05, "z", 0.035, TOP - FLOOR - 0.5, 8, 0.01, STEEL);
    b.box(X, s * 1.3, TOP - 0.12, 0.08, 0.14, 0.09, 0.02, TAIL);
  }
  b.box(X - 0.02, 0, FLOOR + 0.28, 0.06, 2.5, 0.1, 0.01, TAIL_STRIP);
  for (const y of [-0.22, 0, 0.22]) b.box(X, y, TOP - 0.12, 0.08, 0.13, 0.08, 0.02, TAIL);
}
/** The reflective tape across the doors: red, unlit. */
const TAIL_STRIP = mat([0.75, 0.16, 0.14], 0.4);

export function vanTrailer(): Mesh {
  const b = new Builder();
  boxTrailer(b);
  return b.mesh();
}

export function reeferTrailer(): Mesh {
  const b = new Builder();
  boxTrailer(b);
  // The cold stripes: a blue band and a paler one round the box behind its nose, and a blue line low along each side.
  const band = (x: number, w: number, m: Material): void => void b.box(x, 0, (FLOOR + TOP) / 2 + 0.1, w, RIG.width + 0.05, TOP - FLOOR - 0.1, 0.09, m);
  band(-0.55, 0.95, BLUE);
  band(-1.4, 0.32, ICE);
  for (const s of [-1, 1]) b.box(MID - 0.9, s * 1.455, FLOOR + 0.55, LEN - 2.2, 0.03, 0.26, 0.01, BLUE);
  // The cooling unit on the nose: a pale cowl round a dark grille, its fan on top.
  b.box(1.16, 0, 3.05, 0.46, 2.1, 1.7, 0.1, ROOF, { bottom: STEEL });
  b.box(1.39, 0, 3.3, 0.05, 1.6, 0.9, 0.02, DARK);
  for (let i = 0; i < 4; i++) b.box(1.415, 0, 2.98 + i * 0.21, 0.03, 1.5, 0.05, 0.01, ALU);
  b.box(1.39, 0, 2.5, 0.05, 1.5, 0.35, 0.02, BLUE);
  b.box(1.15, 0, 3.9, 0.28, 1.5, 0.05, 0.02, DARK);
  b.cylinder(-3.2, 1.05, 0.72, "x", 0.24, 1.1, 14, 0.05, CHROME);
  return b.mesh();
}

/** The flatbed's deck; with `loaded`, pipe and lumber strapped down on it. */
export function flatbedTrailer(loaded: boolean): Mesh {
  const b = new Builder();
  trailerGear(b, FLOOR, false);
  const deck = FLOOR + 0.2;
  b.box(MID, 0, FLOOR + 0.08, LEN, RIG.width - 0.06, 0.2, 0.05, STEEL);
  for (const s of [-1, 1]) {
    b.box(MID, s * 1.38, FLOOR + 0.1, LEN, 0.15, 0.26, 0.04, ALU);
    b.box(MID, s * 0.45, FLOOR - 0.2, LEN - 1.4, 0.16, 0.5, 0.04, STEEL);
  }
  // The deck's planks, laid lengthwise with a dark gap between.
  for (let i = 0; i < 7; i++) b.box(MID, -1.11 + i * 0.37, deck - 0.02, LEN - 0.2, 0.32, 0.08, 0.02, i % 2 ? WOOD : mat([0.55, 0.39, 0.24], 0.08));
  for (const x of [-2.6, -6, -9.4]) b.box(x, 0, deck + 0.01, 0.12, 2.5, 0.05, 0.01, WOOD_D);
  // The headboard.
  b.box(RIG.nose - 0.08, 0, deck + 0.62, 0.12, 2.6, 1.3, 0.04, ALU);
  for (const y of [-0.9, -0.3, 0.3, 0.9]) b.box(RIG.nose - 0.17, y, deck + 0.6, 0.06, 0.08, 1.2, 0.02, STEEL);
  if (loaded) {
    // Pipe in front, in two layers on its blocks.
    for (let k = 0; k < 6; k++) b.cylinder(-1.35, -1.0 + k * 0.4, deck + 0.34, "x", 0.2, 3.6, 12, 0.03, PIPE, DARK);
    for (let k = 0; k < 5; k++) b.cylinder(-1.35, -0.8 + k * 0.4, deck + 0.68, "x", 0.2, 3.6, 12, 0.03, PIPE, DARK);
    for (const x of [-2.7, 0]) b.box(x, 0, deck + 0.09, 0.16, 2.4, 0.1, 0.02, WOOD_D);
    // Two bundles of lumber behind it, board by board.
    for (const x of [-5.25, -9.05]) {
      for (let k = 0; k < 6; k++) {
        const j = (k + (x < -8 ? 1 : 0)) % 3;
        b.box(x, -1.02 + k * 0.41, deck + 0.42, 3.5, 0.38, 0.6, 0.03, LUMBER[j]!);
        b.box(x + (k % 2 ? 0.05 : -0.04), -1.02 + k * 0.41, deck + 1.02, 3.42, 0.38, 0.58, 0.03, LUMBER[(j + 1) % 3]!);
      }
      for (const d of [-1.2, 1.2]) b.box(x + d, 0, deck + 0.07, 0.14, 2.5, 0.1, 0.02, WOOD_D);
    }
    // The straps, over the top and down to the rails.
    const strap = (x: number, h: number, w: number): void => {
      b.box(x, 0, deck + h, 0.11, 2 * w, 0.045, 0.015, STRAP);
      for (const s of [-1, 1]) b.box(x, s * w, deck + h / 2, 0.11, 0.045, h, 0.015, STRAP);
    };
    for (const x of [-0.35, -2.35]) strap(x, 0.9, 1.24);
    for (const x of [-4.1, -6.4, -7.9, -10.2]) strap(x, 1.35, 1.27);
  }
  return b.mesh();
}

/** The parts the baker draws. */
export type Part = "frame" | "cab" | "van" | "reefer" | "flatbed" | "flatbedLoaded";
const BUILD: Record<Part, () => Mesh> = { frame: tractorFrame, cab: tractorCab, van: vanTrailer, reefer: reeferTrailer, flatbed: () => flatbedTrailer(false), flatbedLoaded: () => flatbedTrailer(true) };
export const PARTS = Object.keys(BUILD) as Part[];
const built = new Map<Part, Mesh>();
/** Every part is drawn this much wider than it's built, so the unit holds its own on a busy map at fifty pixels long. */
const WIDER = 1.13;
/** Whether a part has been built already: the map builds one a frame. */
export const partBuilt = (p: Part): boolean => built.has(p);
export function partMesh(p: Part): Mesh {
  let m = built.get(p);
  if (!m) built.set(p, (m = widen(BUILD[p](), WIDER)));
  return m;
}
/** The trailer drawn behind a truck: the flatbed's deck is bare unless the truck is carrying its load. */
export const trailerPart = (eq: Equipment, loaded: boolean): Part => (eq === "flatbed" && loaded ? "flatbedLoaded" : eq);

import type { Equipment } from "@lanes/config";
import { leanOf, Renderer, SHADOW, type Shot, type View } from "./gl.js";
import { cellOf, HEADINGS, TAU, turn, type Pose } from "./heading.js";
import type { Mesh, V3 } from "./mesh.js";
import { partBuilt, partMesh, PARTS, RIG, trailerPart, type Part } from "./models.js";

/**
 * The baker: each part of a truck drawn once at every heading into a canvas of its own (an atlas), at the size the map draws it,
 * and kept. The map then takes cells from the atlases with drawImage, as it takes any sprite. Where the page can't have WebGL
 * every call here answers no, and the map draws its older markers (mapview.ts).
 */

/** The camera the map's trucks are drawn with: "tilt" leans it so a strip of the near side shows, "down" looks straight down. */
export const MAP_VIEW: View = "tilt";

export type Owner = "mine" | "other" | "ai";
/** The three kinds of truck by their paint: yours the cyan, another player's the lime, the game's own companies' the grey. */
export const PAINTS: Record<Owner, V3> = { mine: [0.1, 0.78, 0.9], other: [0.68, 0.93, 0.16], ai: [0.52, 0.58, 0.68] };

/**
 * Two looks for the owner to compare, both off.
 * PIXEL_LOOK: how many of the canvas's pixels one pixel of a truck takes (1: the map's own size; 2: twice as coarse); 0 is off.
 * On, the pieces are baked at that size with hard edges and drawn at whole pixels with no smoothing and no turn of what is left
 * between two headings, as the painted ground is.
 */
export const PIXEL_LOOK: number = 0;
/**
 * PAINT_BY_COMPANY: another player's tractors take one of COMPANY_PAINTS by the company's id, in place of the one lime. Yours
 * stay cyan and the game's own companies' grey, and no company's paint is near either; the trailers are as they were.
 */
export const PAINT_BY_COMPANY: boolean = false;
/** Red, orange, yellow, the lime, forest green, pink, violet, brown. */
export const COMPANY_PAINTS: readonly V3[] = [[0.86, 0.13, 0.12], [0.98, 0.5, 0.07], [0.98, 0.83, 0.14], [0.68, 0.93, 0.16], [0.09, 0.45, 0.2], [0.98, 0.42, 0.66], [0.52, 0.24, 0.8], [0.45, 0.27, 0.15]];
/** A truck's paint: its kind's, or one of the companies' colours by its place in COMPANY_PAINTS. */
export type Paint = Owner | number;
export const companyPaint = (companyId: number, on = PAINT_BY_COMPANY): Paint => (on ? companyId % COMPANY_PAINTS.length : "other");
/** How bright a company's paint is at night at the least (0 to 1, as the eye weighs its red, green and blue). */
const NIGHT_LUMA = 0.46;
export const luma = (c: V3): number => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
/** The colour a paint is baked in. After dark a deep company paint (brown, violet, green, red) is the same colour brighter, and paler only where that falls short. */
export function paintColour(p: Paint, night = false): V3 {
  if (typeof p !== "number") return PAINTS[p];
  const c = COMPANY_PAINTS[p]!;
  if (!night || luma(c) >= NIGHT_LUMA) return c;
  const k = Math.min(NIGHT_LUMA / luma(c), 1 / Math.max(...c));
  const up = Math.max(0, (NIGHT_LUMA - k * luma(c)) / (1 - k * luma(c)));
  const lift = (x: number): number => k * x + (1 - k * x) * up;
  return [lift(c[0]), lift(c[1]), lift(c[2])];
}

/** How big the canvas may get across; a part whose cells need more rows grows downward. */
const ATLAS_W = 2048;

/** The dark line round every truck, in the canvas's pixels, finer pixels taking more: it parts a white roof from snow and a lime cab from grass. */
const line = (): number => 0.85 * Math.max(1, 0.7 * ((typeof window !== "undefined" && window.devicePixelRatio) || 1));

export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The pin's place in the cell. */
  px: number;
  py: number;
}

/** A part's cell at a heading: as small as holds the part with its shadow, in whole pixels, the pin at a whole pixel. */
export function cellSize(meshes: readonly Mesh[], shadow: readonly Mesh[], heading: number, scale: number, view: View): { w: number; h: number; px: number; py: number } {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  const lean = leanOf(view);
  let x0 = 0;
  let y0 = 0;
  let x1 = 0;
  let y1 = 0;
  const put = (m: Mesh, dx: number, dy: number, room: number): void => {
    for (const x of [m.min[0], m.max[0]]) for (const y of [m.min[1], m.max[1]]) for (const z of [m.min[2], m.max[2]]) {
      const X = (x * c - y * s + z * dx) * scale;
      const Y = (x * s + y * c + z * dy) * scale;
      x0 = Math.min(x0, X - room);
      y0 = Math.min(y0, Y - room);
      x1 = Math.max(x1, X + room);
      y1 = Math.max(y1, Y + room);
    }
  };
  for (const m of meshes) put(m, 0, -lean, 2);
  for (const m of shadow) {
    put(m, SHADOW[0], SHADOW[1], 1 + 0.45 * scale);
    put(m, 0, 0, 1 + 0.45 * scale);
  }
  const px = Math.ceil(-x0);
  const py = Math.ceil(-y0);
  return { w: px + Math.ceil(x1), h: py + Math.ceil(y1), px, py };
}

/** Sets cells in rows across a canvas, each a clear pixel from the next. */
export function packCells(sizes: readonly { w: number; h: number; px: number; py: number }[], width: number): { cells: Cell[]; w: number; h: number } {
  const cells: Cell[] = [];
  let x = 1;
  let y = 1;
  let row = 0;
  let w = 0;
  for (const s of sizes) {
    if (x > 1 && x + s.w + 1 > width) {
      x = 1;
      y += row + 1;
      row = 0;
    }
    cells.push({ x, y, ...s });
    x += s.w + 1;
    w = Math.max(w, x);
    row = Math.max(row, s.h);
  }
  return { cells, w, h: y + row + 1 };
}

interface Atlas {
  /** What it is a picture of, whatever its size (kindOf). */
  kind: number;
  canvas: HTMLCanvasElement;
  cells: Cell[];
  /** The size it was baked for, and the pixels a metre it was baked at. */
  rest: number;
  scale: number;
  used: number;
}

let renderer: Renderer | null | undefined;
let atlases = new Map<number, Atlas>();
let clock = 0;
/** The pixels of atlas kept, some 100 MB: every piece a busy map wants at dusk, day and night both. The longest unused go first. */
const KEEP_PX = 26e6;
/** What every bake so far has taken, for the console and the art check. */
export const bakes = { count: 0, ms: 0, pixels: 0 };

/** The page has no 3D, or lost it, or was too slow at it: the older markers, until it tries again (rigFrame) or is loaded anew. */
let off = false;
/** After a slow start, or none at all, the 3D is tried again by itself this long after each time it was given up (ms); then no more. */
export const AGAIN_MS = [30_000, 240_000] as const;
let again = 0;
let againAt = Infinity;
/** The renderer whose 3D the browser took away: when it gives it back, the trucks come back with it. A page that keeps losing it stops asking. */
let gone: Renderer | null = null;
let losses = 0;
const LOSSES = 5;
/** The page says when a frame begins (rigFrame), so nothing is baked but there, a little at a time. */
let framed = false;

/** Whether the page can draw the 3D trucks: the art check's and the tests' question, which sets the renderer up at once. */
export function rigsReady(): boolean {
  if (off) return false;
  if (renderer === undefined) renderer = Renderer.make();
  return renderer && !renderer.lost ? true : giveUp();
}
function giveUp(): false {
  off = true;
  if (renderer?.lost) {
    gone = ++losses <= LOSSES ? renderer : null;
    againAt = Infinity;
  } else {
    renderer?.free();
    againAt = again < AGAIN_MS.length ? performance.now() + AGAIN_MS[again]! : Infinity;
  }
  renderer = null;
  atlases = new Map();
  wanted = new Map();
  job = null;
  return false;
}
/** Forgets the renderer and every atlas (the tests, the art check). */
export function resetRigs(): void {
  renderer = undefined;
  atlases = new Map();
  wanted = new Map();
  job = null;
  off = framed = false;
  trial = { at: -1, few: Infinity, many: Infinity, area: 0 };
  tries = pause = again = losses = 0;
  againAt = Infinity;
  gone = null;
  perShot = 0;
}

/** A baked thing: one part, or a whole rig standing straight, in one picture. */
type Piece = Part | `rig:${Part}`;
const PIECES: Piece[] = [...PARTS, ...PARTS.map((p): Piece => `rig:${p}`)];
const OWNERS: Owner[] = ["mine", "other", "ai"];
const PAINT_N = OWNERS.length + COMPANY_PAINTS.length;
const paintAt = (p: Paint): number => (typeof p === "number" ? OWNERS.length + p : OWNERS.indexOf(p));
const PIECE_AT = new Map(PIECES.map((p, i) => [p, i]));
/** The kind of picture as a number, and its size: together an atlas's key, cheap enough to look up for every truck of every frame. */
const kindOf = (piece: Piece, owner: Paint, night: boolean, view: View, headings: number): number => {
  const painted = piece === "cab" || piece.startsWith("rig:");
  return (((PIECE_AT.get(piece)! * PAINT_N + (painted ? paintAt(owner) : 0)) * 2 + (night ? 1 : 0)) * 2 + (view === "tilt" ? 1 : 0)) * 1024 + headings;
};
const SIZES = 1e6;
const keyOf = (kind: number, rest: number): number => kind * SIZES + Math.round(rest * 1000);
const bodyOf = (piece: Piece): { body: Mesh[]; shadow: Mesh[] } => {
  if (piece.startsWith("rig:")) {
    const all = [partMesh("frame"), partMesh("cab"), partMesh(piece.slice(4) as Part)];
    return { body: all, shadow: all };
  }
  const part = piece as Part;
  const m = partMesh(part);
  // The cab's shadow lies on the ground with the frame's; the cab's own cell has none, since it may be drawn over the trailer.
  return part === "cab" ? { body: [m], shadow: [] } : part === "frame" ? { body: [m], shadow: [m, partMesh("cab")] } : { body: [m], shadow: [m] };
};

// --- Baking a little at a time ---------------------------------------------------------------

interface Want {
  piece: Piece;
  paint: Paint;
  rest: number;
  night: boolean;
  view: View;
  /** Its turn: 0 yours, 1 what turns a marker into a truck, 2 the right size for a stand-in, 3 a straight rig in one picture, which only saves time. */
  turn: 0 | 1 | 2 | 3;
}
interface Job {
  key: number;
  kind: number;
  rest: number;
  scale: number;
  sheet: { cells: Cell[]; w: number; h: number };
  shots: Shot[];
  /** The headings drawn so far. */
  at: number;
  /** A cell's pixels, the mean: what a heading costs goes by it. */
  area: number;
}
/** The pieces the last frame's trucks asked for and didn't get, and the one being baked. */
let wanted = new Map<number, Want>();
let job: Job | null = null;
/** What one frame may spend on a bake, in milliseconds, near enough: a truck's ninety-six headings are spread over as many frames as that takes. */
const SLICE_MS = 4;
/** The first piece is timed: over this for all its headings (ms), twice, the device is too slow at 3D and the page keeps its markers. */
export const SLOW_MS = 40;
/**
 * The first piece's trial: after two headings that set the card up, slices of a few headings and of three times as many, twice
 * each. What the larger costs over the smaller is the headings' own; the rest is waiting for the card, which a bake doesn't do.
 */
const TRIAL = [4, 12, 4, 12];
let trial = { at: -1, few: Infinity, many: Infinity, area: 0 };
/** A machine busy with something else for a moment looks slow too, so a slow trial is run once more, a second or so of frames later. */
const TRIES = 2;
const PAUSE_FRAMES = 60;
let tries = 0;
let pause = 0;
/** What a heading took in the first piece (ms); 0 until it's done. */
let perShot = 0;

/**
 * A new frame of the map. It does one small step toward the pieces the last frame wanted (the renderer set up, a model built,
 * some headings of one piece drawn), and says whether the 3D trucks are to be asked for: false where the page has no 3D, has
 * lost it, or was slow over its first piece twice. A slow start, or none, is tried again after AGAIN_MS, twice; a 3D that was lost
 * is taken up again as soon as the browser gives it back.
 */
export function rigFrame(): boolean {
  framed = true;
  if (off && !comeBack()) return false;
  if (renderer === undefined) {
    renderer = Renderer.make();
    return renderer ? false : giveUp();
  }
  if (!renderer || renderer.lost) return giveUp();
  const due = wanted;
  wanted = new Map();
  try {
    bakeStep(renderer, due);
  } catch {
    return giveUp();
  }
  return !off;
}

/** Whether the page may have its 3D again: this frame sets the renderer up, and the trucks follow as their pieces are baked. */
function comeBack(): boolean {
  if (gone) {
    if (gone.lost) return false;
    // What was set up on the card went with it; what the last trial found of its pace still holds.
    renderer = Renderer.make(gone.canvas);
    gone = null;
    if (!renderer) return giveUp();
  } else {
    if (performance.now() < againAt) return false;
    again++;
    againAt = Infinity;
    renderer = undefined;
    perShot = 0;
  }
  if (!perShot) trial = { at: -1, few: Infinity, many: Infinity, area: 0 };
  tries = pause = 0;
  off = false;
  return true;
}

const partsOf = (piece: Piece): Part[] => (piece.startsWith("rig:") ? ["frame", "cab", piece.slice(4) as Part] : piece === "frame" ? ["frame", "cab"] : [piece as Part]);

function layOut(key: number, kind: number, want: Want, headings: number): Job {
  const { body, shadow } = bodyOf(want.piece);
  const { rest, night, view } = want;
  const scale = bakeScale(rest);
  const angles = Array.from({ length: headings }, (_, i) => (i * TAU) / headings);
  const sheet = packCells(angles.map((a) => cellSize(body, shadow, a, scale, view)), ATLAS_W);
  const paint = paintColour(want.paint, want.night);
  const edge = PIXEL_LOOK > 0 ? 1 : (line() * scale) / rest;
  const shots = sheet.cells.map((c, i): Shot => ({ body, shadow, heading: angles[i]!, scale, x: c.x, y: c.y, w: c.w, h: c.h, px: c.px, py: c.py, paint, night, view, line: edge, hard: PIXEL_LOOK > 0 }));
  return { key, kind, rest, scale, sheet, shots, at: 0, area: sheet.cells.reduce((t, c) => t + c.w * c.h, 0) / headings };
}

/** The finished sheet copied out of the renderer and kept. */
function keep(r: Renderer, j: Job): Atlas {
  const canvas = document.createElement("canvas");
  canvas.width = j.sheet.w;
  canvas.height = j.sheet.h;
  canvas.getContext("2d")!.drawImage(r.canvas, 0, 0);
  const a: Atlas = { kind: j.kind, canvas, cells: j.sheet.cells, rest: j.rest, scale: j.scale, used: ++clock };
  atlases.set(j.key, a);
  let kept = 0;
  for (const [k, v] of [...atlases].sort((p, q) => q[1].used - p[1].used)) {
    kept += v.canvas.width * v.canvas.height;
    if (kept > KEEP_PX && v !== a) atlases.delete(k);
  }
  bakes.count++;
  bakes.pixels += j.sheet.w * j.sheet.h;
  return a;
}

function bakeStep(r: Renderer, due: Map<number, Want>): void {
  // A piece no truck wants any more (the zoom moved on) is dropped half done.
  if (job && !due.has(job.key)) job = null;
  if (!job) {
    let next: [number, Want] | null = null;
    for (const w of due) if (!next || w[1].turn < next[1].turn) next = w;
    if (!next) return;
    const raw = partsOf(next[1].piece).find((p) => !partBuilt(p));
    if (raw) return void partMesh(raw);
    job = layOut(next[0], kindOf(next[1].piece, next[1].paint, next[1].night, next[1].view, HEADINGS), next[1], HEADINGS);
    return;
  }
  const j = job;
  const draw = (n: number): number => {
    const t0 = performance.now();
    r.draw(j.shots.slice(j.at, j.at + n), j.sheet.w, j.sheet.h, j.at > 0);
    j.at = Math.min(j.shots.length, j.at + n);
    return performance.now() - t0;
  };
  if (pause > 0) {
    pause--;
    return;
  }
  if (perShot > 0) bakes.ms += draw(Math.max(2, Math.floor(SLICE_MS / (perShot * (0.6 + (0.4 * j.area) / trial.area)))));
  else if (trial.at < 0) {
    // The first two set the shaders and the models up on the card, which no later one waits for.
    draw(2);
    r.finish();
    trial.at = 0;
  } else {
    const n = TRIAL[trial.at++]!;
    const t0 = performance.now();
    draw(n);
    r.finish();
    const took = performance.now() - t0;
    if (n === TRIAL[0]) trial.few = Math.min(trial.few, took);
    else trial.many = Math.min(trial.many, took);
    if (trial.at === TRIAL.length) {
      // A clock that ran up as it went can make the many look cheaper than the few: a third of their plain mean is the least.
      perShot = Math.max(0.01, (trial.many - trial.few) / (TRIAL[1]! - TRIAL[0]!), (0.33 * trial.many) / TRIAL[1]!);
      trial.area = j.area;
    }
    // So slow over the few that no more need be tried, or too slow by the sum.
    if (trial.few > SLOW_MS / 2 || perShot * HEADINGS > SLOW_MS) {
      if (++tries >= TRIES) return void giveUp();
      trial = { at: -1, few: Infinity, many: Infinity, area: 0 };
      perShot = 0;
      pause = PAUSE_FRAMES;
    }
  }
  if (r.lost) return void giveUp();
  if (j.at < j.shots.length) return;
  keep(r, j);
  job = null;
}

/** The same picture at the size nearest the one asked for, to draw with until that one's turn comes. */
function standIn(kind: number, rest: number): Atlas | null {
  let best: Atlas | null = null;
  for (const a of atlases.values()) if (a.kind === kind && (!best || Math.abs(Math.log(a.rest / rest)) < Math.abs(Math.log(best.rest / rest)))) best = a;
  if (best) best.used = ++clock;
  return best;
}

/**
 * One piece at every heading, for a truck drawn at `rest` pixels a metre; null where there is none. On a page that says when a
 * frame begins, one not baked yet is asked for and the same piece at another size, if there is one, stands in; elsewhere (the
 * art check) it is baked here and now.
 */
export function atlasOf(piece: Piece, paint: Paint, rest: number, night: boolean, view: View = MAP_VIEW, headings = HEADINGS): Atlas | null {
  if (off) return null;
  const kind = kindOf(piece, paint, night, view, headings);
  const key = keyOf(kind, rest);
  const got = atlases.get(key);
  if (got) {
    got.used = ++clock;
    return got;
  }
  if (framed) {
    const near = standIn(kind, rest);
    if (!wanted.has(key)) wanted.set(key, { piece, paint, rest, night, view, turn: piece.startsWith("rig:") ? 3 : near ? 2 : paint === "mine" ? 0 : 1 });
    return near;
  }
  if (!rigsReady()) return null;
  const t0 = performance.now();
  try {
    const j = layOut(key, kind, { piece, paint, rest, night, view, turn: 0 }, headings);
    renderer!.draw(j.shots, j.sheet.w, j.sheet.h);
    const a = keep(renderer!, j);
    bakes.ms += performance.now() - t0;
    return a;
  } catch {
    giveUp();
    return null;
  }
}

/**
 * The size a truck is baked at for one drawn at `rest` pixels a metre: up to twice over, so that a cell turned and set between
 * pixels still draws crisp on a plain screen; less on a phone's, whose pixels are finer and whose atlases would be large.
 */
export const bakeScale = (rest: number, pixel = PIXEL_LOOK): number => (pixel > 0 ? rest / pixel : rest * Math.max(1, Math.min(2, 8 / rest)));

export interface RigLook {
  owner: Paint;
  trailer: Equipment;
  /** Whether the truck is carrying its load (a flatbed's deck is bare without one). */
  loaded: boolean;
  /** Pixels a metre on the canvas now, and the size the zoom rests at, which is what it is baked for. */
  scale: number;
  rest: number;
  /** Darkness at the truck, 0 to 1. */
  dark: number;
  /** Its headlights and tail lamps are lit. */
  lamps: boolean;
  view?: View;
}

/** Draws one part with its pin at the origin of the context's transform (already at the pin and scaled). */
function drawPart(ctx: CanvasRenderingContext2D, a: Atlas, angle: number, X: number, Y: number, scale: number): void {
  const { i, rest } = cellOf(angle, a.cells.length);
  const c = a.cells[i]!;
  // The cell nearest the angle, turned by what is left over, so a turning truck never steps from one cell to the next.
  const k = scale / a.scale;
  if (PIXEL_LOOK > 0) {
    ctx.setTransform(k, 0, 0, k, Math.round(X / PIXEL_LOOK) * PIXEL_LOOK, Math.round(Y / PIXEL_LOOK) * PIXEL_LOOK);
    ctx.drawImage(a.canvas, c.x, c.y, c.w, c.h, -c.px, -c.py, c.w, c.h);
    return;
  }
  const cos = Math.cos(rest) * k;
  const sin = Math.sin(rest) * k;
  ctx.setTransform(cos, sin, -sin, cos, X, Y);
  ctx.drawImage(a.canvas, c.x, c.y, c.w, c.h, -c.px, -c.py, c.w, c.h);
}

/** Where the coupling's pin stands for a truck whose point is (X, Y): ahead of its middle, the way the trailer faces. */
export const pinAt = (X: number, Y: number, pose: Pose, scale: number): [number, number] => [X + ((pose.off?.[0] ?? 0) - RIG.middle * Math.cos(pose.box)) * scale, Y + ((pose.off?.[1] ?? 0) - RIG.middle * Math.sin(pose.box)) * scale];

/** The cab goes over the trailer's nose when it is the nearer of the two to the camera: when the truck comes down the screen. */
export const cabLast = (pose: Pose): boolean => Math.sin(pose.box + turn(pose.box, pose.cab) / 2) >= 0;

/**
 * Draws a whole truck, its middle on (X, Y). False where the page can't: nothing is drawn, and the caller draws what it always
 * has. The context's transform is reset; its alpha is kept.
 */
export function drawRig(ctx: CanvasRenderingContext2D, X: number, Y: number, pose: Pose, look: RigLook): boolean {
  const view = look.view ?? MAP_VIEW;
  const tr = trailerPart(look.trailer, look.loaded);
  // Among the others' many trucks one standing straight, or as good as (its tail within a third of a pixel of it), is one picture.
  const straight = (look.owner === "other" || look.owner === "ai") && Math.abs(turn(pose.box, pose.cab)) * -RIG.tail * look.rest < 0.35;
  const parts = (night: boolean): Atlas[] | null => {
    // One picture of the whole rig where there is one; else, and until there is, its three parts.
    const one = straight ? atlasOf(`rig:${tr}`, look.owner, look.rest, night, view) : null;
    if (one) return [one];
    const got: Atlas[] = [];
    let whole = true;
    // Every part missing is asked for, not the first alone.
    for (const piece of ["frame", "cab", tr] as const) {
      const a = atlasOf(piece, look.owner, look.rest, night, view);
      if (a) got.push(a);
      else whole = false;
    }
    return whole ? got : null;
  };
  // The night's pictures are made as the first trucks drive into the dark, a little a frame; until then the day's serve, where
  // there are any.
  const night = look.dark > 0.02 ? parts(true) : null;
  const day = look.dark < 0.98 ? parts(false) : null;
  if (!day && !night) return false;
  const alpha = ctx.globalAlpha;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = PIXEL_LOOK === 0;
  // Each pixel the mean of the four about it: with the cells at up to twice the size that is the whole of the averaging needed.
  ctx.imageSmoothingQuality = "low";
  const [px, py] = pinAt(X, Y, pose, look.scale);
  const lit = look.lamps && look.dark > 0.05;
  // The doors face away from a leaning camera as the truck comes down the screen: their glow is behind the trailer then.
  const away = view === "tilt" && Math.sin(pose.box) > 0.05;
  if (lit) beam(ctx, px, py, pose, look.scale, alpha * look.dark);
  if (lit && away) tails(ctx, px, py, pose, look.scale, alpha * look.dark, view);
  const last = cabLast(pose);
  const put = ([frame, cab, box]: Atlas[]): void => {
    if (!cab || !box) return drawPart(ctx, frame!, pose.box, px, py, look.scale);
    drawPart(ctx, frame!, pose.cab, px, py, look.scale);
    if (last) drawPart(ctx, box, pose.box, px, py, look.scale);
    drawPart(ctx, cab, pose.cab, px, py, look.scale);
    if (!last) drawPart(ctx, box, pose.box, px, py, look.scale);
  };
  if (day) put(day);
  if (night) {
    // At dusk the night's picture comes in over the day's.
    if (day) ctx.globalAlpha = alpha * look.dark;
    put(night);
    ctx.globalAlpha = alpha;
  }
  if (lit && !away) tails(ctx, px, py, pose, look.scale, alpha * look.dark, view);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}

// --- Lamps after dark: two pictures made once, laid over the map ------------------------------

let beamCv: HTMLCanvasElement | null = null;
let glowCv: HTMLCanvasElement | null = null;
const BEAM_W = 160;
const BEAM_H = 112;
/** The headlights' throw: a soft cone, bright at the lamps and gone at its end, worked out once, a pixel at a time. */
function beamPic(): HTMLCanvasElement {
  if (beamCv) return beamCv;
  const cv = document.createElement("canvas");
  cv.width = BEAM_W;
  cv.height = BEAM_H;
  const g = cv.getContext("2d")!;
  const im = g.createImageData(BEAM_W, BEAM_H);
  for (let y = 0; y < BEAM_H; y++)
    for (let x = 0; x < BEAM_W; x++) {
      const u = (x + 0.5) / BEAM_W;
      let a = 0;
      // Two lamps, each a cone that widens as it goes.
      for (const s of [-1, 1]) {
        const v = (y + 0.5 - BEAM_H / 2) / (BEAM_H / 2) - s * (0.1 + 0.16 * u);
        const half = 0.12 + 0.55 * u;
        a += Math.exp(-2.6 * (v / half) ** 2) * (1 - u) ** 1.5 * Math.min(1, u / 0.03);
      }
      const i = (y * BEAM_W + x) * 4;
      im.data[i] = 255;
      im.data[i + 1] = 232;
      im.data[i + 2] = 176;
      im.data[i + 3] = Math.round(255 * Math.min(1, 0.5 * a));
    }
  g.putImageData(im, 0, 0);
  return (beamCv = cv);
}
function glowPic(): HTMLCanvasElement {
  if (glowCv) return glowCv;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 48;
  const g = cv.getContext("2d")!;
  const r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
  r.addColorStop(0, "rgba(255,96,64,0.95)");
  r.addColorStop(0.3, "rgba(255,46,34,0.42)");
  r.addColorStop(1, "rgba(255,30,30,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 48, 48);
  return (glowCv = cv);
}
/** The headlights on the road ahead of the bumper, under the truck. */
function beam(ctx: CanvasRenderingContext2D, px: number, py: number, pose: Pose, scale: number, a: number): void {
  const c = Math.cos(pose.cab) * scale;
  const s = Math.sin(pose.cab) * scale;
  const was = ctx.globalAlpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = a;
  ctx.setTransform(c, s, -s, c, px, py);
  ctx.drawImage(beamPic(), RIG.front - 0.35, -6.2, 16, 12.4);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = was;
}
/** The red of the two tail lamps, over the truck's back corners. */
function tails(ctx: CanvasRenderingContext2D, px: number, py: number, pose: Pose, scale: number, a: number, view: View): void {
  const c = Math.cos(pose.box) * scale;
  const s = Math.sin(pose.box) * scale;
  const was = ctx.globalAlpha;
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = a;
  // The lamps stand a metre and more up.
  ctx.setTransform(c, s, -s, c, px, py - 1.17 * leanOf(view) * scale);
  for (const y of [-1.27, 1.27]) ctx.drawImage(glowPic(), RIG.tail - 1.35, y - 1.3, 2.6, 2.6);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = was;
}

/** One part alone at a heading, its pin on (X, Y): the art check's. The tractor's two parts are "tractor". */
export function drawAlone(ctx: CanvasRenderingContext2D, what: Part | "tractor", owner: Paint, heading: number, X: number, Y: number, rest: number, night: boolean, view: View, headings = HEADINGS): boolean {
  for (const part of what === "tractor" ? (["frame", "cab"] as const) : [what]) {
    const a = atlasOf(part, owner, rest, night, view, headings);
    if (!a) return false;
    ctx.imageSmoothingEnabled = true;
    drawPart(ctx, a, heading, X, Y, rest);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  return true;
}

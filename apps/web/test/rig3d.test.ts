import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { economyConfig } from "@lanes/config";
import { buildNetwork, hubs } from "@lanes/data";
import { DIRS, fitProjection, headingDir, truckMarkers } from "../src/map.js";
import { AGAIN_MS, atlasOf, bakeScale, cabLast, cellSize, COMPANY_PAINTS, companyPaint, drawRig, luma, packCells, paintColour, PAINT_BY_COMPANY, PAINTS, pinAt, PIXEL_LOOK, resetRigs, rigFrame, rigsReady, SLOW_MS } from "../src/rig3d/bake.js";
import { cellOf, HEADINGS, MAX_BEND, MAX_OFF, poseAlong, roadAbout, TAU, turn, wrap } from "../src/rig3d/heading.js";
import { Builder, roundRing, STRIDE, widen, type Material, type Mesh } from "../src/rig3d/mesh.js";
import { partMesh, PARTS, RIG, trailerPart } from "../src/rig3d/models.js";
import { axes, bayAngle, lotOf, overlap, park, rank, SPOTS, spotAt } from "../src/rig3d/parking.js";

/**
 * Round t3d1, the map's 3D trucks: the solids are closed and properly lit, a truck faces just the way its road runs with the
 * trailer a length behind, the baked cells hold every heading, and a page with no WebGL draws the markers it always has.
 */
const here = dirname(fileURLToPath(import.meta.url));
const src = (...p: string[]): string => readFileSync(join(here, "..", "src", ...p), "utf8");
const M: Material = { color: [1, 1, 1], gloss: 0, paint: 0, glow: 0 };

type P = [number, number, number];
const corners = (m: Mesh): { p: P; n: P }[] => Array.from({ length: m.data.length / STRIDE }, (_, i) => ({ p: [...m.data.slice(i * STRIDE, i * STRIDE + 3)] as P, n: [...m.data.slice(i * STRIDE + 3, i * STRIDE + 6)] as P }));

/** What is wrong with a mesh: open edges, normals that aren't units or face inward, triangles with no area. */
function faults(m: Mesh): { open: number; unit: number; inward: number; empty: number; volume: number } {
  const c = corners(m);
  const key = (p: P): string => p.map((x) => Math.round(x * 2e3)).join(",");
  const edges = new Map<string, number>();
  let unit = 0;
  let inward = 0;
  let empty = 0;
  let volume = 0;
  for (let i = 0; i < c.length; i += 3) {
    const t = [c[i]!, c[i + 1]!, c[i + 2]!];
    const [a, b, d] = t.map((q) => q.p) as [P, P, P];
    const u = b.map((x, k) => x - a[k]!);
    const v = d.map((x, k) => x - a[k]!);
    const g: P = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    if (Math.hypot(...g) < 1e-9) empty++;
    volume += (a[0] * g[0] + a[1] * g[1] + a[2] * g[2]) / 6;
    for (let k = 0; k < 3; k++) {
      const n = t[k]!.n;
      if (Math.abs(Math.hypot(...n) - 1) > 1e-4) unit++;
      if (n[0] * g[0] + n[1] * g[1] + n[2] * g[2] <= 0) inward++;
      const [p, q] = [key(t[k]!.p), key(t[(k + 1) % 3]!.p)];
      if (p === q) continue;
      // Each edge is walked once each way by the two triangles that share it.
      edges.set(`${p}|${q}`, (edges.get(`${p}|${q}`) ?? 0) + 1);
      edges.set(`${q}|${p}`, (edges.get(`${q}|${p}`) ?? 0) - 1);
    }
  }
  return { open: [...edges.values()].filter((n) => n !== 0).length, unit, inward, empty, volume };
}

describe("the solids", () => {
  it("a box, a cylinder along each axis and a loft are closed, face outward, and have the volume they should", () => {
    const box = faults(new Builder().box(1, 2, 3, 2, 3, 4, 0.1, M).mesh());
    expect(box).toMatchObject({ open: 0, unit: 0, inward: 0, empty: 0 });
    expect(box.volume).toBeGreaterThan(23.5);
    expect(box.volume).toBeLessThan(24);
    expect(faults(new Builder().box(0, 0, 0, 1, 1, 1, 0, M).mesh()).volume).toBeCloseTo(1, 5);
    for (const axis of ["x", "y", "z"] as const) {
      const c = faults(new Builder().cylinder(0, 1, 0, axis, 1, 2, 48, 0.02, M).mesh());
      expect(c, axis).toMatchObject({ open: 0, unit: 0, inward: 0, empty: 0 });
      expect(Math.abs(c.volume - 2 * Math.PI), axis).toBeLessThan(0.1);
    }
    const ring = roundRing(2, 0, 1, 0.2);
    const l = faults(new Builder().loft([{ x: 0, ring }, { x: 3, ring }], M).mesh());
    expect(l).toMatchObject({ open: 0, unit: 0, inward: 0, empty: 0 });
    expect(Math.abs(l.volume - 6)).toBeLessThan(0.1);
  });

  it("every part of the trucks is closed, with unit normals facing outward and no empty triangle, before and after widening", () => {
    for (const p of PARTS) {
      const m = partMesh(p);
      expect(m.triangles, p).toBeGreaterThan(500);
      expect(m.triangles, p).toBeLessThan(12_000);
      const f = faults(m);
      expect({ p, open: f.open, unit: f.unit, inward: f.inward, empty: f.empty }).toEqual({ p, open: 0, unit: 0, inward: 0, empty: 0 });
      expect([...m.data].every(Number.isFinite), p).toBe(true);
    }
    const w = widen(new Builder().box(0, 0, 0, 1, 1, 1, 0.1, M).mesh(), 2);
    expect(faults(w)).toMatchObject({ open: 0, unit: 0, inward: 0, empty: 0 });
    expect(w.max[1]).toBeCloseTo(1, 5);
  });

  it("the parts stand where the rig says: on the ground, the trailer clear of the sleeper as it swings", () => {
    for (const p of PARTS) expect(partMesh(p).min[2], p).toBeGreaterThanOrEqual(-0.03);
    expect(partMesh("frame").max[0]).toBeCloseTo(RIG.front, 1);
    expect(partMesh("van").min[0]).toBeCloseTo(RIG.tail, 0);
    // The van's front corner swings about the pin without reaching the sleeper's back; nothing of the frame is as high as its floor.
    expect(RIG.nose).toBeLessThan(RIG.sleeper);
    expect(partMesh("cab").min[0]).toBeGreaterThan(partMesh("van").max[0] - 0.1);
    expect(partMesh("frame").max[2]).toBeLessThan(1.2);
    // The paint is the cab's alone: no trailer and no frame wears it.
    for (const p of PARTS) {
      const painted = Array.from({ length: partMesh(p).data.length / STRIDE }, (_, i) => partMesh(p).data[i * STRIDE + 10]!).some((x) => x > 0);
      expect(painted, p).toBe(p === "cab");
    }
  });

  it("a flatbed is bare without its load; the other two look the same either way", () => {
    expect(trailerPart("flatbed", false)).toBe("flatbed");
    expect(trailerPart("flatbed", true)).toBe("flatbedLoaded");
    expect(trailerPart("van", true)).toBe("van");
    expect(trailerPart("reefer", false)).toBe("reefer");
    expect(partMesh("flatbedLoaded").max[2]).toBeGreaterThan(partMesh("flatbed").max[2]);
  });
});

/** A straight road at an angle, and a circle, a mile to a unit. */
const line = (a: number) => (mi: number): [number, number] => [mi * Math.cos(a), mi * Math.sin(a)];
const circle = (r: number) => (mi: number): [number, number] => [r * Math.cos(mi / r), r * Math.sin(mi / r)];

describe("the heading", () => {
  it("angles wrap, and the turn between two goes the short way", () => {
    expect(wrap(-0.1)).toBeCloseTo(TAU - 0.1, 9);
    expect(turn(0.1, TAU - 0.1)).toBeCloseTo(-0.2, 9);
    expect(turn(TAU - 0.1, 0.1)).toBeCloseTo(0.2, 9);
  });

  it("on a straight road the tractor and the trailer are in line with it, at any angle, and the rig stands on its point", () => {
    for (let i = 0; i < 40; i++) {
      const a = (i * TAU) / 40 + 0.013;
      const p = poseAlong(line(a), 500, 1000, 1, 1);
      expect(Math.abs(turn(a, p.cab))).toBeLessThan(1e-6);
      expect(Math.abs(turn(a, p.box))).toBeLessThan(1e-6);
      expect(Math.hypot(...p.off!)).toBeLessThan(1e-6);
      const [x, y] = pinAt(100, 100, p, 3);
      // The middle of the rig, seen from the pin, is the truck's point.
      expect(x + RIG.middle * 3 * Math.cos(a)).toBeCloseTo(100, 4);
      expect(y + RIG.middle * 3 * Math.sin(a)).toBeCloseTo(100, 4);
    }
  });

  it("in a curve the trailer lags the tractor by the road's turn between them, and the tractor leads the truck's own point", () => {
    const r = 60;
    const p = poseAlong(circle(r), 100, 1000, 1, 1);
    const own = wrap(100 / r + Math.PI / 2);
    const bend = turn(p.box, p.cab);
    // The tractor's chord is centred at half its wheelbase, the trailer's at half its own: the angle between is the arc between.
    expect(bend).toBeCloseTo((RIG.steer / 2 - RIG.axles / 2) / r, 2);
    expect(turn(own, p.cab)).toBeGreaterThan(0);
    expect(turn(own, p.box)).toBeLessThan(0);
    expect(Math.hypot(...p.off!)).toBeLessThanOrEqual(MAX_OFF + 1e-9);
    // Driven the other way round the bend is the other way.
    const back = poseAlong((mi) => circle(r)(1000 - mi), 100, 1000, 1, 1);
    expect(turn(back.box, back.cab)).toBeCloseTo(-bend, 2);
  });

  it("turns smoothly through a sharp corner, never further out of line than a rig can stand", () => {
    const corner = (mi: number): [number, number] => (mi <= 100 ? [mi, 0] : [100, mi - 100]);
    let last = poseAlong(corner, 60, 200, 1, 1);
    let most = 0;
    for (let mi = 60; mi <= 140; mi += 0.05) {
      const p = poseAlong(corner, mi, 200, 1, 1);
      // A twentieth of a metre on: under two degrees, so nothing twitches at the corner's point.
      expect(Math.abs(turn(last.cab, p.cab))).toBeLessThan(0.035);
      expect(Math.abs(turn(last.box, p.box))).toBeLessThan(0.035);
      expect(Math.abs(turn(p.box, p.cab))).toBeLessThanOrEqual(MAX_BEND + 1e-9);
      expect(Math.hypot(p.off![0] - last.off![0], p.off![1] - last.off![1])).toBeLessThan(0.12);
      most = Math.max(most, turn(p.box, p.cab));
      last = p;
    }
    expect(most).toBeGreaterThan(0.6);
    expect(turn(last.cab, Math.PI / 2)).toBeCloseTo(0, 6);
    expect(turn(last.box, Math.PI / 2)).toBeCloseTo(0, 6);
  });

  it("past either end of the road it runs straight on; a road of one point, or a length of nothing, gives a pose all the same", () => {
    for (const mi of [0, 3, 997, 1000]) {
      const p = poseAlong(line(0.7), mi, 1000, 1, 1);
      expect(Math.abs(turn(0.7, p.cab))).toBeLessThan(1e-6);
      expect(Math.abs(turn(0.7, p.box))).toBeLessThan(1e-6);
    }
    const still = poseAlong(() => [5, 5], 3, 10, 1, 1);
    expect([still.cab, still.box, ...still.off!].every(Number.isFinite)).toBe(true);
    // Miles that run longer than the line on the map don't shorten the walk: the point asked for is that far along the line.
    const road = roadAbout((mi) => [mi / 2, 0], 500, 1000, 1, 20, 20, 1);
    expect(road(10)[0]).toBeCloseTo(260, 6);
    expect(road(-10)[0]).toBeCloseTo(240, 6);
    expect(road(0)[0]).toBeCloseTo(250, 6);
  });

  it("a truck coming in to a street that hooks at the end doesn't swing as the hook comes under it", () => {
    const hook = (mi: number): [number, number] => (mi <= 196 ? [mi, 0] : [196, mi - 196]);
    let last = poseAlong(hook, 150, 200, 1, 1);
    for (let mi = 150; mi <= 200; mi += 0.05) {
      const p = poseAlong(hook, mi, 200, 1, 1);
      expect(Math.abs(turn(last.cab, p.cab))).toBeLessThan(0.035);
      expect(Math.abs(turn(last.box, p.box))).toBeLessThan(0.035);
      last = p;
    }
  });

  it("on the game's own roads a truck's heading never jumps", () => {
    const net = buildNetwork(hubs, economyConfig);
    const { project } = fitProjection(1584, 856);
    const at = (name: string): number => net.hubs.findIndex((h) => h.name.startsWith(name));
    const [a, b] = [at("Atlanta"), at("Chicago")];
    const route = net.roads.route(a, b);
    if (!route) throw new Error("no road");
    const point = (mi: number): [number, number] => {
      const [lat, lon] = net.roads.pointAlong(route, mi, net.hubs[a]!, net.hubs[b]!);
      return project(lon, lat);
    };
    // The others' trucks close in, and yours with half the country in view: a rig nine map pixels long, and one of fifty.
    for (const metre of [0.5, 2.8]) {
      let last = poseAlong(point, 60, route.miles, 0.55, metre);
      let worst = 0;
      for (let mi = 60; mi < route.miles - 60; mi += 0.25) {
        const p = poseAlong(point, mi, route.miles, 0.55, metre);
        worst = Math.max(worst, Math.abs(turn(last.cab, p.cab)), Math.abs(turn(last.box, p.box)));
        last = p;
      }
      // A quarter of a mile is some four seconds of the live world's clock: under nine degrees even at a street corner.
      expect(worst, String(metre)).toBeLessThan(0.157);
    }
  }, 60_000);
});

describe("the cells", () => {
  it("the nearest heading is taken and the rest is turned: at most half a step, all the way round", () => {
    expect(HEADINGS).toBeGreaterThanOrEqual(72);
    for (let i = 0; i < 1000; i++) {
      const a = (i / 1000) * 3 * TAU - TAU;
      const { i: cell, rest } = cellOf(a);
      expect(Number.isInteger(cell) && cell >= 0 && cell < HEADINGS).toBe(true);
      expect(Math.abs(rest)).toBeLessThanOrEqual(TAU / HEADINGS / 2 + 1e-9);
      expect(Math.abs(turn((cell * TAU) / HEADINGS + rest, a))).toBeLessThan(1e-9);
    }
    expect(cellOf(TAU - 1e-6).i).toBe(0);
  });

  it("a cell holds its part with the pin inside, and no two cells touch", () => {
    for (const p of PARTS) {
      const m = partMesh(p);
      const sizes = Array.from({ length: HEADINGS }, (_, i) => cellSize([m], [m], (i * TAU) / HEADINGS, 5, "tilt"));
      sizes.forEach((s, i) => {
        const [c, n] = [Math.cos((i * TAU) / HEADINGS), Math.sin((i * TAU) / HEADINGS)];
        for (let k = 0; k < m.data.length; k += STRIDE * 37) {
          const [x, y, z] = [m.data[k]!, m.data[k + 1]!, m.data[k + 2]!];
          const X = s.px + (x * c - y * n) * 5;
          const Y = s.py + (x * n + y * c - z * Math.tan((24 * Math.PI) / 180)) * 5;
          expect(X > 1 && X < s.w - 1 && Y > 1 && Y < s.h - 1).toBe(true);
        }
      });
      const { cells, w, h } = packCells(sizes, 2048);
      expect(w).toBeLessThanOrEqual(2048);
      cells.forEach((a, i) => {
        expect(a.x >= 1 && a.y >= 1 && a.x + a.w < w + 1 && a.y + a.h < h + 1).toBe(true);
        for (const b of cells.slice(i + 1)) expect(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y).toBe(true);
      });
    }
  });

  it("a small truck is baked at up to twice its size, a large one near its own", () => {
    expect(bakeScale(2.8)).toBeCloseTo(5.6, 9);
    expect(bakeScale(6)).toBeCloseTo(8, 9);
    expect(bakeScale(15)).toBe(15);
  });

  it("the cab is drawn over the trailer as the truck comes down the screen, and under it as it goes up", () => {
    expect(cabLast({ cab: Math.PI / 2, box: Math.PI / 2 })).toBe(true);
    expect(cabLast({ cab: -Math.PI / 2, box: -Math.PI / 2 })).toBe(false);
    expect(cabLast({ cab: 0.1, box: TAU - 0.05 })).toBe(true);
  });
});

/** A canvas that keeps what is drawn on it. */
function canvases(webgl: unknown): { made: { width: number; height: number; fills: string[] }[]; restore: () => void } {
  const made: { width: number; height: number; fills: string[] }[] = [];
  vi.stubGlobal("document", {
    createElement: () => {
      const cv = { width: 0, height: 0, fills: [] as string[], getContext: (kind: string) => (kind === "2d" ? ctx : webgl) };
      const ctx = { fillStyle: "", imageSmoothingEnabled: true, fillRect: (...a: number[]) => cv.fills.push(`${ctx.fillStyle} ${a.join(" ")}`), putImageData: (d: { data: Uint8ClampedArray }) => cv.fills.push([...d.data].join(" ")), createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), drawImage: () => cv.fills.push("draw") };
      made.push(cv);
      return cv;
    },
  });
  return { made, restore: () => vi.unstubAllGlobals() };
}

describe("a page with no WebGL", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetRigs();
  });

  it("says so, bakes nothing and draws nothing", () => {
    const pen = { drawImage: vi.fn(), setTransform: vi.fn(), globalAlpha: 0.75 } as unknown as CanvasRenderingContext2D;
    const look = { owner: "mine", trailer: "van", loaded: true, scale: 3, rest: 3, dark: 0.5, lamps: true } as const;
    // No document at all (the engine's tests), then a canvas that gives no WebGL (an old browser).
    for (const doc of [false, true]) {
      resetRigs();
      if (doc) canvases(null);
      expect(rigsReady()).toBe(false);
      expect(atlasOf("van", "mine", 3, false)).toBeNull();
      expect(drawRig(pen, 10, 10, { cab: 0, box: 0 }, look)).toBe(false);
    }
    expect(pen.drawImage).not.toHaveBeenCalled();
    expect(pen.setTransform).not.toHaveBeenCalled();
    expect(pen.globalAlpha).toBe(0.75);
  });

  it("a WebGL that breaks while it's being set up counts as none", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    canvases({ createShader: () => { throw new Error("no"); }, createProgram: () => ({}), VERTEX_SHADER: 1, FRAGMENT_SHADER: 2 });
    expect(rigsReady()).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("the markers are as they were: eight headings of each kind and trailer, and the map draws them when no 3D truck was drawn", () => {
    canvases(null);
    for (const kind of ["mine", "other", "ai"] as const) for (const tr of ["van", "reefer", "flatbed"] as const) expect(truckMarkers(kind, tr, 2)).toHaveLength(DIRS);
    expect([headingDir(1, 0), headingDir(1, 1), headingDir(0, 1), headingDir(-1, 0), headingDir(1, -1)]).toEqual([0, 1, 2, 4, 7]);
    const map = src("mapview.ts");
    // Yours: the 3D truck, else the painted one, else the marker. The others': the 3D truck, else the mark it always had.
    const mine = map.slice(map.indexOf("for (const { t, X, Y, dir, pose, at } of mySpots)"));
    expect(mine.indexOf("const drawn = pose !== null && drawRig(")).toBeGreaterThan(-1);
    expect(mine.indexOf("if (drawn)")).toBeLessThan(mine.indexOf("} else if (painted) {"));
    expect(mine).toContain('truckMarkers("mine", t.trailer, Math.max(u, Math.round(2 * mineM)))[dir]!');
    expect(map).toContain("if (!drawRig(ctx, r.X, r.Y, r.pose,");
    expect(map).toContain("r.draw();");
    expect(map).toContain("const pose = bay ? standing(bay) : solid && semis ? poseOf(t, otherMetre) : null;");
    expect(map).toContain("const solid = rigFrame();");
    expect(map).toContain("const [dx, dy] = [(q[0] - p[0]) * sign, (q[1] - p[1]) * sign];");
    expect(map).toContain("headings.set(t.id, headingDir(dx, dy));");
  });
});

/** A WebGL that answers every call and draws nothing, on a clock that each thing drawn moves on by `cost` ms. */
function fakeGl(cost: { ms: number }, now = { t: 1000 }): { lost: boolean; draws: number; gl: unknown } {
  vi.stubGlobal("performance", { now: () => now.t });
  const state = { lost: false, draws: 0, gl: null as unknown };
  const calls: Record<string, (...a: unknown[]) => unknown> = {
    getParameter: () => 4096,
    isContextLost: () => state.lost,
    drawArrays: () => {
      state.draws++;
      now.t += cost.ms;
    },
  };
  state.gl = new Proxy({}, { get: (_, k: string) => (calls[k] ? calls[k] : k === k.toUpperCase() ? 7 : () => (k.startsWith("check") ? 7 : k.startsWith("get") ? true : {})) });
  canvases(state.gl);
  return state;
}

describe("a device's 3D, tried a little at a time", () => {
  const pen = (): CanvasRenderingContext2D & { drawImage: ReturnType<typeof vi.fn> } => ({ drawImage: vi.fn(), setTransform: vi.fn(), globalAlpha: 1, imageSmoothingEnabled: false }) as never;
  const look = { owner: "mine", trailer: "van", loaded: true, scale: 3, rest: 3, dark: 0, lamps: false } as const;
  const frame = (p: CanvasRenderingContext2D): { on: boolean; drawn: boolean } => {
    const on = rigFrame();
    return { on, drawn: on && drawRig(p, 50, 50, { cab: 0, box: 0 }, look) };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    resetRigs();
  });

  it("a quick one has its trucks after some frames, none of which waited for more than a slice of a bake", () => {
    // A hundredth of a millisecond a call: some five ms a piece.
    const gl = fakeGl({ ms: 0.01 });
    const p = pen();
    let drawnAt = -1;
    let most = 0;
    for (let i = 0; i < 200 && drawnAt < 0; i++) {
      const t0 = performance.now();
      if (frame(p).drawn) drawnAt = i;
      else expect(p.drawImage).not.toHaveBeenCalled();
      most = Math.max(most, performance.now() - t0);
    }
    // Not at once: until its three pieces are there the map is told no, and draws the marker.
    expect(drawnAt).toBeGreaterThan(5);
    expect(most).toBeLessThan(5);
    expect(p.drawImage).toHaveBeenCalledTimes(3);
    // With nothing new to draw, a frame bakes nothing.
    const draws = gl.draws;
    for (let i = 0; i < 5; i++) expect(frame(p).drawn).toBe(true);
    expect(gl.draws).toBe(draws);
  });

  it("a slow one keeps the markers from its first piece on", () => {
    // A tenth of a millisecond a call and more: some seventy ms a piece.
    const cost = { ms: 0.15 };
    const gl = fakeGl(cost);
    const p = pen();
    let offAt = -1;
    const t0 = performance.now();
    for (let i = 0; i < 200 && offAt < 0; i++) if (!frame(p).on && i > 0) offAt = i;
    expect(offAt).toBeGreaterThan(0);
    // Two short trials and no more: less than one whole piece would have taken, for each.
    expect(performance.now() - t0).toBeLessThan(4 * SLOW_MS);
    cost.ms = 0;
    const draws = gl.draws;
    for (let i = 0; i < 20; i++) expect(frame(p)).toEqual({ on: false, drawn: false });
    expect(rigsReady()).toBe(false);
    expect(gl.draws).toBe(draws);
    expect(p.drawImage).not.toHaveBeenCalled();
  });

  it("one busy for a moment has its trial again, and gets its trucks", () => {
    const cost = { ms: 0.6 };
    const gl = fakeGl(cost);
    const p = pen();
    // As slow as can be until the first trial has judged it, then itself again.
    let judged = -1;
    let drawn = -1;
    for (let i = 0; i < 400 && drawn < 0; i++) {
      const before = gl.draws;
      const f = frame(p);
      if (i > 0) expect(f.on).toBe(true);
      if (judged < 0 && before > 0 && gl.draws === before) {
        judged = i;
        cost.ms = 0.005;
      }
      if (f.drawn) drawn = i;
    }
    expect(judged).toBeGreaterThan(0);
    expect(drawn).toBeGreaterThan(judged);
  });

  it("one that loses its 3D goes back to the markers and says nothing, in the middle of a bake or after", () => {
    const said = [vi.spyOn(console, "warn"), vi.spyOn(console, "error"), vi.spyOn(console, "info")];
    for (const after of [8, 150]) {
      resetRigs();
      const gl = fakeGl({ ms: 0.01 });
      const p = pen();
      for (let i = 0; i < after; i++) frame(p);
      expect(frame(p).on).toBe(true);
      gl.lost = true;
      p.drawImage.mockClear();
      for (let i = 0; i < 5; i++) expect(frame(p)).toEqual({ on: false, drawn: false });
      expect(p.drawImage).not.toHaveBeenCalled();
      // Given back, the trucks come back with it, a piece at a time as at the start.
      gl.lost = false;
      let back = -1;
      for (let i = 0; i < 200 && back < 0; i++) {
        const f = frame(p);
        expect(f.on).toBe(true);
        if (f.drawn) back = i;
      }
      expect(back).toBeGreaterThan(3);
    }
    for (const s of said) expect(s).not.toHaveBeenCalled();
  });

  it("a slow start is tried again after half a minute and after four more, and then no more", () => {
    const now = { t: 1000 };
    const cost = { ms: 0.6 };
    const gl = fakeGl(cost, now);
    const p = pen();
    /** Frames until the page is on its markers for good or for now; the minutes it began to try again at. */
    const run = (seconds: number): number[] => {
      const tried: number[] = [];
      let was = rigFrame();
      const from = now.t;
      while (now.t - from < seconds * 1000) {
        now.t += 50;
        const draws = gl.draws;
        const f = frame(p);
        if (!was && f.on && gl.draws === draws) tried.push(Math.round((now.t - 1000) / 1000));
        was = f.on;
        expect(f.drawn).toBe(false);
      }
      return tried;
    };
    // Slow all along: the first start, and two more.
    const at = run(3600);
    expect(at).toHaveLength(3);
    expect(at[0]).toBeLessThan(2);
    expect(at[1]! - at[0]!).toBeGreaterThanOrEqual(AGAIN_MS[0] / 1000);
    expect(at[1]! - at[0]!).toBeLessThan(AGAIN_MS[0] / 1000 + 8);
    expect(at[2]! - at[1]!).toBeGreaterThanOrEqual(AGAIN_MS[1] / 1000);
    expect(at[2]! - at[1]!).toBeLessThan(AGAIN_MS[1] / 1000 + 8);
    // After the last it stays on the markers, quick as the page may have become.
    cost.ms = 0.005;
    for (let i = 0; i < 100; i++) {
      now.t += 60_000;
      expect(frame(p)).toEqual({ on: false, drawn: false });
    }
  });

  it("one that was slow and is quick when it's tried again gets its trucks; so does a page that had no 3D at first", () => {
    for (const none of [false, true]) {
      resetRigs();
      const now = { t: 1000 };
      const cost = { ms: 0.6 };
      const gl = fakeGl(cost, now);
      if (none) canvases(null);
      const p = pen();
      for (let i = 0; i < 300; i++) frame(p);
      expect(frame(p).on).toBe(false);
      cost.ms = 0.005;
      if (none) canvases(gl.gl);
      now.t += AGAIN_MS[0] - 1000;
      expect(frame(p).on).toBe(false);
      now.t += 1000;
      let drawn = false;
      for (let i = 0; i < 300 && !drawn; i++) drawn = frame(p).drawn;
      expect(drawn).toBe(true);
    }
  });

  it("one that keeps losing its 3D stops asking for it", () => {
    const gl = fakeGl({ ms: 0.005 });
    const p = pen();
    let back = 0;
    for (let n = 0; n < 12; n++) {
      gl.lost = false;
      for (let i = 0; i < 5; i++) frame(p);
      if (frame(p).on) back++;
      gl.lost = true;
      frame(p);
    }
    expect(back).toBe(6);
  });
});

describe("the standing trucks", () => {
  const metre = 0.535;
  const lot = (n: number, from = 1): { id: number; angle: number | null }[] => Array.from({ length: n }, (_, i) => ({ id: from + i * 7, angle: i % 4 ? null : (i * 1.3) % TAU }));

  it("each has a bay in the area the map gives a city's trucks, clear of the rest while there is room", () => {
    const roads = [0.3, 1.6];
    const bays = park(lot(14), new Map(), roads, metre);
    const all = [...bays.values()];
    expect(all).toHaveLength(14);
    const reach = Math.max(...Array.from({ length: SPOTS }, (_, i) => Math.hypot(...spotAt(i))));
    for (const [i, a] of all.entries()) {
      expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(reach + 1);
      expect(a.y).toBeGreaterThanOrEqual(3);
      for (const b of all.slice(i + 1)) expect(overlap(a, b, metre)).toBe(0);
    }
  });

  it("the same trucks stand the same way every time, whatever order they're named in, and don't all face one way", () => {
    const a = park(lot(20), new Map(), [0.3, 1.6], metre);
    const b = park(lot(20).reverse(), new Map(), [0.3, 1.6], metre);
    for (const [id, bay] of a) expect(b.get(id)).toEqual(bay);
    const ways = new Set(Array.from({ length: 40 }, (_, id) => bayAngle(id, [0.3, 1.6]).toFixed(3)));
    expect(ways.size).toBe(4);
    expect(new Set(Array.from({ length: 40 }, (_, id) => bayAngle(id, []).toFixed(3))).size).toBe(6);
  });

  it("one that is standing stays where it is as others come and go, and one with a known way in keeps it", () => {
    const first = park(lot(10), new Map(), [0.3, 1.6], metre);
    const next = park([...lot(10).slice(3), ...lot(5, 3)], first, [0.3, 1.6], metre);
    for (const t of lot(10).slice(3)) expect(next.get(t.id)).toBe(first.get(t.id));
    expect(first.get(1)!.angle).toBe(0);
    expect(park([{ id: 9, angle: 2.2 }], new Map(), [0.3], metre).get(9)!.angle).toBe(2.2);
  });

  it("a city's lot is rows of bays side by side, all clear of each other", () => {
    for (const roads of [[], [0.3], [0.1, 1.5, 0.8], [1.5, 2.6]]) {
      const lot3 = lotOf(roads, metre);
      const all = lot3.flat();
      expect(all.length, String(roads)).toBeGreaterThan(11);
      for (const p of lot3) expect(new Set(p.map((b) => b.angle)).size).toBeLessThanOrEqual(1);
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(overlap(a, b, metre)).toBeLessThan(1e-9)));
    }
  });

  it("a full lot still gives every truck a place", () => {
    const bays = park(lot(90), new Map(), [0.3], metre);
    expect(bays.size).toBe(90);
    for (const b of bays.values()) expect(Number.isFinite(b.x + b.y + b.angle)).toBe(true);
  });

  it("your own stand side by side, clear of each other, within their discs", () => {
    for (const ids of [[5, 2, 9], [5, 2, 9, 4]]) {
      const mine = [...rank(ids, 0.7, 0.963, 5.4).values()];
      mine.forEach((a, i) => {
        expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(5.41);
        for (const b of mine.slice(i + 1)) {
          // Three stand wholly clear; of four, one hides part of the next one's side, and no two are on the same ground.
          if (ids.length === 3) expect(overlap(a, b, 0.963)).toBeLessThan(1e-9);
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.13 * RIG.width * 0.963);
        }
      });
    }
    expect(rank([5], 0.7, 0.963, 5.4).get(5)).toEqual({ x: -0, y: 0, angle: 0.7 });
  });

  it("a city's roads are taken by the way they run, near twins once", () => {
    expect(axes([0.1, 0.2, Math.PI + 0.1, 1.5, 3.1, 0.8, 2.2]).map((a) => a.toFixed(3))).toEqual(["0.100", "1.500", "0.800"]);
    expect(axes([])).toEqual([]);
  });
});

describe("the two looks to compare", () => {
  it("both are off, and off the paints are the three the map has always had", () => {
    expect(PIXEL_LOOK).toBe(0);
    expect(PAINT_BY_COMPANY).toBe(false);
    for (const id of [1, 2, 77]) expect(companyPaint(id)).toBe("other");
  });

  it("no company's paint is near your cyan or the grey of the game's own", () => {
    expect(COMPANY_PAINTS).toHaveLength(8);
    const all = [...COMPANY_PAINTS, PAINTS.mine, PAINTS.ai];
    const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(apart(a, b)).toBeGreaterThan(0.25)));
    for (const c of COMPANY_PAINTS) {
      expect(apart(c, PAINTS.mine)).toBeGreaterThan(0.45);
      expect(Math.max(...c) - Math.min(...c)).toBeGreaterThan(0.29);
    }
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((id) => companyPaint(id, true))).size).toBe(8);
    expect(companyPaint(3, true)).toBe(companyPaint(11, true));
  });

  it("at night the deep ones are lifted so all eight read, still apart, and the map's own three are as they were", () => {
    const night = COMPANY_PAINTS.map((_, i) => paintColour(i, true));
    const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
    night.forEach((a, i) => {
      expect(luma(a)).toBeGreaterThan(0.45);
      for (const x of a) expect(x).toBeLessThanOrEqual(1);
      expect(paintColour(i)).toEqual(COMPANY_PAINTS[i]);
      for (const b of [...night.slice(i + 1), PAINTS.mine, PAINTS.ai]) expect(apart(a, b)).toBeGreaterThan(0.25);
    });
    for (const own of ["mine", "other", "ai"] as const) expect(paintColour(own, true)).toEqual(paintColour(own));
  });
});

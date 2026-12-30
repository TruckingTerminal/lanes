import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hubs, RoadNetwork } from "@lanes/data";
import { APART, corridorOf, HOLD, INTERSTATES, lineCells, MIN_MILES, pickRoads, RoadLayer, SAME, SHIELD_FADE_MS, shieldFade, shieldMid, shieldSpots, Shields, SHIELDS, TILE, type RoadLine, type RoadView, type ShieldView } from "../src/interstates.js";
import { cityClassOf, fitProjection } from "../src/map.js";
import { MAP_H, MAP_W } from "../src/mapart.js";

/** Round roads1: the long Interstates on the map. Which roads, that they're painted once and kept, what is drawn over them, and the shields. */
const src = (f: string): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", f), "utf8");
const net = new RoadNetwork({ mph: [58, 45], highwayStopHours: 0, timeValueFdPerHour: 0 });
const { project } = fitProjection(MAP_W, MAP_H);
let lines: RoadLine[];
beforeAll(() => {
  lines = pickRoads(net);
});
const cityXY = hubs.map((h) => project(h.lon, h.lat));
const sizes = hubs.map(cityClassOf);
const layerOf = (): RoadLayer => new RoadLayer(lines, project, cityXY, sizes);

/** Canvases that keep the pixels put on them, and a canvas to draw on that keeps what was copied to it. */
interface Made {
  width: number;
  height: number;
  px: Uint8ClampedArray | null;
}
let made: Made[] = [];
beforeEach(() => {
  made = [];
  vi.stubGlobal("document", {
    createElement: () => {
      const cv: Made & { getContext: () => unknown } = {
        width: 0,
        height: 0,
        px: null,
        getContext: () => ({ createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (i: { data: Uint8ClampedArray }) => (cv.px = i.data), fillRect: () => undefined }),
      };
      made.push(cv);
      return cv;
    },
  });
});
afterEach(() => vi.unstubAllGlobals());
function screen(): { ctx: CanvasRenderingContext2D; copies: { cv: Made; x: number; y: number; w: number }[] } {
  const copies: { cv: Made; x: number; y: number; w: number }[] = [];
  const none = () => undefined;
  const ctx = { imageSmoothingEnabled: false, globalAlpha: 1, save: none, restore: none, beginPath: none, rect: none, clip: none, drawImage: (cv: Made, x: number, y: number, w: number) => copies.push({ cv, x, y, w }) };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, copies };
}
/** A window of 800 by 600 at `k` with a place in its middle. */
function look(k: number, lon: number, lat: number, W = 800, H = 600): RoadView {
  const [x, y] = project(lon, lat);
  return { k, rest: k, panX: Math.round(x * k - W / 2), panY: Math.round(y * k - H / 2), W, H, cell: 1 };
}
const fill = (l: RoadLayer, whens: Parameters<RoadLayer["step"]>[0], v: RoadView): number => {
  let n = 0;
  while (l.step(whens, v)) n++;
  return n;
};

describe("which roads", () => {
  it("a label's number: one or two digits, with the two halves of a split road; loops, spurs, business routes and highways have none", () => {
    expect(["I-5", "I-40", "I-95", "I-35E", "I-35W"].map(corridorOf)).toEqual([5, 40, 95, 35, 35]);
    expect(["I-405", "I-270S", "I-BUS40", "I-BR80", "I-", "US-40", "SR-99", "US-1"].map(corridorOf)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("every Interstate of one or two digits with a hundred miles or more in the data, whole, and no other for its own sake", () => {
    const miles = new Map<number, number>();
    for (const e of net.edges) if (e.cls === 0 && corridorOf(e.label)) miles.set(corridorOf(e.label), (miles.get(corridorOf(e.label)) ?? 0) + e.miles);
    const want = [...miles].filter(([, mi]) => mi >= MIN_MILES).map(([n]) => n).sort((a, b) => a - b);
    const own = lines.filter((l) => l.why === "own");
    expect([...new Set(own.map((l) => l.num))].sort((a, b) => a - b)).toEqual(want);
    expect(want).toHaveLength(53);
    for (const n of [5, 10, 15, 20, 35, 40, 70, 75, 80, 90, 95]) expect(want).toContain(n);
    for (const n of [12, 19, 66, 73, 83, 97, 99]) expect(want).not.toContain(n);
    for (const l of own) expect(corridorOf(net.edges[l.edge]!.label)).toBe(l.num);
    const mi = own.reduce((s, l) => s + l.miles, 0);
    const all = want.reduce((s, n) => s + miles.get(n)!, 0);
    expect(mi).toBeGreaterThan(all - 20);
    expect(mi).toBeGreaterThan(39_000);
  });

  it("the gaps the data leaves in a road are closed, by a few hundred miles of other roads, so all of it hangs together", () => {
    const gaps = lines.filter((l) => l.why === "gap");
    expect(gaps.reduce((s, l) => s + l.miles, 0)).toBeLessThan(1000);
    for (const l of gaps.filter((g) => g.edge < 0)) expect(l.miles).toBeLessThanOrEqual(10);
    // Each edge once.
    const edges = lines.filter((l) => l.edge >= 0).map((l) => l.edge);
    expect(new Set(edges).size).toBe(edges.length);
    // One piece: from any road to any other.
    const root = new Map<number, number>();
    const find = (v: number): number => {
      while ((root.get(v) ?? v) !== v) v = root.get(v)!;
      return v;
    };
    const node = ([lon, lat]: [number, number]): number => net.nearestNode(lat, lon);
    const ends = (l: RoadLine): [number, number] => (l.edge < 0 ? [node(l.pts[0]!), node(l.pts[1]!)] : [net.edges[l.edge]!.a, net.edges[l.edge]!.b]);
    for (const l of lines) root.set(find(ends(l)[0]), find(ends(l)[1]));
    const parts = new Map<number, number>();
    for (const l of lines) parts.set(find(ends(l)[0]), (parts.get(find(ends(l)[0])) ?? 0) + l.miles);
    expect(parts.size).toBe(1);
  });

  it("no city hangs in the air: each has a road drawn near it, Fresno by the highway through it", () => {
    for (const h of hubs) {
      const near = Math.min(...lines.flatMap((l) => l.pts.map(([lon, lat]) => Math.hypot((lat - h.lat) * 69, (lon - h.lon) * 69 * Math.cos((h.lat * Math.PI) / 180)))));
      expect(near, h.name).toBeLessThan(20);
    }
    const city = lines.filter((l) => l.why === "city");
    expect([...new Set(city.map((l) => net.edges[l.edge]!.label))]).toEqual(["SR-99"]);
    expect(city.reduce((s, l) => s + l.miles, 0)).toBeLessThan(350);
  });

  it("reads the road network and writes nothing to it", () => {
    const before = [net.edges.length, net.terminalCount, JSON.stringify(net.edges.slice(0, 200))];
    pickRoads(net);
    expect([net.edges.length, net.terminalCount, JSON.stringify(net.edges.slice(0, 200))]).toEqual(before);
  });
});

describe("the kept layer", () => {
  it("a zoom and a time of day are painted once: at most a tile a call, none again, and another zoom or the night has its own", () => {
    const l = layerOf();
    const v = look(4, -93, 38);
    const { ctx, copies } = screen();
    l.draw(ctx, "day", v);
    // Nothing is painted by a frame's drawing, and the frame doesn't wait.
    expect([l.painted, copies.length]).toEqual([0, 0]);
    expect(l.step(["day"], v)).toBe(true);
    expect(l.painted).toBe(1);
    fill(l, ["day"], v);
    const n = l.painted;
    for (let i = 0; i < 50; i++) {
      l.draw(ctx, "day", v);
      expect(l.step(["day"], v)).toBe(false);
    }
    expect(l.painted).toBe(n);
    expect(copies.length).toBeGreaterThanOrEqual(50);
    expect(fill(l, ["night"], v)).toBeGreaterThan(0);
    const w = look(2, -93, 38);
    expect(fill(l, ["day"], w)).toBeGreaterThan(0);
    // Back to the first: still there.
    const m = l.painted;
    expect(l.step(["day"], v)).toBe(false);
    expect(l.painted).toBe(m);
  });

  it("the tiles kept are bounded, however far the view is panned", () => {
    const l = layerOf();
    for (let lon = -122; lon < -72; lon += 2) for (const lat of [33, 39, 45]) {
      const v = look(8, lon, lat);
      l.draw(screen().ctx, "day", v);
      fill(l, ["day"], v);
      expect(l.tiles.size).toBeLessThanOrEqual(64);
    }
    expect(l.painted).toBeGreaterThan(200);
  });

  it("a tile that is dropped gives its canvas's memory back, and so does a layer that is let go", () => {
    const l = layerOf();
    for (let lon = -122; lon < -72; lon += 2) for (const lat of [33, 39, 45]) fill(l, ["day"], look(8, lon, lat));
    const kept = new Set<unknown>([...l.tiles.values()].map((t) => t.cv));
    const gone = made.filter((c) => !kept.has(c));
    expect(gone.length).toBeGreaterThan(0);
    for (const c of gone) expect([c.width, c.height]).toEqual([0, 0]);
    for (const c of made) if (kept.has(c)) expect([c.width, c.height]).toEqual([TILE, TILE]);
    l.dispose();
    expect(l.tiles.size).toBe(0);
    for (const c of made) expect([c.width, c.height]).toEqual([0, 0]);
  });

  it("while the zoom moves to a level not painted yet, the tiles of the level it left are stretched", () => {
    const l = layerOf();
    const v = look(2, -93, 38);
    fill(l, ["day"], v);
    l.draw(screen().ctx, "day", v);
    const going = { ...look(3, -93, 38), rest: 4 };
    const { ctx, copies } = screen();
    l.draw(ctx, "day", going);
    expect(copies.length).toBeGreaterThan(0);
    for (const c of copies) expect(Math.abs(c.w - (TILE * 3) / 2)).toBeLessThanOrEqual(1);
  });

  it("whole pixels, one wide far out and two close in, in one colour for a time of day; fainter with the country in view", () => {
    expect([0.5, 1, 2, 4, 8].map(lineCells)).toEqual([1, 1, 1, 2, 2]);
    const inks = (k: number, when: "day" | "night"): Map<string, number> => {
      const l = layerOf();
      made = [];
      // Kansas, away from the cities.
      l.step([when], look(k, -99, 39, 10, 10));
      const out = new Map<string, number>();
      const px = made.find((c) => c.px)!.px!;
      for (let i = 0; i < px.length; i += 4) if (px[i + 3]) out.set(px.slice(i, i + 4).join(), (out.get(px.slice(i, i + 4).join()) ?? 0) + 1);
      return out;
    };
    // The line and its shade, each at full or at a city's strength; the night has no shade.
    expect(inks(4, "day").size).toBeLessThanOrEqual(4);
    expect(inks(4, "night").size).toBeLessThanOrEqual(2);
    const most = (m: Map<string, number>, r: string): number => Math.max(...[...m.keys()].filter((k) => k.startsWith(r)).map((k) => Number(k.split(",")[3])));
    expect(most(inks(0.5, "day"), "241")).toBeLessThan(most(inks(4, "day"), "241"));
    expect(most(inks(0.5, "night"), "244")).toBeLessThan(most(inks(4, "night"), "244"));
    // Never solid.
    expect(most(inks(4, "day"), "241")).toBeLessThan(160);
    expect(most(inks(4, "night"), "244")).toBeLessThan(100);
  });
});

describe("the shields", () => {
  /** The zoom's levels for a first level (mapview.ts STEPS), for a laptop's window, a phone's and a sharper laptop's. */
  const levelsFrom = (fit: number): number[] => [fit, ...[1, 2, 3, 4, 6, 8].filter((n) => n > fit * 1.08)];
  const ranges = [0.57, 1.14, 1.42].map(levelsFrom);
  const view = (k: number, lon: number, lat: number, o: Partial<ShieldView> = {}): ShieldView => ({ ...look(k, lon, lat), VW: 800, VH: 600, clear: [], routes: new Set(), lanes: [], ...o });
  type Shown = ReturnType<Shields["place"]>;
  /** What stands once the zoom has rested at the view and the fade is over. */
  const rested = (s: Shields, v: ShieldView, t: number): Shown => {
    s.place(v, t);
    s.place(v, t + 16);
    return s.place(v, t + 1000);
  };
  const gap = (a: Shown[number], b: Shown[number]): number => Math.hypot(a.box[0] - b.box[0], a.box[1] - b.box[1]);
  const apart = (a: Shown[number]["box"], b: Shown[number]["box"]): boolean => a[0] >= b[2] || a[2] <= b[0] || a[1] >= b[3] || a[3] <= b[1];

  it("none at the middle of the zoom's range or wider, whole at every level past it, and up over a narrow band between", () => {
    for (const L of ranges) {
      const mid = shieldMid(L);
      // As many times the first level as the last is of it.
      expect(mid / L[0]!).toBeCloseTo(8 / mid, 10);
      for (const k of [L[0]!, (L[0]! + mid) / 2, mid * 0.999, mid]) for (const still of [false, true]) expect(shieldFade(k, L, still)).toBe(0);
      for (const l of L) expect(shieldFade(l, L)).toBe(l > mid ? 1 : 0);
      let last = 0;
      for (let k = mid; k < mid * 1.1; k *= 1.002) {
        const a = shieldFade(k, L);
        expect(a).toBeGreaterThanOrEqual(last);
        expect(a - last).toBeLessThan(0.1);
        last = a;
      }
      expect(last).toBe(1);
    }
    // A level at the middle has none; one just past it has them whole.
    expect(shieldFade(2, [0.5, 1, 2, 3, 4, 6, 8])).toBe(0);
    expect(shieldFade(2, [0.49, 1, 2, 3, 4, 6, 8])).toBe(1);
  });

  it("with Motion at Still there is no band and no fade", () => {
    for (const L of ranges) expect(shieldFade(shieldMid(L) * 1.0001, L, true)).toBe(1);
    const s = new Shields(layerOf());
    const v = view(4, -93, 38);
    s.place(v, 1000, true);
    const got = s.place(v, 1016, true);
    expect(got.length).toBeGreaterThan(3);
    expect(got.every((g) => g.a === 1)).toBe(true);
    expect(s.place({ ...v, clear: got.map((g) => g.box) }, 1032, true)).toEqual([]);
  });

  it("they fade in once the zoom rests, stand without a change while it does, and go with a fade", () => {
    const s = new Shields(layerOf());
    const v = view(4, -93, 38);
    for (const k of [3.4, 3.6, 3.8]) expect(s.place(view(k, -93, 38), 900 + k * 10)).toEqual([]);
    expect(s.place(v, 1000)).toEqual([]);
    const strength: number[] = [];
    for (let t = 1016; t <= 1016 + SHIELD_FADE_MS; t += 20) strength.push(s.place(v, t).find((g) => g.num === 70)!.a);
    expect(strength[0]).toBe(0);
    expect(strength[strength.length - 1]).toBe(1);
    for (let i = 1; i < strength.length; i++) expect(strength[i]! - strength[i - 1]!).toBeCloseTo(20 / SHIELD_FADE_MS, 5);
    const at = JSON.stringify(s.place(v, 1300));
    for (let t = 1320; t < 6000; t += 60) expect(JSON.stringify(s.place(v, t))).toBe(at);
    const box = s.place(v, 6000).find((g) => g.num === 70)!.box;
    const over = { ...v, clear: [box] };
    s.place(over, 6016);
    expect(s.place(over, 6016 + SHIELD_FADE_MS / 2).find((g) => g.num === 70)!.a).toBeCloseTo(0.5, 5);
    expect(s.place(over, 6016 + SHIELD_FADE_MS).filter((g) => g.num === 70 && !apart(g.box, box))).toEqual([]);
  });

  it("each on its road and away from the cities; two on one road far apart, two on different roads never close, and no more than a few beyond one to a road", () => {
    const l = layerOf();
    for (const [num, list] of shieldSpots(l)) for (const p of list) {
      expect(corridorOf(net.edges[p.edge]!.label)).toBe(num);
      for (const [x, y] of cityXY) expect(Math.hypot(x - p.x, y - p.y)).toBeGreaterThan(5);
    }
    let twice = 0;
    for (const k of [3, 4, 6, 8]) for (const [lon, lat] of [[-97, 33], [-84, 34], [-93, 38], [-111, 40], [-77, 40]] as const) {
      const got = rested(new Shields(l), view(k, lon, lat), 1000);
      expect(got.length).toBeGreaterThan(0);
      // One to each road; a second to a road only while there are fewer than one to 240 pixels square.
      const roads = new Set(got.map((g) => g.num)).size;
      expect(got.length).toBeLessThanOrEqual(Math.max(roads, Math.floor((800 * 600) / 240 ** 2)));
      if (roads < got.length) twice++;
      for (const [i, a] of got.entries()) for (const b of got.slice(i + 1)) expect(gap(a, b)).toBeGreaterThanOrEqual((a.num === b.num ? SAME : APART) - 2);
    }
    expect(twice).toBeGreaterThan(0);
  });

  it("where the cities stand as their own pictures, none stands on one", () => {
    for (const [lon, lat] of [[-96.8, 32.8], [-84.4, 33.8], [-97.3, 37.7]] as const) {
      const v = view(8, lon, lat);
      const got = rested(new Shields(layerOf()), v, 1000);
      expect(got.length).toBeGreaterThan(0);
      for (const { box: b } of got) for (const [x, y] of cityXY) expect(Math.hypot((b[0] + b[2]) / 2 + v.panX - x * 8, (b[1] + b[3]) / 2 + v.panY - y * 8)).toBeGreaterThan(13 * 8 + 10);
    }
  });

  it("a shield stays on its spot through a pan and a zoom, and those the zoom brings too close together go", () => {
    const s = new Shields(layerOf());
    const v = view(4, -93, 38);
    const a = rested(s, v, 1000).find((g) => g.num === 70)!;
    const moved = s.place({ ...v, panX: v.panX + 20 }, 2010);
    expect(moved.some((g) => g.num === 70 && g.box[0] === a.box[0] - 20 && g.box[1] === a.box[1])).toBe(true);
    // In to 4.4 about the window's middle: the same spot, further from the middle.
    const w = view(4.4, -93, 38);
    const x = Math.round((((a.box[0] + a.box[2]) / 2 + v.panX) / 4) * 4.4 - w.panX);
    expect(s.place(w, 2030).some((g) => g.num === 70 && Math.abs((g.box[0] + g.box[2]) / 2 - x) <= 1)).toBe(true);
    const z = new Shields(layerOf());
    rested(z, view(8, -93, 38), 1000);
    let t = 3000;
    for (let k = 7.5; k > 3; k -= 0.5) z.place(view(k, -93, 38), (t += 16));
    const got = rested(z, view(3, -93, 38), t);
    for (const [i, p] of got.entries()) for (const q of got.slice(i + 1)) expect(gap(p, q)).toBeGreaterThanOrEqual((p.num === q.num ? SAME : APART) * HOLD - 2);
  });

  it("it gives way to a name, a truck or a button, and never stands on a lane's road or touches its line", () => {
    const l = layerOf();
    const s = new Shields(l);
    const v = view(4, -93, 38);
    const first = rested(s, v, 1000);
    const clear = first.map((g) => g.box);
    const next = rested(s, { ...v, clear }, 3000);
    expect(next.length).toBeGreaterThan(0);
    for (const g of next) for (const c of clear) expect(apart(g.box, c)).toBe(true);
    const routes = new Set(shieldSpots(l).get(70)!.map((p) => p.edge));
    expect(rested(s, { ...v, routes }, 6000).find((g) => g.num === 70)).toBeUndefined();
    // A line across the whole window, through a shield's middle.
    const g = first[0]!;
    const y = ((g.box[1] + g.box[3]) / 2 + v.panY) / v.k;
    const across = rested(s, { ...v, lanes: [v.panX / v.k, y, (v.panX + 800) / v.k, y] }, 9000);
    expect(across.length).toBeGreaterThan(0);
    for (const b of across) expect(b.box[1] > y * v.k - v.panY || b.box[3] < y * v.k - v.panY).toBe(true);
  });

  it("one that leaves the window is forgotten, and all are taken down at once", () => {
    const s = new Shields(layerOf());
    const v = view(4, -93, 38);
    expect(rested(s, v, 1000).length).toBeGreaterThan(0);
    expect(s.place({ ...v, panX: v.panX + 5000 }, 2010)).toEqual([]);
    expect(rested(s, v, 3000).length).toBeGreaterThan(0);
    s.clear();
    expect(s.place(v, 5000)).toEqual([]);
  });

  it("the roads' lines take nothing from the shields: the same tiles at every zoom before and after some are placed", () => {
    for (const k of [0.57, 2, 3, 8]) {
      const l = layerOf();
      const v = look(k, -93, 38);
      fill(l, ["day"], v);
      const { ctx, copies } = screen();
      l.draw(ctx, "day", v);
      const n = l.painted;
      rested(new Shields(l), view(k, -93, 38), 1000);
      const again = screen();
      l.draw(again.ctx, "day", v);
      expect([l.painted, again.copies.map((c) => [c.cv, c.x, c.y, c.w])]).toEqual([n, copies.map((c) => [c.cv, c.x, c.y, c.w])]);
    }
  });
});

describe("on the map", () => {
  const map = src("mapview.ts");
  const paint = map.slice(map.indexOf("function paintMap"), map.indexOf("let truckBoxes:"));
  const at = (s: string): number => {
    const i = paint.indexOf(s);
    expect(i, s).toBeGreaterThan(-1);
    return i;
  };
  it("the roads lie on the painted land and under all the rest: by day under the towns, the weather and the night, by night and the shields under the lens, the trucks, the lanes and the names", () => {
    const day = at('interstates.draw(ctx, season === "winter" ? "snow" : "day", roadView);');
    expect(day).toBeGreaterThan(at("ctx.drawImage(lvl.img, 0, 0);"));
    for (const over of ["spriteLayer(W, H)", "ctx.drawImage(sprites, 0, 0);", "drawWeather(", "drawSky("]) expect(day).toBeLessThan(at(over));
    const night = at('interstates.draw(ctx, "night"');
    const shield = at("drawShields(");
    expect(night).toBeGreaterThan(at("drawLights("));
    expect(shield).toBeGreaterThan(night);
    for (const over of ["drawLens(", 'icon("pin", u)', "dot(t, false)", "const stroke =", "line(ahead,", "\n  drawRigs();", "drawHubLabels(", "for (const { t, X, Y, dir, pose, at } of mySpots)"]) expect(shield).toBeLessThan(at(over));
  });

  it("one constant takes the whole layer off, and one the shields", () => {
    expect([INTERSTATES, SHIELDS]).toEqual([true, true]);
    // The layer is made in one place, behind the switch, and everything else asks for the layer.
    expect(map.split("new RoadLayer(")).toHaveLength(2);
    expect(map.split("askInterstates()")).toHaveLength(3);
    expect(paint).toMatch(/if \(INTERSTATES\) \{\s+if \(interstates\) interstates\.draw\([^;]+;\s+else askInterstates\(\);\s+\}/);
    // Between frames, never in one.
    expect(map).toMatch(/setTimeout\(\(\) => \{\s+if \(art === mine\) interstates = new RoadLayer\(/);
    expect(paint).toMatch(/if \(interstates && lvl\) \{/);
    // The shields go by the frame's own zoom in the range the zoom's control has, and by the Motion setting.
    expect(paint).toContain('const strength = SHIELDS ? shieldFade(k, levels(), motion() === "still") : 0;');
    expect(paint).toContain("if (strength > 0) drawShields(");
    expect(paint).toContain("else shields?.clear();");
    expect(map).toMatch(/if \(SHIELDS\) setTimeout\(\(\) => \{\s+if \(art === mine && interstates\) shields = new Shields\(interstates\);/);
    expect(map.split("drawShields(")).toHaveLength(3);
    // A new map has its own layer.
    expect(map.split("  interstates = null;\n  shields = null;")).toHaveLength(3);
    // And lets the old one's tiles go; the roads picked for a world are kept for its next map.
    expect(map.split("  interstates?.dispose();\n  interstates = null;")).toHaveLength(3);
    expect(map.split("pickRoads(roads)")).toHaveLength(2);
  });
});

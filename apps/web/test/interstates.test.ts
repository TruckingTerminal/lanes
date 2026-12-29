import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hubs, RoadNetwork } from "@lanes/data";
import { corridorOf, INTERSTATES, lineCells, MIN_MILES, pickRoads, RoadLayer, SHIELD_K, shieldSpots, Shields, SHIELDS, TILE, type RoadLine, type RoadView, type ShieldView } from "../src/interstates.js";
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
  const view = (k: number, lon: number, lat: number, o: Partial<ShieldView> = {}): ShieldView => ({ ...look(k, lon, lat), VW: 800, VH: 600, clear: [], routes: new Set(), ...o });
  it("from 4x, one at the most for a road on the screen, on that road, apart from each other, and away from the cities", () => {
    const l = layerOf();
    const s = new Shields(l);
    expect(s.place(view(3, -93, 38), 0)).toEqual([]);
    const got = s.place(view(SHIELD_K, -93, 38), 1000);
    expect(got.length).toBeGreaterThan(3);
    expect(got.length).toBeLessThanOrEqual(12);
    expect(new Set(got.map((g) => g.num)).size).toBe(got.length);
    expect(got.map((g) => g.num)).toContain(70);
    for (const [i, a] of got.entries()) for (const b of got.slice(i + 1)) expect(Math.hypot(a.box[0] - b.box[0], a.box[1] - b.box[1])).toBeGreaterThan(60);
    for (const [num, list] of shieldSpots(l)) for (const p of list) {
      expect(corridorOf(net.edges[p.edge]!.label)).toBe(num);
      for (const [x, y] of cityXY) expect(Math.hypot(x - p.x, y - p.y)).toBeGreaterThan(5);
    }
    // While the zoom moves there are none.
    expect(s.place({ ...view(5, -93, 38), rest: 6 }, 2000)).toEqual([]);
  });

  it("it stays on its spot as the map moves under the hand, gives way to a name, a truck or a button, and never stands on a lane's road", () => {
    const l = layerOf();
    const s = new Shields(l);
    const v = view(4, -93, 38);
    const a = s.place(v, 1000).find((g) => g.num === 70)!;
    const moved = s.place({ ...v, panX: v.panX + 20 }, 1010).find((g) => g.num === 70)!;
    expect(moved.box[0]).toBe(a.box[0] - 20);
    const clear = [a.box];
    expect(s.place({ ...v, clear }, 1020).find((g) => g.num === 70)).toBeUndefined();
    const next = s.place({ ...v, clear }, 2000).find((g) => g.num === 70);
    if (next) expect(next.box[0] >= a.box[2] || next.box[2] <= a.box[0] || next.box[1] >= a.box[3] || next.box[3] <= a.box[1]).toBe(true);
    const routes = new Set(shieldSpots(l).get(70)!.map((p) => p.edge));
    expect(s.place({ ...v, routes }, 3000).find((g) => g.num === 70)).toBeUndefined();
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
    expect([INTERSTATES, SHIELDS]).toEqual([true, false]);
    // The layer is made in one place, behind the switch, and everything else asks for the layer.
    expect(map.split("new RoadLayer(")).toHaveLength(2);
    expect(map.split("askInterstates()")).toHaveLength(3);
    expect(paint).toMatch(/if \(INTERSTATES\) \{\s+if \(interstates\) interstates\.draw\([^;]+;\s+else askInterstates\(\);\s+\}/);
    // Between frames, never in one.
    expect(map).toMatch(/setTimeout\(\(\) => \{\s+if \(art === mine\) interstates = new RoadLayer\(/);
    expect(paint).toMatch(/if \(interstates && lvl\) \{/);
    expect(paint).toContain("if (SHIELDS && k >= SHIELD_K) drawShields(");
    expect(map.split("drawShields(")).toHaveLength(3);
    // A new map has its own layer.
    expect(map.split("  interstates = null;\n  shields = null;")).toHaveLength(3);
    // And lets the old one's tiles go; the roads picked for a world are kept for its next map.
    expect(map.split("  interstates?.dispose();\n  interstates = null;")).toHaveLength(3);
    expect(map.split("pickRoads(roads)")).toHaveLength(2);
  });
});

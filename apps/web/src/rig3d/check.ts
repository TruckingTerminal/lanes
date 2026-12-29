import type { Equipment } from "@lanes/config";
import { bakes, drawAlone, drawRig, resetRigs, rigsReady, type Owner } from "./bake.js";
import type { View } from "./gl.js";
import { poseAlong, TAU } from "./heading.js";
import { RIG, type Part } from "./models.js";

/**
 * The 3D trucks on the art check page (preview.ts): every part at sixteen headings, large, seen from straight above and from
 * the leaning camera, by day and by night; one truck through an S-curve in eight frames, and the same curve running; and the
 * size they have on the map.
 */
const GRASS = { day: "#7c8f55", night: "#1d2a4e" };
const VIEWS: [View, string][] = [["down", "straight down"], ["tilt", "tilted"]];

function canvas(root: HTMLElement, id: string, w: number, h: number, title: string): CanvasRenderingContext2D {
  const box = document.createElement("div");
  const t = document.createElement("div");
  t.textContent = title;
  t.style.cssText = "color:#ece4cf;font:15px system-ui,sans-serif;padding:4px 0";
  const cv = document.createElement("canvas");
  cv.id = id;
  cv.width = w;
  cv.height = h;
  cv.style.cssText = `display:block;width:${w}px;height:${h}px`;
  box.append(t, cv);
  root.append(box);
  return cv.getContext("2d")!;
}

/** Every part, sixteen headings each in two rows of eight. */
function contact(root: HTMLElement, view: View, name: string, night: boolean): void {
  const S = 15;
  const CW = 232;
  const rows: { what: Part | "tractor"; owner: Owner; mid: number; ch: number }[] = [
    { what: "tractor", owner: "mine", mid: 2.9, ch: 158 },
    { what: "tractor", owner: "other", mid: 2.9, ch: 158 },
    { what: "tractor", owner: "ai", mid: 2.9, ch: 158 },
    ...(["van", "reefer", "flatbed", "flatbedLoaded"] as const).map((what) => ({ what, owner: "mine" as const, mid: (RIG.nose + RIG.tail) / 2, ch: 236 })),
  ];
  const H = rows.reduce((t, r) => t + 2 * r.ch, 0);
  const g = canvas(root, `rig-${view}-${night ? "night" : "day"}`, 8 * CW, H, `3D trucks, ${name}, ${night ? "night" : "day"}: every part at 16 headings`);
  g.fillStyle = night ? GRASS.night : GRASS.day;
  g.fillRect(0, 0, 8 * CW, H);
  let y = 0;
  for (const r of rows) {
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16;
      const X = ((i % 8) + 0.5) * CW - r.mid * S * Math.cos(a);
      const Y = y + (Math.floor(i / 8) + 0.5) * r.ch - r.mid * S * Math.sin(a) + (view === "tilt" ? 0.8 * S : 0);
      drawAlone(g, r.what, r.owner, a, X, Y, S, night, view, 16);
    }
    y += 2 * r.ch;
  }
}

/** An S-curve as a road: its point at a mile, a mile here a pixel. */
const sCurve = (W: number, H: number) => {
  const pts: [number, number][] = [];
  const cum = [0];
  for (let i = 0; i <= 240; i++) {
    const t = i / 240;
    pts.push([W * (0.5 + 0.27 * Math.sin((t - 0.5) * Math.PI * 1.9) + (t - 0.5) * 0.2), H * (0.06 + 0.88 * t)]);
    if (i) cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  }
  const total = cum[240]!;
  const at = (mi: number): [number, number] => {
    const d = Math.max(0, Math.min(total, mi));
    let i = 1;
    while (i < 240 && cum[i]! < d) i++;
    const k = (d - cum[i - 1]!) / (cum[i]! - cum[i - 1]! || 1);
    return [pts[i - 1]![0] + k * (pts[i]![0] - pts[i - 1]![0]), pts[i - 1]![1] + k * (pts[i]![1] - pts[i - 1]![1])];
  };
  return { pts, total, at };
};

function curveFrame(g: CanvasRenderingContext2D, x0: number, W: number, H: number, f: number, scale: number, owner: Owner, trailer: Equipment, dark: number, view: View): void {
  const road = sCurve(W, H);
  g.save();
  g.beginPath();
  g.rect(x0, 0, W, H);
  g.clip();
  g.fillStyle = dark > 0.5 ? GRASS.night : GRASS.day;
  g.fillRect(x0, 0, W, H);
  for (const [w, c] of [[4.6 * scale, dark > 0.5 ? "#2a3452" : "#5a5f66"], [0.16 * scale, "#d8b45a"]] as const) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    road.pts.forEach(([x, y], i) => (i ? g.lineTo(x0 + x, y) : g.moveTo(x0 + x, y)));
    g.stroke();
  }
  const done = f * road.total;
  const pose = poseAlong(road.at, done, road.total, 1, scale);
  const [x, y] = road.at(done);
  drawRig(g, x0 + x, y, pose, { owner, trailer, loaded: true, scale, rest: scale, dark, lamps: true, view });
  g.restore();
}

export function rigCheck(root: HTMLElement): void {
  if (!rigsReady()) {
    const p = document.createElement("div");
    p.textContent = "3D trucks: this browser has no WebGL, so the map draws the markers above.";
    p.style.color = "#ece4cf";
    root.append(p);
    return;
  }
  for (const [view, name] of VIEWS) for (const night of [false, true]) contact(root, view, name, night);
  // One truck through the curve, eight frames side by side.
  const FW = 232;
  const FH = 460;
  const strip = canvas(root, "rig-strip", 8 * FW, FH, "One truck through a curve, eight frames: the trailer follows its own stretch of the road");
  for (let i = 0; i < 8; i++) curveFrame(strip, i * FW, FW, FH, 0.14 + i * 0.1, 6, "mine", "van", 0, "tilt");
  // The curve running, in both views, large and at the map's size.
  const runs = ([["down", 0, 9, "other", "reefer"], ["tilt", 0, 9, "mine", "van"], ["tilt", 1, 9, "mine", "flatbed"], ["tilt", 0, 2.8, "other", "flatbed"]] as const).map(([view, dark, scale, owner, trailer]) => ({ view, dark, scale, owner, trailer }));
  const live = canvas(root, "rig-curve", 4 * 400, 520, "An S-curve, running: straight down; tilted; tilted at night; at the map's size");
  const step = (t: number): void => {
    runs.forEach((r, i) => curveFrame(live, i * 400, 400, 520, (t / 14_000 + i * 0.13) % 1, r.scale, r.owner, r.trailer, r.dark, r.view));
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // What a bake and a busy map cost here.
  resetRigs();
  Object.assign(bakes, { count: 0, ms: 0, pixels: 0 });
  const many = document.createElement("canvas");
  many.width = 1280;
  many.height = 800;
  const mg = many.getContext("2d", { willReadFrequently: false })!;
  const EQ: Equipment[] = ["van", "reefer", "flatbed"];
  const all = (): void => {
    for (let i = 0; i < 500; i++) drawRig(mg, (i * 97) % 1280, (i * 61) % 800, { cab: i * 0.37, box: i * 0.37 - 0.1 }, { owner: "other", trailer: EQ[i % 3]!, loaded: i % 2 === 0, scale: 2.3, rest: 2.3, dark: 0, lamps: false, view: "tilt" });
  };
  all();
  const first = `${bakes.count} parts baked in ${bakes.ms.toFixed(0)} ms (${(bakes.pixels / 1e6).toFixed(1)} Mpx)`;
  const t0 = performance.now();
  for (let k = 0; k < 20; k++) all();
  console.info(`3D trucks: ${first}; 500 trucks drawn in ${((performance.now() - t0) / 20).toFixed(2)} ms`);
}

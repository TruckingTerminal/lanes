import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { Equipment, TractorTier } from "@lanes/config";
import { trailerCap, trailersOf, yardTrucks, type Company, type Truck, type World } from "@lanes/engine";
import keystone from "../../assets/makes/keystone.png";
import meridian from "../../assets/makes/meridian.png";
import ironwood from "../../assets/makes/ironwood.png";
import { rig } from "../assets.js";
import { cls } from "../format.js";
import { hash } from "../map.js";
import { clockMin, S, selectTruck, setTab, truckNo, useData } from "../state.js";
import { PLACE } from "../copy-place.js";
import { bandOf, type Band } from "./CityPicture.js";
import { Window } from "./Window.js";
import { help } from "../helplines.js";

/**
 * The company's place as one picture: the yard's painting (the truck stop's without a yard) graded for the hour by its
 * window, and in front of it a lot drawn in code in the same pixel style: the fence, the trailers of its own in their row
 * (the trailer cut from the rig card's painting, a dropped trailer standing on its legs), and a numbered place for each
 * truck, the trucks at home standing nose-out in their make's painting (the tier's card, never flipped) and the places of
 * the trucks out on the road empty. Without a yard there are no places: the trucks at home stand in the truck stop's lot.
 *
 * Drawn once into an offscreen canvas at whole art pixels, then scaled up by a whole number of device pixels, so it stays
 * sharp; it is drawn again only when what it shows changes (a truck comes home, a trailer is dropped, the hour's light),
 * so nothing runs while nothing moves.
 */

const MAKE: Record<TractorTier, string> = { workhorse: keystone, highwayPro: meridian, flagship: ironwood };

/** A truck stands in the yard when it waits at home: idle, parked or in the shop at the home hub, not broken down. */
export const atHome = (c: Company, t: Truck): boolean => t.hub === c.homeHub && (t.status === "idle" || t.status === "parked" || t.status === "repair") && !((t.breakdownMin ?? 0) > 0);

const images = new Map<string, HTMLImageElement>();
/** Pictures waiting on an image: each is told once when any image decodes. */
const waiting = new Set<() => void>();
/** A decoded image, or null while it loads (then `done` runs once). */
function img(url: string, done: () => void): HTMLImageElement | null {
  let i = images.get(url);
  if (!i) {
    i = new Image();
    i.onload = () => {
      const all = [...waiting];
      waiting.clear();
      for (const f of all) f();
    };
    i.src = url;
    images.set(url, i);
  }
  if (i.complete && i.naturalWidth > 0) return i;
  waiting.add(done);
  return null;
}

/** The trailer cut from a rig card (its body ends where the tractor's cab colour begins), halved for the back row. */
const trailerCuts = new Map<string, HTMLCanvasElement>();
function trailerCut(eq: Equipment, done: () => void): HTMLCanvasElement | null {
  const url = rig(eq);
  const hit = trailerCuts.get(url);
  if (hit) return hit;
  const im = img(url, done);
  if (!im) return null;
  const W = im.naturalWidth;
  const H = im.naturalHeight;
  const src = document.createElement("canvas");
  src.width = W;
  src.height = H;
  const sx = src.getContext("2d")!;
  sx.drawImage(im, 0, 0);
  const d = sx.getImageData(0, 0, W, H).data;
  // The cab is the only cyan on the card (hue 165–210): the trailer ends a pixel before its first column.
  let cut = Math.round(W * 0.66);
  outer: for (let x = Math.round(W * 0.45); x < W; x++) {
    for (let y = 0; y < H; y++) {
      const o = (y * W + x) * 4;
      const r = d[o]!;
      const g = d[o + 1]!;
      const b = d[o + 2]!;
      if (d[o + 3]! < 200) continue;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      if (mx - mn < 40) continue;
      const h = mx === r ? ((g - b) / (mx - mn)) * 60 : mx === g ? (2 + (b - r) / (mx - mn)) * 60 : (4 + (r - g) / (mx - mn)) * 60;
      const hue = (h + 360) % 360;
      if (hue >= 165 && hue <= 210) {
        cut = x - 1;
        break outer;
      }
    }
  }
  // Its rows: the first and last with any pixel left of the cut.
  let top = H;
  let bottom = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < cut; x++)
      if (d[(y * W + x) * 4 + 3]! > 40) {
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        break;
      }
  const cw = Math.max(1, Math.round(cut / 2));
  const ch = Math.max(1, Math.round((bottom - top + 1) / 2));
  const out = document.createElement("canvas");
  out.width = cw;
  out.height = ch;
  const ox = out.getContext("2d")!;
  ox.imageSmoothingEnabled = true;
  ox.imageSmoothingQuality = "high";
  ox.drawImage(src, 0, top, cut, bottom - top + 1, 0, 0, cw, ch);
  // Back to whole pixels: an edge pixel is either there or not.
  const od = ox.getImageData(0, 0, cw, ch);
  for (let i = 3; i < od.data.length; i += 4) od.data[i] = od.data[i]! > 110 ? 255 : 0;
  ox.putImageData(od, 0, 0);
  trailerCuts.set(url, out);
  return out;
}

/** Digits three pixels wide and five tall, for the numbers painted on the asphalt. */
const DIGITS = ["111101101101111", "010110010010111", "111001111100111", "111001111001111", "101101111001001", "111100111001111", "111100111101111", "111001010010010", "111101111101111", "111101111001111"];
function paintNumber(ctx: CanvasRenderingContext2D, n: number, cx: number, y: number, s: number, color: string): void {
  const str = String(n);
  const w = str.length * 4 * s - s;
  let x = Math.round(cx - w / 2);
  ctx.fillStyle = color;
  for (const ch of str) {
    const bits = DIGITS[Number(ch)]!;
    for (let i = 0; i < 15; i++) if (bits[i] === "1") ctx.fillRect(x + (i % 3) * s, y + Math.floor(i / 3) * s, s, s);
    x += 4 * s;
  }
}

/** The light over the lot at this hour, laid over what was drawn (the painting is graded by its window). */
const TINT: Record<Band, string | null> = { night: "rgba(16, 22, 58, 0.52)", dawn: "rgba(120, 70, 110, 0.16)", morning: null, midday: null, afternoon: "rgba(255, 170, 90, 0.06)", golden: "rgba(255, 140, 60, 0.14)", dusk: "rgba(70, 40, 100, 0.3)" };

interface Stall {
  no: number;
  t: Truck | null;
  home: boolean;
  x: number;
  y: number;
}
interface Scene {
  yard: Company["yard"];
  A: number;
  B: number;
  stalls: Stall[];
  /** The left edge and the bottom of each truck's place, in art pixels, for the tap targets. */
  pitch: number;
  trailers: Equipment[];
  slots: number;
  band: Band;
  security: string[];
}

/** Where a truck's card is drawn in its place: centred on the place, the card's 128 pixels wider than most places. */
const truckX = (st: { x: number }, pitch: number): number => st.x - 6 + Math.round((pitch - 120) / 2);

/** A trailer's place in the back row, in art pixels. */
const SLOT_W = 92;

/** The lot's lines, in art pixels from the top: its back edge, the trailers' row and the back of the trucks' places. */
function geometry(yard: Company["yard"], B: number): { top: number; row: number; backY: number } {
  const top = Math.round(B * (yard === "none" ? 0.6 : 0.42));
  const row = top + Math.max(18, Math.round(B * 0.14));
  return { top, row, backY: yard === "none" ? top + 4 : row + 8 };
}

/** Where everything goes, in art pixels, for a box `A` × `B`. */
function layout(w: World, c: Company, A: number, B: number, band: Band): Scene {
  const all = (w.trucksByCompany.get(c.id) ?? []).filter((t) => t.status !== "retired").sort((a, b) => truckNo(a.id) - truckNo(b.id));
  const yard = c.yard;
  // A truck's place is its own in a yard; at the truck stop only the trucks there stand in the lot.
  const shown = yard === "none" ? all.filter((t) => atHome(c, t)) : all;
  // The places shown: one for each truck and up to two free ones, the free ones only while a truck still fits its place.
  const cap = yard === "none" ? Infinity : yardTrucks(w, c);
  const pitchFor = (k: number) => (k > 1 ? Math.min(104, Math.floor((A - 24 - 112) / (k - 1))) : 104);
  let n = Math.max(1, shown.length);
  for (const extra of [2, 1]) {
    const k = Math.min(cap, shown.length + extra);
    if (k > n && pitchFor(k) >= 100) {
      n = k;
      break;
    }
  }
  const fit = Math.max(1, Math.floor((A - 24 - 112) / 52) + 1);
  n = Math.min(n, fit);
  const pitch = pitchFor(n);
  const dy = Math.max(2, Math.min(6, Math.floor(B / 60)));
  const front = B - 4;
  const used = (n - 1) * pitch + 112;
  const x0 = Math.max(4, Math.floor((A - used) / 2));
  const stalls: Stall[] = [];
  for (let i = 0; i < n; i++) {
    const t = shown[i] ?? null;
    stalls.push({ no: t ? truckNo(t.id) : 0, t, home: t ? atHome(c, t) : false, x: x0 + i * pitch, y: front - (n - 1 - i) * dy });
  }
  const spares = yard === "none" ? [] : trailersOf(w, c.id).filter((tr) => tr.lease === "owned" && tr.status !== "hooked" && tr.status !== "gone");
  const slots = yard === "none" || !w.cfg.assets.enabled ? 0 : Math.min(trailerCap(w, c), Math.max(1, Math.floor((A - 12) / SLOT_W)));
  const sec = c.yardSecurity ?? {};
  return { yard, A, B, stalls, pitch, trailers: spares.slice(0, slots).map((tr) => tr.type), slots, band, security: Object.keys(sec).filter((k) => sec[k as keyof typeof sec]) };
}

/** The lot, drawn at one art pixel to a pixel. */
function draw(ctx: CanvasRenderingContext2D, s: Scene, done: () => void): void {
  const { A, B, yard } = s;
  ctx.clearRect(0, 0, A, B);
  const { top, row, backY } = geometry(yard, B);
  // The asphalt: a ramp from the back to the front with a fleck of grit, in whole pixels; under the trailers' row a band
  // of paler concrete.
  const ground = ctx.createImageData(A, B - top);
  const back = yard === "none" ? [86, 78, 92] : [94, 86, 98];
  const near = yard === "none" ? [52, 46, 60] : [58, 52, 64];
  for (let y = 0; y < B - top; y++) {
    const f = y / Math.max(1, B - top - 1);
    const apron = yard !== "none" && y + top <= row + 3 ? 16 : 0;
    for (let x = 0; x < A; x++) {
      const o = (y * A + x) * 4;
      const grit = (hash(x, y + top, 7) - 0.5) * 12 + (hash(x >> 3, (y + top) >> 2, 9) - 0.5) * 8;
      ground.data[o] = back[0]! + (near[0]! - back[0]!) * f + grit + apron;
      ground.data[o + 1] = back[1]! + (near[1]! - back[1]!) * f + grit + apron;
      ground.data[o + 2] = back[2]! + (near[2]! - back[2]!) * f + grit + apron * 0.8;
      ground.data[o + 3] = 255;
    }
  }
  ctx.putImageData(ground, 0, top);
  // Oil and patched cracks, the same every time for a box this size.
  ctx.fillStyle = "rgba(14, 10, 18, 0.22)";
  for (let i = 0; i < Math.round(A / 40); i++) {
    const x = Math.round(hash(i, 3, 31) * A);
    const y = Math.round(backY + hash(i, 4, 32) * (B - backY - 4));
    const len = 6 + Math.round(hash(i, 5, 33) * 14);
    ctx.fillRect(x, y, len, 2);
    ctx.fillRect(x + 2, y - 1, len - 4, 1);
  }
  ctx.fillStyle = "rgba(20, 16, 26, 0.5)";
  for (let i = 0; i < Math.round(A / 90); i++) {
    let x = Math.round(hash(i, 6, 34) * A);
    let y = Math.round(backY + 4 + hash(i, 7, 35) * (B - backY - 10));
    for (let j = 0; j < 14; j++) {
      ctx.fillRect(x, y, 2, 1);
      x += 2;
      y += hash(i, j, 36) < 0.5 ? 0 : hash(i, j, 37) < 0.5 ? 1 : -1;
    }
  }
  // The lot's edge: a kerb of light concrete.
  ctx.fillStyle = "#958c9c";
  ctx.fillRect(0, top, A, 1);
  ctx.fillStyle = "#5d5664";
  ctx.fillRect(0, top + 1, A, 1);
  if (yard !== "none") {
    // The fence: posts, a top rail and chain link between, over the painting behind.
    const fh = Math.max(10, Math.round(B * 0.06));
    ctx.fillStyle = "rgba(196, 204, 220, 0.3)";
    for (let y = top - fh + 1; y < top; y++) for (let x = 0; x < A; x++) if ((x + y) % 4 === 0 || (x - y + 4000) % 4 === 0) ctx.fillRect(x, y, 1, 1);
    ctx.fillStyle = "#3a3346";
    ctx.fillRect(0, top - fh, A, 1);
    for (let x = 3; x < A; x += 22) ctx.fillRect(x, top - fh - 1, 2, fh + 1);
    // The trailers' row along the fence, each in its place.
    const slotW = SLOT_W;
    const x0 = Math.max(4, Math.floor((A - s.slots * slotW) / 2));
    for (let i = 0; i < s.slots; i++) {
      const x = x0 + i * slotW;
      const eq = s.trailers[i];
      // Its place: two short white marks on the ground at each end.
      ctx.fillStyle = "rgba(240, 232, 214, 0.55)";
      ctx.fillRect(x + 3, row + 1, 6, 1);
      ctx.fillRect(x + slotW - 9, row + 1, 6, 1);
      if (!eq) continue;
      const cut = trailerCut(eq, done);
      if (!cut) continue;
      const tx = x + Math.floor((slotW - cut.width) / 2);
      const ty = row - cut.height + 1;
      // A shadow under it, and the legs it stands on at its nose, where a tractor would carry it.
      ctx.fillStyle = "rgba(10, 8, 16, 0.35)";
      ctx.fillRect(tx + 2, row, cut.width - 2, 2);
      ctx.drawImage(cut, tx, ty);
      ctx.fillStyle = "#2a2430";
      const leg = tx + cut.width - Math.max(10, Math.round(cut.width * 0.16));
      const legTop = ty + Math.round(cut.height * 0.72);
      ctx.fillRect(leg, legTop, 2, row - legTop);
      ctx.fillRect(leg - 1, row - 1, 4, 1);
    }
    // The painted line between the trailers' row and the trucks' places.
    ctx.fillStyle = "rgba(232, 197, 71, 0.8)";
    for (let x = 0; x < A; x += 10) ctx.fillRect(x, row + 5, 6, 1);
  }
  // The trucks' places: lines on the ground; the place of a truck out on the road keeps its number painted in it.
  const line = yard === "none" ? "rgba(240, 236, 226, 0.7)" : "rgba(232, 197, 71, 0.85)";
  for (const st of s.stalls) {
    // The place's two side lines, leaning toward the back of the lot the way the trucks stand.
    const lean = Math.round((st.y - backY) * 0.22);
    for (const side of [0, s.pitch]) {
      const bx = st.x + side - 6;
      ctx.fillStyle = line;
      for (let y = backY; y <= st.y; y++) ctx.fillRect(bx - Math.round(((st.y - y) / Math.max(1, st.y - backY)) * lean), y, 2, 1);
    }
    if (yard !== "none" && st.t && !st.home) {
      const sz = Math.max(3, Math.round(B / 70));
      paintNumber(ctx, st.no, st.x + s.pitch / 2 - 6 - lean / 2, Math.round((backY + st.y) / 2 - 2.5 * sz), sz, "rgba(240, 232, 214, 0.8)");
    }
  }
  for (const st of s.stalls) {
    if (!st.t || !st.home) continue;
    const im = img(MAKE[st.t.tier], done);
    if (!im) continue;
    // Centred in its place, its wheels on the place's front line.
    const x = truckX(st, s.pitch);
    ctx.fillStyle = "rgba(10, 8, 16, 0.4)";
    ctx.fillRect(x + 14, st.y - 5, 100, 4);
    ctx.drawImage(im, x, st.y - im.naturalHeight + 4);
  }
  // What has been built to be seen: lamps, a camera, a guard's booth, a gate.
  const has = (k: string) => s.security.includes(k);
  if (yard !== "none" && has("yardGate")) {
    ctx.fillStyle = "#c9c2b0";
    ctx.fillRect(A - 30, top - 18, 26, 2);
    for (let x = A - 30; x < A - 4; x += 4) ctx.fillRect(x, top - 18, 1, 18);
    ctx.fillStyle = "#d84a3a";
    ctx.fillRect(A - 30, top - 20, 26, 2);
  }
  if (yard !== "none" && has("yardGuard")) {
    ctx.fillStyle = "#4a4458";
    ctx.fillRect(6, top - 20, 18, 22);
    ctx.fillStyle = "#ffd96a";
    ctx.fillRect(10, top - 15, 10, 6);
  }
  if (yard !== "none" && has("yardCameras")) {
    ctx.fillStyle = "#2a2430";
    ctx.fillRect(Math.round(A * 0.5), top - 30, 2, 30);
    ctx.fillRect(Math.round(A * 0.5) - 4, top - 31, 7, 3);
    ctx.fillStyle = "#d84a3a";
    ctx.fillRect(Math.round(A * 0.5) - 4, top - 30, 1, 1);
  }
  const lamps = yard !== "none" && has("yardLighting") ? [Math.round(A * 0.25), Math.round(A * 0.75)] : [];
  for (const x of lamps) {
    ctx.fillStyle = "#2a2430";
    ctx.fillRect(x, top - 40, 2, 40);
    ctx.fillRect(x - 6, top - 40, 8, 2);
  }
  const tint = TINT[s.band];
  if (tint) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, A, B);
    ctx.globalCompositeOperation = "source-over";
  }
  if (s.band === "night" || s.band === "dusk")
    for (const x of lamps) {
      // A pool of sodium light under each lamp, in rings of whole pixels.
      for (let r = 34; r > 0; r -= 6) {
        ctx.fillStyle = `rgba(255, 210, 120, ${0.05 + (34 - r) * 0.004})`;
        ctx.fillRect(x - r * 1.6, top + 10 - r * 0.3, r * 3.2, r * 0.9);
      }
      ctx.fillStyle = "#ffd96a";
      ctx.fillRect(x - 6, top - 38, 6, 2);
    }
}

/** The picture of the company's place, with a tap target over each truck's place that opens the truck. */
export function PlaceStage({ c, compact }: { c: Company; compact?: boolean }): JSX.Element {
  useData();
  const w = S.game!.w;
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; dpr: number } | null>(null);
  const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const dpr = globalThis.devicePixelRatio || 1;
      setSize((s) => (s && s.w === Math.round(r.width) && s.h === Math.round(r.height) && s.dpr === dpr ? s : { w: Math.round(r.width), h: Math.round(r.height), dpr }));
    };
    measure();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const band = bandOf(Math.floor(clockMin() / 60) % 24);
  // Whole device pixels per art pixel: the truck's card about a third of the box's height.
  const u = size ? Math.max(1, Math.round((size.h * 0.34 * size.dpr) / 96)) : 1;
  const A = size ? Math.floor((size.w * size.dpr) / u) : 0;
  const B = size ? Math.floor((size.h * size.dpr) / u) : 0;
  const scene = size && A > 0 && B > 0 ? layout(w, c, A, B, band) : null;
  // What the picture shows, as one key: it is drawn again only when this changes.
  const key = scene ? JSON.stringify([scene.yard, A, B, u, band, scene.stalls.map((x) => [x.no, x.home, x.t?.tier ?? ""]), scene.trailers.map((e) => rig(e)), scene.slots, scene.security, loaded]) : "";
  useEffect(() => {
    const el = cv.current;
    if (!el || !scene || !size) return;
    const off = document.createElement("canvas");
    off.width = A;
    off.height = B;
    const ox = off.getContext("2d")!;
    ox.imageSmoothingEnabled = false;
    draw(ox, scene, () => setLoaded((n) => n + 1));
    el.width = A * u;
    el.height = B * u;
    const ctx = el.getContext("2d")!;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.drawImage(off, 0, 0, A * u, B * u);
  }, [key]);
  const k = size ? u / size.dpr : 1;
  const home = w.net.hubs[c.homeHub]?.name ?? "";
  const open = (t: Truck) => {
    selectTruck(t.id);
    setTab("fleet");
  };
  return (
    <div ref={box} class={cls("placestage", compact && "compact", c.yard === "none" && "nolot", band === "night" && "night")}>
      <Window name={c.yard === "none" ? "truckstop" : "yard"} fallback="yard" />
      <canvas ref={cv} class="placelot" aria-hidden="true" style={size ? { width: `${A * k}px`, height: `${B * k}px` } : undefined} />
      {compact ? null : (
        <div class="placename">
          <h3>{c.name}</h3>
          <p>{c.yard === "none" ? PLACE.noYardAt(home) : PLACE.yardAt(c.yard === "large" ? PLACE.large : PLACE.small, home)}</p>
        </div>
      )}
      {scene
        ? scene.stalls.map((st) =>
            st.t ? (
              <button
                type="button"
                key={st.t.id}
                class={cls("placespot", st.home && "home")}
                style={{ left: `${(truckX(st, scene.pitch) + 8) * k}px`, top: `${(st.y - 84) * k}px`, width: `${112 * k}px`, height: `${86 * k}px` }}
                aria-label={PLACE.spot(st.no, st.home)}
                {...help("place.spot", { arg: `Truck ${st.no}` })}
                onClick={() => open(st.t!)}
              >
                {st.home ? <b class="placeno">{st.no}</b> : null}
              </button>
            ) : null,
          )
        : null}
    </div>
  );
}

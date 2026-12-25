import type { Equipment } from "@lanes/config";
import { placeRoute, type Company, type World } from "@lanes/engine";
import { LOGO, rig } from "./assets.js";
import { fitProjection, type Projection } from "./map.js";
import { ASSETS, drawRain, hasAsset, MAP_H, MAP_W, mapLevel, seasonOf, tileSprite, vfxSprite } from "./mapart.js";
import { atlasUrl, kitData } from "./menuart.js";
import { shortDate } from "./format.js";
import { cityOfName, type LaneEnds } from "./placewords.js";
import { bandOf, gradeForBand, type Band } from "./ui/CityPicture.js";
import { weatherAt, type WeatherKind } from "./weather.js";

/**
 * A picture to send: one 1080 × 1350 card drawn from the game's own art, made only when asked for and let go after.
 * The destination's painting at the hour (cityviews, the city pane's choice of painting), the company's own rig in its
 * colours with its trailer, a piece of the painted map with the road taken, the figures, the company's name and mark,
 * and LANES with the page's address. Three layouts: a haul, a trophy or a record, a month. Pixel art is drawn at whole
 * scales with smoothing off and never mirrored.
 */

export const CARD_W = 1080;
export const CARD_H = 1350;

/** A lane on the map, as place indices (w.net.places). */
export interface Lane {
  from: number;
  to: number;
}

interface Base {
  company: string;
  /** The rig in the picture. */
  eq: Equipment;
  /** The hub whose painting heads the card, and the game minute it is lit for. */
  hub: number;
  minute: number;
  /** The lanes drawn on the map; none marks the hub alone. */
  lanes: Lane[];
}
export type PostcardSpec =
  | (Base & { kind: "haul"; profitFd: number; from: string; to: string; miles: number | null; onTime: boolean; day: number })
  | (Base & { kind: "trophy"; name: string; line: string; mark: readonly string[]; day: number })
  | (Base & { kind: "record"; name: string; value: string; sub: string; day: number | null })
  | (Base & { kind: "month"; month: string; profitFd: number; kept: boolean; loads: number; onTimePct: number | null; miles: number });

/** The card's own words. */
export const CARD = {
  delivered: (onTime: boolean) => (onTime ? "Delivered on time" : "Delivered"),
  profit: "FD profit",
  loss: "FD loss",
  kept: "FD kept",
  trophy: "Trophy won",
  record: "Company record",
  month: (m: string) => `${m}: the month`,
  miles: (mi: string) => `${mi} mi`,
  loads: (n: number) => (n === 1 ? "1 load" : `${n.toLocaleString("en-US")} loads`),
  onTime: (p: string) => `${p} on time`,
};

const INK = "#1a1220";
const PANEL = "#241a2c";
const PAPER = "#f3e6d2";
const SOFT = "#cdb6c4";
const GOOD = "#86e09a";
const BAD = "#ff8a8a";
const GOLD = "#f8c860";
const ROUTE = "#3fd9c4";
const DISPLAY = `"Pixelify Sans", "Inter", system-ui, sans-serif`;
const BODY = `"Inter", system-ui, sans-serif`;
const MONO = `"JetBrains Mono", "SF Mono", ui-monospace, monospace`;

/** The painting is drawn at 2×: the middle 540 of its 688 columns fill the card's width. */
const PIC_SCALE = 2;
const PIC_H = 384 * PIC_SCALE;
const ROAD_Y = PIC_H;
const ROAD_H = 40;
const FOOT_H = 150;
const FOOT_Y = CARD_H - FOOT_H;

// --- What a card is drawn from -----------------------------------------------------------------------------------

const byName = new WeakMap<World, Map<string, number[]>>();
/**
 * A place by its name (the pay card and the month's loads keep names): the one at `prefer` when it bears the name, else
 * the largest of that name; null when none does. With freight.districts on, more names stand twice, some with the same
 * state and market, so the cards keep the lane's own places (placewords.ts laneEnds) and `prefer` is that place.
 */
export function placeNamed(w: World, name: string, prefer?: number): number | null {
  let m = byName.get(w);
  if (!m) {
    m = new Map();
    w.net.places.forEach((p, i) => {
      const xs = m!.get(p.name) ?? [];
      xs.push(i);
      m!.set(p.name, xs);
    });
    byName.set(w, m);
  }
  const xs = m.get(name);
  if (!xs?.length) return null;
  if (prefer !== undefined && xs.includes(prefer)) return prefer;
  return xs.reduce((a, b) => (w.net.places[b]!.pop > w.net.places[a]!.pop ? b : a));
}

/** The road miles of a lane, as the engine sets a load's (freight.ts routeLoad), or null with no route. */
export function laneMiles(w: World, l: Lane): number | null {
  const r = l.from === l.to ? null : placeRoute(w, l.from, l.to);
  return r ? Math.max(1, Math.round(r.miles)) : null;
}

/** The company's rig for the picture: the given truck's trailer, else its lowest-numbered truck's, else a van. */
export function rigOf(w: World, c: Company, truckId?: number): Equipment {
  const t = truckId !== undefined ? w.trucks[truckId - 1] : undefined;
  if (t && t.companyId === c.id) return t.trailer;
  const own = (w.trucksByCompany.get(c.id) ?? []).filter((x) => x.status !== "retired").sort((a, b) => a.id - b.id);
  return own[0]?.trailer ?? "van";
}

/** A delivery's card from what the pay card holds: its lane by name, the minute in its key (`load@minute`), its truck. */
export function haulSpec(w: World, c: Company, card: LaneEnds & { from: string; to: string; lateH: number; truckId?: number; key?: string }, profitFd: number): PostcardSpec {
  const t = card.truckId !== undefined ? w.trucks[card.truckId - 1] : undefined;
  const at = Number(card.key?.split("@")[1]);
  const minute = Number.isFinite(at) ? at : w.t;
  const to = placeNamed(w, card.to, card.toPlace ?? t?.place);
  const from = placeNamed(w, card.from, card.fromPlace);
  const lanes = from !== null && to !== null ? [{ from, to }] : [];
  const hub = to !== null ? w.net.places[to]!.market : c.homeHub;
  return { kind: "haul", company: c.name, eq: rigOf(w, c, card.truckId), hub, minute, lanes, profitFd, from: cityOfName(card.from), to: cityOfName(card.to), miles: lanes.length ? laneMiles(w, lanes[0]!) : null, onTime: card.lateH <= 0, day: Math.floor(minute / 1440) };
}

/** The golden hour (the paintings' own light) of a day, for the cards that have no hour of their own. */
const golden = (day: number): number => day * 1440 + 18 * 60;

/** A won trophy's card, over the home city at the golden hour of the day it was won. */
export function trophySpec(w: World, c: Company, t: { name: string; line: string; mark: readonly string[]; day: number }): PostcardSpec {
  return { kind: "trophy", company: c.name, eq: rigOf(w, c), hub: c.homeHub, minute: golden(t.day), lanes: [], name: t.name, line: t.line, mark: t.mark, day: t.day };
}

/** A record's card: a load's over its destination with its lane on the map, the rest over the home city. */
export function recordSpec(w: World, c: Company, r: { name: string; value: string; sub: string; day: number | null; lane?: Lane }): PostcardSpec {
  const day = r.day ?? Math.floor(w.t / 1440);
  const hub = r.lane ? w.net.places[r.lane.to]?.market ?? c.homeHub : c.homeHub;
  return { kind: "record", company: c.name, eq: rigOf(w, c), hub, minute: golden(day), lanes: r.lane ? [r.lane] : [], name: r.name, value: r.value, sub: r.sub, day: r.day };
}

/** A month's card: its loads' lanes, where the page saw them (payday.ts), over the home city on the month's last day. */
export function monthSpec(w: World, c: Company, m: { month: string; profitFd: number; kept: boolean; loads: number; onTimePct: number | null; miles: number; closedDay: number; lanes: (LaneEnds & { from: string; to: string })[] }): PostcardSpec {
  const seen = new Set<string>();
  const lanes: Lane[] = [];
  for (const l of m.lanes) {
    const from = placeNamed(w, l.from, l.fromPlace);
    const to = placeNamed(w, l.to, l.toPlace);
    if (from === null || to === null || seen.has(`${from}:${to}`)) continue;
    seen.add(`${from}:${to}`);
    lanes.push({ from, to });
  }
  return { kind: "month", company: c.name, eq: rigOf(w, c), hub: c.homeHub, minute: golden(m.closedDay), lanes: lanes.slice(0, 40), month: m.month, profitFd: m.profitFd, kept: m.kept, loads: m.loads, onTimePct: m.onTimePct, miles: m.miles };
}

// --- Loading ----------------------------------------------------------------------------------------------------

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

/** Waits for the faces the card is set in, a short while at most (the system faces stand in). */
async function fontsReady(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts?.load) return;
  const all = Promise.all([`600 48px "Pixelify Sans"`, `700 120px "JetBrains Mono"`, `500 34px "Inter"`, `600 34px "Inter"`].map((f) => document.fonts.load(f).catch(() => [])));
  await Promise.race([all, new Promise((r) => setTimeout(r, 700))]);
}

/** The painting for an hour and a weather, as the city pane picks it (ui/CityPicture.tsx), and the band grade still to apply. */
function paintingFor(hubId: string, band: Band, kind: WeatherKind): { path: string; grade: Band | null } {
  const has = (v: string) => hasAsset(`cityviews/${hubId}${v}.png`);
  const at = (v: string, grade: Band | null = null) => ({ path: `cityviews/${hubId}${v}.png`, grade });
  const daytime = band === "morning" || band === "midday" || band === "afternoon";
  if (band === "night") return has("-night") ? at("-night") : at("", "night");
  if (kind === "snow" && has("-snow")) return at("-snow");
  if ((kind === "rain" || kind === "storm" || kind === "fog") && has("-rain")) return at("-rain");
  if (daytime && has("-day")) return at("-day");
  return at("", band);
}

/** What the weather lays over the painting: a wash, and the painted rain or snow. */
const WASH: Partial<Record<WeatherKind, string>> = { rain: "#b4bccc", storm: "#9aa2b4", fog: "#e2e4e8", cloud: "#dde0e8", snow: "#f2f4fa" };

// --- Drawing ----------------------------------------------------------------------------------------------------

let proj: Projection | null = null;
const mapProj = (): Projection => (proj ??= fitProjection(MAP_W, MAP_H));

/** A lane's road as level-0 map points: the place, each geometry point of the route's edges, the other place. */
function lanePoints(w: World, l: Lane): [number, number][] {
  const P = mapProj();
  const a = w.net.places[l.from];
  const b = w.net.places[l.to];
  if (!a || !b) return [];
  const pts: [number, number][] = [P.project(a.lon, a.lat)];
  const r = l.from === l.to ? null : placeRoute(w, l.from, l.to);
  const roads = w.net.roads;
  if (r && roads) {
    for (const signed of r.edges) {
      const e = roads.edges[signed >= 0 ? signed : -signed - 1]!;
      for (let n = 0; n < e.gn; n++) {
        const k = signed >= 0 ? e.g0 + n : e.g0 + e.gn - 1 - n;
        pts.push(P.project(roads.lon[k]!, roads.lat[k]!));
      }
    }
  }
  pts.push(P.project(b.lon, b.lat));
  return pts;
}

/** Text that fits a width: the face shrunk a step at a time down to `min` px, then cut with an ellipsis. */
function fitText(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, px: number, min: number, maxW: number): number {
  let size = px;
  ctx.font = font(size);
  while (ctx.measureText(text).width > maxW && size > min) ctx.font = font((size -= 2));
  return size;
}
function clipText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
/** Words wrapped to a width, at most `lines` lines (the last cut with an ellipsis). */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, lines: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const word of text.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width <= maxW || !cur) cur = next;
    else {
      out.push(cur);
      cur = word;
    }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    kept[lines - 1] = clipText(ctx, `${kept[lines - 1]} ${out.slice(lines).join(" ")}`, maxW);
    return kept;
  }
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The painting at its hour and weather across the card's top, 2× with smoothing off. */
async function drawPainting(ctx: CanvasRenderingContext2D, w: World, hub: number, minute: number): Promise<{ band: Band; kind: WeatherKind }> {
  const h = w.net.hubs[hub] ?? w.net.hubs[0]!;
  const hour = (minute / 60) % 24;
  const band = bandOf(hour);
  const kind = weatherAt(h.lon, h.lat, Math.floor(minute / 1440), hour, w.seed).kind;
  const pick = paintingFor(h.id, band, kind);
  const img = (await loadImage(ASSETS + pick.path)) ?? (pick.path !== `cityviews/${h.id}.png` ? await loadImage(`${ASSETS}cityviews/${h.id}.png`) : null);
  if (!img) {
    const g = ctx.createLinearGradient(0, 0, 0, PIC_H);
    g.addColorStop(0, "#3a2a4a");
    g.addColorStop(1, "#ff9a4a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, CARD_W, PIC_H);
    return { band, kind };
  }
  // Graded once at the painting's own size, then drawn up.
  const off = document.createElement("canvas");
  off.width = img.width;
  off.height = img.height;
  const o = off.getContext("2d")!;
  o.drawImage(img, 0, 0);
  if (pick.grade && pick.grade !== "golden") {
    const id = o.getImageData(0, 0, off.width, off.height);
    gradeForBand(id.data, pick.grade);
    o.putImageData(id, 0, 0);
  }
  const sw = CARD_W / PIC_SCALE;
  const sx = Math.max(0, Math.round((off.width - sw) / 2));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, sx, 0, sw, off.height, 0, 0, CARD_W, off.height * PIC_SCALE);
  off.width = off.height = 0;
  // The weather over it: a wash on what the painting doesn't already show, then the painted rain or snow.
  const wash = WASH[kind];
  const painted = pick.path.endsWith("-rain.png") || pick.path.endsWith("-snow.png");
  if (wash && !painted) {
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = band === "night" ? "#8890a8" : wash;
    ctx.fillRect(0, 0, CARD_W, PIC_H);
    ctx.restore();
  }
  const now = minute * 997;
  if (kind === "rain" || kind === "storm") {
    const sp = vfxSprite("rain");
    if (sp) drawRain(ctx, sp, now, 0, 0, CARD_W, PIC_H, PIC_SCALE, band === "night" ? 0.7 : 0.85);
    else rainStrokes(ctx, now);
  } else if (kind === "snow") {
    const sp = vfxSprite("snow");
    // Two layers of the painted flakes at whole scales: a far one at 1×, a near one at 2×.
    if (sp) {
      tileSprite(ctx, sp, now, 0, 0, 0, CARD_W, PIC_H, 1, 0.5, 37, 11);
      tileSprite(ctx, sp, now, 0, 0, 0, CARD_W, PIC_H, PIC_SCALE, 0.8, 0, 0);
    }
  }
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = false;
  return { band, kind };
}

/** Rain as the scenes draw it before the painted tile decodes. */
function rainStrokes(ctx: CanvasRenderingContext2D, seed: number): void {
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#cfe0ff";
  for (let i = 0; i < 420; i++) {
    const x = ((Math.sin(i * 12.9898 + seed) * 43758.5453) % 1 + 1) % 1;
    const y = ((Math.sin(i * 78.233 + seed) * 12345.678) % 1 + 1) % 1;
    ctx.fillRect(Math.round(x * CARD_W), Math.round(y * PIC_H), 2, 14);
  }
  ctx.restore();
}

/** The road the rig stands on, along the seam between the painting and the figures. */
function drawRoad(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = "#2b2630";
  ctx.fillRect(0, ROAD_Y, CARD_W, ROAD_H);
  ctx.fillStyle = "#3b3540";
  ctx.fillRect(0, ROAD_Y, CARD_W, 4);
  ctx.fillStyle = GOLD;
  for (let x = 12; x < CARD_W; x += 64) ctx.fillRect(x, ROAD_Y + ROAD_H / 2 - 2, 32, 4);
}

/** The rig, 2× from its side view, its wheels on the road. */
async function drawRig(ctx: CanvasRenderingContext2D, eq: Equipment): Promise<void> {
  const img = await loadImage(rig(eq));
  if (!img) return;
  const s = 2;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, img.width, img.height, 36, ROAD_Y + ROAD_H - 6 - img.height * s, img.width * s, img.height * s);
}

/** The company's mark and name on a plate at the top left of the painting. */
async function drawCompany(ctx: CanvasRenderingContext2D, name: string): Promise<void> {
  const k = kitData();
  const piece = k?.icons?.pieces?.company;
  const icon = k && piece ? await loadImage(atlasUrl(k.icons.image)) : null;
  const size = 64;
  const pad = 18;
  ctx.font = `600 44px ${DISPLAY}`;
  const label = clipText(ctx, name, CARD_W - 2 * 36 - 2 * pad - (icon ? size + 16 : 0));
  const tw = ctx.measureText(label).width;
  const w = pad * 2 + (icon ? size + 16 : 0) + tw;
  const h = size + 2 * 14;
  ctx.fillStyle = "rgba(26,18,32,0.9)";
  roundRect(ctx, 36, 36, w, h, 14);
  ctx.fill();
  if (icon && piece) {
    // The kit's icons are drawn smoothly scaled from their 96-px cells, as the page draws them.
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(icon, piece.x, piece.y, piece.w, piece.h, 36 + pad, 36 + 14, size, size);
    ctx.imageSmoothingEnabled = false;
  }
  ctx.fillStyle = PAPER;
  ctx.textBaseline = "middle";
  ctx.fillText(label, 36 + pad + (icon ? size + 16 : 0), 36 + h / 2 + 2);
  ctx.textBaseline = "alphabetic";
}

/** LANES and the page's address on a strip of paper at the foot. */
async function drawFoot(ctx: CanvasRenderingContext2D, host: string): Promise<void> {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, FOOT_Y, CARD_W, FOOT_H);
  const logo = await loadImage(LOGO);
  // The logo at its own size, 512 × 128.
  if (logo) ctx.drawImage(logo, 20, FOOT_Y + Math.round((FOOT_H - logo.height) / 2));
  if (host) {
    ctx.fillStyle = INK;
    ctx.textAlign = "right";
    fitText(ctx, host, (px) => `600 ${px}px ${BODY}`, 34, 22, CARD_W - 560 - 40);
    ctx.fillText(host, CARD_W - 40, FOOT_Y + FOOT_H / 2 + 12);
    ctx.textAlign = "left";
  }
}

/**
 * A piece of the painted map with the lanes on it, in a frame: the largest whole scale (or whole fraction) at which every
 * lane fits, centred on them, the road a bright line with the start a ring and the end a gold pin.
 */
function drawMap(ctx: CanvasRenderingContext2D, w: World, lanes: Lane[], hub: number, minute: number, x: number, y: number, bw: number, bh: number): void {
  const P = mapProj();
  const roads = lanes.map((l) => lanePoints(w, l)).filter((p) => p.length >= 2);
  const home = w.net.hubs[hub];
  const pts = roads.length ? roads.flat() : home ? [P.project(home.lon, home.lat)] : [];
  let x0 = Math.min(...pts.map((p) => p[0]));
  let x1 = Math.max(...pts.map((p) => p[0]));
  let y0 = Math.min(...pts.map((p) => p[1]));
  let y1 = Math.max(...pts.map((p) => p[1]));
  if (!pts.length) (x0 = 0), (x1 = MAP_W), (y0 = 0), (y1 = MAP_H);
  const margin = 28;
  const needW = x1 - x0 + 2 * margin;
  const needH = y1 - y0 + 2 * margin;
  const scales = [4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4];
  // A pin alone stands in its region, not in a street plan.
  const s = scales.filter((k) => roads.length || k <= 2).find((k) => needW * k <= bw && needH * k <= bh) ?? 1 / 4;
  const season = seasonOf(Math.min(11, Math.floor((Math.floor(minute / 1440) % 365) / 30)) + 1);
  // Level 1 (2× the country's pixels) when the scale is 2 or 4 and it has decoded, else level 0.
  const fine = s >= 2 && s % 2 === 0 ? mapLevel(season, 2) : null;
  const lvl = fine && fine.scale === 2 ? fine : mapLevel(season, 1);
  const srcW = bw / s;
  const srcH = bh / s;
  let cx = (x0 + x1) / 2 - srcW / 2;
  let cy = (y0 + y1) / 2 - srcH / 2;
  cx = srcW >= MAP_W ? (MAP_W - srcW) / 2 : Math.max(0, Math.min(MAP_W - srcW, cx));
  cy = srcH >= MAP_H ? (MAP_H - srcH) / 2 : Math.max(0, Math.min(MAP_H - srcH, cy));
  // Whole map pixels, so every one lands on whole card pixels.
  cx = Math.round(cx);
  cy = Math.round(cy);
  ctx.save();
  ctx.fillStyle = PAPER;
  ctx.fillRect(x - 8, y - 8, bw + 16, bh + 16);
  ctx.beginPath();
  ctx.rect(x, y, bw, bh);
  ctx.clip();
  ctx.fillStyle = "#2a3a5a";
  ctx.fillRect(x, y, bw, bh);
  if (lvl) {
    const k = lvl.scale;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lvl.img, cx * k, cy * k, srcW * k, srcH * k, x, y, bw, bh);
  }
  const at = (p: [number, number]): [number, number] => [x + (p[0] - cx) * s, y + (p[1] - cy) * s];
  const many = roads.length > 1;
  for (const pass of [0, 1]) {
    for (const r of roads) {
      ctx.beginPath();
      r.forEach((p, i) => {
        const [px, py] = at(p);
        if (i) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      });
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = pass ? ROUTE : "rgba(26,18,32,0.75)";
      ctx.lineWidth = (many ? 4 : 7) + (pass ? 0 : 6);
      ctx.stroke();
    }
  }
  const pin = (p: [number, number], fill: string, r: number) => {
    const [px, py] = at(p);
    ctx.beginPath();
    ctx.arc(px, py, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  if (roads.length) {
    for (const r of roads) pin(r[0]!, PAPER, many ? 6 : 9);
    for (const r of roads) pin(r[r.length - 1]!, GOLD, many ? 7 : 12);
  } else if (pts.length) pin(pts[0]!, GOLD, 12);
  ctx.restore();
}

/** A trophy's drawn mark, huge, gold on a dark plate. */
function drawMark(ctx: CanvasRenderingContext2D, mark: readonly string[], x: number, y: number, bw: number, bh: number): void {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, bw, bh, 18);
  ctx.fill();
  const n = Math.max(1, mark.length);
  const k = Math.floor((Math.min(bw, bh) - 64) / n);
  const ox = Math.round(x + (bw - k * n) / 2);
  const oy = Math.round(y + (bh - k * n) / 2);
  const cell = (fill: string, d: number) => {
    ctx.fillStyle = fill;
    mark.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && ctx.fillRect(ox + i * k + d, oy + j * k + d, k, k)));
  };
  cell("#000000", Math.max(4, Math.round(k / 4)));
  cell(GOLD, 0);
}

/** The figure large, with its unit after it on the same baseline. */
function drawFigure(ctx: CanvasRenderingContext2D, fig: string, unit: string, colour: string, x: number, y: number, maxW: number): void {
  ctx.fillStyle = colour;
  const unitFont = `600 40px ${BODY}`;
  ctx.font = unitFont;
  const uw = unit ? ctx.measureText(unit).width + 18 : 0;
  fitText(ctx, fig, (px) => `700 ${px}px ${MONO}`, 132, 72, maxW - uw);
  ctx.fillText(fig, x, y);
  const fw = ctx.measureText(fig).width;
  if (unit) {
    ctx.font = unitFont;
    ctx.fillStyle = SOFT;
    ctx.fillText(unit, x + fw + 18, y);
  }
}

const signed = (fd: number): string => `${fd < -0.5 ? "−" : "+"}${Math.abs(Math.round(fd)).toLocaleString("en-US")}`;

/**
 * Draws the card. The caller owns the canvas it gets back and lets it go (width and height 0) once it has the file.
 */
export async function drawPostcard(w: World, spec: PostcardSpec, host: string): Promise<HTMLCanvasElement> {
  const cv = document.createElement("canvas");
  cv.width = CARD_W;
  cv.height = CARD_H;
  const ctx = cv.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  await fontsReady();
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  await drawPainting(ctx, w, spec.hub, spec.minute);
  drawRoad(ctx);
  await drawRig(ctx, spec.eq);
  await drawCompany(ctx, spec.company);

  // The figures and the map share the band between the road and the foot.
  const top = ROAD_Y + ROAD_H;
  const L = 48;
  const boxW = 440;
  const boxH = FOOT_Y - top - 2 * 36;
  const boxX = CARD_W - 40 - boxW;
  const boxY = top + 36;
  const colW = boxX - 40 - L;
  ctx.textBaseline = "alphabetic";
  const label = (text: string, colour = SOFT) => {
    ctx.fillStyle = colour;
    ctx.font = `600 34px ${BODY}`;
    ctx.fillText(clipText(ctx, text.toUpperCase(), colW), L, top + 78);
  };
  const line = (text: string, yy: number, font: string, colour: string) => {
    ctx.font = font;
    ctx.fillStyle = colour;
    ctx.fillText(clipText(ctx, text, colW), L, yy);
  };
  if (spec.kind === "haul") {
    label(CARD.delivered(spec.onTime), spec.onTime ? GOOD : SOFT);
    drawFigure(ctx, signed(spec.profitFd), spec.profitFd < -0.5 ? CARD.loss : CARD.profit, spec.profitFd < -0.5 ? BAD : GOOD, L, top + 210, colW);
    const lane = `${spec.from} → ${spec.to}`;
    fitText(ctx, lane, (px) => `600 ${px}px ${DISPLAY}`, 48, 34, colW);
    ctx.fillStyle = PAPER;
    ctx.fillText(clipText(ctx, lane, colW), L, top + 290);
    line([spec.miles !== null ? CARD.miles(spec.miles.toLocaleString("en-US")) : "", shortDate(spec.day)].filter(Boolean).join(" · "), top + 350, `500 36px ${BODY}`, SOFT);
    drawMap(ctx, w, spec.lanes, spec.hub, spec.minute, boxX, boxY, boxW, boxH);
  } else if (spec.kind === "trophy") {
    label(`${CARD.trophy} · ${shortDate(spec.day)}`, GOLD);
    ctx.font = `600 72px ${DISPLAY}`;
    const name = wrap(ctx, spec.name, colW, 2);
    ctx.fillStyle = PAPER;
    name.forEach((t, i) => ctx.fillText(t, L, top + 170 + i * 76));
    ctx.font = `500 36px ${BODY}`;
    const said = wrap(ctx, spec.line, colW, name.length > 1 ? 2 : 3);
    ctx.fillStyle = SOFT;
    said.forEach((t, i) => ctx.fillText(t, L, top + 170 + name.length * 76 + 20 + i * 46));
    drawMark(ctx, spec.mark, boxX, boxY, boxW, boxH);
  } else if (spec.kind === "record") {
    label(spec.day !== null ? `${CARD.record} · ${shortDate(spec.day)}` : CARD.record, GOLD);
    line(spec.name, top + 150, `600 52px ${DISPLAY}`, PAPER);
    drawFigure(ctx, spec.value, "", GOOD, L, top + 280, colW);
    line(spec.sub, top + 350, `500 36px ${BODY}`, SOFT);
    drawMap(ctx, w, spec.lanes, spec.hub, spec.minute, boxX, boxY, boxW, boxH);
  } else {
    label(CARD.month(spec.month), SOFT);
    drawFigure(ctx, signed(spec.profitFd), spec.profitFd < -0.5 ? CARD.loss : spec.kept ? CARD.kept : CARD.profit, spec.profitFd < -0.5 ? BAD : GOOD, L, top + 210, colW);
    line([CARD.loads(spec.loads), spec.onTimePct !== null && spec.loads > 0 ? CARD.onTime(`${Math.round(spec.onTimePct * 100)}%`) : ""].filter(Boolean).join(" · "), top + 290, `600 42px ${BODY}`, PAPER);
    line(spec.miles >= 0.5 ? CARD.miles(Math.round(spec.miles).toLocaleString("en-US")) : "", top + 350, `500 36px ${BODY}`, SOFT);
    drawMap(ctx, w, spec.lanes, spec.hub, spec.minute, boxX, boxY, boxW, boxH);
  }
  await drawFoot(ctx, host);
  return cv;
}

/** The card as a PNG file, the canvas let go after. */
export async function postcardFile(w: World, spec: PostcardSpec, host: string, name: string): Promise<File | Blob | null> {
  const cv = await drawPostcard(w, spec, host);
  const blob = await new Promise<Blob | null>((done) => cv.toBlob((b) => done(b), "image/png"));
  cv.width = cv.height = 0;
  if (!blob) return null;
  return typeof File === "function" ? new File([blob], name, { type: "image/png" }) : blob;
}

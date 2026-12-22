/**
 * The wiki's diagrams: a few shapes (boxes joined by arrows, a timeline, bars, one bar split into parts), drawn as inline
 * SVG in the game's palette. Each comes in two drawings, one laid out for a wide screen and one for a phone; the page's
 * stylesheet shows the one that fits (wiki.css .dg-wide / .dg-tall). Colours are classes (.tn-*), so the stylesheet and
 * print decide them, never the article.
 */

/** A colour from the game's palette: plain, the accent, good, warn, bad, or the sunset. */
export type Tone = "plain" | "accent" | "good" | "warn" | "bad" | "sun";
const TONES: Tone[] = ["accent", "warn", "good", "sun", "bad", "plain"];

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Splits text into lines of at most `max` characters, at spaces. */
export function wrap(text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (line && line.length + 1 + w.length > max) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}
const lines = (x: number, y: number, rows: string[], cls: string, step = 16, anchor = "middle"): string =>
  rows.map((r, i) => `<text x="${x}" y="${y + i * step}" class="${cls}" text-anchor="${anchor}">${esc(r)}</text>`).join("");
const svg = (w: number, h: number, body: string, label: string, cls: string): string =>
  `<svg class="dg ${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMin meet">${body}</svg>`;
const figure = (wide: string, tall: string, caption: string | undefined, alt: string): string =>
  `<figure class="diagram">${wide}${tall}${caption ? `<figcaption>${esc(caption)}</figcaption>` : `<figcaption class="sr">${esc(alt)}</figcaption>`}</figure>`;
const arrowHead = (x: number, y: number, dir: "right" | "down"): string =>
  dir === "right" ? `<path class="dg-head" d="M${x - 8} ${y - 6} L${x} ${y} L${x - 8} ${y + 6} Z"/>` : `<path class="dg-head" d="M${x - 6} ${y - 8} L${x} ${y} L${x + 6} ${y - 8} Z"/>`;

/** One box of a flow: its label, a smaller line under it, its colour, and the word on the arrow that leads into it. */
export interface FlowStep {
  label: string;
  sub?: string;
  tone?: Tone;
  /** The word on the arrow into this box, like "pays" or "books". Not on the first box. */
  via?: string;
}

/** Boxes joined by arrows, left to right on a wide screen and top to bottom on a phone. Two to five boxes read best. */
export function flow(steps: (string | FlowStep)[], opts: { caption?: string } = {}): string {
  const s: FlowStep[] = steps.map((x) => (typeof x === "string" ? { label: x } : x));
  const alt = s.map((x, i) => (i && x.via ? `${x.via} ${x.label}` : x.label)).join(", then ");
  // Wide: boxes 150 by 76 with 64 between them.
  const BW = 150, BH = 76, GAP = 64, PAD = 8;
  const W = PAD * 2 + s.length * BW + (s.length - 1) * GAP;
  let wide = "";
  s.forEach((x, i) => {
    const bx = PAD + i * (BW + GAP);
    const label = wrap(x.label, 16).slice(0, 2);
    const sub = x.sub ? wrap(x.sub, 22).slice(0, 2) : [];
    const top = 20 + BH / 2 - ((label.length - 1) * 17 + (sub.length ? sub.length * 14 + 2 : 0)) / 2 + 5;
    wide += `<rect class="dg-box tn-${x.tone ?? "plain"}" x="${bx}" y="20" width="${BW}" height="${BH}" rx="4"/>`;
    wide += lines(bx + BW / 2, top, label, "dg-label", 17);
    if (sub.length) wide += lines(bx + BW / 2, top + label.length * 17 + 1, sub, "dg-sub", 14);
    if (i > 0) {
      const ax = bx - GAP + 4, bxEnd = bx - 4, ay = 20 + BH / 2;
      wide += `<line class="dg-line" x1="${ax}" y1="${ay}" x2="${bxEnd - 6}" y2="${ay}"/>${arrowHead(bxEnd, ay, "right")}`;
      if (x.via) wide += lines((ax + bxEnd) / 2, ay - 9, wrap(x.via, 9).slice(0, 1), "dg-via", 14);
    }
  });
  // Tall: boxes 240 by 60 with 44 between them, the arrow's word beside it.
  const TW = 240, TH = 60, TG = 44, TX = 20;
  const H = 8 + s.length * TH + (s.length - 1) * TG + 8;
  let tall = "";
  s.forEach((x, i) => {
    const by = 8 + i * (TH + TG);
    const label = wrap(x.label, 26).slice(0, 2);
    const sub = x.sub ? wrap(x.sub, 34).slice(0, 1) : [];
    const top = by + TH / 2 - ((label.length - 1) * 17 + (sub.length ? 15 : 0)) / 2 + 5;
    tall += `<rect class="dg-box tn-${x.tone ?? "plain"}" x="${TX}" y="${by}" width="${TW}" height="${TH}" rx="4"/>`;
    tall += lines(TX + TW / 2, top, label, "dg-label", 17);
    if (sub.length) tall += lines(TX + TW / 2, top + label.length * 17, sub, "dg-sub", 14);
    if (i > 0) {
      const cx = TX + TW / 2, y1 = by - TG + 4, y2 = by - 4;
      tall += `<line class="dg-line" x1="${cx}" y1="${y1}" x2="${cx}" y2="${y2 - 6}"/>${arrowHead(cx, y2, "down")}`;
      if (x.via) tall += lines(cx + 12, (y1 + y2) / 2 + 5, wrap(x.via, 12).slice(0, 1), "dg-via", 14, "start");
    }
  });
  return figure(svg(W, 20 + BH + 12, wide, alt, "dg-wide"), svg(TX * 2 + TW + 60, H, tall, alt, "dg-tall"), opts.caption, alt);
}

/** One moment on a timeline: where it falls, what happens, its colour. */
export interface Mark {
  at: number;
  label: string;
  tone?: Tone;
}

/**
 * A timeline from `from` to `to` with marks on it. `unit` writes a position as words ("Day 2", "06:00"); without it the
 * number is written as is. Wide: one line across with the marks above and below it in turn. Phone: down the page in order.
 */
export function timeline(marks: Mark[], opts: { from: number; to: number; unit?: (x: number) => string; caption?: string }): string {
  const u = opts.unit ?? ((x: number) => String(x));
  const m = [...marks].sort((a, b) => a.at - b.at);
  const alt = m.map((x) => `${u(x.at)}: ${x.label}`).join("; ");
  const span = opts.to - opts.from || 1;
  const W = 680, X0 = 40, X1 = W - 40, AY = 92;
  const xOf = (at: number) => X0 + ((Math.min(opts.to, Math.max(opts.from, at)) - opts.from) / span) * (X1 - X0);
  let wide = `<line class="dg-axis" x1="${X0}" y1="${AY}" x2="${X1}" y2="${AY}"/>`;
  // Labels take turns above and below the line; one that would run into the last on its side moves along, with a leader.
  const lastRight = [-Infinity, -Infinity];
  m.forEach((x, i) => {
    const cx = xOf(x.at);
    const side = i % 2;
    const up = side === 0;
    const rows = wrap(x.label, 18).slice(0, 2);
    const half = (Math.max(u(x.at).length, ...rows.map((r) => r.length)) * 7.2) / 2;
    const lx = Math.min(X1 + 30 - half, Math.max(X0 - 30 + half, cx, lastRight[side]! + 12 + half));
    lastRight[side] = lx + half;
    const ty = up ? AY - 20 - (rows.length - 1) * 15 - 16 : AY + 32;
    wide += `<line class="dg-tick" x1="${cx}" y1="${AY}" x2="${lx}" y2="${up ? AY - 16 : AY + 16}"/><circle class="dg-dot tn-${x.tone ?? "accent"}" cx="${cx}" cy="${AY}" r="6"/>`;
    wide += lines(lx, ty, [u(x.at)], "dg-when", 15) + lines(lx, ty + 16, rows, "dg-sub", 15);
  });
  const TW = 340, RH = 46;
  let tall = `<line class="dg-axis" x1="110" y1="14" x2="110" y2="${14 + (m.length - 1) * RH}"/>`;
  m.forEach((x, i) => {
    const y = 14 + i * RH;
    tall += `<circle class="dg-dot tn-${x.tone ?? "accent"}" cx="110" cy="${y}" r="6"/>`;
    tall += lines(98, y + 5, [u(x.at)], "dg-when", 15, "end");
    tall += lines(124, y + 5, wrap(x.label, 24).slice(0, 2), "dg-sub", 15, "start");
  });
  return figure(svg(W, AY + 84, wide, alt, "dg-wide"), svg(TW, 14 + (m.length - 1) * RH + 34, tall, alt, "dg-tall"), opts.caption, alt);
}

/** One bar: what it is, how much, its colour, and the words written at its end (else the unit's). */
export interface Bar {
  label: string;
  value: number;
  tone?: Tone;
  text?: string;
}

/** Bars side by side, one a row, longest to scale. `unit` writes a value at a bar's end. */
export function bars(rows: Bar[], opts: { unit?: (x: number) => string; max?: number; caption?: string } = {}): string {
  const u = opts.unit ?? ((x: number) => String(Math.round(x * 100) / 100));
  const max = opts.max ?? Math.max(0, ...rows.map((r) => r.value));
  const alt = rows.map((r) => `${r.label}: ${r.text ?? u(r.value)}`).join("; ");
  const draw = (W: number, LW: number, chars: number) => {
    const RH = 34;
    let b = "";
    rows.forEach((r, i) => {
      const y = 6 + i * RH;
      const len = max > 0 ? Math.max(2, (Math.max(0, r.value) / max) * (W - LW - 90)) : 2;
      b += lines(LW - 8, y + 18, wrap(r.label, chars).slice(0, 1), "dg-sub", 14, "end");
      b += `<rect class="dg-bar tn-${r.tone ?? "accent"}" x="${LW}" y="${y + 4}" width="${len}" height="20" rx="2"/>`;
      b += lines(LW + len + 6, y + 19, [r.text ?? u(r.value)], "dg-when", 14, "start");
    });
    return { b, h: 6 + rows.length * RH + 4 };
  };
  const wd = draw(600, 200, 26);
  const tl = draw(340, 116, 15);
  return figure(svg(600, wd.h, wd.b, alt, "dg-wide"), svg(340, tl.h, tl.b, alt, "dg-tall"), opts.caption, alt);
}

/** One part of a whole: what it is, how much, its colour (else the next of the palette's). */
export interface Part {
  label: string;
  value: number;
  tone?: Tone;
}

/** One bar split into its parts, to scale, with a key under it giving each part's value and share. */
export function stack(parts: Part[], opts: { unit?: (x: number) => string; caption?: string } = {}): string {
  const u = opts.unit ?? ((x: number) => String(Math.round(x * 100) / 100));
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  const tones = parts.map((p, i) => p.tone ?? TONES[i % TONES.length]!);
  const alt = parts.map((p) => `${p.label}: ${u(p.value)} (${Math.round((p.value / total) * 100)}%)`).join("; ");
  const draw = (W: number, chars: number) => {
    let x = 10;
    let b = "";
    parts.forEach((p, i) => {
      const w = (Math.max(0, p.value) / total) * (W - 20);
      b += `<rect class="dg-bar tn-${tones[i]}" x="${x}" y="8" width="${Math.max(0, w - (i < parts.length - 1 ? 2 : 0))}" height="30"/>`;
      x += w;
    });
    parts.forEach((p, i) => {
      const y = 62 + i * 26;
      b += `<rect class="dg-bar tn-${tones[i]}" x="10" y="${y - 12}" width="14" height="14"/>`;
      b += lines(32, y, wrap(p.label, chars).slice(0, 1), "dg-sub", 14, "start");
      b += lines(W - 10, y, [`${u(p.value)} · ${Math.round((p.value / total) * 100)}%`], "dg-when", 14, "end");
    });
    return { b, h: 62 + parts.length * 26 };
  };
  const wd = draw(600, 44);
  const tl = draw(340, 20);
  return figure(svg(600, wd.h, wd.b, alt, "dg-wide"), svg(340, tl.h, tl.b, alt, "dg-tall"), opts.caption, alt);
}

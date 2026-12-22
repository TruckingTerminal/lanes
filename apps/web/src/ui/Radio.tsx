import type { JSX } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { screenAt } from "../mapview.js";
import { radioOn, sayNext, unsay, type Anchor, type Heard, type Said } from "../radio.js";
import { readMemory } from "../ranks.js";
import { readKept } from "../rivals.js";
import { worldMark } from "../onboard.js";
import { clockMin, isPhone, markKey, openIntel, S, setSheet, setTab, SPEEDS, bumpData, useTick } from "../state.js";
import { help } from "../helplines.js";

/**
 * The CB radio over the map (radio.ts chooses and words the lines): small speech bubbles, each over the city or the
 * truck it is about. One at a time on a phone, two on a laptop, 8 to 12 real seconds apart at any speed; none while a
 * sheet, a dialog or the menu is open; never over the player's trucks and their tags, the zoom buttons, the follow
 * button, the phone's sheet, the laptop's console or the news strip. A tap opens what the line is about.
 */

/** Real milliseconds between lines, and how long a line stays. */
const GAP_MS: [number, number] = [8000, 12000];
const LIFE_MS = { phone: 6500, laptop: 15000 };
/** The fade out at a line's end (Full and Calm). */
const OUT_MS = 300;
/** A line found no room, or nothing to say: look again this soon. */
const RETRY_MS = 1500;
/** A line gone sooner than this was never read: it goes back among the lines heard, to be tried again. */
const READ_MS = 2500;
/** How long a line keeps its place while something crosses it. */
const LOST_MS = 500;

type Box = { l: number; t: number; r: number; b: number };
interface Bubble {
  id: number;
  said: Said;
  born: number;
  life: number;
  /** Above its point (its tail down) or below it (its tail up). */
  up: boolean;
  /** Its measured size, once drawn. */
  w: number;
  h: number;
  /** Where it stood last frame, relative to the map. */
  box: Box | null;
  /** Its tail's x within the bubble, or null when it stands at the map's edge for a place out of view. */
  tail: number | null;
  /** Since when it has had no room to stand, or null. */
  lost: number | null;
}

const hits = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
const boxOf = (el: Element | null | undefined, o: DOMRect): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width && r.height ? { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top } : null;
};

/** Whatever stands open over the map and silences the radio: a dialog (the confirm, the city pane, a sheet), the menu, a full phone sheet. */
function hushed(): boolean {
  if (!S.game?.player || S.screen.kind !== "game" || document.hidden) return true;
  if (S.confirm || S.explain || S.limitsSheet !== null || S.tapConfirm || S.cityView !== null || S.returnCard) return true;
  if (isPhone() && S.sheet === "full") return true;
  return !!document.querySelector('[role="dialog"], details.menudd[open], .heroscrim');
}

/** The part of the map a bubble may stand in, and the things it must not cover, relative to the map's box. */
function room(wrap: HTMLElement): { free: Box; avoid: Box[] } {
  const o = wrap.getBoundingClientRect();
  const free: Box = { l: 6, t: 6, r: o.width - 6, b: o.height - 6 };
  const sheet = document.querySelector(".sheet")?.getBoundingClientRect();
  // The sheet's painted rim stands a few pixels above its box.
  if (sheet && sheet.height && isPhone()) free.b = Math.min(free.b, sheet.top - o.top - 14);
  const con = document.querySelector(".deck .console")?.getBoundingClientRect();
  if (con && con.width) free.r = Math.min(free.r, con.left - o.left - 6);
  const strip = document.querySelector(".deck .ticker")?.getBoundingClientRect();
  if (strip && strip.height) free.b = Math.min(free.b, strip.top - o.top - 6);
  const top = document.querySelector(".topbar")?.getBoundingClientRect();
  if (top && top.height) free.t = Math.max(free.t, top.bottom - o.top + 6);
  const avoid: Box[] = [];
  for (const sel of [".mapzoom", ".mapfollow", ".finding", ".lenskey"]) {
    const b = boxOf(wrap.querySelector(sel), o);
    if (b) avoid.push({ l: b.l - 6, t: b.t - 6, r: b.r + 6, b: b.b + 6 });
  }
  // The player's trucks with their tags (the tag hangs under the truck).
  const g = S.game;
  const me = g ? (g.carrier ?? g.player) : null;
  for (const t of me ? (g!.w.trucksByCompany.get(me.id) ?? []) : []) {
    const p = screenAt({ truck: t.id });
    if (p?.on) avoid.push({ l: p.x - 40, t: p.y - 34, r: p.x + 40, b: p.y + 34 });
  }
  return { free, avoid };
}

/** How far a bubble stands from its point: clear of the truck and its tag when the point is one of the player's trucks. */
const GAP = { plain: 12, mine: 38 };
const gapOf = (at: Anchor): number => {
  const g = S.game;
  const me = g ? (g.carrier ?? g.player) : null;
  return "truck" in at && me && g!.w.trucks[at.truck - 1]?.companyId === me.id ? GAP.mine : GAP.plain;
};

/** The bubble's box for a point, above or below it, kept inside the free part; null when it can't stand there. */
function place(p: { x: number; y: number }, w: number, h: number, up: boolean, free: Box, gap = GAP.plain): { box: Box; tail: number } | null {
  if (p.x < free.l || p.x > free.r || p.y < free.t || p.y > free.b) return null;
  const l = Math.max(free.l, Math.min(free.r - w, p.x - w / 2));
  const t = up ? p.y - gap - h : p.y + gap;
  const box = { l, t, r: l + w, b: t + h };
  if (box.t < free.t || box.b > free.b || box.l < free.l || box.r > free.r) return null;
  return { box, tail: Math.max(12, Math.min(w - 12, p.x - l)) };
}

/** For a place out of view: the bubble at the free part's edge, toward the place. */
function dock(p: { x: number; y: number }, w: number, h: number, free: Box): Box | null {
  if (free.r - free.l < w || free.b - free.t < h) return null;
  const l = Math.max(free.l, Math.min(free.r - w, p.x - w / 2));
  const t = Math.max(free.t, Math.min(free.b - h, p.y - h / 2));
  return { l, t, r: l + w, b: t + h };
}

const pointOf = (at: Anchor) => screenAt(at);
const inFree = (p: { x: number; y: number; on: boolean } | null, free: Box) => !!p && p.on && p.x >= free.l && p.x <= free.r && p.y >= free.t && p.y <= free.b;

/**
 * Where a bubble stands for its point with the room left: on the side it has, else the other side, else slid along with
 * its tail still on the point; for a point out of view at the edge toward it, slid along that edge. Null when there's no
 * room. Asked again each frame, so a line keeps its place in the world while the map moves under it.
 */
function stand(p: { x: number; y: number; on: boolean } | null, w: number, h: number, up: boolean, free: Box, taken: readonly Box[], gap: number): { box: Box; tail: number | null; up: boolean } | null {
  if (!p) return null;
  const ok = (b: Box) => !taken.some((x) => hits(b, x));
  if (inFree(p, free)) {
    for (const side of [up, !up]) {
      const at = place(p, w, h, side, free, gap);
      if (!at) continue;
      if (ok(at.box)) return { ...at, up: side };
      for (const l0 of [p.x - 16, p.x - w + 16]) {
        const l = Math.max(free.l, Math.min(free.r - w, l0));
        const tail = p.x - l;
        const box = { l, t: at.box.t, r: l + w, b: at.box.b };
        if (tail >= 12 && tail <= w - 12 && ok(box)) return { box, tail, up: side };
      }
    }
    return null;
  }
  const edge = dock(p, w, h, free);
  if (!edge) return null;
  for (const dy of [0, h + 8, -h - 8, 2 * (h + 8), -2 * (h + 8)]) {
    const box = { ...edge, t: edge.t + dy, b: edge.b + dy };
    if (box.t >= free.t && box.b <= free.b && ok(box)) return { box, tail: null, up };
  }
  return null;
}

let nextId = 1;

export function Radio({ wrap }: { wrap: { current: HTMLElement | null } }): JSX.Element | null {
  useTick();
  const [list, setList] = useState<Bubble[]>([]);
  const live = useRef<Bubble[]>([]);
  live.current = list;
  const nextAt = useRef(performance.now() + 4000);
  const lastTopic = useRef<Said["topic"] | null>(null);
  const els = useRef(new Map<number, HTMLElement>());

  useEffect(() => {
    const step = () => {
      const now = performance.now();
      const g = S.game;
      const el = wrap.current;
      let cur = live.current.filter((b) => now - b.born < b.life);
      // Hushed, or the radio turned off: what is up goes at once.
      if (!g || !el || !radioOn() || hushed()) {
        if (cur.length) setList([]);
        nextAt.current = Math.max(nextAt.current, now + 2000);
        return;
      }
      const slots = isPhone() ? 1 : 2;
      for (const b of live.current)
        if (!cur.includes(b) && b.life < READ_MS) {
          unsay(g.w, b.said);
          nextAt.current = Math.min(nextAt.current, now + RETRY_MS);
        }
      if (cur.length < slots && now >= nextAt.current) {
        const { free, avoid } = room(el);
        const rate = g.kind === "test" ? (SPEEDS[S.speed]?.hoursPerSec ?? 0) : 24 / 21600;
        const windowMin = Math.max(120, rate * 60 * 40);
        const me = g.carrier ?? g.player;
        const rival = me ? (readMemory(markKey("ranks")).kept.miles?.id ?? null) : null;
        const rivals = me ? (readKept(worldMark(g.w, me, "rivals")) ?? []) : [];
        const said = sayNext(g.w, {
          now: clockMin(),
          windowMin,
          lastTopic: lastTopic.current,
          rival,
          rivals,
          inView: (h: Heard) => inFree(pointOf(h.at), free),
        });
        if (said) {
          const p = pointOf(said.at);
          // A first guess at its size until it is drawn and measured.
          const w = Math.min(250, free.r - free.l);
          const h = 62;
          const taken = [...avoid, ...cur.map((b) => b.box).filter((b): b is Box => !!b)];
          const gap = gapOf(said.at);
          // Under a city, so its name above it stays in view; over a truck.
          const up = "hub" in said.at ? !p || p.y + gap + h > free.b : !p || p.y - h - gap > free.t;
          const at = stand(p, w, h, up, free, taken, gap);
          if (at) {
            lastTopic.current = said.topic;
            cur = [...cur, { id: nextId++, said, born: now, life: isPhone() ? LIFE_MS.phone : LIFE_MS.laptop, up: at.up, w, h, box: at.box, tail: at.tail, lost: null }];
            nextAt.current = now + GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0]);
          } else {
            unsay(g.w, said);
            nextAt.current = now + RETRY_MS;
          }
        } else nextAt.current = now + RETRY_MS;
      }
      if (cur.length !== live.current.length || cur.some((b, i) => b !== live.current[i])) setList(cur);
    };
    const id = window.setInterval(step, 500);
    return () => window.clearInterval(id);
  }, []);

  const el = wrap.current;
  if (!el || !list.length) return null;
  const { free, avoid } = room(el);
  const now = performance.now();
  const placed: Box[] = [];
  const shown = list.map((b) => {
    // Measured once drawn; the bubble follows its truck, and goes when its point leaves the free part or meets a thing it mustn't cover.
    const node = els.current.get(b.id);
    if (node) {
      b.w = node.offsetWidth || b.w;
      b.h = node.offsetHeight || b.h;
    }
    const at = stand(pointOf(b.said.at), b.w, b.h, b.up, free, [...avoid, ...placed], gapOf(b.said.at));
    if (at) {
      placed.push(at.box);
      b.up = at.up;
      b.tail = at.tail;
      b.box = at.box;
      b.lost = null;
    } else b.lost ??= now;
    // Crowded out, or its truck off the map, for more than a moment: it fades where it stood and is done.
    const gone = b.lost !== null && (!b.box || now - b.lost > LOST_MS);
    const age = now - b.born;
    if (gone) b.life = Math.min(b.life, age + (b.box ? OUT_MS : 0));
    const leaving = gone || age > b.life - OUT_MS;
    return { b, box: b.box, tail: b.tail, leaving };
  });
  return (
    <div class="cbradio" aria-live="off">
      {shown.map(({ b, box, tail, leaving }) =>
        box ? (
          <button
            type="button"
            key={b.id}
            ref={(n) => (n ? els.current.set(b.id, n) : els.current.delete(b.id))}
            class={`cbline${b.said.mine ? " mine" : ""}${leaving ? " out" : ""}${tail === null ? " docked" : b.up ? " up" : " down"}`}
            style={{ left: `${Math.round(box.l)}px`, top: `${Math.round(box.t)}px`, ...(tail !== null ? { "--tail": `${Math.round(tail)}px` } : {}) }}
            aria-label={`${b.said.text} ${b.said.sign}, ${b.said.city}`}
            {...help(b.said.open.kind === "city" ? "radio.city" : b.said.open.kind === "company" ? "radio.company" : "radio.ranks", { arg: b.said.open.kind === "city" ? b.said.city : b.said.sign })}
            onClick={() => openSaid(b.said)}
          >
            <span class="cbtext">{b.said.text}</span>
            <span class="cbsign">
              {b.said.sign}
              {b.said.sign && b.said.city ? " · " : ""}
              {b.said.city}
            </span>
          </button>
        ) : null,
      )}
    </div>
  );
}

/** A tap on a line opens what it is about: the city's pane, the company in Intel, or Ranks. */
export function openSaid(s: Said): void {
  if (s.open.kind === "city") {
    S.cityView = s.open.hub;
    S.townView = null;
    bumpData();
  } else if (s.open.kind === "company") openIntel({ card: s.open.id });
  else {
    if (isPhone() && S.sheet === "strip") setSheet("half");
    setTab("ranks");
  }
}

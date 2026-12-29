import { turn, type Pose } from "./heading.js";
import { RIG } from "./models.js";

/**
 * How the trucks on the road stand clear of each other. Every truck keeps to the right of its road's line, so two that meet
 * pass left side to left side. Where two going the same way would be drawn through each other, one has the lane by the line
 * and the other the lane outside it: the faster passes on the left of the slower, as on a highway, and neither ever comes over
 * the line into the trucks the other way. All lengths are the map's own units.
 */
export interface Car {
  id: number;
  /** Its point on its road's line. */
  x: number;
  y: number;
  /** The way it faces between its tractor and its trailer (facing), radians clockwise from east; and how the two stand. */
  heading: number;
  pose: Pose;
  /** Map units to a metre of the truck as drawn. */
  metre: number;
  /** Miles an hour just now; 0 while it stands. */
  mph: number;
  /** How far it is from the nearer end of its road. */
  end: number;
}

/** A truck's lane, 0 by the line or 1 outside it, and how far right of the line it is drawn, in its own widths (so a zoom that draws it larger moves it with it). */
export interface Side {
  lane: 0 | 1;
  off: number;
}

/** A truck's middle is drawn this many of its own widths right of the line: half, and a hand's breadth between two that meet. */
export const KEEP_RIGHT = 0.6;
/** A truck pulls over to its lane within this much of its length after leaving a lot, and back in before one. */
const PULL_OUT = 1.5;
/** Milliseconds to cross one lane at the quickest. */
export const LANE_MS = 1100;
/** Truck lengths of clear road, nose to tail, over which one moves over for another: where one gains on the other, and where they keep the same pace. */
const ROOM = { pass: 1.6, follow: 0.45 };
/** Trucks whose paces differ by less than this (mph) are taken to be keeping pace. */
const SAME = 4;
const DEG = Math.PI / 180;

/** 1 up to a, 0 from b on, and smooth between. */
const fade = (x: number, a: number, b: number): number => {
  const t = Math.max(0, Math.min(1, (b - x) / (b - a)));
  return t * t * (3 - 2 * t);
};

const widthOf = (c: Car): number => RIG.width * c.metre;
const lengthOf = (c: Car): number => RIG.length * c.metre;
/** How much of its keeping right a truck does here: none in the lot, all of it from a truck length or so out. */
export const outOfLot = (c: Pick<Car, "end" | "metre">): number => 1 - fade(c.end, 0, PULL_OUT * RIG.length * c.metre);
/** Where a truck with the road to itself is drawn, in its own widths right of the line. */
export const alone = (c: Pick<Car, "end" | "metre">): number => KEEP_RIGHT * outOfLot(c);

const CLEAR = { much: 0, ahead: 0, right: 0, meet: false } as const;
/** How much two trucks are in each other's way: 1 where they'd be drawn through each other, 0 well clear; how far a is ahead of b and to its right, on their roads; and whether they meet, or go the same way. */
export function inTheWay(a: Car, b: Car): { much: number; ahead: number; right: number; meet: boolean } {
  const L = (lengthOf(a) + lengthOf(b)) / 2;
  const W = (widthOf(a) + widthOf(b)) / 2;
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const far = L * (1 + ROOM.pass) + W;
  if (dx * dx + dy * dy > far * far) return CLEAR;
  const by = turn(b.heading, a.heading);
  const angle = Math.abs(by);
  const meet = angle > 90 * DEG;
  const square = fade(meet ? Math.PI - angle : angle, 40 * DEG, 65 * DEG);
  if (square <= 0) return CLEAR;
  const h = b.heading + (meet ? by + Math.PI : by) / 2;
  const cos = Math.cos(h);
  const sin = Math.sin(h);
  const right = dy * cos - dx * sin;
  if (Math.abs(right) >= 2.6 * W) return CLEAR;
  const ahead = dx * cos + dy * sin;
  const room = L * (1 + (meet || Math.abs(a.mph - b.mph) > SAME ? ROOM.pass : ROOM.follow));
  return { much: fade(Math.abs(ahead), 1.06 * L, room) * fade(Math.abs(right), 1.2 * W, 2.6 * W) * square, ahead, right: right / W, meet };
}

/** The way a truck faces as its lane is reckoned: halfway between its trailer and its tractor. */
export const facing = (pose: Pose): number => pose.box + turn(pose.box, pose.cab) / 2;

/** A truck's tractor or its trailer on the map: its middle, the way it lies and half its length. */
interface Part {
  x: number;
  y: number;
  heading: number;
  half: number;
}
/** Both, as the truck would be drawn on its road's line. */
export function partsOf(c: Pick<Car, "x" | "y" | "pose" | "metre">): [Part, Part] {
  const { cab, box, off } = c.pose;
  const x = c.x + ((off?.[0] ?? 0) - RIG.middle * Math.cos(box)) * c.metre;
  const y = c.y + ((off?.[1] ?? 0) - RIG.middle * Math.sin(box)) * c.metre;
  const part = (heading: number, from: number, to: number): Part => ({ x: x + (Math.cos(heading) * (from + to) * c.metre) / 2, y: y + (Math.sin(heading) * (from + to) * c.metre) / 2, heading, half: ((to - from) * c.metre) / 2 });
  return [part(cab, RIG.nose, RIG.front), part(box, RIG.tail, RIG.nose)];
}

/** Clear of each other, two trucks have this much between them, in their widths. */
const GAP = 0.16;
/** How far c has to go to its right to have o wholly on its left, each at its place in its lane: from the parts of the two that are beside each other. */
function push(c: Car, mine: readonly Part[], cOff: number, o: Car, theirs: readonly Part[], oOff: number): number {
  // Both moved to their lanes: only the difference counts.
  const [cx, cy] = aside(c.heading, cOff, c.metre);
  const [ox, oy] = aside(o.heading, oOff, o.metre);
  const [wide, own, long] = [widthOf(o) / 2, widthOf(c), lengthOf(c)];
  let most = 0;
  for (const p of mine) {
    const cos = Math.cos(p.heading);
    const sin = Math.sin(p.heading);
    // A little past each end, so what the other asks for has begun before the two are side by side.
    const reach = p.half + 0.06 * long;
    for (const q of theirs) {
      const x = q.x + ox - p.x - cx;
      const y = q.y + oy - p.y - cy;
      const u = x * cos + y * sin;
      const v = y * cos - x * sin;
      if (Math.abs(u) > reach + q.half + wide + 1.3 * long) continue;
      const c1 = Math.cos(q.heading - p.heading);
      const s1 = Math.sin(q.heading - p.heading);
      const lu = c1 * q.half;
      const lv = s1 * q.half;
      // Its two long sides, cut to the stretch beside this part: the furthest right either comes.
      for (let side = -wide; side <= wide; side += 2 * wide) {
        const u0 = u - lu - side * s1;
        const v0 = v - lv + side * c1;
        const u1 = u + lu - side * s1;
        const v1 = v + lv + side * c1;
        const from = Math.max(-reach, Math.min(u0, u1));
        const to = Math.min(reach, Math.max(u0, u1));
        let need: number;
        if (from > to) {
          // Not beside it yet: its nearer end counts, the less the further off it is, so the room is made over some lengths.
          need = ((Math.abs(u0) < Math.abs(u1) ? v0 : v1) / own + 0.5 + GAP) * fade(from - to, 0, 1.3 * long);
        } else if (Math.abs(u1 - u0) < 1e-9) need = Math.max(v0, v1) / own + 0.5 + GAP;
        else {
          const slope = (v1 - v0) / (u1 - u0);
          need = (v0 + slope * ((slope > 0 ? to : from) - u0)) / own + 0.5 + GAP;
        }
        if (need > most) most = need;
      }
    }
  }
  return most;
}

/** Two roads this far apart (in widths) are two: of their trucks the one on the right moves over. Further than WRONG, two whose lanes are the other way round change them. */
const BESIDE = 0.5;
const WRONG = 0.9;
/** No truck stands further right of its line than this, in its widths. */
const FURTHEST = 3;

/**
 * The lanes for one frame. `had` is the last frame's answer: a truck keeps its lane while there's another in its way in the
 * other, so two side by side for a long stretch stay as they are. A new clash is settled by moving over the slower of the two,
 * or the one ahead where they keep pace, or where two roads run together the one on the right, if that leaves it freer than it was; else the other. Two that meet each give half of
 * what they lack, which is nothing on a straight road and a little in a bend. No truck goes sideways faster than a lane in
 * LANE_MS, whatever comes or goes round it; one not seen the frame before is put where it belongs at once.
 */
export function lanes(cars: readonly Car[], had: ReadonlyMap<number, Side>, ms: number): Map<number, Side> {
  const list = [...cars].sort((a, b) => a.x - b.x || a.id - b.id);
  interface Near {
    o: Car;
    much: number;
    ahead: number;
    right: number;
  }
  const near = new Map<number, Near[]>();
  const coming = new Map<number, Near[]>();
  const add = (to: Map<number, Near[]>, id: number, n: Near): void => {
    const l = to.get(id);
    if (l) l.push(n);
    else to.set(id, [n]);
  };
  const reach = list.reduce((m, c) => Math.max(m, lengthOf(c)), 0) * (1 + ROOM.pass) + 2;
  for (let i = 0; i < list.length; i++) {
    const a = list[i]!;
    for (let j = i + 1; j < list.length && list[j]!.x - a.x <= reach; j++) {
      const b = list[j]!;
      const { much, ahead, right, meet } = inTheWay(a, b);
      if (much <= 0) continue;
      add(meet ? coming : near, a.id, { o: b, much, ahead, right });
      add(meet ? coming : near, b.id, { o: a, much, ahead: -ahead, right: -right });
    }
  }
  const lane = new Map<number, 0 | 1>();
  for (const c of list) lane.set(c.id, near.has(c.id) ? (had.get(c.id)?.lane ?? 0) : 0);
  /** What stands in a truck's way in a lane. */
  const inLane = (id: number, l: 0 | 1): number => near.get(id)!.reduce((s, n) => s + (lane.get(n.o.id) === l ? n.much : 0), 0);
  const order = list.filter((c) => near.has(c.id)).sort((a, b) => a.id - b.id);
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    const move = (c: Car): boolean => {
      const l = lane.get(c.id)!;
      const to = l ? 0 : 1;
      const now = inLane(c.id, l);
      if (inLane(c.id, to) >= now - 0.2 * Math.min(1, now)) return false;
      lane.set(c.id, to);
      return (moved = true);
    };
    for (const c of order) {
      // Nothing by the line any more: back in.
      if (lane.get(c.id) === 1 && inLane(c.id, 0) === 0) {
        lane.set(c.id, 0);
        moved = true;
      }
      for (const n of near.get(c.id)!) {
        if (n.o.id < c.id) continue;
        if (lane.get(n.o.id) !== lane.get(c.id)) {
          // Where two roads run together the one on the right has the outer lane, or the two would have to cross.
          if ((lane.get(c.id) ? -n.right : n.right) < WRONG || near.get(c.id)!.length > 1 || near.get(n.o.id)!.length > 1) continue;
          lane.set(c.id, lane.get(c.id) ? 0 : 1);
          lane.set(n.o.id, lane.get(n.o.id) ? 0 : 1);
          moved = true;
          continue;
        }
        const slower = Math.abs(n.right) > BESIDE ? n.right > 0 : Math.abs(c.mph - n.o.mph) > SAME ? c.mph < n.o.mph : n.ahead > 0;
        // From the lane by the line the slower moves out; from the outside one the quicker moves in.
        const first = slower === (lane.get(c.id) === 0) ? c : n.o;
        if (!move(first)) move(first === c ? n.o : c);
      }
    }
    if (!moved) break;
  }
  const want = new Map<number, number>();
  const shapes = new Map<number, [Part, Part]>();
  const shape = (c: Car): [Part, Part] => {
    let p = shapes.get(c.id);
    if (!p) shapes.set(c.id, (p = partsOf(c)));
    return p;
  };
  for (const c of list) {
    let off = alone(c);
    for (const n of coming.get(c.id) ?? []) off = Math.max(off, alone(c) + (n.much * outOfLot(c) * push(c, shape(c), alone(c), n.o, shape(n.o), alone(n.o))) / 2);
    want.set(c.id, off);
  }
  for (const c of list) {
    if (!lane.get(c.id)) continue;
    const from = want.get(c.id)!;
    let more = 0;
    for (const n of near.get(c.id) ?? []) if (!lane.get(n.o.id)) more = Math.max(more, n.much * push(c, shape(c), from, n.o, shape(n.o), want.get(n.o.id)!));
    want.set(c.id, from + more * outOfLot(c));
  }
  const out = new Map<number, Side>();
  const most = (2 * KEEP_RIGHT * Math.max(0, ms)) / LANE_MS;
  for (const c of list) {
    const off = Math.min(FURTHEST, want.get(c.id)!);
    const was = had.get(c.id);
    out.set(c.id, { lane: lane.get(c.id)!, off: was ? was.off + Math.max(-most, Math.min(most, off - was.off)) : off });
  }
  return out;
}

/** The step from a truck's point on its road to where it's drawn, `off` of its widths to its right. */
export const aside = (heading: number, off: number, metre: number): [number, number] => [-Math.sin(heading) * off * RIG.width * metre, Math.cos(heading) * off * RIG.width * metre];

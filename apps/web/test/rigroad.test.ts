import "./seed.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { hubRoute, legKeyOf, type Truck, type World } from "@lanes/engine";
import { TestGame } from "../src/game.js";
import { fitProjection } from "../src/map.js";
import { MAP_H, MAP_W } from "../src/mapart.js";
import { poseAlong, turn, type Pose } from "../src/rig3d/heading.js";
import { RIG } from "../src/rig3d/models.js";
import { drawOn, hourAhead, hourAt, runOf, type Drawn } from "../src/rig3d/roadplace.js";
import { alone, aside, facing, KEEP_RIGHT, LANE_MS, lanes, partsOf, type Car, type Side } from "../src/rig3d/traffic.js";
import { GAME_RUN } from "./gamerun.js";

/**
 * Round t3d3, the map's trucks among each other: none is ever drawn further back on its road than a frame before, each keeps
 * to the right of its line, and two that meet or pass stand clear of each other without a jump.
 */
const src = (f: string): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "src", f), "utf8");
const rolling = (t: Truck): boolean => t.companyId !== 0 && ["loaded", "toPickup", "repositioning"].includes(t.status) && t.hub !== t.targetHub;
/** Miles along its leg, `m` minutes into the coming hour, as the map reads the world. */
const realAt = (w: World, t: Truck, m: number): { done: number; mph: number } => {
  const total = t.legMiles > 0 && t.legKey === legKeyOf(w, t) ? t.legMiles : t.remainingMi;
  const { mi, mph } = hourAt(hourAhead(w, t), m);
  return { done: Math.min(total, total - t.remainingMi + mi), mph };
};

describe("a truck's place between the world's hours", () => {
  it("the hour is drawn as the engine then runs it, breaks and nights and all; no truck is drawn behind its last frame, and a new leg shows at once", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const w = g.w;
    const drawn = new Map<number, Drawn>();
    let [hours, right, broken, breaks, legs, slept] = [0, 0, 0, 0, 0, 0];
    for (let h = 0; h < 36; h++) {
      const before = w.trucks.filter(rolling).map((t) => ({ t, run: runOf(t), left: t.remainingMi, broke: t.breakdownMin, hour: hourAhead(w, t) }));
      for (let m = 0; m < 60; m += 3) {
        for (const t of w.trucks) {
          if (!rolling(t)) {
            drawn.delete(t.id);
            continue;
          }
          const had = drawn.get(t.id);
          const { done, mph } = realAt(w, t, m);
          const now = drawOn(had, runOf(t), done, w.t + m, mph);
          if (had && had.run === now.run) expect(now.done, `truck ${t.id} at ${w.t + m}`).toBeGreaterThanOrEqual(had.done);
          else {
            // First seen, or on another run: where it is, that very frame.
            expect(now.done).toBe(done);
            if (had) legs++;
          }
          drawn.set(t.id, now);
        }
      }
      const saved = w.t;
      g.stepHour();
      expect(w.t).toBe(saved + 60);
      for (const b of before) {
        if (runOf(b.t) !== b.run) continue;
        hours++;
        const stood = b.hour.min.some((x, i) => i > 0 && x > b.hour.min[i - 1]! && b.hour.mi[i] === b.hour.mi[i - 1]);
        const came = b.left - b.t.remainingMi;
        const ok = Math.abs(came - hourAt(b.hour, 60).mi) < 0.2;
        if (ok) {
          right++;
          if (stood && came > 1) breaks++;
          if (came < 1e-6) slept++;
        } else if (b.t.breakdownMin > b.broke || b.t.breakdownMin > 0) broken++;
      }
    }
    // Every hour but the few a breakdown or an officer falls in, which nobody can know of.
    expect(hours).toBeGreaterThan(3000);
    expect(right / hours).toBeGreaterThan(0.997);
    expect(hours - right - broken).toBeLessThanOrEqual(hours * 0.001);
    expect(breaks).toBeGreaterThan(100);
    expect(slept).toBeGreaterThan(100);
    expect(legs).toBeGreaterThan(5);
  }, 300_000);

  it("reading the hour ahead writes nothing to the world", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    for (let i = 0; i < 6; i++) g.stepHour();
    const was = JSON.stringify(g.w.trucks);
    for (const t of g.w.trucks) hourAhead(g.w, t);
    expect(JSON.stringify(g.w.trucks)).toBe(was);
  }, 120_000);

  it("a stop nobody could know of: it stands where it's drawn until its real place comes up, then rolls on without a jump", () => {
    const run = "1>2";
    // Drawn on at 60 mph for an hour the engine then gave to a breakdown.
    let d = drawOn(undefined, run, 100, 0, 60);
    for (let m = 1; m < 60; m++) d = drawOn(d, run, 100 + m, m, 60);
    expect(d.done).toBe(159);
    let stoodUntil = 0;
    for (let m = 60; m < 240; m++) {
      const real = 100 + Math.max(0, m - 90);
      const now = drawOn(d, run, real, m, m < 90 ? 0 : 60);
      expect(now.done).toBeGreaterThanOrEqual(d.done);
      expect(now.done - d.done).toBeLessThan(1.3);
      if (now.done === 159) stoodUntil = m;
      d = now;
    }
    expect(stoodUntil).toBe(149);
    expect(d.done).toBeCloseTo(249, 1);
  });

  it("found further on than it was drawn, it makes up the ground; another run or a tow back is shown at once", () => {
    let d = drawOn(undefined, "a", 100, 0, 0);
    d = drawOn(d, "a", 100, 59, 0);
    // The hour landed it thirty miles on.
    let most = 0;
    for (let m = 60; m < 120; m += 0.5) {
      const now = drawOn(d, "a", 130 + (m - 60), m, 60);
      expect(now.done).toBeGreaterThanOrEqual(d.done);
      most = Math.max(most, now.done - d.done);
      d = now;
    }
    expect(most).toBeLessThan(3.5);
    expect(d.done).toBeCloseTo(189.5, 0);
    expect(drawOn(d, "b", 3, 121, 60).done).toBe(3);
    expect(drawOn(d, "a", 12, 121, 60).done).toBe(12);
  });

  it("taps, the ring, the label, Follow and the road line all take the drawn place", () => {
    const map = src("mapview.ts");
    const body = (name: string): string => {
      const i = map.indexOf(`function ${name}(`);
      return map.slice(i, map.indexOf("\n}\n", i));
    };
    expect(map.indexOf("settle(now);")).toBeLessThan(map.indexOf("startFly(now);"));
    for (const f of ["routeSplit", "followTruck", "selectOnMap", "screenAt"]) {
      expect(body(f), f).toContain("truckPoint(");
      expect(body(f), f).not.toContain("remainingMi");
      expect(body(f), f).not.toContain("truckXY(");
    }
  });
});

const M = 0.535;
const W = RIG.width * M;
const L = RIG.length * M;
/** How far two trucks as drawn are into each other, in widths: tractor and trailer each a box. */
function into(a: Car, sa: Side, b: Car, sb: Side): number {
  let worst = 0;
  const at = (c: Car, s: Side) => {
    const [dx, dy] = aside(c.heading, s.off, c.metre);
    return partsOf(c).map((p) => ({ ...p, x: p.x + dx, y: p.y + dy, w: (RIG.width * c.metre) / 2 }));
  };
  for (const p of at(a, sa)) {
    for (const q of at(b, sb)) {
      const gaps = [p, q].flatMap((o) => {
        const e = o === p ? q : p;
        const [c, s] = [Math.cos(o.heading), Math.sin(o.heading)];
        const [dx, dy] = [e.x - o.x, e.y - o.y];
        const [cc, ss] = [Math.abs(Math.cos(e.heading - o.heading)), Math.abs(Math.sin(e.heading - o.heading))];
        return [o.half + e.half * cc + e.w * ss - Math.abs(dx * c + dy * s), o.w + e.half * ss + e.w * cc - Math.abs(dy * c - dx * s)];
      });
      worst = Math.max(worst, Math.min(...gaps));
    }
  }
  return worst / W;
}
const straight = (h: number): Pose => ({ cab: h, box: h });
const car = (id: number, x: number, heading = 0, mph = 60): Car => ({ id, x, y: 0, heading, pose: straight(heading), metre: M, mph, end: 500 });

describe("trucks among each other", () => {
  it("each keeps to the right of its line by about half its width; it pulls over after a lot and back in before one", () => {
    expect(KEEP_RIGHT).toBeGreaterThanOrEqual(0.5);
    expect(KEEP_RIGHT).toBeLessThan(0.7);
    // Eastbound the right hand is down the screen; westbound it's up.
    expect(aside(0, 1, M)[1]).toBeCloseTo(W, 6);
    expect(aside(Math.PI, 1, M)[1]).toBeCloseTo(-W, 6);
    expect(alone({ end: 0, metre: M })).toBe(0);
    expect(alone({ end: 3 * L, metre: M })).toBe(KEEP_RIGHT);
    let last = 0;
    for (let e = 0; e < 2 * L; e += 0.05) {
      const now = alone({ end: e, metre: M });
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now - last).toBeLessThan(0.01);
      last = now;
    }
  });

  it("two that meet never overlap, on a straight road at any angle and in a bend", () => {
    for (let k = 0; k < 24; k++) {
      const h = (k / 24) * 2 * Math.PI;
      let sides = new Map<number, Side>();
      for (let x = -30; x < 30; x += 0.1) {
        const [cx, sy] = [Math.cos(h), Math.sin(h)];
        const a = { ...car(1, x * cx, h), y: x * sy };
        const b = { ...car(2, -x * cx, h + Math.PI), y: -x * sy };
        sides = lanes([a, b], sides, 33);
        expect(into(a, sides.get(1)!, b, sides.get(2)!)).toBe(0);
        expect(sides.get(1)!.off).toBeCloseTo(KEEP_RIGHT, 6);
      }
    }
    // A bend of three truck lengths' radius, taken by both as the map poses them.
    const R = 3 * L;
    for (const way of [1, -1]) {
      const at = (mi: number): [number, number] => [R * Math.cos((way * mi) / R), R * Math.sin((way * mi) / R)];
      const back = (mi: number): [number, number] => at(200 - mi);
      let sides = new Map<number, Side>();
      for (let s = 60; s < 140; s += 0.1) {
        const both = [at, back].map((road, i) => {
          const pose = poseAlong(road, s, 200, 1, M);
          const [x, y] = road(s);
          return { id: i + 1, x, y, pose, heading: facing(pose), metre: M, mph: 60, end: 60 };
        });
        sides = lanes(both, sides, 33);
        expect(into(both[0]!, sides.get(1)!, both[1]!, sides.get(2)!)).toBeLessThan(0.05);
      }
    }
  });

  it("one passes another without touching it: the quicker on the left, both on their own side of the line, eased over truck lengths and back", () => {
    let sides = new Map<number, Side>();
    let out = 0;
    let begun = Infinity;
    let done = -Infinity;
    let [last1, last2] = [KEEP_RIGHT, KEEP_RIGHT];
    for (let x = -40; x < 40; x += 0.02) {
      const quick = car(1, x);
      const slow = car(2, 0, 0, 40);
      sides = lanes([quick, slow], sides, 33);
      const [q, s] = [sides.get(1)!, sides.get(2)!];
      expect(into(quick, q, slow, s)).toBe(0);
      // Left of the slower, right of the line: the trucks the other way have their side to themselves.
      if (Math.abs(x) < L) expect(q.off).toBeLessThan(s.off - 1);
      expect(q.off).toBeGreaterThanOrEqual(KEEP_RIGHT - 1e-9);
      if (s.off > KEEP_RIGHT + 1e-6) [begun, done] = [Math.min(begun, x), Math.max(done, x)];
      out = Math.max(out, s.off);
      expect(Math.abs(q.off - last1) + Math.abs(s.off - last2)).toBeLessThan(0.02);
      [last1, last2] = [q.off, s.off];
    }
    expect(out).toBeGreaterThan(1.6);
    expect(out).toBeLessThan(2);
    expect(begun).toBeLessThan(-2 * L);
    expect(done).toBeGreaterThan(2 * L);
    expect(last2).toBeCloseTo(KEEP_RIGHT, 6);
  });

  it("two side by side stay as they are, whatever their paces do and in whatever order they come", () => {
    const start = lanes([car(1, 0, 0, 55), car(2, 4, 0, 56)], new Map(), 33);
    expect(start.get(1)!.lane + start.get(2)!.lane).toBe(1);
    let sides = start;
    for (let i = 0; i < 2000; i++) {
      const pair = [car(1, 0.3 * Math.sin(i / 7), 0, i % 90 < 30 ? 0 : 55 + 3 * Math.sin(i)), car(2, 4 + 4 * Math.sin(i / 300), 0, i % 70 < 20 ? 0 : 55)];
      sides = lanes(i % 2 ? pair : pair.reverse(), sides, 33);
      expect(sides.get(1)!.lane).toBe(start.get(1)!.lane);
      expect(sides.get(2)!.lane).toBe(start.get(2)!.lane);
    }
  });

  it("no truck goes sideways faster than a lane in LANE_MS when others appear, park or crowd it", () => {
    let seed = 7;
    const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let sides = new Map<number, Side>();
    let moved = 0;
    for (let i = 0; i < 3000; i++) {
      const cars = Array.from({ length: 8 }, (_, id) => car(id + 1, ((id * 9 + i * (0.02 + id * 0.004)) % 70) - 35, id === 7 ? Math.PI : 0, 50 + id)).filter(() => rnd() > 0.02);
      const next = lanes(cars, sides, 33);
      for (const [id, s] of next) {
        const had = sides.get(id);
        if (!had) continue;
        expect(Math.abs(s.off - had.off)).toBeLessThanOrEqual((2 * KEEP_RIGHT * 33) / LANE_MS + 1e-9);
        moved += Math.abs(s.off - had.off);
      }
      sides = next;
    }
    expect(moved).toBeGreaterThan(1);
  });

  it("on the game's own roads, pairs that meet and pairs going the same way are clear of each other", async () => {
    const g = await TestGame.create(undefined, undefined, undefined, GAME_RUN);
    const w = g.w;
    const { project } = fitProjection(MAP_W, MAP_H);
    const [p, q] = [project(-96, 36), project(-96, 40)];
    const perMile = Math.hypot(q[0] - p[0], q[1] - p[1]) / (4 * 69.05);
    let sides = new Map<number, Side>();
    let [meet, meetBad, same, sameBad] = [0, 0, 0, 0];
    for (let h = 0; h < 10; h++) {
      for (let m = 0; m < 60; m += 6) {
        const cars: Car[] = [];
        for (const t of w.trucks) {
          const route = rolling(t) ? hubRoute(w, t.hub, t.targetHub) : null;
          if (!route) continue;
          const [from, to] = [w.net.hubs[t.hub]!, w.net.hubs[t.targetHub]!];
          const at = (mi: number): [number, number] => {
            const [lat, lon] = w.net.roads.pointAlong(route, mi, from, to);
            return project(lon, lat);
          };
          const { done, mph } = realAt(w, t, m);
          const total = t.legMiles > 0 && t.legKey === legKeyOf(w, t) ? t.legMiles : t.remainingMi;
          const pose = poseAlong(at, done, total, perMile, M);
          const [x, y] = at(done);
          cars.push({ id: t.id, x, y, pose, heading: facing(pose), metre: M, mph, end: Math.max(0, Math.min(done, Math.min(total, route.miles) - done)) * perMile });
        }
        sides = lanes(cars, sides, 5000);
        // Out on the road: the lots at either end are the parking's.
        const out = cars.filter((c) => c.end > 1.5 * L).sort((a, b) => a.x - b.x);
        for (const [i, a] of out.entries()) {
          const around = out.filter((o) => o !== a && Math.hypot(o.x - a.x, o.y - a.y) < 2.2 * L);
          for (let j = i + 1; j < out.length && out[j]!.x - a.x < 1.1 * L; j++) {
            const b = out[j]!;
            if (Math.abs(b.y - a.y) > 1.1 * L) continue;
            const angle = Math.abs(turn(a.heading, b.heading));
            // On their roads' lines they would be drawn through each other.
            const flat = { lane: 0, off: 0 } as const;
            if (into(a, flat, b, flat) < 0.3) continue;
            const over = into(a, sides.get(a.id)!, b, sides.get(b.id)!) > 0.15;
            if (angle > (155 * Math.PI) / 180) {
              meet++;
              if (over) meetBad++;
            } else if (angle < (50 * Math.PI) / 180 && !around.some((o) => o !== b && Math.abs(turn(a.heading, o.heading)) < 0.9)) {
              same++;
              if (over) sameBad++;
            }
          }
        }
      }
      g.stepHour();
    }
    expect(meet).toBeGreaterThan(300);
    expect(meetBad / meet).toBeLessThan(0.02);
    expect(same).toBeGreaterThan(100);
    expect(sameBad / same).toBeLessThan(0.04);
  }, 300_000);
});

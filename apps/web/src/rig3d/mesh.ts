/**
 * Meshes built in code for the map's 3D trucks: bevelled boxes, cylinders and lofted profiles, each a closed solid of
 * triangles with a normal and a material at every corner. Model space is in metres: x runs forward, y to the truck's right,
 * z up, with the coupling's pin at x = 0, y = 0. Seen from above with x to the right, y runs down the screen.
 */

export type V3 = readonly [number, number, number];

/** What a surface is made of. */
export interface Material {
  /** Its own colour, 0 to 1 in sRGB; for paint, a shade over the truck's paint (1, 1, 1 leaves it as it is). */
  color: V3;
  /** How strongly it glints, 0 (rubber) to 1 (chrome). */
  gloss: number;
  /** 1 where the truck's own paint goes. */
  paint: number;
  /** How brightly it shines on its own after dark (lamps), 0 to 1. */
  glow: number;
}

/** Numbers per corner: position, normal, colour, gloss, paint, glow. */
export const STRIDE = 12;

export interface Mesh {
  /** STRIDE numbers a corner, three corners a triangle. */
  data: Float32Array;
  triangles: number;
  min: V3;
  max: V3;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Collects solids into one mesh. Every solid is wound the same way round: its corners run anticlockwise seen from outside in a right-handed frame. */
export class Builder {
  private out: number[] = [];

  /** One triangle, with a normal of its own at each corner; a triangle with no area is left out. */
  tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, m: Material): void {
    const n = cross(sub(b, a), sub(c, a));
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) return;
    for (const [p, q] of [[a, na], [b, nb], [c, nc]] as const) this.out.push(p[0], p[1], p[2], q[0], q[1], q[2], m.color[0], m.color[1], m.color[2], m.gloss, m.paint, m.glow);
  }

  /**
   * A box about (cx, cy, cz) with its edges and corners cut by `bevel`. The six faces are flat; each cut edge takes the two
   * faces' own normals, so it shades round and catches a line of light.
   */
  box(cx: number, cy: number, cz: number, lx: number, ly: number, lz: number, bevel: number, m: Material, faces?: Partial<Record<"front" | "back" | "left" | "right" | "top" | "bottom", Material>>): this {
    const h: V3 = [lx / 2, ly / 2, lz / 2];
    const b = Math.min(bevel, 0.49 * Math.min(lx, ly, lz));
    // A corner of the cut box: which octant, and which of the three faces the point lies on.
    const at = (s: V3, axis: number): V3 => {
      const p = [0, 1, 2].map((i) => s[i]! * (h[i]! - (i === axis ? 0 : b)));
      return [cx + p[0]!, cy + p[1]!, cz + p[2]!];
    };
    const norm = (axis: number, s: number): V3 => [axis === 0 ? s : 0, axis === 1 ? s : 0, axis === 2 ? s : 0];
    const NAMES = [["back", "front"], ["left", "right"], ["bottom", "top"]] as const;
    const matOf = (axis: number, s: number): Material => faces?.[NAMES[axis]![s > 0 ? 1 : 0]!] ?? m;
    const quad = (p: V3[], n: V3[], mat: Material): void => {
      // Wound to face outward: checked against the corners' own normals.
      const g = cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!));
      const mean: V3 = [n[0]![0] + n[2]![0], n[0]![1] + n[2]![1], n[0]![2] + n[2]![2]];
      const [q, r] = dot(g, mean) >= 0 ? [p, n] : [[p[0]!, p[3]!, p[2]!, p[1]!], [n[0]!, n[3]!, n[2]!, n[1]!]];
      this.tri(q[0]!, q[1]!, q[2]!, r[0]!, r[1]!, r[2]!, mat);
      this.tri(q[0]!, q[2]!, q[3]!, r[0]!, r[2]!, r[3]!, mat);
    };
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      const corner = (a: number, su: number, sv: number): V3 => {
        const s = [0, 0, 0];
        s[axis] = a;
        s[u] = su;
        s[v] = sv;
        return [s[0]!, s[1]!, s[2]!];
      };
      for (const s of [-1, 1]) {
        const n = norm(axis, s);
        quad([corner(s, -1, -1), corner(s, 1, -1), corner(s, 1, 1), corner(s, -1, 1)].map((c) => at(c, axis)), [n, n, n, n], matOf(axis, s));
      }
      // The four edges along this axis, between the faces of the other two.
      if (b > 0) for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const lo = corner(-1, su, sv);
        const hi = corner(1, su, sv);
        const nu = norm(u, su);
        const nv = norm(v, sv);
        const mat = v === 2 ? matOf(v, sv) : u === 2 ? matOf(u, su) : m;
        quad([at(lo, u), at(hi, u), at(hi, v), at(lo, v)], [nu, nu, nv, nv], mat);
      }
    }
    if (b > 0) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const s: V3 = [sx, sy, sz];
      const p = [at(s, 0), at(s, 1), at(s, 2)];
      const n = [norm(0, sx), norm(1, sy), norm(2, sz)];
      const out = dot(cross(sub(p[1]!, p[0]!), sub(p[2]!, p[0]!)), s) >= 0;
      const [i, j, k] = out ? [0, 1, 2] : [0, 2, 1];
      this.tri(p[i]!, p[j]!, p[k]!, n[i]!, n[j]!, n[k]!, matOf(2, sz));
    }
    return this;
  }

  /** A cylinder about (cx, cy, cz) along an axis, its rims cut by `bevel`; `caps` paints its two ends apart from its side. */
  cylinder(cx: number, cy: number, cz: number, axis: "x" | "y" | "z", r: number, len: number, segs: number, bevel: number, m: Material, caps?: Material): this {
    const b = Math.min(bevel, 0.45 * len, 0.9 * r);
    const put = (along: number, rad: number, k: number): V3 => {
      const a = (2 * Math.PI * k) / segs;
      const c = rad * Math.cos(a);
      const s = rad * Math.sin(a);
      return axis === "x" ? [cx + along, cy + c, cz + s] : axis === "y" ? [cx + s, cy + along, cz + c] : [cx + c, cy + s, cz + along];
    };
    const dir = (along: number, rad: number, k: number): V3 => {
      const p = put(along, rad, k);
      return unit([p[0] - cx, p[1] - cy, p[2] - cz]);
    };
    const h = len / 2;
    // The profile from one end to the other: each ring's place, radius, and the normal that leaves it (along the axis, out from it).
    const rings: [number, number, number, number][] = b > 0 ? [[-h, r - b, -1, 0], [-h + b, r, 0, 1], [h - b, r, 0, 1], [h, r - b, 1, 0]] : [[-h, r, 0, 1], [h, r, 0, 1]];
    for (let k = 0; k < segs; k++) {
      const j = (k + 1) % segs;
      for (let i = 0; i + 1 < rings.length; i++) {
        const [a0, r0, na0, nr0] = rings[i]!;
        const [a1, r1, na1, nr1] = rings[i + 1]!;
        const n = (na: number, nr: number, q: number): V3 => dir(na, nr, q);
        const p0 = put(a0, r0, k);
        const p1 = put(a0, r0, j);
        const p2 = put(a1, r1, j);
        const p3 = put(a1, r1, k);
        this.tri(p0, p1, p2, n(na0, nr0, k), n(na0, nr0, j), n(na1, nr1, j), m);
        this.tri(p0, p2, p3, n(na0, nr0, k), n(na1, nr1, j), n(na1, nr1, k), m);
      }
      const end = b > 0 ? r - b : r;
      const nb = dir(-1, 0, 0);
      const nf = dir(1, 0, 0);
      this.tri(put(-h, 0, 0), put(-h, end, j), put(-h, end, k), nb, nb, nb, caps ?? m);
      this.tri(put(h, 0, 0), put(h, end, k), put(h, end, j), nf, nf, nf, caps ?? m);
    }
    return this;
  }

  /**
   * A solid drawn through cross-sections set along x: each a ring of [y, z] points, the same number in every section, running
   * from +y toward +z. Where neighbouring facets meet at less than `crease` degrees they shade as one curve; a sharper meeting
   * stays an edge. `matAt` may give a facet a material of its own (section, point, facet's middle): glass, a stripe.
   */
  loft(sections: { x: number; ring: readonly (readonly [number, number])[] }[], m: Material, opts: { crease?: number; matAt?: (section: number, point: number, mid: V3) => Material | null; caps?: [Material | null, Material | null] } = {}): this {
    const n = sections[0]!.ring.length;
    const P = sections.map((s) => s.ring.map(([y, z]): V3 => [s.x, y, z]));
    const faces: { p: [V3, V3, V3]; m: Material }[] = [];
    for (let i = 0; i + 1 < P.length; i++)
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const [a, b, c, d] = [P[i]![k]!, P[i]![j]!, P[i + 1]![j]!, P[i + 1]![k]!];
        const mid: V3 = [(a[0] + c[0]) / 2, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4];
        const mat = opts.matAt?.(i, k, mid) ?? m;
        faces.push({ p: [a, b, c], m: mat }, { p: [a, c, d], m: mat });
      }
    [0, P.length - 1].forEach((i, end) => {
      const ring = P[i]!;
      const mid: V3 = [ring[0]![0], ring.reduce((t, p) => t + p[1], 0) / n, ring.reduce((t, p) => t + p[2], 0) / n];
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        faces.push({ p: end === 0 ? [mid, ring[j]!, ring[k]!] : [mid, ring[k]!, ring[j]!], m: opts.caps?.[end] ?? m });
      }
    });
    return this.smooth(faces, opts.crease ?? 38);
  }

  /** Adds facets, each corner's normal the area-weighted mean of the facets that meet there within the crease. */
  private smooth(faces: { p: [V3, V3, V3]; m: Material }[], crease: number): this {
    const lim = Math.cos((crease * Math.PI) / 180);
    const key = (p: V3): string => p.map((c) => Math.round(c * 1e4)).join(",");
    const flat = faces.map((f) => cross(sub(f.p[1], f.p[0]), sub(f.p[2], f.p[0])));
    const at = new Map<string, number[]>();
    faces.forEach((f, i) => {
      if (Math.hypot(...flat[i]!) < 1e-9) return;
      for (const p of f.p) {
        const k = key(p);
        const l = at.get(k);
        if (l) l.push(i);
        else at.set(k, [i]);
      }
    });
    faces.forEach((f, i) => {
      const own = unit(flat[i]!);
      const ns = f.p.map((p): V3 => {
        let s: V3 = [0, 0, 0];
        for (const q of at.get(key(p)) ?? []) if (dot(unit(flat[q]!), own) >= lim) s = [s[0] + flat[q]![0], s[1] + flat[q]![1], s[2] + flat[q]![2]];
        return unit(s);
      });
      this.tri(f.p[0], f.p[1], f.p[2], ns[0]!, ns[1]!, ns[2]!, f.m);
    });
    return this;
  }

  mesh(): Mesh {
    const data = new Float32Array(this.out);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < data.length; i += STRIDE)
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k]!, data[i + k]!);
        max[k] = Math.max(max[k]!, data[i + k]!);
      }
    return { data, triangles: data.length / STRIDE / 3, min: [min[0]!, min[1]!, min[2]!], max: [max[0]!, max[1]!, max[2]!] };
  }
}

/**
 * A rounded rectangle as a loft's ring, from z0 to z1 and `w` wide at the foot, `wTop` at the top; the two top corners are
 * rounded by `r`, the two at the foot by `rf`. It runs from +y toward +z, `segs` points to a rounded corner.
 */
export function roundRing(w: number, z0: number, z1: number, r: number, rf = 0.03, wTop = w, segs = 4): [number, number][] {
  const out: [number, number][] = [];
  const corner = (y: number, z: number, rad: number, from: number): void => {
    for (let i = 0; i <= segs; i++) {
      const a = from + (i / segs) * (Math.PI / 2);
      out.push([y + rad * Math.cos(a), z + rad * Math.sin(a)]);
    }
  };
  const t = Math.min(r, wTop / 2 - 1e-3, (z1 - z0) / 2);
  const f = Math.min(rf, w / 2 - 1e-3, (z1 - z0) / 2);
  corner(wTop / 2 - t, z1 - t, t, 0);
  corner(-wTop / 2 + t, z1 - t, t, Math.PI / 2);
  corner(-w / 2 + f, z0 + f, f, Math.PI);
  corner(w / 2 - f, z0 + f, f, 1.5 * Math.PI);
  return out;
}

/** A mesh made `by` times as wide, its normals turned to match. */
export function widen(m: Mesh, by: number): Mesh {
  const data = m.data.slice();
  for (let i = 0; i < data.length; i += STRIDE) {
    data[i + 1]! *= by;
    const n = unit([data[i + 3]!, data[i + 4]! / by, data[i + 5]!]);
    data.set(n, i + 3);
  }
  return { ...m, data, min: [m.min[0], m.min[1] * by, m.min[2]], max: [m.max[0], m.max[1] * by, m.max[2]] };
}

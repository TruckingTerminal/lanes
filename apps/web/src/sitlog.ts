import { resting, type Company, type World } from "@lanes/engine";
import { afterHour, keepNote } from "./books.js";

/**
 * Where the trucks of the companies people run sat with nothing to do: read once a game hour (books.ts afterHour), so a
 * reload and a replay read the same spells. A spell opens when a truck stands idle with nothing booked, its driver not on
 * days off and the truck not on an empty move, and closes when it books, moves or goes home for its days off. Spells of
 * SPELL_KEEP_H hours or more are kept for KEEP_DAYS game days. Only the company's own trucks are read; nothing here is
 * written to the world.
 */
export interface Spell {
  truck: number;
  hub: number;
  place: number;
  fromT: number;
  toT: number;
}
interface Open {
  hub: number;
  place: number;
  fromT: number;
}
interface CoSits {
  /** The spells under way, by truck id. */
  open: Map<number, Open>;
  /** Closed spells, oldest end first. */
  spells: Spell[];
}
/** A closed spell is kept from this many game hours. */
export const SPELL_KEEP_H = 12;
/** How long a closed spell is kept, in game days. */
export const KEEP_DAYS = 60;

const SPELLS = new WeakMap<World, Map<number, CoSits>>();
keepNote("sitlog", SPELLS);

export function readSits(w: World): void {
  let by = SPELLS.get(w);
  const keepFrom = w.t - KEEP_DAYS * w.cfg.time.gameMinutesPerDay;
  for (const c of w.companies) {
    if (!c.human || c.role !== "carrier") continue;
    const trucks = w.trucksByCompany.get(c.id) ?? [];
    let s = by?.get(c.id);
    if (!s) {
      if (!trucks.length) continue;
      if (!by) SPELLS.set(w, (by = new Map()));
      by.set(c.id, (s = { open: new Map(), spells: [] }));
    }
    let held = 0;
    for (const t of trucks) {
      const sits = t.status === "idle" && t.loadId === null && t.nextLoadId === undefined && !resting(w, t);
      const o = s.open.get(t.id);
      if (o) {
        if (sits && t.hub === o.hub) {
          held++;
          continue;
        }
        close(s, t.id, o, w.t);
      }
      if (!sits) continue;
      // The idle clock restarts on arrival from an empty move; after days off it starts when they end.
      s.open.set(t.id, { hub: t.hub, place: t.place, fromT: Math.max(t.idleSinceT, t.sitSinceT ?? -Infinity) });
      held++;
    }
    // A truck that left the company while it sat: its spell ends here.
    if (held !== s.open.size) {
      const ids = new Set(trucks.map((t) => t.id));
      for (const [id, o] of s.open) if (!ids.has(id)) close(s, id, o, w.t);
    }
    while (s.spells.length && s.spells[0]!.toT < keepFrom) s.spells.shift();
  }
}
afterHour(readSits);

function close(s: CoSits, truck: number, o: Open, t: number): void {
  s.open.delete(truck);
  if (t - o.fromT >= SPELL_KEEP_H * 60) s.spells.push({ truck, hub: o.hub, place: o.place, fromT: o.fromT, toT: t });
}

export interface SitRecord {
  /** Spells there. */
  n: number;
  /** The longest, in game hours. */
  longestH: number;
  /** When the first began, and when the last ended (game minutes). */
  firstT: number;
  lastT: number;
}

/** The company's closed spells at a market in the last KEEP_DAYS days, of `minH` hours or more each; null with none. */
export function sitsAt(w: World, c: Company, hub: number, minH = SPELL_KEEP_H): SitRecord | null {
  const s = SPELLS.get(w)?.get(c.id);
  if (!s) return null;
  const keepFrom = w.t - KEEP_DAYS * w.cfg.time.gameMinutesPerDay;
  let r: SitRecord | null = null;
  for (const x of s.spells) {
    if (x.hub !== hub || x.toT < keepFrom) continue;
    const h = (x.toT - x.fromT) / 60;
    if (h < minH) continue;
    if (!r) r = { n: 0, longestH: 0, firstT: x.fromT, lastT: x.toT };
    r.n++;
    r.longestH = Math.max(r.longestH, h);
    r.firstT = Math.min(r.firstT, x.fromT);
    r.lastT = Math.max(r.lastT, x.toT);
  }
  return r;
}

/** The page's spells for a company, closed and under way (tests). */
export const spellsOf = (w: World, c: Company): { open: Map<number, Open>; spells: readonly Spell[] } | null => SPELLS.get(w)?.get(c.id) ?? null;

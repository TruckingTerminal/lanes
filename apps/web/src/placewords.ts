import type { Network, Place } from "@lanes/data";

/**
 * What a place is called on the page, and how many people live there. With freight.districts on, a world's network holds
 * sections of big cities (Place.city names the city's place): a section reads with its city first, "Chicago (New City), IL".
 * Every other place, and every place with the switch off, reads by its own name. Everything here reads the network it is
 * given, never the config or the data's tables: a world keeps the network it was made with.
 */

/** The parts of a network these words read. */
export type PlaceNet = Pick<Network, "places"> & { economy: { places: readonly Place[] } };

/**
 * A section's city and its own name, or null for a place that is no section. Both names are the data's own
 * (net.economy.places): the page's copy of the places (game.ts newWorld) gives a hub's town the hub's name, and New York
 * City's sections are New York City's, not the Newark hub's.
 */
export function sectionOf(net: PlaceNet, p: number): { cityPlace: number; city: string; section: string } | null {
  const c = net.places[p]?.city;
  if (c === undefined) return null;
  return { cityPlace: c, city: net.economy.places[c]!.name, section: net.economy.places[p]!.name };
}

/** A place's name: "Joliet", a section with its city first, "Chicago (New City)". */
export function placeName(net: PlaceNet, p: number): string {
  const s = sectionOf(net, p);
  return s ? `${s.city} (${s.section})` : net.places[p]!.name;
}

/** A place with its state, the page's one label: "Joliet, IL", "Chicago (New City), IL". */
export function placeLabel(net: PlaceNet, p: number): string {
  const x = net.places[p]!;
  return x.state ? `${placeName(net, p)}, ${x.state}` : placeName(net, p);
}

/** For a line too narrow for both: a section's city alone, any other place's name. */
export const cityName = (net: PlaceNet, p: number): string => sectionOf(net, p)?.city ?? net.places[p]!.name;

/** The names a search finds a place by: its name; for a section, its label, its own name and each city above it. */
export function searchNames(net: PlaceNet, p: number): string[] {
  const out = [placeName(net, p)];
  for (let s = sectionOf(net, p); s; s = sectionOf(net, s.cityPlace)) out.push(s.section, s.city);
  return out;
}

/**
 * A lane's two places, kept beside their names on a pay card and in the month's loads where the network has sections of
 * cities: more names stand twice there, and two places of one name can share a state and a market ("Newark, NJ").
 */
export interface LaneEnds {
  fromPlace?: number;
  toPlace?: number;
}
export const laneEnds = (net: PlaceNet, l: { originPlace: number; destPlace: number }): LaneEnds => (hasSections(net) ? { fromPlace: l.originPlace, toPlace: l.destPlace } : {});

/**
 * A name as placeName gives it, kept on a card, where only one short line shows it: a section of a city by its city alone.
 * A section's name starts with a capital; the one town with a parenthesis of its own, "Middlebury (village)", stays whole.
 */
export const cityOfName = (name: string): string => name.replace(/ \([A-Z].*\)$/, "");

/** Whether a network has sections of cities, as it does with freight.districts on. */
const sections = new WeakMap<object, boolean>();
export function hasSections(net: Pick<PlaceNet, "places">): boolean {
  let on = sections.get(net.places);
  if (on === undefined) sections.set(net.places, (on = net.places.some((p) => p.city !== undefined)));
  return on;
}

/** The people of a place: a city's with all its sections' (a section's own sections with them), any other place's own. */
export function peopleOf(net: PlaceNet, p: number): number {
  let n = 0;
  for (const x of net.places) {
    if (x === net.places[p]) n += x.pop;
    else for (let c = x.city; c !== undefined; c = net.places[c]!.city) if (c === p) n += x.pop;
  }
  return n;
}

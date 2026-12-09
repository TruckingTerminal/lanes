import type { Network } from "@lanes/data";
import { regionRadiusMi } from "./dispatcherLimits.js";
import type { Company } from "./types.js";
import { placeLegMiles, placeMiles, placeOfHub, roadMilesOn, type World } from "./world.js";

/**
 * The dispatcher's limits, rule 3 (the home region), measured on towns: a run that starts at place A and ends at place B
 * ends inside the home region when B is within the region's radius of the home town (the home hub's own place), or B is
 * nearer the home town than A. Miles are the company's own empty-mile measure (world.ts emptyMiles): the road's for a
 * human company with board.roadMilesHuman on, else the quick estimate, so the board, the reach and the region read one
 * kind of mile.
 */

/**
 * Road miles from each home town in use to the places asked about: one number a place (NaN until asked), filled as places
 * are asked for, per network. Held off the world like the other derived caches and never saved; road miles depend on the
 * network alone, so a pair dropped from the route cache (PLACE_ROUTES_MAX) is never routed again for the region.
 */
const ROAD_FROM_HOME = new WeakMap<Network, Map<number, Float64Array>>();

function roadRow(net: Network, home: number): Float64Array {
  let byHome = ROAD_FROM_HOME.get(net);
  if (!byHome) ROAD_FROM_HOME.set(net, (byHome = new Map()));
  let row = byHome.get(home);
  if (!row) byHome.set(home, (row = new Float64Array(net.places.length).fill(Number.NaN)));
  return row;
}

/** A company's home town: its home hub's own place. */
export const homeTownOf = (c: Company): number => placeOfHub(c.homeHub);

/**
 * A place's miles from the company's home town, by the company's own empty-mile measure (world.ts emptyMiles, from the home
 * town to the place): the road's for a human company with board.roadMilesHuman on (kept in a table per home town), else
 * the quick estimate. 0 at the home town.
 */
export function homeMiles(w: World, c: Company, place: number): number {
  const home = homeTownOf(c);
  if (place === home) return 0;
  if (!roadMilesOn(w, c)) return placeMiles(w, home, place);
  const row = roadRow(w.net, home);
  let mi = row[place]!;
  if (Number.isNaN(mi)) row[place] = mi = placeLegMiles(w, home, place);
  return mi;
}

/** How many places the road table holds for the company's home town (0 without road miles): for measuring the table. */
export function homeMilesKnown(w: World, c: Company): number {
  if (!roadMilesOn(w, c)) return 0;
  let n = 0;
  for (const x of roadRow(w.net, homeTownOf(c))) if (!Number.isNaN(x)) n++;
  return n;
}

/**
 * Rule 3's test at a given radius (miles from the home town; null is anywhere), on towns: a run from `fromPlace` to
 * `toPlace` ends within the radius of the home town, or nearer the home town than it starts (homeMiles).
 */
export function placeEndsInRegionAt(w: World, c: Company, fromPlace: number, toPlace: number, radiusMi: number | null): boolean {
  if (radiusMi === null) return true;
  const toHome = homeMiles(w, c, toPlace);
  return toHome <= radiusMi || toHome < homeMiles(w, c, fromPlace);
}

/** Rule 3 at the company's own radius (regionRadiusMi): a run from `fromPlace` to `toPlace` ends inside the home region. */
export function placeEndsInRegion(w: World, c: Company, fromPlace: number, toPlace: number): boolean {
  return placeEndsInRegionAt(w, c, fromPlace, toPlace, regionRadiusMi(w, c));
}

/**
 * What rule 3 measures a delivery on, for a region pass's log entry: the region's radius as the company's orders stand
 * (regionRadiusMi; null is anywhere) and the delivery town's miles from the home town (homeMiles).
 */
export function regionMeasure(w: World, c: Company, destPlace: number): { radiusMi: number | null; destMi: number } {
  return { radiusMi: regionRadiusMi(w, c), destMi: homeMiles(w, c, destPlace) };
}

/**
 * Rule 3 for a caller that has only hubs (the page, until it reads places): a run between the two hubs' own places, at the
 * company's radius (placeEndsInRegion). The engine's callers pass places.
 */
export function endsInRegion(w: World, c: Company, fromHub: number, destHub: number): boolean {
  return placeEndsInRegion(w, c, placeOfHub(fromHub), placeOfHub(destHub));
}

/** Rule 3 at a given radius for a caller that has only hubs: a run between the two hubs' own places (placeEndsInRegionAt). */
export function endsInRegionAt(w: World, c: Company, fromHub: number, destHub: number, radiusMi: number | null): boolean {
  return placeEndsInRegionAt(w, c, placeOfHub(fromHub), placeOfHub(destHub), radiusMi);
}

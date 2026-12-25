import type { Equipment } from "@lanes/config";
import { COMMODITIES, COMMODITY_INDEX, SEASON_MONTHS, type CommodityId } from "./commodities.js";
import { BASE_PRODUCTION, CONSUMPTION_PER_100K, PLACE_PRODUCTION, PRODUCE_SEASON_OF_STATE, PRODUCE_SEASONS, STATE_CONSUMPTION, STATE_PRODUCTION } from "./economy.js";
import { DISTRICT_JOBS, DISTRICT_ROWS, DISTRICT_TOWN_CITY, DISTRICT_TOWN_PEOPLE } from "./districts.js";
import { FREIGHT_BUSINESSES, PEOPLE_RECEIVE } from "./freightBusinesses.js";
import { PLACE_ROWS } from "./places.js";

/** A place: a town or metro under one of the 60 markets (DESIGN-PLACES.md). */
export interface Place {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  pop: number;
  /** The hub whose board this place's freight trades on. */
  market: number;
  /** Where the place joins the road network (the nearest road that actually goes somewhere). */
  atLat: number;
  atLon: number;
  /** With freight.districts, for a section or a district of a city: its city's place index (a borough's section: the borough's). */
  city?: number;
}

/** Farm, ranch, mine and forest output doesn't scale with a town's size; factories and warehouses do. */
const LAND_BASED = new Set<CommodityId>(["produce", "dairy", "meat", "hay", "potatoes", "trees", "feed", "oilfield", "lumber"]);

export interface Economy {
  places: Place[];
  /** Relative production of commodity c at place p: production[p * C + c]. */
  production: Float64Array;
  /** Relative consumption, same layout. */
  consumption: Float64Array;
  /** Place indices under each market, biggest first. */
  byMarket: number[][];
  /** Per market and commodity, the sum of its places' production: marketProduction[m * C + c]. */
  marketProduction: Float64Array;
}

export const COMMODITY_COUNT = COMMODITIES.length;

export function loadPlaces(): Place[] {
  return PLACE_ROWS.map((r) => ({ id: r[0], name: r[1], state: r[2], lat: r[3], lon: r[4], pop: r[5], market: r[6], atLat: r[7], atLon: r[8] }));
}

/**
 * freight.districts' places (districts.ts): loadPlaces' own at the same indices, so PLACE_OF_HUB and a place index mean
 * the same in both, each with its own people only; then the suburbs, city sections, freight towns and the big cities'
 * districts by direction ("Northwest", its city in `city`).
 */
export function loadDistricts(): Place[] {
  const towns: Place[] = loadPlaces().map((p, i) => ({ ...p, pop: DISTRICT_TOWN_PEOPLE[i]! }));
  for (const [town, city] of DISTRICT_TOWN_CITY) towns[town]!.city = city;
  const rows = DISTRICT_ROWS.map((r): Place => {
    const p: Place = { id: r[0], name: r[1], state: r[2], lat: r[3], lon: r[4], pop: r[5], market: r[6], atLat: r[7], atLon: r[8] };
    if (r[9] !== undefined) p.city = r[9];
    return p;
  });
  return [...towns, ...rows];
}

/** Builds who-makes-what and who-buys-what from the tables in economy.ts. */
export function buildEconomy(places: Place[], marketCount: number): Economy {
  const C = COMMODITY_COUNT;
  const P = places.length;
  const production = new Float64Array(P * C);
  const consumption = new Float64Array(P * C);
  const byMarket: number[][] = Array.from({ length: marketCount }, () => []);
  const marketProduction = new Float64Array(marketCount * C);
  for (let p = 0; p < P; p++) {
    const place = places[p]!;
    // Factories and warehouses go with people: a town of 5,000 ships a twentieth of what a city of 100,000 does
    // (the land-based goods below don't scale, which is what puts freight at a town of 1,200 in Montana).
    const size = Math.max(place.pop, 1_000) / 100_000;
    const state = STATE_PRODUCTION[place.state] ?? {};
    const extra = PLACE_PRODUCTION[place.id] ?? {};
    const stateCons = STATE_CONSUMPTION[place.state] ?? {};
    for (let c = 0; c < C; c++) {
      const id = COMMODITIES[c]!.id;
      const land = LAND_BASED.has(id);
      const base = (BASE_PRODUCTION[id] ?? 0) * size + (state[id] ?? 0) * (land ? 1 : size) + (extra[id] ?? 0) * (land ? 1 : Math.max(size, 0.5));
      production[p * C + c] = base;
      consumption[p * C + c] = (CONSUMPTION_PER_100K[id] ?? 0) * (place.pop / 100_000) + (stateCons[id] ?? 0) * size;
      marketProduction[place.market * C + c] = (marketProduction[place.market * C + c] ?? 0) + base;
    }
    byMarket[place.market]!.push(p);
  }
  for (const list of byMarket) list.sort((a, b) => places[b]!.pop - places[a]!.pop || a - b);
  return { places, production, consumption, byMarket, marketProduction };
}

/**
 * The total a market receives of a commodity economy.ts gives it no buyers for (imports everywhere, oilfield equipment
 * outside the oil states; the engine then ends such a load at the market city's own point): next to nothing, so nothing
 * that sums a place's freight moves (engine docks.ts aroundTheClock), and enough to split over the receivers.
 */
const NO_BUYERS = 1e-30;

/** The jobs at each of freight.districts' places by business: jobs[p * FREIGHT_BUSINESSES.length + b] (packed in districts.ts). */
export function districtJobs(): Float64Array {
  const B = FREIGHT_BUSINESSES.length;
  const packed = DISTRICT_JOBS.split(" ");
  // The step each digit stands for, by repeated multiplying: the same bits in every engine.
  const step = new Float64Array(62);
  for (let k = 1; k < 62; k++) step[k] = k === 1 ? 10 : step[k - 1]! * 1.2;
  const out = new Float64Array(packed.length * B);
  packed.forEach((s, p) => {
    for (let b = 0; b < s.length; b++) {
      const c = s.charCodeAt(b); // 0-9, A-Z, a-z
      out[p * B + b] = step[c < 58 ? c - 48 : c < 91 ? c - 55 : c - 61]!;
    }
  });
  return out;
}

/**
 * freight.districts' economy over loadDistricts' places: every market ships and receives what buildEconomy gives it over
 * loadPlaces' towns, commodity by commodity and month by month, and only the places inside the market change. A market's
 * freight in a commodity is split over its places by the businesses that ship it, and by the people and the businesses
 * that receive it (freightBusinesses.ts). Two parts of what is shipped stay at the towns that ship them in buildEconomy:
 * a town's own part in economy.ts (PLACE_PRODUCTION: Gary's steel, Savannah's import boxes), and what the fields, ranches,
 * mines and forests of a state ship (LAND_BASED, which doesn't scale with people). A city with sections or districts keeps
 * its own part among them, by the businesses there that ship it: Los Angeles's boxes at San Pedro and Wilmington too, and
 * not all at the city's one point; land-based freight, which follows no business, at its own row. A commodity a market has
 * no buyers for in buildEconomy gets receivers all the same, at a total of NO_BUYERS.
 */
export function buildDistrictEconomy(places: Place[], marketCount: number): Economy {
  const C = COMMODITY_COUNT;
  const B = FREIGHT_BUSINESSES.length;
  const P = places.length;
  const towns = loadPlaces();
  const base = buildEconomy(towns, marketCount);
  const production = new Float64Array(P * C);
  const consumption = new Float64Array(P * C);
  // Each market's freight to split: all of it but the towns' own parts, and for a land-based commodity the part that
  // scales with people.
  const ships = new Float64Array(marketCount * C);
  const receives = new Float64Array(marketCount * C);
  towns.forEach((t, p) => {
    const size = Math.max(t.pop, 1_000) / 100_000;
    const extra = PLACE_PRODUCTION[t.id] ?? {};
    for (let c = 0; c < C; c++) {
      const id = COMMODITIES[c]!.id;
      const all = base.production[p * C + c]!;
      const own = (extra[id] ?? 0) * Math.max(size, 0.5);
      const split = LAND_BASED.has(id) ? (BASE_PRODUCTION[id] ?? 0) * size : own > 0 ? Math.max(0, all - own) : all;
      production[p * C + c] = all - split;
      ships[t.market * C + c]! += split;
      receives[t.market * C + c]! += base.consumption[p * C + c]!;
    }
  });
  // Every place's weight as a shipper and as a receiver: a business's share by the jobs here over the country's.
  const jobs = districtJobs();
  const inAll = new Float64Array(B);
  for (let i = 0; i < jobs.length; i++) inAll[i % B]! += jobs[i]!;
  let people = 0;
  for (const p of places) people += p.pop;
  const out = new Float64Array(P * C);
  const into = new Float64Array(P * C);
  FREIGHT_BUSINESSES.forEach((k, b) => {
    for (const [table, w] of [[k.ships, out], [k.receives, into]] as const) {
      for (const [id, share] of Object.entries(table ?? {})) {
        const c = COMMODITY_INDEX[id as CommodityId];
        for (let p = 0; p < P; p++) w[p * C + c]! += (share * jobs[p * B + b]!) / inAll[b]!;
      }
    }
  });
  for (const [id, share] of Object.entries(PEOPLE_RECEIVE)) {
    const c = COMMODITY_INDEX[id as CommodityId];
    for (let p = 0; p < P; p++) into[p * C + c]! += (share * places[p]!.pop) / people;
  }
  // A city's own part over its own row, its sections and its districts.
  const parts = new Map<number, number[]>();
  places.forEach((p, i) => {
    let city = i;
    while (places[city]!.city !== undefined) city = places[city]!.city!;
    if (city !== i && PLACE_PRODUCTION[places[city]!.id]) parts.set(city, [...(parts.get(city) ?? [city]), i]);
  });
  for (const [city, list] of parts) {
    for (const id of Object.keys(PLACE_PRODUCTION[places[city]!.id]!) as CommodityId[]) {
      if (LAND_BASED.has(id)) continue;
      const c = COMMODITY_INDEX[id];
      const own = production[city * C + c]!;
      let sum = 0;
      for (const p of list) sum += out[p * C + c]!;
      if (!(sum > 0)) continue;
      production[city * C + c] = 0;
      for (const p of list) production[p * C + c]! += (own * out[p * C + c]!) / sum;
    }
  }
  const byMarket: number[][] = Array.from({ length: marketCount }, () => []);
  places.forEach((p, i) => byMarket[p.market]!.push(i));
  const marketProduction = new Float64Array(marketCount * C);
  for (let m = 0; m < marketCount; m++) {
    const list = byMarket[m]!;
    list.sort((a, b) => places[b]!.pop - places[a]!.pop || a - b);
    for (let c = 0; c < C; c++) {
      for (const [total, w, to] of [[ships[m * C + c]!, out, production], [receives[m * C + c]! || NO_BUYERS, into, consumption]] as const) {
        if (!(total > 0)) continue;
        let sum = 0;
        for (const p of list) sum += w[p * C + c]!;
        // A market without a business that handles it: by its people.
        const byPeople = !(sum > 0);
        if (byPeople) for (const p of list) sum += places[p]!.pop;
        for (const p of list) to[p * C + c]! += (total * (byPeople ? places[p]!.pop : w[p * C + c]!)) / sum;
      }
      for (const p of list) marketProduction[m * C + c]! += production[p * C + c]!;
    }
  }
  return { places, production, consumption, byMarket, marketProduction };
}

/** This month's volume multiplier for a commodity shipped from a place (produce follows its region's calendar). */
export function seasonMult(c: number, place: Place, month: number): number {
  const k = COMMODITIES[c]!;
  if (k.id === "produce") {
    const region = PRODUCE_SEASON_OF_STATE[place.state];
    if (region) return PRODUCE_SEASONS[region]![month]!;
  }
  return SEASON_MONTHS[k.season][month]!;
}

/** seasonMult where it is one number for every place this month: every commodity but produce, whose season is its region's. */
const seasonEverywhere = (c: number, month: number): number | null => {
  const k = COMMODITIES[c]!;
  return k.id === "produce" ? null : SEASON_MONTHS[k.season][month]!;
};

/** Commodities that ride in this trailer type. */
export const commoditiesFor = (eq: Equipment): number[] => COMMODITIES.flatMap((k, i) => (k.equipment === eq ? [i] : []));

/**
 * Weights for drawing what ships from a market this month, for one trailer type:
 * each commodity's production over the market's places times its season there.
 */
export function marketMix(eco: Economy, market: number, eq: Equipment, month: number): { commodity: number; weight: number }[] {
  const out: { commodity: number; weight: number }[] = [];
  const { production, places } = eco;
  const list = eco.byMarket[market] ?? [];
  for (const c of commoditiesFor(eq)) {
    const season = seasonEverywhere(c, month);
    let w = 0;
    for (const p of list) w += production[p * COMMODITY_COUNT + c]! * (season ?? seasonMult(c, places[p]!, month));
    if (w > 0) out.push({ commodity: c, weight: w });
  }
  return out;
}

/** Weights over a market's places for shipping commodity c this month. */
export function originWeights(eco: Economy, market: number, c: number, month: number): { place: number; weight: number }[] {
  const { production, places } = eco;
  const season = seasonEverywhere(c, month);
  const out: { place: number; weight: number }[] = [];
  for (const p of eco.byMarket[market] ?? []) {
    const weight = production[p * COMMODITY_COUNT + c]! * (season ?? seasonMult(c, places[p]!, month));
    if (weight > 0) out.push({ place: p, weight });
  }
  return out;
}

/** Weights over a market's places for receiving commodity c (population and industry). */
export function destWeights(eco: Economy, market: number, c: number): { place: number; weight: number }[] {
  const out: { place: number; weight: number }[] = [];
  for (const p of eco.byMarket[market] ?? []) {
    const weight = eco.consumption[p * COMMODITY_COUNT + c]!;
    if (weight > 0) out.push({ place: p, weight });
  }
  return out;
}

export { COMMODITIES, COMMODITY_INDEX };

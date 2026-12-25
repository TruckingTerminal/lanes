import { describe, expect, it } from "vitest";
import { populate, ruleBotHook } from "@lanes/agents";
import { applyLevers, economyConfig, gameRunConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";
import {
  buildEconomy,
  buildNetwork,
  COMMODITIES,
  COMMODITY_COUNT,
  destWeights,
  DISTRICT_PLACE_ROUTES_MAX,
  districtJobs,
  FREIGHT_BUSINESSES,
  greatCircleMiles,
  hubs,
  loadDistricts,
  loadPlaces,
  marketMix,
  neutralFeeds,
  originWeights,
  PEOPLE_RECEIVE,
  PLACE_OF_HUB,
  PLACE_PRODUCTION,
  placeRoute,
  type CommodityId,
  type Economy,
  type Place,
} from "@lanes/data";
import { companyAccount, createWorld, stepHour, type Load, type World } from "@lanes/engine";
import { dockHoursAt } from "../src/docks.js";
import { liveBefore20261225 } from "./live-before-2026-12-25.js";

/**
 * freight.districts: the second places dataset (data districts.ts) and its economy (data flows.ts buildDistrictEconomy).
 * Off, the network is places.ts's. On, the same towns stand at the same indices with the suburbs, city sections, freight
 * towns and the big cities' districts by direction after them, and a market's freight is split over its places by the
 * businesses and the people there, its totals as they are off.
 */
const ON = withLiveLevers();
const OFF = applyLevers(ON, { "freight.districts.enabled": false });
const off = buildNetwork(hubs, OFF);
const on = buildNetwork(hubs, ON);
const towns = loadPlaces();
const M = hubs.length;
const sum = (xs: readonly { weight: number }[]) => xs.reduce((a, x) => a + x.weight, 0);
const index = (id: string) => {
  const i = on.places.findIndex((p) => p.id === id);
  if (i < 0) throw new Error(`no place ${id}`);
  return i;
};

describe("freight.districts off", () => {
  it("is the default; the live levers turn it on, the live set before them and a world of the game's companies have it off, and a config without the key reads as off", () => {
    expect(economyConfig.freight.districts?.enabled).toBe(false);
    expect(Object.entries(LIVE_LEVERS).filter(([k]) => k.startsWith("freight.districts"))).toEqual([["freight.districts.enabled", true]]);
    expect(ON.freight.districts?.enabled).toBe(true);
    expect(OFF.freight.districts?.enabled).toBe(false);
    expect(liveBefore20261225().freight.districts?.enabled).toBe(false);
    expect(gameRunConfig().freight.districts?.enabled).toBe(false);
    const { districts: _, ...freight } = OFF.freight;
    const without = { ...OFF, freight } as EconomyConfig;
    expect(buildNetwork(hubs, without).places).toEqual(off.places);
  });

  it("builds the towns of places.ts and their economy", () => {
    expect(off.places).toEqual(towns);
    const eco = buildEconomy(towns, M);
    expect(off.economy.production).toEqual(eco.production);
    expect(off.economy.consumption).toEqual(eco.consumption);
  });
});

describe("freight.districts' places", () => {
  it("keeps every town at its index, with its market and its road, and adds places after them", () => {
    expect(on.places.length).toBeGreaterThan(towns.length + 2_000);
    towns.forEach((t, i) => {
      const { pop: _a, ...was } = t;
      const { pop: _b, city: _c, ...is } = on.places[i]!; // its city, where it is a section: below
      expect(is).toEqual(was);
    });
    expect(on.lanes.length).toBe(off.lanes.length);
  });

  it("gives every place a name, a state, a point, a market and an id of its own", () => {
    const ids = new Set<string>();
    for (const p of on.places) {
      expect(p.name, p.id).toMatch(/^[A-Z].*[A-Za-z.)]$|^[A-Z].*\d$/);
      expect(p.name, p.id).not.toMatch(/\d{5}|https?:|duplicate/i);
      expect(p.state === "" || /^[A-Z]{2}$/.test(p.state), p.id).toBe(true);
      expect(Number.isInteger(p.market) && p.market >= 0 && p.market < M, p.id).toBe(true);
      for (const x of [p.lat, p.lon, p.atLat, p.atLon, p.pop]) expect(Number.isFinite(x), p.id).toBe(true);
      expect(p.pop, p.id).toBeGreaterThanOrEqual(0);
      ids.add(p.id);
    }
    expect(ids.size).toBe(on.places.length);
  });

  it("gives every added place a road to its market", () => {
    const none: string[] = [];
    for (let p = towns.length; p < on.places.length; p++) {
      const r = placeRoute(on, p, PLACE_OF_HUB[on.places[p]!.market]!);
      if (!r || !Number.isFinite(r.miles) || !Number.isFinite(r.hours)) none.push(on.places[p]!.id);
    }
    expect(none).toEqual([]);
  });

  it("leaves the roads between the hubs and the towns as they are: the same miles, hours and tolls", () => {
    on.lanes.forEach((l, i) => {
      const was = off.lanes[i]!;
      expect([l.origin, l.dest]).toEqual([was.origin, was.dest]);
      expect(Math.abs(l.miles - was.miles)).toBeLessThanOrEqual(1); // whole miles: a rounding either way
      expect(l.hours).toBeCloseTo(was.hours, 6);
      expect(l.tollFd).toBeCloseTo(was.tollFd, 6);
    });
    for (let a = 0; a < towns.length; a += 97) for (let b = 5; b < towns.length; b += 487) {
      if (a === b) continue;
      const x = placeRoute(off, a, b);
      const y = placeRoute(on, a, b);
      expect(y === null, `${towns[a]!.id} to ${towns[b]!.id}`).toBe(x === null);
      if (x && y) expect(y.miles, `${towns[a]!.id} to ${towns[b]!.id}`).toBeCloseTo(x.miles, 3);
    }
  });

  it("has no two places of one name and state in a market but the ones GeoNames has twice", () => {
    const seen = new Map<string, number>();
    const twice: string[] = [];
    on.places.forEach((p, i) => {
      const k = `${p.name}|${p.state}|${p.market}${isDistrict(p, i) ? `|${p.city}` : ""}`; // Dallas and Fort Worth each have a Northwest
      const j = seen.get(k);
      if (j !== undefined) {
        twice.push(`${p.name}, ${p.state}`);
        expect(greatCircleMiles(p, on.places[j]!), p.id).toBeGreaterThan(4); // apart: not one town in twice
      }
      seen.set(k, i);
    });
    expect(twice.sort()).toEqual(["Eastchester, NY", "Madawaska, ME", "Red Hill, SC"]);
  });

  it("keeps every hub's place valid, and names each section's city", () => {
    PLACE_OF_HUB.forEach((p, h) => {
      expect(on.places[p]!.market, hubs[h]!.id).toBe(h);
      expect(on.places[p]!.name).toBe(off.places[p]!.name);
    });
    const sections = on.places.flatMap((p, i) => (p.city === undefined ? [] : [{ p, i }]));
    expect(sections.length).toBeGreaterThan(200);
    for (const { p, i } of sections) {
      const city = on.places[p.city!];
      expect(city, p.id).toBeDefined();
      expect(p.city).not.toBe(i);
      expect(greatCircleMiles(p, city!), p.id).toBeLessThan(60);
    }
  });
});

describe("freight.districts' economy", () => {
  it("shares out all of each commodity in the business table", () => {
    const ships = new Map<string, number>();
    const receives = new Map<string, number>(Object.entries(PEOPLE_RECEIVE) as [string, number][]);
    for (const b of FREIGHT_BUSINESSES) {
      for (const [c, x] of Object.entries(b.ships ?? {})) ships.set(c, (ships.get(c) ?? 0) + (x as number));
      for (const [c, x] of Object.entries(b.receives ?? {})) receives.set(c, (receives.get(c) ?? 0) + (x as number));
    }
    for (const [c, x] of ships) expect(x, `${c} ships`).toBeCloseTo(1, 9);
    for (const c of COMMODITIES) expect(receives.get(c.id) ?? 0, `${c.id} receives`).toBeCloseTo(1, 9);
    expect(districtJobs().length).toBe(on.places.length * FREIGHT_BUSINESSES.length);
  });

  it("leaves what each market ships and receives as it is, by commodity and month", () => {
    const near = (a: number, b: number, what: string) => expect(Math.abs(a - b) <= 1e-6 * a + 1e-12, `${what}: ${a} against ${b}`).toBe(true);
    for (let m = 0; m < M; m++) {
      for (let c = 0; c < COMMODITY_COUNT; c++) {
        const at = `${hubs[m]!.id} ${COMMODITIES[c]!.id}`;
        near(off.economy.marketProduction[m * COMMODITY_COUNT + c]!, on.economy.marketProduction[m * COMMODITY_COUNT + c]!, at);
        near(sum(destWeights(off.economy, m, c)), sum(destWeights(on.economy, m, c)), `${at} in`);
        for (let month = 0; month < 12; month++) near(sum(originWeights(off.economy, m, c, month)), sum(originWeights(on.economy, m, c, month)), `${at} month ${month}`);
      }
      for (const eq of ["van", "reefer", "flatbed"] as const) {
        const a = marketMix(off.economy, m, eq, 6);
        const b = marketMix(on.economy, m, eq, 6);
        expect(b.map((x) => x.commodity)).toEqual(a.map((x) => x.commodity));
      }
    }
  });

  it("gives every commodity receivers in every market, the ones economy.ts has no buyers for among them", () => {
    for (let m = 0; m < M; m++) for (let c = 0; c < COMMODITY_COUNT; c++) expect(destWeights(on.economy, m, c).length, `${hubs[m]!.id} ${COMMODITIES[c]!.id}`).toBeGreaterThan(0);
  });

  it("spreads each market's freight over its places: no market has half at its centre point", () => {
    const share = (eco: Economy, m: number, side: "production" | "consumption") => {
      let all = 0;
      let centre = 0;
      for (const p of eco.byMarket[m]!) for (let c = 0; c < COMMODITY_COUNT; c++) {
        const x = eco[side][p * COMMODITY_COUNT + c]!;
        all += x;
        if (p === PLACE_OF_HUB[m]) centre += x;
      }
      return centre / all;
    };
    const mean = (eco: Economy, side: "production" | "consumption") => hubs.reduce((a, _, m) => a + share(eco, m, side), 0) / M;
    for (const side of ["production", "consumption"] as const) {
      for (let m = 0; m < M; m++) expect(share(on.economy, m, side), hubs[m]!.id).toBeLessThan(0.5);
      expect(mean(on.economy, side)).toBeLessThan(mean(off.economy, side) / 2);
    }
  });

  it("puts freight where the warehouses and the ports are", () => {
    const imports = COMMODITIES.findIndex((c) => c.id === "imports");
    const total = (id: string, side: "production" | "consumption", but = -1) => {
      const p = index(id);
      const m = on.places[p]!.market;
      const of = (q: number) => on.economy[side].subarray(q * COMMODITY_COUNT, (q + 1) * COMMODITY_COUNT).reduce((a, x, c) => (c === but ? a : a + x), 0);
      return of(p) / on.economy.byMarket[m]!.reduce((a, q) => a + of(q), 0);
    };
    for (const id of ["IL-ElkGroveVill", "IL-Romeoville", "TX-Coppell"]) expect(total(id, "production"), id).toBeGreaterThan(0.01);
    // Beside the port of Los Angeles, whose boxes stay in the city: of what else the market ships.
    expect(total("CA-Carson", "production", imports)).toBeGreaterThan(0.01);
    for (const id of ["CA-SanPedro", "CA-Wilmington"]) expect(total(id, "production"), id).toBeGreaterThan(0.02);
  });
});

/** The places a big city's freight is at where it has no section: districts named by their direction from the city's point. */
const DIRECTIONS: Record<string, string> = { North: "N", Northeast: "NE", East: "E", Southeast: "SE", South: "S", Southwest: "SW", West: "W", Northwest: "NW" };
const isDistrict = (p: Place, i: number) => i >= towns.length && p.city !== undefined && p.name in DIRECTIONS;
const districts = on.places.flatMap((p, i) => (isDistrict(p, i) ? [{ p, i }] : []));
/** The city at the end of the chain (a section's borough's city), or the place itself. */
const cityOf = (i: number): number => {
  while (on.places[i]!.city !== undefined) i = on.places[i]!.city!;
  return i;
};
const freightOf = (eco: Economy, side: "production" | "consumption", p: number) => eco[side].subarray(p * COMMODITY_COUNT, (p + 1) * COMMODITY_COUNT).reduce((a, x) => a + x, 0);
const shareOf = (eco: Economy, side: "production" | "consumption", p: number) => freightOf(eco, side, p) / eco.byMarket[eco.places[p]!.market]!.reduce((a, q) => a + freightOf(eco, side, q), 0);

describe("freight.districts' big cities", () => {
  it("makes districts by direction: each with its city, a name of the eight, the city's market, a road and freight", () => {
    expect(districts.length).toBeGreaterThan(400);
    const seen = new Set<string>();
    for (const { p, i } of districts) {
      const city = on.places[p.city!]!;
      expect(city.city, p.id).toBeUndefined(); // a district is a city's own, not a section's
      expect([p.state, p.market], p.id).toEqual([city.state, city.market]);
      expect(p.id.replace(/2$/, "").endsWith(DIRECTIONS[p.name]!), p.id).toBe(true);
      expect(greatCircleMiles(p, city), p.id).toBeLessThan(15.1);
      expect(seen.has(`${p.city}|${p.name}`), p.id).toBe(false); // one of each at most
      seen.add(`${p.city}|${p.name}`);
      expect(placeRoute(on, i, p.city!), p.id).not.toBeNull();
      expect(freightOf(on.economy, "production", i) + freightOf(on.economy, "consumption", i), p.id).toBeGreaterThan(0);
    }
  });

  it("puts each district in the direction it is named for", () => {
    const names = Object.keys(DIRECTIONS);
    for (const { p } of districts) {
      const city = on.places[p.city!]!;
      const turn = (Math.atan2((p.lon - city.lon) * Math.cos((city.lat * Math.PI) / 180), p.lat - city.lat) / (Math.PI / 4) + 8) % 8;
      const off = Math.abs(turn - names.indexOf(p.name));
      expect(Math.min(off, 8 - off), p.id).toBeLessThan(0.75);
    }
  });

  it("leaves an enclave and a suburb the freight addressed to it, and a big city's to the city", () => {
    const at = (name: string, state: string) => on.places.findIndex((p) => p.name === name && p.state === state);
    const spring = at("Spring Valley", "TX");
    if (spring >= 0) for (const side of ["production", "consumption"] as const) expect(shareOf(on.economy, side, spring), side).toBeLessThan(0.002);
    const under: [string, string, number][] = [["Southaven", "MS", 0.05], ["Yulee", "FL", 0.01], ["Upper Arlington", "OH", 0.005], ["Bellaire", "TX", 0.005]];
    for (const [name, state, most] of under) {
      const p = at(name, state);
      expect(p, name).toBeGreaterThanOrEqual(0);
      for (const side of ["production", "consumption"] as const) expect(shareOf(on.economy, side, p), `${name} ${side}`).toBeLessThan(most);
    }
    // The warehouse towns keep theirs.
    for (const [name, state, least] of [["Tolleson", "AZ", 0.05], ["Commerce", "CA", 0.01], ["Groveport", "OH", 0.05], ["Haslet", "TX", 0.02]] as const) expect(shareOf(on.economy, "production", at(name, state)), name).toBeGreaterThan(least);
  });

  it("names a section's city, and never a city of its own as a section", () => {
    const byId = (id: string) => on.places[index(id)]!;
    expect(on.places[byId("CA-SanPedro").city!]!.name).toBe("Los Angeles");
    expect(byId("NY-Eastchester").city).toBeUndefined();
    expect(on.places.filter((p) => p.name === "Tuckahoe" && p.city !== undefined)).toEqual([]);
    // A hub's own place is a city's, and a place with a city is in that city's state.
    for (const p of PLACE_OF_HUB) expect(on.places[p]!.city).toBeUndefined();
    on.places.forEach((p, i) => {
      if (p.city !== undefined) expect(on.places[cityOf(i)]!.state, p.id).toBe(p.state);
    });
    expect(towns.flatMap((t, i) => (on.places[i]!.city === undefined ? [] : [`${t.name}, ${on.places[on.places[i]!.city!]!.name}`])).sort()).toEqual([
      "Broad Ripple, Indianapolis",
      "Gwynn Oak, Baltimore",
      "Hyde Park, Boston",
      "North Stamford, Stamford",
      "Valencia, Santa Clarita",
    ]);
  });

  it("counts a city's people once over the city, its sections and its districts", () => {
    const whole = new Map<number, number>();
    on.places.forEach((p, i) => whole.set(cityOf(i), (whole.get(cityOf(i)) ?? 0) + p.pop));
    // Round counts of the cities (GeoNames), with the small towns beside them that are no place of their own.
    for (const [id, people] of [["TX-Houston", 2_314_157], ["CA-LosAngeles", 3_820_914], ["IL-Chicago", 2_664_452], ["DC-Washington", 689_545], ["AZ-Phoenix", 1_650_070], ["TN-Memphis", 633_104]] as const) {
      const n = whole.get(index(id))!;
      expect(n / people, `${id} ${n}`).toBeGreaterThan(0.95);
      expect(n / people, `${id} ${n}`).toBeLessThan(1.1);
    }
    // All places together: places.ts's rows hold 303,410,293, many of a county seat's people twice; here no one twice.
    const all = on.places.reduce((a, p) => a + p.pop, 0);
    expect(all).toBeGreaterThan(225_000_000);
    expect(all).toBeLessThan(240_000_000);
  });
});

/** What fields, ranches, mines and forests ship, which doesn't scale with a town's people (data flows.ts). */
const LAND_BASED = new Set<CommodityId>(["produce", "dairy", "meat", "hay", "potatoes", "trees", "feed", "oilfield", "lumber"]);

describe("freight.districts and the towns' own freight", () => {
  it("keeps what economy.ts writes for a town at the town, for every commodity; a city with sections ships it from among them", () => {
    const parts = new Map<number, number[]>();
    on.places.forEach((_, i) => parts.set(cityOf(i), [...(parts.get(cityOf(i)) ?? []), i]));
    let own = 0;
    for (const [id, mix] of Object.entries(PLACE_PRODUCTION)) {
      const p = index(id);
      const size = Math.max(0.5, Math.max(towns[p]!.pop, 1_000) / 100_000); // as buildEconomy: a land-based one doesn't scale
      for (const [c, x] of Object.entries(mix) as [CommodityId, number][]) {
        const k = COMMODITIES.findIndex((y) => y.id === c);
        const shipped = (parts.get(p) ?? [p]).reduce((a, q) => a + on.economy.production[q * COMMODITY_COUNT + k]!, 0);
        expect(shipped, `${id} ${c}`).toBeGreaterThanOrEqual(x * (LAND_BASED.has(c) ? 1 : size) * (1 - 1e-6));
        own++;
      }
    }
    expect(own).toBeGreaterThan(200);
    // A town without sections or districts ships its own part itself, and Gary more steel than any place of its market.
    const steel = COMMODITIES.findIndex((y) => y.id === "steel");
    const gary = index("IN-Gary");
    const market = on.economy.byMarket[on.places[gary]!.market]!;
    expect(Math.max(...market.map((q) => on.economy.production[q * COMMODITY_COUNT + steel]!))).toBe(on.economy.production[gary * COMMODITY_COUNT + steel]!);
  });
});

describe("freight.districts' route store and docks", () => {
  it("keeps twice as many pairs, a long haul as its legs, and gives the road a copy would", () => {
    expect(DISTRICT_PLACE_ROUTES_MAX).toBe(32_768);
    expect(on.placeRoutesMax).toBe(DISTRICT_PLACE_ROUTES_MAX);
    expect(on.longHaulsAsLegs).toBe(true);
    expect(off.placeRoutesMax).toBeUndefined();
    expect(off.longHaulsAsLegs).toBeUndefined();
    const copies = { ...on, placeRoutes: new Map(), longHaulsAsLegs: undefined };
    const read = (r: ReturnType<typeof placeRoute>) => r && { miles: r.miles, hours: r.hours, tollFd: r.tollFd, highwayMi: r.highwayMi, edges: [...r.edges], cum: [...r.cum] };
    for (let k = 0; k < 60; k++) {
      const [a, b] = [(k * 1_237) % on.places.length, (k * 3_571 + 4_800) % on.places.length];
      expect(read(placeRoute(on, a, b)), `${a} to ${b}`).toEqual(read(placeRoute(copies, a, b)));
    }
    // Two read turn by turn each give their own road.
    const [x, y] = [placeRoute(on, index("TX-HoustonNW"), index("IL-Joliet"))!, placeRoute(on, index("CA-SanPedro"), index("TN-Memphis"))!];
    const was = [...x.edges];
    expect(y.edges.length).toBeGreaterThan(0);
    expect([...x.edges]).toEqual(was);
    expect(x.cum.length).toBe(x.edges.length + 1);
  });

  it("drops the oldest pair past its size, like the towns' store", () => {
    const n = { ...on, placeRoutes: new Map(), placeRoutesMax: 3 };
    for (let b = 1; b <= 8; b++) placeRoute(n, 0, b * 500);
    expect(n.placeRoutes.size).toBe(3);
    expect(n.placeRoutes.has(500)).toBe(false);
  });

  it("keeps docks open round the clock at the biggest places up to the docks' own share, and up to its own where the lever is set", () => {
    expect(ON.freight.districts).toEqual({ enabled: true });
    const van = COMMODITIES.findIndex((c) => c.equipment === "van" && !ON.docks.appointmentCommodities.includes(c.id));
    const openAt = (cfg: EconomyConfig, net: typeof on) => net.places.map((_, p) => dockHoursAt({ cfg, net } as unknown as World, { commodity: van, equipment: "van", originPlace: p, destPlace: p } as unknown as Load, "pickup") === null);
    const count = (xs: boolean[]) => xs.filter(Boolean).length;
    const flags = openAt(ON, on);
    expect(count(flags)).toBe(790);
    expect(openAt(applyLevers(ON, { "freight.districts": { enabled: true, aroundTheClockShare: ON.docks.fcfsAroundTheClockShare } }), on)).toEqual(flags);
    // The lever set: its own share, the smaller one's places all among the bigger one's.
    const own = openAt(applyLevers(ON, { "freight.districts": { enabled: true, aroundTheClockShare: 0.43 } }), on);
    expect(count(own)).toBe(569);
    own.forEach((f, p) => { if (f) expect(flags[p], on.places[p]!.id).toBe(true); });
    // Off, a share beside the switch is not read.
    const was = openAt(OFF, off);
    expect(count(was)).toBe(137);
    expect(openAt(applyLevers(OFF, { "freight.districts": { enabled: false, aroundTheClockShare: 0.43 } }), off)).toEqual(was);
    expect(openAt({ ...OFF, freight: { ...OFF.freight, districts: undefined } } as EconomyConfig, off)).toEqual(was);
    for (const xs of [flags, own]) expect(xs[index("TX-HoustonNW")] && xs[index("AZ-Tolleson")]).toBe(true);
  });
});

/** Every number in a value, the ones not finite counted. */
function unfinite(v: unknown, depth = 0): number {
  if (typeof v === "number") return Number.isFinite(v) ? 0 : 1;
  if (v === null || typeof v !== "object" || depth > 6) return 0;
  let n = 0;
  for (const x of Object.values(v)) n += unfinite(x, depth + 1);
  return n;
}
/** Steps a world 30 days, reading every load posted. */
function thirtyDays(w: World) {
  const seen = new Set<number>();
  let centre = 0;
  for (let h = 0; h < 30 * 24; h++) {
    stepHour(w, ruleBotHook);
    for (const l of w.loads.values()) {
      if (seen.has(l.id)) continue;
      seen.add(l.id);
      expect(w.net.places[l.originPlace]!.market, `load ${l.id}`).toBe(l.origin);
      expect(w.net.places[l.destPlace]!.market, `load ${l.id}`).toBe(l.dest);
      if (l.originPlace === PLACE_OF_HUB[l.origin]) centre++;
    }
  }
  expect(unfinite(w.trucks) + unfinite([...w.loads.values()]) + unfinite(w.metrics.days) + unfinite(w.contracts)).toBe(0);
  for (const c of w.companies) expect(Number.isFinite(w.ledger.balance(companyAccount(c.id)))).toBe(true);
  expect(w.companies.reduce((a, c) => a + c.delivered, 0)).toBeGreaterThan(100);
  return { posted: seen.size, centre: centre / seen.size };
}

describe("a world with freight.districts on", () => {
  it("steps 30 days as a test world: loads between places of their markets, every number finite", () => {
    const w = createWorld({ cfg: ON, net: on, feeds: neutralFeeds, seed: 7, test: true });
    const homes = [...ON.freight.openMap!.start];
    populate(w, { freeOwnerOperators: 60, fleets: 0, brokers: 0, homes, standIns: true });
    const r = thirtyDays(w);
    expect(r.posted).toBeGreaterThan(300);
    expect(r.centre).toBeLessThan(0.15);
  });

  it("steps 30 days as a shared world of 100 companies: the same", () => {
    const w = createWorld({ cfg: ON, net: on, feeds: neutralFeeds, seed: 8 });
    populate(w, { freeOwnerOperators: 100, fleets: 0, brokers: 0, homes: [...ON.freight.openMap!.start] });
    expect(w.companies.filter((c) => c.role === "carrier").length).toBe(100);
    const r = thirtyDays(w);
    expect(r.posted).toBeGreaterThan(300);
    expect(r.centre).toBeLessThan(0.15);
  });
});

import { describe, expect, it } from "vitest";
import { populate, ruleBotHook } from "@lanes/agents";
import { applyLevers, economyConfig, LIVE_LEVERS, withLiveLevers, type EconomyConfig } from "@lanes/config";
import {
  buildEconomy,
  buildNetwork,
  COMMODITIES,
  COMMODITY_COUNT,
  destWeights,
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
  placeRoute,
  type Economy,
} from "@lanes/data";
import { companyAccount, createWorld, stepHour, type World } from "@lanes/engine";

/**
 * freight.districts: the second places dataset (data districts.ts) and its economy (data flows.ts buildDistrictEconomy).
 * Off, the network is places.ts's. On, the same towns stand at the same indices with the suburbs, city sections and
 * freight towns after them, and a market's freight is split over its places by the businesses and the people there, its
 * totals as they are off.
 */
const LIVE = withLiveLevers();
const ON = applyLevers(LIVE, { "freight.districts.enabled": true });
const off = buildNetwork(hubs, LIVE);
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
  it("is the default, is not a live lever, and a config without the key reads as off", () => {
    expect(economyConfig.freight.districts?.enabled).toBe(false);
    expect(Object.keys(LIVE_LEVERS).filter((k) => k.startsWith("freight.districts"))).toEqual([]);
    const { districts: _, ...freight } = LIVE.freight;
    const without = { ...LIVE, freight } as EconomyConfig;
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
      const { pop: _b, ...is } = on.places[i]!;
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
      const k = `${p.name}|${p.state}|${p.market}`;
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
    const total = (id: string, side: "production" | "consumption") => {
      const p = index(id);
      const m = on.places[p]!.market;
      const of = (q: number) => on.economy[side].subarray(q * COMMODITY_COUNT, (q + 1) * COMMODITY_COUNT).reduce((a, x) => a + x, 0);
      return of(p) / on.economy.byMarket[m]!.reduce((a, q) => a + of(q), 0);
    };
    for (const id of ["IL-ElkGroveVill", "IL-Romeoville", "TX-Coppell", "CA-Carson"]) expect(total(id, "production"), id).toBeGreaterThan(0.01);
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

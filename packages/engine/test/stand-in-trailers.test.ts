import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, economyConfig, type EconomyConfig, type Equipment } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook, standInTrailer } from "@lanes/agents";
import { companyAccount, createWorld, dayOf, hubDemandPerRound, hubOpen, stepHour, type World } from "@lanes/engine";

/**
 * population.humansOnly.standInTrailers: "van", every stand-in's truck pulls a dry van; "mix", each new stand-in takes the
 * trailer whose share of the trucks in service is furthest under its share of the open cities' freight, on the NPC lease
 * with the lessor's trailer of that kind, and its first owned truck keeps it.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const GAME: EconomyConfig = { ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false }, token: { ...LIVE.token, enabled: true } };
const VAN = applyLevers(GAME, {
  "population.humansOnly.enabled": true,
  "population.humansOnly.standIns": 20,
  "population.humansOnly.standInsPerMonth": 5,
  "population.humansOnly.standInsCap": 400,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  "freight.openMap.enabled": true,
});
const MIX = applyLevers(VAN, { "population.humansOnly.standInTrailers": "mix" });
const net = buildNetwork(hubs, VAN);
const TRAILERS: Equipment[] = ["van", "reefer", "flatbed"];

function open(cfg: EconomyConfig, seed = 41): World {
  const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed }) }, seed });
  const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
  populate(w, { freeOwnerOperators: 20, fleets: 0, brokers: 0, homes, standIns: true });
  return w;
}
/** Each trailer's share of the open cities' freight today (hubDemandPerRound over the open hubs). */
function freightShare(w: World): Record<Equipment, number> {
  const day = dayOf(w.t, w.cfg);
  const f: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
  w.net.hubs.forEach((_, i) => {
    if (hubOpen(w, i)) for (const e of TRAILERS) f[e] += hubDemandPerRound(w, i, e, day);
  });
  const all = f.van + f.reefer + f.flatbed;
  return { van: f.van / all, reefer: f.reefer / all, flatbed: f.flatbed / all };
}
const inService = (w: World) => w.trucks.filter((t) => t.companyId !== 0 && t.status !== "retired" && t.status !== "parked" && t.status !== "listed");
function fleetCount(w: World): Record<Equipment, number> {
  const n: Record<Equipment, number> = { van: 0, reefer: 0, flatbed: 0 };
  for (const t of inService(w)) n[t.trailer]++;
  return n;
}
/** Every company of the game holds at least a million FD at each day's start. */
function rich(w: World): void {
  for (const c of w.companies) if (!c.human && w.ledger.balance(companyAccount(c.id)) < 1_000_000) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 2_000_000, "test");
}
function run(w: World, days: number, money = false): void {
  if (money) rich(w);
  while (dayOf(w.t, w.cfg) < days) {
    const d = dayOf(w.t, w.cfg);
    stepHour(w, ruleBotHook);
    if (money && dayOf(w.t, w.cfg) !== d) rich(w);
  }
}

describe("the setting", () => {
  it("is van in the base config and mix in the live levers since 2026-12-23", () => {
    expect(economyConfig.population.humansOnly.standInTrailers).toBe("van");
    expect(withLiveLevers().population.humansOnly.standInTrailers).toBe("mix");
    expect(LIVE.population.humansOnly.standInTrailers).toBe("van");
  });

  it("van: every stand-in's truck pulls a dry van, and the picker says van whatever the fleet", () => {
    const w = open(VAN);
    expect(inService(w).length).toBe(20);
    expect(inService(w).every((t) => t.trailer === "van" && t.lease === "npc")).toBe(true);
    expect(standInTrailer(w)).toBe("van");
  });
});

describe("mix", () => {
  it("the opening's stand-ins split between the trailers as the freight does, each on the NPC lease", () => {
    const w = open(MIX);
    const trucks = inService(w);
    expect(trucks.length).toBe(20);
    expect(trucks.every((t) => t.lease === "npc")).toBe(true);
    const n = fleetCount(w);
    const share = freightShare(w);
    // Each pick takes the trailer furthest under, so no trailer's count is a truck off its share of the freight.
    for (const e of TRAILERS) expect(Math.abs(n[e] - 20 * share[e]), e).toBeLessThan(1 + 1e-9);
    expect(n.reefer).toBeGreaterThan(0);
    expect(n.flatbed).toBeGreaterThan(0);
  });

  it("the first takes the trailer with the most freight; each next the one furthest under", () => {
    const w = createWorld({ cfg: MIX, net, feeds: neutralFeeds, seed: 5 });
    const share = freightShare(w);
    const most = TRAILERS.reduce((a, b) => (share[b] > share[a] ? b : a));
    expect(standInTrailer(w)).toBe(most);
  });

  it("draws nothing: the world's streams stand where the van world's do", () => {
    const a = open(VAN);
    const b = open(MIX);
    expect(JSON.stringify(b.rng)).toBe(JSON.stringify(a.rng));
    expect(b.companies.map((c) => c.name)).toEqual(a.companies.map((c) => c.name));
  });

  it("the month's stand-ins keep the fleet on the freight's split", () => {
    const w = open(MIX);
    run(w, w.cfg.time.daysPerMonth + 1);
    expect(w.standIns!.arrived).toBe(5);
    const n = fleetCount(w);
    const all = n.van + n.reefer + n.flatbed;
    const share = freightShare(w);
    for (const e of TRAILERS) expect(Math.abs(n[e] / all - share[e]), e).toBeLessThan(0.1);
  }, 120_000);

  it("a reefer or flatbed stand-in hauls loads of its trailer, and its first owned truck keeps the trailer", () => {
    const w = open(MIX);
    const first = new Map(w.companies.map((c) => [c.id, w.trucksByCompany.get(c.id)![0]!.trailer]));
    run(w, 40, true);
    let owned = 0;
    for (const c of w.companies) {
      if (!first.has(c.id)) continue; // the month's stand-ins, past the opening
      const trucks = w.trucksByCompany.get(c.id)!.filter((t) => t.status !== "retired");
      expect(trucks.length, c.name).toBe(1);
      expect(trucks[0]!.trailer, c.name).toBe(first.get(c.id));
      if (first.get(c.id) !== "van" && trucks[0]!.lease === "owned") owned++;
    }
    expect(owned).toBeGreaterThan(0);
    for (const e of ["reefer", "flatbed"] as const) {
      const ids = w.companies.filter((c) => first.get(c.id) === e).map((c) => c.id);
      expect(ids.length, e).toBeGreaterThan(0);
      expect(w.companies.filter((c) => ids.includes(c.id)).reduce((s, c) => s + c.delivered, 0), e).toBeGreaterThan(0);
    }
  }, 120_000);
});

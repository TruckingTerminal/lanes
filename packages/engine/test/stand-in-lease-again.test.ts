import { describe, expect, it } from "vitest";
import { applyLevers, withLiveLevers, economyConfig, type EconomyConfig, type Equipment } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, syntheticCassCycle } from "@lanes/data";
import { populate, ruleBotHook } from "@lanes/agents";
import {
  companyAccount,
  createWorld,
  dayOf,
  decodeWorld,
  detachTruck,
  encodeWorld,
  formCompany,
  hubOpen,
  leaseAgain,
  leaseValueFd,
  processLiquidations,
  startLiquidation,
  stepHour,
  type Company,
  type World,
} from "../src/index.js";

/**
 * A free-path company keeps its NPC lease's trailer (Company.leaseTrailer, set at formCompany when not a dry van), and a
 * restart after a wind-up leases that trailer again (solvency.ts restart). population.humansOnly.standInLeasesAgain: a
 * stand-in with no truck and none on order takes the free path's lease again on that trailer (capacity.ts leaseAgain),
 * else winds down and leaves the market.
 */
const LIVE = gameRunWorld(); // a world of the game's companies, as the live levers ran before 2026-12-23 (game-run-world.ts)
const GAME: EconomyConfig = { ...LIVE, seasonClose: { ...LIVE.seasonClose, enabled: false }, token: { ...LIVE.token, enabled: true } };
const MIX = applyLevers(GAME, {
  "population.humansOnly.enabled": true,
  "population.humansOnly.standIns": 20,
  "population.humansOnly.standInsPerMonth": 0,
  "population.humansOnly.standInsCap": 20,
  "population.dial.enabled": false,
  "freight.workingTrucks.enabled": true,
  "freight.followTrucks.enabled": true,
  "freight.openMap.enabled": true,
  "population.humansOnly.standInTrailers": "mix",
});
const AGAIN = applyLevers(MIX, { "population.humansOnly.standInLeasesAgain": true });
const net = buildNetwork(hubs, LIVE);
const DAY = LIVE.time.gameMinutesPerDay;

const fleetOf = (w: World, c: Company) => w.trucksByCompany.get(c.id)!;
const npcOf = (w: World, c: Company) => fleetOf(w, c).find((t) => t.lease === "npc");

/** A free-path carrier formed on a lease of `trailer` (the opening's and the month's stand-ins on "mix" pass it). */
function freePath(w: World, trailer?: Equipment): Company {
  return formCompany(w, { name: "Co", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, ...(trailer ? { trailer } : {}) });
}

/** Its trucks taken as a seized loan's truck is: off its books and retired. */
function takeTrucks(w: World, c: Company): void {
  for (const t of [...fleetOf(w, c)]) {
    detachTruck(w, t);
    t.status = "retired";
  }
}

function standInsWorld(cfg: EconomyConfig, seed = 41): World {
  const w = createWorld({ cfg, net, feeds: { ...neutralFeeds, cycle: syntheticCassCycle({ seed }) }, seed, test: true });
  const homes = w.net.starterIdx.filter((i) => hubOpen(w, i)).map((i) => w.net.hubs[i]!.id);
  populate(w, { freeOwnerOperators: 20, fleets: 0, brokers: 0, homes, standIns: true });
  return w;
}
const toNextDay = (w: World) => {
  const d = dayOf(w.t, w.cfg);
  while (dayOf(w.t, w.cfg) === d) stepHour(w, ruleBotHook);
};

describe("the free path's lease trailer and the restart", () => {
  it("formCompany keeps a reefer or flatbed lease's trailer on the company; a dry van's, or none given, leaves it absent", () => {
    const w = createWorld({ cfg: GAME, net, feeds: neutralFeeds, seed: 3 });
    for (const trailer of ["reefer", "flatbed"] as const) {
      const c = freePath(w, trailer);
      expect(c.leaseTrailer).toBe(trailer);
      expect(npcOf(w, c)?.trailer).toBe(trailer);
    }
    for (const trailer of ["van", undefined] as const) {
      const c = freePath(w, trailer);
      expect(c.leaseTrailer).toBeUndefined();
      expect("leaseTrailer" in c).toBe(false);
      expect(npcOf(w, c)?.trailer).toBe("van");
    }
  });

  it("wound up with no truck left, a company restarts on an NPC lease of its lease trailer; a van company's on a van", () => {
    for (const trailer of ["reefer", "flatbed", "van"] as const) {
      const w = createWorld({ cfg: GAME, net, feeds: neutralFeeds, seed: 3 });
      const c = freePath(w, trailer);
      takeTrucks(w, c);
      startLiquidation(w, c);
      w.t += (w.cfg.insolvency.restartAfterDays + 1) * DAY;
      processLiquidations(w);
      expect(c.liquidatingSince).toBeNull();
      expect(fleetOf(w, c)).toHaveLength(1);
      expect(npcOf(w, c)?.trailer).toBe(trailer);
    }
  });

  it("an all-van test world's stand-ins keep no lease trailer", () => {
    const w = standInsWorld(applyLevers(MIX, { "population.humansOnly.standInTrailers": "van" }));
    expect(w.companies.filter((c) => c.standIn === true)).toHaveLength(20);
    expect(w.companies.every((c) => c.leaseTrailer === undefined)).toBe(true);
  });
});

describe("population.humansOnly.standInLeasesAgain: the setting and leaseAgain", () => {
  it("is off in the base config and on in the live levers since 2026-12-23; it can be set by its config path", () => {
    expect(economyConfig.population.humansOnly.standInLeasesAgain).toBe(false);
    expect(withLiveLevers().population.humansOnly.standInLeasesAgain ?? false).toBe(true);
    expect(LIVE.population.humansOnly.standInLeasesAgain ?? false).toBe(false);
    expect(AGAIN.population.humansOnly.standInLeasesAgain).toBe(true);
  });

  it("leaseAgain gives a truckless carrier an NPC Workhorse of its lease trailer, the deposit held back from pay as a newcomer's", () => {
    for (const trailer of ["reefer", "van"] as const) {
      const w = createWorld({ cfg: GAME, net, feeds: neutralFeeds, seed: 3 });
      const c = freePath(w, trailer);
      const due = npcOf(w, c)!.depositDueFd;
      takeTrucks(w, c);
      const cash = w.ledger.balance(companyAccount(c.id));
      expect(leaseAgain(w, c)).toBeNull();
      const t = npcOf(w, c)!;
      expect(fleetOf(w, c)).toHaveLength(1);
      expect(t).toMatchObject({ lease: "npc", tier: "workhorse", trailer, depositFd: 0, status: "idle" });
      const k = w.cfg.freeEntry.leases.byValue;
      expect(t.depositDueFd).toBeCloseTo(k.enabled ? k.depositShare * leaseValueFd(w.cfg, t) : 0, 9);
      expect(t.depositDueFd).toBeCloseTo(due, 9);
      expect(w.staff[t.driverId - 1]?.owner).toBe(true); // the owner is back at the wheel
      expect(w.ledger.balance(companyAccount(c.id))).toBeCloseTo(cash, 9); // nothing up front
    }
  });

  it("leaseAgain refuses a company with a truck, one in liquidation and one whose authority is revoked", () => {
    const w = createWorld({ cfg: GAME, net, feeds: neutralFeeds, seed: 3 });
    const has = freePath(w, "reefer");
    expect(leaseAgain(w, has)).not.toBeNull();
    expect(fleetOf(w, has)).toHaveLength(1);
    const liq = freePath(w, "reefer");
    takeTrucks(w, liq);
    startLiquidation(w, liq);
    expect(leaseAgain(w, liq)).not.toBeNull();
    const barred = freePath(w, "reefer");
    takeTrucks(w, barred);
    barred.authority.status = "revoked";
    expect(leaseAgain(w, barred)).not.toBeNull();
    expect(fleetOf(w, liq)).toHaveLength(0);
    expect(fleetOf(w, barred)).toHaveLength(0);
  });
});

describe("population.humansOnly.standInLeasesAgain: a stand-in left with no truck", () => {
  /** The stand-ins of each trailer, one each, their trucks taken. */
  function strip(w: World): Company[] {
    const picked: Company[] = [];
    for (const e of ["van", "reefer", "flatbed"] as const) {
      const c = w.companies.find((x) => x.standIn === true && npcOf(w, x)?.trailer === e);
      if (c) picked.push(c);
    }
    expect(picked.length).toBeGreaterThanOrEqual(2);
    for (const c of picked) takeTrucks(w, c);
    return picked;
  }

  it("on: by the next day each takes the free path's lease again, on its own trailer", () => {
    const w = standInsWorld(AGAIN);
    const picked = strip(w);
    const trailers = picked.map((c) => c.leaseTrailer ?? "van");
    toNextDay(w);
    picked.forEach((c, i) => {
      expect(fleetOf(w, c).filter((t) => t.status !== "retired")).toHaveLength(1);
      expect(npcOf(w, c)?.trailer).toBe(trailers[i]);
      expect(c.windingDownDay).toBeUndefined();
    });
  });

  it("off: each stays with no truck", () => {
    const w = standInsWorld(MIX);
    const picked = strip(w);
    for (let d = 0; d < 3; d++) toNextDay(w);
    for (const c of picked) {
      expect(fleetOf(w, c)).toHaveLength(0);
      expect(c.retiredDay).toBeUndefined();
    }
  });

  it("on, where the engine refuses the lease (no room under the truck cap): it winds down and leaves the market", () => {
    const w = standInsWorld(AGAIN);
    const picked = strip(w);
    w.cfg = applyLevers(w.cfg, { "company.maxTrucks": 0 });
    expect(leaseAgain(w, picked[0]!)).not.toBeNull();
    toNextDay(w);
    for (const c of picked) {
      expect(fleetOf(w, c)).toHaveLength(0);
      expect(c.windingDownDay).toBeDefined();
    }
    toNextDay(w);
    for (const c of picked) expect(c.retiredDay).toBeDefined();
  });

  it("a rule bot's owner-operator that is no stand-in is left as before", () => {
    const w = createWorld({ cfg: applyLevers(GAME, { "population.humansOnly.standInLeasesAgain": true, "population.dial.enabled": false }), net, feeds: neutralFeeds, seed: 41 });
    populate(w, { freeOwnerOperators: 6, fleets: 0, brokers: 0 });
    const c = w.companies.find((x) => x.role === "carrier" && x.standIn !== true && npcOf(w, x) !== undefined)!;
    expect(c).toBeDefined();
    takeTrucks(w, c);
    toNextDay(w);
    expect(fleetOf(w, c)).toHaveLength(0);
    expect(c.windingDownDay).toBeUndefined();
  });

  it("a copy of the world taken after the lease steps on as the original", () => {
    const w = standInsWorld(AGAIN);
    strip(w);
    toNextDay(w);
    const { w: r } = decodeWorld(encodeWorld(w), { cfg: w.cfg, net: w.net, feeds: w.feeds });
    for (const c of w.companies) expect(r.companies[c.id - 1]!.leaseTrailer).toBe(c.leaseTrailer);
    for (let h = 0; h < 24; h++) {
      stepHour(w);
      stepHour(r);
    }
    expect(encodeWorld(r)).toBe(encodeWorld(w));
  });
});

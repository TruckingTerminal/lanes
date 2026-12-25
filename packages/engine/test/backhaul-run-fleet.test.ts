import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { addTruck, applyAction, companyAccount, createWorld, detachTruck, formCompany, type Company, type Truck, type World } from "../src/index.js";
import { attachTruck } from "../src/world.js";

/**
 * dispatcher.backhaulRunEndsOnFleetChange: a truck's run of the backhaul rule's loads (Truck.backhaulRun) ends as the
 * truck changes fleet (world.ts attachTruck; playerLeases.ts moveFleet, as a player lease is taken and as it ends). Off,
 * the run goes with the truck.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const RUN = () => ({ hubs: [hubIdx("DAL"), hubIdx("HOU")], waitDays: 1.5 });

const cfgWith = (on: boolean): EconomyConfig => applyLevers(LIVE, { "dispatcher.backhaulRunEndsOnFleetChange": on, "breakdowns.per1000MiNew": 0 });

function carrier(w: World, name: string): Company {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  c.orders = [];
  c.firstHandBidDay = 0;
  c.authority.since -= 400;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  return c;
}

/** Two person's carriers at Dallas, the first with an owned van in a run of the rule's loads. */
function scene(on: boolean): { w: World; a: Company; b: Company; truck: Truck } {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 4 });
  w.loads.clear();
  const a = carrier(w, "Lessor");
  const b = carrier(w, "Lessee");
  const truck = addTruck(w, a, "owned", "workhorse", "van");
  truck.backhaulRun = RUN();
  return { w, a, b, truck };
}

describe("dispatcher.backhaulRunEndsOnFleetChange", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.backhaulRunEndsOnFleetChange ?? false).toBe(false);
    expect(withLiveLevers().dispatcher.backhaulRunEndsOnFleetChange).toBe(true);
    expect(LIVE.dispatcher.backhaulRunEndsOnFleetChange).toBe(false);
    expect(cfgWith(true).dispatcher.backhaulRunEndsOnFleetChange).toBe(true);
  });

  it("a player lease taken, then ended: on, the run ends at each change of fleet; off, it goes with the truck", () => {
    for (const on of [false, true]) {
      const { w, a, b, truck } = scene(on);
      expect(applyAction(w, a.id, { type: "offer_lease", truckId: truck.id, weeklyFd: 500, minWeeks: 1 })).toEqual({ ok: true });
      const offerId = w.leaseOffers.length;
      expect(applyAction(w, b.id, { type: "take_lease", offerId })).toEqual({ ok: true });
      expect(truck.companyId).toBe(b.id);
      expect(truck.backhaulRun).toEqual(on ? undefined : RUN());
      truck.backhaulRun = RUN();
      w.t += 8 * w.cfg.time.gameMinutesPerDay; // past the lease's least term
      expect(applyAction(w, b.id, { type: "return_lease", truckId: truck.id })).toMatchObject({ ok: true });
      expect(truck.companyId).toBe(a.id);
      expect(truck.backhaulRun).toEqual(on ? undefined : RUN());
    }
  });

  it("a truck handed to a new owner (attachTruck): on, the run ends; off, it goes with the truck", () => {
    for (const on of [false, true]) {
      const { w, a, b, truck } = scene(on);
      detachTruck(w, truck);
      attachTruck(w, truck, b.id);
      expect(a.id).not.toBe(b.id);
      expect(truck.companyId).toBe(b.id);
      expect(truck.backhaulRun).toEqual(on ? undefined : RUN());
    }
  });
});

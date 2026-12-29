import "./seed.js";
import { economyConfig, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { addTruck, applyAction, companyAccount, createWorld, formCompany, type Company, type World } from "@lanes/engine";
import { describe, expect, it } from "vitest";
import { capRefusal } from "../src/ruleslines.js";

function company(w: World, name: string): Company {
  const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 100_000, "test");
  return c;
}

describe("the engine's refusal at the truck limit", () => {
  it("a lease taken at the limit is refused, and the page names the limit that binds", () => {
    const cfg: EconomyConfig = { ...economyConfig, assets: { ...economyConfig.assets, enabled: true }, company: { ...economyConfig.company, maxTrucks: 1 } };
    const w = createWorld({ cfg, net: buildNetwork(hubs, cfg), feeds: neutralFeeds, seed: 7 });
    const lessor = company(w, "Lessor");
    const lessee = company(w, "Lessee");
    const truck = addTruck(w, lessor, "owned", "workhorse", "van");
    addTruck(w, lessee, "owned", "workhorse", "van");
    expect(applyAction(w, lessor.id, { type: "offer_lease", truckId: truck.id, weeklyFd: 500, minWeeks: 4 })).toEqual({ ok: true });
    const r = applyAction(w, lessee.id, { type: "take_lease", offerId: w.leaseOffers[0]!.id });
    expect(r.ok).toBe(false);
    expect(capRefusal(w, lessee, r.ok ? "" : r.reason)).toMatch(/^No room for another truck: /);
  });
});

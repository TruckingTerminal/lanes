import "./seed.js";
import { describe, expect, it } from "vitest";
import type { EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import { brokerKey, createWorld, dayOf, formCompany, type World } from "@lanes/engine";
import { GAME_CONFIG } from "../src/game.js";
import { PENDING } from "../src/copy-pending.js";
import { coverLine } from "../src/ui/panels/Brokerage.js";

/** Ruleset 0.26.0 (windows.coverEveryBroker): the brokerage's book says which hubs send it no shipper tenders, and why. */
const net = buildNetwork(hubs, GAME_CONFIG);
function brokerage(cfg: EconomyConfig) {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed: 5 });
  const carrier = formCompany(w, { name: "Owner Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  const b = formCompany(w, { name: "Owner Brokerage", role: "broker", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  b.partnerId = carrier.id;
  carrier.partnerId = b.id;
  return { w, b };
}
const shut = (w: World, hub: number, taken: number, lost: number) => ((w.winTally ??= {})[brokerKey(hub)] = [{ day: dayOf(w.t, w.cfg), taken, lost }]);

describe("the brokerage's cover line", () => {
  it("names the closed hubs and the rule's own figures, from the world", () => {
    expect(GAME_CONFIG.windows.coverEveryBroker).toBe(true);
    const { w, b } = brokerage(GAME_CONFIG);
    expect(coverLine(w, b)).toBeNull(); // every hub sends tenders: no line
    shut(w, 2, 8, 1); // under the share: still open
    expect(coverLine(w, b)).toBeNull();
    shut(w, 4, 8, 2);
    const k = w.cfg.windows;
    const share = `${Math.round(k.brokerMaxLostShare * 100)}%`;
    expect(coverLine(w, b)).toBe(PENDING.coverClosed([w.net.hubs[4]!.name], 0, share, k.coverDays));
    expect(coverLine(w, b)).toContain(`${share} or more`);
    expect(coverLine(w, b)).toContain(`last ${k.coverDays} days`);
    for (const h of [5, 6, 7, 8]) shut(w, h, 10, 5);
    expect(coverLine(w, b)).toBe(PENDING.coverClosed([4, 5, 6].map((h) => w.net.hubs[h]!.name), 2, share, k.coverDays));
    expect(coverLine(w, b)).toContain(" and 2 more hubs for now");
  });

  it("is absent with the rule off for a person's brokerage", () => {
    const off: EconomyConfig = { ...GAME_CONFIG, windows: { ...GAME_CONFIG.windows, coverEveryBroker: false } };
    const { w, b } = brokerage(off);
    shut(w, 4, 8, 2);
    expect(coverLine(w, b)).toBeNull();
  });
});

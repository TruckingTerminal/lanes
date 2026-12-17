/** What the engine-N test files share. */
import { economyConfig as cfg, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { populate } from "@lanes/agents";
import { companyAccount, createWorld, formCompany, type Load, type TruckSpec, type World } from "@lanes/engine";

export const net = buildNetwork(hubs, cfg);

/** Same economy with breakdowns switched off, for tests that time trips exactly. */
export const calm: EconomyConfig = { ...cfg, breakdowns: { ...cfg.breakdowns, per1000MiNew: 0 } };

export const NEW_WORKHORSE: TruckSpec = { tier: "workhorse", trailer: "van", lease: "owned", odometer: 0, milesSinceRebuild: 0 };

/** Grants a company FD for a test, as a faucet so the ledger stays balanced. */
export function fund(w: World, companyId: number, fd: number): void {
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(companyId), fd, "test");
}

export function carrier(w: World, name = "Test Carrier", freePath = false) {
  return formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath });
}

export function testLoad(w: World, lane: { id: number; origin: number; dest: number; miles: number }): Load {
  return {
    id: w.nextLoadId++, laneId: lane.id, origin: lane.origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 10, spotShipperRate: 10, refRate: 10, ceiling: 10, bookNow: 10,
    postedRound: -1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[lane.origin]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
}

export function smallWorld(seed: number, keepLedgerEntries = false) {
  const w = createWorld({ cfg, net, feeds: neutralFeeds, seed, keepLedgerEntries });
  populate(w, { freeOwnerOperators: 120, fleets: 20, brokers: 8 });
  return w;
}

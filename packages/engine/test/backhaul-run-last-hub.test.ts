import { describe, expect, it } from "vitest";
import { applyLevers, economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { addTruck, backhaulFloorOf, companyAccount, createWorld, formCompany, fuelPrice, setRuleTap, type Load, type RuleTouch, type World } from "../src/index.js";
import { placeLegMiles } from "../src/world.js";

/**
 * dispatcher.backhaulRunLastHub: with the backhaul rule on, a run of the rule's loads (Truck.backhaulRun) lets a load start
 * in a market of the run only where the truck stands at the run's end (the last load's destination); off, in any market of
 * the run the truck stands in.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");
const HOU = hubIdx("HOU");
const SAT = hubIdx("SAT");
const RUN = [DAL, HOU, SAT];

const cfgWith = (on: boolean): EconomyConfig =>
  applyLevers(LIVE, { "dispatcher.backhaul.enabled": true, "dispatcher.backhaulRunLastHub": on, "breakdowns.per1000MiNew": 0, "labor.dispatcher.noise": [0, 0] });

/** An AI carrier's owned van at `at`, on a run DAL, HOU, SAT; every market slow for vans but `quick`. */
function scene(on: boolean, at: number, quick: number) {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  const c = formCompany(w, { name: "Carrier", role: "carrier", homeHubId: "OKC", strategy: "test", orders: [], freePath: false });
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  truck.place = truck.targetPlace = PLACE_OF_HUB[at]!;
  truck.hub = truck.targetHub = at;
  for (let i = 0; i < net.hubs.length; i++) w.reloadIndex[i * 3] = 0.3;
  w.reloadMean[0] = 1;
  w.reloadIndex[quick * 3] = 2;
  truck.backhaulRun = { hubs: [...RUN], waitDays: 99 };
  return { w, c, truck };
}

function load(w: World, origin: number, dest: number): Load {
  const lane = net.lanes.find((l) => l.origin === origin && l.dest === dest);
  const miles = Math.round(placeLegMiles(w, PLACE_OF_HUB[origin]!, PLACE_OF_HUB[dest]!));
  const l: Load = {
    id: w.nextLoadId++, laneId: lane?.id ?? 0, origin, dest, miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 3, refRate: 2.5, ceiling: 3, bookNow: 2.5,
    postedRound: w.round + 1, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[origin]!, destPlace: PLACE_OF_HUB[dest]!, appointmentT: 1e12, slotT: 0, routeHours: miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return l;
}

/** A destination off the run with a lane from `origin`. */
const offRun = (origin: number) => net.lanes.find((l) => l.origin === origin && !RUN.includes(l.dest))!.dest;

describe("dispatcher.backhaulRunLastHub", () => {
  it("is off in the base config, on in the live levers and off in a world of the game's companies; it can be set by its config path", () => {
    expect(economyConfig.dispatcher.backhaulRunLastHub ?? false).toBe(false);
    expect(withLiveLevers().dispatcher.backhaulRunLastHub).toBe(true);
    expect(LIVE.dispatcher.backhaulRunLastHub).toBe(false);
    expect(cfgWith(true).dispatcher.backhaulRunLastHub).toBe(true);
  });

  it("a truck back in a market of the run that is not its end: off, the rule reads a load from there; on, it does not", () => {
    for (const on of [false, true]) {
      const dest = offRun(HOU);
      const { w, c, truck } = scene(on, HOU, dest);
      const l = load(w, HOU, dest);
      const told: RuleTouch[] = [];
      setRuleTap(w, (r) => told.push(r));
      const bh = backhaulFloorOf(w, c, truck, l, 0, 0, fuelPrice(w));
      expect(bh !== null).toBe(!on);
      // The world's tap (setRuleTap) is told the pickup the rule refused.
      expect(told).toEqual(on ? [{ rule: "runLastHub", t: w.t, companyId: c.id, truckId: truck.id, loadId: l.id }] : []);
    }
  });

  it("at the run's end, a load from where it stands is read, on or off", () => {
    for (const on of [false, true]) {
      const dest = offRun(SAT);
      const { w, c, truck } = scene(on, SAT, dest);
      expect(truck.backhaulRun!.hubs.at(-1)).toBe(SAT);
      const l = load(w, SAT, dest);
      expect(backhaulFloorOf(w, c, truck, l, 0, 0, fuelPrice(w))).not.toBeNull();
    }
  });

  it("a pickup in a market off the run is read, and one to a market of the run is not, on or off", () => {
    for (const on of [false, true]) {
      const from = net.lanes.find((l) => l.origin !== HOU && !RUN.includes(l.origin) && !RUN.includes(l.dest))!;
      const { w, c, truck } = scene(on, HOU, from.dest);
      expect(backhaulFloorOf(w, c, truck, load(w, from.origin, from.dest), 100, 0, fuelPrice(w))).not.toBeNull();
      const back = scene(on, SAT, DAL);
      expect(backhaulFloorOf(back.w, back.c, back.truck, load(back.w, SAT, DAL), 0, 0, fuelPrice(back.w))).toBeNull();
    }
  });
});

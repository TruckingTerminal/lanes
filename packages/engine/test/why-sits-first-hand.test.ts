import { describe, expect, it } from "vitest";
import { applyLevers } from "@lanes/config";
import { gameRunWorld } from "./game-run-world.js";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { addTruck, applyAction, createWorld, dispatcherWouldBid, formCompany, ordersWaitForHand, whySits, type Company, type Load, type StandingOrder, type Truck, type World } from "../src/index.js";

/**
 * truckSits.ts whySits names the hold on a company whose orders wait for its owner's first load by hand
 * (freeEntry.firstBidByHand, standingOrders.ts ordersWaitForHand): WhySits.hold "firstByHand", as the bid loop's answer
 * gives "firstByHand" for its skip; the figures are read as before. No hold once the owner has booked by hand, nor for a
 * fleet of two.
 */
const LIVE = gameRunWorld();
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const DAL = hubIdx("DAL");

const ORDERS = (): StandingOrder[] => [
  { kind: "bid", maxDeadheadMi: 150, price: { mode: "breakEvenPlus", pct: 0 } },
  { kind: "floor", breakEvenPlusPct: 0 },
];

/** A person's free-path carrier at Dallas, its owner's first load by hand still to come, and a paying load beside it. */
function scene(): { w: World; c: Company; truck: Truck; l: Load } {
  const w = createWorld({ cfg: applyLevers(LIVE, { "breakdowns.per1000MiNew": 0 }), net, feeds: neutralFeeds, seed: 9 });
  w.loads.clear();
  const c = formCompany(w, { name: "Carrier", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human: true });
  c.orders = ORDERS();
  const truck = w.trucksByCompany.get(c.id)![0]!;
  const lane = net.lanes.filter((x) => x.origin === DAL && x.miles > 150 && x.miles < 600).sort((a, b) => a.miles - b.miles)[0]!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: DAL, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 9, spotShipperRate: 9, refRate: 6, ceiling: 9, bookNow: 8,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return { w, c, truck, l };
}

describe("whySits: the owner's first load by hand", () => {
  it("the live levers hold a one-truck company's orders until its owner's first load by hand", () => {
    expect(LIVE.freeEntry.firstBidByHand).toBe(true);
  });

  it("before it: the hold, as the bid loop's answer skips the truck; the paying load still read (no limit of its own)", () => {
    const { w, c, truck, l } = scene();
    expect(ordersWaitForHand(w, c)).toBe(true);
    expect(dispatcherWouldBid(w, c, truck)!.skip).toBe("firstByHand");
    const why = whySits(w, truck);
    expect(why.hold).toBe("firstByHand");
    expect(why.load?.id).toBe(l.id);
    expect(why.limit).toBeNull();
  });

  it("before it, with nothing in reach: the hold beside the limit \"nothing\"", () => {
    const { w, c, truck, l } = scene();
    w.loads.delete(l.id);
    expect(ordersWaitForHand(w, c)).toBe(true);
    const why = whySits(w, truck);
    expect(why.load).toBeNull();
    expect(why.limit).toBe("nothing");
    expect(why.hold).toBe("firstByHand");
  });

  it("after a booking by hand, no hold", () => {
    const { w, c, truck, l } = scene();
    const other = { ...l, id: w.nextLoadId++ };
    w.loads.set(other.id, other);
    expect(applyAction(w, c.id, { type: "book_load", truckId: truck.id, loadId: other.id })).toEqual({ ok: true });
    expect(c.firstHandBidDay).not.toBeNull();
    expect(ordersWaitForHand(w, c)).toBe(false);
    expect(whySits(w, truck).hold).toBeUndefined();
  });

  it("a fleet of two: no hold", () => {
    const { w, c, truck } = scene();
    addTruck(w, c, "owned", "workhorse", "van");
    expect(ordersWaitForHand(w, c)).toBe(false);
    expect("hold" in whySits(w, truck)).toBe(false);
  });
});

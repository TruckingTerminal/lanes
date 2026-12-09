import { describe, expect, it } from "vitest";
import { economyConfig, withLiveLevers, type EconomyConfig } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { addTruck, autoBook, bidsFromStandingOrders, companyAccount, createWorld, formCompany, indexOpenLoads, placeMiles, scanMarkets, type Company, type Load, type StandingOrder, type Truck, type World } from "../src/index.js";
import { hubMiles, seatDriver } from "../src/world.js";

/**
 * board.scanFromTruck (the dispatcher's ruleset, item A): a dispatcher reads every open load of the truck's trailer whose
 * pickup is within its empty-mile limit of the town the truck stands in, whichever market the load files under. Off, the
 * markets near the truck's own market, as before. Every company's dispatcher, the AI's too.
 */
const LIVE = withLiveLevers();
const net = buildNetwork(hubs, LIVE);
const cfgWith = (on: boolean): EconomyConfig => ({
  ...LIVE,
  breakdowns: { ...LIVE.breakdowns, per1000MiNew: 0 },
  unlockLadder: { ...LIVE.unlockLadder, enabled: false, beta: { ...LIVE.unlockLadder.beta, enabled: false } },
  board: { ...LIVE.board, scanFromTruck: on },
});
const MAX_DH = 250;

/** A town far from its own market's hub, and a pickup within MAX_DH of it in a market the old scan never reads. */
function farTown(w: World): { town: number; pickup: number } {
  for (let p = 0; p < net.places.length; p++) {
    const market = net.places[p]!.market;
    if (placeMiles(w, PLACE_OF_HUB[market]!, p) < 150) continue;
    const old = new Set(scanMarkets({ ...w, cfg: cfgWith(false) }, { hub: market, place: p } as Truck, MAX_DH));
    for (let q = 0; q < net.places.length; q++) {
      const m = net.places[q]!.market;
      if (old.has(m) || placeMiles(w, p, q) > MAX_DH || net.lanes.every((l) => l.origin !== m)) continue;
      return { town: p, pickup: q };
    }
  }
  throw new Error("no such town");
}

function setup(on: boolean, orders: StandingOrder[]): { w: World; c: Company; truck: Truck; l: Load } {
  const w = createWorld({ cfg: cfgWith(on), net, feeds: neutralFeeds, seed: 11 });
  w.loads.clear();
  const c = formCompany(w, { name: "Scan Freight", role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false });
  c.orders = orders;
  c.firstHandBidDay = 0;
  w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
  c.authority.since -= 400;
  const truck = addTruck(w, c, "owned", "workhorse", "van");
  seatDriver(w, w.staffByCompany.get(c.id)!.find((s) => s.owner)!, truck);
  const { town, pickup } = farTown(w);
  truck.place = truck.targetPlace = town;
  truck.hub = truck.targetHub = net.places[town]!.market;
  truck.idleSinceT = w.t;
  const origin = net.places[pickup]!.market;
  const lane = net.lanes.find((x) => x.origin === origin)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin, dest: lane.dest, miles: lane.miles, equipment: "van",
    brokerId: null, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 6, spotShipperRate: 6, refRate: 2.5, ceiling: 8, bookNow: 7,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: pickup, destPlace: PLACE_OF_HUB[lane.dest]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
  };
  w.loads.set(l.id, l);
  return { w, c, truck, l };
}

const BID: StandingOrder = { kind: "bid", maxDeadheadMi: MAX_DH, price: { mode: "breakEvenPlus", pct: 0.1 } };
const BOOK: StandingOrder = { kind: "bookNow", breakEvenPlusPct: 0, maxDeadheadMi: MAX_DH };

describe("the dispatcher's scan from where the truck stands (board.scanFromTruck)", () => {
  it("is off in the base config and on in the live levers since 0.27.0", () => {
    expect(economyConfig.board.scanFromTruck).toBe(false);
    expect(LIVE.board.scanFromTruck).toBe(true);
  });

  it("off: the markets near the truck's market, cut at the limit plus the slack, as the old loop read them", () => {
    const w = createWorld({ cfg: cfgWith(false), net, feeds: neutralFeeds, seed: 1 });
    for (const hub of [0, 7, 23, 41]) {
      const t = { hub, place: PLACE_OF_HUB[hub]! } as Truck;
      const old: number[] = [];
      for (const h of net.nearby[hub]!) {
        if (hubMiles(w, hub, h) > MAX_DH + w.cfg.commodities.placeSlackMi) break;
        old.push(h);
      }
      expect(scanMarkets(w, t, MAX_DH)).toEqual(old);
    }
  });

  it("on: no market that holds a place within the limit of the truck's town is left out", () => {
    const w = createWorld({ cfg: cfgWith(true), net, feeds: neutralFeeds, seed: 1 });
    for (let p = 0; p < net.places.length; p += 97) {
      const t = { hub: net.places[p]!.market, place: p } as Truck;
      for (const maxDh of [50, 150, 300, 500]) {
        const read = new Set(scanMarkets(w, t, maxDh));
        for (let q = 0; q < net.places.length; q++) if (placeMiles(w, p, q) <= maxDh) expect(read.has(net.places[q]!.market), `town ${p} to ${q} at ${maxDh}`).toBe(true);
      }
    }
  });

  it("on: the walk is bounded: a short limit reads fewer markets than the network holds", () => {
    const w = createWorld({ cfg: cfgWith(true), net, feeds: neutralFeeds, seed: 1 });
    const t = { hub: 0, place: PLACE_OF_HUB[0]! } as Truck;
    expect(scanMarkets(w, t, 100).length).toBeLessThan(net.hubs.length / 2);
  });

  it("off: a truck in a town far from its hub never bids on a pickup inside its limit filed under a market past the old bound; on, it does", () => {
    const off = setup(false, [BID]);
    expect(placeMiles(off.w, off.truck.place, off.l.originPlace)).toBeLessThanOrEqual(MAX_DH);
    expect(bidsFromStandingOrders(off.w, off.c, indexOpenLoads(off.w))).toEqual([]);
    const on = setup(true, [BID]);
    const bids = bidsFromStandingOrders(on.w, on.c, indexOpenLoads(on.w));
    expect(bids.map((b) => b.loadId)).toEqual([on.l.id]);
    expect(bids[0]!.deadheadMi).toBe(placeMiles(on.w, on.truck.place, on.l.originPlace));
  });

  it("off: book-now never books it either; on, it does (an AI company: the switch reads every company)", () => {
    const off = setup(false, [BOOK]);
    expect(off.c.human).toBe(false);
    autoBook(off.w);
    expect(off.l.status).toBe("open");
    const on = setup(true, [BOOK]);
    autoBook(on.w);
    expect(on.l.carrierId).toBe(on.c.id);
  });
});

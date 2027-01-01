import { applyLevers, withLiveLevers } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds, PLACE_OF_HUB } from "@lanes/data";
import { applyAction, companyAccount, createWorld, formCompany, partnerOf, raiseCeiling, urgencyStep, type Company, type Load, type Truck, type World } from "../src/index.js";

/** On the live levers with the walk off (each test turns on the form it is about), a quiet world with a person's carrier, its brokerage and another person's carrier in it, for the tests of brokerage.tenderWalk. */
export const LIVE = applyLevers(withLiveLevers(), { "unlockLadder.enabled": false, "unlockLadder.beta.enabled": false, "breakdowns.per1000MiNew": 0, "brokerRisk.defaultRate": 0, "brokerage.tenderWalk": { enabled: false, overOwn: 1, minPassOn: 0 } });
const net = buildNetwork(hubs, LIVE);
const hubIdx = (id: string) => net.hubs.findIndex((h) => h.id === id);
const [DAL, HOU] = [hubIdx("DAL"), hubIdx("HOU")];
export const UP = 1 + LIVE.board.rolloverCeilingStep;
export const ROUNDS = LIVE.windows.urgencyRounds;
/** brokerage.tenderWalk on, with these of its numbers. */
export const walk = (o: { overOwn?: number | null; minPassOn?: number } = {}) => ({ "brokerage.tenderWalk": { enabled: true, ...o } });

export interface Pair {
  w: World;
  c: Company;
  b: Company;
  other: Company;
}
export function pair(levers: Record<string, unknown> = {}): Pair {
  const w = createWorld({ cfg: applyLevers(LIVE, levers), net, feeds: neutralFeeds, seed: 6 });
  w.loads.clear();
  const carrier = (name: string): Company => {
    const c = formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: true, human: true });
    c.orders = [];
    c.authority.since -= 400;
    w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), 400_000, "test");
    return c;
  };
  const [c, other] = [carrier("Owner"), carrier("Other")];
  must(applyAction(w, c.id, { type: "form_brokerage", name: "Brokerage", capitalFd: 110_000 }));
  const b = partnerOf(w, c)!;
  must(applyAction(w, b.id, { type: "set_vetting", tier: 0 }));
  return { w, c, b, other };
}
export function must(r: { ok: boolean; reason?: string }): void {
  if (!r.ok) throw new Error(r.reason);
}

/** A van load of `b`'s from Dallas to Houston: the shipper pays 3 a mile, the board shows Book now at 2 under a ceiling of 2.7. */
export function load(w: World, b: Company, over: Partial<Load> = {}): Load {
  const lane = net.lanes.find((x) => x.origin === DAL && x.dest === HOU)!;
  const l: Load = {
    id: w.nextLoadId++, laneId: lane.id, origin: DAL, dest: HOU, miles: lane.miles, equipment: "van",
    brokerId: b.id, shipperId: null, facilityId: null, saleValue: 0, shipperRate: 3, spotShipperRate: 2.6, refRate: 2.2, ceiling: 2.7, bookNow: 2,
    postedRound: w.round, roundsUnfilled: 0, status: "open", carrierId: null, truckId: null, clearedRate: 0, dueT: 0,
    hot: 0, vet: 0, cargoValue: 0, doubleBroker: null,
    commodity: 0, originPlace: PLACE_OF_HUB[DAL]!, destPlace: PLACE_OF_HUB[HOU]!, appointmentT: 1e12, slotT: 0, routeHours: lane.miles / 50, routeTollFd: 0, localUntilRound: 0, contractId: 0, tenderedTo: 0, tenderUntil: 0,
    ...over,
  };
  w.loads.set(l.id, l);
  b.openBrokerLoads++;
  return l;
}
export const step = (w: World, l: Load): boolean => urgencyStep(w, l, raiseCeiling);
export function steps(w: World, l: Load, n: number): void {
  for (let k = 0; k < n; k++) step(w, l);
}
/** What the shipper pays a mile, the ceiling and Book now. */
export const price = (l: Load): [number, number, number] => [l.shipperRate, l.ceiling, l.bookNow];
export const vanOf = (w: World, c: Company): Truck => (w.trucksByCompany.get(c.id) ?? [])[0]!;

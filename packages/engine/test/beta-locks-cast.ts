import { expect } from "vitest";
import { applyLevers } from "@lanes/config";
import { buildNetwork, hubs, neutralFeeds } from "@lanes/data";
import {
  addTruck, applyAction, companyAccount, createWorld, formCompany, HOLDER_NPC_FACTOR, hookedTrailer, launchToken, loanStakeAccount, newTrailer, openListings, partnerOf, truckValue,
  type Action, type Business, type Company, type Facility, type PurchaseLoan, type Trailer, type Truck, type World,
} from "../src/index.js";
import { gameRunWorld } from "./game-run-world.js";

/**
 * For the tests of what a company holds at the token's launch (token.launch.betaLocks, businesses.ownStockBasis): one company
 * with one of each, taken through a launch, and what a sale brings a company.
 */
export const BASE = applyLevers(gameRunWorld(), {
  "breakdowns.per1000MiNew": 0,
  "unlockLadder.enabled": false,
  "unlockLadder.beta.enabled": false,
  "token.fees.enabled": false,
  "token.settlementFee.enabled": false,
});
export const net = buildNetwork(hubs, BASE);
export const DAY = BASE.time.gameMinutesPerDay;
export const LAUNCH = 120;
export const DEPOSITS = { "token.launch.betaLocks.deposits": true };
export const ASSETS = { "token.launch.betaLocks.assets": true };
export const PAPER = { "token.launch.betaLocks.paper": true };
export const OWN_STOCK = { "businesses.ownStockBasis": true };
export const ALL = { ...DEPOSITS, ...ASSETS, ...PAPER, ...OWN_STOCK };
export const OK = { ok: true };

export const cents = (fd: number): number => Math.round(fd * 100) / 100;
export const world = (levers: Record<string, unknown> = {}): World => createWorld({ cfg: applyLevers(BASE, levers), net, feeds: neutralFeeds, seed: 7 });
export const company = (w: World, name: string): Company => formCompany(w, { name, role: "carrier", homeHubId: "DAL", strategy: "test", orders: [], freePath: false, human: true });
export const cash = (w: World, c: Company): number => w.ledger.balance(companyAccount(c.id));
export const locked = (w: World, c: Company): number => w.ledger.locked(companyAccount(c.id));
export const act = (w: World, c: Company, a: Action): void => expect(applyAction(w, c.id, a)).toEqual(OK);
/** Sets a company's cash to `fd`, `lockedFd` of it spend-only. */
export function setCash(w: World, c: Company, fd: number, lockedFd = 0): void {
  const d = cents(fd - cash(w, c));
  if (d > 0) w.ledger.post(w.t, "faucet:starting_grant", companyAccount(c.id), d, "test");
  else if (d < 0) w.ledger.post(w.t, companyAccount(c.id), "sink:fines", -d, "test");
  w.ledger.unlock(companyAccount(c.id), locked(w, c));
  w.ledger.lock(companyAccount(c.id), lockedFd);
}
/** What `f` brings a company: the FD in all, and the spend-only part of it. */
export function brings(w: World, c: Company, f: () => void): { fd: number; spendOnly: number } {
  const [fd, spendOnly] = [cash(w, c), locked(w, c)];
  f();
  w.ledger.assertBalanced();
  return { fd: cents(cash(w, c) - fd), spendOnly: cents(locked(w, c) - spendOnly) };
}
export const worn = { odometer: 180_000, milesSinceRebuild: 60_000, builtDay: -200 };
/** A person's company with a used rig to sell, and a buyer for it. */
export function buyRig(w: World, c: Company, finance = false): Truck {
  const seller = company(w, "Seller");
  const truck = addTruck(w, seller, "owned", "workhorse", "van");
  Object.assign(truck, worn);
  const askFd = truckValue(w, truck);
  act(w, seller, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
  act(w, c, { type: "buy_listing", listingId: openListings(w).at(-1)!.id, finance });
  return truck;
}
export function buyBusiness(w: World, c: Company, kind: "shop" | "dealership", hubId: string): Business {
  act(w, c, { type: "buy_business", kind, hubId });
  const b = w.businesses.at(-1)!;
  if (kind === "dealership") {
    b.stock.tractor.workhorse = 3;
    b.stock.tractor.flagship = 1;
    b.stock.trailer.van = 3;
  }
  return b;
}
/** A buyer with free FD. */
export function buyer(w: World, fd = 5_000_000): Company {
  const c = company(w, "Buyer");
  setCash(w, c, fd);
  return c;
}

/** One company with one of each, before the launch. */
export interface Cast {
  w: World;
  c: Company;
  rig: Truck;
  trailer: Trailer;
  spare: Trailer;
  leased: Truck;
  loan: PurchaseLoan;
  facility: Facility;
  shop: Business;
  dealership: Business;
  brokerage: Company;
  /** A carrier the brokerage owes, which a shipper owes too. */
  carrier: Company;
}
export const INVOICE = 8_000.55;
export const OWED = 20_000;
export function cast(levers: Record<string, unknown> = {}): Cast {
  const w = world(levers);
  const c = company(w, "Holder");
  setCash(w, c, 4_000_000);
  c.yard = "small";
  const rig = buyRig(w, c);
  const loan = (buyRig(w, c, true), w.purchaseLoans.at(-1)!);
  const spare = newTrailer(w, c, "reefer", "owned", { odometer: 90_000, milesSinceRefurb: 30_000, builtDay: -100 });
  act(w, c, { type: "lease_truck", trailer: "van" });
  act(w, c, { type: "buy_facility", facility: "warehouse", hubId: "DAL" });
  const shop = buyBusiness(w, c, "shop", "HOU");
  const dealership = buyBusiness(w, c, "dealership", "DAL");
  act(w, c, { type: "form_brokerage", name: "Holder Freight", capitalFd: 200_000 });
  const brokerage = partnerOf(w, c)!;
  const carrier = company(w, "Carrier");
  setCash(w, carrier, 5_000);
  const paper = (payer: number, payee: Company, amountFd: number, holder = payee.id) =>
    w.receivables.push({ id: w.nextReceivableId++, payer, ...(payer === 0 ? { faucet: "faucet:npc_shipper" } : {}), payeeId: payee.id, amountFd, dueDay: LAUNCH + 20, holder });
  for (const x of [c, carrier]) paper(0, x, INVOICE);
  paper(0, c, 3_000, HOLDER_NPC_FACTOR); // sold to the factor
  paper(brokerage.id, carrier, OWED);
  const leased = w.trucksByCompany.get(c.id)!.find((t) => t.lease === "lessor")!;
  return { w, c, rig, trailer: hookedTrailer(w, rig)!, spare, leased, loan, facility: w.facilities.at(-1)!, shop, dealership, brokerage, carrier };
}
export const stakeOf = (x: Cast): number => x.w.ledger.balance(loanStakeAccount(x.loan.id));
/** The token launches as midnight of day LAUNCH strikes. */
export function launch(x: Cast): Cast {
  x.w.t = LAUNCH * DAY;
  launchToken(x.w);
  x.w.ledger.assertBalanced();
  return x;
}
export const feeShare = BASE.usedMarket.feePct;
export const sellRig = (x: Cast, truck: Truck, askFd: number): void => {
  act(x.w, x.c, { type: "list_truck", truckId: truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
  act(x.w, buyer(x.w), { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
};
export const sellAsset = (x: Cast, kind: "facility" | "business", refId: number, askFd: number): Company => {
  act(x.w, x.c, { type: "list_asset_sale", kind, refId, askFd });
  const b = buyer(x.w);
  act(x.w, b, { type: "buy_asset_sale", saleId: x.w.assetSales.at(-1)!.id });
  return b;
};

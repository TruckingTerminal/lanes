import { describe, expect, it } from "vitest";
import {
  companyAccount, deliverOrders, hookedTrailer, listPrice, loanStakeAccount, newTrailer, openListings, rentTrailer, saleLeavesFd, scrapOwnedTractor, trailerValue, truckValue, unhook, weeklyPurchaseLoans, writeOffRig,
  type Action, type Company, type PurchaseLoan, type Truck, type World,
} from "../src/index.js";
import { launchToken } from "../src/token.js";
import { act, ASSETS, BASE, brings, buyBusiness, buyer, buyRig, cast, cents, cash, company, DAY, feeShare, LAUNCH, launch, locked, setCash, world } from "./beta-locks-cast.js";

/**
 * equipmentFinance.purchase.loanKeepsLock while a purchase loan is open: spend-only FD that repays its principal counts in the
 * truck's spend-only basis, and what the truck brings when it leaves its owner pays the loan free FD first (purchaseLoans.ts
 * countPrincipal, world.ts closePurchaseLoan, betaLocks.ts basisLeft). loan-on-value.test.ts has the purchase itself.
 */
const LOCK = { "equipmentFinance.purchase.loanKeepsLock": true };
const BOTH = { ...LOCK, ...ASSETS };
const RIG = { type: "buy_asset", tier: "workhorse", trailer: "van", replaceNpcLease: false } as const;
const share = 1 - feeShare;
const free = (w: World, c: Company): number => w.ledger.free(companyAccount(c.id));
const midnight = (w: World): World => {
  w.t = LAUNCH * DAY;
  launchToken(w);
  w.ledger.assertBalanced();
  return w;
};
const basisOf = (w: World, truck: Truck): number => cents((truck.lockedBasisFd ?? 0) + (hookedTrailer(w, truck)?.lockedBasisFd ?? 0));

/** Leases a truck of `owner`'s out to `lessee`. */
function leaseTo(w: World, owner: Company, lessee: Company, truck: Truck): void {
  act(w, owner, { type: "park_truck", truckId: truck.id });
  act(w, owner, { type: "offer_lease", truckId: truck.id, weeklyFd: 500, minWeeks: 4 });
  act(w, lessee, { type: "take_lease", offerId: w.leaseOffers.at(-1)!.id });
}

interface Round {
  w: World;
  c: Company;
  truck: Truck;
  loan: PurchaseLoan;
  /** What the truck is worth, its price or its value at the launch. */
  worthFd: number;
  /** The basis the truck starts with, the stake's spend-only part, and the company's free and spend-only cash. */
  basisFd: number;
  stakeLockedFd: number;
  freeFd: number;
  lockedFd: number;
}
/** What a company begins the round with, in free and in spend-only FD. */
const MIXES: [string, number, number][] = [["spend-only FD alone", 0, 400_000], ["free FD alone", 400_000, 0], ["both", 150_000, 90_000], ["both, little of it spend-only", 300_000, 25_000]];

/** A used rig bought at its worth on a loan after a launch: the figures are those from before the purchase. */
function boughtAfter(freeFd: number, lockedFd: number, levers: Record<string, unknown> = BOTH): Round {
  const w = midnight(world(levers));
  const c = company(w, "Borrower");
  setCash(w, c, freeFd + lockedFd, lockedFd);
  const truck = buyRig(w, c, true);
  const loan = w.purchaseLoans.at(-1)!;
  return { w, c, truck, loan, worthFd: truckValue(w, truck), basisFd: 0, stakeLockedFd: 0, freeFd, lockedFd };
}
/** The same with the loan open at a launch, 30,000 FD of it repaid by then: the figures are those from just after the launch. */
function openAtLaunch(freeFd: number, lockedFd: number, levers: Record<string, unknown> = BOTH): Round {
  const w = world(levers);
  const c = company(w, "Borrower");
  setCash(w, c, 400_000);
  const truck = buyRig(w, c, true);
  const loan = w.purchaseLoans.at(-1)!;
  loan.principalFd -= 30_000;
  midnight(w);
  setCash(w, c, freeFd + lockedFd, lockedFd);
  return { w, c, truck, loan, worthFd: truckValue(w, truck), basisFd: basisOf(w, truck), stakeLockedFd: w.ledger.locked(loanStakeAccount(loan.id)), freeFd, lockedFd };
}

const REPAY: [string, (x: Round) => void][] = [
  ["paid weekly to its end", ({ w, loan }) => {
    for (let i = 0; i < 400 && loan.status === "active"; i++) weeklyPurchaseLoans(w);
    expect(loan.status).toBe("repaid");
  }],
  ["paid weekly for twenty weeks, the rest at the sale", ({ w }) => {
    for (let i = 0; i < 20; i++) weeklyPurchaseLoans(w);
  }],
  ["paid off early", ({ w, c, loan }) => act(w, c, { type: "pay_off_loan", loanId: loan.id })],
  ["paid at the sale", () => {}],
];
/** Tops up what the company spends in the round, as it comes: spend-only FD for a company with none free, free FD for one with only that. */
function earns(x: Round, fd: number, spendOnly: boolean): void {
  x.w.ledger.post(x.w.t, "faucet:starting_grant", companyAccount(x.c.id), fd, "test");
  if (spendOnly) x.w.ledger.lock(companyAccount(x.c.id), fd);
}
function sell(x: Round, askFd: number, to = buyer(x.w)): Company {
  act(x.w, x.c, { type: "list_truck", truckId: x.truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
  act(x.w, to, { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
  x.w.ledger.assertBalanced();
  return to;
}

describe.each([["taken after the launch", boughtAfter], ["open at the launch", openAtLaunch]] as const)("a loan %s", (when, start) => {
  describe.each(REPAY)("%s", (_how, repay) => {
    it.each(MIXES)("a company with %s: sold under, at and over its worth, its free FD is up by no more than the sale brought over the worth", (_mix, freeFd, lockedFd) => {
      for (const times of [0.85, 1, 1.4]) {
        const x = start(freeFd, lockedFd);
        const spendOnly = lockedFd > 0;
        if (freeFd === 0 || lockedFd === 0) earns(x, 300_000, spendOnly);
        const began = { freeFd: freeFd + (spendOnly ? 0 : 300_000), lockedFd: lockedFd + (freeFd === 0 ? 300_000 : 0) };
        repay(x);
        expect(basisOf(x.w, x.truck)).toBeLessThanOrEqual(x.worthFd - x.loan.principalFd + 0.02); // what the company has put into it
        const askFd = x.worthFd * times;
        sell(x, askFd);
        const overFd = Math.max(0, askFd * share - x.worthFd);
        expect(x.loan.status).toBe("repaid");
        expect(free(x.w, x.c)).toBeLessThanOrEqual(began.freeFd + overFd + 0.03);
        if (freeFd === 0) expect(free(x.w, x.c)).toBeCloseTo(overFd, 1); // none of its own to pay with
        // The round makes no spend-only FD either: the company ends with no more than it had, in cash, in the truck and in the stake.
        expect(locked(x.w, x.c)).toBeLessThanOrEqual(began.lockedFd + x.basisFd + x.stakeLockedFd + 0.03);
        expect(basisOf(x.w, x.truck)).toBeLessThanOrEqual(began.lockedFd + x.basisFd + x.stakeLockedFd + 0.03);
      }
    });
  });

  it("free FD that repays it adds nothing to the truck's basis", () => {
    const x = start(700_000, 0);
    const had = basisOf(x.w, x.truck);
    expect(had).toBe(x.basisFd);
    for (let i = 0; i < 20; i++) weeklyPurchaseLoans(x.w);
    act(x.w, x.c, { type: "pay_off_loan", loanId: x.loan.id });
    expect(basisOf(x.w, x.truck)).toBe(had);
    expect(locked(x.w, x.c)).toBe(x.stakeLockedFd);
    sell(x, x.worthFd);
    if (when === "taken after the launch") {
      expect([locked(x.w, x.c), basisOf(x.w, x.truck)]).toEqual([0, 0]);
      for (const tr of x.w.trailers) expect(tr.lockedBasisFd ?? 0).toBe(0);
    } else expect(locked(x.w, x.c)).toBeCloseTo(x.stakeLockedFd + x.basisFd, 1); // what the launch made spend-only, no more
  });

  it("spend-only FD that repays it brings the basis to the whole of the worth", () => {
    const x = start(0, 700_000);
    const owedFd = x.loan.principalFd;
    expect(basisOf(x.w, x.truck)).toBeCloseTo(x.worthFd - owedFd, 1);
    weeklyPurchaseLoans(x.w);
    const paidFd = owedFd - x.loan.principalFd;
    expect(basisOf(x.w, x.truck)).toBeCloseTo(x.worthFd - owedFd + paidFd, 1);
    act(x.w, x.c, { type: "pay_off_loan", loanId: x.loan.id });
    expect(basisOf(x.w, x.truck)).toBeCloseTo(x.worthFd, 1);
  });

  it("the loan restored in its week: the part of the principal it had missed counts, the interest and the late fee don't", () => {
    const x = start(0, 400_000);
    const [had, owedFd] = [basisOf(x.w, x.truck), x.loan.principalFd];
    setCash(x.w, x.c, 0);
    for (let i = 0; i < BASE.equipmentFinance.purchase.missedToDefault; i++) weeklyPurchaseLoans(x.w);
    setCash(x.w, x.c, 100_000, 100_000);
    act(x.w, x.c, { type: "cure_loan", loanId: x.loan.id });
    expect(x.loan.status).toBe("active");
    expect(basisOf(x.w, x.truck) - had).toBeCloseTo(owedFd - x.loan.principalFd, 1);
    expect(owedFd - x.loan.principalFd).toBeGreaterThan(100);
  });

  it("traded in with the loan open, the offer pays the loan and the company's free FD is where it was", () => {
    for (const [freeFd, lockedFd] of [[0, 400_000], [150_000, 90_000]] as const) {
      const x = start(freeFd, lockedFd);
      const lot = buyBusiness(x.w, buyer(x.w), "dealership", "HOU");
      act(x.w, x.c, { type: "trade_in", truckId: x.truck.id, dealershipId: lot.id });
      expect(x.loan.status).toBe("repaid");
      expect(free(x.w, x.c)).toBeLessThanOrEqual(freeFd + 0.02);
      if (freeFd === 0) expect(free(x.w, x.c)).toBe(0);
    }
  });

  it("traded in with the loan open for less than its worth, it keeps what the offer left of the company's part of it", () => {
    const x = start(0, 400_000);
    const owedFd = x.loan.principalFd;
    const offerFd = x.worthFd * BASE.businesses.kinds.dealership.tradeInShare;
    expect(basisOf(x.w, x.truck)).toBeCloseTo(x.worthFd - owedFd, 1);
    expect([owedFd < offerFd, owedFd > x.worthFd - offerFd]).toEqual([true, true]);
    const lot = buyBusiness(x.w, buyer(x.w), "dealership", "HOU");
    act(x.w, x.c, { type: "trade_in", truckId: x.truck.id, dealershipId: lot.id });
    // At its worth, less the market's fee, the sale would have left the company worth x share - owed; the offer left it offer - owed.
    expect(basisOf(x.w, x.truck)).toBeCloseTo(x.worthFd * share - offerFd, 1);
  });

  it("leaving with the loan open, by a sale or a trade-in, takes none of the free FD the company had, whatever the truck was paid with", () => {
    for (const how of ["sale", "trade-in"]) for (const paidFree of [false, true]) {
      const x = start(0, 400_000);
      if (paidFree) x.truck.lockedBasisFd = hookedTrailer(x.w, x.truck)!.lockedBasisFd = 0; // as of a truck paid for in free FD
      const lot = buyBusiness(x.w, buyer(x.w), "dealership", "HOU");
      setCash(x.w, x.c, 200_000, 120_000);
      const [owedFd, basisFd, stakeFreeFd] = [x.loan.principalFd, basisOf(x.w, x.truck), x.w.ledger.free(loanStakeAccount(x.loan.id))];
      if (how === "sale") sell(x, x.worthFd);
      else act(x.w, x.c, { type: "trade_in", truckId: x.truck.id, dealershipId: lot.id });
      const gotFd = how === "sale" ? x.worthFd * share : x.worthFd * BASE.businesses.kinds.dealership.tradeInShare;
      expect(x.loan.status).toBe("repaid");
      const cameFreeFd = gotFd - Math.min(gotFd, basisFd);
      expect(free(x.w, x.c)).toBeCloseTo(80_000 + stakeFreeFd + Math.max(0, cameFreeFd - owedFd), 1);
      expect(cameFreeFd < owedFd).toBe(!paidFree);
    }
  });

  it("written off with the loan open, the payout pays the loan, and what is left over the basis is free", () => {
    const x = start(0, 400_000);
    x.truck.lockedBasisFd = hookedTrailer(x.w, x.truck)!.lockedBasisFd = 0; // as of a truck paid for in free FD
    const owedFd = x.loan.principalFd;
    const stakeFreeFd = x.w.ledger.free(loanStakeAccount(x.loan.id));
    const before = free(x.w, x.c);
    let paidFd = 0;
    brings(x.w, x.c, () => void (paidFd = writeOffRig(x.w, x.c, x.truck)));
    expect(x.loan.status).toBe("repaid");
    expect(paidFd).toBeGreaterThan(owedFd);
    expect(free(x.w, x.c) - before).toBeCloseTo(paidFd - owedFd + stakeFreeFd, 1);
  });

  it.each([["a person's company, whose scrap pays the loan", {}], ["one whose loan its cash pays before the scrap lands", { "equipmentFinance.lenderHoldsTruck": false }]])("scrapped at the end of its life with the loan open, %s: its free FD is where it was", (_who, levers) => {
    const x = start(0, 400_000, { ...BOTH, ...levers });
    x.truck.lockedBasisFd = 0; // as of a truck paid for in free FD
    const got = brings(x.w, x.c, () => scrapOwnedTractor(x.w, x.c, x.truck));
    expect(x.loan.status).toBe("repaid");
    expect(got.fd).toBeLessThan(0); // the scrap is less than what was owed
    expect(free(x.w, x.c)).toBeCloseTo(0, 1);
  });
});

describe("a loan on a truck that is still on its way", () => {
  it.each([["ordered after the launch", true], ["on order at the launch", false]])("%s: its payments count in the order's basis, and the truck brings it, shared with its trailer", (_when, after) => {
    const w = world(BOTH);
    if (after) midnight(w);
    const c = company(w, "Borrower");
    setCash(w, c, 700_000, after ? 700_000 : 0);
    act(w, c, { ...RIG, finance: true });
    if (!after) midnight(w);
    setCash(w, c, 700_000, 700_000);
    const [order, loan] = [w.orders[0]!, w.purchaseLoans[0]!];
    const priceFd = listPrice(w, "rig", "workhorse", "van");
    expect(order.lockedPaidFd).toBeCloseTo(priceFd - loan.principalFd, 1);
    for (let i = 0; i < 3; i++) weeklyPurchaseLoans(w);
    expect(loan.principalFd).toBeLessThan(loan.originalFd);
    expect(order.lockedPaidFd).toBeCloseTo(priceFd - loan.principalFd, 1);
    w.t = order.dueDay * DAY;
    deliverOrders(w);
    const truck = w.trucksByCompany.get(c.id)!.at(-1)!;
    const tr = hookedTrailer(w, truck)!;
    expect(loan.truckId).toBe(truck.id);
    expect(basisOf(w, truck)).toBeCloseTo(priceFd - loan.principalFd, 1);
    act(w, c, { type: "pay_off_loan", loanId: loan.id });
    expect(basisOf(w, truck)).toBeCloseTo(priceFd, 1);
    // Sold apart, each brings back its own part.
    const [trailerFd, partFd] = [trailerValue(w, tr), tr.lockedBasisFd!];
    expect(partFd / priceFd).toBeCloseTo(trailerFd / truckValue(w, truck), 1);
    setCash(w, c, 0);
    c.yard = "small";
    unhook(w, truck);
    act(w, c, { type: "list_trailer", trailerId: tr.id, askFd: trailerFd, floorFd: trailerFd, stepFd: 0.01 });
    const got = brings(w, c, () => act(w, Object.assign(buyer(w), { yard: "small" }), { type: "buy_listing", listingId: openListings(w).at(-1)!.id } as Action));
    expect(got.spendOnly).toBeCloseTo(Math.min(got.fd, partFd), 1);
    expect(got.spendOnly).toBeGreaterThan(trailerFd * 0.9);
  });
});

describe("a unit of another company's dealership bought on a loan", () => {
  it.each([["free FD", 0], ["spend-only FD", 400_000]])("for %s: the part of the stock's basis the price left goes with it, next to what the buyer put in itself, and its payments add to that", (_name, lockedFd) => {
    const x = launch(cast({ ...BOTH, "usedMarket.feePct": 0.01, "businesses.kinds.dealership.wholesaleShare": 1 }));
    act(x.w, x.c, { type: "set_shop_markup", businessId: x.dealership.id, markup: 0.95 });
    const worthFd = listPrice(x.w, "rig", "workhorse", "van");
    const by = buyer(x.w);
    setCash(x.w, by, 400_000, lockedFd);
    act(x.w, by, { ...RIG, dealershipId: x.dealership.id, finance: true });
    const [order, loan] = [x.w.orders.at(-1)!, x.w.purchaseLoans.at(-1)!];
    expect(loan.borrowerId).toBe(by.id);
    const leftFd = worthFd * (0.99 - 0.95);
    const ownFd = lockedFd > 0 ? worthFd * 0.95 - loan.originalFd : 0;
    expect(order.lockedPaidFd).toBeCloseTo(leftFd + ownFd, 1);
    x.w.t = order.dueDay * DAY;
    deliverOrders(x.w);
    const truck = x.w.trucksByCompany.get(by.id)!.at(-1)!;
    expect(basisOf(x.w, truck)).toBeCloseTo(leftFd + ownFd, 1);
    act(x.w, by, { type: "pay_off_loan", loanId: loan.id });
    expect(basisOf(x.w, truck)).toBeCloseTo(leftFd + (lockedFd > 0 ? worthFd * 0.95 : 0), 1);
  });
});

describe("the trailer a truck with a loan on it pulls", () => {
  it("of the company the tractor is leased to: the owner's payments add to the tractor's basis alone", () => {
    const x = boughtAfter(0, 400_000, { ...BOTH, "equipmentFinance.lenderHoldsTruck": false }); // a tractor may then be leased out with a loan on it
    x.c.yard = "small";
    const lessee = Object.assign(company(x.w, "Lessee"), { yard: "small" as const });
    setCash(x.w, lessee, 200_000);
    const theirs = newTrailer(x.w, lessee, "van", "owned", { odometer: 0, milesSinceRefurb: 0, builtDay: LAUNCH });
    leaseTo(x.w, x.c, lessee, x.truck);
    expect([x.truck.companyId, hookedTrailer(x.w, x.truck)]).toEqual([lessee.id, theirs]);
    const [had, owedFd] = [x.truck.lockedBasisFd!, x.loan.principalFd];
    for (let i = 0; i < 3; i++) weeklyPurchaseLoans(x.w);
    expect(owedFd - x.loan.principalFd).toBeGreaterThan(300);
    expect(x.truck.lockedBasisFd! - had).toBeCloseTo(owedFd - x.loan.principalFd, 1);
    expect(theirs.lockedBasisFd ?? 0).toBe(0);
  });

  it("rented from the game's lessor: the same, and the rental has no basis", () => {
    const x = boughtAfter(0, 400_000);
    x.c.yard = "small";
    unhook(x.w, x.truck);
    const [rental, had, owedFd] = [rentTrailer(x.w, x.truck, "van"), x.truck.lockedBasisFd!, x.loan.principalFd];
    expect(hookedTrailer(x.w, x.truck)).toBe(rental);
    act(x.w, x.c, { type: "pay_off_loan", loanId: x.loan.id });
    expect(x.truck.lockedBasisFd! - had).toBeCloseTo(owedFd, 1);
    expect(rental.lockedBasisFd ?? 0).toBe(0);
  });
});

describe("a loan's count", () => {
  const keyOn = (w: World): void => void Object.assign(w.cfg.equipmentFinance.purchase, { loanKeepsLock: true });

  it("begins at 0 when the loan is made with the key on, and grows with the principal paid in spend-only FD", () => {
    const x = boughtAfter(0, 400_000);
    expect(x.loan.lockedPaidFd).toBe(0);
    weeklyPurchaseLoans(x.w);
    expect(x.loan.lockedPaidFd).toBeCloseTo(x.loan.originalFd - x.loan.principalFd, 2);
    expect(x.loan.lockedPaidFd).toBeGreaterThan(100);
  });

  it("begins at a launch that runs with betaLocks.assets and the key on, at what was repaid by then; with the key off, or without assets, no loan gets one there", () => {
    expect(openAtLaunch(0, 400_000).loan.lockedPaidFd).toBeCloseTo(30_000, 2);
    expect("lockedPaidFd" in openAtLaunch(0, 400_000, ASSETS).loan).toBe(false);
    expect("lockedPaidFd" in openAtLaunch(0, 400_000, {}).loan).toBe(false);
  });

  it.each([["taken after the launch", boughtAfter], ["open at the launch", openAtLaunch]] as const)("a loan %s with the key off, the key then switched on: its payments add nothing, and the basis stays what it was", (_when, start) => {
    const x = start(0, 700_000, ASSETS);
    keyOn(x.w);
    const [had, tractorFd] = [basisOf(x.w, x.truck), x.truck.lockedBasisFd];
    expect(had).toBeGreaterThan(10_000);
    for (let i = 0; i < 5; i++) weeklyPurchaseLoans(x.w);
    act(x.w, x.c, { type: "pay_off_loan", loanId: x.loan.id });
    expect(x.loan.status).toBe("repaid");
    expect([basisOf(x.w, x.truck), x.truck.lockedBasisFd, "lockedPaidFd" in x.loan]).toEqual([had, tractorFd, false]);
  });

  it("on an order with the key off, the key then switched on: its payments add nothing to the order's basis", () => {
    const w = midnight(world(ASSETS));
    const c = company(w, "Borrower");
    setCash(w, c, 700_000, 700_000);
    act(w, c, { ...RIG, finance: true });
    const [order, loan] = [w.orders[0]!, w.purchaseLoans[0]!];
    const had = order.lockedPaidFd!;
    keyOn(w);
    for (let i = 0; i < 3; i++) weeklyPurchaseLoans(w);
    expect(loan.principalFd).toBeLessThan(loan.originalFd);
    expect([order.lockedPaidFd, "lockedPaidFd" in loan]).toEqual([had, false]);
  });

  it("sold for less than is owed: the spend-only FD the company adds to repay the loan goes with the truck where the loan has a count, and adds nothing where it has none", () => {
    for (const levers of [BOTH, ASSETS]) {
      const x = boughtAfter(0, 400_000, { ...levers, "equipmentFinance.lenderHoldsTruck": false });
      keyOn(x.w);
      const tr = hookedTrailer(x.w, x.truck)!;
      [x.truck.lockedBasisFd, tr.lockedBasisFd] = [900, 100]; // of a truck paid for mostly in free FD
      const askFd = x.worthFd * 0.5;
      const addedFd = x.loan.principalFd - askFd * share;
      expect(addedFd).toBeGreaterThan(1_000);
      act(x.w, x.c, { type: "list_truck", truckId: x.truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
      const leaves = saleLeavesFd(x.w, openListings(x.w).at(-1)!);
      expect(leaves).toBeCloseTo(1_000 + (levers === BOTH ? addedFd : 0), 1);
      act(x.w, buyer(x.w), { type: "buy_listing", listingId: openListings(x.w).at(-1)!.id });
      expect(basisOf(x.w, x.truck)).toBeCloseTo(leaves, 1);
    }
  });
});

describe("a truck sold under its worth with its loan open", () => {
  it.each([["for more than is owed", 0.85, {}], ["for less, the rest of the loan paid from the company's cash", 0.5, { "equipmentFinance.lenderHoldsTruck": false }]] as const)("%s: it keeps what the sale left of the company's part of it, and brings its next owner that much spend-only FD", (_how, times, levers) => {
    const x = boughtAfter(0, 400_000, { ...BOTH, ...levers });
    const owedFd = x.loan.principalFd;
    const askFd = x.worthFd * times;
    const before = locked(x.w, x.c) + basisOf(x.w, x.truck) + x.w.ledger.locked(loanStakeAccount(x.loan.id));
    act(x.w, x.c, { type: "list_truck", truckId: x.truck.id, askFd, floorFd: askFd, stepFd: 0.01 });
    const listing = openListings(x.w).at(-1)!;
    const leaves = saleLeavesFd(x.w, listing);
    const next = buyer(x.w);
    act(x.w, next, { type: "buy_listing", listingId: listing.id });
    expect(owedFd < askFd * share).toBe(times === 0.85);
    expect(leaves).toBeCloseTo((x.worthFd - askFd) * share, 1);
    expect(basisOf(x.w, x.truck)).toBeCloseTo(leaves, 1);
    expect(before - locked(x.w, x.c)).toBeGreaterThanOrEqual(leaves - 0.05); // it holds that much less
    const y = { ...x, c: next };
    const had = free(x.w, next);
    sell(y, x.worthFd);
    expect(free(x.w, next) - had).toBeCloseTo(askFd * share, 1); // the FD the first sale's price brought, no more
  });
});

describe("with the switch off", () => {
  it("a loan's payments add nothing to the basis, and a config without the key repays and sells the same", () => {
    const ends = [{}, null].map((levers) => {
      const x = boughtAfter(150_000, 290_000, { ...ASSETS, ...(levers ?? {}) });
      if (levers === null) delete (x.w.cfg.equipmentFinance.purchase as { loanKeepsLock?: boolean }).loanKeepsLock;
      const had = basisOf(x.w, x.truck);
      for (let i = 0; i < 5; i++) weeklyPurchaseLoans(x.w);
      expect(basisOf(x.w, x.truck)).toBe(had);
      expect(x.loan.lockedPaidFd).toBeUndefined();
      sell(x, x.worthFd);
      return [cash(x.w, x.c), locked(x.w, x.c), basisOf(x.w, x.truck)];
    });
    expect(ends[0]).toEqual(ends[1]);
  });
});
